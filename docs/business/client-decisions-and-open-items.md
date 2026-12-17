# Register Keputusan Bisnis NUN ADVENTURE V1

> Status: register keputusan aktif per 14 Desember 2026. Nama resmi format perjalanan satu hari adalah One Day Trip dan pilihan DP hanya DP 50% atau FULL 100%. Keputusan **CONFIRMED** adalah baseline dan tidak boleh ditanyakan ulang. Butir yang belum final tidak otomatis menjadi pertanyaan meeting. **ENGINEERING** adalah tanggung jawab ZiroCraft.

## 1. Tujuan dan otoritas

Dokumen ini menjadi indeks tunggal keputusan bisnis klien dan batas tanggung jawab. Jika dokumen lama bertentangan, gunakan register ini untuk klasifikasi keputusan; domain/API/implementation specification tetap menjadi sumber detail teknis. Setiap perubahan keputusan harus dicatat dengan tanggal, dampak, dan dokumen turunan yang diperbarui.

- ZiroCraft bertanggung jawab atas arsitektur Core, database, API, workflow teknis, state machine, RBAC/permission, keamanan, validasi, audit, integrasi, testing, deployment, dan mekanisme konfigurasi.
- NUN bertanggung jawab atas kebijakan yang mengubah hasil bisnis: harga/arti komersial, syarat pembatalan/refund, keputusan operasional, konten, dan penetapan staf yang akan diberi akses.
- Jangan meminta NUN merancang struktur database, API, permission matrix, atau mekanisme teknis yang sudah ditetapkan ZiroCraft.

## 2. Keputusan CONFIRMED — jangan ditanyakan ulang

### 2.1 Produk dan ruang lingkup
- Produk adalah Adventure Tour Operator Platform; ZiroCraft memiliki dan memelihara Core yang reusable dan brand-neutral. NUN ADVENTURE adalah klien/reference implementation pertama.
- Open Trip dan Private Trip adalah dua model partisipasi. Camping dan One Day Trip adalah format/pengalaman perjalanan. Nama resmi format perjalanan satu hari adalah One Day Trip; istilah atau label alternatif lain tidak digunakan dalam produk, CMS, website, maupun dokumentasi NUN.
- V1 tidak mencakup merchandise, penyewaan alat mandiri, transportasi/armada mandiri, rental kendaraan, atau inventaris/reservasi penginapan mandiri.
- Transportasi boleh menjadi fasilitas/add-on/komponen paket atau quotation trip bila relevan; penginapan boleh menjadi komponen quotation Private Trip Camping. Tidak ada sistem rental/fleet mandiri.
- Satu Booking berisi satu produk utama, satu Departure, banyak peserta, dan add-on yang melekat pada perjalanan; tidak ada multi-trip cart V1.

### 2.2 Arsitektur, CMS, dan website
- Instalasi klien berdiri sendiri dengan backend, database, deployment, domain, dan kredensial sendiri. Tidak ada shared operational database lintas klien untuk V1.
- Contoh domain deployment yang direncanakan: `nunadventure.com` (website publik), `admin.nunadventure.com` (satu Admin Dashboard), dan `api.nunadventure.com` (API). Domain resmi final dikonfirmasi saat onboarding deployment; Finance tetap modul di Admin Dashboard, bukan aplikasi/subdomain tersendiri.
- CMS adalah structured content management dengan template/field tetap, bukan page builder. Admin dapat membuat/mengedit konten terstruktur, preview, publish, dan unpublish. Tidak dapat mengatur layout bebas atau membuat komponen baru.
- CMS mengelola halaman statis seperti Home, About, Services, Contact, Header/Footer, serta konfigurasi situs. Detail TravelProduct/Open Trip/Private Trip dimiliki Catalog, bukan diduplikasi sebagai CMS Page.
- NUN mengelola konten dan data katalog melalui CMS/Admin yang disediakan. ZiroCraft menyiapkan template, field, validasi, preview, publikasi, dan API.
- Draft tidak mengubah konten publik sampai dipublikasikan. Public API hanya mengembalikan published snapshot yang aman.

### 2.3 Akun awal dan akses
- Setiap instalasi NUN memiliki tepat satu akun bootstrap Owner yang nyata dan menjadi milik NUN.
- Tidak membuat akun dummy, akun contoh, atau akun tambahan palsu.
- Owner mengaktifkan akun melalui provisioning aman dengan kredensial unik/sekali pakai; tidak ada shared default password. Owner kemudian mengundang/membuat Admin dan staf.
- ZiroCraft merancang RBAC, permission, backend guards, default-deny, MFA/step-up, session security, dan audit. NUN hanya menetapkan orang/staf nyata yang perlu diberi akses sesuai tanggung jawab.

