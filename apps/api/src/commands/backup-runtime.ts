import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';

interface ArtifactRecord {
  file: string;
  plaintextSha256: string;
  encryptedSha256: string;
  plaintextBytes: number;
  encryptedBytes: number;
  nonce: string;
  authTag: string;
}
interface BackupManifest {
  format: 'zirocraft-backup-v1' | 'zirocraft-backup-v2';
  installation: string;
  applicationVersion?: string;
  schemaVersion?: string;
  backupId: string;
  createdAt: string;
  database: { artifact: ArtifactRecord; databaseName: string; databaseOwner?: string };
  media: { artifact: ArtifactRecord; rootLabel: string };
  manifestHmac: string;
}
interface RuntimeConfig {
  backupRoot: string;
  mediaRoot: string;
  installation: string;
  encryptionKey: Buffer;
  database: URL;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(name + '_REQUIRED');
  return value;
}

function configuration(): RuntimeConfig {
  const backupRootRaw = required('BACKUP_STORAGE_ROOT');
  const mediaRootRaw = required('MEDIA_STORAGE_ROOT');
  const installation = required('BACKUP_INSTALLATION_ID');
  const databaseRaw = required('DATABASE_URL');
  const keyRaw = required('BACKUP_ENCRYPTION_KEY');
  const appRoot = resolve(process.cwd());
  if (!isAbsolute(backupRootRaw) || !isAbsolute(mediaRootRaw)) throw new Error('BACKUP_PATHS_MUST_BE_ABSOLUTE');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,79}$/.test(installation)) throw new Error('BACKUP_INSTALLATION_ID_INVALID');
  const encryptionKey = Buffer.from(keyRaw, 'base64');
  if (encryptionKey.length !== 32) throw new Error('BACKUP_ENCRYPTION_KEY_MUST_BE_32_BYTE_BASE64');
  const backupRoot = resolve(backupRootRaw);
  const mediaRoot = resolve(mediaRootRaw);
  if (backupRoot === appRoot || backupRoot.startsWith(appRoot + sep)
    || mediaRoot === appRoot || mediaRoot.startsWith(appRoot + sep)) {
    throw new Error('BACKUP_AND_MEDIA_ROOT_MUST_BE_OUTSIDE_APPLICATION_RELEASE');
  }
  if (backupRoot === mediaRoot || backupRoot.startsWith(mediaRoot + sep) || mediaRoot.startsWith(backupRoot + sep)) {
    throw new Error('BACKUP_AND_MEDIA_ROOT_MUST_BE_SEPARATE');
  }
  const database = new URL(databaseRaw);
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || !database.hostname || !database.pathname || database.pathname === '/') {
    throw new Error('DATABASE_URL_INVALID');
  }
  return { backupRoot, mediaRoot, installation, encryptionKey, database };
}

async function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn(command, args, { env, stdio: 'ignore' });
    child.once('error', () => reject(new Error('BACKUP_COMMAND_START_FAILED:' + command)));
    child.once('close', code => code === 0
      ? resolvePromise()
      : reject(new Error('BACKUP_COMMAND_FAILED:' + command + ':exit=' + String(code))));
  });
}

function databaseEnvironment(url: URL): NodeJS.ProcessEnv {
  const env = { ...process.env };
  env.PGHOST = url.hostname;
  env.PGPORT = url.port || '5432';
  env.PGUSER = decodeURIComponent(url.username);
  env.PGPASSWORD = decodeURIComponent(url.password);
  env.PGDATABASE = decodeURIComponent(url.pathname.slice(1));
  const sslmode = url.searchParams.get('sslmode');
  if (sslmode) env.PGSSLMODE = sslmode;
  return env;
}

async function sha256(path: string): Promise<{ digest: string; bytes: number }> {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    const buffer = chunk as Buffer;
    bytes += buffer.length;
    hash.update(buffer);
  }
  return { digest: hash.digest('hex'), bytes };
}

