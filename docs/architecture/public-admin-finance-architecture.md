# Arsitektur Website Publik, Admin Dashboard, dan Finance

> Status: Keputusan arsitektur disepakati pada 4 Desember 2026. Nama domain merupakan target deployment NUN ADVENTURE dan harus dikonfigurasi per instalasi klien; bukan hardcode pada ZiroCraft Core.

## 1. Keputusan domain

| Origin | Fungsi | Akses |
|---|---|---|
| `https://nunadventure.com` | Website publik NUN ADVENTURE | Publik |
| `https://admin.nunadventure.com` | Satu Admin Dashboard untuk seluruh fungsi internal | Staf terautentikasi dan berizin |
| `https://api.nunadventure.com` | Backend API untuk website publik dan Admin Dashboard | Endpoint publik dan terlindungi sesuai kontrak |

Domain di atas adalah konfigurasi deployment NUN ADVENTURE. Implementasi ZiroCraft Core harus mendukung domain/origin berbeda untuk instalasi klien lain tanpa fork kode atau hardcode merek.

## 2. Website publik

Website publik menjadi kanal informasi dan pemesanan pelanggan. ZiroCraft merancang UI/UX dengan Tiga Dewa Adventure sebagai referensi; NUN tidak diminta menentukan struktur halaman atau desain sistem.

Pembagian kepemilikan konten dan data:
- **CMS:** halaman Home, About, Services, Contact, kebijakan, Header/Footer, navigasi, FAQ, galeri/portofolio, media, dan metadata SEO. CMS menggunakan template/field tetap, bukan page builder.
- **Catalog:** destinasi, katalog perjalanan, detail TravelProduct, itinerary, fasilitas, persyaratan, informasi keselamatan, inclusions/exclusions, serta relasi media katalog.
- **Pricing:** paket, harga, Meeting Point, dan add-on.
- **Scheduling:** Departure, jadwal, ketersediaan, dan Capacity.
- **Booking/Payment:** data pemesanan, data peserta, checkout, instruksi pembayaran, dan status transaksi.

NUN mengisi dan mengelola konten bisnis melalui CMS/Admin setelah handoff. API publik hanya menyajikan data yang memang berstatus publik/terbit. Endpoint publik tidak boleh mengekspos draft, data pemesan/peserta, bukti pembayaran, catatan internal, data kru privat, atau laporan Finance. Artikel/blog publik bukan bagian V1. Direktori profil tim/pemandu publik termasuk V1 sebagai konten terstruktur CMS dengan daftar, filter, halaman detail, dan CTA WhatsApp; pengelolaannya tidak mengubah batas antara TeamMemberProfile (CMS) dan CrewProfile/roster operasional.

## 3. Satu Admin Dashboard

CMS bukan nama untuk seluruh aplikasi internal. Admin Dashboard merupakan aplikasi internal terpadu yang memuat modul-modul sesuai tanggung jawab:
- CMS dan Media.
- Katalog dan Pricing.
- Booking dan Data Pemesan/Peserta.
- Payment Verification.
- Scheduling dan Operations.
- Crew.
- Finance.
- Identity and Access, Audit, dan konfigurasi yang diizinkan.

Modul-modul tersebut memiliki batas domain, API/use case, kepemilikan data, dan permission masing-masing meskipun berada dalam satu pengalaman dashboard dan satu aplikasi backend modular monolith.

## 4. Finance berada di dalam Admin Dashboard

Finance **bukan subdomain atau aplikasi terpisah pada V1**. Finance merupakan modul khusus di dalam Admin Dashboard, dengan navigasi, halaman, permission, dan aturan domain tersendiri.

Contoh rute UI:
- `/finance/dashboard`
- `/finance/transactions`
- `/finance/income`
- `/finance/expenses`
- `/finance/refunds`
- `/finance/reports`
- `/finance/reconciliation`

Rute di atas adalah contoh struktur frontend, bukan kontrak API final.

Finance mengonsumsi fakta pembayaran dan transaksi dari domain Payment/Booking, mencatat biaya dan penyesuaian yang menjadi kewenangannya, serta menghasilkan laporan berdasarkan definisi keuangan yang disepakati. Satu PaymentObligation dan transaksi provider tetap agregat pada tingkat Booking. Domain Payment menyimpan ledger alokasi nominal internal per peserta untuk paid-share, saldo, refund, dan forfeiture; Finance membaca fakta agregat sesuai kebutuhan laporan dan tidak membuat transaksi provider per peserta. Finance tidak boleh mengubah status Booking, memverifikasi bukti pembayaran, atau menulis ulang PaymentTransaction. Koreksi dilakukan melalui operasi sumber yang berwenang atau FinanceAdjustment dengan alasan dan audit.

Laporan harus membedakan setidaknya:
- Nilai booking/penjualan yang disepakati.
- Pembayaran yang benar-benar diterima dan diakui, ditampilkan sebagai agregat per Booking.
- Saldo kewajiban yang belum dibayar pada tingkat Booking.
- Status Booking dan status PaymentObligation secara terpisah (misalnya Booking `CONFIRMED` sementara PaymentObligation `PARTIALLY_PAID`).
- Refund yang diajukan, disetujui, dan benar-benar dibayarkan.
- Pengeluaran operasional.
- Penyesuaian dan rekonsiliasi kas/bank.

