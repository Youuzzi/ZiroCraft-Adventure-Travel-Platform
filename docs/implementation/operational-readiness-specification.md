# Spesifikasi Kesiapan Operasional Teknis dan Deployment V1

> **Batas operasional V1:** panduan peserta PRE_TRIP diterbitkan melalui CMS. Koordinasi peserta dan kru internal ditangani NUN di luar Core. Jangan mewajibkan checklist kesiapan PRE_TRIP, pengumpulan bukti, approval, atau gerbang kesiapan. Penugasan kru hanya berupa roster Departure sederhana yang dikelola Admin; konfirmasi, ketersediaan, penggantian, dan komunikasi tetap dilakukan secara offline. Kehadiran/check-in fisik bukan workflow Core V1.


> Status: target operasional dan deployment contract. Infrastruktur/provider, target availability, RPO/RTO, dan biaya deployment belum dipilih. Dokumen ini tidak menyatakan production environment sudah tersedia.

## 1. Topologi deployment

Satu instalasi NUN ADVENTURE terdiri dari komponen yang terpisah secara tanggung jawab:
- Public Website: nunadventure.com.
- Admin Dashboard: admin.nunadventure.com.
- Backend API: api.nunadventure.com.
- PostgreSQL database khusus instalasi NUN.
- Private object storage untuk media/evidence.
- Background workers untuk Outbox/Notification, media scanning, retention, expiry, dan maintenance jobs.
- Secret management, observability, backup, dan alerting.

Setiap klien ZiroCraft memperoleh backend/database/credentials/secrets/domain/integrations/backup sendiri. Tidak ada shared operational database atau cross-client tenant_id untuk menyatukan data klien. Core codebase tetap brand-neutral; perbedaan NUN berada pada konfigurasi dan data instalasi.

## 2. Pemisahan lingkungan

Wajib dipisahkan:
- Local development.
- CI/test environment.
- Staging/pre-production.
- Production.

Database, object storage, secrets, provider credentials, callback URLs, cookie settings, and notification destinations tidak boleh dipakai bersama antara environment. Test tidak boleh mengirim email/WhatsApp atau pembayaran ke customer nyata.

Production data tidak boleh disalin ke development tanpa anonymization dan legal approval. Test fixtures menggunakan synthetic data.

## 3. Kontrak konfigurasi dan secret

### 3.1 Kelompok konfigurasi

| Group | Configuration | Rule |
|---|---|---|
| Runtime | NODE_ENV, HOST, PORT | Production mode eksplisit; bind ke interface sesuai runtime/network policy |
| CORS/origin | CORS_ORIGINS, APP_ALLOWED_ORIGINS | Exact origin allowlist; no wildcard credentials |
| Session | SESSION_TTL_SECONDS | Range tervalidasi; cookie secure/host-only di production |
| MFA | MFA_CHALLENGE_TTL_SECONDS, MFA_ENCRYPTION_KEY_V1 | Challenge TTL bounded; key secret manager only |
| Database | DATABASE_URL | TLS sesuai provider; least privilege runtime role |
| Storage | STORAGE_PROVIDER, STORAGE_BUCKETS, STORAGE_ENDPOINT, storage credentials | Provider belum dipilih; public/private/restricted class terpisah |
| Proxy/network | TRUSTED_PROXY_HOPS or equivalent | Forwarded headers hanya dipercaya dari known proxy |
| Rate limiting | RATE_LIMIT_* | Durable shared backend; thresholds configurable |
| Workers | OUTBOX_WORKER_*, MEDIA_SCAN_WORKER_*, RETENTION_WORKER_* | Lease, concurrency, retry dan shutdown bounded |
| Observability | LOG_LEVEL, OTEL/metrics endpoint, tracing config | Secret/PII redaction wajib |
| Providers | EMAIL_*, WHATSAPP_*, SMS_*, PAYMENT_* | Per-installation secret; sandbox vs production endpoint jelas. Email is the V1 automated notification target; WhatsApp coordination is manual and provider delivery is not enabled by default. |

Nama environment variable tambahan dapat disesuaikan saat adapter dipilih; kontrak secret, isolation, validation, dan failure behavior tidak boleh berubah.

### 3.2 Penanganan secret

