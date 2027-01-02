# Spesifikasi Frontend ZiroCraft Adventure Travel Platform

> Dokumen ini menetapkan kontrak integrasi frontend V1 untuk ruang kerja `apps/frontend` di monorepo ZiroCraft Adventure Travel Platform. Spesifikasi ini memisahkan pengalaman UI, perilaku pengguna API dan batasan peramban dari kontrak API/domain/keamanan yang dimiliki dokumen domain terkait. Status implementasi frontend/backend, SHA persis, pengujian/CI, dan bukti lingkungan hanya dicatat pada tracker `ImplementationProgress.md`.
>
> Arah presentasi website NUN ADVENTURE adalah **Premium Adventure Editorial**: charcoal/black-white, forest green, gold, dan warm neutral; serif untuk judul dan sans-serif untuk UI. Hindari terracotta, gradient, dan desain yang didominasi kartu generik bersudut membulat. Ini arah visual, bukan token atau spesifikasi layout. NUN ADVENTURE adalah identitas produk; ZiroCraft hanya tampil sebagai watermark/identitas teknologi secara halus. Referensi pengalaman pengguna TigaDewa Adventure tidak menggantikan identitas, suara, atau konten NUN. Konten editorial publik yang perlu dikelola berasal dari sumber daya CMS yang telah dipublikasikan; produk, paket, itinerary, dan data perjalanan menggunakan sumber terkelola pada Catalog/API terkait. Frontend tidak menanam salinan konten operasional atau editorial sebagai sumber kebenaran.

## 1. Otoritas dan cakupan

Dokumen ini tunduk pada:

- [Desain checkout dan identitas peserta V1](../runtime/RuntimeOperations.md)
- [Kontrak Input NIK dan Perlindungan Identitas](../security/SecuritySpecification.md)
- [Desain pengelolaan media V1](../security/SecuritySpecification.md)
- [Kontrak API Booking/Payment](../api/APIContracts.md)
- [Kontrak API CMS/Catalog](../api/APIContracts.md)
- [Matriks Otorisasi Backend](../security/SecuritySpecification.md)
- [Spesifikasi Pengujian Backend](../testing/TestingAndRelease.md)

Kontrak API menjadi sumber kebenaran untuk route, DTO, permission, dan error code. UI tidak boleh mengarang endpoint atau aturan bisnis sisi client yang bertentangan dengan kontrak tersebut.

## 2. Prinsip frontend bersama

- Pengalaman merek dan pemesanan pelanggan tetap berlangsung melalui situs resmi NUN. Jangan mengarahkan pelanggan ke payment link terpisah atau tautan pengisian data peserta.
- Halaman publik tidak menampilkan tombol login. Area Admin memakai entry point terpisah dan tidak mengubah halaman publik menjadi portal pelanggan.
- Kategori produk publik memakai nama resmi Open Trip, Private Trip, Camping, dan One Day Trip. Kategori/label produk berasal dari sumber Catalog terkelola; `Tektok`/`Tek Tok` bukan kategori produk.
- Perlakukan respons server sebagai sumber kebenaran untuk harga, kapasitas, kelayakan, status unggahan, status pembayaran, status publikasi, dan permission.
- Jangan menyimpan PII peserta, NIK, file identitas, catatan kesehatan, target unggahan bertanda tangan, konteks kredensial, atau signed read URL pada localStorage, sessionStorage, analitik, log peramban, maupun payload pelaporan error.
- Simpan kredensial konteks checkout anonim dan cookie `PublicBookingAccessGrant` hanya pada cookie Secure/HttpOnly yang diterbitkan server. JavaScript tidak boleh membaca atau menyalin kredensial tersebut.
- Semua mutasi cookie-capability V1 mengirim `X-CSRF-Token` terikat pada capability utama yang mengotorisasi permintaan, serta kredensial dan exact Origin/Referer. Open Trip dan Private Trip katalog memakai `POST /public/checkout/contexts` sebagai bootstrap yang hanya memeriksa origin dan `POST /public/bookings` memakai token yang terikat pada konteks checkout/Booking grant. Tidak ada Request grant, Offer kriteria penerimaan, atau `/public/private-trip-permintaans` route pada alur pelanggan V1; detail tersebut hanya menjadi referensi untuk fitur warisan/tertunda di bagian 3.7. Token V1 disimpan hanya di memori dan tidak boleh berada di URL, penyimpanan permanen, analitik, log, atau pelaporan kesalahan. Token/capability dari resource lain tidak boleh dipakai.
- Jangan mengirim purpose, visibility, owner, scan status, object key, storage provider, atau scanner result sebagai input client yang dianggap otoritatif.
- Pertahankan ID slot/resource stabil dari server ketika kartu atau baris diurutkan ulang.
- Gunakan label aksesibel, navigasi keyboard, pengelolaan fokus, error validasi yang diumumkan, dukungan reduced-motion, serta state memuat/nonaktif yang jelas.
- Jangan menampilkan keberhasilan sebelum server mengonfirmasikannya. Scan unggahan yang masih pending, verifikasi pembayaran yang masih pending, dan konfirmasi Booking merupakan state yang berbeda.

### 2.1 Ruang Kerja Katalog Produk Admin

Pengelolaan TravelProduct dan PricePackage dilakukan melalui Catalog/Pricing ruang kerja di dalam satu Admin Dashboard, bukan melalui CMS Page editor. Workspace mengelola data bisnis terstruktur; tidak memberikan Owner/Admin kemampuan mengubah layout, struktur komponen, urutan elemen website, warna, typography, spacing, responsive behavior, animasi, atau design system frontend.

Pola pengalaman yang digunakan adalah **Ruang Kerja Produk** yang berorientasi pada pekerjaan, bukan satu form panjang atau wizard linear sebagai satu-satunya cara mengedit:

- **Daftar/akses produk:** tampilkan produk yang dapat dicari dan difilter, dengan identitas, status publikasi, status draf, dan ringkasan kelengkapan yang berasal dari data server. Aksi utama adalah membuka ruang kerja produk yang dipilih.
- **Ringkasan produk:** tampilkan ringkasan identitas produk, status draf/terbit, dan kelompok area pengelolaan. Navigasi bagian tetap terlihat agar Admin dapat berpindah langsung tanpa harus menyelesaikan langkah sebelumnya.
- **Bagian kontekstual:** kelompokkan konten produk, media, paket, perjalanan/itinerary, Meeting Point, Add-on, persyaratan, keselamatan, dan SEO pada bagian yang sesuai kepemilikan Catalog/Pricing. Tampilkan detail lanjutan secara penampilan bertahap sesuai kebutuhan; jangan membanjiri satu layar dengan semua field.
- **Ruang Kerja Paket:** tampilkan Package A/B/C sebagai item/panel terpisah dengan status aktif/nonaktif dan ringkasan. Admin mengaktifkan paket yang memang ditawarkan; detail paket baru ditampilkan ketika panelnya dibuka. Paket nonaktif tidak ditampilkan sebagai pilihan yang dapat dipesan pada tampilan publik. Status aktivasi tidak boleh menghapus histori atau snapshot terdahulu.
- **Rincian paket:** kelompokkan nama/deskripsi/ketentuan, tier harga, inclusions, exclusions, kelayakan Meeting Point, dan kelayakan Add-on sesuai kontrak domain. Inclusions dan exclusions adalah daftar terurut independen milik masing-masing paket. Daftar berulang menggunakan penyunting item ringkas dengan tambah/ubah/hapus/urutkan ulang dan validasi per item; bukan tabel lebar yang memaksa banyak kolom.
- **Penyuntingan konten:** gunakan kontrol input sesuai tipe data (teks, teks kaya yang dibatasi bila diizinkan template, nominal integer Rupiah tanpa desimal, tanggal, pilihan, media picker, dan daftar terstruktur). Penyuntingan langsung/kontekstual boleh dipakai untuk perubahan sederhana bila state dan validasi tetap jelas. Jangan memaksakan penyuntingan langsung untuk field kompleks atau transaksi berisiko.
- **Draf, pratinjau, terbitkan:** simpan perubahan sebagai draft sesuai kontrak kendali perubahan bersamaan/revisi. Pratinjau harus menampilkan revisi yang tepat menggunakan tampilan frontend publik yang sebenarnya, tanpa membuka draft ke publik. Publikasi hanya tersedia setelah validasi server berhasil dan mengikuti izin/step-up yang ditetapkan kontrak API dan Security.
- **Review sebelum publish:** sediakan aksi/tombol `Review` yang membuka pratinjau halaman penuh produk dari revisi draf tersimpan yang paling baru, bukan ringkasan checklist atau halaman laporan Admin. Setelah pengguna memeriksa halaman tersebut, sediakan konfirmasi peninjauan secara eksplisit yang memanggil `POST /admin/catalog/travel-products/{productId}/review` dengan `revisionId` dan `Idempotency-Key`; sekadar membuka Preview tidak mencatat Review. Tampilkan menggunakan komponen, layout, urutan konten, tipografi, media, dan presentasi halaman detail produk publik yang sama dengan yang dilihat peserta; halaman dapat digulir dari awal sampai akhir untuk dibaca dan diperiksa. Review tidak mengubah draft, tidak memublikasikan, tidak membuka draft melalui endpoint/cache publik, dan tidak menghasilkan tautan pratinjau publik/dapat dibagikan. Pengguna dapat kembali ke Ruang Kerja Produk untuk mengedit.
- **Peninjauan responsif tanpa pemilih perangkat:** jangan menambahkan sakelar/pilihan Pratinjau Desktop dan Pratinjau Mobile. Review mengikuti area tampilan/perangkat yang sedang digunakan dan memakai perilaku presentasi yang sudah ditetapkan frontend. Pada mobile, wajib menggunakan pola navigasi dan komposisi Header mobile tersendiri sesuai §13.5.1—bukan bilah navigasi desktop yang diperkecil, hamburger, atau drawer hamburger.
- **Bukti peninjauan:** backend mencatat reviewer dan waktu pada `travel_product_revision_reviews` secara append-only. UI menampilkan status peninjauan untuk revisi aktif dan tidak boleh menganggap status peninjauan revisi lama berlaku untuk draf baru.
- **Keterikatan revisi:** Peninjauan harus menunjukkan revisi draf yang jelas/tepat. Setiap perubahan draf setelah Review membatalkan status review terhadap revisi sebelumnya; Publikasi hanya boleh menerbitkan revisi draf terbaru yang telah diperiksa dan tetap menjalankan validasi server serta izin/step-up. Draft yang belum tersimpan tidak boleh diam-diam dianggap sudah direview.
- **Status dan pemulihan:** tampilkan status berubah/menyimpan/tersimpan/gagal/konflik secara jelas; pertahankan input yang aman saat kegagalan jaringan; percobaan ulang mutasi menggunakan Idempotency-Key yang sama hanya untuk muatan data logis yang sama. Jangan menampilkan status tersimpan/terbit sebelum server mengonfirmasi.
- **Aksesibilitas dan efisiensi:** navigasi keyboard, label dan status fokus yang jelas, kontrol pengurutan ulang yang dapat diakses tanpa seret dan lepas, validasi inline yang terkait dengan item, dan tata letak yang tetap mudah digunakan pada area tampilan Admin yang didukung.

Workspace boleh memakai tab, navigasi samping, panel yang dapat dibuka/tutup, kartu ringkasan, atau panel detail sesuai hasil penerapan tampilan. Pola tersebut hanya mengatur navigasi dan pengeditan data; tidak menjadi pembuat halaman dan tidak mengubah layout website publik. API route, DTO, permission, siklus hidup, dan keberadaan runtime tetap mengikuti [Kontrak API](../api/APIContracts.md); spesifikasi UX ini tidak membuktikan endpoint atau layar sudah diimplementasikan.

## 3. Alur Checkout Publik

> **Cakupan NUN V1:** Open Trip dan Private Trip katalog publik memakai checkout Booking standar dengan target Departure dan paket publik. Jalur PrivateTripRequest/Offer dan route dengan cakupan permintaan di bawah merupakan warisan/ditunda; jangan tampilkan sebagai alur publik V1. Konsultasi tujuan khusus diarahkan ke kanal resmi NUN di luar sistem. Formulir custom Private Trip publik tidak disediakan; kebutuhan destinasi di luar katalog dibahas langsung melalui kanal resmi NUN di luar sistem.

### 3.1 Masuk dan membuat konteks checkout

1. Pelanggan memilih Departure dari produk Open Trip atau Private Trip katalog publik yang memenuhi syarat.
2. Website menampilkan jumlah peserta otoritatif dan rincian checkout yang diwajibkan.
3. Untuk Open Trip maupun Private Trip katalog publik, frontend memanggil `POST /public/checkout/contexts` sebagai bootstrap yang hanya memeriksa origin dengan satu target `departureId` dan jumlah peserta; tidak ada Request grant atau Offer kriteria penerimaan pada V1.
4. Server menetapkan cookie konteks checkout yang dilindungi dan mengembalikan identifier konteks/slot yang tidak mudah ditebak serta `csrfToken` no-store yang terikat pada cookie context.
5. Frontend menyimpan ID slot hanya pada status checkout dalam memori dan menghubungkan setiap kartu formulir ke slot tersebut. Pengurutan ulang kartu tidak boleh mengubah keterikatan.
6. Jika target atau jumlah peserta berubah, buang context lama melalui siklus hidup yang didokumentasikan dan buat context baru. Jangan mengubah target/jumlah context lama hanya di sisi client.

#### 3.1.1 Akses Booking setelah checkout

- Setelah `POST /public/bookings` berhasil, server menerbitkan cookie `PublicBookingAccessGrant` melalui `Set-Cookie`. Browser mengirim cookie otomatis pada permintaan dengan kredensial yang diizinkan. Penerimaan Private Trip Offer adalah legacy/deferred dan bukan jalur checkout V1.
- Cookie bersifat khusus host, Secure, HttpOnly, SameSite=Lax, dan dibatasi path untuk satu Booking. JavaScript tidak membaca, menyimpan, menyalin, atau mengirim nilai cookie secara manual.
- `bookingReference` hanya penunjuk; frontend tidak boleh menganggap referensi sebagai kredensial.
- Halaman ringkasan Booking dan instruksi/status pembayaran Midtrans hanya dapat diakses dengan cookie grant yang valid. NUN V1 tidak menyediakan upload bukti pembayaran pelanggan atau PaymentSubmission; kemampuan tersebut tidak boleh ditampilkan pada frontend. Jangan menampilkan PII lengkap peserta kepada Booker.
- Jika respons checkout hilang, frontend boleh mengulang permintaan dengan Idempotency-Key dan payload yang sama selama cookie konteks checkout masih valid; backend dapat menerbitkan ulang cookie tanpa membuat Booking kedua.
- Jika cookie hilang/kedaluwarsa, tampilkan instruksi untuk menghubungi kanal resmi NUN. Jangan membuat OTP, magic link, password, atau alur pemulihan publik.

#### 3.1.2 Instruksi dan pembayaran Midtrans