### 2.4 Booking dan peserta
- Setiap peserta adalah record individual dengan stable opaque participant reference; peserta tidak digabung berdasarkan nama/NIK. Booker dan peserta adalah peran yang dapat berbeda.
- Data Pemesan wajib: nama lengkap sesuai KTP, nomor WhatsApp (format 08/62/+62 dinormalisasi), dan email.
- Data per peserta wajib: nama lengkap sesuai KTP, tanggal lahir, NIK 16 digit (untuk kebijakan WNI-only V1), gender, nomor WhatsApp peserta, alamat terdaftar untuk kebutuhan SIMAKSI, kode booking pendakian/SIMAKSI resmi, nama kontak darurat, hubungan, dan nomor kontak darurat. Nomor WhatsApp/email pemesan juga wajib. Foto/scan KTP tidak dikumpulkan atau diunggah.
- Catatan kesehatan/alergi bersifat opsional.
- Satu Booker dapat mengisi seluruh form Data Peserta dalam satu sesi checkout, termasuk untuk anggota rombongan yang tidak hadir. Website menampilkan satu bagian/formulir dan membuat satu record individual untuk setiap peserta; seluruh field wajib tetap harus lengkap. Peserta tidak perlu mengisi sendiri, membuka website, login, atau melakukan konfirmasi individual. Tidak ada participant intake link, token undangan, pengiriman ulang link, atau OTP. Booker dapat memakai prefill/copy dari Data Pemesan sebagai kemudahan; lookup ID pihak ketiga hanya tersedia bila integrasi benar-benar dibangun.
- V1 tidak menyediakan akun pelanggan, login/registrasi pelanggan, OTP, atau konfirmasi individual peserta. Booker mengisi seluruh data rombongan dalam satu checkout. Tidak ada integrasi lookup pihak ketiga yang diasumsikan; Booker mengisi seluruh data peserta langsung pada checkout.
- Peserta wajib membawa KTP asli dan dokumen kesehatan saat keberangkatan, mengikuti SOP keselamatan, serta bertanggung jawab atas barang pribadi dan perlengkapan sewaan yang digunakan.
- NIK adalah data identitas sensitif: simpan sebagai string, enkripsi saat tersimpan, tampilkan secara tersamarkan, batasi akses berdasarkan kebutuhan tugas dan scope Booking/peserta/Departure, catat akses, dan redaksi NIK dari log, analytics, serta audit biasa. V1 tidak mengumpulkan foto/scan KTP dan tidak membuat RestrictedEvidenceRecord untuk KTP.
- Format tanggal untuk UI Indonesia adalah DD/MM/YYYY. Tidak ada batas ukuran, MIME, scanner, upload intent, atau penyimpanan file KTP pada V1 karena foto KTP tidak dikumpulkan.
- Semua field peserta yang berstatus wajib dikumpulkan langsung pada checkout sebelum Booking dibuat. Setiap peserta memiliki bagian form dan record sendiri; satu persetujuan Booker pada checkout mencakup kebenaran dan tujuan penggunaan data seluruh peserta. Checkout juga menampilkan Privacy Notice NUN versi yang berlaku; `attestation_text_version` mengidentifikasi versi immutable gabungan teks attestation + Privacy Notice dan `data_attested_at` mencatat waktu acknowledgment oleh Booker. Ini adalah bukti versi pemberitahuan yang ditampilkan, bukan klaim bahwa consent merupakan satu-satunya dasar pemrosesan.
- **Kebijakan identitas V1: WNI-only.** Checkout NUN V1 hanya menerima peserta WNI; kebutuhan bisnis V1 menggunakan input NIK 16 digit; foto/scan KTP tidak dikumpulkan. Ini adalah policy/configuration pada level tenant dan alur checkout, bukan constraint permanen pada shared Core atau database yang mengunci semua tenant sebagai WNI. NIK/KTP tidak otomatis membuktikan kewarganegaraan.
- **Extensibility Core:** model identitas peserta harus tetap nationality-neutral dan tidak menjadikan NIK sebagai satu-satunya identitas yang secara struktural wajib untuk semua instalasi. Jalur identity-document abstraction (misalnya paspor + negara penerbit) tetap menjadi target desain Core. Catatan audit 9 Desember tentang guard KTP_FRONT, `TemporaryRestrictedUpload`, dan nama field alamat adalah snapshot historis sebelum M1A; PR #128 telah menghapus artefak KTP-specific dan mengganti nama field menjadi `registered_address_ciphertext`. Generic identity-document policy lintas instalasi tetap merupakan gap engineering, bukan keputusan bisnis yang belum jelas. NUN V1 tetap memakai policy WNI dan input NIK yang telah dikonfirmasi.
- **Usia peserta V1:** peserta harus sudah berusia minimal 17 tahun pada saat checkout. Usia dihitung server-side dari tanggal lahir dan waktu checkout; peserta di bawah 17 tahun dan parent/guardian attestation tidak didukung pada V1.
- **Foto KTP:** tidak diminta, tidak diunggah, dan tidak disimpan pada V1. Peserta cukup mengetik NIK dan mengisi data identitas yang diwajibkan.
- **Gender:** controlled code `MALE`/`FEMALE`, label UI `Laki-laki`/`Perempuan`; referensi eRinjani TNGR yang ditinjau menggunakan `Male`/`Female`.
- **Persetujuan checkout:** satu pernyataan Booker untuk seluruh data peserta yang diserahkan; server mencatat waktu dan versi teks. Tidak ada klaim bahwa peserta mengonfirmasi sendiri.

### 2.4.1 Kebijakan Privasi dan Hak Customer — acuan NUN ADVENTURE V1

NUN menggunakan kebijakan privasi yang disampaikan Owner sebagai baseline publik V1 dengan rekonsiliasi identitas yang telah diputuskan: **foto/scan KTP tidak dikumpulkan, tidak diunggah, dan tidak disimpan**. Data yang dikumpulkan meliputi:
- Identitas peserta: nama lengkap, NIK yang diketik sebagai teks, tanggal lahir, gender, nomor WhatsApp peserta, dan alamat terdaftar yang diketik bila diwajibkan untuk SIMAKSI/izin; kode booking pendakian/SIMAKSI resmi bila diwajibkan; nama, hubungan, dan nomor kontak darurat. Catatan kesehatan/alergi bersifat opsional. Foto/scan KTP tidak dikumpulkan, diunggah, atau disimpan.
- Kontak Booker: nama, email, dan nomor HP/WhatsApp; kontak peserta juga digunakan sesuai kebutuhan komunikasi trip.
- Pembayaran: metode, jumlah, tanggal, status, dan referensi transaksi yang tervalidasi dari Midtrans. Jangan menyimpan provider secret atau raw webhook payload sebagai customer payment history.

