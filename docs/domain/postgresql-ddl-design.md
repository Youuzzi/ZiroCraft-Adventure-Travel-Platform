# Rancangan DDL Fisik PostgreSQL V1

> Status: rancangan fisik untuk review, 4 Desember 2026. Baseline target adalah PostgreSQL 18 (mulai diuji pada 18.7). Dokumen ini menerjemahkan data dictionary dan review integritas menjadi kontrak DDL yang dapat dieksekusi. Ini **belum migration SQL**. Keputusan operasional yang masih terbuka dan pengujian integrasi tetap menjadi gerbang sebelum migration dibuat.

## 1. Tujuan dan aturan yang tidak boleh berubah

- V1 tidak membuat tabel, FK, index, API, atau alur untuk penjualan merchandise, inventaris/penyewaan alat mandiri, maupun pengelolaan armada/rental transportasi. `add_ons` hanya untuk layanan pelengkap perjalanan; `private_trip_offer_lines` merinci biaya/layanan dalam satu paket perjalanan. Transportasi boleh menjadi fasilitas/komponen paket Open Trip maupun Private Trip. Pada `private_trip_offer_lines`, TRANSPORT dapat dipakai dalam quotation Private Trip format apa pun sesuai itinerary; LODGING hanya untuk quotation Private Trip Camping. Keduanya bukan transaksi rental mandiri.

- Satu deployment dan satu database PostgreSQL khusus untuk setiap klien. Tidak ada `tenant_id` untuk isolasi antar-klien.
- Semua tabel menggunakan schema `public` pada baseline, kecuali keputusan deployment kemudian menetapkan schema terpisah.
- Nama tabel jamak dan kolom `snake_case`; nama constraint/index eksplisit dan stabil.
- PK internal `uuid`; FK menggunakan tipe yang sama.
- Waktu absolut `timestamptz`; tanggal kalender `date`; uang `numeric(14,2)` disertai `char(3)`; persentase `numeric(7,4)`; kuantitas pecahan `numeric(12,3)`; counter byte `bigint`; status `varchar` + CHECK.
- Tidak menggunakan FLOAT/REAL/DOUBLE untuk uang atau persentase.
- Tidak menggunakan PostgreSQL ENUM pada V1. Perubahan status harus tetap tervalidasi domain dan history.
- Tidak menyimpan password/token/secret mentah. Bukti pembayaran dan media privat tidak boleh menjadi objek publik.
- Tidak ada hard delete untuk data transaksi, pembayaran, refund, audit, atau master yang sudah direferensikan.
- DP V1 tepat 50% dan FULL 100%; tidak ada DP configurable. Deadline, refund peserta, biaya pembatalan peserta, dan expiry yang belum disetujui NUN tidak diberi default.

## 2. Keputusan tipe, default, dan representasi

### 2.1 Primary key dan waktu

1. Setiap PK UUID memakai `DEFAULT gen_random_uuid()` jika versi PostgreSQL target mendukung fungsi bawaan tersebut. Fungsi ini tersedia pada PostgreSQL modern; tidak perlu menambah extension hanya untuk UUID. Bila versi final lebih tua dari baseline yang mendukungnya, strategi UUID harus diputuskan sebelum migration.
2. Semua kolom `created_at` yang memang dicatat memiliki `NOT NULL DEFAULT now()`. Semua `updated_at` yang ada memiliki `NOT NULL DEFAULT now()`; aplikasi wajib memperbaruinya pada setiap mutasi atau gunakan trigger tunggal yang konsisten. Jangan mengandalkan default untuk memperbarui timestamp.
3. `now()` adalah waktu transaksi; worker menggunakan waktu database untuk klaim/lease agar jam antar-host tidak menjadi sumber kebenaran.
4. Kolom timestamp opsional tetap NULL sampai peristiwa benar-benar terjadi. Jangan mengisi timestamp lifecycle lebih awal.
5. Kolom tanggal permintaan Private Trip memakai `date`, bukan timestamp, selama bisnis hanya menyatakan tanggal.

### 2.2 Teks, slug, email, dan status

- Email login disimpan dalam `email varchar(320)` untuk tampilan dan `normalized_email varchar(320)` untuk pencarian/keunikan. Normalisasi dilakukan secara deterministik di aplikasi; UNIQUE pada `normalized_email`.
- Slug menggunakan `varchar` sesuai data dictionary dan unique expression index `lower(slug)`. Semua query lookup slug harus memakai normalisasi yang sama.
- Kode bisnis seperti booking_reference, offer_code, role code, dan setting_key memakai UNIQUE biasa setelah normalisasi di aplikasi bila diperlukan.
- Status menggunakan `varchar(24)` atau panjang yang dinyatakan data dictionary; setiap tabel memiliki CHECK allowlist yang diturunkan dari state machine domain. Jangan menebak status tambahan ketika state machine belum ditentukan.
- Kolom JSONB hanya untuk dokumen konten, snapshot, metadata, konfigurasi non-secret, dan payload outbox yang dibatasi. Relasi inti tetap FK relasional.
- `checksum`, `token_hash`, `code_hash`, `request_hash` menggunakan representasi hex `varchar(128)` sesuai kamus data; validasi panjang/format di CHECK bila algoritma final dipilih. Jangan mencampur hex dan bytea.

### 2.3 Uang dan kuantitas

- Semua nominal: `numeric(14,2) NOT NULL` kecuali data dictionary secara eksplisit mengizinkan NULL.
- Semua nilai uang mempunyai currency `char(3)`; gunakan kode ISO 4217 huruf kapital yang divalidasi aplikasi. Jangan mengasumsikan satu mata uang permanen di skema.
- Persentase: `numeric(7,4)`; refund_percentage dibatasi 0–100. DP V1 tepat 50% dari grand_total; FULL 100%. Refund peserta tetap kebijakan NUN.
- Jumlah orang/unit: `integer`; nilai positif/nonnegatif memakai CHECK.
- Kuantitas item quotation/snapshot: `numeric(12,3)`; kuantitas add-on yang hanya bisa berupa unit utuh tetap `integer`.
- Perhitungan total lintas baris tidak dapat dijamin CHECK biasa; validasi dalam transaksi dan reconciliation.

## 3. Kebijakan FK, delete, dan update

### 3.1 Default referensial

- Seluruh FK menggunakan `ON UPDATE RESTRICT ON DELETE RESTRICT` sebagai default.
- FK aktor seperti `assigned_by_user_id`, `reviewed_by_user_id`, `created_by_user_id`, `verified_by_user_id`, dan `actor_user_id` boleh NULL untuk bootstrap atau tindakan sistem yang sah; bila nilainya terisi tetap RESTRICT.
- Relasi many-to-many dan child konfigurasi yang benar-benar tidak memiliki nilai historis mandiri dapat dihapus hanya melalui use case eksplisit setelah dipastikan belum direferensikan. DDL baseline tetap RESTRICT; jangan menambahkan CASCADE global.
- Tidak ada CASCADE dari Booking ke peserta, payment, refund, snapshot, allocation, history, audit, atau finance.
- Master katalog yang sudah dipakai transaksi dinonaktifkan/diarsipkan. Jangan hapus record yang sudah menjadi sumber snapshot.

### 3.2 FK komposit wajib