- Setelah `POST /public/bookings` berhasil, simpan `meta.csrfToken` dalam memori untuk permintaan mutasi Booking berikutnya; token terikat pada HttpOnly `PublicBookingAccessGrant` dan tidak boleh ditaruh di URL/localStorage.
- Ambil status/instruksi melalui `GET /public/bookings/{bookingReference}/payment-instructions` dengan `credentials: include`. Endpoint hanya mengembalikan data aman dan `snapToken` bila attempt masih `PENDING`; `meta.csrfToken` diterbitkan ulang dan disimpan dalam memori agar POST dapat dilanjutkan setelah refresh.
- Buat attempt melalui `POST /public/bookings/{bookingReference}/payment-attempts` dengan `Idempotency-Key`, `X-CSRF-Token`, allowed Origin, dan `paymentStage` yang ditawarkan server (`FULL`, `DEPOSIT`, atau `BALANCE`). Nominal, currency, kelayakan stage, dan saldo peserta selalu dihitung backend; frontend tidak mengirim nominal otoritatif.
- Muat Midtrans Snap.js hanya dari host resmi yang sesuai `NEXT_PUBLIC_MIDTRANS_ENVIRONMENT` (`app.sandbox.midtrans.com` atau `app.midtrans.com`) dan gunakan hanya `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` serta `snapToken` yang dikembalikan server. Jangan menerima URL script dari input CMS/user. Server Key dan Signature Secret Key tidak boleh masuk bundle, browser storage, telemetry, atau log.
- Workspace Admin Pembayaran `/dashboard/payments` menampilkan PaymentAttempt yang memiliki sinyal provider/exception yang relevan, dengan projection non-PII, pencarian, filter status, dan pagination. Daftar default tidak menampilkan Snap-only `PENDING`/`FAILED`/`CANCELLED` tanpa provider status provider yang nyata atau provider transaction reference (termasuk sentinel internal MIDTRANS_STATUS_NOT_FOUND/MIDTRANS_STATUS_NOT_SELECTED), maupun `CREATING` yang masih baru; `UNKNOWN` dan `CREATING` yang stale tetap terlihat. Pencarian Booking/order reference dapat membuka attempt tersembunyi untuk investigasi ketika peserta menghubungi NUN. Checkout/biodata tanpa attempt dan Snap token yang belum menghasilkan sinyal provider tidak memenuhi daftar default. Pada setiap halaman hasil, UI memisahkan transaksi ke empat kelompok: `SETTLED` (berhasil diverifikasi), `CREATING/PENDING/UNKNOWN` (dalam proses/perlu pemeriksaan), `FAILED/EXPIRED/CANCELLED/DENIED` (tidak berhasil), serta `EXCEPTION/LATE_SUCCESS` (pengecualian). Jumlah pada header kelompok adalah jumlah dalam halaman/filter saat ini, bukan total seluruh database. Rekonsiliasi mewajibkan alasan 8–500 karakter; UI mengirim POST reconcile dengan CSRF dan Idempotency-Key baru, lalu memuat ulang hasil server. UI tidak menerima input nominal, mengubah status manual, atau menganggap respons browser sebagai bukti dana. Kelompok ini tidak mengubah aturan visibilitas Booking operasional: hanya Booking dengan pembayaran awal DP 50% atau FULL 100% yang sudah diverifikasi backend yang muncul pada workspace Booking.
- Bagian fakta pembayaran pada `/dashboard/payments` dirender terpisah menurut grant pengguna: transaction list/detail hanya untuk `payment.transaction.read`, obligation summary hanya untuk `payment.obligation.read`, dan participant allocation hanya untuk `payment.allocation.read`. Obligation lookup menerima ID, allocation lookup menerima Booking ID; transaksi memakai pagination. UI hanya menampilkan Booking reference dan opaque participant reference, tidak meminta atau menampilkan nama/NIK peserta. Pembukaan detail tidak memicu reconcile, mark-as-paid, adjustment, atau perubahan ledger.
- Setelah Snap ditutup/selesai, callback JavaScript pelanggan hanya sinyal UI, bukan bukti pembayaran. Refresh status dari endpoint server; tampilkan `CONFIRMED` hanya setelah backend mengakui PaymentTransaction terverifikasi. Booking DP dapat `CONFIRMED` dengan PaymentObligation `PARTIALLY_PAID`.
- Attempt `PENDING` atau `UNKNOWN` tidak boleh memunculkan tombol pembayaran kedua. Untuk `UNKNOWN`, tampilkan status menunggu rekonsiliasi dan jangan membuat attempt baru. Retry hanya setelah status attempt terminal yang diakui; gunakan Idempotency-Key baru.
- Tampilkan `providerExpiresAt` hanya bila dikembalikan server. `balanceDeadlinePassed` bukan expiry provider; ketika tenggat bisnis BALANCE terlewati, jangan menawarkan attempt BALANCE baru. Tidak ada countdown lokal atau TTL yang dikarang.
- Halaman `/booking/{reference}` menampilkan ringkasan Trip, Departure, Meeting Point/itinerary snapshot, dan status pembayaran tanpa PII. Data dibaca melalui `GET /public/bookings/{bookingReference}/summary` serta payment instructions; keduanya memerlukan cookie `PublicBookingAccessGrant` untuk Booking tersebut. Reference saja tidak memberi akses. Route `check-order` tidak melakukan pencarian publik berdasarkan reference; NUN V1 tidak menyediakan portal peserta publik.

### 3.2 Form Booker

Kumpulkan nama lengkap sesuai KTP, nomor WhatsApp, dan email. Tampilkan panduan format serta validasi langsung, tetapi kirim nilai kanonis sesuai kontrak API. Booker adalah orang yang melakukan pemesanan; jangan menggabungkan field Booker ke record peserta.

### 3.3 Form peserta

Tampilkan satu bagian formulir terpisah untuk setiap slot peserta. Kumpulkan seluruh field wajib sebelum pengiriman:

- Nama lengkap sesuai KTP.
- Tanggal lahir (format tampilan Indonesia DD/MM/YYYY; format tanggal API mengikuti kontrak).
- NIK sebagai input teks, bukan input angka; pertahankan angka nol di depan dan cegah notasi ilmiah.
- Pilihan gender ditampilkan sebagai `Laki-laki` dan `Perempuan`, lalu dikirim sebagai `MALE` dan `FEMALE`.
- Formulir Booking selalu menampilkan field alamat peserta. Field ini opsional atau wajib berdasarkan `participantRequirements.registeredAddressRequired` pada published Trip snapshot. Jika aktif, peserta wajib mengisi alamat; jika nonaktif, peserta boleh mengosongkannya. `hikingBookingCode` opsional dan tidak menjadi blocker checkout. WhatsApp/email Booker dikumpulkan secara terpisah.
- Nama, hubungan, dan nomor telepon kontak darurat.
- Catatan kesehatan/alergi opsional sesuai kontrak kanonis.

Tampilkan kebijakan WNI-only dan batas usia minimal 17 tahun sebelum pengiriman akhir. Pada pemeriksaan akhir, tampilkan pernyataan immutable `NUN_WNI_GROUP_DATA_V1`: “Saya menyatakan bahwa seluruh peserta yang saya daftarkan adalah Warga Negara Indonesia (WNI), bahwa data peserta yang saya masukkan telah diperoleh dan diisi secara benar untuk keperluan pemesanan dan pengurusan perizinan perjalanan, serta saya telah membaca Privacy Notice NUN ADVENTURE versi yang ditampilkan pada checkout.” Booker harus menyetujui secara eksplisit; jangan menambahkan pemilih kewarganegaraan, field paspor, alur wali/minor, atau konfirmasi mandiri peserta. Jangan menyebut NIK/KTP sebagai verifikasi kewarganegaraan otomatis.

### 3.4 Input NIK tanpa unggahan KTP

- Sediakan input NIK sebagai teks untuk setiap peserta; jangan gunakan input numerik yang mengubah angka nol di depan atau notasi ilmiah.
- Validasi format 16 digit di frontend untuk umpan balik awal dan ulangi validasi otoritatif di backend.
- Tidak ada kontrol unggah, preview, upload intent, temporary object, scanner, status CLEAN, atau pemanggilan Restricted Evidence untuk KTP.
- Masking NIK pada tampilan setelah disimpan; jangan menampilkan nilai penuh kecuali melalui alur permission PII yang memang diperlukan.
- NUN V1 menggunakan Midtrans untuk pembayaran pelanggan. Tidak ada kontrol unggah bukti transfer, PAYMENT_PROOF upload intent, scan, atau PaymentSubmission pada checkout maupun halaman pembayaran pelanggan. Tampilkan instruksi dan status pembayaran yang dikembalikan server.

### 3.5 Booker pernyataan persetujuan dan pemeriksaan akhir

- Tampilkan teks dan versi pernyataan Booker kanonis `NUN_WNI_GROUP_DATA_V1` sesuai kontrak produk/API; versi ini mengikat teks pernyataan WNI dan Privacy Notice yang ditampilkan.
- Wajibkan tindakan persetujuan eksplisit sebelum pengiriman.
- Jangan meminta setiap peserta melakukan konfirmasi sendiri.
- Kartu katalog menampilkan harga mulai dari Paket A (`price_packages.base_amount`); jangan memakai biaya tambahan Meeting Point atau Add-on sebagai harga mulai. Harga aktual pada checkout berasal dari paket dan Meeting Point yang dipilih, ditambah Add-on hanya bila dipilih.
- Tampilkan pemeriksaan akhir jumlah peserta, ringkasan non-sensitif, paket dan Meeting Point yang dipilih, Add-on hanya bila dipilih, serta harga estimasi yang dihitung ulang server saat Booking dibuat. Pilihan tanpa Add-on harus ditampilkan sebagai tidak ada tambahan Add-on, bukan dianggap pilihan belum lengkap. Untuk Add-on per peserta, Booker memasukkan jumlah peserta yang membutuhkan layanan (tanpa pemilihan nama peserta); per Booking hanya satu pilihan; per unit/per guide memakai kontrol kuantitas dengan batas Admin. Tampilkan batas dan subtotal secara jelas, tetapi server tetap menjadi sumber harga final. Hindari menampilkan NIK lengkap, alamat lengkap, atau catatan kesehatan pada layar pemeriksaan.
- Frontend mengirim `bookerAttestationVersion: "NUN_WNI_GROUP_DATA_V1"` setelah tindakan persetujuan eksplisit. Frontend tidak membuat timestamp atau mengganti/mengarang nilai versi.

### 3.6 Pengiriman Open Trip

- Kirim satu `POST /public/bookings` dengan Idempotency-Key dan `X-CSRF-Token` yang sesuai cookie authority, jumlah peserta tepat, `checkoutParticipantSlotId` untuk setiap peserta, data Booker, data peserta, `bookerAttestationVersion: "NUN_WNI_GROUP_DATA_V1"`, dan rencana pembayaran sesuai kontrak API. Tidak ada upload intent atau file KTP dalam payload checkout.
- Cegah pengiriman ganda yang tidak disengaja saat permintaan berjalan, tetapi tetap andalkan idempotency server untuk retry/reload.
- Jika respons tidak diterima, ulangi dengan idempotency key, muatan data logis, cookie authority, dan `X-CSRF-Token` yang sama; jangan membuat key baru untuk pengiriman yang hasilnya belum diketahui.
- CTA pada detail produk membuka `/checkout?product={slug}&package={pricePackageId}`; checkout memuat Departure yang tersedia, tier, Meeting Point, Add-on eligible, dan pilihan DP/FULL dari data publik. Setelah Booking berhasil, arahkan ke `/booking/{bookingReference}`; halaman tersebut hanya menampilkan ringkasan pembayaran non-PII dan tetap mensyaratkan cookie access grant.
- Pada halaman Booker, tampilkan status checkout/Booking `PENDING_PAYMENT` sampai server menyatakan status lain. Status ini hanya untuk pelanggan yang memegang `PublicBookingAccessGrant`; **status tersebut tidak berarti Booking sudah masuk workspace operasional Admin**. Checkout berhasil tidak berarti Booking otomatis CONFIRMED. Workspace Booking operasional Admin tidak menampilkan Booking yang belum pernah dikonfirmasi melalui pembayaran awal terverifikasi.

### 3.7 Private Trip Offer (warisan/ditunda)

> Legacy/deferred only. Tidak ada layar penerimaan Offer, Request, atau navigasi pelanggan terkait pada NUN ADVENTURE V1. Private Trip katalog publik menggunakan halaman detail produk, pemilihan Departure + PricePackage tier, dan checkout Booking standar. Jangan membangun atau mengaktifkan endpoint penerimaan Offer sebagai bagian dari V1.

## 4. Alur Pembayaran

- Pembayaran tetap berlangsung dalam pengalaman Booking pada website NUN.
- Tampilkan instruksi pembayaran hanya berdasarkan verified Booking access context dan respons server; jangan membuka konfigurasi rekening kepada pemanggil yang belum terverifikasi.
- Dukung dua rencana pembayaran yang ditetapkan [Aturan Bisnis](../business/BusinessRules.md) §12.2.5 tanpa membuat pilihan persentase atau nominal bebas. Tampilan pelanggan hanya menyajikan status dan nominal agregat Booking; buku besar alokasi internal per peserta tetap digunakan backend untuk bagian pembayaran, saldo, refund, dan status hangus, tetapi tidak diekspos sebagai status pembayaran individual kepada pelanggan.
- Tampilkan nominal tahap yang harus dibayar, jumlah agregat yang diterima/terverifikasi, saldo Booking, dan tanggal jatuh tempo hanya jika dikembalikan server. Jangan menampilkan atau menyimpulkan status pembayaran per peserta.
- Tampilkan siklus hidup Booking dan status PaymentObligation secara terpisah. Booking dapat berstatus `CONFIRMED` sementara PaymentObligation `PARTIALLY_PAID` sampai sisa saldo dilunasi sesuai tenggat bisnis [Aturan Bisnis](../business/BusinessRules.md) §12.2.9. `UNPAID`, `PARTIALLY_PAID`, dan `PAID` menjelaskan kewajiban agregat Booking, bukan peserta individual.
- Tampilkan hanya dua pilihan rencana pembayaran sesuai [Aturan Bisnis](../business/BusinessRules.md) §12.2.5. Tidak ada pemilih persentase DP. Kirim `paymentPlan` saja; jangan mengirim `depositPercentage` atau `depositAmount`. Tampilkan nominal tahap pembayaran dan sisa saldo hasil kalkulasi backend.
- Tampilkan `providerExpiresAt` hanya bila server mengembalikan masa berlaku Midtrans yang telah diverifikasi. Hitung mundur pada peramban hanya presentasi dan tidak dapat memperpanjang, menentukan, atau mengarang tenggat. Bila provider tidak memberikan expiry, jangan tampilkan penghitung waktu palsu. Expiry provider mengikuti [Operasional Runtime](../runtime/RuntimeOperations.md) `RuntimeOperations.md`, sedangkan tenggat bisnis pelunasan mengikuti [Aturan Bisnis](../business/BusinessRules.md) §12.2.9.
- Jika tenggat tercapai tanpa pembayaran tepat waktu yang terverifikasi, hentikan tampilan instruksi sebagai instruksi yang masih dapat dibayar, muat ulang status Booking/pembayaran dari API, dan tampilkan status kedaluwarsa dengan arahan mulai ulang/menghubungi dukungan. Jangan membuat instruksi baru, mengambil kapasitas kembali, atau mengaktifkan ulang Booking kedaluwarsa dari peramban.
- Saat tenggat lewat, muat ulang state instruksi pembayaran/Booking. Tampilkan `bookingStatus=EXPIRED` tanpa instruksi aktif hanya jika server mengembalikannya; jangan menyimpulkan expiry secara lokal. Callback provider dapat diterima setelah tenggat yang terlihat di layar: tampilkan status rekonsiliasi/konfirmasi otoritatif dari backend dan jangan menyimpulkan keterlambatan hanya dari waktu webhook diterima. Timestamp transfer yang dimasukkan pelanggan bukan bukti otoritatif.
- Pembayaran pelanggan NUN V1 diproses melalui Midtrans; frontend tidak menyediakan upload bukti pembayaran atau PaymentSubmission.
- Bedakan instruksi pembayaran, status penyedia pembayaran, status PaymentObligation, konfirmasi Booking, dan PaymentException/rekonsiliasi. Receipt yang belum direkonsiliasi bukan pembayaran yang diakui dan tidak mengonfirmasi Booking.
- Tampilkan CONFIRMED hanya setelah backend melaporkan konfirmasi. Jangan menunggu atau membuat asumsi adanya pencatatan kehadiran Operations; peserta terkonfirmasi menjadi sumber model baca manifest melalui Booking dan CapacityAllocation. Tampilkan status Booking dan PaymentObligation sebagai dua nilai terpisah. Pada CMS Admin, hanya Booking yang pernah dikonfirmasi melalui pembayaran awal tervalidasi yang masuk workspace operasional; `PENDING_PAYMENT` tanpa pembayaran berhasil tidak ditampilkan dan tidak dihitung. Setelah konfirmasi, gunakan label pembayaran `DP Terbayar · Sisa Belum Lunas` untuk DP yang masih memiliki saldo dan `Lunas` untuk FULL/obligation yang telah lunas; jangan tampilkan `Pending Payment` sebagai baris Booking operasional.
- Jangan memperkenalkan pengalihan ke halaman pembayaran terkelola, tautan pembayaran eksternal, atau tautan pengisian data peserta.
- Refund peserta dan penjadwalan ulang tidak memakai portal peserta. Permintaan diterima melalui kanal resmi NUN dan dicatat Admin. UI Admin hanya menampilkan nominal refund hasil kalkulasi backend; Admin hanya dapat menyetujui nominal itu atau menolak, tanpa edit nominal. Kebijakan dan kelayakan refund/reschedule ditentukan [Aturan Bisnis](../business/BusinessRules.md) §12.2.6–§12.2.7.

