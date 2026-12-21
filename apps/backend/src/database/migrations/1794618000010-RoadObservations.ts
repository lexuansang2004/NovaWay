import type { MigrationInterface, QueryRunner } from 'typeorm';
export class RoadObservations1794618000010 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE road_landmarks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('stop','light')),
 position geography(Point,4326) NOT NULL,heading float8 NOT NULL)`);
    await q.query('CREATE INDEX road_landmarks_gist ON road_landmarks USING gist(position)');
    await q.query(`CREATE TABLE road_observations(
 user_id uuid REFERENCES users(id) ON DELETE CASCADE, id uuid NOT NULL, PRIMARY KEY(user_id,id),
 source text NOT NULL DEFAULT 'novaway_camera' CHECK(source='novaway_camera'),
 kind text NOT NULL CHECK(kind IN ('stop','light')),position geography(Point,4326) NOT NULL,
 heading float8 NOT NULL CHECK(heading>=0 AND heading<360),accuracy float8 NOT NULL CHECK(accuracy BETWEEN 0 AND 15),
 observed_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
 mask bytea CHECK(octet_length(mask)=288),osm text NOT NULL DEFAULT 'unknown',mapillary text NOT NULL DEFAULT 'unknown',
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','known','review','approved','rejected')),
 retry_at timestamptz NOT NULL DEFAULT now(),landmark_id uuid REFERENCES road_landmarks(id),
 CHECK(state!='approved' OR (landmark_id IS NOT NULL AND osm='miss' AND mapillary='miss')))`);
    await q.query('CREATE INDEX road_obs_lookup ON road_observations(landmark_id,expires_at)');
    await q.query('CREATE INDEX road_obs_retry ON road_observations(state,retry_at)');
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE road_observations,road_landmarks');
  }
}
