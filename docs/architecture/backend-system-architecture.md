# Arsitektur Sistem Backend

> Status: Baseline arsitektur backend V1 telah direkonsiliasi terhadap Domain Ownership, Logical Schema, Data Dictionary, DDL, Transaction Specifications, API/Module Blueprint, Operational Model, Deployment and Data Isolation, serta Implementation Readiness Matrix. `origin/main` pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` memiliki 114 Prisma models/tables dan 28 migration directories. Catatan sebelumnya merekam CI post-merge #2659 SUCCESS pada SHA tersebut; log run tidak tersedia di working tree dan tidak diverifikasi ulang pada checkpoint ini. Daftar PR dokumentasi-only yang lebih lama adalah histori dan tidak lagi menjadi dasar hitungan schema terkini. Runtime `main` mencakup bootstrap API, Health, database package, shared request context, fondasi Identity/Access, serta subset Operations M2E, Finance M3E/M3F, dan PaymentException M3B/M3B2. Booking/checkout/Midtrans dan domain bisnis lainnya belum tersedia sebagai runtime lengkap. Production/provider/restore readiness tetap mengikuti gerbang operasional tersendiri.

## Gaya arsitektur

Gunakan modular monolith sebagai bentuk awal. Seluruh domain berjalan dalam satu aplikasi backend dan satu proses deployment per klien, tetapi memiliki batas modul, kepemilikan data, aturan dependensi, dan kontrak internal yang jelas.

Microservices tidak menjadi target awal. Pemisahan layanan hanya dapat dipertimbangkan ketika ada kebutuhan nyata pada skala, isolasi operasional, kepemilikan tim, atau karakteristik beban yang tidak dapat ditangani modular monolith.

## Prinsip batas modul

- Setiap modul memiliki satu tanggung jawab domain yang jelas.
- Modul memiliki data dan aturan bisnis yang menjadi tanggung jawabnya.
- Modul lain tidak boleh mengubah tabel milik modul tersebut secara langsung.
- Komunikasi antarmodul dilakukan melalui public application interface atau domain event internal yang terdokumentasi.
- Hindari circular dependency.
- Controller menangani transport HTTP; aturan bisnis berada pada application/domain layer.
- Integrasi eksternal ditempatkan di adapter/integration layer, bukan tersebar dalam domain.
- Operasi lintas domain harus memiliki batas transaksi dan strategi konsistensi yang eksplisit.
- Satu use case aplikasi boleh mengorkestrasi beberapa domain dalam transaction context yang sama jika seluruh perubahan wajib atomik.

## Domain dan kepemilikan data

| Domain | Tanggung jawab |
|---|---|
| Identity and Access | Akun staf, autentikasi, sesi, role, permission, MFA |
| CMS | Halaman statis, SiteConfiguration, navigasi, FAQ, galeri/portofolio, publikasi, dan direktori profil Tim/Pemandu melalui TeamMemberProfile; CMS owns content/revision associations, not MediaAsset lifecycle; Article/blog publik tidak termasuk V1 dan model Article legacy tidak diaktifkan |
| Media | MediaAsset/MediaAssetUploadIntent, storage/object-version lifecycle, scan provenance, public delivery/revocation, MakeMediaPublic approval, orphan cleanup dan adapter boundary; dipakai lintas CMS/Catalog/Payment/Refund/Finance melalui typed ports |
| Destination Catalog | Destinasi, produk perjalanan, kategori pengalaman, itinerary, fasilitas, persyaratan |
| Pricing | Paket, titik kumpul, add-on, kalkulasi, kutipan dan snapshot harga |
| Scheduling | Keberangkatan, ketersediaan, kapasitas, alokasi |
| Booking | Pemesan, peserta, permintaan dan penawaran Private Trip, pemesanan, transisi status |
| Payment | Kewajiban, instruksi, bukti, verifikasi, transaksi yang diakui, refund |
| Operations | Manifest, checklist, pelaksanaan, penugasan perjalanan |
| Crew | Profil kru dan relasi penugasan |
| Finance | Biaya, penyesuaian, rekonsiliasi dan laporan yang disepakati |
| Notification | Template, outbox, dan pengiriman notifikasi |
| Audit | Catatan tindakan sensitif dan perubahan penting |

Daftar ini adalah batas tanggung jawab logis, bukan kewajiban membuat satu package untuk setiap baris. Entitas dan relasi terperinci berada di [model domain dan kepemilikan data](../domain/domain-model-and-data-ownership.md). Topologi website publik, Admin Dashboard terpadu, API, dan posisi Finance dijelaskan pada [arsitektur website publik, admin, dan Finance](backend-system-architecture.md). Rincian tanggung jawab runtime, use case, dependency, transaksi, authorization, dan acceptance tests per area tersedia pada [Backend Module Implementation Blueprint](../implementation/backend-module-implementation-blueprint.md).

## Aturan lintas domain

- Open Trip/Private Trip merupakan model partisipasi; Camping dan One Day Trip merupakan klasifikasi pengalaman. Gunakan hanya nama One Day Trip untuk format perjalanan satu hari.
- Open Trip mengalokasikan kapasitas per peserta; Private Trip dapat memakai unit kapasitas rombongan yang dikonfigurasi pada Departure.
- Pricing memiliki harga standar dan jalur penawaran khusus Private Trip serta menyimpan snapshot transaksi.
- Scheduling menjadi pemilik kapasitas keberangkatan.
- Booking meminta alokasi dan pelepasan kapasitas melalui operasi resmi Scheduling.
- Payment menjadi pemilik kewajiban dan fakta pembayaran.
- `PaymentSubmission` (bukti/klaim) adalah ekstensi generik pembayaran manual untuk instalasi lain dan tidak digunakan pada NUN V1 Midtrans; ini berbeda dari `PaymentTransaction` yang merepresentasikan pembayaran yang diakui.
- Booking tidak mengubah fakta pembayaran secara langsung; transisi Booking yang dipicu pembayaran dilakukan melalui use case terorkestrasi.
- Satu Booking V1 memiliki satu produk perjalanan utama, satu Departure, dan nol atau lebih add-on.
- Satu Booking memiliki satu PaymentObligation agregat untuk total tagihan dengan skema FULL atau DEPOSIT_AND_BALANCE; DP agregat tepat 50%, diikuti satu kali pelunasan seluruh sisa; client hanya memilih payment plan dan backend menghitung nominal otomatis dari total Booking. Tidak ada nominal DP bebas atau cicilan tahap ketiga. Setiap transaksi agregat terverifikasi dialokasikan secara internal melalui ledger immutable per peserta untuk menghitung paid-share, saldo, refund, dan forfeiture; ledger bukan transaksi provider atau status kewajiban individual.
- Booking menjadi CONFIRMED setelah DP agregat Booking tepat 50%, atau FULL 100% berhasil diverifikasi; PaymentObligation dapat tetap PARTIALLY_PAID sampai saldo H-3 dilunasi.
- Refund diproses terpisah dari keputusan pembatalan. Pembatalan oleh NUN mengikuti kebijakan operator yang tercatat pada Register Keputusan Bisnis; kebijakan pembatalan/refund peserta telah dikonfirmasi mengikuti acuan Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait.
- Finance mengonsumsi fakta pembayaran dan mencatat biaya/penyesuaian; Finance tidak mengambil alih status Booking atau Payment.
- Finance adalah modul domain tersendiri di dalam satu Admin Dashboard, bukan subdomain/aplikasi terpisah pada V1; permission Finance tidak otomatis diberikan oleh akses CMS.
- Website publik, Admin Dashboard, dan Backend API menggunakan origin/domain terpisah sesuai konfigurasi instalasi; API publik dan admin memiliki kontrak serta otorisasi berbeda.
- Transportasi dapat menjadi fasilitas/komponen paket atau Private Trip Offer untuk format perjalanan apa pun bila sesuai itinerary. Penginapan dapat menjadi komponen Private Trip Offer untuk Camping bila diperlukan. Keduanya bukan lini usaha rental mandiri; armada, kendaraan, pengemudi, dan inventaris penginapan tetap di luar V1.
- Crew profile publik, kru yang ditugaskan, dan akun staf merupakan konsep berbeda.
- Identity and Access menyediakan keputusan autentikasi/otorisasi, bukan aturan bisnis domain.
- Setiap klien memiliki database terpisah; tabel tidak membutuhkan tenant_id untuk isolasi antarinstalasi.

## Peta struktur kode dan status implementasi

Struktur berikut adalah peta target arsitektur. Keberadaan schema/database model tidak berarti modul aplikasi terkait sudah diimplementasikan:

- apps/api: aplikasi NestJS dan bootstrap API sudah tersedia.
- apps/api/src/modules/health: liveness/readiness sudah tersedia.
- apps/api/src/modules/identity-access: fondasi Identity/Access tersedia pada main; detail kemampuan dan production hardening mengikuti status implementasi terbaru.
- packages/database: Prisma schema, client, dan migration sudah tersedia.
- media, cms, catalog, pricing, scheduling, booking, payment, operations, crew, finance, notification, dan audit: batas domain telah dirancang; `main` hanya memiliki subset runtime yang disebutkan di atas, bukan implementasi lengkap seluruh domain. `cms`, `catalog`, dan `media` beserta Team Directory runtime tersedia pada branch PR #137, bukan pada `main`.

Peta package target:

```text
apps/
  api/
    src/
      modules/
        identity-access/
        media/
        cms/
        catalog/
        pricing/
        scheduling/
        booking/
        payment/
        operations/
        crew/
        finance/
        notification/
        audit/
