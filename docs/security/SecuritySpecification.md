# Spesifikasi Keamanan ZiroCraft Adventure Travel Platform

> Dokumen ini menetapkan kontrak keamanan Identity & Access untuk setiap instalasi klien: sesi, MFA, pemulihan, CSRF/Origin, pembatasan laju permintaan, pengelolaan secret/kunci, audit, dan siklus hidup staf, serta perlindungan PII/NIK. Status implementasi, SHA persis, PR/CI, bukti pengujian, dan verifikasi lingkungan hanya dicatat pada tracker `ImplementationProgress.md`.

## 1. Tujuan dan batas

Identity & Access bertanggung jawab atas login, sesi, logout, pendaftaran MFA TOTP/tantangan login/pemulihan/step-up, siklus hidup staf, pemberian role/permission, pencabutan sesi, konteks autentikasi, dan audit keamanan.

Domain lain tidak boleh membaca hash kata sandi, token sesi, secret MFA, kode pemulihan, atau menulis tabel Identity secara langsung. Mereka menggunakan AuthenticatedUser, kebijakan izin, RequireStepUp, dan antarmuka aplikasi milik Identity.

## 2. Batas kepemilikan dan kepercayaan

Identity & Access menjadi satu-satunya pemilik autentikasi, sesi, MFA, kredensial, serta penetapan role/permission. Domain lain hanya mengonsumsi konteks yang telah terautentikasi serta antarmuka otorisasi; domain tidak membaca atau menulis tabel kredensial/sesi secara langsung. Kepercayaan terhadap proxy, origin, cookie, dan worker mengikuti kontrol eksplisit pada bagian berikutnya dan tidak boleh berasal dari header/body/muatan queue yang dikendalikan pemanggil.

## 3. Kontrak sesi dan cookie

### 3.1 Token sesi

- Buat token dengan byte acak yang aman secara kriptografis; token tidak boleh berasal dari ID pengguna, timestamp, email, atau referensi Booking.
- Basis data menyimpan hash token (token_hash), bukan token dalam bentuk teks asli.
- Token tidak boleh muncul pada log, AuditEvent, isi respons, error, Outbox payload atau analitik.
- Sesi memiliki expires_at, revoked_at, kepemilikan pengguna, dan tingkat autentikasi; sesi MFA_PENDING juga termasuk sesi yang harus dicabut.
- Logout/pencabutan sesi idempoten; sesi yang telah dicabut tidak dapat digunakan kembali.
- Setiap permintaan autentikasi memeriksa status User terkini dan revoked_at pada sesi; cache tidak boleh membuat status lama tetap berlaku.
- Transisi ACTIVE→SUSPENDED/DISABLED dan pencabutan seluruh session (termasuk MFA_PENDING) dilakukan dalam satu transaksi bersama AuditEvent. Jika audit gagal, transisi dibatalkan.
- Aktivasi kembali SUSPENDED→ACTIVE tidak menghidupkan sesi lama; user harus login kembali dan menyelesaikan MFA sesuai kebijakan.
- User berstatus SUSPENDED/DISABLED tidak boleh login, menyelesaikan MFA_PENDING, atau memakai sesi aktif.
- Setiap pencabutan satu/seluruh sesi, pengaturan ulang/perubahan kata sandi, siklus hidup kredensial MFA, penggunaan/rotasi kode pemulihan, counter TOTP yang telah diterima, perubahan status User, RBAC grant/revoke, bootstrap Owner, dan peristiwa akses darurat wajib menghasilkan AuditEvent sesuai kontrak tindakan sensitif. Mutasi database dan AuditEvent tetap atomik bila keduanya merupakan satu use case. AuditEvent pada database aktif adalah audit operasional, bukan jurnal yang berdiri sendiri lintas snapshot.
- V1 tidak menggunakan Jurnal Kendali Pemulihan yang berdiri sendiri dan tidak menjanjikan pemutaran ulang otomatis atas mutasi keamanan setelah titik pemulihan. Setelah pemulihan, seluruh sesi dari snapshot dianggap tidak tepercaya dan harus dibatalkan sebelum autentikasi dibuka. Owner, akun dengan hak istimewa, status User, RBAC, MFA, dan kredensial pemulihan harus diverifikasi melalui sumber operasional tepercaya; bila tidak dapat dipastikan, akses dengan hak istimewa tetap ditolak sampai prosedur pemulihan pemasangan menyelesaikan verifikasi/reset/re-enrollment. Tidak ada kata sandi bawaan atau MFA bypass.

### 3.2 Cookie

Kontrak untuk lingkungan produksi:

- Nama cookie khusus host \_\_Host-zc_admin_session.
- Secure, HttpOnly, SameSite=Lax, Path=/, tanpa Domain.
- Jangan menyimpan token sesi pada localStorage/sessionStorage.
- Pengembangan boleh memakai nama cookie non-\_\_Host- dan tanpa Secure hanya pada localhost.
- Cookie dibersihkan saat logout, sesi tidak valid, kedaluwarsa, atau dicabut.
- Respons autentikasi/sesi wajib Cache-Control: no-store.

Branch pengganti memakai \_\_Host-zc_admin_session untuk produksi dan zc_admin_session untuk non-produksi. SESSION_TTL_SECONDS bawaan 28.800 detik dan dibatasi 900–604.800 detik.

### 3.3 Sesi tantangan MFA_PENDING

- Login dengan akun MFA aktif menghasilkan sesi dengan tingkat autentikasi MFA_PENDING; bukan sesi Admin penuh.
- MFA_CHALLENGE_TTL_SECONDS bawaan 300 detik, konfigurasi dibatasi 60–900 detik.
- challenge_expires_at merupakan batas waktu yang terpisah dari sessions.expires_at.
- Sesi MFA_PENDING hanya boleh digunakan oleh endpoint challenge yang ditentukan secara eksplisit: TOTP verify atau recovery verify.
- Semua endpoint Admin biasa wajib menolak MFA_PENDING, walaupun cookie/sesi belum kedaluwarsa.
- Challenge tidak boleh diperpanjang oleh aktivitas permintaan.
- Challenge kedaluwarsa harus ditolak di sisi server; cabut sesi/hapus cookie sesuai siklus hidup.
- Challenge tidak boleh mengembalikan daftar izin atau data Admin sebelum MFA selesai.

challenge MFA wajib memiliki masa kedaluwarsa yang diperiksa secara atomik; autentikasi normal menolak sesi MFA_PENDING dan challenge kedaluwarsa tidak dapat dipromosikan.

## 4. Verifikasi TOTP dan anti-replay

### 4.1 Parameter TOTP

Baseline TOTP yang dibawa dari implementasi awal:

- Secret acak 160-bit.
- 6 digit.
- Periode 30 detik.
- SHA-1 untuk interoperabilitas aplikasi autentikator umum.
- Jendela toleransi ±1 langkah waktu untuk toleransi clock skew.
- Secret disimpan dalam bentuk terenkripsi, bukan teks asli.

### 4.2 Kontrak pencocokan counter

`TotpService.matchCounter()` mengembalikan counter yang cocok atau null:

- Masukan: secret, kode yang diberikan, dan waktu saat ini.
- Keluaran: counter yang cocok pada jendela waktu yang valid; null jika tidak valid.
- Lapisan aplikasi harus mengetahui counter yang digunakan.

### 4.3 Penggunaan counter secara atomik

Setiap penerimaan TOTP (konfirmasi pendaftaran, challenge login, step-up) harus mengonsumsi counter secara monotonik pada kredensial yang sama.

Kontrak database:

1. Tentukan counter kandidat yang cocok dari layanan TOTP.
2. Dalam transaksi PostgreSQL, kunci baris kredensial atau gunakan pembaruan bersyarat.
3. Perbarui hanya jika last_accepted_counter IS NULL atau last_accepted_counter lebih kecil dari matchedCounter.
4. Pastikan tepat satu baris berubah.
5. Jika tidak ada baris yang berubah, kode sudah pernah digunakan atau lebih lama dan permintaan ditolak.
6. Perbarui counter, sesi/tingkat autentikasi atau timestamp step-up, dan AuditEvent dalam batas transaksi yang sama.

Contoh compare-and-set secara konseptual: UPDATE mfa_credentials SET last_accepted_counter = matchedCounter WHERE id = credentialId AND revoked_at IS NULL AND verified_at IS NOT NULL AND (last_accepted_counter IS NULL OR last_accepted_counter < matchedCounter). Penerimaan hanya berhasil jika jumlah baris = 1.

Dua permintaan yang berjalan bersamaan dengan kode/langkah waktu yang sama tidak boleh sama-sama berhasil. Counter yang lebih lama tidak boleh diterima setelah counter yang lebih baru. Saat enrollment dikonfirmasi, counter untuk kode pendaftaran juga harus dikonsumsi agar kode yang sama tidak dapat langsung dipakai kembali untuk login/step-up.

### 4.4 Siklus hidup counter dan kredensial

- Kredensial yang dicabut tidak dapat diverifikasi.
- Penggantian kredensial tidak boleh membuat dua kredensial TOTP aktif tanpa alasan/kebijakan eksplisit.
- Pencabutan/penggantian kredensial harus mengaudit pelaku, alasan, dan sasaran.
- Penggantian kredensial/revocation memicu pencabutan sesi sesuai kebijakan.
- Sumber waktu server harus tersinkronisasi; waktu browser tidak dipercaya.

`TotpService` mengembalikan counter yang cocok dan melakukan pembaruan bersyarat `last_accepted_counter` pada transaksi PostgreSQL; counter dikonsumsi pada konfirmasi pendaftaran, challenge login, dan step-up. Pengujian penerimaan PostgreSQL membuktikan replay counter yang sama hanya dapat dikonsumsi satu kali pada dua koneksi independen.

## 5. Siklus hidup kode pemulihan

- Buat 10 kode pemulihan dengan byte acak yang aman secara kriptografis.
- Kode pemulihan hanya ditampilkan sekali setelah pendaftaran/rotasi berhasil.
- Basis data menyimpan hash kode, bukan teks asli.
- Kode bersifat sekali pakai; konsumsi dilakukan atomik di PostgreSQL.
- Kode lama/terpakai/dicabut tidak dapat digunakan kembali.
- Respons, log, audit, analitik, kesalahan, dan telemetri tidak boleh menyimpan kode pemulihan.

### 5.1 Endpoint rotasi kode pemulihan

Endpoint tujuan: POST /auth/mfa/recovery/rotate.

Persyaratan:

1. Sesi penuh yang telah terautentikasi, bukan MFA_PENDING; route terikat pada pengguna saat ini dan tidak menerima target user ID.
2. Kepemilikan sesi penuh pengguna saat ini (bukan staff RBAC permission) dan step-up MFA terbaru dari sesi yang sama.
3. Dalam satu transaksi: kunci user/kredensial, cabut seluruh kode pemulihan lama yang belum digunakan, buat/hash/simpan kumpulan baru, tulis AuditEvent.
4. Kembalikan kode dalam bentuk teks asli satu kali saja setelah commit.
5. Jika transaksi gagal, set lama tetap valid dan tidak boleh terjadi kondisi tanpa kode pemulihan.
6. Permintaan rotasi yang berjalan bersamaan harus menghasilkan satu hasil yang sah; permintaan kedua ditolak atau diulang secara idempoten.
7. Rotasi tidak boleh mengubah secret TOTP atau mematikan MFA.

Kontrak `POST /auth/mfa/recovery/rotate` dibatasi pada sesi pengguna sendiri yang telah terautentikasi dan step-up TOTP terbaru (login dengan kode pemulihan tidak cukup), memakai `recovery_codes.revoked_at`; kumpulan lama dicabut dan kumpulan baru dibuat dalam transaksi yang sama. Kesegaran verifikasi dikonsumsi setelah rotasi agar permintaan yang berjalan bersamaan berikutnya harus melakukan step-up baru. Pengaturan ulang kode pemulihan oleh Admin (misalnya user kehilangan authenticator dan semua kode pemulihan) adalah alur kerja yang berbeda yang memerlukan verifikasi identitas yang kuat, dual control/kebijakan, audit dan pencabutan sesi.

## 6. Autentikasi step-up

- Endpoint: POST /auth/mfa/step-up.
- Request berisi TOTP code; response tidak mengembalikan secret.
- Step-up yang berhasil menyimpan `mfa_verified_at` dan `mfa_method` pada sesi yang sedang digunakan.
- RequireStepUp(maxAgeSeconds) + StepUpGuard melindungi operasi sensitif.
- Default masa berlaku verifikasi: 300 detik; nilainya harus dibatasi dan tidak boleh dikirim bebas oleh klien.
- Step-up masa berlaku verifikasi harus berasal dari sesi aktif yang sama; verifikasi MFA pada session lain tidak boleh memenuhi guard.
- Step-up wajib menggunakan anti-replay counter consumption yang sama.
- MFA dinonaktifkan atau tidak ada/kedaluwarsa masa berlaku verifikasi pada operasi yang mewajibkan step-up harus ditolak.

Operasi minimum yang mewajibkan step-up:

- Pemberian/pencabutan role serta penonaktifan/penangguhan staf.
- Rotasi kode pemulihan oleh pengguna yang sedang login mewajibkan step-up TOTP terbaru pada sesi yang sama. Pencabutan/penggantian kredensial MFA bukan operasi Admin V1; tindakan tersebut tetap diblokir sampai gerbang kebijakan terpisah pada §11.3 disetujui.
- Verifikasi pembayaran.
- Persetujuan refund dan pencairan dana.
- Pembuatan Finance report export (`finance.report.export`) dan pengunduhan artefak (`finance.report.download`) mewajibkan TOTP step-up terbaru pada sesi yang sama (maksimum 300 detik) serta alasan 8–500 karakter yang dicatat dalam AuditEvent; pembacaan status job hanya memerlukan `finance.report.export`.
- Akses penuh ke identitas peserta yang sensitif (`participant.identity.read_full`). Pemenuhan permintaan akses privasi yang mencakup identitas lengkap mewarisi izin dan step-up terbaru ini.
- Peninjauan penghapusan data pribadi (`participant.privacy.erasure.review`) memerlukan step-up TOTP terbaru pada sesi yang sama, alasan, referensi permintaan yang telah diverifikasi, peninjauan dependensi sesuai cakupan/Legal Hold, dan AuditEvent; peninjauan tidak menjalankan penghapusan atau mengubah RetentionAssignment.
- akses/pengungkapan Restricted Evidence hanya bila kapabilitas generik tersebut diaktifkan oleh kebijakan instalasi; tidak menjadi kebutuhan checkout NUN V1.
- pembukaan/penutupan Legal Hold dan persetujuan kebijakan retensi.
- pemutaran ulang dead-letter Outbox.
- publikasi/ekspor berdampak tinggi bila kebijakan mengharuskan.

## 7. Origin, CORS, dan CSRF

Semua permintaan browser ke API Admin menggunakan cookie sesi. Karena itu request mutation wajib memiliki perlindungan origin.

Aturan:

1. Daftar izin CORS berisi origin yang ditentukan secara tepat; tidak menggunakan wildcard dengan credentials.
2. Untuk metode yang mengubah data (POST/PUT/PATCH/DELETE), validasi Origin terhadap daftar izin.
3. Jika Origin tidak tersedia, validasi origin dari Referer secara ketat; bila keduanya tidak ada, tolak mutasi yang menggunakan autentikasi cookie.
4. Origin yang tidak sesuai format, bernilai null, tidak masuk daftar izin, berasal dari situs lain, atau tidak cocok harus ditolak.
5. Mutasi login/pendaftaran/pemulihan/step-up juga dilindungi terhadap CSRF saat login dan penyalahgunaan origin.
6. GET/HEAD/OPTIONS tidak boleh memiliki efek samping.
7. Sec-Fetch-Site dapat menjadi pertahanan berlapis, bukan pengganti daftar izin.
8. X-Forwarded-\* hanya dipercaya dari proxy yang dikonfigurasi; jangan menerima host/proto forwarded sembarang dari internet.
9. Kebijakan Origin/CSRF berlaku pada route peramban yang memakai cookie sesi atau kapabilitas publik. Callback penyedia mesin-ke-mesin tidak memakai cookie dan tidak memerlukan Origin/Referer; route tersebut hanya boleh dikecualikan melalui klasifikasi/daftar izin route secara eksplisit dan wajib menjalankan autentikasi signature penyedia sebelum penerimaan yang tersimpan secara permanen. Jangan membuat pengecualian luas/global.
10. CORS dan validasi Origin adalah kontrol yang berbeda; mengaktifkan CORS tidak otomatis mengamankan CSRF.

Implementasi kebijakan Origin yang telah merged ke main membandingkan Origin dengan daftar konfigurasi secara tepat; jika Origin tidak ada, middleware memakai origin hasil parse Referer. pengujian helper kebijakan mencakup origin yang diizinkan, metode aman tanpa header, fallback ke Referer, header tidak tersedia, nilai `null`, Referer yang tidak sesuai format, origin tidak tepercaya, dan tidak fallback saat Origin yang diberikan tidak valid. Pengujian middleware mencakup Origin yang masuk daftar izin, header tidak tersedia, serta Origin tidak tepercaya meskipun Referer daftar izined. `main.ts` hanya mewajibkan `CORS_ORIGINS` tidak kosong pada produksi; kode sumber belum memvalidasi bahwa setiap entri adalah origin web yang konkret. Karena itu konfigurasi pemasangan harus mengecualikan nilai `null`, wildcard, dan entri yang tidak sesuai format. pengujian E2E dan middleware browser masih diperlukan.

Kontrak CSRF V1 untuk mutasi browser yang menggunakan cookie sesi aktif mewajibkan token synchronizer `X-CSRF-Token` yang terikat pada cookie sesi, bersama validasi Origin secara tepat dan ketat fallback ke Referer hanya bila header Origin tidak ada. Mutasi cookie kapabilitas publik adalah target terpisah dan memerlukan pengikatan token/guard khusus kapabilitas sebelum runtime-nya diaktifkan; khusus sesi `CsrfGuard` pada main tidak mencakupnya. Token tidak boleh ditempatkan di URL/body/query/log/analitik; respons token menggunakan `Cache-Control: no-store` + `Vary: Cookie, Origin`; token dibandingkan dengan waktu konstan. Jika Origin tersedia tetapi tidak sesuai format/bernilai null/tidak termasuk daftar izin, permintaan ditolak walaupun Referer tampak valid. Jika Origin dan Referer sama-sama tidak ada, permintaan ditolak.

**Kontrak penerbitan/pemulihan token:** server menghitung token yang tidak dapat ditebak menggunakan kunci khusus CSRF untuk setiap instalasi, cookie, dan secret cookie asli; kunci tidak dibagikan dengan secret enkripsi/penyedia. Token tidak disimpan dalam bentuk teks asli dan tidak dapat dipakai tanpa otoritas cookie yang cocok. Token tetap konsisten untuk cookie yang sama agar beberapa tab tidak saling membatalkan; rotasi/pencabutan cookie otomatis membuat token lama tidak valid.

- Login Admin adalah bootstrap yang hanya memeriksa origin karena tidak memiliki cookie sesi sebelumnya. `POST /auth/login` mengembalikan `csrfToken` no-store yang terikat pada cookie sesi baru, termasuk `MFA_PENDING`. `POST /auth/mfa/verify` dan `/auth/mfa/recovery` wajib memakai token challenge; respons sukses merotasi/mempromosikan cookie sesi dan mengembalikan token baru. `GET /auth/me` mengembalikan token yang masih berlaku no-store agar frontend dapat pulih setelah reload. Seluruh mutasi sesi Admin yang mengubah data harus memakai header tersebut.
- Open Trip dan Private Trip katalog checkout: `POST /public/checkout/contexts` adalah bootstrap origin-only ketika belum ada cookie context; target keduanya berupa Departure. Respons no-store mengembalikan token yang terikat pada cookie context; `POST /public/bookings` wajib memakai token tersebut. PrivateTripRequest/Offer tetap legacy/deferred.
- Alur kapabilitas PrivateTripRequest/Offer adalah legacy/deferred dan tidak aktif pada NUN V1. Private Trip katalog publik menggunakan checkout context dan PublicBookingAccessGrant pada alur Booking standar.
- Penerimaan undangan dan permintaan/konfirmasi pengaturan ulang kata sandi tidak menggunakan cookie sesi; gunakan Origin/Referer secara tepat, token sekali pakai yang terikat pada operasi, rate limit, dan no-store, bukan token synchronizer.

Login, logout, pendaftaran/challenge MFA, recovery, dan step-up tetap dilindungi terhadap CSRF saat login sesuai kontrol yang dipasang pada masing-masing route. CORS bukan perlindungan terhadap CSRF; `Sec-Fetch-Site` dan `SameSite=Lax` hanya pertahanan berlapis. Tidak ada CSRF global `APP_GUARD` pada `AppModule`. Setiap mutasi browser berautentikasi cookie yang mengubah data wajib memakai synchronizer-token `CsrfGuard` yang terikat pada otoritas sesi/kapabilitas; middleware Origin, CORS, `Sec-Fetch-Site`, dan `SameSite=Lax` hanya pertahanan berlapis. Penerimaan undangan/pengaturan ulang kata sandi yang tidak memakai cookie sesi menggunakan Origin/Referer secara tepat, token operasi, dan rate limit. Callback penyedia merupakan batas mesin-ke-mesin yang terpisah dan tidak boleh mewarisi Admin session/cookie guard. Daftar route, skenario penerimaan positif/negatif, dan kriteria penerimaan rilis dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md); status guard dan hasil pemeriksaan aktual untuk setiap route hanya dicatat pada `ImplementationProgress.md`.

Kontrak proxy tepercaya: aplikasi hanya mempercayai header forwarded dari proxy ingress yang secara eksplisit dikonfigurasi melalui `TRUST_PROXY` kanonis. Nilai bawaan `0` berarti tidak mempercayai header forwarded. Nilai boolean `true` dilarang. Proxy di sisi tepi jaringan menghapus header forwarded dari klien dan menulis ulang nilai yang tepercaya; akses langsung ke aplikasi diblokir. `request.ip`, skema HTTPS, host, redirect, cookie/keputusan keamanan, dan cakupan IP untuk pembatasan laju tidak boleh dipengaruhi header yang dipalsukan dari internet. Host/origin tetap dibandingkan dengan daftar izin konfigurasi instalasi.

Klasifikasi route: route browser berbasis cookie/kapabilitas wajib memeriksa Origin/Referer secara tepat dan menggunakan CSRF. Hanya route callback mesin-ke-mesin yang terdaftar secara eksplisit dapat dikecualikan dari pemeriksaan origin browser dan wajib memakai autentikasi signature penyedia/merchant/lingkungan. Callback tidak boleh memiliki cookie sesi, tidak boleh memakai kredensial CORS, dan tidak boleh mengakses guard Admin. Signature tidak valid tetap ditolak walaupun route termasuk daftar izin callback. NUN V1 hanya mengecualikan exact `POST /api/v1/public/payments/midtrans/notifications`; route lain, method lain, dan path turunan tetap mengikuti Origin/CSRF browser. Jangan mengecualikan semua `/webhooks/*` atau semua POST.

Workload auth V1 mengikuti batas modular monolith: worker in-process memakai satu principal `SYSTEM_WORKER` internal stabil per instalasi yang hanya dibuat oleh bootstrap aplikasi tepercaya. Setiap jenis handler/job tetap dibatasi capability dan cakupan sumber daya; caller tidak dapat memasok principal melalui header/body/queue payload. Media Runtime mempertahankan database capability roles sempit yang ditegakkan SQL grants/triggers untuk scanner, variant processor, delivery manager, public delivery, cleanup, dan cache invalidation provider-only; ini adalah pembatasan mutasi DB, bukan deployment worker/service terpisah. `media_retention_manager` hanya untuk provisioning assignment retensi yang disetujui. Jangan membuat akun layanan, token bertanda tangan, mTLS, atau role DB per kelas untuk worker generik lain tanpa kebutuhan privilege yang nyata. Jika kelak worker dipisah menjadi proses/service deployment independen, setiap batas proses tersebut wajib memiliki principal/credential sendiri dengan installation binding dan validasi issuer/audience/expiry atau peer identity mTLS. Audit `actor_reference` hanya merekam principal internal yang dibuat trusted bootstrap. Callback penyedia tetap memakai adapter identity dan signature/autentikasi penyedia, bukan workload token Admin atau pengecualian cookie/Origin.

### Trusted proxy, cookie CSRF, dan batas asal permintaan

- TRUST_PROXY adalah satu-satunya konfigurasi runtime yang didukung untuk Express/Nest proxy trust. Nilainya harus berupa secara tepat hop count atau explicit proxy tepercaya CIDR set; bawaan 0. TRUSTED_PROXY_HOPS bukan alias yang didukung dan harus ditolak oleh validasi konfigurasi pemasangan. Startup/deployment validation wajib menolak nilai tidak sesuai format, boolean true, wildcard, dan trust-all; silent fallback tidak diizinkan.
- Edge proxy wajib menghapus klien-supplied Forwarded/X-Forwarded-\* lalu menulis ulang nilai canonical. App hanya menerima forwarded host/proto/klien IP dari peer proxy yang berada pada trust set; canonical public host berasal dari konfigurasi instalasi, bukan Host/forwarded host request.
- Origin/Referer secara tepat daftar izin tetap wajib untuk unsafe cookie-terautentikasi methods. Browser cookie mutation juga wajib menggunakan synchronizer CSRF token yang terikat pada sesi aktif (tidak di URL; response Cache-Control: no-store; perbandingan waktu konstan). Missing/ketidaksesuaian token ditolak. SameSite cookie dan Sec-Fetch-Site hanya pertahanan berlapis. Login, logout, enrollment, recovery, dan step-up memiliki perlindungan CSRF saat login yang setara.
- Mutasi Booking publik yang menggunakan cookie-capability memerlukan token yang terikat pada capability, ditambah validasi Origin. PrivateTripRequest capability flow legacy/deferred tidak diaktifkan pada V1.
- GET/HEAD/OPTIONS tidak boleh mengubah state. Callback provider tidak menerima cookie sesi dan tidak boleh melewati autentikasi penyedia melalui pengecualian Origin.

## 8. Rate limiting durable

Rate limit harus tetap berlaku ketika ada lebih dari satu API instance. In-memory Map per process tidak memenuhi requirement.

V1 recommendation: PostgreSQL-backed atomic rate-limit buckets (atau adapter durable lain yang disetujui), dengan:

- Bucket key berupa HMAC dari action + normalized account identifier + trusted klien IP/session ID; jangan simpan raw email/IP sebagai key. HMAC key terpisah dari MFA encryption key.
- Atomic upsert/pembaruan bersyarat untuk menghindari race.
- Window start, attempt count, blocked-until, created/updated timestamps.
- Cleanup/retention job untuk bucket expired.
- 429 Too Many Requests + Retry-After.
- Generic error response untuk menghindari account enumeration.
- Trusted proxy configuration untuk memperoleh klien IP.
- Limit per account dan per IP; jangan hanya per IP atau hanya per email.
- Kegagalan pembatasan laju permintaan atau gangguan basis data harus ditangani dengan kebijakan penolakan yang jelas dan aman untuk setiap endpoint; endpoint autentikasi yang rawan disalahgunakan tidak boleh diam-diam berjalan tanpa batas.

Tindakan yang diwajibkan:

- Login password.
- TOTP challenge login.
- Kode pemulihan login.
- MFA enrollment verification.
- Step-up.
- Kode pemulihan rotation/reset.
- Perlindungan penyalahgunaan Booking publik (melalui kebijakan penyalahgunaan publik yang terpisah); API PrivateTripRequest tidak aktif pada V1.

Threshold configurable melalui `RATE_LIMIT_WINDOW_SECONDS` (bawaan 300; batas 60–3600), `RATE_LIMIT_MAX_ATTEMPTS` (bawaan 5; batas 2–50), dan `RATE_LIMIT_BLOCK_SECONDS` (bawaan 300; batas 60–3600). Baseline menghitung semua request per action/account dan per IP, bukan hanya kegagalan; 5 request dalam 5 menit memicu block 5 menit. Tuning deployment harus mempertimbangkan risiko abuse dan legitimate repeated requests. Tidak ada permanent account lockout.

Rate limiting durable menggunakan `rate_limit_buckets`, atomic PostgreSQL UPSERT, HMAC scope untuk account dan klien IP, 429 + Retry-After, AuditEvent, dan cleanup job. Login serta seluruh verifikasi MFA/rotation endpoints wajib memanggil limiter. Acceptance mencakup account/IP buckets, menolak secara aman jika pemeriksaan gagal key configuration, 429/audit, StepUpGuard yang menolak recovery-code proof, dan counter bersama pada dua koneksi PostgreSQL independen.

## 9. Enkripsi secret MFA dan pengelolaan key

Implementasi encryption envelope yang merged ke main menggunakan -GCM:

- 32-byte key.
- Random 12-byte IV.
- 16-byte authentication tag.
- Ciphertext envelope version v1/v2.
- `MFA_ENCRYPTION_KEY_V1` dan `MFA_ENCRYPTION_KEY_V2` berupa base64 yang masing-masing decode tepat 32 bytes.
- `MFA_ENCRYPTION_ACTIVE_KEY_VERSION` menentukan versi writer; reader mendukung V1 dan V2 selama key terkait tersedia.

Kontrak pemasangan:

1. Key dibuat dengan pembangkit acak yang aman secara kriptografis di pengelola secret/lingkungan pemasangan yang aman.
2. Real key tidak boleh masuk Git, .env.example, image layer, log atau CI artifacts.
3. API startup/readiness gagal untuk konfigurasi key yang invalid ketika MFA feature diaktifkan; tidak ada plaintext fallback.
4. Decryption/authentication failure menolak MFA operation, menghasilkan sanitized audit/security signal, dan tidak mengembalikan ciphertext/secret.
5. Key version tercantum pada ciphertext envelope; encryption key dan data-encryption key tidak boleh di-hardcode.
6. Rotation runbook: provision V2, deploy reader yang mendukung V1+V2, re-encrypt records secara bertahap/transaksional, verify semua row, baru retire V1.
7. Backup/restore harus memastikan key version yang dibutuhkan tersedia selama retention yang sah.
8. Key loss tidak boleh diselesaikan dengan reset plaintext atau bypass MFA; gunakan controlled recovery workflow.
9. V1 tidak memiliki signing key khusus RCJ. Backup encryption key dan MFA encryption key tetap memiliki tujuan, custody, versioning, rotation, serta recovery procedure terpisah; key loss tidak boleh diselesaikan dengan plaintext fallback atau MFA bypass.

Kode mendukung pembacaan dua versi dan penulisan menggunakan versi aktif, dengan pengujian unit V1→V2. Provisioning via pengelola secret, pekerjaan enkripsi ulang secara berkelompok, simulasi pemulihan, kepemilikan dan panduan pemulihan saat kunci hilang tetap gerbang pemasangan; jangan retire V1 sebelum seluruh ciphertext dire-encrypt dan restore diuji.

## 9.1 Enkripsi PII Booker dan peserta Booking

Data identitas dan informasi sensitif peserta Booking menggunakan kunci khusus yang terpisah dari MFA, Identity Delivery, backup, CSRF, rate limiting, dan public-access token.

