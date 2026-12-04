# Data Dictionary PostgreSQL V1

> Status: spesifikasi tipe data dan nullability untuk review sebelum DDL. Dokumen ini melengkapi `postgresql-logical-schema.md`; belum menjadi migration SQL. Kolom yang belum memiliki keputusan bisnis final ditandai sebagai konfigurasi atau keputusan terbuka, bukan diberi nilai default bisnis secara spekulatif.

## 1. Konvensi umum

**Batas bisnis V1:** data dictionary ini tidak mendefinisikan tabel merchandise/stock, equipment rental, fleet/vehicle rental, atau transportasi mandiri. `add_ons` dan `product_add_ons` hanya untuk layanan pelengkap yang melekat pada produk perjalanan; tidak memiliki stok, identitas unit aset, periode sewa, serah-terima, atau pengembalian. Transportasi boleh dicatat sebagai fasilitas/komponen paket atau quotation untuk semua format perjalanan jika sesuai itinerary; penginapan boleh dicatat sebagai komponen quotation Private Trip Camping. Keduanya tidak membuka bisnis rental mandiri.

| Konsep | Tipe PostgreSQL | Aturan |
|---|---|---|
| Primary key internal | `uuid` | Dibuat aplikasi atau `gen_random_uuid()`; satu strategi dipilih konsisten |
| Foreign key | `uuid` | Tipe harus sama dengan PK yang dirujuk |
| Waktu absolut | `timestamptz` | Simpan UTC; API mengirim ISO-8601 offset-aware |
| Tanggal kalender bisnis | `date` | Untuk tanggal tanpa jam, misalnya requested departure date |
| Waktu lokal berulang | `time` | Hanya jika benar-benar jam lokal tanpa tanggal |
| Uang | `numeric(14,2)` | Tidak boleh float/double; selalu disertai `char(3)` currency |
| Persentase | `numeric(7,4)` | Rentang divalidasi sesuai konteks; jangan gunakan float |
| Kuantitas | `integer` | CHECK positif/nonnegatif sesuai konteks |
| Counter besar | `bigint` | Untuk ukuran byte atau penghitung berpotensi besar |
| Kode/slug | `varchar(n)` | Batas panjang eksplisit dan unique index sesuai normalisasi |
| Teks bebas | `text` | Validasi ukuran maksimum di aplikasi bila dibutuhkan |
| Status | `varchar(n)` | Panjang ditetapkan per kolom pada tabel; gunakan panjang eksplisit di data dictionary dan CHECK allowlist; jangan menganggap `varchar(32)` sebagai override |
| Metadata fleksibel | `jsonb` | Hanya metadata/snapshot; bukan pengganti relasi inti |
| Hash/hex digest | `varchar(128)` atau `bytea` | Pilih satu representasi dan konsisten |
| Boolean | `boolean` | NOT NULL jika tidak ada makna bisnis untuk unknown |

Kolom umum:
- Tabel master yang dapat dinonaktifkan: `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`, `status varchar(32) NOT NULL` atau `is_active boolean NOT NULL DEFAULT true`.
- Tabel append-only/transaksi: `created_at timestamptz NOT NULL DEFAULT now()`; perubahan dilakukan melalui record keputusan/riwayat baru bila diperlukan.
- Aktor staf: `*_by_user_id uuid NULL REFERENCES users(id) ON DELETE RESTRICT`; NULL diperbolehkan untuk proses sistem/guest bila konteksnya sah.
- FK historis memakai `ON DELETE RESTRICT` secara default. Jangan gunakan cascade untuk Booking, Payment, Refund, Finance, Audit, atau transaksi.
- Kolom `updated_at` bukan bukti audit. Perubahan sensitif tetap menghasilkan history/audit event.

## 2. Identity and Access

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `users` | `id uuid`, `email varchar(320)`, `normalized_email varchar(320)`, `display_name varchar(160)`, `password_hash text`, `status varchar(32)`, `email_verified_at timestamptz`, `last_login_at timestamptz`, `created_at timestamptz`, `updated_at timestamptz` | Semua NOT NULL kecuali dua timestamp opsional; waktu dibuat default now() | PK id; UNIQUE normalized_email; CHECK status sah |
| `roles` | `id uuid`, `code varchar(64)`, `name varchar(120)`, `description text`, `is_system boolean`, timestamps | description nullable; is_system default false | PK; UNIQUE code |
| `permissions` | `id uuid`, `code varchar(100)`, `description text`, `created_at timestamptz` | description nullable | PK; UNIQUE code |
| `user_roles` | `user_id uuid`, `role_id uuid`, `assigned_by_user_id uuid`, `created_at timestamptz` | assigned_by nullable untuk bootstrap | PK (user_id, role_id); FK ke users/roles |
| `role_permissions` | `role_id uuid`, `permission_id uuid` | NOT NULL | PK gabungan; FK ke roles/permissions |
| `sessions` | `id uuid`, `user_id uuid`, `token_hash varchar(128)`, `expires_at timestamptz`, `revoked_at timestamptz`, `device_metadata jsonb`, `created_at timestamptz` | revoked_at/device_metadata nullable | UNIQUE token_hash; FK user; CHECK expires_at > created_at |
| `mfa_credentials` | `id uuid`, `user_id uuid`, `type varchar(32)`, `secret_ciphertext text`, `verified_at timestamptz`, `revoked_at timestamptz`, `created_at timestamptz` | verified_at/revoked_at nullable | FK user; CHECK type allowlist; secret tidak boleh plaintext |
| `recovery_codes` | `id uuid`, `user_id uuid`, `code_hash varchar(128)`, `used_at timestamptz`, `created_at timestamptz` | used_at nullable | FK user; UNIQUE (user_id, code_hash) |

