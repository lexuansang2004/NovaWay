import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFriendPresenceMinutes1794618000005 implements MigrationInterface {
  name = 'AddFriendPresenceMinutes1794618000005';

  async up(query: QueryRunner): Promise<void> {
    await query.query('ALTER TABLE account_contact_cards ADD COLUMN presence_last_seen_at timestamptz');
    await query.query(`INSERT INTO account_contact_cards (user_id, presence_last_seen_at)
      SELECT user_id, max(last_seen_at) FROM account_presence GROUP BY user_id
      ON CONFLICT(user_id) DO UPDATE SET presence_last_seen_at=EXCLUDED.presence_last_seen_at`);
  }

  async down(query: QueryRunner): Promise<void> {
    await query.query('ALTER TABLE account_contact_cards DROP COLUMN presence_last_seen_at');
  }
}
