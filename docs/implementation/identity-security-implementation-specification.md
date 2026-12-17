# Spesifikasi Implementasi Identitas dan Keamanan V1

> Status: kontrak keamanan untuk implementasi Identity & Access. IAM-014 role catalog/assignment dan First Owner bootstrap sudah tersedia pada `main` setelah PR #137 di-merge. Dokumen ini memisahkan runtime yang sudah tersedia, persyaratan yang belum dipenuhi, serta gerbang deployment/production. Tidak ada klaim bahwa MFA/security foundation sudah siap produksi.

## 1. Tujuan dan batas

Identity & Access bertanggung jawab atas login, session, logout, MFA TOTP enrollment/login challenge/recovery/step-up, staff lifecycle, role/permission grants, session revocation, authentication context, dan security audit.

Domain lain tidak boleh membaca password hash, session token, MFA secret, recovery code, atau menulis tabel Identity secara langsung. Mereka menggunakan AuthenticatedUser, permission policy, RequireStepUp, dan application interfaces milik Identity.

## 2. Status implementasi saat ini

- Main memiliki fondasi Identity/Access awal, session authentication, user/role/permission relations dan AuditEvent.
- CI PR #29 run #181 dan CI `main` run #182 berhasil: Prisma validation/client generation, PostgreSQL 18.7 migrations/catalog assertions, lint, typecheck, tests, dan build.
- Main sekarang memiliki matched TOTP counter + conditional update atomik, strict Origin/Referer middleware, PostgreSQL durable rate limit, recovery rotation, dan versioned encryption key reader/writer.
- PostgreSQL integration suite membuktikan TOTP replay hanya satu sukses lintas dua koneksi, MFA_PENDING isolation, expired challenge, recovery rotation/single-use/rollback, dan shared rate limit lintas dua Prisma clients. Origin middleware policy dan Express middleware juga memiliki unit tests.
- PR #131 telah merged ke `main` dan menambahkan runtime invitation create/resend/revoke/accept serta password reset request/confirm. Mutasi Admin memakai `identity.user.invite`, fresh TOTP step-up, session-bound `X-CSRF-Token`, reason, Idempotency-Key, rate limit, dan AuditEvent transaksional. Login, `GET /auth/me`, dan MFA challenge success/recovery menerbitkan atau memperbarui CSRF token HMAC yang terikat pada nama cookie + session secret; keberhasilan MFA juga merotasi session token. Token dibandingkan constant-time dan tidak disimpan di DB.
- IAM-014 role catalog/assignment read dan grant/revoke role `ADMIN` dengan delegation ceiling, self-target denial, fresh TOTP step-up 300 detik, reason, Idempotency-Key, dan AuditEvent atomik, serta First Owner bootstrap command satu kali dengan fixed OWNER grant dan encrypted invitation Outbox telah tersedia pada `main` setelah PR #137 di-merge. Bootstrap production tetap deployment procedure. Effective permissions dibaca langsung dari database pada setiap autentikasi request, sehingga V1 tidak memperkenalkan permission cache/invalidation layer.
- Token invitation/reset berasal dari 32 random bytes; database hanya menyimpan SHA-256 digest. Invitation acceptance mengikat User/email, mengonsumsi token satu kali, mengaktifkan akun, menetapkan password, dan memverifikasi email dalam satu transaksi. Password reset generik untuk mencegah enumerasi; konfirmasi mengubah password, mengonsumsi token, mencabut semua session termasuk MFA_PENDING, dan mengaudit dalam satu transaksi. MFA credential tetap dipertahankan.
- Delivery email menggunakan encrypted AES-256-GCM envelope (key version v1/v2) di Outbox; payload Outbox tidak memuat token plaintext. Worker mengirim ke adapter HTTPS provider-neutral, memakai idempotency key Outbox, menolak redirect, dan melakukan retry eksponensial hingga dead-letter. Saat pesan superseded oleh resend/revoke/reset baru, queued delivery dibatalkan dan worker memeriksa kembali token aktif sebelum mengirim. Payload Outbox bersifat immutable; envelope tetap terenkripsi dan token tidak pernah disimpan plaintext. Token memiliki TTL pendek, sedangkan retensi ciphertext mengikuti kebijakan retensi Outbox dan pengelolaan/rotasi kunci.
- Konfigurasi CSRF: `CSRF_HMAC_KEY` (base64 32-byte secret per installation). Login, `GET /auth/me`, serta MFA verify/recovery menerbitkan atau memperbarui token; cookie-backed mutation di Identity/MFA wajib mengirim `X-CSRF-Token`. Response token memakai `Cache-Control: no-store` dan `Vary: Cookie, Origin`. Konfigurasi delivery: `IDENTITY_DELIVERY_ENCRYPTION_KEY_V1`, `IDENTITY_DELIVERY_ENCRYPTION_KEY_V2`, `IDENTITY_DELIVERY_ACTIVE_KEY_VERSION`, `IDENTITY_EMAIL_DELIVERY_URL`, dan `IDENTITY_EMAIL_DELIVERY_API_KEY`. Di production, create/resend invitation dan reset request fail-closed sebelum mutasi bila endpoint/API key belum tersedia; worker berhenti dan pesan yang sudah terlanjur queued tetap terenkripsi berstatus pending. Di non-production worker dapat dijeda untuk pengujian. Pengiriman aktual hanya diklaim setelah provider endpoint dikonfigurasi.
- Invitation TTL default 72 jam (konfigurasi 1–168 jam); reset token default 15 menit (konfigurasi 5–60 menit); password baru 12–128 karakter. Endpoint publik menggunakan durable rate limit, Origin policy global, dan Cache-Control no-store.
- PR #131 merged dengan exact-head CI #48992834489 SUCCESS pada `0df80f4c482fef7e632d45031faf8824f392a299`; post-merge CI #48993046908 juga SUCCESS pada main commit `1b1eae5d6ad0b97d53106c0ce98eee5159ed441a`. Pipeline memvalidasi migration PostgreSQL, schema catalog, behavior tests, concurrency/rollback, delivery adapter, Rush lint, typecheck, build, dan seluruh test. Bootstrap Owner tetap merupakan deployment command terpisah, bukan endpoint public/admin invitation.
- Full browser/E2E route verification, session revocation lifecycle tambahan, deployment secret runbook, dan restore/key rotation drill tetap production hardening gates.

## 3. Kontrak sesi dan cookie

### 3.1 Session token

- Generate token dengan cryptographically secure random bytes; token tidak boleh berasal dari user ID, timestamp, email, atau booking reference.
- Database menyimpan hash token (token_hash), bukan token plaintext.
- Token tidak boleh muncul pada logs, AuditEvent, response body, error, Outbox payload atau analytics.
- Session memiliki expires_at, revoked_at, user ownership, dan auth level; session MFA_PENDING juga termasuk session yang harus dicabut.
- Logout/revocation idempoten; session revoked tidak dapat digunakan kembali.
- Setiap autentikasi request memeriksa status User terkini dan revoked_at session; cache tidak boleh membuat status lama tetap berlaku.
- Transisi ACTIVE→SUSPENDED/DISABLED dan pencabutan seluruh session (termasuk MFA_PENDING) dilakukan dalam satu transaksi bersama AuditEvent. Jika audit gagal, transisi dibatalkan.
- Reactivation SUSPENDED→ACTIVE tidak menghidupkan session lama; user harus login kembali dan menyelesaikan MFA sesuai policy.
- User SUSPENDED/DISABLED tidak boleh login, menyelesaikan MFA_PENDING, atau memakai session aktif.
- Setiap session revoke/revoke-all, password reset/change, MFA credential lifecycle, recovery-code consume/rotate, accepted TOTP counter, User status transition, RBAC grant/revoke, Owner bootstrap, dan break-glass event wajib menghasilkan AuditEvent sesuai kontrak aksi sensitif. Mutasi database dan AuditEvent tetap atomik bila keduanya merupakan satu use case. AuditEvent pada database aktif adalah audit operasional, bukan journal independen lintas snapshot.
- V1 tidak menggunakan Recovery Control Journal independen dan tidak menjanjikan replay otomatis atas mutasi keamanan setelah restore point. Setelah restore, seluruh session hasil snapshot dianggap tidak tepercaya dan harus diinvalidasi sebelum autentikasi dibuka. Owner, akun privileged, status User, RBAC, MFA, dan recovery credential harus diverifikasi melalui sumber operasional tepercaya; bila tidak dapat dipastikan, akses privileged tetap ditolak sampai prosedur pemulihan deployment menyelesaikan verifikasi/reset/re-enrollment. Tidak ada default password atau MFA bypass.

### 3.2 Cookie

Kontrak produksi:
- Nama cookie host-only __Host-zc_admin_session.
- Secure, HttpOnly, SameSite=Lax, Path=/, tanpa Domain.
- Jangan menyimpan session token pada localStorage/sessionStorage.
- Development boleh memakai nama cookie non-__Host- dan tanpa Secure hanya pada localhost.
- Cookie dibersihkan saat logout, session invalid, expiry, atau revocation.
- Response auth/session wajib Cache-Control: no-store.