## 3. CMS, media, dan katalog

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `pages` | `id uuid`, `slug varchar(180)`, `title varchar(240)`, `template_key varchar(80)`, `content jsonb`, `published_content jsonb`, `status varchar(24)`, `seo_title varchar(240)`, `seo_description varchar(320)`, `published_at timestamptz`, timestamps | template_key memilih allowlist template yang ditentukan kode; content hanya field terstruktur template; published_content snapshot publik; SEO/published fields nullable | UNIQUE lower(slug); status DRAFT/PUBLISHED/UNPUBLISHED; no page builder |
| `page_revisions` | `id uuid`, `page_id uuid`, `revision_number integer`, `content_snapshot jsonb`, `publication_state varchar(24)`, `edited_by_user_id uuid`, `created_at timestamptz`, `published_at timestamptz` | editor/published_at nullable | UNIQUE (page_id, revision_number); FK page; publication_state DRAFT/PUBLISHED; draft edits do not overwrite published_content |
| `articles` | `id uuid`, `slug varchar(180)`, `title varchar(240)`, `excerpt text`, `content jsonb`, `status varchar(24)`, `published_at timestamptz`, `author_user_id uuid`, timestamps | excerpt/published_at nullable; author nullable bila import | UNIQUE lower(slug); FK author |
| `article_categories` | `id uuid`, `name varchar(120)`, `slug varchar(160)`, timestamps | NOT NULL | UNIQUE lower(slug) |
| `article_category_assignments` | `article_id uuid`, `category_id uuid` | NOT NULL | PK gabungan; FK keduanya |
| `faq_items` | `id uuid`, `question varchar(500)`, `answer text`, `category varchar(100)`, `sort_order integer`, `is_published boolean`, timestamps | category nullable; sort_order default 0; is_published default false | CHECK sort_order >= 0 |
| `navigation_menus` | `id uuid`, `code varchar(64)`, `name varchar(120)`, timestamps | NOT NULL | UNIQUE code |
| `navigation_items` | `id uuid`, `menu_id uuid`, `parent_id uuid`, `label varchar(160)`, `target_type varchar(32)`, `target_value varchar(500)`, `sort_order integer`, `is_active boolean`, timestamps | parent nullable; sort_order default 0; is_active true | FK menu dan self-reference; CHECK sort_order >= 0; validasi siklus tree di aplikasi |
| `media_assets` | `id uuid`, `storage_key varchar(500)`, `original_filename varchar(255)`, `mime_type varchar(160)`, `size_bytes bigint`, `checksum varchar(128)`, `visibility varchar(24)`, `scan_status varchar(24)`, `uploaded_by_user_id uuid`, `created_at timestamptz` | uploaded_by nullable untuk import sistem | UNIQUE storage_key; CHECK size_bytes >= 0; FK uploader |
| `gallery_albums` | `id uuid`, `slug varchar(180)`, `title varchar(240)`, `description text`, `status varchar(24)`, timestamps | description nullable | UNIQUE lower(slug) |
| `gallery_items` | `id uuid`, `album_id uuid`, `media_asset_id uuid`, `caption text`, `sort_order integer`, `created_at timestamptz` | caption nullable; sort_order default 0 | FK album/media; CHECK sort_order >= 0 |
| `slug_redirects` | `id uuid`, `entity_type varchar(40)`, `old_slug varchar(180)`, `target_path varchar(500)`, `created_at timestamptz` | NOT NULL | UNIQUE (entity_type, lower(old_slug)); target_path bukan FK |

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `destinations` | `id uuid`, `slug varchar(180)`, `name varchar(180)`, `description text`, `region varchar(160)`, `status varchar(24)`, timestamps | description/region nullable | UNIQUE lower(slug) |
| `experience_categories` | `id uuid`, `slug varchar(120)`, `name varchar(120)`, `description text`, `status varchar(24)`, timestamps | description nullable | UNIQUE lower(slug) |
| `travel_products` | `id uuid`, `published_revision_id uuid`, `slug varchar(180)`, `name varchar(200)`, `participation_type varchar(24)`, `summary text`, `description text`, `difficulty varchar(32)`, `status varchar(24)`, `published_at timestamptz`, timestamps | summary/description/difficulty/published_at nullable | UNIQUE lower(slug); CHECK participation_type IN ('OPEN_TRIP','PRIVATE_TRIP'); published_revision_id nullable until first publish |
| `travel_product_revisions` | `id uuid`, `travel_product_id uuid`, `revision_number integer`, `content_snapshot jsonb`, `publication_state varchar(24)`, `edited_by_user_id uuid`, `created_at timestamptz`, `published_at timestamptz` | published_at nullable | UNIQUE (travel_product_id, revision_number), UNIQUE (id, travel_product_id); publication_state DRAFT/PUBLISHED; FK product/editor; snapshot covers structured product relations, package/inclusion, Meeting Point and itinerary; publish applies atomically |
| `product_destinations` | `travel_product_id uuid`, `destination_id uuid` | NOT NULL | PK gabungan; FK keduanya |
| `product_experiences` | `travel_product_id uuid`, `experience_category_id uuid` | NOT NULL | PK gabungan; FK keduanya |
| `product_media` | `id uuid`, `travel_product_id uuid`, `media_asset_id uuid`, `usage_role varchar(16)`, `sort_order integer`, `caption varchar(500)`, `alt_text varchar(500)`, `created_at timestamptz` | caption/alt_text nullable; sort_order default 0 | UNIQUE (travel_product_id, media_asset_id); partial UNIQUE (travel_product_id) WHERE usage_role='COVER'; CHECK usage_role IN ('COVER','GALLERY') and sort_order >= 0; FK product/media; public use requires clean public media asset |
| `itinerary_variants` | `id uuid`, `travel_product_id uuid`, `price_package_id uuid`, `title varchar(200)`, `summary text`, `duration_days integer`, `is_active boolean`, timestamps | summary nullable; active true | UNIQUE (id, travel_product_id, price_package_id); composite FK package/product; CHECK duration_days > 0 |
| `itinerary_days` | `id uuid`, `itinerary_variant_id uuid`, `day_number integer`, `title varchar(200)`, `description text` | description nullable | FK variant; UNIQUE (itinerary_variant_id, day_number); CHECK day_number > 0 |
| `itinerary_items` | `id uuid`, `itinerary_day_id uuid`, `sort_order integer`, `time_label varchar(80)`, `title varchar(200)`, `description text` | time_label/description nullable; sort_order default 0 | FK day; CHECK sort_order >= 0 |
| `product_facilities` | `id uuid`, `travel_product_id uuid`, `name varchar(180)`, `description text`, `is_included boolean` | description nullable; is_included default true | FK product |
| `product_requirements` | `id uuid`, `travel_product_id uuid`, `title varchar(180)`, `description text`, `is_mandatory boolean` | description nullable; is_mandatory default true | FK product |
| `product_safety_notices` | `id uuid`, `travel_product_id uuid`, `title varchar(180)`, `content text`, `severity varchar(24)` | NOT NULL | FK product; CHECK severity allowlist |