- AES-256-GCM; setiap enkripsi menggunakan IV acak 12 byte dan authentication tag 16 byte.
- `PARTICIPANT_PII_ENCRYPTION_KEY_V1/V2` berupa base64 yang masing-masing decode tepat 32 byte; `PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION` memilih writer (`v1` atau `v2`). Reader mendukung kedua versi selama key tersedia.
- Envelope: `version.iv.tag.ciphertext`, komponen binary dikodekan base64url.
- Additional authenticated data mengikat ciphertext pada versi dan tujuan field. Purpose yang didukung harus eksplisit dan tidak saling dapat dipertukarkan: `NIK`, `REGISTERED_ADDRESS`, `HEALTH_NOTES`, `WHATSAPP_RECIPIENT`, `PERMIT_CODE`, `BOOKER_NAME`, `BOOKER_EMAIL`, `BOOKER_PHONE`, `PARTICIPANT_NAME`, `PARTICIPANT_DATE_OF_BIRTH`, `PARTICIPANT_GENDER`, `EMERGENCY_CONTACT_NAME`, `EMERGENCY_CONTACT_PHONE`, `EMERGENCY_CONTACT_RELATIONSHIP`, dan `PARTICIPANT_SPECIAL_NOTES`. Jangan mengubah AAD purpose lama atau mendekripsi dengan purpose fallback.
- Key/configuration/authentication/decryption failure harus fail closed. Tidak ada plaintext fallback atau penggunaan ulang key keluarga lain. Plaintext maupun ciphertext tidak boleh masuk log, audit, analytics, atau error.
- Akses plaintext hanya melalui use case berizin. Public/Admin list memakai masking. Akses NIK penuh memerlukan `participant.identity.read_full`, alasan, step-up MFA terbaru, dan AuditEvent. Enkripsi bukan pengganti authorization.
- Key dibuat dan disimpan oleh secret manager/lingkungan pemasangan yang aman; key nyata tidak masuk Git, image layer, log, CI artifacts, atau file contoh.
- Rotasi: provision V2; deploy reader dual-version; aktifkan writer V2; re-encrypt bertahap/transaksional sambil mempertahankan V1; verifikasi seluruh record dan backup/restore; retire V1 hanya setelah tidak ada ciphertext/backup sah yang membutuhkannya.
- Backup/restore harus mempertahankan key version yang diperlukan sesuai retention. Kehilangan key berarti data terkait tidak dapat didekripsi; gunakan backup secret tepercaya atau prosedur recovery pemasangan yang disetujui, bukan plaintext/reset diam-diam.
- Provisioning secret manager, custody, rotasi operasional, dan recovery drill tetap menjadi deployment gate; unit test bukan bukti kesiapan produksi.
- Kolom ciphertext Booker dan BookingParticipant diperluas dengan pola expand/backfill/verify/consumer-cutover/contract. Kolom plaintext lama dipertahankan selama transisi; backfill tidak boleh menghapus atau mengosongkan sumber plaintext. Contract migration hanya boleh menolak/menghapus plaintext setelah preflight target, seluruh consumer, trigger/CHECK, pencarian, dan verification report memenuhi gerbang terpisah.
- Booker dan peserta menggunakan ciphertext field-level untuk nama/email/nomor Booker, nama/tanggal lahir/gender peserta, serta field kontak darurat dan special notes. Akses dekripsi hanya pada use case yang telah memiliki permission/scope; emergency contact dan special notes tidak otomatis boleh dibaca hanya karena ciphertext tersedia.
- Backfill dan verification command hanya melaporkan counter/status, tidak pernah nilai PII. Decryption failure, key tidak tersedia, purpose salah, ciphertext mismatch, atau coverage tidak lengkap harus fail closed; tidak ada fallback untuk menyimpan/menampilkan plaintext sebagai pengganti ciphertext pada contract state.

### 9.1.1 Keyed Substring Search Booker dan Peserta

**Status: Disetujui Owner untuk implementasi bertahap; cutover dan penghapusan plaintext tetap tunduk pada gerbang verifikasi di bagian akhir.**

Tujuannya mempertahankan pencarian substring nama Booker dan peserta tanpa menjadikan plaintext sebagai sumber pencarian permanen. Nama sumber tetap dienkripsi. Keyed HMAC n-gram hanya menghasilkan kandidat; setiap kandidat wajib didekripsi dan diverifikasi server-side. Search key terpisah dari encryption key dan seluruh key untuk fungsi lain. Search index adalah derived PII, bukan data anonim. Finance, export read-only, dan pengguna tanpa izin operasional tidak boleh mengaksesnya.

Persetujuan Owner mengizinkan implementasi expand/backfill dan keyed search secara bertahap. Selama consumer belum melewati seluruh gerbang cutover, pencarian lama tetap dipertahankan agar operasional tidak terputus. Jangan menghapus atau mengontrakkan kolom plaintext yang masih dibutuhkan consumer aktif. Jangan memperluas penyimpanan plaintext. Setelah cutover, tidak ada fallback plaintext apabila indeks atau key bermasalah.

#### Threat model dan batas perlindungan

Database dump saja seharusnya tidak cukup untuk menguji tebakan nama terhadap token tanpa search key. HMAC n-gram tetap membocorkan kesamaan token, frekuensi, pola query, jumlah kandidat, serta hubungan token-subject bila database dapat dipetakan. Nama berentropi rendah dan key/oracle pencarian yang diperoleh tetap memungkinkan tebakan.

- Search key tidak disimpan di database dan tidak digunakan untuk enkripsi, recipient lookup, atau fungsi lain.
- Pencarian mengikuti permission Booking dan Participants. Finance dan pengguna read-only/export tidak memperoleh akses.
- Query mentah, token, kandidat, jumlah kandidat, nama hasil dekripsi, dan rincian kegagalan tidak masuk application log, AuditEvent metadata, analytics, tracing, atau error reporting.
- Logging query dan bind parameter database untuk operasi ini dinonaktifkan atau direduksi. SQL harus parameterized.
- Endpoint memakai rate limit dan kontrol abuse yang tidak mengganggu penggunaan Admin normal.

#### Normalisasi dan batas pencarian

Pembuatan token dan pencarian menggunakan satu implementasi normalisasi bersama:

1. Unicode normalization NFKC.
2. Unicode default case folding yang konsisten, tanpa aturan locale yang berbeda antarproses.
3. Rangkaian whitespace dinormalisasi menjadi satu spasi.
4. Pemrosesan berdasarkan Unicode code point, bukan byte UTF-8 atau indeks UTF-16.
5. Tanda baca dipertahankan.

Query minimum adalah tiga Unicode code point setelah normalisasi. Query satu atau dua karakter tidak didukung oleh indeks nama; Admin dapat mempersempit pencarian dengan booking reference, participant reference, atau kriteria Trip. UI Admin harus menyampaikan batas ini. Sebelum cutover, uji corpus nama tersamarkan yang mencakup Unicode gabungan, variasi kapitalisasi, whitespace, tanda baca, dan karakter non-ASCII.

#### HMAC n-gram dan struktur schema

Indeks memakai distinct character 3-gram dari nama ternormalisasi. Setiap token adalah HMAC-SHA-256 dengan input domain-separated yang mencakup identitas aplikasi, key version, purpose (`BOOKER_NAME` atau `PARTICIPANT_NAME`), gram size, dan n-gram ternormalisasi. Nilai disimpan sebagai `BYTEA` tepat 32 byte. Query memakai algoritma yang sama. Database melakukan candidate intersection untuk seluruh token query; setiap kandidat didekripsi dan diperiksa dengan `normalizedName.includes(normalizedQuery)`.

Dua tabel terpisah:

- `booker_name_search_tokens`
- `participant_name_search_tokens`

Setiap tabel memiliki foreign key ke parent subject dengan `ON DELETE CASCADE`, `key_version`, `gram_size`, `token_hash BYTEA` dengan validasi panjang 32 byte, serta unique constraint `(subject_id, key_version, gram_size, token_hash)`. Indeks lookup adalah `(key_version, gram_size, token_hash, subject_id)`. Tidak ada kolom n-gram atau nama plaintext. Token mengikuti klasifikasi, permission, backup, restore, retention, dan penghapusan data nama sumber.

#### Key custody

`BOOKING_PII_SEARCH_HMAC_KEY_V1` dan `BOOKING_PII_SEARCH_HMAC_KEY_V2` berupa base64 yang setelah decode tepat 32 byte, diprovisikan lewat secret manager. Key hanya tersedia bagi proses backend yang membutuhkan pencarian PII. Key tidak boleh berada di database, source/repository, CMS, log, atau backup sebagai plaintext, dan tidak boleh digunakan ulang untuk fungsi kriptografi lain.

#### Kandidat, scan, dan pagination

Candidate filtering mencari seluruh token query. Setiap kandidat diperiksa permission-nya, didekripsi di server, dinormalisasi dengan algoritma bersama, lalu diverifikasi sebagai substring. Pagination memakai keyset/cursor stabil dengan urutan non-PII (misalnya subject ID) dan batas waktu snapshot pencarian. Total tidak wajib dihitung per query; UI memakai cursor pagination dan indikator halaman berikutnya.

Candidate scan budget ditetapkan lewat benchmark. Jika budget tercapai, kembalikan status eksplisit bahwa pencarian terlalu luas dan minta Admin mempersempit query. Jangan mengembalikan halaman/total yang tampak lengkap, memotong kandidat diam-diam, atau fallback ke plaintext scan. Perilaku pagination saat ada perubahan nama bersamaan harus terdokumentasi; semua halaman mempertahankan aturan urutan dan cursor, tanpa duplikasi tersembunyi atau klaim total keliru.

#### Sinkronisasi nama dan backfill

Pembuatan/perubahan nama memperbarui ciphertext dan token dalam satu transaksi: validasi input, enkripsi, normalisasi, hitung distinct 3-gram, hasilkan HMAC dengan key version aktif, ganti token lama, lalu commit atomik. Kegagalan pada langkah mana pun membatalkan seluruh transaksi. Penghapusan/anonymization membersihkan token bersama sumber nama.

Backfill baru dilakukan setelah persetujuan, schema, dan migration ditetapkan. Sumber utama adalah ciphertext; plaintext legacy hanya dibaca untuk record yang belum memiliki ciphertext selama fase expand/backfill yang disetujui. Backfill batch harus idempotent, memakai row lock atau mekanisme concurrency setara, aman untuk retry, dan tidak membuat token duplikat atau menghapus/mengosongkan plaintext. Sebelum cutover bandingkan pencarian lama pada corpus tersamarkan.

Verifikasi mencakup coverage seluruh Booker/peserta yang masih dalam retention; akurasi substring tanpa false negative; tidak ada false positive setelah verifikasi dekripsi; perubahan nama; Unicode; pagination dan scan budget; permission isolation; performa database; serta kegagalan key dan pemulihan.

#### Rotasi key, backup, restore, dan penghapusan

Rotasi dua fase. Dalam fase transisi, writer memakai versi aktif baru, reader mendukung versi lama dan baru, backfill membangun token versi baru, lalu coverage dan akurasi diverifikasi. Dalam fase penyelesaian, pastikan seluruh record aktif memiliki token versi baru, tidak ada deployment yang membutuhkan versi lama, serta backup/restore drill dapat menggunakan versi yang diperlukan. Token lama dihapus hanya setelah seluruh syarat itu terpenuhi.

Kehilangan search key tidak boleh memicu plaintext fallback. Bila encryption key masih tersedia, indeks dapat dibangun ulang dari ciphertext melalui pemulihan terkontrol dengan key baru. Jika encryption key sumber juga hilang, ikuti prosedur insiden kehilangan kunci PII.

Database backup menyimpan token dan versi key, bukan search key plaintext. Sebelum fitur pencarian diaktifkan setelah restore, pastikan key version yang diperlukan tersedia dari secret manager. Bila key lama tidak tersedia, lakukan prosedur reindex terkontrol dari ciphertext jika encryption key masih tersedia. Erasure, anonymization, dan retention cleanup membersihkan token bersama ciphertext serta data nama sumber dalam transaksi yang sama, meskipun parent Booking/Participant dipertahankan untuk histori; foreign key cascade melindungi penghapusan parent.

#### Gerbang cutover dan persetujuan Owner

Cutover hanya setelah: coverage terverifikasi; hasil sesuai perilaku yang disetujui; unit, integration, PostgreSQL concurrency, dan security tests lulus; pagination/scan memenuhi batas performa; rotasi key dan restore drill berhasil; seluruh consumer plaintext diidentifikasi dan ditangani; manifest dan output operasional tidak lagi bergantung pada plaintext; serta Owner menyetujui penghentian plaintext setelah menerima laporan verifikasi. Kolom plaintext baru boleh dihapus melalui forward-only migration setelah cutover berhasil. Setelah cutover tidak ada fallback plaintext.

Persetujuan Owner harus mencakup minimum query tiga karakter, normalisasi Unicode, distinct 3-gram, struktur tabel/index, threat model dan leakage, candidate scan/cursor pagination, estimasi storage/performa, key custody/rotasi/backup/restore, backfill/verifikasi, serta cutover/penghapusan plaintext. Persetujuan implementasi sudah diberikan; persetujuan cutover/penghapusan plaintext tetap memerlukan laporan verifikasi akhir dan keputusan Owner tersendiri.

## 10. Kontrak audit

### 10.1 Aktor dan envelope AuditEvent

Setiap AuditEvent wajib memiliki klasifikasi aktor eksplisit:

- `HUMAN`: actor_user_id wajib menunjuk User yang melakukan aksi.
- `SYSTEM_WORKER`: actor_user_id NULL; actor_reference wajib berisi identitas beban kerja stabil yang di-daftar izin.
- `PROVIDER`: actor_user_id NULL; actor_reference wajib berisi adapter/identitas penyedia yang tervalidasi; jangan memakai nama/header mentah dari callback.
- `BOOTSTRAP`: actor_user_id NULL; actor_reference wajib berisi deployment/migration execution identity yang stabil.

`actor_user_id` dan `actor_reference` tidak boleh saling menggantikan untuk HUMAN; non-human actor tidak boleh dibuat sebagai User palsu. Setiap event mencatat action code, entity target, optional subject, outcome, created_at, dan request_id bila tersedia. Request ID berasal dari server; worker event yang tidak memiliki HTTP request harus membawa correlation/request ID job yang stabil. Jangan menyalin raw credential atau provider payload ke reference.

### 10.2 Klasifikasi peristiwa dan payload daftar izin

Event minimum mencakup:

- Authentication/session/MFA/password: AUTH*LOGIN, AUTH_LOGOUT, PASSWORD_RESET_REQUESTED, PASSWORD_RESET_COMPLETED, PASSWORD_RESET_DENIED, PASSWORD_CHANGED, MFA_ENROLLMENT*_, MFA*LOGIN_CHALLENGE, MFA_RECOVERY*_, MFA_STEP_UP, SESSION_REVOKED, SESSION_REVOKE_ALL, RATE_LIMIT_TRIGGERED, ORIGIN_VALIDATION_DENIED, KEY_DECRYPTION_FAILURE.
- Staff siklus hidup: USER_INVITED, USER_INVITATION_RESENT, USER_INVITATION_REVOKED, USER_ACTIVATED, USER_SUSPENDED, USER_REACTIVATED, USER_DISABLED.
- RBAC: USER_ROLE_GRANTED, USER_ROLE_REVOKED. Perubahan katalog `roles`/`permissions`/`role_permissions` hanya melalui versioned ZiroCraft deployment seed/migration dan dicatat sebagai BOOTSTRAP event, bukan endpoint Admin NUN.
- Finance: FINANCE_EXPENSE_CREATED, FINANCE_EXPENSE_VOIDED, FINANCE_ADJUSTMENT_CREATED, FINANCE_ADJUSTMENT_REVERSED, FINANCE_RECONCILIATION_CREATED, FINANCE_RECONCILIATION_REVERSED, FINANCE_REPORT_EXPORT_REQUESTED, FINANCE_REPORT_EXPORT_APPROVED, FINANCE_REPORT_EXPORT_SUCCEEDED, FINANCE_REPORT_EXPORT_FAILED, FINANCE_REPORT_DOWNLOADED.

Untuk RBAC, event grant/revoke harus mengidentifikasi target User sebagai subject dan role code sebagai daftar izined metadata; before/after snapshot hanya memuat role code dan permission efektif codes yang relevan. Untuk Finance, catat entity ID, currency/amount bila memang diperlukan untuk audit tindakan uang, reason, idempotency reference, dan status; jangan menyalin NIK, evidence bytes, bank credentials, payment provider secrets, atau seluruh request/response.

### 10.3 Integritas dan redaksi

- AuditEvent append-only; tidak ada endpoint Admin create/update/delete. Aplikasi menulis melalui AuditRecordPort.
- Operasi sensitif yang mensyaratkan audit harus menulis event pada batas transaksi yang sama dengan mutasi bisnis; kegagalan insert audit membatalkan mutasi (fail closed).
- DENIED/FAILED attempt yang tidak mengubah state tetap dicatat setelah keputusan penolakan bila audit kebijakan mewajibkan; kegagalan audit tidak boleh mengubah denial menjadi allow.
- `before_data`, `after_data`, dan `metadata` memakai schema/daftar izin per action, batas ukuran/depth, dan redaction denylist. Default tidak menyimpan full entity snapshot.
- Dilarang menyimpan password/hash, TOTP/kode pemulihan, session/cookie/token, MFA ciphertext, secret/key, full NIK, PII peserta, evidence binary, upload URL, storage key, atau raw provider payload.
- `IdempotencyRecord.response_snapshot` hanya boleh menyimpan response DTO daftar izined yang dibutuhkan untuk replay; jangan menyimpan raw request, credential, token, PII sensitif, evidence, storage locator, atau data yang tidak dikirim pada response operasi.
- Audit read memerlukan `audit.read`, filter daftar izin, pagination terbatas, dan response tersanitasi. AuditEvent tidak boleh dapat diubah melalui endpoint audit read.

Peristiwa keamanan minimum:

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

AuditEvent hanya menyimpan actor, action, entity, outcome, request ID, reason, legal basis/reference dan metadata yang disanitasi. Jangan menyimpan password, TOTP code, kode pemulihan, secret, cookie, token, ciphertext payload, full NIK atau bukti identitas.

Operasi security sensitif harus fail closed bila AuditEvent wajib gagal disimpan.

## 11. Kontrak API

| Method & path                     | Auth context                                                            | Request                                                         | Result                                                                                          |
| --------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| POST /auth/login                  | Public + rate limit + origin kebijakan                                  | email/password                                                  | Session cookie; MFA_REQUIRED flag                                                               |
| POST /auth/logout                 | Optional cookie sesi + origin kebijakan                                 | —                                                               | Revoke session + hapus cookie                                                                   |
| GET /auth/me                      | Full session                                                            | —                                                               | Minimal user, permissions, MFA state                                                            |
| POST /auth/mfa/enroll             | Full session; self-management                                           | —                                                               | credentialId, secret, otpauthUrl sekali tampil                                                  |
| POST /auth/mfa/enroll/verify      | Full session; self-management + rate limit                              | credentialId, code                                              | Enable MFA + kode pemulihan sekali tampil                                                       |
| POST /auth/mfa/verify             | MFA_PENDING + rate limit                                                | code                                                            | Promote challenge session to sesi penuh                                                         |
| POST /auth/mfa/recovery           | MFA_PENDING + rate limit                                                | kode pemulihan                                                  | Promote challenge session to sesi penuh                                                         |
| POST /auth/mfa/step-up            | Full session + rate limit                                               | code                                                            | Reterbaru current session MFA masa berlaku verifikasi                                           |
| POST /auth/mfa/recovery/rotate    | Full session + step-up terbaru (300s) + rate limit                      | —                                                               | New kode pemulihan once; old unused codes revoked                                               |
| POST /auth/password/reset/request | Public + rate limit + origin kebijakan                                  | `email`                                                         | Generic accepted response; sends short-lived reset token only for eligible verified ACTIVE user |
| POST /auth/password/reset/confirm | Public + rate limit + origin kebijakan                                  | `token`, `newPassword`                                          | Consume reset token once; update password; revoke all sessions; no automatic login              |
| POST /auth/password/change        | Full session + current password + step-up TOTP terbaru when MFA enabled | `currentPassword`, `newPassword`, `Idempotency-Key`             | Change own password; revoke all sessions; clear current cookie                                  |
| Bootstrap command (no HTTP route) | Authorized ZiroCraft deployment identity                                | installation reference, target Owner email, operation reference | One-time first Owner invitation + fixed Owner grant + BOOTSTRAP AuditEvent                      |

Endpoint Identity siklus hidup—role catalog/assignment, grant/revoke, invitation, activation, status transition, dan pencabutan sesi—serta method, path, DTO, permission, dan response kanonis dirinci pada [Kontrak API](../api/APIContracts.md), bagian Autentikasi dan Akses. Dokumen ini tetap menjadi pemilik kebijakan security dan otorisasi.

Recovery rotation dibatasi ke current-user self scope dan step-up TOTP terbaru.

### 11.1 Batas role catalog dan grant siklus hidup

- Role aplikasi manusia aktif NUN V1 tepat dua: `OWNER` dan `ADMIN`. Tidak ada role manusia `FINANCE`, `CONTENT_EDITOR`, atau `OPERATIONS` yang diprovision/di-assign pada V1; nama tersebut adalah area kerja/aktor fungsional, bukan role keamanan. `SYSTEM_WORKER` adalah workload principal non-manusia dan tidak dihitung sebagai role staf.
- `OWNER` memiliki otoritas penuh melalui Owner bypass. `ADMIN` bersifat default-deny dan hanya memperoleh capability dari active `user_permission_grants` yang diberikan Owner per akun; effective permission Admin A dan Admin B dapat berbeda. Tidak ada role-wide permission mapping untuk `ADMIN` pada V1. Area Finance/Content Editor/Operations adalah area kerja, bukan role keamanan.
- Skema `roles`/`permissions`/`role_permissions` tetap generik agar role spesialis dapat ditambahkan di masa depan tanpa mengganti fondasi Identity. Penambahan role aktif memerlukan keputusan scope, versioned seed/migration, delegation kebijakan, dan positif/negatif otorisasi tests; jangan memprovision role masa depan sekarang.
- `roles`, `permissions`, dan `role_permissions` adalah katalog/capability map yang dikelola ZiroCraft melalui versioned seed/migration. Admin NUN tidak dapat membuat/mengubah/menghapus role, permission code, atau role-permission mapping. Untuk NUN V1, `role_permissions` tidak boleh memberi permission operasional kepada role `ADMIN`; capability Admin diberikan melalui `user_permission_grants`.
- `user_roles` adalah current-state assignment relation. Grant membuat relasi unik; revoke menghapus relasi aktif. Histori grant/revoke tidak disimpan dengan soft-delete pada `user_roles`, tetapi wajib dipertahankan sebagai AuditEvent append-only.
- Allowlist delegasi role V1 hanya mencakup role `ADMIN`; role `OWNER` tidak dapat diberikan atau dicabut melalui API Admin. Owner-only permission management mengatur grant permission per akun Admin; `identity.role.read` untuk Admin juga memerlukan grant individual. OWNER tetap memperoleh akses melalui Owner bypass, bukan role-wide grant.
- Grant hanya dapat memilih role yang sudah ada dan secara eksplisit dapat didelegasikan kepada actor. Seluruh permission yang dibawa role target harus berada dalam batas delegasi actor; role yang membawa permission di luar ceiling ditolak, meskipun actor memiliki `identity.role.manage`.
- Self-grant dan perubahan grant pada akun actor sendiri ditolak. Actor tidak dapat memberi role yang lebih tinggi atau mengubah permission dirinya melalui user lain.
- Target user harus ada dan berstatus INVITED atau ACTIVE; SUSPENDED/DISABLED tidak menerima permission efektif. User siklus hidup tetap melalui use case terpisah.
- Grant/revoke wajib reason, step-up TOTP terbaru dari sesi yang sama (maksimum 300 detik), Idempotency-Key, resource/delegation checks, dan AuditEvent atomik. Revoke segera memengaruhi permission efektifs pada permintaan berikutnya. Allowlist permission individual Admin tetap menolak seluruh `identity.*` kecuali `identity.user.manage` dan `identity.session.revoke`; keduanya hanya memberi kontrol pada target ber-role ADMIN. Runtime V1 membaca ulang assignment dan permission dari database pada setiap autentikasi request; tidak ada permission cache lintas-request yang perlu di-invalidasi. Jika cache diperkenalkan kelak, invalidation/version check harus menjadi bagian dari desain dan acceptance terpisah.
- Duplicate grant/revoke dengan key dan payload identik idempotent; key sama dengan payload berbeda menghasilkan conflict. Actor/cakupan sumber daya wajib diperiksa ulang pada replay.
- System role dan permission mapping tidak dapat diedit/dihapus oleh Admin. Bootstrap/deployment changes dicatat sebagai BOOTSTRAP AuditEvent dengan deployment reference; tidak ada akun Owner bawaan atau credential bawaan.

### 11.2 Undangan staf, aktivasi, transisi status, dan pencabutan sesi

- Allowlist User: `INVITED`, `ACTIVE`, `SUSPENDED`, `DISABLED`. Transisi hanya `INVITED→ACTIVE`, `ACTIVE→SUSPENDED|DISABLED`, dan `SUSPENDED→ACTIVE|DISABLED`; `DISABLED` terminal.
- Invitation membuat User INVITED tanpa password/bawaan credential. Token acak berentropi tinggi disimpan hash-only, memiliki expiry, sekali pakai, subject/email binding, dan dapat direvoke. Resend membatalkan token outstanding sebelumnya sebelum menerbitkan token baru; accept/revoke/resend harus race-safe.
- Invitation token dalam bentuk teks asli hanya boleh muncul pada delivery yang ditujukan ke penerima dan tidak boleh masuk log, AuditEvent, analitik, atau plaintext Outbox payload. Retry delivery memakai secret envelope terenkripsi dengan TTL dan akses terbatas; audit hanya mencatat invitation ID, target User, expiry metadata, actor, dan outcome.
- `POST /auth/invitations/accept` memvalidasi token hash, expiry, unused/revoked state, dan email binding; password setup + consume token + INVITED→ACTIVE + email_verified_at + AuditEvent berada dalam satu transaksi. Token invalid/expired/replayed tidak mengubah state. Password tidak pernah dikirim melalui email.
- Invitation create/resend/revoke memerlukan `identity.user.invite`, reason, Idempotency-Key, rate limit dan audit. Role assignment terpisah melalui RBAC grant; invitation payload tidak boleh menetapkan permission arbitrer.
- Suspend/disable memerlukan `identity.user.manage`, step-up TOTP terbaru dari session actor yang sama (maksimum 300 detik), reason, Idempotency-Key, target scope, dan AuditEvent atomik. Target hanya user ber-role system `ADMIN`; role `OWNER` selalu ditolak meski actor memiliki permission, dan self-suspend/self-disable ditolak. Permission ini dapat diberikan Owner kepada akun Admin tertentu melalui grant individual.
- Suspend/disable mencabut semua session target, termasuk MFA_PENDING. Permintaan terautentikasi berikutnya membaca ulang status User dan assignment permission dari database; runtime V1 tidak memakai permission cache lintas-request. Login, MFA verify/recovery, dan session guard harus memeriksa status User terkini.
- Aktivasi kembali hanya untuk SUSPENDED; tidak mengembalikan session, cookie, atau challenge MFA lama. DISABLED tidak dapat diaktifkan kembali.
- Revoke-all session untuk target Admin lain memerlukan `identity.session.revoke`, step-up terbaru, reason, Idempotency-Key, dan AuditEvent atomik. `OWNER` tidak dapat menjadi target dan self revoke-all ditolak; self logout tetap memakai endpoint logout. Pencabutan semua session tidak menghapus histori session. Permission ini dapat diberikan Owner kepada akun Admin tertentu melalui grant individual.
- Tidak ada `auth_epoch` tambahan: `sessions.revoked_at` + pemeriksaan status User adalah sumber invalidasi kanonis. Tidak ada reterbaru-token API V1 yang ditetapkan.
- Proteksi last privileged operator/bootstrap recovery harus ditetapkan sebagai deployment/security kebijakan sebelum produksi; jangan membuat endpoint darurat yang melewati MFA/audit.

### 11.3 Pemulihan MFA dengan bantuan Admin — gerbang kebijakan

- MFA self-service enrollment dan recovery-code rotation tetap current-user only. Admin tidak boleh membaca secret TOTP, kode pemulihan, atau mengubah MFA state melalui generic user update.
- Admin-assisted reset adalah use case terpisah; belum ada endpoint/runtime contract yang boleh diaktifkan.
- Sebelum kontrak API ditetapkan, ZiroCraft harus menetapkan verifikasi identitas independen target, apakah dual control wajib, siapa approver, notifikasi out-of-band, expiry setup, revoke seluruh session/challenge, audit, dan mekanisme enrollment ulang. Ini bukan keputusan yang dibebankan kepada NUN.
- Tidak boleh ada bypass MFA atau temporary password/bawaan secret MFA.

### 11.4 Pemulihan dan perubahan kata sandi

- Password reset hanya self-service. Admin tidak boleh menetapkan, membaca, atau mengirim password staf lain; Admin-assisted account recovery bukan pengganti verified self-service recovery.
- Reset request menerima email dan selalu memberi response generik yang sama untuk akun ada/tidak ada, status berbeda, atau email belum verified. Implementasi menerapkan minimum response-time floor untuk mengurangi perbedaan timing; response shape/status tetap identik. Timing tetap perlu dipantau pada deployment dengan latency database/provider yang nyata.
- Hanya User ACTIVE dengan email_verified_at yang boleh menerima reset instruction. INVITED menggunakan invitation acceptance; SUSPENDED/DISABLED tidak dapat memperoleh session atau reset yang memulihkan akses.
- Reset token dibuat dari 32 byte acak yang aman secara kriptografis, disimpan sebagai digest hash-only di database, sekali pakai, email/User-bound, expiry bawaan 15 menit (deployment boleh memperketat dalam batas 5–60 menit), dapat direvoke, dan hanya satu token outstanding per User. Resend membatalkan token outstanding sebelumnya.
- Reset token tidak boleh diletakkan pada query string, log, AuditEvent, analitik, Outbox plaintext, referrer, atau third-party telemetry. Email delivery menggunakan encrypted short-lived delivery envelope; frontend menghapus token dari URL fragment/history setelah membacanya dan mengirimkannya hanya pada HTTPS POST body.
- Reset confirmation mengunci User dan token, memvalidasi hash/expiry/unused/revoked/status, lalu mengonsumsi token, mengganti hash kata sandi, mencabut semua session termasuk MFA_PENDING, dan menulis AuditEvent dalam satu transaksi. Audit failure membatalkan seluruh perubahan. Tidak membuat session/login otomatis.
- Password reset tidak menghapus, mengganti, atau menonaktifkan MFA credential/kode pemulihan. User MFA aktif wajib menyelesaikan MFA pada login berikutnya. Kehilangan authenticator dan seluruh kode pemulihan tetap melalui Admin-assisted MFA recovery kebijakan gate, bukan pengaturan ulang kata sandi.
- Reset request/confirm memakai durable rate limit per account HMAC dan trusted klien IP, response generik, anti-CSRF/Origin, no-store, token hash, dan sekali pakai race protection. Tidak ada permanent account lockout.
- Password change dari sesi aktif memerlukan verifikasi current password; jika MFA enabled, terbaru sesi yang sama step-up TOTP. Password change mencabut seluruh session; response harus hapus cookie, lalu user login kembali.
- `PasswordHasher` memakai Node.js scrypt dengan N=32768, r=8, p=1, maxmem 64 MiB, salt random 16 byte, derived key 64 byte, dan timing-safe compare. Kebijakan password 12–128 karakter ditetapkan pada kontrak IAM; password kebijakan dan siklus hidup reset/change tetap harus diuji pada service/API boundary. Breached-password screening bukan prasyarat V1.
- Target password kebijakan: minimum 12 karakter, maximum 128 karakter, tidak boleh dipotong diam-diam, blokir password umum/terkompromi bila breach-check tersedia tanpa mengirim plaintext ke pihak ketiga; tidak ada aturan komposisi wajib atau rotasi periodik paksa. Pertahankan scrypt baseline dengan parameter terkelola/versioned untuk reset/change V1; bila algoritma/parameter berubah, gunakan encoded-hash versioning dan rehash-on-success/controlled migration tanpa melemahkan hash existing.
- Audit action: PASSWORD_RESET_REQUESTED, PASSWORD_RESET_COMPLETED, PASSWORD_CHANGED, PASSWORD_RESET_DENIED. Anonymous request dicatat sebagai SYSTEM_WORKER dengan stable identity reference dan HMAC email scope tanpa membedakan account match; hanya successful confirmation yang boleh mengikat subject User. Payload tidak pernah memuat password, hash kata sandi, token, atau email plaintext.
- Password reset Outbox delivery menyimpan hanya encrypted short-lived secret envelope yang dibuka oleh delivery worker terotorisasi; template, retry metadata, DLQ, dan audit tidak boleh menyimpan token dalam bentuk teks asli.
- First Owner MFA gate: setelah invitation acceptance, User boleh mengakses hanya current-user MFA enrollment/verification dan session/logout endpoints sampai TOTP credential terverifikasi. Semua privileged Admin/business permissions ditolak sebelum MFA aktif; tidak ada fallback atau bypass.

### 11.5 Deployment Operator dan batas kepercayaan deployment

