# Rencana Kerja Implementasi V1 — Schema dan Runtime

> **Gerbang wajib:** pekerjaan runtime modul bisnis belum boleh dimulai sampai audit seluruh dokumentasi selesai, seluruh modul memiliki spesifikasi Product/Business, Domain, Database, API, Application/Integration, Security, dan Testing/Acceptance yang saling konsisten, serta dokumen otoritatif disetujui. Rencana ini adalah urutan implementasi setelah tahap Docs-First ditutup; bukan izin untuk mulai coding sekarang.

Dokumen ini menjadi peta kerja implementasi V1 berdasarkan schema PostgreSQL yang sudah ada, kontrak domain/API, dan keputusan bisnis yang telah dikonfirmasi. Keberadaan schema atau dokumen tidak berarti runtime bisnis sudah tersedia.

## 1. Prinsip pelaksanaan

- `main` adalah sumber kebenaran untuk schema dan implementasi.
- Implementasi mengikuti kepemilikan domain, kontrak API, batas transaksi, otorisasi, dan pengujian penerimaan.
- Jangan membangun workflow hanya karena aktivitas tersebut terjadi dalam bisnis. Sistem hanya menangani kebutuhan yang memiliki manfaat dan kebutuhan data yang jelas.
- Core tidak mengelola SOP NUN yang dapat dilakukan melalui koordinasi langsung.
- Setiap perubahan schema/runtime harus memperbarui seluruh dokumen terkait dalam satu perubahan yang koheren.
- Status rancangan, schema, runtime, CI, staging, dan production harus dilaporkan secara terpisah.
- Tidak boleh mengklaim fitur tersedia hanya karena model Prisma, migration, endpoint draft, atau dokumen spesifikasi sudah ada.

## 2. Workstream dan status saat ini

| Workstream | Schema/kontrak saat ini | Runtime | Pekerjaan berikutnya setelah Docs-First |
|---|---|---|---|
| SG-001 Booking / Public Checkout | Checkout context, participant slots, dan data peserta tersedia pada schema; foto/scan KTP serta binding Restricted Evidence bukan kebutuhan checkout NUN V1; DP tepat 50% atau FULL 100% | Belum lengkap | Implementasi checkout, verifikasi pembayaran, enkripsi NIK/validasi usia, dan integrasi Midtrans. Media SG-008 pada NUN V1 hanya digunakan untuk bukti payout refund (`REFUND_PROOF`) dan lampiran biaya (`EXPENSE_ATTACHMENT`); tidak ada customer payment receipt upload atau `PAYMENT_PROOF` pada alur pembayaran Midtrans. |
| SG-003 PRE_TRIP | Tidak ada persistence PRE_TRIP; panduan peserta merupakan konten CMS/Catalog | Tidak ada PRE_TRIP workflow | Gunakan CMS untuk panduan; koordinasi peserta tetap proses NUN |
| SG-004 Departure crew roster | Kontrak roster sederhana per Departure telah ditetapkan; migration belum tersedia pada `main` | Belum diimplementasikan | Review field/FK/unique/index, migration, API, Admin UI, audit, dan history snapshot |
| SG-005 Durable rate limiting | Fondasi durable rate-limit berbasis PostgreSQL tersedia | Fondasi tersedia | Pertahankan pengujian multi-instance, observability, dan threshold konfigurasi |
| SG-006 MFA challenge expiry | Challenge expiry menggunakan row lookup dan TTL; unused index tidak diperlukan | Fondasi tersedia | Pertahankan pengujian expiry dan security regression |
| SG-008 Media purpose isolation | Purpose classification, upload intents, dan association guards tersedia pada schema | Runtime lokal tersedia pada branch PR #137: persistent filesystem, ClamAV, local image variants, backend public delivery, dan cleanup worker; belum masuk main dan belum diverifikasi di staging | Selesaikan review kode/kontrak, jalankan CI pada head final, lalu verifikasi deployment preflight, filesystem, scanner, reverse proxy/no-store, upload-to-public-delivery E2E, cleanup, monitoring, dan bukti rilis di VPS. Provider/CDN eksternal bukan prasyarat NUN V1 |

## 3. Panduan peserta dan koordinasi NUN

- Konten paket dan perlengkapan dikelola melalui CMS/Catalog yang sudah tersedia.
- Tidak ada PRE_TRIP checklist, readiness state, evidence center, approval workflow, atau mandatory READY gate.
- NUN mengirim pengingat, mengonfirmasi rencana kedatangan, menyampaikan titik kumpul, dan menangani peserta melalui komunikasi personal seperti WhatsApp.
- NIK, alamat, dan catatan kesehatan peserta dilindungi sebagai PII pada data Booking; tidak dibagikan ke grup komunikasi biasa. Foto/scan KTP tidak dikumpulkan atau diunggah pada NUN V1; dokumen identitas fisik tetap menjadi tanggung jawab peserta dan tidak disimpan oleh Core.

## 4. Manifest peserta Departure

Manifest merupakan read model dari peserta Booking `CONFIRMED` dengan CapacityAllocation yang masih eligible. Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, dan allocation `RELEASED` tidak masuk manifest aktif.

Core V1 tidak menyediakan attendance/check-in, status hadir/tidak hadir, actual-departure tracking, atau attendance correction. Booking confirmation tidak membuat attendance row atau memanggil Operations attendance port. Konfirmasi kehadiran dan koordinasi peserta tetap tanggung jawab NUN.