Tujuan penggunaan: memproses Booking/trip; mengirim notifikasi dan reminder melalui email/WhatsApp; serta membantu NUN melakukan verifikasi identitas peserta saat keberangkatan. Verifikasi dan koordinasi keberangkatan adalah tanggung jawab operasional NUN di luar Core; Core tidak menambahkan attendance/check-in workflow.

Penyimpanan menggunakan database internal instalasi NUN dengan enkripsi dan akses terbatas kepada Admin/staf yang memang berwenang. Ini adalah persyaratan keamanan, bukan klaim bahwa deployment telah selesai: sebelum go-live wajib diverifikasi enkripsi field sensitif, enkripsi database/storage/backup at rest, TLS in transit, least-privilege access, masking, dan audit akses. NIK tetap ciphertext, masked by default, dan tidak masuk log/analytics.

**Retensi operasional peserta:** data peserta trip dipertahankan sekurang-kurangnya **12 bulan kalender setelah trip selesai** untuk arsip operasional. Ini adalah minimum bisnis NUN, bukan instruksi menghapus otomatis tepat pada bulan ke-12. Permintaan penghapusan setelah trip harus ditinjau per kategori, tujuan yang masih sah, Legal Hold, dan kewajiban audit/keuangan; hapus atau anonimisasi data yang memang sudah boleh dilepas, tetapi pertahankan fakta keuangan/audit dan data minimum yang masih wajib disimpan. Retensi finansial tidak mengikuti TTL PII peserta. Booking yang berakhir tanpa trip memerlukan pemetaan retention-start event lifecycle tersendiri sebelum policy terkait diaktifkan.

Customer dapat meminta akses/melihat data pribadi dan meminta penghapusan setelah trip melalui email atau WhatsApp resmi NUN. NUN menerima dan memverifikasi permintaan melalui kanal tersebut; Admin yang berwenang memproses akses/export atau erasure/anonimisasi secara scoped dan tercatat. V1 tidak menambahkan customer account/portal baru. Permintaan tidak otomatis menghapus data sebelum verifikasi identitas, pemeriksaan kewajiban retensi/Legal Hold, dan audit selesai.

Kontak privasi menggunakan email resmi `nalurinegriadventureindonesia@gmail.com` dan WhatsApp `085782002725`, diterima dari Owner pada 10 Desember 2026. Nilai ini menjadi konfigurasi CMS/SiteConfiguration, bukan konstanta backend. Normalisasi WhatsApp ke E.164 dan verifikasi kanal wajib dilakukan sebelum publish produksi. Alamat publik tidak ditampilkan sampai NUN mengonfirmasikannya.

### 2.5 Pembayaran
- Seluruh proses pembayaran pelanggan berlangsung di website NUN dalam alur Booking/Checkout yang sama. Setelah Booking dibuat, pelanggan tetap berada di website untuk melihat instruksi pembayaran, memilih metode yang tersedia, dan memeriksa status pembayaran. NUN V1 menggunakan Midtrans; pelanggan tidak mengunggah bukti transfer/payment proof ke sistem. V1 tidak menggunakan payment link terpisah atau mengharuskan pelanggan berpindah ke situs lain untuk menyelesaikan proses pembayaran.
- Halaman/instruksi pembayaran adalah halaman website NUN yang terhubung ke Booking, bukan URL pembayaran eksternal yang dikirim lewat WhatsApp/email. Integrasi provider harus mengikuti prinsip pengalaman tetap di website; jangan mengasumsikan hosted checkout/redirect eksternal.
- Semua produk Open Trip dan Private Trip mendukung DP.
- Payment plan V1: `FULL` = 100% sekaligus; `DEPOSIT_AND_BALANCE` = satu pembayaran DP tepat **50%**; pilihan DP yang disediakan sistem hanya **50%**, lalu satu kali pelunasan seluruh sisa collectibleBalance peserta ACTIVE. Jika peserta CANCELLED, unpaid remainingAmount miliknya langsung dikeluarkan dari collectibleBalance; peserta ACTIVE lain tidak menanggungnya. Paid-share peserta CANCELLED mengikuti refund schedule yang telah disepakati. Tidak ada nominal DP bebas, pilihan 80%/90%, atau cicilan tahap ketiga.
- Pilihan pembayaran yang ditampilkan pada frontend hanya **FULL 100%** atau **DP 50%**. Kebijakan bisnis V1 menetapkan **DP tepat 50%**; tidak ada pilihan DP 60%, 70%, persentase lain, atau nominal bebas. Booker hanya memilih `paymentPlan`; backend otomatis menghitung DP tepat 50% dari total Booking menggunakan pembulatan mata uang. Request tidak menerima `depositPercentage` atau `depositAmount` dari client.
- Satu Booking memiliki satu PaymentObligation untuk total tagihan dan satu transaksi provider agregat per tahap pembayaran. Walaupun demikian, Core wajib menyimpan atribusi/alokasi nominal internal per peserta agar pembatalan, refund, pelunasan, dan forfeiture dapat dihitung per peserta. Alokasi bukan transaksi provider individual dan tidak menyatakan siapa yang secara pribadi mengirim uang. Rincian algoritme, pembulatan, rekonsiliasi, dan koreksi audit merupakan tanggung jawab engineering ZiroCraft.
- Batas pelunasan: paling lambat H-3 sebelum keberangkatan.
- **Booking confirmation:** pembayaran awal agregat pada tingkat Booking yang berhasil diverifikasi otomatis mengubah Booking menjadi `CONFIRMED`: DP 50% atau FULL 100%. Status Booking terpisah dari status PaymentObligation; Booking dapat `CONFIRMED` sementara PaymentObligation `PARTIALLY_PAID` sampai saldo dilunasi. Sistem menjalankan transisi Booking secara atomik. Peserta menjadi eligible untuk manifest melalui pembacaan Booking terkonfirmasi dan CapacityAllocation; tidak ada registrasi Operations atau attendance write. Sisa DP tetap jatuh tempo H-3.
- Midtrans dipilih sebagai provider pembayaran V1 untuk QRIS, Virtual Account, dan e-Wallet. Integrasi gateway otomatis termasuk dalam harga pembangunan; biaya transaksi/provider menjadi tanggungan NUN. Akun merchant belum dimiliki NUN; onboarding menggunakan dokumen Owner dan rekening settlement atas nama Owner. Metode tidak boleh diklaim aktif sebelum onboarding, konfigurasi, webhook, dan pengujian selesai.
- Rekonsiliasi manual tetap didukung sebagai tindakan Admin atas transaksi nyata yang diverifikasi melalui mutasi rekening/dashboard provider. Admin mencatat fakta transaksi, actor, waktu, referensi, alasan, dan audit melalui Dashboard; proses ini bukan upload bukti pembayaran oleh pelanggan.
- NUN V1 tidak menyediakan customer payment-proof upload, PaymentSubmission, atau purpose `PAYMENT_PROOF`. Status pembayaran berasal dari fakta transaksi Midtrans yang tervalidasi atau rekonsiliasi manual Admin atas dana yang benar-benar diterima. Under/overpayment atau tahap/nominal tidak cocok masuk exception/review dan tidak otomatis dianggap lunas.
- FULL tetap tersedia bersama DP. Semua Open Trip dan Private Trip mendukung pilihan DP; jangan mengubahnya menjadi DP-only tanpa keputusan baru.