- Deployment Operator adalah identitas manusia terpisah dari tabel/role User CMS. Identitas ini bukan `OWNER`, bukan `ADMIN`, tidak muncul pada Staff Directory CMS, dan tidak memperoleh akses implisit ke Booking, Participant, Finance, konten, atau data bisnis.
- Satu orang memiliki satu akun Deployment Operator individual; akun bersama dilarang. Satu instalasi dapat mengotorisasi beberapa Operator individual. Saat NUN dikelola satu orang, hanya satu akun Operator yang diprovisikan; model tetap mendukung penambahan Operator individual ketika tim berkembang.
- Deployment Operator hanya dapat menjalankan tindakan deployment yang secara eksplisit diizinkan untuk instalasi yang terikat, termasuk menyiapkan atau mencabut kredensial aktivasi First Owner dan melihat status aktivasi. Hak maintenance database/server tidak otomatis diberikan oleh autentikasi Operator dan memerlukan otorisasi/prosedur terpisah.
- Identitas Operator pertama diprovisikan melalui proses deployment tepercaya dengan installation reference dan deployment actor reference yang diverifikasi. Tidak ada pendaftaran Operator publik, akun/password bawaan, secret di source code, atau mekanisme yang menjadikan URL tersembunyi sebagai autentikasi.
- Route setup, misalnya `/cms/system-setup`, bersifat tetap dan bukan secret. Mengetahui URL tidak memberi akses. Setiap request memerlukan autentikasi Operator yang valid, otorisasi eksplisit untuk installation ID yang cocok, session yang masih aktif, dan pemeriksaan state instalasi di server.
- Autentikasi manusia Operator menggunakan WebAuthn/passkey dengan user verification diwajibkan. Server menyimpan credential public key dan metadata yang diperlukan, bukan private key. Origin/RP ID harus terikat pada domain instalasi; challenge memiliki expiry, nonce sekali pakai, anti-replay, rate limit, dan audit.
- Passkey dapat berada pada Android/credential manager atau authenticator lain yang kompatibel. Browser desktop dapat menggunakan cross-device authentication dari ponsel. NUN tidak boleh mensyaratkan Windows Hello lokal atau memaksa PIN Windows untuk membuka laptop; authenticator ponsel tetap mengikuti persyaratan screen-lock sistem operasinya. Dukungan browser/OS aktual harus diuji pada perangkat deployment.
- Kredensial cadangan harus didaftarkan sebelum akses produksi digunakan. Minimal ada dua metode yang dapat dipulihkan secara independen (misalnya passkey pada perangkat kedua atau security key fisik); satu perangkat bukan satu-satunya faktor pemulihan. Pendaftaran, penggantian, dan pencabutan credential memerlukan autentikasi ulang yang kuat, notifikasi out-of-band, dan AuditEvent.
- Sesi Operator memakai cookie/namespace terpisah dari sesi CMS, TTL pendek, no-store, CSRF/Origin protection untuk mutasi browser, dan pencabutan server-side. Operator tidak boleh menukar session Operator menjadi session Owner/Admin atau memanggil endpoint CMS atas nama Owner.
- Setiap aksi Operator mencatat actor individual, installation reference, action, target, outcome, operation reference, request/correlation reference, dan waktu. Secret, raw passkey assertion, activation code, password, dan private key tidak boleh masuk AuditEvent/log.

### 11.6 Aktivasi First Owner satu kali

- First Owner dibuat oleh client melalui halaman aktivasi CMS setelah Deployment Operator yang terotorisasi menyiapkan kredensial aktivasi. Tidak ada public signup, tombol Create Owner terbuka, generic Admin invitation, SQL manual tanpa audit, password default, atau MFA bypass.
- Deployment Operator membuka route setup yang tetap, melakukan autentikasi passkey, lalu server memverifikasi installation binding, database target, status instalasi, ketiadaan Owner aktif/sebelumnya, tidak adanya aktivasi lain yang sedang berlangsung, dan izin Operator.
- Pembuatan kredensial menghasilkan secret acak kriptografis yang kuat, terikat pada satu installation reference dan satu operasi aktivasi. Database hanya menyimpan verifier/hash; nilai asli ditampilkan satu kali kepada Operator dan tidak dicatat pada log, audit, telemetry, shell history, atau deployment artifact.
- Kredensial aktivasi memiliki expiry terbatas, batas percobaan, rate limit, status revoke/consume, dan tidak dapat digunakan lintas instalasi. Nilai masa berlaku final ditetapkan pada konfigurasi kebijakan deployment; angka contoh tidak menjadi kontrak sampai disetujui.
- Operator menyampaikan kredensial kepada client melalui kanal aman yang terpisah dari URL CMS. Halaman CMS publik hanya menampilkan alur aktivasi ketika instalasi memiliki aktivasi valid; halaman tidak menyediakan pendaftaran Owner tanpa kredensial.
- Client memasukkan kredensial, nama, alamat email, dan password yang dipilih sendiri. Sistem mengirim verifikasi ke email tersebut. Owner harus menyelesaikan verifikasi email dan enrollment MFA sebelum memperoleh akses istimewa.
- Konsumsi kredensial, penetapan User ACTIVE, grant role `OWNER` dari katalog sistem tetap, penandaan bootstrap selesai, dan AuditEvent harus atomik. Penguncian database/unique invariant memastikan hanya satu request concurrent yang berhasil.
- Kredensial yang kedaluwarsa, hilang, atau diduga bocor dapat dicabut dan diterbitkan ulang hanya oleh Operator terotorisasi setelah pemeriksaan status instalasi. Kredensial lama langsung tidak berlaku. Tidak ada public recovery endpoint.
- Setelah First Owner aktif, first-owner activation ditutup permanen untuk instalasi tersebut. Deployment Operator tidak dapat membuat Owner kedua melalui alur ini. Penambahan akun staf berikutnya dilakukan Owner melalui Admin invitation.
- Sistem mengirim notifikasi aktivasi selesai kepada alamat kontak deployment yang telah diverifikasi dan menampilkan status aktivasi pada halaman setup. Notifikasi tidak memuat password, activation code, session, atau credential.

### 11.7 Pemulihan Deployment Operator dan kehilangan perangkat

- Kehilangan satu perangkat: cabut credential perangkat yang hilang dan seluruh session terkait; gunakan credential cadangan yang sudah didaftarkan, lalu daftarkan pengganti. Jangan memaksa reset identitas Operator atau Owner.
- Kehilangan laptop: cabut session perangkat dan passkey lokal bila ada; Operator dapat memakai perangkat baru dengan passkey cadangan/cross-device authentication. Akses data CMS tetap tidak diberikan.
- Kehilangan/kerusakan ponsel: gunakan passkey kedua/security key atau mekanisme sinkronisasi credential yang telah disetujui; jangan mengandalkan satu akun credential manager sebagai satu-satunya recovery path.
- Kehilangan semua authenticator: tidak ada self-service recovery publik, email-only reset, endpoint tersembunyi, atau MFA bypass. Recovery memerlukan verifikasi independen atas kewenangan Operator dan kepemilikan instalasi melalui kanal terpisah, operasi satu kali yang time-bound dan installation-bound, pencabutan credential/session lama, enrollment ulang, AuditEvent, dan post-event review.
- Untuk Operator tunggal, runbook recovery harus tetap dapat dijalankan tanpa mengarang approver kedua yang tidak tersedia: gunakan bukti kepemilikan/otorisasi deployment yang disiapkan sebelum insiden dan kanal verifikasi independen. Ketika tim memiliki lebih dari satu Operator, tindakan recovery berisiko tinggi dapat ditingkatkan menjadi dual control dengan requester dan approver berbeda.
- Jika identitas/otoritas tidak dapat diverifikasi, recovery ditolak. Tidak ada perubahan langsung password Owner, role catalog, role_permissions, atau pembuatan akun dummy sebagai jalan pintas.
- Setelah restore database, seluruh session Operator/CMS dari snapshot dianggap tidak tepercaya dan dicabut sebelum akses dibuka. Status Owner, activation consumed marker, Operator, passkey credential, dan installation binding harus diverifikasi terhadap sumber operasional tepercaya; jika status First Owner tidak dapat dipastikan, akses istimewa tetap ditutup sampai recovery deployment terkontrol selesai.

### 11.8 Undangan Admin dan hak akses per akun

- Role manusia V1 hanya `OWNER` dan `ADMIN`. Owner tidak membuat role baru seperti Admin Finance/Operasional/Konten; semua staf memakai role `ADMIN` dengan permission granular per akun.
- Hanya Owner yang dapat mengundang Admin, menetapkan permission awal, mengubah permission, menangguhkan, mengaktifkan kembali, menonaktifkan, dan mencabut seluruh sesi Admin. Admin tidak dapat mengelola user, role, permission, atau akun Owner.
- Form undangan mengumpulkan nama tampilan dan email wajib. Nomor telepon/WhatsApp tidak diperlukan untuk undangan atau autentikasi Admin dan tidak menjadi syarat pembuatan akun.
- Saat Owner mengirim undangan, sistem membuat User berstatus `INVITED`, role `ADMIN`, dan permission awal yang dipilih dalam satu transaksi dengan invitation serta AuditEvent. Permission harus berasal dari katalog deployment-managed dan lolos delegation ceiling; default adalah deny.
- Undangan dan aktivasi Admin menggunakan email saja. WhatsApp tidak digunakan untuk mengirim invitation, activation link, password, MFA code, atau status aktivasi Admin. WhatsApp NUN tetap untuk komunikasi peserta booking dan operasi perjalanan yang telah disetujui.
- Email undangan berisi nama instalasi, pengundang, ringkasan permission, tautan sekali pakai, expiry, dan petunjuk mengabaikan jika tidak dikenali. Tautan tidak mengandung PII/secret selain token operasi acak; token disimpan hash-only, rate-limited, dan tidak dicatat.
- Admin menerima undangan, memverifikasi email, menetapkan password sendiri, dan menyelesaikan enrollment MFA sebelum status menjadi `ACTIVE` dan permission berlaku. Owner tidak pernah membuat, mengetahui, atau mengirim password Admin.
- Owner melihat status `INVITED`, `ACTIVE`, `SUSPENDED`, atau `DISABLED` pada User Management dan menerima konfirmasi melalui CMS/email sesuai preferensi notifikasi keamanan. Tidak ada notifikasi undangan melalui WhatsApp.
- Permission dipisahkan per aksi/resource (misalnya read, create, update, delete, export, approve atau aksi domain spesifik) sesuai katalog. Finance tetap read/export saja; permission Admin tidak boleh memberikan akses ke AuditEvent mutation, Owner management, atau deployment setup.
- Perubahan permission memerlukan fresh step-up, reason, Idempotency-Key, pemeriksaan delegation ceiling, dan AuditEvent atomik. Revoke efektif pada request berikutnya; histori grant/revoke tetap tersimpan.
- Penghapusan akun tidak menghapus AuditEvent atau data transaksi yang harus dipertahankan. Untuk staf yang keluar, suspend/disable dan revoke seluruh session adalah tindakan utama; histori aktor tetap dapat ditelusuri.


## 12. Pengujian PostgreSQL dan keamanan yang diwajibkan

- TOTP valid/invalid/window boundaries.
- Same TOTP counter replay sequentially.
- Same TOTP counter replay concurrently across two DB connections; secara tepatly one success.
- Older counter rejected after newer counter accepted.
- Enrollment verification consumes its counter.
- Login challenge expiry at boundary and after expiry.
- MFA_PENDING denied by every normal Admin route.
- MFA_PENDING allowed only on endpoint challenges.
- Kode pemulihan sekali pakai sequential and concurrent.
- Recovery rotation atomic; old codes invalid; new codes sekali pakai; failed transaction preserves previous set.
- Step-up masa berlaku verifikasi bound to current session and expires secara tepatly at kebijakan boundary.
- User suspend/disable/MFA replace revokes sessions.
- Origin allowed/denied/missing/tidak sesuai format/fallback ke Referer matrix.
- Durable rate limit shared across multiple API instances and race-safe.
- 429 Retry-After and account enumeration resistance.
- Missing/invalid/wrong-version encryption key behavior.
- V1→V2 key rotation and restore compatibility.
- Cookie flags produksi/non-produksi.
- Audit redaction and menolak secara aman jika pemeriksaan gagal behavior.
- Session revocation and logout idempotency.

Mocks/unit tests alone do not satisfy replay, recovery concurrency, pencabutan sesi, durable rate limiting, transaction rollback, or challenge expiry requirements. PostgreSQL-backed tests now cover TOTP replay, recovery rotation/sekali pakai/rollback, challenge expiry, MFA_PENDING isolation, and shared rate limits. Full NestJS/browser E2E, broader pencabutan sesi siklus hidup, and operational simulasi pemulihans remain.

## 13. Keputusan deployment dan engineering

Butir berikut merupakan keputusan desain keamanan/deployment ZiroCraft, bukan pertanyaan untuk NUN:

- Menetapkan bawaan MFA untuk akun staf dan tindakan privileged/sensitif. Baseline mewajibkan MFA/step-up pada operasi berisiko tinggi; cakupan wajib enrollment ditetapkan melalui threat/risk review.
- Menetapkan session TTL, idle timeout, dan masa berlaku verifikasi step-up berdasarkan risiko serta kebutuhan keamanan instalasi.
- Memilih KMS/HSM/pengelola secret, key custody, rotasi, backup, recovery, dan prosedur key-loss.
- Menetapkan konfigurasi Origin/CORS/CSRF, cookie kebijakan, proxy tepercaya, rate-limit threshold, dan alert.
- Menetapkan runbook provisioning Owner, pemulihan akun, recovery Admin, pencabutan session, dan incident response.
- Menetapkan TOTP sebagai metode MFA V1; tidak ada ketergantungan pada email/SMS OTP untuk customer checkout.

NUN hanya menetapkan staf nyata yang membutuhkan akses dan menjalankan proses operasional sesuai tanggung jawabnya. ZiroCraft menetapkan role/permission, kontrol keamanan, dan penegakannya.

Durable PostgreSQL rate limiting dan challenge MFA-expiry behavior sudah menjadi bagian baseline Identity/Security. Pekerjaan tersisa adalah gerbang deployment, E2E, pencabutan sesi, secret/key management, dan bukti operasional yang tercantum di atas.

### 13.1 Variabel lingkungan keamanan Identity V1

Lingkungan deployment wajib menyediakan nilai berikut di luar Git dan di luar lapisan container image:

| Variabel                            | Ketentuan                                                             | Catatan                                                                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MFA_ENCRYPTION_KEY_V1`             | Base64 yang setelah didekode menghasilkan tepat 32 byte acak          | Pertahankan selama ciphertext V1 masih tersedia                                                                                                                |
| `MFA_ENCRYPTION_KEY_V2`             | Base64 yang setelah didekode menghasilkan tepat 32 byte acak          | Sediakan sebelum memilih V2 sebagai versi penulis aktif                                                                                                        |
| `MFA_ENCRYPTION_ACTIVE_KEY_VERSION` | `v1` atau `v2`; bawaan `v1`                                           | Pembaca menerima kedua versi selama kunci terkait masih tersedia                                                                                               |
| `RATE_LIMIT_HMAC_KEY`               | Base64 yang setelah didekode menghasilkan tepat 32 byte acak          | Terpisah dari kunci enkripsi MFA; implementasi saat ini hanya mendukung rotasi satu kunci                                                                      |
| `CSRF_HMAC_KEY`                     | Base64 yang setelah didekode menghasilkan tepat 32 byte acak          | Wajib tersedia untuk CsrfTokenService pada produksi; khusus setiap instalasi/lingkungan; terikat pada cookie sesi; rotasi satu kunci tanpa pembacaan dua kunci |
| `RATE_LIMIT_WINDOW_SECONDS`         | 60–3600; bawaan 300                                                   | Jendela tetap yang digunakan bersama                                                                                                                           |
| `RATE_LIMIT_MAX_ATTEMPTS`           | 2–50; bawaan 5                                                        | Menghitung seluruh permintaan pada setiap kelompok tindakan/akun dan tindakan/IP                                                                               |
| `RATE_LIMIT_BLOCK_SECONDS`          | 60–3600; bawaan 300                                                   | Durasi pemblokiran                                                                                                                                             |
| `TRUST_PROXY`                       | Jumlah hop tepercaya yang tepat atau CIDR proxy tepercaya; bawaan `0` | Jangan pernah mengatur ke `true`; `request.ip` digunakan sebagai cakupan IP untuk pembatasan laju                                                              |

Buat secret menggunakan pembangkit acak yang aman secara kriptografis (misalnya, `openssl rand -base64 32`) dan simpan pada pengelola secret yang dipilih. `CSRF_HMAC_KEY` harus dibuat terpisah dari MFA encryption key dan rate-limit HMAC key. Mengganti key ini membuat token CSRF yang telah diterbitkan tidak valid; cookie sesi tetap ada dan klien harus mengambil token baru melalui `GET /auth/me` atau login. Kontrak V1 mendukung satu key aktif, tanpa dual-key read. HMAC key rate limit belum mendukung rotasi dual-read pada implementasi V1 ini; lakukan rotasi hanya setelah seluruh active block window maksimum berakhir, atau implementasikan transisi dual-key sebelum rotasi. Rotasi enkripsi MFA V1→V2 memerlukan job re-enkripsi dan simulasi pemulihan sebelum V1 dihentikan.

Jangan menyatakan kesiapan produksi selesai sebelum provisioning secret, topologi proxy tepercaya, kontrol akses key, backup/restore key, dan kepemilikan rotasi telah diuji pada lingkungan deployment.

### 13.2 Batas keamanan pemasangan dan callback penyedia

- TRUST_PROXY adalah satu-satunya konfigurasi runtime yang didukung; bawaan 0. Deployment boleh menetapkan secara tepat trusted hop count atau explicit proxy tepercaya CIDRs. TRUSTED_PROXY_HOPS bukan alias dan harus ditolak oleh validasi konfigurasi pemasangan. Nilai tidak sesuai format/boolean trust-all atau forwarded header dari untrusted peer tidak boleh mengaktifkan trust. Startup wajib menjalankan schema validation lengkap untuk seluruh nilai TRUST_PROXY. Edge proxy menghapus header forwarded dari klien dan menulis ulang header yang dipercaya.
- APP_PUBLIC_HOSTS dan Origin daftar izins adalah konfigurasi per instalasi. Host/origin tidak boleh dipilih oleh request header. HTTPS termination, canonical host, cookie domain/path, dan redirect kebijakan harus diuji pada topologi nyata.
- **Kondisi main saat ini — cookie sesi:** `CsrfTokenService` membuat token dari nama cookie sesi + raw token sesi menggunakan `CSRF_HMAC_KEY`; `CsrfGuard` membaca cookie sesi dan memverifikasi header `X-CSRF-Token` dengan waktu konstan compare. Production startup gagal bila key tidak tersedia/invalid; login dan `GET /auth/me` menerbitkan token; respons token no-store. Rotasi key membatalkan token yang sudah diterbitkan, tanpa mencabut cookie sesi.
- **Kapabilitas publik — runtime checkout V1 aktif:** `POST /public/checkout/contexts` membuat context yang terikat pada Departure, jumlah peserta, dan slot peserta; respons no-store menetapkan cookie HttpOnly dan mengembalikan token CSRF HMAC yang terikat pada cookie context. Bootstrap dilindungi kebijakan Origin global karena belum ada cookie capability sebelumnya. `POST /public/bookings` memverifikasi token terhadap cookie checkout context secara eksplisit sebelum membuat Booking; setelah sukses, respons menetapkan `PublicBookingAccessGrant` dan mengembalikan token CSRF baru yang terikat pada cookie Booking. Service mengunci context dan slot peserta, memeriksa expiry/status/target, serta mengizinkan replay hanya untuk Booking yang sama. `CsrfGuard` session-only memang tidak melindungi capability ini dengan sendirinya; verifikasi khusus dilakukan oleh controller. PrivateTripRequest/Offer grant flow tetap legacy/deferred dan tidak aktif pada V1. Unit/service/HTTP tests sudah mencakup bootstrap, target legacy ditolak, context/slot binding, expiry, Trip OFF, dan idempotent replay. Lengkapi HTTP/browser adversarial tests untuk exact Origin, missing/invalid token, cookie/token lintas context, rotasi/revokasi, dan cross-site form/fetch sebelum go-live.
- Semua token tidak boleh masuk URL/log/analitik; SameSite cookie dan Fetch Metadata hanya pertahanan berlapis. `CSRF_HMAC_KEY` per installation disimpan di pengelola secret; tidak boleh berbagi dengan MFA encryption atau rate-limit HMAC key.
- Callback penyedia memiliki autentikasi khusus penyedia (signature/secret per merchant dan lingkungan), pengiriman yang hanya menggunakan HTTPS, perbandingan dengan waktu konstan, batas timestamp/jendela pencegahan replay bila didukung, identitas event/idempotensi yang stabil, kanonisasi payload, dan secret rotation/revocation. daftar izin IP hanya pertahanan berlapis. Callback tidak boleh mengubah tenant/install context atau status domain dari payload tanpa lookup internal dan invariant validation.

## 14. Perlindungan NIK dan identitas peserta NUN V1

> Kontrak input NIK dan perlindungan PII untuk checkout NUN V1. Foto/scan KTP tidak dikumpulkan. Dokumen ini bukan spesifikasi aktivasi capability Restricted Evidence generik.

### 14.1 Keputusan V1

- Formulir peserta meminta NIK 16 digit sebagai string, nama sesuai KTP, tanggal lahir, gender, nomor WhatsApp, alamat peserta, dan data kontak darurat. Alamat selalu tersedia pada formulir dan wajib hanya jika published Trip snapshot mengatur `participantRequirements.registeredAddressRequired=true`; jika false, alamat opsional. `hikingBookingCode` **opsional** dan bukan prasyarat checkout. Admin dapat melengkapinya setelah NUN memperoleh kode resmi, dengan audit trail.
- Kode izin resmi disimpan hanya sebagai AES-256-GCM ciphertext pada `hiking_booking_code_ciphertext` dengan random 96-bit IV, authentication tag 128-bit, envelope versi key, dan AAD purpose `PERMIT_CODE`. Pembacaan plaintext hanya terjadi di backend Permit workspace setelah permission khusus lolos; jangan menyalin kode ke AuditEvent, log, analytics, atau export umum. Key menggunakan key ring `PARTICIPANT_PII_ENCRYPTION_KEY_V1/V2`; rotasi mempertahankan key versi lama sampai seluruh ciphertext terkait selesai di-reencrypt.
- Checkout menampilkan dan meminta persetujuan Booker atas versi immutable `NUN_WNI_GROUP_DATA_V1`, yang secara eksplisit menyatakan seluruh peserta WNI, kebenaran data rombongan, dan Privacy Notice yang ditampilkan. Pernyataan ini adalah deklarasi Booker, bukan verifikasi kewarganegaraan; NIK 16 digit tidak boleh diperlakukan sebagai bukti WNI.
- Peserta mengetik NIK secara langsung. Website **tidak menyediakan unggahan foto/scan KTP**, baik sisi depan maupun belakang.
- V1 tidak membuat `TemporaryRestrictedUpload`, KTP upload intent, upload URL, proses scanner KTP, atau `RestrictedEvidenceRecord` untuk foto KTP.
- Bukti refund dan lampiran Finance menggunakan MediaAsset privat dengan purpose yang sesuai. NUN V1 memakai Midtrans dan tidak menyediakan customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF; manual-payment proof upload hanya ekstensi generik untuk instalasi lain, bukan alur checkout NUN.

### 14.2 Perlindungan NIK

- NIK diperlakukan sebagai data identitas sensitif: simpan sebagai string, validasi 16 digit sesuai kebijakan NUN WNI-only, enkripsi saat tersimpan, masking pada tampilan, dan batasi pembacaan berdasarkan permission serta scope.
- Jangan gunakan NIK sebagai primary key, business identifier publik, URL, DOM ID, analitik property, atau idempotency key.
- Jangan mencatat NIK lengkap pada application log, audit event biasa, tracing, telemetry, atau laporan error.
- Akses baca NIK harus memiliki alasan dan jejak audit sesuai kebijakan akses PII. Ekspor massal NIK tidak tersedia pada V1.

### 14.3 Batas Core reusable

Core tidak boleh mengunci semua instalasi pada NIK sebagai satu-satunya jenis identitas. Policy identitas dikonfigurasi per instalasi. NUN V1 memilih NIK; instalasi lain dapat memilih dokumen identitas lain sesuai kebutuhan dan hukum setempat. Mekanisme abstraksi identitas tidak berarti Core harus menyediakan upload dokumen jika kebijakan instalasi tidak memerlukannya.

Restricted Evidence adalah kapabilitas generik opsional yang terpisah dari MediaAsset. Capability ini tidak aktif pada NUN V1 dan tidak menjadi bagian checkout, tidak menerima foto KTP, serta tidak menjadi prasyarat Booking. Jika instalasi lain memiliki kebutuhan sah untuk mengaktifkannya, storage, permission, retention, dan audit harus ditetapkan melalui kontrak terpisah.

### 14.4 Data historis KTP dan Restricted Evidence

- `KTP_FRONT` yang mungkin sudah tersimpan dari implementasi/migrasi historis bukan kebutuhan intake baru dan tidak boleh diminta, dibuat, atau dijadikan syarat checkout NUN V1.
- Schema NUN V1 tidak menggunakan `TemporaryRestrictedUpload` atau guard/constraint KTP-specific pada checkout. Tidak boleh dibuat migration cleanup kedua hanya untuk mengulang perubahan tersebut. Record atau object historis yang mungkin masih berada pada penyimpanan eksternal tidak otomatis dihapus; keberadaan dan disposition-nya diverifikasi melalui populated-database/provider-object preflight sebelum deployment atau cleanup operasional.
- Data historis yang masih wajib disimpan dipertahankan sesuai retention/Legal Hold; penghapusan object yang memang telah disetujui dilakukan melalui workflow storage terpisah dan terverifikasi, bukan efek samping `DROP TABLE`.
- Tidak ada migration yang boleh mengubah atau mengenkripsi ulang NIK historis sebagai bagian dari cleanup KTP.

### 14.5 Kriteria penerimaan

- Checkout dapat diselesaikan tanpa mengunggah file identitas apa pun.
- Tidak ada endpoint, model runtime, UI, atau permission untuk unggah foto KTP pada alur Booking NUN V1.
- NIK tetap dienkripsi, dimasking, dan tidak muncul di log/analitik.
- Penghapusan upload KTP tidak menghapus upload bukti pembayaran, refund, atau lampiran biaya yang memiliki kontrak terpisah.

### 14.6 Dokumen terkait

- [Aturan Bisnis](../business/BusinessRules.md)
- [Kontrak API Booking dan Pembayaran](../api/APIContracts.md)
- [Desain Checkout checkout dan identitas peserta](../runtime/RuntimeOperations.md)
- [Spesifikasi Keamanan Identitas](./SecuritySpecification.md)

Materi schema abstraction memiliki pemilik terpisah: model/ownership roster di [Model Domain](../domain/DomainModel.md); field, physical schema, dan migration preflight di [Database Schema](../database/DatabaseSchema.md). dokumen ini tetap menjadi pemilik kebijakan perlindungan NIK/PII dan kontrol aksesnya. Desain field tidak boleh ditafsirkan sebagai bukti implementasi; status source dan environment berada pada `ImplementationProgress.md`.

## 15. Keterkaitan keamanan dan penanggung jawab tindak lanjut

Kontrol Security tidak memerlukan dokumen standalone tambahan. Threat/risk, incident response, serta retention/privacy mengikuti pemilik domain dan operasi yang ditetapkan di bawah; status aktivitas operasional tetap dibuktikan pada `ImplementationProgress.md`.

| Topik                                        | Referensi aktual                                                                                                                                                                                                        | Pemilik utama                                                                         | Gap yang masih dicatat                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Threat/risk assessment                       | [Authentication API](../api/APIContracts.md), [Access Control](#kontrol-akses-dan-matriks-otorisasi), dan [Testing Strategy](../testing/TestingAndRelease.md)                                                           | Security bersama Backend dan Testing                                                  | Tidak ditemukan dokumen threat model standalone; pastikan threat/risk coverage lintas domain ditautkan ke invariant dan test yang relevan.                                                                                                                                                                                                            |
| Incident response                            | [Operational Readiness](../runtime/RuntimeOperations.md) §10 dan [Backup Recovery](../runtime/RuntimeOperations.md)                                                                                                     | Readiness/Operations                                                                  | Runbook, penanggung jawab deployment, latihan, dan bukti incident readiness belum terverifikasi sebagai kegiatan operasional.                                                                                                                                                                                                                         |
| Retention, privacy, deletion, dan Legal Hold | [Spesifikasi Keamanan](./SecuritySpecification.md) §§5–8, [§14 Perlindungan NIK dan Identitas Peserta](#14-perlindungan-nik-dan-identitas-peserta-nun-v1), serta [Kontrak API Finance](../api/APIContracts.md) §8.3–8.4 | Business/legal untuk dasar kebijakan; Schema/API/Operations untuk kontrak dan runtime | Tidak ditemukan dokumen privacy/retention standalone pada path yang diusulkan. Minimum retensi operasional peserta telah dikonfirmasi sebagai keputusan bisnis [Aturan Bisnis](../business/BusinessRules.md) §12.2.4; dasar hukum formal, kategori retensi finansial, dan generic retention runtime Booking/Participant/Finance belum final/terbukti. |
| Encryption, key custody, rotation, dan PII   | §9 dokumen ini, kontrak Restricted Evidence di atas, dan [Media Runtime](../runtime/RuntimeOperations.md) §12                                                                                                           | Security/Backend untuk kontrol; Operations/Readiness untuk provisioning dan recovery  | Implementasi enkripsi MFA tidak membuktikan custody/rotation/recovery key operasional atau enkripsi end-to-end NIK/alamat pada alur Booking.                                                                                                                                                                                                          |
| Backup/recovery dan secret management        | [Backup Recovery](../runtime/RuntimeOperations.md), [System Architecture](../architecture/SystemArchitecture.md), dan [Runtime Setup](../runtime/RuntimeOperations.md), dan Operational Readiness §3, §9–10             | Operations, Architecture, dan Readiness                                               | Backup produksi/off-site, PITR/simulasi pemulihan, key recovery, dan verifikasi konfigurasi pemasangan masih memerlukan bukti operasional.                                                                                                                                                                                                            |

## Kontrol Akses dan Matriks Otorisasi

> Kontrak teknis permission dan resource-scope. Dokumen ini tidak menetapkan role assignment final NUN. Permission codes dimiliki ZiroCraft; NUN menentukan staf/role mana yang memperoleh grants sesuai tanggung jawab. Default adalah deny.

### 1. Prinsip penegakan

1. Setiap API Admin terlindungi memerlukan session valid, User ACTIVE, permission yang sesuai, dan resource-scope check.
2. Guard pada controller bukan satu-satunya lapisan: application use case harus memeriksa konteks resource/ownership sebelum membaca atau mengubah data sensitif.
3. Endpoint publik hanya boleh mengakses sumber daya publik/yang telah diterbitkan. Identifier UUID atau booking reference bukan bukti otorisasi.
4. Permission bersifat granular dan tidak diwariskan implisit. CMS Editor tidak otomatis mendapat Finance, Verifikasi pembayaran, PII, Restricted Evidence, atau Audit.
5. Backend adalah enforcement point. Menyembunyikan menu/tombol frontend bukan kontrol keamanan.
6. Role-to-permission mapping dapat berbeda antar instalasi; role name tidak boleh di-hardcode dalam domain service.
7. Aksi sensitif memakai MFA step-up/masa berlaku verifikasi sesuai security kebijakan. Daftar operasi yang mewajibkan step-up harus eksplisit dan diuji.
8. Setiap perubahan privilege, akses data sensitif, ekspor, keputusan uang, dan disclosure menghasilkan AuditEvent.
9. Bila audit diwajibkan untuk aksi sensitif dan audit gagal, aksi harus fail closed.
10. Permission yang belum terdaftar tidak boleh diterima hanya karena pola nama atau role yang dikenal.
11. Jabatan Admin tidak otomatis memberi akses Restricted Evidence. Search metadata, metadata detail, full identity, dan file access adalah permission terpisah. Role grants ditentukan NUN berdasarkan job responsibility; CMS/Finance/manifest permissions tidak imply evidence access.

### Batas otorisasi Legal Hold dan Retention

- `legal_hold.manage` hanya mengizinkan pembuatan/penutupan case dan pengaitan subject yang eksplisit. Setiap subject harus berada dalam scope instalasi dan memiliki subject reference yang tervalidasi; `LegalHoldSubject` mengikuti schema [Database Schema](../database/DatabaseSchema.md); typed Booking/Participant retention dan Finance archive bukan scope V1. Create/close wajib reason, authority reference bila relevan, step-up terbaru, AuditEvent, idempotency, serta transaksi atomik sesuai lock order. Permission ini tidak memberi hak mengubah `RetentionAssignment` atau menjalankan DELETE/ANONYMIZE/ARCHIVE.
- `retention_policy.manage` hanya mengelola metadata kebijakan melalui DRAFT → ACTIVE → RETIRED. Approval tidak boleh mengubah assignment snapshot yang sudah dibuat. Policy ACTIVE wajib memiliki dasar, pihak yang menyetujui, periode berlaku, dan tindakan, dan durasi yang disetujui; tidak ada endpoint Admin untuk memaksa due date atau mengubah assignment.
- `RetentionAssignment` hanya dibuat oleh trusted siklus hidup service dari event sumber yang tervalidasi. Public checkout, Booker, CMS, dan Admin tidak boleh mengirim/menentukan `retentionStartedAt`, `dueAt`, `policyVersion`, `retentionBasisSnapshot`, `retentionActionSnapshot`, atau status assignment.
- Claim, process, retry, resume, dan completion Retention Worker adalah internal workload operations melalui queue/job consumer; tidak ada public/Admin HTTP endpoint untuk menjalankan destructive worker. Worker memakai principal internal trusted bootstrap per instalasi, terpisah dari sesi Admin, dengan capability khusus untuk handler retention dan akses minimum ke assignment/subject/hold/outbox/audit.
- Worker wajib menolak secara aman jika pemeriksaan gagal bila identity, assignment provenance, due timestamp, typed source, atau Legal Hold tidak dapat diverifikasi. Outbox replay umum tidak boleh melewati pemeriksaan Legal Hold pada setiap target eksternal.

### 2. Aktor dan konteks akses

| Actor                          | Identitas                                                         | Batas akses                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pengunjung publik              | Anonim                                                            | Site/Catalog yang telah dipublikasikan, pembacaan ketersediaan, pembuatan Request/Booking publik; akses privat mengikuti capability terpisah                |
| Booker                         | Cookie `PublicBookingAccessGrant` yang valid untuk satu Booking   | Ringkasan aman Booking dan instruksi/status pembayaran Midtrans; tidak memiliki upload bukti, PaymentSubmission, binary evidence, Finance, atau PII peserta |
| Admin staff                    | User + session + permission efektifs                              | Hanya resource/action yang diizinkan; scope berdasarkan modul dan konteks resource                                                                          |
| System worker                  | Principal internal non-human dari trusted bootstrap per instalasi | Hanya job/action yang diberikan capability handler; tidak menggunakan akun Admin manusia atau identitas dari caller                                         |
| Payment provider               | Verified identitas penyedia/signature                             | Hanya callback/event yang sesuai integrasi aktif; tidak dapat memilih status internal                                                                       |
| Authorized authority recipient | Bukan actor aplikasi                                              | Penerima disclosure; identitas, legal basis, scope dan keputusan dicatat oleh Admin berwenang                                                               |

### Batas instalasi dan principal non-human

- V1 menjalankan satu backend dan satu database operasional per klien; instalasi adalah security/tenant boundary. Tidak ada cross-installation query atau shared tenant table. Konteks instalasi ditentukan deployment/host routing yang tervalidasi, bukan `tenantId`, `X-Tenant-*`, `installationId`, atau resource ID yang dikirim klien.
- Setiap request tetap memverifikasi resource ownership/relationship terhadap database instalasi aktif. Foreign resource ID, ketidaksesuaianed owner, unknown host, atau resource dari instalasi lain harus menghasilkan deny/not-found tanpa enumeration dan tanpa fallback ke instalasi lain.
- Worker in-process V1 memakai satu principal `SYSTEM_WORKER` non-human stabil per instalasi dari trusted bootstrap. Capability dan typed cakupan sumber daya tetap dibatasi per jenis handler/job; `actor_reference`/queue payload tidak mengautentikasi dirinya sendiri. Media Runtime mempertahankan database capability roles sempit yang ditegakkan SQL grants/triggers untuk scan/variant/delivery/public-read/cleanup serta cache invalidation provider-only; ini bukan service deployment terpisah. `media_retention_manager` hanya untuk provisioning assignment retensi yang disetujui. Tidak ada role/credential per job generik lain tanpa kebutuhan privilege yang nyata. Jika kelak worker dipisah menjadi proses/service deployment independen, provision principal tersendiri untuk batas proses tersebut.
- Penyedia pembayaran hanya memperoleh kemampuan mengirim callback terautentikasi untuk merchant/lingkungan instalasi yang terikat. Tanda tangan/identitas penyedia diverifikasi sebelum pencarian peristiwa; payload tidak boleh memilih tenant, User, Booking, atau status internal. Callback yang valid secara kriptografis tetapi tidak cocok dengan order/resource lokal dikarantina/ditolak, bukan dicari pada instalasi lain.
- Jika kelak shared-database multi-tenant ditawarkan, wajib ada ADR terpisah yang menetapkan tenant context propagation, database row-level isolation, tenant-scoped unique/FK constraints, worker/provider scope, backup/restore, dan adversarial cross-tenant tests. Hal itu bukan asumsi atau permission V1.

## Akses publik Booking tanpa akun pelanggan

- `bookingReference` hanya locator, bukan credential. Public Booking read/mutation setelah checkout memerlukan cookie capability `PublicBookingAccessGrant` yang hash-nya cocok dengan Booking tujuan.
- Cookie diterbitkan setelah Booking standar commit, khusus host, Secure, HttpOnly, SameSite=Lax, dan path-scoped ke resource Booking terkait. Offer acceptance adalah legacy/deferred dan tidak menerbitkan PublicBookingAccessGrant. Cookie tidak pernah dikirim melalui JSON/URL atau dicatat pada log.
- Grant hanya mengizinkan ringkasan aman serta pembacaan instruksi/status pembayaran Midtrans untuk Booking yang sama. Tidak ada upload bukti pembayaran, PaymentSubmission, akses binary evidence, full participant PII, KTP, Finance, atau Booking lain.
- `PublicCheckoutContext` bukan credential pasca-checkout: context selesai menjadi COMPLETED dan tetap dibatasi idle 30 menit/absolute 2 jam. Grant akses Booking adalah resource terpisah.
- Tidak ada akun pelanggan, password, OTP, magic link, atau public recovery endpoint. Kehilangan cookie ditangani melalui kanal resmi NUN.

## Akses Private Trip Request/Offer melalui situs web (warisan/ditunda)

> Warisan/ditunda contract. NUN V1 tidak menerbitkan PrivateTripRequest, Offer, atau PublicPrivateTripRequestAccessGrant untuk customer journey. Private Trip katalog publik memakai PublicBookingAccessGrant setelah checkout Booking standar; permintaan khusus ditangani di luar sistem. Poin-poin berikut hanya mempertahankan invariant keamanan historis jika persistence legacy ditinjau; seluruh route/flow ini tidak termasuk V1 acceptance dan tidak boleh diaktifkan.

- Khusus data warisan: model lama mengizinkan pelanggan membaca Request/Offer melalui cookie `PublicPrivateTripRequestAccessGrant`; tidak ada penerbitan grant atau route tersebut pada V1.
- `offerCode` dan `offerReference` hanya locator; keduanya tidak memberi otorisasi tanpa cookie grant yang valid.
- Grant disimpan hash-only, dibatasi pada satu `PrivateTripRequest`, berlaku maksimum 180 hari, dan dicabut ketika Request ditutup atau dikonversi menjadi Booking. Grant tidak memberi akses ke Booking atau PII peserta.
- Tidak ada akun pelanggan, password, OTP, magic link, atau participant-intake link. Jika cookie hilang, pelanggan menghubungi kanal resmi NUN untuk bantuan Admin yang dicatat dan diaudit; tidak ada recovery lintas perangkat otomatis.
- Route read/accept/decline hanya tersimpan sebagai legacy reference di [Kontrak API](../api/APIContracts.md) §3; tidak ada route aktif pada V1. `PublicPrivateTripRequestAccessGrant` bukan authority customer journey V1. Jangan memprovisioning TTL atau mengimplementasikan cookie issuance/revocation/browser acceptance legacy.

## Batas API edge dan otorisasi pemasangan

- Installation scope adalah batas deployment yang dipilih server dari konfigurasi runtime/connection binding yang tervalidasi. Client tidak dapat memilih atau override scope melalui tenantId, installationId, Host, forwarded host, query, cookie tambahan, atau header custom.
- V1 mengisolasi klien melalui backend/database/secrets/storage/provider credentials terpisah. Tidak ada shared-database tenant partitioning V1. Di dalam satu instalasi, seluruh use case tetap memvalidasi ownership/cakupan sumber daya dan relasi aggregate; identifier yang valid bukan bukti akses.
- Workload identity merupakan actor terpisah dari Admin dan Provider. Worker in-process V1 memakai principal internal per instalasi dengan capability/action scope terbatas per handler; Outbox event/payload tidak mengautentikasi pengirim. Credential audience-bound, rotatable/revocable, dan principal per proses baru diwajibkan jika worker kelak benar-benar dipisah ke deployment independen. DB/secret access tetap dibatasi pada kebutuhan runtime.
- Provider actor hanya dapat masuk melalui adapter callback terdaftar dengan provider-specific signature/authentication dan pengikatan merchant/lingkungan. Payload tidak dapat memilih installation, tenant, actor, role, permission, Booking state, atau resource owner. Adapter mencari internal instruction/order binding dan menolak ketidaksesuaian.
- Trusted proxy hanya mengubah request context setelah peer lolos konfigurasi trust; X-Forwarded-\* dari klien langsung diabaikan/ditolak. Canonical host/origin berasal dari daftar izin konfigurasi instalasi.
- Browser cookie mutation wajib memenuhi CSRF token yang terikat session/capability dan Origin/Referer daftar izin. Tidak ada bypass berdasarkan public route, login, atau endpoint yang dianggap low risk. Server-to-server routes memakai workload/autentikasi penyedia dan tidak menerima cookie sesi.

Default deny berlaku pada seluruh boundary di atas.

### 3. Katalog permission dan cakupan sumber daya

| Domain / permission                                                                       | Operasi yang diizinkan                                                                                                                                                                                                  | Resource scope dan pembatasan                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `identity.user.read`                                                                      | Membaca direktori staf dan metadata minimum                                                                                                                                                                             | Filter/pagination daftar izin; status siklus hidup boleh ditampilkan; tidak membuka password/hash, session secret, MFA/recovery secret, invitation/reset token, atau PII yang tidak diperlukan                                                                                                                                                                                               |
| `identity.user.invite`                                                                    | Mengundang staf                                                                                                                                                                                                         | Hanya role/permission yang boleh didelegasikan oleh actor                                                                                                                                                                                                                                                                                                                                    |
| `identity.user.manage`                                                                    | Suspend, reaktivasi, atau disable akun staf                                                                                                                                                                             | Target hanya ADMIN; OWNER dan self-target ditolak; fresh TOTP, reason, Idempotency-Key, pencabutan sesi saat suspend/disable, audit atomik; disable terminal                                                                                                                                                                                                                                 |
| `identity.session.revoke`                                                                 | Mencabut seluruh sesi akun staf lain                                                                                                                                                                                    | Target hanya ADMIN; Owner dan self-target ditolak; termasuk MFA_PENDING; fresh TOTP, reason, Idempotency-Key, audit atomik; histori session dipertahankan                                                                                                                                                                                                                                    |
| `identity.role.read`                                                                      | Membaca role/permission mapping                                                                                                                                                                                         | Tidak menampilkan secret                                                                                                                                                                                                                                                                                                                                                                     |
| `identity.role.manage`                                                                    | Grant/revoke role yang sudah ada untuk user lain                                                                                                                                                                        | Fresh step-up + reason + Idempotency-Key; role harus explicitly delegable; seluruh permission role target berada dalam batas delegasi actor; self-target/self-grant ditolak; audit atomik; tidak dapat mengubah roles/permissions/role_permissions catalog                                                                                                                                   |
| `cms.page.read`                                                                           | Membaca page/revision Admin                                                                                                                                                                                             | Draft hanya untuk actor dengan permission; preview terpisah                                                                                                                                                                                                                                                                                                                                  |
| `cms.page.create`                                                                         | Membuat page draft                                                                                                                                                                                                      | Template dan field yang masuk daftar izin                                                                                                                                                                                                                                                                                                                                                    |
| `cms.page.update`                                                                         | Mengubah draft                                                                                                                                                                                                          | Revisi yang diharapkan dan pemeriksaan pemilik/sumber daya                                                                                                                                                                                                                                                                                                                                   |
| `cms.page.preview`                                                                        | Pratinjau draf                                                                                                                                                                                                          | Authenticated; tidak tersedia melalui cache publik/tautan berbagi secara bawaan                                                                                                                                                                                                                                                                                                              |
| `cms.page.publish`                                                                        | Menerbitkan atau membatalkan publikasi revision                                                                                                                                                                         | Step-up sesuai kebijakan, optimistic concurrency, audit/Outbox; media harus CLEAN/PUBLIC/tidak diblokir dan dimiliki revision tersebut. Promosi visibility merupakan aksi terpisah dengan `cms.media.manage`.                                                                                                                                                                                |
| `cms.media.read`                                                                          | Membaca media metadata                                                                                                                                                                                                  | Hanya purpose CMS_CONTENT; tidak dapat enumerate CATALOG_CONTENT atau payment/refund/expense assets                                                                                                                                                                                                                                                                                          |
| `cms.media.upload`                                                                        | Upload media ke private quarantine                                                                                                                                                                                      | Server menetapkan purpose CMS_CONTENT; size/type/checksum/object verification; scanner worker only may set CLEAN                                                                                                                                                                                                                                                                             |
| `cms.site_configuration.read`                                                             | Membaca revision/pointer konfigurasi situs                                                                                                                                                                              | khusus Owner pada baseline V1; Admin tidak mendapatkannya secara bawaan; draf/pratinjau tidak ditampilkan ke publik                                                                                                                                                                                                                                                                          |
| `cms.site_configuration.manage`                                                           | Mengubah/menerbitkan konfigurasi situs                                                                                                                                                                                  | Expected revision, step-up sesuai kebijakan, audit                                                                                                                                                                                                                                                                                                                                           |
| `cms.navigation.read`                                                                     | Membaca navigation source records                                                                                                                                                                                       | Tidak membaca draft/published snapshot lintas scope                                                                                                                                                                                                                                                                                                                                          |
| `cms.navigation.manage`                                                                   | Mengubah menu dan item navigasi datar                                                                                                                                                                                   | Item tidak memiliki parent-child; payload legacy `parentId` ditolak                                                                                                                                                                                                                                                                                                                          |
| `cms.faq.read`                                                                            | Membaca FAQ source records                                                                                                                                                                                              | Data publik hanya tersedia melalui published SiteConfiguration snapshot                                                                                                                                                                                                                                                                                                                      |
| `cms.faq.manage`                                                                          | Mengelola FAQ source records                                                                                                                                                                                            | Perubahan public menunggu SiteConfiguration publish                                                                                                                                                                                                                                                                                                                                          |
| `cms.gallery.read`                                                                        | Membaca album/item galeri                                                                                                                                                                                               | Hanya metadata; media download tetap terpisah                                                                                                                                                                                                                                                                                                                                                |
| `cms.gallery.manage`                                                                      | Mengelola album/item galeri                                                                                                                                                                                             | Hanya media yang sesuai ownership/visibility                                                                                                                                                                                                                                                                                                                                                 |
| `cms.team_member.read`                                                                    | Membaca daftar/profil sumber pada Admin                                                                                                                                                                                 | Draft hanya sesuai cakupan sumber daya; tidak membuka PII staf atau CrewProfile private fields                                                                                                                                                                                                                                                                                               |
| `cms.team_member.preview`                                                                 | Preview revision profil Tim/Pemandu                                                                                                                                                                                     | Session valid, resource/revision scope; `no-store`; tidak memberikan URL media publik atau akses preview anonim                                                                                                                                                                                                                                                                              |
| `cms.team_member.create`                                                                  | Membuat profil tim/pemandu draft                                                                                                                                                                                        | Category daftar izin, fixed content schema, slug unik                                                                                                                                                                                                                                                                                                                                        |
| `cms.team_member.update`                                                                  | Mengubah draft profil                                                                                                                                                                                                   | Expected revision, owner check, optimistic concurrency                                                                                                                                                                                                                                                                                                                                       |
| `cms.team_member.publish`                                                                 | Publish/unpublish/reaktivasi profil                                                                                                                                                                                     | Expected revision/published pointer; media CMS_CONTENT CLEAN/PUBLIC/unblocked revision-owned; explicit media promotion memerlukan `cms.media.manage`; audit/cache invalidation; tidak memberi akses ke source SiteConfiguration atau media purpose lain                                                                                                                                      |
| `cms.team_member.archive`                                                                 | Mengarsipkan profil                                                                                                                                                                                                     | Tidak menghapus revision/audit yang direferensikan                                                                                                                                                                                                                                                                                                                                           |
| `cms.team_member.reorder`                                                                 | Mengubah urutan profil publik                                                                                                                                                                                           | Hanya ID profil dalam scope instalasi; idempotent; audit                                                                                                                                                                                                                                                                                                                                     |
| `cms.media.manage`                                                                        | Rescan dan explicit PRIVATE→PUBLIC approval CMS media                                                                                                                                                                   | Fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN + CMS_CONTENT + owner association; installation-wide asset-level approval applies to all valid CMS associations; clear delivery-revocation latch + updated_at, AuditEvent/OutboxMessage atomik; tidak dapat menandai CLEAN atau mengubah purpose                                                                            |
| `catalog.product.read`                                                                    | Membaca katalog Admin                                                                                                                                                                                                   | Draft scope; tidak membuka private evidence                                                                                                                                                                                                                                                                                                                                                  |
| `catalog.product.create`                                                                  | Membuat product draft                                                                                                                                                                                                   | Field/category daftar izin                                                                                                                                                                                                                                                                                                                                                                   |
| `catalog.product.update`                                                                  | Mengubah product draft                                                                                                                                                                                                  | Expected revision; snapshot transaksi tidak berubah                                                                                                                                                                                                                                                                                                                                          |
| `catalog.product.review`                                                                  | Mencatat konfirmasi Review revision TravelProduct                                                                                                                                                                       | Hanya current draft revision; bukti append-only; CSRF, Idempotency-Key, AuditEvent; tidak mempublikasikan                                                                                                                                                                                                                                                                                    |
| `catalog.product.publish`                                                                 | Publish catalog revision                                                                                                                                                                                                | Step-up sesuai kebijakan; media CATALOG_CONTENT CLEAN/PUBLIC/unblocked + revision-owned; explicit media promotion memerlukan `catalog.product.media.manage` dari OWNER atau ADMIN; audit                                                                                                                                                                                                     |
| `catalog.product.media.read`                                                              | Membaca metadata media Catalog                                                                                                                                                                                          | Hanya purpose CATALOG_CONTENT; tidak membaca CMS/payment/refund/finance assets                                                                                                                                                                                                                                                                                                               |
| `catalog.product.media.upload`                                                            | Upload media Catalog ke quarantine                                                                                                                                                                                      | Server menetapkan CATALOG_CONTENT; scanner worker only may set CLEAN                                                                                                                                                                                                                                                                                                                         |
| `catalog.product.media.manage`                                                            | Attach/detach dan explicit PRIVATE→PUBLIC approval media Product                                                                                                                                                        | Installation-wide Catalog media-library scope; asset-level approval applies to all valid Catalog associations; step-up terbaru, reason, expectedUpdatedAt, Idempotency-Key; hanya CATALOG_CONTENT + CLEAN + owner association; clear delivery-revocation latch + updated_at + AuditEvent/OutboxMessage atomik; historical revision association tetap immutable                               |
| `catalog.destination.read`                                                                | Membaca destination                                                                                                                                                                                                     | Draft/public distinction                                                                                                                                                                                                                                                                                                                                                                     |
| `catalog.destination.manage`                                                              | Create/update destination                                                                                                                                                                                               | Tidak mengubah Booking snapshot                                                                                                                                                                                                                                                                                                                                                              |
| `catalog.experience_category.read`                                                        | Membaca kategori pengalaman                                                                                                                                                                                             | Participation type tetap terpisah                                                                                                                                                                                                                                                                                                                                                            |
| `catalog.experience_category.manage`                                                      | Mengelola kategori pengalaman                                                                                                                                                                                           | Archive/deactivate bila sudah direferensikan                                                                                                                                                                                                                                                                                                                                                 |
| `catalog.itinerary.read`                                                                  | Membaca itinerary variants                                                                                                                                                                                              | Product/package scope                                                                                                                                                                                                                                                                                                                                                                        |
| `catalog.itinerary.manage`                                                                | Mengelola itinerary variants                                                                                                                                                                                            | Product/package compatibility dan snapshot historis                                                                                                                                                                                                                                                                                                                                          |
| `pricing.package.read`                                                                    | Membaca package                                                                                                                                                                                                         | Package inactive/history tetap dapat dibaca Admin                                                                                                                                                                                                                                                                                                                                            |
| `pricing.package.manage`                                                                  | Create/update/archive package, inclusion, add-on dan konfigurasi harga                                                                                                                                                  | Tidak hard-delete yang sudah direferensikan transaksi                                                                                                                                                                                                                                                                                                                                        |
| `pricing.meeting_point.read`                                                              | Membaca Meeting Point master                                                                                                                                                                                            | Tidak otomatis memberi participant PII                                                                                                                                                                                                                                                                                                                                                       |
| `pricing.meeting_point.manage`                                                            | Mengelola Meeting Point master                                                                                                                                                                                          | Booking/Offer snapshot tidak berubah                                                                                                                                                                                                                                                                                                                                                         |
| `pricing.add_on.read`                                                                     | Membaca add-on services                                                                                                                                                                                                 | Hanya trip-attached supplements                                                                                                                                                                                                                                                                                                                                                              |
| `pricing.add_on.manage`                                                                   | Mengelola add-on services                                                                                                                                                                                               | Tidak mengelola merchandise/rental                                                                                                                                                                                                                                                                                                                                                           |
| `scheduling.departure.read`                                                               | Membaca Departure/availability Admin                                                                                                                                                                                    | Scope operasional; PII peserta tidak otomatis termasuk                                                                                                                                                                                                                                                                                                                                       |
| `scheduling.departure.create`                                                             | Membuat Departure                                                                                                                                                                                                       | Validasi product/time/capacity                                                                                                                                                                                                                                                                                                                                                               |
| `scheduling.departure.update`                                                             | Mengubah Departure                                                                                                                                                                                                      | State/allocations membatasi field yang dapat diubah                                                                                                                                                                                                                                                                                                                                          |
| `scheduling.departure.meeting_point.manage`                                               | Mengelola mapping Meeting Point/itinerary pada Departure                                                                                                                                                                | Open Trip dan Private Trip katalog; package/product compatibility; legacy PrivateTripOffer tidak termasuk                                                                                                                                                                                                                                                                                    |
| `scheduling.departure.cancel`                                                             | Membatalkan Departure sebagai operator                                                                                                                                                                                  | Step-up, reason/actor/time, AuditEvent, Idempotency-Key; cancellation, participant remedy, offer/choice, and capacity/refund orchestration routes are partially implemented. PostgreSQL verification and WhatsApp cancellation delivery remain open                                                                                                                                          |
| `booking.read`                                                                            | Membaca Booking operasional yang pernah dikonfirmasi                                                                                                                                                                    | Boleh membaca Booker display name dan ringkasan finansial Booking pada workspace; tidak memberi akses Booker email/phone, participant PII, NIK, alamat, health notes, kontak darurat, atau permit code; field sensitif peserta memerlukan permission terpisah dan scope Booking/Departure                                                                                                    |
| `booking.private_trip.read`                                                               | Warisan/ditunda; tidak digunakan pada NUN V1                                                                                                                                                                            | —                                                                                                                                                                                                                                                                                                                                                                                            |
| `booking.private_trip.public.read`                                                        | Warisan/ditunda; tidak digunakan pada NUN V1                                                                                                                                                                            | —                                                                                                                                                                                                                                                                                                                                                                                            |
| `booking.private_trip.offer`                                                              | Warisan/ditunda; tidak digunakan pada NUN V1                                                                                                                                                                            | —                                                                                                                                                                                                                                                                                                                                                                                            |
| `booking.private_trip.close`                                                              | Warisan/ditunda; tidak digunakan pada NUN V1                                                                                                                                                                            | —                                                                                                                                                                                                                                                                                                                                                                                            |
| `booking.cancellation.create`                                                             | Mencatat permintaan pembatalan customer yang disampaikan melalui kanal resmi                                                                                                                                            | Admin merekam contact; tidak otomatis cancel/release/refund                                                                                                                                                                                                                                                                                                                                  |
| `booking.cancellation.review`                                                             | Approve/reject cancellation request                                                                                                                                                                                     | Actor, reason, kebijakan snapshot wajib; bukan izin payout                                                                                                                                                                                                                                                                                                                                   |
| `booking.reschedule.manage`                                                               | Mencatat, menyetujui pengecualian WhatsApp setelah cutoff H-7, dan mengeksekusi reschedule peserta terpilih dalam satu Booking                                                                                          | Fresh MFA step-up, resource scope Booking + participantReference, maksimal satu kali per peserta, cutoff normal paling lambat H-7 dari active assignment, exception dengan approval Admin, settlement sebelum execute hanya bila target H-3 atau lebih dekat, target Trip/format/package kompatibel dan capacity tersedia, snapshot/obligation tidak berubah, Idempotency-Key dan AuditEvent |
| `payment.obligation.read`                                                                 | Membaca PaymentObligation agregat                                                                                                                                                                                       | Read-only; tidak mengubah Booking                                                                                                                                                                                                                                                                                                                                                            |
| `payment.allocation.read`                                                                 | Membaca atribusi nominal pembayaran per peserta                                                                                                                                                                         | Scope wajib pada Booking; tidak menampilkan NIK; read-only                                                                                                                                                                                                                                                                                                                                   |
| `payment.allocation.adjust`                                                               | Mengoreksi ledger alokasi peserta melalui batch adjustment append-only zero-sum                                                                                                                                         | Fresh step-up, alasan dan `sourceReference` wajib, minimal dua peserta berbeda pada Booking/transaksi yang sama, total delta batch wajib nol, saldo net peserta tidak negatif, idempotency dan audit; tidak dapat mengubah allocation sumber                                                                                                                                                 |
| `payment.submission.read` / `payment.submission.proof.read` / `payment.submission.verify` | Generic manual-payment extension only                                                                                                                                                                                   | Tidak diberikan/diaktifkan pada NUN V1 Midtrans; tidak ada endpoint customer upload atau Admin proof verification untuk pembayaran pelanggan                                                                                                                                                                                                                                                 |
| `payment.transaction.read`                                                                | Membaca transaksi Midtrans yang diakui untuk audit Finance                                                                                                                                                              | Booking/obligation scope; provider/order reference, stage, amount, currency, receivedAt, status pengakuan; no raw webhook payload, secret, atau full PII; read-only dan AuditEvent untuk sensitive detail sesuai kebijakan                                                                                                                                                                   |
| `payment.exception.read`                                                                  | Membaca dana yang belum dapat diakui sebagai PaymentTransaction                                                                                                                                                         | ; scope Booking/PaymentObligation/receipt, masking PII, audit                                                                                                                                                                                                                                                                                                                                |
| `payment.exception.resolve`                                                               | Menyelesaikan disposition exception (CLOSE_DUPLICATE/CLOSE_INVALID) dan membuat/menyelesaikan percobaan RETURN_FUNDS (PENDING/UNKNOWN/SUCCEEDED/FAILED); tidak dapat menerapkan receipt atau membuat PaymentTransaction | Wajib step-up MFA terbaru, alasan, Idempotency-Key, klaim proof intent payout yang terikat pada attempt, dan audit; tidak memberi izin untuk mengubah fakta penerimaan dana                                                                                                                                                                                                                  |
| `payment.exception.proof.read`                                                            | Membaca binary bukti pengembalian dana dari PaymentException                                                                                                                                                            | Exception scope; step-up terbaru, reason, AuditEvent; tidak otomatis memberi akses Refund payout proof lain                                                                                                                                                                                                                                                                                  |
| `payment.attempt.reconcile`                                                               | Meminta Get Status Midtrans server-to-server dan merekonsiliasi satu PaymentAttempt                                                                                                                                     | Wajib session Admin + explicit per-user grant, Origin/CSRF valid, reason 8–500 karakter, Idempotency-Key, resource scope Booking/PaymentObligation, AuditEvent; tidak menerima bukti/claim pelanggan dan tidak diberikan melalui role-wide ADMIN mapping                                                                                                                                     |
| `payment.refund.read`                                                                     | Membaca refund                                                                                                                                                                                                          | Mask sensitive data; payout proof sesuai scope                                                                                                                                                                                                                                                                                                                                               |
| `payment.refund.create`                                                                   | Membuat refund request internal                                                                                                                                                                                         | Tidak berarti approve/payout                                                                                                                                                                                                                                                                                                                                                                 |
| `payment.refund.approve`                                                                  | Approve/reject refund                                                                                                                                                                                                   | Step-up; ceiling transaction; reason/kebijakan snapshot                                                                                                                                                                                                                                                                                                                                      |
| `payment.refund.payout`                                                                   | Catat payout attempt/success                                                                                                                                                                                            | Step-up; proof/reference; hanya successful payout dihitung                                                                                                                                                                                                                                                                                                                                   |
| `payment.refund.payout.proof.read`                                                        | Membaca binary bukti payout refund                                                                                                                                                                                      | Refund scope, step-up terbaru, reason, audit                                                                                                                                                                                                                                                                                                                                                 |
| `payment.refund.payout.exception.read`                                                    | Membaca metadata transfer refund eksternal tambahan                                                                                                                                                                     | Refund scope; masked metadata; AuditEvent                                                                                                                                                                                                                                                                                                                                                    |
| `payment.refund.payout.exception.manage`                                                  | Mencatat dan memverifikasi transfer refund eksternal tambahan                                                                                                                                                           | Fresh MFA step-up, bank/provider verification reference, REFUND_PROOF, reason, idempotency, AuditEvent; tidak membuat RefundPayout kedua atau mengubah Refund                                                                                                                                                                                                                                |
| `payment.refund.payout.exception.proof.read`                                              | Membaca binary bukti exceptional refund cash-out                                                                                                                                                                        | Exception scope, step-up terbaru, reason, AuditEvent                                                                                                                                                                                                                                                                                                                                         |
| `operations.manifest.read`                                                                | Membaca manifest                                                                                                                                                                                                        | Participant fields bawaan minimal/masked; PII permission terpisah                                                                                                                                                                                                                                                                                                                            |
| `operations.checklist.read`                                                               | Read checklist                                                                                                                                                                                                          | Scope assigned/authorized Departure                                                                                                                                                                                                                                                                                                                                                          |
| `operations.checklist.manage`                                                             | Update checklist                                                                                                                                                                                                        | Scope Departure; state validation/audit                                                                                                                                                                                                                                                                                                                                                      |
| `operations.departure_history.read`                                                       | Membaca Departure History snapshot                                                                                                                                                                                      | PII minimal/masked; snapshot immutable                                                                                                                                                                                                                                                                                                                                                       |
| `operations.departure_history.finalize`                                                   | Finalisasi awal atau koreksi Departure History                                                                                                                                                                          | Step-up, expectedUpdatedAt revision terkini, reason, Idempotency-Key, AuditEvent; hanya membuat revision baru, tidak mengubah revision lama                                                                                                                                                                                                                                                  |
| `crew.read`                                                                               | Read CrewProfile                                                                                                                                                                                                        | Tidak berarti membaca staff identity/credential                                                                                                                                                                                                                                                                                                                                              |
| `crew.manage`                                                                             | Membuat/mengubah/deaktivasi CrewProfile                                                                                                                                                                                 | Create/update/deactivate requires Idempotency-Key; PUT juga requires expectedVersion; deactivation ditolak saat roster aktif masih mereferensikan profil; tidak membuat User/Admin account; private phone tidak otomatis terbaca                                                                                                                                                             |
| `operations.crew.roster.read`                                                             | Membaca roster kru aktif untuk Departure                                                                                                                                                                                | Scope Departure; hanya field tampilan/CrewProfile publik; tidak pernah mengekspos nomor telepon privat                                                                                                                                                                                                                                                                                       |
| `operations.crew.roster.manage`                                                           | Add, edit, and remove current Departure crew roster entries                                                                                                                                                             | Departure scope; ACTIVE CrewProfile for new/changed assignments; non-empty role label; administrative AuditEvent                                                                                                                                                                                                                                                                             |
| `crew.pii.read`                                                                           | Membaca phone/contact private CrewProfile                                                                                                                                                                               | `DepartureCrewRosterEntry` aktif + Departure scope; wajib reason dan AuditEvent; tidak ada akses massal atau melalui `crew.read/manage` saja                                                                                                                                                                                                                                                 |

Migration permission Payment Read hanya menambah katalog untuk `payment.obligation.read`, `payment.transaction.read`, dan `payment.allocation.read`. Tidak ada role-wide Admin mapping atau perubahan grant pengguna; pemberian akses tetap eksplisit per pengguna melalui identity lifecycle.

NUN V1 tidak memiliki permission atau endpoint untuk TripExecution, checklist operasional, operational notes, Departure History, attendance/check-in, maupun CrewAssignment aktual. Roster V1 hanya menggunakan `DepartureCrewRosterEntry` yang dikelola Admin per Departure.

| `finance.read` | Read Finance overview | Finance aggregate/read-model scope only; no source-domain mutation, no implicit `participant.pii.read`, `participant.identity.read_full`, or `evidence.*`; participant names/contact/NIK/full identity and evidence metadata/binary are excluded |
| `finance.expense.read` | Read expense metadata/records | Expense scope only; does not grant attachment metadata beyond the Expense response contract or binary access; `finance.expense.attachment.read` remains separate and audited |
| `finance.expense.attachment.read` | Membaca binary lampiran expense | Exact Expense scope, step-up MFA terbaru, purpose/reason, dan AuditEvent; metadata read tidak otomatis memberi binary access |
| `finance.expense.attachment.upload` | Upload lampiran expense | Finance service menetapkan EXPENSE_ATTACHMENT; tidak menerima purpose dari klien |
| `finance.expense.create` | Create expense | Amount/currency validation; audit |
| `finance.expense.void` | One-way RECORDED→VOIDED | Fresh step-up per kebijakan; non-empty reason; actor/time metadata; mandatory idempotency; Expense row lock; immutable facts; AuditEvent; no reactivation |
| `finance.expense_category.read` | Membaca ExpenseCategory | Seluruh metadata kategori untuk workspace pengelolaan; pilihan input Expense hanya menampilkan kategori aktif; tidak memberi akses Expense record |
| `finance.expense_category.manage` | Mengelola ExpenseCategory | Create dengan unique immutable code; update name/status dengan optimistic concurrency, Idempotency-Key, dan AuditEvent; tidak menghapus kategori dan tidak mengubah fakta Expense historis; per-user grant only, tanpa role-wide ADMIN grant |
| `finance.adjustment.read` | Read adjustment | Finance scope |
| `finance.adjustment.create` | Append signed reporting-only adjustment/secara tepat reversal | Fresh step-up per kebijakan; reason; mandatory idempotency; source context scope; original-row lock for reversal; server-derived secara tepat opposite amount/same currency/reference; one reversal per original; cannot mutate source or affect cash/expense/Booking/refund totals |
| `finance.reconciliation.read` | Read reconciliation | Source scope reketated to committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, or finalized PaymentExceptionResolution RETURN_FUNDS; statement/account references masked as needed |
| `finance.reconciliation.create` | Create immutable statement match/discrepancy | Source and settlement-account scope; typed source validation; idempotency; source/statement locks; net cumulative ceiling; step-up per kebijakan; reason/evidence reference and AuditEvent; cannot mutate source or recognize cash |
| `finance.reconciliation.reverse` | Full unmatch of one immutable reconciliation match | Same source/account scope; one full reversal only; step-up MFA terbaru; reason + evidence reference; idempotency; source/original-match locks; AuditEvent; no partial reversal, statement-line reuse, or source/cash mutation |
| `finance.report.read` | Membaca proyeksi laporan | Key/filter laporan yang masuk daftar izin; source scope; currency/date basis disclosed; data minimization; no arbitrary query |
| `finance.report.export` | Create export job dan membaca status job milik sendiri | Create: fresh MFA step-up 300 detik + reason 8–500 karakter + actor-bound Idempotency-Key. Status: requester-scoped, tanpa step-up/reason. Keduanya mencatat metadata aman/AuditEvent; PII minimized |
| `finance.report.download` | Download successful export | Fresh MFA step-up 300 detik + reason 8–500 karakter; requester/cakupan sumber daya; SUCCEEDED + not expired; authenticated private stream tanpa URL artefak; audit download |
| `audit.read` | Read AuditEvent | Sanitized metadata only; no secrets/evidence payload |
| `system.backup.read` | Membaca status dan riwayat backup/restore | Owner-only; metadata disanitasi; tidak ada raw manifest, path, key, credential, atau binary download |
| `system.backup.create` | Meminta backup manual dan mengunduh recovery set terverifikasi | Owner-only; fresh MFA step-up, reason, Idempotency-Key; private/no-store download; database + local media terenkripsi |
| `system.backup.download` | Download satu recovery set terverifikasi | Owner-only; fresh MFA step-up, reason, requester/resource scope, short-lived authenticated stream, AuditEvent; no permanent URL |
| `system.backup.restore` | Upload, verifikasi, dan explicit confirmation restore | Owner-only dan non-delegable; fresh MFA step-up + reason + exact backup ID confirmation + Idempotency-Key; maintenance fence, safety backup, isolated staging, rollback, quarantine, post-restore sign-off; tidak memberi akses filesystem/database langsung |
| `outbox.read` | Memantau Outbox metadata | Payload/error redacted; no secrets/PII |
| `outbox.replay` | Replay DEAD_LETTER Outbox | Fresh step-up, reason, Idempotency-Key, immutable event identity/payload/deduplication key, audit; only DEAD_LETTER may transition to RETRY_WAIT |
| `notification.delivery.read` | Membaca delivery metadata | Recipient masked/normalized; no provider secrets |
| `notification.integration.manage` | Mengubah status integrasi WhatsApp, enable/disable automation, dan mengirim test message | Owner-only dengan MFA step-up terbaru, reason/Idempotency-Key dan AuditEvent; tidak pernah membaca/menulis credential dari CMS; tidak ada role-wide Admin grant |
| `participant.read` | Membaca data operasional peserta | Scope Booking/Departure; hanya reference, status, cohort Departure, payment state/balance yang relevan; tidak memberi akses PII atau full identity |
| `participant.permit.read` | Membaca kode izin peserta yang dicatat pada Departure operasional | Scope exact Departure dan peserta aktif; kode tidak ikut Participants umum, Manifest, Booking, atau Finance; AuditEvent per peserta; no-store |
| `participant.permit.manage` | Mencatat atau memperbarui kode izin resmi peserta | Exact Departure/participant scope; hanya Booking terkonfirmasi, peserta dan assignment/alokasi aktif; CSRF, Idempotency-Key, expectedUpdatedAt, AuditEvent; nilai kode tidak disalin ke audit metadata |
| `notification.template.read` | Membaca template notification | Provider credentials tidak ditampilkan |
| `notification.template.manage` | Membuat/mengubah template notification | Idempotency-Key; PUT requires `expectedUpdatedAt` optimistic concurrency; channel/content validation, unique `(code, channel)`, AuditEvent; provider credentials never editable/readable |
| `evidence.intake` | Terima/claim Restricted Evidence generik bila diaktifkan oleh kebijakan instalasi | Service/use-case only; subject scope, scan CLEAN, retention kebijakan; tidak digunakan untuk foto KTP/checkout NUN V1 dan bukan grant pencarian/download Admin |
| `legal_hold.read` | Membaca Legal Hold cases | Subject-scoped access |
| `legal_hold.manage` | Membuat/menutup Legal Hold | Fresh step-up, reason/authority, audit |
| `retention_policy.read` | Membaca retention policies | Policy metadata only |
| `retention_policy.manage` | Membuat/approve/retire retention kebijakan | Fresh step-up; approver/basis/effective period wajib |
| `participant.privacy.access.fulfill` | Memenuhi permintaan akses/salinan data pribadi yang telah diverifikasi NUN melalui email/WhatsApp | Satu Booking/participant scope; field daftar izin; requester identity verification; private terautentikasi stream/no-store; reason + AuditEvent; no persistent public URL or bulk export; NIK/full identity additionally requires `participant.identity.read_full` + step-up MFA terbaru |
| `participant.privacy.erasure.review` | Menilai dan merekam disposition per kategori untuk permintaan penghapusan setelah trip | Verified request reference; reason + AuditEvent; 12 MONTH minimum, active category kebijakan/basis, Legal Hold and financial/FK dependency check; step-up MFA terbaru; cannot directly delete or write RetentionAssignment. Generic Booking/Participant retention worker bukan scope V1; tidak ada automated erasure |
| `participant.pii.read` | Membaca PII peserta yang diizinkan | Terikat purpose dan scope Booking/Departure; nama dan nomor kontak hanya untuk use case operasional terdefinisi (Participants workspace, reminder, manifest sesuai kontrak); NIK, alamat lengkap, hiking code, emergency-contact data, health/allergy notes, dan free-text special notes tidak ikut list umum; nomor mentah memerlukan purpose/scope yang sah dan AuditEvent; default masked |
| `participant.identity.read_full` | Read full identity reference | Step-up, reason, explicit audit; no bulk access by bawaan |
| `evidence.reketated.search` | Cari metadata Restricted Evidence bila diaktifkan oleh kebijakan instalasi | Opsional; wajib Booking/participant/Departure scope; tidak mengembalikan binary, storage key, NIK, atau global listing; tidak diaktifkan pada NUN V1 |
| `evidence.reketated.metadata.read` | Membaca metadata satu evidence bila diaktifkan | Opsional; subject/Booking scope; data minimum; PII permission terpisah; tidak diaktifkan pada NUN V1 |
| `evidence.reketated.file.read` | Membuka/mengunduh file Restricted Evidence bila capability diaktifkan | Opsional; explicit subject scope, step-up terbaru, purpose/reason, AuditEvent, short-lived read-only access; tidak diaktifkan pada NUN V1 |
| `evidence.disclose` | Mengungkapkan Restricted Evidence kepada penerima berwenang bila capability diaktifkan | Opsional; verifikasi kewenangan/dasar hukum, subject scope, dan penerima; audit sebelum/bersamaan disclosure; tidak diaktifkan pada NUN V1 |

#### 3.1 Role manusia dan permission per akun Admin

Role manusia V1 hanya OWNER dan ADMIN. OWNER menjadi baseline otoritas instalasi. ADMIN adalah identitas staf, bukan paket permission seragam: semua akun ADMIN dimulai default-deny dan Owner memberi/mencabut permission granular per User melalui user_permission_grants. Admin A dan Admin B dapat memiliki hak berbeda. Tidak ada role manusia baru per staf.

| Sumber otorisasi           | Aturan V1                                                                                                                                                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OWNER                      | Effective permission berasal dari role OWNER dan harus melewati MFA gate yang berlaku.                                                                                                                         |
| ADMIN                      | Tidak memperoleh permission operasional dari role_permissions. Hanya active user_permission_grants yang diberikan Owner berlaku.                                                                               |
| role_permissions           | Katalog deployment-managed; baseline permission operasional hanya pada OWNER. ADMIN tidak memiliki role-wide permission rows.                                                                                  |
| user_permission_grants     | Grant/revoke per akun oleh OWNER, reason wajib, step-up, CSRF, Idempotency-Key, AuditEvent; revoke mempertahankan histori dan menghilangkan hak pada request berikutnya.                                       |
| identity.permission.manage | OWNER-only; Admin tidak dapat memberi/mencabut permission untuk diri sendiri atau Admin lain.                                                                                                                  |
| System Backup              | `system.backup.read/create/download/restore` hanya pada role OWNER. Tidak dapat diberikan kepada ADMIN melalui `user_permission_grants`, tidak dapat didelegasikan, dan tidak dapat dipakai worker/API publik. |
| identity.role.manage       | OWNER-only; hanya mengelola penetapan role ADMIN yang sudah ada, bukan membuat role atau permission.                                                                                                           |

- Owner dapat memberikan permission CMS Page, SiteConfiguration, Navigation, FAQ, Gallery, Media, Team Directory, Catalog Product, Product Media, Destination, Experience Category, Itinerary, Pricing, Scheduling, Crew, Trip Availability (catalog.product.availability.manage), Finance, dan Audit sesuai kebutuhan akun. Permission satu domain tidak otomatis membuka domain lain.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, Preview/Review, Publish, dan mengelola konten sesuai grant per akun. Save tidak otomatis Publish. Semua tindakan penting Owner/Admin wajib menghasilkan AuditEvent.
- Grant Catalog media catalog.product.media.manage memungkinkan tindakan association/publication yang diizinkan hanya setelah asset CATALOG_CONTENT, CLEAN, owner association, delivery latch, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, AuditEvent, dan Outbox tervalidasi. Permission tidak dapat melewati scanner.
- Grant catalog.product.availability.manage memungkinkan ON/OFF Trip saja, bukan edit/publish konten. Setiap perubahan wajib reason 8–240 karakter, CSRF, fresh step-up 300 detik, Idempotency-Key, dan AuditEvent before/after.
- cms.media.manage dan cms.site_configuration.manage juga dapat diberikan per akun oleh Owner; tidak diwarisi dari hak CMS Page atau Catalog.
- audit.read hanya diberikan kepada Owner atau Admin yang ditunjuk Owner. AuditEvent immutable/append-only untuk semua pihak termasuk Owner; tidak ada UPDATE/DELETE route, UI, job, atau bypass.
- `finance.read`, `finance.report.read`, `finance.report.export`, dan `finance.report.download` adalah capability terpisah. Owner memiliki akses Finance; Admin hanya dapat diberi akses Overview/laporan/ekspor melalui grant per-user yang disetujui Owner. Expense, ExpenseCategory, FinanceAdjustment, dan ReconciliationRecord beserta seluruh operasi source-record tetap Owner-only; Admin tidak memperoleh akses workspace atau mutasi source-record. Hak laporan/ekspor tidak mencakup perubahan angka, ledger, transaksi, Booking, atau Refund.
- Permission identity.\* yang mengelola akun/role/grant tetap Owner-only kecuali keputusan Owner baru secara eksplisit mengubahnya. Grant tidak boleh mencakup identity.permission.manage atau identity.role.manage.
- Permission `system.backup.*` hanya role OWNER dan non-delegable; grant per-user ke ADMIN tidak dapat menambahkan capability backup/restore. Katalog permission dan role mapping tetap deployment-managed.
- Permission katalog, role, dan domain disimpan sebagai kode stabil dan diuji exact. UI menyembunyikan tindakan tanpa permission efektif, tetapi backend adalah otoritas final.
- Semua mutasi Owner/Admin yang berdampak pada data penting mencatat actor, timestamp server, action, target, outcome, reason, dan konteks aman. Audit failure menggagalkan mutasi yang diwajibkan diaudit.

#### 3.2 Kontrak delegation dan role siklus hidup

- `identity.role.read` hanya membaca katalog role/permission yang aman dan current grants; tidak menampilkan secret atau data internal.
- `identity.role.manage` hanya mengelola assignment `user_roles` untuk role yang sudah ada. Role/permission catalog dan `role_permissions` dikelola ZiroCraft melalui deployment seed/migration, bukan Admin runtime.
- Actor hanya boleh memberikan role yang tercantum dalam delegation daftar izin dan seluruh permission efektif role target harus berada di dalam batas delegasi actor. Permission `identity.role.manage` sendiri tidak berarti boleh mendelegasikan semua role.
- Grant/revoke ke akun sendiri ditolak. Target harus user yang ada dan berstatus INVITED atau ACTIVE; SUSPENDED/DISABLED tidak memperoleh permission efektifs.
- Invitation create/resend/revoke memakai `identity.user.invite`, reason, Idempotency-Key, expiry, sekali pakai token hash, dan audit. Role grant bukan bagian invitation payload.
- Suspend/disable dilakukan atomik dengan revoke seluruh session target (termasuk MFA_PENDING) dan AuditEvent. Hanya akun ADMIN yang menjadi target; OWNER dan self-target selalu ditolak. Authenticated request membaca ulang status User dan permission efektif dari database; runtime V1 tidak memakai permission cache lintas-request yang memerlukan invalidasi.
- Reactivate hanya menerima SUSPENDED; sesi lama tidak pernah dipulihkan. DISABLED terminal.
- `identity.session.revoke` hanya untuk target ADMIN lain dan tidak menggantikan logout self-session. Target OWNER dan self-suspend/self-disable ditolak oleh backend.
- MFA enrollment, challenge login, step-up, dan recovery-code rotation adalah current-user self-service yang diotorisasi melalui kepemilikan sesi aktif; tidak memerlukan staff RBAC grant. Recovery rotation tetap memerlukan sesi penuh, sesi yang sama step-up TOTP terbaru, rate limit, dan AuditEvent.
- Password reset/change adalah current-user self-service, bukan permission Admin untuk menetapkan password target lain. Reset request publik tetap generik; confirmation token sekali pakai dan revoke-all session atomik.
- First bootstrap Owner hanya dijalankan oleh authorized ZiroCraft deployment identity melalui non-HTTP command; Admin NUN tidak memiliki permission bootstrap. Setelah activation, Owner hanya boleh mengakses self-service MFA enrollment/verification dan logout/session endpoints sampai TOTP verified; semua privileged permission ditolak. Last privileged operator recovery bukan API Admin dan memerlukan approved two-person akses darurat runbook.
- Grant/revoke memerlukan step-up TOTP terbaru dari sesi yang sama (maksimum 300 detik), reason, Idempotency-Key, scope check, dan AuditEvent dalam transaksi yang sama.
- Revoke menghapus current assignment dan harus membuat permission efektif tidak berlaku pada permintaan berikutnya; cache harus di-invalidate atau divalidasi dengan permission version.
- `user_roles` adalah current-state relation; AuditEvent menjadi histori append-only. Jangan menghapus atau mengubah AuditEvent ketika grant dicabut.

### 4. Rekomendasi pemisahan kontrol (bukan penetapan role final NUN)

Tabel ini mendefinisikan pemisahan fungsi yang harus dapat ditegakkan. Ini bukan pernyataan bahwa NUN telah menyetujui nama role atau siapa yang akan memegangnya.

| Capability                    | Separation rule                                                                                                                                                                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CMS authoring                 | Boleh create/update draft; publish dapat dipisahkan sebagai permission tersendiri                                                                                                                                                                                                                                               |
| Catalog/pricing               | Pengelola katalog tidak otomatis mendapat `payment.exception.resolve` atau Finance; tidak ada customer-proof verification pada NUN V1 Midtrans                                                                                                                                                                                  |
| Booking operations            | Booking read/review tidak otomatis memberi PII full identity                                                                                                                                                                                                                                                                    |
| Pengakuan pembayaran Midtrans | Hanya webhook/Get Status Midtrans yang tervalidasi; Admin menelusuri exception tetapi tidak menandai lunas atau menerapkan receipt manual. Screenshot/struk WhatsApp hanya konteks penelusuran. `PaymentVerification` hanya generic manual-payment extension                                                                    |
| Refund approval vs payout     | ZiroCraft menetapkan separation melalui permission/RBAC sesuai threat-risk dan kebutuhan audit; bukan keputusan bisnis yang perlu diminta kepada NUN. Identitas aktor berbeda hanya diwajibkan bila kebijakan instalasi menerapkannya                                                                                           |
| Finance                       | Tidak memiliki izin tulis ke sumber kebenaran Booking/Payment                                                                                                                                                                                                                                                                   |
| Finance reporting             | `finance.read`, `finance.report.read`, `finance.report.export`, dan `finance.report.download` adalah capability terpisah; tidak saling memberi akses implisit. Export job status tetap requester/resource-scoped; download memerlukan permission tersendiri dan step-up terbaru.                                                |
| Finance recordkeeping         | Expense create/void, FinanceAdjustment create/reversal, reconciliation create/reversal adalah permission terpisah; tidak memberi hak mengubah Booking/Payment/Refund source facts. Void/adjustment/reconciliation wajib reason, step-up sesuai matrix, idempotency, dan AuditEvent.                                             |
| Finance vs Payment operations | Finance permissions tidak memberi `payment.submission.verify` (generic manual-payment extension), `payment.exception.resolve`, `payment.refund.approve`, atau `payment.refund.payout`; Payment permissions juga tidak memberi Finance report/export/download. `payment.submission.verify` tidak diberikan pada NUN V1 Midtrans. |
| Audit                         | Read-only terhadap AuditEvent; tidak dapat mengubah atau menghapus                                                                                                                                                                                                                                                              |
| Identity administration       | Role grant terbatas pada delegation boundary; tidak dapat menaikkan privilege sendiri                                                                                                                                                                                                                                           |
| Restricted evidence           | Capability generik opsional dan nonaktif pada NUN V1; jika diaktifkan instalasi lain, search metadata hanya melalui Booking/participant/Departure scope; file access terpisah, subject-scoped, step-up + reason + audit; tidak ada folder global/bulk export                                                                    |
| System worker                 | Service identity terpisah dari user Admin; scope hanya job yang dibutuhkan                                                                                                                                                                                                                                                      |

### 5. Matriks kebijakan step-up

Step-up masa berlaku verifikasi window dan faktor yang diterima harus ditetapkan dalam security configuration. Matriks berikut adalah minimum operasi yang harus dievaluasi untuk step-up; tidak boleh ditafsirkan sebagai implementasi yang sudah tersedia.

| Operation                                                                                 | Minimum control                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change pemberian role/permission                                                          | Fresh MFA step-up                                                                                                                                                                                                                                                             |
| Invite/resend/revoke invitation, suspend/reactivate/disable staff, or revoke all sessions | Fresh MFA step-up + reason + Idempotency-Key + atomic AuditEvent                                                                                                                                                                                                              |
| Recovery-code rotation (current user)                                                     | Current-user sesi penuh + sesi yang sama step-up TOTP terbaru + rate limit; no staff RBAC permission                                                                                                                                                                          |
| MFA credential revoke/replace (Admin-assisted)                                            | Blocked until ZiroCraft defines independent identity verification, dual-control decision, notification, pencabutan sesi, and forced re-enrollment kebijakan; no V1 endpoint                                                                                                   |
| Publish high-impact content/catalog revision                                              | Step-up sesuai kebijakan; audit                                                                                                                                                                                                                                               |
| Verify/reject payment                                                                     | Fresh MFA step-up                                                                                                                                                                                                                                                             |
| Approve/reject refund                                                                     | Fresh MFA step-up                                                                                                                                                                                                                                                             |
| Record refund payout success                                                              | Fresh MFA step-up                                                                                                                                                                                                                                                             |
| Resolve PaymentException / mark return attempt UNKNOWN / record return-funds proof        | Fresh MFA step-up + reason + Idempotency-Key; UNKNOWN menahan retry; proof upload intent CLEAN/RESTRICTED terikat ke PaymentExceptionReturnPayoutAttempt milik exception yang sama; finalisasi attempt + intent claim + resolution + AuditEvent atomik                        |
| Read PaymentException return-funds proof                                                  | `payment.exception.proof.read` + step-up terbaru + reason + audit                                                                                                                                                                                                             |
| Void Expense (`finance.expense.void`)                                                     | Fresh MFA step-up + non-empty reason + idempotency + atomic AuditEvent                                                                                                                                                                                                        |
| Create/reverse FinanceAdjustment (`finance.adjustment.create`)                            | Fresh MFA step-up + non-empty reason + source-context scope + idempotency + AuditEvent                                                                                                                                                                                        |
| Create reconciliation (`finance.reconciliation.create`)                                   | Fresh MFA step-up + non-empty reason/evidence reference + source/settlement-account scope + idempotency + AuditEvent                                                                                                                                                          |
| Create Finance report export (`finance.report.export`)                                    | Fresh TOTP step-up 300 detik + reason 8–500 karakter + actor-bound Idempotency-Key; persist actor/filter/format and audit siklus hidup. Read job status tetap requester-scoped dan tidak memerlukan step-up/reason                                                            |
| Download Finance report (`finance.report.download`)                                       | Separate permission + fresh TOTP step-up 300 detik + reason 8–500 karakter; requester/cakupan sumber daya; SUCCEEDED and unexpired job; authenticated private stream tanpa URL artefak; audit download                                                                        |
| Create/download system backup (`system.backup.create` / `system.backup.download`)         | OWNER-only; fresh MFA step-up + reason + Idempotency-Key; encrypted DB+media recovery set; private/no-store download; AuditEvent                                                                                                                                              |
| Upload/confirm system restore (`system.backup.restore`)                                   | OWNER-only, non-delegable; fresh MFA step-up + reason + exact backup ID confirmation; exclusive maintenance fence, verified safety backup, isolated staging, controlled swap/rollback, durable quarantine journal, post-restore Owner sign-off; no direct active DB overwrite |
| Read full participant identity                                                            | Fresh step-up + purpose/reason + audit                                                                                                                                                                                                                                        |
| Search reketated evidence metadata                                                        | Explicit search permission + Booking/participant/Departure scope + audit metadata                                                                                                                                                                                             |
| Read reketated evidence metadata                                                          | Explicit metadata permission + subject scope + audit                                                                                                                                                                                                                          |
| Open/download reketated evidence file                                                     | Fresh step-up + explicit file-read permission + reason/purpose + subject scope + short-lived access + audit                                                                                                                                                                   |

### 6. Algoritme keputusan otorisasi

Untuk setiap request Admin:

1. Resolve session dari cookie dan validasi hash, expiry, revocation serta User ACTIVE.
2. Resolve permission efektif codes dari normalized RBAC.
3. Require semua permission eksplisit yang dideklarasikan endpoint/use case.
4. Resolve resource dan verifikasi scope/relationship di application layer sebelum mengembalikan data.
5. Periksa field-level visibility dan data classification.
6. Periksa masa berlaku verifikasi step-up bila operasi membutuhkannya.
7. Jalankan transaksi/use case.
8. Tulis AuditEvent sesuai kebijakan; fail closed bila audit diwajibkan dan gagal.
9. Kembalikan response yang telah disanitasi.

Urutan ini adalah kontrak perilaku; implementasi boleh mengoptimalkan query selama tidak mengurangi enforcement.

### 7. Matriks pengujian penolakan otorisasi

Semua modul wajib memiliki test deny cases berikut sesuai relevansi:

- Anonymous request ke endpoint Admin → 401.
- Expired/revoked session atau User non-ACTIVE → 401/403 sesuai kontrak.
- Authenticated user tanpa permission → 403.
- Permission benar tetapi resource di luar scope → deny tanpa membocorkan keberadaan resource.
- CMS-only actor mencoba Finance → deny.
- Aktor Finance mencoba memverifikasi Payment atau memperbarui Booking → ditolak.
- `finance.read`-only actor mencoba membaca report atau membuat/mengunduh export tanpa permission terpisah → deny.
- `finance.report.export` actor mencoba download tanpa `finance.report.download`, step-up terbaru, requester/cakupan sumber daya, atau sebelum SUCCEEDED/sebelum expiry → deny.
- Aktor Finance mencoba menyelesaikan PaymentException, menyetujui/mencairkan refund, atau mengubah sumber Booking/Payment → ditolak kecuali capability domain tersebut diberikan secara eksplisit.
- Generic manual-payment verifier (bila capability diaktifkan pada instalasi lain) mencoba approve/payout refund tanpa permission terpisah → deny.
- Manifest reader mencoba full identity/evidence → masked/deny.
- User mencoba mengubah permission dirinya melewati delegation boundary → deny.
- Actor mencoba grant role yang tidak dapat didelegasikan atau yang permission set-nya melampaui batas delegasi → deny.
- Admin mencoba mengubah katalog role/permission atau role_permissions melalui runtime API → ditolak.
- Role revoke harus menghilangkan permission efektif pada permintaan berikutnya karena assignment dibaca ulang dari database; runtime V1 tidak memakai permission cache lintas-request.
- Klien publik mencoba membaca draf, pratinjau, PII, bukti, atau audit → ditolak/tidak ditemukan.
- Worker identity mencoba endpoint Admin manusia atau operasi di luar job scope → deny.
- Missing/stale step-up pada aksi sensitif → deny.
- Audit failure pada aksi menolak secara aman jika pemeriksaan gagal → transaksi dibatalkan.
- Idempotency key milik actor/resource lain tidak boleh mengembalikan data lintas scope.

### 8. Konfigurasi akses saat orientasi awal

#### 8.1 Tanggung jawab rekayasa ZiroCraft

- ZiroCraft menetapkan katalog role bawaan, role-to-permission mapping, permission code, scope, guard, dan aturan delegation. NUN tidak diminta merancang atau menamai struktur RBAC teknis.
- ZiroCraft menetapkan apakah refund approval dan payout harus dipisahkan sebagai dual control, berdasarkan threat/risk dan kebutuhan audit. Ini bukan pertanyaan desain untuk NUN.
- ZiroCraft menetapkan operasi yang memerlukan step-up berdasarkan klasifikasi risiko, termasuk export Finance dan pembacaan Restricted Evidence bila capability tersebut diaktifkan pada instalasi terkait.
- ZiroCraft menetapkan bawaan grant paling rendah (bawaan-deny) dan memastikan permission lintas domain tidak diwariskan implisit.

#### 8.2 Konfigurasi akses NUN saat onboarding

- NUN menetapkan orang/staf nyata yang membutuhkan akses berdasarkan pekerjaan dan tanggung jawabnya.
- Jika suatu instalasi kelak mengaktifkan Restricted Evidence berdasarkan kebutuhan sah, NUN/owner instalasi menentukan staf yang secara operasional memerlukan akses tersebut. Capability ini tidak digunakan pada NUN V1; NUN tidak perlu menetapkan grant Restricted Evidence saat onboarding V1.
- Penetapan staf dan grant aktual dilakukan saat provisioning/onboarding, bukan menjadi pertanyaan untuk merancang sistem pada pertemuan discovery.

## Batas otorisasi MFA mandiri

- Pendaftaran MFA, verifikasi, step-up, dan rotasi kode pemulihan merupakan operasi mandiri yang terikat pada `request.auth.userId` terautentikasi; route tidak menerima target user ID dan tidak dapat mengelola akun staf lain.
- MFA mandiri tidak bergantung pada grant permission RBAC staf. `SessionAuthGuard` memastikan kepemilikan sesi penuh yang aktif; `StepUpGuard` juga melindungi rotasi recovery dengan bukti TOTP terbaru (300 detik). Login menggunakan kode pemulihan tidak diterima sebagai bukti step-up.
- Reset/pencabutan MFA milik user lain merupakan workflow privileged terpisah dan tidak diimplementasikan oleh endpoint mandiri ini.

### Batas resource CMS

- Permission cms.page._ hanya berlaku untuk resource Page/PageRevision statis; detail Product dimiliki Catalog dan memerlukan catalog.product._.
- cms.gallery.manage hanya mengubah record sumber; permission ini tidak menerbitkan endpoint galeri tersendiri.
- cms.media.upload hanya memberi hak upload ke quarantine, bukan unduhan bebas atau akses ke evidence privat payment/refund/expense.
- Pengiriman media publik dikendalikan kebijakan (CMS_CONTENT untuk revision Page/SiteConfiguration/TeamMemberProfile atau CATALOG_CONTENT untuk revision TravelProduct + CLEAN + PUBLIC + asosiasi revision yang sedang dipublikasikan), bukan diberikan oleh cms.media.read.

### Isolasi purpose media

> Detailed purpose map, MediaAssetUploadIntent target binding, and DB guard design: [isolasi tujuan media Design V1](#keamanan-media-dan-isolasi-tujuan).

CMS media list/read/attach hanya boleh mengakses CMS_CONTENT. Catalog media list/read/attach hanya boleh mengakses CATALOG_CONTENT melalui permission Catalog terpisah. NUN V1 tidak membuat PAYMENT_PROOF untuk transaksi Midtrans; PAYMENT_PROOF hanya generic manual-payment extension. Refund/PaymentException payout menggunakan REFUND_PROOF, dan Finance expense menggunakan EXPENSE_ATTACHMENT melalui alur di sisi server. Satu asset tidak boleh digunakan lintas purpose; bila binary dibutuhkan oleh dua domain, buat salinan asset/object terpisah. RestrictedEvidenceRecord tetap menggunakan penyimpanan evidence terenkripsi yang terpisah dan permission `evidence.*`; subsistem ini bukan purpose MediaAsset. Purpose tidak dapat dipilih klien atau diubah setelah create. OPERATIONAL_PRIVATE tidak masuk daftar izin V1 karena belum ada association Operations/Crew. isolasi tujuan media menetapkan purpose-association guard, siklus hidup latches, MediaAssetVariant, serta batas Media Runtime/Media Cleanup. Sebelum produksi activation, jalankan populated-database/storage preflight dan verifikasi filesystem, ClamAV, reverse proxy/no-store, cleanup retry, dan E2E upload-to-public-delivery. Generic Booking/Participant retention dan Finance evidence archive bukan scope V1.

### Pembalikan rekonsiliasi Finance — kasus penolakan otorisasi

- `finance.reconciliation.create` tidak mengizinkan reversal; hanya `finance.reconciliation.reverse` dengan step-up MFA terbaru, source/account scope, reason, evidence reference, idempotency, dan AuditEvent.
- Tolak partial/duplicate reversal, cross-source/account scope, original match yang sudah direverse, tidak ada/kedaluwarsa step-up, serta upaya memakai ulang statement-line identity original.

### Akses berkas bukti Finance melalui arsip

Permission spesifik sumber yang sudah ada tetap menjadi acuan; tidak ditambahkan permission baca arsip generik. `payment.exception.proof.read`, `payment.refund.payout.proof.read`, `payment.refund.payout.exception.proof.read`, dan `finance.expense.attachment.read` hanya mengizinkan akses pada cakupan sumber bertipe masing-masing. Setiap pembacaan binary mewajibkan MFA step-up terbaru, alasan/purpose, dan `AuditEvent`, termasuk pembacaan lampiran Expense. Service mencari `MediaAsset` sumber secara internal dan hanya boleh menyajikan objek live yang versinya telah dipatok atau `FinanceEvidenceArchive` berstatus `VERIFIED`. Jika objek asli sudah menjadi tombstone tanpa arsip valid, integritas tidak cocok, atau cakupan sumber tidak sesuai, akses harus ditolak secara menolak secara aman jika pemeriksaan gagal. Permission baca/metadata/laporan/ekspor Finance tidak pernah memberikan akses binary, akses locator arsip, atau visibilitas storage key. Tidak ada endpoint/permission khusus arsip atau URL publik yang diekspos.

### Batas otorisasi siklus hidup MediaAsset

Tidak ada permission baru untuk operasi cleanup, arsip, atau penyimpanan; operasi tersebut hanya dijalankan oleh identitas workload internal. Permission domain yang sudah ada tetap menjadi satu-satunya cara untuk mengunggah, mengaitkan, mempromosikan, atau membaca bukti. Perintah aplikasi wajib menegakkan gerbang seluruh asosiasi asset dengan mengunci MediaAsset (`FOR UPDATE`): tolak asosiasi, claim, publikasi, MakeMediaPublic, atau delivery publik jika `storage_delete_reserved_at`, `storage_delete_started_at`, atau `storage_deleted_at` tidak NULL. Pemanggil tidak boleh mengirim atau mengubah field tersebut, versi object, generasi arsip, storage key, maupun status Outbox. MakeMediaPublic hanya boleh menghapus `public_delivery_blocked_at` setelah pemeriksaan owner, status CLEAN, dan step-up yang berlaku; operasi ini tidak pernah menghapus deletion latch.

Resolusi pembacaan bukti Finance tetap spesifik terhadap sumber dan bersifat read-only. Sebelum `delete-start`, hanya objek live dengan versi yang tepat dan telah dipatok yang boleh disajikan. Pada/setelah `delete-start`, hanya generasi arsip `VERIFIED` yang cocok dengan ID MediaAsset dan versi sumber yang dipatok yang boleh disajikan; jika tidak tersedia, akses harus ditolak secara menolak secara aman jika pemeriksaan gagal. Setelah `storage_deleted_at` terisi, sistem tidak boleh kembali menyajikan objek asli. Akses mewajibkan permission sumber yang sudah ada, cakupan sumber yang tepat, MFA terbaru, alasan/purpose, dan `AuditEvent`. Grant metadata/laporan/ekspor Finance tidak mengizinkan akses binary atau arsip.

## Keamanan Media dan Isolasi Tujuan

> Keputusan desain isolasi tujuan media untuk V1: purpose, association guard, typed financial claim, dan publication/delivery guard adalah kontrak schema/security. Bagian yang berjudul baseline awal merupakan kondisi historis sebelum isolasi tujuan media. NUN V1 menggunakan Midtrans: `PAYMENT_PROOF`, `PaymentSubmission`, dan upload bukti pembayaran pelanggan **tidak aktif**. Referensi alur tersebut di bawah adalah ekstensi generik untuk instalasi yang secara eksplisit memilih pembayaran manual; bukan alur website NUN. Perilaku runtime dan provisioning dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md).

### 1. Tujuan dan keputusan desain

isolasi tujuan media memastikan setiap MediaAsset memiliki satu pemilik domain/purpose yang ditentukan server dan tidak dapat dipakai lintas domain secara tidak sah. Keamanan tidak hanya bergantung pada filter CMS API atau frontend; PostgreSQL harus menolak asosiasi lintas purpose.

**Keputusan desain utama:** pisahkan CMS dan Catalog menjadi purpose yang berbeda. Menggabungkan keduanya ke satu `PUBLIC_CONTENT` terlalu luas karena CMS Media Library dapat melihat aset Catalog hanya karena keduanya sama-sama konten publik. Public/private visibility adalah sumbu terpisah dari ownership.

Purpose V1 yang direkomendasikan:

| Purpose              | Association owner | Klasifikasi                                          |
| -------------------- | ----------------- | ---------------------------------------------------- |
| `CMS_CONTENT`        | CMS               | Konten halaman, site configuration, dan gallery      |
| `CATALOG_CONTENT`    | Catalog           | Gambar produk dan revision product                   |
| `PAYMENT_PROOF`      | Payment           | Bukti pembayaran manual; ekstensi generik non-NUN V1 |
| `REFUND_PROOF`       | Refund/Payment    | Bukti payout refund                                  |
| `EXPENSE_ATTACHMENT` | Finance           | Lampiran expense                                     |

`OPERATIONAL_PRIVATE` tidak dimasukkan ke daftar izin V1 karena audit schema saat ini tidak menemukan association table MediaAsset milik Operations/Crew. Tambahkan purpose tersebut hanya ketika domain association nyata dirancang. `RestrictedEvidenceRecord` untuk evidence identitas/peserta yang diizinkan kebijakan instalasi bukan MediaAsset dan tidak masuk purpose taxonomy ini; NUN V1 tidak membuat RestrictedEvidenceRecord KTP.

### 2. Baseline fisik terverifikasi

Audit dilakukan pada `packages/database/prisma/schema.prisma`, `20261205080000_initial_schema/migration.sql`, `20261205090000_integrity_constraints/migration.sql`, [Aturan publikasi CMS, versioning, dan media](../runtime/RuntimeOperations.md), [CMS Runtime Specification](../runtime/RuntimeOperations.md), dan [Matriks otorisasi](#kontrol-akses-dan-matriks-otorisasi).

#### 2.1 MediaAsset pada baseline sebelum isolasi tujuan media

Prisma `MediaAsset` berisi:

- `id`, `storage_key`, `original_filename`, `mime_type`, `size_bytes`, `checksum`
- `visibility`, `scan_status`, `uploaded_by_user_id`, `created_at`

Pada baseline sebelum isolasi tujuan media belum ada `purpose`; `owner_domain` juga bukan field fisik V1. Kontrak isolasi tujuan media menetapkan `purpose` NOT NULL dan `storage_key` unik. Model `MediaAsset` juga memiliki `updated_at`, `storage_object_version varchar(500)`, `scanned_at`, metadata scanner, `public_delivery_blocked_at`, `storage_delete_reserved_at`, `storage_delete_started_at`, dan `storage_deleted_at`. Tabel `MediaAssetVariant` menyimpan varian aman yang diturunkan dari object version terpin. SQL migration 0002 pada baseline awal sudah memiliki CHECK:

- `size_bytes >= 0`
- `visibility IN ('PUBLIC','PRIVATE','RESTRICTED')`
- `scan_status IN ('PENDING_SCAN','CLEAN','REJECTED','QUARANTINED')`

Migration 0002 pada baseline awal mempunyai publish-time trigger untuk Page, TravelProduct, dan SiteConfiguration yang memeriksa CLEAN + PUBLIC. Migration isolasi tujuan media memperluas gate tersebut untuk purpose, `public_delivery_blocked_at IS NULL`, dan association/published pointer yang benar. Guard immutable-purpose dan cross-purpose association menjadi bagian dari kontrak isolasi tujuan media.

#### 2.2 Seluruh asosiasi yang diverifikasi

| Association table / column                           | Domain owner         | Purpose target       | Existing nullability / behavior                                                                                                                                                                 |
| ---------------------------------------------------- | -------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gallery_items.media_asset_id`                       | CMS                  | `CMS_CONTENT`        | NOT NULL; source/editing gallery record                                                                                                                                                         |
| `page_revision_media.media_asset_id`                 | CMS                  | `CMS_CONTENT`        | NOT NULL; revision snapshot; draft-only association guard sudah ada                                                                                                                             |
| `site_configuration_revision_media.media_asset_id`   | CMS                  | `CMS_CONTENT`        | NOT NULL; revision snapshot; draft-only association guard sudah ada                                                                                                                             |
| `team_member_profile_revision_media.media_asset_id`  | CMS / Team Directory | `CMS_CONTENT`        | Schema/association serta owner/revision/publish guards wajib menegakkan invariant TeamMemberProfile. Publish mensyaratkan owner ACTIVE + published pointer menunjuk revision ini + CLEAN/PUBLIC |
| `product_media.media_asset_id`                       | Catalog              | `CATALOG_CONTENT`    | NOT NULL; source/editing relation                                                                                                                                                               |
| `travel_product_revision_media.media_asset_id`       | Catalog              | `CATALOG_CONTENT`    | NOT NULL; revision snapshot; draft-only association guard sudah ada                                                                                                                             |
| `payment_submissions.proof_media_asset_id`           | Payment              | `PAYMENT_PROOF`      | Nullable until proof submitted                                                                                                                                                                  |
| `refund_payouts.proof_media_asset_id`                | Refund/Payment       | `REFUND_PROOF`       | NOT NULL; SQL CHECK also requires proof                                                                                                                                                         |
| `payment_exception_resolutions.proof_media_asset_id` | Payment              | `REFUND_PROOF`       | Nullable; wajib hanya untuk RETURN_FUNDS dan harus terikat ke PaymentException yang sama                                                                                                        |
| `expenses.attachment_media_asset_id`                 | Finance              | `EXPENSE_ATTACHMENT` | Nullable                                                                                                                                                                                        |