async function encryptFile(source: string, destination: string, key: Buffer): Promise<ArtifactRecord> {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  await pipeline(createReadStream(source), cipher, createWriteStream(destination, { flags: 'wx', mode: 0o600 }));
  const authTag = cipher.getAuthTag();
  const plain = await sha256(source);
  const encrypted = await sha256(destination);
  return {
    file: basename(destination), plaintextSha256: plain.digest, encryptedSha256: encrypted.digest,
    plaintextBytes: plain.bytes, encryptedBytes: encrypted.bytes, nonce: nonce.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

async function decryptFile(source: string, destination: string, key: Buffer, record: ArtifactRecord): Promise<void> {
  const encrypted = await sha256(source);
  if (encrypted.digest !== record.encryptedSha256 || encrypted.bytes !== record.encryptedBytes) {
    throw new Error('BACKUP_ENCRYPTED_ARTIFACT_CHECKSUM_MISMATCH');
  }
  const nonce = Buffer.from(record.nonce, 'base64');
  const authTag = Buffer.from(record.authTag, 'base64');
  if (nonce.length !== 12 || authTag.length !== 16) throw new Error('BACKUP_ENCRYPTION_METADATA_INVALID');
  const decipher = createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAuthTag(authTag);
  try {
    await pipeline(createReadStream(source), decipher, createWriteStream(destination, { flags: 'wx', mode: 0o600 }));
  } catch {
    throw new Error('BACKUP_AUTHENTICATION_FAILED');
  }
  const plain = await sha256(destination);
  if (plain.digest !== record.plaintextSha256 || plain.bytes !== record.plaintextBytes) {
    throw new Error('BACKUP_PLAINTEXT_CHECKSUM_MISMATCH');
  }
}

function manifestPayload(manifest: Omit<BackupManifest, 'manifestHmac'>): string {
  return JSON.stringify(manifest);
}
function signManifest(manifest: Omit<BackupManifest, 'manifestHmac'>, key: Buffer): string {
  return createHmac('sha256', key).update(manifestPayload(manifest)).digest('hex');
}
function verifyManifestSignature(manifest: BackupManifest, key: Buffer): void {
  const { manifestHmac, ...payload } = manifest;
  const expected = Buffer.from(signManifest(payload, key), 'hex');
  const actual = Buffer.from(manifestHmac, 'hex');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error('BACKUP_MANIFEST_AUTHENTICATION_FAILED');
  }
}

async function assertDirectory(path: string): Promise<string> {
  const original = await lstat(path);
  if (!original.isDirectory() || original.isSymbolicLink()) throw new Error('BACKUP_ROOT_NOT_DIRECTORY');
  return realpath(path);
}

async function assertMediaTree(path: string): Promise<void> {
  const entries = await readdir(path, { withFileTypes: true });
  for (const entry of entries) {
    const child = join(path, entry.name);
    const info = await lstat(child);
    if (info.isSymbolicLink()) throw new Error('BACKUP_MEDIA_SYMLINK_NOT_ALLOWED');
    if (entry.name.startsWith('.upload-') || entry.name.startsWith('.derived-')) {
      const expectedTemporaryName = /^\.(?:upload|derived)-[a-f0-9]{32}\.tmp$/.test(entry.name);
      if (!info.isFile() || !expectedTemporaryName) {
        throw new Error('BACKUP_MEDIA_TEMP_ENTRY_INVALID');
      }
      continue;
    }
    if (info.isDirectory()) await assertMediaTree(child);
    else if (!info.isFile()) throw new Error('BACKUP_MEDIA_SPECIAL_FILE_NOT_ALLOWED');
  }
}

async function capture(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  return new Promise<string>((resolvePromise, reject) => {
    const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'ignore'] });
    let output = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { output += chunk; if (output.length > 32_768) child.kill('SIGKILL'); });
    child.once('error', () => reject(new Error('BACKUP_COMMAND_START_FAILED:' + command)));
    child.once('close', code => code === 0 ? resolvePromise(output) : reject(new Error('BACKUP_COMMAND_FAILED:' + command + ':exit=' + String(code))));
  });
}

