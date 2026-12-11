# Rancangan DDL Fisik PostgreSQL V1

> Status: dokumen ini menjelaskan rancangan fisik dan sejarah migration awal 0001–0005 (Prisma baseline, SQL integrity layer, MFA replay/challenge fields, durable rate-limit buckets, dan recovery-code revocation). Target PostgreSQL 18.7. PR #29 menghapus index challenge expiry yang tidak digunakan dan menguji index cleanup rate limit; CI #181/#182 adalah bukti historis untuk tahap tersebut. Main kini memiliki delapan migrations setelah SG-001 PR #40, SG-008 PR #46, dan SG-003 scope PR #61; gunakan [Schema DDL Audit](./schema-ddl-audit.md) untuk baseline implementasi terkini. Belum ada production deployment. Dokumen ini tetap menjadi kontrak referensi untuk migration, pengujian, dan evolusi schema.

## 1. Tujuan dan aturan yang tidak boleh berubah

- V1 tidak membuat tabel, FK, index, API, atau alur untuk penjualan merchandise, inventaris/penyewaan alat mandiri, maupun pengelolaan armada/rental transportasi. `add_ons` hanya untuk layanan pelengkap perjalanan; `private_trip_offer_lines` merinci biaya/layanan dalam satu paket perjalanan. Transportasi boleh menjadi fasilitas/komponen paket Open Trip maupun Private Trip. Pada `private_trip_offer_lines`, TRANSPORT dapat dipakai dalam quotation Private Trip format apa pun sesuai itinerary; LODGING hanya untuk quotation Private Trip Camping. Keduanya bukan transaksi rental mandiri.

- Satu deployment dan satu database PostgreSQL khusus untuk setiap klien. Tidak ada `tenant_id` untuk isolasi antar-klien.
- Semua tabel menggunakan schema `public` pada baseline, kecuali keputusan deployment kemudian menetapkan schema terpisah.
- Nama tabel jamak dan kolom `snake_case`; nama constraint/index eksplisit dan stabil.
- PK internal `uuid`; FK menggunakan tipe yang sama.
- Waktu absolut `timestamptz`; tanggal kalender `date`; uang `numeric(14,2)` disertai `char(3)`; persentase `numeric(7,4)`; kuantitas pecahan `numeric(12,3)`; counter byte `bigint`; status `varchar` + CHECK. Precision uang V1 mendukung currency dengan minor-unit exponent 0–2; NUN V1 memakai IDR (0 digit pecahan). Currency dengan exponent 3 tidak boleh diaktifkan sebelum precision schema ditingkatkan.
- Tidak menggunakan FLOAT/REAL/DOUBLE untuk uang atau persentase.
- Tidak menggunakan PostgreSQL ENUM pada V1. Perubahan status harus tetap tervalidasi domain dan history.
- Tidak menyimpan password/token/secret mentah. Bukti pembayaran dan media privat tidak boleh menjadi objek publik.
- Tidak ada hard delete untuk data transaksi, pembayaran, refund, audit, atau master yang sudah direferensikan.
- DP V1 hanya memiliki dua pilihan: FULL 100% atau satu DP tepat 50% dari total Booking melalui satu PaymentObligation agregat, lalu satu pelunasan seluruh sisa. Client hanya mengirim payment plan; backend menghitung `deposit_amount` otomatis. Transaksi provider tetap agregat per Booking, sedangkan alokasi nominal internal per peserta disimpan sebagai ledger terpisah. **Database invariant:** migration SG-001 `20261207100000_sg001_booking_public_checkout` pada `main` menyediakan CHECK legacy minimum 50% dan di bawah 100%; migration additive berikutnya wajib memperketatnya menjadi `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE. Preflight harus mendeteksi kewajiban lama yang tidak tepat 50% dan menghentikan migration bila ditemukan; jangan mengubah riwayat uang secara otomatis. Jangan menganggap CHECK legacy sebagai pilihan DP yang boleh dipilih client. Expiry instruksi pembayaran awal `FULL`/`DEPOSIT` selama 15 menit dan rekonsiliasi pembayaran terlambat telah dikonfirmasi. Instruksi `BALANCE` tidak memakai expiry 15 menit; masa berlaku teknisnya mengikuti konfigurasi/provider contract, sedangkan jatuh tempo pelunasan adalah H-3. Kebijakan pembatalan/refund peserta telah ditetapkan Owner: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait; reschedule maksimal satu kali minimal H-7, gratis, harga sama.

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
- Hash yang secara fisik didefinisikan sebagai hex (`checksum`, `token_hash`, `code_hash`, `request_hash`) memakai `varchar(128)` sesuai kamus data. Pengecualian yang eksplisit: `context_token_hash` dan `access_token_hash` pada grant publik memakai digest HMAC biner 32-byte (`bytea`/Prisma `Bytes`), bukan hex string. Jangan menyamakan kedua representasi atau mengubah tipe tanpa migration.

### 2.3 Uang dan kuantitas

- Semua nominal: `numeric(14,2) NOT NULL` kecuali data dictionary secara eksplisit mengizinkan NULL.
- Semua nilai uang mempunyai currency `char(3)`; gunakan kode ISO 4217 huruf kapital yang divalidasi aplikasi. Jangan mengasumsikan satu mata uang permanen di skema.
- Persentase: `numeric(7,4)`; refund_percentage dibatasi 0–100. Pilihan DP pelanggan V1 adalah tepat 50%; API hanya menerima payment plan dan backend menghitung nominalnya. DB CHECK pada `main` saat ini masih menerima `deposit_amount >= ROUND(amount_due * 0.50, 2)` dan `< amount_due`, sehingga 50.01%–99.99% masih lolos. Migration additive berikutnya wajib memperketatnya menjadi `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE; preflight harus mendeteksi kewajiban lama yang tidak tepat 50% dan menghentikan migration bila ditemukan. Jangan mengubah riwayat uang otomatis. FULL adalah 100%. Refund peserta mengikuti kebijakan terkonfirmasi: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait.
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
- `booking_cancellation_requests(id, booking_id)` agar cancellation case pada Refund berasal dari Booking yang sama.
- `payment_obligations(id, booking_id, currency)` agar sumber kewajiban cocok dengan Booking dan currency.
- `payment_transactions(id, payment_obligation_id, currency)` agar sumber transaksi cocok dengan kewajiban dan currency.
- `refunds(id, currency)` sebagai target payout/attempt.
- `refund_payouts(id, refund_id, currency)` sebagai target attempt sukses.

Gunakan FK komposit:
- `pages(current_draft_revision_id, id)` → `page_revisions(id, page_id)` dan `pages(published_revision_id, id)` → target yang sama; kedua pointer wajib berasal dari Page tersebut.
- `travel_products(current_draft_revision_id, id)` and `travel_products(published_revision_id, id)` → `travel_product_revisions(id, travel_product_id)`.
- `site_configurations(current_draft_revision_id, id)` and `site_configurations(published_revision_id, id)` → `site_configuration_revisions(id, site_configuration_id)`.
- `departures(price_package_id, travel_product_id)` → `price_packages(id, travel_product_id)`. Karena `price_package_id` nullable untuk Departure Private Trip khusus, MATCH SIMPLE membolehkan pasangan NULL; jangan mengisi dummy package.
- `departure_meeting_points(departure_id, travel_product_id)` → `departures(id, travel_product_id)`; constraint ini tetap dapat ditegakkan untuk seluruh row Open Trip yang memiliki mapping.
- `departure_meeting_points(price_package_id, travel_product_id)` → `price_packages(id, travel_product_id)`; `price_package_id` wajib NOT NULL karena mapping ini hanya berlaku untuk Open Trip berbasis package.
- `departure_meeting_points(itinerary_variant_id, travel_product_id, price_package_id)` → `itinerary_variants(id, travel_product_id, price_package_id)`; MATCH SIMPLE membolehkan itinerary NULL during configuration.
- `departure_meeting_points(price_package_id, meeting_point_id)` → `package_meeting_point_prices(price_package_id, meeting_point_id)`; Meeting Point harus diizinkan pada paket.
- `package_meeting_point_prices(price_package_id, currency)` dan `departure_meeting_points(price_package_id, currency)` → `price_packages(id, currency)`.
- `bookings(departure_id, travel_product_id)` → `departures(id, travel_product_id)`.
- `capacity_allocations.booking_id` → `bookings(id)` dan `capacity_allocations.departure_id` → `departures(id)` adalah dua FK independen. Prisma `main` sudah memodelkan keduanya, tetapi model Booking juga masih mendeklarasikan `@@unique([id, departure_id])` yang hanya dibutuhkan composite FK tambahan. Migration SQL `20261205090000_integrity_constraints` menambahkan `capacity_allocations_booking_departure_fkey` ke `(bookings.id, bookings.departure_id)`. Migration forward-only wajib menghapus composite FK tersebut dan unique index pendukung `bookings_id_departure_id_key`, serta menghapus deklarasi `@@unique([id, departure_id])` dari Prisma schema; pertahankan dua FK independen. Jangan gunakan composite FK `(booking_id, departure_id) → bookings(id, departure_id)`: allocation RELEASED harus tetap menunjuk Departure asal setelah `bookings.departure_id` berpindah saat reschedule. Kesesuaian lintas-row wajib dijaga transaksi: allocation ACTIVE harus menunjuk Departure yang sama dengan `bookings.departure_id`; allocation RELEASED boleh menunjuk Departure historis.
- `bookings(price_package_id, travel_product_id)` → `price_packages(id, travel_product_id)`; nullable untuk Booking Private Trip khusus.
- `bookings(price_package_id, travel_product_id, currency)` → `price_packages(id, travel_product_id, currency)`; nullable untuk Booking Private Trip khusus.
- `private_trip_offers(private_trip_request_id, travel_product_id)` → `private_trip_requests(id, travel_product_id)`.
- `bookings(private_trip_offer_id, travel_product_id, currency, grand_total)` → `private_trip_offers(id, travel_product_id, currency, grand_total)`; nullable untuk Booking Open Trip.
- `bookings(private_trip_offer_id, participant_count)` → `private_trip_offers(id, participant_count)`; nullable untuk Booking Open Trip.
- `bookings(private_trip_offer_id, meeting_point_id)` → `private_trip_offers(id, meeting_point_id)`; Private Trip Meeting Point harus sama dengan Offer. Open Trip Meeting Point membership divalidasi di transaksi terhadap `departure_meeting_points`.
- `payment_transactions(payment_obligation_id, currency)` → `payment_obligations(id, currency)`.
- `payment_transactions(payment_submission_id, payment_obligation_id, payment_stage)` → UNIQUE target pada PaymentSubmission hanya untuk generic manual-payment extension; NUN V1 Midtrans menggunakan provider-event idempotency dan unique provider_reference.
- `refunds(payment_obligation_id, booking_id, currency)` → `payment_obligations(id, booking_id, currency)`.
- `refunds(payment_transaction_id, payment_obligation_id, currency)` → `payment_transactions(id, payment_obligation_id, currency)` hanya untuk pointer sumber legacy nullable setelah migration; sumber canonical refund baru adalah `refund_payment_transaction_sources`, bukan kolom tunggal tersebut.
- `refunds(booking_cancellation_request_id, booking_id)` → `booking_cancellation_requests(id, booking_id)`; `refunds(departure_cancellation_resolution_id, booking_id)` → `departure_cancellation_resolutions(id, booking_id)`; kedua source nullable dan mutually exclusive.
- `refund_payouts(refund_id, currency)` → `refunds(id, currency)`.
- `refund_payout_attempts(refund_id, currency)` → `refunds(id, currency)`.
- `refund_payout_attempts(payout_id, refund_id, currency)` → `refund_payouts(id, refund_id, currency)`.
- FK sederhana lain tetap digunakan untuk entitas induk.

**Catatan implementasi:** kolom FK komposit harus nullable/NOT NULL sesuai relasi. CHECK sumber harga pada Booking memastikan tepat satu dari `price_package_id` dan `private_trip_offer_id` terisi. FK komposit saja tidak memastikan offer/request/product cocok; validasi itu tetap bagian transaksi penerimaan offer.

## 4. Kontrak tabel per domain

Tipe dan nullability seluruh kolom mengikuti `postgresql-data-dictionary.md` (100 tabel, 876 kolom setelah SG-001 checkout persistence dan SG-008 media-purpose schema). Daftar di bawah menetapkan hubungan FK, kunci, dan aturan fisik yang wajib diterapkan; kolom yang tidak disebutkan tetap mengikuti kamus data. Setiap perubahan kolom harus diselaraskan pada ketiga dokumen skema.

### 4.1 Identity and Access

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `users` | — | PK id; UNIQUE normalized_email; CHECK status IN ('INVITED','ACTIVE','SUSPENDED','DISABLED') |
| `roles` | — | PK; UNIQUE `code` |
| `permissions` | — | PK; UNIQUE `code` |
| `user_roles` | `user_id → users`, `role_id → roles`, `assigned_by_user_id → users` nullable | PK (`user_id`, `role_id`); FK RESTRICT; current-state grant only; grant/revoke transaction wajib AuditEvent; role revoke menghapus active relation, bukan histori audit |
| `role_permissions` | `role_id → roles`, `permission_id → permissions` | PK (`role_id`, `permission_id`); katalog deployment-managed, bukan mutable melalui Admin API; changes melalui versioned seed/migration |
| `sessions` | `user_id → users` | UNIQUE `token_hash`; CHECK `expires_at > created_at`; index `(user_id, expires_at)` |
| `mfa_credentials` | `user_id → users` | CHECK type IN ('TOTP'); secret_ciphertext wajib dienkripsi pada application layer dan tidak pernah disimpan plaintext; index (user_id, revoked_at) |
| `recovery_codes` | `user_id → users` | UNIQUE (`user_id`, `code_hash`); index untuk kode belum digunakan; `revoked_at` menandai rotation |
| `rate_limit_buckets` | — | UNIQUE (`action`, `scope_hash`, `window_started_at`); CHECK `attempt_count >= 0`; tidak menyimpan raw identifier |

### Batas runtime Article legacy

Model fisik `articles`, `article_categories`, dan `article_category_assignments` tetap tercatat pada schema yang ada, tetapi bukan bagian runtime CMS V1. Jangan membuat endpoint, permission, lifecycle publikasi, atau halaman Blog/Article untuk model tersebut. Penghapusan schema legacy memerlukan audit dependensi dan migration terpisah; tidak termasuk pekerjaan Docs-First ini.