Semua relasi saat ini hanya memakai FK ke `media_assets.id`. FK membuktikan asset ada, tetapi tidak membuktikan asset berasal dari domain yang benar. Karena itu satu asset saat ini secara struktur dapat direferensikan bersamaan oleh CMS, Payment, Refund, dan Finance.

Tidak ditemukan relasi MediaAsset untuk KTP, Restricted Evidence, atau Crew/Operations documents. Jangan menambahkan purpose fiktif untuk domain yang belum mempunyai association.

### 3. Kepemilikan, purpose, visibility, dan status pemindaian

Empat konsep harus tetap terpisah:

- **Purpose**: domain owner yang boleh mengelola/menautkan asset.
- **Visibility**: apakah binary boleh public, internal/private, atau reketated.
- **Scan status**: hasil quarantine/scanning.
- **Publication association**: apakah asset benar-benar dipakai oleh revision yang sedang dipublikasikan.

Contoh:

- `CMS_CONTENT + PRIVATE + CLEAN`: CMS boleh mengelola sesuai permission; tidak public sampai explicit MakeMediaPublic.
- `CMS_CONTENT + PUBLIC + PENDING_SCAN`: belum boleh public.
- `CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + public_delivery_blocked_at NOT NULL`: tetap tidak public sampai owner media manager mengotorisasi ulang melalui MakeMediaPublic.
- `CATALOG_CONTENT + PUBLIC + CLEAN`: belum public hanya karena status asset; harus terkait ke published TravelProductRevision yang aktif.
- `PAYMENT_PROOF + RESTRICTED + CLEAN`: hanya Payment proof access path yang berwenang.
- `EXPENSE_ATTACHMENT + RESTRICTED + CLEAN`: hanya Finance attachment access path yang berwenang.

