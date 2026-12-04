# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status: audit dokumentasi statis, 4 Desember 2026. Audit ini membandingkan daftar tabel dan kontrak kolom pada tiga dokumen skema. Ini bukan validasi parser SQL, migration execution, atau pengujian PostgreSQL.

## 1. Hasil cakupan

| Pemeriksaan | Hasil |
|---|---:|
| Tabel pada data dictionary | 75 |
| Tabel pada skema logis | 75 |
| Tabel pada rancangan DDL fisik | 75 |
| Tabel dictionary yang tidak ditemukan di skema logis | 0 |
| Tabel dictionary yang tidak tercakup di rancangan DDL | 0 |
| Definisi kolom eksplisit pada data dictionary | 523 |
| Tabel tanpa definisi kolom yang dapat dipetakan | 0 |

Rancangan DDL fisik tidak menyalin ulang 523 definisi kolom. Data type, panjang, nullability, dan default tiap kolom tetap mengikuti data dictionary; DDL design menambahkan kontrak FK, UNIQUE, CHECK, index, dan urutan pembuatan. Karena itu, setiap perubahan kolom wajib diselaraskan pada logical schema, data dictionary, dan DDL design.

## 2. Daftar tabel yang terverifikasi

### Identity and access (8)
`users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `sessions`, `mfa_credentials`, `recovery_codes`.

### CMS and media (12)
`pages`, `page_revisions`, `articles`, `article_categories`, `article_category_assignments`, `faq_items`, `navigation_menus`, `navigation_items`, `media_assets`, `gallery_albums`, `gallery_items`, `slug_redirects`.

### Destination catalog (10)
`destinations`, `experience_categories`, `travel_products`, `product_destinations`, `product_experiences`, `itinerary_days`, `itinerary_items`, `product_facilities`, `product_requirements`, `product_safety_notices`.

### Pricing and scheduling (9)
`price_packages`, `meeting_points`, `package_meeting_point_prices`, `add_ons`, `product_add_ons`, `departures`, `departure_meeting_points`, `capacity_allocations`, `trip_executions`.

### Booking and Private Trip (13)
`bookers`, `private_trip_requests`, `private_trip_offers`, `private_trip_offer_lines`, `bookings`, `booking_participants`, `booking_add_ons`, `booking_price_snapshots`, `booking_price_snapshot_lines`, `booking_refund_policy_snapshots`, `booking_status_history`, `idempotency_records`, `payment_obligations`.

### Payment and finance (11)
`payment_instructions`, `payment_submissions`, `payment_verifications`, `payment_transactions`, `refunds`, `refund_policies`, `refund_policy_rules`, `expense_categories`, `expenses`, `finance_adjustments`, `reconciliation_records`.

### Operations, notification, and audit (12)
`operational_checklists`, `checklist_items`, `checklist_records`, `crew_profiles`, `crew_assignments`, `operational_notes`, `outbox_messages`, `notification_templates`, `notification_deliveries`, `notification_delivery_attempts`, `audit_events`, `app_settings`.

Total: 8 + 12 + 10 + 9 + 13 + 11 + 12 = 75 tabel.

## 3. Temuan audit dan koreksi

1. **Normalisasi recipient notification:** UNIQUE delivery membutuhkan identitas penerima yang kanonis. Ditambahkan `recipient_normalized varchar(320) NOT NULL` ke `notification_deliveries` di logical schema dan data dictionary; DDL memakai UNIQUE (`outbox_message_id`, `recipient_normalized`, `channel`). Normalisasi ditentukan sesuai channel, bukan sekadar lower-case untuk semua jenis alamat.
2. **Payment transaction stage uniqueness:** `payment_transactions` hanya menyimpan fakta pembayaran yang telah diakui dan tidak memiliki status void/ignored. UNIQUE (`payment_obligation_id`, `payment_stage`) harus berupa unique constraint biasa, bukan partial index. Kontrak logical schema, data dictionary, dan DDL diselaraskan.
3. **Payment obligation cardinality:** V1 menetapkan satu PaymentObligation per Booking. UNIQUE (`booking_id`) dan UNIQUE (`obligation_code`) ditulis eksplisit; kode kewajiban unik global.
4. **Submission-to-transaction ownership:** FK sederhana ke submission dan obligation tidak menjamin keduanya berasal dari kewajiban yang sama. DDL menambahkan UNIQUE target (`payment_submissions.id, payment_obligation_id, payment_stage`) dan FK komposit dari PaymentTransaction.
5. **Refund source ownership:** refund harus menunjuk PaymentTransaction dari PaymentObligation yang sama. DDL menambahkan UNIQUE target (`payment_transactions.id, payment_obligation_id`) dan FK komposit dari Refund.
6. **Booker contact validation:** database hanya dapat memastikan minimal satu email/phone terisi dan tidak kosong. Verifikasi kanal adalah proses aplikasi; tidak dapat disimpulkan hanya dari nilai kolom kontak.
7. **Status type convention:** konvensi umum diubah menjadi `varchar(n)`; panjang aktual mengikuti deklarasi eksplisit tiap kolom di data dictionary, misalnya `varchar(24)`. Tidak ada override global yang bertentangan dengan tipe per tabel.
8. **Private Trip Offer creation order:** tidak ada siklus FK karena Offer tidak menyimpan `booking_id`. Offer dibuat sebelum Booking sehingga FK Booking ke Offer dapat dibuat langsung.

## 4. Relasi komposit yang harus dipertahankan

- Departure package harus dimiliki TravelProduct yang sama.
- Booking departure dan price package harus cocok dengan TravelProduct Booking.
- CapacityAllocation harus memakai pasangan Booking–Departure yang benar.
- PaymentTransaction dan PaymentSubmission harus memiliki PaymentObligation serta payment_stage yang sama.
- Refund dan PaymentTransaction sumber harus memiliki PaymentObligation yang sama.

Target UNIQUE komposit wajib dibuat sebelum FK yang menggunakannya. FK opsional menggunakan perilaku NULL yang disengaja; jangan membuat dummy reference.

## 5. Hal yang belum menjadi keputusan final

Audit menemukan cakupan dokumentasi lengkap, tetapi beberapa aturan belum dapat difinalisasi tanpa keputusan bisnis/operasional:

1. Versi PostgreSQL minimum dan strategi UUID/migration.
2. Kebijakan refund resmi, persetujuan pelanggan, dan bukti payout yang diterima.
3. Nilai/aturan DP, deadline DP/pelunasan, dan penanganan pembayaran kurang/lebih.
4. Field peserta yang wajib, emergency contact, dan retensi PII.
5. Apakah Departure Private Trip dibuat per Booking atau dapat dipakai beberapa rombongan.
6. Apakah penyesuaian harga meeting point boleh bernilai negatif.
7. Detail status final untuk setiap state machine dan kebijakan expiry/hold.
8. Strategi immutable append-only melalui privilege database atau trigger.

Keputusan yang belum tersedia tidak boleh diisi dengan angka, status, atau default bisnis hasil asumsi.

## 6. Perubahan scope NUN ADVENTURE per 4 Desember 2026

Merchandise, penyewaan alat mandiri, dan transportasi/armada mandiri dinyatakan di luar V1. Audit skema tetap mencakup 75 tabel yang sudah ada; tidak ada tabel khusus stok/penjualan barang, unit aset sewaan, kontrak rental, jadwal armada, kendaraan, atau pengemudi. Tabel `add_ons` hanya untuk layanan pelengkap perjalanan yang melekat pada produk/Booking. Baris `private_trip_offer_lines` memiliki `line_category` terstruktur (`TRIP_SERVICE`, `TRANSPORT`, `LODGING`). TRANSPORT dapat menjadi komponen paket/quotation semua format perjalanan sesuai itinerary; LODGING menjadi komponen quotation Private Trip Camping. Validasi use case mencegah rental mandiri dan tidak mengelola armada.

## 7. Batas audit dan gerbang berikutnya

Yang sudah diverifikasi:
- Kesamaan nama tabel antara logical schema dan data dictionary.
- Cakupan semua tabel data dictionary di DDL design.
- Konsistensi perubahan recipient normalization dan unique key pembayaran yang dicatat di dokumen.
- Urutan PrivateTripOffer sebelum Booking.

Yang belum dilakukan:
- Menjalankan SQL DDL terhadap PostgreSQL.
- Memeriksa seluruh FK/constraint melalui catalog PostgreSQL.
- Menguji migration up/down dan rollback.
- Menguji race condition kapasitas, konversi offer, payment, refund, serta reconciliation.
- Memvalidasi performa index menggunakan EXPLAIN ANALYZE pada query nyata.

**Kesimpulan:** cakupan tabel dokumentasi lengkap pada 75/75 tabel. Rancangan fisik sudah lebih konsisten, tetapi belum boleh disebut migration-ready sampai keputusan terbuka diselesaikan dan DDL aktual lolos validasi PostgreSQL serta pengujian integrasi.
