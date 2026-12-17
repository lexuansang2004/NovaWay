import { aad,agreementTerms,digest,seal,unseal,vnToday } from './agreement-policy';
describe('agreement authority and encrypted records',()=>{
  const terms={starts_on:'2026-11-14',ends_on:'2027-02-15',open_ended:false,terms:'Điều khoản trả xe đã được hai bên đọc và thỏa thuận.',document_ready:true,eligibility_declared:true};
  it('permits future long periods, rejects past/invalid dates and inconsistent open ends',()=>{
    expect(agreementTerms(terms,'2026-11-14')).toEqual(terms);
    expect(agreementTerms({...terms,ends_on:null,open_ended:true},'2026-11-14').ends_on).toBeNull();
    for(const patch of [{starts_on:'2026-11-13'},{ends_on:'2026-11-01'},{starts_on:'2026-99-99'},{ends_on:null},{document_ready:false},{eligibility_declared:false}])expect(()=>agreementTerms({...terms,...patch},'2026-11-14')).toThrow();
  });
  it('computes the date at midnight Vietnam, independent of the host timezone',()=>{expect(vnToday(new Date('2026-11-13T17:00:00Z'))).toBe('2026-11-14');});
  it('cannot swap encrypted records between parties, items or revisions',()=>{
    const key=Buffer.alloc(32,7),data=Buffer.from('private synthetic agreement');const context=aad('signature','agreement-a',1,'party-a'),row=seal(data,key,context);
    expect(unseal(row,key,context)).toEqual(data);expect(row.ciphertext.includes(data)).toBe(false);
    for(const wrong of [aad('signature','agreement-a',2,'party-a'),aad('signature','agreement-b',1,'party-a'),aad('signature','agreement-a',1,'party-b')])expect(()=>unseal(row,key,wrong)).toThrow();
    const altered={...row,ciphertext:Buffer.from(row.ciphertext)};altered.ciphertext[0]^=1;expect(()=>unseal(altered,key,context)).toThrow();expect(digest(data)).toHaveLength(64);
  });
});
