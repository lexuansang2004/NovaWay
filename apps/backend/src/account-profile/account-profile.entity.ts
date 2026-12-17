import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('account_profiles')
export class AccountProfile {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' }) userId!: string;
  @Column({ type: 'integer' }) revision!: number;
  @Column({ name: 'key_id', type: 'varchar', length: 50, nullable: true }) keyId!: string | null;
  @Column({ type: 'bytea', nullable: true }) ciphertext!: Buffer | null;
  @Column({ type: 'bytea', nullable: true }) iv!: Buffer | null;
  @Column({ type: 'bytea', nullable: true }) tag!: Buffer | null;
  @Column({ name: 'consent_at', type: 'timestamptz', nullable: true }) consentAt!: Date | null;
  @Column({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}
