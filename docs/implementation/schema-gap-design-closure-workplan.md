# V1 Implementation Workplan — Schema and Runtime

Dokumen ini menjadi peta kerja implementasi V1 berdasarkan schema PostgreSQL yang sudah ada, kontrak domain/API, dan keputusan bisnis yang telah dikonfirmasi. Keberadaan schema atau dokumen tidak berarti runtime bisnis sudah tersedia.

## 1. Prinsip pelaksanaan

- `main` adalah sumber kebenaran untuk schema dan implementasi.
- Implementasi mengikuti domain ownership, API contracts, transaction boundaries, authorization, dan acceptance tests.
- Jangan membangun workflow hanya karena aktivitas tersebut terjadi dalam bisnis. Sistem hanya menangani kebutuhan yang memiliki manfaat dan kebutuhan data yang jelas.
- Core tidak mengelola SOP NUN yang dapat dilakukan melalui koordinasi langsung.
- Setiap perubahan schema/runtime harus memperbarui seluruh dokumen terkait dalam satu perubahan yang koheren.

## 2. Workstream dan status saat ini

| Workstream | Schema/contract saat ini | Runtime | Pekerjaan berikutnya |
|---|---|---|---|
| SG-001 Booking / Public Checkout | Checkout context, participant slots, participant data, dan Restricted Evidence binding tersedia pada schema; DP tetap 50%, 60%, 70% atau FULL 100% | Belum lengkap | Implementasi checkout, payment verification, encryption/age validation, evidence storage/scanner, dan integrasi |
| SG-003 PRE_TRIP | Tidak ada persistence PRE_TRIP; panduan peserta merupakan konten CMS/Catalog | Tidak ada PRE_TRIP workflow | Gunakan CMS untuk panduan; koordinasi peserta tetap proses NUN |
| SG-004 Departure crew roster | Kontrak roster sederhana per Departure telah ditetapkan; migration belum tersedia | Belum diimplementasikan | Review field/FK/unique/index, migration, API, Admin UI, audit, dan history snapshot |
| SG-005 Durable rate limiting | PostgreSQL-backed durable rate-limit foundation tersedia | Fondasi tersedia | Pertahankan test multi-instance, observability, dan threshold konfigurasi |
| SG-006 MFA challenge expiry | Challenge expiry menggunakan row lookup dan TTL; unused index tidak diperlukan | Fondasi tersedia | Pertahankan test expiry dan security regression |
| SG-008 Media purpose isolation | Purpose classification, upload intents, dan association guards tersedia pada schema | Provider/storage/scanner/CDN runtime belum lengkap | Implementasi adapter, preflight, upload/claim/delivery, cleanup, monitoring, dan release evidence |

## 3. Panduan peserta dan koordinasi NUN

- Konten paket dan perlengkapan dikelola melalui CMS/Catalog yang sudah tersedia.
- Tidak ada PRE_TRIP checklist, readiness state, evidence center, approval workflow, atau mandatory READY gate.
- NUN mengirim pengingat, mengonfirmasi rencana kedatangan, menyampaikan titik kumpul, dan menangani peserta melalui komunikasi personal seperti WhatsApp.
- KTP, NIK, dan informasi kesehatan tetap melalui Restricted Evidence/Booking; tidak dibagikan ke grup komunikasi biasa.

## 4. Departure participant manifest

Manifest merupakan read model dari peserta Booking `CONFIRMED` dengan CapacityAllocation yang masih eligible. Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, dan allocation `RELEASED` tidak masuk manifest aktif.

Core V1 tidak menyediakan attendance/check-in, status hadir/tidak hadir, actual-departure tracking, atau attendance correction. Booking confirmation tidak membuat attendance row atau memanggil Operations attendance port. Konfirmasi kehadiran dan koordinasi peserta tetap tanggung jawab NUN.

## 5. Cross-workstream invariants

- ZiroCraft Core tetap brand-neutral; kebijakan khusus NUN adalah tenant/business policy.
- Public checkout tidak memerlukan customer account, OTP, participant intake link, atau konfirmasi individual peserta.
- Payment mengelola kewajiban dan fakta pembayaran; tidak menulis data Operations.
- Meeting Point dipilih pada alur Booking dari opsi yang dikonfigurasi NUN; pilihan yang disetujui disimpan pada Booking.
- Restricted Evidence terpisah dari MediaAsset dan tidak pernah menjadi CMS media publik.
- Departure History menyimpan snapshot Departure, Booking, dan referensi peserta terdaftar; tidak menyatakan kehadiran fisik.
- TripExecution merepresentasikan pelaksanaan aktual, bukan persiapan PRE_TRIP.
- Departure crew roster dan execution-bound CrewAssignment adalah dua fakta yang berbeda.
- Tidak ada production-readiness claim tanpa bukti integrasi, keamanan, operasi, backup/restore, dan deployment.

## 6. Urutan implementasi

1. Booking/Payment runtime dan transaksi checkout/confirmation.
2. Restricted Evidence encryption, storage/scanner adapters, claim, cleanup, dan retention.
3. CMS/Catalog dan Scheduling runtime, termasuk konfigurasi opsi Meeting Point dan Booking selection.
4. Participant manifest read model dan Departure History snapshot.
5. Minimal Departure crew roster setelah schema migration disetujui.
6. MediaAsset storage/scanner/CDN runtime dan environment preflight.
7. Integration, concurrency, negative authorization, browser/E2E, observability, recovery, and release tests.

Urutan dapat berubah hanya jika dependency teknis atau keputusan bisnis yang nyata mengharuskannya. Jangan menambah attendance/check-in subsystem ke backlog V1.

## 7. Primary sources

- [Client Decision Register](../business/client-decisions-and-open-items.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Implementation Readiness Matrix](./implementation-readiness-matrix.md)
- [SG-001 Booking and Public Checkout](./sg-001-booking-public-checkout-design.md)
- [Operational Model V1](./sg-003-sg-004-operational-simplification-amendment.md)
- [SG-004 Minimal Departure Crew Roster](./sg-004-minimal-departure-crew-roster-specification.md)
- [SG-008 CMS Media Purpose Isolation](./sg-008-cms-media-purpose-isolation-design.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [PostgreSQL DDL Design](../domain/postgresql-ddl-design.md)
- [Transaction Specifications](../domain/transaction-specifications.md)
