# SG-001 / SG-008 — Spesifikasi Integrasi Frontend V1

> Status: **baseline dokumentasi; aplikasi frontend belum tersedia pada baseline repository ini.** Dokumen ini merupakan kontrak integrasi untuk website publik dan Admin NUN di masa depan. Dokumen menetapkan perilaku pengguna dan interaksi API yang diwajibkan; dokumen ini bukan bukti bahwa frontend sudah diimplementasikan.
>
> ZiroCraft bertanggung jawab merancang UI/UX. Referensi visual dan pengalaman pengguna menggunakan TigaDewa Adventure sebagai acuan; NUN tidak diminta merancang sitemap, struktur halaman, atau sistem visual. Konten bisnis seperti profil, foto, paket, itinerary, dan galeri dikelola NUN melalui CMS.

## 1. Otoritas dan cakupan

Dokumen ini tunduk pada:
- [Desain SG-001 V1](./sg-001-booking-public-checkout-design.md)
- [Kontrak Restricted Evidence dan Unggahan Checkout](./restricted-evidence-and-checkout-upload-contract.md)
- [Desain SG-008 V1](./sg-008-cms-media-purpose-isolation-design.md)
- [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md)
- [Kontrak API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md)
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md)

Kontrak API menjadi sumber kebenaran untuk route, DTO, permission, dan error code. UI tidak boleh mengarang endpoint atau aturan bisnis sisi client yang bertentangan dengan kontrak tersebut.

## 2. Prinsip frontend bersama

- Branding website publik NUN dan perjalanan pelanggan tetap first-party. Jangan mengarahkan pelanggan ke payment link terpisah atau participant intake link.
- Perlakukan response server sebagai sumber kebenaran untuk harga, kapasitas, kelayakan, status unggahan, status pembayaran, status publikasi, dan permission.
- Jangan menyimpan PII peserta, NIK, file identitas, catatan kesehatan, signed upload target, credential context, atau signed read URL pada localStorage, sessionStorage, analytics, browser log, maupun payload pelaporan error.
- Simpan credential anonymous checkout context dan cookie `PublicBookingAccessGrant` hanya pada cookie Secure/HttpOnly yang diterbitkan server. JavaScript tidak boleh membaca atau menyalin credential tersebut.
- Semua request mutasi mengikuti kebijakan Origin/CSRF dan credentials yang diwajibkan. Origin frontend dan API harus dikonfigurasi secara konsisten.
- Jangan mengirim purpose, visibility, owner, scan status, object key, storage provider, atau scanner result sebagai input client yang dianggap otoritatif.
- Pertahankan ID slot/resource stabil dari server ketika kartu atau baris diurutkan ulang.
- Gunakan label aksesibel, navigasi keyboard, pengelolaan fokus, error validasi yang diumumkan, dukungan reduced-motion, serta state loading/disabled yang jelas.
- Jangan menampilkan keberhasilan sebelum server mengonfirmasikannya. Scan unggahan yang masih pending, verifikasi pembayaran yang masih pending, dan konfirmasi Booking merupakan state yang berbeda.

## 3. Perjalanan checkout publik SG-001

### 3.1 Masuk dan membuat checkout context

1. Pelanggan memilih Departure Open Trip yang memenuhi syarat atau masuk ke perjalanan penerimaan Private Trip Offer yang valid.
2. Website menampilkan jumlah peserta otoritatif dan rincian checkout yang diwajibkan.
3. Frontend memanggil `POST /public/checkout/contexts` dengan tepat satu typed target dan jumlah peserta.
4. Server menetapkan cookie checkout context yang dilindungi dan mengembalikan identifier context/slot yang opaque.
5. Frontend menyimpan ID slot hanya pada state checkout dalam memori dan menghubungkan setiap kartu formulir ke slot tersebut. Pengurutan ulang kartu tidak boleh mengubah binding.
6. Jika target atau jumlah peserta berubah, buang context lama melalui lifecycle yang didokumentasikan dan buat context baru. Jangan mengubah target/jumlah context lama hanya di sisi client.