async function extractArchiveEntry(archive: string, entry: string, destination: string): Promise<void> {
  const child = spawn('tar', ['-xOzf', archive, entry], { env: process.env, stdio: ['ignore', 'pipe', 'ignore'] });
  const closed = new Promise<number>((resolvePromise, reject) => { child.once('error', () => reject(new Error('BACKUP_COMMAND_START_FAILED:tar'))); child.once('close', code => resolvePromise(code ?? 1)); });
  try {
    await pipeline(child.stdout, createWriteStream(destination, { flags: 'wx', mode: 0o600 }));
    const code = await closed;
    if (code !== 0) throw new Error('BACKUP_COMMAND_FAILED:tar:exit=' + String(code));
  } catch { child.kill('SIGKILL'); await rm(destination, { force: true }); throw new Error('BACKUP_ARCHIVE_EXTRACTION_FAILED'); }
}

async function extractPortableBundle(archive: string, destination: string): Promise<void> {
  const expected = ['database.dump.enc', 'manifest.json', 'media.tar.gz.enc'];
  const listing = (await capture('tar', ['-tzf', archive], process.env)).trim().split('\n').filter(Boolean);
  const verbose = (await capture('tar', ['-tvzf', archive], process.env)).trim().split('\n').filter(Boolean);
  if (listing.length !== expected.length || verbose.length !== expected.length || listing.some(name => !expected.includes(name)) || new Set(listing).size !== expected.length || verbose.some(line => line[0] !== '-' || !expected.includes(line.trim().split(/\s+/).at(-1) ?? ''))) throw new Error('BACKUP_PORTABLE_BUNDLE_INVALID');
  await mkdir(destination, { recursive: false, mode: 0o700 }); await chmod(destination, 0o700);
  for (const entry of expected) await extractArchiveEntry(archive, entry, join(destination, entry));
}

async function getApplicationVersion(): Promise<string> {
  const configured = process.env.BACKUP_APPLICATION_VERSION?.trim();
  if (configured && /^[0-9A-Za-z.+_-]{1,80}$/.test(configured)) return configured;
  const packagePath = resolve(dirname(fileURLToPath(import.meta.url)), '../../package.json');
  const packageJson = JSON.parse(await readFile(packagePath, 'utf8')) as { version?: unknown };
  if (typeof packageJson.version !== 'string' || !/^[0-9A-Za-z.+_-]{1,80}$/.test(packageJson.version)) throw new Error('BACKUP_APPLICATION_VERSION_INVALID');
  return packageJson.version;
}

async function getLatestSchemaVersion(): Promise<string> {
  const configured = process.env.BACKUP_SCHEMA_VERSION?.trim();
  if (configured) { if (!/^[0-9]{14}_[a-z0-9_]{1,100}$/.test(configured)) throw new Error('BACKUP_SCHEMA_VERSION_INVALID'); return configured; }
  const directory = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..', 'packages/database/prisma/migrations');
  let entries: string[];
  try { entries = await readdir(directory); } catch { throw new Error('BACKUP_SCHEMA_VERSION_REQUIRED'); }
  const latest = entries.filter(name => /^[0-9]{14}_[a-z0-9_]{1,100}$/.test(name)).sort().at(-1);
  if (!latest) throw new Error('BACKUP_SCHEMA_VERSION_REQUIRED');
  return latest;
}