## 4. Pricing dan Scheduling

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `price_packages` | `id uuid`, `travel_product_id uuid`, `code varchar(1)`, `name varchar(180)`, `description text`, `terms text`, `pricing_mode varchar(24)`, `pricing_unit varchar(24)`, `min_participants integer`, `max_participants integer`, `base_amount numeric(14,2)`, `currency char(3)`, `is_public boolean`, `is_active boolean`, `valid_from timestamptz`, `valid_until timestamptz`, timestamps | description/terms/max_participants/valid_until nullable; is_public false; is_active true | UNIQUE (travel_product_id, code); UNIQUE (id, currency); UNIQUE (id, travel_product_id, currency); CHECK code IN ('A','B','C'); CHECK min > 0, max >= min bila terisi, amount >= 0, valid_until > valid_from bila keduanya terisi |
| `package_inclusions` | `id uuid`, `price_package_id uuid`, `title varchar(180)`, `description text`, `sort_order integer`, `is_active boolean`, timestamps | description nullable; sort_order default 0; active true | FK package; CHECK sort_order >= 0; index (price_package_id, is_active, sort_order) |
| `meeting_points` | `id uuid`, `code varchar(64)`, `name varchar(180)`, `description text`, `address text`, `latitude numeric(9,6)`, `longitude numeric(9,6)`, `map_url varchar(1000)`, `meeting_instructions text`, `is_active boolean`, timestamps | description/map/instructions/coordinates nullable; active true | UNIQUE code; CHECK coordinates both NULL or both NOT NULL; latitude BETWEEN -90 AND 90; longitude BETWEEN -180 AND 180 |
| `package_meeting_point_prices` | `id uuid`, `price_package_id uuid`, `meeting_point_id uuid`, `amount numeric(14,2)`, `currency char(3)` | amount nullable; currency tetap wajib dan sama dengan paket | UNIQUE (price_package_id, meeting_point_id); composite FK (price_package_id, currency) ke price_packages(id, currency); CHECK amount IS NULL OR amount >= 0; row wajib untuk menandai Meeting Point yang diizinkan; NULL amount berarti gunakan package base_amount |
| `add_ons` | `id uuid`, `code varchar(64)`, `name varchar(180)`, `description text`, `pricing_unit varchar(24)`, `base_amount numeric(14,2)`, `currency char(3)`, `is_active boolean`, timestamps | description nullable; active true | UNIQUE code; CHECK base_amount >= 0; hanya layanan pelengkap perjalanan, bukan barang dagangan atau aset sewaan |
| `product_add_ons` | `id uuid`, `travel_product_id uuid`, `add_on_id uuid`, `price_override numeric(14,2)`, `is_available boolean`, `min_quantity integer`, `max_quantity integer` | price_override/max_quantity nullable; available true; min_quantity 0 | UNIQUE (travel_product_id, add_on_id); CHECK quantities valid and override >= 0; relasi hanya untuk layanan pelengkap perjalanan |
| `departures` | `id uuid`, `departure_reference varchar(40)`, `travel_product_id uuid`, `price_package_id uuid` (nullable untuk Private Trip khusus), `starts_at timestamptz`, `ends_at timestamptz`, `booking_opens_at timestamptz`, `booking_closes_at timestamptz`, `status varchar(24)`, `capacity_unit varchar(24)`, `capacity_total integer`, `capacity_allocated integer`, timestamps | package nullable hanya untuk Departure Private Trip khusus yang dikaitkan ke Booking melalui PrivateTripOffer; allocated default 0 | UNIQUE departure_reference; UNIQUE departure_reference; UNIQUE (id, travel_product_id, price_package_id); FK product; composite FK (price_package_id, travel_product_id) ke package saat package terisi; CHECK ends > starts, closes <= starts, opens < closes, capacity valid; validasi tipe produk dan sumber harga pada transaksi |
| `departure_meeting_points` | `id uuid`, `departure_id uuid`, `meeting_point_id uuid`, `travel_product_id uuid`, `price_package_id uuid`, `itinerary_variant_id uuid`, `price_adjustment numeric(14,2)`, `currency char(3)` | package/variant nullable for Private Trip special departure; adjustment default 0 | UNIQUE (departure_id, meeting_point_id); composite FK to Departure, package-MeetingPoint eligibility, package currency, and ItineraryVariant enforce same product+package; FK MeetingPoint; adjustment applied once |
| `departure_cancellation_events` | `id uuid`, `departure_id uuid`, `event_reference varchar(64)`, `reason_category varchar(40)`, `reason text`, `status varchar(24)`, `cancelled_at timestamptz`, `cancelled_by_user_id uuid`, `created_at timestamptz` | cancelled_at/actor nullable sampai keputusan final | UNIQUE event_reference; UNIQUE departure_id; FK departure/actor; reason category/status allowlist |
| `departure_cancellation_resolutions` | `id uuid`, `departure_cancellation_event_id uuid`, `booking_id uuid`, `customer_choice varchar(24)`, `status varchar(24)`, `target_departure_id uuid`, `resolved_by_user_id uuid`, `resolved_at timestamptz`, `no_additional_charge boolean` | target wajib hanya untuk RESCHEDULE; refund nullable sampai dibuat | UNIQUE (departure_cancellation_event_id, booking_id); FK event/booking/target departure/actor; UNIQUE (id, booking_id); choice FULL_REFUND/RESCHEDULE; RESCHEDULE wajib target; no_additional_charge true |
| `capacity_allocations` | `id uuid`, `departure_id uuid`, `booking_id uuid`, `allocation_sequence integer`, `capacity_units integer`, `participant_count integer`, `status varchar(24)`, `allocated_at timestamptz`, `released_at timestamptz` | released_at nullable | FK departure/booking; UNIQUE (booking_id, allocation_sequence); partial UNIQUE (booking_id) WHERE status='ACTIVE'; CHECK units/count > 0; CHECK released_at sesuai status |

