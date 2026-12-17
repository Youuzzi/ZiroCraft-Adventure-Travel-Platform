# Arsitektur Dokumentasi Kanonis ZiroCraft Travel

> **Status:** rancangan konsolidasi yang diperbarui berdasarkan audit 17 Desember 2026. Sasaran konsolidasi adalah sekitar 10 keluarga dokumen induk domain dan satu tracker implementasi hidup. Keluarga yang memiliki kontrak teknis sangat rinci boleh mempertahankan appendix khusus, tetapi hanya jika setiap appendix memiliki satu ownership yang jelas dan tidak menduplikasi isi parent. Jumlah ini bukan batas untuk memangkas detail. Seluruh keputusan bisnis, field, relasi, endpoint, permission, invariant, transaksi, test ID, acceptance criteria, serta batas runtime harus tetap dipertahankan.

## 1. Baseline dan prinsip

- Repository sumber: `Youuzzi/ZiroCraft-Adventure-Travel-Platform`.
- Baseline backend `main`: `65e13f52b537bfb7b213f3952837963a36d6e938`.
- Schema: 120 Prisma models dan 37 migration directories.
- CI #3428: SUCCESS pada exact SHA baseline.
- PR #137 telah merged; runtime yang masuk melalui PR tersebut harus dinilai dari source `main`, bukan lagi dianggap PR-only.
- Inventaris saat audit: 58 Markdown di `docs/` ditambah root `README.md`, total 59 file.
- Frontend berada di repository terpisah `Youuzzi/ZiroCraft-Travel-Frontend`; statusnya scaffold, bukan website/Admin operasional.
- Tracker implementasi yang dipertahankan: `docs/implementation/implementation-progress-checklist.md`.

### Prinsip konsolidasi

1. Satu keputusan memiliki satu canonical owner. Dokumen lain merujuk, bukan menyalin keputusan yang sama.
2. Pisahkan fakta schema, backend runtime, frontend runtime, test evidence, deployment environment, dan production readiness.
3. Keputusan bisnis NUN yang sudah disetujui tidak dibuka kembali hanya karena dokumen lama belum diperbarui.
4. Pertahankan seluruh detail teknis yang masih berlaku. Ringkasan tidak boleh menggantikan tabel field, endpoint, state transition, error contract, permission, locking, idempotency, trigger, atau test ID.
5. Status implementasi hanya hidup di tracker T. Dokumen desain menyimpan kontrak dan keputusan, bukan progres PR harian.
6. Semua dokumen ditulis dalam Bahasa Indonesia. Istilah teknis, identifier, nama enum, endpoint, code symbol, dan nama produk resmi tetap dalam bahasa aslinya.
7. Gunakan nama file deskriptif tanpa prefix angka/stage.
8. Dokumen sumber tidak boleh dihapus sebelum seluruh isinya dipetakan ke section tujuan, duplikasi diselesaikan, dan crosswalk diperiksa.
9. README dashboard dan indeks baru diperbarui setelah dokumen induk stabil.
10. Tidak menjalankan CI berulang saat drafting. CI dilakukan pada penutupan dokumentasi setelah diff final diperiksa.

## 2. Dokumen induk target

