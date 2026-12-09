# SG-001 — Booking dan Public Checkout Design V1

> Status: **Baseline checkout NUN V1 sudah tersedia pada schema; audit silang API menemukan kebutuhan persistence tambahan untuk akses Booker setelah checkout.** Generalisasi dokumen identitas Core dan `PublicBookingAccessGrant` merupakan koreksi desain additive yang belum dimigrasikan. Migration SG-001 yang ada tetap menjadi baseline kompatibilitas kebijakan KTP NUN; tidak ada klaim runtime atau deployment production.

## 1. Tujuan dan keputusan yang menjadi baseline

SG-001 menutup kemampuan sistem untuk menerima Booking publik dengan data Booker dan seluruh peserta lengkap, mengikat KTP ke peserta yang benar, membuat Booking dan seluruh fakta transaksinya secara atomik, serta menangani retry/failure tanpa duplikasi.

Keputusan CONFIRMED yang menjadi invariant:
- Tidak ada akun pelanggan, login/registrasi pelanggan, OTP pelanggan, participant intake link/token, atau halaman intake peserta terpisah.
- Satu checkout website memuat Data Pemesan dan satu form individual untuk setiap peserta. Satu Booker boleh mengisi seluruh form peserta berdasarkan data yang dikumpulkan dari rombongan; peserta tidak perlu hadir, membuka website, login, atau mengonfirmasi sendiri. Setiap peserta tetap wajib memiliki record dan seluruh field wajib yang lengkap. Satu persetujuan Booker pada checkout mencakup data seluruh peserta.
- Booker wajib mengisi nama sesuai KTP, WhatsApp, dan email.
- Kebijakan identitas V1 adalah **WNI-only** dan peserta wajib sudah berusia minimal **17 tahun pada saat checkout** serta memiliki KTP untuk diunggah. Tidak ada field `region`, nationality selector, paspor, atau dukungan alur WNA/minor pada V1. Usia dihitung server-side dari tanggal lahir dan waktu checkout; jangan menerima boolean usia dari browser. NIK/KTP tidak otomatis membuktikan kewarganegaraan; prosedur verifikasi operasional tidak boleh diasumsikan sudah tersedia. KTP yang diminta hanya sisi depan (`KTP_FRONT`). Field peserta lainnya: nama sesuai KTP, tanggal lahir, gender, nomor WhatsApp peserta, alamat KTP, kode booking pendakian/SIMAKSI, nama kontak darurat, hubungan, dan nomor kontak darurat. Nomor WhatsApp/email Booker juga wajib. Catatan kesehatan/alergi opsional.
- KTP adalah Restricted Evidence privat, bukan MediaAsset. NIK tidak menjadi key dan tidak boleh muncul plaintext di log, audit payload, analytics, atau error telemetry.
- Open Trip dan Private Trip sama-sama menggunakan inline participant checkout. Private Trip tetap harus menerima peserta aktual sesuai jumlah Offer yang disetujui.
- FULL = 100%. DP = satu pembayaran dengan pilihan 50%, 60%, atau 70%, diikuti satu pelunasan seluruh sisa. Backend menghitung nominal dari total Booking dan menolak persentase/nominal bebas. Semua Open Trip dan Private Trip mendukung DP; pelunasan paling lambat H-3.
- Booking awal tetap `PENDING_PAYMENT`. Setelah pembayaran awal agregat pada tingkat Booking diverifikasi (DP 50%, 60%, atau 70%, atau FULL 100%), sistem otomatis mengubah Booking menjadi `CONFIRMED`. PaymentObligation dapat tetap `PARTIALLY_PAID` sampai seluruh saldo dilunasi paling lambat H-3. Sistem tidak melacak pembayaran/status per peserta. Perubahan status Booking dan fakta pembayaran harus atomik; peserta confirmed otomatis eligible untuk manifest dari Booking dan CapacityAllocation.

## 2.1 Current main schema

Audit langsung pada `packages/database/prisma/schema.prisma` dan dua migration inti berikut mengonfirmasi baseline fisik (bukan hanya ringkasan dokumen):

- Migration awal `20261205080000_initial_schema` membuat field kontak dan identitas Booker/peserta yang nullable serta belum memiliki tabel checkout SG-001. Rangkaian migration main saat ini menambahkan tabel/field SG-001 dan conditional V1 completeness constraint dengan tetap mempertahankan row legacy; `RestrictedEvidenceRecord` tetap menjadi arsip evidence privat permanen.
- `20261205090000_integrity_constraints/migration.sql`: sudah ada unique `booking_participants.participant_reference`, status check peserta saat ini hanya `ACTIVE`, unique satu active allocation per Booking, composite FK CapacityAllocation→Booking/Departure, unique satu Booking per PrivateTripOffer, dan unique satu accepted Offer per Request.
- Migration integritas sebelum SG-001 hanya memiliki FK terpisah dari `restricted_evidence_records.participant_id` ke participant dan `booking_id` ke Booking. PR #40 menambahkan composite FK yang membuktikan bahwa participant dan Booking merupakan pasangan yang benar.
- Main baseline integrity migration encoded DP exactly 50%. The main migration from PR #40 replaces that CHECK with `deposit_amount >= ROUND(amount_due * 0.50, 2)` and `deposit_amount < amount_due` for `DEPOSIT_AND_BALANCE`; FULL remains 100%. Payment implementation must still add service-level calculation/validation and integration tests.

The current main migration chain includes `20261207100000_sg001_booking_public_checkout`. Its KTP-specific evidence constraints are a NUN V1 compatibility baseline, not the final reusable Core identity model. The corrective target, compatibility rules, and safe additive migration sequence are defined in [Schema Design Reconciliation](./schema-design-reconciliation-identity-and-roster.md). Daftar migration lengkap dan baseline schema dirangkum dalam [Prisma Schema Implementation Status](../architecture/prisma-schema-implementation-status.md).

## 2. Batas domain dan ownership

