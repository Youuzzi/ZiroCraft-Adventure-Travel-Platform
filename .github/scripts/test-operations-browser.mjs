import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const API_PORT = 4180;
const WEB_PORT = 3000;
const API_ORIGIN = `http://localhost:${API_PORT}`;
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;
const RESTORE_ID = '55555555-5555-4555-8555-555555555555';
const BACKUP_ID = 'NUN-E2E-20261223';
const DEPARTURE_ID = '77777777-7777-4777-8777-777777777777';
const RECOVERY_COOKIE = '__Host-nun-restore=e2e-recovery';

let uploadCount = 0;
let recoveryStatusCalls = 0;
let backupCreateCalls = 0;
let downloadCalls = 0;
let signOffCalls = 0;
let crewProfileCreateCalls = 0;
let crewRosterCreateCalls = 0;
let crewRosterUpdateCalls = 0;
let crewRosterDeleteCalls = 0;
let crewRosterReadCalls = 0;
let departureManifestReadCalls = 0;
let participantPermitReadCalls = 0;
let participantPermitWriteCalls = 0;
let bookingDetailReadCalls = 0;
let paymentTransactionListCalls = 0;
let paymentTransactionDetailCalls = 0;
let paymentObligationReadCalls = 0;
let paymentAllocationReadCalls = 0;
let authPermissions = [
  'system.backup.read',
  'system.backup.create',
  'system.backup.download',
  'system.backup.restore',
  'scheduling.departure.read',
  'operations.crew.roster.read',
  'operations.crew.roster.manage',
  'operations.manifest.read',
  'participant.pii.read',
  'participant.permit.read',
  'participant.permit.manage',
  'crew.read',
  'crew.manage',
  'booking.read',
  'payment.transaction.read',
  'payment.obligation.read',
  'payment.allocation.read',
];
let restoreJob = null;
const crewProfiles = [];
const crewRoster = [];
const manifestParticipants = [
  {
    bookingReference: 'NUN-B-MANIFEST-E2E',
    participantReference: 'NUN-P-MANIFEST-E2E',
    fullName: 'Peserta Manifest E2E',
    phoneMasked: '••••6789',
    intakeComplete: true,
  },
];
const permitParticipants = [
  {
    participantReference: 'NUN-P-PERMIT-E2E',
    bookingReference: 'NUN-B-PERMIT-E2E',
    hikingBookingCode: null,
    updatedAt: '2026-12-26T10:00:00.123456Z',
    recorded: false,
  },
];
const departure = {
  id: DEPARTURE_ID,
  departureReference: 'DEP-E2E-001',
  travelProductId: '88888888-8888-4888-8888-888888888888',
  productTitle: 'Trip E2E',
  productSlug: 'trip-e2e',
  pricePackageId: null,
  packageName: null,
  startsAt: '2027-01-20T01:00:00.000Z',
  endsAt: '2027-01-20T08:00:00.000Z',
  status: 'PUBLISHED',
  capacityUnit: 'SEAT',
  capacityTotal: 12,
  capacityAllocated: 0,
  capacityAvailable: 12,
  updatedAt: '2026-12-26T00:00:00.000Z',
  meetingPoints: [],
};
const now = '2026-12-23T10:00:00.000Z';
const backupJobs = [
  {
    id: '44444444-4444-4444-8444-444444444444',
    kind: 'BACKUP',
    status: 'SUCCEEDED',
    createdAt: now,
    updatedAt: now,
    backupId: BACKUP_ID,
    bundleBytes: 1024,
    bundleSha256: 'a'.repeat(64),
    failureCode: null,
  },
];