Replacement branch memakai __Host-zc_admin_session untuk production dan zc_admin_session untuk non-production. SESSION_TTL_SECONDS default 28.800 detik dan dibatasi 900–604.800 detik.

### 3.3 Challenge session MFA_PENDING

- Login dengan akun MFA-enabled menghasilkan session ber-auth-level MFA_PENDING; bukan full Admin session.
- MFA_CHALLENGE_TTL_SECONDS default 300 detik, konfigurasi dibatasi 60–900 detik.
- challenge_expires_at adalah batas waktu independen dari sessions.expires_at.
- Session MFA_PENDING hanya boleh digunakan oleh endpoint challenge yang eksplisit: TOTP verify atau recovery verify.
- Semua Admin endpoint biasa wajib menolak MFA_PENDING, walaupun cookie/session belum expired.
- Challenge tidak boleh diperpanjang oleh aktivitas request.
- Challenge expired harus ditolak server-side; revoke session/clear cookie sesuai lifecycle.
- Challenge tidak boleh mengembalikan permission list atau data Admin sebelum MFA selesai.

PR #29 menambahkan challenge expiry field dan query checks pada challenge service; CI #181/#182 lulus. PostgreSQL integration test membuktikan MFA_PENDING ditolak oleh normal authentication dan expired challenge tidak dapat dipromosikan.

## 4. Verifikasi TOTP dan anti-replay

### 4.1 Parameter TOTP

Baseline TOTP yang dibawa dari implementasi awal:
- Secret 160-bit random.
- 6 digit.
- Period 30 detik.
- SHA-1 untuk interoperabilitas authenticator umum.
- Window ±1 time step untuk toleransi clock skew.
- Secret disimpan terenkripsi, bukan plaintext.

### 4.2 Kontrak counter yang cocok

`TotpService.matchCounter()` mengembalikan matched counter atau null:
- Input: secret, supplied code, current time.
- Output: counter yang cocok pada window valid; null jika invalid.
- Application layer harus mengetahui counter yang dikonsumsi.

### 4.3 Konsumsi counter secara atomik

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

### 4.4 Lifecycle counter dan credential

- Credential revoked tidak dapat diverifikasi.
- Credential replacement tidak boleh membuat dua active TOTP credentials tanpa alasan/policy eksplisit.
- Revoke/replace credential harus mengaudit actor, reason dan target.
- Credential replacement/revocation memicu session revocation sesuai policy.
- Clock source server harus tersinkronisasi; waktu browser tidak dipercaya.

Implementasi tersebut telah merged ke `main` melalui PR #29. `TotpService` mengembalikan matched counter dan melakukan conditional update `last_accepted_counter` pada transaksi PostgreSQL; counter dikonsumsi pada enrollment confirmation, login challenge, dan step-up. PostgreSQL integration suite membuktikan replay counter yang sama hanya dapat dikonsumsi satu kali pada dua koneksi independen; CI #181/#182 lulus.

## 5. Lifecycle recovery code

- Generate 10 recovery codes dengan cryptographically secure random bytes.
- Recovery code hanya ditampilkan sekali setelah enrollment/rotation berhasil.
- Database menyimpan hash code, bukan plaintext.
- Code bersifat single-use; konsumsi dilakukan atomik di PostgreSQL.
- Code lama/used/revoked tidak dapat digunakan kembali.
- Response, log, audit, analytics, error dan telemetry tidak boleh menyimpan recovery code.

### 5.1 Recovery rotation endpoint

Target endpoint: POST /auth/mfa/recovery/rotate.

Requirements:
1. Sesi penuh yang terautentikasi, bukan MFA_PENDING; route terikat pada user saat ini dan tidak menerima target user ID.
2. Current-user full-session ownership (bukan staff RBAC permission) dan fresh MFA step-up dari session yang sama.
3. Dalam satu transaksi: lock user/credential, revoke seluruh unused recovery codes lama, generate/hash/insert set baru, tulis AuditEvent.
4. Return plaintext codes hanya sekali setelah commit.
5. Jika transaction gagal, set lama tetap valid dan tidak boleh terjadi kondisi tanpa recovery codes.
6. Concurrent rotation requests harus menghasilkan satu hasil valid; request kedua ditolak/retry idempoten.
7. Rotation tidak boleh mengubah TOTP secret atau mematikan MFA.

Main melalui PR #29 menyediakan `POST /auth/mfa/recovery/rotate`, protected by authenticated self-session and fresh TOTP step-up (recovery-code login tidak cukup), dengan `recovery_codes.revoked_at`; set lama direvoke dan set baru dibuat dalam transaksi yang sama. Freshness dikonsumsi setelah rotasi agar request bersamaan berikutnya harus melakukan step-up baru. PostgreSQL concurrency/rollback tests passed in CI #181/#182. Recovery reset oleh Admin (misalnya user kehilangan authenticator dan semua recovery codes) adalah workflow berbeda yang memerlukan verifikasi identitas kuat, dual control/policy, audit dan session revocation.

## 6. Autentikasi step-up

- Endpoint: POST /auth/mfa/step-up.
- Request berisi TOTP code; response tidak mengembalikan secret.
- Successful step-up menyimpan mfa_verified_at dan mfa_method pada session yang sedang digunakan.
- RequireStepUp(maxAgeSeconds) + StepUpGuard melindungi operasi sensitif.
- Default freshness: 300 detik; nilai harus dibatasi dan tidak boleh dikirim bebas oleh client.
- Step-up freshness harus berasal dari session aktif yang sama; MFA verification pada session lain tidak boleh memenuhi guard.
- Step-up wajib menggunakan anti-replay counter consumption yang sama.
- MFA disabled atau missing/stale freshness pada operation yang mewajibkan step-up harus ditolak.

Minimal operations requiring step-up:
- Role grant/revoke and staff disable/suspend.
- Recovery-code rotation for the current user requires same-session fresh TOTP step-up. MFA credential revoke/replace is not a V1 Admin operation; it remains blocked until the independent policy gate in §11.3 is approved.
- Payment verification.
- Refund approval dan payout.
- Sensitive participant full identity access (`participant.identity.read_full`). Privacy access fulfillment yang mencakup full identity mewarisi permission dan fresh step-up ini.
- Privacy erasure review (`participant.privacy.erasure.review`) memerlukan fresh same-session TOTP step-up, reason, verified request reference, scoped dependency/Legal Hold review, dan AuditEvent; review tidak mengeksekusi deletion atau mengubah RetentionAssignment.
- Restricted Evidence access/disclosure hanya bila capability generik tersebut diaktifkan oleh policy instalasi; tidak menjadi kebutuhan checkout NUN V1.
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
9. Origin/CSRF policy berlaku pada browser route yang memakai cookie session atau public capability. Provider callback machine-to-machine tidak memakai cookie dan tidak memerlukan Origin/Referer; route tersebut hanya boleh dikecualikan melalui explicit route classification/allowlist dan wajib menjalankan provider signature authentication sebelum durable acceptance. Jangan membuat broad/global bypass.
10. CORS dan Origin validation adalah kontrol berbeda; mengaktifkan CORS tidak otomatis mengamankan CSRF.

Implementasi Origin policy yang telah merged ke main membandingkan Origin dengan daftar konfigurasi secara exact; jika Origin tidak ada, middleware memakai origin hasil parse Referer. Helper policy tests mencakup origin diizinkan, safe method tanpa header, Referer fallback, header hilang, nilai `null`, malformed Referer, origin tidak tepercaya, dan tidak fallback saat Origin yang diberikan tidak valid. Middleware tests mencakup allowlisted Origin, header hilang, serta Origin tidak tepercaya meskipun Referer allowlisted. `main.ts` hanya mewajibkan `CORS_ORIGINS` tidak kosong pada production; source belum memvalidasi bahwa setiap entry adalah origin web yang konkret. Karena itu konfigurasi deployment harus mengecualikan nilai `null`, wildcard, dan entry yang malformed. E2E/browser middleware tests masih diperlukan.

Kontrak CSRF V1 untuk cookie-authenticated browser mutation mewajibkan synchronizer token `X-CSRF-Token` yang terikat pada session/capability cookie, bersama exact Origin validation dan strict Referer fallback hanya bila header Origin tidak ada. Token tidak boleh ditempatkan di URL/body/query/log/analytics; response token menggunakan `Cache-Control: no-store` + `Vary: Cookie, Origin`; token dibandingkan constant-time. Jika Origin hadir tetapi malformed/null/non-allowlisted, request ditolak walaupun Referer tampak valid. Jika Origin dan Referer sama-sama tidak ada, request ditolak.

**Token issuance/recovery contract:** token opaque dihitung server dengan HMAC-SHA-256 menggunakan key khusus CSRF per instalasi atas nama cookie + raw cookie secret; key tidak dibagikan dengan encryption/provider secret. Token tidak disimpan plaintext dan tidak dapat dipakai tanpa cookie authority yang cocok. Token tetap konsisten untuk cookie yang sama agar beberapa tab tidak saling membatalkan; rotasi/revocation cookie otomatis membuat token lama tidak valid.