Tambahkan UNIQUE constraint target berikut meskipun `id` sendiri sudah PK:
- `price_packages(id, travel_product_id)` sebagai target pasangan paket/produk.
- `private_trip_requests(id, travel_product_id)` sebagai target untuk menjaga produk pada request.
- `private_trip_offers(id, travel_product_id, currency)` sebagai target Booking agar offer, produk, dan currency tidak dapat tertukar.
- `private_trip_offers(id, meeting_point_id)` sebagai target agar Meeting Point Booking Private Trip identik dengan Meeting Point pada Offer.
- `private_trip_offers(id, participant_count)` dan `private_trip_offers(id, travel_product_id, currency, grand_total)` sebagai target untuk memastikan Booking memakai jumlah peserta dan total komersial yang disepakati pada Offer.
- `private_trip_offers.meeting_point_id` → `meeting_points`; snapshot lokasi pada Offer membekukan nama/alamat/instruksi saat penawaran dikirim.
- `price_packages(id, currency)` sebagai target FK konsistensi currency paket.
- `price_packages(id, travel_product_id, currency)` sebagai target FK agar Booking hanya memakai paket produk/currency yang benar.
- `bookings(id, travel_product_id, currency, grand_total)` sebagai target FK agar PriceSnapshot identik dengan total/currency Booking.
- `departures(id, travel_product_id)` dan `departures(id, travel_product_id, price_package_id)` sebagai target relasi produk/paket Departure.
- `itinerary_variants(id, travel_product_id, price_package_id)` sebagai target itinerary produk+paket.
- `bookings(id, departure_id)` sebagai target pasangan booking/keberangkatan.
- `booking_cancellation_requests(id, booking_id)` agar cancellation case pada Refund berasal dari Booking yang sama.
- `payment_obligations(id, booking_id, currency)` agar sumber kewajiban cocok dengan Booking dan currency.
- `payment_transactions(id, payment_obligation_id, currency)` agar sumber transaksi cocok dengan kewajiban dan currency.
- `refunds(id, currency)` sebagai target payout/attempt.
- `refund_payouts(id, refund_id, currency)` sebagai target attempt sukses.

Gunakan FK komposit:
- `pages(current_draft_revision_id, id)` → `page_revisions(id, page_id)` and `pages(published_revision_id, id)` → the same target; both pointers must belong to that Page.
- `travel_products(current_draft_revision_id, id)` and `travel_products(published_revision_id, id)` → `travel_product_revisions(id, travel_product_id)`.
- `site_configurations(current_draft_revision_id, id)` and `site_configurations(published_revision_id, id)` → `site_configuration_revisions(id, site_configuration_id)`.
- `departures(price_package_id, travel_product_id)` → `price_packages(id, travel_product_id)`. Karena `price_package_id` nullable untuk Departure Private Trip khusus, MATCH SIMPLE membolehkan pasangan NULL; jangan mengisi dummy package.
- `departure_meeting_points(departure_id, travel_product_id)` → `departures(id, travel_product_id)`; this remains enforceable for all mapped Open Trip rows.
- `departure_meeting_points(price_package_id, travel_product_id)` → `price_packages(id, travel_product_id)`; `price_package_id` is NOT NULL because this mapping is Open Trip/package-backed only.
- `departure_meeting_points(itinerary_variant_id, travel_product_id, price_package_id)` → `itinerary_variants(id, travel_product_id, price_package_id)`; MATCH SIMPLE membolehkan itinerary NULL during configuration.
- `departure_meeting_points(price_package_id, meeting_point_id)` → `package_meeting_point_prices(price_package_id, meeting_point_id)`; Meeting Point harus diizinkan pada paket.
- `package_meeting_point_prices(price_package_id, currency)` dan `departure_meeting_points(price_package_id, currency)` → `price_packages(id, currency)`.
- `bookings(departure_id, travel_product_id)` → `departures(id, travel_product_id)`.
- `capacity_allocations(booking_id, departure_id)` → `bookings(id, departure_id)`; FK departure terpisah redundant.
- `bookings(price_package_id, travel_product_id)` → `price_packages(id, travel_product_id)`; nullable untuk Booking Private Trip khusus.
- `bookings(price_package_id, travel_product_id, currency)` → `price_packages(id, travel_product_id, currency)`; nullable untuk Booking Private Trip khusus.
- `private_trip_offers(private_trip_request_id, travel_product_id)` → `private_trip_requests(id, travel_product_id)`.
- `bookings(private_trip_offer_id, travel_product_id, currency, grand_total)` → `private_trip_offers(id, travel_product_id, currency, grand_total)`; nullable untuk Booking Open Trip.
- `bookings(private_trip_offer_id, participant_count)` → `private_trip_offers(id, participant_count)`; nullable untuk Booking Open Trip.
- `bookings(private_trip_offer_id, meeting_point_id)` → `private_trip_offers(id, meeting_point_id)`; Private Trip Meeting Point harus sama dengan Offer. Open Trip Meeting Point membership divalidasi di transaksi terhadap `departure_meeting_points`.
- `payment_transactions(payment_obligation_id, currency)` → `payment_obligations(id, currency)`.
- `payment_transactions(payment_submission_id, payment_obligation_id, payment_stage)` → UNIQUE target pada PaymentSubmission.
- `refunds(payment_obligation_id, booking_id, currency)` → `payment_obligations(id, booking_id, currency)`.
- `refunds(payment_transaction_id, payment_obligation_id, currency)` → `payment_transactions(id, payment_obligation_id, currency)`.
- `refunds(booking_cancellation_request_id, booking_id)` → `booking_cancellation_requests(id, booking_id)`; `refunds(departure_cancellation_resolution_id, booking_id)` → `departure_cancellation_resolutions(id, booking_id)`; kedua source nullable dan mutually exclusive.
- `refund_payouts(refund_id, currency)` → `refunds(id, currency)`.
- `refund_payout_attempts(refund_id, currency)` → `refunds(id, currency)`.
- `refund_payout_attempts(payout_id, refund_id, currency)` → `refund_payouts(id, refund_id, currency)`.
- FK sederhana lain tetap digunakan untuk entitas induk.

**Catatan implementasi:** kolom FK komposit harus nullable/NOT NULL sesuai relasi. CHECK sumber harga pada Booking memastikan tepat satu dari `price_package_id` dan `private_trip_offer_id` terisi. FK komposit saja tidak memastikan offer/request/product cocok; validasi itu tetap bagian transaksi penerimaan offer.

## 4. Kontrak tabel per domain

Tipe dan nullability seluruh kolom mengikuti `postgresql-data-dictionary.md` (95 tabel, 796 kolom setelah audit CMS revision pointers, revision-scoped media, audit context, dan Outbox idempotency). Daftar di bawah menetapkan hubungan FK, kunci, dan aturan fisik yang wajib diterapkan; kolom yang tidak disebutkan tetap mengikuti kamus data. Setiap perubahan kolom harus diselaraskan pada ketiga dokumen skema.

### 4.1 Identity and Access

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `users` | — | PK `id`; UNIQUE `normalized_email`; CHECK status IN ('INVITED','ACTIVE','SUSPENDED','DISABLED') |
| `roles` | — | PK; UNIQUE `code` |
| `permissions` | — | PK; UNIQUE `code` |
| `user_roles` | `user_id → users`, `role_id → roles`, `assigned_by_user_id → users` nullable | PK (`user_id`, `role_id`); FK RESTRICT |
| `role_permissions` | `role_id → roles`, `permission_id → permissions` | PK (`role_id`, `permission_id`) |
| `sessions` | `user_id → users` | UNIQUE `token_hash`; CHECK `expires_at > created_at`; index `(user_id, expires_at)` |
| `mfa_credentials` | `user_id → users` | CHECK type allowlist; secret_ciphertext bukan secret plaintext; index (`user_id`, `revoked_at`) untuk lifecycle credential; CHECK type IN ('TOTP') |
| `recovery_codes` | `user_id → users` | UNIQUE (`user_id`, `code_hash`); index untuk kode belum digunakan |

