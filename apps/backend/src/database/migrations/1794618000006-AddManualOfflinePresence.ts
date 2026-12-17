import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddManualOfflinePresence1794618000006 implements MigrationInterface {
  name = 'AddManualOfflinePresence1794618000006';

  async up(query: QueryRunner): Promise<void> {
    await query.query(`ALTER TABLE account_contact_cards ADD COLUMN presence_offline_since_at timestamptz,
      ADD CONSTRAINT account_presence_offline_requires_visibility
      CHECK (presence_visible OR presence_offline_since_at IS NULL)`);
  }

  async down(query: QueryRunner): Promise<void> {
    await query.query('ALTER TABLE account_contact_cards DROP COLUMN presence_offline_since_at');
  }
}
