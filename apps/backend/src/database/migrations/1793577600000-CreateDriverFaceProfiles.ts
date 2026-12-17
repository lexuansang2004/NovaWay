import { MigrationInterface, QueryRunner } from 'typeorm';

// Owner selected encrypted derived references,30d/early delete (ID-B01).
export class CreateDriverFaceProfiles1793577600000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE driver_face_profiles (
      id UUID PRIMARY KEY, user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      model_version VARCHAR(100) NOT NULL, key_id VARCHAR(50) NOT NULL,
      template_ciphertext BYTEA NOT NULL CHECK (octet_length(template_ciphertext)=512),
      template_iv BYTEA NOT NULL CHECK (octet_length(template_iv)=12),
      template_tag BYTEA NOT NULL CHECK (octet_length(template_tag)=16),
      consent_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL CHECK (expires_at = created_at + INTERVAL '720 hours')
    )`);
    await q.query('CREATE INDEX idx_driver_face_profiles_expiry ON driver_face_profiles(expires_at)');
  }
  async down(q: QueryRunner): Promise<void> { await q.query('DROP TABLE driver_face_profiles'); }
}
