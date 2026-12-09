# Spesifikasi Implementasi Runtime SG-001 V1

> Status: **baseline dokumentasi — runtime belum diimplementasikan.** Dokumen ini merupakan spesifikasi implementasi yang dapat diperbarui. Isinya mengoperasionalkan, tetapi tidak menggantikan atau mengubah, desain SG-001 yang telah ditetapkan, kontrak Restricted Evidence, kontrak API, schema database, matriks otorisasi, dan spesifikasi pengujian.

## 1. Tujuan dan otoritas

Dokumen ini menjabarkan rencana backend SG-001 untuk checkout publik anonim, pengisian data peserta, penanganan bukti KTP, pembuatan Booking, inisialisasi tahap pembayaran, dan konfirmasi Booking.

Urutan otoritas:
1. [Desain Booking dan Checkout Publik SG-001](./sg-001-booking-public-checkout-design.md) yang telah ditetapkan.
2. [Kontrak Restricted Evidence dan Unggahan Checkout](./restricted-evidence-and-checkout-upload-contract.md).
3. [Kontrak API Booking dan Payment](../api/api-contracts-booking-payment-v1.md).
4. Prisma schema dan migration yang sudah ada pada `main`.
5. [Matriks Otorisasi Backend](./backend-authorization-matrix.md), [Kontrak Integrasi Modul Backend](./backend-module-integration-contracts.md), dan [Spesifikasi Pengujian Backend](./backend-testing-specification.md).
6. Dokumen ini hanya mengatur urutan implementasi, batas komponen logis, perilaku operasional, dan traceability.

Jika dokumen ini tampak bertentangan dengan sumber yang lebih tinggi, hentikan pekerjaan yang terdampak dan catat discrepancy. Jangan mengubah spesifikasi yang telah ditetapkan secara diam-diam.

## 2. Cakupan dan hal yang tidak dikerjakan

### Termasuk
- Lifecycle anonymous checkout context untuk Open Trip dan penerimaan Private Trip Offer.
- Pengumpulan data Booker dan peserta dalam satu sesi checkout website NUN.
- Unggahan KTP_FRONT yang terikat participant slot dan claim Restricted Evidence.
- Validasi server, kelayakan usia, enkripsi, masking, audit, idempotency, dan kontrol penyalahgunaan.
- Pembuatan Booking awal, PaymentObligation, dan `PublicBookingAccessGrant` secara atomik.
- Batas instruksi/submission pembayaran dan konfirmasi setelah pembayaran terverifikasi.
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
| RestrictedEvidence | Temporary upload intent, verifikasi objek tepat, status scan, claim evidence, pembacaan terbatas | CMS MediaAsset |
| Payment | Obligation, instruksi, submission, verifikasi, transaksi yang diakui | Mutasi langsung status Booking melalui API publik |
| Operations manifest read | Pembacaan manifest dari Booking dan CapacityAllocation | Penulisan attendance atau registrasi peserta saat konfirmasi |
| Audit/Outbox | Fakta audit append-only dan pekerjaan asinkron durable | Keputusan otorisasi bisnis |

Controller tetap tipis: membaca DTO, menjalankan guard tingkat request, memanggil application use case, dan memetakan domain error ke API error yang stabil. Domain/application service memiliki invariant dan transaksi. Repository memiliki query persistence. Provider adapter mengimplementasikan port yang eksplisit.

## 3.1 Akses Booker setelah checkout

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
- Context ID dan slot ID adalah identifier, bukan credential. Mutasi tetap memerlukan cookie binding dan pemeriksaan Origin/CSRF yang tepat.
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
- Satu unggahan evidence KTP_FRONT.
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

## 6. Alur unggahan KTP Restricted Evidence

Evidence KTP merupakan subsystem Restricted Evidence yang terpisah. Evidence ini tidak boleh disimpan, didaftarkan, di-attach, atau di-deliver melalui MediaAsset SG-008.

### 6.1 Pembuatan intent

Endpoint kanonis: `POST /public/checkout/contexts/{contextId}/participants/{slotId}/ktp-upload-intents`.

