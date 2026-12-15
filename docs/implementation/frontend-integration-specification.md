# SG-001 / SG-008 — Spesifikasi Integrasi Frontend V1

> Status: **kontrak integrasi frontend; kerangka aplikasi tersedia pada repository terpisah dan workflow CMS/Media/Team Directory di frontend belum diimplementasikan.** Backend CMS Page/Media dan Team Directory runtime berada pada branch PR #137 (belum tersedia pada `main` sebelum merge), sedangkan implementasi UI dan integrasi end-to-end di repository frontend tetap pekerjaan terpisah. Dokumen ini menetapkan perilaku pengguna dan interaksi API yang diwajibkan; keberadaan shell/rute placeholder frontend bukan bukti bahwa fitur tersebut sudah terintegrasi.
>
> ZiroCraft bertanggung jawab merancang UI/UX. Referensi visual dan pengalaman pengguna menggunakan TigaDewa Adventure sebagai acuan; NUN tidak diminta merancang sitemap, struktur halaman, atau sistem visual. Konten bisnis seperti profil, foto, paket, itinerary, dan galeri dikelola NUN melalui CMS.

## 1. Otoritas dan cakupan

Dokumen ini tunduk pada:
- [Desain SG-001 V1](./booking-public-checkout-design.md)
- [Kontrak Input NIK dan Perlindungan Identitas](./restricted-evidence-and-checkout-upload-contract.md)
- [Desain SG-008 V1](./cms-media-purpose-isolation-design.md)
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
- Semua mutasi cookie-capability mengirim `X-CSRF-Token` terikat pada capability utama yang mengotorisasi request, plus credentials dan exact Origin/Referer. Untuk Open Trip, `POST /public/checkout/contexts` tanpa cookie context adalah origin-only bootstrap dan response no-store mengembalikan token terikat pada cookie context; `POST /public/bookings` memakai token tersebut. Untuk Private Trip, `POST /public/private-trip-requests` adalah origin-only bootstrap dan response mengembalikan token terikat pada `PublicPrivateTripRequestAccessGrant`; `GET /public/private-trip-requests/current` mengembalikan token yang sama no-store untuk reload. Checkout-context creation/accept/decline pada Private Trip memakai token Request grant, sementara checkout context tetap wajib sebagai binding Offer. Token disimpan hanya di memory dan tidak boleh berada di URL, persistent storage, analytics, logs, atau error reporting. Token/capability dari resource lain tidak boleh dipakai.
- Jangan mengirim purpose, visibility, owner, scan status, object key, storage provider, atau scanner result sebagai input client yang dianggap otoritatif.
- Pertahankan ID slot/resource stabil dari server ketika kartu atau baris diurutkan ulang.
- Gunakan label aksesibel, navigasi keyboard, pengelolaan fokus, error validasi yang diumumkan, dukungan reduced-motion, serta state loading/disabled yang jelas.
- Jangan menampilkan keberhasilan sebelum server mengonfirmasikannya. Scan unggahan yang masih pending, verifikasi pembayaran yang masih pending, dan konfirmasi Booking merupakan state yang berbeda.

## 3. Perjalanan checkout publik SG-001

### 3.1 Masuk dan membuat checkout context

1. Pelanggan memilih Departure Open Trip yang memenuhi syarat atau masuk ke perjalanan penerimaan Private Trip Offer yang valid.
2. Website menampilkan jumlah peserta otoritatif dan rincian checkout yang diwajibkan.
3. Untuk Open Trip, frontend memanggil `POST /public/checkout/contexts` sebagai origin-only bootstrap (belum ada cookie context) dengan tepat satu typed target dan jumlah peserta. Untuk Private Trip Offer, request harus menyertakan `PublicPrivateTripRequestAccessGrant` dan `X-CSRF-Token` yang diperoleh dari Request.
4. Server menetapkan cookie checkout context yang dilindungi dan mengembalikan identifier context/slot yang opaque; Open Trip response juga mengembalikan `csrfToken` no-store yang terikat pada cookie context. Private Trip tetap memakai token Request grant.
5. Frontend menyimpan ID slot hanya pada state checkout dalam memori dan menghubungkan setiap kartu formulir ke slot tersebut. Pengurutan ulang kartu tidak boleh mengubah binding.
6. Jika target atau jumlah peserta berubah, buang context lama melalui lifecycle yang didokumentasikan dan buat context baru. Jangan mengubah target/jumlah context lama hanya di sisi client.

