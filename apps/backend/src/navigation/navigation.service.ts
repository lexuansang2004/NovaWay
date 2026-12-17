import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { Trip } from '../trips/trip.entity';
import { VehiclesService } from '../vehicles/vehicles.service';
import { VehicleAuthorizationService } from '../vehicle-authorization/vehicle-authorization.service';
import { VehicleUseService } from '../vehicle-access/vehicle-use.service';
import { NAVIGATION_PROVIDER, NavigationProvider } from './navigation-provider';
import { DestinationSearchDto, NavigationRouteDto } from './navigation.dto';
import { navigationUnavailable } from './navigation-errors';
@Injectable()
export class NavigationService {
  constructor(private readonly config: ConfigService, private readonly source: DataSource, private readonly vehicles: VehiclesService,
    private readonly legacyAccess: VehicleAuthorizationService, private readonly access: VehicleUseService, @Inject(NAVIGATION_PROVIDER) private readonly provider: NavigationProvider) {}
  enabled() { return this.config.get<boolean>('LOCAL_NAVIGATION_ENABLED') === true && this.config.get<string>('NODE_ENV') !== 'production'; }
  private async authorize(user: string, id: string) {
    if (!this.enabled()) throw navigationUnavailable();
    const trip = await this.source.getRepository(Trip).findOne({ where: { id, userId: user } });
    if (!trip) throw new NotFoundException({ error_code: 'NOT_FOUND', message: 'Không tìm thấy chuyến đi.' });
    if (trip.status !== 'active') throw new ConflictException({ error_code: 'TRIP_NOT_ACTIVE', message: 'Chuyến đi đã kết thúc. Hãy kiểm tra lại chuyến hiện tại.' });
    const vehicle = await this.vehicles.findById(trip.vehicleId); if (!vehicle) throw navigationUnavailable();
    const denied = () => new ForbiddenException({ error_code: 'NOT_AUTHORIZED_FOR_VEHICLE', message: 'Quyền sử dụng phương tiện đã thay đổi. Hãy kiểm tra lại.' });
    if (this.access.enabled()) {
      try { await this.access.db.run(m => this.access.assertCanUse(m, user, vehicle.id, false)); }
      catch (error) { if (error instanceof BadRequestException) throw denied(); throw error; }
    } else if (vehicle.userId !== user && !await this.legacyAccess.findActiveForBorrower(vehicle.id, user)) throw denied();
    return vehicle;
  }
  async destinations(user: string, dto: DestinationSearchDto) {
    await this.authorize(user, dto.trip_id);
    const query = dto.query.trim();
    if (query.length < 3) throw new BadRequestException({ error_code: 'VALIDATION_ERROR', message: 'Nhập ít nhất ba ký tự để tìm điểm đến.' });
    const items = await this.provider.destinations(query, dto.at); await this.authorize(user, dto.trip_id); return { items };
  }
  async routes(user: string, dto: NavigationRouteDto) {
    const vehicle = await this.authorize(user, dto.trip_id), age = Date.now() - Date.parse(dto.origin_timestamp);
    if (!Number.isFinite(age) || age > 30000 || age < -1000) throw new BadRequestException({ error_code: 'NAV_ORIGIN_STALE', message: 'Vị trí xuất phát đã cũ. Hãy lấy lại vị trí rồi tính tuyến.' });
    const rad = Math.PI / 180, dlat = (dto.destination.lat - dto.origin.lat) * rad, dlng = (dto.destination.lng - dto.origin.lng) * rad;
    const km = 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin(dlat / 2) ** 2 + Math.cos(dto.origin.lat * rad) * Math.cos(dto.destination.lat * rad) * Math.sin(dlng / 2) ** 2)));
    if (km > 250) throw new BadRequestException({ error_code: 'VALIDATION_ERROR', message: 'Bản chạy này hỗ trợ điểm đến trong phạm vi 250 km.' });
    const result = await this.provider.routes(vehicle.type === 'motorbike' ? 'scooter' : 'car', dto.origin, dto.destination); await this.authorize(user, dto.trip_id); return result;
  }
}
