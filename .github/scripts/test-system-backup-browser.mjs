import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const API_PORT = 4180;
const WEB_PORT = 3000;
const API_ORIGIN = `http://localhost:${API_PORT}`;
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;
const RESTORE_ID = '55555555-5555-4555-8555-555555555555';
const BACKUP_ID = 'NUN-E2E-20261223';
const RECOVERY_COOKIE = '__Host-nun-restore=e2e-recovery';

let uploadCount = 0;
let recoveryStatusCalls = 0;
let backupCreateCalls = 0;
let downloadCalls = 0;
let signOffCalls = 0;
let restoreJob = null;
const now = '2026-12-23T10:00:00.000Z';
const backupJobs = [{
  id: '44444444-4444-4444-8444-444444444444',
  kind: 'BACKUP', status: 'SUCCEEDED', createdAt: now, updatedAt: now,
  backupId: BACKUP_ID, bundleBytes: 1024, bundleSha256: 'a'.repeat(64), failureCode: null,
}];

function sendJson(response, status, value, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  response.end(JSON.stringify(value));
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

const apiServer = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin === WEB_ORIGIN) {
    response.setHeader('Access-Control-Allow-Origin', WEB_ORIGIN);
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token, Idempotency-Key');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    response.setHeader('Vary', 'Origin');
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url ?? '/', API_ORIGIN);
  const path = url.pathname.replace(/^\/api\/v1/, '');
  if (request.method === 'GET' && path === '/auth/me') {
    sendJson(response, 200, {
      user: { id: '11111111-1111-4111-8111-111111111111', email: 'owner@nunadventure.test', displayName: 'NUN Owner' },
      permissions: ['system.backup.read', 'system.backup.create', 'system.backup.download', 'system.backup.restore'],
      mfaEnabled: true, csrfToken: 'e2e-csrf-token',
    });
    return;
  }
  if (request.method === 'POST' && path === '/auth/mfa/step-up') {
    await readBody(request);
    sendJson(response, 200, { status: 'ok', csrfToken: 'e2e-csrf-token' });
    return;
  }
  if (request.method === 'GET' && path === '/admin/system-backups') {
    // Simulate the asynchronous worker completing the queued backup before the UI enables download.
    const queued = backupJobs.find(job => job.status === 'QUEUED');
    if (queued) {
      Object.assign(queued, {
        status: 'SUCCEEDED', updatedAt: new Date().toISOString(), backupId: BACKUP_ID,
        bundleBytes: 1024, bundleSha256: 'a'.repeat(64), failureCode: null,
      });
    }
    sendJson(response, 200, { items: backupJobs, meta: { limit: 50, offset: 0, total: backupJobs.length } });
    return;
  }
  if (request.method === 'GET' && path === '/admin/system-backup-restores') {
    const items = restoreJob ? [restoreJob] : [];
    sendJson(response, 200, { items, meta: { limit: 50, offset: 0, total: items.length } });
    return;
  }
  if (request.method === 'POST' && path === '/admin/system-backups') {
    await readBody(request);
    backupCreateCalls += 1;
    const job = {
      id: '66666666-6666-4666-8666-666666666666', kind: 'BACKUP', status: 'QUEUED',
      createdAt: now, updatedAt: now, backupId: null, bundleBytes: null, bundleSha256: null, failureCode: null,
    };
    backupJobs.unshift(job);
    sendJson(response, 202, { data: job });
    return;
  }
  const downloadMatch = path.match(/^\/admin\/system-backups\/([0-9a-f-]+)\/download$/);
  if (request.method === 'POST' && downloadMatch) {
    await readBody(request);
    downloadCalls += 1;
    response.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="nun-adventure-${BACKUP_ID}.zcbak"`,
      'Cache-Control': 'private, no-store',
    });
    response.end(Buffer.from('synthetic-encrypted-recovery-bundle'));
    return;
  }
  if (request.method === 'POST' && path === '/admin/system-backup-restores/uploads') {
    const body = await readBody(request);
    if (!request.headers['content-type']?.includes('multipart/form-data') || !body.includes(Buffer.from('synthetic-zcbak-fixture'))) {
      sendJson(response, 400, { error: { code: 'E2E_MULTIPART_UPLOAD_INVALID' } });
      return;
    }
    uploadCount += 1;
    restoreJob = {
      id: RESTORE_ID, kind: 'RESTORE', status: 'VERIFIED', createdAt: now, updatedAt: now,
      backupId: BACKUP_ID, bundleBytes: body.length, applicationVersion: '0.1.0', schemaVersion: '20261223',
      restoreCompatible: true, restoreAvailable: uploadCount === 1,
      restoreUnavailableReason: uploadCount === 1 ? null : 'SYSTEM_BACKUP_RESTORE_UNAVAILABLE',
      failureCode: null, quarantinedOutboxCount: null,
    };
    sendJson(response, 202, { data: restoreJob });
    return;
  }
  const confirmMatch = path.match(/^\/admin\/system-backup-restores\/([0-9a-f-]+)\/confirm$/);
  if (request.method === 'POST' && confirmMatch) {
    await readBody(request);
    if (!restoreJob?.restoreAvailable || confirmMatch[1] !== RESTORE_ID) {
      sendJson(response, 409, { error: { code: 'SYSTEM_BACKUP_RESTORE_NOT_AVAILABLE' } });
      return;
    }
    restoreJob = { ...restoreJob, status: 'QUEUED', updatedAt: new Date().toISOString() };
    sendJson(response, 202, { data: restoreJob }, {
      'Set-Cookie': `${RECOVERY_COOKIE}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=14400`,
    });
    return;
  }
  const statusMatch = path.match(/^\/admin\/system-backup-restores\/([0-9a-f-]+)\/recovery-status$/);
  if (request.method === 'GET' && statusMatch) {
    recoveryStatusCalls += 1;
    if (request.headers.cookie?.includes(RECOVERY_COOKIE) !== true) {
      sendJson(response, 403, { error: { code: 'SYSTEM_BACKUP_RECOVERY_CAPABILITY_INVALID' } });
      return;
    }
    restoreJob = { ...restoreJob, status: 'AWAITING_OWNER_SIGNOFF', updatedAt: new Date().toISOString(), quarantinedOutboxCount: 2 };
    sendJson(response, 200, { data: restoreJob, maintenancePhase: 'AWAITING_OWNER_SIGNOFF' });
    return;
  }
  const signOffMatch = path.match(/^\/admin\/system-backup-restores\/([0-9a-f-]+)\/sign-off$/);
  if (request.method === 'POST' && signOffMatch) {
    const body = JSON.parse((await readBody(request)).toString('utf8'));
    if (request.headers.cookie?.includes(RECOVERY_COOKIE) !== true
      || Object.keys(body).length !== 8 || Object.values(body).some(value => value !== true)) {
      sendJson(response, 400, { error: { code: 'E2E_SIGNOFF_REQUIREMENTS_NOT_MET' } });
      return;
    }
    signOffCalls += 1;
    restoreJob = { ...restoreJob, status: 'RELEASED', updatedAt: new Date().toISOString() };
    sendJson(response, 200, { data: restoreJob }, {
      'Set-Cookie': '__Host-nun-restore=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
    });
    return;
  }
  sendJson(response, 404, { error: { code: 'E2E_ROUTE_NOT_FOUND', path, method: request.method } });
});

function playwrightCliPath() {
  if (process.env.PLAYWRIGHT_CLI_PATH && existsSync(process.env.PLAYWRIGHT_CLI_PATH)) {
    return realpathSync(process.env.PLAYWRIGHT_CLI_PATH);
  }
  for (const directory of (process.env.PATH ?? '').split(':')) {
    const candidate = join(directory, 'playwright');
    if (existsSync(candidate)) return realpathSync(candidate);
  }
  throw new Error('PLAYWRIGHT_CLI_NOT_FOUND');
}

const cliPath = playwrightCliPath();
const { chromium } = await import(pathToFileURL(join(dirname(cliPath), 'index.mjs')).href);

let webProcess;
let browser;
let serverStarted = false;
try {
  await new Promise((resolveListen, reject) => {
    apiServer.once('error', reject);
    apiServer.listen(API_PORT, '127.0.0.1', resolveListen);
  });
  serverStarted = true;

  // Start Next.js from the same project root where Rush writes .next.
  const webRoot = resolve(process.cwd(), 'apps/web');
  const nextCliPath = resolve(webRoot, 'node_modules/next/dist/bin/next');
  webProcess = spawn(process.execPath, [
    nextCliPath, 'start', '-H', '127.0.0.1', '-p', String(WEB_PORT),
  ], {
    cwd: webRoot,
    env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  webProcess.stdout.on('data', chunk => process.stdout.write(chunk));
  webProcess.stderr.on('data', chunk => process.stderr.write(chunk));
  webProcess.once('exit', code => {
    if (code !== null && code !== 0) process.exitCode = code;
  });

  let ready = false;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (webProcess.exitCode !== null) throw new Error('NEXT_SERVER_EXITED_BEFORE_READY');
    try {
      const response = await fetch(WEB_ORIGIN + '/dashboard/system-backup');
      if (response.status < 500) { ready = true; break; }
    } catch { /* Wait for Next.js to listen. */ }
    await new Promise(resolveWait => setTimeout(resolveWait, 1000));
  }
  if (!ready) throw new Error('NEXT_SERVER_START_TIMEOUT');

  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', error => { throw error; });
  await page.goto(WEB_ORIGIN + '/dashboard/system-backup');
  await page.getByRole('heading', { name: 'Backup & Pemulihan' }).waitFor({ timeout: 30_000 });

  const createForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Buat backup baru' }) });
  await createForm.getByLabel(/Alasan backup/).fill('Browser E2E backup acceptance.');
  await createForm.getByLabel('Kode MFA').fill('123456');
  await createForm.getByRole('button', { name: 'Buat backup' }).click();
  await page.getByRole('status').filter({ hasText: 'Permintaan backup diterima' }).waitFor();
  if (backupCreateCalls !== 1) throw new Error('BACKUP_CREATE_REQUEST_NOT_SENT');

  const readyDownload = page.getByRole('button', { name: 'Unduh file' }).first();
  await readyDownload.waitFor({ state: 'visible', timeout: 15_000 });
  await readyDownload.waitFor({ state: 'attached', timeout: 15_000 });
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Unduh file');
    return button instanceof HTMLButtonElement && !button.disabled;
  }, undefined, { timeout: 20_000 });
  await readyDownload.click();
  const downloadForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Konfirmasi unduh backup' }) });
  await downloadForm.getByLabel(/Alasan unduh/).fill('Browser E2E protected download.');
  await downloadForm.getByLabel('Kode MFA').fill('123456');
  const downloadPromise = page.waitForEvent('download');
  await downloadForm.getByRole('button', { name: 'Konfirmasi unduh' }).click();
  const download = await downloadPromise;
  if (download.suggestedFilename() !== `nun-adventure-${BACKUP_ID}.zcbak` || downloadCalls !== 1) {
    throw new Error('BACKUP_DOWNLOAD_FLOW_INVALID');
  }

  const uploadForm = page.locator('form').filter({ has: page.locator('input[type="file"]') });
  await uploadForm.locator('input[type="file"]').setInputFiles({
    name: 'nun-backup-e2e.zcbak', mimeType: 'application/octet-stream',
    buffer: Buffer.from('synthetic-zcbak-fixture'),
  });
  await uploadForm.getByLabel(/Alasan upload/).fill('Browser E2E restore upload.');
  await uploadForm.getByLabel('Kode MFA').fill('123456');
  await uploadForm.getByRole('button', { name: 'Upload dan verifikasi file' }).click();
  await page.getByRole('status').filter({ hasText: 'File berhasil diverifikasi dan lolos preflight' }).waitFor();

  await page.getByRole('button', { name: 'Tinjau dan konfirmasi restore' }).click();
  const confirmForm = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Konfirmasi pemulihan sistem' }) });
  await confirmForm.getByLabel(/Alasan restore/).fill('Browser E2E controlled restore confirmation.');
  await confirmForm.getByLabel(new RegExp('Ketik tepat: RESTORE ' + BACKUP_ID)).fill('RESTORE ' + BACKUP_ID);
  await confirmForm.getByLabel('Kode MFA').fill('123456');
  await confirmForm.getByRole('button', { name: 'Mulai pemulihan' }).click();

  await page.getByRole('heading', { name: 'Pemeriksaan sebelum membuka sistem' }).waitFor({ timeout: 15_000 });
  const recoveryCookies = await context.cookies(API_ORIGIN);
  const recoveryCookie = recoveryCookies.find(cookie => cookie.name === '__Host-nun-restore');
  if (!recoveryCookie?.httpOnly || !recoveryCookie.secure
    || String(recoveryCookie.sameSite).toLowerCase() !== 'strict') {
    throw new Error('RECOVERY_COOKIE_SECURITY_ATTRIBUTES_INVALID: ' + JSON.stringify(recoveryCookie ?? null));
  }
  const checks = page.locator('input[type="checkbox"]');
  if (await checks.count() !== 8) throw new Error('RESTORE_SIGNOFF_CHECKLIST_COUNT_INVALID');
  for (let index = 0; index < 8; index += 1) await checks.nth(index).check();
  await page.getByRole('button', { name: 'Setujui pemeriksaan dan buka sistem' }).click();
  await page.getByRole('status').filter({ hasText: 'Pemulihan disetujui dan sistem dibuka kembali' }).waitFor();
  if (signOffCalls !== 1 || recoveryStatusCalls < 1) throw new Error('RESTORE_SIGNOFF_FLOW_INVALID');
  if (await page.evaluate(() => window.localStorage.getItem('nun-restore-job-id')) !== null) {
    throw new Error('RESTORE_JOB_ID_NOT_CLEARED_AFTER_SIGNOFF');
  }

  const recoveryPollsBeforeReload = recoveryStatusCalls;
  await page.reload();
  await page.getByRole('heading', { name: 'Backup & Pemulihan' }).waitFor();
  await new Promise(resolveWait => setTimeout(resolveWait, 1000));
  if (recoveryStatusCalls !== recoveryPollsBeforeReload) {
    throw new Error('COMPLETED_RESTORE_POLLED_AFTER_RELOAD');
  }

  await uploadForm.locator('input[type="file"]').setInputFiles({
    name: 'restore-unavailable-e2e.zcbak', mimeType: 'application/octet-stream',
    buffer: Buffer.from('synthetic-zcbak-fixture'),
  });
  await uploadForm.getByLabel(/Alasan upload/).fill('Browser E2E unavailable deployment preflight.');
  await uploadForm.getByLabel('Kode MFA').fill('123456');
  await uploadForm.getByRole('button', { name: 'Upload dan verifikasi file' }).click();
  await page.getByRole('status').filter({ hasText: 'SYSTEM_BACKUP_RESTORE_UNAVAILABLE' }).waitFor();
  if (await page.getByRole('button', { name: 'Tinjau dan konfirmasi restore' }).count() !== 0) {
    throw new Error('RESTORE_UNAVAILABLE_DEPLOYMENT_EXPOSED_CONFIRM_ACTION');
  }

  console.log(JSON.stringify({
    result: 'OWNER_CMS_BACKUP_RESTORE_BROWSER_E2E_PASSED',
    backupCreateCalls, downloadCalls, uploadCount, recoveryStatusCalls, signOffCalls,
    recoveryCookieHttpOnly: recoveryCookie.httpOnly,
    recoveryCookieSecure: recoveryCookie.secure,
    recoveryCookieSameSite: recoveryCookie.sameSite,
    completedRestoreJobIdCleared: true,
    unavailableDeploymentFailClosed: true,
  }));
} finally {
  await browser?.close().catch(() => undefined);
  if (webProcess && webProcess.exitCode === null) {
    webProcess.kill('SIGTERM');
    await Promise.race([
      new Promise(resolveExit => webProcess.once('exit', resolveExit)),
      new Promise(resolveWait => setTimeout(resolveWait, 10_000)),
    ]);
    if (webProcess.exitCode === null) webProcess.kill('SIGKILL');
  }
  if (serverStarted) await new Promise(resolveClose => apiServer.close(resolveClose));
}