### 3.1.1 Akses Booking setelah checkout

- Setelah `POST /public/bookings` atau penerimaan Private Trip Offer berhasil, server menerbitkan cookie `PublicBookingAccessGrant` melalui `Set-Cookie`. Browser mengirim cookie otomatis pada request dengan credentials yang diizinkan.
- Cookie bersifat host-only, Secure, HttpOnly, SameSite=Lax, dan dibatasi path untuk satu Booking. JavaScript tidak membaca, menyimpan, menyalin, atau mengirim nilai cookie secara manual.
- `bookingReference` hanya locator; frontend tidak boleh menganggap reference sebagai credential.
- Halaman ringkasan Booking, instruksi pembayaran, upload bukti, dan submission pembayaran hanya dapat diakses dengan cookie grant yang valid. Jangan menampilkan PII lengkap peserta kepada Booker.
- Jika response checkout hilang, frontend boleh mengulang request dengan Idempotency-Key dan payload yang sama selama checkout context cookie masih valid; backend dapat menerbitkan ulang cookie tanpa membuat Booking kedua.
- Jika cookie hilang/kedaluwarsa, tampilkan instruksi untuk menghubungi kanal resmi NUN. Jangan membuat OTP, magic link, password, atau public recovery flow.
### 3.2 Form Booker

Kumpulkan nama lengkap sesuai KTP, nomor WhatsApp, dan email. Tampilkan panduan format serta validasi langsung, tetapi kirim nilai kanonis sesuai kontrak API. Booker adalah orang yang melakukan pemesanan; jangan menggabungkan field Booker ke record peserta.

### 3.3 Form peserta

Tampilkan satu bagian formulir terpisah untuk setiap participant slot. Kumpulkan seluruh field wajib sebelum pengiriman:

- Nama lengkap sesuai KTP.
- Tanggal lahir (format tampilan Indonesia DD/MM/YYYY; format tanggal API mengikuti kontrak).
- NIK sebagai input teks, bukan input angka; pertahankan angka nol di depan dan cegah notasi ilmiah.
- Pilihan gender ditampilkan sebagai `Laki-laki` dan `Perempuan`, lalu dikirim sebagai `MALE` dan `FEMALE`.
- Nomor WhatsApp peserta, alamat sesuai KTP, dan kode booking pendakian/SIMAKSI resmi. WhatsApp/email Booker dikumpulkan secara terpisah.
- Nama, hubungan, dan nomor telepon kontak darurat.
- Catatan kesehatan/alergi opsional sesuai kontrak kanonis.

Tampilkan kebijakan WNI-only dan batas usia minimal 17 tahun sebelum pengiriman akhir. Jangan menambahkan pemilih kewarganegaraan, field paspor, alur wali/minor, atau konfirmasi mandiri peserta. Jangan menyebut NIK/KTP sebagai verifikasi kewarganegaraan otomatis.

### 3.4 Input NIK tanpa unggahan KTP

- Sediakan input NIK sebagai teks untuk setiap peserta; jangan gunakan input numerik yang mengubah angka nol di depan atau notasi ilmiah.
- Validasi format 16 digit di frontend untuk umpan balik awal dan ulangi validasi otoritatif di backend.
- Tidak ada kontrol unggah, preview, upload intent, temporary object, scanner, status CLEAN, atau pemanggilan Restricted Evidence untuk KTP.
- Masking NIK pada tampilan setelah disimpan; jangan menampilkan nilai penuh kecuali melalui alur permission PII yang memang diperlukan.
- Unggahan bukti pembayaran manual menggunakan endpoint Payment dan purpose PAYMENT_PROOF yang ditetapkan server; alur tersebut terpisah dari input NIK. Status scan/payment proof diproses setelah Booking dibuat dan tidak menjadi gerbang upload identitas pada checkout.

### 3.5 Booker attestation dan pemeriksaan akhir

