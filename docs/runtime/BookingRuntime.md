# Spesifikasi Runtime Booking

> Spesifikasi kontrak runtime Booking V1. Dokumen ini mengoperasionalkan desain SG-001 tanpa menggantikan atau mengubah business rules, kontrak API, schema database, matriks otorisasi, security rules, atau acceptance testing.

## 1. Tujuan dan otoritas

Dokumen ini menjabarkan rencana backend SG-001 untuk checkout publik anonim, pengisian data peserta dan perlindungan NIK sebagai PII, pembuatan Booking, inisialisasi tahap pembayaran, dan konfirmasi Booking.

Urutan otoritas:
1. [Alur Booking dan Checkout](../business/BusinessRules.md) yang telah ditetapkan.
2. [Kontrak Data Identitas dan Checkout](../security/SecurityRules.md) hanya untuk batas data sensitif; tidak ada upload KTP pada NUN V1.
3. [Kontrak API Booking dan Payment](../api/BookingPaymentAPI.md).
4. [Data Dictionary](../database/DataDictionary.md) dan [Database Design](../database/DatabaseDesign.md).
5. [Matriks Otorisasi Backend](../security/AccessControl.md), [Kontrak Integrasi Modul Backend](../architecture/ModuleContracts.md), dan [Spesifikasi Pengujian Backend](../testing/TestingStrategy.md).
6. Dokumen ini hanya mengatur urutan implementasi, batas komponen logis, perilaku operasional, dan traceability.

Jika dokumen ini tampak bertentangan dengan sumber yang lebih tinggi, hentikan pekerjaan yang terdampak dan catat discrepancy. Jangan mengubah spesifikasi yang telah ditetapkan secara diam-diam.

## 2. Cakupan dan hal yang tidak dikerjakan

### Termasuk
- Lifecycle anonymous checkout context untuk Open Trip dan penerimaan Private Trip Offer.
- Pengumpulan data Booker dan peserta dalam satu sesi checkout website NUN.
- Input NIK sebagai teks yang terikat pada BookingParticipant; tidak ada unggahan foto KTP.
- Validasi server, kelayakan usia, enkripsi, masking, audit, idempotency, dan kontrol penyalahgunaan.
- Pembuatan Booking awal, PaymentObligation, dan `PublicBookingAccessGrant` secara atomik.
- Batas instruksi pembayaran Midtrans, callback/Get Status, penerimaan exception receipt, dan konfirmasi Booking setelah pembayaran diakui.
- Kelayakan peserta untuk manifest melalui pembacaan Booking terkonfirmasi dan CapacityAllocation; tidak ada attendance registration port.
- Penerbitan/rotasi cookie akses Booker pasca-checkout, expiry/revocation grant, cleanup, retry, dan rekonsiliasi.

### Secara eksplisit tidak termasuk
- Akun pelanggan, password, OTP, konfirmasi mandiri peserta, participant intake token, pengiriman undangan/link, alur wali/minor, checkout WNA, KTP_BACK, formulir refund publik, hosted payment redirect, dan penulisan langsung Booking ke tabel Operations.
- Memilih vendor storage/scanner atau mengklaim adapter sudah tersedia.
- Subsystem attendance. Konfirmasi Booking hanya mengubah state Booking/pembayaran; manifest dibaca dari peserta Booking terkonfirmasi dan alokasi yang memenuhi syarat.
- Rollout production sebelum seluruh gerbang operasional dan keamanan disetujui.
- Implementasi runtime modul bisnis sebelum audit Docs-First seluruh modul selesai.

## 3. Batas modul runtime

Gunakan arsitektur NestJS modular monolith dan Prisma/PostgreSQL yang sudah dipilih. Batas berikut adalah tanggung jawab logis; nama dapat menyesuaikan konvensi repository tanpa mengubah perilaku.