## 5. Booking dan Private Trip

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `bookers` | `id uuid`, `full_name varchar(180)`, `email varchar(320)`, `phone varchar(40)`, `created_at timestamptz` | email/phone nullable, tetapi setidaknya satu harus terisi | PK; CHECK minimal satu kanal kontak non-kosong; verifikasi kanal dilakukan aplikasi |
| `private_trip_requests` | `id uuid`, `booker_id uuid`, `travel_product_id uuid`, `requested_start_date date`, `requested_end_date date`, `participant_count integer`, `requirements jsonb`, `status varchar(24)`, `reviewed_by_user_id uuid`, `created_at timestamptz`, `updated_at timestamptz` | requested_end_date nullable; requirements default '{}'::jsonb | UNIQUE (id, travel_product_id); FK booker/product/reviewer; CHECK participant_count > 0 and end_date >= start_date bila terisi |
| `private_trip_offers` | `id uuid`, `private_trip_request_id uuid`, `travel_product_id uuid`, `offer_code varchar(64)`, `revision_number integer`, `status varchar(24)`, `currency char(3)`, `subtotal numeric(14,2)`, `discount_total numeric(14,2)`, `grand_total numeric(14,2)`, `terms text`, `proposed_start_at timestamptz`, `proposed_end_at timestamptz`, `meeting_point_id uuid`, `meeting_point_snapshot jsonb`, `itinerary_snapshot jsonb`, `valid_until timestamptz`, `accepted_at timestamptz`, `created_by_user_id uuid`, `created_at timestamptz` | proposed schedule nullable until offer is ready; meeting_point_id/snapshot nullable together in draft; SENT/ACCEPTED require agreed schedule and Meeting Point; itinerary_snapshot NOT NULL; accepted_at nullable | UNIQUE offer_code; UNIQUE (request_id, revision_number); UNIQUE (id, travel_product_id, currency); composite FK (request_id, travel_product_id) → requests; FK meeting_point_id → meeting_points; CHECK end > start bila keduanya terisi; CHECK meeting_point_id dan snapshot sama-sama NULL atau sama-sama terisi; CHECK money >= 0 and grand_total = subtotal - discount_total; snapshot immutable setelah SENT; line totals reconciled in transaction |
| `private_trip_offer_lines` | `id uuid`, `private_trip_offer_id uuid`, `line_category varchar(32)`, `description varchar(500)`, `quantity numeric(12,3)`, `unit_amount numeric(14,2)`, `line_total numeric(14,2)`, `sort_order integer` | NOT NULL | FK offer; CHECK line_category IN ('TRIP_SERVICE','TRANSPORT','LODGING'); quantity > 0, unit_amount/line_total >= 0; Transportasi boleh menjadi fasilitas/komponen paket Open Trip maupun Private Trip. Pada `private_trip_offer_lines`, TRANSPORT dapat dipakai dalam quotation Private Trip format apa pun sesuai itinerary; LODGING hanya sebagai komponen quotation Private Trip Camping; validasi dilakukan pada use case offer |
| `bookings` | `id uuid`, `booking_reference varchar(40)`, `booker_id uuid`, `travel_product_id uuid`, `departure_id uuid`, `price_package_id uuid`, `private_trip_offer_id uuid`, `meeting_point_id uuid`, `status varchar(24)`, `participation_type_snapshot varchar(24)`, `participant_count integer`, `currency char(3)`, `grand_total numeric(14,2)`, `confirmed_at timestamptz`, `cancelled_at timestamptz`, timestamps | nullable sesuai lifecycle | UNIQUE booking_reference; UNIQUE partial private_trip_offer_id WHERE not null; CHECK XOR package vs offer; CHECK participant_count > 0 and grand_total >= 0; UNIQUE target (id,travel_product_id,currency,grand_total); composite FK departure/product; composite FK (price_package_id,travel_product_id,currency) → packages; composite FK (private_trip_offer_id,travel_product_id,currency) → offers; composite FK (departure_id,meeting_point_id) → departure_meeting_points |
| `booking_participants` | `id uuid`, `participant_reference varchar(40)`, `booking_id uuid`, `full_name varchar(180)`, `identity_reference_ciphertext bytea`, `phone varchar(40)`, `emergency_contact_name varchar(180)`, `emergency_contact_phone varchar(40)`, `special_notes text`, `status varchar(24)`, timestamps | data identitas/kontak opsional; identity_reference_ciphertext dienkripsi dengan key terkelola; status default ACTIVE | UNIQUE participant_reference; FK booking; reference stabil; jangan simpan data kesehatan sensitif kecuali ada kebutuhan dan dasar yang jelas |
| `booking_add_ons` | `id uuid`, `booking_id uuid`, `add_on_id uuid`, `description_snapshot varchar(240)`, `quantity integer`, `unit_amount numeric(14,2)`, `line_total numeric(14,2)`, `currency char(3)` | NOT NULL | FK booking/add_on; CHECK quantity > 0 dan amount >= 0 |
| `booking_price_snapshots` | `id uuid`, `booking_id uuid`, `currency char(3)`, `subtotal numeric(14,2)`, `discount_total numeric(14,2)`, `fee_total numeric(14,2)`, `tax_total numeric(14,2)`, `grand_total numeric(14,2)`, `snapshot_data jsonb`, `created_at timestamptz` | tax default 0; fee/discount default 0 | UNIQUE booking_id; composite FK (booking_id,currency,grand_total) → bookings(id,currency,grand_total); CHECK totals >= 0 and arithmetic consistent; snapshot_data includes package/offer, inclusions, Meeting Point, price and itinerary; immutable |
| `booking_price_snapshot_lines` | `id uuid`, `price_snapshot_id uuid`, `line_type varchar(32)`, `source_reference_id uuid`, `description varchar(500)`, `quantity numeric(12,3)`, `unit_amount numeric(14,2)`, `line_total numeric(14,2)` | source_reference nullable bila item custom | FK snapshot; CHECK quantity > 0, amount >= 0 |
| `booking_refund_policy_snapshots` | `id uuid`, `booking_id uuid`, `refund_policy_id uuid`, `policy_code_snapshot varchar(64)`, `policy_version_snapshot integer`, `rules_snapshot jsonb`, `captured_at timestamptz` | policy id nullable jika tidak ada policy aktif dan mekanisme belum ditetapkan; snapshot tetap menjelaskan NONE | UNIQUE booking_id; FK policy bila ada |
| `booking_status_history` | `id uuid`, `booking_id uuid`, `from_status varchar(24)`, `to_status varchar(24)`, `reason text`, `changed_by_user_id uuid`, `created_at timestamptz` | from_status nullable untuk status awal; actor nullable untuk system | FK booking/actor; append-only; index (booking_id, created_at) |
| `booking_cancellation_requests` | `id uuid`, `booking_id uuid`, `requested_by_type varchar(24)`, `requested_by_user_id uuid`, `reason_category varchar(40)`, `reason text`, `status varchar(24)`, `requested_at timestamptz`, `reviewed_by_user_id uuid`, `reviewed_at timestamptz`, `decision_reason text`, `policy_evaluation_snapshot jsonb`, `created_at timestamptz`, `updated_at timestamptz` | requested_by_user nullable untuk customer/system; reason_category dapat dikelola konfigurabel; reviewer fields null sampai diputuskan | UNIQUE (id, booking_id); FK booking/user; CHECK requester type allowlist; CHECK review fields konsisten dengan terminal decision; partial UNIQUE (booking_id) untuk status menunggu review; index (booking_id, requested_at DESC) |
| `idempotency_records` | `id uuid`, `scope varchar(160)`, `idempotency_key varchar(200)`, `request_hash varchar(128)`, `response_reference uuid`, `expires_at timestamptz`, `created_at timestamptz` | expires_at nullable jika retention tak terbatas | UNIQUE (scope, idempotency_key); scope mengikat jenis operasi dan identitas pemanggil; response_reference bukan FK inti; CHECK key/hash nonempty |

