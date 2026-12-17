# SG-001 / SG-008 — Spesifikasi Integrasi Frontend V1

> Status: **kontrak integrasi frontend; aplikasi UI berada pada repository terpisah** `Youuzzi/ZiroCraft-Travel-Frontend`, baseline `main` SHA `2f1201ed1ccfa298602e6f9f37af457de4df3ae4`. Repository tersebut menggunakan Next.js 15.5/React 19 dan saat ini baru memiliki shell Home, Destinations, Packages, Dashboard placeholder, serta halaman Login. Belum ada halaman Team Directory, CMS Admin, Booking/Checkout, Catalog API integration, Finance workflow, automated test, atau browser E2E. Backend CMS Page/Media dan Team Directory runtime sudah tersedia pada `main` repository backend setelah PR #137 di-merge. Keberadaan scaffold frontend maupun backend runtime tidak membuktikan fitur V1 telah terintegrasi atau siap produksi.
>
> Arah presentasi website NUN ADVENTURE adalah **Premium Adventure Editorial**: charcoal/black-white, forest green, gold, dan warm neutral; serif untuk heading dan sans-serif untuk UI. Hindari terracotta, gradient, dan desain yang didominasi rounded card generik. Ini arah visual, bukan token atau spesifikasi layout. NUN ADVENTURE adalah identitas produk; ZiroCraft hanya tampil sebagai watermark/identitas teknologi secara halus. Referensi pengalaman pengguna TigaDewa Adventure tidak menggantikan identitas, suara, atau konten NUN. Konten editorial publik yang perlu dikelola berasal dari resource CMS yang telah dipublikasikan; produk, paket, itinerary, dan data perjalanan menggunakan sumber terkelola pada Catalog/API terkait. Frontend tidak menanam salinan konten operasional atau editorial sebagai sumber kebenaran.

## 1. Otoritas dan cakupan

Dokumen ini tunduk pada:
- [Desain SG-001 V1](./booking-public-checkout-design.md)
- [Kontrak Input NIK dan Perlindungan Identitas](identity-security-implementation-specification.md)
- [Desain SG-008 V1](./cms-media-purpose-isolation-design.md)
- [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md)
- [Kontrak API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md)
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md)

Kontrak API menjadi sumber kebenaran untuk route, DTO, permission, dan error code. UI tidak boleh mengarang endpoint atau aturan bisnis sisi client yang bertentangan dengan kontrak tersebut.

### 1.1 Status bukti implementasi pada baseline audit

Spesifikasi ini mendefinisikan target integrasi. Audit repository frontend terpisah menemukan route `/`, `/destinations`, `/packages`, `/dashboard`, `/dashboard/[section]`, dan `/login`. Home masih memakai konten editorial/tiles statis, katalog menampilkan empty state, Dashboard berisi placeholder, dan Login baru mengirim request dasar ke `/auth/login`. Belum ditemukan integrasi fitur CMS, Team Directory, Booking/Checkout, Catalog/Pricing/Scheduling, Finance, proteksi route Dashboard, alur MFA, automated test, atau browser E2E.

Temuan implementasi frontend yang perlu dipertahankan dalam rekonsiliasi:
- Halaman publik belum mengambil konten dari CMS/Catalog. Tile kategori perjalanan di Home bersifat inspirasi editorial, bukan katalog produk; jangan menganggapnya data NUN yang telah dikonfirmasi.
- Header publik tidak menampilkan tautan Login, sesuai keputusan produk. Route `/login` ada sebagai entry point Admin terpisah.
- Halaman Login mengirim `POST /auth/login` dengan cookie credentials, tetapi belum menangani respons MFA challenge atau memverifikasi sesi sebelum mengarahkan ke Dashboard. README frontend juga menyatakan autentikasi dan akses data terlindungi belum selesai.
- Dashboard dan seluruh section masih berupa shell/placeholder. Belum ada route guard/session verification, CMS editor, Team Directory UI, Booking, checkout, Finance, atau operasi trip yang terhubung ke backend.
- Helper `apiRequest` belum menetapkan `credentials: include` atau mekanisme `X-CSRF-Token` secara default; integrasi cookie-authenticated harus menyelesaikan hal ini sebelum dipakai pada mutasi Admin.
- Frontend memakai Node.js `>=22`, Next.js 15.5, React 19, dan npm; backend memakai Node.js 26, Rush, dan PNPM. Perbedaan toolchain perlu dicatat dan diuji saat integrasi, bukan diasumsikan kompatibel tanpa verifikasi.
- Repository frontend belum memiliki test files atau test script. CI hanya menjalankan lint, format check, typecheck, dependency audit, dan build.
- Arah visual pada kode/dokumen frontend saat ini masih memakai clay accents, gradient, dan rounded-card-heavy; ini bertentangan dengan arah NUN yang telah disetujui (charcoal/black-white, forest green, gold, warm neutral; tanpa terracotta/clay dan gradient). Dokumen frontend di repository tersebut juga masih berbahasa Inggris, sehingga perlu dilokalkan ke Bahasa Indonesia.

| Fitur | Bukti API/backend | Status frontend |
|---|---|---|
| Booking, checkout, Payment/Midtrans, dan Private Trip Request/Offer | Tidak ditemukan controller/runtime checkout atau Request/Offer pada `main`; schema Request/Offer bukan bukti workflow runtime | `TARGET`; repository frontend hanya memiliki shell dan placeholder, belum ada UI checkout/Booking/Private Trip atau integrasi API |
| Catalog produk, Pricing, dan Scheduling | Runtime product/catalog/scheduling tidak ditemukan pada `main` | `TARGET`; halaman katalog hanya empty state, belum ada integrasi Catalog/Pricing/Scheduling API |
| CMS Page, Media Runtime, dan Team Directory | Backend CMS Page, Media, dan Team Directory runtime tersedia pada `main` | Backend `MAIN`; frontend belum memiliki route `/team`, CMS Admin, media uploader, atau integrasi publikasi |
| Identity Admin | `main` backend memiliki login/session/MFA, invitation/password-reset, IAM-014 role assignment, dan First Owner bootstrap; staff directory, suspend/reactivate/disable, revoke-all, serta password-change belum seluruhnya tersedia | Frontend memiliki halaman Login dasar, tetapi belum menangani MFA challenge/session verification, belum melindungi route Dashboard, dan belum memiliki UI staff management |
| Crew dan Finance | `main` backend memiliki CrewProfile/CrewRoster dan subset Finance/reconciliation/exception routes | Frontend hanya memiliki Dashboard placeholder; tidak ada workflow UI Crew/Finance atau integrasi data terverifikasi |

Label `MAIN` dan `TARGET` menunjukkan bukti backend; status frontend dicatat terpisah sebagai scaffold, placeholder, atau belum terintegrasi. Keberadaan kontrak atau route backend tidak membuktikan halaman, otorisasi UI, atau browser flow telah berjalan. CI frontend saat ini hanya menjalankan lint, format check, typecheck, dependency audit, dan build; tidak ada test/browser E2E step.

Temuan keamanan lintas kelompok pada `main`: controller mutasi CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException tidak memasang `CsrfGuard`; tidak ditemukan global CSRF guard. Sebaliknya, mutasi CMS Page, Team Directory, CMS/Catalog Media, RefundPayoutException, dan IAM role grant/revoke memasang CSRF guard. Origin policy bukan bukti synchronizer-token coverage; route-level negative tests tetap harus diverifikasi. UI tidak boleh memperlakukan CSRF sebagai selesai hanya karena token service tersedia.