- Admin login adalah origin-only bootstrap karena tidak memiliki session cookie sebelumnya. `POST /auth/login` mengembalikan `csrfToken` no-store yang terikat pada cookie session baru, termasuk `MFA_PENDING`. `POST /auth/mfa/verify` dan `/auth/mfa/recovery` wajib memakai token challenge; response sukses merotasi/mempromosikan cookie session dan mengembalikan token baru. `GET /auth/me` mengembalikan token aktif no-store agar frontend dapat pulih setelah reload. Seluruh unsafe Admin session mutations memakai header tersebut.
- Open Trip checkout: `POST /public/checkout/contexts` adalah origin-only bootstrap ketika belum ada cookie context; response mengembalikan token yang terikat pada cookie context. `POST /public/bookings` wajib memakai token tersebut.
- Private Trip: `POST /public/private-trip-requests` adalah origin-only bootstrap; response dan `GET /public/private-trip-requests/current` mengembalikan token no-store yang terikat pada `PublicPrivateTripRequestAccessGrant`. Checkout-context creation untuk Offer, accept, dan decline memakai token Request grant; accept juga memerlukan checkout context cookie yang terikat pada Offer. Setelah conversion, Request grant dicabut dan Booking grant V1 hanya read-only.
- Invitation acceptance dan password reset request/confirm tidak memiliki cookie session; gunakan exact Origin/Referer, one-time operation-bound token, rate limit, dan no-store, bukan synchronizer token.

Login, logout, MFA enrollment/challenge, recovery, dan step-up tetap dilindungi terhadap login-CSRF sesuai kontrol yang dipasang pada masing-masing route. CORS bukan CSRF defense; `Sec-Fetch-Site` dan `SameSite=Lax` hanya defense-in-depth. Tidak ada global CSRF `APP_GUARD` pada `AppModule`. `main` menyediakan `CsrfGuard` eksplisit pada route Identity/MFA berbasis cookie, IAM-014 role grant/revoke, Finance Reconciliation, RefundPayoutException, CMS Page, Team Directory, serta CMS/Catalog Media. HTTP integration tests CMS Page/Team Directory dan CMS Media membuktikan penolakan token hilang serta penerimaan token valid pada jalur yang diuji; Catalog Media belum memiliki test HTTP khusus. Route-level token behavior IAM-014, Finance Reconciliation, dan RefundPayoutException masih perlu dibuktikan. Invitation acceptance/password reset tidak memakai cookie session dan mengandalkan Origin global serta token operasi. `main.ts` memasang Origin middleware global untuk semua unsafe methods. CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException tidak memasang `CsrfGuard`; Origin middleware memberi mitigasi cross-origin, tetapi route tersebut belum memenuhi kontrak synchronizer-token. Pemeriksaan source tidak membuktikan bypass cross-origin; ini adalah control coverage gap, bukan kerentanan CSRF terkonfirmasi. Booking/checkout belum memiliki runtime pada `main`. Matriks route dan test ada pada [Kontrak Autentikasi dan Otorisasi Admin API](../api/authentication-and-authorization.md). Cakupan route lengkap dan browser E2E tetap menjadi gerbang production.

Trusted proxy contract: aplikasi hanya mempercayai forwarded headers dari proxy ingress yang secara eksplisit dikonfigurasi melalui canonical `TRUST_PROXY`. Default `0` berarti tidak mempercayai forwarded headers. Nilai boolean `true` dilarang. Proxy edge menghapus header forwarded dari client dan menulis ulang nilai tepercaya; jalur langsung ke aplikasi diblokir. `request.ip`, secure-scheme, host, redirect, cookie/security decisions, dan rate-limit IP scope tidak boleh dipengaruhi header spoofed dari internet. Host/origin tetap dibandingkan dengan allowlist konfigurasi instalasi.

Route classification: middleware Origin saat ini dipasang global pada `main` dan menolak unsafe request tanpa Origin/Referer. Belum ada provider callback route pada `main`. Sebelum Midtrans callback diimplementasikan, refactor middleware agar browser cookie/capability routes tetap diwajibkan Origin + CSRF, sedangkan hanya exact machine-to-machine callback route yang terdaftar dikecualikan dari browser-origin check dan langsung diwajibkan provider signature/merchant/environment authentication. Callback tidak boleh memiliki cookie session, tidak boleh memakai CORS credential, dan tidak boleh mengakses Admin guard. Invalid signature tetap ditolak walaupun route termasuk allowlist callback. Jangan mengecualikan semua `/webhooks/*` atau semua POST.

Workload auth V1 mengikuti batas modular monolith: worker in-process memakai satu principal `SYSTEM_WORKER` internal stabil per instalasi yang hanya dibuat oleh trusted application bootstrap. Setiap handler/job type tetap dibatasi capability dan resource scope; caller tidak dapat memasok principal melalui header/body/queue payload. Media Runtime mempertahankan database capability roles sempit yang ditegakkan SQL grants/triggers untuk scanner, variant processor, delivery manager, public delivery, cleanup, dan cache invalidation provider-only; ini adalah pembatasan mutasi DB, bukan deployment worker/service terpisah. `media_retention_manager` hanya untuk provisioning assignment retensi yang disetujui. Jangan membuat service account, signed token, mTLS, atau role DB per kelas untuk worker generik lain tanpa kebutuhan privilege yang nyata. Jika kelak worker dipisah menjadi proses/service deployment independen, setiap batas proses tersebut wajib memiliki principal/credential sendiri dengan installation binding dan validasi issuer/audience/expiry atau peer identity mTLS. Audit `actor_reference` hanya merekam principal internal yang dibuat trusted bootstrap. Provider callback tetap memakai adapter identity dan signature/provider authentication, bukan workload token Admin atau pengecualian cookie/Origin.

### Trusted proxy, cookie CSRF, dan request-origin boundary

- TRUST_PROXY adalah satu-satunya konfigurasi runtime yang didukung untuk Express/Nest proxy trust. Nilainya harus berupa exact hop count atau explicit trusted proxy CIDR set; default 0. TRUSTED_PROXY_HOPS bukan alias yang didukung dan harus ditolak oleh deployment config validation. Main saat ini hanya membaca TRUST_PROXY; hard-fail validation untuk nilai malformed/boolean true, wildcard, dan trust-all masih merupakan deployment/runtime hardening gate.
- Edge proxy wajib menghapus client-supplied Forwarded/X-Forwarded-* lalu menulis ulang nilai canonical. App hanya menerima forwarded host/proto/client IP dari peer proxy yang berada pada trust set; canonical public host berasal dari konfigurasi instalasi, bukan Host/forwarded host request.
- Origin/Referer exact allowlist tetap wajib untuk unsafe cookie-authenticated methods. Browser cookie mutation juga wajib menggunakan synchronizer CSRF token yang terikat pada session aktif (tidak di URL; response Cache-Control: no-store; perbandingan constant-time). Missing/mismatch token ditolak. SameSite cookie dan Sec-Fetch-Site hanya defense-in-depth. Login, logout, enrollment, recovery, dan step-up memiliki perlindungan login-CSRF yang setara.
- Public Booking/PrivateTripRequest cookie-capability mutation juga memerlukan token yang terikat capability, ditambah Origin validation. Tidak ada pengecualian hanya karena endpoint tidak memakai akun customer.
- GET/HEAD/OPTIONS tidak boleh mengubah state. Callback provider tidak menerima cookie session dan tidak boleh melewati provider authentication melalui pengecualian Origin.

## 8. Rate limiting durable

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

## 9. Enkripsi secret MFA dan manajemen key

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
9. V1 tidak memiliki signing key khusus RCJ. Backup encryption key dan MFA encryption key tetap memiliki tujuan, custody, versioning, rotation, serta recovery procedure terpisah; key loss tidak boleh diselesaikan dengan plaintext fallback atau MFA bypass.

Code mendukung dual-version read dan active-version write, dengan unit test V1→V2. Provisioning via secret manager, batch re-encryption job, restore drill, ownership dan key-loss recovery runbook tetap deployment gates; jangan retire V1 sebelum seluruh ciphertext dire-encrypt dan restore diuji.

## 10. Kontrak audit

### 10.1 Aktor dan envelope AuditEvent

Setiap AuditEvent wajib memiliki klasifikasi aktor eksplisit:
- `HUMAN`: actor_user_id wajib menunjuk User yang melakukan aksi.
- `SYSTEM_WORKER`: actor_user_id NULL; actor_reference wajib berisi workload identity stabil yang di-allowlist.
- `PROVIDER`: actor_user_id NULL; actor_reference wajib berisi adapter/provider identity yang tervalidasi; jangan memakai nama/header mentah dari callback.
- `BOOTSTRAP`: actor_user_id NULL; actor_reference wajib berisi deployment/migration execution identity yang stabil.

