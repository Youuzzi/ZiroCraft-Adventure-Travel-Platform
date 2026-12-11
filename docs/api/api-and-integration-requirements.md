# Kebutuhan API dan Integrasi

> Status: Kebutuhan API tingkat produk. Daftar operasi, kontrak request/response, permission, idempotency, dan error lintas domain dirinci pada [Kontrak API V1](./api-contracts-v1.md). Dokumen ini tetap menjadi sumber kebutuhan dan prinsip; endpoint yang berstatus rancangan tidak boleh dianggap telah diimplementasikan.

## 1. Tujuan
Backend adalah sumber kebenaran data, aturan bisnis, otorisasi, status, dan kapasitas. Website publik serta portal admin merupakan aplikasi frontend terpisah yang mengonsumsi API. Kontrak harus memungkinkan frontend dibangun tanpa menebak struktur data.

## 2. Konsumen API

Untuk deployment NUN ADVENTURE, origin target adalah website publik `https://nunadventure.com`, Admin Dashboard `https://admin.nunadventure.com`, dan API `https://api.nunadventure.com`. Domain/origin merupakan konfigurasi per instalasi klien, bukan nilai hardcode pada ZiroCraft Core. Website publik dan Admin Dashboard adalah frontend terpisah yang menggunakan API dengan kontrak akses berbeda. Finance merupakan modul domain di dalam Admin Dashboard, bukan subdomain/aplikasi terpisah pada V1 dan bukan bagian dari CMS. Detail topologi dan batas akses ada pada [arsitektur website publik, admin, dan Finance](../architecture/public-admin-finance-architecture.md).

| Konsumen | Kebutuhan |
|---|---|
| Website publik | Konten terbit, katalog, detail, jadwal, ketersediaan, pemesanan tamu, unggah bukti, pemeriksaan status |
| Portal admin | Autentikasi, dashboard, katalog, jadwal, pemesanan, pembayaran, operasional, kru, Finance, CMS, dan staff identity lifecycle |
| Layanan email | Pemberitahuan berdasarkan kejadian |
| Penyimpanan media | Berkas publik dan privat dengan kontrol akses |
| Penyedia pembayaran | Midtrans untuk pembayaran otomatis NUN V1; metode yang ditampilkan mengikuti aktivasi merchant, dan webhook/rekonsiliasi mengikuti kontrak Payment |

Portal Admin identity/session dan staff lifecycle frontend mengikuti [Spesifikasi Integrasi Frontend Admin — Identity, Session, dan Staff Lifecycle V1](../implementation/admin-identity-frontend-integration-specification.md); spesifikasi tersebut tidak mengubah status route target menjadi implemented.

## 3. Prinsip API
1. Versi awal menggunakan prefix /api/v1.
2. Format utama JSON UTF-8.
3. Tanggal/waktu memakai ISO 8601 dan zona waktu bisnis ditetapkan eksplisit.
4. Uang memakai representasi desimal aman dan kode mata uang; hindari floating point.
5. Daftar data mendukung paginasi dan batas ukuran halaman.
6. Filter dan pengurutan hanya menerima parameter yang diizinkan.
7. Kesalahan memiliki bentuk konsisten dan tidak membocorkan detail internal.
8. Setiap permintaan memiliki request/correlation ID.
9. Mutasi kritis mendukung idempotensi atau perlindungan terhadap permintaan berulang.
10. Kontrak didokumentasikan dengan OpenAPI dan contoh request/response.
11. Perubahan kompatibel ditambahkan terkendali; perubahan pemutus kompatibilitas memerlukan strategi versi/migrasi.
12. API publik tidak mengekspos data pribadi peserta, data internal, konten draf, atau rahasia.

## 4. Kelompok kemampuan endpoint

Nama kelompok di bawah bukan janji bahwa seluruh path sudah final.

