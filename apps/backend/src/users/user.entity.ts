import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Matches docs/DATA_MODEL.md §2.1 (migration: 1721260000001-CreateUsersTable).
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  @Column({ name: 'password_hash', type: 'text' })
  passwordHash!: string;

  @Column({ name: 'auth_version', type: 'integer', default: 0 })
  authVersion?: number;

  @Column({ name: 'onboarding_seen_at', type: 'timestamptz', nullable: true })
  onboardingSeenAt?: Date | null;

  @Column({ name: 'terms_version', type: 'varchar', length: 32, nullable: true })
  termsVersion?: string | null;

  @Column({ name: 'terms_accepted_at', type: 'timestamptz', nullable: true })
  termsAcceptedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
