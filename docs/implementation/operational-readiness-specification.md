# Spesifikasi Kesiapan Operasional Teknis dan Deployment V1

> **Batas operasional V1:** panduan peserta PRE_TRIP diterbitkan melalui CMS. Koordinasi peserta dan kru internal ditangani NUN di luar Core. Jangan mewajibkan checklist kesiapan PRE_TRIP, pengumpulan bukti, approval, atau gerbang kesiapan. Penugasan kru hanya berupa roster Departure sederhana yang dikelola Admin; konfirmasi, ketersediaan, penggantian, dan komunikasi tetap dilakukan secara offline. Kehadiran/check-in fisik bukan workflow Core V1.


> Status: target operasional dan deployment contract. Infrastruktur/provider, target availability, RPO/RTO, dan biaya deployment belum dipilih. Dokumen ini tidak menyatakan production environment sudah tersedia.

## 1. Topologi deployment

Satu instalasi NUN ADVENTURE terdiri dari komponen yang terpisah secara tanggung jawab:
- Public Website: nunadventure.com.
- Admin Dashboard: admin.nunadventure.com.
- Backend API: api.nunadventure.com.
- PostgreSQL database khusus instalasi NUN.
- Private object storage untuk bukti payout refund (`REFUND_PROOF`) dan lampiran biaya (`EXPENSE_ATTACHMENT`) yang digunakan V1. Pembayaran pelanggan NUN V1 memakai Midtrans; tidak ada upload bukti pembayaran pelanggan atau `PAYMENT_PROOF` MediaAsset pada jalur tersebut.
- Background workers untuk Outbox/Notification, media scanning, retention, expiry, dan maintenance jobs.
- Secret management, observability, backup, dan alerting.

Setiap klien ZiroCraft memperoleh backend/database/credentials/secrets/domain/integrations/backup sendiri. Batas tenant V1 adalah batas instalasi/deployment: tidak ada shared operational database atau cross-client tenant_id untuk menyatukan data klien. Request tidak boleh memilih instalasi melalui tenantId, tenant header, hostname yang tidak tervalidasi, atau resource ID dari instalasi lain. Konteks instalasi berasal dari deployment/host routing yang telah divalidasi; setiap resource tetap diperiksa terhadap relasi dan scope database instalasi aktif. Core codebase tetap brand-neutral; perbedaan NUN berada pada konfigurasi dan data instalasi. Shared-database multi-tenant deployment memerlukan ADR dan threat model terpisah; bukan mode implisit V1.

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
| MFA | MFA_CHALLENGE_TTL_SECONDS, MFA_ENCRYPTION_KEY_V1 | Challenge TTL bounded; key secret manager only |\n| Browser CSRF | CSRF_HMAC_KEY_V1 | Dedicated per-installation HMAC key in secret manager; separate from encryption/provider secrets; never in repository/config artifact/log; rotation invalidates tokens derived under prior key |
| Database | DATABASE_URL | TLS sesuai provider; least privilege runtime role |
| Storage | STORAGE_PROVIDER, STORAGE_BUCKETS, STORAGE_ENDPOINT, storage credentials | Provider belum dipilih; public/private/restricted class terpisah |
| Proxy/network | TRUST_PROXY (canonical; exact hop count or trusted CIDRs), APP_PUBLIC_HOSTS | Default trust 0; only TRUST_PROXY is supported; TRUSTED_PROXY_HOPS is unsupported and must fail deployment config validation; edge strips/replaces forwarded headers; no arbitrary forwarded host/proto/client IP |
| Rate limiting | RATE_LIMIT_* | Durable shared backend; thresholds configurable |
| Workers | OUTBOX_WORKER_*, MEDIA_SCAN_WORKER_*, RETENTION_WORKER_* | Lease, concurrency, retry dan shutdown bounded |
| Observability | LOG_LEVEL, OTEL/metrics endpoint, tracing config | Secret/PII redaction wajib |
| Providers | EMAIL_*, WHATSAPP_*, SMS_*, PAYMENT_* | Per-installation secret; sandbox vs production endpoint jelas. Email is the V1 automated notification target; WhatsApp coordination is manual and provider delivery is not enabled by default. |