#### 3.1.1 Akses Booking setelah checkout

- Setelah `POST /public/bookings` atau penerimaan Private Trip Offer berhasil, server menerbitkan cookie `PublicBookingAccessGrant` melalui `Set-Cookie`. Browser mengirim cookie otomatis pada request dengan credentials yang diizinkan.
- Cookie bersifat host-only, Secure, HttpOnly, SameSite=Lax, dan dibatasi path untuk satu Booking. JavaScript tidak membaca, menyimpan, menyalin, atau mengirim nilai cookie secara manual.
- `bookingReference` hanya locator; frontend tidak boleh menganggap reference sebagai credential.
- Halaman ringkasan Booking dan instruksi/status pembayaran Midtrans hanya dapat diakses dengan cookie grant yang valid. NUN V1 tidak menyediakan upload bukti pembayaran pelanggan atau PaymentSubmission; kemampuan tersebut tidak boleh ditampilkan pada frontend. Jangan menampilkan PII lengkap peserta kepada Booker.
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
- Nomor WhatsApp peserta, alamat terdaftar yang diperlukan untuk SIMAKSI, dan kode booking pendakian/SIMAKSI resmi. WhatsApp/email Booker dikumpulkan secara terpisah.
- Nama, hubungan, dan nomor telepon kontak darurat.
- Catatan kesehatan/alergi opsional sesuai kontrak kanonis.

Tampilkan kebijakan WNI-only dan batas usia minimal 17 tahun sebelum pengiriman akhir. Jangan menambahkan pemilih kewarganegaraan, field paspor, alur wali/minor, atau konfirmasi mandiri peserta. Jangan menyebut NIK/KTP sebagai verifikasi kewarganegaraan otomatis.

### 3.4 Input NIK tanpa unggahan KTP

- Sediakan input NIK sebagai teks untuk setiap peserta; jangan gunakan input numerik yang mengubah angka nol di depan atau notasi ilmiah.
- Validasi format 16 digit di frontend untuk umpan balik awal dan ulangi validasi otoritatif di backend.
- Tidak ada kontrol unggah, preview, upload intent, temporary object, scanner, status CLEAN, atau pemanggilan Restricted Evidence untuk KTP.
- Masking NIK pada tampilan setelah disimpan; jangan menampilkan nilai penuh kecuali melalui alur permission PII yang memang diperlukan.
- NUN V1 menggunakan Midtrans untuk pembayaran pelanggan. Tidak ada kontrol unggah bukti transfer, PAYMENT_PROOF upload intent, scan, atau PaymentSubmission pada checkout maupun halaman pembayaran pelanggan. Tampilkan instruksi dan status pembayaran yang dikembalikan server.

### 3.5 Booker attestation dan pemeriksaan akhir

- Tampilkan teks/versi Booker-level attestation kanonis yang disediakan kontrak produk/API.
- Wajibkan tindakan persetujuan eksplisit sebelum pengiriman.
- Jangan meminta setiap peserta melakukan konfirmasi sendiri.
- Tampilkan pemeriksaan akhir jumlah peserta, ringkasan non-sensitif, trip/package/add-on yang dipilih, dan harga dari server. Hindari menampilkan NIK lengkap, alamat lengkap, atau catatan kesehatan pada layar pemeriksaan.
- Frontend tidak membuat timestamp atau nilai versi attestation.

### 3.6 Pengiriman Open Trip

