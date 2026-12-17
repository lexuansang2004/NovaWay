import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { AccessDatabase } from '../vehicle-access/access-database';
import { contactName, contactQuery, isAccountHandle, normalizeContactName, PublicContact } from './connections-policy';
import { FriendPresenceUpdates } from './friend-presence-updates';

type ContactRow = { id: string; public_handle: string; public_name: string | null; discoverable: boolean; safety_email_visible?: boolean };
export type PresenceMode = 'automatic' | 'offline' | 'hidden';
const unavailable = () => new NotFoundException({ error_code: 'CONNECTION_NOT_FOUND', message: 'Không tìm thấy tài khoản có thể kết nối. Kiểm tra lại thông tin.' });
const exists = () => new ConflictException({ error_code: 'CONNECTION_EXISTS', message: 'Hai bên đã kết bạn hoặc đang có lời mời chờ phản hồi.' });
const card = (r: ContactRow): PublicContact => ({ account_id: r.public_handle, public_name: contactName(r.public_handle, r.public_name) });

@Injectable()
export class ConnectionsService {
  constructor(readonly db: AccessDatabase, private readonly presenceUpdates: FriendPresenceUpdates) {}
  async blocked(m: EntityManager, a: string, b: string): Promise<boolean> {
    return (await m.query('SELECT 1 FROM account_blocks WHERE (blocker_id=$1 AND target_id=$2) OR (blocker_id=$2 AND target_id=$1) LIMIT 1', [a,b])).length > 0;
  }
  async contact(m: EntityManager, id: string): Promise<ContactRow> {
    const [row] = await m.query(`SELECT u.id,u.public_handle,c.public_name,COALESCE(c.discoverable,true) AS discoverable,
      COALESCE(c.safety_email_visible,false) AS safety_email_visible
      FROM users u LEFT JOIN account_contact_cards c ON c.user_id=u.id WHERE u.id=$1`, [id]);
    if (!row) throw unavailable();
    return row;
  }
  async resolve(m: EntityManager, userId: string, handle: string): Promise<ContactRow> {
    if (!isAccountHandle(handle)) throw unavailable();
    const [row] = await m.query(`SELECT u.id,u.public_handle,c.public_name,COALESCE(c.discoverable,true) AS discoverable
      FROM users u LEFT JOIN account_contact_cards c ON c.user_id=u.id WHERE u.public_handle=$1`, [handle]);
    if (!row || row.id === userId || await this.blocked(m,userId,row.id)) throw unavailable();
    return row;
  }
  me(userId: string) {
    return this.db.run(async m => { const row = await this.contact(m,userId); return { ...card(row), discoverable: row.discoverable, public_name_set: !!row.public_name, safety_email_visible: row.safety_email_visible === true,
      qr_payload: { v: 1, kind: 'novaway-account', code: row.public_handle } }; });
  }
  update(userId: string, name: string, discoverable: boolean, safetyEmailVisible?: boolean) {
    const normalized = normalizeContactName(name);
    return this.db.run(async m => { await m.query(`INSERT INTO account_contact_cards(user_id,public_name,discoverable,safety_email_visible) VALUES($1,$2,$3,COALESCE($4::boolean,false))
      ON CONFLICT(user_id) DO UPDATE SET public_name=EXCLUDED.public_name,discoverable=EXCLUDED.discoverable,
      safety_email_visible=COALESCE($4::boolean,account_contact_cards.safety_email_visible)`, [userId,normalized,discoverable,safetyEmailVisible ?? null]);
      const row=await this.contact(m,userId); return { ...card(row),discoverable:row.discoverable,public_name_set:!!row.public_name,safety_email_visible:row.safety_email_visible === true }; });
  }
  safetyContacts(userId: string) {
    return this.db.run(async m => {
      const rows = await m.query(`SELECT u.public_handle,k.public_name,
        CASE WHEN k.safety_email_visible IS TRUE THEN u.email ELSE NULL END AS safety_email
        FROM account_connections c
        JOIN users u ON u.id=CASE WHEN c.user_low=$1 THEN c.user_high ELSE c.user_low END
        LEFT JOIN account_contact_cards k ON k.user_id=u.id
        WHERE c.state='accepted' AND $1 IN(c.user_low,c.user_high)
        AND NOT EXISTS(SELECT 1 FROM account_blocks b
          WHERE (b.blocker_id=$1 AND b.target_id=u.id) OR (b.blocker_id=u.id AND b.target_id=$1))
        ORDER BY u.public_handle`, [userId]);
      return rows.map((row: ContactRow & { safety_email: string | null }) => ({ ...card(row), safety_email: row.safety_email }));
    });
  }
  search(userId: string, value: string) {
    const query = contactQuery(value);
    return this.db.run(async m => {
      const [row] = await m.query(`SELECT u.id,u.public_handle,c.public_name,COALESCE(c.discoverable,true) AS discoverable
        FROM users u LEFT JOIN account_contact_cards c ON c.user_id=u.id
        WHERE ${query.kind === 'handle' ? 'u.public_handle=$1' : 'lower(u.email)=$1 AND COALESCE(c.discoverable,true)=true'} LIMIT 1`, [query.value]);
      if (!row || row.id===userId || await this.blocked(m,userId,row.id)) throw unavailable();
      const links=await m.query(`SELECT id,state,requested_by FROM account_connections WHERE user_low=LEAST($1::uuid,$2::uuid) AND user_high=GREATEST($1::uuid,$2::uuid)`,[userId,row.id]);
      const link=links[0];return { ...card(row), is_friend:link?.state==='accepted', connection:link?.state==='pending'?{id:link.id,direction:link.requested_by===userId?'outgoing':'incoming'}:null };
    });
  }
  presencePreference(userId: string) {
    return this.db.run(async manager => {
      const [row] = await manager.query(`SELECT presence_visible, presence_offline_since_at IS NOT NULL AS forced_offline
        FROM account_contact_cards WHERE user_id=$1`, [userId]);
      const visible = row?.presence_visible === true;
      const mode: PresenceMode = visible ? (row.forced_offline ? 'offline' : 'automatic') : 'hidden';
      return { visible, mode };
    });
  }