Nama environment variable tambahan dapat disesuaikan saat adapter dipilih; kontrak secret, isolation, validation, dan failure behavior tidak boleh berubah. `TRUST_PROXY` adalah satu-satunya nama konfigurasi runtime yang didukung. `TRUSTED_PROXY_HOPS` bukan alias yang didukung dan tidak boleh diprovisioning; deployment/config validation harus menolak konfigurasi legacy tersebut agar tidak terjadi silent fallback. `main` saat ini hanya membaca `TRUST_PROXY`; hard-fail validation untuk nilai malformed/legacy tetap merupakan hardening gate. Jika memakai hop count, jumlah hop harus cocok dengan topologi tetap dan jalur langsung ke aplikasi harus diblokir. Jika memakai CIDR, hanya alamat proxy ingress aktual yang dipercaya. Edge proxy wajib menghapus nilai `Forwarded`/`X-Forwarded-*` kiriman internet lalu menulis ulang header canonical; backend tidak boleh dapat diakses langsung dari internet. Validasi host/origin dilakukan terhadap allowlist instalasi, bukan nilai forwarded host mentah.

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
- Production database, managed storage, dan backup wajib menggunakan encryption at rest yang diverifikasi pada provider/configuration; TLS wajib untuk koneksi aplikasi/provider. Field sensitif seperti NIK dan alamat terdaftar tetap menggunakan application-level encryption terpisah; enkripsi disk/provider tidak menggantikan field-level protection.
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

CI yang lulus adalah syarat merge, bukan bukti bahwa deployment production sudah siap.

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
- Jangan melakukan panggilan jaringan eksternal di dalam transaksi database sumber.

### 6.1 Workload identity dan privilege boundary

- Setiap kelas workload memiliki principal stabil dan terpisah per instalasi: minimal Outbox/notification delivery, media scanning, retention, payment reconciliation, dan recovery-journal writer/reader bila dipisah. Jangan memakai satu identitas super-worker untuk semua job.
- Identitas dibentuk oleh trusted deployment/bootstrap atau platform workload identity. Untuk komunikasi lintas proses, gunakan credential workload yang diverifikasi secara kriptografis (mis. mTLS atau token bertanda tangan berumur pendek dengan issuer, audience, subject, expiry, dan rotation policy). Untuk worker in-process, principal hanya boleh dibuat oleh trusted application bootstrap; bukan dari request header, body, queue payload, atau `actor_reference` yang dikirim caller.
- Principal harus di-allowlist per instalasi dan dipetakan ke capability/service permission minimum serta resource scope yang dibutuhkan. Worker tidak memperoleh User/session Admin, permission Admin, atau akses lintas instalasi. DB credential tetap least-privilege; workload authentication tidak menggantikan DB grants.
- Queue message hanya membawa opaque command/resource IDs. Consumer mengautentikasi principal, memuat ulang tenant/install scope dan source facts dari database lokal, lalu menolak resource yang tidak cocok. Unknown identity, expired credential, wrong audience, revoked identity, atau missing scope berarti deny/fail-closed dan security event.
- `actor_reference` audit adalah identitas principal yang telah diverifikasi, bukan bukti autentikasi itu sendiri.

### 6.2 Provider callback boundary

- Setiap payment callback endpoint, merchant configuration, credential, inbox/idempotency namespace, dan provider actor mapping terikat pada satu instalasi. Callback tidak memilih tenant/installation melalui body, query, header, atau order reference yang belum diverifikasi.
- Adapter memverifikasi signature dengan secret instalasi aktif, merchant/provider environment, server-issued order/reference, dan seluruh fakta transaksi sebelum melakukan lookup/mutasi. Order/resource lookup dibatasi pada database instalasi endpoint tersebut; mismatch berarti reject/quarantine tanpa cross-installation fallback.
- Provider IP allowlist, bila tersedia, hanya defense-in-depth dan bukan pengganti signature verification. Callback tidak memakai cookie Admin dan tidak mendapat CORS credential. Karena Origin middleware `main` saat ini global, adapter callback belum boleh diaktifkan sebelum middleware diklasifikasikan: hanya exact machine-to-machine callback route yang di-allowlist boleh dikecualikan dari browser Origin/CSRF check, lalu wajib provider signature/merchant/environment authentication. Tidak boleh ada broad `/webhooks/*` atau all-POST bypass; invalid signature tetap ditolak.
- `PROVIDER` AuditEvent actor reference berasal dari adapter/config identity yang tervalidasi, bukan header/nama provider mentah. Durable inbox acceptance dan idempotency tetap wajib sebelum HTTP 2xx.

