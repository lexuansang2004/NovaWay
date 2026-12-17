import { MigrationInterface, QueryRunner } from 'typeorm';

export class ArchiveVehicles1794618000007 implements MigrationInterface {
  name = 'ArchiveVehicles1794618000007';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE vehicles ADD COLUMN deleted_at timestamptz');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE vehicles DROP COLUMN deleted_at');
  }
}
