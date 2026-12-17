const assert=require('node:assert/strict');
const path=require('node:path');
const zlib=require('node:zlib');
// Generated in RAM: synthetic coloured document, never an identity photograph.
function png(){
  const crc=b=>{let c=0xffffffff;for(const byte of b){c^=byte;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
  const chunk=(kind,bytes)=>{const t=Buffer.from(kind),n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(bytes.length);c.writeUInt32BE(crc(Buffer.concat([t,bytes])));return Buffer.concat([n,t,bytes,c]);};
  const header=Buffer.alloc(13);header.writeUInt32BE(128,0);header.writeUInt32BE(192,4);header[8]=8;header[9]=2;
  const pixels=Buffer.alloc((128*3+1)*192,240);for(let y=0;y<192;y++){pixels[y*(128*3+1)]=0;if(y>30&&y<100&&y%10<3)pixels.fill(20,y*(128*3+1)+40,y*(128*3+1)+300);}
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
module.exports=async({app,api,check,sql,users,root})=>{
  const [owner,driver,other,reviewer]=users;
  const {ConfigService}=require('@nestjs/config'),config=app.get(ConfigService);
  const {AgreementsService}=require(path.join(root,'dist/vehicle-access/agreements.service.js')),service=app.get(AgreementsService);
  const vehicle=await api(owner,'POST','/vehicles',{type:'motorbike',license_plate:'QA-AGREEMENT-002',brand_model:'Xe thỏa thuận QA'},201);
  const driverCard=await api(driver,'GET','/connections/me');
  const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  const next=new Date(Date.now()+10*86400000+7*3600000).toISOString().slice(0,10);
  const terms={kind:'borrow',starts_on:today,ends_on:next,open_ended:false,terms:'Hai bên đồng ý báo trước khi kết thúc, đối chiếu và xác nhận trả xe.',document_ready:true,eligibility_declared:true};
  let agreement;
  await check('Invitation recipient is server-bound; outsiders have no inbox or detail',async()=>{
    agreement=await api(owner,'POST','/vehicle-access/agreements',{...terms,vehicle_id:vehicle.id,account_id:driverCard.account_id},201);
    assert.equal(agreement.status,'pending');assert.equal(agreement.signatures.length,0);
    assert.equal((await api(driver,'GET','/vehicle-access/agreements')).pending.length,1);
    assert.equal((await api(other,'GET','/vehicle-access/agreements')).pending.length,0);
    await api(other,'GET','/vehicle-access/agreements/'+agreement.id,undefined,404);
    await api(owner,'POST','/vehicle-access/agreements',{...terms,vehicle_id:vehicle.id,account_id:driverCard.account_id},409);
    await api(owner,'POST','/vehicle-access/agreements',{...terms,vehicle_id:vehicle.id,account_id:driverCard.account_id,owner_id:other.id},400);
  });
  await check('No document processor means no stored image and no approval fallback',async()=>{
    await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/evidence`,{expected_revision:agreement.revision,image:png(),masked_copy:true},503);
    assert.equal((await sql.query('SELECT count(*)::int AS n FROM vehicle_access_evidence')).rows[0].n,0);
  });
  if(!process.env.QA_DOCUMENT_PYTHON||!process.env.QA_FACE_MODELS)throw Error('Actual local document worker paths required for --agreements');
  config.set('VEHICLE_DOCUMENT_PYTHON',process.env.QA_DOCUMENT_PYTHON);config.set('VEHICLE_DOCUMENT_WORKER',path.resolve(root,'../../tools/local-document-worker/worker.py'));config.set('LOCAL_FACE_MODELS_DIR',process.env.QA_FACE_MODELS);
  await check('Actual Python detector/reencoder accepts only bounded masked PNG/JPEG',async()=>{
    await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/evidence`,{expected_revision:agreement.revision,image:Buffer.from('<svg>bad</svg>').toString('base64'),masked_copy:true},400);
    agreement=await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/evidence`,{expected_revision:agreement.revision,image:png(),masked_copy:true},201);
    assert.equal(agreement.snapshot.documents.length,1);assert.equal(agreement.revision,2);
    const row=(await sql.query('SELECT * FROM vehicle_access_evidence')).rows[0];assert.equal(row.mime,'image/png');assert(!row.ciphertext.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));
  });
  const signature=(u,a)=>({expected_revision:a.revision,expected_hash:a.hash,current_password:u.password,signature_name:'Người ký QA '+(u===owner?'A':'B'),consent:true,eligibility_declared:true});
  await check('Signature requires reauthentication, same hash and current version',async()=>{
    const route=`/vehicle-access/agreements/${agreement.id}/sign`;
    await api(owner,'POST',route,{...signature(owner,agreement),current_password:'incorrect'},403);
    await api(owner,'POST',route,{...signature(owner,agreement),expected_revision:1},409);
    await api(other,'POST',route,signature(other,agreement),404);
    agreement=await api(owner,'POST',route,signature(owner,agreement));assert.equal(agreement.signatures.length,1);assert.equal(agreement.status,'pending');
  });
  await check('Revision change preserves old signature evidence but invalidates it for new version',async()=>{
    const oldHash=agreement.hash,oldRevision=agreement.revision;
    agreement=await api(owner,'PUT',`/vehicle-access/agreements/${agreement.id}`,{...terms,kind:undefined,terms:'Điều khoản phiên bản mới, hai bên phải đọc và ký lại trước khi được duyệt.',expected_revision:oldRevision});
    assert.notEqual(agreement.hash,oldHash);assert.equal(agreement.signatures.length,0);
    assert.equal((await sql.query('SELECT count(*)::int AS n FROM vehicle_access_signatures WHERE revision=$1',[oldRevision])).rows[0].n,1);
  });
  await check('Two separate signatures enter review, not immediate vehicle authority',async()=>{
    await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/sign`,signature(owner,agreement));
    agreement=await api(driver,'POST',`/vehicle-access/agreements/${agreement.id}/sign`,signature(driver,agreement));
    assert.equal(agreement.status,'review');assert.equal(agreement.signatures.length,2);
    assert.equal((await sql.query('SELECT count(*)::int AS n FROM vehicle_authorizations WHERE vehicle_id=$1',[vehicle.id])).rows[0].n,0);
  });
  config.set('VEHICLE_ACCESS_REVIEWER_IDS',owner.id+','+reviewer.id);
  assert.equal(service.reviewer(reviewer.id),true,'Reviewer capability must be configured on the actual service');
  await check('Independent assignment: owner cannot approve self, stranger cannot claim',async()=>{
    await api(owner,'POST',`/vehicle-access/review/${agreement.id}/claim`,{},404);
    await api(other,'POST',`/vehicle-access/review/${agreement.id}/claim`,{},404);
    await api(reviewer,'POST',`/vehicle-access/review/${agreement.id}/decision`,{expected_revision:agreement.revision,decision:'approve',eligibility_checked:true,note:'QA độc lập'},404);
    await api(reviewer,'POST',`/vehicle-access/review/${agreement.id}/claim`,{});
  });
  await check('Independent approval creates exactly one grant and hides reviewer identity/IP',async()=>{
    agreement=await api(reviewer,'POST',`/vehicle-access/review/${agreement.id}/decision`,{expected_revision:agreement.revision,decision:'approve',eligibility_checked:true,note:'Đã đối chiếu nội bộ bộ hồ sơ QA tổng hợp'});
    assert.equal(agreement.status,'active');
    assert.equal((await sql.query('SELECT count(*)::int AS n FROM vehicle_authorizations WHERE vehicle_id=$1',[vehicle.id])).rows[0].n,1);
    const publicDetail=await api(driver,'GET','/vehicle-access/agreements/'+agreement.id);assert(!JSON.stringify(publicDetail).includes(reviewer.id));assert(!JSON.stringify(publicDetail).includes('127.0.0.1'));
  });
  await check('Old direct grant/revoke routes cannot bypass signed workflow',async()=>{
    const [auth]=(await sql.query('SELECT id FROM vehicle_authorizations WHERE vehicle_id=$1',[vehicle.id])).rows;
    await api(owner,'POST',`/vehicles/${vehicle.id}/authorizations`,{borrower_email:other.email,expires_at:new Date(Date.now()+86400000).toISOString()},409);
    await api(owner,'DELETE',`/vehicles/${vehicle.id}/authorizations/${auth.id}`,undefined,409);
  });
  await check('Ending notice is not return; dispute and two confirmations are distinct',async()=>{
    agreement=await api(driver,'POST',`/vehicle-access/agreements/${agreement.id}/end`,{expected_revision:agreement.revision,reason:'Đề nghị kết thúc và hẹn trả xe theo điều khoản'});
    assert.equal(agreement.status,'return_pending');assert.equal(agreement.closed_at,null);
    assert.equal((await sql.query('SELECT status FROM vehicle_authorizations WHERE vehicle_id=$1',[vehicle.id])).rows[0].status,'active');
    agreement=await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/handover`,{expected_revision:agreement.revision,decision:'returned',note:'Chủ xe xác nhận đã nhận đủ xe'});
    assert.equal(agreement.closed_at,null);
    agreement=await api(driver,'POST',`/vehicle-access/agreements/${agreement.id}/handover`,{expected_revision:agreement.revision,decision:'dispute',note:'Cần đối chiếu lại nội dung bàn giao'});
    assert.equal(agreement.owner_returned,true);assert.equal(agreement.driver_returned,false);
    agreement=await api(driver,'POST',`/vehicle-access/agreements/${agreement.id}/handover`,{expected_revision:agreement.revision,decision:'returned',note:'Đã đối chiếu và đồng ý trả xe'});
    assert.equal(agreement.status,'archived');assert(agreement.retain_until);assert.equal(new Date(agreement.retain_until).getUTCFullYear()-new Date(agreement.closed_at).getUTCFullYear(),3);
    await api(owner,'PUT',`/vehicle-access/agreements/${agreement.id}`,{...terms,kind:undefined,expected_revision:agreement.revision},409);
  });
  await check('Evidence ACL and logical 3-year expiry block reads before physical cleanup',async()=>{
    const doc=agreement.snapshot.documents[0].id;
    const bytes=await service.document(driver.id,agreement.id,doc);assert.equal(bytes.subarray(1,4).toString(),'PNG');bytes.fill(0);
    await api(other,'GET',`/vehicle-access/agreements/${agreement.id}/evidence/${doc}`,undefined,404);
    await sql.query("UPDATE vehicle_access_agreements SET retain_until=clock_timestamp()-interval '1 second' WHERE id=$1",[agreement.id]);
    await api(driver,'GET','/vehicle-access/agreements/'+agreement.id,undefined,404);
    await assert.rejects(service.document(driver.id,agreement.id,doc),e=>e.getStatus()===404);
    await service.cleanup();assert.equal((await sql.query('SELECT count(*)::int AS n FROM vehicle_access_evidence WHERE agreement_id=$1',[agreement.id])).rows[0].n,0);
  });
  async function ready(kind='borrow',open=false){
    let a=await api(owner,'POST','/vehicle-access/agreements',{...terms,kind,ends_on:open?null:terms.ends_on,open_ended:open,vehicle_id:vehicle.id,account_id:driverCard.account_id},201);
    a=await api(owner,'POST',`/vehicle-access/agreements/${a.id}/evidence`,{expected_revision:a.revision,image:png(),masked_copy:true},201);
    await api(owner,'POST',`/vehicle-access/agreements/${a.id}/sign`,signature(owner,a));
    a=await api(driver,'POST',`/vehicle-access/agreements/${a.id}/sign`,signature(driver,a));
    await api(reviewer,'POST',`/vehicle-access/review/${a.id}/claim`,{});return a;
  }
  await check('Concurrent final review produces one grant; second command cannot duplicate authority',async()=>{
    agreement=await ready();
    const decision={expected_revision:agreement.revision,decision:'approve',eligibility_checked:true,note:'Đối chiếu độc lập bộ dữ liệu QA'};
    const replies=await Promise.all([1,2].map(()=>api(reviewer,'POST',`/vehicle-access/review/${agreement.id}/decision`,decision,[200,409])));
    assert.equal(replies.filter(x=>x.status==='active').length,1);
    assert.equal((await sql.query("SELECT count(*)::int AS n FROM vehicle_authorizations WHERE vehicle_id=$1 AND status='active'",[vehicle.id])).rows[0].n,1);
  });
  await check('Borrow revocation requires owner/reason and retry cannot reset its timestamp',async()=>{
    const body={expected_revision:agreement.revision,reason:'Chủ xe cần nhận lại xe theo thỏa thuận'};
    await api(driver,'POST',`/vehicle-access/agreements/${agreement.id}/revoke`,body,404);
    await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/revoke`,{...body,reason:'x'},400);
    const a=await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/revoke`,body);
    const b=await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/revoke`,body);
    assert(a.revoked_at);assert.equal(a.revoked_at,b.revoked_at);
  });
  await check('24-hour cooldown covers owner invitation and driver request, including new code',async()=>{
    await api(owner,'POST','/vehicle-access/agreements',{...terms,vehicle_id:vehicle.id,account_id:driverCard.account_id},409);
    const intro=await api(owner,'POST','/vehicle-access/introductions',{vehicle_id:vehicle.id},201);
    const receipt=await api(driver,'POST','/vehicle-access/resolve',{code:intro.code});
    await api(driver,'POST','/vehicle-access/agreements',{...terms,receipt_id:receipt.receipt_id},409);
    await sql.query("UPDATE vehicle_access_agreements SET revoked_at=clock_timestamp()-interval '24 hours' WHERE id=$1",[agreement.id]);
    const request=await api(driver,'POST','/vehicle-access/agreements',{...terms,receipt_id:receipt.receipt_id},201);
    assert.equal(request.my_role,'driver');assert.equal(request.snapshot.owner.account_id,(await api(owner,'GET','/connections/me')).account_id);
    await api(owner,'POST',`/vehicle-access/agreements/${request.id}/withdraw`,{expected_revision:request.revision},404);
    await api(driver,'POST',`/vehicle-access/agreements/${request.id}/withdraw`,{expected_revision:request.revision});
  });
  await check('Open-ended rental creates bounded-by-agreement authority, with no payment requirement or unilateral borrow revoke',async()=>{
    agreement=await ready('rent',true);
    agreement=await api(reviewer,'POST',`/vehicle-access/review/${agreement.id}/decision`,{expected_revision:agreement.revision,decision:'approve',eligibility_checked:true,note:'Đã kiểm tra điều khoản trả xe chưa chốt ngày'});
    assert.equal(agreement.status,'active');assert.equal(agreement.snapshot.ends_on,null);
    await api(owner,'POST',`/vehicle-access/agreements/${agreement.id}/revoke`,{expected_revision:agreement.revision,reason:'Không được thu hồi thuê qua đường mượn'},409);
  });
  const closureVehicle=await api(owner,'POST','/vehicles',{type:'car',license_plate:'QA-CLOSURE-003',brand_model:'Xe kiểm phản hồi đóng'},201);
  async function closingDraft(){return api(owner,'POST','/vehicle-access/agreements',{...terms,vehicle_id:closureVehicle.id,account_id:driverCard.account_id},201);}
  async function persistedClosure(reply,status){
    assert.equal(reply.status,status);assert.equal(typeof reply.closed_at,'string');assert.equal(typeof reply.retain_until,'string');
    assert(Number.isFinite(Date.parse(reply.closed_at)));assert(Number.isFinite(Date.parse(reply.retain_until)));
    const persisted=await api(driver,'GET','/vehicle-access/agreements/'+reply.id);
    const row=(await sql.query('SELECT closed_at,retain_until FROM vehicle_access_agreements WHERE id=$1',[reply.id])).rows[0];
    assert.equal(reply.closed_at,persisted.closed_at);assert.equal(reply.retain_until,persisted.retain_until);
    assert.equal(reply.closed_at,row.closed_at.toISOString());assert.equal(reply.retain_until,row.retain_until.toISOString());
    assert.equal(new Date(reply.retain_until).getUTCFullYear()-new Date(reply.closed_at).getUTCFullYear(),3);
  }
  await check('First withdrawal response includes persisted closure and stable retention timestamps',async()=>{
    const draft=await closingDraft(),body={expected_revision:draft.revision};
    const first=await api(owner,'POST',`/vehicle-access/agreements/${draft.id}/withdraw`,body);
    await persistedClosure(first,'withdrawn');
    const repeated=await api(owner,'POST',`/vehicle-access/agreements/${draft.id}/withdraw`,body);
    assert.equal(first.closed_at,repeated.closed_at);assert.equal(first.retain_until,repeated.retain_until);
  });
  await check('First recipient rejection response matches the stored row and an idempotent retry',async()=>{
    const draft=await closingDraft(),body={expected_revision:draft.revision};
    const first=await api(driver,'POST',`/vehicle-access/agreements/${draft.id}/reject`,body);
    await persistedClosure(first,'rejected');
    const repeated=await api(driver,'POST',`/vehicle-access/agreements/${draft.id}/reject`,body);
    assert.equal(first.closed_at,repeated.closed_at);assert.equal(first.retain_until,repeated.retain_until);
  });
  await check('Independent reviewer rejection immediately returns persisted closure metadata',async()=>{
    let draft=await closingDraft();
    draft=await api(owner,'POST',`/vehicle-access/agreements/${draft.id}/evidence`,{expected_revision:draft.revision,image:png(),masked_copy:true},201);
    await api(owner,'POST',`/vehicle-access/agreements/${draft.id}/sign`,signature(owner,draft));
    draft=await api(driver,'POST',`/vehicle-access/agreements/${draft.id}/sign`,signature(driver,draft));
    await api(reviewer,'POST',`/vehicle-access/review/${draft.id}/claim`,{});
    const reply=await api(reviewer,'POST',`/vehicle-access/review/${draft.id}/decision`,{expected_revision:draft.revision,decision:'reject',eligibility_checked:true,note:'Bộ kiểm thử phản hồi đóng hồ sơ tổng hợp'});
    await persistedClosure(reply,'rejected');
  });
};