### 4.1 Admin Refund workspace

- Workspace Admin tersedia pada `/dashboard/refunds` untuk akun yang memiliki `payment.refund.read`; aksi payout memerlukan `payment.refund.payout`, dan binary proof memerlukan permission terpisah `payment.refund.payout.proof.read`.
- Daftar menampilkan referensi Booking/peserta, requested_amount, approved_amount, status, dan waktu permintaan. Detail menampilkan riwayat payout attempt dan status upload/scan proof. Data dibaca dari API backend; tidak ada nilai/sample refund yang dibuat frontend.
- Saat Refund APPROVED, Admin dapat membuat payout attempt dengan nominal approved_amount yang ditampilkan read-only dan externalReference. Transfer dilakukan di luar sistem; UI tidak menghubungkan rekening, tidak mengirim transfer, dan tidak menganggap pembuatan attempt sebagai cash-out.
- Untuk attempt PENDING/UNKNOWN, Admin dapat mengunggah bukti transfer JPEG/PNG maksimal 10 MiB. Upload memakai capability URL/headers berumur pendek dari backend, lalu complete endpoint memverifikasi object; UI menunggu status scan CLEAN sebelum mengaktifkan konfirmasi SUCCEEDED. Bukti tetap REFUND_PROOF + RESTRICTED dan tidak pernah disajikan melalui URL publik.
- Konfirmasi SUCCEEDED mengirim amount dari intendedAmount, payoutReference, proofUploadIntentId, dan paidAt; amount tidak dapat diedit. FAILED membutuhkan failureCode/failureReason. UNKNOWN membutuhkan verificationReference eksternal sebelum dapat difinalisasi; UI menonaktifkan retry selama UNKNOWN. Setelah FAILED, UI mengizinkan attempt baru dan tetap menampilkan riwayat attempt lama.
- Semua aksi create/mark-unknown/complete/proof-read yang dilindungi melakukan fresh MFA step-up, mengirim CSRF dan Idempotency-Key sesuai kontrak, serta menampilkan state otoritatif backend. Jangan menyimpulkan payout sukses dari upload bukti, referensi yang diketik, atau perubahan UI lokal.

## 5. Penanganan Kesalahan dan Pemulihan Checkout

| Hasil API/domain                     | Perilaku UI                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Konteks kedaluwarsa/dicabut          | Jelaskan checkout kedaluwarsa; mulai ulang context dan masukkan kembali data wajib secara aman                                                             |
| Context/slot tidak cocok             | Hentikan pengiriman; jangan memetakan ulang data formulir peserta ke slot lain secara diam-diam                                                            |
| Kesalahan validasi peserta           | Hubungkan error field ke slot yang tepat; pertahankan state formulir non-sensitif di memori                                                                |
| Usia tidak memenuhi syarat           | Jelaskan aturan usia V1 tanpa membuka detail internal server                                                                                               |
| NIK tidak valid                      | Tampilkan validasi format 16 digit pada peserta yang tepat; jangan mengirim payload sampai diperbaiki                                                      |
| Dibatasi laju permintaannya          | Ikuti Retry-After bila diberikan; hindari retry agresif                                                                                                    |
| Kapasitas/harga berubah              | Muat ulang ketersediaan/penawaran harga yang menjadi acuan dan minta pelanggan meninjau perubahan                                                          |
| Konflik idempotency                  | Hentikan retry otomatis; tampilkan error dukungan yang dapat ditindaklanjuti                                                                               |
| Pembayaran menunggu verifikasi       | Tampilkan terkirim/menunggu, bukan lunas                                                                                                                   |
| Instruksi pembayaran kedaluwarsa     | Hentikan CTA pembayaran untuk instruksi itu; muat ulang status otoritatif dan tampilkan arahan kedaluwarsa/mulai ulang tanpa mengaktifkan Booking otomatis |
| Pembayaran provider terlambat/ambigu | Tampilkan state rekonsiliasi/dukungan dari server; jangan menampilkan lunas/confirmed hanya berdasarkan penghitung waktu pada peramban atau klaim transfer |
| Error server umum                    | Tampilkan referensi korelasi; jangan mengulang PII atau error provider mentah                                                                              |

Jangan menyimpan nilai formulir sensitif melewati restart peramban. Jika refresh menghilangkan data dalam memori, UI boleh memulai ulang konteks checkout; UI tidak boleh mengarang recovery token atau menyimpan konteks kredensial pada storage yang dapat dibaca JavaScript.

## 6. Integrasi alur CMS Direktori Tim dan Media

### 6.1 Website publik

- `/team` memanggil `GET /public/pages/{teamDirectorySlug}` untuk Page yang telah diterbitkan template `TEAM_DIRECTORY` (judul, pengantar, dan ringkasan tim editorial), dan `GET /public/team-members` secara terpisah untuk kartu profil berstatus ACTIVE/terbit, filter kategori, dan pagination. Respons daftar profil tidak mengulang judul/pengantar/ringkasan tim; kedua sumber memiliki siklus hidup cache/versi masing-masing. Jika halaman TEAM_DIRECTORY belum diterbitkan, halaman direktori menghasilkan 404 meskipun endpoint profil tetap merupakan sumber daya daftar yang terpisah.
- `/team/:slug` memanggil `GET /public/team-members/{slug}` dan hanya merender PublicTeamMemberDetail yang masuk daftar izin: snapshot yang telah diterbitkan, PublicMediaRef yang sah, dan `cta` dihitung oleh server. Frontend tidak menyusun nomor atau pesan WhatsApp sendiri. CTA WhatsApp dibentuk backend dari nomor pada SiteConfigurationRevision yang telah diterbitkan `PRIMARY`; frontend tidak menyusun nomor/pesan sendiri. Integrasi informasi sosial/email mengikuti kontrak SiteConfiguration pada [Kontrak API](../api/APIContracts.md) dan tidak boleh mengarang endpoint.
- Jika `cta` null, sembunyikan CTA tanpa pengganti otomatis ke nomor profil/staf. Jika profil unpublish/archive atau tidak ditemukan, render 404; jangan menampilkan salinan cache lama.
- Setelah publish/membatalkan publikasi/mengarsipkan/mengurutkan ulang atau perubahan kontak resmi SiteConfiguration, frontend mengikuti invalidasi/version dari server dan tidak menyimpan respons privat/kedaluwarsa lintas sesi.

### 6.2 Admin `/dashboard/team`

Alur dan endpoint pada subbagian ini adalah kontrak integrasi Team Directory. Repositori frontend mengimplementasikan UI Admin pada section `/dashboard/team` dan integrasi publik sesuai kriteria penerimaan [Pengujian dan Rilis](../testing/TestingAndRelease.md).

- Daftar, membuat, mengubah, mengurutkan ulang, menerbitkan, membatalkan publikasi, dan mengarsipkan memakai endpoint serta permission eksplisit pada kontrak API. Tindakan sembunyikan/nonaktifkan di UI hanya petunjuk tindakan pada antarmuka; backend tetap wajib menegakkan otorisasi.
- Draft disimpan sebagai revisi baru yang tidak dapat diubah dengan `expectedRevisionId`; konflik ditampilkan sebagai konflik perubahan bersamaan dan tidak boleh menimpa data tanpa pemberitahuan.
- Preview memanggil `POST /admin/team-members/{id}/preview` dengan `revisionId`; memerlukan `cms.team_member.preview`, sesi yang telah terautentikasi, dan tidak membuka pratinjau publik/dapat dibagikan. Response `no-store`; UI tidak boleh memasukkan preview ke cache kueri publik. Foto draft hanya dirender melalui referensi pratinjau media Admin yang telah diotorisasi berumur pendek; jangan menggunakan URL penyajian publik, kunci penyimpanan, atau URL bucket.
- Media dipilih dari Pustaka Media CMS dengan cakupan `CMS_CONTENT`; hanya aset berstatus CLEAN dapat dihubungkan. Aset PRIVATE dapat tetap pada draf, tetapi publikasi memerlukan PUBLIC. Tampilkan status dan validasi dari server; jangan menerima kunci penyimpanan/URL dari user.
- `roleLabel`, statistik, kredensials, alt text, caption, dan urutan galeri adalah konten editorial yang ditinjau Admin; UI tidak menyatakan kredensials terverifikasi oleh platform.

### 6.3 Perilaku konsumen dan pemindahan media

- Route, DTO, permission, response envelope, dan error mengikuti bagian CMS/Catalog pada [Kontrak API](../api/APIContracts.md); frontend tidak membuat endpoint atau menebak bentuk response.
- Harga, paket, Meeting Point, Add-on, inclusion, dan itinerary pada rincian produk publik harus dirender dari snapshot TravelProductRevision yang telah diterbitkan. Perubahan source Admin tidak boleh muncul sebelum revision baru dipublikasikan; frontend tidak boleh menggabungkan published content dengan harga mutable dari endpoint Admin.
- permintaan Admin memakai `credentials: include`. Ambil `csrfToken` dari session Admin yang sama dan simpan hanya di memori; setiap mutation mengirim `X-CSRF-Token`. Jangan menyimpan session cookie/token di localStorage atau sessionStorage.
- Draft Team Directory mengirim `expectedRevisionId`, `contentSnapshot`, dan `mediaAssociations` sebagai satu kontrak revision update. Gunakan array kosong jika semua gambar dilepas; jangan membuat endpoint attach terpisah.
- Untuk pratinjau berkas biner draf gunakan authorized endpoint media pratinjau dengan session/permission yang sama, response `no-store`, object URL sementara, dan revoke object URL saat komponen/gambar dilepas. Jangan memakai URL publik, kunci penyimpanan, atau bucket URL.
- Upload mengikuti `uploadTarget.method`, URL, seluruh headers, dan expiry yang dikembalikan server. Kirim raw File bytes (bukan multipart/form-data) dengan `credentials: omit` dan redirect error; jangan mengirim session cookie atau CSRF token ke capability URL. Setelah transfer, panggil complete dengan body sesuai kontrak [Kontrak API](../api/APIContracts.md) dan refresh metadata sampai state scan final.
- Jangan menampilkan upload sebagai siap-publikasi hanya karena transfer selesai. Status scan, visibility, safe variants, dan delivery eligibility selalu berasal dari respons server.
- Frontend tidak menyusun URL gambar publik dari `mediaAssetId`, kunci objek, versi objek, atau kapabilitas unggah. Tampilkan hanya PublicMediaRef/referensi penyajian yang disediakan respons publik.

### 6.4 Pengalaman publik dan aturan konten Team Directory

Team Directory adalah katalog profil profesional publik, bukan HR, akun kru, penjadwalan ketersediaan, booking, atau assignment guide. Kategori penyimpanan kanonis adalah `GUIDE`, `ASSISTANT`, `PORTER`, `DOCUMENTER`, dan `ADMIN`; label UI dapat dilokalkan melalui registry terkontrol. Kategori tanpa profil ACTIVE/PUBLISHED tidak perlu ditampilkan sebagai filter.

Kartu profil dapat menampilkan foto utama, nama, label role, ringkasan pengalaman, trip count, spesialisasi, serta rating/review jika tersedia. Detail profil dapat memuat galeri, biografi terbatas, area operasi, pengalaman/tahun mulai, trip count, kredensial/sertifikasi yang telah ditinjau Admin, dan CTA konsultasi. Semua field opsional kecuali nama. Field null disembunyikan; angka nol yang diinput eksplisit tetap sah. `ratingValue` dan `reviewCount` harus sama-sama null bila tidak ditampilkan; jika diisi, rating 0–5 dan reviewCount integer minimal 1. Trip count integer non-negatif; tahun mulai pengalaman valid dan tidak di masa depan. Rating, review, pengalaman, dan trip count adalah klaim editorial/manual, bukan agregasi otomatis dari Booking/Departure/Review.

Heading, intro, dan `teamSummary` (totalMembers/totalTrips/averageRating) berasal dari CMS PageRevision yang telah diterbitkan `TEAM_DIRECTORY`, sedangkan kartu profil berasal dari TeamMemberProfile ACTIVE/PUBLISHED. Perubahan profil tidak mengubah snapshot statistik Page secara otomatis. Admin memeriksa kebenaran klaim dan izin publikasi foto/biodata sebelum publish.

### 6.5 CTA WhatsApp — bukan booking

Label CTA V1 adalah **“Konsultasi Private Trip”**. CTA membuka WhatsApp resmi NUN dengan pesan yang dibentuk server dari profil yang telah diterbitkan dan sedang dibuka. Nomor tujuan hanya berasal dari `contact.whatsappNumber` pada SiteConfigurationRevision yang telah diterbitkan, diverifikasi saat onboarding dan disimpan E.164. Jika kontak resmi tidak tersedia, `cta: null` dan UI menyembunyikan CTA; tidak ada pengganti otomatis ke nomor profil/staf, source, draft, query string, atau nomor contoh.

Template pesan awal V1:

> Halo NUN ADVENTURE, saya ingin konsultasi mengenai rencana Private Trip bersama **[Nama Anggota Tim]**.
>
> Berikut gambaran perjalanan yang ingin saya rencanakan:
>
> - Tujuan/gunung:
> - Tanggal rencana:
> - Jumlah peserta:
> - Durasi perjalanan:
>
> Mohon arahan dan informasi lebih lanjut. Terima kasih!

Server membentuk URL `https://wa.me/{internationalDigits}?text={urlEncodedMessage}`; nomor berasal dari E.164 dengan tanda `+` dihapus dan pesan di-URL-encode UTF-8. Nama diisi dari profil published; label role tidak dimasukkan. CTA hanya membuka WhatsApp dan tidak membuat Booking, PrivateTripRequest, Offer, capacity hold, pembayaran, penugasan guide, webhook, atau delivery/read receipt.

### 6.6 Di luar cakupan Team Directory V1

Tidak termasuk customer-submitted rating/review, statistik otomatis dari transaksi, kalender ketersediaan/shift/absensi, HR/payroll, booking atau assignment guide, komisi, chat internal, WhatsApp API automation/delivery receipt, verifikasi sertifikasi pihak ketiga, atau portal akun publik bagi guide.

## 7. Pengelolaan Media di Admin

Bagian ini menetapkan perilaku consumer untuk Media Library CMS/Catalog. Route, DTO, dan permission mengikuti [Kontrak API](../api/APIContracts.md); status integrasi UI dan upload E2E dicatat pada tracker `ImplementationProgress.md`.

### 7.1 Pustaka media CMS