- Tampilkan teks/versi Booker-level attestation kanonis yang disediakan kontrak produk/API.
- Wajibkan tindakan persetujuan eksplisit sebelum pengiriman.
- Jangan meminta setiap peserta melakukan konfirmasi sendiri.
- Tampilkan pemeriksaan akhir jumlah peserta, ringkasan non-sensitif, trip/package/add-on yang dipilih, dan harga dari server. Hindari menampilkan NIK lengkap, alamat lengkap, atau catatan kesehatan pada layar pemeriksaan.
- Frontend tidak membuat timestamp atau nilai versi attestation.

### 3.6 Pengiriman Open Trip

- Kirim satu `POST /public/bookings` dengan Idempotency-Key yang diwajibkan, jumlah peserta tepat, `checkoutParticipantSlotId` untuk setiap peserta, data Booker, data peserta, boolean attestation, dan payment plan sesuai kontrak API. Tidak ada upload intent atau file KTP dalam payload checkout.
- Cegah pengiriman ganda yang tidak disengaja saat request berjalan, tetapi tetap andalkan idempotency server untuk retry/reload.
- Jika response hilang, ulangi dengan idempotency key dan payload logis yang sama; jangan membuat key baru untuk pengiriman yang hasilnya belum diketahui.
- Jika berhasil, arahkan ke halaman Booking/pembayaran first-party menggunakan route/reference aman dari response dan verified access context yang ditetapkan backend.
- Tampilkan Booking sebagai PENDING_PAYMENT sampai server menyatakan status lain. Checkout berhasil tidak berarti Booking otomatis CONFIRMED.

### 3.7 Penerimaan Private Trip Offer

- Pertahankan konteks penerima Offer yang telah diverifikasi dan ikat checkout context pada Offer yang tepat.
- Tampilkan terms, jadwal, harga, jumlah peserta, dan expiry Offer yang immutable dari server.
- Kumpulkan data Booker, satu formulir setiap peserta termasuk NIK, dan satu Booker-level attestation.
- Kirim melalui endpoint penerimaan Offer kanonis dengan perilaku idempotency yang sama.
- Jangan membuat Request atau Booking publik terpisah sebelum penerimaan berhasil. Tampilkan hasil konversi hanya setelah server mengonfirmasi keberhasilan.

## 4. Perjalanan pembayaran SG-001