packages/
  configuration/
  contracts/
  database/
  testing/
```

Struktur tersebut merupakan peta tanggung jawab, bukan instruksi membuat seluruh folder kosong sekaligus. Modul domain berada dalam aplikasi API pada awal pengembangan. Package bersama hanya dibuat ketika ada kebutuhan penggunaan ulang yang nyata; jangan membuat package untuk setiap utilitas kecil.

## Alur request

1. HTTP adapter menerima request dan menerapkan parsing/validasi transport.
2. Authentication mengidentifikasi aktor jika endpoint membutuhkan sesi.
3. Authorization memeriksa permission dan konteks sumber daya.
4. Application use case menjalankan orkestrasi.
5. Domain menerapkan invariant dan aturan bisnis.
6. Repository atau adapter menyimpan perubahan dengan transaksi yang sesuai.
7. Outbox mencatat pekerjaan lanjutan yang harus diproses setelah commit.
8. Response dipetakan ke kontrak API yang stabil.

## Transaksi dan konsistensi

- Gunakan transaksi basis data untuk perubahan yang harus berhasil atau gagal bersama.
- Pembuatan Booking dan alokasi kapasitas harus atomik serta aman terhadap request bersamaan.
- Operasi kritis yang dapat diulang harus idempoten.
- Bukti transfer, keputusan verifikasi, dan transaksi pembayaran yang diakui adalah entitas berbeda.
- Pembatalan/kedaluwarsa melepas kapasitas melalui operasi resmi dan idempoten.
- Efek eksternal seperti email tidak boleh dijalankan sebelum transaksi utama berhasil commit.
- Gunakan transactional outbox ketika pengiriman event setelah commit tidak boleh hilang.
- Audit tindakan sensitif ditulis bersama perubahan yang diaudit.
- Finance tidak mengubah fakta sumber Booking atau Payment.

Rincian tabel, kolom, constraint, dan indeks berada di [rancangan skema logis PostgreSQL](../domain/postgresql-logical-schema.md) dan [DDL design](../domain/postgresql-ddl-design.md). Rincian batas transaksi, strategi konkurensi, status kandidat, dan skenario pengujian berada di [batas transaksi dan konsistensi](../domain/transaction-specifications.md). Audit implementasi keamanan tersedia di [Identity/Access/Audit Trail](../audits/identity-access-audit-trail.md) dan [Finance/Outbox/Reconciliation](../audits/finance-outbox-reconciliation-audit.md).

## Gerbang engineering yang belum selesai

- Integration/concurrency tests untuk kapasitas, konversi Private Trip Offer, payment/refund, Outbox, dan retention worker.
- Implementasi application use case, repository, controller, dan API contract seluruh domain bisnis.
- OpenAPI yang dihasilkan dari kontrak API dan diuji terhadap consumer frontend.
- Security hardening Identity/Access dan integration test PostgreSQL.
- Deployment, backup/restore, observability, dan operational runbook.

## Keputusan bisnis terkonfirmasi dan dependensi onboarding

Tidak ada keputusan bisnis wajib tambahan dari NUN yang saat ini menghalangi desain V1. Keputusan refund/cancellation peserta, forfeiture H-3, reschedule, DP/FULL, Meeting Point default nol, batas usia, NIK tanpa unggahan KTP, serta batas operasional PRE_TRIP/attendance telah ditetapkan dan dirujuk ke [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md). Dokumen arsitektur tidak boleh membuka kembali keputusan tersebut sebagai pertanyaan klien.

Materi yang masih dapat menyusul adalah redaksi final kebijakan refund untuk CMS, kontak resmi, identitas visual/logo, onboarding merchant Midtrans, serta bukti/dasar legal-operasional retensi atau dokumen khusus bila memang diwajibkan otoritas. Materi ini dicatat sebagai dependensi onboarding/compliance, bukan keputusan desain bisnis yang memblokir dokumentasi.

Masa berlaku teknis instruksi BALANCE mengikuti konfigurasi/provider contract dengan jatuh tempo pelunasan H-3; penanganan under/overpayment, pelepasan kapasitas, hold kapasitas Private Trip, locking, shared kernel, storage, job/queue, scheduler, dan observability merupakan tanggung jawab engineering ZiroCraft. Jangan meminta NUN menentukan detail arsitektur atau implementasi.


## Implementation readiness

Urutan implementasi, status runtime aktual, schema blockers, Definition of Ready, dan V1 exclusions dikonsolidasikan pada [Implementation Readiness Matrix V1](../implementation/implementation-readiness-matrix.md).

## Public, Admin, dan Finance application surfaces

<!-- consolidated-source: docs/architecture/public-admin-finance-architecture.md -->

> Dipindahkan dari `docs/architecture/public-admin-finance-architecture.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Arsitektur Website Publik, Admin Dashboard, dan Finance

