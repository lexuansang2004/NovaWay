import { Column, Entity, PrimaryColumn } from 'typeorm';

// Derived encrypted descriptor only. No raw image/crop/video storage.
@Entity('driver_face_profiles')
export class DriverFaceProfile {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'user_id', type: 'uuid', unique: true }) userId!: string;
  @Column({ name: 'model_version', length: 100 }) modelVersion!: string;
  @Column({ name: 'key_id', length: 50 }) keyId!: string;
  @Column({ name: 'template_ciphertext', type: 'bytea', select: false }) ciphertext!: Buffer;
  @Column({ name: 'template_iv', type: 'bytea', select: false }) iv!: Buffer;
  @Column({ name: 'template_tag', type: 'bytea', select: false }) tag!: Buffer;
  @Column({ name: 'consent_at', type: 'timestamptz' }) consentAt!: Date;
  @Column({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt!: Date;
}