| Batas logis | Memiliki tanggung jawab | Tidak boleh memiliki |
|---|---|---|
| PublicCheckout | Pembuatan context, pengikatan cookie checkout, lifecycle slot, expiry context | Identitas/akun pelanggan; akses Booking setelah checkout |
| Booking | Pembuatan Open Trip, konversi Private Trip Offer, snapshot Booking, persistence peserta, lifecycle Booking, `PublicBookingAccessGrant` | Detail internal provider pembayaran, tabel Operations |
| ParticipantIntake | Validasi field, normalisasi, kelayakan usia, versi intake | Perubahan policy dokumen identitas |
| Data identitas peserta | Validasi NIK 16 digit, enkripsi, masking, dan pembacaan terbatas sesuai permission PII | CMS MediaAsset |
| Payment | PaymentObligation, instruksi Midtrans, callback/Get Status, PaymentTransaction dan PaymentException; `PaymentSubmission`/`PaymentVerification` hanya ekstensi generik yang tidak digunakan NUN V1 | Mutasi langsung status Booking melalui API publik |
| Operations manifest read | Pembacaan manifest dari Booking dan CapacityAllocation | Penulisan attendance atau registrasi peserta saat konfirmasi |
| Audit/Outbox | Fakta audit append-only dan pekerjaan asinkron durable | Keputusan otorisasi bisnis |

Controller tetap tipis: membaca DTO, menjalankan guard tingkat request, memanggil application use case, dan memetakan domain error ke API error yang stabil. Domain/application service memiliki invariant dan transaksi. Repository memiliki query persistence. Provider adapter mengimplementasikan port yang eksplisit.

### 3.1 Akses Booker setelah checkout

`PublicCheckoutContext` selesai saat Booking commit dan tidak digunakan untuk membaca instruksi pembayaran. Booking membuat `PublicBookingAccessGrant` satu per Booking dalam transaksi yang sama. Backend mengirim token hanya melalui cookie host-only Secure/HttpOnly yang path-scoped pada Booking reference. Semua request ringkasan/pembayaran mengirim cookie otomatis melalui browser; JavaScript tidak membaca nilainya. Replay idempotent identik dengan checkout context cookie yang masih valid merotasi grant dan mengirim ulang cookie tanpa membuat Booking baru. Tidak ada akun pelanggan, password, OTP, magic link, atau pemulihan publik. Jika cookie hilang, pelanggan menghubungi kanal resmi NUN.
## 4. Lifecycle anonymous checkout context

### 4.1 Membuat context

Endpoint kanonis: `POST /public/checkout/contexts`.

- Terima tepat satu typed target: `departureId` untuk Open Trip atau `privateTripOfferId` untuk penerimaan Private Trip Offer.
- Terima `participantCount` immutable dan jenis checkout.
- Validasi target memenuhi syarat dan terlihat untuk checkout publik; penerimaan Private Trip juga memerlukan akses penerima Offer yang telah diverifikasi.
- Buat satu context dan tepat sebanyak `participantCount` participant slot dalam satu transaksi.
- Ikat context pada satu target dan jumlah peserta. Perubahan salah satunya mengharuskan context lama dicabut/kedaluwarsa dan context baru dibuat.
- Simpan credential context opaque hanya pada cookie host-only, Secure, HttpOnly. Jangan pernah mengembalikan cookie secret dalam JSON, URL, log, analytics, atau client storage.
- Context ID dan slot ID adalah identifier, bukan credential. Open Trip context creation tanpa cookie context sebelumnya adalah origin-only bootstrap; response menetapkan cookie dan mengembalikan `csrfToken` no-store yang terikat pada cookie context. Private Trip Offer context creation harus memakai `PublicPrivateTripRequestAccessGrant` + `X-CSRF-Token` Request grant. Mutasi berikutnya wajib cookie binding + `X-CSRF-Token` capability yang sesuai + exact Origin/Referer.
- Terapkan rate limit dan kontrol penyalahgunaan dengan kombinasi IP, context, dan target yang sesuai tanpa mencatat data identitas mentah.

### 4.2 State context