| Kode | File kanonis | Pemilik konten | Isi yang wajib dipertahankan |
|---|---|---|---|
| D1 | `docs/product/product-vision-and-requirements.md` | Product | Visi, persona, proposisi nilai, ruang lingkup V1, non-goals, kebutuhan pengguna, acceptance produk, batas brand, dan referensi UX. |
| D2 | `docs/business/business-workflows.md` + `docs/business/client-decisions-and-open-items.md` | Business | Satu dokumen alur bisnis kanonis dan satu register keputusan CONFIRMED; mencakup aktor, Open Trip/Private Trip, booking, payment, DP/FULL, refund, reschedule, H-3, pembatalan operator, roster, operasi trip, dan prosedur manual/offline. Schema-gap decision brief dan business audit sections diserap ke dua sumber otoritatif ini. |
| D3 | `docs/domain/domain-model-and-data-ownership.md` + appendix transaksi | Domain | Aggregate, entity, ownership, lifecycle, relasi domain, status, state machine, transaction boundary, lock order, idempotency, dan invariant lintas modul. `transaction-specifications.md` dipertahankan hanya sebagai appendix transaksi jika detail lock/concurrency unik tidak nyaman disatukan. |
| D4 | `docs/domain/postgresql-data-dictionary.md` + appendix DDL | Database | Data dictionary menjadi parent physical schema; `postgresql-ddl-design.md` menjadi appendix DDL/trigger/migration jika detail SQL unik perlu dipisah. Logical ERD dikelola bersama D3 dan dirujuk dari D4. Seluruh model/field/enum/FK/index/unique/check/trigger, migration chain, catalog assertions, preflight, backfill, dan compatibility constraints tetap dipertahankan. |
| D5 | `docs/api/api-contracts-v1.md` + appendix kontrak domain | API | API conventions/overview sebagai parent; kontrak Booking/Payment, CMS/Catalog/Scheduling, Operations/Finance/Outbox, dan Authentication tetap menjadi appendix teknis hanya selama masing-masing memuat detail route/DTO/error/permission unik. Tidak boleh ada salinan kontrak yang sama pada dua appendix. |
| D6 | `docs/architecture/backend-system-architecture.md` | Architecture/Backend | Modular monolith, database-per-client, module ownership, ports/adapters, use-case catalog, events/outbox, integration contracts, technology decisions, dependency DAG, dan backend runtime boundaries. |
| D7 | `docs/implementation/frontend-integration-specification.md` | Frontend | Public website, Admin, CMS UI, Team Directory UI, login/MFA/session, route/sitemap, design system, API integration, accessibility, SEO, loading/error/empty states, dan browser acceptance. |
| D8 | `docs/implementation/identity-security-implementation-specification.md` + appendix authorization/purpose | Security | Identity/session/MFA/security parent; `backend-authorization-matrix.md` dan `cms-media-purpose-isolation-design.md` tetap appendix hanya untuk permission matrix dan purpose/association detail yang unik. CSRF/Origin, trusted proxy, PII/NIK, encryption, audit/redaction, RestrictedEvidence, Retention/Legal Hold, threat model, dan security acceptance tetap satu keluarga. |
| D9 | `docs/implementation/media-runtime-implementation-specification.md` + appendix operasi | Operations | Media Runtime menjadi parent; `media-runtime-provisioning.md`, `backup-and-recovery-v1.md`, `finance-reconciliation-importer.md`, dan `operational-readiness-specification.md` dapat dipertahankan sebagai appendix runbook/provisioning hanya selama detail operasionalnya unik. CMS runtime dan RefundPayoutException runtime diintegrasikan sesuai ownership. |
| D10 | `docs/implementation/backend-testing-specification.md` | Quality/Release | Backend Testing menjadi satu-satunya parent quality/release. CI, test layers, PR quality policy, readiness, workplan, residual risk, production gates, dan sign-off evidence dikonsolidasikan ke D10; observability/runtime operations dimiliki D9; tidak ada appendix atau tracker status kedua. |
| T | `docs/implementation/implementation-progress-checklist.md` | Implementation tracking | Satu tracker hidup untuk checkbox per modul, status, dependencies, PR/commit, exact SHA, CI/test, evidence, blocker, dan tanggal verifikasi. |

## 3. Sumber yang dipetakan ke dokumen induk

### D1 — Produk, visi, dan ruang lingkup

- `docs/product/product-vision-and-requirements.md`
- `docs/reference-research/tiga-dewa-adventure-analysis.md` (hanya pola UX; bukan identitas atau konten NUN)

### D2 — Keputusan bisnis dan alur operasional

- `docs/business/business-workflows.md`
- `docs/business/client-decisions-and-open-items.md`
- `docs/business/nun-schema-gap-decision-brief.md`
- Bagian business lifecycle dari `docs/audits/private-trip-request-offer-lifecycle-audit.md`
- Bagian Departure/TripExecution/roster dari `docs/audits/departure-trip-execution-lifecycle-audit.md`
- Bagian Finance business rules dari `docs/audits/finance-outbox-reconciliation-audit.md`
- Detail checkout/participant form/payment UI dari `docs/implementation/booking-public-checkout-design.md` telah diserap ke D2/D5/D7/D8/D10; standalone file hanya provenance source.

### D3 — Model domain dan kepemilikan data

- `docs/domain/domain-model-and-data-ownership.md`
- `docs/domain/transaction-specifications.md`
- Model/lifecycle dari `docs/implementation/backend-use-case-catalog.md`
- Ownership/aggregate dari `docs/implementation/backend-data-traceability.md`
- Roster Departure/Crew aggregate dan lifecycle dari `docs/implementation/departure-crew-roster-specification.md`
- Invariant Private Trip, Departure, Finance, Crew, dan Team Directory dari dokumen audit terkait

### D4 — Database, schema, integrity, dan migration