## 6. Payment, Refund, Finance

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `payment_obligations` | `id uuid`, `booking_id uuid`, `obligation_code varchar(64)`, `currency char(3)`, `amount_due numeric(14,2)`, `payment_plan varchar(32)`, `deposit_amount numeric(14,2)`, `deposit_due_at timestamptz`, `balance_due_at timestamptz`, `status varchar(24)`, `created_at timestamptz` | deposit fields null untuk FULL; deadline dapat null sesuai kebijakan | UNIQUE booking_id, UNIQUE obligation_code, UNIQUE (id, booking_id, currency); CHECK amount_due > 0; FULL amount = 100%; DEPOSIT_AND_BALANCE deposit_amount = ROUND(amount_due * 0.50, 2); balance = remainder |
| `payment_instructions` | `id uuid`, `payment_obligation_id uuid`, `payment_stage varchar(16)`, `amount_expected numeric(14,2)`, `destination_name varchar(180)`, `destination_account varchar(120)`, `valid_until timestamptz`, `status varchar(24)`, timestamps | valid_until nullable | FK obligation; CHECK amount_expected > 0; tahap sesuai payment plan |
| `payment_submissions` | `id uuid`, `payment_obligation_id uuid`, `payment_stage varchar(16)`, `submitted_amount numeric(14,2)`, `transfer_reference varchar(160)`, `transferred_at timestamptz`, `proof_media_asset_id uuid`, `status varchar(24)`, `submitted_at timestamptz` | transfer_reference/transferred_at/proof nullable sesuai kanal dan kebijakan | FK obligation/media; CHECK submitted_amount > 0 |
| `payment_verifications` | `id uuid`, `payment_submission_id uuid`, `decision varchar(24)`, `verified_amount numeric(14,2)`, `reason text`, `verified_by_user_id uuid`, `verified_at timestamptz` | verified_amount nullable untuk REJECTED; actor wajib untuk keputusan staf | FK submission/user; satu keputusan final per submission |
| `payment_transactions` | `id uuid`, `transaction_reference varchar(40)`, `payment_obligation_id uuid`, `payment_submission_id uuid`, `payment_stage varchar(16)`, `amount numeric(14,2)`, `currency char(3)`, `provider_reference varchar(180)`, `received_at timestamptz`, `recorded_by_user_id uuid`, `created_at timestamptz` | provider_reference/actor nullable sesuai metode | UNIQUE transaction_reference; UNIQUE payment_submission_id; UNIQUE (payment_obligation_id,payment_stage) karena V1 satu FULL atau satu DEPOSIT + satu BALANCE; UNIQUE (id,payment_obligation_id,currency); composite FK obligation+currency dan submission+obligation+stage; amount > 0; nominal tidak cocok masuk exception/review, bukan paid otomatis |
| `refunds` | `id uuid`, `booking_id uuid`, `payment_obligation_id uuid`, `payment_transaction_id uuid`, `cancellation_request_id uuid`, `departure_cancellation_resolution_id uuid`, `requested_by_type varchar(24)`, `requested_by_user_id uuid`, `requested_amount numeric(14,2)`, `approved_amount numeric(14,2)`, `currency char(3)`, `reason text`, `status varchar(24)`, `requested_at timestamptz`, `decided_by_user_id uuid`, `decided_at timestamptz`, `decision_reason text` | cancellation_request/departure_cancellation_resolution nullable; keduanya mutually exclusive; satu resolution dapat terkait beberapa refund (per transaksi sumber); actor nullable untuk customer/system; approved_amount dan decision fields nullable sebelum keputusan | FK komposit obligation+booking+currency, transaction+obligation+currency, cancellation request+booking, operator resolution+booking; FK actors; CHECK requested > 0, approved NULL atau 0..requested; UNIQUE target (id,currency) |
| `refund_payouts` | `id uuid`, `refund_id uuid`, `payout_sequence integer`, `amount numeric(14,2)`, `currency char(3)`, `payout_reference varchar(180)`, `proof_media_asset_id uuid`, `paid_at timestamptz`, `recorded_by_user_id uuid`, `created_at timestamptz` | payout_reference dan proof_media_asset_id NOT NULL untuk setiap payout sukses; actor nullable untuk import/system | UNIQUE (refund_id, payout_sequence); UNIQUE (id, refund_id, currency); composite FK (refund_id,currency) ke refunds; FK media/user; CHECK payout_sequence > 0 and amount > 0; immutable; unique payout_reference bila non-null |
| `refund_payout_attempts` | `id uuid`, `refund_id uuid`, `attempt_number integer`, `intended_amount numeric(14,2)`, `currency char(3)`, `status varchar(24)`, `attempted_at timestamptz`, `external_reference varchar(180)`, `failure_code varchar(80)`, `failure_reason text`, `initiated_by_user_id uuid`, `payout_id uuid` | failure fields null kecuali attempt gagal; payout_id nullable kecuali sukses | UNIQUE (refund_id, attempt_number); FK refund/user; UNIQUE payout_id; composite FK (payout_id, refund_id, currency) ke payout; CHECK intended_amount > 0; sukses wajib payout_id, gagal wajib failure detail |
| `refund_policies` | `id uuid`, `code varchar(64)`, `name varchar(160)`, `version integer`, `status varchar(24)`, `effective_from timestamptz`, `effective_until timestamptz`, timestamps | effective_until nullable | UNIQUE (code, version); CHECK valid period |
| `refund_policy_rules` | `id uuid`, `refund_policy_id uuid`, `min_days_before_departure integer`, `max_days_before_departure integer`, `refund_percentage numeric(7,4)`, `fixed_deduction numeric(14,2)`, `sort_order integer` | max_days nullable untuk rentang terbuka; deduction default 0 | FK policy; CHECK days valid, percentage 0..100, deduction >= 0; exclusion constraint atau validasi aktivasi untuk rentang overlap |
| `expense_categories` | `id uuid`, `code varchar(64)`, `name varchar(160)`, `is_active boolean`, timestamps | active true | UNIQUE code |
| `expenses` | `id uuid`, `expense_category_id uuid`, `amount numeric(14,2)`, `currency char(3)`, `occurred_at timestamptz`, `description text`, `status varchar(24)`, `attachment_media_asset_id uuid`, `created_by_user_id uuid`, timestamps | attachment nullable; description nullable | FK category/media/actor; CHECK amount > 0 |
| `finance_adjustments` | `id uuid`, `reference_type varchar(40)`, `reference_id uuid`, `amount numeric(14,2)`, `currency char(3)`, `reason text`, `created_by_user_id uuid`, `created_at timestamptz` | actor wajib kecuali sistem | FK actor; append-only; reference_type/reference_id adalah pointer audit non-FK dan harus dinyatakan demikian |
| `reconciliation_records` | `id uuid`, `payment_transaction_id uuid`, `reconciled_amount numeric(14,2)`, `reconciled_at timestamptz`, `reference_note text`, `reconciled_by_user_id uuid` | note nullable | FK transaction/actor; CHECK amount > 0; batas total rekonsiliasi dijaga transaksi |

