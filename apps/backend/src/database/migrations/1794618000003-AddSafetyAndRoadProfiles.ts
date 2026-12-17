import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSafetyAndRoadProfiles1794618000003 implements MigrationInterface {
  name = 'AddSafetyAndRoadProfiles1794618000003';

  async up(query: QueryRunner): Promise<void> {
    await query.query('ALTER TABLE account_contact_cards ADD COLUMN safety_email_visible boolean NOT NULL DEFAULT false');
    await query.query('ALTER TABLE vehicles ADD COLUMN road_profile jsonb, ADD COLUMN road_photo text, ADD COLUMN road_photo_kind varchar(12)');
    await query.query("ALTER TABLE vehicles ADD CONSTRAINT vehicle_road_photo_kind_check CHECK ((road_photo_kind IS NULL AND road_photo IS NULL) OR (road_photo_kind IS NOT NULL AND road_photo_kind IN ('captured','reference') AND road_photo IS NOT NULL))");
  }

  async down(query: QueryRunner): Promise<void> {
    await query.query('ALTER TABLE vehicles DROP CONSTRAINT vehicle_road_photo_kind_check, DROP COLUMN road_photo_kind, DROP COLUMN road_photo, DROP COLUMN road_profile');
    await query.query('ALTER TABLE account_contact_cards DROP COLUMN safety_email_visible');
  }
}