### 4.2 CMS dan media

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `pages` | `current_draft_revision_id → page_revisions`, `published_revision_id → page_revisions` nullable | UNIQUE index `lower(slug)`; template_key code allowlist; CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); DRAFT requires current_draft_revision_id and no published pointer; PUBLISHED/UNPUBLISHED require published_revision_id; deferred owner/revision trigger validates pointer states at commit; composite owner/revision FKs enforce same page; ON/OFF preserves published revision |
| `page_revisions` | `page_id → pages`, `edited_by_user_id → users` nullable | UNIQUE (`page_id`, `revision_number`), UNIQUE (`id`, `page_id`); revision_number > 0; publication_state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; partial UNIQUE (`page_id`) WHERE publication_state='DRAFT'; PUBLISHED/SUPERSEDED require published_at; only PUBLISHED→SUPERSEDED state transition is allowed after publish; snapshot immutable |
| `site_configurations` | `current_draft_revision_id → site_configuration_revisions`, `published_revision_id → site_configuration_revisions` nullable | UNIQUE code; CHECK code='PRIMARY' to enforce one singleton configuration; CHECK status DRAFT/PUBLISHED/UNPUBLISHED; DRAFT requires current_draft_revision_id and no published pointer; PUBLISHED/UNPUBLISHED require published_revision_id; deferred owner/revision trigger validates pointer states at commit; composite owner/revision FKs enforce same configuration |
| `site_configuration_revisions` | `site_configuration_id → site_configurations`, `edited_by_user_id → users` nullable | UNIQUE (`site_configuration_id`, `revision_number`), UNIQUE (`id`, `site_configuration_id`); revision_number > 0; publication_state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; partial UNIQUE (`site_configuration_id`) WHERE publication_state='DRAFT'; PUBLISHED/SUPERSEDED require published_at; only PUBLISHED→SUPERSEDED state transition is allowed after publish; immutable global chrome/navigation/FAQ/public-contact/social snapshot; `contact.whatsappNumber` nullable and E.164-normalized; `contact.email` nullable and normalized; `social.instagramUrl`/`social.tiktokUrl` nullable HTTPS URLs with strict allowlisted platform hosts; reject credentials, non-HTTPS schemes, arbitrary hosts, and malformed URLs |
| `page_revision_media` | `page_revision_id → page_revisions`, `media_asset_id → media_assets` | UNIQUE (`page_revision_id`, `media_asset_id`, `usage_role`); CHECK sort_order >= 0; index revision/order; published references require CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` |
| `travel_product_revision_media` | `travel_product_revision_id → travel_product_revisions`, `media_asset_id → media_assets` | UNIQUE (`travel_product_revision_id`, `media_asset_id`, `usage_role`); CHECK role COVER/GALLERY and sort_order >= 0; index revision/order; published references require CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` |
| `site_configuration_revision_media` | `site_configuration_revision_id → site_configuration_revisions`, `media_asset_id → media_assets` | UNIQUE (`site_configuration_revision_id`, `media_asset_id`, `usage_role`); CHECK sort_order >= 0; index revision/order; published references require CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` |
| `articles` | `author_user_id → users` nullable | UNIQUE lower(slug); CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); no public V1 route until article revision lifecycle is approved |
| `article_categories` | — | UNIQUE index `lower(slug)` |
| `article_category_assignments` | `article_id → articles`, `category_id → article_categories` | PK (`article_id`, `category_id`) |
| `faq_items` | — | CHECK sort_order >= 0; draft source only; public FAQ is in SiteConfigurationRevision snapshot |
| `navigation_menus` | — | UNIQUE `code`; draft source only; public navigation is in SiteConfigurationRevision snapshot |
| `navigation_items` | `menu_id → navigation_menus`, `parent_id → navigation_items` nullable | CHECK sort_order >= 0; self-parent dilarang; siklus tree dicegah di service; draft source only |
| `media_assets` | `uploaded_by_user_id → users` nullable | Target additive `storage_object_version varchar(240) NULL` pins exact provider generation after completion verification; immutable once set. `storage_delete_reserved_at timestamptz NULL` is an irreversible asset-wide latch set atomically with Outbox reservation and blocks new associations/claims; `storage_delete_started_at timestamptz NULL` marks the irreversible boundary after a final serialized Legal Hold check and immediately before the first destructive provider request; `storage_deleted_at timestamptz NULL` is set only after exact-version absence is confirmed; all three remain on the retained non-deliverable tombstone. `public_delivery_blocked_at timestamptz NULL` is a delivery-revocation latch and `updated_at timestamptz NOT NULL` is the server-managed optimistic-concurrency version (these fields are not present on main); every scanner/visibility/latch mutation advances it; scanner sets the latch and updates `updated_at` atomically on scan downgrade when visibility is PUBLIC or a published revision association exists, CLEAN rescan never clears it, and owner-authorized MakeMediaPublic clears it/updates visibility + `updated_at` only after CLEAN + purpose/association checks. Public delivery requires CMS_CONTENT/CATALOG_CONTENT + CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` + published revision (Page/SiteConfiguration/TeamMemberProfile/TravelProduct); purpose/visibility matrix and controlled column-update boundaries enforced |
| `media_asset_upload_intents` | `media_asset_id,purpose → media_assets(id,purpose)`, optional typed `booking_id`, `refund_payout_attempt_id`, `expense_id`, target `payment_exception_return_payout_attempt_id`, and target `refund_payout_exception_id` (both additive migrations not yet in main), `created_by_user_id → users` | UNIQUE media_asset_id and (media_asset_id,purpose); status AUTHORIZED/UPLOADED/CLAIMED/EXPIRED/REVOKED/DELETING/DELETED; DELETING/DELETED hanya dari EXPIRED/REVOKED; delete_reserved_at wajib untuk DELETING/DELETED dan deleted_at wajib untuk DELETED; claim ditolak saat DELETING/DELETED atau MediaAsset.storage_deleted_at terisi; target-shape/status CHECKs memastikan target sesuai purpose; target `payment_exception_return_payout_attempt_id` dan `refund_payout_exception_id` memerlukan migration additive yang belum ada di main; `REFUND_PROOF` dapat menargetkan tepat satu RefundPayoutAttempt, PaymentExceptionReturnPayoutAttempt, atau RefundPayoutException; indexes status/expiry and purpose/status/uploaded; one-time financial claim; cleanup worker deletes only pinned exact object version, sets MediaAsset.storage_deleted_at after confirmation, retains metadata tombstone; no cleanup of CLAIMED Finance evidence; no CMS/Catalog financial target mixing |
| `gallery_albums` | — | UNIQUE lower(slug); CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); hanya menjadi sumber draft sampai snapshot publikasi galeri dipasang pada revision |
| `gallery_items` | `album_id → gallery_albums`, `media_asset_id → media_assets` | CHECK sort_order >= 0; index album/order; draft source only |
| `team_member_profiles` (target additive; belum ada di main) | `current_draft_revision_id`, `published_revision_id` → `team_member_profile_revisions` nullable | UNIQUE index `lower(slug)`; CHECK category_code allowlist GUIDE/ASSISTANT/PORTER/DOCUMENTER/ADMIN; CHECK status ACTIVE/INACTIVE/ARCHIVED; CHECK sort_order >= 0; composite owner/revision FKs; deferred pointer trigger validates owner and revision state at commit; ACTIVE requires published pointer; initial INACTIVE without published pointer must retain its DRAFT pointer; later INACTIVE retains published pointer; ARCHIVED is terminal and preserves existing pointers/history; no physical delete while referenced |
| `team_member_profile_revisions` (target additive; belum ada di main) | `team_member_profile_id → team_member_profiles`, `edited_by_user_id → users` nullable | CHECK revision_number > 0; CHECK publication_state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; UNIQUE (`team_member_profile_id`, `revision_number`), UNIQUE (`id`, `team_member_profile_id`); partial UNIQUE satu DRAFT per owner; PUBLISHED/SUPERSEDED require published_at; only DRAFT→PUBLISHED/DISCARDED and PUBLISHED→SUPERSEDED transitions; immutable content_snapshot object JSON follows Data Dictionary allowlist; deferred owner/pointer FK checks |
| `team_member_profile_revision_media` (target additive; belum ada di main) | `team_member_profile_revision_id → team_member_profile_revisions`, `media_asset_id → media_assets` | FK RESTRICT; UNIQUE (`team_member_profile_revision_id`, `media_asset_id`, `usage_role`); partial UNIQUE (`team_member_profile_revision_id`) WHERE usage_role='PORTRAIT'; CHECK usage_role IN (PORTRAIT,GALLERY_IMAGE) and sort_order >= 0; INSERT guard requires owner revision DRAFT, owner/revision scope match, and CMS_CONTENT purpose; association rows immutable after INSERT; publication gate locks MediaAsset rows in stable ID order and requires CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`, owner ACTIVE, and published pointer exactly equal to revision |
| `slug_redirects` | — | UNIQUE (`entity_type`, lower(`old_slug`)); target_path adalah nilai navigasi, bukan FK |

**Target additive Team Directory — aturan pointer dan revision:** `team_member_profiles.current_draft_revision_id` dan `published_revision_id` menggunakan composite FK ke `(team_member_profile_revisions.id, team_member_profile_id)` agar pointer tidak dapat menunjuk revision milik profil lain. Deferred constraint trigger memvalidasi state revision pada commit: draft pointer harus DRAFT, published pointer harus PUBLISHED, dan kedua pointer tidak boleh menunjuk row yang sama. ACTIVE wajib memiliki published pointer; profil INACTIVE baru boleh tanpa published pointer hanya jika masih memiliki draft awal; INACTIVE hasil unpublish mempertahankan published pointer. ARCHIVED terminal dan tidak menghapus revision/history. Revision memiliki `content_snapshot JSONB NOT NULL` berbentuk object; `displayName` wajib berupa string nonkosong; `ratingValue` dan `reviewCount` harus sama-sama null atau pasangan valid (rating 0–5 dan reviewCount integer >= 1); validasi nested specialties/credentials dan allowlist field dilakukan dengan schema aplikasi berversi. Revision identity/content tidak dapat diedit setelah INSERT; hanya transisi DRAFT→PUBLISHED/DISCARDED dan PUBLISHED→SUPERSEDED yang diizinkan. `published_at` wajib untuk PUBLISHED/SUPERSEDED.

**Target additive Team Directory — media association:** INSERT hanya untuk revision DRAFT milik aggregate yang sama dan MediaAsset purpose CMS_CONTENT; `usage_role` hanya PORTRAIT/GALLERY_IMAGE; maksimal satu PORTRAIT per revision melalui partial unique index. Association row immutable setelah INSERT (termasuk larangan UPDATE/DELETE); perubahan/detach membuat revision draft pengganti. Publish mengunci seluruh MediaAsset dalam urutan ID stabil, memvalidasi CLEAN + PUBLIC, dan memverifikasi owner ACTIVE serta published pointer tepat menunjuk revision pemilik association. FK menggunakan RESTRICT; tidak ada penghapusan MediaAsset/binary melalui endpoint profil.

### 4.3 Destination catalog

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `destinations` | — | UNIQUE lower(slug); CHECK status IN ('ACTIVE','INACTIVE','ARCHIVED') |
| `experience_categories` | — | UNIQUE lower(slug); CHECK status IN ('ACTIVE','INACTIVE','ARCHIVED') |
| `travel_products` | `current_draft_revision_id → travel_product_revisions`, `published_revision_id → travel_product_revisions` nullable | UNIQUE index `lower(slug)`; CHECK participation_type IN ('OPEN_TRIP','PRIVATE_TRIP'); CHECK status IN ('DRAFT','PUBLISHED','UNPUBLISHED'); DRAFT requires current_draft_revision_id and no published pointer; PUBLISHED/UNPUBLISHED require published_revision_id; deferred owner/revision trigger validates pointer states at commit; composite owner/revision FKs enforce same product; public API/Booking read published snapshot only |
| `travel_product_revisions` | `travel_product_id → travel_products`, `edited_by_user_id → users` nullable | UNIQUE (`travel_product_id`, `revision_number`), UNIQUE (`id`, `travel_product_id`); revision > 0; publication_state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; partial UNIQUE (`travel_product_id`) WHERE publication_state='DRAFT'; PUBLISHED/SUPERSEDED require published_at; only PUBLISHED→SUPERSEDED state transition is allowed after publish; immutable content snapshot; publish applies structured relations atomically |
| `product_destinations` | `travel_product_id → travel_products`, `destination_id → destinations` | PK (`travel_product_id`, `destination_id`) |
| `product_experiences` | `travel_product_id → travel_products`, `experience_category_id → experience_categories` | PK (`travel_product_id`, `experience_category_id`) |
| `product_media` | `travel_product_id → travel_products`, `media_asset_id → media_assets` | UNIQUE (`travel_product_id`, `media_asset_id`); partial UNIQUE (`travel_product_id`) WHERE usage_role='COVER'; CHECK role COVER/GALLERY dan `sort_order >= 0`; index (`travel_product_id`, `usage_role`, `sort_order`); hanya menjadi sumber pengeditan draft; media publik berasal dari TravelProductRevisionMedia |
| `itinerary_variants` | `travel_product_id → travel_products`; FK komposit (`price_package_id`, `travel_product_id`) → `price_packages(id, travel_product_id)` | UNIQUE (`id`, `travel_product_id`, `price_package_id`); duration_days > 0; reusable across Departure/Meeting Point options |
| `itinerary_days` | `itinerary_variant_id → itinerary_variants` | UNIQUE (`itinerary_variant_id`, `day_number`); day_number > 0 |
| `itinerary_items` | `itinerary_day_id → itinerary_days` | CHECK sort_order >= 0; index (`itinerary_day_id`, `sort_order`) |
| `product_facilities` | `travel_product_id → travel_products` | CHECK boolean NOT NULL |
| `product_requirements` | `travel_product_id → travel_products` | CHECK boolean NOT NULL |
| `product_safety_notices` | `travel_product_id → travel_products` | CHECK severity IN ('INFO','CAUTION','WARNING','CRITICAL') |

### 4.4 Pricing dan scheduling

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `price_packages` | `travel_product_id → travel_products` | UNIQUE (`travel_product_id`,`code`), UNIQUE (`id`,`travel_product_id`), UNIQUE (`id`,`currency`), UNIQUE (`id`,`travel_product_id`,`currency`); CHECK code IN ('A','B','C'); CHECK min_participants > 0; max >= min bila ada; base_amount >= 0; valid_until > valid_from bila keduanya terisi |
| `package_inclusions` | `price_package_id → price_packages` | CHECK sort_order >= 0; index (`price_package_id`, `is_active`, `sort_order`); content copied into Booking snapshot |
| `meeting_points` | — | UNIQUE `code`; latitude/longitude nullable as a pair; range checks; map_url/instructions optional |
| `package_meeting_point_prices` | `price_package_id → price_packages`, `meeting_point_id → meeting_points`; composite FK (`price_package_id`, `currency`) → `price_packages(id, currency)` | UNIQUE (`price_package_id`, `meeting_point_id`); row wajib sebagai eligibility paket+Meeting Point; amount NULL atau >= 0 dan bila terisi merupakan harga penuh override; NULL memakai base_amount; currency enforced by FK |
| `add_ons` | — | UNIQUE `code`; base_amount >= 0; tidak menyimpan stock, asset_unit, rental_period, handover, atau return |
| `product_add_ons` | `travel_product_id → travel_products`, `add_on_id → add_ons` | UNIQUE (`travel_product_id`, `add_on_id`); min_quantity >= 0; max >= min bila ada; price_override >= 0 bila terisi |
| `departures` | UNIQUE `departure_reference`; `travel_product_id → travel_products`; FK komposit package/product | UNIQUE departure_reference; UNIQUE (id, travel_product_id), UNIQUE (id, travel_product_id, price_package_id); CHECK status IN ('DRAFT','PUBLISHED','CANCELLED','ABORTED','COMPLETED'); `capacity_unit` IN ('PARTICIPANT','GROUP'); `ends_at > starts_at`; `booking_opens_at < booking_closes_at`; `booking_closes_at <= starts_at`; `capacity_total/allocated >= 0` dan allocated <= total; status FULL dan state booking-window diturunkan, bukan disimpan |
| `departure_meeting_points` | `departure_id → departures`, `meeting_point_id → meeting_points`, composite FK (`departure_id`, `travel_product_id`) → `departures`; composite FK (`price_package_id`, `travel_product_id`) → `price_packages`; composite FK (`price_package_id`, `meeting_point_id`) → `package_meeting_point_prices`; composite FK (`price_package_id`, `currency`) → `price_packages(id, currency)`; composite FK (`itinerary_variant_id`, `travel_product_id`, `price_package_id`) → `itinerary_variants` | UNIQUE (`departure_id`, `meeting_point_id`); hanya mapping Open Trip berbasis package; `price_package_id` wajib NOT NULL; variant boleh NULL selama konfigurasi dan wajib terisi sebelum Booking; Departure khusus Private Trip tidak membuat mapping ini; adjustment diterapkan satu kali |
| `departure_cancellation_events` | `departure_id → departures`, `cancelled_by_user_id → users` nullable | UNIQUE event_reference; UNIQUE departure_id; CHECK status IN ('OPEN','RESOLVED','CLOSED'); reason_category allowlist; actor/time consistent with operator cancellation |
| `departure_cancellation_resolutions` | `departure_cancellation_event_id → departure_cancellation_events`, `booking_id → bookings`, `target_departure_id → departures` nullable, `resolved_by_user_id → users` nullable | UNIQUE (departure_cancellation_event_id, booking_id), UNIQUE (id, booking_id); CHECK status IN ('PENDING','PROCESSING','COMPLETED','CANCELLED'); `customer_choice` nullable only while PENDING (awaiting Booker choice), then immutable FULL_REFUND/RESCHEDULE; PENDING has no target/resolution actor/time; FULL_REFUND has no target/schedule snapshot; RESCHEDULE requires target and target_schedule_snapshot; no_additional_charge=true; Booking grand_total/payment obligation unchanged |
| `capacity_allocations` | FK independen `booking_id → bookings(id)` dan `departure_id → departures(id)`; tidak ada composite FK ke `bookings(id, departure_id)` agar allocation RELEASED dapat mempertahankan Departure asal setelah reschedule | UNIQUE (`booking_id`, `allocation_sequence`); CHECK `allocation_sequence IN (1,2)` untuk alokasi awal + maksimal satu reschedule; partial UNIQUE `booking_id WHERE status='ACTIVE'`; capacity_units/participant_count > 0; participant_count adalah snapshot peserta saat alokasi dibuat; allocation ACTIVE wajib cocok dengan `bookings.departure_id` melalui transaction invariant + reconciliation; allocation RELEASED boleh menunjuk Departure historis; capacity_units tidak berubah otomatis saat peserta CANCELLED/FORFEITED dan hanya dapat disesuaikan melalui aksi Admin terotorisasi serta audit; status/released_at konsisten; index (`departure_id`, `status`) |

### 4.5 Booking dan Private Trip

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `bookers` | — | Legacy CHECK mengizinkan minimal satu email/phone yang tidak kosong; SG-001 deferred Booking guard mewajibkan keduanya untuk checkout V1; verifikasi channel tetap dimiliki application |
| `public_private_trip_request_access_grants` | `private_trip_request_id → private_trip_requests` | UNIQUE access_token_hash (`bytea`, digest HMAC biner 32-byte); hash-only capability; CHECK expires_at > created_at dan masa berlaku maksimum 180 hari; revoked_at nullable; partial UNIQUE satu grant aktif per Request; index (expires_at, revoked_at); dicabut saat Request CLOSED/CONVERTED; ON DELETE RESTRICT |
| `private_trip_requests` | `booker_id → bookers`, `travel_product_id → travel_products`, `reviewed_by_user_id → users` nullable | UNIQUE (`id`, `travel_product_id`); status allowlist SUBMITTED/UNDER_REVIEW/OFFERED/CONVERTED/CANCELLED/CLOSED; participant_count > 0; end_date >= start_date bila end_date ada; requirements default '{}'::jsonb; Request tidak mengalokasikan kapasitas |
| `private_trip_offers` | composite FK (`private_trip_request_id`, `travel_product_id`) → `private_trip_requests(id, travel_product_id)`, `meeting_point_id → meeting_points` nullable, `created_by_user_id → users` nullable | UNIQUE offer_code; UNIQUE (`private_trip_request_id`, `revision_number`); UNIQUE (`id`, `travel_product_id`, `currency`); UNIQUE (`id`, `meeting_point_id`); UNIQUE (`id`, `participant_count`); UNIQUE (`id`, `travel_product_id`, `currency`, `grand_total`); partial UNIQUE private_trip_request_id WHERE status='ACCEPTED'; status allowlist DRAFT/SENT/ACCEPTED/DECLINED/EXPIRED/SUPERSEDED/WITHDRAWN; participant_count > 0; revision > 0; valid_until > created_at; proposed_start_at/proposed_end_at harus sama-sama NULL atau terisi dan end > start; Meeting Point reference+snapshot harus sama-sama NULL/terisi pada draft; SENT/ACCEPTED wajib punya schedule, Meeting Point, dan itinerary (CHECK); accepted_at terisi iff ACCEPTED; snapshot and offer lines immutable setelah SENT; subtotal = SUM(lines) di transaksi; money >= 0; discount_total <= subtotal; grand_total = subtotal - discount_total |
| `private_trip_offer_lines` | `private_trip_offer_id → private_trip_offers` | CHECK `line_category IN ('TRIP_SERVICE','TRANSPORT','LODGING')`; quantity > 0; unit_amount/line_total >= 0; CHECK `line_total = ROUND(quantity * unit_amount, 2)`; sort_order >= 0; subtotal SUM(lines) reconciled in transaction; validasi use case memastikan TRANSPORT hanya komponen quotation Private Trip (bukan rental mandiri), sedangkan LODGING hanya untuk quotation Private Trip Camping |
| `bookings` | `booker_id → bookers`; SG-001 `checkout_intake_version`, `data_attested_by_booker`, `data_attested_at`, `attestation_text_version`; FK komposit departure/product; composite FK (`price_package_id`,`travel_product_id`,`currency`) → `price_packages`; composite FK (`private_trip_offer_id`,`travel_product_id`,`currency`,`grand_total`) → `private_trip_offers(id,travel_product_id,currency,grand_total)`; composite FK (`private_trip_offer_id`,`participant_count`) → `private_trip_offers(id,participant_count)`; composite FK (`private_trip_offer_id`,`meeting_point_id`) → `private_trip_offers(id, meeting_point_id)`; `meeting_point_id → meeting_points` | UNIQUE booking_reference; UNIQUE target (id, travel_product_id, currency, grand_total); partial UNIQUE private_trip_offer_id IS NOT NULL; CHECK status IN ('PENDING_PAYMENT','CONFIRMED','CANCELLED','EXPIRED','COMPLETED'); OPEN_TRIP requires package/no offer; PRIVATE_TRIP requires offer/no package; Offer conversion must match participant_count, product, currency, total, and Meeting Point |
| `public_booking_access_grants` | `booking_id → bookings` | UNIQUE `booking_id` dan `access_token_hash` (`bytea`, digest HMAC biner 32-byte); hash-only bearer capability (token mentah tidak disimpan); `expires_at > created_at`; `revoked_at` dan `last_used_at` nullable; satu grant per Booking; expiry diperbarui secara terkontrol saat reschedule; ON DELETE RESTRICT; migration additive belum ada di main |
| `booking_participants` | `booking_id → bookings`; `checkout_participant_slot_id → checkout_participant_slots` nullable legacy | UNIQUE participant_reference, UNIQUE checkout_participant_slot_id, UNIQUE(id,booking_id); V1 CHECK requires NIK ciphertext, phone, DOB, MALE/FEMALE gender, registered address ciphertext `registered_address_ciphertext` (typed address, not a KTP file); legacy `ktp_address_ciphertext` is a forward-only rename/mapping source, hiking/SIMAKSI code, emergency name/relationship/phone, and slot ID. Target status allowlist ACTIVE/CANCELLED/FORFEITED; migration additive required because main currently only allows ACTIVE. Legacy version 0 remains nullable. `registered_address_ciphertext` is the canonical target for NUN V1 registered address; legacy `ktp_address_ciphertext` must be renamed/mapped through a forward-only migration with ciphertext preservation. Generic `identity_document_type` and `identity_issuing_country_code` remain separate future Core refinements, not columns on main; no nationality/region or participant attestation fields. |
| `public_checkout_contexts` | `departure_id → departures` nullable; `private_trip_offer_id → private_trip_offers` nullable; `booking_id → bookings` nullable | UNIQUE context_token_hash, UNIQUE booking_id; CHECK typed target XOR; status/count/expiry/completion checks; context identity/target/count/token/absolute expiry immutable; completed status/Booking binding/completed_at immutable; deferred completion trigger validates matching V1 Booking, COMPLETED status/server completed_at, and exact participant slot count; no upload or evidence claim is required |
| `checkout_participant_slots` | `checkout_context_id → public_checkout_contexts` | UNIQUE(checkout_context_id,slot_number), UNIQUE(id,checkout_context_id); slot rows immutable; composite child FK prevents cross-context participant-slot binding |
| `temporary_restricted_uploads` | Legacy dari rancangan upload KTP; tidak digunakan pada NUN V1 | Hapus tabel dan constraint terkait melalui migration additive sebelum runtime checkout; jangan membuat upload intent atau claim KTP |
| `booking_add_ons` | `booking_id → bookings`, `add_on_id → add_ons` | quantity > 0; amount/line_total >= 0; currency konsisten dengan snapshot melalui transaksi |
| `booking_price_snapshots` | composite FK (`booking_id`,`currency`,`grand_total`) → `bookings(id,currency,grand_total)` | UNIQUE booking_id; totals >= 0; snapshot_data NOT NULL JSONB; immutable setelah Booking resmi dibuat |
| `booking_price_snapshot_lines` | `price_snapshot_id → booking_price_snapshots` | quantity > 0; amount/line_total >= 0; source_reference_id nullable untuk custom line |
| `booking_refund_policy_snapshots` | `booking_id → bookings`, `refund_policy_id → refund_policies` nullable | UNIQUE booking_id; rules_snapshot wajib merepresentasikan policy yang disetujui atau eksplisit NONE |
| `booking_status_history` | `booking_id → bookings`, `changed_by_user_id → users` nullable | append-only; index (`booking_id`, `created_at`) |
| `booking_cancellation_requests` | `booking_id → bookings`, optional `participant_id` → `booking_participants` dengan composite FK `(participant_id, booking_id)`; requester/reviewer → users nullable | CHECK scope BOOKING/PARTICIPANT; scope PARTICIPANT mewajibkan participant_id dan scope BOOKING mewajibkan participant_id NULL; partial UNIQUE `booking_cancellation_requests_active_booking_uq` untuk satu request BOOKING aktif per Booking dan `booking_cancellation_requests_active_participant_uq` untuk satu request PARTICIPANT aktif per peserta; status allowlist; policy snapshot immutable setelah keputusan; Booking lock menolak request aktif lintas-scope yang tumpang tindih |
| `idempotency_records` | — | UNIQUE (`scope`, `idempotency_key`); scope/key/hash nonempty; index expires_at bila retention memiliki expiry |

### 4.6 Payment, refund, dan finance

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `payment_exceptions` | `booking_id → bookings` nullable, `payment_obligation_id → payment_obligations` nullable, `payment_instruction_id → payment_instructions` nullable | UNIQUE (`provider_code`, `provider_event_reference`); unique provider reference bila tersedia; CHECK `received_amount > 0`; hanya receipt dari provider tepercaya/rekonsiliasi Admin; tidak membuat PaymentTransaction otomatis |
| `payment_exception_applications` | FK komposit `payment_exception_id → payment_exceptions`, `payment_transaction_id → payment_transactions`, `created_by_user_id → users` | UNIQUE (`payment_exception_id`, `payment_transaction_id`); CHECK `applied_amount > 0`; total aplikasi per exception tidak melebihi received_amount; total aplikasi per transaksi harus sama dengan amount transaksi; immutable |
| `payment_exception_resolutions` | `payment_exception_id → payment_exceptions`, `payout_attempt_id → payment_exception_return_payout_attempts` nullable (required for RETURN_FUNDS), `proof_media_asset_id → media_assets` nullable (required for RETURN_FUNDS), `resolved_by_user_id → users` | Append-only; currency diwarisi dari PaymentException. RETURN_FUNDS hanya dibuat/finalized setelah attempt sukses dan wajib resolved_amount > 0, payout_attempt_id, payout_reference, proof_media_asset_id, reason, actor, dan resolved_at; CLOSE_DUPLICATE/CLOSE_INVALID wajib resolved_amount = 0 serta payout_attempt_id/payout_reference/proof_media_asset_id NULL dan tidak membawa nominal cash-out; CHECK menegakkan bentuk per resolution_code; total aplikasi + RETURN_FUNDS tidak melebihi received_amount; hanya RETURN_FUNDS menjadi typed reconciliation source |
| `payment_exception_return_payout_attempts` (additive) | `payment_exception_id → payment_exceptions`, `successful_resolution_id → payment_exception_resolutions` nullable, actor → users nullable | Append-only attempt identity; status PENDING/UNKNOWN/SUCCEEDED/FAILED, amount/currency/reference immutable; PENDING → UNKNOWN hanya melalui aksi Admin berizin dengan fresh step-up, reason, Idempotency-Key saat hasil eksternal belum pasti; UNKNOWN menahan retry dan hanya dapat difinalisasi SUCCEEDED/FAILED setelah verifikasi bank/provider; PENDING/UNKNOWN/FAILED bukan cash-out; SUCCEEDED wajib link satu-ke-satu ke RETURN_FUNDS resolution melalui FK attempt_id pada resolution dan successful_resolution_id pada attempt; amount/currency/reference/proof harus cocok; retry memakai attempt_number baru hanya setelah FAILED; satu resolution hanya boleh dipasangkan dengan satu attempt sukses |
| `payment_obligations` | `booking_id → bookings` | UNIQUE booking_id, UNIQUE obligation_code, UNIQUE (id, booking_id, currency); amount_due > 0 dan merupakan gross Booking snapshot; FULL = 100%; DEPOSIT_AND_BALANCE deposit_amount = ROUND(amount_due * 0.50, 2) (target invariant; current main constraint is still >= 50% and must be replaced additively); collectibleBalance = SUM(remainingAmount) peserta ACTIVE; BALANCE sama dengan collectibleBalance; CHECK status IN ('UNPAID','PARTIALLY_PAID','PAID'); OVERDUE derived, not stored |
| `payment_instructions` | `payment_obligation_id → payment_obligations` | Target additive provider fields: `provider_code`, unique `(provider_code,provider_order_reference)`, `payment_method`, allowlisted immutable `instruction_snapshot` JSONB, `provider_expires_at`; NUN V1 requires MIDTRANS provider fields; snapshot excludes credentials/raw payload/PII; CHECK status IN ('ACTIVE','SUPERSEDED','REVOKED'); amount_expected > 0; payment_stage IN ('FULL','DEPOSIT','BALANCE'); active instruction uniqueness per obligation/stage |
| `payment_submissions` | `payment_obligation_id → payment_obligations`, `proof_media_asset_id → media_assets` nullable | generic manual-payment extension; tidak digunakan NUN V1 Midtrans; CHECK status IN ('PENDING_VERIFICATION','ACCEPTED','REJECTED','WITHDRAWN'); submitted_amount > 0; payment_stage IN ('FULL','DEPOSIT','BALANCE') |
| `payment_verifications` | `payment_submission_id → payment_submissions`, `verified_by_user_id → users` | generic manual-payment extension; tidak digunakan NUN V1 Midtrans; UNIQUE `payment_submission_id`; decision IN ('ACCEPTED','REJECTED') |
| `payment_allocation_adjustments` | FK komposit `(allocation_id, payment_transaction_id, booking_id, booking_participant_id, currency)` → tuple identitas `payment_transaction_participant_allocations`; FK `created_by_user_id → users`; `adjustment_batch_id` dan `source_reference varchar(180) NOT NULL` wajib; UNIQUE (`adjustment_batch_id`, `allocation_id`); CHECK `amount_delta <> 0` | Ledger append-only untuk batch reallocation zero-sum; deferred constraint trigger memastikan minimal dua peserta berbeda, satu Booking/transaksi, dan `SUM(amount_delta) = 0` per batch; setiap row harus mengacu ke allocation peserta yang sama, saldo alokasi peserta tidak negatif, net allocation tidak boleh lebih kecil daripada source_amount Refund aktif yang sudah dikomitmenkan, dan total alokasi setelah adjustment tetap sama dengan nominal transaksi sumber; wajib alasan, aktor, permission, step-up, idempotency, dan audit |
| `payment_transactions` | UNIQUE `transaction_reference`; `payment_obligation_id → payment_obligations`, `payment_instruction_id → payment_instructions` target additive, `payment_submission_id → payment_submissions` nullable generic extension; `recorded_by_user_id → users` nullable | Target additive `provider_code` + unique `(provider_code,provider_reference)`; unique `payment_instruction_id` when present; UNIQUE payment_submission_id only for manual extension; UNIQUE (payment_obligation_id, payment_stage); UNIQUE (`id`, `payment_obligation_id`, `currency`); composite FK obligation/currency and instruction/obligation/stage; amount > 0; NUN V1 recognizes only verified Midtrans provider events without PaymentSubmission/PaymentVerification; mismatch masuk exception/review |
| `payment_transaction_participant_allocations` | FK komposit `payment_transaction_id → payment_transactions`, `booking_id → bookings`, `(booking_participant_id, booking_id) → booking_participants(id, booking_id)`; CHECK `allocated_amount >= 0`; UNIQUE (`payment_transaction_id`, `booking_participant_id`); UNIQUE (`id`, `payment_transaction_id`, `booking_id`, `booking_participant_id`, `currency`); `allocation_algorithm` dan `allocation_version` wajib | Ledger immutable alokasi nominal internal per peserta untuk satu transaksi provider agregat. Jumlah seluruh alokasi harus sama persis dengan nominal transaksi sumber; tidak membuat transaksi provider individual. Koreksi melalui adjustment append-only dengan otorisasi, alasan, dan audit. Identitas tuple allocation harus tersedia agar FK adjustment memastikan peserta/Booking/transaksi/currency cocok persis dengan sumber. |
| `refund_payment_transaction_sources` | FK komposit `refund_id → refunds`, `payment_transaction_id → payment_transactions`, keduanya dengan `currency` yang sama | UNIQUE (`refund_id`, `payment_transaction_id`); CHECK `source_amount > 0`; immutable; deferred validation memastikan transaksi memiliki allocation peserta yang sama; SUM(source_amount) per Refund = requested_amount saat REQUESTED; source_amount per allocation tidak melebihi refundable net share setelah reservation Refund aktif lain; total reservation REQUESTED/APPROVED/PROCESSING/PAID tidak melebihi net allocation maupun paid-share peserta; adjustment tidak boleh mengurangi backing di bawah reservation aktif |
| `refund_policy_calculation_snapshots` (additive) | `refund_policy_id` + `refund_policy_version` → `refund_policies`; `(booking_participant_id, booking_id)` → `booking_participants`; `(departure_id, booking_id)` → `departures`; UNIQUE `(id, booking_participant_id, booking_id, currency)`; CHECK days >= 0, percentage 0..100, paid_share_amount >= 0, eligible_amount >= 0 and <= paid_share_amount; `days_before_departure` = selisih DATE departure/cancellation setelah konversi ke `policy_timezone`; `eligible_amount = ROUND(paid_share_amount * refund_percentage / 100, 2)` dengan PostgreSQL NUMERIC rounding; immutable backend calculation evidence |
| `refunds` | composite FK (`refund_policy_snapshot_id`, `booking_participant_id`, `booking_id`, `currency`) → `refund_policy_calculation_snapshots` (`id`, `booking_participant_id`, `booking_id`, `currency`); composite FK (`payment_obligation_id`, `booking_id`, `currency`) → `payment_obligations`; composite FK (`booking_participant_id`, `booking_id`) → `booking_participants`; `payment_transaction_id` tunggal nullable untuk kompatibilitas legacy; sumber canonical baru melalui `refund_payment_transaction_sources`; composite FK (`booking_cancellation_request_id`, `booking_id`) → `booking_cancellation_requests` nullable; composite FK (`departure_cancellation_resolution_id`, `booking_id`) → `departure_cancellation_resolutions` nullable; actors → users | UNIQUE (id, currency); requested_amount > 0 dan dihitung server dari immutable policy calculation snapshot + paid-share; snapshot menyimpan policy version, departure date, cancellation effective timestamp, days-before-departure, percentage, paid-share basis, dan eligible amount; approved_amount NULL atau sama persis dengan requested_amount; CHECK status IN ('REQUESTED','APPROVED','REJECTED','PROCESSING','PAID','CANCELLED'); APPROVED mewajibkan approved_amount = requested_amount; Admin hanya approve/reject dan tidak dapat mengurangi nominal eligible secara discretionary; nilai Refund dapat 50% dari paid-share hanya karena policy snapshot; satu Refund hanya memiliki satu RefundPayout sukses dengan amount sama persis dengan approved_amount; target UNIQUE (refund_id) mencegah payout kedua; cancellation sources mutually exclusive |
| `refund_payouts` | `refund_id → refunds`, `proof_media_asset_id → media_assets`, `recorded_by_user_id → users` nullable | UNIQUE (`refund_id`), UNIQUE (`refund_id`, `payout_sequence`), UNIQUE (`id`, `refund_id`, `currency`), UNIQUE (`payout_reference`); composite FK (`refund_id`, `currency`) → refunds; amount > 0; payout_reference dan proof_media_asset_id NOT NULL; hanya satu payout sukses per Refund; percobaan gagal tetap berada di refund_payout_attempts; immutable |
| `refund_payout_attempts` | `refund_id → refunds`, `initiated_by_user_id → users` nullable, `payout_id → refund_payouts` nullable | UNIQUE (refund_id, attempt_number), UNIQUE payout_id, partial UNIQUE (refund_id) WHERE status IN ('PENDING','UNKNOWN'); CHECK status IN ('PENDING','UNKNOWN','SUCCEEDED','FAILED','EXTERNAL_DUPLICATE'); SUCCEEDED mewajibkan payout_id; EXTERNAL_DUPLICATE wajib ditautkan ke RefundPayoutException dan tidak memiliki payout_id; FAILED mewajibkan detail kegagalan; identitas attempt immutable; finalisasi satu kali dari PENDING→UNKNOWN/SUCCEEDED/FAILED atau UNKNOWN→SUCCEEDED/FAILED/EXTERNAL_DUPLICATE setelah verifikasi eksternal; partial UNIQUE satu attempt aktif PENDING/UNKNOWN per Refund; UNKNOWN menahan retry; percobaan FAILED bukan fakta uang keluar |
| `refund_payout_exceptions` (additive) | `refund_id → refunds`, `payout_attempt_id → refund_payout_attempts`, `proof_media_asset_id → media_assets`, actors → users | UNIQUE (`payout_attempt_id`), UNIQUE (`external_provider`, `settlement_account_reference`, `external_transfer_reference`), composite FK attempt/refund/currency; CHECK amount > 0; PENDING_REVIEW→VERIFIED/REJECTED satu kali; proof/verifier/verified_at nullable hanya saat PENDING_REVIEW; VERIFIED mensyaratkan satu RefundPayout canonical telah ada, bukti REFUND_PROOF, external reference, transferred_at, verifier, dan reason; VERIFIED adalah typed exceptional cash-out source terpisah, bukan RefundPayout kedua; REJECTED bukan cash fact; append-only |
| `refund_payout_attempts` | `refund_id → refunds`, `initiated_by_user_id → users` nullable, `payout_id → refund_payouts` nullable | UNIQUE (refund_id, attempt_number), UNIQUE payout_id, partial UNIQUE (refund_id) WHERE status IN ('PENDING','UNKNOWN'); CHECK status IN ('PENDING','UNKNOWN','SUCCEEDED','FAILED','EXTERNAL_DUPLICATE'); SUCCEEDED mewajibkan payout_id; EXTERNAL_DUPLICATE wajib ditautkan ke RefundPayoutException dan tidak memiliki payout_id; FAILED mewajibkan detail kegagalan; identitas attempt immutable; finalisasi satu kali dari PENDING→UNKNOWN/SUCCEEDED/FAILED atau UNKNOWN→SUCCEEDED/FAILED/EXTERNAL_DUPLICATE setelah verifikasi eksternal; partial UNIQUE satu attempt aktif PENDING/UNKNOWN per Refund; UNKNOWN menahan retry; percobaan FAILED bukan fakta uang keluar | — | UNIQUE (code, version); version > 0; CHECK status IN ('DRAFT','ACTIVE','RETIRED'); valid effective period; one active version per code |
| `refund_policy_rules` | `refund_policy_id → refund_policies` | max_days >= min_days bila terisi; refund_percentage 0..100; fixed_deduction >= 0; rentang overlap divalidasi saat aktivasi policy dalam transaksi |
| `expense_categories` | — | UNIQUE code |
| `expenses` | `expense_category_id → expense_categories`, `attachment_media_asset_id → media_assets` nullable, `created_by_user_id/voided_by_user_id → users` nullable/conditional | amount > 0; CHECK status IN ('RECORDED','VOIDED'); RECORDED requires void metadata NULL; VOIDED requires voided_at/by/reason; one-way transition guarded transactionally; core expense facts and void metadata immutable; AuditEvent in same transaction |
| `finance_adjustments` | `created_by_user_id → users`, `reversal_of_adjustment_id → finance_adjustments` nullable, `idempotency_record_id → idempotency_records` NOT NULL | amount <> 0 signed; mandatory idempotency for every Admin create/reversal; no V1 system-import exemption; UNIQUE partial reversal_of_adjustment_id; reversal exact negative/same currency/reference enforced by transaction/constraint guard; reversal locks original row before eligibility check; append-only; reference_type/reference_id validated non-FK context pointer; reporting-only and excluded from cash/source metrics |
| `reconciliation_reversals` (target additive) | `id uuid`, `reconciliation_record_id uuid`, `reversed_amount numeric(14,2)`, `reason text`, `evidence_reference varchar(500)`, `reversed_by_user_id uuid`, `created_at timestamptz`, `idempotency_record_id uuid` | satu full reversal per original match; nominal persis sama dengan original; reason/evidence/actor/idempotency wajib | FK original match/user/idempotency; UNIQUE(reconciliation_record_id); CHECK reversed_amount > 0; append-only; original match tetap ada; reversal mengurangi net source ceiling tetapi tidak melepas statement-line identity; source/original lock + AuditEvent atomik |
| `finance_report_export_jobs` | `requested_by_user_id → users`, `idempotency_record_id → idempotency_records`, no direct tenant FK; `tenant_scope_snapshot` stores validated immutable installation/tenant scope | requester and immutable scope/filter/metric snapshots/idempotency/created_at/expires_at required; UNIQUE idempotency_record_id; partial UNIQUE storage_key WHERE storage_key IS NOT NULL; status QUEUED/RUNNING/SUCCEEDED/FAILED/EXPIRED; attempt_count >= 0; lease owner/token/until only while RUNNING; data_as_of/row_count/storage/checksum only on SUCCEEDED; failure_code only on FAILED; private encrypted storage_key only; no URL persisted; lease fencing prevents stale worker publish; bounded retry via next_attempt_at; requester-only access with current permission/scope recheck; expiry checked atomically; cleanup idempotent |
| `reconciliation_records` (additive refinement; main baseline currently binds PaymentTransaction only) | `id uuid`, `source_type varchar(32)`, four typed nullable source FKs, `statement_provider varchar(80)`, `settlement_account_reference varchar(180)`, `statement_line_reference varchar(180)`, `reconciled_amount numeric(14,2)`, `currency char(3)`, `reconciled_at timestamptz`, `reference_note text`, `creation_channel varchar(20)`, `import_batch_reference varchar(180)`, `import_row_reference varchar(180)`, `import_payload_hash varchar(64) SHA-256 hex`, `created_by_workload_id varchar(120)`, `reconciled_by_user_id uuid`, `created_at timestamptz`, `idempotency_record_id uuid` | tepat satu typed source FK; `creation_channel` ADMIN atau SYSTEM_IMPORT. ADMIN: user actor + non-empty reference_note, seluruh import fields NULL. SYSTEM_IMPORT: user actor/reference_note NULL, seluruh import fields + workload identity wajib. Idempotency wajib untuk kedua channel. Import hanya internal workload command, tidak tersedia untuk HTTP/Admin. | CHECK source_type/FK pairing dan channel-specific nullability; PAYMENT_EXCEPTION_RETURN hanya RETURN_FUNDS finalized; REFUND_PAYOUT_EXCEPTION hanya VERIFIED; UNIQUE(statement_provider, settlement_account_reference, statement_line_reference) permanen; amount > 0; currency equals source; append-only; source ceiling dihitung dari net unreversed matches di bawah source-row lock; tidak mengubah source/cash |

### 4.7 Operations, notifications, audit

| `departure_history_records` | `departure_id → departures`, `trip_execution_id → trip_executions` nullable, `captured_by_user_id → users` nullable | UNIQUE (departure_id, revision_number); snapshot immutable; koreksi sebagai revisi append-only |
| `departure_history_participants` | `departure_history_record_id → departure_history_records`, `participant_id → booking_participants` nullable ON DELETE SET NULL | UNIQUE (departure_history_record_id, participant_reference_snapshot); `was_present`, `actually_departed`, dan `attendance_recorded_at` tetap menjadi kolom kompatibilitas nullable pada schema fisik dan tidak diisi pada V1; tidak ada nama/NIK/isi dokumen yang disimpan |
| `data_retention_policies` | `approved_by_user_id → users` nullable | Baseline `main`: UNIQUE (data_category, policy_version); target additive UNIQUE (id,data_category,policy_version); retain legacy `retention_days` during transition and add canonical `retention_duration_value` + `retention_duration_unit` (DAY/MONTH/YEAR); legacy `retention_days >= 0` when populated; target canonical duration value > 0 and unit IN (DAY,MONTH,YEAR); positive value/unit allowlist; exactly one canonical duration after backfill; partial UNIQUE ACTIVE per category; status IN (DRAFT,ACTIVE,RETIRED); ACTIVE requires duration+basis+approver; no destructive worker before activation |

| `retention_subjects` (target additive; belum ada di `main`) | `id` PK; `subject_type`; `participant_id → booking_participants(id)` nullable; `booking_id → bookings(id)` nullable; `media_asset_id → media_assets(id)` nullable [target additive]; `created_at`; `source_detached_at` nullable | Typed source FK; tepat satu FK aktif sesuai PARTICIPANT/BOOKING/MEDIA_ASSET; seluruh pointer NULL hanya setelah source_detached_at NOT NULL; source FK ON DELETE RESTRICT; partial UNIQUE untuk pointer aktif; tidak ada PII copy |
| `retention_assignments` (target additive; belum ada di `main`) | `retention_subject_id → retention_subjects(id)`; composite `(policy_id,data_category,policy_version) → data_retention_policies(id,data_category,policy_version)` | UNIQUE (retention_subject_id,data_category,policy_version); snapshot immutable policy_version/basis/action/duration_value+unit/start/due; calendar MONTH/YEAR arithmetic (not fixed 30/365-day conversion); CHECK due_at >= retention_started_at; status PENDING/PROCESSING/RETRY/ON_HOLD/PROPAGATION_PENDING/COMPLETED/WAIVED; PROCESSING requires lease_owner+lease_until; propagation_target_count/completed_count >= 0 and completed <= target; worker-claim index (status,due_at,next_attempt_at); attempt/error metadata non-PII |

**Baseline reconciliation:** Prisma `main` belum memiliki model `RetentionSubject` atau `RetentionAssignment`. `LegalHoldSubject` yang ada masih menyimpan `subject_type` dan `subject_id` tanpa FK domain langsung. `DataRetentionPolicy` sudah ada tetapi UNIQUE-nya hanya `(data_category,policy_version)`; FK assignment membutuhkan UNIQUE additive `(id,data_category,policy_version)`. Karena itu seluruh registry/assignment, MediaAsset typed pointer, direct LegalHoldSubject FK, dan composite unique tambahan adalah target migration, bukan schema aktif. Migration harus preflight dan memetakan legacy LegalHoldSubject secara deterministik; unresolved rows dikarantina/no-action dan worker destructive tidak boleh diaktifkan sampai disposition aman.

**NUN V1 retention requirement:** operational participant trip data has a minimum retention of 12 calendar months after trip completion (`12 MONTH`). It is a minimum retention floor, not an automatic deletion instruction at the anniversary. Erasure requests require category-level review, Legal Hold and audit/financial dependency checks. A Booking closed without a completed trip must use a separately defined lifecycle start event and remain no-action until mapped.

**Keputusan desain dan migration gate:** registry `retention_subjects` memakai typed FK Booking/Participant dan target additive MediaAsset. Constraint sumber: (1) PARTICIPANT + hanya participant_id NOT NULL; (2) BOOKING + hanya booking_id NOT NULL; (3) MEDIA_ASSET + hanya media_asset_id NOT NULL; masing-masing mensyaratkan source_detached_at NULL; atau seluruh pointer NULL hanya setelah source_detached_at NOT NULL. Assignment dibuat trusted lifecycle service dan mengikat policy melalui FK komposit yang menjamin category/version cocok; tambahkan UNIQUE `(id,data_category,policy_version)` pada `data_retention_policies`. Legal Hold mengikat retention_subject_id dengan FK langsung. DELETE/ANONYMIZE melepaskan typed source pointer hanya setelah tindakan sumber sukses; ARCHIVE baru melepaskan pointer setelah archive target tersimpan dan diverifikasi; ketiganya mempertahankan tombstone non-PII; setiap target object storage/search/cache/archive memperoleh satu OutboxMessage dengan deduplication key assignment+target dan opaque reference tanpa PII; assignment menyimpan propagation_target_count/completed_count; consumer recheck Legal Hold sebelum tiap target; hold menahan target Outbox yang belum diproses pada RETRY_WAIT dan assignment ON_HOLD; COMPLETED hanya jika seluruh target PROCESSED dan kedua count sama. Backfill hanya bila source event/start date dan policy approved tersedia; data tanpa provenance masuk quarantine/no-action. Preflight memeriksa orphan, duplicate assignment, policy category/version mismatch, hold linkage, due calculation, serta FK/index lock impact.

**Batas policy:** policy DRAFT boleh tanpa duration; policy ACTIVE wajib memiliki duration dan approver. NUN/legal owner tetap menyetujui durasi, dasar hukum, kategori, dan pengecualian; engineering tidak menetapkan nilai legal.

**OPEN — ENGINEERING / Finance-owned media retention:** `REFUND_PROOF` dan `EXPENSE_ATTACHMENT` tidak boleh memperoleh due date dari waktu upload. Retention start harus berasal dari trusted Payment/Finance source-lifecycle eligibility setelah retention policy sumber disetujui. Migration wajib menyelesaikan representasi detachment/archive/tombstone untuk FK bukti yang wajib pada RefundPayout, RefundPayoutException, dan PaymentExceptionResolution, tanpa mengubah atau menghapus fakta sumber. Missing source policy/event atau unresolved FK disposition berarti no-action/quarantine; destructive MediaAsset worker tidak boleh aktif untuk bukti Finance sampai constraint, source lifecycle, Legal Hold, dan per-target propagation dibuktikan.

| `restricted_evidence_records` | `participant_id → booking_participants` nullable, `booking_id → bookings` nullable, `retention_policy_id → data_retention_policies` nullable, `created_by_user_id → users` nullable; composite `(participant_id,booking_id) → booking_participants(id,booking_id)` | Tidak ada KTP_FRONT atau foto KTP pada NUN V1; constraint KTP-specific dari rancangan lama dihapus melalui migration additive. RestrictedEvidence generik hanya digunakan bila policy instalasi lain memerlukannya. |
| `legal_hold_cases` | `opened_by_user_id → users`, `closed_by_user_id → users` nullable | UNIQUE case_reference; CHECK status IN ('OPEN','CLOSED'); reason/authority and actors recorded; OPEN holds only linked subjects |
| `legal_hold_subjects` (target additive replacement; baseline `main` masih polymorphic `subject_type` + `subject_id`) | `legal_hold_case_id → legal_hold_cases`; `retention_subject_id → retention_subjects(id)` | NOT NULL typed FK ON DELETE RESTRICT; UNIQUE (legal_hold_case_id, retention_subject_id); index retention_subject_id; tidak memakai polymorphic subject_type/subject_id |

| Tabel | FK | PK / UNIQUE / CHECK penting |
|---|---|---|
| `trip_executions` | `departure_id → departures` | UNIQUE departure_id; CHECK status IN ('IN_PROGRESS','COMPLETED','ABORTED'); `started_at` wajib NOT NULL; `completed_at >= started_at`; hanya dibuat ketika Departure benar-benar dimulai |
| `operational_checklists` | — | CHECK scope IN ('ON_TRIP','POST_TRIP'); enforced by `operational_checklists_scope_v1_ck`; legacy/unknown scope causes migration preflight failure |
| `checklist_items` | `operational_checklist_id → operational_checklists` | sort_order >= 0; index (checklist_id, sort_order) |
| `checklist_records` | `trip_execution_id → trip_executions`, `checklist_item_id → checklist_items`, `completed_by_user_id → users` nullable | UNIQUE (trip_execution_id, checklist_item_id); CHECK status IN ('PENDING','COMPLETED','SKIPPED'); SKIPPED requires notes; template/item snapshots preserve history |
| `crew_profiles` | — | CHECK status IN ('ACTIVE','INACTIVE','ARCHIVED'); not a login account; private contact access restricted |
| `departure_crew_roster_entries` | `departure_id → departures`, `crew_profile_id → crew_profiles`, `created_by_user_id/updated_by_user_id → users` (semua FK RESTRICT) | Proposed SG-004 current roster: `role_label varchar(80) NOT NULL`, optional notes; CHECK `length(btrim(role_label)) > 0`; unique expression index `(departure_id, crew_profile_id, lower(btrim(role_label)))` wajib untuk menolak duplikasi setelah normalisasi; `version integer NOT NULL DEFAULT 1` dengan CHECK `version > 0`; wajib untuk optimistic concurrency karena API update mensyaratkan `expectedVersion`; no role catalogue, confirmation state, overlap/buffer trigger, or TripExecution handoff |
| `crew_assignments` | `trip_execution_id → trip_executions`, `crew_profile_id → crew_profiles` | Execution-bound actual fact only; no planned source link; existing assignment_role/notes retained |
| `operational_notes` | `trip_execution_id → trip_executions`, `created_by_user_id → users` nullable | index (execution_id, created_at); akses terbatas |
| `outbox_messages` | — | UNIQUE `deduplication_key`; `event_version > 0`; `attempt_count >= 0`; CHECK status IN ('PENDING','PROCESSING','RETRY_WAIT','PROCESSED','DEAD_LETTER'); partial index worker pada state siap + `available_at`; PROCESSING mewajibkan lease; `lease_owner/lease_until` harus terisi bersama; PROCESSED mewajibkan `processed_at`; DEAD_LETTER mewajibkan `dead_lettered_at`; payload immutable; replay DEAD_LETTER→RETRY_WAIT diaudit; row dibuat dalam transaksi yang sama dengan mutasi sumber |
| `notification_templates` | — | UNIQUE (code, channel); channel IN ('EMAIL','WHATSAPP','SMS','IN_APP') |
| `notification_deliveries` | `outbox_message_id → outbox_messages` | `recipient_normalized` wajib NOT NULL dan dinormalisasi sesuai channel; UNIQUE (`outbox_message_id`, `recipient_normalized`, `channel`); CHECK status IN ('PENDING','PROCESSING','RETRY_WAIT','DELIVERED','FAILED','CANCELLED'); detail penerima/provider dibatasi |
| `notification_delivery_attempts` | `notification_delivery_id → notification_deliveries` | UNIQUE (notification_delivery_id, attempt_number); attempt_number > 0; CHECK status IN ('STARTED','SUCCEEDED','FAILED'); immutable attempt identity; one-time STARTED → SUCCEEDED/FAILED finalization; error details sanitized |
| `audit_events` | `actor_user_id → users` nullable; `actor_type` HUMAN/SYSTEM_WORKER/PROVIDER/BOOTSTRAP | CHECK `outcome` IN ('SUCCESS','DENIED','FAILED'); HUMAN mewajibkan actor_user_id dan actor_reference NULL; non-HUMAN mewajibkan actor_user_id NULL dan actor_reference NOT NULL; `subject_type` dan `subject_id` wajib terisi bersama; action-specific payload allowlist; append-only; indeks target/subject/actor/action/request_id; role runtime tidak memiliki hak UPDATE/DELETE |
| `app_settings` | `updated_by_user_id → users` nullable | UNIQUE setting_key; setting_value non-secret JSONB |

## 5. Indeks yang wajib dibuat

- INDEX `legal_hold_subjects(retention_subject_id, legal_hold_case_id)` untuk lookup hold pada worker; UNIQUE `legal_hold_subjects(legal_hold_case_id, retention_subject_id)`.
- UNIQUE `departure_cancellation_events(departure_id)` dan `departure_cancellation_events(event_reference)`.
- UNIQUE (`departure_cancellation_event_id`, `booking_id`) dan UNIQUE (`id`, `booking_id`) pada `departure_cancellation_resolutions`; indeks `target_departure_id` bila non-null.

### 5.1 Indeks unik

- Semua PK dan UNIQUE yang tercantum pada tabel domain.
- Unique expression index `lower(slug)` untuk pages, articles, article_categories, gallery_albums, destinations, experience_categories, travel_products, dan target additive team_member_profiles.
- Index komposit `(category_code, status, sort_order, id)` untuk filter dan urutan direktori profil tim; partial public-read index hanya bila query plan membuktikan manfaat dan tetap mengunci status ACTIVE/PUBLISHED.
- Unique expression index `(entity_type, lower(old_slug))` untuk slug_redirects.
- Partial unique index:
  - `page_revisions(page_id) WHERE publication_state = 'DRAFT'`
  - `travel_product_revisions(travel_product_id) WHERE publication_state = 'DRAFT'`
  - `site_configuration_revisions(site_configuration_id) WHERE publication_state = 'DRAFT'`
  - `team_member_profile_revisions(team_member_profile_id) WHERE publication_state = 'DRAFT'` (target additive)
  - `team_member_profile_revision_media(team_member_profile_revision_id) WHERE usage_role = 'PORTRAIT'` (target additive)
  - `capacity_allocations(booking_id) WHERE status = 'ACTIVE'`
  - `private_trip_offers(private_trip_request_id) WHERE status = 'ACCEPTED'`
  - `bookings(private_trip_offer_id) WHERE private_trip_offer_id IS NOT NULL`
  - `payment_instructions(provider_code,provider_order_reference) WHERE provider_code IS NOT NULL AND provider_order_reference IS NOT NULL` (target additive).
  - `booking_cancellation_requests(booking_id) WHERE scope_type = 'BOOKING' AND status IN ('SUBMITTED','UNDER_REVIEW')` dan `booking_cancellation_requests(booking_id, participant_id) WHERE scope_type = 'PARTICIPANT' AND status IN ('SUBMITTED','UNDER_REVIEW')`
  - `data_retention_policies(data_category) WHERE status = 'ACTIVE'`; UNIQUE `(id, data_category, policy_version)` sebagai target FK assignment
  - `refund_policies(code) WHERE status = 'ACTIVE'`
  - `product_media(travel_product_id) WHERE usage_role = 'COVER'`
  - `payment_instructions(payment_obligation_id, payment_stage) WHERE status = 'ACTIVE'` and `payment_transactions(provider_code, provider_reference)` (target additive; provider fields non-null).
  - `finance_adjustments(reversal_of_adjustment_id) WHERE reversal_of_adjustment_id IS NOT NULL` (one reversal per original)
- UNIQUE `payment_verifications(payment_submission_id)`, `payment_transactions(payment_submission_id)`, `booking_price_snapshots(booking_id)`, `booking_refund_policy_snapshots(booking_id)`, `payment_obligations(booking_id)`, dan dua partial UNIQUE cancellation request: satu scope BOOKING per Booking serta satu scope PARTICIPANT per peserta. Transaksi wajib mengunci Booking dan menolak request scope yang saling tumpang tindih.

### 5.2 Indeks akses operasional

| Tabel | Indeks |
|---|---|
| `sessions` | (`user_id, expires_at`), (`expires_at`) untuk cleanup |
| `recovery_codes` | (`user_id`, `used_at`) |
| `rate_limit_buckets` | (`expires_at`) untuk cleanup bucket kedaluwarsa |
| `public_private_trip_request_access_grants` | (`expires_at`, `revoked_at`) untuk pencarian grant kedaluwarsa/dicabut (target additive) |
| `team_member_profiles` | (`category_code`, `status`, `sort_order`, `id`) untuk filter dan urutan direktori (target additive) |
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
| `payment_transactions` | UNIQUE `transaction_reference`; `payment_obligation_id → payment_obligations`, `payment_instruction_id → payment_instructions` target additive, `payment_submission_id → payment_submissions` nullable generic extension; `recorded_by_user_id → users` nullable | Target additive `provider_code` + unique `(provider_code,provider_reference)`; unique `payment_instruction_id` when present; UNIQUE payment_submission_id only for manual extension; UNIQUE (payment_obligation_id, payment_stage); UNIQUE (`id`, `payment_obligation_id`, `currency`); composite FK obligation/currency and instruction/obligation/stage; amount > 0; NUN V1 recognizes only verified Midtrans provider events without PaymentSubmission/PaymentVerification; mismatch masuk exception/review |
| `refunds` | (`status, requested_at`) |
| `booking_cancellation_requests` | (`booking_id, requested_at DESC`), partial index status menunggu review |
| `refund_payouts` | (`refund_id, paid_at`) |
| `refund_payout_attempts` | (`refund_id, attempted_at DESC`), partial index attempt gagal yang perlu retry |
| `refund_payout_exceptions` | (`refund_id, created_at DESC`), (`status, created_at`); UNIQUE (`external_provider`, `settlement_account_reference`, `external_transfer_reference`), UNIQUE (`payout_attempt_id`) |
| `outbox_messages` | partial index untuk status siap + available_at; index lease_until untuk reclaim |
| `notification_delivery_attempts` | (`notification_delivery_id, attempt_number DESC`) |
| `audit_events` | (`entity_type, entity_id, created_at DESC`), (`subject_type, subject_id, created_at DESC`), (`actor_user_id, created_at DESC`), (`actor_type, actor_reference, created_at DESC`), (`action, created_at DESC`), (`request_id`) |
| `expenses` | (`status, occurred_at`), (`voided_at`) WHERE status = 'VOIDED' |
| `finance_adjustments` | (`created_at, currency`), (`reference_type, reference_id, created_at`) |
| `finance_report_export_jobs` | (`requested_by_user_id, created_at DESC`), (`status, next_attempt_at, created_at`), partial (`lease_until`) WHERE status='RUNNING', (`expires_at`), partial UNIQUE (`storage_key`) WHERE storage_key IS NOT NULL |
| `reconciliation_records` | (`payment_transaction_id, reconciled_at`), (`refund_payout_id, reconciled_at`), (`refund_payout_exception_id, reconciled_at`), (`payment_exception_resolution_id, reconciled_at`) |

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
- Payment: FULL = 100% amount_due; DEPOSIT_AND_BALANCE deposit_amount tepat ROUND(amount_due * 0.50, 2); current main CHECK still accepts greater deposits and is a migration gap; balance adalah seluruh sisanya.
- Refund: requested_amount > 0 dan dihitung server dari policy snapshot + paid-share; approved_amount NULL atau sama persis dengan requested_amount; status APPROVED mewajibkan approved_amount = requested_amount, tidak ada discretionary partial approval; status PAID hanya jika tepat satu RefundPayout sukses memiliki amount sama persis dengan approved_amount (validasi lintas baris dengan lock, bukan CHECK lokal); UNIQUE (refund_id) mencegah payout sukses kedua.
- Outbox: event_version > 0; attempt_count >= 0; deduplication_key UNIQUE; lease_owner dan lease_until harus hadir bersama atau sama-sama NULL; event payload immutable.
- Pages, TravelProducts, SiteConfiguration: status DRAFT/PUBLISHED/UNPUBLISHED; PUBLISHED/UNPUBLISHED require published_revision_id. Revisions: DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; one active DRAFT per owner.
- Media: size_bytes >= 0; visibility PUBLIC/PRIVATE/RESTRICTED; scan_status PENDING_SCAN/CLEAN/REJECTED/QUARANTINED. Public revision media requires CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`.