Jadwal dan worker harus menjalankan keputusan yang telah ditetapkan: instruksi awal `FULL`/`DEPOSIT` kedaluwarsa setelah 15 menit; pembayaran terlambat tidak mengaktifkan ulang Booking atau merebut kapasitas secara otomatis; peserta yang belum melunasi sampai H-3 menjadi `FORFEITED`, slotnya hangus, dan seluruh alokasi dana peserta tersebut tidak dikembalikan. Pembatalan satu peserta tidak membatalkan peserta lain. Jangan membuat pelepasan atau pengalihan slot peserta secara otomatis yang bertentangan dengan kebijakan tersebut. Masa berlaku instruksi `BALANCE` tersendiri masih merupakan detail engineering yang harus diputuskan ZiroCraft sebelum diaktifkan; hal ini tidak mengubah tenggat pembayaran H-3.

## 7. Object storage dan keamanan media

Storage class terpisah:
- PUBLIC: media yang sudah lolos scan dan dipublikasikan.
- PRIVATE pada NUN V1: hanya bukti payout refund/exception-return (`REFUND_PROOF`) dan lampiran biaya (`EXPENSE_ATTACHMENT`). Tidak ada customer payment receipt upload atau `PAYMENT_PROOF` MediaAsset pada checkout Midtrans NUN V1; `PAYMENT_PROOF` hanya generic manual-payment extension untuk instalasi lain dan tidak boleh dianggap storage purpose aktif NUN.
- RESTRICTED: hanya untuk capability Restricted Evidence generik pada instalasi yang secara eksplisit mengaktifkannya; capability ini tidak aktif pada NUN V1.

Persyaratan:
- TLS in transit dan encryption at rest.
- Bucket/container/prefix dan access policy terpisah per class/installation.
- Private/restricted objects tidak memiliki public ACL atau permanent public URL.
- Signed URL bersifat short-lived, scope-limited, dan hanya dibuat setelah authorization.
- Upload melalui quarantine; server memvalidasi MIME/type/size/checksum dan scanner result.
- Client tidak dapat mengubah scan_status menjadi CLEAN.
- Object key tidak dikembalikan sebagai URL publik.
- Deletion/anonymization/archive harus dipropagasikan per target melalui Outbox idempoten; Legal Hold direcheck sebelum tiap target eksternal; assignment tidak COMPLETED sebelum seluruh target terkonfirmasi.
- Backup storage mengikuti backup retention; bukan arsip PII permanen.

Penyedia object storage dan pemindai malware belum dipilih.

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
- full NIK dan field identitas peserta (bukan foto/scan KTP pada NUN V1), payment proof, serta Restricted Evidence hanya bila instalasi mengaktifkan use case yang sah;
- raw request/response payload yang belum disanitasi;
- private phone/email bila tidak dibutuhkan untuk debugging.

Log aplikasi, AuditEvent, metrik, dan trace memiliki tujuan, retensi, serta kontrol akses yang berbeda. AuditEvent bukan pengganti log aplikasi dan sebaliknya.

### 8.2 Metrik dan kategori peringatan

Metrik dan peringatan minimum:
- API availability, latency percentiles, 4xx/5xx rate.
- Login failures, MFA challenge failures/replay, rate-limit spikes, session revocation.
- DB connection pool, connection saturation, slow queries, deadlocks, lock wait, migration failures.
- Capacity allocation conflict/oversell guard, Booking creation failures.
- Midtrans webhook durable-acceptance failures/latency, invalid signature/security events, duplicate/collision events, pending/uncertain transaction age, Get Status reconciliation backlog, amount/currency/order mismatch, PaymentException age, PaymentExceptionReturnPayoutAttempt PENDING/UNKNOWN age, retry-blocked UNKNOWN attempts awaiting bank/provider verification, refund payout processing/UNKNOWN age, verified RefundPayoutException exceptional cash-out, dan reconciliation discrepancy age.
- Outbox queue depth/lag, retry count, dead-letter count, provider delivery failures.
- Media upload/scan backlog, quarantine/rejection, storage capacity.
- Retention job failures, legal hold mismatch, deletion propagation failures.
- Backup freshness, backup failures, restore test result.
- MFA encryption/decryption failure and key version distribution.

Ambang alert, jam paging, kontak eskalasi, SLO, dan target uptime tetap menjadi keputusan deployment. Jangan mengarang SLO production sebelum komitmen anggaran/provider/dukungan klien diketahui.

## 9. Backup, restore, dan pemulihan bencana