| Fakta | Owner | Lifecycle |
|---|---|---|
| Anonymous checkout context dan participant slots | Booking / checkout | Sementara, dapat expire/revoke |
| Upload intent dan scan state | Restricted Evidence intake | Sementara sampai claim/expiry |
| Booker dan Booking | Booking | Permanen setelah transaksi checkout commit |
| BookingParticipant | Booking | Satu record per orang per Booking |
| RestrictedEvidenceRecord | Restricted Evidence | Permanen sesuai retention policy setelah claim |
| CapacityAllocation/counter | Scheduling | Dibuat atomik bersama Booking |
| PaymentObligation | Payment | Dibuat atomik bersama Booking |
| AuditEvent/OutboxMessage/IdempotencyRecord | Platform infrastructure | Append-only/retention sesuai kontrak masing-masing |

Booking Orchestrator mengoordinasikan use case, tetapi tidak mengambil alih ownership tabel Scheduling, Payment, Operations, atau Evidence. Semua module writes menggunakan owning-module application ports dan satu transaction context PostgreSQL. Tidak ada HTTP/provider/storage/scanner call di dalam transaksi.

## 3. Field contract — Booker dan peserta

### 3.1 Booker

| API field | Existing Prisma | Contract V1 |
|---|---|---|
| `fullName` | `Booker.full_name` NOT NULL | Wajib; trim/normalize whitespace; maks. 180 karakter |
| `email` | `Booker.email` nullable | Wajib pada checkout baru; trim, normalize case/domain policy, maks. 320; format email valid |
| `phone` | `Booker.phone` nullable | Wajib; input 08/62/+62 dinormalisasi ke E.164; maks. 40 |

Booker adalah pihak yang mengurus Booking, bukan otomatis peserta dan bukan otomatis pemilik/authorized reader seluruh PII peserta. Buat satu Booker record untuk satu checkout/Booking pada baseline V1; jangan menggabungkan orang berbeda hanya karena email/nomor telepon/NIK sama. Jika reuse Booker kelak diperlukan, harus menjadi use case deduplication terpisah dengan aturan identitas dan privacy yang eksplisit.

### 3.2 BookingParticipant

| API field | Existing Prisma | Rekomendasi canonical persistence | Validation/privacy |
|---|---|---|---|
| `fullName` | `full_name varchar(180)` | Reuse | Wajib; nama sesuai KTP |
| `nik` | `identity_reference_ciphertext bytea?` | Reuse encrypted field; jangan tambah plaintext NIK | Wajib; validasi tepat 16 digit sebelum enkripsi; encryption service only |
| `phone` | `phone varchar(40)?` | Reuse | Wajib; normalisasi E.164 |
| `checkoutParticipantSlotId` | Present on main via PR #40 | `checkout_participant_slot_id uuid UNIQUE` | Server-issued opaque slot is persisted to bind each permanent participant to its exact KTP upload claim |
| `dateOfBirth` | Present on main via PR #40 | `date_of_birth date` | Wajib; tanggal kalender, bukan timestamp; tidak boleh ada time-zone conversion |
| `gender` | Present on main via PR #40 | `gender_code varchar(24)` with MALE/FEMALE CHECK | Wajib; allowlist, bukan free-form |
| `ktpAddress` | Present on main via PR #40 | `ktp_address_ciphertext bytea` | Wajib; batas API 1.000 karakter; encrypt at application layer; plaintext hanya berada di memori proses selama validasi/use case |
| `hikingBookingCode` | Present on main via PR #40 | `hiking_booking_code varchar(100)` | Wajib sesuai keputusan; trim; jangan mengasumsikan format vendor/instansi tanpa katalog resmi |
| `emergencyContact.name` | `emergency_contact_name varchar(180)?` | Reuse | Wajib |
| `emergencyContact.relationship` | Present on main via PR #40 | `emergency_contact_relationship varchar(80)` | Wajib; simpan hubungan yang dinyatakan, bukan inferensi |
| `emergencyContact.phone` | `emergency_contact_phone varchar(40)?` | Reuse | Wajib; normalisasi E.164 |
| `healthNotes` | Legacy `special_notes text?` retained | `health_notes_ciphertext bytea?` | Optional; sensitive PII; encrypt at application layer and use purpose-bound permission |
| `Booker checkout attestation` | `Booking` fields added on main via PR #40 | `checkout_intake_version smallint`, `data_attested_by_booker boolean`, `data_attested_at timestamptz`, `attestation_text_version varchar(40)` |
| Legacy/new completeness discriminator | Belum ada | `Booking.checkout_intake_version smallint` and `BookingParticipant.intake_schema_version smallint` (legacy=0, V1=1) | Version 1 rows are conditionally complete; Booker attestation metadata is Booking-level |

Catatan:
- WNI-only adalah kebijakan eligibility produk V1, bukan fakta kewarganegaraan yang dapat dibuktikan hanya dari NIK 16 digit atau foto KTP. Checkout harus menyampaikan batasan WNI-only secara jelas dan tidak boleh menampilkan status `verified WNI` hanya berdasarkan dokumen tersebut. Prosedur verifikasi operasional yang diperlukan (jika ada) harus ditutup sebagai engineering/go-live gate bersama NUN; jangan menambah field kewarganegaraan atau memalsukan hasil verifikasi untuk menutup gap.
- Existing `identity_reference_ciphertext` adalah field nullable. Checkout baru wajib memiliki NIK; legacy rows tidak boleh diisi data palsu.
- Existing phone dan emergency-contact fields nullable. Checkout baru wajib mengisinya; migrasi harus mempertahankan pembacaan legacy record dan menegakkan kelengkapan pada jalur/versi intake baru.
- Jangan menambah unique constraint atas NIK, nama, atau nomor telepon. Orang yang sama dapat muncul di lebih dari satu Booking; stable identity adalah UUID + participant_reference.
- Phone disimpan dalam bentuk canonical E.164. Input asli tidak perlu dipertahankan kecuali ada kebutuhan audit yang sah.
- Tanggal lahir disimpan sebagai SQL DATE; UI menampilkan DD/MM/YYYY sesuai keputusan klien.
- Gender harus mempunyai vocabulary/version yang eksplisit. Jangan menerima string bebas yang kemudian menjadi enum tak terkendali.
- WNI-only adalah aturan eligibility V1, bukan alasan untuk mendefinisikan `BookingParticipant` sebagai entitas yang selamanya hanya dapat memiliki NIK/KTP. NIK tetap dienkripsi pada field ciphertext yang ada untuk peserta WNI V1; jangan membuat plaintext NIK atau unique constraint NIK.
- Jangan menambahkan `region`, `nationality`, `country`, paspor, atau atribut kewarganegaraan ke payload/schema V1 hanya untuk mengantisipasi WNA. Untuk ekspansi WNA kelak, desain identity-document sebagai konsep terpisah dari identitas inti peserta: jenis dokumen, negara penerbit, referensi terenkripsi, metadata/berkas bukti, dan aturan validasi per tipe. Perubahan itu memerlukan keputusan produk, API/schema/migration dan migrasi data tersendiri; tidak termasuk implementasi V1.
- `special_notes` tidak boleh diam-diam dipakai untuk data alergi/kesehatan bila field itu juga dipakai untuk catatan operasional non-sensitif.
- Booker-level attestation is recorded by the server with actor derived from `Booking.booker_id`, server timestamp, and fixed text version. It is not a digital identity proof, certified electronic signature, or evidence that each participant personally entered/reviewed the data.

