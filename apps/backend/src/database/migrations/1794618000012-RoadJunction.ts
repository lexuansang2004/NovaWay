import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RoadJunction1794618000012 implements MigrationInterface {
  private async update(q: QueryRunner, include: boolean) {
    const kinds = include ? "'stop','light','tjunction'" : "'stop','light'";
    for (const table of ['road_landmarks', 'road_observations']) {
      await q.query(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_kind_check,
        ADD CONSTRAINT ${table}_kind_check CHECK (kind IN (${kinds}))`);
    }
  }
  async up(q: QueryRunner) { await this.update(q, true); }
  // A rollback with existing junctions must fail rather than erase observations.
  async down(q: QueryRunner) { await this.update(q, false); }
}