- Backup dibuat terpisah untuk setiap instalasi dan dienkripsi.
- Pemulihan satu instalasi tidak boleh memengaruhi instalasi klien lain.
- Kredensial backup dan encryption key dikelola secara terpisah.
- Frekuensi backup database, kemampuan PITR, retensi, backup/versioning object storage, dan strategi lintas region ditentukan setelah provider dipilih.
- RPO/RTO harus disepakati sebelum production launch.
- Latihan restore berkala wajib dilakukan; hasil, durasi, rentang kehilangan data, operator, dan tindakan korektif dicatat.
- Backup bukan pengganti historical records. Arsip Restricted Evidence hanya relevan bagi instalasi yang mengaktifkan capability tersebut; NUN V1 tidak menggunakannya.
- Penghapusan/anonymization harus memiliki kebijakan propagasi ke backup sesuai dasar hukum; jangan menjanjikan pemulihan data yang telah dihapus permanen.
- Setiap instalasi wajib memiliki append-only Recovery Control Journal non-PII pada failure domain independen dari database dan object-storage backup. Journal adalah recovery authority lintas snapshot untuk Identity security state, AuditEvent/Outbox integrity, Legal Hold, dan retention action yang mungkin lebih baru daripada restore point; RetentionSubject/Assignment/Outbox snapshot tidak cukup sebagai satu-satunya ledger.
- Journal mencatat versioned intent/commit/result envelope untuk session revoke/revoke-all, password reset/change, MFA credential enroll/revoke/replace, recovery-code consume/rotate, accepted TOTP counter, User status transition, RBAC grant/revoke, Owner bootstrap/break-glass, Legal Hold OPEN/CLOSE, sensitive AuditEvent, dan Outbox command/target. Envelope hanya berisi sequence, opaque IDs, action code, safe state version/delta, AuditEvent ID+digest, Outbox ID+deduplication key, actor/workload reference, timestamp, dan outcome; tidak pernah password/hash, session token, MFA secret/ciphertext, recovery code/hash, TOTP code, PII, provider payload, storage key, signed URL, atau binary.
- Setiap mutasi security-critical mengikuti write-ahead protocol: durable INTENT sebelum transaksi/mutasi, DB transaction menulis state + AuditEvent + Outbox atomik bila relevan, lalu COMMIT marker ke journal. Intent tanpa bukti commit ditangani konservatif: revocation/disable/revoke/consume dianggap berlaku; grant/reactivation/enrollment/close tidak dianggap berlaku. Ketidakpastian tidak boleh memberi privilege atau melepas hold. Respons sukses untuk mutasi security-critical tidak boleh dikirim sebelum COMMIT marker durable. Outbox consumer tidak boleh mengirim external command sebelum marker terkait tersedia dan tervalidasi. Jika journal unavailable setelah DB commit, operasi tetap dianggap ambiguous/fail-closed; jangan mengirim event eksternal atau melaporkan sukses, dan reconciliation wajib menyelesaikannya.
- Accepted TOTP counter dan recovery-code consumption harus tercermin di journal sebelum autentikasi dianggap sukses, sehingga restore snapshot lama tidak membuka replay window. Password/MFA credential version yang lebih baru daripada DB snapshot membuat credential lama tidak valid; bila material credential baru tidak dapat dipulihkan dari trusted backup/key, paksa reset/re-enrollment terkontrol tanpa bypass MFA.
- Journal mempertahankan sequence dan integrity proof; event audit/outbox diikat dengan ID+digest dan dedup identity agar restore dapat mendeteksi row hilang/rollback dan merekonstruksi hanya metadata/command yang dapat diverifikasi. Journal bukan pengganti payload AuditEvent atau business source facts; jika event/command yang hilang tidak dapat direkonstruksi secara aman, quarantine dan manual reconciliation wajib.
- Journal memakai monotonically increasing sequence, signed/hash-chained records atau integrity mechanism setara, immutable retention/object lock, versioned schema, least-privilege writer/reader, integrity verification, gap/tamper alert, serta retention setidaknya sampai seluruh backup/PITR/object version yang mungkin memuat data terkait expired atau diverifikasi bersih.
- Legal Hold OPEN intent harus dicatat durable sebelum DB commit agar restore dari snapshot lama tetap menahan subject; CLOSED hanya dapat direkonstruksi dari record post-commit yang cocok dengan DB state. Retention action PREPARED dicatat sebelum DB anonymization atau external destructive target mutation; hasil tiap target dicatat sesudah verifikasi. Ambiguity, journal outage, missing sequence, atau integrity failure berarti quarantine/ON_HOLD dan destructive worker OFF. Worker wajib memeriksa sequence/state Legal Hold terbaru dari journal serta DB lock/link state sebelum setiap destructive target; OPEN intent atau close yang belum memiliki COMMIT marker berarti hold aktif. Hold baru dilepas setelah CLOSE marker durable dan subject links cocok.
- Provider journal, signing key custody, replication/failure-domain, and recovery procedure are deployment gates; no journal provider or RPO/RTO is assumed selected.
- Prosedur pemulihan mencakup database, object storage, versi secret/key, API, worker, DNS, dan integrasi notifikasi/provider.