Tidak ada purpose yang otomatis berarti public.

### 4. Model data dan invariant basis data

#### 4.1 Perluasan MediaAsset

Struktur purpose/association guard isolasi tujuan media:

- `purpose varchar(32)` pada `MediaAsset`.
- CHECK daftar izin V1: `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, `EXPENSE_ATTACHMENT`.
- Kolom final harus NOT NULL setelah backfill selesai. Jangan memakai bawaan `CMS_CONTENT`, `CATALOG_CONTENT`, atau purpose lain.
- Purpose ditentukan oleh alur upload domain yang dijalankan server; klien tidak mengirim atau mengubah purpose.
- Purpose bersifat immutable setelah dibuat. Backfill dilakukan sebelum immutable trigger dipasang. Perubahan purpose saat runtime ditolak, termasuk melalui SQL langsung dari role database aplikasi.
- `storage_key` immutable setelah asset dibuat; database menolak perubahan agar objek yang telah dipindai tidak dapat diganti di bawah metadata yang sama.

#### 4.2 Pemetaan asosiasi ke purpose

Database harus menegakkan pemetaan di §2.2 untuk semua INSERT dan UPDATE FK media. Association tidak boleh berpindah ke asset dengan purpose lain. `team_member_profile_revision_media` belum ada pada baseline sebelum Team Directory; guard TeamMemberProfileRevisionMedia menegakkan purpose CMS_CONTENT pada INSERT/UPDATE serta owner/revision guard yang memastikan revision milik aggregate yang sama. Publication gate memastikan aggregate ACTIVE dan `published_revision_id` menunjuk revision pemilik media. Jangan membuat migration duplikat.

**Kontrak penegakan:** fungsi trigger PL/pgSQL generik menerima expected purpose melalui `TG_ARGV` dan dipasang pada tabel asosiasi CMS/Catalog; Team Directory memiliki purpose-association trigger khusus untuk `team_member_profile_revision_media`. Jalur finansial memakai claimed-source/typed-target validation terpisah. Trigger:

1. berjalan sebelum INSERT atau UPDATE kolom `media_asset_id`;
2. jika media ID NULL dan relasi memang nullable, lanjutkan;
3. membaca `media_assets.purpose` dari parent row;
4. menolak bila parent tidak ada atau purpose tidak sama dengan expected purpose;
5. tetap mempertahankan FK normal sebagai referential integrity.

Tambahkan trigger terpisah yang menolak UPDATE `media_assets.purpose` dan `storage_key` setelah create. Trigger DB bukan pengganti otorisasi service; keduanya wajib.

Alternatif composite FK dengan discriminator purpose pada setiap row asosiasi dapat digunakan bila hasil prototype menunjukkan pendekatan tersebut lebih sederhana. Namun, pendekatan ini menambah kolom discriminator berulang dan beban sinkronisasi Prisma/SQL. Rekomendasi baseline adalah trigger karena setiap tabel asosiasi memiliki satu konstanta purpose yang diharapkan dan FK yang sudah ada tetap dipertahankan. CHECK biasa tidak dapat membaca row MediaAsset lain sehingga tidak cukup untuk menegakkan purpose lintas tabel.

Asset bukti/lampiran keuangan tidak boleh digunakan ulang pada record sumber yang berbeda. Baseline menegakkan one-time binding melalui `MediaAssetUploadIntent.media_asset_id` yang UNIQUE, target bertipe yang immutable, dan financial-claim triggers yang memverifikasi sumber serta target yang sama sebelum intent menjadi CLAIMED. migrasi pengecualian pembayaran menambahkan claim binding untuk PaymentException RETURN_FUNDS; migrasi pengecualian payout refund menambahkan claim binding untuk RefundPayoutException. Karena itu, dokumen ini tidak mengklaim adanya unique index langsung pada setiap kolom `proof_media_asset_id`/`attachment_media_asset_id`; trigger + satu intent per asset adalah enforcement yang didefinisikan pada kontrak schema isolasi tujuan media. Jika kelak ada source path yang tidak memakai typed intent/claim guard, barulah diperlukan constraint/index source-specific terpisah. CMS_CONTENT dan CATALOG_CONTENT boleh digunakan oleh beberapa asosiasi dalam purpose masing-masing karena snapshot revision dapat menggunakan ulang asset visual yang sama.

#### 4.3 Penyimpanan intent unggah yang terikat pada domain

`MediaAssetUploadIntent` merupakan record workflow upload yang mengikat MediaAsset yang dibuat dengan purpose domain, resource sumber, expiry, dan one-time claim. Untuk evidence keuangan, purpose saja tidak cukup: asset PAYMENT_PROOF yang diunggah saat membuka Booking A tidak boleh dipasang ke Booking B. Model bertipe dasar dan penegakan target-binding merupakan bagian dari kontrak schema isolasi tujuan media. migrasi pengecualian pembayaran telah menambahkan `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS; migrasi pengecualian payout refund menambahkan `refund_payout_exception_id` untuk bukti RefundPayoutException. Keduanya memiliki typed FK/CHECK dan claim/source-binding ke target Payment-owned yang tepat. Penyelesaian upload/scanning untuk proof ini memakai shared Media Runtime sesuai [Operasional Runtime](../runtime/RuntimeOperations.md). Perluasan financial target ini terpisah dari lima purpose-association triggers dan keluarga enforcement isolasi tujuan media lainnya. Migration isolasi tujuan media baseline membuat 13 trigger yang diperiksa catalog assertion: lima purpose-association, tiga asset/upload-intent siklus hidup/immutability/visibility, tiga financial-claim, dan dua deferred integrity/claimed-source. Team Directory menambahkan purpose-association trigger keenam; trigger siklus hidup/pointer/publication khusus Team dihitung terpisah.

Field canonical MediaAssetUploadIntent (baseline isolasi tujuan media + typed extensions migrasi pengecualian pembayaran/migrasi pengecualian payout refund):

- `id uuid PK`, `media_asset_id uuid UNIQUE NOT NULL`, `purpose varchar(32) NOT NULL`
- `booking_id uuid NULL`, `refund_payout_attempt_id uuid NULL`, `payment_exception_return_payout_attempt_id uuid NULL` (migrasi pengecualian pembayaran), `refund_payout_exception_id uuid NULL` (migrasi pengecualian payout refund), `expense_id uuid NULL`
- `status varchar(24) NOT NULL`: `AUTHORIZED`, `UPLOADED`, `CLAIMED`, `EXPIRED`, `REVOKED`, `DELETING`, `DELETED`; state cleanup mengikuti siklus hidup MediaAsset pada [Operasional Runtime](../runtime/RuntimeOperations.md).
- `expires_at timestamptz NOT NULL` (upload otorisasi expiry), `uploaded_at timestamptz NULL`, `claimed_at timestamptz NULL`, `delete_reserved_at timestamptz NULL`, `deleted_at timestamptz NULL`, timestamps, optional creator identity; deletion fields menjadi bagian dari siklus hidup MediaAsset.
- `expires_at` hanya berlaku selama status `AUTHORIZED`. Jika object diverifikasi sebelum waktu kedaluwarsa, intent berubah menjadi `UPLOADED`; kedaluwarsa tidak membatalkan object yang sudah diverifikasi dan bukan batas waktu claim.

Invarian wajib:

- Composite FK `(media_asset_id, purpose)` → `MediaAsset(id, purpose)`; UNIQUE `(id, purpose)` pada MediaAsset merupakan bagian dari kontrak isolasi tujuan media.
- Kolom target terikat pada purpose: PAYMENT_PROOF wajib memiliki tepat satu `booking_id`; REFUND_PROOF wajib memiliki tepat satu dari `refund_payout_attempt_id` (RefundPayout), `payment_exception_return_payout_attempt_id` (PaymentExceptionReturnPayoutAttempt dengan resolution RETURN_FUNDS), atau `refund_payout_exception_id` (RefundPayoutException); EXPENSE_ATTACHMENT wajib memiliki tepat satu `expense_id`; CMS_CONTENT/CATALOG_CONTENT tidak memiliki kolom target keuangan. Typed FK/CHECK dan claim/source-binding untuk target PaymentException RETURN_FUNDS dimiliki migrasi pengecualian pembayaran dan RefundPayoutException dimiliki migrasi pengecualian payout refund; jangan membuat migration duplikat.
- CHECK memastikan kombinasi target eksklusif dan target wajib sesuai purpose. Jangan gunakan pointer polymorphic generik `resource_type/resource_id`.
- Upload intent keuangan hanya dapat di-claim satu kali. Status claim dan asosiasi sumber diubah dalam transaksi DB yang sama; non-reuse dibuktikan oleh `media_asset_id` UNIQUE, target intent immutable, dan trigger typed claim. Jangan mengasumsikan unique index langsung pada setiap kolom proof/attachment.
- `MediaAsset.scan_status = CLEAN` wajib sebelum claim; status upload intent saja tidak berarti scanner telah menyetujui asset.
- MediaAssetUploadIntent merupakan record workflow upload yang persisten, bukan row wajib untuk setiap MediaAsset. MediaAsset CMS/Catalog legacy/impor dapat tersedia tanpa intent; workflow upload baru membuat satu intent untuk setiap askumpulan baru.
- CHECK `(status = 'CLAIMED') = (claimed_at IS NOT NULL)`; CLAIMED hanya valid untuk PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT. REFUND_PROOF dapat di-claim oleh RefundPayout, PaymentExceptionResolution RETURN_FUNDS melalui PaymentExceptionReturnPayoutAttempt, atau RefundPayoutException. Upload intent CMS_CONTENT/CATALOG_CONTENT tetap UPLOADED dan tidak pernah di-claim satu kali. Status UPLOADED/CLAIMED mewajibkan `uploaded_at`; `expires_at` hanya mengakhiri otorisasi upload, bukan upload yang sudah diverifikasi. Asset UPLOADED yang belum terasosiasi menjadi kandidat cleanup hanya setelah owner merevoke intent dan RetentionAssignment `MEDIA_ASSET`/`DELETE` yang disetujui memiliki `retained_until` yang telah tercapai; jika kebijakan memakai `uploaded_at` sebagai start event, nilai due dihitung pada assignment, bukan oleh cleanup worker.
- `media_asset_id`, `purpose`, dan referensi target bertipe bersifat immutable setelah intent dibuat. Field siklus hidup `status`, `claimed_at`, `delete_reserved_at`, dan `deleted_at` hanya berubah melalui workflow pemiliknya. Transisi upload: AUTHORIZED → UPLOADED; AUTHORIZED → EXPIRED setelah `expires_at`; AUTHORIZED/UPLOADED → REVOKED bila dibatalkan/ditolak; UPLOADED → CLAIMED hanya untuk purpose keuangan. Pada cleanup runtime: EXPIRED/REVOKED → DELETING setelah reservation atomik; DELETING dapat di-retry dengan pinned object version dan latch tetap aktif; DELETING → DELETED hanya setelah secara tepat-version absence terkonfirmasi. CLAIMED dan DELETED terminal; DELETING tidak dapat di-claim. EXPIRED hanya berlaku sebelum upload terverifikasi; UPLOADED tidak menjadi expired hanya karena `expires_at` terlewati.
- Asset CMS/Catalog boleh tetap tidak di-claim dan dipasang ke beberapa record revision/sumber dengan purpose yang sama. Evidence keuangan memiliki relasi satu-ke-satu dengan record sumbernya.
- Asset EXPIRED/REVOKED atau UPLOADED yang telah direvoke hanya boleh menjadi kandidat cleanup setelah RetentionAssignment `MEDIA_ASSET`/`DELETE` yang disetujui mencapai `retained_until`, rekonsiliasi seluruh association, secara tepat object version, dan Legal Hold. Tidak ada grace period generik atau durasi bawaan. Dengan lock UploadIntent → MediaAsset (dan hold locks lebih dahulu), intent DELETING/delete_reserved_at, MediaAsset.storage_delete_reserved_at, dan Outbox cleanup intent dibuat atomik sebelum I/O; claim/association yang datang setelah reservation ditolak. Retry mempertahankan DELETING, kedua reservation latch, dan menargetkan versi yang sama. Reservation tidak dapat dibatalkan setelah commit; `storage_delete_started_at` menandai batas irreversible tepat sebelum destructive provider request pertama dan tidak pernah di-reset. Setelah provider mengonfirmasi versi itu sudah tidak ada (termasuk hasil idempoten already-absent yang diverifikasi), satu transaksi menandai intent DELETED dan MediaAsset.storage_deleted_at; row MediaAsset/intent dipertahankan sebagai tombstone. CLAIMED financial evidence tidak pernah masuk orphan cleanup ini; ia tetap tanpa tindakan sampai safe archive/detachment contract diselesaikan.

Model ini mengikat bukti pembayaran manual generik (bila diaktifkan instalasi lain) ke Booking, bukti Refund ke RefundPayoutAttempt, bukti RETURN_FUNDS ke PaymentExceptionReturnPayoutAttempt, bukti exceptional duplicate transfer ke RefundPayoutException, dan lampiran Finance ke Expense. NUN V1 memakai Midtrans dan tidak mengaktifkan PaymentSubmission/customer payment-proof upload. Alur Finance membuat Expense terlebih dahulu tanpa lampiran, kemudian melakukan upload dan attach; kegagalan upload tidak merusak atau menggandakan record Expense.

Target-binding guard pada asosiasi keuangan wajib memvalidasi purpose dan resource sumber:

- PaymentSubmission: upload intent harus PAYMENT_PROOF, UPLOADED, MediaAsset CLEAN + RESTRICTED, dan `MediaAssetUploadIntent.booking_id` harus sama dengan Booking yang ditelusuri melalui `PaymentSubmission.payment_obligation_id`. `expires_at` tidak diperiksa ulang setelah status menjadi UPLOADED. Claim intent dan pembuatan PaymentSubmission dilakukan dalam transaksi yang sama.
- RefundPayout: upload intent harus REFUND_PROOF dan menargetkan RefundPayoutAttempt dengan `refund_id` yang sama dengan `refund_id` payout; `payout_id` pada attempt yang berhasil harus menunjuk ke RefundPayout tersebut. Gunakan deferred constraint trigger atau validasi setara pada tingkat transaksi karena relasi payout dan attempt diselesaikan dalam satu transaksi.
- PaymentException RETURN_FUNDS: upload intent harus REFUND_PROOF dan `payment_exception_return_payout_attempt_id` harus menunjuk payout attempt yang sama; attempt harus dimiliki exception yang di-resolve. Asset harus UPLOADED/CLEAN/RESTRICTED; claim intent, finalisasi payout attempt, pembuatan PaymentExceptionResolution, dan AuditEvent harus atomik. `proof_media_asset_id` tidak digunakan untuk CLOSE_DUPLICATE/CLOSE_INVALID.
- Expense: upload intent harus EXPENSE_ATTACHMENT, menargetkan Expense.id yang sama, berstatus UPLOADED, dan MediaAsset CLEAN + RESTRICTED. `expires_at` tidak diperiksa ulang setelah status UPLOADED. Pemasangan lampiran dan perubahan status menjadi CLAIMED dilakukan secara atomik.
- Upload intent keuangan yang sudah di-claim tidak dapat digunakan ulang atau dipindahkan ke record sumber lain. UPDATE asosiasi yang mengganti proof/attachment harus menggunakan intent baru serta mempertahankan jejak audit dan retensi asset lama.

#### 4.4 Matriks penjagaan purpose

| Asosiasi                                           | Purpose yang diharapkan | Boleh NULL                          |
| -------------------------------------------------- | ----------------------- | ----------------------------------- |
| gallery_items                                      | CMS_CONTENT             | No                                  |
| page_revision_media                                | CMS_CONTENT             | No                                  |
| site_configuration_revision_media                  | CMS_CONTENT             | No                                  |
| team_member_profile_revision_media                 | CMS_CONTENT             | No                                  |
| product_media                                      | CATALOG_CONTENT         | No                                  |
| travel_product_revision_media                      | CATALOG_CONTENT         | No                                  |
| payment_submissions.proof_media_asset_id           | PAYMENT_PROOF           | Yes                                 |
| refund_payouts.proof_media_asset_id                | REFUND_PROOF            | No                                  |
| payment_exception_resolutions.proof_media_asset_id | REFUND_PROOF            | Yes; required only for RETURN_FUNDS |
| expenses.attachment_media_asset_id                 | EXPENSE_ATTACHMENT      | Yes                                 |

Trigger juga harus memvalidasi UPDATE yang mengganti `media_asset_id`, bukan hanya INSERT. Trigger tidak boleh mengubah visibility atau scan state.

### 5. Kontrak upload, baca, pemasangan, dan delivery domain

#### 5.1 Penetapan purpose oleh server

| Workflow domain                                  | Purpose yang ditetapkan server | Asosiasi yang diizinkan                                                                        |
| ------------------------------------------------ | ------------------------------ | ---------------------------------------------------------------------------------------------- |
| CMS Media upload                                 | CMS_CONTENT                    | GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia, TeamMemberProfileRevisionMedia |
| Catalog media upload                             | CATALOG_CONTENT                | ProductMedia, TravelProductRevisionMedia                                                       |
| Generic manual-payment proof upload (non-NUN V1) | PAYMENT_PROOF                  | PaymentSubmission                                                                              |
| Refund payout proof upload                       | REFUND_PROOF                   | RefundPayout                                                                                   |
| PaymentException RETURN_FUNDS proof upload       | REFUND_PROOF                   | PaymentExceptionReturnPayoutAttempt milik PaymentException yang sama                           |
| Finance expense attachment upload                | EXPENSE_ATTACHMENT             | Expense                                                                                        |

Tidak ada parameter `purpose` generik yang dikendalikan klien. Domain owner memanggil Media application port dengan actor/service context terautentikasi; Media service memvalidasi domain pemanggil dan membuat asset dengan purpose yang sesuai.

#### 5.2 Titik masuk upload yang dibatasi per domain

Setiap upload intent dibuat melalui API/use case yang dibatasi pada domain tertentu. Tidak ada endpoint generik yang memungkinkan klien memilih purpose.

| Domain                                                     | Domain upload intent boundary                                                           | Purpose assigned by server                                                                                                                                         |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CMS                                                        | `POST /admin/cms/media/upload-intents`                                                  | CMS_CONTENT                                                                                                                                                        |
| Catalog                                                    | `POST /admin/catalog/media/upload-intents`                                              | CATALOG_CONTENT                                                                                                                                                    |
| Payment (ekstensi manual generik; tidak aktif pada NUN V1) | Booking-bound payment proof upload intent                                               | PAYMENT_PROOF                                                                                                                                                      |
| Refund                                                     | Refund payout-attempt-bound proof upload intent                                         | REFUND_PROOF                                                                                                                                                       |
| PaymentException RETURN_FUNDS                              | `POST /admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents` | REFUND_PROOF bound to secara tepat PaymentExceptionReturnPayoutAttempt; claim atomically when the same attempt succeeds and its exception is resolved RETURN_FUNDS |
| Finance                                                    | Expense attachment upload intent                                                        | EXPENSE_ATTACHMENT                                                                                                                                                 |

Setiap alur membuat MediaAsset dalam quarantine, memverifikasi object/checksum/ukuran/MIME, dan menunggu status scanner terautentikasi sebelum domain pemilik dapat memasang/menggunakannya. Expiry upload intent/orphan cleanup ditangani subsistem media/storage; pemasangan asset ke domain merupakan operasi terpisah yang diotorisasi owner. Alur upload bukti pembayaran ini hanya berlaku pada instalasi yang memilih pembayaran manual. NUN V1 menggunakan Midtrans dan tidak menyediakan upload bukti pembayaran pelanggan, `PaymentSubmission`, atau `PAYMENT_PROOF`.

#### 5.3 Batas pembacaan dan otorisasi