### 4.2 CMS dan media

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `pages` | `current_draft_revision_id → page_revisions`, `published_revision_id → page_revisions` nullable | UNIQUE index `lower(slug)`; template_key code allowlist; CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); PUBLISHED/UNPUBLISHED require published_revision_id; DRAFT requires current_draft_revision_id; composite owner/revision FKs enforce same page; ON/OFF preserves published revision |
| `page_revisions` | `page_id → pages`, `edited_by_user_id → users` nullable | UNIQUE (`page_id`, `revision_number`), UNIQUE (`id`, `page_id`); revision_number > 0; publication_state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; partial UNIQUE (`page_id`) WHERE publication_state='DRAFT'; published snapshots immutable |
| `site_configurations` | `current_draft_revision_id → site_configuration_revisions`, `published_revision_id → site_configuration_revisions` nullable | UNIQUE code; CHECK code='PRIMARY' to enforce one singleton configuration; CHECK status DRAFT/PUBLISHED/UNPUBLISHED; PUBLISHED/UNPUBLISHED require published_revision_id; DRAFT requires current_draft_revision_id; composite owner/revision FKs enforce same configuration |
| `site_configuration_revisions` | `site_configuration_id → site_configurations`, `edited_by_user_id → users` nullable | UNIQUE (`site_configuration_id`, `revision_number`), UNIQUE (`id`, `site_configuration_id`); revision_number > 0; publication_state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; partial UNIQUE (`site_configuration_id`) WHERE publication_state='DRAFT'; immutable global chrome/navigation/FAQ snapshot |
| `page_revision_media` | `page_revision_id → page_revisions`, `media_asset_id → media_assets` | UNIQUE (`page_revision_id`, `media_asset_id`, `usage_role`); CHECK sort_order >= 0; index revision/order; published references require CLEAN + PUBLIC |
| `travel_product_revision_media` | `travel_product_revision_id → travel_product_revisions`, `media_asset_id → media_assets` | UNIQUE (`travel_product_revision_id`, `media_asset_id`, `usage_role`); CHECK role COVER/GALLERY and sort_order >= 0; index revision/order; published references require CLEAN + PUBLIC |
| `site_configuration_revision_media` | `site_configuration_revision_id → site_configuration_revisions`, `media_asset_id → media_assets` | UNIQUE (`site_configuration_revision_id`, `media_asset_id`, `usage_role`); CHECK sort_order >= 0; index revision/order; published references require CLEAN + PUBLIC |
| `articles` | `author_user_id → users` nullable | UNIQUE index `lower(slug)`; no public V1 route until article revision lifecycle is approved; CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); no public V1 route until article revision lifecycle is approved |
| `article_categories` | — | UNIQUE index `lower(slug)` |
| `article_category_assignments` | `article_id → articles`, `category_id → article_categories` | PK (`article_id`, `category_id`) |
| `faq_items` | — | CHECK sort_order >= 0; draft source only; public FAQ is in SiteConfigurationRevision snapshot |
| `navigation_menus` | — | UNIQUE `code`; draft source only; public navigation is in SiteConfigurationRevision snapshot |
| `navigation_items` | `menu_id → navigation_menus`, `parent_id → navigation_items` nullable | CHECK sort_order >= 0; self-parent dilarang; siklus tree dicegah di service; draft source only |
| `media_assets` | `uploaded_by_user_id → users` nullable | UNIQUE `storage_key`; CHECK size_bytes >= 0; CHECK visibility dan scan_status allowlist; CHECK size_bytes >= 0; CHECK visibility IN ('PUBLIC','PRIVATE','RESTRICTED'); CHECK scan_status IN ('PENDING_SCAN','CLEAN','REJECTED','QUARANTINED') |
| `gallery_albums` | — | UNIQUE index `lower(slug)`; CHECK status; draft source only; CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); draft source only |
| `gallery_items` | `album_id → gallery_albums`, `media_asset_id → media_assets` | CHECK sort_order >= 0; index album/order; draft source only |
| `slug_redirects` | — | UNIQUE (`entity_type`, lower(`old_slug`)); target_path adalah nilai navigasi, bukan FK |

### 4.3 Destination catalog

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `destinations` | — | UNIQUE index `lower(slug)`; CHECK status; CHECK status IN ('ACTIVE','INACTIVE','ARCHIVED') |
| `experience_categories` | — | UNIQUE index `lower(slug)`; CHECK status; CHECK status IN ('ACTIVE','INACTIVE','ARCHIVED') |
| `travel_products` | `current_draft_revision_id → travel_product_revisions`, `published_revision_id → travel_product_revisions` nullable | UNIQUE index `lower(slug)`; CHECK participation_type IN ('OPEN_TRIP','PRIVATE_TRIP'); CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); PUBLISHED/UNPUBLISHED require published_revision_id; DRAFT requires current_draft_revision_id; composite owner/revision FKs enforce same product; public API/Booking read published snapshot only |
| `travel_product_revisions` | `travel_product_id → travel_products`, `edited_by_user_id → users` nullable | UNIQUE (`travel_product_id`, `revision_number`), UNIQUE (`id`, `travel_product_id`); revision > 0; publication_state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; partial UNIQUE (`travel_product_id`) WHERE publication_state='DRAFT'; immutable content snapshot; publish applies structured relations atomically |
| `product_destinations` | `travel_product_id → travel_products`, `destination_id → destinations` | PK (`travel_product_id`, `destination_id`) |
| `product_experiences` | `travel_product_id → travel_products`, `experience_category_id → experience_categories` | PK (`travel_product_id`, `experience_category_id`) |
| `product_media` | `travel_product_id → travel_products`, `media_asset_id → media_assets` | UNIQUE (`travel_product_id`, `media_asset_id`); partial UNIQUE (`travel_product_id`) WHERE usage_role='COVER'; CHECK role COVER/GALLERY and sort_order >= 0; index (`travel_product_id`, `usage_role`, `sort_order`); draft editing source only; published media comes from TravelProductRevisionMedia |
| `itinerary_variants` | `travel_product_id → travel_products`; FK komposit (`price_package_id`, `travel_product_id`) → `price_packages(id, travel_product_id)` | UNIQUE (`id`, `travel_product_id`, `price_package_id`); duration_days > 0; reusable across Departure/Meeting Point options |
| `itinerary_days` | `itinerary_variant_id → itinerary_variants` | UNIQUE (`itinerary_variant_id`, `day_number`); day_number > 0 |
| `itinerary_items` | `itinerary_day_id → itinerary_days` | CHECK sort_order >= 0; index (`itinerary_day_id`, `sort_order`) |
| `product_facilities` | `travel_product_id → travel_products` | CHECK boolean NOT NULL |
| `product_requirements` | `travel_product_id → travel_products` | CHECK boolean NOT NULL |
| `product_safety_notices` | `travel_product_id → travel_products` | CHECK severity allowlist; CHECK severity IN ('INFO','CAUTION','WARNING','CRITICAL') |