## 7. Departure History, Restricted Evidence, and Legal Hold

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `departure_history_records` | `id uuid`, `departure_id uuid`, `trip_execution_id uuid`, `revision_number integer`, `snapshot_data jsonb`, `captured_at timestamptz`, `captured_by_user_id uuid`, `created_at timestamptz` | execution/actor nullable untuk pembatalan/proses sistem | UNIQUE (departure_id, revision_number); FK departure/execution/actor; revision > 0; append-only |
| `departure_history_participants` | `id uuid`, `departure_history_record_id uuid`, `participant_id uuid`, `participant_reference_snapshot varchar(40)`, `booking_reference_snapshot varchar(40)`, `was_present boolean`, `actually_departed boolean`, `attendance_recorded_at timestamptz` | participant_id nullable untuk erasure/anonymization; attendance/departure nullable sampai roster ditutup | FK history; participant FK ON DELETE SET NULL; UNIQUE (departure_history_record_id, participant_reference_snapshot); tidak menyimpan nama/NIK/dokumen identitas dalam snapshot |
| `data_retention_policies` | `id uuid`, `data_category varchar(80)`, `policy_version integer`, `retention_basis varchar(500)`, `retention_days integer`, `retention_action varchar(24)`, `effective_from timestamptz`, `effective_until timestamptz`, `status varchar(24)`, `approved_by_user_id uuid`, `created_at timestamptz` | retention_days nullable sampai durasi disetujui; approved_by nullable untuk draft | UNIQUE (data_category, policy_version); partial UNIQUE (data_category) WHERE status='ACTIVE'; CHECK retention_days IS NULL OR >= 0; CHECK effective_until > effective_from; ACTIVE wajib punya duration dan approver |
| `restricted_evidence_records` | `id uuid`, `participant_id uuid`, `booking_id uuid`, `evidence_type varchar(40)`, `storage_key varchar(500)`, `encryption_key_reference varchar(240)`, `checksum varchar(128)`, `retention_policy_id uuid`, `retention_basis varchar(500)`, `retained_until timestamptz`, `created_at timestamptz`, `created_by_user_id uuid` | subject/retained_until/actor nullable sesuai konteks | UNIQUE storage_key; FK participant/booking ON DELETE RESTRICT, retention_policy/actor; encrypted private object; bukan media publik |
| `legal_hold_cases` | `id uuid`, `case_reference varchar(100)`, `reason text`, `authority_reference varchar(240)`, `status varchar(24)`, `opened_at timestamptz`, `opened_by_user_id uuid`, `closed_at timestamptz`, `closed_by_user_id uuid` | authority/close fields nullable bila tidak relevan | UNIQUE case_reference; FK actors; status allowlist; audit perubahan/penutupan |
| `legal_hold_subjects` | `id uuid`, `legal_hold_case_id uuid`, `subject_type varchar(40)`, `subject_id uuid`, `created_at timestamptz` | NOT NULL | FK case; UNIQUE (legal_hold_case_id, subject_type, subject_id); subject pointer divalidasi service |