- Pembayaran tetap berlangsung dalam pengalaman Booking pada website NUN.
- Tampilkan instruksi pembayaran hanya berdasarkan verified Booking access context dan response server; jangan membuka konfigurasi rekening kepada pemanggil yang belum terverifikasi.
- Dukung kosakata payment plan V1: FULL 100%, atau satu pembayaran DP agregat tingkat Booking tepat 50%, lalu satu kali pelunasan seluruh sisa kewajiban. Tidak ada cicilan ketiga. Tampilan pelanggan hanya menyajikan status dan nominal agregat Booking; ledger alokasi internal per peserta tetap digunakan backend untuk paid-share, saldo, refund, dan forfeiture, tetapi tidak diekspos sebagai status pembayaran individual kepada pelanggan.
- Tampilkan nominal tahap yang diharapkan, jumlah agregat yang diterima/terverifikasi, saldo Booking, dan tanggal jatuh tempo hanya jika dikembalikan server. Jangan menampilkan atau menyimpulkan status pembayaran per peserta.
- Tampilkan lifecycle Booking dan status PaymentObligation secara terpisah. Booking dapat berstatus `CONFIRMED` sementara PaymentObligation `PARTIALLY_PAID` sampai sisa saldo dilunasi maksimal H-3. `UNPAID`, `PARTIALLY_PAID`, dan `PAID` menjelaskan kewajiban agregat Booking, bukan peserta individual.
- Tampilkan hanya dua pilihan: FULL 100% atau DP 50%. Tidak ada pemilih persentase DP. Kirim `paymentPlan` saja; jangan mengirim `depositPercentage` atau `depositAmount`. Tampilkan nominal DP dan sisa saldo hasil kalkulasi backend.
- Untuk instruksi pembayaran awal `FULL`/`DEPOSIT`, tampilkan timestamp `validUntil` dari server dan hitung mundur 15 menit darinya. `validUntil` adalah nilai ISO 8601 UTC dari server; hitung mundur hanya untuk tampilan dan tidak dapat memperpanjang atau menentukan tenggat. Penerbitan ulang instruksi/pemilihan metode pembayaran tidak boleh mengatur ulang tenggat. Aturan 15 menit tidak berlaku untuk instruksi `BALANCE` berikutnya.
- Jika tenggat tercapai tanpa pembayaran tepat waktu yang terverifikasi, hentikan tampilan instruksi sebagai instruksi yang masih dapat dibayar, muat ulang status Booking/pembayaran dari API, dan tampilkan state kedaluwarsa dengan arahan mulai ulang/menghubungi dukungan. Jangan membuat instruksi baru, mengambil kapasitas kembali, atau mengaktifkan ulang Booking kedaluwarsa dari browser.
- Saat tenggat lewat, muat ulang state instruksi pembayaran/Booking. Tampilkan `bookingStatus=EXPIRED` tanpa instruksi aktif hanya jika server mengembalikannya; jangan menyimpulkan expiry secara lokal. Callback provider dapat diterima setelah tenggat yang terlihat di layar: tampilkan state rekonsiliasi/konfirmasi otoritatif dari backend dan jangan menyimpulkan keterlambatan hanya dari waktu webhook diterima. Timestamp transfer yang dimasukkan pelanggan bukan bukti otoritatif.
- Unggahan bukti pembayaran menggunakan endpoint domain Payment dan purpose PAYMENT_PROOF yang ditetapkan server. Jangan menggunakan ulang state UI unggahan KTP atau API Restricted Evidence.
- Bedakan state transfer bukti, scan, submission, verifikasi, diterima/ditolak, dan exception.
- Bukti yang dikirim bukan pembayaran yang telah diakui dan tidak mengonfirmasi Booking.
- Tampilkan CONFIRMED hanya setelah backend melaporkan konfirmasi. Jangan menunggu atau membuat asumsi adanya Operations attendance registration; peserta terkonfirmasi menjadi sumber read model manifest melalui Booking dan CapacityAllocation. Tampilkan status Booking dan PaymentObligation sebagai dua nilai terpisah.
- Jangan memperkenalkan hosted checkout redirect, payment link eksternal, atau participant intake link.

## 5. Perilaku error dan pemulihan SG-001

| Hasil API/domain | Perilaku UI |
|---|---|
| Context kedaluwarsa/dicabut | Jelaskan checkout kedaluwarsa; mulai ulang context dan masukkan kembali data wajib secara aman |
| Context/slot tidak cocok | Hentikan pengiriman; jangan memetakan ulang data formulir peserta ke slot lain secara diam-diam |
| Error validasi peserta | Hubungkan error field ke slot yang tepat; pertahankan state formulir non-sensitif di memori |
| Usia tidak memenuhi syarat | Jelaskan aturan usia V1 tanpa membuka detail internal server |
| NIK tidak valid | Tampilkan validasi format 16 digit pada peserta yang tepat; jangan mengirim payload sampai diperbaiki |
| Rate limited | Ikuti Retry-After bila diberikan; hindari retry agresif |
| Kapasitas/harga berubah | Muat ulang ketersediaan/quote otoritatif dan minta pelanggan meninjau perubahan |
| Konflik idempotency | Hentikan retry otomatis; tampilkan error dukungan yang dapat ditindaklanjuti |
| Pembayaran menunggu verifikasi | Tampilkan terkirim/menunggu, bukan lunas |
| Instruksi pembayaran kedaluwarsa | Hentikan CTA pembayaran untuk instruksi itu; muat ulang status otoritatif dan tampilkan arahan kedaluwarsa/mulai ulang tanpa mengaktifkan Booking otomatis |
| Pembayaran provider terlambat/ambigu | Tampilkan state rekonsiliasi/dukungan dari server; jangan menampilkan lunas/confirmed hanya berdasarkan timer client atau klaim transfer |
| Error server umum | Tampilkan correlation reference; jangan mengulang PII atau error provider mentah |

