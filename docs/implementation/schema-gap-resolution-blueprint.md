# Blueprint Resolusi Schema Gaps V1

> **Status sumber:** dipulihkan dari baseline `main` untuk crosswalk dan provenance. Peta SG-001/003/004/005/006/008, dependency schema, dan riwayat migration. Dokumen ini bukan sumber status implementasi terkini dan tidak boleh mengesampingkan D1–D10 atau T. Untuk status/evidence terbaru, gunakan [Implementation Progress](./ImplementationProgress.md).


> **Cakupan SG-003/SG-004 saat ini:** SG-003 tidak memerlukan persistence operasional PRE_TRIP. SG-004 hanya memerlukan roster kru Departure sederhana sesuai [Model Operasional V1](../business/business-workflows.md) dan [Spesifikasi Roster Kru](./departure-crew-roster-specification.md).


> Status per 15 Desember 2026: `main` berada pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` setelah PR #138; CI post-merge #2659 SUCCESS. `main` memuat 114 Prisma models/tables dan 28 migration directories. M1A–M1D, M2A, M2B, M2D, M2E, M2G, M3A, M3B, M3B2, M3C, M3E, dan M3F telah tersedia pada scope backend masing-masing. PR #137 masih membawa migration additive dan Media Runtime lokal; belum di-merge. Populated DB, staging, dan deployment preflight tetap wajib.

> **Status tracking:** gap/status dan PR evidence dalam dokumen ini adalah snapshot teknis bertanggal; progres implementasi berjalan hanya ditrack pada [Implementation Progress Checklist](./implementation-progress-checklist.md). Ringkasan paket/evidence telah dipindahkan ke checklist, sementara detail chronology dan DAG tetap di sumber canonical. Sumber ini tetap `PARTIAL` pada crosswalk karena pencocokan detail historis terhadap evidence belum selesai per item.

## 1. Ringkasan kesenjangan schema

| ID | Domain | Kesenjangan saat ini | Target desain | Penghambat |
|---|---|---|---|---|
| SG-001 | Booking | Persistence peserta, Booker-level attestation, checkout context/slot tersedia pada main; M1A telah menghapus TemporaryRestrictedUpload dan guard KTP-specific | Gunakan checkout context/slot tanpa upload KTP; NIK disimpan sebagai PII terenkripsi. M1A telah menyelesaikan penghapusan TemporaryRestrictedUpload dan guard KTP-specific. | Tidak ada migration cleanup KTP yang tersisa pada schema main; runtime checkout dan akses Booker pasca-checkout tetap memerlukan implementasi |
| IDENTITY-001 | Identity / Restricted Evidence | Abstraksi identity-document policy berversi per instalasi belum tersedia; baseline main menggunakan `registered_address_ciphertext` setelah M1A | NUN V1 meminta NIK 16 digit dan alamat terdaftar yang diketik; tidak ada upload KTP atau RestrictedEvidenceRecord identitas. M1A pada PR #112 menghapus TemporaryRestrictedUpload/KTP_FRONT dependency dan mengganti nama kolom alamat menjadi `registered_address_ciphertext` tanpa mengubah ciphertext; generic RestrictedEvidence tetap tersedia. Generic document policy tetap paket terpisah | Upload KTP bukan blocker lagi setelah M1A digabung dan deployment preflight selesai; generic identity policy tetap gap Core lintas instalasi |
| API-ACCESS-001 | Booking | Persistence `PublicBookingAccessGrant` tersedia melalui M2A | Gunakan grant hash-only satu per Booking, cookie capability terbatas, expiry/revocation, dan rotasi idempotent | Route/cookie runtime, security, dan E2E tetap harus diverifikasi sebelum checkout publik siap |
| API-ACCESS-002 | Private Trip | Persistence `PublicPrivateTripRequestAccessGrant` tersedia melalui M2A | Grant hash-only berscope satu Request, cookie HttpOnly; public read Request/Offer dan accept/decline tanpa akun/OTP/link | Route/cookie runtime, security, dan E2E tetap harus diverifikasi |
| PAY-EXCEPTION-001 | Payment | `PaymentException`, `PaymentExceptionApplication`, dan `PaymentExceptionResolution` sudah tersedia di `main` melalui PR #123 | Receipt tepercaya, penggabungan receipt ke tahap tepat, return funds, close duplicate/invalid, serta upload bukti `REFUND_PROOF` melalui target `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` | M3B dan M3B2 (`RefundPayoutException`/exceptional payout) telah tersedia pada schema/migration `main`; Media Runtime lokal untuk proof upload tersedia pada PR #137, belum merge/staging. Upload completion/scanning menggunakan shared Media Runtime lokal yang tersedia pada PR #137; belum masuk `main`/staging |
| PARTICIPANT-LIFECYCLE-001 | Booking | M2D telah menambahkan lifecycle peserta dan scope cancellation BOOKING/PARTICIPANT ke schema/migration `main` | Tambahkan status `CANCELLED` dan `FORFEITED`; `scope_type` BOOKING/PARTICIPANT; `participant_id` nullable dengan composite FK; dua partial unique index terpisah (satu request BOOKING aktif per Booking, satu request PARTICIPANT aktif per peserta); larang dua scope aktif bersamaan melalui transaksi yang mengunci Booking; slot tidak dialihkan otomatis | Persistence untuk pembatalan satu peserta dan forfeiture H-3 tersedia; runtime transaction/locking, test, dan populated-database preflight tetap perlu diverifikasi |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | Payment / Refund | Ledger alokasi immutable peserta, adjustment append-only, `Refund.booking_participant_id`, nullable legacy pointer, dan sumber DP/BALANCE sudah tersedia pada `main` melalui M3A | Transaksi provider tetap agregat per Booking; refund/forfeiture dihitung dari paid-share peserta dan sumber transaksi yang terikat | Persistence dan invariant M3A tersedia; orchestration refund per peserta, Midtrans provider runtime, serta verifikasi alur end-to-end tetap merupakan pekerjaan implementasi terpisah |
| PAYMENT-PLAN-001 | Payment | Constraint DP tepat 50% telah tersedia pada `main` melalui M1B; opsi selain FULL 100% atau DP 50% tidak diizinkan untuk NUN V1 | Pilihan pelanggan hanya FULL 100% atau DP tepat 50%; backend menghitung nominal; historical obligation nonconforming ditangani tanpa mengubah fakta uang | Migration + PostgreSQL behavior/catalog probes telah lulus pada integrasi M1B; populated-database preflight tetap wajib sebelum deployment |
| REFUND-PAYOUT-001 | Refund | Guard satu payout sukses per Refund telah tersedia pada `main` melalui M1D | Satu RefundPayout sukses per Refund; retry/kegagalan tetap dicatat pada `refund_payout_attempts` | Migration M1D dan PostgreSQL catalog/behavior tests telah terintegrasi; duplicate legacy payout preflight tetap wajib sebelum deployment |
| SG-003 | Operations | Tidak ada kebutuhan persistence PRE_TRIP; panduan peserta merupakan konten editorial CMS | Gunakan konten CMS yang sudah ada | Tidak |
| SG-004 | Crew | Kontrak roster sederhana dan backend M2E tersedia pada `main` melalui PR #128; PR #129 menambahkan private-contact, Departure History snapshot, dan concurrency tests | DepartureCrewRosterEntry, CrewProfile version safeguards, private-contact audit, snapshot trigger, dan API CRUD roster/profile | Installation-scoped permission + exact Departure/entry binding sesuai isolated client DB; tidak ada per-user Departure ACL V1. UI tetap terpisah |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai melalui PR #29; pengujian PostgreSQL multi-client lulus |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; expiry challenge tetap diverifikasi melalui pencarian unique session token | Selesai melalui PR #29; catalog assertion lulus |
| SG-008 | CMS/Media | Purpose/domain classification dan association guards tersedia di `main`; migration lifecycle tambahan dan backend Media Runtime lokal tersedia pada PR #137 (belum merge) | Five-purpose immutable classification, typed upload intents, purpose-association triggers, typed financial-claim target, serta lifecycle object-version/delivery/cleanup; RestrictedEvidence tetap terpisah | PR #137 menyediakan persistent filesystem, ClamAV, local variants, backend public delivery, dan cleanup worker. Preflight target data, VPS/reverse proxy, role mapping, backup/restore, UI, dan E2E deployment tetap wajib; provider/CDN eksternal bukan prasyarat NUN V1 |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, strategi rollback, dan ownership tetap jelas.

## 2. SG-001 — Data peserta pada checkout publik (penyesuaian cakupan)

> Kontrak engineering terperinci: [SG-001 — Booking dan Public Checkout Design V1](./booking-public-checkout-design.md). Blueprint ini merupakan peta gap tingkat tinggi; persistence field, keamanan checkout session tanpa upload identitas, urutan lock, kompatibilitas migration, dan acceptance criteria dijelaskan pada desain terkait. Baseline schema SG-001 telah digabung ke main melalui PR #40; audit silang API kemudian menemukan `PublicBookingAccessGrant` yang belum memiliki persistence. Runtime tetap menunggu storage/scanner adapter, pengujian keamanan aplikasi, dan gerbang operasional go-live.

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

Keputusan Owner 9 Desember 2026 menetapkan NUN V1 hanya menerima NIK 16 digit sebagai teks; foto/scan KTP tidak dikumpulkan, tidak diunggah, dan tidak disimpan. Relasi generik `RestrictedEvidenceRecord` bukan jalur KTP NUN. M1A pada PR #128 telah menghapus `TemporaryRestrictedUpload` dan guard legacy `KTP_FRONT` dari schema/migration `main`. Field alamat canonical adalah `registered_address_ciphertext`; NIK tetap teks terenkripsi. NIK disimpan melalui `identity_reference_ciphertext` dan dienkripsi sebelum persistence; field nullable dipertahankan untuk kompatibilitas legacy, sedangkan validasi checkout baru wajib menolak NIK kosong/tidak valid. `ktp_address_ciphertext` adalah nama fisik historis untuk alamat terdaftar yang diketik, bukan file KTP. Alamat terdaftar tetap diwajibkan sesuai Privacy Notice NUN. Migration M1A mengganti nama field secara forward-only dengan mempertahankan ciphertext apa adanya dan kompatibilitas intake legacy. Tidak diperlukan migration rename tambahan. Validasi tetap menegakkan kelengkapan alamat hanya pada intake V1 baru; jangan menghapus atau mengubah nilai alamat saat cleanup upload KTP. NIK tidak membuktikan kewarganegaraan. WNI-only adalah eligibility policy NUN V1; verifikasi operasional dilakukan NUN di luar Core dan tidak menambah upload dokumen. Peserta minimal berusia 17 tahun saat checkout; tidak ada guardian attestation atau attestation individual peserta. SG-001 memakai perluasan BookingParticipant dan checkout context/slots, bukan `BookingParticipantIntake` token table.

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
| Alamat terdaftar (label UI NUN: alamat sesuai KTP) | `registered_address_ciphertext bytea` telah menjadi nama canonical pada `main` setelah M1A; sebelumnya bernama `ktp_address_ciphertext` dan berisi teks alamat terenkripsi, bukan foto KTP | Tetap wajib untuk NUN V1; M1A mengganti nama field secara forward-only dengan mempertahankan ciphertext dan kompatibilitas intake version 0 |
| Official hiking/SIMAKSI booking code | `hiking_booking_code varchar(100)` | Added; required for V1 checkout |
| Emergency contact relationship | `emergency_contact_relationship varchar(80)` | Added; required for V1 checkout |
| Health/allergy notes | `health_notes_ciphertext bytea` tersedia; legacy `special_notes` dipertahankan | Field baru opsional dan dienkripsi pada application layer |
| Foto/scan KTP | Tidak ada field atau relasi khusus untuk KTP; relasi `RestrictedEvidenceRecord` bersifat generik | Tidak ada upload KTP, `KTP_FRONT`, `TemporaryRestrictedUpload`, atau RestrictedEvidenceRecord KTP pada NUN V1; NIK adalah PII teks terenkripsi |
| Booker checkout attestation | `Booking` fields `data_attested_by_booker`, `data_attested_at`, `attestation_text_version`, `checkout_intake_version` | Added; no participant-level attestation field |

Kebijakan WNI-only untuk V1 telah CONFIRMED dan tidak memerlukan sign-off operasional tambahan sebagai keputusan baru. Peserta harus berusia minimal 17 tahun saat checkout; tidak ada persetujuan orang tua/wali. Foto KTP tidak dikumpulkan; NIK diketik manual dan dienkripsi. Satu Booker boleh mengisi seluruh data peserta dalam satu checkout; tidak ada konfirmasi individual peserta. Booker memberikan satu attestation pada tingkat checkout. Gender menggunakan controlled code `MALE`/`FEMALE` dengan label UI `Laki-laki`/`Perempuan`; panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male`/`Female`. Migration telah digabung ke main melalui PR #40. Baris legacy tetap version 0 dan nullable; baris V1 adalah version 1 dan dijaga conditional CHECK constraint serta deferred trigger kelengkapan Booking/peserta tanpa syarat file KTP. M1A telah menghapus guard KTP-specific dari `main`. Field dan tabel ini tersedia pada Prisma schema/migration di main, tetapi belum dideploy ke production. Lihat [Desain SG-001 V1](./booking-public-checkout-design.md) untuk kontrak field serta detail kegagalan/keamanan.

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

