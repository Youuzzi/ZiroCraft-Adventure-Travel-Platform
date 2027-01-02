# Operasional Runtime ZiroCraft Adventure Travel Platform

Dokumen induk ini memuat kontrak runtime aplikasi, integrasi, penyiapan awal, pencadangan/pemulihan, dan kesiapan pemasangan. Status implementasi aktual dan bukti pada setiap lingkungan hanya dicatat pada `ImplementationProgress.md`.

## Runtime Booking dan Checkout

> Spesifikasi kontrak runtime Booking V1. Dokumen ini mengoperasionalkan desain checkout dan identitas peserta tanpa menggantikan atau mengubah aturan bisnis, kontrak API, skema basis data, matriks otorisasi, aturan keamanan, atau pengujian penerimaan.

### 1. Tujuan dan otoritas

Dokumen ini menjabarkan rencana backend untuk checkout dan identitas peserta untuk checkout publik tanpa akun pelanggan, pengisian data peserta dan perlindungan NIK sebagai PII, pembuatan Booking, inisialisasi tahap pembayaran, dan konfirmasi Booking.

Urutan otoritas:

1. [Alur Booking dan Checkout](../business/BusinessRules.md) yang telah ditetapkan.
2. [Kontrak Data Identitas dan Checkout](../security/SecuritySpecification.md) hanya untuk batasan data sensitif; tidak ada unggahan KTP pada NUN V1.
3. [Kontrak API Booking dan Payment](../api/APIContracts.md).
4. [Skema Basis Data](../database/DatabaseSchema.md) dan [Model Domain](../domain/DomainModel.md).
5. [Matriks Otorisasi Backend](../security/SecuritySpecification.md), [Kontrak Integrasi Modul Backend](../architecture/SystemArchitecture.md), dan [Spesifikasi Pengujian Backend](../testing/TestingAndRelease.md).
6. Dokumen ini hanya mengatur urutan implementasi, batas komponen logis, perilaku operasional, dan keterlacakan.

Jika dokumen ini tampak bertentangan dengan sumber yang lebih tinggi, hentikan pekerjaan yang terdampak dan catat discrepancy. Jangan mengubah spesifikasi yang telah ditetapkan secara diam-diam.

### 2. Cakupan dan hal yang tidak dikerjakan

#### Termasuk

- Siklus hidup konteks checkout anonim untuk Open Trip dan Private Trip katalog publik yang sama-sama terikat pada Departure. PrivateTripRequest/Offer adalah legacy/deferred dan bukan target checkout V1.
- Pengumpulan data Booker dan peserta dalam satu sesi checkout website NUN.
- Input NIK sebagai teks yang terikat pada BookingParticipant; tidak ada unggahan foto KTP.
- Validasi server, kelayakan usia, enkripsi, masking, audit, idempotency, dan kontrol penyalahgunaan.
- Pembuatan Booking awal, PaymentObligation, dan `PublicBookingAccessGrant` secara atomik.
- Batas instruksi pembayaran Midtrans, callback/Get Status, penerimaan penerimaan pembayaran pengecualian, dan konfirmasi Booking setelah pembayaran diakui.
- Kelayakan peserta untuk manifest melalui pembacaan Booking terkonfirmasi dan CapacityAllocation; tidak ada port pencatatan kehadiran.
- Penerbitan/rotasi cookie akses Booker pasca-checkout, kedaluwarsa/pencabutan grant, pembersihan, percobaan ulang, dan rekonsiliasi.

#### Secara eksplisit tidak termasuk

- Akun pelanggan, password, OTP, konfirmasi mandiri peserta, participant intake token, pengiriman undangan/link, alur wali/minor, checkout WNA, KTP_BACK, formulir refund publik, hosted payment redirect, dan penulisan langsung Booking ke tabel Operations.
- Memilih vendor storage/scanner atau mengklaim adapter sudah tersedia.
- Subsystem attendance. Konfirmasi Booking hanya mengubah state Booking/pembayaran; manifest dibaca dari peserta Booking terkonfirmasi dan alokasi yang memenuhi syarat.
- Peluncuran produksi sebelum seluruh gerbang operasional dan keamanan disetujui.
- Implementasi runtime modul bisnis sebelum audit seluruh modul dengan pendekatan dokumen lebih dahulu selesai.

### 3. Batas modul runtime

Gunakan arsitektur NestJS modular monolith dan Prisma/PostgreSQL yang sudah dipilih. Batas berikut adalah tanggung jawab logis; nama dapat menyesuaikan konvensi repository tanpa mengubah perilaku.

| Batas logis              | Memiliki tanggung jawab                                                                                                                                                                           | Tidak boleh memiliki                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| PublicCheckout           | Pembuatan konteks, pengikatan cookie checkout, siklus hidup slot, masa berlaku konteks                                                                                                            | Identitas/akun pelanggan; akses Booking setelah checkout     |
| Booking                  | Pembuatan Open Trip, konversi penawaran Private Trip, snapshot Booking, penyimpanan data peserta, siklus hidup Booking, `PublicBookingAccessGrant`                                                | Detail internal penyedia pembayaran, tabel Operations        |
| ParticipantIntake        | Validasi kolom isian, normalisasi, kelayakan usia, versi intake                                                                                                                                   | Perubahan kebijakan dokumen identitas                        |
| Data identitas peserta   | Validasi NIK 16 digit, enkripsi, masking, dan pembacaan terbatas sesuai permission PII                                                                                                            | CMS MediaAsset                                               |
| Payment                  | PaymentObligation, instruksi Midtrans, callback/Get Status, PaymentTransaction dan PaymentException; `PaymentSubmission`/`PaymentVerification` hanya ekstensi generik yang tidak digunakan NUN V1 | Mutasi langsung status Booking melalui API publik            |
| Operations manifest read | Pembacaan manifest dari Booking dan CapacityAllocation                                                                                                                                            | Penulisan attendance atau registrasi peserta saat konfirmasi |
| Audit/Outbox             | Fakta audit yang hanya dapat ditambahkan dan pekerjaan asinkron yang tersimpan secara andal                                                                                                       | Keputusan otorisasi bisnis                                   |

Controller tetap sederhana: membaca DTO, menjalankan guard pada tingkat permintaan, memanggil use case aplikasi, dan memetakan kesalahan domain ke API error yang stabil. Domain/application service memiliki invariant dan transaksi. Repository memiliki kueri penyimpanan. Adapter penyedia mengimplementasikan port yang ditetapkan secara eksplisit.

#### 3.1 Akses Booker setelah checkout

`PublicCheckoutContext` selesai saat Booking commit dan tidak digunakan untuk membaca instruksi pembayaran. Booking membuat `PublicBookingAccessGrant` satu per Booking dalam transaksi yang sama. Backend mengirim token hanya melalui cookie host-only Secure/HttpOnly yang dibatasi path pada referensi Booking. Semua request ringkasan/pembayaran mengirim cookie otomatis melalui browser; JavaScript tidak membaca nilainya. `GET /public/bookings/{bookingReference}/payment-instructions` menerbitkan ulang `meta.csrfToken` yang terikat pada cookie Booking agar POST dapat dilanjutkan setelah refresh. Pemutaran ulang idempoten dengan isi yang sama dengan konteks checkout cookie yang masih valid merotasi grant dan mengirim ulang cookie tanpa membuat Booking baru. Tidak ada akun pelanggan, password, OTP, magic link, atau pemulihan publik. Jika cookie hilang, pelanggan menghubungi kanal resmi NUN.

### 4. Siklus hidup konteks checkout anonim

#### 4.1 Membuat context

Endpoint kanonis: `POST /public/checkout/contexts`.

- Terima tepat satu target bertipe `departureId` untuk Open Trip atau Private Trip katalog publik. privateTripOfferId bukan target checkout V1.
- Terima `participantCount` immutable dan jenis checkout.
- Validasi Departure, produk, PricePackage, publikasi, dan jendela pemesanan, dan participantCount untuk kedua jenis produk. grant Request/Offer tidak digunakan pada V1.
- Buat satu context dan tepat sebanyak `participantCount` slot peserta dalam satu transaksi.
- Ikat context pada satu target dan jumlah peserta. Perubahan salah satunya mengharuskan context lama dicabut/kedaluwarsa dan context baru dibuat.
- Simpan kredensial konteks yang tidak dapat ditebak hanya pada cookie host-only, Secure, HttpOnly. Jangan pernah mengembalikan secret cookie dalam JSON, URL, log, analytics, atau client storage.
- ID konteks dan ID slot adalah identifier, bukan kredensial. Open Trip dan Private Trip katalog publik menggunakan bootstrap yang hanya memeriksa origin; respons menetapkan cookie dan mengembalikan csrfToken no-store yang terikat pada cookie context. Mutasi berikutnya wajib pengikatan cookie + X-CSRF-Token kapabilitas yang sesuai + exact Origin/Referer.
- Terapkan pembatasan laju permintaan dan kontrol penyalahgunaan dengan kombinasi IP, context, dan target yang sesuai tanpa mencatat data identitas mentah.

#### 4.2 Status konteks

Gunakan siklus hidup dan batasan penyimpanan yang sudah ditentukan schema checkout dan identitas peserta. Aplikasi harus menolak context yang kedaluwarsa, dicabut, selesai, target tidak cocok, jumlah tidak cocok, atau cookie tidak cocok. Penyelesaian context hanya dapat terjadi satu kali dan timestamp ditentukan server. Context completed tidak dapat diikat ulang atau digunakan untuk Booking lain.

#### 4.3 Slot peserta

- Server menerbitkan ID slot yang tidak dapat ditebak; browser mempertahankan slot ID bersama status formulir peserta.
- Slot ID tetap stabil jika pengguna mengurutkan ulang kartu peserta.
- Setiap slot hanya dimiliki satu context. API harus menolak referensi unggahan lintas konteks atau lintas slot.
- Jumlah peserta yang dikirim harus tepat sama dengan jumlah tetap pada konteks. Jangan membuat isian sementara.

### 5. Pengumpulan dan validasi data peserta

#### 5.1 Booker

Kolom isian wajib: nama lengkap sesuai KTP, nomor WhatsApp, dan email. Normalisasi nomor telepon ke format baku sambil mempertahankan input yang terlihat pengguna bila berguna untuk koreksi. Validasi format email dan batas panjang. Pemeriksaan kontak tidak boleh dianggap sebagai verifikasi identitas.

#### 5.2 Setiap peserta

Kolom isian wajib V1:

- Nama lengkap sesuai KTP.
- Tanggal lahir.
- NIK sebagai teks (bukan angka JSON); tepat 16 digit dan mempertahankan angka nol di depan.
- Kode jenis kelamin `MALE` atau `FEMALE`; label Bahasa Indonesia hanya untuk tampilan.
- Nomor WhatsApp peserta yang dinormalisasi dan divalidasi sebagai kanal kontak peserta.
- Field alamat peserta selalu tersedia. Backend mewajibkannya hanya bila published Departure/TravelProduct snapshot memuat `participantRequirements.registeredAddressRequired=true`; jika false, field boleh tidak dikirim dan ciphertext disimpan NULL. Kebutuhan alamat dibaca dari snapshot server-side, bukan dari input client.
- Kode booking pendakian/izin resmi (opsional saat checkout; NUN mengurus registrasi/perizinan sesuai ketentuan destinasi dan Admin melengkapi kode setelah tersedia dengan audit trail).
- Tidak ada unggahan bukti identitas pada V1.
- Nama, hubungan, dan nomor telepon kontak darurat.
- Catatan kesehatan/alergi bila kontrak menandainya opsional.

Nama field DTO dan status wajib/opsional tetap mengikuti kontrak API kanonis dan schema. Jangan membuat field baru atau melonggarkan field wajib melalui dokumen ini.

NUN bertanggung jawab mengurus registrasi dan perizinan resmi sesuai ketentuan destinasi. Kode resmi tidak menjadi prasyarat pemesanan bila belum diterbitkan/tersedia saat checkout. Admin wajib melengkapi kode pada data peserta ketika sudah tersedia dan memastikan seluruh izin/persyaratan resmi telah dipenuhi sebelum Departure diberangkatkan. Kode yang belum tersedia tidak boleh dianggap sebagai izin yang sudah terpenuhi.

#### 5.3 Persyaratan kelayakan dan validasi

- Kelayakan V1 adalah WNI-only; jangan menambahkan field nationality/region/passport pada request V1.
- Usia minimum 17 tahun pada waktu checkout yang dihitung server. Gunakan waktu server yang menjadi acuan dan aturan zona waktu/tanggal tanpa jam yang telah ditentukan; jangan percaya perhitungan usia dari browser.
- Tolak data peserta yang tidak lengkap, format salah, di luar rentang, atau tidak konsisten sebelum transaksi Booking dibuka.
- Nilai gender harus sesuai daftar nilai CHECK basis data. Label UI tidak disimpan.
- Pengumpulan NIK/KTP bukan bukti bahwa kewarganegaraan telah diverifikasi. Jangan mengklaim adanya verifikasi otomatis.
- NUN mengelola informasi kebutuhan dan peraturan destinasi melalui konten/deskripsi Trip. Core tidak memverifikasi atau menegakkan aturan perizinan destinasi. Jangan mengubah kode gender secara diam-diam.

#### 5.4 Pernyataan persetujuan Booker

Wajibkan `bookerAttestationVersion: "NUN_WNI_GROUP_DATA_V1"` pada checkout setelah Booker menyetujui teks immutable yang menyatakan seluruh peserta WNI, kebenaran data rombongan, dan Privacy Notice yang ditampilkan. Server membuat timestamp dan menyimpan identifier versi; browser mengirim identifier versi yang ditetapkan kontrak, bukan timestamp atau teks bebas. Pernyataan tingkat Booker mencakup seluruh data rombongan; ini deklarasi, bukan verifikasi kewarganegaraan atau konfirmasi individual peserta.

### 6. Perlindungan data identitas tanpa unggahan dokumen

Checkout NUN V1 hanya menerima data identitas dalam bentuk field teks. Booker mengirim NIK peserta sebagai teks 16 digit; backend memvalidasi sebelum enkripsi lapisan aplikasi dan penyimpanan. Tidak ada foto/scan KTP, niat unggah identitas, unggahan sementara, pemindai identitas, klaim Restricted Evidence untuk KTP, atau record KTP_FRONT. NIK dimasking pada tampilan biasa, akses penuh dibatasi melalui permission dan kebutuhan tugas, setiap pembacaan sensitif diaudit, dan nilai lengkap tidak boleh masuk log, analitik, atau audit umum.

Restricted Evidence tetap merupakan domain generik yang terpisah untuk kebutuhan instalasi lain yang benar-benar memiliki bukti identitas atau dokumen terbatas. Kemampuan generik tersebut tidak diaktifkan oleh checkout NUN V1 dan tidak boleh menjadi prasyarat Booking.

### 7. Kasus penggunaan pembuatan Booking

#### 7.1 Open Trip dan Private Trip katalog publik

Endpoint kanonis: `POST /public/bookings`.

Sebelum transaksi:

1. Validasi kunci idempotensi dan bentuk permintaan.
2. Ambil context aktif dari cookie yang dilindungi; verifikasi target Departure dan jumlah peserta secara tepat.
3. Validasi product/Departure/package/Meeting Point/Add-on yang masih tersedia untuk dipesan secara publik. Untuk setiap Add-on terpilih, backend membaca pricing unit dan harga dari konfigurasi server, memvalidasi eligibility product/package/Departure serta kuantitas (PER_PARTICIPANT 0..participantCount; PER_BOOKING tepat 1; PER_UNIT/PER_GUIDE sesuai min/max Admin), dan menolak satuan/harga/total yang dikirim klien.
4. Validasi Booker dan seluruh field peserta; hitung usia di server.
5. Validasi NIK setiap peserta sebagai teks 16 digit; tidak ada unggahan atau verifikasi file identitas.
6. Validasi rencana pembayaran yang dipilih dan hitung nilai uang dengan aturan desimal/satuan terkecil mata uang yang aman terhadap mata uang.
7. Pastikan kebijakan refund yang resmi, berlaku, dan telah dipublikasikan tersedia sebelum checkout berbayar produksi diaktifkan. Jika tidak tersedia, blokir checkout berbayar production; jangan mengarang policy.

Dalam transaksi:

- Kunci resource mengikuti urutan lock kanonis pada desain checkout dan identitas peserta.
- Validasi ulang kapasitas, state Departure/product, input snapshot harga, status konteks, idempotency, dan kelayakan klaim bukti setelah lock diperoleh.
- Buat Booking berstatus `PENDING_PAYMENT`, snapshot/attestation Booker, tepat satu BookingParticipant per peserta yang dikirim, snapshot immutable product/package/Meeting Point/itinerary/price/terms/kebijakan refund, hanya Add-on yang dipilih (jika ada) beserta pricing unit, kuantitas, unit amount, currency, dan subtotal, CapacityAllocation/counter, satu PaymentObligation, BookingStatusHistory, AuditEvent, OutboxMessage, IdempotencyRecord, dan penyelesaian konteks satu kali.
- Jangan membuat record attendance saat checkout atau konfirmasi Booking.
- Simpan seluruh fakta basis data secara atomik.

#### 7.2 Penerimaan Private Trip Offer (legacy/deferred)

> Warisan/ditunda; tidak digunakan pada NUN V1. Private Trip katalog publik langsung masuk Booking menggunakan PricePackage/tier per peserta. Konsultasi tujuan khusus dilakukan di luar sistem. Jangan mengaktifkan Request/Offer conversion atau mengalokasikan kapasitas melalui Offer pada V1.

<!-- Legacy contract retained below for historical schema/reference only. -->

Endpoint kanonis: `POST /public/private-trip-offers/{offerCode}/accept`.

- Wajibkan `PublicPrivateTripRequestAccessGrant` penerima Offer yang valid, `X-CSRF-Token` yang terikat pada grant tersebut, exact Origin/Referer, dan konteks checkout yang terikat pada Offer yang sama. Token diambil dari create Request response atau `GET /public/private-trip-requests/current` no-store.
- Jumlah peserta wajib sama dengan jumlah immutable pada Offer.
- Gunakan validasi peserta, enkripsi/masking NIK, attestation Booker, pricing/payment-plan, dan jaminan idempotency yang sama seperti Open Trip. Tidak ada claim KTP CLEAN atau Restricted Evidence pada checkout NUN V1.
- Validasi Offer/Request/recipient/expiry, buat atau tetapkan Departure, buat Booking/peserta/snapshot/alokasi kapasitas GROUP/PaymentObligation, cabut Request grant, dan transisikan Offer/Request secara atomik. Tidak ada upload/claim identity evidence atau payment proof dari browser.
- Satu Request hanya boleh memiliki satu Offer yang diterima dan satu Offer hanya menghasilkan satu Booking. Transaksi gagal tidak boleh meninggalkan konversi parsial.

### 7.3 Pembayaran

#### 7.3.1 Booking snapshot, PaymentAttempt, dan Midtrans Snap

Konfigurasi backend Midtrans menggunakan `MIDTRANS_ENVIRONMENT` (`sandbox` atau `production`), `MIDTRANS_SERVER_KEY`, `MIDTRANS_SIGNATURE_SECRET_KEY`, `MIDTRANS_MERCHANT_ID`, dan `MIDTRANS_CLIENT_KEY`. `.env.example` hanya memuat nama serta nilai placeholder. Secret backend berasal dari secret manager/lingkungan deployment dan tidak dimasukkan ke database, log, bundle browser, atau backup database. `MIDTRANS_ENVIRONMENT=sandbox` memilih `https://app.sandbox.midtrans.com/snap/v1/transactions` dan `https://api.sandbox.midtrans.com`; production hanya dipilih secara eksplisit dengan environment `production`. Test otomatis memakai provider stub dan tidak membaca `.env` lokal. Jangan gunakan credential production untuk uji request atau transaksi.

- Booking transaction menyimpan BookingPriceSnapshot immutable dan PaymentObligation agregat dalam transaksi bisnis yang sama; PaymentObligation.amount_due harus sama dengan snapshot.grand_total.
- PaymentAttempt dibuat setelah Booking/obligation siap dibayar. Backend menghitung nominal dari snapshot/tahap pembayaran; client tidak dapat mengirim nominal otoritatif.
- Setiap PaymentAttempt mempunyai order_id unik. Upaya yang berstatus PENDING/UNKNOWN tidak boleh diduplikasi; percobaan ulang hanya setelah status sebelumnya terminal atau direkonsiliasi melalui Midtrans Get Status.
- Backend meminta transaksi Snap kepada Midtrans, menyimpan referensi/status/masa berlaku dan data tampilan yang diizinkan, lalu mengembalikan Snap token kepada frontend melalui respons no-store. Token hanya boleh diakses oleh grant Booking terkait; kredensial server tidak pernah masuk browser. Frontend hanya memuat Snap.js dari host resmi `app.sandbox.midtrans.com` atau `app.midtrans.com` sesuai `NEXT_PUBLIC_MIDTRANS_ENVIRONMENT`; `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` adalah satu-satunya key yang boleh masuk browser.
- Endpoint notifikasi menerima webhook HTTPS mesin-ke-mesin, memverifikasi signature serta seluruh identitas/nominal transaksi, lalu menyimpan peristiwa idempotensi dan menjalankan transisi PaymentAttempt/PaymentTransaction secara synchronous dalam satu transaksi database atomik sebelum ACK. Webhook duplikat tidak melakukan perubahan; status duplikat yang bertentangan/tidak berurutan memicu rekonsiliasi Get Status. Tidak diperlukan worker khusus untuk V1. Route runtime adalah exact `POST /api/v1/public/payments/midtrans/notifications`; hanya route/method tersebut dikecualikan dari Origin browser, dan signature/merchant invalid ditolak serta dicatat sebagai Security AuditEvent. Event identity mengikat `order_id + transaction_id + transaction_status + status_code`; transaction ID yang sama pada order berbeda dikarantina sebagai PaymentException, bukan PaymentTransaction kedua.
- PaymentTransaction hanya dibuat satu kali untuk stage yang cocok dan status sukses penyedia yang telah diakui. Ketidaksesuaian, pembayaran terlambat, keberhasilan duplikat, cancellation/reversal, atau event untuk Booking yang tidak eligible masuk PaymentException/reconciliation.
- Get Status dipakai untuk callback hilang, status ambigu, kedaluwarsa, atau tidak berurutan. Admin menjalankannya melalui `POST /admin/payments/attempts/{attemptId}/reconcile` dengan permission per-user `payment.attempt.reconcile`, reason 8–500 karakter, Idempotency-Key, dan AuditEvent; tidak membuat PaymentTransaction kedua dan seluruh perubahan status/exception memiliki audit serta correlation reference. Bila Get Status 404: UNKNOWN tanpa Snap token menjadi FAILED agar retry aman; UNKNOWN dengan token tersimpan dipulihkan menjadi PENDING; CREATING tanpa token baru ditutup menjadi FAILED setelah grace 30 detik (Snap create timeout 10 detik) dan 404 otoritatif. Status lain tidak diubah hanya karena 404.
- Belum adanya pilihan metode pembayaran pada Snap dapat menghasilkan HTTP 404 atau HTTP 200 dengan response body `status_code: "404"`; keduanya dipetakan sebagai status provider belum tersedia (`null`). Kode status lainnya atau response tidak valid gagal tertutup dan tidak boleh mengakui PaymentTransaction.
- Jangan simpan muatan mentah penyedia, Server Key, Signature Secret Key, atau Snap token di log. Runtime menyimpan hanya allowlisted `provider_display_data` (`snapToken`, `paymentType`, `transactionStatus`, `providerExpiresAt`); Snap token hanya dikembalikan ke Booker melalui `PublicBookingAccessGrant` dan `Cache-Control: private, no-store`. Saat attempt menjadi terminal, Snap token dihapus dari `provider_display_data` dan `IdempotencyRecord.response_snapshot`.

#### 7.3.2 Payment plan

- `FULL`: satu pembayaran penuh sesuai kebijakan pembayaran [Aturan Bisnis](../business/BusinessRules.md) §12.2.5.
- `DEPOSIT_AND_BALANCE`: satu pembayaran awal berupa DP tepat 50%, dihitung backend, lalu satu pembayaran akhir seluruh sisa kewajiban.
- Open Trip dan Private Trip katalog publik mendukung kedua pilihan.
- Tidak ada cicilan tahap ketiga.
- Backend menghitung ulang dan memvalidasi semua nominal; jangan mempercayai total dari client.
- Deadline pelunasan sisa kewajiban mengikuti [Aturan Bisnis](../business/BusinessRules.md) §12.2.9. Expiry transaksi provider untuk `FULL`/`DEPOSIT`/`BALANCE` mengikuti konfigurasi dan response Midtrans yang diverifikasi setelah merchant onboarding; tidak ada TTL lokal yang di-hardcode. Jika provider tidak memberikan expiry yang dapat diverifikasi, jangan mengarang tenggat lokal. Booking hanya menjadi EXPIRED setelah expiry provider dan status pembayaran direkonsiliasi; dana terlambat/ambigu tidak pernah mengaktifkan ulang Booking otomatis dan masuk rekonsiliasi.

#### 7.4 Expiry instruksi pembayaran dan rekonsiliasi pembayaran terlambat

- Expiry transaksi ditetapkan dari konfigurasi/response Midtrans yang benar-benar terverifikasi setelah merchant onboarding. Server menyimpan fakta expiry provider; browser hanya menampilkan `providerExpiresAt` bila tersedia dan tidak membuat countdown/deadline lokal pengganti.
- Terapkan perilaku yang sama untuk Open Trip dan Private Trip katalog publik, tanpa membedakan format perjalanan.
- Simpan expiry provider yang diverifikasi pada `PaymentAttempt.provider_expires_at` dan tampilkan sebagai `providerExpiresAt` bila tersedia pada response API payment-instructions. Kolom legacy `payment_instructions.valid_until` bukan sumber kebenaran expiry Midtrans. Nilai expiry berasal dari konfigurasi/response provider, bukan dihitung dengan TTL lokal.
- Instruksi `BALANCE` mengikuti expiry Midtrans yang dikonfigurasi dan diverifikasi dengan cara yang sama seperti instruksi awal. Business deadline pelunasan sesuai [Aturan Bisnis](../business/BusinessRules.md) §12.2.9 adalah aturan terpisah, bukan TTL transaksi provider.
- Saat callback Midtrans tervalidasi atau rekonsiliasi Get Status yang diotorisasi membuktikan transaksi telah expired, jalankan satu use case transaksional dengan urutan lock kanonis: ubah Booking `PENDING_PAYMENT` → `EXPIRED`, CapacityAllocation aktif `ACTIVE` → `RELEASED`, dan tandai PaymentAttempt terminal sesuai status provider yang terverifikasi; tidak ada PaymentAttempt payable aktif untuk stage tersebut. Status PaymentObligation tetap diturunkan dari PaymentTransaction yang diakui. Simpan transisi/outbox secara atomik dan buat callback/reconciliation race idempoten.
- Callback yang diterima setelah expiry provider tidak otomatis berarti pembayaran terlambat: bandingkan timestamp transaksi provider yang terautentikasi dengan `provider_expires_at` yang diverifikasi. Pembayaran yang terbukti berhasil sebelum expiry tidak diklasifikasikan terlambat hanya karena webhook tertunda; rekonsiliasi tetap memeriksa status provider dan state Booking/kapasitas saat ini. Jika expiry telah melepas kapasitas, tidak ada reaktivasi atau reacquisition otomatis; pemulihan hanya melalui keputusan Admin yang diaudit setelah pemeriksaan kapasitas. `transferredAt` dari pelanggan dan jam browser bukan bukti provider yang otoritatif.
- Untuk status callback yang hilang, ambigu, atau out-of-order, backend melakukan Get Status API dari server ke server dengan credential Midtrans dan mencocokkan merchant/lingkungan, order/transaction ID, amount, currency, serta status. Admin hanya dapat menjalankan rekonsiliasi terbatas bila diberi permission, reason, idempotency, dan audit; ini bukan verifikasi rutin atau penerimaan manual berdasarkan klaim pelanggan. Pemulihan kapasitas/Booking hanya melalui operasi terotorisasi dan tidak boleh menjual melebihi kapasitas. Jangan menjual melebihi kapasitas atau mengambil kapasitas secara otomatis.
- **Mekanisme V1 tanpa payment-expiry worker:** callback provider tervalidasi memicu pemeriksaan status dan transisi expiry bila provider mengonfirmasi expired. Jika callback tidak diterima atau status ambigu, Admin melakukan rekonsiliasi Get Status secara terotorisasi dan diaudit. Tidak ada scheduler/polling worker khusus untuk expiry Booking pada V1. Selama expiry belum dapat diverifikasi, Booking dan alokasi kapasitas tidak dilepas berdasarkan jam lokal; status tetap menunggu rekonsiliasi. Ini menghindari worker baru dan TTL buatan, dengan konsekuensi kapasitas dapat tertahan sampai callback atau rekonsiliasi Admin.
- Konfigurasikan expiry pada sisi Midtrans hanya sesuai kemampuan provider yang telah diverifikasi saat onboarding dan simpan nilai yang benar-benar dikembalikan provider. Jika provider tidak memberi expiry, backend tidak membuat TTL lokal; status tetap mengikuti fakta provider dan rekonsiliasi. Instruksi baru hanya boleh memakai expiry dari response/configuration provider yang sah, bukan tenggat lokal yang di-reset.
- Saat expiry, pembacaan payment-instructions mengembalikan `bookingStatus=EXPIRED` tanpa instruksi aktif; frontend mengikuti state tersebut dan tidak membuat status expiry lokal.

#### 7.5 Pemrosesan deadline forfeiture peserta H-3

Deadline H-3 adalah business deadline [Aturan Bisnis](../business/BusinessRules.md), bukan expiry transaksi provider. H-3 adalah hari terakhir pembayaran normal hingga 23.59 WIB; timestamp deadline assignment disimpan sebagai H-2 pukul 00.00 WIB Asia/Jakarta. V1 memerlukan processor terjadwal untuk menerapkan forfeiture setelah timestamp tersebut; processor berjalan sebagai workload in-process pada modular monolith dan tidak memerlukan service, database, atau control plane terpisah.

- Scheduler berjalan otomatis pada tanggal kalender H-7 dan H-3 Asia/Jakarta. Hanya peserta ACTIVE pada Booking CONFIRMED dengan payment plan DEPOSIT_AND_BALANCE, assignment/capacity aktif, nomor WhatsApp tersedia, dan remainingAmount > 0 yang masuk antrean. Deduplikasi Outbox berlaku per peserta + Departure + jendela H-7/H-3. Automation harus sudah ON sebelum awal hari kalender pengingat; jika baru diaktifkan pada atau setelah hari tersebut, pengingat yang terlewat tidak diblast. Jika OFF/tidak siap/gagal, Admin tetap dapat menindaklanjuti secara manual. Peserta tetap boleh melunasi sampai H-3 23.59 WIB.
- Processor hanya memilih Booking/participant yang telah melewati deadline H-3 (timestamp H-2 00.00 WIB Asia/Jakarta) menurut policy timezone dan database time yang ditetapkan [Aturan Bisnis](../business/BusinessRules.md), dengan `status=ACTIVE` dan `remainingAmount > 0`. Peserta yang telah lunas tidak disentuh.
- Untuk setiap peserta, transaksi mengikuti lock order [Model Domain](../domain/DomainModel.md) dan menghitung ulang paid-share/remainingAmount dari ledger; tidak mempercayai snapshot hasil query awal.
- Ubah peserta menjadi `FORFEITED` satu kali, keluarkan remainingAmount dari collectibleBalance, pertahankan fakta pembayaran agregat/ledger historis, dan lepaskan tepat satu slot peserta melalui Scheduling dalam transaksi yang sama.
- Sebelum forfeiture, processor merekonsiliasi PaymentAttempt BALANCE yang masih `CREATING`, `PENDING`, atau `UNKNOWN` melalui Get Status Midtrans tanpa menahan lock database saat provider dipanggil. Status `EXCEPTION` yang belum terselesaikan menunda forfeiture; `LATE_SUCCESS` yang telah membuktikan dana diterima setelah H-3 tidak mengaktifkan peserta dan tetap menjadi PaymentException untuk resolusi dana.
- Jika Get Status mengembalikan not-found (404) dan attempt BALANCE tidak memiliki provider_status maupun provider transaction reference, worker menutup attempt lokal sebagai CANCELLED setelah grace teknis rekonsiliasi provider 30 detik pasca-deadline H-3, dengan AuditEvent/Outbox atomik, lalu forfeiture dapat berjalan. Grace ini hanya memberi waktu propagasi webhook/status; bukan perpanjangan tenggat pembayaran peserta. Ini bukan klaim bahwa Midtrans mengirim status cancelled; ini penutupan instruksi lokal setelah tidak ada transaksi provider.
- Jika hasil provider tetap tidak tersedia/ambigu, worker fail-closed dan menunda peserta; tidak menyimpulkan gagal hanya dari timeout, callback yang hilang, atau browser state.
- PaymentException berstatus OPEN atau UNDER_REVIEW menunda forfeiture, kecuali exception late-receipt BALANCE yang sudah dipetakan ke attempt `LATE_SUCCESS`. Exception berstatus CLOSED/RETURNED sudah diselesaikan dan tidak lagi memblokir; attempt `EXCEPTION`/`LATE_SUCCESS` tanpa row PaymentException yang cocok tetap fail-closed sebagai inkonsistensi.
- Setelah lock Departure/Booking/participant assignment diperoleh, processor memastikan assignment ID/deadline version masih sama dengan candidate; perubahan reschedule membuat candidate stale dan harus dibaca ulang pada siklus berikutnya.
- H-3 hanya berlaku selama Departure masih `PUBLISHED`; status Departure diperiksa ulang setelah row lock. Departure yang sudah CANCELLED/ABORTED/COMPLETED atau status non-published tidak memicu forfeiture otomatis.
- Klaim H-3 dievaluasi per participant assignment/deadline version di bawah lock PaymentObligation untuk mencegah pembayaran BALANCE overlap; marker durable di-key oleh participant assignment ID dan due time. Reschedule ke assignment/deadline baru membuat evaluasi H-3 baru.
- Siklus hidup peserta, AuditEvent, dan OutboxMessage dicatat atomik. percobaan ulang/pelaksanaan bersamaan/pembatalan/verifikasi pembayaran harus idempoten dan menghasilkan satu state terminal; worker tidak boleh mengubah peserta lain dalam Booking yang sama.
- Job ini berbeda dari payment-expiry worker: tidak memeriksa atau mengarang expiry Midtrans dan tidak mengubah Booking menjadi EXPIRED. H-3 mengubah peserta menjadi FORFEITED dan melepas tepat satu slot peserta melalui Scheduling secara atomik. Assignment/membership peserta sasaran RELEASED; slot kembali ke kapasitas Departure semula. Slot tidak membuka booking window kembali setelah H-3.

Kriteria transaksi/lock order dimiliki [Model Domain](../domain/DomainModel.md); acceptance dan race tests dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md); status implementasi/evidence processor dicatat pada `ImplementationProgress.md`.

### 8. Batas konfirmasi pembayaran dan Booking

- Screenshot/receipt atau klaim pembayaran dari pelanggan bukan transaksi yang diakui dan tidak mengonfirmasi Booking. NUN V1 tidak menerima upload bukti pembayaran pelanggan.
- Hanya callback Midtrans yang signature/authenticity dan binding transaksinya tervalidasi, atau rekonsiliasi Admin atas dana nyata melalui dashboard/API provider yang diaudit, yang dapat menghasilkan fakta pembayaran untuk use case konfirmasi Booking.
- Pembayaran agregat Booking yang terverifikasi sesuai payment plan [Aturan Bisnis](../business/BusinessRules.md) memicu konfirmasi sesuai kontrak yang telah ditetapkan. Sistem mengalokasikan nominal transaksi agregat yang terverifikasi ke peserta melalui ledger internal yang dapat diaudit.
- Use case konfirmasi Booking memperbarui Booking dan fakta pembayaran dalam transaksi PostgreSQL yang sama. Use case ini tidak memanggil port pencatatan kehadiran Operations.
- Peserta pada Booking terkonfirmasi menjadi eligible untuk manifest Departure. Tidak ada attendance row dan Booking tidak menulis tabel Operations.
- Jika persistence Booking/pembayaran gagal, transaksi konfirmasi harus rollback. Tidak ada registrasi attendance Operations terpisah dalam transaksi ini.
- Verifikasi/konfirmasi provider bersifat idempoten. Callback terlambat/duplikat, underpayment, overpayment, amount/currency/stage mismatch, dan transaksi yang benar-benar terjadi setelah expiry mengikuti rekonsiliasi atau PaymentException; tidak boleh diam-diam mengonfirmasi Booking. `PaymentSubmission` hanya ekstensi generik pembayaran manual dan tidak digunakan pada NUN V1.

