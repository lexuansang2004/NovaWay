import { Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { AccessDatabase } from './access-database';
import { ConnectionsService } from '../connections/connections.service';
import { contactName } from '../connections/connections-policy';
import { codeHash, maskedPlate, validVehicleCode, vehicleCode } from './discovery-policy';
export const introductionUnavailable=()=>new NotFoundException({error_code:'VEHICLE_INTRODUCTION_UNAVAILABLE',message:'Mã giới thiệu không còn khả dụng. Hãy liên hệ người quản lý xe để nhận mã mới.'});

@Injectable()
export class DiscoveryService {
  constructor(readonly db:AccessDatabase,readonly connections:ConnectionsService){}
  async ownerVehicle(m:EntityManager,user:string,vehicle:string){
    const [row]=await m.query('SELECT * FROM vehicles WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL FOR UPDATE',[vehicle,user]);
    if(!row)throw introductionUnavailable();return row;
  }
  create(user:string,vehicle:string,rotate=false){return this.db.run(async m=>{
    await this.ownerVehicle(m,user,vehicle);
    if(rotate)await m.query('UPDATE vehicle_introductions SET revoked_at=clock_timestamp() WHERE vehicle_id=$1 AND revoked_at IS NULL',[vehicle]);
    const code=vehicleCode();
    const [row]=await m.query(`INSERT INTO vehicle_introductions(vehicle_id,owner_id,token_hash,expires_at)
      VALUES($1,$2,$3,clock_timestamp()+interval '24 hours') RETURNING id,expires_at`,[vehicle,user,codeHash(code)]);
    return {...row,code,qr_payload:{v:1,kind:'novaway-vehicle',code}};
  });}
  list(user:string,vehicle:string){return this.db.run(async m=>{
    await this.ownerVehicle(m,user,vehicle);
    return m.query(`SELECT id,created_at,expires_at,revoked_at,revoked_at IS NULL AND expires_at>clock_timestamp() AS available
      FROM vehicle_introductions WHERE vehicle_id=$1 AND owner_id=$2 ORDER BY created_at DESC LIMIT 30`,[vehicle,user]);
  });}
  revoke(user:string,id:string){return this.db.run(async m=>{
    const [intro]=await m.query('SELECT vehicle_id FROM vehicle_introductions WHERE id=$1 AND owner_id=$2',[id,user]);if(!intro)throw introductionUnavailable();
    await this.ownerVehicle(m,user,intro.vehicle_id);
    const [[row]]=await m.query(`UPDATE vehicle_introductions SET revoked_at=COALESCE(revoked_at,clock_timestamp())
      WHERE id=$1 AND owner_id=$2 RETURNING id,revoked_at`,[id,user]);return row;
  });}
  // Called again inside the proposal transaction. A preview is never authority.
  async receipt(m:EntityManager,user:string,id:string){
    const [before]=await m.query('SELECT vehicle_id FROM vehicle_discovery_receipts WHERE id=$1 AND user_id=$2',[id,user]);if(!before)throw introductionUnavailable();
    const [vehicle]=await m.query('SELECT * FROM vehicles WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[before.vehicle_id]);if(!vehicle)throw introductionUnavailable();
    const [row]=await m.query(`SELECT r.*,i.owner_id AS current_owner FROM vehicle_discovery_receipts r JOIN vehicle_introductions i ON i.id=r.introduction_id
      WHERE r.id=$1 AND r.user_id=$2 AND r.expires_at>clock_timestamp() AND i.expires_at>clock_timestamp()
      AND i.revoked_at IS NULL AND i.owner_id=$3 AND r.owner_id=$3`,[id,user,vehicle.user_id]);
    if(!row||user===vehicle.user_id||await this.connections.blocked(m,user,vehicle.user_id))throw introductionUnavailable();
    return {receipt:row,vehicle};
  }
  resolve(user:string,code:string){return this.db.run(async m=>{
    if(!validVehicleCode(code))throw introductionUnavailable();
    const hash=codeHash(code);
    const [before]=await m.query('SELECT vehicle_id FROM vehicle_introductions WHERE token_hash=$1',[hash]);if(!before)throw introductionUnavailable();
    const [vehicle]=await m.query('SELECT * FROM vehicles WHERE id=$1 AND deleted_at IS NULL FOR SHARE',[before.vehicle_id]);if(!vehicle)throw introductionUnavailable();
    const [intro]=await m.query(`SELECT * FROM vehicle_introductions WHERE token_hash=$1 AND owner_id=$2
      AND revoked_at IS NULL AND expires_at>clock_timestamp()`,[hash,vehicle.user_id]);
    if(!intro||user===vehicle.user_id||await this.connections.blocked(m,user,vehicle.user_id))throw introductionUnavailable();
    const [receipt]=await m.query(`INSERT INTO vehicle_discovery_receipts(user_id,introduction_id,vehicle_id,owner_id,expires_at) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(user_id,introduction_id) DO UPDATE SET expires_at=EXCLUDED.expires_at RETURNING id,expires_at`,[user,intro.id,vehicle.id,vehicle.user_id,intro.expires_at]);
    const owner=await this.connections.contact(m,vehicle.user_id);
    return {receipt_id:receipt.id,expires_at:receipt.expires_at,vehicle:{type:vehicle.type,brand_model:vehicle.brand_model,plate_hint:maskedPlate(vehicle.license_plate)},owner:{account_id:owner.public_handle,public_name:contactName(owner.public_handle,owner.public_name)}};
  });}
}