> Status: Keputusan arsitektur disepakati pada 4 Desember 2026. Nama domain merupakan target deployment NUN ADVENTURE dan harus dikonfigurasi per instalasi klien; bukan hardcode pada ZiroCraft Core.

### 1. Keputusan domain

| Origin | Fungsi | Akses |
|---|---|---|
| `https://nunadventure.com` | Website publik NUN ADVENTURE | Publik |
| `https://admin.nunadventure.com` | Satu Admin Dashboard untuk seluruh fungsi internal | Staf terautentikasi dan berizin |
| `https://api.nunadventure.com` | Backend API untuk website publik dan Admin Dashboard | Endpoint publik dan terlindungi sesuai kontrak |

Domain di atas adalah konfigurasi deployment NUN ADVENTURE. Implementasi ZiroCraft Core harus mendukung domain/origin berbeda untuk instalasi klien lain tanpa fork kode atau hardcode merek.

### 2. Website publik

Website publik menjadi kanal informasi dan pemesanan pelanggan. ZiroCraft merancang UI/UX dengan Tiga Dewa Adventure sebagai referensi; NUN tidak diminta menentukan struktur halaman atau desain sistem.

Pembagian kepemilikan konten dan data:
- **CMS:** halaman Home, About, Services, Contact, kebijakan, Header/Footer, navigasi, FAQ, galeri/portofolio, media, dan metadata SEO. CMS menggunakan template/field tetap, bukan page builder.
- **Catalog:** destinasi, katalog perjalanan, detail TravelProduct, itinerary, fasilitas, persyaratan, informasi keselamatan, inclusions/exclusions, serta relasi media katalog.
- **Pricing:** paket, harga, Meeting Point, dan add-on.
- **Scheduling:** Departure, jadwal, ketersediaan, dan Capacity.
- **Booking/Payment:** data pemesanan, data peserta, checkout, instruksi pembayaran, dan status transaksi.

