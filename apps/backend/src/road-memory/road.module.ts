import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpException,
  Injectable,
  Module,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Equals, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Catalog, overpass, mapillary, type Kind } from './sources';

class Area {
  @IsUUID() tripId!: string;
  @IsNumber() @Min(-75) @Max(75) lat!: number;
  @IsNumber() @Min(-179.99) @Max(179.99) lng!: number;
}
class Observation extends Area {
  @IsUUID() id!: string;
  @IsIn(['stop', 'light']) kind!: Kind;
  @IsNumber() @Min(0) @Max(359.99999999) heading!: number;
  @IsNumber() @Min(0) @Max(15) accuracy!: number;
  @IsInt() at!: number;
  @Equals(true) consent!: true;
  @IsOptional() @Matches(/^[01]{2304}$/) mask?: string;
}
class Key {
  @IsUUID() id!: string;
}
class Review extends Key {
  @IsUUID() owner!: string;
  @IsBoolean() approve!: boolean;
}
type User = { user: { id: string } };
const point = 'ST_SetSRID(ST_MakePoint($1,$2),4326)::geography';
const coords = 'ST_X(position::geometry) AS lng,ST_Y(position::geometry) AS lat';
const active = 'expires_at>now()';
const fields = 'id,state,osm,mapillary';
@Injectable()
export class RoadService {
  catalog: Catalog;
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  constructor(
    private db: DataSource,
    private config: ConfigService,
  ) {
    this.catalog = new Catalog(
      overpass(config.get<string>('ROAD_OVERPASS_URL') || 'https://overpass-api.de/api/interpreter'),
      mapillary(config.get<string>('MAPILLARY_ACCESS_TOKEN')),
    );
  }
  private enabled() {
    if (this.config.get('ROAD_MEMORY_ENABLED') !== 'true') throw new NotFoundException();
  }
  onModuleInit() {
    if (this.config.get('ROAD_MEMORY_ENABLED') === 'true') {
      this.timer = setInterval(
        () => void this.maintain().catch(() => console.warn('Road memory maintenance unavailable')),
        60000,
      );
      this.timer.unref();
    }
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async maintain() {
    if (this.running) return;
    this.running = true;
    try {
      await this.db.query('DELETE FROM road_observations WHERE expires_at<=now()');
      await this.db.query(
        'DELETE FROM road_landmarks l WHERE NOT EXISTS(SELECT 1 FROM road_observations o WHERE o.landmark_id=l.id)',
      );
      const pending = await this.db.query<{ id: string; user_id: string }[]>(
        `SELECT id,user_id FROM road_observations WHERE state='pending' AND retry_at<=now() ORDER BY retry_at LIMIT 4`,
      );
      for (const o of pending) await this.resolve(o.user_id, o.id);
    } finally {
      this.running = false;
    }
  }
  private reviewer(uid: string) {
    this.enabled();
    if (
      !this.config
        .get<string>('ROAD_REVIEWERS')
        ?.split(',')
        .map((v) => v.trim())
        .includes(uid)
    )
      throw new ForbiddenException();
  }
  private async active(uid: string, tripId: string) {
    this.enabled();
    const rows = await this.db.query<unknown[]>(
      "SELECT 1 FROM trips WHERE id=$1 AND user_id=$2 AND status='active'",
      [tripId, uid],
    );
    if (!rows.length) throw new ForbiddenException();
  }
  async observe(uid: string, o: Observation) {
    await this.active(uid, o.tripId);
    if (!o.consent || o.at > Date.now() + 5000 || o.at < Date.now() - 86400000) throw new BadRequestException();
    const mask = o.mask ? Buffer.from(o.mask.match(/.{8}/g)!.map((v) => parseInt(v, 2))) : null;
    const prior = await this.db.transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [uid]);
      const [existing] = await db.query(`SELECT ${fields} FROM road_observations WHERE user_id=$1 AND id=$2`, [
        uid,
        o.id,
      ]);
      if (existing) return existing;
      const [quota] = await db.query(
        "SELECT count(*)::int AS n FROM road_observations WHERE user_id=$1 AND created_at>now()-interval '1 minute'",
        [uid],
      );
      if (quota.n >= 12) throw new HttpException('Rate limit', 429);
      await db.query(
        `INSERT INTO road_observations(position,user_id,id,kind,heading,accuracy,observed_at,expires_at,mask)
 VALUES(${point},$3,$4,$5,$6,$7,to_timestamp($8/1000.0),to_timestamp($8/1000.0)+interval '180 days',$9)`,
        [o.lng, o.lat, uid, o.id, o.kind, o.heading, o.accuracy, o.at, mask],
      );
    });
    return prior ?? this.resolve(uid, o.id);
  }
  private async resolve(uid: string, id: string) {
    const [o] = await this.db.query(
      `WITH claimed AS (UPDATE road_observations SET retry_at=now()+interval '30 minutes' WHERE user_id=$1 AND id=$2 AND state='pending' AND retry_at<=now() RETURNING *) SELECT kind,${coords} FROM claimed`,
      [uid, id],
    );
    if (o) {
      const r = await this.catalog.check(o);
      await this.db.query(
        `UPDATE road_observations SET osm=$3,mapillary=$4,state=$5,mask=CASE WHEN $5='known' THEN NULL ELSE mask END,
 expires_at=CASE WHEN $5='known' THEN now()+interval '1 day' ELSE expires_at END WHERE user_id=$1 AND id=$2 AND state='pending'`,
        [uid, id, r.osm, r.mapillary, r.state],
      );
    }
    return this.status(uid, id);
  }
  async status(uid: string, id: string) {
    this.enabled();
    const [row] = await this.db.query(
      `SELECT ${fields} FROM road_observations WHERE user_id=$1 AND id=$2 AND ${active}`,
      [uid, id],
    );
    if (!row) return { id, state: 'expired' };
    return row;
  }
  async nearby(uid: string, p: Area) {
    await this.active(uid, p.tripId);
    return this.db.query(
      `SELECT id,kind,heading,${coords} FROM road_landmarks l WHERE ST_DWithin(l.position,${point},1000)
 AND EXISTS(SELECT 1 FROM road_observations WHERE landmark_id=l.id AND state='approved' AND ${active})
 ORDER BY ST_Distance(position,${point}) LIMIT 100`,
      [p.lng, p.lat],
    );
  }
  async queue(uid: string) {
    this.reviewer(uid);
    return this.db.query(
      `SELECT ${fields},user_id AS owner,source,kind,observed_at,heading,accuracy,${coords},encode(mask,'hex') AS mask FROM road_observations WHERE state='review' AND user_id<>$1 AND ${active} ORDER BY observed_at LIMIT 50`,
      [uid],
    );
  }
  async review(uid: string, r: Review) {
    this.reviewer(uid);
    if (r.owner === uid) throw new ForbiddenException();
    return this.db.transaction(async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('novaway-road-review'))");
      const [o] = await db.query(
        `SELECT kind,heading,${coords} FROM road_observations WHERE user_id=$1 AND id=$2 AND state='review' AND ${active} FOR UPDATE`,
        [r.owner, r.id],
      );
      if (!o) throw new NotFoundException();
      let landmark = null;
      if (r.approve) {
        const args = [o.lng, o.lat, o.kind, o.heading];
        const [existing] = await db.query(
          `SELECT id FROM road_landmarks WHERE kind=$3 AND ST_DWithin(position,${point},25) AND cos(radians(heading-$4))>=cos(radians(30.0)) ORDER BY ST_Distance(position,${point}) LIMIT 1 FOR UPDATE`,
          args,
        );
        landmark =
          existing?.id ??
          (
            await db.query(
              `INSERT INTO road_landmarks(position,kind,heading) VALUES(${point},$3,$4) RETURNING id`,
              args,
            )
          )[0].id;
      }
      const state = r.approve ? 'approved' : 'rejected';
      await db.query(
        "UPDATE road_observations SET state=$3,landmark_id=$4,mask=CASE WHEN $3='rejected' THEN NULL ELSE mask END WHERE user_id=$1 AND id=$2",
        [r.owner, r.id, state, landmark],
      );
      return { id: r.id, state };
    });
  }
  async withdraw(uid: string, id: string) {
    this.enabled();
    await this.db.query('DELETE FROM road_observations WHERE user_id=$1 AND id=$2', [uid, id]);
    return { id };
  }
}
const privateResponse = () => Header('Cache-Control', 'no-store');
@Controller('road-memory')
@UseGuards(JwtAuthGuard)
export class RoadController {
  constructor(private roads: RoadService) {}
  @Post('observe') @HttpCode(200) @privateResponse() observe(@Req() r: User, @Body() b: Observation) {
    return this.roads.observe(r.user.id, b);
  }
  @Post('nearby') @HttpCode(200) @privateResponse() nearby(@Req() r: User, @Body() b: Area) {
    return this.roads.nearby(r.user.id, b);
  }
  @Post('status') @HttpCode(200) @privateResponse() status(@Req() r: User, @Body() b: Key) {
    return this.roads.status(r.user.id, b.id);
  }
  @Post('withdraw') @HttpCode(200) @privateResponse() withdraw(@Req() r: User, @Body() b: Key) {
    return this.roads.withdraw(r.user.id, b.id);
  }
  @Get('queue') @privateResponse() queue(@Req() r: User) {
    return this.roads.queue(r.user.id);
  }
  @Post('review') @HttpCode(200) @privateResponse() review(@Req() r: User, @Body() b: Review) {
    return this.roads.review(r.user.id, b);
  }
}
@Module({ controllers: [RoadController], providers: [RoadService] })
export class RoadModule {}