- Real secrets hanya disimpan pada secret manager/platform secret store.
- Tidak ada production secret di Git, Docker image layer, build logs, CI artifacts, support tickets, atau documentation.
- .env.example hanya berisi placeholder dan penjelasan format, bukan nilai valid.
- Secret wajib divalidasi saat startup/readiness sesuai feature yang aktif.
- Missing/invalid critical secret menghasilkan fail-fast; jangan fallback ke insecure default.
- Secret rotation memiliki owner, procedure, audit, overlap period, dan rollback/restore plan.
- Provider keys dipisahkan per environment dan per installation.

### 3.3 Kredensial database

- Pisahkan migration/schema-owner credential dari application runtime credential.
- Runtime role tidak superuser dan tidak memiliki privilege DDL.
- Migration role hanya digunakan oleh deployment pipeline.
- Database password unik per installation; tidak dibagi lintas klien.
- Connection pool size, statement timeout, lock timeout, idle transaction timeout dan connection limit ditetapkan sesuai provider capacity.
- Production database wajib TLS dan network allowlist/private networking sesuai kemampuan provider.

## 4. Migration database dan rilis

### 4.1 Urutan rilis

1. Pull request CI hijau: Prisma validate/client generation, PostgreSQL migration/catalog assertions, lint, typecheck, tests, build.
2. Build immutable artifact dan catat commit SHA/image digest.
3. Periksa compatibility perubahan schema terhadap aplikasi yang sedang berjalan.
4. Ambil backup/snapshot sesuai recovery policy sebelum migration berisiko.
5. Jalankan migration memakai migration identity terpisah.
6. Jalankan schema/catalog assertions dan smoke checks.
7. Deploy API dan Admin/Public frontend artifact yang kompatibel.
8. Start/enable worker dengan concurrency terkontrol.
9. Verifikasi readiness, logs, metrics, dan critical workflow smoke tests.
10. Catat deployment version, migration version, operator, waktu, dan outcome.

### 4.2 Keamanan migration

- Migration harus terurut dan immutable setelah merged.
- Clean database deploy dan supported upgrade path diuji di CI.
- Gunakan expand/contract untuk perubahan yang memerlukan compatibility window.
- Jangan menghapus/rename column/table secara langsung bila versi aplikasi lama masih dapat berjalan.
- Destructive migration memerlukan explicit data migration, backup, review dan recovery plan.
- Production migration tidak dijalankan dari laptop developer.
- Jangan mengasumsikan semua instalasi klien berada pada schema version sama.
- Rollback aplikasi tidak otomatis berarti rollback database. Prefer roll-forward migration; destructive change memerlukan prosedur pemulihan eksplisit.

### 4.3 Baseline CI saat ini

Workflow main saat ini menjalankan dependency install, Prisma validation/client generation, PostgreSQL 18.7 migration deployment/catalog assertions, lint, typecheck, tests, dan build. Workflow belum memiliki separate formatting step; jangan melaporkan formatting check aktif sampai workflow benar-benar menambahkannya.

CI green adalah syarat merge, bukan bukti deployment production siap.

## 5. Health dan perilaku runtime

- Liveness hanya memeriksa proses hidup dan tidak bergantung pada seluruh dependency.
- Readiness memeriksa dependency kritis yang diperlukan untuk menerima traffic, minimal database.
- Health response tidak menampilkan database host, credentials, SQL, storage keys, internal IP, stack trace, atau secret.
- Shutdown harus berhenti menerima pekerjaan baru, menyelesaikan request yang aman, melepas worker leases, dan menutup DB/storage connections.
- Worker yang berhenti/crash harus memungkinkan lease expiry/reclaim yang aman.

Endpoint health dan detail status mengikuti API contract; monitoring internal boleh memiliki detail lebih lengkap tetapi tetap terautentikasi.

## 6. Background worker dan job terjadwal

Worker workload identity terpisah dari Admin user session. Job minimum:
- Outbox dispatcher dan Notification delivery.
- Media malware scan/quarantine/re-scan.
- Terapkan expiry 15 menit yang telah dikonfirmasi untuk instruksi pembayaran awal `FULL`/`DEPOSIT` dan rekonsiliasi dana terlambat tanpa aktivasi ulang otomatis. Jangan menyimpulkan masa berlaku untuk instruksi `BALANCE`; kebijakan expiry/resubmission BALANCE tambahan memerlukan persetujuan eksplisit. Expiry Private Trip Offer mengikuti `valid_until` yang immutable.
- Rate-limit bucket cleanup.
- Data retention/deletion/anonymization.
- Backup verification/maintenance bila provider mendukung.