Jangan menyimpan nilai formulir sensitif melewati restart browser. Jika refresh menghilangkan data dalam memori, UI boleh memulai ulang checkout context; UI tidak boleh mengarang recovery token atau menyimpan credential context pada storage yang dapat dibaca JavaScript.

## 6. Integrasi CMS Team & Guide Profile

### 6.1 Website publik

- `/team` memanggil `GET /public/team-members`; filter hanya menampilkan kategori yang tersedia dari hasil published dan pagination mengikuti cursor/metadata server.
- `/team/:slug` memanggil `GET /public/team-members/{slug}` dan hanya merender published snapshot, media delivery reference yang sah, serta `cta` server-computed. Frontend tidak menyusun nomor atau pesan WhatsApp sendiri.
- Jika `cta` null, sembunyikan CTA tanpa fallback ke nomor profil/staf. Jika profil unpublish/archive atau tidak ditemukan, render 404; jangan menampilkan salinan cache lama.
- Setelah publish/unpublish/archive/reorder atau perubahan kontak resmi SiteConfiguration, frontend mengikuti invalidasi/version dari server dan tidak menyimpan response privat/stale lintas sesi.

### 6.2 Admin `/cms/team-members`

- Daftar, create, edit, reorder, publish, unpublish, dan archive memakai endpoint serta permission eksplisit pada kontrak API. Hide/disable action di UI hanya affordance; backend tetap wajib menegakkan authorization.
- Draft disimpan sebagai revision immutable baru dengan `expectedRevisionId`; konflik ditampilkan sebagai concurrency conflict dan tidak boleh overwrite diam-diam.
- Preview memanggil `POST /admin/team-members/{id}/preview` dengan `revisionId`; memerlukan `cms.team_member.preview`, authenticated session, dan tidak membuka preview publik/shareable. Response `no-store`; UI tidak boleh memasukkan preview ke cache query publik. Foto draft hanya dirender melalui authorized Admin media preview reference berumur pendek; jangan menggunakan public delivery URL, storage key, atau URL bucket.
- Media dipilih dari CMS Media Library yang scope-nya `CMS_CONTENT`; hanya asset CLEAN dapat di-attach. Asset PRIVATE dapat tetap pada draft, tetapi publish memerlukan PUBLIC. Tampilkan status dan validasi dari server; jangan menerima storage key/URL dari user.
- `roleLabel`, statistik, credentials, alt text, caption, dan urutan galeri adalah konten editorial yang ditinjau Admin; UI tidak menyatakan credentials terverifikasi oleh platform.

## 7. Integrasi media Admin SG-008

### 7.1 Pustaka media CMS

- UI media CMS hanya memanggil route list/read/upload/complete/attach khusus CMS.
- Server menetapkan `CMS_CONTENT`; UI tidak mengirim purpose atau visibility sebagai field tepercaya.
- Tampilkan hanya asset yang dikembalikan untuk actor CMS sesuai permission dan resource scope.
- Unggah JPEG/PNG sesuai policy dari server. Tampilkan progress, verifikasi, status scan, dan error yang dapat ditindaklanjuti.
- Asset CLEAN masih dapat berstatus PRIVATE atau belum terhubung; CLEAN tidak sama dengan dapat dipublikasikan/diakses publik.
- Preview menggunakan response delivery berotorisasi dan berumur pendek, bukan storage key atau URL bucket permanen.
- Hubungkan media hanya melalui workflow resource/revision CMS. Tampilkan usage role dan status publikasi dari server.

### 7.2 Pustaka media Catalog

