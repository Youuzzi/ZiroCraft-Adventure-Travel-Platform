# Rencana Kerja Implementasi V1 — Schema dan Runtime

> **Gerbang wajib:** pekerjaan runtime modul bisnis belum boleh dimulai sampai audit seluruh dokumentasi selesai, seluruh modul memiliki spesifikasi Product/Business, Domain, Database, API, Application/Integration, Security, dan Testing/Acceptance yang saling konsisten, serta dokumen otoritatif disetujui. Rencana ini adalah urutan implementasi setelah tahap Docs-First ditutup; bukan izin untuk mulai coding sekarang.

> **Status tracking:** tabel workstream dan urutan di dokumen ini merupakan rencana/provenance sumber, bukan tracker progres aktif. Status/evidence berjalan berada pada [Implementation Progress Checklist](./implementation-progress-checklist.md). Workplan tetap dipertahankan sebagai sumber sequencing yang dirujuk blueprint; sumber ini tetap `PARTIAL` pada crosswalk.

Dokumen ini menjadi peta kerja implementasi V1 berdasarkan schema PostgreSQL yang sudah ada, kontrak domain/API, dan keputusan bisnis yang telah dikonfirmasi. Keberadaan schema atau dokumen tidak berarti runtime bisnis sudah tersedia.

## 1. Prinsip pelaksanaan

- `main` adalah sumber kebenaran untuk schema dan implementasi.
- Implementasi mengikuti kepemilikan domain, kontrak API, batas transaksi, otorisasi, dan pengujian penerimaan.
- Jangan membangun workflow hanya karena aktivitas tersebut terjadi dalam bisnis. Sistem hanya menangani kebutuhan yang memiliki manfaat dan kebutuhan data yang jelas.
- Core tidak mengelola SOP NUN yang dapat dilakukan melalui koordinasi langsung.
- Setiap perubahan schema/runtime harus memperbarui seluruh dokumen terkait dalam satu perubahan yang koheren.
- Status rancangan, schema, runtime, CI, staging, dan production harus dilaporkan secara terpisah.
- Tidak boleh mengklaim fitur tersedia hanya karena model Prisma, migration, endpoint draft, atau dokumen spesifikasi sudah ada.

## 2. Snapshot workstream dan status baseline

| Workstream | Schema/kontrak pada baseline sumber | Runtime pada baseline sumber | Pekerjaan berikutnya menurut rencana baseline |
|---|---|---|---|
| SG-001 Booking / Public Checkout | Checkout context, participant slots, dan data peserta tersedia pada schema; foto/scan KTP serta binding Restricted Evidence bukan kebutuhan checkout NUN V1; DP tepat 50% atau FULL 100% | Belum lengkap | Implementasi checkout, verifikasi pembayaran, enkripsi NIK/validasi usia, dan integrasi Midtrans. Media SG-008 pada NUN V1 hanya digunakan untuk bukti payout refund (`REFUND_PROOF`) dan lampiran biaya (`EXPENSE_ATTACHMENT`); tidak ada customer payment receipt upload atau `PAYMENT_PROOF` pada alur pembayaran Midtrans. |
| SG-003 PRE_TRIP | Tidak ada persistence PRE_TRIP; panduan peserta merupakan konten CMS/Catalog | Tidak ada PRE_TRIP workflow | Gunakan CMS untuk panduan; koordinasi peserta tetap proses NUN |
| SG-004 Departure crew roster | Persistence `CrewProfile` dan `DepartureCrewRosterEntry` serta migration telah tersedia pada `main` melalui M2E | Status runtime/API/test harus mengikuti bukti M2E terbaru; jangan mengulang pekerjaan schema/migration yang sudah masuk `main` | Tutup hanya gap runtime, UI, deployment, atau acceptance yang masih tercatat pada Readiness Matrix; pertahankan pemisahan TeamMemberProfile CMS dari CrewProfile operasional |
| SG-005 Durable rate limiting | Fondasi durable rate-limit berbasis PostgreSQL tersedia | Fondasi tersedia | Pertahankan pengujian multi-instance, observability, dan threshold konfigurasi |
| SG-006 MFA challenge expiry | Challenge expiry menggunakan row lookup dan TTL; unused index tidak diperlukan | Fondasi tersedia | Pertahankan pengujian expiry dan security regression |
| SG-008 Media purpose isolation | Purpose classification, upload intents, dan association guards tersedia pada schema | Runtime lokal tersedia pada `main` setelah PR #137 di-merge: persistent filesystem, ClamAV, local image variants, backend public delivery, dan cleanup worker; populated-database/storage preflight dan staging belum diverifikasi | Selesaikan review kode/kontrak, jalankan CI pada head final, lalu verifikasi deployment preflight, filesystem, scanner, reverse proxy/no-store, upload-to-public-delivery E2E, cleanup, monitoring, dan bukti rilis di VPS. Provider/CDN eksternal bukan prasyarat NUN V1 |