### 3.3 Booker checkout attestation

Satu persetujuan pada checkout dilakukan oleh Booker untuk menyatakan bahwa data seluruh peserta yang dimasukkan benar dan diserahkan untuk keperluan pemesanan serta administrasi/perizinan perjalanan. Booker dapat mengisi seluruh form peserta; tidak ada checkbox, tanda tangan, login, OTP, tautan, atau konfirmasi individual dari peserta pada V1. Server mencatat aktor Booker, timestamp server-side, dan versi teks persetujuan pada Booking/checkout record. Persetujuan Booker tidak boleh ditampilkan atau ditafsirkan sebagai bukti bahwa setiap peserta sendiri meninjau, memasukkan, atau mengonfirmasi datanya. Tidak ada parent/guardian flow; peserta tetap wajib berusia minimal 17 tahun pada saat checkout.

## 4. Data model and persisted contract

Model Prisma dan tabel SQL di bawah telah digabung ke main melalui PR #40. Aturan integritas partial/conditional tetap dikelola migration dan divalidasi melalui PostgreSQL catalog/integration test.

### 4.1 `PublicCheckoutContext`

Satu konteks anonim untuk satu proses checkout. Tidak menyimpan PII Booker/peserta.

Fields (Prisma model + SQL table on this branch):
- `id uuid PK`
- `context_token_hash bytea UNIQUE NOT NULL` — HMAC/hash dari token random high-entropy; token mentah hanya di cookie browser.
- `checkout_kind varchar(32) NOT NULL` — `OPEN_TRIP_BOOKING` or `PRIVATE_TRIP_OFFER_ACCEPTANCE`.
- `booking_id uuid UNIQUE NULL` — set only when checkout finalization succeeds.
- `departure_id uuid NULL` — target Open Trip; FK typed.
- `private_trip_offer_id uuid NULL` — target Offer; FK typed.
- `participant_count integer NOT NULL`
- `status varchar(24) NOT NULL` — `ACTIVE`, `COMPLETED`, `EXPIRED`, `REVOKED`.
- `created_at`, `updated_at`, `expires_at` (idle deadline), `absolute_expires_at` (fixed hard deadline), `last_activity_at`, and `completed_at`.

Invariants:
- Exactly one target is set according to checkout_kind; typed FK, not polymorphic entity_type/entity_id.
- `participant_count > 0`; context count immutable after creation.
- `context_token_hash` never returned to browser or logs.
- Context ID hanya locator, bukan credential. Setiap operasi memerlukan cookie context HttpOnly yang sesuai.
- Satu context hanya dapat difinalisasi satu kali. Context COMPLETED/EXPIRED/REVOKED tidak boleh menerbitkan upload intent atau membuat Booking baru. Pengecualian hanya replay idempotent identik untuk mengembalikan Booking yang sama dan merotasi cookie `PublicBookingAccessGrant`.
- Jika jumlah peserta atau target berubah, cabut context dan buat context/slot baru. Jangan mengubah identitas slot yang sudah ada.

### 4.1.1 `PublicBookingAccessGrant` — kebutuhan additive hasil audit silang API

`PublicCheckoutContext` hanya berlaku untuk proses checkout: idle timeout 30 menit, absolute lifetime 2 jam, lalu menjadi `COMPLETED`. Context yang selesai tidak boleh dipakai sebagai credential untuk membaca Booking atau mengirim pembayaran. Akses setelah checkout harus memakai capability terpisah yang terikat ke satu Booking.

Target tabel `public_booking_access_grants`:
- `id uuid PK`
- `booking_id uuid UNIQUE NOT NULL` — satu grant aktif per Booking; FK ke Booking.
- `access_token_hash bytea UNIQUE NOT NULL` — HMAC/hash dari token acak berentropi tinggi; token mentah hanya berada pada cookie browser.
- `expires_at timestamptz NOT NULL`, `revoked_at timestamptz NULL`, `last_used_at timestamptz NULL`, `created_at`, `updated_at`.
- Tidak menyimpan email, nomor WhatsApp, NIK, atau PII sebagai credential.

Kontrak cookie:
- Setelah Booking berhasil dibuat melalui `POST /public/bookings` atau Offer diterima melalui `POST /public/private-trip-offers/{offerCode}/accept`, server menerbitkan token acak 256-bit dan menyimpan hash-nya dalam transaksi yang sama.
- Cookie bernama `__Secure-booking-access-{bookingReference}`, host-only tanpa atribut `Domain`, `Secure`, `HttpOnly`, `SameSite=Lax`, dan `Path=/api/v1/public/bookings/{bookingReference}`. Cookie tidak dikirim di JSON, URL, localStorage, analytics, atau log.
- `bookingReference` hanya locator. Akses baru sah jika cookie cocok dengan hash grant aktif untuk Booking tersebut.
- Masa akses berakhir 30 hari setelah tanggal akhir Departure atau 30 hari setelah Booking berakhir terminal (mana yang lebih akhir). Nilai 30 hari adalah default engineering yang dapat dikonfigurasi melalui `PUBLIC_BOOKING_ACCESS_RETENTION_DAYS`; perubahan konfigurasi tidak memperpanjang grant yang sudah dicabut. Reschedule memperbarui `expires_at` berdasarkan Departure tujuan.
- Akses hanya untuk ringkasan aman Booking, instruksi pembayaran, upload bukti, dan pengiriman PaymentSubmission. Tidak memberi akses ke seluruh PII peserta, KTP, bukti pembayaran yang telah diunggah, atau resource Booking lain.
- Request idempotent yang mengulang hasil checkout dengan context cookie dan key/payload yang sama boleh merotasi hash grant dan menerbitkan ulang cookie, tanpa membuat Booking atau allocation baru. Context COMPLETED hanya mengizinkan pengulangan idempotent ini; tidak boleh membuat Booking kedua atau upload intent baru.
- Kehilangan cookie tidak memiliki pemulihan mandiri pada V1. Pelanggan menghubungi kanal resmi NUN untuk bantuan Admin; jangan menambahkan akun pelanggan, password, OTP, magic link, atau payment link terpisah.