- Operasi list/read/attach CMS Media Library hanya berlaku untuk `CMS_CONTENT`; asset `CATALOG_CONTENT`, payment/refund/expense tidak dapat ditemukan.
- Pengelolaan media Catalog hanya berlaku untuk `CATALOG_CONTENT` dan tidak menggunakan permission CMS.
- Pembacaan metadata PaymentSubmission dan binary merupakan dua operasi berbeda. `payment.submission.read` tidak otomatis memberi hak mengunduh file. Tambahkan permission granular `payment.submission.proof.read` untuk binary dengan scope Booking/Payment, alasan, audit, dan step-up sesuai kebijakan sensitivitas.
- Pembacaan metadata Refund dan bukti payout dipisahkan. Tambahkan `payment.refund.payout.proof.read` untuk binary dengan scope subjek, step-up terbaru, alasan, dan audit.
- Pembacaan metadata Expense tidak otomatis memberi akses file. Tambahkan `finance.expense.attachment.read`; upload mengikuti `finance.expense.create` ditambah otorisasi upload lampiran eksplisit atau permission `finance.expense.attachment.upload`.
- Pengunjung publik tidak dapat membaca MediaAsset secara langsung berdasarkan UUID/storage key. Delivery publik hanya melalui MediaDeliveryService yang memeriksa snapshot publikasi.
- `RestrictedEvidenceRecord` memakai permission `evidence.reketated.*`, bukan CMS/Media permissions.

Nama permission dan role-to-permission mapping ditentukan ZiroCraft sebagai desain engineering. NUN menetapkan staf nyata yang memperoleh akses berdasarkan tanggung jawabnya; tidak ada role Admin yang otomatis mendapat semua permission.

#### 5.4 Gerbang delivery publik

Public delivery hanya untuk:

- `purpose = CMS_CONTENT` atau `CATALOG_CONTENT`;
- `visibility = PUBLIC`;
- `scan_status = CLEAN`;
- `public_delivery_blocked_at IS NULL`;
- association berasal dari revision yang saat ini dipublikasikan; owner Page/SiteConfiguration/TravelProduct harus PUBLISHED, sedangkan TeamMemberProfile harus ACTIVE dan `published_revision_id` menunjuk revision pemilik media;
- usage role diizinkan oleh template;
- tidak ada kondisi unpublish/supersede/withdraw yang membatalkan delivery.

`GalleryItem` dan `ProductMedia` merupakan relasi sumber/editing, bukan sumber delivery publik secara langsung. Website publik membaca snapshot PageRevisionMedia, SiteConfigurationRevisionMedia, TravelProductRevisionMedia, atau TeamMemberProfileRevisionMedia sesuai owner. Status CLEAN + PUBLIC + latch NULL tanpa asosiasi revision yang dipublikasikan tidak menghasilkan public URL.

Asset Payment/refund/expense tidak pernah bersifat publik walaupun `visibility` salah dikonfigurasi menjadi PUBLIC; purpose guard pada delivery harus menolaknya. Sebagai pertahanan berlapis, purpose non-publik wajib menggunakan `visibility = RESTRICTED` saat dibuat dan delivery tetap harus menolak akses publik.

### 6. Rencana pengisian balik dan migration

#### 6.1 Inventarisasi pemeriksaan awal

Sebelum migration enforcement:

1. Hitung seluruh MediaAsset.
2. Hitung references dari sembilan association columns yang tersedia pada baseline saat preflight dijalankan. Setelah migration Team Directory menambahkan `team_member_profile_revision_media`, perluas inventory/cleanup ke seluruh sepuluh association columns.
3. Bentuk reference set per asset ID dan kelompokkan menurut purpose.
4. Audit asal upload dan metadata audit bila asset belum memiliki asosiasi.
5. Simpan manifest asset sumber, jumlah referensi, checksum, versi object storage, dan klasifikasi yang diusulkan.
6. Migration harus dihentikan bila object hilang, checksum tidak cocok, asal-usul ambigu, atau asset lintas purpose belum terselesaikan.

Preflight SQL read-only (jalankan terhadap database target yang tepat sebelum membuat manifest migration):

```sql
WITH media_refs AS (
  SELECT media_asset_id, 'CMS_CONTENT'::text AS purpose, 'gallery_items'::text AS source_table, id::text AS source_id
  FROM gallery_items
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'page_revision_media', id::text
  FROM page_revision_media
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'site_configuration_revision_media', id::text
  FROM site_configuration_revision_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'product_media', id::text
  FROM product_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'travel_product_revision_media', id::text
  FROM travel_product_revision_media
  UNION ALL
  SELECT proof_media_asset_id, 'PAYMENT_PROOF', 'payment_submissions', id::text
  FROM payment_submissions
  WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT proof_media_asset_id, 'REFUND_PROOF', 'refund_payouts', id::text
  FROM refund_payouts
  UNION ALL
  SELECT proof_media_asset_id, 'REFUND_PROOF', 'payment_exception_resolutions', id::text
  FROM payment_exception_resolutions
  WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT attachment_media_asset_id, 'EXPENSE_ATTACHMENT', 'expenses', id::text
  FROM expenses
  WHERE attachment_media_asset_id IS NOT NULL
),
asset_inventory AS (
  SELECT
    ma.id,
    ma.storage_key,
    ma.mime_type,
    ma.size_bytes,
    ma.checksum,
    ma.visibility,
    ma.scan_status,
    COUNT(mr.media_asset_id) AS reference_count,
    COUNT(DISTINCT mr.purpose) AS purpose_count,
    COUNT(DISTINCT mr.source_table || ':' || mr.source_id) AS distinct_source_count,
    ARRAY_AGG(DISTINCT mr.purpose) FILTER (WHERE mr.purpose IS NOT NULL) AS purposes
  FROM media_assets ma
  LEFT JOIN media_refs mr ON mr.media_asset_id = ma.id
  GROUP BY ma.id
)
SELECT *
FROM asset_inventory
ORDER BY purpose_count DESC, reference_count DESC, id;
```

Interpretation:

- `purpose_count > 1`: asset lintas purpose; pisahkan dan petakan ulang sebelum penegakan.
- `purpose_count = 1` dan purpose bersifat finansial dengan `distinct_source_count > 1`: penggunaan ulang asset finansial dalam purpose yang sama; pisahkan per record sumber.
- `reference_count = 0`: kandidat orphan; buktikan asal upload/legal hold atau karantina/pensiunkan. Jangan menetapkan CMS_CONTENT sebagai bawaan.
- Storage key/checksum kosong/null, ukuran tidak valid, atau scan state bukan CLEAN: quarantine/rekonsiliasi; jangan publikasikan atau pasang sebagai bukti tepercaya.
- Query hanya menginventarisasi asosiasi database. Verifikasi storage adapter secara terpisah wajib memastikan object tersedia, versi object immutable, ukuran byte, dan checksum; jangan menyimpulkan object tersedia hanya karena `storage_key` tidak null.
- Simpan hasil, row sumber, verifikasi object, rencana split/remap, reviewer, dan keputusan dalam migration manifest bertanda tangan/berversi. Jalankan ulang tepat sebelum migration dan batalkan jika manifest tidak lagi cocok dengan inventaris aktual.

#### 6.2 Aturan klasifikasi

| Referensi yang ada                                                                             | Klasifikasi                                                                                                                                       |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Satu atau lebih CMS associations saja                                                          | CMS_CONTENT                                                                                                                                       |
| Satu atau lebih Catalog associations saja                                                      | CATALOG_CONTENT                                                                                                                                   |
| PaymentSubmission proof saja                                                                   | PAYMENT_PROOF                                                                                                                                     |
| RefundPayout proof saja                                                                        | REFUND_PROOF                                                                                                                                      |
| PaymentExceptionResolution proof saja                                                          | REFUND_PROOF                                                                                                                                      |
| Expense attachment saja                                                                        | EXPENSE_ATTACHMENT                                                                                                                                |
| Beberapa CMS_CONTENT/CATALOG_CONTENT associations dalam satu purpose group                     | Satu asset boleh dipakai bersama dalam purpose group itu                                                                                          |
| Satu financial asset direferensikan oleh lebih dari satu source record dalam purpose yang sama | Split per source record; financial proof/attachment tidak boleh dipakai ulang walaupun purpose sama                                               |
| References lintas dua atau lebih purpose groups                                                | Split asset: salin binary ke object key baru, buat MediaAskumpulan baru dengan purpose kedua, lalu pindahkan association rows sesuai domain owner |
| Tidak ada association                                                                          | Gunakan provenance upload yang dapat dibuktikan; jika tidak ada, biarkan unclassified/blocked dan lakukan manual review atau retire               |
| Object missing/checksum invalid                                                                | Quarantine; jangan klasifikasikan atau publish                                                                                                    |

Untuk setiap asosiasi finansial legacy yang valid dan unik, buat MediaAssetUploadIntent berstatus CLAIMED dengan target bertipe yang sesuai (Booking, RefundPayoutAttempt, PaymentException hanya setelah migration target tersedia, atau Expense) dan `claimed_at` yang dapat ditelusuri. Jika satu asset dipakai oleh lebih dari satu record sumber finansial, pisahkan binary/MediaAsset terlebih dahulu dan buat satu intent CLAIMED per record sumber. Asset CMS/Catalog legacy tidak wajib memiliki upload intent.

Jangan menebak purpose dari `uploaded_by_user_id` saja. Uploader dapat memiliki lebih dari satu tanggung jawab; provenance harus berasal dari route/domain upload yang dapat dibuktikan atau association yang tidak ambigu.

#### 6.3 Pemisahan lintas purpose

Object storage bukan bagian dari transaksi SQL. Untuk asset yang dipakai lintas purpose:

1. Buat migration job/manifest yang durable dan memuat asset sumber, target purpose, storage key baru, checksum/versi yang diharapkan, serta status.
2. Copy object ke private migration/quarantine namespace dengan key baru.
3. Verifikasi target object size/checksum/version sama dengan source.
4. Dalam satu SQL transaction, buat MediaAsset target dengan purpose baru dan pindahkan hanya association rows milik domain tersebut.
5. Reconcile source/target object and association counts.
6. Hapus source copy hanya setelah tidak ada references dan retention/legal hold mengizinkan; jangan menghapus selama migration/rollback window.

Semua langkah harus idempotent dan resumable. SQL rollback tidak boleh menghapus source object. Jika copy gagal, association lama tetap menunjuk source dan migration job dapat diulang.

#### 6.4 Tahapan migration

- **Tahap A — Perluasan:** tambahkan purpose nullable tanpa bawaan; tambahkan migration job/manifest bila terdapat penyalinan lintas purpose. Penulisan dari aplikasi yang sudah ada harus mulai mengirim purpose sebelum penegakan ketat diaktifkan.
- **Tahap B — Klasifikasi/pemisahan:** lakukan inventarisasi dan backfill; selesaikan penggunaan ulang lintas purpose maupun penggunaan ulang asset finansial dalam purpose yang sama; buat MediaAssetUploadIntent CLAIMED untuk setiap proof/lampiran finansial legacy; karantina asset yang tidak dikenal/orphan.
- **Tahap C — Verifikasi:** pastikan setiap asset yang direferensikan memiliki tepat satu purpose yang konsisten dengan seluruh asosiasinya; pastikan tidak ada penggunaan ulang lintas purpose atau penggunaan ulang finansial dalam purpose yang sama; pastikan setiap asosiasi finansial memiliki satu upload intent CLAIMED yang terikat ke resource sumber yang tepat; pastikan object storage tersedia dan checksum/versinya cocok.
- **Tahap D — Penegakan:** tetapkan purpose sebagai NOT NULL; tambahkan CHECK daftar izin; pasang trigger immutable untuk purpose/storage_key; aktifkan lima purpose-association trigger baseline pada asosiasi CMS/Catalog; migration Team Directory menambahkan purpose-association trigger keenam untuk `team_member_profile_revision_media`; pertahankan guard financial claim, upload-intent siklus hidup, visibility, dan deferred integrity sebagai keluarga terpisah; perluas publication trigger sesuai pemilik revision.
- **Tahap E — Penutupan:** hapus jalur fallback/filter transisi; perbarui API list/read/attach/delivery dan monitoring; simpan manifest migration untuk audit sampai jendela rollback ditutup.

Jika masih ada asset yang belum terselesaikan, Stage D wajib gagal daripada menetapkan bawaan private/public generik. Asset yang tidak diketahui tetap diblokir dan harus diselesaikan secara eksplisit.

### 7. Kegagalan, rollback, dan keselamatan operasional

| Failure                                               | Required behavior                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Purpose missing on new upload                         | Reject asset creation                                                                 |
| Client submits purpose manually                       | Ignore/reject; server derives purpose from authorized domain route                    |
| Cross-purpose association insert/update               | DB trigger rejects and transaction rolls back                                         |
| Purpose update attempt                                | Immutable-purpose trigger rejects                                                     |
| CMS requests Catalog/Payment/Refund/Finance asset     | Deny/not-found; no metadata leakage                                                   |
| Payment/Refund/Finance route requests another purpose | Deny and audit                                                                        |
| Public URL requested for private purpose              | Deny regardless of visibility                                                         |
| Scanner pending/rejected/quarantined                  | No public delivery; sensitive read follows domain kebijakan                           |
| Backfill ambiguous/orphan asset                       | Keep unclassified/blocked; stop ketat migration if unresolved                         |
| Cross-purpose object copy fails                       | Keep original associations/source object; retry job                                   |
| SQL re-association fails after object copy            | Leave copied object quarantined/orphaned for reconciliation; do not delete source     |
| Cleanup races with association insert                 | FK/trigger/locking and post-commit orphan check prevent deletion of referenced object |
| Migration rollback                                    | Restore association mapping from manifest; preserve both objects until verified       |

Penghapusan asset bukan endpoint CMS. Orphan cleanup baseline memeriksa sembilan tabel asosiasi yang sudah ada; setelah migration Team Directory, inventory, orphan cleanup, dan race guard wajib memeriksa seluruh sepuluh tabel asosiasi, state upload, Legal Hold, dan retensi. Asosiasi revision historis dan transaksi tetap dilindungi RESTRICT; jangan menghapus binary hanya karena sudah dilepas dari draft saat ini.

### 8. Kriteria penerimaan dan pengujian basis data

### Basis data / migration

- Asset PAYMENT_PROOF tidak dapat dipasang ke lebih dari satu PaymentSubmission; REFUND_PROOF tidak dapat digunakan ulang pada row RefundPayout atau PaymentExceptionResolution berbeda; EXPENSE_ATTACHMENT tidak dapat digunakan ulang pada row Expense berbeda.
- Migration membuat satu MediaAssetUploadIntent CLAIMED yang terikat pada setiap record sumber finansial legacy; penggunaan ulang asset finansial dalam purpose yang sama dipisahkan per sumber; asset CMS/Catalog legacy boleh tidak memiliki upload intent.
- Kolom target dan purpose MediaAssetUploadIntent bersifat immutable; transisi status yang tidak valid ditolak; ketidakcocokan target Booking/RefundPayoutAttempt/PaymentException/Expense ditolak; intent yang sudah di-claim tidak dapat di-claim ulang.
- Sembilan asosiasi baseline menerima hanya purpose yang diharapkan; setelah migration Team Directory, pengujian mencakup asosiasi kesepuluh `team_member_profile_revision_media`.
- Seluruh sembilan jalur INSERT baseline dan jalur kesepuluh target Team Directory harus menolak asset dengan purpose yang salah.
- Seluruh sembilan jalur UPDATE baseline dan jalur kesepuluh target Team Directory menolak reassignment ke asset dengan purpose yang salah.
- Referensi media PaymentSubmission/Expense yang nullable boleh tetap NULL, tetapi tidak boleh menunjuk purpose yang salah jika diisi.
- RefundPayout tetap mewajibkan proof dengan purpose REFUND_PROOF; PaymentExceptionResolution RETURN_FUNDS juga mewajibkan REFUND_PROOF yang terikat pada exception yang sama.
- Purpose MediaAsset tidak dapat diubah setelah dibuat; `storage_key` tidak dapat diganti setelah dibuat.
- Purpose daftar izin rejects unknown values; no bawaan purpose exists.
- Composite/publication trigger wajib memeriksa purpose yang benar selain status CLEAN/PUBLIC.
- Preflight migration melaporkan seluruh asset yang direferensikan/tidak direferensikan, referensi ambigu/lintas purpose, object hilang, dan checksum yang tidak cocok.
- Pemisahan lintas purpose harus idempoten, mempertahankan checksum, dapat dilanjutkan, dan aman untuk rollback.

### API/keamanan

- Operasi list/read/attach CMS tidak dapat membuat daftar atau mengakses CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, maupun EXPENSE_ATTACHMENT.
- Operasi list/read/attach Catalog tidak dapat menemukan atau mengakses asset CMS/payment/refund/finance.
- Akses bukti Payment/Refund/Finance memerlukan permission domain, scope resource, dan audit; permission metadata tidak berarti memiliki hak membaca binary.
- Delivery publik mensyaratkan purpose publik yang sesuai, status CLEAN, visibility PUBLIC, revision publikasi terkini, dan role penggunaan yang valid.
- Direct storage key, UUID, stale URL, or guessed object path cannot bypass MediaDeliveryService.
- Purpose tidak diterima dari request klien dan tidak diubah oleh callback scanner.
- RestrictedEvidence generik tidak dapat dibuat sebagai MediaAsset dan tidak terlihat pada daftar MediaAsset mana pun. NUN V1 tidak membuat evidence identitas/KTP.

### 9. Kontrak teknis final — V1

Bagian ini menutup keputusan teknis yang sebelumnya masih berupa rekomendasi. API path dan permission yang sudah ditetapkan di API contract/Authorization Matrix tetap canonical; isolasi tujuan media tidak membuat permission atau route generik baru.

#### 9.1 Matriks akhir purpose dan visibility

| Purpose            | Visibility yang diizinkan | Pemilik upload | Perilaku claim                                                                | Delivery publik                                                                                                                                       |
| ------------------ | ------------------------- | -------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| CMS_CONTENT        | PUBLIC, PRIVATE           | CMS            | UPLOADED; dapat dipasang pada beberapa asosiasi CMS                           | Hanya revision Page/SiteConfiguration/TeamMemberProfile yang sedang dipublikasikan, CLEAN, `public_delivery_blocked_at IS NULL`, dan usage role valid |
| CATALOG_CONTENT    | PUBLIC, PRIVATE           | Catalog        | UPLOADED; dapat dipasang pada beberapa asosiasi Catalog                       | Hanya revision TravelProduct yang sedang dipublikasikan, CLEAN, `public_delivery_blocked_at IS NULL`, dan usage role valid                            |
| PAYMENT_PROOF      | RESTRICTED saja           | Payment        | Satu kali CLAIMED oleh satu PaymentSubmission                                 | Tidak pernah                                                                                                                                          |
| REFUND_PROOF       | RESTRICTED saja           | Refund/Payment | Satu kali CLAIMED oleh satu RefundPayout atau satu PaymentExceptionResolution | Tidak pernah                                                                                                                                          |
| EXPENSE_ATTACHMENT | RESTRICTED saja           | Finance        | Satu kali CLAIMED oleh satu Expense                                           | Tidak pernah                                                                                                                                          |

Database CHECK wajib menolak RESTRICTED untuk asset CMS/Catalog V1 dan menolak PUBLIC/PRIVATE untuk purpose keuangan. Aturan ini menjaga Restricted Evidence identitas tetap di luar MediaAsset; NUN V1 tidak mengunggah KTP. Visibility tetap terpisah dari purpose; PUBLIC saja tidak pernah memberikan akses pengiriman publik.

#### 9.2 Bentuk akhir Prisma/SQL

MediaAsset:

- Tambahkan field `purpose String @db.VarChar(32)` tanpa bawaan dan tetapkan NOT NULL pada skema final.
- Field `public_delivery_blocked_at DateTime? @db.Timestamptz(6)` sebagai latch pencabutan public delivery dan `updated_at DateTime @updatedAt @db.Timestamptz(6)` sebagai optimistic-concurrency version merupakan bagian dari kontrak schema isolasi tujuan media.
- Add @@unique([id, purpose]) to support composite references.
- Tambahkan CHECK untuk daftar izin lima purpose dan CHECK purpose/visibility sesuai §9.1.
- Pertahankan `storage_key` unik dan immutable. Storage adapter wajib menegakkan semantik object write-once; database key yang immutable saja tidak mencegah object-store overwrite.
- `storage_object_version varchar(500) NULL` merupakan versi/generation immutable yang dipin saat verifikasi object; NULL hanya sebelum object completion terverifikasi. `storage_deleted_at timestamptz NULL` menjadi tombstone metadata setelah penghapusan secara tepat-version terkonfirmasi. Kedua field merupakan bagian dari kontrak siklus hidup MediaAsset.
- `purpose`, `storage_key`, `mime_type`, `size_bytes`, dan checksum menjadi immutable setelah verifikasi upload; `storage_object_version` immutable sejak pertama kali dipin dan tidak boleh diganti oleh overwrite/retry. `storage_deleted_at` hanya dapat diisi oleh cleanup worker setelah verifikasi secara tepat-version deletion dan tidak dapat dihapus/di-reset. Asset dengan `storage_deleted_at` terisi tidak dapat di-attach, di-claim, dibaca, atau di-deliver; row metadata tetap disimpan sebagai tombstone dan FK/audit history tidak dihapus. `scan_status` hanya diubah oleh workflow scanner tepercaya. Role DB aplikasi runtime tidak boleh memiliki privilege UPDATE untuk `scan_status`; role/koneksi DB scanner terpisah dengan hak akses minimum hanya boleh mengubah kolom tersebut. Pada downgrade CLEAN → REJECTED/QUARANTINED, scanner menetapkan `public_delivery_blocked_at` saat downgrade jika visibility asset PUBLIC atau terdapat published revision association dan memperbarui `updated_at`, dalam transaksi yang sama dengan scan state dan Outbox. Re-scan CLEAN tidak menghapus latch. Hanya command MakeMediaPublic terotorisasi yang dapat mempromosikan PRIVATE → PUBLIC dan/atau menghapus latch setelah CLEAN + purpose + association checks, serta memperbarui `updated_at`. Perubahan visibility harus diotorisasi owner dan tidak boleh membuat revision published kehilangan media publik tanpa proses yang eksplisit.

MediaAssetUploadIntent:

- id UUID PK
- media_asset_id UUID NOT NULL UNIQUE
- purpose VARCHAR(32) NOT NULL
- booking_id UUID NULL
- refund_payout_attempt_id UUID NULL
- payment_exception_return_payout_attempt_id UUID NULL (typed target migrasi pengecualian pembayaran)
- expense_id UUID NULL
- status VARCHAR(24) NOT NULL
- expires_at TIMESTAMPTZ NOT NULL
- uploaded_at TIMESTAMPTZ NULL
- claimed_at TIMESTAMPTZ NULL
- `delete_reserved_at TIMESTAMPTZ NULL`, `deleted_at TIMESTAMPTZ NULL` sebagai metadata cleanup; `created_at`, `updated_at`, dan `created_by_user_id` opsional (nullable untuk bukti pembayaran Booking publik).
- Composite FK (media_asset_id, purpose) → media_assets(id, purpose).
- Typed FK ke `bookings(id)`, `refund_payout_attempts(id)`, `payment_exception_return_payout_attempts(id)`, `refund_payout_exceptions(id)`, dan `expenses(id)`, seluruhnya ON DELETE RESTRICT; relasi PaymentException menggunakan attempt/exception target yang typed, bukan FK langsung ke `payment_exceptions`.
- CHECK bentuk target: CMS_CONTENT/CATALOG_CONTENT mewajibkan semua kolom target bernilai NULL; PAYMENT_PROOF hanya memerlukan `booking_id`; REFUND_PROOF hanya memerlukan tepat satu dari `refund_payout_attempt_id`, `payment_exception_return_payout_attempt_id`, atau `refund_payout_exception_id`; EXPENSE_ATTACHMENT hanya memerlukan `expense_id`. Target `payment_exception_return_payout_attempt_id` hanya valid untuk payout attempt RETURN_FUNDS; typed FK/CHECK didefinisikan pada migrasi pengecualian pembayaran/migrasi pengecualian payout refund.
- CHECK bentuk status/timestamp: AUTHORIZED tidak memiliki `uploaded_at`/`claimed_at`; UPLOADED memiliki `uploaded_at` tanpa `claimed_at`; CLAIMED memiliki kedua timestamp dan hanya berlaku untuk alur keuangan; EXPIRED tidak memiliki `uploaded_at`/`claimed_at`; REVOKED tidak memiliki `claimed_at` dan boleh mempertahankan `uploaded_at` jika object yang telah diunggah dicabut; DELETING/DELETED hanya boleh berasal dari EXPIRED/REVOKED, mewajibkan `delete_reserved_at`, dan DELETED juga mewajibkan `deleted_at`. Status DELETING/DELETED tidak dapat di-claim. DB trigger menegakkan transisi yang sah serta sifat immutable kolom asset/purpose/target.
- Tambahkan indeks untuk `(status, expires_at)`, `(purpose, status, uploaded_at)`, dan setiap pencarian target bertipe yang tidak null. Jangan menambahkan `resource_type/resource_id` generik.

Financial source uniqueness:

- Indeks unik parsial pada `payment_submissions(proof_media_asset_id)` dengan kondisi `proof_media_asset_id IS NOT NULL`.
- Unique index/constraint on refund_payouts(proof_media_asset_id).
- Indeks unik parsial pada `expenses(attachment_media_asset_id)` dengan kondisi `attachment_media_asset_id IS NOT NULL`.
- Perilaku nullable yang sudah ada tetap dipertahankan: PaymentSubmission dan Expense boleh tidak memiliki lampiran jika workflow/metode mengizinkannya; RefundPayout tetap mewajibkan bukti.

Purpose-association dan financial-claim guards:

- Lima purpose-association trigger baseline masing-masing memakai expected purpose tetap untuk GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia, ProductMedia, dan TravelProductRevisionMedia. Migration Team Directory menambah trigger keenam untuk TeamMemberProfileRevisionMedia.
- Setiap guard asosiasi menolak asset yang hilang/purpose salah/sedang dihapus dan mempertahankan FK yang sudah ada. INSERT dan UPDATE harus diuji.
- Untuk alur keuangan, validasi target-binding memeriksa resource sumber yang tepat dan one-time upload-intent claim. Alur PaymentException memeriksa exception yang sama dan hanya RETURN_FUNDS; ini merupakan financial-claim validation, bukan purpose-association trigger.
- Upload-intent siklus hidup, claimed-source, identity immutability, visibility-change, dan deferred integrity triggers adalah keluarga enforcement terpisah; jangan menggabungkan jumlahnya dengan purpose-association triggers.
- Trigger dan workflow upload/claim/revoke mengambil lock dalam urutan kanonis: domain aggregate/attempt → MediaAssetUploadIntent → MediaAsset. CMS/Catalog association tanpa intent memakai owning aggregate/revision → MediaAsset. Orphan cleanup memakai hold locks (RetentionSubject → LegalHoldSubject → LegalHoldCase) → MediaAssetUploadIntent → MediaAsset; Finance archive memakai RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset dan tidak mengunci UploadIntent/source aggregate. Tidak boleh ada transaksi yang mengunci MediaAsset dahulu lalu menunggu UploadIntent.
- Publication trigger untuk Page, SiteConfiguration, dan TravelProduct memverifikasi purpose yang sesuai (CMS_CONTENT atau CATALOG_CONTENT), CLEAN + PUBLIC, `public_delivery_blocked_at IS NULL`, dan association revision. TeamMemberProfile publication gate wajib memeriksa CMS_CONTENT + CLEAN + PUBLIC + latch NULL + revision yang sama dengan published pointer + owner ACTIVE.

#### 9.3 Siklus hidup intent upload dan semantik kedaluwarsa

| Status     | Makna                                                                                                | Status berikutnya yang diizinkan  |
| ---------- | ---------------------------------------------------------------------------------------------------- | --------------------------------- |
| AUTHORIZED | Server created asset + intent; upload capability issued                                              | UPLOADED, EXPIRED, REVOKED        |
| UPLOADED   | Server verified secara tepat object bytes/size/MIME/checksum; scanner may still be pending           | CLAIMED (financial only), REVOKED |
| CLAIMED    | Financial asset atomically attached to its secara tepat source                                       | Terminal                          |
| EXPIRED    | Upload was not completed before expires_at                                                           | Terminal                          |
| REVOKED    | Owner/security workflow cancelled an unclaimed intent                                                | DELETING                          |
| DELETING   | Cleanup reservation committed; secara tepat object version is being deleted/reconciled               | DELETED                           |
| DELETED    | Exact object version is confirmed absent; MediaAsset metadata remains as a non-deliverable tombstone | Terminal                          |

- TTL upload capability: 15 menit. Capability hanya berlaku untuk satu object, write-only, dan tidak dapat melakukan list/read/overwrite object storage.
- Upload yang telah selesai tidak ikut kedaluwarsa saat TTL capability 15 menit berakhir. Claim keuangan dapat dilakukan kemudian selama workflow sumber masih eligible dan intent tetap UPLOADED.
- Penyelesaian upload memverifikasi keberadaan object, jumlah byte aktual, checksum, MIME sniffing, dan sifat immutable object sebelum menetapkan UPLOADED; nilai callback browser tidak pernah dipercaya sebagai bukti.
- CMS/Catalog menggunakan endpoint media-complete eksplisit yang sudah ada. Payment/Refund/Finance tetap menggunakan endpoint claim/finalization kanonis milik domain: endpoint tersebut memverifikasi penyelesaian object dan mengantrekan scanning bila diperlukan. Selama `scan_status` belum CLEAN, endpoint mengembalikan MEDIA_SCAN_PENDING yang dapat di-retry tanpa membuat asosiasi sumber atau melakukan claim intent. Tidak ada endpoint media-complete publik generik.
- `MediaAsset.scan_status` tetap PENDING_SCAN sampai scanner terautentikasi melaporkan CLEAN/REJECTED/QUARANTINED. Penyelesaian upload tidak pernah menetapkan CLEAN.
- Kegagalan/timeout scanner harus menolak secara aman jika pemeriksaan gagal: pertahankan object dalam quarantine, catat scan job yang dapat di-retry, dan jangan pernah beralih ke pengiriman publik.
- Intent CMS/Catalog tetap berstatus UPLOADED setelah attachment; attachment direpresentasikan oleh association table dan dapat digunakan ulang dalam purpose yang sama sesuai aturan. Intent keuangan berubah menjadi CLAIMED tepat satu kali.
- Upload keuangan yang ditolak/ditinggalkan dicabut dan menjadi kandidat cleanup; submission/attempt baru memerlukan asset dan intent baru.

#### 9.4 Validasi berkas dan kontrak adapter penyimpanan

V1 accepted content:

- CMS_CONTENT/CATALOG_CONTENT: JPEG and PNG images only.
- PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT: JPEG, PNG, and PDF.
- HEIC, SVG, GIF/gambar animasi, archive, executable, dokumen Office bermacro, dan seluruh MIME type yang tidak terdaftar ditolak pada V1.
- Ukuran upload maksimum adalah 10 MiB per object. Gambar dibatasi 12.000 pixel pada setiap sisi dan total 40 megapixel. PDF dibatasi maksimal 20 halaman.
- Validasi extension, MIME yang dinyatakan, dan hasil sniffing konten secara terpisah; tolak bila tidak cocok. Sanitasi nama file; storage key harus acak dan dibuat server. Hapus metadata EXIF/lokasi gambar dan buat varian gambar yang aman untuk delivery. PDF dengan active content, file tertanam, proteksi password, struktur rusak, atau ancaman hasil scanner harus ditolak/dikarantina.
- HEIC stays disabled; enabling it requires verified decoder + scanner support and a separately approved change proposal.

`MediaStoragePort` yang tidak bergantung pada vendor harus menerapkan kontrak berikut:

1. `createUploadTarget`: target quarantine privat untuk satu object, write-only, kedaluwarsa 15 menit, tanpa izin list/read/overwrite.
2. verifyUploadedObject: di sisi server object existence, byte count, checksum, sniffed MIME, and immutable object/version verification.
3. readObjectForScan: secara tepat verified object bytes, worker-only credential.
4. `getDeliveryReference`: reference opaque hanya setelah pemeriksaan purpose/visibility/scan/revision/usage-role; jangan pernah mengembalikan `storage_key`.
5. deleteObject: idempotent deletion by opaque internal object reference, invoked through retryable worker/outbox.