## 5. Invariant lintas workstream

- ZiroCraft Core tetap brand-neutral; kebijakan khusus NUN merupakan business policy instalasi.
- Public checkout tidak memerlukan customer account, OTP, participant intake link, atau konfirmasi individual peserta.
- Payment mengelola kewajiban dan fakta pembayaran; tidak menulis data Operations.
- Meeting Point dipilih pada alur Booking dari opsi yang dikonfigurasi; pilihan yang disetujui disimpan pada Booking.
- Restricted Evidence terpisah dari MediaAsset dan tidak pernah menjadi media CMS publik.
- Departure History menyimpan snapshot Departure, Booking, dan referensi peserta terdaftar; tidak menyatakan kehadiran fisik.
- TripExecution merepresentasikan pelaksanaan aktual, bukan persiapan PRE_TRIP.
- Departure crew roster adalah satu-satunya fakta penugasan kru yang dikelola sistem pada NUN V1. `CrewAssignment` execution-bound yang sudah ada pada schema `main` tetap deferred; tidak dibuat/dibaca melalui runtime/API V1 dan tidak ada actual/planned assignment lifecycle atau handoff.
- Tidak ada klaim kesiapan production tanpa bukti integrasi, keamanan, operasi, backup/restore, dan deployment.

## 6. Urutan implementasi yang disepakati

Urutan berikut berlaku **setelah Docs-First selesai dan implementasi runtime mendapat otorisasi**. Perubahan urutan hanya boleh dilakukan jika ada dependensi teknis nyata yang dijelaskan dan disetujui; jangan mengubah urutan hanya karena suatu modul lebih mudah dikerjakan.

1. **Schema Completion**
   - Abstraksi dokumen identitas yang netral terhadap jenis dokumen dan policy instalasi.
   - Persistence DepartureCrewRosterEntry.
   - Booker full-name integrity guard.
   - Persistence `PublicBookingAccessGrant` untuk akses Booker setelah checkout.
   - Request-scoped context/access grant Private Trip untuk pembacaan dan keputusan Offer melalui website.
   - Persistence exception/unapplied receipt untuk dana yang diterima tetapi belum dapat diakui sebagai PaymentTransaction.
   - Preflight data legacy, migration, katalog schema, dan pengujian PostgreSQL.
2. **Core Foundation**
   - Identity/Access dan provisioning.
   - Konfigurasi instalasi, audit, security foundation, dan shared infrastructure.
   - Media runtime/storage/scanner untuk purpose SG-008 yang digunakan V1. Restricted Evidence adalah capability generik opsional yang ditunda dan tidak menjadi dependensi Core Foundation maupun checkout NUN V1; aktifkan hanya pada instalasi yang memiliki kebutuhan sah dan policy terpisah.
3. **Content & Catalog**
   - CMS structured content, revision, preview, publication.
   - Direktori profil tim/pemandu: TeamMemberProfile + revision/media persistence, Admin management, public directory/detail, filter/order, dan CTA WhatsApp tanpa booking side effect.
   - TravelProduct, destination, package, media association, dan public catalog.
4. **Commercial Engine**
   - Pricing, package inclusion, tier/price rules, Meeting Point adjustment, dan add-on.
5. **Scheduling**
   - Departure, availability, CapacityAllocation, locking, dan expiry/reconciliation yang terkait.
6. **Transaction**
   - Booking, public checkout, akses Booker/Private Trip Request/Offer, PaymentObligation, integrasi checkout dan webhook Midtrans, pencatatan fakta pembayaran, exception/unapplied receipt, refund, dan idempotency. `PaymentSubmission`/verifikasi bukti manual hanya ekstensi generik untuk instalasi lain dan tidak digunakan pada NUN V1.
7. **Operations**
   - Private Trip request/quotation, TripExecution, checklist ON_TRIP/POST_TRIP, manifest read model, Departure History, dan roster kru sederhana.
8. **Finance & Supporting Services**
   - Finance operational recordkeeping/reconciliation, Outbox, notification worker, dan integrasi pendukung.
9. **Security Hardening & Release Readiness**
   - Security hardening, integration/concurrency/E2E tests, observability, backup/restore, deployment, incident response, dan release readiness.

## 7. Sumber utama

- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
- [Register Audit dan Kematangan Dokumentasi](../documentation-audit-register.md)
- [Blueprint Resolusi Kesenjangan Schema](./schema-gap-resolution-blueprint.md)
- [Matriks Kesiapan Implementasi](./implementation-readiness-matrix.md)
- [Desain Booking dan Checkout Publik SG-001](./booking-public-checkout-design.md)
- [Model Operasional V1](./operational-model-v1.md)
- [Spesifikasi Roster Kru Departure Sederhana SG-004](./departure-crew-roster-specification.md)
- [Desain Isolasi Purpose Media SG-008](./cms-media-purpose-isolation-design.md)
- [Logical Schema PostgreSQL](../domain/postgresql-logical-schema.md)
- [Data Dictionary PostgreSQL](../domain/postgresql-data-dictionary.md)
- [Desain DDL PostgreSQL](../domain/postgresql-ddl-design.md)
- [Spesifikasi Transaksi](../domain/transaction-specifications.md)
