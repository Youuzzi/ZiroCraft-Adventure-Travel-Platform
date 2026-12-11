# Blueprint Resolusi Schema Gaps V1

> **Cakupan SG-003/SG-004 saat ini:** SG-003 tidak memerlukan persistence operasional PRE_TRIP. SG-004 hanya memerlukan roster kru Departure sederhana sesuai [Model Operasional V1](./operational-model-v1.md) dan [Spesifikasi Roster Kru](./sg-004-minimal-departure-crew-roster-specification.md).


> Status per 12 Desember 2026: source `main` memiliki 100 Prisma models/tables, 876 scalar columns, dan delapan migrations; Main CI #2242 SUCCESS pada exact commit `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`. Sembilan commit setelah baseline PR #98 merupakan perubahan dokumentasi-only. SG-001 dan SG-008 database/schema changes sudah merged ke main; SG-003/SG-004 documentation closure merged via PR #60 dan SG-003 scope CHECK via PR #61. Blueprint ini membedakan persistence yang sudah ada dari kontrak schema yang sudah ditetapkan tetapi belum dimigrasikan. Baseline Prisma/SQL harus selalu diverifikasi terhadap migration aktual, bukan proposal historis. Setiap perubahan harus direview terhadap PostgreSQL DDL, foreign keys, indexes, constraints, lifecycle, dan integration tests sebelum migration dibuat.

## 1. Ringkasan kesenjangan schema