### 9. Perlindungan data, otorisasi, dan audit

- Enkripsi NIK, alamat KTP, dan catatan kesehatan/alergi pada application layer sebelum persistence. Gunakan desain managed key/envelope encryption dengan key identifier berversi; provider KMS/HSM dan custody kunci merupakan keputusan infrastruktur, bukan asumsi dokumen ini.
- Dekripsi hanya boleh dilakukan dalam use case terautentikasi dengan cakupan sempit. Jangan mengembalikan ciphertext, key identifier, atau nilai identitas lengkap melalui DTO biasa.
- Masking nilai sensitif secara default. Akses penuh terhadap NIK memerlukan permission PII terpisah, resource cakupan, reason, step-up sesuai ketentuan, dan audit immutable. Restricted Evidence generik hanya berlaku bila diaktifkan oleh policy instalasi lain; bukan bagian checkout NUN V1.
- Jangan menaruh NIK, alamat, catatan kesehatan, cookie, atau secret pada log, analytics, pesan error, atau metadata AuditEvent biasa.
- Checkout NUN V1 tidak menyediakan pencarian, metadata read, atau binary read Restricted Evidence. Bila subsistem generik tersebut diaktifkan oleh instalasi lain, ketiga permission harus dipisahkan.
- Terapkan Origin/CSRF, kebijakan cookie Secure/HttpOnly/SameSite sesuai kontrak keamanan API, rate limit, batas ukuran request, dan public error generik yang tidak membocorkan keberadaan peserta/identitas.
- Tetapkan prosedur operasional retensi, penghapusan, legal hold, enkripsi backup, dan rotasi kunci sebelum penggunaan production.

### 10. Kegagalan, retry, dan rekonsiliasi

| Kegagalan                                                                           | Hasil yang diwajibkan                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Peserta atau usia tidak valid                                                       | Tolak sebelum transaksi Booking; tidak ada record parsial                                                                                                                                                     |
| Context/slot/target binding salah                                                   | Tolak; tidak ada Booking atau participant write parsial. Checkout NUN V1 tidak membuat evidence claim                                                                                                         |
| Status transaksi Midtrans pending/deny/cancel/expire/unknown setelah Booking dibuat | Tidak mengubah Booking menjadi CONFIRMED atau PaymentObligation menjadi PAID; status diperiksa melalui callback/Get Status dan rekonsiliasi provider, bukan retry upload bukti pelanggan                      |
| Tenggat pembayaran Booking tercapai tanpa pembayaran terverifikasi                  | Expire percobaan, lepaskan kapasitas yang ditahan satu kali, dan tolak retry checkout yang sudah usang                                                                                                        |
| Callback provider tiba setelah deadline Booking                                     | Verifikasi timestamp provider terautentikasi; pembayaran tepat waktu dapat diterima secara idempoten, pembayaran yang benar-benar terlambat/ambigu masuk rekonsiliasi dan tidak mengaktifkan Booking otomatis |
| Idempotency key duplikat, payload sama                                              | Kembalikan hasil logis pertama                                                                                                                                                                                |
| Key sama, payload berbeda                                                           | Conflict deterministik                                                                                                                                                                                        |
| Kapasitas habis sebelum commit                                                      | Rollback; tidak ada Booking/evidence claim parsial                                                                                                                                                            |
| Storage/scanner tidak tersedia                                                      | Fail closed; pertahankan state retryable jika aman                                                                                                                                                            |
| Transaksi DB gagal                                                                  | Rollback seluruh fakta Booking; tidak ada attendance record                                                                                                                                                   |
| Persistence konfirmasi Booking gagal                                                | Rollback konfirmasi Booking dan fakta pembayaran bersama                                                                                                                                                      |
| Perlombaan cleanup dengan claim                                                     | Protokol reservasi row memilih satu pemenang; objek yang sudah di-claim/Legal Hold tidak dihapus                                                                                                              |
| Worker crash                                                                        | Retry Outbox dan rekonsiliasi; operasi idempoten                                                                                                                                                              |

Proses terjadwal/rekonsiliasi checkout dan identitas peserta: expire konteks checkout yang ditinggalkan, bersihkan context/slot teknis yang kedaluwarsa sesuai retensi, deteksi row yatim, dan rekonsiliasi delivery Outbox. Cleanup upload object, upload capability, dan scanner job untuk bukti payout Refund (`REFUND_PROOF`) serta lampiran Finance (`EXPENSE_ATTACHMENT`) mengikuti worker isolasi tujuan media; tidak ada siklus hidup unggahan bukti pembayaran pelanggan pada NUN V1. Setiap worker harus idempoten, dapat diamati, memiliki batas retry, dan dapat diaudit.

### 11. Kemampuan pemantauan dan panduan operasional

Catat correlation ID, referensi context/Booking, transisi state aman, jumlah retry, dan kode error provider-neutral. Jangan mencatat PII peserta atau identifier evidence mentah pada telemetry umum.

Runbook checkout dan identitas peserta harus mencakup: penyalahgunaan context, kunci enkripsi NIK tidak tersedia/rotasi, Outbox backlog, konflik kapasitas, webhook Midtrans tertunda/invalid, rekonsiliasi Get Status, PaymentException, serta kegagalan query/read manifest dan rollback transaksi Booking/Payment. Gangguan storage/scanner, upload macet, dan penghapusan asset ditangani melalui panduan operasional media isolasi tujuan media; Restricted Evidence generik bukan prasyarat checkout NUN V1. Threshold alert dan kepemilikan on-call harus ditetapkan sebelum production.

### 12. Kepemilikan ketergantungan implementasi

Urutan pekerjaan, dependency implementasi, status modul, blocker, dan bukti eksekusi dicatat pada [Progress Implementasi](../implementation/ImplementationProgress.md). Runtime prerequisites dan deployment procedure dimiliki dokumen ini; acceptance/skenario pengujian dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md). Bagian ini tidak menyimpan checklist atau snapshot progres.

### 13. Masukan Owner dan batas pemasangan

Kebijakan WNI-only, identitas peserta, pengaturan alamat operasional per Trip, refund, reschedule, tenggat pelunasan, retensi, dan kanal dukungan pelanggan dimiliki [Aturan Bisnis](../business/BusinessRules.md). Informasi perizinan dan persyaratan destinasi disiapkan serta disampaikan NUN melalui deskripsi Trip; Core tidak mengelola daftar atau verifikasi peraturan destinasi.

Secrets, provider onboarding, network/proxy, storage/scanner, backup, pemantauan, dan go-live procedure dimiliki [Kesiapan Operasional dan Deployment](#kesiapan-operasional-dan-deployment). Urutan pekerjaan, dependency implementasi, status, blocker, dan bukti aktual hanya dicatat pada [Progress Implementasi](../implementation/ImplementationProgress.md).

### 14. Pemilik kriteria penerimaan

skenario pengujian, skenario positif/negatif, pemeriksaan konkurensi, penerimaan keamanan, dan gerbang rilis dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md). Status hasil eksekusi, exact SHA, environment, dan tanggal verifikasi dicatat pada [Progress Implementasi](../implementation/ImplementationProgress.md).

### 15. Dokumen terkait

- [Desain checkout dan identitas peserta V1](./RuntimeOperations.md)
- [Kontrak Restricted Evidence dan Unggahan Checkout](../security/SecuritySpecification.md)
- [Kontrak API Booking dan Payment](../api/APIContracts.md)
- [Matriks Otorisasi Backend](../security/SecuritySpecification.md)
- [Kontrak Integrasi Modul Backend](../architecture/SystemArchitecture.md)
- [Spesifikasi Pengujian Backend](../testing/TestingAndRelease.md)
- [Register Keputusan Klien](../business/BusinessRules.md)
- [Keterlacakan Kebutuhan dan Pengujian checkout dan identitas peserta / isolasi tujuan media](../testing/TestingAndRelease.md)

## Runtime CMS dan Publikasi Konten

> Cakupan kontrak: CMS V1 mengatur Page runtime dengan template tetap, Team Directory Admin/Public, Media Library CMS/Catalog, preview privat, revisioning, dan publication. SiteConfiguration, navigation, FAQ, serta Gallery management memiliki kontrak dan acceptance tersendiri; keberadaan kontrak tidak dengan sendirinya membuktikan seluruh workflow atau UI tersedia.

### 1. Tujuan dan keputusan arsitektur

CMS V1 adalah pengelolaan konten terstruktur untuk website operator perjalanan. CMS menyediakan form, validasi, revisioning, preview, publication, media workflow, dan proyeksi baca publik. CMS **bukan page builder**.

- Layout, komponen, urutan section, dan desain halaman ditentukan oleh template frontend/backend yang dikontrol ZiroCraft.
- Admin mengisi field yang diizinkan, mengaktifkan/menonaktifkan konten, dan mengurutkan item berulang yang memang didefinisikan sebagai daftar (misalnya item navigasi atau galeri).
- Admin tidak dapat membuat komponen baru, memindahkan bagian halaman, mengubah tata letak secara bebas, memasukkan HTML/CSS/JS sembarang, atau membuat halaman dengan cara seret dan lepas.
- Setiap klien memiliki deployment/database terpisah. SiteConfiguration code PRIMARY adalah singleton per deployment, bukan shared multi-tenant site registry.
- Situs publik hanya membaca snapshot yang telah diterbitkan. Draft, preview, PII, bukti pembayaran, file privat/terbatas, dan internal notes tidak pernah keluar melalui API CMS publik.

**Review dan publikasi TravelProduct:** Preview adalah halaman privat no-store. Setelah pemeriksaan halaman penuh, pengguna melakukan konfirmasi Review eksplisit; backend mengunci produk, memastikan revision masih current DRAFT, menyimpan reviewer/waktu secara append-only, dan mencatat AuditEvent dalam satu transaksi. Perubahan draft membentuk revision baru tanpa bukti Review; publish hanya boleh memakai bukti pada revision terbaru yang sama.\n\n#### 1.1 Batas CMS Page vs Catalog TravelProduct

| Halaman publik                                      | Aggregate owner                                     | Template                           | Dibuat melalui                   |
| --------------------------------------------------- | --------------------------------------------------- | ---------------------------------- | -------------------------------- |
| Home, About, Contact, policy/static page            | Page / PageRevision (CMS)                           | template halaman CMS yang tetap    | CMS CreatePageDraft              |
| Detail Open Trip / Private Trip / travel product    | TravelProduct / TravelProductRevision (Catalog)     | Fixed travel-product template      | Catalog CreateTravelProduct      |
| Header, footer, navigation, FAQ global, SEO default | SiteConfiguration / SiteConfigurationRevision (CMS) | skema konfigurasi situs yang tetap | CMS UpdateSiteConfigurationDraft |

Tombol + untuk membuat konten statis membuat Page. Tombol + untuk membuat halaman Open Trip harus membuat TravelProduct melalui Catalog. UI boleh menyediakan shortcut yang terasa seperti satu content workspace, tetapi backend tidak boleh membuat Page kedua untuk produk perjalanan. Satu detail trip = satu TravelProduct owner, satu public product route, satu sumber revision.

CMS tidak boleh menulis TravelProduct, TravelProductRevision, package, inclusion, Meeting Point, itinerary, atau pricing tables. CMS dapat menggunakan Catalog public-read interface untuk menampilkan pilihan produk pada homepage, tetapi tidak mengambil alih ownership Catalog.

### 2. Model konten dan kontrak skema

#### 2.1 Model Prisma yang sudah tersedia

| Model                                | Tanggung jawab                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page                                 | Identitas/routing static page: slug, template key, status, draft/revisi yang telah diterbitkan pointers                                                                                                                                                                                                                                                                |
| PageRevision                         | Snapshot konten dan siklus hidup revisi                                                                                                                                                                                                                                                                                                                                |
| SiteConfiguration                    | Singleton konfigurasi global website dan revision pointers                                                                                                                                                                                                                                                                                                             |
| SiteConfigurationRevision            | Snapshot header/footer, navigation, FAQ, global SEO/default metadata                                                                                                                                                                                                                                                                                                   |
| PageRevisionMedia                    | Media associations milik satu Page revision                                                                                                                                                                                                                                                                                                                            |
| SiteConfigurationRevisionMedia       | Media associations milik satu SiteConfiguration revision                                                                                                                                                                                                                                                                                                               |
| FaqItem                              | Mutable source/editing record; bukan public source langsung                                                                                                                                                                                                                                                                                                            |
| NavigationMenu, NavigationItem       | Mutable source/editing records; bukan public source langsung                                                                                                                                                                                                                                                                                                           |
| GalleryAlbum, GalleryItem            | Source/editing records; tidak punya standalone immutable publication owner                                                                                                                                                                                                                                                                                             |
| MediaAsset                           | metadata berkas yang dimiliki Media, kunci penyimpanan yang tidak mengungkap lokasi asli, immutable server-assigned purpose, visibility, scan state, siklus hidup versi objek serta penyajian/penghapusan; CMS consumes it through Media application ports; isolasi tujuan media purpose schema and association guards are defined by the kontrak Isolasi Tujuan Media |
| TravelProduct, TravelProductRevision | Catalog-owned product identity dan content snapshot                                                                                                                                                                                                                                                                                                                    |
| TravelProductRevisionReview          | Bukti Review append-only per revision; bukan status global produk dan tidak diwariskan ke revision baru                                                                                                                                                                                                                                                                |
| TravelProductRevisionMedia           | Media associations milik satu product revision                                                                                                                                                                                                                                                                                                                         |
| ProductMedia                         | Mutable Catalog editing relation; bukan public source langsung                                                                                                                                                                                                                                                                                                         |

Tidak ada PageSection table. Struktur section/field static page berada dalam PageRevision.content_snapshot JSON yang tervalidasi oleh fixed template registry. Jangan menambahkan section table atau page builder tanpa keputusan arsitektur baru.

#### 2.2 Content snapshot envelope

Page.template_key adalah template key canonical. PageRevision.content_snapshot wajib memakai envelope berversi dengan bentuk konseptual:

- schemaVersion: versi envelope JSON.
- templateVersion: versi template renderer.
- content: field terstruktur yang didefinisikan template.
- mediaSlots: usage-role/slot key, bukan storage URL atau storage_key.
- seo: title, description, canonicalPath, robots, dan field SEO allowlist.

Contoh content object:

    {
      "schemaVersion": 1,
      "templateVersion": 1,
      "content": {
        "hero": {
          "title": "string",
          "subtitle": "string",
          "body": "restricted-rich-text"
        },
        "sections": {
          "story": { "heading": "string", "body": "restricted-rich-text" },
          "highlights": [
            { "title": "string", "description": "string" }
          ]
        }
      },
      "mediaSlots": {
        "heroImage": "HERO",
        "gallery": "GALLERY_IMAGE"
      },
      "seo": {
        "title": "string",
        "description": "string",
        "canonicalPath": "/about",
        "robots": "index,follow"
      }
    }

Ketentuan:

- Page.template_key menentukan keluarga template dan harus allowlisted.
- mediaSlots hanya menyimpan role/slot names. Asset ID dan metadata media disimpan di PageRevisionMedia, SiteConfigurationRevisionMedia, atau TravelProductRevisionMedia; association table adalah canonical binary reference.
- SEO canonicalPath harus berasal dari route owner, bukan arbitrary external URL.
- JSON tidak boleh memuat arbitrary script, CSS, iframe, embed, event handler, atau raw executable HTML.
- Setiap template memiliki schema khusus, field required, panjang maksimum, batas jumlah item, dan daftar izin role media.

#### 2.3 Template Registry

CmsTemplateRegistry adalah code-owned registry, bukan tabel yang dapat diedit Admin.

Registry mendefinisikan:

- templateKey, templateVersion, schemaVersion;
- DTO/schema validator;
- required/optional fields, type, max length, sanitization rules;
- fixed section keys dan urutan render;
- repeatable list definitions, maximum item count, dan apakah sorting diizinkan;
- allowed media roles dan visibility requirement;
- SEO fields;
- pemetaan perender pratinjau/perender publik.

V1 static template keys ditetapkan dalam source code: HOME, ABOUT, CONTACT, POLICY, dan TEAM_DIRECTORY. TEAM_DIRECTORY adalah template tetap untuk heading/intro/teamSummary editorial; profile cards diisi dari public TeamMemberProfile query terpisah, bukan ID profil dalam PageRevision.content_snapshot. Tidak ada template editor di Admin.

Skema TEAM_DIRECTORY V1: `content.title` adalah string wajib; `content.intro` adalah string opsional; `content.teamSummary` opsional berisi `totalMembers` (integer non-negatif), `totalTrips` (integer non-negatif), dan `averageRating` (number 0–5). Nilai statistik editorial, tidak dihitung dari transaksi. Template renderer mengisi fixed profile-list slot dari `GET /public/team-members`; PageRevision tidak menyimpan profile IDs.

TravelProduct detail menggunakan Catalog-owned travel-product template registry. CMS tidak mendefinisikan ulang template produk.

#### 2.4 Version compatibility

- Revisi terbit yang lama tetap ditampilkan dengan templateVersion yang tersimpan di snapshot.
- Runtime mempertahankan perender untuk setiap versi yang masih dirujuk oleh revisi yang telah diterbitkan.
- Perubahan template yang mengubah bentuk data menghasilkan versi baru dan revisi draf baru; tidak boleh mengubah interpretasi published snapshot diam-diam.
- Template version lama baru boleh dipensiunkan setelah semua owner terkait dimigrasikan dan compatibility test lulus.
- Template/schema registry tidak boleh mengambil field name atau renderer dari user-provided JSON.

#### 2.5 Profil Tim dan Pemandu

CMS memiliki aggregate terstruktur `TeamMemberProfile` untuk direktori publik tim/pemandu. Aggregate ini memiliki `TeamMemberProfileRevision` dan `TeamMemberProfileRevisionMedia` tersendiri; bukan Page generic, bukan `CrewProfile` operasional, dan bukan User/Role Identity. Team Directory Admin/Public mengikuti siklus hidup profil, revision, media association, publication, audit, Outbox, dan proyeksi baca publik yang didefinisikan pada bagian ini.

Runtime Page V1 menggunakan template HOME, ABOUT, CONTACT, POLICY, dan TEAM_DIRECTORY yang dikelola melalui kode. HOME memakai hero wajib, story opsional, dan highlights opsional (maksimal 8); ABOUT memakai hero dan story wajib serta highlights opsional; CONTACT memakai title dan intro opsional; POLICY memakai title, intro opsional, serta 1–30 section berurutan; TEAM_DIRECTORY mempertahankan title, intro opsional, dan `teamSummary` editorial. Semua field memiliki allowlist, batas panjang, dan penolakan markup. Kanal kontak resmi tidak diduplikasi di CONTACT Page karena owner datanya adalah SiteConfiguration.

Page media slots menggunakan allowlist HERO, SECTION_IMAGE, GALLERY_IMAGE, dan OG_IMAGE. Asset, urutan, alt text, serta caption disimpan pada PageRevisionMedia. Snapshot hanya menyimpan nama slot dan role; update draft membuat asosiasi pada revision baru dan mempertahankan asosiasi revision sumber bila field `mediaAssociations` tidak dikirim. Publish memvalidasi seluruh asset CMS_CONTENT, CLEAN, PUBLIC, latch delivery kosong, pinned object version, dan varian aman yang sesuai. Public projection menyelesaikan URL melalui MediaDeliveryService. Rename slug menggunakan SlugRedirect secara atomik, termasuk redirect permanen dan perataan redirect lama. PageRevisionMedia tidak digunakan untuk template TEAM_DIRECTORY karena gambar kartu profil dimiliki TeamMemberProfile.

Bootstrap Owner dan penegakan MFA mengikuti kontrak Identity/Security dan prosedur pemasangan terkait. Permission efektif role OWNER tidak boleh diberikan sebelum MFA TOTP aktif dan terverifikasi; bootstrap Owner tetap merupakan prosedur deployment satu kali. UI Admin/public, assignment role melalui provisioning, serta E2E/provider staging mengikuti kontrak Frontend, Security, dan Testing. Heading/intro/teamSummary tetap menjadi tanggung jawab PageRevision dan tidak boleh dipindahkan ke TeamMemberProfile. Kontak WhatsApp diambil dari SiteConfiguration kontak resmi. CTA hanya membuka WhatsApp dan tidak memulai Booking/PrivateTripRequest.

### 3. Siklus hidup revisi dan batas transaksi

#### 3.1 Siklus hidup TeamMemberProfile

TeamMemberProfile tidak memakai enum status Page. Aggregate memakai `ACTIVE`, `INACTIVE`, `ARCHIVED`; revision memakai `DRAFT`, `PUBLISHED`, `SUPERSEDED`, `DISCARDED`. Publish draft memvalidasi penunjuk draf yang diharapkan, seluruh field dan media, lalu mengaktifkan aggregate serta mengganti pointer secara atomik. Re-activate INACTIVE dapat menunjuk kembali revisi yang telah diterbitkan yang sama dengan expected pointer; unpublish mengubah aggregate menjadi INACTIVE dan mempertahankan penunjuk revisi terbit; ARCHIVED terminal V1. Kueri publik hanya membaca aggregate ACTIVE + pointer published yang konsisten.

Preview memakai revision ID eksplisit, permission `cms.team_member.preview`, owner/revision cakupan, sesi valid, dan `Cache-Control: no-store`. Permission `cms.team_member.read` tidak memberikan preview secara implisit.

TeamMemberProfileRevisionMedia menerima hanya asset CMS_CONTENT dari database instalasi yang sama dan berstatus CLEAN saat attach. PRIVATE boleh terkait draft; sebelum publish, owner media manager harus menyetujui MakeMediaPublic. Public delivery memerlukan CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`, pemilik berstatus ACTIVE, penunjuk revisi terbit yang menunjuk revision pemilik media, dan role yang valid.

#### 3.2 Siklus hidup Page

Status pemilik data: DRAFT, PUBLISHED, UNPUBLISHED.  
Status revisi: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.

Aturan:

- Page baru membuat satu Page dan satu PageRevision(DRAFT) dalam satu transaksi.
- Hanya satu revision DRAFT aktif per Page (partial unique index sudah menjadi schema contract).
- current_draft_revision_id dan published_revision_id harus menunjuk revision milik Page yang sama.
- Owner PUBLISHED/UNPUBLISHED harus mempertahankan published_revision_id.
- Owner DRAFT belum memiliki penunjuk revisi terbit.
- Published/SUPERSEDED revision immutable.
- Edit published page membuat revisi draf baru dengan snapshot awal hasil copy dari revisi yang telah diterbitkan; tidak menulis ulang revisi yang telah diterbitkan.
- Pembaruan draf menggunakan expectedRevisionId/pengendalian perubahan bersamaan secara optimistis. Penyimpanan membuat revision draf baru dan menandai draft lama DISCARDED atau SUPERSEDED; partial unique memastikan hanya satu draft aktif.
- Preview membaca revision ID eksplisit, memerlukan permission, mengirim Cache-Control: no-store, dan tidak memakai public cache.
- Unpublish mengubah status pemilik menjadi UNPUBLISHED, mempertahankan published_revision_id dan riwayat revision. Public endpoint tidak mengirim konten owner UNPUBLISHED.
- Re-publish memerlukan revisi draf baru atau explicit publish operation yang lolos expected-revision check.

#### 3.3 Transaksi PublishPageRevision

1. Lock Page owner (FOR UPDATE).
2. Validasi expectedRevisionId sama dengan current_draft_revision_id.
3. Lock revisi draf dan validasi owner ID, state DRAFT, schema version, template version, field wajib, slug, SEO, dan media associations.
4. Lock seluruh MediaAsset yang direferensikan dalam urutan ID stabil, lalu validasi CMS_CONTENT + CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` dan association cakupan/usage role. Asset PRIVATE/blocked harus lebih dahulu melalui `POST /admin/cms/media/{mediaAssetId}/make-public`; command tersebut memerlukan cms.media.manage + fresh step-up + reason + expectedUpdatedAt + Idempotency-Key, mengunci asset, dan mengaudit promosi/clear latch. Lock ini disinkronkan dengan transaksi scanner agar publish tidak lolos berdasarkan scan state usang.
5. Ubah revision published sebelumnya dari PUBLISHED menjadi SUPERSEDED.
6. Ubah revisi draf menjadi PUBLISHED dan set published_at.
7. Set published_revision_id ke revision baru, kosongkan current_draft_revision_id, dan set Page menjadi PUBLISHED.
8. Insert AuditEvent dan OutboxMessage `cms.content.published.v1` dalam transaksi yang sama.
9. Commit. Outbox menerbitkan event setelah commit; pada mode lokal proyeksi publik membaca penunjuk revisi terbit terkini dari PostgreSQL dan memakai `no-store`, sehingga tidak membutuhkan cache invalidation worker. External cache invalidation/search-index refresh hanya berjalan bila adapter/provider terkait memang diaktifkan.

#### 3.3.1 Transaksi PublishTeamMemberProfileRevision

1. Lock TeamMemberProfile aggregate (FOR UPDATE); validasi cakupan instalasi dan expectedRevisionId terhadap current draft pointer.
2. Lock revisi draf dan validasi owner ID, state DRAFT, schema/daftar izin field, slug, kategori, statistik editorial, kredensial, serta batas media association.
3. Lock semua MediaAsset yang dirujuk dalam urutan ID stabil. Validasi database instalasi yang sama, purpose CMS_CONTENT, scan CLEAN, visibility PUBLIC, `public_delivery_blocked_at IS NULL`, usageRole allowlist, maksimal satu PORTRAIT, dan association benar-benar milik revision tersebut. Asset PRIVATE/blocked harus lebih dahulu disetujui melalui MakeMediaPublic; re-activation memakai endpoint yang sama dengan expectedPublishedRevisionId dan tetap mengaudit.
4. Ubah revision published sebelumnya menjadi SUPERSEDED; promosikan draft menjadi PUBLISHED; set penunjuk revisi terbit ke revision baru, kosongkan draft pointer, dan ubah aggregate menjadi ACTIVE.
5. Insert AuditEvent dan OutboxMessage cms.team_member.published.v1 dalam transaksi yang sama; kegagalan salah satunya me-rollback seluruh perubahan.
6. Untuk re-activate, lock aggregate dan revisi yang telah diterbitkan yang ditunjuk; validasi expectedPublishedRevisionId sama dengan pointer saat ini, status INACTIVE, status revision PUBLISHED, dan validasi ulang seluruh media dengan syarat yang sama. Ubah aggregate menjadi ACTIVE dan kirim event lifecycle Team tanpa membuat revision baru.
7. Unpublish mengubah ACTIVE menjadi INACTIVE dengan expectedPublishedRevisionId; mempertahankan penunjuk revisi terbit/revision dan mengirim cms.team_member.unpublished.v1 secara atomik dengan AuditEvent.
8. Archive mengubah aggregate menjadi ARCHIVED secara terminal dengan expected version/reason, mempertahankan revision/history, dan mengirim cms.team_member.archived.v1. Reorder mengubah sortOrder aggregate secara idempoten dan mengirim cms.team_member.reordered.v1.
9. Semua consumer Outbox bersifat idempoten. Lookup publik memeriksa status ACTIVE dan penunjuk revisi terbit; unpublish/archive tidak boleh bergantung hanya pada cache invalidation untuk menolak akses.

#### 3.3.2 Aturan bersama untuk persaingan status pemindaian dan cache

Transaksi scanner mengunci MediaAsset yang sama sebelum mengubah scan state dan menulis event Outbox dalam transaksi yang sama. Jika asset dengan visibility PUBLIC atau revisi yang telah diterbitkan association berubah menjadi REJECTED atau QUARANTINED, scanner menetapkan `public_delivery_blocked_at` dan memperbarui `updated_at` secara atomik; MediaDeliveryService langsung menolak delivery berdasarkan state sumber/latch. Pada mode lokal pemeriksaan PostgreSQL per request + `no-store` membuat penolakan berlaku tanpa cache purge; consumer cache invalidation hanya diperlukan pada mode provider yang memakai cache eksternal. CLEAN hasil re-scan tidak menghapus latch; owner harus mengotorisasi ulang melalui MakeMediaPublic setelah policy dan association checks. Kegagalan consumer tidak boleh membuat asset yang tidak CLEAN dapat diakses.

#### 3.4 SiteConfiguration publication

SiteConfiguration memiliki code PRIMARY dan satu published snapshot per installation.