### 4.4 Pricing dan scheduling

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `price_packages` | `travel_product_id → travel_products` | UNIQUE (`travel_product_id`,`code`), UNIQUE (`id`,`travel_product_id`), UNIQUE (`id`,`currency`), UNIQUE (`id`,`travel_product_id`,`currency`); CHECK code IN ('A','B','C'); CHECK min_participants > 0; max >= min bila ada; base_amount >= 0; valid_until > valid_from bila keduanya terisi |
| `package_inclusions` | `price_package_id → price_packages` | CHECK sort_order >= 0; index (`price_package_id`, `is_active`, `sort_order`); content copied into Booking snapshot |
| `meeting_points` | — | UNIQUE `code`; latitude/longitude nullable as a pair; range checks; map_url/instructions optional |
| `package_meeting_point_prices` | `price_package_id → price_packages`, `meeting_point_id → meeting_points`; composite FK (`price_package_id`, `currency`) → `price_packages(id, currency)` | UNIQUE (`price_package_id`, `meeting_point_id`); row wajib sebagai eligibility paket+Meeting Point; amount nullable dan bila terisi merupakan harga penuh override; NULL memakai base_amount; currency enforced by FK |
| `add_ons` | — | UNIQUE `code`; base_amount >= 0; tidak menyimpan stock, asset_unit, rental_period, handover, atau return |
| `product_add_ons` | `travel_product_id → travel_products`, `add_on_id → add_ons` | UNIQUE (`travel_product_id`, `add_on_id`); min_quantity >= 0; max >= min bila ada; override >= 0 bila terisi |
| `departures` | UNIQUE `departure_reference`; `travel_product_id → travel_products`; FK komposit package/product | UNIQUE (`id`, `travel_product_id`), UNIQUE (`id`, `travel_product_id`, `price_package_id`); ends_at > starts_at; booking_opens_at < booking_closes_at; booking_closes_at <= starts_at; kapasitas >= 0; allocated <= total; capacity_unit allowlist; CHECK status IN ('DRAFT','PUBLISHED','CANCELLED','ABORTED','COMPLETED'); capacity_unit IN ('PARTICIPANT','GROUP') |
| `departure_meeting_points` | `departure_id → departures`, `meeting_point_id → meeting_points`, composite FK (`departure_id`, `travel_product_id`) → `departures`; composite FK (`price_package_id`, `travel_product_id`) → `price_packages`; composite FK (`price_package_id`, `meeting_point_id`) → `package_meeting_point_prices`; composite FK (`price_package_id`, `currency`) → `price_packages(id, currency)`; composite FK (`itinerary_variant_id`, `travel_product_id`, `price_package_id`) → `itinerary_variants` | UNIQUE (`departure_id`, `meeting_point_id`); package-backed Open Trip mapping only; price_package_id NOT NULL; variant nullable during configuration, required before booking; Private Trip special Departure does not create this mapping; adjustment applied once |
| `departure_cancellation_events` | `departure_id → departures`, `cancelled_by_user_id → users` nullable | UNIQUE event_reference; UNIQUE departure_id; reason/status allowlist; actor/time konsisten dengan keputusan; CHECK status IN ('OPEN','RESOLVED','CLOSED'); reason category allowlist; actor/time consistent with decision |
| `departure_cancellation_resolutions` | `departure_cancellation_event_id → departure_cancellation_events`, `booking_id → bookings`, `target_departure_id → departures` nullable, `resolved_by_user_id → users` nullable | UNIQUE (departure_cancellation_event_id, booking_id), UNIQUE (id, booking_id); customer_choice FULL_REFUND/RESCHEDULE; FULL_REFUND has no target/schedule snapshot; RESCHEDULE requires target and target_schedule_snapshot; no_additional_charge=true; Booking grand_total/payment obligation remain unchanged; CHECK status IN ('PENDING','PROCESSING','COMPLETED','CANCELLED'); customer_choice FULL_REFUND/RESCHEDULE; FULL_REFUND has no target/schedule snapshot; RESCHEDULE requires target and target_schedule_snapshot; no_additional_charge=true; Booking grand_total/payment obligation remain unchanged |
| `capacity_allocations` | FK komposit (`booking_id, departure_id`) → `bookings(id, departure_id)` | UNIQUE (`booking_id`, `allocation_sequence`); partial UNIQUE `booking_id WHERE status='ACTIVE'`; capacity_units/participant_count > 0; status/released_at konsisten; index (`departure_id`, `status`) |

### 4.5 Booking dan Private Trip

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `bookers` | — | CHECK setidaknya salah satu dari email/phone tidak NULL dan tidak kosong; verifikasi kanal tetap divalidasi aplikasi karena bergantung pada proses verifikasi, bukan CHECK lokal |
| `private_trip_requests` | `booker_id → bookers`, `travel_product_id → travel_products`, `reviewed_by_user_id → users` nullable | UNIQUE (`id`, `travel_product_id`); status allowlist SUBMITTED/UNDER_REVIEW/OFFERED/CONVERTED/CANCELLED/CLOSED; participant_count > 0; end_date >= start_date bila end_date ada; requirements default '{}'::jsonb; Request tidak mengalokasikan kapasitas |
| `private_trip_offers` | composite FK (`private_trip_request_id`, `travel_product_id`) → `private_trip_requests(id, travel_product_id)`, `meeting_point_id → meeting_points` nullable, `created_by_user_id → users` nullable | UNIQUE offer_code; UNIQUE (`private_trip_request_id`, `revision_number`); UNIQUE (`id`, `travel_product_id`, `currency`); UNIQUE (`id`, `meeting_point_id`); UNIQUE (`id`, `participant_count`); UNIQUE (`id`, `travel_product_id`, `currency`, `grand_total`); partial UNIQUE private_trip_request_id WHERE status='ACCEPTED'; status allowlist DRAFT/SENT/ACCEPTED/DECLINED/EXPIRED/SUPERSEDED/WITHDRAWN; participant_count > 0; revision > 0; valid_until > created_at; proposed_end_at > proposed_start_at bila keduanya terisi; Meeting Point reference+snapshot harus sama-sama NULL/terisi pada draft; SENT/ACCEPTED wajib punya schedule, Meeting Point, dan itinerary; accepted_at terisi iff ACCEPTED; snapshot immutable setelah SENT; subtotal = SUM(lines) di transaksi; money >= 0; discount_total <= subtotal; grand_total = subtotal - discount_total |
| `private_trip_offer_lines` | `private_trip_offer_id → private_trip_offers` | CHECK `line_category IN ('TRIP_SERVICE','TRANSPORT','LODGING')`; quantity > 0; unit_amount/line_total >= 0; CHECK `line_total = ROUND(quantity * unit_amount, 2)`; sort_order >= 0; subtotal SUM(lines) reconciled in transaction; validasi use case memastikan TRANSPORT hanya komponen quotation Private Trip (bukan rental mandiri), sedangkan LODGING hanya untuk quotation Private Trip Camping |
| `bookings` | `booker_id → bookers`; FK komposit departure/product; composite FK (`price_package_id`,`travel_product_id`,`currency`) → `price_packages`; composite FK (`private_trip_offer_id`,`travel_product_id`,`currency`,`grand_total`) → `private_trip_offers(id,travel_product_id,currency,grand_total)`; composite FK (`private_trip_offer_id`,`participant_count`) → `private_trip_offers(id,participant_count)`; composite FK (`private_trip_offer_id`,`meeting_point_id`) → `private_trip_offers(id, meeting_point_id)`; `meeting_point_id → meeting_points` | UNIQUE booking_reference; UNIQUE (`id`,`departure_id`); UNIQUE target (`id`,`travel_product_id`,`currency`,`grand_total`); partial UNIQUE offer id IS NOT NULL; CHECK OPEN_TRIP requires package/no offer and PRIVATE_TRIP requires offer/no package; Open Trip Meeting Point membership validated in booking transaction; Private Trip participant_count, grand_total, product, currency, and Meeting Point must exactly match accepted Offer; participant_count > 0; grand_total >= 0; CHECK status IN ('PENDING_PAYMENT','CONFIRMED','CANCELLED','EXPIRED','COMPLETED'); UNIQUE booking_reference |
| `booking_participants` | `booking_id → bookings` | UNIQUE `participant_reference`; UUID internal + reference stabil; identity_reference_ciphertext dienkripsi dengan key terkelola; status allowlist; index (`booking_id`, `status`); PII minimal; CHECK status = 'ACTIVE'; UNIQUE participant_reference |
| `booking_add_ons` | `booking_id → bookings`, `add_on_id → add_ons` | quantity > 0; amount/line_total >= 0; currency konsisten dengan snapshot melalui transaksi |
| `booking_price_snapshots` | composite FK (`booking_id`,`currency`,`grand_total`) → `bookings(id,currency,grand_total)` | UNIQUE booking_id; totals >= 0; snapshot_data NOT NULL JSONB; immutable setelah Booking resmi dibuat |
| `booking_price_snapshot_lines` | `price_snapshot_id → booking_price_snapshots` | quantity > 0; amount/line_total >= 0; source_reference_id nullable untuk custom line |
| `booking_refund_policy_snapshots` | `booking_id → bookings`, `refund_policy_id → refund_policies` nullable | UNIQUE booking_id; rules_snapshot wajib merepresentasikan policy yang disetujui atau eksplisit NONE |
| `booking_status_history` | `booking_id → bookings`, `changed_by_user_id → users` nullable | append-only; index (`booking_id`, `created_at`) |
| `booking_cancellation_requests` | `booking_id → bookings`, requester/reviewer → users nullable | UNIQUE (`id`, `booking_id`); partial UNIQUE (`booking_id`) untuk status SUBMITTED/UNDER_REVIEW; CHECK requester type; reviewer/time/reason konsisten dengan keputusan; snapshot evaluasi kebijakan immutable setelah diputuskan; CHECK status IN ('SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','WITHDRAWN'); partial UNIQUE (booking_id) for SUBMITTED/UNDER_REVIEW; reviewer/time/reason consistent with decision |
| `idempotency_records` | — | UNIQUE (`scope`, `idempotency_key`); scope/key/hash nonempty; index expires_at bila retention memiliki expiry |