| ID | Domain | Kesenjangan saat ini | Target desain | Penghambat |
|---|---|---|---|---|
| SG-001 | Booking | Persistence peserta, Booker-level attestation, checkout context/slot tersedia pada main; TemporaryRestrictedUpload dan guard KTP masih tersisa dari rancangan lama | Gunakan checkout context/slot tanpa upload KTP; hapus TemporaryRestrictedUpload dan guard KTP melalui migration additive; NIK disimpan sebagai PII terenkripsi | Schema checkout lama perlu migration cleanup untuk artefak upload KTP; runtime checkout dan akses Booker pasca-checkout masih memerlukan implementasi |
| IDENTITY-001 | Identity / Restricted Evidence | Abstraksi identity-document policy berversi per instalasi belum tersedia; nama field `ktp_address_ciphertext` pada schema SG-001 bersifat legacy meskipun nilainya adalah alamat yang diketik dan dienkripsi, bukan foto/dokumen KTP. Dependency `KTP_FRONT` pada checkout adalah artefak migration lama, bukan kebutuhan universal Core | Pisahkan policy identitas dari persistence alamat: NUN V1 meminta NIK 16 digit dan alamat terdaftar yang diketik; tidak ada upload KTP atau RestrictedEvidenceRecord identitas. Cleanup SG-001 menghapus dependency upload/KTP_FRONT tanpa menghapus field alamat terenkripsi yang masih dibutuhkan. Perubahan nama/abstraksi field dan policy identitas lintas instalasi ditangani sebagai schema design/migration terpisah setelah kontraknya ditetapkan | Blocker untuk abstraksi identitas Core lintas instalasi; bukan blocker keputusan upload KTP NUN, tetapi cleanup legacy tetap blocker runtime checkout |
| API-ACCESS-001 | Booking | Kontrak API membutuhkan akses Booker setelah checkout, tetapi schema main belum memiliki persistence grant terpisah | Tambahkan `PublicBookingAccessGrant` hash-only, satu per Booking, cookie capability terbatas, expiry/revocation, dan rotasi idempotent | Blocker untuk finalisasi API Booking dan runtime checkout/payment publik |
| API-ACCESS-002 | Private Trip | Main belum memiliki grant akses Request yang terpisah | `PublicPrivateTripRequestAccessGrant` hash-only, scope satu Request, cookie HttpOnly; endpoint public read Request/Offer dan accept/decline tanpa akun/OTP/link | Desain API/schema/authorization/testing telah ditetapkan; migration dan runtime belum tersedia |
| PAY-EXCEPTION-001 | Payment | Main belum memiliki persistence receipt yang belum dapat diakui sebagai PaymentTransaction | `PaymentException`, `PaymentExceptionApplication`, dan `PaymentExceptionResolution`; receipt tepercaya, penggabungan receipt ke tahap tepat, return funds, close duplicate/invalid, serta upload bukti `REFUND_PROOF` melalui target `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` | Desain Domain/Database/API/Testing telah ditetapkan; migration PaymentException, PaymentExceptionReturnPayoutAttempt, target upload intent `payment_exception_return_payout_attempt_id`, serta runtime belum tersedia |
| PARTICIPANT-LIFECYCLE-001 | Booking | Main hanya mengizinkan `BookingParticipant.status=ACTIVE`; `BookingCancellationRequest` belum memiliki `scope_type`/`participant_id` dan partial unique index hanya membatasi satu request aktif per Booking | Tambahkan status `CANCELLED` dan `FORFEITED`; `scope_type` BOOKING/PARTICIPANT; `participant_id` nullable dengan composite FK; dua partial unique index terpisah (satu request BOOKING aktif per Booking, satu request PARTICIPANT aktif per peserta); larang dua scope aktif bersamaan melalui transaksi yang mengunci Booking; slot tidak dialihkan otomatis | Blocker untuk pembatalan satu peserta dalam Booking rombongan, beberapa request peserta yang independen, dan forfeiture H-3 |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | Payment / Refund | Main belum memiliki ledger atribusi pembayaran peserta; Refund belum menyimpan `booking_participant_id`, `payment_transaction_id` masih wajib, dan join sumber multi-transaksi belum tersedia | Transaksi provider tetap agregat per Booking; tambahkan ledger alokasi immutable, adjustment append-only, `Refund.booking_participant_id`, ubah pointer legacy `Refund.payment_transaction_id` menjadi nullable, dan tambahkan `refund_payment_transaction_sources` untuk sumber DP/BALANCE | Desain telah disetujui dan didokumentasikan; migration additive, locking, runtime, dan pengujian masih harus dibuat |
| PAYMENT-PLAN-001 | Payment | CHECK `payment_obligations_deposit_amount_ck` pada `main` masih mengizinkan DP >=50% dan <100% dari kebijakan lama | Pilihan pelanggan hanya FULL 100% atau DP tepat 50%; client hanya mengirim `paymentPlan`, backend menghitung DP otomatis, dan CHECK database diperketat menjadi `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE. Migration melakukan preflight terhadap kewajiban legacy; jika ditemukan nominal DP selain 50%, migration berhenti dan meminta rekonsiliasi eksplisit, bukan mengubah riwayat uang secara otomatis | Migration additive dan PostgreSQL constraint test wajib sebelum runtime Payment/Booking diaktifkan |
| REFUND-PAYOUT-001 | Refund | Main hanya memiliki UNIQUE (`refund_id`, `payout_sequence`) sehingga secara schema masih memungkinkan lebih dari satu RefundPayout sukses untuk satu Refund | Tambahkan UNIQUE (`refund_id`) pada tabel `refund_payouts`; retry dan kegagalan tetap dicatat pada `refund_payout_attempts`, sedangkan satu payout sukses menjadi satu-satunya fakta uang keluar | Migration additive dan test constraint/concurrency wajib sebelum Refund runtime |
| SG-003 | Operations | Tidak ada kebutuhan persistence PRE_TRIP; panduan peserta merupakan konten editorial CMS | Gunakan konten CMS yang sudah ada | Tidak |
| SG-004 | Crew | Kontrak roster sederhana sudah ditetapkan; persistence belum tersedia | Implementasikan DepartureCrewRosterEntry sederhana sesuai spesifikasi roster | Ya, sebelum Admin crew roster runtime |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai melalui PR #29; pengujian PostgreSQL multi-client lulus |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; expiry challenge tetap diverifikasi melalui pencarian unique session token | Selesai melalui PR #29; catalog assertion lulus |
| SG-008 | CMS/Media | Purpose/domain classification dan association guards sudah tersedia di main | Five-purpose immutable classification, typed upload intents, lima purpose-association triggers pada baseline `main`, satu target purpose-association trigger tambahan untuk Team Directory, serta typed financial-claim target PaymentException yang terpisah; RestrictedEvidence tetap terpisah | Database diimplementasikan melalui PR #46; gerbang runtime dan lingkungan target masih harus dipenuhi |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, strategi rollback, dan ownership tetap jelas.

## 2. SG-001 — Data peserta pada checkout publik (penyesuaian cakupan)

> Kontrak engineering terperinci: [SG-001 — Booking dan Public Checkout Design V1](./sg-001-booking-public-checkout-design.md). Blueprint ini merupakan peta gap tingkat tinggi; persistence field, keamanan checkout session tanpa upload identitas, urutan lock, kompatibilitas migration, dan acceptance criteria dijelaskan pada desain terkait. Baseline schema SG-001 telah digabung ke main melalui PR #40; audit silang API kemudian menemukan `PublicBookingAccessGrant` yang belum memiliki persistence. Runtime tetap menunggu storage/scanner adapter, pengujian keamanan aplikasi, dan gerbang operasional go-live.

### 2.1 Temuan dan keputusan alur

Desain SG-001 sebelumnya mengusulkan `BookingParticipantIntake` dengan token, delivery channel, expiry, revocation, dan reissue. Proposal tersebut tidak sesuai dengan alur pelanggan yang ditetapkan: seluruh data peserta diisi langsung pada halaman checkout website publik, bukan melalui tautan intake terpisah.

Alur yang menjadi baseline:
1. Pengunjung memilih trip, paket, Departure, Meeting Point, jumlah peserta, dan add-on pada website publik.
2. Checkout menampilkan Data Pemesan dan satu form Data Peserta untuk setiap orang.
3. Setiap peserta mempunyai record tersendiri; Booker dapat mengisi seluruh form dalam satu checkout dan memberikan satu persetujuan untuk seluruh pengajuan.
4. Seluruh data peserta dikirim bersama checkout Booking dalam satu request; server membuat BookingParticipant records dalam transaksi Booking.
5. Setelah Booking dibuat, pelanggan tetap berada di website NUN pada halaman pembayaran yang terikat ke Booking. Tidak ada payment link terpisah, external hosted checkout redirect, participant invitation link, OTP, atau reissue link dalam baseline V1.

### 2.2 Dampak schema

**SG-001 token-intake model dibatalkan.** Jangan membuat tabel `BookingParticipantIntake` untuk menyimpan token atau workflow undangan. Lakukan audit terhadap model `BookingParticipant` yang sudah ada dan cocokkan seluruh field dengan confirmed participant requirements pada [Client Decision Register](../business/client-decisions-and-open-items.md).

Catatan historis: sebelum migration SG-001 melalui PR #40, baseline main hanya memiliki `full_name`, `identity_reference_ciphertext`, `phone`, `emergency_contact_name`, `emergency_contact_phone`, `special_notes`, `status`, dan relasi generik ke `RestrictedEvidenceRecord`. Migration PR #40 sudah menambahkan `date_of_birth`, `gender_code`, `ktp_address_ciphertext`, `hiking_booking_code`, `emergency_contact_relationship`, `health_notes_ciphertext`, `checkout_participant_slot_id`, `intake_schema_version`, serta Booker-level checkout attestation pada Booking. Field tersebut sudah ada pada Prisma/schema main, tetapi belum dideploy ke production.

Keputusan Owner 9 Desember 2026 menetapkan NUN V1 hanya menerima NIK 16 digit sebagai teks; foto/scan KTP tidak dikumpulkan, tidak diunggah, dan tidak disimpan. Relasi generik `RestrictedEvidenceRecord` bukan jalur KTP NUN. `TemporaryRestrictedUpload` dan guard legacy `KTP_FRONT` masih ada pada main dan wajib dihapus melalui migration additive sebelum runtime checkout. NIK disimpan melalui `identity_reference_ciphertext` dan dienkripsi sebelum persistence; field nullable dipertahankan untuk kompatibilitas legacy, sedangkan validasi checkout baru wajib menolak NIK kosong/tidak valid. `ktp_address_ciphertext` adalah nama field legacy untuk alamat terdaftar yang diketik, bukan file KTP. Alamat terdaftar tetap diwajibkan sesuai Privacy Notice NUN. Target schema canonical adalah `registered_address_ciphertext`; lakukan rename/mapping melalui migration additive forward-only yang mempertahankan ciphertext apa adanya, menjaga nullability intake legacy, dan menegakkan kelengkapan hanya pada intake V1 baru. Jangan menghapus atau mengubah nilai alamat saat cleanup upload KTP. NIK tidak membuktikan kewarganegaraan. WNI-only adalah eligibility policy NUN V1; verifikasi operasional dilakukan NUN di luar Core dan tidak menambah upload dokumen. Peserta minimal berusia 17 tahun saat checkout; tidak ada guardian attestation atau attestation individual peserta. SG-001 memakai perluasan BookingParticipant dan checkout context/slots, bukan `BookingParticipantIntake` token table.

NIK dan alamat peserta merupakan PII: enkripsi pada application layer, masking pada response/log, permission terpisah untuk akses lengkap, dan AuditEvent untuk sensitive read. Kewajiban ini tidak bergantung pada upload dokumen identitas.

### 2.3 Pemetaan persistence SG-001 pada main

| Kebutuhan checkout | Prisma/SQL main representation | Status |
|---|---|---|
| Full name | `full_name` tersedia | Gunakan field existing |
| NIK | `identity_reference_ciphertext` tersedia nullable | Pastikan kontrak field ini memang NIK; wajibkan pada validasi Booking baru dan jangan menyimpan plaintext |
| Phone peserta | `phone` tersedia nullable | Wajibkan pada validasi Booking baru |
| Emergency contact name/phone | Keduanya tersedia nullable | Wajibkan pada validasi Booking baru |
| Kebijakan identitas V1 | WNI-only diputuskan; tidak ada field region/nationality di payload V1 | Komunikasikan eligibility WNI-only; jangan klaim NIK/KTP membuktikan kewarganegaraan; tutup prosedur verifikasi operasional sebelum go-live; desain identity-document abstraction untuk ekspansi WNA sebagai perubahan additive |
| Date of birth | `BookingParticipant.date_of_birth DATE` | Tersedia pada main melalui PR #40; runtime wajib menegakkan usia minimal 17 tahun saat checkout |
| Gender | `gender_code varchar(24)` | Added; CHECK `MALE`/`FEMALE` |
| Alamat terdaftar (label UI NUN: alamat sesuai KTP) | Target canonical `registered_address_ciphertext bytea`; main masih memakai legacy `ktp_address_ciphertext bytea` untuk teks alamat terdaftar yang diketik dan dienkripsi; bukan foto KTP | Tetap wajib untuk NUN V1 dan tidak dihapus dalam cleanup upload KTP. Migration additive forward-only memetakan/rename kolom sambil mempertahankan ciphertext dan kompatibilitas intake version 0 |
| Official hiking/SIMAKSI booking code | `hiking_booking_code varchar(100)` | Added; required for V1 checkout |
| Emergency contact relationship | `emergency_contact_relationship varchar(80)` | Added; required for V1 checkout |
| Health/allergy notes | `health_notes_ciphertext bytea` tersedia; legacy `special_notes` dipertahankan | Field baru opsional dan dienkripsi pada application layer |
| Foto/scan KTP | Tidak ada field atau relasi khusus untuk KTP; relasi `RestrictedEvidenceRecord` bersifat generik | Tidak ada upload KTP, `KTP_FRONT`, `TemporaryRestrictedUpload`, atau RestrictedEvidenceRecord KTP pada NUN V1; NIK adalah PII teks terenkripsi |
| Booker checkout attestation | `Booking` fields `data_attested_by_booker`, `data_attested_at`, `attestation_text_version`, `checkout_intake_version` | Added; no participant-level attestation field |

Kebijakan WNI-only untuk V1 telah CONFIRMED dan tidak memerlukan sign-off operasional tambahan sebagai keputusan baru. Peserta harus berusia minimal 17 tahun saat checkout; tidak ada persetujuan orang tua/wali. Foto KTP tidak dikumpulkan; NIK diketik manual dan dienkripsi. Satu Booker boleh mengisi seluruh data peserta dalam satu checkout; tidak ada konfirmasi individual peserta. Booker memberikan satu attestation pada tingkat checkout. Gender menggunakan controlled code `MALE`/`FEMALE` dengan label UI `Laki-laki`/`Perempuan`; panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male`/`Female`. Migration telah digabung ke main melalui PR #40. Baris legacy tetap version 0 dan nullable; baris V1 adalah version 1 dan dijaga conditional CHECK constraint serta deferred trigger kelengkapan Booking/peserta tanpa syarat file KTP (membutuhkan migration additive untuk menghapus guard lama). Field dan tabel ini tersedia pada Prisma schema/migration di main, tetapi belum dideploy ke production. Lihat [Desain SG-001 V1](./sg-001-booking-public-checkout-design.md) untuk kontrak field serta detail kegagalan/keamanan.