## 2. Prinsip frontend bersama

- Branding website publik NUN dan perjalanan pelanggan tetap first-party. Jangan mengarahkan pelanggan ke payment link terpisah atau participant intake link.
- Halaman publik tidak menampilkan tombol login. Area Admin memakai entry point terpisah dan tidak mengubah halaman publik menjadi portal pelanggan.
- Kategori produk publik memakai nama resmi Open Trip, Private Trip, Camping, dan One Day Trip. Kategori/label produk berasal dari sumber Catalog terkelola; `Tektok`/`Tek Tok` bukan kategori produk.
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
- Refund peserta dan reschedule tidak memakai participant portal. Permintaan diterima melalui kanal resmi NUN dan dicatat Admin; workflow UI Admin tetap `TARGET` karena API/runtime booking-refund-reschedule belum tersedia pada `main`. Saat UI tersebut diimplementasikan, nominal refund hanya ditampilkan dari kalkulasi backend: Admin hanya dapat menyetujui nominal itu atau menolak, tanpa edit nominal. Reschedule harus mengikuti batas satu kali, minimal H-7 sebelum trip asal, harga tetap tanpa biaya tambahan, dan ketersediaan yang diputuskan backend.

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
- `/team/:slug` memanggil `GET /public/team-members/{slug}` dan hanya merender allowlisted PublicTeamMemberDetail: published snapshot, PublicMediaRef yang sah, dan `cta` server-computed. Frontend tidak menyusun nomor atau pesan WhatsApp sendiri. Pada runtime `main`, CTA WhatsApp dibentuk backend dari nomor pada published SiteConfigurationRevision `PRIMARY`; endpoint publik generik untuk membaca seluruh Site Configuration (termasuk tautan Instagram/TikTok/email) belum tersedia dan tidak boleh diasumsikan ada. Jangan menambahkan request ke `/public/site` sampai kontrak dan runtime Site Configuration tersedia.
- Jika `cta` null, sembunyikan CTA tanpa fallback ke nomor profil/staf. Jika profil unpublish/archive atau tidak ditemukan, render 404; jangan menampilkan salinan cache lama.
- Setelah publish/unpublish/archive/reorder atau perubahan kontak resmi SiteConfiguration, frontend mengikuti invalidasi/version dari server dan tidak menyimpan response privat/stale lintas sesi.

### 6.2 Admin `/cms/team-members`

Alur dan endpoint pada subsection ini adalah kontrak integrasi dengan backend Team Directory yang sudah tersedia pada `main`. Repository frontend terpisah belum memiliki UI Admin `/cms/team-members` atau integrasi publik Team Directory.

- Daftar, create, edit, reorder, publish, unpublish, dan archive memakai endpoint serta permission eksplisit pada kontrak API. Hide/disable action di UI hanya affordance; backend tetap wajib menegakkan authorization.
- Draft disimpan sebagai revision immutable baru dengan `expectedRevisionId`; konflik ditampilkan sebagai concurrency conflict dan tidak boleh overwrite diam-diam.
- Preview memanggil `POST /admin/team-members/{id}/preview` dengan `revisionId`; memerlukan `cms.team_member.preview`, authenticated session, dan tidak membuka preview publik/shareable. Response `no-store`; UI tidak boleh memasukkan preview ke cache query publik. Foto draft hanya dirender melalui authorized Admin media preview reference berumur pendek; jangan menggunakan public delivery URL, storage key, atau URL bucket.
- Media dipilih dari CMS Media Library yang scope-nya `CMS_CONTENT`; hanya asset CLEAN dapat di-attach. Asset PRIVATE dapat tetap pada draft, tetapi publish memerlukan PUBLIC. Tampilkan status dan validasi dari server; jangan menerima storage key/URL dari user.
- `roleLabel`, statistik, credentials, alt text, caption, dan urutan galeri adalah konten editorial yang ditinjau Admin; UI tidak menyatakan credentials terverifikasi oleh platform.

### 6.3 Kontrak wire runtime Team Directory pada `main`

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

Route CMS/Catalog Media yang dicantumkan pada bagian ini tersedia pada backend `main` setelah PR #137 di-merge. Repository frontend terpisah belum memiliki Media Library Admin atau uploader yang terintegrasi; bagian ini tetap menjadi kontrak implementasi UI.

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
- Pada `main`, M3B2 menyediakan route RefundPayoutException termasuk pembuatan proof upload intent, penyelesaian upload (`complete`), keputusan, dan pembacaan proof melalui Media Runtime. Backend Finance/reconciliation tetap subset dan tidak membuktikan dashboard Finance atau integrasi UI.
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
- Perilaku responsive lintas ukuran layar serta penerusan metadata SEO dari snapshot CMS/Catalog yang published belum memiliki spesifikasi verifikasi frontend dan membutuhkan acceptance serta browser-test evidence sebelum sign-off. Jangan membuat metadata dari draft atau konten hardcoded sebagai fallback sumber kebenaran.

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
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](backend-testing-specification.md)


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

### 13.3 Ganti password dari sesi aktif — TARGET

`POST /api/v1/auth/password/change` yang dirujuk di bagian ini belum tersedia pada `main`; lihat status IAM-020 pada kontrak/traceability. Jangan menampilkan alur ini sebagai kemampuan yang sudah aktif sampai endpoint dan test backend tersedia.

- Form mengirim `currentPassword`, `newPassword`, dan `Idempotency-Key` ke `POST /api/v1/auth/password/change`.
- Bila MFA aktif, minta fresh TOTP step-up pada session yang sama sesuai response server; jangan menerima freshness dari session/tab lain.
- Setelah berhasil, hapus state sensitif dari memory, hormati cookie clear dari server, kosongkan cache data Admin yang terautentikasi, lalu arahkan user ke login. Semua session lama dicabut; UI tidak boleh menganggap tab/perangkat lain masih aktif.
- Tidak ada UI atau endpoint Admin untuk menetapkan/reset password milik staf lain.

### 13.4 Invitation dan lifecycle staf

- Penerimaan invitation memakai `POST /api/v1/auth/invitations/accept`; token diperlakukan seperti credential reset: tidak disimpan, tidak dicatat, dan hanya dikirim melalui HTTPS POST. Invitation acceptance menetapkan password, memverifikasi email, dan mengaktifkan User sesuai hasil server.
- `GET /api/v1/admin/users` serta endpoint suspend/reactivate/disable dan revoke-all session adalah `TARGET` dan belum tersedia pada `main`. Endpoint invitation create/resend/revoke dan acceptance tersedia pada `main`; hal itu tidak membuktikan halaman Admin staff atau frontend invitation terintegrasi. Action hanya ditampilkan berdasarkan permission dari server, tetapi backend tetap menjadi otoritas authorization.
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

## Integrasi frontend Admin Identity dan lifecycle staf

<!-- consolidated-source: docs/implementation/admin-identity-frontend-integration-specification.md -->