### 4.6 Payment, refund, dan finance

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `payment_obligations` | `booking_id → bookings` | UNIQUE (`booking_id`), UNIQUE (`obligation_code`), UNIQUE (`id`, `booking_id`, `currency`); amount_due > 0; FULL = 100% amount_due; DEPOSIT_AND_BALANCE deposit_amount = ROUND(amount_due * 0.50, 2); balance is remainder untuk plan DP; CHECK status IN ('UNPAID','PARTIALLY_PAID','PAID'); OVERDUE is derived, not stored |
| `payment_instructions` | `payment_obligation_id → payment_obligations` | amount_expected > 0; payment_stage allowlist; index obligation/status; CHECK status IN ('ACTIVE','SUPERSEDED','REVOKED'); amount_expected > 0; payment_stage allowlist |
| `payment_submissions` | `payment_obligation_id → payment_obligations`, `proof_media_asset_id → media_assets` nullable | submitted_amount > 0; stage allowlist; CHECK status IN ('PENDING_VERIFICATION','ACCEPTED','REJECTED','WITHDRAWN'); submitted_amount > 0; stage allowlist; ACCEPTED must be atomic with verification and PaymentTransaction; ACCEPTED harus atomik dengan verifikasi dan PaymentTransaction; index status/submitted_at |
| `payment_verifications` | `payment_submission_id → payment_submissions`, `verified_by_user_id → users` | UNIQUE payment_submission_id; decision allowlist; verified_amount nullable hanya untuk REJECTED; UNIQUE payment_submission_id; decision IN ('ACCEPTED','REJECTED'); verified_amount nullable only for REJECTED |
| `payment_transactions` | UNIQUE `transaction_reference`; `payment_obligation_id → payment_obligations`, `payment_submission_id → payment_submissions` nullable sesuai kanal; `recorded_by_user_id → users` nullable | UNIQUE payment_submission_id; UNIQUE partial provider_reference IS NOT NULL; UNIQUE (payment_obligation_id, payment_stage) karena V1 satu FULL atau satu DEPOSIT + satu BALANCE; UNIQUE (`id`, `payment_obligation_id`, `currency`); composite FK (payment_obligation_id,currency) → payment_obligations; amount > 0; composite FK submission/obligation/stage; nominal mismatch masuk exception/review, tidak otomatis diakui |
| `refunds` | composite FK (`payment_obligation_id`, `booking_id`, `currency`) → `payment_obligations`; composite FK (`payment_transaction_id`, `payment_obligation_id`, `currency`) → `payment_transactions`; composite FK (`booking_cancellation_request_id`, `booking_id`) → `booking_cancellation_requests` nullable; composite FK (`departure_cancellation_resolution_id`, `booking_id`) → `departure_cancellation_resolutions` nullable; actors → users | UNIQUE (`id`, `currency`); requested > 0; approved NULL atau 0..requested; decision fields konsisten; CHECK status IN ('REQUESTED','APPROVED','REJECTED','PROCESSING','PAID','CANCELLED'); PARTIALLY_PAID disabled in V1; PAID derived from successful payout aggregate; PAID ditentukan oleh agregat payout sukses, bukan keputusan approval; booking_cancellation_request_id dan departure_cancellation_resolution_id mutually exclusive; refund tidak menyimpan payout reference/completed_at |
| `refund_payouts` | `refund_id → refunds`, `proof_media_asset_id → media_assets`, `recorded_by_user_id → users` nullable | UNIQUE (`refund_id`, `payout_sequence`), UNIQUE (`id`, `refund_id`, `currency`), UNIQUE (`payout_reference`); composite FK (`refund_id`, `currency`) → refunds; amount > 0; payout_reference dan proof_media_asset_id NOT NULL; hanya payout sukses/uang keluar; immutable |
| `refund_payout_attempts` | `refund_id → refunds`, `initiated_by_user_id → users` nullable, `payout_id → refund_payouts` nullable | UNIQUE (`refund_id`, `attempt_number`), UNIQUE (`payout_id`); composite FK (`refund_id`, `currency`) → refunds; composite FK (`payout_id`, `refund_id`, `currency`) → refund_payouts; status allowlist; SUCCEEDED wajib payout_id; FAILED wajib failure detail; CHECK status IN ('PENDING','SUCCEEDED','FAILED'); SUCCEEDED requires payout_id; FAILED requires failure detail |
| `refund_policies` | — | UNIQUE (code, version); version > 0; valid period; CHECK status IN ('DRAFT','ACTIVE','RETIRED'); UNIQUE (code, version); version > 0; valid period |
| `refund_policy_rules` | `refund_policy_id → refund_policies` | days valid; percentage 0..100; deduction >= 0; rentang overlap divalidasi saat aktivasi policy dalam transaksi |
| `expense_categories` | — | UNIQUE code |
| `expenses` | `expense_category_id → expense_categories`, `attachment_media_asset_id → media_assets` nullable, `created_by_user_id → users` nullable | amount > 0; index (status, occurred_at); CHECK status IN ('RECORDED','VOIDED'); amount > 0; voiding audited |
| `finance_adjustments` | `created_by_user_id → users` nullable sesuai aksi sistem | append-only; reference_type/reference_id pointer audit non-FK yang eksplisit |
| `reconciliation_records` | `payment_transaction_id → payment_transactions`, `reconciled_by_user_id → users` nullable | reconciled_amount > 0; agregat tidak melebihi transaksi sumber, dijaga transaksi dengan lock |