### 2.6 Pembatalan oleh NUN
- Jika NUN membatalkan trip karena cuaca/force majeure/kuota tidak terpenuhi atau alasan pembatalan operator yang tercakup dalam keputusan ini, pelanggan memilih: refund 100% dari dana yang telah diterima tanpa potongan, atau reschedule ke tanggal lain tanpa biaya tambahan.
- Ini tidak menetapkan kebijakan pembatalan yang diminta peserta sendiri.

### 2.7 Pembatalan yang diminta peserta — keputusan Owner 9 Desember 2026
- Kebijakan mengikuti acuan Tigadewa Adventure.
- Dasar persentase refund adalah nominal yang benar-benar telah dibayarkan peserta yang membatalkan, bukan total harga Booking.
- H-14 atau lebih awal: refund 100% dari nominal yang telah dibayarkan.
- H-13 sampai H-7: refund 50% dari nominal yang telah dibayarkan.
- Di bawah H-7 sampai hari keberangkatan (termasuk H-0): tidak ada refund; dana yang telah dibayarkan hangus.
- Jika satu peserta dari Booking rombongan membatalkan, kebijakan refund dihitung hanya untuk pembayaran yang dapat diatribusikan kepada peserta tersebut. Slot peserta yang membatalkan hangus; tidak dialihkan otomatis. Perlakuan kapasitas tersisa untuk penjualan kembali mengikuti keputusan operasional NUN.
- Reschedule maksimal satu kali, diajukan paling lambat H-7 sebelum keberangkatan awal, tanpa biaya tambahan, mengikuti ketersediaan jadwal, dan harga jadwal pengganti dianggap sama. Tidak ada penagihan/pengembalian selisih harga.
- Refund 50% pada rentang H-13 sampai H-7 merupakan 50% dari nominal yang telah dibayar untuk peserta terkait, bukan 50% dari total Booking. Nominal eligible dihitung sistem dari policy snapshot dan paid-share; Admin hanya menyetujui atau menolak hasil tersebut, bukan mengurangi/menentukan nominal secara discretionary. Satu Refund yang disetujui memiliki satu payout sukses; percobaan payout gagal dicatat terpisah. Multiple successful payout untuk satu Refund tidak diaktifkan.

### 2.8 Kanal operasional refund
- V1 tidak menyediakan public refund request form. Pelanggan menghubungi kanal resmi NUN; Admin mencatat dan memproses permintaan di Dashboard.
- Refund approval, payout attempt, dan payout yang benar-benar berhasil adalah fakta terpisah. Payout manual dicatat dengan reference dan bukti transfer.
- Finance V1 adalah operational recordkeeping/reconciliation, bukan ERP/general ledger/full accounting.

