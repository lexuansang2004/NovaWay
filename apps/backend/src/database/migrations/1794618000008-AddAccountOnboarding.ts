import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccountOnboarding1794618000008 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users
      ADD COLUMN onboarding_seen_at timestamptz,
      ADD COLUMN terms_version varchar(32),
      ADD COLUMN terms_accepted_at timestamptz,
      ADD CONSTRAINT users_terms_acceptance_pair CHECK ((terms_version IS NULL) = (terms_accepted_at IS NULL))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users
      DROP CONSTRAINT users_terms_acceptance_pair,
      DROP COLUMN terms_accepted_at,
      DROP COLUMN terms_version,
      DROP COLUMN onboarding_seen_at`);
  }
}