Gunakan lifecycle dan constraint persistence yang sudah ditentukan schema SG-001. Application harus menolak context yang expired, revoked, completed, target mismatch, count mismatch, atau cookie mismatch. Penyelesaian context hanya dapat terjadi satu kali dan timestamp ditentukan server. Context completed tidak dapat diikat ulang atau digunakan untuk Booking lain.

### 4.3 Participant slot

- Server menerbitkan slot ID opaque; browser mempertahankan slot ID bersama state formulir peserta.
- Slot ID tetap stabil jika pengguna mengurutkan ulang kartu peserta.
- Setiap slot hanya dimiliki satu context. API harus menolak referensi unggahan lintas context atau lintas slot.
- Jumlah peserta yang dikirim harus tepat sama dengan jumlah immutable pada context. Jangan membuat placeholder.

## 5. Pengumpulan dan validasi data peserta

### 5.1 Booker

Field wajib: nama lengkap sesuai KTP, nomor WhatsApp, dan email. Normalisasi nomor telepon ke format kanonis sambil mempertahankan input yang terlihat pengguna bila berguna untuk koreksi. Validasi sintaks email dan batas panjang. Validasi kontak tidak boleh dianggap sebagai verifikasi identitas.

### 5.2 Setiap peserta

Field wajib V1:
- Nama lengkap sesuai KTP.
- Tanggal lahir.
- NIK sebagai string (bukan JSON numeric); tepat 16 digit desimal dan mempertahankan angka nol di depan.
- Kode gender `MALE` atau `FEMALE`; label Bahasa Indonesia hanya untuk tampilan.
- Nomor WhatsApp peserta yang dinormalisasi dan divalidasi sebagai kanal kontak peserta.
- Alamat KTP yang diwajibkan untuk SIMAKSI.
- Kode booking pendakian/izin resmi.
- Tidak ada unggahan evidence identitas pada V1.
- Nama, hubungan, dan nomor telepon kontak darurat.
- Catatan kesehatan/alergi bila kontrak menandainya opsional.

Nama field DTO dan status wajib/opsional tetap mengikuti kontrak API kanonis dan schema. Jangan membuat field baru atau melonggarkan field wajib melalui dokumen ini.

### 5.3 Kelayakan dan validasi

- Kelayakan V1 adalah WNI-only; jangan menambahkan field nationality/region/passport pada request V1.
- Usia minimum 17 tahun pada waktu checkout yang dihitung server. Gunakan jam server otoritatif dan aturan timezone/date-only yang telah ditentukan; jangan percaya perhitungan usia dari browser.
- Tolak record peserta yang tidak lengkap, format salah, di luar rentang, atau tidak konsisten sebelum transaksi Booking dibuka.
- Nilai gender harus sesuai kosakata CHECK database. Label UI tidak disimpan.
- Pengumpulan NIK/KTP bukan bukti bahwa kewarganegaraan telah diverifikasi. Jangan mengklaim adanya verifikasi otomatis.
- Pemetaan SIMAKSI/izin khusus tujuan diperiksa saat onboarding tujuan. Jangan mengubah kode gender secara diam-diam.

### 5.4 Booker attestation

Wajibkan `bookerAttestation: true` pada checkout. Server membuat timestamp dan menyimpan versi teks attestation yang disepakati. Browser tidak boleh mengirim timestamp atau versi teks. Pernyataan tingkat Booker mencakup seluruh data rombongan yang dikirim; bukan konfirmasi individual peserta dan bukan verifikasi identitas.

## 6. Perlindungan data identitas tanpa unggahan dokumen

Checkout NUN V1 hanya menerima data identitas dalam bentuk field teks. Booker mengirim NIK peserta sebagai string 16 digit; backend memvalidasi sebelum enkripsi application-layer dan penyimpanan. Tidak ada foto/scan KTP, upload intent identitas, temporary upload, scanner identitas, claim Restricted Evidence KTP, atau record KTP_FRONT. NIK dimasking pada tampilan biasa, akses penuh dibatasi melalui permission dan kebutuhan tugas, setiap pembacaan sensitif diaudit, dan nilai lengkap tidak boleh masuk log, analytics, atau audit umum.

