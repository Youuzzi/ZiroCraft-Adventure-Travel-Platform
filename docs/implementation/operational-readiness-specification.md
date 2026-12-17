# Spesifikasi Kesiapan Operasional Teknis dan Deployment V1

> **Batas operasional V1:** panduan peserta PRE_TRIP diterbitkan melalui CMS. Koordinasi peserta dan kru internal ditangani NUN di luar Core. Jangan mewajibkan checklist kesiapan PRE_TRIP, pengumpulan bukti, approval, atau gerbang kesiapan. Penugasan kru hanya berupa roster Departure sederhana yang dikelola Admin; konfirmasi, ketersediaan, penggantian, dan komunikasi tetap dilakukan secara offline. Kehadiran/check-in fisik bukan workflow Core V1.


> Status: target operasional dan deployment contract. Infrastruktur/provider, target availability, RPO/RTO, dan biaya deployment belum dipilih. Dokumen ini tidak menyatakan production environment sudah tersedia.

> **Batas bukti pada checkpoint terbaru:** `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` memiliki 120 Prisma models dan 37 migration directories; CI #3428 pada SHA tersebut SUCCESS. CMS Page, Team Directory, Media Runtime lokal, Media Cleanup Worker, dan command backup manual lokal sudah tersedia pada backend `main`. Repository frontend terpisah memiliki scaffold, tetapi belum terintegrasi; Booking/checkout/Midtrans, Catalog/Pricing/Scheduling penuh, generic Booking/Participant retention, Finance archive, restore/PITR, dan production deployment belum terbukti. Keberadaan runtime dan CI tidak menggantikan populated-database preflight, staging, restore drill, atau production evidence. Seluruh butir operasional dan production di dokumen ini tetap target/gate sampai evidence environment tersedia.

## 1. Topologi deployment