> Dipindahkan dari `docs/implementation/admin-identity-frontend-integration-specification.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Spesifikasi Integrasi Frontend Admin — Identity, Session, dan Staff Lifecycle V1

> Status: kontrak integrasi frontend target; repository frontend terpisah memiliki halaman Login dan shell Dashboard, tetapi belum memiliki alur Admin terproteksi atau UI staff management. Backend `main` memiliki invitation/password-reset, IAM-014 role catalog/assignment read dan grant/revoke ADMIN, serta First Owner bootstrap command setelah PR #137 di-merge. Provisioning deployment dan E2E tetap pekerjaan terpisah. Dokumen ini mendefinisikan perilaku UI untuk autentikasi staf dan pengelolaan identitas. Semua route di bawah menggunakan base path `/api/v1` yang ditetapkan pada Kontrak API V1. Kontrak API, security specification, authorization matrix, dan use-case catalog tetap menjadi sumber kebenaran untuk DTO, permission, state transition, serta transaksi.

### 1. Otoritas dan batas

- [Kontrak API V1](../api/api-contracts-v1.md)
- [Kontrak Autentikasi dan Otorisasi Admin API](../api/authentication-and-authorization.md)
- [Spesifikasi Implementasi Identity dan Security V1](identity-security-implementation-specification.md)
- [Matriks Otorisasi Backend](backend-authorization-matrix.md)
- [Katalog Use Case Backend](backend-use-case-catalog.md)
- [Spesifikasi Pengujian Backend](backend-testing-specification.md)

Frontend hanya menyajikan aksi yang diizinkan oleh effective permission dari `GET /api/v1/auth/me`. Menyembunyikan tombol bukan kontrol keamanan; backend tetap memvalidasi session, status User, permission, target scope, step-up, dan state transition.

Dokumen ini tidak mengaktifkan endpoint target, mengubah role catalog, atau memberi otorisasi implementasi runtime.

### 2. Prinsip integrasi bersama

- Gunakan first-party HttpOnly, Secure, SameSite session cookie; jangan membaca atau menyimpan session token pada JavaScript, localStorage, sessionStorage, analytics, atau error reporting.
- Setiap mutasi cookie-authenticated wajib mengirim credentials, header `X-CSRF-Token`, dan exact Origin/Referer allowlist. `POST /auth/login` mengembalikan `csrfToken` no-store yang terikat pada cookie session baru (full atau `MFA_PENDING`). TOTP/recovery challenge mengirim token tersebut; setelah sukses, server merotasi/mempromosikan session cookie dan mengembalikan token baru. `GET /auth/me` mengembalikan token aktif no-store agar UI dapat pulih setelah reload. Token disimpan hanya di memory dan konsisten untuk cookie session yang sama sehingga tab paralel tidak saling membatalkan; jangan menaruh token di URL, persistent storage, analytics, logs, atau error reporting. Jangan menggunakan token lintas session.
- Gunakan response server sebagai sumber kebenaran untuk session, MFA state, effective permissions, status User, invitation state, dan hasil mutasi.
- Jangan menyimpan password, invitation token, reset token, TOTP secret, recovery code, atau response sensitif pada log, analytics, browser storage, telemetry, atau URL yang menetap.
- Semua mutasi menggunakan Idempotency-Key bila diwajibkan kontrak. Retry hanya memakai key dan payload logis yang sama; key sama dengan payload berbeda harus ditampilkan sebagai konflik, bukan diulang otomatis.
- Tampilkan hasil hanya setelah server mengonfirmasi. Tangani 401, 403, 409, 422, dan 429 sesuai error envelope standar tanpa menampilkan stack trace/provider detail.
- Setelah password change/reset atau revoke session, jangan menganggap session lama masih berlaku. Bersihkan state UI lokal dan minta login kembali bila response menyatakan session saat ini dicabut.

### 3. Login, MFA, dan session

#### 3.1 Login

1. Form login mengirim email dan password ke `POST /api/v1/auth/login` dengan credentials dan exact Origin; tidak ada `X-CSRF-Token` sebelum session ada.
2. Response no-store menetapkan HttpOnly session cookie dan mengembalikan `csrfToken` yang terikat pada cookie tersebut, termasuk jika statusnya `MFA_PENDING`; simpan token hanya di memory.
3. Bila server mengembalikan status MFA challenge, UI hanya menampilkan langkah verifikasi MFA dan tidak membuka Admin Dashboard.
4. Bila MFA tidak diwajibkan untuk akun tersebut, UI mengikuti status autentikasi yang diberikan server.
5. Jangan mengasumsikan login berhasil hanya karena kredensial telah dikirim.
6. Setelah reload, panggil `GET /api/v1/auth/me` dan ambil `csrfToken` no-store untuk cookie session yang sedang aktif.

#### 3.2 MFA challenge

- TOTP dikirim ke `POST /api/v1/auth/mfa/verify`; recovery code ke `POST /api/v1/auth/mfa/recovery`; keduanya menyertakan `X-CSRF-Token` dari response login.
- Challenge terikat pada session `MFA_PENDING`; UI tidak menyimpan secret atau recovery code setelah submit.
- Response sukses merotasi/mempromosikan session cookie dan mengembalikan `csrfToken` baru untuk full session; ganti token memory secara atomik sebelum memanggil Admin APIs.
- Recovery code bersifat single-use. Setelah digunakan, tampilkan hasil server tanpa mengungkap ulang kode.
- Rate limit 429 dan `Retry-After` harus ditampilkan sebagai batas percobaan, bukan alasan untuk melakukan retry otomatis.

#### 3.3 MFA enrollment dan step-up

- Enrollment memanggil `POST /api/v1/auth/mfa/enroll`, lalu verifikasi melalui `POST /api/v1/auth/mfa/enroll/verify`.
- Secret/otpauth URI hanya ditampilkan pada proses enrollment saat server mengembalikannya; beri instruksi penyimpanan aman dan jangan kirim ke telemetry.
- Recovery codes hanya ditampilkan sekali setelah enrollment berhasil. UI harus memperingatkan bahwa kode tidak dapat diminta ulang.
- Rotation dilakukan oleh current user melalui `POST /api/v1/auth/mfa/recovery/rotate`; UI meminta fresh TOTP step-up pada session yang sama, menampilkan set baru hanya sekali setelah server sukses, dan memperingatkan bahwa semua recovery code lama yang belum dipakai langsung tidak berlaku. Tidak ada target user ID atau aksi Admin untuk merotasi recovery code orang lain.
- Aksi yang memerlukan fresh TOTP step-up meminta kode melalui `POST /api/v1/auth/mfa/step-up` pada session yang sama. Step-up tidak boleh disubstitusi oleh flag frontend atau autentikasi ulang yang tidak sesuai kontrak.

### 4. Password recovery dan change

#### 4.1 Self-service reset

1. Form meminta email dan mengirim `POST /api/v1/auth/password/reset/request`.
2. Selalu tampilkan pesan generik yang sama, terlepas dari apakah akun ditemukan, aktif, atau memenuhi syarat. Jangan mengungkap keberadaan akun.
3. Email reset hanya dikirim untuk User ACTIVE dengan email terverifikasi; UI tidak mengirim password melalui email.
4. Link email membawa token pada URL fragment (bukan query string). Halaman membaca token dari fragment, segera membersihkan fragment dari address bar/history, lalu mengirim `token` serta `newPassword` ke `POST /api/v1/auth/password/reset/confirm` melalui HTTPS POST body.
5. Token tidak boleh dimasukkan ke analytics, log, error report, referrer, atau persistent browser storage. Jangan meneruskan token ke URL baru atau third-party origin.
6. Validasi client untuk kenyamanan harus mengikuti kebijakan server: panjang 12–128 karakter, tanpa pemotongan diam-diam. Server tetap otoritatif.
7. Setelah sukses, seluruh session dicabut, MFA tetap aktif, dan UI mengarahkan pengguna untuk login ulang. Jangan melakukan auto-login.

Token delivery dan handoff browser harus memakai mekanisme secure delivery yang ditetapkan backend; jangan membuat pola URL/token alternatif di frontend.

#### 4.2 Change own password

- Hanya tersedia untuk current user pada session aktif; tidak ada UI atau endpoint untuk mengganti password staf lain.
- Kirim `currentPassword`, `newPassword`, dan Idempotency-Key ke `POST /api/v1/auth/password/change`.
- Bila MFA aktif, minta fresh TOTP step-up dari session yang sama.
- Setelah berhasil, seluruh session user dicabut dan cookie saat ini dibersihkan; UI kembali ke halaman login.

### 5. Staff directory dan invitation

#### 5.1 Staff directory

- `GET /api/v1/admin/users` hanya dipanggil jika effective permission memuat `identity.user.read`.
- Filter dan pagination harus menggunakan allowlist server; tampilkan data minimum seperti identitas kerja, status, dan metadata yang memang diizinkan.
- Jangan menampilkan password/hash, session identifier/token, MFA secret, recovery code, invitation/reset token, atau detail credential.
- Status yang ditampilkan mengikuti enum lifecycle: `INVITED`, `ACTIVE`, `SUSPENDED`, `DISABLED`.

#### 5.2 Create, resend, dan revoke invitation

- Create: `POST /api/v1/admin/users/invitations` dengan `email`, optional `displayName`, `reason`, dan Idempotency-Key.
- Resend: `POST /api/v1/admin/users/{userId}/invitations/resend` dengan `reason` dan Idempotency-Key.
- Revoke: `POST /api/v1/admin/users/{userId}/invitations/revoke` dengan `reason` dan Idempotency-Key.
- Ketiga operasi memerlukan `identity.user.invite` dan fresh TOTP step-up. UI tidak boleh mengirim role atau arbitrary permissions pada invitation payload.
- Role grant adalah alur terpisah. UI hanya menawarkan role yang backend izinkan melalui delegation policy; jangan menebak dari nama role.
- Resend menggugurkan invitation outstanding sebelumnya. UI harus menampilkan hasil token/delivery secara aman tanpa pernah menampilkan token plaintext kepada Admin.
- Invitation acceptance: penerima mengirim token dan password ke `POST /api/v1/auth/invitations/accept`. Token single-use, expiry-bound, dan email-bound. Sukses mengaktifkan User setelah password setup dan verifikasi email dalam transaksi server.

### 6. Staff lifecycle dan session revocation

Semua aksi di bagian ini memerlukan reason, Idempotency-Key, fresh TOTP step-up dari session actor yang sama, permission, scope, dan konfirmasi UI yang jelas.

| Aksi | Endpoint | Permission | Perilaku yang harus ditampilkan |
|---|---|---|---|
| Suspend | `POST /api/v1/admin/users/{userId}/suspend` | `identity.user.manage` | ACTIVE→SUSPENDED; semua session target termasuk MFA_PENDING dicabut |
| Reactivate | `POST /api/v1/admin/users/{userId}/reactivate` | `identity.user.manage` | Hanya SUSPENDED→ACTIVE; session lama tidak dipulihkan |
| Disable | `POST /api/v1/admin/users/{userId}/disable` | `identity.user.manage` | ACTIVE/SUSPENDED→DISABLED terminal; semua session dicabut |
| Revoke all sessions | `POST /api/v1/admin/users/{userId}/sessions/revoke-all` | `identity.session.revoke` | Mencabut semua session target user lain, termasuk MFA_PENDING |

- Jangan tampilkan aksi suspend/disable untuk current user; backend tetap menolak self-suspend/self-disable.
- Jangan tampilkan reactivation untuk DISABLED; status DISABLED terminal.
- Setelah mutasi sukses, refresh staff record dan permission-aware view dari server.
- UI tidak boleh menjanjikan pemulihan session, cookie, MFA challenge, atau device lama setelah reactivation.

### 7. RBAC grant/revoke

- Baca katalog melalui `GET /api/v1/admin/roles` dan grant aktif melalui `GET /api/v1/admin/users/{userId}/roles`.
- Grant/revoke memakai endpoint `/api/v1/admin/users/{userId}/roles/{roleCode}/grant` dan `/revoke`.
- Memerlukan `identity.role.manage`, fresh step-up, reason, Idempotency-Key, target user lain, role delegable, dan delegation ceiling yang diperiksa backend.
- UI tidak boleh menyediakan editor role catalog atau role-permission mapping. Keduanya deployment-managed.
- Setelah revoke, refresh effective permission dan tampilkan perubahan berdasarkan response server; backend wajib membuat revoke efektif pada request berikutnya.

### 8. Owner bootstrap dan recovery privileged terakhir

- First Owner tidak dibuat dari UI publik, Admin Dashboard, atau generic invitation form. Bootstrap dilakukan melalui deployment command ZiroCraft tanpa HTTP endpoint.
- Setelah invitation diterima, Owner hanya dapat mengakses enrollment/verifikasi MFA dan session/logout sampai TOTP terverifikasi; privileged access tetap ditolak sebelum MFA aktif.
- Last privileged operator recovery adalah prosedur deployment break-glass dua orang yang disetujui terpisah; bukan tombol Admin, API, password reset, atau MFA bypass.
- Admin-assisted MFA recovery tetap policy gate; jangan menampilkan aksi reset MFA staf sampai kebijakan independen dan endpoint disetujui.

### 9. Acceptance checklist frontend

| ID | Skenario | Hasil wajib |
|---|---|---|
| FEA-IAM-001 | Login dengan MFA aktif | Dashboard tidak terbuka sebelum challenge berhasil |
| FEA-IAM-002 | Password reset request untuk email ada/tidak ada | Pesan UI generik identik; tidak ada account enumeration |
| FEA-IAM-003 | Password reset berhasil | Session dicabut; MFA tetap aktif; login ulang diwajibkan |
| FEA-IAM-004 | Invitation create/resend/revoke | Aksi permission-gated, step-up, reason, dan idempotency; token tidak terekspos |
| FEA-IAM-005 | Invitation acceptance | Token invalid/expired/replayed ditolak; tidak ada password via email |
| FEA-IAM-006 | Suspend/disable/revoke sessions | UI mengonfirmasi dampak; refresh state; tidak menganggap session lama valid |
| FEA-IAM-007 | Reactivate | Hanya SUSPENDED yang dapat diaktifkan; session lama tidak dipulihkan |
| FEA-IAM-008 | RBAC grant/revoke | Hanya role delegable; tidak ada editor catalog; perubahan berasal dari server |
| FEA-IAM-009 | Last Owner / MFA recovery | Tidak ada UI bypass atau endpoint yang tidak disetujui |
| FEA-IAM-010 | 401/403/409/422/429 | Error aman, dapat ditindaklanjuti, tanpa secret/PII mentah |
| FEA-IAM-011 | Staff directory read | Filter/pagination allowlist; lifecycle status tampil; credential dan PII tidak perlu tidak pernah dirender |

Acceptance checklist ini melengkapi, bukan menggantikan, backend test IAM-PASS, IAM-BOOT, IAM-LIFE, IAM-SESSION, IAM-RBAC, dan IAM-MFA-ADMIN.

### 10. Batas implementasi

Invitation/password reset dan IAM-014 role assignment telah tersedia pada backend `main`; password change, staff directory, suspend/reactivate/disable, dan session revoke-all tetap target sampai route, authorization, audit, dan integration tests tersedia. First Owner bootstrap adalah deployment command, bukan UI Admin route. Repository frontend belum mengimplementasikan UI atau integrasi protected-session untuk kemampuan tersebut.

## Sitemap, URL, SEO, dan route acceptance

<!-- consolidated-source: docs/website/public-website-information-architecture.md -->

> Dipindahkan dari `docs/website/public-website-information-architecture.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Sitemap dan Spesifikasi URL Website