### 2.9 Kedaluwarsa Booking dan pelunasan H-3
- **Payment instruction expiry:** instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak instruksi berhasil diterbitkan setelah transaksi Booking commit. Berlaku untuk Open Trip dan Private Trip yang ditawarkan/dipilih melalui website publik; tidak dibedakan berdasarkan format Camping, One Day Trip, atau format perjalanan lainnya.
- Timer berlaku setelah Booker menyelesaikan seluruh data checkout dan sistem menerbitkan instruksi pembayaran QRIS, Virtual Account, atau e-Wallet. Jika belum ada pembayaran yang terverifikasi sampai batas waktu, Booking menjadi `EXPIRED` dan kapasitas yang ditahan dilepas.
- **Late payment:** pembayaran yang benar-benar terjadi setelah deadline tidak mengaktifkan kembali Booking secara otomatis. Sistem menandainya untuk rekonsiliasi; Admin memeriksa status transaksi dan ketersediaan kapasitas. Jika tidak dapat dipenuhi, dana ditangani melalui prosedur refund yang berlaku. Callback terlambat yang membuktikan transaksi provider berhasil sebelum deadline harus dibedakan dari pembayaran yang benar-benar dilakukan setelah deadline.
- **Pelunasan H-3 — keputusan Owner 9 Desember 2026:** jika peserta tidak melunasi sisa kewajiban teralokasinya sampai tenggat H-3, peserta terkait dinyatakan hangus, slot peserta tersebut hangus, seluruh paid-share peserta tersebut hangus tanpa refund, dan unpaid remainingAmount tidak lagi ditagih. Peserta lain dalam Booking yang sama tidak otomatis ikut hangus jika kewajiban mereka telah dipenuhi. Tidak ada toleransi otomatis karena peserta masih berkomunikasi dengan Admin. Aturan ini berbeda dari expiry 15 menit yang hanya berlaku untuk instruksi pembayaran awal FULL/DEPOSIT.
- **Pembatalan mengikuti tabel kebijakan refund yang sama:** H-14 atau lebih awal = 100%; H-13 sampai H-7 = 50%; di bawah H-7 sampai H-0 = 0%. Dengan demikian pembatalan pada H-0 juga menghasilkan refund 0% dan slot peserta hangus. Aturan forfeiture karena tidak melunasi H-3 adalah sebab/status bisnis yang terpisah, tetapi konsekuensi dana dan slot untuk peserta yang bersangkutan juga hangus tanpa refund.

### 2.10 Operasional PRE_TRIP dan roster kru — keputusan scope terkonfirmasi
- SG-003 V1 hanya memakai konten editorial paket yang sudah ada untuk panduan peserta; koordinasi peserta/kru tetap offline. Tidak ada PRE_TRIP checklist, readiness, evidence center, approval, atau READY gate.
- SG-004 V1 menyediakan pencatatan roster kru sederhana per Departure di Admin: CrewProfile, role label bebas, dan catatan opsional. Konfirmasi/availability tetap offline; tidak ada role catalogue, multi-role/overlap/buffer engine, atau handoff otomatis.
- Kedua arah ini sudah direkonsiliasi melalui keputusan penyederhanaan operasional V1. Jangan menanyakan kembali keputusan fitur yang telah dikeluarkan dari V1.

## 3. STATUS SETELAH PERTEMUAN OWNER — 9 DESEMBER 2026

**Tidak ada keputusan bisnis V1 yang saat ini menahan desain sistem.** Penanganan peserta ketika perjalanan yang sudah dimulai dihentikan (`Departure ABORTED`) merupakan urusan operasional/internal NUN di luar workflow Core V1. Perlakuan unpaid share peserta CANCELLED telah dikonfirmasi Owner pada 10 Desember 2026 dan dicatat sebagai keputusan CLOSED. Butir administratif dan pekerjaan engineering lain tidak perlu dibuka ulang.

### 3.1 Keputusan pembatalan peserta dan refund — CONFIRMED
- Mengikuti kebijakan Tigadewa Adventure: H-14 atau lebih awal refund 100%; H-13 sampai H-7 refund 50%; di bawah H-7 sampai H-0 refund 0%.
- Persentase dihitung dari nominal yang telah dibayarkan untuk peserta yang membatalkan, bukan total harga Booking.
- Nominal eligible Refund dihitung backend dari policy snapshot dan paid-share peserta. Admin hanya dapat menyetujui nominal hasil perhitungan tersebut atau menolak pengajuan; Admin tidak dapat mengurangi/menentukan nominal secara discretionary. Jika policy menghasilkan 0%, tidak dibuat Refund payout/reservation bernilai nol.
- Pembatalan satu peserta dalam Booking rombongan hanya berlaku untuk peserta tersebut. Slotnya hangus dan tidak dialihkan otomatis. Perlakuan penjualan kembali kapasitas yang tersisa merupakan keputusan operasional NUN.
- Reschedule maksimal satu kali, diajukan paling lambat H-7 sebelum jadwal awal, tanpa biaya tambahan, mengikuti ketersediaan, dan harga jadwal pengganti sama.
- Refund pada rentang H-13 sampai H-7 adalah 50% dari nominal yang telah dibayar peserta terkait. Satu Refund memiliki satu payout sukses; percobaan payout gagal dicatat terpisah. Multiple successful payout untuk satu Refund tidak termasuk V1.
- Pembatalan H-0 tidak mendapat refund dan slot peserta hangus.
- Pada pembatalan Departure oleh NUN sebelum trip dimulai, Booker dihubungi melalui kanal operasional resmi; pilihan FULL_REFUND/RESCHEDULE disampaikan ke NUN dan dicatat oleh Admin berwenang. Tidak ada customer account, OTP, customer portal, atau public resolution endpoint.

### 3.2 Pelunasan H-3 — CONFIRMED
- Jika sisa pembayaran peserta tidak dilunasi sampai H-3, peserta tersebut hangus, slotnya hangus, dan seluruh dana yang telah dibayarkan untuk peserta tersebut hangus tanpa refund. Peserta lain dalam Booking yang sama tidak otomatis ikut hangus jika kewajiban mereka telah dipenuhi.
- Tidak ada toleransi otomatis karena peserta masih berkomunikasi dengan Admin.
- Aturan ini berbeda dari expiry 15 menit untuk instruksi pembayaran awal FULL/DEPOSIT.

