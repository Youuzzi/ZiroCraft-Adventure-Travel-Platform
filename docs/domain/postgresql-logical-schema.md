# Rancangan Skema Logis PostgreSQL


 > Status: Model logis pada source `main` per 15 Desember 2026 setelah PR #138: **114 Prisma models/tables dan 28 migration directories**. Baseline exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS. Angka 100 tabel/876 kolom/delapan migration di bagian histori hanya berlaku untuk snapshot sebelum rangkaian migration M1–M3 terbaru. Perbandingan sembilan commit pada branch dokumentasi PR #98 hanya menunjukkan perubahan dokumentasi dan tidak mengubah Prisma/migration pada PR tersebut. Pernyataan historis ini tidak menggambarkan perubahan schema `main` yang kemudian digabung melalui PR #128–#138. SG-003 checklist scope sudah dibatasi melalui CHECK constraint; persistence Departure crew roster sederhana tersedia melalui M2E pada `main`, sedangkan Team Directory tetap berada pada PR #137. Dokumen ini menjadi acuan relasi dan invariant data, bukan kontrak endpoint atau bukti implementasi runtime. Allowlist status teknis dan transisinya ditetapkan pada [katalog status dan lifecycle](domain-model-and-data-ownership.md); kebijakan bisnis NUN yang belum diputuskan tetap terpisah.

**Policy/schema terkini:** Kebijakan NUN menetapkan **DP tepat 50%**. Pilihan yang ditampilkan sistem hanya DP 50% atau FULL 100%; tidak tersedia DP di bawah 50%, 60%, 70%, persentase lain, atau nominal bebas. Untuk pilihan `DEPOSIT_AND_BALANCE`, nominal DP yang dihitung backend dan ditegakkan constraint database adalah tepat 50% dari total Booking; pelunasan membayar seluruh sisa dalam satu tahap. Constraint M1B tepat 50% sudah tersedia pada `main`; tidak diperlukan migration tambahan untuk mengubah batas DP.

## 1. Tujuan dan batas

Dokumen ini menerjemahkan model domain menjadi rancangan tabel, kolom penting, relasi, constraint, dan indeks PostgreSQL untuk satu instalasi klien.

Setiap klien memiliki deployment dan database sendiri. Skema ini tidak menggunakan `tenant_id` untuk memisahkan klien. Data organisasi/cabang internal, bila kelak diperlukan, merupakan unit bisnis di dalam satu instalasi.

Prinsip penting:
- V1 tidak memodelkan merchandise, penyewaan alat mandiri, atau transportasi/armada mandiri. Tidak ada tabel stok barang, unit aset sewaan, jadwal armada, pengemudi, rental, atau pengembalian. Transportasi tetap boleh menjadi fasilitas/komponen layanan dalam paket perjalanan atau quotation untuk semua format perjalanan jika sesuai itinerary; yang dikecualikan hanya bisnis rental/transportasi mandiri. Penginapan dapat menjadi komponen quotation Private Trip Camping.
- `add_ons` dan `product_add_ons` hanya mewakili layanan pelengkap yang melekat pada produk perjalanan; keduanya bukan katalog barang dagangan atau inventaris alat.
- Satu Booking V1 memiliki tepat satu produk perjalanan utama, satu jadwal keberangkatan, tepat satu sumber harga (paket publik atau Private Trip Offer yang diterima), dan nol atau lebih add-on.
- Open Trip mengalokasikan kapasitas berdasarkan jumlah peserta.
- Private Trip memakai konfigurasi kapasitas tersendiri; satu booking Private Trip dapat mengalokasikan satu unit rombongan, sementara jumlah peserta aktual tetap dicatat.
- Private Trip dapat menggunakan harga standar yang ditampilkan publik atau penawaran khusus yang dibuat admin untuk kebutuhan di luar paket publik.
- Satu Booking memiliki satu kewajiban pembayaran total. Pelanggan memilih bayar penuh atau DP lalu satu kali pelunasan. Cicilan bertahap tidak termasuk V1.
- Refund peserta mengikuti kebijakan Tigadewa yang telah dikonfirmasi: H-14+ 100%, H-13 sampai H-7 50%, di bawah H-7 termasuk H-0 0% dari nominal yang dibayar; reschedule satu kali minimal H-7, gratis, harga sama.
- Satu produk perjalanan utama dapat memiliki beberapa add-on. Pembelian beberapa produk perjalanan utama dalam satu Booking tidak termasuk V1.

## 2. Konvensi skema

### 2.1 Tipe dan penamaan

- Nama tabel dan kolom menggunakan `snake_case`, tabel berbentuk tunggal atau jamak secara konsisten; rancangan ini menggunakan bentuk jamak.
- Primary key internal menggunakan `uuid`.
- Waktu absolut menggunakan `timestamptz` dalam UTC. Zona waktu bisnis instalasi disimpan pada konfigurasi aplikasi.
- Nominal uang menggunakan `numeric(14,2)` dan kode mata uang `char(3)`; jangan menggunakan floating point.
- Kuantitas peserta/unit menggunakan integer positif.
- Teks status menggunakan `varchar` dengan CHECK constraint atau tabel referensi bila nilainya perlu dikelola. Hindari PostgreSQL ENUM untuk status yang diperkirakan berkembang cepat.
- Tabel transaksional memiliki `created_at`; `updated_at` ditambahkan jika record dapat diperbarui. Tambahkan `created_by_user_id`/aktor hanya ketika relevan.
- Penghapusan master data yang telah dipakai transaksi menggunakan arsip/nonaktif, bukan hard delete.
- Semua FK diberi nama constraint yang konsisten dan indeks pada sisi referencing jika pola query membutuhkannya.

### 2.2 Snapshot dan sumber kebenaran

Harga, nama produk/paket/add-on, kuantitas, titik kumpul, dan komponen biaya yang telah disetujui harus dibekukan pada snapshot transaksi. Snapshot tidak berubah ketika master katalog atau harga berubah. Snapshot Booking juga memuat konten paket, inclusion, Meeting Point (alamat/koordinat/map/instruksi), harga efektif, dan itinerary variant beserta hari/item yang ditampilkan saat transaksi.

Status Booking, status kewajiban pembayaran, status bukti pembayaran, status refund, dan status keberangkatan merupakan fakta yang berbeda. Jangan membuat satu kolom status gabungan untuk semua proses.

## 3. Identitas dan Akses

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `users` | `id`, `email`, `normalized_email`, `display_name`, `password_hash`, `status`, `email_verified_at`, `last_login_at`, timestamps | `normalized_email` menyimpan bentuk normalisasi untuk UNIQUE; akun staf instalasi, bukan pelanggan booking |
| `roles` | `id`, `code`, `name`, `description`, `is_system` | `code` unik; contoh Owner, Admin, Finance, Content Editor, Operations |
| `permissions` | `id`, `code`, `description` | `code` unik |
| `user_roles` | `user_id`, `role_id`, `assigned_by_user_id`, `created_at` | PK gabungan; current-state role assignment; grant/revoke wajib AuditEvent append-only; FK RESTRICT ke users dan roles |
| `role_permissions` | `role_id`, `permission_id` | PK gabungan |
| `sessions` | `id`, `user_id`, `token_hash`, `expires_at`, `challenge_expires_at`, `revoked_at`, `device_metadata`, `created_at` | Token mentah tidak disimpan; indeks `user_id`, `expires_at`; metadata perangkat dibatasi |
| `mfa_credentials` | `id`, `user_id`, `type`, `secret_ciphertext`, `last_accepted_counter`, `verified_at`, `revoked_at` | Secret dienkripsi; jangan pernah dicatat di log |
| `recovery_codes` | `id`, `user_id`, `code_hash`, `used_at`, `revoked_at` | Hash kode unik per user; kode sekali pakai |
| `rate_limit_buckets` | `id`, `action`, `scope_hash`, `window_started_at`, `attempt_count`, `blocked_until`, `expires_at`, timestamps | HMAC scope untuk account/IP; atomic upsert; tidak menyimpan raw email/IP/session token; expiry cleanup memakai index |
| `user_invitations` (M2B tersedia di main) | `id`, `user_id`, `token_hash`, `expires_at`, `consumed_at`, `revoked_at`, `created_by_user_id`, `created_at` | Invitation satu kali untuk User INVITED; token hash-only; resend revoke token outstanding sebelumnya; satu invitation outstanding per User; plaintext hanya berada pada secure encrypted delivery envelope sementara, bukan database/log/AuditEvent; created_by_user_id NULL hanya untuk BOOTSTRAP AuditEvent |
| `password_reset_tokens` (M2B tersedia di main) | `id`, `user_id`, `token_hash`, `expires_at`, `consumed_at`, `revoked_at`, `created_at` | Self-service password recovery untuk User ACTIVE + email verified; token hash-only, single-use, satu outstanding per User; reset confirmation revokes all sessions atomically; MFA state unchanged; no automatic login |

Akun pemesan tamu dan peserta perjalanan tidak menjadi baris `users`. Jika akun pelanggan ditambahkan di masa depan, itu merupakan domain terpisah.