> Status: rancangan arsitektur informasi V1 untuk frontend terpisah. Dokumen ini bukan implementasi frontend atau kontrak endpoint kanonis.
>
> **Batas V1:** UI/UX dirancang ZiroCraft dengan Tiga Dewa Adventure sebagai referensi. NUN tidak diminta menentukan sitemap, layout, atau komponen. Konten halaman dan katalog dikelola NUN melalui CMS/Catalog. CMS V1 menggunakan template/field tetap, bukan page builder. Blog/artikel publik, rental mandiri, merchandise, dan transportasi/armada mandiri bukan fitur V1. Halaman kontak menampilkan informasi dan kanal resmi NUN; formulir kontak tidak diasumsikan tersedia tanpa keputusan produk.

### 1. Pembagian aplikasi dan domain
Contoh domain untuk implementasi NUN ADVENTURE:
- Website publik: https://nunadventure.com
- Portal internal: https://admin.nunadventure.com
- Area Finance berada di dalam portal yang sama, misalnya /finance.
- API backend: https://api.nunadventure.com.

Finance adalah modul peer di dalam Admin Dashboard, bukan submenu CMS dan bukan aplikasi/subdomain terpisah pada V1. Origin di atas merupakan konfigurasi deployment NUN ADVENTURE, bukan domain yang diasumsikan sudah aktif. Rincian batas akses ada pada [arsitektur website publik, admin, dan Finance](../architecture/backend-system-architecture.md).