- Kirim satu `POST /public/bookings` dengan Idempotency-Key dan `X-CSRF-Token` yang sesuai cookie authority, jumlah peserta tepat, `checkoutParticipantSlotId` untuk setiap peserta, data Booker, data peserta, boolean attestation, dan payment plan sesuai kontrak API. Tidak ada upload intent atau file KTP dalam payload checkout.
- Cegah pengiriman ganda yang tidak disengaja saat request berjalan, tetapi tetap andalkan idempotency server untuk retry/reload.
- Jika response hilang, ulangi dengan idempotency key, payload logis, cookie authority, dan `X-CSRF-Token` yang sama; jangan membuat key baru untuk pengiriman yang hasilnya belum diketahui.
- Jika berhasil, arahkan ke halaman Booking/pembayaran first-party menggunakan route/reference aman dari response dan verified access context yang ditetapkan backend.
- Tampilkan Booking sebagai PENDING_PAYMENT sampai server menyatakan status lain. Checkout berhasil tidak berarti Booking otomatis CONFIRMED.

### 3.7 Penerimaan Private Trip Offer

- Pertahankan konteks penerima Offer yang telah diverifikasi. `GET /public/private-trip-requests/current` mengembalikan `csrfToken` no-store yang terikat pada Request grant; token disimpan di memory dan dikirim melalui `X-CSRF-Token` pada create checkout context, accept, atau decline. Ikat checkout context pada Offer yang tepat.
- Tampilkan terms, jadwal, harga, jumlah peserta, dan expiry Offer yang immutable dari server.
- Kumpulkan data Booker, satu formulir setiap peserta termasuk NIK, dan satu Booker-level attestation.
- Kirim melalui endpoint penerimaan Offer kanonis dengan `X-CSRF-Token` Request grant, checkout context cookie yang sesuai, dan perilaku idempotency yang sama.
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
- Pembayaran pelanggan NUN V1 diproses melalui Midtrans; frontend tidak menyediakan upload bukti pembayaran atau PaymentSubmission.
- Bedakan instruksi pembayaran, status provider, status PaymentObligation, konfirmasi Booking, dan PaymentException/rekonsiliasi. Receipt yang belum direkonsiliasi bukan pembayaran yang diakui dan tidak mengonfirmasi Booking.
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

- `/team` memanggil `GET /public/pages/{teamDirectorySlug}` untuk published Page template `TEAM_DIRECTORY` (title, intro, editorial teamSummary), dan `GET /public/team-members` secara terpisah untuk kartu profil ACTIVE/published, filter kategori, dan pagination. Profile-list response tidak mengulang heading/intro/teamSummary; kedua sumber memiliki cache/version lifecycle masing-masing. Jika Page TEAM_DIRECTORY tidak published, halaman direktori menghasilkan 404 meskipun endpoint profil tetap merupakan resource list terpisah.
- `/team/:slug` memanggil `GET /public/team-members/{slug}` dan hanya merender allowlisted PublicTeamMemberDetail: published snapshot, PublicMediaRef yang sah, dan `cta` server-computed. Frontend tidak menyusun nomor atau pesan WhatsApp sendiri. Pada runtime PR #137, CTA WhatsApp dibentuk backend dari nomor pada published SiteConfigurationRevision `PRIMARY`; endpoint publik generik untuk membaca seluruh Site Configuration (termasuk tautan Instagram/TikTok/email) belum tersedia dan tidak boleh diasumsikan ada. Jangan menambahkan request ke `/public/site` sampai kontrak dan runtime Site Configuration tersedia.
- Jika `cta` null, sembunyikan CTA tanpa fallback ke nomor profil/staf. Jika profil unpublish/archive atau tidak ditemukan, render 404; jangan menampilkan salinan cache lama.
- Setelah publish/unpublish/archive/reorder atau perubahan kontak resmi SiteConfiguration, frontend mengikuti invalidasi/version dari server dan tidak menyimpan response privat/stale lintas sesi.

### 6.2 Admin `/cms/team-members`