NUN mengisi dan mengelola konten bisnis melalui CMS/Admin setelah handoff. API publik hanya menyajikan data yang memang berstatus publik/terbit. Endpoint publik tidak boleh mengekspos draft, data pemesan/peserta, bukti pembayaran, catatan internal, data kru privat, atau laporan Finance. Artikel/blog publik bukan bagian V1. Direktori profil tim/pemandu publik termasuk V1 sebagai konten terstruktur CMS dengan daftar, filter, halaman detail, dan CTA WhatsApp; pengelolaannya tidak mengubah batas antara TeamMemberProfile (CMS) dan CrewProfile/roster operasional.

### 3. Satu Admin Dashboard

CMS bukan nama untuk seluruh aplikasi internal. Admin Dashboard merupakan aplikasi internal terpadu yang memuat modul-modul sesuai tanggung jawab:
- CMS dan Media.
- Katalog dan Pricing.
- Booking dan Data Pemesan/Peserta.
- Payment records, reconciliation, dan exception handling.
- Scheduling dan Operations.
- Crew.
- Finance.
- Identity and Access, Audit, dan konfigurasi yang diizinkan.

Modul-modul tersebut memiliki batas domain, API/use case, kepemilikan data, dan permission masing-masing meskipun berada dalam satu pengalaman dashboard dan satu aplikasi backend modular monolith.