- Wajibkan cookie context aktif yang cocok, Origin/CSRF tepat, rate limit, dan kepemilikan slot.
- V1 hanya menerima `KTP_FRONT`.
- Tegakkan allowlist JPEG/PNG dan batas engineering tunggal 10 MiB. HEIC dinonaktifkan pada V1 dan harus ditolak.
- Server membuat object key dan intent opaque; client tidak memilih bucket, key, visibility, evidence owner, atau scan status.
- Kembalikan hanya intent ID, target upload write-only berumur pendek, expiry, dan header transport wajib.
- Capability unggahan hanya untuk satu objek, write-only, tanpa list/read/overwrite, dan berumur pendek. TTL tepat mengikuti konfigurasi bersama pada kontrak Restricted Evidence yang telah ditetapkan.

### 6.2 Penyelesaian dan pemindaian

Endpoint kanonis:
- `POST /public/checkout/contexts/{contextId}/uploads/{uploadIntentId}/complete`
- `GET /public/checkout/contexts/{contextId}/uploads/{uploadIntentId}`

Completion merupakan permintaan verifikasi server, bukan bukti bahwa upload sudah valid. Backend memverifikasi versi objek immutable yang tepat, byte aktual, ukuran, MIME, checksum, dan binding objek di luar transaksi database. Setelah itu backend mencatat UPLOADED dan memasukkan pekerjaan scan ke antrean. Hanya identitas scanner tepercaya yang boleh mencatat hasil scan final beserta provenance. Input browser tidak dapat menetapkan CLEAN.

Scanner timeout, provider tidak tersedia, file rusak, MIME mismatch, checksum mismatch, atau scanner error tetap memblokir checkout; gunakan fail closed. Checkout hanya dapat dilanjutkan jika intent KTP_FRONT setiap peserta berstatus CLEAN, belum expired, belum di-claim, dan terikat pada participant slot peserta tersebut.

### 6.3 Claim

Saat pembuatan Booking, setiap temporary upload CLEAN di-claim tepat satu kali menjadi RestrictedEvidenceRecord yang sesuai dalam transaksi yang sama dengan pembuatan peserta dan Booking. Verifikasi context, slot, evidence type, object version, checksum, expiry, scan provenance, dan state belum di-claim mengikuti urutan lock pada desain yang telah ditetapkan.

Jika transaksi Booking rollback, tidak boleh ada asosiasi evidence permanen yang tertinggal. Objek sementara yang sudah diverifikasi tetap dapat dicoba ulang selama context/intent masih valid. Cleanup harus memakai protokol reservasi DELETING dan versi objek yang tepat; proses ini tidak boleh berlomba dengan claim sukses atau melewati Legal Hold.

## 7. Use case pembuatan Booking

### 7.1 Open Trip

Endpoint kanonis: `POST /public/bookings`.

Sebelum transaksi:
1. Validasi idempotency key dan bentuk request.
2. Ambil context aktif dari cookie terlindungi; verifikasi target Departure dan jumlah peserta secara tepat.
3. Validasi product/Departure/package/Meeting Point/add-on yang masih dapat dipesan secara publik serta seluruh input harga immutable.
4. Validasi Booker dan seluruh field peserta; hitung usia di server.
5. Verifikasi unggahan KTP seluruh peserta berstatus CLEAN, terikat dengan benar, dan dapat di-claim.
6. Validasi payment plan terpilih dan hitung nilai uang dengan aturan decimal/minor-unit yang aman terhadap mata uang.
7. Pastikan refund policy yang resmi, berlaku, dan telah dipublikasikan tersedia sebelum checkout berbayar production diaktifkan. Jika tidak tersedia, blokir checkout berbayar production; jangan mengarang policy.