### Publik dan CMS
- Membaca navigasi, halaman statis, FAQ, galeri, metadata SEO, dan direktori/detail profil Tim/Pemandu yang telah terbit. Team Directory menggunakan aggregate CMS tersendiri `TeamMemberProfile` beserta revision/media lifecycle; bukan field bebas pada template Page. Article bukan bagian CMS V1.
- Membaca daftar/detail destinasi dan perjalanan berdasarkan slug.
- Membaca kategori pengalaman dan jadwal tersedia.
- Mengirim formulir kontak bila diaktifkan.
- Memulai dan memeriksa pembayaran melalui integrasi Midtrans sesuai instruksi server; tidak ada unggah bukti transfer pelanggan pada NUN V1.

### Katalog, harga, dan jadwal
- Mengelola destinasi, produk, kategori pengalaman, fasilitas, persyaratan, dan itinerary.
- Mengelola paket dan aturan harga.
- Mengelola jadwal, kapasitas, status keberangkatan, dan titik kumpul.
- Memeriksa ketersediaan tanpa menganggap pemeriksaan awal sebagai reservasi permanen.

### Pemesanan
- Membuat pemesanan tamu.
- Membaca ringkasan pemesanan melalui verifikasi aman.
- Mengelola peserta, pembatalan, dan pengecualian.
- Mengakses daftar pemesanan melalui portal admin sesuai izin.
- Mengalokasikan/melepas kapasitas hanya melalui operasi resmi.

### Pembayaran
- Membaca tagihan dan instruksi pembayaran.
- Memproses notifikasi/webhook Midtrans dan rekonsiliasi status melalui Get Status API.
- Mencatat PaymentException untuk receipt yang underpayment, overpayment, terlambat, atau tidak cocok; receipt tidak otomatis menjadi pembayaran yang diakui.
- Mencatat pembayaran sebagian, pelunasan, penolakan, dan refund sesuai kebijakan.
- Mencatat receipt underpayment, overpayment, late payment, atau nominal tidak cocok sebagai PaymentException sampai rekonsiliasi yang sah; receipt tidak otomatis menjadi PaymentTransaction atau mengonfirmasi Booking.
- Mengalokasikan setiap PaymentTransaction agregat terverifikasi ke peserta melalui ledger internal immutable untuk menghitung paid-share, saldo, refund, dan forfeiture tanpa mengidentifikasi pengirim dana.
- Menyediakan fakta pembayaran untuk dikonsumsi Finance.

### Operasional dan kru
- Membaca Departure dan manifest peserta sesuai izin. Kehadiran fisik dan koordinasi peserta tetap proses operasional NUN di luar Core.
- Mengelola TripExecution, checklist ON_TRIP/POST_TRIP, catatan operasional, CrewProfile, dan roster kru sederhana per Departure. Panduan packing peserta tetap konten editorial CMS; tidak ada PRE_TRIP readiness workflow atau planned-crew confirmation/handoff.

### Finance
- Membaca ringkasan transaksi/pembayaran yang diakui.
- Membuat dan mengubah entri biaya sesuai izin.
- Membaca laporan per periode/kategori.
- Membuat penyesuaian dengan alasan dan audit.
- Melakukan rekonsiliasi sesuai permission.
- Tidak mengubah status pemesanan, keputusan verifikasi, atau fakta pembayaran secara langsung.
- Permission Finance terpisah dari permission CMS; hak mengelola konten tidak memberikan akses Finance secara implisit.

### Identitas, administrasi, dan audit
- Login, logout, pengelolaan sesi, dan identitas pengguna.
- Pengelolaan pengguna, peran, dan izin.
- Aktivasi awal Owner.
- MFA untuk tindakan sensitif.
- Membaca audit dan mengelola konfigurasi sesuai kewenangan.

## 5. Spesifikasi minimum setiap operasi
Setiap endpoint harus mendokumentasikan:
- Metode dan path.
- Tujuan serta aktor yang diizinkan.
- Path, query, dan header.
- Skema body serta field wajib/opsional.
- Validasi dan kebijakan bisnis.
- Prasyarat status.
- Contoh respons berhasil dan kesalahan.
- Efek samping dan batas transaksi.
- Idempotensi dan perilaku konkurensi.
- Keamanan, data pribadi, dan audit.

