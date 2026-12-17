import { BadRequestException, ConflictException, Injectable, Optional } from '@nestjs/common';
import { VehicleUseService } from '../vehicle-access/vehicle-use.service';
import { DriverProfileService } from './driver-profile.service';
import { identityUnavailable } from './local-face-extractor';
import { Trip } from '../trips/trip.entity';
import { Vehicle } from '../vehicles/vehicle.entity';
import { BiometricVerification } from '../biometric/biometric-verification.entity';

export const LOCAL_TRIP_PROVIDER = 'local-sface-presentation-v1';
export interface LocalStartCommand { request_id: string; vehicle_id: string; consent: boolean; presentation_consent: boolean; frames: string[] }
const conflict = () => new ConflictException({ error_code: 'TRIP_REQUEST_CONFLICT', message: 'Yêu cầu chuyến đi chưa hợp lệ. Hãy kiểm tra lại trạng thái.' });

@Injectable()
export class LocalTripStartService {
  constructor(private readonly profiles: DriverProfileService,@Optional() private readonly access?:VehicleUseService) {}
  async start(userId: string, command: LocalStartCommand): Promise<Trip> {
    if (!this.profiles.enabled()) throw identityUnavailable();
    if (command.consent !== true) throw new BadRequestException({ error_code: 'CONSENT_REQUIRED', message: 'Cần đồng ý chia sẻ vị trí trước chuyến đi.' });
    if (command.presentation_consent !== true) throw new BadRequestException({ error_code: 'DRIVER_PRESENTATION_CONSENT_REQUIRED', message: 'Cần xác nhận giới hạn của đối chiếu cục bộ.' });
    try {
      return await this.profiles.withProfileLock(userId, async m => {
        const previous = await m.findOne(Trip, { where: { id: command.request_id } });
        if (previous) {
          if (previous.userId !== userId || previous.vehicleId !== command.vehicle_id) throw conflict();
          const proof = await m.findOne(BiometricVerification, { where: { id: previous.biometricVerificationId } });
          if (proof?.provider !== LOCAL_TRIP_PROVIDER) throw conflict();
          return previous;
        }
        const vehicle = await m.findOne(Vehicle, { where: { id: command.vehicle_id }, lock: { mode: 'pessimistic_write' } });
        if (!vehicle || (!this.access?.enabled() && (vehicle.userId !== userId || !vehicle.isActive))) {
          throw new BadRequestException({ error_code: 'NO_ACTIVE_VEHICLE', message: 'Hãy chọn phương tiện đang dùng thuộc tài khoản này.' });
        }
        const authorizationId=this.access?.enabled()?await this.access.assertCanUse(m,userId,vehicle!.id):null;
        const active = await m.findOne(Trip, { where: [{ userId, status: 'active' }, { vehicleId: vehicle.id, status: 'active' }] });
        if (active) throw new ConflictException({ error_code: 'TRIP_ALREADY_ACTIVE', message: 'Tài khoản hoặc phương tiện đang có chuyến đi. Hãy kiểm tra chuyến hiện tại.' });
        await this.profiles.assertMatch(m, userId, command.frames);
        if(this.access?.enabled())await this.access.assertCanUse(m,userId,vehicle!.id);
        const proof = await m.save(BiometricVerification, Object.assign(new BiometricVerification(), {
          userId, vehicleId: vehicle.id, vehicleAuthorizationId: authorizationId, result: 'success', provider: LOCAL_TRIP_PROVIDER,
        }));
        return m.save(Trip, Object.assign(new Trip(), {
          id: command.request_id, userId, vehicleId: vehicle.id, biometricVerificationId: proof.id,
          status: 'active', consentAt: new Date(), endedAt: null,
        }));
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException({ error_code: 'TRIP_ALREADY_ACTIVE', message: 'Yêu cầu trùng hoặc chuyến đi đã hoạt động. Hãy kiểm tra lại trạng thái.' });
      throw error;
    }
  }
}