### 2.4 Persyaratan transaksi dan API

- `POST /public/bookings` memerlukan checkout context cookie yang cocok dengan Departure target; context ACTIVE dipakai untuk pembuatan pertama dan context COMPLETED hanya boleh dipakai untuk replay idempotent dengan key/payload identik. `participantCount` dan `participants[]` harus sama. Private Trip Offer acceptance memakai context yang terikat pada Offer yang tepat.
- Setiap elemen peserta berisi field wajib sesuai register keputusan dan satu Booker-level attestation pada checkout. Tidak ada upload KTP, upload intent, TemporaryRestrictedUpload, CLEAN evidence, atau RestrictedEvidenceRecord KTP pada NUN V1.
- Backend memvalidasi seluruh field peserta, termasuk NIK 16 digit sebagai string, lalu mengenkripsi NIK sebelum persistence. Tidak ada Booking dengan placeholder participant yang belum memiliki data wajib.
- Booking, seluruh BookingParticipant, snapshot, add-ons, PaymentObligation, CapacityAllocation, `PublicBookingAccessGrant`, history, audit, Outbox, dan idempotency result harus mengikuti transaction boundary Booking.
- Checkout harus idempotent. Retry request yang sama tidak boleh menggandakan Booking atau participant records.
- Jika kapasitas tidak tersedia atau satu peserta gagal validasi, seluruh transaksi checkout gagal secara atomik; jangan meninggalkan Booking/slot peserta parsial.
- Participant PII tidak boleh dikembalikan ke Booker melebihi kebutuhan tampilan dan access scope. Masking dan backend authorization tetap berlaku.
- Satu attestation Booker pada checkout menyatakan data seluruh peserta yang dikirim benar; ini bukan OTP atau bukti verifikasi identitas terpisah.

#### 2.4.1 API-ACCESS-001 — akses Booker setelah checkout

Audit silang menemukan bahwa `PublicCheckoutContext` memiliki idle timeout 30 menit dan absolute lifetime 2 jam serta menjadi COMPLETED setelah Booking dibuat. Context tersebut tidak dapat menjadi credential untuk membaca instruksi pembayaran sampai H-3. Kontrak API sebelumnya menyebut verified Booker access context tetapi belum memiliki tabel/token persistence yang mendukungnya.

Target additive:
- Tambahkan `PublicBookingAccessGrant` satu record per Booking, dengan `access_token_hash`, `expires_at`, `revoked_at`, `last_used_at`, dan timestamp.
- Token 256-bit hanya diterbitkan melalui cookie host-only Secure/HttpOnly; tidak ada token di JSON, URL, log, atau browser storage.
- Grant hanya memberi akses ringkasan aman Booking, instruksi pembayaran, upload bukti, dan PaymentSubmission untuk Booking yang sama.
- Retry idempotent identik dengan context cookie yang masih valid boleh merotasi token dan mengirim ulang cookie tanpa membuat Booking kedua. Context COMPLETED tetap tidak boleh membuat Booking/upload intent baru.
- Masa berlaku default 30 hari setelah akhir Departure atau Booking terminal (mana yang lebih akhir), melalui konfigurasi engineering. Reschedule memperbarui expiry.
- Tidak ada akun pelanggan, password, OTP, magic link, atau public recovery endpoint. Kehilangan cookie ditangani melalui kanal resmi NUN.

Target ini merupakan kebutuhan schema/API baru, bukan bagian dari migration SG-001 yang sudah digabung. Tambahkan migration additive setelah kontrak grant, tipe digest, FK, uniqueness, expiry/revocation, dan schema review disetujui. Migration ini tidak bergantung pada selesainya IDENTITY-001 karena grant hanya mengikat Booking dan tidak mengubah model identitas peserta; jangan mengklaim tersedia pada main sebelum migration benar-benar digabung.
### 2.5 Batas policy

Kebutuhan field peserta dan alur checkout langsung sudah menjadi baseline. Tidak ada akun pelanggan, OTP pelanggan, participant invitation link, atau endpoint intake terpisah. Engineering menetapkan seluruh field teks wajib harus lengkap dan lolos validasi sebelum Booking dibuat. Tidak ada bukti KTP, Restricted Evidence, upload intent, atau temporary upload context identitas pada checkout NUN V1.

### 2.6 Pengujian penerimaan

- Checkout satu peserta membuat satu BookingParticipant.
- Checkout beberapa peserta membuat tepat satu record per peserta dan jumlahnya sama dengan participantCount.
- Data Peserta tampil langsung pada checkout; satu Booker boleh mengisi semua bagian, dan satu attestation Booker mencakup seluruh pengajuan.
- Tidak ada participant-intake token, invitation link, OTP, atau endpoint intake terpisah.
- Checkout gagal atomik bila field wajib salah/tidak lengkap atau kapasitas tidak tersedia.
- Retry dengan Idempotency-Key sama tidak menggandakan Booking maupun peserta; grant akses dirotasi dan cookie diterbitkan ulang bila context cookie masih valid.
- NIK lengkap tidak muncul pada log/audit umum; NIK dimasking pada tampilan biasa dan evidence privat dari domain lain tidak dapat diakses publik.
- Upload authorization satu-object/write-only diuji pada SG-008 untuk bukti pembayaran, refund, dan lampiran Finance; bukan sebagai bagian checkout identitas SG-001.
- Checkout tidak bergantung pada scanner atau claim evidence. Kegagalan scanner diuji pada SG-008 dan tidak boleh membuat asset yang belum CLEAN dapat dipublikasikan/dipakai.
- Retry/rollback/idempotency checkout mengikuti kontrak SG-001; expiry/cleanup upload privat mengikuti kontrak SG-008 untuk purpose yang memang menggunakannya.