## 10. Keamanan dan penanganan insiden

Runbook minimum untuk insiden:

- Dugaan kompromi akun staf: nonaktifkan/suspend akun, revoke seluruh sesi, rotasi credential/MFA sesuai prosedur pemulihan, dan pertahankan bukti audit yang relevan.
- Kompromi session/token: revoke sesi terdampak, investigasi sumber, dan rotasi secret terkait bila diperlukan.
- Kompromi/kehilangan MFA encryption key: ikuti runbook rotasi/pemulihan berbasis versi; tidak boleh ada bypass plaintext.
- Insiden pembayaran: bekukan workflow transaksi/payout yang terdampak, validasi ulang provider status melalui jalur server-to-server, rekonsiliasi PaymentTransaction/PaymentException/PaymentExceptionReturnPayoutAttempt/PaymentExceptionResolution/RefundPayout/RefundPayoutException, verifikasi transfer ganda melalui bank/provider, dan pertahankan normalized provider/bank audit facts serta AuditEvent. Jangan meminta screenshot atau receipt upload pelanggan sebagai pengganti bukti provider Midtrans.
- Insiden pengungkapan Restricted Evidence (bila capability diaktifkan pada instalasi terkait): batasi akses, pertahankan Legal Hold bila sesuai, dokumentasikan penerima/scope/dasar akses, dan lakukan pemberitahuan mengikuti kebijakan hukum yang berlaku.
- Kebocoran data: isolasi permukaan/storage terdampak, pertahankan log yang telah disanitasi, nilai subjek/kategori data/dasar hukum, dan jalankan proses respons/legal.
- Gangguan provider: pertahankan state transaksi sumber secara durable, lakukan retry melalui Outbox, dan hindari efek bisnis duplikat.
- Kegagalan database/storage: hentikan write yang tidak aman dan pulihkan hanya melalui rencana recovery yang disetujui.

Setiap insiden harus mencatat tingkat keparahan, penanggung jawab insiden, linimasa, instalasi terdampak, cakupan, keputusan, bukti, komunikasi, verifikasi pemulihan, dan tindakan pascainsiden.

## 11. Runbook operasional

Panduan operasi berikut wajib tersedia sebelum production:

1. Provisioning instalasi pertama dan aktivasi Owner.
2. Deploy dan verifikasi release.
3. Penerapan/verifikasi migration serta pemulihan dengan strategi roll-forward.
4. Backup dan restore database.
5. Backup/restore object storage dan pemulihan pemindaian media.
6. Rotasi secret database/provider/MFA encryption.
7. Revoke sesi dan pemulihan akun Admin.
8. Replay Outbox DEAD_LETTER secara aman.
9. Investigasi webhook Midtrans, rekonsiliasi status/PaymentException, dan kegagalan payout refund.
10. Penanganan media yang dikarantina karena malware.
11. Pembukaan/penutupan Legal Hold dan penghapusan berbasis retensi.
12. Penanganan kebocoran data/insiden keamanan.
13. Penonaktifan/pemulihan worker dan pemulihan lease yang kedaluwarsa.

Setiap runbook menjelaskan prasyarat, permission/identity, perintah/tindakan, hasil yang diharapkan, rollback/recovery, kebutuhan audit, pemilik eskalasi, dan verifikasi.

## 12. Daftar periksa kesiapan production

Peluncuran production diblokir sampai seluruh hal berikut terpenuhi:

