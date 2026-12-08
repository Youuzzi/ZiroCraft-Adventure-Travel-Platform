# Spesifikasi Implementasi Identity dan Security V1

> Status: kontrak keamanan untuk implementasi Identity & Access. Dokumen ini memisahkan perilaku yang sudah ada pada main, pekerjaan pada replacement security branch, dan persyaratan yang belum dipenuhi. Tidak ada klaim bahwa MFA/security foundation sudah siap produksi.

## 1. Tujuan dan boundary

Identity & Access bertanggung jawab atas login, session, logout, MFA TOTP enrollment/login challenge/recovery/step-up, staff lifecycle, role/permission grants, session revocation, authentication context, dan security audit.

Domain lain tidak boleh membaca password hash, session token, MFA secret, recovery code, atau menulis tabel Identity secara langsung. Mereka menggunakan AuthenticatedUser, permission policy, RequireStepUp, dan application interfaces milik Identity.

## 2. Status implementasi saat ini

- Main memiliki fondasi Identity/Access awal, session authentication, user/role/permission relations dan AuditEvent.
- PR #17 ditutup sebagai superseded tanpa merge; perubahan relevan dibawa ke PR #29 dan berhasil di-merge ke `main` pada commit `61cb3d629aec8a26a976310a6c12ee27bd445d59`.
- CI PR #29 run #181 dan CI `main` run #182 berhasil: Prisma validation/client generation, PostgreSQL 18.7 migrations/catalog assertions, lint, typecheck, tests, dan build.
- Main sekarang memiliki matched TOTP counter + conditional update atomik, strict Origin/Referer middleware, PostgreSQL durable rate limit, recovery rotation, dan versioned encryption key reader/writer.
- PostgreSQL integration suite membuktikan TOTP replay hanya satu sukses lintas dua koneksi, MFA_PENDING isolation, expired challenge, recovery rotation/single-use/rollback, dan shared rate limit lintas dua Prisma clients. Origin middleware policy dan Express middleware juga memiliki unit tests.
- Full browser/E2E route verification, session revocation lifecycle tambahan, deployment secret runbook, dan restore/key rotation drill tetap production hardening gates.

## 3. Session dan cookie contract

### 3.1 Session token

- Generate token dengan cryptographically secure random bytes; token tidak boleh berasal dari user ID, timestamp, email, atau booking reference.
- Database menyimpan hash token (token_hash), bukan token plaintext.
- Token tidak boleh muncul pada logs, AuditEvent, response body, error, Outbox payload atau analytics.
- Session memiliki expires_at, revoked_at, user ownership, dan auth level.
- Logout/revocation idempoten; session revoked tidak dapat digunakan kembali.
- User SUSPENDED/DISABLED tidak boleh mengautentikasi session yang masih aktif.

### 3.2 Cookie

Kontrak produksi:
- Nama cookie host-only __Host-zc_admin_session.
- Secure, HttpOnly, SameSite=Lax, Path=/, tanpa Domain.
- Jangan menyimpan session token pada localStorage/sessionStorage.
- Development boleh memakai nama cookie non-__Host- dan tanpa Secure hanya pada localhost.
- Cookie dibersihkan saat logout, session invalid, expiry, atau revocation.
- Response auth/session wajib Cache-Control: no-store.

Replacement branch memakai __Host-zc_admin_session untuk production dan zc_admin_session untuk non-production. SESSION_TTL_SECONDS default 28.800 detik dan dibatasi 900–604.800 detik.

### 3.3 MFA_PENDING challenge session

- Login dengan akun MFA-enabled menghasilkan session ber-auth-level MFA_PENDING; bukan full Admin session.
- MFA_CHALLENGE_TTL_SECONDS default 300 detik, konfigurasi dibatasi 60–900 detik.
- challenge_expires_at adalah batas waktu independen dari sessions.expires_at.
- Session MFA_PENDING hanya boleh digunakan oleh endpoint challenge yang eksplisit: TOTP verify atau recovery verify.
- Semua Admin endpoint biasa wajib menolak MFA_PENDING, walaupun cookie/session belum expired.
- Challenge tidak boleh diperpanjang oleh aktivitas request.
- Challenge expired harus ditolak server-side; revoke session/clear cookie sesuai lifecycle.
- Challenge tidak boleh mengembalikan permission list atau data Admin sebelum MFA selesai.

PR #29 menambahkan challenge expiry field dan query checks pada challenge service; CI #181/#182 lulus. PostgreSQL integration test membuktikan MFA_PENDING ditolak oleh normal authentication dan expired challenge tidak dapat dipromosikan.

