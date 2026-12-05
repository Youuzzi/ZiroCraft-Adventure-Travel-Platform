# Status Implementasi Prisma Schema dan Migration

## Inventaris kanonis

Prisma Schema dan migration direkonsiliasi dengan Logical Schema, Data Dictionary, DDL Design, dan Status Lifecycle Catalog.

- 95 Prisma models.
- 796 scalar columns.
- 84 Prisma-representable unique constraints.
- 143 relasi FK satu kolom dan 6 relasi FK komposit CMS owner/revision yang direpresentasikan di Prisma.
- PostgreSQL provider dengan Prisma 7 dan `@prisma/adapter-pg`.
- 95/95 nama tabel dan 796/796 nama kolom cocok antara Data Dictionary dan Prisma.

## Migration chain

1. `20261205080000_initial_schema` — Prisma baseline: seluruh tabel, primary key, unique constraints yang didukung Prisma, dan FK yang direpresentasikan di Prisma.
2. `20261205090000_integrity_constraints` — SQL integrity layer:
   - 24 FK komposit tambahan lintas domain (30 total termasuk 6 FK komposit CMS dari baseline Prisma).
   - 20 partial/functional unique indexes.
   - 37 operational indexes.
   - 168 row-local CHECK constraints.
   - 31 user triggers: trigger biasa dan deferred constraint triggers untuk append-only facts, finalisasi attempt satu kali, immutable published CMS revision/media, Outbox payload, policy version, dan pointer draft.

## Verifikasi CI yang sudah lulus

Migration chain lengkap berhasil diterapkan pada database PostgreSQL 18.7 kosong. Workflow CI terakhir yang diverifikasi (run #115) lulus pada seluruh langkah:

- Prisma schema validation dan Prisma Client generation.
- Migration deploy ke PostgreSQL 18.7.
- PostgreSQL catalog assertions.
- Lint, typecheck, test, dan build.

Catalog assertions memverifikasi:

- 95 application tables dan 95 primary keys.
- 173 foreign keys, termasuk 30 composite foreign keys.
- 104 non-primary unique indexes, termasuk 20 partial/expression unique indexes.
- 37 operational indexes, 168 CHECK constraints, dan 31 user triggers.
- Keberadaan partial unique indexes kritis serta trigger audit append-only, Private Trip Offer immutability, dan public media validation.

CI membuktikan migration dapat diterapkan dan objek database yang diharapkan tersedia pada database kosong. CI belum membuktikan seluruh perilaku runtime atau kesiapan production.

## Gerbang engineering berikutnya

1. Tambahkan PostgreSQL integration tests untuk constraint dan trigger behavior, termasuk negative cases dan forbidden transitions.
2. Tambahkan transaction/concurrency tests untuk Departure capacity, Private Trip conversion, payment recognition, refund ceiling, reconciliation, Outbox retry/idempotency, serta expiry/cancellation.
3. Uji database runtime roles: tabel append-only tidak dapat diubah/dihapus oleh role aplikasi; verifikasi authorization untuk PII dan Restricted Evidence.
4. Implementasikan retention/Legal Hold worker dengan deletion propagation dan audit trail.
5. Tambahkan seed/reference data hanya untuk data milik platform; jangan seed konten NUN, harga paket, Meeting Point, atau asumsi kebijakan refund.
6. Uji upgrade path, EXPLAIN ANALYZE untuk query Admin/public kritis, backup/restore, rollout, monitoring, dan rollback sebelum deployment.

## Status implementasi backend

Repository sudah memiliki NestJS API bootstrap, Health module, dan Prisma database package. Domain modules/use cases untuk Identity, CMS, Catalog, Booking, Payment, Operations, Finance, dan Outbox belum diimplementasikan. Implementasi backend dimulai dari fondasi Identity/Access dan shared request/security infrastructure, kemudian mengikuti dependensi domain.

## Batas keputusan bisnis

Migration tidak menetapkan kebijakan NUN yang belum disepakati: kelayakan/nominal refund peserta, pelepasan kapasitas setelah pembatalan peserta, ambang DP untuk Booking CONFIRMED, penanganan under/overpayment, dan durasi retensi per kategori. Technical allowlists dan integrity constraints menjadi baseline V1; hasil kebijakan tetap berupa konfigurasi/keputusan bisnis eksplisit.