### 4. Finance berada di dalam Admin Dashboard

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

### 5. RBAC dan batas akses

Semua otorisasi ditegakkan di backend pada setiap request terlindungi. Menyembunyikan menu atau tombol pada frontend bukan kontrol keamanan.

Contoh pemisahan permission berikut memakai identifier dari Authorization Matrix kanonis:
- CMS: `cms.page.read`, `cms.page.create`, `cms.page.update`, `cms.page.publish`, `cms.media.read`, `cms.media.upload`, `cms.media.manage`.
- Booking: `booking.read`, `booking.private_trip.read`, `booking.private_trip.offer`, `booking.private_trip.close`, `booking.cancellation.review`, `booking.reschedule.manage`.
- Payment: `payment.obligation.read`, `payment.transaction.read`, `payment.exception.read`, `payment.exception.resolve`, `payment.refund.read`, `payment.refund.create`, `payment.refund.approve`, `payment.refund.payout`.
- Operations: `operations.manifest.read`, `operations.execution.read`, `operations.execution.manage`, `operations.crew.roster.read`, `operations.crew.roster.manage`.
- Crew: `crew.read`, `crew.manage`, `crew.pii.read`.
- Finance: `finance.read`, `finance.expense.read`, `finance.expense.create`, `finance.expense.void`, `finance.reconciliation.read`, `finance.reconciliation.create`, `finance.reconciliation.reverse`, `finance.report.read`, `finance.report.export`.
- Security: permission pengelolaan akun, role, sesi, MFA, dan audit sesuai batas sensitif.

`payment.submission.*` adalah ekstensi generik pembayaran manual dan tidak diberikan untuk alur pembayaran NUN V1 Midtrans. Permission `cms.team_member.*` dan kemampuan Media Runtime tertentu terdapat pada branch PR #137; keberadaannya di kontrak desain tidak berarti sudah tersedia pada `main`.