  async updatePresencePreference(userId: string, mode: PresenceMode) {
    const visible = mode !== 'hidden';
    const viewers = await this.db.run(async manager => {
      const changed = await manager.query(`INSERT INTO account_contact_cards (user_id, presence_visible, presence_offline_since_at)
        VALUES($1,$2,CASE WHEN $3::boolean THEN now() END)
        ON CONFLICT(user_id) DO UPDATE SET
          presence_visible=EXCLUDED.presence_visible, presence_offline_since_at=EXCLUDED.presence_offline_since_at
        WHERE account_contact_cards.presence_visible IS DISTINCT FROM EXCLUDED.presence_visible
          OR (account_contact_cards.presence_offline_since_at IS NOT NULL) IS DISTINCT FROM $3::boolean
        RETURNING user_id`, [userId, visible, mode === 'offline']);
      return changed.length ? this.presenceViewers(manager, userId) : [];
    });
    this.presenceUpdates.publish(viewers);
    return { visible, mode };
  }

  async heartbeat(userId: string, session: string) {
    const viewers = await this.db.run(async manager => {
      await manager.query("DELETE FROM account_presence WHERE user_id=$1 AND last_seen_at < now() - interval '90 seconds'", [userId]);
      const [transition] = await manager.query(`SELECT EXISTS(SELECT 1 FROM account_contact_cards c
        WHERE c.user_id=$1 AND c.presence_visible AND c.presence_offline_since_at IS NULL
        AND NOT EXISTS(SELECT 1 FROM account_presence p WHERE p.user_id=c.user_id)) AS notify`, [userId]);
      await manager.query(`WITH active_session AS (
        INSERT INTO account_presence (user_id, session_id, last_seen_at) VALUES($1,$2,now())
        ON CONFLICT(user_id,session_id) DO UPDATE SET last_seen_at=GREATEST(account_presence.last_seen_at, EXCLUDED.last_seen_at)
        RETURNING user_id, last_seen_at
      ) INSERT INTO account_contact_cards (user_id, presence_last_seen_at)
      SELECT user_id, last_seen_at FROM active_session
      ON CONFLICT(user_id) DO UPDATE SET presence_last_seen_at=GREATEST(account_contact_cards.presence_last_seen_at, EXCLUDED.presence_last_seen_at)`, [userId, session]);
      return transition.notify ? this.presenceViewers(manager, userId) : [];
    });
    this.presenceUpdates.publish(viewers);
  }