Dalam transaksi:
- Kunci resource mengikuti urutan lock kanonis pada desain SG-001.
- Validasi ulang kapasitas, state Departure/product, input snapshot harga, state context, idempotency, dan claimability evidence setelah lock diperoleh.
- Buat Booking berstatus `PENDING_PAYMENT`, snapshot/attestation Booker, tepat satu BookingParticipant per peserta yang dikirim, claim Restricted Evidence, snapshot immutable product/package/Meeting Point/itinerary/price/terms/refund policy, add-on, CapacityAllocation/counter, satu PaymentObligation, BookingStatusHistory, AuditEvent, OutboxMessage, IdempotencyRecord, dan penyelesaian context satu kali.
- Jangan membuat record attendance saat checkout atau konfirmasi Booking.
- Commit seluruh fakta database secara atomik.

### 7.2 Penerimaan Private Trip Offer

Endpoint kanonis: `POST /public/private-trip-offers/{offerCode}/accept`.

- Wajibkan akses penerima Offer terverifikasi dan checkout context yang terikat pada Offer tersebut.
- Jumlah peserta wajib sama dengan jumlah immutable pada Offer.
- Gunakan validasi peserta, claim KTP CLEAN, attestation, pricing/payment-plan, dan jaminan idempotency yang sama seperti Open Trip.
- Validasi Offer/Request/recipient/expiry, buat atau tetapkan Departure, buat Booking/peserta/snapshot/alokasi kapasitas GROUP/PaymentObligation, claim evidence, dan transisikan Offer/Request secara atomik.
- Satu Request hanya boleh memiliki satu Offer yang diterima dan satu Offer hanya menghasilkan satu Booking. Transaksi gagal tidak boleh meninggalkan konversi parsial.

### 7.3 Payment plan

- `FULL`: satu pembayaran 100%.
- `DEPOSIT_AND_BALANCE`: satu pembayaran DP pada pilihan 50%, 60%, atau 70%, lalu satu pembayaran akhir seluruh sisa kewajiban.
- Open Trip dan Private Trip mendukung kedua pilihan.
- Tidak ada cicilan tahap ketiga.
- Backend menghitung ulang dan memvalidasi semua nominal; jangan mempercayai total dari client.
- Sisa DP jatuh tempo H-3 sesuai baseline bisnis saat ini. Instruksi pembayaran awal `FULL`/`DEPOSIT` berlaku 15 menit sejak instruksi berhasil diterbitkan setelah Booking commit untuk checkout Open Trip dan Private Trip publik; Booking yang tidak dibayar tepat waktu menjadi EXPIRED dan kapasitas yang ditahan dilepas. Dana terlambat/ambigu tidak pernah mengaktifkan ulang Booking otomatis; dana masuk rekonsiliasi.

### 7.4 Expiry instruksi pembayaran dan rekonsiliasi pembayaran terlambat