## 4. TOTP verification dan anti-replay

### 4.1 Parameter TOTP

Baseline TOTP yang dibawa dari implementasi awal:
- Secret 160-bit random.
- 6 digit.
- Period 30 detik.
- SHA-1 untuk interoperabilitas authenticator umum.
- Window ±1 time step untuk toleransi clock skew.
- Secret disimpan terenkripsi, bukan plaintext.

### 4.2 Matched counter contract

`TotpService.matchCounter()` mengembalikan matched counter atau null:
- Input: secret, supplied code, current time.
- Output: counter yang cocok pada window valid; null jika invalid.
- Application layer harus mengetahui counter yang dikonsumsi.

### 4.3 Atomic counter consumption

Setiap TOTP acceptance (enrollment confirm, login challenge, step-up) harus mengonsumsi counter secara monotonik pada credential yang sama.

Kontrak database:
1. Resolve candidate matched counter dari TOTP service.
2. Dalam transaksi PostgreSQL, lock credential row atau gunakan conditional update.
3. Update hanya jika last_accepted_counter IS NULL atau last_accepted_counter lebih kecil dari matchedCounter.
4. Pastikan tepat satu row berubah.
5. Jika nol row berubah, code sudah pernah digunakan/lebih lama dan request ditolak.
6. Update counter, session/auth level atau step-up timestamp, dan AuditEvent dalam transaction boundary yang sama.

Contoh compare-and-set konseptual: UPDATE mfa_credentials SET last_accepted_counter = matchedCounter WHERE id = credentialId AND revoked_at IS NULL AND verified_at IS NOT NULL AND (last_accepted_counter IS NULL OR last_accepted_counter < matchedCounter). Acceptance hanya sukses jika row count = 1.

Dua request paralel dengan code/time-step yang sama tidak boleh sama-sama berhasil. Counter yang lebih lama tidak boleh diterima setelah counter yang lebih baru. Saat enrollment dikonfirmasi, counter untuk code enrollment juga harus dikonsumsi agar code yang sama tidak dapat langsung dipakai kembali untuk login/step-up.

### 4.4 Counter and credential lifecycle

- Credential revoked tidak dapat diverifikasi.
- Credential replacement tidak boleh membuat dua active TOTP credentials tanpa alasan/policy eksplisit.
- Revoke/replace credential harus mengaudit actor, reason dan target.
- Credential replacement/revocation memicu session revocation sesuai policy.
- Clock source server harus tersinkronisasi; waktu browser tidak dipercaya.

Implementasi tersebut telah merged ke `main` melalui PR #29. `TotpService` mengembalikan matched counter dan melakukan conditional update `last_accepted_counter` pada transaksi PostgreSQL; counter dikonsumsi pada enrollment confirmation, login challenge, dan step-up. PostgreSQL integration suite membuktikan replay counter yang sama hanya dapat dikonsumsi satu kali pada dua koneksi independen; CI #181/#182 lulus.

## 5. Recovery code lifecycle

- Generate 10 recovery codes dengan cryptographically secure random bytes.
- Recovery code hanya ditampilkan sekali setelah enrollment/rotation berhasil.
- Database menyimpan hash code, bukan plaintext.
- Code bersifat single-use; konsumsi dilakukan atomik di PostgreSQL.
- Code lama/used/revoked tidak dapat digunakan kembali.
- Response, log, audit, analytics, error dan telemetry tidak boleh menyimpan recovery code.

### 5.1 Recovery rotation endpoint

Target endpoint: POST /auth/mfa/recovery/rotate.

Requirements:
1. Authenticated full session, bukan MFA_PENDING; route is bound to current user and does not accept a target user ID.
2. Permission self-management dan fresh MFA step-up.
3. Dalam satu transaksi: lock user/credential, revoke seluruh unused recovery codes lama, generate/hash/insert set baru, tulis AuditEvent.
4. Return plaintext codes hanya sekali setelah commit.
5. Jika transaction gagal, set lama tetap valid dan tidak boleh terjadi kondisi tanpa recovery codes.
6. Concurrent rotation requests harus menghasilkan satu hasil valid; request kedua ditolak/retry idempoten.
7. Rotation tidak boleh mengubah TOTP secret atau mematikan MFA.

Main melalui PR #29 menyediakan `POST /auth/mfa/recovery/rotate`, protected by authenticated self-session and fresh TOTP step-up (recovery-code login tidak cukup), dengan `recovery_codes.revoked_at`; set lama direvoke dan set baru dibuat dalam transaksi yang sama. Freshness dikonsumsi setelah rotasi agar request bersamaan berikutnya harus melakukan step-up baru. PostgreSQL concurrency/rollback tests passed in CI #181/#182. Recovery reset oleh Admin (misalnya user kehilangan authenticator dan semua recovery codes) adalah workflow berbeda yang memerlukan verifikasi identitas kuat, dual control/policy, audit dan session revocation.