Contoh request dan response Booking yang bersifat otoritatif berada pada [Kontrak API Detail Booking, Private Trip, Payment, Cancellation, dan Refund](./api-contracts-booking-payment-v1.md). Gunakan nama resource dan field dari kontrak tersebut; jangan mempertahankan contoh konseptual lama sebagai kontrak alternatif.

## 6. Standar kesalahan
Kategori minimum:
- Validasi tidak sah.
- Tidak terautentikasi.
- Tidak memiliki izin.
- Sumber daya tidak ditemukan/tidak dipublikasikan.
- Konflik status.
- Kapasitas tidak mencukupi.
- Idempotency key dipakai ulang dengan isi berbeda.
- Batas permintaan terlampaui.
- Berkas tidak didukung atau terlalu besar.
- Kegagalan internal.

Respons memuat kode mesin stabil, pesan aman, detail field bila relevan, dan request ID. Jangan mengembalikan stack trace, query, rahasia, atau data pribadi yang tidak perlu.

## 7. Keamanan API
- Semua endpoint admin memerlukan autentikasi dan pemeriksaan izin backend.
- Endpoint publik menerapkan validasi, pembatasan laju, dan proteksi penyalahgunaan.
- Pemeriksaan status pesanan tidak boleh mengandalkan kode yang mudah ditebak sebagai satu-satunya rahasia.
- Media Finance yang aktif pada NUN V1 (bukti payout refund dan lampiran biaya) disimpan privat, diperiksa tipe/ukuran, diberi nama aman, dan tidak disajikan sebagai berkas publik. Customer payment-proof upload/PAYMENT_PROOF tidak aktif pada jalur Midtrans NUN V1; PAYMENT_PROOF tetap hanya ekstensi generic untuk instalasi yang kelak mengaktifkan pembayaran manual.
- Mutasi cookie-authenticated/capability memakai `X-CSRF-Token` yang terikat pada cookie authority + exact Origin/Referer. Token issuance, bootstrap origin-only, MFA_PENDING rotation, PublicBooking checkout, dan PrivateTripRequest recovery ditetapkan pada Authentication/Authorization API dan Identity Security Specification; secret HMAC CSRF per instalasi disimpan di secret manager. CORS, SameSite, dan Fetch Metadata tidak menggantikan CSRF.
- Audit tidak menyimpan kata sandi, token, atau rahasia.
- Data peserta dibatasi sesuai kebutuhan dan kebijakan retensi.

## 8. Integrasi
- Frontend hanya mengakses API, bukan basis data.
- Notifikasi dipicu setelah kejadian domain berhasil dikomit.
- Gangguan email tidak membatalkan pemesanan yang sudah tersimpan.
- Midtrans adalah provider terpilih untuk NUN V1; integrasi otomatis termasuk scope pembangunan. Aktivasi metode pembayaran bergantung pada verifikasi merchant dan konfigurasi akun NUN; jangan menganggap seluruh metode/refund otomatis tersedia sebelum provider mengaktifkannya. Webhook Midtrans harus memverifikasi signature/authenticity, order/reference, timestamp, status, amount, currency, idempotensi, dan replay protection.
- Finance mengonsumsi fakta pembayaran otoritatif.
- Integrasi eksternal memiliki timeout, retry aman, pencatatan kegagalan, dan pengelolaan rahasia.

## 9. Artefak kontrak dan implementasi
1. [Kontrak API V1](./api-contracts-v1.md) menetapkan katalog endpoint, aktor/permission, request/response inti, error, dan idempotency lintas domain.
2. OpenAPI machine-readable harus dibuat dari kontrak tersebut dan dijaga sinkron dengan controller/DTO aktual.
3. Matriks endpoint terhadap role/permission harus diverifikasi terhadap permission catalog dan authorization tests.
4. Contoh payload sukses/gagal, kamus data, aturan validasi, event/outbox, autentikasi frontend, unggah/akses media, versi, dan contract tests harus dilengkapi pada implementasi masing-masing domain.
5. [Kontrak autentikasi dan otorisasi Admin API](./authentication-and-authorization.md) menjadi kontrak khusus identity/session; status implementasinya tetap mengikuti branch `main`, bukan PR terbuka.