Restricted Evidence tetap merupakan domain generik terpisah untuk kebutuhan instalasi lain yang benar-benar memiliki bukti identitas atau dokumen terbatas. Kemampuan generik tersebut tidak diaktifkan oleh checkout NUN V1 dan tidak boleh menjadi prasyarat Booking.

## 7. Use case pembuatan Booking

### 7.1 Open Trip

Endpoint kanonis: `POST /public/bookings`.

Sebelum transaksi:
1. Validasi idempotency key dan bentuk request.
2. Ambil context aktif dari cookie terlindungi; verifikasi target Departure dan jumlah peserta secara tepat.
3. Validasi product/Departure/package/Meeting Point/add-on yang masih dapat dipesan secara publik serta seluruh input harga immutable.
4. Validasi Booker dan seluruh field peserta; hitung usia di server.
5. Validasi NIK setiap peserta sebagai string 16 digit; tidak ada unggahan atau verifikasi file identitas.
6. Validasi payment plan terpilih dan hitung nilai uang dengan aturan decimal/minor-unit yang aman terhadap mata uang.
7. Pastikan refund policy yang resmi, berlaku, dan telah dipublikasikan tersedia sebelum checkout berbayar production diaktifkan. Jika tidak tersedia, blokir checkout berbayar production; jangan mengarang policy.

Dalam transaksi:
- Kunci resource mengikuti urutan lock kanonis pada desain SG-001.
- Validasi ulang kapasitas, state Departure/product, input snapshot harga, state context, idempotency, dan claimability evidence setelah lock diperoleh.
- Buat Booking berstatus `PENDING_PAYMENT`, snapshot/attestation Booker, tepat satu BookingParticipant per peserta yang dikirim, snapshot immutable product/package/Meeting Point/itinerary/price/terms/refund policy, add-on, CapacityAllocation/counter, satu PaymentObligation, BookingStatusHistory, AuditEvent, OutboxMessage, IdempotencyRecord, dan penyelesaian context satu kali.
- Jangan membuat record attendance saat checkout atau konfirmasi Booking.
- Commit seluruh fakta database secara atomik.

### 7.2 Penerimaan Private Trip Offer

Endpoint kanonis: `POST /public/private-trip-offers/{offerCode}/accept`.

- Wajibkan `PublicPrivateTripRequestAccessGrant` penerima Offer yang valid, `X-CSRF-Token` yang terikat pada grant tersebut, exact Origin/Referer, dan checkout context yang terikat pada Offer yang sama. Token diambil dari create Request response atau `GET /public/private-trip-requests/current` no-store.
- Jumlah peserta wajib sama dengan jumlah immutable pada Offer.
- Gunakan validasi peserta, enkripsi/masking NIK, attestation Booker, pricing/payment-plan, dan jaminan idempotency yang sama seperti Open Trip. Tidak ada claim KTP CLEAN atau Restricted Evidence pada checkout NUN V1.
- Validasi Offer/Request/recipient/expiry, buat atau tetapkan Departure, buat Booking/peserta/snapshot/alokasi kapasitas GROUP/PaymentObligation, cabut Request grant, dan transisikan Offer/Request secara atomik. Tidak ada upload/claim identity evidence atau payment proof dari browser.
- Satu Request hanya boleh memiliki satu Offer yang diterima dan satu Offer hanya menghasilkan satu Booking. Transaksi gagal tidak boleh meninggalkan konversi parsial.

### 7.3 Payment plan