`actor_user_id` dan `actor_reference` tidak boleh saling menggantikan untuk HUMAN; non-human actor tidak boleh dibuat sebagai User palsu. Setiap event mencatat action code, entity target, optional subject, outcome, created_at, dan request_id bila tersedia. Request ID berasal dari server; worker event yang tidak memiliki HTTP request harus membawa correlation/request ID job yang stabil. Jangan menyalin raw credential atau provider payload ke reference.

### 10.2 Event taxonomy dan payload allowlist

Event minimum mencakup:
- Authentication/session/MFA/password: AUTH_LOGIN, AUTH_LOGOUT, PASSWORD_RESET_REQUESTED, PASSWORD_RESET_COMPLETED, PASSWORD_RESET_DENIED, PASSWORD_CHANGED, MFA_ENROLLMENT_*, MFA_LOGIN_CHALLENGE, MFA_RECOVERY_*, MFA_STEP_UP, SESSION_REVOKED, SESSION_REVOKE_ALL, RATE_LIMIT_TRIGGERED, ORIGIN_VALIDATION_DENIED, KEY_DECRYPTION_FAILURE.
- Staff lifecycle: USER_INVITED, USER_INVITATION_RESENT, USER_INVITATION_REVOKED, USER_ACTIVATED, USER_SUSPENDED, USER_REACTIVATED, USER_DISABLED.
- RBAC: USER_ROLE_GRANTED, USER_ROLE_REVOKED. Perubahan katalog `roles`/`permissions`/`role_permissions` hanya melalui versioned ZiroCraft deployment seed/migration dan dicatat sebagai BOOTSTRAP event, bukan endpoint Admin NUN.
- Finance: FINANCE_EXPENSE_CREATED, FINANCE_EXPENSE_VOIDED, FINANCE_ADJUSTMENT_CREATED, FINANCE_ADJUSTMENT_REVERSED, FINANCE_RECONCILIATION_CREATED, FINANCE_RECONCILIATION_REVERSED, FINANCE_REPORT_EXPORT_REQUESTED, FINANCE_REPORT_EXPORT_APPROVED, FINANCE_REPORT_EXPORT_SUCCEEDED, FINANCE_REPORT_EXPORT_FAILED, FINANCE_REPORT_DOWNLOADED.

Untuk RBAC, event grant/revoke harus mengidentifikasi target User sebagai subject dan role code sebagai allowlisted metadata; before/after snapshot hanya memuat role code dan effective permission codes yang relevan. Untuk Finance, catat entity ID, currency/amount bila memang diperlukan untuk audit tindakan uang, reason, idempotency reference, dan status; jangan menyalin NIK, evidence bytes, bank credentials, payment provider secrets, atau seluruh request/response.

### 10.3 Integritas dan redaksi

- AuditEvent append-only; tidak ada Admin endpoint create/update/delete. Aplikasi menulis melalui AuditRecordPort.
- Operasi sensitif yang mensyaratkan audit harus menulis event pada transaction boundary yang sama dengan mutasi bisnis; kegagalan insert audit membatalkan mutasi (fail closed).
- DENIED/FAILED attempt yang tidak mengubah state tetap dicatat setelah keputusan penolakan bila audit policy mewajibkan; kegagalan audit tidak boleh mengubah denial menjadi allow.
- `before_data`, `after_data`, dan `metadata` memakai schema/allowlist per action, batas ukuran/depth, dan redaction denylist. Default tidak menyimpan full entity snapshot.
- Dilarang menyimpan password/hash, TOTP/recovery code, session/cookie/token, MFA ciphertext, secret/key, full NIK, PII peserta, evidence binary, upload URL, storage key, atau raw provider payload.
- Audit read memerlukan `audit.read`, filter allowlist, pagination terbatas, dan response tersanitasi. AuditEvent tidak boleh dapat diubah melalui endpoint audit read.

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

## 11. Kontrak API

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
| POST /auth/password/reset/request | Public + rate limit + origin policy | `email` | Generic accepted response; sends short-lived reset token only for eligible verified ACTIVE user |
| POST /auth/password/reset/confirm | Public + rate limit + origin policy | `token`, `newPassword` | Consume reset token once; update password; revoke all sessions; no automatic login |
| POST /auth/password/change | Full session + current password + fresh TOTP step-up when MFA enabled | `currentPassword`, `newPassword`, `Idempotency-Key` | Change own password; revoke all sessions; clear current cookie |
| Bootstrap command (no HTTP route) | Authorized ZiroCraft deployment identity | installation reference, target Owner email, operation reference | One-time first Owner invitation + fixed Owner grant + BOOTSTRAP AuditEvent |
| GET /admin/roles | Full session + `identity.role.read` | Allowlisted filters/pagination | Role catalog and effective permission-code definitions; no secrets |
| GET /admin/users/{userId}/roles | Full session + `identity.role.read` | User scope | Current role grants and safe assignment metadata |
| POST /admin/users/{userId}/roles/{roleCode}/grant | Full session + `identity.role.manage` + fresh step-up (300s) | `reason`, `Idempotency-Key` | Grant existing delegable role; AuditEvent; idempotent |
| POST /admin/users/{userId}/roles/{roleCode}/revoke | Full session + `identity.role.manage` + fresh step-up (300s) | `reason`, `Idempotency-Key` | Revoke current role grant; AuditEvent; idempotent |
| GET /admin/users | Full session + `identity.user.read` | Allowlisted filters/pagination | Minimal staff directory; no credential/session secrets |
| POST /admin/users/invitations | Full session + `identity.user.invite` + fresh step-up | `email`, `displayName?`, `reason`, `Idempotency-Key` | Create INVITED user + one-time invitation; role grant handled separately |
| POST /admin/users/{userId}/invitations/resend | Full session + `identity.user.invite` + fresh step-up | `reason`, `Idempotency-Key` | Revoke prior outstanding invitation and issue replacement |
| POST /admin/users/{userId}/invitations/revoke | Full session + `identity.user.invite` + fresh step-up | `reason`, `Idempotency-Key` | Revoke outstanding invitation |
| POST /auth/invitations/accept | Public + rate limit + origin policy | `token`, `password` | Consume valid invitation once; set password and activate User |
| POST /admin/users/{userId}/suspend | Full session + `identity.user.manage` + fresh step-up | `reason`, `Idempotency-Key` | SUSPENDED + revoke all sessions atomically |
| POST /admin/users/{userId}/reactivate | Full session + `identity.user.manage` + fresh step-up | `reason`, `Idempotency-Key` | SUSPENDED→ACTIVE; no session restoration |
| POST /admin/users/{userId}/disable | Full session + `identity.user.manage` + fresh step-up | `reason`, `Idempotency-Key` | ACTIVE/SUSPENDED→DISABLED + revoke all sessions atomically |
| POST /admin/users/{userId}/sessions/revoke-all | Full session + `identity.session.revoke` + fresh step-up | `reason`, `Idempotency-Key` | Revoke all target sessions, including MFA_PENDING; idempotent |

Recovery rotation tersedia pada main sejak PR #29; endpoint dibatasi ke current-user self scope dan fresh TOTP step-up.

### 11.1 Batas role catalog dan grant lifecycle

- `roles`, `permissions`, dan `role_permissions` adalah katalog/capability map yang dikelola ZiroCraft melalui versioned seed/migration. Admin NUN tidak dapat membuat/mengubah/menghapus role, permission code, atau role-permission mapping.
- `user_roles` adalah current-state assignment relation. Grant membuat relasi unik; revoke menghapus relasi aktif. Histori grant/revoke tidak disimpan dengan soft-delete pada `user_roles`, tetapi wajib dipertahankan sebagai AuditEvent append-only.
- Allowlist delegasi V1 hanya mencakup role `ADMIN`; role `OWNER` tidak dapat diberikan atau dicabut melalui Admin API. Permission `identity.role.manage` hanya diberikan kepada system role `OWNER`; `identity.role.read` tersedia bagi `OWNER` dan `ADMIN` melalui versioned migration.
- Grant hanya dapat memilih role yang sudah ada dan secara eksplisit dapat didelegasikan kepada actor. Seluruh permission yang dibawa role target harus berada dalam delegation ceiling actor; role yang membawa permission di luar ceiling ditolak, meskipun actor memiliki `identity.role.manage`.
- Self-grant dan perubahan grant pada akun actor sendiri ditolak. Actor tidak dapat memberi role yang lebih tinggi atau mengubah permission dirinya melalui user lain.
- Target user harus ada dan berstatus INVITED atau ACTIVE; SUSPENDED/DISABLED tidak menerima effective permission. User lifecycle tetap melalui use case terpisah.
- Grant/revoke wajib reason, fresh TOTP step-up dari session yang sama (maksimum 300 detik), Idempotency-Key, resource/delegation checks, dan AuditEvent atomik. Revoke segera memengaruhi effective permissions pada request berikutnya. Runtime V1 membaca ulang assignment dan permission dari database pada setiap autentikasi request; tidak ada permission cache lintas-request yang perlu di-invalidasi. Jika cache diperkenalkan kelak, invalidation/version check harus menjadi bagian dari desain dan acceptance terpisah.
- Duplicate grant/revoke dengan key dan payload identik idempotent; key sama dengan payload berbeda menghasilkan conflict. Actor/resource scope wajib diperiksa ulang pada replay.
- System role dan permission mapping tidak dapat diedit/dihapus oleh Admin. Bootstrap/deployment changes dicatat sebagai BOOTSTRAP AuditEvent dengan deployment reference; tidak ada akun Owner default atau credential bawaan.