### 4.2 `CheckoutParticipantSlot`

One server-created slot per participant, persisted back to the matching BookingParticipant after checkout:
- `id uuid PK`
- `checkout_context_id uuid NOT NULL`
- `slot_number integer NOT NULL`
- `BookingParticipant.checkout_participant_slot_id uuid UNIQUE` — binds the permanent participant and its KTP evidence claim to the exact server-issued slot.
- `created_at timestamptz NOT NULL`
- UNIQUE `(checkout_context_id, slot_number)`; UNIQUE target `(id, checkout_context_id)` for composite FK enforcement.

Slot tidak memuat nama peserta, NIK, nomor telepon, alamat, atau PII lainnya. Slot ID bersifat opaque dan tetap sama ketika frontend mengubah urutan kartu form. Server memvalidasi bahwa slot berasal dari context terkait dan tepat satu peserta yang dikirim merujuk setiap slot. Client-supplied array index is not an identity.

### 4.3 `TemporaryRestrictedUpload`

One row per upload attempt:
- `id uuid PK`
- `checkout_context_id uuid NOT NULL`
- `participant_slot_id uuid NOT NULL`
- `evidence_type varchar(40) NOT NULL`
- `storage_key varchar(500) UNIQUE NOT NULL`
- `expected_mime_type varchar(100)`, `verified_mime_type varchar(100)`
- `size_bytes bigint`, `checksum varchar(128)`, `encryption_key_reference varchar(240)`, `encryption_key_reference varchar(240)`
- `upload_status varchar(24) NOT NULL`: `AUTHORIZED`, `UPLOADED`, `CLAIMED`, `EXPIRED`, `REVOKED`, `DELETING`, `DELETED`.
- `scan_status varchar(24) NOT NULL`: `PENDING`, `CLEAN`, `REJECTED`, `ERROR`.
- `scan_completed_at timestamptz`, `scanner_engine varchar(80)`, `scanner_version varchar(80)`, `scan_result_code varchar(80)` — terminal scan outcomes require server-generated provenance; PENDING requires all four null.
- `expires_at timestamptz NOT NULL`, `claimed_at timestamptz NULL`
- `storage_object_version varchar(240) NULL` — wajib setelah object diverifikasi; pin exact version/generation atau immutable quarantine copy.
- `encryption_key_reference varchar(240) NULL` — server-side storage encryption key identifier; required once object is uploaded and copied into permanent RestrictedEvidenceRecord metadata.
- `delete_reserved_at timestamptz NULL`, `deleted_at timestamptz NULL`
- `claimed_evidence_record_id uuid UNIQUE NULL`
- timestamps.

Invariants:
- Composite FK `(participant_slot_id, checkout_context_id)` → slot `(id, checkout_context_id)`.
- `PublicCheckoutContext.booking_id` is unique and references one Booking; checkout context is completed once. Deferred Booking completeness guards require the linked context to be `COMPLETED` with a server-generated `completed_at`, not merely associated by ID. After completion, status, Booking binding and completion timestamp are immutable.
- Partial unique index mengizinkan paling banyak satu upload attempt yang belum kedaluwarsa dan belum terminal untuk setiap `(participant_slot_id, evidence_type)`; attempt rejected/expired tetap disimpan sebagai riwayat operasional terbatas.
- A claimed evidence reference is unique and FK-bound to RestrictedEvidenceRecord. A temporary upload can be claimed at most once; one claimed upload is allowed per participant slot/evidence type. Claimed uploads are immutable; intake versions cannot be downgraded.
- Hanya backend tepercaya/scanner worker yang boleh mengubah state upload/scan. Callback completion dari browser hanya boleh meminta verifikasi dan tidak dapat menetapkan `UPLOADED` atau `CLEAN` secara langsung.
- `CLEAN` requires verified object existence, size, checksum, actual file signature, decoder validation, and successful trusted scanner result.
- KTP evidence type V1 hanya `KTP_FRONT`; backend menentukan evidence type dan client tidak dapat memilih tipe arbitrary.

### 4.4 Restricted Evidence association

On claim:
- Buat satu `RestrictedEvidenceRecord` untuk KTP setiap peserta, dengan `participant_id` dan `booking_id` terisi, private storage object key yang sama, checksum terverifikasi, referensi encryption key, dan retention policy aktif yang telah disetujui.
- Tambahkan composite unique target `BookingParticipant(id, booking_id)` dan composite FK `RestrictedEvidenceRecord(participant_id, booking_id)` → `BookingParticipant(id, booking_id)` agar evidence tidak dapat dipasang ke peserta dari Booking lain.
- `TemporaryRestrictedUpload.claimed_evidence_record_id` is set in the same PostgreSQL transaction as the evidence row and Booking.
- Claim tidak memerlukan penyalinan/pemindahan object. Object key tetap privat dan stabil. Jika provider di masa depan mensyaratkan copy/move, perlakukan sebagai operasi bertahap terpisah dengan rekonsiliasi; jangan memasukkannya ke dalam klaim atomicity SQL.

## 5. Upload, scanning, and storage security

### 5.1 Recommended V1 operational limits