### 6.2 Invariant lintas baris yang bukan CHECK biasa

Wajib ditegakkan lewat transaksi yang mengunci aggregate root, unique index, dan reconciliation:
- jumlah seluruh BookingParticipant yang dibuat saat checkout = `Booking.participant_count`; jumlah ACTIVE dapat lebih kecil setelah pembatalan/forfeiture dan tidak mengubah snapshot Booking;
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
- API CMS publik hanya membaca `owner.published_revision_id` saat status PUBLISHED (untuk TeamMemberProfile status ACTIVE); preview Admin hanya membaca `current_draft_revision_id`; kalkulasi harga Booking menggunakan snapshot TravelProduct yang telah dipublikasikan, bukan tabel draft yang masih dapat berubah.

Jangan menggunakan CHECK yang memanggil query ke tabel lain; PostgreSQL tidak menjamin integritas lintas baris dengan pola tersebut.

## 7. Strategi immutable dan audit

- Konten revision Page/TravelProduct/SiteConfiguration/TeamMemberProfile yang telah dipublikasikan bersifat immutable. Satu-satunya perubahan state revision yang diizinkan setelah publish adalah PUBLISHED → SUPERSEDED; asosiasi media revision yang telah dipublikasikan tidak dapat ditambah, diubah, atau dihapus.
- Konten PrivateTripOffer dan offer line menjadi immutable saat SENT. Hanya status lifecycle Offer dan `accepted_at` yang boleh berubah satu kali dari SENT ke hasil terminal.
- PaymentTransaction, PaymentVerification, RefundPayout, BookingStatusHistory, BookingPriceSnapshot, BookingRefundPolicySnapshot, DepartureHistory, FinanceAdjustment, ReconciliationRecord, and AuditEvent are append-only.
- RefundPayoutAttempt dan NotificationDeliveryAttempt hanya mengizinkan satu finalisasi hasil (PENDING/STARTED → SUCCEEDED/FAILED); identitas dan nominal attempt bersifat immutable serta attempt tidak dapat dihapus.
- Identitas event dan payload Outbox bersifat immutable; hanya metadata/status/lease/retry pengiriman worker yang boleh berubah. Row Outbox tidak dapat dihapus.
- Tegakkan tabel append-only melalui role database runtime tanpa hak UPDATE/DELETE dan defensive trigger. Koreksi harus membuat adjustment/reversal/event baru, bukan menimpa fakta historis.
- Payload audit harus disanitasi: jangan menyimpan password hash, token, MFA secret, recovery code, byte evidence pembayaran, NIK lengkap, atau PII peserta berlebihan. Catat actor_type + actor_user_id atau actor_reference, entity target, data subject opsional, action/outcome/time, request/job correlation, serta alasan/dasar hukum untuk akses atau disclosure sensitif. Before/after/metadata harus mengikuti allowlist per action dan tidak menyimpan full entity snapshot.
- `finance_adjustments.reference_type/reference_id` dan `audit_events.entity_type/entity_id` adalah pointer audit non-FK yang dinyatakan secara eksplisit, bukan relasi yang dijamin database.
- `idempotency_records.response_reference` juga pointer non-FK agar dapat dipakai lintas use case; hasil harus diotorisasi ulang saat replay.