- `docs/domain/postgresql-logical-schema.md`
- `docs/domain/postgresql-data-dictionary.md`
- `docs/domain/postgresql-ddl-design.md`
- `docs/domain/schema-implementation-status-and-readiness.md`
- `docs/implementation/schema-design-reconciliation-identity-and-roster.md` — provenance source for generic identity-document policy target already incorporated into D4 Data Dictionary/DDL and D8 privacy boundary; roster, Booker integrity, CI note, and status content have been absorbed into canonical parents/T. Not a NUN V1 implementation requirement.
- `docs/implementation/schema-gap-resolution-blueprint.md` — provenance SG/migration source; SG-001/003/004/005/006/008 and dependency/preflight contracts have been absorbed into D2–D10/T.
- Bagian schema/invariant dari `docs/implementation/cms-media-purpose-isolation-design.md`
- Bagian schema/constraint dari `docs/implementation/backend-data-traceability.md`

### D5 — Kontrak API dan integrasi

- `docs/api/api-contracts-v1.md`
- `docs/api/api-contracts-booking-payment-v1.md`
- `docs/api/api-contracts-cms-catalog-scheduling-v1.md`
- `docs/api/api-contracts-operations-finance-outbox-v1.md`
- `docs/api/authentication-and-authorization.md`
- Route dan DTO dari `docs/implementation/refund-payout-exception-runtime-specification.md`
- Roster API routes/DTO telah diserap ke `docs/api/api-contracts-operations-finance-outbox-v1.md`; standalone roster spec hanya provenance source.
- API integration requirements dari `docs/implementation/frontend-integration-specification.md`

### D6 — Arsitektur sistem dan desain backend

- `docs/architecture/backend-system-architecture.md`
- `docs/architecture/technology-selection.md`
- `docs/implementation/backend-module-integration-contracts.md`
- Use-case catalog dari `docs/implementation/backend-use-case-catalog.md`; application integration dari `docs/implementation/backend-module-integration-contracts.md`.
- Roster runtime/application behavior telah diserap ke OPS-007 pada D6; aggregate/invariants ke D3; authorization/CSRF ke D8; acceptance ke D10. Standalone roster spec bukan canonical backend/operations owner.

### D7 — Pengalaman frontend dan integrasi UI

- `docs/implementation/frontend-integration-specification.md` — termasuk Admin CrewProfile dan Departure Crew Roster UI flow yang diserap dari spesifikasi roster.
- Pengalaman publik, shell, dashboard, autentikasi, dan quality gates dari repository frontend `Youuzzi/ZiroCraft-Travel-Frontend`
- Status aktual route UI harus dibedakan dari target desain dan backend API yang tersedia

### D8 — Security, privacy, identity, dan authorization

- `docs/implementation/backend-authorization-matrix.md`
- Identity-document policy privacy/PII implications from `docs/implementation/schema-design-reconciliation-identity-and-roster.md` (future target, not NUN V1 schema/runtime requirement).
- `docs/implementation/cms-media-purpose-isolation-design.md`
- Bagian CSRF/permission dari `docs/api/authentication-and-authorization.md`
- Temuan security dari audit Identity, CMS/Media, dan Finance.
- D8 dan D10 kini mencatat exact mutating routes pada CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentExceptions yang belum memasang `CsrfGuard`, route-level positive/negative test requirements, dan release gate; T workstream 03 melacak remediation. `SessionAuthGuard`/`PermissionsGuard` serta Origin middleware bukan bukti synchronizer-token coverage.

### D9 — Runtime, operasi, deployment, dan recovery

- `docs/implementation/media-runtime-implementation-specification.md` sebagai parent Media Runtime.
- `docs/implementation/cms-runtime-implementation-specification.md` dan bagian runtime dari `docs/implementation/refund-payout-exception-runtime-specification.md` sesuai ownership domain.
- `docs/implementation/media-runtime-implementation-plan.md` implementation sequence dan per-environment activation gates; status progres dimiliki T dan kontrak runtime dimiliki parent Media Runtime.
- `docs/operations/media-runtime-provisioning.md`
- `docs/operations/backup-and-recovery-v1.md`
- `docs/operations/finance-reconciliation-importer.md`
- `docs/implementation/operational-readiness-specification.md`

### D10 — Testing, acceptance, dan release readiness

- `docs/implementation/backend-testing-specification.md` sebagai satu-satunya test/acceptance/release parent.
- `docs/implementation/backend-data-traceability.md` menjadi appendix D10 untuk mapping use case → model owner → API/permission → test evidence lintas domain. Ini snapshot traceability kontrak, bukan live progress tracker; T tetap satu-satunya tracker progres.
- Konten unik readiness matrix/planning/workplan dan audit register telah dipetakan ke D10/T/assessment; file sumber lama tersebut sudah dihapus pada branch dan tidak boleh diregenerasi sebagai tracker/parent kedua.
- `docs/implementation/documentation-consolidation-assessment.md` tetap bahan crosswalk sementara sampai final verification selesai; bukan sign-off atau progress tracker.

