import { BadRequestException, ConflictException, Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { AccountProfile } from './account-profile.entity';
import { SaveAccountProfileDto } from './account-profile.dto';
import { normalizePersonalProfile, PersonalProfile } from './personal-profile';
import { decryptPersonalProfile, encryptPersonalProfile } from './personal-profile-crypto';

export interface AccountProfileSnapshot {
  revision: number; profile: PersonalProfile | null;
  verification_status: 'not_submitted' | 'self_declared'; updated_at: string | null;
}
const unavailable = () => new ServiceUnavailableException({ error_code: 'PROFILE_UNAVAILABLE', message: 'Hồ sơ chưa sẵn sàng. Dữ liệu đang có được giữ nguyên; vui lòng thử lại.' });
const stale = () => new ConflictException({ error_code: 'PROFILE_REVISION_CONFLICT', message: 'Hồ sơ đã thay đổi ở nơi khác. Hãy tải lại bản mới trước khi lưu hoặc xóa.' });

@Injectable()
export class AccountProfileService implements OnModuleDestroy {
  private readonly key: Buffer | null;
  private readonly keyId: string;
  constructor(private readonly db: DataSource, private readonly config: ConfigService) {
    const key = config.get<string>('ACCOUNT_PROFILE_ENCRYPTION_KEY');
    this.key = key && /^[a-fA-F0-9]{64}$/.test(key) ? Buffer.from(key, 'hex') : null;
    this.keyId = config.get<string>('ACCOUNT_PROFILE_KEY_ID') ?? 'local-account-v1';
  }
  onModuleDestroy(): void { this.key?.fill(0); }
  private async locked<T>(id: string, work: (m: EntityManager) => Promise<T>): Promise<T> {
    if (!this.key || this.config.get<boolean>('ACCOUNT_PROFILE_ENABLED') !== true || this.config.get<string>('NODE_ENV') === 'production') throw unavailable();
    try {
      return await this.db.transaction(async m => {
        await m.query("SET LOCAL lock_timeout = '2s'");
        await m.query("SET LOCAL statement_timeout = '5s'");
        await m.query("SET LOCAL idle_in_transaction_session_timeout = '10s'");
        await m.query("SELECT pg_advisory_xact_lock(hashtextextended('novaway-account-profile:' || $1, 0))", [id]);
        return work(m);
      });
    } catch (e) {
      if (e instanceof BadRequestException || e instanceof ConflictException) throw e;
      // Never include database errors, query parameters or decrypted fields.
      throw unavailable();
    }
  }
  private snapshot(row: AccountProfile | null): AccountProfileSnapshot {
    if (!row?.ciphertext) return { revision: row?.revision ?? 0, profile: null, verification_status: 'not_submitted', updated_at: null };
    if (row.keyId !== this.keyId) throw unavailable();
    return { revision: row.revision, profile: decryptPersonalProfile(row, this.key!),
      verification_status: 'self_declared', updated_at: row.updatedAt.toISOString() };
  }
  get(id: string): Promise<AccountProfileSnapshot> {
    return this.locked(id, async m => this.snapshot(await m.findOneBy(AccountProfile, { userId: id })));
  }
  async save(id: string, dto: SaveAccountProfileDto): Promise<AccountProfileSnapshot> {
    if (dto.consent !== true) throw new BadRequestException({ error_code: 'PROFILE_CONSENT_REQUIRED', message: 'Cần đồng ý lưu thông tin hồ sơ trước khi lưu.' });
    const data = normalizePersonalProfile(dto.profile);
    return this.locked(id, async m => {
      const old = await m.findOneBy(AccountProfile, { userId: id });
      if ((old?.revision ?? 0) !== dto.expected_revision) throw stale();
      // Refuse to replace an unreadable existing record, including on key changes.
      if (old?.ciphertext) this.snapshot(old);
      const now = new Date();
      const row = Object.assign(new AccountProfile(), { userId: id, revision: (old?.revision ?? 0) + 1,
        keyId: this.keyId, consentAt: now, updatedAt: now });
      encryptPersonalProfile(row, data, this.key!);
      await m.save(AccountProfile, row);
      return this.snapshot(row);
    });
  }
  async remove(id: string, revision: number): Promise<void> {
    if (!Number.isSafeInteger(revision) || revision < 0) throw new BadRequestException({ error_code: 'VALIDATION_ERROR', message: 'Phiên bản hồ sơ chưa hợp lệ.' });
    return this.locked(id, async m => {
      const old = await m.findOneBy(AccountProfile, { userId: id });
      if ((old?.revision ?? 0) !== revision) throw stale();
      await m.save(AccountProfile, Object.assign(new AccountProfile(), { userId: id, revision: revision + 1,
        keyId: null, consentAt: null, ciphertext: null, iv: null, tag: null, updatedAt: new Date() }));
    });
  }
}
