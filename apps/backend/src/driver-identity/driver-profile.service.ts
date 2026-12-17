import { BadRequestException, ForbiddenException, Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { VehicleUseService } from '../vehicle-access/vehicle-use.service';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { DataSource, EntityManager, LessThanOrEqual, Repository } from 'typeorm';
import { UsersService } from '../users/users.service';
import { VehiclesService } from '../vehicles/vehicles.service';
import { DriverFaceProfile } from './driver-face-profile.entity';
import { FaceExtractor, identityUnavailable } from './local-face-extractor';
import { decryptDescriptor, encryptDescriptor, FACE_MODEL_VERSION, PROFILE_TTL_MS, validateDescriptor } from './profile-crypto';

export interface ProfileStatus {
  enabled: boolean; enrolled: boolean; expires_at: string | null;
  retention_days: 30; presentation_only: true;
}

@Injectable()
export class DriverProfileService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DriverReferenceLifecycle');
  private readonly key: Buffer | null;
  private timer?: ReturnType<typeof setInterval>;
  private cleaning = false;

  constructor(
    @InjectRepository(DriverFaceProfile) private readonly profiles: Repository<DriverFaceProfile>,
    private readonly db: DataSource,
    private readonly config: ConfigService,
    private readonly users: UsersService,
    private readonly vehicles: VehiclesService,
    private readonly extractor: FaceExtractor,
    @Optional() private readonly access?: VehicleUseService,
  ) {
    const hex = config.get<string>('LOCAL_FACE_ENCRYPTION_KEY');
    this.key = hex && /^[a-fA-F0-9]{64}$/.test(hex) ? Buffer.from(hex, 'hex') : null;
  }

  enabled(): boolean {
    return this.config.get<boolean>('LOCAL_FACE_ENABLED') === true &&
      this.config.get<string>('NODE_ENV') !== 'production' && !!this.key;
  }

  async onModuleInit(): Promise<void> {
    await this.cleanup();
    this.timer = setInterval(() => { void this.cleanup(); }, 60_000);
    this.timer.unref();
  }
  onModuleDestroy(): void { clearInterval(this.timer); this.key?.fill(0); }

  async withProfileLock<T>(userId: string, work: (m: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(async (m) => {
        await m.query("SET LOCAL lock_timeout = '2s'");
        await m.query("SET LOCAL statement_timeout = '5s'");
        await m.query("SET LOCAL idle_in_transaction_session_timeout = '30s'");
        await m.query("SELECT pg_advisory_xact_lock(hashtextextended('novaway-driver-profile:' || $1, 0))", [userId]);
        return work(m);
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code && ['55P03', '57014', '40P01', '25P03'].includes(code)) throw identityUnavailable();
      throw error;
    }
  }

  async status(userId: string): Promise<ProfileStatus> {
    const p = await this.profiles.findOneBy({ userId });
    const enrolled = !!p && p.expiresAt.getTime() > Date.now();
    return { enabled: this.enabled(), enrolled, expires_at: enrolled ? p!.expiresAt.toISOString() : null,
      retention_days: 30, presentation_only: true };
  }

  async enroll(userId: string, password: string, consent: boolean, frames: string[]): Promise<ProfileStatus> {
    if (!this.enabled()) throw identityUnavailable();
    if (consent !== true) throw new BadRequestException({ error_code: 'DRIVER_CONSENT_REQUIRED', message: 'Cần đồng ý riêng cho mẫu nhận diện.' });
    const user = await this.users.findById(userId);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ForbiddenException({ error_code: 'DRIVER_REAUTH_REQUIRED', message: 'Mật khẩu hiện tại chưa đúng.' });
    }
    const hasVehicle=this.access?.enabled()?await this.access.db.run(m=>this.access!.hasAccess(m,userId)):(await this.vehicles.findAllByUser(userId)).length>0;
    if (!hasVehicle) {
      throw new BadRequestException({ error_code: 'DRIVER_VEHICLE_REQUIRED', message: 'Hãy đăng ký phương tiện trước khi đăng ký nhận diện tài xế.' });
    }
    await this.withProfileLock(userId, async (m) => {
      const descriptor = await this.extractor.extract(frames);
      try {
        const now = new Date();
        const p = Object.assign(new DriverFaceProfile(), {
          id: randomUUID(), userId, modelVersion: FACE_MODEL_VERSION,
          keyId: this.config.getOrThrow<string>('LOCAL_FACE_KEY_ID'),
          createdAt: now, consentAt: now, expiresAt: new Date(now.getTime() + PROFILE_TTL_MS),
        });
        encryptDescriptor(p, descriptor, this.key!);
        await m.delete(DriverFaceProfile, { userId });
        await m.save(DriverFaceProfile, p);
      } finally { descriptor.fill(0); }
    });
    return this.status(userId);
  }

  async remove(userId: string): Promise<void> {
    await this.withProfileLock(userId, async (m) => { await m.delete(DriverFaceProfile, { userId }); });
  }

  async cleanup(): Promise<void> {
    if (this.cleaning) return;
    this.cleaning = true;
    try {
      const cutoff = new Date();
      const expired = await this.profiles.find({ where: { expiresAt: LessThanOrEqual(cutoff) }, take: 100 });
      for (const row of expired) {
        await this.withProfileLock(row.userId, async (m) => {
          await m.delete(DriverFaceProfile, { id: row.id, expiresAt: LessThanOrEqual(cutoff) });
        });
      }
    } catch {
      // No exception/SQL/input payload: sensitive request values must not leak.
      this.logger.error('Expired driver reference cleanup incomplete; logical expiry remains enforced.');
    } finally { this.cleaning = false; }
  }

  // Internal transaction collaborator; callers must hold withProfileLock until commit.
  async assertMatch(m: EntityManager, userId: string, frames: string[]): Promise<void> {
    if (!this.enabled()) throw identityUnavailable();
    const profile = await m.findOne(DriverFaceProfile, { where: { userId }, select: {
      id: true, userId: true, modelVersion: true, keyId: true, ciphertext: true, iv: true, tag: true,
      consentAt: true, createdAt: true, expiresAt: true,
    } });
    const required = () => new BadRequestException({ error_code: 'DRIVER_PROFILE_REQUIRED', message: 'Cần đăng ký mẫu nhận diện còn hiệu lực trước chuyến đi.' });
    if (!profile || profile.expiresAt.getTime() <= Date.now()) throw required();
    if (profile.modelVersion !== FACE_MODEL_VERSION || profile.keyId !== this.config.get<string>('LOCAL_FACE_KEY_ID')) throw identityUnavailable();
    let reference: Buffer | undefined, probe: Buffer | undefined;
    try {
      try { reference = decryptDescriptor(profile, this.key!); } catch { throw identityUnavailable(); }
      probe = await this.extractor.extract(frames);
      try { validateDescriptor(probe); } catch { throw identityUnavailable(); }
      if (profile.expiresAt.getTime() <= Date.now()) throw required();
      let similarity = 0;
      for (let i = 0; i < 128; i++) similarity += reference.readFloatLE(i * 4) * probe.readFloatLE(i * 4);
      if (!Number.isFinite(similarity) || similarity < 0.55) {
        throw new ForbiddenException({ error_code: 'DRIVER_NOT_MATCHED', message: 'Khuôn mặt chưa khớp mẫu đã đăng ký. Chuyến đi chưa được bắt đầu.' });
      }
    } finally { reference?.fill(0); probe?.fill(0); }
  }
}