- [ ] Infrastruktur production/staging dan batas jaringan dipilih serta didokumentasikan.
- [ ] Database per instalasi dan role least-privilege telah diprovisioning.
- [ ] Encryption at rest untuk database, object storage, dan backup diverifikasi; TLS in transit, field-level encryption NIK/alamat, key access/rotation, serta restore compatibility telah diuji.
- [ ] TLS, DNS, CORS, Origin/CSRF, trusted proxy (`TRUST_PROXY`), host allowlist, dan kebijakan cookie telah diverifikasi dari jalur internet hingga aplikasi.
- [ ] Jalur langsung ke backend diblokir; edge proxy menghapus dan menulis ulang forwarded headers; uji spoofed `Forwarded`/`X-Forwarded-*` tidak dapat mengubah client IP, scheme, host, atau Origin decision.
- [ ] Workload principal per kelas job dan per instalasi telah diprovisioning, di-allowlist, dibatasi capability-nya, dirotasi, dan diuji untuk wrong-audience/expired/revoked/unknown identity.
- [ ] Provider callback terikat pada merchant/environment/secret instalasi; payload tenant/resource selector tidak dipercaya; signature, durable inbox, duplicate, collision, dan cross-installation mismatch telah diuji.
- [ ] Secret telah diprovisioning dan prosedur rotasi/pemulihan telah diuji.
- [ ] Policy MFA dan operasi sensitif yang memerlukan step-up telah dikonfigurasi.
- [ ] Durable rate limiting telah diaktifkan.
- [ ] Database migration dan catalog assertion lulus pada PostgreSQL yang menyerupai production.
- [ ] Recovery Control Journal independen tersedia, append-only, integrity-verified, dan retention horizon mencakup seluruh backup/PITR/object version; latihan restore membuktikan Identity session/credential/RBAC reconciliation, AuditEvent integrity, Outbox replay, tombstone, Legal Hold, dan archive reconciliation sebelum traffic dibuka; RPO/RTO disetujui.
- [ ] Kebijakan object storage public/private/restricted dan malware scanning telah diverifikasi; NUN Midtrans tidak mengaktifkan customer payment-proof upload/PAYMENT_PROOF.
- [ ] Outbox/notification worker dan alert dead-letter beroperasi.
- [ ] Log/metric/trace telah direduksi dari data sensitif dan routing alert telah diuji.
- [ ] Retention, Legal Hold, dan propagasi penghapusan beroperasi.
- [ ] Privacy request via kanal resmi NUN dapat diverifikasi dan dipenuhi secara scoped: access/export dengan permission khusus; erasure request melalui review per kategori, Legal Hold, dan financial dependency; semua keputusan tercatat tanpa bypass worker.
- [ ] Security test, concurrency test, E2E smoke test, dan use case kritis lulus.
- [ ] Provisioning Owner dan break-glass access telah diuji.
- [ ] Kontak eskalasi support/insiden dan proses komunikasi klien terdokumentasi.
- [ ] Estimasi biaya dan kepemilikan operasional disetujui.

## 13. Keputusan deployment yang masih terbuka

- Provider hosting/container runtime dan model deployment.
- Provider managed PostgreSQL, versi/region, pooler, serta kemampuan backup/PITR.
- Provider public/private/restricted object storage dan malware scanning.
- Secret manager/KMS dan kepemilikan encryption key.
- DNS, otomatisasi sertifikat TLS, reverse proxy/WAF, dan topologi trusted proxy.
- Penyedia email/notifikasi otomatis, identitas pengirim, dan consent policy sesuai kanal yang benar-benar diaktifkan. Koordinasi peserta/kru melalui WhatsApp tetap dilakukan manual oleh NUN pada V1; tidak ada workflow attendance atau koordinasi WhatsApp otomatis.
- Midtrans telah dipilih sebagai payment gateway V1 untuk QRIS, Virtual Account, dan e-Wallet. Onboarding merchant, credential, webhook, settlement, serta pengujian integrasi masih menjadi gerbang aktivasi; metode tidak boleh dinyatakan aktif sebelum berhasil diverifikasi.
- Platform monitoring/logging/tracing dan kebijakan retensinya.
- RPO, RTO, SLO, jam dukungan, eskalasi alert, dan anggaran operasional.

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


### Restore-time enforcement untuk erasure dan anonymization

Backup/PITR dan object versioning memiliki expiry schedule tersendiri; penghapusan dari database aktif tidak berarti seluruh backup langsung terhapus. Setiap erasure/anonymization yang telah commit harus menghasilkan tombstone/deletion ledger non-PII yang tahan terhadap restore dan mencatat opaque subject/target references serta versi tindakan, tanpa menyimpan payload identitas yang dihapus.