- Mulai tenggat 15 menit hanya setelah transaksi Booking commit dan sistem berhasil menerbitkan instruksi/referensi pembayaran. Server adalah otoritas; hitung mundur browser hanya untuk tampilan.
- Terapkan perilaku yang sama untuk Open Trip publik dan penerimaan Private Trip Offer publik, tanpa membedakan format perjalanan.
- Simpan tenggat instruksi awal `FULL`/`DEPOSIT` pada field `PaymentInstruction.valid_until` yang sudah ada dan tampilkan sebagai `validUntil` dari server pada response API payment-instructions. Catat instruksi hanya setelah penerbitan berhasil dan hitung `valid_until` dari waktu penerbitan server; penggantian instruksi/pemilihan metode pembayaran tidak boleh mengatur ulang tenggat checkout awal.
- Aturan 15 menit tidak berlaku untuk instruksi `BALANCE` berikutnya yang dibuat untuk sisa H-3. Masa berlaku terpisahnya tidak boleh disimpulkan dari aturan checkout awal.
- Saat expiry, dengan urutan lock transaksi kanonis, ubah Booking `PENDING_PAYMENT` → `EXPIRED`, CapacityAllocation aktif `ACTIVE` → `RELEASED`, dan PaymentInstruction awal aktif `ACTIVE` → `REVOKED`; status PaymentObligation tetap diturunkan dari transaksi yang diakui. Ini adalah state schema yang sudah ada; jangan menambahkan status PaymentInstruction `EXPIRED` yang tidak didukung. Simpan transisi/outbox secara atomik dan buat retry/callback race idempoten.
- Callback yang diterima setelah tenggat tidak otomatis berarti pembayaran terlambat: bandingkan timestamp transaksi provider yang terautentikasi dengan `valid_until` tersimpan. Pembayaran yang terbukti berhasil sebelum tenggat tidak diklasifikasikan terlambat hanya karena webhook tertunda; pembayaran tersebut masuk rekonsiliasi terhadap state Booking/kapasitas saat ini. Jika expiry sudah melepas kapasitas, hanya keputusan pemulihan Admin yang diaudit dapat dilanjutkan setelah pemeriksaan kapasitas; jangan mengambil kapasitas kembali secara otomatis. Pembayaran yang benar-benar terlambat atau ambigu juga masuk rekonsiliasi Admin yang diaudit. `transferredAt` dari pelanggan dan jam browser bukan bukti provider yang otoritatif.
- Admin memeriksa referensi transaksi, nominal/mata uang terverifikasi, timestamp provider, expiry Booking, dan kapasitas saat ini. Penerimaan manual memerlukan operasi pemulihan eksplisit yang diaudit; selain itu ikuti prosedur refund yang berlaku. Jangan menjual melebihi kapasitas atau mengambil kapasitas secara otomatis.
- Jika didukung, atur expiry pada sisi provider ke tenggat awal 15 menit yang sama. Jika provider tidak dapat mematuhinya, expiry backend tetap menjadi otoritas dan dana setelah tenggat mengikuti rekonsiliasi. Jangan mengatur ulang tenggat ketika instruksi dicoba ulang/diterbitkan kembali.
- Saat expiry, pembacaan payment-instructions mengembalikan `bookingStatus=EXPIRED` tanpa instruksi aktif; frontend mengikuti state tersebut dan tidak membuat status expiry lokal.

## 8. Batas konfirmasi pembayaran dan Booking

- Pengiriman bukti pembayaran bukan transaksi yang diakui dan tidak mengonfirmasi Booking.
- Hanya verifikasi yang diterima dan fakta pembayaran yang diakui yang dapat memanggil use case konfirmasi Booking.
- Pembayaran DP agregat tingkat Booking yang terverifikasi pada pilihan 50%, 60%, atau 70% dari total Booking, atau pembayaran FULL 100% yang terverifikasi, memicu konfirmasi sesuai kontrak yang telah ditetapkan. Sistem tidak mengalokasikan nominal/status pembayaran kepada peserta individual.
- Use case konfirmasi Booking memperbarui Booking dan fakta pembayaran dalam transaksi PostgreSQL yang sama. Use case ini tidak memanggil Operations attendance port.
- Peserta pada Booking terkonfirmasi menjadi eligible untuk manifest Departure. Tidak ada attendance row dan Booking tidak menulis tabel Operations.
- Jika persistence Booking/pembayaran gagal, transaksi konfirmasi harus rollback. Tidak ada registrasi attendance Operations terpisah dalam transaksi ini.
- Verifikasi/konfirmasi duplikat bersifat idempoten. Submission terlambat, duplikat, kurang bayar, lebih bayar, atau tahap yang salah mengikuti jalur exception terdokumentasi dan tidak boleh diam-diam mengonfirmasi Booking.

## 9. Perlindungan data, otorisasi, dan audit

- Enkripsi NIK, alamat KTP, dan catatan kesehatan/alergi pada application layer sebelum persistence. Gunakan desain managed key/envelope encryption dengan key identifier berversi; provider KMS/HSM dan custody kunci merupakan keputusan infrastruktur, bukan asumsi dokumen ini.
- Dekripsi hanya boleh dilakukan dalam use case terautentikasi dengan scope sempit. Jangan mengembalikan ciphertext, key identifier, atau nilai identitas lengkap melalui DTO biasa.
- Masking nilai sensitif secara default. Akses penuh terhadap identitas/evidence memerlukan permission terpisah, resource scope, reason, step-up sesuai ketentuan, dan audit immutable.
- Jangan menaruh NIK, byte foto KTP, alamat, catatan kesehatan, raw upload URL, cookie, atau secret pada log, analytics, pesan error, atau metadata AuditEvent biasa.
- Pisahkan permission pencarian Restricted Evidence, pembacaan metadata, dan pembacaan binary.
- Terapkan Origin/CSRF, kebijakan cookie Secure/HttpOnly/SameSite sesuai kontrak keamanan API, rate limit, batas ukuran request, dan public error generik yang tidak membocorkan keberadaan peserta/identitas.
- Tetapkan prosedur operasional retensi, penghapusan, legal hold, enkripsi backup, dan rotasi kunci sebelum penggunaan production.