- NavigationMenu/NavigationItem dan FaqItem adalah mutable editing records.
- Perubahan source record tidak mengubah situs publik secara langsung.
- SiteConfigurationRevision.content_snapshot membekukan header/footer, `headerNavigation`, nullable `headerCta`, `footerNavigation`, FAQ list, global SEO/default metadata, dan kontak/sosial publik. Allowlist V1: `contact.whatsappNumber` (E.164), `contact.email` (normalized email), `social.instagramUrl` (HTTPS instagram.com/www.instagram.com), dan `social.tiktokUrl` (HTTPS tiktok.com/www.tiktok.com); seluruh field boleh null bila kanal tidak digunakan. Tolak URL dengan credential, port non-default, scheme selain HTTPS, host tidak sesuai, atau redirect URL yang tidak canonical. Nilai hanya berubah melalui draft + publish.
- Publish SiteConfiguration memvalidasi daftar navigation datar (item/order unik per menu dan target type allowlist), FAQ content, media roles, global schema, format WhatsApp/email, dan allowlist host sosial. Media pada revision harus sudah CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`; PRIVATE/blocked asset lebih dahulu melalui MakeMediaPublic dengan `cms.media.manage`.
- Publish mengganti snapshot global secara atomik. GET /public/site publik hanya membaca published_revision_id. Kegagalan validasi fatal tidak mengubah pointer/snapshot published sebelumnya.
- Draft navigation/FAQ tidak boleh bocor ke public response sebelum SiteConfiguration publish.
- Target Page pada navigation item harus published agar ditampilkan. Bila Page menjadi draft/unpublished/deleted setelah item dibuat, item tetap tersimpan di CMS, diberi warning kepada Owner, dan dihilangkan dari proyeksi publik; item tidak dihapus otomatis. Page public lookup yang tidak memiliki revisi yang telah diterbitkan atau redirect eksplisit yang valid menghasilkan HTTP 404.
- Invalid target item yang dapat diisolasi tidak membatalkan publikasi konten valid lainnya; kesalahan schema, media readiness, revision concurrency, atau invariant snapshot fatal membatalkan seluruh publish.
- Nilai SEO global adalah default website. Bila Page atau resource Catalog menyediakan metadata khusus pada published owner snapshot, metadata tersebut mengungguli default; bila tidak tersedia, gunakan default global. Public runtime tidak membaca metadata dari draft. Bentuk field dan support masing-masing resource tetap mengikuti API/schema owner dan belum lengkap untuk Catalog/Destination.

#### Provisioning menu awal

Saat instalasi/bootstrap, jika SiteConfiguration PRIMARY belum ada, sistem membuat SiteConfiguration, tepat satu Header Menu (`code=HEADER`), satu Footer Menu (`code=FOOTER`), dan seluruh starter items berikut dalam satu transaksi atomik. Header starter labels: Beranda, Tentang Kami, Paket Trip, FAQ, Kontak. Footer starter labels: Kebijakan Privasi, Syarat & Ketentuan, Kebijakan Refund, Kontak. Starter items adalah nilai awal yang dapat diedit Owner; target internal hanya ditampilkan bila Page tujuan telah published.

Jika SiteConfiguration PRIMARY sudah ada, provisioning langsung no-op. Tidak ada reseed, repair, re-add default item yang dihapus Owner, update label/target/order/status, atau penghapusan item. Dengan demikian retry tidak mengembalikan data ke default. Setelah provisioning pertama, CMS menjadi sumber kebenaran. Menu dikelola Owner secara independen; perubahan source hanya menjadi public melalui SiteConfiguration draft/preview/publish snapshot.

#### 3.4.1 Kontak resmi dan tautan sosial

- Kontak publik berasal dari SiteConfigurationRevision published, bukan environment variable yang ditampilkan sebagai konten, profile draft, atau field per anggota tim.
- WhatsApp disimpan E.164; email dinormalisasi; URL Instagram/TikTok hanya HTTPS dan host platform allowlist. Nilai kosong menghasilkan tidak ada link, bukan fallback ke akun pribadi.
- Frontend hanya merender URL kanonis dari `GET /public/site`; jangan menyusun link dari handle mentah atau menerima URL dari query pengunjung.
- Perubahan draft tidak mengubah website sampai publish. Publish memicu `cms.content.published.v1`; public read lokal menggunakan penunjuk revisi terbit PostgreSQL dan `no-store`, sedangkan invalidasi header/footer/contact/social serta CTA Team Directory hanya dijalankan melalui consumer provider/cache mode bila mode tersebut diaktifkan.

#### 3.5 Slug dan routing

- Slug Page adalah routing identity; lowercase normalization dan unique expression index harus ditegakkan.
- Rename slug adalah explicit operation dengan SlugRedirect (old slug → Page owner/current slug) dalam transaksi yang sama.
- Edit content draft tidak boleh otomatis mengubah slug.
- Pencarian publik pada slug lama mengembalikan pengalihan sesuai kontrak; rangkaian/siklus pengalihan harus ditolak.
- Product slug adalah milik Catalog; CMS tidak membuat redirect product sendiri.

### 4. Integrasi CMS dengan runtime Media

#### 4.1 Kepemilikan dan batas modul

MediaModule memiliki MediaAsset/MediaAssetUploadIntent, upload-intent lifecycle, pinned object-version verification, scan state/provenance, MediaStoragePort, MediaDeliveryService, MakeMediaPublic, varian aman, cleanup, dan retention/Legal Hold enforcement. CMS Media application adapter hanya mengorkestrasi route/permission/resource cakupan serta asosiasi media pada CMS revision melalui typed application ports. Adapter CMS tidak memiliki MediaAsset/UploadIntent repository, storage key, scan state, atau delivery implementation. Storage provider SDK tidak boleh bocor ke CMS domain/application layer.

Kontrak umum purpose, upload, completion, scan, variant, public/private delivery, cleanup, dan Legal Hold dimiliki [bagian Runtime Media](#runtime-media-dan-penyimpanan). Purpose/association permission dan schema guard mengikuti [Desain Isolasi Purpose Media](../security/SecuritySpecification.md). CMS tidak mendefinisikan ulang lifecycle MediaAsset.

#### 4.2 Asosiasi media pada revisi CMS

- Upload CMS meminta MediaModule membuat intent dengan purpose `CMS_CONTENT` dan visibility awal `PRIVATE`; browser tidak dapat menentukan purpose, visibility, storage key, object version, atau scan state.
- MediaAsset hanya dapat dihubungkan ke revision Page, SiteConfiguration, atau TeamMemberProfile yang dimiliki CMS. Asset Catalog memakai `CATALOG_CONTENT` dan dikelola melalui Catalog boundary, bukan CMS Media Library.
- Attach TeamMemberProfile menolak asset yang belum `CLEAN`. Asset `PRIVATE` boleh menjadi bagian draft, tetapi tidak dapat dipublikasikan sampai seluruh publication gate MediaRuntime terpenuhi.
- Revision dan association row yang telah dibuat bersifat immutable. Perubahan atau detach media pada draft menghasilkan revision draft pengganti; jangan mengubah association row revision lama atau menghapus binary yang masih direferensikan revision historis.
- Publish Page/SiteConfiguration/TeamMemberProfile harus memvalidasi purpose `CMS_CONTENT`, scan `CLEAN`, visibility `PUBLIC`, `public_delivery_blocked_at IS NULL`, owner association yang tepat, dan usage role yang diizinkan dalam transaksi publication.
- Delivery TeamMemberProfile juga mensyaratkan owner `ACTIVE` dan penunjuk revisi terbit yang menunjuk revision pemilik asosiasi media. Draft, unpublished, inactive, atau archived profile tidak menghasilkan public media reference.
- CMS list/read/attach hanya boleh mengakses purpose `CMS_CONTENT`. Catalog memakai permission dan purpose `CATALOG_CONTENT` tersendiri. `PAYMENT_PROOF`, `REFUND_PROOF`, `EXPENSE_ATTACHMENT`, Restricted Evidence, dan asset unclassified tidak boleh muncul pada CMS response atau Media Library. `OPERATIONAL_PRIVATE` bukan purpose V1.
- Command MakeMediaPublic CMS memakai route/DTO [Kontrak API](../api/APIContracts.md) dan permission `cms.media.manage` dari [Spesifikasi Keamanan](../security/SecuritySpecification.md); MediaModule menjalankan pemeriksaan purpose, owner association, scan/visibility/latch, step-up, reason, expected version, idempotency, AuditEvent, dan Outbox sesuai kontrak MediaRuntime. Upload intent tidak pernah menjadi jalur promosi visibility.

#### 4.3 Penyajian publik dan pratinjau CMS

- Page/SiteConfiguration/TeamMemberProfile publik hanya merujuk media yang terkait pada revision yang sedang diterbitkan dan memenuhi usage role template. CMS tidak menyimpan storage key, bucket URL, permanent download URL, scanner internals, atau provider metadata pada `content_snapshot`.
- Local NUN V1 penyajian publik memeriksa PostgreSQL pada setiap request dan menggunakan `no-store`; provider/cache invalidation hanya digunakan jika instalasi secara eksplisit memakai external cache mode.
- Preview draft TeamMemberProfile memerlukan session terautentikasi, permission `cms.team_member.preview`, dan owner/revision cakupan. Response menggunakan `Cache-Control: no-store`, tidak menerbitkan public media URL, dan tidak boleh masuk CDN/public/query cache.
- Bukti Payment, bukti pencairan refund, lampiran Expense, Restricted Evidence, dan dokumen kru/privat tidak boleh diserialisasi oleh respons publik CMS atau Pustaka Media CMS. RestrictedEvidenceRecord memakai storage terpisah, bukan MediaAsset; NUN V1 tidak mengumpulkan foto/scan KTP.

#### 4.4 Peran media pada template CMS

Role allowlist ditentukan template/domain, bukan string bebas:

- Page: HERO, SECTION_IMAGE, GALLERY_IMAGE, OG_IMAGE.
- SiteConfiguration: SITE_LOGO, FOOTER_LOGO, GLOBAL_OG_IMAGE.
- TravelProduct: COVER, GALLERY.

alt_text wajib untuk image yang menyampaikan informasi; dekoratif boleh menggunakan empty alt sesuai accessibility contract. caption opsional. sort_order nonnegatif dan hanya mengurutkan item pada list yang sudah didefinisikan template.

### 5. Struktur modul aplikasi

Modul NestJS yang menjadi sasaran:

    media/
      media.module.ts
      media-asset/
        media-asset.repository.ts
        media-intent.application-service.ts
        media-scan.worker.ts
        media-storage.port.ts
        media-delivery.service.ts
        media-publication-approval.port.ts
    cms/
      cms.module.ts
      pages/
        page.controller.ts
        page.application-service.ts
        page.repository.ts
        page.dto.ts
        page-public.controller.ts
      site-configuration/
        site-configuration.controller.ts
        site-configuration.application-service.ts
        site-configuration.repository.ts
      navigation/
        navigation.controller.ts
        navigation.application-service.ts
      faq/
        faq.controller.ts
        faq.application-service.ts
      gallery/
        gallery.controller.ts
        gallery.application-service.ts
      team-members/
        team-member.controller.ts
        team-member.application-service.ts
        team-member.repository.ts
        team-member.dto.ts
      media/
        cms-media.controller.ts
        cms-media.application-service.ts
        cms-media-association.repository.ts
      templates/
        cms-template.registry.ts
        templates/
          home.v1.schema.ts
          about.v1.schema.ts
          contact.v1.schema.ts
          policy.v1.schema.ts
      public-read/
        cms-public-read.service.ts

MediaModule memiliki persistence MediaAsset/MediaAssetUploadIntent, siklus hidup penyimpanan, penguncian versi objek, scanner, delivery, dan port persetujuan MakeMediaPublic. Adapter cms/media hanya memiliki orkestrasi rute/permission CMS dan asosiasi revision CMS; adapter wajib memanggil port aplikasi Media bertipe dan tidak boleh memiliki repository MediaAsset atau batas SDK storage. CMS memiliki asosiasi dan snapshot Page/SiteConfiguration/Gallery/TeamMemberProfile. Catalog, Payment, Refund, dan Finance menggunakan port Media yang sama dengan batas resource/permission masing-masing.

CatalogModule memiliki TravelProduct dan lifecycle revision produk. CMS boleh menggunakan CatalogPublishedReadPort untuk pemilihan produk/homepage publik; CMS tidak boleh mengimpor repository Catalog atau menulis tabel Catalog. Pemanggilan lintas modul menggunakan application port, bukan penulisan Prisma ke tabel modul lain.

#### 5.1 Tanggung jawab application service

| Service / use case                              | Owns                                                                                                                                                         | Must not do                                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| CreatePageDraft                                 | Validate template, slug, permission; create Page + initial revision                                                                                          | Create TravelProduct                                                                             |
| UpdatePageDraft                                 | Validate expected revision, snapshot schema, CMS media associations through Media port; create next draft                                                    | Mutate revisi yang telah diterbitkan or write MediaAsset lifecycle columns                       |
| PreviewPageRevision                             | Authorized draft rendering with no-store                                                                                                                     | Publish or expose to public                                                                      |
| PublishPageRevision                             | Atomic owner/revision/media validation, audit, outbox; call Media port under canonical owner→MediaAsset lock order                                           | Directly invalidate cache before commit or write MediaAsset lifecycle columns                    |
| UnpublishPage                                   | Owner status transition, audit, outbox                                                                                                                       | Delete published history                                                                         |
| UpdateSiteConfigurationDraft                    | Snapshot navigation/FAQ/header/footer/SEO                                                                                                                    | Publicly expose mutable source rows                                                              |
| PublishSiteConfiguration                        | Atomic global publication; revalidate MediaAsset through Media port                                                                                          | Partially publish navigation/FAQ or bypass Media lifecycle gate                                  |
| CMSMediaManagement                              | CMS-cakupand list/read/upload-intent/complete/rescan/MakeMediaPublic orchestration; CMS owner associations remain CMS-owned                                  | Own MediaAsset/UploadIntent persistence, storage key, scan state, object version, or storage SDK |
| MediaModule.CreateUploadIntent / CompleteUpload | MediaModule owns intent lifecycle, pinned-version verification, and upload completion; CMS adapter forwards cakupand commands and enforces CMS owner cakupan | Trust client MIME/checksum/scan result or mark CLEAN                                             |
| MediaModule.ProcessMediaScan                    | MediaModule scanner worker owns authenticated callback, scan state, provenance, and Outbox                                                                   | Accept unauthenticated callback or be nested under CMS                                           |
| AttachMediaToRevision                           | CMS owns Page/SiteConfiguration/TeamMemberProfile revision association; Media port validates asset purpose/state/latches                                     | Attach privat/terbatas evidence to public revision or mutate MediaAsset lifecycle                |
| GetPublicPage                                   | Resolve penunjuk revisi terbit and projection; Media delivery port resolves eligible media                                                                   | Read current draft or expose storage identifiers                                                 |
| GetPublicSite                                   | Resolve published SiteConfiguration snapshot; Media delivery port resolves eligible media                                                                    | Read mutable navigation/FAQ source tables                                                        |

#### 5.2 Batas repository

- PageRepository: Page + PageRevision + PageRevisionMedia + SlugRedirect.
- SiteConfigurationRepository: SiteConfiguration + SiteConfigurationRevision + SiteConfigurationRevisionMedia.
- NavigationRepository: NavigationMenu + NavigationItem.
- FaqRepository: FaqItem.
- GalleryRepository: GalleryAlbum + GalleryItem (source records only).
- CmsMediaAssociationRepository: PageRevisionMedia, SiteConfigurationRevisionMedia, TeamMemberProfileRevisionMedia, and CMS owner/reference queries only.
- `MediaAssetRepository`, `MediaIntentService`, `MediaStoragePort`, `MediaScanWorker`, `MediaDeliveryService`, dan `MediaPublicationApprovalPort` dimiliki/disediakan oleh MediaModule; CMS tidak boleh mengimpor repository atau adapter provider tersebut secara langsung. Gunakan port aplikasi Media bertipe.
- CatalogPublishedReadPort: read-only product projections. No CMS write access to Catalog repository.
- Outbox dan Audit menggunakan application port bersama; CMS tidak menyisipkan data ke tabel tersebut dengan SQL ad-hoc.

### 6. Kontrak API dan otorisasi

Route, request/response, dan DTO CMS/Catalog/Scheduling yang kanonis berada pada APIContracts.md. Spesifikasi ini menambahkan persyaratan implementasi:

- Setiap route Admin menggunakan SessionAuthGuard + resource permission guard; kepemilikan resource dan revision diperiksa di sisi server.
- cms.page.preview terpisah dari read dan selalu menggunakan no-store.
- cms.page.publish dan cms.site_configuration.manage menggunakan expected revision ID serta step-up sesuai matriks authorization.
- Upload intent, completion, rescan, attach, dan delivery media merupakan operasi terpisah. cms.media.upload tidak memberikan cms.media.manage atau akses ke evidence privat.
- GET publik /public/site dan /public/pages/{slug} tidak memerlukan sesi, tetapi hanya mengembalikan owner dengan status PUBLISHED dan penunjuk revisi terbit.
- Route detail produk publik merupakan API publik Catalog, bukan API Page CMS.
- Article dan kategori Article bukan use case publik/Admin CMS V1.

#### 6.1 Aturan respons publik dan cache

- Sertakan `revisionId`, `templateKey`, `templateVersion`, `schemaVersion`, dan slug yang stabil dalam respons konten publik.
- Konten `TEAM_DIRECTORY` disajikan melalui rute CMS Page terpublikasi seperti biasa. Heading/intro/teamSummary hanya berasal dari snapshot PageRevision; kumpulan profil diambil secara terpisah melalui `GET /public/team-members`, yang hanya mengembalikan kartu profil dan pagination. Jangan menghitung atau memperbarui statistik editorial secara diam-diam dari Booking/Departure/Review.
- Jika external cache/provider mode diaktifkan, cache key mencakup owner ID/slug + revisi yang telah diterbitkan ID dan publish/unpublish menerbitkan Outbox event untuk invalidasi. Mode lokal NUN V1 tidak memakai cache publik; public GET membaca published state terkini dari PostgreSQL dan mengirim `no-store`.
- Draft preview never shares public cache; TeamMemberProfile preview uses its dedicated permission and `Cache-Control: no-store`.
- Saat Page/SiteConfiguration UNPUBLISHED atau TeamMemberProfile INACTIVE/ARCHIVED, lookup publik mengembalikan not found (404) berdasarkan state/penunjuk revisi terbit terkini, bukan konten lama. Mode lokal memakai live PostgreSQL check + `no-store`; provider/cache mode menjalankan invalidasi idempoten. Perubahan scan state asset terpublikasi ke REJECTED/QUARANTINED menutup delivery melalui latch; invalidasi external cache/variant hanya diperlukan pada provider/cache mode.
- Jika provider/cache mode diaktifkan, directory cache key mencakup query/filter/pagination dan directory generation; detail cache key mencakup published profile revision serta published SiteConfigurationRevision untuk CTA. Reorder, profile lifecycle, dan SiteConfiguration publish menginvalidasi cache terkait melalui Outbox. Mode lokal NUN V1 tidak menggunakan cache publik dan membaca PostgreSQL dengan `no-store`.
- Slug redirect mengembalikan permanent redirect sesuai kontrak API dan tidak boleh mengekspos perubahan slug draft.
- PublicSiteResponse/PublicPageResponse/PublicTeamMemberCard/PublicTeamMemberDetail hanya mengeluarkan daftar izin field yang ditetapkan API detail §2.6; semua response memakai envelope data/meta standar dan list page/pageSize metadata.
- PublicMediaRef hanya memuat delivery URL/reference + usageRole/altText/caption. Response publik menghapus internal ID yang tidak dibutuhkan frontend, metadata editor, user ID, storage key, object version, provider ID, archive locator, detail scan, dan konteks audit.

### 7. Event Outbox dan audit

Minimum events:

- cms.content.published.v1
- cms.content.unpublished.v1
- cms.team_member.published.v1
- cms.team_member.unpublished.v1
- cms.team_member.archived.v1
- cms.team_member.reordered.v1
- media.asset.scan_state_changed.v1
- media.asset.public_delivery_approved.v1
- media.asset.orphan_cleanup.requested.v1

Event envelope includes event ID, event type, occurred time, aggregate type/ID, revision ID, schema version, request/correlation ID, and minimal non-PII metadata.

Audit actions:

- page created/updated/previewed/published/unpublished/slug-renamed;
- TeamMemberProfile created/updated/previewed/published/unpublished/archived/reordered;
- site configuration updated/published/unpublished;
- navigation/FAQ/gallery source updated;
- catat pembuatan/penyelesaian niat unggah media, hasil pemindaian, pemindaian ulang, pemasangan/pelepasan asosiasi, dan penolakan akses.

Metadata audit tidak boleh memuat byte file, signed URL, credential storage, isi konten privat, atau PII sembarang. Publikasi Outbox di-commit bersama state revision; aksi eksternal cache/index/storage dilakukan setelah commit.

### 8. Penerimaan dan bukti pengujian

skenario pengujian, skenario, assertion, negative case, dan keterlacakan CMS/Catalog/Media dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md) — [Strategi Testing Backend](../testing/TestingAndRelease.md), khususnya suite CMS, Team Directory, Catalog, dan Media serta matriks keterlacakan. Dokumen ini tetap menjadi pemilik behavior runtime dan batas aktivasi; skenario pengujian tidak disalin ke dokumen ini agar tidak ada dua katalog acceptance.

Sebelum CMS runtime diaktifkan, bukti yang relevan harus mencakup revision/publish transaction, permission dan resource cakupan, purpose/scan/visibility association, rollback/audit/Outbox, serta penyajian publik dan perilaku cache sesuai mode deployment. Kriteria dan skenario pengujiannya mengikuti [Pengujian dan Rilis](../testing/TestingAndRelease.md); status hasil eksekusi dan exact SHA dicatat hanya pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md).

### 9. Pengecualian V1

- Page builder, arbitrary section/component creation, drag-and-drop layout, custom HTML/CSS/JS.
- CMS Article publication and public article API.
- Standalone media marketplace or direct public bucket browsing.
- Publikasi galeri publik mandiri; galeri harus ditanamkan pada revision Page/SiteConfiguration/TravelProduct yang telah dipublikasikan.
- Direct CMS mutation of Catalog product/pricing/scheduling records.
- Unggahan media tidak boleh langsung masuk ke bucket publik permanen sebelum pemindaian selesai.
- URL pratinjau publik atau pratinjau draf tanpa autentikasi.
- Cross-client shared content database.

### 10. Keputusan baseline runtime dan gerbang pemasangan yang tersisa

Baseline arsitektur NUN V1 menggunakan persistent filesystem privat, ClamAV, JPEG/PNG dengan batas upload 10 MiB dan varian aman, penyajian publik backend dengan pemeriksaan PostgreSQL per request serta `no-store`, dan cleanup worker. Provider object storage, scanner gateway, serta CDN hanya diperlukan bila deployment lain secara eksplisit memilih mode provider; bukan prasyarat NUN V1.

Gerbang deployment yang masih harus dibuktikan:

1. Persistent volume filesystem, ownership/permission, kapasitas disk, restart behavior, dan backup/restore bersama PostgreSQL.
2. ClamAV daemon pada jaringan privat, update signature, timeout, dan fail-closed behavior.
3. Reverse proxy/body-size/timeout serta larangan cache pada public media route.
4. Deployment secrets dan database workload identity sesuai provisioning guide.
5. UI frontend dan E2E Admin upload → completion → scan → variants → association → publish → penyajian publik.
6. Jadwal cleanup, grace period, dan retention/legal basis hanya setelah policy Owner yang sah ditetapkan; jangan mengarang durasi.
7. Provider/CDN mode, bila kelak dipilih, memerlukan adapter dan verifikasi staging tersendiri.

NUN mengisi nilai konten, naskah, gambar, detail paket/produk melalui CMS/Catalog, dan menentukan konten yang dipublikasikan. ZiroCraft memiliki template schema, revision engine, validasi, keamanan media, abstraksi storage, dan konsistensi publikasi.

### 11. Gerbang sebelum CMS V1 digunakan

Daftar berikut menetapkan prasyarat kontrak, integrasi, staging, dan aktivasi deployment. Ini adalah gate aktivasi CMS, bukan katalog test kedua: skenario pengujian dan acceptance scenario terperinci dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md) — [Strategi Testing Backend](../testing/TestingAndRelease.md), sedangkan hasil eksekusi dan bukti per environment dicatat pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md). Kelulusan salah satu komponen backend tidak dengan sendirinya berarti CMS V1 siap digunakan:

1. Sebelum membuka cakupan implementasi bisnis/CMS berikutnya, audit seluruh modul dengan pendekatan dokumen lebih dahulu yang relevan harus ditutup dan spesifikasi Product/Business, Domain, Database, API, Application/Integration, Security, dan Testing/Acceptance terkait telah disetujui.
2. Template registry key CMS dan versioning envelope disepakati bersama frontend renderer.
3. Page vs TravelProduct ownership is reflected in Admin navigation and API routing.
4. Sebelum aktivasi pada deployment, jalankan preflight database/storage pada target berisi data dan verifikasi filesystem, ClamAV, reverse proxy, serta penyajian publik. **Jangan membuat migration duplikat untuk kontrak isolasi tujuan media yang telah ditetapkan.**
5. Kontrak storage adapter, alur quarantine/scan, dan kebijakan penyajian publik ditetapkan pada tingkat interface yang netral terhadap provider.
6. Matriks permission dan data keterlacakan memetakan setiap use case CMS ke owner model, service, endpoint/worker, permission, dan test.
7. PostgreSQL tests are defined for revision pointer, one-draft, publish concurrency, media purpose isolation, and publication gates.
8. No V1 exclusion is reintroduced by an implementation PR.

PR implementasi hanya memperbarui dokumen kanonis yang benar-benar terdampak bila ada perubahan keputusan, kontrak API/data/permission, desain, acceptance, atau defect yang terverifikasi. Status progres, PR/commit, hasil CI, dan bukti environment dicatat pada tracker `ImplementationProgress.md`; [Pengujian dan Rilis](../testing/TestingAndRelease.md) diperbarui hanya bila acceptance atau release gate berubah. Dokumen desain yang telah disetujui tidak perlu disentuh untuk setiap perubahan implementasi yang tidak mengubah kontraknya.

## Runtime Media dan Penyimpanan

> Kontrak runtime Media V1 untuk instalasi per klien: persistent local filesystem, ClamAV, varian aman, PostgreSQL-guarded penyajian publik, dan MediaCleanupWorker. Dokumen ini membedakan mode lokal, adapter provider opsional, generic retention, Finance archive, serta gerbang deployment.

### 1. Otoritas dan sumber kebenaran

Urutan otoritas:

1. [Desain Isolasi Purpose Media CMS isolasi tujuan media V1](../security/SecuritySpecification.md).
2. [Spesifikasi Implementasi Runtime CMS](./RuntimeOperations.md).
3. [Kontrak API CMS/Catalog](../api/APIContracts.md).
4. [Matriks Otorisasi Backend](../security/SecuritySpecification.md), [Kontrak Integrasi Modul Backend](../architecture/SystemArchitecture.md), dan [Spesifikasi Pengujian Backend](../testing/TestingAndRelease.md).
5. Prisma schema dan migration history pada repository; definisi field, constraint, dan DDL dimiliki [Database Schema](../database/DatabaseSchema.md).
6. Dokumen ini untuk urutan runtime netral vendor dan rincian operasional.

Ketidaksesuaian dengan sumber yang lebih tinggi harus menghentikan pekerjaan dan diajukan sebagai usulan perubahan. Jangan mengubah taksonomi purpose, visibility, ownership, batas API, constraint schema, atau kontrak permission secara diam-diam.

### 2. Cakupan Runtime Media dan hal yang tidak dikerjakan

#### Termasuk dalam Runtime Media

- Port infrastruktur media bersama dan lifecycle metadata.
- Pembuatan niat unggah, completion, attachment/claim, read, dan delivery yang dibatasi domain.
- Private quarantine storage, versi objek immutable, verifikasi server, pemindaian malware terautentikasi, dan perilaku fail-closed.
- Gerbang delivery publik CMS/Catalog dan cache invalidation.
- Claim bukti/lampiran terbatas Payment/Refund/Finance.
- Cleanup, retensi, retry, rekonsiliasi, observability, dan panduan operasional keamanan.
- Perilaku integrasi frontend melalui kontrak API khusus domain yang sudah ada.

#### Tidak termasuk

- Endpoint upload/list/attach publik generik `/media`.
- Purpose, visibility, ownership, storage key, scan status, atau public URL yang dipilih client.
- Penyimpanan atau delivery KTP/RestrictedEvidence melalui MediaAsset.
- Delivery publik bukti pembayaran atau lampiran expense.
- Nama bucket, header, SDK, atau URL CDN spesifik vendor pada kontrak API.
- Aktivasi production sebelum preflight target, verifikasi provider/scanner, gerbang keamanan, dan bukti E2E.

### 3. Kebijakan purpose dan visibility kanonis

Purpose V1 yang diizinkan hanya:

- `CMS_CONTENT`
- `CATALOG_CONTENT`
- `PAYMENT_PROOF`
- `REFUND_PROOF`
- `EXPENSE_ATTACHMENT`

`OPERATIONAL_PRIVATE` dikecualikan sampai ada asosiasi Operations/Crew nyata. `PUBLIC_CONTENT` bukan purpose MediaAsset yang diizinkan. RestrictedEvidenceRecord untuk dokumen identitas/evidence peserta tetap merupakan subsistem terenkripsi terpisah; NUN V1 tidak mengumpulkan foto KTP.

| Purpose            | Domain pemilik | Visibility bawaan                                            | Delivery publik                                                                                    |
| ------------------ | -------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| CMS_CONTENT        | CMS            | PRIVATE secara default; PUBLIC hanya setelah MakeMediaPublic | Hanya CLEAN + PUBLIC + latch NULL + direferensikan revision publikasi aktif + usage yang diizinkan |
| CATALOG_CONTENT    | Catalog        | PRIVATE secara default; PUBLIC hanya setelah MakeMediaPublic | Hanya CLEAN + PUBLIC + latch NULL + direferensikan revision publikasi aktif + usage yang diizinkan |
| PAYMENT_PROOF      | Payment        | RESTRICTED                                                   | Tidak pernah                                                                                       |
| REFUND_PROOF       | Refund/Payment | RESTRICTED                                                   | Tidak pernah                                                                                       |
| EXPENSE_ATTACHMENT | Finance        | RESTRICTED                                                   | Tidak pernah                                                                                       |

Server menentukan purpose dan visibility dari domain use case serta target resource yang terautentikasi. Browser tidak dapat memilih atau menimpanya. Purpose immutable setelah dibuat. Perubahan visibility memerlukan otorisasi domain pemilik dan harus menjaga invariant publikasi.

### 4. Arsitektur runtime logis

Gunakan NestJS modular monolith dan Prisma/PostgreSQL yang sudah dipilih. Batas berikut merupakan tanggung jawab logis, bukan kewajiban membuat satu endpoint atau satu generic media module per purpose.

| Komponen/port logis        | Tanggung jawab                                                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| MediaStoragePort           | Membuat target upload privat satu objek; memverifikasi versi objek immutable; membaca byte tepat untuk scan; menghapus versi tepat secara idempoten; menyediakan referensi delivery opaque |
| MediaScanPort / Worker     | Memindai versi objek tepat yang telah diverifikasi; mengautentikasi identitas worker; menghasilkan outcome final dan provenance                                                            |
| MediaAssetRepository       | Menyimpan/membaca metadata, purpose, visibility, asosiasi owner/target; tidak pernah mengekspos credential atau raw key                                                                    |
| MediaIntentService         | Menegakkan lifecycle intent dan binding purpose/target; mengoordinasikan pemanggilan domain                                                                                                |
| MediaDeliveryService       | Menegakkan purpose, visibility, state CLEAN, `public_delivery_blocked_at IS NULL`, revision publikasi, usage role, dan resource cakupan                                                    |
| Outbox / Cleanup Worker    | Pekerjaan scan, penghapusan, retry, dan rekonsiliasi yang durable                                                                                                                          |
| Domain application service | CMS, Catalog, Payment, Refund, dan Finance memiliki pembuatan intent, attach/claim, dan otorisasi                                                                                          |

#### 4.1 Kontrak operasi MediaStoragePort

Port storage menyediakan operasi provider-neutral berikut untuk application service dan worker domain. Nama operasi adalah kontrak logis; detail SDK, URL, header provider, bucket, dan credential tetap berada pada adapter.

| Operasi                | Input utama                                           | Output                                                  | Batas                                                                                                                      |
| ---------------------- | ----------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `createUploadIntent`   | Server-generated key, content type, max bytes, expiry | Upload target, required headers, expiry, uploadIntentId | Satu objek ke private quarantine; capability berumur pendek dan write-only.                                                |
| `verifyUploadedObject` | Storage key, expected size/checksum/type              | Verified object metadata dan pinned version             | Server-side HEAD/read; client tidak dapat menyatakan upload valid atau CLEAN.                                              |
| `readObjectForScan`    | Storage key + pinned object version                   | Byte stream                                             | Worker-only dengan credential terbatas; tidak tersedia untuk domain caller.                                                |
| `getDeliveryReference` | Storage key, allowed variant, owner/revision context  | Opaque delivery reference/URL                           | Hanya setelah purpose, scan, visibility, latch, published association, usage role, dan resource cakupan lolos.             |
| `deleteObject`         | Storage key + exact object version                    | Deletion result                                         | Hanya setelah reference/retention/Legal Hold checks dan reservation; gunakan Outbox/retry, jangan hapus versi yang ambigu. |

Pemanggilan storage dan scanner eksternal harus dilakukan di luar transaksi PostgreSQL. Gunakan Outbox untuk menjembatani state database yang sudah commit dengan pekerjaan provider asinkron. Jangan menahan row lock selama network call.

### 5. Arah rekayasa netral penyedia yang telah diterima

Baseline deployment NUN V1 menggunakan satu VPS/deployment dengan persistent local filesystem. Adapter provider-neutral dipertahankan sebagai batas teknis, tetapi provider eksternal bukan prasyarat V1.

1. **Penyimpanan:** V1 menggunakan filesystem lokal pada persistent directory di luar release aplikasi. File quarantine dan derived tetap privat; tidak ada static directory atau public bucket. Upload bersifat create-only, object version dipatok dari , dan read/delete memeriksa versi tepat.
2. **Pemindaian:** MediaScanWorker mendukung ClamAV daemon lokal melalui INSTREAM. Hanya identitas scanner khusus yang dapat menetapkan CLEAN/REJECTED/QUARANTINED dan provenance. Timeout, outage, response rusak, atau hasil tidak pasti tetap fail-closed.
3. **Pemrosesan gambar:** MediaVariantWorker menggunakan `jpeg-js` dan `pngjs` untuk JPEG/PNG. Sumber diverifikasi berdasarkan object version/checksum; dimensi dan pixel dibatasi; EXIF dihapus dan orientasi dinormalisasi. Output `PUBLIC_THUMBNAIL` dan `PUBLIC_DISPLAY` berupa PNG, tetapi tetap disimpan di prefix privat.
4. **Public delivery:** V1 tidak membutuhkan CDN eksternal. Backend menyajikan safe variant melalui `GET /public/media/:mediaAssetId/:profile/:objectVersion`. Setiap request memeriksa ulang publication pointer, asosiasi owner, purpose, visibility, scan state, latch, dan exact variant version melalui PostgreSQL. Respons `no-store`; invalidasi gateway eksternal menjadi no-op pada mode lokal. Bukti/lampiran keuangan dan Restricted Evidence tidak pernah memakai route publik.
5. **Keamanan penyimpanan:** signing key capability disimpan sebagai secret environment; filesystem tidak menjadi document root. Enkripsi disk/backup dan rotasi secret menjadi tanggung jawab deployment VPS yang harus diverifikasi sebelum go-live. KMS eksternal bukan prasyarat Media Runtime V1.
6. **Monitoring dan pemulihan:** siapkan pemantauan disk, filesystem, API/DB, scan backlog, retry/dead-letter, cleanup, dan backup/restore. Jangan mencatat PII, byte evidence, secret, capability, signed URL, atau raw storage key.
7. **Retensi:** policy configurable per kategori/purpose. Legal Hold memblokir penghapusan; durasi, dasar hukum, approver, dan approval reference harus berasal dari keputusan NUN/pemilik legal, bukan asumsi engineering.

### 6. Gerbang pemeriksaan awal penyedia dan target

Sebelum aktivasi pada VPS NUN:

1. Jalankan preflight read-only pada database target berisi data; CI database kosong bukan pengganti preflight target.
2. Tetapkan persistent directory di luar release aplikasi, ownership/permission minimum, kapasitas disk, dan larangan static exposure.
3. Provision login PostgreSQL khusus scanner, variant, delivery manager, public read, dan cleanup sesuai hak masing-masing; jangan memakai login API umum untuk worker.
4. Konfigurasikan `MEDIA_STORAGE_ADAPTER=local`, `MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, `MEDIA_STORAGE_PUBLIC_BASE_URL`, ClamAV, dan seluruh database URL worker yang diperlukan.
5. Verifikasi HTTPS, reverse-proxy upload limit, timeout/streaming, serta larangan cache pada route public media.
6. Uji restart worker/API, backup/restore filesystem bersama database, disk penuh, permission salah, ClamAV tidak tersedia, dan retry cleanup.
7. Jalankan alur upload → scan → variants → publish → public read → unpublish → cleanup pada environment staging/VPS dengan data uji. Catat bukti tanpa menyimpan secret atau raw storage key.

Provider storage/scanner/CDN hanya perlu dipilih jika NUN kelak memutuskan berpindah dari baseline lokal; keputusan tersebut harus melalui perubahan arsitektur dan uji staging tersendiri.

Jangan menyimpulkan provider hanya dari SDK yang sudah ada di repository. Pemilihan vendor merupakan keputusan infrastruktur terpisah dan tidak membuka kembali desain purpose/schema/API yang telah ditetapkan.

### 7. Kebijakan file dan verifikasi

Gunakan satu konfigurasi policy server-side bersama. Petunjuk UI, validasi API, storage capability, scanner, dan test harus memakai policy efektif yang sama.

| Kelompok purpose                                  | Format yang diizinkan | Batas maksimum                                      |
| ------------------------------------------------- | --------------------- | --------------------------------------------------- |
| CMS_CONTENT / CATALOG_CONTENT                     | JPEG, PNG             | 10 MiB; sisi gambar <= 12.000 px dan total <= 40 MP |
| PAYMENT_PROOF / REFUND_PROOF / EXPENSE_ATTACHMENT | JPEG, PNG, PDF        | 10 MiB; PDF <= 20 halaman                           |

Tolak HEIC, SVG, GIF/gambar animasi, arsip, executable, file office bermacro, MIME/ekstensi tidak dikenal atau tidak cocok, file rusak, PDF berpassword atau mengandung active content, decompression bomb, dan ancaman scanner. Jangan mempercayai ekstensi filename atau MIME dari browser. Validasi byte dan format aktual di server. Hapus metadata EXIF/lokasi gambar dan buat safe image variant untuk delivery sesuai desain isolasi tujuan media. Pipeline adapter/processing harus mempertahankan original immutable untuk verifikasi/scan, mencatat relasi derived variant, dan membuktikan bahwa delivery publik hanya menyajikan safe variant yang disetujui.

Baseline upload capability:

- 15 menit.
- Hanya satu objek.
- Write-only; tanpa list/read/overwrite.
- Object key dan versi/generation immutable dibuat server.
- Tidak ada public ACL.
- Capability yang kedaluwarsa setelah state UPLOADED terverifikasi tidak membatalkan objek yang sudah diverifikasi.
- Client tidak pernah menerima storage key, bucket URL, credential scanner, atau URL unduh permanen.

### 8. Siklus hidup unggah kanonis

#### 8.1 Membuat intent

Domain-specific use case aplikasi mengotorisasi actor/resource/purpose dan memvalidasi metadata file/policy, lalu melakukan satu transaksi:

- Membuat MediaAsset berstatus PENDING_SCAN dengan storage key opaque dari server, purpose yang ditetapkan domain service, visibility awal PRIVATE, owner/target binding, dan metadata envelope immutable.
- Membuat MediaAssetUploadIntent berstatus AUTHORIZED serta actor-bound IdempotencyRecord.
- Menambahkan AuditEvent dan OutboxMessage `media.asset.upload_authorized.v1` dengan payload ID opaque saja.
- Commit sebelum meminta upload target create-only ke storage provider; capability tidak boleh overwrite objek yang sama.

Setelah commit, MediaStoragePort mengembalikan target upload write-only satu objek berumur pendek pada private quarantine. Jika pembuatan target gagal setelah commit awal, revoke intent dan tulis `media.asset.cleanup_candidate.requested.v1`; consumer wajib memuat ulang intent dan melakukan no-reference/no-hold preflight sebelum reservasi orphan cleanup. Retry dengan kunci idempotensi dan payload sama mengembalikan intent logis yang sama dengan capability create-only baru atau conflict deterministik.

#### 8.2 Memverifikasi completion

Endpoint complete khusus domain meminta server memverifikasi unggahan; endpoint tidak menerima klaim client sebagai bukti. Di luar transaksi DB:

- Verifikasi objek ada pada opaque key yang diharapkan.
- Pin versi/generation objek tepat.
- Baca byte aktual dan verifikasi ukuran, MIME, checksum, format, dan batas policy.
- Tolak overwrite/version ambiguity atau mismatch.
- Pastikan versi objek yang sama akan dipindai.

Kemudian dalam satu transaksi, lock intent lalu asset, ubah `AUTHORIZED -> UPLOADED`, pertahankan `PENDING_SCAN`, lalu tulis AuditEvent dan OutboxMessage `media.asset.scan_requested.v1` dalam transaksi yang sama. Payload Outbox hanya membawa `mediaAssetId`; consumer memuat ulang storage key, object version, MIME, ukuran, dan checksum dari MediaAsset sebelum memanggil scanner. Completion berulang dengan objek terverifikasi yang sama bersifat idempoten; byte/versi/checksum berbeda ditolak.

#### 8.3 Pemindaian