Audit silang menemukan bahwa `PublicCheckoutContext` memiliki idle timeout 30 menit dan absolute lifetime 2 jam serta menjadi COMPLETED setelah Booking dibuat. Context tersebut tidak dapat menjadi credential untuk membaca instruksi pembayaran sampai H-3. M2A telah menambahkan `PublicBookingAccessGrant` terpisah untuk akses Booker pasca-checkout.

Persistence grant sudah tersedia melalui M2A; kontrak dan gerbang runtime yang harus dipenuhi:
- Gunakan persistence `PublicBookingAccessGrant` satu record per Booking yang sudah tersedia pada `main`, dengan `access_token_hash`, `expires_at`, `revoked_at`, `last_used_at`, dan timestamp.
- Token 256-bit hanya diterbitkan melalui cookie host-only Secure/HttpOnly; tidak ada token di JSON, URL, log, atau browser storage.
- Grant hanya memberi akses ringkasan aman Booking serta instruksi/status pembayaran Midtrans untuk Booking yang sama. Tidak ada upload bukti pelanggan atau PaymentSubmission pada NUN V1.
- Retry idempotent identik dengan context cookie yang masih valid boleh merotasi token dan mengirim ulang cookie tanpa membuat Booking kedua. Context COMPLETED tetap tidak boleh membuat Booking/upload intent baru.
- Masa berlaku default 30 hari setelah akhir Departure atau Booking terminal (mana yang lebih akhir), melalui konfigurasi engineering. Reschedule memperbarui expiry.
- Tidak ada akun pelanggan, password, OTP, magic link, atau public recovery endpoint. Kehilangan cookie ditangani melalui kanal resmi NUN.