## 6. Step-up authentication

- Endpoint: POST /auth/mfa/step-up.
- Request berisi TOTP code; response tidak mengembalikan secret.
- Successful step-up menyimpan mfa_verified_at dan mfa_method pada session yang sedang digunakan.
- RequireStepUp(maxAgeSeconds) + StepUpGuard melindungi operasi sensitif.
- Default freshness: 300 detik; nilai harus dibatasi dan tidak boleh dikirim bebas oleh client.
- Step-up freshness harus berasal dari session aktif yang sama; MFA verification pada session lain tidak boleh memenuhi guard.
- Step-up wajib menggunakan anti-replay counter consumption yang sama.
- MFA disabled atau missing/stale freshness pada operation yang mewajibkan step-up harus ditolak.

Minimal operations requiring step-up:
- Role/permission grant, staff disable/suspend, MFA credential revoke/replace/recovery rotation.
- Payment verification.
- Refund approval dan payout.
- Sensitive participant full identity access.
- Restricted Evidence access/disclosure.
- Legal Hold open/close dan retention policy approval.
- Outbox dead-letter replay.
- High-impact publication/export bila policy mengharuskan.

## 7. Origin, CORS, dan CSRF

Semua browser Admin API menggunakan cookie session. Karena itu request mutation wajib memiliki origin protection.

Rules:
1. CORS allowlist berisi exact origins; tidak menggunakan wildcard dengan credentials.
2. Untuk unsafe methods (POST/PUT/PATCH/DELETE), validasi Origin terhadap allowlist.
3. Jika Origin tidak ada, validasi origin dari Referer secara strict; bila keduanya tidak ada, reject cookie-authenticated mutation.
4. Origin malformed, null, non-allowlisted, cross-site, atau mismatch harus ditolak.
5. Login/enrollment/recovery/step-up mutation juga dilindungi terhadap login-CSRF dan origin abuse.
6. GET/HEAD/OPTIONS tidak boleh memiliki side effect.
7. Sec-Fetch-Site dapat menjadi defense-in-depth, bukan pengganti allowlist.
8. X-Forwarded-* hanya dipercaya dari proxy yang dikonfigurasi; jangan menerima arbitrary forwarded host/proto dari internet.
9. Server-to-server worker/provider callback menggunakan workload/provider authentication, bukan pengecualian Origin untuk cookie session.
10. CORS dan Origin validation adalah kontrol berbeda; mengaktifkan CORS tidak otomatis mengamankan CSRF.

Implementasi Origin policy yang telah merged ke main menolak unsafe methods bila Origin tidak exact-match allowlist dan Referer tidak tersedia/tidak valid/di luar allowlist. Helper policy memiliki unit tests untuk allowed, missing, null, malformed, dan untrusted origin. E2E/browser middleware tests masih diperlukan.

## 8. Durable rate limiting

Rate limit harus tetap berlaku ketika ada lebih dari satu API instance. In-memory Map per process tidak memenuhi requirement.

V1 recommendation: PostgreSQL-backed atomic rate-limit buckets (atau adapter durable lain yang disetujui), dengan:
- Bucket key berupa HMAC dari action + normalized account identifier + trusted client IP/session ID; jangan simpan raw email/IP sebagai key. HMAC key terpisah dari MFA encryption key.
- Atomic upsert/conditional update untuk menghindari race.
- Window start, attempt count, blocked-until, created/updated timestamps.
- Cleanup/retention job untuk bucket expired.
- 429 Too Many Requests + Retry-After.
- Generic error response untuk menghindari account enumeration.
- Trusted proxy configuration untuk memperoleh client IP.
- Limit per account dan per IP; jangan hanya per IP atau hanya per email.
- Rate limit failure/DB outage memiliki explicit fail-closed/fail-safe policy per endpoint; auth abuse endpoints tidak boleh diam-diam unlimited.

Required actions:
- Login password.
- TOTP login challenge.
- Recovery code login.
- MFA enrollment verification.
- Step-up.
- Recovery code rotation/reset.
- Public Private Trip Request dan Booking anti-abuse (melalui public abuse policy yang terpisah).

