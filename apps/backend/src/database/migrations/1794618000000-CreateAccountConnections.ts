import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAccountConnections1794618000000 implements MigrationInterface {
  name = 'CreateAccountConnections1794618000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE users ADD COLUMN public_handle VARCHAR(48) NOT NULL DEFAULT ('nwu_' || encode(gen_random_bytes(18), 'hex')) UNIQUE`);
    await q.query(`CREATE TABLE account_contact_cards (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      public_name VARCHAR(80) NOT NULL DEFAULT '', discoverable BOOLEAN NOT NULL DEFAULT true
    )`);
    await q.query(`CREATE TABLE account_connections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_low UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_high UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      state VARCHAR(16) NOT NULL CHECK(state IN ('pending','accepted','rejected')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      UNIQUE(user_low,user_high), CHECK(user_low<user_high), CHECK(requested_by IN(user_low,user_high))
    )`);
    await q.query(`CREATE TABLE account_blocks (
      blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY(blocker_id,target_id), CHECK(blocker_id<>target_id)
    )`);
    await q.query(`CREATE INDEX idx_connections_recipient ON account_connections(user_high,state)`);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE account_blocks');
    await q.query('DROP TABLE account_connections');
    await q.query('DROP TABLE account_contact_cards');
    await q.query('ALTER TABLE users DROP COLUMN public_handle');
  }
}