Persistence `PublicBookingAccessGrant` telah tersedia pada schema/migration `main` melalui M2A. Ketersediaan persistence tidak membuktikan cookie/route runtime, rotasi token, security, atau E2E sudah selesai. Migration tidak perlu dibuat ulang; fokus tersisa adalah implementasi dan verifikasi runtime.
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
- Upload authorization satu-object/write-only diuji pada SG-008 untuk bukti payout refund (`REFUND_PROOF`) dan lampiran Finance (`EXPENSE_ATTACHMENT`); `PAYMENT_PROOF` hanya ekstensi manual generik di luar NUN V1. Ini bukan bagian checkout identitas SG-001.
- Checkout tidak bergantung pada scanner atau claim evidence. Kegagalan scanner diuji pada SG-008 dan tidak boleh membuat asset yang belum CLEAN dapat dipublikasikan/dipakai.
- Retry/rollback/idempotency checkout mengikuti kontrak SG-001; expiry/cleanup upload privat mengikuti kontrak SG-008 untuk purpose yang memang menggunakannya.

### 2.7 Artefak upload identitas legacy pada schema SG-001 di main

Migration SG-001 PR #40 menambahkan `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `TemporaryRestrictedUpload` untuk desain awal pengumpulan foto KTP. Keputusan Owner 9 Desember 2026 menghapus seluruh kebutuhan foto KTP pada NUN V1. Karena itu:

- `PublicCheckoutContext` dan `CheckoutParticipantSlot` tetap digunakan untuk mengikat sesi checkout dan urutan peserta; keduanya bukan credential akun pelanggan.
- M1A pada PR #128 telah menghapus `TemporaryRestrictedUpload`, field/relasi upload KTP, `KTP_FRONT`, dan deferred guard yang mewajibkan KTP evidence dari schema/migration `main`; tidak ada claim RestrictedEvidence KTP pada checkout NUN V1.
- Sebelum deployment ke database klien, jalankan populated-database preflight M1A dan pastikan tidak ada data/object historis tanpa disposition yang sah. Tidak ada migration cleanup KTP tambahan yang perlu dibuat pada `main`.
- BookingParticipant tetap menerima NIK sebagai string 16 digit, divalidasi dan dienkripsi server-side. NIK tidak menjadi primary key; tampilan biasa masked dan akses penuh memerlukan permission PII.
- Bukti payout refund dan lampiran Finance tetap memakai MediaAsset purpose masing-masing; ini bukan upload KTP dan tidak dihapus oleh keputusan ini. Bukti pembayaran pelanggan Midtrans tidak diunggah; `PAYMENT_PROOF` hanya ekstensi manual generik di luar NUN V1.
- Checkout attestation Booker tetap berada pada tingkat Booking/checkout; tidak ada attestation peserta individual atau alur wali.

Migration cleanup, Prisma update, catalog assertion, dan pengujian PostgreSQL wajib selesai sebelum runtime checkout diimplementasikan. PR dokumentasi ini tidak mengubah schema/migration.



## 3. SG-003 — model operasional PRE_TRIP yang disederhanakan

SG-003 tidak lagi membuat subsystem checklist/readiness PRE_TRIP internal. NUN menerbitkan panduan perlengkapan/persiapan peserta melalui kemampuan konten paket CMS yang sudah ada dan mengoordinasikan peserta/kru secara offline. Tidak diperlukan tabel DeparturePreparation, snapshot checklist, readiness state, workflow evidence, atau TripExecution READY gate. Lihat [Model Operasional V1](../business/business-workflows.md).

## 4. SG-004 — roster kru Departure sederhana

SG-004 mempertahankan roster kru sederhana per Departure yang dikelola Admin. Record persistence dan kontrak CRUD dijelaskan pada [Spesifikasi Roster Kru Departure Sederhana](./departure-crew-roster-specification.md). Tidak diperlukan katalog CrewRole, lifecycle planned-assignment, trigger overlap/buffer, atau handoff otomatis ke TripExecution. Konfirmasi dan ketersediaan kru tetap dilakukan offline. PR #129 telah melengkapi backend CRUD, private-contact endpoint, privacy-safe Departure History roster snapshot, installation-scoped permissions, dan exact Departure/entry binding. UI/frontend dan integrasi operasional tetap terpisah.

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

> Rancangan kanonis terperinci: [SG-008 — Desain Isolasi Purpose Media CMS dan Domain V1](./cms-media-purpose-isolation-design.md). Bagian ini hanya ringkasan tingkat tinggi; dokumen tersebut menjadi acuan utama untuk inventaris association, peta purpose, tahapan migration, strategi DB trigger, permission akses, penanganan kegagalan, dan pengujian.

### 7.1 Implemented schema baseline

Migration Prisma/SQL `20261207150000_media_asset_purpose_isolation` menambahkan `MediaAsset.purpose`, `MediaAssetUploadIntent`, allowlist lima purpose, typed financial targets, penegakan identitas/purpose immutable, lima purpose-association triggers (gallery, page revision, site configuration revision, product draft media, dan travel-product revision media), financial claim binding, serta pemeriksaan publikasi berbasis purpose. Target `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS mengikat upload intent ke PaymentExceptionReturnPayoutAttempt yang dimiliki exception yang sama; typed financial-claim validation dijalankan saat attempt difinalisasi menjadi RETURN_FUNDS resolution setelah tabel attempt/resolution tersedia. Ini bukan purpose-association trigger. Migration Team Directory menambah satu purpose-association trigger untuk `team_member_profile_revision_media`, sehingga keluarga purpose-association berjumlah enam setelah target tersebut diterapkan. `RestrictedEvidenceRecord` tetap menjadi subsistem penyimpanan terenkripsi yang terpisah dan tidak boleh diubah menjadi `MediaAsset`.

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
3. API-ACCESS-001: persistence `PublicBookingAccessGrant` telah tersedia melalui M2A; selesaikan route/cookie runtime, security, dan E2E sebelum checkout publik dinyatakan siap.
4. API-ACCESS-002: persistence `PublicPrivateTripRequestAccessGrant` telah tersedia melalui M2A; selesaikan route/cookie runtime, expiry/revocation behavior, security, dan E2E.
5. PAY-EXCEPTION-001: persistence M3B/M3B2 telah tersedia pada `main`, termasuk `payment_exception_return_payout_attempt_id` dan binding REFUND_PROOF. Pastikan route/service runtime, upload completion/scanning melalui Media Runtime, security, dan E2E sesuai readiness matrix.

Tidak ada keputusan OTP pelanggan, akun pelanggan, participant invitation link, atau pengiriman participant intake yang masih terbuka untuk V1.

## Sequencing dependency

Blueprint ini memetakan persistence yang sudah tersedia dan schema gap yang masih tersisa; dokumen ini bukan izin untuk membuat migration atau runtime. Setiap perubahan schema harus direview terhadap domain ownership, kontrak API, Prisma schema, migration chain, DDL constraints/indexes/triggers, serta PostgreSQL integration/concurrency test sebelum diusulkan ke main. Implementasi tetap menunggu penutupan audit Docs-First seluruh modul.

## 11. Cross-domain migration dependency graph — audit 11 Desember 2026

### 11.1 Baseline and rules

This is a dependency history and remaining-target graph, not a list of all migrations currently present. **Snapshot historis setelah PR #129:** `main` memiliki 17 migrations / 110 models. Baseline terkini `main` pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` memiliki 28 migration directories / 114 Prisma models/tables. No new migration ID/timestamp is assigned here unless a remaining schema gap is approved. One work package may require multiple migrations; keep bounded-context ownership and do not combine unrelated modules merely to reduce migration count.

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
 +--> M2B User invitation/password-reset token persistence
 +--> M2C IDENTITY-001 generic document policy (after M1A)
 +--> M2D PARTICIPANT-LIFECYCLE-001
 +--> M2E SG-004 DepartureCrewRosterEntry
 +--> M2F TEAM-PROFILE-001 (CMS revision + CMS_CONTENT media)
 |
 +--> M3A participant payment allocation/refund source ledger (M2D + M1D)
 +--> M3B PAY-EXCEPTION-001 (M1D + SG-008)
 +--> M3B2 REFUND-PAYOUT-EXCEPTION (M1D + RefundPayout/attempts)
 +--> M3C typed Finance reconciliation sources (M1D + M3B + M3B2)
  +--> M3D Finance report export jobs (M3C + source read models + Idempotency/Audit)
 |
 +--> M4A typed RetentionSubject/Assignment + LegalHold mapping
 +--> M4B MediaAsset lifecycle fields + UploadIntent delete states
 +--> M4C FinanceEvidenceArchive/source map (M3B/M3B2 + M4A/M4B)
 +--> M4D Outbox producers/workers and proof-read/archive/delete gates
