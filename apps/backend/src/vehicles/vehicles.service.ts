import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Trip } from '../trips/trip.entity';
import { Vehicle } from './vehicle.entity';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { DocumentProcessor } from '../vehicle-access/document-processor';
import { vehicleManufacturerLink, type RoadVehicleProfile } from '@novaway/shared-types';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';

@Injectable()
export class VehiclesService {
  constructor(
    @InjectRepository(Vehicle)
    private readonly vehiclesRepository: Repository<Vehicle>,
    @Optional() private readonly photos?: DocumentProcessor,
  ) {}

  findAllByUser(userId: string): Promise<Vehicle[]> {
    return this.vehiclesRepository.find({ where: { userId } });
  }

  findById(id: string): Promise<Vehicle | null> {
    return this.vehiclesRepository.findOneBy({ id });
  }

  private profile(value: RoadVehicleProfile): RoadVehicleProfile {
    if (value.geometry_confirmed && ![value.length_mm, value.width_mm, value.height_mm].every(field => typeof field === 'number')) {
      throw new BadRequestException({ error_code: 'VEHICLE_GEOMETRY_INCOMPLETE', message: 'Điền đủ chiều dài, rộng và cao trước khi xác nhận.' });
    }
    return Object.fromEntries(Object.entries({ ...value, source_url: vehicleManufacturerLink(value.source_url) })
      .filter(([, field]) => field !== undefined && field !== null && field !== ''));
  }

  private async preparePhoto(value: string) {
    if (!/^data:image\/jpeg;base64,\/(?:9j\/)[A-Za-z0-9+/]+={0,2}$/.test(value)) {
      throw new BadRequestException({ error_code: 'VEHICLE_PHOTO_INVALID', message: 'Chọn ảnh JPEG chụp phương tiện.' });
    }
    if (!this.photos) throw new ServiceUnavailableException({ error_code: 'VEHICLE_PHOTO_UNAVAILABLE', message: 'Bộ kiểm tra ảnh phương tiện chưa sẵn sàng.' });
    const png = await this.photos.process(value.slice('data:image/jpeg;base64,'.length));
    try { return 'data:image/png;base64,' + png.toString('base64'); }
    finally { png.fill(0); }
  }

  findOwnedRoadPhoto(id: string, userId: string): Promise<Vehicle | null> {
    return this.vehiclesRepository.createQueryBuilder('vehicle').addSelect('vehicle.roadPhoto')
      .where({ id, userId }).getOne();
  }

  async create(userId: string, dto: CreateVehicleDto): Promise<Vehicle> {
    const vehicle = this.vehiclesRepository.create({
      userId,
      type: dto.type,
      licensePlate: dto.license_plate,
      brandModel: dto.brand_model ?? null,
      isActive: false,
      ...(dto.road_profile ? { roadProfile: this.profile(dto.road_profile) } : {}),
      ...(dto.vehicle_photo ? { roadPhoto: await this.preparePhoto(dto.vehicle_photo), roadPhotoKind: 'captured' as const } : {}),
    });
    return this.vehiclesRepository.save(vehicle);
  }

  async update(id: string, userId: string, dto: UpdateVehicleDto): Promise<Vehicle> {
    const vehicle = await this.getOwnedVehicleOrThrow(id, userId);

    const changes: Partial<Vehicle> = {};
    if (dto.license_plate !== undefined) changes.licensePlate = dto.license_plate;
    const modelChanged = (dto.type !== undefined && dto.type !== vehicle.type) ||
      (dto.brand_model !== undefined && dto.brand_model !== vehicle.brandModel);
    if (dto.type !== undefined) changes.type = dto.type;
    if (dto.brand_model !== undefined) changes.brandModel = dto.brand_model;
    if (dto.road_profile) changes.roadProfile = this.profile(dto.road_profile);
    else if (modelChanged) changes.roadProfile = null;
    if (dto.vehicle_photo) {
      changes.roadPhoto = await this.preparePhoto(dto.vehicle_photo);
      changes.roadPhotoKind = 'captured';
    } else if (modelChanged && vehicle.roadPhotoKind === 'reference') {
      changes.roadPhoto = null;
      changes.roadPhotoKind = null;
    }

    if (!Object.keys(changes).length) return vehicle;
    const update = await this.vehiclesRepository.update({ id, userId, deletedAt: IsNull() }, changes);
    if (!update.affected) this.assertOwner(null, userId);
    return Object.assign(vehicle, changes);
  }

  async remove(id: string, userId: string): Promise<void> {
    await this.vehiclesRepository.manager.transaction(async manager => {
      const vehicle = this.assertOwner(await manager.findOne(Vehicle, {
        where: { id }, withDeleted: true, lock: { mode: 'pessimistic_write' },
      }), userId);
      if (vehicle.deletedAt) return;
      if (await manager.existsBy(Trip, { vehicleId: id, status: 'active' })) {
        throw new ConflictException({ error_code: 'VEHICLE_HAS_ACTIVE_TRIP',
          message: 'Hãy kết thúc chuyến đi đang dùng xe này trước khi xóa.' });
      }
      const openAccess = await manager.query(`
        SELECT 1 FROM vehicle_access_agreements
          WHERE vehicle_id = $1 AND status IN ('pending', 'review', 'active', 'return_pending', 'disputed')
        UNION ALL
        SELECT 1 FROM vehicle_authorizations
          WHERE vehicle_id = $1 AND status = 'active' AND revoked_at IS NULL AND expires_at > clock_timestamp()
        LIMIT 1`, [id]);
      if (openAccess.length) {
        throw new ConflictException({ error_code: 'VEHICLE_ACCESS_STILL_OPEN',
          message: 'Hãy đóng hồ sơ mượn, thuê hoặc thu hồi quyền dùng xe đang còn hiệu lực trước khi xóa.' });
      }
      await manager.query('DELETE FROM account_vehicle_selections WHERE vehicle_id = $1', [id]);
      await manager.update(Vehicle, id, { deletedAt: new Date(), isActive: false, roadPhoto: null, roadPhotoKind: null });
    });
  }

  async activate(id: string, userId: string): Promise<Vehicle> {
    await this.getOwnedVehicleOrThrow(id, userId);
    return this.vehiclesRepository.manager.transaction(async (manager) => {
      await manager.update(Vehicle, { userId, isActive: true, deletedAt: IsNull() }, { isActive: false });
      const vehicle = this.assertOwner(await manager.findOne(Vehicle, {
        where: { id }, lock: { mode: 'pessimistic_write' },
      }), userId);
      vehicle.isActive = true;
      return manager.save(vehicle);
    });
  }

  // Public: also reused by VehicleAuthorizationModule, which shares the same
  // "resource exists but you don't own it" 403/404 convention on vehicle IDs.
  async getOwnedVehicleOrThrow(id: string, userId: string): Promise<Vehicle> {
    return this.assertOwner(await this.vehiclesRepository.findOneBy({ id }), userId);
  }

  private assertOwner(vehicle: Vehicle | null, userId: string): Vehicle {
    if (!vehicle) {
      throw new NotFoundException({ error_code: 'NOT_FOUND', message: 'Phương tiện không tồn tại.' });
    }
    if (vehicle.userId !== userId) {
      throw new ForbiddenException({
        error_code: 'NOT_VEHICLE_OWNER',
        message: 'Bạn không sở hữu phương tiện này.',
      });
    }

    return vehicle;
  }
}