- Catalog menggunakan route khusus Catalog dan hanya menerima `CATALOG_CONTENT`.
- Jangan menggunakan ulang endpoint list CMS atau mengizinkan pemilihan lintas domain.
- Hubungkan ke entity/revision Catalog dan usage role yang tepat.
- Ketersediaan publik bergantung pada CLEAN + PUBLIC + revision publikasi aktif dan usage role yang diizinkan.

### 7.3 Lampiran Payment, Refund, dan Finance

- Alur ini merupakan domain terpisah, bukan bagian pustaka media CMS.
- Payment menggunakan PAYMENT_PROOF; Refund menggunakan REFUND_PROOF; Finance menggunakan EXPENSE_ATTACHMENT. Purpose dan visibility RESTRICTED ditetapkan server.
- UI menampilkan metadata aman dan status scan, bukan preview publik atau URL permanen.
- Pembacaan binary memerlukan permission dan resource scope khusus. Hak melihat metadata tidak otomatis memberi hak membaca file.
- Asosiasi sumber belum boleh ditampilkan selesai sampai server mengonfirmasi claim satu kali.
- Restricted Evidence/KTP bukan bagian dari pemilih MediaAsset atau pustaka media mana pun.

## 8. State unggahan dan delivery SG-008

| State | Perilaku UI |
|---|---|
| AUTHORIZED | Target unggah tersedia; tampilkan hitung mundur expiry bila diberikan |
| UPLOADED / PENDING_SCAN | Tampilkan proses; cegah attach/publish/klaim keuangan jika kontrak mensyaratkan CLEAN |
| CLEAN | Tampilkan terverifikasi/bersih; lanjut hanya jika purpose, owner, visibility, dan state resource mengizinkan |
| REJECTED | Blokir penggunaan; jelaskan perbaikan yang aman; jangan sediakan bypass |
| QUARANTINED | Blokir penggunaan dan delivery publik; tampilkan state administratif terbatas |
| EXPIRED / REVOKED | Nonaktifkan target lama; buat intent baru melalui route domain jika masih diizinkan |
| DELETING / DELETED | Perlakukan sebagai tidak tersedia; jangan pulihkan menjadi asset yang dapat di-claim |
| MEDIA_SCAN_PENDING | Retry/poll sesuai arahan server; jangan membuat asosiasi sumber |
| Authorization denied | Jangan mengungkap apakah asset domain lain tersedia |

Halaman publik harus menangani media yang hilang/tidak tersedia secara wajar. Jangan menyimpan asset privat atau superseded pada cache publik client. Saat publish/unpublish atau penggantian media, ikuti perilaku cache invalidation/version dari server.

## 9. Aksesibilitas, privasi, dan keamanan

- Label dan instruksi harus mengidentifikasi setiap participant slot tanpa menampilkan NIK pada DOM ID, analytics, atau telemetry.
- Umumkan state unggahan/pemindaian asinkron kepada screen reader.
- Sediakan pengurutan peserta, penghapusan/koreksi isian, dan pemeriksaan akhir yang dapat digunakan melalui keyboard. Upload bukti pembayaran dan media CMS/Catalog mengikuti kontrol unggah domain masing-masing; checkout tidak mengunggah evidence identitas.
- Jangan menyampaikan status hanya melalui warna.
- Untuk komponen upload bukti pembayaran atau media, hapus object URL sementara dan referensi file ketika komponen dilepas atau file berubah.
- Jangan mengirim nilai peserta, metadata KTP, bukti pembayaran, atau detail asset terbatas ke analytics/session replay.
- Jangan mencatat request body atau melampirkan payload response API mentah pada laporan error client.
- Lindungi tab lama: expiry context server dan idempotency tetap menjadi otoritas.
- Jangan melewati otorisasi API dengan menganggap tombol tersembunyi sudah cukup sebagai kontrol keamanan.
- Ikuti permission dan error dari server; pembatasan UI hanya untuk kemudahan penggunaan.