```

### 11.3 Work-package dependencies and preflight

| Package | Hard predecessor | Migration and historical-data gate | Runtime gate |
|---|---|---|---|
| M1A SG-001 KTP cleanup | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: fail-closed preflight for TemporaryRestrictedUpload/KTP_FRONT rows; replace deferred functions; drop only upload/KTP-specific table/constraints/triggers/indexes; preserve checkout context/slots, encrypted address and generic RestrictedEvidence | CI #2269 SUCCESS on original PR #112 head; populated customer DB preflight and historical object disposition remain deployment gates |
| M1B fixed DP + Booker name | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: exact 50% CHECK and `bookers_full_name_nonblank_ck`; historical nonconforming obligations/blank names stop for explicit disposition | CI #2269 SUCCESS on original PR #112 head; populated DB preflight remains deployment gate |
| M1C CapacityAllocation correction | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: verify ACTIVE allocation and catalog dependencies; drop only composite FK/supporting unique; preserve independent FKs and RELEASED history | CI #2269 SUCCESS; populated DB dependency preflight remains deployment gate |
| M1D one successful payout | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: unique `refund_id`; duplicate successful payout rows stop for reconciliation; attempts remain separate | CI #2269 SUCCESS on original PR #112 head; populated DB duplicate preflight remains deployment gate |
| M2A public access grants | M0 | Hash-only grants scoped to existing Booking or PrivateTripRequest; expiry/revocation and uniqueness; no account/OTP. Persistence merged to `main` through M2A. | Route/cookie runtime, security, expiry/revocation behavior, and E2E remain required before public post-checkout/Request routes are ready |
| M2B identity invitation/reset | M0 | Implemented in PR #131: `user_invitations` and `password_reset_tokens`, hash-only 32-byte random tokens, expiry, single-use, revoke/resend, one outstanding per User, FK/unique/partial-unique/index/trigger guards. Invitation only for INVITED; reset only for ACTIVE + verified email; password reset atomically revokes every session; no plaintext token/password in DB/logs. Runtime includes Admin invitation lifecycle, public acceptance/reset, CSRF/step-up/rate-limit/audit, encrypted outbox and retrying HTTPS delivery worker. | Backend scope implemented; email provider URL/key remain deployment configuration before live delivery |
| M2C generic identity policy | M1A, M0 | Separate reusable Core abstraction from NUN NIK-only input. Preserve ciphertext; generic address rename is additive. No nationality inference or evidence upload. | Not a NUN V1 blocker after M1A; required for multi-document Core claims |
| M2D participant lifecycle | M0 | CANCELLED/FORFEITED, BOOKING/PARTICIPANT cancellation scope, participant composite FK, and partial unique indexes merged to `main` through M2D. Preserve history; reject mutually conflicting active requests. | Persistence is available; participant cancellation/forfeiture runtime transaction, locking, and E2E remain to be verified |
| M2E SG-004 roster | M0 | Departure + CrewProfile FKs; uniqueness normalized by Departure/Profile/role; optimistic version merged to `main` through M2E. No CrewAssignment/attendance/overlap automation. | Persistence and backend CRUD are available; Admin UI/frontend integration and deployment acceptance remain separate |
| M2F Team Directory | M0 | Profile/revision/revision-media after confirming CMS revision/site config and MediaAsset CMS_CONTENT targets. Add the sixth CMS/Catalog purpose-association guard for TeamMemberProfileRevisionMedia and profile publication/revision guards; preserve all existing SG-008 guards and their ordering. | Only Team Profile Admin/public runtime |
| M3A participant allocation/refund sources | M2D, M1D | Immutable participant allocation, zero-sum adjustments, Refund participant FK, nullable legacy transaction pointer and typed source join merged to `main` through M3A. Preflight historical Refund attribution; unresolved rows retain legacy pointer/quarantine; never infer participant/source_amount. | Persistence is available; runtime adjustment/refund orchestration and populated-data preflight remain separate gates |
| M3B Payment Exception | M1D, M0 | Implemented and merged to `main`: PaymentException, applications, return payout attempts and resolutions in FK order; typed UploadIntent RETURN_FUNDS proof target; UNKNOWN is not cash. | Schema/runtime lifecycle available; provider and Media Runtime integration evidence remain separate gates |
| M3B2 RefundPayoutException | M1D, SG-008, M0 | Implemented in PR #133 and merged to `main`:  `refund_payout_exceptions`, one-to-one payout attempt, composite attempt/Refund/currency identity, unique external transfer identity, positive amount, one-way PENDING_REVIEW→VERIFIED/REJECTED, typed REFUND_PROOF binding, and UNKNOWN→EXTERNAL_DUPLICATE guard. VERIFIED requires PAID Refund + canonical RefundPayout, CLEAN/RESTRICTED proof, external reference/time, verifier and reason; no second RefundPayout is created. Storage upload target is provider-neutral; completion/scanning remains SG-008 Media runtime. | Backend source lifecycle implemented; provider/scanner runtime remains separate SG-008 gate |
| M3C Finance reconciliation | M1D, M3B, M3B2, M0 | Implemented and merged to `main`: four typed source/FK pairs; stable unique statement-line tuple; ADMIN vs internal SYSTEM_IMPORT provenance; required idempotency; amount/currency/source ceiling; source-row locking; append-only `reconciliation_reversals` with one full reversal and permanently reserved statement-line identity. SYSTEM_IMPORT is workload-only, never HTTP/Admin. | Schema/runtime available; populated-data and production import/deployment evidence remain separate gates |
| M3D Finance report exports | M3C, source read models, existing IdempotencyRecord/AuditEvent | Add `finance_report_export_jobs` with immutable requester/tenant/filter/metric snapshots, idempotency, expiry, QUEUED/RUNNING/SUCCEEDED/FAILED/EXPIRED state, database-time lease/fencing, snapshot `data_as_of`, row count/checksum, private encrypted storage reference, requester-only access and idempotent artifact cleanup. No persistent/public URL; worker does not reuse MediaAsset or Finance proof archive. | Required before Finance report export runtime; private storage/provider and worker restore gates apply |
| M4A Retention + Legal Hold | M0 and retained source tables | Typed RetentionSubject/Assignment and policy composite identity; deterministic mapping of every polymorphic LegalHoldSubject. Positive legacy retention_days maps to value + DAY; NULL/0/invalid ACTIVE policy is quarantined and blocks activation; report migrated/retained/quarantined/manually resolved counts. Keep legacy representation until verified; ambiguous hold blocks target. No invented basis/duration/start event. | Worker OFF until policy/legal basis, duration backfill, and mapping gates pass |
| M4B MediaAsset lifecycle | M0, existing SG-008 | Add nullable object-version/lifecycle latches and UploadIntent delete states/timestamps; reuse OutboxMessage. No inferred object version. | API latch only after compatible app + race tests |
| M4C Finance archive | M3B, M3B2, M4A, M4B | Four source relations must exist: RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense. Enforce archive/media composite identity, deferred same-asset proof, complete source map. Typed Finance reconciliation is a separate consumer and is not a prerequisite unless it adds a new MediaAsset source FK. | Archive-copy only after provider encryption/version/read-back readiness |
| M4D Outbox/workers | M4A–M4C | Three event families; reservation+Outbox atomic; DB reload, dedup, lease/fencing, retry/dead-letter, I/O outside locks. Archive-copy and original-delete separate. | Original deletion last after VERIFIED archive, Legal Hold race and split-point restore drill |

### 11.4 Parallel branches and hard ordering

- After M0, M1A–M1D and independent M2A/M2B/M2E/M2F branches may proceed in parallel. M1B and M1C remain separate integrity fixes, not bundled into unrelated table creation.
- M2C follows M1A so generic identity design cannot preserve KTP upload dependencies. It is a reusable Core enhancement, not a blocker for NUN's NIK-only checkout after M1A.
- M2D → M3A and M1D → M3A/M3B are hard dependencies.
- M3B and M3B2 → M3C → M3D; M3B + M3B2 + M4A + M4B → M4C because PaymentExceptionResolution and RefundPayoutException are typed Finance sources. M3D export is a separate artifact lifecycle and does not depend on MediaAsset proof archive.
- M4A + M4B + all four Finance source relations → M4C; M4C → M4D.
- M2E roster and M2F Team Directory are independent aggregates. TeamMemberProfile does not replace CrewProfile or DepartureCrewRosterEntry.
- SG-003 PRE_TRIP, attendance/check-in, participant coordination, and CrewAssignment workflows are not missing schema work for NUN V1.

### 11.5 Open engineering verification

1. **CapacityAllocation correction implemented on PR #112 branch:** M1C checks ACTIVE allocation ownership and all constraints referencing `bookings_id_departure_id_key`, then removes only `capacity_allocations_booking_departure_fkey` and its supporting unique index. Independent `booking_id → bookings.id` and `departure_id → departures.id` FKs remain. Clean PostgreSQL 18.7 migration/catalog CI passes; populated production catalog preflight is still required.
2. **SG-001 KTP cleanup implemented on PR #112 branch:** M1A preflights zero `temporary_restricted_uploads` and `KTP_FRONT` RestrictedEvidence rows; replaces both deferred completion functions without upload dependencies; drops the upload table, KTP-only check/index, and only the dependent triggers. It renames `booking_participants.ktp_address_ciphertext` to `registered_address_ciphertext` without decrypting/re-encrypting bytes. `public_checkout_contexts`, `checkout_participant_slots`, participant completeness/slot binding, generic `restricted_evidence_records`, identity immutability, slot immutability, and intake-version monotonic triggers remain. Production deployment additionally requires independent provider-side object inventory and populated DB preflight.
3. **Verified SG-008 media foundation:** `MediaAsset.purpose` allowlist already includes `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, and `EXPENSE_ATTACHMENT`; `media_assets_id_purpose_key` supports composite FK `media_asset_upload_intents_media_asset_purpose_fkey`. `media_asset_upload_intents` already has typed Booking, `refund_payout_attempt_id`, and Expense targets. Existing CMS/Catalog association guards are `zz_gallery_items_media_purpose_guard`, `zz_page_revision_media_purpose_guard`, `zz_site_configuration_revision_media_purpose_guard`, `zz_product_media_purpose_guard`, and `zz_travel_product_revision_media_purpose_guard` (five, not nine). Team Directory therefore adds a sixth purpose-association guard for `team_member_profile_revision_media`; do not describe it as a tenth association guard. Preserve existing identity/visibility/upload-intent lifecycle guards and financial claim/deferred-source guards, including `media_assets_identity_immutable`, `media_assets_visibility_change_guard`, `media_asset_upload_intents_lifecycle_guard`, `payment_submissions_proof_intent_claim`, `refund_payouts_proof_intent_claim`, `refund_payouts_proof_attempt_binding`, `expenses_attachment_intent_claim`, and `media_asset_upload_intents_claimed_source_guard`.
4. **Verified Finance target contracts:** `refund_payouts`, `refund_payout_attempts`, and `expenses` already exist. M1D now enforces one successful `RefundPayout` per Refund with the unique `refund_payouts_one_success_per_refund_uq` index on `main`; `(refund_id,payout_sequence)` remains a separate sequence key. M3B PaymentException dan M3B2 RefundPayoutException beserta binding typed proof telah tersedia pada schema/migration `main`; M3B2 tetap Payment-owned dan VERIFIED adalah satu-satunya exceptional cash-out source. M3C typed reconciliation refinement dan `reconciliation_reversals` juga telah tersedia pada `main`. Pertahankan hard dependency M1D → M3B/M3B2 → M3C. Jangan membuat FK archive sebelum typed source table yang dibutuhkan tersedia.
5. **Verified Retention/Legal Hold and Outbox baseline:** `data_retention_policies`, `legal_hold_cases`, dan `outbox_messages` tersedia pada `main`; `legal_hold_subjects` pada `main` masih memakai `subject_type`/`subject_id` polymorphic tanpa FK ke RetentionSubject. Branch PR #137 menambahkan `retention_subjects`/`retention_assignments` khusus `MEDIA_ASSET`, guard Legal Hold/cleanup, MediaAsset lifecycle/latches, dan worker cleanup; seluruhnya belum merge. RetentionSubject generik untuk Booking/Participant, direct typed LegalHoldSubject linkage, Finance archive schema/source map, serta lifecycle producer/consumer lintas kategori tetap merupakan target terpisah.
6. **Verified CMS/Crew/Identity gaps:** `site_configuration_revisions` and `site_configuration_revision_media` exist and `CMS_CONTENT` is already a supported purpose. `TeamMemberProfile` dan tabel revision/media belum tersedia pada `main` dan ditambahkan oleh PR #137. `DepartureCrewRosterEntry` tersedia melalui M2E; `departures` dan `crew_profiles` ada, sedangkan `CrewAssignment` tetap terikat TripExecution dan bukan pengganti roster Departure. Tabel Identity M2B `user_invitations` dan `password_reset_tokens` tersedia pada `main` melalui PR #131 dengan token hash-only, encrypted Outbox delivery, single-use/revocation, dan session revocation atomik saat reset. Command First Owner bootstrap dan IAM-014 role delegation terbatas (baca katalog/assignment serta grant/revoke role ADMIN dengan delegation ceiling, self-target denial, fresh step-up, idempotency, dan AuditEvent) ditambahkan pada branch PR #137; keduanya belum tersedia pada `main` sampai PR di-merge. Eksekusi First Owner bootstrap production tetap deployment gate satu kali. Password change self-service dan staff lifecycle/session revoke-all tetap gap terpisah; URL/key provider M2B adalah konfigurasi deployment.
7. **Verified Finance contract coverage:** DDL/Data Dictionary/API/Transaction Specification/traceability define four-source reconciliation, ADMIN vs SYSTEM_IMPORT provenance, and full append-only reversal; M3C typed persistence/runtime is already merged to `main`. M3D `finance_report_export_jobs` remains an implementation gap with no target persistence/worker on `main`. Keep provider-specific private-storage, key recovery, and restore evidence as deployment gates.
8. Every backfill needs explicit migrated/retained-legacy/quarantined/manually-resolved dispositions and counts. Never fabricate financial, identity, Legal Hold, or object-version facts.