### 11.2 Staff invitation, activation, status transition, dan session revocation

- Allowlist User: `INVITED`, `ACTIVE`, `SUSPENDED`, `DISABLED`. Transisi hanya `INVITED→ACTIVE`, `ACTIVE→SUSPENDED|DISABLED`, dan `SUSPENDED→ACTIVE|DISABLED`; `DISABLED` terminal.
- Invitation membuat User INVITED tanpa password/default credential. Token acak berentropi tinggi disimpan hash-only, memiliki expiry, single-use, subject/email binding, dan dapat direvoke. Resend membatalkan token outstanding sebelumnya sebelum menerbitkan token baru; accept/revoke/resend harus race-safe.
- Invitation token plaintext hanya boleh muncul pada delivery yang ditujukan ke penerima dan tidak boleh masuk log, AuditEvent, analytics, atau plaintext Outbox payload. Retry delivery memakai secret envelope terenkripsi dengan TTL dan akses terbatas; audit hanya mencatat invitation ID, target User, expiry metadata, actor, dan outcome.
- `POST /auth/invitations/accept` memvalidasi token hash, expiry, unused/revoked state, dan email binding; password setup + consume token + INVITED→ACTIVE + email_verified_at + AuditEvent berada dalam satu transaksi. Token invalid/expired/replayed tidak mengubah state. Password tidak pernah dikirim melalui email.
- Invitation create/resend/revoke memerlukan `identity.user.invite`, reason, Idempotency-Key, rate limit dan audit. Role assignment terpisah melalui RBAC grant; invitation payload tidak boleh menetapkan permission arbitrer.
- Suspend/disable memerlukan `identity.user.manage`, fresh TOTP step-up dari session actor yang sama (maksimum 300 detik), reason, Idempotency-Key, target scope, dan AuditEvent atomik. Self-suspend/self-disable ditolak.
- Suspend/disable mencabut semua session target, termasuk MFA_PENDING. Authenticated request berikutnya membaca ulang status User dan assignment permission dari database; runtime V1 tidak memakai permission cache lintas-request. Login, MFA verify/recovery, dan session guard harus memeriksa status User terkini.
- Reactivation hanya untuk SUSPENDED; tidak mengembalikan session, cookie, atau MFA challenge lama. DISABLED tidak dapat diaktifkan kembali.
- Revoke-all session untuk target lain memerlukan `identity.session.revoke`, fresh step-up, reason, Idempotency-Key, dan AuditEvent atomik. Self logout tetap memakai endpoint logout. Pencabutan semua session tidak menghapus histori session.
- Tidak ada `auth_epoch` tambahan: `sessions.revoked_at` + pemeriksaan status User adalah sumber invalidasi kanonis. Tidak ada refresh-token API V1 yang ditetapkan.
- Proteksi last privileged operator/bootstrap recovery harus ditetapkan sebagai deployment/security policy sebelum production; jangan membuat endpoint darurat yang melewati MFA/audit.

### 11.3 Admin-assisted MFA recovery — policy gate

- MFA self-service enrollment dan recovery-code rotation tetap current-user only. Admin tidak boleh membaca TOTP secret, recovery code, atau mengubah MFA state melalui generic user update.
- Admin-assisted reset adalah use case terpisah; belum ada endpoint/runtime contract yang boleh diaktifkan.
- Sebelum kontrak API ditetapkan, ZiroCraft harus menetapkan verifikasi identitas independen target, apakah dual control wajib, siapa approver, notifikasi out-of-band, expiry setup, revoke seluruh session/challenge, audit, dan mekanisme enrollment ulang. Ini bukan keputusan yang dibebankan kepada NUN.
- Tidak boleh ada bypass MFA atau temporary password/default MFA secret.

### 11.4 Password recovery dan password change

- Password reset hanya self-service. Admin tidak boleh menetapkan, membaca, atau mengirim password staf lain; Admin-assisted account recovery bukan pengganti verified self-service recovery.
- Reset request menerima email dan selalu memberi response generik yang sama untuk akun ada/tidak ada, status berbeda, atau email belum verified. Implementasi menerapkan minimum response-time floor untuk mengurangi perbedaan timing; response shape/status tetap identik. Timing tetap perlu dipantau pada deployment dengan latency database/provider yang nyata.
- Hanya User ACTIVE dengan email_verified_at yang boleh menerima reset instruction. INVITED menggunakan invitation acceptance; SUSPENDED/DISABLED tidak dapat memperoleh session atau reset yang memulihkan akses.
- Reset token dibuat dari 32 cryptographically secure random bytes, disimpan sebagai SHA-256 digest hash-only di database, single-use, email/User-bound, expiry default 15 menit (deployment boleh memperketat dalam batas 5–60 menit), dapat direvoke, dan hanya satu token outstanding per User. Resend membatalkan token outstanding sebelumnya.
- Reset token tidak boleh diletakkan pada query string, logs, AuditEvent, analytics, Outbox plaintext, referrer, atau third-party telemetry. Email delivery menggunakan encrypted short-lived delivery envelope; frontend menghapus token dari URL fragment/history setelah membacanya dan mengirimkannya hanya pada HTTPS POST body.
- Reset confirmation mengunci User dan token, memvalidasi hash/expiry/unused/revoked/status, lalu mengonsumsi token, mengganti password hash, mencabut semua session termasuk MFA_PENDING, dan menulis AuditEvent dalam satu transaksi. Audit failure membatalkan seluruh perubahan. Tidak membuat session/login otomatis.
- Password reset tidak menghapus, mengganti, atau menonaktifkan MFA credential/recovery codes. User MFA-enabled wajib menyelesaikan MFA pada login berikutnya. Kehilangan authenticator dan seluruh recovery code tetap melalui Admin-assisted MFA recovery policy gate, bukan password reset.
- Reset request/confirm memakai durable rate limit per account HMAC dan trusted client IP, response generik, anti-CSRF/Origin, no-store, token hash, dan single-use race protection. Tidak ada permanent account lockout.
- Password change dari session aktif memerlukan verifikasi current password; jika MFA enabled, fresh same-session TOTP step-up. Password change mencabut seluruh session; response harus clear cookie, lalu user login kembali.
- Baseline pada main: `PasswordHasher` memakai Node.js scrypt dengan N=32768, r=8, p=1, maxmem=64 MiB, salt random 16 byte, derived key 64 byte, dan timing-safe compare. Implementasi saat ini hanya menolak password kosong; minimum/maximum length, breached-password screening, dan reset/change flow belum tersedia.
- Target password policy: minimum 12 karakter, maximum 128 karakter, tidak boleh dipotong diam-diam, blokir password umum/terkompromi bila breach-check tersedia tanpa mengirim plaintext ke pihak ketiga; tidak ada aturan komposisi wajib atau rotasi periodik paksa. Pertahankan scrypt baseline dengan parameter terkelola/versioned untuk reset/change V1; bila algoritma/parameter berubah, gunakan encoded-hash versioning dan rehash-on-success/controlled migration tanpa melemahkan hash existing.
- Audit action: PASSWORD_RESET_REQUESTED, PASSWORD_RESET_COMPLETED, PASSWORD_CHANGED, PASSWORD_RESET_DENIED. Anonymous request dicatat sebagai SYSTEM_WORKER dengan stable identity reference dan HMAC email scope tanpa membedakan account match; hanya successful confirmation yang boleh mengikat subject User. Payload tidak pernah memuat password, password hash, token, atau email plaintext.
- Password reset Outbox delivery menyimpan hanya encrypted short-lived secret envelope yang dibuka oleh delivery worker terotorisasi; template, retry metadata, DLQ, dan audit tidak boleh menyimpan token plaintext.
- First Owner MFA gate: setelah invitation acceptance, User boleh mengakses hanya current-user MFA enrollment/verification dan session/logout endpoints sampai TOTP credential terverifikasi. Semua privileged Admin/business permissions ditolak sebelum MFA aktif; tidak ada fallback atau bypass.

### 11.5 First Owner bootstrap dan privileged-access recovery