  async leave(userId: string, session: string) {
    const viewers = await this.db.run(async manager => {
      const [departed] = await manager.query(`WITH departed_session AS (
        DELETE FROM account_presence WHERE user_id=$1 AND session_id=$2 RETURNING user_id, last_seen_at
      ) INSERT INTO account_contact_cards (user_id, presence_last_seen_at)
      SELECT user_id, now() FROM departed_session WHERE last_seen_at >= now() - interval '90 seconds'
      ON CONFLICT(user_id) DO UPDATE SET presence_last_seen_at=GREATEST(account_contact_cards.presence_last_seen_at, EXCLUDED.presence_last_seen_at)
      RETURNING presence_visible AND presence_offline_since_at IS NULL AS automatic`, [userId, session]);
      if (!departed?.automatic) return [];
      const [row] = await manager.query(`SELECT EXISTS(SELECT 1 FROM account_presence
        WHERE user_id=$1 AND last_seen_at >= now() - interval '90 seconds') AS active`, [userId]);
      return row.active ? [] : this.presenceViewers(manager, userId);
    });
    this.presenceUpdates.publish(viewers);
  }

  private async presenceViewers(manager: EntityManager, userId: string): Promise<string[]> {
    const rows: { user_id: string }[] = await manager.query(`SELECT u.id AS user_id FROM account_connections c
      JOIN users u ON u.id=CASE WHEN c.user_low=$1 THEN c.user_high ELSE c.user_low END
      WHERE c.state='accepted' AND $1 IN(c.user_low,c.user_high)
      AND NOT EXISTS(SELECT 1 FROM account_blocks b WHERE (b.blocker_id=$1 AND b.target_id=u.id) OR (b.blocker_id=u.id AND b.target_id=$1))`, [userId]);
    return rows.map(row => row.user_id);
  }