This is a dependency audit. The explicitly authorized PR #137 foundation scope (CMS, Media, Backup, Identity) is a limited exception and remains Draft/unmerged; it does not authorize new Booking, Payment, or Operations business modules before Docs-First closure and separate implementation approval.


### 11.6 M1A–M1D implementation history — PR #112 (merged through PR #128)

**Snapshot historis pada PR #112:** empat paket schema-integrity diuji pada branch `feat/m1-schema-integrity-foundation`, exact head `6f7639444d986bf68ad7c3cc4503aca195ade359`. CI run #2269 (`48892320412`) SUCCESS pada head tersebut: Prisma validate/generate, 12 migration saat itu pada PostgreSQL 18.7, catalog assertions, SG-008 preflight/behavior, M1 behavior probes, lint, typecheck, tests, dan build. Angka 99 model/tabel dan 852 scalar fields adalah baseline historis sebelum migration lanjutan; bukan baseline `main` terkini.

Ini adalah hasil CI clean-database pada PR #112, bukan bukti bahwa database pelanggan/production siap. PR #128 kemudian menggabungkan M1A–M1D ke `main`; baseline terkini memiliki 28 migration directories. Sebelum menerapkan migration pada lingkungan populated, jalankan `packages/database/prisma/preflight/schema_integrity_preflight.sql` terhadap versi target yang sesuai dan verifikasi object provider secara independen. Setiap hitungan nonzero memerlukan disposition eksplisit; migration berhenti alih-alih menulis ulang/menghapus fakta historis. PR #112 bukan lagi PR aktif; tidak ada klaim bahwa database production pelanggan telah dimigrasikan. Runtime checkout/Payment/refund tidak otomatis tersedia hanya karena migration schema telah digabung.