- Bootstrap tersedia sebagai command satu kali `pnpm --filter @zirocraft/travel-api identity:bootstrap:first-owner`. Command memverifikasi nama database dan session user target, installation reference, operation reference, dan deployment actor reference sebelum membuat Owner INVITED, grant OWNER tetap dari katalog sistem, invitation terenkripsi di Outbox, dan BOOTSTRAP AuditEvent dalam satu transaksi. Output tidak memuat email, token, atau password.
- Operation reference dicatat melalui idempotency record: payload sama mengembalikan hasil yang sama, payload berbeda ditolak. Advisory transaction lock dan pemeriksaan bootstrap marker mencegah bootstrap Owner kedua.
- **Gerbang produksi:** RCJ independen bukan prasyarat bootstrap V1. Bootstrap production hanya boleh dijalankan sebagai prosedur deployment satu kali dengan target database dan session user yang diverifikasi, installation/operation/deployment actor reference eksplisit, secure input, idempotency, advisory lock, pemeriksaan bahwa Owner belum pernah dibuat, dan invitation terenkripsi; tidak ada public endpoint, default password, atau bypass MFA. Bootstrap bukan mekanisme pemulihan untuk database snapshot lama.
- First Owner tidak dibuat melalui public signup, generic Admin invitation endpoint, SQL manual tanpa audit, default credential, atau password yang dibagikan.
- Provisioning pertama dilakukan melalui one-time ZiroCraft deployment/bootstrap command yang berjalan dengan deployment identity terotorisasi; tidak ada HTTP endpoint bootstrap pada V1.
- Command memverifikasi installation/database target, memastikan belum ada Owner bootstrap completion dan tidak ada Owner grant aktif, mengunci bootstrap state secara transaksional, lalu membuat User INVITED, invitation hash-only, grant role Owner yang telah ditentukan deployment, dan BOOTSTRAP AuditEvent. Invitation acceptance tetap menjadi satu-satunya cara menetapkan password, verifikasi email, dan mengaktifkan User.
- Bootstrap operation harus memiliki immutable operation reference/idempotency reference. Retry dengan operation reference + payload sama mengembalikan hasil yang sama; reference sama dengan payload berbeda ditolak. Concurrent bootstrap hanya menghasilkan satu Owner bootstrap.
- Target email harus diberikan melalui secure deployment input dan diverifikasi melalui invitation acceptance; email/token/password tidak boleh masuk command log, shell history, CI log, deployment artifact, atau AuditEvent.
- Bootstrap role assignment merupakan pengecualian terbatas untuk first Owner saja: role code harus berasal dari versioned ZiroCraft seed/catalog, tidak boleh menerima arbitrary role/permission dari input. Event actor memakai actor_type=BOOTSTRAP, actor_user_id NULL, dan stable deployment actor_reference.
- Tidak ada bootstrap endpoint, backdoor password, shared account, direct database credential update, atau bypass MFA. First Owner wajib mengaktifkan MFA sebelum mendapat akses privileged penuh sesuai deployment policy.
- Last privileged operator recovery adalah break-glass deployment procedure terpisah, bukan self-service/API/Admin permission. Sebelum production, ZiroCraft wajib menyetujui runbook dua-orang (requester + independent approver), verifikasi otoritas pemilik instalasi melalui kanal terpisah, time-bound deployment credential, scoped one-time operation, audit BOOTSTRAP yang immutable, forced MFA enrollment, session revoke, dan post-event review. Bila persetujuan/identitas tidak dapat diverifikasi, recovery ditolak.
- Runbook tidak boleh mengubah role_permissions, membuat akun dummy, menampilkan credential lama, atau menulis password plaintext. Tidak ada live emergency bypass; implementasi recovery tooling dan dual-control approval tetap production gate.

## 12. Pengujian PostgreSQL dan keamanan yang diwajibkan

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

## 13. Bukti implementasi keamanan

`main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` memuat fondasi Identity/Security, IAM-014, First Owner bootstrap, invitation/password-reset lifecycle, Origin middleware, dan CSRF guard pada route tertentu. Baseline database adalah 120 Prisma models dan 37 migration directories; CI #3428 pada SHA tersebut berstatus SUCCESS. Kontrak yang belum tersedia mencakup password change, staff lifecycle/session revoke-all lengkap, route-wide synchronizer-token coverage, serta key/restore operations. Source test mencakup unit test token service, Origin helper/middleware, dan PostgreSQL integration untuk perilaku Identity/MFA/rate-limit. HTTP integration tests CMS Page/Team Directory dan CMS Media membuktikan sebagian route CSRF; coverage Catalog Media, IAM-014, Finance Reconciliation, RefundPayoutException, dan browser E2E tetap belum lengkap. Audit ini tidak menjalankan test atau CI baru.

Sebelum aktivasi production, selesaikan cakupan E2E NestJS/browser, pengujian lifecycle pencabutan session, runbook pengelolaan secret/key, latihan rotasi key dan restore, serta verifikasi keamanan khusus deployment.

## 14. Keputusan deployment dan engineering yang masih terbuka

Butir berikut merupakan keputusan desain keamanan/deployment ZiroCraft, bukan pertanyaan untuk NUN:

- Menetapkan default MFA untuk akun staf dan tindakan privileged/sensitif. Baseline mewajibkan MFA/step-up pada operasi berisiko tinggi; cakupan wajib enrollment ditetapkan melalui threat/risk review.
- Menetapkan session TTL, idle timeout, dan freshness step-up berdasarkan risiko serta kebutuhan keamanan instalasi.
- Memilih KMS/HSM/secret manager, key custody, rotasi, backup, recovery, dan prosedur key-loss.
- Menetapkan konfigurasi Origin/CORS/CSRF, cookie policy, trusted proxy, rate-limit threshold, dan alert.
- Menetapkan runbook provisioning Owner, pemulihan akun, recovery Admin, pencabutan session, dan incident response.
- Menetapkan TOTP sebagai metode MFA V1; tidak ada ketergantungan pada email/SMS OTP untuk customer checkout.

NUN hanya menetapkan staf nyata yang membutuhkan akses dan menjalankan proses operasional sesuai tanggung jawabnya. ZiroCraft menetapkan role/permission, kontrol keamanan, dan penegakannya.

Durable PostgreSQL rate limiting dan MFA challenge-expiry behavior sudah menjadi bagian baseline Identity/Security. Pekerjaan tersisa adalah gerbang deployment, E2E, session revocation, secret/key management, dan bukti operasional yang tercantum di atas.









### 14.2 Batas keamanan deployment dan provider callback

- TRUST_PROXY adalah satu-satunya konfigurasi runtime yang didukung; default 0. Deployment boleh menetapkan exact trusted hop count atau explicit trusted proxy CIDRs. TRUSTED_PROXY_HOPS bukan alias dan harus ditolak oleh deployment config validation. Nilai malformed/boolean trust-all atau forwarded header dari untrusted peer tidak boleh mengaktifkan trust. `main` saat ini membaca TRUST_PROXY tetapi belum memiliki startup schema validation lengkap untuk seluruh nilai. Edge proxy menghapus forwarded headers dari client dan menulis ulang header yang dipercaya.
- APP_PUBLIC_HOSTS dan Origin allowlists adalah konfigurasi per instalasi. Host/origin tidak boleh dipilih oleh request header. HTTPS termination, canonical host, cookie domain/path, dan redirect policy harus diuji pada topologi nyata.
- Admin dan public cookie-capability mutation menggunakan `X-CSRF-Token` HMAC-bound ke session/capability cookie, ditambah exact Origin/Referer validation. Token issuance berasal dari login/MFA promotion/`auth.me`, Open Trip checkout-context bootstrap, dan PrivateTripRequest create/current sesuai API contract; response token no-store, token memory-only, dan per-installation `CSRF_HMAC_KEY_V1` disimpan di secret manager. Token tidak masuk URL/log/analytics; SameSite cookie dan Fetch Metadata hanya defense-in-depth. Browser route E2E wajib membuktikan bootstrap Origin-only, cross-site form/fetch, login-CSRF, missing token, invalid token, cookie rotation/revocation, dan token dari session/capability lain ditolak.
- Provider callback memiliki provider-specific authentication (signature/secret per merchant + environment), HTTPS-only transport, constant-time comparison, bounded timestamp/replay window bila didukung, stable event identity/idempotency, payload canonicalization, dan secret rotation/revocation. IP allowlist hanya defense-in-depth. Callback tidak boleh mengubah tenant/install context atau status domain dari payload tanpa lookup internal dan invariant validation.

### 14.1 Variabel environment keamanan Identity V1

Lingkungan deployment wajib menyediakan nilai berikut di luar Git dan di luar lapisan container image:

| Variable | Contract | Notes |
|---|---|---|
| `MFA_ENCRYPTION_KEY_V1` | Base64 of exactly 32 random bytes | Retain while V1 ciphertext exists |
| `MFA_ENCRYPTION_KEY_V2` | Base64 of exactly 32 random bytes | Provision before selecting V2 as active writer |
| `MFA_ENCRYPTION_ACTIVE_KEY_VERSION` | `v1` or `v2`; default `v1` | Reader accepts both versions while keys remain provisioned |
| `RATE_LIMIT_HMAC_KEY` | Base64 of exactly 32 random bytes | Separate from MFA encryption keys; current implementation has single-key rotation semantics |
| `RATE_LIMIT_WINDOW_SECONDS` | 60–3600; default 300 | Shared fixed window |
| `RATE_LIMIT_MAX_ATTEMPTS` | 2–50; default 5 | Counts all requests for each action/account and action/IP bucket |
| `RATE_LIMIT_BLOCK_SECONDS` | 60–3600; default 300 | Block duration |
| `TRUST_PROXY` | Exact trusted hop count or trusted proxy CIDRs; default `0` | Never set to `true`; `request.ip` is used for rate-limit IP scope |

