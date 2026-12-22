import type { MigrationInterface, QueryRunner } from 'typeorm';
export class RoadConsensus1794618000011 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query('ALTER TABLE road_landmarks ADD COLUMN trusted_origin uuid REFERENCES users(id) ON DELETE SET NULL');
    await q.query('CREATE INDEX road_vote_owner ON road_observations(user_id,landmark_id,expires_at)');
    await q.query(`CREATE VIEW road_consensus AS
 SELECT l.id AS landmark, count(DISTINCT o.user_id)::int AS votes,
 CASE WHEN bool_or(o.state='approved') THEN 1
      WHEN bool_or(o.user_id=l.trusted_origin) THEN 3 ELSE 4 END AS required
 FROM road_landmarks l JOIN road_observations o ON o.landmark_id=l.id
 WHERE o.expires_at>now() AND o.state IN ('review','approved') AND o.osm='miss' AND o.mapillary='miss'
 GROUP BY l.id`);
    await q.query(`CREATE VIEW road_trust AS
 SELECT o.user_id,least(100,greatest(0,10*(count(DISTINCT o.landmark_id)
 FILTER(WHERE c.votes>=4 AND o.state IN ('review','approved'))-
 count(*) FILTER(WHERE o.state='rejected'))))::int AS score
 FROM road_observations o LEFT JOIN road_consensus c ON c.landmark=o.landmark_id
 WHERE o.expires_at>now() GROUP BY o.user_id`);
  }
  async down(q: QueryRunner) {
    await q.query('DROP VIEW road_trust, road_consensus');
    await q.query('DROP INDEX road_vote_owner');
    await q.query('ALTER TABLE road_landmarks DROP COLUMN trusted_origin');
  }
}