- `FULL`: satu pembayaran penuh sesuai payment policy D2 §2.5.
- `DEPOSIT_AND_BALANCE`: satu pembayaran awal sesuai rasio D2 §2.5, lalu satu pembayaran akhir seluruh sisa kewajiban.
- Open Trip dan Private Trip mendukung kedua pilihan.
- Tidak ada cicilan tahap ketiga.
- Backend menghitung ulang dan memvalidasi semua nominal; jangan mempercayai total dari client.
- Deadline pelunasan sisa kewajiban mengikuti D2 §2.9. Expiry transaksi provider untuk `FULL`/`DEPOSIT`/`BALANCE` mengikuti konfigurasi dan response Midtrans yang diverifikasi setelah merchant onboarding; tidak ada TTL lokal yang di-hardcode. Jika provider tidak memberikan expiry yang dapat diverifikasi, jangan mengarang tenggat lokal. Booking hanya menjadi EXPIRED setelah expiry provider dan status pembayaran direkonsiliasi; dana terlambat/ambigu tidak pernah mengaktifkan ulang Booking otomatis dan masuk rekonsiliasi.

### 7.4 Expiry instruksi pembayaran dan rekonsiliasi pembayaran terlambat

- Expiry transaksi ditetapkan dari konfigurasi/response Midtrans yang benar-benar terverifikasi setelah merchant onboarding. Server menyimpan fakta expiry provider; browser hanya menampilkan `providerExpiresAt` bila tersedia dan tidak membuat countdown/deadline lokal pengganti.
- Terapkan perilaku yang sama untuk Open Trip publik dan penerimaan Private Trip Offer publik, tanpa membedakan format perjalanan.
- Simpan expiry provider yang diverifikasi pada target additive `PaymentInstruction.provider_expires_at` dan tampilkan sebagai `providerExpiresAt` bila tersedia pada response API payment-instructions. Kolom legacy `valid_until` bukan sumber kebenaran expiry Midtrans. Nilai expiry berasal dari konfigurasi/response provider, bukan dihitung dengan TTL lokal.
- Instruksi `BALANCE` mengikuti expiry Midtrans yang dikonfigurasi dan diverifikasi dengan cara yang sama seperti instruksi awal. Business deadline pelunasan sesuai D2 §2.9 adalah aturan terpisah, bukan TTL transaksi provider.
- Saat callback Midtrans tervalidasi atau rekonsiliasi Get Status yang diotorisasi membuktikan transaksi telah expired, jalankan satu use case transaksional dengan urutan lock kanonis: ubah Booking `PENDING_PAYMENT` → `EXPIRED`, CapacityAllocation aktif `ACTIVE` → `RELEASED`, dan PaymentInstruction awal aktif `ACTIVE` → `REVOKED`; status PaymentObligation tetap diturunkan dari transaksi yang diakui. Ini adalah state schema yang sudah ada; jangan menambahkan status PaymentInstruction `EXPIRED` yang tidak didukung. Simpan transisi/outbox secara atomik dan buat callback/reconciliation race idempoten.
- Callback yang diterima setelah expiry provider tidak otomatis berarti pembayaran terlambat: bandingkan timestamp transaksi provider yang terautentikasi dengan `provider_expires_at` yang diverifikasi. Pembayaran yang terbukti berhasil sebelum expiry tidak diklasifikasikan terlambat hanya karena webhook tertunda; rekonsiliasi tetap memeriksa status provider dan state Booking/kapasitas saat ini. Jika expiry telah melepas kapasitas, tidak ada reaktivasi atau reacquisition otomatis; pemulihan hanya melalui keputusan Admin yang diaudit setelah pemeriksaan kapasitas. `transferredAt` dari pelanggan dan jam browser bukan bukti provider yang otoritatif.
- Untuk status callback yang hilang, ambigu, atau out-of-order, backend melakukan Get Status API server-to-server dengan credential Midtrans dan mencocokkan merchant/environment, order/transaction ID, amount, currency, serta status. Admin hanya dapat menjalankan rekonsiliasi terbatas bila diberi permission, reason, idempotency, dan audit; ini bukan verifikasi rutin atau penerimaan manual berdasarkan klaim pelanggan. Pemulihan kapasitas/Booking hanya melalui operasi terotorisasi dan tidak boleh menjual melebihi kapasitas. Jangan menjual melebihi kapasitas atau mengambil kapasitas secara otomatis.
- **Mekanisme V1 tanpa payment-expiry worker:** callback provider tervalidasi memicu pemeriksaan status dan transisi expiry bila provider mengonfirmasi expired. Jika callback tidak diterima atau status ambigu, Admin melakukan rekonsiliasi Get Status secara terotorisasi dan diaudit. Tidak ada scheduler/polling worker khusus untuk expiry Booking pada V1. Selama expiry belum dapat diverifikasi, Booking dan alokasi kapasitas tidak dilepas berdasarkan jam lokal; status tetap menunggu rekonsiliasi. Ini menghindari worker baru dan TTL buatan, dengan konsekuensi kapasitas dapat tertahan sampai callback atau rekonsiliasi Admin.
- Konfigurasikan expiry pada sisi Midtrans hanya sesuai kemampuan provider yang telah diverifikasi saat onboarding dan simpan nilai yang benar-benar dikembalikan provider. Jika provider tidak memberi expiry, backend tidak membuat TTL lokal; status tetap mengikuti fakta provider dan rekonsiliasi. Instruksi baru hanya boleh memakai expiry dari response/configuration provider yang sah, bukan tenggat lokal yang di-reset.
- Saat expiry, pembacaan payment-instructions mengembalikan `bookingStatus=EXPIRED` tanpa instruksi aktif; frontend mengikuti state tersebut dan tidak membuat status expiry lokal.

