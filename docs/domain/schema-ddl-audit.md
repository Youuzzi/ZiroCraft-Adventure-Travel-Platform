# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status: audit skema dan migration chain setelah rekonsiliasi 5 Desember 2026. Baseline dua migration awal telah diperluas oleh tiga security migrations yang merged melalui PR #29 ke main (commit `61cb3d6`). CI #181/#182 berhasil; index challenge expiry yang tidak digunakan dihapus dan expiry index rate-limit dipakai cleanup job. Main after PR #40 contains 99 tables/862 columns; clean PostgreSQL 18.7 migration and catalog assertions passed in PR CI #47816998631 and main push CI #47817463800. There is no production deployment.

## 1. Hasil cakupan

| Pemeriksaan | Hasil |
|---|---:|
| Tabel pada Logical Schema | 99 (main after PR #40; historical pre-SG-001 baseline 96) |
| Tabel pada Data Dictionary | 99 |
| Definisi kolom eksplisit pada Data Dictionary | 862 |
| Tabel Logical Schema yang tidak ditemukan di Data Dictionary | 0 |
| Tabel Data Dictionary yang tidak tercakup pada DDL Design | 0 |
| Tabel tanpa definisi kolom yang dapat dipetakan | 0 |

Logical Schema dan Data Dictionary memiliki nama tabel yang identik. DDL Design memetakan seluruh tabel Data Dictionary dan menambahkan kontrak FK, UNIQUE, CHECK, partial index, kebijakan delete, serta urutan pembuatan. Tipe data, nullability, dan default kolom tetap mengikuti Data Dictionary.

## 2. Daftar tabel terverifikasi

### Identity and Access (9)
`users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `sessions`, `mfa_credentials`, `recovery_codes`, `rate_limit_buckets`.

### CMS and Media (17)
`pages`, `page_revisions`, `site_configurations`, `site_configuration_revisions`, `page_revision_media`, `travel_product_revision_media`, `site_configuration_revision_media`, `articles`, `article_categories`, `article_category_assignments`, `faq_items`, `navigation_menus`, `navigation_items`, `media_assets`, `gallery_albums`, `gallery_items`, `slug_redirects`.

### Destination Catalog (13)
`destinations`, `experience_categories`, `travel_products`, `travel_product_revisions`, `product_destinations`, `product_experiences`, `product_media`, `itinerary_variants`, `itinerary_days`, `itinerary_items`, `product_facilities`, `product_requirements`, `product_safety_notices`.

### Pricing (6)
`price_packages`, `package_inclusions`, `meeting_points`, `package_meeting_point_prices`, `add_ons`, `product_add_ons`.

### Scheduling and Capacity (5)
`departures`, `departure_meeting_points`, `departure_cancellation_events`, `departure_cancellation_resolutions`, `capacity_allocations`.

### Booking (13)
`bookers`, `private_trip_requests`, `private_trip_offers`, `private_trip_offer_lines`, `bookings`, `booking_participants`, `booking_add_ons`, `booking_price_snapshots`, `booking_price_snapshot_lines`, `booking_refund_policy_snapshots`, `booking_status_history`, `booking_cancellation_requests`, `idempotency_records`.

### Payment (10)
`payment_obligations`, `payment_instructions`, `payment_submissions`, `payment_verifications`, `payment_transactions`, `refunds`, `refund_payouts`, `refund_payout_attempts`, `refund_policies`, `refund_policy_rules`.

### Operations and Crew (7)
`trip_executions`, `operational_checklists`, `checklist_items`, `checklist_records`, `crew_profiles`, `crew_assignments`, `operational_notes`.

### Departure History, Restricted Evidence, and Legal Hold (6)
`departure_history_records`, `departure_history_participants`, `data_retention_policies`, `restricted_evidence_records`, `legal_hold_cases`, `legal_hold_subjects`.

### Finance (4)
`expense_categories`, `expenses`, `finance_adjustments`, `reconciliation_records`.

### Notification, Audit, and Platform Support (6)
`outbox_messages`, `notification_templates`, `notification_deliveries`, `notification_delivery_attempts`, `audit_events`, `app_settings`.

## 3. Invariant yang sudah direkonsiliasi

1. **Identifier independen:** Booking Reference dibuat saat Booking dibuat; Participant Reference stabil per peserta; Payment Transaction Reference dibuat per transaksi yang diakui; Departure Reference mengidentifikasi jadwal. UUID tetap menjadi PK dan payment reference bukan identitas peserta.
2. **Participant privacy:** identitas sensitif disimpan terenkripsi; data peserta hanya diakses melalui permission backend; manifest tidak menyalin NIK/dokumen; akses, ekspor, dan disclosure dicatat.
3. **Payment policy target (confirmed 7 Dec 2026):** FULL = 100%; DEPOSIT_AND_BALANCE DP minimal ROUND(amount_due × 50%, 2) dan kurang dari 100%, balance adalah seluruh sisa kewajiban. DP dan balance memiliki PaymentTransaction terpisah. **SG-001 main physical delta (PR #40):** migration `20261207100000_sg001_booking_public_checkout` changes the DP CHECK to minimum 50% and below 100%; it is merged to main but not deployed to production.
4. **Operator cancellation:** dipisahkan dari cancellation request peserta. Satu event per Departure dan resolution per Booking; FULL_REFUND mengembalikan 100% dana yang diterima tanpa potongan, satu Refund per transaksi sumber; RESCHEDULE tanpa biaya tambahan.
5. **Private Trip Offer:** snapshot jadwal, Meeting Point, itinerary, product, line items, currency, dan terms. Saat ACCEPTED, schedule dan Meeting Point harus final; konversi Offer → Departure → Booking atomik.
6. **CMS publication:** fixed templates, bukan page builder. Pages, TravelProducts, dan SiteConfiguration memiliki draft/published revision pointers dengan FK komposit pemilik; SiteConfiguration membekukan header/footer, navigation, FAQ, dan global SEO. Draft tidak mengubah konten publik; Publish atomik menerapkan snapshot. Public APIs dan Booking pricing membaca published revision saja. Articles tetap non-public di V1. Media publik wajib CLEAN + PUBLIC.
7. **Departure history:** manifest operasional berbeda dari historical roster. Snapshot membedakan `was_present` dan `actually_departed`, immutable dan dapat direvisi secara append-only.
8. **Retention:** Operational Database, Departure Historical Records, dan Restricted Evidence Archive terpisah. Retention policy versioned per kategori; tidak ada auto-delete sebelum policy ACTIVE, durasi/approver tersedia, dan tidak ada Legal Hold.
9. **Finance dan Outbox:** Finance tidak mengubah fakta sumber Booking/Payment; reconciliation dibatasi nilai transaksi sumber. Outbox ditulis dalam transaksi domain, memakai unique deduplication_key dan event_version, worker lease/SKIP LOCKED, at-least-once delivery, consumer idempotency; payload tidak membawa PII/evidence/secret. Finance tetap bukan GL/ERP.
10. **Refund payout:** setiap payout sukses wajib memiliki `payout_reference` dan `proof_media_asset_id`; Refund PAID bergantung pada agregat payout sukses, bukan approval.

## 4. Relasi komposit dan constraint yang wajib dipertahankan

- Departure dan PricePackage harus berasal dari TravelProduct yang sama.
- Booking, Departure, PricePackage, Offer, dan currency harus konsisten.
- CapacityAllocation harus memakai pasangan Booking–Departure yang benar.
- PaymentSubmission dan PaymentTransaction harus berasal dari PaymentObligation/payment_stage yang sama.
- Refund harus mengacu ke PaymentTransaction sumber yang benar dan ke salah satu sumber cancellation yang valid; customer cancellation request dan operator resolution tidak boleh terisi bersamaan.
- Page, TravelProduct, dan SiteConfiguration draft/published revision pointers harus menunjuk revision milik owner yang sama melalui FK komposit.
- Operator cancellation resolution dapat memiliki beberapa Refund, tetapi masing-masing Refund hanya mengembalikan satu PaymentTransaction sumber.
- Target UNIQUE komposit dibuat sebelum FK yang menggunakannya; FK opsional memakai NULL yang disengaja, bukan dummy reference.

## 5. Keputusan yang masih terbuka dan tidak memblokir baseline teknis

- Makna/tanda `price_adjustment` Meeting Point dan apakah berlaku per peserta atau per Booking.
- Kebutuhan dokumen tambahan di luar field peserta V1 yang sudah dikonfirmasi, bila ada persyaratan gunung/izin yang dapat diverifikasi.
- Penanganan bisnis pembayaran kurang/lebih.
- Kebijakan pembatalan peserta, kelayakan/nominal refund peserta, dan pelepasan kapasitas setelah pembatalan peserta.
- Payout sebagian tetap tidak diaktifkan sampai NUN menyetujuinya.
- Durasi retensi per kategori data dan dasar hukum/operasionalnya.
- Kategori alasan operasional dan detail laporan Finance.

Status teknis V1 dan transisi dasarnya sudah ditetapkan pada katalog lifecycle. Keputusan di atas tetap policy/configuration NUN dan tidak memblokir CHECK teknis yang tidak bergantung pada policy tersebut.

## 6. Batas audit dan gerbang berikutnya

Yang sudah diverifikasi secara statis:
- Kesamaan nama tabel Logical Schema dan Data Dictionary.
- Cakupan seluruh tabel Data Dictionary pada DDL Design.
- Referensi Booking/Participant/Payment/Departure terpisah.
- Kontrak DP, operator cancellation, CMS revision, historical roster, retention, dan refund payout evidence konsisten pada tiga dokumen utama.

Yang sudah dilakukan:
- Prisma Schema pada main memuat 99 model, 862 scalar columns, 93 Prisma unique constraints, 150 single-column FK relations, dan 8 composite FK relations (termasuk SG-001 slot/evidence ownership); catalog target SG-001: 116 non-primary unique indexes, 23 partial/expression unique indexes, 41 operational indexes, 192 CHECK constraints, and 40 user triggers.
- Pemeriksaan statis otomatis menemukan 99/99 nama tabel sama dan 862/862 nama kolom sama antara Data Dictionary dan Prisma; DDL mencakup 99/99 tabel.
- Migration 0001 Prisma baseline dan migration 0002 SQL integrity berhasil diterapkan pada PostgreSQL 18.7 kosong di CI.
- Migration 0002 menambahkan 24 composite FKs lintas domain (ditambah 6 composite FKs pointer CMS dari Prisma baseline), 20 partial/functional unique indexes, dan 31 user triggers. Setelah security migrations 0003–0005, katalog target memuat 105 non-primary unique indexes, 38 operational indexes, dan 169 CHECK constraints.
- Prisma validation, Client generation, migration deploy, lint, typecheck, tests, dan build lulus pada CI.

Yang sudah diverifikasi pada catalog PostgreSQL melalui CI:
- 96 application tables dan 96 primary keys.
- 173 foreign keys, termasuk 30 composite foreign keys.
- 105 non-primary unique indexes, termasuk 20 partial/expression unique indexes.
- 38 operational indexes; index MFA challenge expiry yang tidak digunakan dihapus, sedangkan rate-limit expiry index digunakan oleh cleanup job. 169 CHECK constraints dan 31 user triggers.
- Keberadaan partial unique indexes kritis serta trigger append-only, Private Trip Offer immutability, dan public media validation.

Yang belum dilakukan:
- Integration/concurrency tests khusus untuk kapasitas, konversi Offer, payment, refund, expiry, Outbox, dan retention worker.
- Uji privilege runtime role, audit redaction, dan restricted evidence authorization.
- Upgrade-path test dari versi schema sebelumnya dan seed/reference-data strategy.
- EXPLAIN ANALYZE untuk query kritis dengan data representatif.
- Production backup/restore, rollout, monitoring, dan rollback plan.



**Kesimpulan:** kontrak skema V1 telah direkonsiliasi dan seluruh migration chain 0001–0005 berhasil dijalankan pada PostgreSQL 18.7 bersih di CI. Ini membuktikan DDL dapat diterapkan, bukan bahwa semua perilaku bisnis sudah teruji atau aman untuk production. Tahap berikutnya adalah integration/concurrency tests, runtime privilege/security tests, seed/upgrade strategy, query-plan review, dan production rollout planning.

## 7. Security schema delta — Identity PR replacement

Pada main baseline setelah security migrations (sebelum SG-001), logical/data-dictionary schema memiliki 96 tabel dan 808 kolom. Security migration menambah `sessions.challenge_expires_at`, `mfa_credentials.last_accepted_counter`, `recovery_codes.revoked_at`, serta tabel `rate_limit_buckets` (9 kolom). `sessions_pending_challenge_expiry_idx` tidak dipertahankan karena tidak digunakan oleh request path atau cleanup worker; `rate_limit_buckets_expires_at_idx` mendukung cleanup job. Angka catalog historis untuk baseline tersebut adalah 96 tabel, 105 non-primary unique indexes, 38 operational indexes, dan 169 CHECK constraints; current main catalog after PR #40 contains 99 tables/862 columns with 116 non-primary unique indexes, 23 partial/expression unique indexes, 41 operational indexes, 192 CHECK constraints, and 40 user triggers.