### 2.7 Artefak upload identitas legacy pada schema SG-001 di main

Migration SG-001 PR #40 menambahkan `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `TemporaryRestrictedUpload` untuk desain awal pengumpulan foto KTP. Keputusan Owner 9 Desember 2026 menghapus seluruh kebutuhan foto KTP pada NUN V1. Karena itu:

- `PublicCheckoutContext` dan `CheckoutParticipantSlot` tetap digunakan untuk mengikat sesi checkout dan urutan peserta; keduanya bukan credential akun pelanggan.
- `TemporaryRestrictedUpload`, field/relasi upload KTP, `KTP_FRONT`, deferred guard yang mewajibkan KTP evidence, dan claim RestrictedEvidence KTP tidak boleh digunakan pada checkout NUN V1.
- Migration additive sebelum runtime checkout harus menghapus tabel/kolom/constraint/index/trigger yang hanya ada untuk upload KTP. Jangan menghapus data legacy tanpa preflight; pastikan belum ada row aktif/claimed dan dokumentasikan strategi jika ditemukan data.
- BookingParticipant tetap menerima NIK sebagai string 16 digit, divalidasi dan dienkripsi server-side. NIK tidak menjadi primary key; tampilan biasa masked dan akses penuh memerlukan permission PII.
- Bukti pembayaran, refund, dan lampiran Finance tetap memakai MediaAsset purpose masing-masing; ini bukan upload KTP dan tidak dihapus oleh keputusan ini.
- Checkout attestation Booker tetap berada pada tingkat Booking/checkout; tidak ada attestation peserta individual atau alur wali.

Migration cleanup, Prisma update, catalog assertion, dan pengujian PostgreSQL wajib selesai sebelum runtime checkout diimplementasikan. PR dokumentasi ini tidak mengubah schema/migration.



## 3. SG-003 — model operasional PRE_TRIP yang disederhanakan

SG-003 tidak lagi membuat subsystem checklist/readiness PRE_TRIP internal. NUN menerbitkan panduan perlengkapan/persiapan peserta melalui kemampuan konten paket CMS yang sudah ada dan mengoordinasikan peserta/kru secara offline. Tidak diperlukan tabel DeparturePreparation, snapshot checklist, readiness state, workflow evidence, atau TripExecution READY gate. Lihat [Model Operasional V1](./operational-model-v1.md).

## 4. SG-004 — roster kru Departure sederhana

SG-004 mempertahankan roster kru sederhana per Departure yang dikelola Admin. Record persistence dan kontrak CRUD yang dituju dijelaskan pada [Spesifikasi Roster Kru Departure Sederhana](./sg-004-minimal-departure-crew-roster-specification.md). Tidak diperlukan katalog CrewRole, lifecycle planned-assignment, trigger overlap/buffer, atau handoff otomatis ke TripExecution. Konfirmasi dan ketersediaan kru tetap dilakukan offline. Model roster sederhana ini merupakan satu-satunya schema gap SG-004 yang tersisa; migration/runtime belum diimplementasikan pada main.

## 5. SG-005 — Durable RateLimitBucket (implemented on main via PR #29)

### 5.1 Implemented schema and service contract

Model: RateLimitBucket  
Table: rate_limit_buckets

| Field | Defined target type | Rule |
|---|---|---|
| id | UUID PK | Internal |
| action | VARCHAR(64) | LOGIN, MFA_TOTP, MFA_RECOVERY, MFA_STEP_UP, etc. |
| scope_hash | VARCHAR(128) | HMAC hash of action/account/IP/session scope; no raw PII |
| window_started_at | TIMESTAMPTZ | Fixed window start |
| attempt_count | INT | Non-negative |
| blocked_until | TIMESTAMPTZ nullable | Current block end |
| expires_at | TIMESTAMPTZ | Cleanup boundary |
| created_at / updated_at | TIMESTAMPTZ | Timestamps |

Constraints/indexes:
- UNIQUE(action, scope_hash, window_started_at).
- Index expires_at for cleanup.
- CHECK attempt_count >= 0.
- Atomic UPSERT/increment; concurrent API instances share the same counters.
- HMAC key harus menjadi secret terpisah dari MFA encryption key. V1 saat ini menggunakan satu key aktif; rotasi mereset bucket aktif dan hanya boleh dilakukan setelah maximum block window berlalu atau setelah transisi dual-key diimplementasikan.
- No raw email, phone, IP address, session token, or recovery code stored.

Rate limit policy defines account + IP buckets, action, fixed window, threshold, block duration, and Retry-After. Current defaults are 5 requests per 300-second window with a 300-second block; values are bounded/configurable via `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_MAX_ATTEMPTS`, and `RATE_LIMIT_BLOCK_SECONDS`. It counts all requests for each action, not only failed attempts.

### 5.2 Tests

- Parallel increments cannot lose attempts.
- Two API instances observe same bucket.
- Window rollover resets safely.
- Expired cleanup does not remove active blocked bucket.
- HMAC key rotation is currently single-key; do not rotate during an active block window. Dual-key rotation is a future hardening item.
- Rate limit DB outage follows explicit fail-safe policy.

## 6. SG-006 — MFA challenge expiry index decision (resolved)

PR #17 awal menambahkan `sessions_pending_challenge_expiry_idx`, tetapi query challenge mencari Session melalui unique `token_hash` dan memeriksa `challenge_expires_at` pada row yang sama. Tidak ada cleanup worker yang menggunakan index tambahan tersebut.

PR #29 memilih untuk **menghapus index yang tidak digunakan**. Field `challenge_expires_at` dan server-side expiry checks tetap dipertahankan. Catalog assertions memastikan index tersebut tidak ada dan expiry index rate-limit yang benar-benar digunakan cleanup job tersedia.


## 7. SG-008 — MediaAsset purpose/domain classification

> Rancangan kanonis terperinci: [SG-008 — Desain Isolasi Purpose Media CMS dan Domain V1](./sg-008-cms-media-purpose-isolation-design.md). Bagian ini hanya ringkasan tingkat tinggi; dokumen tersebut menjadi acuan utama untuk inventaris association, peta purpose, tahapan migration, strategi DB trigger, permission akses, penanganan kegagalan, dan pengujian.

### 7.1 Implemented schema baseline

