import { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateVehicleIntroductions1794618000001 implements MigrationInterface {
  name='CreateVehicleIntroductions1794618000001';
  async up(q:QueryRunner):Promise<void>{
    await q.query(`CREATE TABLE vehicle_introductions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), vehicle_id UUID NOT NULL REFERENCES vehicles(id),
      owner_id UUID NOT NULL REFERENCES users(id), token_hash CHAR(64) UNIQUE NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ, CHECK(expires_at>created_at)
    )`);
    await q.query(`CREATE INDEX idx_vehicle_introductions_owner ON vehicle_introductions(owner_id,vehicle_id)`);
    await q.query(`CREATE TABLE vehicle_discovery_receipts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(id),
      introduction_id UUID NOT NULL REFERENCES vehicle_introductions(id), vehicle_id UUID NOT NULL REFERENCES vehicles(id),
      owner_id UUID NOT NULL REFERENCES users(id), expires_at TIMESTAMPTZ NOT NULL,
      UNIQUE(user_id,introduction_id)
    )`);
  }
  async down(q:QueryRunner):Promise<void>{await q.query('DROP TABLE vehicle_discovery_receipts');await q.query('DROP TABLE vehicle_introductions');}
}
