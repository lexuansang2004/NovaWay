import { BadRequestException, Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { AccessDatabase } from './access-database';
const unavailable=()=>new BadRequestException({error_code:'NO_ACTIVE_VEHICLE',message:'Phương tiện chưa được chọn hoặc quyền sử dụng đã hết hiệu lực. Hãy kiểm tra trong Mượn & Thuê.'});
@Injectable()
export class VehicleUseService{
  constructor(readonly db:AccessDatabase){}
  enabled(){return this.db.enabled();}
  async grant(m:EntityManager,user:string,vehicle:string){
    const [row]=await m.query(`SELECT a.id,g.kind FROM vehicle_authorizations a LEFT JOIN vehicle_access_agreements g ON g.authorization_id=a.id
      WHERE a.vehicle_id=$1 AND a.borrower_id=$2 AND a.status='active' AND a.revoked_at IS NULL
      AND a.granted_at<=clock_timestamp() AND a.expires_at>clock_timestamp()
      AND (g.id IS NULL OR g.status IN('active','return_pending','disputed')) LIMIT 1`,[vehicle,user]);return row;
  }
  async assertCanUse(m:EntityManager,user:string,vehicle:string,selection=true):Promise<string|null>{
    const [row]=await m.query('SELECT user_id,is_active FROM vehicles WHERE id=$1 AND deleted_at IS NULL',[vehicle]);if(!row)throw unavailable();
    let auth:string|null=null;if(row.user_id!==user){auth=(await this.grant(m,user,vehicle))?.id||null;if(!auth)throw unavailable();}
    if(selection){const [s]=await m.query('SELECT vehicle_id FROM account_vehicle_selections WHERE user_id=$1',[user]);
      if(s?s.vehicle_id!==vehicle:row.user_id!==user||!row.is_active)throw unavailable();}
    return auth;
  }
  async hasAccess(m:EntityManager,user:string):Promise<boolean>{const rows=await m.query(`SELECT 1 FROM vehicles v WHERE v.deleted_at IS NULL AND (v.user_id=$1 OR EXISTS(
    SELECT 1 FROM vehicle_authorizations a LEFT JOIN vehicle_access_agreements g ON g.authorization_id=a.id
    WHERE a.vehicle_id=v.id AND a.borrower_id=$1 AND a.status='active' AND a.revoked_at IS NULL AND a.granted_at<=clock_timestamp() AND a.expires_at>clock_timestamp()
    AND(g.id IS NULL OR g.status IN('active','return_pending','disputed')))) LIMIT 1`,[user]);return rows.length>0;}
  available(user:string){return this.db.run(async m=>{const rows=await m.query(`SELECT v.id,v.type,v.license_plate,v.brand_model,
    CASE WHEN s.vehicle_id IS NOT NULL THEN s.vehicle_id=v.id ELSE v.user_id=$1 AND v.is_active END AS is_active,
    CASE WHEN v.user_id=$1 THEN 'owned' ELSE COALESCE(g.kind,'borrow') END AS relationship
    FROM vehicles v LEFT JOIN account_vehicle_selections s ON s.user_id=$1
    LEFT JOIN LATERAL(SELECT a.id FROM vehicle_authorizations a WHERE a.vehicle_id=v.id AND a.borrower_id=$1 AND a.status='active'
      AND a.revoked_at IS NULL AND a.granted_at<=clock_timestamp() AND a.expires_at>clock_timestamp() LIMIT 1) auth ON true
    LEFT JOIN vehicle_access_agreements g ON g.authorization_id=auth.id
    WHERE v.deleted_at IS NULL AND (v.user_id=$1 OR (auth.id IS NOT NULL AND(g.id IS NULL OR g.status IN('active','return_pending','disputed')))) ORDER BY v.created_at DESC`,[user]);return {vehicles:rows};});}
  select(user:string,vehicle:string){return this.db.run(async m=>{
    await m.query('SELECT id FROM vehicles WHERE id=$1 FOR UPDATE',[vehicle]);await this.assertCanUse(m,user,vehicle,false);
    await m.query(`INSERT INTO account_vehicle_selections(user_id,vehicle_id) VALUES($1,$2) ON CONFLICT(user_id)
      DO UPDATE SET vehicle_id=EXCLUDED.vehicle_id,selected_at=clock_timestamp()`,[user,vehicle]);return {vehicle_id:vehicle};
  });}
}
