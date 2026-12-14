# Cakupan V1 dan Matriks Fitur

> Status: Cakupan V1 dikonfirmasi dan diperbarui per 14 Desember 2026, termasuk nama resmi One Day Trip serta direktori profil Tim/Pemandu sebagai capability CMS terstruktur. Detail teknis final mengikuti arsitektur, domain, API, dan spesifikasi implementasi; dokumen ini tidak menyatakan runtime sudah tersedia.

## 1. Tujuan dan batas

V1 berfokus pada kebutuhan inti operator wisata petualangan: publikasi informasi, katalog perjalanan, jadwal dan kapasitas, pemesanan, pembayaran, operasional perjalanan, kru, dan pencatatan keuangan dasar. Fitur tambahan tidak otomatis masuk hanya karena tersedia pada produk referensi.

Label **V1** berarti wajib tersedia untuk rilis awal; **V1 terbatas** berarti alur dasar tersedia dengan batasan; **Di luar V1** berarti tidak dibangun, tidak dimodelkan sebagai modul, dan tidak menjadi kriteria rilis. Penambahan kembali harus melalui keputusan scope baru.

## 2. Matriks fitur

| Domain | Kemampuan | Prioritas | Kriteria ringkas |
|---|---|---|---|
| Website publik | Beranda, tentang, kontak, navigasi | V1 | Konten terkelola dan terbit |
| CMS | Halaman terstruktur, FAQ, galeri, navigasi, header/footer, media, profil tim/pemandu | V1 | Draf/terbit, fixed template, snapshot publikasi; profil terstruktur dengan halaman daftar/detail dan CTA WhatsApp |
| Destinasi | Taksonomi dan detail destinasi | V1 | Terhubung ke produk perjalanan |
| Produk perjalanan | Katalog, detail, Open Trip, Private Trip | V1 | Tipe partisipasi terpisah dari kategori pengalaman |
| Format/pengalaman perjalanan | Camping, One Day Trip, kategori lain | V1 | Nama resmi format perjalanan satu hari adalah One Day Trip; istilah atau label alternatif lain tidak digunakan sebagai nama produk |
| Harga | Paket, titik kumpul, biaya tambahan | V1 | Snapshot harga pada transaksi |
| Jadwal | Keberangkatan, status, kapasitas | V1 | Alokasi kuota aman dan atomik |
| Pemesanan | Pemesan tamu, peserta, referensi, status | V1 | Tidak mewajibkan akun pelanggan |
| Pembayaran | Tagihan, Midtrans, callback/Get Status, exception/reconciliation | V1 | FULL/DP 50%; tidak ada customer payment-proof upload atau PaymentSubmission pada NUN V1 |
| Notifikasi | Portal dan email | V1 terbatas | Integrasi/notifikasi otomatis WhatsApp ditunda; koordinasi NUN melalui WhatsApp dilakukan manual/offline |
| Portal admin | Login, dashboard, menu berbasis izin | V1 | Otorisasi backend |
| Finance | Pemasukan, biaya dasar, rekap | V1 terbatas | Bukan akuntansi penuh |
| Operasional | Daftar peserta/manifest dari Booking terkonfirmasi, TripExecution, checklist ON_TRIP/POST_TRIP, catatan pelaksanaan | V1 (bounded) | Tidak ada PRE_TRIP readiness/checklist/evidence workflow; panduan peserta ada di konten paket CMS |
| Profil tim/pemandu publik | Direktori anggota tim, filter kategori, detail profil, kredensial, statistik editorial, CTA WhatsApp | V1 | Dikelola Admin melalui CMS; bukan akun kru, HR, booking guide, atau roster Departure |
| Kru operasional | Profil dan roster sederhana per Departure | V1 terbatas | Admin mencatat CrewProfile + role label bebas; konfirmasi dan availability offline; tanpa role catalogue, overlap/buffer engine, atau automatic handoff |
| Audit | Jejak tindakan sensitif | V1 | Aktor, waktu, tindakan, objek |
| Keamanan | Owner bootstrap, RBAC, sesi, MFA sensitif | V1 | Kebijakan rinci di perancangan keamanan |
| Integrasi provider pembayaran | Integrasi Midtrans untuk QRIS, Virtual Account, dan e-Wallet | Termasuk pembangunan V1; runtime bergantung onboarding merchant, konfigurasi, webhook, dan pengujian | Midtrans telah dipilih. Akun merchant didaftarkan Owner dengan rekening settlement atas nama Owner; metode tidak boleh diklaim aktif sebelum integrasi teruji |
| Akun pelanggan | Registrasi dan riwayat mandiri | Ditunda | Guest booking cukup |
| Aplikasi native | Android/iOS | Ditunda | Website responsif dahulu |
| Marketplace | Banyak operator dalam satu instalasi | Ditunda | Tidak sesuai model instalasi |
| Penyewaan alat mandiri | Inventaris alat, ketersediaan unit, tarif durasi, serah-terima, pengembalian, dan transaksi rental | Di luar V1 | NUN ADVENTURE belum siap menjalankan lini rental alat |
| Merchandise | Katalog barang, stok, keranjang, dan penjualan barang | Di luar V1 | NUN ADVENTURE belum siap menjual merchandise |
| Transportasi mandiri | Data armada/kendaraan, jadwal armada, pengemudi, penyewaan, dan transaksi transportasi mandiri | Di luar V1 | NUN ADVENTURE belum siap menjalankan lini transportasi mandiri seperti operator referensi |
| Payroll/akuntansi penuh | Buku besar, pajak, penggajian | Ditunda | Di luar Finance V1 |