Nilai Booking tidak otomatis sama dengan kas masuk atau pendapatan yang diakui. Definisi pengakuan pendapatan, periode, metode kas/akrual, pajak, dan format laporan final perlu dikonfirmasi sebelum laporan akuntansi yang lebih formal dibuat. Finance V1 bukan pengganti general ledger/ERP.

## 5. RBAC dan batas akses

Semua otorisasi ditegakkan di backend pada setiap request terlindungi. Menyembunyikan menu atau tombol pada frontend bukan kontrol keamanan.

Contoh pemisahan permission:
- CMS: `cms.content.read`, `cms.content.create`, `cms.content.update`, `cms.content.publish`, `cms.media.manage`.
- Booking: `booking.read`, `booking.manage`, `booking.cancel`.
- Payment: `payment.submission.read`, `payment.verify`, `payment.refund.manage`.
- Operations: `operations.manifest.read`, `operations.trip.manage`.
- Crew: `crew.read`, `crew.manage`, `crew.assignment.manage`.
- Finance: `finance.dashboard.read`, `finance.transactions.read`, `finance.expenses.manage`, `finance.reports.read`, `finance.reconciliation.manage`.
- Security: permission pengelolaan akun, role, sesi, MFA, dan audit sesuai batas sensitif.

Nama permission merupakan kontrak desain yang diselesaikan ZiroCraft dan harus direkonsiliasi dengan katalog permission kanonis. Role hanya mengelompokkan permission; backend tetap memeriksa permission dan konteks objek. NUN menetapkan staf nyata yang menerima akses sesuai tugasnya. Hak CMS tidak otomatis memberikan hak Finance. Hak membaca transaksi untuk Finance tidak otomatis memberikan hak memverifikasi pembayaran atau mengubah Booking.

Akses laporan dapat dibatasi lagi berdasarkan jenis laporan, rentang periode, unit bisnis, dan tingkat sensitivitas jika kebutuhan operasional mengharuskannya. Aksi sensitif memerlukan MFA/step-up sesuai kebijakan keamanan.

## 6. Sesi, origin, dan keamanan browser

- Admin Dashboard menggunakan autentikasi staf dan sesi yang aman; website publik tidak memperoleh sesi admin.
- CORS hanya mengizinkan origin yang dikonfigurasi untuk instalasi tersebut.
- Cookie sesi, bila digunakan, harus memiliki atribut Secure, HttpOnly, dan SameSite yang sesuai dengan topologi domain.
- Proteksi CSRF diterapkan bila mekanisme autentikasi berbasis cookie memerlukannya.
- API tetap memvalidasi identitas, permission, status akun, dan konteks resource pada server.
- Rate limit, audit, MFA/step-up, dan kebijakan sesi diterapkan pada endpoint sensitif.
- Jangan menyimpan secret atau token admin di bundle frontend publik.

## 7. Deployment dan pemisahan aplikasi

V1 menggunakan satu backend API per instalasi klien. Website publik dan Admin Dashboard dapat dibangun/deploy sebagai frontend terpisah, tetapi mengonsumsi API instalasi yang sama melalui kontrak berbeda:
- Public API hanya mengembalikan data publik dan menerima aksi publik yang diizinkan.
- Admin API memerlukan autentikasi staf serta permission.
- Operasi internal antar-domain backend dilakukan melalui application interface, bukan HTTP loopback antar-subdomain.

Pemisahan subdomain Finance tidak diperlukan untuk mendapatkan isolasi permission. Bila kelak kebutuhan organisasi, compliance, atau deployment membenarkan aplikasi Finance tersendiri, keputusan itu harus dibuat sebagai perubahan arsitektur terpisah dan tidak mengubah batas kepemilikan domain Finance.

## 8. Komponen transportasi dan penginapan

Transportasi dapat menjadi fasilitas atau komponen layanan dalam paket maupun Private Trip Offer untuk format perjalanan apa pun bila sesuai itinerary. Penginapan dapat menjadi komponen Private Trip Offer untuk Camping bila memang diperlukan itinerary. One Day Trip dan Tektok adalah dua label untuk format perjalanan yang sama; tidak ada aturan berbeda hanya karena penamaannya.

Komponen tersebut dicatat sebagai rincian paket/quotation dan snapshot transaksi. Batas ini tidak membuka lini usaha rental mandiri: sistem V1 tidak mengelola armada, kendaraan, pengemudi, inventaris penginapan, atau transaksi sewa tersendiri.

## 9. Konsekuensi keputusan

- Satu Admin Dashboard menjadi entry point internal.
- Finance merupakan modul terpisah secara domain dan permission, tetapi bukan subdomain tersendiri.
- CMS hanya mengelola konten dan publikasi; bukan pemilik Booking, Payment, Operations, atau Finance.
- Website publik, Admin Dashboard, dan Backend API memiliki kontrak akses yang jelas.
- Domain NUN ADVENTURE disimpan sebagai konfigurasi instalasi, sehingga Core tetap netral merek.
- Merchandise, rental alat mandiri, dan transportasi/armada mandiri tetap di luar V1.