function sendJson(response, status, value, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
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
    response.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-CSRF-Token, Idempotency-Key',
    );
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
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
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'owner@nunadventure.test',
        displayName: 'NUN Owner',
      },
      permissions: authPermissions,
      isOwner: false,
      mfaEnabled: true,
      csrfToken: 'e2e-csrf-token',
    });
    return;
  }
  if (request.method === 'POST' && path === '/auth/mfa/step-up') {
    await readBody(request);
    sendJson(response, 200, { status: 'ok', csrfToken: 'e2e-csrf-token' });
    return;
  }
  if (request.method === 'GET' && path === '/admin/bookings') {
    sendJson(response, 200, {
      data: [
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          bookingReference: 'NUN-B-DETAIL-E2E',
          bookingStatus: 'CONFIRMED',
          confirmedAt: now,
          createdAt: now,
          bookerName: 'Booker Detail E2E',
          tripTitle: 'Trip Detail E2E',
          departureReference: 'DEP-DETAIL-E2E',
          departureStartsAt: '2027-01-20T01:00:00.000Z',
          departureEndsAt: '2027-01-20T08:00:00.000Z',
          departureCohorts: [],
          participantCount: 1,
          paymentType: 'FULL',
          paymentStatus: 'PAID',
          bookingTotal: '1000000.00',
          paidAmount: '1000000.00',
          remainingAmount: '0.00',
        },
      ],
      meta: { limit: 50, offset: 0, total: 1 },
    });
    return;
  }
  if (request.method === 'GET' && path === '/admin/payments/transactions') {
    paymentTransactionListCalls += 1;
    sendJson(response, 200, {
      data: [
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          transactionReference: 'PAY-E2E-1',
          bookingReference: 'NUN-B-PAY-E2E',
          stage: 'FULL',
          amount: '1000000.00',
          currency: 'IDR',
          receivedAt: now,
          paymentType: 'bank_transfer',
          providerStatus: 'settlement',
          providerTransactionStatus: 'settlement',
          tripTitle: 'Trip Payment E2E',
          packageName: 'Paket Reguler',
          departureReference: 'DEP-PAY-E2E',
          departureStartsAt: now,
          bookingTotal: '1000000.00',
        },
      ],
      meta: { page: 1, pageSize: 20, total: 1, hasNextPage: false },
    });
    return;
  }
  if (
    request.method === 'GET' &&
    path === '/admin/payments/transactions/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ) {
    paymentTransactionDetailCalls += 1;
    sendJson(response, 200, {
      data: {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        transactionReference: 'PAY-E2E-1',
        bookingReference: 'NUN-B-PAY-E2E',
        tripTitle: 'Trip Payment E2E',
        packageName: 'Paket Reguler',
        departureReference: 'DEP-PAY-E2E',
        departureStartsAt: now,
        bookingTotal: '1000000.00',
        paymentType: 'bank_transfer',
        providerStatus: 'settlement',
        providerTransactionStatus: 'settlement',
        provider: 'MIDTRANS',
        providerOrderReference: 'NUN-ORDER-E2E',
        providerReference: 'MIDTRANS-TX-E2E',
        stage: 'FULL',
        amount: '1000000.00',
        currency: 'IDR',
        receivedAt: now,
        allocations: [{ participantReference: 'NUN-P-PAY-E2E', allocatedAmount: '1000000.00' }],
      },
    });
    return;
  }
  if (
    request.method === 'GET' &&
    path === '/admin/payments/obligations/by-booking/NUN-B-PAY-E2E'
  ) {
    paymentObligationReadCalls += 1;
    sendJson(response, 200, {
      data: {
        bookingReference: 'NUN-B-PAY-E2E',
        amountDue: '1000000.00',
        currency: 'IDR',
        status: 'PAID',
        recognizedPaid: '1000000.00',
        collectibleOutstanding: '0',
        recognizedTransactionCount: 1,
        tripTitle: 'Trip Payment E2E',
        packageName: 'Paket Reguler',
        departureReference: 'DEP-PAY-E2E',
        departureStartsAt: now,
        bookingTotal: '1000000.00',
      },
    });
    return;
  }
  if (
    request.method === 'GET' &&
    path === '/admin/bookings/payment-allocations/by-reference/NUN-B-PAY-E2E'
  ) {
    paymentAllocationReadCalls += 1;
    sendJson(response, 200, {
      data: [
        {
          participantReference: 'NUN-P-PAY-E2E',
          status: 'ACTIVE',
          amountDue: '1000000.00',
          paidAmount: '1000000.00',
          remainingAmount: '0',
          refundableCeiling: '1000000.00',
          forfeitedAmount: '0',
          allocations: [],
        },
      ],
      meta: {
        bookingReference: 'NUN-B-PAY-E2E',
        bookingTotal: '1000000.00',
        currency: 'IDR',
        tripTitle: 'Trip Payment E2E',
        packageName: 'Paket Reguler',
        departureReference: 'DEP-PAY-E2E',
        departureStartsAt: now,
      },
    });
    return;
  }
  if (request.method === 'GET' && path === '/admin/bookings/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') {
    bookingDetailReadCalls += 1;
    sendJson(response, 200, {
      data: {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        bookingReference: 'NUN-B-DETAIL-E2E',
        bookingStatus: 'CONFIRMED',
        participationType: 'OPEN_TRIP',
        confirmedAt: now,
        createdAt: now,
        participantCount: 1,
        currency: 'IDR',
        trip: { slug: 'trip-detail-e2e', title: 'Trip Detail Snapshot E2E' },
        participants: [
          {
            participantReference: 'NUN-P-DETAIL-E2E',
            status: 'ACTIVE',
            currentDepartureReference: 'DEP-DETAIL-E2E',
            currentDepartureStartsAt: '2027-01-20T01:00:00.000Z',
          },
        ],
        departure: {
          reference: 'DEP-DETAIL-E2E',
          startsAt: '2027-01-20T01:00:00.000Z',
          endsAt: '2027-01-20T08:00:00.000Z',
        },
        priceSnapshot: {
          currency: 'IDR',
          subtotal: '1000000.00',
          discountTotal: '0.00',
          feeTotal: '0.00',
          taxTotal: '0.00',
          grandTotal: '1000000.00',
          source: { meetingPoint: { name: 'Basecamp Detail E2E' } },
          lines: [
            {
              type: 'PACKAGE',
              description: 'Paket Detail E2E',
              quantity: '1.000',
              unitAmount: '1000000.00',
              lineTotal: '1000000.00',
            },
          ],
        },
        refundPolicySnapshot: {
          code: 'NUN_STANDARD',
          version: 1,
          rules: { timezone: 'Asia/Jakarta' },
          capturedAt: now,
        },
        payment: {
          plan: 'FULL',
          status: 'PAID',
          amountDue: '1000000.00',
          depositAmount: null,
          depositDueAt: null,
          balanceDueAt: null,
          paidAmount: '1000000.00',
          remainingAmount: '0.00',
        },
      },
    });
    return;
  }
  if (request.method === 'GET' && path === '/admin/scheduling/departures') {
    sendJson(response, 200, { data: [departure] });
    return;
  }
  if (request.method === 'GET' && path === `/admin/scheduling/departures/${DEPARTURE_ID}`) {
    sendJson(response, 200, { data: departure });
    return;
  }
  if (
    request.method === 'GET' &&
    path === `/admin/operations/departures/${DEPARTURE_ID}/manifest`
  ) {
    departureManifestReadCalls += 1;
    sendJson(response, 200, {
      departure: {
        id: DEPARTURE_ID,
        departureReference: departure.departureReference,
        startsAt: departure.startsAt,
        status: departure.status,
      },
      registeredCount: manifestParticipants.length,
      participants: manifestParticipants,
    });
    return;
  }
  if (request.method === 'GET' && path === `/admin/operations/departures/${DEPARTURE_ID}/permits`) {
    participantPermitReadCalls += 1;
    sendJson(response, 200, {
      departure: {
        id: DEPARTURE_ID,
        departureReference: departure.departureReference,
        startsAt: departure.startsAt,
      },
      participants: permitParticipants,
    });
    return;
  }
  if (
    request.method === 'PUT' &&
    path === `/admin/operations/departures/${DEPARTURE_ID}/permits/NUN-P-PERMIT-E2E`
  ) {
    const body = JSON.parse((await readBody(request)).toString('utf8'));
    if (body.expectedUpdatedAt !== permitParticipants[0].updatedAt || !body.hikingBookingCode) {
      sendJson(response, 409, { error: { code: 'PARTICIPANT_PERMIT_VERSION_CONFLICT' } });
      return;
    }
    participantPermitWriteCalls += 1;
    permitParticipants[0] = {
      ...permitParticipants[0],
      hikingBookingCode: body.hikingBookingCode,
      updatedAt: '2026-12-26T10:01:00.654321Z',
      recorded: true,
    };
    sendJson(response, 200, { operationId: '99999999-9999-4999-8999-999999999999' });
    return;
  }
  const rosterPath = path.match(
    /^\/admin\/operations\/departures\/([0-9a-f-]+)\/crew-roster(?:\/([0-9a-f-]+))?$/,
  );
  if (rosterPath && rosterPath[1] === DEPARTURE_ID && request.method === 'GET' && !rosterPath[2]) {
    crewRosterReadCalls += 1;
    sendJson(response, 200, crewRoster);
    return;
  }
  if (request.method === 'GET' && path === '/admin/crew') {
    const status = new URL(request.url ?? '/', API_ORIGIN).searchParams.get('status');
    const items =
      status === 'ACTIVE'
        ? crewProfiles.filter((profile) => profile.status === 'ACTIVE')
        : crewProfiles;
    sendJson(response, 200, items);
    return;
  }
  if (request.method === 'POST' && path === '/admin/crew') {
    const body = JSON.parse((await readBody(request)).toString('utf8'));
    if (!request.headers['idempotency-key'] || !body.fullName || body.phonePrivate !== undefined) {
      sendJson(response, 400, { error: { code: 'E2E_CREW_PROFILE_REQUEST_INVALID' } });
      return;
    }
    crewProfileCreateCalls += 1;
    const profile = {
      id: '99999999-9999-4999-8999-999999999999',
      fullName: body.fullName,
      publicBio: body.publicBio ?? null,
      status: 'ACTIVE',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    crewProfiles.push(profile);
    sendJson(response, 201, { id: profile.id });
    return;
  }
  if (rosterPath && rosterPath[1] === DEPARTURE_ID && request.method === 'POST' && !rosterPath[2]) {
    const body = JSON.parse((await readBody(request)).toString('utf8'));
    const profile = crewProfiles.find(
      (item) => item.id === body.crewProfileId && item.status === 'ACTIVE',
    );
    if (!request.headers['idempotency-key'] || !profile || !body.roleLabel) {
      sendJson(response, 422, { error: { code: 'E2E_CREW_ROSTER_REQUEST_INVALID' } });
      return;
    }
    crewRosterCreateCalls += 1;
    const entry = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      departureId: DEPARTURE_ID,
      crewProfileId: profile.id,
      crewName: profile.fullName,
      roleLabel: body.roleLabel,
      notes: body.notes ?? null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    crewRoster.push(entry);
    sendJson(response, 201, { id: entry.id });
    return;
  }
  if (rosterPath && rosterPath[1] === DEPARTURE_ID && rosterPath[2] && request.method === 'PUT') {
    const body = JSON.parse((await readBody(request)).toString('utf8'));
    const entry = crewRoster.find((item) => item.id === rosterPath[2]);
    if (!request.headers['idempotency-key'] || !entry || entry.version !== body.expectedVersion) {
      sendJson(response, 409, { error: { code: 'E2E_CREW_ROSTER_VERSION_CONFLICT' } });
      return;
    }
    crewRosterUpdateCalls += 1;
    entry.roleLabel = body.roleLabel;
    entry.notes = body.notes ?? null;
    entry.version += 1;
    entry.updatedAt = new Date().toISOString();
    sendJson(response, 200, { id: entry.id });
    return;
  }
  if (
    rosterPath &&
    rosterPath[1] === DEPARTURE_ID &&
    rosterPath[2] &&
    request.method === 'DELETE'
  ) {
    if (!request.headers['idempotency-key']) {
      sendJson(response, 400, { error: { code: 'E2E_IDEMPOTENCY_KEY_REQUIRED' } });
      return;
    }
    const index = crewRoster.findIndex((item) => item.id === rosterPath[2]);
    if (index < 0) {
      sendJson(response, 404, { error: { code: 'CREW_ROSTER_ENTRY_NOT_FOUND' } });
      return;
    }
    crewRosterDeleteCalls += 1;
    crewRoster.splice(index, 1);
    sendJson(response, 200, { deleted: true });
    return;
  }
  if (request.method === 'GET' && path === '/admin/system-backups') {
    // Simulate the asynchronous worker completing the queued backup before the UI enables download.
    const queued = backupJobs.find((job) => job.status === 'QUEUED');
    if (queued) {
      Object.assign(queued, {
        status: 'SUCCEEDED',
        updatedAt: new Date().toISOString(),
        backupId: BACKUP_ID,
        bundleBytes: 1024,
        bundleSha256: 'a'.repeat(64),
        failureCode: null,
      });
    }
    sendJson(response, 200, {
      items: backupJobs,
      meta: { limit: 50, offset: 0, total: backupJobs.length },
    });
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
      id: '66666666-6666-4666-8666-666666666666',
      kind: 'BACKUP',
      status: 'QUEUED',
      createdAt: now,
      updatedAt: now,
      backupId: null,
      bundleBytes: null,
      bundleSha256: null,
      failureCode: null,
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
    if (
      !request.headers['content-type']?.includes('multipart/form-data') ||
      !body.includes(Buffer.from('synthetic-zcbak-fixture'))
    ) {
      sendJson(response, 400, { error: { code: 'E2E_MULTIPART_UPLOAD_INVALID' } });
      return;
    }
    uploadCount += 1;
    restoreJob = {
      id: RESTORE_ID,
      kind: 'RESTORE',
      status: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
      backupId: BACKUP_ID,
      bundleBytes: body.length,
      applicationVersion: '0.1.0',
      schemaVersion: '20261223',
      restoreCompatible: true,
      restoreAvailable: uploadCount === 1,
      restoreUnavailableReason: uploadCount === 1 ? null : 'SYSTEM_BACKUP_RESTORE_UNAVAILABLE',
      failureCode: null,
      quarantinedOutboxCount: null,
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
    sendJson(
      response,
      202,
      { data: restoreJob },
      {
        'Set-Cookie': `${RECOVERY_COOKIE}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=14400`,
      },
    );
    return;
  }
  const statusMatch = path.match(
    /^\/admin\/system-backup-restores\/([0-9a-f-]+)\/recovery-status$/,
  );
  if (request.method === 'GET' && statusMatch) {
    recoveryStatusCalls += 1;
    if (request.headers.cookie?.includes(RECOVERY_COOKIE) !== true) {
      sendJson(response, 403, { error: { code: 'SYSTEM_BACKUP_RECOVERY_CAPABILITY_INVALID' } });
      return;
    }
    restoreJob = {
      ...restoreJob,
      status: 'AWAITING_OWNER_SIGNOFF',
      updatedAt: new Date().toISOString(),
      quarantinedOutboxCount: 2,
    };
    sendJson(response, 200, { data: restoreJob, maintenancePhase: 'AWAITING_OWNER_SIGNOFF' });
    return;
  }
  const signOffMatch = path.match(/^\/admin\/system-backup-restores\/([0-9a-f-]+)\/sign-off$/);
  if (request.method === 'POST' && signOffMatch) {
    const body = JSON.parse((await readBody(request)).toString('utf8'));
    if (
      request.headers.cookie?.includes(RECOVERY_COOKIE) !== true ||
      Object.keys(body).length !== 8 ||
      Object.values(body).some((value) => value !== true)
    ) {
      sendJson(response, 400, { error: { code: 'E2E_SIGNOFF_REQUIREMENTS_NOT_MET' } });
      return;
    }
    signOffCalls += 1;
    restoreJob = { ...restoreJob, status: 'RELEASED', updatedAt: new Date().toISOString() };
    sendJson(
      response,
      200,
      { data: restoreJob },
      {
        'Set-Cookie': '__Host-nun-restore=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
      },
    );
    return;
  }
  sendJson(response, 404, { error: { code: 'E2E_ROUTE_NOT_FOUND', path, method: request.method } });
});