## 8. Urutan pembuatan tabel

Urutan berikut adalah urutan topologis baseline agar seluruh FK tersedia saat dibuat. FK komposit/siklik ditambahkan setelah tabel terkait ada, melalui ALTER TABLE terpisah dalam migration yang sama. Karena `media_asset_upload_intents` sudah ada sebelum tabel PaymentException, target `payment_exception_return_payout_attempt_id` tidak boleh dipasang sebelum `payment_exceptions` dibuat. Migration additive harus membuat tabel PaymentException terlebih dahulu, lalu `ALTER TABLE media_asset_upload_intents` untuk menambah kolom nullable, FK, dan CHECK target-shape. Validasi target-binding/claim untuk bukti `PaymentExceptionResolution.proof_media_asset_id` dipasang setelah tabel `payment_exception_resolutions` tersedia; payment_exception_return_payout_attempts dan payment_exception_resolutions dibuat berurutan setelah payment_exceptions; FK circular `successful_resolution_id`/`payout_attempt_id` ditambahkan setelah kedua tabel tersedia melalui ALTER TABLE terpisah; ini merupakan perluasan typed financial-claim terpisah dari purpose-association triggers SG-008. Baseline migration SG-008 memiliki lima purpose-association triggers eksplisit (gallery, page revision, site configuration revision, product draft media, dan travel-product revision media). Migration Team Directory menambah satu purpose-association trigger untuk `team_member_profile_revision_media`, sehingga target menjadi enam. Jangan memakai ordinal gabungan untuk menghitung purpose guard, financial claim guard, lifecycle/immutability guard, dan deferred integrity guard.