Adapter wajib membuat object yang telah diverifikasi menjadi immutable sebelum persetujuan scanner (write-once key atau immutable object version). Scanner dan delivery harus merujuk byte immutable yang sama. SDK, nama bucket, URL, atau credential khusus provider tidak boleh masuk ke kontrak domain/application. Pemilihan provider/scanner/CDN merupakan keputusan deployment dan tidak mengubah baseline schema/API ini.

#### 9.5 Peta API kanonis dan otorisasi

Kontrak yang sudah ada ini merupakan acuan kanonis; jangan membuat endpoint upload `/media` generik atau menerima purpose yang dikirim klien.

| Domain                                                   | Batas route yang tersedia                                                                                                                                                | Pengikatan purpose/target                                                                                                                                                          | Permission                                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| CMS                                                      | POST /admin/cms/media/upload-intents, POST /admin/cms/media/{mediaAssetId}/complete, GET /admin/cms/media                                                                | CMS_CONTENT; no financial target                                                                                                                                                   | cms.media.upload, cms.media.read, cms.media.manage for rescan/siklus hidup                                 |
| Catalog                                                  | POST /admin/catalog/media/upload-intents, POST /admin/catalog/media/{mediaAssetId}/complete, GET /admin/catalog/media                                                    | CATALOG_CONTENT; no financial target                                                                                                                                               | catalog.product.media.upload, catalog.product.media.read, catalog.product.media.manage                     |
| Payment (ekstensi pembayaran manual generik; non-NUN V1) | POST /public/bookings/{bookingReference}/payment-proof-upload-intents, then POST /public/bookings/{bookingReference}/payment-submissions                                 | PAYMENT_PROOF terikat ke Booking; submission mengklaim satu kali                                                                                                                   | Verified Booking access + rate limit + Idempotency-Key; binary read payment.submission.proof.read          |
| Refund                                                   | POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents, then POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/complete                | REFUND_PROOF bound to secara tepat RefundPayoutAttempt; successful completion creates RefundPayout and claims once                                                                 | payment.refund.payout + step-up MFA terbaru; binary read payment.refund.payout.proof.read                  |
| PaymentException RETURN_FUNDS                            | `POST /admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents`, lalu `POST /admin/payment-exception-return-payout-attempts/{attemptId}/succeed` | `REFUND_PROOF` harus terikat ke `PaymentExceptionReturnPayoutAttempt` yang tepat; attempt harus berasal dari exception yang sama dan resolution dibuat secara atomik saat berhasil | `payment.exception.resolve` + step-up MFA terbaru; pembacaan binary memakai `payment.exception.proof.read` |
| Finance                                                  | POST /admin/finance/expenses/{expenseId}/attachment-upload-intents, then PUT /admin/finance/expenses/{expenseId}/attachment                                              | EXPENSE_ATTACHMENT bound to secara tepat Expense; attach claims once                                                                                                               | finance.expense.attachment.upload; binary read finance.expense.attachment.read                             |

Untuk Payment, Refund, PaymentException, dan Finance, server menentukan purpose dan visibility; klien tidak pernah mengirim kedua nilai tersebut. Mutasi publik Payment memerlukan akses Booking terverifikasi, rate limit, kontrol Origin/CSRF yang tepat sesuai kontrak mutasi publik, dan Idempotency-Key. Operasi upload/attach staf memerlukan cakupan sumber daya dan audit. Penyelesaian payout Refund memerlukan step-up terbaru dan tidak dapat mencatat sukses tanpa proof intent CLEAN yang tepat. Hak baca metadata tidak otomatis memberikan hak baca binary keuangan.

Metadata dan preview CMS/Catalog dibatasi pada purpose masing-masing. Pengiriman publik hanya melalui MediaDeliveryService dan revision yang sedang dipublikasikan; tidak diizinkan bypass menggunakan UUID, storage key, direct bucket URL, URL draft lama, atau private signed URL permanen.

#### 9.6 Kontrak transaksi, konkurensi, dan idempotensi

- Pembuatan intent: validasi aktor/resource/purpose dan metadata file; dalam satu transaksi SQL buat MediaAsset (PENDING_SCAN) + MediaAssetUploadIntent (AUTHORIZED) + AuditEvent/Outbox. Lakukan commit sebelum meminta target upload dari provider. Jika pembuatan target gagal, cabut intent dan antrekan cleanup; retry dengan idempotency key yang sama mengembalikan intent logis yang sama atau conflict deterministik.
- Penyelesaian upload: verifikasi object immutable di luar transaksi SQL; kemudian kunci intent → asset, ubah AUTHORIZED menjadi UPLOADED, pertahankan scan state PENDING_SCAN, dan antrekan pekerjaan scanner + audit dalam satu transaksi. Penyelesaian berulang dengan object terverifikasi yang sama bersifat idempoten; byte/checksum yang berbeda ditolak.
- Pemasangan CMS/Catalog: kunci aggregate/revision milik domain → asset; verifikasi purpose, CLEAN, visibility, role, dan constraint DRAFT/owner yang berlaku; buat asosiasi dan audit dalam transaksi yang sama. Jangan melakukan claim pada upload intent CMS/Catalog.
- Claim Payment pada ekstensi pembayaran manual generik: kunci Booking → PaymentObligation → upload intent → MediaAsset; verifikasi target Booking, PAYMENT_PROOF, UPLOADED, CLEAN, RESTRICTED; buat PaymentSubmission dan tandai intent CLAIMED dalam transaksi yang sama. Kedaluwarsa intent tidak diperiksa ulang setelah UPLOADED. NUN V1 tidak menjalankan alur ini karena pembayaran pelanggan memakai Midtrans.
- Claim Refund: kunci Refund → RefundPayoutAttempt → upload intent → MediaAsset; verifikasi Refund yang sama, attempt yang tepat, REFUND_PROOF, UPLOADED, CLEAN, RESTRICTED; buat RefundPayout, hubungkan attempt sukses melalui `payout_id`, dan tandai intent CLAIMED dalam transaksi yang sama. Deferred constraint trigger memvalidasi siklus payout/attempt saat commit.
- Claim bukti RETURN_FUNDS PaymentException: kunci PaymentException → PaymentExceptionReturnPayoutAttempt → upload intent → MediaAsset; verifikasi attempt milik exception yang sama, REFUND_PROOF, UPLOADED, CLEAN, RESTRICTED; finalisasi attempt SUCCEEDED, buat PaymentExceptionResolution, dan tandai intent CLAIMED dalam transaksi yang sama. Typed target `payment_exception_return_payout_attempt_id` beserta FK/CHECK dan claim/source-binding merupakan typed financial claim migrasi pengecualian pembayaran; route proof menggunakan shared Media Runtime untuk upload, scan, dan delivery.
- Claim Expense: kunci Expense → upload intent → MediaAsset; verifikasi target Expense yang tepat, EXPENSE_ATTACHMENT, UPLOADED, CLEAN, RESTRICTED; pasang attachment dan ubah status menjadi CLAIMED dalam transaksi yang sama.
- Claim menggunakan transisi state kondisional `WHERE status = UPLOADED`; hanya satu claimant konkuren yang dapat berhasil. Semua route upload/submission publik yang mengubah state mewajibkan Idempotency-Key; operasi create/complete/attach staf harus idempoten berdasarkan request key berscope atau expected resource version.
- Penyalinan/penghapusan storage dan pemanggilan scanner tidak boleh berjalan selama lock Booking/Refund/Expense masih dipegang. Efek eksternal dijalankan melalui outbox/retry setelah commit.

#### 9.7 Cleanup, retensi, dan rollback

- Upload capability berumur 15 menit; expiry hanya mengubah intent AUTHORIZED yang belum diverifikasi menjadi EXPIRED. Intent UPLOADED tidak otomatis dihapus berdasarkan angka grace period generik. Cleanup UPLOADED yang direvoke hanya dapat berjalan jika terdapat RetentionAssignment `MEDIA_ASSET` dengan action `DELETE`, `retained_until` telah tercapai, secara tepat object version dapat diverifikasi, tidak ada association, dan Legal Hold/hold uncertainty tidak ada. Policy dan assignment harus berasal dari approval yang sah; [Operasional Runtime](../runtime/RuntimeOperations.md) mengatur worker dan provisioning.
- Asset REJECTED/QUARANTINED mengikuti aturan investigasi keamanan/retensi tersendiri; asset tersebut tidak langsung dihapus oleh orphan cleanup biasa.
- Cleanup memeriksa seluruh asosiasi CMS/Catalog/Team Directory dan sumber Finance, state upload intent, RetentionAssignment, serta Legal Hold. Gunakan row-lock/conditional reservation agar asosiasi konkuren yang commit lebih dahulu terlihat dan menolak cleanup. Referensi historis dan sumber keuangan tetap dilindungi FK RESTRICT.
- Untuk asset eligible, satu transaksi DB membuat cleanup reservation dan Outbox intent; worker menghapus secara tepat object version dan safe variants setelah commit. Setelah provider mengonfirmasi secara tepat version sudah tidak ada, intent dan MediaAsset ditandai DELETED melalui tombstone metadata. Row MediaAsset dan upload intent dipertahankan; jangan menghapus row atau FK/audit history. Jangan mengekspos storage key internal pada API, proyeksi Outbox, atau AuditEvent.
- Asset keuangan yang telah di-claim tetap disimpan bersama record sumbernya sesuai retention kebijakan aktif dan Legal Hold. Penggantian lampiran Expense memerlukan intent baru; intent dan asset lama yang sudah di-claim tetap dapat diaudit/disimpan dan tidak digunakan ulang.
- Penyalinan lintas purpose mengikuti urutan copy → verifikasi checksum/version → remap asosiasi SQL + insert askumpulan baru → rekonsiliasi. Object sumber tidak pernah dihapus selama jendela migration/rollback.
- Migration menggunakan tahapan expand/backfill/verify/enforce/contract. Sebelum purpose menjadi NOT NULL, setiap MediaAsset aktif harus memiliki purpose yang dapat dibuktikan; setiap penggunaan ulang lintas purpose dan reuse finansial dalam purpose yang sama harus dipisah; setiap referensi keuangan legacy harus memiliki satu intent CLAIMED yang terikat dengan benar; setiap object yang direferensikan harus tersedia dan cocok checksum-nya.
- Asset unknown/orphan tidak pernah diberi bawaan purpose. Selesaikan provenance secara eksplisit atau quarantine/pensiunkan asset di luar kumpulan MediaAsset aktif menggunakan manifest berversi. Jika record yang belum terselesaikan tidak dapat dikeluarkan dari kumpulan aktif dengan aman, hentikan proses sebelum penegakan NOT NULL.
- Rollback sebelum pemisahan data dapat mengembalikan kolom/trigger additive setelah rollback aplikasi. Setelah object disalin atau asosiasi di-remap, rollback mengikuti manifest dan mempertahankan object sumber/target sampai rekonsiliasi; jangan mengandalkan down migration otomatis yang destruktif. Utamakan perbaikan forward atau restore database/storage yang telah diverifikasi.

**Retensi khusus abandoned checkout NUN V1 (bukan generic Booking retention):** untuk checkout/Booking yang tidak pernah menghasilkan transaksi valid, PII Booker dan detail personal peserta dibersihkan setelah 3 hari dari expiry/terminal provider terverifikasi terakhir. Cleanup wajib memastikan seluruh PaymentAttempt terkait terminal dan tidak ada status UNKNOWN, callback sukses tertunda, PaymentException/reconciliation unresolved, atau bukti pembayaran yang perlu dipertahankan. Bila status provider belum dapat dipastikan, cleanup ditunda. Pertahankan tombstone Booking/PaymentObligation/PaymentAttempt non-PII dan referensi provider/amount/stage/timestamp minimum untuk idempotensi, rekonsiliasi, audit, serta kewajiban legal/finansial. Jangan menghapus PaymentTransaction atau bukti finansial yang wajib disimpan. Job berjalan dengan database time, bounded batch, lease/idempotency, dan AuditEvent minimal tanpa PII.

#### 9.8 Bukti penerimaan wajib

Database/migration:

- Deploy migration PostgreSQL yang bersih serta jalankan Prisma validate/generate.
- Jalankan upgrade fixture test untuk: satu purpose CMS, satu purpose Catalog, satu purpose finansial, penggunaan ulang lintas purpose CMS+Catalog, penggunaan ulang CMS+finansial, penggunaan ulang asset finansial dalam purpose yang sama pada beberapa row sumber, orphan dengan provenance, orphan tanpa provenance, object hilang, checksum tidak cocok, dan payout refund tanpa attempt sukses yang cocok.
- Seluruh sembilan baseline MediaAsset association/reference paths (upload intent, lima asosiasi CMS/Catalog, PaymentSubmission, RefundPayout, dan Expense) harus menolak purpose/owner/target yang tidak cocok melalui guard yang sesuai. Migration Team Directory menambah association path kesepuluh dan purpose-association trigger keenam. Referensi PaymentSubmission/Expense yang nullable tetap boleh NULL; bukti RefundPayout tetap wajib.
- Migration Team Directory preflight: pastikan sembilan baseline MediaAsset association/reference paths tersedia dan seluruh enforcement isolasi tujuan media baseline aktif (lima purpose-association triggers serta trigger siklus hidup/immutability/visibility/claimed-source/deferred integrity yang terpisah); tidak ada konflik nama tabel/index/trigger target; audit purpose dan referensi media baseline tidak menemukan ketidaksesuaian/orphan yang belum diselesaikan. Tiga tabel Team baru tidak memiliki backfill; jangan mengubah purpose, association, visibility, atau scan state asset lama.
- TeamMemberProfile DB invariant: category/status/sortOrder CHECK; ACTIVE memerlukan published pointer; pointer composite harus menunjuk revision milik owner yang sama dan state yang benar; maksimal satu DRAFT per owner; revision number positif; content_snapshot object JSON dengan displayName nonkosong; ratingValue/reviewCount keduanya null atau pasangan valid; transisi revision dan content immutable ditegakkan trigger.
- TeamMemberProfileRevisionMedia DB invariant: hanya PORTRAIT/GALLERY_IMAGE, sortOrder nonnegatif, satu PORTRAIT per revision, owner/revision DRAFT scope dan CMS_CONTENT purpose guard, association row immutable, FK RESTRICT, serta publish gate CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` dan published pointer/ACTIVE owner yang tepat.
- Migration catalog assertion harus memeriksa tiga tabel, FK komposit, partial unique index draft/portrait, CHECK, pointer/revision/association triggers, dan publication gate Team. Tambahkan concurrency tests untuk create/update draft CAS, publish dua revision bersamaan, publish versus scanner downgrade, reorder, serta detach yang menghasilkan revision baru tanpa mengubah association historis.
- Uji CHECK untuk lima purpose, matriks purpose/visibility, XOR target upload intent, konsistensi status/timestamp, dan penolakan purpose yang tidak dikenal.
- Uji konkurensi untuk double claim, dua row sumber yang bersaing meng-claim satu intent, race antara asosiasi dan cleanup, retry scanner, serta percobaan mengubah purpose/storage key yang immutable.
- Pemisahan lintas purpose bersifat idempoten, dapat dilanjutkan, mempertahankan checksum, dan membiarkan object sumber tetap utuh sampai jendela rollback ditutup.

Application/security:

- Uji permission untuk setiap route CMS/Catalog/Payment/PaymentException/Refund/Finance beserta scope resource-nya.
- Purpose/visibility dan scan status yang dikirim klien ditolak/diabaikan; callback scanner tanpa identitas worker terautentikasi ditolak.
- CMS tidak dapat membuat daftar/membaca/memasang asset Catalog atau keuangan; Catalog tidak dapat membuat daftar/membaca/memasang asset CMS atau keuangan. TeamMemberProfile hanya dapat memasang CMS_CONTENT yang CLEAN ke revision miliknya pada database instalasi yang sama; attach pending/rejected/quarantined ditolak dan publish memerlukan PUBLIC.
- Pada ekstensi pembayaran manual generik, bukti Payment hanya dapat di-claim oleh PaymentSubmission dengan PaymentObligation yang mengarah ke Booking yang sama dengan target intent. Aturan ini tidak mengaktifkan PaymentSubmission atau upload bukti pembayaran pada NUN V1.
- Bukti Refund hanya dapat di-claim oleh RefundPayoutAttempt yang tepat dan terhubung ke RefundPayout hasil serta Refund yang sama.
- Lampiran Finance hanya dapat di-claim oleh Expense yang tepat.
- Delivery publik mensyaratkan CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + revision publikasi terkini + role yang diizinkan. Untuk TeamMemberProfile, owner harus ACTIVE dan pointer harus menunjuk revision pemilik media. Storage key/UUID/URL lama tidak boleh melewati MediaDeliveryService.
- Pembacaan binary Payment/Refund/PaymentException/Finance memerlukan permission proof/attachment khusus, scope resource, alasan, audit, dan step-up bila ditetapkan. RestrictedEvidence identitas tidak pernah masuk ke MediaAsset.
- Kegagalan scanner/storage harus menolak secara aman jika pemeriksaan gagal; kegagalan audit/outbox me-rollback transisi state DB terkait; signed URL, byte file, credential storage, PII, atau metadata proof lengkap tidak boleh masuk ke log/audit.

### 10. Kesiapan implementasi dan urutan kerja

### Keputusan desain yang telah ditetapkan ZiroCraft

- Allowlist lima purpose dan sembilan pemetaan asosiasi baseline telah ditetapkan; Team Directory menambahkan pemetaan CMS_CONTENT kesepuluh melalui migration additive sebelum runtime diaktifkan.
- OPERATIONAL_PRIVATE is excluded until a real Operations/Crew MediaAsset association is designed.
- RestrictedEvidenceRecord generik tetap terpisah dari MediaAsset; NUN V1 tidak mengumpulkan atau menyimpan foto KTP.
- Invarian purpose/visibility/status/target-binding, kontrak object immutable, semantik kedaluwarsa upload, batas API, permission, transaction lock, perilaku backfill, cleanup, dan acceptance test telah ditetapkan dalam dokumen ini.
- Tidak diperlukan keputusan bisnis NUN tambahan untuk mengimplementasikan isolasi tujuan media. NUN memilih grant role dan mengelola konten; ZiroCraft memiliki batas teknis dan penegakannya.

### Gerbang implementasi (bukan keputusan desain yang masih terbuka)

1. Jalankan preflight read-only terhadap setiap database target dan lingkungan storage yang sebenarnya; validasi schema CI repository tidak membuktikan data produksi/dev kosong atau object storage lengkap.
2. Catat bukti hasil nol row atau setujui migration manifest berversi untuk klasifikasi/pemisahan/quarantine. Hentikan proses jika provenance ambigu, object hilang, checksum tidak cocok, atau referensi lintas purpose belum terselesaikan.
3. Vendor provider/scanner/CDN bukan penghambat schema maupun prasyarat NUN V1. NUN V1 menggunakan adapter local filesystem, ClamAV, safe variants, backend public delivery dengan pemeriksaan PostgreSQL per request dan `no-store`, serta cleanup worker sesuai kontrak [Operasional Runtime](../runtime/RuntimeOperations.md). Sebelum runtime diaktifkan pada deployment, verifikasi persistent volume, permission/ownership, object immutability, scanner worker identity, reverse proxy/no-store, backup/restore, dan retry secara tepat-version deletion. Jika deployment memilih mode provider, barulah adapter provider, object versioning, scanner gateway, delivery invalidation, dan retry penghapusan wajib diverifikasi secara terpisah.
4. Implementasikan Prisma model + migration additive + CHECK purpose/visibility + guard immutable purpose/storage + lima purpose-association trigger baseline + trigger purpose-association keenam untuk Team Directory + perluasan publication gate + constraint keunikan finansial dan pengikatan sumber. Pertahankan keluarga enforcement lain secara terpisah.
5. Luluskan pengujian migration PostgreSQL, fixture backfill, keamanan, konkurensi, dan rollback sebelum schema PR digabung.
6. Upload/complete/attach/read dibatasi per domain dan memakai worker lokal sesuai kontrak runtime; deployment tetap memerlukan preflight dan acceptance environment. Pertahankan endpoint per-domain dan jangan merilis endpoint media generik.
7. Runtime media CMS/Catalog mengikuti kontrak [Operasional Runtime](../runtime/RuntimeOperations.md); sebelum aktivasi produksi, preflight database target harus lulus dan filesystem persisten, ClamAV, reverse proxy/no-store, serta E2E upload-to-public-delivery harus diverifikasi. Alur bukti Payment/Refund/Finance menggunakan batas Media yang sama dengan purpose dan permission masing-masing.
8. Aktivasi produksi juga memerlukan provisioning secret/credential, backup/restore, monitoring/alerting, verifikasi retensi/legal hold, dan runbook rollback operasional. CDN/cache invalidation eksternal hanya berlaku jika mode provider/CDN dipilih; mode lokal wajib no-store.

### 11. Kesimpulan penetapan desain

isolasi tujuan media berstatus **DESAIN ENGINEERING DITUTUP — IMPLEMENTASI BELUM DIMULAI**. Dokumen ini merupakan baseline teknis tetap untuk implementasi isolasi tujuan media. Desain ini tidak mengotorisasi rollout produksi; implementasi wajib melewati seluruh gerbang pada §10.

PR implementasi wajib mengikuti dokumen ini dan tidak boleh mengubahnya sebagai bagian dari pekerjaan schema/runtime biasa. Jika implementasi menemukan kontradiksi nyata atau kebutuhan baru, hentikan perubahan terkait dan ajukan proposal perubahan terpisah dengan bukti, analisis dampak, dan persetujuan sebelum memperbarui baseline ini.

### 12. Dokumen kanonis terkait

- [CMS Publication, Versioning, and Media Audit](../runtime/RuntimeOperations.md)
- [Runtime CMS](../runtime/RuntimeOperations.md)
- [Backend Authorization Matrix](#kontrol-akses-dan-matriks-otorisasi)
- [Model domain dan relasi logis](../domain/DomainModel.md)
- [Data dictionary dan skema fisik](../database/DatabaseSchema.md)
- [Batas dan rekonsiliasi skema](../database/DatabaseSchema.md)
- [Desain fisik dan migrasi database](../database/DatabaseSchema.md) untuk physical schema; [Pengujian dan Rilis](../testing/TestingAndRelease.md) untuk acceptance/release gate; status progres pada [Progress Implementasi](../implementation/ImplementationProgress.md).
- [Kontrak API Booking dan Payment](../api/APIContracts.md)
- [Kontrak API Operations dan Finance](../api/APIContracts.md)
- [Aturan transaksi domain](../domain/DomainModel.md)

### 13. Hasil audit SQL preflight dan migration aktual (10 Desember 2026)

Preflight wajib membedakan bukti database dari bukti object storage:

- Skrip preflight SQL tujuan media menjalankan transaksi READ ONLY dan menginventarisasi jumlah referensi, purpose, reuse finansial, orphan, visibility, storage key kosong, checksum kosong, ukuran tidak valid, serta payout yang tidak memiliki attempt sukses yang cocok.
- Script tersebut secara eksplisit tidak memeriksa apakah object benar-benar ada di provider storage, versi object yang immutable, byte count aktual, atau checksum yang dihitung dari bytes. Status `REVIEW: VERIFY_STORAGE_OBJECT_AND_CLASSIFICATION` bukan hasil verifikasi object; ini adalah pekerjaan lanjutan pada adapter/manifest storage.
- Blok preflight di migration isolasi tujuan media kembali menolak orphan, cross-purpose, reuse finansial, visibility ketidaksesuaian, metadata kosong/tidak valid, dan payout/attempt yang tidak cocok sebelum menambahkan purpose. Setelah itu migration melakukan backfill purpose dari association yang tidak ambigu, membuat MediaAssetUploadIntent CLAIMED untuk sumber keuangan legacy, dan mencatat AuditEvent. Jadi migration ini memodifikasi data; jangan menyebutnya DDL-only atau menjalankannya tanpa hasil preflight dan rencana rekonsiliasi.
- Script behavior probe isolasi tujuan media berjalan dalam transaksi dan diakhiri ROLLBACK; ia menguji siklus hidup intent, immutability purpose/storage key, matrix purpose/visibility, target binding, expiry, serta purpose guard generik. Probe tersebut bukan bukti integrasi storage/scanner provider.
- Trigger publikasi Page, TravelProduct, dan SiteConfiguration yang sudah ada diganti implementasi fungsinya oleh migration isolasi tujuan media agar memeriksa purpose + CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`. Publication gate TeamMemberProfile memeriksa owner ACTIVE dan published pointer yang tepat; trigger Team merupakan bagian dari kontrak schema.

#### 13.1 Kriteria bukti sebelum enforce atau aktivasi runtime

1. Simpan output SQL preflight read-only per database target dengan timestamp, identitas environment, dan checksum artefak migration.
2. Lampirkan hasil inventory storage yang mencocokkan setiap asset yang direferensikan terhadap object/version, byte count, dan checksum aktual. Jangan menandai storage preflight lulus hanya karena kolom metadata tidak kosong.
3. Selesaikan manifest copy/quarantine/remap untuk orphan atau reuse lintas purpose; pastikan idempotent, resumable, dan sumber object tetap tersedia sampai rekonsiliasi.
4. Jalankan clean migration deploy serta behavior probe isolasi tujuan media pada PostgreSQL 18.7 yang sama dengan CI; jalankan juga failure-injection untuk memastikan recovery bila migration terhenti.
5. Verifikasi scanner, storage write-once/versioning, private/public delivery, CDN invalidation, retensi, Legal Hold, dan cleanup race secara terpisah sebelum mengaktifkan runtime media.

Kontrak schema saat ini memuat sepuluh MediaAsset association/reference paths: satu relasi upload intent, enam asosiasi CMS/Catalog termasuk Team Directory, dan tiga sumber finansial (PaymentSubmission, RefundPayout, Expense). Enam asosiasi CMS/Catalog menggunakan purpose-association triggers. Sebelum Team Directory, baseline memiliki sembilan paths dan lima purpose-association triggers. Secara terpisah, migration isolasi tujuan media baseline membuat 13 trigger yang diperiksa catalog assertion: lima purpose-association, tiga asset/upload-intent siklus hidup/immutability/visibility, tiga financial-claim, dan dua deferred integrity/claimed-source. Trigger siklus hidup/pointer/publication khusus Team merupakan tambahan tersendiri. PaymentException typed claim target memperluas validasi finansial, bukan purpose-association trigger atau association path CMS/Catalog.

### Serah terima retensi bukti keuangan

Bukti `REFUND_PROOF` dan `EXPENSE_ATTACHMENT` berstatus CLAIMED tidak termasuk kandidat pembersihan orphan Media. Keduanya hanya dapat masuk ke alur retensi terpisah yang dimiliki Finance setelah kebijakan sumber dan kelayakan siklus hidup disetujui. Alur tersebut mengarsipkan versi sumber yang telah dipatok ke penyimpanan privat terenkripsi, memverifikasi integritas arsip dan seluruh relasi FK Finance bertipe, serta mempertahankan baris MediaAsset asli sebagai tombstone metadata. FK sumber Finance tidak boleh dikosongkan. Legal Hold menghentikan pelepasan relasi dan pembersihan destruktif; pemetaan hold historis yang belum terselesaikan tetap dikarantina tanpa tindakan. Detail struktur fisik berada pada [Database Schema](../database/DatabaseSchema.md), invariant transaksi pada [Model Domain](../domain/DomainModel.md), dan alur operasional pada [Operasional Runtime](../runtime/RuntimeOperations.md).

## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

Security acceptance: no application route or database application principal may update/delete AuditEvent; Finance report surfaces expose only read/export; Admins cannot self-grant or delegate permissions. Database-level append-only enforcement and negative authorization tests are mandatory.

## Keputusan keamanan Owner — per-user RBAC, Audit Log immutable, Finance read/export (2026-12-22)

- Role manusia hanya OWNER dan ADMIN. Admin default-deny; Owner memberikan permission granular per akun. Grant/revoke hanya Owner dan wajib diaudit. Admin A dan Admin B dapat memiliki effective permission berbeda.
- AuditEvent append-only/immutable untuk semua pihak termasuk Owner. Tidak ada route, UI, job, atau administrative bypass untuk UPDATE/DELETE. Database trigger/privilege menjadi kontrol utama; behavior test wajib mencoba UPDATE dan DELETE.
- Audit read hanya untuk Owner atau Admin dengan permission audit.read. Event memiliki server timestamp, actor/account identity dan display snapshot, action, target, outcome, reason/keterangan, request/correlation context, serta safe before/after diff. Secret dan PII yang tidak relevan wajib diredaksi.
- Finance report hanya dapat dibaca/diekspor Owner dan Admin yang diberi permission khusus. Permission laporan hanya view/export; tidak mencakup mutasi angka, penghapusan, perubahan sumber, atau ledger write.
- Koreksi fakta keuangan dilakukan sebagai adjustment/reversal melalui workflow sumber yang sah, dengan actor/reason/reference/audit; bukan dengan mengubah hasil laporan.
- Hak export tidak memberi hak mengubah sumber atau laporan. Export mencatat actor, waktu, filter/scope, format, dan outcome.
- Semua mutasi Owner/Admin yang berdampak pada data penting wajib audit atomik. Audit failure menggagalkan mutasi yang mensyaratkan audit.

### 3.4 Owner system permission bypass

- Akun dengan role sistem `OWNER` memiliki kewenangan sistem penuh setelah autentikasi MFA berhasil. `PermissionsGuard` menghormati status Owner yang berasal dari `AuthService`, bukan dari request body/header atau klaim client.
- Owner tanpa MFA aktif tidak memperoleh bypass; kebijakan bootstrap Owner tetap menolak seluruh permission sampai MFA terdaftar dan sesi terverifikasi. Jika MFA aktif, `AuthService` hanya mengautentikasi sesi setelah challenge MFA selesai.
- Admin non-Owner tetap hanya memperoleh permission yang diberikan secara eksplisit per pengguna. Tidak ada role-wide ADMIN grant untuk `payment.attempt.reconcile`.

### Reschedule participant scope dan settlement guard

- `booking.reschedule.manage` selalu membatasi peserta pada Booking yang sama; Kode Peserta hanya identifier, bukan autentikasi. Admin wajib memverifikasi permintaan melalui nomor WhatsApp terdaftar atau prosedur setara; API mewajibkan attestation requesterVerified dan menyimpan requester_verified_at/requester_verification_method.
- Backend menghitung jalur dari request_received_at yang dicatat Admin dan Departure assignment aktif per peserta; browser tidak dapat menetapkan jalur, rescheduleUsed, payment status, atau deadline.
- Participant-scoped BALANCE tetap menggunakan PublicBookingAccessGrant Booker dan tidak membuka endpoint pembayaran publik tanpa grant. PaymentAttempt/Transaction hanya boleh scoped ke participant dari obligation Booking yang sama; cross-booking/currency mismatch ditolak.
- Audit menyimpan actor, Booking/participant reference, requestReceivedAt dan recordedAt, source/target Departure, classification, approval/reason, payment transaction reference, serta outcome; tidak menyimpan chat body WhatsApp, NIK, nomor telepon mentah, Snap token, atau provider secret.

## Keputusan Owner — WhatsApp Automation dan pengelolaan kredensial (2026-12-26)

- WhatsApp Automation bersifat opsional dan OFF secara default. Perubahan ON/OFF hanya dapat dilakukan Owner dengan MFA step-up; Admin tidak memperoleh akses integrasi atau credential secara implisit.
- Meta Cloud API digunakan langsung oleh backend NUN. Access token, App Secret, verify token, Phone Number ID, dan WABA ID hanya berada pada secret store/environment per instalasi; tidak boleh masuk PostgreSQL, AppSetting, CMS response, AuditEvent, Outbox payload, log, atau backup plaintext.
- V1 hanya untuk satu bisnis NUN sendiri. Pengembang menyiapkan Meta App dan System User access token. Owner tidak mengisi token/API key di CMS. Embedded Signup tidak digunakan pada V1 single-business; jalur tersebut baru relevan untuk Tech Provider/Solution Partner yang meng-onboard bisnis pelanggan dan memerlukan App Review/Advanced Access.
- Test message hanya boleh dikirim ke nomor penguji yang diizinkan, memerlukan Owner + MFA step-up, dan harus memperingatkan bahwa pesan produksi dapat dikenakan biaya.