### 7.5 Pemrosesan deadline forfeiture peserta H-3

Deadline H-3 adalah business deadline D2, bukan expiry transaksi provider. V1 tetap memerlukan satu processor terjadwal untuk menerapkan forfeiture peserta yang belum melunasi; processor ini berjalan sebagai workload in-process pada modular monolith dan tidak memerlukan service, database, atau control plane terpisah.

- Processor hanya memilih Booking/participant yang sudah melewati deadline H-3 menurut policy timezone dan database time yang ditetapkan D2, dengan `status=ACTIVE` dan `remainingAmount > 0`. Peserta yang telah lunas tidak disentuh.
- Untuk setiap peserta, transaksi mengikuti lock order D3 dan menghitung ulang paid-share/remainingAmount dari ledger; tidak mempercayai snapshot hasil query awal.
- Ubah peserta menjadi `FORFEITED` satu kali, keluarkan remainingAmount dari collectibleBalance, pertahankan fakta pembayaran agregat/ledger historis, dan jangan mengembalikan paid-share atau mengalihkan slot.
- Lifecycle peserta, AuditEvent, dan OutboxMessage dicatat atomik. Retry/parallel run/cancellation/payment verification harus idempoten dan menghasilkan satu state terminal; worker tidak boleh mengubah peserta lain dalam Booking yang sama.
- Job ini berbeda dari payment-expiry worker: tidak memeriksa atau mengarang expiry Midtrans, tidak mengubah Booking menjadi EXPIRED, dan tidak melepas CapacityAllocation Departure secara otomatis.

Kriteria transaksi/lock order dimiliki D3; acceptance dan race tests dimiliki D10; status implementasi/evidence processor dicatat pada T.

## 8. Batas konfirmasi pembayaran dan Booking

- Screenshot/receipt atau klaim pembayaran dari pelanggan bukan transaksi yang diakui dan tidak mengonfirmasi Booking. NUN V1 tidak menerima upload bukti pembayaran pelanggan.
- Hanya callback Midtrans yang signature/authenticity dan binding transaksinya tervalidasi, atau rekonsiliasi Admin atas dana nyata melalui dashboard/API provider yang diaudit, yang dapat menghasilkan fakta pembayaran untuk use case konfirmasi Booking.
- Pembayaran agregat Booking yang terverifikasi sesuai payment plan D2 memicu konfirmasi sesuai kontrak yang telah ditetapkan. Sistem mengalokasikan nominal transaksi agregat yang terverifikasi ke peserta melalui ledger internal yang dapat diaudit.
- Use case konfirmasi Booking memperbarui Booking dan fakta pembayaran dalam transaksi PostgreSQL yang sama. Use case ini tidak memanggil Operations attendance port.
- Peserta pada Booking terkonfirmasi menjadi eligible untuk manifest Departure. Tidak ada attendance row dan Booking tidak menulis tabel Operations.
- Jika persistence Booking/pembayaran gagal, transaksi konfirmasi harus rollback. Tidak ada registrasi attendance Operations terpisah dalam transaksi ini.
- Verifikasi/konfirmasi provider bersifat idempoten. Callback terlambat/duplikat, underpayment, overpayment, amount/currency/stage mismatch, dan transaksi yang benar-benar terjadi setelah expiry mengikuti rekonsiliasi atau PaymentException; tidak boleh diam-diam mengonfirmasi Booking. `PaymentSubmission` hanya ekstensi generik pembayaran manual dan tidak digunakan pada NUN V1.