### 4.7 Operations, notifications, audit

| `departure_history_records` | `departure_id → departures`, `trip_execution_id → trip_executions` nullable, `captured_by_user_id → users` nullable | UNIQUE (departure_id, revision_number); snapshot immutable; koreksi sebagai revisi append-only |
| `departure_history_participants` | `departure_history_record_id → departure_history_records`, `participant_id → booking_participants` nullable ON DELETE SET NULL | UNIQUE (departure_history_record_id, participant_reference_snapshot); was_present dan actually_departed nullable sampai finalisasi; tanpa nama/NIK/dokumen identitas |
| `data_retention_policies` | `approved_by_user_id → users` nullable | UNIQUE (data_category, policy_version), partial UNIQUE (data_category) WHERE status='ACTIVE'; retention_days >= 0 bila terisi; status IN ('DRAFT','ACTIVE','RETIRED'); retention_action IN ('DELETE','ANONYMIZE','ARCHIVE'); ACTIVE wajib punya duration dan approver; no automated deletion before activation |
| `restricted_evidence_records` | `participant_id → booking_participants` nullable, `booking_id → bookings` nullable, `retention_policy_id → data_retention_policies` nullable, `created_by_user_id → users` nullable | encrypted private object storage; FK peserta/Booking ON DELETE RESTRICT sampai evidence dihapus/anonymized secara sah; retention_basis terdokumentasi; akses dicatat audit |
| `legal_hold_cases` | `opened_by_user_id → users`, `closed_by_user_id → users` nullable | UNIQUE case_reference; status allowlist; reason/authority dicatat; CHECK status IN ('OPEN','CLOSED'); UNIQUE case_reference; reason/authority recorded |
| `legal_hold_subjects` | `legal_hold_case_id → legal_hold_cases` | UNIQUE (case_id, subject_type, subject_id); subject pointer divalidasi service |

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `trip_executions` | `departure_id → departures` | UNIQUE departure_id; started_at NOT NULL; status begins IN_PROGRESS and ends COMPLETED/ABORTED; completed_at >= started_at; created only when Departure actually starts; cancelled-before-start Departure has no TripExecution; operational record, not final archive; CHECK status IN ('IN_PROGRESS','COMPLETED','ABORTED'); UNIQUE departure_id; started_at NOT NULL; completed_at >= started_at |
| `operational_checklists` | — | CHECK scope allowlist; CHECK scope IN ('PRE_TRIP','ON_TRIP','POST_TRIP') |
| `checklist_items` | `operational_checklist_id → operational_checklists` | sort_order >= 0; index (checklist_id, sort_order) |
| `checklist_records` | `trip_execution_id → trip_executions`, `checklist_item_id → checklist_items`, `completed_by_user_id → users` nullable | UNIQUE (trip_execution_id, checklist_item_id); required checklist/template snapshots (name, scope, item label, sort order, required flag) preserve history if templates change; CHECK status IN ('PENDING','COMPLETED','SKIPPED'); SKIPPED requires notes; UNIQUE (trip_execution_id, checklist_item_id) |
| `crew_profiles` | — | bukan akun login; akses phone_private dibatasi; CHECK status IN ('ACTIVE','INACTIVE','ARCHIVED'); not a login account |
| `crew_assignments` | `trip_execution_id → trip_executions`, `crew_profile_id → crew_profiles` | index execution; UNIQUE assignment sesuai aturan role final, jangan dipaksakan sebelum diputuskan |
| `operational_notes` | `trip_execution_id → trip_executions`, `created_by_user_id → users` nullable | index (execution_id, created_at); akses terbatas |
| `outbox_messages` | — | UNIQUE deduplication_key; event_version > 0; attempt_count >= 0; status allowlist; partial worker index untuk status siap + available_at; lease_owner/lease_until hadir bersama; immutable event payload; row inserted in same transaction as source mutation; UNIQUE deduplication_key; event_version > 0; attempt_count >= 0; CHECK status IN ('PENDING','PROCESSING','RETRY_WAIT','PROCESSED','DEAD_LETTER'); partial worker index for ready states + available_at; lease_owner/lease_until present together; immutable event payload; row inserted in same transaction as source mutation |
| `notification_templates` | — | UNIQUE (code, channel); UNIQUE (code, channel); channel IN ('EMAIL','WHATSAPP','SMS','IN_APP') |
| `notification_deliveries` | `outbox_message_id → outbox_messages` | `recipient_normalized varchar(320) NOT NULL` adalah kolom eksplisit di data dictionary; nilainya kanonis sesuai channel; UNIQUE (outbox_message_id, recipient_normalized, channel); CHECK status IN ('PENDING','PROCESSING','RETRY_WAIT','DELIVERED','FAILED','CANCELLED'); recipient_normalized NOT NULL canonical by channel; UNIQUE (outbox_message_id, recipient_normalized, channel) |
| `notification_delivery_attempts` | `notification_delivery_id → notification_deliveries` | UNIQUE (notification_delivery_id, attempt_number); attempt_number > 0; CHECK status IN ('STARTED','SUCCEEDED','FAILED'); UNIQUE (notification_delivery_id, attempt_number); attempt_number > 0; append-only |
| `audit_events` | `actor_user_id → users` nullable | append-only; CHECK outcome IN ('SUCCESS','DENIED','FAILED'); CHECK subject_type/subject_id hadir bersama; index (entity_type, entity_id, created_at DESC), (subject_type, subject_id, created_at DESC), (actor_user_id, created_at DESC), request_id; no UPDATE/DELETE for runtime role; CHECK outcome IN ('SUCCESS','DENIED','FAILED'); subject_type/subject_id present together; append-only; target/subject/actor/request indexes; runtime role cannot UPDATE/DELETE |
| `app_settings` | `updated_by_user_id → users` nullable | UNIQUE setting_key; setting_value non-secret JSONB |

## 5. Indeks yang wajib dibuat

- UNIQUE `departure_cancellation_events(departure_id)` dan `departure_cancellation_events(event_reference)`.
- UNIQUE (`departure_cancellation_event_id`, `booking_id`) dan UNIQUE (`id`, `booking_id`) pada `departure_cancellation_resolutions`; indeks `target_departure_id` bila non-null.

### 5.1 Indeks unik