## 10. Kriteria penerimaan
Frontend tidak menebak field, status, error, atau izin. Setiap endpoint yang diserahkan memiliki kontrak, contoh, aturan otorisasi, dan pengujian yang dapat dijalankan.

## Penyelarasan kebijakan peserta dan pembayaran

Checkout Booking diselesaikan pada website publik NUN. Form checkout mengumpulkan Data Pemesan dan satu form individual untuk setiap peserta dalam sesi yang sama; request Booking membawa `participantCount` dan `participants[]`, dengan satu object peserta yang divalidasi secara independen untuk setiap orang. Website tidak menerbitkan link intake peserta, token, OTP, atau undangan reissue terpisah. Field wajib tercatat pada [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md).

Pembayaran mendukung FULL 100% atau satu DP awal tepat 50%, kemudian satu pelunasan seluruh sisa; semua produk Open Trip dan Private Trip mendukung DP. Pembayaran provider tetap diagregasi melalui satu PaymentObligation per Booking. Setiap transaksi agregat yang terverifikasi dialokasikan secara internal ke peserta melalui ledger immutable berdasarkan price snapshot dan tahap pembayaran; ledger bukan transaksi provider individual dan tidak mencatat siapa yang mengirim dana. Paid-share, saldo, refund, dan forfeiture dihitung per peserta. Tenggat pelunasan H-3; peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang telah dibayar hangus tanpa refund. Metode target adalah QRIS, Virtual Account, dan e-Wallet melalui integrasi Midtrans; integrasi otomatis termasuk harga pembangunan, sedangkan biaya transaksi provider ditanggung NUN. Akun merchant Midtrans belum dimiliki NUN; pendaftaran menggunakan dokumen Owner dan rekening settlement atas nama Owner. Domain/hosting di luar harga pembangunan Rp7.800.000. Booking CONFIRMED setelah DP agregat tepat 50% atau FULL 100% diverifikasi. Instruksi awal FULL/DEPOSIT berlaku 15 menit; late payment masuk rekonsiliasi tanpa auto-reactivation. Refund peserta mengikuti kebijakan Tigadewa yang telah ditetapkan. Masa berlaku instruksi BALANCE merupakan desain engineering dan tidak mewarisi expiry 15 menit.


> **Koreksi kontrak:** contoh request lama yang hanya mengirim `participantCount` lalu membuat token-intake slots sudah tidak berlaku. Gunakan `participants[]` pada checkout website, satu object per peserta. Satu Booker boleh mengisi seluruh object dan memberikan satu Booker-level attestation pada checkout; tidak ada konfirmasi individual peserta. Jangan mengimplementasikan participant invitation link, token, OTP, atau endpoint intake terpisah.

## Integrasi payment gateway Midtrans — NUN ADVENTURE V1

### Kepemilikan akun dan onboarding merchant
- Midtrans menjadi gateway otomatis yang diintegrasikan ZiroCraft pada V1. Biaya pembangunan integrasi termasuk dalam harga proyek yang disepakati; biaya transaksi/provider menjadi tanggungan NUN.
- Akun merchant belum dimiliki NUN. Pendaftaran dan verifikasi merchant menggunakan identitas serta dokumen legalitas Owner/usaha NUN. Rekening settlement terdaftar atas nama Owner.
- Kredensial merchant (Server Key, Client Key, dan kredensial lain yang diberikan provider) hanya disimpan pada secret manager/environment server yang sesuai. Jangan pernah menyimpan secret pada frontend, repository, log, database bisnis, atau dokumen yang dibagikan.
- Aktivasi metode pembayaran mengikuti status verifikasi dan konfigurasi akun merchant NUN. Sistem tidak boleh mengiklankan atau menampilkan metode yang belum diaktifkan pada akun merchant.
- Domain dan hosting dibeli/dibayar terpisah oleh NUN dan bukan bagian harga pembangunan Rp7.800.000.