- UI media CMS hanya memanggil route khusus CMS yang tersedia: `GET /admin/cms/media`, `GET /admin/cms/media/{mediaAssetId}`, `POST /admin/cms/media/upload-intents`, `POST /admin/cms/media/{mediaAssetId}/complete`, `POST /admin/cms/media/{mediaAssetId}/rescan`, dan `POST /admin/cms/media/{mediaAssetId}/make-public`. Tidak ada endpoint attach terpisah; asosiasi media Team Directory dikirim melalui `PUT /admin/team-members/{profileId}/draft` pada field `mediaAssociations`.
- Server menetapkan `CMS_CONTENT`; UI tidak mengirim purpose atau visibility sebagai field tepercaya.
- Tampilkan hanya asset yang dikembalikan untuk actor CMS sesuai permission dan resource scope.
- Unggah JPEG/PNG sesuai policy dari server. Tampilkan progress, verifikasi, status scan, dan error yang dapat ditindaklanjuti.
- Asset CLEAN masih dapat berstatus PRIVATE atau belum terhubung; CLEAN tidak sama dengan dapat dipublikasikan/diakses publik.
- Preview menggunakan response delivery berotorisasi dan berumur pendek, bukan kunci penyimpanan atau URL bucket permanen.
- Hubungkan media hanya melalui workflow resource/revision CMS. Tampilkan usage role dan status publikasi dari server.

### 7.2 Pustaka media Catalog

- Catalog menggunakan route khusus Catalog dan hanya menerima `CATALOG_CONTENT`.
- Jangan menggunakan ulang endpoint list CMS atau mengizinkan pemilihan lintas domain.
- Hubungkan ke entity/revision Catalog dan usage role yang tepat.
- Ketersediaan publik bergantung pada CLEAN + PUBLIC + revision publikasi aktif dan usage role yang diizinkan.

- Trip Management menyediakan panel Media Produk untuk membaca/mengunggah Catalog Media, memilih satu COVER dan beberapa GALLERY, mengisi alt text/caption/urutan, dan menyimpan asosiasi dengan `expectedRevisionId`. Aksi public delivery memerlukan `catalog.product.media.manage` dan MFA; upload memerlukan permission upload tersendiri.
- Preview Trip hanya menerima current DRAFT revision. Gambar draft ditampilkan melalui authenticated private stream safe display variant; UI membuat object URL sementara dan mencabutnya saat Preview berubah/ditutup. Draft tidak pernah menggunakan URL publik atau storage key.

### 7.3 Lampiran Payment, Refund, dan Finance

- Alur ini merupakan domain terpisah, bukan bagian pustaka media CMS.
- RefundPayoutException menggunakan route proof upload intent/complete/decision/read yang didefinisikan pada [Kontrak API](../api/APIContracts.md) dan [Operasional Runtime](../runtime/RuntimeOperations.md). Backend Finance/reconciliation dan UI Finance memiliki kriteria penerimaan terpisah; akses metadata tidak memberi akses binary.
- Pada NUN V1, Refund menggunakan REFUND_PROOF dan Finance menggunakan EXPENSE_ATTACHMENT; purpose dan visibility RESTRICTED ditetapkan server. PAYMENT_PROOF merupakan ekstensi generic pembayaran manual dan tidak aktif untuk pembayaran pelanggan NUN V1 yang memakai Midtrans.
- UI menampilkan metadata aman dan status scan, bukan pratinjau publik atau URL permanen.
- Pembacaan binary memerlukan permission dan resource scope khusus. Hak melihat metadata tidak otomatis memberi hak membaca file.
- Asosiasi sumber belum boleh ditampilkan selesai sampai server mengonfirmasi claim satu kali.
- Restricted Evidence/KTP bukan bagian dari pemilih MediaAsset atau pustaka media mana pun.

## 8. Status Unggahan dan Penyajian Media

| State                   | Perilaku UI                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| AUTHORIZED              | Target unggah tersedia; tampilkan hitung mundur expiry bila diberikan                                        |
| UPLOADED / PENDING_SCAN | Tampilkan proses; cegah attach/publish/klaim keuangan jika kontrak mensyaratkan CLEAN                        |
| CLEAN                   | Tampilkan terverifikasi/bersih; lanjut hanya jika purpose, owner, visibility, dan state resource mengizinkan |
| REJECTED                | Blokir penggunaan; jelaskan perbaikan yang aman; jangan sediakan bypass                                      |
| QUARANTINED             | Blokir penggunaan dan delivery publik; tampilkan state administratif terbatas                                |
| EXPIRED / REVOKED       | Nonaktifkan target lama; buat intent baru melalui route domain jika masih diizinkan                          |
| DELETING / DELETED      | Perlakukan sebagai tidak tersedia; jangan pulihkan menjadi asset yang dapat di-claim                         |
| MEDIA_SCAN_PENDING      | Retry/poll sesuai arahan server; jangan membuat asosiasi sumber                                              |
| Authorization denied    | Jangan mengungkap apakah asset domain lain tersedia                                                          |

Halaman publik harus menangani media yang hilang/tidak tersedia secara wajar. Jangan menyimpan asset privat atau superseded pada cache publik client. Saat publish/unpublish atau penggantian media, ikuti perilaku cache invalidation/version dari server.

## 9. Aksesibilitas, privasi, dan keamanan

- Label dan instruksi harus mengidentifikasi setiap slot peserta tanpa menampilkan NIK pada DOM ID, analitik, atau telemetry.
- Umumkan state unggahan/pemindaian asinkron kepada screen reader.
- Sediakan pengurutan peserta, penghapusan/koreksi isian, dan pemeriksaan akhir yang dapat digunakan melalui keyboard. Media CMS/Catalog mengikuti kontrol unggah domain masing-masing; checkout tidak mengunggah evidence identitas atau bukti pembayaran pelanggan.
- Jangan menyampaikan status hanya melalui warna.
- Untuk komponen upload media, hapus object URL sementara dan referensi file ketika komponen dilepas atau file berubah.
- Jangan mengirim nilai peserta, metadata identitas, data pembayaran, atau detail asset terbatas ke analitik/session replay.
- Jangan mencatat permintaan body atau melampirkan payload response API mentah pada laporan error client.
- Lindungi tab lama: expiry context server dan idempotency tetap menjadi otoritas.
- Jangan melewati otorisasi API dengan menganggap tombol tersembunyi sudah cukup sebagai kontrol keamanan.
- Ikuti permission dan error dari server; pembatasan UI hanya untuk kemudahan penggunaan.
- Perilaku responsive lintas ukuran layar dan penerusan metadata SEO dari snapshot CMS/Catalog yang published wajib memiliki kriteria penerimaan serta peramban-test evidence sebelum sign-off. Jangan membuat metadata dari draft atau konten hardcoded sebagai pengganti otomatis sumber kebenaran.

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

## 11. Integrasi Admin — Staff Directory, Lifecycle, dan RBAC

> Bagian ini menetapkan perilaku UI untuk autentikasi staf dan pengelolaan identitas. Semua route di bawah menggunakan base path `/api/v1` pada [Kontrak API](../api/APIContracts.md). Kontrak API, security specification, otorisasi matrix, dan use-case catalog tetap menjadi sumber kebenaran untuk DTO, permission, state transition, serta transaksi.

### 11.1 Otoritas dan batas

- [Kontrak API V1](../api/APIContracts.md)
- [Kontrak Autentikasi dan Otorisasi Admin API](../api/APIContracts.md)
- [Spesifikasi Implementasi Identity dan Security V1](../security/SecuritySpecification.md)
- [Matriks Otorisasi Backend](../security/SecuritySpecification.md)
- [Katalog Use Case Backend](../architecture/SystemArchitecture.md)
- [Spesifikasi Pengujian Backend](../testing/TestingAndRelease.md)

Frontend hanya menyajikan tindakan yang diizinkan oleh permission efektif dari `GET /api/v1/auth/me`. Menyembunyikan tombol bukan kontrol keamanan; backend tetap memvalidasi session, status User, permission, target scope, step-up, dan state transition.

Role manusia aktif V1 hanya `OWNER` dan `ADMIN`. UI grant/revoke hanya menawarkan `ADMIN` bila backend menyatakan role tersebut delegable; `OWNER` hanya berasal dari bootstrap dan tidak boleh dipilih, diberikan, atau dicabut melalui UI. Finance, Content Editor, dan Operations adalah area kerja, bukan opsi role V1. Owner dapat memberikan/mencabut permission granular per akun ADMIN; effective permission tiap akun dapat berbeda. UI tidak menyediakan pembuatan role manusia baru atau editor katalog role/permission. Menu dan tindakan disaring berdasarkan effective permission per akun, sementara backend tetap memvalidasi setiap request.

Dokumen ini tidak mengaktifkan endpoint target, mengubah role catalog, atau memberi otorisasi implementasi runtime.

### 11.2 Prinsip integrasi bersama

- Gunakan pihak pertama HttpOnly, Secure, SameSite session cookie; jangan membaca atau menyimpan session token pada JavaScript, localStorage, sessionStorage, analitik, atau pelaporan kesalahan.
- Setiap mutasi cookie-authenticated wajib mengirim kredensials, header `X-CSRF-Token`, dan exact Origin/Referer allowlist. `POST /auth/login` mengembalikan `csrfToken` no-store yang terikat pada cookie session baru (full atau `MFA_PENDING`). TOTP/recovery challenge mengirim token tersebut; setelah sukses, server merotasi/mempromosikan session cookie dan mengembalikan token baru. `GET /auth/me` mengembalikan token aktif no-store agar UI dapat pulih setelah reload. Token disimpan hanya di memori dan konsisten untuk cookie session yang sama sehingga tab paralel tidak saling membatalkan; jangan menaruh token di URL, penyimpanan permanen, analitik, log, atau pelaporan kesalahan. Jangan menggunakan token lintas session.
- Gunakan respons server sebagai sumber kebenaran untuk session, MFA state, effective permissions, status User, invitation state, dan hasil mutasi.
- Jangan menyimpan password, invitation token, reset token, TOTP secret, recovery code, atau response sensitif pada log, analitik, peramban storage, telemetry, atau URL yang menetap.
- Semua mutasi menggunakan Idempotency-Key bila diwajibkan kontrak. Retry hanya memakai key dan muatan data logis yang sama; key sama dengan payload berbeda harus ditampilkan sebagai konflik, bukan diulang otomatis.
- Tampilkan hasil hanya setelah server mengonfirmasi. Tangani 401, 403, 409, 422, dan 429 sesuai error envelope standar tanpa menampilkan stack trace/provider detail.
- Setelah password change/reset atau revoke session, jangan menganggap session lama masih berlaku. Bersihkan state UI lokal dan minta login kembali bila response menyatakan session saat ini dicabut.

### 11.3 Login, MFA, dan sesi

#### 11.3.1 Login

1. Form login mengirim email dan password ke `POST /api/v1/auth/login` dengan kredensials dan exact Origin; tidak ada `X-CSRF-Token` sebelum session ada.
2. Response no-store menetapkan HttpOnly session cookie dan mengembalikan `csrfToken` yang terikat pada cookie tersebut, termasuk jika statusnya `MFA_PENDING`; simpan token hanya di memori.
3. Bila server mengembalikan status MFA challenge, UI hanya menampilkan langkah verifikasi MFA dan tidak membuka Admin Dashboard.
4. Bila MFA tidak diwajibkan untuk akun tersebut, UI mengikuti status autentikasi yang diberikan server.
5. Jangan mengasumsikan login berhasil hanya karena kredensial telah dikirim.
6. Setelah reload, panggil `GET /api/v1/auth/me` dan ambil `csrfToken` no-store untuk cookie session yang sedang aktif.

#### 11.3.2 MFA challenge

- TOTP dikirim ke `POST /api/v1/auth/mfa/verify`; recovery code ke `POST /api/v1/auth/mfa/recovery`; keduanya menyertakan `X-CSRF-Token` dari response login.
- Challenge terikat pada session `MFA_PENDING`; UI tidak menyimpan secret atau recovery code setelah submit.
- Response sukses merotasi/mempromosikan session cookie dan mengembalikan `csrfToken` baru untuk full session; ganti token memory secara atomik sebelum memanggil Admin APIs.
- Recovery code bersifat single-use. Setelah digunakan, tampilkan hasil server tanpa mengungkap ulang kode.
- Rate limit 429 dan `Retry-After` harus ditampilkan sebagai batas percobaan, bukan alasan untuk melakukan retry otomatis.

#### 11.3.3 MFA enrollment dan step-up

- Enrollment memanggil `POST /api/v1/auth/mfa/enroll`, lalu verifikasi melalui `POST /api/v1/auth/mfa/enroll/verify`.
- Secret/otpauth URI hanya ditampilkan pada proses enrollment saat server mengembalikannya; beri instruksi penyimpanan aman dan jangan kirim ke telemetry.
- Recovery codes hanya ditampilkan sekali setelah enrollment berhasil. UI harus memperingatkan bahwa kode tidak dapat diminta ulang.
- Rotation dilakukan oleh current user melalui `POST /api/v1/auth/mfa/recovery/rotate`; UI meminta fresh TOTP step-up pada session yang sama, menampilkan set baru hanya sekali setelah server sukses, dan memperingatkan bahwa semua recovery code lama yang belum dipakai langsung tidak berlaku. Tidak ada target user ID atau aksi Admin untuk merotasi recovery code orang lain.
- Aksi yang memerlukan fresh TOTP step-up meminta kode melalui `POST /api/v1/auth/mfa/step-up` pada session yang sama. Step-up tidak boleh disubstitusi oleh flag frontend atau autentikasi ulang yang tidak sesuai kontrak.

### 11.4 Pemulihan dan perubahan kata sandi

#### 11.4.1 Pengaturan ulang mandiri

1. Form meminta email dan mengirim `POST /api/v1/auth/password/reset/request`.
2. Selalu tampilkan pesan generik yang sama, terlepas dari apakah akun ditemukan, aktif, atau memenuhi syarat. Jangan mengungkap keberadaan akun.
3. Email reset hanya dikirim untuk User ACTIVE dengan email terverifikasi; UI tidak mengirim password melalui email.
4. Link email membawa token pada URL fragment (bukan query string). Halaman membaca token dari fragment, segera membersihkan fragment dari address bar/history, lalu mengirim `token` serta `newPassword` ke `POST /api/v1/auth/password/reset/confirm` melalui HTTPS POST body.
5. Token tidak boleh dimasukkan ke analitik, log, error report, referrer, atau persistent peramban storage. Jangan meneruskan token ke URL baru atau third-party origin.
6. Validasi client untuk kenyamanan harus mengikuti kebijakan server: panjang 12–128 karakter, tanpa pemotongan diam-diam. Server tetap otoritatif.
7. Setelah sukses, seluruh session dicabut, MFA tetap aktif, dan UI mengarahkan pengguna untuk login ulang. Jangan melakukan auto-login.

Token delivery dan handoff peramban harus memakai mekanisme secure delivery yang ditetapkan backend; jangan membuat pola URL/token alternatif di frontend.

#### 11.4.2 Mengubah kata sandi sendiri

Form ini tersedia pada `/dashboard/account` untuk current user yang memiliki session aktif. Route ini juga boleh diakses Admin tanpa permission operasional karena hanya mengubah kredensial dirinya sendiri. Endpoint dan guard backend tetap menjadi otoritas.

- Hanya tersedia untuk current user pada session aktif; tidak ada UI atau endpoint untuk mengganti password staf lain.
- Kirim `currentPassword`, `newPassword`, dan Idempotency-Key ke `POST /api/v1/auth/password/change`.
- Bila MFA aktif, minta fresh TOTP step-up dari session yang sama.
- Setelah berhasil, token reset yang masih aktif dan seluruh session user dicabut, cookie saat ini dibersihkan, dan UI kembali ke halaman login.

### 11.5 Direktori staf dan undangan

#### 11.5.1 Direktori staf

- `GET /api/v1/admin/users` saat ini hanya dipanggil jika effective permission memuat `identity.permission.read`, sesuai route runtime aktif pada [Kontrak API](../api/APIContracts.md).
- Filter dan pagination harus menggunakan allowlist server; tampilkan data minimum seperti identitas kerja, status, dan metadata yang memang diizinkan.
- Jangan menampilkan password/hash, session identifier/token, MFA secret, recovery code, invitation/reset token, atau detail kredensial.
- Status yang ditampilkan mengikuti enum siklus hidup: `INVITED`, `ACTIVE`, `SUSPENDED`, `DISABLED`.