1. **Identity:** users, roles, permissions.
2. **CMS root:** pages, site_configurations, articles (legacy), article_categories (legacy), faq_items, navigation_menus, media_assets, media_asset_upload_intents, gallery_albums, slug_redirects, team_member_profiles (target additive), team_member_profile_revisions, team_member_profile_revision_media.
3. **Catalog root:** destinations, experience_categories, travel_products, meeting_points, add_ons, operational_checklists, crew_profiles, expense_categories, refund_policies.
4. **Identity children:** user_roles, role_permissions, sessions, mfa_credentials, recovery_codes, rate_limit_buckets.
5. **CMS children:** page_revisions, site_configuration_revisions, page_revision_media, site_configuration_revision_media, article_category_assignments, navigation_items, gallery_items.
6. **Catalog children:** travel_product_revisions, travel_product_revision_media, product_destinations, product_experiences, product_media, itinerary_variants, itinerary_days, product_facilities, product_requirements, product_safety_notices, price_packages, package_inclusions, product_add_ons, refund_policy_rules, checklist_items.
7. **Scheduling:** departures, departure_cancellation_events, package_meeting_point_prices, departure_meeting_points, trip_executions.
8. **Private Trip roots:** bookers, private_trip_requests, private_trip_offers, private_trip_offer_lines.
   - **Private Trip access child:** public_private_trip_request_access_grants setelah private_trip_requests tersedia.
