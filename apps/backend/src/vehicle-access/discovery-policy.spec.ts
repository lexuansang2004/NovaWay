import { codeHash, maskedPlate, validVehicleCode, vehicleCode } from './discovery-policy';
describe('vehicle introduction namespace and secrecy',()=>{
  it('generates independent high entropy tokens and one-way fixed-size hashes',()=>{const a=vehicleCode(),b=vehicleCode();expect(validVehicleCode(a)).toBe(true);expect(a).not.toBe(b);expect(codeHash(a)).toMatch(/^[a-f0-9]{64}$/);expect(codeHash(a)).not.toContain(a);expect(codeHash(a)).toBe(codeHash(a));});
  it('rejects account QR, URLs, uppercase and truncated vehicle codes',()=>{for(const value of ['nwu_'+'a'.repeat(36),'https://example.com/#vehicle=x','nwv_'+'a'.repeat(47),'nwv_'+'A'.repeat(48),null])expect(validVehicleCode(value)).toBe(false);});
  it('returns only a plate hint in a pre-agreement preview',()=>{expect(maskedPlate('QA-DEMO-123')).toBe('•••123');expect(maskedPlate('AB')).toBe('•••');});
});