Canonical engineering baseline for V1 resolves the old 5MB/20MB UI/spec conflict:
- Satu gambar `KTP_FRONT` per participant slot; tidak ada upload sisi belakang KTP pada V1.
- Maximum 10 MiB per image.
- Allowlist hanya JPEG dan PNG. HEIC dinonaktifkan pada V1; tolak HEIC, SVG, PDF, format animasi, executable, archive, dan file polyglot/tidak didukung.
- Maximum decoded dimension 8,000 × 8,000 pixels and enforce decompression/pixel-count limits.
- Signed upload authorization TTL: 5 minutes, write-only for one object.
- Checkout context: 30 minutes idle timeout, 2 hours absolute lifetime; activity extends idle expiry but never absolute expiry.
- Upload intent expires at the earlier of context expiry or 30 minutes after creation.
- Expired unclaimed objects enter cleanup after a 24-hour grace period; cleanup first rechecks claim state and legal hold.
- Seluruh batas merupakan konfigurasi server dengan batas minimum/maksimum terdokumentasi; UI, API, kebijakan object storage, scanner, dan test menggunakan sumber konfigurasi yang sama.

Alasan: 10 MiB merupakan baseline engineering tunggal untuk menghapus konflik lama 5MB/20MB. Nilai ini adalah default engineering, bukan kebijakan bisnis NUN. HEIC dinonaktifkan pada V1 dan harus ditolak; runtime wajib menggunakan satu sumber batas yang sama.

### 5.2 Upload sequence

1. Browser membuat checkout context setelah memilih target perjalanan/Offer dan jumlah peserta.
2. Backend issues opaque context ID, HttpOnly Secure cookie containing random high-entropy credential, and server-generated slot IDs.
3. Browser meminta upload intent untuk suatu slot. Backend memvalidasi context, slot, rate limit, allowlist MIME/ukuran, dan keunikan attempt aktif.
4. Backend membuat object key acak pada private quarantine storage dan otorisasi write-only berumur pendek untuk tepat satu object.
5. Browser uploads directly to private object storage. No public ACL/CDN, read/list permissions, or storage credentials are exposed.
6. Backend independently verifies object existence and metadata/checksum; trusted scanner worker validates file content. Browser callback is never trusted as proof of CLEAN.
7. Scanner errors/timeouts remain blocked in ERROR/PENDING; only trusted positive scan result may set CLEAN.
8. Checkout may finalize only with one valid CLEAN upload intent per required evidence type per participant slot.
9. Booking transaction claims each upload into a permanent RestrictedEvidenceRecord.
10. Context becomes COMPLETED and cannot be reused.

### 5.3 Browser/session controls

- Cookie: host-only, Secure, HttpOnly, SameSite=Lax (or stricter if verified compatible), Path=/; do not expose token in URL, localStorage, sessionStorage, analytics, or logs.
- API requests require exact Origin allowlist for the NUN public website, credentialed CORS to that origin only, and CSRF defense (Origin validation plus anti-CSRF request token/header).
- Rate-limit context creation, upload-intent creation, completion/status polling, and Booking finalization by layered signals. Store only privacy-safe/HMAC-derived rate-limit keys.
- Context ID and slot/upload IDs are identifiers, never authorization by themselves.
- No request body capture for checkout endpoints; redact NIK, phone, address, health notes, cookies, upload URL, and signed headers from logs/APM/error reporting.
- Use cache-control no-store for checkout, participant and evidence responses. No third-party analytics/session replay on PII forms or upload screens.
- Browser form PII remains in memory only; do not persist participant NIK/KTP data in localStorage, IndexedDB, analytics, or client error telemetry.

### 5.4 Storage and scanner

- Dedicated private quarantine namespace/bucket and restricted-evidence namespace or prefix; block public access and public ACL.
- Encryption in transit and at rest; use managed key service/envelope encryption and record key reference in RestrictedEvidenceRecord. Do not store raw encryption keys in DB.
- Opaque random object key; never derive from name, NIK, booking reference, original filename, or participant reference.
- Validate extension, declared MIME, actual file signature, successful image decode, size, dimensions, and checksum. Reject malformed/polyglot content.
- Scanner runs under workload identity with read access to quarantine objects and no public delivery permission. Scanner output is authenticated and bound to upload ID + object version/checksum.
- Object version/generation must be pinned at verification and claim; prevent overwrite after scan. Signed upload must be single-use or storage version/checksum verified so an attacker cannot replace a CLEAN object before claim.
- Only the dedicated cleanup workload may delete quarantine objects. Disable automatic bucket lifecycle deletion for objects in this shared quarantine namespace; deletion must be DB-mediated so it cannot race with a Booking claim.
- No public GET, CDN, CMS, Catalog, MediaAsset, or anonymous file route. Admin file access follows existing evidence permissions, subject scope, fresh step-up, reason, short-lived read, and audit.

## 6. Booking finalization — transaction contract

### 6.1 Pre-transaction validation

Validate syntax and non-database inputs before opening transaction:
- Booker and participant field format/length.
- `participants.length === participantCount`; exactly one participant per server-issued slot; no duplicate slot IDs.
- Every required participant field is present; one valid Booker-level checkout attestation is recorded.
- One CLEAN, unexpired, unclaimed KTP upload intent exists for each participant slot, with evidence type `KTP_FRONT` only.
- No participant PII is accepted from an upload intent or slot record.
- Payment plan is FULL or DEPOSIT_AND_BALANCE. Grand total is calculated from trusted package/Offer pricing; the request must provide `depositPercentage` 50/60/70; the backend calculates the aggregate DP amount from the total Booking amount. The database CHECK remains a broad 50% ≤ DP < 100% integrity guard. Frontend hanya menampilkan pilihan tetap 50%, 60%, dan 70%; request mengirim `depositPercentage` dari allowlist tersebut dan backend menghitung `depositAmount`. Persentase bebas atau nominal DP yang dimasukkan client tidak didukung.
- Publicly bookable product/Offer and published snapshots are valid. Refund-policy absence remains a PENDING NUN go-live gate; do not invent policy.

### 6.2 Transaction and lock order

