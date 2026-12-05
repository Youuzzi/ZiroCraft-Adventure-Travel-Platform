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

## Status verifikasi CI dan katalog schema

Migration chain lengkap berhasil diterapkan pada database PostgreSQL 18.7 kosong pada run sebelumnya (run #115). Namun run #135 pada PR #17, commit `6d6b183117ef34945a6043cb03b19f0817fa5e13` (workflow merge commit `6af6e859975772f450b574b1d434e3821dbcb0ab`), **gagal pada langkah PostgreSQL catalog assertion**. Jangan menyatakan CI terbaru lulus.

Rincian run #135:

- Prisma schema validation: lulus.
- Prisma Client generation: lulus.
- Migration deploy: lulus.
- Catalog assertion: gagal karena skrip mengharapkan 37 operational indexes, sedangkan PostgreSQL menemukan 38. Jumlah tabel (95), PK (95), FK (173), composite FK (30), unique indexes (104), partial/expression unique (20), CHECK (168), dan trigger (31) sesuai ekspektasi.
- Lint, typecheck, test, dan build: dilewati karena catalog assertion gagal.

Temuan ini menunjukkan **ekspektasi assertion belum disinkronkan dengan katalog aktual**, bukan kegagalan penerapan migration. Tetap verifikasi index ke-38 dan tujuan fungsionalnya sebelum mengubah angka assertion; jangan sekadar menaikkan angka tanpa memeriksa definisi index.

CI run #115 sebelumnya lulus pada seluruh langkah:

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

Repository sudah memiliki NestJS API bootstrap, Health module, shared request context, dan Prisma database package. Fondasi Identity/Access sedang berjalan pada PR #17, tetapi belum merged ke `main`. CMS, Catalog, Pricing, Scheduling, Booking, Payment, Operations, Crew, Finance, Notification, dan Outbox belum tersedia sebagai modul runtime/use case lengkap. Schema dan migration yang sudah ada adalah fondasi persistence, bukan bukti bahwa alur bisnis backend telah selesai.

## Batas keputusan bisnis

Migration tidak menetapkan kebijakan NUN yang belum disepakati: kelayakan/nominal refund peserta, pelepasan kapasitas setelah pembatalan peserta, ambang DP untuk Booking CONFIRMED, penanganan under/overpayment, dan durasi retensi per kategori. Technical allowlists dan integrity constraints menjadi baseline V1; hasil kebijakan tetap berupa konfigurasi/keputusan bisnis eksplisit.


## Gap schema terhadap target runtime modules

Schema Prisma yang ada merupakan fondasi, bukan bukti semua runtime use case sudah dapat diimplementasikan. Blueprinting menemukan kebutuhan model tambahan untuk participant-specific intake, operational attendance, Departure preparation, planned crew assignment, dan durable rate limiting. Lihat [Blueprint Resolusi Schema Gaps V1](../implementation/schema-gap-resolution-blueprint.md); proposal belum menjadi migration dan harus direview sebelum implementasi.