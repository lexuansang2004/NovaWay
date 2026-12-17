import { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateVehicleAccessAgreements1794618000002 implements MigrationInterface{
  name='CreateVehicleAccessAgreements1794618000002';
  async up(q:QueryRunner):Promise<void>{
    await q.query(`CREATE TABLE vehicle_access_agreements(
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),vehicle_id UUID NOT NULL REFERENCES vehicles(id),
      owner_id UUID NOT NULL REFERENCES users(id),driver_id UUID NOT NULL REFERENCES users(id),created_by UUID NOT NULL REFERENCES users(id),
      kind VARCHAR(8) NOT NULL CHECK(kind IN('borrow','rent')),
      status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK(status IN('pending','review','active','return_pending','disputed','archived','rejected','withdrawn','revoked')),
      current_revision INTEGER NOT NULL DEFAULT 1 CHECK(current_revision>0),current_hash CHAR(64) NOT NULL,
      starts_on DATE NOT NULL,ends_on DATE,open_ended BOOLEAN NOT NULL,
      authorization_id UUID REFERENCES vehicle_authorizations(id),assigned_reviewer_id UUID REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      closed_at TIMESTAMPTZ,retain_until TIMESTAMPTZ,revoked_at TIMESTAMPTZ,
      owner_returned BOOLEAN NOT NULL DEFAULT false,driver_returned BOOLEAN NOT NULL DEFAULT false,
      CHECK(owner_id<>driver_id),CHECK(created_by IN(owner_id,driver_id)),CHECK(open_ended=(ends_on IS NULL)),CHECK(ends_on IS NULL OR ends_on>=starts_on)
    )`);
    await q.query(`CREATE UNIQUE INDEX idx_access_pending_pair ON vehicle_access_agreements(vehicle_id,driver_id) WHERE status IN('pending','review')`);
    await q.query(`CREATE INDEX idx_access_parties ON vehicle_access_agreements(driver_id,status)`);
    await q.query(`CREATE TABLE vehicle_access_versions(
      agreement_id UUID NOT NULL REFERENCES vehicle_access_agreements(id) ON DELETE CASCADE,revision INTEGER NOT NULL,
      hash CHAR(64) NOT NULL,ciphertext BYTEA NOT NULL,iv BYTEA NOT NULL,tag BYTEA NOT NULL,key_id VARCHAR(50) NOT NULL,
      created_by UUID NOT NULL REFERENCES users(id),created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(agreement_id,revision)
    )`);
    await q.query(`CREATE TABLE vehicle_access_evidence(
      id UUID PRIMARY KEY,agreement_id UUID NOT NULL,revision INTEGER NOT NULL,sha256 CHAR(64) NOT NULL,mime VARCHAR(30) NOT NULL,
      ciphertext BYTEA NOT NULL,iv BYTEA NOT NULL,tag BYTEA NOT NULL,key_id VARCHAR(50) NOT NULL,
      FOREIGN KEY(agreement_id,revision) REFERENCES vehicle_access_versions(agreement_id,revision) ON DELETE CASCADE
    )`);
    await q.query(`CREATE TABLE vehicle_access_signatures(
      agreement_id UUID NOT NULL,revision INTEGER NOT NULL,signer_id UUID NOT NULL REFERENCES users(id),content_hash CHAR(64) NOT NULL,
      signed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),ciphertext BYTEA NOT NULL,iv BYTEA NOT NULL,tag BYTEA NOT NULL,key_id VARCHAR(50) NOT NULL,
      PRIMARY KEY(agreement_id,revision,signer_id),FOREIGN KEY(agreement_id,revision) REFERENCES vehicle_access_versions(agreement_id,revision) ON DELETE CASCADE
    )`);
    await q.query(`CREATE TABLE vehicle_access_reviews(
      agreement_id UUID NOT NULL,revision INTEGER NOT NULL,reviewer_id UUID NOT NULL REFERENCES users(id),
      reviewed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),decision VARCHAR(8) NOT NULL CHECK(decision IN('approve','reject')),
      ciphertext BYTEA NOT NULL,iv BYTEA NOT NULL,tag BYTEA NOT NULL,key_id VARCHAR(50) NOT NULL,
      PRIMARY KEY(agreement_id,revision),FOREIGN KEY(agreement_id,revision) REFERENCES vehicle_access_versions(agreement_id,revision) ON DELETE CASCADE
    )`);
    await q.query(`CREATE TABLE vehicle_access_audits(
      id UUID PRIMARY KEY,agreement_id UUID NOT NULL REFERENCES vehicle_access_agreements(id) ON DELETE CASCADE,revision INTEGER NOT NULL,
      actor_id UUID REFERENCES users(id),action VARCHAR(40) NOT NULL,occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
      ciphertext BYTEA NOT NULL,iv BYTEA NOT NULL,tag BYTEA NOT NULL,key_id VARCHAR(50) NOT NULL
    )`);
    await q.query(`CREATE TABLE account_vehicle_selections(user_id UUID PRIMARY KEY REFERENCES users(id),vehicle_id UUID NOT NULL REFERENCES vehicles(id),selected_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp())`);
  }
  async down(q:QueryRunner):Promise<void>{for(const table of ['account_vehicle_selections','vehicle_access_audits','vehicle_access_reviews','vehicle_access_signatures','vehicle_access_evidence','vehicle_access_versions','vehicle_access_agreements'])await q.query('DROP TABLE '+table);}
}