Setelah restore database atau object storage, instalasi wajib masuk quarantine/non-public mode dan seluruh autentikasi Admin/public session establishment tetap ditutup. Sebelum traffic atau worker bisnis dibuka, restore reconciliation memverifikasi dan membaca Recovery Control Journal independen, merekonstruksi security state Identity yang lebih baru daripada restore point (revoke seluruh session termasuk MFA_PENDING secara konservatif, password/MFA credential generation, TOTP replay counter, recovery-code consumption, User status, dan RBAC assignment), merekonsiliasi AuditEvent ID/digest dan Outbox command/dedup identity, lalu merekonstruksi Legal Hold/retention action dan tombstone. Session yang berasal dari snapshot hasil restore tidak pernah dipertahankan; semua user harus autentikasi ulang. Role/status/credential yang ambigu ditolak secara fail-closed. Setelah itu reconcile RetentionAssignment COMPLETED/PROPAGATION_PENDING dan setiap Outbox target terhadap data hasil restore. Journal adalah sumber pemulihan lintas snapshot; DB rows tetap sumber operasional setelah rekonsiliasi. Verifikasi objek/versi yang seharusnya sudah dihapus tidak kembali dapat diakses. Hanya setelah reconciliation dan audit sukses, layanan dapat dibuka. Outbox propagation state juga wajib direkonsiliasi per target dengan tombstone/deletion ledger sebagai sumber kebenaran: status `PROCESSED` dari snapshot Outbox tidak membuktikan target hasil restore masih bersih, terutama bila database dan object storage dipulihkan dari titik waktu berbeda. Untuk setiap target yang mungkin kembali dari backup, sistem harus melakukan verifikasi lalu menerapkan ulang tindakan secara idempoten; target yang sudah bersih diverifikasi tanpa menggandakan efek, sedangkan target gagal/ambigu tetap tertahan dan tidak boleh membuat assignment COMPLETED. Counter assignment dibangun ulang dari hasil verifikasi target, bukan dipercaya mentah dari snapshot lama. Tombstone tidak boleh dihapus sebelum seluruh backup/version yang mungkin memuat data tersebut melewati expiry atau telah diverifikasi bersih. Provider, backup TTL, PITR window, object version expiry, dan RPO/RTO tetap menjadi deployment decisions; tidak boleh dijanjikan immediate purge dari backup yang immutable.


#### Finance evidence archive restore reconciliation extension

A restore involving FinanceEvidenceArchive is not ready for traffic merely because generic deletion tombstones were replayed. While the installation remains quarantine/non-public, reconciliation must compare (a) MediaAsset tombstone and pinned original object version, (b) FinanceEvidenceArchive metadata and exact archive object version/checksum/byte length/MIME/encryption-key reference, (c) complete typed FinanceEvidenceArchiveSource mappings against live Finance source FKs, and (d) Legal Hold state including unresolved legacy subject mappings. VERIFIED metadata with a missing or mismatched archive object is a hard quarantine; an archive object with missing/uncommitted metadata or source mappings is also quarantine. If a deleted original object reappears from backup, deny direct delivery and reapply the tombstone; do not remove a valid archive. If a valid archive is missing from a split-point restore, Finance binary reads remain unavailable until integrity is re-established from a trusted copy. Preserve both copies when hold is active or uncertain. Reconcile per target and audit before opening traffic; no storage key or binary enters logs. Provider-specific archive backup/versioning, expiry, key recovery, and restore drill remain deployment gates; no immediate purge from immutable backup is promised.


### 4.4 MediaAsset lifecycle migration and worker activation gates

For the MediaAsset retention/archive target, the generic release sequence in §4.1 is expanded into independent, ordered gates:

1. Run M0 read-only inventory of MediaAsset/UploadIntent, CMS/Catalog associations, every Finance source FK consumer, Outbox, Retention/Legal Hold, provider object versions, and backup metadata. Record quarantined/unresolved rows; no mutation.
2. Apply additive expand migration for nullable object-version/lifecycle fields, UploadIntent state/timestamps, typed Retention foundations, and archive/source-map tables only after their source dependencies exist. Reuse the existing Outbox table. Keep all new producers and workers disabled.
3. Validate the upgrade path against a populated copy of the supported prior schema, not only an empty PostgreSQL database. Run catalog assertions for every field, nullability, FK/delete action, composite FK, CHECK, partial index, trigger, and function dependency. Resolve violations only through deterministic approved mapping; otherwise quarantine.
4. Deploy compatible API code that rejects missing/unverified lifecycle provenance and enforces asset-wide latches. Verify upload/association/publish/MakeMediaPublic/public-delivery races before enabling API reservation producers.
5. Prove provider object-version pinning, private ACL, encryption/key reference and recovery, checksum/read-back, exact-version absence, and restore reconciliation. Unversioned legacy objects remain no-action.
6. Enable orphan-cleanup and Finance archive-copy producers/consumers independently with small allowlists, bounded concurrency, alerts, and dead-letter review. Never bundle original-object deletion into the first activation.
7. Enable Finance proof resolution from VERIFIED archive only after exact source-map completeness, source-specific authorization/MFA/reason/audit, and RETENTION-MEDIA-009 pass.
8. Enable original-object deletion only as a separate approval after archive verification, Legal Hold race tests, split-point restore drill, and exact-version provider deletion/absence proof. Set irreversible delete-start only after the final DB guard and immediately before external I/O.
9. After each stage, reconcile DB rows against object storage and Outbox states, record migration/artifact/commit/operator/outcome, and preserve quarantine on ambiguity.