## 9. Perlindungan data, otorisasi, dan audit

- Enkripsi NIK, alamat KTP, dan catatan kesehatan/alergi pada application layer sebelum persistence. Gunakan desain managed key/envelope encryption dengan key identifier berversi; provider KMS/HSM dan custody kunci merupakan keputusan infrastruktur, bukan asumsi dokumen ini.
- Dekripsi hanya boleh dilakukan dalam use case terautentikasi dengan scope sempit. Jangan mengembalikan ciphertext, key identifier, atau nilai identitas lengkap melalui DTO biasa.
- Masking nilai sensitif secara default. Akses penuh terhadap NIK memerlukan permission PII terpisah, resource scope, reason, step-up sesuai ketentuan, dan audit immutable. Restricted Evidence generik hanya berlaku bila diaktifkan oleh policy instalasi lain; bukan bagian checkout NUN V1.
- Jangan menaruh NIK, alamat, catatan kesehatan, cookie, atau secret pada log, analytics, pesan error, atau metadata AuditEvent biasa.
- Checkout NUN V1 tidak menyediakan pencarian, metadata read, atau binary read Restricted Evidence. Bila subsistem generik tersebut diaktifkan oleh instalasi lain, ketiga permission harus dipisahkan.
- Terapkan Origin/CSRF, kebijakan cookie Secure/HttpOnly/SameSite sesuai kontrak keamanan API, rate limit, batas ukuran request, dan public error generik yang tidak membocorkan keberadaan peserta/identitas.
- Tetapkan prosedur operasional retensi, penghapusan, legal hold, enkripsi backup, dan rotasi kunci sebelum penggunaan production.

## 10. Kegagalan, retry, dan rekonsiliasi

| Kegagalan | Hasil yang diwajibkan |
|---|---|
| Peserta atau usia tidak valid | Tolak sebelum transaksi Booking; tidak ada record parsial |
| Context/slot/target binding salah | Tolak; tidak ada Booking atau participant write parsial. Checkout NUN V1 tidak membuat evidence claim |
| Status transaksi Midtrans pending/deny/cancel/expire/unknown setelah Booking dibuat | Tidak mengubah Booking menjadi CONFIRMED atau PaymentObligation menjadi PAID; status diperiksa melalui callback/Get Status dan rekonsiliasi provider, bukan retry upload bukti pelanggan |
| Tenggat pembayaran Booking tercapai tanpa pembayaran terverifikasi | Expire percobaan, lepaskan kapasitas yang ditahan satu kali, dan tolak retry checkout yang sudah usang |
| Callback provider tiba setelah deadline Booking | Verifikasi timestamp provider terautentikasi; pembayaran tepat waktu dapat diterima secara idempoten, pembayaran yang benar-benar terlambat/ambigu masuk rekonsiliasi dan tidak mengaktifkan Booking otomatis |
| Idempotency key duplikat, payload sama | Kembalikan hasil logis pertama |
| Key sama, payload berbeda | Conflict deterministik |
| Kapasitas habis sebelum commit | Rollback; tidak ada Booking/evidence claim parsial |
| Storage/scanner tidak tersedia | Fail closed; pertahankan state retryable jika aman |
| Transaksi DB gagal | Rollback seluruh fakta Booking; tidak ada attendance record |
| Persistence konfirmasi Booking gagal | Rollback konfirmasi Booking dan fakta pembayaran bersama |
| Perlombaan cleanup dengan claim | Protokol reservasi row memilih satu pemenang; objek yang sudah di-claim/Legal Hold tidak dihapus |
| Worker crash | Retry Outbox dan rekonsiliasi; operasi idempoten |