## 4. CMS dan Media

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `pages` | `id`, `slug`, `template_key`, `status`, `current_draft_revision_id`, `published_revision_id` | Stable identity/routing only; title/content/SEO live in PageRevision snapshot; ON/OFF changes status without deleting published revision; status DRAFT/PUBLISHED/UNPUBLISHED |
| `page_revisions` | `id`, `page_id`, `revision_number`, `content_snapshot`, `publication_state`, `edited_by_user_id`, `published_at` | UNIQUE (`page_id`, `revision_number`) and (`id`, `page_id`); DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; one active draft per Page; published snapshot immutable |
| `site_configurations` | `id`, `code`, `status`, `current_draft_revision_id`, `published_revision_id` | One per client; published snapshot contains header/footer, navigation, FAQ, global SEO/default metadata, and validated public contact/social links (`contact.whatsappNumber`, `contact.email`, `social.instagramUrl`, `social.tiktokUrl`); ON/OFF retains published revision |
| `site_configuration_revisions` | `id`, `site_configuration_id`, `revision_number`, `content_snapshot`, `publication_state`, `edited_by_user_id`, `created_at`, `published_at` | UNIQUE (`site_configuration_id`, `revision_number`) and (`id`, `site_configuration_id`); one draft per configuration; immutable published snapshot |
| `page_revision_media` | `id`, `page_revision_id`, `media_asset_id`, `usage_role`, `sort_order`, `alt_text`, `caption` | FK ke PageRevision dan MediaAsset; referensi media immutable untuk setiap page revision |
| `travel_product_revision_media` | `id`, `travel_product_revision_id`, `media_asset_id`, `usage_role`, `sort_order`, `alt_text`, `caption` | FK ke TravelProductRevision dan MediaAsset; referensi cover/galeri immutable untuk setiap product revision |
| `site_configuration_revision_media` | `id`, `site_configuration_revision_id`, `media_asset_id`, `usage_role`, `sort_order`, `alt_text`, `caption` | FK to SiteConfigurationRevision and MediaAsset; immutable header/footer brand media references |
| `articles` | `id`, `slug`, `title`, `excerpt`, `content`, `status`, `published_at`, `author_user_id` | Model fisik legacy yang dipertahankan; tidak termasuk runtime CMS V1, tidak ada endpoint publik/Admin, dan tidak boleh diaktifkan sebagai fitur Article/blog |
| `article_categories` | `id`, `name`, `slug` | `slug` unik; tabel kategori legacy, tidak digunakan oleh runtime CMS V1 |
| `article_category_assignments` | `article_id`, `category_id` | PK gabungan; tabel assignment legacy, tidak digunakan oleh runtime CMS V1 |
| `faq_items` | `id`, `question`, `answer`, `category`, `sort_order`, `is_published` | Sumber draft; FAQ publik disalin ke snapshot SiteConfigurationRevision |
| `navigation_menus` | `id`, `code`, `name` | Sumber draft; navigasi publik disalin ke snapshot SiteConfigurationRevision; code unik |
| `navigation_items` | `id`, `menu_id`, `parent_id`, `label`, `target_type`, `target_value`, `sort_order`, `is_active` | Sumber draft; navigasi publik disalin ke snapshot SiteConfigurationRevision; FK self-reference untuk menu bertingkat |
| `media_assets` | `id`, `storage_key`, `original_filename`, `mime_type`, `size_bytes`, `checksum`, `storage_object_version`, `purpose`, `visibility`, `scan_status`, `public_delivery_blocked_at`, `storage_delete_reserved_at`, `storage_delete_started_at`, `storage_deleted_at`, `updated_at`, `uploaded_by_user_id` | Purpose SG-008 sudah diimplementasikan pada main; storage_object_version, delivery/delete latches, dan updated_at adalah target additive belum ada pada main. Exact provider version dipin immutable; ketiga storage deletion fields adalah irreversible asset-wide gates; metadata row dipertahankan sebagai tombstone setelah exact-version absence; public_delivery_blocked_at terpisah dari deletion latch |
| `payment_exception_resolutions` (M3B tersedia di main) | `id`, `payment_exception_id`, `payout_attempt_id`, `resolution_code`, `resolved_amount`, `payout_reference`, `proof_media_asset_id`, `reason`, `resolved_by_user_id`, `resolved_at` | RETURN_FUNDS finalized only after successful attempt; CLOSE_DUPLICATE/CLOSE_INVALID carry no cash-out; currency inherited from PaymentException; one-to-one attempt link |
| `payment_exception_return_payout_attempts` (M3B tersedia di main) | `id`, `payment_exception_id`, `attempt_number`, `intended_amount`, `currency`, `status`, `external_reference`, `failure_code`, `failure_reason`, `successful_resolution_id`, `attempted_at`, `initiated_by_user_id` | Attempt immutable; retry menggunakan nomor baru; status PENDING/UNKNOWN/SUCCEEDED/FAILED; UNKNOWN menahan retry sampai status eksternal diverifikasi; sukses wajib terhubung satu-ke-satu ke PaymentExceptionResolution RETURN_FUNDS melalui kedua FK pointer yang cocok; PENDING/UNKNOWN/FAILED bukan cash-out |
| `media_asset_upload_intents` | `id`, `media_asset_id`, `purpose`, typed target refs (`booking_id`, `refund_payout_attempt_id`, `refund_payout_exception_id`, `expense_id`); `payment_exception_return_payout_attempt_id` (M3B) dan `refund_payout_exception_id` (M3B2) telah tersedia di main; `status`, `expires_at`, `uploaded_at`, `claimed_at`, `delete_reserved_at`, `deleted_at` | Baseline SG-008 dan migration M3B/M3B2 pada `main` telah menyediakan target PaymentExceptionReturnPayoutAttempt dan RefundPayoutException; Media Runtime PR #137 menambahkan lifecycle upload/completion/scanning pada branch tetapi belum merge. Row workflow upload opsional dan tidak wajib untuk setiap MediaAsset; composite FK ke purpose MediaAsset; one-time claim untuk alur keuangan; status target AUTHORIZED/UPLOADED/CLAIMED/EXPIRED/REVOKED/DELETING/DELETED; DELETING/DELETED hanya dari EXPIRED/REVOKED, intent-local delete_reserved_at wajib untuk keduanya dan deleted_at hanya untuk DELETED; CLAIMED Finance evidence tidak pernah masuk orphan cleanup |
| `gallery_albums` | `id`, `slug`, `title`, `description`, `status` | Sumber draft; media galeri publik disalin ke revision media Page/TravelProduct; `slug` unik |
| `gallery_items` | `id`, `album_id`, `media_asset_id`, `caption`, `sort_order` | Draft source; public gallery media is copied into revision media; FK ke album dan media |
| `slug_redirects` | `id`, `entity_type`, `old_slug`, `target_path`, `created_at` | UNIQUE (`entity_type`, `old_slug`) |
| `team_member_profiles` (schema/migration PR #137 branch; not in main) | `id`, `slug`, `category_code`, `status`, `sort_order`, `current_draft_revision_id`, `published_revision_id`, timestamps | Aggregate CMS-owned; category GUIDE/ASSISTANT/PORTER/DOCUMENTER/ADMIN; status ACTIVE/INACTIVE/ARCHIVED; ACTIVE wajib published pointer; initial INACTIVE wajib draft pointer; composite owner/revision pointer; UNIQUE lower(slug); ditambahkan pada Prisma/migration branch PR #137; belum ada pada `main` sebelum merge |
| `team_member_profile_revisions` (schema/migration PR #137 branch; not in main) | `id`, `team_member_profile_id`, `revision_number`, `content_snapshot`, `publication_state`, `edited_by_user_id`, `created_at`, `published_at` | Snapshot JSON immutable; state DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; satu DRAFT per owner; UNIQUE owner/revision; deferred pointer-state validation; belum ada pada Prisma/main |
| `team_member_profile_revision_media` (schema/migration PR #137 branch; not in main) | `id`, `team_member_profile_revision_id`, `media_asset_id`, `usage_role`, `sort_order`, `alt_text`, `caption` | Asosiasi immutable revision-bound; role PORTRAIT/GALLERY_IMAGE; satu PORTRAIT per revision; CMS_CONTENT purpose guard; publish memerlukan CLEAN + PUBLIC, owner ACTIVE, dan pointer cocok; belum ada pada Prisma/main |

Bukti pembayaran disimpan sebagai media privat dengan otorisasi khusus, bukan pada jalur media publik.

## 5. Katalog Destinasi

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `destinations` | `id`, `slug`, `name`, `description`, `region`, `status` | `slug` unik |
| `experience_categories` | `id`, `slug`, `name`, `description`, `status` | Contoh Camping dan One Day Trip; `slug` unik |
| `travel_products` | `id`, `slug`, `participation_type`, `status`, `current_draft_revision_id`, `published_revision_id` | Stable identity/catalog ownership only; public product fields and related CMS content live in TravelProductRevision snapshot; status DRAFT/PUBLISHED/UNPUBLISHED |
| `travel_product_revisions` | `id`, `travel_product_id`, `revision_number`, `content_snapshot`, `publication_state`, `edited_by_user_id`, `created_at`, `published_at` | UNIQUE (`travel_product_id`, `revision_number`), UNIQUE (`id`, `travel_product_id`); DRAFT/PUBLISHED/SUPERSEDED/DISCARDED; snapshot mencakup seluruh field dan relasi CMS terstruktur; public API/Booking membaca published_revision_id saja |
| `product_destinations` | `travel_product_id`, `destination_id` | PK gabungan |
| `product_experiences` | `travel_product_id`, `experience_category_id` | PK gabungan |
| `product_media` | `id`, `travel_product_id`, `media_asset_id`, `usage_role`, `sort_order`, `caption`, `alt_text`, `created_at` | Draft editing association; public media links are frozen in TravelProductRevisionMedia; UNIQUE (`travel_product_id`, `media_asset_id`); role COVER/GALLERY |
| `itinerary_variants` | `id`, `travel_product_id`, `price_package_id`, `title`, `summary`, `duration_days`, `is_active`, timestamps | Satu variant milik satu produk dan paket; UNIQUE (`id`, `travel_product_id`, `price_package_id`); dapat dipakai ulang pada beberapa opsi Meeting Point/Departure; tidak dibuat per tanggal |
| `itinerary_days` | `id`, `itinerary_variant_id`, `day_number`, `title`, `description` | UNIQUE (`itinerary_variant_id`, `day_number`); setiap hari milik satu variant |
| `itinerary_items` | `id`, `itinerary_day_id`, `sort_order`, `time_label`, `title`, `description` | Indeks urutan per hari |
| `product_facilities` | `id`, `travel_product_id`, `name`, `description`, `is_included` | FK ke produk |
| `product_requirements` | `id`, `travel_product_id`, `title`, `description`, `is_mandatory` | FK ke produk |
| `product_safety_notices` | `id`, `travel_product_id`, `title`, `content`, `severity` | FK ke produk |

Open Trip/Private Trip adalah `participation_type`;

**Kepemilikan konten katalog:** platform hanya menyediakan field, relasi, validasi, upload/media, publikasi, dan lifecycle. NUN mengisi sendiri nama, slug, deskripsi, ringkasan, detail, kategori pengalaman, foto, fasilitas, persyaratan, safety notice, paket A/B/C, harga, inclusion, Meeting Point, dan itinerary. Tidak ada katalog produk/trip, harga, inclusion, atau itinerary bisnis NUN yang di-hardcode atau diaktifkan sebagai seed bawaan. `participation_type` adalah struktur platform (OPEN_TRIP/PRIVATE_TRIP), sedangkan kategori/label pengalaman adalah data katalog yang dikelola NUN. Camping dan One Day Trip adalah klasifikasi format/pengalaman yang independen dari model partisipasi. One Day Trip adalah satu-satunya nama resmi untuk format perjalanan satu hari.

## 6. Pricing

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `price_packages` | `id`, `travel_product_id`, `code`, `name`, `description`, `terms`, `pricing_mode`, `pricing_unit`, `min_participants`, `max_participants`, `base_amount`, `currency`, `is_public`, `is_active`, `valid_from`, `valid_until` | `code` A/B/C; UNIQUE (`travel_product_id`, `code`); UNIQUE (`id`, `currency`) dan (`id`, `travel_product_id`, `currency`) untuk konsistensi sumber harga; konten bisnis diisi NUN |
| `package_inclusions` | `id`, `price_package_id`, `title`, `description`, `sort_order`, `is_active`, timestamps | Inclusion khusus paket; snapshot disalin saat Booking; urutan dikelola per paket |
| `meeting_points` | `id`, `code`, `name`, `description`, `address`, `latitude`, `longitude`, `map_url`, `meeting_instructions`, `is_active` | `code` unik; koordinat dan map/instruksi opsional; latitude/longitude harus berpasangan dan berada dalam rentang valid |
| `package_meeting_point_prices` | `id`, `price_package_id`, `meeting_point_id`, `amount`, `currency` | UNIQUE (`price_package_id`, `meeting_point_id`); composite FK (`price_package_id`, `currency`) memastikan currency sama dengan paket; baris wajib menandakan Meeting Point diizinkan; `amount` nullable sebagai harga penuh override, NULL berarti gunakan `base_amount` |
| `add_ons` | `id`, `code`, `name`, `description`, `pricing_unit`, `base_amount`, `currency`, `is_active` | `code` unik; hanya layanan pelengkap perjalanan, tanpa stok/inventaris atau siklus rental |
| `product_add_ons` | `id`, `travel_product_id`, `add_on_id`, `price_override`, `is_available`, `min_quantity`, `max_quantity` | UNIQUE (`travel_product_id`, `add_on_id`); hanya add-on yang melekat pada produk perjalanan |
Semantik harga: `price_packages.base_amount` adalah harga dasar penuh; `package_meeting_point_prices.amount` bila tersedia adalah harga penuh (override) untuk kombinasi paket+Meeting Point; `departure_meeting_points.price_adjustment` ditambahkan satu kali. Harga efektif = (override Meeting Point atau base amount) + adjustment Departure. Semua currency harus sama. `price_adjustment` memakai numeric bertanda dan dapat menyimpan nilai positif, nol, atau negatif; database tidak mengunci tanda tersebut dengan CHECK. Nilai konfigurasi awal tetap nol bila NUN tidak menetapkan biaya khusus. Ini keputusan desain engineering, bukan OPEN DECISION bisnis NUN.

Perhitungan harga checkout standar dapat dilakukan sebagai kalkulasi aplikasi dan dibekukan ke `booking_price_snapshots`. Penawaran Private Trip persisten disimpan pada `private_trip_offers` dan `private_trip_offer_lines`. Tabel generik `price_quotes` dengan pasangan `context_type`/`context_id` polimorfik tidak digunakan pada V1 karena tidak dapat menjamin foreign key ke pemilik konteks.

Harga standar Private Trip menggunakan paket `FIXED` yang dapat ditampilkan publik. Setiap produk hanya menyediakan slot A/B/C; NUN mengisi konten bisnis pada slot yang dipakai, sedangkan platform menyediakan struktur, validasi, dan alur publikasi. Permintaan di luar paket publik menggunakan proses Private Trip Request/Offer dan tidak harus mempunyai paket katalog baru.

Untuk Private Trip berbasis rombongan, `pricing_unit = PER_GROUP` dan rentang peserta pada paket menjadi batas kelayakan paket, bukan unit kapasitas Open Trip. Jika harga khusus disusun manual, rincian penawaran disimpan pada `private_trip_offer_lines`; harga yang disetujui kemudian dibekukan ke snapshot Booking.

## 7. Scheduling dan Capacity

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `departures` | `id`, `departure_reference`, `travel_product_id`, `price_package_id` (nullable untuk Departure Private Trip khusus), `starts_at`, `ends_at`, `booking_opens_at`, `booking_closes_at`, `status`, `capacity_unit`, `capacity_total`, `capacity_allocated` | Jika package terisi, FK komposit memastikan paket milik produk yang sama; package null hanya untuk jadwal Private Trip khusus yang terikat ke offer melalui Booking; `capacity_unit`: PARTICIPANT atau GROUP; CHECK kapasitas nonnegatif dan allocated tidak melebihi total |
| `departure_meeting_points` | `id`, `departure_id`, `meeting_point_id`, `travel_product_id`, `price_package_id` (required), `itinerary_variant_id` (nullable), `price_adjustment`, `currency` | Mapping khusus Open Trip untuk Departure berbasis paket; UNIQUE (`departure_id`, `meeting_point_id`); variant nullable selama konfigurasi dan wajib tersedia sebelum booking; Private Trip khusus memakai Meeting Point dari Offer/Booking snapshot dan tidak membuat row mapping |
| `departure_cancellation_events` | `id`, `departure_id`, `event_reference`, `reason_category`, `reason`, `status`, `cancelled_at`, `cancelled_by_user_id`, `created_at` | Peristiwa pembatalan oleh NUN pada tingkat Departure; terpisah dari cancellation request peserta; satu event final per Departure |
| `departure_cancellation_resolutions` | `id`, `departure_cancellation_event_id`, `booking_id`, `customer_choice`, `status`, `target_departure_id`, `target_schedule_snapshot`, `resolved_by_user_id`, `resolved_at`, `no_additional_charge` | Satu resolution per Booking yang memiliki allocation ACTIVE saat Departure dibatalkan; dibuat PENDING dengan customer_choice NULL untuk menunggu pilihan Booker; FULL_REFUND tanpa target; RESCHEDULE wajib punya target Departure dan snapshot jadwal/Meeting Point/itinerary target; harga Booking tetap dan tanpa biaya tambahan |
| `capacity_allocations` | `id`, `departure_id`, `booking_id`, `allocation_sequence`, `capacity_units`, `participant_count`, `status`, `allocated_at`, `released_at` | Independent FK to Booking and Departure only. M1C removed the invalid composite FK to `bookings.departure_id`; RELEASED allocations preserve historical Departure while ACTIVE allocation consistency is enforced transactionally |

### Aturan unit kapasitas

- Departure OPEN_TRIP menggunakan `capacity_unit = PARTICIPANT`. Ketika Booking memuat tiga peserta, alokasi adalah tiga unit.
- Departure PRIVATE_TRIP dapat menggunakan `capacity_unit = GROUP`. Satu Booking rombongan mengalokasikan satu unit, sementara `participant_count` menyimpan jumlah orang aktual. Kapasitas dapat disesuaikan dengan kebutuhan operasional produk.
- Unit kapasitas ditentukan pada Departure, bukan disimpulkan dari jumlah peserta saat query.
- `capacity_allocated` adalah penghitung/cache operasional, bukan sumber kebenaran independen. Perubahan penghitung dan baris `capacity_allocations` wajib berada dalam transaksi yang sama. Allocation ACTIVE harus memiliki `departure_id = bookings.departure_id`; allocation RELEASED boleh mempertahankan Departure historis. Sediakan rekonsiliasi berkala yang membandingkan penghitung dengan SUM alokasi ACTIVE dan memeriksa kesesuaian Booking↔allocation aktif; mismatch harus terdeteksi dan diperbaiki melalui operasi terkontrol.
- Permintaan Private Trip tidak mengalokasikan atau menahan kapasitas. Slot GROUP dialokasikan saat Offer diterima dan Booking resmi dibuat secara atomik; tidak ada temporary capacity hold pada V1.
- Pengalokasian dan pelepasan harus idempoten serta berada dalam transaksi yang sama dengan perubahan Booking.

## 8. Booking

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `bookers` | `id`, `full_name`, `email`, `phone`, `created_at` | Guest booker; `full_name` must be nonblank under M1B (`bookers_full_name_nonblank_ck`, PR #112); email/phone remain nullable for legacy rows but V1 checkout requires both |
| `public_private_trip_request_access_grants` | `id`, `private_trip_request_id`, `access_token_hash`, `expires_at`, `revoked_at`, `last_used_at`, `created_at`, `updated_at` | Grant browser hash-only yang terikat satu Request; masa berlaku maksimum 180 hari; dicabut saat Request ditutup/dikonversi; tidak memberi akses ke Booking atau PII peserta; persistence tersedia pada `main` melalui M2A, runtime cookie/route tetap harus dinilai terpisah |
| `private_trip_requests` | `id`, `booker_id`, `travel_product_id`, `requested_start_date`, `requested_end_date`, `participant_count`, `requirements`, `status`, `reviewed_by_user_id` | UNIQUE (`id`, `travel_product_id`); status lifecycle SUBMITTED/UNDER_REVIEW/OFFERED/CONVERTED/CANCELLED/CLOSED; permintaan belum menjadi Booking dan belum mengunci kapasitas |
| `private_trip_offers` | `id`, `private_trip_request_id`, `travel_product_id`, `participant_count`, `offer_code`, `revision_number`, `status`, `currency`, `subtotal`, `discount_total`, `grand_total`, `terms`, `proposed_start_at`, `proposed_end_at`, `meeting_point_id`, `meeting_point_snapshot`, `itinerary_snapshot`, `valid_until`, `accepted_at`, `created_by_user_id` | Offer snapshot membekukan jadwal, Meeting Point, itinerary khusus, agreed participant_count, line, harga, dan terms; Meeting Point nullable selama draft; SENT/ACCEPTED wajib punya jadwal, Meeting Point reference+snapshot, dan itinerary snapshot; status lifecycle DRAFT/SENT/ACCEPTED/DECLINED/EXPIRED/SUPERSEDED/WITHDRAWN; UNIQUE request+revision, product/currency, (id, meeting_point_id), (id, participant_count), dan (id, product, currency, grand_total) untuk FK Booking |
| `private_trip_offer_lines` | `id`, `private_trip_offer_id`, `line_category`, `description`, `quantity`, `unit_amount`, `line_total`, `sort_order` | Rincian layanan/biaya pada Private Trip Offer; line_category TRIP_SERVICE, TRANSPORT, atau LODGING; TRANSPORT boleh dicantumkan pada quotation Private Trip untuk format perjalanan apa pun jika sesuai itinerary; LODGING diperbolehkan sebagai komponen quotation Private Trip Camping; transportasi juga boleh termasuk dalam paket publik Open Trip maupun Private Trip; keduanya bukan transaksi rental mandiri |
| `bookings` | `id`, `booking_reference`, `booker_id`, `travel_product_id`, `departure_id`, `price_package_id`, `private_trip_offer_id`, `meeting_point_id`, `status`, `participation_type_snapshot`, `participant_count`, `currency`, `grand_total`, `checkout_intake_version`, `data_attested_by_booker`, `data_attested_at`, `attestation_text_version`, `confirmed_at`, `cancelled_at` | OPEN_TRIP wajib Package dan Meeting Point yang tersedia pada Departure; PRIVATE_TRIP wajib accepted Offer dan Meeting Point yang sama dengan Offer; participant_count dan grand_total Booking harus sama dengan Offer; Meeting Point master tetap direferensikan; composite FK menjaga product/currency/count/total/source; tidak ada FK universal ke departure_meeting_points |
| `public_booking_access_grants` | `id`, `booking_id`, `access_token_hash`, `expires_at`, `revoked_at`, `last_used_at`, timestamps | Satu capability akses browser per Booking; token acak hanya disimpan dalam bentuk HMAC/hash; tidak menyimpan PII; masa akses mengikuti akhir Departure atau status terminal Booking ditambah retensi konfigurasi; reschedule memperbarui expiry; persistence tersedia pada `main` melalui M2A, runtime cookie/route tetap harus dinilai terpisah |
| `booking_participants` | Existing fields plus `checkout_participant_slot_id`, `date_of_birth`, `gender_code`, encrypted registered address (`registered_address_ciphertext`, renamed from the legacy physical column by M1A in PR #112), hiking/SIMAKSI code, emergency relationship, optional encrypted health notes, and `intake_schema_version` | NUN V1 collects NIK as text and stores ciphertext; address is typed and encrypted. No KTP upload, KTP_FRONT evidence dependency, or upload-intent claim exists in the target schema. `PublicCheckoutContext` and participant slots remain. Generic RestrictedEvidence remains available for other evidence policies. Participant lifecycle ACTIVE/CANCELLED/FORFEITED tersedia pada `main` melalui migration M2D; schema baseline bukan ACTIVE-only. |
| `public_checkout_contexts` | `id`, `context_token_hash`, `checkout_kind`, typed Departure/Offer target IDs, `booking_id`, `participant_count`, `status`, idle/absolute expiry, activity/completion timestamps | One anonymous context per checkout; 32-byte token digest only; exactly one typed target; immutable target/count/token/absolute expiry; one-time completion must match V1 Booking and all participant slots |
| `checkout_participant_slots` | `id`, `checkout_context_id`, `slot_number`, `created_at` | One opaque slot per participant; immutable; unique context/slot and unique id/context; no PII |
| `booking_add_ons` | `id`, `booking_id`, `add_on_id`, `description_snapshot`, `quantity`, `unit_amount`, `line_total`, `currency` | Add-on hanya untuk produk utama pada Booking tersebut |
| `booking_price_snapshots` | `id`, `booking_id`, `currency`, `subtotal`, `discount_total`, `fee_total`, `tax_total`, `grand_total`, `snapshot_data`, `created_at` | UNIQUE (`booking_id`); composite FK booking+currency+grand_total sama dengan Booking; immutable setelah Booking dibuat |
| `booking_price_snapshot_lines` | `id`, `price_snapshot_id`, `line_type`, `source_reference_id`, `description`, `quantity`, `unit_amount`, `line_total` | Rincian produk utama, titik kumpul, add-on, diskon, atau biaya |
| `booking_refund_policy_snapshots` | `id`, `booking_id`, `refund_policy_id`, `policy_code_snapshot`, `policy_version_snapshot`, `rules_snapshot`, `captured_at` | UNIQUE (`booking_id`); membekukan kebijakan yang berlaku saat Booking dibuat, tanpa mengaktifkan kebijakan contoh yang belum disetujui |
| `booking_status_history` | `id`, `booking_id`, `from_status`, `to_status`, `reason`, `changed_by_user_id`, `created_at` | Append-only status transition ledger |
| `booking_cancellation_requests` | `id`, `booking_id`, `scope_type` (BOOKING/PARTICIPANT), `participant_id` nullable, `requested_by_type`, `requested_by_user_id`, `reason_category`, `reason`, `status`, `requested_at`, `reviewed_by_user_id`, `reviewed_at`, `decision_reason`, `policy_evaluation_snapshot`, timestamps | Satu Booking dapat memiliki riwayat request; scope PARTICIPANT wajib menunjuk participant pada Booking yang sama; maksimal satu request aktif scope BOOKING per Booking atau scope PARTICIPANT per peserta; kedua scope tidak boleh aktif bersamaan pada Booking yang sama; pengajuan tidak otomatis membatalkan Booking; snapshot membekukan policy, tanggal Departure, nominal yang dibayar, dan perhitungan refund |
| `idempotency_records` | `id`, `scope`, `idempotency_key`, `request_hash`, `response_reference`, `expires_at`, `created_at` | Berlaku lintas use case mutatif; scope mencakup operasi dan identitas pemanggil; UNIQUE (`scope`, `idempotency_key`); response_reference adalah referensi hasil non-FK; payload berbeda dengan key sama ditolak |

Tepat satu dari `price_package_id` dan `private_trip_offer_id` wajib terisi pada Booking. Departure standar mengacu ke PricePackage; Departure Private Trip khusus boleh tidak memiliki `price_package_id` dan sumber harga khususnya tetap ditautkan melalui Booking ke PrivateTripOffer. Untuk satu Booking V1, `participant_count` merupakan snapshot jumlah BookingParticipant yang dibuat dari checkout slots saat Booking dibuat; nilainya tidak berkurang ketika peserta menjadi CANCELLED atau FORFEITED. Status peserta menentukan eligibility operasional, bukan mengubah jumlah awal Booking. `CapacityAllocation.capacity_units` dipisahkan dari `participant_count` dan hanya dapat disesuaikan melalui aksi Admin terotorisasi serta audit; tidak ada transfer slot otomatis. `price_package_id` dapat null untuk quotation khusus yang tidak berasal dari paket publik. Tidak ada penambahan/penggantian peserta otomatis setelah Booking dibuat.

### Private Trip dan Booking

- `private_trip_requests` menyimpan kebutuhan awal pelanggan.
- Admin dapat menerbitkan penawaran standar atau khusus.
- Penawaran yang diterima hanya dapat dikonversi satu kali menjadi Booking.
- Booking yang berasal dari penawaran menyimpan referensi `private_trip_offer_id` dan snapshot total/line item yang disetujui.
- Jadwal Private Trip dibuat atau ditetapkan sebelum alokasi kapasitas dan konversi Booking selesai.
- Permintaan atau penawaran yang belum diterima bukan Booking dan tidak muncul sebagai transaksi resmi.

## 9. Payment

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `payment_exceptions` | `id`, `booking_id` nullable, `payment_obligation_id` nullable, `payment_instruction_id` nullable, `provider_code`, `provider_reference`, `provider_event_reference`, `payment_stage`, `expected_amount`, `received_amount`, `currency`, `provider_occurred_at`, `received_at`, `exception_code`, `status`, `source_payload_hash`, `created_at` | Fakta receipt aktual yang belum diakui; hanya dibuat dari provider tepercaya atau rekonsiliasi Admin; tidak membuat PaymentTransaction atau alokasi peserta |
| `payment_exception_applications` | `id`, `payment_exception_id`, `payment_transaction_id`, `applied_amount`, `currency`, `created_by_user_id`, `created_at` | Menghubungkan satu/lebih receipt exception ke satu PaymentTransaction tahap yang nominalnya tepat; jumlah aplikasi per receipt tidak boleh melebihi received_amount; jumlah aplikasi per transaksi harus sama dengan amount transaksi |
| `payment_exception_resolutions` | `id`, `payment_exception_id`, `payout_attempt_id`, `resolution_code`, `resolved_amount`, `payout_reference`, `proof_media_asset_id`, `reason`, `resolved_by_user_id`, `resolved_at`, `created_at` | Ledger append-only; RETURN_FUNDS hanya setelah attempt sukses dan terhubung satu-ke-satu melalui FK; CLOSE_DUPLICATE/CLOSE_INVALID tidak mengakui cash-out; bukti `REFUND_PROOF` terikat pada payout attempt yang sama |
| `payment_obligations` | `id`, `booking_id`, `obligation_code`, `currency`, `amount_due`, `payment_plan`, `deposit_amount`, `deposit_due_at`, `balance_due_at`, `status`, `created_at` | FULL = 100%; DEPOSIT_AND_BALANCE is exactly 50% under M1B; participant payment allocations remain a separate M3A ledger |
| `payment_instructions` | `id`, `payment_obligation_id`, `payment_stage`, `amount_expected`, target additive `provider_code`, `provider_order_reference`, `payment_method`, immutable allowlisted `instruction_snapshot`, `provider_expires_at`, `valid_until`, `status` | NUN V1 Midtrans instruction; UNIQUE (provider_code, provider_order_reference); snapshot contains only safe Booker display values (e.g. VA/payment code/QR payload/redirect target), never secrets/raw payload/PII; immutable after issue |
| `payment_submissions` | `id`, `payment_obligation_id`, `payment_stage`, `submitted_amount`, `transfer_reference`, `transferred_at`, `proof_media_asset_id`, `status`, `submitted_at` | Generic manual-payment extension untuk instalasi lain; tidak digunakan pada NUN V1 Midtrans |
| `payment_verifications` | `id`, `payment_submission_id`, `decision`, `verified_amount`, `reason`, `verified_by_user_id`, `verified_at` | Generic manual-payment extension; tidak digunakan pada NUN V1 Midtrans |
| `payment_allocation_adjustments` | `id`, `adjustment_batch_id`, `booking_id`, `booking_participant_id`, `payment_transaction_id`, `allocation_id`, `amount_delta`, `currency`, `source_reference`, `reason`, `created_by_user_id`, `created_at` | Ledger koreksi append-only dalam batch zero-sum; setiap row wajib menunjuk allocation sumber yang cocok persis pada transaksi, Booking, peserta, dan currency; setiap batch mengalihkan alokasi antar peserta pada satu transaksi yang sama, tidak mengubah alokasi sumber, menjaga saldo peserta nonnegatif, dan mempertahankan total alokasi sama dengan nominal transaksi agregat |
| `payment_transactions` | `id`, `transaction_reference`, `payment_obligation_id`, target additive `payment_instruction_id`, generic `payment_submission_id`, `payment_stage`, `amount`, `currency`, target additive `provider_code`, `provider_reference`, `received_at`, `recorded_by_user_id` | Fakta uang agregat yang diakui dari event Midtrans tervalidasi; unique provider_code+provider_reference; linked to the exact PaymentInstruction; PaymentSubmission nullable only for generic manual extension; no human recorder for NUN V1 provider-originated transactions |
| `payment_transaction_participant_allocations` | `id`, `payment_transaction_id`, `booking_id`, `booking_participant_id`, `payment_stage`, `allocated_amount`, `currency`, `allocation_algorithm`, `allocation_version`, `created_at` | Ledger immutable untuk alokasi internal setiap transaksi agregat ke peserta; jumlah alokasi per transaksi harus sama persis dengan nominal transaksi sumber; bukan transaksi provider individual; FK komposit memastikan transaksi, Booking, dan peserta berasal dari Booking yang sama |
| `refunds` | `id`, `booking_id`, `booking_participant_id`, `payment_obligation_id`, `payment_transaction_id` legacy nullable, `booking_cancellation_request_id`, `departure_cancellation_resolution_id`, `requested_by_type`, `requested_by_user_id`, `refund_policy_snapshot_id` (FK ke immutable calculation snapshot dengan participant/Booking/currency ownership yang sama), `requested_amount`, `approved_amount`, `currency`, `reason`, `status`, `requested_at`, `decided_by_user_id`, `decided_at`, `decision_reason` | Satu Refund untuk peserta yang dibatalkan; FK komposit peserta+Booking; satu Refund dapat bersumber dari beberapa PaymentTransaction melalui join table; referensi `payment_transaction_id` tunggal dipertahankan sementara untuk kompatibilitas legacy dan tidak menjadi sumber canonical baru; cancellation sources mutually exclusive; bukan bukti payout |
| `refund_payment_transaction_sources` | `id`, `refund_id`, `payment_transaction_id`, `source_amount`, `currency`, `created_at` | Join sumber dana immutable dan menjadi reservation saat Refund REQUESTED; satu Refund dapat mengacu pada transaksi DP dan BALANCE; setiap PaymentTransaction sumber wajib memiliki PaymentTransactionParticipantAllocation untuk peserta pada Refund yang sama; SUM(source_amount) per Refund harus sama dengan `requested_amount` yang dihitung server dari `refund_policy_snapshot_id` immutable dan paid-share, serta tidak melebihi sisa refundable share alokasi setelah reservation Refund aktif lain. Snapshot wajib merekam policy version, departure date, cancellation effective timestamp, days-before-departure, refund percentage, paid-share basis, dan eligible amount; saat APPROVED, `approved_amount` wajib sama persis dengan `requested_amount`; Admin hanya approve/reject, bukan mengubah nominal. Payout aktual tetap sama persis dengan approved_amount. |
| `refund_payouts` | `id`, `refund_id`, `payout_sequence`, `amount`, `currency`, `payout_reference`, `proof_media_asset_id`, `paid_at`, `recorded_by_user_id`, `created_at` | One successful payout per Refund via M1D unique index; failed/retry attempts remain in `refund_payout_attempts` |
| `refund_payout_attempts` | `id`, `refund_id`, `attempt_number`, `intended_amount`, `currency`, `status`, `attempted_at`, `external_reference`, `failure_code`, `failure_reason`, `initiated_by_user_id`, `payout_id` | Histori percobaan sukses/gagal/retry; PENDING dapat menjadi UNKNOWN/SUCCEEDED/FAILED; UNKNOWN menahan retry sampai verifikasi eksternal menjadi SUCCEEDED/FAILED/EXTERNAL_DUPLICATE; status final terminal; retry attempt_number baru hanya setelah FAILED; SUCCEEDED menunjuk satu RefundPayout canonical; EXTERNAL_DUPLICATE menunjuk satu RefundPayoutException terverifikasi dan tidak menjadi payout canonical; FAILED/UNKNOWN tidak menjadi cash-out |
| `refund_payout_exceptions` (M3B2; Payment-owned PAY-014 / PAY-REFUND-020..022) | `id`, `refund_id`, `payout_attempt_id`, `external_provider`, `settlement_account_reference`, `external_transfer_reference`, `amount`, `currency`, `transferred_at`, `proof_media_asset_id` nullable sampai VERIFIED, `status`, `reason`, `recorded_by_user_id`, `verified_by_user_id` nullable sampai VERIFIED, `verified_at` nullable sampai VERIFIED, timestamps | Catatan append-only atas transfer eksternal tambahan yang terbukti sukses setelah satu RefundPayout canonical sudah ada; bukan RefundPayout kedua dan tidak mengubah Refund PAID. Hanya VERIFIED menjadi exceptional cash-out source; attempt terkait berstatus EXTERNAL_DUPLICATE, bukan SUCCEEDED canonical. Bukti REFUND_PROOF wajib sebelum VERIFIED. REJECTED bukan cash fact. Terpisah dari PAY-EXCEPTION-001. |
| `refund_policies` | `id`, `code`, `name`, `version`, `status`, `effective_from`, `effective_until` | Versi kebijakan; aturan aktif berdasarkan keputusan Owner 9 Desember 2026 |
| `refund_policy_rules` | `id`, `refund_policy_id`, `min_days_before_departure`, `max_days_before_departure`, `refund_percentage`, `fixed_deduction`, `sort_order` | Constraint rentang tidak tumpang tindih perlu divalidasi; rentang policy disimpan sebagai snapshot versi yang disetujui |
| `refund_policy_calculation_snapshots` (tersedia pada main) | `id`, `refund_policy_id`, `refund_policy_version`, `booking_id`, `booking_participant_id`, `departure_id`, `departure_at`, `cancellation_effective_at`, `policy_timezone`, `days_before_departure`, `refund_percentage`, `paid_share_amount`, `eligible_amount`, `currency`, `calculated_at` | Immutable calculation evidence per participant cancellation; records exact policy version, dates/timezone and paid-share basis used; one snapshot per Refund; backend calculates days and eligible amount; Admin cannot edit; 0% entitlement is recorded on cancellation/policy evaluation but creates no Refund/source reservation/payout.

### Pembatalan oleh NUN

Pembatalan Departure oleh operator dicatat terpisah dari permintaan pembatalan pelanggan. Setiap Booking terdampak memiliki resolution yang merekam pilihan pelanggan: refund 100% atau reschedule ke tanggal lain tanpa biaya tambahan. Refund selesai hanya setelah payout aktual tercatat; reschedule tidak menambah biaya pelanggan.

### Aturan pembayaran V1

- Setiap Booking memiliki satu PaymentObligation untuk total tagihannya; transaksi provider tetap agregat. Setiap transaksi terverifikasi dialokasikan secara internal ke peserta melalui ledger immutable agar paid-share, saldo, refund, dan forfeiture dapat dihitung per peserta.
- `FULL`: satu pembayaran yang diakui melunasi seluruh kewajiban.
- `DEPOSIT_AND_BALANCE`: satu pembayaran DP dan satu pembayaran pelunasan. Tidak ada tahap cicilan tambahan.
- DP `DEPOSIT_AND_BALANCE` selalu tepat 50% dari grand total; client hanya mengirim payment plan dan backend menghitung nominal DP. Satu pelunasan membayar seluruh sisa kewajiban. Tidak ada nominal bebas atau cicilan tahap ketiga.
- Untuk rencana DP, invariant database aktif pada `main` melalui M1B adalah `deposit_amount = ROUND(amount_due * 0.50, 2)`; `balance_amount = amount_due - deposit_amount`. Catatan bahwa CHECK legacy menerima rentang >=50% dan <100% merupakan snapshot historis sebelum M1B dan sudah disupersede. Backend menetapkan nominal tepat 50%; client tidak mengirim `depositPercentage`.
- Pembayaran yang diterima untuk tahap DEPOSIT harus sesuai nominal DP yang diwajibkan; pembayaran BALANCE harus sesuai sisa kewajiban. Nominal kurang/lebih masuk proses review dan tidak otomatis dianggap sebagai tahap selesai.
- Pada ekstensi generik pembayaran manual untuk instalasi lain, submission yang ditolak tidak menghasilkan PaymentTransaction dan pemesan dapat mengirim submission baru sesuai aturan. Alur ini tidak digunakan pada NUN V1 Midtrans.
- Pembayaran penuh dapat dicatat sebagai satu tahap FULL. DP dan pelunasan dicatat sebagai dua tahap terpisah.
- Constraint unik parsial memastikan maksimal satu PaymentTransaction yang diakui untuk masing-masing tahap FULL/DEPOSIT/BALANCE per kewajiban. UNIQUE pada `payment_submission_id` menjadi pertahanan tambahan hanya untuk ekstensi generik pembayaran manual; tidak ada submission/bukti pelanggan pada NUN V1 Midtrans.
- Status PaymentObligation dihitung dari amount_due dan PaymentTransaction yang diakui; Refund adalah lifecycle terpisah dan tidak mengurangi status pembayaran yang telah diakui. Jangan mempercayai angka yang dikirim frontend.
- Booking dikonfirmasi sesuai kebijakan setelah pembayaran penuh atau DP yang sah diverifikasi. Pelunasan tetap memiliki deadline dan status tersendiri.
- Kebijakan refund yang berlaku saat Booking dibuat dibekukan pada `booking_refund_policy_snapshots`; perubahan kebijakan baru tidak mengubah transaksi lama.
- Pembayaran terlambat atau melebihi tagihan masuk proses review; tidak otomatis menghidupkan Booking yang sudah kedaluwarsa/dibatalkan.

### Kebijakan Refund Peserta — CONFIRMED 9 Desember 2026

Kebijakan pembatalan peserta telah ditetapkan Owner pada 9 Desember 2026 dan mengikuti acuan Tigadewa: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, dan di bawah H-7 termasuk H-0 refund 0% dari nominal yang telah dibayar untuk peserta terkait. Reschedule maksimal satu kali, diajukan minimal H-7 sebelum jadwal awal, tanpa biaya tambahan, mengikuti ketersediaan, dan harga sama. Pembatalan satu peserta dari satu Booking hanya memengaruhi peserta tersebut; slotnya hangus dan tidak dialihkan otomatis. Pelunasan yang tidak selesai sampai H-3 menyebabkan peserta, slot, dan seluruh dana yang telah dibayarkan hangus tanpa refund. Pembatalan oleh NUN tetap terpisah: refund 100% dana yang diterima atau reschedule tanpa biaya tambahan.

Refund peserta mengikuti policy snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait. Satu Refund memiliki satu payout sukses; multiple successful payout tidak diaktifkan. Kebijakan yang berlaku saat Booking dibuat dibekukan pada `booking_refund_policy_snapshots`; perubahan policy baru tidak mengubah transaksi lama. Checkout berbayar production hanya dapat diaktifkan jika policy yang disetujui sudah dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot. Target SLA refund publik belum dijanjikan dan tidak menghambat pencatatan refund/payout internal. Pelepasan kapasitas, atribusi nominal pembayaran agregat ke peserta, dan rekonsiliasi ledger merupakan tanggung jawab engineering ZiroCraft; desain ledger internal peserta telah disetujui.

## 10. Operations dan Kru

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `trip_executions` | `id`, `departure_id`, `status`, `started_at` (required), `completed_at`, `summary` | UNIQUE (`departure_id`) and composite UNIQUE (`id`, `departure_id`) for CrewAssignment FK; dibuat saat Departure benar-benar dimulai; Departure yang dibatalkan sebelum mulai tidak memiliki TripExecution; completed_at nullable sampai eksekusi berakhir |
| `crew_profiles` | `id`, `full_name`, `public_bio`, `phone_private`, `status`, timestamps | Profil kru; bukan akun login; private phone hanya melalui permission/audit terpisah |
| `crew_assignments` | `id`, `trip_execution_id`, `crew_profile_id`, `assignment_role`, `notes`, timestamps | Existing execution-bound actual crew fact pada schema `main`; no Departure roster source link. Tidak digunakan/dibuat/diekspose pada NUN V1; deferred di luar scope roster sederhana |
| `operational_notes` | `id`, `trip_execution_id`, `category`, `content`, `created_by_user_id`, `created_at` | Execution-scoped operational notes; restricted access |
| `operational_checklists` | `id`, `name`, `scope`, `is_active` | Template checklist hanya untuk ON_TRIP/POST_TRIP; scope PRE_TRIP ditolak oleh DB CHECK |
| `checklist_items` | `id`, `operational_checklist_id`, `label`, `sort_order`, `is_required` | Item template checklist eksekusi ON_TRIP/POST_TRIP; tidak ada snapshot PRE_TRIP atau workflow readiness |
| `checklist_records` | `id`, `trip_execution_id`, `checklist_item_id`, `checklist_name_snapshot`, `scope_snapshot`, `item_label_snapshot`, `sort_order_snapshot`, `is_required_snapshot`, `status`, `notes`, `completed_by_user_id`, `completed_at`, `created_at` | UNIQUE (`trip_execution_id`, `checklist_item_id`); snapshot template/item mencegah perubahan template mengubah makna checklist historis |
| `departure_crew_roster_entries` | SG-004 target: Departure, CrewProfile, editable role label, optional note, creator/updater User FKs, timestamps, mandatory version (optimistic concurrency) | Record roster saat ini yang terpisah; keunikan (Departure, CrewProfile, role label) setelah normalisasi, CrewProfile ACTIVE diperiksa dalam transaksi application yang dikunci; tidak ada status konfirmasi/lifecycle, katalog CrewRole, otomasi overlap/buffer, atau handoff TripExecution; persistence DepartureCrewRosterEntry dan CrewProfile telah tersedia pada `main` melalui M2E |
| `departure_history_records` | Existing: `id`, `departure_id`, `trip_execution_id`, `revision_number`, `snapshot_data`, `captured_at`, `captured_by_user_id`, `created_at`; V1 does not add attendance revision semantics | Snapshot final jadwal, produk/format, Meeting Point, itinerary, kru, dan fakta operasional; UNIQUE (`departure_id`, `revision_number`); append-only; revision > 1 memerlukan reason |
| `departure_history_participants` | Field existing: `id`, `departure_history_record_id`, `participant_id`, `participant_reference_snapshot`, `booking_reference_snapshot`, `was_present`, `actually_departed`, `attendance_recorded_at`; kolom nullable yang sudah ada tetap dipertahankan pada schema fisik tetapi tidak diisi oleh V1; snapshot peserta hanya merepresentasikan referensi pendaftaran | Snapshot referensi peserta terdaftar yang immutable; tidak mencatat kehadiran fisik atau keberangkatan aktual; tidak menyimpan nama/NIK/binary evidence |
| `data_retention_policies` | `id`, `data_category`, `policy_version`, `retention_basis`, `retention_days` (legacy), `retention_duration_value`, `retention_duration_unit` (DAY/MONTH/YEAR), `retention_action`, `effective_from`, `effective_until`, `status`, `approved_by_user_id`, `created_at` | Policy versioned per kategori. Baseline main masih memakai retention_days nullable, CHECK days mengizinkan NULL atau nilai >= 0, dan ACTIVE approval guard mensyaratkan retention_days NOT NULL + basis + approver; target migration menambah canonical duration value+unit untuk kalender bulan/tahun, backfill hanya legacy positive days menjadi value + DAY, mengarantina NULL/0/invalid, lalu mengubah ACTIVE gate agar memerlukan duration value > 0 + unit + basis + approver; tidak ada auto-delete sebelum policy ACTIVE tervalidasi |

| `retention_subjects` (target additive; belum ada di `main`) | `id`, `subject_type`, typed `participant_id` / `booking_id` / `media_asset_id` (MEDIA_ASSET target additive), `created_at`, `source_detached_at` | Registry tanpa salinan PII; tepat satu typed source FK aktif sesuai subject_type; seluruh pointer boleh NULL hanya setelah source_detached_at terisi; tombstone non-PII dipertahankan |
| `retention_assignments` (target additive; belum ada di `main`) | `id`, `retention_subject_id`, `data_category`, `policy_id`, `policy_version`, `retention_basis_snapshot`, `retention_action_snapshot`, `retention_duration_value_snapshot`, `retention_duration_unit_snapshot`, `retention_started_at`, `due_at`, `status`, `attempt_count` (monotonic lease fencing generation), `next_attempt_at`, `lease_owner`, `lease_until`, retry/completion, propagation target/completed counts | Satu jadwal per subject/category/policy version; composite FK memastikan policy_id/category/version cocok; immutable policy duration value+unit snapshot; MONTH/YEAR dihitung kalender, bukan fixed 30/365-day approximation; policy baru tidak mengubah assignment lama; status PENDING/PROCESSING/RETRY/ON_HOLD/PROPAGATION_PENDING/COMPLETED/WAIVED; lease claim di-commit dalam transaksi pendek sebelum RetentionSubject lock; state transition wajib conditional pada lease_owner/lease_until/attempt_count; status/due date menjadi sumber worker |

**Baseline `main` vs target migration:** `data_retention_policies` sudah ada dengan UNIQUE `(data_category, policy_version)`; UNIQUE `(id,data_category,policy_version)` adalah target additive untuk FK komposit. `legal_hold_subjects` pada `main` masih memakai polymorphic `(subject_type,subject_id)`; FK langsung `retention_subject_id` merupakan target migration, bukan kondisi saat ini. `retention_subjects` dan `retention_assignments` juga belum ada di `main`. Migrasi harus memetakan legacy hold hanya jika subject dapat di-resolve secara deterministik; hold yang tidak dapat dipetakan dikarantina dan destructive worker tetap nonaktif sampai disposition disetujui.

**NUN V1 business retention input:** operational participant trip data minimum 12 calendar months after trip completion (`12 MONTH`); this is not an instruction to auto-delete exactly at due date. Requests for erasure are assessed by category, lawful/operational necessity, Legal Hold, and audit obligations. Non-trip Booking terminal lifecycle needs a separately mapped start event; no policy activation without that event.

**Keputusan desain engineering:** assignment dibuat trusted lifecycle service dari retention-start event kategori. `data_retention_policies` menyediakan UNIQUE `(id,data_category,policy_version)` sebagai target FK komposit; policy ACTIVE wajib duration + approver. Legal Hold Subject menunjuk `retention_subject_id` dengan FK langsung, bukan polymorphic subject pointer. Create/close/worker lock RetentionSubject dahulu, lalu LegalHoldSubject dan LegalHoldCase. Hold sebelum destructive DB commit menghentikan tindakan; hold setelahnya menghentikan propagation eksternal tersisa. Setelah DELETE/ANONYMIZE, source pointer dilepas; untuk ARCHIVE, pointer dilepas hanya setelah archive target tersimpan dan diverifikasi; tombstone non-PII tetap; setiap external target memiliki satu OutboxMessage idempoten dengan opaque reference tanpa PII; propagation counts harus seimbang dan seluruh target PROCESSED sebelum COMPLETED. Missing assignment/provenance, invalid due date, hold uncertainty, atau propagation partial = fail-closed/retry.

**Batas:** engineering menetapkan struktur/lifecycle; NUN/legal owner tetap menetapkan durasi, dasar hukum, kategori, dan pengecualian sebelum policy ACTIVE.
| `restricted_evidence_records` | `id`, `participant_id`, `booking_id`, `evidence_type`, `storage_key`, `encryption_key_reference`, `checksum`, `retention_policy_id`, `retention_basis`, `retained_until`, `created_at`, `created_by_user_id` | RestrictedEvidenceRecord tidak digunakan untuk foto KTP pada NUN V1; tidak ada satu KTP_FRONT per peserta/Booking. Jika Core mempertahankan evidence generik untuk tenant lain, asosiasi harus mengikuti policy tenant dan tidak aktif pada checkout NUN. FK peserta/Booking ON DELETE RESTRICT sampai bukti dihapus/anonymized secara sah; akses sangat terbatas; bukan media CMS publik; retensi harus punya dasar terdokumentasi |
| `legal_hold_cases` | `id`, `case_reference`, `reason`, `authority_reference`, `status`, `opened_at`, `opened_by_user_id`, `closed_at`, `closed_by_user_id` | Legal Hold menangguhkan penghapusan hanya untuk data yang tercakup; alasan/dasar, aktor, dan penutupan tercatat |
| `legal_hold_subjects` (target additive replacement; baseline `main` masih polymorphic `subject_type` + `subject_id`) | `id`, `legal_hold_case_id`, `retention_subject_id`, `created_at` | FK langsung ke RetentionSubject; UNIQUE (legal_hold_case_id, retention_subject_id); hanya subject tertaut yang ditahan; setiap perubahan diaudit |

Tiga lapisan: Operational Database, Departure Historical Records, dan Restricted Evidence Archive. Audit log terpisah dan bukan salinan data peserta. Setelah tujuan/kewajiban berakhir, data pribadi dihapus atau dianonimkan secara terkontrol. Backup memiliki siklus retensi terbatas dan bukan arsip permanen. Legal Hold hanya berlaku pada subject dan periode yang tercatat.

## 11. Finance

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `expense_categories` | `id`, `code`, `name`, `is_active` | `code` unik |
| `expenses` | `id`, `expense_category_id`, `amount`, `currency`, `occurred_at`, `description`, `status`, `attachment_media_asset_id`, `created_by_user_id` | FK kategori; nominal positif |
| `finance_adjustments` | `id`, `reference_type`, `reference_id`, `amount`, `currency`, `reason`, `created_by_user_id`, `created_at` | Append-only; tidak mengubah sumber Booking/Payment |
| `reconciliation_records` (M3C typed-source refinement tersedia pada main) | `id`, `source_type`, nullable `payment_transaction_id`, `refund_payout_id`, `refund_payout_exception_id`, `payment_exception_resolution_id`, `statement_provider`, `settlement_account_reference`, `statement_line_reference`, `reconciled_amount`, `currency`, `reconciled_at`, `reference_note`, `creation_channel`, `import_batch_reference`, `import_row_reference`, `import_payload_hash`, `created_by_workload_id`, `reconciled_by_user_id`, `idempotency_record_id` | CHECK exactly one typed source FK by `source_type` (`PAYMENT_TRANSACTION`, `REFUND_PAYOUT`, `REFUND_PAYOUT_EXCEPTION`, `PAYMENT_EXCEPTION_RETURN`); exception-return only references finalized RETURN_FUNDS; refund-payout-exception only references VERIFIED duplicate-transfer exception; UNIQUE statement/provider/account tuple; positive amount; source currency match; ADMIN requires user actor + non-empty reference_note and NULL import provenance; SYSTEM_IMPORT is internal workload-only, requires workload identity + batch/row/payload-hash provenance and NULL user actor/reference_note; idempotency mandatory for both; cumulative source ceiling under source-row lock; append-only, no source mutation/cash recognition; typed-source refinement, migration, dan runtime M3C tersedia pada `main`; parser statement provider-spesifik dan Finance export M3D tetap terpisah |
| `reconciliation_reversals` (M3C tersedia pada main) | `id`, `reconciliation_record_id`, `reversed_amount`, `reason`, `evidence_reference`, `reversed_by_user_id`, `created_at`, `idempotency_record_id` | Tepat satu full reversal per match; nominal sama persis dengan original; append-only; original match dan statement-line identity tetap ada; reversal mengurangi net source ceiling tanpa melepas identity statement line; reason/evidence/actor/idempotency wajib |
| `finance_report_export_jobs` (target additive; M3D setelah M3C) | `id`, `report_key`, `requested_by_user_id`, `tenant_scope_snapshot`, `resource_scope_snapshot`, `normalized_filters`, `currency_scope`, `date_basis_snapshot`, `metric_definition_version`, `output_format`, `status`, `lease_owner`, `lease_token`, `lease_until`, `attempt_count`, `next_attempt_at`, `data_as_of`, `row_count`, `storage_key`, `checksum`, `failure_code`, `idempotency_record_id`, `created_at`, `started_at`, `completed_at`, `expires_at` | Snapshot requester/tenant/resource/filter/metric immutable; QUEUED/RUNNING/SUCCEEDED/FAILED/EXPIRED; database-time lease/fencing; data_as_of/row count/checksum/private encrypted artifact hanya setelah SUCCEEDED; requester-only dengan permission/resource-scope recheck; expiry dan cleanup idempotent; no public/signed URL; artefak report terpisah dari MediaAsset dan Finance proof archive; belum ada di Prisma/migration main |
| `finance_evidence_archives` (target additive; belum ada di `main`) | `id`, `media_asset_id`, `archive_generation`, `archive_storage_key`, `archive_object_version`, `archive_checksum_sha256`, `byte_length`, `mime_type`, `encryption_key_reference`, `source_storage_object_version`, `verification_status`, `copied_at`, `verified_at`, `created_at` | FK RESTRICT ke MediaAsset; CHECK archive_generation > 0 dan byte_length > 0; verification_status dibatasi COPY_PENDING/VERIFY_PENDING/VERIFIED/QUARANTINED; verified_at terisi iff VERIFIED; immutable generation per source object version; private encrypted version-pinned archive; VERIFIED terminal; metadata wajib lengkap; hanya VERIFIED exact-source-version boleh mendukung proof read/original cleanup; tidak ada public URL |
| `finance_evidence_archive_sources` (target additive; belum ada di `main`) | `id`, `finance_evidence_archive_id`, `media_asset_id`, tepat satu dari `refund_payout_id` / `refund_payout_exception_id` / `payment_exception_resolution_id` / `expense_id`, `created_at` | Composite FK archive id + media_asset_id; typed source FK RESTRICT; deferred guard membuktikan source row menunjuk MediaAsset yang sama; mapping lengkap sama dengan seluruh live Finance FK consumers sebelum VERIFIED; immutable per archive generation |

Finance V1 adalah pencatatan biaya dan laporan dasar. Modul ini bukan buku besar akuntansi, payroll, atau sistem pajak.

## 12. Notification, Audit, dan Dukungan Platform

| Tabel | Kolom penting | Relasi dan aturan |
|---|---|---|
| `outbox_messages` | `id`, `deduplication_key`, `event_type`, `event_version`, `aggregate_type`, `aggregate_id`, `payload`, `status`, `attempt_count`, `available_at`, `lease_owner`, `lease_until`, `last_error`, `processed_at`, `dead_lettered_at` | UNIQUE deduplication_key; event versioned; worker memakai lease dan `SKIP LOCKED`; at-least-once delivery dengan consumer idempotent; media lifecycle internal commands: `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, `finance.evidence.original_delete.requested.v1`; payload opaque IDs/version-generation only, DB reload authoritative facts; no storage key/provider locator/signed URL/binary/PII; reservation + Outbox atomic, deterministic deduplication, DB-time lease/fencing, bounded retry/dead-letter, guarded replay |
| `notification_templates` | `id`, `code`, `channel`, `subject_template`, `body_template`, `is_active` | UNIQUE (`code`, `channel`) |
| `notification_deliveries` | `id`, `outbox_message_id`, `recipient`, `recipient_normalized`, `channel`, `status`, `provider_reference`, `delivered_at` | Satu delivery per pesan/penerima/kanal; recipient_normalized menyimpan bentuk kanonis sesuai channel; UNIQUE (outbox_message_id, recipient_normalized, channel) |
| `notification_delivery_attempts` | `id`, `notification_delivery_id`, `attempt_number`, `status`, `provider_reference`, `error_code`, `error_detail`, `attempted_at`, `next_attempt_at` | UNIQUE (`notification_delivery_id`, `attempt_number`); append-only untuk jejak retry |
| `audit_events` | `id`, `actor_type`, `actor_user_id`, `actor_reference`, `action`, `entity_type`, `entity_id`, `subject_type`, `subject_id`, `request_id`, `outcome`, `reason`, `legal_basis_reference`, `source_ip`, `user_agent`, `before_data`, `after_data`, `metadata`, `created_at` | Append-only; HUMAN terikat ke User; SYSTEM_WORKER/PROVIDER/BOOTSTRAP memakai actor_reference tanpa User palsu; pisahkan actor, target, dan subject; action-specific payload allowlist, request/job correlation, redaksi PII/secrets |
| `app_settings` | `id`, `setting_key`, `setting_value`, `updated_by_user_id`, `updated_at` | Hanya konfigurasi non-secret; `identity.bootstrap.owner.completed` adalah marker completion + operation reference non-secret untuk first Owner; bukan credential/bypass; rahasia berada di secret manager/env |

## 13. Constraint dan indeks penting

Constraint berikut wajib ada atau memiliki perlindungan setara di application transaction:

1. UNIQUE `travel_products.slug`, `destinations.slug`, `experience_categories.slug`, `bookings.booking_reference`, `booking_participants.participant_reference`, `payment_transactions.transaction_reference`, `departures.departure_reference`, dan `users.normalized_email`.
2. UNIQUE (`travel_product_id`, `code`) pada `price_packages`.
3. UNIQUE (`departure_id`, `meeting_point_id`) pada titik kumpul keberangkatan.
4. CHECK `capacity_total >= 0`, `capacity_allocated >= 0`, dan `capacity_allocated <= capacity_total`.
5. CHECK `participant_count > 0`, `capacity_units > 0`, kuantitas item > 0, dan nominal transaksi/refund tidak negatif.
6. UNIQUE partial index pada `capacity_allocations(booking_id) WHERE status = 'ACTIVE'`; riwayat alokasi lama tetap disimpan saat reschedule atau pelepasan kapasitas.
7. UNIQUE komposit yang diperlukan sebagai target FK: `departures(id, travel_product_id)`, `departures(id, travel_product_id, price_package_id)`, `price_packages(id, travel_product_id)`, `price_packages(id, currency)`, `price_packages(id, travel_product_id, currency)`, `bookings(id, travel_product_id, currency, grand_total)`, `itinerary_variants(id, travel_product_id, price_package_id)`, dan `departure_meeting_points(departure_id, meeting_point_id)`. CapacityAllocation tidak memerlukan unique/FK pasangan Booking–Departure karena RELEASED allocation boleh menunjuk Departure historis.
8. FK komposit memastikan paket pada Departure milik produk yang sama dan Departure pada Booking milik produk yang sama. CapacityAllocation memakai FK independen ke Booking dan Departure; allocation ACTIVE harus cocok dengan `Booking.departure_id` melalui transaksi/reconciliation, sedangkan allocation RELEASED boleh menunjuk Departure historis.
9. Terapkan UNIQUE (`private_trip_request_id`, `revision_number`) pada `private_trip_offers` serta UNIQUE partial index pada `private_trip_offers(private_trip_request_id) WHERE status = 'ACCEPTED'` agar satu Request hanya memiliki satu Offer yang diterima. Terapkan UNIQUE partial index pada `bookings(private_trip_offer_id) WHERE private_trip_offer_id IS NOT NULL` agar satu Offer tidak menghasilkan lebih dari satu Booking.
10. UNIQUE `payment_verifications(payment_submission_id)` dan `payment_transactions(payment_submission_id)` hanya untuk generic manual-payment extension; NUN V1 Midtrans mengakui transaksi dari provider event dengan idempotency key dan unique provider reference.
11. UNIQUE `(payment_obligation_id, payment_stage)` pada `payment_transactions`; tabel ini hanya menyimpan transaksi yang sudah diakui. Ledger alokasi peserta harus memiliki UNIQUE `(payment_transaction_id, booking_participant_id)` dan jumlah alokasi per transaksi sama dengan nominal transaksi sumber. Validasi transaksi memastikan tahap sesuai `payment_plan`.
12. UNIQUE `booking_price_snapshots.booking_id` dan `payment_obligations.booking_id` pada V1.
13. UNIQUE (`scope`, `idempotency_key`) pada `idempotency_records` lintas use case mutatif.
14. FK dan aturan ON DELETE RESTRICT untuk transaksi, pembayaran, audit, dan master yang sudah direferensikan. Jangan cascade-delete data keuangan atau pemesanan.
15. UNIQUE (`booking_refund_policy_snapshots.booking_id`) agar snapshot kebijakan refund per Booking tidak tergandakan.
16. Implemented main CHECK: `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE; FULL tidak membutuhkan `deposit_amount`. Balance adalah sisa kewajiban. M1B pada `main` menegakkan DP tepat 50%, sesuai keputusan bisnis CLOSED; tidak ada rentang minimum atau pilihan persentase lain.
17. CHECK rentang tanggal, masa berlaku penawaran, dan jumlah minimum/maksimum peserta valid.
18. CHECK `approved_amount IS NULL OR approved_amount = requested_amount`; `requested_amount > 0` adalah nominal eligible hasil policy snapshot yang dihitung server. Saat status APPROVED, `approved_amount` wajib sama dengan `requested_amount`; REJECTED tidak memiliki payout. Total reservation/refund tidak boleh melebihi paid-share dan pembayaran bersih; pemeriksaan agregat dilakukan dalam transaksi dengan mengunci kewajiban/transaksi terkait.
19. CHECK `payment_stage` terhadap `payment_plan`: FULL hanya untuk FULL, DEPOSIT/BALANCE hanya untuk DEPOSIT_AND_BALANCE.
20. UNIQUE (`data_category`, `policy_version`) dan partial UNIQUE satu ACTIVE policy per `data_category` pada `data_retention_policies`.
21. UNIQUE (`travel_product_id`, `revision_number`) dan UNIQUE (`id`, `travel_product_id`) pada `travel_product_revisions`; published_revision_id harus berasal dari produk yang sama.
22. `public_private_trip_request_access_grants` tersedia melalui M2A dengan UNIQUE (`access_token_hash`), partial UNIQUE satu grant aktif per Request, dan indeks expiry/revocation; `public_booking_access_grants` tersedia melalui M2A dengan UNIQUE (`booking_id`) dan UNIQUE (`access_token_hash`). Persistence tersedia pada main; runtime cookie/route tetap perlu diverifikasi.
23. `refund_payouts` memiliki UNIQUE (`refund_id`) untuk satu payout sukses per Refund; UNIQUE (`refund_id`, `payout_sequence`) tetap dipertahankan untuk kompatibilitas urutan historis. Constraint dan uji konkurensi M1D sudah tersedia pada `main`; populated-data preflight tetap wajib sebelum deployment.
24. Target Team Directory memiliki UNIQUE lower(`slug`), partial UNIQUE satu DRAFT per profil, partial UNIQUE satu PORTRAIT per revision, dan indeks filter/urutan (`category_code`, `status`, `sort_order`, `id`); seluruh tabel TeamMemberProfile tetap target additive, belum ada pada main.

Indeks query utama:
- `departures(travel_product_id, starts_at, status)`.
- `departures(status, booking_closes_at)` untuk pencarian keberangkatan yang menerima booking.
- `capacity_allocations(departure_id, status)`.
- `bookings(booker_id, created_at DESC)`, `bookings(departure_id, status)`, dan `bookings(status, created_at DESC)`.
- `booking_participants(booking_id)`.
- `payment_obligations(status, balance_due_at)`.
- `payment_submissions(status, submitted_at)`.
- `payment_transactions(payment_obligation_id, received_at)`.
- `payment_transaction_participant_allocations(booking_participant_id, created_at)`.
- `refunds(status, requested_at)`.
- Target additive `public_private_trip_request_access_grants(expires_at, revoked_at)` untuk pencarian grant kedaluwarsa/dicabut.
- Branch PR #137 menambahkan `team_member_profiles(category_code, status, sort_order, id)` untuk filter dan urutan direktori; belum tersedia pada `main` sebelum merge.
- `outbox_messages(status, available_at)`.
- Indeks unik slug dan kode yang telah disebutkan.

Indeks tambahan harus didasarkan pada query nyata dan EXPLAIN ANALYZE, bukan dibuat untuk setiap kolom secara otomatis.

## 14. Transaksi dan konkurensi yang wajib

### Booking Open Trip

Dalam satu transaksi:
1. Validasi idempotency key dan payload.
2. Ambil ulang harga/keberangkatan yang masih berlaku.
3. Alokasikan jumlah peserta melalui conditional update atau row lock pada Departure.
4. Buat Booking, peserta, add-on, snapshot harga, satu PaymentObligation, dan CapacityAllocation.
5. Simpan status history, audit, serta outbox.
6. Commit.

Jika satu langkah wajib gagal, seluruh perubahan termasuk kapasitas rollback.

### Booking Private Trip

Dalam satu transaksi setelah penawaran disetujui:
1. Kunci penawaran dan pastikan belum digunakan/kedaluwarsa.
2. Pastikan jadwal dan konfigurasi kapasitas tersedia.
3. Alokasikan unit GROUP atau unit yang dikonfigurasi pada Departure.
4. Buat Booking dan peserta, snapshot penawaran, PaymentObligation, CapacityAllocation, serta perubahan status penawaran.
5. Commit dan kirim notifikasi melalui outbox.

PaymentInstruction NUN V1 menyimpan provider code, provider order reference, payment method, expiry provider, dan allowlisted instruction snapshot (mis. display value Virtual Account/payment code/QR payload/redirect target sesuai metode yang diaktifkan). Snapshot bersifat immutable setelah diterbitkan dan hanya memuat data yang aman ditampilkan kepada Booker; merchant secret, auth token, raw provider response/webhook, dan PII tidak boleh disimpan di dalamnya. PaymentTransaction terhubung ke PaymentInstruction yang dibayar serta menyimpan provider code + unique provider transaction reference. Kolom provider/instruction linkage merupakan target migration additive terhadap baseline.

### Pengakuan pembayaran Midtrans

Dalam satu transaksi setelah provider callback/status tervalidasi, lock mengikuti urutan IdempotencyRecord provider event → Departure → Booking → PaymentObligation → PaymentInstruction/provider-reference claim → PaymentTransaction → participant allocation rows. PaymentSubmission/PaymentVerification tidak digunakan NUN V1. Buat PaymentTransaction hanya untuk provider transaction reference unik dengan status sukses, nominal, currency, dan stage yang cocok; alokasi peserta, status kewajiban/Booking, AuditEvent, dan Outbox harus commit atomik. Callback duplikat mengembalikan hasil idempoten; mismatch/late/terminal Booking masuk PaymentException tanpa reaktivasi otomatis.

### Generic manual-payment extension

PaymentSubmission dan PaymentVerification tetap model generik untuk instalasi lain yang memilih pembayaran manual, tetapi tidak menjadi bagian dari NUN V1 Midtrans.
### Pembatalan dan refund

Pembatalan Booking, pelepasan kapasitas, keputusan refund, dan pembayaran refund merupakan proses berbeda. Pelepasan kapasitas terjadi pada transisi pembatalan yang sah dan idempoten. Refund baru berstatus selesai setelah dana benar-benar dikembalikan dan referensinya dicatat. Persetujuan refund harus mengunci kewajiban/transaksi terkait dan menghitung total refund selesai serta yang sudah disetujui/menunggu payout agar akumulasi tidak melampaui pembayaran bersih yang diterima.

## 15. Status keputusan bisnis NUN

Tidak ada keputusan bisnis yang saat ini menunggu konfirmasi untuk desain sistem Core V1. Penanganan peserta dan remedy komersial setelah TripExecution ABORTED merupakan SOP/internal NUN di luar workflow Core. Core hanya mencatat lifecycle ABORTED dan Departure History; tidak ada workflow remedy, refund/kompensasi/reschedule otomatis, atau perubahan Booking, Payment, Refund, maupun CapacityAllocation. Unpaid remainingAmount peserta CANCELLED sebelum H-3 dikeluarkan dari collectibleBalance dan tidak dialihkan ke peserta lain; paid-share mengikuti refund policy snapshot. Kontak resmi, brand asset, dan dokumen merchant Midtrans merupakan materi onboarding. Domain dan hosting dibayar terpisah dari harga pembangunan Rp7.800.000. SLA refund publik tidak dijanjikan.

Masa berlaku instruksi BALANCE, jendela resubmission, atribusi pembayaran agregat per peserta, pelepasan kapasitas, locking, rekonsiliasi kas/bank, PostgreSQL/collation/connection pool, dan strategi migration merupakan keputusan engineering ZiroCraft.

## 16. Kriteria konsistensi dan implementasi

- Seluruh keputusan yang sudah disepakati tercermin konsisten di tabel dan transaksi.
- Tidak ada tabel `tenant_id` untuk isolasi antarinstalasi.
- Open Trip menghitung unit kapasitas dari peserta; Private Trip dapat menghitung unit rombongan.
- Satu Booking hanya memiliki satu produk perjalanan utama dan satu jadwal pada V1.
- Add-on menjadi baris terpisah dan masuk ke snapshot harga.
- Private Trip standar dan quotation khusus memiliki jalur harga yang jelas.
- Satu kewajiban pembayaran mendukung FULL atau DEPOSIT_AND_BALANCE, tanpa cicilan bertahap.
- Submission, verification, transaction, dan refund tidak tercampur.
- Refund dapat dikonfigurasi dan tidak mengunci angka kebijakan yang belum disetujui.
- FK, CHECK, UNIQUE, indeks, retensi, dan aturan transaksi dapat diuji.


## Lampiran A. Penguatan integritas yang diwujudkan pada DDL

Bagian ini merupakan hasil review teknis terhadap rancangan logis. Ketentuan berikut menjadi dasar constraint, indeks, dan transaksi pada Prisma baseline migration 0001 serta SQL integrity migration 0002. Pengujian perilaku runtime tetap dilanjutkan melalui integration/concurrency tests.

### A.1 Sumber harga Booking

- Booking standar harus memiliki referensi paket harga dan tidak memiliki referensi penawaran khusus.
- Booking hasil Private Trip quotation harus memiliki referensi penawaran yang telah diterima dan tidak menggunakan paket harga publik sebagai sumber total transaksi.
- Terapkan CHECK pada baris Booking untuk memastikan tepat satu sumber harga: `(price_package_id IS NOT NULL) <> (private_trip_offer_id IS NOT NULL)`. Jika ada jenis booking khusus lain, modelkan eksplisit sebelum melonggarkan aturan ini.
- Tambahkan UNIQUE pada `bookings.private_trip_offer_id` dengan kondisi tidak NULL agar satu penawaran tidak menghasilkan lebih dari satu Booking.
- Validasi bahwa produk, tipe partisipasi, paket, keberangkatan, dan penawaran saling cocok dilakukan dalam use case transaksi; FK biasa tidak cukup untuk memvalidasi kesesuaian lintas entitas.
- Konversi penawaran menjadi Booking harus mengunci baris penawaran yang masih berstatus SENT dan belum kedaluwarsa, memvalidasi hak pelanggan untuk menerima, lalu dalam transaksi atomik membuat Booking, snapshot harga, kewajiban pembayaran, alokasi kapasitas, serta mengubah status offer menjadi ACCEPTED dan mengisi accepted_at.

### A.2 Kapasitas dan konkurensi

- Pilih satu sumber kebenaran operasional. Untuk V1, `departures.capacity_allocated` boleh dipakai sebagai counter terdenormalisasi hanya jika setiap perubahan counter dan `capacity_allocations` selalu berada dalam transaksi database yang sama.
- Pola alokasi wajib melakukan conditional update: tambah unit hanya jika `capacity_allocated + requested_units <= capacity_total`; jika tidak ada baris yang diperbarui, pemesanan gagal karena kuota tidak tersedia.
- Baris Departure harus dikunci atau diperbarui secara atomik sebelum membuat alokasi aktif. Jangan menghitung sisa kuota dengan SELECT biasa lalu INSERT tanpa locking/conditional update.
- Tambahkan CHECK bahwa `capacity_unit` hanya bernilai PARTICIPANT atau GROUP, dan `capacity_allocated <= capacity_total`. Konsistensi nilai `capacity_allocated` dengan jumlah alokasi aktif merupakan invariant lintas baris yang dijaga transaksi dan diverifikasi oleh reconciliation test/job.
- Partial unique index satu alokasi aktif per Booking tetap diperlukan. Tambahkan indeks yang mendukung pencarian alokasi aktif berdasarkan Departure.
- Reschedule harus mengalokasikan kuota Departure tujuan sebelum melepas kuota asal, dalam satu transaksi. Jika alokasi tujuan gagal, alokasi asal tidak boleh berubah.
- Perubahan jumlah peserta harus menghitung ulang unit sesuai capacity_unit Departure dan memperbarui peserta serta counter dalam satu transaksi.
- Validasi lintas tabel bahwa OPEN_TRIP memakai PARTICIPANT dan PRIVATE_TRIP memakai unit konfigurasi yang diizinkan dilakukan oleh domain Scheduling saat Departure dibuat/diubah.

### A.3 Pembayaran dan kewajiban

- Satu PaymentObligation V1 per Booking tetap menjadi batas model. Tahap pembayaran yang sah adalah FULL saja, atau DEPOSIT lalu BALANCE saja; FULL tidak boleh bercampur dengan DEPOSIT/BALANCE.
- Partial unique index per tahap saja tidak cukup untuk mencegah kombinasi FULL dengan DEPOSIT/BALANCE. Terapkan invariant kombinasi tahap di dalam transaksi yang mengunci PaymentObligation, selain unique index per tahap.
- Pada generic manual-payment extension, transaksi yang diakui harus merujuk submission yang telah disetujui dan satu submission hanya boleh menghasilkan satu PaymentTransaction. Untuk NUN V1 Midtrans, `payment_submission_id` NULL; provider event idempotency + unique provider transaction reference mencegah transaksi ganda, sementara FK obligation/stage tetap divalidasi.
- Verifikasi pembayaran harus atomik: kunci kewajiban dan submission, validasi tahap/nominal/sisa kewajiban, tulis keputusan, tulis PaymentTransaction bila disetujui, perbarui status turunan, lalu commit.
- Untuk FULL, jumlah yang diakui harus melunasi seluruh kewajiban. Untuk DEPOSIT, jumlah harus sama dengan DP yang ditetapkan. Untuk BALANCE, jumlah harus sama dengan sisa kewajiban. Selisih masuk review/penyesuaian eksplisit, bukan dianggap lunas otomatis.
- Submission yang ditolak dapat dicoba ulang melalui submission baru. Submission yang sudah diterima tidak boleh diverifikasi ulang atau menghasilkan transaksi kedua.
- Status kewajiban dapat disimpan sebagai cache operasional, tetapi nilai terutang harus dapat direkonsiliasi dari amount_due, transaksi pembayaran yang diakui, dan refund selesai.

### A.4 Refund dan pembatalan

- Total refund selesai terhadap satu PaymentTransaction tidak boleh melebihi nilai transaksi tersebut. Karena ini lintas baris, penegakan dilakukan dengan mengunci PaymentTransaction saat menyetujui/menyelesaikan refund dan menghitung seluruh refund yang telah disetujui/selesai sesuai definisi akuntansi yang dipilih.
- Refund yang diminta, disetujui, diproses, gagal, dan selesai harus dibedakan. Hanya refund yang benar-benar selesai mengurangi nilai bersih dana yang diterima.
- Simpan keputusan, aktor, waktu, alasan, referensi payout, dan bukti penyelesaian. Jangan mengubah atau menghapus PaymentTransaction asal.
- Satu pembatalan tidak otomatis menyelesaikan refund. Pembatalan Booking, pelepasan kapasitas, persetujuan refund, dan pengembalian dana merupakan operasi berbeda yang dapat diorkestrasi.
- Refund policy snapshot harus menyimpan seluruh aturan yang berlaku, bukan hanya nomor versi. Jangan mengaktifkan kebijakan contoh sebelum klien menyetujuinya.

### A.5 Referensi polimorfik dan constraint referensial

- Kolom pasangan seperti `entity_type/entity_id`, `context_type/context_id`, dan `reference_type/reference_id` tidak mendapat jaminan FK ke tabel target. Hindari penggunaannya untuk relasi inti yang harus selalu valid.
- Untuk `price_quotes`, gunakan relasi bertipe atau tabel quote khusus per konteks (misalnya Private Trip Offer) jika hanya satu konteks V1 yang didukung. Jangan mengandalkan ID polimorfik tanpa pemeriksaan integritas.
- Untuk `finance_adjustments`, gunakan FK ke entitas sumber yang jelas atau modelkan sebagai jurnal penyesuaian dengan referensi audit yang tidak diklaim sebagai FK.
- Untuk `slug_redirects`, validasi target melalui service CMS dan simpan target path sebagai nilai navigasi, bukan menganggapnya FK entitas.
- Semua relasi transaksi utama wajib memiliki FK eksplisit dan kebijakan ON DELETE RESTRICT.

### A.6 Normalisasi identitas, harga, dan data transaksi

- Normalisasi email sebelum penyimpanan dan gunakan unique index pada nilai normalisasi (atau citext dengan keputusan eksplisit). Jangan mengandalkan validasi case-sensitive aplikasi saja.
- Slug harus unik dengan aturan case-insensitive yang konsisten, misalnya unique index pada lower(slug), bila URL tidak membedakan kapitalisasi.
- Nilai uang wajib memiliki mata uang dan menggunakan numeric; CHECK positif/nonnegatif diterapkan sesuai semantik kolom.
- Snapshot harga harus memuat deskripsi, kuantitas, unit price, subtotal, diskon/biaya, mata uang, dan sumber kalkulasi yang cukup untuk menjelaskan nilai historis tanpa membaca master yang dapat berubah.
- Data identitas peserta dan kontak darurat harus dikumpulkan seminimal mungkin, memiliki kebijakan akses/retensi, serta tidak dimasukkan ke audit payload atau log umum.

### A.7 Kriteria konsistensi implementasi

Migration awal belum boleh dibuat sebelum seluruh kriteria berikut memiliki rancangan dan test yang jelas:
1. Dua transaksi bersamaan memperebutkan slot terakhir: tepat satu yang berhasil.
2. Request booking yang sama diulang dengan idempotency key sama: tidak membuat booking/alokasi/tagihan ganda.
3. Reschedule gagal: alokasi asal tetap aktif.
4. Satu Private Trip Offer tidak dapat menghasilkan dua Booking.
5. Booking tidak dapat memiliki dua sumber harga atau tanpa sumber harga.
6. FULL tidak dapat bercampur dengan DEPOSIT/BALANCE.
7. Submission yang sama tidak dapat menghasilkan dua transaksi pembayaran.
8. Jumlah pembayaran tahap tidak dapat melebihi kewajiban tanpa proses pengecualian yang tercatat.
9. Akumulasi refund tidak dapat melebihi transaksi asal.
10. Perubahan master harga/paket tidak mengubah snapshot Booking.
11. Relasi transaksi utama tidak dapat menunjuk record yang tidak ada.
12. Proses pembatalan/kedaluwarsa berulang tidak melepas kapasitas lebih dari sekali.



### Kolom lifecycle keamanan dan bucket rate limit

- `sessions.challenge_expires_at` membatasi masa hidup session `MFA_PENDING`; kolom dikosongkan setelah challenge berhasil.
- `mfa_credentials.last_accepted_counter` menyimpan counter TOTP terakhir yang dikonsumsi secara monotonik melalui conditional update.
- `recovery_codes.revoked_at` membedakan kode yang dicabut saat rotation dari kode yang sudah digunakan.
- `rate_limit_buckets` menyimpan HMAC scope dan counter per action/window; raw account identifier, IP, cookie, dan session token tidak disimpan.

### Konsistensi ledger alokasi dan kompatibilitas Refund — 10 Desember 2026

- `PaymentTransactionParticipantAllocation` dan `PaymentAllocationAdjustment` tersedia pada Prisma/migration `main` melalui M3A; runtime allocation/refund orchestration tetap dinilai terpisah.
- Setiap transaksi agregat yang diakui dialokasikan ke seluruh peserta Booking berdasarkan snapshot harga dan payment stage; jumlah alokasi harus sama persis dengan transaksi sumber. Koreksi hanya melalui batch append-only zero-sum.
- Adjustment wajib mempertahankan backing source Refund aktif: net allocation setelah seluruh adjustment tidak boleh lebih kecil daripada total source_amount yang telah dikomitmenkan oleh Refund REQUESTED/APPROVED/PROCESSING/PAID pada peserta dan transaksi yang sama.
- Refund V1 baru bersifat participant-scoped dan harus mengacu pada BookingParticipant yang tepat. Satu Refund dapat memakai beberapa transaksi sumber melalui `refund_payment_transaction_sources` (misalnya DP dan BALANCE), tetapi setiap sumber harus memiliki allocation untuk peserta yang sama.
- M3A pada `main` sudah menambahkan `Refund.booking_participant_id`, `refund_payment_transaction_sources`, serta mengubah `Refund.payment_transaction_id` menjadi nullable compatibility reference. Migration mempertahankan pointer legacy; runtime refund orchestration dan verifikasi mapping historis tetap harus diuji terpisah. Jangan mengarang pemetaan bila data legacy ambigu.
- Precision `numeric(14,2)` hanya mendukung currency exponent 0–2. NUN V1 memakai IDR (0 digit pecahan), tanpa FX; currency exponent 3 memerlukan peningkatan precision sebelum diaktifkan.

### Gross PaymentObligation dan collectible balance

`PaymentObligation.amount_due` menyimpan gross Booking snapshot dan tidak ditulis ulang saat peserta CANCELLED/FORFEITED. Paid-share dan remainingAmount diturunkan per peserta dari price snapshot dan ledger alokasi. CollectibleBalance adalah jumlah remainingAmount peserta ACTIVE saja; peserta CANCELLED/FORFEITED dikeluarkan dari tagihan. Unpaid remainingAmount peserta CANCELLED tidak dialihkan ke peserta lain; paid-share CANCELLED mengikuti refund policy snapshot, sedangkan paid-share FORFEITED hangus tanpa refund. Status PaymentObligation tetap mengukur coverage pembayaran terhadap gross `amount_due`, sehingga bukan pengganti `collectibleBalance`.


### Rekonsiliasi retensi lintas domain

Desain target generik `RetentionSubject`/`RetentionAssignment` memakai typed source FK untuk Booking, Participant, atau MediaAsset. Pada baseline `main`, generic Booking/Participant retention subject dan assignment belum tersedia. PR #137 menambahkan scope khusus `MEDIA_ASSET` beserta assignment/lifecycle yang dipakai Media Runtime; ini belum masuk `main` dan tidak berarti retention Booking/Participant atau Finance archive sudah tersedia. Legal Hold langsung pada MediaAsset dan cleanup worker PR #137 tetap dibedakan dari erasure participant/Booking.

Retensi Participant/Booking tidak boleh menghapus fakta uang. Jika BookingParticipant masih direferensikan `PaymentTransactionParticipantAllocation` atau Refund/history, tindakan default adalah ANONYMIZE atribut identitas dan kontak sambil mempertahankan row/FK minimum sebagai tombstone non-identifying. Hard DELETE hanya setelah dependency preflight membuktikan tidak ada relasi yang wajib dipertahankan. Booking, PaymentTransaction, allocation, Refund/Payout, Expense, FinanceAdjustment, dan ReconciliationRecord tidak dihapus sebagai efek samping erasure peserta. Departure History tetap menyimpan opaque reference snapshot, bukan identitas.

MediaAsset mengikuti assignment terpisah berbasis purpose/lifecycle; exact object version, variants, cache/index, dan backup expiry masuk propagation. Financial evidence harus tetap tersedia selama kewajiban retensi sumber keuangan berlaku. RestrictedEvidence generik tetap nonaktif untuk NUN V1 dan memerlukan kontrak retensi/Legal Hold tersendiri sebelum diaktifkan. Untuk `REFUND_PROOF`/`EXPENSE_ATTACHMENT`, waktu upload bukan retention start; Finance/Payment harus mengeluarkan trusted eligibility event setelah policy sumber yang disetujui menyatakan bukti boleh dilepas. Referensi bukti yang wajib pada RefundPayout/RefundPayoutException/PaymentExceptionResolution memerlukan target detachment/archive/tombstone yang menjaga FK dan fakta keuangan. Sampai kontrak lifecycle dan migration tersebut tersedia, bukti Finance tetap no-action dan tidak boleh dihapus oleh MediaAsset worker.


### MediaAsset retention / archive lifecycle — target schema alignment

Generic `retention_subjects`/`retention_assignments` target tables are not present on `main` in their canonical typed Booking/Participant/MediaAsset form. PR #137 adds polymorphic `subject_type/subject_id` registry and assignments used only for `MEDIA_ASSET` cleanup; it does not implement typed Booking/Participant subjects, canonical policy duration snapshot, or direct LegalHoldSubject FK. The generic target uses exactly one typed source pointer (Participant, Booking, or MediaAsset) and keeps a non-PII tombstone after source detachment. Generic RetentionAssignment snapshots immutable policy id/category/version, basis, action, duration value+unit, trusted start, due timestamp, state, lease/retry, and propagation counters. LegalHoldSubject target replaces polymorphic subject_type/subject_id with a direct RESTRICT FK to RetentionSubject; legacy hold mapping must be deterministic or quarantined. Finance evidence archive/source-map tables are separate from RetentionSubject and never replace Finance source FKs. Exact field/constraint detail remains canonical in Data Dictionary and DDL Design.


## Cross-audit Retention dan Finance archive — 12 Desember 2026

- Logical entities `RetentionSubject`/`RetentionAssignment` konsisten dengan Data Dictionary dan DDL: typed Booking/Participant/target MediaAsset pointer, non-PII tombstone, immutable policy/category/version/basis/action/duration snapshot, trusted start/due, calendar MONTH/YEAR arithmetic, and monotonic `attempt_count` lease fencing. Semua masih target additive, bukan persistence `main`.
- Finance archive dan source map konsisten lintas dokumen: empat typed Finance source consumers, composite `(archive_id, media_asset_id)` identity, deferred same-asset proof, complete live-source mapping sebelum VERIFIED, immutable generations, exact source object version, serta Finance source FK tetap menunjuk MediaAsset tombstone.
- Lock/Legal Hold/Outbox sequencing diturunkan pada Transaction Specifications dan DDL Design; tidak ada conflict yang ditemukan pada scope Retention/Finance yang diperiksa. Audit seluruh relasi/domain tetap parsial; lihat Data Dictionary/DDL untuk field/constraint canonical.



## Logical schema M2E, M3E, dan M3F — status `main` per 15 Desember 2026

- **M2E Crew:** CrewProfile adalah identitas operasional kru, terpisah dari User/Admin dan Team Directory CMS. DepartureCrewRosterEntry menghubungkan satu Departure dengan CrewProfile dan actor pencatat/perubah. Roster bersifat sederhana per Departure; tidak memperkenalkan attendance, check-in, atau konfirmasi kehadiran.
- **M3E Expense:** Expense yang telah dicatat dapat di-void satu kali melalui transisi RECORDED → VOIDED. Void menyimpan alasan, actor, waktu, dan provenance; status VOIDED tidak dapat dibuka kembali atau diubah. Audit HUMAN dibuat dalam transaksi yang sama.
- **M3F FinanceAdjustment:** Adjustment baru wajib memiliki actor, reason, dan idempotency. Koreksi dilakukan melalui reversal baru yang penuh dan berlawanan nominal, dengan reference/currency yang sama; adjustment asli tidak diedit. Satu adjustment hanya dapat direverse satu kali.

Ketiga kontrak tersebut telah dimigrasikan ke `main` melalui rangkaian PR #128–#138. Catatan ini menjelaskan persistence dan invariant schema; hal tersebut tidak membuktikan seluruh orchestration runtime, UI, atau E2E tersedia.

## SG-001, SG-003, SG-004, dan SG-008 logical model decisions

<!-- consolidated-sections: docs/implementation/schema-gap-resolution-blueprint.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 2. SG-001 — Data peserta pada checkout publik (penyesuaian cakupan)

> Kontrak engineering terperinci: [SG-001 — Booking dan Public Checkout Design V1](../implementation/booking-public-checkout-design.md). Blueprint ini merupakan peta gap tingkat tinggi; persistence field, keamanan checkout session tanpa upload identitas, urutan lock, kompatibilitas migration, dan acceptance criteria dijelaskan pada desain terkait. Baseline schema SG-001 telah digabung ke main melalui PR #40; audit silang API kemudian menemukan `PublicBookingAccessGrant` yang belum memiliki persistence. Runtime tetap menunggu storage/scanner adapter, pengujian keamanan aplikasi, dan gerbang operasional go-live.

#### 2.1 Temuan dan keputusan alur

Desain SG-001 sebelumnya mengusulkan `BookingParticipantIntake` dengan token, delivery channel, expiry, revocation, dan reissue. Proposal tersebut tidak sesuai dengan alur pelanggan yang ditetapkan: seluruh data peserta diisi langsung pada halaman checkout website publik, bukan melalui tautan intake terpisah.

Alur yang menjadi baseline:
1. Pengunjung memilih trip, paket, Departure, Meeting Point, jumlah peserta, dan add-on pada website publik.
2. Checkout menampilkan Data Pemesan dan satu form Data Peserta untuk setiap orang.
3. Setiap peserta mempunyai record tersendiri; Booker dapat mengisi seluruh form dalam satu checkout dan memberikan satu persetujuan untuk seluruh pengajuan.
4. Seluruh data peserta dikirim bersama checkout Booking dalam satu request; server membuat BookingParticipant records dalam transaksi Booking.
5. Setelah Booking dibuat, pelanggan tetap berada di website NUN pada halaman pembayaran yang terikat ke Booking. Tidak ada payment link terpisah, external hosted checkout redirect, participant invitation link, OTP, atau reissue link dalam baseline V1.

#### 2.2 Dampak schema

**SG-001 token-intake model dibatalkan.** Jangan membuat tabel `BookingParticipantIntake` untuk menyimpan token atau workflow undangan. Lakukan audit terhadap model `BookingParticipant` yang sudah ada dan cocokkan seluruh field dengan confirmed participant requirements pada [Client Decision Register](../business/client-decisions-and-open-items.md).

Catatan historis: sebelum migration SG-001 melalui PR #40, baseline main hanya memiliki `full_name`, `identity_reference_ciphertext`, `phone`, `emergency_contact_name`, `emergency_contact_phone`, `special_notes`, `status`, dan relasi generik ke `RestrictedEvidenceRecord`. Migration PR #40 sudah menambahkan `date_of_birth`, `gender_code`, `ktp_address_ciphertext`, `hiking_booking_code`, `emergency_contact_relationship`, `health_notes_ciphertext`, `checkout_participant_slot_id`, `intake_schema_version`, serta Booker-level checkout attestation pada Booking. Field tersebut sudah ada pada Prisma/schema main, tetapi belum dideploy ke production.

Keputusan Owner 9 Desember 2026 menetapkan NUN V1 hanya menerima NIK 16 digit sebagai teks; foto/scan KTP tidak dikumpulkan, tidak diunggah, dan tidak disimpan. Relasi generik `RestrictedEvidenceRecord` bukan jalur KTP NUN. M1A pada PR #128 telah menghapus `TemporaryRestrictedUpload` dan guard legacy `KTP_FRONT` dari schema/migration `main`. Field alamat canonical adalah `registered_address_ciphertext`; NIK tetap teks terenkripsi. NIK disimpan melalui `identity_reference_ciphertext` dan dienkripsi sebelum persistence; field nullable dipertahankan untuk kompatibilitas legacy, sedangkan validasi checkout baru wajib menolak NIK kosong/tidak valid. `ktp_address_ciphertext` adalah nama fisik historis untuk alamat terdaftar yang diketik, bukan file KTP. Alamat terdaftar tetap diwajibkan sesuai Privacy Notice NUN. Migration M1A mengganti nama field secara forward-only dengan mempertahankan ciphertext apa adanya dan kompatibilitas intake legacy. Tidak diperlukan migration rename tambahan. Validasi tetap menegakkan kelengkapan alamat hanya pada intake V1 baru; jangan menghapus atau mengubah nilai alamat saat cleanup upload KTP. NIK tidak membuktikan kewarganegaraan. WNI-only adalah eligibility policy NUN V1; verifikasi operasional dilakukan NUN di luar Core dan tidak menambah upload dokumen. Peserta minimal berusia 17 tahun saat checkout; tidak ada guardian attestation atau attestation individual peserta. SG-001 memakai perluasan BookingParticipant dan checkout context/slots, bukan `BookingParticipantIntake` token table.

NIK dan alamat peserta merupakan PII: enkripsi pada application layer, masking pada response/log, permission terpisah untuk akses lengkap, dan AuditEvent untuk sensitive read. Kewajiban ini tidak bergantung pada upload dokumen identitas.

#### 2.3 Pemetaan persistence SG-001 pada main

| Kebutuhan checkout | Prisma/SQL main representation | Status |
|---|---|---|
| Full name | `full_name` tersedia | Gunakan field existing |
| NIK | `identity_reference_ciphertext` tersedia nullable | Pastikan kontrak field ini memang NIK; wajibkan pada validasi Booking baru dan jangan menyimpan plaintext |
| Phone peserta | `phone` tersedia nullable | Wajibkan pada validasi Booking baru |
| Emergency contact name/phone | Keduanya tersedia nullable | Wajibkan pada validasi Booking baru |
| Kebijakan identitas V1 | WNI-only diputuskan; tidak ada field region/nationality di payload V1 | Komunikasikan eligibility WNI-only; jangan klaim NIK/KTP membuktikan kewarganegaraan; tutup prosedur verifikasi operasional sebelum go-live; desain identity-document abstraction untuk ekspansi WNA sebagai perubahan additive |
| Date of birth | `BookingParticipant.date_of_birth DATE` | Tersedia pada main melalui PR #40; runtime wajib menegakkan usia minimal 17 tahun saat checkout |
| Gender | `gender_code varchar(24)` | Added; CHECK `MALE`/`FEMALE` |
| Alamat terdaftar (label UI NUN: alamat sesuai KTP) | `registered_address_ciphertext bytea` telah menjadi nama canonical pada `main` setelah M1A; sebelumnya bernama `ktp_address_ciphertext` dan berisi teks alamat terenkripsi, bukan foto KTP | Tetap wajib untuk NUN V1; M1A mengganti nama field secara forward-only dengan mempertahankan ciphertext dan kompatibilitas intake version 0 |
| Official hiking/SIMAKSI booking code | `hiking_booking_code varchar(100)` | Added; required for V1 checkout |
| Emergency contact relationship | `emergency_contact_relationship varchar(80)` | Added; required for V1 checkout |
| Health/allergy notes | `health_notes_ciphertext bytea` tersedia; legacy `special_notes` dipertahankan | Field baru opsional dan dienkripsi pada application layer |
| Foto/scan KTP | Tidak ada field atau relasi khusus untuk KTP; relasi `RestrictedEvidenceRecord` bersifat generik | Tidak ada upload KTP, `KTP_FRONT`, `TemporaryRestrictedUpload`, atau RestrictedEvidenceRecord KTP pada NUN V1; NIK adalah PII teks terenkripsi |
| Booker checkout attestation | `Booking` fields `data_attested_by_booker`, `data_attested_at`, `attestation_text_version`, `checkout_intake_version` | Added; no participant-level attestation field |

Kebijakan WNI-only untuk V1 telah CONFIRMED dan tidak memerlukan sign-off operasional tambahan sebagai keputusan baru. Peserta harus berusia minimal 17 tahun saat checkout; tidak ada persetujuan orang tua/wali. Foto KTP tidak dikumpulkan; NIK diketik manual dan dienkripsi. Satu Booker boleh mengisi seluruh data peserta dalam satu checkout; tidak ada konfirmasi individual peserta. Booker memberikan satu attestation pada tingkat checkout. Gender menggunakan controlled code `MALE`/`FEMALE` dengan label UI `Laki-laki`/`Perempuan`; panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male`/`Female`. Migration telah digabung ke main melalui PR #40. Baris legacy tetap version 0 dan nullable; baris V1 adalah version 1 dan dijaga conditional CHECK constraint serta deferred trigger kelengkapan Booking/peserta tanpa syarat file KTP. M1A telah menghapus guard KTP-specific dari `main`. Field dan tabel ini tersedia pada Prisma schema/migration di main, tetapi belum dideploy ke production. Lihat [Desain SG-001 V1](../implementation/booking-public-checkout-design.md) untuk kontrak field serta detail kegagalan/keamanan.

#### 2.4 Persyaratan transaksi dan API

- `POST /public/bookings` memerlukan checkout context cookie yang cocok dengan Departure target; context ACTIVE dipakai untuk pembuatan pertama dan context COMPLETED hanya boleh dipakai untuk replay idempotent dengan key/payload identik. `participantCount` dan `participants[]` harus sama. Private Trip Offer acceptance memakai context yang terikat pada Offer yang tepat.
- Setiap elemen peserta berisi field wajib sesuai register keputusan dan satu Booker-level attestation pada checkout. Tidak ada upload KTP, upload intent, TemporaryRestrictedUpload, CLEAN evidence, atau RestrictedEvidenceRecord KTP pada NUN V1.
- Backend memvalidasi seluruh field peserta, termasuk NIK 16 digit sebagai string, lalu mengenkripsi NIK sebelum persistence. Tidak ada Booking dengan placeholder participant yang belum memiliki data wajib.
- Booking, seluruh BookingParticipant, snapshot, add-ons, PaymentObligation, CapacityAllocation, `PublicBookingAccessGrant`, history, audit, Outbox, dan idempotency result harus mengikuti transaction boundary Booking.
- Checkout harus idempotent. Retry request yang sama tidak boleh menggandakan Booking atau participant records.
- Jika kapasitas tidak tersedia atau satu peserta gagal validasi, seluruh transaksi checkout gagal secara atomik; jangan meninggalkan Booking/slot peserta parsial.
- Participant PII tidak boleh dikembalikan ke Booker melebihi kebutuhan tampilan dan access scope. Masking dan backend authorization tetap berlaku.
- Satu attestation Booker pada checkout menyatakan data seluruh peserta yang dikirim benar; ini bukan OTP atau bukti verifikasi identitas terpisah.

##### 2.4.1 API-ACCESS-001 — akses Booker setelah checkout

Audit silang menemukan bahwa `PublicCheckoutContext` memiliki idle timeout 30 menit dan absolute lifetime 2 jam serta menjadi COMPLETED setelah Booking dibuat. Context tersebut tidak dapat menjadi credential untuk membaca instruksi pembayaran sampai H-3. M2A telah menambahkan `PublicBookingAccessGrant` terpisah untuk akses Booker pasca-checkout.

Persistence grant sudah tersedia melalui M2A; kontrak dan gerbang runtime yang harus dipenuhi:
- Gunakan persistence `PublicBookingAccessGrant` satu record per Booking yang sudah tersedia pada `main`, dengan `access_token_hash`, `expires_at`, `revoked_at`, `last_used_at`, dan timestamp.
- Token 256-bit hanya diterbitkan melalui cookie host-only Secure/HttpOnly; tidak ada token di JSON, URL, log, atau browser storage.
- Grant hanya memberi akses ringkasan aman Booking serta instruksi/status pembayaran Midtrans untuk Booking yang sama. Tidak ada upload bukti pelanggan atau PaymentSubmission pada NUN V1.
- Retry idempotent identik dengan context cookie yang masih valid boleh merotasi token dan mengirim ulang cookie tanpa membuat Booking kedua. Context COMPLETED tetap tidak boleh membuat Booking/upload intent baru.
- Masa berlaku default 30 hari setelah akhir Departure atau Booking terminal (mana yang lebih akhir), melalui konfigurasi engineering. Reschedule memperbarui expiry.
- Tidak ada akun pelanggan, password, OTP, magic link, atau public recovery endpoint. Kehilangan cookie ditangani melalui kanal resmi NUN.

Persistence `PublicBookingAccessGrant` telah tersedia pada schema/migration `main` melalui M2A. Ketersediaan persistence tidak membuktikan cookie/route runtime, rotasi token, security, atau E2E sudah selesai. Migration tidak perlu dibuat ulang; fokus tersisa adalah implementasi dan verifikasi runtime.
#### 2.5 Batas policy

Kebutuhan field peserta dan alur checkout langsung sudah menjadi baseline. Tidak ada akun pelanggan, OTP pelanggan, participant invitation link, atau endpoint intake terpisah. Engineering menetapkan seluruh field teks wajib harus lengkap dan lolos validasi sebelum Booking dibuat. Tidak ada bukti KTP, Restricted Evidence, upload intent, atau temporary upload context identitas pada checkout NUN V1.

#### 2.6 Pengujian penerimaan

- Checkout satu peserta membuat satu BookingParticipant.
- Checkout beberapa peserta membuat tepat satu record per peserta dan jumlahnya sama dengan participantCount.
- Data Peserta tampil langsung pada checkout; satu Booker boleh mengisi semua bagian, dan satu attestation Booker mencakup seluruh pengajuan.
- Tidak ada participant-intake token, invitation link, OTP, atau endpoint intake terpisah.
- Checkout gagal atomik bila field wajib salah/tidak lengkap atau kapasitas tidak tersedia.
- Retry dengan Idempotency-Key sama tidak menggandakan Booking maupun peserta; grant akses dirotasi dan cookie diterbitkan ulang bila context cookie masih valid.
- NIK lengkap tidak muncul pada log/audit umum; NIK dimasking pada tampilan biasa dan evidence privat dari domain lain tidak dapat diakses publik.
- Upload authorization satu-object/write-only diuji pada SG-008 untuk bukti payout refund (`REFUND_PROOF`) dan lampiran Finance (`EXPENSE_ATTACHMENT`); `PAYMENT_PROOF` hanya ekstensi manual generik di luar NUN V1. Ini bukan bagian checkout identitas SG-001.
- Checkout tidak bergantung pada scanner atau claim evidence. Kegagalan scanner diuji pada SG-008 dan tidak boleh membuat asset yang belum CLEAN dapat dipublikasikan/dipakai.
- Retry/rollback/idempotency checkout mengikuti kontrak SG-001; expiry/cleanup upload privat mengikuti kontrak SG-008 untuk purpose yang memang menggunakannya.

#### 2.7 Artefak upload identitas legacy pada schema SG-001 di main

Migration SG-001 PR #40 menambahkan `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `TemporaryRestrictedUpload` untuk desain awal pengumpulan foto KTP. Keputusan Owner 9 Desember 2026 menghapus seluruh kebutuhan foto KTP pada NUN V1. Karena itu:

- `PublicCheckoutContext` dan `CheckoutParticipantSlot` tetap digunakan untuk mengikat sesi checkout dan urutan peserta; keduanya bukan credential akun pelanggan.
- M1A pada PR #128 telah menghapus `TemporaryRestrictedUpload`, field/relasi upload KTP, `KTP_FRONT`, dan deferred guard yang mewajibkan KTP evidence dari schema/migration `main`; tidak ada claim RestrictedEvidence KTP pada checkout NUN V1.
- Sebelum deployment ke database klien, jalankan populated-database preflight M1A dan pastikan tidak ada data/object historis tanpa disposition yang sah. Tidak ada migration cleanup KTP tambahan yang perlu dibuat pada `main`.
- BookingParticipant tetap menerima NIK sebagai string 16 digit, divalidasi dan dienkripsi server-side. NIK tidak menjadi primary key; tampilan biasa masked dan akses penuh memerlukan permission PII.
- Bukti payout refund dan lampiran Finance tetap memakai MediaAsset purpose masing-masing; ini bukan upload KTP dan tidak dihapus oleh keputusan ini. Bukti pembayaran pelanggan Midtrans tidak diunggah; `PAYMENT_PROOF` hanya ekstensi manual generik di luar NUN V1.
- Checkout attestation Booker tetap berada pada tingkat Booking/checkout; tidak ada attestation peserta individual atau alur wali.

Migration cleanup, Prisma update, catalog assertion, dan pengujian PostgreSQL wajib selesai sebelum runtime checkout diimplementasikan. PR dokumentasi ini tidak mengubah schema/migration.

### 3. SG-003 — model operasional PRE_TRIP yang disederhanakan

SG-003 tidak lagi membuat subsystem checklist/readiness PRE_TRIP internal. NUN menerbitkan panduan perlengkapan/persiapan peserta melalui kemampuan konten paket CMS yang sudah ada dan mengoordinasikan peserta/kru secara offline. Tidak diperlukan tabel DeparturePreparation, snapshot checklist, readiness state, workflow evidence, atau TripExecution READY gate. Lihat [Model Operasional V1](../business/business-workflows.md).

### 4. SG-004 — roster kru Departure sederhana

SG-004 mempertahankan roster kru sederhana per Departure yang dikelola Admin. Record persistence dan kontrak CRUD dijelaskan pada [Spesifikasi Roster Kru Departure Sederhana](../implementation/departure-crew-roster-specification.md). Tidak diperlukan katalog CrewRole, lifecycle planned-assignment, trigger overlap/buffer, atau handoff otomatis ke TripExecution. Konfirmasi dan ketersediaan kru tetap dilakukan offline. PR #129 telah melengkapi backend CRUD, private-contact endpoint, privacy-safe Departure History roster snapshot, installation-scoped permissions, dan exact Departure/entry binding. UI/frontend dan integrasi operasional tetap terpisah.

### 7. SG-008 — MediaAsset purpose/domain classification

> Rancangan kanonis terperinci: [SG-008 — Desain Isolasi Purpose Media CMS dan Domain V1](../implementation/cms-media-purpose-isolation-design.md). Bagian ini hanya ringkasan tingkat tinggi; dokumen tersebut menjadi acuan utama untuk inventaris association, peta purpose, tahapan migration, strategi DB trigger, permission akses, penanganan kegagalan, dan pengujian.

#### 7.1 Implemented schema baseline

Migration Prisma/SQL `20261207150000_media_asset_purpose_isolation` menambahkan `MediaAsset.purpose`, `MediaAssetUploadIntent`, allowlist lima purpose, typed financial targets, penegakan identitas/purpose immutable, lima purpose-association triggers (gallery, page revision, site configuration revision, product draft media, dan travel-product revision media), financial claim binding, serta pemeriksaan publikasi berbasis purpose. Target `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS mengikat upload intent ke PaymentExceptionReturnPayoutAttempt yang dimiliki exception yang sama; typed financial-claim validation dijalankan saat attempt difinalisasi menjadi RETURN_FUNDS resolution setelah tabel attempt/resolution tersedia. Ini bukan purpose-association trigger. Migration Team Directory menambah satu purpose-association trigger untuk `team_member_profile_revision_media`, sehingga keluarga purpose-association berjumlah enam setelah target tersebut diterapkan. `RestrictedEvidenceRecord` tetap menjadi subsistem penyimpanan terenkripsi yang terpisah dan tidak boleh diubah menjadi `MediaAsset`.

#### 7.2 Proposed V1 purpose vocabulary

| Purpose | Owner and association paths |
|---|---|
| `CMS_CONTENT` | GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia |
| `CATALOG_CONTENT` | ProductMedia, TravelProductRevisionMedia |
| `PAYMENT_PROOF` | PaymentSubmission.proof_media_asset_id |
| `REFUND_PROOF` | RefundPayout.proof_media_asset_id |
| `EXPENSE_ATTACHMENT` | Expense.attachment_media_asset_id |

CMS and Catalog are intentionally separate. Same binary needed by both domains must be copied to a distinct MediaAsset/storage key; one asset cannot be shared cross-purpose. `OPERATIONAL_PRIVATE` is not included in V1 because no Operations/Crew MediaAsset association exists in the audited schema. Add it only with a concrete future association.

Purpose is server-assigned and immutable. Visibility and scan_status remain independent. Financial proof/attachment asset references are one-to-one to prevent reusing the same file across PaymentSubmission, RefundPayout, or Expense; CMS_CONTENT/CATALOG_CONTENT may be reused within their own purpose. Public delivery accepts CMS_CONTENT or CATALOG_CONTENT only when CLEAN + PUBLIC + attached to the currently published revision owned by the corresponding domain.

#### 7.3 Runtime and environment gates

- Jalankan preflight read-only pada setiap target DB/storage yang sudah berisi data; simpan bukti hasil nol baris atau classification manifest yang ditandatangani dan diberi versi. Hentikan proses jika provenance ambigu, object hilang, checksum tidak cocok, atau penggunaan ulang lintas-purpose belum terselesaikan.
- Implementasikan alur upload/complete/claim/read/delivery yang dibatasi per domain beserta cleanup worker menggunakan schema yang sudah digabung ke main; jangan membuat ulang migration SG-008 atau field purpose.
- Select and verify storage/scanner/CDN/KMS adapters and staging capabilities before activation.
- CMS list/read/attach sees CMS_CONTENT only; Catalog sees CATALOG_CONTENT only. Financial evidence remains RESTRICTED.
- RestrictedEvidenceRecord/KTP is outside this matrix and never becomes MediaAsset.

See SG-008 Runtime Implementation Specification for provider-neutral adapter and release requirements.

### 9. Invariant lintas modul

- Jangan melakukan hard delete BookingParticipant atau fakta kru selama masih direferensikan transaksi/riwayat.
- Tidak ada participant intake token pada checkout V1. Rate-limit scope hashes tetap merupakan identifier teknis, bukan business identity.
- Snapshot DepartureHistory bersifat immutable; isinya referensi peserta terdaftar, bukan kehadiran fisik.
- TripExecution berarti eksekusi perjalanan benar-benar telah dimulai; bukan wadah perencanaan sebelum perjalanan.
- Roster kru Departure merupakan catatan administratif; fakta kru terpisah yang terikat pada eksekusi tetap berdiri sendiri.
- AuditEvent menyimpan actor/action/reason/outcome, bukan PII/secret mentah.
- Aturan Legal Hold/retensi mengendalikan erasure; backup bukan arsip tanpa batas waktu.
- Setiap perubahan schema memerlukan PostgreSQL integration test, concurrency test bila relevan, catalog assertion, dan pembaruan dokumentasi.