Migration Prisma/SQL `20261207150000_sg008_media_asset_purpose_isolation` menambahkan `MediaAsset.purpose`, `MediaAssetUploadIntent`, allowlist lima purpose, typed financial targets, penegakan identitas/purpose immutable, lima purpose-association triggers (gallery, page revision, site configuration revision, product draft media, dan travel-product revision media), financial claim binding, serta pemeriksaan publikasi berbasis purpose. Target `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS mengikat upload intent ke PaymentExceptionReturnPayoutAttempt yang dimiliki exception yang sama; typed financial-claim validation dijalankan saat attempt difinalisasi menjadi RETURN_FUNDS resolution setelah tabel attempt/resolution tersedia. Ini bukan purpose-association trigger. Migration Team Directory menambah satu purpose-association trigger untuk `team_member_profile_revision_media`, sehingga keluarga purpose-association berjumlah enam setelah target tersebut diterapkan. `RestrictedEvidenceRecord` tetap menjadi subsistem penyimpanan terenkripsi yang terpisah dan tidak boleh diubah menjadi `MediaAsset`.

### 7.2 Proposed V1 purpose vocabulary

| Purpose | Owner and association paths |
|---|---|
| `CMS_CONTENT` | GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia |
| `CATALOG_CONTENT` | ProductMedia, TravelProductRevisionMedia |
| `PAYMENT_PROOF` | PaymentSubmission.proof_media_asset_id |
| `REFUND_PROOF` | RefundPayout.proof_media_asset_id |
| `EXPENSE_ATTACHMENT` | Expense.attachment_media_asset_id |

CMS and Catalog are intentionally separate. Same binary needed by both domains must be copied to a distinct MediaAsset/storage key; one asset cannot be shared cross-purpose. `OPERATIONAL_PRIVATE` is not included in V1 because no Operations/Crew MediaAsset association exists in the audited schema. Add it only with a concrete future association.

Purpose is server-assigned and immutable. Visibility and scan_status remain independent. Financial proof/attachment asset references are one-to-one to prevent reusing the same file across PaymentSubmission, RefundPayout, or Expense; CMS_CONTENT/CATALOG_CONTENT may be reused within their own purpose. Public delivery accepts CMS_CONTENT or CATALOG_CONTENT only when CLEAN + PUBLIC + attached to the currently published revision owned by the corresponding domain.

### 7.3 Runtime and environment gates

- Jalankan preflight read-only pada setiap target DB/storage yang sudah berisi data; simpan bukti hasil nol baris atau classification manifest yang ditandatangani dan diberi versi. Hentikan proses jika provenance ambigu, object hilang, checksum tidak cocok, atau penggunaan ulang lintas-purpose belum terselesaikan.
- Implementasikan alur upload/complete/claim/read/delivery yang dibatasi per domain beserta cleanup worker menggunakan schema yang sudah digabung ke main; jangan membuat ulang migration SG-008 atau field purpose.
- Select and verify storage/scanner/CDN/KMS adapters and staging capabilities before activation.
- CMS list/read/attach sees CMS_CONTENT only; Catalog sees CATALOG_CONTENT only. Financial evidence remains RESTRICTED.
- RestrictedEvidenceRecord/KTP is outside this matrix and never becomes MediaAsset.

See SG-008 Runtime Implementation Specification for provider-neutral adapter and release requirements.

## 8. Status implementasi schema dan urutan konsistensi


Urutan pekerjaan setelah Docs-First ditutup dan implementasi diotorisasi:
1. Verifikasi baseline schema/migration terhadap Data Dictionary dan Logical Schema kanonis.
2. Implementasikan hanya kontrak domain/API yang telah disetujui beserta transaction boundary-nya.
3. Tambahkan PostgreSQL integration test, concurrency test, authorization test, dan pengujian jalur kegagalan.
4. Ajukan setiap perubahan migration/runtime berikutnya melalui PR implementasi terpisah yang ditinjau.

Rate limiting PostgreSQL yang persisten dan perilaku expiry MFA challenge merupakan bagian dari baseline Identity/Security saat ini.

## 9. Invariant lintas modul

- Jangan melakukan hard delete BookingParticipant atau fakta kru selama masih direferensikan transaksi/riwayat.
- Tidak ada participant intake token pada checkout V1. Rate-limit scope hashes tetap merupakan identifier teknis, bukan business identity.
- Snapshot DepartureHistory bersifat immutable; isinya referensi peserta terdaftar, bukan kehadiran fisik.
- TripExecution berarti eksekusi perjalanan benar-benar telah dimulai; bukan wadah perencanaan sebelum perjalanan.
- Roster kru Departure merupakan catatan administratif; fakta kru terpisah yang terikat pada eksekusi tetap berdiri sendiri.
- AuditEvent menyimpan actor/action/reason/outcome, bukan PII/secret mentah.
- Aturan Legal Hold/retensi mengendalikan erasure; backup bukan arsip tanpa batas waktu.
- Setiap perubahan schema memerlukan PostgreSQL integration test, concurrency test bila relevan, catalog assertion, dan pembaruan dokumentasi.

## 10. Item review schema yang masih tersisa

1. SG-004: turunkan migration roster kru Departure yang tepat (nama field, foreign key, uniqueness, indeks, dan penanganan version opsional) dari spesifikasi roster minimal yang disetujui. Jangan menambahkan katalog CrewRole, status konfirmasi, otomasi overlap/buffer, atau handoff TripExecution.
2. IDENTITY-001: matangkan policy dokumen identitas generik, model/version persistence, migration kompatibilitas, dan acceptance tests sesuai [Rekonsiliasi Desain Schema Identity dan Roster](./schema-design-reconciliation-identity-and-roster.md).
3. API-ACCESS-001: review dan migration additive `PublicBookingAccessGrant` sesuai §2.4.1 sebelum kontrak API Booking difinalisasi.
4. API-ACCESS-002: desain grant Request-scoped, endpoint public read Request/Offer, dan accept/decline telah ditetapkan; migration, expiry/revocation worker, dan runtime belum dibuat.
5. PAY-EXCEPTION-001: desain PaymentException, PaymentExceptionApplication, PaymentExceptionResolution, endpoint Admin, dan acceptance test telah ditetapkan; migration dan runtime persistence belum dibuat. Migration membuat tabel PaymentException dan PaymentExceptionReturnPayoutAttempt terlebih dahulu, lalu menambah `media_asset_upload_intents.payment_exception_return_payout_attempt_id` beserta FK/CHECK yang mengikat proof REFUND_PROOF ke attempt milik exception yang sama; typed financial-claim validation dijalankan saat attempt difinalisasi menjadi RETURN_FUNDS resolution (bukan purpose-association guard).

Tidak ada keputusan OTP pelanggan, akun pelanggan, participant invitation link, atau pengiriman participant intake yang masih terbuka untuk V1.

## Sequencing dependency

Blueprint ini memetakan persistence yang sudah tersedia dan schema gap yang masih tersisa; dokumen ini bukan izin untuk membuat migration atau runtime. Setiap perubahan schema harus direview terhadap domain ownership, kontrak API, Prisma schema, migration chain, DDL constraints/indexes/triggers, serta PostgreSQL integration/concurrency test sebelum diusulkan ke main. Implementasi tetap menunggu penutupan audit Docs-First seluruh modul.

## 11. Cross-domain migration dependency graph — audit 11 Desember 2026

### 11.1 Baseline and rules

This is a target dependency graph, not a list of migrations already present. Main remains eight migrations / 100 models / 876 scalar columns. No migration ID/timestamp is assigned here. One work package may require multiple migrations; keep bounded-context ownership and do not combine unrelated modules merely to reduce migration count.

All work packages require M0 read-only inventory, clean-deploy and populated-upgrade tests, catalog assertions, and feature flags OFF until application compatibility is proven. Independent branches may proceed in parallel after M0, but hard FK/trigger dependencies below must be respected.

### 11.2 Dependency DAG

```text
MAIN BASELINE: Identity, Booking, Payment, CMS, Crew, Finance,
               MediaAsset + MediaAssetUploadIntent + SG-008 purpose guards,
               OutboxMessage + LegalHold/DataRetentionPolicy foundations
                              |
                              v
