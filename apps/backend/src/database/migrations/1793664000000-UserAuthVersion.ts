import { MigrationInterface, QueryRunner } from 'typeorm';
export class UserAuthVersion1793664000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> { await q.query('ALTER TABLE users ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0 CHECK (auth_version >= 0)'); }
  async down(q: QueryRunner): Promise<void> { await q.query('ALTER TABLE users DROP COLUMN auth_version'); }
}