- Daftar, create, edit, reorder, publish, unpublish, dan archive memakai endpoint serta permission eksplisit pada kontrak API. Hide/disable action di UI hanya affordance; backend tetap wajib menegakkan authorization.
- Draft disimpan sebagai revision immutable baru dengan `expectedRevisionId`; konflik ditampilkan sebagai concurrency conflict dan tidak boleh overwrite diam-diam.
- Preview memanggil `POST /admin/team-members/{id}/preview` dengan `revisionId`; memerlukan `cms.team_member.preview`, authenticated session, dan tidak membuka preview publik/shareable. Response `no-store`; UI tidak boleh memasukkan preview ke cache query publik. Foto draft hanya dirender melalui authorized Admin media preview reference berumur pendek; jangan menggunakan public delivery URL, storage key, atau URL bucket.
- Media dipilih dari CMS Media Library yang scope-nya `CMS_CONTENT`; hanya asset CLEAN dapat di-attach. Asset PRIVATE dapat tetap pada draft, tetapi publish memerlukan PUBLIC. Tampilkan status dan validasi dari server; jangan menerima storage key/URL dari user.
- `roleLabel`, statistik, credentials, alt text, caption, dan urutan galeri adalah konten editorial yang ditinjau Admin; UI tidak menyatakan credentials terverifikasi oleh platform.

### 6.3 Kontrak wire runtime Team Directory pada PR #137

- Gunakan kontrak aktual di [Kontrak API CMS/Catalog, bagian wire runtime CMS–Media](../api/api-contracts-cms-catalog-scheduling-v1.md). Semua Admin route menggunakan session cookie; browser request harus menyertakan `credentials: include`. Ambil `csrfToken` dari `GET /api/v1/auth/me` setelah sesi aktif dan simpan hanya di memory; mutasi wajib menyertakan `X-CSRF-Token` dari sesi Admin yang sama. Jangan menyimpan session cookie/token di localStorage atau sessionStorage.
- Envelope Team Directory dan CMS Page adalah `{ data, meta }`; collection Team Directory memakai `meta.page`, `meta.pageSize`, `meta.totalItems`, `meta.totalPages`, dan `meta.requestId`. CMS Media mengembalikan object/list langsung tanpa envelope `data/meta`. Jangan menggunakan satu parser response yang mengasumsikan semua domain punya envelope identik.
- Draft Team Directory mengirim `{ expectedRevisionId, contentSnapshot, mediaAssociations }`; `mediaAssociations` wajib berupa array, termasuk array kosong jika semua gambar dihapus. Association mengandung `mediaAssetId`, `usageRole` (`PORTRAIT` atau `GALLERY_IMAGE`), `sortOrder`, `altText?`, dan `caption?`. Tidak ada request attach terpisah.
- Draft association mensyaratkan asset `CMS_CONTENT`, `CLEAN`, mempunyai pinned object version, belum direservasi/dihapus, dan visibility `PRIVATE` atau `PUBLIC`. Asset PRIVATE boleh tetap terpasang pada draft; preview binary memerlukan safe `PUBLIC_DISPLAY` variant yang siap. Publish hanya berhasil jika asset PUBLIC, delivery tidak diblokir, dan safe `PUBLIC_THUMBNAIL` serta `PUBLIC_DISPLAY` variants cocok dengan pinned object version/checksum.
- `POST /admin/team-members/{profileId}/preview` hanya mengembalikan metadata preview. Untuk byte foto draft, gunakan `GET /admin/team-members/{profileId}/preview-media/{mediaAssetId}?revisionId={revisionId}` dengan session/permission yang sama. Endpoint ini mengembalikan binary, bukan JSON; gunakan object URL sementara dan revoke ketika gambar/komponen diganti atau dilepas.
- `GET /public/pages/{slug}` menyediakan konten halaman TEAM_DIRECTORY yang published; `GET /public/team-members` menyediakan daftar profil secara terpisah; `GET /public/team-members/{slug}` menyediakan detail profil. Jika Page TEAM_DIRECTORY belum published, halaman direktori harus menangani 404 walaupun endpoint daftar profil secara teknis tetap tersedia.
- `POST /admin/cms/pages` dan `POST /admin/team-members` memerlukan `Idempotency-Key`; draft update memakai optimistic concurrency melalui `expectedRevisionId`. Publish/unpublish/archive dan make-public memerlukan fresh TOTP step-up sesuai kontrak.
- Response upload intent mengembalikan `uploadTarget.method` (`PUT` atau `POST`), `uploadTarget.url`, `uploadTarget.headers`, dan `uploadTarget.expiresAt`. Uploader wajib memakai method dan seluruh headers persis dari response, mengirim raw File bytes (bukan multipart/form-data) dengan `credentials: 'omit'` dan redirect error. Pada adapter filesystem lokal, URL capability adalah endpoint raw-upload backend; pada adapter provider, URL dapat berasal dari origin storage provider. Jangan mengirim session cookie atau CSRF token ke endpoint capability, dan jangan mengirim byte file ke endpoint JSON NestJS. Setelah transfer selesai, panggil `complete` dengan body kosong. Response complete masih dapat berstatus `PENDING_SCAN`; refresh `GET /admin/cms/media/{mediaAssetId}` atau list untuk membaca status terbaru karena tidak ada endpoint polling khusus. Jangan menampilkan sukses siap-publikasi sebelum server mengembalikan state yang sesuai. Untuk adapter lokal, konfigurasi CORS backend harus mengizinkan origin Admin dan header Content-Type; untuk adapter provider, konfigurasi CORS provider mengikuti method dan headers capability.
- Frontend jangan membangun public image URL dari `mediaAssetId`, object key, object version, atau URL upload capability. Render hanya PublicMediaRef/delivery reference yang disediakan response publik. Upload target singkat hanya untuk transfer file dan tidak boleh dipakai sebagai URL tampilan.