Alamat tersebut adalah contoh rancangan, bukan klaim domain sudah dimiliki atau dikonfigurasi. Website publik tidak perlu menampilkan tombol login admin. Staf mengakses portal internal secara langsung. Menu portal mengikuti izin, tetapi backend tetap memeriksa izin pada setiap endpoint. Checklist Operations hanya ON_TRIP/POST_TRIP; tidak ada PRE_TRIP readiness atau attendance/check-in.

### 2. Sitemap website publik

| URL | Halaman | Sumber data |
|---|---|---|
| / | Beranda | CMS, destinasi unggulan, perjalanan unggulan |
| /destinations | Daftar destinasi | Katalog destinasi |
| /destination/:slug | Detail destinasi | Destinasi dan perjalanan terkait |
| /trips | Katalog perjalanan | Produk, kategori, jadwal, filter |
| /trip/:slug | Detail perjalanan | Produk, paket, harga, jadwal, fasilitas |
| /trip/open-trip | Penjelasan Open Trip | CMS dan katalog |
| /trip/private-trip | Penjelasan Private Trip | CMS dan katalog |
| /experience/:slug | Kategori pengalaman seperti Camping/One Day Trip | Taksonomi pengalaman |
| /about | Tentang perusahaan | CMS |
| /team | Direktori Tim dan Pemandu | TeamMemberProfile published; filter kategori dan urutan CMS |
| /team/:slug | Detail profil anggota tim/pemandu | TeamMemberProfileRevision published + media publik + metadata CTA WhatsApp |
| /gallery | Galeri | Page CMS yang dipublikasikan dengan snapshot/relasi galeri tertanam; bukan endpoint Gallery mandiri |
| /contact | Kontak | Informasi dan kanal kontak resmi NUN dari CMS |
| /faq | Pertanyaan umum | CMS |
| /terms | Syarat dan ketentuan | CMS |
| /privacy | Kebijakan privasi | CMS |
| /refund | Kebijakan pembatalan/refund | CMS |
| /booking | Ringkasan atau langkah pemesanan | Pemesanan |
| /booking/success | Hasil pembuatan Booking (belum otomatis berarti CONFIRMED) | Pemesanan |
| /booking/check | Pemeriksaan status pemesanan | Pemesanan dan verifikasi |
| /booking/:reference | Ringkasan Booking dan pembayaran | `PublicBookingAccessGrant` cookie; reference hanya locator |
| /private-trip/request | Pengajuan Private Trip | PrivateTripRequest; akses browser context dibuat sebelum pengiriman |
| /private-trip/request/:requestReference | Status Request dan penawaran | Request-scoped access grant; reference hanya locator |
| /private-trip/offer/:offerCode | Detail Offer, terima atau tolak | Offer access grant; `offerCode` hanya locator, bukan credential |

Rute /booking/:reference dirancang memakai `PublicBookingAccessGrant` cookie yang terikat pada satu Booking; persistence grant tersedia pada `main` melalui M2A, tetapi cookie issuance/rotation, public read/payment routes, expiry/revocation, security, dan E2E belum lengkap. Reference hanya locator dan bukan credential. Halaman pemeriksaan status menampilkan Booking lifecycle dan status pembayaran agregat secara terpisah; pembayaran tidak dirinci per peserta. Rute Private Trip di atas merupakan target UI; persistence `PublicPrivateTripRequestAccessGrant` juga tersedia pada `main` melalui M2A, tetapi cookie/route runtime untuk public Request/Offer read, accept/decline, expiry/revocation, security, dan E2E masih harus diselesaikan sebelum UI diaktifkan. Cookie/context hanya berlaku pada browser yang mengajukan Request; kehilangan akses ditangani melalui kanal resmi NUN, bukan OTP atau magic link.

### 3. Sitemap portal internal

| URL | Area | Cakupan |
|---|---|---|
| /login | Autentikasi | Login dan aktivasi/pemulihan yang diizinkan |
| / | Dashboard | Ringkasan sesuai izin |
| /bookings | Pemesanan | Daftar, detail, peserta, pembatalan, ringkasan total pembayaran/saldo pada tingkat Booking |
| /payments | Pembayaran | Kewajiban agregat per Booking, total diterima, saldo, bukti, verifikasi, refund; tanpa status pembayaran per peserta |
| /destinations | Destinasi | Pengelolaan destinasi |
| /trips | Produk perjalanan | Produk, tipe, kategori pengalaman |
| /schedules | Jadwal | Keberangkatan dan kapasitas |
| /operations | Operasional | Manifest, checklist, pelaksanaan |
| /crew | Kru | CrewProfile dan roster sederhana per Departure; konfirmasi/availability offline, tanpa lifecycle planned-to-actual |
| /cms/pages | CMS | Halaman |
| /cms/media | CMS | Media |
| /cms/navigation | CMS | Navigasi |
| /cms/team-members | CMS | Direktori profil Tim/Pemandu: draft, media, detail, preview terotorisasi, publikasi, arsip, kategori, dan urutan |
| /finance/dashboard | Finance | Ringkasan keuangan |
| /finance/transactions | Finance | Referensi transaksi dan pembayaran yang diakui |
| /finance/income | Finance | Pemasukan dan klasifikasi laporan |
| /finance/expenses | Finance | Biaya |
| /finance/refunds | Finance | Pemantauan refund dan payout |
| /finance/reports | Finance | Laporan periode/kategori |
| /finance/reconciliation | Finance | Rekonsiliasi transaksi dan kas/bank |
| /team/users | Pengguna | Akun pengguna |
| /team/roles | Akses | Peran dan izin |
| /settings | Pengaturan | Konfigurasi instalasi |
| /security | Keamanan | MFA dan sesi |
| /audit-logs | Audit | Jejak aktivitas |

