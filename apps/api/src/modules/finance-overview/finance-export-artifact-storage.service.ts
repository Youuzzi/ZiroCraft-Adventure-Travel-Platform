import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { link, lstat, mkdir, open, readFile, unlink } from 'node:fs/promises';
import { isAbsolute, resolve, sep } from 'node:path';
const VERSIONS=['v1','v2'] as const; type KeyVersion=(typeof VERSIONS)[number];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT=/^[a-z][a-z0-9-]{1,63}$/; const MAX_BYTES=20*1024*1024;
interface Envelope {format:'NUN_FINANCE_EXPORT';version:1;keyVersion:KeyVersion;nonce:string;tag:string;ciphertext:string}
function fail(code:string):never { throw new ServiceUnavailableException({code}); }
function overlaps(a:string,b:string):boolean { return a===b||a.startsWith(b+sep)||b.startsWith(a+sep); }
@Injectable()
export class FinanceExportArtifactStorage {
 private config():{root:string;version:KeyVersion} {
  const raw=process.env.FINANCE_EXPORT_STORAGE_ROOT?.trim(), backup=process.env.BACKUP_STORAGE_ROOT?.trim(), media=process.env.MEDIA_STORAGE_ROOT?.trim();
  if(!raw||!backup||!media||![raw,backup,media].every(isAbsolute)) fail('FINANCE_EXPORT_STORAGE_NOT_CONFIGURED');
  const root=resolve(raw), app=resolve(process.cwd());
  if(overlaps(root,app)||overlaps(root,resolve(backup))||overlaps(root,resolve(media))) fail('FINANCE_EXPORT_STORAGE_ROOT_NOT_ISOLATED');
  const v=process.env.FINANCE_EXPORT_ENCRYPTION_ACTIVE_KEY_VERSION??'v1';
  if(!VERSIONS.includes(v as KeyVersion)) fail('FINANCE_EXPORT_ENCRYPTION_KEY_VERSION_INVALID');
  return {root,version:v as KeyVersion};
 }
 async store(input:{installationId:string;jobId:string;reportKey:string;plaintext:Buffer}):Promise<{storageKey:string;checksumSha256:string}> {
  const c=this.config(); this.identity(input);
  if(!Buffer.isBuffer(input.plaintext)||input.plaintext.length<1||input.plaintext.length>MAX_BYTES) fail('FINANCE_EXPORT_ARTIFACT_SIZE_INVALID');
  await this.root(c.root);
  const nonce=randomBytes(12), cipher=createCipheriv('aes-256-gcm',this.key(c.version),nonce); cipher.setAAD(this.aad(input));
  const ciphertext=Buffer.concat([cipher.update(input.plaintext),cipher.final()]);
  const envelope:Envelope={format:'NUN_FINANCE_EXPORT',version:1,keyVersion:c.version,nonce:nonce.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),ciphertext:ciphertext.toString('base64url')};
  const bytes=Buffer.from(JSON.stringify(envelope)), storageKey=randomBytes(24).toString('hex')+'.enc';
  const dest=this.path(c.root,storageKey), temp=this.path(c.root,'.'+randomBytes(24).toString('hex')+'.tmp');
  try { const h=await open(temp,'wx',0o600); try { await h.writeFile(bytes); await h.sync(); } finally { await h.close(); } await link(temp,dest); }
  catch { fail('FINANCE_EXPORT_ARTIFACT_WRITE_FAILED'); } finally { await unlink(temp).catch(()=>undefined); }
  return {storageKey,checksumSha256:createHash('sha256').update(bytes).digest('hex')};
 }
 async read(input:{installationId:string;jobId:string;reportKey:string;storageKey:string;checksumSha256:string}):Promise<Buffer> {
  const c=this.config(); this.identity(input); this.keyCheck(input.storageKey);
  if(!/^[a-f0-9]{64}$/.test(input.checksumSha256)) fail('FINANCE_EXPORT_ARTIFACT_CHECKSUM_INVALID');
  await this.root(c.root); const path=this.path(c.root,input.storageKey);
  let info; try { info=await lstat(path); } catch { fail('FINANCE_EXPORT_ARTIFACT_NOT_FOUND'); }
  if(info!.isSymbolicLink()||!info!.isFile()||info!.size>MAX_BYTES+4096) fail('FINANCE_EXPORT_ARTIFACT_INVALID');
  let bytes:Buffer; try { bytes=await readFile(path); } catch { fail('FINANCE_EXPORT_ARTIFACT_READ_FAILED'); }
  const actual=createHash('sha256').update(bytes!).digest(), expected=Buffer.from(input.checksumSha256,'hex');
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected)) fail('FINANCE_EXPORT_ARTIFACT_CHECKSUM_MISMATCH');
  let e:Envelope; try { e=JSON.parse(bytes!.toString('utf8')) as Envelope; } catch { return fail('FINANCE_EXPORT_ARTIFACT_ENVELOPE_INVALID'); }
  if(e.format!=='NUN_FINANCE_EXPORT'||e.version!==1||!VERSIONS.includes(e.keyVersion)||typeof e.nonce!=='string'||typeof e.tag!=='string'||typeof e.ciphertext!=='string') fail('FINANCE_EXPORT_ARTIFACT_ENVELOPE_INVALID');
  const nonce=Buffer.from(e.nonce,'base64url'),tag=Buffer.from(e.tag,'base64url'),ciphertext=Buffer.from(e.ciphertext,'base64url');
  if(nonce.length!==12||tag.length!==16||ciphertext.length<1||ciphertext.length>MAX_BYTES) fail('FINANCE_EXPORT_ARTIFACT_ENVELOPE_INVALID');
  try { const d=createDecipheriv('aes-256-gcm',this.key(e.keyVersion),nonce); d.setAAD(this.aad(input)); d.setAuthTag(tag); return Buffer.concat([d.update(ciphertext),d.final()]); }
  catch { fail('FINANCE_EXPORT_ARTIFACT_AUTHENTICATION_FAILED'); }
 }
 async delete(key:string):Promise<void> {
  const c=this.config(); this.keyCheck(key); await this.root(c.root); const path=this.path(c.root,key);
  try { const info=await lstat(path); if(info.isSymbolicLink()||!info.isFile()) fail('FINANCE_EXPORT_ARTIFACT_INVALID'); await unlink(path); }
  catch(error) { if(error instanceof ServiceUnavailableException) throw error; if((error as NodeJS.ErrnoException)?.code==='ENOENT') return; fail('FINANCE_EXPORT_ARTIFACT_DELETE_FAILED'); }
 }
 private async root(path:string):Promise<void> {
  try { await mkdir(path,{recursive:true,mode:0o700}); const info=await lstat(path); if(info.isSymbolicLink()||!info.isDirectory()) fail('FINANCE_EXPORT_STORAGE_ROOT_INVALID'); const h=await open(path,'r'); try { await h.chmod(0o700); } finally { await h.close(); } }
  catch(error) { if(error instanceof ServiceUnavailableException) throw error; fail('FINANCE_EXPORT_STORAGE_ROOT_INVALID'); }
 }
 private path(root:string,key:string):string { const p=resolve(root,key); if(!p.startsWith(root+sep)) fail('FINANCE_EXPORT_ARTIFACT_KEY_INVALID'); return p; }
 private keyCheck(key:string):void { if(typeof key!=='string'||!/^[a-f0-9]{48}\.enc$/.test(key)) fail('FINANCE_EXPORT_ARTIFACT_KEY_INVALID'); }
 private identity(i:{installationId:string;jobId:string;reportKey:string}):void { if(typeof i.installationId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(i.installationId)||!UUID.test(i.jobId)||!REPORT.test(i.reportKey)) fail('FINANCE_EXPORT_ARTIFACT_IDENTITY_INVALID'); }
 private aad(i:{installationId:string;jobId:string;reportKey:string}):Buffer { return Buffer.from(['nun-finance-export','v1',i.installationId,i.jobId,i.reportKey].join(':')); }
 private key(v:KeyVersion):Buffer { const name=`FINANCE_EXPORT_ENCRYPTION_KEY_${v.toUpperCase()}`, encoded=process.env[name]; if(!encoded) fail('FINANCE_EXPORT_ENCRYPTION_KEY_REQUIRED'); const k=Buffer.from(encoded,'base64'); if(k.length!==32) fail('FINANCE_EXPORT_ENCRYPTION_KEY_INVALID'); return k; }
}