Threshold configurable melalui `RATE_LIMIT_WINDOW_SECONDS` (default 300; batas 60–3600), `RATE_LIMIT_MAX_ATTEMPTS` (default 5; batas 2–50), dan `RATE_LIMIT_BLOCK_SECONDS` (default 300; batas 60–3600). Baseline menghitung semua request per action/account dan per IP, bukan hanya kegagalan; 5 request dalam 5 menit memicu block 5 menit. Tuning deployment harus mempertimbangkan risiko abuse dan legitimate repeated requests. Tidak ada permanent account lockout.

PR #29 telah menambahkan `rate_limit_buckets`, atomic PostgreSQL UPSERT, HMAC scope untuk account dan client IP, 429 + Retry-After, audit event, dan cleanup job; implementasi tersebut sudah berada di main. Login dan seluruh MFA verification/rotation endpoints memanggil limiter. Unit tests mencakup account/IP buckets, fail-closed key configuration, 429/audit, serta StepUpGuard yang menolak recovery-code proof; PostgreSQL integration test memakai dua Prisma clients untuk membuktikan shared counter.

## 9. MFA secret encryption dan key management

Implementasi encryption envelope yang merged ke main menggunakan AES-256-GCM:
- 32-byte key.
- Random 12-byte IV.
- 16-byte authentication tag.
- Ciphertext envelope version v1/v2.
- `MFA_ENCRYPTION_KEY_V1` dan `MFA_ENCRYPTION_KEY_V2` berupa base64 yang masing-masing decode tepat 32 bytes.
- `MFA_ENCRYPTION_ACTIVE_KEY_VERSION` menentukan versi writer; reader mendukung V1 dan V2 selama key terkait tersedia.

Deployment contract:
1. Key dibuat dengan cryptographically secure generator di secret manager/secure deployment environment.
2. Real key tidak boleh masuk Git, .env.example, image layer, logs atau CI artifacts.
3. API startup/readiness gagal untuk konfigurasi key yang invalid ketika MFA feature diaktifkan; tidak ada plaintext fallback.
4. Decryption/authentication failure menolak MFA operation, menghasilkan sanitized audit/security signal, dan tidak mengembalikan ciphertext/secret.
5. Key version tercantum pada ciphertext envelope; encryption key dan data-encryption key tidak boleh di-hardcode.
6. Rotation runbook: provision V2, deploy reader yang mendukung V1+V2, re-encrypt records secara bertahap/transaksional, verify semua row, baru retire V1.
7. Backup/restore harus memastikan key version yang dibutuhkan tersedia selama retention yang sah.
8. Key loss tidak boleh diselesaikan dengan reset plaintext atau bypass MFA; gunakan controlled recovery workflow.

Code mendukung dual-version read dan active-version write, dengan unit test V1→V2. Provisioning via secret manager, batch re-encryption job, restore drill, ownership dan key-loss recovery runbook tetap deployment gates; jangan retire V1 sebelum seluruh ciphertext dire-encrypt dan restore diuji.

## 10. Audit contract

Security events minimum:
- AUTH_LOGIN success/denied.
- AUTH_LOGOUT.
- MFA_ENROLLMENT_STARTED/CONFIRMED/REVOKED.
- MFA_LOGIN_CHALLENGE success/denied/expired.
- MFA_RECOVERY_USED/ROTATED/RESET.
- MFA_STEP_UP success/denied.
- SESSION_REVOKED/REVOKE_ALL.
- RATE_LIMIT_TRIGGERED.
- ORIGIN_VALIDATION_DENIED.
- KEY_DECRYPTION_FAILURE (metadata only).

AuditEvent hanya menyimpan actor, action, entity, outcome, request ID, reason, legal basis/reference dan metadata yang disanitasi. Jangan menyimpan password, TOTP code, recovery code, secret, cookie, token, ciphertext payload, full NIK atau bukti identitas.

Operasi security sensitif harus fail closed bila AuditEvent wajib gagal disimpan.

## 11. API contract

| Method & path | Auth context | Request | Result |
|---|---|---|---|
| POST /auth/login | Public + rate limit + origin policy | email/password | Session cookie; MFA_REQUIRED flag |
| POST /auth/logout | Optional session cookie + origin policy | — | Revoke session + clear cookie |
| GET /auth/me | Full session | — | Minimal user, permissions, MFA state |
| POST /auth/mfa/enroll | Full session; self-management | — | credentialId, secret, otpauthUrl sekali tampil |
| POST /auth/mfa/enroll/verify | Full session; self-management + rate limit | credentialId, code | Enable MFA + recovery codes sekali tampil |
| POST /auth/mfa/verify | MFA_PENDING + rate limit | code | Promote challenge session to full session |
| POST /auth/mfa/recovery | MFA_PENDING + rate limit | recovery code | Promote challenge session to full session |
| POST /auth/mfa/step-up | Full session + rate limit | code | Refresh current session MFA freshness |
| POST /auth/mfa/recovery/rotate | Full session + fresh step-up (300s) + rate limit | — | New recovery codes once; old unused codes revoked |