#### 11.5.2 Membuat, mengirim ulang, dan mencabut undangan

- Create: `POST /api/v1/admin/users/invitations` dengan `email`, optional `displayName`, `reason`, dan Idempotency-Key.
- Resend: `POST /api/v1/admin/users/{userId}/invitations/resend` dengan `reason` dan Idempotency-Key.
- Revoke: `POST /api/v1/admin/users/{userId}/invitations/revoke` dengan `reason` dan Idempotency-Key.
- Ketiga operasi memerlukan `identity.user.invite` dan fresh TOTP step-up. UI tidak boleh mengirim role atau arbitrary permissions pada invitation payload.
- Role grant adalah alur terpisah. Pada V1 UI hanya boleh menawarkan `ADMIN` bila backend menyatakan role tersebut delegable; `OWNER` tidak pernah menjadi opsi grant. Jangan tampilkan Finance, Content Editor, atau Operations sebagai pilihan role.
- Resend menggugurkan invitation outstanding sebelumnya. UI harus menampilkan hasil token/delivery secara aman tanpa pernah menampilkan token plaintext kepada Admin.
- Invitation kriteria penerimaan: penerima mengirim token dan password ke `POST /api/v1/auth/invitations/accept`. Token single-use, expiry-bound, dan email-bound. Sukses mengaktifkan User setelah password setup dan verifikasi email dalam transaksi server.

### 11.6 Siklus hidup staf dan pencabutan sesi

Semua aksi di bagian ini memerlukan reason, Idempotency-Key, fresh TOTP step-up dari session actor yang sama, permission, scope, dan konfirmasi UI yang jelas.

| Aksi                | Endpoint                                                | Permission                | Perilaku yang harus ditampilkan                                                           |
| ------------------- | ------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------- |
| Suspend             | `POST /api/v1/admin/users/{userId}/suspend`             | `identity.user.manage`    | ACTIVE→SUSPENDED untuk akun ADMIN lain; semua session target termasuk MFA_PENDING dicabut |
| Reactivate          | `POST /api/v1/admin/users/{userId}/reactivate`          | `identity.user.manage`    | Hanya SUSPENDED→ACTIVE untuk akun ADMIN lain; session lama tidak dipulihkan               |
| Disable             | `POST /api/v1/admin/users/{userId}/disable`             | `identity.user.manage`    | ACTIVE/SUSPENDED→DISABLED terminal untuk akun ADMIN lain; semua session dicabut           |
| Revoke all sessions | `POST /api/v1/admin/users/{userId}/sessions/revoke-all` | `identity.session.revoke` | Mencabut semua session akun ADMIN lain, termasuk MFA_PENDING                              |

- Jangan tampilkan aksi suspend/disable untuk current user; backend tetap menolak self-suspend/self-disable.
- OWNER tidak pernah menjadi target. Tampilkan daftar dan aksi lifecycle hanya pada akun ADMIN; backend service tetap memeriksa role target dan menolak request langsung yang mengirim userId Owner.
- Jangan tampilkan reactivation untuk DISABLED; status DISABLED terminal.
- Setelah mutasi sukses, refresh staff record dan permission-aware view dari server.
- UI tidak boleh menjanjikan pemulihan session, cookie, MFA challenge, atau device lama setelah reactivation.

### 11.7 Pemberian/pencabutan RBAC

- Baca katalog melalui `GET /api/v1/admin/roles` dan grant aktif melalui `GET /api/v1/admin/users/{userId}/roles`.
- Grant/revoke memakai endpoint `/api/v1/admin/users/{userId}/roles/{roleCode}/grant` dan `/revoke`.
- Memerlukan `identity.role.manage`, fresh step-up, reason, Idempotency-Key, target user lain, role delegable, dan delegation ceiling yang diperiksa backend.
- UI tidak boleh menyediakan editor role catalog atau role-permission mapping. Keduanya deployment-managed.
- Setelah revoke, refresh effective permission dan tampilkan perubahan berdasarkan respons server; backend wajib membuat revoke efektif pada permintaan berikutnya.

### 11.8 Deployment Setup dan aktivasi First Owner

- Route Deployment Setup adalah `/cms/system-setup`; path bersifat tetap dan bukan secret. Route tidak menampilkan fungsi apa pun yang dapat digunakan tanpa autentikasi Deployment Operator.
- Layar awal menampilkan status instalasi: belum disiapkan, menunggu aktivasi, sudah aktif, atau memerlukan pemeriksaan pemulihan. Jangan menampilkan detail database, secret, token, atau diagnostic internal kepada pengunjung yang tidak terautentikasi.
- Operator masuk menggunakan autentikasi passkey/WebAuthn dengan user verification. UI mendukung browser cross-device authentication agar Operator dapat memakai passkey Android dari laptop; jangan mensyaratkan Windows Hello atau PIN untuk membuka Windows.
- Setelah login, UI menampilkan installation reference yang aman untuk dikenali, status First Owner, tanggal kedaluwarsa kredensial aktif, serta aksi menyiapkan, mencabut, atau menerbitkan ulang kredensial aktivasi jika server mengizinkan.
- Tombol **Buat Kredensial Aktivasi** hanya aktif jika server mengonfirmasi installation binding valid, belum ada Owner, belum ada aktivasi yang dikonsumsi/berjalan, dan tidak ada kredensial aktif yang bertentangan.
- Setelah dibuat, raw activation code hanya ditampilkan sekali dengan peringatan untuk menyalin dan mengirim melalui kanal aman terpisah dari URL CMS. UI tidak boleh menaruh code pada query string, local storage, telemetry, browser history, atau log. Setelah halaman ditutup, code tidak dapat ditampilkan ulang; Operator harus revoke/reissue.
- Halaman CMS publik untuk First Owner hanya menampilkan form aktivasi bila server menyatakan tersedia. Form meminta activation code, nama, email, dan password yang dibuat sendiri. UI memandu verifikasi email dan enrollment MFA; Dashboard tidak terbuka sebelum server menyatakan Owner aktif dan MFA selesai.
- Setelah aktivasi berhasil, UI menampilkan konfirmasi bahwa First Owner telah aktif. Operator menerima status/notifikasi deployment tanpa detail rahasia. Route aktivasi Owner menjadi tertutup permanen setelah server mengonfirmasi bootstrap marker selesai.
- Jika code invalid, expired, revoked, consumed, atau rate limit tercapai, tampilkan pesan generik yang tidak membocorkan status instalasi/credential dan sediakan instruksi menghubungi Deployment Operator melalui kanal resmi.

### 11.9 User Management — undangan Admin dan permission granular

- Halaman Owner: `/dashboard/settings/users` (route final mengikuti router frontend yang ada) dengan daftar Admin, email, status, waktu undangan/aktivasi, dan ringkasan permission. Hanya Owner yang dapat membuka halaman dan menjalankan tindakan.
- Tombol **Tambah Admin** membuka form nama tampilan, email wajib, serta permission awal. Nomor telepon/WhatsApp tidak wajib dan tidak digunakan untuk invitation atau autentikasi.
- Permission ditampilkan per modul dan per tindakan yang benar-benar tersedia pada katalog server (misalnya lihat, buat, ubah, hapus, ekspor, atau aksi domain spesifik). UI tidak menampilkan editor role atau permission catalog dan tidak menawarkan role selain `ADMIN`.
- Sebelum mengirim undangan, tampilkan ringkasan identitas, email tujuan, role `ADMIN`, dan seluruh permission yang dipilih. Owner harus mengonfirmasi ringkasan tersebut.
- Setelah konfirmasi, kirim satu mutasi undangan yang membuat User `INVITED`, role `ADMIN`, permission awal, invitation Outbox, dan AuditEvent secara atomik. Tampilkan status hanya setelah server mengonfirmasi.
- Undangan dan aktivasi Admin menggunakan email saja. Jangan menyediakan tombol kirim undangan WhatsApp, fallback WhatsApp, atau mengirim activation link/password/MFA code melalui WhatsApp. Integrasi WhatsApp tetap untuk peserta booking dan komunikasi keberangkatan.
- Email Admin memuat nama instalasi, nama pengundang, ringkasan permission, link sekali pakai, expiry, dan instruksi bila undangan tidak dikenali. Admin memverifikasi email, membuat password sendiri, dan menyelesaikan MFA.
- Owner dapat mengirim ulang atau mencabut undangan yang belum diterima. Re-send mencabut token lama dan menerbitkan token baru; UI tidak pernah menampilkan token yang sudah dibuat.
- Pada akun aktif, Owner dapat mengubah permission dengan reason dan step-up sesuai kontrak API. Tampilkan dialog konfirmasi before/after yang jelas. Revoke/suspend/disable harus menjelaskan bahwa seluruh sesi target akan dicabut bila kontrak menyatakannya.
- Status akun dibedakan: `INVITED`, `ACTIVE`, `SUSPENDED`, dan `DISABLED`. Jangan menghapus riwayat aktivitas atau AuditEvent ketika akun dinonaktifkan.
- Owner menerima status undangan/aktivasi melalui User Management dan email keamanan. WhatsApp tidak digunakan untuk notifikasi invitation/aktivasi Admin.

### 11.10 Pemulihan akses Deployment Operator

- UI tidak menyediakan public forgot-password, public recovery, atau tombol MFA bypass untuk Deployment Operator.
- Jika credential cadangan masih tersedia, Operator masuk dengan credential tersebut, mencabut passkey/perangkat hilang, mencabut session terdampak, lalu mendaftarkan credential pengganti.
- Jika semua authenticator hilang, UI hanya menampilkan instruksi memulai prosedur recovery deployment terotorisasi; verifikasi kepemilikan dilakukan melalui kanal terpisah dan tidak boleh diselesaikan hanya dengan email.
- Setelah recovery disetujui, Operator wajib mendaftarkan passkey baru, mencabut semua credential/session lama, dan meninjau AuditEvent. Jika otoritas tidak dapat diverifikasi, akses tetap ditolak.


### 11.9 Batas implementasi

UI Identity harus mengonsumsi endpoint invitation/password reset, role assignment, password change, staff directory, suspend/reactivate/disable, dan session revoke-all sesuai kontrak [Kontrak API](../api/APIContracts.md)/[Spesifikasi Keamanan](../security/SecuritySpecification.md). First Owner bootstrap adalah deployment command, bukan UI Admin route. Seluruh alur protected-session wajib memiliki route guard, permission-aware petunjuk tindakan pada antarmuka, CSRF, MFA step-up, dan peramban kriteria penerimaan.

> **Batas Operations V1:** frontend hanya menyediakan manifest peserta terdaftar dan CrewProfile/CrewRoster sederhana. Tidak ada halaman, route, permission, atau alur UI untuk TripExecution, checklist operasional, attendance, OperationalNote, Departure History, maupun CrewAssignment. Pelaksanaan perjalanan dan riwayatnya mengikuti SOP/offline NUN.

## 12. Integrasi Admin — CrewProfile dan Departure Crew Roster

Bagian ini menetapkan pengalaman UI Admin untuk CRUD CrewProfile dan roster administratif per Departure. Kontrak domain/route ada pada [Model Domain](../domain/DomainModel.md)/[Kontrak API](../api/APIContracts.md)/[Arsitektur Sistem](../architecture/SystemArchitecture.md); security controls pada [Spesifikasi Keamanan](../security/SecuritySpecification.md); kriteria penerimaan pada [Pengujian dan Rilis](../testing/TestingAndRelease.md).

### 12.1 Halaman CrewProfile

- Tidak ada halaman mandiri `/crew`; CrewProfile/CrewRoster operasional ditampilkan sebagai panel pada workspace Departure `/dashboard/schedules`.
- Admin yang memiliki `crew.manage` dapat membuat, mengubah, dan menonaktifkan CrewProfile. Perubahan memakai `Idempotency-Key`; update memakai `expectedVersion`.
- Form hanya mengumpulkan data yang diperlukan untuk identitas operasional kru. `phone_private` tidak ditampilkan dalam list/detail umum; akses kontak privat memakai aksi terpisah dengan `crew.pii.read`, exact Departure scope, alasan akses, dan audit.
- CrewProfile bukan User/Admin account dan tidak memiliki login, invitation, atau permission Identity.

### 12.2 Panel Crew Roster pada detail Departure

1. Admin membuka detail Departure dan panel **Crew Roster**.
2. Admin memilih CrewProfile berstatus ACTIVE dari data server.
3. Admin memasukkan label peran teks bebas (maksimal 80 karakter, tidak kosong setelah trim) dan catatan operasional singkat yang tidak sensitif.
4. UI menampilkan nama tampilan, label peran, dan catatan opsional; jangan menampilkan `phone_private`.
5. Admin dapat menambah, mengubah, atau menghapus baris. Update mengirim `expectedVersion`; semua mutasi mengirim `Idempotency-Key`.
6. Konflik versi, duplicate row, CrewProfile nonaktif, scope Departure tidak cocok, atau permission ditolak ditampilkan sebagai error terstruktur tanpa retry otomatis dengan payload/key berbeda.
7. Penyimpanan hanya mencatat roster administratif. Konfirmasi ketersediaan, koordinasi perubahan, dan komunikasi kru tetap dilakukan NUN secara offline melalui WhatsApp/telepon.

### 12.3 Batas UX dan keamanan

- Setiap mutasi cookie-authenticated wajib memakai synchronizer-token CSRF, exact Origin/Referer allowlist, session, permission, dan resource scope. Origin middleware bukan pengganti CSRF; workflow Admin hanya dapat diaktifkan setelah [Spesifikasi Keamanan](../security/SecuritySpecification.md)/[Pengujian dan Rilis](../testing/TestingAndRelease.md) CSRF release gate lulus.
- Menyembunyikan tombol bukan kontrol keamanan; backend tetap menjadi otoritas untuk status CrewProfile, permission, scope, idempotency, dan optimistic concurrency.

## 13. Sitemap, URL, SEO, dan navigasi

> Kontrak sitemap, URL, SEO, dan navigasi V1 untuk frontend terpisah. API/domain contract tetap dimiliki [Aturan Bisnis](../business/BusinessRules.md)–[Kontrak API](../api/APIContracts.md); dokumen ini hanya menetapkan consumer experience dan information architecture.
>
> **Batas V1:** UI/UX dirancang ZiroCraft. Tiga Dewa Adventure menjadi referensi utama kesederhanaan, kemudahan penggunaan, dan pola navigasi; ISE Travel menjadi referensi pelengkap kualitas visual, storytelling, dan komposisi editorial. Keduanya bukan template untuk disalin. NUN tidak diminta menentukan sitemap, layout, atau komponen. Konten halaman dan katalog dikelola NUN melalui CMS/Catalog. CMS V1 menggunakan template/field tetap, bukan pembuat halaman. Blog/artikel publik, rental mandiri, merchandise, dan transportasi/armada mandiri bukan fitur V1. Halaman kontak menampilkan informasi dan kanal resmi NUN; formulir kontak tidak diasumsikan tersedia tanpa keputusan produk.

### 13.1 Pembagian aplikasi dan domain

Contoh domain untuk implementasi NUN ADVENTURE:

- Website publik: https://nunadventure.com
- Portal internal: https://admin.nunadventure.com
- Area Finance berada di dalam portal yang sama, misalnya /finance.
- API backend: https://api.nunadventure.com.

Finance adalah modul sejajar di dalam Admin Dashboard, bukan submenu CMS dan bukan aplikasi/subdomain terpisah pada V1. Origin di atas merupakan konfigurasi deployment NUN ADVENTURE, bukan domain yang diasumsikan sudah aktif. Rincian batas akses ada pada [arsitektur website publik, admin, dan Finance](../architecture/SystemArchitecture.md).