Satu instalasi NUN ADVENTURE terdiri dari komponen yang terpisah secara tanggung jawab:
- Public Website: nunadventure.com.
- Admin Dashboard: admin.nunadventure.com.
- Backend API: api.nunadventure.com.
- PostgreSQL database khusus instalasi NUN.
- Private object storage untuk bukti payout refund (`REFUND_PROOF`) dan lampiran biaya (`EXPENSE_ATTACHMENT`) yang digunakan V1. Pembayaran pelanggan NUN V1 memakai Midtrans; tidak ada upload bukti pembayaran pelanggan atau `PAYMENT_PROOF` MediaAsset pada jalur tersebut.
- Worker aktif pada `main`: Outbox/Notification, Media Scanner, Media Variant, dan Media Cleanup. Generic Booking/Participant retention, payment expiry, serta maintenance scheduler belum menjadi runtime V1.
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
| CORS/origin | `CORS_ORIGINS` | Exact origin allowlist; no wildcard credentials. `APP_ALLOWED_ORIGINS` bukan konfigurasi yang dibaca runtime. |
| Session | SESSION_TTL_SECONDS | Range tervalidasi; cookie secure/host-only di production |
| MFA | MFA_CHALLENGE_TTL_SECONDS, MFA_ENCRYPTION_KEY_V1 | Challenge TTL bounded; key secret manager only |
| Browser CSRF | `CSRF_HMAC_KEY` | Dedicated per-installation HMAC key in secret manager; separate from encryption/provider secrets; never in repository/config artifact/log; rotation invalidates tokens derived under prior key. `CSRF_HMAC_KEY_V1` bukan nama environment variable runtime. |
| Database | DATABASE_URL | TLS sesuai provider; least privilege runtime role |
| Storage/Media | `MEDIA_STORAGE_ADAPTER`, `MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, `MEDIA_STORAGE_PUBLIC_BASE_URL`, `MEDIA_CLAMAV_HOST`, `MEDIA_CLAMAV_PORT` | NUN V1 memakai local filesystem + ClamAV; host/port default ClamAV `127.0.0.1:3310`. Provider eksternal bukan prasyarat. |
| Proxy/network | TRUST_PROXY (canonical; exact hop count or trusted CIDRs), APP_PUBLIC_HOSTS | Default trust 0; only TRUST_PROXY is supported; TRUSTED_PROXY_HOPS is unsupported and must fail deployment config validation; edge strips/replaces forwarded headers; no arbitrary forwarded host/proto/client IP |
| Rate limiting | RATE_LIMIT_* | Durable shared backend; thresholds configurable |
| Workers | Per-worker database URL dan konfigurasi lease/retry yang benar-benar didukung runtime | Lease, concurrency, retry dan shutdown bounded. Generic `RETENTION_WORKER_*` tidak tersedia sebagai runtime Booking/Participant pada `main`. |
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

Workflow `main` saat ini menjalankan Rush install, Prisma validation/client generation, PostgreSQL 18.7 migration deployment/catalog assertions, Media Runtime/Team Directory/retention assignment behavior tests, M1–M3 SQL behavior/concurrency tests, Finance importer fixture, backup runtime checks, lint, typecheck, tests, dan build. CI #3428 pada SHA `65e13f52b537bfb7b213f3952837963a36d6e938` SUCCESS. Workflow belum memiliki separate formatting step; jangan melaporkan formatting check aktif sampai workflow benar-benar menambahkannya.

CI yang lulus adalah syarat merge, bukan bukti bahwa deployment production sudah siap.

## 5. Health dan perilaku runtime

- Liveness hanya memeriksa proses hidup dan tidak bergantung pada seluruh dependency.
- Readiness memeriksa dependency kritis yang diperlukan untuk menerima traffic, minimal database.
- Health response tidak menampilkan database host, credentials, SQL, storage keys, internal IP, stack trace, atau secret.
- Shutdown harus berhenti menerima pekerjaan baru, menyelesaikan request yang aman, melepas worker leases, dan menutup DB/storage connections.
- Worker yang berhenti/crash harus memungkinkan lease expiry/reclaim yang aman.

Endpoint health dan detail status mengikuti API contract; monitoring internal boleh memiliki detail lebih lengkap tetapi tetap terautentikasi.

## 6. Background worker dan job terjadwal

Worker workload identity terpisah dari Admin user session. Runtime yang tersedia pada `main` dan target yang belum aktif harus dibedakan:
- Outbox dispatcher dan Notification delivery.
- Media malware scan/quarantine/re-scan.
- **TARGET setelah Booking/Payment runtime tersedia:** terapkan expiry transaksi berdasarkan expiry yang benar-benar dikembalikan/dikonfirmasi Midtrans dan direkonsiliasi melalui callback/Get Status tervalidasi. Jangan membuat TTL lokal 15 menit atau menyimpulkan expiry provider dari TTL instruksi transfer manual lama. Jika provider tidak memberikan expiry yang dapat diverifikasi, jangan mengarang TTL; tetapkan perilaku sebelum aktivasi berdasarkan kemampuan provider. Aturan ini berlaku untuk instruksi awal maupun `BALANCE`; deadline pelunasan H-3 adalah aturan bisnis terpisah. Expiry Private Trip Offer mengikuti `valid_until` yang immutable.
- Rate-limit bucket cleanup.
- MediaAsset retention/cleanup worker tersedia pada `main` setelah PR #137 di-merge. Generic Booking/Participant deletion/anonymization belum diimplementasikan atau diaktifkan dan memerlukan typed retention design, policy/legal basis, populated-data preflight, serta approval terpisah.
- Backup lokal manual `backup:runtime create` dan `verify` tersedia pada `main`; scheduler, off-site replication, PITR, controlled restore, dan restore drill belum tersedia.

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

- Untuk V1 modular monolith, actor `SYSTEM_WORKER` in-process memakai principal internal stabil per instalasi dari trusted application bootstrap; tidak perlu service account, credential jaringan, atau deployment worker terpisah untuk setiap jenis job.
- Media Runtime merupakan pengecualian yang terukur: SQL grants/triggers memakai database capability role sempit untuk scanner, variant processor, delivery manager, public delivery, cleanup, serta cache invalidation bila mode provider diaktifkan. Role ini membatasi mutasi spesifik pada database; bukan worker/service deployment terpisah. `media_retention_manager` hanya untuk provisioning assignment retensi yang telah disetujui, bukan worker rutin. Jangan memperluas pola role per kelas ke Outbox/Payment/Notification tanpa kebutuhan privilege yang nyata.
- Capability aplikasi tetap dibatasi per handler/job type dan resource scope. Principal/actor tidak boleh berasal dari request header, body, queue payload, atau `actor_reference` yang dikirim caller. Jika kelak workload benar-benar dipisah menjadi proses/service deployment independen, barulah provision principal dan credential jaringan terpisah untuk batas proses tersebut.
- Untuk komunikasi lintas proses yang memang diaktifkan, gunakan credential workload yang diverifikasi secara kriptografis (mis. mTLS atau token bertanda tangan berumur pendek dengan issuer, audience, subject, expiry, dan rotation policy).
- Principal harus di-allowlist per instalasi dan dipetakan ke capability/service permission minimum serta resource scope yang dibutuhkan. Worker tidak memperoleh User/session Admin, permission Admin, atau akses lintas instalasi. DB credential tetap least-privilege; workload authentication tidak menggantikan DB grants.
- Queue message hanya membawa opaque command/resource IDs. Consumer mengautentikasi principal, memuat ulang tenant/install scope dan source facts dari database lokal, lalu menolak resource yang tidak cocok. Unknown identity, expired credential, wrong audience, revoked identity, atau missing scope berarti deny/fail-closed dan security event.
- `actor_reference` audit adalah identitas principal yang telah diverifikasi, bukan bukti autentikasi itu sendiri.

### 6.2 Provider callback boundary

- Setiap payment callback endpoint, merchant configuration, credential, inbox/idempotency namespace, dan provider actor mapping terikat pada satu instalasi. Callback tidak memilih tenant/installation melalui body, query, header, atau order reference yang belum diverifikasi.
- Adapter memverifikasi signature dengan secret instalasi aktif, merchant/provider environment, server-issued order/reference, dan seluruh fakta transaksi sebelum melakukan lookup/mutasi. Order/resource lookup dibatasi pada database instalasi endpoint tersebut; mismatch berarti reject/quarantine tanpa cross-installation fallback.
- Provider IP allowlist, bila tersedia, hanya defense-in-depth dan bukan pengganti signature verification. Callback tidak memakai cookie Admin dan tidak mendapat CORS credential. Karena Origin middleware `main` saat ini global, adapter callback belum boleh diaktifkan sebelum middleware diklasifikasikan: hanya exact machine-to-machine callback route yang di-allowlist boleh dikecualikan dari browser Origin/CSRF check, lalu wajib provider signature/merchant/environment authentication. Tidak boleh ada broad `/webhooks/*` atau all-POST bypass; invalid signature tetap ditolak.
- `PROVIDER` AuditEvent actor reference berasal dari adapter/config identity yang tervalidasi, bukan header/nama provider mentah. Durable inbox acceptance dan idempotency tetap wajib sebelum HTTP 2xx.

Jadwal dan worker harus memisahkan expiry transaksi provider dari deadline bisnis H-3. Expiry transaksi mengikuti fakta expiry Midtrans yang terverifikasi dan Get Status/callback reconciliation; tidak ada TTL lokal 15 menit. Pembayaran yang benar-benar terlambat tidak mengaktifkan ulang Booking atau merebut kapasitas secara otomatis; kasus ambigu direkonsiliasi Admin. Instruksi `BALANCE` juga mengikuti expiry provider yang dikonfigurasi/terverifikasi, bukan TTL 15 menit atau H-3. Peserta yang belum melunasi sampai H-3 menjadi `FORFEITED`, slotnya hangus, dan seluruh alokasi dana peserta tersebut tidak dikembalikan. Pembatalan satu peserta tidak membatalkan peserta lain. Jangan membuat pelepasan atau pengalihan slot peserta secara otomatis yang bertentangan dengan kebijakan tersebut.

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

Baseline NUN V1 telah tersedia pada `main` setelah PR #137 di-merge: persistent local filesystem untuk object storage privat, ClamAV lokal untuk malware scanning, local safe-image processing, dan backend public delivery tanpa CDN eksternal. Implementasi tersebut belum membuktikan provisioning staging/VPS. Provider object storage, scanner gateway, atau CDN hanya perlu dipilih jika deployment secara eksplisit menggunakan mode provider; pilihan tersebut bukan prasyarat NUN V1.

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

Kontrak rinci V1 ditetapkan pada [Spesifikasi Backup dan Recovery V1](../operations/backup-and-recovery-v1.md). **Batas implementasi saat ini pada `main`:** tersedia perintah lokal manual `backup:runtime create` dan `verify` untuk membuat serta memverifikasi recovery set PostgreSQL + Media Storage terenkripsi. Scheduler otomatis, salinan off-site, backup history/export CMS, restore orchestration, PITR, snapshot atomik lintas database/media, dan restore drill belum tersedia. Butir di bawah adalah target/gerbang production readiness, bukan klaim capability yang sudah diimplementasikan.

- Setiap instalasi memiliki backup PostgreSQL dan Media Storage terpisah, terenkripsi, serta salinan off-site pada failure domain terpisah dari VPS utama.
- Backup berjalan otomatis sesuai jadwal deployment yang ditetapkan berdasarkan RPO, kapasitas, biaya, dan kemampuan provider. Tidak ada jadwal, provider, atau retensi yang diasumsikan sebelum diputuskan.
- Backup database dan media harus memiliki recovery manifest yang mencatat installation reference, waktu/titik backup, versi schema/aplikasi, cakupan, checksum, serta key version reference tanpa menyimpan secret/PII.
- Backup verification memeriksa artifact, checksum, database readability, media object/version, dan konsistensi recovery set. Restore drill berkala wajib membuktikan artifact dapat dipulihkan.
- Owner dapat meminta manual database export melalui Admin CMS. Backend membuat artifact yang dilindungi, memverifikasi hasil, dan menyediakan download terbatas/berumur pendek. Export bukan pengganti backup otomatis.
- Restore dilakukan melalui prosedur operator deployment, bukan tombol restore bebas di CMS. API ingress, autentikasi, public session establishment, dan worker bisnis dihentikan selama pemulihan.
- Setelah restore, instalasi tetap quarantine/non-public sampai Post-Restore Verification selesai: installation/schema, secret/key, session invalidation, Owner/Identity/RBAC/MFA, AuditEvent/Outbox, Media object/version, Legal Hold/retention/erasure, serta provider side effects.
- V1 tidak membangun Recovery Control Journal (RCJ) independen, write-ahead security journal, atau replay otomatis seluruh mutasi pasca-backup. AuditEvent pada database hasil restore bukan sumber independen untuk membuktikan aktivitas setelah snapshot.
- Jika status Owner/Identity/RBAC, Legal Hold, erasure, Outbox/provider side effect, atau target media tidak dapat diverifikasi dari sumber operasional tepercaya, akses/worker terkait tetap ditahan dan operator melakukan rekonsiliasi manual. Ambiguitas tidak boleh dianggap sebagai status aman.
- Tanpa RCJ, V1 tidak menjamin automatic reconstruction seluruh security state pasca-backup atau zero data loss. RPO/RTO, jadwal, backup retention, key custody, dan sumber verifikasi pasca-restore harus disepakati dan diuji sebelum production launch.
- Backup bukan arsip permanen. Penghapusan/anonymization tetap mengikuti kebijakan dan kewajiban propagasi backup yang telah disetujui; jangan menjanjikan immediate purge dari backup immutable.
- Prosedur pemulihan mencakup database, media storage, versi secret/key, API, worker, DNS, serta integrasi provider/notifikasi.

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
- [ ] Principal worker in-process dibuat hanya oleh trusted bootstrap per instalasi dan setiap handler/job type dibatasi capability/resource scope; tidak ada principal dari caller-controlled input. Jika workload dipisah ke proses/service independen, principal dan credential per batas proses telah diprovisioning serta diuji untuk wrong-audience/expired/revoked/unknown identity.
- [ ] Provider callback terikat pada merchant/environment/secret instalasi; payload tenant/resource selector tidak dipercaya; signature, durable inbox, duplicate, collision, dan cross-installation mismatch telah diuji.
- [ ] Secret telah diprovisioning dan prosedur rotasi/pemulihan telah diuji.
- [ ] Policy MFA dan operasi sensitif yang memerlukan step-up telah dikonfigurasi.
- [ ] Durable rate limiting telah diaktifkan.
- [ ] Database migration dan catalog assertion lulus pada PostgreSQL yang menyerupai production.
- [ ] Backup PostgreSQL dan Media Storage terenkripsi, off-site, terverifikasi, dan memiliki manifest per instalasi; jadwal, retensi backup, RPO/RTO, key custody, dan restore drill disetujui. Manual export CMS terlindungi; controlled restore dan Post-Restore Verification telah diuji. Tanpa RCJ independen, runbook quarantine, session invalidation, verifikasi Owner/Identity/RBAC/MFA, AuditEvent/Outbox, media, Legal Hold/retention, dan provider side effects telah diuji; sumber rekonsiliasi tepercaya serta batas risiko pasca-backup dicatat.
- [ ] Kebijakan object storage public/private/restricted dan malware scanning telah diverifikasi; NUN Midtrans tidak mengaktifkan customer payment-proof upload/PAYMENT_PROOF.
- [ ] Outbox/notification worker dan alert dead-letter beroperasi.
- [ ] Log/metric/trace telah direduksi dari data sensitif dan routing alert telah diuji.
- [ ] Hanya lifecycle retention/Legal Hold yang telah disetujui, memiliki policy/provenance dan berada dalam scope deployment yang benar-benar aktif yang boleh dijalankan; akses dan penghapusan fail-closed saat hold atau provenance tidak pasti. Generic Booking/Participant/Finance retention belum diklaim tersedia. Durasi dan legal basis tiap kategori harus disetujui pemilik yang berwenang sebelum assignment atau destructive action diaktifkan.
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

## 14. Batas dokumen dan referensi operasional

- Variabel environment Identity, trusted proxy, Origin/CSRF, dan provider callback security dimiliki D8 — Spesifikasi Implementasi Identitas dan Keamanan.
- Installation/workload boundary dan isolasi deployment per klien dimiliki D6 — Arsitektur Sistem Backend.
- Restore-time enforcement, Finance evidence archive reconciliation, dan batas backup immutable dimiliki Spesifikasi Backup dan Recovery.
- Urutan migration serta aktivasi MediaAsset/worker dimiliki D9 — Spesifikasi Implementasi Runtime Media.
- Go-live evidence yang wajib dikumpulkan sebelum traffic dibuka: proxy spoof tests pada jalur langsung dan melalui trusted proxy; CSRF browser E2E; trusted `SYSTEM_WORKER` bootstrap, caller-supplied principal rejection, capability/resource scope per handler, dan Media SQL capability grants; provider signature/secret rotation; negative cross-installation access; serta verifikasi DB/storage/secret isolation antar dua instalasi synthetic. CI unit tests saja bukan bukti bahwa seluruh kontrol ini tersedia.

Rincian kebijakan dan kontrak teknis tidak disalin di sini. Dokumen ini hanya mengatur urutan deployment, pemeriksaan operasional, dan bukti kesiapan.