M0  READ-ONLY INVENTORY + EXPLICIT LEGACY DISPOSITION
 |
 +--> M1A SG-001 KTP upload cleanup (preserve encrypted address/context/slots)
 +--> M1B exact 50% DP + Booker nonblank CHECK
 +--> M1C CapacityAllocation composite-FK correction
 +--> M1D one successful RefundPayout per Refund
 |
 +--> M2A API-ACCESS-001/002 public capability grants
 +--> M2G AuditEvent actor provenance (target actor_type/actor_reference)
       |--> M2B User invitation/password-reset token persistence
       |--> M3C SYSTEM_IMPORT audit provenance
       |--> M3D export-worker audit provenance
       +--> M4D worker/provider audit provenance
 +--> M2C IDENTITY-001 generic document policy (after M1A)
 +--> M2D PARTICIPANT-LIFECYCLE-001
 +--> M2E SG-004 DepartureCrewRosterEntry
 +--> M2F TEAM-PROFILE-001 (CMS revision + CMS_CONTENT media)
 |
 +--> M3A participant payment allocation/refund source ledger (M2D + M1D)
 +--> M3B PAY-EXCEPTION-001 (M1D + SG-008)
 +--> M3B2 REFUND-PAYOUT-EXCEPTION (M1D + RefundPayout/attempts)
 +--> M3E Expense void lifecycle (M2G + existing Expense/MediaAsset)
 +--> M3F FinanceAdjustment reversal/idempotency (M2G + existing IdempotencyRecord)
 +--> M3C typed Finance reconciliation sources (M1D + M3B + M3B2 + M2G)
  +--> M3D Finance report export jobs (M3C + M2G + source read models + Idempotency/Audit)
 +--> M4A typed RetentionSubject/Assignment + LegalHold mapping
 +--> M4B MediaAsset lifecycle fields + UploadIntent delete states
 +--> M4C FinanceEvidenceArchive/source map (M3B/M3B2 + M4A/M4B)
 +--> M4D Outbox producers/workers and proof-read/archive/delete gates