9. **Booking root:** bookings setelah PrivateTripOffer tersedia.
10. **Booking children:** public_booking_access_grants, booking_participants, booking_add_ons, booking_price_snapshots, booking_refund_policy_snapshots, booking_status_history, booking_cancellation_requests, capacity_allocations, idempotency_records, departure_cancellation_resolutions.
11. **Payment:** payment_obligations, payment_instructions, payment_submissions, payment_verifications, payment_exceptions, payment_transactions, payment_transaction_participant_allocations, payment_exception_applications, payment_exception_resolutions, payment_exception_return_payout_attempts, payment_allocation_adjustments, refund_policy_calculation_snapshots (after refund_policies + Booking/Departure roots), refunds, refund_payment_transaction_sources, refund_payouts, refund_payout_attempts, refund_payout_exceptions.
12. **Finance:** expenses, finance_adjustments, finance_report_export_jobs, reconciliation_records, finance_evidence_archives, finance_evidence_archive_sources. Archive tables are created only after MediaAsset and every typed Finance source table/FK target exists; source-map integrity guard is installed after all four source relations are available.
13. **Operations children:** `departure_crew_roster_entries` (target additive; setelah Departure, CrewProfile, dan User tersedia), checklist_records, crew_assignments, operational_notes.
14. **Messaging/audit:** outbox_messages, notification_templates, notification_deliveries, notification_delivery_attempts, audit_events, app_settings.
15. **Retention/history/evidence:** data_retention_policies, retention_subjects, retention_assignments, departure_history_records, departure_history_participants, restricted_evidence_records, legal_hold_cases, legal_hold_subjects.

Composite FK CMS antara owner dan revision dibuat setelah tabel owner serta revision tersedia. Migration baseline membuat tabel dan relasi yang dapat direpresentasikan Prisma terlebih dahulu; migration integritas menambahkan composite FK lintas domain yang tersisa. `refunds.departure_cancellation_resolution_id` memakai composite FK ke `departure_cancellation_resolutions(id, booking_id)`; resolution dibuat pada tahap Booking children sebelum Refund. History participant dibuat setelah BookingParticipant dan DepartureHistoryRecord tersedia.
Tidak ada siklus FK Booking–PrivateTripOffer pada model saat ini karena Offer tidak menyimpan booking_id. Buat Offer sebelum Booking dan deklarasikan FK langsung.

## 9. Status implementasi dan invariant yang perlu dipertahankan

Relasi dan aturan domain awal diwujudkan pada Prisma baseline migration 0001 dan SQL integrity migration 0002. Security delta diwujudkan pada migration 0003–0005; seluruh chain wajib diuji pada PostgreSQL 18.7 kosong sebelum merge.

1. **FK Booking ke Offer:** Offer dibuat lebih dahulu; Booking dibuat saat acceptance. Tidak ada siklus FK.
2. **Snapshot Offer:** jadwal, Meeting Point reference/snapshot, itinerary, product, line items, currency, dan terms dibekukan setelah SENT; perubahan material membuat revision baru.
3. **Booking source FK:** Offer, Request, Departure, package (bila berlaku), product, participant count, Meeting Point, dan currency dijaga konsisten melalui FK komposit/validasi transaksi.
4. **Capacity allocation:** setiap row memiliki FK valid ke Booking dan Departure; satu allocation ACTIVE per Booking dijaga partial unique index dan harus cocok dengan `bookings.departure_id`. Allocation RELEASED boleh menunjuk Departure asal yang berbeda dari Departure Booking saat ini agar histori reschedule tetap valid.
5. **Payment/refund:** NUN V1 PaymentTransaction berasal dari provider event Midtrans tervalidasi dan cocok dengan PaymentObligation, stage, amount, currency, serta unique provider reference; PaymentSubmission hanya generic manual-payment extension. Refund/Payout mengacu pada sumber pembayaran yang benar dan bukti payout.
6. **Notification recipient:** recipient yang dinormalisasi dan delivery deduplication dijaga pada level database; normalisasi channel tetap tanggung jawab aplikasi.
7. **Refund payout evidence:** payout sukses wajib memiliki payout reference dan proof media; Refund PAID hanya setelah satu RefundPayout sukses dengan amount tepat sama dengan approved_amount; approval atau attempt tidak menjadi fakta uang keluar.
8. **Payment transactions:** transaksi yang diakui unik per PaymentObligation/payment stage; tidak ada status VOID/IGNORED pada fakta uang.
9. **Reconciliation:** catatan rekonsiliasi tidak mengubah fakta Booking/Payment sumber; penyesuaian dibuat sebagai record terpisah.
10. **Departure Private Trip:** satu Departure dapat melayani satu atau beberapa Booking GROUP sesuai capacity_total; tidak ada kardinalitas satu Departure per Booking yang di-hardcode.
11. **Participant PII:** identitas sensitif dan dokumen tidak dijadikan primary key; manifest/history tidak menyalin NIK penuh atau dokumen. Field tambahan mengikuti minimum-necessary policy NUN.
12. **UUID/time/money:** UUID menggunakan `gen_random_uuid()` pada PostgreSQL 18; waktu absolut `timestamptz`; nominal `numeric(14,2)` dengan currency eksplisit.
13. **Status:** CHECK allowlist mengikuti [katalog status dan lifecycle](./status-lifecycle-catalog.md). CHECK hanya membatasi nilai row; application state machine tetap bertanggung jawab atas transisi, aktor, permission, dan deadline.

Tidak semua perilaku bisnis telah diuji hanya karena constraint tersedia. Integration/concurrency tests dan runtime privilege tests tetap menjadi gerbang sebelum production.

## 10. Kriteria implementasi dan verifikasi

- [x] Baseline main berisi 100 tabel dan 876 scalar columns; Data Dictionary/Logical Schema/Prisma/migrations direkonsiliasi untuk SG-001 dan SG-008.
- [x] Booking/Participant/Payment Transaction/Departure Reference terpisah.
- [x] Departure history, restricted evidence, retention, dan Legal Hold memiliki struktur.
- [x] FK, composite FK, UNIQUE, CHECK, partial/functional index, dan operational index dibuat pada migration.
- [x] Snapshot/published content, audit, payment facts, payout/notification attempts, dan Outbox memiliki proteksi immutability sesuai lifecycle.
- [x] FULL 100% dan DP tepat 50% + satu kali pelunasan seluruh sisa dimodelkan tanpa cicilan tahap ketiga.
- [ ] Migration additive memperketat CHECK legacy menjadi tepat 50%; preflight kewajiban legacy, catalog assertion, dan boundary probe fixed-50% belum diterapkan pada `main`.
- [x] Operator cancellation: refund 100% atau reschedule tanpa biaya tambahan.
- [x] PostgreSQL 18.7 clean migration deploy dan schema catalog assertions lulus di CI.
- [ ] Integration/concurrency tests lintas domain dan worker.
- [ ] Uji privilege runtime role, audit redaction, dan restricted evidence authorization.
- [ ] EXPLAIN ANALYZE, upgrade path, seed strategy, backup/restore, dan production rollout/rollback.

## 11. Sumber desain

- [Audit Departure dan Trip Execution](../audits/departure-trip-execution-lifecycle-audit.md)
- [Audit Private Trip Request dan Offer](../audits/private-trip-request-offer-lifecycle-audit.md)
- [Audit CMS publication, versioning, dan media](../audits/cms-publication-versioning-media-audit.md)
- [Audit identity, access control, dan audit trail](../audits/identity-access-audit-trail.md)
- [Audit Finance, Outbox, dan integritas lintas domain](../audits/finance-outbox-reconciliation-audit.md)
- [Rancangan skema logis PostgreSQL](./postgresql-logical-schema.md)
- [Data dictionary PostgreSQL V1](./postgresql-data-dictionary.md)
- [Review integritas skema PostgreSQL](./schema-ddl-audit.md)
- [Spesifikasi transaksi dan konsistensi](./transaction-specifications.md)


## 12. Audit urutan migration dan batas Prisma/SQL (10 Desember 2026)

Audit langsung terhadap `main` pada 10 Desember 2026 menghasilkan baseline berikut:

- `packages/database/prisma/schema.prisma` berisi 100 model; belum ada model `TeamMemberProfile`, `TeamMemberProfileRevision`, atau `TeamMemberProfileRevisionMedia`. Ketiganya tetap target additive dan tidak boleh dianggap sudah tersedia hanya karena Data Dictionary/DDL mendefinisikannya.
- Direktori migration berisi delapan migration berurutan: initial schema, integrity constraints, MFA replay/challenge, durable rate limit, recovery-code rotation, SG-001 checkout, SG-008 media purpose, dan SG-003 execution checklist scope.
- Migration SG-001 pada `main` masih membuat `temporary_restricted_uploads`, guard `KTP_FRONT`, dan catalog assertion terkait. Ini adalah artefak desain lama, bukan kebutuhan NUN V1. Migration cleanup harus additive/forward-only, mempertahankan data historis yang wajib disimpan, dan tidak boleh mengaktifkan kembali upload KTP.
- SG-008 bergantung pada tabel/kolom dari initial schema dan SG-001; jangan memindahkan atau menjalankannya sebelum dependensi tersebut tersedia. SG-003 merupakan perubahan scope checklist yang berdiri setelah fondasi sebelumnya.
- Migration SG-008 mendefinisikan tiga deferred constraint trigger untuk konsistensi payout/attempt dan claimed upload intent. Deferred trigger dievaluasi pada commit; pengujian harus mencakup urutan insert/update yang sah dalam satu transaksi serta rollback saat validasi commit gagal.