Legal Hold hanya menangguhkan deletion pada subject tertaut selama case aktif. Bukti sensitif terenkripsi di private object storage; akses/ekspor/disclosure menghasilkan audit event. Audit tidak menyimpan konten dokumen/NIK penuh/token.

## 7. Operations, notification, audit

| Tabel | Kolom dan tipe | Nullability/default | Kunci dan validasi |
|---|---|---|---|
| `trip_executions` | `id uuid`, `departure_id uuid`, `status varchar(24)`, `started_at timestamptz`, `completed_at timestamptz`, `summary text`, timestamps | started/completed/summary nullable | UNIQUE departure_id; FK departure; completed >= started |
| `operational_checklists` | `id uuid`, `name varchar(160)`, `scope varchar(32)`, `is_active boolean`, timestamps | active true | CHECK scope allowlist |
| `checklist_items` | `id uuid`, `operational_checklist_id uuid`, `label varchar(240)`, `sort_order integer`, `is_required boolean` | sort_order 0; required true | FK checklist; CHECK sort_order >= 0 |
| `checklist_records` | `id uuid`, `trip_execution_id uuid`, `checklist_item_id uuid`, `status varchar(24)`, `notes text`, `completed_by_user_id uuid`, `completed_at timestamptz` | notes/actor/time nullable | UNIQUE (trip_execution_id, checklist_item_id); FK execution/item/user |
| `crew_profiles` | `id uuid`, `full_name varchar(180)`, `public_bio text`, `phone_private varchar(40)`, `status varchar(24)`, timestamps | bio/phone nullable | data privat dibatasi; bukan user login |
| `crew_assignments` | `id uuid`, `trip_execution_id uuid`, `crew_profile_id uuid`, `assignment_role varchar(64)`, `notes text`, timestamps | notes nullable | FK execution/profile; unique sesuai kebijakan role assignment |
| `operational_notes` | `id uuid`, `trip_execution_id uuid`, `category varchar(40)`, `content text`, `created_by_user_id uuid`, `created_at timestamptz` | actor nullable untuk system | FK execution/actor; akses terbatas |
| `outbox_messages` | `id uuid`, `event_type varchar(120)`, `aggregate_type varchar(80)`, `aggregate_id uuid`, `payload jsonb`, `status varchar(24)`, `attempt_count integer`, `available_at timestamptz`, `lease_owner varchar(120)`, `lease_until timestamptz`, `last_error text`, `processed_at timestamptz`, `dead_lettered_at timestamptz`, `created_at timestamptz` | lease/error/processed/dead-letter nullable; attempt 0; available now() | CHECK attempt_count >= 0; indeks worker (status, available_at); lease kedaluwarsa dapat diklaim ulang |
| `notification_templates` | `id uuid`, `code varchar(80)`, `channel varchar(24)`, `subject_template text`, `body_template text`, `is_active boolean`, timestamps | subject nullable untuk kanal non-email; active true | UNIQUE (code, channel) |
| `notification_deliveries` | `id uuid`, `outbox_message_id uuid`, `recipient varchar(320)`, `recipient_normalized varchar(320)`, `channel varchar(24)`, `status varchar(24)`, `provider_reference varchar(180)`, `delivered_at timestamptz`, timestamps | provider/delivered nullable | FK outbox; recipient_normalized NOT NULL berisi bentuk kanonis sesuai channel; UNIQUE (outbox_message_id, recipient_normalized, channel) |
| `notification_delivery_attempts` | `id uuid`, `notification_delivery_id uuid`, `attempt_number integer`, `status varchar(24)`, `provider_reference varchar(180)`, `error_code varchar(120)`, `error_detail text`, `attempted_at timestamptz`, `next_attempt_at timestamptz` | provider/error/next attempt nullable | FK delivery; UNIQUE (notification_delivery_id, attempt_number); append-only |
| `audit_events` | `id uuid`, `actor_user_id uuid`, `action varchar(120)`, `entity_type varchar(80)`, `entity_id uuid`, `request_id varchar(120)`, `reason text`, `legal_basis_reference varchar(240)`, `before_data jsonb`, `after_data jsonb`, `metadata jsonb`, `created_at timestamptz` | actor/before/after/reason/legal basis/metadata nullable; akses/ekspor/disclosure sensitif dicatat | append-only; redaksi data sensitif |
| `app_settings` | `id uuid`, `setting_key varchar(120)`, `setting_value jsonb`, `updated_by_user_id uuid`, `updated_at timestamptz` | actor nullable saat bootstrap | UNIQUE setting_key; tidak menyimpan secret |