Nama permission merupakan kontrak desain yang diselesaikan ZiroCraft dan harus direkonsiliasi dengan katalog permission kanonis. Role hanya mengelompokkan permission; backend tetap memeriksa permission dan konteks objek. NUN menetapkan staf nyata yang menerima akses sesuai tugasnya. Hak CMS tidak otomatis memberikan hak Finance. Hak membaca transaksi untuk Finance tidak otomatis memberikan hak memverifikasi pembayaran atau mengubah Booking.

Akses laporan dapat dibatasi lagi berdasarkan jenis laporan, rentang periode, unit bisnis, dan tingkat sensitivitas jika kebutuhan operasional mengharuskannya. Aksi sensitif memerlukan MFA/step-up sesuai kebijakan keamanan.

### 6. Sesi, origin, dan keamanan browser

- Admin Dashboard menggunakan autentikasi staf dan sesi yang aman; website publik tidak memperoleh sesi admin.
- CORS hanya mengizinkan origin yang dikonfigurasi untuk instalasi tersebut.
- Cookie sesi, bila digunakan, harus memiliki atribut Secure, HttpOnly, dan SameSite yang sesuai dengan topologi domain.
- Proteksi CSRF diterapkan bila mekanisme autentikasi berbasis cookie memerlukannya.
- API tetap memvalidasi identitas, permission, status akun, dan konteks resource pada server.
- Rate limit, audit, MFA/step-up, dan kebijakan sesi diterapkan pada endpoint sensitif.
- Jangan menyimpan secret atau token admin di bundle frontend publik.

### 7. Deployment dan pemisahan aplikasi

V1 menggunakan satu backend API per instalasi klien. Website publik dan Admin Dashboard dapat dibangun/deploy sebagai frontend terpisah, tetapi mengonsumsi API instalasi yang sama melalui kontrak berbeda:
- Public API hanya mengembalikan data publik dan menerima aksi publik yang diizinkan.
- Admin API memerlukan autentikasi staf serta permission.
- Operasi internal antar-domain backend dilakukan melalui application interface, bukan HTTP loopback antar-subdomain.

Pemisahan subdomain Finance tidak diperlukan untuk mendapatkan isolasi permission. Bila kelak kebutuhan organisasi, compliance, atau deployment membenarkan aplikasi Finance tersendiri, keputusan itu harus dibuat sebagai perubahan arsitektur terpisah dan tidak mengubah batas kepemilikan domain Finance.

### 8. Komponen transportasi dan penginapan

Transportasi dapat menjadi fasilitas atau komponen layanan dalam paket maupun Private Trip Offer untuk format perjalanan apa pun bila sesuai itinerary. Penginapan dapat menjadi komponen Private Trip Offer untuk Camping bila memang diperlukan itinerary. One Day Trip adalah satu-satunya nama resmi untuk format perjalanan satu hari; tidak ada label produk alternatif.

Komponen tersebut dicatat sebagai rincian paket/quotation dan snapshot transaksi. Batas ini tidak membuka lini usaha rental mandiri: sistem V1 tidak mengelola armada, kendaraan, pengemudi, inventaris penginapan, atau transaksi sewa tersendiri.

### 9. Konsekuensi keputusan

- Satu Admin Dashboard menjadi entry point internal.
- Finance merupakan modul terpisah secara domain dan permission, tetapi bukan subdomain tersendiri.
- CMS hanya mengelola konten dan publikasi; bukan pemilik Booking, Payment, Operations, atau Finance.
- Website publik, Admin Dashboard, dan Backend API memiliki kontrak akses yang jelas.
- Domain NUN ADVENTURE disimpan sebagai konfigurasi instalasi, sehingga Core tetap netral merek.
- Merchandise, rental alat mandiri, dan transportasi/armada mandiri tetap di luar V1.