### 11.6 Exact baseline verification against `main` — refreshed 12 Desember 2026

The source-level object verification above was performed against `main` using `packages/database/prisma/schema.prisma` and all eight migration SQL files. After docs-only changes following PR #98, current `main` is `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`; Main CI #2242 SUCCESS on that exact commit. The intervening changes did not alter Prisma or migration files. The migration sequence is exactly:

1. `20261205080000_initial_schema`
2. `20261205090000_integrity_constraints`
3. `20261205100000_mfa_replay_and_challenge_expiry`
4. `20261206100000_durable_rate_limit_buckets`
5. `20261206110000_recovery_code_rotation`
6. `20261207100000_booking_public_checkout`
7. `20261207150000_media_asset_purpose_isolation`
8. `20261208100000_execution_checklist_scopes`

This confirms the dependency graph's existing-object assumptions and corrects the Team Directory association-guard count. It does not validate production data, provider object versions, deployed database state, or runtime behavior. All proposed changes remain additive/forward-only with fail-closed preflight; no migration is created or authorized by this audit.

### Cross-audit schema target dependency confirmation — 12 Desember 2026

- Reconciled the Retention and Finance archive target definitions against Logical Schema, Data Dictionary, DDL Design, and Transaction Specifications. M4A typed Retention/Legal Hold and M4B MediaAsset lifecycle precede M4C archive/source map; M3B/M3B2 provide the typed Finance source tables; M4D Outbox workers remain last.
- Retention duration remains policy-owned and no-action without trusted lifecycle start/legal basis. Finance proof binaries remain no-action until approved source eligibility, exact provider version, verified archive, complete source map, Legal Hold, and restore gates pass.
- PR #128 sudah membawa M1/M2/M3A/M3B/M3E/M3F schema ke `main`; paket lain pada DAG tetap mengikuti status implementasi masing-masing. Bagian ini adalah peta dependensi historis, bukan pernyataan bahwa seluruh target belum dimigrasikan.