## 10. Kegagalan, retry, dan rekonsiliasi

| Kegagalan | Hasil yang diwajibkan |
|---|---|
| Peserta atau usia tidak valid | Tolak sebelum transaksi Booking; tidak ada record parsial |
| Context/slot/upload binding salah | Tolak; tidak ada evidence claim |
| Upload pending/rejected/error/expired | Blokir checkout; izinkan retry/intent baru sesuai kontrak |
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

Proses terjadwal/rekonsiliasi wajib: expire context yang ditinggalkan, revoke upload capability yang tidak digunakan, membersihkan versi objek tepat yang expired dan belum di-claim, retry penghapusan gagal, mendeteksi objek/row yatim, rekonsiliasi scanner job, dan rekonsiliasi delivery Outbox. Setiap worker harus idempoten, dapat diamati, memiliki batas retry, dan dapat diaudit.

## 11. Observability dan runbook operasional

Catat correlation ID, referensi context/Booking, transisi state aman, jumlah retry, dan kode error provider-neutral. Jangan mencatat PII peserta atau identifier evidence mentah pada telemetry umum.

Runbook harus mencakup: scanner outage, storage outage, upload macet, penyalahgunaan context, kunci enkripsi tidak tersedia/rotasi, penghapusan evidence gagal, Outbox backlog, konflik kapasitas, retry verifikasi pembayaran, serta kegagalan query/read manifest dan rollback transaksi Booking/Payment. Threshold alert dan kepemilikan on-call harus ditetapkan sebelum production.

## 12. Urutan implementasi dan Kriteria Kesiapan

Urutan berikut hanya boleh dimulai setelah audit Docs-First seluruh modul dan spesifikasi lintas modul ditutup serta implementasi runtime mendapat otorisasi.

1. Tutup keputusan bisnis/operasional NUN yang tercatat pada §13.
2. Verifikasi kontrak schema/API/permission yang telah ditetapkan terhadap `main`; jangan mengubahnya secara diam-diam.
3. Provisioning dan verifikasi enkripsi/key management, private Restricted Evidence storage, scanner, dan kemampuan deletion.
4. Implementasikan context dan participant-intake application service.
5. Implementasikan adapter/worker Restricted Evidence serta lifecycle claim/cleanup.
6. Implementasikan transaksi checkout Open Trip.
7. Implementasikan penerimaan Private Trip Offer dengan invariant yang sama.
8. Implementasikan submission/verifikasi pembayaran dan read model manifest Booking terkonfirmasi.
9. Implementasikan observability, worker rekonsiliasi, dan runbook operasional.
10. Selesaikan unit test, PostgreSQL, adapter, API, security, concurrency, browser, dan E2E sebelum aktivasi.

PR runtime baru Siap jika merujuk route/DTO API, urutan transaksi/lock, permission ID, schema constraint, error code, perilaku audit/outbox, pengujian, dan rollback yang diimplementasikannya secara tepat.

## 13. Gerbang NUN / pemilik produk — jangan diasumsikan

