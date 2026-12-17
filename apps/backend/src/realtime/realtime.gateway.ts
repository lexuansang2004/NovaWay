import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { LocationBroadcastPayload, MismatchWarningPayload } from '@novaway/shared-types';
import { TripsService } from '../trips/trips.service';
import { VehiclesService } from '../vehicles/vehicles.service';
import { MismatchDetectionService } from '../mismatch-detection/mismatch-detection.service';
import { MetricsService } from '../observability/metrics.service';
import { GpsEventsService } from './gps-events.service';
import { GpsRateLimiterService } from './gps-rate-limiter.service';
import { LocationUpdateDto } from './dto/location-update.dto';
import { SessionAuthority, type SessionClaims } from '../auth/session-authority.service';
import { FriendPresenceUpdates } from '../connections/friend-presence-updates';
import type { Subscription } from 'rxjs';

interface AuthenticatedSocketData {
  userId?: string;
}

function tripRoom(tripId: string): string {
  return `trip:${tripId}`;
}

function presenceRoom(userId: string): string {
  return `presence:viewer:${userId}`;
}

// docs/API_CONTRACT.md §6 — namespace /realtime. CORS is not set here:
// it's synced with WEB_ORIGIN centrally via ConfiguredSocketIoAdapter
// (main.ts), which overrides whatever this decorator would specify.
@WebSocketGateway({ namespace: 'realtime' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly clients = new Set<Socket>();
  private readonly counted = new WeakSet<Socket>();
  private readonly pendingAuth = new WeakMap<Socket, Promise<void>>();
  private unsubscribe?: () => void;
  private presenceSubscription?: Subscription;
  private connectionOpen(client: Socket): boolean { return this.clients.has(client) && client.connected !== false; }

  constructor(
    private readonly jwtService: JwtService,
    private readonly tripsService: TripsService,
    private readonly vehiclesService: VehiclesService,
    private readonly gpsEventsService: GpsEventsService,
    private readonly gpsRateLimiterService: GpsRateLimiterService,
    private readonly mismatchDetectionService: MismatchDetectionService,
    private readonly metricsService: MetricsService,
    private readonly sessions: SessionAuthority,
    private readonly presenceUpdates: FriendPresenceUpdates,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.sessions.subscribe(userId => {
      for (const client of this.clients) if ((client.data as AuthenticatedSocketData).userId === userId) this.rejectConnection(client);
    });
    this.presenceSubscription = this.presenceUpdates.changes.subscribe(viewerIds => {
      this.server?.to(viewerIds.map(presenceRoom)).emit('presence:changed');
    });
  }
  onModuleDestroy(): void {
    this.unsubscribe?.();
    this.presenceSubscription?.unsubscribe();
    for (const client of this.clients) client.disconnect(true);
    this.clients.clear();
  }

  handleConnection(client: Socket): Promise<void> {
    this.clients.add(client);
    const pending = this.authenticateConnection(client); this.pendingAuth.set(client, pending); return pending;
  }
  private async authenticateConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      this.rejectConnection(client);
      return;
    }

    try {
      const payload = this.jwtService.verify<SessionClaims>(token);
      const user = await this.sessions.authenticate(payload);
      if (!this.connectionOpen(client)) return;
      (client.data as AuthenticatedSocketData).userId = user.id;
      // Re-check after assignment: revocation while the first DB read was pending cannot escape.
      await this.sessions.authenticate(payload);
      if (!this.connectionOpen(client)) return;
      this.counted.add(client);
      this.metricsService.gaugeIncrement('ws_connections_current', {}, 1);
      client.emit('connection:ready', { authenticated: true });
      this.logger.log('Authenticated realtime connection opened.');
    } catch {
      this.rejectConnection(client);
    }
  }

  handleDisconnect(client: Socket): void {
    // Socket.io removes the socket from all rooms automatically on
    // disconnect — no extra cleanup needed at MVP in-memory-room scale.
    this.clients.delete(client);
    if (this.counted.delete(client)) {
      this.metricsService.gaugeIncrement('ws_connections_current', {}, -1);
      this.logger.log(`Disconnected: socket=${client.id}`);
    }
  }

  @SubscribeMessage('presence:watch')
  async watchPresence(@ConnectedSocket() client: Socket): Promise<void> {
    await this.pendingAuth.get(client);
    const userId = (client.data as AuthenticatedSocketData).userId;
    if (!userId || !this.connectionOpen(client)) return;
    await client.join(presenceRoom(userId));
    if (this.connectionOpen(client)) client.emit('presence:ready');
  }

  // Lets a viewer (web dashboard's LiveMapPage, R2-1 07/2026 — apps/web/src/
  // services/useLiveTrip.ts) join a trip's broadcast room without itself
  // sending location:update. Documented at docs/API_CONTRACT.md §6, scoped
  // to the trip's own owner only, matching FR-REALTIME-03.
  @SubscribeMessage('join:trip')
  async handleJoinTrip(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { trip_id?: string },
  ): Promise<void> {
    await this.pendingAuth.get(client);
    if (client.connected === false) return;
    const userId = (client.data as AuthenticatedSocketData).userId;
    if (!userId || !body?.trip_id) {
      return;
    }

    const trip = await this.tripsService.findById(body.trip_id);
    if (!trip || trip.userId !== userId) {
      return;
    }

    await client.join(tripRoom(trip.id));
  }

  @SubscribeMessage('location:update')
  async handleLocationUpdate(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    await this.pendingAuth.get(client);
    if (client.connected === false) return;
    const userId = (client.data as AuthenticatedSocketData).userId;
    if (!userId) {
      client.disconnect(true);
      return;
    }

    const clientEventId = this.extractClientEventId(body);

    if (!this.gpsRateLimiterService.isAllowed(userId)) {
      this.reject(client, clientEventId, 'RATE_LIMITED');
      return;
    }

    const dto = plainToInstance(LocationUpdateDto, body);
    const errors = await validate(dto);
    if (errors.length > 0) {
      this.reject(client, clientEventId, 'VALIDATION_ERROR');
      return;
    }

    // FR-REALTIME-02: trip_id must belong to the authenticated sender.
    const trip = await this.tripsService.findById(dto.trip_id);
    if (!trip || trip.userId !== userId) {
      this.reject(client, clientEventId, 'TRIP_NOT_FOUND');
      return;
    }
    if (trip.status !== 'active') {
      this.reject(client, clientEventId, 'TRIP_NOT_ACTIVE');
      return;
    }

    const { persisted } = await this.gpsEventsService.recordEvent({
      tripId: trip.id,
      vehicleId: trip.vehicleId,
      userId,
      clientEventId: dto.client_event_id,
      latitude: dto.latitude,
      longitude: dto.longitude,
      speedKmh: dto.speed_kmh,
      accuracyM: dto.accuracy_m,
      eventTimestamp: dto.timestamp,
    });

    if (!persisted) {
      // Duplicate client_event_id — already recorded once; do not re-broadcast.
      return;
    }

    this.metricsService.increment('gps_events_processed_total');
    this.logger.debug(`location:update accepted trip=${trip.id} speed=${dto.speed_kmh}km/h`);

    await client.join(tripRoom(trip.id));

    const broadcastPayload: LocationBroadcastPayload = {
      trip_id: trip.id,
      vehicle_id: trip.vehicleId,
      latitude: dto.latitude,
      longitude: dto.longitude,
      speed_kmh: dto.speed_kmh,
      timestamp: dto.timestamp,
    };
    this.server.to(tripRoom(trip.id)).emit('location:broadcast', broadcastPayload);

    // docs/ARCHITECTURE.md §6 — MismatchDetectionModule evaluates inline,
    // alongside the broadcast, not blocking or gating it either way.
    const vehicle = await this.vehiclesService.findById(trip.vehicleId);
    if (vehicle) {
      const warning = await this.mismatchDetectionService.evaluate(
        trip.id,
        vehicle.type,
        dto.speed_kmh,
        dto.timestamp,
      );
      if (warning) {
        const warningPayload: MismatchWarningPayload = {
          trip_id: trip.id,
          warning_id: warning.id,
          declared_vehicle_type: warning.declaredVehicleType,
          observed_behavior_summary: warning.observedBehaviorSummary,
        };
        this.server.to(tripRoom(trip.id)).emit('mismatch:warning', warningPayload);
      }
    }
  }

  private reject(client: Socket, clientEventId: string | undefined, errorCode: string): void {
    this.metricsService.increment('gps_events_rejected_total', { reason: errorCode });
    this.logger.warn(`location:update rejected error_code=${errorCode} client_event_id=${clientEventId}`);
    client.emit('location:rejected', { client_event_id: clientEventId, error_code: errorCode });
  }

  private extractClientEventId(body: unknown): string | undefined {
    if (typeof body === 'object' && body !== null && 'client_event_id' in body) {
      const value = (body as Record<string, unknown>).client_event_id;
      return typeof value === 'string' ? value : undefined;
    }
    return undefined;
  }

  private extractToken(client: Socket): string | undefined {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.length > 0) {
      return authToken;
    }

    const header = client.handshake.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice('Bearer '.length);
    }
    return undefined;
  }

  private rejectConnection(client: Socket): void {
    this.clients.delete(client);
    delete (client.data as AuthenticatedSocketData).userId;
    try { client.emit('connection:rejected', { error_code: 'UNAUTHORIZED' }); }
    finally { client.disconnect(true); }
  }
}
