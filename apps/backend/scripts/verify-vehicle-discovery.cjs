const assert=require('node:assert/strict');
module.exports=async({app,api,check,sql,users,root})=>{
  const [owner,driver,other]=users;
  const vehicle=await api(owner,'POST','/vehicles',{type:'motorbike',license_plate:'QA-SYNTHETIC-001',brand_model:'Xe QA'},201);
  let intro,receipt;
  await check('Vehicle registry is owner-only and disabled by default for new vehicles',async()=>{
    assert.deepEqual(await api(owner,'GET','/vehicle-access/introductions?vehicle_id='+vehicle.id),[]);
    await api(driver,'POST','/vehicle-access/introductions',{vehicle_id:vehicle.id},404);
    await api(driver,'GET','/vehicle-access/introductions?vehicle_id='+vehicle.id,undefined,404);
  });
  await check('Vehicle QR namespace, one-time token and hashed registry',async()=>{
    intro=await api(owner,'POST','/vehicle-access/introductions',{vehicle_id:vehicle.id},201);
    assert.equal(intro.qr_payload.kind,'novaway-vehicle');assert.match(intro.code,/^nwv_[a-f0-9]{48}$/);
    const rows=(await sql.query('SELECT * FROM vehicle_introductions')).rows;
    assert(!JSON.stringify(rows).includes(intro.code));
    assert(!JSON.stringify(await api(owner,'GET','/vehicle-access/introductions?vehicle_id='+vehicle.id)).includes(intro.code));
  });
  await check('Preview contains only masked plate and public manager card; same receipt reused',async()=>{
    receipt=await api(driver,'POST','/vehicle-access/resolve',{code:intro.code});
    assert.equal(receipt.vehicle.plate_hint,'•••001');
    assert.deepEqual(Object.keys(receipt.vehicle).sort(),['brand_model','plate_hint','type']);
    assert.deepEqual(Object.keys(receipt.owner).sort(),['account_id','public_name']);
    assert.equal((await api(driver,'POST','/vehicle-access/resolve',{code:intro.code})).receipt_id,receipt.receipt_id);
    await api(owner,'POST','/vehicle-access/resolve',{code:intro.code},404);
  });
  await check('Account QR, malformed and unknown vehicle tokens are rejected',async()=>{
    const account=await api(owner,'GET','/connections/me');
    await api(driver,'POST','/vehicle-access/resolve',{code:account.account_id},404);
    await api(driver,'POST','/vehicle-access/resolve',{code:'nwv_'+'0'.repeat(48)},404);
    await api(null,'POST','/vehicle-access/resolve',{code:intro.code},401);
  });
  const {DiscoveryService}=require(require('node:path').join(root,'dist/vehicle-access/discovery.service.js'));
  const service=app.get(DiscoveryService);
  await check('Receipt is user-bound and rechecked after row lock',async()=>{
    await service.db.run(m=>service.receipt(m,driver.id,receipt.receipt_id));
    await assert.rejects(service.db.run(m=>service.receipt(m,other.id,receipt.receipt_id)),e=>e.getStatus()===404);
  });
  await check('Rotation revokes old code and previously issued receipt',async()=>{
    const next=await api(owner,'POST','/vehicle-access/introductions/rotate',{vehicle_id:vehicle.id},201);
    assert.notEqual(next.code,intro.code);
    await api(driver,'POST','/vehicle-access/resolve',{code:intro.code},404);
    await assert.rejects(service.db.run(m=>service.receipt(m,driver.id,receipt.receipt_id)),e=>e.getStatus()===404);
    intro=next;receipt=await api(driver,'POST','/vehicle-access/resolve',{code:intro.code});
  });
  await check('Block prevents discovery in both directions',async()=>{
    const card=await api(driver,'GET','/connections/me');
    await api(owner,'POST','/connections/blocks',{account_id:card.account_id},204);
    await api(driver,'POST','/vehicle-access/resolve',{code:intro.code},404);
    await assert.rejects(service.db.run(m=>service.receipt(m,driver.id,receipt.receipt_id)),e=>e.getStatus()===404);
    await api(owner,'DELETE','/connections/blocks/'+card.account_id,undefined,204);
  });
  await check('Expiry at equality and stale receipts cannot authorize a proposal',async()=>{
    await sql.query("UPDATE vehicle_introductions SET created_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp() WHERE id=$1",[intro.id]);
    await api(driver,'POST','/vehicle-access/resolve',{code:intro.code},404);
    await assert.rejects(service.db.run(m=>service.receipt(m,driver.id,receipt.receipt_id)),e=>e.getStatus()===404);
  });
  await check('Revoke is owner-only and idempotent with stable timestamp',async()=>{
    const next=await api(owner,'POST','/vehicle-access/introductions',{vehicle_id:vehicle.id},201);
    await api(driver,'POST',`/vehicle-access/introductions/${next.id}/revoke`,{},404);
    const a=await api(owner,'POST',`/vehicle-access/introductions/${next.id}/revoke`,{});
    const b=await api(owner,'POST',`/vehicle-access/introductions/${next.id}/revoke`,{});
    assert.equal(a.id,next.id);assert.match(a.revoked_at,/^\d{4}-\d{2}-\d{2}T/);
    assert.equal(a.revoked_at,b.revoked_at);
    await api(driver,'POST','/vehicle-access/resolve',{code:next.code},404);
  });
  await check('Concurrent rotations serialize on the vehicle; only last token survives',async()=>{
    const codes=await Promise.all([1,2].map(()=>api(owner,'POST','/vehicle-access/introductions/rotate',{vehicle_id:vehicle.id},201)));
    const active=(await api(owner,'GET','/vehicle-access/introductions?vehicle_id='+vehicle.id)).filter(x=>x.available);
    assert.equal(active.length,1);
    const winning=codes.find(x=>x.id===active[0].id),losing=codes.find(x=>x.id!==active[0].id);
    await api(driver,'POST','/vehicle-access/resolve',{code:winning.code});
    await api(driver,'POST','/vehicle-access/resolve',{code:losing.code},404);
  });
};