Rute portal bukan kontrak otorisasi. Semua operasi tetap diperiksa backend.

### 4. Aturan URL
- Gunakan slug mudah dibaca, konsisten, dan unik dalam ruang lingkup entitas.
- URL dapat dibagikan, dimuat ulang, dan dibuka langsung.
- Perubahan slug harus mempertahankan tautan lama melalui pengalihan atau pemetaan slug.
- Filter dapat direproduksi melalui query string, misalnya /trips?type=open-trip&destination=bromo.
- Jangan menaruh data pribadi, nomor telepon, token rahasia, atau kredensial pada URL.
- Normalisasi huruf, garis miring, karakter khusus, dan URL kanonis harus konsisten.
- URL tidak dikenal menghasilkan status yang sesuai; jangan mengalihkan semuanya ke beranda.
- Halaman privat dan portal internal tidak boleh diindeks mesin pencari.
- API publik hanya menyediakan data terbit dan aman untuk publik.

### 5. Perilaku navigasi dan tindakan
Setiap menu, kartu, tombol, dan ajakan bertindak harus memiliki tujuan:
- Navigasi menuju rute valid.
- Kartu perjalanan menuju detail berdasarkan slug.
- Pilihan jadwal menuju langkah pemesanan dengan konteks jadwal.
- Pengiriman pemesanan memanggil API dan menampilkan hasil nyata.
- Unggah bukti memanggil API unggahan aman.
- Pemeriksaan status menjalankan verifikasi yang disyaratkan.
- Menu admin ditampilkan sesuai izin; endpoint tetap memeriksa izin.

Tidak boleh ada tombol dekoratif yang tampak aktif tetapi tidak memiliki aksi.

### 6. Kebutuhan SEO dan berbagi
API publik menyediakan data untuk frontend membangun judul, deskripsi meta, URL kanonis, Open Graph, data terstruktur yang relevan, slug, status publikasi, gambar utama, teks alternatif, breadcrumb, dan relasi halaman. Fitur artikel/blog publik tidak termasuk V1.

### 7. Hubungan URL dengan API
Frontend mengelola rendering rute; backend menyediakan data berdasarkan slug dan filter. Contoh rancangan:
Gunakan endpoint kanonis yang sudah ditetapkan pada [Kontrak API CMS/Catalog/Scheduling](../api/api-contracts-cms-catalog-scheduling-v1.md) dan [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md). Contoh kelompok endpoint meliputi `GET /public/site`, `GET /public/pages/{slug}`, `GET /public/destinations`, `GET /public/travel-products`, `GET /public/departures`, `POST /public/checkout/contexts`, `POST /public/bookings`, dan route payment yang terikat pada Booking. Jangan menggunakan route artikel/blog atau route lama yang tidak tercantum dalam kontrak kanonis.

Path yang tercantum dalam kontrak API merupakan rancangan; keberadaan dokumen tidak membuktikan endpoint runtime sudah diimplementasikan.

### 8. Kriteria penerimaan
- Semua URL publik memiliki definisi halaman dan sumber data.
- Halaman detail menggunakan slug stabil, termasuk detail profil Tim/Pemandu.
- Direktori Tim/Pemandu hanya menyajikan profil ACTIVE + PUBLISHED; halaman detail tidak membocorkan draft atau data pribadi.
- CTA profil hanya merender URL `cta` hasil komputasi server dari published profile dan published SiteConfiguration; jika kontak resmi tidak tersedia, CTA disembunyikan. CTA tidak membuat Booking atau penugasan kru.
- Preview Admin profil menggunakan permission `cms.team_member.preview`, pemeriksaan scope revision, dan `Cache-Control: no-store`; tidak ada preview publik/shareable.
- Filter dan paginasi memiliki kontrak query terdokumentasi.
- Status publikasi dihormati API.
- Portal internal dan Finance berada pada satu aplikasi admin dengan kontrol izin.
- Tidak ada data privat yang bocor melalui URL atau API publik.
- Semua tindakan memiliki hasil API yang didefinisikan.
- Sitemap dan kontrak API diperbarui bersama saat rute/fitur berubah.

## Team Directory public dan Admin acceptance

<!-- consolidated-sections: docs/implementation/team-guide-profile-specification.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 1. Tujuan

Modul Profil Tim dan Pemandu menyediakan direktori publik anggota tim operator perjalanan beserta halaman detail profil. Pengunjung dapat mengenali orang yang mendampingi perjalanan, melihat pengalaman/keahlian/kredensial yang dipublikasikan, lalu menghubungi NUN untuk berkonsultasi mengenai rencana Private Trip bersama anggota tim yang dipilih.

Modul ini adalah katalog profil publik dan konten terstruktur yang dikelola melalui Admin Dashboard. Modul bukan sistem HR, bukan akun kru, bukan penjadwalan ketersediaan, dan bukan sistem pemesanan/penugasan guide.

### 2. Cakupan V1

#### 2.1 Halaman publik daftar tim

Kode kategori kanonis: `GUIDE`, `ASSISTANT`, `PORTER`, `DOCUMENTER`, dan `ADMIN`; label UI Bahasa Indonesia/brand dapat diubah melalui registry terkontrol tanpa mengubah kode penyimpanan.

- Halaman daftar tim menggunakan CMS Page dengan template code-owned `TEAM_DIRECTORY` dan slug yang dikonfigurasi NUN. Judul, pengantar, dan ringkasan statistik editorial disimpan pada `PageRevision.contentSnapshot` dan dikelola melalui CMS Page editor yang sudah ada.
- Daftar kartu profil merupakan sumber terpisah dari aggregate `TeamMemberProfile`; frontend mengambil konten halaman melalui `GET /public/pages/{slug}` dan kartu/filter/pagination melalui `GET /public/team-members`. Endpoint profil tidak mengembalikan ulang heading, intro, atau ringkasan statistik halaman.
- Kategori/filter awal: Guide, Asisten, Porter, Dokumenter, dan Admin. Kategori yang tidak memiliki profil aktif/published tidak perlu ditampilkan sebagai filter yang dapat dipilih.
- Kartu profil menampilkan foto utama, nama, label jabatan/peran, ringkasan pengalaman (tahun atau durasi sesuai format tampilan), jumlah trip yang ditangani, dan rating/ringkasan ulasan jika diisi.
- Kartu dapat menampilkan spesialisasi ringkas dan membuka halaman detail berdasarkan slug.
- Urutan tampilan ditentukan Admin. Profil nonaktif, draft, atau unpublished tidak muncul di halaman publik.
- Angka agregat tim seperti total anggota, total trip, dan rata-rata rating merupakan nilai editorial yang diinput Admin pada `TEAM_DIRECTORY` PageRevision V1, bukan hasil agregasi transaksi atau review otomatis. Perubahan profil tidak mengubah snapshot statistik halaman secara otomatis.