Alamat tersebut adalah contoh rancangan, bukan klaim domain sudah dimiliki atau dikonfigurasi. Website publik tidak perlu menampilkan tombol login admin. Staf mengakses portal internal secara langsung. Menu portal mengikuti izin, tetapi backend tetap memeriksa izin pada setiap endpoint. Checklist Operations hanya ON_TRIP/POST_TRIP; tidak ada PRE_TRIP readiness atau attendance/check-in.

### 13.2 Sitemap situs web publik — route aktual Next.js

| URL aktual                         | Halaman                           | Sumber data/perilaku                                                                                                        |
| ---------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/`                                | Beranda                           | Published HOME CMS, Destination publik, shortcut kategori/pengalaman, dan media Momen Petualangan                           |
| `/packages`                        | Katalog perjalanan                | TravelProduct published, kategori, paket, harga, dan Departure tersedia                                                     |
| `/packages/[slug]`                 | Detail TravelProduct              | Published revision, paket A/B/C, tier, itinerary, Meeting Point, fasilitas, persyaratan, keselamatan, add-on, dan Departure |
| `/packages/open-trip/camping`      | Eksplorasi Open Trip Camping      | Katalog yang difilter menurut participationType dan kategori Camping                                                        |
| `/packages/open-trip/one-day-trip` | Eksplorasi Open Trip One Day Trip | Katalog yang difilter menurut participationType dan kategori One Day Trip                                                   |
| `/packages/private-trip`           | Eksplorasi Private Trip           | Katalog produk Private Trip; checkout mengikuti detail produk/Departure standar                                             |
| `/private-trip/request`            | Legacy redirect                   | Redirect ke `/packages/private-trip`; tidak ada form atau workflow request                                                  |
| `/destinations`                    | Daftar destinasi                  | Katalog Destination publik                                                                                                  |
| `/destinations/[slug]`             | Detail destinasi                  | Destination aktif, cover media publik, dan TravelProduct published + ON terkait                                             |
| `/team`                            | Direktori Tim/Pemandu             | TeamMemberProfile published                                                                                                 |
| `/team/[slug]`                     | Detail profil anggota Tim/Pemandu | TeamMemberProfileRevision published + media publik + metadata CTA WhatsApp                                                  |
| `/gallery`                         | Galeri                            | Media/album yang dipublikasikan melalui CMS                                                                                 |
| `/about`                           | Tentang perusahaan                | CMS                                                                                                                         |
| `/contact`                         | Kontak                            | Informasi dan kanal kontak resmi NUN dari CMS                                                                               |
| `/faq`                             | Pertanyaan umum                   | CMS                                                                                                                         |
| `/terms`                           | Syarat dan ketentuan              | CMS                                                                                                                         |
| `/privacy`                         | Kebijakan privasi                 | CMS                                                                                                                         |
| `/refund`                          | Kebijakan pembatalan/refund       | CMS                                                                                                                         |
| `/checkout`                        | Checkout                          | Checkout context, validasi peserta, dan pembuatan Booking melalui API                                                       |
| `/check-order`                     | Pemeriksaan status pesanan        | Public booking access dan verifikasi status                                                                                 |
| `/booking/[reference]`             | Ringkasan Booking dan pembayaran  | `PublicBookingAccessGrant` cookie; reference hanya penunjuk, bukan kredensial                                               |

Path lama seperti `/trips`, `/trip/[slug]`, `/booking/success`, `/booking/check`, dan `/private-trip/permintaan` bukan route aktual pada frontend saat ini. Route `/private-trip/request` hanya redirect ke `/packages/private-trip`; tidak ada formulir konsultasi custom atau workflow PrivateTripRequest/Offer yang aktif pada V1.

#### 13.2.1 Kerangka konten dan eksplorasi Beranda V1

Beranda menampilkan section dalam urutan: Hero, Destinasi Pilihan, Pilih Petualanganmu, Momen Petualangan, alasan memilih NUN ADVENTURE, lalu CTA/Footer. Tidak ada section Trip Pilihan/produk unggulan yang mengulang fungsi Destinasi dan shortcut kategori.

- **Destinasi Pilihan:** beberapa kartu Destination berisi foto/media publik dan deskripsi ringkas; tautan Lihat Semua membuka `/destinations`. Klik kartu membuka `/destinations/:slug`, bukan langsung ke halaman filter produk. Detail Destination menjelaskan tempat dan menampilkan TravelProduct terkait yang publik.
- **Pilih Petualanganmu:** shortcut non-wajib untuk Open Trip, Private Trip, Camping, dan One Day Trip (serta kategori yang benar-benar aktif). Open Trip/Private Trip memfilter berdasarkan `participationType`; Camping/One Day Trip memfilter berdasarkan `experienceCategories`. Shortcut membuka halaman eksplorasi yang menampilkan Destination dan TravelProduct yang sesuai, bukan menggabungkan dua dimensi tersebut menjadi satu enum.
- **Momen Petualangan:** satu section editorial berisi foto/dokumentasi perjalanan dan peserta yang diambil dari media GALLERY_IMAGE pada HOME CMS published revision. Section ditampilkan ketika media telah dipublikasikan; tidak ada sumber media baru atau endpoint Gallery publik mandiri.
- Destination adalah halaman pengenalan tempat dengan satu cover khusus yang dikelola Admin melalui Catalog Media Library; TravelProduct adalah penawaran perjalanan. Detail harga, paket A/B/C, tier, fasilitas, itinerary, Meeting Point, Add-ons, persyaratan, dan keselamatan ditampilkan pada detail TravelProduct dari published revision.
- Destination yang ditampilkan publik harus aktif, memiliki cover CATALOG_CONTENT PUBLIC+CLEAN dan minimal satu TravelProduct published + ON. Produk OFF/draft/unpublished tidak boleh muncul pada kartu, hasil filter, detail Destination, atau tautan publik. Cover dikelola melalui DestinationMedia dan Media Library; bukan dari foto TravelProduct.
- Kerangka ini mengunci struktur informasi dan perilaku navigasi, bukan styling final. Grid, jumlah kartu, rasio foto, ukuran, spacing, typography, animasi, dan breakpoint ditentukan frontend mengikuti arah Premium Adventure Editorial dan aksesibilitas.
- Referensi Tiga Dewa digunakan untuk mempelajari kesederhanaan, hierarki informasi, dan pola eksplorasi. Jangan menyalin ekspresi desain secara identik, logo, merek, copywriting, foto, ilustrasi, aset, atau elemen khas milik referensi; NUN memakai konten dan identitas visual sendiri.

Rute `/booking/:reference` memakai `PublicBookingAccessGrant` cookie yang terikat pada satu Booking; reference hanya penunjuk dan bukan kredensial. Halaman pemeriksaan status menampilkan Booking siklus hidup dan status pembayaran agregat secara terpisah; pembayaran tidak dirinci per peserta. Route Private Trip Request/Offer lama tidak termasuk alur pelanggan V1; konsultasi perjalanan khusus ditangani melalui kanal resmi NUN di luar sistem.

### 13.3 Sitemap portal internal — route aktual dan target navigasi V1

Autentikasi staf tersedia melalui `/admin` (entry utama), `/login`, dan `/invite/accept`. Pengaturan ulang kata sandi tersedia melalui `/forgot-password` dan `/password/reset`; penggantian kata sandi sendiri tersedia melalui `/dashboard/account`. Dashboard menggunakan route aktual `/dashboard` dan `/dashboard/[section]`; route section bukan kontrak otorisasi dan setiap API tetap memeriksa permission di backend.

| Route aktual                   | Area                | Status/cakupan saat ini                                                                                                                                                                        |
| ------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`                   | Dashboard           | Ringkasan workspace                                                                                                                                                                            |
| `/dashboard/bookings`          | Bookings            | Booking terkonfirmasi, ringkasan pembayaran, cohort Departure, dan review pembatalan                                                                                                           |
| `/dashboard/participants`      | Participants        | Daftar peserta read-only telah tersedia; field operasional memakai `participant.read`, kontak/nama memakai `participant.pii.read`; detail profile masih tahap berikutnya                       |
| `/dashboard/trips`             | Trips               | TravelProduct, draft revision, review, preview, dan publikasi sesuai API yang tersedia                                                                                                         |
| `/dashboard/packages`          | Trips / Pricing     | Paket, tier harga, MeetingPoint, add-on, dan konfigurasi pricing                                                                                                                               |
| `/dashboard/destinations`      | Trips / Destinasi   | Sumber Destination dan kategori pengalaman                                                                                                                                                     |
| `/dashboard/trip-availability` | Trips               | Status operasional Trip ON/OFF                                                                                                                                                                 |
| `/dashboard/schedules`         | Departures          | Departure dan kapasitas                                                                                                                                                                        |
| `/dashboard/manifest`          | Manifest            | Daftar Manifest per Departure; nama dan kontak tersamarkan sesuai permission                                                                                                                   |
| `/dashboard/payments`          | Bookings / Payments | PaymentAttempt/reconcile serta grant-scoped PaymentTransaction, PaymentObligation, dan allocation read                                                                                         |
| `/dashboard/refunds`           | Bookings / Refunds  | Keputusan Refund, payout, dan bukti restricted                                                                                                                                                 |
| `/dashboard/team`              | Pages & Content     | Direktori editorial TeamMemberProfile; bukan CrewProfile/Roster                                                                                                                                |
| `/dashboard/content`           | Pages & Content     | Editor landing page HOME, ABOUT, CONTACT                                                                                                                                                       |
| `/dashboard/cms`               | Pages & Content     | FAQ dan halaman kebijakan                                                                                                                                                                      |
| `/dashboard/navigation`        | Pages & Content     | Header/Footer navigation                                                                                                                                                                       |
| `/dashboard/gallery`           | Pages & Content     | Sumber Gallery CMS                                                                                                                                                                             |
| `/dashboard/media`             | Media Library       | Aset media, scan, visibility, dan delivery                                                                                                                                                     |
| `/dashboard/finance`           | Finance             | Finance Overview, Reports/Export, dan Expense workspace; Admin hanya melihat Overview/Reports/Export sesuai permission, sedangkan Expense write workspace hanya untuk Owner dengan kontrol MFA |
| `/dashboard/access`            | Settings            | Akses Admin dan permission per akun                                                                                                                                                            |
| `/dashboard/account`           | Akun saya           | Ganti kata sandi sendiri; dapat diakses session aktif tanpa permission operasional                                                                                                             |
| `/dashboard/audit`             | Settings            | Audit Log read-only                                                                                                                                                                            |
| `/dashboard/system-backup`     | Settings            | Backup dan pemulihan; Owner-only                                                                                                                                                               |
| `/dashboard/settings`          | Settings            | Pengaturan operasional, termasuk WhatsApp NUN yang opsional dan OFF secara default                                                                                                             |
| `/dashboard/payment-reminders` | Bookings            | Daftar peserta DP dengan sisa pembayaran pada jendela H-7 sampai H-3; data hanya tampil bagi permission `participant.pii.read`                                                                 |
| `/dashboard/help`              | Help                | Pusat bantuan; saat ini konten operasional belum dikonfigurasi                                                                                                                                 |

Target navigasi tingkat atas V1 yang telah disepakati adalah: **Dashboard, Trips, Departures, Bookings, Participants, Permits, Manifest, Media Library, Pages & Content, Settings**. Route yang sudah tersedia di atas merupakan implementasi bertahap dan belum seluruhnya dikonsolidasikan ke target navigasi tersebut. Jangan menambah top-level menu baru untuk setiap subfitur ketika konsolidasi dilakukan.

Gap yang tidak boleh dianggap selesai hanya karena tabel/schema tersedia:

- Initial read-only Participants list/API sudah tersedia dengan pencarian, filter status, pagination, Departure terakhir, status peserta, dan remaining balance per peserta. `participant.read` menampilkan data operasional minimum; `participant.pii.read` menambahkan nama/kontak sesuai purpose dan setiap pembacaan dicatat AuditEvent. Detail profile/editing, filter Departure UI, NIK/full identity, alamat lengkap, data darurat, permit tracking, dan Manifest tetap tahap terpisah.
- Permit workspace `/dashboard/permits` memakai read model per Departure dan mengelola hanya kode izin resmi peserta melalui permission khusus. Kode yang kosong ditampilkan sebagai belum dicatat, bukan sebagai izin tidak terpenuhi; UI tidak menentukan aturan destinasi/dokumen dan tidak memblokir Departure. Pembacaan/perubahan berada dalam scope Departure peserta aktif dan diaudit.
- Departure Manifest sudah memiliki route `/dashboard/manifest`, workspace dan panel UI, serta API read model per Departure; CI menjalankan browser flow untuk Owner. Pertahankan permission gabungan scheduling departure, manifest, dan participant PII; jangan menyebutnya absensi.
- TripExecution, checklist operasional, dan Departure History bukan scope V1; route/UI terkait tidak boleh dibangun. Manifest peserta terdaftar dan CrewRoster sederhana tetap menjadi kemampuan V1. Schema legacy hanya dapat dibersihkan melalui forward-only migration setelah dependency/data preflight dan keputusan Owner yang sudah tercatat.

- TripExecution, checklist operasional, Departure History, dan attendance/check-in tidak tersedia pada runtime V1; legacy schema removal migration telah ditulis tetapi belum dinyatakan terpasang/teruji pada PostgreSQL. Frontend tidak menyediakan route atau aksi untuk workflow tersebut.
- CrewProfile/CrewRoster sudah memiliki backend dan panel operasional CrewRoster yang terikat pada Departure; `/dashboard/team` tetap hanya mengelola TeamMemberProfile editorial. Jangan menyatukan profil kru operasional dengan profil tim publik.
- Finance Overview, Reports, dan Export sudah tersedia. Expense workspace terpisah untuk Owner dengan kontrol MFA; Admin tidak memperoleh Expense write UI. Finance adjustments dan reconciliation ditampilkan sebagai metrik/laporan, bukan form write di Finance workspace. Alur sumber/operasional masing-masing tetap berada pada domain terkait.

Rute portal bukan kontrak otorisasi. Menu disaring berdasarkan effective permission dan setiap operasi tetap diperiksa backend.

### Settings — WhatsApp NUN (Owner workspace)

- UI tidak menampilkan istilah/API Token, App Secret, WABA ID, Phone Number ID, webhook, atau input kredensial. Kredensial Meta dipasang pengembang pada secret store/environment; Owner tidak perlu mengambil atau menyalinnya.
- Panel menampilkan status: Belum disiapkan, Siap dihubungkan oleh pengembang, Terhubung, Perlu tindakan, atau Dinonaktifkan; nomor bisnis hanya ditampilkan termasking. Jika credential belum dipasang, jelaskan bahwa Owner perlu menghubungi pengelola teknis NUN, bukan meminta Owner mencari token.
- Owner dapat melihat template dan status persetujuan, mengaktifkan/menonaktifkan otomatisasi, menguji pengiriman ke nomor miliknya sendiri, dan melihat ringkasan biaya/peringatan sebelum test. ON hanya tersedia jika credential, webhook, nomor, dan template yang dibutuhkan siap. Default OFF.
- Tombol OFF menghentikan enqueue/pengiriman WhatsApp baru. Event yang terjadi selama OFF tidak dikirim massal setelah ON kembali; Admin memakai komunikasi manual untuk event yang terlewat. Booking dan Payment tidak bergantung pada kanal WhatsApp.
- Template transaksional ditampilkan dalam bahasa operasional yang mudah dipahami. Perubahan isi yang memerlukan persetujuan Meta tidak boleh dipakai sebelum status approved; CMS tidak boleh mengklaim template aktif hanya karena tersimpan sebagai draft.

### 13.4 Aturan URL