  list(userId: string) {
    return this.db.run(async m => {
      const rows=await m.query(`SELECT c.id,c.state,c.requested_by,u.public_handle,k.public_name,
        CASE WHEN c.state='accepted' AND k.presence_visible IS TRUE THEN k.presence_offline_since_at IS NULL AND EXISTS(
          SELECT 1 FROM account_presence p WHERE p.user_id=u.id AND p.last_seen_at >= now() - interval '90 seconds'
        ) END AS online,
        CASE WHEN c.state='accepted' AND k.presence_visible IS TRUE AND COALESCE(k.presence_offline_since_at, k.presence_last_seen_at) IS NOT NULL
          THEN GREATEST(0, FLOOR(EXTRACT(EPOCH FROM now() - COALESCE(k.presence_offline_since_at, k.presence_last_seen_at)) / 60))::int
        END AS minutes_since_seen FROM account_connections c
        JOIN users u ON u.id=CASE WHEN c.user_low=$1 THEN c.user_high ELSE c.user_low END
        LEFT JOIN account_contact_cards k ON k.user_id=u.id
        WHERE $1 IN(c.user_low,c.user_high) AND c.state IN('accepted','pending')
        AND NOT EXISTS(SELECT 1 FROM account_blocks b WHERE (b.blocker_id=$1 AND b.target_id=u.id) OR (b.blocker_id=u.id AND b.target_id=$1))
        ORDER BY c.updated_at DESC LIMIT 200`,[userId]);
      const output={friends:[] as unknown[],incoming:[] as unknown[],outgoing:[] as unknown[]};
      for (const row of rows) {
        const entry = { id: row.id, ...card(row) };
        if (row.state === 'accepted') {
          output.friends.push({ ...entry, online: row.online, offline_minutes: row.online === false ? row.minutes_since_seen : null });
        } else {
          output[row.requested_by === userId ? 'outgoing' : 'incoming'].push(entry);
        }
      }
      return output;
    });
  }
  request(userId: string, handle: string) {
    return this.db.run(async m => {
      const target=await this.resolve(m,userId,handle);await this.db.pairLock(m,userId,target.id);
      if(await this.blocked(m,userId,target.id))throw unavailable();
      const [old]=await m.query(`SELECT id,state FROM account_connections WHERE user_low=LEAST($1::uuid,$2::uuid) AND user_high=GREATEST($1::uuid,$2::uuid) FOR UPDATE`,[userId,target.id]);
      if(old&&old.state!=='rejected')throw exists();
      const [row]=await m.query(`INSERT INTO account_connections(user_low,user_high,requested_by,state)
        VALUES(LEAST($1::uuid,$2::uuid),GREATEST($1::uuid,$2::uuid),$1,'pending')
        ON CONFLICT(user_low,user_high) DO UPDATE SET requested_by=EXCLUDED.requested_by,state='pending',updated_at=clock_timestamp()
        RETURNING id,state,created_at,updated_at`,[userId,target.id]);return {...row,other:card(target)};
    });
  }
  reply(userId: string,id: string,decision: 'accept'|'reject') {
    return this.db.run(async m => {
      const [before]=await m.query('SELECT * FROM account_connections WHERE id=$1 AND $2 IN(user_low,user_high)',[id,userId]);
      if(!before||before.requested_by===userId)throw unavailable();
      await this.db.pairLock(m,before.user_low,before.user_high);
      const [row]=await m.query('SELECT * FROM account_connections WHERE id=$1 FOR UPDATE',[id]);
      if(row.state!=='pending')throw new ConflictException({error_code:'CONNECTION_CHANGED',message:'Lời mời đã được xử lý. Hãy tải lại.'});
      if(await this.blocked(m,row.user_low,row.user_high))throw unavailable();
      const [[updated]]=await m.query("UPDATE account_connections SET state=$2,updated_at=clock_timestamp() WHERE id=$1 RETURNING id,state,updated_at",[id,decision==='accept'?'accepted':'rejected']);return updated;
    });
  }
  block(userId: string,handle: string) {
    return this.db.run(async m => {
      // An existing block must remain idempotent, so resolve by handle before checking the pair.
      if(!isAccountHandle(handle))throw unavailable();
      const [target]=await m.query('SELECT id FROM users WHERE public_handle=$1 AND id<>$2',[handle,userId]);if(!target)throw unavailable();
      await this.db.pairLock(m,userId,target.id);
      await m.query('INSERT INTO account_blocks(blocker_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[userId,target.id]);
      await m.query("UPDATE account_connections SET state='rejected',updated_at=clock_timestamp() WHERE user_low=LEAST($1::uuid,$2::uuid) AND user_high=GREATEST($1::uuid,$2::uuid)",[userId,target.id]);
    });
  }
  unblock(userId: string,handle: string) {
    return this.db.run(async m => {await m.query('DELETE FROM account_blocks WHERE blocker_id=$1 AND target_id IN(SELECT id FROM users WHERE public_handle=$2)',[userId,handle]);});
  }
  blocks(userId:string){return this.db.run(async m=>{const rows=await m.query(`SELECT u.public_handle,c.public_name FROM account_blocks b JOIN users u ON u.id=b.target_id
    LEFT JOIN account_contact_cards c ON c.user_id=u.id WHERE b.blocker_id=$1 ORDER BY b.created_at DESC LIMIT 200`,[userId]);return rows.map(card);});}
}