Buat secret menggunakan generator yang aman secara kriptografis (misalnya, `openssl rand -base64 32`) dan simpan pada secret manager yang dipilih. HMAC key rate limit belum mendukung rotasi dual-read pada implementasi V1 ini; lakukan rotasi hanya setelah seluruh active block window maksimum berakhir, atau implementasikan transisi dual-key sebelum rotasi. Rotasi enkripsi MFA V1→V2 memerlukan job re-enkripsi dan restore drill sebelum V1 dihentikan.

Jangan menyatakan kesiapan production selesai sebelum provisioning secret, topologi trusted proxy, kontrol akses key, backup/restore key, dan kepemilikan rotasi telah diuji pada lingkungan deployment.

## 15. Perlindungan NIK dan identitas peserta NUN V1

> Status: kontrak input NIK dan perlindungan PII untuk checkout NUN V1. Foto/scan KTP tidak dikumpulkan. Dokumen ini bukan spesifikasi aktivasi capability Restricted Evidence generik.

### 15.1 Keputusan V1

- Formulir peserta meminta NIK 16 digit sebagai string, nama sesuai KTP, tanggal lahir, gender, nomor WhatsApp, alamat sesuai KTP untuk kebutuhan SIMAKSI, kode booking pendakian/SIMAKSI, dan data kontak darurat.
- Peserta mengetik NIK secara langsung. Website **tidak menyediakan unggahan foto/scan KTP**, baik sisi depan maupun belakang.
- V1 tidak membuat `TemporaryRestrictedUpload`, KTP upload intent, upload URL, proses scanner KTP, atau `RestrictedEvidenceRecord` untuk foto KTP.
- Bukti refund dan lampiran Finance menggunakan MediaAsset privat dengan purpose yang sesuai. NUN V1 memakai Midtrans dan tidak menyediakan customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF; manual-payment proof upload hanya ekstensi generik untuk instalasi lain, bukan alur checkout NUN.

### 15.2 Perlindungan NIK

- NIK diperlakukan sebagai data identitas sensitif: simpan sebagai string, validasi 16 digit sesuai kebijakan NUN WNI-only, enkripsi saat tersimpan, masking pada tampilan, dan batasi pembacaan berdasarkan permission serta scope.
- Jangan gunakan NIK sebagai primary key, business identifier publik, URL, DOM ID, analytics property, atau idempotency key.
- Jangan mencatat NIK lengkap pada application log, audit event biasa, tracing, telemetry, atau laporan error.
- Akses baca NIK harus memiliki alasan dan jejak audit sesuai kebijakan akses PII. Ekspor massal NIK tidak tersedia pada V1.

### 15.3 Batas Core reusable

Core tidak boleh mengunci semua instalasi pada NIK sebagai satu-satunya jenis identitas. Policy identitas dikonfigurasi per instalasi. NUN V1 memilih NIK; instalasi lain dapat memilih dokumen identitas lain sesuai kebutuhan dan hukum setempat. Mekanisme abstraksi identitas tidak berarti Core harus menyediakan upload dokumen jika policy instalasi tidak memerlukannya.

Restricted Evidence adalah capability generik opsional yang terpisah dari MediaAsset. Capability ini tidak aktif pada NUN V1 dan tidak menjadi bagian checkout, tidak menerima foto KTP, serta tidak menjadi prasyarat Booking. Jika instalasi lain memiliki kebutuhan sah untuk mengaktifkannya, storage, permission, retention, dan audit harus ditetapkan melalui kontrak terpisah.

### 15.4 Data historis KTP dan Restricted Evidence

- `KTP_FRONT` yang mungkin sudah tersimpan dari implementasi/migrasi historis bukan kebutuhan intake baru dan tidak boleh diminta, dibuat, atau dijadikan syarat checkout NUN V1.
- M1A pada `main` telah menghapus `TemporaryRestrictedUpload` dan guard/constraint KTP-specific dari schema serta deferred checkout path. Tidak boleh dibuat migration cleanup kedua hanya untuk mengulang perubahan tersebut. Record atau object historis yang mungkin masih berada pada penyimpanan eksternal tidak otomatis dihapus; keberadaan dan disposition-nya diverifikasi melalui populated-database/provider-object preflight sebelum deployment atau cleanup operasional.
- Data historis yang masih wajib disimpan dipertahankan sesuai retention/Legal Hold; penghapusan object yang memang telah disetujui dilakukan melalui workflow storage terpisah dan terverifikasi, bukan efek samping `DROP TABLE`.
- Tidak ada migration yang boleh mengubah atau mengenkripsi ulang NIK historis sebagai bagian dari cleanup KTP.

### 15.5 Kriteria penerimaan

- Checkout dapat diselesaikan tanpa mengunggah file identitas apa pun.
- Tidak ada endpoint, model runtime, UI, atau permission untuk unggah foto KTP pada alur Booking NUN V1.
- NIK tetap dienkripsi, dimasking, dan tidak muncul di log/analytics.
- Penghapusan upload KTP tidak menghapus upload bukti pembayaran, refund, atau lampiran biaya yang memiliki kontrak terpisah.

### 15.6 Dokumen terkait

- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
- [Kontrak API Booking dan Pembayaran](../api/api-contracts-booking-payment-v1.md)
- [Desain Checkout SG-001](booking-public-checkout-design.md)
- [Spesifikasi Keamanan Identitas](identity-security-implementation-specification.md)

Materi schema abstraction yang sebelumnya tercantum setelah bagian ini telah dipindahkan ke pemilik yang tepat: model/ownership roster ke D3 `domain-model-and-data-ownership.md`; field target, physical schema, migration preflight, dan status CURRENT/TARGET ke D4 `postgresql-data-dictionary.md` serta `postgresql-ddl-design.md`. D8 tetap menjadi pemilik policy perlindungan NIK/PII dan kontrol aksesnya. Tidak ada field target yang dinyatakan sudah tersedia pada `main` hanya karena tercantum dalam desain.

## 16. Security cross-reference dan pemilik tindak lanjut

Tiga path yang pernah diusulkan sebagai dokumen Security standalone tidak ada di working tree, `origin/main`, atau audit register. Topik terkait tetap dirujuk ke dokumen pemilik; referensi ini tidak mengubah kelompok utama atau status audit dokumen tersebut.