### 3.3 Onboarding dan informasi administratif — bukan keputusan desain
- Akun merchant Midtrans NUN belum tersedia. Pendaftaran dan verifikasi merchant dilakukan menggunakan identitas/dokumen usaha Owner; rekening pencairan menggunakan rekening atas nama Owner.
- Integrasi Midtrans otomatis termasuk dalam harga pembangunan yang disepakati, dengan metode pembayaran mengikuti hasil aktivasi merchant dan ketersediaan pada akun NUN. Biaya transaksi/provider ditanggung NUN.
- Domain dan hosting **di luar** harga pembangunan Rp7.800.000 dan dibayar terpisah oleh NUN.
- Kontak resmi untuk frontend telah diterima Owner pada 10 Desember 2026: Instagram `nunadventure`, TikTok `nunadventureindonesia`, WhatsApp `085782002725`, dan email `nalurinegriadventureindonesia@gmail.com`. Nilai tersebut menjadi seed `SiteConfiguration`/CMS, bukan konstanta backend; normalisasi WhatsApp ke E.164 dan verifikasi kanal dilakukan sebelum publish produksi. Alamat publik masih perlu dikonfirmasi bila ingin ditampilkan.
- Identitas brand final, logo, dan aset brand dikumpulkan sebagai materi onboarding. UI/UX dan struktur website dirancang ZiroCraft dengan Tiga Dewa Adventure sebagai referensi.
- Konten halaman, foto/video, paket, destinasi, itinerary, inclusions/exclusions, galeri, profil perusahaan, dan informasi bisnis dikelola NUN melalui CMS/Catalog setelah sistem tersedia.

### 3.4 Hal yang tidak memblokir desain atau dokumentasi V1
- SLA pengembalian dana tidak dijanjikan sebagai komitmen publik sampai NUN menentukan target. Finance V1 tetap dapat mencatat persetujuan dan payout aktual tanpa mengotomatisasi janji SLA.
- Penyesuaian harga Meeting Point dikonfigurasi oleh ZiroCraft. Jika NUN tidak menetapkan biaya khusus untuk pilihan Meeting Point, nilai awal tetap nol; konfirmasi nilai dapat dilakukan saat konfigurasi katalog tanpa menghambat desain.
- Retensi mengikuti kewajiban hukum yang berlaku dan kebijakan retensi yang dapat dikonfigurasi. Kewajiban khusus dari NUN dicatat saat onboarding/legal review; NUN tidak diminta merancang mekanisme teknis retensi.
- Persyaratan dokumen khusus gunung/izin hanya ditambahkan jika NUN menyampaikan ketentuan resmi spesifik. Tidak ada upload foto KTP pada V1; peserta cukup memasukkan NIK.

### 3.5 Kesimpulan untuk pertemuan Owner
Tidak ada pertanyaan keputusan bisnis tambahan untuk workflow Core terkait TripExecution ABORTED. Penanganan peserta dan konsekuensi komersial saat perjalanan yang sudah dimulai dihentikan tetap menjadi SOP/internal NUN, di luar otomasi Core V1. Perlakuan unpaid share peserta CANCELLED sebelum H-3 telah CLOSED pada 10 Desember 2026. Kontak sosial/WhatsApp/email telah diterima sebagai seed konfigurasi frontend; brand asset, dokumen merchant, alamat publik (jika digunakan), serta detail domain/hosting tetap materi onboarding/administrasi.

## 4. Tanggung jawab engineering ZiroCraft

- Membangun satu alur website publik dari detail perjalanan → pemilihan paket/Departure/Meeting Point/peserta/add-on → checkout → pembayaran di website → status Booking. Jangan membuat payment link atau participant intake link terpisah.
- Menampilkan formulir setiap peserta secara terpisah pada checkout; seluruh formulir boleh diisi Booker. Setiap peserta memperoleh record sendiri dan satu attestation Booker mencakup seluruh data yang dikirim. Tidak ada konfirmasi individual peserta.
- OTP bukan kebutuhan checkout pelanggan. MFA/TOTP untuk akun staf/Admin dan tindakan internal sensitif merupakan kontrol keamanan terpisah; jangan menjadikannya hambatan pendaftaran pelanggan.
- Menentukan model data, migration, kontrak API, transaction boundary, locking, idempotency, Outbox, implementasi transisi state, katalog RBAC/permission, authorization guard, MFA/step-up, enkripsi, masking, redaksi audit, isolasi storage, malware scanning, backup/restore, monitoring, CI, pengujian, deployment, dan rollback.
- M1A pada PR #128 telah membersihkan guard KTP-specific dari SG-001 dan mempertahankan NIK/alamat terdaftar sebagai data teks terenkripsi untuk NUN V1. Abstraksi identity-document policy generik lintas instalasi tetap menjadi target engineering sebelum Core dipakai untuk kebutuhan dokumen identitas klien lain.
- Persistence dan backend CRUD `DepartureCrewRosterEntry` telah tersedia pada `main` melalui M2E; jangan menggunakan ulang `CrewAssignment` yang terikat pada eksekusi. Guard nama Booker tidak kosong telah tersedia melalui M1B.
- Menetapkan allowlist status teknis. Transisi yang bergantung pada policy harus diberi parameter/guard dan tidak boleh menyimpulkan hasil bisnis yang belum diputuskan.
- Checkout/API hanya menerima pilihan `paymentPlan=FULL` atau `paymentPlan=DEPOSIT_AND_BALANCE`. Untuk DEPOSIT_AND_BALANCE, backend otomatis menghitung `depositAmount` tepat 50% dari total Booking tepercaya. Client tidak mengirim `depositPercentage` maupun `depositAmount`; FULL tetap membayar 100%.
- Admin UI tidak boleh mengandalkan tombol tersembunyi sebagai otorisasi. Backend menegakkan permission pada setiap request.
- Permukaan publik tidak boleh mengekspos PII peserta, draft, bukti pembayaran/refund, record Finance, data privat kru, atau catatan internal.
- Manifest peserta menampilkan peserta terdaftar dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat. Konfirmasi kehadiran fisik dan koordinasi peserta tetap menjadi tanggung jawab operasional NUN di luar Core. Departure History dan Restricted Evidence Archive tetap terpisah dari data operasional dan audit biasa.
- ID stabil bersifat opaque UUID; NIK tidak pernah menjadi key.
- Eksekusi retensi, Legal Hold, propagasi expiry/penghapusan backup, dan workflow erasure merupakan mekanisme engineering. NUN telah menetapkan minimum 12 bulan kalender setelah trip selesai untuk arsip operasional data peserta; NUN/legal owner masih harus menyetujui dasar hukum formal dan kategori/masa retensi finansial atau pengecualian lain sebelum policy terkait ACTIVE.