Use the existing global lock order and avoid introducing reverse dependencies:
1. Insert/claim IdempotencyRecord using unique `(scope, idempotency_key)`; scope binds operation + checkout context + target resource. Same key/same canonical request hash returns the Booking yang sama dan, bila context sudah COMPLETED, merotasi `PublicBookingAccessGrant` untuk menerbitkan ulang cookie; same key/different hash returns conflict.
2. Lock Departure first for Open Trip (or PrivateTripRequest/Offer then Departure following the existing Private Trip special order).
3. Lock checkout context, then upload rows in ascending UUID order. Revalidate context status/expiry/target/count, slot membership, upload state, object version/checksum, scan CLEAN, and unclaimed state.
4. Revalidate product/Departure/Offer, booking window, package, Meeting Point, participant count, price, refund policy snapshot requirement, and capacity.
5. Create/resolve Booker under the no-PII-dedup rule; create Booking and all BookingParticipant records.
6. Create KTP RestrictedEvidenceRecord rows and set each temporary upload CLAIMED with claimed_evidence_record_id; composite participant+booking FK prevents cross-booking association.
7. Create BookingAddOn, BookingPriceSnapshot/lines, BookingRefundPolicySnapshot, PaymentObligation, CapacityAllocation/counter update, `PublicBookingAccessGrant` beserta hash token, initial BookingStatusHistory, AuditEvent, OutboxMessage, and Idempotency result.
8. Do not create attendance records during checkout or Booking confirmation. Booking remains PENDING_PAYMENT until payment verification; when it becomes CONFIRMED, participant rows become eligible for the Departure manifest through Booking and CapacityAllocation reads. Booking does not write Operations tables.
9. Mark context COMPLETED and commit. Setelah commit, kirim token mentah hanya melalui cookie `Set-Cookie`; jangan mengembalikannya pada response JSON.

All DB mutations above are one PostgreSQL transaction. Object storage and scanner are pre-transaction side effects; they are not part of SQL commit. If any DB step fails, Booking, participants, evidence rows, upload claims, allocation/counter, payment obligation, audit/outbox, and idempotency result roll back together. A previously CLEAN temporary object remains unclaimed and retryable while its context remains valid.

Private Trip acceptance uses the same participant and evidence contract. The accepted Offer fixes the agreed participant_count; checkout participants must equal it exactly. The transaction must also atomically accept the Offer once, create/assign Departure as specified by the existing Private Trip transaction contract, allocate one GROUP capacity unit, and create the Booking/PaymentObligation. No second Booking can be created from the same Offer.

### 6.2.1 Booking confirmation and manifest eligibility

When Booking transitions to `CONFIRMED`, the Booking confirmation use case persists the Booking/payment state atomically. The participant rows become eligible for the Departure manifest when their CapacityAllocation remains eligible. The manifest is a read model over BookingParticipant and CapacityAllocation; no attendance row, Operations registration port, or additional attendance transaction is created.

NUN handles personal attendance confirmation, reminders, late-arrival handling, and participant coordination through its operational channels such as WhatsApp. Core V1 does not store check-in, present/absent, or actual-departure outcomes.


### 6.3 Idempotency and lost response

- Require `Idempotency-Key` on Booking create and Private Trip Offer acceptance.
- Key scope includes operation and checkout context/Offer target; it cannot be reused across contexts or actors.
- Canonical request hash must be keyed HMAC over normalized payload, not plain SHA-256 of low-entropy PII, to prevent offline guessing from the idempotency table.
- Persist only response reference (Booking UUID/reference) and request digest; never persist raw participant request body in idempotency record.
- Commit result and idempotency row in same transaction.
- Same key/same request setelah response HTTP hilang mengembalikan Booking yang sama dan merotasi hash `PublicBookingAccessGrant` untuk menerbitkan cookie baru; tidak membuat Booking/allocation/evidence kedua.
- Replay tersebut hanya diizinkan bila cookie context yang sama masih valid dan request hash identik. Context COMPLETED tetap tidak boleh membuat upload intent atau Booking baru.
- Same key/different request menghasilkan 409 conflict. New key dengan context yang sudah COMPLETED ditolak.

## 7. State transitions and failure matrix

### 7.1 Checkout context

| Kondisi | Peristiwa | Status berikutnya | Aturan |
|---|---|---|---|
| ACTIVE | Finalize berhasil di-commit | COMPLETED | Terminal untuk pembuatan Booking/upload baru; hanya replay idempotent dengan key dan payload yang sama yang boleh menerbitkan ulang cookie akses Booking |
| ACTIVE | Idle/absolute expiry | EXPIRED | Terminal |
| ACTIVE | Participant count/target changed | REVOKED | Create new context/slots |
| ACTIVE | Security/abuse revoke | REVOKED | No further upload/finalize |
| COMPLETED/EXPIRED/REVOKED | Any mutation | unchanged | Reject |

### 7.2 Temporary upload

| Upload state | Scan state | Meaning / allowed next |
|---|---|---|
| AUTHORIZED | PENDING | Intent issued; object not yet verified |
| UPLOADED | PENDING | Object verified; scanner pending |
| UPLOADED | CLEAN | Eligible for claim while context/intent valid |
| UPLOADED | REJECTED | Not claimable; replacement intent allowed |
| UPLOADED | ERROR | Blocked; retry scan or replacement according to bounded retry policy |
| CLAIMED | CLEAN | Terminal; linked to one RestrictedEvidenceRecord |
| EXPIRED/REVOKED | any non-claimed | Not claimable; eligible for cleanup reservation after grace period |
| DELETING | any non-claimed | Deletion reservation committed; claim forbidden; retry exact-version deletion |
| DELETED | any non-claimed | Terminal; object version confirmed absent |

Scanner state is not a client-controlled state. CLEAN is immutable for the exact object version/checksum; any replacement creates a new upload attempt and requires a new scan. Cleanup may transition only an expired/revoked, unclaimed row to `DELETING` under a row lock/conditional update, then delete the exact pinned object version outside the SQL transaction and mark `DELETED`. A Booking claim and cleanup reservation therefore race on the same row: whichever transition commits first wins. `DELETING`/`DELETED` is never claimable; a cleanup failure remains `DELETING` for bounded retry, and an already-missing object may be marked `DELETED` only after verifying the exact version is absent.

### 7.3 Failure outcomes