### 12.1 Urutan migration target Team Directory

Migration Team Directory harus menjadi migration additive setelah SG-008 dan setelah katalog schema baseline yang relevan stabil:

1. Preflight konflik nama object, baseline sembilan MediaAsset association/reference paths, lima purpose-association triggers, dan keluarga guard SG-008 lain; inventaris referensi media/purpose. Preflight ini read-only dan tidak melakukan backfill.
2. Buat `team_member_profiles` dan `team_member_profile_revisions` tanpa pointer FK yang mengarah ke tabel yang belum dibuat.
3. Tambahkan PK/UNIQUE target revision, termasuk `(id, team_member_profile_id)`, dan index unik/partial yang diperlukan.
4. Buat `team_member_profile_revision_media` setelah tabel revision dan MediaAsset tersedia; tambahkan FK dan RESTRICT.
5. Tambahkan composite pointer FK dari aggregate ke revision setelah kedua sisi dan unique target tersedia. Gunakan deferred constraint trigger terpisah untuk memeriksa status pointer dan lifecycle pada akhir transaksi; jangan menganggap FK komposit saja menegakkan state revision.
6. Tambahkan CHECK, partial unique index satu DRAFT dan satu PORTRAIT, trigger transisi/immutability, purpose-association trigger Team yang baru (keenam dalam keluarga purpose-association), dan publication gate Team.
7. Jalankan catalog assertions serta behavior/concurrency probes khusus Team sebelum runtime/API/UI diaktifkan.

FK komposit owner/revision dan trigger pointer adalah dua lapisan berbeda: FK membuktikan kepemilikan revision, sedangkan deferred trigger membuktikan state/pointer/lifecycle. Karena tabel target saling merujuk, seluruh tabel dan unique target harus tersedia sebelum FK siklik dipasang. Jangan menunda pemasangan FK sampai setelah aplikasi mulai menulis data.

### 12.2 Batas Prisma schema dan SQL migration

Prisma schema adalah representasi model/relasi dan sumber Prisma Client; constraint PostgreSQL yang tidak dapat direpresentasikan dengan aman oleh Prisma (partial/expression unique index, trigger, deferred constraint trigger, fungsi PL/pgSQL, dan beberapa CHECK/guard) tetap dimiliki SQL migration. Aturannya:

- Jangan menghapus atau menyederhanakan SQL-only invariant ketika menjalankan `prisma migrate dev`, format, introspection, atau regenerasi schema.
- Setiap perubahan model Prisma harus direkonsiliasi dengan SQL migration yang membuat/mengubah object fisik. Perubahan SQL-only harus dicatat di Data Dictionary dan DDL Audit meskipun tidak muncul sebagai field Prisma.
- Jangan membuat dua sumber kebenaran yang bersaing: Prisma schema tidak menggantikan migration SQL, dan migration SQL tidak otomatis memperbarui Prisma Client.
- Setelah migration, jalankan `prisma validate`, `prisma generate`, clean deploy, catalog assertions, serta pemeriksaan diff/introspection yang mengonfirmasi model/kolom/relasi Prisma sesuai dengan database. Periksa juga index/trigger/function SQL-only secara terpisah.

### 12.3 Transaksi deployment dan rollback

File migration SQL pada delapan direktori `main` tidak memiliki wrapper `BEGIN; ... COMMIT;` eksplisit; file preflight SG-008 yang terpisah justru menggunakan `BEGIN TRANSACTION READ ONLY; ... COMMIT;`. Karena itu, jangan mengasumsikan atomicity seluruh file migration dari bentuk SQL saja. Sebelum migration berisi data nyata dijalankan, verifikasi perilaku transaksi dari versi Prisma Migrate yang dipakai dan uji kegagalan di tengah migration pada PostgreSQL dengan versi yang sama. Jika migration perlu dibagi menjadi tahap yang tidak dapat berjalan dalam satu transaksi, dokumentasikan checkpoint, lock, retry/resume, dan kondisi aman sebelum mengeksekusi tahap berikutnya.

Migration pada database berisi data diperlakukan forward-only. Jangan membuat down migration yang menghapus tabel, kolom, association, atau object storage yang sudah berisi data. Strategi pemulihan adalah menghentikan rollout, memperbaiki dengan migration forward yang kompatibel, atau restore database dan storage dari backup yang sudah diuji. Untuk perubahan storage/purpose, simpan source object dan manifest sampai rekonsiliasi serta jendela rollback ditutup.

### 12.4 Batas bukti preflight SG-008

SQL `sg008_media_asset_purpose_preflight.sql` hanya menginventarisasi referensi dan metadata yang tersimpan di PostgreSQL. Script memeriksa orphan/cross-purpose/reuse finansial, metadata storage kosong/tidak valid, visibility mismatch, serta kecocokan payout dengan attempt sukses. Script tersebut secara eksplisit **tidak** memeriksa keberadaan object di provider storage, object version, byte aktual, atau checksum terhadap isi object. Bukti tersebut harus berasal dari storage adapter/manifest terpisah sebelum migration enforce dijalankan. Kolom checksum yang tidak kosong bukan bukti checksum object cocok.

Catalog assertion baseline juga mengunci jumlah object saat ini (100 tabel/PK, 187 FK, 33 FK komposit, 122 unique index non-PK, 25 partial/expression unique index, 48 operational index, 198 CHECK, 53 user trigger). Angka 876 scalar columns adalah hasil inventaris schema/dictionary, bukan assertion tersendiri pada SQL catalog test saat ini. Setiap migration additive harus memperbarui ekspektasi catalog assertion secara eksplisit; jangan mengubah angka baseline untuk mengakomodasi drift yang tidak dijelaskan.


### 12.5 SG-001: cleanup upload KTP harus menghapus invariant checkout lama

Migration `20261207100000_sg001_booking_public_checkout` pada `main` masih membuat `temporary_restricted_uploads`, model Prisma `TemporaryRestrictedUpload`, KTP-specific constraint/index pada RestrictedEvidence, dan dua deferred completion function yang mengharuskan KTP_FRONT per peserta. Cleanup additive harus menangani semuanya sebagai satu perubahan konsisten:

Rincian dependency runtime SQL yang harus dipertahankan/diganti:
- `enforce_v1_booking_checkout_completeness()`: tetap terhubung ke deferred trigger `bookings_v1_checkout_complete_at_commit` dan `booking_participants_v1_checkout_complete_at_commit`; lepaskan hanya `restricted_evidence_v1_checkout_complete_at_commit`. Replace function agar tidak lagi query `restricted_evidence_records` atau `temporary_restricted_uploads`.
- `enforce_public_checkout_context_completion()`: pertahankan deferred trigger `public_checkout_contexts_completion_guard`; replace body agar hanya menguji Booking target/count dan jumlah slot tepat. Hapus seluruh claimed-upload count dan join upload→evidence→participant.
- `prevent_claimed_temporary_upload_mutation()` / `temporary_restricted_uploads_claimed_immutable`: drop karena tabel upload dihapus. Fungsi identity context, slot immutability, dan intake-version monotonic tetap diperlukan dan tidak boleh ikut terhapus.
- Drop dua KTP-only object RestrictedEvidence: CHECK pair KTP_FRONT dan partial unique KTP_FRONT per peserta. Pertahankan generic storage key uniqueness, seluruh FK generik, dan composite FK participant+Booking.
- Prisma hanya menghapus model `TemporaryRestrictedUpload` dan tiga relation fields upload pada `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `RestrictedEvidenceRecord`. Model RestrictedEvidenceRecord, PublicCheckoutContext, CheckoutParticipantSlot, serta relasi context-slot dan participant-slot tetap ada.
- Catalog assertions wajib menghapus ekspektasi upload table/kolom scanner/CHECK, empat index upload, index KTP_FRONT, deferred evidence trigger, dan upload immutable trigger. Pertahankan assertion context expiry index, slot indexes, participant-slot unique, dan tiga completion guards yang masih aktif (Booking, Participant, Context).


- Pertahankan PublicCheckoutContext dan CheckoutParticipantSlot sebagai mekanisme anonim dan binding slot; completion hanya memeriksa Booking V1, target/count yang cocok, dan jumlah slot tepat.
- Pertahankan Booker/participant completeness guard, tetapi hapus seluruh hitungan/join KTP_FRONT, temporary upload, dan RestrictedEvidence dari fungsi tersebut. Drop trigger deferred pada RestrictedEvidence yang hanya dipasang untuk checkout KTP.
- Drop TemporaryRestrictedUpload, relasi Prisma dari context/slot/evidence, seluruh FK/index/CHECK/trigger/fungsi khusus upload, KTP pair CHECK, dan partial unique KTP_FRONT. Pertahankan composite FK generik participant/Booking.
- Jalankan preflight row/status/storage/retention/Legal Hold terlebih dahulu. Jika ada row upload atau object legacy yang belum memiliki disposition, hentikan migration; tidak boleh ada penghapusan storage melalui efek samping DROP TABLE. Evidence historis yang harus dipertahankan tetap berada pada RestrictedEvidence dan object privat yang sesuai.
- Catalog assertion harus menghapus ekspektasi object legacy yang dibuang dan menghitung ulang seluruh jumlah tabel, PK, FK, composite FK, unique/partial/operational index, CHECK, serta trigger dari hasil clean deploy. Jangan mengurangi angka secara perkiraan.
- Behavior probe wajib membuktikan checkout sukses tanpa upload/evidence, dan tetap menolak peserta tidak lengkap, jumlah salah, slot lintas context, atau Booking/context target mismatch. Upgrade fixture membuktikan data historis tidak hilang.

Jangan mengedit migration SG-001 historis yang mungkin sudah diterapkan. Implementasi hanya melalui migration baru forward-only; PR dokumentasi ini belum mengubah Prisma maupun SQL.

## Audit invariant SG-001: field peserta, lifecycle, dan DP — 10 Desember 2026

Audit source SQL/Prisma pada main membedakan invariant berikut:
1. NIK API adalah string 16 digit, sedangkan kolom persistence adalah booking_participants.identity_reference_ciphertext BYTEA, bukan plaintext NIK. SQL hanya memeriksa ciphertext tersedia/nonkosong pada intake versi 1; validasi format dan enkripsi merupakan tanggung jawab aplikasi.
2. date_of_birth DATE diwajibkan untuk intake versi 1, tetapi SQL belum memiliki CHECK usia minimal 17 tahun. Runtime menghitung usia pada waktu checkout. Gender memiliki CHECK MALE/FEMALE; alamat KTP disimpan sebagai ciphertext teks alamat, bukan foto; emergency contact wajib dan health notes opsional.
3. Constraint participant status pada main hanya menerima ACTIVE. Lifecycle target ACTIVE/CANCELLED/FORFEITED dan scope pembatalan peserta harus ditambahkan secara additive sebelum runtime lifecycle diaktifkan.
4. DP: migration integrity awal memakai equality 50%, tetapi SG-001 secara eksplisit mengganti constraint menjadi deposit_amount >= ROUND(amount_due * 0.50, 2) AND deposit_amount < amount_due. Efektifnya clean deploy saat ini menerima DP lebih dari 50%. Target migration additive wajib mengganti CHECK dengan equality tepat 50%, FULL tetap NULL, dan preflight fail-closed untuk data kewajiban legacy yang tidak sesuai.
5. Catalog assertion dan probe DP yang ada masih mengunci perilaku rentang: 50.01% dan 99.99% saat ini diterima. Ubah assertion untuk memeriksa equality dan boundary probe untuk menolak 49.99%, 50.01%, 99.99%, 100%, serta NULL; 50.00% harus diterima. Probe harus mengambil definisi CHECK produksi, tetapi acceptance cases harus mencerminkan kebijakan fixed 50%.

## Catatan presisi catalog assertion SG-001 — 10 Desember 2026

Script `schema_catalog_assertions.sql` menegakkan exact count untuk tabel (100), PK (100), FK (187), FK komposit (33), unique index non-PK (122), partial/expression unique index (25), operational index (48), CHECK (198), dan user trigger (53). Untuk trigger, `IF trigger_count <> 53 THEN RAISE EXCEPTION` adalah assertion eksplisit; pemeriksaan nama trigger kritis juga berjalan terpisah. Sesudah cleanup KTP, hitung ulang semua katalog dari clean deploy dan perbarui angka exact-count serta daftar nama object secara atomik.
DP catalog probe mengambil definisi CHECK produksi lalu menyalinnya ke temporary table. Saat ini probe menganggap 50.00%, 50.01%, dan 99.99% valid; hanya 49.99%, 100%, dan NULL yang ditolak. Setelah migration additive fixed-50%, accepted set hanya 50.00%, sedangkan 49.99%, 50.01%, 99.99%, 100%, dan NULL wajib ditolak. Probe ini hanya menguji CHECK DP, bukan deferred Booking/context completion; behavior probe SG-001 dengan transaksi nyata tetap diperlukan.


**Proyeksi katalog cleanup SG-001 (sementara):** dengan asumsi hanya object KTP/upload yang tercantum di atas dihapus dan tidak ada object tambahan berubah, query katalog saat ini menghasilkan kandidat 99 tabel, 99 PK, 184 FK, 32 FK komposit, 117 unique index non-PK, 22 partial/expression unique index, 46 operational index, 188 CHECK, dan 51 trigger. Total unique index turun lima karena `unique_index_count` menghitung semua non-PK unique indexes termasuk tiga partial unique indexes yang dihapus, ditambah dua unique constraint indexes milik upload table. Nilai ini harus dikonfirmasi oleh clean deploy dan query CI sesudah migration final; jangan menyalin proyeksi menjadi assertion final tanpa bukti.


## Addendum — target DDL staff invitation dan session revocation

Bagian ini adalah target migration additive; bukan klaim bahwa tabel/constraint telah tersedia pada `main`.

- Tambahkan `user_invitations` dengan PK UUID, FK `user_id → users(id)` dan nullable `created_by_user_id → users(id)` memakai ON DELETE RESTRICT (NULL hanya untuk BOOTSTRAP actor), `token_hash NOT NULL UNIQUE`, `expires_at > created_at`, serta nullable `consumed_at` dan `revoked_at`.
- CHECK mencegah invitation sekaligus consumed dan revoked. Partial UNIQUE index memastikan maksimal satu invitation outstanding per User (`consumed_at IS NULL AND revoked_at IS NULL`). Expiry tetap divalidasi terhadap waktu server pada setiap acceptance; expiry tidak mengandalkan job cleanup.
- Token mentah tidak disimpan pada tabel. Notification delivery retry harus menggunakan encrypted short-lived delivery envelope dengan akses terbatas; AuditEvent/telemetry hanya menyimpan invitation ID dan metadata aman.
- Invitation acceptance mengunci row invitation dan User dengan urutan lock konsisten, memeriksa token hash/expiry/email binding/unused state, lalu mengisi password_hash, email_verified_at, status ACTIVE, consumed_at, dan AuditEvent dalam satu transaksi. Dua acceptance paralel menghasilkan tepat satu sukses.
- Suspend/disable mengunci User, memvalidasi expected current status, mengubah status, mengisi revoked_at untuk semua Session aktif termasuk MFA_PENDING, dan menulis AuditEvent dalam satu transaksi. Kegagalan AuditEvent membatalkan seluruh mutasi.
- Revoke-all standalone mengunci User lalu mencabut seluruh Session; tidak menghapus row session. Reactivation hanya mengubah SUSPENDED→ACTIVE dan tidak menyentuh revoked session.
- Tidak diperlukan auth_epoch pada baseline ini; sessions.revoked_at dan pemeriksaan status User adalah mekanisme invalidasi kanonis. Jangan menambahkan epoch/version invalidation kedua tanpa bukti kebutuhan.


## Addendum — target DDL password reset dan first Owner bootstrap

Bagian ini additive target design; belum ada migration/Prisma/runtime pada main.

### PasswordResetToken

- Buat tabel `password_reset_tokens`: UUID PK, `user_id` FK ke `users(id)` ON DELETE RESTRICT, `token_hash` NOT NULL UNIQUE (SHA-256 digest dari token random 32-byte), `expires_at` NOT NULL, nullable `consumed_at`/`revoked_at`, dan `created_at`.
- CHECK: `expires_at > created_at`; token tidak boleh sekaligus consumed dan revoked. Partial UNIQUE index untuk satu token outstanding per User (`consumed_at IS NULL AND revoked_at IS NULL`); index tambahan pada `user_id` dan `expires_at`.
- Token plaintext tidak pernah disimpan. Expiry selalu diperiksa terhadap waktu server pada request, bukan bergantung cleanup job.
- Reset confirmation mengunci User lalu token (lock order konsisten), memeriksa status ACTIVE, email_verified_at, hash, expiry, unused/revoked; update password_hash + consumed_at + revoke semua Session (termasuk MFA_PENDING) + AuditEvent dalam satu transaksi. Audit failure rollback semua perubahan.
- Reset request concurrent/resend harus serializable melalui lock User; request baru revoke token outstanding sebelumnya lalu membuat token baru. Confirmation bersamaan hanya satu sukses.

### One-time first Owner bootstrap

- Tidak ada tabel credential/bootstrap secret baru. Gunakan `app_settings` dengan `setting_key='identity.bootstrap.owner.completed'` sebagai durable completion marker dan operation reference; value hanya metadata non-secret (owner user ID, completion timestamp, deployment operation reference).
- Bootstrap command memperoleh PostgreSQL transaction-scoped advisory lock untuk key identity bootstrap yang tetap, lalu memeriksa marker dan effective Owner grant. Marker dibuat/diubah pada transaksi yang sama dengan User INVITED, invitation token hash, fixed Owner `user_roles` grant, dan BOOTSTRAP AuditEvent.
- `setting_key` UNIQUE memastikan marker tunggal; bootstrap command menolak bila marker sudah ada atau Owner bootstrap state sudah pernah diselesaikan. Retry operation reference identik idempotent; reference sama dengan payload berbeda ditolak. Dua command paralel hanya satu berhasil.
- `user_roles.assigned_by_user_id` NULL diperbolehkan hanya untuk grant bootstrap dan harus disertai BOOTSTRAP AuditEvent dengan stable actor_reference; role ID harus berasal dari versioned deployment catalog.
- Bootstrap command tidak boleh mengeluarkan password, menyimpan invitation plaintext, atau mencetak token/email sensitif ke stdout/stderr/shell history/CI logs. Token dikirim melalui encrypted short-lived delivery envelope.
- Last privileged operator recovery tidak menggunakan bootstrap completion marker untuk membuka ulang first-owner flow. Recovery hanya melalui runbook break-glass terpisah dengan dua-person approval dan BOOTSTRAP AuditEvent; tidak ada API atau direct SQL credential mutation.

### Password hashing policy

- `users.password_hash` tetap menyimpan encoded password-hasher output, bukan plaintext. Hasher memory-hard dan parameter versioned; parameter update/re-hash harus memiliki compatibility strategy dan tidak boleh melemahkan hash existing.
- Jangan menambahkan kolom password plaintext, reversible password encryption, atau password/token pada AuditEvent/Outbox/telemetry.

### Addendum — kompatibilitas Refund legacy dan ledger alokasi peserta

Audit langsung terhadap `packages/database/prisma/schema.prisma` pada `main` menemukan bahwa model Refund saat ini masih memiliki `payment_transaction_id` NOT NULL dan belum memiliki `booking_participant_id` maupun tabel `refund_payment_transaction_sources`. Karena itu, pernyataan target di atas bukan kondisi schema `main`.

Migration additive sebelum refund peserta diaktifkan wajib:
1. Menambahkan relasi peserta ke Refund dan tabel canonical `refund_payment_transaction_sources`; target V1 mewajibkan setiap Refund baru menunjuk tepat satu BookingParticipant pada Booking yang sama.
2. Mempertahankan pointer `payment_transaction_id` lama sebagai nullable compatibility reference setelah migrasi; transaksi sumber baru dicatat pada join table.
3. Menjalankan preflight untuk setiap Refund historis. Schema `main` belum menyimpan participant attribution, sehingga migration tidak boleh menebak peserta dari urutan, nama, NIK, atau pembagian nominal. Setiap mapping harus berasal dari bukti operasional yang dapat diverifikasi.
4. Backfill source join row hanya bila participant, PaymentTransaction, currency, dan source_amount dapat dibuktikan. Jangan menyalin `requested_amount` atau `approved_amount` sebagai source_amount otomatis tanpa rekonsiliasi terhadap transaksi dan alokasi.
5. Gagal tertutup bila ada Refund historis yang belum memiliki disposition/mapping terverifikasi; pertahankan row dan FK legacy. Jangan menghapus atau mengubah fakta historis demi memenuhi model baru.

PaymentTransactionParticipantAllocation dan PaymentAllocationAdjustment juga belum ada pada Prisma `main`; seluruh ledger/alokasi dan invariant adjustment merupakan target additive, bukan fitur database yang sudah tersedia.


## Addendum — target DDL identity-policy abstraction (future, not present on main)

Reusable Core identity fields are a separate additive refinement after the NUN V1 SG-001 KTP-upload cleanup. They must not be confused with the current physical schema:

| Target column on booking_participants | Target DDL invariant |
|---|---|
| `identity_document_type varchar(32)` | NOT NULL for new intake; controlled document-type code selected by installation policy (e.g. `NATIONAL_ID`, `PASSPORT`). No universal NIK/KTP literal in shared constraints. |
| `identity_issuing_country_code char(2)` | Nullable for legacy; ISO 3166-1 alpha-2 and required only when the selected identity policy requires issuer country. It does not assert participant nationality. |
| `registered_address_ciphertext bytea` | Nullable at Core level; required for NUN V1 by installation policy. Replaces the legacy physical name `ktp_address_ciphertext` through a separate migration. |

`identity_reference_ciphertext bytea` remains the encrypted generic document reference. The current `main` schema still has `ktp_address_ciphertext` for a typed address entered by the participant; it is not an image or KTP file. The NUN SG-001 cleanup removes `TemporaryRestrictedUpload`, KTP_FRONT guards and upload dependencies, but does not rename or delete that address ciphertext. A later identity-policy migration must be additive/forward-only, preflight legacy intake/evidence, preserve ciphertext and retention/Legal Hold, and update Prisma, dictionary, API policy, migration/catalog assertions, and behavior tests together. Application policy validates document-specific format/encryption; database constraints enforce structural integrity only. Never infer citizenship from document type, document number, or issuer country.

## Finance evidence archive and Legal Hold boundary — target additive DDL

- finance_evidence_archives: id uuid PRIMARY KEY, media_asset_id uuid NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT, archive_generation integer NOT NULL CHECK (archive_generation > 0), UNIQUE (media_asset_id, archive_generation), UNIQUE (media_asset_id, source_storage_object_version, archive_generation), archive_storage_key varchar(500) NOT NULL, archive_object_version varchar(240) NOT NULL, archive_checksum_sha256 char(64) NOT NULL, byte_length bigint NOT NULL CHECK (byte_length > 0), mime_type varchar(160) NOT NULL, encryption_key_reference varchar(240) NOT NULL, source_storage_object_version varchar(240) NOT NULL, verification_status varchar(24) NOT NULL CHECK (verification_status IN ('COPY_PENDING','VERIFY_PENDING','VERIFIED','QUARANTINED')), copied_at timestamptz, verified_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(). CHECK requires verified_at iff VERIFIED; verified metadata is immutable. Unique archive key/version and index by MediaAsset ID. Private storage only; no public URL column.
- finance_evidence_archive_sources: id uuid PRIMARY KEY, finance_evidence_archive_id uuid NOT NULL REFERENCES finance_evidence_archives(id) ON DELETE RESTRICT, media_asset_id uuid NOT NULL, FOREIGN KEY (finance_evidence_archive_id, media_asset_id) REFERENCES finance_evidence_archives(id, media_asset_id) ON DELETE RESTRICT, nullable typed FKs refund_payout_id, refund_payout_exception_id, payment_exception_resolution_id, expense_id all ON DELETE RESTRICT, plus created_at. CHECK exactly one source FK is non-null. Partial UNIQUE index per non-null source FK and archive generation prevents duplicate mappings within a generation. Source rows and archive mappings are append-only. A deferred/transactional integrity guard proves mapping completeness against every live Finance FK to the MediaAsset before archive status can become VERIFIED/eligible.
- Existing refund_payouts, refund_payout_exceptions, payment_exception_resolutions, and expenses source FKs remain exactly as currently defined and are never detached. media_assets remains as metadata tombstone after original binary deletion; storage_deleted_at is set only after exact pinned source version is confirmed absent. Finance reads resolve binary through VERIFIED archive metadata when original object is tombstoned.
- RetentionSubject detachment is a different pointer: only retention_subjects.media_asset_id may become NULL with source_detached_at after archive verification and complete typed source mapping. Do not null any Finance source FK. Legal Hold insertion and worker destructive reservation lock in the same order: RetentionSubject → LegalHoldSubject → LegalHoldCase. Any active/ambiguous hold, incomplete legacy hold mapping, missing source FK mapping, archive mismatch, or unpinned object version blocks destructive work. No DB lock is held during external storage I/O; every target is rechecked after I/O and before state transition/deletion. A held/uncertain item preserves source and archive and moves assignment ON_HOLD/no-action.

### Finance archive generation and concurrent source-association guards — target additive DDL refinement

- Replace UNIQUE(media_asset_id) on finance_evidence_archives with archive_generation integer NOT NULL CHECK (archive_generation > 0), UNIQUE (media_asset_id, archive_generation), and UNIQUE (media_asset_id, source_storage_object_version, archive_generation). Each archive generation is immutable; a replacement/correction creates a higher generation, never updates or overwrites a prior archive. Status transition guard: COPY_PENDING → VERIFY_PENDING → VERIFIED, or non-VERIFIED → QUARANTINED; VERIFIED and QUARANTINED are terminal. Resolver selects the highest generation VERIFIED for the exact immutable MediaAsset source version; ambiguous/conflicting generations fail closed.
- finance_evidence_archive_sources uniqueness is per archive generation and typed source identity, not global per source, so each generation can retain a complete source map. Keep exactly-one typed source FK CHECK, add UNIQUE (id, media_asset_id) to archive and an archive-source media_asset_id column with composite FK (finance_evidence_archive_id, media_asset_id) → archive (id, media_asset_id). A deferred constraint trigger additionally proves the chosen typed source row has the same proof_media_asset_id or attachment_media_asset_id as that MediaAsset. CHECK alone is not enough.
- Add a database trigger/guard on each source association write (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, Expense attachment) that locks the referenced MediaAsset FOR UPDATE and rejects storage_delete_reserved_at IS NOT NULL, storage_delete_started_at IS NOT NULL, or storage_deleted_at IS NOT NULL. Existing aggregate locks precede this MediaAsset lock (e.g. Expense → UploadIntent → MediaAsset). Finance source associations become immutable after commit. After acquiring RetentionSubject → LegalHoldSubject → LegalHoldCase, the Finance archive worker locks MediaAsset only for source-association serialization (it does not lock Finance source aggregate rows or UploadIntent), enumerates committed source references under that lock, persists complete typed map + delete reservation atomically, commits, then performs external I/O. Thus a concurrent association either commits before the worker lock and is included, or waits and is rejected after reservation; no orphan association can appear after the worker's completeness snapshot. All archive/source-map verification and reservation writes share the MediaAsset row lock.
- Unified lock order: upload-intent lifecycle and cleanup use domain aggregate/attempt → MediaAssetUploadIntent → MediaAsset; CMS/Catalog associations without intent use owning aggregate/revision → MediaAsset; Finance retention uses RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset and never locks Finance source aggregates or UploadIntent; orphan cleanup uses RetentionSubject (if mapped) → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent → MediaAsset and never locks source aggregate rows. Hold creation/release uses the same RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset sequence. Missing/ambiguous legacy hold mapping is quarantine/no-action.
- Upload completion pins exact object version and changes AUTHORIZED→UPLOADED while locking UploadIntent→MediaAsset. Claim locks owner aggregate→UploadIntent→MediaAsset and atomically attaches source + CLAIMED; revoke/expiry follows UploadIntent→MediaAsset and is prohibited after CLAIMED. Orphan cleanup reserves intent DELETING + intent.delete_reserved_at, MediaAsset.storage_delete_reserved_at, and Outbox atomically under UploadIntent→MediaAsset. Finance archive reservation sets the asset latch + complete typed generation map + Outbox atomically under MediaAsset FOR UPDATE after the RetentionSubject/hold locks. Neither worker locks source association rows or Finance source aggregates.
- Final destructive action requires a short transaction that repeats the Legal Hold, source-map, dependency, pinned-version, and Outbox-lease checks under the applicable lock order, then sets MediaAsset.storage_delete_started_at. This is the irreversible delete-start boundary. A hold committed before it blocks deletion; a hold arriving after archive copy but before this boundary preserves source + archive and moves retention ON_HOLD. A later hold preserves the verified archive and all remaining copies and blocks subsequent destructive targets. No external I/O occurs while DB locks are held. Reservation/latch cannot be cancelled or cleared after it commits; provider ambiguity keeps the latch and retry state. storage_deleted_at and DELETED are written only after exact-version absence is confirmed. Restore never clears latch/start markers based only on an older snapshot.
- Deferred archive VERIFIED guard compares every live typed Finance FK consumer for that MediaAsset to the archive generation's typed map, verifies no unknown consumers, validates each typed FK resolves to the same MediaAsset, and prevents map mutation/deletion. A plain exactly-one FK CHECK or an unlocked preflight query is insufficient.


### MediaAsset destructive reservation latch — concurrency prerequisite

The reservation referenced by Finance association guards is MediaAsset.storage_delete_reserved_at, not MediaAssetUploadIntent.delete_reserved_at. Under the same MediaAsset FOR UPDATE lock, the cleanup/archive worker sets this latch atomically with its Outbox reservation and complete source-map snapshot. Every new Finance, CMS, or Catalog association/claim checks this MediaAsset latch and storage_deleted_at after acquiring the row lock. MediaAssetUploadIntent.delete_reserved_at remains the intent lifecycle timestamp and is not a substitute for the asset-wide association latch. The latch is never cleared after reservation commits. Cancellation/reversal is permitted only before reservation creation; retries and ambiguous outcomes retain it. storage_delete_started_at is set after the final serialized Legal Hold check immediately before the first destructive provider request and is never reset.


### Outbox event schema registry — MediaAsset lifecycle target

No dedicated event table is introduced. The three commands are stored in the existing `outbox_messages` row shape with immutable `event_type`, `event_version=1`, aggregate identity, deduplication key, and allowlisted opaque-ID payload:
- `media.asset.orphan_cleanup.requested.v1`: producer commits UploadIntent DELETING + intent-local delete_reserved_at + MediaAsset.storage_delete_reserved_at and Outbox row atomically.
- `finance.evidence.archive.requested.v1`: producer commits immutable archive generation/source-map snapshot + MediaAsset.storage_delete_reserved_at and Outbox row atomically after RetentionSubject/Legal Hold gate.
- `finance.evidence.original_delete.requested.v1`: emitted only after exact-version archive generation is VERIFIED and typed source map is complete; worker rechecks hold/source-map/version and commits storage_delete_started_at immediately before external delete.
Payload contains only opaque entity IDs and immutable source-version/archive-generation metadata. Workers reload tenant, purpose, source FK consumers, storage key, provider version, archive state, and Legal Hold from DB. No storage key/provider locator/signed URL/binary/PII/caller-supplied provider identifier. Existing Outbox lease/fencing/retry/dead-letter/replay controls apply; reservation and event intent are one DB transaction, external I/O is outside DB locks. These are target contract definitions, not currently implemented producers or consumers.