#### 2.2 Halaman detail profil

Detail profil dapat memuat:
- Foto utama dan galeri foto opsional.
- Nama lengkap dan label jabatan/peran (contoh: Guide | Owner).
- Rating dan jumlah review sebagai angka editorial opsional.
- Lama pengalaman atau tahun mulai aktif; contoh tampilan “18 tahun pengalaman (sejak 2008)”.
- Jumlah trip yang pernah ditangani.
- Ringkasan spesialisasi/daerah operasi.
- Biografi/tentang anggota tim dengan teks terformat terbatas.
- Sertifikasi, keanggotaan asosiasi, atau kredensial yang telah diverifikasi oleh Admin.
- CTA **Konsultasi Private Trip** untuk menghubungi NUN bersama anggota tim tersebut.

Semua field konten bersifat opsional kecuali nama. UI menyembunyikan field bernilai null/kosong; nilai nol yang secara eksplisit dimasukkan Admin tetap merupakan data editorial yang sah untuk trip count dan statistik numerik lain yang mengizinkannya. `ratingValue` dan `reviewCount` harus sama-sama null bila statistik review tidak ditampilkan; jika diisi, rating berada pada rentang 0–5 dan reviewCount adalah integer minimal 1. Trip count adalah integer non-negatif sehingga nilai 0 tetap sah. Tahun mulai pengalaman harus valid dan tidak berada di masa depan. Backend tidak menghitung rating atau pengalaman dari transaksi.

#### 2.3 Pengelolaan melalui Admin Dashboard

- Admin yang berizin dapat membuat, mengedit, mengurutkan, memublikasikan, menurunkan publikasi, mengarsipkan, dan mengaktifkan/menonaktifkan profil.
- Form memakai field terstruktur; bukan page builder dan bukan arbitrary HTML.
- Perubahan profil mengikuti draft/published revision agar perubahan konten tidak mengubah halaman publik sebelum dipublikasikan.
- Admin mengunggah foto melalui Media SG-008 dengan purpose CMS_CONTENT. Media harus CLEAN, PUBLIC, dan terikat ke revision profil sebelum tampil publik.
- Admin bertanggung jawab atas kebenaran klaim pengalaman, jumlah trip, rating, ulasan, sertifikasi, keanggotaan, dan izin publikasi foto/biodata.
- Nomor WhatsApp tujuan berasal dari `contact.whatsappNumber` pada SiteConfigurationRevision yang dipublikasikan, bukan nomor pribadi anggota tim atau data source/draft. Nomor kontak tidak disediakan oleh input profil publik.

### 3. CTA WhatsApp — bukan booking

Tombol pada halaman detail menggunakan label berbahasa NUN, **“Konsultasi Private Trip”**. CTA membuka WhatsApp ke nomor resmi NUN dengan pesan awal yang dibuat Core dan disesuaikan dengan identitas profil yang sedang dibuka.

Pesan awal V1 (template awal milik NUN; bukan salinan referensi):

> Halo NUN ADVENTURE, saya ingin konsultasi mengenai rencana Private Trip bersama **[Nama Anggota Tim]**.
>
> Berikut gambaran perjalanan yang ingin saya rencanakan:
> - Tujuan/gunung:
> - Tanggal rencana:
> - Jumlah peserta:
> - Durasi perjalanan:
>
> Mohon arahan dan informasi lebih lanjut. Terima kasih!

Ketentuan:
- Nama anggota tim diisi dari profil published yang sedang dibuka. Jabatan/peran tetap ditampilkan pada profil, tetapi tidak ditambahkan ke template WhatsApp.
- Teks pesan merupakan template milik ZiroCraft/NUN, bukan salinan teks operator referensi. Perubahan template dilakukan melalui konfigurasi versi yang dikontrol, bukan parameter bebas dari URL.
- Nomor WhatsApp adalah `contact.whatsappNumber` pada SiteConfigurationRevision published, kontak resmi NUN yang telah diverifikasi saat onboarding dan disimpan dalam format E.164.
- URL WhatsApp dibentuk server sebagai `https://wa.me/{internationalDigits}?text={urlEncodedMessage}`; `internationalDigits` berasal dari nomor E.164 dengan tanda `+` dihapus. Parameter pesan di-URL-encode UTF-8; nomor tujuan dan isi pesan tidak boleh berasal dari input query pengunjung.
- CTA hanya membuka aplikasi/situs WhatsApp. Core tidak membuat Booking, PrivateTripRequest, Offer, capacity hold, pembayaran, atau penugasan guide.
- Tidak ada webhook atau callback yang menganggap pesan WhatsApp telah dikirim/dibaca/diterima.
- Jika nomor resmi belum dikonfigurasi atau belum ada SiteConfigurationRevision published, API mengembalikan `cta: null`; jangan membuat fallback, nomor contoh, atau membaca nomor dari source/draft.

### 5. Kontrak API target

Path berikut telah diimplementasikan pada backend `main` setelah PR #137 di-merge dan menjadi kontrak runtime yang harus direkonsiliasi dengan OpenAPI/API contract. Setiap save draft membuat revision immutable baru; `expectedRevisionId` harus sama dengan current draft pointer (null jika belum ada draft). Publish memakai ID draft yang akan dipublikasikan, atau ID published pointer yang sama untuk mengaktifkan kembali profil INACTIVE; unpublish memakai `expectedPublishedRevisionId` agar tidak menurunkan revision yang sudah berubah.
- `GET /public/pages/{teamDirectorySlug}`: snapshot Page published dengan `templateKey=TEAM_DIRECTORY`, heading, intro, dan teamSummary editorial.
- `GET /public/team-members`: kartu profil ACTIVE/published saja, filter kategori, pagination, dan urutan tampilan; tidak mengembalikan header/intro/teamSummary.

Admin mengubah heading/intro/teamSummary melalui CMS Page create/draft/publish yang sudah ada; Admin mengubah kartu melalui TeamMemberProfile endpoints. Tidak ada endpoint atau aggregate konfigurasi direktori baru.
- `GET /public/team-members/{slug}`: detail profil published beserta safe media delivery reference dan CTA metadata.
- `GET /admin/team-members`: daftar sumber/draft/published sesuai permission.
- `POST /admin/team-members/{id}/preview`: merender revision ID eksplisit untuk actor CMS berizin `cms.team_member.preview`; wajib session, resource-scope check, dan `Cache-Control: no-store`. Draft media hanya dapat dilihat melalui MediaDeliveryService Admin yang terotorisasi, berumur pendek, dan no-store; preview tidak menerbitkan URL media publik, storage key, atau tautan anonim/shareable.
- `POST /admin/team-members`: membuat profil dan revision draft.
- `PUT /admin/team-members/{id}/draft`: membuat/memperbarui draft dengan `expectedRevisionId` dan optimistic concurrency.
- `POST /admin/team-members/{id}/publish`: memublikasikan revision setelah validasi field dan media.
- `POST /admin/team-members/{id}/unpublish`: menerima `expectedPublishedRevisionId`, mengubah status aggregate menjadi INACTIVE, dan menghentikan paparan publik tanpa menghapus published pointer/histori.
- `POST /admin/team-members/{id}/archive`: menerima alasan dan expected version, mengubah status menjadi ARCHIVED tanpa menghapus revision/audit; status ARCHIVED terminal pada V1.
- `PUT /admin/team-members/order`: menyimpan `sortOrder` pada aggregate secara tervalidasi dan idempoten; tidak membuat revision konten.