Setiap worker memiliki:
- Claim/lease dan lease expiry.
- Bounded concurrency.
- Idempotency/deduplication.
- Retry dengan backoff dan jitter.
- Max attempts/dead-letter.
- Alert untuk queue lag, lease starvation dan repeated failure.
- Graceful shutdown.
- No external network call inside source DB transaction.

Jadwal dan worker tidak boleh mengimplementasikan kebijakan bisnis yang masih open, seperti masa berlaku instruksi `BALANCE`, konsekuensi H-3 bagi peserta yang masih dapat dihubungi, atau pelepasan kapasitas setelah pembatalan peserta. Initial `FULL`/`DEPOSIT` instruction expiry 15 menit dan late-payment reconciliation sudah diputuskan; jangan menandainya sebagai open policy.

## 7. Object storage dan keamanan media

Storage class terpisah:
- PUBLIC: media yang sudah lolos scan dan dipublikasikan.
- PRIVATE: payment proof, expense attachments, operational/private files.
- RESTRICTED: identity/evidence archive dengan encryption dan access case-scoped.

Requirements:
- TLS in transit dan encryption at rest.
- Bucket/container/prefix dan access policy terpisah per class/installation.
- Private/restricted objects tidak memiliki public ACL atau permanent public URL.
- Signed URL bersifat short-lived, scope-limited, dan hanya dibuat setelah authorization.
- Upload melalui quarantine; server memvalidasi MIME/type/size/checksum dan scanner result.
- Client tidak dapat mengubah scan_status menjadi CLEAN.
- Object key tidak dikembalikan sebagai URL publik.
- Deletion/anonymization harus dipropagasikan ke object storage sesuai retention policy.
- Backup storage mengikuti backup retention; bukan arsip PII permanen.

Provider storage dan malware scanner belum dipilih.

## 8. Observability dan logging

### 8.1 Log terstruktur

Setiap request/job/event minimal membawa:
- timestamp, severity, service/module, environment, version/commit;
- requestId/correlationId/causationId;
- useCaseId atau job/event type;
- actor type dan pseudonymous actor reference bila relevan;
- aggregate reference;
- outcome, error code, duration, retry count.

Jangan log:
- password, session cookie/token, MFA/TOTP/recovery code;
- encryption key, provider credential, connection string;
- full NIK, participant identity document, payment proof, Restricted Evidence;
- raw request/response payload yang belum disanitasi;
- private phone/email bila tidak dibutuhkan untuk debugging.

Application logs, AuditEvent, metrics, and traces memiliki tujuan/retention/access berbeda. AuditEvent bukan pengganti application log dan sebaliknya.

### 8.2 Metrik dan kategori peringatan

Minimum metrics/alerts:
- API availability, latency percentiles, 4xx/5xx rate.
- Login failures, MFA challenge failures/replay, rate-limit spikes, session revocation.
- DB connection pool, connection saturation, slow queries, deadlocks, lock wait, migration failures.
- Capacity allocation conflict/oversell guard, Booking creation failures.
- Payment submission age, verification backlog, under/overpayment exceptions, refund processing age.
- Outbox queue depth/lag, retry count, dead-letter count, provider delivery failures.
- Media upload/scan backlog, quarantine/rejection, storage capacity.
- Retention job failures, legal hold mismatch, deletion propagation failures.
- Backup freshness, backup failures, restore test result.
- MFA encryption/decryption failure and key version distribution.

Ambang alert, jam paging, kontak eskalasi, SLO, dan target uptime tetap menjadi keputusan deployment. Jangan mengarang SLO production sebelum komitmen anggaran/provider/dukungan klien diketahui.

## 9. Backup, restore, dan pemulihan bencana

- Backup per installation dan encrypted.
- Restore satu instalasi tidak boleh memengaruhi klien lain.
- Backup credentials dan encryption keys dikelola terpisah.
- Database backup frequency, PITR capability, retention, object storage backup/versioning, dan cross-region strategy ditentukan setelah provider dipilih.
- RPO/RTO disepakati sebelum production launch.
- Restore drill berkala wajib; hasil, durasi, data loss window, operator dan corrective action dicatat.
- Backup bukan pengganti Restricted Evidence Archive atau historical records.
- Deletion/anonymization harus memiliki kebijakan propagation ke backup sesuai legal basis; jangan menjanjikan pemulihan data yang telah dihapus permanen.
- Recovery procedure mencakup database, object storage, secret/key versions, API, workers, DNS dan notification/provider integrations.