- Semua PK dan UNIQUE yang tercantum pada tabel domain.
- Unique expression index `lower(slug)` untuk pages, articles, article_categories, gallery_albums, destinations, experience_categories, travel_products.
- Unique expression index `(entity_type, lower(old_slug))` untuk slug_redirects.
- Partial unique index:
  - `page_revisions(page_id) WHERE publication_state = 'DRAFT'`
  - `travel_product_revisions(travel_product_id) WHERE publication_state = 'DRAFT'`
  - `site_configuration_revisions(site_configuration_id) WHERE publication_state = 'DRAFT'`
  - `capacity_allocations(booking_id) WHERE status = 'ACTIVE'
  - `private_trip_offers(private_trip_request_id) WHERE status = 'ACCEPTED'`
  - `bookings(private_trip_offer_id) WHERE private_trip_offer_id IS NOT NULL`
  - `payment_transactions(provider_reference) WHERE provider_reference IS NOT NULL`
- UNIQUE `payment_verifications(payment_submission_id)`, `payment_transactions(payment_submission_id)`, `booking_price_snapshots(booking_id)`, `booking_refund_policy_snapshots(booking_id)`, `payment_obligations(booking_id)`, dan partial UNIQUE satu cancellation request aktif per Booking.

### 5.2 Indeks akses operasional

| Tabel | Indeks |
|---|---|
| `sessions` | (`user_id, expires_at`), (`expires_at`) untuk cleanup |
| `recovery_codes` | (`user_id`, `used_at`) |
| `navigation_items` | (`menu_id, parent_id, sort_order`) |
| `page_revisions` | (`page_id, revision_number DESC`) |
| `travel_product_revisions` | (`travel_product_id, revision_number DESC`) |
| `site_configuration_revisions` | (`site_configuration_id, revision_number DESC`) |
| `page_revision_media` | (`page_revision_id, sort_order`) |
| `travel_product_revision_media` | (`travel_product_revision_id, sort_order`) |
| `site_configuration_revision_media` | (`site_configuration_revision_id, sort_order`) |
| `media_assets` | (`scan_status, visibility`) |
| `gallery_items` | (`album_id, sort_order`) |
| `itinerary_items` | (`itinerary_day_id, sort_order`) |
| `departures` | (`travel_product_id, starts_at, status`), (`status, booking_closes_at`) |
| `capacity_allocations` | (`departure_id, status`) |
| `bookings` | (`booker_id, created_at DESC`), (`departure_id, status`), (`status, created_at DESC`) |
| `booking_participants` | (`booking_id, status`) |
| `payment_obligations` | (`status, balance_due_at`) |
| `payment_submissions` | (`status, submitted_at`) |
| `payment_transactions` | (`payment_obligation_id, received_at`) |
| `refunds` | (`status, requested_at`) |
| `booking_cancellation_requests` | (`booking_id, requested_at DESC`), partial index status menunggu review |
| `refund_payouts` | (`refund_id, paid_at`) |
| `refund_payout_attempts` | (`refund_id, attempted_at DESC`), partial index attempt gagal yang perlu retry |
| `outbox_messages` | partial index untuk status siap + available_at; index lease_until untuk reclaim |
| `notification_delivery_attempts` | (`notification_delivery_id, attempt_number DESC`) |
| `audit_events` | (`entity_type, entity_id, created_at DESC`), (`subject_type, subject_id, created_at DESC`), (`actor_user_id, created_at DESC`), (`request_id`) |
| `expenses` | (`status, occurred_at`) |
| `reconciliation_records` | (`payment_transaction_id, reconciled_at`) |

Jangan menambahkan index pada setiap FK secara otomatis. Buat index untuk FK yang dipakai join/list/delete-protection/query; PostgreSQL tidak otomatis membuat index di sisi referencing. Jalankan EXPLAIN (ANALYZE, BUFFERS) terhadap query representatif sebelum menambah index lanjutan.

## 6. Aturan CHECK dan batas database vs aplikasi

### 6.1 CHECK lokal yang wajib

- Seluruh status/kategori/unit/jenis memakai allowlist yang sesuai state machine.
- Semua `sort_order >= 0`; nomor revisi/hari/attempt > 0.
- Semua kuantitas dan nominal mengikuti batas data dictionary.
- Rentang waktu: `ends_at > starts_at`; `booking_opens_at < booking_closes_at`; `booking_closes_at <= starts_at`; valid_until > valid_from bila keduanya ada.
- Kapasitas: total/allocated >= 0 dan allocated <= total.
- Offer/snapshot total aritmetis valid sesuai model; gunakan CHECK untuk rumus dalam satu row saja.
- Booking: tepat satu sumber harga, participant_count > 0, grand_total >= 0.
- Payment: FULL = 100% amount_due; DEPOSIT_AND_BALANCE deposit_amount = ROUND(amount_due * 0.50, 2) dan balance = 50% sisanya.
- Refund: requested_amount > 0; approved_amount NULL atau 0..requested_amount; status PAID hanya jika agregat payout sukses sama dengan approved_amount (validasi lintas baris dengan lock, bukan CHECK lokal).
- Outbox: event_version > 0; attempt_count >= 0; deduplication_key UNIQUE; lease_owner dan lease_until harus hadir bersama atau sama-sama NULL; event payload immutable.
- Pages, TravelProducts, SiteConfiguration: status DRAFT/PUBLISHED/UNPUBLISHED; PUBLISHED/UNPUBLISHED require published_revision_id. Revisions: DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; one active DRAFT per owner.
- Media: size_bytes >= 0; visibility PUBLIC/PRIVATE/RESTRICTED; scan_status PENDING_SCAN/CLEAN/REJECTED/QUARANTINED. Public revision media requires CLEAN + PUBLIC.

### 6.2 Invariant lintas baris yang bukan CHECK biasa

Wajib ditegakkan lewat transaksi yang mengunci aggregate root, unique index, dan reconciliation:
- jumlah peserta ACTIVE = Booking.participant_count;
- Departure.capacity_allocated = SUM(capacity_units) allocation ACTIVE;
- total snapshot/offer lines = header total;
- payment stages FULL eksklusif dari DEPOSIT/BALANCE;
- total pembayaran yang diakui tidak melampaui kewajiban;
- total reconciliation tidak melebihi PaymentTransaction sumber;
- deduplication_key mencegah event Outbox yang sama dibuat dua kali; consumer idempotency menangani delivery at-least-once;
- akumulasi refund approved/processing/completed tidak melampaui pembayaran bersih dan setiap transaksi sumber;
- jumlah reconciliation tidak melampaui payment transaction;
- refund policy rules tidak tumpang tindih pada policy yang diaktifkan;
- add-on dipilih hanya jika tersedia untuk travel product terkait;
- tipe produk, departure capacity unit, paket, offer, dan Booking saling konsisten;
- public CMS API reads only owner.published_revision_id while status=PUBLISHED; Admin preview reads current_draft_revision_id only; Booking pricing resolves the published TravelProduct snapshot, never mutable draft tables.

Jangan menggunakan CHECK yang memanggil query ke tabel lain; PostgreSQL tidak menjamin integritas lintas baris dengan pola tersebut.

## 7. Strategi immutable dan audit

- Published Page/TravelProduct/SiteConfiguration revisions and their revision-media associations are immutable; a content edit creates a new DRAFT revision.
- Snapshot harga/kebijakan refund, departure history, audit, payment transaction, verification decision, notification attempt, finance adjustment, dan legal hold history bersifat append-only/immutable setelah insert.
- Untuk memperkuat immutable, gunakan role database runtime tanpa hak UPDATE/DELETE pada tabel append-only dan/atau trigger penolak mutasi. Pilih satu mekanisme standar saat desain privilege selesai.
- Koreksi transaksi dilakukan dengan adjustment/reversal baru, bukan mengubah fakta historis.
- Audit payload harus disanitasi: jangan simpan password hash, token, MFA secret, recovery code, bukti pembayaran, NIK penuh, atau PII peserta berlebihan. Catat actor/action/entity/time/private_trip_request_id dan reason/legal basis untuk akses/disclosure sensitif.
- `finance_adjustments.reference_type/reference_id` dan `audit_events.entity_type/entity_id` adalah pointer audit non-FK yang dinyatakan secara eksplisit, bukan relasi yang dijamin database.
- `idempotency_records.response_reference` juga pointer non-FK agar dapat dipakai lintas use case; hasil harus diotorisasi ulang saat replay.

## 8. Urutan pembuatan tabel

Urutan berikut adalah urutan topologis baseline agar seluruh FK tersedia saat dibuat. FK komposit/siklik ditambahkan setelah tabel terkait ada, melalui ALTER TABLE terpisah dalam migration yang sama.

1. **Identity:** users, roles, permissions.
2. **CMS root:** pages, articles, article_categories, faq_items, navigation_menus, media_assets, gallery_albums, slug_redirects.
3. **Catalog root:** destinations, experience_categories, travel_products, meeting_points, add_ons, operational_checklists, crew_profiles, expense_categories, refund_policies.
4. **Identity children:** user_roles, role_permissions, sessions, mfa_credentials, recovery_codes.
5. **CMS children:** page_revisions, article_category_assignments, navigation_items, gallery_items.
6. **Catalog children:** travel_product_revisions, product_destinations, product_experiences, product_media, itinerary_variants, itinerary_days, product_facilities, product_requirements, product_safety_notices, price_packages, package_inclusions, product_add_ons, refund_policy_rules, checklist_items.
7. **Scheduling:** departures, departure_cancellation_events, package_meeting_point_prices, departure_meeting_points, trip_executions.
8. **Private Trip roots:** bookers, private_trip_requests, private_trip_offers, private_trip_offer_lines.
9. **Booking root:** bookings setelah PrivateTripOffer tersedia.
10. **Booking children:** booking_participants, booking_add_ons, booking_price_snapshots, booking_refund_policy_snapshots, booking_status_history, booking_cancellation_requests, capacity_allocations, idempotency_records, departure_cancellation_resolutions.
11. **Payment:** payment_obligations, payment_instructions, payment_submissions, payment_verifications, payment_transactions, refunds, refund_payouts, refund_payout_attempts.
12. **Finance:** expenses, finance_adjustments, reconciliation_records.
13. **Operations children:** checklist_records, crew_assignments, operational_notes.
14. **Messaging/audit:** outbox_messages, notification_templates, notification_deliveries, notification_delivery_attempts, audit_events, app_settings.
15. **Retention/history/evidence:** data_retention_policies, departure_history_records, departure_history_participants, restricted_evidence_records, legal_hold_cases, legal_hold_subjects.

`travel_products.published_revision_id` FK ditambahkan setelah `travel_product_revisions` tersedia. `refunds.departure_cancellation_resolution_id` memakai composite FK ke `departure_cancellation_resolutions(id, booking_id)`; resolution dibuat pada langkah Booking children sebelum Refund. History participant dibuat setelah BookingParticipant dan DepartureHistoryRecord tersedia.
Tidak ada siklus FK Booking–PrivateTripOffer pada model saat ini karena Offer tidak menyimpan booking_id. Buat Offer sebelum Booking dan deklarasikan FK langsung.

## 9. Ketidaksesuaian yang harus diselesaikan sebelum migration

1. **FK Booking ke Offer:** `bookings.private_trip_offer_id` mengarah ke `private_trip_offers`. Tidak ada siklus FK karena Offer tidak menyimpan booking_id; Offer dibuat lebih dahulu, Booking dibuat saat acceptance.
2. **Konsistensi penawaran dan jadwal:** `private_trip_offers` menyimpan `proposed_start_at`, `proposed_end_at`, Meeting Point reference/snapshot, dan itinerary snapshot. `departure_id` sengaja tidak disimpan pada Offer; Departure dibuat/ditetapkan saat acceptance dalam transaksi konversi.
3. **Booking source FK:** Offer menyimpan `travel_product_id` dan composite FK memastikan product sama dengan Request. Booking memakai composite FK untuk memastikan Offer/package, product, dan currency cocok.
4. **Capacity allocation:** FK komposit ke `bookings(id, departure_id)` membutuhkan UNIQUE komposit tersebut; sudah diwajibkan pada bagian 3.
5. **Konsistensi pembayaran/refund:** PaymentTransaction harus cocok dengan PaymentSubmission, PaymentObligation, payment_stage, dan currency. Refund harus cocok dengan Booking, PaymentObligation, PaymentTransaction, optional CancellationRequest, dan currency melalui composite FK.
6. **Notification recipient uniqueness:** `recipient_normalized varchar(320) NOT NULL` sudah menjadi kolom eksplisit pada logical schema dan data dictionary; normalisasi harus mempertimbangkan channel (email lowercase/trim; nomor telepon format kanonis).
7. **Refund payout evidence:** setiap `refund_payouts` adalah fakta uang yang berhasil dikirim dan wajib memiliki payout_reference serta proof_media_asset_id. Refund tidak boleh dianggap selesai hanya dari status approval; agregat payout sukses harus memenuhi approved_amount.
8. **Payment transactions:** gunakan UNIQUE biasa pada (payment_obligation_id, payment_stage), karena payment_transactions hanya menyimpan fakta uang yang diakui dan tidak memiliki status voided/ignored.
9. **Reconciliation:** satu payment transaction dapat memiliki beberapa pencatatan; ceiling agregat perlu lock transaksi sumber dan aturan apakah catatan koreksi diperbolehkan.
10. **Departure Private Trip:** satu Departure dapat dipakai satu atau beberapa Booking GROUP sesuai capacity_total; tidak ada UNIQUE departure per Booking. Setiap Booking tetap memiliki satu alokasi aktif.
11. **Check-in/out and participant PII:** status peserta, field wajib, dan retensi belum final. Jangan menambahkan data sensitif atau constraint wajib yang belum dikonfirmasi.
12. **Default UUID:** baseline PostgreSQL 18 mendukung strategi UUID yang dipilih; `gen_random_uuid()` dipakai tanpa extension tambahan.
13. **Status allowlist:** gunakan [katalog status dan lifecycle](./status-lifecycle-catalog.md); setiap state yang belum disetujui harus ditutup sebelum CHECK final. Jangan membuat state baru untuk mengisi kekosongan.

## 10. Kriteria review rancangan fisik

- [ ] Semua tabel dan kolom cocok dengan data dictionary V1.
- [ ] Booking/Participant/Payment Transaction/Departure Reference terpisah dan unik.
- [ ] Departure history menyimpan roster dan attendance aktual immutable.
- [ ] Restricted evidence punya retention basis; Legal Hold subject-scoped dan auditable.
- [ ] Seluruh FK memiliki target, nullability, dan ON DELETE/UPDATE eksplisit.
- [ ] Semua target FK komposit memiliki UNIQUE target yang sesuai.
- [ ] Semua unique expression/partial index memiliki predicate yang tepat.
- [ ] Semua CHECK hanya memvalidasi kolom pada row yang sama.
- [ ] Semua invariant lintas baris mempunyai transaksi dan reconciliation test.
- [ ] Tabel append-only memiliki strategi privilege/trigger yang diputuskan.
- [ ] Semua index memiliki query yang mendasari.
- [ ] Kebijakan bisnis yang belum final ditandai pending tanpa menghambat desain teknis.
- [x] FULL 100% dan DP 50% + balance 50% disepakati.
- [x] Operator cancellation: refund 100% atau reschedule tanpa biaya.
- [x] Baseline PostgreSQL 18.7 ditetapkan pada [keputusan teknologi](../architecture/technology-selection.md); image dan patch yang dipakai tetap harus diverifikasi pada CI/provider.
- [ ] Belum ada migration SQL dibuat sebelum review ini selesai.

## 11. Sumber desain

- [Audit CMS publication, versioning, dan media](./cms-publication-versioning-media-audit.md)
- [Audit identity, access control, dan audit trail](./identity-access-audit-trail-audit.md)
- [Audit Finance, Outbox, dan integritas lintas domain](./finance-outbox-cross-domain-integrity-audit.md)
- [Rancangan skema logis PostgreSQL](./postgresql-logical-schema.md)
- [Data dictionary PostgreSQL V1](./postgresql-data-dictionary.md)
- [Review integritas skema PostgreSQL](./schema-integrity-review.md)
- [Spesifikasi transaksi dan konsistensi](./transaction-specifications.md)