Semua endpoint Admin memerlukan session dan permission eksplisit. Public endpoint hanya mengembalikan published snapshot; tidak pernah mengembalikan draft, private phone, data staf internal, audit metadata, atau storage key.

### 7. Keamanan, privasi, dan konten

- Hanya data profesional yang memang disetujui untuk publikasi boleh masuk published snapshot.
- Jangan memasukkan NIK, alamat rumah, tanggal lahir, nomor telepon pribadi, data kesehatan, kontak darurat, dokumen identitas, atau informasi sensitif lain.
- Klaim APGI/asosiasi, sertifikasi, gelar, jabatan akademik, pengalaman, trip count, rating, dan review harus diperiksa Admin sebelum publikasi.
- Rating/review V1 adalah editorial/manual. Tidak ada review submission pelanggan, verifikasi transaksi, moderasi review, atau perhitungan rating otomatis.
- Rich text dibatasi pada format aman yang di-allowlist; sanitasi saat penyimpanan/rendering; tidak menerima script, embed arbitrer, atau HTML bebas.
- Foto memakai pipeline upload quarantine, validasi MIME/ukuran, scanner, CLEAN state, dan public delivery revision-bound dari SG-008.
- Slug unik dan aman; output memakai encoding; filter/search tidak boleh membocorkan draft.
- Unpublish/arsip menghapus paparan publik dan memicu cache invalidation, tetapi tidak menghapus histori audit/revision yang masih direferensikan.

### 8. Acceptance criteria V1

1. Pengunjung dapat melihat daftar profil published dan memfilter kategori yang memiliki profil.
2. Pengunjung dapat membuka detail profil berdasarkan slug.
3. Field opsional kosong disembunyikan; klaim/statistik tidak dibuat otomatis.
4. Admin dapat membuat, mengubah, mengurutkan, publish, unpublish, dan archive profil melalui Admin Dashboard sesuai permission.
5. Draft tidak dapat diakses melalui endpoint publik atau cache publik.
6. Foto hanya tampil jika MediaAsset CLEAN, PUBLIC, purpose CMS_CONTENT, dan terikat pada TeamMemberProfileRevision published yang ditunjuk published pointer dari profil ACTIVE. URL delivery tidak boleh diterbitkan untuk draft, inactive, archived, atau revision superseded.
7. CTA menggunakan nomor resmi NUN dan pesan khas NUN yang menyebut nama profil aktif saja; `roleLabel` tidak dimasukkan ke pesan WhatsApp.
8. CTA hanya membuka WhatsApp; tidak membuat booking, request record, capacity allocation, payment, atau assignment.
9. Profil publik tidak mengungkap data pribadi dan tidak menciptakan akun/role Identity.
10. CrewProfile/DepartureCrewRosterEntry tetap menjadi sumber data roster operasional dan tidak digabung dengan katalog profil publik.
11. Perubahan publish/unpublish, pengurutan, dan pengelolaan profil tercatat audit dan aman terhadap concurrent edit. Reorder menginvalidasi cache direktori; publish/unpublish/archive menginvalidasi cache direktori dan detail terkait. Perubahan SiteConfiguration yang mengganti nomor WhatsApp resmi juga menginvalidasi cache detail profil karena CTA bergantung pada published SiteConfigurationRevision.
12. Preview revision hanya tersedia untuk actor terautentikasi dengan permission preview dan selalu `no-store`; draft tidak boleh masuk CDN/public cache atau menghasilkan public media URL.
13. Cache publik menggunakan revision TeamMemberProfile yang dipublikasikan serta versi direktori untuk hasil list; cache detail juga memperhitungkan revision SiteConfiguration yang memasok kontak CTA. Publish/unpublish/archive/reorder dan publish SiteConfiguration mengirim Outbox event untuk invalidasi idempoten; unpublish/archive harus menghasilkan 404 setelah invalidasi, bukan menyajikan cache lama.
14. Test meliputi permission deny, draft isolation, media rejection, slug collision, XSS/rich-text sanitization, invalid WhatsApp configuration, URL encoding, dan tidak adanya efek samping Booking.
15. TEAM_DIRECTORY title/intro/teamSummary berasal dari published CMS PageRevision, sedangkan GET /public/team-members hanya mengembalikan profile cards; kedua published sources tidak saling mengubah.

### 9. Di luar V1

- Rating dan review yang dikirim pelanggan.
- Statistik trip/review otomatis dari Booking atau Departure.
- Kalender ketersediaan guide, shift, absensi, atau pengelolaan SDM.
- Booking/request guide di dalam Core, pemilihan guide sebagai resource capacity, assignment otomatis, dan komisi.
- Chat internal, WhatsApp API automation, delivery/read receipt, atau notifikasi otomatis.
- Verifikasi sertifikasi melalui integrasi pihak ketiga.
- Portal akun publik bagi guide untuk mengelola profil sendiri.

### 10. Dependensi dan status implementasi

Modul memerlukan perubahan lintas Product, Domain, Database, API, CMS Application, Authorization, Media, Frontend integration, Testing, dan Readiness. Schema `main` kini memiliki aggregate profil publik berversi `TeamMemberProfile` yang terpisah dari CrewProfile operasional setelah PR #137 di-merge. Karena itu:
- Jangan menyimpan profil publik langsung ke CrewProfile hanya demi menghindari migration.
- Jangan membuat asumsi bahwa Page CMS generic otomatis memenuhi kebutuhan profil terstruktur, filter, urutan, dan revision lifecycle.
- Migration additive dan Prisma model TeamMemberProfile telah berada pada `main` melalui PR #137; CI harus membuktikan schema, FK, trigger, dan SQL behavior pada exact HEAD.
- Runtime Admin/Public, revision lifecycle, preview, asosiasi media, public delivery gate, cache invalidation event, permission catalog, audit, dan CMS Page `TEAM_DIRECTORY` backend telah tersedia pada `main` setelah PR #137 di-merge. Sisa acceptance mencakup role mapping deployment yang diverifikasi, UI Admin/website, E2E upload-to-public-delivery, serta bukti provider/staging. PR tidak boleh dinyatakan selesai hanya berdasarkan unit test, PostgreSQL lifecycle integration, dan SQL behavior assertions.

## Context and provenance migrated from Spesifikasi Modul Profil Tim dan Pemandu — V1

<!-- consolidated-preamble: docs/implementation/team-guide-profile-specification.md -->

# Spesifikasi Modul Profil Tim dan Pemandu — V1

> Status: tambahan scope V1 yang disetujui Owner untuk ZiroCraft Core / NUN ADVENTURE pada 10 Desember 2026. Pada `main` setelah PR #137 di-merge sudah tersedia schema/migration additive, TeamMemberProfile service dan endpoint Admin/Public, validasi revision, asosiasi media, publish lifecycle, public safe-media delivery, serta cache invalidation event. Preview metadata dan endpoint streaming binary safe variant yang tetap terikat session/permission Admin sudah ditambahkan. Kontrak adapter storage untuk streaming exact derived object version sudah ditetapkan, tetapi bukti provider/staging belum tersedia. UI dan E2E upload-to-public-delivery masih harus dituntaskan. Tidak mengubah keputusan operasional bahwa roster penugasan kru per Departure tetap sederhana dan koordinasinya dilakukan di luar Core.