- Gunakan slug mudah dibaca, konsisten, dan unik dalam ruang lingkup entitas.
- URL dapat dibagikan, dimuat ulang, dan dibuka langsung.
- Perubahan slug harus mempertahankan tautan lama melalui pengalihan atau pemetaan slug.
- Filter dapat direproduksi melalui query string, misalnya `/dashboard/trips` untuk pengelolaan Trip; filter katalog publik memakai `/packages`.
- Jangan menaruh data pribadi, nomor telepon, token rahasia, atau kredensial pada URL.
- Normalisasi huruf, garis miring, karakter khusus, dan URL kanonis harus konsisten.
- URL tidak dikenal menghasilkan status yang sesuai; jangan mengalihkan semuanya ke beranda.
- Halaman privat dan portal internal tidak boleh diindeks mesin pencari.
- API publik hanya menyediakan data terbit dan aman untuk publik.

### 13.5 Perilaku navigasi dan tindakan

Setiap menu, kartu, tombol, dan ajakan bertindak harus memiliki tujuan:

- Navigasi menuju rute valid.
- Kartu perjalanan menuju detail berdasarkan slug.
- Pilihan jadwal menuju langkah pemesanan dengan konteks jadwal.
- Pengiriman pemesanan memanggil API dan menampilkan hasil nyata.
- Unggah media CMS/Catalog atau lampiran Finance memanggil API unggahan aman sesuai permission; tidak ada upload bukti pembayaran pelanggan NUN V1.
- Pemeriksaan status menjalankan verifikasi yang disyaratkan.
- Menu admin ditampilkan sesuai izin; endpoint tetap memeriksa izin.

Tidak boleh ada tombol dekoratif yang tampak aktif tetapi tidak memiliki aksi.

Website publik menampilkan Header Navigation dan Footer Navigation sebagai dua kelompok navigasi terpisah. Pengunjung dapat menemukan item yang sama pada kedua kelompok bila Owner mengonfigurasikannya. Perubahan label, tujuan, urutan, status aktif, dan item baru hanya memengaruhi pengunjung setelah mengikuti publikasi CMS dan tersedia pada snapshot publik; UI tidak membaca Navigation source records secara langsung. Header memuat identitas brand/logo dan CTA utama. Footer dapat memuat identitas/deskripsi brand, kontak, media sosial, Footer Navigation, serta tautan kebijakan Privasi, Syarat & Ketentuan, dan Refund. Alamat fisik hanya ditampilkan bila Owner memilih mempublikasikannya. Website publik tidak menampilkan tombol login.

Public API menyediakan `headerNavigation` dan `footerNavigation` sebagai daftar terpisah serta `headerCta` sebagai satu konfigurasi CTA opsional/null. Navigation mendukung `PAGE` (slug Page published), `URL` (URL absolut HTTP/HTTPS), dan `SYSTEM_ROUTE` (key allowlisted; V1: `TRIP_CATALOG`). Frontend memetakan `TRIP_CATALOG` ke route katalog yang sedang digunakan; path aktual tidak disimpan di CMS. `headerCta` tetap hanya mendukung slug Page internal yang published (`PAGE`) atau URL absolut HTTP/HTTPS (`URL`). Frontend merender nilai tampilan publik dan tidak menyusun pengganti otomatis atau mengubah target. Owner dapat mengubah label, target, urutan, menambah, menyembunyikan/menonaktifkan, dan menghapus item Header/Footer melalui CMS. Jika target Page menjadi draft/unpublished/deleted, item disembunyikan dari tampilan publik; source item tetap ada di CMS dengan warning dan tidak dihapus otomatis. Page publik yang tidak published menghasilkan HTTP 404 (kecuali SlugRedirect valid).

#### 13.5.1 Perilaku navigasi V1

- Desktop memakai navbar horizontal biasa dan datar dengan urutan awal `Beranda | Tentang Kami | Paket Trip | FAQ | Kontak`. Label, urutan, visibilitas, dan target item tetap dapat diubah Owner melalui CMS. Navbar desktop sticky; kondisi awal solid atau sedikit translucent, lalu memakai blur halus saat halaman digulir tanpa mengurangi keterbacaan konten.
- V1 tidak menyediakan submenu, dropdown, Mega Menu, accordion navigasi bertingkat, atau panel navigasi bersarang pada desktop.
- Item `Paket Trip` menggunakan `SYSTEM_ROUTE: TRIP_CATALOG` menuju katalog perjalanan. Frontend memiliki mapping routeKey → path; perubahan path katalog hanya mengubah mapping frontend, bukan data CMS. Open Trip, Private Trip, Camping, One Day Trip, dan kategori lain ditemukan melalui filter/pencarian di dalam katalog, bukan melalui submenu navbar.
- CTA Header ditampilkan terpisah di sisi kanan navbar pada desktop; label dan tujuan berasal dari `headerCta` pada konfigurasi CMS yang dipublikasikan. Owner dapat memilih Page internal yang published atau URL absolut HTTP/HTTPS eksternal (termasuk WhatsApp); frontend merender target yang telah divalidasi backend. Jika CTA tidak dikonfigurasi (`null`), frontend tidak membuat CTA pengganti.
- Mobile memiliki pola navigasi dan komposisi Header tersendiri yang terasa seperti aplikasi native; jangan mengecilkan atau memakai ulang navbar desktop, jangan memakai hamburger menu, dan jangan mengganti navbar desktop menjadi drawer/panel hamburger. Navigasi mobile tetap datar dan mengambil item yang sama dari konfigurasi CMS, tetapi interaksi serta layout-nya dirancang khusus untuk layar mobile.
- Presentasi tablet dapat menyesuaikan ruang layar tanpa memperkenalkan submenu atau hierarki item.

#### 13.5.2 Batas CMS dan tanggung jawab frontend

CMS memasok konten serta konfigurasi operasional terstruktur. Frontend memiliki struktur dan komponen UI, layout, responsive behavior, typography, spacing, design system, animasi, interaksi visual, serta presentasi desktop/tablet/mobile. CMS tidak menyediakan free pembuat halaman, seret dan lepas layout editor, dynamic design system editor, atau kendali Owner atas struktur komponen/layout frontend.

Teknologi frontend yang sudah digunakan dipertahankan: tidak ada migrasi ke Flutter, frontend kedua, atau framework mobile terpisah untuk navbar V1. Audit repository frontend baru dilakukan setelah kontrak public API stabil; versi dependency dan kemampuan spesifik belum diverifikasi oleh keputusan ini.

### 13.6 Kebutuhan SEO dan berbagi

API publik menyediakan data untuk frontend membangun judul, deskripsi meta, URL kanonis, Open Graph, data terstruktur yang relevan, slug, status publikasi, gambar utama, teks alternatif, breadcrumb, dan relasi halaman. Fitur artikel/blog publik tidak termasuk V1.

Untuk metadata title/description, frontend memakai metadata khusus halaman atau resource perjalanan bila tersedia dan memakai default global bila metadata khusus tidak tersedia. Metadata khusus tetap berasal dari owner Page/Catalog yang bersangkutan; frontend tidak menggabungkan atau menimpa metadata secara mandiri. Field dan perilaku URL/metadata mengikuti kontrak API yang berlaku; keputusan ini tidak menambah indexing, canonical, Open Graph, atau aturan SEO teknis di luar kontrak.

### 13.7 Hubungan URL dengan API

Frontend mengelola penyajian rute; backend menyediakan data berdasarkan slug dan filter. Contoh rancangan:
Gunakan endpoint kanonis yang sudah ditetapkan pada [Kontrak API CMS/Catalog/Scheduling](../api/APIContracts.md) dan [Kontrak API Booking/Payment](../api/APIContracts.md). Contoh kelompok endpoint meliputi `GET /public/pages/{slug}`, `GET /public/destinations`, `GET /public/travel-products`, `GET /public/departures`, `POST /public/checkout/contexts`, `POST /public/bookings`, dan route payment yang terikat pada Booking. Jangan menggunakan route artikel/blog atau route lama yang tidak tercantum dalam kontrak kanonis.

Path yang tercantum dalam kontrak API merupakan rancangan; keberadaan dokumen tidak membuktikan endpoint runtime sudah diimplementasikan.

## 14. Kriteria Penerimaan dan Kepemilikan

Penerimaan frontend dan skenario pengujian, peramban E2E scenarios, dan release gate dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md) [Testing Strategy](../testing/TestingAndRelease.md). dokumen ini hanya menetapkan UI behavior, consumer integration, accessibility, privacy, dan navigation requirements. Hasil eksekusi dicatat pada T.

## 14. Backup & Pemulihan CMS — Owner workspace

Workspace `/dashboard/system-backup` hanya tampil untuk Owner dengan effective permissions yang sesuai. Admin tidak melihat menu, route, data, atau tindakan backup/restore; backend tetap menolak akses meskipun route dipanggil langsung.

- **Backup:** Owner dapat meminta backup manual, melihat progres/verifikasi, dan mengunduh satu file recovery set terenkripsi. UI menampilkan cakupan database + media, waktu, ukuran, installation label, dan hasil verifikasi. Download memerlukan fresh MFA; file ditandai sensitif dan tidak disimpan di Media Library.
- **Restore upload:** Owner memilih satu file recovery set dari perangkat. Upload menampilkan progres; file disimpan privat oleh backend, bukan melalui CMS Media upload. UI menampilkan pemeriksaan format, instalasi, versi/schema compatibility, integrity/authentication, database/media completeness, restore-role privilege preflight, topology gate, dan alasan penolakan yang aman.
- **Review sebelum restore:** Tampilkan tanggal snapshot, installation label, cakupan/ukuran, serta peringatan jelas bahwa perubahan setelah waktu backup dapat hilang. Owner harus memasukkan alasan dan mengetik konfirmasi yang memuat backup ID. Tombol konfirmasi memerlukan fresh MFA; memilih file atau berhasil verifikasi tidak pernah otomatis menjalankan restore.
- **Interrupted restore retry:** bila proses berhenti sebelum journal/swap dan backend membuktikan database/media target belum diubah, tampilkan status gagal yang dapat ditinjau dan dikonfirmasi ulang oleh Owner. State karantina atau swap tidak pasti tidak menawarkan retry/bypass.
- **Progress dan quarantine:** Setelah konfirmasi, tampilkan fase maintenance, safety backup, staging restore, validation, swap, reconnect, quarantine, dan post-restore review. Jika proses gagal atau hasil tidak pasti, tampilkan status QUARANTINED dan jangan menampilkan tindakan untuk membuka website/worker secara paksa.
- **Interrupted backup recovery:** jika proses backup terputus dan maintenance marker dikarantina, Owner dapat memilih `Pulihkan maintenance`, memberikan alasan + fresh MFA; backend memverifikasi file yang terbentuk, mencatat audit, baru memulihkan worker dan akses aplikasi.
- **Recovery browser capability:** setelah restore confirm, backend mengatur cookie HttpOnly/Secure/SameSite=Strict yang dipakai browser untuk polling status, sign-off, atau rollback. Browser hanya menyimpan restore job ID untuk melanjutkan tampilan; token/capability tidak disimpan di localStorage.
- **Post-restore review:** Recovery workspace terbatas meminta Owner memeriksa identitas Owner/RBAC/MFA, invalidasi session, AuditEvent/Outbox dan side effect provider, media references/scan/publication, Legal Hold/retention/erasure, dan konfigurasi/key. Owner hanya dapat menandatangani pembukaan kembali setelah seluruh pemeriksaan wajib selesai. Jika bukti tidak cukup, layanan tetap quarantine dan UI memberi instruksi eskalasi; tidak ada bypass MFA atau pembuatan akun default.
- **Riwayat:** tampilkan aktor, waktu, jenis operasi, backup ID, status, fase terakhir, dan safe failure code. Jangan menampilkan connection string, credential, encryption key, raw manifest, storage path/key, temporary recovery token, atau internal command output.
- **Availability gate:** bila backend melaporkan deployment tidak mendukung restore CMS (multi-instance/worker boundary tidak terkoordinasi, media bukan local persistent storage, shared control root tidak tersedia, atau PostgreSQL staging/swap tidak diizinkan), UI menampilkan fitur unavailable beserta alasan operasional yang aman. Jangan menyembunyikan kegagalan preflight atau menawarkan restore langsung.

Backup/restore tidak boleh diperlakukan sebagai CMS Page/MediaAsset content. Recovery capability token hanya dipakai di background oleh browser untuk melanjutkan satu restore yang dimulai Owner; token tidak disimpan dalam localStorage, tidak ditampilkan, tidak dapat mengakses data bisnis, dan kedaluwarsa/terpakai setelah sign-off.

## 15. Dokumen induk terkait:

- [Aturan Bisnis](../business/BusinessRules.md)
- [Model Domain](../domain/DomainModel.md)
- [Database Schema](../database/DatabaseSchema.md)
- [Kontrak API](../api/APIContracts.md)
- [Arsitektur Sistem](../architecture/SystemArchitecture.md)
- [Spesifikasi Keamanan](../security/SecuritySpecification.md)
- [Operasional Runtime](../runtime/RuntimeOperations.md)
- [Pengujian dan Rilis](../testing/TestingAndRelease.md)
- [Progress Implementasi](../implementation/ImplementationProgress.md)

## Siklus Preview, Review, dan Perubahan Data Produk

Admin mengelola konten Trip melalui workspace operasional Catalog/Pricing/Itinerary/Media. Pada editor Buat Trip/Edit Trip tersedia checkbox `Wajib isi alamat`, default tidak dicentang. Jika dicentang, alamat wajib untuk semua peserta; jika tidak, alamat opsional. Pengaturan disimpan dalam draft revision dan baru berlaku setelah Preview, Review, dan Publish. Pengaturan ini bukan bagian dari CMS Destinasi dan tidak memeriksa aturan perizinan destinasi. Struktur, jenis field, dan validasi formulir Booking dikendalikan frontend/backend dan tidak dapat diedit melalui CMS. Setiap penyimpanan perubahan yang memengaruhi halaman produk menghasilkan revision draft baru; UI harus memperbarui revision ID aktif dan menandai Preview/Review sebelumnya kedaluwarsa. Preview harus menampilkan satu revision tersimpan secara penuh dengan komponen dan susunan halaman detail publik yang sama, dalam viewport aktual, bersifat privat/read-only, dan tidak memublikasikan konten. Tombol Review hanya tersedia setelah Admin memeriksa Preview revision tersebut; setelah perubahan sumber berikutnya, Admin wajib Preview dan Review ulang. Publish hanya tersedia untuk revision draft terbaru yang sudah direview.

## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

## Spesifikasi frontend Owner — Trip workspace, clean public UI, permission dan read-only

- CMS Product Workspace untuk Trip baru maupun lama menyediakan Create, Save Draft, Edit, Preview/Review, dan Publish eksplisit. Save tidak otomatis publish. Preview menampilkan revision yang tepat dan perubahan setelah preview memerlukan review ulang.
- Trip Availability workspace menyediakan filter ON/OFF, pencarian, alasan OFF, waktu/aktor perubahan, tombol ON/OFF sesuai permission, dan tautan langsung ke editor. Saat Trip OFF, editor tetap dapat digunakan untuk revisi dan preview; publish revisi tidak otomatis mengaktifkan Trip.
- OFF wajib menghilangkan Trip dari seluruh tampilan publik; ON tidak menampilkan badge ON. Website publik tidak pernah memperlihatkan status CMS, revision, draft, atau audit metadata. Trip ON tampil normal tanpa label status.
- UI Admin menampilkan fitur berdasarkan effective permission per akun, tetapi backend tetap otoritatif. Owner memiliki workspace untuk memberi/mencabut permission per Admin.
- Audit workspace hanya menyediakan pencarian/filter/detail baca bagi aktor berizin; tidak ada kontrol edit/delete.
- Finance workspace hanya menyediakan tampilan laporan dan export. Tidak ada inline edit, delete, atau manipulasi angka laporan. Koreksi dilakukan pada workflow sumber yang berwenang dan diaudit.
- First public go-live wajib menggunakan starter pages/konten yang telah lengkap dan disetujui; tidak boleh menampilkan placeholder atau halaman kosong yang termasuk starter content.