Recovery rotation tersedia pada main sejak PR #29; endpoint dibatasi ke current-user self scope dan fresh TOTP step-up.

## 12. Required PostgreSQL and security tests

- TOTP valid/invalid/window boundaries.
- Same TOTP counter replay sequentially.
- Same TOTP counter replay concurrently across two DB connections; exactly one success.
- Older counter rejected after newer counter accepted.
- Enrollment verification consumes its counter.
- Login challenge expiry at boundary and after expiry.
- MFA_PENDING denied by every normal Admin route.
- MFA_PENDING allowed only on challenge endpoints.
- Recovery code single-use sequential and concurrent.
- Recovery rotation atomic; old codes invalid; new codes single-use; failed transaction preserves previous set.
- Step-up freshness bound to current session and expires exactly at policy boundary.
- User suspend/disable/MFA replace revokes sessions.
- Origin allowed/denied/missing/malformed/Referer fallback matrix.
- Durable rate limit shared across multiple API instances and race-safe.
- 429 Retry-After and account enumeration resistance.
- Missing/invalid/wrong-version encryption key behavior.
- V1→V2 key rotation and restore compatibility.
- Cookie flags production/non-production.
- Audit redaction and fail-closed behavior.
- Session revocation and logout idempotency.

Mocks/unit tests alone do not satisfy replay, recovery concurrency, session revocation, durable rate limiting, transaction rollback, or challenge expiry requirements. PostgreSQL-backed tests now cover TOTP replay, recovery rotation/single-use/rollback, challenge expiry, MFA_PENDING isolation, and shared rate limits. Full NestJS/browser E2E, broader session revocation lifecycle, and operational restore drills remain.

## 13. Security implementation merge gate

Historical merge gate for the replacement security PR — **completed and merged to main via PR #29**. The following checks were closed before merge:

1. TOTP matched-counter atomic consumption implemented in enrollment/login/step-up; PostgreSQL concurrency suite must pass with exactly-one success.
2. MFA_PENDING challenge expiry and normal-session isolation proven by PostgreSQL service tests; full NestJS/browser E2E remains a production gate.
3. Origin/Referer missing-origin mutation bypass fixed and middleware/browser integration tests pass.
4. Durable rate limiting implemented for login/MFA/recovery/step-up; shared-counter PostgreSQL multi-client integration test passes in CI #181.
5. Recovery code rotation/revocation endpoint implemented with atomic revoke/replace, single-use concurrency and audit-failure rollback tests; CI #181 passes.
6. PostgreSQL lifecycle/concurrency/security tests pass.
7. Encryption key V1/V2 reader/writer and transition unit-tested; deployment must exercise re-encryption/restore before retiring V1.
8. Unused `sessions_pending_challenge_expiry_idx` removed. Durable rate-limit expiry index is intentional and used by cleanup job. Historical catalog assertions: pre-SG-001 baseline had 96 tables/38 operational indexes; PR #40 temporarily brought the then-current main baseline to 99 tables/41 operational indexes (PR CI #47816998631 and main push CI #47817463800). These are historical checkpoints, not current main counts. After SG-008 PR #46 and SG-003 scope migration PR #61, current main has 100 tables/models, 876 scalar columns, 8 migrations, 187 foreign keys (33 composite), 122 non-primary unique indexes (25 partial/expression), 48 operational indexes, 198 CHECK constraints, and 53 triggers. Latest full successful main validation for that schema baseline was CI #47932644722; later commits in this audit are documentation-only.
9. Docs, traceability, API contract and security status are updated in the same PR.
10. Full CI and main CI green.

## 14. Open deployment/policy decisions

- Whether MFA enrollment is mandatory for every Admin or only privileged roles/actions.
- Session TTL and step-up freshness per NUN risk policy.
- Exact rate-limit thresholds and trusted proxy topology.
- Key manager/secret manager provider and break-glass rotation ownership.
- Recovery reset identity verification and dual-control requirement.
- MFA challenge delivery/notification policy (TOTP remains local authenticator).


SG-005 durable PostgreSQL rate limiting and SG-006 unused MFA challenge-expiry index decision are resolved on main via PR #29. They remain recorded as historical schema-gap decisions in [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md), not as pending implementation work.
