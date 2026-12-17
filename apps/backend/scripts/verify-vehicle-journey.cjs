// Full authority/crypto/HTTP/SQL path; only FaceExtractor is replaced with a synthetic descriptor.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
module.exports=async({app,api,check,sql,users,root})=>{
  const [owner,driver,other]=users;
  const {VehicleUseService}=require(path.join(root,'dist/vehicle-access/vehicle-use.service.js')),use=app.get(VehicleUseService);
  const rows=await sql.query("SELECT * FROM vehicle_access_agreements WHERE status='active' AND kind='rent'");assert.equal(rows.rows.length,1);const agreement=rows.rows[0],vehicle=agreement.vehicle_id;
  await check('Only an effective grant exposes a vehicle; friendship and discovery alone do not',async()=>{
    const available=await api(driver,'GET','/vehicle-access/available');assert.equal(available.vehicles.length,1);assert.equal(available.vehicles[0].relationship,'rent');
    assert.equal((await api(other,'GET','/vehicle-access/available')).vehicles.length,0);
    await api(other,'POST','/vehicle-access/selection',{vehicle_id:vehicle},400);
  });
  await check('Per-account selection does not alter the manager global active vehicle',async()=>{
    const before=(await sql.query('SELECT is_active FROM vehicles WHERE id=$1',[vehicle])).rows[0].is_active;
    await api(driver,'POST','/vehicle-access/selection',{vehicle_id:vehicle});
    assert.equal((await sql.query('SELECT is_active FROM vehicles WHERE id=$1',[vehicle])).rows[0].is_active,before);
    await use.db.run(m=>use.assertCanUse(m,driver.id,vehicle));
    const listed=await api(driver,'GET','/vehicle-access/available');assert.equal(listed.vehicles[0].is_active,true);
  });
  await check('Future grants and expiration are enforced at the DB clock before starting',async()=>{
    await sql.query("UPDATE vehicle_authorizations SET granted_at=clock_timestamp()+interval '1 day' WHERE id=$1",[agreement.authorization_id]);
    assert.equal((await api(driver,'GET','/vehicle-access/available')).vehicles.length,0);
    await assert.rejects(use.db.run(m=>use.assertCanUse(m,driver.id,vehicle)),e=>e.getStatus()===400);
    await sql.query("UPDATE vehicle_authorizations SET granted_at=clock_timestamp()-interval '1 day',expires_at=clock_timestamp() WHERE id=$1",[agreement.authorization_id]);
    assert.equal((await api(driver,'GET','/vehicle-access/available')).vehicles.length,0);
    await sql.query("UPDATE vehicle_authorizations SET expires_at='infinity' WHERE id=$1",[agreement.authorization_id]);
  });
  const frames=Array(3).fill(Buffer.alloc(96,65).toString('base64'));
  await check('Borrower with no owned vehicle can enroll own encrypted 30-day reference',async()=>{
    assert.equal((await sql.query('SELECT count(*)::int AS n FROM vehicles WHERE user_id=$1',[driver.id])).rows[0].n,0);
    const profile=await api(driver,'POST','/driver-identity/profile',{current_password:driver.password,consent:true,frames},201);
    assert.equal(profile.enrolled,true);assert.equal(profile.retention_days,30);
    const row=(await sql.query('SELECT * FROM driver_face_profiles WHERE user_id=$1',[driver.id])).rows[0];assert(row.template_ciphertext);const plain=Buffer.alloc(512);plain.writeFloatLE(1);assert(!row.template_ciphertext.equals(plain));
  });
  let trip;
  await check('Atomic local start accepts selected borrowed vehicle and records authorization',async()=>{
    const id=crypto.randomUUID();trip=await api(driver,'POST','/driver-identity/trips/start',{request_id:id,vehicle_id:vehicle,consent:true,presentation_consent:true,frames},201);
    assert.equal(trip.status,'active');
    const row=(await sql.query('SELECT b.vehicle_authorization_id FROM trips t JOIN biometric_verifications b ON b.id=t.biometric_verification_id WHERE t.id=$1',[trip.id])).rows[0];assert.equal(row.vehicle_authorization_id,agreement.authorization_id);
    const repeated=await api(driver,'POST','/driver-identity/trips/start',{request_id:id,vehicle_id:vehicle,consent:true,presentation_consent:true,frames},201);assert.equal(repeated.id,trip.id);
  });
  await check('Revoked authority blocks new start without cutting an already active trip',async()=>{
    await sql.query("UPDATE vehicle_authorizations SET status='revoked',revoked_at=clock_timestamp() WHERE id=$1",[agreement.authorization_id]);
    assert.equal((await sql.query('SELECT status FROM trips WHERE id=$1',[trip.id])).rows[0].status,'active');
    await api(driver,'POST','/driver-identity/trips/start',{request_id:crypto.randomUUID(),vehicle_id:vehicle,consent:true,presentation_consent:true,frames},400);
    await sql.query("UPDATE trips SET status='ended',ended_at=clock_timestamp() WHERE id=$1",[trip.id]);
    await sql.query("UPDATE vehicle_authorizations SET status='active',revoked_at=NULL WHERE id=$1",[agreement.authorization_id]);
  });
  await check('Legacy mock biometric and old trip-start cannot bypass registered-driver matching',async()=>{
    await api(driver,'POST','/trips/start',{vehicle_id:vehicle,verification_id:crypto.randomUUID(),consent:true},400);
  });
  await check('Authority is checked again after capture; mid-capture expiration rolls back the new trip',async()=>{
    const {FaceExtractor}=require(path.join(root,'dist/driver-identity/local-face-extractor.js')),extractor=app.get(FaceExtractor),original=extractor.extract;
    let extracted=false;const request=crypto.randomUUID();extractor.extract=async()=>{extracted=true;await sql.query("UPDATE vehicle_authorizations SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[agreement.authorization_id]);return original();};
    try{await api(driver,'POST','/driver-identity/trips/start',{request_id:request,vehicle_id:vehicle,consent:true,presentation_consent:true,frames},400);assert.equal(extracted,true);assert.equal((await sql.query('SELECT count(*)::int AS n FROM trips WHERE id=$1',[request])).rows[0].n,0);}
    finally{extractor.extract=original;await sql.query("UPDATE vehicle_authorizations SET expires_at='infinity' WHERE id=$1",[agreement.authorization_id]);}
  });
};
