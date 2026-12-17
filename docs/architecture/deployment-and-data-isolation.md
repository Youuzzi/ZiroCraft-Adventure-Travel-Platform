# Deployment dan Isolasi Data Klien

> Status baseline: model instalasi per klien, database terisolasi, origin/cookie boundary, dan identitas workload internal telah ditetapkan. Provider hosting, managed database, off-site backup, RPO/RTO, observability provider, serta otomasi provisioning production tetap merupakan keputusan operasional yang harus ditutup sebelum go-live.

## Model instalasi

Setiap klien memperoleh instalasi mandiri yang terdiri dari:
- Deployment backend tersendiri.
- Basis data tersendiri.
- Kredensial basis data dan rahasia aplikasi tersendiri.
- Domain/API origin dan konfigurasi integrasi tersendiri.
- Riwayat migrasi tersendiri.
- Backup, retensi, dan prosedur restore tersendiri.
- Akun Owner awal yang identitas dan proses aktivasinya unik.

Tidak ada data bisnis, akun, password, sesi, token, atau rahasia yang dibagikan antarinstalasi.

Batas tenant V1 adalah isolasi deployment/database, bukan shared-database row tenancy. Konteks instalasi ditentukan oleh deployment dan host routing yang tervalidasi; client tidak dapat memilih instalasi melalui tenant header, tenantId, installationId, atau resource ID. Seluruh Admin, public capability, worker, provider callback, backup, dan restore harus tetap berada di database/secret boundary instalasi tersebut. Resource ownership dan relationship tetap diverifikasi server-side meskipun database terpisah. Shared-database multi-tenant mode memerlukan ADR, threat model, dan acceptance adversarial tersendiri sebelum ditawarkan.

## Core dan konfigurasi klien

Core merupakan codebase netral merek milik ZiroCraft. Perbedaan antar klien ditempatkan pada konfigurasi dan data instalasi, bukan hardcode atau fork kode khusus merek.

Template database berarti skema, migrasi, dan baseline data referensi yang aman. Template tidak boleh berisi akun bersama, password default, data pelanggan, transaksi, token, atau rahasia.

## Provisioning instalasi

Proses provisioning harus dapat diulang secara aman dan menghasilkan:
- Database baru dengan hak akses minimum.
- Secret aplikasi unik.
- Konfigurasi domain dan integrasi.
- Migrasi skema yang berhasil.
- Seed data referensi yang aman.
- Satu akun Owner awal dengan identitas yang ditentukan untuk klien.
- Tautan aktivasi atau kredensial acak sekali pakai dengan masa berlaku.
- Verifikasi kesehatan, versi skema, dan kontrol keamanan dasar.

Owner wajib menyelesaikan aktivasi atau mengganti password sebelum menggunakan akun secara normal.

## Origin website, API, dan cookie publik

Alur checkout anonim dan akses Booking menggunakan cookie host-only Secure/HttpOnly. Karena itu, website publik dan API setiap instalasi wajib ditempatkan pada origin yang same-site (misalnya `www.klien.tld` dan `api.klien.tld`) atau API disajikan melalui reverse proxy first-party di bawah situs yang sama. Jangan mengandalkan third-party cookie atau melemahkan kontrol cookie untuk mengatasi domain deployment yang tidak sesuai. Credentialed CORS hanya mengizinkan origin website yang terdaftar; mutasi publik tetap memerlukan validasi Origin dan perlindungan CSRF. Cookie tidak dibagikan antarinstalasi. Provider callback menggunakan endpoint/credential/merchant configuration per instalasi dan signature/provider authentication; callback payload tidak menentukan tenant atau target resource. Worker in-process V1 memakai satu principal `SYSTEM_WORKER` stabil per instalasi dengan capability per handler, tanpa Admin session atau cross-installation privilege.

## Backup dan pemulihan

Kontrak operasional kanonis berada pada [Spesifikasi Backup dan Recovery V1](../operations/backup-and-recovery-v1.md) dan D9. Bagian ini hanya menetapkan batas arsitektur isolasi backup per instalasi; RPO/RTO, provider off-site, key custody, dan restore drill belum dianggap selesai sebelum bukti environment tersedia.

- Automatic backup PostgreSQL dan Media Storage dilakukan per instalasi, terenkripsi, diverifikasi, dan memiliki salinan off-site di luar failure domain VPS utama.
- Owner dapat meminta manual database export melalui Admin CMS; export bukan pengganti backup otomatis.
- Restore dijalankan operator melalui prosedur terkendali, bukan tombol restore bebas di CMS.
- Setelah restore, API/authentication/worker tetap quarantine sampai pemeriksaan Identity/RBAC/MFA, AuditEvent/Outbox, media, Legal Hold/retention, dan provider side effect selesai.
- RCJ independen tidak dibangun pada V1. Tanpa RCJ, sistem tidak menjanjikan automatic reconstruction perubahan keamanan setelah backup point; ketidakpastian harus ditahan dan direkonsiliasi secara manual.
- Jadwal, retensi, RPO/RTO, off-site provider, key custody, dan restore drill ditetapkan sebelum production launch.