Authenticated scanner worker membaca versi objek immutable tepat yang telah dipin. Worker dapat mengubah scan state menjadi CLEAN, REJECTED, atau QUARANTINED, dengan timestamp scan dari server, engine, version, dan result code. Error/timeout scanner tetap diblokir dan dapat dicoba ulang; tidak pernah menjadi CLEAN. Hanya dedicated scanner identity yang dapat mengubah scan status dan menetapkan `public_delivery_blocked_at` pada downgrade CLEAN → REJECTED/QUARANTINED jika visibility asset PUBLIC atau terdapat revisi yang telah diterbitkan association; role DB aplikasi biasa tidak dapat melakukan perubahan scanner tersebut. Perubahan scan state, delivery-revocation latch, `updated_at`, provenance, AuditEvent, dan OutboxMessage `media.asset.scan_state_changed.v1` harus disimpan atomik. Event membawa hanya asset ID, state transition, dan reference IDs minimum yang diperlukan untuk invalidasi; tidak memuat storage key, byte file, atau PII. Jika asset yang sudah dipublikasikan menjadi REJECTED/QUARANTINED, MediaDeliveryService menolak akses pada pemeriksaan PostgreSQL request berikutnya. Pada mode lokal tidak ada cache publik yang perlu dipurge; `no-store` mencegah penyimpanan respons oleh browser/proxy yang mematuhi header. Re-scan CLEAN tidak menghapus `public_delivery_blocked_at`; delivery hanya dapat dibuka kembali melalui MakeMediaPublic yang memerlukan otorisasi pemilik domain, fresh step-up, reason, expected version, idempotency, AuditEvent, dan OutboxMessage `media.asset.public_delivery_approved.v1`. Worker invalidation tetap digunakan pada mode provider.

#### 8.4 Attach/claim

- CMS/Catalog hanya dapat attach asset CLEAN yang purpose dan owner/target-nya tepat untuk domain tersebut serta usage role yang diizinkan. TeamMemberProfile memakai relasi `TeamMemberProfileRevisionMedia` dan hanya menerima `CMS_CONTENT` dari database instalasi aktif, dan memvalidasi owner/revision; asset PRIVATE boleh berada pada draft; MakeMediaPublic memerlukan domain media-manager permission, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN + owner association valid, dan mempromosikan PRIVATE→PUBLIC serta menghapus latch/memperbarui `updated_at` dengan AuditEvent + OutboxMessage atomik. Publication/penyajian publik tetap wajib CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`. Owner harus ACTIVE dan `published_revision_id` harus menunjuk revision pemilik media sebelum penyajian publik.
- Payment/Refund/Finance hanya dapat claim purpose dan target domain tepat; claim satu kali harus atomik dengan asosiasi sumber.
- Claim bukti/lampiran keuangan tetap diblokir dengan retryable `MEDIA_SCAN_PENDING` sampai CLEAN. Jangan membuat asosiasi sumber atau menandai intent CLAIMED sebelum scan tepercaya.
- Purpose tidak dapat diubah agar asset cocok dengan domain lain. Unggah asset baru dengan purpose yang benar.
- Integritas asosiasi dan target ditegakkan oleh database constraint/trigger isolasi tujuan media. Typed target `payment_exception_return_payout_attempt_id` mengikat bukti RETURN_FUNDS ke payout attempt yang tepat (migrasi penanganan pengecualian pembayaran); typed binding `RefundPayoutException` mengikat proof ke exception terkait (migrasi penanganan pengecualian pencairan refund). Completion/scanning menggunakan shared Media Runtime, sedangkan PaymentException RETURN_FUNDS dan Finance Expense attachment tetap memiliki integrasi domain tersendiri. Application service tetap harus memvalidasi dan mengembalikan kesalahan domain stabil.

### 9. Integrasi API domain

Pertahankan route dan DTO tepat seperti pada [Kontrak API CMS/Catalog](../api/APIContracts.md) dan [Kontrak API Booking/Payment](../api/APIContracts.md). Endpoint media generik tidak diizinkan.

| Domain                        | Jalur intent/completion/claim                                                                                                                                                                                                      | Purpose                                                                                                       | Visibility        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| CMS                           | `POST /admin/cms/media/upload-intents`, `POST /admin/cms/media/{mediaAssetId}/complete`, route list/read/attach yang tersedia; Team Directory attach melalui `PUT /admin/team-members/{id}/draft`                                  | CMS_CONTENT                                                                                                   | Ditentukan server |
| Catalog                       | `POST /admin/catalog/media/upload-intents`, `POST /admin/catalog/media/{mediaAssetId}/complete`, route list/read/attach yang tersedia                                                                                              | CATALOG_CONTENT                                                                                               | Ditentukan server |
| Payment                       | Tidak ada jalur upload pada NUN V1; transaksi Midtrans diakui dari callback/status provider tervalidasi. Upload intent + PaymentSubmission hanya generic manual-payment extension untuk instalasi lain dan tidak menjadi route NUN | PAYMENT_PROOF (generic extension only)                                                                        | RESTRICTED        |
| Refund                        | Refund payout-attempt proof niat unggah dan alur completion payout-attempt                                                                                                                                                         | REFUND_PROOF                                                                                                  | RESTRICTED        |
| PaymentException RETURN_FUNDS | `POST /admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents`, lalu finalisasi payout attempt sukses dan resolution RETURN_FUNDS                                                                         | REFUND_PROOF, target `payment_exception_return_payout_attempt_id` (migrasi pengecualian pembayaran migration) | RESTRICTED        |
| RefundPayoutException         | `POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents`, lalu verify/reject                                                                                                                          | REFUND_PROOF, target `refund_payout_exception_id` (migrasi pengecualian payout refund)                        | RESTRICTED        |
| Finance                       | `POST /admin/finance/expenses/{expenseId}/attachment-upload-intents`, lalu route asosiasi attachment                                                                                                                               | EXPENSE_ATTACHMENT                                                                                            | RESTRICTED        |

Bentuk request/response/error tepat tetap dimiliki dokumen API kanonis. Field yang hilang atau konflik semantik harus diajukan sebagai discrepancy kontrak, bukan dikarang pada frontend/runtime.

### 10. Penyajian publik dan terbatas

#### 10.1 CMS/Catalog publik

Delivery publik mensyaratkan seluruh kondisi:

- Purpose adalah CMS_CONTENT atau CATALOG_CONTENT.
- Visibility PUBLIC.
- Scan status CLEAN.
- Asset terasosiasi dengan revision/resource yang saat ini dipublikasikan. Untuk TeamMemberProfile, aggregate harus ACTIVE dan `published_revision_id` harus menunjuk tepat pada revision pemilik asosiasi.
- Usage role diizinkan oleh resource dan revision tersebut.
- Pemeriksaan authorization/publication terkini berhasil.

Asset draft, preview, unpublished, superseded, pending-scan, rejected, quarantined, private, detached, atau stale revision tidak pernah di-deliver secara publik. CMS dan Catalog tidak dapat list/read/attach asset milik domain satu sama lain.

#### 10.2 Asset keuangan terbatas

`PAYMENT_PROOF` hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans. REFUND_PROOF dan EXPENSE_ATTACHMENT tetap merupakan attachment privat sesuai purpose. Ketiganya tidak pernah publik. Typed persistence PaymentException RETURN_FUNDS dimiliki migrasi pengecualian pembayaran, sedangkan RefundPayoutException dan typed proof-nya dimiliki migrasi pengecualian payout refund. Kontrak RefundPayoutException mencakup route niat unggah/complete/verify/reject/read yang menggunakan Media Runtime bersama. Typed persistence untuk PaymentException RETURN_FUNDS atau purpose `EXPENSE_ATTACHMENT` tidak dengan sendirinya mendefinisikan route upload/scan/private-read domain tersebut. Jangan membuat migration additive duplikat untuk target bertipe yang sudah didefinisikan. Binary read tetap terpisah dari metadata read, memerlukan permission domain dan resource cakupan khusus, serta diaudit. Kembalikan akses baca berumur pendek hanya setelah otorisasi; jangan menyimpan atau mencatat signed read URL. Provider, staging, frontend, dan production operational readiness tetap memerlukan verifikasi terpisah.

#### 10.3 Restricted Evidence

RestrictedEvidenceRecord bukan MediaAsset dan tidak dapat di-list, attach, search, atau deliver melalui subsistem ini. Tidak ada generic media query bersama yang boleh mengembalikannya. NUN V1 tidak memiliki upload foto KTP. Migrasi penghapusan artefak unggahan KTP () mendefinisikan preflight fail-closed lalu penghapusan tabel `temporary_restricted_uploads` dan constraint KTP-specific yang dicakup migration tersebut. Jangan membuat migration cleanup kedua untuk mengulangi perubahan schema itu. Keberadaan migration dalam source tidak membuktikan populated-database preflight telah dijalankan pada setiap environment atau object storage historis telah diinventarisasi dan didisposisikan. Verifikasi database terisi dan object storage/provider tetap merupakan gerbang operasional sebelum deployment atau cleanup historis; lihat [Kontrak Input NIK dan Perlindungan Identitas](../security/SecuritySpecification.md).

### 11. Pembersihan, retensi, dan pemulihan

Cleanup adalah operasi domain dengan state, bukan penghapusan bucket secara membabi buta:

1. Pilih intent berstatus EXPIRED atau REVOKED dalam batch terbatas. Intent UPLOADED harus lebih dahulu direvoke/dibatalkan oleh owner. Untuk asset UPLOADED, worker hanya memeriksa `RetentionAssignment.retained_until` yang telah dihitung dari policy dan start event yang disetujui; worker tidak menghitung grace period atau memakai `expires_at` sebagai retention due date.
2. Dalam transaksi DB, lock RetentionSubject (jika ada) → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent sesuai lock order, periksa ulang tidak ada source association (termasuk revision historis/published), tidak ada Legal Hold/hold uncertainty, dan object version dapat dibuktikan. Missing/ambiguous legacy hold mapping berarti quarantine/no-action. Finance archive worker memakai lock order terpisah RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset dan tidak mengunci UploadIntent atau source aggregate. Untuk object yang pernah terverifikasi, gunakan storage_object_version yang immutable. Untuk AUTHORIZED yang belum mencapai UPLOADED dan tidak memiliki pinned version, cleanup hanya boleh lanjut bila provider lookup membuktikan key tidak memiliki object; jika ditemukan object/version yang belum terverifikasi atau hasil lookup ambigu, quarantine/no-action. Untuk UPLOADED yang direvoke, gunakan `RetentionAssignment.retained_until`; bila policy menetapkan `uploaded_at` sebagai start event, perhitungan due date dilakukan saat assignment dibuat/disetujui.
3. Dengan lock UploadIntent → MediaAsset (setelah hold locks), set intent DELETING + intent.delete_reserved_at, MediaAsset.storage_delete_reserved_at, dan Outbox cleanup intent secara atomik. Jangan mengunci source aggregate atau association rows. Latch asset-wide dan intent-local memiliki fungsi berbeda. Setelah reservation commit, claim/association/delivery harus menolak asset tersebut. Jangan menahan DB lock selama I/O.
4. Sebelum destructive provider request pertama, lakukan transaksi final: ulangi pengecekan Legal Hold, dependency/association, exact pinned version, dan Outbox lease dengan lock order yang sama; set MediaAsset.storage_delete_started_at. Baru setelah commit hapus exact storage_object_version yang dipin; jangan menghapus key secara keseluruhan atau versi yang lebih baru. Retry memakai target versi dan deduplication identity yang sama.
5. Bila provider mengonfirmasi exact version sudah tidak ada (termasuk already-absent setelah lookup/verifikasi), tandai intent DELETED, isi deleted_at, dan isi MediaAsset.storage_deleted_at dalam transaksi DB; pertahankan kedua row sebagai tombstone non-PII.
6. Jika gagal/ambigu, pertahankan DELETING, storage_delete_reserved_at, dan storage_delete_started_at; jangan mengizinkan claim/association/read/delivery, dan retry/alert melalui Outbox. Reservation tidak dapat dibatalkan setelah commit, termasuk ketika provider request belum terkonfirmasi. Jangan menandai DELETED hanya berdasarkan timeout atau respons provider yang ambigu.
7. Rekonsiliasi inventaris object store terhadap metadata, pinned version, semua asosiasi, dan Legal Hold. Jika versi tidak dapat dibuktikan atau subject/hold tidak dapat di-resolve, quarantine/no-action.

Perlombaan claim dan cleanup harus memiliki satu pemenang yang dimediasi DB. Jika claim commit lebih dulu, reservasi penghapusan gagal. Jika reservasi penghapusan commit lebih dulu, claim gagal. Association CMS/Catalog juga harus mengunci MediaAsset dan menolak asset dengan intent DELETING/DELETED atau storage_deleted_at terisi. Legal Hold selalu memblokir penghapusan; hold yang tidak dapat diverifikasi berarti no-action. Cleanup DELETING/DELETED hanya untuk unclaimed orphan lifecycle, bukan untuk bukti Finance CLAIMED. Retensi bukti Finance mengikuti dan tidak dapat memakai cleanup orphan. Durasi retensi dan otorisasi penghapusan merupakan gerbang policy domain/legal, bukan hasil tebakan lifecycle storage.

Rollback harus menjaga konsistensi database dan memungkinkan retry aman. Jangan menghapus versi objek yang lebih baru atau objek yang sudah di-claim oleh sumber keuangan/revision publikasi. Orphan cleanup hanya boleh berupa laporan sampai keselamatannya terbukti.

#### 11.1 Kontrak pembersihan runtime

MediaCleanupWorker wajib menegakkan seluruh perilaku berikut:

- MediaCleanupWorker berjalan dengan `MEDIA_CLEANUP_DATABASE_URL` dan database identity khusus. Pada mode lokal, `MEDIA_STORAGE_ADAPTER=local` dan konfigurasi filesystem yang sama dengan API digunakan untuk exact-version delete; kredensial gateway storage eksternal tidak diperlukan.
- Worker hanya mengambil Outbox media.asset.cleanup_candidate.requested.v1, memvalidasi payload, dan memakai FOR UPDATE SKIP LOCKED dengan lease serta retry/dead-letter terbatas.
- Urutan lock adalah RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent → MediaAsset. Pemeriksaan Legal Hold diulang setelah MediaAsset terkunci untuk menutup perlombaan penyisipan hold.
- Penghapusan hanya dapat dimulai untuk intent EXPIRED/REVOKED yang belum diklaim, memiliki RetentionAssignment MEDIA_ASSET dengan tindakan DELETE yang telah melewati retained_until, tidak memiliki asosiasi CMS/Catalog/Finance, dan tidak memiliki Legal Hold aktif atau mapping hold yang ambigu.
- Reservation intent dan asset bersifat durable. Sebelum destructive provider call, worker mengulang pemeriksaan dan mengisi storage_delete_started_at. Claim/association/delivery harus tetap menolak asset setelah reservation.
- Pada mode lokal, invalidasi gateway adalah no-op karena public GET memeriksa PostgreSQL setiap request dan respons `no-store`. Pada mode provider, cache invalidation tetap harus diterima sebelum penghapusan. Safe variants dan source dihapus berdasarkan storage key serta object version tepat; hasil operasi yang ambigu tidak dianggap sukses. Tombstone intent dan asset ditulis hanya setelah seluruh penghapusan terkonfirmasi.
- Untuk intent REVOKED yang belum pernah mencapai UPLOADED dan tidak memiliki pinned version, gateway harus membuktikan bahwa quarantine key benar-benar tidak memiliki versi objek. Jika provider menemukan versi atau tidak dapat memastikan ketiadaan objek, cleanup berhenti tanpa menghapus apa pun.
- Migration menambahkan status intent DELETING/DELETED, timestamp reservation/tombstone, grant dengan hak minimum, penjagaan data yang tidak dapat diubah, serta penjagaan agar Legal Hold atau RetentionAssignment baru tidak dapat disisipkan setelah reservation.

Pada setiap deployment target, acceptance operasional minimum mencakup:

1. Jalur operasional untuk membuat RetentionSubject/RetentionAssignment dari keputusan policy legal yang telah disetujui, termasuk audit approval; worker tidak boleh mengarang durasi atau dasar hukum.
2. Penyelesaian dan pengujian integrasi lifecycle revoke untuk upload UPLOADED, perhitungan `retained_until` dari policy/start event yang disetujui, serta seluruh owner/domain yang dapat menghasilkan cleanup candidate.
3. E2E staging pada VPS untuk membuktikan filesystem persistent, ClamAV, pemrosesan gambar, penyajian publik, unpublish/revoke, exact-version cleanup, retry setelah partial delete, dan restore/rekonsiliasi.
4. Audit race/concurrency terhadap claim, association, Legal Hold, dan assignment retensi menggunakan PostgreSQL integration tests; unit test saja tidak cukup.

#### 11.2 Pengunci penghapusan aset dan penegakan API/Outbox

Tiga field asset-wide `storage_delete_reserved_at`, `storage_delete_started_at`, dan `storage_deleted_at` adalah lifecycle gate yang dikelola server dan tidak dapat dibalik. Setiap upload completion, claim, attach, revision publish, MakeMediaPublic, dan penyajian publik harus memeriksanya kembali di bawah row lock MediaAsset setelah lock aggregate/attempt pemilik dan (bila relevan) UploadIntent. Nilai non-null pada salah satu field memblokir association/claim/promotion/penyajian publik baru. Tidak ada API, scanner, upload capability, atau Outbox replay yang boleh mengosongkan field tersebut. MakeMediaPublic hanya boleh mengubah `public_delivery_blocked_at`, yang merupakan safety latch scanner terpisah.

- Upload completion mem-pin exact object version di luar transaksi, lalu mengunci UploadIntent → MediaAsset dan menolak reservation/start/tombstone sebelum mengubah AUTHORIZED → UPLOADED.
- List/detail CMS/Catalog hanya mengembalikan metadata aman; tidak mengembalikan storage key/version, archive locator, atau object URL. Asset reserved, DELETING, atau tombstoned tidak dapat di-attach atau dipublikasikan.
- Internal Outbox commands: `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, dan `finance.evidence.original_delete.requested.v1`. Reservation dan event harus atomik; payload hanya berisi opaque IDs.
- Worker memuat ulang exact pinned version, tenant/purpose/cakupan, source references, archive generation, dan Legal Hold dari database. Copy/scan/delete I/O berjalan di luar DB lock. Worker memakai deterministic kunci idempotensi serta DB-time lease/fencing token; stale worker tidak boleh commit state.
- Penyalinan arsip Finance dan penghapusan berkas asli merupakan dua peristiwa terpisah. Arsip VERIFIED dan pemeriksaan hold/source-map setelah penyalinan harus tersimpan sebelum peristiwa penghapusan berkas asli diterbitkan. Sebelum menghapus, periksa ulang hold, versi yang tepat, source map, integritas arsip, dan lease; simpan `storage_delete_started_at` sebelum memanggil penyedia penyimpanan.
- Hasil operasi ambigu mempertahankan reservation dan retry pada versi yang sama. Outbox replay tidak dapat melewati guard atau menghapus lifecycle latch.
- Resolver bukti Finance hanya menyajikan objek aktif dengan versi yang terikat secara tepat sebelum proses penghapusan dimulai. Setelah penghapusan dimulai, resolver hanya boleh menyajikan arsip VERIFIED yang cocok dengan MediaAsset dan versi sumber yang terikat; jika tidak cocok, akses harus ditolak secara aman. Setelah `storage_deleted_at` terisi, penggunaan objek aktif sebagai jalur cadangan dilarang.
- Permission berdasarkan sumber dan cakupan, MFA terbaru, alasan/tujuan, serta AuditEvent tetap wajib untuk akses bukti privat.

#### 11.3 RetentionSubject, RetentionAssignment, dan Legal Hold

Migration `20261213110000_media_retention_assignments` mendefinisikan typed subject `MEDIA_ASSET` dan append-only assignment. Assignment menunjuk `DataRetentionPolicy` yang telah APPROVED, kategori `MEDIA_ASSET`, tindakan `DELETE`, dan memiliki approver serta approval reference.

- Subject/assignment hanya dapat dibuat oleh identity database `media_retention_manager`; cleanup worker hanya memperoleh SELECT.
- `retained_until` harus diisi eksplisit oleh proses berwenang. Engineering tidak menghitung dari TTL global, tidak menebak nilai `retention_days`, dan tidak mengaktifkan delete hanya karena waktu lewat.
- Subject/assignment bersifat immutable; koreksi membutuhkan policy/decision baru yang teraudit.
- Tanpa subject, assignment, policy aktif, atau approval reference yang sah, asset tidak eligible dan cleanup fail closed.
- Worker memeriksa RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset, association owner, source reference, dan Legal Hold sebelum reservation dan sebelum setiap destructive target.
- Legal Hold aktif, status hold tidak pasti, atau legacy mapping yang tidak dapat di-resolve berarti ON_HOLD/no-action. Hold juga berlaku pada archive representation.
- Penghapusan mencakup metadata, exact source object version, derived variants, CDN/cache/search/index, serta backup lifecycle melalui target Outbox yang sesuai. Assignment baru COMPLETED setelah seluruh target terkonfirmasi; backup yang belum expired bukan target yang telah terhapus.
- CMS_CONTENT/CATALOG_CONTENT mengikuti lifecycle publikasi dan policy yang disetujui. Tidak ada satu TTL global untuk semua purpose.

#### 11.4 Batas bukti Finance dan target arsip

Cleanup worker isolasi tujuan media tidak boleh memproses Finance evidence yang masih CLAIMED, termasuk REFUND_PROOF dan EXPENSE_ATTACHMENT. Retention bukti keuangan dimiliki Finance dan harus berdasarkan source policy yang disetujui serta trusted lifecycle event. Status Expense VOIDED atau payout terminal saja tidak membuktikan retensi finansial telah selesai.

Sebelum binary asli yang dipin dihapus, alur Finance target harus:

1. Membuat private archive generation yang immutable, encrypted, dan version-pinned.
2. Memverifikasi checksum, byte length, MIME, object version, dan archive key.
3. Memastikan typed source-FK map lengkap untuk semua sumber Finance yang masih mereferensikan MediaAsset.
4. Memastikan archive berstatus VERIFIED dan Legal Hold tidak aktif/ambigu.
5. Mempertahankan MediaAsset metadata tombstone serta seluruh FK pada Finance source rows.
6. Menghapus hanya exact original object version setelah second hold/dependency check.

Pengarsipan Finance dan peta sumber bertipe merupakan sasaran penambahan yang memerlukan skema, runtime, kebijakan, persetujuan, dan kriteria penerimaan tersendiri. Sampai seluruh prasyarat itu disepakati dan dipenuhi, Finance proof tetap no-action/quarantine dan tidak boleh dihapus oleh MediaCleanupWorker. Durasi dan dasar hukum retensi ditetapkan NUN/legal owner, bukan engineering.

### 12. Persyaratan keamanan dan privasi

- Purpose dan owner ditentukan server; purpose immutable.
- Least privilege: role aplikasi tidak dapat mengubah scan status; role scanner hanya dapat memperbarui field hasil scan; storage credential dibatasi berdasarkan operasi/prefix/object dan environment.
- Tidak ada public bucket/object ACL; browser tidak memiliki capability read/list/overwrite.
- Identitas worker terautentikasi dan provenance wajib untuk hasil scan.
- Secret tidak pernah masuk source, log, metadata DB, payload audit, atau client bundle.
- Batasi TTL, audience, method, object, dan content header signed URL.
- Validasi Origin/CSRF dan otorisasi pada endpoint domain.
- Cegah IDOR/cross-tenant/cross-domain read/write; gunakan resource cakupan dan exact target binding.
- Audit pembuatan/revoke intent, completion, hasil scan, attach/claim, restricted read, perubahan visibility, publish/unpublish, reservasi penghapusan, penyelesaian penghapusan, dan administrative override.
- Jangan mengekspos storage key, nama bucket, detail internal scanner, byte bukti, atau detail response provider sensitif pada DTO/error publik.
- Tetapkan prosedur rotasi key/secret, incident response, backup/restore, cache invalidation, dan provider outage sebelum go-live.

### 13. Urutan verifikasi dan aktivasi

Urutan berikut adalah dependency dan acceptance sequence, bukan checklist progres. Gunakan kembali komponen shared Media Runtime yang memenuhi kontrak; jangan membuat adapter, worker, migration, atau service duplikat. Status implementasi dan bukti per environment dicatat hanya pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md).

1. Jalankan preflight read-only database target berisi data dan buat manifest storage berversi; karantina atau hentikan proses untuk objek hilang, checksum mismatch, versi ambigu, atau provenance tidak diketahui.
2. Verifikasi adapter contract tests untuk mode lokal yang dipilih. Adapter penyimpanan/pemindai/CDN penyedia hanya dibangun dan diuji jika instalasi secara eksplisit memilih mode provider.
3. Provision dan verifikasi filesystem persisten lokal, penyimpanan versi objek yang tepat, ClamAV, autentikasi worker, serta retry fail-closed pada environment target.
4. Uji lifecycle intent, completion/byte verification, scan queue/worker, Outbox, varian aman, cleanup, dan pencegahan kebocoran storage key melalui integrasi/E2E pada environment target.
5. Pastikan batas CMS Page, Team Directory, Media Library CMS/Catalog, SiteConfiguration/Navigation/FAQ/Gallery, dan Catalog Destination/TravelProduct tetap mengikuti owner domain masing-masing; jangan memindahkan tanggung jawab Catalog ke Media Runtime.
6. Uji integrasi RefundPayoutException proof upload/completion/scanning/read melalui shared Media Runtime. PaymentException RETURN_FUNDS dan Finance Expense attachment tetap merupakan cakupan domain terpisah; implementasikan hanya sesuai API/permission/acceptance masing-masing, tanpa migration target duplikat.
7. Uji penyajian publik lokal: hanya asset CMS/Catalog CLEAN, PUBLIC, terikat revision aktif, dan memenuhi usage role yang dapat dikirim; setiap request memeriksa PostgreSQL dan memakai `no-store`. Cache invalidation worker hanya digunakan pada mode provider/cache eksternal.
8. Lengkapi acceptance test security, concurrency, migration/catalog, adapter, API, dan E2E lintas domain; hasil harus terikat pada SHA yang diuji.
9. Validasi aktivasi per environment: penyimpanan permanen, scanner, reverse proxy/no-store, secret, pemantauan, kapasitas, retensi/Legal Hold, backup/restore, recovery, dan panduan operasional. Production/merge gate tetap memerlukan review dan otorisasi terpisah.

UI media library/unggahan frontend harus mengikuti kontrak API khusus domain setelah DTO dan error semantics stabil. UI tidak boleh menetapkan purpose/status sebagai fakta otoritatif atau melewati completion/scanning server-side; detail interaksi UI berada pada [Spesifikasi Integrasi Frontend](../frontend/FrontendSpecification.md).

#### 13.1 Gerbang aktivasi retensi umum dan arsip Finance di masa depan — bukan pembersihan MediaAsset V1

Urutan berikut hanya berlaku untuk target generic Booking/Participant retention, Finance archive/source-map, dan original-object deletion masa depan; bukan perluasan otomatis cakupan cleanup MediaAsset V1. Setiap target memerlukan keputusan policy, schema, permission, acceptance, dan persetujuan tersendiri:

1. Run M0 read-only inventory of MediaAsset/UploadIntent, CMS/Catalog associations, every Finance source FK consumer, Outbox, Retention/Legal Hold, provider object versions, and backup metadata. Record quarantined/unresolved rows; no mutation.
2. Apply additive expand migration hanya untuk generic typed Retention/Legal Hold linkage dan Finance archive/source-map yang telah disetujui, setelah seluruh source dependencies tersedia. Jangan membuat migration duplikat untuk MediaAsset lifecycle fields/latches atau MediaAsset-only RetentionSubject/Assignment yang sudah didefinisikan pada kontrak schema. Reuse existing Outbox table dan keep seluruh producer/worker generic baru disabled sampai gate selesai.
3. Validasi jalur peningkatan skema terhadap salinan skema sebelumnya yang berisi data dan masih didukung, bukan hanya database PostgreSQL kosong. Jalankan pemeriksaan katalog untuk setiap field, nullability, FK/delete action, FK komposit, CHECK, partial index, trigger, dan dependency function. Selesaikan pelanggaran hanya melalui pemetaan deterministik yang disetujui; jika tidak, karantina database.
4. Terapkan kode API yang kompatibel, menolak provenance siklus hidup yang hilang/belum terverifikasi, dan menegakkan latch pada seluruh aset. Uji kondisi balapan pada proses unggah/asosiasi/publikasi/MakeMediaPublic/penyajian publik sebelum mengaktifkan producer reservasi API.
5. Buktikan penguncian versi objek pada penyedia, ACL privat, enkripsi/rujukan kunci dan pemulihannya, checksum/pembacaan ulang, ketiadaan versi objek yang tepat, serta rekonsiliasi setelah pemulihan. Objek lama tanpa versi harus tetap tanpa tindakan.
6. Untuk target masa depan, aktifkan producer/consumer generic retention atau Finance archive-copy secara terpisah dengan allowlist kecil, concurrency terbatas, alert, dan peninjauan dead-letter. Gunakan lifecycle MediaAsset orphan-cleanup yang menjadi bagian kontrak V1; jangan membuat worker duplikat. Jangan gabungkan original-object deletion pada aktivasi pertama.
7. Aktifkan resolusi bukti Finance dari arsip `VERIFIED` hanya setelah kelengkapan source map yang persis, otorisasi spesifik sumber/MFA/alasan/audit, dan seluruh pemeriksaan penerimaan terkait dinyatakan lulus.
8. Aktifkan penghapusan objek asli hanya melalui persetujuan terpisah setelah verifikasi arsip, pengujian race Legal Hold, simulasi pemulihan pada titik pemisahan proses, serta bukti penghapusan/ketiadaan objek versi yang tepat dari provider. Tetapkan penanda `delete-start` yang tidak dapat dibatalkan hanya setelah pemeriksaan akhir database dan tepat sebelum I/O eksternal.
9. Setelah setiap tahap, cocokkan baris basis data dengan objek penyimpanan dan status Outbox; catat migrasi/artifak/commit/operator/hasil; dan pertahankan karantina jika ada ketidakpastian.

Migrasi skema yang berhasil pada basis data CI kosong tidak membuktikan keamanan untuk basis data klien yang sudah berisi data. Pemulihan setelah perubahan dilakukan dengan perbaikan maju: jangan pernah menghapus penanda penguncian penghapusan aset yang sudah tersimpan, menghapus arsip terverifikasi, melepaskan FK sumber Finance, atau menghapus tombstone MediaAsset hanya untuk mengembalikan versi aplikasi sebelumnya.

### 14. Preflight operasional dan bukti aktivasi

Daftar ini menetapkan pemeriksaan teknis pada setiap lingkungan sebelum Media Runtime diaktifkan; daftar ini bukan rangkaian pengujian kedua. Skenario pengujian terperinci dan kriteria penerimaan rilis menjadi tanggung jawab [Pengujian dan Rilis](../testing/TestingAndRelease.md) — [Strategi Testing Backend](../testing/TestingAndRelease.md). Status eksekusi, exact SHA, environment, dan tanggal verifikasi dicatat hanya pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md).

- Preflight read-only pada setiap DB target berisi data dan inventaris storage berversi.
- Pengujian adapter penyimpanan untuk upload write-only, akses private, versi immutable, verifikasi byte aktual, read/delete versi tepat, penghapusan idempoten, dan perilaku outage.
- Pengujian pemindai untuk clean/rejected/quarantined, file rusak, timeout, outage, job duplikat, provenance, dan retry.
- Pengujian basis data untuk purpose immutable, seluruh purpose/association guard, financial claim satu kali, source binding, publication gate, dan konkurensi cleanup/claim.
- Pengujian otorisasi untuk setiap domain/purpose; kasus negatif lintas domain dan IDOR.
- Pengujian penyajian publik untuk asset draft/stale/private/unscanned/rejected dan perilaku cache per mode. Tambahkan race test publish-versus-scan-state transition: lock MediaAsset harus menghasilkan urutan serial yang deterministik; scan downgrade setelah publish menetapkan latch dan menutup delivery. Mode lokal membuktikan live PostgreSQL check + `no-store` tanpa cache purge; mode provider membuktikan invalidasi cache eksternal; CLEAN rescan tidak menghapus latch; hanya MakeMediaPublic yang membuka delivery kembali setelah policy/association check dan audit.
- Restricted financial read test dengan permission metadata/binary terpisah dan audit.
- Pengujian frontend untuk kemajuan unggahan, percobaan ulang, kedaluwarsa, pemindaian tertunda, penolakan, serta memastikan purpose/status tidak dikendalikan client.
- E2E test lintas workflow sumber CMS, Catalog, Payment, PaymentException, Refund, dan Finance.
- Runbook diuji untuk storage/scanner outage, scan macet, delete gagal, orphan object, cache leak, rotasi credential, dan pembatasan insiden.

### 15. Keputusan infrastruktur dan gerbang pemasangan

| Area                          | Kontrak V1                                                                                                                                           | Verifikasi sebelum aktivasi                                                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Penyimpanan media             | Persistent local filesystem pada direktori privat di luar release aplikasi; exact object version dan checksum menjadi identitas objek.               | Permission minimum, kapasitas, persistensi restart, backup/restore, dan pemulihan pada VPS NUN.              |
| Scanner                       | ClamAV lokal; hasil tidak pasti selalu fail-closed.                                                                                                  | Daemon, pembaruan signature, timeout/outage, autentikasi worker, dan restart/retry.                          |
| Pemrosesan gambar             | JPEG/PNG melalui pipeline lokal `jpeg-js`/`pngjs`; EXIF dinormalisasi/dihapus dan safe variant tetap privat.                                         | File uji nyata, orientasi EXIF, batas ukuran/pixel, checksum, dan output staging.                            |
| Public delivery               | Backend memeriksa PostgreSQL pada setiap request dan mengirim `no-store`; tidak bergantung pada CDN eksternal untuk mode lokal.                      | HTTP melalui reverse proxy; pastikan tidak ada cache browser/proxy yang melanggar kontrak.                   |
| Database dan object inventory | Preflight read-only dan manifest object berversi wajib sebelum operasi pada data legacy.                                                             | Read-only credential, manifest versi, checksum, serta rekonsiliasi object-to-row/association.                |
| Retensi dan Legal Hold        | Tidak ada TTL global. Destructive action memerlukan policy, approver, approval reference, `retained_until`, source mapping, dan hold check yang sah. | Persetujuan policy per kategori dan uji race/restore sebelum target retention/archive masa depan diaktifkan. |
| Monitoring                    | Pantau disk, API/DB, worker backlog, retry/dead-letter, cleanup, backup/restore, dan insiden.                                                        | Tentukan threshold, alert routing, operator, dan pemilik insiden pada setiap deployment.                     |

Butir tersebut merupakan gerbang implementasi/provider, bukan alasan untuk mengubah schema atau kontrak API isolasi tujuan media yang telah ditetapkan.

### 16. Dokumen terkait