## 5. Dokumen kanonis terkait

- [Business workflows](business-workflows.md)
- [Domain model and data ownership](../domain/domain-model-and-data-ownership.md)
- [Transaction specifications](../domain/transaction-specifications.md)
- [Status and lifecycle catalog](../domain/domain-model-and-data-ownership.md)
- [Booking/Payment API contracts](../api/api-contracts-booking-payment-v1.md)
- [Refund and cancellation contracts](../domain/transaction-specifications.md)
- [Implementation readiness](../implementation/implementation-readiness-matrix.md)
- [SG-001 Booking and Public Checkout Design](../implementation/booking-public-checkout-design.md)
- [Alur Bisnis](./business-workflows.md) — batas operasi manual/Core, PRE_TRIP, manifest, dan roster Departure.
- [SG-004 Minimal Departure Crew Roster](../implementation/departure-crew-roster-specification.md) — kontrak roster sederhana yang sudah ditetapkan; persistence dan backend CRUD tersedia pada `main` melalui M2E. UI Admin dan verifikasi staging/deployment tetap gerbang terpisah.
- [SG-008 CMS Media Purpose and Domain Isolation Design](../implementation/cms-media-purpose-isolation-design.md)



## Keputusan Owner — Modul Profil Tim dan Pemandu (10 Desember 2026)

- Modul direktori publik Tim/Pemandu ditambahkan ke scope V1 dan termasuk dalam nilai proyek Rp7.800.000 sebagai bagian CMS terstruktur.
- Website memiliki halaman daftar tim dengan filter kategori Guide, Asisten, Porter, Dokumenter, dan Admin; kartu profil; serta halaman detail profil.
- Profil dikelola Admin melalui CMS, termasuk foto, nama, jabatan, biografi, pengalaman, jumlah trip, statistik rating/review, spesialisasi, sertifikasi/kredensial, status publikasi, dan urutan tampilan.
- Statistik rating/review, pengalaman, dan trip count pada V1 merupakan nilai editorial yang diinput/diverifikasi Admin; tidak ada sistem review pelanggan atau agregasi otomatis.
- Detail profil menyediakan CTA WhatsApp dengan kosa kata milik NUN sendiri. Label CTA: **Konsultasi Private Trip**. Pesan menyebut nama profil anggota tim yang sedang dilihat saja (tanpa jabatan/peran), lalu meminta informasi tujuan/gunung, tanggal rencana, jumlah peserta, dan durasi perjalanan. Nomor tujuan adalah kontak WhatsApp resmi NUN dari `SiteConfigurationRevision` published; frontend tidak boleh menyusun nomor atau pesan sendiri.
- CTA hanya membuka WhatsApp; tidak membuat Booking, PrivateTripRequest, Offer, capacity allocation, PaymentObligation, pembayaran, atau penugasan guide.
- Profil publik adalah aggregate CMS terpisah dari CrewProfile/DepartureCrewRosterEntry operasional dan tidak menciptakan User/Role Identity.
- Scope tidak mencakup sistem review pelanggan, kalender ketersediaan, HR, assignment guide, atau booking guide otomatis.
- ZiroCraft bertanggung jawab atas desain Core, schema, API, authorization, dan implementasi; NUN menyediakan serta memverifikasi data/foto/kredensial profil dan kontak resmi.

## KEPUTUSAN CLOSED — unpaid share saat peserta CANCELLED sebelum H-3 — 10 Desember 2026

Jika pembatalan satu peserta disetujui sebelum H-3, seluruh unpaid `remainingAmount` peserta tersebut langsung dikeluarkan dari `collectibleBalance`/tagihan BALANCE Booking. Tidak ada kewajiban bagi peserta ACTIVE lain untuk menanggung unpaid share tersebut; tidak ada penagihan sisa atas nama peserta CANCELLED. Gross `PaymentObligation.amount_due` dan transaksi provider historis tetap menjadi snapshot/fakta agregat dan tidak ditulis ulang. Paid-share peserta CANCELLED tetap dihitung secara individual dan refund mengikuti policy snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0%. Slot peserta hangus dan tidak dialihkan otomatis. Pada H-3 atau lebih dekat, tidak ada refund; unpaid remainder tetap dihapus dari collectibleBalance dan slot hangus. Status peserta tetap terminal `CANCELLED`.

Keputusan ini dikonfirmasi Owner pada 10 Desember 2026. Engineering harus memperbarui collectibleBalance dan merevoke/supersede PaymentInstruction BALANCE yang stale secara atomik/idempoten setelah cancellation disetujui.

## Batas operasional internal — Departure ABORTED

Jika TripExecution telah dimulai lalu operasi dihentikan, NUN menangani peserta, komunikasi, dan remedy komersial melalui SOP/internal mereka. Core V1 tidak menyediakan workflow remedy ABORTED, kalkulasi kompensasi, refund otomatis, reschedule otomatis, atau perubahan Booking/capacity akibat abort. Core hanya mencatat fakta lifecycle `TripExecution ABORTED`, `Departure ABORTED`, dan Departure History sesuai kontrak Operations. Penanganan internal NUN tidak menjadi OPEN DECISION atau acceptance scope sistem.


