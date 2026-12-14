# Arsitektur Sistem Backend

> Status: Baseline arsitektur backend V1 telah direkonsiliasi penuh terhadap Domain Ownership, Logical Schema, Data Dictionary, DDL, Transaction Specifications, API/Module Blueprint, Operational Model, Deployment and Data Isolation, serta Implementation Readiness Matrix. Verifikasi source `main` terbaru setelah PR #138 menunjukkan 114 Prisma models/tables dan 28 migration directories pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS. Daftar PR dokumentasi-only yang lebih lama adalah histori dan tidak lagi menjadi dasar hitungan schema terkini. Runtime tetap terbatas pada bootstrap API, Health, database package, shared request context, serta fondasi Identity/Access; modul bisnis lainnya belum tersedia sebagai runtime lengkap. Production/provider/restore readiness tetap mengikuti gerbang operasional tersendiri.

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

Daftar ini adalah batas tanggung jawab logis, bukan kewajiban membuat satu package untuk setiap baris. Entitas dan relasi terperinci berada di [model domain dan kepemilikan data](../domain/domain-model-and-data-ownership.md). Topologi website publik, Admin Dashboard terpadu, API, dan posisi Finance dijelaskan pada [arsitektur website publik, admin, dan Finance](./public-admin-finance-architecture.md). Rincian tanggung jawab runtime, use case, dependency, transaksi, authorization, dan acceptance tests per area tersedia pada [Backend Module Implementation Blueprint](../implementation/backend-module-implementation-blueprint.md).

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
- media, cms, catalog, pricing, scheduling, booking, payment, operations, crew, finance, notification, dan audit: batas domain telah dirancang, tetapi modul runtime/use case lengkap belum tersedia.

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

Rincian tabel, kolom, constraint, dan indeks berada di [rancangan skema logis PostgreSQL](../domain/postgresql-logical-schema.md) dan [DDL design](../domain/postgresql-ddl-design.md). Rincian batas transaksi, strategi konkurensi, status kandidat, dan skenario pengujian berada di [batas transaksi dan konsistensi](../domain/transaction-and-state-boundaries.md). Audit implementasi keamanan tersedia di [Identity/Access/Audit Trail](../audits/identity-access-audit-trail.md) dan [Finance/Outbox/Reconciliation](../audits/finance-outbox-reconciliation-audit.md).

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