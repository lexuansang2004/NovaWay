'use strict';
// Windows CurrentUser DPAPI. No cleartext file, command argument or console output.
const fs=require('node:fs'),cp=require('node:child_process');
function transform(bytes,mode){
 if(process.platform!=='win32')throw Error('This private runtime requires Windows CurrentUser DPAPI.');
 const script='Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $r=[Security.Cryptography.ProtectedData]::'+mode+'($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($r)); [Array]::Clear($b,0,$b.Length); [Array]::Clear($r,0,$r.Length)';
 const result=cp.spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{input:bytes.toString('base64'),windowsHide:true,timeout:15000,maxBuffer:1048576});
 if(result.status!==0){result.stdout?.fill(0);result.stderr?.fill(0);throw Error('Protected-secret operation failed.');}
 const data=Buffer.from(result.stdout.toString('utf8').trim(),'base64');result.stdout.fill(0);result.stderr?.fill(0);return data;
}
exports.create=(file,value)=>{const plain=Buffer.from(JSON.stringify(value));try{fs.writeFileSync(file,transform(plain,'Protect'),{flag:'wx'});}finally{plain.fill(0);}};
exports.read=file=>{const plain=transform(fs.readFileSync(file),'Unprotect');try{return JSON.parse(plain.toString('utf8'));}finally{plain.fill(0);}};