## 8. Keputusan skema sebelum DDL

### Keputusan yang sudah ditetapkan

1. **Package untuk Departure:** `price_package_id` wajib untuk Departure standar dan boleh null hanya untuk Departure Private Trip khusus yang sumber harganya adalah PrivateTripOffer pada Booking.
2. **Composite FK:** gunakan UNIQUE komposit pada pasangan ID/produk dan FK komposit untuk memastikan Departure, paket, Booking, dan CapacityAllocation saling cocok.
3. **Sumber harga Booking:** CHECK tepat satu dari `price_package_id` atau `private_trip_offer_id`; validasi transaksi memastikan tipe produk, pemilik, status offer, dan jadwal cocok.
4. **Jumlah peserta:** `participant_count` harus sama dengan jumlah BookingParticipant berstatus ACTIVE. Mutasi peserta memperbarui peserta, allocation, dan counter dalam satu transaksi; reconciliation memeriksa konsistensinya.
5. **Aritmetika uang:** CHECK lokal digunakan untuk nilai/rumus per baris; penjumlahan lintas baris snapshot/offer dijaga use case dan reconciliation.
6. **Payment stages:** FULL eksklusif dari DEPOSIT/BALANCE. Lock PaymentObligation dan validasi himpunan tahap tetap diperlukan selain unique index.
7. **Refund ceiling:** persetujuan mengunci PaymentObligation dan PaymentTransaction sumber. Total refund yang sudah disetujui/selesai dibatasi terhadap pembayaran bersih pada tingkat kewajiban dan tidak boleh melampaui transaksi sumber.
8. **Rentang kebijakan:** validasi tumpang tindih dilakukan saat aktivasi kebijakan dengan lock pada policy; belum memerlukan extension PostgreSQL tambahan.
9. **Notification retry:** `notification_deliveries` adalah parent satu delivery per pesan/penerima/kanal; setiap percobaan disimpan append-only pada `notification_delivery_attempts`.
10. **Idempotensi:** gunakan `idempotency_records` lintas use case mutatif, dengan scope operasi + identitas pemanggil dan UNIQUE (scope, idempotency_key).
11. **Offer revision:** `revision_number` unik per `private_trip_request_id`; hanya satu revisi pada satu request boleh berstatus ACCEPTED. Offer yang telah diterima tidak boleh diedit; perubahan material membuat revisi baru.
15. **Operator cancellation:** `departure_cancellation_events` dan `departure_cancellation_resolutions` mencatat pembatalan oleh NUN serta pilihan per Booking: FULL_REFUND atau RESCHEDULE tanpa biaya tambahan.
12. **Manifest:** query/view aktif hanya untuk operasi; saat Departure ditutup dibuat immutable `departure_history_records` + `departure_history_participants`, membedakan roster terdaftar dan attendance aktual.
13. **Identifier:** Booking/Participant/Payment Transaction/Departure Reference terpisah; UUID internal + reference unik/stabil; payment bukan participant identity.
14. **Storage/retention:** operational DB, departure history, restricted evidence archive terpisah; Legal Hold menangguhkan deletion hanya untuk subject yang tercakup.

### Hal yang masih terbuka

1. Field peserta wajib, kebutuhan kontak darurat, dan durasi retensi per kategori PII/evidence.
2. Kebijakan refund peserta dan apakah checkout wajib ditahan; operator cancellation 100% refund atau reschedule tanpa biaya sudah menjadi alur teknis terpisah.
3. Detail nominal/aturan pembayaran terlambat, DP, dan pelunasan yang bergantung pada keputusan NUN ADVENTURE.
4. Versi PostgreSQL yang dipatok dan strategi locking final setelah pengujian integrasi.

## 9. Batas jaminan PostgreSQL dan aplikasi

| Invariant | PostgreSQL | Aplikasi/transaksi |
|---|---|---|
| PK/FK/unique sederhana | Ya | Tetap tangani conflict |
| Nilai kolom positif dan rentang lokal | CHECK | Validasi pesan error domain |
| Sumber harga tepat satu | CHECK | Validasi konsistensi konteks produk |
| Satu offer menjadi satu booking | UNIQUE partial | Lock dan konversi atomik |
| Satu request hanya satu offer diterima | UNIQUE partial pada request/status | Lock request/offer dan validasi revisi |
| Kuota tidak terlampaui | Conditional UPDATE + CHECK | Orkestrasi booking dan retry |
| Counter sama dengan allocation ledger | Tidak dengan CHECK biasa | Update atomik + reconciliation |
| Jumlah peserta sama dengan participant aktif | Tidak dengan CHECK biasa | Mutasi atomik + reconciliation |
| FULL eksklusif dari DEPOSIT/BALANCE | Tidak cukup dengan unique per stage | Lock obligation + invariant stage |
| Satu submission satu transaksi | UNIQUE | Verifikasi atomik |
| Refund kumulatif <= transaksi asal | Tidak dengan CHECK biasa | Lock payment transaction + validasi akumulasi |
| Snapshot immutable | Trigger/privilege opsional | Domain hanya insert; koreksi melalui adjustment/audit |
| Status transition valid | Tidak cukup dengan CHECK | State machine domain dan history |

## 10. Kriteria review data dictionary

- Semua tabel pada skema logis tercakup; nama dan tipe konsisten.
- Setiap kolom nullable memiliki alasan bisnis.
- Semua nominal uang memakai numeric dan currency eksplisit.
- Setiap FK memiliki kebijakan delete/update yang eksplisit.
- Setiap unique/check/partial index dapat diturunkan menjadi DDL tanpa asumsi tersembunyi.
- Tidak ada secret/token mentah atau bukti pembayaran privat pada tabel publik.
- Seluruh invariant lintas baris mempunyai transaksi atomik dan reconciliation test.