## 7. Integrasi media Admin SG-008

### 7.1 Pustaka media CMS

- UI media CMS hanya memanggil route khusus CMS yang tersedia: `GET /admin/cms/media`, `GET /admin/cms/media/{mediaAssetId}`, `POST /admin/cms/media/upload-intents`, `POST /admin/cms/media/{mediaAssetId}/complete`, `POST /admin/cms/media/{mediaAssetId}/rescan`, dan `POST /admin/cms/media/{mediaAssetId}/make-public`. Tidak ada endpoint attach terpisah; asosiasi media Team Directory dikirim melalui `PUT /admin/team-members/{profileId}/draft` pada field `mediaAssociations`.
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
- Pada NUN V1, Refund menggunakan REFUND_PROOF dan Finance menggunakan EXPENSE_ATTACHMENT; purpose dan visibility RESTRICTED ditetapkan server. PAYMENT_PROOF merupakan ekstensi generic pembayaran manual dan tidak aktif untuk pembayaran pelanggan NUN V1 yang memakai Midtrans.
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
- Sediakan pengurutan peserta, penghapusan/koreksi isian, dan pemeriksaan akhir yang dapat digunakan melalui keyboard. Media CMS/Catalog mengikuti kontrol unggah domain masing-masing; checkout tidak mengunggah evidence identitas atau bukti pembayaran pelanggan.
- Jangan menyampaikan status hanya melalui warna.
- Untuk komponen upload media, hapus object URL sementara dan referensi file ketika komponen dilepas atau file berubah.
- Jangan mengirim nilai peserta, metadata identitas, data pembayaran, atau detail asset terbatas ke analytics/session replay.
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
- PaymentStagePanel (status dan instruksi Midtrans dari server; tanpa PaymentProofUpload)
- CmsMediaLibrary / CmsMediaUploader
- CatalogMediaLibrary / CatalogMediaUploader
- AttachmentPanel khusus domain yang memang memiliki kontrak lampiran privat; tidak ada panel Restricted Evidence pada checkout NUN V1

Simpan state formulir per slot. Pisahkan state formulir sensitif dalam memori dari state navigasi non-sensitif. Checkout peserta tidak memiliki state upload intent atau evidence slot. Upload media dikunci berdasarkan domain + resource + purpose + asset ID, bukan hanya nama file.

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