function playwrightCliPath() {
  if (process.env.PLAYWRIGHT_CLI_PATH && existsSync(process.env.PLAYWRIGHT_CLI_PATH)) {
    return realpathSync(process.env.PLAYWRIGHT_CLI_PATH);
  }
  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    const candidate = join(
      directory,
      process.platform === 'win32' ? 'playwright.cmd' : 'playwright',
    );
    if (existsSync(candidate)) return realpathSync(candidate);
  }
  throw new Error('PLAYWRIGHT_CLI_NOT_FOUND');
}

const cliPath = playwrightCliPath();
const playwrightPackageRoot =
  process.platform === 'win32' && cliPath.toLowerCase().endsWith('.cmd')
    ? resolve(dirname(cliPath), '..', 'playwright')
    : dirname(cliPath);
const { chromium } = await import(pathToFileURL(join(playwrightPackageRoot, 'index.mjs')).href);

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
  const webRoot = resolve(process.cwd(), 'apps/frontend');
  const nextCliPath = resolve(webRoot, 'node_modules/next/dist/bin/next');
  webProcess = spawn(
    process.execPath,
    [nextCliPath, 'start', '-H', '127.0.0.1', '-p', String(WEB_PORT)],
    {
      cwd: webRoot,
      env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  webProcess.stdout.on('data', (chunk) => process.stdout.write(chunk));
  webProcess.stderr.on('data', (chunk) => process.stderr.write(chunk));
  webProcess.once('exit', (code) => {
    if (code !== null && code !== 0) process.exitCode = code;
  });

  let ready = false;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (webProcess.exitCode !== null) throw new Error('NEXT_SERVER_EXITED_BEFORE_READY');
    try {
      const response = await fetch(WEB_ORIGIN + '/dashboard/system-backup');
      if (response.status < 500) {
        ready = true;
        break;
      }
    } catch {
      /* Wait for Next.js to listen. */
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  }
  if (!ready) throw new Error('NEXT_SERVER_START_TIMEOUT');

  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto(WEB_ORIGIN + '/dashboard/system-backup');
  await page.getByRole('heading', { name: 'Backup & Pemulihan' }).waitFor({ timeout: 30_000 });

  await page.goto(WEB_ORIGIN + '/dashboard/bookings');
  await page.getByRole('heading', { name: 'Booking', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Detail' }).click();
  await page.getByRole('dialog', { name: 'Detail Booking' }).waitFor();
  await page.getByText('Trip Detail Snapshot E2E', { exact: true }).waitFor();
  await page.getByText('NUN-P-DETAIL-E2E · ACTIVE', { exact: true }).waitFor();
  await page.getByText('Paket Detail E2E', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Tutup' }).click();
  if (bookingDetailReadCalls !== 1) throw new Error('BOOKING_DETAIL_READ_FLOW_INVALID');
  await page.goto(WEB_ORIGIN + '/dashboard/payments');
  await page.getByRole('heading', { name: 'Fakta pembayaran' }).waitFor();
  await page.getByText('PAY-E2E-1', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Detail' }).last().click();
  await page.getByRole('region', { name: 'Detail transaksi pembayaran' }).waitFor();
  if (paymentTransactionListCalls !== 1 || paymentTransactionDetailCalls !== 1)
    throw new Error('PAYMENT_TRANSACTION_BROWSER_READ_INVALID');
  await page.locator('#payment-obligation-booking-reference').fill('NUN-B-PAY-E2E');
  await page.getByRole('button', { name: 'Baca kewajiban' }).click();
  await page.getByText(/Dibayar dan diakui:/).waitFor();
  await page.locator('#payment-allocation-booking-reference').fill('NUN-B-PAY-E2E');
  await page.getByRole('button', { name: 'Baca alokasi' }).click();
  await page.getByText('NUN-P-PAY-E2E', { exact: true }).waitFor();
  if (paymentObligationReadCalls !== 1 || paymentAllocationReadCalls !== 1)
    throw new Error('PAYMENT_OBLIGATION_ALLOCATION_BROWSER_READ_INVALID');
  authPermissions = ['payment.obligation.read'];
  await page.goto(WEB_ORIGIN + '/dashboard/payments');
  await page.getByRole('heading', { name: 'Ringkasan kewajiban pembayaran' }).waitFor();
  if (await page.getByRole('heading', { name: 'Transaksi pembayaran yang sudah diakui' }).count())
    throw new Error('PAYMENT_TRANSACTION_UI_SHOWN_WITHOUT_GRANT');
  if (paymentTransactionListCalls !== 1)
    throw new Error('PAYMENT_TRANSACTION_REQUEST_SENT_WITHOUT_GRANT');
  authPermissions = [
    'system.backup.read',
    'system.backup.create',
    'system.backup.download',
    'system.backup.restore',
    'scheduling.departure.read',
    'operations.crew.roster.read',
    'operations.crew.roster.manage',
    'operations.manifest.read',
    'participant.pii.read',
    'participant.permit.read',
    'participant.permit.manage',
    'crew.read',
    'crew.manage',
    'booking.read',
    'payment.transaction.read',
    'payment.obligation.read',
    'payment.allocation.read',
  ];
  await page.goto(WEB_ORIGIN + '/dashboard/system-backup');
  await page.getByRole('heading', { name: 'Backup & Pemulihan' }).waitFor();

  const createForm = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Buat backup baru' }) });
  await createForm.getByLabel(/Alasan backup/).fill('Browser E2E backup acceptance.');
  await createForm.getByLabel('Kode MFA').fill('123456');
  await createForm.getByRole('button', { name: 'Buat backup' }).click();
  await page.getByRole('status').filter({ hasText: 'Permintaan backup diterima' }).waitFor();
  if (backupCreateCalls !== 1) throw new Error('BACKUP_CREATE_REQUEST_NOT_SENT');

  const readyDownload = page.getByRole('button', { name: 'Unduh file' }).first();
  await readyDownload.waitFor({ state: 'visible', timeout: 15_000 });
  await readyDownload.waitFor({ state: 'attached', timeout: 15_000 });
  await page.waitForFunction(
    () => {
      const button = [...document.querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === 'Unduh file',
      );
      return button instanceof HTMLButtonElement && !button.disabled;
    },
    undefined,
    { timeout: 20_000 },
  );
  await readyDownload.click();
  const downloadForm = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Konfirmasi unduh backup' }) });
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
    name: 'nun-backup-e2e.zcbak',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('synthetic-zcbak-fixture'),
  });
  await uploadForm.getByLabel(/Alasan upload/).fill('Browser E2E restore upload.');
  await uploadForm.getByLabel('Kode MFA').fill('123456');
  await uploadForm.getByRole('button', { name: 'Upload dan verifikasi file' }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'File berhasil diverifikasi dan lolos preflight' })
    .waitFor();

  await page.getByRole('button', { name: 'Tinjau dan konfirmasi restore' }).click();
  const confirmForm = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Konfirmasi pemulihan sistem' }) });
  await confirmForm
    .getByLabel(/Alasan restore/)
    .fill('Browser E2E controlled restore confirmation.');
  await confirmForm
    .getByLabel(new RegExp('Ketik tepat: RESTORE ' + BACKUP_ID))
    .fill('RESTORE ' + BACKUP_ID);
  await confirmForm.getByLabel('Kode MFA').fill('123456');
  await confirmForm.getByRole('button', { name: 'Mulai pemulihan' }).click();

  await page
    .getByRole('heading', { name: 'Pemeriksaan sebelum membuka sistem' })
    .waitFor({ timeout: 15_000 });
  const recoveryCookies = await context.cookies(API_ORIGIN);
  const recoveryCookie = recoveryCookies.find((cookie) => cookie.name === '__Host-nun-restore');
  if (
    !recoveryCookie?.httpOnly ||
    !recoveryCookie.secure ||
    String(recoveryCookie.sameSite).toLowerCase() !== 'strict'
  ) {
    throw new Error(
      'RECOVERY_COOKIE_SECURITY_ATTRIBUTES_INVALID: ' + JSON.stringify(recoveryCookie ?? null),
    );
  }
  const checks = page.locator('input[type="checkbox"]');
  if ((await checks.count()) !== 8) throw new Error('RESTORE_SIGNOFF_CHECKLIST_COUNT_INVALID');
  for (let index = 0; index < 8; index += 1) await checks.nth(index).check();
  await page.getByRole('button', { name: 'Setujui pemeriksaan dan buka sistem' }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Pemulihan disetujui dan sistem dibuka kembali' })
    .waitFor();
  if (signOffCalls !== 1 || recoveryStatusCalls < 1)
    throw new Error('RESTORE_SIGNOFF_FLOW_INVALID');
  if ((await page.evaluate(() => window.localStorage.getItem('nun-restore-job-id'))) !== null) {
    throw new Error('RESTORE_JOB_ID_NOT_CLEARED_AFTER_SIGNOFF');
  }

  const recoveryPollsBeforeReload = recoveryStatusCalls;
  await page.reload();
  await page.getByRole('heading', { name: 'Backup & Pemulihan' }).waitFor();
  await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  if (recoveryStatusCalls !== recoveryPollsBeforeReload) {
    throw new Error('COMPLETED_RESTORE_POLLED_AFTER_RELOAD');
  }

  await uploadForm.locator('input[type="file"]').setInputFiles({
    name: 'restore-unavailable-e2e.zcbak',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('synthetic-zcbak-fixture'),
  });
  await uploadForm
    .getByLabel(/Alasan upload/)
    .fill('Browser E2E unavailable deployment preflight.');
  await uploadForm.getByLabel('Kode MFA').fill('123456');
  await uploadForm.getByRole('button', { name: 'Upload dan verifikasi file' }).click();
  await page.getByRole('status').filter({ hasText: 'SYSTEM_BACKUP_RESTORE_UNAVAILABLE' }).waitFor();
  if ((await page.getByRole('button', { name: 'Tinjau dan konfirmasi restore' }).count()) !== 0) {
    throw new Error('RESTORE_UNAVAILABLE_DEPLOYMENT_EXPOSED_CONFIRM_ACTION');
  }

  await page.goto(WEB_ORIGIN + '/dashboard/schedules');
  await page.getByRole('heading', { name: 'Jadwal keberangkatan' }).waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Kelola Departure' }).click();
  await page.getByRole('heading', { name: 'Roster kru Departure' }).waitFor();
  await page.getByRole('heading', { name: 'Manifest peserta' }).waitFor();
  await page.getByText('Peserta Manifest E2E', { exact: true }).waitFor();
  await page.getByText('••••6789', { exact: true }).waitFor();
  await page.getByText('1 peserta terdaftar').waitFor();
  if (departureManifestReadCalls !== 1) throw new Error('DEPARTURE_MANIFEST_READ_FLOW_INVALID');

  await page.goto(WEB_ORIGIN + '/dashboard/manifest');
  await page.getByRole('heading', { name: 'Manifest peserta' }).first().waitFor();
  await page.getByText('Peserta Manifest E2E', { exact: true }).waitFor();
  await page.getByText('••••6789', { exact: true }).waitFor();
  if (departureManifestReadCalls !== 2)
    throw new Error('DEPARTURE_MANIFEST_WORKSPACE_READ_FLOW_INVALID');
  await page.goto(WEB_ORIGIN + '/dashboard/permits');
  await page.getByRole('heading', { name: 'Permits' }).waitFor();
  await page.getByText('Belum dicatat', { exact: true }).waitFor();
  await page.getByLabel('Kode izin NUN-P-PERMIT-E2E').fill('IZIN-E2E-001');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Simpan kode' }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Kode izin peserta berhasil dicatat' })
    .waitFor();
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('input')).some((input) => input.value === 'IZIN-E2E-001'),
  );
  if (participantPermitReadCalls !== 2 || participantPermitWriteCalls !== 1) {
    throw new Error('PARTICIPANT_PERMIT_RECORD_FLOW_INVALID');
  }
  manifestParticipants.length = 0;
  await page.goto(WEB_ORIGIN + '/dashboard/schedules');
  await page.getByRole('heading', { name: 'Jadwal keberangkatan' }).waitFor();
  await page.getByRole('button', { name: 'Kelola Departure' }).click();
  const authorizedPermitReadCalls = participantPermitReadCalls;
  authPermissions = ['scheduling.departure.read'];
  await page.goto(WEB_ORIGIN + '/dashboard/permits');
  await page
    .getByText(
      'Workspace Permits memerlukan izin participant.permit.read dan scheduling.departure.read.',
    )
    .waitFor();
  if (participantPermitReadCalls !== authorizedPermitReadCalls) {
    throw new Error('PARTICIPANT_PERMIT_READ_REQUEST_SENT_WITHOUT_PERMISSION');
  }
  authPermissions = [
    'system.backup.read',
    'system.backup.create',
    'system.backup.download',
    'system.backup.restore',
    'scheduling.departure.read',
    'operations.crew.roster.read',
    'operations.crew.roster.manage',
    'operations.manifest.read',
    'participant.pii.read',
    'participant.permit.read',
    'participant.permit.manage',
    'crew.read',
    'crew.manage',
  ];
  await page.goto(WEB_ORIGIN + '/dashboard/schedules');
  await page.getByRole('heading', { name: 'Jadwal keberangkatan' }).waitFor();
  await page.getByRole('button', { name: 'Kelola Departure' }).click();
  await page.getByRole('heading', { name: 'Roster kru Departure' }).waitFor();
  await page.getByRole('heading', { name: 'Manifest peserta' }).waitFor();
  const manifestReadsBeforeRefresh = departureManifestReadCalls;
  await page.getByRole('button', { name: 'Muat ulang manifest' }).click();
  await page
    .getByText('Belum ada peserta terdaftar yang memenuhi syarat untuk Departure ini.')
    .waitFor();
  if (departureManifestReadCalls !== manifestReadsBeforeRefresh + 1) {
    throw new Error('DEPARTURE_MANIFEST_REFRESH_FLOW_INVALID');
  }
  await page.getByText('Belum ada kru yang ditambahkan ke Departure ini.').waitFor();

  await page.getByText('Buat CrewProfile aktif').click();
  const profileForm = page
    .locator('form')
    .filter({ has: page.getByRole('button', { name: 'Buat CrewProfile' }) });
  await profileForm.getByLabel('Nama kru').fill('Kru Browser Test');
  await profileForm
    .getByLabel(/Bio operasional/)
    .fill('Profil operasional untuk pengujian browser.');
  await profileForm.getByRole('button', { name: 'Buat CrewProfile' }).click();
  await page.getByRole('status').filter({ hasText: 'CrewProfile aktif berhasil dibuat' }).waitFor();
  if (crewProfileCreateCalls !== 1) throw new Error('CREW_PROFILE_CREATE_FLOW_INVALID');

  const rosterCreateForm = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Tambahkan kru' }) });
  await rosterCreateForm
    .getByLabel('CrewProfile aktif')
    .selectOption('99999999-9999-4999-8999-999999999999');
  await rosterCreateForm.getByLabel('Peran (1–80 karakter)').fill('Pemandu');
  await rosterCreateForm.getByLabel(/Catatan operasional/).fill('Bertemu di titik kumpul.');
  await rosterCreateForm.getByRole('button', { name: 'Tambahkan ke roster' }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Kru berhasil ditambahkan ke roster Departure' })
    .waitFor();
  await page.getByRole('listitem').getByText('Kru Browser Test', { exact: true }).waitFor();
  if (crewRosterCreateCalls !== 1) throw new Error('CREW_ROSTER_CREATE_FLOW_INVALID');

  await page.getByRole('button', { name: 'Ubah' }).click();
  const rosterEditForm = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'Ubah roster: Kru Browser Test' }) });
  await rosterEditForm.getByLabel('Peran (1–80 karakter)').fill('Pemandu utama');
  await rosterEditForm.getByLabel(/Catatan operasional/).fill('Catatan diperbarui.');
  await rosterEditForm.getByRole('button', { name: 'Simpan perubahan' }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Peran dan catatan roster berhasil diperbarui' })
    .waitFor();
  await page.getByText('Pemandu utama', { exact: true }).waitFor();
  if (crewRosterUpdateCalls !== 1) throw new Error('CREW_ROSTER_UPDATE_FLOW_INVALID');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Hapus' }).click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Kru berhasil dihapus dari roster Departure' })
    .waitFor();
  await page.getByText('Belum ada kru yang ditambahkan ke Departure ini.').waitFor();
  if (crewRosterDeleteCalls !== 1) throw new Error('CREW_ROSTER_DELETE_FLOW_INVALID');

  const authorizedRosterReadCalls = crewRosterReadCalls;
  const authorizedManifestReadCalls = departureManifestReadCalls;
  authPermissions = ['scheduling.departure.read'];
  await page.goto(WEB_ORIGIN + '/dashboard/schedules');
  await page.getByRole('heading', { name: 'Jadwal keberangkatan' }).waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Kelola Departure' }).click();
  await page.getByText('Membaca roster memerlukan izin operations.crew.roster.read.').waitFor();
  await page
    .getByText(
      'Membaca manifest memerlukan izin operations.manifest.read dan participant.pii.read.',
    )
    .waitFor();
  if (crewRosterReadCalls !== authorizedRosterReadCalls) {
    throw new Error('CREW_ROSTER_READ_REQUEST_SENT_WITHOUT_PERMISSION');
  }
  if ((await page.getByRole('button', { name: 'Muat ulang roster' }).count()) !== 0) {
    throw new Error('CREW_ROSTER_REFRESH_SHOWN_WITHOUT_READ_PERMISSION');
  }

  await page.goto(WEB_ORIGIN + '/dashboard/manifest');
  await page
    .getByText(
      'Workspace Manifest memerlukan izin scheduling.departure.read, operations.manifest.read, dan participant.pii.read.',
    )
    .waitFor();
  if (departureManifestReadCalls !== authorizedManifestReadCalls) {
    throw new Error('DEPARTURE_MANIFEST_REQUEST_SENT_WITHOUT_PERMISSION');
  }
  if (departureManifestReadCalls !== authorizedManifestReadCalls) {
    throw new Error('DEPARTURE_MANIFEST_READ_REQUEST_SENT_WITHOUT_PERMISSION');
  }

  console.log(
    JSON.stringify({
      result:
        'PAYMENT_READ_OWNER_BACKUP_RESTORE_CREW_ROSTER_AND_DEPARTURE_MANIFEST_BROWSER_E2E_PASSED',
      backupCreateCalls,
      downloadCalls,
      uploadCount,
      recoveryStatusCalls,
      signOffCalls,
      crewProfileCreateCalls,
      crewRosterReadCalls,
      crewRosterCreateCalls,
      crewRosterUpdateCalls,
      crewRosterDeleteCalls,
      departureManifestReadCalls,
      participantPermitReadCalls,
      participantPermitWriteCalls,
      paymentTransactionListCalls,
      paymentTransactionDetailCalls,
      paymentObligationReadCalls,
      paymentAllocationReadCalls,
      deniedRosterReadSkipped: true,
      deniedManifestReadSkipped: true,
      recoveryCookieHttpOnly: recoveryCookie.httpOnly,
      recoveryCookieSecure: recoveryCookie.secure,
      recoveryCookieSameSite: recoveryCookie.sameSite,
      completedRestoreJobIdCleared: true,
      unavailableDeploymentFailClosed: true,
    }),
  );
} finally {
  await browser?.close().catch(() => undefined);
  if (webProcess && webProcess.exitCode === null) {
    webProcess.kill('SIGTERM');
    await Promise.race([
      new Promise((resolveExit) => webProcess.once('exit', resolveExit)),
      new Promise((resolveWait) => setTimeout(resolveWait, 10_000)),
    ]);
    if (webProcess.exitCode === null) webProcess.kill('SIGKILL');
  }
  if (serverStarted) await new Promise((resolveClose) => apiServer.close(resolveClose));
}