## 10. Keamanan dan penanganan insiden

Incident runbook minimum:
- Suspected staff account compromise: disable/suspend account, revoke all sessions, rotate credentials/MFA according to recovery process, preserve relevant audit evidence.
- Session/token compromise: revoke affected sessions, investigate source, rotate dependent secrets bila diperlukan.
- MFA encryption key compromise/loss: follow versioned rotation/recovery runbook; no plaintext bypass.
- Payment incident: freeze affected verification/payout workflow, reconcile source transactions, preserve proof and AuditEvent.
- Insiden pengungkapan Restricted Evidence: batasi akses, pertahankan legal hold bila sesuai, dokumentasikan penerima/scope/dasar akses, dan lakukan pemberitahuan mengikuti kebijakan hukum yang berlaku.
- Data leak: isolate affected surface/storage, preserve sanitized logs, assess subjects/data category/legal basis, invoke response/legal process.
- Provider outage: keep source transaction state durable, retry via Outbox, avoid duplicate business effects.
- Database/storage failure: stop unsafe writes, restore only through approved recovery plan.

Every incident has severity, incident commander/owner, timeline, affected installation, scope, decisions, evidence, communications, recovery verification and post-incident actions.

## 11. Runbook operasional

Runbooks must exist before production:
1. First installation provisioning and Owner activation.
2. Deploy and verify release.
3. Apply/verify migration; roll-forward recovery.
4. Database backup and restore.
5. Object storage backup/restore and media scan recovery.
6. Rotate database/provider/MFA encryption secrets.
7. Revoke sessions and recover Admin account.
8. Replay Outbox DEAD_LETTER safely.
9. Investigate payment mismatch/refund payout failure.
10. Handle malware media quarantine.
11. Open/close Legal Hold and perform retention deletion.
12. Handle data breach/security incident.
13. Disable/restore worker and recover expired leases.

Each runbook states prerequisites, permission/identity, commands/actions, expected output, rollback/recovery, audit requirements, escalation owner, and verification.

## 12. Daftar periksa kesiapan production

Production launch is blocked until:
- [ ] Production/staging infrastructure and network boundaries are selected and documented.
- [ ] Per-installation database and least-privilege roles provisioned.
- [ ] TLS, DNS, CORS, Origin/CSRF, trusted proxy and cookie policy verified.
- [ ] Secrets provisioned and rotation/recovery procedures tested.
- [ ] MFA policy and sensitive step-up operations configured.
- [ ] Durable rate limiting enabled.
- [ ] Database migrations and catalog assertions pass on production-like PostgreSQL.
- [ ] Backup and restore drill successful; RPO/RTO approved.
- [ ] Public/private/restricted object storage policies and malware scanning verified.
- [ ] Outbox/notification workers and dead-letter alerts operational.
- [ ] Logs/metrics/traces redacted and alert routing tested.
- [ ] Retention, Legal Hold and deletion propagation operational.
- [ ] Security tests, concurrency tests, E2E smoke tests and critical use cases pass.
- [ ] Owner provisioning and break-glass access tested.
- [ ] Support/incident escalation contacts and client communication process documented.
- [ ] Cost estimate and operational ownership accepted.

## 13. Keputusan deployment yang masih terbuka

- Hosting/container runtime provider and deployment model.
- Managed PostgreSQL provider, version/region, pooler and backup/PITR capability.
- Public/private/restricted object storage and malware scanning provider.
- Secret manager/KMS and encryption key ownership.
- DNS, TLS certificate automation, reverse proxy/WAF and trusted proxy topology.
- Penyedia email/notifikasi otomatis, identitas pengirim, dan consent policy ditentukan berdasarkan kanal yang benar-benar diaktifkan. Koordinasi peserta/kru melalui WhatsApp tetap dilakukan manual oleh NUN pada V1; tidak ada workflow attendance atau koordinasi WhatsApp otomatis.
- Midtrans telah dipilih sebagai payment gateway V1 untuk QRIS, Virtual Account, dan e-Wallet. Onboarding merchant, credential, webhook, settlement, serta pengujian integrasi masih menjadi gerbang aktivasi; metode tidak boleh dinyatakan aktif sebelum berhasil diverifikasi.
- Monitoring/logging/tracing platform and retention.
- RPO, RTO, SLO, support hours, alert escalation and operational budget.


## Variabel lingkungan keamanan — Identity V1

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