async function getDatabaseOwner(database: URL): Promise<string> {
  const query = 'SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = current_database()';
  const value = (await capture('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query], databaseEnvironment(database))).trim();
  if (!value || !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(value)) throw new Error('BACKUP_DATABASE_OWNER_UNAVAILABLE');
  return value;
}

async function getAppliedSchemaVersion(database: URL): Promise<string> {
  const query = 'SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY started_at DESC LIMIT 1';
  const value = (await capture('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query], databaseEnvironment(database))).trim();
  if (!value || !/^[0-9]{14}_[a-z0-9_]{1,100}$/.test(value)) throw new Error('BACKUP_SCHEMA_VERSION_UNAVAILABLE');
  return value;
}

async function createBackup(): Promise<void> {
  if (process.env.BACKUP_MAINTENANCE_CONFIRMED !== 'true') {
    throw new Error('BACKUP_REQUIRES_CONFIRMED_MAINTENANCE_WINDOW');
  }
  const config = configuration();
  await mkdir(config.backupRoot, { recursive: true, mode: 0o700 });
  await chmod(config.backupRoot, 0o700);
  const backupRoot = await assertDirectory(config.backupRoot);
  const mediaRoot = await assertDirectory(config.mediaRoot);
  if (backupRoot === mediaRoot || backupRoot.startsWith(mediaRoot + sep) || mediaRoot.startsWith(backupRoot + sep)) {
    throw new Error('BACKUP_AND_MEDIA_ROOT_MUST_BE_SEPARATE');
  }
  await assertMediaTree(mediaRoot);

  const backupId = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomBytes(16).toString('hex');
  const installationDirectory = join(backupRoot, config.installation);
  await mkdir(installationDirectory, { recursive: true, mode: 0o700 });
  await chmod(installationDirectory, 0o700);
  const setDirectory = join(installationDirectory, backupId);
  const workDirectory = await mkdtemp(join(installationDirectory, '.backup-work-'));
  await chmod(workDirectory, 0o700);
  try {
    const databaseDump = join(workDirectory, 'database.dump');
    const mediaArchive = join(workDirectory, 'media.tar.gz');
    const dbEnv = databaseEnvironment(config.database);
    await run('pg_dump', ['--format=custom', '--no-owner', '--file', databaseDump], dbEnv);
    await run('tar', ['--exclude=.upload-*.tmp', '--exclude=.derived-*.tmp', '-czf', mediaArchive, '-C', mediaRoot, '.'], process.env);
    const databaseArtifact = await encryptFile(databaseDump, join(workDirectory, 'database.dump.enc'), config.encryptionKey);
    const mediaArtifact = await encryptFile(mediaArchive, join(workDirectory, 'media.tar.gz.enc'), config.encryptionKey);
    await rm(databaseDump);
    await rm(mediaArchive);
    const applicationVersion = await getApplicationVersion();
    const schemaVersion = await getLatestSchemaVersion();
    if (await getAppliedSchemaVersion(config.database) !== schemaVersion) throw new Error('BACKUP_SCHEMA_VERSION_MISMATCH');
    const databaseOwner = await getDatabaseOwner(config.database);
    const unsigned: Omit<BackupManifest, 'manifestHmac'> = {
      format: 'zirocraft-backup-v2', installation: config.installation, backupId,
      applicationVersion, schemaVersion,
      createdAt: new Date().toISOString(),
      database: { artifact: databaseArtifact, databaseName: decodeURIComponent(config.database.pathname.slice(1)), databaseOwner },
      media: { artifact: mediaArtifact, rootLabel: 'MEDIA_STORAGE_ROOT' },
    };
    const manifest: BackupManifest = { ...unsigned, manifestHmac: signManifest(unsigned, config.encryptionKey) };
    await writeFile(join(workDirectory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    const entries = await readdir(workDirectory);
    if (entries.length !== 3 || !entries.includes('manifest.json')
      || !entries.includes('database.dump.enc') || !entries.includes('media.tar.gz.enc')) {
      throw new Error('BACKUP_RECOVERY_SET_INCOMPLETE');
    }
    await rename(workDirectory, setDirectory);
    const bundlePath = join(installationDirectory, backupId + '.zcbak');
    await run('tar', ['-czf', bundlePath, '-C', setDirectory, 'manifest.json', 'database.dump.enc', 'media.tar.gz.enc'], process.env);
    await chmod(bundlePath, 0o600);
    const bundle = await sha256(bundlePath);
    process.stdout.write(JSON.stringify({ backupId, status: 'CREATED', directory: setDirectory, bundlePath, bundleBytes: bundle.bytes, bundleSha256: bundle.digest }) + '\n');
  } finally {
    await rm(workDirectory, { recursive: true, force: true });
  }
}

async function verifyBackupDirectory(directoryArgument: string, config: RuntimeConfig): Promise<void> {
  const directory = await assertDirectory(directoryArgument);
  const entries = await readdir(directory);
  const expectedEntries = ['database.dump.enc', 'manifest.json', 'media.tar.gz.enc'];
  if (entries.length !== expectedEntries.length || expectedEntries.some(name => !entries.includes(name))) {
    throw new Error('BACKUP_RECOVERY_SET_INVALID');
  }
  for (const name of expectedEntries) {
    const info = await lstat(join(directory, name));
    if (info.isSymbolicLink() || !info.isFile()) throw new Error('BACKUP_RECOVERY_SET_INVALID');
  }
  const manifestPath = join(directory, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as BackupManifest;
  if (!['zirocraft-backup-v1', 'zirocraft-backup-v2'].includes(manifest.format) || manifest.installation !== config.installation
    || !/^[0-9T:.-]+Z-[a-f0-9]{32}$/.test(manifest.backupId)
    || manifest.database.artifact.file !== 'database.dump.enc'
    || manifest.media.artifact.file !== 'media.tar.gz.enc') {
    throw new Error('BACKUP_MANIFEST_INVALID');
  }
  verifyManifestSignature(manifest, config.encryptionKey);
  if (manifest.format === 'zirocraft-backup-v2' && (typeof manifest.applicationVersion !== 'string' || !/^[0-9A-Za-z.+_-]{1,80}$/.test(manifest.applicationVersion) || typeof manifest.schemaVersion !== 'string' || !/^[0-9]{14}_[a-z0-9_]{1,100}$/.test(manifest.schemaVersion) || typeof manifest.database.databaseOwner !== 'string' || !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(manifest.database.databaseOwner))) throw new Error('BACKUP_MANIFEST_VERSION_METADATA_INVALID');
  const workDirectory = await mkdtemp(join(directory, '.verify-'));
  await chmod(workDirectory, 0o700);
  try {
    const databaseDump = join(workDirectory, 'database.dump');
    const mediaArchive = join(workDirectory, 'media.tar.gz');
    await decryptFile(join(directory, manifest.database.artifact.file), databaseDump, config.encryptionKey, manifest.database.artifact);
    await decryptFile(join(directory, manifest.media.artifact.file), mediaArchive, config.encryptionKey, manifest.media.artifact);
    await run('pg_restore', ['--list', databaseDump], process.env);
    await run('tar', ['-tzf', mediaArchive], process.env);
    const restoreCompatible = manifest.format === 'zirocraft-backup-v2' && manifest.applicationVersion === await getApplicationVersion() && manifest.schemaVersion === await getLatestSchemaVersion();
    process.stdout.write(JSON.stringify({ backupId: manifest.backupId, status: 'ARTIFACT_VERIFIED', installation: manifest.installation, format: manifest.format, applicationVersion: manifest.applicationVersion ?? null, schemaVersion: manifest.schemaVersion ?? null, restoreCompatible }) + '\n');
  } finally {
    await rm(workDirectory, { recursive: true, force: true });
  }
}

async function verifyBackup(argument: string): Promise<void> {
  const config = configuration();
  if (!isAbsolute(argument)) throw new Error('BACKUP_SET_PATH_MUST_BE_ABSOLUTE');
  const info = await lstat(argument);
  if (info.isSymbolicLink()) throw new Error('BACKUP_RECOVERY_SET_INVALID');
  if (info.isDirectory()) return verifyBackupDirectory(argument, config);
  if (!info.isFile()) throw new Error('BACKUP_RECOVERY_SET_INVALID');
  await mkdir(config.backupRoot, { recursive: true, mode: 0o700 });
  const workDirectory = await mkdtemp(join(config.backupRoot, '.verify-bundle-')); await chmod(workDirectory, 0o700);
  const extracted = join(workDirectory, 'recovery-set');
  try { await extractPortableBundle(argument, extracted); await verifyBackupDirectory(extracted, config); }
  finally { await rm(workDirectory, { recursive: true, force: true }); }
}

async function main(): Promise<void> {
  const [command, argument, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error('BACKUP_COMMAND_ARGUMENTS_INVALID');
  if (command === 'create' && !argument) return createBackup();
  if (command === 'verify' && argument) return verifyBackup(argument);
  throw new Error('USAGE: backup-runtime create | backup-runtime verify <absolute-backup-set-directory-or-.zcbak-file>');
}

void main().catch(error => {
  const message = error instanceof Error && /^[A-Z0-9_:-]{1,160}$/.test(error.message)
    ? error.message : 'BACKUP_RUNTIME_FAILED';
  process.stderr.write(message + '\n');
  process.exitCode = 1;
});