### Materi kontak resmi untuk konfigurasi frontend — diterima 10 Desember 2026

Owner telah memberikan akun Instagram `nunadventure`, TikTok `nunadventureindonesia`, WhatsApp `085782002725`, dan email `nalurinegriadventureindonesia@gmail.com`. Nilai ini merupakan data konten/konfigurasi instalasi NUN, bukan konstanta backend, credential autentikasi, atau keputusan schema. Simpan pada field SiteConfiguration yang sesuai dan tampilkan hanya dari published revision. Nomor WhatsApp perlu dinormalisasi ke E.164 (perkiraan format Indonesia `+6285782002725`) dan diverifikasi oleh Owner sebelum link `wa.me` produksi diaktifkan. Akun sosial ditautkan sebagai URL profil publik yang tervalidasi; email dipakai sebagai kontak publik hanya sesuai persetujuan Owner.

## Keputusan SG-001 dan SG-008 yang disetujui

<!-- consolidated-sections: docs/business/nun-schema-gap-decision-brief.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 1. SG-001 — Booking dan Checkout Publik

#### 1.1 Kebijakan kewarganegaraan V1 dan kemungkinan dukungan WNA di masa depan

- **Keputusan V1 yang sudah ditetapkan:** checkout NUN V1 hanya menerima WNI. Jangan menambahkan field `region`, pemilih kewarganegaraan, unggahan paspor, atau alur validasi WNA pada V1.
- **Arah engineering:** kebijakan WNI-only adalah aturan kelayakan untuk instalasi NUN V1, bukan batas permanen database Core. Representasi identitas peserta harus dipisahkan dari representasi dokumen identitas agar dukungan WNA dapat ditambahkan melalui perubahan terencana di masa depan, misalnya jenis dokumen dan negara penerbit. NIK tidak boleh menjadi kunci identitas universal.
- **Status:** keputusan WNI-only sudah CONFIRMED dalam Register Keputusan Bisnis. Jangan meminta konfirmasi ulang kepada NUN dan jangan meminta NUN memilih struktur database.

#### 1.2 Usia peserta dan checkout rombongan yang diisi Booker — sudah diputuskan

- **Baseline V1:** peserta harus sudah berusia minimal 17 tahun pada saat checkout dan memiliki KTP. Peserta di bawah 17 tahun serta persetujuan orang tua/wali berada di luar cakupan V1. Usia dihitung di server berdasarkan tanggal lahir pada waktu checkout.
- **Keputusan:** satu Booker dapat mengisi dan mengirim seluruh data wajib setiap peserta dalam checkout yang sama, termasuk peserta yang tidak hadir secara fisik saat pemesanan. Setiap peserta tetap memiliki record individual dengan data lengkap. Peserta tidak perlu membuka website, login, atau melakukan konfirmasi sendiri.
- **Tanggung jawab sistem:** menyediakan formulir peserta yang dapat diulang, memvalidasi field wajib setiap peserta, dan mencatat satu pernyataan Booker untuk seluruh data rombongan. Jangan membuat OTP peserta, akun pelanggan, undangan, atau alur konfirmasi mandiri peserta.

#### 1.3 Pilihan gender — sudah diputuskan

- **Keputusan:** gunakan kode terkontrol `MALE` dan `FEMALE`, dengan label UI Bahasa Indonesia **Laki-laki** dan **Perempuan**.
- **Referensi:** panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male` dan `Female`. Persyaratan izin tujuan tertentu hanya ditinjau jika NUN menunjukkan ketentuan resmi yang benar-benar berlaku.

#### 1.4 Foto KTP — tidak dikumpulkan pada V1

- **Keputusan Owner 9 Desember 2026:** tidak ada upload foto/scan KTP depan maupun belakang. Peserta cukup mengetik NIK 16 digit dan mengisi data identitas lainnya.

### 2. SG-008 — Media CMS

Tidak ada keputusan kebijakan bisnis NUN yang diperlukan untuk desain isolasi tujuan media. ZiroCraft bertanggung jawab menetapkan klasifikasi teknis, batas domain, dan penegakannya.

NUN nantinya menetapkan staf nyata yang perlu memperoleh akses sesuai tanggung jawabnya. ZiroCraft menyediakan permission dan mekanisme pembatasannya. Penetapan staf tidak mengubah batas tujuan media pada database.

## Context and provenance migrated from Ringkasan Keputusan NUN ADVENTURE untuk Rekonsiliasi Kesenjangan Skema

<!-- consolidated-preamble: docs/business/nun-schema-gap-decision-brief.md -->

# Ringkasan Keputusan NUN ADVENTURE untuk Rekonsiliasi Kesenjangan Skema

> Tujuan: ringkasan referensi agar keputusan bisnis yang memang menjadi kewenangan NUN tidak tercampur dengan keputusan teknis ZiroCraft.
>
> Register utama keputusan bisnis adalah [Register Keputusan Bisnis NUN ADVENTURE V1](./client-decisions-and-open-items.md). Dokumen ini tidak membuat keputusan baru dan tidak menggantikan register tersebut. Arsitektur teknis, desain database, kontrak API, kontrol keamanan, batas transaksi, serta pilihan implementasi merupakan tanggung jawab ZiroCraft. Pelacakan kehadiran fisik berada di luar Core V1; manifest peserta diturunkan dari Booking terkonfirmasi dan alokasi kapasitas yang memenuhi syarat.