| Failure | Required outcome |
|---|---|
| Context cookie missing/invalid/expired | 401/410; no resource disclosure |
| Origin/CSRF invalid | 403; no mutation |
| Slot belongs to another context | 404/403 without confirming another context exists |
| Count/target changed | Revoke old context; require new context and upload |
| Upload PUT interrupted | Intent remains unverified; retry bounded or create replacement |
| MIME/size/signature/decode/checksum mismatch | Reject/quarantine; never CLEAN |
| Scanner unavailable/error | Fail closed; no Booking finalization |
| Duplicate active upload intent | 409; existing active attempt must be resolved |
| KTP missing/not CLEAN/expired/already claimed | Reject before Booking transaction |
| Capacity lost during concurrent checkout | Rollback all DB writes; CLEAN upload remains retryable if context valid |
| DB constraint/transaction failure | Rollback all DB writes; object remains temporary |
| Commit succeeded but response lost | Same idempotency key returns same Booking |
| Object missing after CLEAN before claim | Fail finalization; quarantine/re-scan or require re-upload |
| Object replaced after scan | Object-version/checksum mismatch; reject |
| Cleanup races with claim | Claim and cleanup reservation contend on the same upload row; claim wins → CLAIMED and cleanup skips; cleanup wins → DELETING and Booking finalization rejects |
| Object deletion fails after reservation | Keep DELETING and retry exact-version deletion; never reopen claim |
| Object disappears outside cleanup | Fail finalization/reconciliation; require a new upload or recover from a verified immutable copy |
| Retention policy unavailable/inactive | Do not claim KTP; block finalization and alert operationally |
| Audit/outbox persistence failure | Rollback transaction if required by existing critical-write policy |

## 8. Authorization, audit, and privacy

### Public checkout
- Anonymous public actor may create context and upload only within that context. This is abuse-limited, not a customer identity.
- Context/slot/upload identifiers do not grant access without the context cookie.
- Public response exposes only opaque references, progress state, Booking reference, safe payment summary, and first-party website route.
- Booker does not automatically gain access to all participant PII or KTP files.
- No public endpoint can list participants, search by NIK, download KTP, or enumerate Booking by reference.

### Internal access
Use the existing permission separation: `participant.pii.read`, `participant.identity.read_full`, `evidence.restricted.search`, `evidence.restricted.metadata.read`, and `evidence.restricted.file.read`. File read requires explicit Booking/Departure scope, fresh step-up, purpose/reason, short-lived access, and AuditEvent. No Admin role implicitly receives all evidence grants.

### Audit
Record checkout context/Booking/participant opaque references, actor/service, action, timestamp, correlation ID, result, and policy version. Never record raw context token, cookie, signed URL, NIK, KTP binary, full address, health notes, or full request body. Sensitive file access and denial are auditable. Audit failure on a protected evidence disclosure fails closed.

## 9. Migration and compatibility plan

No schema change is authorized by this document. Before implementation:

1. Re-read latest `main` Prisma and every SQL migration after the current baseline; do not assume Prisma contains partial indexes, triggers, or composite FKs.
2. Add nullable columns/tables first. Preserve legacy BookingParticipant rows; do not fabricate values for missing DOB, gender, address, NIK, relationship, or attestation.
3. Add typed FK/unique targets and partial indexes in SQL migrations; Prisma schema may not express partial/functional constraints. Keep Prisma and SQL representations aligned.
4. New checkout use case enforces all required fields before insert. For DB enforcement of new-vs-legacy completeness, use `Booking.checkout_intake_version` (legacy=0, V1 checkout=1) plus `BookingParticipant.intake_schema_version` (legacy=0, V1 checkout=1). Keep historical nullable values intact; add conditional participant CHECK for version 1 and a Booking insert/commit guard that requires Booker email/phone for checkout version 1. Do not blanket-apply NOT NULL until legacy remediation is proven safe.
5. Existing Booker email/phone and participant phone/emergency fields are nullable. Decide safe backfill/remediation before NOT NULL. If impossible, retain nullable physical columns but enforce requiredness for V1-created rows through an explicit booking intake version invariant.
6. Existing `identity_reference_ciphertext` must remain encrypted; do not rename or replace without a complete data migration and key compatibility plan.
7. Backfill must be deterministic and measurable. No fabricated Booker checkout attestation or KTP evidence is allowed.
8. Migration validation: counts of legacy/new rows, missing required fields by intake version, orphan uploads, claimed evidence cardinality, participant/booking composite integrity, duplicate active upload attempts, and capacity/participant count reconciliation.
9. Rollback plan must preserve existing Booking/evidence records. Once new checkout rows exist, rollback application code only after stopping new writes; do not drop claimed evidence or irreversible PII.
10. Run migrations and concurrency/security tests against the pinned PostgreSQL version, not SQLite.

## 10. Gerbang terbuka dan hal yang tidak diputuskan