| Topik | Referensi aktual | Pemilik utama | Gap yang masih dicatat |
|---|---|---|---|
| Threat/risk assessment | [Kontrak Autentikasi dan Otorisasi Admin API](../api/authentication-and-authorization.md), [Matriks Authorization Backend](./backend-authorization-matrix.md), dan [Spesifikasi Pengujian Backend](./backend-testing-specification.md) | Security bersama Backend dan Testing | Tidak ditemukan dokumen threat model standalone; pastikan threat/risk coverage lintas domain ditautkan ke invariant dan test yang relevan. |
| Incident response | [Spesifikasi Kesiapan Operasional Teknis dan Deployment V1](./operational-readiness-specification.md) §10 dan [Spesifikasi Backup dan Recovery V1](../operations/backup-and-recovery-v1.md) | Readiness/Operations | Runbook, penanggung jawab deployment, latihan, dan bukti incident readiness belum terverifikasi sebagai kegiatan operasional. |
| Retention, privacy, deletion, dan Legal Hold | [Audit Identity, Access Control, Audit Trail, dan Perlindungan Data](../audits/identity-access-audit-trail.md) §5–8, [§15 Perlindungan NIK dan Identitas Peserta](#15-perlindungan-nik-dan-identitas-peserta-nun-v1), serta [Kontrak API Detail V1 — Operations, Kru, Finance, Outbox, dan Audit](../api/api-contracts-operations-finance-outbox-v1.md) §8.3–8.4 | Business/legal untuk dasar kebijakan; Schema/API/Operations untuk kontrak dan runtime | Tidak ditemukan dokumen privacy/retention standalone pada path yang diusulkan. Draft retensi minimal 12 bulan kalender tetap draft, bukan jadwal legal final; generic retention runtime Booking/Participant/Finance belum terbukti. |
| Encryption, key custody, rotation, dan PII | §9 dokumen ini, kontrak Restricted Evidence di atas, dan [Spesifikasi Implementasi Runtime Media SG-008 V1](./media-runtime-implementation-specification.md) §12 | Security/Backend untuk kontrol; Operations/Readiness untuk provisioning dan recovery | Implementasi enkripsi MFA tidak membuktikan custody/rotation/recovery key operasional atau enkripsi end-to-end NIK/alamat pada alur Booking. |
| Backup/recovery dan secret management | [Spesifikasi Backup dan Recovery V1](../operations/backup-and-recovery-v1.md), [Arsitektur Backend dan isolasi database per instalasi](../architecture/backend-system-architecture.md) serta [Media Runtime Provisioning](../operations/media-runtime-provisioning.md), dan Operational Readiness §3, §9–10 | Operations, Architecture, dan Readiness | Backup produksi/off-site, PITR/restore drill, key recovery, dan verifikasi konfigurasi deployment masih memerlukan bukti operasional. |

Nama path yang tidak tersedia dan tidak dibuat: `docs/implementation/security-threat-model.md`, `docs/operations/security-incident-response.md`, dan `docs/operations/data-retention-and-privacy.md`.
## 15. Perlindungan NIK dan identitas peserta NUN V1

> Status: kontrak input NIK dan perlindungan PII untuk checkout NUN V1. Foto/scan KTP tidak dikumpulkan. Dokumen ini bukan spesifikasi aktivasi capability Restricted Evidence generik.

### 15.1 Keputusan V1

- Formulir peserta meminta NIK 16 digit sebagai string, nama sesuai KTP, tanggal lahir, gender, nomor WhatsApp, alamat sesuai KTP untuk kebutuhan SIMAKSI, kode booking pendakian/SIMAKSI, dan data kontak darurat.
- Peserta mengetik NIK secara langsung. Website **tidak menyediakan unggahan foto/scan KTP**, baik sisi depan maupun belakang.
- V1 tidak membuat `TemporaryRestrictedUpload`, KTP upload intent, upload URL, proses scanner KTP, atau `RestrictedEvidenceRecord` untuk foto KTP.
- Bukti refund dan lampiran Finance menggunakan MediaAsset privat dengan purpose yang sesuai. NUN V1 memakai Midtrans dan tidak menyediakan customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF; manual-payment proof upload hanya ekstensi generik untuk instalasi lain, bukan alur checkout NUN.

### 15.2 Perlindungan NIK

- NIK diperlakukan sebagai data identitas sensitif: simpan sebagai string, validasi 16 digit sesuai kebijakan NUN WNI-only, enkripsi saat tersimpan, masking pada tampilan, dan batasi pembacaan berdasarkan permission serta scope.
- Jangan gunakan NIK sebagai primary key, business identifier publik, URL, DOM ID, analytics property, atau idempotency key.
- Jangan mencatat NIK lengkap pada application log, audit event biasa, tracing, telemetry, atau laporan error.
- Akses baca NIK harus memiliki alasan dan jejak audit sesuai kebijakan akses PII. Ekspor massal NIK tidak tersedia pada V1.

### 15.3 Batas Core reusable

Core tidak boleh mengunci semua instalasi pada NIK sebagai satu-satunya jenis identitas. Policy identitas dikonfigurasi per instalasi. NUN V1 memilih NIK; instalasi lain dapat memilih dokumen identitas lain sesuai kebutuhan dan hukum setempat. Mekanisme abstraksi identitas tidak berarti Core harus menyediakan upload dokumen jika policy instalasi tidak memerlukannya.

Restricted Evidence adalah capability generik opsional yang terpisah dari MediaAsset. Capability ini tidak aktif pada NUN V1 dan tidak menjadi bagian checkout, tidak menerima foto KTP, serta tidak menjadi prasyarat Booking. Jika instalasi lain memiliki kebutuhan sah untuk mengaktifkannya, storage, permission, retention, dan audit harus ditetapkan melalui kontrak terpisah.

### 15.4 Data historis KTP dan Restricted Evidence

- `KTP_FRONT` yang mungkin sudah tersimpan dari implementasi/migrasi historis bukan kebutuhan intake baru dan tidak boleh diminta, dibuat, atau dijadikan syarat checkout NUN V1.
- M1A pada `main` telah menghapus `TemporaryRestrictedUpload` dan guard/constraint KTP-specific dari schema serta deferred checkout path. Tidak boleh dibuat migration cleanup kedua hanya untuk mengulang perubahan tersebut. Record atau object historis yang mungkin masih berada pada penyimpanan eksternal tidak otomatis dihapus; keberadaan dan disposition-nya diverifikasi melalui populated-database/provider-object preflight sebelum deployment atau cleanup operasional.
- Data historis yang masih wajib disimpan dipertahankan sesuai retention/Legal Hold; penghapusan object yang memang telah disetujui dilakukan melalui workflow storage terpisah dan terverifikasi, bukan efek samping `DROP TABLE`.
- Tidak ada migration yang boleh mengubah atau mengenkripsi ulang NIK historis sebagai bagian dari cleanup KTP.

### 15.5 Kriteria penerimaan

- Checkout dapat diselesaikan tanpa mengunggah file identitas apa pun.
- Tidak ada endpoint, model runtime, UI, atau permission untuk unggah foto KTP pada alur Booking NUN V1.
- NIK tetap dienkripsi, dimasking, dan tidak muncul di log/analytics.
- Penghapusan upload KTP tidak menghapus upload bukti pembayaran, refund, atau lampiran biaya yang memiliki kontrak terpisah.

### 15.6 Dokumen terkait

- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
- [Kontrak API Booking dan Pembayaran](../api/api-contracts-booking-payment-v1.md)
- [Desain Checkout SG-001](booking-public-checkout-design.md)
- [Spesifikasi Keamanan Identitas](identity-security-implementation-specification.md)

Materi schema abstraction yang sebelumnya tercantum setelah bagian ini telah dipindahkan ke pemilik yang tepat: model/ownership roster ke D3 `domain-model-and-data-ownership.md`; field target, physical schema, migration preflight, dan status CURRENT/TARGET ke D4 `postgresql-data-dictionary.md` serta `postgresql-ddl-design.md`. D8 tetap menjadi pemilik policy perlindungan NIK/PII dan kontrol aksesnya. Tidak ada field target yang dinyatakan sudah tersedia pada `main` hanya karena tercantum dalam desain.

## 16. Security cross-reference dan pemilik tindak lanjut

Tiga path yang pernah diusulkan sebagai dokumen Security standalone tidak ada di working tree, `origin/main`, atau audit register. Topik terkait tetap dirujuk ke dokumen pemilik; referensi ini tidak mengubah kelompok utama atau status audit dokumen tersebut.

| Topik | Referensi aktual | Pemilik utama | Gap yang masih dicatat |
|---|---|---|---|
| Threat/risk assessment | [Kontrak Autentikasi dan Otorisasi Admin API](../api/authentication-and-authorization.md), [Matriks Authorization Backend](./backend-authorization-matrix.md), dan [Spesifikasi Pengujian Backend](./backend-testing-specification.md) | Security bersama Backend dan Testing | Tidak ditemukan dokumen threat model standalone; pastikan threat/risk coverage lintas domain ditautkan ke invariant dan test yang relevan. |
| Incident response | [Spesifikasi Kesiapan Operasional Teknis dan Deployment V1](./operational-readiness-specification.md) §10 dan [Spesifikasi Backup dan Recovery V1](../operations/backup-and-recovery-v1.md) | Readiness/Operations | Runbook, penanggung jawab deployment, latihan, dan bukti incident readiness belum terverifikasi sebagai kegiatan operasional. |
| Retention, privacy, deletion, dan Legal Hold | [Audit Identity, Access Control, Audit Trail, dan Perlindungan Data](../audits/identity-access-audit-trail.md) §5–8, [§16 Perlindungan NIK dan Identitas Peserta](#15-perlindungan-nik-dan-identitas-peserta-nun-v1), serta [Kontrak API Detail V1 — Operations, Kru, Finance, Outbox, dan Audit](../api/api-contracts-operations-finance-outbox-v1.md) §8.3–8.4 | Business/legal untuk dasar kebijakan; Schema/API/Operations untuk kontrak dan runtime | Tidak ditemukan dokumen privacy/retention standalone pada path yang diusulkan. Draft retensi minimal 12 bulan kalender tetap draft, bukan jadwal legal final; generic retention runtime Booking/Participant/Finance belum terbukti. |
| Encryption, key custody, rotation, dan PII | §9 dokumen ini, kontrak Restricted Evidence di atas, dan [Spesifikasi Implementasi Runtime Media SG-008 V1](./media-runtime-implementation-specification.md) §12 | Security/Backend untuk kontrol; Operations/Readiness untuk provisioning dan recovery | Implementasi enkripsi MFA tidak membuktikan custody/rotation/recovery key operasional atau enkripsi end-to-end NIK/alamat pada alur Booking. |
| Backup/recovery dan secret management | [Spesifikasi Backup dan Recovery V1](../operations/backup-and-recovery-v1.md), [Arsitektur Backend dan isolasi database per instalasi](../architecture/backend-system-architecture.md) serta [Media Runtime Provisioning](../operations/media-runtime-provisioning.md), dan Operational Readiness §3, §9–10 | Operations, Architecture, dan Readiness | Backup produksi/off-site, PITR/restore drill, key recovery, dan verifikasi konfigurasi deployment masih memerlukan bukti operasional. |

Nama path yang tidak tersedia dan tidak dibuat: `docs/implementation/security-threat-model.md`, `docs/operations/security-incident-response.md`, dan `docs/operations/data-retention-and-privacy.md`.