## Migrasi dan rilis

- Migrasi skema diberi versi dan disimpan bersama kode.
- Migrasi diuji pada database kosong dan jalur upgrade yang didukung.
- Rilis Core tidak boleh mengasumsikan seluruh klien sudah berada pada versi skema yang sama.
- Strategi deployment harus mendefinisikan urutan backup, migrasi, verifikasi, dan rollback/roll-forward.
- Perubahan yang tidak dapat di-rollback harus memiliki prosedur pemulihan eksplisit.

## Infrastruktur yang belum diputuskan

- Penyedia hosting/container runtime.
- Penyedia/model operasional PostgreSQL managed atau self-hosted untuk production.
- Provider managed/object storage bukan prasyarat V1; runtime media saat ini memakai persistent local filesystem privat. Pilihan provider eksternal hanya dibuka bila ada kebutuhan migrasi dari baseline lokal yang disetujui.
- Secret manager.
- Domain, TLS, DNS, dan reverse proxy.
- Observability, alerting, dan log retention.
- Target backup, RPO, dan RTO.
- Mekanisme provisioning otomatis.


## Spesifikasi operasional rinci

Prinsip deployment dan isolasi per klien pada dokumen ini diperinci melalui [Spesifikasi Operational Readiness dan Deployment V1](../implementation/operational-readiness-specification.md). Infrastruktur/provider, RPO/RTO, SLO, dan biaya tetap menunggu keputusan deployment.


## API edge dan identitas workload internal

- Reverse proxy adalah trust boundary. Proxy harus menghapus dan menulis ulang Forwarded/X-Forwarded-*; backend hanya mempercayai peer/hop/CIDR eksplisit. Konfigurasi kanonis hanya `TRUST_PROXY` dengan default 0; `TRUSTED_PROXY_HOPS` bukan alias yang didukung dan harus ditolak oleh deployment config validation. Main saat ini hanya membaca `TRUST_PROXY`. Host publik dan Origin berasal dari allowlist per instalasi, bukan request header.
- Cookie-authenticated mutation wajib memakai synchronizer CSRF token yang terikat session atau public capability, ditambah Origin/Referer exact allowlist. SameSite dan Fetch Metadata hanya defense-in-depth. Server-to-server worker/provider endpoint tidak memakai cookie session.
- Target V1 modular monolith memakai satu principal in-process `SYSTEM_WORKER` yang stabil per instalasi dan dibuat hanya oleh trusted application bootstrap. Setiap handler/job type dibatasi capability dan resource scope; caller tidak dapat memasok principal melalui header/body/queue payload. Outbox payload bukan credential dan worker tidak memakai Admin account. Media Runtime pada `main` memiliki database capability roles sempit untuk operasi yang ditegakkan SQL grants/triggers (scan, variant, delivery/public-read, cleanup, serta cache invalidation provider-only); capability tersebut bukan service/worker deployment terpisah. Credential jaringan tersendiri baru diperlukan jika suatu worker kelak dipisahkan menjadi proses/service deployment independen.
- Perintah operasional `SYSTEM_IMPORT` Finance adalah batas proses CLI yang eksplisit, bukan worker background generik: ia memakai login PostgreSQL `finance_reconciliation_importer` khusus per instalasi karena trigger memvalidasi `session_user` dan membatasi grants secara SQL. Ini pengecualian capability yang dibuktikan kebutuhan keamanan; jangan menggeneralisasikannya menjadi login/role per job untuk Outbox, Payment, atau Notification.
- Provider callback memakai HTTPS dan signature/authentication spesifik provider + merchant/environment, constant-time verification, idempotency/replay protection, serta rotasi secret. IP allowlist bukan pengganti signature.
- Installation context ditentukan oleh deployment binding tepercaya. V1 tidak menyediakan shared-database multi-tenant partitioning: setiap klien memiliki backend, DB, secrets, provider credentials, storage namespace, dan backup/recovery domain terpisah. RCJ independen bukan komponen V1. Dalam satu instalasi, resource ownership checks tetap wajib; client-supplied tenant/install identifiers tidak pernah mengubah scope.
- Sebelum go-live, jalankan negative tests pada proxy spoofing, CSRF browser flows, trusted worker bootstrap, caller-supplied identity rejection, capability/resource scope per handler, dan SQL grants Media Runtime, provider callback replay/rotation, resource-scope isolation, dan restore antar instalasi.