### CMS Trip Management dan Trip Availability workspace

- Owner/Admin dengan permission yang sesuai menggunakan satu Trip Management workspace untuk Create Trip, Edit Draft, Preview, Review, Publish, dan Save Draft. Save tidak pernah otomatis Publish.
- Trip baru selalu dibuat sebagai DRAFT. Setelah Preview/Review, Owner/Admin memilih Publish atau tetap menyimpan Draft.
- Trip yang sudah Published dapat dibuka dari Trip Availability workspace melalui aksi Edit. Saat OFF, editor tetap dapat membuat revision baru; Preview/Review/Publish tidak mengubah availability OFF.
- Trip Availability workspace menampilkan publication state dan availability state secara terpisah, alasan OFF, aktor, dan timestamp. OFF/ON memerlukan reason, permission, dan step-up.
- Public website tidak menampilkan badge/status ON/OFF atau tindakan CMS. OFF berarti tidak ada kartu, hasil pencarian, rekomendasi, halaman detail, Departure, maupun checkout publik.
- Menu Trip/Trip Availability/Audit/Finance/Access disaring berdasarkan effective permission per akun. Backend tetap memvalidasi semua tindakan.

## 12. Data izin peserta pada checkout

`hikingBookingCode` bersifat opsional saat checkout. Form tidak boleh memblokir Booking hanya karena kode izin/registrasi belum diterbitkan atau belum tersedia. NUN mengurus registrasi/perizinan sesuai ketentuan destinasi; Admin melengkapi kode resmi setelah tersedia melalui alur Admin yang memiliki otorisasi dan audit trail. Status kosong tidak boleh ditampilkan sebagai izin terpenuhi, dan UI operasional harus membantu Admin mengidentifikasi data izin yang belum lengkap sebelum keberangkatan.

Workspace Permits hanya memperlihatkan peserta aktif dengan Booking terkonfirmasi dan assignment/membership/alokasi aktif pada Departure yang dipilih. Kolomnya adalah reference Booking/peserta, kode izin tercatat atau status “Belum dicatat”, serta waktu versi untuk concurrency. Admin yang memiliki `participant.permit.manage` dapat mencatat atau memperbarui kode dengan konfirmasi simpan; data tidak menampilkan nama, kontak, NIK, alamat, kontak darurat, atau catatan peserta. Penjelasan UI menyatakan bahwa kelengkapan aturan resmi tetap ditentukan dan dikomunikasikan Owner NUN.

## 15. CMS Admin — Booking operational workspace

- Dalam API mode, /dashboard/bookings memakai GET /admin/bookings dan hanya menampilkan Booking yang memiliki confirmed_at dari konfirmasi pembayaran awal terverifikasi. Filter tersebut wajib ditegakkan backend; UI tidak boleh menyaring sendiri atau menampilkan fixture/sample Booking sebagai data operasional.
- Checkout/Booking PENDING_PAYMENT, payment attempt pending/expired, dan checkout yang ditinggalkan tidak ditampilkan pada daftar operasional dan tidak dihitung sebagai peserta terdaftar Departure. Booker tetap dapat membaca status checkout miliknya sendiri melalui PublicBookingAccessGrant.
- Daftar menampilkan reference Booking, waktu konfirmasi, Trip, reference/tanggal Departure, nama tampilan Booker, jumlah peserta, tipe pembayaran DP/FULL, status pembayaran, total Booking, nominal terbayar, dan sisa pembayaran.
- Aksi per Booking menyediakan panel permintaan pembatalan melalui `GET /admin/bookings/{bookingId}/cancellation-requests`. Panel menampilkan scope, participant reference bila ada, waktu pesan diterima, alasan, status, dan alasan keputusan. Admin dengan `booking.cancellation.review` dapat menolak request `SUBMITTED`/`UNDER_REVIEW` memakai alasan 8–240 karakter, fresh MFA step-up 300 detik, CSRF, dan Idempotency-Key. Penolakan hanya mengubah request menjadi REJECTED; Booking, peserta, Departure capacity, PaymentObligation, dan Refund tidak dimutasi.
- UI tidak menyediakan tombol APPROVE. Persetujuan tetap fail-closed sampai Owner/NUN menetapkan scope cancellation dan efek lifecycle Booking/peserta, kapasitas Departure, PaymentObligation, serta Refund; jangan menyimpulkan atau membuat keputusan tersebut di frontend. UI ini hanya membaca dan menolak request yang sudah tercatat; tidak membuat request baru atau portal peserta.
- Status pembayaran ditampilkan dengan label DP Terbayar · Sisa Belum Lunas untuk DP yang telah diterima dan masih memiliki saldo, serta Lunas untuk kewajiban yang telah dibayar penuh. Kondisi anomali yang tidak cocok dengan fakta pembayaran harus ditandai untuk pemeriksaan, bukan disamarkan sebagai lunas.
- Daftar mendukung pencarian reference/Booker/Trip dan pagination. Loading, empty, error, dan permission-denied state harus jelas; angka total/paid/remaining selalu berasal dari backend dan tidak dihitung ulang sebagai fakta finansial di browser.
- Akses daftar memerlukan effective permission booking.read. Response list hanya mengembalikan nama tampilan Booker dan ringkasan transaksi; Booker email/phone dan seluruh PII peserta (termasuk NIK, alamat, kesehatan, kontak darurat, serta kode izin) tidak ditampilkan melalui list ini. Detail peserta dan permit dikerjakan melalui workspace/use case dengan permission dan scope tersendiri.
- Tombol Detail memuat `GET /admin/bookings/{bookingId}` dan menampilkan status Booking, Trip/Departure asal checkout, price line snapshot, refund policy snapshot, serta aggregate PaymentObligation. Response detail tidak menambahkan Booker/participant name atau contact, identity data, provider credentials, atau alokasi peserta; alokasi dan PII tetap melalui use case berizin terpisah.
- Booking yang pernah dikonfirmasi tetap dapat ditemukan pada riwayat setelah perubahan status berikutnya, termasuk pembatalan/penyelesaian. Jangan menghapusnya dari riwayat hanya karena status operasionalnya berubah.

### Sesi Admin dan Owner system authority

- `/auth/me` menyediakan `isOwner` bersama permission efektif dan status MFA. Dashboard menampilkan menu permissioned bagi Admin berdasarkan permission per-user; Owner hanya memperoleh system bypass dan seluruh menu Admin setelah MFA aktif serta sesi MFA terverifikasi. Owner tanpa MFA tidak dapat memasuki Admin workspace.

## Keputusan Owner — Opsi pembayaran checkout berdasarkan cutoff H-3 (2026-12-24)

- Pilihan pembayaran mengikuti kalender Asia/Jakarta dan validasi server pada Departure yang dipilih. Jika masih lebih dari H-7, tampilkan DP 50% dan FULL 100%. Pada H-7 sampai H-3 (inklusif), tampilkan hanya FULL 100% dan jelaskan bahwa Booking baru wajib lunas karena keberangkatan sudah dekat. H-3 pukul 23.59 WIB adalah batas terakhir pembayaran normal untuk peserta DP yang sudah CONFIRMED; mulai H-2 pukul 00.00 WIB, sembunyikan pilihan pembayaran dan tutup Booking normal. Timestamp penerimaan provider terautentikasi menjadi dasar klasifikasi pembayaran tepat waktu, bukan waktu callback diterima.
- Jangan menjadikan jam perangkat sebagai otoritas. Jika kelayakan berubah sebelum submit, backend menolak DP atau Booking yang melewati cutoff dan frontend memuat ulang Departure/checkout state lalu meminta Booker meninjau opsi yang masih tersedia.
- Refund policy tetap ditampilkan/dihitung terhadap tanggal keberangkatan, bukan tanggal booking.

## Reschedule peserta dan pembayaran per peserta — Admin/Booker UI

- Admin Booking detail menampilkan Booking Reference sebagai identitas rombongan dan daftar peserta menggunakan Participant Reference masing-masing. Daftar dikelompokkan menurut Departure assignment aktif; satu Booking boleh tampil pada beberapa cohort Departure.
- Setiap peserta menampilkan current Departure, status ACTIVE/CANCELLED/FORFEITED, hak reschedule (BELUM DIGUNAKAN/SUDAH DIGUNAKAN/TIDAK ELIGIBLE), saldo remainingAmount, paid status, dan deadline H-3 dari assignment aktif. Kode Peserta tidak menjadi credential dan tidak membuka akses mandiri.
- Panel reschedule menerima peserta terpilih, target Departure, waktu pesan WhatsApp diterima (WIB), attestation Admin telah memverifikasi pemohon melalui nomor WhatsApp terdaftar/prosedur setara, dan alasan. UI menampilkan hasil klasifikasi backend per peserta: NORMAL, ADMIN_EXCEPTION, atau REJECTED. UI tidak menghitung atau mengirim flag jalur otoritatif.
- Jalur normal (request diterima pada H-14 sampai H-7 inklusif berdasarkan tanggal kalender Asia/Jakarta; lebih awal dari H-14 ditolak) menampilkan bahwa pelunasan tidak wajib saat perpindahan dan sisa mengikuti H-3 Departure pengganti. Pengecualian Admin via WhatsApp pada H-6 sampai H-0 inklusif (tanggal kalender Asia/Jakarta dan sebelum Departure asal dimulai) menampilkan kebutuhan approval. Sisa wajib lunas/terverifikasi sebelum execute hanya jika Departure target H-3 atau lebih dekat berdasarkan tanggal kalender Asia/Jakarta; target lebih dari H-3 boleh menyisakan saldo dengan deadline H-3 target. Tombol execute dinonaktifkan bila backend menyatakan syarat belum terpenuhi.
- Reschedule rombongan menampilkan daftar peserta yang akan dipindahkan dan peserta yang tertahan beserta alasan; jangan menampilkan hasil seolah seluruh Booking berpindah jika hanya subset eligible yang berhasil.
- Booker payment page tetap berada di balik PublicBookingAccessGrant dan menampilkan Departure aktif setiap cohort peserta. Untuk BALANCE, Booker dapat memilih aggregate collectible balance hanya selama seluruh peserta berada pada satu active Departure cohort; setelah split ke beberapa Departure, pembayaran wajib participantReference tertentu. Nominal selalu berasal dari backend. Tidak ada participant portal/login/public access grant baru.
- Setelah execute, UI refresh cohort Departure, assignment history, saldo/deadline, kapasitas, dan audit status dari API. UI tidak melakukan optimistic mutation atas data finansial/kapasitas.
- Reschedule normal dan operator-assigned rescheduling harus tampil sebagai riwayat/jalur terpisah. Workspace operator cancellation sekarang menampilkan eligibility, offer target, pilihan accept/reject/refund per participantReference, serta status pemrosesan. Paid share tetap hanya terlihat di workflow Finance yang memiliki permission pembayaran. Jangan gunakan form peserta untuk memilih sendiri target operator remedy; jangan auto-resolve offer tanpa keputusan Owner.

## Workspace pembacaan pembayaran

- Daftar transaksi hanya menampilkan PaymentTransaction yang sudah diakui; tahap ditampilkan sebagai DP, Pelunasan, atau Lunas penuh. Setiap baris memuat referensi Booking, perjalanan, paket, Departure, metode pembayaran yang telah diverifikasi, nominal, dan waktu Asia/Jakarta.
- Detail transaksi membedakan status provider dari pencocokan rekening. Provider display data harus berupa allowlist; Snap token, raw webhook, dan payload provider tidak pernah ditampilkan.
- Kewajiban dan alokasi dicari dengan referensi Booking yang mudah dibaca, bukan UUID internal. Rincian menampilkan total Booking dan pembagian gross/paid/remaining per peserta. Nama peserta hanya dimuat jika permission Participants/PII sesuai tersedia; permintaan name-only tidak boleh membaca atau mengembalikan nomor telepon.
- Biaya gateway, pajak atas biaya gateway, dan net settlement tidak boleh diisi dari tarif perkiraan. Jika tidak ada data biaya, tampilkan belum tercatat. Jika grant `finance.reconciliation.read` tersedia, tampilkan baris pencocokan rekening aktual dengan status cocok/dibalik; jangan menyamakan nominal transaksi dengan uang bersih diterima.
- Seluruh waktu transaksi, Departure, dan rekonsiliasi diformat dalam zona `Asia/Jakarta`. Setiap panel tetap tersembunyi bila grant payment terkait tidak tersedia; Owner mengikuti bypass MFA sesuai kontrak backend.

## Pengaturan otomatisasi WhatsApp Owner

- CMS menyediakan Settings → WhatsApp Integration untuk Owner. Koneksi WhatsApp Cloud API dan otomatisasi pesan adalah dua status terpisah: koneksi/credential Meta diprovisikan sekali oleh developer di secret hosting; sakelar Otomatisasi Pesan hanya mengubah `whatsapp.automation.enabled` di CMS.
- Status koneksi ditampilkan sebagai sudah dikonfigurasi/belum dikonfigurasi dan menampilkan nomor tampilan bisnis aktif (display phone number, bukan phone number ID teknis) serta ringkasan persetujuan template Meta (approved/pending/rejected/paused). Token, App Secret, verify token, phone number ID, dan credential lain tidak pernah ditampilkan.
- Sediakan tindakan **Uji Koneksi** dan **Kirim Pesan Uji** yang jelas. Pesan uji hanya dikirim ke nomor penguji yang dipilih Owner, bukan peserta secara default; tampilkan peringatan bahwa pengiriman dapat menimbulkan biaya Meta dan catat hasilnya tanpa menyimpan isi rahasia.
- Sediakan panduan **Ganti Nomor WhatsApp**. Nomor baru harus diverifikasi/diaktifkan melalui Meta dan lulus uji sebelum menjadi nomor aktif; nomor lama tetap digunakan sampai pergantian berhasil. Jangan meminta Owner memasukkan token atau ID teknis.
- Otomatisasi default OFF jika setting belum ada. ON hanya dapat disimpan jika konfigurasi Cloud API dasar tersedia dan template wajib siap. OFF menghentikan enqueue dan pengiriman otomatis baru, tetapi tidak memutus koneksi provider. Ketika ON kembali, hanya kejadian baru yang boleh dijadwalkan; antrean pengingat yang sudah kedaluwarsa selama OFF tidak boleh diputar ulang secara massal.
- Endpoint pengaturan hanya dapat diakses Owner dengan MFA; perubahan ON/OFF memerlukan fresh MFA step-up (maksimal 300 detik), CSRF, dan AuditEvent. Admin lain tidak dapat mengubah sakelar melalui grant permission biasa.

## Input dan tampilan nominal Rupiah (keputusan Owner 2026-12-27)

Semua input nominal harga, biaya, pembayaran, dan Finance memakai digit integer saja (`inputMode=numeric`, tanpa pola pecahan). Jangan tampilkan pilihan atau field mata uang; label menjelaskan Rupiah. Harga dan seluruh nilai transaksi ditampilkan dengan format IDR tanpa digit pecahan. Estimasi DP 50% menggunakan pembulatan half-up ke Rupiah terdekat; nilai final server tetap otoritatif. Currency IDR yang masih ada dalam payload adalah nilai internal tetap, bukan kontrol pengguna.

## Operator cancellation workspace

`DepartureManagementView` memuat `DepartureCancellationWorkspace` untuk membatalkan Departure dan meninjau remedy individual. Semua aksi memakai API backend, permission-aware, StepUp di server, idempotency, loading/error/success state, dan attestation verifikasi nomor WhatsApp terdaftar. Admin memilih replacement per peserta, mencatat ACCEPT/DECLINE atau FULL_REFUND, serta melihat status transaksi remedy tanpa membuka participant PII tambahan. Workspace tidak menerapkan deadline maupun auto-decision. Penawaran WhatsApp cancellation belum dikirim otomatis; outbox integration provider masih harus diverifikasi.
