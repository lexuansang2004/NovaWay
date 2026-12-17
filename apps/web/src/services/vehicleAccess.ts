import { apiClient,ApiError } from '@/lib/apiClient';
import { getToken } from './authService';
import type { Vehicle } from './vehiclesService';
export const vehicleAccessEnabled=import.meta.env.VITE_VEHICLE_ACCESS_ENABLED==='true';
export type Contact={account_id:string;public_name:string};
export type Connection=Contact&{id:string;online?:boolean|null;offline_minutes?:number|null};
export type PresenceMode = 'automatic' | 'offline' | 'hidden';
export type PresenceSettings = { visible: boolean; mode?: PresenceMode };
export type ContactList={friends:Connection[];incoming:Connection[];outgoing:Connection[]};
export type SafetyFriend=Contact&{safety_email:string|null};
export type AccountCard=Contact&{discoverable:boolean;safety_email_visible?:boolean;public_name_set?:boolean;qr_payload:QrPayload};
export type SearchResult=Contact&{is_friend:boolean;connection:{id:string;direction:'outgoing'|'incoming'}|null};
export type QrPayload={v:1;kind:'novaway-account'|'novaway-vehicle';code:string};
export type Introduction={id:string;code:string;expires_at:string;qr_payload:QrPayload};
export type VehiclePreview={receipt_id:string;expires_at:string;vehicle:{type:string;brand_model:string|null;plate_hint:string};owner:Contact};
export type AgreementItem={id:string;kind:'borrow'|'rent';status:string;revision:number;starts_on:string;ends_on:string|null;sign_count:number;reviewed:boolean;my_role:'owner'|'driver';other:Contact;vehicle:VehiclePreview['vehicle']};
export type AgreementGroups={pending:AgreementItem[];active:AgreementItem[];history:AgreementItem[]};
export type AgreementTerms={starts_on:string;ends_on:string|null;open_ended:boolean;terms:string;document_ready:boolean;eligibility_declared:boolean};
export type AgreementDetail={id:string;vehicle_id:string;kind:'borrow'|'rent';status:string;revision:number;hash:string;snapshot:AgreementTerms&{kind:'borrow'|'rent';vehicle:{type:string;brand_model:string|null;license_plate:string};owner:Contact;driver:Contact;documents:{id:string;sha256:string;mime:string}[]};my_role:'owner'|'driver'|'reviewer';is_creator:boolean;signatures:{party:'owner'|'driver';signed_at:string}[];review:{decision:'approve'|'reject';reviewed_at:string}|null;closed_at:string|null;retain_until:string|null;owner_returned:boolean;driver_returned:boolean;revoked_at:string|null};
export type AvailableVehicle=Vehicle&{relationship:'owned'|'borrow'|'rent'};
function token(){const value=getToken();if(!value)throw new ApiError(401,'UNAUTHORIZED','Phiên đăng nhập đã kết thúc.');return value;}
async function scoped<T>(work:(value:string)=>Promise<T>):Promise<T>{const value=token(),result=await work(value);if(getToken()!==value)throw new ApiError(409,'SESSION_CHANGED','Tài khoản đã thay đổi. Hãy mở lại màn hình để kiểm tra.');return result;}
export const accessApi={
  get:<T>(path:string,signal?:AbortSignal)=>scoped(t=>apiClient.get<T>('/vehicle-access'+path,t,{signal})),
  post:<T>(path:string,body:unknown={})=>scoped(t=>apiClient.post<T>('/vehicle-access'+path,body,t)),
  put:<T>(path:string,body:unknown)=>scoped(t=>apiClient.put<T>('/vehicle-access'+path,body,t)),
};
export const connectionsApi={
  updatePresence:(mode:PresenceMode)=>scoped(t=>apiClient.patch<PresenceSettings>('/connections/presence-preference',{mode},t)),
  get:<T>(path:string,signal?:AbortSignal)=>scoped(t=>apiClient.get<T>('/connections'+path,t,{signal})),
  post:<T>(path:string,body:unknown)=>scoped(t=>apiClient.post<T>('/connections'+path,body,t)),
  update:(body:{public_name:string;discoverable:boolean;safety_email_visible?:boolean})=>scoped(t=>apiClient.patch<AccountCard>('/connections/me',body,t)),
  unblock:(account:string)=>scoped(t=>apiClient.delete('/connections/blocks/'+account,t)),
};
export const listAvailableVehicles=()=>accessApi.get<{vehicles:AvailableVehicle[]}>('/available').then(r=>r.vehicles);
export const selectAvailableVehicle=(vehicle_id:string)=>accessApi.post('/selection',{vehicle_id});
export function accessError(error:unknown):string{return error instanceof ApiError?error.message:'Chưa kết nối được máy chủ. Dữ liệu đã gửi vẫn được giữ; hãy tải lại để kiểm tra.';}
export function todayVietnam():string{return new Date(Date.now()+7*3600000).toISOString().slice(0,10);}
export async function downloadAgreementDocument(agreement:string,document:string){
  const base=import.meta.env.VITE_API_BASE_URL??'http://localhost:3000/api';
  const response=await fetch(base+`/vehicle-access/agreements/${agreement}/evidence/${document}`,{headers:{Authorization:'Bearer '+token()},cache:'no-store'});
  if(!response.ok)throw new Error('Không tải được tài liệu. Hãy kiểm tra phiên đăng nhập và quyền truy cập.');
  const url=URL.createObjectURL(await response.blob());const a=window.document.createElement('a');a.href=url;a.download='NovaWay-document.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
