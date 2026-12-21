import type { MigrationInterface, QueryRunner } from 'typeorm';

export class NanoPreferences1794618000009 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE nano_preferences (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      brief boolean NOT NULL DEFAULT false, major boolean NOT NULL DEFAULT false,
      confirmed_at timestamptz NOT NULL DEFAULT now())`);
    await q.query(`CREATE TABLE nano_usage (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      day date NOT NULL, calls int NOT NULL CHECK(calls BETWEEN 1 AND 30))`);
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE nano_usage, nano_preferences');
  }
}
