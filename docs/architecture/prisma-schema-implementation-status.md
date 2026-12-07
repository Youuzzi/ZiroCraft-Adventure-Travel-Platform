# Status Implementasi Prisma Schema dan Migration

 > Status diperbarui 7 Desember 2026. Angka dan status merujuk branch `main` pada commit `60d7ec38821db3798444fbb654e304c2a82841e5`; dokumen ini membedakan persistence yang benar-benar tersedia dari runtime domain yang belum dibangun.

## 1. Baseline schema

- Main now has 99 models/tables and 862 scalar columns after PR #40 merged SG-001 (three tables and 54 scalar columns). The pre-SG-001 baseline was 96 tables/808 columns. Prisma validation and clean PostgreSQL 18.7 migration/catalog PR CI #47816998631 and main push CI #47817463800 both passed; no production deployment has occurred.
- Logical Schema dan Data Dictionary juga mencatat 99 tabel / 862 kolom pada main.
- Enam migration berada pada main:
  1. `20261205080000_initial_schema`
  2. `20261205090000_integrity_constraints`
  3. `20261205100000_mfa_replay_and_challenge_expiry`
  4. `20261206100000_durable_rate_limit_buckets`
  5. `20261206110000_recovery_code_rotation`
  6. `20261207100000_sg001_booking_public_checkout`
- SG-005 durable rate limit dan SG-006 MFA challenge expiry telah direkonsiliasi pada main. SG-008 MediaAsset purpose classification **belum** ada pada Prisma schema/migration main.
- Enam migration telah menjadi baseline CI pada main. Status CI harus tetap diverifikasi dari workflow run spesifik; clean migration/catalog checks tidak membuktikan runtime domain atau production readiness.

## 2. Migration and CI scope

CI memvalidasi Prisma schema/client generation, clean PostgreSQL migration deployment, catalog assertions, lint, typecheck, tests, dan build. CI green berarti artefak yang diperiksa lolos pada pipeline tersebut. CI tidak membuktikan:
- semua use case domain sudah tersedia;
- concurrency behavior pada seluruh workflow bisnis;
- semua integration/provider berfungsi;
- production secret provisioning, object storage/scanning, backup/restore, monitoring, dan incident response siap;
- kebijakan bisnis NUN telah diputuskan.

## 3. Runtime implementation status

Main memiliki NestJS API bootstrap, Health module, shared request context, dan fondasi Identity/Access. Identity/Access mencakup login/logout/me, server-side sessions, password hashing, authorization guards, audit, MFA/TOTP, replay protection, recovery codes, step-up, dan durable rate limiting sesuai implementasi yang merged.

Domain CMS, Catalog, Pricing, Scheduling, Booking, Payment, Cancellation/Refund, Operations, Crew, Finance, Notification, dan Outbox belum tersedia sebagai runtime use case lengkap hanya karena model/schema/API design sudah ada. Kontrak endpoint tetap Rancangan sampai controller, DTO, authorization, OpenAPI, integration tests, dan runtime evidence tersedia pada main.

## 4. Known schema gaps

| Gap | Status pada main | Consequence |
|---|---|---|
| SG-001 direct checkout participant persistence | Merged to main via PR #40; migration and Prisma schema passed PR CI #47816998631 and main CI #47817463800 | Main now contains the participant fields and Booker-level attestation with PublicCheckoutContext, CheckoutParticipantSlot, and TemporaryRestrictedUpload; public runtime remains unimplemented. Perluasan model + Booker-level checkout attestation, PublicCheckoutContext, CheckoutParticipantSlot, TemporaryRestrictedUpload; satu Booker dapat mengisi seluruh peserta, upload KTP private di-claim menjadi RestrictedEvidenceRecord pada transaksi Booking. No customer account, OTP, atau participant intake link. |
| SG-002 DepartureParticipantAttendance | Belum dimigrasikan | Live attendance terpisah dari immutable departure history belum tersedia |
| SG-003 DeparturePreparation / PRE_TRIP | Belum dimigrasikan | Checklist persistence belum tersedia |
| SG-004 DepartureCrewAssignment | Belum dimigrasikan | Planned crew assignment belum tersedia |
| SG-005 DurableRateLimitBucket | Selesai dan merged | Digunakan oleh durable multi-instance rate limiting |
| SG-006 MFA challenge expiry index | Selesai/reconciled | Index yang tidak dipakai query dihapus; expiry check tetap berjalan |
| SG-008 MediaAsset purpose | Belum dimigrasikan | Immutable purpose (`CMS_CONTENT`/`CATALOG_CONTENT`/`PAYMENT_PROOF`/`REFUND_PROOF`/`EXPENSE_ATTACHMENT`), safe backfill, dan DB association-purpose guards harus tersedia sebelum CMS/Media runtime; `OPERATIONAL_PRIVATE` tidak termasuk allowlist V1 sampai association Operations/Crew nyata tersedia |

RestrictedEvidenceRecord adalah penyimpanan evidence terenkripsi tersendiri dengan storage key dan encryption key reference; SG-008 MediaAsset purpose tidak boleh dianggap berlaku pada RestrictedEvidenceRecord.

## 5. Business decisions are not schema defaults

Keputusan berikut tidak boleh disimpulkan dari schema:
- Booking menjadi CONFIRMED otomatis setelah tahap pembayaran terpilih diverifikasi: DP sesuai nominal DP yang dipilih (minimal 50%, kurang dari 100%) atau FULL 100%;
- refund/cancellation policy oleh peserta, perlakuan DP, dan capacity release;
- paid checkout production sebelum refund policy resmi tersedia;
- aktivasi partial/multiple payout;
- booking expiry dan pembayaran terlambat;
- durasi retensi kategori yang belum memiliki dasar hukum/operasional.

Keputusan yang sudah dikonfirmasi — DP minimal 50%, FULL 100%, DP terverifikasi atau FULL terverifikasi mengubah Booking menjadi CONFIRMED, peserta minimal 17 tahun saat checkout, KTP sisi depan saja, semua Open/Private Trip mendukung DP, balance H-3, participant required fields, satu bootstrap Owner, dan operator cancellation choice — tercatat pada [Client Decision Register](../business/client-decisions-and-open-items.md). Jangan tanyakan ulang item CONFIRMED.

**SG-001 main schema delta 7 Desember 2026 (PR #40):** migration `20261207100000_sg001_booking_public_checkout` replaces exact-50% DP with minimum 50% and strictly below 100%; adds versioned participant fields, Booking-level Booker attestation, three checkout/upload tables, typed/composite FKs, indexes, conditional checks and deferred completeness triggers. This is merged to main and is not yet deployed to production. Payment service calculation and runtime checkout remain separate implementation work.

## 6. Production readiness gates

Masih diperlukan Owner provisioning/invitation/password reset, DB runtime grants, full PII/restricted evidence encryption and authorization review, audit redaction/sensitive-read review, integration/concurrency/security tests, object storage and scanning, backup/restore, deployment/monitoring, and rollback drills.

**Kesimpulan:** Prisma schema dan enam migration merupakan persistence baseline, bukan bukti bahwa Adventure Travel Platform V1 runtime telah selesai atau siap production.