| Gerbang | Status dokumentasi saat ini | Penutupan yang diperlukan |
|---|---|---|
| Policy WNI-only | NUN V1 hanya menerima WNI; schema Core tetap nationality-neutral dan tidak boleh menyimpulkan kewarganegaraan dari NIK/KTP | Terapkan policy instalasi; pemeriksaan manual tambahan, bila ada, merupakan prosedur operasional sebelum go-live |
| Publikasi refund policy | Kebijakan pembatalan/refund peserta masih terbuka; hasil pembatalan oleh NUN sudah ditetapkan | NUN menyediakan policy pelanggan yang disetujui dan versinya sebelum checkout berbayar production |
| Booking/payment expiry dan pembayaran terlambat | Expiry instruksi 15 menit dan rekonsiliasi tanpa reaktivasi otomatis sudah dikonfirmasi; perlakuan peserta yang tidak memberi kabar pada H-3 masih asumsi sementara | Implementasikan deadline server, pelepasan kapasitas, rekonsiliasi timestamp provider; kebijakan akhir H-3 tetap kewenangan NUN |
| Pelunasan DP H-3 | H-3 telah dikonfirmasi. Asumsi sementara: tidak lunas + tidak ada kabar = no-show/tidak refund; konsekuensi untuk peserta yang masih dapat dihubungi menunggu NUN | Jadikan policy dapat dikonfigurasi; jangan hard-code konsekuensi bagi peserta yang masih dapat dihubungi sebelum persetujuan NUN |
| Pemetaan SIMAKSI tujuan | Kosakata kode gender telah ditetapkan | Periksa persyaratan form izin spesifik tujuan dan format kode booking yang benar-benar diwajibkan |
| Retensi data sensitif | Kontrol teknis sudah ditentukan; jadwal retensi bisnis/hukum belum difinalkan | NUN menetapkan durasi retensi, pemicu penghapusan, dan pemilik Legal Hold yang menjadi tanggung jawabnya |
| Dukungan pelanggan setelah checkout | API memerlukan verified access context; mekanisme pemulihan akses harus mengikuti kontrak API dan tidak menambah OTP atau participant intake link | Kanal dukungan pelanggan mengikuti kontak resmi dan prosedur operasional NUN; bukan alasan menambah akun/OTP |

Gerbang tersebut tidak memberi izin untuk mengarang field schema baru atau membuka kembali keputusan yang sudah CLOSED. Catat penutupan pada register keputusan aktif melalui perubahan terpisah yang disetujui.

## 14. Bukti penerimaan wajib sebelum rilis

- Validasi jumlah peserta dan field wajib secara tepat, termasuk batas usia dan pelestarian angka nol NIK di depan.
- Timestamp/versi Booker attestation dari server dan penolakan manipulasi.
- Pengujian cookie context, Origin/CSRF, rate limit, expiry, slot binding, dan kasus negatif lintas context.
- Claim evidence objek tepat yang hanya menerima CLEAN, provenance scanner, verifikasi MIME/checksum/ukuran, dan aturan KTP_FRONT saja.
- Bukti enkripsi/dekripsi, masking, pemisahan permission, reason/step-up, redaksi audit, rotasi dan pemulihan kunci.
- Pengujian PostgreSQL untuk rollback transaksi, race kapasitas, idempotency, request duplikat, race claim/cleanup evidence, dan urutan lock.
- Pengujian end-to-end penerimaan Open Trip dan Private Trip Offer.
- Pengujian batas tahap/nominal pembayaran, verifikasi, submission duplikat/terlambat, serta rollback atomik konfirmasi Booking/pembayaran.
- Latihan Outbox/worker retry, rekonsiliasi, retensi/Legal Hold, dan runbook operasional.
- Tidak ada klaim kesiapan production sampai bukti provider aktual, database target, keamanan, dan operasi tersedia.

## 15. Dokumen terkait

- [Desain SG-001 V1](./sg-001-booking-public-checkout-design.md)
- [Kontrak Restricted Evidence dan Unggahan Checkout](./restricted-evidence-and-checkout-upload-contract.md)
- [Kontrak API Booking dan Payment](../api/api-contracts-booking-payment-v1.md)
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md)
- [Kontrak Integrasi Modul Backend](./backend-module-integration-contracts.md)
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md)
- [Register Keputusan Klien](../business/client-decisions-and-open-items.md)
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](./sg-001-sg-008-documentation-and-test-traceability.md)
