import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import { EntityManager } from 'typeorm';
import { AccessDatabase } from './access-database';
import { DiscoveryService } from './discovery.service';
import { ConnectionsService } from '../connections/connections.service';
import { contactName } from '../connections/connections-policy';
import { maskedPlate } from './discovery-policy';
import { agreementTerms,changedAgreement,digest,invalidAgreement,invalidState,publicText,Terms } from './agreement-policy';
import { AgreementVault } from './agreement-vault';
import { DocumentProcessor } from './document-processor';

const missing=()=>new NotFoundException({error_code:'AGREEMENT_NOT_FOUND',message:'Hồ sơ không khả dụng cho tài khoản này.'});
const conflict=()=>new ConflictException({error_code:'AGREEMENT_CONFLICT',message:'Đã có đề nghị hoặc quyền sử dụng trùng thời gian. Hãy kiểm tra hồ sơ hiện có.'});
type CreateTerms=Terms&{kind:'borrow'|'rent';vehicle_id?:string;account_id?:string;receipt_id?:string};
type Expected={expected_revision:number};

@Injectable()
export class AgreementsService implements OnModuleInit,OnModuleDestroy{
  private readonly logger=new Logger('VehicleAccessLifecycle');
  private timer?:ReturnType<typeof setInterval>;
  private cleaning=false;
  constructor(readonly db:AccessDatabase,readonly discovery:DiscoveryService,readonly contacts:ConnectionsService,readonly vault:AgreementVault,readonly processor:DocumentProcessor,readonly config:ConfigService){}
  onModuleInit(){if(this.db.enabled()){this.timer=setInterval(()=>{void this.cleanup();},60000);this.timer.unref();}}
  onModuleDestroy(){clearInterval(this.timer);}
  reviewer(user:string):boolean{return (this.config.get<string>('VEHICLE_ACCESS_REVIEWER_IDS')||'').split(',').map(x=>x.trim()).includes(user);}
  async lock(m:EntityManager,user:string,id:string,expected?:number,review=false):Promise<any>{
    const [before]=await m.query('SELECT vehicle_id FROM vehicle_access_agreements WHERE id=$1',[id]);if(!before)throw missing();
    await m.query('SELECT id FROM vehicles WHERE id=$1 FOR UPDATE',[before.vehicle_id]);
    const [r]=await m.query(`SELECT *,starts_on::text,ends_on::text,retain_until IS NOT NULL AND retain_until<=clock_timestamp() AS content_expired FROM vehicle_access_agreements WHERE id=$1 FOR UPDATE`,[id]);
    const participant=r&&(r.owner_id===user||r.driver_id===user);
    const assigned=review&&r?.assigned_reviewer_id===user&&this.reviewer(user)&&!participant;
    if(!r||(!participant&&!assigned)||r.content_expired)throw missing();
    if(expected!==undefined&&r.current_revision!==expected)throw changedAgreement();return r;
  }
  async now(m:EntityManager):Promise<string>{const [r]=await m.query("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS today");return r.today;}
  async audit(m:EntityManager,r:any,user:string,action:string,detail:unknown,ip=''){
    const id=randomUUID(),c=this.vault.json({detail,ip},'audit',r.id,r.current_revision,id);
    await m.query('INSERT INTO vehicle_access_audits(id,agreement_id,revision,actor_id,action,ciphertext,iv,tag,key_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,r.id,r.current_revision,user,action,c.ciphertext,c.iv,c.tag,c.key_id]);
  }
  async version(m:EntityManager,r:any){const [v]=await m.query('SELECT * FROM vehicle_access_versions WHERE agreement_id=$1 AND revision=$2',[r.id,r.current_revision]);if(!v)throw missing();return this.vault.read(v,'version',r.id,r.current_revision);}
  async writeVersion(m:EntityManager,r:any,user:string,snapshot:any){
    const hash=digest(JSON.stringify(snapshot)),c=this.vault.json(snapshot,'version',r.id,r.current_revision);
    await m.query('INSERT INTO vehicle_access_versions(agreement_id,revision,hash,ciphertext,iv,tag,key_id,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[r.id,r.current_revision,hash,c.ciphertext,c.iv,c.tag,c.key_id,user]);
    await m.query(`UPDATE vehicle_access_agreements SET current_revision=$2,current_hash=$3,starts_on=$4,ends_on=$5,open_ended=$6,
      assigned_reviewer_id=NULL,updated_at=clock_timestamp() WHERE id=$1`,[r.id,r.current_revision,hash,snapshot.starts_on,snapshot.ends_on,snapshot.open_ended]);
    r.current_hash=hash;return r;
  }
  async cooldown(m:EntityManager,vehicle:string,driver:string){const rows=await m.query(`SELECT revoked_at+interval '24 hours' AS retry_at FROM vehicle_access_agreements
    WHERE vehicle_id=$1 AND driver_id=$2 AND revoked_at+interval '24 hours'>clock_timestamp() ORDER BY revoked_at DESC LIMIT 1`,[vehicle,driver]);if(rows.length)throw new ConflictException({error_code:'VEHICLE_COOLDOWN',message:'Quyền mượn vừa được thu hồi. Vui lòng chờ đủ 24 giờ trước đề nghị mới.',retry_at:rows[0].retry_at});}
  create(user:string,d:CreateTerms,ip=''){return this.db.run(async m=>{
    let vehicle:any,driver:string;
    if(d.receipt_id){if(d.vehicle_id||d.account_id)throw invalidAgreement();const found=await this.discovery.receipt(m,user,d.receipt_id);vehicle=found.vehicle;driver=user;}
    else{if(!d.vehicle_id||!d.account_id)throw invalidAgreement();vehicle=await this.discovery.ownerVehicle(m,user,d.vehicle_id);driver=(await this.contacts.resolve(m,user,d.account_id)).id;}
    const owner=vehicle.user_id;await this.db.pairLock(m,owner,driver);
    if(await this.contacts.blocked(m,owner,driver))throw missing();await this.cooldown(m,vehicle.id,driver);
    const terms=agreementTerms(d,await this.now(m));
    if((await m.query("SELECT 1 FROM vehicle_access_agreements WHERE vehicle_id=$1 AND driver_id=$2 AND status IN('pending','review')",[vehicle.id,driver])).length)throw conflict();
    const ownerCard=await this.contacts.contact(m,owner),driverCard=await this.contacts.contact(m,driver);
    const snapshot={kind:d.kind,starts_on:terms.starts_on,ends_on:terms.ends_on,open_ended:terms.open_ended,terms:terms.terms,
      vehicle:{type:vehicle.type,brand_model:vehicle.brand_model,license_plate:vehicle.license_plate},
      owner:{account_id:ownerCard.public_handle,public_name:contactName(ownerCard.public_handle,ownerCard.public_name)},
      driver:{account_id:driverCard.public_handle,public_name:contactName(driverCard.public_handle,driverCard.public_name)},documents:[]};
    const id=randomUUID(),hash=digest(JSON.stringify(snapshot));
    const [r]=await m.query(`INSERT INTO vehicle_access_agreements(id,vehicle_id,owner_id,driver_id,created_by,kind,current_hash,starts_on,ends_on,open_ended)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,[id,vehicle.id,owner,driver,user,d.kind,hash,terms.starts_on,terms.ends_on,terms.open_ended]);
    await this.writeVersion(m,r,user,snapshot);await this.audit(m,r,user,d.receipt_id?'request_sent':'invitation_sent',{introduced:!!d.receipt_id},ip);return this.detail(m,r,user);
  });}
  async detail(m:EntityManager,r:any,user:string){
    const snapshot=await this.version(m,r);
    const signatures=await m.query(`SELECT signer_id,signed_at FROM vehicle_access_signatures WHERE agreement_id=$1 AND revision=$2 AND content_hash=$3`,[r.id,r.current_revision,r.current_hash]);
    const review=await m.query('SELECT decision,reviewed_at FROM vehicle_access_reviews WHERE agreement_id=$1 AND revision=$2',[r.id,r.current_revision]);
    return {id:r.id,vehicle_id:r.vehicle_id,kind:r.kind,status:r.status,revision:r.current_revision,hash:r.current_hash,snapshot,
      my_role:user===r.owner_id?'owner':user===r.driver_id?'driver':'reviewer',is_creator:r.created_by===user,
      signatures:signatures.map((s:any)=>({party:s.signer_id===r.owner_id?'owner':'driver',signed_at:s.signed_at})),
      review:review[0]||null,closed_at:r.closed_at,retain_until:r.retain_until,owner_returned:r.owner_returned,driver_returned:r.driver_returned,
      revoked_at:r.revoked_at};
  }
  get(user:string,id:string){return this.db.run(async m=>{const r=await this.lock(m,user,id,undefined,true);return this.detail(m,r,user);});}
  list(user:string){return this.db.run(async m=>{
    const rows=await m.query(`SELECT a.*,a.starts_on::text,a.ends_on::text,v.type,v.brand_model,v.license_plate,
      u.public_handle,c.public_name,(SELECT COUNT(*)::int FROM vehicle_access_signatures s WHERE s.agreement_id=a.id AND s.revision=a.current_revision AND s.content_hash=a.current_hash) AS sign_count,
      EXISTS(SELECT 1 FROM vehicle_access_reviews r WHERE r.agreement_id=a.id AND r.revision=a.current_revision AND decision='approve') AS reviewed
      FROM vehicle_access_agreements a JOIN vehicles v ON v.id=a.vehicle_id
      JOIN users u ON u.id=CASE WHEN a.owner_id=$1 THEN a.driver_id ELSE a.owner_id END LEFT JOIN account_contact_cards c ON c.user_id=u.id
      WHERE $1 IN(a.owner_id,a.driver_id) AND (a.retain_until IS NULL OR a.retain_until>clock_timestamp()) ORDER BY a.updated_at DESC LIMIT 200`,[user]);
    const out={pending:[] as any[],active:[] as any[],history:[] as any[]};
    for(const r of rows){const group=['pending','review'].includes(r.status)?'pending':['active','return_pending','disputed'].includes(r.status)?'active':'history';
      out[group].push({id:r.id,kind:r.kind,status:r.status,revision:r.current_revision,starts_on:r.starts_on,ends_on:r.ends_on,sign_count:r.sign_count,reviewed:r.reviewed,
        my_role:r.owner_id===user?'owner':'driver',other:{account_id:r.public_handle,public_name:contactName(r.public_handle,r.public_name)},vehicle:{type:r.type,brand_model:r.brand_model,plate_hint:maskedPlate(r.license_plate)}});}
    return out;
  });}
  async newRevision(m:EntityManager,r:any,user:string,snapshot:any,addition?:Buffer){
    const old=r.current_revision,oldDocs=await m.query('SELECT * FROM vehicle_access_evidence WHERE agreement_id=$1 AND revision=$2',[r.id,old]);
    if(addition&&oldDocs.length>=4)throw invalidAgreement();
    r.current_revision++;snapshot.documents=[];const copies=[];
    for(const doc of oldDocs){const bytes=this.vault.open(doc,'document',r.id,old,doc.id);try{const id=randomUUID();copies.push({id,sha256:doc.sha256,...this.vault.seal(bytes,'document',r.id,r.current_revision,id)});}finally{bytes.fill(0);}}
    if(addition){const id=randomUUID();copies.push({id,sha256:digest(addition),...this.vault.seal(addition,'document',r.id,r.current_revision,id)});}
    snapshot.documents=copies.map(c=>({id:c.id,sha256:c.sha256,mime:'image/png'}));
    await this.writeVersion(m,r,user,snapshot);
    for(const c of copies)await m.query(`INSERT INTO vehicle_access_evidence(id,agreement_id,revision,sha256,mime,ciphertext,iv,tag,key_id) VALUES($1,$2,$3,$4,'image/png',$5,$6,$7,$8)`,[c.id,r.id,r.current_revision,c.sha256,c.ciphertext,c.iv,c.tag,c.key_id]);
  }
  edit(user:string,id:string,d:Terms&Expected,ip=''){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,d.expected_revision);if(r.created_by!==user||r.status!=='pending')throw invalidState();
    const terms=agreementTerms(d,await this.now(m)),snapshot=await this.version(m,r);
    Object.assign(snapshot,{starts_on:terms.starts_on,ends_on:terms.ends_on,open_ended:terms.open_ended,terms:terms.terms});
    await this.newRevision(m,r,user,snapshot);await this.audit(m,r,user,'revision_created',{},ip);return this.detail(m,r,user);
  });}
  async evidence(user:string,id:string,d:Expected&{image:string;masked_copy:boolean},ip=''){
    if(d.masked_copy!==true)throw invalidAgreement();
    await this.db.run(async m=>{const r=await this.lock(m,user,id,d.expected_revision);if(r.created_by!==user||r.status!=='pending')throw invalidState();});
    const image=await this.processor.process(d.image);
    try{return await this.db.run(async m=>{const r=await this.lock(m,user,id,d.expected_revision);if(r.created_by!==user||r.status!=='pending')throw invalidState();
      const snapshot=await this.version(m,r);await this.newRevision(m,r,user,snapshot,image);await this.audit(m,r,user,'masked_document_added',{},ip);return this.detail(m,r,user);});
    }finally{image.fill(0);}
  }
  sign(user:string,id:string,d:Expected&{expected_hash:string;current_password:string;signature_name:string;consent:boolean;eligibility_declared:boolean},ip=''){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,d.expected_revision);if(!['pending','review'].includes(r.status))throw invalidState();
    if(d.expected_hash!==r.current_hash)throw changedAgreement();if(d.consent!==true||d.eligibility_declared!==true)throw invalidAgreement();
    const signature=publicText(d.signature_name,2,120),snapshot=await this.version(m,r);
    if(!snapshot.documents.length)throw invalidAgreement();
    const [account]=await m.query('SELECT password_hash FROM users WHERE id=$1 FOR SHARE',[user]);
    if(!account||!(await bcrypt.compare(d.current_password,account.password_hash)))throw new ForbiddenException({error_code:'AGREEMENT_REAUTH_REQUIRED',message:'Mật khẩu hiện tại chưa đúng.'});
    const c=this.vault.json({signature_name:signature,consent:true,eligibility_declared:true},'signature',r.id,r.current_revision,user);
    await m.query(`INSERT INTO vehicle_access_signatures(agreement_id,revision,signer_id,content_hash,ciphertext,iv,tag,key_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,[r.id,r.current_revision,user,r.current_hash,c.ciphertext,c.iv,c.tag,c.key_id]);
    const [{n}]=await m.query('SELECT count(*)::int AS n FROM vehicle_access_signatures WHERE agreement_id=$1 AND revision=$2 AND content_hash=$3',[r.id,r.current_revision,r.current_hash]);
    if(n===2){await m.query("UPDATE vehicle_access_agreements SET status='review',updated_at=clock_timestamp() WHERE id=$1",[id]);r.status='review';}
    await this.audit(m,r,user,'party_signed',{content_hash:r.current_hash},ip);return this.detail(m,r,user);
  });}
  dismiss(user:string,id:string,rev:number,action:'reject'|'withdraw',ip=''){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,rev),target=action==='reject'?'rejected':'withdrawn';
    if((action==='withdraw')!==(r.created_by===user))throw missing();
    if(r.status!==target){if(!['pending','review'].includes(r.status))throw invalidState();
      const [[updated]]=await m.query("UPDATE vehicle_access_agreements SET status=$2,closed_at=clock_timestamp(),retain_until=clock_timestamp()+interval '3 years',updated_at=clock_timestamp() WHERE id=$1 RETURNING *",[id,target]);
      Object.assign(r,updated);await this.audit(m,r,user,action,{},ip);}
    return this.detail(m,r,user);
  });}
  queue(user:string){return this.db.run(async m=>{
    if(!this.reviewer(user))throw missing();return m.query(`SELECT id,kind,current_revision AS revision,created_at,assigned_reviewer_id=$1 AS assigned_to_me
      FROM vehicle_access_agreements WHERE status='review' AND $1 NOT IN(owner_id,driver_id) AND (assigned_reviewer_id IS NULL OR assigned_reviewer_id=$1) ORDER BY created_at LIMIT 100`,[user]);
  });}
  claim(user:string,id:string){return this.db.run(async m=>{
    if(!this.reviewer(user))throw missing();const [before]=await m.query('SELECT vehicle_id FROM vehicle_access_agreements WHERE id=$1',[id]);if(!before)throw missing();
    await m.query('SELECT id FROM vehicles WHERE id=$1 FOR UPDATE',[before.vehicle_id]);
    const [[r]]=await m.query(`UPDATE vehicle_access_agreements SET assigned_reviewer_id=$2 WHERE id=$1 AND status='review'
      AND $2 NOT IN(owner_id,driver_id) AND (assigned_reviewer_id IS NULL OR assigned_reviewer_id=$2) RETURNING *`,[id,user]);
    if(!r)throw missing();await this.audit(m,r,user,'review_claimed',{});return this.detail(m,r,user);
  });}
  review(user:string,id:string,d:Expected&{decision:'approve'|'reject';eligibility_checked:boolean;note:string},ip=''){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,d.expected_revision,true);
    if(!this.reviewer(user)||r.assigned_reviewer_id!==user||user===r.owner_id||user===r.driver_id)throw missing();
    if(r.status!=='review')throw invalidState();if(!d.eligibility_checked)throw invalidAgreement();
    const note=publicText(d.note,2,1000),snapshot=await this.version(m,r);
    const [{n}]=await m.query('SELECT count(*)::int AS n FROM vehicle_access_signatures WHERE agreement_id=$1 AND revision=$2 AND content_hash=$3',[id,r.current_revision,r.current_hash]);
    if(n!==2||!snapshot.documents.length)throw invalidAgreement();
    if(d.decision==='approve'){
      const [live]=await m.query('SELECT * FROM vehicles WHERE id=$1',[r.vehicle_id]);
      if(!live||live.user_id!==r.owner_id||live.license_plate!==snapshot.vehicle.license_plate||live.type!==snapshot.vehicle.type||live.brand_model!==snapshot.vehicle.brand_model)throw changedAgreement();
      await this.cooldown(m,r.vehicle_id,r.driver_id);
      if(await this.contacts.blocked(m,r.owner_id,r.driver_id))throw missing();
      const [window]=await m.query(`SELECT ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS start,
        CASE WHEN $2::date IS NULL THEN 'infinity'::timestamptz ELSE (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') END AS finish,
        ($2::date IS NULL OR (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')>clock_timestamp()) AS valid`,[r.starts_on,r.ends_on]);
      if(!window.valid)throw invalidAgreement();
      const clash=await m.query(`SELECT 1 FROM vehicle_authorizations WHERE vehicle_id=$1 AND status='active'
        AND tstzrange(granted_at,expires_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)') LIMIT 1`,[r.vehicle_id,window.start,window.finish===Infinity?'infinity':window.finish]);
      if(clash.length)throw conflict();
      const [auth]=await m.query(`INSERT INTO vehicle_authorizations(vehicle_id,owner_id,borrower_id,granted_at,expires_at) VALUES($1,$2,$3,$4,$5) RETURNING id`,[r.vehicle_id,r.owner_id,r.driver_id,window.start,window.finish===Infinity?'infinity':window.finish]);
      await m.query("UPDATE vehicle_access_agreements SET status='active',authorization_id=$2,updated_at=clock_timestamp() WHERE id=$1",[id,auth.id]);r.status='active';
    }else{const [[updated]]=await m.query("UPDATE vehicle_access_agreements SET status='rejected',closed_at=clock_timestamp(),retain_until=clock_timestamp()+interval '3 years',updated_at=clock_timestamp() WHERE id=$1 RETURNING *",[id]);Object.assign(r,updated);}
    const c=this.vault.json({note,eligibility_checked:true},'review',id,r.current_revision);
    await m.query('INSERT INTO vehicle_access_reviews(agreement_id,revision,reviewer_id,decision,ciphertext,iv,tag,key_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,r.current_revision,user,d.decision,c.ciphertext,c.iv,c.tag,c.key_id]);
    await this.audit(m,r,user,'internal_'+d.decision,{},ip);return this.detail(m,r,user);
  });}
  end(user:string,id:string,rev:number,reason:string,ip=''){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,rev);const text=publicText(reason,5,1000);
    if(!['active','return_pending','disputed'].includes(r.status))throw invalidState();
    if(r.status==='active'){await m.query("UPDATE vehicle_access_agreements SET status='return_pending',updated_at=clock_timestamp() WHERE id=$1",[id]);r.status='return_pending';}
    await this.audit(m,r,user,'termination_notice',{reason:text},ip);return this.detail(m,r,user);
  });}
  async stopGrant(m:EntityManager,r:any){if(r.authorization_id)await m.query("UPDATE vehicle_authorizations SET status='revoked',revoked_at=COALESCE(revoked_at,clock_timestamp()) WHERE id=$1",[r.authorization_id]);}
  handover(user:string,id:string,d:Expected&{decision:'returned'|'dispute';note:string},ip=''){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,d.expected_revision),note=publicText(d.note,5,1000);
    if(!['return_pending','disputed','revoked'].includes(r.status))throw invalidState();
    if(d.decision==='returned'&&(await m.query("SELECT 1 FROM trips WHERE vehicle_id=$1 AND status='active' LIMIT 1",[r.vehicle_id])).length)throw invalidState();
    const field=user===r.owner_id?'owner_returned':'driver_returned';r[field]=d.decision==='returned';
    const closed=r.owner_returned&&r.driver_returned;
    if(closed)await this.stopGrant(m,r);
    const state=closed?'archived':d.decision==='dispute'?'disputed':r.status;
    await m.query(`UPDATE vehicle_access_agreements SET ${field}=$2,status=$3,updated_at=clock_timestamp(),
      closed_at=CASE WHEN $4 THEN clock_timestamp() ELSE closed_at END,retain_until=CASE WHEN $4 THEN clock_timestamp()+interval '3 years' ELSE retain_until END WHERE id=$1`,[id,r[field],state,closed]);
    r.status=state;await this.audit(m,r,user,'handover_'+d.decision,{note},ip);return this.detail(m,await this.lock(m,user,id),user);
  });}
  revoke(user:string,id:string,rev:number,reason:string,ip=''){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,rev);if(r.owner_id!==user)throw missing();if(r.kind!=='borrow')throw invalidState();
    if(r.revoked_at)return this.detail(m,r,user);if(!['active','return_pending','disputed'].includes(r.status))throw invalidState();
    const note=publicText(reason,5,1000);await this.stopGrant(m,r);
    const [[updated]]=await m.query("UPDATE vehicle_access_agreements SET status='revoked',revoked_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1 RETURNING *",[id]);
    await this.audit(m,updated,user,'borrow_revoked',{reason:note},ip);return this.detail(m,updated,user);
  });}
  document(user:string,id:string,doc:string){return this.db.run(async m=>{
    const r=await this.lock(m,user,id,undefined,true);const [row]=await m.query('SELECT * FROM vehicle_access_evidence WHERE id=$1 AND agreement_id=$2 AND revision=$3',[doc,id,r.current_revision]);if(!row)throw missing();
    return this.vault.open(row,'document',id,r.current_revision,doc);
  });}
  async cleanup(){if(this.cleaning||!this.db.enabled())return;this.cleaning=true;try{await this.db.run(async m=>{
    const [,count]=await m.query(`DELETE FROM vehicle_access_agreements WHERE id IN(SELECT id FROM vehicle_access_agreements
      WHERE retain_until<=clock_timestamp() AND status IN('archived','rejected','withdrawn') ORDER BY retain_until LIMIT 50 FOR UPDATE SKIP LOCKED)`);
    if(count)this.logger.log(`Expired agreement records removed: ${count}`);
  });}catch{this.logger.warn('Agreement cleanup delayed; logical read expiry remains active.');}finally{this.cleaning=false;}}
}