### CMS Team & Guide Directory
- `/team` menggabungkan PublicPageResponse TEAM_DIRECTORY dan PublicTeamMemberCard[] dari `GET /public/team-members`; heading/intro/teamSummary berasal dari PageRevision, sedangkan profile cards hanya dari TeamMemberProfile ACTIVE/published. Gunakan `meta.page`, `pageSize`, `totalItems`, `totalPages`, dan `requestId` dari envelope standar.
- Editorial teamSummary (`totalMembers`, `totalTrips`, `averageRating`) tidak dihitung dari Booking/Departure/Review dan tidak berubah otomatis ketika profil diperbarui.
- Page unpublish menghasilkan 404; perubahan profil tidak memutasi PageRevision; cache page dan profile list mengikuti versi/invalidation masing-masing.
- `/team/:slug` tetap membaca satu PublicTeamMemberDetail dan CTA WhatsApp server-computed; frontend tidak menyusun ulang nomor/pesan.
- PublicMediaRef hanya memakai delivery URL/reference dari MediaDeliveryService; UI tidak boleh membaca storage key, object version, provider ID, archive locator, atau URL bucket.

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

- [Spesifikasi Implementasi Runtime SG-001](./booking-runtime-implementation-specification.md)
- [Spesifikasi Implementasi Runtime Media SG-008](./media-runtime-implementation-specification.md)
- [Desain SG-001 V1](./booking-public-checkout-design.md)
- [Desain SG-008 V1](./cms-media-purpose-isolation-design.md)
- [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md)
- [Kontrak API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md)
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md)
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](./documentation-and-test-traceability.md)


## 13. Integrasi frontend Admin — autentikasi dan pemulihan akun staf

Bagian ini melengkapi kontrak website publik/Admin. Endpoint identity yang tercantum pada Kontrak API V1 menggunakan base path `/api/v1`; frontend wajib memakai route, DTO, permission, dan error dari kontrak tersebut, bukan menurunkan endpoint dari nama tombol atau halaman.

### 13.1 Login dan MFA

- Form login mengirim email dan password melalui HTTPS ke `POST /api/v1/auth/login`. Password hanya berada di memory selama submit; jangan simpan di browser storage, query cache, analytics, atau telemetry.
- Jika server mengembalikan MFA challenge, UI mempertahankan alur challenge melalui cookie HttpOnly dan hanya menampilkan input TOTP/recovery sesuai endpoint `/auth/mfa/verify` atau `/auth/mfa/recovery`. Jangan menganggap login berhasil atau membuka Admin routes sebelum server mengonfirmasi session penuh.
- Enrollment TOTP memakai `/auth/mfa/enroll` lalu `/auth/mfa/enroll/verify`. Secret/otpauth URI hanya ditampilkan pada layar enrollment yang terautentikasi; recovery codes ditampilkan sekali dan pengguna diminta menyimpannya secara aman. Jangan mengirim nilai tersebut ke analytics, log, clipboard otomatis, atau telemetry.
- Fresh step-up menggunakan `/auth/mfa/step-up`; UI tidak membuat timestamp/freshness sendiri dan mengikuti hasil server. MFA recovery-code rotation memakai `/auth/mfa/recovery/rotate` dan memerlukan step-up pada session yang sama.
- Setelah Owner pertama menerima invitation dan login, UI hanya boleh membuka enrollment/verification MFA, logout, dan endpoint sesi yang diizinkan. Jangan menampilkan dashboard atau business/admin navigation sebelum server mengonfirmasi TOTP verified dan permission efektif.

### 13.2 Self-service password reset

- Halaman request mengirim email ke `POST /api/v1/auth/password/reset/request`. Selalu tampilkan pesan generik yang sama untuk alamat yang terdaftar maupun tidak; jangan menampilkan account existence, status User, atau status delivery.
- Link email membawa token pada URL fragment, bukan query string. Client membaca token satu kali, segera menghapus fragment dari address bar/history sebelum memuat resource pihak ketiga, dan tidak menyimpan token pada localStorage/sessionStorage, analytics, logs, error reports, atau referrer.
- Halaman konfirmasi mengirim hanya `token` dan `newPassword` melalui HTTPS POST ke `POST /api/v1/auth/password/reset/confirm`. Jangan menaruh token pada path/query, request header yang dicatat, atau URL navigasi setelah submit.
- Validasi UI untuk kenyamanan tidak menggantikan policy backend. Jangan melakukan silent truncation atau mengirim password ke layanan pihak ketiga untuk pemeriksaan breached-password.
- Saat berhasil, tampilkan instruksi login ulang. Reset tidak membuat session otomatis dan tidak menghapus TOTP/recovery codes; user MFA-enabled tetap harus menyelesaikan MFA pada login berikutnya.
- Token invalid/expired/consumed/revoked menghasilkan pesan aman dan CTA meminta link baru; UI tidak membedakan apakah email memiliki akun aktif. Jangan retry otomatis dengan token baru atau mengubah token lama.