## 3. Panduan peserta dan koordinasi NUN

- Konten paket, destinasi, itinerary, dan perlengkapan harus dikelola melalui CMS/Catalog; CMS Page runtime untuk lima template dan Team Directory sudah tersedia pada `main`, tetapi Catalog product/package/destination management belum memiliki runtime lengkap.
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

## 6. Urutan implementasi dan rekonsiliasi status

Urutan ini membedakan runtime yang sudah tersedia pada `main`, domain yang masih berupa target, dan bukti deployment yang belum tersedia. PR #137 sudah merged; jangan memperlakukan komponen runtime tersebut sebagai PR-only. Jangan mengulang migration atau schema work yang sudah selesai. Perubahan urutan berikutnya hanya dibenarkan oleh dependensi teknis nyata yang didokumentasikan.

1. **Baseline schema M1A–M3C dan M2E — tersedia pada `main`**
   - M1A menghapus artefak upload KTP dan guard `KTP_FRONT`; NUN V1 tetap input NIK teks.
   - M1B menegakkan DP tepat 50%; M1C/M1D menutup guard integritas Booker dan one-successful-payout sesuai kontrak.
   - M2A menyediakan persistence access grant Booker dan Private Trip; M2D menyediakan lifecycle peserta dan cancellation scope; M2E menyediakan persistence roster kru Departure.
   - M3A menyediakan participant allocation ledger; M3B/M3B2 menyediakan PaymentException dan RefundPayoutException; M3C menyediakan typed reconciliation.
   - Tidak ada pekerjaan migration/persistence untuk item di atas yang boleh dimasukkan kembali sebagai gap `main`. Generic identity-document policy lintas instalasi tetap gap terpisah dan bukan blocker NUN V1.
   - Populated-database preflight dan bukti upgrade pada database target tetap merupakan gerbang deployment, bukan alasan menyatakan migration belum tersedia.
2. **Core Foundation**
   - Identity/Access dan provisioning sesuai gap aktual pada Readiness Matrix.
   - Konfigurasi instalasi, audit, security foundation, dan shared infrastructure.
   - Verifikasi Media Runtime SG-008 yang sudah berada pada `main` terhadap populated-database/storage preflight, ClamAV, reverse proxy/no-store, cleanup retry, dan bukti staging/VPS; jangan membuat ulang storage/scanner worker yang sudah tersedia.
3. **Content & Catalog**
   - CMS Page structured content, revision, preview, dan publication untuk lima template tetap serta TeamMemberProfile Admin/Public tersedia pada `main` setelah PR #137 di-merge. SiteConfiguration, navigasi, FAQ, Gallery management API, dan frontend CMS Admin tetap belum tersedia.
   - Direktori profil tim/pemandu menggunakan TeamMemberProfile + revision/media association yang sudah tersedia pada `main`; Admin UI dan website publik tetap pekerjaan repository frontend terpisah dan belum terintegrasi.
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
   - Finance operational recordkeeping/reconciliation dan integrasi pendukung sesuai gap runtime aktual. Typed reconciliation persistence M3C sudah tersedia di `main`; Outbox/notification worker dinilai terpisah berdasarkan bukti implementasi.
9. **Security Hardening & Release Readiness**
   - Security hardening, integration/concurrency/E2E tests, observability, backup/restore, deployment, incident response, dan release readiness.

## 7. Sumber utama

- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
- [Register Audit dan Kematangan Dokumentasi](../documentation-audit-register.md)
- [Blueprint Resolusi Kesenjangan Schema](./schema-gap-resolution-blueprint.md)
- [Matriks Kesiapan Implementasi](./implementation-readiness-matrix.md)
- [Desain Booking dan Checkout Publik SG-001](./booking-public-checkout-design.md)
- [Model Operasional V1](../business/business-workflows.md)
- [Spesifikasi Roster Kru Departure Sederhana SG-004](./departure-crew-roster-specification.md)
- [Desain Isolasi Purpose Media SG-008](./cms-media-purpose-isolation-design.md)
- [Logical Schema PostgreSQL](../domain/postgresql-logical-schema.md)
- [Data Dictionary PostgreSQL](../domain/postgresql-data-dictionary.md)
- [Desain DDL PostgreSQL](../domain/postgresql-ddl-design.md)
- [Spesifikasi Transaksi](../domain/transaction-specifications.md)