```

### 11.3 Work-package dependencies and preflight

| Package | Hard predecessor | Migration and historical-data gate | Runtime gate |
|---|---|---|---|
| M1A SG-001 KTP cleanup | M0 | Inventory TemporaryRestrictedUpload/RestrictedEvidence references, trigger dependencies and object disposition. Remove only KTP/upload-specific objects. Retain checkout context/slots, encrypted typed address, generic RestrictedEvidence and non-KTP constraints. Replace deferred functions before dropping dependent triggers. | Required before NUN checkout runtime |
| M1B fixed DP + Booker name | M0 | Exact 50% CHECK; nonconforming historical obligations stop for explicit disposition. Booker nonblank CHECK requires populated-row preflight; no silent rewrite. Separate from M1A. | Required before Booking/Payment runtime |
| M1C CapacityAllocation correction | M0 | Validate ACTIVE allocation matches Booking current Departure; remove only composite Booking/Departure FK and supporting unique after checking dependencies. Preserve independent FKs and RELEASED history. | Required before reschedule runtime |
| M1D one successful payout | M0 | Find duplicate successful RefundPayout rows; reconcile, never auto-delete/merge. Keep failed/retry attempts separate. | Required before participant refund and Payment Exception payout behavior |
| M2A public access grants | M0 | Hash-only grants scoped to existing Booking or PrivateTripRequest; expiry/revocation and uniqueness; no account/OTP. | Required before public post-checkout/Request routes |
| M2B identity invitation/reset | M2G, M0 | Add `user_invitations` and `password_reset_tokens` as specified: hash-only 32-byte random tokens, expiry, single-use, revoke/resend, one outstanding per User, FK/unique/partial-unique/index guards. Invitation is for INVITED; reset only for ACTIVE + verified email; session revocation is atomic on reset; no plaintext token/password in DB/logs. Preflight duplicate/outstanding legacy identity state; no remaining contract-ownership decision. | Required before staff provisioning/recovery |
| M2C generic identity policy | M1A, M0 | Separate reusable Core abstraction from NUN NIK-only input. Preserve ciphertext; generic address rename is additive. No nationality inference or evidence upload. | Not a NUN V1 blocker after M1A; required for multi-document Core claims |
| M2D participant lifecycle | M0 | Add CANCELLED/FORFEITED, BOOKING/PARTICIPANT cancellation scope, participant composite FK and partial unique indexes. Preserve history; reject mutually conflicting active requests. | Required before participant cancellation/forfeiture |
| M2E SG-004 roster | M0 | Departure + CrewProfile FKs; uniqueness normalized by Departure/Profile/role; optimistic version. No CrewAssignment/attendance/overlap automation. | Only roster Admin runtime |
| M2F Team Directory | M0 | Profile/revision/revision-media after confirming CMS revision/site config and MediaAsset CMS_CONTENT targets. Add the sixth CMS/Catalog purpose-association guard for TeamMemberProfileRevisionMedia and profile publication/revision guards; preserve all existing SG-008 guards and their ordering. | Only Team Profile Admin/public runtime |
| M3A participant allocation/refund sources | M2D, M1D | Immutable participant allocation, zero-sum adjustments, Refund participant FK, nullable legacy transaction pointer and typed source join. Preflight historical Refund attribution; unresolved rows retain legacy pointer/quarantine; never infer participant/source_amount. | Required before participant-level refund ledger |
| M3B Payment Exception | M1D, M0 | Create PaymentException, applications, return payout attempts and resolutions in FK order; add typed UploadIntent RETURN_FUNDS proof target only after payout-attempt table exists. UNKNOWN is not cash. | Required before Payment Exception/return-funds proof |
| M3B2 RefundPayoutException | M1D, SG-008, M0 | Add `refund_payout_exceptions` with one-to-one `payout_attempt_id`, composite attempt/Refund/currency identity, unique external transfer identity, positive amount, and one-way PENDING_REVIEW→VERIFIED/REJECTED. VERIFIED requires existing canonical RefundPayout, REFUND_PROOF, external reference/time, verifier and reason; attempt becomes EXTERNAL_DUPLICATE and no second RefundPayout is created. Preflight legacy duplicate transfers and proof references. | Required before typed Finance reconciliation and archive source map |
| M3C Finance reconciliation | M1D, M3B, M3B2, M0 | Refine existing `reconciliation_records` to four typed source/FK pairs; stable unique statement-line tuple; ADMIN vs internal SYSTEM_IMPORT provenance; required idempotency; amount/currency/source ceiling; source-row locking; append-only `reconciliation_reversals` with one full reversal and permanently reserved statement-line identity. SYSTEM_IMPORT is workload-only, never HTTP/Admin. | Required before typed multi-source reconciliation |
| M3E Expense void lifecycle | M2G, M0, existing Expense/MediaAsset | Add target `voided_at`, `voided_by_user_id`, `void_reason` and one-way RECORDED→VOIDED guard; preflight every existing Expense status and actor/metadata shape. Existing VOIDED rows with incomplete provenance are quarantined/manual-resolution, never assigned a fabricated actor or timestamp. Keep amount/category/currency/occurred_at/attachment immutable; serialize Expense→UploadIntent→MediaAsset claim against void; commit AuditEvent atomically. | Required before Expense void command/report behavior |
| M3F FinanceAdjustment reversal/idempotency | M2G, M0, existing FinanceAdjustment/IdempotencyRecord | Add nullable self-FK `reversal_of_adjustment_id`, `idempotency_record_id` (nullable for legacy rows; required for new writes), partial UNIQUE reversal target, and transaction guard. Preflight duplicate/conflicting reversal references and idempotency coverage; never synthesize historical reversals or idempotency keys. Existing adjustments remain immutable. | Required before FinanceAdjustment create/reversal runtime |
| M3D Finance report exports | M3C, M2G, source read models, existing IdempotencyRecord/AuditEvent | Add `finance_report_export_jobs` with immutable requester/tenant/filter/metric snapshots, idempotency, expiry, QUEUED/RUNNING/SUCCEEDED/FAILED/EXPIRED state, database-time lease/fencing, snapshot `data_as_of`, row count/checksum, private encrypted storage reference, requester-only access and idempotent artifact cleanup. No persistent/public URL; worker does not reuse MediaAsset or Finance proof archive. | Required before Finance report export runtime; private storage/provider and worker restore gates apply |
| M4A Retention + Legal Hold | M0 and retained source tables | Typed RetentionSubject/Assignment and policy composite identity; deterministic mapping of every polymorphic LegalHoldSubject. Positive legacy retention_days maps to value + DAY; NULL/0/invalid ACTIVE policy is quarantined and blocks activation; report migrated/retained/quarantined/manually resolved counts. Keep legacy representation until verified; ambiguous hold blocks target. No invented basis/duration/start event. | Worker OFF until policy/legal basis, duration backfill, and mapping gates pass |
| M4B MediaAsset lifecycle | M0, existing SG-008 | Add nullable object-version/lifecycle latches and UploadIntent delete states/timestamps; reuse OutboxMessage. No inferred object version. | API latch only after compatible app + race tests |
| M4C Finance archive | M3B, M3B2, M4A, M4B | Four source relations must exist: RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense. Enforce archive/media composite identity, deferred same-asset proof, complete source map. Typed Finance reconciliation is a separate consumer and is not a prerequisite unless it adds a new MediaAsset source FK. | Archive-copy only after provider encryption/version/read-back readiness |
| M2G AuditEvent actor provenance | M0 | Add target `actor_type` and `actor_reference` plus actor-shape guard/index. Backfill HUMAN only where existing `actor_user_id` is non-null and proves a User actor. Legacy rows with null actor_user_id remain explicitly unattributed (new actor fields NULL); never infer SYSTEM_WORKER/PROVIDER/BOOTSTRAP identity from action text, request_id, or timestamps. Enforce complete actor identity for all new writes; HUMAN requires actor_user_id and null reference; non-HUMAN requires stable workload/provider/bootstrap reference and null user. | Required before new bootstrap, SYSTEM_IMPORT, export-worker, and Outbox/provider worker audit writes |
| M4D Outbox/workers | M2G, M4A–M4C | Three event families; reservation+Outbox atomic; DB reload, dedup, lease/fencing, retry/dead-letter, I/O outside locks. Archive-copy and original-delete separate. | Original deletion last after VERIFIED archive, Legal Hold race and split-point restore drill |

### 11.4 Parallel branches and hard ordering

- After M0, M1A–M1D and independent M2A/M2E/M2F branches may proceed in parallel. M2G is the shared audit-actor foundation and precedes M2B, M3C SYSTEM_IMPORT audit, M3D worker audit, M3E/M3F, and M4D non-human worker/provider audit writes. M1B and M1C remain separate integrity fixes, not bundled into unrelated table creation.
- M2C follows M1A so generic identity design cannot preserve KTP upload dependencies. It is a reusable Core enhancement, not a blocker for NUN's NIK-only checkout after M1A.
- M2D → M3A and M1D → M3A/M3B are hard dependencies.
- M2G → M2B and all new non-human audit-producing work. M3E Expense void and M3F FinanceAdjustment reversal are Finance-owned independent packages; both depend on M2G and existing IdempotencyRecord as applicable, but neither depends on M3C/M3D or Finance archive M4C.
- M3B and M3B2 → M3C → M3D; M3B + M3B2 + M4A + M4B → M4C because PaymentExceptionResolution and RefundPayoutException are typed Finance sources. M3D export is a separate artifact lifecycle and does not depend on MediaAsset proof archive.
- M4A + M4B + all four Finance source relations → M4C; M4C → M4D.
- M2E roster and M2F Team Directory are independent aggregates. TeamMemberProfile does not replace CrewProfile or DepartureCrewRosterEntry.
- SG-003 PRE_TRIP, attendance/check-in, participant coordination, and CrewAssignment workflows are not missing schema work for NUN V1.

### 11.5 Open engineering verification

1. **Verified CapacityAllocation objects:** `capacity_allocations_booking_departure_fkey` is the extra composite FK `(booking_id, departure_id) → bookings(id, departure_id)` from `20261205090000_integrity_constraints`; `bookings_id_departure_id_key` is its supporting unique index from `20261205080000_initial_schema`. Prisma independently declares `booking_id → bookings.id` and `departure_id → departures.id`. No CapacityAllocation-specific trigger was found in the eight migrations. Preflight must inspect catalog dependencies before dropping the composite FK and then the supporting index; retain both independent FKs.
2. **Verified SG-001 KTP dependency set:** migration `20261207100000_sg001_booking_public_checkout` creates `temporary_restricted_uploads`, KTP-specific `restricted_evidence_records_ktp_front_pair_ck`, partial unique index `restricted_evidence_records_one_ktp_front_per_participant_uq`, and deferred KTP-dependent `enforce_v1_booking_checkout_completeness()` triggers on `bookings`, `booking_participants`, and `restricted_evidence_records`. `enforce_public_checkout_context_completion()` / `public_checkout_contexts_completion_guard` also requires claimed KTP uploads. `prevent_claimed_temporary_upload_mutation()` / `temporary_restricted_uploads_claimed_immutable` is upload-specific. `public_checkout_contexts_identity_immutable`, `checkout_participant_slots_immutable`, and the two intake-version monotonic triggers protect reusable checkout/slot/version behavior and must not be dropped merely because KTP upload is removed. Replace deferred functions before removing dependent triggers; retain `public_checkout_contexts`, `checkout_participant_slots`, encrypted `ktp_address_ciphertext` (typed address), and generic `restricted_evidence_records`.
3. **Verified SG-008 media foundation:** `MediaAsset.purpose` allowlist already includes `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, and `EXPENSE_ATTACHMENT`; `media_assets_id_purpose_key` supports composite FK `media_asset_upload_intents_media_asset_purpose_fkey`. `media_asset_upload_intents` already has typed Booking, `refund_payout_attempt_id`, and Expense targets. Existing CMS/Catalog association guards are `zz_gallery_items_media_purpose_guard`, `zz_page_revision_media_purpose_guard`, `zz_site_configuration_revision_media_purpose_guard`, `zz_product_media_purpose_guard`, and `zz_travel_product_revision_media_purpose_guard` (five, not nine). Team Directory therefore adds a sixth purpose-association guard for `team_member_profile_revision_media`; do not describe it as a tenth association guard. Preserve existing identity/visibility/upload-intent lifecycle guards and financial claim/deferred-source guards, including `media_assets_identity_immutable`, `media_assets_visibility_change_guard`, `media_asset_upload_intents_lifecycle_guard`, `payment_submissions_proof_intent_claim`, `refund_payouts_proof_intent_claim`, `refund_payouts_proof_attempt_binding`, `expenses_attachment_intent_claim`, and `media_asset_upload_intents_claimed_source_guard`.
4. **Verified Finance target contracts:** `refund_payouts`, `refund_payout_attempts`, and `expenses` already exist; current payout uniqueness is `(refund_id, payout_sequence)`, not one successful payout per Refund. Target `refund_payout_exceptions` is a separately specified Payment-owned package (PAY-014 / PAY-REFUND-020..022), not an unresolved ownership decision: it binds one RefundPayoutAttempt, Refund, proof MediaAsset and verifier; VERIFIED is the only exceptional cash-out source. `payment_exceptions`, `payment_exception_applications`, `payment_exception_resolutions`, and `payment_exception_return_payout_attempts` are separately specified under PAY-EXCEPTION-001..019. M3C's reconciliation refinement and `reconciliation_reversals` are fully specified; these tables/constraints remain absent from the eight-migration baseline and require additive migrations. Preserve the hard edges M1D → M3B/M3B2 → M3C. Do not create an archive FK before its typed source table exists.
5. **Verified Retention/Legal Hold and Outbox baseline:** `data_retention_policies` exists with `retention_days`; `legal_hold_cases` exists; `legal_hold_subjects` currently has polymorphic `subject_type`/`subject_id` and only a typed FK to `legal_hold_cases`, not to a RetentionSubject. `outbox_messages` already exists with unique `deduplication_key`, event type/version, payload, lease, retry and dead-letter fields. RetentionSubject/Assignment, direct typed LegalHoldSubject linkage, MediaAsset lifecycle/archive schema, and lifecycle event producers/consumers remain target additions/reuse—not existing migrations.
6. **Verified CMS/Crew/Identity gaps:** `site_configuration_revisions` and `site_configuration_revision_media` exist and `CMS_CONTENT` is already a supported purpose. `TeamMemberProfile`, its revision/media tables, `DepartureCrewRosterEntry`, and their guards are absent. `departures` and `crew_profiles` exist; existing `CrewAssignment` is TripExecution-bound and is not a substitute for the Departure roster. Identity target tables `user_invitations` and `password_reset_tokens` are fully specified in Logical Schema/Data Dictionary and Identity Security Specification; baseline `users.status=INVITED` exists but token tables do not. Their semantics are no longer unresolved: one-time hash-only invitation for INVITED, self-service hash-only reset for ACTIVE + verified email, and atomic session revocation on reset. Migration and runtime remain absent.
7. **Verified Finance contract coverage:** DDL/Data Dictionary/API/Transaction Specification/traceability already define four-source reconciliation, ADMIN vs SYSTEM_IMPORT provenance, full append-only reversal, and `finance_report_export_jobs` lifecycle. M3C and M3D are therefore implementation gaps, not unassigned DDL design. Their target schemas are not in Prisma/eight migrations and no runtime worker is implemented. Keep provider-specific private-storage, key recovery, and restore evidence as deployment gates.
8. Every backfill needs explicit migrated/retained-legacy/quarantined/manually-resolved dispositions and counts. Never fabricate financial, identity, Legal Hold, or object-version facts.