## 3. Rincian batas V1

### 3.1 CMS dan publikasi
- Halaman Home/About/Services/Contact, kebijakan, FAQ, galeri/portofolio, navigasi, Header/Footer, media, dan metadata SEO.
- Artikel tidak termasuk CMS V1; model Article pada schema tidak menjadi endpoint publik/admin sampai revisioning dan scope-nya disetujui.
- Konten memiliki status draf dan terbit.
- Profil tim/pemandu merupakan konten terstruktur dengan aggregate/revision khusus, filter kategori, urutan, dan halaman detail; tidak digabung ke CrewProfile operasional.
- Rating, jumlah review, pengalaman, trip count, spesialisasi, dan sertifikasi merupakan data editorial yang diverifikasi Admin; V1 tidak memiliki review pelanggan atau agregasi statistik otomatis.
- CTA profil membuka WhatsApp ke kontak resmi instalasi dengan pesan khas NUN yang menyebut nama anggota tim; CTA tidak membuat Booking/PrivateTripRequest, capacity hold, payment, atau assignment.
- API publik hanya mengembalikan konten terbit.
- Perubahan slug harus menjaga tautan lama melalui pengalihan atau pemetaan slug terdahulu.

### 3.2 Katalog, produk, dan harga
- Destinasi, produk perjalanan, tipe partisipasi, dan kategori pengalaman merupakan dimensi berbeda.
- Detail perjalanan memuat deskripsi, itinerary, fasilitas, persyaratan, informasi keselamatan, paket, jadwal, dan harga.
- Harga dapat berbeda menurut paket, titik kumpul, dan opsi tambahan yang merupakan pelengkap perjalanan, bukan penjualan barang atau penyewaan aset mandiri. Transportasi boleh termasuk sebagai fasilitas/komponen paket atau quotation untuk semua format perjalanan jika sesuai itinerary; penginapan dapat menjadi komponen quotation Private Trip Camping. Rental kendaraan, armada, dan inventaris penginapan mandiri tetap di luar V1.
- V1 tidak menyediakan inventaris/stok merchandise, inventaris dan siklus sewa alat, maupun manajemen armada/rental kendaraan.
- Private Trip mendukung harga standar yang tampil publik dan penawaran khusus untuk kebutuhan di luar paket publik.
- Open Trip menggunakan kapasitas per peserta; Private Trip dapat memakai unit kapasitas rombongan yang dikonfigurasi.
- Perubahan harga tidak boleh mengubah snapshot harga transaksi yang sudah dibuat.