### 10.1 Business semantics closed; operational gates remain
Keputusan bisnis SG-001 terkait Booker group checkout dan gender sudah ditutup. Satu Booker boleh mengisi seluruh data peserta dalam satu checkout dan memberikan satu attestation; tidak ada konfirmasi individual. Gender menggunakan controlled code `MALE`/`FEMALE` dengan label UI `Laki-laki`/`Perempuan`. Referensi panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male`/`Female`. Kebutuhan destinasi lain diverifikasi saat onboarding destinasi. Keputusan WNI-only sudah CONFIRMED dan tidak memerlukan sign-off ulang. Yang masih harus disediakan NUN adalah kebijakan pembatalan/refund pelanggan yang resmi sebelum checkout berbayar production diaktifkan; mekanisme publikasi, persetujuan, dan penyimpanan snapshot merupakan tanggung jawab engineering ZiroCraft.

### 10.2 ENGINEERING — keputusan desain baseline
- Satu file image per peserta; 10 MiB; JPEG/PNG only; HEIC disabled; 8,000 × 8,000 pixel ceiling; 5-minute upload authorization; 30-minute idle/2-hour absolute context; 30-minute upload-intent expiry; 24-hour cleanup grace. Seluruhnya configurable dan satu sumber konfigurasi. HEIC hanya aktif jika decoder/scanner infrastruktur terpilih mendukungnya.
- Use opaque high-entropy context token in HttpOnly cookie; store keyed digest only.
- Bind context to checkout kind + typed Departure or PrivateTripOffer target; no polymorphic FK.
- Lock context and upload rows only after canonical Departure/Offer locks; cleanup workers never acquire those parent locks in reverse order.
- Initial checkout transaction: Booking, BookingParticipant, RestrictedEvidenceRecord metadata/claim, add-ons and snapshots, CapacityAllocation/counter, PaymentObligation, BookingStatusHistory, AuditEvent, OutboxMessage, IdempotencyRecord, and context completion. `history` here means BookingStatusHistory only — never DepartureHistory. No attendance record is created during checkout or confirmation; the manifest reads confirmed Booking participants and eligible CapacityAllocation.
- Booking confirmation transaction: persist Booking/payment facts atomically. Confirmed participant rows become eligible for the manifest through Booking and CapacityAllocation; no attendance row or Operations registration port is involved.
- Keep scanner/storage side effects outside SQL transaction; reconcile object state independently.
- Use explicit legacy/new intake discriminator when old rows cannot be made complete without inventing PII.

### 10.3 GO-LIVE dependency (not a schema invention)
- Official refund policy publication/acceptance is not finalized. Existing transaction specification recommends blocking paid public checkout in production until a valid published policy is available and snapshotted. Keep this as a go-live gate; do not manufacture refund rules.
- Booking confirmation trigger telah diputuskan product owner: pembayaran DP agregat pada tingkat Booking yang terverifikasi sebesar 50%, 60%, atau 70%, atau FULL 100% yang terverifikasi, mengubah Booking menjadi `CONFIRMED`. PaymentObligation dapat tetap `PARTIALLY_PAID` sampai saldo dilunasi; DP balance tetap jatuh tempo H-3. Sistem tidak mencatat pembayaran per peserta.

## 11. Kriteria penerimaan

### Data dan kontrak
- Booker missing name/email/WhatsApp rejected.
- Checkout must present WNI-only eligibility clearly and capture one Booker-level attestation covering the submitted participant data; an explicit non-WNI declaration or refusal to accept the policy blocks checkout. Participant must be at least 17 years old at checkout; age is calculated server-side from DOB and checkout timestamp. Do not infer or claim verified nationality from NIK/KTP alone. Missing required participant fields, invalid NIK length, malformed phone/date, invalid gender vocabulary, missing emergency relationship, missing KTP_FRONT, or missing Booker checkout attestation is rejected before transaction.
- V1 checkout payload/schema has no `region`, nationality selector, passport, or WNA-specific field/flow; future WNA support must be additive and must not reinterpret existing WNI NIK ciphertext as a universal identity-document model.
- participants[] count mismatch, duplicate/missing slot, wrong context/target, or swapped upload rejected.
- Legacy incomplete records remain readable and are not falsely backfilled.
- No duplicate constraint on NIK/name/phone; participant references remain stable and opaque.

### Unggahan dan keamanan
- No customer account, OTP, participant invitation/intake link, or public KTP URL exists.
- Cookie/Origin/CSRF/rate-limit controls enforced; context ID alone cannot authorize.
- Only one private object is writable per short-lived upload authorization; no GET/list/public ACL.
- Spoofed MIME, unsupported format, oversized/pixel-bomb, malformed, checksum mismatch, object overwrite, and scanner failure all block claim.
- Scanner result is bound to object version/checksum and trusted workload identity.
- CMS/MediaAsset cannot list or serve KTP. Public API cannot return PII/evidence.
- Logs, traces, audit payloads, analytics, and error responses contain no NIK, KTP binary, signed URL, cookie, or health notes.

### Transaksi dan konkurensi
- Two Open Trip checkouts competing for the last capacity unit: exactly one commits.
- Two concurrent submissions with same idempotency key/request: one Booking, one response reference, one participant/evidence per slot.
- Same key/different request: conflict; no second Booking.
- One upload cannot be claimed by two participants or two Bookings.
- Two different idempotency keys cannot finalize one context twice.
- SQL rollback during initial checkout leaves no partial Booking/participant/evidence claim/allocation/payment obligation/BookingStatusHistory/audit/outbox/idempotency rows; no attendance record is created by checkout or confirmation.
- Failure of Booking/payment confirmation rolls back the Booking transition and payment facts together.
- Lost response returns the same Booking on retry.
- Private Trip Offer accepted once; participants equal Offer participant_count; one GROUP allocation and one Booking.
- Cleanup/claim race never deletes claimed or legal-held object.
- All critical invariants pass real PostgreSQL integration tests.

## 12. Design closure verdict

**Baseline persistence checkout NUN V1 sudah diterapkan; abstraksi identitas Core yang reusable belum ditutup.** Main memuat field attestation Booker dan intake peserta berversi; `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `TemporaryRestrictedUpload`; migration PostgreSQL dengan conditional check yang aman bagi data lama, typed target FK, binding slot peserta, one-time evidence claim, keunikan KTP_FRONT, dan deferred completeness guard untuk Booking V1; CHECK DP minimal 50% dan di bawah 100%; pembaruan kontrak API; serta catalog assertion. Constraint KTP-spesifik harus digeneralisasi melalui migration additive sebelum Core digunakan ulang untuk instalasi dengan kebijakan dokumen identitas berbeda. `PublicBookingAccessGrant` yang dijelaskan pada §4.1.1 belum tersedia pada schema/migration dan wajib ditambahkan sebelum API Booking dinyatakan final.

Remaining readiness gates are not design blockers: application-layer NIK/address/health encryption and age validation; storage/scanner provider selection and HEIC capability; WNI operational verification sign-off; published refund policy before paid production checkout; and wiring the SG-002 Operations registration port. Prisma validation, clean PostgreSQL 18.7 migration, catalog assertions, lint, typecheck, tests, and build passed in PR CI #47816998631 and main push CI #47817463800. No runtime endpoint or storage/scanner adapter is claimed implemented.

## 13. Related source documents

- [Client Decision Register](../business/client-decisions-and-open-items.md)
- [Booking and Payment API Contract](../api/api-contracts-booking-payment-v1.md)
- [Restricted Evidence and Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md)
- [Transaction Specifications](../domain/transaction-specifications.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Data Traceability](./backend-data-traceability.md)
- [Backend Testing Specification](./backend-testing-specification.md)
- [Backend Module Integration Contracts](./backend-module-integration-contracts.md)
- [Schema Gap Design Closure Workplan](./v1-implementation-workplan.md)