Proses terjadwal/rekonsiliasi SG-001: expire checkout context yang ditinggalkan, bersihkan context/slot teknis yang kedaluwarsa sesuai retensi, deteksi row yatim, dan rekonsiliasi delivery Outbox. Cleanup upload object, upload capability, dan scanner job untuk bukti payout Refund (`REFUND_PROOF`) serta lampiran Finance (`EXPENSE_ATTACHMENT`) mengikuti worker SG-008; tidak ada lifecycle upload bukti pembayaran pelanggan pada NUN V1. Setiap worker harus idempoten, dapat diamati, memiliki batas retry, dan dapat diaudit.

## 11. Observability dan runbook operasional

Catat correlation ID, referensi context/Booking, transisi state aman, jumlah retry, dan kode error provider-neutral. Jangan mencatat PII peserta atau identifier evidence mentah pada telemetry umum.

Runbook SG-001 harus mencakup: penyalahgunaan context, kunci enkripsi NIK tidak tersedia/rotasi, Outbox backlog, konflik kapasitas, webhook Midtrans tertunda/invalid, Get Status reconciliation, PaymentException, serta kegagalan query/read manifest dan rollback transaksi Booking/Payment. Gangguan storage/scanner, upload macet, dan penghapusan asset ditangani melalui runbook media SG-008; Restricted Evidence generik bukan prasyarat checkout NUN V1. Threshold alert dan kepemilikan on-call harus ditetapkan sebelum production.

## 12. Kepemilikan dependency implementasi

Urutan pekerjaan, dependency implementasi, status modul, blocker, dan bukti eksekusi dicatat pada [Progress Implementasi](../implementation/ImplementationProgress.md). Runtime prerequisites dan deployment procedure dimiliki D9; acceptance/test ID dimiliki D10. Bagian ini tidak menyimpan checklist atau snapshot progres.

## 13. Owner inputs dan deployment boundary

Kebijakan WNI-only, identitas peserta, SIMAKSI, refund, reschedule, deadline pelunasan, retensi, dan kanal dukungan pelanggan dimiliki [Business Decisions](../business/BusinessDecisions.md). Persyaratan form izin dan format kode booking resmi yang spesifik per tujuan harus diverifikasi untuk tujuan terkait sebelum production; Core tidak meng-hardcode kode SIMAKSI per gunung/tujuan.

Secrets, provider onboarding, network/proxy, storage/scanner, backup, monitoring, dan go-live procedure dimiliki [Operational Readiness](../operations/OperationalReadiness.md). Urutan pekerjaan, dependency implementasi, status, blocker, dan bukti aktual hanya dicatat pada [Progress Implementasi](../implementation/ImplementationProgress.md).

## 14. Acceptance ownership

Test ID, positive/negative scenario, concurrency checks, security acceptance, dan release gate dimiliki [Testing Strategy](../testing/TestingStrategy.md). Status hasil eksekusi, exact SHA, environment, dan tanggal verifikasi dicatat pada [Progress Implementasi](../implementation/ImplementationProgress.md).

## 15. Dokumen terkait

- [Desain SG-001 V1](./BookingRuntime.md)
- [Kontrak Restricted Evidence dan Unggahan Checkout](../security/SecurityRules.md)
- [Kontrak API Booking dan Payment](../api/BookingPaymentAPI.md)
- [Matriks Otorisasi Backend](../security/AccessControl.md)
- [Kontrak Integrasi Modul Backend](../architecture/ModuleContracts.md)
- [Spesifikasi Pengujian Backend](../testing/TestingStrategy.md)
- [Register Keputusan Klien](../business/BusinessDecisions.md)
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](../testing/TestingStrategy.md)
