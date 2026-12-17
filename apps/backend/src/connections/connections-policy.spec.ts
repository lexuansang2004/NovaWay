import { contactName, contactQuery, isAccountHandle, normalizeContactName } from './connections-policy';

describe('public account connection policy',()=>{
  const handle='nwu_'+'ab'.repeat(18);
  it('accepts only exact namespace and size, never a JWT or a vehicle token',()=>{
    expect(isAccountHandle(handle)).toBe(true);
    for(const bad of ['nwu_'+ 'a'.repeat(35),'NWU_'+ 'a'.repeat(36),'NWV-'+ 'a'.repeat(36),handle+'/extra',''])expect(isAccountHandle(bad)).toBe(false);
  });
  it('normalizes an exact registered email without substring matching',()=>{
    expect(contactQuery(' OWNER-A@EXAMPLE.COM ')).toEqual({kind:'email',value:'owner-a@example.com'});
    expect(contactQuery(handle)).toEqual({kind:'handle',value:handle});
    for(const bad of ['owner','0000000001','https://example.com','a@b', 'x'.repeat(256)+'@example.com'])expect(()=>contactQuery(bad)).toThrow();
  });
  it('uses a public name or pseudonym rather than reading a private legal profile',()=>{
    expect(contactName(handle,null)).toBe('Thành viên NovaWay · ababab');
    expect(contactName(handle,'Tên công khai')).toBe('Tên công khai');
    expect(normalizeContactName('  Tên công khai  ')).toBe('Tên công khai');
    for(const bad of ['x'.repeat(81),'Tên\nkhác','Tên\0khác'])expect(()=>normalizeContactName(bad)).toThrow();
  });
});
