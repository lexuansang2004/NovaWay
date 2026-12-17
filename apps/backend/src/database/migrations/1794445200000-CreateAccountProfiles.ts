import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAccountProfiles1794445200000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE account_profiles (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL CHECK (revision >= 1),
      key_id VARCHAR(50), ciphertext BYTEA, iv BYTEA, tag BYTEA,
      consent_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL,
      CONSTRAINT account_profile_payload_complete CHECK (
        (key_id IS NULL AND ciphertext IS NULL AND iv IS NULL AND tag IS NULL AND consent_at IS NULL)
        OR (key_id IS NOT NULL AND ciphertext IS NOT NULL AND iv IS NOT NULL AND tag IS NOT NULL
          AND consent_at IS NOT NULL AND octet_length(ciphertext) BETWEEN 1 AND 8192
          AND octet_length(iv)=12 AND octet_length(tag)=16)
      )
    )`);
  }
  async down(q: QueryRunner): Promise<void> { await q.query('DROP TABLE account_profiles'); }
}