### 13.3 Ganti password dari sesi aktif

- Form mengirim `currentPassword`, `newPassword`, dan `Idempotency-Key` ke `POST /api/v1/auth/password/change`.
- Bila MFA aktif, minta fresh TOTP step-up pada session yang sama sesuai response server; jangan menerima freshness dari session/tab lain.
- Setelah berhasil, hapus state sensitif dari memory, hormati cookie clear dari server, kosongkan cache data Admin yang terautentikasi, lalu arahkan user ke login. Semua session lama dicabut; UI tidak boleh menganggap tab/perangkat lain masih aktif.
- Tidak ada UI atau endpoint Admin untuk menetapkan/reset password milik staf lain.

### 13.4 Invitation dan lifecycle staf

- Penerimaan invitation memakai `POST /api/v1/auth/invitations/accept`; token diperlakukan seperti credential reset: tidak disimpan, tidak dicatat, dan hanya dikirim melalui HTTPS POST. Invitation acceptance menetapkan password, memverifikasi email, dan mengaktifkan User sesuai hasil server.
- Halaman Admin staff menggunakan `GET /api/v1/admin/users`, endpoint invitation, suspend/reactivate/disable, serta revoke-all session yang tercantum pada Kontrak API V1. Action hanya ditampilkan berdasarkan permission dari server, tetapi backend tetap menjadi otoritas authorization.
- Mutasi staff menampilkan konfirmasi alasan dan mengikuti fresh step-up, Idempotency-Key, scope, serta response status server. Setelah suspend/disable/revoke-all, UI memperbarui daftar/session state; jangan menganggap menyembunyikan tombol atau menghapus cache sebagai pencabutan akses.
- Self-suspend/self-disable tidak ditawarkan. DISABLED terminal; reactivation hanya untuk SUSPENDED dan tidak memulihkan session lama.

### 13.5 Batas Owner bootstrap

- First Owner bootstrap bukan halaman, form, atau endpoint Admin/public. Tidak ada tombol “create Owner”, public signup, atau pengaturan role Owner dari frontend.
- First Owner dibuat oleh ZiroCraft melalui deployment/bootstrap command. Setelah invitation acceptance, frontend hanya memandu MFA enrollment sampai server menyatakan privileged access aktif.
- Last privileged operator recovery tidak memiliki UI self-service/Admin. Proses hanya melalui two-person deployment break-glass runbook yang disetujui; frontend tidak menyediakan bypass, temporary password, atau MFA reset darurat.

### 13.6 Kriteria penerimaan frontend identity

- Request password reset selalu memberi pesan generik; tidak ada account enumeration melalui copy, status, atau timing UI.
- Reset/invitation token tidak pernah berada pada query string, browser storage, analytics, log, referrer, atau telemetry; fragment dihapus sebelum resource eksternal dimuat.
- Reset sukses tidak auto-login dan tidak menonaktifkan MFA; seluruh session lama dianggap revoked.
- Password change meminta current password dan same-session step-up bila MFA aktif, lalu membersihkan cookie/cache dan meminta login ulang.
- MFA_PENDING tidak dapat mengakses Admin route; first Owner tidak dapat membuka privileged UI sebelum TOTP terverifikasi.
- Bootstrap dan last-operator recovery tidak memiliki HTTP/frontend entry point.
- Test UI/API harus menautkan IAM-PASS-001..014, IAM-BOOT-001..012, IAM-LIFE-001..014, IAM-SESSION-001..008, dan IAM-MFA-ADMIN-001..006 sesuai perilaku yang diuji. Definisi ID backend bukan bukti bahwa browser E2E telah tersedia atau lulus.