A schema migration passing on an empty CI database does not prove populated-client safety. Rollback is forward recovery: never clear a committed asset deletion latch, delete a verified archive, detach Finance source FKs, or remove MediaAsset tombstones to restore an earlier application version.


### API edge, workload, dan tenant deployment boundary

- TRUST_PROXY adalah satu-satunya konfigurasi runtime yang didukung; default 0. Deployment boleh menetapkan exact trusted hop count atau explicit trusted proxy CIDRs. TRUSTED_PROXY_HOPS bukan alias dan harus ditolak oleh deployment config validation. Nilai malformed/boolean trust-all atau forwarded header dari untrusted peer tidak boleh mengaktifkan trust. `main` saat ini membaca TRUST_PROXY tetapi belum memiliki startup schema validation lengkap untuk seluruh nilai. Edge proxy menghapus forwarded headers dari client dan menulis ulang header yang dipercaya.
- APP_PUBLIC_HOSTS dan Origin allowlists adalah konfigurasi per instalasi. Host/origin tidak boleh dipilih oleh request header. HTTPS termination, canonical host, cookie domain/path, dan redirect policy harus diuji pada topologi nyata.
- Admin dan public cookie-capability mutation menggunakan `X-CSRF-Token` HMAC-bound ke session/capability cookie, ditambah exact Origin/Referer validation. Token issuance berasal dari login/MFA promotion/`auth.me`, Open Trip checkout-context bootstrap, dan PrivateTripRequest create/current sesuai API contract; response token no-store, token memory-only, dan per-installation `CSRF_HMAC_KEY_V1` disimpan di secret manager. Token tidak masuk URL/log/analytics; SameSite cookie dan Fetch Metadata hanya defense-in-depth. Browser route E2E wajib membuktikan bootstrap Origin-only, cross-site form/fetch, login-CSRF, missing token, invalid token, cookie rotation/revocation, dan token dari session/capability lain ditolak.
- Setiap worker/service memiliki workload identity stabil yang unik per service dan environment, audience-bound, berumur pendek, dapat dirotasi/dicabut, serta memiliki allowlist action/resource. Worker tidak memakai Admin session, shared default credential, atau identity dari caller-supplied header. Internal queue/outbox payload bukan bukti autentikasi; consumer memverifikasi workload identity sebelum memproses command. Database grants dan secret access dibatasi per workload sesuai operasi minimum.
- Provider callback memiliki provider-specific authentication (signature/secret per merchant + environment), HTTPS-only transport, constant-time comparison, bounded timestamp/replay window bila didukung, stable event identity/idempotency, payload canonicalization, dan secret rotation/revocation. IP allowlist hanya defense-in-depth. Callback tidak boleh mengubah tenant/install context atau status domain dari payload tanpa lookup internal dan invariant validation.
- Tenant isolation V1 adalah deployment boundary: satu klien = satu backend, database, secret set, provider credentials, storage namespace, dan backup/recovery domain. Installation context berasal dari konfigurasi/deployment binding yang tervalidasi, bukan tenantId, installationId, Host, atau header yang dikirim client. Di dalam instalasi, setiap query/command tetap melakukan resource/aggregate ownership scope check; UUID bukan authorization. Shared-database multi-tenant hosting bukan bagian V1 dan memerlukan threat model + desain terpisah.
- Go-live evidence: proxy spoof tests pada jalur langsung dan melalui trusted proxy; CSRF browser E2E; worker credential isolation/revocation; provider signature/secret rotation; negative cross-installation access; serta verifikasi DB/storage/secret isolation antar dua instalasi synthetic. CI unit tests saja bukan bukti bahwa seluruh kontrol ini tersedia.