### 3.3 Pemesanan dan pembayaran
- Pemesanan tamu tanpa akun pelanggan wajib.
- Data pemesan dan setiap peserta disimpan sesuai kebutuhan operasional.
- Backend memvalidasi jadwal, kapasitas, harga, dan aturan sebelum transaksi dibuat.
- Satu Booking V1 memiliki satu produk perjalanan utama, satu jadwal, dan dapat memiliki beberapa add-on layanan yang melekat pada perjalanan. Add-on bukan mekanisme untuk menjual barang, menyewakan alat, atau membuat transaksi transportasi mandiri.
- Sistem membuat referensi unik dan satu kewajiban pembayaran total.
- Pembayaran mendukung bayar penuh atau DP lalu satu kali pelunasan; cicilan bertahap tidak didukung.
- FULL adalah pembayaran 100% dalam satu tahap. DEPOSIT_AND_BALANCE menggunakan satu PaymentObligation agregat per Booking, satu pembayaran DP tepat 50% dari grand total; tidak ada rentang minimum atau pilihan DP 60%, 70%, atau persentase lain, lalu satu kali pelunasan seluruh sisa kewajiban. Pembayaran provider tetap agregat pada tingkat Booking, tetapi setiap transaksi yang terverifikasi dialokasikan secara internal kepada peserta melalui ledger immutable berdasarkan snapshot harga dan tahap pembayaran. Ledger bukan transaksi provider individual. Refund, saldo, dan forfeiture dihitung per peserta. Tidak ada cicilan tahap ketiga. Pelunasan paling lambat H-3 sebelum keberangkatan telah ditetapkan. Instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan; Booking menjadi EXPIRED, kapasitas dilepas tepat satu kali, dan instruksi direvoke secara atomik bila deadline terlewati. Late payment/callback terlambat masuk rekonsiliasi Admin dengan timestamp transaksi provider terautentikasi; tidak ada auto-reactivation atau reacquisition kapasitas. Masa berlaku instruksi BALANCE ditetapkan sebagai parameter engineering; tidak mewarisi expiry 15 menit. Peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang sudah dibayar hangus tanpa refund.
- Metode pembayaran target adalah QRIS, Virtual Account, dan e-Wallet melalui integrasi Midtrans. Integrasi otomatis termasuk harga pembangunan; biaya transaksi Midtrans ditanggung NUN. Akun merchant menggunakan identitas dan dokumen Owner serta rekening settlement atas nama Owner. NUN V1 tidak menyediakan customer payment-proof upload, PaymentSubmission, atau PAYMENT_PROOF. Jika transaksi nyata belum tercermin di sistem, Admin dapat melakukan rekonsiliasi manual berdasarkan mutasi rekening/dashboard provider dan mencatat fakta, referensi, alasan, actor, serta audit.
- Kebijakan pembatalan peserta mengikuti acuan Tigadewa: refund 100% dari nominal yang sudah dibayar pada H-14 atau lebih awal; 50% pada H-13 sampai H-7; dan 0% di bawah H-7 termasuk H-0. Reschedule maksimal satu kali, minimal H-7 sebelum keberangkatan awal, tanpa biaya tambahan, sesuai ketersediaan, dan harga sama. Slot peserta yang membatalkan hangus.
- Semua keputusan pembayaran dicatat dan hanya dapat dilakukan aktor berizin.

### 3.4 Operasional dan Finance

- Website publik, Admin Dashboard, dan API merupakan tiga origin sesuai konfigurasi deployment NUN ADVENTURE: `nunadventure.com`, `admin.nunadventure.com`, dan `api.nunadventure.com`.
- Admin Dashboard adalah satu aplikasi internal dengan modul peer: CMS, Booking, Payments, Operations, Crew, dan Finance.
- Finance berada di dalam Admin Dashboard, bukan di dalam CMS dan bukan subdomain/aplikasi tersendiri pada V1. Hak akses Finance ditetapkan melalui permission khusus dan ditegakkan backend; CMS Editor tidak otomatis dapat membaca laporan keuangan.
- Struktur rute Finance dapat mencakup dashboard, transaksi, pemasukan, biaya, refund, laporan, dan rekonsiliasi. Rute UI bukan pengganti otorisasi API.
- Daftar keberangkatan, manifest peserta, checklist pelaksanaan ON_TRIP/POST_TRIP, roster kru sederhana per Departure, dan catatan penyelesaian. Panduan perlengkapan peserta tetap menjadi konten editorial pada paket CMS; koordinasi operasional PRE_TRIP dilakukan offline.
- Finance membaca fakta transaksi/pembayaran, mencatat biaya, dan menyajikan rekap periode.
- Koreksi keuangan dilakukan melalui penyesuaian yang memiliki alasan dan audit, bukan mengubah diam-diam transaksi sumber.

## 4. Kepemilikan data

| Data | Pemilik domain | Batas domain lain |
|---|---|---|
| Konten dan media | CMS | Membaca konten publik melalui kontrak |
| Destinasi dan produk | Katalog | Membaca sesuai kebutuhan |
| Harga dan snapshot | Harga | Meminta kalkulasi; tidak mengubah aturan harga |
| Jadwal dan kapasitas | Jadwal | Alokasi melalui operasi resmi |
| Pemesanan dan peserta | Pemesanan | Membaca sesuai izin |
| Status pembayaran | Pembayaran | Finance membaca fakta transaksi |
| Manifest dan penugasan | Operasional | Memakai data pemesanan yang relevan |
| Biaya dan laporan | Finance | Mengonsumsi fakta transaksi otoritatif |
| Identitas, izin, audit | Keamanan | Menyediakan autentikasi dan otorisasi |

## 5. Kriteria rilis V1
- Pengunjung dapat menemukan perjalanan, melihat detail, memilih jadwal, dan membuat pemesanan.
- Alokasi kuota aman terhadap permintaan bersamaan.
- Kode pemesanan dapat digunakan untuk pemeriksaan dengan verifikasi yang tidak membocorkan data pribadi.
- Pembayaran pelanggan diproses melalui Midtrans; status provider diverifikasi melalui webhook dan rekonsiliasi Get Status. Tidak ada unggah bukti transfer pelanggan pada NUN V1. Receipt tidak cocok ditangani sebagai PaymentException.
- Status pemesanan dan pembayaran tetap terpisah.
- Pemesanan dikelola pada modul Pemesanan, bukan CMS.
- Finance tidak mengambil alih status domain pemesanan/pembayaran.
- Konten draf tidak muncul pada API publik.
- Tiap instalasi memiliki satu Owner awal dengan kredensial unik dan aman.
- Backup, pemulihan, migrasi, audit, dan pengujian keamanan dasar terdokumentasi.