## 10. Batas komponen dan state frontend

Unit UI logis yang disarankan:
- CheckoutContextController
- BookerForm
- ParticipantSlotList / ParticipantForm
- ParticipantNikField
- BookerAttestation
- CheckoutReview
- PaymentStagePanel / PaymentProofUpload
- CmsMediaLibrary / CmsMediaUploader
- CatalogMediaLibrary / CatalogMediaUploader
- AttachmentPanel khusus domain yang memang memiliki kontrak lampiran privat; tidak ada panel Restricted Evidence pada checkout NUN V1

Simpan state formulir per slot. Pisahkan state formulir sensitif dalam memori dari state navigasi non-sensitif. Checkout peserta tidak memiliki state upload intent atau evidence slot. Upload bukti pembayaran dan media dikunci berdasarkan domain + resource + purpose + asset ID, bukan hanya nama file.

Jangan membuat komponen unggahan universal yang mengizinkan pemanggil memilih string purpose. Widget transfer tingkat rendah bersama boleh menerima domain intent dan policy yang sudah diotorisasi, tetapi domain pemilik harus membuat dan menyelesaikan intent tersebut.

## 11. Kriteria penerimaan frontend

### SG-001
- Jalur Open Trip dan Private Trip menggunakan typed context target yang tepat.
- Jumlah peserta tepat dan binding slot stabil setelah pengurutan ulang.
- Seluruh field wajib serta umpan balik usia/kelayakan benar.
- NIK ditangani sebagai string dan angka nol di depan tetap terjaga.
- Label UI dipetakan ke kode gender kanonis.
- Checkout tidak menyediakan unggahan foto/scan KTP; NIK diketik sebagai string 16 digit.
- Checkout hanya bergantung pada kelengkapan/validitas field peserta dan validasi server; tidak ada evidence identitas atau status scanner sebagai prasyarat checkout.
- Booker attestation merupakan satu pernyataan untuk seluruh rombongan.
- Pengiriman idempoten tidak membuat Booking duplikat saat retry.
- Pembayaran tetap first-party; bukti yang menunggu verifikasi tidak pernah ditampilkan sebagai lunas/confirmed.
- Total dan status kewajiban/pembayaran provider ditampilkan pada tingkat Booking. Ledger alokasi internal per peserta dipakai Admin/Finance untuk menghitung share, refund, dan forfeiture; tidak ada PaymentObligation atau transaksi provider individual per peserta.
- DP tepat 50% yang terverifikasi dapat menghasilkan Booking `CONFIRMED` dengan PaymentObligation `PARTIALLY_PAID`; UI tidak boleh menganggap kombinasi ini inkonsisten.
- Data sensitif tidak muncul pada browser storage, analytics, logs, atau session replay.

### SG-008
- Pustaka media CMS dan Catalog terisolasi.
- Purpose/visibility/scan status tidak pernah dianggap otoritatif dari client.
- State unggahan dan scan dibedakan serta ditampilkan secara akurat.
- Asset yang belum bersih, ditolak, dikarantina, privat, stale, atau salah purpose tidak dapat di-attach/publish/delivery.
- Lampiran keuangan tetap terbatas dan terpisah dari CMS/Catalog.
- Restricted Evidence tidak pernah muncul pada UI MediaAsset.
- Permission metadata dan binary read dibedakan.
- Perilaku expiry, retry, penghapusan, dan cache invalidation mengikuti response server.

## 12. Dokumen terkait

- [Spesifikasi Implementasi Runtime SG-001](./sg-001-runtime-implementation-specification.md)
- [Spesifikasi Implementasi Runtime Media SG-008](./sg-008-media-runtime-implementation-specification.md)
- [Desain SG-001 V1](./sg-001-booking-public-checkout-design.md)
- [Desain SG-008 V1](./sg-008-cms-media-purpose-isolation-design.md)
- [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md)
- [Kontrak API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md)
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md)
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](./sg-001-sg-008-documentation-and-test-traceability.md)
