import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccountPresence1794618000004 implements MigrationInterface {
  name = 'AddAccountPresence1794618000004';

  async up(query: QueryRunner): Promise<void> {
    await query.query('ALTER TABLE account_contact_cards ADD COLUMN presence_visible boolean NOT NULL DEFAULT false');
    await query.query(`CREATE TABLE account_presence (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_id uuid NOT NULL, last_seen_at timestamptz NOT NULL,
      PRIMARY KEY (user_id, session_id)
    )`);
  }

  async down(query: QueryRunner): Promise<void> {
    await query.query('DROP TABLE account_presence');
    await query.query('ALTER TABLE account_contact_cards DROP COLUMN presence_visible');
  }
}