This is a dependency audit only; it does not authorize implementation before Docs-First closure and implementation approval.


### 11.6 Exact baseline verification against `main` — refreshed 12 Desember 2026

The source-level object verification above was performed against `main` using `packages/database/prisma/schema.prisma` and all eight migration SQL files. After docs-only changes following PR #98, current `main` is `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`; Main CI #2242 SUCCESS on that exact commit. The intervening changes did not alter Prisma or migration files. The migration sequence is exactly:

1. `20261205080000_initial_schema`
2. `20261205090000_integrity_constraints`
3. `20261205100000_mfa_replay_and_challenge_expiry`
4. `20261206100000_durable_rate_limit_buckets`
5. `20261206110000_recovery_code_rotation`
6. `20261207100000_sg001_booking_public_checkout`
7. `20261207150000_sg008_media_asset_purpose_isolation`
8. `20261208100000_sg003_execution_checklist_scopes`

This confirms the dependency graph's existing-object assumptions and corrects the Team Directory association-guard count. It does not validate production data, provider object versions, deployed database state, or runtime behavior. All proposed changes remain additive/forward-only with fail-closed preflight; no migration is created or authorized by this audit.

### Cross-audit schema target dependency confirmation — 12 Desember 2026

- Reconciled the Retention and Finance archive target definitions against Logical Schema, Data Dictionary, DDL Design, and Transaction Specifications. M4A typed Retention/Legal Hold and M4B MediaAsset lifecycle precede M4C archive/source map; M3B/M3B2 provide the typed Finance source tables; M4D Outbox workers remain last.
- Retention duration remains policy-owned and no-action without trusted lifecycle start/legal basis. Finance proof binaries remain no-action until approved source eligibility, exact provider version, verified archive, complete source map, Legal Hold, and restore gates pass.
- Main baseline remains eight migrations / 100 models / 876 columns. These target packages remain absent and no migration is authorized by this cross-audit.


### 11.7 Target column gaps assigned to packages — 12 Desember 2026

Direct comparison of Data Dictionary target fields with `packages/database/prisma/schema.prisma` found three existing-table column groups. Their package ownership and dependencies are now assigned; all remain target-only and absent from current Prisma/main:

| Existing baseline table | Target-only columns | Package and disposition |
|---|---|---|
| `expenses` | `voided_at`, `voided_by_user_id`, `void_reason` | Finance M3E; one-way RECORDED→VOIDED, immutable original facts, Expense→UploadIntent→MediaAsset lock order, atomic AuditEvent, historical status/metadata preflight and claim-vs-void race tests. |
| `finance_adjustments` | `reversal_of_adjustment_id`, `idempotency_record_id` | Finance M3F; append-only single full reversal, exact opposite amount/same currency/reference, original-row lock, partial UNIQUE, mandatory Idempotency-Key for new writes. Historical rows without a provable IdempotencyRecord retain NULL; never synthesize keys or reversal rows. |
| `audit_events` | `actor_type`, `actor_reference` | Platform M2G; backfill HUMAN only where actor_user_id proves a User actor. Legacy rows with null actor_user_id remain unattributed with null actor_type/reference. New writes require HUMAN or SYSTEM_WORKER/PROVIDER/BOOTSTRAP actor shape and stable non-human reference. |

M2G precedes M2B bootstrap/invitation audit, M3C SYSTEM_IMPORT audit, M3D export-worker audit, M3E/M3F Finance audit, and M4D worker/provider audit. M3E and M3F are independent Finance packages; neither is bundled into M3C/M3D/M4C. Existing `booking_cancellation_requests.scope_type/participant_id` belong to M2D; `refunds.booking_participant_id/refund_policy_snapshot_id` and legacy `payment_transaction_id` nullability belong to M3A.

These assignments close classification/ownership only. They do not create persistence, approve migrations, or close Docs-First. Each package still requires populated-data preflight, catalog assertions, API/runtime alignment, and executable PostgreSQL integration/concurrency tests.