### 11.7 Target column gaps not yet assigned to a migration package — 12 Desember 2026

Direct comparison of Data Dictionary target fields with `packages/database/prisma/schema.prisma` found three existing-table column groups that are designed in Data Dictionary/DDL but are not currently represented as a named work package in the M0–M4 dependency DAG:

| Existing baseline table | Target-only columns | Required disposition before implementation |
|---|---|---|
| `expenses` | `voided_at`, `voided_by_user_id`, `void_reason` | M3E telah menambahkan lifecycle void Expense dan provenance fields pada Prisma/migration `main`; UI Finance dan integrasi operasional tetap terpisah. |
| `finance_adjustments` | `reversal_of_adjustment_id`, `idempotency_record_id` | M3F telah menambahkan reversal/idempotency persistence dan guard pada Prisma/migration `main`; UI Finance dan integrasi operasional tetap terpisah. |
| `audit_events` | `actor_type`, `actor_reference` | M2G telah menambahkan actor provenance HUMAN vs SYSTEM_WORKER/PROVIDER/BOOTSTRAP beserta nullability/CHECK pada Prisma/migration `main`; field ini bukan gap persistence aktif. |

M3E Expense void dan M3F FinanceAdjustment reversal/idempotency telah tersedia pada Prisma/migration `main`; jangan menyatakan kolom tersebut masih gap persistence. `audit_events.actor_type/actor_reference` sudah tersedia melalui M2G. Jangan bundel dua gap Finance tersebut ke M3C/M4 atau menganggapnya tercakup oleh Retention/Finance archive. Sebelum migration diajukan, catat package ID, hard predecessors, legacy-row disposition, API/runtime consumers, catalog assertions, dan executable tests. `booking_cancellation_requests.scope_type/participant_id` tersedia melalui M2D; `refunds.booking_participant_id/refund_policy_snapshot_id` dan legacy `payment_transaction_id` nullability tersedia melalui M3A.



## Status realisasi batch M1/M2/M3 pada PR #128 — 12 Desember 2026

Paket berikut tidak lagi berstatus sekadar target desain pada branch integrasi `integration/m2e-m3e-m3f-complete`:

- M1A–M1D: cleanup artefak upload KTP, exact 50% DP + Booker name, koreksi FK CapacityAllocation agar alokasi RELEASED dapat menyimpan Departure historis, dan unique satu RefundPayout sukses per Refund.
- M2G: AuditEvent actor provenance.
- M2A: PublicBookingAccessGrant dan PublicPrivateTripRequestAccessGrant berbasis hash.
- M2D: participant CANCELLED/FORFEITED dan scope cancellation BOOKING/PARTICIPANT.
- M2E: CrewProfile Admin serta DepartureCrewRosterEntry per Departure; CrewProfile.version dan roster version safeguards.
- M3A: participant payment allocation ledger.
- M3B: PaymentException dan state guards.
- M3E: Expense void lifecycle, provenance, immutable terminal state, serta AuditEvent HUMAN atomik.
- M3F: FinanceAdjustment reversal penuh satu kali, append-only, actor/reason, dan IdempotencyRecord.

**Snapshot historis setelah PR #129:** `main` memuat 17 migration directories dan 110 Prisma models; CI exact-head #48974477328 SUCCESS pada merge commit `e5c54cb7d47b97282095d742d95d73d23635a704`. Baseline `main` terkini setelah PR #128–#138 adalah 114 Prisma models/tables dan 28 migration directories. CI clean migration/catalog/behavior tidak menggantikan populated-database preflight, provider object inventory, atau deployment evidence.

Dependensi lanjutan tetap dipisahkan: M3C typed reconciliation telah tersedia pada `main`; M3D export, adapter Midtrans, dan runtime orchestration Booking/Payment/Finance yang belum tersedia tetap menjadi gap terpisah, serta deployment/storage workers. Jangan menandai paket tersebut selesai berdasarkan keberhasilan batch ini.
