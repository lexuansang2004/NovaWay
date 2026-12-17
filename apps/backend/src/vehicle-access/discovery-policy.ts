import { createHash, randomBytes } from 'crypto';
export function vehicleCode():string{return 'nwv_'+randomBytes(24).toString('hex');}
export function validVehicleCode(code:unknown):code is string{return typeof code==='string'&&/^nwv_[a-f0-9]{48}$/.test(code);}
export function codeHash(code:string):string{return createHash('sha256').update(code).digest('hex');}
export function maskedPlate(plate:string):string{const chars=[...plate];return chars.length>3?'•••'+chars.slice(-3).join(''):'•••';}