- [Desain isolasi tujuan media V1](../security/SecuritySpecification.md)
- [Spesifikasi Implementasi Runtime CMS](./RuntimeOperations.md)
- [Kontrak API CMS/Catalog](../api/APIContracts.md)
- [Kontrak API Booking/Payment](../api/APIContracts.md)
- [Matriks Otorisasi Backend](../security/SecuritySpecification.md)
- [Spesifikasi Pengujian Backend](../testing/TestingAndRelease.md)
- [Spesifikasi Integrasi Frontend checkout dan identitas peserta / isolasi tujuan media](../frontend/FrontendSpecification.md)
- [Provisioning dan Konfigurasi Runtime](#provisioning-dan-konfigurasi-runtime) — identitas database, konfigurasi worker, storage, scanner, variant, dan penyajian publik.
- [Spesifikasi Backup dan Recovery V1](../runtime/RuntimeOperations.md) — backup set, controlled restore, dan rekonsiliasi pasca-restore.

## Refund dan Pengecualian Payout

> Batas kontrak: dokumen ini menetapkan lifecycle RefundPayoutException dan integrasi bukti privat melalui shared Media Runtime. Dokumen ini tidak mengubah ownership Payment / atau kontrak Finance read-only; deployment, UI, dan environment evidence mengikuti pemilik masing-masing.

### 1. Batas domain

`RefundPayout` tetap satu-satunya payout canonical untuk satu Refund. `RefundPayoutException` mencatat transfer eksternal tambahan yang terbukti benar-benar keluar setelah payout canonical tercatat. Exception tidak membuat `RefundPayout` kedua dan tidak mengubah Refund dari `PAID`.

- Hanya exception `VERIFIED` yang merupakan typed exceptional cash-out source.
- Exception `PENDING_REVIEW` belum menjadi fakta uang.
- Exception `REJECTED` bukan fakta uang; payout attempt terkait ditutup sebagai `FAILED`.
- Payout attempt `EXTERNAL_DUPLICATE` sendiri bukan cash source; harus ada exception `VERIFIED` yang mengikatnya.
- migrasi rekonsiliasi Finance reconciliation membaca exception `VERIFIED` secara read-only; tidak ada mutasi Payment dari Finance.

### 2. State machine dan invariant

| Entitas               | Transisi                             | Syarat                                                                                                                                     |
| --------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| RefundPayoutAttempt   | INSERT → `PENDING`                   | Percobaan baru selalu dimulai PENDING                                                                                                      |
| RefundPayoutAttempt   | `PENDING → UNKNOWN/FAILED/SUCCEEDED` | Hasil provider sesuai alur payout                                                                                                          |
| RefundPayoutAttempt   | `UNKNOWN → EXTERNAL_DUPLICATE`       | Hanya setelah RefundPayoutException VERIFIED; external_reference sama dengan external_transfer_reference; payout_id tetap NULL             |
| RefundPayoutAttempt   | `UNKNOWN → FAILED/SUCCEEDED`         | Hasil provider telah dipastikan                                                                                                            |
| RefundPayoutException | INSERT → `PENDING_REVIEW`            | Refund PAID, satu RefundPayout canonical ada, attempt UNKNOWN dan belum memiliki payout_id; transferred_at harus sesudah paid_at canonical |
| RefundPayoutException | `PENDING_REVIEW → VERIFIED`          | Proof REFUND_PROOF sudah CLAIMED, CLEAN, RESTRICTED; verifier dan timestamp tersedia; attempt menjadi EXTERNAL_DUPLICATE                   |
| RefundPayoutException | `PENDING_REVIEW → REJECTED`          | Proof dan keputusan ter-audit tersedia; attempt menjadi FAILED dengan failure reason                                                       |
| RefundPayoutException | terminal                             | Tidak dapat diedit atau dipindah ke keputusan terminal lain                                                                                |

Database menegakkan:

- UNIQUE satu exception per payout attempt.
- UNIQUE tuple external provider + settlement account reference + external transfer reference.
- FK komposit untuk refund, payout attempt, currency, dan proof MediaAsset.
- Satu attempt PENDING/UNKNOWN per Refund.
- Append-only untuk exception dan payout attempt.
- Lock order Refund → attempt → exception → niat unggah → MediaAsset.

### 3. API dan otorisasi

| API                                                                     | Permission                                   | Kontrak pengamanan dan perilaku                                                                                                                                                              |
| ----------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /admin/refunds/{refundId}/payout-exceptions`                       | `payment.refund.payout.exception.read`       | Metadata rekening/reference termasking dan AuditEvent                                                                                                                                        |
| `POST /admin/refunds/{refundId}/payout-exceptions`                      | `payment.refund.payout.exception.manage`     | CSRF, fresh MFA step-up, Idempotency-Key, reason, AuditEvent                                                                                                                                 |
| `POST .../{exceptionId}/proof-upload-intents`                           | `payment.refund.payout.exception.manage`     | CSRF, fresh MFA step-up, metadata file, intent REFUND_PROOF + RESTRICTED di private quarantine; kegagalan target merevoke intent dan mengantrekan cleanup                                    |
| `POST .../{exceptionId}/proof-upload-intents/{uploadIntentId}/complete` | `payment.refund.payout.exception.manage`     | CSRF, fresh MFA step-up; MediaRuntimeService memverifikasi byte/metadata melalui adapter storage yang aktif, mem-pin object version, mengubah intent menjadi UPLOADED, dan mengantrekan scan |
| `POST .../{exceptionId}/verify`                                         | `payment.refund.payout.exception.manage`     | CSRF, fresh MFA step-up, Idempotency-Key, proof CLEAN, verification reference, reason                                                                                                        |
| `POST .../{exceptionId}/reject`                                         | `payment.refund.payout.exception.manage`     | CSRF, fresh MFA step-up, Idempotency-Key, proof CLEAN, reason                                                                                                                                |
| `GET .../{exceptionId}/proof`                                           | `payment.refund.payout.exception.proof.read` | Fresh MFA step-up, reason, source-cakupan check, AuditEvent, no-store, signed read target terikat ke exact object version                                                                    |

Controller/domain service RefundPayoutException harus menyediakan list, create exception, create proof niat unggah, complete proof upload, verify/reject, dan read-proof. Completion meneruskan ke MediaRuntimeService untuk memverifikasi upload, mem-pin object version, dan mengantrekan scan. Kontrak backend tidak dengan sendirinya membuktikan UI, staging/VPS, atau workflow payout end-to-end.

`Idempotency-Key` wajib pada create, verify, dan reject. Replay dengan request hash sama mengembalikan hasil awal; key yang sama dengan payload berbeda ditolak. Mutasi menggunakan transaction DB yang sama untuk perubahan state dan AuditEvent.

### 4. Kontrak Media privat

Domain Payment tidak memilih vendor storage. Proof RefundPayoutException menggunakan `MediaStorageGateway` yang sama dengan shared Media Runtime; tidak ada adapter storage khusus Refund:

#### Membuat target unggah

`MediaStorageGateway.createUploadTarget(...)` melalui adapter aktif. Pada NUN V1 (`MEDIA_STORAGE_ADAPTER=local`), `LocalFilesystemStorageAdapter` menerbitkan capability HMAC berumur pendek dan URL backend `/internal/media-storage/uploads`; `MEDIA_STORAGE_GATEWAY_URL` tidak diperlukan. Pada mode provider, gateway eksternal menerima `POST /v1/upload-targets`.

Request JSON:

- `storageKey`: key opaque yang dibuat server.
- `mimeType`, `sizeBytes`, `checksumSha256`: metadata file.
- `expiresAt`: batas waktu intent (15 menit).

Target upload mengembalikan `method` (`PUT` atau `POST`), `url`, `headers`, dan `expiresAt`. Mode lokal menggunakan `PUT` dengan header `content-type` serta `x-media-upload-capability`; mode provider mengembalikan method/header capability yang tervalidasi oleh MediaStorageGateway. Browser mengirim raw bytes, tanpa cookie/session/CSRF aplikasi.

#### Membuat target baca

`MediaStorageGateway.createReadTarget(...)` melalui adapter aktif. Mode lokal menandatangani capability read dan mengarahkannya ke backend; mode provider memanggil `POST /v1/read-targets`.

Request JSON memuat `storageKey` dan `expiresAt` (maksimum 60 detik). Response memuat URL HTTPS dan waktu kedaluwarsa. URL tidak disimpan atau dicatat pada AuditEvent/log. Storage key tidak pernah dikembalikan ke caller.

Pada mode provider, request gateway memakai `Authorization: Bearer {MEDIA_STORAGE_GATEWAY_API_KEY}`, menolak redirect, mewajibkan HTTPS (HTTP loopback hanya untuk test), dan gagal tertutup jika gateway tidak tersedia atau response/expiry tidak valid. Pada mode lokal, capability ditandatangani server menggunakan `MEDIA_STORAGE_SIGNING_KEY`; tidak ada credential gateway eksternal. Kedua mode gagal tertutup jika target/expiry tidak valid.

#### Batas isolasi tujuan media

migrasi pengecualian payout refund membuat metadata MediaAsset dan niat unggah serta memperoleh target upload. Runtime Media bersama bertanggung jawab atas completion upload, verifikasi byte/object version/checksum, malware scanning, dan transisi intent menjadi UPLOADED serta MediaAsset menjadi CLEAN. Jalur local filesystem + ClamAV mengikuti shared Media Runtime; environment staging/VPS dan E2E end-to-end harus diverifikasi sesuai [Pengujian dan Rilis](../testing/TestingAndRelease.md). Sebelum kondisi UPLOADED + CLEAN terpenuhi, verify/reject ditolak. Target URL yang berhasil dibuat bukan bukti upload/scanning selesai.

### 5. Kriteria penerimaan dan bukti pengujian

skenario pengujian dan skenario acceptance untuk exceptional payout dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md) — [Strategi Testing Backend](../testing/TestingAndRelease.md), termasuk dan keterlacakan Payment/Finance. dokumen ini menetapkan lifecycle runtime dan batas integrasi proof; [Pengujian dan Rilis](../testing/TestingAndRelease.md) menetapkan skenario/hasil yang harus dibuktikan, sedangkan status eksekusi, exact SHA, dan CI evidence dicatat pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md).

migrasi rekonsiliasi Finance typed reconciliation dan rencana ekspor Finance merupakan paket domain terpisah dari lifecycle RefundPayoutException. isolasi tujuan media completion/scanning adalah tanggung jawab shared Media Runtime yang digunakan jalur proof migrasi pengecualian payout refund, bukan implementasi completion/scanning baru di dalam migrasi pengecualian payout refund.

## Provisioning dan Konfigurasi Runtime

### Ringkasan identitas dan proses V1 lokal

Mode V1 lokal memakai **tiga worker**, bukan lima worker:

| Komponen                          | Koneksi                          | Fungsi                                                                                 |
| --------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------- |
| Scanner worker                    | `MEDIA_SCANNER_DATABASE_URL`     | Mengubah hasil scan dengan identitas scanner khusus                                    |
| Variant worker                    | `MEDIA_VARIANT_DATABASE_URL`     | Mengklaim pekerjaan dan menulis safe variant                                           |
| Cleanup worker                    | `MEDIA_CLEANUP_DATABASE_URL`     | Menjalankan cleanup setelah seluruh syarat retensi, asosiasi, dan Legal Hold terpenuhi |
| Visibility command (request path) | `MEDIA_DELIVERY_DATABASE_URL`    | Memvalidasi dan mengubah visibility melalui jalur MakeMediaPublic                      |
| Public read (request path)        | `MEDIA_PUBLIC_READ_DATABASE_URL` | Membaca metadata delivery dengan hak SELECT saja                                       |

Lima koneksi tersebut sengaja tidak disatukan menjadi satu login. Ketiganya worker dan dua lainnya merupakan koneksi request-path dengan hak berbeda. Penyatuan scanner dan variant akan memberi masing-masing proses kemampuan lintas tugas; penyatuan delivery manager dan public read akan memberi jalur baca publik kemampuan mengubah visibility. Keduanya melemahkan least privilege, sehingga tidak dilakukan hanya untuk mengurangi jumlah environment variable.

Cache invalidation adalah **opsi mode provider**, bukan worker V1 lokal. Pada `MEDIA_STORAGE_ADAPTER=local`, public read memeriksa PostgreSQL pada setiap request dan memakai `no-store`; karena tidak ada external cache, `MEDIA_CACHE_INVALIDATION_DATABASE_URL` dan gateway cache tidak diperlukan. Worker/role cache hanya diaktifkan bila provider eksternal benar-benar memakai cache yang perlu diinvalisasi.

#### Default operasional worker

Nilai berikut diverifikasi dari implementasi worker; ini adalah default source saat ini, bukan parameter deployment yang boleh diasumsikan dapat diubah melalui environment:

| Worker                                                  | Poll interval |                            Batch maksimum | Lease Outbox | Batas percobaan |
| ------------------------------------------------------- | ------------: | ----------------------------------------: | -----------: | --------------: |
| MediaScanWorker                                         |       5 detik |                                        10 |     45 detik |               8 |
| MediaVariantWorker                                      |       5 detik |                                         5 |     90 detik |               8 |
| MediaCleanupWorker                                      |       5 detik |                                         3 |    120 detik |               8 |
| MediaCacheInvalidationWorker (provider/cache mode saja) |       5 detik | 3 event; invalidasi outbound per 10 asset |    120 detik |               8 |

Retry memakai exponential backoff dengan batas maksimum 3.600 detik; kegagalan permanen atau habis percobaan menjadi DEAD_LETTER dan membutuhkan review operasional. MediaCacheInvalidationWorker membatasi satu event hingga 100 asset. Jangan mengaktifkan worker/cache identity ini pada mode lokal.

ClamAV lokal memakai default host `127.0.0.1`, port `3310`, dan socket timeout 30 detik. Nilai ini dapat dioverride melalui `MEDIA_CLAMAV_HOST`/`MEDIA_CLAMAV_PORT`; timeout berasal dari source client saat ini.

`media_retention_manager` adalah role grup database `NOLOGIN` untuk menjaga bahwa RetentionSubject/RetentionAssignment hanya dibuat melalui otorisasi approval yang eksplisit. Role ini bukan worker dan tidak membutuhkan koneksi runtime tersendiri. Jangan membuat login atau memberikan membership secara default. Membership hanya boleh diberikan kepada identitas operator yang secara nyata ditetapkan untuk menjalankan proses approval retensi yang sah. Tanpa policy aktif, approver, approval reference, dan `retained_until` yang eksplisit, cleanup tetap fail-closed.

### Tujuan dan batas provisioning

Panduan ini menetapkan identitas database, privilege, konfigurasi storage/scanner/worker, dan batas jaringan untuk Media Runtime. Baseline NUN V1 menggunakan filesystem persisten lokal, ClamAV untuk pemindaian, pemrosesan JPEG/PNG lokal, serta penyajian publik backend tanpa CDN eksternal. Adapter provider tetap menjadi batas integrasi opsional dan bukan prasyarat V1. Endpoint produksi tidak boleh diarahkan ke layanan eksternal sebelum ada keputusan deployment yang disetujui. Provisioning harus tetap dipisahkan dari kontrak runtime: konfigurasi, secret, populated-database/storage preflight, reverse proxy, dan E2E environment wajib diverifikasi sebelum aktivasi.

### Identitas database scanner

Migration isolasi tujuan media membuat role grup media_scanner sebagai NOLOGIN. Worker tidak boleh memakai DATABASE_URL milik API. Buat login deployment khusus dan jadikan anggota role grup:

```sql
CREATE ROLE media_scanner_worker LOGIN;
GRANT media_scanner TO media_scanner_worker;
```

Password/credential login hanya dibuat dan disimpan melalui secret manager deployment. Jangan menaruh credential di repository, file konfigurasi contoh, atau log.

Set MEDIA_SCANNER_DATABASE_URL ke koneksi PostgreSQL khusus media_scanner_worker. Role grup hanya diberi:

- SELECT media_assets untuk membaca storage key dan metadata authoritative.
- UPDATE kolom scan state/provenance dan delivery latch yang diperlukan.
- SELECT/INSERT Outbox serta UPDATE kolom lease, retry, dan terminal status.
- INSERT AuditEvent.

Jangan berikan membership media_scanner kepada role aplikasi/API umum. guard_media_asset_runtime_lifecycle memeriksa membership database aktif sebelum menerima perubahan scan state.

### Identitas basis data persetujuan/penyajian

Migration membuat role grup `media_delivery_manager` sebagai NOLOGIN. Runtime API tidak memakai DATABASE_URL umum untuk perubahan visibility; provision login khusus:

```sql
CREATE ROLE media_delivery_manager_worker LOGIN;
GRANT media_delivery_manager TO media_delivery_manager_worker;
```

Set `MEDIA_DELIVERY_DATABASE_URL` ke login tersebut. Haknya dibatasi untuk mengunci/membaca MediaAsset, mengubah hanya visibility dan delivery-revocation latch, memvalidasi asosiasi CMS/Catalog, menulis kolom referensi IdempotencyRecord, AuditEvent, dan Outbox. Migration response snapshot mencabut table-level SELECT/INSERT pada `idempotency_records` dan memberi column-level grant yang tidak mencakup `response_snapshot`. Role aplikasi umum tidak dapat mengubah visibility atau membuka latch. Setiap perintah MakeMediaPublic tetap memvalidasi permission user, fresh TOTP step-up, reason, expectedUpdatedAt, owner association, CLEAN, object version, dan deletion latch sebelum commit.

### Identitas worker pembatalan cache

Migration menyediakan role grup `media_cache_invalidation` sebagai NOLOGIN untuk mode provider. Hanya jika cache eksternal dipakai, provision login worker khusus:

```sql
CREATE ROLE media_cache_invalidation_worker LOGIN;
GRANT media_cache_invalidation TO media_cache_invalidation_worker;
```

Set `MEDIA_CACHE_INVALIDATION_DATABASE_URL` ke login tersebut. Role hanya dapat membaca event Outbox, asosiasi/revision CMS, dan versi turunan; mengubah status/lease/retry Outbox; serta menulis AuditEvent. Role tidak dapat mengubah visibility atau scan state. Pada V1 lokal, variabel ini tidak diperlukan dan worker tidak dijalankan.

Worker menginvalidasi event `media.asset.public_delivery_approved.v1`, downgrade `media.asset.scan_state_changed.v1` ke REJECTED/QUARANTINED, `cms.content.published.v1`/`cms.content.unpublished.v1` untuk PAGE atau SITE_CONFIGURATION, `catalog.travel_product.published.v1`/`catalog.travel_product.unpublished.v1` untuk TRAVEL_PRODUCT, serta `cms.team_member.published.v1`, `.unpublished.v1`, `.archived.v1`, dan `.reordered.v1` untuk TEAM_MEMBER_PROFILE. Event owner di-resolve ke seluruh media asset yang pernah terasosiasi, lalu setiap asset dan object version ditargetkan secara idempoten ke adapter. Pada `MEDIA_STORAGE_ADAPTER=local`, worker invalidasi tidak dijalankan karena endpoint penyajian publik membaca status terkini dari PostgreSQL pada setiap request dan mengirim header no-store. Worker dan identitas database khusus ini hanya diaktifkan pada mode provider yang benar-benar memakai cache eksternal.

### Identitas basis data worker pembersihan

Migration membuat role grup media_cleanup_worker sebagai NOLOGIN. Provision login khusus dan jangan gunakan DATABASE_URL API, scanner, atau variant worker:

```sql
CREATE ROLE media_cleanup_worker_login LOGIN;
GRANT media_cleanup_worker TO media_cleanup_worker_login;
```

Set MEDIA_CLEANUP_DATABASE_URL ke koneksi login cleanup tersebut. Role membutuhkan SELECT terbatas untuk MediaAsset, UploadIntent, MediaAssetVariant, RetentionSubject/Assignment, LegalHoldSubject/Case, seluruh asosiasi CMS/Catalog/Finance, dan Outbox; UPDATE hanya untuk lease/status Outbox, state cleanup UploadIntent, serta deletion latch MediaAsset. Privilege UPDATE(id) pada tabel retensi/Legal Hold hanya untuk row locking; trigger immutable mencegah perubahan isi subject/assignment. INSERT Outbox dibatasi ke kolom yang diperlukan untuk membuat cleanup candidate. Role tidak dapat membaca RestrictedEvidence atau mengubah scan state/visibility.

Konfigurasi worker:

- `MEDIA_CLEANUP_DATABASE_URL` untuk koneksi database khusus.
- `MEDIA_STORAGE_ADAPTER=local` untuk V1; `MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, dan `MEDIA_STORAGE_PUBLIC_BASE_URL` harus sama dengan konfigurasi API agar worker memakai persistent filesystem dan konfigurasi adapter yang sama.
- `MEDIA_STORAGE_GATEWAY_URL` dan `MEDIA_STORAGE_GATEWAY_API_KEY` hanya diperlukan pada mode provider.
- `MEDIA_PUBLIC_DELIVERY_GATEWAY_URL` dan `MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY` hanya diperlukan pada mode provider; mode lokal melakukan no-op invalidation karena public GET selalu memeriksa database dan no-store.

Worker melakukan sweep AUTHORIZED yang telah kedaluwarsa menjadi EXPIRED dan membuat Outbox cleanup candidate. Penghapusan tetap mensyaratkan intent REVOKED/EXPIRED yang belum diklaim, retention assignment MEDIA_ASSET/DELETE yang sudah melewati retained_until, tidak ada source association, tidak ada Legal Hold aktif, dan exact object version atau bukti provider bahwa quarantine key kosong. Reservation bersifat irreversible; setelah reservation, claim/association/delivery dan penambahan Legal Hold/retention assignment harus ditolak. Kegagalan/ambiguitas provider mempertahankan latch dan masuk retry/dead-letter; jangan menghapus key tanpa versi atau menganggap timeout sebagai konfirmasi.

Belum ada konfigurasi durasi retensi atau dasar hukum default pada repository. RetentionSubject/RetentionAssignment hanya boleh dibuat melalui proses approval yang berwenang dengan policy dan approval reference nyata. Upload yang sudah UPLOADED harus direvoke oleh owner sebelum cleanup; `retained_until` dihitung pada assignment dari policy dan start event yang disetujui (bila memakai `uploaded_at`). Worker hanya memeriksa due date tersebut; tidak ada grace period default atau hitungan terpisah.

### Kontrak kapabilitas unggah langsung

Media Storage Gateway menyediakan `POST /v1/upload-targets`. Request JSON berisi `storageKey`, `mimeType`, `sizeBytes`, `checksumSha256`, `expiresAt`, dan `createOnly: true`. Response wajib berbentuk:

```json
{
  "method": "PUT",
  "url": "https://storage-provider.example/upload-capability",
  "headers": {
    "content-type": "image/png"
  },
  "expiresAt": "2030-01-01T00:15:00.000Z"
}
```

- `method` wajib `PUT` atau `POST`. Ini adalah metode HTTP untuk mengirim byte file secara langsung, bukan metode request API gateway. Gateway mengembalikan nilai provider yang benar-benar berlaku; API tidak menebak atau mengubahnya.
- Transfer memakai raw file bytes sebagai request body, bukan JSON dan bukan multipart/form-data. Adapter penyedia wajib memastikan metode, URL, dan headers yang diterbitkan cocok dengan bentuk transfer ini.
- Capability harus terikat pada satu quarantine storage key, MIME, ukuran, checksum, dan expiry yang diminta. `createOnly: true` wajib mencegah overwrite objek/quarantine key yang sudah ada.
- URL harus HTTPS, tanpa userinfo atau fragment. Headers hanya boleh memuat nama header capability yang diizinkan gateway; jangan mengirim header aplikasi/session/CSRF ke storage provider.
- Browser melakukan transfer ke `uploadTarget.url` dengan `uploadTarget.method`, seluruh `uploadTarget.headers`, raw File body, `credentials: 'omit'`, dan redirect error. Browser tidak boleh mengirim session cookie atau CSRF token aplikasi ke origin storage.
- Provider CORS harus mengizinkan origin Admin yang dikonfigurasi saat deployment, method PUT/POST yang diterbitkan, dan headers capability yang dikembalikan. Jangan menggunakan wildcard origin bersama credentials.
- API menolak response yang tidak memiliki method, method selain PUT/POST, URL tidak aman, expiry tidak valid, atau headers tidak sesuai allowlist. Response capability tidak boleh dicatat ke log atau disimpan setelah expiry.
- Setelah transfer berhasil, browser memanggil endpoint API `complete`; endpoint tersebut tetap memverifikasi ukuran, MIME, checksum, dan object version di sisi server. Keberhasilan transfer browser bukan bukti upload sudah tervalidasi atau aman.

Jika deployment memilih object storage eksternal, vendor belum dipilih. Adapter provider wajib mengimplementasikan kontrak netral ini dan menjalani uji upload/complete pada staging sebelum integrasi eksternal dinyatakan siap produksi. Pilihan tersebut bukan prasyarat NUN V1 yang menggunakan filesystem lokal.

### Adapter aliran pratinjau Admin privat

`MediaStorageGateway` menyediakan `POST /v1/object-versions/read` sebagai jalur server-to-server untuk membaca byte safe variant secara streaming. Request berisi `storageKey` pada prefix `private/derived/` dan exact `objectVersion`; autentikasi wajib memakai `MEDIA_STORAGE_GATEWAY_API_KEY`. Response adalah raw body `image/jpeg` atau `image/png` dengan `Content-Length` bila tersedia. Endpoint tidak boleh redirect, tidak boleh mengembalikan signed/public URL, tidak boleh mengubah object, dan harus mengirim byte untuk versi yang diminta secara persis. Runtime membatasi stream maksimum 10 MiB dan menolak content encoding selain identity. Endpoint Admin hanya memanggil adapter setelah session/permission, current DRAFT owner-revision association, purpose `CMS_CONTENT`, scan `CLEAN`, deletion latch kosong, serta `PUBLIC_DISPLAY` variant yang cocok dengan pinned source version/checksum tervalidasi. Binary diproxy melalui response Admin `private, no-store` + `nosniff`; capability storage tidak pernah dikirim ke browser. Adapter provider untuk endpoint ini wajib diuji pada staging sebelum preview dinyatakan siap produksi.

### Penyajian publik lokal V1

Pada `MEDIA_STORAGE_ADAPTER=local`, backend membentuk URL dari `MEDIA_STORAGE_PUBLIC_BASE_URL` dan menyediakan route `GET /public/media/:mediaAssetId/:profile/:objectVersion`. Profile yang diterima hanya `PUBLIC_THUMBNAIL` dan `PUBLIC_DISPLAY`; original/quarantine/private read tidak dapat diakses melalui route ini. Setiap request memeriksa `MEDIA_PUBLIC_READ_DATABASE_URL` menggunakan role read-only `media_public_delivery`, lalu memvalidasi asset `PUBLIC` dan `CLEAN`, latch pemblokiran/penghapusan kosong, asosiasi owner/revision yang masih published, serta variant dengan source version/checksum dan object version yang tepat. File dialirkan dari `private/derived/` setelah pemeriksaan tersebut.

Respons mengirim `Cache-Control: private, no-store, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Accel-Expires: 0`, `X-Content-Type-Options: nosniff`, dan `Referrer-Policy: no-referrer`. Jangan mengonfigurasi Nginx/reverse proxy untuk meng-cache route ini. Pada mode lokal, invalidasi gateway adalah no-op; unpublish, revoke, scan downgrade, dan deletion latch langsung menutup akses pada pemeriksaan DB request berikutnya. `MEDIA_STORAGE_PUBLIC_BASE_URL` wajib HTTPS di luar test dan harus menunjuk prefix API backend yang benar.

### Adapter penyajian publik/CDN

Konfigurasikan pasangan secret berikut hanya setelah provider CDN/origin dipilih dan diverifikasi pada staging:

- `MEDIA_PUBLIC_DELIVERY_GATEWAY_URL`: root HTTPS endpoint adapter penyajian publik.
- `MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY`: bearer credential dari secret manager.

Adapter menyediakan:

- `POST /v1/public-references`: input mediaAssetId, profile, private derived storageKey, dan exact objectVersion; output URL HTTPS publik opaque serta objectVersion yang sama. Adapter hanya boleh mengarahkan ke safe variant yang dipin dan harus mempertahankan origin privat.
- `POST /v1/cache-invalidations`: input mediaAssetId, daftar object version, dan idempotencyKey; output `accepted=true` hanya setelah invalidation diterima untuk semua cache key terkait.

Runtime hanya mengembalikan `PublicMediaRef.url` setelah query asosiasi revision published memverifikasi purpose, visibility PUBLIC, CLEAN, latch kosong, deletion latch kosong, serta source version/checksum varian cocok. Query dipisah untuk PageRevision, SiteConfigurationRevision, dan TravelProductRevision; tidak ada endpoint generik yang menerima storage key atau media ID sebagai bukti publikasi. Adapter tidak boleh mengubah visibility atau scan state.

### Identitas basis data pembacaan publik

Public GET tidak memakai login approval. Migration membuat role `media_public_delivery` sebagai NOLOGIN; provision login read-only terpisah:

```sql
CREATE ROLE media_public_delivery_worker LOGIN;
GRANT media_public_delivery TO media_public_delivery_worker;
```

Set `MEDIA_PUBLIC_READ_DATABASE_URL` ke login tersebut. Role hanya mendapat SELECT atas MediaAsset, MediaAssetVariant, association CMS/Catalog, owner, dan revisi yang telah diterbitkan. Role ini tidak dapat mengubah visibility/latch, scan status, object version, Outbox, atau AuditEvent.

### Pemindaian virus

Untuk V1 lokal, gunakan `MEDIA_SCANNER_ADAPTER=clamav`, `MEDIA_STORAGE_ADAPTER=local`, `MEDIA_SCANNER_DATABASE_URL`, `MEDIA_CLAMAV_HOST` (default `127.0.0.1`), dan `MEDIA_CLAMAV_PORT` (default `3310`), serta daemon ClamAV pada jaringan privat/loopback. Mode ini membaca object quarantine exact-version melalui filesystem lokal dan tidak memerlukan gateway scanner eksternal.

Mode provider dapat menggunakan pasangan `MEDIA_SCANNER_GATEWAY_URL` (root HTTPS) dan `MEDIA_SCANNER_GATEWAY_API_KEY` (bearer secret dari secret manager). Worker memanggil POST /v1/scans dengan storageKey, objectVersion, MIME, ukuran, dan . Adapter wajib membaca objek privat berdasarkan exact objectVersion, bukan key terbaru. Response wajib mengembalikan object version yang sama, status CLEAN, REJECTED, atau QUARANTINED, nama engine, versi engine, dan result code. Worker menolak mismatch versi atau response yang tidak valid.

Scanner gateway tidak boleh membuat objek publik, mengembalikan URL baca publik, atau mengubah object version. Semua perubahan status dan provenance ditulis worker melalui role database khusus.

### Identitas database variant worker

Migration membuat role grup `media_variant_processor` sebagai NOLOGIN. Buat login deployment terpisah; jangan gunakan login scanner atau DATABASE_URL API:

```sql
CREATE ROLE media_variant_worker LOGIN;
GRANT media_variant_processor TO media_variant_worker;
```

Simpan credential hanya di secret manager dan set `MEDIA_VARIANT_DATABASE_URL` ke koneksi khusus login tersebut. Hak role grup dibatasi untuk membaca metadata MediaAsset, mengambil row lock dengan privilege UPDATE hanya pada kolom identity yang tidak dapat diubah, mengklaim/menyelesaikan Outbox, membaca/menulis MediaAssetVariant, dan menulis AuditEvent. Role ini tidak mendapat UPDATE pada scan state, object version, visibility, atau deletion latch.

### Pemeriksaan byte dan safe image variants

Untuk V1 lokal, `MEDIA_STORAGE_ADAPTER=local` mengaktifkan pemrosesan JPEG/PNG melalui decoder `jpeg-js` dan `pngjs` di dalam `MediaVariantWorker`; konfigurasi `MEDIA_VARIANT_DATABASE_URL` dan filesystem lokal yang sama wajib tersedia. Jalur ini tidak memerlukan layanan pemrosesan gambar eksternal.

Mode provider dapat memakai pasangan `MEDIA_IMAGE_PROCESSING_GATEWAY_URL` (root HTTPS) dan `MEDIA_IMAGE_PROCESSING_GATEWAY_API_KEY` (bearer secret dari secret manager). Kontrak adapter adalah POST /v1/image-inspections. Input menunjuk storageKey privat dan objectVersion yang sudah dipin, beserta metadata ekspektasi dari MediaAsset. Adapter wajib membaca byte versi tersebut (bukan key terbaru), mendeteksi format dari byte aktual, memverifikasi checksum/ukuran, menolak file rusak dan decompression bomb, membatasi dimensi maksimal 12.000 px per sisi dan total 40 MP, menghapus EXIF/lokasi, menormalisasi orientasi, lalu menghasilkan dua turunan immutable: PUBLIC_THUMBNAIL dan PUBLIC_DISPLAY.

Turunan tetap ditulis ke prefix privat `private/derived/`; nama profil tidak memberi izin publik. Response harus mengikat source object version dan checksum yang sama, mengonfirmasi EXIF removal/orientation normalization, menyertakan dimensi aktual, serta metadata exact-version dan untuk kedua varian. Runtime menolak response yang tidak lengkap, versi sumber berbeda, dimensi di luar batas, profil ganda/hilang, atau key varian di luar prefix privat. Gateway ini belum menjadi jalur delivery dan tidak dengan sendirinya mengubah visibility MediaAsset.

Worker variant mengonsumsi event `media.asset.scan_state_changed.v1` hanya ketika transisi `PENDING_SCAN -> CLEAN`. Worker mengunci pesan Outbox, memeriksa ulang purpose, scan status, object version, checksum, dan deletion latch; pemrosesan byte dilakukan di luar transaksi terhadap versi sumber yang dipin. Setelah hasil valid, worker mengunci ulang pesan dan MediaAsset lalu memasukkan kedua profil dalam satu transaksi bersama AuditEvent dan penyelesaian Outbox. Proses memakai lease 90 detik, batch maksimal lima, idempotensi dengan perbandingan metadata persis, exponential backoff, dan dead-letter setelah delapan percobaan. Kegagalan atau mismatch tidak pernah membuka akses publik.

### Pemrosesan Outbox scanner

Worker scanner mengklaim media.asset.scan_requested.v1 memakai FOR UPDATE SKIP LOCKED, lease 45 detik, dan batch maksimal 10. Setelah hasil scanner diterima, satu transaksi:

1. Mengunci Outbox message lalu MediaAsset.
2. Memastikan object version masih sama dan status masih PENDING_SCAN.
3. Menyimpan terminal scan status dan provenance.
4. Menulis MEDIA_ASSET_SCAN_COMPLETED AuditEvent.
5. Menulis media.asset.scan_state_changed.v1.
6. Menandai scan request sebagai PROCESSED.

Kegagalan transient dijadwalkan ulang dengan exponential backoff; setelah delapan attempt, message masuk DEAD_LETTER dan AuditEvent kegagalan dibuat. Jangan mengubah asset menjadi CLEAN secara manual untuk melewati scanner.

### Operasional fail-closed

Pada mode lokal, scanner ClamAV memerlukan `MEDIA_SCANNER_ADAPTER=clamav`, `MEDIA_SCANNER_DATABASE_URL`, `MEDIA_STORAGE_ADAPTER=local`, konfigurasi filesystem (`MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, `MEDIA_STORAGE_PUBLIC_BASE_URL`), dan daemon ClamAV yang tersedia. Variant worker memerlukan `MEDIA_VARIANT_DATABASE_URL` serta filesystem yang sama. Cleanup worker juga memakai konfigurasi filesystem yang sama. Public read memerlukan `MEDIA_PUBLIC_READ_DATABASE_URL`; kegagalan koneksi atau ketidakcocokan publikasi/versi harus gagal tertutup. Cache invalidation eksternal tidak diperlukan pada mode lokal karena setiap request memeriksa PostgreSQL dan tidak di-cache.

Pada mode provider, pasangan database URL/gateway URL/API key scanner, variant, storage, dan penyajian publik harus lengkap sesuai worker yang diaktifkan. Public read gagal tertutup jika read database atau penyajian publik adapter tidak tersedia. Asset tetap PENDING_SCAN dan tidak boleh dipublikasikan atau diklaim sebagai CLEAN.

Role `media_delivery_manager`, `media_public_delivery`, dan `media_cleanup_worker` disiapkan terpisah untuk approval, public read, dan cleanup. Jangan memberikan role tersebut kepada scanner atau variant worker.

## Backup dan Pemulihan

> Cakupan kontrak: Backup/Recovery V1 mencakup recovery set PostgreSQL + Media Storage terenkripsi, verifikasi integritas artifact, prosedur restore/quarantine, serta target pengembangan pencadangan terjadwal, off-site copy, dan controlled restore. Perintah manual `backup:runtime create` dan `backup:runtime verify` didefinisikan pada §11 sebagai kemampuan CLI lokal; keberadaan command tidak menyatakan backup production atau restore drill telah dibuktikan. Provider hosting, penyimpanan off-site, jadwal, retensi backup, RPO, dan RTO harus ditetapkan melalui keputusan deployment.

### 1. Tujuan dan batas

Backup & Recovery melindungi ketersediaan data dan memungkinkan satu instalasi dipulihkan setelah kehilangan server, kerusakan database, kegagalan media storage, kesalahan operator, atau insiden keamanan.

Sasaran desain V1 mencakup pencadangan terjadwal, salinan off-site, verifikasi backup, manual export melalui Admin CMS, serta restore terkendali dengan pemeriksaan pasca-restore. Setiap kemampuan harus dibuktikan sesuai acceptance dan deployment gate; status implementasi aktual dicatat hanya pada Implementation Progress. V1 **tidak membangun Recovery Control Journal (RCJ) independen** dan tidak mengklaim dapat merekonstruksi otomatis seluruh perubahan keamanan yang terjadi setelah titik backup.

Backup bukan audit log, bukan arsip permanen untuk data yang telah dihapus, dan bukan pengganti kebijakan retensi/legal hold.

### 2. Cakupan pencadangan

Setiap instalasi memiliki backup terpisah yang mencakup:

1. **PostgreSQL** — dump/snapshot konsisten untuk database instalasi, termasuk schema, data, migration state, dan metadata yang diperlukan untuk restore.
2. **Media Storage** — file sumber dan varian media yang masih menjadi bagian dari data aktif, termasuk manifest object/version/checksum yang diperlukan untuk memverifikasi referensi.
3. **Recovery manifest** — identitas instalasi, waktu/titik backup, versi aplikasi/schema, cakupan database dan media, format, checksum, encryption key version reference, serta hasil verifikasi. Manifest tidak berisi secret atau PII yang tidak diperlukan.

Database dan media harus dicadangkan sebagai satu recovery set yang dapat direkonsiliasi. Jika provider tidak mendukung snapshot serentak, manifest harus mencatat titik waktu/cakupan masing-masing dan restore wajib memeriksa split-point secara eksplisit.

### 3. Pencadangan otomatis dan salinan di lokasi terpisah

- Backup berjalan otomatis sesuai jadwal yang ditetapkan saat deployment berdasarkan RPO, ukuran data, kapasitas, biaya, dan kemampuan provider. Jadwal final tidak diasumsikan sebelum keputusan deployment.
- Backup PostgreSQL dan Media Storage dijalankan per instalasi; tidak ada backup lintas klien.
- Backup dienkripsi saat transit dan tersimpan. Kredensial backup dan key/encryption material dikelola terpisah dari database runtime.
- Salinan off-site disimpan di failure domain terpisah dari VPS utama. Penyimpanan di direktori lain pada VPS yang sama bukan off-site backup.
- AWS bukan persyaratan. Provider dapat berupa object storage atau layanan backup lain yang memenuhi durability, access control, encryption, dan restore requirements.
- Proses backup memiliki timeout, retry terbatas, idempotency, kapasitas/ruang yang dipantau, dan alert untuk kegagalan atau backup yang melewati freshness target.
- Backup yang gagal atau belum diverifikasi tidak boleh ditampilkan sebagai backup siap-restore.

### 4. Verifikasi cadangan

Verifikasi minimum:

- Proses menghasilkan artifact dan manifest yang lengkap.
- Checksum/ukuran dan encryption metadata cocok.
- Database dump dapat dibaca dan lolos pemeriksaan format/integritas.
- Media manifest menunjuk object/version yang tersedia dan checksum dapat diverifikasi.
- Recovery set database/media memiliki installation reference yang sama.
- Restore drill berkala membuktikan artifact benar-benar dapat dipulihkan; status backup sukses saja bukan bukti restore berhasil.

Hasil verifikasi, waktu, versi, ukuran, dan alasan kegagalan dicatat dalam backup history. Status tidak boleh disimpulkan dari keberadaan file semata.

### 5. Ekspor manual melalui Admin CMS

Target System Backup pada Admin CMS menyediakan permintaan export database bagi Owner yang berwenang setelah fitur CMS backup/export diimplementasikan dan diaktifkan.

- CMS meminta backend membuat export; database credential dan proses dump tidak pernah dijalankan di browser.
- Backend membuat artifact terenkripsi atau protected export, memverifikasi hasilnya, lalu menyediakan download terbatas dan berumur pendek.
- Aksi export memerlukan autentikasi aktif, permission Owner khusus, step-up MFA/reason sesuai security policy, rate limit, dan AuditEvent.
- Download tidak boleh membuat permanent public URL. Link/token bersifat short-lived, single-purpose, dan tidak dicatat pada log.
- File export mengandung data sensitif; akses, penyimpanan lokal, dan penghapusan salinannya menjadi tanggung jawab Owner sesuai kebijakan.
- Manual export adalah pelengkap, bukan pengganti automatic backup atau off-site copy.
- V1 menyediakan alur **Backup & Pemulihan CMS yang terkendali untuk Owner**: backup manual, download recovery set, upload recovery set, verifikasi/preflight, review metadata, konfirmasi eksplisit, status proses, dan post-restore sign-off. Ini bukan tombol restore bebas: restore hanya dapat dijalankan setelah seluruh runtime preflight dan kontrol maintenance/quarantine lulus. Admin tidak memperoleh akses ini.
- CMS tidak mengakses database credential, encryption key, filesystem path, storage key, atau raw manifest sensitif. File backup bukan MediaAsset dan tidak masuk Media Library/scanner/purpose CMS_CONTENT.
- Bila instalasi tidak memenuhi prasyarat restore (single API process, local persistent media/backup roots yang sama untuk seluruh workload, kemampuan PostgreSQL staging/swap, dan seluruh worker dapat dihentikan/dikoordinasikan), CMS tetap dapat menampilkan status/menolak restore secara fail-closed; jangan menawarkan tombol yang tidak aman.

### 6. Admin CMS — Pencadangan Sistem

Jika fitur System Backup CMS diaktifkan, CMS hanya menampilkan informasi yang disediakan backend dan tidak menjalankan backup sendiri.

#### Cadangan basis data

- Status backup PostgreSQL terakhir.
- Jadwal/konfigurasi backup yang aktif.
- Waktu terakhir, ukuran, dan hasil verifikasi.

#### Cadangan media

- Status backup Media Storage terakhir.
- Waktu terakhir, ukuran/cakupan, dan hasil verifikasi.

#### Ekspor manual

- Owner dapat meminta export database.
- CMS menampilkan status pekerjaan dan menyediakan download ketika artifact sudah diverifikasi.
- Kegagalan export ditampilkan tanpa membocorkan detail internal atau secret.

#### Riwayat pencadangan

- Waktu mulai/selesai.
- Jenis dan cakupan backup.
- Status: RUNNING, SUCCEEDED, FAILED, atau VERIFICATION_FAILED.
- Ukuran dan checksum/manifest reference yang aman untuk ditampilkan.
- Lokasi/tujuan penyimpanan dalam bentuk label aman, bukan credential, bucket secret, atau storage key.
- Hasil verifikasi dan alasan kegagalan yang telah disanitasi.

CMS tidak menampilkan database connection string, storage locator, encryption key, credential, atau raw backup manifest sensitif.

### 7. Pemulihan terkendali

Operasi CLI create/restore/recover juga memerlukan environment sementara `BACKUP_MAINTENANCE_CONFIRMED=true` sebagai konfirmasi maintenance window. Jangan menyimpannya sebagai nilai permanen di `.env`/`.env.example`; set hanya pada proses operator yang menjalankan operasi tersebut.

Restore dijalankan dari CMS oleh Owner, sedangkan backend mengorkestrasi pekerjaan teknis. CMS hanya memulai proses; ia tidak menjalankan SQL, command, atau operasi filesystem di browser.

1. Owner mengunggah satu file recovery set portabel melalui endpoint terautentikasi. Backend menulis secara streaming ke private persistent backup root dengan batas ukuran, nama file server-side, dan no-store; upload tidak melewati MediaAsset.
2. Backend memeriksa archive entry allowlist, path traversal, symbolic/hard link, special file, ukuran/rasio ekstraksi, format manifest, installation ID, backup ID, schema/application compatibility, HMAC, AES-256-GCM authentication tag, dan checksum database/media. File yang tidak cocok ditolak sebelum ada perubahan layanan.
3. CMS menampilkan metadata aman (instalasi, waktu backup, versi/cakupan, ukuran, hasil verifikasi, dan peringatan kehilangan perubahan setelah titik backup). Tidak menampilkan secret, connection string, storage locator, key, atau raw manifest.
4. Sebelum konfirmasi, backend memastikan deployment memenuhi restore capability preflight, hanya ada satu restore aktif, tidak ada operasi maintenance lain, dan dapat membuat encrypted safety backup dari state aktif. Jika salah satu gagal, restore ditolak dan data aktif tidak disentuh.
5. Owner membaca ringkasan, mengisi reason, melakukan fresh MFA step-up, dan mengetik konfirmasi yang memuat backup ID. Upload/verifikasi saja tidak mengubah data aktif; hanya endpoint confirm yang memulai restore.
6. Backend memperoleh exclusive filesystem lock, menulis maintenance/quarantine marker yang persisten di luar database target, menolak seluruh request publik/mutasi, menunggu mutasi aktif selesai, menghentikan seluruh worker dan external side effect, serta menunggu batch/lease aktif selesai. Semua proses harus memakai marker/lock yang sama; multi-instance atau worker terpisah tanpa koordinasi membuat fitur restore tidak tersedia.
7. Backend membuat safety recovery set terenkripsi dari database dan media aktif, lalu memulihkan database dan media yang diunggah ke target staging terisolasi. Tidak ada overwrite pada database/media aktif selama tahap ini. Target database harus cocok dengan installation, role, schema, dan migration compatibility.
8. Setelah verifikasi staging berhasil, backend melakukan controlled swap database dan media dengan journal/status filesystem yang durable. Database/media lama dipertahankan sebagai rollback set. Jika salah satu swap, reconnect, atau pemeriksaan gagal, backend mencoba rollback ke state lama; jika rollback tidak dapat dibuktikan berhasil, instalasi tetap quarantine/non-public.

**Crash recovery dan journal consistency:** pada startup, maintenance marker + restore journal menjadi pasangan kontrol yang wajib konsisten. Marker RESTORE dengan journal non-terminal melanjutkan recovery/quarantine sesuai fase journal. Journal non-terminal tanpa marker harus menghentikan startup fail-closed; API/public traffic/worker tidak boleh dibuka. Job `QUEUED`/`RUNNING` tanpa marker dan tanpa journal membuktikan swap belum dimulai: tandai `FAILED` dengan AuditEvent, pertahankan bundle, dan izinkan Owner melakukan confirm ulang setelah preflight, reason, fresh MFA, exact backup-ID phrase, serta Idempotency-Key baru. Journal terminal `RELEASED`/`ROLLED_BACK` dari restore sebelumnya tidak boleh dianggap sebagai journal job baru. Kondisi journal/marker ambigu tidak boleh di-retry atau dibuka secara manual melalui CMS. 9. Semua Prisma/worker database pool harus diputus dan dibangun ulang terhadap database yang telah dipulihkan sebelum worker/request diaktifkan. Session hasil restore dianggap tidak tepercaya dan invalidasi dilakukan sebelum akses normal. 10. Setelah pemulihan, CMS hanya membuka recovery workspace terbatas untuk Owner yang memulai restore (one-time recovery capability, terikat restore ID/aktor, short-lived, tidak memberi akses ke data bisnis). Owner meninjau checklist post-restore dan menandatangani pembukaan kembali hanya setelah pemeriksaan bagian 8 lengkap. Jika Owner identity/RBAC/MFA tidak dapat diverifikasi dari data yang dipulihkan dan sumber tepercaya, layanan tetap quarantine dan memerlukan prosedur pemulihan deployment; jangan melewati MFA atau membuat default account. 11. Setelah Owner sign-off, backend menghapus maintenance marker, mengaktifkan kembali API/worker/public traffic secara bertahap, dan mempertahankan safety backup serta bukti proses sesuai retention policy. Semua tahap dicatat pada local recovery journal yang private; AuditEvent ditulis sebelum restore dan kembali dicatat pada database hasil restore bila aman, tetapi tidak diklaim sebagai jurnal independen pasca-backup.

Jika sumber data tepercaya untuk merekonsiliasi perubahan setelah backup tidak tersedia, layanan tetap dikarantina sampai Owner memutuskan pemulihan alternatif yang dapat dipertanggungjawabkan. Snapshot lama tidak memuat perubahan setelah snapshot dan V1 tidak menjanjikan zero data loss.

Jika sumber data tepercaya untuk merekonsiliasi perubahan setelah backup tidak tersedia, layanan tetap dikarantina sampai Owner/operator memutuskan pemulihan alternatif yang dapat dipertanggungjawabkan. Tidak boleh mengklaim bahwa snapshot lama memuat perubahan setelah snapshot.

### 8. Verifikasi setelah pemulihan dan karantina

Setelah restore, instalasi berada pada mode quarantine/non-public. Autentikasi Admin, public session establishment, dan worker bisnis/destruktif tetap dihentikan sampai pemeriksaan selesai.

Pemeriksaan minimum:

- **Installation/schema:** identitas instalasi, database target, migration state, versi aplikasi, dan konfigurasi environment cocok.
- **Secrets/keys:** key version yang diperlukan tersedia dan dapat digunakan; tidak ada secret dari environment lain.
- **Sessions:** seluruh session hasil restore dianggap tidak tepercaya. Operator melakukan invalidasi global melalui mekanisme deployment yang tersedia (termasuk rotasi session-signing/encryption secret bila sesuai implementasi) sebelum autentikasi dibuka.
- **Owner/Identity/RBAC/MFA:** status Owner, akun privileged, role assignment, dan MFA diverifikasi menggunakan sumber operasional tepercaya yang tersedia. Jika ada ketidakpastian, akses privileged tetap ditolak dan pemulihan akun dilakukan melalui prosedur deployment terverifikasi; jangan mengaktifkan default password, bypass MFA, atau menganggap snapshot sebagai bukti state terkini.
- **AuditEvent/Outbox:** periksa integritas record yang tersedia dan status command eksternal. Jangan mengirim ulang command ambigu tanpa rekonsiliasi provider/target; cegah duplicate side effect.
- **Media:** cocokkan database references, manifest, object versions, checksum, publikasi, dan deletion latch. Objek yang hilang/berbeda atau status yang ambigu tidak boleh dipublikasikan.
- **Legal Hold/retention/erasure:** verifikasi status menggunakan sumber tepercaya di luar snapshot bila tersedia. Bila status hold atau penghapusan tidak dapat dipastikan, tahan subject terkait dan nonaktifkan tindakan destruktif/retention worker sampai review selesai. Snapshot lama tidak membuktikan bahwa tidak ada hold atau deletion request yang dibuat setelah backup.
- **External providers:** verifikasi status pembayaran, refund, notifikasi, dan side effect yang mungkin terjadi setelah backup sebelum Outbox/worker dilanjutkan.

Traffic dibuka kembali hanya setelah seluruh pemeriksaan wajib lulus dan operator mencatat persetujuan. Jika bukti tidak cukup, pertahankan quarantine dan eskalasi; jangan mengubah ketidakpastian menjadi status sukses.

### 9. Batas jaminan V1 tanpa RCJ

- V1 tidak memiliki append-only security journal independen, write-ahead journal protocol, atau sumber replay otomatis untuk seluruh mutasi Identity/Legal Hold/Retention setelah backup point.
- Backup off-site melindungi salinan data dari kegagalan VPS, tetapi tidak dengan sendirinya mencegah rollback perubahan yang terjadi setelah backup.
- AuditEvent yang hanya berada dalam database yang dipulihkan dapat ikut kembali ke snapshot lama. Karena itu, AuditEvent bukan bukti independen atas seluruh aktivitas pasca-backup.
- Session invalidation, verifikasi Owner/RBAC/MFA, Outbox/provider reconciliation, dan Legal Hold/retention review merupakan langkah operasional pasca-restore. Bila tidak ada sumber tepercaya untuk memastikannya, layanan atau operasi terkait tetap dikarantina.
- V1 tidak menjanjikan zero data loss, automatic security-state reconstruction, atau immediate deletion dari backup immutable.
- RPO, RTO, jadwal, retensi backup, dan restore drill ditetapkan saat deployment dan disetujui Owner sebelum go-live.

### 10. Batas tanggung jawab

| Kemampuan                      | Backend/infrastruktur                                                                    | Admin CMS                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Automatic PostgreSQL backup    | Menjalankan                                                                              | Menampilkan status                                                                  |
| Automatic Media Storage backup | Menjalankan                                                                              | Menampilkan status                                                                  |
| Off-site copy                  | Menjalankan/memverifikasi                                                                | Menampilkan status                                                                  |
| Backup verification            | Menjalankan                                                                              | Menampilkan hasil                                                                   |
| Manual database export         | Membuat dan mengamankan artifact                                                         | Meminta dan mengunduh                                                               |
| Backup history                 | Menyediakan metadata                                                                     | Menampilkan                                                                         |
| Controlled restore             | Backend mengorkestrasi staging/swap/rollback; Owner memulai dan mengonfirmasi dari CMS   | Upload, review, explicit confirm + fresh MFA/reason; tidak ada restore Admin        |
| Post-Restore Verification      | Backend menjalankan pemeriksaan dan quarantine; Owner melakukan sign-off terbatas di CMS | Checklist, status, dan keputusan sign-off; tidak membuka akses bisnis sebelum lulus |

### 11. Runtime lokal tahap pertama

Dari root repository, tool internal dapat dijalankan melalui Rush dari folder package API: `cd apps/backend`, lalu `rushx backup:runtime -- create`, `verify <absolute-backup-set-directory-or-.zcbak-file>`, `preflight <absolute-.zcbak-file>`, `restore <absolute-.zcbak-file> <restore-id>`, `recover <restore-id>`, atau `finalize <restore-id>`. Owner tidak menjalankan terminal: CMS memanggil operasi runtime secara in-process setelah MFA dan maintenance fence. Implementasi command berada pada `apps/backend/src/commands/backup-runtime.ts`; gunakan Rush sebagai orchestrator workspace, bukan `pnpm --filter` langsung.

- `create` menjalankan `pg_dump` format custom untuk database instalasi dan `tar` untuk direktori `MEDIA_STORAGE_ROOT`; PostgreSQL ACL/grant disertakan agar restore tidak menghilangkan privilege role runtime. Owner asli tidak dipertahankan (`--no-owner`), tetapi ACL role yang diperlukan tetap direkam.
- Kedua artifact dienkripsi menggunakan AES-256-GCM sebelum disimpan pada `BACKUP_STORAGE_ROOT`. Recovery manifest v2 memuat installation ID, backup ID, waktu, application version, latest applied Prisma migration/schema version, database name + owner identity, database/media scope, ukuran, plaintext/ciphertext SHA-256, nonce, authentication tag, format, dan HMAC manifest; tidak menyimpan credential/secret/PII.
- Direktori backup wajib persisten, terpisah dari application release dan media root. Temporary plaintext berada pada direktori kerja mode 0700 dan dibersihkan setelah command selesai.
- `verify` memeriksa exact bundle entries, HMAC manifest, checksum artifact, autentikasi AES-GCM, kemampuan membaca PostgreSQL dump melalui `pg_restore --list`, dan struktur arsip media melalui `tar -tzf`; output menandai format dan restore compatibility. Format v1 lama (dibuat dengan `--no-acl`) tetap dapat diverifikasi sebagai arsip tetapi tidak boleh dipakai CMS restore. Format v2 hanya restore-compatible jika installation, application version, schema version, dan database owner cocok. `verify` tidak menjalankan restore ke database production dan bukan bukti restore drill.
- Konfigurasi CLI lokal tetap memerlukan `DATABASE_URL`, `MEDIA_STORAGE_ROOT`, `BACKUP_STORAGE_ROOT`, `BACKUP_INSTALLATION_ID`, dan `BACKUP_ENCRYPTION_KEY` (Base64 dari tepat 32 byte acak). CMS-managed backup/restore juga memerlukan private persistent control/recovery state pada backup root, PostgreSQL restore connection terpisah dengan privilege minimum untuk membuat/menukar database staging milik instalasi, serta tool `pg_dump`, `pg_restore`, dan `tar` pada host. `BACKUP_RESTORE_ENABLED` dan `BACKUP_RESTORE_TOPOLOGY_CONFIRMED` default false; keduanya harus true hanya setelah deployment preflight. `BACKUP_DATABASE_URL` adalah credential terpisah milik database owner/migration role yang sama dengan `databaseOwner` pada manifest; role ini harus merupakan non-superuser database owner/migration role yang sama dengan `databaseOwner` manifest, memiliki CREATEDB dan membership `pg_signal_backend`, serta ownership/membership atas database target. Jika database saat ini dimiliki superuser (mis. `postgres`), deployment harus lebih dulu memindahkan ownership secara terencana ke role non-superuser; preflight CMS fail-closed sampai itu selesai. Runtime role `DATABASE_URL` tetap least-privilege dan tidak diberi CREATEDB/superuser. Credential restore hanya berada di secret manager dan tidak pernah dikirim ke CMS/browser. `create` dan restore dijalankan setelah backend memperoleh maintenance fence. Fitur CMS restore hanya diaktifkan pada deployment satu API process dengan seluruh worker in-process, local Media Storage, dan satu persistent backup/control root yang sama; deployment harus secara eksplisit mengaktifkan `BACKUP_RESTORE_ENABLED=true` dan `BACKUP_RESTORE_TOPOLOGY_CONFIRMED=true` setelah uji staging. Jika ada replica API/worker terpisah, media provider eksternal, filesystem tidak persisten/shared, atau PostgreSQL tidak mengizinkan staging/swap/reconnect dengan aman, preflight menonaktifkan restore CMS. `pg_dump`, `pg_restore`, dan `tar` harus tersedia pada host.
- Credential database tidak dimasukkan ke argumen command atau output; koneksi memakai environment libpq. Jangan mengaktifkan command sebelum secret dan direktori persistent disiapkan.

Batas kontrak V1: backup dan restore manual melalui CMS Owner menjadi alur utama; CLI tetap merupakan tool teknis internal/test, bukan kebutuhan bagi Owner. Scheduler, off-site replication otomatis, alerting eksternal, dan automatic retention tetap di luar scope tanpa keputusan tambahan. Backup database dan media tidak membentuk snapshot atomik lintas PostgreSQL/filesystem; manifest mencatat titik/cakupan masing-masing dan tidak menjanjikan timestamp identik. Restore `preflight` memeriksa restore role dan deployment sebelum maintenance. Restore membuat safety backup, menyiapkan database + media di staging, memvalidasi schema/owner, lalu melakukan swap terkendali dengan rollback journal persisten. Sesudah swap, seluruh staff sessions dan public access grants dicabut; OutboxMessage PENDING dipindah ke DEAD_LETTER `RESTORE_RECONCILIATION_REQUIRED` agar tidak mengulang side effect otomatis. API reconnect hanya setelah `SWAP_COMPLETE`, tetap quarantine sampai Owner sign-off delapan butir (Owner/MFA, RBAC, sessions/grants, AuditEvent/Outbox, media, Legal Hold/retention, provider reconciliation, config/secrets). Recovery-only cookie digunakan untuk status/sign-off/rollback; tidak disimpan di localStorage. Database lama, media lama, dan safety backup dipertahankan. Restore tetap memerlukan staging/VPS restore drill; keberadaan tombol CMS bukan bukti backup production lengkap.

### 12. Parameter pencadangan yang ditetapkan per pemasangan

Untuk CMS-managed restore, deployment wajib membuktikan seluruh API/worker berada dalam satu maintenance boundary dan menggunakan backup/control root yang sama; PostgreSQL menyediakan hak terbatas untuk membuat serta menukar database staging milik instalasi; Media Storage menggunakan local persistent filesystem; dan supervisor/runtime dapat menjaga API tetap terkontrol selama maintenance serta membangun ulang pool setelah swap. Tidak ada asumsi bahwa managed PostgreSQL/provider mengizinkan operasi tersebut. Kegagalan satu preflight membuat restore CMS unavailable, bukan fallback ke restore langsung pada database aktif.

Nilai berikut ditetapkan oleh Owner/deployment operator untuk setiap instalasi sebelum production launch. Kontrak CLI lokal pada §11 tidak mengubah parameter ini menjadi bukti backup production, off-site copy, atau restore drill:

- Backup destination off-site; provider hosting/VPS dan deployment topology dimiliki [Kesiapan Operasional dan Deployment](./RuntimeOperations.md).
- Backup schedule, RPO, RTO, dan backup retention.
- Encryption/key custody untuk recovery set backup dan prosedur pemulihan key.
- Database/media backup consistency strategy.
- Batas akses, otorisasi, dan masa berlaku download export.
- Alerting untuk backup stale/failed.
- Restore drill, operator, approver, dan bukti hasil.
- Sumber operasional tepercaya untuk verifikasi perubahan Owner/Identity/RBAC, Legal Hold, retention, dan provider side effect setelah backup point.

Tidak ada provider AWS, VPS kedua, jadwal, biaya, RPO/RTO, atau durasi retensi yang diasumsikan telah dipilih. Kriteria acceptance backup CLI dan release gate dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md) — [Strategi Testing](../testing/TestingAndRelease.md); status eksekusi, exact SHA, environment, dan tanggal verifikasi hanya dicatat pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md).

### 13. Penegakan penghapusan dan anonimisasi saat pemulihan

Backup/PITR dan object versioning memiliki expiry schedule tersendiri; penghapusan dari database aktif tidak berarti seluruh backup langsung terhapus. Setiap erasure/anonymization tetap harus mengikuti policy dan lifecycle backup yang disetujui. V1 tidak memiliki deletion journal independen yang dapat merekonstruksi otomatis seluruh tindakan setelah restore point.

Setelah restore database atau Media Storage, instalasi wajib masuk quarantine/non-public mode dan seluruh autentikasi Admin/public session establishment serta worker bisnis/destruktif tetap ditutup. Operator memverifikasi titik restore, seluruh session hasil restore dianggap tidak tepercaya dan harus diinvalidasi sebelum autentikasi dibuka, lalu status Owner/Identity/RBAC/MFA, AuditEvent/Outbox, MediaAsset/object version, Legal Hold/retention, dan provider side effect direkonsiliasi menggunakan sumber operasional tepercaya yang tersedia. Snapshot lama tidak membuktikan bahwa session revoke, password/MFA change, RBAC revoke, Legal Hold, atau erasure yang terjadi setelah snapshot tidak pernah ada. Jika status hold/penghapusan tidak dapat dipastikan, tahan subject/target terkait dan nonaktifkan destructive worker sampai review selesai. Jika status privileged identity tidak dapat dipastikan, autentikasi privileged tetap ditutup sampai pemulihan akun dilakukan melalui prosedur deployment terverifikasi. Outbox PROCESSED dari snapshot tidak membuktikan target eksternal saat ini masih bersih; operator harus memeriksa provider/target state sebelum replay agar tidak membuat duplicate side effect. Split-point database/media restore wajib diverifikasi per target. Hanya setelah pemeriksaan dan persetujuan operator, layanan dapat dibuka. V1 tidak menjanjikan automatic replay atas semua perubahan pasca-backup atau immediate purge dari backup immutable; RPO/RTO, backup TTL, PITR window, object version expiry, dan sumber rekonsiliasi ditetapkan saat deployment.

#### 13.1 Rekonsiliasi pemulihan arsip bukti Finance

Pemulihan yang melibatkan FinanceEvidenceArchive belum siap menerima trafik hanya karena tombstone penghapusan generik sudah diputar ulang. Selama instalasi masih dalam karantina/tidak publik, rekonsiliasi wajib membandingkan (a) tombstone MediaAsset dan versi objek asli yang dipatok, (b) metadata FinanceEvidenceArchive serta versi objek arsip/checksum/panjang byte/MIME/referensi encryption key yang tepat, (c) seluruh pemetaan bertipe FinanceEvidenceArchiveSource terhadap FK sumber Finance yang masih aktif, dan (d) status Legal Hold termasuk pemetaan subject legacy yang belum terselesaikan. Metadata `VERIFIED` dengan objek arsip hilang/tidak cocok harus menyebabkan karantina penuh; objek arsip tanpa metadata atau source mapping yang sudah dikomit juga harus dikarantina. Jika objek asli yang telah dihapus muncul kembali dari backup, tolak delivery langsung dan terapkan kembali tombstone; jangan menghapus arsip valid. Jika arsip valid hilang pada pemulihan titik-pemisahan, pembacaan binary Finance tetap dinonaktifkan sampai integritas dipulihkan dari salinan tepercaya. Pertahankan kedua salinan saat hold aktif atau statusnya belum pasti. Rekonsiliasikan setiap target dan audit sebelum membuka trafik; storage key atau binary tidak boleh masuk log. Backup/versioning arsip khusus provider, expiry, pemulihan key, dan simulasi restore tetap menjadi gerbang deployment; penghapusan langsung dari backup immutable tidak dijanjikan.

## Importer Rekonsiliasi Finance

### Tujuan

Perintah ini mengimpor baris statement yang sudah dinormalisasi ke dalam `ReconciliationRecord` tanpa endpoint Admin. Setiap baris tetap melewati pemeriksaan typed source, currency, statement-line uniqueness, source lock, dan cumulative source ceiling yang sama dengan rekonsiliasi Admin.

Format input perintah adalah JSON normalisasi internal. Parser file bank/provider belum diikat ke vendor karena provider statement belum dipilih.

### Batas kepercayaan

Importer wajib memakai login PostgreSQL khusus `finance_reconciliation_importer`. Database trigger memeriksa `session_user`, bukan hanya nilai workload ID yang dikirim aplikasi. Trigger juga mencocokkan workload, batch, row, dan payload hash dari transaction-local settings dengan kolom yang disimpan. Login aplikasi biasa tidak dapat menyamar sebagai importer hanya dengan mengisi setting tersebut.

Buat login ini secara terpisah pada setiap database deployment:

```sql
CREATE ROLE finance_reconciliation_importer LOGIN PASSWORD '<secret-dari-secret-manager>';
GRANT CONNECT ON DATABASE <nama_database> TO finance_reconciliation_importer;
GRANT USAGE ON SCHEMA public TO finance_reconciliation_importer;
GRANT SELECT (id, scope, idempotency_key, request_hash, response_reference) ON TABLE idempotency_records TO finance_reconciliation_importer;
GRANT INSERT (id, scope, idempotency_key, request_hash, response_reference) ON TABLE idempotency_records TO finance_reconciliation_importer;
GRANT SELECT, INSERT ON TABLE reconciliation_records TO finance_reconciliation_importer;
GRANT INSERT ON TABLE audit_events TO finance_reconciliation_importer;
```

Ketentuan:

- Jangan jadikan role ini anggota role aplikasi.
- Jangan berikan hak `UPDATE`, `DELETE`, `TRUNCATE`, `CREATE`, atau akses tulis ke tabel sumber canonical.
- Jangan gunakan `DATABASE_URL` aplikasi untuk proses import.
- Simpan kredensial pada secret manager deployment, bukan file repository.
- Workload ID harus stabil untuk identitas worker tersebut. Command importer memvalidasi panjang maksimal 160 karakter (`apps/backend/src/commands/finance-reconciliation-import.ts`); kolom `created_by_workload_id` bertipe `VARCHAR(180)` pada migration migrasi rekonsiliasi Finance dan dipetakan Prisma sebagai `@db.VarChar(180)`. Batas input aplikasi dan panjang kolom adalah batas berbeda; nilai yang diterima aplikasi tetap muat pada kolom. Data Dictionary dan DDL Design harus mempertahankan kesesuaian dengan migration/schema contract.

Trigger `guard_reconciliation_record_insert` berjalan sebagai `SECURITY DEFINER` dengan `search_path` tetap agar dapat mengunci sumber canonical tanpa memberi importer hak update ke tabel sumber. Identitas login tetap diperiksa melalui `session_user`.

### Konfigurasi perintah

Set environment:

- `FINANCE_RECONCILIATION_IMPORT_DATABASE_URL`: connection string login khusus importer.
- `FINANCE_RECONCILIATION_IMPORT_WORKLOAD_ID`: identitas workload yang dicatat sebagai provenance.

Build API melalui Rush, lalu jalankan perintah dari project API:

```powershell
rush build --to @zirocraft/travel-api
rushx finance:reconciliation:import .\statement-batch.json
```

### Kontrak input

```json
{
  "batchReference": "bank-statement-2026-12-12-01",
  "rows": [
    {
      "rowReference": "line-000001",
      "sourceType": "PAYMENT_TRANSACTION",
      "sourceId": "00000000-0000-4000-8000-000000000001",
      "statementProvider": "BANK_X",
      "settlementAccountReference": "",
      "statementLineReference": "",
      "reconciledAmount": "100000.00",
      "currency": "IDR",
      "reconciledAt": "2026-12-12T10:00:00.000Z"
    }
  ]
}
```

`sourceType` menerima `PAYMENT_TRANSACTION`, `REFUND_PAYOUT`, `REFUND_PAYOUT_EXCEPTION`, atau `PAYMENT_EXCEPTION_RETURN`. Nilai `sourceId` harus UUID. Satu batch berisi 1–1000 baris dan `rowReference` harus unik dalam batch.

Validasi dan normalisasi mengikuti command pada `apps/backend/src/commands/finance-reconciliation-import.ts`:

- `batchReference` wajib berupa teks nonkosong maksimal 180 karakter; `rowReference` maksimal 180 karakter dan unik dalam batch.
- `FINANCE_RECONCILIATION_IMPORT_WORKLOAD_ID` wajib nonkosong maksimal 160 karakter; koneksi harus menghasilkan `session_user = finance_reconciliation_importer`.
- `sourceId` wajib UUID; `sourceType` harus salah satu enum yang disebutkan di atas.
- `statementProvider` di-trim dan di-uppercase, maksimal 80 karakter, lalu harus cocok dengan `[A-Z0-9._-]{2,80}`.
- `settlementAccountReference` dan `statementLineReference` di-trim, masing-masing 2–180 karakter.
- `reconciledAmount` harus bernilai positif, maksimal 12 digit integer dan 2 digit pecahan; command mengkanonisasi nominal menjadi dua angka desimal sebelum menghitung payload hash.
- `currency` di-trim dan di-uppercase, lalu harus tepat tiga huruf kapital.
- `reconciledAt` harus dapat diparse sebagai timestamp valid dan tidak boleh berada di masa depan; nilai yang disimpan dinormalisasi ke ISO 8601 UTC.
- Duplikasi `rowReference` dalam satu batch ditolak sebelum koneksi database dibuka.

### Transaksi, idempotency, dan audit

- Setiap baris diproses dalam transaksi tersendiri; kegagalan satu baris tidak membatalkan baris lain yang sudah berhasil.
- Kunci idempotency dibentuk stabil dari workload ID, batch reference, dan row reference.
- Payload hash mencakup identitas batch/row/workload serta fakta statement yang dinormalisasi.
- Replay dengan hash sama mengembalikan record awal; key sama dengan payload berbeda ditolak.
- Baris baru disimpan sebagai `creation_channel=SYSTEM_IMPORT` dengan batch, row, payload hash, workload ID, dan idempotency record.
- Setiap import baru maupun replay menghasilkan AuditEvent bertipe `SYSTEM_WORKER`.
- Perintah mengeluarkan ringkasan jumlah imported/replayed/failed. Exit code `1` menandakan ada baris gagal; periksa `failures` pada output untuk retry terarah.

## Kesiapan Operasional dan Pemasangan

> **Batas operasional V1:** panduan peserta PRE_TRIP diterbitkan melalui CMS. Koordinasi peserta dan kru internal ditangani NUN di luar Core. Jangan mewajibkan checklist kesiapan PRE_TRIP, pengumpulan bukti, approval, atau gerbang kesiapan. Penugasan kru hanya berupa roster Departure sederhana yang dikelola Admin; konfirmasi, ketersediaan, penggantian, dan komunikasi tetap dilakukan secara offline. Kehadiran/check-in fisik bukan workflow Core V1.

> Batas dokumen: spesifikasi ini menetapkan persyaratan deployment, konfigurasi, keamanan operasional, observability, backup/recovery, dan panduan operasional untuk instalasi per klien. Pilihan provider, availability target, RPO/RTO, dan biaya deployment harus ditetapkan melalui keputusan deployment yang disetujui. Dokumen ini mendefinisikan gate; status pemenuhan dan bukti per environment hanya dicatat pada Implementation Progress.

### 1. Topologi pemasangan

Satu instalasi NUN ADVENTURE terdiri dari komponen yang terpisah secara tanggung jawab:

- Public Website: nunadventure.com.
- Admin Dashboard: admin.nunadventure.com.
- Backend API: api.nunadventure.com.
- PostgreSQL database khusus instalasi NUN.
- Private object storage untuk bukti payout refund (`REFUND_PROOF`) dan lampiran biaya (`EXPENSE_ATTACHMENT`) yang digunakan V1. Pembayaran pelanggan NUN V1 memakai Midtrans; tidak ada upload bukti pembayaran pelanggan atau `PAYMENT_PROOF` MediaAsset pada jalur tersebut.
- Batas workload: Outbox/Notification, Media Scanner, Media Variant, dan Media Cleanup mengikuti kontrak runtime masing-masing. Generic Booking/Participant retention dan maintenance scheduler bukan bagian dari runtime V1 tanpa keputusan cakupan terpisah. Payment expiry worker juga tidak digunakan pada V1; mekanismenya event-driven melalui callback provider dan rekonsiliasi Get Status oleh Admin.
- Secret management, observability, backup, dan alerting.

Setiap klien ZiroCraft memperoleh backend/database/credentials/secrets/domain/integrations/backup sendiri. Batas tenant V1 adalah batas instalasi/deployment: tidak ada shared operational database atau cross-client tenant_id untuk menyatukan data klien. Request tidak boleh memilih instalasi melalui tenantId, tenant header, hostname yang tidak tervalidasi, atau resource ID dari instalasi lain. Konteks instalasi berasal dari deployment/host routing yang telah divalidasi; setiap resource tetap diperiksa terhadap relasi dan cakupan database instalasi aktif. Core codebase tetap brand-neutral; perbedaan NUN berada pada konfigurasi dan data instalasi. Shared-database multi-tenant deployment memerlukan ADR dan threat model terpisah; bukan mode implisit V1.

### 2. Pemisahan lingkungan

Wajib dipisahkan:

- Local development.
- CI/test environment.
- Staging/pre-production.
- Production.

Database, object storage, secrets, provider credentials, callback URLs, cookie settings, and notification destinations tidak boleh dipakai bersama antara environment. Test tidak boleh mengirim email/WhatsApp atau pembayaran ke customer nyata.

Production data tidak boleh disalin ke development tanpa anonymization dan legal approval. Test fixtures menggunakan synthetic data.

### 3. Kontrak konfigurasi dan secret

#### 3.1 Kelompok konfigurasi

| Group                        | Configuration                                                                                                                                         | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime                      | NODE_ENV, HOST, PORT                                                                                                                                  | Production mode eksplisit; bind ke interface sesuai runtime/network policy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| CORS/origin                  | `CORS_ORIGINS`                                                                                                                                        | Exact origin allowlist; no wildcard credentials. `APP_ALLOWED_ORIGINS` bukan konfigurasi yang dibaca runtime.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Session                      | SESSION_TTL_SECONDS                                                                                                                                   | Range tervalidasi; cookie secure/host-only di production                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| MFA                          | MFA_CHALLENGE_TTL_SECONDS, MFA_ENCRYPTION_KEY_V1                                                                                                      | Challenge TTL bounded; key secret manager only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Browser CSRF                 | `CSRF_HMAC_KEY`                                                                                                                                       | Dedicated per-installation HMAC key in secret manager; separate from encryption/provider secrets; never in repository/config artifact/log; rotation invalidates tokens derived under prior key. `CSRF_HMAC_KEY_V1` bukan nama environment variable runtime.                                                                                                                                                                                                                                                                                                                                                                 |
| Database                     | `DATABASE_URL`                                                                                                                                        | TLS sesuai provider; least privilege runtime role; no DDL/CREATEDB                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Backup/restore DB control    | `BACKUP_DATABASE_URL`                                                                                                                                 | Optional restore-only credential; per-installation, secret-manager only, not superuser; minimum CREATEDB + database ownership/role membership + `pg_signal_backend` required for isolated staging/swap/connection drain; feature disabled if provider cannot enforce this safely                                                                                                                                                                                                                                                                                                                                            |
| Backup feature               | `BACKUP_STORAGE_ROOT`, `BACKUP_INSTALLATION_ID`, `BACKUP_ENCRYPTION_KEY`, `BACKUP_RESTORE_ENABLED`, `BACKUP_RESTORE_TOPOLOGY_CONFIRMED`               | Private persistent local path outside application release and MEDIA_STORAGE_ROOT; stable installation ID; Base64 32-byte key; restore flag and topology confirmation default false; both require deployment preflight, single API instance, and persistent local media/backup storage                                                                                                                                                                                                                                                                                                                                       |
| Backup metadata              | `BACKUP_APPLICATION_VERSION`, `BACKUP_SCHEMA_VERSION`                                                                                                 | Optional overrides; blank defaults to backend `package.json` version and latest migration directory name respectively. Values are validated; not secrets.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Backup upload limit          | `BACKUP_MAX_UPLOAD_BYTES`                                                                                                                             | Optional positive byte limit for uploaded recovery bundles; default 10 GiB, configured values are capped at 50 GiB; invalid/non-positive values fall back to 10 GiB; not a secret.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Participant PII encryption   | `PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION`, `PARTICIPANT_PII_ENCRYPTION_KEY_V1`, `PARTICIPANT_PII_ENCRYPTION_KEY_V2`                             | Active version defaults to `v1`; V1/V2 keys are Base64-encoded 32-byte AES-256-GCM secrets. V2 is required only when active/retained ciphertext uses v2. Never reuse other keys.                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Booking name search          | `BOOKING_PII_SEARCH_ACTIVE_KEY_VERSION`, `BOOKING_PII_SEARCH_HMAC_KEY_V1`, `BOOKING_PII_SEARCH_HMAC_KEY_V2`                                           | Optional phased capability; blank active version disables keyed name search. If set, version must be `v1`/`v2` and its separate Base64 32-byte HMAC key must exist or operation fails closed. Both HMAC keys are secrets, separate from encryption keys.                                                                                                                                                                                                                                                                                                                                                                    |
| Finance export encryption    | `FINANCE_EXPORT_ENCRYPTION_ACTIVE_KEY_VERSION`, `FINANCE_EXPORT_ENCRYPTION_KEY_V1`, `FINANCE_EXPORT_ENCRYPTION_KEY_V2`                                | Active version defaults to `v1`; each configured key is a Base64-encoded 32-byte AES-256-GCM secret. V2 is needed only for active/retained v2 artifacts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Storage/Media                | `MEDIA_STORAGE_ADAPTER`, `MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, `MEDIA_STORAGE_PUBLIC_BASE_URL`, `MEDIA_CLAMAV_HOST`, `MEDIA_CLAMAV_PORT` | NUN V1 memakai local filesystem + ClamAV; host/port default ClamAV `127.0.0.1:3310`. Provider eksternal bukan prasyarat.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Proxy/network                | TRUST_PROXY (canonical; exact hop count or trusted CIDRs), APP_PUBLIC_HOSTS                                                                           | Default trust 0; only TRUST_PROXY is supported; TRUSTED_PROXY_HOPS is unsupported and must fail deployment config validation; edge strips/replaces forwarded headers; no arbitrary forwarded host/proto/client IP                                                                                                                                                                                                                                                                                                                                                                                                           |
| Rate limiting                | RATE*LIMIT*\*                                                                                                                                         | Durable shared backend; thresholds configurable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Workers                      | Per-worker database URL dan konfigurasi lease/retry yang benar-benar didukung runtime                                                                 | Lease, concurrency, retry dan shutdown harus bounded. Generic `RETENTION_WORKER_*` untuk Booking/Participant berada di luar cakupan runtime V1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Observability                | LOG_LEVEL, OTEL/metrics endpoint, tracing config                                                                                                      | Secret/PII redaction wajib                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Providers                    | EMAIL*\*, WHATSAPP*\_, SMS\_\_, PAYMENT\_\*                                                                                                           | Per-installation secret; sandbox vs production endpoint jelas. WhatsApp memakai Meta Cloud API langsung tanpa BSP dependency. `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, dan versi Graph API disediakan pengembang melalui secret store/environment; tidak disimpan di PostgreSQL atau CMS. `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` adalah secret Base64 32-byte terpisah yang wajib tersedia untuk menyimpan/mencari nomor peserta secara aman, termasuk ketika WhatsApp Automation OFF. WhatsApp Automation DB flag default false. |
| Identity email delivery      | `IDENTITY_EMAIL_DELIVERY_URL`, `IDENTITY_EMAIL_DELIVERY_API_KEY`                                                                                      | Provider-neutral endpoint `POST {to, template, token, expiresAt}`. Production invitation create/resend and password-reset request fail closed unless both are configured; production URL must be credential-free HTTPS. API key is bearer secret.                                                                                                                                                                                                                                                                                                                                                                           |
| Identity delivery encryption | `IDENTITY_DELIVERY_ACTIVE_KEY_VERSION`, `IDENTITY_DELIVERY_ENCRYPTION_KEY_V1`, `IDENTITY_DELIVERY_ENCRYPTION_KEY_V2`                                  | Active version defaults `v1` and accepts only `v1`/`v2`; each configured key is Base64-encoded 32-byte AES-256-GCM key. Invitation/reset envelopes record `keyId`; active version selects writer key.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Identity token lifetime      | `IDENTITY_INVITATION_TTL_HOURS`, `IDENTITY_PASSWORD_RESET_TTL_MINUTES`                                                                                | Invitation default 72 hours (1–168); password-reset default 15 minutes (5–60). Values outside bounds fail validation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Public access grants         | `PUBLIC_ACCESS_TOKEN_HMAC_KEY`, `PUBLIC_BOOKING_ACCESS_GRACE_DAYS`                                                                                    | HMAC key is required Base64-encoded 32-byte secret. Booking access grace defaults 30 days (1–365).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

`PUBLIC_PRIVATE_TRIP_ACCESS_TTL_DAYS` hanya legacy/deferred untuk Request-cakupand access dan tidak diprovisioning pada NUN V1. Nama environment variable tambahan dapat disesuaikan saat adapter dipilih; kontrak secret, isolation, validation, dan failure behavior tidak boleh berubah. `TRUST_PROXY` adalah satu-satunya nama konfigurasi runtime yang didukung. `TRUSTED_PROXY_HOPS` bukan alias yang didukung dan tidak boleh diprovisioning; deployment/config validation harus menolak konfigurasi legacy tersebut agar tidak terjadi silent fallback. `TRUST_PROXY` adalah nama konfigurasi kanonis; nilai malformed atau alias legacy harus ditolak saat validasi deployment agar tidak terjadi silent fallback. Jika memakai hop count, jumlah hop harus cocok dengan topologi tetap dan jalur langsung ke aplikasi harus diblokir. Jika memakai CIDR, hanya alamat proxy ingress aktual yang dipercaya. Edge proxy wajib menghapus nilai `Forwarded`/`X-Forwarded-*` kiriman internet lalu menulis ulang header canonical; backend tidak boleh dapat diakses langsung dari internet. Validasi host/origin dilakukan terhadap allowlist instalasi, bukan nilai forwarded host mentah.

#### 3.2 Penanganan secret

- Real secrets hanya disimpan pada secret manager/platform secret store.
- Tidak ada production secret di Git, Docker image layer, build logs, CI artifacts, support tickets, atau documentation.
- .env.example hanya berisi isian sementara dan penjelasan format, bukan nilai valid.
- Secret wajib divalidasi saat startup/readiness sesuai feature yang aktif.
- Missing/invalid critical secret menghasilkan fail-fast; jangan fallback ke insecure default.
- Secret rotation memiliki owner, procedure, audit, overlap period, dan rollback/restore plan.
- Provider keys dipisahkan per environment dan per installation.
- `IDENTITY_EMAIL_DELIVERY_API_KEY`, `IDENTITY_DELIVERY_ENCRYPTION_KEY_V1`, `IDENTITY_DELIVERY_ENCRYPTION_KEY_V2`, `PUBLIC_ACCESS_TOKEN_HMAC_KEY`, dan `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` hanya berada pada secret manager/platform secret store; provision secara terpisah per installation dan environment. `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` wajib Base64 tepat 32 byte dan tidak boleh disamakan dengan key enkripsi PII atau credential Meta. Jangan menyalin nilainya ke `.env.example`, Git, log, audit metadata, atau dokumentasi.
- Nama dan bahasa template konfirmasi Booking (`WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_NAME`, `WHATSAPP_BOOKING_CONFIRMATION_TEMPLATE_LANGUAGE_CODE`) serta FORFEITED (`WHATSAPP_FORFEITURE_TEMPLATE_NAME`, `WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE`) diprovisikan per installation setelah template terkait disetujui Meta. Template confirmation wajib memakai lima parameter sesuai urutan: nama peserta penerima, Kode Booking, nama Trip, referensi Departure aktif, dan Kode Peserta penerima. Environment/config tidak menyimpan body pesan dinamis atau data peserta.
- Nama dan bahasa template ringkasan Booker (`WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME`, `WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE`) diprovisikan terpisah setelah template ringkasan disetujui Meta. Ringkasan dikirim sebagai delivery terpisah ke nomor Booker, termasuk bila nomor yang sama juga dipakai peserta; urutan lima parameter: Kode Booking, nama Trip, referensi Departure aktif peserta (dapat lebih dari satu setelah reschedule individual), jumlah peserta aktif, dan status konfirmasi. Payload Outbox tidak memuat nomor telepon maupun Kode Peserta; nomor Booker diteruskan melalui perlindungan recipient delivery terenkripsi.
- Nama dan bahasa template pengingat saldo (`WHATSAPP_BALANCE_REMINDER_TEMPLATE_NAME`, `WHATSAPP_BALANCE_REMINDER_TEMPLATE_LANGUAGE_CODE`) diprovisikan per instalasi setelah template Utility disetujui Meta. Urutan lima parameter: nama peserta, Kode Booking, referensi Departure, penanda H-7/H-3, dan sisa saldo dalam Rupiah bulat. Payload Outbox hanya menyimpan nama/bahasa template serta offset reminder; nama, referensi, dan saldo dibaca ulang dari data operasional ketika delivery diproses. Tidak ada body pesan bebas atau data peserta pada konfigurasi environment.
- Identity delivery encryption memakai AES-256-GCM envelope dengan `keyId` (`v1`/`v2`); active version memilih key untuk envelope baru. Pertahankan key versi lama selama envelope/outbox atau backup yang masih memerlukannya belum kedaluwarsa/dihapus sesuai lifecycle yang berlaku. Jangan mengaktifkan versi key yang belum diprovisioning.
- Public access HMAC key digunakan untuk validasi grant Booking/Private Trip. Rotasi key mengubah hasil HMAC dan membuat grant yang dibuat dengan key lama tidak lagi tervalidasi; perlakukan rotasi sebagai perubahan yang berdampak pada seluruh grant aktif dan ikuti prosedur recovery/komunikasi deployment yang disetujui.
- Identity email delivery API key adalah bearer credential provider; URL bukan secret, tetapi production wajib HTTPS dan tidak boleh memuat userinfo/credential.

#### 3.3 Kredensial database

- Pisahkan migration/schema-owner credential dari application runtime credential.
- Runtime role tidak superuser dan tidak memiliki privilege DDL.
- Migration role hanya digunakan oleh deployment pipeline.
- Database password unik per installation; tidak dibagi lintas klien.
- Production database, managed storage, dan backup wajib menggunakan encryption at rest yang diverifikasi pada provider/configuration; TLS wajib untuk koneksi aplikasi/provider. Field sensitif seperti NIK dan alamat terdaftar tetap menggunakan application-level encryption terpisah; enkripsi disk/provider tidak menggantikan field-level protection.
- Connection pool size, statement timeout, lock timeout, idle transaction timeout dan connection limit ditetapkan sesuai provider capacity.
- Production database wajib TLS dan network allowlist/private networking sesuai kemampuan provider.

### 4. Migration basis data dan rilis

#### 4.1 Urutan rilis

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

#### 4.2 Keamanan migration

- Migration harus terurut dan immutable setelah merged.
- Clean database deploy dan supported upgrade path diuji di CI.
- Gunakan expand/contract untuk perubahan yang memerlukan compatibility window.
- Jangan menghapus/rename column/table secara langsung bila versi aplikasi lama masih dapat berjalan.
- Destructive migration memerlukan explicit data migration, backup, review dan recovery plan.
- Production migration tidak dijalankan dari laptop developer.
- Jangan mengasumsikan semua instalasi klien berada pada schema version sama.
- Rollback aplikasi tidak otomatis berarti rollback database. Prefer roll-forward migration; destructive change memerlukan prosedur pemulihan eksplisit.

#### 4.3 Gerbang CI dan rilis

Kriteria quality/CI dan acceptance release dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md) — [Strategi Testing Backend](../testing/TestingAndRelease.md). Setiap merge tetap mensyaratkan CI lulus pada exact candidate SHA sesuai kebijakan repository; hasil run, cakupan, PR, dan SHA dicatat hanya pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md). Kelulusan CI bukan bukti deployment production siap.

### 5. Health dan perilaku runtime

- Liveness hanya memeriksa proses hidup dan tidak bergantung pada seluruh dependency.
- Readiness memeriksa dependency kritis yang diperlukan untuk menerima traffic, minimal database.
- Health response tidak menampilkan database host, credentials, SQL, storage keys, internal IP, stack trace, atau secret.
- Shutdown harus berhenti menerima pekerjaan baru, menyelesaikan request yang aman, melepas worker leases, dan menutup DB/storage connections.
- Worker yang berhenti/crash harus memungkinkan lease expiry/reclaim yang aman.

Endpoint health dan detail status mengikuti API contract; pemantauan internal boleh memiliki detail lebih lengkap tetapi tetap terautentikasi.

Endpoint yang tersedia:

| Method & path       | Access                 | Behavior                                                                                                                                   |
| ------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/health/live`  | Public liveness probe  | Mengembalikan `{ status: "ok" }` bila proses hidup; tidak memeriksa dependency database.                                                   |
| GET `/health/ready` | Public readiness probe | Menjalankan `SELECT 1`; mengembalikan `{ status: "ok" }` atau HTTP 503 bila database tidak siap. Respons tidak membocorkan detail koneksi. |

### 6. Background worker dan job terjadwal

Worker workload identity terpisah dari Admin user session. Setiap worker yang diaktifkan harus memiliki cakupan, database privilege, lease, retry, dan shutdown contract yang eksplisit:

- Outbox dispatcher dan Notification delivery.
- Media malware scan/quarantine/re-scan dan safe variant generation; cache invalidation hanya diaktifkan pada mode provider yang benar-benar menggunakan external cache.
- **Expiry transaksi Payment (event-driven, bukan worker):** callback Midtrans tervalidasi memicu rekonsiliasi status provider; bila callback hilang/ambigu, Admin menjalankan Get Status secara terotorisasi dan diaudit. Tidak ada scheduler atau payment-expiry worker khusus V1. Booking/capacity hanya berubah setelah expiry provider terverifikasi; jangan gunakan TTL lokal. Aturan berlaku untuk instruksi awal dan `BALANCE`; H-3 adalah deadline bisnis terpisah. Private Trip Offer tetap mengikuti `valid_until` immutable.
- Rate-limit bucket cleanup.
- **Finance report export:** bounded in-process worker untuk allowlisted report projection; tidak ada deployment/service terpisah.
- **Booking participant H-3 forfeiture processor:** bounded in-process job dalam backend modular monolith untuk menandai peserta ACTIVE dengan remainingAmount > 0 sebagai FORFEITED setelah business deadline [Aturan Bisnis](../business/BusinessRules.md). Dalam transaksi yang sama, lepaskan tepat satu slot per peserta FORFEITED melalui ledger pelepasan parsial append-only. Kapasitas Departure V1 dihitung per peserta; tidak ada pelepasan berbasis seluruh kelompok. Pertahankan snapshot allocation awal, idempotency, counter/ledger consistency, canonical [Model Domain](../domain/DomainModel.md) lock order, AuditEvent, dan Outbox. Pelepasan kapasitas tidak mengubah booking_closes_at atau membuka pendaftaran.
- **Abandoned checkout PII cleanup:** bounded in-process job pada backend modular monolith, dijalankan terjadwal (target sekali sehari), tanpa scheduler/SaaS berbayar atau service/deployment tambahan. Hanya memproses checkout/Booking yang tidak pernah menghasilkan transaksi valid dan seluruh PaymentAttempt telah diverifikasi terminal/expired; due time adalah 3 hari setelah expiry/terminal otoritatif terakhir. Sebelum cleanup, rekonsiliasi status provider dan pastikan tidak ada callback sukses tertunda, status UNKNOWN, atau PaymentException/reconciliation unresolved; kondisi ambigu berarti defer/no-action. Hapus atau irreversibly anonymize PII Booker dan detail personal peserta, tetapi pertahankan tombstone non-PII Booking/PaymentObligation/PaymentAttempt serta referensi minimum untuk deduplication, late-event handling, audit, dan kewajiban legal/finansial. Job memakai database time, bounded batch, lease/fencing/idempotency, AuditEvent tanpa PII, dan tidak menyentuh Booking yang pernah menghasilkan transaksi valid atau PaymentTransaction/bukti finansial. Ini pengecualian sempit V1, bukan generic Booking/Participant retention engine.
- MediaAsset retention/cleanup mengikuti kontrak dokumen ini dan hanya boleh memproses subject dengan policy, assignment, approval, serta Legal Hold yang tervalidasi. Generic Booking/Participant retention dan Finance evidence archive tetap bukan cakupan V1; hanya abandoned checkout PII cleanup yang dibatasi seperti aturan di atas yang termasuk V1.
- Backup lokal manual `backup:runtime create` dan `verify` didefinisikan pada dokumen Backup/Recovery. Scheduler, off-site replication, PITR, controlled restore, dan restore drill adalah kemampuan terpisah yang membutuhkan desain dan acceptance tersendiri.

Setiap worker memiliki:

- Claim/lease dan lease expiry.
- Bounded concurrency.
- Idempotency/deduplication.
- Retry dengan backoff dan jitter.
- Max attempts/dead-letter.
- Alert untuk queue lag, lease starvation dan repeated failure.
- Graceful shutdown.
- Jangan melakukan panggilan jaringan eksternal di dalam transaksi database sumber.

#### 6.1 Identitas beban kerja dan batas hak akses istimewa

Kontrak identitas workload dan capability berada pada dokumen pemilik:

- Principal in-process `SYSTEM_WORKER`, installation cakupan, dan larangan caller-supplied principal: [Arsitektur Sistem](../architecture/SystemArchitecture.md) §1.1 serta [Spesifikasi Keamanan](../security/SecuritySpecification.md).
- Database capability roles Media Runtime dan Finance Report Export, hak SQL, dan provisioning login: dokumen ini — Spesifikasi Runtime Media, Finance Report Export, dan [Provisioning dan Konfigurasi Runtime](#provisioning-dan-konfigurasi-runtime).
- Tidak ada service account/deployment worker terpisah per job pada baseline modular monolith, kecuali batas proses independen benar-benar diputuskan melalui perubahan arsitektur.

**Pemeriksaan operasional sebelum aktivasi:** buktikan worker hanya dimulai dari trusted bootstrap; principal dari request/header/body/queue payload ditolak; handler membatasi capability dan resource cakupan; credential DB tidak dibagikan lintas workload; serta negative cross-installation access gagal. Simpan hasil uji pada evidence go-live, bukan menyalin policy identity ke dokumen ini.

#### 6.2 Batas callback penyedia

Kontrak autentikasi callback, signature, merchant/lingkungan binding, replay protection, dan pengecualian route machine-to-machine dari browser Origin/CSRF dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md) §14.2 dan kontrak API Payment. Callback tidak boleh diaktifkan hanya karena endpoint tersedia.

**Pemeriksaan operasional sebelum aktivasi:**

- Merchant, credential, webhook endpoint, dan environment telah diverifikasi untuk instalasi yang benar.
- Signature valid diterima; signature invalid, replay, order/reference mismatch, nominal/currency mismatch, dan callback lintas instalasi ditolak.
- Hanya exact callback route yang dikecualikan dari browser Origin/CSRF bila memang diperlukan; tidak ada broad webhook atau all-POST bypass.
- Durable inbox/idempotency telah dibuktikan sebelum callback mendapat HTTP 2xx.
- Rotasi secret dan prosedur pemulihan credential telah diuji.

Rincian policy/security tidak diduplikasi di Operational Readiness; dokumen ini hanya menetapkan bukti aktivasi dan urutan pemeriksaan.
Untuk WhatsApp, satu instalasi bisnis NUN memakai aplikasi Meta dan System User access token yang diprovisikan pengembang satu kali melalui secret store. Owner tidak memasukkan token/ID teknis di CMS. Embedded Signup bukan kebutuhan V1 single-business; itu jalur onboarding untuk Tech Provider/Solution Partner yang menghubungkan bisnis pelanggan dan memerlukan App Review/Advanced Access. Callback WhatsApp memakai HTTPS, challenge verification saat subscription, dan verifikasi `X-Hub-Signature-256` terhadap raw body dengan App Secret; hanya exact route webhook yang dikecualikan dari Origin/CSRF browser setelah signature validation dirancang dan diuji. Token tidak boleh tampil di logs, health response, audit, error, atau API.

Jadwal dan worker harus memisahkan expiry transaksi provider dari deadline bisnis H-3. Expiry transaksi mengikuti fakta expiry Midtrans yang terverifikasi dan Get Status/callback reconciliation; tidak ada TTL lokal 15 menit. Pembayaran yang benar-benar terlambat tidak mengaktifkan ulang Booking atau merebut kapasitas secara otomatis; kasus ambigu direkonsiliasi Admin. Instruksi `BALANCE` juga mengikuti expiry provider yang dikonfigurasi/terverifikasi, bukan TTL 15 menit atau H-3. Peserta yang belum melunasi sampai H-3 pukul 23.59 WIB menjadi `FORFEITED` mulai H-2 pukul 00.00 WIB; satu slot peserta dikembalikan ke Departure dan refund tetap mengikuti policy yang berlaku. Pembatalan satu peserta tidak membatalkan peserta lain. Jangan membuat pelepasan atau pengalihan slot peserta secara otomatis yang bertentangan dengan kebijakan tersebut.

#### 6.3 Finance report export worker

FinanceReportExportJob hanya mengekspor sepuluh reportKey allowlisted dari D5/D3 §14.1. V1 hanya CSV UTF-8 (BOM), maksimum 5.000 baris agregat, tanpa row-level participant identity/PII. Worker memanggil proyeksi Finance kanonis pada satu snapshot PostgreSQL REPEATABLE READ READ ONLY; reportKey/filter tidak pernah menjadi SQL/table/column identifier. Worker tidak menulis atau mengubah Booking, Payment, PaymentException, Refund, Expense, FinanceAdjustment, maupun ReconciliationRecord.

**Job lifecycle dan concurrency:**

- POST create dilakukan dalam transaksi yang menyimpan immutable requester, installation-local tenant scope, report/resource scope, normalized date filters, metric definition version FINANCE_METRICS_V1, output format CSV, IdempotencyRecord, dan AuditEvent. Request wajib finance.report.export, MFA step-up terbaru (300 detik), reason 8–500 karakter, serta actor-bound Idempotency-Key.
- Status: QUEUED → RUNNING → SUCCEEDED|FAILED; retry transient kembali ke QUEUED; artefak yang kedaluwarsa berubah SUCCEEDED → EXPIRED. FAILED terminal setelah maksimum 3 attempts. Tidak ada manual status override.
- Worker berjalan di backend modular monolith, polling setiap 5 detik dan concurrency maksimum 1 job per instalasi. Claim memakai database time + FOR UPDATE SKIP LOCKED, lease 120 detik, heartbeat 30 detik, dan UUID fencing token. Semua heartbeat/finalization wajib mencocokkan job ID + lease token + lease owner; stale worker tidak dapat memublikasikan hasil. Worker menyelesaikan job yang sedang berjalan saat maintenance drain; claim baru dihentikan lebih dahulu.
- Retry transient maksimum 3 attempts dengan backoff 30 detik, 2 menit, lalu 10 menit + jitter; error terminal memakai safe allowlisted failure_code, tanpa stack trace/provider/SQL detail pada response. Tidak ada network call eksternal di dalam transaksi.
- data_as_of, row_count, currency_scope, date_basis_snapshot, dan metric_definition_version diisi dari snapshot yang benar-benar diekspor. `currency_scope` adalah output snapshot: nilainya hanya dapat diisi pada transisi atomik `RUNNING → SUCCEEDED` dan dikosongkan kembali saat `SUCCEEDED → EXPIRED`; nilainya divalidasi sebagai array kosong atau array tunggal berisi IDR, dan tidak dapat diedit pada status lain. Completion function menerima daftar currency hasil proyeksi reader; tidak pernah menjumlahkan/konversi lintas currency.
- expires_at diisi pada completion sebagai completed_at + 24 jam; QUEUED/RUNNING/FAILED tidak memiliki expiry artifact. Setelah expiry, download ditolak segera berdasarkan database time walaupun cleanup belum berjalan.

**Worker identity dan privilege:**

- Worker menggunakan dua koneksi PostgreSQL independen dan dua login khusus yang diverifikasi melalui `SELECT current_user`: `FINANCE_EXPORT_WORKER_DATABASE_URL` harus menjadi `nun_finance_export_worker`, sedangkan `FINANCE_EXPORT_READER_DATABASE_URL` harus menjadi `nun_finance_export_reader`.
- Queue role hanya memiliki EXECUTE pada empat fungsi SECURITY DEFINER untuk claim, renew lease, complete, dan fail/retry. Ia tidak mendapat SELECT/INSERT/UPDATE/DELETE langsung pada tabel job atau tabel Finance.
- Reader role hanya memiliki column-level SELECT pada proyeksi minimum untuk sepuluh laporan allowlisted. Tidak ada table-wide SELECT, DML, akses PII peserta, membership ke role lain, atau BYPASSRLS.
- Kredensial kedua role diprovisikan terpisah melalui secret manager/operator dan tidak disimpan di repo. Provisioning aktual ada pada `scripts/provision-finance-export-worker-role.sql`; capability SQL dibentuk oleh migration.
- Outcome terminal SUCCEEDED/FAILED dan kegagalan lease recovery menghasilkan AuditEvent secara atomik di dalam SECURITY DEFINER lease functions. Queue role hanya mendapat EXECUTE; ia tidak memiliki privilege langsung pada `audit_events`. SQL behavior test memverifikasi event success/failure, actor SYSTEM_WORKER, metadata yang diizinkan, dan tidak ada akses INSERT langsung.

- API requester membuat job menggunakan application DB identity. Worker tidak memakai koneksi API untuk claim/lease dan tidak memakai reader untuk mutasi job. Queue dan reader tidak boleh berbagi credential.
- Aktivasi fail-closed: kedua URL DB, `FINANCE_EXPORT_INSTALLATION_ID`, `FINANCE_EXPORT_STORAGE_ROOT`, dan key aktif (`FINANCE_EXPORT_ENCRYPTION_KEY_V1` untuk default v1) harus valid. Worker memverifikasi installation ID, root storage owner-only/mode 0700, key AES 32-byte, serta role database sebelum polling. Role mismatch, partial configuration, key invalid, atau maintenance marker menahan worker OFF. `FINANCE_EXPORT_ENCRYPTION_ACTIVE_KEY_VERSION` memilih key version aktif dan default ke `v1`.

**Private artifact storage dan cryptography:**

- Artefak disimpan pada persistent local filesystem khusus `FINANCE_EXPORT_STORAGE_ROOT`, di luar app release, MEDIA_STORAGE_ROOT, dan BACKUP_STORAGE_ROOT; directory 0700, file 0600, no public ACL, no symlink traversal, opaque storage key, atomic create-only temp-write/hard-link/unlink.
- Setiap artifact dienkripsi AES-256-GCM dengan key 32-byte dari secret store FINANCE_REPORT_EXPORT_ENCRYPTION_KEY_V1; envelope menyimpan format/version/key-version, nonce, authentication tag, dan metadata AAD (installation ID, job ID, reportKey). Plaintext hanya berada di memory; temp file juga terenkripsi. Checksum SHA-256 disimpan untuk encrypted artifact bytes dan diverifikasi sebelum decrypt.
- Key tidak pernah disimpan di PostgreSQL, artifact metadata, AuditEvent, Outbox, log, atau response. Rotasi menambah key version baru; key lama tetap tersedia hanya sampai seluruh artifact yang memakai versi itu expired dan terhapus, lalu dicabut melalui runbook.
- Penyimpanan ini bukan MediaAsset, bukan FinanceEvidenceArchive, tidak melalui media malware scan, dan tidak memiliki URL permanen/bertanda tangan. Finance report export artifacts bersifat ephemeral dan sengaja tidak masuk backup set. Restore wajib menginvalidasi seluruh export job dan menghapus semua file artifact sebelum worker resume.

**Authorization dan download:**

- GET status hanya requester yang sama dengan permission finance.report.export; response tidak memuat path/storage key/checksum internal.
- GET download memerlukan finance.report.download, requester yang sama, MFA step-up terbaru 300 detik, reason 8–500 karakter, status SUCCEEDED, expires_at > database time, dan permission/resource scope terkini. Backend stream CSV langsung dengan Content-Disposition, Cache-Control: private, no-store, X-Content-Type-Options: nosniff; tidak pernah mengembalikan storage URL.
- Setiap download sukses/ditolak karena scope, status, expiry, permission, atau MFA dicatat sesuai audit policy tanpa menyimpan file contents, token, path, atau PII.

**Expiry, retry, dan maintenance fence:**

- Cleanup bounded worker mencari SUCCEEDED dengan expires_at <= database time; download sudah ditolak sebelum cleanup. Penghapusan file idempoten (ENOENT dianggap selesai); hanya setelah delete terkonfirmasi job menjadi EXPIRED dan storage_key/checksum/data_as_of/row_count/currency_scope dibersihkan. Bila delete gagal, job tetap expired secara otorisasi tetapi cleanup mencoba ulang; tidak ada akses ulang.
- Temp/orphan artifacts per job/lease token dibersihkan idempoten setelah lease stale/terminal; worker hanya menghapus prefix milik instalasi dan job yang diverifikasi.
- Worker terdaftar pada RuntimeWorkloadCoordinator. Sebelum backup/restore, claim baru dihentikan, job aktif didrain atau lease dibiarkan recoverable, storage writes dihentikan. Export artifacts tidak dibackup; setelah restore seluruh job/file diinvalidasi sesuai prosedur di atas. Worker baru resume setelah maintenance fence dilepas serta Post-Restore Verification selesai. Tidak ada job yang berjalan terhadap DB yang sedang restore/quarantine.

**Operational evidence:** queue depth/oldest queued age, attempt/retry, expired lease, terminal failure, storage bytes, expired cleanup backlog, encryption/decryption failure, and download authorization denial dipantau. Alert dan runbook mencakup stuck lease, key missing/rotation, storage full, stale artifact cleanup, requester mismatch, serta backup/restore pause/resume.

### 7. Penyimpanan objek dan keamanan media

Storage class terpisah:

- PUBLIC: media yang sudah lolos scan dan dipublikasikan.
- PRIVATE pada NUN V1: bukti payout refund/exception-return (`REFUND_PROOF`), lampiran biaya (`EXPENSE_ATTACHMENT`), dan artefak ekspor Finance terenkripsi (`FINANCE_REPORT_EXPORT`, storage lifecycle terpisah dan bukan MediaAsset). Tidak ada customer payment receipt upload atau `PAYMENT_PROOF` MediaAsset pada checkout Midtrans NUN V1; `PAYMENT_PROOF` hanya generic manual-payment extension untuk instalasi lain dan tidak boleh dianggap storage purpose aktif NUN.
- RESTRICTED: hanya untuk capability Restricted Evidence generik pada instalasi yang secara eksplisit mengaktifkannya; capability ini tidak aktif pada NUN V1.

Endpoint local filesystem adapter (capability token berumur pendek; bukan route untuk akses pengguna langsung):

| Method & path                               | Access                                         | Behavior                                                                                                       |
| ------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| GET `/internal/media-storage/reads/{token}` | HMAC read capability pada token                | Membaca object yang dituju melalui adapter dan mengirim stream inline; private/no-store, nosniff, no-referrer. |
| PUT `/internal/media-storage/uploads`       | Header `x-media-upload-capability` wajib valid | Menerima byte upload melalui request stream; respons 204, private/no-store, nosniff, no-referrer.              |

Persyaratan:

- TLS in transit dan encryption at rest.
- Bucket/container/prefix dan access policy terpisah per class/installation.
- Private/restricted objects tidak memiliki public ACL atau permanent public URL.
- Signed URL bersifat short-lived, cakupan-limited, dan hanya dibuat setelah authorization.
- Upload melalui quarantine; server memvalidasi MIME/type/size/checksum dan scanner result.
- Client tidak dapat mengubah scan_status menjadi CLEAN.
- Object key tidak dikembalikan sebagai URL publik.
- Deletion/anonymization/archive harus dipropagasikan per target melalui Outbox idempoten; Legal Hold direcheck sebelum tiap target eksternal; assignment tidak COMPLETED sebelum seluruh target terkonfirmasi.
- Backup storage mengikuti backup retention; bukan arsip PII permanen.
- Finance report artifact memakai root privat/enkripsi khusus sesuai §6.3; tidak disimpan di MediaAsset/FinanceEvidenceArchive dan tidak memiliki public/signed URL.

Baseline arsitektur Media NUN V1 menggunakan persistent local filesystem untuk object storage privat, ClamAV lokal untuk malware scanning, local safe-image processing, dan backend penyajian publik tanpa CDN eksternal. Kontrak ini tidak membuktikan provisioning staging/VPS. Provider object storage, scanner gateway, atau CDN hanya diperlukan jika deployment secara eksplisit memilih mode provider; pilihan tersebut bukan prasyarat NUN V1.

### 8. Kemampuan pemantauan dan pencatatan log

#### 8.1 Log terstruktur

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

#### 8.2 Metrik dan kategori peringatan

Metrik dan peringatan minimum:

- API availability, latency percentiles, 4xx/5xx rate.
- Login failures, MFA challenge failures/replay, rate-limit spikes, session revocation.
- DB connection pool, connection saturation, slow queries, deadlocks, lock wait, migration failures.
- Capacity allocation conflict/oversell guard, Booking creation failures.
- Midtrans webhook durable-acceptance failures/latency, invalid signature/security events, duplicate/collision events, pending/uncertain transaction age, rekonsiliasi Get Status backlog, amount/currency/order mismatch, PaymentException age, PaymentExceptionReturnPayoutAttempt PENDING/UNKNOWN age, retry-blocked UNKNOWN attempts awaiting bank/provider verification, refund payout processing/UNKNOWN age, verified RefundPayoutException exceptional cash-out, dan reconciliation discrepancy age.
- Outbox queue depth/lag, retry count, dead-letter count, provider delivery failures.
- Media upload/scan backlog, quarantine/rejection, storage capacity.
- Retention job failures, legal hold mismatch, deletion propagation failures.
- Backup freshness, backup failures, restore test result.
- Finance export queue depth/oldest job, attempt/lease expiry, terminal failure, encrypted storage capacity, expiry cleanup backlog, key/decrypt failure, dan download authorization denial.
- MFA encryption/decryption failure and key version distribution.

Ambang alert, jam paging, kontak eskalasi, SLO, dan target uptime tetap menjadi keputusan deployment. Jangan mengarang SLO production sebelum komitmen anggaran/provider/dukungan klien diketahui.

### 9. Pencadangan, pemulihan, dan pemulihan bencana

Kontrak rinci V1 ditetapkan pada [Spesifikasi Backup dan Recovery V1](./RuntimeOperations.md). Backup lokal manual `backup:runtime create` dan `verify` didefinisikan untuk recovery set PostgreSQL + Media Storage terenkripsi. Scheduler otomatis, salinan off-site, backup history/export CMS, restore orchestration, PITR, snapshot atomik lintas database/media, dan restore drill merupakan kebutuhan terpisah yang harus memiliki acceptance serta bukti environment. Butir di bawah adalah target/gerbang production readiness.

- Setiap instalasi memiliki backup PostgreSQL dan Media Storage terpisah, terenkripsi, serta salinan off-site pada failure domain terpisah dari VPS utama.
- Backup berjalan otomatis sesuai jadwal deployment yang ditetapkan berdasarkan RPO, kapasitas, biaya, dan kemampuan provider. Tidak ada jadwal, provider, atau retensi yang diasumsikan sebelum diputuskan.
- Backup database dan media harus memiliki recovery manifest yang mencatat installation reference, waktu/titik backup, versi schema/aplikasi, cakupan, checksum, serta key version reference tanpa menyimpan secret/PII.
- Backup verification memeriksa artifact, checksum, database readability, media object/version, dan konsistensi recovery set. Restore drill berkala wajib membuktikan artifact dapat dipulihkan.
- Owner dapat meminta manual database export melalui Admin CMS. Backend membuat artifact yang dilindungi, memverifikasi hasil, dan menyediakan download terbatas/berumur pendek. Export bukan pengganti backup otomatis.
- Restore dilakukan melalui prosedur operator deployment, bukan tombol restore bebas di CMS. API ingress, autentikasi, public session establishment, dan seluruh worker bisnis termasuk FinanceReportExportWorker dihentikan selama pemulihan; job RUNNING harus recoverable melalui lease fencing setelah verification. Sebelum worker resume, QUEUED/RUNNING job diterminalkan FAILED dengan failure_code RESTORE_INVALIDATED; seluruh SUCCEEDED job diubah EXPIRED, expiry diset ke database time, pointer/checksum/data snapshot dibersihkan, dan seluruh file export dihapus. Requester harus membuat export baru setelah restore.
- Setelah restore, instalasi tetap quarantine/non-public sampai Post-Restore Verification selesai: installation/schema, secret/key, session invalidation, Owner/Identity/RBAC/MFA, AuditEvent/Outbox, Media object/version, Legal Hold/retention/erasure, serta provider side effects.
- V1 tidak membangun Recovery Control Journal (RCJ) independen, write-ahead security journal, atau replay otomatis seluruh mutasi pasca-backup. AuditEvent pada database hasil restore bukan sumber independen untuk membuktikan aktivitas setelah snapshot.
- Jika status Owner/Identity/RBAC, Legal Hold, erasure, Outbox/provider side effect, atau target media tidak dapat diverifikasi dari sumber operasional tepercaya, akses/worker terkait tetap ditahan dan operator melakukan rekonsiliasi manual. Ambiguitas tidak boleh dianggap sebagai status aman.
- Tanpa RCJ, V1 tidak menjamin automatic reconstruction seluruh security state pasca-backup atau zero data loss. RPO/RTO, jadwal, backup retention, key custody, dan sumber verifikasi pasca-restore harus disepakati dan diuji sebelum production launch.
- Backup bukan arsip permanen. Penghapusan/anonymization tetap mengikuti kebijakan dan kewajiban propagasi backup yang telah disetujui; jangan menjanjikan immediate purge dari backup immutable.
- Prosedur pemulihan mencakup database, media storage, versi secret/key, API, worker, DNS, serta integrasi provider/notifikasi.

### 10. Keamanan dan penanganan insiden

Runbook minimum untuk insiden:

- Dugaan kompromi akun staf: nonaktifkan/suspend akun, revoke seluruh sesi, rotasi credential/MFA sesuai prosedur pemulihan, dan pertahankan bukti audit yang relevan.
- Kompromi session/token: revoke sesi terdampak, investigasi sumber, dan rotasi secret terkait bila diperlukan.
- Kompromi/kehilangan MFA encryption key: ikuti panduan operasional rotasi/pemulihan berbasis versi; tidak boleh ada bypass plaintext.
- Insiden pembayaran: bekukan workflow transaksi/payout yang terdampak, validasi ulang provider status melalui jalur server-to-server, rekonsiliasi PaymentTransaction/PaymentException/PaymentExceptionReturnPayoutAttempt/PaymentExceptionResolution/RefundPayout/RefundPayoutException, verifikasi transfer ganda melalui bank/provider, dan pertahankan normalized provider/bank audit facts serta AuditEvent. Jangan meminta screenshot atau receipt upload pelanggan sebagai pengganti bukti provider Midtrans.
- Insiden pengungkapan Restricted Evidence (bila capability diaktifkan pada instalasi terkait): batasi akses, pertahankan Legal Hold bila sesuai, dokumentasikan penerima/cakupan/dasar akses, dan lakukan pemberitahuan mengikuti kebijakan hukum yang berlaku.
- Kebocoran data: isolasi permukaan/storage terdampak, pertahankan log yang telah disanitasi, nilai subjek/kategori data/dasar hukum, dan jalankan proses respons/legal.
- Gangguan provider: pertahankan state transaksi sumber secara durable, lakukan retry melalui Outbox, dan hindari efek bisnis duplikat.
- Kegagalan database/storage: hentikan write yang tidak aman dan pulihkan hanya melalui rencana recovery yang disetujui.

Setiap insiden harus mencatat tingkat keparahan, penanggung jawab insiden, linimasa, instalasi terdampak, cakupan, keputusan, bukti, komunikasi, verifikasi pemulihan, dan tindakan pascainsiden.

### 11. Runbook operasional

Panduan operasi berikut wajib tersedia sebelum production:

1. Provisioning instalasi pertama dan aktivasi Owner.
2. Deploy dan verifikasi release.
3. Penerapan/verifikasi migration serta pemulihan dengan strategi roll-forward.
   - Sebelum `prisma migrate deploy` pada instalasi yang sudah memiliki migration history, jalankan `rushx prisma:preflight:legacy-workflow-removal` dari `packages/database`. Pemeriksaan read-only ini memeriksa delapan tabel workflow legacy, foreign key dari tabel yang dipertahankan, dan dependent view. Database baru tanpa migration history serta instalasi yang sudah menerapkan migration penghapusan akan dilewati secara eksplisit.
   - Jika preflight menemukan row legacy, tabel yang hilang sebelum migration tercatat selesai, atau dependency yang tidak dikenal, command harus berhenti. Jangan lanjutkan migration, jangan menghapus/arsipkan data secara otomatis, dan minta keputusan Owner mengenai disposition data serta bukti backup/arsip terlebih dahulu. Workflow removal approval tidak sama dengan persetujuan menghapus data historis.
   - Hanya setelah preflight lulus, jalankan `rushx prisma:migrate:deploy`. Preflight tidak mengubah schema/data dan bukan pengganti backup terverifikasi.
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
14. Finance report export queue, requester-scoped download, key rotation, expiry, dan cleanup artefak privat.

Setiap panduan operasional menjelaskan prasyarat, permission/identity, perintah/tindakan, hasil yang diharapkan, rollback/recovery, kebutuhan audit, pemilik eskalasi, dan verifikasi.

### 12. Persyaratan kesiapan produksi

Peluncuran production diblokir sampai seluruh persyaratan berikut diverifikasi dengan evidence per instalasi:

- Infrastruktur production/staging dan batas jaringan dipilih serta didokumentasikan.
- Database per instalasi dan role least-privilege telah diprovisioning.
- Encryption at rest untuk database, object storage, dan backup diverifikasi; TLS in transit, field-level encryption NIK/alamat, key access/rotation, serta restore compatibility telah diuji.
- TLS, DNS, CORS, Origin/CSRF, trusted proxy (`TRUST_PROXY`), host allowlist, dan kebijakan cookie telah diverifikasi dari jalur internet hingga aplikasi.
- Jalur langsung ke backend diblokir; edge proxy menghapus dan menulis ulang forwarded headers; uji spoofed `Forwarded`/`X-Forwarded-*` tidak dapat mengubah client IP, scheme, host, atau Origin decision.
- Principal worker in-process dibuat hanya oleh trusted bootstrap per instalasi dan setiap handler/job type dibatasi capability/resource cakupan; tidak ada principal dari caller-controlled input. Jika workload dipisah ke proses/service independen, principal dan credential per batas proses telah diprovisioning serta diuji untuk wrong-audience/expired/revoked/unknown identity.
- Provider callback terikat pada merchant/lingkungan/secret instalasi; payload tenant/resource selector tidak dipercaya; signature, durable inbox, duplicate, collision, dan cross-installation mismatch telah diuji.
- Secret telah diprovisioning dan prosedur rotasi/pemulihan telah diuji.
- FinanceReportExportWorker hanya aktif dengan dedicated database login, private persistent storage root, dan AES-256-GCM key; queue lease/fencing, retry, requester-only status/download, 24-hour expiry, cleanup, serta pause/resume saat backup/restore telah diuji.
- Policy MFA dan operasi sensitif yang memerlukan step-up telah dikonfigurasi.
- Durable rate limiting telah diaktifkan.
- Database migration dan catalog assertion lulus pada PostgreSQL yang menyerupai production.
- Backup PostgreSQL dan Media Storage terenkripsi, off-site, terverifikasi, dan memiliki manifest per instalasi; jadwal, retensi backup, RPO/RTO, key custody, dan restore drill disetujui. Manual export CMS terlindungi; controlled restore dan Post-Restore Verification telah diuji. Tanpa RCJ independen, panduan operasional quarantine, session invalidation, verifikasi Owner/Identity/RBAC/MFA, AuditEvent/Outbox, media, Legal Hold/retention, dan provider side effects telah diuji; sumber rekonsiliasi tepercaya serta batas risiko pasca-backup dicatat.
- Kebijakan object storage public/privat/terbatas dan malware scanning telah diverifikasi; NUN Midtrans tidak mengaktifkan customer payment-proof upload/PAYMENT_PROOF.
- Outbox/notification worker dan alert dead-letter beroperasi.
- Log/metric/trace telah direduksi dari data sensitif dan routing alert telah diuji.
- Hanya lifecycle retention/Legal Hold yang telah disetujui, memiliki policy/provenance dan berada dalam cakupan deployment yang benar-benar aktif yang boleh dijalankan; akses dan penghapusan fail-closed saat hold atau provenance tidak pasti. Generic Booking/Participant/Finance retention berada di luar cakupan V1. Durasi dan legal basis tiap kategori harus disetujui pemilik yang berwenang sebelum assignment atau destructive action diaktifkan.
- Privacy request via kanal resmi NUN dapat diverifikasi dan dipenuhi secara cakupand: access/export dengan permission khusus; erasure request melalui review per kategori, Legal Hold, dan financial dependency; semua keputusan tercatat tanpa bypass worker.
- Security test, concurrency test, E2E smoke test, dan use case kritis lulus.
- Provisioning Owner dan break-glass access telah diuji.
- Kontak eskalasi support/insiden dan proses komunikasi klien terdokumentasi.
- Estimasi biaya dan kepemilikan operasional disetujui.

### 13. Parameter pemasangan yang ditetapkan per instalasi

Nilai berikut dipilih dan disetujui pada tingkat instalasi/deployment; daftar ini bukan keputusan arsitektur yang dibiarkan ambigu. Kontrak NUN V1 yang sudah ditetapkan tetap berlaku, termasuk Midtrans sebagai payment gateway, local filesystem + ClamAV untuk Media Runtime, dan satu database terisolasi per instalasi.

- Provider hosting/container runtime dan model deployment.
- Provider managed PostgreSQL, versi/region, pooler, serta kemampuan backup/PITR.
- Provider public/privat/terbatas object storage dan malware scanning.
- Secret manager/KMS dan kepemilikan encryption key.
- DNS, otomatisasi sertifikat TLS, reverse proxy/WAF, dan topologi trusted proxy.
- Penyedia email/notifikasi otomatis, identitas pengirim, dan consent policy sesuai kanal yang benar-benar diaktifkan. WhatsApp Automation NUN bersifat opsional dan OFF secara default; bila Owner mengaktifkan setelah konfigurasi Meta dan template disetujui, cakupannya adalah konfirmasi pembayaran per peserta, pengingat sisa pembayaran H-7/H-3, pemberitahuan setelah status FORFEITED final pada H-2, dan informasi keberangkatan yang disetujui. Saat OFF atau tidak siap, Admin memakai tindak lanjut manual dan event yang terlewat tidak dikirim massal setelah ON kembali. Koordinasi kru/grup tetap manual; tidak ada workflow attendance.
- Midtrans adalah payment gateway NUN V1 untuk QRIS, Virtual Account, dan e-Wallet. Onboarding merchant, credential, webhook, settlement, serta pengujian integrasi merupakan parameter aktivasi deployment; tidak ada gateway alternatif atau manual payment-proof flow pada NUN V1.
- Platform pemantauan/logging/tracing dan kebijakan retensinya.
- RPO/RTO backup, jadwal, tujuan off-site, retensi backup, dan key custody dimiliki [Backup dan Recovery](./RuntimeOperations.md). Dokumen ini hanya memiliki SLO layanan, jam dukungan, eskalasi alert, dan anggaran operasional.

### 14. Batas dokumen dan referensi operasional

- Variabel environment Identity, trusted proxy, Origin/CSRF, dan callback penyedia security dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md) — Spesifikasi Implementasi Identitas dan Keamanan.
- Installation/workload boundary dan isolasi deployment per klien dimiliki [Arsitektur Sistem](../architecture/SystemArchitecture.md) — Arsitektur Sistem Backend.
- Restore-time enforcement, Finance evidence archive reconciliation, dan batas backup immutable dimiliki Spesifikasi Backup dan Recovery.
- Urutan migration serta aktivasi MediaAsset/worker dimiliki dokumen ini — [Spesifikasi Runtime Media](../runtime/RuntimeOperations.md) dan [Provisioning dan Konfigurasi Runtime](#provisioning-dan-konfigurasi-runtime).
- Lifecycle checkout, Booking, participant, payment expiry dan late-payment reconciliation dimiliki [Spesifikasi Runtime Booking](../runtime/RuntimeOperations.md).
- CMS revision/publish, Team Directory, proyeksi publik, dan CMS activation boundary dimiliki [Spesifikasi Runtime CMS](../runtime/RuntimeOperations.md).
- Exceptional refund payout, proof lifecycle, dan batas shared Media Runtime dimiliki [Refund dan Pengecualian Payout](#refund-dan-pengecualian-payout).
- Finance statement importer CLI, workload identity, normalized input, idempotency, dan audit dimiliki [Importer Rekonsiliasi Finance](#importer-rekonsiliasi-finance).
- Backup/recovery recovery-set, backup CLI, restore quarantine, dan post-restore reconciliation dimiliki [Spesifikasi Backup dan Recovery](./RuntimeOperations.md).
- Go-live evidence yang wajib dikumpulkan sebelum traffic dibuka: proxy spoof tests pada jalur langsung dan melalui trusted proxy; CSRF browser E2E; trusted `SYSTEM_WORKER` bootstrap, caller-supplied principal rejection, capability/resource cakupan per handler, dan Media SQL capability grants; provider signature/secret rotation; negative cross-installation access; serta verifikasi DB/storage/secret isolation antar dua instalasi synthetic. CI unit tests saja bukan bukti bahwa seluruh kontrol ini tersedia.

Rincian kebijakan dan kontrak teknis tidak disalin di sini. Dokumen ini hanya mengatur urutan deployment, pemeriksaan operasional, dan bukti kesiapan.

## Deployment Setup, First Owner activation, dan pemulihan Operator

Bagian ini menetapkan prosedur operasional target untuk setiap instalasi NUN. Deployment Operator adalah identitas deployment terpisah dari Owner/Admin CMS; autentikasi Operator tidak memberikan akses ke data bisnis atau hak maintenance database secara implisit.

### Provisioning Deployment Operator

1. Verifikasi installation reference, domain canonical, target database, dan identitas deployment yang menjalankan provisioning.
2. Provision satu akun Operator individual melalui proses deployment tepercaya. Tidak ada public registration, default credential, shared account, atau secret yang ditanam pada source code.
3. Daftarkan passkey utama dan credential cadangan pada authenticator berbeda. Pastikan user verification diwajibkan dan RP ID/origin cocok dengan domain instalasi.
4. Verifikasi akses ke route tetap `/cms/system-setup`; URL bukan secret dan tidak boleh dianggap sebagai kontrol akses.
5. Catat actor, installation reference, credential registration, dan operation reference tanpa menyimpan raw assertion atau private key.

### Aktivasi First Owner oleh client

1. Deployment Operator masuk ke `/cms/system-setup` dengan passkey dan memeriksa status instalasi.
2. Sistem memastikan belum ada First Owner/activation completion, tidak ada proses aktivasi bersamaan, dan database/install reference cocok.
3. Operator membuat activation credential. Raw code ditampilkan sekali, disimpan oleh Operator secara aman, dan disampaikan ke client melalui kanal aman terpisah dari URL CMS.
4. Client membuka CMS, memasukkan code, nama, email, dan password yang dibuat sendiri.
5. Sistem mengirim verifikasi ke email client. Client menyelesaikan verifikasi email dan enrollment MFA.
6. Finalisasi secara atomik mengonsumsi code, mengaktifkan User role OWNER, menetapkan permanent bootstrap marker, menulis AuditEvent, dan mengirim notification Outbox. Concurrency hanya boleh menghasilkan satu Owner.
7. Operator menerima status aktivasi berhasil tanpa credential atau password. Aktivasi First Owner ditutup permanen setelah marker tersimpan.
8. Code expired/lost/leaked harus dicabut dan diterbitkan ulang oleh Operator terotorisasi. Jangan menyediakan public recovery endpoint.

### Undangan Admin

1. Owner membuka User Management, memasukkan nama dan email Admin, lalu memilih permission awal dari katalog delegable.
2. Server memvalidasi delegation ceiling dan membuat User INVITED, role ADMIN, permission awal, invitation email Outbox, dan AuditEvent dalam satu transaksi.
3. Sistem mengirim undangan melalui email saja. Tidak ada WhatsApp fallback atau pengiriman credential melalui WhatsApp.
4. Admin memverifikasi email, menetapkan password sendiri, dan menyelesaikan MFA sebelum akun ACTIVE.
5. Owner memantau status INVITED/ACTIVE/SUSPENDED/DISABLED di CMS dan menerima konfirmasi melalui CMS/email. Perubahan permission berikutnya memakai step-up, reason, idempotency, dan audit.
6. Jika Admin keluar, Owner suspend/disable akun dan mencabut seluruh sesi. AuditEvent dan histori transaksi tetap dipertahankan.

### Recovery dan incident response Deployment Operator

- Kehilangan satu perangkat: revoke credential perangkat dan session yang terkait; gunakan credential cadangan, lalu daftarkan pengganti.
- Kehilangan seluruh authenticator: tidak ada email-only reset, public recovery, atau MFA bypass. Verifikasi otoritas melalui bukti kepemilikan/otorisasi deployment yang disiapkan sebelum insiden dan kanal independen. Untuk Operator tunggal, runbook tidak boleh mengasumsikan approver kedua yang tidak ada; ketika tim berkembang, dual control dapat diberlakukan untuk operasi berisiko tinggi.
- Setelah recovery, cabut seluruh credential/session lama, wajibkan enrollment passkey baru, tinjau audit, dan kirim notifikasi out-of-band.
- Setelah restore database, cabut seluruh session dari snapshot sebelum membuka autentikasi. Verifikasi First Owner marker, Operator, passkey credential, installation binding, dan status activation credential dari sumber operasional tepercaya. Jika tidak dapat dipastikan, akses istimewa tetap ditutup.
- Jika otoritas tidak dapat diverifikasi, recovery ditolak. Jangan membuat akun dummy, mengubah password langsung di database, atau menghapus histori audit.

## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

## Operasional Owner — Trip ON/OFF dan first go-live (2026-12-22)

- Command OFF menyimpan reason dan actor, mematikan visibilitas publik secara konsisten, memblokir Booking baru, dan membatalkan/invalidate cache publik yang relevan. ON memulihkan visibilitas hanya untuk published revision terbaru.
- OFF tidak membatalkan Booking, tidak mengubah pembayaran, tidak menandai Departure ABORTED, dan tidak mengambil keputusan keberangkatan.
- Trip OFF dapat diedit melalui tautan workspace ke editor. Draft, preview/review, dan publish revision baru dapat dilakukan saat OFF. Trip tetap OFF sampai command ON eksplisit.
- Semua public read path dan checkout harus fail closed jika availability OFF atau status tidak dapat dipastikan. Sitemap dan cache harus menghilangkan Trip OFF.
- Deployment pertama wajib melewati pemeriksaan starter pages, konten, navigation, footer, kebijakan, kontak resmi, media wajib, dan status publikasi. Tidak boleh go-live dengan halaman starter kosong atau placeholder yang belum disetujui.
- Provisioning pertama idempotent dan hanya membuat starter content bila belum ada konfigurasi. Setelah ada konfigurasi, retry no-op dan tidak mengembalikan nilai default atau menimpa perubahan CMS.

### Runtime Trip Availability

- availability_status ON/OFF disimpan pada TravelProduct dan dibaca server-side pada setiap public TravelProduct/Departure query; OFF harus menghasilkan not-found untuk detail publik dan menutup checkout context.
- availability_reason, availability_changed_at, availability_changed_by_user_id menyimpan kondisi terakhir; AuditEvent immutable menyimpan setiap transisi lengkap sehingga histori tidak hilang saat status diubah kembali.
- Perubahan availability tidak boleh menunggu cache CDN atau client-side filter. Public API memakai no-store atau invalidasi cache sinkron sebelum respons sukses; draft/published revision dan Booking existing tidak disentuh.
- ON tidak pernah otomatis mem-publish draft; tidak ada scheduler otomatis yang mengubah OFF menjadi ON.

### Destination cover media

- Destination cover memakai purpose CATALOG_CONTENT dan typed association DestinationMedia; bukan PageRevisionMedia atau TravelProductRevisionMedia.
- Public delivery hanya diizinkan untuk Destination ACTIVE yang tercantum pada destinations array published TravelProductRevision dari minimal satu TravelProduct PUBLISHED + ON. Jangan memakai ProductDestination mutable untuk visibility publik; perubahan relasi draft tidak boleh bocor sebelum publish. Media harus PUBLIC+CLEAN, varian cocok dengan checksum/object version, dan seluruh deletion latch kosong.
- Penggantian/penghapusan cover mengunci Destination sebelum MediaAsset, memvalidasi ulang purpose/scan/variants/latches, dan tidak menghapus binary asset. Cover boleh diasosiasikan saat PRIVATE+CLEAN; public delivery baru dibuka setelah DestinationMedia tersimpan dan persetujuan MFA berhasil. MediaVisibilityService mengenali DestinationMedia sebagai typed owner.
- MediaCleanupWorker harus menganggap DestinationMedia sebagai source association dan tidak menghapus objek storage yang masih menjadi cover; pemeriksaan orphan mencakup relasi ini sebelum delete reservation. Migration memberi SELECT hanya ke media_cleanup_worker, media_delivery_manager, dan media_public_delivery sesuai kebutuhan worker.

## Runtime reschedule peserta dan BALANCE scoped

- Assignment Departure aktif per peserta menjadi sumber kebenaran jadwal, H-3 deadline, dan manifest setelah reschedule. bookings.departure_id tetap Departure asal checkout dan tidak boleh dipakai sebagai jadwal aktif setelah split cohort.
- H-3 processor memilih assignment peserta ACTIVE ketika `balance_due_at` (H-2 pukul 00.00 WIB, yaitu setelah hari pembayaran H-3 berakhir) telah tercapai dan remainingAmount > 0. Sebelum forfeiture, rekonsiliasi PaymentAttempt BALANCE aggregate (yang memengaruhi semua peserta) atau participant-scoped untuk peserta yang sedang dievaluasi; attempt scoped milik peserta lain tidak memblokir forfeiture peserta ini. UNKNOWN/CREATING/PENDING yang relevan atau PaymentException unresolved menunda forfeiture peserta yang terpengaruh.
- Processor mengunci Departure assignment dan Booking/participant/obligation sesuai urutan lock kanonis, menghitung ulang remainingAmount, menandai hanya peserta sasaran FORFEITED, dan meminta Scheduling melepas capacity membership. Setiap peserta FORFEITED melepaskan tepat satu slot peserta; V1 tidak menggunakan perhitungan kapasitas berbasis kelompok. Assignment, participant state, membership, counter, AuditEvent, Outbox, dan marker idempotency commit atomik.
- Marker H-3 harus di-key oleh participant assignment ID/deadline version, bukan hanya PaymentObligation+Booking.departure_id. Reschedule ke assignment/deadline baru membuat evaluasi H-3 baru yang dapat dijalankan.
- BALANCE participant-scoped dibuat dengan amount tepat remainingAmount peserta dari snapshot/ledger. FULL/DEPOSIT tetap aggregate; aggregate BALANCE menghitung SUM remainingAmount seluruh peserta ACTIVE hanya selama Booking memiliki satu active Departure cohort. Setelah split ke beberapa Departure, BALANCE wajib participant-scoped. PaymentObligation row lock menserialisasi semua BALANCE attempt agar attempt aggregate dan scoped tidak overlap. Transaksi scoped membuat PaymentTransactionParticipantAllocation hanya untuk peserta target.
- Booker tetap memulai pembayaran melalui grant Booking. Tidak ada participant login/portal. Admin dapat mengarahkan Booker/pemohon ke alur pembayaran Booking yang sah; tidak ada bukti transfer manual atau pengakuan berdasarkan screenshot.
- Admin-assisted WhatsApp exception setelah cutoff normal reschedule H-7 memerlukan approval dan pemeriksaan ulang eligibility/payment sebelum execute. RemainingAmount wajib SETTLED/terverifikasi hanya jika target Departure H-3 atau lebih dekat; untuk target lebih dari H-3, saldo boleh tersisa dan assignment.balance_due_at mengikuti H-3 Departure target. Attempt/exception pembayaran yang relevan dan ambigu harus direkonsiliasi sebelum perpindahan.

## Enkripsi kode izin peserta (Permit)

Kode izin resmi peserta disimpan sebagai ciphertext AES-256-GCM pada `booking_participants.hiking_booking_code_ciphertext`. Kode hanya didekripsi di backend untuk Admin yang lolos permission `participant.permit.read`; AuditEvent tidak boleh memuat nilai kode. Purpose enkripsi `PERMIT_CODE` memakai key ring `PARTICIPANT_PII_ENCRYPTION_KEY_V1/V2` dan AAD khusus sehingga ciphertext tidak dapat dipindahkan ke tujuan PII lain.

### Upgrade instalasi yang sudah memiliki kode izin plaintext

Lakukan upgrade pada maintenance window dengan API dan worker dihentikan agar writer versi lama tidak berjalan bersamaan dengan backfill.

1. Pastikan backup database dapat dipulihkan dan provision key enkripsi per instalasi. Key harus base64 dari tepat 32 byte; jangan menaruh nilainya di Git atau log. Pertahankan setiap versi key lama selama ciphertext masih menggunakannya.
2. Deploy artefak aplikasi yang memuat migration expand dan command backfill. Jalankan Prisma migrate deploy. Migration expand menambahkan kolom ciphertext; migration contract berikutnya sengaja gagal-closed bila masih ada plaintext.
3. Jika migration contract berhenti dengan `PARTICIPANT_PERMIT_CODE_BACKFILL_REQUIRED`, jalankan build API, lalu `rushx participant:permit:backfill` dari folder `apps/backend` dengan `DATABASE_URL` dan key versi aktif tersedia pada environment proses. Command mengunci baris per batch, mengenkripsi kode, menyimpan ciphertext, lalu mengosongkan kolom plaintext dalam transaksi. Output hanya jumlah baris; nilai kode tidak dicetak.
4. Setelah command sukses dan plaintext tersisa nol, tandai migration contract yang gagal sebagai rolled back menggunakan Prisma `migrate resolve --rolled-back 20261226171000_permit_code_encryption_contract`, lalu jalankan `rushx prisma:migrate:deploy` dari folder `packages/database` untuk menerapkan kontrak final yang menghapus kolom plaintext.
5. Verifikasi schema assertions dan uji pembacaan/pencatatan Permit dengan akun Admin yang memiliki permission khusus. Baru setelah itu hidupkan kembali API/worker.

Pada database baru tanpa kode izin lama, kedua migration dapat diterapkan langsung dan command backfill menjadi no-op. Jika backfill menemukan nilai kosong/invalid atau keadaan kolom ganda yang tidak konsisten, command berhenti tanpa mencetak PII; jangan memaksa migration contract. Pulihkan dari backup atau investigasi data sebelum melanjutkan.

## Enkripsi PII Booker dan peserta Booking — prosedur upgrade bertahap

Key `PARTICIPANT_PII_ENCRYPTION_KEY_V1/V2` dan `PARTICIPANT_PII_ENCRYPTION_ACTIVE_KEY_VERSION` harus diprovisikan per instalasi dari secret manager. Setiap key adalah Base64 tepat 32 byte. Jangan pernah menyalin key ke Git, file contoh, log, atau tiket. Reader harus memiliki seluruh key version yang dibutuhkan ciphertext/backup.

Migration `20261230100000_booking_pii_encryption_expand` hanya menambahkan kolom ciphertext nullable pada Booker dan BookingParticipant. Migration ini tidak melakukan backfill, tidak mengubah plaintext, dan tidak menghapus kolom legacy.

### Urutan operasional

1. Ambil dan verifikasi backup sesuai kebijakan instalasi. Pastikan database target, versi schema, key V1/V2, dan akses operator telah diidentifikasi.
2. Deploy artifact yang berisi schema expand, checkout dual-write, consumer yang kompatibel, dan command PII. Jalankan migration expand melalui deployment pipeline; jangan jalankan contract migration yang belum tersedia.
3. Dari folder `apps/backend`, build artifact backend agar command berada di `dist/commands`. Jalankan `rushx booking:pii:backfill` dengan `DATABASE_URL` dan key PII pada environment proses. Command mengenkripsi row yang belum memiliki ciphertext, memverifikasi ciphertext yang sudah ada pada row yang diproses, memakai batch/row lock, dan mempertahankan plaintext.
4. Jalankan `rushx booking:pii:verify` pada database yang sama. Command read-only memeriksa coverage, dekripsi berdasarkan purpose/key version, dan kecocokan dengan plaintext sumber selama masa transisi. Exit code non-zero atau counter missing/decrypt failure/mismatch berarti hentikan rollout; jangan memaksa lanjut.
5. Pastikan checkout baru dual-write ciphertext dan plaintext selama masa kompatibilitas; pastikan BookingRead, ParticipantRead yang berizin, WhatsApp, Departure Manifest, dan daftar pengingat pelunasan menggunakan purpose dekripsi yang benar. Departure Manifest dan pengingat pelunasan membaca `full_name_ciphertext` lebih dulu dan hanya mengambil `full_name` legacy bila ciphertext belum tersedia. Uji pencarian Admin, akses tanpa permission, kegagalan key, dan seluruh jalur notifikasi.
   Manifest belum membuktikan cutover seluruh PII: kelengkapan intake memakai ciphertext bila tersedia dengan fallback legacy selama backfill. Booking Admin dan Participant workspace masih memakai `full_name` plaintext untuk pencarian; jangan menghapus kolom legacy sebelum strategi pencarian terenkripsi atau perubahan perilaku disetujui dan diuji.
6. Jangan menghapus/men-null plaintext melalui backfill. Pencarian substring Booker/peserta masih bergantung pada kolom plaintext; strategi pengganti harus disetujui dan diuji sebelum kolom legacy dapat dikontrakkan.
7. Migration contract/kolom drop hanya boleh dirancang dan dijalankan melalui perubahan forward-only terpisah setelah data preflight, seluruh consumer, trigger/CHECK, retention/anonymization, pencarian, key recovery, dan backup/restore telah diverifikasi. Tidak ada contract migration pada tahap expand ini.

Command tidak mencetak nilai PII, ciphertext, key, atau row identifier; output hanya agregat jumlah dan status. Command harus dihentikan bila key tidak tersedia/invalid atau data tidak dapat diverifikasi. Jalankan pada maintenance window yang disetujui bila beban/lock database mengharuskannya; jangan menganggap hasil source-level atau unit test sebagai bukti data production telah ter-backfill.