## 6. Keputusan bisnis terkonfirmasi dan materi onboarding

Keputusan yang sudah disepakati untuk V1:
- Kapasitas Open Trip dihitung per peserta.
- Private Trip menggunakan konfigurasi kapasitas tersendiri dan dapat dihitung per rombongan.
- Private Trip memiliki harga standar publik dan penawaran khusus untuk permintaan di luar paket publik.
- Satu Booking memiliki satu produk perjalanan utama dan dapat memiliki beberapa add-on.
- Pembayaran berupa FULL 100% atau satu DP agregat tepat 50% + satu kali pelunasan seluruh sisa; tidak ada cicilan bertahap atau status pembayaran per peserta.

Tidak ada keputusan bisnis wajib tambahan yang masih menghalangi desain V1. Item onboarding yang masih menyusul adalah identitas brand final, logo, brand asset, serta alamat publik bila NUN ingin menampilkannya:
- Dokumen legalitas untuk pendaftaran akun merchant Midtrans; akun belum tersedia dan rekening settlement atas nama Owner.
- Domain dan hosting tahun pertama dibeli/dibayar terpisah oleh NUN, di luar harga pembangunan Rp7.800.000.
- SLA refund publik hanya ditetapkan jika NUN ingin menjanjikan tenggat tertentu; Finance tetap mencatat refund dan payout aktual.
- Nilai penyesuaian harga Meeting Point diisi saat konfigurasi jika NUN menetapkan biaya non-nol; default nol.

Sisa pekerjaan engineering ZiroCraft adalah implementasi dan verifikasi runtime: core Booking/Checkout dan akses Booker/Private Trip; kalkulasi serta orkestrasi Refund per peserta dan payout end-to-end; masa berlaku instruksi BALANCE sebagai parameter konfigurasi; adapter Midtrans, callback/Get Status, dan rekonsiliasi provider; upload bukti payout RefundPayoutException serta lampiran Finance melalui Media Runtime lokal pada PR #137; lifecycle publikasi/media serta integrasi CMS. PaymentSubmission/PAYMENT_PROOF tetap ekstensi generik pembayaran manual dan bukan alur pelanggan NUN; dan pengujian keamanan, concurrency, E2E, serta deployment. Persistence schema untuk refund calculation snapshot, participant allocation/adjustment ledger, PaymentException/RefundPayoutException, access grants, dan typed reconciliation sudah tersedia pada `main` melalui M1–M3 terkait. PR #137 memuat Media Runtime dan Team Directory, tetapi belum merge; pekerjaan ini bukan keputusan bisnis tambahan yang harus diajukan ke NUN.

Keputusan yang sudah ditutup: DP 50%, FULL 100%; Booking CONFIRMED setelah pembayaran awal diverifikasi; instruksi awal FULL/DEPOSIT expiry 15 menit dan late-payment reconciliation; pelunasan H-3 menyebabkan peserta, slot, dan dana hangus; refund Tigadewa dan reschedule; tidak ada upload foto KTP, hanya input NIK; pembatalan satu peserta tidak otomatis membatalkan peserta lain dalam Booking yang sama.

Keputusan scope NUN ADVENTURE per 4 Desember 2026: merchandise, penyewaan alat mandiri, dan transportasi/armada mandiri dikeluarkan dari V1. Ketiganya tidak boleh masuk backlog implementasi, tabel, API, atau UI V1 tanpa persetujuan scope baru.

Konsekuensi H-3 telah ditetapkan: tidak melunasi sampai H-3 menyebabkan peserta/slot dan seluruh dana yang sudah dibayarkan hangus. Keputusan yang belum dikonfirmasi tidak boleh diasumsikan sebagai aturan final.

## 7. Rekonsiliasi keputusan klien

DP agregat Booking tepat 50%, satu kali pelunasan seluruh sisa, FULL 100% tetap tersedia, semua produk Open Trip/Private Trip mendukung DP, dan balance deadline H-3 sudah CONFIRMED. Data peserta wajib per orang dan satu bootstrap Owner tanpa dummy account juga CONFIRMED. Pembatalan oleh NUN memberi pilihan 100% refund dana diterima tanpa potongan atau reschedule tanpa biaya tambahan. Keputusan bisnis yang telah dikonfirmasi dan materi onboarding yang masih menyusul tercatat pada [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md). Materi onboarding tidak menjadi penghambat desain sistem.