### Alur integrasi
1. Booking dan PaymentObligation dibuat lebih dahulu dalam transaksi database internal.
2. Setelah commit, Outbox memicu pembuatan payment instruction melalui adapter Midtrans. Jangan memanggil Midtrans di dalam transaksi Booking.
3. Adapter mengirim reference internal yang unik, amount yang dihitung server, payment stage (`FULL`, `DEPOSIT`, `BALANCE`), expiry yang sesuai, dan metadata minimum yang tidak memuat NIK/PII peserta.
4. Simpan identifier transaksi/order Midtrans dan respons instruksi yang aman. Instruksi pembayaran ditampilkan pada halaman Booking di website NUN.
5. Status pembayaran hanya berubah setelah callback/webhook tervalidasi atau rekonsiliasi manual yang didukung bukti independen dari dashboard/rekening.
6. Webhook wajib memvalidasi signature/authenticity sesuai mekanisme Midtrans, memeriksa timestamp/status/order/amount/currency, menerapkan idempotency dan replay protection, serta mencocokkan PaymentObligation/PaymentInstruction internal.
7. Callback duplikat, out-of-order, terlambat, nominal tidak cocok, atau order yang sudah expired masuk rekonsiliasi/exception; webhook tidak boleh langsung mengubah Booking menjadi CONFIRMED tanpa validasi seluruh invariant internal.
8. Simpan raw provider payload hanya jika benar-benar diperlukan untuk audit/rekonsiliasi dan setelah redaksi field sensitif; jangan menyimpan credential atau PII peserta yang tidak diperlukan.

### Status dan rekonsiliasi
- Status provider dipetakan ke state internal melalui adapter; jangan menyamakan status mentah provider dengan status Booking atau PaymentObligation.
- DP tepat 50% yang berhasil diverifikasi mengonfirmasi Booking; FULL 100% juga mengonfirmasi Booking.
- Pelunasan BALANCE tetap berlaku sampai H-3. Instruksi BALANCE tidak mewarisi expiry 15 menit yang hanya berlaku untuk instruksi awal FULL/DEPOSIT.
- Pembayaran yang terjadi setelah expiry tidak mengaktifkan Booking kembali otomatis. Transaksi yang ambigu/terlambat masuk antrean rekonsiliasi Admin.
- Satu Booking tetap memiliki satu PaymentObligation agregat dan transaksi provider tidak dibuat per peserta. Setiap transaksi agregat yang terverifikasi dialokasikan ke peserta melalui ledger internal immutable berdasarkan price snapshot dan tahap pembayaran. Ledger ini menjadi dasar perhitungan paid-share, saldo, refund, dan forfeiture per peserta; bukan transaksi provider individual.

### Refund melalui Midtrans
- Refund otomatis hanya digunakan bila metode pembayaran dan transaksi sumber didukung oleh kemampuan refund Midtrans yang aktif pada akun merchant NUN.
- Jika metode tidak mendukung refund API atau provider mengharuskan proses merchant manual, Admin melakukan pengembalian dana melalui kanal yang sah dan mencatat payout reference, nominal, waktu, aktor, dan bukti REFUND_PROOF.
- Jangan menjanjikan seluruh metode pembayaran mendukung refund otomatis. Refund approval, provider refund request, payout attempt, dan payout sukses tetap merupakan fakta terpisah.
- Partial refund didukung sesuai policy Tigadewa. Satu Refund yang disetujui memiliki satu payout sukses; multiple successful payout untuk satu Refund tidak diaktifkan.

### Kriteria penerimaan integrasi
- Sandbox dapat membuat instruksi FULL, DEPOSIT, dan BALANCE dengan amount serta reference yang tepat.
- Webhook signature invalid, replay, duplicate, out-of-order, amount mismatch, currency mismatch, dan callback terlambat ditolak atau diarahkan ke exception yang dapat diaudit.
- Pembayaran hanya diakui satu kali dan tidak pernah berdasarkan redirect/browser response.
- Production activation memerlukan akun merchant NUN yang lolos verifikasi, metode yang aktif, secret provisioning, webhook URL terdaftar, dan pengujian end-to-end.
- Kegagalan Midtrans tidak boleh meninggalkan Booking/PaymentInstruction internal dalam state yang tidak dapat direkonsiliasi.