### Tracker T

- Pertahankan hanya `docs/implementation/implementation-progress-checklist.md` sebagai status progres hidup.
- Checklist status duplikat di workplan, readiness planning, audit register, dan README harus dihapus atau dipindahkan setelah evidence unik dipetakan.

## 4. Keputusan dan batas yang wajib dipertahankan

- DP hanya tepat 50% atau FULL 100%; tidak ada persentase DP lain.
- Satu PaymentObligation agregat per Booking; alokasi internal per peserta memakai ledger dan stable largest-remainder.
- Refund peserta: H-14+ 100%, H-13..H-7 50%, H-6..H-0 0% dari jumlah yang dibayar peserta.
- Reschedule maksimal satu kali, minimal H-7 sebelum trip awal, harga sama, sesuai ketersediaan.
- H-3 unpaid balance: slot dan dana yang sudah dibayar hangus sesuai keputusan; tidak ada attendance/check-in.
- Tidak ada foto/scan KTP pada V1; NIK dikumpulkan sebagai teks dan dilindungi sesuai kontrak privasi.
- PRE_TRIP readiness/checklist/evidence workflow bukan bagian Core V1; koordinasi dilakukan manual/offline.
- TeamMemberProfile adalah CMS Team Directory; CrewProfile/CrewRoster adalah operasi kru. Keduanya tidak boleh digabung.
- NUN mengelola konten melalui CMS; referensi Tigadewa hanya pola UX, bukan identitas, copy, katalog, atau konten.
- Media Cleanup Worker yang sudah ada dipertahankan secara proporsional; jangan menambah worker/service/role/infrastruktur baru tanpa kebutuhan nyata yang terdokumentasi.
- Modular Monolith dan database terisolasi per client tetap menjadi arsitektur target; bukan multi-tenant SaaS/control-plane.

## 5. Urutan konsolidasi dan penghapusan sumber

1. Audit seluruh isi setiap sumber, termasuk appendix/addendum dan tabel/diagram.
2. Buat crosswalk section-level: sumber, heading/range, informasi unik, keputusan/invariant, target section, dan disposition.
3. Susun D1–D10 dengan seluruh detail unik. Jangan hanya menambahkan dokumen sumber sebagai lampiran tanpa menyelesaikan duplikasi dan konflik.
4. Bandingkan setiap dokumen induk dengan source code/schema/API/test aktual; bedakan CURRENT, TARGET, dan ENVIRONMENT EVIDENCE REQUIRED.
5. Periksa semua link, heading, tabel, code identifiers, test IDs, migration IDs, route, permission, dan cross-reference.
6. Update T sebagai satu-satunya tracker hidup.
7. Setelah setiap source sepenuhnya terpetakan dan diverifikasi, hapus dokumen lama yang telah terserap atau duplikat. Jangan mempertahankan kumpulan dokumen lama hanya dengan label historical.
8. Pertahankan hanya audit/sign-off yang benar-benar memiliki nilai provenance dan belum terwakili pada D10.
9. Perbarui `docs/README.md` sebagai indeks 10 dokumen induk dan T.
10. Perbarui root `README.md` sebagai dashboard ringkas setelah seluruh dokumen stabil.
11. Jalankan pemeriksaan link, markdown, dan crosswalk; review diff lengkap.
12. CI dilakukan sekali pada penutupan dokumentasi. Merge hanya setelah CI sukses dan diff final disetujui.

## 6. Status pekerjaan

- Audit per kelompok telah dilakukan: API, Schema/Database, Business, Architecture, Backend, Frontend, Security, Testing, dan Readiness.
- Dokumen induk D1–D10 telah tersedia pada branch; isi parent dan appendix masih menjalani rekonsiliasi konflik, duplikasi, dan cross-reference.
- D9/D10 serta lintas D2/D4 menemukan dan memperbaiki drift status PR #137, Midtrans provider expiry, generic retention scope, Finance importer validation, backup capability boundary, dan route/source references.
- Beberapa sumber lama sudah dihapus setelah crosswalk; sumber composite schema/roster/checkout/traceability lainnya belum dihapus karena final unique-content crosswalk dan approval cleanup belum selesai.
- Branch dokumentasi: `docs/domain-documentation-reconciliation`.
- `main` tidak diubah oleh pekerjaan dokumentasi ini.
