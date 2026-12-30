# Implementation Progress — NUN ADVENTURE

Tracker ini adalah satu-satunya ringkasan status implementasi. Bagian snapshot mencatat keadaan branch yang telah diverifikasi; riwayat kronologis di bawah dipertahankan untuk menyimpan keputusan, bukti, dan hasil lama.

## Baseline repo aktual terverifikasi — 2026-12-30

| Area                  | Status              | Bukti atau batasan                                                                                                                     |
| --------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Branch aktif          | Terverifikasi       | `remediation/audit-findings-2026-12-20`, HEAD lokal dan remote `e033d2ca016de7100b696399ab77fcf9b7f015aa`                              |
| PR #177               | Draft menurut Owner | Base `main`; tidak di-merge atau diubah. CLI GraphQL tidak dapat membaca metadata PR pada sesi ini                                     |
| `main`                | Tidak disentuh      | Seluruh pekerjaan lanjutan diarahkan ke branch remediation                                                                             |
| Working tree awal     | Bersih              | Tidak ada staged, unstaged, atau untracked entry saat validasi tugas pematangan dimulai                                                |
| CI exact HEAD         | Passed              | Run `52735284660` untuk SHA `e033d2ca016de7100b696399ab77fcf9b7f015aa`; build, lint, typecheck, test, format dan runtime checks sukses |
| Validasi audit Claude | Sedang berjalan     | Baseline 30 Desember dari Master Prompt dicocokkan ulang dengan kode, D1–D10, tests, frontend, APIContracts, dan tracker               |
| Pematangan modul      | Sedang berjalan     | Slice pertama: Booking read workflow; keyed PII search tetap menunggu approval Owner                                                   |

### Validasi ulang audit Claude dan urutan prioritas — 2026-12-30

- Tidak ditemukan laporan audit Claude mandiri di repository; baseline yang dipakai adalah temuan bertanggal 30 Desember yang disalin ke Master Prompt Owner dan riwayat pada tracker ini. HEAD awal untuk validasi adalah `3ad630c59e019830a59b9fe96d4cfa732ce9162e`.
- D1–D10 ditinjau lintas sumber: ProductRequirements/BusinessRules mempertahankan V1 Open Trip dan Private Trip tanpa portal peserta; DomainModel/DatabaseSchema menetapkan grant, snapshot, kewajiban dan ledger; APIContracts masih mencatat booking detail/public summary dan beberapa route payment/scheduling/expense; SystemArchitecture mempertahankan batas modul; FrontendSpecification belum mendokumentasikan detail Booking; SecuritySpecification §9.1.1 tetap menunggu approval keyed search; RuntimeOperations menetapkan no-store/grant boundaries; TestingAndRelease mengharuskan PostgreSQL/HTTP/security/browser evidence.
- Temuan aktual yang tetap berlaku: Booking Admin detail dan public summary belum diimplementasikan; payment obligation/transaction admin reads dan allocation adjustment belum tersedia; tiga scheduling departure-cancellation routes belum ada; expense attachment routes belum ada. Payment Exception dan Refund Payout Exception sudah memiliki proof upload completion/read sehingga temuan route historis untuk keduanya tidak berlaku. Finance Adjustment/Reconciliation routes sudah ada; kematangan UI/testing tetap perlu divalidasi sebelum perubahan.
- PII: kolom ciphertext dan backfill/verification tooling ada. Booking Admin dan Participants search masih memakai substring plaintext; manifest, reminder, participant read, dan WhatsApp memakai ciphertext-first dengan legacy fallback. Tidak ada keyed index, kontraksi plaintext, atau perubahan perilaku pencarian sebelum approval. Ini menjadi gerbang keamanan lintas modul, bukan izin untuk memulai indeks.
- Urutan kerja: (1) audit PII/cutover hanya pada consumer yang aman dan catat approval gate; (2) Booking read workflow; (3) payment/allocations/reconciliation; (4) scheduling cancellation/capacity/refund; (5) Finance adjustment/reconciliation UI dan exception lifecycle; (6) WhatsApp/Outbox; (7) Expense evidence; (8) domain V1 lain dan final cross-domain/security/documentation release checks. Urutan memprioritaskan PII/uang/capacity, lalu mengikuti dependensi Payment→Refund/Scheduling→Outbox/Finance. Domain belum disetujui tetap tidak dibangun.

### Booking read workflow — increment pertama (2026-12-30)

- Menambahkan `GET /admin/bookings/{bookingId}` untuk Booking terkonfirmasi. Response mencakup header operasional, participant reference/status per Departure aktif, snapshot harga/line items/source, refund policy snapshot, serta agregat PaymentObligation; tidak mengembalikan PII Booker/peserta, identity data, provider secret, atau allocation detail. UUID divalidasi dan Booking hilang/tidak terkonfirmasi memberi `BOOKING_NOT_FOUND`.
- Menambahkan `GET /public/bookings/{bookingReference}/summary` yang memvalidasi PublicBookingAccessGrant dalam transaksi sebelum membaca summary. Cookie wajib tunggal, format token divalidasi, route rate-limited/no-store, reference saja tidak memberi akses, dan response tidak memuat PII peserta/Booker.
- Dashboard Bookings kini memiliki panel Detail berizin `booking.read`; halaman `/booking/{reference}` memuat Trip/Departure, Meeting Point snapshot, dan payment summary. APIContracts, FrontendSpecification, TestingAndRelease diselaraskan; tidak ada perubahan D1 DomainModel/DatabaseSchema/SystemArchitecture dan tidak ada migration.
- Unit serta HTTP test menutup snapshot projection, PII exclusion, UUID, confirmed-only, grant enforcement, cookie duplicate rejection, no-store, rate limit, dan permission allow/deny. PostgreSQL integration test memverifikasi detail + grant-scoped summary; local run dilewati bila `DATABASE_URL` tidak tersedia. Browser E2E menambahkan alur membuka panel Booking detail dan membaca participant reference/snapshot; skenario ini menunggu run lokal/CI.
- Verifikasi lokal: Booking unit/HTTP 10 passed; PostgreSQL integration 2 skipped karena `DATABASE_URL` tidak tersedia; backend/frontend typecheck dan lint passed; backend dan frontend build passed; Prettier check untuk seluruh file increment passed. CI run `52734537447` pada exact HEAD `760cc5441c58851b19c870c34c3cb995a0719a98` lulus seluruh schema, integration, browser E2E, typecheck, test, dan format checks. Commit implementasi Booking `d55fb1a1`; tiga commit berikutnya memperbaiki selector E2E dan fixture DB, semuanya sudah di branch audit.

### Pemulihan lokal dan rekonsiliasi — 2026-12-30

- Checkout utama awal berada di `f9b2df946ae2186c995b91b8aaf35eb13577d50b`, leluhur langsung dari remote `2675ea7e4a3ccd683db1fdb2e3f79adcb984923a`. Branch target di-fast-forward tanpa mengubah `main`; sesudahnya remote dan lokal disinkronkan lagi pada commit format `bbb5c5fbf55781f22e7582c2ff8f900b2b2068db`.
- Tidak ada staged change sebelum recovery. Sebanyak 13 log Rush dan `whatsapp-stage2.patch` tetap dipertahankan. Blob target dalam patch WhatsApp ditemukan pada riwayat branch dan telah berkembang di commit berikutnya; file `delivery-recovery` yang dihapus patch memang tidak ada pada HEAD.
- `rush format:check` awal menemukan 18 file. `rush.cmd format:write` berhenti pada error host Node `uv_os_get_passwd returned ENOMEM`; command Prettier yang sama dari `command-line.json` dijalankan langsung dan hanya mengubah delapan file yang ditampilkan pada diff format commit. `rush format:check` sesudahnya lulus.
- Pemeriksaan lokal: lint semua proyek lulus; typecheck backend, frontend, dan database lulus lewat TypeScript lokal; build backend dan database lulus; build frontend lulus dengan `NEXT_PUBLIC_API_BASE_URL` dan `NEXT_PUBLIC_DATA_MODE=api`; tiga file unit test Booking/PII/WhatsApp lulus (21 test). `rush.cmd typecheck` tetap terhalang error host Node yang sama.
- Commit format `bbb5c5fbf55781f22e7582c2ff8f900b2b2068db`, ringkasan recovery `f1bd67a0a6a565c9daf232fb18b05e60d12c3338`, manifest `107acbe8d957faad9a9090e769adc748ca3ba609`, dan reminder/draft desain `5bde2c0cf57ea9dc67de632516a7ac2155e67743` telah diverifikasi pada remote branch. CI run `52713221675` terlihat masih berjalan lalu polling dibatasi API GitHub unauthenticated; status CI untuk commit sesudahnya dan metadata PR #177 belum dapat dibaca dari sesi CLI ini. PR tidak diubah oleh recovery.

### Audit PII Booking — Departure Manifest

- `DepartureManifestService` sekarang memakai `full_name_ciphertext` dengan purpose `PARTICIPANT_NAME` untuk nama manifest bila ciphertext tersedia. `full_name` hanya diproyeksikan sebagai fallback ketika ciphertext null; kegagalan dekripsi menghasilkan error generik tanpa menyertakan PII/key.
- `ParticipantPaymentReminderService` kini memakai pola ciphertext-first yang sama saat menampilkan nama peserta untuk reminder H-7 sampai H-3; pembacaan PII tetap dicatat dalam AuditEvent.
- Pemeriksaan `intakeComplete` menerima ciphertext non-kosong untuk DOB, gender, dan kontak darurat, dengan fallback plaintext selama fase backfill. Tidak ada kolom plaintext yang dihapus atau dikosongkan, dan tidak ada backfill yang dijalankan pada database deployment.
- Unit test manifest dan reminder lulus (7 test) serta backend typecheck/lint/build lulus. PostgreSQL integration test lokal tidak dijalankan karena tidak tersedia `DATABASE_URL` yang teridentifikasi sebagai database test.
- Owner memilih opsi keyed search index untuk mempertahankan pencarian substring nama. Rancangan final menunggu persetujuan eksplisit Owner di SecuritySpecification §9.1.1; belum ada migration, tabel, token, index, atau implementasi pencarian baru. Rancangan menetapkan query minimum 3 Unicode code point, normalisasi NFKC/default case folding/whitespace, distinct character 3-gram HMAC, verifikasi kandidat melalui dekripsi, serta gerbang backfill, rotasi, restore, cutover, dan penghapusan plaintext.
- Sampai persetujuan itu diberikan, pencarian substring saat ini tetap berjalan, termasuk pencarian satu/dua karakter yang sudah tersedia. Kolom plaintext yang masih menjadi sumber pencarian tidak dikontrakkan atau dihapus, dan tidak ada penyimpanan plaintext baru.
- Cutover PII belum selesai: Booking Admin dan Participant workspace masih menggunakan `full_name` plaintext pada pencarian substring. Manifest dan reminder memakai ciphertext-first dengan fallback selama backfill; tidak ada penambahan penyimpanan plaintext.

### Verifikasi route audit pada HEAD e6814ede

- Booking masih tidak memiliki `GET /admin/bookings/{bookingId}` dan `GET /public/bookings/{bookingReference}/summary` pada controller; kontrak API masih meminta detail Admin yang tidak membuka PII peserta dan ringkasan publik yang hanya dapat diakses dengan `PublicBookingAccessGrant`.
- Controller Payment saat ini menyediakan payment attempts dan reconcile, tetapi belum menyediakan detail PaymentObligation, transactions list/detail, allocation read, atau allocation adjustment yang tercantum pada audit. Perubahan finansial memerlukan audit permission, ledger, idempotency, AuditEvent, dan concurrency sebelum implementasi.
- Scheduling controller belum menyediakan Departure cancel, cancellation event read, atau resolution decision. Expense controller belum menyediakan attachment proof upload/read.
- Payment Exception sudah memiliki proof upload intent completion dan GET proof. Refund Payout Exception juga memiliki upload completion dan GET proof; temuan route audit historis tersebut tidak lagi berlaku untuk keberadaan route.
- Finance Adjustment GET/POST dan Finance Reconciliation GET/POST/reverse tersedia pada controller. Keberadaan route belum membuktikan UI, integration test, atau lifecycle operasional telah matang.

### Temuan audit terkonfirmasi pada HEAD 1c07b16a

- `ParticipantPiiEncryptionService` memakai AES-256-GCM dan key version `v1/v2`, tetapi purpose yang tersedia baru `NIK`, `REGISTERED_ADDRESS`, `HEALTH_NOTES`, `WHATSAPP_RECIPIENT`, dan `PERMIT_CODE`.
- `bookers.full_name`, `bookers.email`, dan `bookers.phone` masih dibaca/disimpan sebagai plaintext pada alur checkout/summary; data peserta seperti `full_name`, tanggal lahir, dan sebagian kontak darurat juga belum seluruhnya terenkripsi.
- `ParticipantReadService` membaca `booking_participants.full_name` langsung ketika workspace meminta detail PII; jalur ini harus dialihkan ke layanan enkripsi/dekripsi yang terotorisasi sebelum kolom plaintext dihentikan.
- `AuditService` hanya menyaring properti berdasarkan nama key. Nilai string bebas tetap diteruskan, dan `event.reason` disimpan langsung; teks bebas dari modul cancellation, reschedule, refund, dan payment exception perlu dipetakan sebelum kontrak audit diperketat.
- Refund creation/decision menggunakan alasan bebas pada entitas bisnis dan/atau idempotency response, sehingga perbaikannya tidak cukup dilakukan hanya pada sanitizer AuditEvent.
- Status delivery WhatsApp masih memerlukan pemisahan bukti provider acceptance, sent, delivered, dan read serta penanganan callback race condition.
- Temuan di atas adalah hasil pembacaan source code. Kondisi database klien, data legacy aktual, object storage, dan ketersediaan key belum dapat dibuktikan dari repository.

### Audit lanjutan — consumer PII dan teks bebas

- `BookingReadService` (`admin-read.service.ts`) memilih `booker.full_name` langsung dan memakai `ILIKE` pada nama Booker untuk pencarian. Enkripsi nama akan mengubah kontrak pencarian; pencarian berdasarkan booking reference/product tetap tersedia, sedangkan pencarian nama perlu keputusan desain (misalnya HMAC tokenisasi terpisah) sebelum implementasi.
- `ParticipantReadService` (`participant-read.service.ts`) memilih `booking_participants.full_name` langsung dan memakai `ILIKE` nama ketika `includePii` aktif. Dekripsi harus tetap berada di jalur izin `participant.pii.read`; pencarian nama tidak boleh dilakukan dengan decrypt massal tanpa batas.
- `WhatsAppDeliveryWorker` masih mengambil `bookers.phone` plaintext untuk ringkasan Booker dan `booking_participants.full_name` plaintext untuk personalisasi konfirmasi. Perubahan schema harus mengalihkan keduanya ke layanan PII dengan tujuan yang berbeda.
- Refund creation menyimpan `reason` pada `refunds.reason`, memasukkannya ke idempotency request hash, dan mengembalikan/merekamnya pada audit. Refund decision menyimpan `decision_reason` serta memasukkan alasan ke response snapshot idempotency. Jangan menghapus alasan bisnis; desain perlu memisahkan catatan operasional dari AuditEvent dan menentukan apakah kolom bisnis tetap teks terbatas atau perlu proteksi tambahan.
- Reschedule menyimpan `body.reason` dan `specialApproval.approvalReason` pada tabel request, response snapshot, serta AuditEvent metadata/reason. Data tersebut harus dianggap teks bebas yang dapat mengandung PII.
- Finance reconciliation menyimpan `referenceNote` pada `reconciliation_records.reference_note` dan meneruskannya sebagai AuditEvent reason; reversal menyimpan `reason` dan `evidenceReference`. Validasi panjang tidak mencegah PII masuk.
- Payment exception dan refund payout exception menyimpan alasan/failure reason pada tabel operasional, mengembalikannya pada detail, dan meneruskannya ke AuditEvent. Perlu inventaris tiap kolom bisnis dan endpoint sebelum menetapkan sanitasi atau masking agar bukti operasional tidak hilang.
- AuditEvent sanitization harus memiliki kontrak eksplisit: metadata hanya data terstruktur yang diizinkan; reason dan legal-basis reference dibatasi serta tidak boleh memuat data pribadi; jangan melakukan regex redaction yang merusak bukti tanpa aturan dan pengujian.
- `Booker` juga direferensikan oleh `PrivateTripRequest`; seluruh consumer Private Trip dan alur request/offer perlu dipetakan sebelum kolom Booker plaintext dapat dihentikan. Audit jalur tersebut masih terbuka.
- Constraint checkout saat ini secara eksplisit mewajibkan Booker `email` dan `phone` plaintext serta peserta `emergency_contact_name`, `emergency_contact_relationship`, dan `emergency_contact_phone` plaintext. Migrasi harus mengubah CHECK dan deferred trigger secara atomik setelah backfill tervalidasi.
- Migration `20261226140000_booking_participant_phone_encryption` adalah contoh fail-fast yang harus dipertahankan. Jangan mengedit migrasi historis; buat migrasi baru dan prosedur backfill aplikasi yang sesuai dengan key instalasi.

## Penutupan Fase 0 — audit PII, audit trail, dan retensi (2026-12-30)

**Status:** audit source-level untuk ruang lingkup rancangan PII/retensi selesai. Fase 1 siap dimulai dengan prasyarat operasional yang dinyatakan di bawah. Tidak ada perubahan kode aplikasi, Prisma schema, atau migrasi database pada Fase 0.

### 1. Booker, Private Trip, dan checkout

- `Booker` adalah aggregate bersama yang direferensikan oleh `Booking` dan `PrivateTripRequest`; kolom `full_name`, `email`, dan `phone` masih plaintext pada Prisma schema. Perubahan enkripsi Booker harus tetap menjaga FK RESTRICT dan tidak menghapus row Booker.
- `PrivateTripRequest`/`PrivateTripOffer` memang ada sebagai model legacy, tetapi D9/D10 menyatakan request/offer, grant, close, dan acceptance legacy/deferred; bukan alur penerimaan Private Trip V1. Karena itu Fase 1 tidak boleh mengaktifkan endpoint atau workflow PrivateTripRequest/Offer. Skema Booker tetap harus kompatibel dengan relasi historis tersebut.
- Private Trip katalog publik V1 menggunakan alur checkout Booking/Departure yang sama dengan Open Trip; jangan menyamakan ini dengan PrivateTripRequest/Offer.
- Checkout V1 menyimpan nama peserta langsung di `booking_participants.full_name`, tanggal lahir di `date_of_birth`, nama/relasi/nomor kontak darurat plaintext, dan nomor peserta sudah memiliki ciphertext + HMAC + masked. NIK, alamat, kesehatan, dan kode pendakian sudah memiliki jalur ciphertext masing-masing.
- `BookingReadService` mencari nama Booker memakai `ILIKE` dan mengembalikan nama Booker; `ParticipantReadService` mencari nama peserta memakai `ILIKE` hanya ketika `includePii` aktif dan mengambil nama peserta/nomor ciphertext pada jalur izin. Fase 1 harus mempertahankan izin `participant.pii.read`, Owner MFA gate yang ada, dan pencarian nama tanpa decrypt massal. Jangan menambahkan HMAC pencarian nama sebelum threat model, normalisasi, dan kebutuhan pencarian disepakati.
- WhatsApp worker membaca nomor Booker plaintext dan nama peserta plaintext untuk pesan. Consumer ini harus dipindahkan ke layanan dekripsi terotorisasi dengan purpose berbeda, tanpa memasukkan plaintext ke Outbox.

### 2. Constraint, trigger, dan strategi migrasi

- `booking_participants_v1_required_fields_ck` serta deferred `enforce_v1_booking_checkout_completeness()` masih mensyaratkan Booker email/phone plaintext dan emergency-contact name/relationship/phone plaintext. Trigger versi terbaru juga memvalidasi intake v1/v2, participant count, ciphertext nomor peserta, dan alamat berdasarkan snapshot requirement.
- Migrasi `20261226140000_booking_participant_phone_encryption` dan `20261226130000_whatsapp_recipient_encryption` menggunakan fail-fast guard sebelum perubahan storage. Pola ini wajib dipertahankan untuk backfill baru.
- Fase 1 harus menambahkan ciphertext columns dan purpose-specific encryption dahulu; siapkan backfill aplikasi yang memakai key instalasi; verifikasi decryptability dan coverage; baru ubah CHECK/trigger agar mewajibkan ciphertext. Kolom plaintext tidak boleh dihapus pada fase expand/backfill. Drop kolom plaintext hanya setelah seluruh consumer, legacy policy, dan data preflight terbukti aman pada migrasi forward-only terpisah.
- Trigger checkout harus mempertahankan pembedaan intake version 0 legacy, intake v1/v2 aktif, dan state anonymized yang eksplisit. Tidak boleh menganggap NULL/empty sebagai anonymized secara implisit.

### 3. AuditEvent, alasan bisnis, dan idempotency

- Sanitizer AuditService melakukan penyaringan berdasarkan nama key; string bebas pada `reason`, `legalBasisReference`, dan nilai generik metadata masih dapat memuat PII. AuditEvent read service mengembalikan reason/metadata sesuai izin tanpa redaksi tambahan.
- Refund creation/decision menyimpan alasan pada data bisnis dan mengembalikan alasan dalam response/idempotency snapshot. Reschedule menyimpan reason dan special approval reason pada request, metadata audit, dan snapshot. Finance reconciliation menyimpan `referenceNote`/reason reversal dan meneruskannya ke audit. Payment exception dan refund payout exception menyimpan failure/resolution reason serta bukti terstruktur.
- Keputusan implementasi: jangan menghapus alasan bisnis yang merupakan bukti operasional. Pisahkan kolom bisnis dari AuditEvent; definisikan field allowlist, batas panjang, instruksi agar tidak memasukkan PII, dan perlakuan akses/retensi untuk catatan bebas. AuditEvent hanya menerima metadata terstruktur allowlist dan reason operasional yang tervalidasi; tidak ada raw PII.
- Checkout create path yang diperiksa menyimpan snapshot harga dari product/package/departure, bukan Booker/participant PII. Namun response snapshot pembayaran dapat membawa Snap Token; Snap Token perlu retensi/expiry terpisah dari financial reference yang wajib dipertahankan.
- Outbox pada jalur Booking/WhatsApp harus menyimpan referensi dan template context minimum, bukan nomor atau identitas plaintext. Worker mengambil recipient/identitas dari PII service saat pengiriman.

### 4. Retensi, anonymization, dan evidence

- BusinessRules menetapkan abandoned checkout tanpa pembayaran awal berhasil dibersihkan setelah 7 hari dari authoritative checkout-expiry atau terminal PaymentAttempt; cleanup ditunda bila ada payment UNKNOWN, unresolved exception, delayed success, atau provider status belum terverifikasi. Yang dibersihkan adalah PII, bukan Booking/Booker/Participant rows atau bukti transaksi.
- Peserta yang telah mengikuti perjalanan mengikuti retensi minimal 12 bulan kalender pascaperjalanan; bukan penghapusan otomatis tepat pada hari ke-12 bulan. Booking yang tidak pernah menjadi perjalanan memerlukan event awal retensi yang didefinisikan sebelum cleanup diaktifkan.
- D8 menetapkan generic Booking/Participant retention worker bukan V1. Pemeriksaan source tree/migration/runtime workload coordinator menemukan worker Media Cleanup dan worker operasional lain, tetapi tidak menemukan Booking/Participant abandoned-checkout cleanup worker atau migration khususnya.
- `RetentionAssignment`, `LegalHoldCase`, dan `RestrictedEvidenceRecord` adalah model generik. `RestrictedEvidenceRecord` memakai FK RESTRICT ke Participant/Booking dan storage key; evidence tidak boleh dihapus dengan menghapus parent row.
- Migrasi `20261212100000_m1a_sg001_ktp_cleanup` memeriksa nol row TemporaryRestrictedUpload dan nol KTP_FRONT RestrictedEvidence sebelum menghapus tabel upload sementara dan aturan KTP checkout. NUN V1 tidak mengunggah KTP. Ini hanya membuktikan preflight saat migrasi dijalankan, bukan kondisi database/object storage deployment saat ini. Bukti generik non-KTP tetap memerlukan lifecycle/retention sesuai kebijakan.
- Restore coordinator sudah mem-pause worker terdaftar termasuk Media Cleanup, H-3 forfeiture, dan WhatsApp Delivery. Worker Booking/Participant cleanup belum ada, sehingga bila kelak dibuat harus didaftarkan ke workload coordinator dan diuji pause/resume serta quarantine restore.

### 5. WhatsApp delivery dan keamanan

- Worker saat ini menandai respons provider sebagai `DELIVERED`; webhook belum membedakan seluruh status `SENT`, `DELIVERED`, dan `READ`, serta ada risiko callback datang sebelum provider reference tersimpan. Fase reliability terpisah harus membedakan ACCEPTED/SENT/DELIVERED/READ/FAILED dan menyelesaikan callback race tanpa duplicate send.
- Outbox processed dan delivery failed adalah dua fakta berbeda; kegagalan provider tidak boleh mengulang event secara otomatis tanpa idempotency/deduplication yang aman.
- Akses emergency-contact belum memiliki consumer operasional yang terkonfirmasi pada jalur yang diaudit. Enkripsi boleh dilakukan sebagai proteksi at-rest, tetapi akses penuh tidak dibuka sampai use case, permission, dan audit reason ditetapkan.
- Log, error, AuditEvent, idempotency snapshot, Outbox, provider display data, dan delivery persistence harus diuji sebagai permukaan salinan data; jangan menganggap enkripsi kolom utama otomatis melindungi semua salinan.

### 6. Batas bukti dan gerbang menuju Fase 1

- Audit ini adalah audit source-level pada branch remediation. Tidak ada akses langsung yang membuktikan row count, legacy ciphertext coverage, nilai data aktual, object storage inventory, backup, atau key availability pada instalasi/database klien.
- Sebelum migrasi yang memerlukan backfill dijalankan pada database target, operator wajib menjalankan read-only preflight untuk row count, plaintext presence, ciphertext coverage, key version/decryptability, FK/evidence, payment state, dan storage disposition. Preflight harus fail-closed dan menghasilkan laporan tanpa PII.
- Tidak ada perubahan D1–D10 yang dilakukan dalam penutupan audit ini. D4/D5/D6/D8/D9/D10 akan diselaraskan saat rancangan migrasi dan implementasi fase terkait sudah konkret; ImplementationProgress tetap satu-satunya tracker.
- PR #177 tetap OPEN/DRAFT dengan base `main`; `main` tidak diubah. Working tree lokal dan CI pada exact HEAD harus diverifikasi terpisah; pemeriksaan remote tidak membuktikan kondisi lokal atau kelulusan test.

### 7. Urutan Fase 1 yang disetujui secara teknis

1. Tambahkan purpose baru pada `ParticipantPiiEncryptionService` dengan AAD purpose-specific tanpa mengubah purpose lama.
2. Tambahkan ciphertext columns/versi untuk Booker dan data peserta yang masih plaintext; pertahankan plaintext columns sementara.
3. Buat backfill command aplikasi yang menggunakan key instalasi, dapat dijalankan ulang secara aman, melaporkan jumlah sukses/gagal tanpa mencetak PII, dan tidak mengubah plaintext.
4. Tambahkan read-only verification command untuk decryptability, purpose, key version, coverage, dan orphan/missing ciphertext.
5. Ubah checkout write path dan semua consumer (Admin read, participant read, WhatsApp, permit/operational consumer yang terbukti perlu) untuk menulis/membaca ciphertext dengan izin yang tepat.
6. Setelah seluruh consumer siap, buat migrasi fail-fast yang mengubah CHECK/deferred trigger dan menolak plaintext aktif; jangan drop kolom legacy pada migrasi yang sama.
7. Tambahkan test unit, integration, migration/preflight, permission, query/search, worker, concurrency, dan rollback-forward recovery. Drop plaintext hanya pada fase kontrak berikutnya setelah bukti deployment mendukung.

## Fase 1 — langkah 1–2: purpose enkripsi dan expand schema (2026-12-30)

**Status:** perubahan source dan migrasi expand telah dibuat pada branch remediation. Belum ada backfill, perubahan consumer, contract migration, atau klaim test lulus.

- `ParticipantPiiEncryptionService` sekarang mengenali purpose baru: `BOOKER_NAME`, `BOOKER_EMAIL`, `BOOKER_PHONE`, `PARTICIPANT_NAME`, `PARTICIPANT_DATE_OF_BIRTH`, `PARTICIPANT_GENDER`, `EMERGENCY_CONTACT_NAME`, `EMERGENCY_CONTACT_PHONE`, `EMERGENCY_CONTACT_RELATIONSHIP`, dan `PARTICIPANT_SPECIAL_NOTES`.
- Purpose lama (`NIK`, `REGISTERED_ADDRESS`, `HEALTH_NOTES`, `WHATSAPP_RECIPIENT`, `PERMIT_CODE`) dan AAD envelope tidak diubah. Test unit menambahkan round-trip, purpose isolation, dan kompatibilitas purpose lama untuk purpose baru.
- Prisma schema ditambah kolom ciphertext nullable pada `bookers` untuk nama/email/nomor dan pada `booking_participants` untuk nama/tanggal lahir/gender/kontak darurat/catatan khusus.
- Migrasi `20261230100000_booking_pii_encryption_expand` hanya menambahkan kolom nullable dan komentar purpose. Migrasi tidak mengisi data, tidak mengubah CHECK/deferred trigger, tidak menghapus kolom plaintext, dan tidak mengubah data historis.
- Tahap ini belum mengubah checkout write path maupun read/WhatsApp consumer. Aplikasi masih memakai plaintext sampai backfill dan consumer cutover diselesaikan; jangan menjalankan contract migration lebih dulu.
- Verifikasi yang masih wajib: exact-head CI, Prisma schema validation/generate, unit test, migrasi PostgreSQL pada schema kosong dan database representatif, serta audit constraint/trigger. Belum ada test yang dijalankan oleh assistant pada runtime repository.

## Fase 1 — langkah 3: checkout dual-write dan backfill aplikasi (2026-12-30)

**Status:** checkout baru mulai mengisi ciphertext untuk Booker dan field peserta yang sudah memiliki purpose. Backfill command sudah tersedia, tetapi belum dijalankan terhadap database mana pun dan belum diverifikasi pada PostgreSQL.

- `CreateBookingService` sekarang menulis plaintext legacy dan ciphertext purpose-bound secara atomik pada transaksi checkout yang sama. Data plaintext tetap dipertahankan sementara agar consumer Admin/WhatsApp yang belum dipindahkan tidak terputus.
- Booker baru mengenkripsi nama, email, dan nomor menggunakan purpose masing-masing. Peserta baru mengenkripsi nama, tanggal lahir, gender, nama/nomor/relasi kontak darurat; special notes tetap nullable karena DTO checkout V1 tidak menerima field tersebut.
- Command `booking:pii:backfill` menambah ciphertext untuk row historis yang belum memiliki ciphertext. Ia tidak menghapus/mengubah plaintext, memverifikasi ciphertext yang sudah ada terhadap plaintext sumber pada row yang diproses, menggunakan transaksi batch + row lock, dan melakukan pemeriksaan akhir terhadap coverage yang hilang.
- Output command hanya berupa jumlah row dan status, bukan nilai PII. Jika ciphertext tidak dapat didekripsi, purpose salah, nilai legacy kosong, atau mismatch, batch gagal tanpa mencetak nilai.
- Command backfill belum memiliki verification pass penuh untuk setiap ciphertext yang sudah lengkap; langkah berikutnya adalah command verify read-only yang mendekripsi seluruh ciphertext per purpose dan membandingkan dengan plaintext selama masa transisi.
- Belum dilakukan consumer cutover. Admin read, participant read, dan WhatsApp masih dapat membaca kolom plaintext. Jangan menjalankan contract migration atau menghapus plaintext sebelum consumer cutover, pencarian nama, constraint/trigger, dan verification report selesai.
- Belum ada klaim bahwa migration/command/typecheck/unit tests lulus. CI exact HEAD dan PostgreSQL integration wajib diperiksa setelah rangkaian source changes stabil.

## Fase 1 — langkah 4: verifikasi ciphertext dan koreksi permit checkout (2026-12-30)

- Command `booking:pii:verify` ditambahkan sebagai pemeriksaan read-only untuk seluruh Booker dan peserta. Command memeriksa coverage, dekripsi per purpose, dan kecocokan ciphertext dengan plaintext legacy saat keduanya tersedia. Hasil hanya agregat counter; nilai PII tidak dicetak. Command mengembalikan exit code gagal bila ada field hilang, gagal didekripsi, atau mismatch.
- Ditemukan dan diperbaiki ketidaksesuaian checkout permit code: setelah migration `20261226171000_permit_code_encryption_contract` menghapus kolom plaintext `hiking_booking_code`, checkout masih mencoba menulis kolom lama. Checkout sekarang menulis `hiking_booking_code_ciphertext` menggunakan purpose `PERMIT_CODE`, sesuai schema dan migration contract.
- Command backfill dan verify sudah memiliki script package masing-masing. Keduanya belum dijalankan karena assistant tidak memiliki koneksi ke database instalasi target.
- Perlu pengujian command pada PostgreSQL representatif, termasuk resume/re-run, row kosong/NULL, ciphertext rusak, ciphertext purpose salah, key version v1/v2, dan perubahan concurrent. Tidak boleh menganggap source commit sebagai bukti bahwa command sudah aman dijalankan pada production.
- Consumer Admin/WhatsApp dan pencarian nama belum dipindahkan ke ciphertext. Plaintext masih dipertahankan untuk kompatibilitas; tahap contract/drop plaintext belum dimulai.

## Fase 1 — langkah 5: consumer cutover bertahap (2026-12-30)

- `BookingReadService` mengambil ciphertext nama Booker dan mendekripsinya hanya untuk field nama yang memang sudah ditampilkan oleh endpoint dengan permission `booking.read`. Search masih menggunakan kolom plaintext legacy selama transisi; group query memasukkan kolom ciphertext agar agregasi PostgreSQL tetap valid.
- `ParticipantReadService` hanya mengambil dan mendekripsi nama peserta dari ciphertext pada jalur `includePii` yang telah melewati permission `participant.pii.read`; jalur daftar operasional tanpa izin PII tetap tidak mengambil nama/kontak.
- `WhatsAppDeliveryWorker` mendekripsi nama peserta dengan purpose `PARTICIPANT_NAME` untuk template konfirmasi dan nomor Booker dengan purpose `BOOKER_PHONE` untuk ringkasan booking. Recipient peserta tetap memakai `WHATSAPP_RECIPIENT` ciphertext yang sudah ada. Outbox payload tidak ditambah plaintext.
- Test unit diperbarui untuk constructor dependency baru dan ditambah assertion purpose pada pembacaan nama peserta, nama Booker, serta nomor Booker/peserta pada jalur WhatsApp. Test belum dijalankan pada runtime repository.
- Emergency contact dan special notes belum memiliki consumer full-value yang disetujui; ciphertext disiapkan dan backfill dapat melindunginya at-rest, tetapi tidak ada jalur dekripsi umum yang dibuka.
- Pencarian nama Admin masih membaca kolom plaintext sementara. Menghapus plaintext akan mengubah kemampuan pencarian substring; tidak ada blind-index/token search yang ditambahkan tanpa threat model dan keputusan eksplisit. Pertahankan kolom plaintext sampai strategi pencarian/retensi disepakati dan seluruh consumer terpetakan.
- Tidak ada kolom plaintext yang dihapus atau dinull-kan oleh perubahan fase ini. Contract migration tetap ditahan sampai verification penuh, preflight database target, dan keputusan pencarian nama selesai.

## Fase 1 — langkah 6: consumer cutover dan sinkronisasi D8–D10 (2026-12-30)

- BookingRead, ParticipantRead, dan WhatsApp worker sekarang membaca ciphertext untuk field Booker/participant yang memang sudah mereka konsumsi. Decryption memakai purpose spesifik dan jalur permission existing; fallback plaintext hanya untuk row legacy selama masa transisi.
- Test unit diperbarui untuk dependency injection dan mencakup dekripsi nama Booker, nama peserta pada Participants workspace, nama peserta pada template WhatsApp, serta nomor Booker pada ringkasan WhatsApp. Source test telah ditulis; belum ada bukti eksekusi.
- D8 `SecuritySpecification.md` §9.1 diperbarui untuk daftar purpose AAD lengkap, field scope, fail-closed behavior, expand/backfill/verify/consumer-cutover/contract, dan larangan plaintext removal sebelum seluruh gerbang selesai.
- D9 `RuntimeOperations.md` ditambah prosedur upgrade bertahap untuk migration expand, command `booking:pii:backfill`, command read-only `booking:pii:verify`, dan larangan contract/drop sebelum preflight, consumer, search, key recovery, serta backup/restore siap.
- D10 `TestingAndRelease.md` ditambah acceptance matrix purpose isolation, dual-write, backfill concurrency/re-run, verify, authorization, WhatsApp, legacy search, logging, migration compatibility, dan restore/rotation.
- Pencarian substring nama masih menggunakan kolom plaintext; ini disengaja selama transisi. Tidak ada blind index baru atau penghapusan plaintext yang dilakukan. Emergency contact/special notes belum memiliki consumer decryption.
- Checkout permit code sekarang menulis ciphertext sesuai kolom hasil migration contract. Temuan mismatch source/schema/migration ditutup pada jalur checkout tersebut.
- **Fase 1 belum selesai:** command backfill/verify belum dieksekusi, exact-head CI belum tersedia, dan PostgreSQL integration/migration/catalog tests belum dijalankan. Tidak ada klaim database target telah dimigrasikan atau data historis telah terenkripsi.
- PR #177 tetap OPEN/DRAFT dan base `main`; `main` tidak diubah. Semua perubahan fase ini berada pada branch remediation.

## Urutan kerja aktif

1. Baseline Git dan CI diverifikasi; tidak ada merge dari `main`.
2. Audit dan sinkronisasi D1–D10 terhadap tree terbaru masih harus dilakukan per dokumen, tanpa mengubah keputusan bisnis yang telah disetujui.
3. Audit modul dilanjutkan satu unit pada satu waktu. Status “matang” dari catatan terdahulu perlu bukti terbaru sebelum dipakai sebagai klaim readiness.

## Riwayat implementasi terperinci

Riwayat berikut dipertahankan, tidak diringkas atau dihapus. Gunakan snapshot di atas untuk status terkini dan bagian kronologis ini untuk konteks keputusan serta bukti terdahulu.

<details>
<summary>Buka riwayat kronologis</summary>

### 9.127 — Koreksi kontrak props foto untuk sumber media CMS

- CI #4350 (run ID `51053563113`) pada exact commit `c7244ae67521e221ecba2808b8f33446a35b58f7` berhasil menjalankan migrasi, seluruh PostgreSQL 18.7 schema/behavior assertions, lint, serta build API/database; gagal hanya pada pemeriksaan tipe saat build web.
- Penyebab terukur: varian props CMS pada ABOUT hanya menyediakan `src`, `alt`, dan `caption`, sedangkan `EditorialPhotoProps` masih mewajibkan metadata atribusi foto bawaan (`photographer`, `photoHref`, `source`, `sourceHref`). Komponen tidak menggunakan metadata tersebut untuk render.
- Metadata atribusi yang tidak digunakan pada komponen dijadikan opsional. Ini mempertahankan pemanggil lama yang memasok atribusi dan memungkinkan media CMS memakai metadata caption/alt dari backend tanpa mengarang atribusi.
- Exact-head CI setelah koreksi tetap wajib; belum ada klaim build/typecheck/test lulus.

### 9.128 — Pengelolaan dan publikasi Galeri CMS

- CI #4351 (run ID `51054813057`) pada exact commit `f5a06d4ff361e76aea174bb722a27ac853494304` SUCCESS.
- Kontrak backend yang tersedia mendukung asosiasi banyak media `GALLERY_IMAGE` pada revisi Page, menyimpan `sortOrder`, `altText`, dan `caption`, serta memproyeksikan hanya media publik yang lolos pemeriksaan delivery pada endpoint published page. Tidak diperlukan endpoint atau template baru.
- Workspace CMS halaman HOME kini dapat memilih beberapa aset CLEAN untuk Gallery, mengatur urutan dan metadata alt/caption, menghapus pilihan, lalu menyimpan semuanya sebagai asosiasi revisi draft. Asosiasi role lain tetap dipertahankan; validasi/publikasi tetap melalui lifecycle CMS dan backend.
- Halaman publik `/gallery` membaca daftar `GALLERY_IMAGE` dari revisi HOME yang telah diterbitkan. Hanya URL yang dikembalikan endpoint publik digunakan; media privat/revoked yang tidak lolos delivery tidak ditampilkan. Galeri editorial bawaan tetap menjadi fallback bila belum ada foto CMS yang tersedia.
- Perubahan ini tidak menambah template CMS, tidak mengubah D1–D10, dan tidak mengubah lifecycle Draft → validasi → Publish.
- Exact-head CI untuk commit implementasi ini masih wajib.

### 9.129 — Koreksi lint integrasi Gallery

- CI #4352 (run ID `51063404247`) pada exact commit `820e56a524cf300bd175841bda89beaa35b7a537` gagal pada `Lint all Rush projects`; ESLint melaporkan variabel `index` tidak digunakan pada daftar metadata asosiasi Gallery di `cms-landing-page-editor.tsx`.
- Variabel tidak terpakai dihapus. Input `sortOrder` juga dinormalisasi menjadi integer non-negatif di browser agar sesuai dengan DTO backend (`IsInt`, `Min(0)`); validasi backend tetap otoritatif.
- Perbaikan dan exact-head CI berikutnya masih wajib.

### 9.130 — Workspace source Gallery Admin

- Pemeriksaan kontrak D1–D10 pada `main` menegaskan GalleryAlbum/GalleryItem adalah source/editing records tanpa publication owner mandiri; galeri publik hanya boleh dirender dari Page/SiteConfiguration/TravelProduct snapshot yang telah diterbitkan.
- Ditambahkan workspace Admin `/dashboard/gallery` dengan permission `cms.gallery.read`; create album memakai `POST /admin/cms/galleries` dan penggantian item/urutan/caption memakai `PUT /admin/cms/galleries/{albumId}/items`, keduanya dengan Idempotency-Key. Media yang dapat dipilih dibatasi pada aset CMS CLEAN dari Media Library; backend tetap memvalidasi purpose, scan, dan deletion latch.
- UI secara eksplisit menyatakan album sumber tidak otomatis tampil publik. Publikasi tetap melalui asosiasi media pada revisi Page dan lifecycle Draft → validasi → Publish; halaman `/gallery` membaca hanya media GALLERY_IMAGE yang diproyeksikan oleh published HOME Page.
- Tidak ada endpoint publik baru, tidak ada publikasi mandiri GalleryAlbum, dan tidak ada perubahan D1–D10.
- CI exact-head untuk workspace Gallery masih wajib.

### 9.131 — Penghubung album sumber ke draft HOME dan hasil CI Gallery

- CI #4354 (run ID `51064332506`) pada exact commit `fb42c9c63ca6adb4a6d0e19ab95002e46056f233` SUCCESS; lint, build API/database/web, typecheck, dan seluruh test workspace berhasil.
- Editor HOME kini dapat menyalin item dari GalleryAlbum sumber ke asosiasi `GALLERY_IMAGE` pada draft Page. Operasi hanya menyalin referensi media, sortOrder, dan caption; album sumber tidak diubah. Owner/Admin dapat melengkapi alt text pada asosiasi Page sebelum menyimpan draft.
- Halaman publik `/gallery` memakai fallback editorial hanya saat sumber CMS tidak dapat dijangkau. Jika published HOME tersedia tetapi tidak memiliki media `GALLERY_IMAGE`, halaman menampilkan empty state dan tidak menampilkan placeholder statis yang dapat mengabaikan keputusan Owner.
- Exact-head CI setelah penghubung album ini masih wajib.

### 9.132 — Fallback galeri menghormati Page HOME yang belum terbit

- Penanganan HTTP 404 dari `GET /public/pages/home` dibedakan dari kegagalan koneksi/API. Jika HOME belum memiliki published revision, `/gallery` menampilkan empty state dan tidak mengganti konten yang belum diterbitkan dengan gambar statis.
- Fallback editorial bawaan hanya dipakai saat sumber CMS tidak dapat dijangkau karena kegagalan non-404, sebagai fallback runtime yang sudah ada.
- Exact-head CI untuk koreksi ini masih wajib.

### 9.134 — Validasi integrasi published Gallery

- CI #4356 (run ID `51065270854`) pada exact commit `9ebe691d2b58bd8bc7cb91d25c4800ed3039a944` SUCCESS; lint, build, typecheck, migrasi/assertion PostgreSQL 18.7, dan test seluruh workspace berhasil.
- Koreksi 404 Gallery serta penghubung album sumber ke Page draft tervalidasi pada exact head tersebut.
- Implementasi Navigation pada §9.133 menunggu exact-head CI tersendiri.

### 9.135 — SiteConfiguration: logo dan tautan kebijakan Footer

- CI #4357 (run ID `51065951143`) pada exact commit `59e6d73ccceffc7f87060eb273daf5d45780bc74` SUCCESS; lint, build, typecheck, dan test workspace berhasil.
- Workspace Navigation menyediakan pengelolaan Header/Footer flat melalui API source. Refetch tidak lagi terjadi setiap kali tab Header/Footer diganti.
- Editor SiteConfiguration kini mengelola asosiasi `BRAND_LOGO` melalui Media Library CMS dengan alt text wajib, serta label dan slug untuk Kebijakan Privasi, Syarat & Ketentuan, dan Refund. Save draft mengirim asosiasi media eksplisit; penghapusan logo memakai daftar asosiasi kosong. Preview/publish tetap memakai lifecycle SiteConfiguration dan gate media backend.
- Exact-head CI untuk perubahan SiteConfiguration ini masih wajib.

### 9.136 — Preview visual berbasis snapshot Page

- CI #4358 (run ID `51066796151`) pada exact commit `9a2be15b140aa7c70cbdecea5d48a2b8a170f6cb` SUCCESS; lint, build, typecheck, migrasi/assertion PostgreSQL 18.7, dan test seluruh workspace berhasil.
- Tombol validasi Page kini memakai payload snapshot yang dikembalikan endpoint preview backend untuk merender panel preview editorial draft: judul, intro, story, slug, template, serta daftar asosiasi media beserta alt text/caption dan status delivery yang diketahui.
- Tidak ada URL/binary media privat yang dibuat atau diambil oleh frontend. Preview menjelaskan bahwa gambar direpresentasikan sebagai metadata karena endpoint backend belum menyediakan private preview URL. Publikasi tetap hanya aktif untuk revision ID yang sama dengan hasil preview.
- Perubahan ini memperbaiki review konten sebelum publish tanpa menambah endpoint media atau memperluas akses file privat.
- Exact-head CI setelah preview visual Page masih wajib.

### 9.138 — Validasi Team Directory Admin workspace

- CI #4359 (run ID `51067720301`) pada exact commit `3cf6e00ee9c3bdf48c1348fcebfb21fe70d8bc8e` SUCCESS; seluruh lint, build, typecheck, PostgreSQL 18.7 schema/behavior assertions, dan test workspace berhasil.
- Workspace Team Directory menggunakan permission serta lifecycle endpoint yang sudah tersedia. Nilai specialties/credentials dan angka editorial divalidasi lebih awal di UI, tetapi backend tetap menjadi otoritas final.
- Reorder memuat seluruh profil hingga batas 200 dan memakai expectedVersions; setelah reorder, detail/version profil terpilih dimuat ulang agar archive tidak memakai version stale.
- Exact-head CI setelah workspace Team Directory tetap wajib.

### 9.139 — Koreksi nullability Team Directory preview

- CI #4361 (run ID `51069892628`) pada exact commit `e7c452fba17d5ce174b3b2def3b8088b0b7e6978` gagal hanya pada TypeScript build web: field statistik TeamMemberContent opsional, sehingga pemeriksaan `!== null` belum mempersempit tipe `undefined` sebelum `toFixed`.
- Render preview kini memakai pemeriksaan `typeof === 'number'` untuk experienceStartYear, tripCount, ratingValue, dan reviewCount. Ini menjaga field yang tidak diisi tetap tersembunyi dan menghindari asumsi nilai.
- Exact-head CI setelah koreksi masih wajib.

### 9.140 — Koreksi envelope pagination Team Directory

- Kontrak controller Admin mengembalikan `data: { page, pageSize, total, items }`, bukan `data[] + meta.totalItems`. Workspace kini membaca envelope yang sesuai, memuat maksimal dua halaman (200 profil), dan hanya mengaktifkan reorder ketika total tidak melebihi batas backend 200.
- Repository publik Team Directory memuat seluruh halaman sesuai `meta.totalPages`, agar pagination/filter frontend tidak kehilangan profil setelah 100 item.
- Kode error MFA ditangani sebelum status 403 generik agar pesan step-up akurat.
- Exact-head CI setelah koreksi envelope masih wajib.

### 9.141 — Penegasan kontrak pagination Admin Team

- Re-inspeksi controller `TeamMemberProfileAdminController.list` menunjukkan endpoint membungkus `result.items` sebagai `data[]` dan metadata `meta.totalItems/totalPages`. Workspace Admin memakai kontrak controller tersebut; service internal `{page,pageSize,total,items}` tidak diekspos langsung.
- Koreksi envelope internal yang tidak sesuai dibatalkan. Public Team repository tetap memakai kontrak publik `data[] + meta` yang sama dan mengambil seluruh halaman.
- Exact-head CI untuk Team Directory masih wajib.

### 9.143 — Halaman publik Team Directory memakai Page terbit

- Route `/team` kini mewajibkan published Page `team` bertemplate `TEAM_DIRECTORY` saat API mode; jika halaman belum diterbitkan atau template tidak sesuai, route mengembalikan 404, bukan fallback konten statis.
- Hero/title/intro dan teamSummary dibaca dari published Page. Daftar profil hanya mengambil TeamMemberProfile ACTIVE melalui repository publik.
- Filter kategori hanya menampilkan kategori dengan profil aktif; direktori memiliki pagination 12 item per halaman dan repository memuat semua halaman API.
- Konten statis di route `/team` yang menduplikasi judul CMS dan daftar role telah dihapus. Detail profil tidak lagi menyebut bahasa atau kredensial sebagai “terverifikasi” ketika sistem hanya menyimpan klaim editorial.
- Exact-head CI setelah perubahan publik Team Directory masih wajib.

### 9.144 — Test provisioning TEAM_DIRECTORY

- Test `CmsStarterProvisioningService` diperbarui untuk mengunci keberadaan slug `team` bertemplate `TEAM_DIRECTORY` pada provisioning instalasi baru; jumlah insert transaction bertambah satu sesuai page starter baru.
- Perilaku instalasi yang sudah memiliki PRIMARY tetap no-op dan tidak melakukan repair/overwrite; pembuatan halaman untuk instalasi lama dilakukan eksplisit melalui CMS Page editor.
- Exact-head CI setelah penambahan assertion provisioning masih wajib.

### 9.145 — Koreksi projection list TeamMemberProfile Admin

- `listAdmin` controller memproyeksikan `draft` dan `published` sebagai ContentSnapshot lengkap, sedangkan `getAdmin` memproyeksikan `revision.content` sebagai konten langsung. Tipe list Admin dan label profil kini membaca `draft.content.displayName` / `published.content.displayName`.
- Ini mencegah UI mengasumsikan bentuk payload detail pada endpoint list.
- Exact-head CI masih wajib.

### 9.146 — Peta modul V1 dan urutan penyelesaian lintas domain

Status ini adalah inventaris pekerjaan pada branch PR #177, bukan pernyataan bahwa modul sudah selesai/siap produksi. Label sudah dikerjakan berarti implementasi/fondasi telah disentuh dan tetap memerlukan verifikasi acceptance sesuai D10.

| Domain/modul D1–D10                                                                  | Status pekerjaan saat ini                                                                                                                                                                                          | Pekerjaan tersisa / gerbang penyelesaian                                                                                                                                                                            |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity, Login, Session, MFA, Staff Directory, RBAC per akun                        | Fondasi Identity dan kontrol akses telah ada; keputusan Owner tentang grant per-user dan delegasi Admin telah dimasukkan ke kontrak                                                                                | Audit matriks izin per route/action, bootstrap Owner, invitation/lifecycle staf, revoke session, step-up, denial tests PostgreSQL, dan acceptance end-to-end                                                        |
| Audit Log                                                                            | Fondasi AuditEvent dan pencatatan lintas modul telah ada; kontrak immutable, redaction, serta akses baca dibakukan                                                                                                 | Pastikan seluruh aksi sensitif menghasilkan event, permission read sesuai grant, filter/detail UI, integrity/append-only tests, dan audit coverage                                                                  |
| CMS Page, SiteConfiguration, Header/Footer Navigation, FAQ, Gallery, SEO, Media      | Sudah dikerjakan: editor Page HOME/ABOUT/CONTACT, asosiasi media, public rendering, Media Library, approval delivery, Gallery source-to-Page, Navigation flat, SiteConfiguration logo/policy, dan snapshot preview | Lengkapi template/field V1 yang tersisa, SEO metadata/OG image, FAQ UI/public acceptance, media revoke/cache invalidation, browser E2E, serta review Owner/Admin                                                    |
| Team Directory dan profil kru publik                                                 | Workspace Admin, lifecycle revision, media privat preview, halaman publik /team, detail, pagination, serta starter Page TEAM_DIRECTORY sudah dikerjakan                                                            | Exact-head CI, browser E2E seluruh lifecycle, authorization matrix, cache invalidation, dan uji kebocoran data/media                                                                                                |
| Catalog / Destination / TravelProduct                                                | Fondasi Admin source, create/edit draft, revision coordinator, snapshot registry/builder, public projection, dan media revision telah dikerjakan                                                                   | Audit kelengkapan field terhadap D1/D5, validasi publish/unpublish/ON-OFF, public listing/detail/filter, optimistic concurrency, media pinning, serta acceptance katalog                                            |
| Pricing, Packages, inclusions/exclusions, Add-on, Meeting Point                      | API dan workspace Pricing/Trip telah disentuh; kontrak paket, unit harga Add-on, dan Meeting Point tersedia di dokumen induk                                                                                       | Buktikan seluruh komponen harga dari snapshot, aturan unit/quantity Add-on, eligibility Meeting Point, inclusions/exclusions sesuai keputusan kanonis, serta kalkulasi konsisten tanpa frontend-authoritative price |
| Itinerary                                                                            | API/editor itinerary dan test service telah disentuh                                                                                                                                                               | Validasi urutan hari/item, revision binding, preview/publish, konsumsi public detail, serta acceptance perubahan itinerary tanpa mengubah Booking yang sudah terjadi                                                |
| Scheduling, Departure, Capacity, Trip availability                                   | API Admin/Public, workspace Departure, capacity allocation, meeting-point assignment, dan integration tests telah disentuh                                                                                         | Audit state transition, kapasitas/locking/concurrency, Trip ON/OFF terpisah dari publish, public availability, cancellation/reschedule interactions, dan browser E2E                                                |
| Booking / Checkout Open Trip                                                         | Checkout context, DTO, controller/service, serta test telah disentuh                                                                                                                                               | Selesaikan alur Booker/peserta/NIK, eligibility dan harga snapshot server-side, hold/expiry kapasitas, idempotency, race/concurrency, status booking, dan acceptance checkout publik                                |
| Payment / Midtrans                                                                   | PaymentObligation/PaymentAttempt, layanan kewajiban, dan test telah disentuh                                                                                                                                       | Buktikan DP 50% atau FULL 100%, order reference unik, Snap initiation, signature/status/amount webhook verification, idempotent callback, balance, expiry H-3, dan rekonsiliasi                                     |
| Cancellation, Refund, Payment/Refund Exceptions                                      | Refund/payout exception dan payment exception services/media proof telah disentuh                                                                                                                                  | Acceptance refund policy H-14+/H-13..H-7/H-6..H-0, partial group cancellation, payout attempts, proof access, immutable snapshots, race handling, dan reconciliation                                                |
| Operations: Manifest, TripExecution/checklist, CrewProfile/Roster, Departure History | Fondasi crew, roster, manifest/history/checklist sudah ada di branch/kontrak                                                                                                                                       | Lengkapi alur operasional PRE_TRIP/ON_TRIP/POST_TRIP, assignment kru, checklist, manifest, immutable history, restricted evidence, dan acceptance lintas Booking/Departure                                          |
| Finance: Expense, FinanceAdjustment, Reconciliation, reports                         | Expense read/create dan FinanceAdjustment/reconciliation foundations telah disentuh; workspace Finance mulai tersedia                                                                                              | Lengkapi siklus Expense (create/void/attachment), adjustment dengan reason/approval sesuai kontrak, reconciliation sumber dana, ringkasan/laporan/export yang memang masuk V1, audit/RBAC, dan acceptance           |
| Outbox, Notifications, Audit delivery                                                | Fondasi Outbox/notification delivery dan retry telah ada                                                                                                                                                           | Uji transactional outbox, template/channel, retry/backoff, deduplication, operational visibility sesuai kontrak, serta skenario Booking/Payment/Refund                                                              |
| Runtime, deployment, backup/restore, observability                                   | Kontrak D9 tersedia dan sebagian runtime controls sudah ada                                                                                                                                                        | Validasi konfigurasi pemasangan per klien, secrets/provider readiness, backup terpisah, restore drill, health/monitoring, scanner/media workers, security headers/proxy, dan go-live checklist                      |
| Cross-domain acceptance dan release                                                  | CI workspace berjalan pada setiap exact head; PostgreSQL 18.7 dan workspace lint/build/typecheck/test digunakan                                                                                                    | Lengkapi browser E2E kritis, test concurrency lintas domain, test RBAC denial, data seeding, operational runbook, UAT Owner, serta seluruh acceptance D10 sebelum PR ready/merge                                    |

#### Urutan tahap berikutnya

1. **Gerbang validasi branch saat ini:** selesaikan CI exact head dan perbaiki hanya temuan yang terbukti. Saat catatan ini ditulis, CI #4367 (run ID 51072958274) masih berjalan pada Build web application; jangan klaim lulus sebelum selesai.
2. **Catalog + Pricing + Itinerary:** tutup gap snapshot/registry, media revision, publish lifecycle, paket, Add-on, Meeting Point, inclusions/exclusions, dan public projection.
3. **Scheduling + Departure + Capacity:** selesaikan availability dan locking/concurrency, kemudian pastikan public availability konsisten dengan Trip operational ON/OFF.
4. **Booking + Payment:** selesaikan Open Trip checkout dan immutable financial snapshot, lalu Midtrans DP/FULL, webhook, expiry H-3, dan rekonsiliasi pembayaran.
5. **Cancellation + Refund + Finance:** tutup cancellation/reschedule, refund/payout exception, Expense, FinanceAdjustment, reconciliation, serta laporan V1.
6. **Operations:** integrasikan manifest, TripExecution/checklist, CrewProfile/Roster, dan Departure History dengan Booking/Departure.
7. **Identity/RBAC + Audit + CMS hardening:** audit permission per akun, audit coverage, cache invalidation, media security, dan seluruh alur Owner/Admin.
8. **Release acceptance:** browser E2E, concurrency/security PostgreSQL tests, backup/restore drill, UAT Owner, dan checklist go-live D10.

Modul dapat dikerjakan paralel hanya bila dependency kontrak dan ownership datanya sudah tersedia. Booking/Payment/Refund tidak boleh dianggap selesai secara terpisah dari Scheduling, immutable snapshot, dan Finance. PR #177 tetap OPEN/DRAFT; main tidak diubah. Setiap pekerjaan berikutnya wajib menambahkan bukti/temuan dan status ke dokumen tracker ini.

### 9.146 — Perbaikan compile Page editor setelah penambahan Team Directory

- CI #4367 (run ID `51072958274`) pada exact commit `6817560e1ebb2f6a85fc2b6480a263d34609d707` gagal pada TypeScript web build. Variabel `summary` dipakai ulang untuk page summary dan teamSummary di closure `loadPage`, memicu inferensi circular pada variabel hasil `apiRequest`.
- Variabel kini dibedakan menjadi `pageSummary`, `pageResult`, dan `teamSummarySnapshot`, dengan anotasi eksplisit envelope API.
- Tombol tambah/hapus bagian kebijakan juga menginvalidasi preview revision agar perubahan konten melalui tombol tidak mempertahankan gate Publish yang sudah stale.
- Exact-head CI setelah koreksi masih wajib.

### 9.147 — Koreksi jumlah operasi provisioning TEAM_DIRECTORY

- CI #4369 (run ID `51073906114`) pada exact commit `75fdc1bc08684a1b0db91d2e0f3cf3df9da8a247` lulus lint, build, typecheck, dan seluruh assertion PostgreSQL 18.7; test API gagal hanya pada ekspektasi jumlah panggilan `tx.$executeRaw`.
- Test aktual mencatat 46 operasi transaksi setelah penambahan TEAM_DIRECTORY (ekspektasi sebelumnya 44); assertion diselaraskan ke jumlah aktual. Assertion page slug, FAQ count, audit, dan satu transaksi tetap dipertahankan.
- Exact-head CI setelah koreksi angka test masih wajib.

### 9.148 — Validasi Team Directory dan preview visual SiteConfiguration

- CI #4370 (run ID `51074673729`) pada exact commit `67ff1ea3d4e85da46dfc2cd86a610ccb008e7d74` SUCCESS; PostgreSQL 18.7 assertions, lint, build API/database/web, typecheck, dan seluruh test workspace lulus.
- SiteConfiguration preview kini merender panel visual lokal Header/Footer berdasarkan field draft dan navigation snapshot yang benar-benar tersimpan pada current draft: brand, logo placeholder, header navigation, CTA, footer description/address/navigation/policy links, contact, dan social.
- Preview hanya muncul untuk revision ID yang berhasil divalidasi. Perubahan field membatalkan preview; perubahan source Navigation mengharuskan simpan ulang SiteConfiguration draft agar snapshot ikut diperbarui.
- Binary logo draft tidak diambil atau dibuat URL-nya. UI hanya menampilkan placeholder/metadata; backend tetap memutuskan kesiapan public delivery.
- Exact-head CI untuk panel preview SiteConfiguration masih wajib.

### 9.152 — Scope Gallery editor to canonical Page

- Kondisi render Gallery editor dipersempit secara eksplisit ke template HOME dengan slug `gallery`; halaman HOME utama tidak lagi menawarkan album yang tidak diproyeksikan ke route /gallery.
- Exact-head CI masih wajib.

### 9.153 — Koreksi lint halaman publik Gallery

- CI #4372 (run ID `51077626689`) pada exact commit `b6afca01516298634aa91f5c87226a1359ebd3a1` gagal pada `rush lint` hanya karena tipe lokal `GalleryDisplayPhoto` dideklarasikan tetapi tidak digunakan di `apps/web/src/app/(public)/gallery/page.tsx`. API dan database lint lulus; migrasi dan seluruh assertion PostgreSQL 18.7 juga lulus. Build web, typecheck, dan test dilewati karena lint gagal.
- Tipe yang tidak dipakai dihapus. Bentuk item galeri tetap diinferensikan dari data CMS/fallback yang sudah digunakan komponen; tidak ada aturan lint yang dinonaktifkan dan tidak ada perubahan perilaku publik.
- Perbaikan ini menjaga kontrak D7: halaman Gallery tetap mengonsumsi media HOME yang dipublikasikan dan menampilkan state kosong bila tidak ada foto yang diterbitkan.
- Exact-head CI setelah koreksi wajib dijalankan dan diperiksa sebelum melanjutkan klaim validasi.

### 9.154 — Alur Review Trip frontend: preview revision dan konfirmasi eksplisit

- CI #4373 (run ID `51091410032`) pada exact commit `082f392cce1465cbe7d18426bf72c1d08ee50bee` SUCCESS; seluruh job workspace selesai tanpa failed steps.
- Audit D7 menemukan UI sebelumnya memungkinkan Review langsung dari editor tanpa membuka pratinjau, serta tombol Publish masih aktif ketika form memiliki perubahan yang belum disimpan.
- Workspace Trip kini mensyaratkan draft tersimpan sebelum Preview/Review/Publish; perubahan form membatalkan preview lokal. Aksi `Review & Periksa` memuat preview untuk revision draft aktif, menampilkan seluruh bagian snapshot yang tersedia (destinasi, kategori, paket/tier, inclusions/exclusions, Meeting Point, Add-on, itinerary, fasilitas, persyaratan, keselamatan, dan asosiasi media), lalu meminta konfirmasi eksplisit sebelum memanggil endpoint Review. Konfirmasi terikat pada revision ID yang sedang ditampilkan. Publish dinonaktifkan bila draft belum disimpan atau belum direview. Idempotency-Key Review dipertahankan untuk retry pada revision yang sama setelah kegagalan jaringan.
- Batasan yang masih terbuka dan tidak boleh dianggap selesai: gambar media draft belum dirender dalam Review karena endpoint preview saat ini hanya mengembalikan metadata association, bukan private preview delivery; komposisi ini juga belum menggunakan shared renderer yang identik dengan halaman detail publik. D7 mensyaratkan parity komponen/layout/media; pekerjaan tersebut tetap menjadi gap frontend/media berikutnya. Tidak ada asset privat yang diekspos melalui URL publik.
- Tidak ada perubahan D1–D10; implementasi mengikuti kontrak yang telah ada. PR #177 tetap OPEN/DRAFT; main tidak diubah. Exact-head CI setelah perubahan ini wajib diperiksa.

### 9.155 — Pemeriksaan struktur JSX sebelum CI Review Trip

- Pemeriksaan statis setelah commit `58c3b9d13edb4482876e26e8cc4bc4464c46cf4d` menemukan satu penutup wrapper JSX berlebih pada form workspace Trip; dikoreksi sebelum menganggap hasil CI commit tersebut sebagai bukti. Key daftar media juga dibuat unik per asset dan usage role.
- Tidak ada perubahan perilaku bisnis atau kontrak API. CI exact-head untuk koreksi ini menjadi bukti validasi yang dipakai.

### 9.156 — Integrasi frontend Pricing untuk paket dan tier

- CI #4375 (run ID 51094412615) pada exact commit dfa7a0b8ba2c2ec65c7eac14c9444f345c596475 SUCCESS; PostgreSQL 18.7 assertions, lint, build API/database/web, typecheck, dan test workspace lulus.
- Audit D4/D2 mengonfirmasi bahwa PricePackage wajib memiliki minimal satu tier peserta. Tier awal sudah dibuat otomatis oleh trigger database price_packages_create_default_tier pada migration 20261220120000_catalog_tier_checkout_eligibility; service tidak perlu menambah insert tier kedua. Upaya insert manual sementara dibatalkan setelah CI #4378 mengungkap konflik overlap.
- Halaman /dashboard/packages pada mode API diarahkan ke workspace backend untuk memilih Trip, membuat/memperbarui paket A/B/C, dan mengelola tier harga per peserta. Perubahan menggunakan revision source backend; harga publik baru berubah setelah TravelProduct revision diterbitkan.
- Ruang lingkup UI ini tidak menambahkan kalkulasi harga di browser. Backend dan database tetap pemilik validasi rentang, mata uang, overlap, snapshot revision, dan audit. Inclusions/exclusions, Meeting Point, Add-on, dan editor Itinerary tetap menjadi gap tahap berikutnya.
- PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.157 — Workspace Admin Paket & Harga (frontend)

- Mode API pada /dashboard/packages diarahkan ke CatalogPricingManagementView, bukan tabel kosong. UI membaca Trip dan PricePackage dari API; membuat paket A/B/C dengan tier awal, memperbarui metadata/masa berlaku/status penawaran, serta menambah/mengubah/menghapus tier peserta melalui endpoint yang telah tersedia.
- Workspace memerlukan izin catalog.product.read dan pricing.package.read untuk membaca, serta pricing.package.manage untuk mutasi. Tidak ada localStorage/mock write path. UI tidak menghitung harga dan menjelaskan bahwa perubahan hanya menjadi publik setelah revision Trip diterbitkan.
- Inclusions/exclusions, Meeting Point, Add-on, dan Itinerary tidak disamarkan sebagai selesai; tetap tahap berikutnya.
- Koreksi test service createPackage: parameter tier insert diuji mulai argumen ke-3 setelah SQL, ID tier, dan ID paket.
- Exact-head CI wajib diperiksa.

### 9.158 — Koreksi lint Pricing workspace

- CI #4377 (run ID 51097252655) pada commit 20f9ff7aef251ba46b05000ec0edb73a86baf99e gagal hanya pada lint web karena ikon Trash2 tidak digunakan di catalog-pricing-management-view.tsx. Migrasi, seluruh assertion PostgreSQL 18.7, lint API, dan lint database berhasil; build/typecheck/test dilewati setelah lint gagal.
- Import ikon yang tidak dipakai dihapus. Tidak ada aturan lint yang dinonaktifkan atau perubahan perilaku aplikasi.
- Exact-head CI setelah koreksi wajib diperiksa.

### 9.159 — Koreksi asumsi tier awal PricePackage

- CI #4378 (run ID 51097762127) pada commit 8af87ab9186b5383f6cfe602c02b015726932605 gagal pada satu PostgreSQL integration test: insert tier manual pada CatalogPricingService.createPackage ditolak dengan PricePackage participant tiers cannot overlap.
- Penelusuran migration 20261220120000_catalog_tier_checkout_eligibility membuktikan trigger AFTER INSERT price_packages_create_default_tier sudah membuat tier awal dalam transaksi database yang sama. Insert manual service adalah duplikasi dan telah dihapus; unit test dikembalikan ke jumlah operasi asli. Tidak ada perubahan schema/migration.
- Form frontend membuat tier awal melalui field paket yang diteruskan ke backend; default batas atas dikosongkan (tanpa batas) dan pilihan kode A/B/C dibatasi maksimal tiga paket per Trip.
- Exact-head CI setelah koreksi wajib diperiksa. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.160 — CI Pricing workspace dan koreksi trigger tier awal

- CI #4379 (run ID 51098748439) pada exact commit e8369a2de6de637968fb1a1da12e8653e3fcb17a SUCCESS; seluruh pipeline termasuk PostgreSQL 18.7, lint, build, typecheck, dan test lulus.
- Trigger database price_packages_create_default_tier pada migration 20261220120000 menjadi satu-satunya pembuat tier awal. Service tidak menambahkan tier manual. Form frontend menggunakan batas peserta atas kosong sebagai default (tanpa batas) dan membatasi paket ke kode A/B/C.
- Workspace Admin Pricing telah tersedia pada mode API untuk create/update paket dan tier peserta. Tahap selanjutnya menyatukan pengelolaan Itinerary per paket pada workspace yang sama.

### 9.161 — Editor Itinerary Admin per PricePackage

- Ditambahkan editor Itinerary pada workspace Paket & Harga untuk package yang dipilih. Admin dengan izin catalog.itinerary.read/manage dapat membuat dan memperbarui variant itinerary, mengatur durasi, judul/uraian setiap hari, serta waktu, aktivitas, dan keterangan tiap item. Jumlah hari dan urutan dayNumber diselaraskan dengan durasi; backend tetap memvalidasi sequence, ownership product/package, optimistic concurrency, audit, dan refresh Draft revision.
- Itinerary dapat dinonaktifkan dengan alasan; backend menolak deactivation bila variant sudah direferensikan Departure. UI hanya menampilkan variant aktif untuk operasional.
- Tidak ada kalkulasi harga atau penyimpanan lokal. Perubahan hanya mengubah Draft revision dan tidak otomatis publish.
- Exact-head CI setelah perubahan ini wajib diperiksa.

### 9.162 — Penyempurnaan editor Itinerary dan isolasi pergantian paket

- CI #4380 (run ID 51099794935) pada exact commit 9c26779787084cec3290cf4ffda1d4eaf580e9f0 SUCCESS; lint, build, typecheck, test, dan job PostgreSQL 18.7 selesai tanpa kegagalan.
- Pemeriksaan UI menemukan durasi pada itinerary existing sebelumnya disabled walau API mendukung update durasi beserta susunan hari. Field durasi kini dapat diedit; jumlah hari tetap disesuaikan di UI dan divalidasi backend agar persis sama dengan durationDays.
- Saat Admin berpindah paket/Trip, state itinerary lama kini dikosongkan dan respons fetch hanya diterapkan bila konteks paket masih aktif. Selected variant juga wajib cocok dengan productId dan packageId aktif. Ini mencegah data lama tampil atau tersimpan di bawah konteks paket yang baru dipilih.
- Tidak ada perubahan API/schema atau keputusan D1–D10. Exact-head CI setelah koreksi wajib diperiksa.

### 9.163 — Selaraskan deactivation Itinerary dengan kontrak Departure historis

- Audit ulang D5 §6 menemukan implementasi sebelumnya menolak deactivation ketika itinerary direferensikan Departure. Kontrak menyatakan deactivation hanya menandai variant nonaktif tanpa menghapus variant/day/item atau mapping Departure historis; snapshot Booking yang sudah ada tidak berubah.
- Backend kini menghapus pemeriksaan yang memblokir deactivation berdasarkan keberadaan mapping. Operasi hanya mengubah is_active dan updated_at pada itinerary_variants; tidak ada DELETE/UPDATE terhadap departure_meeting_points maupun data itinerary historis. Filter aktif tetap membatasi pilihan konfigurasi/Booking baru.
- Test service diselaraskan untuk membuktikan deactivation tidak lagi bergantung pada query referensi dan tidak menghapus mapping. Pesan error UI yang bertentangan dihapus. D5/D4 tetap menjadi sumber kontrak; tidak diubah.
- Koreksi ini menggantikan catatan 9.161 yang keliru menyebut deactivation diblokir saat sudah direferensikan. Exact-head CI wajib diperiksa.

### 9.164 — Audit integrasi katalog publik TravelProduct

- Pemeriksaan ulang D1–D10 pada `main` dan branch PR dilakukan sebelum integrasi publik. Kontrak D5 §4.4 menetapkan `GET /public/travel-products` dan `GET /public/travel-products/{slug}`; hanya published revision dengan status produk PUBLISHED dan availability ON yang boleh dibaca. Harga, paket, itinerary, dan media harus berasal dari snapshot/revision terbit, bukan mutable source atau Draft.
- Backend saat ini sudah menyediakan list/detail tersebut. List mengembalikan identitas produk, participationType, title, shortDescription, startingPrice, dan currency; detail mengembalikan snapshot lengkap dengan destinations, experienceCategories, packages A/B/C, tier, inclusions/exclusions, meetingPoints, addOns, itinerary variants/days/items, serta media yang lolos public delivery.
- Gap frontend terverifikasi: `ApiPackageRepository.getAll()` masih mengembalikan array kosong dan `getBySlug()` null. Model `TravelPackage`/halaman `/packages/{slug}` masih mengasumsikan satu paket legacy dengan satu itinerary dan satu destination image. Model tersebut tidak dapat mewakili satu TravelProduct dengan beberapa PricePackage A/B/C dan beberapa itinerary variant tanpa kehilangan relasi atau menyamarkan data.
- Integrasi berikutnya harus memakai view model TravelProduct tingkat produk, mempertahankan pilihan PricePackage dan itinerary variant secara eksplisit, serta menyajikan data published snapshot saja. Jangan memetakan satu produk menjadi beberapa slug paket atau mengambil media/isi dari Destination mock. Pertahankan tampilan editorial yang ada; jangan mengubah desain luas atau menambah alur booking sebelum kontrak Departure/Booking terhubung.
- D1–D10 tidak diubah. Pemeriksaan ini belum mengimplementasikan koneksi frontend dan bukan bukti katalog publik selesai. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.165 — Integrasi katalog publik ke published TravelProduct snapshot

- `ApiPackageRepository.getAll()` kini membaca `GET /public/travel-products` dan `getBySlug()` membaca `GET /public/travel-products/{slug}`; request menggunakan API client no-store dan slug di-encode. Detail 404 menjadi `null`, sedangkan kegagalan jaringan/server tetap ditampilkan sebagai error, bukan dianggap katalog kosong.
- Public list response backend kini menyertakan `destinations` dan `experienceCategories` yang diproyeksikan dari snapshot terbit, bersama identitas, jenis partisipasi, revision, deskripsi singkat, harga mulai, dan currency. Test service memverifikasi field proyeksi tersebut.
- Frontend memakai model `PublicTravelProductSummary` dan `PublicTravelProduct` tingkat produk, bukan memaksakan satu TravelProduct menjadi legacy `TravelPackage`. Katalog menampilkan pencarian, filter Open/Private dan kategori pengalaman; detail menampilkan Paket A/B/C secara terpisah, tier harga, inclusions/exclusions, Meeting Point, Add-on, media publik, persyaratan/keselamatan, serta itinerary variant/hari/item milik paket yang dipilih.
- Mode mock tetap dipertahankan melalui proyeksi `MockPackageRepository` ke view model produk. Konsumen katalog kategori, Private Trip, halaman Destinasi, dan ringkasan Dashboard diselaraskan ke kontrak produk tingkat Trip.
- Seluruh data publik dibaca dari endpoint published snapshot backend; Draft dan produk OFF tidak dibaca oleh katalog publik. Tidak ada perubahan siklus Draft/Review/Publish, perhitungan harga browser, maupun implementasi checkout/Departure pada lingkup ini.
- CI #4393 (run ID 51111235661) pada exact commit `62cf9b630d14b0b912f7004e0f6e0a5b56c37cb5` SUCCESS: PostgreSQL 18.7 assertions, lint, build API/web, backup/media runtime, typecheck, dan seluruh test lulus.
- Tidak ada perubahan D1–D10. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.166 — Kerangka UX publik NUN ADVENTURE: Destinasi, shortcut kategori, dan Momen Petualangan

- Koreksi sitemap: `/trip/open-trip` dan `/trip/private-trip` didefinisikan sebagai halaman eksplorasi terfilter, bukan halaman penjelasan statis; `/experience/:slug` menjadi eksplorasi berdasarkan ExperienceCategory. Ini menjaga shortcut Beranda konsisten dengan dua dimensi katalog yang sudah ditetapkan domain.

- Audit D1/D3/D5/D7 pada main dan branch PR #177 dilakukan sebelum perubahan. D1 sudah menetapkan arah Premium Adventure Editorial dan larangan menyalin aset/konten referensi; D3 sudah memisahkan Destination, TravelProduct, ProductDestination, dan ProductExperience; D5 sudah mencantumkan route publik Destination dan TravelProduct tetapi aturan visibilitas Destination sebelumnya terlalu umum; D7 sudah memiliki sitemap Destinasi/Trip dan Gallery namun Beranda masih menyebut perjalanan unggulan dan kategori hanya sebagai filter katalog.
- D1 §3.3.1 kini menetapkan kerangka Beranda: Hero → Destinasi Pilihan → Pilih Petualanganmu → Momen Petualangan → alasan memilih NUN → CTA/Footer. Section Trip Pilihan dihapus agar tidak mengulang katalog setelah Destinasi.
- D1/D7 menegaskan dua jalur eksplorasi: klik Destination menuju detail tempat dan produk terkait; shortcut Open Trip/Private Trip menggunakan `participationType`, sedangkan Camping/One Day Trip menggunakan `experienceCategories`, lalu membuka eksplorasi Destination dan TravelProduct yang relevan. Shortcut bukan langkah wajib.
- D1/D5/D7 menegaskan pemisahan ownership: Destination hanya menjelaskan tempat; semua detail komersial/perjalanan tetap berasal dari published TravelProductRevision. Public Destination disyaratkan aktif dan memiliki minimal satu TravelProduct published + ON; produk OFF/draft/unpublished tidak boleh tampil.
- D7 menetapkan Momen Petualangan sebagai satu section editorial untuk dokumentasi/foto peserta yang menggunakan asosiasi Gallery/Page CMS published yang sudah ada; tidak menambah endpoint Gallery publik mandiri atau sumber media baru.
- D5 §4.4 memperjelas aturan visibilitas dan proyeksi Destination publik tanpa menambah field database/DTO yang belum diverifikasi. Detail field-level DTO/media masih harus dicocokkan dengan runtime saat implementasi.
- Tidak ada perubahan D2/D3/D4/D6/D8/D9/D10 karena audit belum menemukan kebutuhan perubahan kontrak domain/schema/arsitektur/keamanan/runtime/testing. D3 tetap cukup untuk pemisahan domain Destination dan TravelProduct.
- Perubahan ini hanya memperbarui kontrak produk, API, dan frontend; belum mengimplementasikan UI/endpoint Destination publik. PR #177 tetap OPEN/DRAFT dan `main` tidak berubah. Implementasi berikutnya wajib mengaudit Destination runtime/media/DTO, lalu menghubungkan backend dan frontend serta menguji visibility, filter, not-found, dan error handling.

### 9.167 — Destination cover media dan integrasi public catalog

- Menambahkan model DestinationMedia dan migration 20261223100000_destination_cover_media: tepat satu COVER per Destination, composite FK ke MediaAsset purpose CATALOG_CONTENT, tanpa cascade/delete binary.
- Menambahkan Admin API set/remove cover dengan catalog.destination.manage, CSRF, optimistic concurrency, validasi asset PUBLIC+CLEAN + dua public variants + deletion latches, row locking Destination → MediaAsset, serta AuditEvent.
- Menambahkan public Destination list/detail. Hanya Destination ACTIVE dengan cover valid dan minimal satu TravelProduct PUBLISHED + ON dengan published revision valid yang diekspos. Produk terkait berasal dari ProductDestination dan published snapshot.
- Menambahkan public media resolution untuk Destination dan allowlist public object resolver; resolver memvalidasi relasi Destination ACTIVE dan keberadaan produk publik yang tersedia, tanpa mengekspos storage key.
- Menghubungkan frontend public repository, katalog, kartu, dan detail Destination ke API. Detail menampilkan tempat, cover, dan produk terkait; harga/paket rinci tetap diarahkan ke halaman TravelProduct.
- Frontend Admin Catalog Source terhubung ke alur cover: upload JPEG/PNG dengan checksum dan upload intent, completion, scan status, pemilihan media CLEAN, asosiasi cover, serta persetujuan public delivery dengan MFA + reason. Media private harus diasosiasikan terlebih dahulu sebelum persetujuan publik agar MediaVisibilityService dapat memverifikasi typed owner association.
- D3/D4/D5/D7/D9/D10 diperbarui; D1 telah menetapkan alur UX dan D8 permission catalog.destination.manage sudah ada. D2/D6/D8 tidak perlu perubahan tambahan.
- CI exact-head dan test runtime belum diverifikasi pada commit ini. PR #177 tetap OPEN/DRAFT; main tidak berubah.

### 9.168 — Admin cover media workflow dan homepage editorial gallery

- Catalog Source Management kini memuat coverMediaAssetId pada daftar Destination dan menyediakan upload Catalog Media melalui upload intent/checksum/complete, pemilihan media CLEAN, set/remove cover, serta MFA step-up + reason untuk public delivery.
- Public approval mengakui typed DestinationMedia association sebagai owner untuk purpose CATALOG_CONTENT. Cover boleh diasosiasikan ketika CLEAN dan belum PUBLIC; public delivery baru dibuka setelah asosiasi tersimpan dan MFA approval berhasil. Asset dengan delivery block atau deletion latch ditolak.
- MediaCleanupWorker dan unit test diperbarui agar DestinationMedia dihitung sebagai live source association; cover tidak dapat dibersihkan sebagai orphan.
- Beranda memindahkan PackagePathways tepat setelah FeaturedDestinationList dan mengganti foto cerita statis dengan Momen Petualangan dari media GALLERY_IMAGE pada HOME CMS published revision; section tidak muncul bila belum ada media publik.
- CI run 51124934904 pada commit c54452d3f9dd6369ad3bcf40d3bdb713beadc2c4 gagal di lint frontend karena literal escaped newline pada deklarasi tipe; penyebab telah diperbaiki pada commit 33cac4b01049d3f9a32c43baf65365998ca11003. CI exact-head terbaru masih menunggu hasil.
- Koreksi konsistensi publik: public Destination list/detail dan kedua jalur media delivery kini memeriksa destinations array dari published TravelProductRevision, bukan tabel ProductDestination mutable. Unit test memastikan query publik memakai snapshot JSONB dan tidak membaca ProductDestination; perubahan draft tidak bocor sebelum publish.

### 9.169 — Published snapshot consistency dan lint correction

- Public Destination eligibility, related product projection, Destination media delivery resolver, dan public media object resolver kini membaca destinations array dari published TravelProductRevision JSON snapshot. Tabel ProductDestination yang mutable hanya dipakai pada proses build/publish revision; perubahan asosiasi pada draft tidak memengaruhi halaman Destination publik sebelum publish.
- Menambahkan unit test untuk memastikan query public Destination memakai snapshot JSONB dan tidak membaca ProductDestination mutable.
- CI run 51124934904 dan 51126202638 gagal hanya pada ESLint parsing di CatalogSourceManagementView akibat literal escaped newline yang tertinggal pada deklarasi tipe/state. Semua escaped newline telah dinormalisasi pada commit e69fa258ea44e2d8828ef4c9aeca1c58e595bb4f; CI exact-head berikutnya wajib memverifikasi ulang lint, build, typecheck, test, dan migration.
- PR #177 tetap OPEN/DRAFT, main tidak berubah. Tidak ada klaim kelulusan CI sebelum hasil exact-head tersedia.

### 9.170 — Restricted media worker grants dan CI test remediation

- CI exact-head aec5cc12005292e1abe0b9465df7d1174f5a8221 lulus lint, build API/web, dan typecheck; gagal pada dua test: CatalogSourceService projection mock belum menyertakan coverMediaAssetId dan urutan mock count/list terbalik; media local runtime integration mendapat permission denied saat media_cleanup_worker membaca destination_media.
- Memperbaiki mock projection/urutan query dan menambahkan SELECT terbatas pada destination_media untuk media_delivery_manager, media_public_delivery, dan media_cleanup_worker di migration Destination cover. Perubahan ini menjaga least privilege; tidak memberi akses ke role lain.
- CI exact-head setelah commit 1ad61f7210a09da8fb3f1d7549f96651454adb6b masih menunggu hasil. PR #177 tetap OPEN/DRAFT; main tidak berubah.

### 9.171 — Destination source test mock order correction

- CI run 51129702789 exact-head 15834afb2fab4c10207e745c5dc82c7c2b6d1994 passed Prisma validation, migration, schema assertions, lint, API build, web build, and typecheck. Media cleanup restricted-role test passed after adding destination_media SELECT grants.
- One CatalogSourceService unit test still failed because the service's established query order is destination rows first, count second; its mock had been reversed while adding coverMediaAssetId. Corrected mock order in commit 0ac0dafda6829a1175331ab916f5f3beed467dad and retained the new coverMediaAssetId:null expectation.
- CI exact-head after commit 0ac0dafda6829a1175331ab916f5f3beed467dad is pending. PR #177 remains OPEN/DRAFT; main unchanged.

### 9.172 — Destination cover/public catalog exact-head verification

- CI run 51130403912 completed SUCCESS on exact PR head 57c1e0a01d1a07d86015d3e0f4a1c63bbce92c76. Validated Prisma schema, generated client, applied all migrations to PostgreSQL 18.7, schema catalog and existing DB behavior assertions, lint, API/database build, web build, full Rush typecheck, and full Rush test suite.
- The previous failures are closed: CatalogSourceService test now matches established rows-then-count query order and includes coverMediaAssetId; media cleanup restricted role has the required SELECT grant on destination_media. The earlier media local runtime integration deletion test now passes.
- PR #177 remains OPEN/DRAFT and based on main. Main was not modified. No browser E2E with real published Destination/TravelProduct content has been executed yet; visual acceptance and deployed media delivery still remain release verification tasks.

### 9.173 — Destination public catalog PostgreSQL integration coverage

- Menambahkan PostgreSQL-backed integration test untuk service Destination publik dengan fixture Destination, DestinationMedia, MediaAsset/variants, dan TravelProductRevision nyata.
- Test membuktikan hanya Destination ACTIVE dengan cover media PUBLIC+CLEAN dan sedikitnya satu produk PUBLISHED + ON yang tampil; produk Draft dan OFF tidak masuk ringkasan, Destination tanpa produk yang memenuhi syarat serta Destination inactive menghasilkan not-found.
- Test juga mengubah visibility/scan status media untuk memastikan list/detail tidak mengekspos cover private atau pending scan. Fixture memakai snapshot revision immutable; tidak memakai ProductDestination mutable sebagai sumber relasi.
- Pengujian memakai harness Vitest + PostgreSQL yang sudah digunakan integration test lain; tidak menambah framework atau dependency. Fixture membentuk asset dan public variants sebelum asosiasi DestinationMedia agar urutan dependensi tetap eksplisit. Exact-head CI PostgreSQL 18.7 dan seluruh test suite masih harus dijalankan sebelum menyatakan lulus.
- D5 §4.4.1 telah memuat route, DTO, ownership, media policy, dan visibility contract; tidak ada perubahan keputusan atau kontrak sehingga D1–D10 tidak diubah.
- PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.174 — Fix Destination PostgreSQL integration test typecheck

- CI run 51132417935 failed only at Rush typecheck: `destinationIds.indexOf(id)` inferred a UUID template-literal parameter, while the immutable snapshot helper intentionally accepts a generic `string[]`.
- Replaced `indexOf` with equality-based `findIndex`, preserving the lookup semantics without narrowing the helper's accepted ID type. Prisma validation/migrations, all DB assertions, lint, API/database build, web build, finance importer and encrypted backup runtime checks all passed in this run; Rush tests were skipped because typecheck failed first.
- Re-run exact-head CI is required to validate the fix and execute the full test suite, including the new PostgreSQL Destination integration coverage.
- PR #177 remains OPEN/DRAFT; main remains unchanged.

### 9.175 — Correct Destination PostgreSQL media variant fixtures

- CI run 51133100274 pada PR merge HEAD yang memuat commit `298be93b89eb23424ae9f02eadc12f4c0fa7c9b0` berhasil melewati Prisma validation/migration, DB assertions, lint, API/web build, dan Rush typecheck, lalu gagal saat test `destination-public.postgres.integration.spec.ts`.
- Akar masalah terkonfirmasi dari migration `20261213100000_safe_media_variants`: checksum source dan variant wajib SHA-256 hex 64 karakter; MIME variant hanya `image/jpeg` atau `image/png`. Fixture memakai string checksum pendek dan `image/webp`, sehingga melanggar `media_asset_variants_checksum_ck` (serta MIME constraint setelah checksum diperbaiki).
- Fixture diperbaiki memakai checksum source SHA-256 berbentuk 64 karakter, checksum turunan 64 karakter yang berbeda per profile, dan MIME `image/jpeg`. Tidak mengubah kontrak media, schema, ataupun runtime behavior.
- Exact-head CI setelah koreksi wajib dijalankan; PR #177 tetap OPEN/DRAFT dan `main` tidak diubah.

### 9.176 — Satisfy TravelProduct revision pointer invariant in PostgreSQL fixture

- CI run 51135833368 pada exact HEAD `b8c6ef7e9858769ce9eb8c40e02df41545661791` melewati migration/schema assertions, lint, build, dan typecheck; gagal saat Destination PostgreSQL integration fixture membuat `travel_products` tanpa revision pointer yang diwajibkan oleh `travel_products_revision_pointer_ck`.
- Fixture kini mengisi `current_draft_revision_id` atau `published_revision_id` sejak INSERT, berdasarkan state revision, lalu membuat revision yang dirujuk dalam transaksi fixture. `session_replication_role = replica` yang sudah digunakan fixture menonaktifkan FK trigger selama seed/cleanup, sedangkan CHECK constraint tetap aktif; ini mempertahankan invariant data tanpa melemahkan schema.
- Pengisian pointer terpisah setelah revision INSERT dihapus karena row TravelProduct harus valid sejak INSERT. Tidak ada perubahan runtime service atau database schema.
- Menunggu verifikasi exact-head CI baru.

### 9.177 — Penuhi alasan wajib pada fixture TravelProduct OFF

- CI run 51146667141 pada PR merge HEAD yang memuat exact branch HEAD `40691e283cabe8a2df4a51027ee65d0c37dceeb0` berhasil melewati Prisma validation/migration, seluruh PostgreSQL schema/behavior assertions, lint, API/web build, runtime checks, dan typecheck; gagal pada PostgreSQL integration test Destination.
- Penyebab terkonfirmasi dari migration `20261222140000_trip_availability`: constraint `travel_products_availability_reason_ck` mewajibkan `availability_reason` tidak NULL dan minimal 8 karakter saat `availability_status = 'OFF'`. Fixture produk OFF sebelumnya hanya mengisi status ON/OFF tanpa alasan.
- Fixture kini memasok alasan nonkosong yang memenuhi batas hanya untuk produk OFF; produk ON tetap menyimpan NULL. Tidak ada perubahan schema, aturan runtime, atau perilaku produk.
- Perlu exact-head CI berikutnya untuk memastikan integration test dan seluruh suite lulus. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.178 — Perbaiki teardown revision pointer dan simulasi scan state Destination

- CI run 51147996368 pada exact HEAD `55e5f9690f9d4b75fde2f71c035a849956b6af72` berhasil melewati migration/schema assertions, lint, build API/web, runtime checks, dan typecheck; test Destination PostgreSQL menemukan dua masalah fixture.
- Teardown mencoba mengosongkan `published_revision_id` pada TravelProduct berstatus PUBLISHED. Constraint `travel_products_revision_pointer_ck` secara eksplisit mewajibkan pointer published tetap ada untuk status PUBLISHED/UNPUBLISHED. Pengosongan pointer tidak diperlukan karena fixture teardown sudah berjalan dengan replication role yang menonaktifkan FK trigger; reset pointer dihapus dan revision/product dihapus langsung dalam urutan teardown.
- Test media mencoba mengubah scan state CLEAN → PENDING_SCAN dan PENDING_SCAN → CLEAN melalui trigger aplikasi. Lifecycle media melarang transisi CLEAN → PENDING_SCAN dan hanya scanner identity yang boleh menulis scan state. Untuk menguji proyeksi public-read terhadap keadaan PENDING_SCAN yang disimulasikan, perubahan state fixture kini dilakukan dalam transaksi terisolasi dengan `SET LOCAL session_replication_role = 'replica'`; guard CHECK tetap aktif, sedangkan trigger scanner yang mengatur identitas/transisi tidak dijalankan. Setelah assertion, fixture dikembalikan ke CLEAN dengan cara yang sama.
- Tidak ada perubahan schema, production runtime, maupun scanner policy. Exact-head CI berikutnya tetap diperlukan untuk memverifikasi semua test.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.179 — Exact-head CI Destination PostgreSQL integration SUCCESS

- CI run 51154039730 pada exact PR HEAD `aaba584ba2c882032fb11e1a63d20cde8af478ce` selesai dengan conclusion SUCCESS. Job `Build, lint, typecheck and test` completed tanpa failed steps.
- Hasil ini memverifikasi perbaikan fixture media variant, revision pointer, availability reason, teardown, dan simulasi scan state pada Destination PostgreSQL integration test bersama seluruh pipeline CI yang tercakup dalam job.
- Tidak ada perubahan D1–D10 atau production schema/runtime pada koreksi fixture terakhir. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.
- Tahap validasi exact-head saat ini ditutup. Berikutnya lanjutkan audit dan pematangan Catalog + Pricing + Itinerary berdasarkan D1/D3/D4/D5/D7/D10, dengan frontend dan backend diuji bersama.

### 9.180 — Lengkapi pengelolaan inclusion/exclusion pada Pricing workspace

- Audit frontend/backend Pricing menemukan bahwa kontrak replacement inclusion tersedia tetapi belum ada endpoint GET inclusion, sehingga Admin tidak dapat memuat daftar tersimpan untuk diedit secara aman. Workspace Pricing juga belum menyediakan editor inclusion/exclusion meskipun kebutuhan ini dinyatakan pada D1/D7 dan API contract.
- Menambahkan `GET /admin/pricing/packages/{packageId}/inclusions` dengan permission `pricing.package.read`, no-store, urutan deterministik, dan timestamp parent PricePackage. Service memeriksa kepemilikan package dan memproyeksikan item aktif maupun nonaktif.
- Menambahkan unit test untuk pembacaan inclusion dan memperbarui APIContracts agar route GET tercatat bersama PUT yang sudah ada.
- Menambahkan komponen frontend PackageInclusionsExclusionsManagementView ke Pricing workspace. Admin dapat memuat, menambah, mengubah, mengurutkan, menonaktifkan, menghapus, dan menyimpan inclusion/exclusion per paket. Mutasi menggunakan expectedUpdatedAt parent dan Idempotency-Key; timestamp parent disinkronkan kembali ke daftar paket agar penyimpanan berikutnya tidak memakai nilai stale.
- UI menjelaskan bahwa inclusion sudah termasuk harga, exclusion bukan Add-on, dan perubahan publik menunggu publish revision TravelProduct. Harga tetap authoritative dari backend.
- Exact-head CI untuk perubahan ini masih wajib. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.181 — Stabilkan sinkronisasi revision parent pada editor fasilitas paket

- Setelah menambahkan editor inclusion/exclusion, review effect dependency menemukan callback parent inline yang dapat mengubah identitas callback setiap render dan memicu reload berulang. Callback kini distabilkan dengan `useCallback` dan menerima package ID secara eksplisit.
- Sinkronisasi `PricePackage.updatedAt` tetap mengalir dari child editor ke state daftar paket tanpa menimbulkan refetch berulang; ini menjaga optimistic concurrency untuk penyimpanan metadata/tier berikutnya.
- Exact-head CI untuk keseluruhan perubahan Pricing UI masih wajib.

### 9.182 — Admin UI master Add-on dan Meeting Point terhubung ke Pricing API

- Menambahkan panel Master Add-on pada Pricing workspace. Admin berizin dapat membuat dan memperbarui master Add-on (kode, nama, deskripsi, unit pricing PER_PARTICIPANT/PER_BOOKING/PER_UNIT/PER_GUIDE, harga dasar, mata uang, status aktif), serta menetapkan ketersediaan Add-on per TravelProduct berikut minimum/maksimum quantity.
- Mutasi master memakai Idempotency-Key untuk create dan expectedUpdatedAt untuk update; mapping produk dikirim ke endpoint backend yang sudah ada. Harga tetap dibaca dari master backend dan tidak dihitung ulang di browser.
- Menambahkan panel Meeting Point per PricePackage. Panel mengelola master lokasi (kode, nama, alamat, koordinat, URL peta, instruksi, status aktif) serta fee tambahan per peserta per paket. Master update memakai expectedUpdatedAt; create memakai Idempotency-Key; mapping paket menggunakan API existing.
- Mengintegrasikan kedua panel ke Pricing workspace dengan permission gating terpisah, sehingga pengguna tanpa permission Add-on/Meeting Point tidak kehilangan akses terhadap bagian Pricing lain.
- Memperbaiki validasi query `isActive` pada GET master Add-on agar input invalid menghasilkan HTTP 400 terstruktur, bukan generic Error/HTTP 500.
- Quantity Add-on tetap optional sesuai konfigurasi (minimum default 0, maksimum null/unbounded); biaya Meeting Point dinyatakan per peserta dan mengikuti currency PricePackage.
- Perubahan ini masih menunggu exact-head CI dan review penuh; belum menganggap seluruh alur Add-on eligibility per PricePackage/Departure selesai. PR #177 tetap OPEN/DRAFT dan `main` tidak diubah.

### 9.183 — Meeting Point nonaktif dikeluarkan dari mapping paket

- Review lanjutan menemukan mapping fee lama dapat tetap berada di state UI setelah Master Meeting Point dinonaktifkan. Karena backend memang menolak lokasi nonaktif pada mapping baru, payload save kini hanya mengirim lokasi aktif; mapping untuk lokasi nonaktif akan terhapus dari konfigurasi paket saat disimpan dan tetap tidak dapat dipilih untuk Departure baru.
- Data historis Departure tidak diubah oleh operasi mapping paket ini.

### 9.184 — Fee Meeting Point kosong dapat dihapus dari mapping

- UI Meeting Point sekarang memperlakukan fee kosong sebagai penghapusan mapping, bukan mengirim string kosong yang ditolak validator nominal backend. Fee `0` tetap valid untuk lokasi tanpa biaya tambahan; lokasi nonaktif juga dikecualikan dari payload mapping baru.
- Konfigurasi Add-on per Trip kini mengedit minimum dan maksimum quantity serta status master aktif/nonaktif. Eligibility per kombinasi PricePackage/Departure masih merupakan sub-tahap terpisah dan belum diklaim selesai.

### 9.185 — Admin UI eligibility Add-on per PricePackage × Departure

- Menghubungkan editor eligibility ke endpoint GET/PUT yang sudah tersedia: setiap Add-on pada mapping Trip dapat dibuka untuk mengatur kombinasi PricePackage dan Departure.
- Daftar kombinasi dibangun dari paket aktif milik TravelProduct dan Departure milik produk yang sama. Departure yang terikat pada satu paket hanya ditampilkan untuk paket tersebut; Departure tanpa paket dapat dipasangkan dengan seluruh paket aktif.
- Nilai tersimpan dimuat dari backend; kombinasi yang belum memiliki row dianggap tidak tersedia. Save mengirim matriks lengkap agar replacement tidak meninggalkan state lama secara tidak sengaja.
- Batas DTO 100 item ditegakkan di UI: bila jumlah kombinasi melampaui batas, save dinonaktifkan dan UI menjelaskan penyebabnya; tidak ada penyimpanan parsial.
- Memisahkan permission Add-on master, mapping Add-on ke Trip, dan eligibility: masing-masing mengikuti pricing.add_on.manage, catalog.product.update, dan pricing.add_on.manage tanpa mensyaratkan permission yang tidak relevan.
- Memisahkan permission Meeting Point master dari mapping Meeting Point ke PricePackage (pricing.meeting_point.manage vs pricing.package.manage).
- Perubahan masih perlu pemeriksaan lint/build/typecheck/test dan exact-head CI. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.186 — Integrasi Meeting Point pada workspace Departure

- Workspace Scheduling kini membuka detail Departure dan membaca daftar PricePackage aktif serta pilihan Meeting Point yang sudah dikonfigurasi per paket.
- Admin dapat memilih kombinasi Meeting Point × PricePackage untuk Departure, lalu menyimpannya melalui PUT /admin/scheduling/departures/{id}/meeting-points dengan expectedUpdatedAt dan Idempotency-Key.
- Departure dengan PricePackage spesifik hanya menawarkan paket tersebut; Departure tanpa package dapat dikonfigurasi terhadap beberapa paket aktif produk. UI hanya menampilkan Meeting Point aktif yang sudah dipetakan pada PricePackage.
- Penyimpanan dibatasi ke status Departure DRAFT/PUBLISHED sesuai service backend; UI tidak mengizinkan perubahan pada status lain. Backend tetap menjadi otoritas validasi eligibility, ownership, itinerary, optimistic concurrency, dan audit.
- Permission Meeting Point master dan mapping paket dipisahkan dari permission assignment ke Departure. Pembacaan opsi paket mengikuti pricing.package.read; perubahan Departure mengikuti scheduling.departure.meeting_point.manage.
- UI ini tidak mengubah Booking atau snapshot historis. Pemilihan itinerary variant tetap opsional/null karena belum ada selector variant pada workspace ini.
- Review state UI memastikan pilihan dan data eligible dari Departure sebelumnya dibersihkan sebelum detail Departure berikutnya dimuat, sehingga kegagalan request tidak menampilkan pilihan stale.
- Review awal menemukan permission gating master dan mapping masih tercampur pada beberapa kontrol UI; diperbaiki dengan memisahkan canManageMaster/canManagePackage dan canManageMaster/canManageProduct sesuai route backend. Exact-head CI dan pemeriksaan integrasi masih wajib. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.187 — Lint correction dan preservasi assignment Meeting Point lama

- CI run 51159384388 pada exact HEAD f14323ed78ecaf2a4d557b0f4f95f75455e2cd03 melewati semua PostgreSQL schema/behavior assertions, lalu gagal hanya pada ESLint web karena satu konstanta style tidak digunakan di komponen eligibility. API lint dan database lint berhasil.
- Menghapus konstanta yang tidak digunakan; tidak ada perubahan runtime.
- Review integrasi Departure menemukan dua edge case yang perlu dijaga: assignment Meeting Point lama yang sudah tidak eligible harus dapat dilepas tanpa membuat backend menolak keseluruhan replacement, dan itineraryVariantId existing harus dipertahankan saat assignment lain disimpan.
- UI kini menampilkan assignment lama yang tidak lagi eligible sebagai daftar khusus yang hanya dapat dilepas; penyimpanan diblokir selama assignment stale masih dipilih. Assignment valid mempertahankan itineraryVariantId existing; pilihan baru menggunakan null.
- Exact-head CI setelah koreksi masih wajib. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.188 — Exact-head CI Add-on eligibility dan Departure Meeting Point SUCCESS

- CI run 51159828992 selesai SUCCESS pada exact HEAD 125cfd8be160e5f205cb4269c21f1085e7b26539.
- Validasi mencakup Prisma schema/migrations, PostgreSQL schema dan behavior assertions, lint seluruh Rush projects, build API/database, build web, Finance importer runtime, encrypted backup runtime, typecheck seluruh workspace, dan seluruh test Rush.
- Lint failure sebelumnya pada HEAD f14323ed78ecaf2a4d557b0f4f95f75455e2cd03 hanya disebabkan konstanta inputClass yang tidak digunakan; telah dihapus. Edge case assignment Departure stale dan preservasi itineraryVariantId juga termasuk pada HEAD yang lulus.
- CI ini memverifikasi implementasi Add-on eligibility Paket × Departure dan integrasi Admin Meeting Point ke Departure pada SHA tersebut. Browser E2E dengan data Published nyata dan acceptance visual tetap belum dijalankan.
- PR #177 tetap OPEN/DRAFT dan main tidak diubah.

### 9.189 — Departure Meeting Point mengikat itinerary variant aktif

- Review kontrak D5 §6/§7 dan D1 §6 menemukan aturan eksplisit: ItineraryVariant opsional pada konfigurasi API, tetapi Booking baru hanya boleh menggunakan DepartureMeetingPoint yang memiliki itinerary aktif. Public Departure juga hanya memproyeksikan mapping dengan itinerary aktif yang masuk ke published TravelProductRevision.
- Menambahkan pemuatan ItineraryVariant aktif per PricePackage melalui GET /admin/catalog/travel-products/{productId}/itineraries?packageId=...&isActive=true pada workspace Departure, mengikuti permission catalog.itinerary.read.
- Setiap Meeting Point yang dipilih kini memiliki selector ItineraryVariant aktif. UI mempertahankan variant aktif existing, meminta penggantian bila variant lama sudah nonaktif, dan menolak save selama salah satu assignment yang dipilih belum memiliki variant. Ini mencegah konfigurasi Admin yang tersimpan tetapi tidak dapat dipakai Booking.
- UI mengingatkan Admin bahwa variant aktif harus ikut diterbitkan pada TravelProductRevision agar mapping tampil di katalog publik. Tidak ada perubahan kontrak D1–D10; implementasi mengikuti keputusan D1/D5 yang sudah disahkan.
- Validasi build/lint/typecheck/test exact-head wajib dijalankan setelah perubahan ini. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.190 — Itinerary variant Departure dan hasil CI

- UI Departure sekarang memuat daftar ItineraryVariant aktif per PricePackage menggunakan permission catalog.itinerary.read. Setiap Meeting Point yang dipilih wajib memiliki itinerary variant aktif sebelum disimpan; variant existing dipertahankan bila masih aktif dan harus diganti bila sudah nonaktif.
- Public Departure query telah diverifikasi mengikuti kontrak D5: hanya mapping yang mengikat package/MeetingPoint/itinerary aktif dan itinerary yang termasuk published TravelProductRevision yang diproyeksikan. UI memberi peringatan agar Admin menerbitkan revision produk setelah perubahan itinerary.
- Detail Departure sebelumnya dibersihkan sebelum membuka Departure berikutnya; kegagalan load tidak meninggalkan tampilan detail lama seolah-olah milik Departure baru.
- CI run 51161016399 SUCCESS pada exact HEAD 32db632a2a979105d93d152e504c6d9adf5852fa; lint, API/web build, typecheck, runtime checks, PostgreSQL assertions, dan seluruh Rush tests lulus. Perubahan tracker dan state-loading fix ini tetap perlu exact-head CI.
- Audit lanjutan menegaskan PublicBooking runtime belum tersedia: BookingModule hanya mendaftarkan CheckoutContextController/service, calculator, dan snapshot service; POST /public/bookings serta customer checkout UI masih belum diimplementasikan sebagaimana D5 §2.1 dan §2.3. Ini menjadi tahap berikutnya setelah exact-head verification.
- PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.191 — Konsistensi Add-on quantity tanpa batas maksimum

- CI run 51161573429 SUCCESS pada exact HEAD 6590fc5417a58f7964dc3e05b6f46365ddc748c6; selector ItineraryVariant pada Departure, build web, lint, typecheck, runtime checks, PostgreSQL assertions, dan seluruh Rush tests lulus.
- Audit BookingPriceCalculator menemukan ketidaksesuaian terhadap aturan Add-on yang disetujui: PER_UNIT dan PER_GUIDE menolak maxQuantity=null, padahal null berarti tidak ada batas maksimum. UI Admin sudah mengizinkan nilai null sebagai unbounded.
- Memperbaiki validasi calculator: minQuantity tetap wajib integer non-negatif; maxQuantity boleh null, atau integer >= minQuantity; quantity harus >= min dan hanya dibatasi upper bound bila maxQuantity terisi.
- Menambahkan unit test yang menghitung PER_UNIT dan PER_GUIDE dengan maxQuantity=null serta memastikan total tetap memakai integer minor units. Exact-head CI setelah perbaikan wajib dijalankan.
- PublicBooking runtime (POST /public/bookings dan customer checkout UI) masih menjadi gap terpisah sesuai D5 §2.1/§2.3. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.192 — Exact-head CI BookingPriceCalculator SUCCESS

- CI run 51162249473 selesai SUCCESS pada exact HEAD 15ac8bb085a94a879bd556f4e48bee76caf4e85e.
- Lulus Prisma schema/migrations dan PostgreSQL assertions, lint seluruh Rush projects, build API/database dan web, Finance importer runtime, encrypted backup runtime, typecheck seluruh workspace, serta seluruh test Rush termasuk unit test baru PER_UNIT/PER_GUIDE dengan maxQuantity=null.
- Perubahan terakhir yang diuji mencakup selector itinerary variant pada assignment Meeting Point Departure, reset detail saat berpindah Departure, serta koreksi kalkulator Add-on tanpa batas maksimum.
- Booking runtime tetap belum tersedia dan dicatat sebagai tahap implementasi berikutnya: POST /public/bookings, customer checkout form, dan public booking summary/access grant. Tidak ada klaim end-to-end checkout pada tahap ini.
- PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.193 — Audit awal identitas, audit trail, dan kesiapan Public Booking

- Pemeriksaan dilakukan pada exact PR head `e02c495ebdd6fe3e634c2d3bc31978312b4e5387`; tidak ada perubahan pada canonical D1–D10 dan tidak ada perubahan pada `main`.
- Fondasi identitas sudah tersedia: UUID primary key pada TravelProduct, Departure, Booking, BookingParticipant, PaymentObligation, PaymentAttempt, PaymentTransaction, dan entitas terkait. Business reference unik telah tersedia pada Departure, Booking, Participant, dan PaymentTransaction; TravelProduct belum memiliki business reference terpisah dari UUID/slug.
- AuditEvent sudah memiliki actor provenance, action, entity type/id, optional subject type/id, outcome, request_id, before/after, metadata, reason/legal basis, source IP, user agent, serta actor display-name snapshot. Audit append-only ditegakkan melalui database trigger dan role runtime; audit payload disanitasi oleh AuditService.
- Request middleware menerbitkan UUID per HTTP request dan `auditRequestContext` meneruskan request ID, source IP, dan user agent ke use case. Outbox menggunakan aggregate type/id dan deduplication key; kesinambungan correlation lintas request/worker/provider masih perlu diperiksa sebagai bagian audit coverage.
- Sampling service mutation mengonfirmasi AuditService digunakan pada Catalog/Pricing, TravelProduct, Scheduling/Departure, CMS source, Finance Adjustment/Reconciliation, Expense create, Crew Profile/Roster, Payment Exception, Refund Payout Exception, Identity lifecycle, Auth, MFA, dan Checkout Context. Expense void tidak memanggil AuditService secara langsung, tetapi migration trigger `guard_expense_void_lifecycle` membuat AuditEvent dalam transaksi yang sama dengan transisi RECORDED → VOIDED. Ini bukan temuan kehilangan audit.
- Audit coverage belum boleh dinyatakan lengkap: sisa controller/service dan setiap mutation path harus dicocokkan dengan kontrak D1–D10, termasuk CMS/media, privacy, payment/refund/booking yang belum aktif, worker, dan webhook.
- D5 `APIContracts.md` §2.0–2.3 telah diperiksa. Checkout Context, participant slots, kalkulator harga, price snapshot, capacity allocation, dan PaymentObligation service tersedia; Booking command orchestration, `POST /public/bookings`, public Booking summary/access grant runtime, serta customer checkout form belum tersedia. Halaman `/booking` saat ini adalah contact handoff dan `/booking/[reference]` masih menggunakan demo order lookup.
- Schema sudah menyediakan Booking, BookingParticipant, BookingPriceSnapshot, BookingRefundPolicySnapshot, BookingAddOn, PaymentObligation, CapacityAllocation, PublicCheckoutContext, PublicBookingAccessGrant, BookingStatusHistory, dan IdempotencyRecord. Implementasi harus memakai sumber ini dan menjaga satu transaksi atomik sesuai D5, tanpa membuat model paralel.
- Tahap berikut: selesaikan audit coverage penuh dan gap correlation; setelah audit lintas modul ditutup, implementasikan Booking command/backend dan integrasikan customer checkout frontend sesuai D5 §2.0–2.3. Jangan mengaktifkan PrivateTripRequest/Offer legacy/deferred atau payment manual.
- Tidak ada implementasi Booking yang diklaim selesai dan belum ada klaim E2E checkout. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.194 — Audit coverage lintas controller/service dan temuan audit-read / Outbox

- Pemeriksaan dilakukan pada exact PR HEAD `b10fa057c95884aa61801f6fb7653e0ecda5c077`; seluruh 46 service/worker source files dan 34 controller files di bawah `apps/api/src/modules` diinventarisasi. Tidak ada perubahan pada `main`.
- Mutation path aktif yang diperiksa pada Catalog/Pricing/TravelProduct, CMS/Page/SiteConfiguration/Team Directory, Media upload/visibility/runtime, Scheduling/Departure, Crew Profile/Roster, Identity/Auth/MFA/RBAC, Finance Adjustment/Reconciliation/Expense, Payment Exception, Refund Payout Exception, dan Checkout Context menulis AuditEvent melalui AuditService dalam transaksi sumber yang sama. Expense void adalah pengecualian implementasi langsung: database trigger `guard_expense_void_lifecycle` menulis AuditEvent secara atomik bersama RECORDED → VOIDED.
- BookingPriceSnapshotService, PaymentObligationService, CapacityAllocationService, dan PublicAccessGrantService merupakan helper/command ports, bukan endpoint mutation mandiri. Mereka tidak boleh menulis audit parsial sendiri; Booking orchestration yang akan menggabungkannya wajib membuat satu AuditEvent dalam transaksi checkout atomik sesuai D5.
- AuditReadController saat ini hanya menerapkan SessionAuthGuard + permission `audit.read`; AuditReadService hanya membaca/proyeksikan AuditEvent. Tidak ditemukan security-access telemetry terpisah pada Prisma schema, migration, service, atau middleware. PermissionsGuard menolak request sebelum service berjalan, sehingga request audit.read yang DENIED juga belum tercatat. Ini adalah gap terverifikasi terhadap D10 §9.2: setiap audit.read success/DENIED/FAILED harus menghasilkan minimal telemetry terpisah, tanpa AuditRecordPort/rekursi, dan endpoint fail-closed bila telemetry gagal.
- D10 §9.2 juga mensyaratkan telemetry append-only, integrity/sequence verification, least-privilege read, alert atas gap/tamper, retention/access policy terpisah, serta sequence yang tidak dapat diam-diam mundur saat restore. Implementasi saat ini belum memiliki sink/penyimpanan yang memenuhi persyaratan tersebut. Jangan mengklaim audit-read telemetry selesai atau menambah tabel pada database utama seolah-olah itu sudah memenuhi restore-independence.
- Worker Media Cleanup/Scan/Variant/Cache memakai actor SYSTEM_WORKER dengan identitas worker allowlisted dan request_id job stabil yang dibentuk dari Outbox message ID. HTTP mutation menggunakan request ID UUID dari middleware; tidak ditemukan penerimaan correlation ID dari client. Job reference saat ini memenuhi bentuk stable job reference D10 §9.2, tetapi hubungan root HTTP request → Outbox → worker belum disimpan sebagai satu end-to-end correlation chain.
- Outbox API contract D5 §7 sudah mendefinisikan GET queue, GET detail sanitized, dan POST replay DEAD_LETTER dengan permission `outbox.read`/`outbox.replay`, fresh MFA step-up, reason, Idempotency-Key, immutable event identity/payload/deduplication key. Pada source tree hanya ada OutboxService untuk enqueue; belum ada Outbox Admin controller/read/replay service. Ini gap implementasi operasional terpisah dan replay belum dapat diklaim tersedia.
- Tidak ditemukan Booking command controller/service, Booking summary controller, participant PII read endpoint, Payment webhook/Get Status controller, atau Privacy access/erasure controller. Karena jalur tersebut belum ada, tidak ada runtime full-NIK disclosure aktif yang bisa dinyatakan sudah diaudit; saat dibangun, sensitive read harus diaudit sebelum/bersama disclosure dan gagal tertutup bila audit gagal.
- Identitas Trip sudah memiliki UUID primary key yang unik dan stabil serta slug unik. UUID cukup sebagai internal identity/FK/audit target; business reference terpisah pada TravelProduct bukan prasyarat identitas teknis dan tidak ditambahkan tanpa kebutuhan operasional/keputusan Owner.
- D1–D10 pada branch memuat perubahan yang telah ada dibanding `main`; audit ini menggunakan kontrak branch terkini dan tidak mengedit dokumen kanonis. Perubahan skema/telemetry atau perluasan API hanya dilakukan setelah dependency restore-safe telemetry dan prioritas Outbox Admin diselesaikan.
- Tahap berikut: selesaikan keputusan/sink untuk audit-read telemetry yang restore-safe; implementasikan Outbox Admin read/replay beserta audit dan tests; kemudian lanjutkan Public Booking backend + frontend mengikuti D5 §2.0–2.3. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.195 — Keputusan Owner: backup/export dan pemulihan database tanpa layanan tambahan

- Owner menyetujui kemampuan backup/export dan pemulihan/import sebagai bagian Runtime Operations NUN ADVENTURE V1, menggunakan PostgreSQL tooling dan infrastruktur yang sudah tersedia; tidak menambahkan layanan pihak ketiga berbayar atau infrastruktur baru hanya untuk kebutuhan ini.
- Audit terhadap D9 §Backup dan Pemulihan menunjukkan kontrak kanonis sudah tersedia: recovery set PostgreSQL + Media Storage terenkripsi, manifest/checksum/HMAC, verifikasi artifact, controlled restore, quarantine, dan post-restore reconciliation. D9 §11 juga sudah menetapkan CLI lokal `backup:runtime create` dan `backup:runtime verify`. Karena keputusan Owner selaras dengan kontrak yang ada, D9 tidak perlu diubah.
- Implementasi aktual saat ini hanya menyediakan CLI `apps/api/src/commands/backup-runtime.ts` dengan `create` dan `verify`: PostgreSQL custom dump + archive Media Storage, AES-256-GCM per artifact, SHA-256, HMAC manifest, temporary plaintext directory berizin terbatas, dan maintenance confirmation. Recovery set saat ini berupa direktori tiga file, bukan satu file portabel; belum ada command restore/import. Verify hanya memeriksa autentikasi/integritas dan keterbacaan artifact, bukan restore drill.
- Belum ada bukti bahwa backup terjadwal, off-site copy, Admin CMS export/download/history UI, controlled restore command, post-restore quarantine/reconciliation automation, atau restore drill pada deployment NUN telah tersedia. Tidak boleh menyatakan backup production siap hanya berdasarkan CLI lokal atau CI runtime check.
- Rancangan implementasi yang disepakati: pertahankan CLI lokal sebagai jalur operasional utama; sediakan satu recovery-set file portabel agar Owner/operator dapat memindahkan dan mengunggahnya ke media penyimpanan yang sudah dimiliki; verifikasi sebelum pemulihan; sediakan import/restore hanya sebagai prosedur operator terkendali ke target terisolasi, bukan tombol restore bebas di CMS. Jangan menambahkan scheduler, worker, provider storage, service, atau infrastruktur baru. Upload/off-site copy dilakukan manual ke lokasi penyimpanan terpisah yang telah tersedia pada deployment; backup pada direktori VPS yang sama bukan off-site.
- Backup recovery set tetap mencakup PostgreSQL dan Media Storage sesuai D9; database-only export dapat disediakan sebagai kebutuhan portability hanya bila tidak menyalahi kebutuhan recovery set dan enkripsi. Recovery set database/media tidak boleh diklaim snapshot atomik lintas PostgreSQL/filesystem; manifest harus mencatat titik/cakupan dan prosedur restore wajib memeriksa split-point.
- Restore tidak boleh menimpa satu-satunya database/media sehat. Operator menghentikan ingress dan worker penulis, memulihkan ke target/volume terisolasi, memverifikasi schema/migration, secrets/keys, session invalidation, Owner/RBAC/MFA, AuditEvent/Outbox, media, Legal Hold/retention, dan external provider side effects; layanan tetap quarantine/non-public sampai seluruh pemeriksaan wajib dan sign-off selesai. Tidak ada upload backup atau tombol restore bebas melalui CMS.
- Batas audit-read telemetry: backup independen adalah mekanisme recovery pada titik waktu backup, bukan append-only journal per-request. V1 tidak membangun RCJ/sink eksternal dan tidak menjamin telemetry pasca-backup bertahan setelah restore ke snapshot lama; keterbatasan ini tetap eksplisit sesuai D9 §9. D10 audit-read telemetry tidak boleh ditandai selesai hanya karena backup tersedia.
- Berikutnya: audit acceptance/test yang sudah ada dan implementasi CLI portable bundle + restore/import operator-controlled beserta negative/security tests; setelah itu integrasikan permintaan export/download dan status ke frontend Admin hanya jika kontrak API/permission D5 dan D7 sudah ada atau diselaraskan tanpa menambah jalur restore CMS. Tambahkan bukti manual off-site copy dan restore drill pada environment staging/VPS sebelum go-live. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.196 — Perubahan keputusan Owner: backup dan restore melalui CMS

- Owner mengubah keputusan sebelumnya pada §9.195: proses backup dan pemulihan harus dapat dimulai serta dipantau dari CMS, termasuk upload satu file recovery set, pemeriksaan, review, konfirmasi eksplisit, dan hasil restore; Owner tidak diwajibkan menjalankan terminal atau coding. Tidak ada role Operator baru dan tidak ada layanan berbayar/infrastruktur tambahan yang boleh ditambahkan tanpa kebutuhan yang terbukti.
- Audit kontrak pada PR HEAD `244081f1468cfb4841d406b7667caf360dc0512a` menemukan D9 §5.1–§6 hanya mengizinkan manual export/download CMS dan D9 §7 secara eksplisit melarang upload backup/tombol restore CMS. D5 belum memiliki API backup/restore; D7 belum memiliki workspace Backup & Pemulihan; permission Owner khusus belum didefinisikan. Perubahan ini adalah keputusan Owner baru sehingga kontrak kanonis terkait harus diselaraskan sebelum route/UI diaktifkan.
- Runtime saat ini hanya memiliki CLI create/verify, recovery set tiga file, dan tidak memiliki restore command atau portable archive. Backup mengharuskan maintenance confirmation; CI hanya memeriksa backup artifact, belum melakukan restore drill.
- Pemeriksaan runtime menunjukkan PrismaService membuat pool dari `DATABASE_URL` saat startup; media/identity workers memiliki timer dan sebagian memakai koneksi database terpisah. Tidak ditemukan deployment supervisor/orchestrator atau shared-volume contract yang membuktikan semua API/worker instance dapat dihentikan/dikoordinasikan dari satu request CMS. D9 recovery saat ini mensyaratkan ingress, worker, dan side effect dihentikan, pemulihan ke target terisolasi, quarantine, session invalidation, dan rekonsiliasi provider/Legal Hold.
- Restore CMS tidak boleh diimplementasikan sebagai `pg_restore` langsung ke database aktif atau sebagai upload MediaAsset biasa. Sebelum eksekusi restore diaktifkan, desain wajib membuktikan: single-writer/maintenance fencing lintas API dan seluruh worker; upload stream ke private persistent backup root dengan limit; archive path/link/size-bomb defense; manifest/HMAC/AES-GCM/installation/key verification; restore ke database dan media staging terisolasi; swap/rollback yang aman; reconnect/restart semua DB pools; quarantine; serta post-restore Owner/RBAC/MFA/session/AuditEvent/Outbox/media/Legal Hold/provider reconciliation. Jika deployment tidak memenuhi prasyarat, CMS harus menolak restore secara fail-closed dan menjelaskan bahwa instalasi belum mendukungnya.
- Arah implementasi: CMS Owner-only untuk create/export/download, upload/preflight/preview, explicit restore confirmation dengan fresh MFA + reason, progress/status, dan history; backend mengorkestrasi proses menggunakan fasilitas host yang sudah tersedia. Tidak ada general CMS Admin restore permission, public backup URL, raw manifest/credential exposure, automatic scheduler, paid storage provider, atau role baru. Existing database/media sehat harus dipertahankan sampai target restore tervalidasi; status job/maintenance tidak boleh hanya bergantung pada database yang sedang dipulihkan.
- Canonical update yang diperlukan: D9 backup/restore workflow dan batas deployment; D5 route/DTO/permission contract; D7 Owner workspace UX; D8 permission + MFA/audit boundary; D10 security, failure, recovery, and acceptance tests. D1–D4/D6 hanya diubah jika audit menunjukkan model/domain/schema/architecture contract baru memang diperlukan; hindari tabel paralel atau infrastruktur spekulatif.
- Belum ada implementasi CMS restore, portable bundle, atau restore drill yang diklaim selesai. PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Lanjutkan audit feasibility dan sinkronisasi D1–D10 sebelum implementasi, lalu validasi seluruh API/frontend dan exact-head CI.

### 9.197 — Sinkronisasi kontrak Owner-only Backup & Pemulihan CMS

- Berdasarkan keputusan Owner pada §9.196, kontrak D9 diubah dari operator-only restore menjadi CMS-managed controlled restore oleh Owner: upload satu recovery bundle, verification/preflight, review, explicit confirmation, backend maintenance fence + safety backup + isolated staging + controlled swap/rollback, quarantine, dan Owner post-restore sign-off.
- D5 kini mendefinisikan endpoint backup/history/download, restore upload/status/confirm/sign-off, permission, idempotency, step-up, no-store, dan error codes. D7 menambahkan Owner workspace `/system/backup`, termasuk warning kehilangan data setelah snapshot dan recovery-only UI. D8 menambahkan permission `system.backup.read/create/download/restore` yang hanya berada pada OWNER dan non-delegable. D10 menambahkan acceptance untuk archive security, authorization, maintenance fencing, staging/swap/rollback, reconnect, quarantine, browser E2E, dan staging restore drill.
- D1–D4/D6 tidak diubah karena desain tahap ini tidak menambah domain business entity atau schema database baru; durable restore/control state direncanakan berada pada private persistent recovery root di luar database yang dipulihkan. Implementasi harus membuktikan ini dan tidak boleh memakai DB yang sedang di-restore sebagai satu-satunya sumber status.
- Deployment preflight sengaja membatasi CMS restore ke satu API process dengan worker in-process, local persistent Media Storage, shared private backup/control root, dan PostgreSQL staging/swap capability. Multi-instance/worker terpisah, external media adapter, atau privilege PostgreSQL yang tidak memadai harus fail-closed; tidak boleh ada direct overwrite ke active DB.
- Belum ada route, UI, permission migration, bundle, restore orchestrator, atau restore drill yang diimplementasikan. Kontrak kanonis kini menjadi sumber implementasi; D9 §Backup dan Pemulihan adalah otoritas runbook, D5 API, D7 UI, D8 security, D10 acceptance. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.198 — Recovery bundle portabel satu file

- CLI backup tetap mempertahankan recovery set internal tiga artefak terenkripsi dan kini juga menghasilkan satu file portabel `.zcbak` yang berisi tepat manifest + encrypted PostgreSQL dump + encrypted Media Storage archive. File dibuat dengan mode 0600 dan output mencakup ukuran serta SHA-256 bundle.
- Perintah verify kini menerima direktori recovery set lama maupun file portabel. Bundle diperiksa terhadap exact entry allowlist, duplicate/extra/missing entries, tipe entry regular-file saja, lalu diekstrak ke temporary private directory sebelum HMAC, AES-GCM, checksum, pg_restore readability, dan media archive checks berjalan.
- CI runtime check diperluas untuk membuat bundle, memverifikasi bundle asli, menyalin bundle ke path terpisah, lalu memverifikasi salinannya sebagai portability smoke test. Ini belum menguji upload CMS atau actual restore.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.199 — Worker quiescence untuk maintenance backup/restore

- Lima worker yang berjalan di dalam proses API kini menyediakan pause/resume lifecycle: Media Scan, Media Cleanup, Media Variant, Media Cache Invalidation, dan Identity Email Delivery. Pause menghentikan timer/claim baru, menunggu batch aktif hingga 120 detik, dan worker media memutus dedicated DB pool; timeout menggagalkan maintenance secara fail-closed.
- Worker di-export melalui module masing-masing agar System Backup coordinator dapat menghentikan dan mengaktifkannya kembali secara terkoordinasi. Prisma main pool tetap menjadi tanggung jawab coordinator terpisah.
- Perubahan ini belum mengaktifkan maintenance HTTP gate, backup CMS, restore staging/swap, atau end-to-end worker orchestration. Unit/integration tests dan exact-head CI masih wajib.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.200 — Fondasi maintenance fence dan workload coordinator

- AppModule kini mendaftarkan SystemBackupModule sebagai pemilik service maintenance/workload orchestration. Main API middleware menerapkan maintenance fence sebelum route dipanggil; service menyimpan marker di private BACKUP_STORAGE_ROOT di luar database target, melacak request aktif, dan menolak request normal saat maintenance/quarantine.
- RuntimeWorkloadCoordinator mengoordinasikan lima worker in-process dan PrismaService: pause worker, drain batch, disconnect/reconnect main DB pool, lalu resume worker secara eksplisit. Worker export sebelumnya menjadi dependency module coordinator.
- Ini masih fondasi: worker startup quarantine check, actual backup job orchestration, CMS controllers, recovery capability, restore CLI staging/swap, and sign-off belum tersedia. Marker yang tertinggal setelah crash harus tetap fail-closed; belum ada automatic recovery/resume.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.201 — Maintenance startup fail-closed

- RuntimeMaintenanceService tidak menggagalkan startup development/test ketika BACKUP_STORAGE_ROOT belum diprovisioning; jika root tersedia, marker malformed atau unreadable tetap fail-fast. Selama restore marker aktif, middleware hanya melewatkan health dan recovery-status/sign-off; backup history polling hanya tersedia saat mode BACKUP.
- Database package mengekspor `isRuntimeMaintenanceActive`; PrismaService tidak membuka pool database saat startup bila persistent maintenance marker aktif. Ini mencegah API startup/recovery process membuka koneksi ke database yang mungkin sedang berada di fase swap. Recovery coordinator harus melakukan explicit reconnect setelah staging/swap selesai.
- Ini belum menyelesaikan startup quarantine untuk seluruh worker; worker marker check menjadi langkah berikutnya. Belum ada controller atau restore CLI.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.202 — Worker startup mengikuti maintenance marker

- Semua lima worker memeriksa persistent maintenance marker sebelum membuka koneksi/menjalankan batch pada startup. Bila marker BACKUP/RESTORE tertinggal setelah restart, worker tetap paused; tidak ada email/provider side effect atau media job yang dijalankan sebelum recovery coordinator menghapus marker dan memanggil resume.
- PrismaService juga melewatkan koneksi awal selama marker aktif. Ini menjaga startup tetap berada pada jalur recovery-only ketika database mungkin sedang dipulihkan. Koneksi normal hanya dibangun ulang secara eksplisit oleh coordinator setelah target tervalidasi.
- Belum ada restore journal recovery otomatis, controller recovery-only, atau CMS job flow. CI exact-head masih diperlukan.

### 9.203 — Backup manifest v2 mempertahankan PostgreSQL ACL

- Review sebelum implementasi restore menemukan CLI v1 memakai `pg_dump --no-owner --no-acl`. Restore v1 akan kehilangan grants PostgreSQL sehingga runtime role yang least-privilege dapat kehilangan akses atau dipaksa menerima privilege berlebihan. Karena itu backup baru beralih ke manifest `zirocraft-backup-v2` dan tetap menyertakan ACL/grant, tanpa menyimpan ownership asli.
- Verifikasi tetap menerima manifest v1 sebagai arsip yang integrity-nya dapat diperiksa, tetapi menandai `restoreCompatible=false`; hanya v2 yang dapat diterima oleh restore. CI/acceptance harus membuktikan ACL roles tetap ada dan restore target mempertahankan grant runtime yang tepat.
- Perubahan ini mencegah direct DB restore dengan privilege yang salah. Belum ada restore CLI staging/swap.

### 9.204 — Koreksi kontrak backup manifest dan batas V1

- Audit menemukan kontrak D9 §11 masih menyebut backup CLI sebagai tahap pertama dan menyebut CMS history/restore orchestrator sebagai future capability, bertentangan dengan keputusan Owner dan perubahan D5/D7/D8. D9 kini menetapkan CMS Owner manual backup/restore sebagai V1; scheduler/off-site replication otomatis/alerting eksternal/automatic retention tetap di luar scope.
- Manifest v2 wajib mencatat application version dan latest applied Prisma migration/schema version, serta mempertahankan PostgreSQL ACL/grants. `BACKUP_DATABASE_URL` adalah credential restore-only per instalasi, tidak superuser, secret-manager only; jika provider tidak memberi privilege minimum staging/swap/drain, CMS restore unavailable.
- Backup v1 lama tetap bisa diverifikasi sebagai arsip, tetapi tidak dapat dipakai restore karena tidak menyimpan ACL/grants. Backup baru v2 menjadi satu-satunya format restore-compatible, dengan installation/schema compatibility check.

### 9.206 — Enforcement non-delegable permission System Backup

- IdentityLifecycleService kini mengecualikan seluruh `system.backup.*` dari permission catalog dan assignment list Admin serta menolak grant/revoke per-user untuk kode tersebut. Ini menegakkan keputusan D8 bahwa capability backup/restore hanya berasal dari role OWNER, bukan sekadar disembunyikan pada UI.
- Migration berikutnya menambahkan empat permission backup/read/create/download/restore ke role OWNER system saja; tidak ada row Admin dan tidak ada perubahan role manusia.

### 9.207 — API download backup memakai POST

- Download recovery bundle menggunakan POST dengan reason pada body, CSRF, dan fresh MFA step-up; tidak memakai GET query reason agar keterangan operasional tidak masuk access log/URL. File dikirim sebagai private no-store stream, bukan URL permanen.

### 9.208 — Worker resume phase pada maintenance release

- Maintenance marker kini memakai phase `RESUMING`: HTTP fence tetap aktif, tetapi helper startup worker mengizinkan workload coordinator membuka kembali worker setelah operasi dan audit selesai. Setelah seluruh worker berhasil resume, coordinator menghapus marker dan membuka traffic.
- Bila audit, resume, atau pelepasan marker gagal, phase dikembalikan ke `QUARANTINED`; marker tetap di luar database dan menahan HTTP traffic/worker startup. Ini mencegah worker tetap paused setelah marker dihapus atau berjalan sebelum restore/backup dinyatakan siap.

### 9.209 — Penanganan partial worker pause/resume

- RuntimeWorkloadCoordinator tidak lagi mencoba resume worker di tengah maintenance bila salah satu pause gagal. SystemBackupService menandai worker lifecycle sebagai perlu dipulihkan sebelum memulai pause, lalu hanya membuka fase RESUMING setelah seluruh operasi/audit selesai. Partial resume memicu pause ulang seluruh worker dan quarantine; kegagalan melepas marker juga mengembalikan worker ke paused state.

### 9.210 — Prisma tetap tersedia untuk inspeksi backup quarantine

- Prisma startup kini hanya melewatkan koneksi saat marker mode RESTORE aktif (fase selain RESUMING). Pada mode BACKUP, database tidak dipulihkan dan tetap aman untuk autentikasi Owner serta pemeriksaan status job; worker tetap paused dan maintenance middleware tetap menolak traffic normal.
- Ini memungkinkan Owner melihat backup job yang tertinggal setelah restart tanpa membuka traffic bisnis. Restore quarantine tetap tidak membuat koneksi Prisma sampai coordinator menyatakan target database siap.

### 9.211 — Owner CMS backup workspace (backup API)

- Frontend menambahkan menu `/dashboard/system-backup` yang hanya muncul bila session memiliki `system.backup.read`, halaman status/riwayat, permintaan backup dengan reason + fresh MFA step-up, polling status, dan POST download private binary stream dengan reason + fresh MFA. API client menambahkan helper binary POST yang tetap membawa CSRF token dan no-store.
- Halaman ini belum menampilkan upload/restore sampai restore preflight, upload verification, controlled restore CLI, and recovery sign-off APIs selesai; tidak ada tombol restore palsu atau yang belum didukung backend.

### 9.212 — Post-restore session and side-effect quarantine

- Restore CLI kini mencabut seluruh active staff sessions, PublicBookingAccessGrant, dan PublicPrivateTripRequestAccessGrant pada database hasil restore sebelum API reconnect. Owner menggunakan recovery-only capability cookie yang akan ditambahkan pada API layer; sesi normal harus login ulang setelah release.
- Seluruh OutboxMessage berstatus PENDING di snapshot hasil restore dipindahkan ke DEAD_LETTER dengan `RESTORE_RECONCILIATION_REQUIRED`, lease dibersihkan, dan jumlahnya dicatat pada restore journal/output. Worker tidak mengirim ulang side effects secara otomatis; Owner/Admin melakukan rekonsiliasi lalu replay secara eksplisit sesuai D5.
- `BACKUP_RESTORE_TOPOLOGY_CONFIRMED=true` menjadi konfirmasi deployment tambahan di samping `BACKUP_RESTORE_ENABLED=true`; kedua flag harus false by default dan hanya aktif setelah single-instance/persistent local storage preflight.

### 9.213 — CMS restore upload, preflight, recovery capability

- Backend Restore service menambahkan upload recovery bundle privat, SHA-256, format/HMAC/AES verification, app/schema compatibility, restore preflight (BACKUP_DATABASE_URL privilege/topology/local-media checks), idempotency, dan durable restore job journal.
- Confirm memerlukan Owner permission, CSRF, fresh MFA, reason, dan exact phrase `RESTORE <backupId>`. Backend mengeluarkan recovery-only HttpOnly/Secure/SameSite=Strict capability cookie; selama restore, hanya health, recovery-status, sign-off, dan recovery-rollback yang melewati maintenance fence.
- Restore berjalan in-process setelah worker pause dan Prisma disconnect; restore CLI melakukan staging DB/media, safety backup, controlled swap/rollback, session + public grant revocation, serta pending Outbox quarantine. API reconnects only after SWAP_COMPLETE, lalu menunggu checklist Owner sign-off. Rollback dari recovery capability mengembalikan database/media sebelumnya.
- Sign-off memerlukan delapan checklist attestations dan validasi bahwa actor masih merupakan active OWNER dengan MFA verified pada restored DB; audit event ditulis sebelum workers resumed dan maintenance marker dilepas. Old database/media dan safety backup dipertahankan.

### 9.214 — D5/D7/D9/D10 sinkronisasi CMS restore

- Kontrak D5 dilengkapi restore list, recovery-status, recovery-rollback, idempotency confirmation, dan same-origin recovery capability; D7 menetapkan multipart upload, preflight, progress, sign-off checklist, serta rollback. D9 kini menetapkan restore role minimum (non-superuser owner/migration role + CREATEDB + pg_signal_backend), explicit topology flags, staged DB/media swap, safety backup, journal recovery, session/grant revocation, Outbox quarantine, dan Owner sign-off. D10 memuat acceptance staging/rollback/crash-recovery/CMS security.
- Implementasi belum dinyatakan siap production: CI exact-head, unit/integration tests untuk in-process CLI, PostgreSQL staging/swap, crash phases, and browser E2E masih harus diselesaikan sebelum mengaktifkan `BACKUP_RESTORE_ENABLED`/`BACKUP_RESTORE_TOPOLOGY_CONFIRMED` pada deployment.

### 9.215 — Recovery maintenance backup melalui CMS

- Backup yang terputus ketika maintenance aktif kini dapat dipulihkan dari CMS oleh Owner melalui `POST /admin/system-backups/{backupId}/recover`, dengan reason + fresh MFA. Backend memverifikasi bundle yang terbentuk (jika ada), menulis AuditEvent, baru mengubah marker ke RESUMING, menjalankan worker, dan melepas maintenance.
- UI menampilkan tindakan `Pulihkan maintenance` untuk job QUARANTINED; tidak memerlukan terminal. Jika verifikasi/audit/worker resume gagal, marker tetap QUARANTINED.
- `SystemBackupView` kini menampilkan Owner recovery untuk backup QUARANTINED, dan restore upload/verification/confirm/status/sign-off/rollback. UI menyimpan hanya restore job ID (bukan capability) agar halaman dapat dilanjutkan; recovery capability tetap pada HttpOnly cookie. CI pada exact head terbaru masih menunggu dan tidak ada restore staging/rollback test yang boleh diklaim lulus sebelum dijalankan.

### 9.216 — Exclusive maintenance lock dan UX progres upload recovery bundle

- Review restore concurrency menemukan bahwa penulisan marker memakai temporary file + rename dapat memungkinkan dua request restore/backup bersamaan menimpa marker satu sama lain. `RuntimeMaintenanceService.enter()` kini membuat marker persistent menggunakan exclusive file creation (`wx`), sehingga hanya satu job yang dapat memperoleh maintenance lock; marker existing tidak dapat ditimpa oleh instance yang belum memuat state.
- Menambahkan Vitest untuk dua pemanggilan maintenance enter yang bersamaan dan untuk memastikan marker karantina yang sudah ada tidak tergantikan.
- CMS restore upload kini menggunakan XHR helper yang tetap membawa cookie credentials, CSRF token, dan `Idempotency-Key`; UI menampilkan persentase upload dan memisahkan status transfer dari pemeriksaan keamanan setelah transfer selesai.
- Exact-head CI sebelumnya pada `d3cbdd0a61bdefe3b8a5635bee21cd01f1ed30f4` SUCCESS, termasuk test restore PostgreSQL staging, rollback, finalization, lint, build, typecheck, dan seluruh test suite. Perubahan upload-progress pada commit setelahnya masih menunggu exact-head CI.
- Audit lanjutan masih perlu menutup pemulihan job restore yang tertinggal pada state QUEUED/RUNNING setelah crash sebelum marker berhasil dibuat; jangan mengklaim recovery-crash lifecycle selesai sebelum jalur tersebut memiliki perilaku aman dan test.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.217 — Recovery untuk restore yang terhenti sebelum swap

- Startup recovery kini memeriksa job restore `QUEUED`/`RUNNING` ketika tidak ada maintenance marker. Jika tidak ada journal untuk job tersebut, backend menandainya `FAILED` dengan safe code `SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP`, mencatat AuditEvent, dan mempertahankan file bundle agar Owner dapat meninjau serta mengonfirmasi ulang dengan fresh MFA, reason, exact phrase, dan Idempotency-Key baru.
- Retry hanya tersedia untuk kegagalan yang terbukti terjadi sebelum journal/swap. State `QUARANTINED` atau journal non-terminal tanpa maintenance marker membuat startup fail-closed. Journal terminal dari restore sebelumnya tidak salah dianggap milik job restore baru.
- Menambahkan unit tests untuk queued job tanpa marker/journal, terminal journal milik restore sebelumnya, dan orphan non-terminal journal. CI restore script juga membersihkan membership `pg_signal_backend` dan memakai run identity eksplisit agar fixture tidak meninggalkan role.
- D5/D7/D10 diselaraskan untuk retry pre-swap yang terbatas; tidak ada retry/bypass pada kondisi swap/rollback yang tidak pasti.
- Exact-head CI pada `c7fe19d011cfcb5bc91569d4497b7f8197330b02` SUCCESS. Perubahan recovery pre-swap dan test baru pada commit setelahnya masih menunggu exact-head CI.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.218 — Koreksi fail-closed orphan journal dan CI restore fixture

- Review startup recovery diperketat: setiap non-terminal restore journal tanpa maintenance marker kini membuat startup fail-closed, termasuk ketika job record hilang atau sudah bukan QUEUED/RUNNING. Journal terminal dari restore yang sama menyelaraskan job status final; journal terminal dari restore sebelumnya tidak menghalangi job baru.
- CI restore fixture sebelumnya gagal sebelum restore test karena deklarasi ROLE terhapus saat pembaruan RUN_ID. Script diperbaiki untuk mendeklarasikan ROLE kembali; cleanup juga mencabut membership `pg_signal_backend` sebelum DROP ROLE.
- Unit test orphan journal kini mencakup kondisi tanpa job record, agar fail-closed tidak bergantung pada adanya restore job file.
- CI run pada commit `de79a8ad2ca61fa93ae13801bc22488a330b3ab6` gagal pada langkah awal restore fixture (`ROLE: unbound variable`), bukan pada build atau runtime restore. Perbaikan pada commit ini masih menunggu exact-head CI.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.219 — Exact-head CI dan sinkronisasi runbook crash recovery

- D9 §Backup & Pemulihan kini mendefinisikan konsistensi maintenance marker + restore journal pada startup: journal non-terminal tanpa marker fail-closed; job pre-swap tanpa marker/journal menjadi FAILED yang diaudit dan dapat dikonfirmasi ulang oleh Owner; journal terminal dari restore sebelumnya tidak menghalangi job baru.
- CI #51191337328 pada exact commit `379ef72d5b499461dd6a19245456319aa1c8d294` SUCCESS: Prisma validation/migrations, seluruh PostgreSQL assertions, lint, API/web build, backup encrypted bundle verification, isolated PostgreSQL restore + rollback + finalization, typecheck, dan seluruh Rush tests termasuk interrupted restore startup recovery.
- CI fixture cleanup telah diperbaiki: role restore test dideklarasikan eksplisit, `pg_signal_backend` membership dicabut sebelum role dihapus, dan test berhasil menyelesaikan cleanup.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Staging/VPS browser restore drill dan production deployment preflight tetap merupakan release gate yang belum dibuktikan oleh synthetic CI.

### 9.220 — Owner CMS browser E2E dan penyelesaian restore session pointer

- Browser E2E Playwright kini menguji dashboard Owner secara nyata melalui Next production server + browser Chromium dan mock API terisolasi: create backup, protected download, multipart upload, exact backup-ID restore confirmation, recovery progress, HttpOnly/Secure/SameSite=Strict capability cookie, delapan checklist sign-off, dan deployment-preflight unavailable yang tidak boleh menampilkan aksi confirm.
- Browser E2E menemukan bug pada UI: confirm restore menyimpan job ID di `localStorage`, tetapi sign-off/rollback sebelumnya menghapus key dari `sessionStorage`. Akibatnya restore yang sudah RELEASED dapat tetap dipoll setelah reload, sementara recovery cookie sudah dicabut. Kedua terminal action kini menghapus key dari storage yang benar (`localStorage`). Test reload memastikan tidak ada polling recovery terhadap job yang sudah selesai.
- CI membangun web dengan API mode, memasang Chromium melalui Playwright versi pinned tanpa menambah runtime/dependency aplikasi, lalu menjalankan browser E2E sebelum restore integration test. Tidak ada live production restore; API browser test disimulasikan, sementara PostgreSQL restore/rollback tetap dibuktikan oleh integration script terpisah.
- D9/D10 tidak diubah: kontrak Owner CMS dan acceptance browser E2E sudah ada. Staging/VPS drill tetap wajib untuk membuktikan file recovery nyata, database/media deployment, key custody, provider reconciliation, dan sign-off pada instalasi NUN.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Perubahan ini menunggu exact-head CI.

### 9.221 — Pin browser E2E CI runner to supported Ubuntu

- First browser E2E CI attempt (#51193933297) built the API/web and passed earlier quality checks but stopped at Playwright browser dependency installation: the moving `ubuntu-latest` runner had advanced to Ubuntu 26.04, which Playwright 1.58.2 did not yet support for `install --with-deps`. This was an environment compatibility failure before the browser test executed, not an application/test assertion failure.
- CI runner is now pinned to `ubuntu-24.04`, a supported and deterministic Playwright host. Chromium installation remains pinned to Playwright 1.58.2. Exact-head rerun is required.
- PR #177 remains OPEN/DRAFT; `main` unchanged.

### 9.222 — Optimasi instalasi Chromium pada CI Browser E2E

- CI #4545 pada exact commit `ea360334cfe4e5709d54073bc275e33a67cd4de7` tertahan pada step instalasi Chromium Playwright 1.58.2 selama sekitar 27 menit; pengujian browser dan langkah CI setelahnya belum dimulai. Log job tidak tersedia untuk memastikan apakah hambatan berasal dari unduhan browser atau pemasangan dependensi OS.
- Workflow CI diperbaiki dengan cache binary Chromium pada `~/.cache/ms-playwright`, tetap menggunakan Playwright 1.58.2 yang dipin, menghapus `--with-deps` agar instalasi browser tidak menjalankan pemasangan paket OS/apt berulang, dan memberi batas waktu 8 menit pada proses instalasi agar CI tidak menunggu tanpa batas.
- Browser E2E Owner CMS tetap dipertahankan. Runner tetap `ubuntu-24.04`; jika runner ternyata kekurangan library sistem, kegagalan akan terlihat eksplisit saat browser diluncurkan dan dependensi yang benar-benar dibutuhkan dapat ditambahkan secara terarah, bukan menjalankan instalasi dependensi OS yang tidak terbatas.
- Exact-head CI setelah perubahan ini wajib memverifikasi cache miss pertama, instalasi Chromium, Browser E2E, restore integration, typecheck, dan seluruh Rush tests. Cache hanya mempercepat run berikutnya dan tidak menggantikan pengujian.
- Tidak ada perubahan D1–D10 atau kode runtime aplikasi. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.223 — Gunakan Google Chrome bawaan runner untuk Browser E2E

- CI #4545 pada commit `ea360334cfe4e5709d54073bc275e33a67cd4de7` dan rerun optimasi cache pada commit `fd0980ef2b8c59b1956a4706ae7c08f772ec921a` sama-sama tertahan pada langkah instalasi browser Playwright; log unduhan tidak tersedia dari GitHub Actions (endpoint log mengembalikan `BlobNotFound`), sehingga penyebab jaringan/CDN spesifik tidak dapat dipastikan.
- Pemeriksaan image manifest resmi GitHub-hosted runner `ubuntu-24.04` menunjukkan Google Chrome, ChromeDriver, dan Chromium telah disediakan oleh runner. Mengunduh browser Playwright lagi tidak diperlukan.
- Browser E2E sekarang meluncurkan Google Chrome bawaan melalui Playwright `channel: 'chrome'`. Workflow menghapus instalasi Chromium dan cache browser Playwright, lalu melakukan preflight `command -v google-chrome` dan mencetak versi browser sebelum test. Playwright tetap dipin ke 1.58.2 dan skenario Owner CMS tetap berjalan di browser sungguhan.
- Pendekatan ini menghilangkan download browser tambahan dan menghindari cache yang tidak pernah dapat terisi ketika langkah instalasi pertama macet. Jika versi Chrome bawaan ternyata tidak kompatibel atau binary tidak tersedia, preflight/launch akan gagal secara eksplisit sehingga dapat diperbaiki berdasarkan error nyata.
- Exact-head CI wajib membuktikan preflight Chrome, Browser E2E, restore integration, typecheck, dan seluruh Rush tests. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.224 — Perbaikan working directory browser E2E Backup & Restore

- CI #4547 (run ID `51201915908`) pada exact head `f2e4352346a56a6552b5eef09b6e383b9bd9b69f` gagal pada browser E2E setelah lint, PostgreSQL assertions, build API/web, dan verifikasi Google Chrome berhasil.
- `rush build` menjalankan project `@zirocraft/travel-web` dari `apps/web`, sehingga output Next.js berada di `apps/web/.next`. Script E2E sebelumnya menjalankan `next start` dari root repository; Next.js lalu mencari `.next` di lokasi yang salah dan gagal dengan `Could not find a production build` serta `NEXT_SERVER_EXITED_BEFORE_READY`.
- Script kini memakai path absolut CLI Next.js dan `cwd: apps/web`, sesuai direktori project/build. Cakupan browser test dan assertion tetap dipertahankan.
- Log PostgreSQL `Reconciliation exceeds net canonical source amount` berasal dari skenario negatif yang diuji; step assertion terkait sukses dan bukan penyebab job gagal.
- Exact-head CI setelah koreksi wajib diperiksa. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.224 — Browser E2E menunggu backup asynchronous siap diunduh

- CI #4548 (run ID `51202477317`) pada exact commit `d5bdfec918e01eda5baa5bdd3b5b67c0672bb1e5` berhasil membangun API dan web, memigrasikan serta memeriksa PostgreSQL 18.7, dan memulai Next.js production server dari direktori `apps/web`. Chrome 158 juga terdeteksi.
- Browser E2E gagal karena mock POST create mengembalikan job berstatus `QUEUED`, sementara test langsung mengklik tombol unduh yang memang disabled sampai worker menyelesaikan backup. Ini adalah ketidaksesuaian simulasi asynchronous pada test, bukan kegagalan browser atau aplikasi produksi.
- Mock API kini memodelkan transisi job `QUEUED` → `SUCCEEDED` saat polling daftar backup. Browser test menunggu tombol unduh benar-benar enabled sebelum melanjutkan protected download; tidak ada assertion keamanan atau validasi alur yang dihapus.
- Exact-head CI setelah koreksi ini wajib; restore integration, typecheck, dan seluruh test workspace belum berjalan pada run yang gagal karena job berhenti di browser E2E.

### 9.225 — Browser E2E recovery-cookie SameSite assertion normalization

- CI #4549 pada exact head `1e3d6eb97ca3914f85c80de3650e09e426919495` berhasil melewati seluruh build, migrasi/schema checks, lint, dan memulai Chrome browser E2E. Backup asynchronous/download dan alur restore sudah berjalan sampai Owner sign-off.
- Kegagalan tunggal terjadi pada assertion atribut cookie recovery: browser mengirim cookie capability yang diperlukan untuk recovery-status, tetapi test membandingkan representasi enum `sameSite` dengan string berhuruf kapital secara case-sensitive. Ini merupakan mismatch representasi pada test, bukan indikasi cookie tidak digunakan.
- Assertion kini menormalkan nilai SameSite ke lowercase, tetap mewajibkan HttpOnly, Secure, dan SameSite=Strict. Pesan kegagalan juga menyertakan atribut cookie aktual untuk diagnosis tanpa mengekspos nilai token.
- Exact-head CI wajib mengonfirmasi browser E2E serta semua tahap restore integration, typecheck, dan seluruh test workspace.

### 9.226 — Browser E2E menggunakan secure localhost origin untuk recovery capability cookie

- CI #4550 (run ID `51276079170`) pada exact head `eefe4fbdee4186dc06a435f7c1b50b24c5ceb567` gagal di browser E2E karena cookie `__Host-nun-restore` tidak tersimpan di browser (hasil inspeksi Playwright `null`), bukan karena nilai SameSite yang berbeda kapitalisasi. Catatan diagnosis pada §9.225 dikoreksi: normalisasi SameSite saja tidak menjelaskan kegagalan tersebut.
- Browser E2E sebelumnya mengakses API dan Next.js melalui origin HTTP berbasis alamat IP loopback `127.0.0.1`, sementara recovery capability wajib menggunakan cookie prefix `__Host-` dengan atribut Secure. Test kini menggunakan hostname `localhost` untuk kedua origin; server tetap hanya bind ke loopback. Ini mempertahankan cookie Secure, HttpOnly, Path=/, dan SameSite=Strict tanpa menurunkan kontrol keamanan.
- Assertion cookie tetap ketat: browser harus menerima cookie `__Host-nun-restore` dengan HttpOnly, Secure, dan SameSite=Strict. Tidak ada pemeriksaan keamanan yang dihapus atau dilonggarkan.
- Verifikasi wajib pada exact-head CI berikutnya; jika browser masih tidak menerima cookie, diagnosis harus dilanjutkan dari Set-Cookie, cookie jar, dan request recovery-status sebelum perubahan lanjutan.

### 9.227 — Samakan API origin build-time dengan secure localhost pada Browser E2E

- CI #4551 (run ID `51276860763`) pada exact head `3a26395d9ce21b9906ee045fa8f04678ffd2f020` gagal di Browser E2E saat menunggu Owner sign-off. Build Next.js dan Chrome berhasil; test tidak mencapai heading `Pemeriksaan sebelum membuka sistem`.
- Diagnosis menemukan origin tidak konsisten: browser E2E dan mock API menggunakan `http://localhost`, tetapi `NEXT_PUBLIC_API_BASE_URL` yang ditanam saat build Next.js masih menunjuk `http://127.0.0.1:4180/api/v1`. Perbedaan hostname menjadikan request lintas-site; cookie recovery `SameSite=Strict` tidak tersedia pada polling recovery-status sehingga UI tidak mencapai status sign-off.
- Build-time API base URL kini menggunakan `http://localhost:4180/api/v1`, sama dengan origin API yang diperiksa test dan hostname web. Cookie tetap `__Host-`, Secure, HttpOnly, Path=/, SameSite=Strict; tidak ada pelonggaran kontrol keamanan.
- Exact-head CI berikutnya wajib membuktikan browser E2E, restore integration, typecheck, dan seluruh test workspace. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.228 — CI menyediakan PostgreSQL 18 client untuk backup/restore runtime

- CI #4552 (run ID `51277592170`) pada exact head `b10a04408b249bb54c0bcd271041254521639afe` telah melewati browser E2E backup/restore, tetapi gagal pada tahap encrypted PostgreSQL/media backup runtime. Log hanya menampilkan `BACKUP_RUNTIME_FAILED` karena subprocess backup menyembunyikan stderr; dua keluaran `BACKUP_REQUIRES_CONFIRMED_MAINTENANCE_WINDOW` dan `BACKUP_MEDIA_SYMLINK_NOT_ALLOWED` adalah penolakan negatif yang memang diharapkan oleh test.
- Backup runtime memanggil `pg_dump` dan restore runtime memerlukan tool PostgreSQL terkait. CI berjalan pada Ubuntu 24.04 dengan service PostgreSQL 18.7, sedangkan Ubuntu 24.04 membawa client PostgreSQL 16 secara default. Client major yang lebih lama tidak kompatibel untuk dump server major 18; workflow sebelumnya belum memasang client yang sesuai.
- Workflow kini memasang `postgresql-client-18` dari repositori APT resmi PostgreSQL, menempatkan binary PostgreSQL 18 di depan PATH, dan mencetak versi `pg_dump`, `pg_restore`, serta `psql` sebagai bukti toolchain. Ini memperbaiki kesesuaian tool client dengan PostgreSQL 18.7 tanpa mengubah perilaku backup, enkripsi, atau validasi keamanan.
- Exact-head CI wajib membuktikan backup runtime, isolated restore/rollback/finalization, typecheck, dan seluruh test workspace. Jika masih gagal, stderr subprocess perlu diungkap secara aman untuk diagnosis berikutnya. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.229 — Exact-head CI hijau dan audit awal cakupan pengujian lintas domain

- CI #4553 (run ID `51278708632`) pada exact head `f88e74c3c0af17bc1116e1a25e0156c493568851` SUCCESS. Satu job `Build, lint, typecheck and test` selesai dengan seluruh step sukses: Prisma validation, migrasi dan PostgreSQL 18.7 schema/behavior assertions, lint, API/database + web build, Owner CMS Backup & Restore browser E2E, encrypted backup runtime, isolated PostgreSQL restore/rollback/finalization, typecheck, dan seluruh Rush tests.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; base `main` tetap `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`. Tidak ada perubahan pada `main`.
- Audit awal test tree menemukan 137 path terkait test/spec/integration, termasuk unit/service, HTTP integration, PostgreSQL integration, schema/behavior assertions, dan dua script browser/runtime. Ini adalah jumlah path, bukan jumlah test case atau bukti bahwa seluruh acceptance telah terpenuhi.
- Gap yang sudah terverifikasi: `apps/web` belum memiliki test/spec/Playwright file; satu-satunya browser E2E yang ditemukan adalah `.github/scripts/test-system-backup-browser.mjs`, yang khusus menguji Owner Backup & Restore. Karena itu CI hijau saat ini belum membuktikan seluruh alur frontend publik/Admin atau workflow bisnis lintas domain.
- Audit D1–D10 terhadap test yang ada dilanjutkan sebelum perubahan test/runtime berikutnya. Prioritas pembuktian: frontend public + Admin browser workflows; catalog/destination/pricing/scheduling; checkout/Booking/capacity; DP/FULL dan Midtrans webhook; cancellation/refund; operations/crew; finance/expense/reconciliation/reporting; Identity/RBAC/CSRF; CMS/media publication; Outbox; dan deployment/runtime acceptance. Gunakan test PostgreSQL nyata untuk invariant transaksi, locking, uniqueness, rollback, serta idempotency; jangan mengganti bukti tersebut dengan mock.
- Belum ada klaim seluruh acceptance D10 selesai atau siap production. Staging/VPS restore drill, provider sandbox evidence, production topology/storage/key custody, dan UAT tetap dibedakan dari synthetic CI.

### 9.230 — Audit lanjutan frontend, Booking/Payment dan bukti penerimaan V1

- Audit dilakukan terhadap source exact head `67314f9ee9cbc50f8c23f426dad5a13153956bf5`, D10 TestingAndRelease.md pada main (khususnya §18.2–§18.5 dan §19), frontend/API contracts, serta test tree. Tidak ada perubahan canonical D1–D10 dan tidak ada perubahan runtime pada tahap audit ini.
- **Frontend test gate belum ada:** `apps/web/package.json` tidak memiliki script `test` maupun dependency test runner; tidak ditemukan file test/spec/Playwright di `apps/web`. Browser E2E yang ada hanya `.github/scripts/test-system-backup-browser.mjs` untuk Owner Backup & Restore. Karena itu `rush test` tidak membuktikan frontend component/consumer behavior, dan CI saat ini tidak menjalankan browser E2E public checkout atau Admin workflow selain restore.
- **Public Booking UI belum menjadi checkout V1:** `apps/web/src/app/(public)/booking/page.tsx` hanya menampilkan CTA kontak; route booking reference dan `/check-order` memakai `OrderLookupDemo`, yang juga hanya mengarahkan ke kontak. Tidak ada frontend Booking/checkout/participant/payment modules pada `apps/web/src/modules`. Ini implementation gap, bukan sekadar test gap; jangan menulis test yang mengesankan checkout telah tersedia.
- **Backend Booking hanya menyediakan checkout context dan pricing foundation:** `BookingModule` hanya mendaftarkan `CheckoutContextController`, `CheckoutContextService`, calculator dan price snapshot. Belum ditemukan Booking create/confirmation controller/service, participant intake persistence, atau end-to-end Booking command workflow pada module tersebut. Existing tests membuktikan checkout context, price snapshot, dan command ports tertentu, bukan full public checkout acceptance D10 §18.2/§19.1.
- **Payment belum merupakan Midtrans workflow:** `PaymentModule` hanya mendaftarkan `PaymentObligationService`; service ini membuat obligation dan memvalidasi FULL/DP 50%, tetapi module tree tidak memiliki Midtrans gateway/webhook controller/worker, PaymentAttempt application workflow, atau provider reconciliation service. Test yang ada mencakup obligation unit test, PaymentAttempt PostgreSQL persistence/constraint, dan SQL behavior; tidak membuktikan signed webhook, replay/duplicate/late event, provider status reconciliation, Snap transaction creation, atau browser payment journey. Ini implementation gap dan release gate D10 §18.2/§15.6.
- **Cancellation/refund/reschedule belum terbukti end-to-end:** repository memiliki PaymentException dan RefundPayoutException exception-handling modules, tetapi audit source/test inventory belum menemukan customer Booking cancellation/reschedule lifecycle, policy calculation + participant paid-share refund workflow, or normal refund payout orchestration. Existing exception tests tidak boleh dianggap sebagai bukti full refund/cancellation acceptance. Perlu audit domain-specific source/contracts berikutnya untuk memastikan boundary dan exact missing scope.
- **Koreksi hasil trace consumer frontend:** halaman Admin Catalog/Pricing/Trip/Destination/Scheduling, CMS Page/FAQ/SiteConfiguration/Navigation/Gallery/Media, Team, Identity, Finance Expense, dan Backup memang memanggil endpoint backend secara langsung dari view components. Stub `getAllForManagement`/`save` pada repository adapter tertentu bukan jalur aktif yang dipakai view tersebut dan tidak boleh dihitung sebagai gap integrasi tanpa trace consumer. API mode Dashboard memang belum menyediakan Booking/customer operasional dan menyembunyikan link Booking; data demo hanya digunakan pada mode preview non-API. Gap frontend yang terverifikasi tetap: belum ada test runner/test file pada `apps/web`, belum ada browser E2E public/Admin selain Backup & Restore, dan belum ada UI Booking/checkout/payment atau Operations/Finance reporting yang didukung runtime terkait.
- **Public homepage error fallback perlu ditinjau sebagai bug potensial:** `apps/web/src/app/(public)/page.tsx` menangkap seluruh error dari published CMS page dan tetap merender bundled homepage copy/assets. D10/frontend contract menyatakan published CMS content adalah source of truth. Audit perlu menentukan fallback aman untuk CMS unavailable tanpa menampilkan stale/unapproved editorial content; jangan menutupi network/server error sebagai CMS success.
- Test tree saat ini berisi 137 path yang match pola test/spec/integration, tetapi angka tersebut mencakup SQL behavior scripts dan fixture directory, bukan 137 test suites/cases. Bukti existing cukup bermakna pada Identity/CSRF, CMS/Media, Catalog revision/public projection, Scheduling/capacity, finance adjustments/expenses/reconciliation, Crew, Outbox, dan Backup/Restore; coverage tetap harus dinilai per acceptance dan execution evidence, bukan jumlah file.
- Prioritas audit tersisa sebelum consolidated remediation: (1) API route/controller/service inventory terhadap seluruh D10 acceptance Booking/Participant/Payment/Midtrans/Refund/Reschedule/Forfeiture; (2) Finance reports/export, Outbox delivery/notification dan operational completion; (3) CMS Navigation/FAQ/Gallery/Admin end-to-end dan public SEO/sitemap; (4) cookie mutation CSRF inventory vs route-level tests; (5) frontend public/Admin consumer mapping dan fallback behavior. Setelah audit selesai, lakukan implementasi backend+frontend secara paralel sesuai dependency dan pertahankan UI/UX yang telah disetujui.
- Tidak ada klaim V1 siap production. Provider sandbox, frontend browser acceptance, populated-database/storage preflight, staging/VPS restore drill, key custody, observability dan UAT tetap environment/release evidence terpisah.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.231 — Audit lanjutan Finance, Outbox/Notification, dan route-level CSRF

- Audit source tree exact head `302a4840e7ba5032231cb6df6121f027a5e509be` dibanding APIContracts.md Finance/Outbox sections dan D10 §7.9/§15.6/§18.2/§18.3/§19.3.
- **Finance reporting belum ada runtime:** source modules hanya `expense-create`, `expense-read`, `expense-void`, `finance-adjustment`, dan `finance-reconciliation`. Tidak ditemukan controller/service untuk `GET /admin/finance/overview`, `GET /admin/finance/reports/{reportKey}`, FinanceReportExportJob create/status/download, export worker/storage/download authorization. APIContracts §6.1–§6.3 mendefinisikan kontrak tersebut. Finance summary/report/export acceptance belum terpenuhi; jangan menyimpulkan adjustment/reconciliation/expense sama dengan reporting.
- **Expense category dan attachment masih parsial:** runtime `ExpenseReadController` hanya membaca categories; tidak ditemukan create/update category route. Tiga route attachment pada APIContracts §6.1 secara eksplisit ditandai target/tidak ditemukan di subset runtime `main`; pada branch audit ini juga tidak ditemukan controller untuk upload intent, claim, atau binary read. Perlu cek canonical domain scope dan implementation state sebelum menambahkan.
- **Outbox/Notification runtime belum lengkap:** `OutboxService` hanya menyediakan enqueue; module tree tidak memuat Outbox Admin controller, dispatcher/lease worker, notification template/delivery modules, atau provider adapters. APIContracts §7 menetapkan monitoring/detail/replay dan notification templates; D10 §792+ mensyaratkan lease/reclaim, bounded retry, dead-letter/alert, delivery idempotency, provider outage, dan Admin replay. Worker khusus media yang memproses event tertentu tidak membuktikan generic Outbox/Notification delivery. Ini implementation + acceptance gap.
- **Route-level CSRF evidence belum mencakup semua mutasi:** `admin-mutation-csrf.http.integration.spec.ts` saat ini menguji ExpenseVoid, FinanceAdjustment, PaymentException, CrewProfile, dan CrewRoster. Controller ExpenseCreate, FinanceReconciliation create/reverse, serta mutasi CMS dan domain lain perlu dipetakan eksplisit terhadap CsrfGuard dan positive/negative HTTP test. Beberapa controller sudah memasang CsrfGuard, tetapi service unit tests atau keberadaan guard saja bukan route-level proof D10 §18.3.
- **Finance service tests saat ini dominan unit/service-level:** Expense create/read/void, FinanceAdjustment, dan FinanceReconciliation memiliki service specs; terdapat PostgreSQL behavior untuk Expense void, Finance adjustment, typed reconciliation dan concurrency. Tidak ditemukan Finance overview/report/export browser/API acceptance maupun full end-to-end Admin flow.
- CI run #4555 (run ID `51280198831`) untuk exact head `302a4840e7ba5032231cb6df6121f027a5e509be` terdeteksi PENDING/IN_PROGRESS ketika audit dilakukan; belum ada klaim sukses/gagal. Hasil exact-head akan diverifikasi terpisah.
- Tidak ada perubahan canonical D1–D10 atau runtime code selama audit. Temuan ini ditambahkan hanya ke tracker. PR #177 tetap OPEN/DRAFT dan `main` tidak diubah.

### 9.232 — Audit lanjutan Operations, manifest, TripExecution dan Departure History

- Audit source tree exact head `0ca81b684c11107344c269494f9ed2ad8fb18c62` terhadap APIContracts.md §Operations dan D10 §10 serta §18.2.
- **Operations runtime baru mencakup CrewProfile dan DepartureCrewRoster:** source modules yang ditemukan adalah `crew-profiles` dan `crew-roster`. Tidak ditemukan controller/service runtime untuk manifest peserta, TripExecution start/complete/abort, ON_TRIP/POST_TRIP checklist templates/records, OperationalNotes, operator Departure cancellation/resolution, atau Departure History read/finalize. `completion/departure_and_finance.postgres.integration.spec.ts` adalah integration test lintas modul Crew/Expense/Adjustment, bukan implementasi TripExecution/Departure History. Ini implementation gap terhadap APIContracts §2–§5 dan release gate D10 §18.2/§10.
- **Test coverage Operations yang ada:** CrewProfile controller/service/private-contact dan CrewRoster service unit specs, PostgreSQL concurrency test untuk CrewProfile deactivate vs roster create, SQL permission behavior untuk crew roles/roster, dan scheduling departure permission SQL. Belum ada HTTP route/E2E proof untuk manifest, execution, checklist, notes, operator cancellation, history finalization, privacy projection, or concurrent finalization karena runtime endpoints tersebut belum ditemukan.
- **Batas scope tetap dihormati:** tidak menambahkan attendance/check-in, actual crew assignment, PRE_TRIP checklist workflow, atau Private Trip Offer/Request legacy. Missing Operations scope yang dicatat hanya kemampuan yang memang disepakati V1 (manifest, TripExecution ON_TRIP/POST_TRIP checklist, operator cancellation/resolution, Departure History, dan roster sederhana).
- **Scheduling source yang tersedia tidak menutup seluruh Operations gap:** Departure public/management dan capacity allocation tests membuktikan katalog jadwal/ketersediaan/kapasitas; itu bukan bukti manifest, execution, history, atau operator cancellation lifecycle.
- Prioritas konsolidasi Operations: implementasi backend aggregate/command ports/transaction ownership sesuai D1–D10, Admin UI/API consumer tanpa perubahan desain visual yang disetujui, kemudian PostgreSQL concurrency + HTTP authorization/CSRF + browser E2E untuk lifecycle yang relevan. Jangan membangun endpoint dari tabel semata; gunakan route/DTO/permission kontrak kanonis.
- Tidak ada perubahan canonical D1–D10 atau runtime code selama audit ini. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.233 — Koreksi trace frontend, audit Scheduling dan bukti CI exact-head

- Koreksi §9.230 berdasarkan pemeriksaan consumer aktif: Admin Catalog/Pricing/Trip/Destination/Scheduling, CMS Page/FAQ/SiteConfiguration/Navigation/Gallery/Media, Team, Identity, Finance Expense, dan Backup view memakai `apiRequest` ke endpoint backend secara langsung. Stub methods pada repository adapter tertentu tidak menjadi bukti bahwa layar Admin tersebut belum terintegrasi. UI/UX yang sudah ada dipertahankan; gap yang valid adalah test coverage browser dan workflow domain yang memang belum ada pada runtime.
- CMS Navigation/FAQ/Gallery juga memiliki backend `CmsSourceController` dan `CmsSourceService`; route `/admin/cms/navigation-menus`, `/admin/cms/faqs`, dan `/admin/cms/galleries` tersedia. CMS Page/Team/Media HTTP integration tests sudah ada, tetapi belum ditemukan browser E2E untuk pengelolaan konten/navigation/FAQ/gallery end-to-end.
- Scheduling runtime saat ini mencakup Departure create/update/read/list, Meeting Point assignment, public availability, dan CapacityAllocation reserve/release. Tidak ditemukan operator Departure cancellation event/resolution, Booking customer cancellation request/review, atau Booking reschedule command. Kontrak API/D10 menetapkan lifecycle tersebut; ini implementation gap, bukan sekadar missing test. Jangan menambah private trip request/offer legacy, attendance, atau crew assignment yang dikecualikan V1.
- Route-level CSRF/security tests yang terdeteksi: checkout-context HTTP, CMS Page/Team HTTP, CMS Media HTTP, dan Admin mutation CSRF untuk ExpenseVoid, FinanceAdjustment, PaymentException, CrewProfile, serta CrewRoster. Catalog/Itinerary/Pricing/TravelProduct, CMS source (Navigation/FAQ/Gallery), SiteConfiguration, Scheduling mutation, ExpenseCreate, FinanceReconciliation, dan mutasi lain tetap perlu route-by-route positive/negative CSRF + permission test. Source controller beberapa domain sudah memasang CsrfGuard; keberadaan guard bukan pengganti route-level test.
- Inventory exact tree: 36 API controllers, 5 HTTP integration test files, 15 PostgreSQL integration test files, 42 service-spec files, dan tidak ada test/config runner di `apps/web`. Hitungan file adalah indikator distribusi bukti, bukan ukuran jumlah test cases atau acceptance yang terpenuhi.
- CI #4557 (run ID `51280447848`) pada exact head `ae649e439459aed7873c6c4d93dae70e2514f6c7` SUCCESS. Semua 59 step selesai sukses, termasuk PostgreSQL schema/behavior assertions, lint, API/database + web build, Owner Backup & Restore browser E2E, Finance reconciliation importer, encrypted backup runtime, isolated PostgreSQL restore/rollback/finalization, typecheck, dan seluruh Rush tests.
- Production deployment evidence belum tersedia pada repository/CI: workflow yang ada hanya CI, `docker-compose.yml` hanya menjalankan PostgreSQL lokal, dan belum ada bukti staging/VPS populated-database + persistent-media preflight, provider sandbox/onboarding, production proxy/secret/key custody, monitoring/alert, restore drill, atau production smoke test. Ini environment/release gates terpisah dari CI.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; base `main` tetap `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`. `main` tidak diubah.

### 9.234 — Audit frontend runtime mode dan konsistensi CMS published fallback

- `.env.example` frontend menetapkan `NEXT_PUBLIC_DATA_MODE=api`, tetapi `getDataRepositories()` memilih Mock repositories untuk setiap nilai selain literal `api`. Build/deployment production wajib menetapkan `NEXT_PUBLIC_DATA_MODE=api` saat build; jika tidak, public catalog/team dapat menggunakan fixtures. Belum ada deployment pipeline/preflight yang membuktikan guard ini di production. Pertimbangkan fail-closed runtime/build assertion pada remediation, tanpa menghapus mock mode yang memang diperlukan untuk local preview.
- Public homepage (`apps/web/src/app/(public)/page.tsx`) menangkap semua error dari `getPublishedContentPage('home')` lalu tetap merender bundled homepage content/assets. Ini dapat menyamarkan API/network failure sebagai konten sukses dan menampilkan editorial fallback yang bukan published CMS revision. Perlu perbaikan state unavailable/error yang tetap mempertahankan layout visual, tanpa mengganti CMS published source of truth atau menyajikan draft/stale copy.
- Dashboard API mode mengambil public Catalog/Destination/Team data tetapi menampilkan detail label `API katalog belum tersedia`; teks status perlu diselaraskan dengan capability aktif agar tidak menyatakan API tidak tersedia saat data berhasil dimuat. Booking/customer data belum ada dan harus tetap dinyatakan unavailable, bukan diisi fixture.
- Temuan ini belum diubah pada tahap audit. Perbaikan hanya dilakukan setelah konsolidasi audit D1–D10 selesai dan dengan frontend UI/UX yang telah disetujui tetap dipertahankan.

### 9.235 — Booking vertical-slice preflight: PII encryption contract blocker

- Rechecked the exact PR #177 head `63c3e6c3fc47aa64347d80242066b999dbe9ae0a`, the Booking API contract §2.0–§2.3, DatabaseSchema Booking/Participant tables, DomainModel Booking ownership, SecuritySpecification §9, §13.1, and §14.2–§14.5 before beginning runtime implementation.
- Confirmed reusable foundations: checkout-context bootstrap and immutable participant slots; server-side price calculator; append-only BookingPriceSnapshot header/lines; PaymentObligation FULL/DP validation; CapacityAllocation reserve/release; AuditService and OutboxService transaction ports. These are primitives only and do not establish a completed Booking command.
- Confirmed the public Booking command is still absent: BookingModule currently registers only CheckoutContextController/Service, BookingPriceCalculator, and BookingPriceSnapshotService. There is no Booking create controller/service, Booker/Participant intake persistence, PublicBookingAccessGrant issuance/reader, or atomic checkout command that composes the approved transaction boundary. Existing PostgreSQL command-port tests cover PaymentObligation/Outbox primitives, not Booking acceptance.
- **Security contract blocker before participant persistence:** SecuritySpecification §14.2 requires NIK encrypted at rest and §14.5 requires NIK to remain encrypted and masked. However, the documented key lifecycle (§9 and §13.1) and root `.env.example` expose MFA encryption keys, Identity delivery-envelope keys, CSRF/rate-limit HMAC keys, and public-access HMAC keys, but no dedicated participant-PII/data-encryption key or versioned PII envelope contract. The current `MfaEncryptionService` is explicitly scoped to MFA and must not be reused for NIK, registered address, or participant health notes. Identity delivery encryption is also not a participant-data key. No plaintext fallback is acceptable.
- Do not invent or silently add a PII key name, key custody/rotation/recovery contract, ciphertext envelope, or new canonical security decision. Before writing sensitive participant fields, obtain the Owner-approved dedicated PII encryption contract (separate key purpose from MFA and Identity delivery; versioned encryption/read/rotation and deployment provisioning must be explicit), then implement its service and tests. This is a prerequisite, not a reason to weaken the approved Booking payload or persist plaintext.
- Booking implementation order after that prerequisite: (1) dedicated PII encryption/key contract and masking/access boundary; (2) DTO + field validation and published catalog/Departure/package-tier/MeetingPoint/AddOn eligibility reads; (3) one PostgreSQL transaction composing Booker, Booking, participants, snapshots, PaymentObligation, capacity, hash-only PublicBookingAccessGrant, status history, audit, Outbox, idempotent safe response snapshot, and checkout-context completion; (4) public summary + Admin read permissions/PII masking; (5) frontend checkout and browser E2E against real API. Keep Midtrans separate until Booking is accepted; no mock payment-success state.
- CI #4558 (run ID `51281161868`) is confirmed SUCCESS on this exact head. PR #177 remains OPEN/DRAFT; base `main` SHA remains `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`; `main` was not modified.

### 9.236 — Dedicated participant PII encryption contract and service

- Owner approved a dedicated participant PII encryption key contract, separate from MFA and Identity Delivery keys, before any sensitive participant persistence.
- Added Booking-owned `ParticipantPiiEncryptionService`: AES-256-GCM, random 12-byte IV, 16-byte tag, V1/V2 envelopes, active-version writes, dual-version reads, and purpose-bound AAD for NIK, registered address, and health notes.
- Added dedicated `PARTICIPANT_PII_ENCRYPTION_KEY_V1/V2` and active-version settings to root `.env.example`; no real key values are committed. Missing/invalid keys fail closed; no plaintext fallback or reuse of other key families.
- Registered/exported the service from BookingModule. Added unit tests for encryption, purpose binding, V1→V2 compatibility, tampering, malformed envelopes, empty input, and key length.
- Updated SecuritySpecification §9.1 with the approved key separation, envelope, field binding, access/masking, custody, rotation, backup/restore, and recovery contract. No other canonical document was changed.
- Encryption foundation only: participant persistence, masking endpoints, access audit, Booking transaction, frontend checkout, and browser E2E remain pending.
- Exact-head CI and test execution are pending; no validation pass is claimed.
- PR #177 remains OPEN/DRAFT; `main` remains unchanged.

### 9.237 — Booking intake DTO and cross-field validation

- Added CreateBookingDto matching APIContracts §2.1–§2.3: Booker, one object per participant, 16-digit NIK text (no KTP image), controlled WNI gender codes, registered address, emergency contact, checkout participant slot, optional hiking code/health notes, optional Add-ons, and FULL/DEPOSIT_AND_BALANCE choice.
- Nested DTO validation bounds names/contact/address/notes and validates UUID/date/phone/NIK formats. Client cannot submit tier IDs, prices, deposit amount, capacity units, or payment percentages.
- Added cross-field validation for exact participantCount, true single Booker attestation, unique checkout slot IDs, and unique Add-on IDs.
- Added unit tests for the documented valid payload and invalid NIK/gender/phone, count mismatch, duplicate slots/Add-ons, and false attestation.
- No controller or persistence is exposed in this step. The DTO is the transport contract foundation; next step is wiring the real public Booking command with published catalog eligibility and a single PostgreSQL transaction.
- CI #4560 completed SUCCESS on encryption commit 48b49b375e1b1b23461655f7e302caecea6aeae7. This validates that exact commit only; DTO changes in this commit require their own exact-head CI.
- PR #177 remains OPEN/DRAFT; main remains unchanged.

### 9.238 — Public Booking create command dan transaksi checkout atomik (implementasi awal)

- Menambahkan `POST /public/bookings` dengan validasi cookie checkout context, synchronizer CSRF token yang terikat pada cookie context, rate limiting, `Idempotency-Key`, dan response `no-store`.
- Menambahkan Booking application service yang mengikuti urutan lock kanonis: idempotency → Departure/product → PricePackage/tier → checkout context/participant slots. Eligibility produk, paket/tier, Meeting Point, itinerary, dan Add-on dibaca dari published TravelProductRevision snapshot serta mapping Departure yang berlaku; client tidak dapat menentukan harga atau tier.
- Sumber harga paket, Meeting Point, dan Add-on menggunakan snapshot published. Harga dihitung server-side dengan integer minor units; DP hanya 50% tepat dan ditolak bila batas pelunasan H-3 telah lewat. FULL tetap 100%.
- Dalam satu transaksi dibuat Booker, Booking `PENDING_PAYMENT`, satu BookingParticipant per slot dengan NIK/alamat/health notes terenkripsi, BookingPriceSnapshot beserta sumber konten/itinerary, BookingRefundPolicySnapshot dari policy aktif, PaymentObligation, CapacityAllocation, PublicBookingAccessGrant hash-only, BookingStatusHistory, AuditEvent, OutboxMessage, hasil idempotensi tersanitasi, dan penyelesaian checkout context.
- Cookie akses Booker diterbitkan hanya setelah transaksi commit; token acak 256-bit tidak dikembalikan dalam JSON dan database menyimpan HMAC hash. Idempotent replay memvalidasi checkout context COMPLETED yang sama dan merotasi grant tanpa membuat Booking kedua. Grace period mengikuti `PUBLIC_BOOKING_ACCESS_GRACE_DAYS` (default 30, batas 1–365) dan key `PUBLIC_ACCESS_TOKEN_HMAC_KEY`.
- Snapshot harga kini dapat menyimpan sumber revision produk/paket/Meeting Point/itinerary yang digunakan saat checkout. PII tidak dimasukkan ke audit metadata, Outbox payload, atau response.
- **Status validasi:** implementasi awal baru ditambahkan ke branch; compile, unit, PostgreSQL rollback/concurrency/idempotency, HTTP CSRF, dan exact-head CI masih harus diverifikasi. Belum ada klaim public Booking workflow lengkap atau frontend checkout siap.
- Masih tersisa: public Booking summary + Admin read/PII permissions, frontend checkout terhubung ke API, browser E2E, dan pengujian PostgreSQL penuh. Midtrans tetap tahap terpisah; tidak ada simulasi pembayaran sukses.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.239 — Booking intake: Hiking booking code wajib/opsional belum konsisten

- Saat menelusuri guard database aktual sebelum menguji Booking persistence, ditemukan bahwa migration `booking_participants_v1_required_fields_ck` mewajibkan `hiking_booking_code` tidak NULL dan tidak kosong untuk setiap peserta V1.
- RuntimeOperations §5.2 juga menyebut kode booking pendakian/izin resmi sebagai kolom wajib. Namun APIContracts §2.1 contoh payload mengirim `hikingBookingCode: ""`, sedangkan DTO saat ini menandainya optional. Implementasi awal tidak boleh meneruskan nilai kosong ke constraint database.
- Menambahkan fail-fast domain validation agar request tanpa kode ditolak dengan error stabil sebelum transaksi/persistence. Belum mengubah DTO atau dokumen kanonis karena perlu keputusan Owner untuk menyelesaikan konflik kontrak: apakah kode wajib saat checkout (dan contoh API diperbaiki), atau boleh kosong/opsional (yang memerlukan perubahan schema guard serta penyesuaian runtime).
- Pertanyaan keputusan Owner dicatat untuk penyelesaian sebelum public checkout dianggap dapat digunakan. Tidak ada placeholder/generate otomatis yang dibuat.
- CI exact-head untuk commit implementasi sebelumnya sedang berjalan; hasilnya tidak dianggap sebagai validasi commit koreksi ini. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.240 — Owner decision: hikingBookingCode opsional saat checkout, izin dikelola NUN

- Owner menyetujui Opsi 2: `hikingBookingCode` boleh tidak dikirim, `null`, atau kosong saat checkout. NUN ADVENTURE bertanggung jawab mengurus registrasi/perizinan sesuai ketentuan destinasi; pelanggan tidak diwajibkan memiliki kode resmi sebelum memesan.
- Admin melengkapi/memperbarui kode resmi setelah tersedia dengan audit trail. Booking tidak boleh diberangkatkan sebelum seluruh izin dan persyaratan resmi yang berlaku dipastikan terpenuhi. Kode kosong bukan bukti izin telah dipenuhi.
- Menyelaraskan DTO/service agar field benar-benar opsional dan nilai kosong disimpan `NULL`, bukan string kosong; menambahkan tes DTO untuk field yang tidak dikirim.
- Menambahkan migration baru yang melonggarkan hanya syarat `hiking_booking_code` pada constraint row dan deferred completeness trigger; seluruh persyaratan peserta lain tetap wajib. Prisma model telah nullable sehingga tidak memerlukan perubahan schema model.
- Menyelaraskan APIContracts §Booking, RuntimeOperations §5.2, dan FrontendSpecification untuk pembagian tanggung jawab tersebut.
- **Masih harus diselesaikan sebelum workflow dianggap lengkap:** endpoint + permission + audit trail untuk Admin mengisi/memperbarui kode, tampilan Admin untuk status izin peserta, serta pre-departure gate yang memastikan izin lengkap sesuai kebutuhan destinasi. Tidak ada klaim bahwa workflow Admin atau gate keberangkatan telah tersedia pada commit ini.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.241 — Owner decisions: Booking operational visibility and abandoned checkout retention

- Owner menyetujui bahwa pelanggan yang hanya melihat harga atau mengisi checkout tanpa pembayaran berhasil tidak boleh muncul pada daftar Booking operasional Admin dan tidak dihitung sebagai peserta Departure.
- Booking internal `PENDING_PAYMENT` tetap dapat dibuat untuk mempertahankan checkout transaction, BookingPriceSnapshot, PaymentObligation, capacity allocation, dan pencatatan pembayaran. Record ini hanya dapat dibaca Booker melalui `PublicBookingAccessGrant` sesuai kontrak; tidak masuk workspace operasional Admin.
- Setelah backend memverifikasi pembayaran awal DP tepat 50% atau FULL 100% dari fakta Midtrans yang sah, Payment mengakui PaymentTransaction dan meminta transisi Booking menjadi `CONFIRMED` secara atomik. Pada titik tersebut Booking dan seluruh peserta masuk workspace operasional Admin. DP yang masih memiliki saldo ditampilkan sebagai `DP Terbayar · Sisa Belum Lunas`; FULL yang lunas ditampilkan sebagai `Lunas`. Booking yang pernah dikonfirmasi tetap tersedia pada riwayat setelah transisi berikutnya.
- Owner menetapkan cleanup data personal abandoned checkout setelah 7 hari dari checkout/PaymentAttempt terakhir yang dinyatakan kedaluwarsa/terminal secara otoritatif. Cleanup hanya berlaku bila tidak pernah ada pembayaran awal sukses; status UNKNOWN, callback sukses tertunda, PaymentException/reconciliation unresolved, atau provider status yang tidak dapat diverifikasi harus menunda cleanup.
- Cleanup menghapus/irreversibly anonymize PII Booker dan detail personal peserta, tetapi mempertahankan tombstone non-PII Booking/PaymentObligation/PaymentAttempt, referensi provider/amount/stage/timestamp minimum, serta audit dan bukti finansial yang wajib disimpan. Ini bukan cache/trash dan bukan generic Booking/Participant RetentionAssignment engine.
- Audit implementasi pada branch: `POST /public/bookings` saat ini membuat Booker, Booking `PENDING_PAYMENT`, peserta terenkripsi, BookingPriceSnapshot, PaymentObligation, CapacityAllocation, grant, history, audit, Outbox, dan idempotency secara atomik sebelum ada integrasi PaymentAttempt/Midtrans. `PaymentModule` saat ini hanya menyediakan PaymentObligationService; PaymentAttempt schema/runtime, Midtrans Snap/webhook/Get Status, PaymentTransaction recognition, Admin Booking read API/workspace, serta abandoned checkout cleanup job belum tersedia pada implementasi yang diperiksa.
- Schema Booking telah memiliki `confirmed_at`, yang dapat menjadi penanda query operasional setelah transisi pembayaran terverifikasi. Namun kolom PII Booker/Participant dan completeness constraints masih memerlukan desain migration additive yang aman untuk erasure/anonymization; jangan menghapus Booking/participant rows atau mengubah kolom wajib sebelum FK/trigger/ledger dependencies dipetakan.
- Menyelaraskan D1, D2, D3, D4, D5, D6, D7, D8, D9, dan D10 pada branch ini. Perubahan dokumentasi belum divalidasi CI exact-head; tidak ada klaim bahwa Payment/Midtrans, Admin Booking workspace, atau cleanup sudah diimplementasikan.
- Tahap berikutnya: audit seluruh FK/trigger/check constraint dan current Booking/Payment frontend/backend consumers; desain additive erasure migration + payment recognition contract; implementasi PaymentAttempt/Midtrans dan Admin read workspace bersama frontend; lalu bounded daily in-process cleanup job dan PostgreSQL/HTTP/browser tests.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.242 — Koreksi audit PaymentAttempt dan status CMS Booking

- Koreksi terhadap ringkasan §9.241: migration `20261221120000_payment_attempt_persistence` dan model Prisma `PaymentAttempt` **sudah tersedia** pada branch. Tabel menyimpan provider/order reference, stage, attempt number, amount/currency, status/provider status, provider expiry/transaction time, dan allowlisted provider display data; relasi nullable `payment_transactions.payment_attempt_id` juga sudah dipasang.
- Yang belum tersedia bukan persistence PaymentAttempt, melainkan application service/controller untuk membuat dan mengelola attempt, Midtrans Snap adapter, webhook signature/authenticity verification, Get Status reconciliation, dan pengakuan PaymentTransaction yang memicu Booking confirmation. `PaymentModule` yang diperiksa masih hanya mendaftarkan `PaymentObligationService`.
- Frontend route `apps/web/src/app/(dashboard)/dashboard/[section]/page.tsx` masih mendefinisikan `bookings` sebagai `Booking demo` dengan sample rows. Dalam API mode tidak ada Booking management component yang mengambil data nyata. Backend `BookingModule` hanya mendaftarkan CheckoutContextController dan CreateBookingController; belum ada Admin Booking read controller/service. Workspace Booking operasional yang sesungguhnya belum tersedia.
- Schema memiliki `bookings.confirmed_at`; ini dapat menjadi filter proyeksi operasional setelah Payment confirmation use case mengisinya atomik. `confirmed_at` belum diisi oleh current public Booking create flow yang selalu membuat `PENDING_PAYMENT`.
- PII erasure tidak boleh menghapus Booking/Participant row secara langsung: schema menggunakan FK RESTRICT ke Booking, participant, snapshot lines, grant, obligation, payment/exception, refund, dan histori. Booker `full_name` nonblank serta participant `full_name` NOT NULL dan deferred V1 completeness guard membutuhkan migration additive/guard yang dirancang dari trigger/FK inventory; pertahankan stable IDs/tombstone dan scrub field personal secara irreversibel setelah eligible.
- D4 diperbaiki agar mencerminkan bahwa PaymentAttempt persistence telah ada, dan D1–D10 kini seluruhnya telah disentuh untuk menyelaraskan keputusan Owner. Exact-head CI belum tersedia untuk perubahan dokumentasi ini; tidak ada klaim bahwa runtime Payment/Admin/cleanup sudah lulus.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.243 — Clarification: temporary capacity hold versus operational participant

- Audit silang D2/D3/D6/D10 menegaskan bahwa keputusan baru hanya mengubah visibilitas/registrasi operasional, bukan menghapus mekanisme capacity hold yang sudah ada. Booking `PENDING_PAYMENT` boleh tetap memiliki CapacityAllocation sementara selama jendela pembayaran agar checkout tetap melindungi kuota; ia tidak tampil di CMS Booking operasional, tidak masuk manifest, dan tidak dihitung sebagai peserta terdaftar.
- CapacityAllocation dilepas tepat satu kali setelah expiry provider diverifikasi sesuai lifecycle yang sudah disetujui. Status Booking, kapasitas teralokasi, dan jumlah peserta terdaftar/manifest tetap merupakan fakta terpisah.
- Dokumentasi D2, D3, D6, dan D10 diperjelas; `ImplementationProgress.md` diperbarui sebagai satu-satunya tracker aktif. PR #177 tetap OPEN/DRAFT dan `main` tidak disentuh.

### 9.244 — Admin Booking read workspace (initial read-only slice)

- Added migration `20261223130000_booking_read_permission`: `booking.read` is a dedicated capability, separate from `scheduling.departure.read`. OWNER uses Owner bypass; ADMIN receives it only through an explicit per-user `user_permission_grants` row. No role-wide ADMIN mapping is allowed.
- Added `GET /admin/bookings` with session authentication, `booking.read`, `Cache-Control: private, no-store`, validated query/search/date/departure filters, bounded pagination, and a hard `booking.confirmed_at IS NOT NULL` predicate in both row and count queries. Pending checkout remains excluded server-side regardless of frontend behavior.
- Read projection includes Booking reference/status/confirmation, Trip and Departure references/date, Booker display name, participant count, DP/FULL plan, and aggregate recognized PaymentTransaction amounts/remaining amount. It does not return Booker email/phone, participant PII, NIK, address, health notes, or permit identifiers.
- Added API unit coverage for confirmed-only predicate, DP summary, pagination, and invalid filters. Added frontend `BookingManagementView` for API mode with search, pagination, payment labels, and totals; connected `/dashboard/bookings` to it. No sample Booking rows are used in API mode.
- Important implementation boundary: this read surface does not itself confirm Bookings or recognize payments. Until the payment recognition use case sets `confirmed_at` atomically with a verified PaymentTransaction, the operational list correctly remains empty. Do not fake confirmation or expose `PENDING_PAYMENT` to populate the UI.
- Exact-head CI and PostgreSQL HTTP authorization/integration tests remain required. Need also verify query against the actual migration-backed database, run lint/typecheck/build, and extend D5/D8 permission matrix if its canonical section needs a matching explicit entry.
- PR #177 remains OPEN/DRAFT; `main` is unchanged.

### 9.245 — Frontend contract alignment and RBAC correction

- D7 now specifies the Admin Booking operational list: confirmed-only source, search/pagination, Booker display name, DP/FULL, recognized paid/remaining totals, explicit loading/empty/error/denied states, and no participant PII in the list. API mode no longer uses Booking demo rows.
- Corrected a stale D7 §11.1 statement that all Admin accounts had identical permissions/no per-user override. Current approved model is Owner-managed per-user grants; effective permissions may differ per Admin account. This aligns D7 with D8 and current Identity implementation.
- D5 §2.2 now describes the implemented initial list filters and response allowlist; D8 `booking.read` explicitly permits Booker display name and aggregate Booking/payment summary only, not Booker contact or participant PII; D10 includes authorization and PII allowlist acceptance.
- Latest implementation files include the dedicated migration `20261223130000_booking_read_permission`, `BookingReadController`, `BookingReadService`, unit tests, and `BookingManagementView`. Backend query hard-filters `confirmed_at IS NOT NULL` for both rows and count; it does not rely on client-side filtering.
- CI run #4584 (`51309957021`) started for commit `0e83d4603f3477c3196d6033ff0c7d8ea957bd8f` while PR head advanced to `002b4836cf890f1ea09c011b41ed208840f5c247`; this is not yet exact-head evidence for the latest D7 update. A fresh exact-head CI result remains required.
- Payment recognition/Midtrans runtime, Admin Booking detail/participant/permit workspaces, abandoned checkout PII cleanup, PostgreSQL HTTP authorization tests, and browser E2E remain incomplete. The current list intentionally returns no pending/unconfirmed rows; it will populate only after the verified payment use case sets `confirmed_at`.

### 9.246 — CI migration/RBAC correction dan sinkronisasi kontrak

- Memperbaiki migration `20261223120000_booking_permit_code_optional` agar memakai kolom fisik canonical `registered_address_ciphertext`, tidak mereferensikan `temporary_restricted_uploads` atau KTP_FRONT evidence, dan tidak lagi mewajibkan `hiking_booking_code`. Completeness guard tetap memvalidasi Booker, NIK terenkripsi, kontak, DOB, gender, alamat terdaftar terenkripsi, emergency contact, dan binding slot checkout yang selesai.
- Memperbaiki migration `20261223130000_booking_read_permission`: permission catalog `booking.read` tetap terdaftar, tetapi tidak ada role-wide grant. OWNER menggunakan Owner bypass; ADMIN hanya memperoleh capability melalui active `user_permission_grants` per akun. Migration juga memastikan tidak ada mapping `booking.read` tersisa pada `role_permissions`.
- Menyelaraskan D2, D4, D6, D7, D8, D10, serta memperbaiki format baris D5. Kode izin opsional saat checkout; Private Trip V1 memakai Booking langsung melalui Departure + PricePackage/tier; RBAC ADMIN default-deny per akun. D5 sudah memuat model permission per-user dan dipertahankan.
- **Validasi masih menunggu:** jalankan seluruh migration dari database kosong, SQL assertions termasuk `user_permission_grants_behavior.sql`, PostgreSQL integration, build/typecheck, dan CI exact-head. Perubahan ini belum boleh dianggap lulus hanya karena file berhasil diperbarui.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.247 — Perbaikan CI lint Booking frontend

- CI run #4594 berhasil melewati seluruh migration PostgreSQL dan SQL assertions, termasuk `user_permission_grants_behavior.sql`. Kegagalan aktual hanya pada `rush lint` untuk `apps/web/src/modules/booking/booking-management-view.tsx:95`.
- Penyebab: file memuat directive `eslint-disable-next-line react-hooks/exhaustive-deps`, tetapi rule tersebut tidak tersedia pada konfigurasi ESLint flat config aplikasi (plugin `react-hooks` memang tidak terpasang/terdaftar). ESLint menganggap directive yang tidak dikenal sebagai error.
- Perbaikan: hapus directive suppression yang tidak valid dan komentar yang menyertainya; effect tetap bergantung pada snapshot `canRead` sebagaimana implementasi sebelumnya. Tidak menambah dependency/plugin baru atau menonaktifkan lint.
- Commit perbaikan: `80b988d3a6f9d3440d70d02ed3a92b6d15e3f312`. Validasi akhir menunggu CI exact-head yang dipicu commit ini.

### 9.248 — CI typecheck: optional hiking permit DTO test fixture

- CI run #4596 (51330727041) ran on commit 2c67a9ecd2188d4660c37b3e76a69b8663e2e6e6. PostgreSQL migrations/catalog assertions, all SQL behavior assertions, lint, API/database build, web build, backup/restore browser flow, Finance importer, and encrypted backup/restore runtime steps passed. The only failing step was `rush typecheck`; tests were skipped because the job stops after typecheck failure.
- Exact compiler error: `apps/api/src/modules/booking/create-booking.dto.spec.ts(35,12): TS2790` — deleting `hikingBookingCode` from an inferred fixture type where the property is required by the fixture factory's static type.
- Production contract was already correct: `CreateBookingParticipantDto.hikingBookingCode?: string | null` with `@IsOptional()`. The failure was only in the test fixture construction, not the optional permit-code DTO contract or runtime validation.
- Fix: construct the omission case with object rest destructuring to create a payload whose participant truly lacks `hikingBookingCode`; validate that payload through `plainToInstance` as before. No production behavior or type contract was weakened.
- Fix commit: `6ddbe1b24fc786f41f3a4bd2d448eb4b847e17c7`. Exact-head CI validation is still pending; do not mark CI green until the new run completes.
- PR #177 remains OPEN/DRAFT; `main` is unchanged.

### 9.249 — Koreksi lanjutan CI typecheck: narrowing elemen fixture peserta

- CI run #4598 (run ID `51331842383`) pada commit tracker `2dff5bee2ce98293d18aeb8b5663c2c3ac35b867` kembali melewati migrasi PostgreSQL, seluruh SQL assertions, lint, build API/database, build web, browser CMS backup/restore, Finance importer, serta encrypted backup/restore runtime.
- Satu-satunya step gagal tetap `Typecheck all Rush projects`, dengan error `TS2339` pada `create-booking.dto.spec.ts:35`: TypeScript menganggap elemen pertama hasil destructuring array dapat bernilai `undefined`, sehingga properti `hikingBookingCode` tidak dapat dibaca.
- Penyebab koreksi sebelumnya belum lengkap: object-rest destructuring langsung dari array tidak mempertahankan non-null narrowing pada elemen pertama.
- Perbaikan lanjutan: ambil `input.participants[0]!` ke variabel `firstParticipant`, lalu lakukan object-rest destructuring pada objek yang sudah dipersempit. Payload hasilnya tetap benar-benar menghilangkan `hikingBookingCode`; DTO produksi tidak diubah dan tidak ada validasi yang dilonggarkan.
- Commit perbaikan: `73cdb84da4192b74c9191af040d371659ec8e76c`. Exact-head CI berikutnya wajib dijalankan; sampai hasilnya selesai, typecheck/test dan CI belum dinyatakan lulus.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.250 — CI hijau dan sinkronisasi dokumentasi Private Trip Offer

- CI #4600 (run ID `51333170051`) pada exact branch head `3101f271e763a1d2c201e06b3165cd27e294c778` SUCCESS. Seluruh migrasi PostgreSQL 18.7, schema/catalog/behavior assertions, lint, build API/database/web, typecheck seluruh Rush projects, test seluruh Rush projects, Owner CMS backup/restore browser flow, Finance importer, serta encrypted PostgreSQL/media backup dan restore lulus.
- Mengonfirmasi dua koreksi CI sebelumnya: lint suppression yang tidak terdaftar dan fixture test `hikingBookingCode` yang belum dinarrow oleh TypeScript. Tidak ada perubahan production DTO untuk memperbaiki test fixture.
- Audit silang menemukan beberapa bagian kontrak historis PrivateTripRequest/Offer masih menjelaskan penerimaan Offer seolah alur V1. APIContracts §3.3–§3.4 kini ditandai legacy/deferred; FrontendSpecification §3.7 tidak lagi mensyaratkan layar penerimaan Offer; DomainModel menegaskan tidak ada konversi Offer menjadi Booking pada V1. Private Trip V1 tetap memakai Departure + PricePackage tier dan checkout Booking standar.
- SiteConfigurationTechnicalSpecification dipertahankan sebagai rekam teknis pendukung, bukan dokumen kanonis. Status implementasi lama dan catatan pertanyaan terbuka yang telah digantikan keputusan Owner diberi penjelasan historis. Dokumen ditambahkan ke indeks README pada bagian non-kanonis; D1–D10 tetap sumber kontrak dan ImplementationProgress satu-satunya tracker status.
- Perubahan dokumen di atas tidak mengubah keputusan produk, schema, API runtime, atau perilaku aplikasi. Exact-head CI untuk commit dokumentasi/tracker ini tetap wajib.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.251 — CI #4604 hijau dan penutupan sinkronisasi dokumentasi

- CI #4604 (run ID `51334435958`) pada exact branch head `a11f91a8b32bcad9f15fe3e1882b94b649002030` SUCCESS. Seluruh migration PostgreSQL 18.7, schema/catalog/behavior assertions, lint, build API/database/web, typecheck seluruh Rush projects, test seluruh Rush projects, Owner CMS backup/restore browser flow, Finance importer, dan encrypted backup/restore runtime lulus.
- DomainModel §5.3 kini secara eksplisit menandai penerimaan PrivateTripOffer dan konversinya menjadi Booking sebagai legacy/deferred. Rincian transaksi dipertahankan untuk dokumentasi historis, bukan workflow NUN V1. Private Trip V1 tetap menggunakan Departure + PricePackage tier + checkout Booking standar.
- SecuritySpecification §14.1 kini menjelaskan bahwa `hikingBookingCode` opsional, bukan prasyarat checkout, dan dapat dicatat/diperbarui Admin setelah kode resmi tersedia dengan audit trail. DatabaseSchema telah menyatakan kolom tersebut nullable/opsional dan bukan bagian completeness CHECK; tidak perlu perubahan D4.
- Perubahan dokumentasi ini tidak mengubah runtime, schema, atau keputusan produk. CI exact-head untuk commit dokumentasi/tracker berikutnya tetap wajib.
- Tahap berikutnya adalah pemeriksaan terarah Payment/Midtrans: cocokkan D1–D10 dan skema PaymentAttempt/PaymentObligation/PaymentTransaction terhadap implementasi service/controller, webhook authenticity, Get Status reconciliation, idempotency, atomic Booking confirmation, expiry/capacity release, serta frontend checkout/status. Implementasi dilakukan bertahap setelah gap kontrak dan test boundary terpetakan.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.252 — Midtrans server adapter: Snap create, Get Status, dan signature verification

- CI #4605 (run ID `51337433116`) pada exact PR head `7942fa0f01fe9db07728a91aea4db7e9c03a985a` SUCCESS. Seluruh 54 langkah termasuk PostgreSQL migration/assertions, lint, API/database build, web build, CMS browser E2E, Finance importer, encrypted backup/restore, typecheck, dan test lulus.
- Pemeriksaan D2 §12.2.5 menegaskan checkout tetap di website NUN, Snap token dibuat backend, Server Key tidak pernah ke browser, webhook harus signature-verified, status ambigu direkonsiliasi melalui Get Status, dan hanya transaksi provider terverifikasi boleh menjadi PaymentTransaction. D9/D10 menetapkan verifikasi dan pengujian sebagai batas rilis.
- Ditambahkan `MidtransService` sebagai adapter server-side sederhana: Snap transaction creation via environment-specific endpoint, Get Status, timeout, strict order/amount/response validation, 404 Get Status diperlakukan sebagai status belum tersedia (Snap belum dipilih metode bayar), dan respons provider/credential tidak diekspos.
- Verifikasi notifikasi memakai `MIDTRANS_SIGNATURE_SECRET_KEY` terpisah dari `MIDTRANS_SERVER_KEY`, SHA-512 dan constant-time comparison, serta merchant ID check. Ini mengikuti dokumentasi Access Keys Midtrans yang diperbarui 28 Oktober 2026: Signature Secret Key kini terpisah dari Server Key. `MIDTRANS_CLIENT_KEY` disediakan untuk integrasi browser Snap berikutnya; tidak ada key nyata yang dimasukkan ke repository.
- Adapter mengembalikan hanya token/redirect URL dan status allowlist. Ia **tidak** membuat PaymentTransaction, tidak mengubah Booking menjadi CONFIRMED, dan tidak menganggap Snap token/redirect sebagai pembayaran. Network/HTTP create outcome yang tidak pasti menghasilkan error `MIDTRANS_CREATE_OUTCOME_UNKNOWN`; caller wajib mempertahankan attempt UNKNOWN dan melakukan Get Status reconciliation sebelum retry.
- Batas slice: belum ada PaymentAttempt orchestration/controller, webhook controller, atomic transaction recognition/participant allocations, H-3/expiry worker, atau frontend checkout. Tidak boleh mengaktifkan metode pembayaran di UI sampai seluruh alur itu dan onboarding merchant diuji.
- Ditambahkan unit tests untuk Snap request/auth, invalid IDR/order input, Get Status 404, signature key, dan merchant ID. Exact-head CI berikutnya wajib membuktikan lint/build/typecheck/test dan seluruh PostgreSQL/browser/runtime checks.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.253 — Checkout WNI attestation eksplisit dan sinkronisasi kontrak

- Baseline sebelum remediasi diverifikasi ulang: `main` = `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`; PR #177 branch head awal = `db5379735a7482cd260c91b8d692bb89472f4f7f`; branch 975 commit ahead dan 0 behind. Tidak ada perubahan pada `main`.
- Mengganti payload checkout dari boolean generik `bookerAttestation` menjadi `bookerAttestationVersion` dengan satu nilai yang diterima `NUN_WNI_GROUP_DATA_V1`. DTO menolak nilai hilang, nilai lama/generik, atau versi tidak dikenal; cross-field assertion juga memeriksa nilai versi secara eksplisit.
- CreateBookingService menyimpan identifier versi tersebut pada `bookings.attestation_text_version` bersama timestamp server-side dan `data_attested_by_booker=true`. Tidak ada perubahan kolom/schema atau penyimpanan teks bebas dari client.
- Unit test DTO diperbarui untuk payload versi baru dan menolak versi lama maupun field yang hilang. Test belum dijalankan pada lingkungan repository; hasilnya tidak boleh diasumsikan.
- Menyelaraskan D2 BusinessRules, D3 DomainModel, D4 DatabaseSchema, D5 APIContracts, D6 SystemArchitecture, D7 FrontendSpecification, D8 SecuritySpecification, D9 RuntimeOperations, dan D10 TestingAndRelease. D1 diperiksa dan tidak memerlukan perubahan. Teks attestation menyatakan deklarasi Booker bahwa semua peserta WNI, data rombongan benar, serta Privacy Notice versi yang ditampilkan; deklarasi ini bukan verifikasi kewarganegaraan. NIK 16 digit tidak dianggap sebagai bukti WNI.
- **Catatan historis (sudah superseded):** pada tahap audit tersebut alamat belum memiliki sumber requirement yang otoritatif. Keputusan Owner §9.256 menetapkan pengaturan alamat per Trip melalui `participantRequirements.registeredAddressRequired`; tidak ada policy Destination yang aktif.
- Pemeriksaan D1–D10 setelah sinkronisasi tidak menemukan lagi referensi kontrak lama `bookerAttestation: true`, `BOOKER_CHECKOUT_V1`, atau `booker-group-data-v1`. Exact-head lint/typecheck/test/CI masih menunggu.
- Rencana berikut pada saat itu telah superseded oleh keputusan Owner §9.256 dan implementasi per-Trip address requirement.

### 9.254 — Historical (superseded by §9.256): Destination-specific address policy and checkout intake version 2

- Implementasi sementara saat itu menambahkan policy alamat pada Destination. Mekanisme tersebut dibatalkan oleh keputusan Owner §9.256; baris ini dipertahankan hanya sebagai riwayat dan bukan desain aktif.
- Catalog Admin API/DTO dan `CatalogSourceManagementView` kini membaca/mengelola policy per Destination. Perubahan source policy memperbarui draft revision produk terdampak melalui `TravelProductRevisionCoordinator`; policy baru hanya berlaku setelah revision Preview/Review/Publish. Publish gate menolak produk yang memuat Destination tanpa policy `REQUIRED`/`NOT_REQUIRED`.
- `TravelProductSnapshotBuilder` menyalin policy ke `TravelProductRevision` published snapshot. `CreateBookingService` menghitung kebutuhan alamat hanya dari Departure's published snapshot: satu Destination REQUIRED membuat alamat wajib bagi seluruh peserta; seluruh Destination NOT_REQUIRED atau tidak ada Destination membuat alamat opsional; nilai hilang/UNVERIFIED menolak checkout. Client tidak dapat mengirim flag requirement.
- `CreateBookingParticipantDto.registeredAddress` kini opsional; bila dikirim tetap divalidasi dan dienkripsi, sedangkan tidak diperlukan disimpan NULL. Booking/Participant intake dinaikkan ke version 2. Migration memperluas CHECK/deferred completeness guard: version 1 historis tetap mewajibkan alamat, version 2 membaca immutable `booking_price_snapshots.snapshot_data.sourceSnapshot.travelProduct.destinations` dan mewajibkan ciphertext bila policy memerlukannya.
- Menambahkan unit coverage untuk destination policy resolution, optional/required participant address, registry publish gate, snapshot policy projection, Catalog source projection, Destination DTO allowlist, serta schema catalog assertions. Tidak ada tes yang dijalankan lokal dalam sesi ini; hasil masih menunggu CI.
- Menyelaraskan D2 BusinessRules, D3 DomainModel, D4 DatabaseSchema, D5 APIContracts, D6 SystemArchitecture, D7 FrontendSpecification, D8 SecuritySpecification, D9 RuntimeOperations, dan D10 TestingAndRelease. D1 diperiksa dan tidak memerlukan perubahan. D5 juga menjelaskan DTO Admin Destination dan sumber policy server-side.
- Dampak rollout: Destination lama bernilai UNVERIFIED. Admin harus memverifikasi policy setiap Destination yang dipakai, lalu Preview/Review/Publish ulang produk terkait. Published revision lama yang belum membawa policy tetap dapat dibaca sebagai konten historis, tetapi checkout ditolak sampai produk memakai revision baru yang sudah memuat policy terverifikasi. Produk tanpa relasi Destination tidak memerlukan alamat.
- CI run `51414720406` sedang QUEUED pada head sebelum update tracker (`bc2fe3e60acc80940267c5f6e560687d7455914c`); commit tracker ini akan mengubah exact head sehingga validasi exact-head berikutnya tetap wajib. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.255 — CI exact-head lulus untuk WNI attestation dan destination address policy

- CI GitHub Actions run `51414816284` pada exact head `ec3231e229dfeb1bc336adb323f89a75f4c7b890` berstatus SUCCESS. Semua langkah lulus: PostgreSQL 18.7 migrations dan schema/catalog/behavior assertions, lint seluruh Rush projects, build API/database, build web, browser Owner CMS backup/restore, Finance importer, encrypted backup/restore runtime, typecheck seluruh Rush projects, dan seluruh test Rush projects.
- CI exact-head tersebut membuktikan implementasi sementara pada saat itu saja. Hasil itu tidak memvalidasi pengganti pada §9.256; CI exact-head baru tetap diperlukan.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.256 — CI exact-head lulus setelah pencatatan tracker remediasi

- CI run `51415603510` pada exact PR head `77d0149eb953b03391b95c5875b72ce36687d6a6` SUCCESS. Seluruh migration PostgreSQL 18.7, schema/catalog/behavior assertions, lint, API/database/web build, browser CMS backup/restore, Finance importer, encrypted backup/restore runtime, typecheck, dan seluruh test Rush projects lulus.
- Perubahan setelah SHA tersebut memerlukan validasi CI exact-head baru. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.257 — PaymentAttempt/Midtrans application lifecycle dan participant allocation

- Ditambahkan `PaymentAllocationService` dengan deterministic largest-remainder split, tie-break participant UUID, exact minor-unit total, dan perhitungan BALANCE dari remaining share peserta ACTIVE setelah allocation adjustment. Unit tests mencakup exact sum, weighted split, deterministic tie-break, equal-weight fallback, dan decimal conversion.
- Ditambahkan `PaymentAttemptService` untuk membuat attempt server-side dari PaymentObligation/stage; nominal FULL/DEPOSIT/BALANCE dihitung dari snapshot dan ledger, bukan input nominal browser. Snap create dijalankan di luar transaksi bisnis; CREATING/PENDING/UNKNOWN memblokir attempt payable kedua. Known local config/input rejection menjadi FAILED; outcome provider yang tidak diketahui menjadi UNKNOWN dan wajib direkonsiliasi.
- Ditambahkan `POST /public/bookings/{bookingReference}/payment-attempts` dan `GET /public/bookings/{bookingReference}/payment-instructions`. Booking access grant divalidasi, POST mengharuskan CSRF + Origin + Idempotency-Key, GET/POST no-store, dan Snap token hanya dikembalikan ke Booker yang memiliki grant.
- `POST /public/bookings` kini mengembalikan `meta.csrfToken` yang terikat pada cookie booking access. HMAC digest Booking diselaraskan antara CreateBookingService dan PublicAccessGrantService; validasi tetap menerima digest legacy agar grant yang telah diterbitkan tidak langsung invalid. Nama/atribut cookie mengikuti Secure production dan path per Booking.
- Ditambahkan exact `POST /public/payments/midtrans/notifications`: signature/merchant diverifikasi sebelum Get Status; status server provider menjadi sumber kebenaran; provider-event IdempotencyRecord, amount/currency/order/stage check, PaymentException untuk mismatch/late/reversal, PaymentTransaction append-only, participant allocation, PaymentObligation update, Booking confirmation, dan provider-expiry Booking/capacity release dijalankan atomik. Timestamp Midtrans tanpa timezone diinterpretasikan sebagai GMT+7.
- Invalid signature ditolak dan dicatat sebagai Security AuditEvent. Origin middleware mengecualikan hanya exact webhook POST route; method/path lain tetap terkena Origin policy.
- Ditambahkan Admin `POST /admin/payments/attempts/{attemptId}/reconcile` melalui Midtrans Get Status dengan `payment.attempt.reconcile`, per-user grant, reason, Idempotency-Key, dan AuditEvent; tidak ada role-wide ADMIN grant.
- Migration `20261224110000_payment_attempt_lifecycle_integrity` menambahkan status CHECK, provider display-data allowlist, dan unique provider transaction reference. Migration `20261224120000_payment_attempt_reconcile_permission` menambahkan permission per-user. Prisma schema dan PostgreSQL behavior/integration assertions diselaraskan.
- D4, D5, D7, D8, D9, D10 diperbarui untuk kontrak persistence/API/frontend/security/runtime/test.
- Unit tests ditambahkan untuk participant allocation, signature boundary, dan exact webhook origin exemption; PostgreSQL integration tests menambahkan pemeriksaan unique provider transaction reference, lifecycle status, dan provider display-data allowlist.
- Batas slice: frontend public checkout/Snap.js belum diintegrasikan; Admin payment reconciliation UI belum dibuat. H-3 forfeiture processor, 7-day abandoned checkout PII cleanup, regular Refund/Payout workflow, dan test browser checkout/payment masih belum selesai. Jangan mengaktifkan pembayaran pelanggan sebelum integrasi frontend dan acceptance/E2E selesai.
- CI exact-head run `51420582092` untuk commit `c45fefc0f47bfd4234cc7f51847dc42fb8b40902` sedang berjalan; belum dinyatakan lulus. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh.

### 9.258 — Public checkout/payment status integration dan recovery hardening

- Catatan koreksi pada saat itu telah digantikan oleh keputusan Owner §9.256. Tidak ada policy alamat per Destination yang aktif; field alamat tetap dienkripsi dan kewajibannya kini berasal dari boolean per Trip. CI historis tidak memvalidasi implementasi pengganti.
- Menambahkan frontend `/checkout?product={slug}&package={pricePackageId}` dari CTA detail produk. Flow memuat Departure/paket/tier/Meeting Point/Add-on yang eligible, membuat PublicCheckoutContext, mengikat peserta ke slot server, mengumpulkan Booker/peserta/kontak darurat, NIK teks, alamat kondisional, kode izin opsional, dan catatan kesehatan opsional.
- Checkout menampilkan Privacy Notice published dari konfigurasi Footer dan attestation persis `NUN_WNI_GROUP_DATA_V1`; versi disimpan sebagai identifier yang disetujui. UI memvalidasi usia minimal 17 tahun saat pemesanan. Tidak ada unggahan KTP, bukti pembayaran manual, portal peserta publik, atau pemilihan nama untuk Add-on per peserta.
- Add-on `PER_PARTICIPANT` menerima quantity 1..participantCount tanpa pemilihan nama; `PER_BOOKING` satu kali; `PER_UNIT/PER_GUIDE` mengikuti batas Admin. Review akhir menampilkan ringkasan non-PII dan estimasi harga; backend tetap menghitung total otoritatif.
- Menghubungkan submit Booking ke `/public/bookings` dengan Idempotency-Key dan slot IDs. API client sekarang membaca `csrfToken` baik dari root response maupun `meta.csrfToken`; token booking menggantikan token checkout setelah Booking dibuat.
- Mengganti demo `/booking/{reference}` dengan payment status view yang hanya menampilkan ringkasan non-PII dan memerlukan cookie `PublicBookingAccessGrant`; route `check-order` tidak lagi melakukan lookup publik berdasarkan reference. GET payment-instructions menerbitkan ulang `meta.csrfToken` agar pembayaran dapat dilanjutkan setelah refresh.
- Snap.js hanya dimuat dari host resmi sandbox/production berdasarkan `NEXT_PUBLIC_MIDTRANS_ENVIRONMENT` dan `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY`; tidak ada Server Key/Signature Secret Key di browser. Callback Snap hanya memicu refresh status; UNKNOWN/CREATING/EXCEPTION tidak menawarkan retry pembayaran.
- PaymentAttempt reconciliation diperkeras: provider event identity mengikat order ID + transaction ID + status + status code; duplicate transaction ID pada order berbeda membuat PaymentException dan tidak membuat PaymentTransaction kedua. Capture fraud challenge tetap PENDING, fraud deny menjadi DENIED.
- Admin Get Status 404 memulihkan UNKNOWN tanpa Snap token menjadi FAILED agar retry aman; UNKNOWN dengan token tersimpan dipulihkan menjadi PENDING; CREATING tanpa token hanya dapat menjadi FAILED setelah grace 30 detik dan Get Status 404, lebih lama dari timeout Snap create 10 detik. Tidak ada payment-expiry worker baru.
- Memperbaiki kontrak AuditService/OutboxService dan normalisasi RequestContext setelah CI #51422691900 gagal pada SHA `b63042d6ee18d2a631638ffa2c128f9b752749cd` dengan error type-check di controller/service PaymentAttempt. Perbaikan setelah SHA tersebut belum memperoleh bukti CI exact-head; jangan menyatakan lint/build/typecheck/test lulus.
- D5, D7, D9, dan D10 diperbarui untuk CSRF refresh, checkout, private payment status, provider event collision, Get Status 404 recovery, serta acceptance cases.
- Batas slice yang masih terbuka: Admin payment reconciliation UI/list attempt, Admin Booking detail/participant/permit workspace, H-3 forfeiture processor, abandoned checkout PII cleanup 7 hari, regular Refund/Payout workflow, Crew/TripExecution UI/runtime, dan browser E2E checkout/payment. Midtrans onboarding/sandbox transaction nyata juga belum dilakukan.
- PR #177 tetap OPEN/DRAFT; `main` tidak disentuh. Semua tes/CI exact-head setelah perubahan §9.258 masih wajib dijalankan.

### 9.259 — Exact-head CI manual dispatch

- Workflow CI tetap memakai trigger `pull_request` dan `push` ke `main`; tidak menambahkan `workflow_dispatch` karena GitHub mensyaratkan workflow tersebut tersedia pada default branch, sedangkan `main` tidak boleh diubah.
- Branch code head terakhir sebelum koreksi tracker ini adalah `c0a4f2b18ecc94354a98d610d56d39f3dd89d8d1`. Actions run terakhir yang tersedia tetap run #51422691900 pada SHA lama `b63042d6ee18d2a631638ffa2c128f9b752749cd` dengan status FAILURE; run yang lebih baru dibatalkan ketika branch terus diperbarui. Belum ada CI run pada head terkini. Jangan menganggap perbaikan setelah SHA gagal telah tervalidasi.
- Untuk memicu CI exact head, sinkronkan branch lokal lalu push satu commit baru dari user (boleh empty commit) agar GitHub menerima event `pull_request synchronize`: `git fetch origin`; `git switch remediation/audit-findings-2026-12-20`; `git pull --ff-only origin remediation/audit-findings-2026-12-20`; `git commit --allow-empty -m "ci: validate payment checkout integration"`; `git push origin remediation/audit-findings-2026-12-20`. Setelah itu periksa `gh run list --branch remediation/audit-findings-2026-12-20 --limit 5` dan tunggu semua job selesai. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh.

### 9.256 — Keputusan Owner: alamat peserta diatur per Trip, bukan per Destination

- Diskusi Owner tanggal 2026-12-24 membatalkan mekanisme kebijakan alamat per Destination. `registered_address_policy`, enum `UNVERIFIED/REQUIRED/NOT_REQUIRED`, pengaturan pada Catalog Destination, publish gate, salinan policy Destination ke TravelProduct snapshot, dan validasi checkout berbasis Destination tidak lagi menjadi desain NUN V1.
- Formulir Checkout/Booking adalah bagian sistem tetap yang dibangun langsung pada frontend dan backend. Struktur, field, validasi, serta perilaku keamanan formulir bukan konten CMS dan tidak dapat diedit melalui CMS.
- Field alamat peserta selalu tersedia pada formulir Booking. Admin mengatur `participantRequirements.registeredAddressRequired` melalui checkbox **Wajib isi alamat** pada editor operasional Buat Trip/Edit Trip. Default Trip baru OFF/tidak dicentang; ON mewajibkan alamat setiap peserta; OFF menjadikannya opsional. Pengaturan menjadi efektif setelah Trip revision dipublikasikan.
- Pengaturan alamat merupakan kebutuhan operasional NUN per Trip (misalnya untuk penjemputan), bukan pemeriksaan atau penegakan peraturan destinasi. NUN menjelaskan kebutuhan peserta di deskripsi Trip.
- Migration `20261224100000_destination_registered_address_policy` tetap immutable sebagai sejarah. Migration korektif forward-only `20261224130000_trip_participant_address_requirement` menghapus kolom/constraint Destination dan mengganti deferred guard agar membaca boolean dari immutable BookingPriceSnapshot. Tidak ada penghapusan ciphertext alamat, perubahan data Booking lama, atau pelemahan enkripsi/authorization PII. Intake version 1 historis tetap mewajibkan alamat.
- Implementasi backend, database, frontend Admin, frontend Checkout, dan dokumen kontrak telah diperbarui pada batch ini. Status validasi CI exact-head dan regression tests masih harus diverifikasi setelah seluruh perubahan selesai.

### 9.260 — Admin PaymentAttempt monitoring dan rekonsiliasi UI

- Audit lanjutan menemukan backend `POST /admin/payments/attempts/{attemptId}/reconcile` tersedia tetapi belum ada endpoint daftar PaymentAttempt dan workspace Admin. Admin belum memiliki jalur operasional untuk menemukan attempt UNKNOWN/PENDING yang memerlukan pemeriksaan.
- Ditambahkan `GET /admin/payments/attempts` dengan permission eksplisit `payment.attempt.reconcile`, filter pencarian/status, pagination 1–100, `no-store`, dan projection non-PII tanpa provider secret/raw payload.
- Ditambahkan workspace `/dashboard/payments` untuk memantau attempt, melihat status/provider status dan expiry dari backend, serta memanggil Get Status Midtrans dengan alasan wajib, CSRF, Idempotency-Key baru, lalu refresh hasil server.
- Tidak ada aksi manual untuk mengubah nominal atau menandai pembayaran sebagai paid. Status terminal tidak menyediakan tombol rekonsiliasi.
- Unit tests ditambahkan untuk projection/pagination/filter allowlist. CI dan local test exact-head belum dijalankan; user akan melakukan fetch/pull lokal nanti, sehingga hasil CI belum diklaim.
- PR #177 tetap OPEN/DRAFT; `main` tidak disentuh.

### 9.261 — Perbaikan Owner system permission bypass

- Review migration `20261224120000_payment_attempt_reconcile_permission` menemukan permission `payment.attempt.reconcile` sengaja tidak diberikan melalui role-wide grant dan mengandalkan system bypass Owner. Namun `PermissionsGuard` sebelumnya hanya memeriksa daftar permission sehingga Owner dengan MFA aktif juga tertolak.
- `AuthenticatedUser` kini membawa `isOwner` dari hasil query sesi `AuthService`; `PermissionsGuard` mengizinkan bypass hanya bila `isOwner=true` dan `mfaEnabled=true`. Autentikasi sesi tetap menolak Owner yang belum menyelesaikan challenge MFA atau belum mendaftarkan MFA sesuai bootstrap policy. Frontend `/auth/me` juga mengembalikan `isOwner`; AuthGate, navigasi dashboard, dan workspace PaymentAttempt menghormati system authority Owner setelah MFA, sehingga Owner tidak tersembunyi dari menu hanya karena permission itu sengaja tidak diberi role-wide grant.
- Admin non-Owner tetap memerlukan per-user grant; tidak ada perubahan role-wide ADMIN. Regression tests ditambahkan untuk seluruh tiga kondisi.
- CI/local validation exact-head belum dijalankan; PR #177 tetap OPEN/DRAFT dan `main` tidak disentuh.

### 9.262 — Verifikasi residual Destination address-policy references

- Pemindaian seluruh patch PR #177 (291 file berubah) menemukan tidak ada lagi penggunaan aktif policy Destination pada Catalog Admin DTO/service/UI, publish validation, snapshot builder, atau Booking checkout service.
- Referensi `registered_address_policy` yang tersisa adalah migration historis `20261224100000_destination_registered_address_policy` (dipertahankan immutable), migration korektif `20261224130000_trip_participant_address_requirement` (menghapus kolom/constraint), dan schema catalog assertion yang memastikan kolom/constraint tidak ada.
- `registeredAddressPolicy` masih diizinkan secara inert oleh snapshot registry dan satu regression test agar published snapshot historis tetap dapat dibaca; field tersebut tidak ditulis oleh snapshot baru dan tidak dipakai untuk keputusan publish/checkout. Data Booking/snapshot lama tidak diubah.
- Referensi SIMAKSI pada D2 yang tampak dalam diff merupakan baris lama yang dihapus; konten D2 saat ini sudah memakai pengaturan alamat operasional per Trip dan menyatakan Core tidak menegakkan peraturan destinasi.
- Ini merupakan hasil pemindaian patch PR; CI exact-head masih belum berjalan. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh.

### 9.263 — Pemisahan visual Workspace Admin Pembayaran

- Workspace /dashboard/payments kini memisahkan PaymentAttempt menjadi empat kelompok yang tidak dicampur: berhasil (SETTLED), dalam proses/perlu pemeriksaan (CREATING, PENDING, UNKNOWN), tidak berhasil (FAILED, EXPIRED, CANCELLED, DENIED), dan pengecualian (EXCEPTION, LATE_SUCCESS).
- Setiap kelompok memiliki keterangan dan jumlah yang secara eksplisit dihitung hanya dari halaman/filter aktif; pagination global tetap berlaku sehingga UI tidak mengklaim jumlah per kelompok sebagai total seluruh database.
- Rekonsiliasi tetap tersedia hanya pada status yang memang dapat diperiksa; tidak ada tombol manual untuk menandai lunas. Projection backend tetap non-PII dan sumber kebenaran status tetap backend/Midtrans.
- Checkout/biodata tanpa PaymentAttempt tidak termasuk dalam daftar Payments. Pemisahan kelompok tidak mengubah aturan bahwa hanya Booking dengan pembayaran awal DP 50% atau FULL 100% terverifikasi yang masuk workspace Booking operasional.
- D7 diperbarui sesuai keputusan Owner. Exact-head lint, typecheck, build, unit/integration test, dan CI belum dijalankan; perubahan belum dinyatakan tervalidasi.
- PR #177 tetap OPEN/DRAFT; main tidak disentuh.

### 9.264 — Penanganan BALANCE yang diterima setelah deadline H-3

- Review alur provider menemukan bahwa pengakuan sukses PaymentAttempt BALANCE sebelumnya belum membandingkan waktu dana diterima provider dengan `PaymentObligation.balance_due_at`; callback sukses setelah deadline berpotensi diproses sebagai pelunasan normal.
- Payment reconciliation kini membaca `balance_due_at` dalam transaksi terkunci. Untuk status sukses yang amount/currency-nya cocok, waktu penerimaan provider terautentikasi (`settlement_time`, fallback `transaction_time`) yang melewati deadline H-3 menghasilkan PaymentException `BALANCE_PAYMENT_AFTER_BUSINESS_DEADLINE` dan PaymentAttempt `LATE_SUCCESS`; tidak membuat PaymentTransaction, alokasi, atau pengakuan pelunasan otomatis.
- Ditambahkan regression test service yang mensimulasikan transaction_time sebelum H-3 tetapi settlement_time setelah H-3, serta memeriksa bahwa exception dibuat dan PaymentTransaction tidak dibuat. Test belum dijalankan.
- D10 menambahkan acceptance bahwa H-3 forfeiture harus menunda peserta bila PaymentAttempt BALANCE masih CREATING/PENDING/UNKNOWN atau PaymentException belum terselesaikan; status provider yang ambigu tidak boleh dianggap tidak dibayar. Runtime H-3 forfeiture processor sendiri masih belum tersedia.
- Exact-head lint, typecheck, build, unit/integration test, dan CI belum dijalankan. PR #177 tetap OPEN/DRAFT; main tidak disentuh.

### 9.265 — Processor forfeiture peserta pada deadline H-3

- Menambahkan PaymentH3ForfeitureWorker sebagai workload in-process pada PaymentModule, dengan batch terbatas (5 rekonsiliasi attempt dan 10 Booking per siklus), interval 60 detik, graceful pause/drain, dan integrasi RuntimeWorkloadCoordinator agar worker berhenti selama backup/restore.
- Processor memakai balance_due_at yang sudah dibekukan pada PaymentObligation dan database clock_timestamp; scope hanya Booking CONFIRMED dengan payment plan DEPOSIT_AND_BALANCE. Ia menghitung ulang remaining share dari ledger per peserta di dalam transaksi dengan lock Departure → Booking → PaymentObligation → PaymentAttempt → BookingParticipant.
- BALANCE attempts CREATING/PENDING/UNKNOWN direkonsiliasi melalui Get Status Midtrans sebelum forfeiture, tanpa menahan lock DB selama provider call. Provider outage/status tidak tersedia dan attempt EXCEPTION menunda forfeiture (fail-closed). LATE_SUCCESS yang sudah terbukti terjadi setelah H-3 tidak memulihkan peserta; unpaid share tetap FORFEITED dan PaymentException tetap tersedia untuk penyelesaian dana.
- Hanya peserta ACTIVE dengan remainingAmount > 0 yang diubah menjadi FORFEITED. Paid-share dan gross PaymentObligation/PaymentTransaction tetap utuh; slot tidak dilepas atau dialihkan otomatis. Perubahan status, AuditEvent SYSTEM_WORKER, dan OutboxMessage domain dicatat dalam transaksi yang sama. Advisory transaction lock per PaymentObligation mencegah dua worker memproses candidate yang sama bersamaan.
- Ditambahkan unit test worker untuk forfeiture per peserta, status PENDING yang menunda, dan EXCEPTION yang menunda; ditambahkan regression test BALANCE settlement yang diterima setelah H-3 menjadi PaymentException tanpa PaymentTransaction. Semua test masih menunggu eksekusi lokal/CI.
- D9 dan D10 diperbarui untuk detail rekonsiliasi provider, late success, audit/outbox, dan fail-closed behavior. Exact-head lint, typecheck, build, unit/integration test, dan CI belum dijalankan. PR #177 tetap OPEN/DRAFT; main tidak disentuh.

### 9.266 — Finalisasi bukti H-3 dan pemulihan ref main

- Worker H-3 kini menyimpan marker evaluasi per PaymentObligation melalui AuditEvent `PAYMENT_H3_FORFEITURE_COMPLETED` atau `PAYMENT_H3_FORFEITURE_NO_UNPAID_BALANCE`; query batch mengecualikan obligation yang sudah selesai dievaluasi sehingga peserta lunas tidak diproses ulang setiap menit. Marker, perubahan peserta, AuditEvent peserta, dan Outbox tetap atomik.
- Test worker diperluas untuk memastikan `LATE_SUCCESS` tetap menjadi exception finansial sambil peserta unpaid diforfeit, serta obligation tanpa unpaid balance ditandai selesai tanpa Outbox/perubahan peserta.
- Catatan pemulihan Git: satu commit helper test (`27e837be7c18df153259dd8c0199d6f13496f68a`) sempat masuk ke ref `main` akibat parameter branch pada satu operasi connector. Ref `main` langsung dipulihkan dengan expected-head guard ke parent persis sebelum operasi tersebut (`ff4ee2efd802a05a21f4b024871d58338d86c7a2`). Verifikasi ulang menunjukkan `main` kembali pada SHA tersebut dan PR #177 tetap pada branch remediation; commit helper tidak lagi menjadi head `main`.
- Exact-head lint, typecheck, build, unit/integration test, dan CI belum dijalankan. PR #177 tetap OPEN/DRAFT; tidak ada perubahan yang tertinggal pada `main`.

### 9.267 — Guard H-3 untuk exception BALANCE dan reschedule race

- Processor kini memeriksa PaymentException BALANCE berstatus OPEN/UNDER_REVIEW di dalam transaksi. Hanya exception late-receipt yang sudah terikat pada attempt LATE_SUCCESS yang boleh tetap terbuka ketika peserta diforfeit; reversal, collision, mismatch, atau exception belum terklasifikasi menunda proses.
- Setelah lock Booking, processor memastikan Departure yang dikunci masih merupakan Departure aktif pada Booking; candidate yang berubah akibat reschedule dilepas untuk diproses ulang pada siklus berikutnya.
- Ditambahkan regression test untuk open/under-review PaymentException non-late yang menunda forfeiture. D9/D10 diselaraskan. Test belum dijalankan.

### 9.268 — Guard lifecycle Departure pada forfeiture H-3

- Kandidat forfeiture kini dibatasi pada Departure berstatus PUBLISHED. Status Departure dibaca ulang setelah row lock; jika berubah menjadi non-published, processor berhenti tanpa mengubah peserta. Booking.departure_id juga harus tetap sama dengan candidate agar reschedule race tidak memproses Departure lama.
- Ditambahkan regression test untuk Departure CANCELLED yang memastikan tidak ada perubahan peserta, AuditEvent, atau Outbox.
- Batas rekonsiliasi provider per siklus ditetapkan 5 attempt (maksimum) agar graceful drain 120 detik saat backup/restore tidak dibebani batch serial terlalu besar; Booking batch menjadi 10.

### 9.269 — Sinkronisasi H-3 dengan pembatalan Departure oleh NUN

- D2 §12.2.9 diperjelas: forfeiture H-3 hanya berlaku selama Departure tetap PUBLISHED; pembatalan/penutupan Departure oleh NUN mengikuti kebijakan pembatalan atau batas operasional terkait, bukan forfeiture peserta otomatis.
- Implementasi worker dan D9/D10 sudah memeriksa status PUBLISHED setelah lock Departure, sehingga keputusan bisnis dan guard runtime konsisten.

### 9.270 — Prioritas validasi amount/currency sebelum klasifikasi late success

- Review ulang cabang provider settlement memastikan amount dan currency harus cocok terlebih dahulu sebelum transaksi diklasifikasikan sebagai late balance receipt. Mismatch tetap menghasilkan PaymentException EXCEPTION untuk review; hanya nominal/currency valid yang dapat menjadi LATE_SUCCESS karena melewati balance_due_at.
- Ini mencegah pembayaran dengan nominal/currency salah tersamarkan sebagai late receipt. Perubahan belum dijalankan pada test suite.

### 9.271 — Cakupan status PaymentException dan batas batch worker

- Guard H-3 kini menunda forfeiture untuk PaymentException BALANCE berstatus OPEN maupun UNDER_REVIEW; hanya exception late-receipt yang sudah terikat pada attempt LATE_SUCCESS yang dikecualikan.
- Batch serial provider dibatasi 5 attempt dan 10 Booking per siklus agar worker lebih mudah drain dalam batas 120 detik pada backup/restore; siklus berikutnya melanjutkan backlog.

### 9.272 — Menyaring PaymentAttempt yang belum actionable dari default Admin list

- GET /admin/payments/attempts kini menyaring default list agar Snap-only PENDING/FAILED tanpa provider_status dan CREATING yang masih baru tidak membebani Admin; UNKNOWN, stale CREATING, status provider yang nyata, dan exception tetap terlihat.
- Pencarian Booking/order reference tetap dapat menampilkan attempt tersembunyi untuk investigasi; filter status tidak mengubah sumber kebenaran backend. Semua PaymentAttempt tetap tersimpan di database untuk rekonsiliasi/retensi, hanya default presentation yang disaring.
- D5, D7, dan test SQL projection diperbarui. Test belum dijalankan.

### 9.273 — Penutupan Snap-only BALANCE attempt pada H-3

- Jika Get Status Midtrans mengembalikan not-found (404), dan attempt BALANCE masih CREATING/PENDING/UNKNOWN tanpa provider_status serta tanpa provider transaction reference, PaymentAttemptService menutup attempt lokal sebagai CANCELLED setelah memverifikasi balance_due_at telah lewat, Booking masih CONFIRMED, dan Departure masih PUBLISHED.
- Penutupan lokal dicatat dengan AuditEvent SYSTEM_WORKER dan OutboxMessage atomik. Ini bukan provider cancellation; jika provider kemudian melaporkan dana diterima setelah H-3, status akan menjadi LATE_SUCCESS/PaymentException dan tidak mengaktifkan peserta kembali. Timeout/network error atau provider PENDING tetap menunda forfeiture.
- H3 worker menginvokasi penutupan hanya pada hasil STATUS_NOT_AVAILABLE; test worker membedakan status provider PENDING (defer) dan not-found (close lalu forfeit). Test belum dijalankan.

### 9.274 — Grace teknis provider, bukan perpanjangan tenggat peserta

- Penutupan Snap-only BALANCE attempt setelah Get Status 404 kini menunggu 30 detik pasca `balance_due_at` dan mengulang pemeriksaan pada siklus worker berikutnya. Ini mengurangi race dengan webhook/status propagation yang tiba tepat di sekitar H-3.
- Tenggat bisnis peserta tetap `balance_due_at`; grace 30 detik hanya menahan finalisasi teknis. Status PENDING provider, timeout, atau network error tetap tidak dianggap gagal dan menunda forfeiture.

### 9.275 — Marker H-3 mengikuti Departure/deadline aktif setelah reschedule

- Marker evaluasi H-3 kini mencatat `departureId` dan `balanceDueAtEpochMs`; query kandidat hanya mengecualikan marker untuk pasangan Departure/deadline yang sama. Reschedule ke Departure atau deadline baru tidak terblokir oleh marker H-3 lama.
- Guard yang sama diterapkan di dalam transaksi setelah row lock, sehingga race reschedule tidak dapat memakai marker milik Departure lama.

### 9.276 — Menyembunyikan penutupan lokal tanpa transaksi provider dari default Payments

- Attempt BALANCE yang ditutup lokal sebagai CANCELLED karena Get Status 404 dan tidak pernah memiliki provider status/reference tetap tercatat untuk audit/retensi, tetapi tidak memenuhi default Admin Payments. CANCELLED hanya tampil default jika ada sinyal provider atau provider transaction reference; pencarian Booking tetap dapat membukanya.
- Filter visibility default kini konsisten untuk PENDING/FAILED/CANCELLED Snap-only, provider-backed terminal status, UNKNOWN, dan stale CREATING.

### 9.277 — Koreksi quoting SQL pada H-3 local attempt closure

- Static source review menemukan dua literal SQL `INTERVAL '30 seconds'` pada method penutupan attempt yang tidak ter-escape sebagai string TypeScript. Keduanya diubah menjadi double-quoted source literals; perilaku database tetap sama.
- Source syntax telah diperiksa ulang secara tekstual; test/typecheck belum dijalankan.

### 9.278 — Perlakuan sentinel status internal Midtrans

- `MIDTRANS_STATUS_NOT_FOUND` dan `MIDTRANS_STATUS_NOT_SELECTED` adalah sentinel internal hasil pemeriksaan, bukan status transaksi provider. Keduanya tidak membuat Snap-only attempt tampil pada default Admin Payments.
- H-3 local closure juga menerima kedua sentinel sebagai kondisi tanpa transaksi provider, dengan tetap mensyaratkan tidak ada provider transaction reference dan deadline + grace teknis telah lewat.

### 9.279 — H-3 setelah PaymentException diselesaikan

- H-3 worker kini membaca semua PaymentException pada PaymentObligation. OPEN/UNDER_REVIEW memblokir forfeiture, kecuali late-receipt BALANCE yang terikat pada attempt LATE_SUCCESS; CLOSED/RETURNED dianggap resolved dan tidak memblokir.
- Attempt EXCEPTION/LATE_SUCCESS tanpa PaymentException yang cocok tetap fail-closed sebagai inkonsistensi finansial. Ditambahkan test agar EXCEPTION OPEN menunda, sedangkan EXCEPTION CLOSED memungkinkan forfeiture bila remaining share masih unpaid.

### 9.280 — Keputusan Owner: refund, DP cutoff H-3, dan pengembalian kapasitas forfeiture (2026-12-24)

**Keputusan bisnis disetujui Owner**

- Refund pembatalan peserta tetap dihitung terhadap tanggal Departure yang dipilih: H-14 atau lebih awal 100%; H-13 sampai H-7 50%; H-6 sampai H-0 0%. Tanggal booking tidak mengubah rentang refund.
- DP tepat 50% atau FULL 100% tersedia hanya jika Booking dibuat sebelum tenggat pelunasan H-3. Booking pada H-3 atau lebih dekat ke keberangkatan hanya menerima FULL 100%, selama Departure masih menerima booking.
- Peserta DP yang belum melunasi sisa kewajibannya sampai H-3 menjadi FORFEITED; paid-share tidak direfund dan unpaid remainder tidak lagi ditagih. Peserta lain dalam Booking agregat tetap diperlakukan berdasarkan paid-share masing-masing.
- Forfeiture mengembalikan kapasitas secara atomik/idempoten: unit PARTICIPANT dikurangi sejumlah peserta yang FORFEITED; unit GROUP dikembalikan hanya ketika tidak ada peserta ACTIVE tersisa dalam Booking. Alokasi historis tetap terlacak.
- Ketersediaan kapasitas tidak membuka pendaftaran. Status Departure, availability ON/OFF, dan booking_closes_at tetap mengendalikan penerimaan Booking baru. Pembayaran terlambat setelah forfeiture tetap PaymentException dan tidak mengaktifkan peserta/Booking otomatis.

**Preflight implementasi pada PR #177 head 527cb2ac5676c73c6f5be3ee5d9de9d0befe636e**

- D2 BusinessRules.md telah diperbarui untuk aturan di atas pada §12.2.5, §12.2.7, dan §12.2.9. Commit: 014f3f472c29042ed8263e62ccd3092058750aee.
- Backend CreateBookingService sudah menolak payment plan DP ketika balanceDueAt (Departure.starts_at - 3 hari) telah lewat. Frontend checkout saat ini masih selalu menampilkan DP dan FULL; perlu menyajikan opsi berdasarkan kelayakan server dan tetap tunduk pada validasi backend.
- Midtrans status reconciliation saat ini mengklasifikasikan BALANCE terlambat menggunakan providerReceivedAt (settlement_time fallback transaction_time), sedangkan providerTransactionAt berasal dari transaction_time. Perlu verifikasi kontrak timestamp provider dan gunakan waktu transaksi yang otoritatif untuk membedakan transaksi sebelum tenggat dengan callback/notifikasi yang terlambat.
- H-3 worker saat ini menandai peserta FORFEITED tetapi secara eksplisit tidak melepas CapacityAllocation. Satu CapacityAllocation per Booking dapat mencakup beberapa peserta; release seluruh alokasi akan salah jika masih ada peserta ACTIVE. Implementasi kapasitas parsial harus mempertahankan ledger historis, idempotensi, unit GROUP/PARTICIPANT, dan konsistensi departures.capacity_allocated.
- D3/D4/D5/D6/D7/D9/D10 harus disinkronkan sesuai kepemilikan masing-masing setelah kontrak ledger/command dan perubahan frontend/backend ditetapkan. D4/migration tidak boleh diklaim selesai sebelum rancangan fisik partial release disepakati dan diuji.

**Status**

- Dokumentasi bisnis D2 diperbarui.
- Preflight kode dan risiko lintas domain ditemukan; implementasi belum selesai.
- Belum ada test/CI yang dijalankan pada perubahan ini. PR #177 tetap Draft; main tidak diubah.
- Langkah berikut: tetapkan representasi ledger pelepasan kapasitas parsial yang append-only, implementasikan command Scheduling dan H-3 worker dalam transaksi yang sama, koreksi timestamp pembayaran, sajikan opsi FULL-only pada checkout berdasarkan waktu server, lalu sinkronkan D1/D3/D4/D5/D6/D7/D9/D10 dan tambah unit/PostgreSQL/browser acceptance tests.

### 9.281 — Sinkronisasi kontrak Owner H-3 lintas dokumen (2026-12-24)

- D1 ProductRequirements: menambahkan aturan refund berdasarkan departure date, cutoff DP H-3, dan pengembalian kapasitas forfeiture.
- D2 BusinessRules: memperbarui §12.2.5, §12.2.7, dan §12.2.9 sebagai sumber keputusan bisnis.
- D3 DomainModel: membedakan cancellation peserta dari forfeiture H-3 dan menetapkan partial release tanpa mengubah snapshot awal CapacityAllocation.
- D5 APIContracts: menetapkan server-derived DP eligibility dan command Scheduling internal untuk pelepasan kapasitas.
- D6 SystemArchitecture: menegaskan Scheduling sebagai pemilik capacity ledger/counter dan pelepasan melalui command port dalam transaksi H-3.
- D7 FrontendSpecification: menetapkan UI hanya menampilkan DP sebelum cutoff dan FULL-only mulai H-3; jam perangkat bukan otoritas.
- D9 RuntimeOperations: memperbarui kontrak H-3 worker untuk partial capacity return dan larangan membuka booking window otomatis.
- D10 TestingAndRelease: mengganti acceptance lama yang melarang pelepasan kapasitas forfeiture dengan skenario unit PARTICIPANT/GROUP, idempotensi, dan booking-window invariants.
- D4 DatabaseSchema belum diubah: rancangan fisik append-only capacity release ledger dan migration forward-only harus ditetapkan bersamaan dengan implementasi Scheduling, bukan didokumentasikan sebagai tabel yang belum ada.
- Implementasi frontend/backend dan pengujian belum selesai. Current CI tidak boleh dianggap lulus berdasarkan CI lama. PR tetap Draft; main tidak diubah.

### 9.282 — Keputusan Owner: dua metode reschedule peserta dan preflight model (2026-12-24)

**Keputusan bisnis disetujui Owner; D2 menjadi sumber aturan**

- Reschedule tersedia melalui dua metode: per peserta (satu atau beberapa peserta terpilih) dan per Booking/rombongan (seluruh peserta yang masih berada pada Booking dan masih memenuhi syarat).
- Maksimal satu kali per peserta secara total, baik melalui metode individu maupun rombongan. Peserta yang sudah pernah reschedule tidak ikut dipindahkan lagi; peserta yang tidak dipindahkan tetap pada Departure-nya.
- Batas permintaan H-7 dihitung dari Departure asal peserta; H-6 sampai H-0 ditolak.
- Target wajib Trip/TravelProduct (gunung/tujuan), format/jenis perjalanan, dan PricePackage yang sama; target harus PUBLISHED, availability ON, booking window terbuka, serta kapasitas cukup.
- Harga dan kewajiban tiap peserta tetap memakai snapshot harga Booking awal. Harga katalog target tidak mengubah nominal; tidak ada biaya atau refund selisih.
- FULL dan DP yang belum FORFEITED dapat reschedule. Tenggat pelunasan mengikuti Departure tujuan; jika target H-3 atau lebih dekat, sisa kewajiban peserta dilunasi saat konfirmasi reschedule. Peserta FORFEITED tidak dapat diaktifkan kembali.
- Perpindahan, histori, jatah reschedule, snapshot harga, alokasi pembayaran, deadline, dan kapasitas harus konsisten, atomik, serta idempoten.
- D2 §12.2.7 diperbarui pada commit `1260d4e699963a981f16461c753ed3c096493a17`.

**Temuan preflight lintas domain**

- D3 saat ini mendeskripsikan reschedule pada tingkat Booking: satu `Booking.departure_id`, maksimal satu CapacityAllocation ACTIVE per Booking, dan aplikasi membatasi allocation_sequence ke 1 (awal) serta 2 (satu kali reschedule). Ini tidak mendukung peserta dari Booking yang sama berada pada Departure berbeda.
- D4 `capacity_allocations` saat ini terikat ke Booking dan model alokasi mengasumsikan satu Departure aktif per Booking. Perlu desain allocation per peserta/kelompok peserta yang tetap menjaga unit PARTICIPANT dan GROUP serta partial release forfeiture.
- PaymentObligation saat ini satu aggregate per Booking dengan satu `balance_due_at`, sementara PaymentAllocation/ledger mengatribusikan pembayaran ke peserta. Keputusan deadline H-3 per peserta setelah reschedule membutuhkan desain agar satu peserta dapat memiliki deadline berbeda tanpa mengubah atau menggandakan pembayaran peserta lain.
- Booking price snapshot memiliki baris peserta dan booking-shared Add-on. Reschedule harus mempertahankan snapshot harga peserta; biaya bersama perlu aturan alokasi yang tidak mengubah kewajiban komersial awal.
- D5/D6/D7/D9/D10, API/UI, worker H-3, capacity counter, dan integration tests perlu diselaraskan setelah model domain/payment/capacity dipilih. D8 hanya diubah jika audit menemukan dampak security/privacy.
- Jangan mengimplementasikan split Booking atau child Booking secara ad hoc: itu berisiko memecah PaymentObligation/provider facts dan membuat rekonsiliasi pembayaran ganda. Tetapkan dahulu apakah Booking tetap menjadi aggregate komersial dengan penempatan peserta per Departure, atau desain alternatif yang setara dan menjaga satu sumber kebenaran pembayaran.

**Status**

- D2 telah diperbarui; D1 dan dokumen teknis belum diubah karena desain aggregate peserta–Departure–capacity–payment masih perlu ditetapkan.
- Belum ada implementasi atau test untuk keputusan reschedule baru.
- PR #177 tetap OPEN/DRAFT pada branch remediation; `main` tidak disentuh. Local fetch/pull tetap menunggu instruksi Owner.

### 9.283 — Keputusan Owner: kode peserta, konfirmasi WhatsApp, dan jalur reschedule Admin (2026-12-24)

**Dokumentasi keputusan bisnis**

- D1 ProductRequirements.md diperbarui: notifikasi WhatsApp transaksional setelah pembayaran awal terverifikasi menjadi kemampuan V1 terbatas; setiap peserta menerima kode miliknya, Booker menerima ringkasan Booking, tanpa akun/portal peserta atau otomasi koordinasi PRE_TRIP. Commit: 39022c4060f63ef68c899a62df905720a714c3dc.
- D2 BusinessRules.md diperbarui: participant_reference dipakai sebagai Kode Peserta unik/stabil; pesan peserta tidak mengungkap kode peserta lain; nomor yang dipakai beberapa peserta menerima hanya kode peserta yang terkait; pengiriman idempoten dan kegagalan delivery tidak membatalkan Booking. Commit: b6c087292434fb62bebdf3af40d67301cc23a636.
- Reschedule normal dan khusus sama-sama dimulai melalui WhatsApp resmi NUN dan diproses Admin melalui Dashboard; normal paling lambat H-7 dari Departure asal; pengecualian setelah H-7 hanya dapat dipertimbangkan untuk target Departure H-6 sampai H-0. Target H-3 atau lebih dekat wajib lunas sisa kewajiban peserta sebelum pemindahan. Tidak ada portal/login/customer mutation endpoint.
- Kode Booking utama tetap satu per rombongan; setiap peserta memiliki kode unik yang tetap sama setelah reschedule. Kode hanya identifier pencarian, bukan kredensial autentikasi. Admin tetap memverifikasi pemohon melalui nomor WhatsApp peserta yang terdaftar atau prosedur setara.
- Link grup WhatsApp per Departure belum dimasukkan sebagai kontrak implementasi; dibahas terpisah setelah alur reschedule dan notifikasi selesai.

**Preflight kode dan model yang ada**

- BookingParticipant.participant_reference sudah tersedia dengan unique constraint dan dibuat saat checkout memakai generator referensi acak berprefiks PAX; tidak perlu menambah kolom kode peserta sebelum audit lebih lanjut. Perlu memastikan response Admin/read, masking, dan template notifikasi menggunakan referensi tersebut tanpa mengekspos database ID.
- Model saat ini belum mendukung peserta dari satu Booking berada pada Departure berbeda: bookings.departure_id adalah satu nilai; capacity_allocations terikat ke Booking dengan UNIQUE (booking_id, allocation_sequence); allocation service reserve/release bekerja pada Booking; H-3 worker membaca booking.departure_id.
- PaymentObligation tetap satu agregat per Booking dengan satu balance_due_at. H-3 worker dan PaymentAttempt BALANCE saat ini mengikuti deadline agregat tersebut. Reschedule parsial membutuhkan deadline berdasarkan Departure peserta saat ini; target H-3 atau lebih dekat juga mewajibkan pelunasan share peserta yang dipindahkan. Kontrak satu pembayaran BALANCE agregat saat ini belum menjelaskan bagaimana satu share peserta dapat dibayar dan diverifikasi terpisah tanpa mengubah kewajiban peserta lain. Jangan mengubah kebijakan satu PaymentObligation/provider facts, menambah cicilan, atau mengizinkan partial balance transaction tanpa desain dan keputusan yang konsisten.
- Capacity GROUP/PARTICIPANT dan partial forfeiture release harus tetap benar ketika peserta dalam Booking yang sama tersebar pada beberapa Departure; desain allocation/cohort dan ledger membership/release perlu ditetapkan sebelum D3/D4 atau migration diubah.
- Notification Outbox/Delivery tersedia untuk channel awal EMAIL/IN_APP; kontrak saat ini menonaktifkan WHATSAPP. Keputusan baru memerlukan adapter/provider WhatsApp yang dikonfigurasi, template transaksional, recipient deduplication, idempotency/retry/dead-letter, redaction, audit/observability, serta fallback Admin. Jangan memilih vendor atau mengklaim provider siap tanpa onboarding/configuration evidence.
- Privacy/consent notice sudah menyebut notifikasi WhatsApp, tetapi security review tetap perlu memastikan pengiriman hanya ke nomor yang diinput, pesan peserta hanya memuat data penerima, pesan Booker tidak mengungkap kode peserta lain, dan kegagalan/duplikasi provider aman.

**Status dan langkah berikut**

- D1 dan D2 diperbarui. D3–D10 belum diubah karena representasi participant-to-Departure/capacity/payment deadline dan mekanisme pengumpulan sisa pembayaran belum konsisten untuk ditulis sebagai kontrak final.
- Belum ada implementasi kode atau test untuk reschedule multi-Departure dan WhatsApp confirmation pada entry ini. Jangan menganggap fitur telah tersedia.
- Langkah berikut: tetapkan desain aggregate Booking + participant Departure assignment/cohort + CapacityAllocation membership/release ledger; selesaikan cara pembayaran BALANCE per participant yang tetap mempertahankan satu PaymentObligation agregat dan kebijakan pembayaran V1; lalu sinkronkan D3–D10 sesuai ownership, buat migration forward-only, implementasikan backend/frontend/Admin serta WhatsApp adapter, dan tambah unit/PostgreSQL/browser/provider tests.
- PR #177 tetap OPEN/DRAFT. main tidak diubah. Compare saat preflight menunjukkan branch PR tertinggal satu commit dari main; tidak dilakukan merge/rebase otomatis. Local fetch/pull tetap menunggu instruksi Owner.

### 9.284 — Keputusan Owner: jendela normal/khusus, pembayaran, dan hak reschedule per Kode Peserta (2026-12-24)

**Keputusan bisnis disetujui Owner**

- Hak reschedule dan batas satu kali dicatat serta divalidasi per `BookingParticipant.participant_reference` (Kode Peserta), di bawah satu `booking_reference`; bukan satu flag untuk seluruh Booking.
- Jalur normal: permintaan H-14 atau lebih awal sampai H-7 sebelum Departure asal; tidak wajib melunasi saat perpindahan. Sisa pembayaran mengikuti H-3 Departure pengganti.
- Jalur khusus: permintaan H-6 sampai H-0 sebelum Departure asal; memerlukan persetujuan Admin dan sisa kewajiban peserta wajib lunas serta terverifikasi sebelum perpindahan, walaupun Departure pengganti masih jauh.
- Kedua jalur boleh memilih Departure mendatang mana pun yang memenuhi syarat; tidak ada pembatasan target harus dekat atau jauh.
- Kedua jalur mempertahankan harga/snapshot Booking awal, tanpa biaya reschedule atau selisih harga; peserta FORFEITED atau yang telah menggunakan hak reschedule tidak dapat dipindahkan lagi.
- Admin memproses permintaan melalui WhatsApp resmi dan Admin Dashboard; kode peserta hanya identifier, verifikasi pemohon tetap melalui nomor WhatsApp terdaftar atau proses setara.

**Status dan langkah teknis**

- D1 ProductRequirements dan D2 BusinessRules diselaraskan dengan keputusan terbaru. D3–D10 belum diubah dan implementasi belum dimulai.
- Preflight sebelumnya masih menunjukkan blocker domain: Booking memiliki satu Departure; capacity allocation dan H-3 worker mengasumsikan satu Departure per Booking; PaymentObligation agregat memiliki satu balance_due_at. Ini belum mendukung peserta satu Booking berada di Departure berbeda dengan deadline berbeda.
- Langkah berikut: desain Booking aggregate + participant-to-Departure assignment/cohort + capacity membership/release ledger; tentukan settlement sisa kewajiban per peserta tanpa memecah PaymentObligation/provider facts; sinkronkan D3–D10; baru migration, backend, Admin/frontend, dan tests.
- PR #177 tetap OPEN/DRAFT pada branch remediation; `main` tidak diubah. Tidak dilakukan fetch/pull lokal, merge, atau rebase.

### 9.285 — Preflight teknis reschedule multi-Departure dan settlement peserta (2026-12-24)

**Evidence pada branch head `802c276eeaf09acd4b7b1730a068061d8b0a9268`**

- `packages/database/prisma/schema.prisma`: `Booking.departure_id` masih singular; `BookingParticipant` memiliki `participant_reference` UNIQUE tetapi belum memiliki assignment Departure aktif atau counter reschedule; `CapacityAllocation` masih terikat Booking dengan UNIQUE `(booking_id, allocation_sequence)`; `PaymentObligation` UNIQUE per Booking dengan satu `balance_due_at`; `PaymentTransactionParticipantAllocation` mencatat alokasi per peserta untuk setiap transaksi agregat.
- `apps/api/src/modules/scheduling/capacity-allocation.service.ts`: reserve/release menerima `bookingId`, `departureId`, dan `allocationSequence`; allocation tidak menerima daftar/membership peserta dan release mengembalikan seluruh `capacity_units` pada allocation yang dilepas.
- `apps/api/src/modules/payment/payment-allocation.service.ts`: ledger menghitung gross/paid/remaining share peserta dari snapshot dan transaksi yang diakui; mekanisme ini merupakan dasar atribusi peserta, tetapi tidak dengan sendirinya membuat transaksi BALANCE parsial per peserta.
- `apps/api/src/modules/payment/payment-obligation.service.ts`: satu PaymentObligation menyimpan `balance_due_at` tunggal; validasi FULL/DEPOSIT_AND_BALANCE mengikat deadline agregat.
- D3 §Booking dan D4 §capacity_allocations/§payment_obligations masih menyatakan satu Departure per Booking, satu allocation aktif per Booking, dan satu transaksi provider agregat per tahap. H-3 worker juga harus diubah agar mengevaluasi participant assignment/deadline aktif, bukan hanya `Booking.departure_id`.

**Design blocker yang wajib diselesaikan sebelum migration**

- Kebijakan khusus mewajibkan sisa kewajiban peserta yang dipindahkan lunas sebelum perpindahan, sedangkan kontrak pembayaran V1 sekarang mengunci satu PaymentObligation dan satu transaksi provider agregat untuk tahap BALANCE. Pembayaran satu peserta secara terpisah akan membutuhkan perubahan kontrak BALANCE/PaymentAttempt/PaymentTransaction dan unique constraint tahap; jangan menerapkannya diam-diam atau mengubahnya menjadi cicilan umum.
- Pilihan desain harus mempertahankan satu Booking komersial dan satu PaymentObligation agregat, mencegah kewajiban peserta lain berubah, serta memberi bukti transaksi yang dapat dialokasikan tepat kepada peserta yang reschedule. Kapasitas GROUP/PARTICIPANT dan partial forfeiture release harus mendukung peserta Booking yang tersebar di beberapa Departure.
- Belum ada migration, perubahan backend/frontend, atau test reschedule pada entry ini. Tidak ada klaim CI/test baru.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Branch masih tertinggal satu commit dari `main`; tidak dilakukan merge/rebase/fetch lokal.

### 9.286 — Desain reschedule lintas-Departure dan BALANCE participant-scoped disetujui Owner (2026-12-24)

**Persetujuan desain dari Owner**

- Satu Booking tetap satu aggregate komersial dan satu PaymentObligation; peserta dapat berada pada Departure berbeda setelah reschedule parsial.
- BALANCE dapat dibayar aggregate atau scoped ke satu BookingParticipant. Participant-scoped BALANCE = remainingAmount peserta tersebut, tetap menunjuk PaymentObligation Booking yang sama, dan alokasi PaymentTransaction hanya kepada peserta target. FULL/DEPOSIT tetap aggregate.
- Seluruh BALANCE attempt pada satu PaymentObligation diserialisasi; satu PENDING/UNKNOWN/CREATING attempt memblokir attempt BALANCE aggregate/scoped lainnya sampai terminal/reconciled.
- Jadwal aktif, hak satu kali reschedule, dan deadline H-3 adalah per participant_reference melalui assignment aktif. bookings.departure_id dipertahankan sebagai Departure asal checkout/historical snapshot, bukan current Departure setelah split.
- CapacityAllocation dimodelkan per cohort Booking+Departure dengan membership peserta; PARTICIPANT unit dihitung per member, GROUP unit satu per cohort selama ada minimal satu peserta ACTIVE.
- Jalur normal H-14 atau lebih awal sampai H-7 tidak mewajibkan pelunasan saat perpindahan; deadline remaining balance mengikuti H-3 Departure target. Jalur khusus H-6 sampai H-0 memerlukan approval Admin dan pelunasan peserta sasaran terverifikasi sebelum perpindahan. Kedua jalur boleh memilih Departure mendatang mana pun yang memenuhi syarat.

**Dokumen kanonis yang disinkronkan pada branch PR #177**

- D1 ProductRequirements + D2 BusinessRules: keputusan produk dan bisnis sebelumnya sudah diselaraskan; lihat entry 9.284.
- D3 DomainModel: assignment peserta, cohort capacity, payment scope, transaksi reschedule, dan koreksi referensi lifecycle. Commit terbaru `e318dad639792ada87302b951c959f3e440e0f22`.
- D4 DatabaseSchema: target additive assignment/membership/request, participant-scoped PaymentAttempt/Transaction, unique scopes, migration backfill/preflight. Commit `fcff3645955389e3949053ba9d5985c3d10b30b8`.
- D5 APIContracts: eligibility, create/execute reschedule, participantReference-scoped BALANCE, error codes. Commit `51adecdccde74ca1caaacd8025d941e9aa000e4c`.
- D6 SystemArchitecture: module ownership, transaction/lock boundaries, manifest projection, reschedule/operator path. Commit `fd4515ba8bb8ae1e7e41dae6413406f619e070ef`.
- D7 FrontendSpecification: Admin cohort/participant status, reschedule panel, Booker participant-scoped balance UI. Commit `ad11c5f2317bba179d9b2b92e8faa761bf31347a`.
- D8 SecuritySpecification: participant-scoped permission, identity verification, audit and Booker grant boundaries. Commit `32ccfead25a89e008edaa1d44e93a72fe53e0115`.
- D9 RuntimeOperations: participant assignment H-3 worker and BALANCE scope handling. Commit `3923480f7f7de5bdc9bf8ec2cc00df9648e56057`.
- D10 TestingAndRelease: acceptance matrix for windows, payment gates, split cohorts, capacity GROUP/PARTICIPANT, callbacks and migration. Commit `c6c7b17d16bc149acd37f6c81e6dd16a631b9031`.

**Status dan langkah berikut**

- Ini adalah design/documentation sync saja; belum ada Prisma schema/migration, service/controller, worker, frontend code, atau test implementation yang diubah. Tidak ada klaim test/CI baru.
- Sebelum migration, lakukan source-level preflight lengkap terhadap checkout creation, capacity reserve/release, PaymentAttempt creation/callback/Get Status, PaymentTransaction unique constraints, PaymentAllocationService, H-3 processor, manifest, operator cancellation resolution, refund source/adjustment, serta API/frontend consumers yang masih memakai bookings.departure_id.
- Migration harus forward-only dan additive: backfill sequence-1 participant assignment + allocation membership dari Booking.departure_id dan allocation ACTIVE; fail closed jika participant/allocation counts atau ownership tidak cocok; pertahankan semua price/payment snapshots dan financial evidence.
- Implementasi dilakukan bertahap: schema/migration + PostgreSQL tests; backend transaction services/worker/API; Admin + Booker frontend; full integration/concurrency/browser tests. Update tracker pada setiap tahap.
- PR #177 tetap OPEN/DRAFT, `main` tidak diubah. Tidak dilakukan local fetch/pull, merge, atau rebase.

### 9.287 — Source-level preflight implementasi Booking/Capacity/Payment/H-3 (2026-12-24)

**Evidence dari source branch PR #177**

- `apps/api/src/modules/booking/create-booking.service.ts`: checkout mengunci satu Departure, membuat Booking dengan `departure_id`, menyimpan BookingParticipant, lalu membuat satu CapacityAllocation. Belum ada insert BookingParticipantDepartureAssignment atau CapacityAllocationParticipant membership.
- `apps/api/src/modules/scheduling/capacity-allocation.service.ts`: reserve/release bekerja dengan satu bookingId + departureId + allocationSequence; release mengubah satu allocation Booking-level. Belum ada reserve/join/release cohort atau membership participant.
- `apps/api/src/modules/payment/payment-allocation.service.ts`: sudah menghitung gross share, paid share, remainingAmount, dan collectible balance per peserta dari BookingPriceSnapshot + PaymentTransactionParticipantAllocation. Ini dapat dipertahankan sebagai fondasi participant-scoped BALANCE.
- `apps/api/src/modules/payment/dto/create-payment-attempt.dto.ts` dan `payment-attempt.service.ts`: DTO hanya menerima paymentStage; create attempt menghitung BALANCE aggregate dan mengunci satu `booking.departure_id`; PaymentAttempt insert belum memiliki participant scope. Settlement/callback juga mengasumsikan Booking departure tunggal dan transaksi unique obligation+stage.
- `apps/api/src/modules/payment/payment-h3-forfeiture.worker.ts`: candidate, due check, lock/revalidation, dan durable marker masih memakai `bookings.departure_id` + `payment_obligations.balance_due_at`; processor mengambil seluruh active participant rows dalam Booking dan mengubah peserta unpaid. Belum membaca assignment/deadline per peserta atau melepas membership cohort.

**Urutan implementasi yang ditetapkan**

1. Tambahkan schema Prisma + forward-only migration additive untuk participant departure assignment, allocation membership, reschedule request history, participant scope pada PaymentAttempt/PaymentTransaction, serta partial unique indexes. Backfill sequence-1 assignment/membership dari checkout Departure dan ACTIVE allocation legacy; fail closed pada mismatch.
2. Perluas checkout agar assignment awal dan membership awal tercipta atomik bersama Booking, peserta, snapshot, obligation, dan allocation.
3. Perluas Scheduling capacity service menjadi cohort Booking+Departure dan participant membership dengan semantik PARTICIPANT/GROUP; pertahankan API/adapter lama hanya selama migrasi caller selesai.
4. Perluas PaymentAttempt DTO/service/callback/Get Status untuk participant-scoped BALANCE dan unique transaction scope; serialize semua BALANCE attempt per obligation. Gunakan PaymentAllocationService existing untuk amount/remaining share.
5. Ubah H-3 processor menjadi assignment-driven dan forfeiture per peserta; capacity release melalui Scheduling command port dalam transaksi yang sama.
6. Ubah Booking reschedule command/API + operator cancellation path, manifest/read projections, Admin UI, dan Booker payment page; lalu tambahkan PostgreSQL integration, callback race, capacity concurrency, H-3, dan browser tests.

**Status**

- Belum ada perubahan kode/migration/test dari entry ini. Ini source inspection, bukan test run; tidak ada klaim CI/test lulus.
- Branch PR #177 tetap terisolasi dan `main` tidak berubah. Implementasi belum dimulai sampai migration/schema preflight dan seluruh callers/constraints terinventarisasi.

### 9.288 — Koreksi semantik capacity cohort dan H-3 setelah source review (2026-12-24)

- Source review penuh `capacity-allocation.service.ts` menunjukkan reserve membuat satu allocation Booking-level dan release hanya melepas seluruh allocation; belum ada membership join/release per peserta.
- Source review penuh `payment-h3-forfeiture.worker.ts` menunjukkan H-3 saat ini hanya mengubah BookingParticipant menjadi FORFEITED dan mencatat Audit/Outbox; belum memanggil Scheduling untuk mengembalikan kapasitas. Ini adalah implementation gap terhadap keputusan Owner H-3 capacity return.
- Desain cohort diperjelas: CapacityAllocation ACTIVE per Booking+Departure; capacity_units adalah unit yang sedang ditahan dan berubah atomik saat participant membership join/release; participant_count adalah snapshot awal; membership table menjadi sumber anggota saat ini. PARTICIPANT unit per membership; GROUP satu unit per cohort selama masih ada peserta ACTIVE.
- Pembatalan peserta CANCELLED tidak otomatis melepas kapasitas; H-3 FORFEITED otomatis melepas membership peserta sasaran. GROUP unit dilepas hanya saat cohort tidak memiliki peserta ACTIVE. Ini menjaga perbedaan antara participant cancellation dan H-3 forfeiture yang telah disetujui.
- H-3 reconciliation untuk participant-scoped BALANCE hanya memblokir peserta yang terkait dengan attempt tersebut; aggregate BALANCE memengaruhi seluruh peserta. Attempt scoped milik peserta lain tidak boleh menahan forfeiture peserta ini.
- D3/D4/D9/D10 dikoreksi untuk live capacity units, H-3 capacity return, dan per-participant operator reschedule. Commit terbaru: D3 `7c8798fc83c4efa20e79d21eb1399522a3b1322f`; D4 `8da88ea650d1f3c3f818aeecc1dc86e282fcb17a`; D9 `b868ede504e63c440edf6c03aad3b44ece806299`; D10 `40e5a37311bfcc6717cbb5d862221880c55eefed`.
- Tidak ada kode/migration/test yang diubah dan tidak ada test run baru. Berikutnya sebelum schema implementation: audit full PaymentAttempt callback/Get Status/late success and expiry paths, operator DepartureCancellationResolution, manifest/read model, refund source/adjustment constraints, and all capacity reserve/release callers.

### 9.289 — Preflight schema dan provider settlement scope (2026-12-24)

**Schema baseline yang diperiksa**

- Prisma `Booking` mempunyai satu `departure_id` FK; `BookingParticipant` mempunyai participant_reference UNIQUE tetapi belum mempunyai relation assignment.
- `CapacityAllocation` UNIQUE `(booking_id, allocation_sequence)` dan hanya relasi Booking/Departure; belum ada participant membership.
- `PaymentAttempt` belum memiliki booking_id/participant_id; UNIQUE `(payment_obligation_id,payment_stage,attempt_number)`.
- `PaymentTransaction` belum memiliki booking_id/participant_id; UNIQUE `(payment_obligation_id,payment_stage)` menegakkan satu transaksi per stage dan perlu diganti dengan partial unique scope aggregate/participant. Composite relation attempt saat ini `(payment_attempt_id,payment_obligation_id,currency)` perlu diperluas agar participant scope tidak dapat mismatch.
- `PaymentTransactionParticipantAllocation` sudah memiliki FK komposit participant+Booking dan exact per transaction allocation; dapat dipertahankan sebagai ledger dasar.
- Migration terbaru pada branch sebelum reschedule batch: `20261224130000_trip_participant_address_requirement`; migration reschedule baru harus menjadi forward-only migration sesudahnya dan mempertahankan urutan migration yang ada.

**Source path yang belum tersedia**

- Tree `apps/api/src/modules/booking` hanya memiliki checkout/create/read/price snapshot; belum ada reschedule controller/service, Booking cancellation workflow, atau participant Departure assignment writer.
- Scheduling saat ini hanya capacity allocation reserve/release Booking-level; belum ada cohort membership service.
- Operations module tree saat ini berisi CrewProfile/CrewRoster; manifest participant query dan operator DepartureCancellationResolution workflow belum ditemukan sebagai implementasi pada path module yang diperiksa. Jangan mengklaim endpoint yang hanya tercantum di D5 sudah tersedia.
- BookingReadService saat ini filter/join satu `booking.departure_id`; setelah split cohort, read list/detail harus menjadi Departure-cohort aware dan menghindari duplikasi Booking/financial totals saat satu Booking muncul di beberapa Departure.

**Konsekuensi provider/payment yang perlu implementasi**

- PaymentAttempt creation mengunci satu `booking.departure_id`, menghitung satu aggregate BALANCE, dan insert tanpa participant scope; create DTO hanya paymentStage.
- Settlement callback memeriksa satu transaksi per obligation+stage dan memanggil PaymentAllocationService aggregate. Late success membandingkan provider received time dengan obligation.balance_due_at; setelah split, comparison harus memakai assignment deadline participant scope atau seluruh participant deadlines untuk aggregate attempt.
- Existing expired initial Booking path memanggil capacity.release sequence 1; perlu diselaraskan dengan allocation cohort + membership supaya checkout expiry tidak meninggalkan capacity counter atau melepas cohort yang salah.
- PaymentAllocationService sudah memiliki deterministic largest-remainder gross/paid/remaining per peserta, tetapi allocate(BALANCE) hanya mendistribusikan aggregate remaining shares; perlu participant-scoped branch yang menghasilkan satu allocation 100% kepada target participant.
- H-3 worker saat ini tidak melepas kapasitas; implementation harus memanggil Scheduling membership release atomik untuk participant FORFEITED sesuai policy, dengan GROUP unit hanya saat cohort kosong.

**Belum diimplementasikan**: tidak ada schema, migration, controller/service, worker, UI, atau test code yang diubah. Semua temuan di atas merupakan inspeksi source; test/CI belum dijalankan pada perubahan ini.

### 9.290 — Audit settlement callback, participant allocation, and H-3 source (2026-12-24)

**Evidence dari source pada head branch saat audit**

- packages/database/prisma/schema.prisma: PaymentAttempt masih hanya memiliki payment_obligation_id, payment_stage, attempt_number, amount/currency/status/provider fields; belum ada booking_id atau booking_participant_id. Unique attempt masih (payment_obligation_id, payment_stage, attempt_number). PaymentTransaction belum memiliki participant scope; relasi Attempt→Transaction masih (payment_attempt_id, payment_obligation_id, currency). Ini belum memenuhi desain participant-scoped BALANCE.
- apps/api/src/modules/payment/payment-attempt.service.ts: createAttempt menerima hanya paymentStage; request hash tidak memuat participant scope; lock awal mengacu ke satu bookings.departure_id; BALANCE mengambil seluruh remaining share Booking. getInstructions hanya mengembalikan satu aggregate payment stage/amount/deadline untuk Booking.
- Callback/Get Status applyProviderStatus masih mengambil booking.departure_id, mengunci satu Departure, membandingkan BALANCE provider received time terhadap payment_obligations.balance_due_at, dan melakukan settlement/allocation aggregate. Late success/expiry untuk initial payment juga melepas CapacityAllocation Booking-level sequence 1. Semua ini harus menjadi assignment/participant aware tanpa mengubah fakta provider yang telah diterima.
- apps/api/src/modules/payment/payment-allocation.service.ts: deterministic gross share, paid share, dan remaining share per peserta sudah tersedia dari immutable BookingPriceSnapshot + PaymentTransactionParticipantAllocation. Namun allocate(BALANCE) hanya menerima bookingId dan mengalokasikan seluruh remaining ACTIVE shares secara aggregate; belum ada participant target input/branch.
- apps/api/src/modules/payment/payment-h3-forfeiture.worker.ts: reconciliation candidate, deadline, processed marker, dan due check masih berbasis bookings.departure_id + payment_obligations.balance_due_at. Worker memeriksa semua BALANCE attempts dan seluruh unresolved exceptions pada obligation, lalu FORFEITED semua peserta ACTIVE yang memiliki remaining share; belum memfilter assignment/deadline/attempt/exceptions yang relevan per peserta. Worker juga belum memanggil Scheduling untuk release membership/counter.
- apps/api/src/modules/scheduling/capacity-allocation.service.ts: implementasi tetap reserve/release satu allocation Booking+Departure; belum ada participant membership/cohort join/release.
- apps/api/src/modules/booking/booking-read.service.ts: projection/list masih harus dialihkan dari satu booking.departure_id ke cohort assignment aktif agar satu Booking dapat muncul pada beberapa Departure tanpa menggandakan total komersial.
- Refund schema sudah mendukung booking_participant_id nullable dengan FK komposit ke BookingParticipant; RefundPaymentTransactionSource dan participant-level refund snapshot tetap perlu diperiksa saat implementasi agar sumber dana tidak melebihi paid-share peserta. Belum ada perubahan refund source/adjustment pada audit ini.

**Kesimpulan dan batas pekerjaan**

- D1–D10 telah memuat target desain/kontrak; temuan di atas adalah gap antara target dokumentasi dan source runtime saat ini, bukan implementasi yang sudah selesai.
- Tidak ada kode, schema, migration, frontend, atau test yang diubah pada audit ini. Tidak ada test/CI baru yang dijalankan atau diklaim.
- Sebelum migration, lanjutkan audit source untuk seluruh PaymentTransaction unique constraints/indexes, refund payout/source/adjustment constraints, operator DepartureCancellationResolution callers, checkout expiry/capacity release callers, dan seluruh consumer/query yang membaca bookings.departure_id.
- Setelah audit lengkap, tetapkan migration additive/backfill/fail-closed dan implementasikan dalam batch schema + PostgreSQL tests, lalu service/callback/H-3, Booking/Scheduling/reschedule API, dan Admin/Booker UI.
- PR #177 tetap OPEN/DRAFT; main tidak diubah. Tidak dilakukan local fetch/pull, merge, atau rebase.

### 9.291 — Audit payment uniqueness, refund source, and read-model constraints (2026-12-24)

- Prisma PaymentTransaction masih memiliki UNIQUE (payment_obligation_id, payment_stage), sehingga satu BALANCE transaction per Booking saja yang dapat tersimpan. Target perlu partial unique scope: satu aggregate row ketika participant scope NULL dan satu row per participant ketika participant scope terisi; PaymentAttempt attempt-number scope harus sejalan. Implementasi harus tetap menegakkan tidak ada aggregate BALANCE dan participant-scoped BALANCE non-terminal secara bersamaan melalui obligation lock/guard, bukan mengandalkan unique index saja.
- PaymentTransactionParticipantAllocation sudah menjadi ledger paid-share per peserta dan composite FK participant+Booking; pertahankan ledger ini. Participant-scoped BALANCE harus menghasilkan alokasi 100% ke peserta target, sedangkan aggregate BALANCE memakai deterministic largest-remainder.
- Refund sudah memiliki booking_participant_id dan RefundPolicyCalculationSnapshot peserta; namun RefundPaymentTransactionSource saat ini hanya menghubungkan refund ke PaymentTransaction+currency dan menyimpan source_amount, tanpa participant/allocation reference. Refund service/constraints harus membuktikan bahwa sumber payout peserta tidak mengambil dana paid-share peserta lain. Jangan mengubah payout/refund historis atau memperkenalkan pembayaran terpisah.
- DepartureCancellationResolution masih ber-scope satu Booking (UNIQUE departure_cancellation_event_id + booking_id) dengan satu target_departure_id/customer_choice; belum terlihat participant assignment scope. Operator cancellation perlu dipetakan ke peserta yang saat itu benar-benar berada pada Departure yang dibatalkan, dan tidak boleh memindahkan peserta Booking yang sudah berada di Departure lain. Source service path belum ditemukan pada module Booking/Scheduling yang diperiksa; endpoint dokumen tidak dianggap implementasi.
- BookingReadService saat ini memfilter dan join ke booking.departure_id; setelah split cohort, Admin list/detail harus membaca assignment aktif dan mengelompokkan satu Booking menurut Departure tanpa menggandakan gross Booking total, paid total, atau count peserta.
- Source fetch untuk apps/api/src/modules/refund/\* dan candidate DepartureCancellationResolution service paths yang diperiksa tidak menemukan file pada lokasi tersebut. Lokasi/owner implementasi perlu ditemukan melalui repository tree/source search saat tahap berikutnya; jangan membuat service duplikat sebelum lokasi pemilik domain terkonfirmasi.
- Ini audit schema/source tambahan saja. Tidak ada kode/migration/test yang diubah dan tidak ada test/CI baru yang dijalankan. PR #177 tetap OPEN/DRAFT; main tidak berubah.

### 9.292 — Audit Booking departure consumers, capacity release, cancellation, and refund ownership (2026-12-24)

**Evidence dari source pada head `2d1e4deb81036e2a990506affde1f72544838185`**

- `CreateBookingService` membuat Booking dengan satu `departure_id` dan membuat CapacityAllocation awal pada Departure tersebut. `BookingReadService` masih filter/join langsung ke `booking.departure_id`; keduanya harus dialihkan ke assignment/cohort aktif ketika Booking dapat terbagi lintas Departure.
- `PaymentAttemptService` masih membaca dan mengunci `booking.departure_id` di jalur create attempt, list/read attempt, callback, Get Status, serta expiry. Dua jalur provider expiry mengubah Booking `PENDING_PAYMENT` menjadi `EXPIRED` dan memanggil `CapacityAllocationService.release` untuk allocation sequence 1. Callback/late-success dan expiry harus menjaga fakta provider serta me-release cohort/membership yang benar setelah model assignment diterapkan.
- `PaymentH3ForfeitureWorker` masih memilih kandidat berdasarkan `booking.departure_id` + `payment_obligations.balance_due_at`, lalu memproses peserta di tingkat Booking. Jalur ini harus menjadi assignment/deadline/attempt/exception scoped dan melakukan release membership peserta dalam transaksi yang konsisten.
- `CapacityAllocationService` hanya menyediakan reserve/release pada pasangan Booking+Departure dan memperbarui `departures.capacity_allocated` dari `capacity_units`. `DepartureManagementService` memverifikasi jumlah unit aktif pada allocation terhadap counter Departure. Implementasi membership/cohort harus menjaga invariant counter ini dan tidak boleh menghapus histori allocation.
- `CheckoutContextService` memvalidasi expiry dan menolak context yang telah kedaluwarsa; tree API tidak menunjukkan worker khusus untuk cleanup checkout/participant PII setelah retention 7 hari. Ini tetap gap terpisah dari pelepasan kapasitas Booking yang telah expired.
- `DepartureCancellationResolution` saat ini hanya tabel/model Booking-scoped; tree modul Booking/Scheduling tidak memiliki controller/service untuk operator cancellation resolution atau participant assignment movement. Jangan menganggap tabel sebagai workflow yang sudah berjalan dan jangan membuat service duplikat sebelum domain owner ditetapkan.
- Tree API saat ini tidak memiliki modul refund core/calculation/creation/payout. Yang ditemukan adalah `RefundPayoutExceptionsService`, yang membaca Refund PAID, canonical RefundPayout, dan payout attempt UNKNOWN untuk mencatat exception; service ini bukan owner kalkulasi/refund sumber dana. Karena itu validasi paid-share per participant terhadap `RefundPaymentTransactionSource` belum dapat ditelusuri ke writer/payout service yang aktif.
- Audit ini mengonfirmasi gap dan jalur consumer utama, tetapi belum merupakan inventaris lengkap semua query `booking.departure_id` di seluruh workspace; perlu lanjutkan pencarian pada modul lain, test SQL, dan migration sebelum menyentuh schema.

**Batas pekerjaan**

- Tidak ada schema, migration, controller/service, worker, frontend, atau test code yang diubah. Tidak ada test/CI baru yang dijalankan.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Tidak dilakukan fetch/pull lokal, merge, atau rebase.
- Langkah berikutnya: lengkapi inventaris semua consumer/query lintas workspace dan telusuri refund source/adjustment model serta migration constraints; setelah itu susun additive/backfill/fail-closed migration plan sebelum implementasi.

### 9.293 — Audit refund funding links and finance adjustment boundaries (2026-12-24)

- `Refund` already supports optional `booking_participant_id` plus a participant-bound `RefundPolicyCalculationSnapshot`; however `RefundPaymentTransactionSource` only stores `(refund_id, payment_transaction_id, source_amount, currency)`. Its composite FKs validate Refund and PaymentTransaction currency, but it has no participant ID or reference to `PaymentTransactionParticipantAllocation`. Database constraints therefore do not prove that a participant refund draws only from that participant's paid share.
- `PaymentTransactionParticipantAllocation` is the existing participant paid-share ledger. `PaymentAllocationAdjustment` already points to one exact allocation using a composite FK including allocation, transaction, Booking, participant, and currency; this is a distinct ledger from `FinanceAdjustment` and must be preserved.
- `FinanceAdjustmentService` supports polymorphic references to `PAYMENT_TRANSACTION`, `REFUND`, and `REFUND_PAYOUT` among others. `assertReferenceContext` only verifies that the referenced row exists; a FinanceAdjustment is a reporting/ledger adjustment and does not establish or repair participant refund-source allocation.
- `PaymentExceptionsService` contains a separate return-payout workflow for payment exceptions, not the canonical participant Refund payout workflow. `RefundPayoutExceptionsService` is only the UNKNOWN payout exception review path. Neither supplies the missing participant-to-refund-source constraint.
- Schema continues to enforce one `PaymentTransaction` per `(payment_obligation_id, payment_stage)` and one `PaymentAttempt` attempt-number sequence per `(payment_obligation_id, payment_stage)`. The approved participant-scoped BALANCE design requires scope-aware uniqueness and composite FK alignment, while retaining a single Booking-level PaymentObligation.
- Migration implication: before writing DDL, inventory existing `refund_payment_transaction_sources` rows and any historical refunds with `booking_participant_id IS NULL`; design a deterministic backfill only where evidence proves the participant source. Ambiguous or unprovable historical rows must remain untouched and fail closed for new participant-scoped payout rather than being guessed.

**Batas pekerjaan**

- Source/schema audit only; no schema, migration, service, frontend, or test code changed. No tests/CI were run.
- PR #177 remains OPEN/DRAFT; `main` remains unchanged. Next: inspect migrations and SQL behavior tests for these exact tables/constraints, then produce the additive/backfill/fail-closed migration plan.

### 9.294 — Correction: refund source attribution is already guarded by M3A database triggers (2026-12-24)

- Koreksi atas catatan 9.293: walaupun `RefundPaymentTransactionSource` tidak menyimpan `booking_participant_id` secara langsung, migration `20261212180000_m3a_participant_payment_allocation` sudah menegakkan atribusi peserta melalui deferred constraint trigger `validate_refund_participant_source_reservations()`.
- Trigger tersebut mewajibkan Refund baru memiliki participant + immutable policy snapshot; memverifikasi total source sama dengan requested amount; memastikan setiap source transaction mempunyai net `PaymentTransactionParticipantAllocation` untuk BookingParticipant yang sama; dan membatasi seluruh reservation aktif agar tidak melebihi net allocation peserta. `PaymentAllocationAdjustment` juga menolak pengurangan net allocation di bawah komitmen Refund aktif. Jadi jangan menambahkan participant FK/source column hanya karena relasi tidak eksplisit—guard database yang ada harus dipertahankan dan diuji.
- Refund historis yang participant/snapshot-nya NULL sengaja dipertahankan tanpa atribusi buatan. Preflight `participant_payment_allocation_preflight.sql` secara eksplisit menghitung legacy Refund tanpa snapshot dan active participant Refund tanpa source. Migration baru tidak boleh menebak participant untuk row legacy.
- `participant_payment_allocation_behavior.sql` memeriksa katalog/function definitions dan keberadaan constraint trigger; preflight SQL menyediakan pemeriksaan data read-only. Ini belum membuktikan seluruh jalur operasional refund/payout karena refund core writer belum ditemukan pada tree API.
- Kesimpulan yang benar: refund source ledger sudah punya database-level participant backing guard untuk Refund participant-scoped baru. Sisa audit adalah menemukan runtime owner/writer dan memastikan workflow payout memakai Refund/source rows tersebut, bukan mendesain ulang guard yang sudah ada.

**Batas pekerjaan**

- Audit dan koreksi dokumentasi saja; tidak ada kode/schema/migration/test yang diubah atau dijalankan. PR #177 tetap OPEN/DRAFT; `main` tidak berubah.

### 9.295 — Cross-workspace consumer, SQL guard, and contract consistency audit (2026-12-24)

**Consumer yang telah diperiksa pada source branch**

- apps/web/src/modules/booking/booking-management-view.tsx masih menerima satu departureReference, departureStartsAt, participantCount, dan ringkasan payment per Booking. UI ini belum dapat menampilkan Booking yang peserta aktifnya berada pada beberapa Departure.
- apps/web/src/modules/booking/payment-attempt-management-view.tsx menampilkan Booking/Trip/Departure dan payment stage tanpa identitas participant scope. payment-status-view.tsx hanya mengenal satu paymentStage, satu amount, dan satu balanceDueAt untuk seluruh Booking. Kedua view perlu dikembangkan agar BALANCE participant-scoped dan kebutuhan pelunasan khusus reschedule dapat ditampilkan secara aman; jangan mengekspos data peserta lain.
- apps/web/src/modules/scheduling/departure-management-view.tsx hanya mengelola Departure dan Meeting Point; belum ada manifest/cohort assignment atau Admin reschedule workflow pada source path yang diperiksa.
- CreatePaymentAttemptDto dan public PaymentAttemptController hanya menerima paymentStage; belum menerima participantReference untuk BALANCE sebagaimana target API contract. Admin reconcile endpoint hanya melakukan Get Status terhadap attempt yang ada.
- DeparturePublicService dan CheckoutContextService memakai Departure yang dipilih pada checkout. Perilaku ini tetap valid untuk pembuatan Booking baru; setelah Booking confirmed, manifest/current Departure harus dibaca dari assignment peserta, bukan mengubah fakta checkout.
- Repository tree pada head audit tidak menunjukkan reschedule controller/service, participant assignment writer, operator DepartureCancellationResolution workflow, atau refund core writer. RefundPayoutExceptionsService bukan refund creation/calculation owner. Jangan menambahkan service duplikat sebelum pemilik domain dan workflow diputuskan.
- BookingParticipant lifecycle database M2D bersifat terminal satu arah: ACTIVE dapat menjadi CANCELLED/FORFEITED dan tidak dapat diaktifkan kembali. Reschedule harus memindahkan assignment tanpa mengubah status peserta atau membuat participant row baru.

**Migration dan SQL behavior yang telah diperiksa**

- M1C 20261212120000_m1c_capacity_allocation_history sengaja melepas composite FK CapacityAllocation ke Booking.current Departure agar allocation RELEASED dapat menyimpan Departure historis. FK Booking dan Departure independen tetap ada. Jangan menghidupkan kembali constraint yang menghalangi histori reschedule.
- M2D 20261212160000_m2d_participant_lifecycle menegakkan status terminal peserta dan scope exclusivity untuk cancellation request. Assignment reschedule harus menjadi lifecycle terpisah; bukan reactivation BookingParticipant.
- M3A 20261212180000_m3a_participant_payment_allocation menegakkan total transaksi = total alokasi peserta, immutable allocation/adjustment, serta refund source reservation terhadap net paid-share peserta. SQL behavior test saat ini memeriksa trigger/catalog guards; preflight hanya menghitung row tanpa menebak atribusi.
- PaymentAttempt persistence/lifecycle migrations menegakkan unique provider order/transaction references, attempt sequence per obligation+stage, dan exact Attempt↔Transaction binding. SQL behavior test saat ini mengharapkan constraint sequence lama; harus diubah bersama migration baru untuk aggregate vs participant scope dan tidak boleh melemahkan exact Attempt binding.
- participant_lifecycle_behavior.sql, participant_payment_allocation_behavior.sql, payment_attempt_behavior.sql, dan participant_payment_allocation_preflight.sql adalah SQL test/preflight yang relevan. Preflight lama yang memeriksa Booking/price snapshot/refund tetap harus dijalankan; tambahkan preflight khusus assignment/membership dan scoped BALANCE tanpa mengubah/menebak histori.

**Kontradiksi dokumen yang perlu dikoreksi sebelum implementation**

- D3 §Payment sudah menyebut BALANCE dan PaymentTransaction participant-scoped, tetapi paragraf penjelas dan bullet implikasi masih menyatakan provider hanya aggregate dan bukan transaksi provider per peserta. Ini bertentangan dengan keputusan Owner terbaru dan D5 endpoint participantReference untuk BALANCE.
- D3 tabel batas transaksi reschedule masih menyebut Booking.departure_id sebagai nilai yang diperbarui; kontrak domain yang benar mempertahankan Booking.departure_id sebagai immutable checkout/original Departure dan memakai assignment ACTIVE per peserta.
- D5 §4.1 masih menyatakan satu nominal provider agregat untuk setiap tahap dan unique (payment_obligation_id,payment_stage), sedangkan D5 endpoint dan D4 target schema sudah mendukung BALANCE participant-scoped. Narasi, uniqueness, dan ledger allocation descriptions harus diselaraskan.
- D4 target table sudah menguraikan participant assignment, capacity membership, reschedule request, PaymentAttempt scope, PaymentTransaction scope, dan active cohort capacity. Schema Prisma/runtime belum mengimplementasikan target ini. D4 juga harus konsisten bahwa transaction BALANCE scoped hanya dialokasikan kepada participant yang dituju, sementara FULL/DEPOSIT dan aggregate BALANCE tetap deterministic aggregate allocations.

**Batas pekerjaan**

- Audit source, frontend, schema, migration, SQL behavior tests, dan kontrak dokumen; tidak ada kode/schema/migration/test runtime yang diubah atau dijalankan.
- PR #177 tetap OPEN/DRAFT; main tidak diubah. Tidak dilakukan local fetch/pull, merge, atau rebase.
- Berikutnya: koreksi kontradiksi D3/D5 (dan deskripsi alokasi terkait pada D4) sebagai dokumentasi kontrak; lalu buat migration plan additive/backfill/fail-closed berbasis preflight data aktual. Implementasi baru dimulai setelah preflight/DDL plan jelas.

### 9.296 — Correct canonical contract contradictions for cohort reschedule and scoped BALANCE (2026-12-24)

- D3 DomainModel diperbaiki: CapacityAllocation ACTIVE berlaku per cohort Booking+Departure sehingga satu Booking boleh memiliki beberapa cohort ACTIVE; Booking.departure_id tetap Departure asal checkout; manifest memakai participant assignment ACTIVE + capacity membership; reschedule mengubah assignment/membership/counter, bukan Booking.departure_id; payment transaction dibedakan aggregate dan participant-scoped BALANCE.
- D4 DatabaseSchema diperbaiki agar PaymentTransactionParticipantAllocation menjelaskan dua bentuk alokasi: aggregate transaction didistribusikan deterministik ke peserta, sedangkan participant-scoped BALANCE dialokasikan 100% kepada peserta sasaran.
- D5 APIContracts diperbaiki: FULL/DEPOSIT aggregate; BALANCE aggregate atau participant-scoped; uniqueness mengikuti scope; aggregate dan participant-scoped BALANCE tidak boleh memiliki attempt payable non-terminal bersamaan untuk satu PaymentObligation; nominal participant-scoped harus tepat sama dengan remainingAmount peserta target.
- Perubahan hanya menyelaraskan teks terhadap keputusan Owner yang sudah disetujui dan target schema/API yang sudah tercatat; tidak menambahkan keputusan produk baru atau mengubah angka kebijakan.
- Tidak ada source code, Prisma schema, migration, atau test code yang diubah/dijalankan pada batch ini. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.297 — Add read-only preflight and complete schema index contract notes (2026-12-24)

- Ditambahkan packages/database/prisma/tests/participant_departure_reschedule_preflight.sql. File hanya menjalankan SELECT untuk melaporkan active allocation vs original Booking Departure, counter capacity vs active allocations, distribusi lifecycle peserta, confirmed Booking tanpa allocation/obligation, mismatch participant_count, deadline DP yang hilang, PaymentTransaction tanpa allocation, inventaris PaymentAttempt/PaymentTransaction, legacy Refund tanpa atribusi, DepartureCancellationResolution, dan state inventory Booking/Obligation.
- Preflight ini belum dijalankan terhadap database mana pun; output row count masih harus diperoleh dari environment database yang akan dimigrasikan. Script tidak melakukan backfill, UPDATE, DELETE, atau inferensi peserta.
- D4 index inventory diselaraskan dengan target assignment/membership/reschedule request dan partial unique indexes terpisah untuk PaymentAttempt aggregate vs participant scope serta PaymentTransaction aggregate vs participant scope.
- Catatan penting untuk backfill: CapacityAllocation saat ini menyimpan counter cohort Booking+Departure, sementara schema belum menyimpan participant membership. Status BookingParticipant saja tidak cukup untuk menyimpulkan apakah seat sudah dilepas karena cancellation dan policy cancellation tidak otomatis release kapasitas. Karena itu preflight melaporkan status ACTIVE/CANCELLED/FORFEITED; aturan backfill membership dan capacity counter harus mengikuti keputusan lifecycle yang sudah disetujui dan diverifikasi terhadap allocation history, bukan sekadar menghitung ACTIVE participants.
- Tidak ada migration DDL atau runtime test yang dijalankan. Preflight SQL adalah artefak read-only untuk persiapan data, bukan bukti hasil migration. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.298 — Finalize cohort capacity semantics and exception-scope preflight (2026-12-24)

- D4 capacity_allocation semantics dikoreksi: capacity_units adalah jumlah unit yang masih ditahan dan dapat turun hingga 0; allocation ACTIVE wajib memiliki capacity_units > 0, sedangkan RELEASED wajib capacity_units = 0. participant_count tetap snapshot awal > 0. Ini diperlukan agar cohort terakhir yang dilepas tidak menyimpan unit aktif semu.
- Read-only preflight diperluas untuk menginventaris PaymentException yang terikat/tidak terikat PaymentAttempt, exception aplikasi yang menunjuk attempt berbeda, serta exception OPEN/UNDER_REVIEW tanpa attempt binding. PaymentException yang terikat attempt dapat memperoleh scope dari attempt; exception tanpa attempt tetap obligation-level dan harus fail-closed untuk H-3 participant processing sampai scope diselesaikan secara sah.
- PaymentExceptionApplication saat ini menghubungkan receipt dan PaymentTransaction melalui currency/amount guards, bukan participant scope langsung. Preflight melaporkan cross-attempt applications; implementasi scoped BALANCE perlu menjaga agar exception tidak mengalihkan dana antar peserta tanpa bukti/otorisasi yang sesuai. Jangan backfill participant scope pada receipt yang tidak memiliki PaymentAttempt binding.
- Tidak ada hasil row count dari database karena preflight belum dijalankan. Tidak ada DDL/source runtime/test execution. PR #177 tetap OPEN/DRAFT; main tidak berubah.

### 9.299 — Additive migration/backfill design draft (gated by live preflight) (2026-12-24)

**No destructive migration. Proposed order:**

1. Run participant_departure_reschedule_preflight.sql and existing M3A preflight against the target database. Stop if capacity counters do not reconcile to ACTIVE CapacityAllocation units, active allocations do not match original Booking Departure, confirmed Booking participant counts/allocations are inconsistent, or DP obligations lack a usable legacy deadline. Resolve data anomalies explicitly before DDL.
2. Add BookingParticipantDepartureAssignment, CapacityAllocationParticipant, and BookingRescheduleRequest tables. Keep bookings.departure_id unchanged as immutable checkout/original Departure. Seed sequence-1 assignment from each participant's Booking original Departure; do not create synthetic reschedule history.
3. Add booking_id and nullable booking_participant_id scope to PaymentAttempt and PaymentTransaction. Backfill booking_id only through the exact PaymentObligation→Booking relation. Existing attempts/transactions remain aggregate with booking_participant_id NULL; never infer participant scope from Booking total or current paid-share allocation.
4. Replace old stage-only attempt/transaction uniqueness with separate partial aggregate and participant-scoped uniqueness. Preserve provider order/transaction uniqueness and exact Attempt↔Transaction identity. Serialize attempt creation on PaymentObligation: aggregate BALANCE and participant-scoped BALANCE cannot be payable/non-terminal concurrently; participant-scoped attempts for different participants may coexist if their own scopes are valid.
5. Extend database allocation guards: aggregate transactions retain deterministic exact-total participant allocations; participant-scoped BALANCE must have exactly one allocation for the target participant equal to transaction amount. Preserve M3A append-only and refund reservation triggers. Do not permit a scoped transaction's allocation to be shifted to another participant through PaymentAllocationAdjustment.
6. Derive PaymentException scope through its immutable payment_attempt_id when present. An unresolved exception without an attempt remains obligation-level and blocks participant H-3 processing fail-closed. New exception application logic must not silently move a participant-scoped receipt to a different participant's transaction; inspect cross-attempt rows from preflight before adding the guard.
7. Backfill capacity membership from active historical CapacityAllocation rows and reconcile live capacity_units/counters in the same transaction. Participant lifecycle and capacity membership are distinct: CANCELLED does not automatically release a held seat; H-3 FORFEITED participants must have their capacity membership released. PARTICIPANT capacity is the count of held memberships; GROUP capacity is one while the cohort still holds any membership. Do not infer held/released state from participant status alone without the approved cancellation/forfeiture rules and allocation state.
8. Backfill the initial assignment deadline from the existing PaymentObligation.balance_due_at for DEPOSIT_AND_BALANCE where present; retain balance_due_at as legacy aggregate summary. Missing deadline rows fail preflight rather than being assigned a guessed timestamp. New/replacement assignment deadlines are calculated from the target Departure and policy timezone.
9. Keep Booking-level PaymentObligation, immutable BookingPriceSnapshot, PaymentTransactionParticipantAllocation, refund source reservations, Refund snapshots, provider facts, and all released CapacityAllocation history. Do not backfill participant IDs into historical aggregate transactions or legacy refunds.
10. Add PostgreSQL behavior tests for initial assignment backfill, one active assignment per participant, membership/capacity counter invariants, GROUP vs PARTICIPANT units, aggregate/scoped BALANCE uniqueness and concurrency, exact scoped transaction allocation, callback/late-success scope, H-3 attempt/exception filtering, and refund source reservation preservation.

**Open implementation gates**

- The preflight has been authored but not run; no actual row counts or anomaly results are available. This design is not executable DDL until those results are reviewed.
- PaymentExceptionApplication cross-attempt rows need preflight review before deciding whether existing rows are legitimate cross-attempt applications or need a stricter new-write guard. Historical rows must not be rewritten.
- DepartureCancellationResolution remains Booking+event scoped. Its future writer must select only participants whose ACTIVE assignment matches the cancelled Departure event; it must never move participants already assigned elsewhere.
- No migration, Prisma schema, API/service, worker, or frontend implementation has started in this batch. PR #177 remains OPEN/DRAFT and main remains unchanged.

### 9.300 — Align reschedule policy and cohort-manifest contracts (2026-12-24)

- D1–D10 diselaraskan dengan keputusan Owner terbaru: cutoff normal paling lambat H-7 dari Departure assignment aktif asal; Admin-assisted WhatsApp exception dapat melewati cutoff dengan approval; sisa kewajiban wajib lunas sebelum perpindahan hanya jika Departure target H-3 atau lebih dekat; target lebih jauh mengikuti deadline H-3 target.
- Booking.departure_id tetap immutable sebagai Departure asal checkout. Manifest dan operasi pasca-checkout memakai BookingParticipantDepartureAssignment ACTIVE serta CapacityAllocationParticipant ACTIVE pada cohort Departure yang sama.
- D4 tidak diubah karena kontrak skema target sudah menetapkan deadline assignment per peserta dan PaymentObligation.balance_due_at sebagai ringkasan agregat/legacy.
- Batch ini hanya menyelaraskan dokumen kanonis dan tracker; source code, Prisma schema, migration, dan database belum diubah. Berikutnya audit/implementasi backend + frontend, kemudian additive migration setelah source matang dan preflight data diverifikasi. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.301 — Implement participant reschedule/cohort workflow and scoped BALANCE (2026-12-24)

**Perubahan pada branch PR #177 (belum merge dan belum tervalidasi CI/local):**

- Backend: menambahkan BookingRescheduleController, DTO, service, serta policy helper H-7/H-3. GET eligibility menilai peserta dan Departure target; POST request mencatat waktu pesan WhatsApp, attestation verifikasi Admin, alasan, klasifikasi backend, approval khusus, serta hasil per peserta; POST execute memindahkan hanya peserta eligible.
- Security/audit: endpoint memakai session auth, permission booking.reschedule.manage, fresh step-up MFA, CSRF, Idempotency-Key, dan audit per peserta. Audit mencatat requestReceivedAt, recordedAt, requester verification, approval/reason, serta maksimum lima referensi transaksi terakhir per peserta; tidak menyimpan isi chat WhatsApp.
- Database: menambahkan migration cohort/assignment dan request ledger per peserta; backfill sequence-1 assignment dan membership dari allocation historis; partial unique indexes, composite FKs, status/capacity checks, immutable identity triggers, serta guard yang memastikan assignment sequence-2 cocok dengan Booking/Trip/package/Meeting Point/request target. RELEASED allocation wajib capacity_units=0 dan released_at terisi.
- Scheduling: CapacityAllocationService sekarang join cohort target dan release membership peserta/seluruh cohort secara atomik bersama counter Departure. GROUP tetap satu unit selama masih ada membership aktif; PARTICIPANT mengikuti jumlah membership aktif.
- Payment: PaymentAttempt/PaymentTransaction mendapat booking_id dan nullable participant scope; BALANCE aggregate hanya untuk satu active Departure cohort, sedangkan Booking split wajib participantReference. Allocation scoped hanya ke peserta target; callback/Get Status dan expiry memakai Departure assignment yang relevan; H-3 worker hanya memproses membership aktif serta attempt/exception relevan per peserta.
- Read model/frontend: Admin Booking list mengelompokkan Departure cohort aktif; Admin dapat mencatat dan mengeksekusi reschedule peserta, dengan verifikasi pemohon dan approval khusus; payment status menampilkan Departure cohort dan BALANCE peserta/deadline.
- Tests/docs: menambahkan unit test batas H-7/H-3, memperbarui capacity release tests, menyelaraskan D3–D10 terkait participant cohort, request verification, manifest, dan scoped BALANCE. D1/D2 sudah sesuai keputusan Owner saat audit.

**Validation yang belum dilakukan:**

- Belum menjalankan Prisma validate/generate, TypeScript build/typecheck, lint, Vitest, PostgreSQL migration deploy, SQL behavior tests, CI pada head terbaru, atau E2E browser. Tidak ada migration/database yang dijalankan.
- Preflight SQL yang sebelumnya dijalankan pada local DB menghasilkan nol row, tetapi DB hampir kosong (1 Departure dan 0 Booking/participant/payment/capacity allocation); hasil itu tidak membuktikan integritas data historis atau keberhasilan backfill.
- H-3/H-7 boundary: implementasi saat ini mengikuti pola timestamp elapsed yang sudah dipakai CreateBookingService (72 jam untuk H-3 dan 168 jam untuk H-7). D9 masih menyebut policy timezone; belum ditemukan keputusan Owner yang menetapkan elapsed-hours vs kalender lokal/timezone. Jangan menganggap semantik timezone telah final sebelum dikonfirmasi.
- Workflow core Booking cancellation/refund/payout dan operator DepartureCancellationResolution masih perlu audit/implementasi tersendiri; worker cleanup PII abandoned checkout 7 hari juga belum ditemukan.
- Konflik main yang menyentuh apps/web/src/app/(public)/check-order/page.tsx tetap belum diselesaikan. Tidak ada merge/rebase dan main tidak diubah.

**Status:** PR #177 tetap OPEN/DRAFT. Semua perubahan hanya berada pada branch remediation/audit-findings-2026-12-20; belum ada klaim build/test/CI lulus.

### 9.302 — Repair cohort migration DDL, wire preflight CI, and close public Booking lookup drift (2026-12-25)

- CI evidence review: CI #4177 (run ID 50847752050) SUCCESS pada SHA 7dbf64d926514d6596b3d4e93e0f18c135106df1 (2026-12-21). PostgreSQL 18.7, Prisma validate/generate/migrate deploy, schema catalog assertions, pre-existing SQL behavior checks, lint, API/database build, web build, Finance reconciliation importer, encrypted backup runtime, typecheck, dan seluruh Rush tests pada workflow revision saat itu berhasil.
- Batas bukti: #4177 bukan exact head saat ini dan dibuat sebelum migration 20261224140000_participant_departure_cohorts serta 20261224160000_payment_participant_scope. Run tersebut juga tidak menjalankan langkah browser Backup/Restore dan reschedule preflight yang ada pada workflow branch saat ini. Tidak boleh dipakai sebagai bukti validasi migration cohort/scoped BALANCE terbaru.
- Audit migration cohort menemukan deklarasi constraint booking_reschedule_request_participants_execution_ck dua kali pada CREATE TABLE yang sama. Duplikasi kedua dihapus pada commit e445c595159b4f1ceee01c15a872631d6f083d08; satu deklarasi tetap dipertahankan.
- Workflow .github/workflows/ci.yml kini menjalankan participant_departure_reschedule_preflight.sql setelah migration deploy dan preflight legacy allocation pada commit 528c999d221ec579d4ca29d962b1dd1cd57e3ba6. Preflight tetap read-only; pada database CI yang baru dibuat tanpa Booking/Participant, hasil nol hanya membuktikan query dapat dieksekusi, bukan membuktikan backfill historis.
- Main commit ff4ee2efd802a05a21f4b024871d58338d86c7a2 menghapus OrderLookupDemo dari /check-order karena Booking reference bukan credential. Branch PR #177 masih memakai demo lookup, sehingga halaman diganti dengan pesan akses privat dan tidak lagi mengimpor OrderLookupDemo pada commit 8e3662880f55250df217cf4c94dbb406b65b7ba7.
- PR #177 tetap OPEN/DRAFT. Pada pemeriksaan terakhir head adalah 8e3662880f55250df217cf4c94dbb406b65b7ba7, ahead 1419 / behind 1 dari main, GitHub melaporkan mergeable=true. Tidak ada merge/rebase dan main tidak diubah.

**Validation status saat pencatatan:**

- Belum ada workflow run atau combined status untuk exact head 8e3662880f55250df217cf4c94dbb406b65b7ba7. Status CI exact-head adalah NOT RUN / UNKNOWN, bukan SUCCESS atau FAILURE.
- CI workflow branch sudah memuat reschedule preflight, tetapi belum ada bukti bahwa workflow berjalan setelah commit melalui integrasi GitHub yang tersedia.
- Belum ada fixture PostgreSQL historis yang menguji backfill assignment/membership, split cohort, GROUP/PARTICIPANT capacity, scoped BALANCE, concurrency, rollback, atau H-3 forfeiture end-to-end. Preflight tidak menggantikan fixture tersebut.
- Source audit awal menunjukkan Booking Admin dan Payment Status frontend kini sudah memiliki consumer cohort/reschedule dan participant BALANCE. Namun BookingRescheduleService belum memiliki unit/PostgreSQL integration test khusus yang ditemukan pada file test PR; hanya policy unit test tersedia. Ini menjadi gap prioritas sebelum acceptance.
- Tidak ada database lokal/produksi yang dimutasi. Tidak ada merge, rebase, atau perubahan pada main.

### 9.303 — Fix CI Prisma index-name validation failure (2026-12-25)

- CI run #4729 (run ID 51639092227) pada head 94d7203c53fe83de10559dcc7f6b216768ea69c4 gagal di langkah `rush install`, sebelum Prisma validate/migration maupun seluruh test/build. Log menunjukkan Prisma P1012 pada model PaymentTransaction: mapped index name `payment_transactions_payment_obligation_id_payment_stage_received_at_idx` melebihi batas PostgreSQL 63 byte.
- Nama index dipendekkan menjadi `payment_transactions_obligation_stage_received_idx` (50 karakter) secara konsisten pada `packages/database/prisma/schema.prisma` dan migration `20261224160000_payment_participant_scope/migration.sql`. Kolom, urutan key, dan semantik index tidak berubah.
- Audit seluruh atribut Prisma `map:` pada schema saat ini tidak menemukan nama lain yang melebihi 63 karakter.
- Commit perbaikan schema: 40f6e3d4fd5fe52005aca265fd1c024a3ae81c58. Commit penyelarasan migration: 6d5cfb7ce11291d68140bddf2674fbc1278629ba.
- Migration belum pernah berhasil diterapkan pada CI karena instalasi dependency gagal lebih dahulu pada head sebelumnya; mengubah migration ini belum mengubah database mana pun.

**Validation status:**

- Root cause terkonfirmasi dari log job; perubahan nama telah diverifikasi pada schema dan migration branch.
- Belum ada CI run pada exact head setelah perbaikan; Prisma validate, Rush install, migration deploy, SQL assertions, build, typecheck, dan test masih menunggu CI ulang.
- Tidak ada perubahan pada `main`, tidak ada merge/rebase, dan tidak ada mutasi database lokal/produksi.

### 9.304 — Repair M3C PostgreSQL reconciliation fixture booking scope (2026-12-25)

- CI #4731 (run ID 51639771434) ran on exact head c3d57f8c7a284118da5d75048cbf13d4af77a17b. Rush install, Prisma validate/generate, PostgreSQL 18.7 migration deploy, schema catalog assertions, reschedule preflight, and preceding SQL behavior assertions all passed.
- CI then failed at `typed_reconciliation_behavior.sql` line 402: the M3C fixture inserted a PaymentTransaction without required `booking_id`, producing PostgreSQL NOT NULL violation. This was a fixture defect, not a production schema or reconciliation guard failure.
- Corrected the fixture to seed a matching PaymentObligation (booking scope, amount, currency, payment plan/status) and provide the same booking_id on its PaymentTransaction. Existing reconciliation constraints/triggers remain enabled for behavior assertions; no constraints were bypassed or relaxed beyond the fixture's existing FK-ancestry setup.
- Fix commit: 78b308f60c61015cdf0b99216582b5301cd788e3.

**Validation status:**

- The failure and root cause are confirmed from CI job logs. The fixture correction is committed to the PR branch.
- A fresh CI run on the corrected head is still required; no passing result is claimed yet.
- No database was mutated; PR #177 remains OPEN/DRAFT; main remains untouched, with no merge/rebase.

### 9.305 — Repair M3C concurrency fixture booking scope (2026-12-25)

- CI #4733 (run ID 51640722025) ran automatically on exact head f9494e6b6e29410637b57128334b8d0f1d27e1c8. This confirms the earlier concern about triggering CI was resolved by the PR workflow event; no local PowerShell push was required for this run.
- The M3C sequential behavior test now passes, including its source ceiling, full reversal, duplicate statement identity, typed-source eligibility, and append-only assertions. CI then failed in the separate `typed_reconciliation_concurrency.sql` fixture at line 36 because its PaymentTransaction omitted required booking_id.
- Updated the concurrency fixture to generate and persist a booking scope, seed a matching PaymentObligation, and set the same booking_id on PaymentTransaction. The test still exercises two independent PostgreSQL sessions and retains canonical source row-lock/cumulative ceiling assertions.
- Fix commit: 296e8d2503eb2acf7385c8b21779e7ff80264fde.

**Validation status:**

- Confirmed from CI #4733 logs that migration deployment and all earlier SQL behavior assertions, including `typed_reconciliation_behavior.sql`, passed; the remaining failure was isolated to the concurrency fixture setup.
- Fresh CI on the new head is required to verify the concurrency test and later build/typecheck/test stages.
- No database was mutated; PR #177 remains OPEN/DRAFT; main remains untouched, with no merge/rebase.

### 9.306 — Align PaymentAttempt persistence assertion with participant-scoped sequence indexes (2026-12-25)

- CI #4735 (run ID 51644016578) on head 4fde4e6c8cf2fb66cd6f99dae8b2dea2ebe4c074 passed Rush install, Prisma validate/generate, PostgreSQL 18.7 migration deployment, schema catalog assertions, reschedule/media preflights, and preceding SQL behavior checks through M3F/FinanceAdjustment.
- CI failed at `payment_attempt_behavior.sql` because the assertion still expected the pre-scope `payment_attempt_stage_sequence_uq` constraint. Migration `20261224160000_payment_participant_scope` intentionally replaces that single constraint with two partial unique indexes: `payment_attempts_aggregate_stage_sequence_uq` for aggregate attempts and `payment_attempts_participant_stage_sequence_uq` for participant-scoped attempts.
- Updated the behavior assertion to verify both index names, uniqueness, key columns, and NULL/non-NULL participant predicates. Production schema/migration semantics are unchanged.
- Test correction commit: 4ad62b9965f46d59291b057b8481a691c4e93b94.

**Validation status:**

- CI #4735 exposed the stale assertion from the exact head; all listed preceding steps passed. The corrected assertion has not yet been executed by CI.
- A fresh CI run on the new branch head is required; no passing status is claimed.
- No database was mutated; PR #177 remains OPEN/DRAFT; main remains untouched, with no merge/rebase.

### 9.307 — Repair PaymentAttempt API TypeScript build (2026-12-25)

- CI #4737 (run ID 51644443816) completed with failure at the API/database dependency build. PostgreSQL migrations, schema catalog assertions, all read-only preflights, SQL behavior checks through PaymentAttempt persistence, and lint had passed.
- The compiler exposed four source-level defects: participant-scoped notification code read `booking_participant_id` without declaring it in the raw-query result type; `departureCohorts` was declared inside a conditional block but returned outside it; the Admin list controller passed explicit `undefined` values under `exactOptionalPropertyTypes`; and the public-booker audit event used a HUMAN actor with a null user ID, which the audit input union did not allow despite the nullable database column.
- Corrected the raw-query result type to include the selected nullable participant ID; moved the typed departure-cohort collection to the enclosing method scope; omitted absent Admin query fields using conditional object spreads; and allowed a HUMAN audit actor to have a nullable user ID and optional actor reference, preserving the public-booker reference in the audit row. No database schema or migration behavior changed.
- Fixes committed on the PR branch; fresh CI on the resulting head is required before claiming validation.
- PR #177 remains OPEN/DRAFT; `main` remains untouched; no database was mutated.

### 9.308 — Fix exact-optional participant allocation call (2026-12-25)

- CI #4738 on head `18fa473d7552f26a619747b1253811ff4d9a2ce5` passed migrations, read-only preflights, SQL behavior checks through PaymentAttempt persistence, and lint, but failed the API build on one remaining `exactOptionalPropertyTypes` error.
- The webhook passed `participantId: undefined` for aggregate attempts. The allocation contract intentionally models the property as optional, so the caller now conditionally includes `participantId` only for participant-scoped attempts. Aggregate allocation behavior remains unchanged; participant-scoped allocation continues to pass its participant UUID.
- No schema, migration, or allocation policy changed. A fresh CI run on the new PR head is required.
- PR #177 remains OPEN/DRAFT; `main` remains untouched; no database was mutated.

### 9.309 — Serialize public payment-attempt request body (2026-12-25)

- CI #4739 (run ID 51650243231) ran on exact head `13e117cd4cbeab213359ea780414320b47006019`. PostgreSQL migration deployment, schema catalog assertions, read-only preflights, SQL behavior checks through PaymentAttempt persistence, lint, and API/database build all passed.
- CI then failed in the Next.js production build at `apps/web/src/modules/booking/payment-status-view.tsx:161`: the component supplied a plain object as `RequestInit.body`, whose browser type accepts a BodyInit value rather than a JSON object.
- Corrected the caller to pass `JSON.stringify({ paymentStage, ...(participantReference ? { participantReference } : {}) })`. This matches `apiRequest`'s existing JSON Content-Type behavior and preserves the aggregate-versus-participant request payload. No API contract or server behavior changed.
- Fix commit: `645d1ed9387357ccf351e286f87d3887452ab553`.

**Validation status:**

- Root cause is confirmed from the CI Next.js type-check output. API/database build and preceding SQL/lint checks passed on the prior head; the web build has not yet been rerun on this fix.
- A fresh CI run on the new PR head is required. No passing status is claimed.
- PR #177 remains OPEN/DRAFT; `main` remains untouched; no merge/rebase and no database mutation.

### 9.310 — Serialize public checkout context request body (2026-12-25)

- CI #4741 (run ID 51651954980) ran on head `862bc13d56c8df3d381ee4a58f86efd98d783086`. All database migrations, schema/preflight assertions, SQL behavior checks, lint, and API/database build passed. The Next.js web build then failed TypeScript validation at `apps/web/src/modules/booking/public-checkout-flow.tsx:295`: a plain object was supplied to `RequestInit.body`.
- Corrected the checkout-context request to send `JSON.stringify({ checkoutKind, departureId: selectedDeparture.departureId, participantCount })`, consistent with the JSON request contract and the adjacent payment-attempt fix. No endpoint contract or business behavior changed.
- Fix commit: `b1cd9102d674fd360dedfd56d527dc928d4c0f6f`.
- A fresh CI run on the new head is required; no passing status is claimed. PR #177 remains OPEN/DRAFT; `main` untouched; no merge/rebase or database mutation.

### 9.311 — Serialize public booking submission request body (2026-12-25)

- CI #4743 (run ID 51654270653) ran on exact head `45ee7a9c92a00f689a73affc963c7f86952235f1`. Database migrations, schema/preflight assertions, SQL behavior checks, lint, and API/database build passed. The Next.js web build failed TypeScript validation at `apps/web/src/modules/booking/public-checkout-flow.tsx:360`: the booking submission passed the plain `payload` object as `RequestInit.body`, which must be a `BodyInit` value.
- Corrected the submission to pass `JSON.stringify(payload)`, consistent with the existing JSON request contract. The payload fields, idempotency key, endpoint, and booking behavior are unchanged.
- Source fix commit: `1aa2aa2427ad98d41b6fd3442597d5a0e62be3bc`.

**Validation status:**

- Root cause is confirmed from the failing CI log. The source correction is committed to the PR branch; a new exact-head CI run is required to verify the web build and later stages. No passing status is claimed.
- PR #177 remains OPEN/DRAFT; `main` remains untouched; no merge/rebase and no database mutation.

### 9.312 — Restore required Booking ancestry in finance importer fixture (2026-12-25)

- CI #4745 (run ID 51655159721) passed the database/schema/preflight and SQL behavior checks, lint, API/database dependency build, web build, and Owner CMS backup/restore browser E2E. It failed at `Prepare trusted Finance reconciliation importer fixture` while inserting its canonical `PaymentTransaction`: the fixture omitted required non-null `booking_id` (PostgreSQL error 23502 at `finance_reconciliation_import_setup.sql:61`).
- Corrected the CI-only fixture to seed a matching `PaymentObligation` with a stable fixture Booking ID and supply that same `booking_id` on the PaymentTransaction. Fixture ancestry inserts remain inside the existing `session_replication_role = replica` setup window; the test's application-level permissions and reconciliation behavior are not weakened or changed.
- Source fix commit: `b5ea787e52f79655cfc4fce5b1bc5e6431010194`.

**Validation status:** The failure is confirmed from the #4745 job log. This fixture correction is committed to PR #177; the new exact-head CI run must validate the importer setup and subsequent finance reconciliation/backup/restore/typecheck/test stages. No passing status is claimed. PR remains OPEN/DRAFT; `main` untouched; no database mutation outside CI fixtures.

### 9.313 — Fix PaymentAllocationService unit-test mock typing (2026-12-25)

- CI #4747 (run ID 51658607435) ran on exact head `b2016d79179b7260d15c5e6ae9c6cd454edecdae`. PostgreSQL migrations, schema catalog/preflight checks, all SQL behavior assertions, lint, API/database build, web build, Owner CMS backup/restore browser E2E, Finance reconciliation importer (including idempotent replay/conflict behavior), encrypted backup runtime, and isolated restore/rollback/finalization all passed.
- The only failing step was `Typecheck all Rush projects`: `payment-allocation.service.spec.ts:88-90` indexed mock call arguments 1, 3, and 5, but the mocked `$queryRawUnsafe` function declared only a single `sql: string` parameter. Vitest therefore inferred a one-element call tuple and TypeScript reported TS2493.
- Updated both test query mocks to accept variadic `..._values: unknown[]`, accurately reflecting the SQL query plus bound parameter arguments used by the service. This is test typing only; production allocation logic and SQL remain unchanged.
- Fix commit: `854f24f4964b2dbbca127e755be1fa7f7720e0a0`.

**Validation status:** The root cause is confirmed from the #4747 typecheck log. A fresh exact-head CI run is required to verify typecheck and the full Rush test suite. PR #177 remains OPEN/DRAFT; `main` remains untouched; no merge/rebase or database mutation.

### 9.314 — Fix lint on variadic PaymentAllocation query mock (2026-12-25)

- CI #4749 (run ID 51659408845) ran on exact head `33b5ef8073a043b6c31e1601ba29108ff0e19714`. The migration/schema checks, all SQL behavior assertions, and preceding checks passed. The workflow stopped at `Lint all Rush projects` before build, typecheck, and test steps could run.
- The sole lint error was `@typescript-eslint/no-unused-vars` for the variadic `_values` parameter introduced to give the mocked raw-query function the correct argument tuple type. The callback now names the rest parameter `values` and explicitly consumes it with `void values`; it remains a test-only typing adjustment.
- Fix commit: `d7be0eb2ef3ca8ed1cd7054bf13adf01430218eb`.

**Validation status:** CI #4749 had one failing step (lint); subsequent steps were skipped because the workflow is sequential, not separate independent failures. A new exact-head run must validate lint, builds, typecheck, and the complete Rush test suite. PR #177 remains OPEN/DRAFT; `main` remains untouched; no merge/rebase or database mutation.

### 9.315 — CI #4751 API test-suite remediation

- CI #4751 passed lint, API/database build, web build, Owner CMS browser E2E, Finance reconciliation importer, backup/restore, and typecheck; the only failed workflow step was `Test all Rush projects`.
- Vitest reported five API test failures: the Booking HMAC fixture used a non-base64 key instead of a canonical 32-byte base64 key; the participant-scoped PaymentAllocation spec used `vi` without importing it; the PaymentAttempt admin-list expectation lagged behind the current exclusion of Midtrans sentinel provider statuses; and the capacity release PostgreSQL integration fixture created an allocation without the participant/assignment membership now required by the release invariant (the fifth failure is the second PaymentAllocation assertion sharing the missing `vi` import).
- Updated only test fixtures/assertions: valid deterministic HMAC test key, explicit Vitest `vi` import, current SQL predicate expectation, and real BookingParticipant + active Departure assignment + capacity allocation membership for the release scenario, including teardown.
- Finance importer’s changed-payload idempotency conflict is an expected negative test; its command step completed successfully and is not a CI failure.
- Validation is pending the new exact-head CI run. PR #177 remains OPEN/DRAFT; `main` is untouched; no production data or migrations were changed.

### 9.316 — CI #4754 follow-up test corrections

- CI #4754 passed lint, builds, browser E2E, importer, backup/restore, and typecheck; the only failing step remained `Test all Rush projects`, now with two failing API tests.
- Booking access compatibility test compared two independently-created `Buffer` instances with Vitest `toBe` (reference identity). The implementation correctly returns equal HMAC bytes; the assertion now uses `toEqual` (value equality).
- Capacity release integration fixture created an ACTIVE allocation for three participants but inserted only one active allocation membership. The participant-scope invariant correctly rejected that inconsistent fixture. The release idempotency test now reserves one participant, matching its single seeded participant/assignment membership, and asserts the released allocation has zero held capacity units.
- These are test assertion/fixture corrections only. No production service logic, schema, migrations, or data were changed. Validation pending CI on the updated exact head.
- PR #177 remains OPEN/DRAFT; `main` remains untouched.

### 9.317 — Replace legacy positive-capacity constraint for released allocations

- CI #4756 (run ID 51664507822) on exact head `34b8277f0452c6ba35299e620ae8d0826aa10248` passed all preceding pipeline stages; the only failing step was `Test all Rush projects`. The PostgreSQL integration test for capacity release failed with SQLSTATE 23514 on legacy constraint `capacity_allocations_units_ck`.
- Deeper migration audit traced the mismatch across migrations: `20261205090000_integrity_constraints` created `capacity_allocations_units_ck` requiring `capacity_units > 0`; later migration `20261224140000_participant_departure_cohorts` intentionally changed the domain invariant so RELEASED allocations retain historical `participant_count` but hold `capacity_units = 0`. The later migration added the new status-aware checks but forgot to remove the older positive-units constraint. Therefore the test exposed a real migration defect, not merely a fixture/assertion problem.
- Updated the cohort migration to drop the obsolete `capacity_allocations_units_ck` before adding the replacement checks: participant count remains positive, capacity units remain nonnegative, ACTIVE allocations require positive held units, and RELEASED allocations require zero held units. The release service behavior and historical participant snapshot are unchanged.
- The Finance importer log also contains an expected negative idempotency-conflict invocation; it is not the failing workflow step. The actual failing workflow step is the Rush test suite.
- Validation pending fresh CI on the resulting exact head. No production database was modified; PR #177 remains OPEN/DRAFT; `main` remains untouched, with no merge/rebase.

### 9.318 — CI #4757 green; audit lintas Payment, Booking, Scheduling, Finance, Identity, dan Operations

- CI #4757 (run ID `51665324129`) SUCCESS pada exact PR HEAD `a92e00dfec620300d65f16c59c082f7996567d7b`; satu job menyelesaikan 60/60 steps, 0 failed, 0 skipped. PR #177 tetap OPEN/DRAFT dan `main` tidak berubah.
- Read-only review Payment/Midtrans menemukan implementasi boundary yang sudah ada: webhook memverifikasi signature/merchant, mengambil status dari provider, memeriksa order/transaction/amount/currency/stage, memakai idempotency event, mengunci Departure/Booking/Obligation/Attempt, dan menggabungkan pencatatan transaksi, alokasi peserta, perubahan obligation/Booking, audit, serta Outbox dalam transaksi. H-3 worker merekonsiliasi attempt provider sebelum forfeiture dan menahan forfeiture untuk status yang belum pasti.
- Gap acceptance Payment yang terkonfirmasi: `payment-attempt.service.spec.ts` hanya menguji signature invalid, status provider belum tersedia, late BALANCE, serta penutupan attempt yang belum diinisiasi; `payment-attempt.postgres.integration.spec.ts` menguji constraint/persistence, bukan keberhasilan webhook sampai PaymentTransaction, participant allocation, dan Booking confirmation. D10 juga mensyaratkan duplicate/concurrent callback, late success, dan race aggregate-vs-participant BALANCE.
- Read-only review Booking/Scheduling menemukan `BookingRescheduleService` menerapkan evaluasi per peserta, request cutoff dan Admin exception, kecocokan Trip/Package/Meeting Point, payment gate H-3 target, lock Departure terurut, join cohort tujuan, serta release membership asal. Namun branch belum memiliki PostgreSQL integration spec untuk alur reschedule end-to-end/partial move dan race callback-vs-reschedule-vs-H-3; yang tersedia baru policy unit test, capacity allocation integration test, dan SQL preflight/migration guards. Ini gap bukti acceptance, bukan klaim bahwa implementasi reschedule sudah sepenuhnya diterima.
- Read-only review Identity/Operations menemukan Owner permission bypass tetap mensyaratkan MFA; Admin memerlukan grant per-user; step-up memeriksa MFA TOTP baru; private crew contact dibatasi pada profil ACTIVE yang terdaftar di Departure terkait, dengan reason dan AuditEvent. Crew roster mengunci Departure/Profile dan memakai version/idempotency untuk mutation.
- Read-only review Finance menemukan typed reconciliation DB trigger memeriksa canonical source, currency, batas kumulatif amount, serta hanya mengizinkan sumber RefundPayoutException VERIFIED/PaymentException RETURN_FUNDS yang final. FinanceAdjustment reversal diwajibkan penuh, matching reference/currency, append-only. Refund payout exception adalah jalur exceptional duplicate transfer, bukan implementasi payout canonical.
- **Gap implementasi V1 yang terkonfirmasi:** kontrak D5 menetapkan BookingCancellationRequest create/list/review dan Refund create/decision/payout-attempt/proof/complete, tetapi branch belum memiliki controller/service untuk Booking cancellation request/decision maupun Refund canonical lifecycle/payout. Schema/model dan migration sudah tersedia; service RefundPayoutException serta PaymentException return-payout tidak menggantikan workflow Refund peserta. Scheduling juga belum memiliki controller/service untuk DepartureCancellationEvent/Resolution operator cancellation.
- Urutan remediasi yang disarankan dari audit ini: (1) BookingCancellationRequest create/list/review dan lifecycle peserta/Booking/collectibleBalance/instruction invalidation; (2) RefundPolicyCalculationSnapshot, Refund + source reservations, approval, payout attempts, canonical payout, proof, and one-success guard; (3) DepartureCancellationEvent/Resolution orchestration; (4) PostgreSQL concurrency/rollback tests untuk seluruh jalur dan Payment webhook success/race. Ikuti D1–D10 apa adanya; jangan menambah public refund form atau auto-release kapasitas pada participant cancellation.
- Tidak ada source/schema/data yang diubah dalam audit ini. Temuan dicatat sebagai gap pekerjaan dan bukti acceptance; belum ada klaim domain Cancellation/Refund selesai. PR #177 tetap OPEN/DRAFT; `main` untouched; no merge/rebase.

### 9.319 — Fail closed on participant-scoped BALANCE settlement after cancellation

- Cross-domain audit identified a real lifecycle gap in `PaymentAttemptService.applyProviderStatus`: a participant-scoped BALANCE attempt could be created while the participant was ACTIVE, then the participant could become CANCELLED before the provider settlement callback. The webhook revalidated Booking, deadline, amount, currency, and attempt state, but did not revalidate participant lifecycle; because Booking remains CONFIRMED after participant-only cancellation, the receipt could otherwise become a normal PaymentTransaction allocation to a CANCELLED participant.
- The provider-order context query now includes the attempt's `booking_participant_id`. After locking Departure and Booking, webhook processing locks that BookingParticipant row before locking PaymentObligation/PaymentAttempt, matching the cross-domain aggregate lock order. For a participant-scoped successful BALANCE settlement, any missing or non-ACTIVE participant now routes the verified receipt to PaymentException with code `PAYMENT_FOR_NON_ACTIVE_PARTICIPANT`; no PaymentTransaction, participant allocation, or Booking confirmation is created. Aggregate FULL/DEPOSIT/BALANCE behavior is unchanged.
- Added a regression test proving a provider settlement received before the balance deadline, with exact amount/currency, is still routed to PaymentException when the targeted participant is CANCELLED; the test also asserts participant locking occurs before PaymentObligation locking.
- Source fix commit: `6d901ab17e25fd47401ffacc94a907201113b55c`. Regression test commit: `fb548eef00b55e490ca6cb23edb7dd21dff810a5`.
- Validation pending fresh CI on the resulting exact PR HEAD. This correction does not alter refund policy, participant cancellation policy, capacity release, or Booking aggregate status. No production database was changed; PR #177 remains OPEN/DRAFT; `main` untouched; no merge/rebase.

### 9.320 — Preserve idempotent replay for already-settled participant payments

- Follow-up review of §9.319 found an ordering requirement: the inactive-participant guard must not turn a later provider status update for an already-recognized PaymentTransaction into a new PaymentException. Midtrans may send a subsequent successful status for the same transaction (for example, capture followed by settlement).
- Moved the non-ACTIVE participant check inside the no-existing-stage-transaction branch. The handler first recognizes the same attempt's already-existing PaymentTransaction as `ALREADY_SETTLED`, then checks participant lifecycle before creating a new transaction. A new successful BALANCE settlement for a CANCELLED/FORFEITED/missing participant still becomes PaymentException; a repeated event for a previously settled attempt remains idempotent.
- Added a regression test for the already-settled callback after the participant later becomes CANCELLED, asserting no duplicate PaymentTransaction or PaymentException.
- Follow-up source commit: `d1d74cda3e2a28527852420d9ac99c1d0f245837`; regression test commit: `9dd90be047f47479ec94603054fd3e20934eadf4`.
- Validation pending CI on the final exact PR HEAD. No production database changes; PR #177 remains OPEN/DRAFT; `main` untouched.

### 9.321 — Booking Cancellation Request intake and history API

- CI #4764 SUCCESS pada exact HEAD `25ef01601aa2dea28d65f02ff946bbafe597df10`: 60/60 steps, 0 failed, 0 skipped. Ini memvalidasi perbaikan webhook peserta non-ACTIVE dan replay settlement yang telah diakui.
- Mulai implementasi Booking Cancellation Request sesuai D5/D8: `POST /admin/bookings/{bookingId}/cancellation-requests` dan `GET /admin/bookings/{bookingId}/cancellation-requests`. Scope BOOKING/PARTICIPANT, participantReference wajib dan harus ACTIVE pada Booking yang sama untuk scope PARTICIPANT; Booking harus CONFIRMED dan setiap peserta sasaran harus memiliki active Departure assignment.
- Create request memakai Idempotency-Key + response snapshot 24 jam, Booking row lock, participant row lock, assignment row lock, pengecekan active-request overlap, DB partial unique indexes/scope trigger yang sudah ada, AuditEvent, dan Outbox dalam satu transaksi. Request dibuat SUBMITTED dengan policy snapshot PENDING_REVIEW; create tidak mengubah Booking/participant lifecycle, capacity, PaymentObligation, atau payout.
- `requestReceivedAt` wajib dikirim Admin sebagai timestamp saat NUN menerima permintaan di kanal resmi, bukan timestamp saat Admin terlambat menginput. Timestamp tidak boleh di masa depan atau sebelum Booking dibuat. Koreksi kontrak D5 menambahkan field ini karena refund policy dihitung dari tanggal permintaan diterima NUN; DB `requested_at` menyimpan timestamp tersebut.
- Permission `booking.cancellation.create` dan `booking.cancellation.review` terdaftar lewat migration baru tanpa role-wide grant; Owner tetap mendelegasikan akses Admin per akun. GET history menggunakan permission review; create menggunakan create + session/CSRF.
- Unit regression test dibuat untuk intake request participant-scoped dan memastikan tidak ada mutasi Booking/participant lifecycle. Fixture timestamp dibuat relatif terhadap waktu test agar tidak bergantung pada tanggal kalender runner.
- CI #4777 SUCCESS pada exact HEAD `b30ea4fa7b8e407f7c866fd695166bc664b67079`: job Build/lint/typecheck/test, 60/60 steps sukses, 0 failed, 0 skipped.
- Audit lanjutan menemukan implementasi saat ini baru mencakup POST intake dan GET history; endpoint POST `/review` yang diwajibkan D5 belum tersedia. Approval memerlukan kalkulasi refund snapshot berdasarkan kalender/tanggal kebijakan. Timezone kalender refund masih perlu keputusan NUN; jangan mengasumsikan UTC, Asia/Jakarta, atau timezone Departure. Sampai keputusan tersebut tersedia, policy snapshot tetap PENDING_REVIEW dan tidak ada peserta yang dibatalkan/refund yang disetujui melalui API baru.
- Sebelum menambahkan review endpoint, audit lanjutan perlu memastikan pemisahan identitas customer requester dan Admin pencatat, serta menerapkan fresh step-up sesuai D5/D8. Penolakan request dapat dipisahkan dari approval bila kontrak dan transisi domain mengizinkan tanpa mengarang policy.
- File source/migration/test: `booking-cancellation.dto.ts`, `booking-cancellation.controller.ts`, `booking-cancellation.service.ts`, `booking-cancellation.service.spec.ts`, `booking.module.ts`, migration `20261225100000_booking_cancellation_permissions`. PR #177 OPEN/DRAFT; `main` untouched; no merge/rebase; no production DB mutation.

### 9.322 — Booking Cancellation Request review: rejection path and approval safety gate

- Implemented `POST /admin/bookings/{bookingId}/cancellation-requests/{requestId}/review` with delegated `booking.cancellation.review`, full Admin session, CSRF, fresh same-session TOTP step-up (maximum 300 seconds), and mandatory `Idempotency-Key`.
- `REJECTED` is now an atomic terminal decision: lock Booking and the scoped cancellation request; accept only SUBMITTED/UNDER_REVIEW; update status, reviewer, timestamp, reason, and server-owned decision snapshot; persist 24-hour response snapshot; write AuditEvent and Outbox in the same transaction. It does not mutate Booking, BookingParticipant, CapacityAllocation, PaymentObligation, or payout.
- Requester identity remains `requested_by_type=CUSTOMER` with `requested_by_user_id=NULL`; the Admin who records/reviews the case is separately represented by AuditEvent and `reviewed_by_user_id`.
- Added unit coverage for rejection side-effect boundaries and for the approval gate. `APPROVED` is intentionally rejected with `CANCELLATION_APPROVAL_BLOCKED_POLICY_TIMEZONE_UNCONFIGURED`; no participant/Booking lifecycle transition or refund calculation is permitted until NUN explicitly decides the policy calendar timezone.
- Corrected D5 wording: `policyEvaluationSnapshot` is generated by the server and is not client-supplied; the review endpoint requires a reason of 8–240 characters and fresh step-up. Rejection records `NOT_EVALUATED_FOR_REJECTION`; it does not invent a refund calculation.
- Validation: pending CI on the resulting exact PR HEAD. The existing CI #4780 was running on the earlier head `fa6760c04cd2034e9beec1754494917b632dd15d` and does not validate these changes.
- PR #177 remains OPEN/DRAFT; `main` remains untouched; no merge/rebase or production database mutation.

### 9.323 — Owner menetapkan timezone refund Asia/Jakarta

- Owner menyetujui `Asia/Jakarta` (UTC+7) sebagai satu-satunya policy timezone refund untuk seluruh Departure NUN ADVENTURE V1.
- H-14/H-13/H-7/H-6 ditentukan dari selisih tanggal kalender Jakarta: `DATE(departure_at AT TIME ZONE 'Asia/Jakarta') - DATE(cancellation_effective_at AT TIME ZONE 'Asia/Jakarta')`; bukan elapsed 24-hour duration. Timestamp Departure dan waktu permintaan diterima NUN tetap disimpan sebagai timestamptz absolut.
- D2 kini menetapkan timezone dan basis kalender; D5 menyelaraskan kontrak review serta tetap fail-closed sampai Refund canonical (policy version/rules, paid-share/source reservation, Refund request) tersedia dan tervalidasi. Tidak ada asumsi timezone lokal destinasi.
- Audit implementasi menemukan idempotency insert pada cancellation intake merujuk identifier `scope` yang tidak dideklarasikan; diperbaiki menjadi konstanta `CREATE_SCOPE`. Approval gate kini menggunakan kode `CANCELLATION_APPROVAL_BLOCKED_REFUND_WORKFLOW_NOT_READY`, bukan pesan timezone belum diputuskan.
- Unit test diperbarui untuk mengunci alasan gate yang sebenarnya. Implementasi APPROVED, kalkulasi snapshot, Refund/source reservation, dan PostgreSQL concurrency/rollback tests tetap pekerjaan berikutnya; belum ada participant/Booking mutation atau payout.
- PR #177 tetap OPEN/DRAFT; `main` untouched; no merge/rebase; no production database mutation. CI harus dijalankan ulang pada exact resulting HEAD.

### 9.324 — Audit Refund canonical prerequisites after Asia/Jakarta decision

- CI run `51673345950` completed SUCCESS for exact PR HEAD `9a969dc93d95f81fbbbebc1576965641664a40fe`; workflow conclusion is success. PR #177 remains OPEN/DRAFT.
- Confirmed `Asia/Jakarta` policy decision is reflected in D2 §12.2.7, D5 cancellation review contract, and this tracker. Calendar-day evaluation uses the Jakarta-local date of Departure and the recorded NUN request-received timestamp; the timestamps themselves remain absolute instants.
- Read-only repository-tree audit confirms no canonical Refund controller/service/module exists yet. The existing `RefundPayoutExceptionsService` handles only exceptional duplicate transfers after a canonical Refund is already PAID; it is not the Refund create/decision/payout lifecycle. PaymentException RETURN_FUNDS is also a separate exception workflow.
- D5 §7 already defines the canonical sequence and constraints: Admin creates Refund for a participant with selected PaymentTransaction source references; backend validates that each source has an allocation for that participant and remaining refundable share; policy calculation snapshot is immutable; requested/eligible amount is calculated server-side; Admin approves the full eligible amount or rejects; payout is a separate one-success operation with proof and idempotency.
- D5 also defines the calculation: read the versioned policy rules; `days_before_departure = DATE(departure_at AT TIME ZONE 'Asia/Jakarta') - DATE(cancellation_effective_at AT TIME ZONE 'Asia/Jakarta')`; eligible amount is PostgreSQL NUMERIC `ROUND(paid_share_amount * percentage / 100, 2)`. A 0% entitlement creates no zero-value Refund or payout reservation.
- Therefore cancellation APPROVED remains fail-closed until the canonical Refund create/decision and source-reservation lifecycle exists and is covered by PostgreSQL transaction/concurrency tests. Do not substitute RefundPayoutException or create a payout directly from cancellation review.
- Next implementation slice: canonical Refund create + immutable policy calculation snapshot + transaction-source reservation; then Refund decision; then payout attempt/proof/one-success; finally wire cancellation review to participant/Booking lifecycle and its policy snapshot. No production database was accessed or mutated; no merge/rebase; `main` untouched.

### 9.325 — Refund calculation foundation and exact-head CI validation

- Menambahkan pure helper `refund-calculation.ts` untuk menghitung selisih tanggal kalender IANA timezone (default dan policy tetap `Asia/Jakarta`), memilih tepat satu RefundPolicyRule, serta menghitung nominal menggunakan BigInt/minor units tanpa floating-point. Persentase mendukung presisi maksimum empat desimal dan nominal mengikuti PostgreSQL NUMERIC ROUND untuk nilai non-negatif.
- Unit tests mencakup rollover tanggal Jakarta (<24 jam tetap dapat menjadi H-1), H-0, timestamp/timezone invalid, H-14/H-13/H-7/H-6, no-match/overlap fail-closed, 0/50/100%, half-cent rounding, dan batas nominal/persentase.
- CI #4794 (run ID `51675545697`) gagal pada satu regression test: helper sebelumnya hanya membandingkan tanggal kalender sehingga timestamp pembatalan beberapa menit setelah Departure pada tanggal lokal yang sama lolos. Koreksi memvalidasi timestamp absolut terlebih dahulu (cancellation effective time tidak boleh setelah Departure), kemudian menghitung hari kalender Jakarta.
- CI #4795 (run ID `51676225624`) SUCCESS pada exact HEAD `a36612f2781ab615f5ff1c7f4039b01d3eac72a3`; seluruh job Build, lint, typecheck, dan test berhasil.
- Audit read-only migration M3A menegaskan constraint DB: Refund baru wajib participant-scoped dan memiliki immutable policy calculation snapshot; snapshot harus cocok dengan Booking's accepted policy/version, Departure timestamp, participant's net allocation ledger, dan perhitungan hari kalender timezone. Source rows wajib positif, terkait transaksi dengan currency sama, berasal dari alokasi peserta/Booking yang sama, dan totalnya tepat sama dengan requested_amount. Reservation aktif mencakup status REQUESTED/APPROVED/PROCESSING/PAID; source ledger/snapshot append-only.
- D2 §12.2.7 menetapkan cancellation effective timestamp sebagai waktu permintaan diterima NUN (`requestReceivedAt`), bukan waktu Admin memproses atau menyetujui. Implementasi Refund create wajib memakai timestamp tersebut dan mengunci Booking sebelum menghitung serta menyimpan source reservations agar transaksi paralel tidak over-reserve.
- Batas slice saat ini: hanya helper kalkulasi + unit tests. Belum ada Refund create service/controller, policy snapshot persistence, source reservation, decision, payout, atau PostgreSQL integration/concurrency test. Booking cancellation APPROVED tetap fail-closed. PR #177 OPEN/DRAFT; `main` untouched; no merge/rebase; no production DB mutation.

### 9.166 — Refund source allocation V1: automatic FIFO

- Owner mengonfirmasi pendekatan operasional tanpa pemilihan transaksi sumber manual oleh Admin. API Refund create tidak lagi menerima `paymentTransactionReferences[]`; Admin cukup memilih peserta, alasan, dan referensi pembatalan/resolution yang relevan.
- D5/APIContracts §7 kini menetapkan backend mengambil PaymentTransaction terverifikasi yang memiliki net allocation untuk peserta yang sama, lalu mengalokasikan nominal eligible secara otomatis dengan FIFO `received_at ASC`, UUID transaksi ASC sebagai tie-breaker.
- D3/DomainModel §Payment kini menegaskan FIFO hanya atribusi sumber dana; hak Refund tetap dihitung dari paid-share net peserta × policy snapshot. Reservasi aktif `REQUESTED`, `APPROVED`, `PROCESSING`, `PAID` mengurangi sisa sumber; source rows harus tepat menutup nominal Refund dan dibuat append-only dalam transaksi yang sama.
- Ditambahkan helper deterministik `allocateRefundSourcesFifo` dan unit tests untuk DP→pelunasan, sumber yang sudah direservasi, tie-break UUID, sumber habis, insufficient source balance, dan input invalid.
- Dasar DB yang telah diaudit: migration `20261212180000_m3a_participant_payment_allocation` mewajibkan policy snapshot cocok dengan Booking accepted policy/version, Departure timestamp, Asia/Jakarta calendar days, dan net participant allocation ledger; Refund amount harus sama persis dengan snapshot eligible; source rows harus positif, berasal dari transaksi dengan allocation peserta yang sama, dan totalnya tepat sama dengan requested_amount. Ledger allocation, calculation snapshot, dan source rows append-only.
- Implementasi Refund creation service/controller, permission wiring, PostgreSQL integration/concurrency tests, serta aktivasi cancellation APPROVED masih BELUM selesai. Approval tetap fail-closed sampai semua dependency tersebut terbukti.
- CI sebelum batch ini #4796 SUCCESS pada exact SHA `54906f4d44959b9bc69309d8035764f883da178d`. Commit perubahan dokumen/helper memicu CI baru; hasil exact-head wajib diperiksa sebelum menyatakan lulus. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.167 — Refund creation vertical slice and concurrency guard

- Implemented `POST /admin/bookings/{bookingId}/refunds` with `payment.refund.create`, SessionAuth, PermissionsGuard, CSRF, Idempotency-Key, AuditEvent, and Outbox in one database transaction.
- Request is participant-scoped and references the recorded customer `bookingCancellationRequestId`; backend uses `booking_cancellation_requests.requested_at` as the cancellation effective timestamp. The request must belong to the Booking, be SUBMITTED/UNDER_REVIEW, and cover the selected participant. Admin processing/approval time is never substituted.
- Admin does not send `paymentTransactionReferences[]`. Backend reads the immutable Booking policy snapshot, participant's Departure assignment whose `assigned_at`/`released_at` interval covers the recorded cancellation receipt timestamp; a later reschedule does not rewrite the policy basis, net participant payment allocation ledger, and verified PaymentTransaction sources. Eligibility is calculated from paid-share × policy percentage; 0%/zero entitlement creates no Refund.
- FIFO source reservation is deterministic: `received_at ASC`, then transaction UUID ASC. Backend subtracts active Refund reservations and requires exact source coverage. Source transactions are locked in UUID order; allocations, existing Refund rows, source rows, and adjustment rows are locked in the documented D3 order; adjustment batch identity remains append-only and Booking locking serializes its writes. Booking and participant's active Departure are locked before financial rows; if the active Departure changes between preflight and locked read, the request fails closed for retry.
- Added `payment.refund.create` migration with no role-wide grant; Owner delegates per Admin account.
- Added `RefundCreationService` unit tests and PostgreSQL integration/concurrency test. The integration fixture models a participant rescheduled after the cancellation request was received: the policy snapshot must use the historical assignment covering `requested_at`, not the later active Departure or immutable `bookings.departure_id`; two simultaneous requests with distinct idempotency keys must result in exactly one Refund and one FIFO source reservation.
- Added migration `20261225140000_refund_cancellation_effective_departure_assignment` so DB snapshot validation uses exactly one participant assignment interval covering `cancellation_effective_at`; added a database behavior assertion for this guard.
- D2 policy remains unchanged: H-14+ 100%, H-13..H-7 50%, H-6..H-0 0%; all date boundaries use Asia/Jakarta calendar dates. FIFO is source attribution only.
- Remaining before cancellation approval can be enabled: complete Refund decision/approve/reject, payout attempt/success, and integrate approval atomically with participant/Booking lifecycle and capacity; run and inspect PostgreSQL integration/concurrency CI on exact latest HEAD. Admin frontend integration remains pending until the full decision/payout API lifecycle exists. Cancellation APPROVED remains fail-closed.
- CI #4817 (run ID `51683313592`) was queued on code head `bf1e7df427766f4902be78be26e5ab1ff770a3b3`; subsequent D4/progress commits trigger a newer run. Only the exact latest HEAD result may be called current validation. PR #177 remains OPEN/DRAFT; `main` untouched.

### 9.168 — Refund approve/reject decision vertical slice

- Implemented `POST /admin/refunds/{refundId}/decision` with `payment.refund.approve`, fresh MFA step-up 300 seconds, CSRF, Idempotency-Key, AuditEvent, and Outbox in the same database transaction.
- Decision is only accepted from `REQUESTED`; duplicate/late decisions fail closed. Approval always sets `approved_amount = requested_amount` from the immutable policy calculation snapshot. Rejection leaves `approved_amount = NULL`; no client-supplied amount is accepted.
- Booking row lock serializes decisions with Refund creation and future payout operations; Refund row is then locked before transition.
- Added a DB transition guard requiring the REQUESTED → APPROVED/REJECTED transition to include actor, timestamp, reason, and exact approved amount; no role-wide permission grant is created.
- Added unit coverage for approve, reject, and repeat-decision rejection, plus PostgreSQL integration coverage for approval of the actual created Refund and exact approved amount.
- Remaining: GET Refund list/detail, payout-attempt lifecycle, proof upload/complete, payout success/failure/unknown resolution, Admin UI, and final PostgreSQL CI evidence. Cancellation APPROVED remains fail-closed.

### 9.169 — Canonical Refund payout lifecycle vertical slice

- Implemented Admin read APIs for Refund summaries and payout-attempt history, plus create attempt, mark UNKNOWN, proof upload intent/complete, payout complete SUCCEEDED/FAILED, and restricted proof read. Mutations use CSRF, fresh MFA step-up 300 seconds, Idempotency-Key where required, response snapshots, AuditEvent, and Outbox.
- Backend never accepts a discretionary payout amount: attempt intendedAmount and successful payout amount must exactly equal immutable Refund.approved_amount. Successful payout requires payoutReference, paidAt, and a same-attempt REFUND_PROOF upload intent whose media asset is RESTRICTED, CLEAN, version-pinned, and not under deletion.
- PENDING→UNKNOWN keeps Refund PROCESSING and blocks retry. UNKNOWN finalization requires an external verificationReference. FAILED records the terminal attempt and returns Refund to APPROVED so retry creates a new attempt. SUCCEEDED creates exactly one RefundPayout and moves Refund to PAID. RefundPayoutException remains a separate path for verified additional external transfer after canonical payout; it is not used to replace this flow.
- Added PostgreSQL migration `20261225160000_refund_payout_lifecycle`: DB guard for exact amount/currency and clean restricted proof on RefundPayout insert; Refund lifecycle guard for APPROVED→PROCESSING, PROCESSING→APPROVED/PAID, and terminal PAID; no role-wide grants for read/payout/proof-read permissions.
- Extended MediaRuntime with typed upload/complete handling for `refund_payout_attempt_id`; upload intent creation is idempotent and replays the same intent, while a fresh short-lived storage target is issued only while that intent remains AUTHORIZED.
- Added Admin frontend workspace `/dashboard/refunds`: masked Refund list, attempt history, exact approved amount, upload/scan state, MFA-gated actions, UNKNOWN warning, and proof access. No public participant refund portal or automated bank transfer was added.
- Added RefundPayoutService unit tests and PostgreSQL behavior test `refund_payout_lifecycle_behavior.sql`, wired into CI after M3B2 behavior checks. CI #4859 exposed a duplicate proof-claim in the behavior fixture: the existing BEFORE INSERT trigger already claims the upload intent. The service now verifies that database-owned CLAIMED state instead of claiming twice; the behavior test asserts automatic claim and verified UNKNOWN success. Exact-head rerun pending. CI #4863 passed lint, typecheck, both builds, browser E2E, and PostgreSQL behavior tests; one remaining unit assertion still expected the service to issue an explicit CLAIMED update. The test now asserts the database-owned CLAIMED-state read instead. CI #4860 then completed all PostgreSQL behavior scripts, including canonical Refund payout lifecycle, but stopped at `rush lint` because the new RefundPayout unit spec declared an unused `payoutId` fixture constant. That unused constant is removed. CI #4861 passed lint and every PostgreSQL behavior script, then API build found one TS2379 exactOptionalPropertyTypes error: optional Refund list filters were passed as explicit undefined values. The controller now conditionally spreads only present query properties; exact-head validation must rerun. CI #4862 passed lint, typecheck, both application builds, browser E2E, and PostgreSQL behavior tests, then found three unit-test harness assertions: the proof-intent test expected fixed UUIDs although production correctly generates UUIDs, and two payout-success tests did not model the database-owned UPLOADED→CLAIMED trigger result. The harness now accepts generated UUIDs and returns CLAIMED after the simulated payout insert; rerun pending. D3/D4/D5/D7/D10 updated; D8 permission catalog already contained the required identifiers. D1/D2/D6/D9 unchanged because no product/business/architecture/runtime policy decision changed.
- CI validation for the complete batch is pending on its exact branch HEAD. Booking cancellation APPROVED remains fail-closed until the end-to-end cancellation lifecycle and its participant/Booking/capacity effects are integrated and covered. PR #177 remains OPEN/DRAFT; `main` untouched; no merge/rebase or production DB mutation.

- **Validation update:** CI #4864 completed SUCCESS on exact implementation SHA `5202f527530d6bac6e5de786cad241007e22ae1d`. Every workflow step passed: Prisma validation/migrations, all PostgreSQL behavior checks including canonical Refund payout lifecycle, Rush lint, API/database and web builds, Owner CMS browser E2E, trusted finance importer and backup/restore exercises, typecheck, and all Rush tests. PR #177 remains OPEN/DRAFT; `main` untouched.

### 9.170 — Admin Booking cancellation request review UI

- Added per-Booking cancellation request panel to `/dashboard/bookings`. It lists request scope/participant, request-received time, reason, status, and prior decision reason using the existing booking-scoped GET API.
- Admin with `booking.cancellation.review` can reject only `SUBMITTED`/`UNDER_REVIEW` requests with a required 8–240 character reason, fresh MFA step-up 300 seconds, CSRF, and Idempotency-Key. Backend remains the source of truth; rejection changes only the cancellation request and does not mutate Booking, participants, Departure capacity, PaymentObligation, or Refund.
- No APPROVE action or new cancellation-request creation UI is exposed. Approval remains fail-closed because no approved Owner/NUN decision yet defines cancellation scope and the Booking/participant/capacity/payment/refund lifecycle effects. No policy is inferred by the frontend.
- Updated D7 only; API contracts and backend are unchanged. CI #4865 succeeded on the documentation-recording HEAD `bd786e3ae3e201a021959667a24eed455cb352de`. Validation for this new UI slice is pending.

- **Validation update:** CI #4866 completed SUCCESS on exact Booking cancellation review UI SHA `d114182f007459d21654151679e14dcc2681187c`. Every workflow step passed, including migrations, all PostgreSQL behavior scripts, lint, API/web builds, Owner CMS browser E2E, Finance importer, encrypted backup/restore exercises, typecheck, and all Rush tests. No approval behavior was introduced.

### 9.171 — Serialize concurrent Midtrans webhook event idempotency

- Audit menemukan `SELECT ... FOR UPDATE` pada `idempotency_records` tidak mengunci key yang belum memiliki row; dua callback identik dapat sama-sama lolos lookup lalu berebut INSERT.
- `PaymentAttemptService.applyProviderStatus` sekarang mengambil transaction-scoped advisory lock `midtrans.notification:{eventReference}` dengan scalar integer result sebelum membaca idempotency row. Lock hanya menserialisasi event yang sama dan tidak mengubah aturan validasi/provider status.
- Added unit assertion for lock-before-lookup and PostgreSQL integration coverage for concurrent duplicate event delivery (one CREATED, one DUPLICATE), same-key payload conflict, and exactly one stored idempotency row.
- Updated D10 webhook acceptance criterion. Exact-head CI pending.

- **Validation update:** CI #4868 completed SUCCESS on exact webhook-idempotency implementation SHA `3aa58bf18c2e54f4168b1cb42367dbd7e4e86de4`. Every workflow step passed, including the new PaymentAttempt unit and PostgreSQL concurrency/idempotency coverage. The expected negative-case Finance importer/constraint errors in logs were handled by their tests; the workflow had zero failed steps.

### 9.172 — Booking reschedule PostgreSQL integration coverage

- Added a real PostgreSQL integration test for the existing participant-scoped reschedule flow. It creates a valid Booking/participant/source assignment/capacity cohort, records a WhatsApp request exactly 10 days before the source Departure (inside the normal window before the H-7 cutoff; the canonical rule has no H-14 lower bound), and executes the move to another Departure for the same Trip/package/Meeting Point. Source/target dates are relative to test runtime so the fixture remains valid.
- The test executes the same request concurrently with the same Idempotency-Key and verifies replay without duplicate assignment; source capacity/membership is released exactly once, target capacity/membership is reserved exactly once, participant remains ACTIVE, and request ends EXECUTED.
- Uses the real `CapacityAllocationService`; payment remaining-share lookup, AuditEvent, and Outbox are stubbed only because this test targets assignment/capacity transaction behavior. The response request reference is runtime-validated before use by the execute API.
- CI #4869 exposed two TypeScript errors because the idempotency replay snapshot makes the inferred request reference unknown; the test now explicitly validates that reference as a non-empty string. The same audit corrected the fixture from a hard-coded date to a rolling H-10 source Departure, preventing a false-positive/invalid-window test as the calendar advances. Exact-head CI pending.

### 9.173 — Fix reschedule source-to-target active assignment transition (2026-12-25)

- CI #4873 (run ID 51779691569) failed only in `booking-reschedule.postgres.integration.spec.ts`. PostgreSQL raised unique violation on `booking_participant_departure_assignments_active_participant_uq` while inserting the target ACTIVE assignment.
- Root cause: execution inserted the target ACTIVE assignment before releasing the source ACTIVE assignment. The database intentionally enforces exactly one ACTIVE departure assignment per participant; the same transition ordering also conflicted with the unique ACTIVE capacity-membership-per-participant index.
- Corrected the transaction order: release the source capacity membership and source assignment first, then insert the target assignment and join the target cohort. All operations remain in the same database transaction, so any target allocation/join failure rolls the source release back. The service now checks that the source assignment update actually changed one row.
- The existing PostgreSQL integration test exercises the full move and concurrent same-key replay, and asserts one released source assignment, one active target assignment, and matching source/target capacity membership/counters. The test fixture also creates a real PUBLISHED TravelProductRevision and valid published pointer; the database lifecycle constraints remain enabled.
- Audit of CI #4873 found no additional failing test suites or failed steps. PostgreSQL ERROR log entries for invalid IP, reconciliation over-allocation, and duplicate-key behavior came from intentional negative-case assertions. A separate restore-test cleanup emitted a role-drop error because an old restored database still owned objects; its workflow step did not fail, but this cleanup path remains a follow-up audit item and is not being misreported as green acceptance evidence.
- Fix commit: `fc1dbb493f3b4b4c9e49df648347d29a6f77a361`. Exact-head CI result is pending; do not treat earlier CI #4873 as validation of this fix.

### 9.174 — Make Backup/Restore CI cleanup fail visibly and remove owned databases first (2026-12-25)

- Audit lanjutan CI #4873 menemukan test cleanup menelan kegagalan `dropdb` (stderr/stdout dibuang dan exit code diabaikan), lalu tetap menjalankan `DROP ROLE`. Log PostgreSQL menunjukkan role test masih memiliki database hasil restore yang di-rename sebagai database lama; ini merupakan cleanup anomaly, bukan failed workflow step.
- Script `.github/scripts/test-backup-restore.sh` sekarang menggunakan `dropdb --force` untuk setiap database ber-prefix unik milik test, memeriksa bahwa tidak ada database sementara tersisa, dan hanya menghapus role setelah pemeriksaan itu berhasil. Error cleanup ditampilkan; bila skenario test sebenarnya sukses tetapi cleanup gagal, job kini ikut gagal. Bila skenario test sudah gagal, status gagal aslinya tetap dipertahankan sambil melaporkan cleanup failure.
- Workflow memakai PostgreSQL 18.7, sehingga opsi `dropdb --force` tersedia. Tidak ada perubahan pada runtime Backup/Restore produksi, privilege database, atau kebijakan restore.
- Script fix commit: `7c3a6f22f73995ef776344b8ea4bb93f13707a90`. Exact-head CI pending; perubahan belum tervalidasi oleh workflow.

### 9.175 — Align PostgreSQL reschedule guard with atomic source release (2026-12-25)

- CI #4875 (run ID `51781797283`, code SHA `af9bd886084e5963c6cf88383bf641ec6e41dbe7`) kembali gagal hanya pada `booking-reschedule.postgres.integration.spec.ts`: trigger `validate_reschedule_assignment_target` melempar P0001 saat target assignment dibuat. Finance importer conflict output pada log merupakan skenario negatif yang diharapkan, bukan failed suite.
- Root cause terkonfirmasi dari trigger dan service: perbaikan urutan yang benar harus melepaskan source membership dan source assignment sebelum target ACTIVE assignment dibuat agar partial unique index tidak dilanggar. Namun trigger lama masih mensyaratkan source assignment berstatus ACTIVE pada saat target dibuat, sehingga kontrak database bertentangan dengan urutan transaksi yang benar.
- Forward-only migration `20261225170000_reschedule_assignment_guard_source_release` memperbarui trigger agar target assignment hanya dapat dibuat jika source assignment sequence-1 sudah RELEASED dan exact source membership peserta pada request yang sama juga RELEASED. Validasi Booking CONFIRMED, request/target identity, Trip/package/Meeting Point, publication, booking window, dan persetujuan Admin exception tetap dipertahankan. Tidak ada unique constraint atau guard eligibility yang dilonggarkan.
- Migration commit: `5605ea6a2e3ec51d3c5a2781bcdea6cc0012d0cc`. Exact-head CI pending; belum ada klaim test lulus.

### 9.176 — Correct Backup/Restore CI cleanup ownership discovery (2026-12-25)

- Full failed-step review across CI #4870, #4872, #4873, #4875, and #4879 found one current failing step on exact PR HEAD d8903c28193b1ab9ad3726c9bee843dc6bcd9573: isolated PostgreSQL restore/rollback/finalization cleanup. Earlier failures were separately traced to reschedule integration TypeScript typing, active-assignment transition order, and the database trigger contract; those are already addressed in subsequent branch commits but still require exact-head validation.
- Confirmed cleanup root cause: restore runtime names the preserved database using targetDatabase.slice(0, 25) + '_old_' + suffix, so the old database name is not guaranteed to begin with the full original DB_NAME. The previous cleanup query searched by the full original database-name prefix and therefore missed a database still owned by the unique CI restore role.
- Updated .github/scripts/test-backup-restore.sh to enumerate and verify every database by pg_database.datdba matching the exact per-run role OID. This covers original, staging, renamed-old, and other test databases without relying on truncated/generated names; only databases owned by the isolated role are dropped. Role removal remains conditional on successful database cleanup.
- No production Backup/Restore runtime behavior, restore retention policy, application database ownership, or business policy was changed. The runtime intentionally retains previous database/media after sign-off pending an explicit retention/disposal decision; this audit does not authorize deleting production recovery data.
- CI #4879 had all steps through encrypted backup runtime, restore browser E2E, Finance importer, lint, API/database build, and web build successful. The restore cleanup step failed; typecheck and full Rush tests were skipped as a consequence, not validated. Exact-head CI for this cleanup fix is pending.

### 9.177 — Correct public checkout participant date-of-birth validation (2026-12-25)

- Full PR audit menemukan validator usia minimum peserta di frontend menggunakan regex dengan backslash ganda, sehingga tanggal DOB normal berformat `YYYY-MM-DD` selalu ditolak sebelum submit checkout.
- Ekstrak validasi ke helper murni `participant-age.ts`, perbaiki pola tanggal, dan tambahkan pemeriksaan kalender nyata agar tanggal seperti 31 Februari tidak dinormalisasi menjadi tanggal lain.
- Tambahkan Node test pada workspace web untuk usia tepat 17 tahun, peserta di bawah 17 tahun, format malformed, dan tanggal kalender yang tidak valid. Kebijakan usia minimum tidak diubah; validasi backend tetap menjadi otoritas.
- Exact-head CI untuk perubahan ini masih menunggu.

### 9.178 — Cross-module PR audit: frontend production mode and operational workspace coverage (2026-12-25)

- Confirmed frontend adapter selection is fail-open: `apps/web/src/lib/data-provider.ts` chooses localStorage-backed Mock repositories whenever `NEXT_PUBLIC_DATA_MODE !== 'api'`, including a production build with a missing/mistyped mode. CI explicitly supplies `NEXT_PUBLIC_DATA_MODE=api`, so the green CI does not prove production environment configuration is fail-closed. Remediation: add a production-mode guard and an explicit configuration check; do not allow demo/mock adapters in production.
- Confirmed Admin navigation is still a broad preview-era menu (including demo sections in non-API mode) and does not match the approved operational navigation baseline. The active route implementation is the dynamic `/dashboard/[section]`; D7 still contains older route families such as `/operations`, `/crew`, and `/finance/*`. Reconcile D7 and actual navigation against the approved Dashboard, Trips, Departures, Bookings, Participants, Permits, Manifest, Media Library, Pages & Content, and Settings structure.
- Confirmed the current API application module imports Booking, Scheduling, Catalog, CMS, Finance expense/reconciliation, Payment, CrewProfile/CrewRoster, and Backup modules, but no dedicated Participant workspace, Permit tracking, Departure Manifest, or TripExecution/Departure History module is wired in the root module. D5 contains a manifest read contract, while the current UI route list does not expose Participants/Permits/Manifest. Treat these as implementation gaps, not completed features; permit tracking must remain operational recordkeeping and must not block Departure because a permit is missing.
- Confirmed the current `/dashboard/team` path renders the CMS TeamMember directory manager, not CrewProfile/CrewRoster operations. Keep editorial TeamMemberProfile separate from operational CrewProfile and roster; the two must not be conflated in UI or permissions.
- This entry is a source/contract reconciliation finding. No new business policy is inferred; no permission or workflow was widened. Further API, schema, UI, and test coverage review is pending. Exact-head CI after the DOB validation fix is CI #4883 (run ID `51788786731`), currently in progress at the time of this entry.

### 9.179 — Fail closed when production web data mode is not configured (2026-12-25)

- Remediated the production fallback identified in 9.178: `getDataRepositories()` now rejects production execution unless `NEXT_PUBLIC_DATA_MODE=api`; localStorage-backed Mock repositories remain available only outside production.
- The Admin Dashboard layout independently rejects production mode without the API adapter, preventing preview/demo navigation and synthetic dashboard rows from appearing if the public build variable is omitted or misspelled.
- The production web build must set `NEXT_PUBLIC_DATA_MODE=api` at build time and configure `NEXT_PUBLIC_API_BASE_URL`; CI already supplies API mode for its web build. Exact-head CI pending.

### 9.180 — Revoke delegated Admin permissions when the ADMIN role is removed (2026-12-25)

- Confirmed authorization gap: `revokeRole()` deleted the `ADMIN` role assignment but left active `user_permission_grants`; `AuthService.authenticateSession()` previously loaded those grants without checking current ADMIN membership. A former Admin could therefore retain effective permissions, and a later ADMIN re-grant could reactivate stale grants.
- Fix: role revocation now atomically revokes all active per-user grants with Owner actor provenance and one AuditEvent per grant. Session permission resolution also requires current system ADMIN membership before applying per-user grants.
- Regression coverage: AuthService verifies the query's ADMIN membership boundary; PostgreSQL behavior test covers effective-permission loss and ensures a subsequent ADMIN re-grant does not reactivate old grants.
- This does not alter the approved Owner-only delegation policy; it closes stale authorization after role revocation. Exact-head CI pending.

### 9.181 — Participant communication, PII workspace, and operational module completeness (2026-12-25)

- Confirmed the outbox has one consumer: `IdentityEmailDeliveryWorker`, limited to invitation and password-reset email events. `OutboxService` enqueues Booking/Payment events, but no consumer for Booking confirmation/participant notification is registered in `AppModule`. D9 currently states WhatsApp coordination is manual and provider delivery is not enabled by default; do not invent a WhatsApp provider or silently imply automated delivery.
- Confirmed `BookingReadService` returns Booking-level data, Booker name, cohort counts, and participant count only. No participant PII read controller/workspace is wired in the current API/UI. The reschedule eligibility projection returns participant references/status, not participant WhatsApp numbers. This is insufficient to complete the agreed per-participant confirmation workflow without an explicitly authorized PII read surface.
- Confirmed D5 contains a Departure Manifest read contract requiring `operations.manifest.read` and `participant.pii.read`, but no manifest controller/module is present in the current API root. No standalone Participants or Permits UI/API module is wired. Schema has operational tables for TripExecution/checklists/DepartureHistory, but no corresponding runtime module/controller; schema presence is not a completed feature.
- Confirmed CrewProfile/CrewRoster backend modules exist, but current `/dashboard/team` renders CMS TeamMemberProfile management; operational CrewProfile/Roster UI is not wired.
- Confirmed the PR description and portions of D7 still describe route families and remaining work from earlier implementation stages; update after route/module inventory is finalized. Finance overview/report/export and broader operational workspaces also remain incomplete relative to the current D7/API contracts.
- Decisions required before implementation: (1) define the authorized Admin PII access/participant communication workflow and whether WhatsApp delivery remains manual for V1; no provider has been selected; (2) define the minimum Permit tracking record/scope (participant, Booking, or Departure) while preserving the approved rule that missing permit data never blocks Departure. Do not create a new Permit domain model or external WhatsApp integration until these decisions are confirmed.

### 9.182 — Production packaging and Hostinger/VPS deployment readiness (2026-12-25)

- Confirmed root `docker-compose.yml` is local-development-only and provisions PostgreSQL alone; it does not build or run the API, Next.js web app, or production worker process.
- No API or web Dockerfile, production Compose definition, production start/release script, or deployment-specific runbook is present in the repository at this audit point. Existing `apps/api/README` is absent; web README only states that deployment must use API data mode.
- The project is therefore not yet a one-ZIP-and-start production package for Hostinger VPS. Source can be transferred as one ZIP, but production dependencies/build, PostgreSQL provisioning, persistent media/backup volumes, secrets, migration ordering, API/web process supervision, health checks, reverse proxy/TLS, and rollback still need explicit production artifacts and rehearsal.
- Keep the user's preferred workflow: one source ZIP uploaded/extracted on VPS; do not require GitHub-connected production deployment. GitHub remains development/CI source only. No Hostinger plan or provider is assumed by this tracker entry.

### 9.183 — Restore live Booking and Homepage CMS navigation in API mode (2026-12-25)

- Confirmed `/dashboard/bookings` renders the real `BookingManagementView` in API mode, but its sidebar entry was still marked `demoOnly` and labeled "Booking demo"; it was therefore hidden from production Admin navigation. Changed it to "Bookings" and bound visibility to the actual `booking.read` permission.
- Confirmed `/dashboard/content` renders the live `CmsLandingPageEditor` but its sidebar entry was also marked `demoOnly`; changed it to use `cms.page.read` so authorized Owner/Admin accounts can reach the live HOME/ABOUT/CONTACT CMS editor in API mode.
- Renamed the CMS TeamMemberProfile menu from "Tim dan crew" to "Direktori Tim" to avoid conflating editorial TeamMemberProfile with operational CrewProfile/CrewRoster.
- These are navigation/permission wiring corrections only; no business workflow or role delegation policy changed. Exact-head CI pending.

### 9.184 — D7 route map reconciled with actual Next.js paths and approved navigation (2026-12-25)

- Replaced stale public paths `/trips`, `/trip/:slug`, `/booking/success`, `/booking/check`, and old PrivateTrip request paths with the actual Next.js routes `/packages`, `/packages/[slug]`, `/checkout`, `/check-order`, `/booking/[reference]`, and `/private-trip/request`.
- Clarified that `/private-trip/request` is a local-only WhatsApp message composer; it does not persist a PrivateTripRequest or create a Booking, preserving the agreed custom consultation-outside-system boundary.
- Reconciled D7 Admin routes to `/admin`, `/login`, `/invite`, `/dashboard`, and `/dashboard/[section]`. Recorded the approved top-level navigation and the current implementation gaps for Participants, Permits, Manifest, operational CrewRoster, and full Finance UI.
- This is documentation reconciliation against the approved V1 information architecture and current route tree; no new business rule or external provider was selected.

### 9.185 — Checkout and failed PaymentAttempt retention cleanup gap (2026-12-25)

- Confirmed `CheckoutContextService` enforces sliding/absolute expiry during access and capacity queries can ignore expired contexts, but no scheduled cleanup worker is registered in `BookingModule`/root `AppModule`.
- Confirmed the runtime worker inventory contains Payment H-3 forfeiture, identity email, and media workers, but no cleanup worker for abandoned checkout contexts or terminal failed/expired PaymentAttempt records. Therefore the approved 7-day cleanup target is not currently enforced as a background retention lifecycle.
- Do not delete confirmed Booking, successful PaymentAttempt, PaymentTransaction, PaymentObligation, Refund, PaymentException, AuditEvent, or unresolved provider outcomes. Any cleanup must be narrowly scoped and auditable, and must not release capacity for paid/active participants.
- Decision needed before implementing destructive cleanup: should the 7-day policy hard-delete only expired unconverted checkout contexts and terminal failed/expired attempts, or should PII be anonymized while minimal technical/audit records remain? Also confirm whether an unpaid unconfirmed Booking created from a checkout context is included in the same 7-day purge scope. No retention cleanup code has been added pending this scope confirmation.

### 9.186 — H-3 forfeiture must retain the reserved Departure slot (2026-12-25) — SUPERSEDED BY 9.190

- Confirmed policy violation: `PaymentH3ForfeitureWorker` marked a participant FORFEITED, changed their active Departure assignment to RELEASED, and called `CapacityAllocationService.releaseParticipantMembership()`. For GROUP capacity it also released the group unit when the forfeited participant was the last cohort member. This automatically freed/redistributed capacity, contrary to the approved rule that H-3 forfeiture does not release or transfer a slot without an explicit operational policy.
- Corrected the worker to change only the participant lifecycle status to FORFEITED. The active assignment, capacity membership, allocation, and Departure capacity counter remain reserved. The worker records `capacityRetained=true` and `releasedCapacityUnits=0` in Outbox/Audit metadata.
- Removed the now-unneeded CapacityAllocationService/SchedulingModule dependency from PaymentModule and replaced the unit tests that previously asserted auto-release with regression assertions for retained PARTICIPANT and GROUP capacity.
- No automatic transfer/release path is introduced. A later manual release operation requires an explicit Owner-approved workflow and audit trail. Exact-head CI pending.

### 9.187 — Align D2/D9/D10 H-3 capacity policy with the approved no-auto-release rule (2026-12-25) — SUPERSEDED BY 9.190

- Cross-document audit found a contradiction: D6 SystemArchitecture already stated capacity release is not automatically triggered by DP forfeiture, while D2 §12.2.9 and D9 §7.5 incorrectly instructed the worker to release participant/group capacity after H-3 forfeiture.
- Reconciled D2, D9, and D10 to the approved rule: participant becomes FORFEITED and is excluded from manifest/collectible balance, but the active Departure assignment, capacity membership, allocation, and Departure capacity counter remain reserved. No automatic sale, transfer, or capacity release occurs.
- This is distinct from verified provider expiry for an unconfirmed initial checkout, where the temporary capacity hold may be released under the provider-expiry workflow.
- Code and worker regression tests were updated in 9.186. No new manual release workflow was added; any future release/re-sale action requires a separate documented and audited Owner/NUN decision.

### 9.188 — Clarify FORFEITED capacity membership semantics in D3/D4 (2026-12-25) — SUPERSEDED BY 9.190

- Added the approved distinction to D3/D4: participant eligibility/manifest/collectible balance becomes terminal at FORFEITED, while the active assignment and capacity membership remain reserved. Active membership is a capacity hold, not proof that a participant remains eligible to attend.
- This prevents future migration, query, and reschedule work from treating a FORFEITED participant's active capacity membership as an orphan or automatically releasing it.

### 9.189 — OWNER DECISION RESOLVED: H-3 forfeiture capacity release policy conflict (2026-12-25)

- The conflict described in this historical entry was resolved by Owner in the 2026-12-25 discussion and superseded by 9.190. Final policy: each participant FORFEITED after the H-3 23:59 WIB cutoff releases exactly one slot back to the original Departure; this is per participant, not per Booking/group.
- H-3 is the final normal payment day. Existing DP participants may settle through H-3 23:59 Asia/Jakarta; forfeiture processing starts H-2 00:00 after provider status and ambiguous attempts are reconciled. New bookings from H-7 through H-3 must pay FULL; normal booking/payment closes at H-2 00:00.
- Admin-configured capacity is a maximum slot count only. No minimum participant threshold, automatic departure decision, or automatic cancellation/abort is part of V1. Owner/NUN decides whether and with how many participants a Departure proceeds.
- See 9.190 for the final Owner decision and current implementation/validation status. PR #177 remains Draft; main untouched; no merge.

### 9.190 — Owner decisions: H-7 warning, H-3 payment cutoff, per-participant slot return, and Departure authority (2026-12-25)

- Owner confirmed H-3 is the final normal payment day, not immediate forfeiture at the start of H-3. From H-7, participants with DP and outstanding balance receive a warning and Admin communicates the deadline; participants may settle any time before cutoff.
- More than H-7 before Departure, new Booking may choose DP 50% or FULL 100%. From H-7 through H-3 inclusive, new Booking must pay FULL 100%; DP is unavailable. Existing DP participants remain eligible to settle through H-3 23:59 Asia/Jakarta. Payment must be verified by that cutoff. From H-2 00:00 Asia/Jakarta, normal payment and booking window are closed.
- Starting H-2 00:00, an unpaid participant is processed as FORFEITED after provider status and ambiguous attempts are reconciled. A verified provider receipt after cutoff is LATE_SUCCESS/PaymentException and does not reactivate the participant automatically.
- Owner confirmed capacity is returned per participant, not deferred until an entire Booking/group is forfeited. Each FORFEITED participant releases exactly one slot back to the original Departure; other participants in the same Booking remain allocated. The returned slot is visible in Departure availability but does not reopen booking after H-3.
- Admin-configured Departure capacity is a maximum slot count, not a minimum departure threshold or promise to depart. There is no minimum-participant configuration, no system decision whether a trip departs, and no automatic cancellation/abort based on participant count. Owner/NUN alone decides whether to depart and how many participants are sufficient.
- Refund policy remains unchanged: Asia/Jakarta calendar days; H-14+ 100%, H-13..H-7 50%, H-6..H-0 0% of participant net paid share. H-3 forfeiture creates no automatic refund; refund policy and forfeiture are distinct.
- D2/D3/D4/D6/D9/D10 telah diperbarui. Worker kini memanggil Scheduling untuk melepas satu slot peserta, service checkout/reschedule menyimpan deadline H-2 00.00 WIB, checkout API menolak DP mulai H-7 dan booking mulai H-2, serta UI checkout menyembunyikan DP pada H-7..H-3 dan menutup pilihan setelah cutoff. Helper kalender Jakarta dan unit test batas H-7/H-3 ditambahkan; migrasi forward-only membackfill deadline assignment aktif. Perubahan capacity_unit Private Trip ke PARTICIPANT telah diterapkan pada service Admin. H-7 warning pada workspace Admin belum diimplementasikan; guard database terhadap GROUP untuk Departure baru masih berupa guard pada service API (schema masih mempertahankan enum GROUP untuk kompatibilitas legacy); regression/integration coverage aktual dan exact-head CI masih perlu diverifikasi. PR #177 tetap Draft; main tidak disentuh; tidak ada merge.

### 9.191 — Implement H-3 cutoff, per-participant capacity release, and V1 capacity semantics (2026-12-25)

- PaymentH3ForfeitureWorker now calls Scheduling's CapacityAllocationService.releaseParticipantMembership after participant status changes. Scheduling atomically releases the matching participant assignment and membership, decrements exactly one participant capacity unit, and updates the allocation status/counter; failure to release exactly one unit aborts the transaction. Worker unit coverage asserts per-participant release, and Scheduling unit coverage asserts assignment/membership/counter behavior.
- Added payment-deadline.ts with Asia/Jakarta calendar-day evaluation and an H-3 payment cutoff represented as H-2 00:00 WIB. Booking creation and reschedule use that deadline; booking creation rejects DP for H-7 through H-3 and rejects normal booking from H-2. Checkout-context creation enforces the same H-3 cutoff and participant-based capacity. Public Departure list filters out departures inside H-3.
- Private Trip V1 Departure capacity is now configured and reserved per participant, same as Open Trip. GROUP remains in the schema/service type only for legacy compatibility; new V1 Departure create/update paths reject it.
- Added Jakarta deadline unit tests and forward-only migration 20261225180000_h3_payment_deadline_jakarta_cutoff to backfill active participant assignment deadlines from each assigned Departure's Jakarta calendar date.
- Public checkout UI automatically selects FULL and hides DP from H-7 through H-3, displays the full-payment notice, and blocks normal checkout after H-3. Admin workspace H-7 follow-up indicator is still a confirmed implementation gap; no automated WhatsApp delivery/provider is assumed.
- D2/D3/D4/D6/D9/D10 now record the Owner policy: H-7 warning; DP/FULL allowed only before H-7; FULL only H-7..H-3; H-3 23:59 WIB final payment cutoff; H-2 00:00 WIB forfeiture processing; exactly one slot returned per FORFEITED participant; no booking reopening after cutoff; no minimum participant threshold or automatic departure decision.
- CI #4946 (run ID 51805191407) on SHA 4c338b46f7109576f1f233d6e84c09831f8e02b1 was cancelled by subsequent commits before substantive validation. No CI run was returned for the newer branch head at this entry. Exact-head CI, PostgreSQL migration/integration/concurrency, and full regression validation remain pending. PR #177 remains Draft; main untouched; no merge.

### 9.192 — Align API and frontend contracts with the finalized payment window (2026-12-25)

- D5 APIContracts now specifies the time-dependent payment plan: more than H-7 permits DP/FULL; H-7 through H-3 requires FULL for new Booking; normal Booking is closed from H-2 00:00 Asia/Jakarta. Existing DP participants may settle through H-3 23:59; authenticated provider settlement timestamps, not callback arrival time, determine whether receipt was timely. H-3 forfeiture returns one participant slot; participant cancellation remains a separate Admin-authorized capacity decision.
- D7 FrontendSpecification now matches the public checkout UI: DP is shown only while more than H-7 remains; H-7..H-3 shows FULL only; H-2 onward blocks normal booking/payment. Backend remains authoritative if the date window changes before submit.
- Canonical docs now updated for this decision: D2 BusinessRules, D3 DomainModel, D4 DatabaseSchema, D5 APIContracts, D6 SystemArchitecture, D7 FrontendSpecification, D9 RuntimeOperations, D10 TestingAndRelease, plus this tracker. D1 and D8 do not need policy changes for this decision.
- Admin H-7 reminder workspace, database-level guard against new GROUP capacity (the API services currently reject it; schema enum remains for legacy compatibility), and exact-head CI/PostgreSQL integration validation remain outstanding. PR #177 remains Draft; main untouched; no merge.

### 9.326 — Remediate exact-head CI failures in reschedule, capacity tests, and public Departure fixtures (2026-12-26)

- CI #4954 (run ID 51805501725) on prior head `b60016c4f68ff2b48ff920de7342497a3a97c2f5` passed dependency installation, Prisma/schema/migration assertions, all database behavior scripts, lint, API/database build, web build, backup/restore browser E2E, backup runtime/restore rehearsal, and typecheck. The test stage failed in five tests plus a teardown deadlock.
- Reschedule root cause: `CapacityAllocationService.releaseParticipantMembership()` already atomically releases the source assignment, capacity membership, cohort allocation and Departure counter. `BookingRescheduleService.executeRequest()` then issued a second UPDATE against the already-RELEASED source assignment and incorrectly treated the empty RETURNING result as a conflict. Removed the duplicate UPDATE; the encompassing transaction still rolls back the source release if target assignment/cohort creation fails.
- Reschedule concurrency integration test now awaits both concurrent requests with `Promise.allSettled()` before assertions/teardown. This prevents `afterAll` from racing an outstanding transaction when one request rejects; it does not suppress either request's failure.
- Corrected stale CapacityAllocationService unit-test query-count expectations to match the actual five-query PARTICIPANT cohort creation path and six-query GROUP membership-release path. No service behavior was changed for these expectation-only failures.
- Public Departure PostgreSQL fixture now starts ten days ahead (ends eleven days ahead), outside the approved H-3 public booking cutoff; the list-filter date range was shifted to include that fixture. The public service's H-3 guard remains unchanged.
- Corrected the H-3 forfeiture completion AuditEvent reason, which still claimed the assignment/capacity membership remained reserved despite the approved behavior releasing exactly one participant capacity unit to the original Departure.
- Changes committed directly to the existing remediation branch. Exact-head CI #51832296776 on commit `512b5ffd7ce504dde63a5e1a9e184a7e01cf1a3d` completed successfully: all 59 workflow steps passed, including PostgreSQL migrations/schema assertions, database behavior/concurrency scripts, lint, API/database build, web build, Owner CMS backup/restore browser E2E, Finance reconciliation import, encrypted backup runtime, isolated PostgreSQL restore/rollback/finalization, typecheck, and all Rush tests. PR #177 remains OPEN/DRAFT; `main` untouched; no merge. Separate production/staging operational rehearsal remains required.

### 9.327 — Add permission-scoped Admin H-7 participant payment reminder workspace (2026-12-26)

- Added `participant.pii.read` as a dedicated permission. The migration deliberately creates no role-wide ADMIN grant; Owner must explicitly grant it per Admin account. The existing MFA-protected Owner bypass remains unchanged.
- Added `GET /admin/payment-reminders/h3`. It returns only confirmed Bookings on the DP plan, active participants with an active Departure assignment and active capacity membership, and Departures in PUBLISHED state. The reminder window uses Asia/Jakarta calendar dates H-7 through H-3, derived from the stored exclusive H-2 00:00 WIB deadline.
- Outstanding amounts are calculated from the existing participant-level payment allocation ledger. Participants with no remaining balance are excluded. Participant names and phone numbers are fetched only after the service has identified a positive outstanding participant share.
- Each participant PII row returned is recorded as an AuditEvent (`PARTICIPANT_PII_REMINDER_LIST_READ`). Audit metadata includes only the operational purpose and Booking/Departure references; it never includes participant names or phone numbers. The endpoint uses private no-store response headers.
- Added the Admin “Pengingat Pelunasan” workspace. It displays the remaining amount and the actual final deadline H-3 23:59 WIB, and opens a prefilled WhatsApp chat for the Admin to review and send manually. No WhatsApp provider or automatic message delivery is assumed. The workspace reiterates H-2 00:00 WIB forfeiture and the no-reactivation/no-post-forfeiture-payment rule.
- Added unit coverage for positive remaining balances, exclusion of fully paid participants, per-participant PII read auditing, and non-disclosure of contact details in audit metadata. Added a PostgreSQL behavior script asserting the new permission is never role-wide and requires an explicit per-user grant.
- Added an explicit CI step to execute `participant_pii_read_permission_behavior.sql`; the behavior script is not left as an unreferenced test artifact. The workflow change triggers a fresh exact-head CI run.
- CI #4970 (run ID `51837690273`) correctly exposed a stale variable name in the new SQL behavior fixture (`admin_role_id` instead of `v_admin_role_id`); corrected the fixture. Exact-code-head CI #4971 (run ID `51837939274`) on `b9313a7730cd6818a3b2c1a144b05176bb9cf339` completed successfully with all 62 steps passing, including Prisma migrations, the new per-user permission behavior script, lint, API/web builds, typecheck, and all Rush tests. A subsequent tracker-only commit still requires its own exact-head CI confirmation.
- The first exact-code-head CI exposed a fixture-only stale variable, fixed before subsequent validation. A later tracker-only CI run #4972 (run ID `51838338902`) exposed an order-dependent assertion in the existing reschedule concurrency test: test IDs are random UUIDs, while the query sorts capacity memberships by Departure UUID, but the assertion expected source then target order. Changed the assertion to require exactly two memberships and compare the expected RELEASED/ACTIVE pairs without assuming UUID order; it still fails if either status or membership is wrong.
- Exact-head CI #4973 (run ID `51838841632`) on `bf1300aaf7f693ceee5ba8658e886d74e90bb052` completed successfully with all 62 workflow steps passing, including the new permission behavior script, reschedule concurrency test, API/web builds, typecheck, and all Rush tests. A subsequent tracker-only commit still requires its own exact-head CI confirmation. PR #177 remains OPEN/DRAFT; `main` untouched; no merge.

### 9.328 — Owner menyetujui WhatsApp Automation opsional dan Participants workspace; sinkronisasi kontrak D1–D10 (2026-12-26)

- Owner menyetujui modul WhatsApp Automation opsional: default OFF; booking/payment tidak bergantung pada provider; ketika aktif, template transaksional mencakup konfirmasi pembayaran per peserta, reminder H-7/H-3 untuk saldo yang masih ada, pemberitahuan H-2 setelah status FORFEITED final, dan informasi keberangkatan yang disetujui. Setiap peserta menerima pesan ke nomor masing-masing; nomor sama dideduplikasi dengan batas disclosure yang ketat; Booker menerima ringkasan tanpa kode peserta lain. Manual Admin fallback tetap tersedia.
- Owner menyetujui pendekatan Cloud API langsung + backend NUN sendiri, tanpa BSP sebagai dependency. Backend memiliki scheduler, outbox/queue, provider adapter, webhook, retry/idempotency, template state, delivery history, audit, dan kontrol biaya; Meta hanya menjadi jalur resmi pengiriman.
- Koreksi penting arsitektur onboarding: NUN adalah satu instalasi untuk satu bisnis sendiri, bukan SaaS/Tech Provider yang meng-onboard bisnis pelanggan. V1 tidak memakai Embedded Signup. Pengembang memprovisikan aplikasi Meta, nomor bisnis, dan System User access token melalui secret store/environment; Owner tidak diminta mencari/menempel token di CMS. Embedded Signup baru relevan jika kelak NUN menjadi Tech Provider/Solution Partner untuk onboarding bisnis lain, dengan persyaratan App Review/Advanced Access.
- Owner menyetujui Participants workspace dengan permission terpisah: `participant.read` untuk data operasional minimum dan `participant.pii.read` untuk nama/kontak sesuai purpose/scope. NIK/full identity, alamat lengkap, emergency contact, dan data sensitif lain tidak otomatis terbuka melalui workspace umum; permission identitas penuh tetap terpisah. Tidak ada perubahan keputusan no-customer-login/no-public participant portal.
- Dokumen kanonis D1–D10 diselaraskan untuk kebutuhan, aturan bisnis, kepemilikan domain, schema/security boundary, API, arsitektur, CMS UX, runtime secret handling, dan acceptance. Credential provider tidak disimpan di database, CMS, AuditEvent, Outbox payload, atau log. Default OFF dan OFF tidak boleh menahan event untuk dikirim sebagai blast setelah ON kembali.
- Belum ada provider production credential, Meta App, nomor bisnis, atau template approved yang dikonfigurasi. Dokumentasi/kontrak tidak menyatakan integrasi sudah aktif. Implementasi backend/frontend, migrasi tambahan jika diperlukan, test PostgreSQL/browser/provider sandbox, dan exact-head CI masih menjadi pekerjaan berikutnya.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; `main` tidak disentuh dan tidak ada merge.

### 9.329 — Implement read-only Participants workspace with separated PII permission (2026-12-26)

- Added `participant.read` as a dedicated per-user permission; migration removes any role-wide ADMIN mapping. Added a PostgreSQL behavior script and explicit CI step to verify that Admin access requires an Owner-issued user grant.
- Added `GET /admin/participants` in BookingModule. It lists only participants belonging to Bookings with a verified `confirmed_at`, supports bounded search/filter/pagination, and reads the latest participant Departure assignment without creating a second participant master.
- Operational response contains participant reference/status, Booking reference, latest Departure, participant-scoped remaining balance and payment status. It does not expose identity number, address, emergency contact, health notes, or full identity.
- Name and phone are fetched only when the authenticated Owner (with MFA) or Admin with explicit `participant.pii.read` grant requests the workspace. Each returned PII row produces a purpose-bound AuditEvent; audit metadata excludes the name and phone. Response is private/no-store.
- Added the initial `/dashboard/participants` UI and navigation entry. It shows operational data to `participant.read` users and reveals name/contact only when the backend confirms PII permission. It has clear loading/empty/error states and pagination.
- Added unit tests for non-PII response isolation, participant remaining balance projection, PII permission gating, and PII audit redaction.
- This is a read-only workspace increment. Participant data editing, NIK/full identity, registered address, emergency contact, health notes, permit tracking, and Manifest remain separate scoped work; no customer login or public participant portal is introduced.
- CI #4986 (run ID `51847829728`) on the pre-fix head failed only at API lint with a parser error in the newly added SQL query array (missing comma). Fixed the syntax in `participant-read.service.ts`; exact-head CI #4987 (run ID `51848067853`) on commit `c92804292d4d5051ae79d0577138af32b9204643` completed successfully. PostgreSQL migration and per-user permission behavior script, lint, API/database build, web build, typecheck, and all Rush tests passed. PR #177 remains OPEN/DRAFT; `main` untouched; no merge.

### 9.330 — Fondasi client Meta WhatsApp Cloud API (2026-12-26)

- Menambahkan modul backend `WhatsAppModule` dan `WhatsAppCloudApiClient` sebagai adapter transport awal untuk membaca profil nomor bisnis dan mengirim template message melalui Graph API.
- Versi Graph API wajib berasal dari `WHATSAPP_API_VERSION` yang dikonfigurasi deployment; token dan Phone Number ID hanya dibaca dari environment/server secret. Tidak ada endpoint CMS yang mengembalikan credential.
- Client hanya mengirim template message (bukan free-form message), memvalidasi nomor E.164, nama template dan bahasa, memberi timeout, serta membatasi error provider ke HTTP status/kode error yang aman. Provider response body, access token, dan nomor penerima tidak dimasukkan ke log atau exception.
- Menambahkan unit test untuk profil nomor bisnis, bentuk request template, validasi input, konfigurasi tidak lengkap, dan redaksi error provider.
- Tahap ini hanya fondasi transport; belum ada scheduler, dispatcher Outbox, delivery persistence, webhook, pengaturan Owner, template approval sync, maupun pengiriman produksi. Otomasi tetap OFF dan belum bisa mengirim pesan sampai tahapan tersebut selesai dan secret/nomor/template Meta dikonfigurasi.
- CI exact-head untuk implementasi ini belum terkonfirmasi pada saat pencatatan; hasil validasi akan dicatat setelah workflow selesai. CI #4988 pada head dokumentasi sebelumnya lulus seluruh 62 langkah. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.331 — Verifikasi keamanan webhook WhatsApp (2026-12-26)

- Menambahkan `WhatsAppWebhookSecurity` untuk memverifikasi challenge subscription menggunakan `WHATSAPP_VERIFY_TOKEN` dan signature `X-Hub-Signature-256` menggunakan HMAC-SHA256 atas raw request body serta perbandingan constant-time.
- Verifier gagal tertutup bila secret/token tidak tersedia, signature salah format, body kosong, atau body melebihi 1 MiB. Tidak ada payload, token, maupun signature yang ditulis ke log.
- Unit test mencakup challenge valid/tidak valid, signature tepat dan body yang telah berubah, konfigurasi secret hilang, signature malformed, dan batas ukuran body.
- Belum ada route webhook yang dipublikasikan: integrasi route menunggu konfigurasi raw-body parser, pengecualian origin policy yang spesifik, serta penyimpanan status delivery idempotent. Verifier ini tidak boleh dianggap sebagai webhook aktif.
- CI exact-head belum terkonfirmasi. Otomasi WhatsApp tetap OFF; belum ada pengiriman produksi. PR #177 tetap OPEN/DRAFT, `main` tidak disentuh dan tidak ada merge.

### 9.332 — Persiapan raw-body dan origin boundary webhook provider (2026-12-26)

- Nest API mengaktifkan `rawBody: true` agar verifier WhatsApp dapat memeriksa HMAC terhadap byte request asli, bukan hasil serialisasi ulang JSON.
- Origin policy sekarang memiliki pengecualian provider webhook yang sangat spesifik: hanya POST `/api/v1/public/payments/midtrans/notifications` dan POST `/api/v1/public/whatsapp/webhook`. Route WhatsApp belum dibuat; pengecualian ini tidak membuka route lain atau metode GET.
- Unit test memastikan route provider WhatsApp hanya dikecualikan pada path dan metode POST yang persis.
- Route WhatsApp tetap belum aktif sampai controller mengikat raw body, verifier HMAC, payload validation, dan penyimpanan status delivery secara idempotent.
- CI exact-head belum terkonfirmasi untuk rangkaian commit WhatsApp 9.330–9.332; status check pada SHA terakhir sebelumnya kosong. Periksa workflow PR sebelum menganggap perubahan lolos. Otomasi tetap OFF; PR #177 tetap OPEN/DRAFT dan `main` tidak disentuh.

### 9.333 — Proteksi nomor penerima WhatsApp sebelum delivery persistence (2026-12-26)

- Menambahkan `WHATSAPP_RECIPIENT` sebagai purpose terpisah pada enkripsi AES-256-GCM PII peserta yang sudah ada. Associated data mengikat ciphertext ke purpose sehingga ciphertext nomor WhatsApp tidak dapat diperlakukan sebagai NIK/alamat.
- Menambahkan `WhatsAppRecipientProtectionService`: validasi E.164, enkripsi recipient, keyed HMAC-SHA256 untuk lookup/deduplikasi stabil, masking nomor, dan dekripsi hanya untuk kebutuhan pengiriman.
- Lookup HMAC memakai secret terpisah `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` (base64 32 byte); tidak menggunakan nomor mentah sebagai kunci deduplikasi. `.env.example` hanya memuat nama variabel kosong.
- Unit test mencakup ciphertext tidak mengandung nomor mentah, hash stabil, masking, round-trip dekripsi, purpose separation, invalid E.164, serta secret HMAC hilang/salah ukuran.
- Proteksi ini belum dihubungkan ke `NotificationDelivery` atau worker. Sebelum delivery persistence diaktifkan, schema/migrasi berikutnya harus menyimpan ciphertext + keyed lookup hash + masked display saja; jangan menulis `recipient`/`recipient_normalized` plaintext ke delivery atau Outbox payload.
- CI #4994 (run ID `51849332787`) pada head `ee144d13e62d36ea10851eec3fe65557125d2297` selesai SUCCESS; validasi Prisma, migrasi PostgreSQL, lint, API/database build, web build, typecheck, dan seluruh test Rush lulus. CI untuk increment 9.333 menunggu workflow baru.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; `main` tidak disentuh dan tidak ada merge.

### 9.334 — Sakelar otomatisasi WhatsApp terpisah dari koneksi Meta (2026-12-26)

- CI #5000 (run ID `51852788549`) pada head `4a13a6eabadd180eb4d32c8feb6c92fdf59b9205` juga dibatalkan setelah pembaruan berikutnya masuk; head terbaru untuk validasi berikutnya adalah `b56c3104762b71f941e3448b2acd5b0f43492053`.
- Perbaikan pasca-review: registrasi provider Nest module dirapikan dan test default mengisolasi environment secret. Head increment 9.334 saat ini `4a13a6eabadd180eb4d32c8feb6c92fdf59b9205`; CI #4999 pada head lebih awal `0a68724d4edec0e7232942b71ff8899398fa10c5` dibatalkan ketika commit berikutnya masuk, sehingga hasilnya tidak mewakili head saat ini. CI exact-head menunggu workflow berikutnya.

- Menambahkan endpoint Owner-only `GET /api/v1/admin/whatsapp/settings` dan `PUT /api/v1/admin/whatsapp/settings/automation`.
- Nilai `whatsapp.automation.enabled` disimpan pada `app_settings`; bila belum ada, otomatisasi dibaca OFF. Status konfigurasi Cloud API dibaca terpisah dari environment secret dan tidak pernah mengembalikan token/secret.
- Toggle ON/OFF tidak mengubah credential, phone number ID, webhook configuration, atau koneksi Meta. ON ditolak bila konfigurasi Cloud API dasar belum tersedia. Route membutuhkan session Owner dengan MFA; perubahan juga dilindungi CSRF dan dicatat sebagai AuditEvent.
- UI contract didokumentasikan: OFF menghentikan pekerjaan otomatis baru tanpa memutus koneksi; saat ON kembali hanya kejadian baru yang boleh dijadwalkan, tidak ada replay massal pengingat lama.
- Implementasi UI CMS dan enforcement pada scheduler/Outbox worker belum selesai; sakelar API ini belum dengan sendirinya menghentikan worker sampai gating worker ditambahkan.
- CI #4998 (run ID `51849933398`) pada head `01f13c02bfae6bca9eeb525014a0e66879386984` selesai SUCCESS. Increment 9.334 memerlukan CI baru.
- PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.335 — Batas penyimpanan terenkripsi nomor penerima WhatsApp (2026-12-26)

- Memeriksa model aktual NotificationDelivery: sebelumnya semua channel menyimpan recipient dan recipient_normalized sebagai teks biasa. Pola generik tersebut tidak aman untuk nomor peserta WhatsApp.
- Menambahkan migration forward-only 20261226130000_whatsapp_recipient_encryption: dua kolom plaintext dibuat nullable; ditambahkan recipient_ciphertext, recipient_lookup_hash, dan recipient_masked; CHECK constraint mewajibkan WhatsApp menyimpan ciphertext + HMAC SHA-256 64 karakter + nomor masked serta melarang kedua kolom plaintext. Channel non-WhatsApp tetap menggunakan kolom penerima lama.
- Menambahkan partial unique index untuk idempotensi WhatsApp berdasarkan (outbox_message_id, recipient_lookup_hash, channel) tanpa menyimpan nomor mentah. UNIQUE lama atas recipient_normalized tetap tersedia untuk channel lain.
- Migration sengaja gagal tertutup bila sudah ada baris WHATSAPP legacy: tidak menghapus atau membiarkan plaintext lama secara diam-diam. Jika data seperti itu ditemukan pada lingkungan yang sudah berjalan, diperlukan backfill aplikasi memakai key PII dan HMAC yang benar sebelum migration dijalankan.
- Prisma schema dan D4 DatabaseSchema.md diselaraskan. WhatsAppRecipientProtectionService sudah menyediakan enkripsi/dekripsi, masking, dan keyed lookup hash, tetapi belum ada repository delivery yang mengikat hasil proteksi tersebut ke operasi tulis database; worker/pengiriman tetap belum aktif.
- Menambahkan PostgreSQL behavior test untuk menolak nomor WhatsApp plaintext, menolak hash/ciphertext yang tidak lengkap, menerima bentuk encrypted storage, menolak duplikasi HMAC untuk event yang sama, dan memastikan channel EMAIL tetap memakai kontrak penerima lama. CI menjalankan test ini setelah schema catalog assertions.
- CI #5002 (run ID 51852862121) pada head sebelumnya 988fc3efe8638b36db6ffdbae7da7c4f40c5cdbc SUCCESS. Migration, Prisma validation/generate, PostgreSQL behavior assertion, lint/build/typecheck/test untuk perubahan baru ini masih menunggu exact-head CI.
- PR #177 tetap OPEN/DRAFT pada branch remediation/audit-findings-2026-12-20; main tidak disentuh dan tidak ada merge.

### 9.336 — Repository delivery WhatsApp memakai recipient protection (2026-12-26)

- Menambahkan WhatsAppDeliveryPersistence yang menerima transaction client dari pemanggil agar insert Outbox dan delivery dapat dilakukan dalam transaksi database yang sama.
- createPending hanya menerima E.164, mengenkripsi nomor, membuat HMAC lookup, dan menyimpan ciphertext/hash/masked; parameter SQL tidak berisi nomor mentah dan kolom recipient/recipient_normalized selalu NULL untuk channel WHATSAPP.
- Idempotensi memakai partial unique index database dan lookup ulang ID delivery yang sudah ada bila event/penerima yang sama di-enqueue ulang.
- revealForActiveLease hanya mengambil ciphertext untuk delivery WHATSAPP berstatus PROCESSING ketika Outbox masih PROCESSING, pemilik lease cocok, dan lease belum kedaluwarsa. Nomor baru didekripsi setelah kondisi tersebut lolos.
- Menambahkan unit test untuk redaksi plaintext pada parameter SQL, idempotensi, lease aktif/kedaluwarsa, dan validasi input. Service terdaftar/terekspor melalui WhatsAppModule; belum ada scheduler atau worker WhatsApp yang memanggilnya.
- CI #5014 (run ID `51853846492`) pada exact head `4f9926084654a3e4e34ac87fc90be3a42fefa812` selesai SUCCESS. Seluruh 59 langkah utama lulus, termasuk migration PostgreSQL, encrypted WhatsApp recipient storage behavior, lint, API/database build, web build, Owner CMS backup/restore browser E2E, encrypted backup/restore runtime, typecheck, dan seluruh test Rush. Tidak ada failed step.
- PR #177 tetap OPEN/DRAFT; main tidak disentuh dan tidak ada merge.

### 9.337 — Enkripsi nomor kontak utama peserta pada sumber Booking (2026-12-26)

- Audit alur sumber menemukan `booking_participants.phone` masih disimpan plaintext walaupun `notification_deliveries` WhatsApp sudah terenkripsi. Admin Participants workspace dan daftar pengingat pelunasan juga membaca kolom plaintext tersebut.
- Menambahkan migration forward-only `20261226140000_booking_participant_phone_encryption` yang menolak deployment bila ada nomor peserta historis yang belum di-backfill, menambahkan ciphertext AES-GCM, keyed HMAC lookup, masked display, CHECK anti-plaintext, dan index lookup. Kolom legacy tetap ada nullable untuk kompatibilitas; tidak ada backfill/dekripsi otomatis dalam SQL.
- Checkout baru mengenkripsi nomor peserta sebelum insert dan menyimpan `phone = NULL`. Admin PII workspace dan daftar pengingat hanya mengembalikan nomor setelah dekripsi melalui recipient-protection service; audit PII existing tetap dipertahankan.
- Nomor Booker dan nomor kontak darurat tidak diubah dalam increment ini. Tidak ada WhatsApp scheduler/worker atau pengiriman otomatis yang diaktifkan.
- CI exact-head masih menunggu. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.338 — Pemulihan invariant alamat peserta setelah enkripsi nomor telepon (2026-12-26)

- Audit CI #5019 (run ID `51856542517`, head `9e801caa675207ed81b1c7ee5cb96327b89199ca`) menemukan migrasi 9.337 mengganti `booking_participants_v1_required_fields_ck` tetapi tidak mempertahankan cabang wajib-alamat untuk intake versi 1 dan cabang opsional untuk versi 2. PostgreSQL schema catalog assertion gagal sebelum test berikutnya berjalan; migrasi PostgreSQL sendiri berhasil.
- Menambahkan migration forward-only `20261226150000_restore_participant_address_check` untuk memulihkan constraint lengkap: V1 tetap wajib memiliki alamat terenkripsi; V2 boleh kosong atau memiliki ciphertext valid, sementara kewajiban per-Trip tetap diperiksa oleh deferred guard berdasarkan snapshot Booking immutable.
- Menambahkan PostgreSQL behavior test: V1 tanpa alamat harus ditolak dan V2 tanpa alamat tetap diterima. CI menjalankan test setelah encrypted participant phone storage test.
- CI #5019 bukan hasil validasi perubahan 9.337 yang berhasil; langkah sesudah schema catalog assertion berstatus SKIPPED. Exact-head CI untuk perbaikan ini menunggu.
- Tidak ada perubahan pada aturan bisnis NUN, tidak ada backfill plaintext otomatis, dan tidak ada worker/pengiriman WhatsApp yang diaktifkan. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.339 — Izinkan versi intake peserta V2 pada constraint versi (2026-12-26)

- CI #5022 (run ID `51858483865`, head `6558e09fa6b0812acc9d3bbc1e4d494bd95e1340`) melewati Prisma validation, seluruh migration, schema catalog, WhatsApp encrypted recipient storage, dan participant phone encrypted storage. Test address-version gagal karena constraint terpisah `booking_participants_intake_schema_version_ck` masih membatasi versi intake dan menolak nilai 2 sebelum CHECK alamat versi dijalankan.
- Menambahkan migration forward-only `20261226151000_allow_participant_intake_v2` yang mempertahankan versi legacy 0 dan versi 1 serta secara eksplisit mengizinkan versi 2. Semantik alamat V1 wajib dan V2 opsional tetap dijaga oleh `booking_participants_v1_required_fields_ck`; kewajiban per-Trip tetap dijaga oleh deferred guard dari snapshot Booking immutable.
- Test `participant_address_version_behavior.sql` tetap memverifikasi V1 tanpa alamat ditolak dan V2 tanpa alamat diterima. CI exact-head setelah migration ini menunggu.
- CI #5022 gagal hanya pada test address-version tersebut; langkah sesudahnya berstatus SKIPPED. Tidak ada worker atau pengiriman WhatsApp yang diaktifkan. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh.

### 9.340 — Worker delivery template WhatsApp dengan lease dan maintenance drain (2026-12-26)

- CI #5024 (run ID `51860585981`) selesai SUCCESS pada exact head sebelumnya `dc61ee57173ce8d3926c97b56e7ce30b218ce7a4`. Seluruh 61 langkah utama lulus, termasuk PostgreSQL migration/schema assertions, seluruh behavior SQL, lint, build API/database dan web, Owner CMS backup/restore browser E2E, encrypted backup/restore runtime, typecheck, dan seluruh test Rush.
- Menambahkan `WhatsAppDeliveryWorker` untuk mengambil Outbox WhatsApp dengan `FOR UPDATE SKIP LOCKED`, lease 45 detik, batch terbatas, status delivery konsisten, attempt log, exponential retry, dan dead-letter setelah batas percobaan.
- Worker hanya memproses event template WhatsApp yang dikenal. Nomor penerima dibuka melalui `revealForActiveLease`, sehingga dekripsi tetap mensyaratkan delivery dan Outbox berstatus PROCESSING dengan lease milik worker yang belum kedaluwarsa. Tidak ada nomor mentah di log.
- Event otomatis diperiksa terhadap `whatsapp.automation.enabled` sebelum proses dan tepat sebelum request provider. Saat otomatisasi OFF, pesan otomatis yang masih PENDING/RETRY_WAIT dibatalkan pada delivery dan Outbox ditandai selesai secara terminal; status Outbox memakai nilai yang diizinkan constraint database. Pesan manual tidak ikut dibatalkan oleh toggle.
- Worker terdaftar pada `WhatsAppModule` dan ikut pause/drain/resume RuntimeWorkloadCoordinator saat backup/restore.
- Batas increment: scheduler H-7/H-3, pemetaan event forfeiture H-2, jalur enqueue transaksi untuk pesan otomatis/manual, webhook status provider, serta test worker khusus masih belum selesai. Worker ini tidak mengaktifkan pengiriman karena tidak ada scheduler/enqueue aktif dan otomatisasi tetap OFF secara default. Nama template Meta belum dianggap tersedia/approved.
- CI #5024 hanya memvalidasi exact head sebelum increment ini; perubahan worker baru memerlukan CI berikutnya dan belum boleh dianggap lulus sampai hasilnya selesai.
- PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.341 — Perbaikan kontrak optional template dan test worker WhatsApp (2026-12-26)

- CI #5026 (run ID `51862253220`, head sebelum koreksi worker) berhasil melewati Prisma validation/generate, seluruh migration PostgreSQL 18.7, schema catalog, seluruh behavior SQL, dan lint. Build API gagal dengan dua TypeScript error pada `whatsapp-delivery.worker.ts`: `exactOptionalPropertyTypes` melarang properti `bodyParameters: undefined` ketika tipe mendefinisikan properti optional sebagai array jika hadir.
- Memperbaiki pembentukan envelope dan pemanggilan Cloud API dengan conditional spread: properti `bodyParameters` hanya disertakan bila payload benar-benar memilikinya. Tidak melonggarkan strict TypeScript atau mengubah kontrak provider.
- Menambahkan unit test worker untuk pembatalan pesan otomatis ketika toggle OFF, isolasi pesan manual dari toggle, pengungkapan nomor hanya melalui lease, serta pengiriman template tanpa body parameters opsional.
- Log PostgreSQL pada job yang sama juga memuat error guard rekonsiliasi “exceeds net canonical source amount” dari behavior test concurrency; step SQL terkait tetap SUCCESS karena error tersebut merupakan assertion negatif yang diharapkan, bukan penyebab CI gagal.
- Exact-head CI setelah perbaikan dan penambahan test wajib dijalankan; belum ada klaim build/typecheck/test lulus.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; `main` tidak disentuh dan tidak ada merge.

### 9.342 — CI #5031 lulus dan webhook status WhatsApp (2026-12-26)

- CI #5031 (run ID `51862733583`) pada perbaikan worker WhatsApp SUCCESS; seluruh 65 langkah berhasil, termasuk Prisma validation/generate, migration dan schema catalog PostgreSQL 18.7, seluruh SQL behavior assertions, lint, build API/database, build web, browser E2E backup/restore, typecheck, dan seluruh test Rush.
- Menambahkan endpoint provider callback `GET/POST /api/v1/public/whatsapp/webhook`. GET challenge memakai constant-time verify token; POST memverifikasi HMAC-SHA256 terhadap raw body sebelum memproses payload.
- Callback status hanya diproses bila `phone_number_id` cocok dengan sender yang dikonfigurasi. Status `delivered/read` memperbarui delivery menjadi DELIVERED; status `failed` menandai delivery FAILED dan menyimpan kode error provider yang aman pada Outbox. Status `sent`, payload malformed, sender asing, dan referensi pesan yang tidak dikenal diabaikan secara idempotent.
- Tidak menyimpan payload mentah, nomor penerima, token, atau deskripsi error provider. Endpoint memakai pengecualian Origin yang sudah ada secara exact untuk `POST /api/v1/public/whatsapp/webhook`; autentikasi tetap wajib melalui HMAC.
- Ditambahkan unit tests untuk delivered/read, sender asing, sent, provider failure, redaksi detail provider, dan konfigurasi sender yang tidak tersedia.
- Callback tidak mengaktifkan pengiriman, tidak mengubah toggle automation, dan belum membuktikan Meta webhook produksi terdaftar. Kredensial, template Meta yang disetujui, scheduler H-7/H-3, serta pemetaan event FORFEITED ke notifikasi tetap menjadi pekerjaan berikutnya.
- Exact-head CI untuk implementasi webhook ini wajib dijalankan; belum ada klaim kelulusan atas commit webhook.

### 9.343 — Perbaikan strict TypeScript pada webhook WhatsApp (2026-12-26)

- Audit CI #5034 (run ID `51864089650`, head `f1d970c674332b16ff2ddeb1ddeadbd0f0195966`) menemukan satu kegagalan: build API menolak akses langsung `rows[0].outbox_message_id` karena strict indexed access menganggap elemen pertama dapat bernilai `undefined`.
- Migration PostgreSQL, schema catalog, seluruh SQL behavior assertions, dan lint pada run tersebut lulus. Build API berhenti sebelum build web, browser E2E, typecheck, dan test Rush; langkah-langkah yang dilewati tidak dianggap lulus.
- Mengubah pembacaan hasil query webhook menjadi optional access dan hanya memperbarui Outbox bila ID benar-benar tersedia. Callback gagal yang tidak lagi memiliki delivery row kini dihitung sebagai ignored, tanpa mengirim parameter undefined ke query lanjutan.
- Menambahkan unit test untuk kondisi callback gagal tanpa delivery row. Error guard rekonsiliasi yang terlihat pada log server merupakan assertion negatif yang diharapkan dari test konkurensi Finance; langkah test SQL tersebut berstatus SUCCESS dan bukan penyebab CI #5034.
- Perubahan kode dan test sudah didorong ke branch remediation. Exact-head CI setelah perbaikan masih menunggu; belum ada klaim build/typecheck/test lulus.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; `main` tidak disentuh dan tidak ada merge.

### 9.344 — Koreksi fixture pengujian webhook lintas nomor WhatsApp (2026-12-26)

- CI #5037 (run ID `51864400813`, head `3fdb862bd06de783802a799487f8454838c71db7`) telah melewati migration/schema assertions, seluruh SQL behavior checks, lint, build API/web, browser E2E, backup/restore, dan typecheck. Satu-satunya kegagalan adalah unit test `whatsapp-webhook.service.spec.ts`.
- Akar masalah ada pada fixture test, bukan logika filter sender: empat status sebelumnya ditempatkan dalam satu objek `value`, sehingga semuanya secara benar mewarisi `metadata.phone_number_id` yang sama. Test keliru menganggap satu status di dalam objek tersebut berasal dari nomor lain.
- Fixture diperbaiki menjadi dua callback `changes` terpisah: tiga status dari nomor yang dikonfigurasi (delivered, read, sent), dan satu status dari nomor berbeda. Ekspektasi dua update dan dua ignored kini sesuai struktur callback Meta.
- Tidak ada perubahan pada perilaku produksi webhook. Test no-delivery-row dari bagian 9.343 tetap dipertahankan.
- Perbaikan fixture sudah didorong pada commit `ff7f5f7fa75542baf270ff2c57892eac9ca53d34`; CI exact-head baru masih berjalan/menunggu hasil.
- Log PostgreSQL yang memuat unique/check constraint errors adalah bagian dari negative assertions pada SQL behavior suite; seluruh langkah SQL terkait berstatus SUCCESS. Bukan penyebab kegagalan CI.
- PR #177 tetap OPEN/DRAFT, branch remediation yang sama; `main` tidak disentuh dan tidak ada merge.

### 9.344 — Koreksi mock callback asing pada unit test webhook WhatsApp (2026-12-26)

- CI #5037 (run ID `51864400813`, head `3fdb862`) luluskan migration PostgreSQL 18.7, schema catalog, seluruh SQL behavior assertions, lint, build API/database, build web, Owner CMS browser E2E, backup/restore runtime, dan typecheck. Satu-satunya kegagalan adalah satu unit test webhook pada tahap `rush test`.
- Penyebabnya bukan perilaku produksi: mock `$executeRawUnsafe` mengembalikan `1` untuk setiap provider reference, termasuk ID pesan asing yang tidak ada pada database. Karena itu test memodelkan baris asing seolah-olah ditemukan dan mengharapkan hasil yang bertentangan dengan mock-nya sendiri.
- Mengubah mock agar reference asing `wamid.foreign-01` mengembalikan jumlah baris `0`, sedangkan dua reference yang dikenal mengembalikan `1`. Assertion tetap mengharapkan hanya dua update dan dua callback diabaikan; aturan service produksi tidak dilonggarkan.
- Log PostgreSQL dari test Finance, audit, dan constraint lain berisi pelanggaran yang memang dipicu oleh negative assertions; seluruh step SQL terkait berstatus SUCCESS. Tidak ditemukan kegagalan kedua pada job CI #5037.
- Perbaikan mock telah dikomit; exact-head CI berikutnya wajib memvalidasi ulang keseluruhan pipeline. Belum mengklaim CI berhasil.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; `main` tidak disentuh dan tidak ada merge.

### 9.344 — CI #5041 lulus dan koreksi mock callback webhook (2026-12-26)

- CI #5041 (run ID `51866682681`) selesai SUCCESS pada exact head `72b30789ba5a58fcb675e33b5abc28b3237961b4`. Seluruh 61 langkah lulus: Prisma validation/generate, migration PostgreSQL 18.7, schema catalog, seluruh SQL behavior assertions, lint, build API/database, build web, Owner CMS browser E2E, Finance importer, encrypted backup/restore runtime, typecheck, dan seluruh test Rush.
- Penyebab kegagalan CI #5037 adalah mock unit test yang mengembalikan satu baris untuk semua provider message ID, termasuk ID asing. Mock diperbaiki agar ID asing menghasilkan nol baris; aturan service produksi tidak dilonggarkan.
- CI #5041 membuktikan koreksi tersebut lulus pada seluruh pipeline. Ini tidak berarti Meta Cloud API telah dikonfigurasi atau pesan produksi telah dikirim.
- PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.345 — Pemetaan event FORFEITED aktual ke antrean notifikasi WhatsApp (2026-12-26)

- Menghubungkan event Outbox `booking.participant.forfeited.v1` yang sudah dibuat secara transaksional oleh PaymentH3ForfeitureWorker setelah perubahan status peserta benar-benar berhasil menjadi `FORFEITED`.
- WhatsAppDeliveryWorker kini dapat mengklaim event tersebut. Sebelum membuat notifikasi, worker memeriksa sakelar otomatisasi, memverifikasi peserta masih `FORFEITED`, dan membuka nomor telepon terenkripsi hanya selama lease Outbox sumber masih dimiliki worker dan belum kedaluwarsa.
- Bila konfigurasi tersedia, worker membuat event template otomatis dan NotificationDelivery terenkripsi dalam transaksi yang sama dengan penyelesaian event forfeiture sumber. Deduplication key stabil per peserta mencegah pembuatan antrean notifikasi ganda.
- Bila otomatisasi OFF, template belum dikonfigurasi, atau nomor terenkripsi tidak tersedia, event sumber diselesaikan secara terminal dengan kode aman; tidak ada pesan yang ditahan untuk dikirim massal saat toggle kelak dinyalakan. Pesan otomatis yang sudah terbuat tetap melewati pemeriksaan toggle pada worker pengiriman.
- Nama template dan language code dibaca dari `WHATSAPP_FORFEITURE_TEMPLATE_NAME` dan `WHATSAPP_FORFEITURE_TEMPLATE_LANGUAGE_CODE`. Keduanya kosong secara default pada `.env.example` dan hanya boleh diisi setelah template statis tanpa body parameter disetujui untuk sender NUN. Tidak ada nama template atau persetujuan Meta yang diasumsikan.
- Menambahkan test untuk enqueue setelah event forfeiture, isolasi saat automation OFF, konfigurasi template kosong, serta pembukaan nomor peserta hanya di bawah lease aktif dan status FORFEITED.
- Belum mencakup scheduler pengingat H-7/H-3, template pesan pelunasan, kredensial Meta, atau verifikasi webhook produksi. Tidak ada pengiriman produksi yang diaktifkan.
- Exact-head CI untuk increment ini wajib dijalankan sebelum dinyatakan selesai.
- PR #177 tetap OPEN/DRAFT pada branch `remediation/audit-findings-2026-12-20`; `main` tidak disentuh dan tidak ada merge.

### 9.346 — Owner workspace pengaturan otomatisasi WhatsApp (2026-12-26)

- Audit menemukan kontrak D7 untuk `Settings → WhatsApp Integration` dan endpoint Owner-only sudah tersedia, tetapi route Settings API mode masih menampilkan preview generik; Owner belum memiliki UI untuk melihat kesiapan konfigurasi atau mengubah sakelar otomatisasi.
- Menambahkan `WhatsAppSettingsView` pada `/dashboard/settings` dalam API mode. UI membaca `GET /admin/whatsapp/settings`, menampilkan status konfigurasi tanpa secret, dan mengubah `PUT /admin/whatsapp/settings/automation` dengan CSRF yang dikelola API client.
- UI membatasi tindakan kepada Owner dengan MFA; backend tetap otoritatif melalui SessionAuthGuard dan OwnerOnlyGuard. Status ON/OFF hanya berubah setelah server mengonfirmasi. UI menjelaskan bahwa sakelar tidak memutus koneksi dan pesan manual tidak terpengaruh.
- UI tidak mengklaim koneksi provider telah diuji: API saat ini hanya memeriksa kelengkapan konfigurasi server. Nomor pengirim, uji koneksi/pesan, dan alur pergantian nomor dengan verifikasi Meta tetap menjadi gap yang harus diselesaikan sebelum integrasi dianggap siap operasional.
- Scheduler pengingat H-7/H-3, template pelunasan yang disetujui Meta, kredensial produksi, dan validasi end-to-end dengan provider masih belum tersedia. Otomatisasi tetap OFF secara default; tidak ada klaim pesan produksi terkirim.
- Perubahan ini memerlukan exact-head CI untuk lint, build web/API, typecheck, dan test. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.347 — Public CMS pages fail closed saat sumber konten tidak tersedia (2026-12-26)

- Audit frontend menemukan halaman HOME, ABOUT, dan CONTACT menangkap seluruh error API dan tetap merender copy/assets bundel. Akibatnya gangguan backend, kegagalan jaringan, atau halaman CMS yang belum terbit dapat terlihat seperti konten publik berhasil dimuat, sementara Owner tidak lagi mengendalikan sumber kebenaran yang ditampilkan.
- Menghapus fallback catch-all pada ketiga route. Halaman sekarang hanya merender setelah berhasil membaca revision CMS terbit; template yang tidak sesuai masuk `notFound`, sedangkan kegagalan backend diteruskan ke penanganan error Next.js. FAQ sebelumnya sudah mengikuti pola fail-closed.
- Fallback field-level tetap dipakai hanya untuk field opsional yang tidak diisi pada revision CMS yang berhasil dibaca; tidak ada fallback saat request CMS gagal.
- Ini perubahan perilaku publik yang perlu diverifikasi pada staging: pastikan starter HOME/ABOUT/CONTACT sudah diprovisikan dan diterbitkan sebelum go-live. Tidak ada perubahan kontrak bisnis atau schema.
- Frontend automated coverage masih terbatas pada test Node murni dan satu browser E2E Owner Backup/Restore; public page/browser journeys belum memiliki E2E.
- Exact-head CI wajib memvalidasi build web, lint, typecheck, dan seluruh test. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.348 — Perbaiki test WhatsApp persistence, MFA step-up Owner, dan sinkronisasi Runtime (2026-12-26)

- CI #5052 (`51921716314`) gagal pada `whatsapp-delivery.persistence.spec.ts`: dua `it()` untuk reveal recipient forfeiture secara tidak sengaja berada di dalam callback `afterEach`, sehingga Vitest melaporkan `Calling the test function inside another test function is not allowed`. Dipindahkan ke suite `describe`; `afterEach` kini hanya memulihkan environment.
- Audit D8 menemukan endpoint perubahan WhatsApp automation hanya memeriksa Owner + MFA aktif, belum memerlukan fresh MFA step-up sebagaimana permission/security contract. PUT sekarang memakai `StepUpGuard` dan `RequireStepUp(300)`; Owner UI meminta kode autentikator dan memanggil `verifyStepUp` sebelum menyimpan. GET tetap Owner-only tanpa step-up.
- Sinkronisasi D9: RuntimeOperations sebelumnya masih menyatakan pengingat H-7 manual-only dan koordinasi WhatsApp tidak otomatis. Dokumen sekarang menjelaskan scope Automation opsional/default OFF, pengingat H-7/H-3 bila konfigurasi/template siap, manual fallback, dan tidak ada backlog blast saat ON kembali.
- Menambahkan `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` pada panduan secret provisioning D9. Key Base64 32-byte ini wajib untuk penyimpanan kontak peserta bahkan saat automation OFF; bukan credential Meta atau key enkripsi PII.
- Exact-head CI #5052 lulus sampai build web, browser backup/restore, restore runtime, dan typecheck; hanya test step gagal karena struktur test di atas. Commit perbaikan harus diuji ulang secara penuh sebelum dinyatakan lulus.

### 9.349 — Audit lintas modul, frontend, dan sinkronisasi kontrak (2026-12-26)

Audit dilakukan terhadap `AppModule`, controller/service runtime, route dan view frontend aktif, D1–D10, serta status CI exact head. Status fondasi di bawah berarti kode runtime telah tersedia, bukan klaim bahwa acceptance UAT/produksi telah selesai.

**Fondasi backend yang sudah nyata di branch:** Identity/Session/MFA/RBAC per akun dan AuditEvent; CMS Page/SiteConfiguration/Navigation/FAQ/Gallery/Media serta TeamMemberProfile; Catalog/Destination/TravelProduct/Pricing/Itinerary revision; Scheduling/Departure/Capacity/Meeting Point; Booking checkout/create/read, participant PII protection, Midtrans PaymentAttempt/webhook, H-3 forfeiture, participant reschedule, cancellation request/review rejection, Refund calculation/decision/payout, Expense/FinanceAdjustment/Reconciliation, CrewProfile/CrewRoster, Backup/Restore, dan WhatsApp Cloud transport/webhook/encrypted delivery persistence.

**Gap implementasi terverifikasi yang masih terbuka:**

1. **Operations:** `AppModule` belum mendaftarkan Permit tracking, Departure Manifest, TripExecution/checklist, atau Departure History controller/module. CrewProfile dan CrewRoster backend sudah terdaftar, tetapi tidak ada UI operasional yang memakainya; `/dashboard/team` adalah CMS TeamMemberProfile dan tidak boleh dipakai sebagai pengganti roster kru. `DepartureManagementView` saat ini hanya mengelola konfigurasi Meeting Point/itinerary.
2. **Finance:** runtime menyediakan Expense read/create/void, FinanceAdjustment, dan Reconciliation/import. Belum ditemukan Finance overview/report endpoint, report export job/worker/download authorization, atau attachment lifecycle; kategori Expense baru dibaca, belum memiliki CRUD UI/API lengkap. Menu Keuangan saat ini bukan laporan keuangan final.
3. **WhatsApp:** worker hanya memproses `WHATSAPP_AUTOMATIC_TEMPLATE_V1`, `WHATSAPP_MANUAL_TEMPLATE_V1`, dan event forfeiture `booking.participant.forfeited.v1`. Event `BOOKING_CONFIRMED` memang dibuat oleh PaymentAttemptService tetapi belum diproses untuk konfirmasi per peserta; scheduler pengingat H-7/H-3 dan informasi keberangkatan belum ada. UI Settings yang baru tersedia baru membaca kesiapan konfigurasi dan mengubah toggle; belum menampilkan nomor pengirim, template approval summary, tombol uji koneksi/pesan, atau panduan ganti nomor. D5 APIContracts menargetkan `/admin/notifications/whatsapp/status`, `/automation`, dan `/test`, sedangkan runtime saat ini memakai `/admin/whatsapp/settings`; kontrak status juga mengharapkan masked business number/template summary, dan PUT mengharapkan idempotency/expectedUpdatedAt yang belum tersedia. Jangan menganggap integrasi siap produksi.
4. **Retention:** target cleanup 7 hari untuk checkout tak terkonversi dan failed/expired PaymentAttempt belum dijalankan worker terjadwal. Scope hard-delete/anonymize dan cakupan Booking unpaid belum diputuskan; tidak menambahkan penghapusan destruktif tanpa keputusan itu.
5. **Frontend/navigation:** menu Admin aktif masih berupa daftar preview/fitur yang lebih luas dan belum cocok dengan struktur yang disepakati (Dashboard, Trips, Departures, Bookings, Participants, Permits, Manifest, Media Library, Pages & Content, Settings). UI Permit/Manifest/CrewRoster dan Finance reporting belum tersedia. Frontend automated test hanya satu Node test pada `apps/web`; browser E2E yang ada berfokus pada Owner Backup/Restore, belum mencakup public checkout/payment, Booking/reschedule/refund, Participant, atau workflow operasional.
6. **Deployment/release:** sesuai audit packaging sebelumnya (§9.182), belum tersedia paket produksi API+web/worker, Dockerfile/Compose produksi, atau runbook ZIP deployment + rollback yang telah direhearsal untuk target VPS/Hostinger. CI restore test bukan pengganti staging/VPS restore drill.
7. **Data migration/secrets:** migration enkripsi nomor peserta sengaja fail-closed jika masih ada plaintext legacy phone; deployment dengan data lama memerlukan keyed backfill sebelum migration. `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` Base64 32-byte wajib untuk checkout baru walau Automation OFF. Tidak ada backfill otomatis atau klaim Meta credential/template produksi tersedia.
8. **Policy boundaries:** approval cancellation penuh tetap tidak tersedia sampai lifecycle dan dampak kapasitas/obligation/refund disetujui; Permit tidak boleh memblokir Departure hanya karena data permit belum lengkap. Tidak ada customer login/portal, attendance, atau public participant mutation route.

**Perbaikan yang dilakukan selama audit ini:** Owner WhatsApp settings UI ditambahkan; perubahan toggle sekarang mensyaratkan fresh MFA step-up 300 detik; test persistence yang sebelumnya salah menempatkan `it()` di dalam `afterEach` telah diperbaiki; HOME/ABOUT/CONTACT tidak lagi menyamarkan kegagalan CMS dengan copy bundel; D2/D7/D9 disinkronkan terhadap cakupan WhatsApp opsional dan default OFF.

**Urutan remediasi berikutnya:** (1) selesaikan kontrak/settings WhatsApp dan handler konfirmasi + scheduler reminder setelah template Meta siap; (2) bangun Permit/Manifest dan integrasi CrewRoster/TripExecution secara terpisah dari CMS TeamMemberProfile; (3) Finance reporting/export; (4) retention worker setelah scope 7 hari dipastikan; (5) konsolidasi navigasi dan frontend E2E public/Admin; (6) paket deployment VPS/Hostinger dan restore drill staging. Setiap slice wajib mencakup backend, frontend, test, dan update tracker.

- CI #5054 run `51922206040` pada head `e8f00915fdf95bc7d1df1950b80580742553650d` SUCCESS; seluruh 61 step lulus termasuk PostgreSQL migrations/schema behavior, lint, API/web build, backup/restore browser/runtime, typecheck, dan Rush tests. Perubahan dokumentasi audit ini memerlukan exact-head CI baru.
- PR #177 tetap OPEN/DRAFT; `main` tidak disentuh dan tidak ada merge.

### 9.350 — Pemeriksaan ulang branch, quality gate lokal, dan bukti frontend (2026-12-26)

**Gerbang Git sebelum audit:** branch aktif `remediation/audit-findings-2026-12-20`; working tree bersih sebelum validasi; HEAD `1ddcad9f67828b901e2928cd43bdebbd7d7019fe` (`docs: reconcile WhatsApp scope and record cross-module audit gaps`). `git fetch origin remediation/audit-findings-2026-12-20` mengembalikan SHA yang sama; divergence `0/0`. Tidak ada perubahan ke `main`, merge, push, atau operasi destruktif. `gh pr view 177` mengembalikan HTTP 401 karena sesi GitHub CLI tidak terautentikasi, sehingga status OPEN/DRAFT dan head PR melalui API tidak dapat diklaim ulang pada sesi ini.

**Audit lintas repository:** inventory lokal mencakup aplikasi API dan web, package database, 10 dokumen induk D1–D10, migration PostgreSQL forward-only, SQL schema/behavior/concurrency assertions, unit/integration suites, dan satu workflow CI. `AppModule` mendaftarkan Identity, CMS, Catalog, Scheduling, Booking/Payment, Finance sumber, CrewProfile/CrewRoster, Backup, dan WhatsApp; Permit, Departure Manifest, TripExecution/checklist, serta Departure History belum memiliki runtime module/controller. Temuan domain, Finance, WhatsApp, retention, deployment, migrasi PII, dan batas kebijakan pada §9.349 tetap terbuka.

**Temuan frontend yang dikonfirmasi:**

- `FE-01` — **Medium**, Dashboard/Admin navigation. `apps/web/src/app/(dashboard)/dashboard/layout.tsx` masih menampilkan 22 item navigasi (termasuk menu demo) dan menggunakan tombol Menu serta panel navigasi mobile. D7 `FrontendSpecification.md` §13.5.1 melarang hamburger/drawer mobile; D7 §13 mencatat target sepuluh area navigasi V1 dan menyatakan route belum dikonsolidasikan. Dampak: pola mobile bertentangan dengan spesifikasi dan Admin melihat menu yang tidak mengikuti urutan kerja yang disepakati. Rekomendasi: konsolidasikan menu pada vertical slice UI yang menjaga akses ke subworkflow aktif, lalu buat navigasi mobile datar tanpa drawer; jangan menjadikan Permit/Manifest sebagai workflow aktif sebelum backend tersedia. **Status: confirmed, belum diremediasi.** Belum ada regression test UI untuk perilaku navigasi mobile.
- `FE-02` — **Low**, Dashboard summary. `dashboard/page.tsx` membaca Trip dan Destination melalui repository API publik pada API mode, tetapi menampilkan detail “API katalog belum tersedia” untuk kedua hitungan. Akar masalahnya adalah copy statis yang tidak membedakan data publik terbit dari workspace source/admin. Dampak: Owner mendapat status yang bertentangan dengan data yang sedang dirender. Copy kini menyebut Trip/destinasi yang sudah tampil publik dan profil tim yang sudah dipublikasikan; label preview tetap menyatakan SAMPLE. **Status: implemented; regression tests ditambahkan pada `dashboard-summary.test.ts`.**

**Validasi yang benar-benar dijalankan:**

- `rush.cmd lint` — SUCCESS untuk API, web, dan database.
- `rush.cmd build` pertama — API/database SUCCESS; web gagal prerender `/login` saat inherited `NODE_ENV=26` (nilai non-standar yang tidak digunakan CI).
- Build web ulang dengan `NODE_ENV=production`, `NEXT_PUBLIC_DATA_MODE=api`, dan `NEXT_PUBLIC_API_BASE_URL=http://localhost:4180/api/v1` — SUCCESS; semua route dikompilasi dan halaman statis dihasilkan. Jadi kegagalan pertama terisolasi ke environment lokal, bukan defect `/login`.
- `rush.cmd typecheck` dengan `NODE_ENV=production` — SUCCESS untuk ketiga project.
- Web tests setelah FE-02: **5 passed, 0 failed**, termasuk dua assertion baru pada `dashboard-summary.test.ts`.
- Format check repository-wide gagal pada **649 file**; package web melaporkan **137 file**. Dua file baru FE-02 lulus pemeriksaan Prettier terarah. Tidak dilakukan reformat massal atas file baseline.
- `rush.cmd test` dengan `NODE_ENV=production` — 668 tests lulus, 61 skip; PostgreSQL suites gagal karena tidak ada server pada port 5433. Satu assertion CSRF menerima 401 karena fixture memakai nama cookie development sementara test dijalankan sebagai production; saat test dijalankan pada `NODE_ENV=test`, assertion tersebut tidak muncul. Tiga kegagalan test yang tersisa berada di suite PostgreSQL/concurrency yang juga tidak dapat tersambung ke DB.
- PostgreSQL integration, migration, schema catalog, dan browser E2E **belum terverifikasi pada sesi ini**. Docker daemon dan `psql` tidak tersedia; koneksi integration test ke `localhost:5433` ditolak. Exact-head CI untuk `1ddcad9f` juga belum dapat dibaca karena akses GitHub CLI 401.

**Status:** linted, built (dengan environment CI yang sesuai), typechecked, dan 668 unit/integration tests lulus lokal; bukan PostgreSQL-tested, browser-tested pada sesi ini, CI-verified pada exact head, deployment-verified, atau production-verified. Tidak ada migration atau data lokal yang diubah. Risiko rilis dan gap operasional §9.349 tetap berlaku.

### 9.351 — Workspace CrewRoster pada detail Departure (2026-12-26)

**Dependency dan root cause:** backend `CrewRosterController`/`CrewRosterService` dan `CrewProfilesController` sudah terdaftar di `AppModule`; D8/D5 sudah menetapkan permission dan kontrak. Frontend Departure hanya membuka konfigurasi Meeting Point sehingga Owner/Admin tidak dapat mengelola roster dari workspace. Tidak diperlukan API atau migration baru.

**Temuan dan remediasi:**

- `OPS-CR-01` — **Medium**, Operations/CrewRoster. `DepartureManagementView` kini membuka panel Roster kru pada detail Departure, dengan list, tambah, ubah peran/catatan, hapus berkonfirmasi, empty/loading/error/success states, refresh, dan filter UI berdasarkan `operations.crew.roster.read`, `operations.crew.roster.manage`, `crew.read`, serta `crew.manage`. Mutasi memakai endpoint existing, `Idempotency-Key`, dan `expectedVersion`; backend tetap menjadi otoritas duplicate, active CrewProfile, optimistic concurrency, dan AuditEvent. **Status: implemented.**
- Bila belum ada CrewProfile aktif, Owner/Admin yang memiliki izin baca dan manage dapat membuat CrewProfile operasional dasar dari panel, lalu roster-kan kru tersebut. Form tidak meminta atau menampilkan private phone; read/list frontend hanya memakai field yang diizinkan.
- `fetchAllActiveCrewProfiles` mengambil seluruh halaman endpoint (100 per halaman) agar pilihan kru tidak berhenti pada halaman pertama. Regression tests mengunci pagination dan memastikan tipe data picker tidak memuat private phone.
- Browser E2E existing diperluas untuk create CrewProfile, add roster, optimistic update peran/catatan, confirm delete, dan memastikan UI tanpa `operations.crew.roster.read` tidak memanggil endpoint roster. Script tetap memakai API test double; ini memverifikasi interaksi browser terhadap kontrak, bukan integration test backend.

**Batas yang masih terbuka:** UI update/deactivate CrewProfile belum dibuat; panel hanya membuat profil dasar dan mengelola roster. Nomor privat tidak ditangani oleh increment ini. Permit, Manifest, TripExecution/checklist, CrewRoster confirmation/attendance, dan handoff otomatis tetap di luar kontrak V1 yang disetujui.

**Validasi increment:**

- `apps/web` official test script: **7 passed, 0 failed**.
- `CrewRosterService` backend unit test: **10 passed, 0 failed**.
- `rush.cmd lint`: **3/3 projects SUCCESS**.
- Production web build pada API mode: **SUCCESS**.
- `rush.cmd typecheck`: **3/3 projects SUCCESS**.
- Prettier targeted pada tiga file baru CrewRoster: **SUCCESS**; format check repository-wide tetap gagal pada baseline ratusan file seperti dicatat §9.350. Tidak ada reformat massal.
- `node --check .github/scripts/test-system-backup-browser.mjs`: **SUCCESS**. Browser E2E belum dijalankan lokal karena Chrome/Playwright browser runtime tidak tersedia; test disiapkan pada workflow CI yang sudah menginstal Playwright dan Chrome.
- PostgreSQL integration/concurrency untuk backend roster belum dijalankan karena PostgreSQL lokal pada port `5433` dan Docker daemon tidak tersedia. Tidak ada DB yang disentuh atau migration yang dibuat.

Dokumen D1–D10 tidak diubah. Perubahan tetap lokal pada branch remediation; exact-head CI, browser E2E, PostgreSQL-tested, deployment-verified, dan production-verified belum diklaim.

### 9.352 — Read model Departure Manifest (2026-12-26)

**Dependency dan root cause:** D5 §2.1 sudah menetapkan endpoint dan allowlist Manifest, tetapi belum ada controller/service runtime atau workspace Admin. Sumber eligibility tersedia melalui Booking, BookingParticipant, BookingParticipantDepartureAssignment, CapacityAllocationParticipant, dan CapacityAllocation. Model reschedule memakai assignment peserta aktif sebagai Departure terkini; `Booking.departure_id` hanya Departure checkout dan bukan sumber cohort aktif.

**Temuan dan remediasi:**

- `OPS-MAN-01` — **Medium**, Operations/Departure Manifest. Menambahkan `GET /admin/operations/departures/{departureId}/manifest`, didaftarkan melalui `DepartureManifestModule` pada `AppModule`. Permission efektif wajib `operations.manifest.read` dan `participant.pii.read`; Owner MFA tetap mengikuti override otorisasi existing. Response memakai `Cache-Control: private, no-store` dan `Vary: Cookie, Origin`. **Status: implemented.**
- Query single-statement mengagregasi hanya Booking `CONFIRMED` dengan `confirmed_at`, BookingParticipant `ACTIVE`, assignment peserta `ACTIVE`, CapacityAllocationParticipant `ACTIVE`, dan parent CapacityAllocation `ACTIVE` yang Departure-nya sama dengan assignment. Query mengikuti assignment aktif setelah reschedule parsial dan tidak memakai `Booking.departure_id`. Booking pending, peserta FORFEITED/CANCELLED, assignment/allocation/member yang dilepas, atau alokasi lintas Departure tidak dikembalikan. Snapshot satu statement mencegah campuran hasil sebelum/sesudah perubahan lifecycle di antara query count dan detail.
- Workspace Manifest kini tampil pada detail Departure bersama CrewRoster. Menyediakan refresh, loading, empty, error, permission-denied state, jumlah peserta, Departure summary, Booking/participant reference, nama, kontak tersamarkan empat digit terakhir, dan indikator intake completeness. Tidak ada mutasi, attendance, export, atau tautan placeholder.
- Field response hanya memuat allowlist D5. Kontak terenkripsi dibuka di backend setelah guard permission dan hanya diproyeksikan sebagai empat digit terakhir; kegagalan decrypt dikembalikan sebagai error aman `MANIFEST_CONTACT_UNAVAILABLE`. NIK, alamat, DOB/gender, kontak darurat, data kesehatan, catatan bebas, ciphertext, hash, dan nomor mentah tidak menjadi field response atau metadata audit. Pembacaan nama/kontak tersamarkan dicatat sebagai AuditEvent per peserta tanpa PII.
- `intakeComplete` merupakan boolean non-PII yang dihitung sesuai versi intake checkout, required fields dari constraint DB, dan snapshot immutable `registeredAddressRequired`; field sensitif tidak dikembalikan. Tidak ada business rule baru atau migration.
- Menambahkan service unit tests, HTTP authorization tests (dua permission dan masing-masing permission yang hilang), PostgreSQL fixture integration untuk Booking pending/confirmed, FORFEITED, assignment/member/allocation release, cross-Departure, serta status change, dan memperluas browser E2E existing untuk render Manifest, empty state, serta memastikan request tidak dikirim tanpa permission. CI step labels disinkronkan. D1–D10 tidak diubah.

**Validasi yang dijalankan:**

- API Manifest service + HTTP test: **6 passed, 0 failed**; PostgreSQL integration case ter-skip karena `DATABASE_URL` tidak tersedia. `Test-NetConnection 127.0.0.1:5433` gagal, sehingga assertion PostgreSQL fixture belum dieksekusi.
- Web official test command (`node --test` sesuai `apps/web/package.json`): **7 passed, 0 failed**.
- API dan web TypeScript `tsc --noEmit`: **SUCCESS**.
- ESLint terarah pada API Manifest/AppModule serta web Manifest/Departure workspace: **SUCCESS**.
- Prettier terarah pada file Manifest baru: **SUCCESS**. Check terhadap Departure workspace existing tetap menandai baseline formatting lama; file tidak diformat ulang massal.
- Production Next.js build dengan `NEXT_PUBLIC_DATA_MODE=api` dan API base URL lokal: **SUCCESS**.
- `node --check` browser E2E script: **SUCCESS**. Browser E2E tidak dijalankan lokal karena Chrome tidak terpasang dan script mensyaratkan `channel: 'chrome'`; browser flow hanya ditambahkan ke workflow CI, belum CI-verified pada exact head.
- Pemanggilan melalui Rush sempat berhenti sebelum test dengan `uv_os_get_passwd returned ENOMEM`; test API/web dan validasi compile kemudian berhasil dijalankan langsung melalui binary package yang tersedia. Tidak ada klaim exact-head CI, PostgreSQL-tested, browser-tested, deployment-verified, atau production-verified.

**Batas dan risiko tersisa:** kesiapan `PARTICIPANT_PII_ENCRYPTION_KEY_V1` untuk decrypt kontak harus dipenuhi pada deployment; bila tidak, Manifest gagal tertutup dan tidak mengembalikan sebagian data. PostgreSQL integration test dan browser E2E masih memerlukan eksekusi CI atau environment pengujian yang tersedia. Permit dan modul Operations lain tetap belum dikerjakan.

Perubahan hanya lokal pada branch remediation; tidak ada commit/push, perubahan `main`, atau perubahan status PR.

### 9.353 — Review akhir Departure Manifest (2026-12-26)

**Hasil audit dan remediasi:**

- `OPS-MAN-REV-01` — **Medium**, pembayaran/eligibility Manifest. Satu-satunya writer runtime untuk Booking `CONFIRMED` adalah transaksi Midtrans pada `PaymentAttemptService`: status provider harus sukses/settled atau capture yang diterima, status code, jumlah, mata uang, timestamp, serta referensi transaksi diverifikasi; pembayaran dicatat dan dialokasikan sebelum Booking dikonfirmasi, dengan `booking_status_history` reason `MIDTRANS_PAYMENT_VERIFIED` di transaksi yang sama. Jalur awal yang mengonfirmasi Booking membatasi stage ke `DEPOSIT` atau `FULL`; BALANCE tidak mengonfirmasi ulang. Menambahkan regression test parameterized untuk DP dan FULL. Finance reconciliation tidak ditemukan sebagai writer status Booking atau payment transaction. **Status: implemented; bukti test unit tersedia.**
- `OPS-MAN-REV-02` — **Medium**, lifecycle/alokasi. Assignment aktif, membership `capacity_allocation_participants` aktif, dan parent `capacity_allocations` aktif adalah tiga record/status berbeda. Semua diwajibkan oleh model dan query karena release dapat mengubah membership saja, menurunkan unit parent, atau melepas parent ketika unit tersisa nol. Reschedule melepas assignment/membership sumber dan membuat target dalam transaksi; satu query Manifest membaca snapshot konsisten dan memfilter Departure melalui assignment saat ini serta Departure parent alokasi yang sama. Peserta reschedule tidak muncul di source setelah commit dan muncul pada target hanya bila assignment, membership, dan allocation target aktif. Fixture PostgreSQL mencakup source/target, alokasi dilepas, cross-Departure, forfeiture, serta perubahan status. Koreksi fixture forfeiture agar melepas satu membership dan menurunkan satu unit, tanpa melepas parent alokasi bersama yang masih aktif. **Status: implemented in query; PostgreSQL execution blocked.**
- `OPS-MAN-REV-03` — **Low**, boundary keamanan/cache. Controller mewajibkan `operations.manifest.read` dan `participant.pii.read`; SessionAuthGuard dan PermissionsGuard berjalan sebelum handler. Service mencari tepat `departureId` yang diminta dan mengembalikan `DEPARTURE_NOT_FOUND` bila tidak ada. Query memilih field DB eksplisit, response dibangun dari allowlist tanpa nested ORM serialization, nomor dibuka hanya untuk membentuk mask empat digit, dan AuditEvent tidak memuat nomor/ciphertext. Header `private, no-store` dan `Vary: Cookie, Origin` mencegah cache bersama lintas sesi/origin. AuditEvent dicatat dalam transaksi read; kegagalan penyimpanan membuat operasi gagal tertutup dan response manifest tidak dikembalikan. HTTP test kini mengunci kedua header cache.

**Validasi yang dijalankan:**

- API targeted Vitest untuk Manifest service, HTTP authorization, fixture PostgreSQL, dan PaymentAttempt: **17 passed, 0 failed, 1 skipped** (4 test files; PostgreSQL fixture diskip).
- API TypeScript `tsc --noEmit`: **SUCCESS**.
- ESLint terarah untuk Manifest, AppModule, dan PaymentAttempt test: **SUCCESS**.
- Web official test command (`node --test`): **7 passed, 0 failed**.
- `node --check .github/scripts/test-system-backup-browser.mjs`: **SUCCESS**. Satu pemanggilan awal dari direktori `apps/web` gagal menemukan path relatif; dijalankan ulang dari root repository dan berhasil.
- PostgreSQL integration belum berjalan: `DATABASE_URL` tidak dikonfigurasi dan koneksi `127.0.0.1:5433` gagal. Fixture SQL tidak dinyatakan lulus.
- Browser E2E belum berjalan: Chrome kini ditemukan pada `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`, tetapi Playwright CLI/package tidak tersedia lokal dan tidak diunduh. Script E2E memerlukan Playwright untuk membuka browser serta menjalankan Next production server. Tidak ada klaim browser-tested.

Tidak ada D1–D10, schema, migration, atau kebijakan bisnis yang diubah. Tidak ada perubahan `main`, commit, push, atau tindakan pada status PR #177. PostgreSQL-tested, browser-tested, CI-verified exact-head, deployment-verified, dan production-verified tetap belum tercapai.

### 9.354 — Permit workspace untuk pencatatan kode peserta (2026-12-26)

**Dependency dan batas scope:** D5/D7/D8 sudah menyatakan `hikingBookingCode` optional saat checkout dan dapat dilengkapi Admin melalui workflow berizin/audit. Field `booking_participants.hiking_booking_code` sudah ada; tidak membuat entitas permit, menentukan dokumen destinasi, menyatakan kepatuhan legal, atau menjadikan Permit sebagai Departure gate.

**Implementasi:**

- `OPS-PER-01` — **Medium**, Permit/Admin workflow. Menambahkan `GET /admin/operations/departures/{departureId}/permits` dan `PUT /admin/operations/departures/{departureId}/permits/{participantReference}`. Read memerlukan `participant.permit.read`; write memerlukan `participant.permit.manage`, session, CSRF, Idempotency-Key, dan `expectedUpdatedAt`. Dua permission dibuat melalui migration forward-only `20261226160000_participant_permit_permissions`; tidak diberikan ke role secara luas. **Status: implemented.**
- Sumber hanya Booking `CONFIRMED` dengan `confirmed_at`, peserta ACTIVE, assignment ACTIVE, membership CapacityAllocationParticipant ACTIVE, dan parent CapacityAllocation ACTIVE yang cocok dengan assignment Departure. Reschedule mengikuti assignment aktif peserta. Mutation mengunci Departure lebih dahulu, kemudian Booking/participant/assignment/allocation/membership sesuai urutan domain, memeriksa ulang scope dan timestamp, dan menulis kode + AuditEvent dalam satu transaksi. Audit metadata tidak memuat nilai kode; jika audit gagal, transaksi gagal tertutup.
- Read response hanya berisi reference Booking/peserta, kode izin opsional, dan token timestamp versi berpresisi mikrodetik. Response memakai `private, no-store` dan `Vary: Cookie, Origin`. Tidak membaca/menampilkan nama, kontak, NIK, alamat, kontak darurat, atau catatan peserta.
- Menambahkan `/dashboard/permits`, pemilih Departure, state loading/empty/error/success, refresh, permission-aware navigation/read/write, validasi kode, konfirmasi simpan, dan optimistic update. Label “Belum dicatat” tidak menyatakan izin tidak terpenuhi. Tidak ada tombol/hint yang memblokir keberangkatan.
- CI menambahkan SQL behavior assertion bahwa permission Permit tidak boleh diberikan role-wide. Browser E2E test double diperluas untuk baca, simpan kode, dan penolakan request ketika permission Permit tidak tersedia.
- D3/D5/D6/D7/D8/D10 disinkronkan dengan kontrak/use case. D1/D2/D4/D9 tidak diubah; tidak ada perubahan schema fisik atau migration data.

**Validasi yang dijalankan:**

- Vitest terkait Permit, HTTP authorization/CSRF, Participants read, reschedule policy, capacity allocation, dan Manifest: **33 passed, 0 failed**. Repository tidak memiliki `booking-reschedule.service.spec.ts`; reschedule service PostgreSQL integration tetap belum berjalan.
- API TypeScript `tsc --noEmit`: **SUCCESS**; ESLint terarah pada API/module baru: **SUCCESS**.
- Web TypeScript `tsc --noEmit`: **SUCCESS** setelah Next build selesai.
- Web official `node --test`: **7 passed, 0 failed**.
- Next production build dengan `NEXT_PUBLIC_DATA_MODE=api`: **SUCCESS**, route `/dashboard/permits` terdaftar.
- ESLint terarah pada workspace Permit, route page, dan navigation: **SUCCESS**.
- Prettier targeted pada file API baru dan workspace Permit baru: **SUCCESS**. `layout.tsx` existing masih gagal targeted format check; tidak direformat untuk menghindari churn baseline.
- `node --check .github/scripts/test-system-backup-browser.mjs`: **SUCCESS**; browser flow tidak dijalankan karena Playwright CLI/package tidak tersedia lokal (Chrome ada). PostgreSQL/SQL behavior test belum dijalankan karena `DATABASE_URL` tidak dikonfigurasi dan `127.0.0.1:5433` tidak menerima koneksi.
- Percobaan awal HTTP test gagal karena `CsrfTokenService` belum dipasang pada test module; dependency ditambahkan dan test terkait dijalankan ulang hingga lulus. Satu web `tsc` awal berjalan bersamaan dengan build yang mengganti `.next/types`; standalone typecheck dijalankan ulang setelah build dan lulus.

**Gap/risiko tersisa:** kolom kode izin lama tetap plaintext `VARCHAR(100)` sesuai schema existing. Increment ini tidak melakukan backfill/encryption migration karena membutuhkan key provisioning, jalur data lama, urutan deployment, dan recovery yang belum disiapkan. Akses kini dibatasi oleh permission terpisah dan AuditEvent, tetapi perlindungan at-rest untuk kode ini belum diverifikasi. PostgreSQL migration behavior, browser E2E, exact-head CI, deployment, dan production belum terverifikasi. Kode yang belum dicatat tetap bukan klaim status legal atau syarat keberangkatan.

Branch dan perubahan lokal tetap dipertahankan. Tidak ada commit/push, perubahan `main`, merge, atau perubahan status PR #177.

### 9.355 - Local Environment Consistency dan PostgreSQL Test Readiness (2026-12-26)

- Menyamakan default host PostgreSQL lokal ke port `5433` pada `.env.example` dan fallback Prisma, sesuai `docker-compose.override.yml`.
- `scripts/setup-local-env.ps1` tidak lagi menulis ulang `DATABASE_URL`; untuk localhost selain port Compose `5433`, script memberi peringatan tanpa menampilkan credential atau mengubah URL yang dipilih pengguna.
- Menambahkan `.env.test.example` dan perintah `apps/api` `test:postgres` yang memuat `.env.test` secara eksplisit. Preload menolak URL yang bukan PostgreSQL atau nama database yang tidak berakhiran `_test`; Vitest menolak mode PostgreSQL wajib tanpa `DATABASE_URL`. CI mengaktifkan guard tersebut pada job yang memiliki service PostgreSQL.
- CI sudah menerapkan migration sebelum schema/behavior assertions; assertion `participant_permit_permission_behavior.sql` sudah terdaftar setelah migration deploy. Local migration harus diarahkan secara eksplisit ke database test terpisah.
- README mendokumentasikan database test terpisah, penggunaan URL test untuk migration/test, serta provisioning `PARTICIPANT_PII_ENCRYPTION_KEY_*` dan `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` tanpa nilai secret.
- Validasi: Prisma schema `validate` **lulus**. Syntax helper Node, parse PowerShell tanpa eksekusi script, dan validitas JSON package **lulus**. Perintah PostgreSQL test sengaja **gagal tertutup** karena `.env.test` belum tersedia; tidak ada test yang dinyatakan PostgreSQL-tested.
- `rushx.cmd prisma:validate` dan `rushx.cmd test:postgres` gagal sebelum menjalankan target karena Rush mengembalikan `uv_os_get_passwd returned ENOMEM`; perintah Prisma langsung berhasil. Tidak ada `.env` lokal, database, atau migration yang disentuh.
- Status pada increment ini diperbarui oleh §9.356: database khusus `_test` sudah dimigrasikan, test Manifest dan seluruh API suite berjalan tanpa skip, serta assertion Permit berhasil.

### 9.356 - Perbaikan fixture PostgreSQL Departure Manifest (2026-12-26)

- `OPS-MAN-PG-01` — **Medium**, PostgreSQL integration fixture. Akar error awal `bookings_source_exclusive_ck` adalah Booking `OPEN_TRIP` tanpa `price_package_id`. Fixture kini membuat PricePackage dan MeetingPoint yang koheren, memasang package pada semua Booking, dan tetap memakai sumber OPEN_TRIP (`private_trip_offer_id` null). Constraint tidak diubah.
- Penelusuran seluruh setup menemukan invariant fixture lanjutan: assignment dan capacity membership `RELEASED` wajib memiliki `released_at`; allocation `RELEASED` wajib memiliki `capacity_units = 0`; placeholder Booking pada allocation pending salah mengikat departure/booking sehingga menduplikasi `(booking_id, allocation_sequence)`; assignment reschedule sequence 2 wajib merujuk `booking_reschedule_requests`; dan allocation aktif reschedule melanggar index satu active allocation per Booking jika digabung dengan fixture peserta lain. Fixture sekarang memenuhi timestamp/sequence tersebut, memisahkan Booking reschedule dan cross-Departure, memakai target Departure ketiga untuk kasus scope, dan mengikat setiap allocation/membership ke Booking/Departure fixture yang sesuai. Mutation pasca-setup juga mengisi waktu pelepasan membership.
- `beforeAll` yang gagal membuat Vitest menandai test di dalam suite sebagai skipped sekaligus melaporkan suite gagal. Setelah setup diperbaiki, skenario benar-benar dieksekusi: status Booking, status Participant, assignment aktif, membership aktif, parent allocation aktif, kesesuaian Departure, reschedule source/target, pending/forfeited/released, dan perubahan status setelah setup semuanya tercakup.
- Test spesifik Departure Manifest: **1 passed, 0 failed, 0 skipped**.
- Seluruh API Vitest dengan `.env.test` explicit preload: **137 test files passed; 752 tests passed, 0 failed, 0 skipped**.
- Prisma `migrate status` untuk `zirocraft_travel_test` di `localhost:5433`: **83 migrations ditemukan, schema up to date** (read-only). SQL `participant_permit_permission_behavior.sql`: **passed** terhadap database test. Assertion ini juga sudah terdaftar di CI setelah migration deploy.
- Tidak ada migration/schema/business rule yang diubah. Tidak ada Owner/Admin nyata dibuat, dan fixture dibersihkan menggunakan ID acak yang dibuat test.

### 9.357 - Guard environment untuk `rushx test:postgres` (2026-12-26)

- `OPS-PG-ENV-01` — **Medium**, local PostgreSQL test invocation. Root cause dikonfirmasi lewat diagnostik: Rush menjalankan script dari `apps/api` dan `.env.test` tersedia, tetapi child process mewarisi `DATABASE_URL` dari parent yang menunjuk database development `zirocraft_travel`. Node `--env-file-if-exists` tidak menimpa environment variable yang sudah diwariskan, sehingga guard menerima database non-test dan menolak run. Pada direct Node invocation parent tidak memiliki variabel tersebut, jadi `.env.test` sebelumnya dipakai.
- Solusi minimal: `scripts/require-postgres-test-env.mjs` memuat repository-root `.env.test` secara eksplisit melalui dotenv `override: true` sebelum validasi. File harus ada; URL efektif tetap wajib PostgreSQL dan nama DB wajib berakhiran `_test`. Diagnostic hanya mencetak cwd relatif repository, status inherited/effective variable, database name, dan hasil suffix; tidak pernah mencetak URL/credential. `apps/api/package.json` memakai preloader tersebut tanpa bergantung pada override semantik Node `--env-file`.
- Guard diagnostic direct Node: cwd `apps/api`, env file loaded, effective database `zirocraft_travel_test`, suffix valid. Guard diagnostic lewat Rush mengonfirmasi inherited variable tersedia tetapi nilai efektif setelah preload tetap `zirocraft_travel_test` dan suffix valid.
- Test spesifik Departure Manifest: **1 passed, 0 failed, 0 skipped**.
- Full API suite direct Node: **137 files passed; 752 tests passed, 0 failed, 0 skipped**.
- Full `rushx.cmd test:postgres`: **137 files passed; 752 tests passed, 0 failed, 0 skipped**. Kedua suite memakai database `zirocraft_travel_test`.
- Branch tetap remediation; tidak ada perubahan `.env`, schema, migration, business rules, main, commit, atau push.

### 9.358 - Handoff review dan koreksi route Permit (2026-12-26)

- Pemeriksaan perubahan lokal menemukan mismatch route pada Permit: UI/API contract mengirim `participantReference`, sedangkan template route sebelumnya memakai `:participantId` dan controller membaca `participantReference`. Request mutasi yang lolos permission/CSRF akan mencapai service tanpa reference peserta.
- Route diselaraskan menjadi `:participantReference` dan HTTP regression test memastikan reference benar diteruskan ke service pada request authorized dengan CSRF valid. Test controller Permit: **4 passed, 0 failed** melalui direct Vitest Node. `rushx.cmd test -- ...` dicoba lebih dulu tetapi berhenti sebelum Vitest karena Rush `uv_os_get_passwd returned ENOMEM`; validasi direct dijalankan berhasil.
- Hasil full PostgreSQL suite dari §9.357 tetap: **137 files, 752 passed, 0 failed, 0 skipped** baik melalui direct Node maupun `rushx.cmd test:postgres`, dengan database `zirocraft_travel_test`. Regression test route ini bukan PostgreSQL test.
- Tidak ada perubahan business rule, D1–D10, schema, migration, `.env` lokal, branch, PR state, commit, atau push pada increment review ini.

### 9.359 - Koreksi kompatibilitas browser E2E Permit pada CI #5056 (2026-12-26)

- Audit CI #5056 pada commit `b0ffb3e96d6915623999f5e8ecbfb34d356255b6` menemukan satu failed step: browser E2E gabungan Backup/Restore, CrewRoster, Manifest, dan Permit.
- Akar kegagalan adalah pemanggilan `page.getByDisplayValue()` pada Playwright `Page`, padahal API tersebut tidak tersedia di Playwright. Ini bukan kegagalan API, migration, schema, build, lint, atau typecheck.
- Diganti dengan `page.waitForFunction()` yang menunggu nilai aktual input Permit menjadi `IZIN-E2E-001`; assertion tetap memverifikasi UI menerima hasil penyimpanan dari server.
- Seluruh langkah CI sebelum browser E2E lulus: instalasi, Prisma validate/generate, seluruh migration PostgreSQL, schema catalog dan SQL behavior assertions, seluruh lint, build API/dependency graph, build web, serta pemeriksaan Chrome. Langkah setelah browser E2E dilewati karena workflow memakai fail-fast.
- Log PostgreSQL berisi penolakan `Reconciliation exceeds net canonical source amount` pada skenario M3C concurrent source match B; langkah SQL concurrency terkait selesai sukses, sehingga pesan ini merupakan rejection yang diuji, bukan failed CI step.
- Validasi ulang browser E2E dan langkah CI sesudahnya masih menunggu run baru pada commit koreksi. Belum ada klaim CI lulus.

### 9.360 - Perbaikan alur browser E2E setelah pemeriksaan permission Manifest (2026-12-26)

- Audit CI #5057 menemukan browser E2E berhenti pada selector tombol `Muat ulang manifest` setelah test kembali ke `/dashboard/schedules`.
- Akar masalah bukan tombol atau permission UI: test telah membuka detail Departure sebelum pengujian permission Permit, lalu menavigasi ke halaman Permit. Ketika kembali ke halaman Jadwal, detail Departure tidak otomatis terbuka kembali, sehingga panel Manifest (beserta tombolnya) memang belum dirender.
- Test kini membuka kembali Departure setelah navigasi, menunggu panel Roster dan Manifest tampil, lalu menjalankan aksi muat ulang. Assertion jumlah request Manifest disesuaikan menjadi tiga: pemuatan awal, pemuatan otomatis setelah membuka ulang Departure, dan permintaan eksplisit dari tombol muat ulang. Empty-state dan jumlah peserta tetap diverifikasi; tidak ada assertion yang dilonggarkan.
- CI #5057: migration PostgreSQL, schema/behavior assertions, lint, build API, build web, dan pemeriksaan Chrome lulus. Satu failed step adalah browser E2E pada alur di atas. Typecheck, full test suite, dan langkah berikutnya dilewati akibat fail-fast; belum ada klaim lulus.
- Log M3C concurrent source match berisi rejection guard yang memang diharapkan oleh skenario konkurensi; step SQL terkait berstatus sukses.
- Perlu verifikasi ulang browser E2E dan seluruh langkah CI lanjutan pada exact head commit berikutnya.

### 9.361 - Koreksi selector roster pada browser E2E CI #5058 (2026-12-26)

- CI #5058 berhenti pada browser E2E di `.github/scripts/test-system-backup-browser.mjs:524`: `getByText('Kru Browser Test', { exact: true })` menghasilkan dua elemen, yaitu nama kru dalam item roster dan opsi dropdown CrewProfile yang masih tersedia.
- Playwright strict mode dengan benar menolak selector ambigu. Ini adalah masalah selector test, bukan kegagalan pembuatan CrewProfile/roster: API create berhasil (status sukses diterima sebelum selector gagal).
- Selector dibatasi ke `getByRole('listitem').getByText(...)`, sesuai elemen roster yang ditampilkan, sehingga opsi dropdown tidak lagi ikut cocok. Assertion keberadaan nama kru tetap dipertahankan.
- Audit seluruh log #5058: migrasi PostgreSQL, schema catalog dan seluruh SQL behavior assertions lulus; lint, build API, build web, dan pemeriksaan Chrome lulus. Browser E2E adalah satu-satunya failed step. Finance importer, backup runtime, isolated restore/rollback/finalization, typecheck, dan full Rush tests dilewati akibat fail-fast dan belum boleh dianggap lulus.
- Pesan PostgreSQL `Reconciliation exceeds net canonical source amount` muncul dalam skenario M3C concurrent source match B yang diuji sebagai rejection guard; langkah SQL concurrency terkait sukses, bukan penyebab CI gagal.
- Perlu jalankan ulang CI pada head berikutnya. Audit selector berikutnya dan seluruh langkah yang sebelumnya dilewati wajib dilanjutkan bila browser E2E lolos.

### 9.362 — Audit readiness setelah CI #5059 (2026-12-26)

**Bukti CI exact-head:** CI #5059 pada head `c351634517492b6e1577d7337188995459926d7e` selesai dengan **SUCCESS**. Seluruh 63 step job `Build, lint, typecheck and test` selesai sukses, termasuk PostgreSQL 18.7 migrations/schema/SQL assertions, lint, API dan web build, browser E2E Owner Backup/Restore + CrewRoster + Departure Manifest + Permit, Finance reconciliation importer, encrypted backup runtime, isolated restore/rollback/finalization, typecheck, dan full Rush tests. Tidak ada failed/skipped step pada job tersebut. Ini bukti CI pada database sementara dan test double browser yang digunakan script; bukan UAT database klien terisi atau bukti production deployment.

**Koreksi audit alamat peserta:** migration lama `20261224100000_destination_registered_address_policy` memang pernah menambahkan Destination policy. Forward migration `20261224130000_trip_participant_address_requirement` sudah menghapus kolom/constraint tersebut dan mengganti deferred Booking guard agar membaca `participantRequirements.registeredAddressRequired` dari immutable Booking price snapshot. `schema_catalog_assertions.sql` menolak kolom/constraint Destination tersebut bila masih ada. Runtime checkout membaca checkbox requirement dari snapshot Trip. Snapshot registry masih menerima field `registeredAddressPolicy` hanya untuk membaca historical published snapshots; field itu inert dan tidak digunakan untuk aturan checkout. Tidak perlu migration korektif tambahan untuk masalah ini.

**Release gaps yang tetap terbuka setelah audit branch/CI:**

1. **Frontend navigation — implemented, CI verified:** dashboard Admin kini memakai 10 area top-level sesuai target V1, subfitur dikelompokkan dan difilter berdasarkan permission, serta tersedia route `/dashboard/manifest`. Catatan koreksi tetap berlaku: D7 §13.5.1 mengatur Header Navigation website publik, bukan mobile drawer Admin. Pola mobile Admin dipertahankan tanpa menganggapnya pelanggaran D7.
2. **Finance reporting — confirmed, High:** Expense read/create/void, FinanceAdjustment, dan reconciliation/import tersedia, tetapi Finance overview/report/export job-worker-download belum menjadi workflow lengkap. Expense attachment lifecycle dan Expense category CRUD juga belum lengkap. Menu Finance tidak boleh diperlakukan sebagai laporan final.
3. **WhatsApp automation — confirmed, High / not production-ready:** Runtime saat ini mendukung status konfigurasi sederhana, toggle Owner dengan fresh MFA, delivery transport, dan notifikasi forfeiture. Belum ada konfirmasi `BOOKING_CONFIRMED` per peserta, scheduler H-7/H-3/keberangkatan, status nomor pengirim/template approval summary, test connection/message, guided sender-number change, serta keselarasan route/DTO penuh dengan D5. Integrasi Meta production belum dikonfigurasi; automation tetap OFF.
4. **Retention — confirmed, High:** cleanup bounded 7 hari untuk abandoned checkout/failed-expired PaymentAttempt belum memiliki worker terjadwal. Destructive cleanup tetap tidak boleh diaktifkan sebelum scope/anonymization/tombstone policy disetujui dan implementasi diverifikasi.
5. **Sensitive data — implementation CI-verified, operational backfill pending:** Permit menggunakan ciphertext AES-256-GCM dengan purpose `PERMIT_CODE`, migration expand/contract fail-closed, keyed backfill command, dan schema assertion; CI #5066 lulus seluruh 67 step. Tetap release blocker untuk instalasi existing sampai prosedur backfill berhasil direhearsal pada salinan database yang memiliki kode legacy dan key provisioning/restore diverifikasi. Migration WhatsApp/participant-phone juga fail-closed untuk legacy plaintext dan memerlukan keyed backfill pada instalasi existing. `PARTICIPANT_PII_ENCRYPTION_KEY_V1/V2` dan `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` wajib diprovisikan per instalasi sesuai data/fitur yang digunakan.
6. **Deployment and go-live — confirmed, High:** belum ada bukti paket deployment produksi API/web/worker, Dockerfile/Compose produksi, runbook ZIP deployment/rollback yang direhearsal, staging/VPS restore drill, proxy/CSRF/worker trust/cross-installation security evidence, Meta onboarding, atau UAT dengan database klien terisi. CI restore test tidak menggantikan bukti environment tersebut.
7. **Acceptance coverage — partial:** CI mencakup full Rush tests dan browser flows pada Owner backup/restore serta API test doubles untuk CrewRoster/Manifest/Permit. Belum ada browser E2E end-to-end untuk public checkout/payment, Booking/reschedule/refund, Participant, dan keseluruhan workflow Finance/WhatsApp. Jangan menyebut seluruh V1 sudah UAT/production-ready.

**Batas:** tidak ada perubahan D1–D10 atau kebijakan bisnis pada audit ini. Destination policy dianggap sudah ditangani oleh forward migration yang ada. PR #177 harus tetap Draft/open; tidak ada merge atau perubahan ke `main`.

### 9.363 — Enkripsi kode izin peserta (Permit) — implementasi, exact-head CI pending

- Audit branch mengonfirmasi `hiking_booking_code` sebelumnya plaintext `VARCHAR(100)`, walaupun read/write Permit sudah dibatasi permission per-user, CSRF, idempotency, optimistic concurrency, dan AuditEvent tanpa nilai kode.
- Permit kini memakai `ParticipantPiiEncryptionService` AES-256-GCM dengan purpose/AAD khusus `PERMIT_CODE`. API hanya membaca kolom ciphertext dan mendekripsi di backend setelah controller permission guard; write menyimpan ciphertext. AuditEvent tetap hanya mencatat referensi/status dan tidak memuat kode.
- Migration expand `20261226170000_permit_code_encryption_expand` menambahkan kolom TEXT. Migration contract `20261226171000_permit_code_encryption_contract` fail-closed bila plaintext tersisa, memvalidasi envelope, lalu menghapus kolom plaintext. Command `participant:permit:backfill` memproses baris ber-lock per batch, mengenkripsi dengan key aktif, mengosongkan plaintext, dan tidak mencetak nilai sensitif.
- Prisma schema, D4 DatabaseSchema, D8 SecuritySpecification, RuntimeOperations, schema catalog assertion, unit test Permit, dan purpose-encryption test diselaraskan. Deployment existing memerlukan maintenance window, backup teruji, key provisioning, migration expand, backfill, resolve migration contract yang gagal, lalu migrate deploy final sesuai RuntimeOperations.
- **Status:** CI #5066 pada exact head `640c82710e8e00d8bb61584fe4c03bc32757a2da` **SUCCESS**, seluruh 67 step sukses tanpa failed/skipped step. Migration expand/contract dan schema catalog assertion berhasil pada database PostgreSQL 18.7 bersih; lint, API/web build, browser E2E, Finance importer, backup/restore, typecheck, dan full Rush tests juga lulus. Command backfill belum direhearsal pada salinan database existing yang berisi kode legacy; jangan mengklaim data produksi telah dienkripsi sebelum prosedur itu dijalankan.

### 9.364 — Koreksi regex constraint PostgreSQL untuk ciphertext Permit (2026-12-26)

- CI #5063 pada exact head `036ce3e896a8b1b5669d03e3a988f97a6426734f` gagal hanya pada step `Apply migrations to PostgreSQL 18.7`, saat migration contract Permit menjalankan regex dengan quantifier `{1,256}`. PostgreSQL ARE membatasi repetition count sampai 255 dan mengembalikan SQLSTATE `2201B` (`invalid repetition count(s)`). Prisma schema validation dan client generation sebelum migration lulus; semua step sesudah migration dilewati karena fail-fast.
- Koreksi: hapus upper-bound quantifier dari base64url ciphertext regex dan pisahkan batas panjang dengan `length(ciphertext) <= 600`. Batas 600 menampung envelope AES-GCM untuk nilai hingga 100 karakter UTF-8, sementara pola tetap mewajibkan versi, IV 12-byte, tag 16-byte, dan ciphertext nonempty.
- CI #5066 pada exact head `640c82710e8e00d8bb61584fe4c03bc32757a2da` **SUCCESS**: seluruh 67 step sukses, tidak ada step gagal atau dilewati. Kedua migration Permit, schema catalog assertions, lint, build, browser E2E, typecheck, dan full tests terverifikasi pada CI. Tidak ada perubahan kebijakan atau migration history yang sudah diterapkan.

### 9.365 — Konsolidasi navigasi Admin dan workspace Manifest — CI verified

- Koreksi audit: larangan hamburger/drawer pada D7 §13.5.1 berlaku untuk Header Navigation website publik. Aturan itu tidak boleh dipakai sebagai bukti bahwa mobile drawer pada Admin dashboard melanggar spesifikasi; keputusan mobile Admin tetap terpisah.
- Dashboard Admin dikonsolidasikan menjadi 10 area top-level yang disepakati: Dashboard, Trips, Departures, Bookings, Participants, Permits, Manifest, Media Library, Pages & Content, dan Settings. Subfitur Paket/Pricing, Destination, Trip Availability, Payment, Reminder, Refund, Finance, CMS, Team Directory, Gallery, Navigation, Audit, Backup, Access, dan Help dikelompokkan di bawah area masing-masing.
- Menu tetap difilter berdasarkan effective permission per akun; group ditampilkan bila parent atau setidaknya satu child dapat diakses. Menu demo pelanggan dihapus dari navigasi V1.
- Ditambahkan route `/dashboard/manifest` yang memuat daftar Departure dan memakai komponen Manifest existing. Pembacaan Manifest tetap memerlukan `scheduling.departure.read`, `operations.manifest.read`, dan `participant.pii.read`; backend tetap otoritatif. Manifest bukan absensi.
- D7 route table diperbarui. Mobile Admin drawer dipertahankan sementara karena D7 §13.5.1 tidak mengatur Admin dashboard; jangan menyimpulkan desain mobile Admin tanpa keputusan terpisah.
- **Status:** CI #5070 pada exact head `c7a00793aa1dd299fa164eea8757804117d3f8aa` **SUCCESS**, seluruh 67 step sukses tanpa failed/skipped step. Migration/schema assertions, lint, API/web build, browser E2E, Finance importer, backup/restore, typecheck, dan full Rush tests lulus.

### 9.366 — Browser E2E route Manifest dan permission boundary — CI verified

- Browser E2E kini membuka `/dashboard/manifest`, memverifikasi daftar peserta/kontak tersamarkan dari API Manifest, dan memastikan direct route tanpa kombinasi permission Manifest/PII tidak mengirim request pembacaan. Assertion jumlah read juga disesuaikan karena Manifest dibaca dari workspace khusus selain panel Departure detail yang sudah ada.
- **Status:** CI #5070 pada exact head `c7a00793aa1dd299fa164eea8757804117d3f8aa` **SUCCESS**; browser E2E memverifikasi route Manifest dedicated, data peserta/kontak tersamarkan, refresh request, dan direct-route permission denial. Seluruh 67 step CI lulus.

### 9.367 — Koreksi assertion jumlah request Manifest pada browser E2E (2026-12-26)

- CI #5069 pada head `b1abe4dee04d68eac060ef9db0f15a3c7f6f6f57` lulus migration PostgreSQL 18.7/schema assertions, lint, API build, dan web build. Satu-satunya failed step adalah browser E2E pada assertion absolut `departureManifestReadCalls !== 5`; tahapan Finance importer, backup runtime, restore/rollback, typecheck, dan full tests dilewati akibat fail-fast.
- Assertion menghitung request yang secara asynchronous dibatalkan ketika browser langsung menavigasi dari detail Departure sebelum manifest selesai dibaca. Jumlah total lintas beberapa route bukan kontrak yang stabil. Koreksi memakai delta lokal: setelah detail Departure/empty state siap, tombol refresh wajib menghasilkan tepat satu request tambahan.
- Dedicated `/dashboard/manifest` route test dan assertion permission tetap dipertahankan. CI #5070 exact-head `c7a00793aa1dd299fa164eea8757804117d3f8aa` **SUCCESS**; browser E2E lulus dan semua step Finance importer, backup/restore, typecheck, serta full Rush tests sesudahnya juga sukses.

### 9.368 — Audit kontrak dan baseline implementasi Finance V1 (2026-12-26)

- Audit dilakukan pada exact branch head `1b08c3207c429e800b3076a54d212ec1d03e2c6e`; PR #177 tetap OPEN/DRAFT dan `main` tidak disentuh. Tidak ada perubahan D1–D10 atau keputusan bisnis.
- D3 §14.1 menetapkan metrik terpisah per currency dan basis tanggal masing-masing: nilai Booking dari snapshot + `Booking.created_at`; inflow dari PaymentTransaction + `received_at`; refund outflow hanya RefundPayout sukses + `paid_at`; exceptional refund cash-out hanya RefundPayoutException VERIFIED + `transferred_at`; PaymentException RETURN_FUNDS hanya resolution final + `resolved_at`; outstanding hanya remaining share peserta ACTIVE; Expense hanya RECORDED + `occurred_at`; FinanceAdjustment tetap metrik reporting terpisah + `created_at`; PaymentException queue dan status rekonsiliasi adalah kontrol operasional, bukan arus kas.
- D3 §14.1 juga melarang total lintas currency dan row multiplication dari join one-to-many. Outstanding tidak boleh dihitung sebagai gross PaymentObligation dikurangi seluruh PaymentTransaction karena peserta FORFEITED/CANCELLED tidak boleh membebani peserta ACTIVE. Canonical helper `PaymentAllocationService.getRemainingActiveParticipantShares` sudah tersedia untuk satu Booking dan menggunakan immutable snapshot, allocation ledger, serta adjustment; overview perlu desain bulk read yang mempertahankan algoritma exact largest-remainder tanpa N+1 query.
- D5 §6.1–§6.3 mendefinisikan GET `/admin/finance/overview`, GET report, export job create/status/download, serta category CRUD. Backend aktif saat ini baru Expense read/create/void, FinanceAdjustment, dan Reconciliation; category read masih berada di `/admin/finance/expenses/categories`, berbeda dari route target D5. Tidak ditemukan Finance overview/report/export controller/service/worker maupun FinanceReportExportJob persistence.
- D4 §6 mendeskripsikan `finance_report_export_jobs` sebagai target additive yang belum ada pada schema baseline. Karena itu export tidak boleh dibuat sebagai CSV langsung atau synchronous download; perlu migration forward-only, job snapshot immutable, idempotency, lease + DB-time fencing, private encrypted storage, requester-only download reauthorization, expiry/cleanup, serta backup/restore worker pause.
- D9 saat ini belum mendokumentasikan lifecycle worker FinanceReportExportJob secara operasional. Sebelum export worker diaktifkan, RuntimeOperations perlu menerima kontrak run/lease/fencing, storage abstraction dan encryption-key reference, retry/cleanup/expiry, authorization/download, audit, observability, serta pause/resume saat backup/restore yang konsisten dengan D3 §14.4. Ini adalah gap dokumentasi runtime yang harus disinkronkan sebelum implementasi export.
- Finance frontend pada `/dashboard/finance` saat ini hanya merender `ExpenseManagementView`; belum ada overview metrics, laporan, filter basis tanggal, currency grouping, reconciliation/payment-exception summaries, atau export job UX. Implementasi harus mempertahankan Expense workflow dan menambahkan overview/reporting, bukan mengganti Finance menjadi ledger/ERP.
- **Urutan implementasi:** (1) tambahkan Finance overview read-only dengan allowlisted date filters, per-metric date basis, currency grouping, repeatable-read read-only snapshot, no-store, dan permission `finance.read`; (2) tambahkan category CRUD sesuai D5 tanpa mengubah Expense immutable facts; (3) lengkapi report projection dari definisi metrik yang sama; (4) baru setelah D9 runtime contract disinkronkan, tambahkan additive export job schema/worker/storage/download dan lifecycle tests. Setiap tahap wajib menguji status/source eligibility, exact decimal arithmetic, participant-active outstanding, reversal/exception handling, RBAC denial, idempotency, snapshot consistency, serta backup/restore interaction.
- **Status:** audit baseline selesai; belum ada Finance overview/report/export yang diklaim terimplementasi. CI exact-head untuk perubahan Finance berikutnya masih wajib. PR #177 tetap OPEN/DRAFT; `main` tetap tidak berubah.

### 9.369 — Finance overview read-only API dan workspace awal (2026-12-26)

- Menambahkan `GET /admin/finance/overview` dengan permission terpisah `finance.read`, response `private, no-store`, request ID metadata, allowlisted filter tanggal `from/to` dengan default rolling 30 hari dan batas maksimum 366 hari, dan migration forward-only yang hanya mendaftarkan permission; OWNER memakai bypass sesuai D8, sedangkan ADMIN hanya dapat memperoleh akses melalui grant per-user oleh Owner. Tidak ada role-wide grant untuk ADMIN.
- Seluruh metrik dibaca dalam satu transaksi PostgreSQL `REPEATABLE READ READ ONLY`; `dataAsOf` diambil dari transaction timestamp. Query memisahkan source dan date basis masing-masing, mengagregasi per currency, dan tidak menggabungkan nilai lintas mata uang.
- Overview mencakup Booking value per status, PaymentTransaction inflow, outstanding peserta aktif, successful RefundPayout, VERIFIED RefundPayoutException, RETURN_FUNDS final dengan payout attempt sukses dan proof/reference, RECORDED Expense, FinanceAdjustment, PaymentException per status, serta klasifikasi ReconciliationRecord.
- Outstanding dibangun sebagai bulk projection tanpa query per Booking: immutable snapshot lines dibagi memakai helper largest-remainder yang sama dengan PaymentAllocationService; pembayaran dan PaymentAllocationAdjustment dijumlahkan per peserta; hanya peserta ACTIVE dalam date window yang dihitung; over-allocation, unknown participant lifecycle status, dan snapshot total/currency mismatch gagal tertutup. Basis tanggal efektif memakai active participant assignment balance_due_at dengan fallback obligation dates/created_at agar perubahan jadwal peserta tidak memakai due date lama.
- Menambahkan unit tests untuk snapshot read-only, validasi date window, alokasi terbesar dengan tie-break yang canonical, pengecualian peserta FORFEITED, dan negative remaining fail-closed; PostgreSQL integration smoke test mengeksekusi seluruh source projection terhadap schema nyata. SQL permission assertion baru ditambahkan ke job CI.
- Finance workspace sekarang memuat ringkasan overview di atas workflow Expense existing; Expense create/list tidak diganti. Menu tampil bila akun memiliki `finance.read` atau `finance.expense.read`; setiap panel dirender sesuai permission masing-masing, dan form create Expense disembunyikan tanpa `finance.expense.create`. UI menampilkan metrik terpisah dan status per currency, rentang tanggal Asia/Jakarta, serta penjelasan bahwa metrik bukan laba-rugi/ledger.
- **Batas yang perlu diselesaikan sebelum menyebut reconciliation coverage lengkap:** query status saat ini mengklasifikasikan canonical source yang memiliki setidaknya satu ReconciliationRecord pada rentang `reconciled_at`; source tanpa record sama sekali belum dihitung sebagai UNMATCHED karena D3 menetapkan date basis ReconciliationRecord.reconciled_at. Jangan ubah definisi date basis secara diam-diam; klarifikasi domain diperlukan bila unmatched harus mencakup semua source yang belum pernah direkonsiliasi.
- **Status:** kode awal dan tests ditambahkan ke branch; belum ada klaim build/lint/test/CI lulus pada exact head baru. Wajib audit seluruh hasil CI dan perbaiki semua kegagalan sebelum tahap berikutnya. PR #177 tetap OPEN/DRAFT; `main` tidak disentuh.

### 9.370 — Koreksi lint Finance overview pada CI #5073 (2026-12-26)

- CI #5073 pada exact head `b59ff1113a96801a68600838d70a623cbc46f1e9` gagal hanya pada step `Lint all Rush projects`, tepatnya ESLint web `finance-overview-view.tsx:105`: inline suppression menyebut rule `react-hooks/exhaustive-deps` yang tidak terdaftar pada konfigurasi lint repo. Ini bukan lint violation pada implementasi API/Finance; API dan database lint selesai sukses.
- Migration PostgreSQL 18.7, schema catalog assertions, seluruh SQL behavior assertions termasuk permission `finance.read` per-user-only, dan pemeriksaan sebelum lint berhasil. Step build API/web, browser E2E, Finance importer, backup/restore, typecheck, dan full Rush tests dilewati karena fail-fast; belum ada klaim lulus.
- Log PostgreSQL `Reconciliation exceeds net canonical source amount` berasal dari skenario M3C yang memang menguji rejection terhadap concurrent over-match; SQL assertion terkait selesai sukses dan bukan penyebab CI gagal.
- Koreksi: hapus inline suppression yang merujuk rule ESLint yang tidak dipasang. Jalankan ulang CI pada exact head baru; semua tahapan yang sebelumnya dilewati wajib diperiksa.
- **Status:** koreksi lint masuk ke perubahan berikutnya; Finance overview tetap belum CI-verified sampai seluruh job exact-head sukses.

### 9.371 — Koreksi resolusi import TSX Finance workspace pada CI #5074 (2026-12-26)

- CI #5074 pada exact head `671fcaaf9b0f3516ee70e387afa895dac4823c9f` lulus lint seluruh Rush projects dan build API/database. Web production build gagal karena `finance-workspace-view.tsx` mengimpor dua file TSX dengan ekstensi `.js`; webpack tidak me-resolve `./expense-management-view.js` maupun `./finance-overview-view.js`.
- Seluruh migration PostgreSQL 18.7, schema catalog, SQL behavior assertions, dan permission `finance.read` per-user-only berhasil. Browser E2E, Finance importer, backup/restore, typecheck, dan full Rush tests dilewati karena fail-fast; belum ada klaim lulus.
- Log PostgreSQL `Reconciliation exceeds net canonical source amount` tetap berasal dari skenario M3C concurrent over-match yang memang menguji rejection guard; SQL step terkait sukses.
- Koreksi: import antar-komponen TSX memakai path tanpa ekstensi, sesuai resolusi Next.js/webpack. Jalankan ulang CI pada exact head baru dan audit semua tahap yang sebelumnya dilewati.
- **Status:** koreksi import masuk ke perubahan berikutnya; Finance overview belum CI-verified sampai seluruh job exact-head sukses.

### 9.372 — Finance overview V1 tahap pertama — CI #5075 exact-head SUCCESS (2026-12-26)

- CI #5075 pada exact head `002101e773bc44bc5486419d1e5c2e288564ffbd` **SUCCESS**, 68/68 step selesai tanpa failure maupun skipped step.
- Bukti exact-head mencakup Prisma schema/client generation, PostgreSQL 18.7 seluruh migration, schema catalog assertions, seluruh SQL behavior assertions termasuk `finance.read` per-user-only, lint seluruh Rush projects, build API/database, build web, Chrome/browser E2E Owner Backup/Restore + CrewRoster + Departure Manifest + Permit, Finance reconciliation importer (import/replay/idempotency conflict), encrypted backup runtime, isolated restore/rollback/finalization, typecheck seluruh project, dan full Rush tests.
- Full Rush tests berjalan dengan `DATABASE_URL` PostgreSQL CI dan Vitest include `src/**/*.spec.ts`; Finance overview unit spec serta PostgreSQL integration smoke spec ikut dalam test scope. PostgreSQL integration smoke mengeksekusi seluruh query overview pada schema PostgreSQL aktual; tidak ada error SQL/transaction pada job.
- Finance overview tahap pertama kini **CI-verified**: GET read-only snapshot, per-currency metrics, status Booking, event date basis, effective participant due date, outstanding ACTIVE-only melalui canonical largest-remainder allocation, permission `finance.read` per-user-only, date filter Asia/Jakarta dari UI, dan Expense workspace existing tetap tersedia dengan create form sesuai permission.
- **Batas tetap terbuka:** Finance report endpoints/export job/worker/private encrypted artifact/download/expiry belum diimplementasikan; Expense category CRUD dan attachment lifecycle belum lengkap. Reconciliation status saat ini hanya mengklasifikasikan source dengan setidaknya satu ReconciliationRecord dalam rentang `reconciled_at`; source yang belum pernah memiliki record belum dihitung sebagai UNMATCHED. Klarifikasi date basis diperlukan sebelum memperluas definisi itu.
- CI #5073 (unsupported ESLint suppression) dan #5074 (TSX import extension) masing-masing telah diaudit, dikoreksi, dan ditutup oleh CI #5075. Pesan PostgreSQL M3C `Reconciliation exceeds net canonical source amount` tetap merupakan rejection guard yang diharapkan dalam concurrency test, bukan kegagalan job.
- **Status PR:** PR #177 tetap OPEN/DRAFT/UNMERGED pada branch `remediation/audit-findings-2026-12-20`; `main` tidak disentuh. CI sukses bukan bukti production deployment, UAT database klien, atau go-live.

### 9.373 — Expense Category CRUD V1 — implementasi awal, exact-head CI pending (2026-12-27)

- Menambahkan module API ExpenseCategory dengan route kanonis D5: GET `/admin/finance/expense-categories`, POST create, PUT update. GET memerlukan `finance.expense_category.read`; create/update memerlukan `finance.expense_category.manage`; seluruh mutasi cookie-authenticated memakai CSRF, no-store, actor-bound Idempotency-Key, immutable response snapshot, dan AuditEvent.
- `code` dinormalisasi uppercase, unik, dan tidak dapat diubah; `name` serta `isActive` dapat diperbarui dengan `expectedUpdatedAt` dan lock row `FOR UPDATE`. Kategori tidak dihapus; kategori nonaktif tetap tersedia untuk histori tetapi tidak dipakai untuk Expense baru.
- Migration additive mendaftarkan dua permission tanpa role-wide grant. SQL behavior assertion baru memverifikasi kedua permission ada dan tidak ada grant pada `role_permissions`; Admin harus menerima grant per-user dari Owner, Owner memakai authority guard yang berlaku.
- Finance UI menambahkan workspace kategori untuk akun dengan read + manage permission; form Expense memakai kategori aktif dari route kanonis. Category manager mendukung create, rename, activate/deactivate dan menampilkan error/conflict tanpa mengubah Expense historis.
- D5 menambahkan idempotency + optimistic concurrency pada PUT; D3 §14.2 menjelaskan lifecycle category; D8 memperjelas permission per-user. CI workflow mengeksekusi assertion permission baru.
- Unit tests mencakup normalization, idempotency replay/conflict, duplicate code, validation, stale update, not-found, dan audit. PostgreSQL integration smoke test membuat, replay, update/deactivate, lalu membaca kategori pada schema PostgreSQL nyata.
- **Status:** implementasi awal disusun pada basis exact head `9c49456155e8ed6aa685f300074b7857d11b64bc`; belum diklaim build/lint/typecheck/test/CI lulus. Perlu audit penuh exact-head CI, termasuk migration PostgreSQL, SQL permission assertions, API/web build, dan Finance integration tests. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.374 — Expense Category CRUD V1 — CI #5077 exact-head SUCCESS (2026-12-27)

- CI #5077 pada exact code head `3bbb7586fe30cb1ac9e4b82f850272eb9c4bc640` **SUCCESS**, seluruh 69/69 step selesai tanpa failed/skipped step.
- PostgreSQL 18.7 migration deploy dan schema catalog assertions lulus; SQL behavior assertions seluruhnya lulus termasuk permission `finance.expense_category.read` dan `finance.expense_category.manage` yang terbukti tidak memiliki role-wide grant.
- Lint seluruh Rush projects, build API/database, build web, browser E2E existing, Finance reconciliation importer (import/replay/idempotency conflict), encrypted backup runtime, isolated restore/rollback/finalization, typecheck seluruh Rush projects, dan full `rush test` lulus.
- Finance ExpenseCategory unit tests serta PostgreSQL integration smoke test berada pada test include `src/**/*.spec.ts` dengan `DATABASE_URL` PostgreSQL CI; keseluruhan test job selesai sukses. PostgreSQL integration smoke menguji create, replay idempotency snapshot, update nama, deactivation, dan list kategori.
- **Status:** Expense Category CRUD V1 tahap awal kini CI-verified. Ini belum menutup Finance reporting/export, Expense attachment lifecycle, atau UAT browser khusus Finance. PR #177 tetap OPEN/DRAFT/UNMERGED pada branch remediation; `main` tidak disentuh.

### 9.375 — Finance category workspace permission visibility — perbaikan UI (2026-12-27)

- Audit lanjutan setelah CI #5077/#5078 menemukan bahwa `FinanceWorkspaceView` sebelumnya hanya merender Expense workspace jika akun memiliki `finance.expense.read`. Admin yang secara sah diberi `finance.expense_category.read` + `finance.expense_category.manage` (atau `finance.expense.create` + category read) tetapi tidak memiliki Expense read tidak dapat membuka area yang diizinkan.
- Perbaikan: workspace kini dirender bila akun memiliki Expense read, atau kombinasi category read + category manage/create yang relevan. `ExpenseManagementView` hanya memanggil GET Expense bila `finance.expense.read` tersedia; category list hanya dipanggil bila `finance.expense_category.read` tersedia. Akun category-only dapat mengelola kategori tanpa request 403 ke Expense endpoint; akun create-only + category-read dapat mencatat Expense tanpa dipaksa membaca daftar Expense.
- Panel Expense list disembunyikan tanpa permission read; form create tetap memerlukan create + category read agar pemilihan kategori aktif dapat dilakukan. Category manager memerlukan read + manage untuk menampilkan data dan command.
- **Status:** perbaikan frontend dan audit dicatat pada basis latest docs head `b7c92d7510faba075cc8ef6130456d3a450afc85`; exact-head CI untuk perubahan baru masih pending. Tidak ada perubahan kebijakan bisnis/D1–D10. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.376 — Finance category workspace permission visibility — CI #5079 exact-head SUCCESS (2026-12-27)

- CI #5079 pada exact head `0292b5cd5ca28970cc3f26bc7c348befc14af0bb` **SUCCESS**, 69/69 step selesai tanpa failed/skipped.
- Migration/schema catalog, seluruh SQL assertions, lint, API/database build, web build, browser E2E existing, Finance importer, encrypted backup, isolated restore/rollback/finalization, typecheck, dan full Rush tests lulus.
- Frontend kini membuka Expense workspace bila akun memiliki salah satu jalur izin yang relevan: Expense read, atau category read + category manage/create. Expense list GET hanya dijalankan jika `finance.expense.read`; category list GET hanya dijalankan jika `finance.expense_category.read`. Admin kategori-only tidak perlu memiliki izin membaca Expense dan tidak memicu request yang ditolak.
- **Status:** perbaikan UI permission boundary CI-verified. Tidak ada perubahan D1–D10 atau policy bisnis. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.377 — Audit dan implementasi awal Finance report projections (2026-12-27)

- D3 §14.1 sudah memiliki sepuluh metrik kanonis dan basis tanggal yang berbeda. D5 §6.3 memiliki GET /admin/finance/reports/{reportKey} tetapi belum menyebut allowlist report key; runtime branch belum memiliki report controller/service atau report UI.
- Agar laporan tidak menghitung ulang angka secara berbeda, report projection menggunakan FinanceOverviewService.getOverview() sebagai satu-satunya source projection, lalu memilih tepat satu metric dan metricDateBase berdasarkan server-side allowlist. Semua report memakai snapshot PostgreSQL REPEATABLE READ READ ONLY, currency policy, date filters, dan dataAsOf yang sama dengan overview. Tidak ada SQL dinamis dari reportKey.
- Allowlist report key yang ditambahkan: booking-value, recognized-inflow, outstanding-obligation, refund-outflow, exceptional-refund-cash-out, payment-exception-return-cash-out, recorded-expenses, finance-adjustments, payment-exception-queue, reconciliation-status. Ini adalah proyeksi metrik agregat per currency/status; bukan row-level ledger atau laba-rugi.
- Permission finance.report.read dipisahkan dari finance.read, finance.report.export, dan finance.report.download; migration hanya mendaftarkan permission tanpa role-wide grant, dan CI assertion akan memastikan per-user only. UI report panel ditampilkan hanya untuk akun dengan permission tersebut.
- Export endpoints/worker/artifact tetap belum diimplementasikan. FinanceReportExportJob tidak dibuat pada tahap read-only report ini; D9 runtime worker lifecycle tetap prasyarat sebelum export.
- **Status:** implementasi report API/UI, allowlist, migration permission, tests, dan SQL assertion disiapkan pada basis head 852e1261e5fa7c6ae3d379d7bc655cf430ced402; exact-head CI masih pending. PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.378 — Finance report projections V1 — CI #5081 exact-head SUCCESS (2026-12-27)

- CI #5081 pada exact code head `bc402ad5e7e0840bfddece8b2500ac4a753deacc` **SUCCESS**, seluruh 70/70 step selesai tanpa failed/skipped.
- PostgreSQL 18.7 migrations/schema catalog dan seluruh SQL assertions lulus, termasuk `finance.report.read` per-user-only tanpa role-wide grant. Lint, API/database build, web build, browser E2E existing, Finance reconciliation importer, encrypted backup runtime, isolated restore/rollback/finalization, typecheck, dan full Rush tests lulus.
- Read-only report controller/service/UI tersedia untuk sepuluh allowlisted D3 §14.1 metric projections. Report mengambil satu canonical FinanceOverviewService REPEATABLE READ READ ONLY snapshot dan hanya memproyeksikan metric + date basis yang diminta; tidak menggandakan perhitungan, tidak menerima SQL/filter bebas, dan tidak menjumlahkan currency berbeda.
- Unit tests mencakup seluruh allowlist, canonical date basis, filter forwarding, dan invalid reportKey. PostgreSQL integration smoke test menjalankan report projection terhadap PostgreSQL CI schema aktual.
- **Batas:** report rows adalah agregat metrik per currency/status, bukan row-level ledger. Export job/worker/private encrypted artifact/download/expiry belum diimplementasikan; D9 runtime lifecycle tetap prasyarat. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.379 — Finance export runtime lifecycle contract (D4/D5/D8/D9/D10) (2026-12-27)

- CI #5082 pada docs head caf42361f650b3f265cd27140436e6cb9a82ac8c SUCCESS, 70/70 step tanpa failed/skipped; report code exact head #5081 telah terverifikasi 70/70 pada §9.378.
- Audit menemukan D4 target finance_report_export_jobs dan D5 route sudah ada, tetapi D9 belum mendefinisikan worker identity/DB capability, lease/fencing/retry, private artifact storage/encryption, requester-only stream, expiry, cleanup, observability, atau maintenance fence. Export worker belum boleh diaktifkan sebelum kontrak runtime ini tersedia.
- D9 kini menetapkan worker in-process bounded, dedicated DB login/role, read-only source finance access + scoped job update, max 1 concurrency, 120s lease/30s heartbeat, fencing token, max 3 attempts, retry backoff 30s/2m/10m, CSV UTF-8 only, max 5.000 aggregate rows, and no PII.
- Artifact: separate persistent private root outside media/backup, AES-256-GCM with versioned 32-byte secret, atomic encrypted file, SHA-256 encrypted artifact checksum, no public/signed URL, no plaintext on disk. expires_at starts after successful completion and TTL is 24 hours; download is authenticated private stream, requester-only, fresh MFA + reason, and expiry is checked against database time before storage access.
- Worker is registered with RuntimeWorkloadCoordinator and pauses/drains during backup/restore; stale leases recover only after Post-Restore Verification. D4/D5/D8/D10 are synchronized with the runtime lifecycle.
- **Status:** this is a technical runtime contract and bounded V1 export scope, not production readiness evidence. Implementation still pending: additive schema/migration, dedicated DB role provisioning, worker/database/storage adapter, API job/status/download, export UI, PostgreSQL/concurrency/security/restore tests. PR #177 remains OPEN/DRAFT/UNMERGED; main untouched.

### 9.380 — Finance export runtime contract — CI #5083 exact-head SUCCESS (2026-12-27)

- CI #5083 pada exact docs head `84cbe87b1e9728d70caeaa55427927512f584918` **SUCCESS**, 70/70 step tanpa failed/skipped.
- D4/D5/D8/D9/D10 contract untuk Finance export sudah melewati lint/build/typecheck/full Rush tests dan seluruh migration/schema/SQL assertions yang ada. Commit ini menyempurnakan provisioning role group vs login, serta menegaskan artefak export ephemeral tidak dibackup dan semua job/file diinvalidasi saat restore sebelum worker resume.
- **Status:** runtime contract telah diselaraskan; export code masih belum ada. Implementasi harus mengikuti expiry 24 jam setelah SUCCEEDED, authenticated requester-only CSV stream, dedicated DB role, AES-256-GCM private artifact, lease/fencing/retry, dan backup/restore invalidation. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` untouched.

### 9.381 — FinanceReportExportJob persistence foundation (2026-12-27)

- PR #177 latest head `980ca890168c9f4b9eb1ac1df2dacf0f391a81b1` telah diaudit; exact-head CI #5084 **SUCCESS** (70/70). Finance report projection, category CRUD, category-only permission boundary, dan docs runtime export contract semuanya terverifikasi pada head tersebut.
- Tahap implementasi berikutnya menambahkan additive PostgreSQL `finance_report_export_jobs` persistence dengan FK requester/idempotency, immutable request/scope/filter/metric snapshots, reportKey/output allowlist, bounded attempt/row count, lease/fencing fields, requester/claim/expiry indexes, private storage-key namespace, dan DB lifecycle/immutability trigger.
- Migration foundation ini belum mengaktifkan worker, belum membuat API export/download, dan belum memprovisikan dedicated database login/role atau encryption key. Worker tidak boleh dinyalakan sampai DB capability, private encrypted artifact adapter, requester-only download, expiry/cleanup, restore invalidation, serta full concurrency/security tests selesai.
- **Status:** schema foundation disusun pada basis latest head `980ca890168c9f4b9eb1ac1df2dacf0f391a81b1`; exact-head CI belum dijalankan. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.382 — Finance export persistence foundation — CI #5085 exact-head SUCCESS (2026-12-27)

- CI #5085 pada exact head `7f5596cda4997b549cf89510f044215f37459ba5` **SUCCESS**; run selesai dengan conclusion `success`.
- Migration additive `finance_report_export_jobs`, schema mapping, DB immutability/lifecycle behavior assertions, serta seluruh job CI yang berlaku pada commit tersebut telah lulus. Ini memverifikasi fondasi persistence, bukan worker atau endpoint export.
- Audit source pada exact head menegaskan report projection yang tersedia masih hanya `GET /admin/finance/reports/:reportKey`; belum ada create/status/download controller, worker registration, artifact storage adapter, atau dedicated DB role provisioning.
- `RuntimeWorkloadCoordinator` saat ini mengoordinasikan worker terdaftar untuk pause/resume, tetapi Finance export worker belum terdaftar. Runtime maintenance marker berada pada private backup root; export artifact wajib menggunakan root privat terpisah dan tidak boleh ikut backup.
- Model job menyediakan status, lease owner/token/until, attempt count, next attempt, snapshot filters/scope/date basis, row count, storage key/checksum, failure code, completion/expiry, dan requester/idempotency relations. Implementasi wajib menggunakan atomic claim dengan fencing token; worker lama tidak boleh menyelesaikan job setelah lease diganti.
- **Urutan implementasi berikutnya:** (1) verifikasi additive migration dan dedicated least-privilege PostgreSQL login/role provisioning; (2) private storage adapter dengan AES-256-GCM, atomic write, checksum, symlink/path traversal defense, serta key versioning; (3) worker bounded max concurrency 1, lease 120s/heartbeat 30s, retry 30s/2m/10m dan max 3 attempts; (4) CSV dari allowlisted aggregate report projection tanpa PII dan batas 5.000 rows; (5) create/status/requester-only MFA fresh step-up download endpoints; (6) expiry 24 jam setelah SUCCEEDED, cleanup, AuditEvent, restore invalidation dan maintenance pause/drain; (7) PostgreSQL concurrency, stale fencing, authorization, encryption tamper, filesystem, expiry, restore, dan full CI.
- Tidak ada worker atau endpoint yang diaktifkan pada tahap ini; belum ada klaim export production-ready. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.383 — Finance export worker integration boundary audit (2026-12-27)

- Exact branch head `c561d2fa3bf5e6c78447d416d4f61b0c5a21a90b` diverged from the previously recorded audit only by the export persistence/contract commits; CI #5086 on this exact head is SUCCESS.
- Source audit of `RuntimeWorkloadCoordinator` confirms its worker list is constructor-injected and explicit. Finance export is not yet registered. `SystemBackupModule` owns the coordinator and currently imports IdentityAccess, Media, Payment, and WhatsApp modules; a Finance export worker must be made visible to that module without introducing a Nest module cycle.
- `FinanceOverviewModule` currently owns read-only overview/report controller/service only. It has no export job controller/service/worker/provider. `app.module.ts` imports FinanceOverviewModule and SystemBackupModule independently; the next implementation must define one acyclic module ownership plan before adding provider imports.
- `RuntimeMaintenanceService` exposes a durable cross-process marker and request drain, while `RuntimeWorkloadCoordinator` pauses registered workers before backup/restore. Export worker must join this same pause/drain fence, and on resume must first invalidate all ephemeral export jobs/artifacts after restore before claiming work. It must not rely only on process-local booleans.
- Current export-job migration contains requester and idempotency foreign keys plus lifecycle/lease columns, but repository tree has no dedicated export DB role provisioning command, SQL bootstrap artifact, or deployment verification. A Prisma query made by the API service account would not satisfy D9 least-privilege worker identity. The implementation must provide an explicit installation provisioning path and fail closed when the dedicated worker credential is missing; never silently fall back to the general API database URL.
- No Finance export storage root/key adapter exists. The next storage milestone must validate a dedicated absolute root outside application release, media root, and backup root; reject symlink/path traversal; enforce 0700 directories/0600 files; write AES-256-GCM authenticated ciphertext atomically; bind AAD to installation/job/report identity; return only opaque storage keys; verify checksum and authentication before streaming; and delete artifacts safely on expiry/restore.
- **Decision for implementation sequence:** first implement/test private encrypted artifact storage as an isolated adapter; next add dedicated DB-role provisioning + atomic lease/fencing repository; then worker and acyclic maintenance registration; finally create/status/download endpoints and UI. Do not expose export endpoints or start a worker before all four are complete.
- **Status:** this is a source-level architecture/security audit only; no export runtime code is claimed in this increment. PR #177 remains OPEN/DRAFT/UNMERGED; `main` untouched.

### 9.384 — Finance export private encrypted artifact adapter (2026-12-27)

- CI #5086 pada exact head `35206315ab838931a4dca83a59f42a435e7c3bf1` **SUCCESS** sebelum increment ini.
- Ditambahkan `FinanceExportArtifactStorage`: private absolute root wajib dikonfigurasi dan path-nya harus terpisah dari application release, `MEDIA_STORAGE_ROOT`, dan `BACKUP_STORAGE_ROOT`; tidak ada fallback ke media/public storage.
- Payload disimpan sebagai AES-256-GCM envelope dengan key version v1/v2, nonce/tag, AAD yang mengikat installation/job/report identity, opaque random storage key, SHA-256 checksum encrypted envelope, create-only temp file + fsync + hard-link, file mode 0600 dan root mode 0700. Read memverifikasi checksum sebelum GCM authentication; delete hanya menerima opaque key dan idempotent.
- Unit tests mencakup ciphertext-only round-trip, wrong AAD, checksum tamper, missing key, path traversal, root overlap, symlink rejection, dan deletion.
- **Batas:** adapter belum diregistrasikan ke module atau digunakan worker/API; dedicated DB role, lease/fencing, expiry lifecycle, restore invalidation, dan endpoint belum dibuat. Tidak ada export yang diaktifkan atau klaim production-ready. Exact-head CI increment ini masih pending. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` untouched.

### 9.385 — Finance export storage CI typecheck correction (2026-12-27)

- CI #51998994219 pada `95e8003a35804815d26af50b60e55af8aa092911` gagal hanya pada tahap `rush typecheck`: `finance-export-artifact-storage.service.spec.ts(12,228)` TS2532 karena indexed Buffer byte dianggap mungkin `undefined` oleh strict indexed access. Database dan web typecheck berhasil; lint, API/web build, migration/schema assertions, seluruh PostgreSQL behavioral assertions, browser E2E, reconciliation importer, serta backup/restore integration steps sebelumnya sukses. Test suite dilewati karena workflow menghentikan urutan setelah typecheck gagal.
- Log PostgreSQL juga memuat `Reconciliation exceeds net canonical source amount` dari skenario concurrent settlement negatif; assertion step M3C concurrent source locking tetap SUCCESS, sehingga ini expected rejected transaction, bukan failure tambahan.
- Perbaikan: assignment byte pada tamper-test menggunakan non-null assertion eksplisit pada indeks Buffer yang sudah diketahui valid. Tidak mengubah production logic atau kontrak.
- CI ulang diperlukan untuk membuktikan perbaikan dan menjalankan test suite yang sebelumnya dilewati. Belum ada klaim CI sukses.

### 9.386 — Finance export storage correction CI verified and hardening audit (2026-12-27)

- CI #5089 (run ID `52000698882`) pada exact head `9790ae10124201e406d462b52b14ede52897b148` **SUCCESS**. Seluruh job `Build, lint, typecheck and test` selesai dengan conclusion success; migration/schema catalog, seluruh PostgreSQL behavior assertions termasuk export-job persistence, lint, API/database build, web build, browser E2E, reconciliation importer, encrypted backup/restore integration, typecheck, dan full Rush tests lulus.
- Koreksi TS2532 pada tamper-test hanya memperbaiki strict indexed Buffer access. CI exact-head sekarang membuktikan tahap test suite yang sebelumnya terlewati ikut dijalankan.
- Audit ulang implementasi `FinanceExportArtifactStorage` menemukan hardening yang masih wajib sebelum adapter dipakai worker: (1) `lstat()` lalu `readFile(path)` memiliki TOCTOU dan tidak mengikat file descriptor yang diperiksa dengan file yang dibaca; (2) hanya root terakhir yang diperiksa, sedangkan ancestor path belum diverifikasi terhadap symlink; (3) `mkdir({recursive:true})` dan `chmod(0700)` otomatis mengubah filesystem saat runtime, bukan memverifikasi direktori yang telah diprovisikan; (4) read belum memverifikasi file mode/owner melalui descriptor.
- Tindak lanjut storage harus memakai direktori privat yang diprovisikan eksplisit, memverifikasi komponen path/realpath dan ownership/mode, membuka artifact dengan no-follow semantics, lalu memeriksa regular-file/mode/owner melalui `fstat` pada descriptor yang sama sebelum membaca. Delete juga perlu perlindungan descriptor/path race yang sesuai platform. Pertahankan create-only atomic write, AES-256-GCM AAD, checksum ciphertext, dan opaque key.
- **Status:** CI typecheck correction terverifikasi; adapter tetap belum diregistrasikan/dipakai. Dedicated DB role/provisioning, atomic claim + fencing repository, worker/maintenance integration, requester-only API, expiry/cleanup, restore invalidation, dan security/concurrency tests masih belum selesai. Tidak ada export worker/endpoint yang diaktifkan atau klaim production-ready. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.387 — Finance export artifact filesystem hardening increment (2026-12-27)

- Storage adapter kini tidak membuat atau mengubah permission root secara otomatis. `FINANCE_EXPORT_STORAGE_ROOT` harus sudah diprovisikan oleh deployment sebagai direktori owner-only (0700), dimiliki oleh UID proses API/worker, dan berada pada path yang seluruh komponennya bukan symlink. Root yang hilang, permissive, symlinked, atau bukan milik service UID ditolak (fail closed).
- Pembacaan artifact tidak lagi memakai pola `lstat(path)` lalu `readFile(path)`. Adapter membuka path dengan `O_NOFOLLOW | O_NONBLOCK`, memeriksa regular-file, UID, mode 0600, dan ukuran melalui `fstat` pada descriptor yang sama, lalu membaca dari descriptor tersebut. Ini menghilangkan race penggantian file antara pemeriksaan metadata dan pembacaan konten.
- File baru tetap dibuat create-only dengan mode 0600, diverifikasi melalui descriptor, di-fsync, dipublikasikan memakai hard-link atomik, lalu direktori di-fsync. Root descriptor dibuka dengan `O_DIRECTORY | O_NOFOLLOW` dan diverifikasi ulang. Delete hanya menerima opaque key dan memeriksa file melalui no-follow descriptor sebelum unlink; direktori owner-only menjadi boundary terhadap proses lain.
- Unit tests diperluas untuk memastikan root symlink dan root dengan permission terlalu terbuka ditolak. Test fixture kini memprovisikan private root secara eksplisit, sesuai perilaku deployment yang fail-closed.
- **Batas audit:** ancestor path diperiksa satu per satu dengan lstat sebelum operasi dan root descriptor diverifikasi ulang; deployment tetap harus membuat root pada trusted filesystem/path yang tidak dapat dimodifikasi pihak tak berwenang. Platform runtime harus mendukung `O_NOFOLLOW` dan `O_DIRECTORY` (target deployment Linux). Race penggantian nama direktori oleh aktor dengan UID yang sama berada di luar boundary isolasi OS ini dan perlu dikendalikan melalui ownership/provisioning host.
- **Status:** perubahan source dan tests dibuat pada commit `4b8ce1e985d524a15e35dd4ab717e05630778b18`; exact-head CI belum tersedia saat catatan ini dibuat. Adapter tetap belum diregistrasikan/dipakai. Dedicated DB role/provisioning, atomic claim + fencing, worker/maintenance integration, API, expiry/cleanup, restore invalidation, dan end-to-end security/concurrency tests masih belum selesai. Tidak ada worker/endpoint export aktif atau klaim production-ready. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

- Follow-up pada `08b8a70a639998aec587a946c1c5d532c57fa2a1`: pembukaan symlink dengan `O_NOFOLLOW` diklasifikasikan sebagai invalid artifact (bukan generic read failure), agar contract test dan observability membedakan objek symlink dari kegagalan I/O biasa. Perubahan ini termasuk dalam validasi exact-head CI berikutnya.

### 9.388 — Finance export artifact storage lint correction and mode-check hardening (2026-12-27)

- CI #5095 pada PR merge ref untuk head `fc442c0d352e20040df38a515329b9a462b2de30` gagal pada `rush lint`: satu parsing error akibat literal backslash-`n` yang tertinggal di spec, dan satu unused import `dirname` pada adapter. Seluruh migration, schema catalog, serta SQL behavioral assertions sebelum lint berhasil; job menghentikan urutan sehingga build, browser E2E, typecheck, dan full Rush tests berstatus skipped, bukan gagal.
- Log PostgreSQL mencatat `Reconciliation exceeds net canonical source amount` dari skenario negatif M3C concurrent source locking; step assertion terkait tetap SUCCESS, sehingga error tersebut merupakan rejection yang memang diuji, bukan kegagalan CI tambahan.
- Koreksi lint: newline literal pada spec diganti dengan newline aktual dan import `dirname` yang tidak dipakai dihapus.
- Audit pada source yang sama menemukan pemeriksaan mode di `openVerifiedRoot` masih memiliki precedence bitwise/comparison yang salah. Ekspresi diperbaiki menjadi `(info.mode & 0o777) !== DIRECTORY_MODE`, sehingga mode root 0700 benar-benar diverifikasi.
- Perubahan ini belum dianggap terverifikasi sampai CI exact-head berikutnya menjalankan kembali lint, build, typecheck, dan full test suite.
- **Status:** storage adapter tetap belum diregistrasikan/dipakai worker/API. Dedicated DB role/provisioning, atomic lease/fencing, worker/maintenance integration, requester-only API, expiry/cleanup, restore invalidation, dan end-to-end security/concurrency tests masih terbuka. Tidak ada export worker/endpoint aktif atau klaim production-ready. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.389 — Finance export artifact mode typecheck correction (2026-12-27)

- CI #5096 pada exact head `56cf357bad923c121a45680be654031bd362621f` gagal saat `rush build --to @zirocraft/travel-api`, bukan pada lint. `rush lint`, Prisma schema validation, migration, schema catalog, dan seluruh SQL behavioral assertions sampai Finance export job persistence berhasil.
- Error tunggal: TypeScript TS2365 pada `assertPrivateFile`, karena tipe `FileHandle.stat()` mengekspos `mode` sebagai `number | bigint`, sedangkan bitwise mask menggunakan number. Build API gagal; web build, browser E2E, reconciliation importer, backup/restore integration, typecheck penuh, dan test suite dilewati oleh urutan workflow. Tidak ada bukti failure tambahan dari job yang dilewati.
- PostgreSQL mencatat `Reconciliation exceeds net canonical source amount` dari skenario negatif concurrent reconciliation; step M3C terkait SUCCESS sehingga ini expected guard rejection, bukan failure tambahan.
- Perbaikan menggunakan `Number(info.mode)` sebelum permission mask pada pemeriksaan descriptor file dan root descriptor, menjaga semantik mode bit sekaligus kompatibel dengan tipe stat number/bigint.
- Exact-head CI berikutnya wajib menjalankan ulang build, web/E2E, typecheck, dan seluruh test suite; belum ada klaim sukses.
- **Status:** adapter belum diregistrasikan/dipakai worker/API. Dedicated DB role/provisioning, atomic lease/fencing, worker/maintenance integration, requester-only API, expiry/cleanup, restore invalidation, dan end-to-end security/concurrency tests tetap terbuka. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.390 — Finance export queue-only database identity and fenced lease functions (2026-12-27)

- Exact-head CI \`2605cbdbda406d2da59fe53bf8d618182bff5ff2\` **SUCCESS**; PR #177 remains OPEN/DRAFT/UNMERGED.
- Added database-owned \`SECURITY DEFINER\` operations for atomic job claim, lease renewal, completion, and failure/retry. Functions pin \`search_path\` to \`pg_catalog, public\`; PUBLIC execution is revoked. Queue worker login is intended to receive EXECUTE only, never direct table DML.
- Claim uses \`FOR UPDATE SKIP LOCKED\`, creates a fresh random fencing token per claim, bounds leases to 30–300 seconds, and terminalizes expired jobs that already exhausted the three-attempt cap. Renewal/completion/failure require current worker ID + lease token and an unexpired lease.
- Added explicit installation provisioning SQL for \`nun_finance_export_worker\`, a NOINHERIT/NOSUPERUSER/NOCREATEDB/NOCREATEROLE/NOREPLICATION login. Password is set interactively using psql \`\\password\`, not embedded in source. Grants are limited to schema usage and four queue functions.
- PostgreSQL behavior assertions exercise claim, stale-token rejection, renewal, retry/reclaim, old-worker rejection, and completion. CI must verify function security and lifecycle behavior.
- **Important access boundary:** this identity can only operate the export queue. It does not read Finance source tables. A separate least-privilege report projection/read boundary is still required before CSV generation; do not grant this queue role broad Finance SELECT or reuse the general API database URL. Worker registration, report-reader identity/views, maintenance integration, endpoints, and UI remain unimplemented.

### 9.391 — Finance export report-reader least-privilege boundary (2026-12-27)

- Exact-head CI #5099 pada commit `5ff2f2bc6cf952cce8c03a2e0bd705ec5b2355a2` **SUCCESS**; job lint, build, typecheck, dan test berhasil.
- Provisioning kini menyiapkan identitas terpisah `nun_finance_export_reader`; role antrean `nun_finance_export_worker` tetap hanya menerima EXECUTE pada empat fungsi lease/queue.
- Reader menerima SELECT tingkat kolom saja pada field minimum yang dipakai sepuluh proyeksi Finance: booking/snapshot, payment, refund, expense, adjustment, reconciliation, obligation, participant allocation, dan assignment. Tidak ada grant table-wide SELECT, DML, role membership, BYPASSRLS, atau akses kolom identitas/kontak/secret.
- SQL behavior assertion memeriksa atribut login, tidak adanya role membership dan hak tulis, keberadaan kolom allowlist, serta menolak akses ke kolom bernama email/phone/WhatsApp/name/NIK/address/token/secret/payload/password/ciphertext/recipient.
- **Batas implementasi:** provisioning dan privilege boundary telah disiapkan, tetapi report-reader belum dihubungkan ke proses worker. Perlu validasi query laporan memakai koneksi reader, termasuk outstanding dan reconciliation. Kredensial reader harus terpisah dari queue worker dan API.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh. Tidak ada export worker/endpoint aktif atau klaim production-ready.

### 9.392 — Finance export reader allowlist query cross-check (2026-12-27)

- Audit silang terhadap seluruh sepuluh report projection menemukan satu kolom yang diperlukan queue report, `PaymentException.received_amount`, belum masuk allowlist reader walaupun metrik Payment Exception Queue mengagregasikannya.
- Provisioning grant diperbaiki menjadi SELECT kolom `received_amount` secara eksplisit; SQL catalog assertion kini memverifikasi grant tersebut. Tidak ada table-wide grant yang ditambahkan.
- Temuan ini berasal dari pencocokan query source Finance dengan allowlist kolom, bukan kegagalan CI. Exact-head CI setelah koreksi tetap wajib.
- Report reader masih belum dipakai worker. Query execution dengan identitas reader, worker lifecycle/maintenance, API, expiry/cleanup, dan restore invalidation tetap terbuka.

### 9.393 — Execute Finance report source probes as the restricted reader (2026-12-27)

- Exact-head CI #5101 pada commit `6dc0409f3c0013eca090fd6ba2eddfa10ff4052f` **SUCCESS**.
- SQL behavior suite diperkuat agar menjalankan proyeksi sumber untuk seluruh sepuluh report dengan `SET ROLE nun_finance_export_reader` dan `LIMIT 0`. Ini memverifikasi bahwa join/kolom yang dipakai query benar-benar dapat dibaca role tersebut, tanpa mengandalkan data fixture.
- Assertion juga menolak table-wide SELECT pada tabel sumber penting; akses tetap pada column-level grants. Pemeriksaan kolom sensitif dijalankan lagi setelah query probes.
- Ini masih pengujian privilege/query compatibility, bukan worker yang sudah terhubung. Worker queue/reader terpisah, pause/drain Backup–Restore, expiry/cleanup, dan restore invalidation belum diimplementasikan.

### 9.394 — Finance export dedicated database connection boundary (2026-12-27)

- Ditambahkan FinanceExportDatabaseConnections sebagai pemilik dua Prisma client yang terpisah: FINANCE_EXPORT_WORKER_DATABASE_URL untuk antrean dan FINANCE_EXPORT_READER_DATABASE_URL untuk proyeksi Finance. Tidak ada fallback ke DATABASE_URL.
- Kedua URL wajib tersedia bersama. Jika keduanya tidak dikonfigurasi, koneksi export tetap nonaktif agar instalasi yang belum memprovisikan worker tidak terganggu; konfigurasi parsial gagal saat startup.
- Setelah koneksi, service memeriksa current_user dan hanya menerima nun_finance_export_worker untuk queue serta nun_finance_export_reader untuk reader. Identitas yang salah menutup kedua koneksi dan menggagalkan startup.
- Service menyediakan akses client yang fail-closed serta pause/disconnect dan resume/reconnect untuk integrasi maintenance berikutnya. Provider diekspor oleh FinanceOverviewModule, tanpa mengubah PrismaService atau endpoint Finance yang berjalan.
- Unit tests mengunci nama role, pemisahan identitas, dan penolakan role yang salah atau kosong.
- Batas: koneksi ini belum dipakai worker, belum ada heartbeat/polling/CSV generation, dan belum dimasukkan ke RuntimeWorkloadCoordinator. Restore invalidation, API, expiry/cleanup, dan deployment secret provisioning tetap terbuka. Belum ada klaim export production-ready. PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.395 — Finance report projection on dedicated reader connection (2026-12-27)

- FinanceOverviewService kini menerima client database eksplisit untuk menjalankan snapshot Finance read-only yang sama; jalur API lama tetap menggunakan PrismaService dan tidak berubah.
- FinanceReportService menambahkan jalur `getReportFromReader` yang memakai koneksi reader yang dipasok pemanggil. Allowlist report, date basis, perhitungan, dan bentuk hasil tetap satu implementasi bersama; tidak ada duplikasi SQL atau fallback ke DATABASE_URL.
- Unit tests memverifikasi snapshot repeatable-read/read-only dapat dijalankan melalui client eksplisit dan report projection benar-benar memilih reader, bukan client API.
- Ini belum mengaktifkan worker. Perlu integration test PostgreSQL dengan identitas reader terprovisi dan pengaitan worker ke RuntimeWorkloadCoordinator/maintenance fence sebelum CSV generation atau endpoint dibuat.
- PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.396 — Finance export connections join Backup/Restore maintenance fence (2026-12-27)

- `RuntimeWorkloadCoordinator` kini menerima `FinanceExportDatabaseConnections` dan memasukkannya ke siklus pause/resume worker yang sudah dipakai Backup/Restore.
- `SystemBackupModule` mengimpor `FinanceOverviewModule` untuk menyediakan koneksi tersebut. Arah dependency tetap satu arah: FinanceOverviewModule tidak mengimpor SystemBackupModule, sehingga tidak membentuk module cycle.
- Pause dilakukan setelah worker operasional lain dihentikan; koneksi queue dan reader kemudian diputus. Resume dilakukan setelah worker yang ada, dan bila salah satu resume gagal coordinator kembali mencoba pause seluruh workload agar maintenance fence tidak terbuka setengah jalan.
- Koneksi export tetap nonaktif bila dedicated credentials belum dikonfigurasi. Belum ada polling/export worker, sehingga integrasi ini hanya menutup koneksi database khusus saat maintenance.
- CI exact-head diperlukan untuk memastikan dependency injection/module graph dan seluruh Backup/Restore tests. Restore invalidation untuk job/artifact export tetap belum ada.
- PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.397 — Finance export startup respects durable maintenance marker (2026-12-27)

- Audit jalur restart Restore menemukan bahwa koneksi khusus Finance Export bisa terbuka saat aplikasi startup walaupun marker maintenance masih aktif dan Restore menunggu Owner sign-off.
- `FinanceExportDatabaseConnections.onModuleInit` kini memeriksa marker durable melalui `isRuntimeMaintenanceActive()`. Jika aktif, kedua client tetap tidak dibuat/terhubung dan service ditandai paused.
- Koneksi hanya dibuka kembali melalui `resumeAfterMaintenance()` yang dipanggil RuntimeWorkloadCoordinator ketika alur maintenance memasuki resume. Marker fase `RESUMING` tetap mengikuti semantik helper database yang sudah dipakai worker lain.
- Unit tests mencakup startup saat maintenance aktif dan reconnect hanya melalui coordinator. Ini mencegah koneksi Finance reader/queue melintasi jendela Restore yang masih dikarantina.
- Exact-head CI wajib memvalidasi perubahan ini beserta integrasi coordinator. Restore invalidation untuk job/artifact Finance export masih belum diimplementasikan.
- PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.398 — Finance export maintenance disconnect must be confirmed (2026-12-27)

- Audit siklus maintenance menemukan `disconnect()` sebelumnya menelan rejection dari kedua Prisma client melalui `Promise.allSettled`. Hal ini dapat membuat Backup/Restore melanjutkan operasi walaupun salah satu koneksi belum terkonfirmasi tertutup.
- Disconnect kini mencoba menutup kedua client, tetapi melempar error bila salah satu gagal. Referensi client dipertahankan untuk retry; koneksi baru ditolak selama status disconnect lama belum terkonfirmasi.
- Kegagalan saat startup/validasi role juga hanya membersihkan referensi setelah kedua client berhasil ditutup. Maintenance coordinator akan menghentikan proses bila disconnect tidak dapat dipastikan, sehingga tidak melanjutkan restore dengan koneksi export yang mungkin masih aktif.
- Unit test mencakup kegagalan disconnect, akses fail-closed, pencegahan reconnect sebelum cleanup terkonfirmasi, dan retry disconnect.
- Exact-head CI masih diperlukan untuk validasi. PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.399 — Fix TypeScript strict-index access in maintenance coordinator test (2026-12-27)

- CI #5110 mengidentifikasi satu kegagalan typecheck: akses `workers[7]` dianggap mungkin `undefined` karena strict indexed access.
- Test kini menggunakan non-null assertion pada indeks worker yang memang dibentuk dari array tetap berukuran delapan; tidak mengubah perilaku runtime maupun melonggarkan konfigurasi TypeScript.
- Semua tahap sebelum typecheck pada exact head sebelumnya berhasil, termasuk lint, build, PostgreSQL assertions, browser E2E, serta backup/restore. Test suite penuh menunggu typecheck ulang.
- PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.400 — Finance export storage key matches persisted job contract (2026-12-27)

- Audit lintas storage adapter dan PostgreSQL lease function menemukan mismatch kontrak: adapter sebelumnya mengembalikan filename opaque saja, sedangkan constraint tabel dan fungsi `complete_finance_report_export_job` hanya menerima key dengan prefix `private/finance-report-exports/`. Worker kelak akan gagal menyelesaikan job walaupun artifact berhasil dienkripsi dan disimpan.
- Storage adapter kini mengembalikan key ber-prefix sesuai kontrak DB, tetapi hanya menerima namespace tersebut saat read/delete. Prefix dipetakan ke satu filename tervalidasi di root privat; tidak membuat subdirectory tambahan dan tidak membuka traversal.
- Test diperbarui untuk memverifikasi format key persisted, round-trip ciphertext, penolakan namespace asing/traversal, serta operasi filesystem pada filename di root privat.
- Perubahan ini menutup mismatch kontrak sebelum worker diaktifkan. Worker, lifecycle maintenance, expiry/restore invalidation, dan integration tests role nyata tetap menjadi pekerjaan berikutnya.
- PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.401 — Koreksi validasi filename pada namespace Finance export (2026-12-27)

- Review pasca-commit menemukan pola regex pada helper path menerima escape berlebih setelah pembentukan patch. Pola tersebut tidak merepresentasikan ekstensi `.enc` / `.tmp` yang dimaksud dan berpotensi menolak penulisan artifact.
- Regex diperbaiki dan test symlink diselaraskan dengan format storage key ber-prefix (filesystem tetap menyimpan basename di root privat).
- Validasi CI exact-head setelah koreksi ini wajib sebelum melanjutkan worker.
- PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.402 — Finance export completion timestamp must satisfy exact retention invariant (2026-12-27)

- CI #5113 gagal pada PostgreSQL lifecycle constraint setelah fungsi completion mengisi `completed_at` dan `expires_at` menggunakan dua pemanggilan `clock_timestamp()`. Perbedaan mikrodetik membuat `expires_at` tidak persis sama dengan `completed_at + 24 hours`, sehingga status `SUCCEEDED` ditolak oleh constraint.
- Fungsi kini mengambil satu timestamp completion dan menggunakannya untuk kedua kolom. Ini mempertahankan retensi 24 jam secara deterministik tanpa melonggarkan constraint.
- Behavior test worker ditambah pemeriksaan status, pelepasan lease, key artifact, dan persamaan expiry yang persis setelah completion.
- CI #5113 hanya gagal pada step assertion worker lease/fencing; langkah berikutnya dilewati karena fail-fast. Log PostgreSQL reconciliation exception yang terlihat di teardown berasal dari negative/concurrency assertion sebelumnya dan bukan penyebab job gagal.
- Exact-head CI setelah perubahan ini wajib. PR #177 tetap OPEN/DRAFT/UNMERGED; main tidak disentuh.

### 9.403 — Audit keselarasan Finance Export worker identity dan runtime contract (2026-12-27)

- Setelah CI #5115 pada exact head `7ce090d235fdc0e3c082e3ea0b3745da09bb493b` SUCCESS, audit silang D9 dengan migration dan provisioning menemukan kontrak runtime lama masih menyebut satu login `FINANCE_REPORT_EXPORT_DATABASE_URL` dengan akses SELECT/UPDATE job dan INSERT AuditEvent.
- Implementasi fondasi yang benar-benar ada menggunakan dua identitas terpisah: `nun_finance_export_worker` hanya EXECUTE empat SECURITY DEFINER lease functions; `nun_finance_export_reader` hanya column-level SELECT pada proyeksi laporan. Keduanya diverifikasi melalui `current_user`; tidak ada akses langsung tabel job/source atau AuditEvent dari queue role.
- D9 §6.3 diselaraskan dengan dua URL dedicated, installation ID untuk AAD, storage root, dan encryption key. Jalur AuditEvent untuk outcome worker dicatat sebagai blocker aktivasi yang harus diselesaikan tanpa memperluas privilege role secara langsung.
- Ini adalah sinkronisasi dokumentasi berdasarkan migration/provisioning yang sudah ada; belum mengaktifkan worker dan belum menambah runtime behavior. Berikutnya implementasikan worker bounded dan selesaikan jalur audit, expiry/cleanup, restore invalidation, serta PostgreSQL integration tests sebelum endpoint/UI.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.404 — Finance Export terminal outcomes audited atomically (2026-12-27)

- Fondasi role terpisah pada §9.403 belum memiliki jalur AuditEvent yang dapat dipakai queue role tanpa memberi akses INSERT langsung ke `audit_events`.
- Migration forward-only `20261227050000_finance_report_export_worker_audit` mengganti fungsi claim/complete/fail SECURITY DEFINER agar outcome SUCCEEDED dan FAILED (termasuk lease recovery setelah attempts habis) menulis AuditEvent dalam transaksi yang sama dengan perubahan lifecycle.
- Audit actor adalah SYSTEM_WORKER dengan actor_reference worker ID; metadata hanya reportKey, attemptCount, rowCount atau failureCode/failureStage. Storage key, checksum, filters, requester PII, dan secret tidak disalin.
- Queue role tetap hanya EXECUTE fungsi; tidak diberi SELECT/INSERT/UPDATE/DELETE langsung pada job atau AuditEvent. Test PostgreSQL memverifikasi atomic success audit dan terminal failure audit setelah tiga attempts.
- Worker runtime, heartbeat, retry orchestration, expiry/cleanup, restore invalidation, dan API/UI belum diaktifkan. Exact-head CI wajib memvalidasi migration dan assertion baru.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.405 — Tegaskan tidak ada privilege langsung AuditEvent untuk Finance queue role (2026-12-27)

- Review test SQL pasca-implementasi audit atomik menambahkan assertion eksplisit bahwa `nun_finance_export_worker` tidak memiliki INSERT/UPDATE/DELETE pada `audit_events`. Audit hanya terjadi sebagai efek samping terkontrol dari fungsi lease SECURITY DEFINER.
- Assertion melengkapi probe yang memverifikasi AuditEvent success dan terminal failure, sehingga CI akan menangkap regresi privilege langsung sekalipun fungsi audit tetap berjalan.
- Perubahan test-only; validasi exact-head tetap menunggu. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.406 — Finance export currency scope follows completed report snapshot (2026-12-27)

- Audit lifecycle menemukan `currency_scope` sebelumnya diperlakukan sebagai immutable request snapshot oleh trigger, padahal kontrak D9 menyatakan nilainya harus mencatat currency yang benar-benar muncul pada hasil export. Completion function lama juga tidak menerima nilai tersebut, sehingga field akan selalu kosong/default dan tidak sesuai isi CSV.
- Migration forward-only `20261227060000_finance_report_export_currency_scope` mengizinkan pengisian field ini hanya pada transisi `RUNNING → SUCCEEDED` dan pengosongan saat `SUCCEEDED → EXPIRED`; seluruh request snapshot lain tetap immutable. Nilai wajib JSON array unik kode ISO-4217 uppercase tiga huruf, maksimum 20 item.
- Fungsi completion lama dihapus dan diganti signature baru yang menerima `p_currency_scope` secara eksplisit, memvalidasi daftar, dan menyimpan bersama completion/audit atomik. Provisioning EXECUTE grant dan PostgreSQL behavior assertion diselaraskan; test memastikan nilai `IDR` tersimpan dan perubahan saat QUEUED ditolak.
- Ini memperbaiki konsistensi output snapshot tanpa memberi hak DML langsung pada worker. Worker runtime, expiry/cleanup, restore invalidation, integration test menggunakan login terbatas yang sesungguhnya, dan API/UI tetap belum diimplementasikan.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.407 — Exact-head CI #5120 validates Finance export currency scope lifecycle (2026-12-27)

- CI #5120 pada exact code head `9384b562891007b11d1c35997c09bfb2e33ed346` berstatus **SUCCESS**, 73/73 steps completed, 0 failed, 0 skipped.
- Validasi mencakup PostgreSQL 18.7 migration dan schema catalog, Finance export job persistence, provisioning queue-only worker role, lease/fencing dan role boundary, seluruh SQL assertions lain, Rush lint, API/database dependency build, web build, browser E2E Owner Backup/Restore + CrewRoster/Manifest/Permit, Finance reconciliation importer, encrypted backup runtime, isolated restore/rollback/finalization, typecheck, dan full Rush tests.
- CI membuktikan migration `20261227060000_finance_report_export_currency_scope` dan kontrak grant/behavior berjalan pada pipeline; ini bukan bukti worker export sudah berjalan atau siap produksi.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.408 — Finance report export worker runtime and maintenance ordering (2026-12-27)

- Implementasi awal `FinanceReportExportWorker` ditambahkan dengan polling 5 detik, concurrency satu job, claim via SECURITY DEFINER queue function, lease 120 detik, heartbeat 30 detik, UUID fencing, retry 30 detik lalu 2 menit, dan terminal failure pada attempt ketiga.
- Worker mengambil report melalui reader-only connection dan `FinanceReportService.getReportFromReader`, membuat CSV dengan header stabil per report, maksimum 5.000 baris, validasi currency, UTF-8 BOM, CSV escaping, serta mitigasi spreadsheet formula injection. Artifact disimpan melalui AES-256-GCM private storage dan baru dipertahankan setelah fenced completion berhasil; artifact stale dihapus.
- Storage adapter kini memiliki readiness check untuk installation storage root dan key aktif sebelum worker mulai polling. Tidak ada fallback ke DATABASE_URL atau akses DML langsung oleh queue role.
- Worker diintegrasikan ke `FinanceOverviewModule` dan `RuntimeWorkloadCoordinator`. Audit menemukan coordinator sebelumnya resume dengan urutan sama seperti pause, yang berisiko menjalankan worker sebelum koneksi DB Finance siap. Urutan kini eksplisit: pause worker sebelum koneksi diputus, resume koneksi lebih dahulu dengan membalik urutan workload. Test coordinator diperbarui.
- Unit test ditambahkan untuk header CSV, formula injection, empty export, dan validasi normalized date filter. Perubahan runtime ini belum mendapat exact-head CI.
- Belum selesai: API create/status/download, expiry cleanup + artifact deletion, restore invalidation/quarantine, integration test dengan login queue/reader terbatas yang sesungguhnya, serta browser E2E Finance export. Worker tidak boleh dianggap production-ready.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.409 — CI #5122: perbaikan encoding CSV dan fail-closed worker startup (2026-12-27)

- CI #5122 pada exact head `7b2a2eda50613827df16fca85ea56c8d3b479044` gagal hanya pada step Build API, dengan TypeScript TS1517 di regex formula-injection CSV. Seluruh migration/schema/SQL assertions (termasuk queue worker role dan lease fencing) serta Rush lint berhasil; step setelah build dilewati karena fail-fast.
- Audit sumber menemukan masalah lebih luas dari error compiler: escape ganda juga membuat validasi angka tidak mengenali digit desimal, serta BOM dan CRLF ditulis sebagai teks literal, bukan byte/line ending CSV. Ketiganya dikoreksi dan test menambahkan penolakan nilai numerik invalid.
- Formula-injection guard tetap memeriksa control/whitespace prefix sebelum karakter formula (=, +, -, @, tab, CR), lalu mengutip dan menggandakan quote CSV.
- Validasi `FINANCE_EXPORT_INSTALLATION_ID` dipindahkan ke startup dan resume sebelum polling; konfigurasi salah kini menahan worker OFF dan tidak menghabiskan attempts job.
- Pemeriksaan maintenance di `processBatch` diikuti pemeriksaan ulang pause/running/connection setelah await marker, menutup race yang dapat mengklaim job sesudah maintenance pause dimulai.
- CI exact-head setelah perbaikan ini wajib. Worker belum production-ready; API create/status/download, expiry cleanup, restore invalidation, integration test dengan login terbatas sesungguhnya, dan browser E2E masih terbuka.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.410 — CI #5123: koreksi assertion CSV header-only (2026-12-27)

- CI #5123 pada exact head `c6784b4d0274848dbc480f670ebe0bb66f711450` menyelesaikan seluruh tahapan sampai test suite. Lint, API/web build, typecheck, seluruh PostgreSQL assertions, browser E2E, backup/restore E2E berhasil.
- Satu kegagalan test: `finance-report-export.worker.spec.ts` mengharapkan hasil `split('\r\n')` memiliki 3 elemen untuk CSV header-only. Implementasi yang benar menghasilkan header diikuti satu CRLF terminal; hasil split memiliki 2 elemen (header dan string kosong terminal).
- Assertion diperketat menjadi exact string BOM + header + CRLF dan pemeriksaan CRLF terminal. Format CSV tidak diubah.
- Menunggu CI exact-head setelah koreksi. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.411 — Validasi batas currency scope sebelum penyimpanan Finance export (2026-12-27)

- Audit worker terhadap kontrak migration `20261227060000_finance_report_export_currency_scope` menemukan batas maksimum 20 currency hanya ditegakkan saat completion di PostgreSQL. Jika report berisi lebih dari 20 currency unik, worker sebelumnya sudah menulis artifact terenkripsi lalu completion ditolak; job akan diulang tanpa dapat berhasil dan artifact dapat tertinggal jika penghapusan gagal.
- Worker kini memvalidasi seluruh nilai currency, membentuk daftar unik terurut, dan menolak scope di atas 20 sebelum CSV/artifact dibuat. Ini menyamakan validasi aplikasi dengan constraint/function DB dan menghindari retry yang pasti gagal.
- Unit test mencakup deduplikasi/pengurutan, kode invalid, nilai kosong, dan batas 21 currency. Exact-head CI wajib memvalidasi perubahan ini.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.412 — Kebijakan satu mata uang IDR untuk NUN ADVENTURE V1 (2026-12-27)

- Keputusan bisnis Owner: NUN ADVENTURE V1 adalah operasional UMKM Indonesia dan seluruh transaksi, harga, pembayaran DP/pelunasan, refund, expense, adjustment, reconciliation, Finance Overview, laporan, serta export hanya menggunakan IDR (Rupiah Indonesia). Tidak ada multi-currency, mata uang asing, konversi kurs, atau pilihan mata uang pada CMS.
- Audit awal menemukan model database menyimpan kode currency pada 26 entitas harga/Booking/payment/refund/expense/reconciliation, Finance Overview mengelompokkan metrik per currency, dan Finance Export menerima hingga 20 kode currency. Batas 20 adalah fleksibilitas teknis, bukan kebutuhan bisnis NUN.
- Finance Overview kini fail-closed bila menemukan currency selain IDR. Finance Export worker hanya menerima IDR dan menyimpan scope tetap ["IDR"], termasuk untuk laporan kosong; unit test menolak USD/SGD/kode invalid dan memastikan scope tunggal.
- Migration forward-only berikutnya akan menambahkan constraint IDR pada seluruh kolom currency operasional dan menolak instalasi yang sudah memiliki data non-IDR; nominal historis tidak boleh dikonversi otomatis. Audit input DTO/service untuk seluruh jalur harga, Payment, Refund, Expense, Adjustment, dan Reconciliation serta sinkronisasi D3–D10 masih harus diselesaikan.
- CI #5126 pada exact head sebelumnya `cd7e9a92091a68f9965a785be71f6f119f2e57a9` **SUCCESS**, 68/68 langkah selesai tanpa failed/skipped. Perubahan IDR yang dicatat pada bagian ini belum mendapat exact-head CI.
- PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.414 — Finance input validation and database constraint coverage for IDR (2026-12-27)

- Price Package, Price Package Tier, Add-on, Meeting Point price, Expense, FinanceAdjustment, Reconciliation, dan RefundPayoutException DTO/service kini menolak kode selain IDR. FinanceAdjustment filter non-IDR juga ditolak; test mencakup create dan filter.
- Finance Overview memeriksa currency semua hasil query metrik agar data non-IDR tidak lolos pada saat database belum menjalankan migration IDR.
- PostgreSQL behavior test memverifikasi 26 constraint IDR tervalidasi dan completion Finance Export dengan scope USD ditolak oleh database; completion IDR tetap menjadi jalur sukses.
- PaymentAttempt, transaksi Midtrans, obligation, Refund normal, serta payout normal mewarisi currency dari Booking/obligation kanonis. Database constraint IDR melindungi persistensi; status Midtrans dibandingkan dengan currency attempt.
- Audit lanjutan masih harus memeriksa seluruh CMS public/private offer flow, import rekonsiliasi tepercaya, tampilan seluruh nominal, dokumentasi D3–D10, serta test fixtures dan preflight existing database.
- Exact-head CI setelah perubahan ini wajib. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.415 — Batasi importer rekonsiliasi dan validasi internal Catalog ke IDR (2026-12-27)

- Trusted Finance Reconciliation Import command kini menolak row non-IDR saat normalisasi sebelum membuka koneksi database; tidak ada lagi importer tepercaya yang dapat memasukkan currency asing.
- CatalogPricingService juga memvalidasi IDR pada jalur service internal untuk Add-on, Meeting Point pricing, dan Price Package Tier, selain pembatasan DTO. Ini melindungi pemanggilan service yang tidak melewati HTTP validation pipe.
- Audit statis jalur pembayaran menunjukkan PaymentAttempt dibuat dari PaymentObligation/Booking, Refund normal dan payout mengikuti currency Refund, dan status Midtrans dibandingkan dengan currency attempt. Database migration IDR memberi invariant terakhir pada semua persistensi terkait.
- Sisa audit: teks UI/format uang publik dan Admin, kontrak D3–D10, importer fixture/test negatif, CI exact-head migration, serta review potensi mismatch sebelum rollout database yang sudah berisi transaksi.
- Exact-head CI masih berjalan pada branch head sebelumnya dan akan digantikan oleh run untuk commit ini. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.416 — Koreksi lint pembatasan IDR dan tindak lanjut audit CI (2026-12-27)

- CI #5131 (run ID `52093938509`) pada exact head `1fd4c87b41cc5d1e71c3c2b1b737aa0dd629ce64` gagal hanya pada lint API: import `Length` tidak digunakan di `create-finance-adjustment.dto.ts`. Migration/schema assertions PostgreSQL 18.7 dan pemeriksaan sebelumnya pada job yang sama telah berjalan; satu-satunya failed step yang dilaporkan adalah lint.
- Import yang tidak terpakai dihapus tanpa mengubah validasi DTO. Currency adjustment tetap dibatasi ke literal `IDR` melalui `@IsIn(['IDR'])`.
- Perubahan ini hanya memperbaiki lint; belum mengklaim CI lulus. Audit penyederhanaan mata uang tetap dilanjutkan pada API, CMS, tampilan publik/Admin, report/export, kontrak D3–D10, dan test. PR #177 tetap OPEN/DRAFT/UNMERGED; `main` tidak disentuh.

### 9.417 — Sederhanakan tampilan Finance ke Rupiah tanpa pilihan mata uang (2026-12-27)

- Ringkasan Finance dan Laporan Finance tidak lagi menampilkan kode mata uang per baris, kolom Mata uang, atau teks kebijakan currency yang bersifat teknis. Seluruh nominal ditampilkan konsisten dengan awalan `Rp` dan pemformatan lokal Indonesia.
- Data kontrak internal tetap membawa currency konstan `IDR` untuk konsistensi fakta transaksi, integrasi Midtrans, audit, dan database; tidak ada pilihan currency yang diberikan kepada Owner/Admin. API dan database tetap menolak nilai selain IDR.
- Perubahan UI ini tidak mengubah nominal, perhitungan, tanggal basis metrik, atau hak akses Finance. Exact-head CI masih wajib.

### 9.418 — Selaraskan integration test Finance dengan kebijakan IDR tunggal (2026-12-27)

- CI #5133 (run ID `52094538040`) pada exact head `60289012f0e65803a7f0d5b20184eda1135f285d` gagal pada satu langkah `Test all Rush projects`, dengan dua assertion integration PostgreSQL Finance yang masih mencari frasa kebijakan multi-currency lama `tidak ada penjumlahan`.
- Implementasi service telah mengembalikan kebijakan baru `Seluruh transaksi dan laporan keuangan NUN ADVENTURE menggunakan IDR (Rupiah Indonesia).`; kedua test kini mengunci kontrak IDR tersebut. Tidak ada perubahan perhitungan, query, skema, atau perilaku runtime.
- Audit log job #5133 tidak menunjukkan failed step lain; migrasi `20261227070000_nun_single_currency_idr` berhasil diterapkan. Baris log importer yang mencatat idempotency conflict adalah skenario negatif yang memang menguji penolakan payload berbeda, bukan failed step workflow.
- Exact-head CI setelah koreksi wajib; belum menyatakan CI lulus. Perubahan dibatasi pada kontrak test agar sederhana dan sesuai keputusan bisnis.

### 9.419 — Standarisasi input dan tampilan nominal Rupiah bulat (2026-12-27)

- Owner menetapkan seluruh nominal NUN menggunakan IDR saja dan tanpa pecahan/desimal Rupiah agar nominal mudah dibaca serta dilacak secara operasional.
- Form harga paket/tier, Add-on, biaya Meeting Point, dan Expense kini menerima bilangan Rupiah bulat; kontrol mata uang bebas pada katalog dan dropdown IDR tunggal pada Expense dihapus. Payload API tetap mengirim konstanta IDR untuk kompatibilitas kontrak internal yang sedang disederhanakan.
- Harga tier/Add-on ditampilkan sebagai Rupiah, label biaya Meeting Point menyebut Rupiah, dan daftar Expense memakai format IDR tanpa digit pecahan.
- Perubahan ini belum mengubah skema numerik atau seluruh validasi backend. Kontrak API, service, seluruh input nominal lain, perhitungan pembagian/DP, dan dokumentasi D1–D10 masih harus diselaraskan. Aturan pembulatan yang akan dipakai untuk hasil pecahan Rupiah harus dinyatakan eksplisit sebelum dianggap selesai.
- Exact-head CI wajib setelah penyelesaian seluruh lapisan; belum ada klaim bahwa implementasi nominal bulat telah tervalidasi.

### 9.421 — Standar nominal Rupiah bulat dan pembulatan half-up (2026-12-27)

- Owner menyetujui semua nominal NUN menggunakan IDR saja, tanpa pecahan/desimal Rupiah. Aturan pembulatan: half-up ke Rupiah terdekat (0,5 naik). DP 50% dibulatkan, lalu balance = total - DP; refund eligible amount juga dibulatkan half-up.
- Commit `8b9c2cde8d3d93bc1528b4d2c46e6b34bc13dd4e`: UI Catalog Pricing, Add-on, Meeting Point, dan Expense menghilangkan currency selector/input dan menerima nominal integer; harga ditampilkan sebagai Rupiah bulat.
- Commit `7cfa74d64cb888484f4078a146c7311ece5cfd0a`: DTO/service Catalog menolak pecahan Rupiah. Commit `eb7c1b2e6d744944cc004fc545fd1a18703a7008` dan `68b21d88a4ca2337d8de38be22e3aa7d5d65832d`: FinanceAdjustment/Reconciliation integer semantics dan Expense/PaymentObligation integer validation serta DP half-up guard.
- Commit `6e635fd4efd253ef3018f1d24eb653ee90fab881`: checkout, payment status, dan Refund menampilkan IDR tanpa digit pecahan; estimasi DP frontend dibulatkan half-up.
- Commit `dae81db9ea84945a598bc290154c30e804756d8d`: refund calculator menerima integer Rupiah, mengembalikan Rupiah bulat dengan half-up, test unit diperbarui, dan migration `20261227090000_nun_whole_rupiah_amounts` melakukan preflight fail-closed lalu memasang CHECK integer-valued pada seluruh kolom uang numeric(14,2).
- Commit `94cbc90577be1fb8696590f95f7ea39a84dde903` dan `8a926dfb5c1a9f83989dafc9cdce9273ded75b02`: D2/D3/D4/D5/D6/D7 mulai diselaraskan dengan keputusan IDR bulat dan pembulatan half-up.
- Pekerjaan masih belum selesai: audit semua jalur Payment/Refund/Expense/Finance dan DTO lain, cari test fixture yang masih mengandalkan fractional currency, pastikan migration pada PostgreSQL CI, lengkapi D1–D10 tanpa sisa klaim multi-currency/desimal, sederhanakan currency input DTO agar IDR ditetapkan server untuk endpoint yang tidak perlu menerimanya, dan validasi hasil exact-head CI. Jangan menyatakan selesai sebelum seluruh suite lulus.

### 9.422 — Whole-Rupiah payment allocation dan payout (2026-12-27)

- PaymentAllocationService kini memakai unit Rupiah bulat (IDR zero minor-unit exponent) untuk split largest-remainder peserta. Satu Rupiah tidak lagi dibagi menjadi pecahan sen; sisa split dialokasikan deterministik ke peserta dengan tie-break participant ID. Input DB internal dengan suffix .00 diterima hanya sebagai representasi numeric(14,2) integer-valued; pecahan non-zero ditolak.
- RefundPayout, PaymentException return payout, dan RefundPayoutException memakai Rupiah bulat; DTO payout menolak desimal. Currency pada RefundPayoutException ditetapkan server sebagai IDR, bukan input Owner/Admin. Finance Overview aggregate kini mengeluarkan nominal Rupiah integer, bukan string dua desimal.
- Unit/integration fixture diselaraskan dengan nominal integer; DP 50% menguji nilai ganjil dan memastikan DP + balance = total. Expense, FinanceAdjustment, dan Reconciliation DTO tidak lagi meminta currency dari caller; service menetapkan IDR.
- CI #5160 pada exact head ee7edba290bc25ba06ce5c2a6664249d73d05f36 FAILED pada lint saja: tiga argumen formatter \_currency dianggap unused di payment-status-view.tsx, public-checkout-flow.tsx, dan refund-management-view.tsx. Migration baru berhasil diterapkan pada PostgreSQL 18.7; seluruh schema catalog assertions dan SQL behavior/permission tests (termasuk allocation, PaymentException, RefundPayoutException, canonical Refund payout, reconciliation concurrency, Expense, FinanceAdjustment, Finance export, PaymentAttempt) berhasil. Build/test lanjutan di-skip karena lint gate.
- Commit 3531b9bafad93555b10e562ca4e92d49c6461381 menghapus argumen currency yang tidak lagi diperlukan dari formatter dan seluruh pemanggil UI. CI exact-head untuk commit ini harus diperiksa sebelum menyatakan perbaikan lint valid.
- Audit lanjutan masih wajib pada semua DTO nominal lain, service response formatting, Finance Overview/Report/Export contract, stale currency inputs/docs, serta seluruh full Rush test suite. PR tetap Draft dan main tidak disentuh.

### 9.423 — Perbaikan type-check checkout dan validasi tier (2026-12-27)

- CI #5164 pada exact head f06a5b09bdfe31c5d5e5ae7e19db823838e56e1f FAILED pada Build web application setelah lint, build API/database, migration PostgreSQL, dan seluruh SQL behavior/permission tests berhasil. Next.js compile berhasil, tetapi TypeScript menemukan satu pemanggilan lama `formatMoney(estimatedTotal, currency)` yang masih mengirim argumen kedua setelah formatter distandarkan ke satu argumen.
- Commit 5dc21e836980e7b30b82f5e689202a49d5a574f0 menghapus argumen tersisa tersebut. Commit yang sama menghapus property currency sisa dari reset form Catalog Pricing yang sudah tidak menjadi state pengguna, dan memperketat validasi service tier agar menolak nominal pecahan sekalipun melewati DTO/browser.
- CI exact-head untuk 5dc21e836980e7b30b82f5e689202a49d5a574f0 wajib diperiksa. Full typecheck/test belum dijalankan pada #5164 karena build web gagal lebih dahulu.

### 9.424 — Perbaikan lint dan sisa fixture nominal katalog (2026-12-27)

- CI #5166 pada exact head 23600a1a50f2383d3447b4ded546f5f28b395aee FAILED pada lint saja: variabel currency di public-checkout-flow.tsx sudah tidak digunakan setelah formatter disederhanakan. Migration, seluruh SQL schema/behavior/permission tests, API lint, dan database lint berhasil; build/typecheck/test lanjutan di-skip karena lint gate.
- Commit ab1fdde32ffb66347f8db8c6d9546f913d2e5acb menghapus variabel tersebut, memperbarui fixture booking price calculator dan PaymentObligation agar memakai Rupiah bulat, serta memperbarui test Catalog Pricing untuk menolak pecahan dan memakai integer pada seluruh request input. Commit ini juga mempertahankan .00 hanya pada mock row DB yang merepresentasikan numeric(14,2) integer-valued.
- Commit 9d05cd2443604c04a8d106e24ce3e996b08906c1 menyelaraskan D4/D5/D9: currency internal tetap char(3) bernilai IDR; Finance Export currency_scope hanya array kosong atau tunggal IDR; contoh kontrak katalog memakai IDR, bukan ISO currency bebas.
- CI exact-head untuk commit dokumentasi ini masih harus diperiksa. Setelah lint/build lolos, audit test suite penuh untuk seluruh perubahan nominal tetap wajib.

### 9.425 — Perbaikan typecheck kontrak FinanceAdjustment (2026-12-27)

- CI #5169 pada exact head af7af1e9fe1556c06b5c3061cd54afe71fe01a50: migration dan seluruh SQL assertions berhasil; lint, build API/database, build web, browser E2E, trusted reconciliation importer, encrypted backup, serta isolated restore/rollback/finalization berhasil. Typecheck gagal pada tiga error yang saling terkait: satu integration fixture masih mengirim currency ke CreateFinanceAdjustmentDto yang sudah tidak menerima currency; satu unit test melakukan hal sama; dan mock executeRawUnsafe tidak bertipe menerima argumen sehingga assertion currency parameter tidak valid. Full unit test belum berjalan karena typecheck gate.
- Commit 2a48614b6e9d7318e311a49608c41ea92366282d menghapus currency dari FinanceAdjustment integration fixture, memakai amount integer Rupiah, menghapus currency tambahan pada unit test, dan mengetik mock execute agar assertion bahwa service mengirim IDR internal dapat diuji.
- CI exact-head untuk commit ini harus memvalidasi typecheck dan melanjutkan ke seluruh Rush tests. Tidak ada perubahan ke main; PR #177 tetap Draft.

### 9.426 — Perbaikan lint mock FinanceAdjustment (2026-12-27)

- CI #5171 pada exact head 41f07194d3677a1146bf312bcbc7a54c271e1bf0: migration PostgreSQL, seluruh SQL assertions, dan validasi schema berhasil; lint gagal hanya karena rest parameter \_args pada mock execute tidak digunakan. Typecheck/test belum dijalankan karena lint gate.
- Commit b552098f9d0806122d602a40af2717442fad5156 mengganti mock menjadi typed Vitest mock dengan signature variadic dan mockResolvedValue, sehingga calls tetap bertipe menerima argumen tanpa parameter implementasi yang tidak digunakan. Assertion bahwa currency yang disimpan adalah IDR tetap dipertahankan.
- CI exact-head commit ini harus memvalidasi lint, typecheck, dan seluruh Rush tests sebelum dianggap stabil.

### 9.427 — Audit penuh hasil Rush test untuk nominal bulat (2026-12-27)

- CI #5173 pada exact head e4a30829a61857651afe4d2aa1c9ec0ab12be61d melewati migration PostgreSQL, semua SQL/schema/permission assertions, lint, build API/database, build web, browser E2E, Finance reconciliation importer, backup/restore, dan typecheck. Test all Rush projects berjalan dan melaporkan 18 kegagalan terkait transisi whole-Rupiah; seluruh kegagalan dikelompokkan dan diperiksa, bukan hanya error pertama.
- PaymentObligationService menerima numeric(14,2) hasil DB dengan suffix .00 sebagai representasi integer Rupiah internal, tetapi tetap menolak pecahan non-zero; API/service input yang berasal dari user tetap integer. BookingCommandPorts dan PaymentAttempt integration fixtures kini mengirim integer Rupiah dan tetap mengharapkan DB numeric(14,2) tersimpan dengan .00.
- BookingPriceCalculator mengeluarkan discount/fee/tax zero sebagai "0", bukan "0.00". ParticipantRead/Reminder fixtures diubah dari cent-unit lama ke whole-Rupiah unit (Rp2.500), konsisten dengan PaymentAllocationService yang sekarang membagi nominal integer Rupiah.
- FinanceAdjustment reversal serializer sebelumnya mengalikan sumber integer Rupiah dengan 100 lalu menulis hasil tanpa mengembalikan skala, sehingga trigger DB menolak reversal. Commit 2b79939a210f4611c87774a1bfc911ad17118661 memperbaiki serializer agar membagi skala internal 100 dan menolak hasil fractional unit.
- Catalog Pricing integration fixtures yang masih mengirim baseAmount pecahan diubah menjadi integer. Response ProductAddOn yang berasal langsung dari numeric(14,2) DB tetap mengandung .00; ekspektasi test diselaraskan tanpa mengubah display UI.
- RefundCreation dan Refund FIFO source-allocation response kini mengeluarkan nominal integer Rupiah; expected fixtures diubah dari string .00 menjadi integer. Commit 3607dffc5a53117134a7d5ecc005de38a6ebe953 memuat fixture/integration corrections tersebut.
- CI exact-head untuk commit 3607dffc5a53117134a7d5ecc005de38a6ebe953 harus mengonfirmasi seluruh test suite. Jika masih ada kegagalan, audit semua failed test dan efek samping terkait sampai tuntas.

### 9.428 — Sisa assertion RefundCreation (2026-12-27)

- CI #5176 pada exact head dc76cd5be0defe930858f2a5a08cc6700bd5130b melewati migration, seluruh SQL assertions, lint, API/database build, web build, browser E2E, trusted Finance reconciliation importer, backup/restore, dan typecheck. Test all Rush projects hanya gagal pada dua assertion dalam satu RefundCreationService unit test: SQL insert arguments sekarang benar berupa integer Rupiah, tetapi ekspektasi test masih memakai string .00.
- Commit dadbcd7deba82c77f877d5c3b163b661ab690f7f memperbarui kedua assertion tersebut menjadi integer Rupiah. Tidak ditemukan kegagalan lain pada run tersebut; CI exact-head commit ini harus mengonfirmasi full suite hijau.

### 9.429 — Whole-Rupiah CI terkonfirmasi hijau (2026-12-27)

- CI #5178, run `52101632902`, pada exact head `381b54cb20b6f5bbfbbeaeff9c7f44647ef37173` **SUCCESS**. Seluruh 68 langkah berhasil.
- Terverifikasi: Prisma schema, migration PostgreSQL 18.7, schema catalog assertions, seluruh SQL lifecycle/permission/concurrency assertions, AuditEvent append-only, PaymentAllocation, PaymentException, RefundPayoutException, canonical Refund payout, Finance reconciliation concurrency, Expense, FinanceAdjustment reversal, Finance export worker boundary, PaymentAttempt constraints, lint semua Rush projects, build API/database, build web, Owner/Departure browser E2E, trusted Finance reconciliation importer, encrypted backup, isolated restore/rollback/finalization, typecheck semua Rush projects, dan seluruh Rush test suite.
- Perbaikan final menutup sisa dua assertion RefundCreation yang masih mengharapkan `.00`. Tidak ada failed job/step pada run ini.
- Single currency IDR dan whole-Rupiah amount kini diterapkan lintas input, perhitungan allocation, refund/payout, output UI, serta database guard. Kolom currency tetap dipertahankan internal sebagai IDR untuk snapshot dan validasi Midtrans; tidak ada pilihan mata uang atau pecahan Rupiah untuk Owner/Admin.
- PR #177 tetap Draft/open; `main` tidak disentuh dan tidak ada merge/release action.

### 9.430 — API Finance Report Export: request, requester-scoped status, dan download (2026-12-27)

- Menambahkan endpoint authenticated POST /admin/finance/report-exports, GET /admin/finance/report-exports/:id, dan GET /admin/finance/report-exports/:id/download. Seluruh endpoint memakai permission finance.report.read; POST juga mewajibkan CSRF dan Idempotency-Key.
- Export request hanya menerima report key allowlist dan rentang tanggal yang divalidasi melalui FinanceReportService. Rentang disimpan dalam bentuk tanggal hasil normalisasi snapshot, termasuk basis tanggal metrik; format hanya CSV dan currency scope awal kosong hingga worker menyelesaikan report.
- Job terikat ke requested_by_user_id dan installation scope. Status/download selalu memfilter requester; ID job milik pengguna lain diperlakukan sebagai tidak ditemukan. Status tidak membocorkan storage key/checksum.
- Pembuatan job dan idempotency record dilakukan dalam satu transaksi; key yang dipakai ulang untuk request berbeda ditolak. Request menghasilkan AuditEvent FINANCE_REPORT_EXPORT_REQUESTED.
- Download hanya tersedia untuk job SUCCEEDED yang belum melewati expiry 24 jam, membaca artifact melalui AES-256-GCM storage/checksum yang sudah ada, dan mengirim CSV sebagai attachment dengan nosniff serta private/no-store.
- Unit test service mencakup create + audit, idempotency key wajib, reuse key dengan request berbeda, dan requester isolation. UI export, expiry cleanup, restore invalidation/quarantine, serta integration test dengan restricted PostgreSQL login nyata masih menjadi pekerjaan berikutnya; belum ada klaim end-to-end selesai.
- PR #177 tetap Draft/open; main tidak disentuh. Exact-head CI wajib setelah seluruh perubahan increment ini selesai.

### 9.431 — Finance Export UI dan nominal CSV Rupiah bulat (2026-12-27)

- Halaman Laporan Finance kini dapat membuat job CSV, memantau status QUEUED/RUNNING/SUCCEEDED/FAILED/EXPIRED, dan mengunduh hasil hanya ketika SUCCEEDED. Polling status menggunakan endpoint requester-scoped; tombol download menggunakan endpoint privat dengan cookie session dan tanpa URL publik.
- Helper API khusus CSV memvalidasi content type dan memetakan error JSON tanpa memperlakukan CSV sebagai JSON.
- Formatter Finance Reports kini menerima integer Rupiah dan representasi database berakhiran .00 saja; tampilan tidak lagi menghasilkan digit desimal. CSV menormalisasi numeric integer-valued seperti 125000.00 menjadi 125000 dan menolak nilai pecahan non-zero.
- API export kini fail-closed jika dedicated worker/reader connections belum dikonfigurasi dan tersambung. Parameter job ID menggunakan UUID v4 validation; download menetapkan cache-control private/no-store dan Vary Cookie/Origin secara eksplisit.
- Test CSV menambahkan assertion normalisasi .00 dan penolakan pecahan. Exact-head CI wajib; expiry cleanup, restore invalidation, serta integration test restricted PostgreSQL login nyata tetap belum selesai.

### 9.432 — Koreksi final formatter dan validator CSV Rupiah bulat (2026-12-27)

- Review pasca-commit menemukan dua penggantian tekstual pada increment 9.431 belum mengenai source formatter yang sebenarnya. Koreksi ini memastikan UI Finance Reports menerima hanya integer atau representasi database dengan suffix zero-only .00, lalu menampilkan Rp tanpa desimal.
- Generator CSV sekarang memakai validasi numeric integer-valued dan menormalisasi .00 menjadi integer tanpa digit desimal; nominal pecahan non-zero ditolak. Test memverifikasi output -125000 dan menolak 125000.50.
- UUID v4 juga diterapkan pada route download, bukan hanya route status. Exact-head CI masih wajib untuk commit koreksi ini.

### 9.433 — Selaraskan assertion CSV setelah normalisasi Rupiah (2026-12-27)

- CI #5181 pada exact head 11c8eb01bc6f8a54ee974807bb0812256ff23079 gagal hanya pada satu assertion test CSV yang masih mengharapkan string -125000.00.
- Implementasi sudah menghasilkan -125000 sesuai standar Rupiah bulat. Assertion diperbarui untuk memeriksa integer output dan memastikan tidak ada suffix .00.
- Semua langkah sebelum Test all Rush projects berhasil: migration/schema/SQL assertions, lint, build API/database, build web, browser E2E, importer Finance, backup/restore, dan typecheck. Log PostgreSQL berisi skenario negatif yang diharapkan; tidak ada failed workflow step lain.
- Exact-head CI sesudah koreksi wajib sebelum mengklaim seluruh test suite hijau.

### 9.434 — Finance Export expiry cleanup worker (2026-12-27)

- Worker kini menjalankan expiry sweep berkala (60 detik, maksimum 50 job per sweep), menghapus artifact terenkripsi terlebih dahulu, lalu memanggil fungsi database SECURITY DEFINER untuk mengubah job SUCCEEDED yang sudah melewati 24 jam menjadi EXPIRED.
- Fungsi list hanya mengembalikan job yang benar-benar expired dan memiliki storage key/checksum. Finalisasi mencocokkan ID, storage key, checksum, status, dan expiry; pengulangan aman jika file sudah tidak ada. AuditEvent FINANCE_REPORT_EXPORT_EXPIRED dicatat atomik bersama perubahan status.
- Worker role hanya memperoleh EXECUTE untuk dua fungsi cleanup tambahan; tidak ada hak SELECT/UPDATE langsung pada tabel job atau AuditEvent. Trigger mengizinkan transisi QUEUED ke FAILED hanya untuk jalur pemulihan berikutnya.
- SQL behavior test memverifikasi SECURITY DEFINER/search_path, grants worker, listing expired artifact, finalisasi status, penghapusan metadata artifact, dan AuditEvent. Exact-head CI masih wajib.

### 9.435 — Invalidate Finance Export setelah database restore + login DB terisolasi (2026-12-27)

- Owner restore sign-off kini menyelesaikan restore journal, menghubungkan kembali dedicated Finance DB connections, menghapus seluruh encrypted export artifact dan temporary file yang tertinggal, lalu menginvalidasi job sebelum worker lain dilanjutkan. Kegagalan cleanup/invalidation mempertahankan maintenance quarantine dan sign-off dapat dicoba ulang.
- Job QUEUED/RUNNING menjadi FAILED dengan INVALIDATED_BY_RESTORE; job SUCCEEDED menjadi EXPIRED dan storage/checksum/currency scope dibersihkan. Fungsi SECURITY DEFINER mencatat AuditEvent per job; worker tetap tidak memperoleh hak tabel langsung.
- Storage cleanup hanya menghapus nama file opaque sesuai pola yang diizinkan, membuka file dengan O_NOFOLLOW, memeriksa owner/mode, dan aman diulang jika file sudah tidak ada.
- CI menambahkan integration test yang benar-benar membuka koneksi PostgreSQL memakai login nun_finance_export_worker dan nun_finance_export_reader, memverifikasi current_user, izin fungsi worker, penolakan direct table access, reader column allowlist, serta penolakan write.
- SQL behavior test mencakup invalidasi job SUCCEEDED dan QUEUED serta AuditEvent. Exact-head CI wajib; PR tetap Draft/open dan main tidak disentuh.

### 9.436 — SQL restore invalidation + actual restricted-login tests (2026-12-27)

- Menambahkan SECURITY DEFINER function untuk invalidasi job export setelah restore. Job SUCCEEDED menjadi EXPIRED dengan artifact/checksum/currency scope dibersihkan; QUEUED/RUNNING menjadi FAILED dengan failure code INVALIDATED_BY_RESTORE. AuditEvent dicatat per job dan worker role hanya diberi EXECUTE.
- SQL behavior test membuat job succeeded dan queued terisolasi, menjalankan invalidasi, lalu memeriksa status, metadata, dan dua AuditEvent.
- Test storage memverifikasi penghapusan semua file ciphertext dan temporary artifact dengan pemeriksaan owner/mode serta O_NOFOLLOW.
- CI mengaktifkan integration test yang mengubah password role secara acak pada database ephemeral, membuka dua koneksi nyata menggunakan login dedicated worker/reader, dan memverifikasi batas permission dari identitas PostgreSQL aktual.
- Restore sign-off menjalankan invalidasi sebelum workload resume. Jika cleanup gagal, maintenance tetap quarantined dan sign-off dapat diulang.

### 9.437 — Perkuat test orchestration restore dan grant worker invalidation

- Coordinator test kini memodelkan dedicated DB sebagai configured dan memverifikasi urutan reconnect → artifact invalidation.
- Actual PostgreSQL login test kini juga memverifikasi hanya worker dapat menjalankan fungsi invalidasi restore; reader ditolak.

### 9.438 — Fail-closed restore bila dedicated Finance worker tidak dikonfigurasi

- Restore invalidation tidak lagi diam-diam dilewati ketika dedicated Finance DB credentials tidak tersedia. Coordinator memeriksa jumlah job QUEUED/RUNNING/SUCCEEDED melalui koneksi utama; jika ada, restore tetap quarantined sampai koneksi worker dipulihkan.
- Jika tidak ada job aktif, orphan artifact/temporary file tetap dibersihkan sebelum workload dilanjutkan.
- FinanceOverviewModule mengekspor storage service untuk koordinasi restore. Duplikasi langkah aktivasi integration test di CI juga dibersihkan.

### 9.439 — Test restore fail-closed untuk koneksi Finance export yang hilang

- Menambahkan unit test bahwa job export aktif tanpa dedicated DB connection memblokir restore sign-off, sedangkan jika tidak ada job aktif, orphan artifacts tetap dibersihkan.

### 9.440 — Full Finance Export pipeline integration test dengan login PostgreSQL nyata

- Menambahkan integration test end-to-end yang membuat job melalui FinanceReportExportService, menguji replay Idempotency-Key, memproses job melalui FinanceReportExportWorker dengan dedicated queue/reader login, menyelesaikan artifact AES-256-GCM, membaca status SUCCEEDED, dan mengunduh CSV dengan checksum verification.
- Test menggunakan temporary isolated storage root dan membersihkan job, idempotency record, user fixture, artifact, serta dedicated DB connections setelah selesai.
- Jalur report query kini diuji penuh di bawah reader login, bukan hanya representative SQL LIMIT 0 projections.

### 9.441 — Batas delegasi permission Admin untuk Finance V1

- Audit Identity & Access menemukan bahwa Owner dapat memberikan hampir semua permission kepada akun Admin; pembatasan sebelumnya hanya mengecualikan permission `identity.*` dan `system.backup.*`. Ini memungkinkan Admin memperoleh akses Finance yang bertentangan dengan keputusan Owner bahwa Finance V1 untuk Admin hanya mencakup melihat ringkasan/laporan dan ekspor.
- Ditambahkan satu kebijakan delegasi terpusat pada Identity Lifecycle Service. Permission Finance yang dapat diberikan kepada Admin dibatasi secara eksplisit ke `finance.overview.read`, `finance.report.read`, `finance.report.export`, dan `finance.report.download`. Permission Finance lain (termasuk Expense, Expense Category, FinanceAdjustment, dan FinanceReconciliation) tidak dapat diberikan melalui endpoint grant.
- API katalog dan assignment menampilkan status `grantable`; UI Hak Akses Admin menonaktifkan pemberian permission yang dilarang, tetapi tetap menyediakan pencabutan untuk grant yang sudah ada. Validasi server tetap otoritatif sehingga pemanggilan API langsung tidak dapat melewati batas UI.
- Ditambahkan unit test untuk permission operasional, Finance read/export yang diizinkan, Finance source/write yang ditolak, serta namespace sensitif dan kode tidak valid.
- Catatan: perubahan ini menutup jalur grant baru. Audit dan penanganan grant Finance lama yang mungkin sudah aktif pada akun Admin tetap perlu diverifikasi sebagai bagian dari batch lanjutan; belum ada klaim bahwa data grant historis telah dibersihkan.
- Validasi exact-head CI masih wajib.

### 9.442 — Penyelarasan permission Finance aktual dan pencabutan grant lama

- Pemeriksaan controller Finance menunjukkan permission overview yang benar adalah `finance.read`; endpoint laporan dan ekspor saat ini memakai `finance.report.read`. Tidak ada permission terpisah `finance.overview.read`, `finance.report.export`, atau `finance.report.download` pada kontrak controller saat ini. Allowlist delegasi diperbaiki agar hanya memakai dua kode yang benar-benar digunakan.
- Ditambahkan forward-only migration untuk mencabut grant Finance aktif pada akun ber-role ADMIN selain `finance.read` dan `finance.report.read`. Baris grant historis dipertahankan sebagai audit trail dengan `revoked_at` terisi dan tanpa mengarang aktor manusia untuk migrasi.
- Migration tidak mengubah role Owner, permission role Owner, payment reconciliation, atau sumber transaksi Finance. Validasi CI exact-head masih wajib.

### 9.443 — Assertion database untuk batas Finance Admin

- Ditambahkan SQL behavior assertion yang memastikan tidak ada grant Finance aktif pada akun ber-role ADMIN selain `finance.read` dan `finance.report.read` setelah seluruh migration diterapkan.
- Assertion dijalankan eksplisit oleh workflow CI setelah migration dan Finance permission assertions. Dengan demikian, forward-only revocation migration memiliki pemeriksaan database yang gagal bila grant Finance tulis/sumber masih tertinggal.
- Exact-head CI untuk commit ini masih wajib.

### 9.444 — Workspace undangan staf dan pemulihan kata sandi

- Halaman Hak Akses Admin kini menyediakan form undangan anggota tim dengan email, nama opsional, alasan wajib, dan konfirmasi MFA Owner. Akun berstatus INVITED menyediakan tindakan kirim ulang atau batalkan undangan; setiap tindakan memakai alasan, step-up MFA, dan Idempotency-Key sesuai kontrak backend.
- Halaman login kini memiliki tautan Lupa kata sandi. Ditambahkan halaman permintaan reset dengan respons generik agar tidak membocorkan keberadaan akun, serta halaman penggantian kata sandi yang memvalidasi token, kecocokan konfirmasi, dan batas 12–128 karakter. Token dibuang dari address bar setelah halaman dimuat.
- UI memakai endpoint reset password yang sudah tersedia; backend tetap mengendalikan rate limit, token sekali pakai/kedaluwarsa, dan pencabutan seluruh sesi setelah reset. Pengiriman email tetap bergantung pada konfigurasi layanan email deployment.
- Exact-head lint/build/typecheck/test CI masih wajib.

### 9.445 — Penyelesaian lifecycle undangan staf dan aksesibilitas kontrol

- Review pasca-build menemukan bahwa endpoint create invitation membuat user dan token aktivasi, tetapi belum memasangkan role ADMIN. Akibatnya, undangan tidak muncul pada daftar Admin dan akun yang diaktifkan tidak memiliki role operasional. Service kini memasangkan role ADMIN secara atomik dalam transaksi undangan menggunakan pemeriksaan delegasi Owner yang sama dengan role-management, lalu mencatat AuditEvent role grant. Kegagalan assignment membatalkan seluruh transaksi undangan.
- PostgreSQL integration test kini memverifikasi akun undangan langsung memiliki role ADMIN dan muncul pada daftar Admin sebelum token aktivasi digunakan.
- Koreksi UI menghapus nested button pada daftar akun: pemilihan akun dan tindakan kirim ulang/batalkan menjadi kontrol saudara yang terpisah. Input MFA undangan dibatasi enam digit.
- Exact-head CI masih wajib.

### 9.446 — Penegakan IDR dan Rupiah bulat pada snapshot katalog publik

- Audit Catalog menemukan validator `TravelProductSnapshotRegistry` masih menerima kode mata uang ISO apa pun dan nominal dengan pecahan nonnol, walaupun database telah membatasi currency ke IDR dan seluruh kolom uang numerik memiliki CHECK Rupiah bulat. Endpoint katalog publik juga mengembalikan `startingPrice` dengan format desimal `.00`.
- Validator snapshot kini mensyaratkan currency `IDR` untuk package dan seluruh child komersial. Nilai nominal menerima integer Rupiah; representasi lama dengan akhiran `.00` tetap diterima untuk kompatibilitas snapshot terbit, tetapi pecahan nonnol ditolak.
- Snapshot baru menormalisasi tier, biaya Meeting Point, dan Add-on dari `numeric(14,2)` menjadi string integer melalui SQL `trunc(... )::text`. Public catalog membandingkan nominal sebagai BigInt Rupiah dan mengembalikan `startingPrice` integer string, dengan currency tetap IDR.
- Unit test mencakup penolakan USD dan nominal pecahan, kompatibilitas `.00`, serta perbandingan nominal besar tanpa floating point. API contract dan acceptance D10 diperbarui.
- Exact-head CI masih wajib.

### 9.447 — Konsistensi harga mulai pada ringkasan Destination publik

- Pemeriksaan lanjutan menemukan `DestinationPublicService` masih memiliki kalkulasi minimum harga desimal terpisah dari `TravelProductPublicService`; test lama bahkan menerima `400000.50`. Ini membuat ringkasan produk pada Destination tidak konsisten dengan kebijakan Rupiah bulat.
- Kalkulasi Destination kini membandingkan BigInt Rupiah integer, menerima integer atau representasi historis `.00`, menolak pecahan nonnol, dan mengembalikan harga integer string. Currency ringkasan selalu IDR bila paket tersedia.
- Kontrak D5 diperbaiki agar catatan format harga berada di luar tabel endpoint, dan aturan integer diperluas ke ringkasan Destination. D10 mendapat acceptance test khusus.
- Exact-head CI masih wajib.

### 9.448 — Pengujian normalisasi nominal pada pembentukan snapshot

- Ditambahkan unit test untuk jalur SnapshotBuilder dengan PricePackageTier, Meeting Point, dan Add-on, yang memverifikasi bahwa query sumber mengeluarkan string integer Rupiah dan hasil snapshot tidak menyimpan suffix pecahan `.00` pada nominal baru.
- Memperbaiki penutupan blok test DestinationPublicService setelah perubahan kalkulasi harga.
- Exact-head CI masih wajib.

### 9.449 — Kompatibilitas parser nominal historis Destination

- Review source pasca-CI menemukan escape regex pada parser Destination terlalu ketat untuk representasi lama `.00`; nilai integer tetap terbaca, tetapi semua nominal legacy `.00` akan diabaikan bila tidak ada nilai integer lain. Escape diperbaiki dan test khusus ditambahkan agar parser menerima integer maupun legacy `.00`, tetapi tetap menolak pecahan nonnol.
- Exact-head CI masih wajib.

### 9.450 — Perbarui integration assertion untuk nominal snapshot integer

- Integration test koordinasi update Meeting Point/Add-on sebelumnya masih mengharapkan `unitAmount='12500.00'`. Setelah SnapshotBuilder menormalisasi nominal baru, assertion diperbarui untuk memeriksa seluruh tiga jenis nominal snapshot: tier `100000`, Meeting Point `0`, dan Add-on `12500` sebagai string integer.
- Ini mengunci perilaku normalisasi di jalur update master bersama, bukan hanya pada unit test builder.
- Exact-head CI masih wajib.

### 9.452 — Kontrak Product Media dan akses Preview private

- Menyelaraskan D5/D7/D10 dengan endpoint GET asosiasi Product Media, PUT replacement berbasis `expectedRevisionId`, serta private stream untuk safe display variant pada current DRAFT revision.
- Preview hanya menerima current DRAFT revision dan menandai `safeVariantReady`; controller memerlukan product.read + media.read. Private stream memakai `Cache-Control: private, no-store` dan `X-Content-Type-Options: nosniff`.
- Penggantian asosiasi menolak stale revision sebelum mengubah relasi. Test service mencakup stale pointer, current-draft preview, dan safe stream. Perbaikan UI Product Media dan renderer Preview akan menyusul dalam batch berikutnya.
- Exact-head CI masih wajib.

### 9.453 — Koreksi struktur suite test Product Media

- CI lint mengidentifikasi dua deklarasi `it(...)` yang hilang setelah penambahan test preview dan stale revision; isi test lama tertinggal di luar suite. Deklarasi suite dipulihkan tanpa mengubah assertion atau perilaku runtime.
- Semua PostgreSQL behavior assertions pada run sebelumnya tetap lulus; exact-head CI baru diperlukan untuk lint/build/typecheck/test penuh.

### 9.454 — UI Product Media dan gambar Preview privat

- Ditambahkan panel Media Produk pada Trip Workspace: baca asosiasi dan pustaka Catalog Media, upload JPEG/PNG, pilih COVER/GALLERY, edit alt text/caption/urutan, simpan dengan expected revision, batalkan perubahan lokal, dan setujui public delivery dengan MFA.
- Perubahan asosiasi memblokir Save Draft/Preview/Review/Publish sampai disimpan atau dibatalkan; editor konten dinonaktifkan saat media masih dirty agar tidak terjadi kehilangan perubahan akibat refresh revision.
- Preview mengambil safe variant melalui authenticated private stream, membuat object URL sementara, mencabutnya saat preview berubah/ditutup, dan menampilkan gambar serta metadata. Harga preview katalog diformat sebagai Rupiah bulat, bukan angka mentah/kode currency.
- Exact-head CI dan browser coverage untuk interaksi media masih wajib.

### 9.455 — Guard state editor saat Product Media belum disimpan

- Menutup celah interaksi ketika asosiasi media masih dirty: Save Draft, Preview, Review, dan Publish dinonaktifkan; Preview/Review juga memerlukan permission media.read. Refresh data membersihkan object URL preview dan state dirty secara konsisten.
- UI media manager menampilkan ukuran file, menahan upload/refresh ketika asosiasi lokal belum disimpan, serta menyediakan pembatalan eksplisit agar perubahan lokal tidak hilang tanpa sengaja.
- Exact-head CI masih wajib.

### 9.456 — Koreksi jendela reschedule dan cutoff H-3 berbasis kalender WIB

- Menyelaraskan aturan reschedule dengan keputusan Owner terbaru: NORMAL hanya H-14 sampai H-7 (inklusif), ADMIN_EXCEPTION H-6 sampai H-0 (inklusif) dengan approval Admin, dan REJECTED di luar rentang atau setelah Departure asal dimulai. Seluruh batas dihitung berdasarkan tanggal kalender Asia/Jakarta, bukan durasi 24 jam.
- Backend eligibility dan create-request kini membedakan permintaan di luar rentang; peserta tetap tercatat BLOCKED/REJECTED agar permintaan rombongan dapat memproses peserta lain yang masih memenuhi syarat.
- UI Booking menampilkan jendela yang sama, menafsirkan input timestamp WhatsApp sebagai WIB secara eksplisit, dan mencegah submit untuk tanggal di luar rentang. Backend tetap menjadi sumber otoritatif.
- H-3 atau lebih dekat untuk Departure tujuan juga menggunakan tanggal kalender Asia/Jakarta, konsisten dengan deadline pembayaran peserta.
- Ditambahkan uji unit batas H-14/H-7/H-6/H-0/H-15 serta uji PostgreSQL untuk penolakan permintaan lebih awal dari H-14. Forward-only migration memperluas request_window REJECTED dan memperbarui database trigger agar memvalidasi jendela kalender.
- Exact-head CI diperlukan sebelum batch dinyatakan selesai.

### 9.457 — Penyesuaian assertion integrasi reschedule

- Integration fixture kini memverifikasi kedua hasil dalam satu skenario berurutan: request H-15 tetap REJECTED/BLOCKED, lalu request H-10 dapat dieksekusi. Assertion akhir memeriksa kedua riwayat tanpa menganggap hanya ada satu request.
- Label peserta pada workspace Booking tetap membedakan peserta yang tidak eligible dari klasifikasi window yang dihitung berdasarkan tanggal WIB.

### 9.458 — Guard Refund terhadap pembatalan peserta yang belum disetujui

- Menutup bypass pada Refund: customer-cancellation Refund hanya dapat dibuat bila cancellation request sudah APPROVED dan participant berstatus CANCELLED. SUBMITTED/UNDER_REVIEW/REJECTED tidak dapat membuat source reservation atau Refund.
- RefundDecision APPROVED mengunci ulang dan memvalidasi cancellation request + participant; keputusan REJECTED tetap dapat menolak Refund REQUESTED tanpa memenuhi guard approval.
- Forward-only database trigger menolak INSERT/UPDATE Refund customer-cancellation yang tidak memiliki request CUSTOMER APPROVED, scope yang sesuai, dan participant CANCELLED. Jalur operator cancellation yang memakai DepartureCancellationResolution tetap terpisah.
- Cancellation approval tetap fail-closed di workspace sampai lifecycle approval/Refund terintegrasi; guard ini memastikan endpoint Refund yang sudah ada tidak melewati batas tersebut.
- Ditambahkan unit tests dan PostgreSQL integration assertion untuk pending cancellation, serta dokumentasi API/schema/acceptance yang disinkronkan.
- Exact-head CI diperlukan.

### 9.459 — Mempertahankan approval boundary hingga tahap payout

- Payout attempt dan RefundPayout juga memvalidasi ulang customer-cancellation approval; Refund lama yang pernah berstatus APPROVED tetapi request pembatalannya tidak sah tidak dapat diteruskan ke transfer/pencatatan payout.
- RefundPayoutService mengunci request dan participant sebelum membuat attempt serta sebelum finalisasi SUCCEEDED. Jalur FAILED/UNKNOWN tetap dapat direkonsiliasi tanpa membuat payout.
- Trigger database menutup direct INSERT/UPDATE pada refund_payout_attempts dan refund_payouts; operator-cancellation yang memakai DepartureCancellationResolution tidak ikut diblokir.
- Unit tests menutup jalur createAttempt dan completeAttempt saat approval tidak valid.

### 9.460 — Validasi batas nominal PaymentObligation

- PaymentObligationService kini menegakkan IDR-only dan batas maksimum bilangan Rupiah bulat yang sesuai numeric(14,2) + CHECK whole-Rupiah sebelum query database. Nilai di luar rentang atau pecahan tidak lagi bergantung pada kegagalan overflow/constraint di PostgreSQL.
- Ditambahkan unit test untuk mata uang selain IDR, nominal di atas batas, dan pecahan Rupiah.

### 9.461 — Menutup paparan Departure GROUP legacy di katalog publik

- CreateDepartureDto sekarang hanya menerima capacityUnit PARTICIPANT; service sebelumnya sudah menolak GROUP untuk OPEN_TRIP dan PRIVATE_TRIP.
- DeparturePublicService.list/get dan participant-count eligibility kini mengecualikan GROUP legacy, sehingga jadwal yang tidak dapat dipesan V1 tidak tampil di katalog/checkout. Dukungan GROUP pada CapacityAllocation tetap dipertahankan untuk kompatibilitas data legacy dan bukan jalur Departure baru.
- Ditambahkan unit assertion dan PostgreSQL integration fixture untuk memastikan GROUP legacy tidak dapat dibaca publik, tidak muncul di list, dan tidak lolos participant-count preflight.

### 9.462 — Menutup custom Private Trip request publik dan menyelaraskan kapasitas V1

- Halaman /packages/private-trip sekarang hanya menampilkan produk Private Trip katalog yang dapat dipesan melalui checkout standar. Section/form custom request dan pengumpulan nama/email/telepon/preferensi crew di browser dihapus; kebutuhan di luar katalog dibahas langsung melalui kanal resmi NUN.
- Route lama /private-trip/request menjadi redirect ke katalog Private Trip. Komponen PrivateTripRequestForm yang tidak lagi digunakan dihapus.
- FrontendSpecification dan APIContracts diselaraskan: Open Trip serta Private Trip katalog V1 memakai capacity unit PARTICIPANT; GROUP hanya legacy/deferred dan tidak diekspos di katalog publik.
- CreateDepartureDto tetap memiliki tipe union untuk kompatibilitas test/service internal, tetapi class-validator hanya menerima PARTICIPANT pada request V1. Backend service tetap menjadi guard otoritatif.
- CI perlu memverifikasi typecheck, build, dan browser E2E.

### 9.463 — Uji koneksi WhatsApp yang ramah Owner

- Menambahkan endpoint Owner-only dengan fresh MFA + CSRF untuk menguji koneksi akun WhatsApp Business secara langsung melalui pemeriksaan profil nomor pengirim.
- Hasil hanya menampilkan nomor bisnis dan nama bisnis terverifikasi; phone number ID, access token, dan detail rahasia tidak dikembalikan atau dicatat. Hasil uji dicatat dalam AuditEvent.
- Workspace WhatsApp menampilkan status Terhubung hanya setelah uji berhasil, memperlihatkan sumber nomor pengirim, menyediakan tombol Uji koneksi, dan mengganti instruksi teknis dengan langkah sederhana untuk Owner.
- Sakelar otomatisasi tetap terpisah dari koneksi: OFF tidak menghapus atau memutus konfigurasi bisnis. Test send belum diaktifkan karena perlu template uji yang disetujui serta konfirmasi penerima agar tidak mengirim pesan/biaya tanpa sengaja.

### 9.464 — Menegakkan verifikasi koneksi sebelum otomatisasi ON

- Nomor pengirim yang dikembalikan workspace dan dicatat pada AuditEvent kini dimasking; hanya empat digit terakhir ditampilkan, nama bisnis terverifikasi tetap terlihat.
- Mengaktifkan otomatisasi melakukan pemeriksaan profil nomor bisnis di backend terlebih dahulu. UI juga mewajibkan Uji koneksi berhasil pada sesi saat ini sebelum tombol ON aktif; backend tetap menjadi guard otoritatif.
- Mematikan otomatisasi tidak memanggil pemeriksaan/pemutusan koneksi dan tetap hanya mengubah sakelar pengiriman.
- D7 diselaraskan dengan jendela reschedule H-14..H-7/H-6..H-0 dan cutoff H-3 berbasis kalender Asia/Jakarta.

### 9.465 — Cutoff pembayaran H-3 pada detik batas WIB

- Audit Payment menemukan perbandingan webhook balance memakai `receivedAt > deadline`, sementara worker forfeiture mengeksekusi pada `deadline <= clock_timestamp()`. Pada timestamp tepat H-2 00:00:00.000 WIB, webhook sebelumnya masih dianggap tepat waktu, padahal kebijakan hanya menerima pembayaran sampai H-3 23:59:59.999 WIB.
- Menyamakan batas menjadi eksklusif: pembayaran tepat waktu hanya jika waktu penerimaan provider benar-benar lebih awal dari deadline. Timestamp sama dengan deadline masuk jalur late-success/exception.
- Menambahkan helper kalender WIB dan unit test untuk 1 ms sebelum, tepat pada, dan 1 ms sesudah deadline.
- Exact-head CI diperlukan.

### 9.466 — Menyamakan waktu Checkout dengan kalender WIB dan database

- Validasi Departure pada CreateBooking sebelumnya memakai `Date.now()` dari aplikasi, sementara katalog/jadwal publik dan checkout context memakai waktu PostgreSQL. Perbedaan jam aplikasi/database dapat menghasilkan keputusan booking berbeda pada batas buka/tutup dan cutoff H-3.
- CreateBooking sekarang mengambil `clock_timestamp()` bersama row Departure yang dikunci dan memakai timestamp database yang sama untuk seluruh kelayakan Departure serta tanggal kalender Jakarta.
- Validasi usia minimum 17 tahun backend memakai tanggal kalender Asia/Jakarta dari waktu database. Frontend memakai tanggal kalender Asia/Jakarta lokal sebagai petunjuk; backend tetap otoritatif.
- Menambahkan unit test untuk peralihan tanggal ulang tahun pada tengah malam WIB dan perbedaan jam aplikasi vs database.
- Exact-head CI diperlukan.

### 9.467 — Tampilan deadline pelunasan H-3 untuk peserta

- API menyimpan cutoff eksklusif pada H-2 00:00 WIB agar worker dan webhook menggunakan satu timestamp batas yang tegas. Dua UI peserta sebelumnya menampilkan timestamp cutoff tersebut sebagai tenggat, sehingga terlihat H-2 00:00 meskipun teks menyebut H-3 23.59.
- Menambahkan formatter display-only yang mengurangi 1 ms dari cutoff eksklusif. Backend/API tidak berubah; validasi tetap memakai timestamp H-2 00:00 WIB.
- Status pembayaran dan pengingat WhatsApp/Admin sekarang menampilkan H-3 23.59 WIB secara konsisten. Ditambahkan unit test konversi batas display.
- Exact-head CI diperlukan.

### 9.468 — Koreksi assertion test waktu Checkout

- Exact-head CI pada batch kalender Checkout menemukan dua masalah pada test, bukan pada validasi bisnis: assertion NestJS memeriksa pesan exception generik alih-alih `response.code`, dan proyeksi query Departure belum menyertakan `clock_timestamp() AS server_now` walaupun service sudah memakai field tersebut.
- Assertion kini memeriksa kode error terstruktur dan query row-lock mengambil timestamp database secara eksplisit.
- Menunggu exact-head CI ulang untuk seluruh Rush tests.

### 9.469 — Menutup bypass direct UPDATE status Refund

- Audit lanjutan menemukan trigger Refund sebelumnya hanya berjalan saat INSERT atau perubahan relasi cancellation/participant. Direct SQL UPDATE `status='APPROVED'` pada Refund yang sudah ada dapat melewati validasi approval customer-cancellation.
- Forward-only migration memperluas trigger ke perubahan `status` dan `approved_amount`. Transisi REQUESTED→REJECTED tetap diizinkan meskipun cancellation belum disetujui, agar keputusan penolakan tidak terhambat.
- PostgreSQL integration test menurunkan fixture Refund ke REQUESTED dan cancellation ke SUBMITTED, membuktikan direct APPROVED ditolak, lalu membuktikan REJECTED tetap berhasil.
- Exact-head CI diperlukan.

### 9.470 — Menyelaraskan Finance export dengan kontrak permission dan MFA

- Finance export sebelumnya menggunakan `finance.report.read` untuk membuat/status/mengunduh job, tidak mewajibkan fresh MFA, dan memakai route `/admin/finance/report-exports`; ini tidak sesuai D5 API contract.
- API sekarang memakai `POST /admin/finance/reports/:reportKey/exports`, `GET /admin/finance/reports/exports/:id`, dan `GET /admin/finance/reports/exports/:id/download`. Create memakai `finance.report.export` + step-up 300 detik; status memakai `finance.report.export`; download memakai `finance.report.download` + step-up 300 detik.
- Admin dapat diberi izin export/download melalui allowlist Finance read/export, tanpa membuka permission Expense, Adjustment, atau Reconciliation write. Owner tetap melalui bypass izin yang sudah ada tetapi tetap wajib MFA step-up pada tindakan export/download.
- Alasan wajib 8–500 karakter untuk create dan download dicatat dalam AuditEvent. Resource scope snapshot menyimpan permission export yang sebenarnya. Masa kedaluwarsa artefak diperiksa menggunakan clock PostgreSQL.
- UI menampilkan kontrol alasan dan kode authenticator, menjalankan step-up sebelum create/download, serta memakai route kontrak yang sama. Ditambahkan service tests dan permission allowlist tests.
- Exact-head CI diperlukan.

### 9.471 — Menambahkan permission catalog Finance export/download

- Audit migration menemukan permission catalog hanya memiliki `finance.report.read`; permission `finance.report.export` dan `finance.report.download` belum di-seed sehingga Owner tidak dapat memberikan capability baru meskipun allowlist sudah mengizinkannya.
- Menambahkan forward-only migration untuk memasukkan kedua permission ke catalog tanpa role-wide assignment. Owner dapat memberikannya per akun Admin bersama `finance.report.read` sesuai kebutuhan.
- Admin tetap tidak mendapat Expense, FinanceAdjustment, atau FinanceReconciliation write permissions.

### 9.472 — Menyimpan alasan Finance export utuh pada AuditEvent

- Kontrak Finance export mewajibkan alasan 8–500 karakter, sedangkan AuditService sebelumnya memangkas seluruh alasan AuditEvent menjadi 240 karakter. Kolom database sudah TEXT, jadi batas aplikasi tidak perlu lebih kecil dari kontrak.
- AuditService kini mempertahankan alasan sampai 500 karakter dan test membuktikan alasan maksimum tersimpan utuh. Ini berlaku konsisten untuk seluruh domain tanpa perubahan schema.

### 9.473 — Perbaikan lint test kontrak Finance export

- CI pada batch Finance export berhenti di lint karena test controller mengimpor decorator `RequirePermissions` dan `RequireStepUp` yang tidak digunakan; assertion memakai metadata key secara langsung.
- Menghapus dua import yang tidak diperlukan. Tidak ada perubahan pada perilaku API atau policy.
- Menunggu exact-head CI ulang.

### 9.474 — Respons 410 untuk artefak export yang sudah EXPIRED

- Audit endpoint download menemukan status job `EXPIRED` lebih dahulu jatuh ke `FINANCE_EXPORT_NOT_READY` karena pemeriksaan status dilakukan sebelum expiry. Ini tidak sesuai semantik 24 jam dan kontrak safe failure code.
- Download kini mengembalikan `FINANCE_EXPORT_EXPIRED` / HTTP 410 untuk job EXPIRED atau timestamp expiry yang telah lewat; hanya job belum selesai yang tetap menghasilkan NOT_READY.
- Ditambahkan unit test yang memastikan storage tidak dibaca untuk artefak EXPIRED.

### 9.475 — Memisahkan status FAILED dari EXPIRED pada download export

- Koreksi audit expiry: job FAILED memang tidak memiliki expires_at, tetapi bukan artefak yang kedaluwarsa. Download untuk FAILED kini mengembalikan NOT_READY; hanya status EXPIRED atau SUCCEEDED yang benar-benar lewat expiry yang mengembalikan 410 Gone.
- Ditambahkan test agar FAILED tidak salah diklasifikasikan sebagai EXPIRED.

### 9.476 — Sinkronisasi integration test restricted Finance export

- Exact-head CI setelah penegakan permission/MFA Finance export menemukan typecheck gagal pada PostgreSQL integration test yang masih memakai signature lama: body create belum menyertakan reason dan getDownload belum memberikan reason + audit context.
- Fixture integration kini memakai reason eksplisit untuk create dan download sehingga tetap menguji worker/reader role sungguhan dengan kontrak API baru.
- Menunggu exact-head CI ulang.

### 9.477 — Memperbaiki struktur test integrasi Refund

- CI menemukan test direct status update Refund tersisip di dalam test direct INSERT karena penempatan penutup blok test tidak tepat. Test runner menolak nested test collection.
- Memisahkan kedua test menjadi sibling cases di dalam suite PostgreSQL integration. Tidak ada perubahan implementasi atau assertion bisnis.

### 9.478 — Mengisolasi fixture unique active cancellation request

- CI menemukan fixture integration Refund membuat dua cancellation request aktif untuk peserta yang sama; saat test memindahkan request APPROVED kembali ke SUBMITTED, partial unique index `booking_cancellation_requests_active_participant_uq` menolak setup test.
- Test kini menghapus fixture pending yang sudah dipakai pada test direct INSERT sebelum memindahkan request approved ke SUBMITTED. Constraint production tetap utuh dan tetap diuji.

### 9.480 — Melewati guard status Refund sebelumnya saat menguji direct approval

- CI menunjukkan assertion direct APPROVED update lebih dahulu ditolak oleh constraint/trigger keputusan Refund karena fixture tidak mengisi actor, timestamp, dan decision reason; guard customer-cancellation belum sempat dieksekusi.
- Test kini mengirim field keputusan lengkap agar melewati validasi status umum dan membuktikan trigger approval customer-cancellation yang baru benar-benar menolak direct UPDATE.

### 9.479 — Konsistensi formatter Finance ke Rupiah bulat

- Finance Overview sebelumnya menampilkan nominal dengan dua digit desimal (misalnya `Rp 1.000.000,00`), tidak sesuai keputusan IDR bulat. Finance Reports sudah menolak pecahan non-nol, tetapi memakai formatter terpisah.
- Menambahkan formatter IDR bersama yang menggunakan `BigInt`, menerima string desimal hanya bila pecahannya nol, dan menolak pecahan non-nol tanpa pembulatan/pemotongan diam-diam. Overview dan Reports kini memakai formatter yang sama.
- Menambahkan unit test untuk grouping, angka negatif, representasi desimal nol, penolakan pecahan, dan numeric input tidak aman.
- Komponen pembayaran, pengingat pembayaran, Refund, Expense, dan tier Catalog yang diperiksa sudah menggunakan `maximumFractionDigits: 0` atau `step="1"`; tidak diubah karena sudah sesuai.

### 9.481 — Menyatukan formatter Rupiah pada alur operasional

- Formatter `formatIdr` yang memakai `BigInt` kini dipakai juga oleh Expense, Payment Status, pengingat pembayaran, Refund, Payment Attempt, Booking, dan tier harga Catalog.
- Menghapus konversi nominal melalui `Number` pada komponen-komponen tersebut agar nilai Rupiah besar tidak kehilangan presisi. Pecahan non-nol tidak dibulatkan atau dipotong diam-diam; fallback tampilan mengikuti konteks layar.
- Finance Overview/Reports sudah memakai formatter bersama. Unit test formatter bersama tetap menjadi sumber pengujian untuk grouping, nilai negatif, decimal nol, dan penolakan pecahan.

### 9.482 — Menandai nominal pecahan sebagai data tidak valid

- Fallback formatter pada Payment Status, pengingat pembayaran, Refund, Payment Attempt, dan Booking kini membedakan nilai kosong dari nilai yang tidak valid. Nilai non-null dengan pecahan Rupiah non-nol ditampilkan sebagai `Nominal tidak valid`, bukan dibiarkan tampil mentah atau disamarkan sebagai tanda kosong.
- Null pada nilai Refund tetap ditampilkan sebagai em dash.

### 9.483 — Sinkronisasi dokumentasi CSRF capability checkout publik

- Audit menemukan D8 dan D10 masih menyebut runtime checkout capability belum tersedia, padahal checkout context dan Booking capability sudah aktif pada branch. Deskripsi diperbarui berdasarkan controller/service dan test yang ada.
- D8 kini menjelaskan cookie context + token CSRF terikat cookie, verifikasi eksplisit pada `POST /public/bookings`, penerbitan PublicBookingAccessGrant, binding context/slot, dan batas `CsrfGuard` session-only.
- D10 membedakan coverage service/HTTP yang sudah ada dari adversarial browser coverage yang masih perlu dilengkapi sebelum go-live. PrivateTripRequest/Offer tetap legacy/deferred.

### 9.484 — Memperbarui gap frontend untuk Finance dan Operations

- D7 masih menyebut Finance Overview/Reports/Export belum tersedia, Departure Manifest belum memiliki runtime, dan CrewProfile/CrewRoster belum memiliki workspace operasional. Audit branch mengonfirmasi route/workspace Finance, Manifest, CrewRoster backend/UI, dan browser E2E sudah tersedia.
- D7 diperbarui untuk membedakan Finance read/report/export dari Expense workspace Owner, menegaskan Finance adjustment/reconciliation hanya tampil sebagai metrik di workspace Finance, serta membedakan TeamMemberProfile editorial dari CrewProfile/CrewRoster operasional.

### 9.485 — Menghitung estimasi checkout dengan integer Rupiah eksak

- Audit menemukan public checkout masih mengubah harga paket, Meeting Point, dan Add-on menjadi `Number`, lalu menghitung DP dengan `Math.floor`. Walau nominal UI saat ini dibatasi, pola ini tidak memberi jaminan presisi integer untuk seluruh kombinasi.
- Menambahkan `parseIdr` berbasis `BigInt`; formatter bersama kini menerima `bigint`. Preview checkout menghitung subtotal/total secara eksak, DP 50% memakai half-up integer `(total + 1) / 2`, dan checkout dinonaktifkan bila nominal tidak valid/tidak aman.
- Participant workspace kini memakai formatter bersama sehingga nilai nominal tidak melewati floating-point formatting.
- Unit test mencakup parse nilai besar, representasi decimal nol, penolakan pecahan non-nol, dan numeric input yang tidak aman.

### 9.486 — Koreksi regex decimal nol pada parser IDR

- Review source setelah penambahan `parseIdr` menemukan escape titik desimal berlipat pada regex, sehingga string database dengan akhiran `.00` tidak lolos parser. Escape diperbaiki agar hanya titik desimal literal yang diterima; pecahan non-nol tetap ditolak.

### 9.487 — Menghapus label kuantitas Add-on yang terduplikasi

- Audit JSX checkout menemukan label `1 kali` dirender dua kali untuk Add-on berunit `PER_BOOKING`. Menghapus satu render duplikat; nilai quantity dan perhitungan harga tidak berubah.

### 9.488 — Perbaikan import formatter IDR pada workspace Participants

- CI #5240 pada exact head `0d33f2d11dff17bbbeddf1bcfbb2cdad77a80a5a` berhenti pada build web karena `ParticipantManagementView` memanggil `formatIdr` tanpa mengimpor fungsi tersebut.
- Menambahkan import dari utilitas uang kanonis `@/lib/money`; tidak mengubah parsing, aturan Rupiah bulat, atau perilaku nominal.
- PostgreSQL migration/assertions, lint, dan build API/database lulus sebelum kegagalan build web. Build web, browser E2E, typecheck workspace, dan Rush tests harus diverifikasi ulang pada exact head perbaikan.

### 9.489 — Menyesuaikan literal BigInt dengan target build frontend

- CI #5241 menemukan Next.js typecheck menolak literal `0n` dan `1n` karena target TypeScript frontend berada di bawah ES2020. Perhitungan integer tetap memakai BigInt, tetapi literal diganti menjadi pemanggilan `BigInt(0)`/`BigInt(1)` agar kompatibel dengan target build saat ini.

### 9.490 — Menambahkan test dan kontrak pelunasan participant-scoped single cohort

- Ditambahkan service test bahwa payment-instructions tetap mengembalikan sisa saldo dan attempt per peserta ketika Booking hanya memiliki satu active Departure cohort.
- D5 mengubah deskripsi `balanceParticipants[]` dari hanya multi-cohort menjadi seluruh peserta ACTIVE yang masih memiliki sisa saldo. D10 menambahkan acceptance bahwa pembayaran satu peserta tidak mewajibkan peserta lain membayar lebih awal; opsi aggregate satu cohort harus berlabel jelas seluruh peserta.

### 9.491 — Menjaga lock attempt BALANCE dan menegaskan batas forfeiture di UI

- UI kini menghitung attempt BALANCE aktif dari scope aggregate maupun participant-scoped. Selama ada attempt CREATING/PENDING/UNKNOWN, aksi pembuatan attempt BALANCE lain dinonaktifkan agar tidak menawarkan aksi yang akan ditolak oleh lock PaymentObligation backend; attempt PENDING milik peserta tetap dapat dilanjutkan.
- Copy deadline di halaman pembayaran diperjelas: pelunasan gabungan ditutup saat tenggat peserta paling awal lewat, peserta lain yang masih memenuhi tenggat tetap dapat membayar sendiri, dan tidak ada pembayaran ulang/pengaktifan kembali setelah peserta gugur.

### 9.492 — Menempatkan acceptance BALANCE per peserta pada bagian Payment yang tepat

- Acceptance participant-scoped BALANCE sebelumnya terappend di akhir D10 dengan heading subsection 4.2.8, padahal isinya milik Section 16 Payment. Dipindahkan ke bawah `Kewajiban pembayaran` pada Section 16 dan dirapikan menjadi subbagian `Pelunasan BALANCE per peserta`.
- Acceptance mencakup single/multi Departure cohort, aggregate seluruh peserta yang eksplisit, serialisasi attempt BALANCE aktif, deadline per peserta, dan larangan reaktivasi setelah forfeiture.

### 9.493 — Menyelaraskan kontrak scope dan serialisasi BALANCE

- D5 kini menyatakan participant-scoped BALANCE tersedia untuk peserta pada single maupun multi-cohort. Aggregate BALANCE tetap opsional hanya untuk satu cohort; multi-cohort wajib participantReference.
- D5 juga memperjelas invariant aktual bahwa satu attempt BALANCE non-terminal aktif per PaymentObligation pada satu waktu, lintas aggregate dan participant-scoped scope. UI mengikuti lock ini dengan menonaktifkan pembuatan attempt baru sampai attempt aktif selesai/direkonsiliasi.

### 9.494 — Menyatukan format harga master Add-on

- Audit katalog menemukan harga dasar Add-on masih diformat dengan `Number(item.baseAmount)`, sehingga nominal besar berisiko kehilangan presisi. Tampilan kini memakai formatter IDR bersama dan menandai nilai yang tidak valid.
- Input harga master sudah memakai digit integer, pola maksimal 12 digit, dan `step=1`; kontrak input tidak berubah.

### 9.495 — Menyesuaikan literal BigInt pada test frontend ES2017

- Audit `apps/web/tsconfig.json` mengonfirmasi seluruh `src/**/*.ts`, termasuk unit test formatter, ikut typecheck dengan target ES2017. Literal BigInt pada test formatter diganti menjadi `BigInt(string)`; nilai yang diuji tetap sama dan tidak memakai floating-point.

### 9.496 — Menetapkan Midtrans sebagai satu-satunya sumber kebenaran pembayaran

- Keputusan Owner setelah klarifikasi alur WhatsApp: peserta tetap membayar melalui Midtrans. Bila webhook terlambat atau provider terganggu, peserta menghubungi Admin melalui WhatsApp dan boleh mengirim screenshot/struk Midtrans hanya sebagai konteks penelusuran; tidak ada upload bukti di website, transfer langsung ke Owner, aplikasi receipt manual, atau tindakan Admin untuk menandai lunas.
- Admin menelusuri Booking/PaymentAttempt melalui CMS dan memeriksa status Midtrans (Get Status). Status UNKNOWN/tidak tersedia tetap menjadi exception terbuka sampai provider dapat diverifikasi. PaymentTransaction hanya dibentuk dari fakta Midtrans tervalidasi. Provider timestamp transaksi (`settlement_time`, fallback `transaction_time`) menentukan apakah dana diterima sebelum cutoff H-3; keterlambatan webhook saja tidak boleh menyebabkan FORFEITED.
- `PaymentExceptionApplication` dan route aplikasi receipt yang pernah didokumentasikan tidak sesuai dengan keputusan ini. D2/D3/D5/D6/D8/D10 diselaraskan: aplikasi receipt manual bukan capability NUN V1. Tabel fisik saat ini ditandai legacy/deferred; penghapusan runtime/schema menunggu audit dependensi dan read-only preflight data historis, lalu migrasi forward-only bila aman. Tidak ada destructive migration pada perubahan dokumentasi ini.

### 9.497 — Menutup kontradiksi dokumen Midtrans dan menguji webhook terlambat sebelum H-3

- Sinkronisasi lanjutan D1–D10: peran pemeriksa pembayaran dijelaskan sebagai Admin sesuai permission; API/D2 menegaskan rekonsiliasi incoming payment hanya melalui Get Status Midtrans, bukan mutasi rekening, transfer langsung ke Owner, aplikasi receipt manual, atau mark-paid. D3 menandai status `RESOLVED` dan `PaymentExceptionApplication` sebagai legacy dari rancangan aplikasi receipt; D4 mempertahankan tabel legacy tanpa write baru sampai read-only preflight; D5/D6/D8/D10 diselaraskan dengan alur Midtrans-only.
- Audit runtime mengonfirmasi `PaymentExceptionsController` tidak menyediakan endpoint aplikasi receipt. `PaymentExceptionsService` masih membaca row aplikasi historis untuk detail, batas nominal RETURN_FUNDS, dan mencegah exception historis ditutup tanpa disposition; pembacaan tersebut dipertahankan sampai preflight data historis membuktikan aman untuk penghapusan. Tidak ada write path aplikasi receipt baru pada controller/service aktif.
- H-3 worker memanggil rekonsiliasi Get Status untuk attempt BALANCE CREATING/PENDING/UNKNOWN sebelum evaluasi forfeiture; status provider yang tidak tersedia/exception jaringan fail-closed dan unresolved attempt menahan forfeiture. Ditambahkan unit test PaymentAttempt bahwa webhook terlambat tetap diakui sebagai PaymentTransaction jika `settlement_time` provider membuktikan penerimaan sebelum H-3 23.59 WIB. Test belum dijalankan pada environment lokal; menunggu CI exact-head.
- Belum ada destructive migration. Penghapusan tabel/status legacy hanya boleh dilakukan setelah audit seluruh dependensi dan read-only preflight row/FK/constraint, dengan migrasi forward-only serta pelestarian fakta historis bila diperlukan.

### 9.498 — Mengonsolidasikan modul Expense berdasarkan domain

- Menggabungkan Create, Read, dan Void ke satu `ExpenseModule`, satu controller, satu service, dan satu DTO. Kategori tetap subresource dengan controller/service tersendiri di `expense/category`.
- Mempertahankan route, permission per operasi, CSRF pada operasi mutasi, StepUp 300 detik hanya pada endpoint Void, idempotency, transaksi, audit, serta optimistic concurrency kategori.
- Test Create/Read/Void dipindahkan ke direktori domain yang sama; test kategori tetap terpisah sebagai subresource.
- Perubahan struktur menunggu exact-head CI untuk build, lint, typecheck, unit tests, PostgreSQL integration, dan browser E2E.

### 9.499 — Memperbaiki lint dan import integration test Expense setelah konsolidasi

- CI #5273 pada head `78710682e4b842abde58bc7dd6e7ac0c22f1d97d` menjalankan seluruh PostgreSQL migration, schema catalog, serta SQL behavior/permission assertions dengan sukses; lint gagal hanya karena `VoidExpenseDto` tidak digunakan pada `ExpenseService` gabungan. Import yang tidak terpakai dihapus.
- Audit path setelah pemindahan test menemukan import `ExpenseCategoryService` masih menunjuk ke path lama. Import diperbaiki menjadi relatif terhadap folder `expense/category` (`./category.service.js`). Build, typecheck, unit test, dan PostgreSQL integration tetap menunggu CI exact-head berikutnya.

### 9.501 — Menegakkan permission integrasi WhatsApp Owner-only

- Audit silang D8/D5 dengan runtime menemukan `notification.integration.manage` sudah ditetapkan Owner-only dan seluruh route WhatsApp settings memakai `OwnerOnlyGuard`, tetapi allowlist `isAdminDelegatablePermissionCode()` masih mengizinkan Owner memberikan permission tersebut kepada akun ADMIN. Permission catalog UI mengambil flag `grantable` dari fungsi backend, sehingga UI juga berpotensi menampilkan aksi grant.
- Backend kini menolak delegasi `notification.integration.manage`; katalog permission otomatis menandainya tidak tersedia. Guard runtime tetap menjadi enforcement kedua dan tidak diubah.
- Forward-only migration mencabut grant aktif `notification.integration.manage` pada akun ADMIN yang sudah ada dengan mengisi `revoked_at` dan mempertahankan row histori; tidak menghapus grant atau permission catalog. Owner bypass dan koneksi/automation WhatsApp tidak berubah.
- SQL behavior assertion memastikan tidak ada grant aktif WhatsApp Owner-only pada ADMIN. Audit Finance delegation juga menyelaraskan allowlist SQL dengan runtime: `finance.report.export` dan `finance.report.download` memang capability Admin per-user yang disetujui, sedangkan source-record/write tetap dilarang.
- Unit test menambahkan penolakan eksplisit permission WhatsApp Owner-only. D5 dan D8 sudah konsisten dengan perilaku yang benar sehingga tidak perlu mengubah keputusan/dokumen desain.
- CI #5276 pada exact head `c13dc7fc31b58e68613e4c9a8c02a80ff0f68400` **SUCCESS**; 70/70 langkah selesai, termasuk migrasi PostgreSQL, seluruh SQL behavior/permission assertions, lint, build API/web, browser E2E, Finance importer, backup/restore, typecheck, dan full Rush tests.

### 9.500 — Memperbaiki import integration test setelah konsolidasi Expense

- CI #5274 pada head `ccf6831e680a385812bec903d9954ca3d9884b14` lulus pada migrasi/schema/SQL assertions, lint, build API dan web, browser E2E Owner/Departure, Finance reconciliation importer, serta backup/restore.
- Typecheck menemukan tiga import test yang masih menunjuk ke modul Expense Void lama. PostgreSQL concurrency test kini menggunakan `ExpenseService` gabungan dengan dependency `AuditService`; HTTP CSRF integration test kini mendaftarkan `ExpenseController` dan `ExpenseService` gabungan pada route yang sama.
- Unit test dan PostgreSQL integration belum dijalankan karena typecheck menghentikan pipeline; menunggu exact-head CI setelah perbaikan.

### 9.502 — Memastikan permission WhatsApp Owner-only tidak dapat diwariskan dari role ADMIN

- Audit migration `20261222120000_per_user_permission_grants` mengonfirmasi seluruh `role_permissions` untuk role system ADMIN sudah dihapus saat model delegasi per-user diperkenalkan; ADMIN hanya memperoleh permission operasional melalui grant individual Owner.
- Untuk mencegah regresi dari migration mendatang, SQL behavior assertion kini memeriksa dua jalur sekaligus: tidak ada grant aktif `notification.integration.manage` pada akun ADMIN dan tidak ada mapping `role_permissions` untuk role system ADMIN.
- Tidak diperlukan perubahan runtime atau migration tambahan karena audit membuktikan jalur role-wide ADMIN memang sudah ditutup. CI #5277 pada exact head `d33cf7f31ccf803197e437f6860db36f5eb6cf0c` (run ID `52164165038`) **SUCCESS**; seluruh job dan langkah selesai, termasuk PostgreSQL migration/behavior assertions, lint, build API/web, browser E2E, Finance importer, backup/restore, typecheck, dan full Rush tests.

### 9.503 — Menyelaraskan kontrak Finance dengan DTO, runtime, dan batas Owner/Admin

- Audit D5 terhadap DTO/service/controller aktif menemukan request Expense, FinanceAdjustment, dan Reconciliation masih mendokumentasikan field `currency` yang tidak diterima klien. Runtime menetapkan currency IDR di server; seluruh input nominal berupa string digit Rupiah bulat, tanpa pecahan.
- D5 kini membedakan akses source-record Owner-only (Expense, ExpenseCategory, FinanceAdjustment, ReconciliationRecord) dari Admin yang hanya dapat memperoleh Finance Overview serta report/export melalui grant per-user. Tidak ada akses Admin ke workspace atau mutasi source-record.
- Kontrak Reconciliation diselaraskan ke nama field DTO aktual (`sourceId`, `statementProvider`, `settlementAccountReference`, `statementLineReference`, `reconciledAmount`, `reconciledAt`, `referenceNote`); tidak ada field currency pada request dan server menetapkan IDR.
- Audit D8 Finance export menemukan tabel permission mencampur syarat create dengan GET status. Dokumentasi kini menyatakan create memerlukan fresh MFA step-up 300 detik, reason 8–500 karakter, dan Idempotency-Key; GET status hanya permission `finance.report.export` serta requester scope; download memerlukan permission terpisah, fresh MFA step-up 300 detik, reason 8–500 karakter, dan requester scope.
- Tidak ada perubahan runtime atau keputusan kebijakan; dokumentasi dikoreksi agar mencerminkan DTO, guard, service, dan batas Finance V1 yang sudah berlaku. CI penuh menunggu exact-head commit setelah sinkronisasi dokumen.

### 9.504 — Menyederhanakan nama file pada domain Expense

- Menghapus pengulangan nama domain pada file yang sudah berada di folder `expense/`: `expense.controller.ts`, `expense.dto.ts`, `expense.module.ts`, dan `expense.service.ts` menjadi `controller.ts`, `dto.ts`, `module.ts), dan `service.ts`.
- Memperbarui seluruh import yang ditemukan pada controller, service, module, unit test Create/Read/Void, root API module, dan PostgreSQL integration test Finance.
- Tidak mengubah logic, route, DTO contract, permission, transaksi, audit, atau perilaku test. Subresource `expense/category/` tetap terpisah karena memiliki controller/service dan tanggung jawab kategori sendiri.
- Ini menjadi pola awal penamaan dalam folder domain; audit dan konsolidasi domain lain masih berjalan. Belum ada klaim bahwa implementasi Expense atau domain lain telah selesai diaudit secara menyeluruh.
- Full CI ditunda sampai pekerjaan penamaan dan pemindahan file tahap ini selesai sesuai keputusan Owner.

### 9.505 — Menyelaraskan referensi test setelah rename Expense

- Audit CI #5279 pada exact head `9edbb4c91870468dab01f9994325596a9e5136ed` menemukan kegagalan typecheck API karena dua import pada `admin-mutation-csrf.http.integration.spec.ts` masih menunjuk nama file Expense lama.
- Referensi test diperbarui ke `../../expense/controller.js` dan `../../expense/service.js`, mengikuti nama file yang sudah ada.
- Perubahan terbatas pada referensi akibat rename; tidak mengubah implementasi, route, atau perilaku modul. Full CI tetap ditunda sampai penataan repository selesai.

### 9.506 — Audit awal struktur domain Booking, Checkout, dan Participant

- Inventaris pada exact head `04736ad269560b46457007149228f90ca082e0a8` menemukan 51 file di `apps/api/src/modules/booking/`. File-file tersebut mencakup pembuatan Booking, CheckoutContext, Booking read, Participant read/permit, cancellation, reschedule, kalkulasi harga/snapshot, payment reminder, deadline policy, serta proteksi PII. Kelompok-kelompok tersebut memiliki tanggung jawab berbeda dan tidak boleh digabung hanya karena berada dalam satu domain.
- **Penamaan perlu dirapikan:** file `create-booking.*`, `booking-read.*`, dan `participant-read.*` mengulang konteks yang sebagian sudah dinyatakan oleh folder domain atau nama kelompok. Namun rename/pemindahan belum dilakukan karena seluruh referensi lintas API, test, module registration, dan frontend harus dipetakan lebih dahulu. Prefix `booking-cancellation` dan `booking-reschedule` masih memberi pembeda lifecycle; tidak akan dihapus secara mekanis.
- **Checkout:** `checkout-context.controller.ts`, `checkout-context.dto.ts`, dan `checkout-context.service.ts` membentuk satu kelompok fungsional yang konsisten. Service berukuran 506 baris dan perlu audit tanggung jawab internal sebelum memutuskan apakah file dipertahankan atau ditata ulang. Tidak ada perubahan kontrak atau alur checkout dalam tahap ini.
- **Create Booking:** controller, DTO, dan service terpisah secara tanggung jawab. `create-booking.service.ts` berukuran 803 baris; ini dicatat sebagai kandidat evaluasi batas file, bukan izin untuk mengubah alur pembuatan booking atau memecah logic tanpa persetujuan.
- **Participant:** read dan permit adalah dua tanggung jawab berbeda. Permit memiliki controller, DTO, service, dan module sendiri; jangan digabung dengan Participant read. `participant-read.service.ts` berukuran 192 baris dan `participant-permit.service.ts` 296 baris. Proteksi PII berada di subfolder `security/` dan dipertahankan sebagai batas tanggung jawab sensitif.
- **Lifecycle dan harga:** cancellation service 434 baris; reschedule service 696 baris dengan policy terpisah; price calculator 250 baris dan snapshot service 188 baris. Struktur ini perlu dinilai berdasarkan dependency dan lifecycle, bukan disatukan menjadi satu Booking service.
- **Status kematangan berdasarkan audit awal:** fondasi backend Booking/Checkout/Participant sudah tersedia; status implementasi keseluruhan belum dapat dinyatakan matang/selesai hanya dari keberadaan file. PR release-gap menyatakan browser E2E end-to-end public checkout/payment, Booking/reschedule/refund, dan Participant masih belum lengkap. Ini dicatat sebagai **perlu penyempurnaan / belum matang** pada bukti acceptance, bukan temuan bahwa semua runtime flow gagal.
- **Di luar kesepakatan V1:** customer login/portal peserta, public participant mutation route, dan attendance tidak menjadi target. Ketiadaan fitur tersebut bukan gap yang perlu ditambahkan.
- Tidak ada file runtime, route, DTO, schema, migration, atau business logic yang diubah pada audit ini. Tahap berikutnya adalah memetakan referensi lintas repository dan menilai kelompok Checkout serta Participant sebelum memilih rename/move terkecil yang aman.

### 9.507 — Audit lanjutan struktur Checkout dan Participant pada domain Booking

- Re-audit dilakukan pada exact head `53270d0cd679a788b25f6bfe73c4a2c22c3ac2fd`. Folder backend Booking berisi 51 file; inventaris mencakup unit test, HTTP integration test, PostgreSQL integration test, dan subfolder `security/`. Frontend terkait berada pada `apps/web/src/modules/booking/` dengan halaman public checkout, Booking management, Participant management, payment reminder, payment status/attempt, dan refund.
- **CheckoutContext:** controller, DTO, service, unit test DTO/service, HTTP integration test, dan PostgreSQL integration test berada dalam satu kelompok `checkout-context.*`. Ini konsisten dan tidak perlu dipecah atau digabung dengan Create Booking. Frontend public checkout berada pada `public-checkout-flow.tsx` dan dipanggil dari route `(public)/checkout/page.tsx`; route tersebut hanya menjadi adapter halaman. Nama saat ini cukup deskriptif, sehingga belum ada rename/move yang dibenarkan oleh audit.
- **Create Booking:** `create-booking.controller.ts`, DTO, service, dan test terkelompok berdasarkan command pembuatan. Prefix `create-booking` masih berguna untuk membedakannya dari query/read dan lifecycle command lain. Service 803 baris dicatat sebagai file besar yang perlu dipantau, tetapi pemecahan internal tidak termasuk cleanup nama/lokasi dan tidak dilakukan.
- **Booking read:** controller/service/test memiliki prefix `booking-read` yang berulang dengan folder domain. Ini kandidat rename paling sederhana ke nama lokal folder, tetapi belum dilakukan sebelum pemindaian seluruh import lintas branch dan test selesai. Service read juga mengandung query operasional Booking yang berbeda dari command; jangan digabung dengan Create Booking.
- **Participant read dan permit:** endpoint read `/admin/participants` menggunakan controller/service khusus, sedangkan permit menggunakan endpoint operasi Departure, DTO, service, test, dan module terpisah. Keduanya bukan satu tanggung jawab. Proteksi PII tetap berada di `booking/security/`; command backfill permit mengimpor enkripsi PII dari sana. Jangan memindahkan atau menggabungkan batas keamanan tersebut.
- **Ketidaksimetrian lokasi lintas layer:** backend ParticipantPermitModule berada di `apps/api/src/modules/booking/participant-permit.module.ts` dan didaftarkan langsung di AppModule; frontend workspace permit berada di `apps/web/src/modules/operations/participant-permits/` dan route CMS berada di `dashboard/permits/page.tsx`. Ini menunjukkan permit diperlakukan sebagai operasi Departure di frontend, tetapi sebagai bagian Booking di backend. Perlu keputusan struktur lintas layer sebelum pemindahan; jangan memindahkannya sepihak hanya untuk menyamakan nama folder.
- **Payment reminder dan deadline:** reminder controller/service/test serta fungsi deadline berada pada domain Booking dan dipakai frontend `participant-payment-reminder-view.tsx`; nama-namanya menggambarkan konteks pembayaran dan tidak perlu digabung ke Participant read. Helper frontend `participant-age.ts` dan test-nya adalah validasi form peserta yang terpakai pada public checkout; tetap terpisah sebagai helper kecil.
- **Test grouping:** test backend tetap berdekatan dengan unit yang diuji. Suffix `.spec` dan penamaan spesifik seperti `.postgres.integration.spec`, `.controller.http.integration.spec`, `.calendar.spec`, `.money.spec`, dan `.address-policy.spec` membawa informasi jenis cakupan test; jangan diringkas menjadi satu test generik atau dipindah tanpa pola test repository yang konsisten.
- **Kesimpulan penataan:** CheckoutContext dan Create Booking sudah memiliki pengelompokan yang masuk akal. Booking read merupakan kandidat rename setelah referensi lengkap diverifikasi. Participant read/permit dan reminder tetap terpisah. Penempatan ParticipantPermit lintas backend/frontend perlu dicatat sebagai inkonsistensi struktur untuk keputusan berikutnya, bukan diubah otomatis. Belum ada rename atau pemindahan runtime file pada tahap ini.
- Tidak ada perubahan logic, route, DTO, policy, schema, migration, permission, transaksi, atau business behavior. Audit lanjutan perlu menyelesaikan pemetaan referensi lintas repository sebelum melakukan rename yang aman.

### 9.508 — Audit Cancellation, Reschedule, Pricing, dan Payment support pada domain Booking

- **Cancellation:** `booking-cancellation.controller.ts`, DTO, service, dan unit test merupakan satu vertical slice. Controller melayani create/list/review request; service memiliki transaksi, idempotency, audit, dan outbox. Frontend panel berada pada `booking-cancellation-review-panel.tsx` dan secara eksplisit hanya menyediakan penolakan; persetujuan dinonaktifkan sampai dampak lifecycle Booking/peserta, kapasitas, PaymentObligation, dan Refund terintegrasi. Maka struktur file backend sudah terkelompok, tetapi acceptance workflow cancellation masih **perlu penyempurnaan / belum matang**. Ini bukan alasan untuk mengganti nama atau memindahkan file.
- **Reschedule:** controller, DTO, service, policy, unit policy test, dan PostgreSQL integration test terkelompok berdasarkan lifecycle. Policy 18 baris dipisah karena merupakan aturan kalender Jakarta dan dipakai sebagai helper domain yang dapat diuji mandiri; jangan digabung ke service 696 baris. Service bergantung pada PaymentAllocation dan CapacityAllocation sehingga pemisahan lintas module adalah boundary yang bermakna. Frontend reschedule dikelola dari `booking-management-view.tsx`; bukan perlu membuat folder/file baru.
- **Payment deadline:** `payment-deadline.ts` dan test-nya adalah helper domain bersama untuk kalkulasi kalender Jakarta dan deadline H-3. Reschedule policy mengimpor helper ini; karena itu jangan pindahkan ke dalam file reschedule atau payment worker secara khusus. Penamaan saat ini cukup ringkas dan tepat.
- **Pricing:** `booking-price-calculator.ts` beserta test dan `booking-price-snapshot.service.ts` beserta unit/PostgreSQL integration test mewakili dua tanggung jawab berbeda: kalkulasi murni dan persistensi snapshot. Memisahkannya menjaga kalkulasi dapat diuji tanpa database dan snapshot tetap berada dalam transaksi pemanggil. Jangan digabung meskipun keduanya memiliki prefix Booking. Tidak ada alasan memindahkannya ke Payment karena snapshot harga adalah data Booking.
- **Refund boundary:** refund calculation dan FIFO source allocation berada pada `apps/api/src/modules/refund/`; pembuatan/keputusan/payout Refund berada di `apps/api/src/modules/payment/`. Booking Cancellation tidak seharusnya memiliki duplikasi kalkulasi Refund. Struktur lintas module ini menunjukkan pemisahan antara policy calculation, payment orchestration, dan Booking lifecycle; pertahankan sampai ada keputusan arsitektur berbeda.
- **Payment reminder:** controller/service/test memakai data Participant, tetapi tujuan utamanya adalah daftar pengingat pelunasan H-7..H-3 dengan akses PII, audit read, dan integrasi proteksi nomor WhatsApp. Nama `participant-payment-reminder.*` masih tepat karena menyatakan konteks peserta sekaligus tujuan operasional. Jangan gabungkan ke ParticipantReadService atau PaymentAttemptService.
- **Module registration:** BookingModule mengumpulkan provider/controller untuk Create, Checkout, read, reschedule, cancellation, reminder, pricing, dan participant read. Ini masih satu domain module, sementara PaymentModule menyediakan obligation, allocation, Midtrans, attempt, forfeiture, dan Refund orchestration. ParticipantPermitModule terdaftar terpisah di AppModule. Pendaftaran module bukan alasan memindahkan implementasi ke folder lain tanpa mengaudit dependency graph penuh.
- **Penamaan:** awalan `booking-cancellation` dan `booking-reschedule` tidak dianggap redundan saat ini karena menjelaskan lifecycle berbeda; bila kelak ditata ke subfolder, nama file lokal dapat dipersingkat tetapi manfaatnya belum cukup untuk memicu pemindahan massal. Nama `booking-price-calculator` dan `booking-price-snapshot` juga masih membedakan fungsi dengan baik.
- **Status domain:** struktur cancellation/reschedule/pricing/payment support pada Booking cukup jelas dan terpisah; cancellation acceptance belum matang karena approval belum diaktifkan; reschedule memiliki test policy dan PostgreSQL integration namun status akhir tetap perlu dinilai dari acceptance/E2E keseluruhan. Tidak ada perubahan logic, route, DTO, policy, schema, migration, transaksi, permission, atau business behavior dalam audit ini.
- **Keputusan audit saat ini:** belum ada rename/move yang lebih aman dan bernilai dibanding biaya perubahan referensi lintas module. Audit Booking kini mencakup Create, Checkout, Read, Participant, Permit, Cancellation, Reschedule, Pricing, dan Payment Reminder. Tahap berikutnya adalah memetakan seluruh referensi filename kandidat (terutama `booking-read.*`) di source, tests, scripts, config, dan docs sebelum melakukan satu batch rename yang benar-benar terverifikasi.

### 9.509 — Audit struktur Catalog, Travel Product, Package, dan Destination

- **Cakupan inventaris:** backend `apps/api/src/modules/catalog/` memiliki 35 file; frontend `apps/web/src/modules/catalog/` dan `apps/web/src/modules/packages/` memisahkan workspace CMS dari public catalog/detail. API Catalog terdiri dari product admin/public, destination public, source master, pricing, itinerary, media, revision coordinator, snapshot builder/registry, DTO, dan test unit/PostgreSQL integration.
- **Pusat domain Travel Product:** `TravelProductAdminController/Service` mengelola lifecycle draft, review, publish, unpublish, availability, preview, dan pengelolaan konten. Public controller/service membaca published revision. Revision coordinator, snapshot builder, dan snapshot registry terpisah dan diregistrasikan melalui CatalogModule. Pemisahan ini mencerminkan lifecycle dan snapshot boundary; jangan digabung atau dipindah hanya untuk mengurangi jumlah file.
- **Ukuran service:** `travel-product-admin.service.ts` sekitar 1.078 baris dan `catalog-pricing.service.ts` sekitar 1.221 baris. Keduanya merupakan file besar dengan beberapa operasi; perlu dicatat sebagai **perlu penyempurnaan / belum matang untuk audit internal tanggung jawab**, tetapi pemecahan service atau perubahan logic berada di luar pekerjaan rename/struktur ringan saat ini. Jangan memecah secara mekanis.
- **Subdomain source, pricing, itinerary:** controller/service dan DTO masing-masing memiliki kelompok nama yang cukup konsisten. `catalog-source`, `catalog-pricing`, dan `catalog-itinerary` masih relevan karena menjelaskan kapabilitas Catalog yang berbeda. `destination-public.*` membedakan public read destination dari admin source management; jangan hapus penanda public.
- **Frontend CMS:** `TripManagementView` mengelola lifecycle produk dan preview/review/publish; `CatalogPricingManagementView` mengelola harga serta komponen terkait; itinerary, meeting point, inclusions/exclusions, add-ons, dan media memiliki view terpisah. Pemisahan ini membuat workspace besar tidak menumpuk dalam satu komponen dan tidak perlu dikonsolidasikan.
- **Frontend public:** route public `/packages`, `/packages/[slug]`, kategori Open Trip, dan Private Trip menggunakan modul `apps/web/src/modules/packages/`; public API berada pada `/public/travel-products` dan memakai Travel Product snapshot. Istilah Package di UI publik dan Travel Product pada backend bukan otomatis duplikasi: Package adalah konsep komersial di dalam satu Travel Product. Pertahankan perbedaan konsep tersebut.
- **Legacy alias import:** `apps/web/tsconfig.json` memetakan `@/features/*` ke `./src/modules/*`, sedangkan `@/*` dipetakan ke `./src/*`. Jadi import seperti `@/features/packages/package-management-view` sebenarnya menunjuk ke `src/modules/packages/package-management-view.tsx`; bukan file hilang. Alias `@/features/*` adalah kompatibilitas penamaan lama dan menyebabkan dua pola import untuk isi folder yang sama. Catat sebagai kandidat normalisasi import di masa penataan frontend, tetapi jangan ubah seluruh import atau tsconfig tanpa menghitung semua referensi.
- **Route adapter:** `dashboard/[section]/page.tsx` memilih TripManagementView untuk section trips dan CatalogPricingManagementView untuk packages ketika `NEXT_PUBLIC_DATA_MODE=api`; mode non-API memakai PackageManagementView dan DestinationManagementView sebagai fixture/mock workspace. Ini menunjukkan dua mode data berbeda yang memang dikondisikan konfigurasi. Jangan menghapus view mock atau menganggapnya unreachable hanya dari nama.
- **Naming:** nama `catalog-*.*` pada kelompok source/pricing/itinerary berulang dengan nama folder, tetapi saat ini membantu membedakan kelompok lintas domain dan komponen frontend. Kandidat pengurangan prefix harus dinilai bersama seluruh import dan konsistensi naming module; belum ada rename/move yang cukup aman untuk dilakukan pada audit ini.
- **Status audit:** struktur API Catalog secara umum terkelompok menurut lifecycle dan kapabilitas; frontend memisahkan CMS/public packages secara masuk akal. Area yang perlu penyempurnaan adalah audit internal service besar dan normalisasi alias import lama. Belum ada bukti untuk menyatakan seluruh Catalog acceptance flow sudah matang/selesai dari inspeksi struktur saja.
- Tidak ada perubahan runtime, route, DTO, policy, schema, migration, service logic, alias, atau konfigurasi. Tidak ada file yang dipindah atau diganti nama dalam tahap ini.

### 9.510 — Audit struktur CMS, Website Content, Team, dan Media

- **Cakupan inventaris:** backend `apps/api/src/modules/cms/` berisi 46 file termasuk DTO dan test; `apps/api/src/modules/media/` berisi 46 file. Frontend CMS website berada di `apps/web/src/modules/website-content/`, Team Directory di `apps/web/src/modules/team/`, sedangkan integrasi media katalog produk tetap berada pada modul Catalog.
- **Batas modul backend:** `CmsModule` mengimpor `MediaModule` dan mendaftarkan controller CMS untuk halaman, source (FAQ/gallery/navigation), site configuration, team member profile, dan route admin CMS media. `MediaModule` memiliki controller delivery/storage dan mengekspor MediaStorageGateway, MediaImageProcessingGateway, MediaRuntimeService, MediaDeliveryService, MediaVisibilityService, dan MediaLibraryService. Pemisahan CMS sebagai domain konten/workflow dan Media sebagai infrastruktur aset adalah tepat; jangan gabungkan kedua folder.
- **Admin media adapter:** `cms-media.controller.ts` menyediakan route `/admin/cms/media` dan memakai MediaLibraryService, MediaRuntimeService, serta MediaVisibilityService. DTO upload intent, make public, dan rescan ditempatkan di `modules/media/dto/`, karena kontrak itu bagian dari operasi Media lintas domain. Pertahankan adapter CMS dan layanan Media pada modul masing-masing.
- **CMS Page:** `cms-page-admin.controller`, `cms-page-public.controller`, `cms-page.service`, `cms-template.registry`, dan DTO membentuk satu kelompok pengelolaan halaman berbasis template. Test unit dan PostgreSQL/HTTP integration terpisah sesuai level pengujian. Prefix `cms-page` berguna untuk konteks lintas domain, walau berulang di dalam folder CMS; belum ada alasan cukup kuat untuk rename massal tanpa scan seluruh import.
- **CMS Source:** `cms-source.controller/service` mengelola navigation menus, FAQ, dan gallery. Ini merupakan master/content source yang berbeda dari halaman CMS dan site configuration. Nama source cukup umum; jangan menggabungkan service ke CMS Page atau Website Content hanya untuk mengurangi file.
- **Site Configuration:** admin/public controller, service, registry, DTO, dan starter provisioning terpisah. Registry dan provisioning memiliki lifecycle berbeda dari operasi halaman dan sumber konten. `site-configuration.service.ts` sekitar 564 baris dan `cms-starter-provisioning.service.ts` sekitar 386 baris; struktur terpisah dipertahankan.
- **Team Member Profile:** admin/public controller dan service membentuk lifecycle draft-preview-publish-unpublish-archive serta reorder. DTO dipisah berdasarkan create, draft content, lifecycle, media association, dan reorder. Service sekitar 903 baris dan mengintegrasikan MediaDeliveryService/MediaStorageGateway. Ini **perlu penyempurnaan / belum matang untuk audit internal tanggung jawab**, tetapi tidak boleh dipecah tanpa pekerjaan refactor terpisah dan tes regresi.
- **Media internal:** pemisahan database, gateway, service, adapter storage, scanner, delivery, worker cleanup, cache invalidation, dan variant processing menunjukkan batas teknis yang berbeda. Test worker, gateway, runtime, local filesystem, dan integration tetap mempertahankan suffix yang mengidentifikasi level/komponen. Jangan konsolidasikan file-file tersebut hanya karena semuanya berawalan `media-`.
- **Frontend Website Content:** `cms-content-editor.tsx` (774 baris), `cms-landing-page-editor.tsx` (417), `cms-gallery-manager.tsx` (214), `cms-media-library.tsx` (206), dan `cms-navigation-manager.tsx` (185) adalah workspace berbeda. Prefix `cms-` membantu membedakan editor CMS dari komponen public. Content editor yang besar dicatat untuk audit tanggung jawab berikutnya, bukan dipecah dalam pekerjaan rename.
- **Frontend Team:** `cms-team-directory-manager.tsx` (590 baris) berada dalam modul Team, sedangkan `team-directory`, preview, model, provider, repository, dan demo/mock data melayani tampilan public serta mode data. Jangan memindahkan Team ke Website Content hanya karena manajemennya berasal dari CMS; domain Team juga punya public directory sendiri.
- **Frontend repository pattern:** Website Content dan Team masing-masing memisahkan model, repository interface, API adapter, mock repository/provider, dan komponen tampilan. Ini konsisten dengan mode API dan mock. Nama `api.ts` cukup generik tetapi aman karena folder sudah memberi konteks; belum ada bukti bahwa file tersebut harus digabung atau dipindah.
- **Routing dashboard:** `dashboard/[section]/page.tsx` menghubungkan section media, gallery, navigation, team, dan content ke komponen pada modul Website Content/Team. Ini adapter routing, bukan alasan memindahkan domain backend. Public page content mengambil `/public/pages/:slug`; Team Directory memakai route publik terpisah.
- **Status audit:** pemisahan CMS, Team, Catalog Media adapter, dan Media infrastructure cukup jelas. Area yang perlu penyempurnaan adalah ukuran beberapa service/editor besar dan audit konsistensi alias import frontend lama (`@/features/*` yang diarahkan ke `src/modules/*`). Belum ada bukti acceptance yang cukup untuk memberi status seluruh CMS/Media **sudah matang** atau **selesai** hanya dari struktur.
- **Naming/move decision:** tidak ada file yang aman dipindah/diganti nama pada batch ini tanpa memperbesar risiko referensi lintas modul. Prefix CMS dan Media yang tampak redundan tetap membawa konteks saat file dirujuk lintas folder. Tidak dilakukan rename, move, merge, atau perubahan runtime.
- Tidak ada perubahan route, DTO, permission, policy, schema, migration, service logic, worker, storage, media visibility, atau konfigurasi.

### 9.511 — Audit struktur Identity & Access, Auth, Authorization, Audit, dan Owner Bootstrap

- **Cakupan inventaris:** backend `apps/api/src/modules/identity-access/` terdiri dari kelompok `auth/`, `authorization/`, `audit/`, dan `security/`, beserta `identity-access.module.ts`. Frontend memiliki `apps/web/src/modules/identity/` untuk session/authentication dan pengelolaan akses, serta `apps/web/src/modules/audit/` untuk audit log. Route login, invite acceptance, password reset, dan admin auth berada di route group App Router. Bootstrap Owner berada pada command terpisah `apps/api/src/commands/first-owner-bootstrap.ts`.
- **Batas modul utama:** `IdentityAccessModule` mendaftarkan Auth, MFA, Identity Lifecycle, Audit Read dan guard/security providers. Pembagian `auth/`, `authorization/`, `audit/`, dan `security/` sesuai tanggung jawab serta trust boundary; jangan satukan hanya demi mengurangi folder.
- **Authentication/session:** `auth.controller.ts`, `auth.service.ts`, `auth.types.ts`, `login.dto.ts`, `current-user.decorator.ts`, `session-auth.guard.ts`, `session-cookie.ts`, dan `session-token.ts` membentuk alur kredensial, sesi, cookie, serta current user. File session-cookie/token dipisah dari AuthService karena utilitas token/cookie dipakai lintas controller/guard dan punya fokus keamanan yang spesifik. MFA controller/service/DTO berada dalam `auth/` sebagai bagian lifecycle authentication, sementara enkripsi MFA, TOTP, dan password hashing berada di `security/`; pertahankan batas tersebut.
- **Identity lifecycle:** controller, DTO, service, unit test, dan integration test mengelola undangan, reset password, akun, role, dan permission assignment. Prefix `identity-lifecycle` membantu membedakan lifecycle administrasi identitas dari login/session. Jangan memindahkan service ke `authorization/`: ia mengelola user/role/permission lifecycle sekaligus undangan dan password reset.
- **Authorization:** `permissions.decorator/guard` dan `step-up.decorator/guard` adalah dua mekanisme berbeda: pemeriksaan permission dan pembuktian MFA terbaru untuk tindakan sensitif. Pertahankan terpisah dari authentication serta dari satu sama lain. Test `permissions.guard.owner-bypass.spec.ts` dan `step-up.guard.spec.ts` memiliki konteks khusus yang jangan dihilangkan saat penataan nama.
- **Audit:** `AuditService` adalah writer lintas domain, sedangkan `AuditReadService` dan `AuditReadController` menyediakan akses baca admin. Frontend pembaca audit berada di `modules/audit/`, bukan `modules/identity/`; ini konsisten dengan audit sebagai kapabilitas lintas domain meskipun backend implementasinya dikelompokkan di IdentityAccess. AuditEvent tidak boleh diperlakukan sebagai data CRUD biasa atau dipindah ke UI identity access tanpa alasan arsitektural.
- **Security support:** `csrf-token.service`, `csrf.guard`, `rate-limit.service`, `password-hasher`, `mfa-encryption.service`, `totp.service`, identity delivery envelope dan email worker berada pada `security/`. Ini batas infrastruktur keamanan yang benar. `origin-policy.ts` berada di `apps/api/src/security/` dan dipasang pada bootstrap HTTP di `main.ts`; cakupannya origin/CORS policy tingkat aplikasi, bukan hanya Identity Access, sehingga jangan dipindahkan ke modul identity.
- **Owner bootstrap:** `first-owner-bootstrap.ts` ditempatkan di `apps/api/src/commands/`, memvalidasi target database dan identitas database sebelum memanggil lifecycle bootstrap. Pemisahan command deployment dari endpoint/controller runtime tepat; jangan pindahkan ke `auth/` atau jadikan route publik.
- **Frontend identity:** `modules/identity/auth.ts` menyediakan API session/auth; `auth-gate.tsx` menjadi boundary UI untuk sesi; `admin-access-view.tsx` menangani administrasi akses; `accept-invite.tsx` dan `reset-password.tsx` menangani token-based public flows. File-file tersebut memiliki tanggung jawab UI/API berbeda dan tidak perlu dikonsolidasikan.
- **Frontend audit dan route:** `modules/audit/audit-log-view.tsx` menangani pencarian/pembacaan immutable audit log. Route group `(auth)` dan `(admin-auth)` adalah pengelompokan Next.js routing, bukan duplikasi modul. Referensi frontend masih menggunakan alias legacy `@/features/identity/*` untuk file di `src/modules/identity/*`, konsisten dengan temuan Catalog/CMS; normalisasi alias perlu dilakukan sebagai pekerjaan lintas frontend setelah seluruh referensi dipetakan, bukan secara parsial di domain ini.
- **Naming:** nama file seperti `auth.service`, `mfa.service`, `identity-lifecycle.service`, `audit.service`, `audit-read.service`, dan `identity-email-delivery.worker` menyatakan tanggung jawab spesifik. Pengulangan `identity` pada email delivery/envelope masih membantu identifikasi lintas folder dan event. Tidak ditemukan rename/move sederhana yang jelas memberi manfaat tanpa mengaburkan boundary. Suffix test (`.spec`, `.integration.spec`, `.http.integration.spec`, `.postgres.integration.spec`) membedakan level pengujian; pertahankan.
- **Status audit:** struktur Identity & Access secara umum **sudah matang pada pemisahan tanggung jawab dan security boundary**. Status tersebut bukan klaim bahwa semua authentication/authorization acceptance telah lulus atau modul telah **selesai**; kesiapan rilis tetap bergantung pada hasil test/CI dan acceptance journey. File service/controller besar dan konsistensi alias import merupakan kandidat audit lanjutan, bukan alasan memecah file pada pekerjaan penamaan ini.
- **Tidak termasuk scope V1:** public customer login/participant portal tidak menjadi gap Identity Access; NUN V1 tetap memakai Owner/Admin dan alur participant tanpa akun pelanggan. Jangan menambah endpoint atau UI customer auth berdasarkan asumsi bahwa setiap domain harus memiliki login.
- **Keputusan struktur:** tidak ada file yang dipindah, digabung, atau diganti nama pada audit ini. Batas Auth, Authorization, Audit, Security, Owner Bootstrap, dan origin policy dipertahankan. Tidak ada perubahan route, permission, MFA/step-up, session, CSRF, audit behavior, bootstrap, schema, migration, service logic, atau konfigurasi.

### 9.512 — Audit struktur Payment, Refund, dan payment exceptions

- **Cakupan inventaris:** backend `apps/api/src/modules/payment/` (Payment Obligation, Payment Attempt, Allocation, Midtrans, H-3 forfeiture worker, Refund creation/decision/payout); `modules/refund/` (kalkulasi kebijakan dan FIFO source allocation); `modules/payment-exceptions/` (exception pembayaran masuk dan return payout); serta `modules/refund-payout-exceptions/` (exception payout Refund). Frontend operasional terkait berada di `apps/web/src/modules/booking/`: `payment-status-view.tsx`, `payment-attempt-management-view.tsx`, `refund-management-view.tsx`, dan `participant-payment-reminder-view.tsx`. Halaman publik `app/(public)/refund/page.tsx` hanya merender konten kebijakan Refund dari CMS, bukan workflow pengajuan/pengelolaan Refund.
- **Payment core:** `payment.module.ts` mengelompokkan provider Midtrans, PaymentAttempt, PaymentObligation, PaymentAllocation, H-3 worker, serta Refund creation/decision/payout. Pemisahan file per service dan controller menjaga transaction/lifecycle boundaries. PaymentAttempt mengorkestrasi provider status dan ledger/allocation; PaymentObligation menyimpan kewajiban Booking; PaymentAllocation menghitung bagian peserta. Ketiganya tidak boleh digabung menjadi satu service besar.
- **Provider boundary:** `midtrans.service.ts` dan `midtrans-webhook.controller.ts` terpisah dari PaymentAttempt orchestration. Ini menjaga integrasi provider, verifikasi notifikasi, serta ketidakpastian hasil request sebagai tanggung jawab tersendiri. Jangan memindahkan webhook ke Booking atau Refund.
- **Refund domain:** `refund/refund-calculation.ts` adalah kalkulasi murni tanggal kalender dan nominal/persentase; `refund-source-allocation.ts` adalah atribusi sumber pembayaran FIFO. Keduanya dipakai Refund creation service di modul Payment. Pemisahan kalkulasi dari transaksi/persistensi tepat dan memudahkan pengujian deterministik. FIFO hanya atribusi sumber, bukan penentu kelayakan atau jumlah entitlement.
- **Refund lifecycle:** `refund-creation.*`, `refund-decision.*`, dan `refund-payout.*` merupakan tiga tahap berbeda: membuat/snapshot entitlement, keputusan admin, dan pencatatan payout. Controller, DTO, service, serta test yang menyertainya tidak perlu dikonsolidasikan. Payout juga menggunakan Media untuk bukti, sehingga dependency media bukan alasan memindahkan payout ke modul Media.
- **Exception boundaries:** `payment-exceptions/` menangani exception pembayaran masuk dan proses return payout yang terkait exception tersebut. `refund-payout-exceptions/` menangani exception atas payout Refund yang sudah memiliki Refund/Payout Attempt. Nama keduanya mirip tetapi endpoint, aggregate, permission, dan lifecycle berbeda; jangan disatukan atau disingkat sampai makna domain hilang. Keduanya didaftarkan di AppModule terpisah dari PaymentModule; PaymentModule sendiri digunakan melalui BookingModule. Pemisahan ini merupakan boundary operasional yang disengaja.
- **Frontend:** UI status pembayaran publik, pengelolaan Payment Attempt admin, pengelolaan Refund admin, dan pengingat saldo peserta dikelompokkan di Booking karena konteks utamanya adalah Booking/participant. Walau prefix `payment-` dan `refund-` berulang di folder Booking, prefix ini membantu pembaca dan impor lintas modul. Belum ada bukti yang cukup untuk memindahkan UI tersebut ke modul frontend baru.
- **Penamaan dan test:** nama seperti `payment-attempt.admin-list.spec.ts`, `payment-attempt.postgres.integration.spec.ts`, dan `refund-creation.postgres.integration.spec.ts` menunjukkan fokus/tingkat test. Pertahankan suffix level test. DTO payout berada di `payment/dto/`, sedangkan DTO exception berada di folder exception masing-masing; struktur ini menjaga kontrak tetap dekat dengan controller pemiliknya.
- **Temuan konsistensi untuk audit lanjutan:** beberapa helper nominal internal memakai istilah `minorUnits`/fungsi `moneyToMinorUnits`, sementara kebijakan produk menetapkan Rupiah bulat tanpa pecahan. Helper tersebut merupakan representasi integer internal dan saat ini dipakai dengan faktor skala tertentu; jangan mengganti nama atau skala hanya berdasarkan istilah. Perlu audit referensi dan kontrak lintas domain sebelum menyimpulkan nama yang lebih tepat. Ini bukan perubahan pada audit struktur saat ini.
- **Status audit:** pemisahan Payment core, Refund calculation, Refund lifecycle, incoming payment exceptions, dan Refund payout exceptions **sudah matang pada level struktur/boundary**. Status ini tidak berarti semua acceptance Refund/payout atau browser E2E sudah selesai; release gaps yang tercatat pada PR tetap berlaku. File service besar dapat menjadi kandidat audit tanggung jawab terpisah, bukan alasan mengubah nama atau memecah file dalam batch ini.
- **Keputusan struktur:** tidak ditemukan rename/move/merge sederhana yang aman dan memberi manfaat nyata. Prefix Payment/Refund tetap dibutuhkan lintas domain; folder exception terpisah karena aggregate, endpoint, permission, dan alur yang berbeda. Tidak ada perubahan route, DTO, permission, policy, perhitungan, transaksi, idempotency, provider, worker, schema, migration, atau UI behavior.

### 9.513 — Audit struktur Scheduling, Departure, Capacity, Meeting Point, dan availability

- **Cakupan inventaris:** backend `apps/api/src/modules/scheduling/` berisi Departure Management (controller/service/DTO), Departure Public (controller/service), Capacity Allocation (service), serta unit/PostgreSQL/HTTP integration tests. Backend manifest tetap berada di `modules/operations/departure-manifest/`; reschedule participant tetap di Booking. Frontend Departure Management berada di `apps/web/src/modules/scheduling/`; master/assignment Meeting Point dan Trip Availability berada di Catalog; manifest berada di Operations.
- **Scheduling module:** `scheduling.module.ts` menggabungkan admin Departure management, public Departure read, dan CapacityAllocationService. Ketiganya satu bounded context operasional Departure: admin mengelola jadwal, public service menyajikan keberangkatan yang dapat dipesan, dan capacity service menjaga alokasi. Controller/service public dipisah dari admin, sehingga tidak perlu dipisah folder hanya untuk menambah kedalaman struktur.
- **Departure management:** `departure-management.controller.ts`, `departure-management.service.ts`, `create-departure.dto.ts`, `update-departure.dto.ts`, dan `replace-departure-meeting-points.dto.ts` membentuk satu vertical slice. Prefix `departure-management` sedikit berulang dalam folder Scheduling, tetapi memperjelas nama ketika dibaca dari luar folder; belum ada manfaat kuat untuk menghapus prefix. Service merupakan file besar dan memuat beberapa operasi Departure (create/update/list/detail/meeting point assignment); tandai **perlu penyempurnaan / belum matang untuk audit internal tanggung jawab**, namun tidak dipecah pada pekerjaan naming/structure.
- **Public availability:** `departure-public.controller.ts` dan `departure-public.service.ts` menyediakan public list/detail dengan filter product/package/date dan no-store. Unit, PostgreSQL, dan HTTP route tests memiliki suffix cakupan yang jelas. Public query merupakan pembacaan Departure, bukan implementasi katalog produk; pertahankan dalam Scheduling.
- **Capacity Allocation:** `capacity-allocation.service.ts` berdiri sendiri dari Departure CRUD karena reserve/release, cohort membership, dan race-safe capacity accounting merupakan boundary transaksi tersendiri. Unit dan PostgreSQL integration tests dipisah sesuai tujuan. Jangan gabungkan ke DepartureManagementService atau BookingRescheduleService; Booking/Reschedule menggunakan service ini sebagai kontrak lintas modul.
- **Meeting Point:** master Meeting Point dan relasi/fee ke Price Package berada di Catalog (UI `package-meeting-points-management-view.tsx`, dikelola dari Catalog Pricing workspace). Penetapan Meeting Point yang eligible untuk suatu Departure berada di Scheduling melalui `replace-departure-meeting-points.dto.ts` dan operasi pada Departure Management. Ini pembagian yang tepat: master/commercial eligibility milik Catalog, assignment operasional pada Departure milik Scheduling. Jangan memindahkan seluruh Meeting Point ke Scheduling hanya karena Departure memilih titik kumpul.
- **Availability:** `trip-availability-view.tsx` dan endpoint `admin/catalog/travel-products/availability` berada di Catalog karena ON/OFF adalah ketersediaan Travel Product untuk katalog; Departure Public membaca Departure yang eligible dan kapasitas aktual. Availability bukan duplikasi Departure schedule dan tidak perlu dipindah ke Scheduling.
- **Operations integration:** `departure-management-view.tsx` menampilkan Departure dan mengintegrasikan Crew Roster serta Departure Manifest panels melalui komponen dari Operations. Backend manifest terdaftar sebagai `DepartureManifestModule` terpisah di AppModule, menggunakan PII/WhatsApp boundaries. Manifest bukan bagian dari Scheduling hanya karena membutuhkan Departure ID. Jangan pindahkan atau satukan.
- **Reschedule:** Booking owns reschedule lifecycle; `booking-reschedule.service.ts` memanggil CapacityAllocationService dan policy tanggal kalender terpisah di `booking-reschedule.policy.ts`. Dependency lintas modul ini tepat: Booking mengorkestrasi participant mutation, Scheduling menjaga kapasitas Departure. Jangan memindahkan reschedule ke Scheduling.
- **Temuan konsistensi kontrak untuk tindak lanjut:** `CapacityAllocationService` secara eksplisit mendukung `PARTICIPANT` dan `GROUP`, serta unit test menguji kedua mode. Namun `CreateDepartureDto.capacityUnit` saat ini hanya menerima `PARTICIPANT` melalui `@IsIn(['PARTICIPANT'])`, sementara tipe DTO mendeklarasikan union `'PARTICIPANT' | 'GROUP'`. Ini mismatch antara tipe/kapabilitas service dan validasi create request yang perlu ditandai sebagai **salah/tidak sesuai kesepakatan** untuk audit kontrak terpisah. Tidak diperbaiki di sini karena dapat memengaruhi kebijakan kapasitas Open Trip/Private Trip dan kontrak API.
- **Penamaan lintas frontend:** file Scheduling menggunakan `@/features/identity/auth-gate` dan beberapa Catalog UI menggunakan `@/features/identity/auth`, sementara impor modul lain memakai `@/modules/...`. Ini konsisten dengan temuan alias legacy `@/features/*` di audit Catalog/CMS. Perlu inventarisasi dan normalisasi global satu kali; jangan mengubah alias/import parsial di domain ini.
- **Test/migration:** test names `capacity-allocation.*`, `departure-management.*`, dan `departure-public.*` mempertahankan fokus tanggung jawab dan level pengujian. Migration historis Capacity/Departure/availability/reschedule tidak dipindah, digabung, atau diubah; audit ini hanya mengamati lokasi dan keterkaitan.
- **Status audit:** pembagian Catalog master Meeting Point/availability, Scheduling Departure/public/capacity, Booking reschedule, dan Operations manifest **sudah matang pada level boundary**. Departure Management service dan UI kompleks masih **perlu penyempurnaan / belum matang untuk audit internal tanggung jawab**; tidak ada dasar untuk mengklaim semua acceptance/E2E selesai hanya dari struktur/test files.
- **Keputusan struktur:** tidak ditemukan rename/move/merge sederhana yang aman dan memberi manfaat nyata. Nama folder `scheduling` sesuai domain; Meeting Point, Availability, Manifest, dan Reschedule sengaja tetap di domain pemiliknya. Tidak ada perubahan route, DTO, permission, policy, capacity algorithm, transaksi, schema, migration, service logic, atau UI behavior.

### 9.514 — Audit struktur Operations: CrewProfile, CrewRoster, Departure Manifest, dan Participant Permit

- **Cakupan inventaris:** backend Operations berisi operations/crew-profiles/, operations/crew-roster/, dan operations/departure-manifest/. Frontend memiliki modules/operations/crew-roster/, departure-manifest/, dan participant-permits/. Participant Permit backend saat ini berada di modules/booking/participant-permit.\*. Root AppModule mendaftarkan CrewProfiles, CrewRoster, DepartureManifest, dan ParticipantPermit sebagai module terpisah. Audit ini melengkapi catatan implementasi CrewRoster/Manifest/Permit pada §9.351–§9.356 dan bukti CI terkait; tidak mengulang klaim bahwa fitur baru dibuat pada audit struktur ini.
- **CrewProfile vs CrewRoster:** CrewProfilesModule mengelola master profil kru pada route /admin/crew (list, create, update, deactivate, private-contact read). CrewRosterModule mengelola penempatan profil aktif ke Departure pada route /admin/operations/departures/:departureId/crew-roster (list/create/update/remove). Keduanya memiliki module/controller/service/DTO/test sendiri. Ini dua aggregate dan lifecycle berbeda: profil kru dapat digunakan lintas Departure, sedangkan roster adalah relasi penugasan per Departure. Jangan gabungkan folder atau service hanya karena roster mereferensikan CrewProfile.
- **Private contact boundary:** CrewProfile service memiliki operasi private-contact terpisah dari list internal dan memerlukan permission crew.pii.read, departure scope, alasan akses, no-store, serta AuditEvent. CrewRoster read hanya memilih nama profil dan field roster, tidak memilih phone_private. Pemisahan data dan permission ini merupakan security boundary yang harus dipertahankan; jangan pindahkan nomor privat ke response roster atau helper frontend.
- **CrewRoster transaction boundary:** service mengunci Departure dan CrewProfile saat assignment, memeriksa profil aktif/duplikasi peran, memakai idempotency key, version check, dan AuditEvent. Unit/PostgreSQL concurrency coverage tetap berada dekat dengan service. crew-roster-data.ts hanya helper pagination frontend untuk mengambil seluruh halaman CrewProfile aktif, bukan repository domain baru; lokasinya bersama panel roster sudah tepat.
- **Frontend Crew operations:** crew-roster-panel.tsx ditempatkan pada modul Operations dan dipakai di departure-management-view.tsx; ini workspace assignment pada konteks Departure. Panel juga memiliki alur membuat profil dasar bila belum tersedia, tetapi backend CrewProfile menyediakan update/deactivate yang belum terlihat sebagai workspace/profile-management terpisah dari panel ini. Catat **perlu penyempurnaan / belum matang pada cakupan UI pengelolaan siklus CrewProfile**, bukan alasan memindahkan panel atau menggabungkan CrewProfile dengan CMS Team. CMS TeamMemberProfile tetap direktori editorial/public; CrewProfile adalah master kru operasional.
- **Departure Manifest:** backend departure-manifest/ mempunyai module/controller/service sendiri dan hanya menyediakan read manifest Departure. Controller mensyaratkan operations.manifest.read dan participant.pii.read, mengatur private, no-store serta Vary: Cookie, Origin; service membangun projection peserta dari Booking/assignment/capacity aktif dan mencatat AuditEvent. Frontend departure-manifest-panel.tsx dapat dipasang di Departure detail, sedangkan departure-manifest-workspace.tsx menyediakan route/workspace pemilihan Departure. Dua entry point UI tersebut bukan duplikasi service: panel adalah integrasi kontekstual, workspace adalah navigasi mandiri. Manifest tetap terpisah dari Scheduling dan Booking karena merupakan read projection operasional lintas domain; tidak ada dasar untuk menggabungkan dengan CrewRoster.
- **Participant Permit — mismatch lokasi lintas layer:** frontend workspace berada di modules/operations/participant-permits/ dan route /dashboard/permits, endpoint memakai namespace /admin/operations/departures/:departureId/permits, tetapi backend module/controller/service/DTO berada di modules/booking/ dan module mengimpor BookingModule serta ParticipantPiiEncryptionService. Secara fungsi, Permit adalah pencatatan operasional per peserta pada Departure; namun implementasinya bergantung pada participant identity/PII dan Booking assignment. Tandai **perlu penyempurnaan / keputusan arsitektur lintas layer**, bukan langsung **salah**: pemindahan folder dapat memutus dependency injection atau boundary PII. Sebelum dipindah, audit apakah enkripsi/participant lookup perlu diekstrak sebagai kontrak yang aman dan bagaimana module Operations mengaksesnya tanpa circular dependency. Tidak dilakukan move pada audit ini.
- **Permit boundary:** service membaca peserta ACTIVE dari Booking CONFIRMED dan allocation/assignment aktif, membuka ciphertext kode izin melalui ParticipantPiiEncryptionService, serta menulis AuditEvent pada read dan update. Ini recordkeeping saja; Permit tidak boleh menjadi Departure gate atau menolak keberangkatan karena kode izin kosong. DTO/controller tetap dekat dengan implementasi backend sampai keputusan lokasi final dibuat.
- **Naming dan file grouping:** crew-profiles dan crew-roster adalah nama folder jamak yang konsisten dengan module/service/controller plural; departure-manifest dan participant-permit menggunakan nama domain tunggal yang wajar untuk satu resource/capability. Nama file crew-roster-data.ts cukup spesifik karena berada dalam folder roster. Tidak ditemukan file identik tanggung jawab yang aman dikonsolidasikan. Prefix departure-manifest pada file backend/frontend masih berguna saat dibaca lintas folder.
- **Test dan status:** CrewProfile controller/service/private-contact specs, CrewRoster service specs, PostgreSQL concurrency checks, Manifest service/PostgreSQL/HTTP integration tests, serta Permit tests memiliki scope berbeda; jangan gabungkan hanya untuk mengurangi jumlah file. CrewProfile/CrewRoster dan Manifest secara struktur **sudah matang pada pemisahan boundary**; UI siklus CrewProfile **perlu penyempurnaan / belum matang**. Permit backend/frontend **perlu penyempurnaan pada keselarasan lokasi modul**, sambil mempertahankan boundary PII dan sifat non-gating. Status ini tidak menyatakan seluruh acceptance Operations selesai.
- **Keputusan struktur:** tidak ditemukan rename/move/merge sederhana yang aman dan memberi manfaat nyata. CrewProfile, CrewRoster, Manifest dipertahankan terpisah. Participant Permit menjadi kandidat keputusan arsitektur lintas layer, bukan cleanup mekanis. Tidak ada perubahan route, DTO, permission, policy, participant eligibility, PII encryption, AuditEvent, transaction, schema, migration, service logic, atau UI behavior.

### 9.515 — Audit struktur Finance: Expense, Adjustment, Reconciliation, Overview, Reports, dan Export

- **Cakupan inventaris:** backend Finance terdiri dari Expense (expense/ dan subresource expense/category/), FinanceAdjustment (finance-adjustment/), FinanceReconciliation (finance-reconciliation/), serta FinanceOverview (finance-overview/) yang menaungi overview, report projection, export job/controller/worker, dedicated database connections, dan encrypted artifact storage. Frontend Finance berada dalam satu area modules/finance/ dengan finance-workspace-view.tsx, expense-management-view.tsx, finance-overview-view.tsx, dan finance-reports-view.tsx. Migration serta SQL behavior assertions tetap berada di packages/database/prisma/; lokasi tersebut adalah boundary historis/schema dan tidak boleh dipindah sebagai bagian naming cleanup.
- **Expense konsolidasi:** backend Expense kini memiliki satu ExpenseModule, controller.ts, dto.ts, dan service.ts untuk create/read/void. Kategori adalah subresource tersendiri pada expense/category/ dengan controller/DTO/service dan test sendiri. Konsolidasi ini sudah dicatat pada §9.498–§9.505; struktur saat ini lebih ringkas daripada file terpisah Create/Read/Void, sementara kategori tetap terpisah karena lifecycle CRUD, permission, idempotency, optimistic concurrency, dan AuditEvent sendiri. Jangan menggabungkan ExpenseCategoryService ke ExpenseService.
- **Expense attachment:** daftar Expense memiliki indikator attachment, tetapi inventory modul expense/ tidak menunjukkan submodul attachment tersendiri. Attachment lifecycle sebelumnya tercatat sebagai release gap. Jangan menganggap field hasAttachment sebagai bukti upload/download/delete lifecycle lengkap atau memindahkan Media storage ke Finance. Jika lifecycle dibangun kemudian, Finance sebaiknya mengelola hubungan/provenance pengeluaran sedangkan Media tetap memiliki storage, visibility, scanning, dan delivery boundary.
- **FinanceAdjustment:** module/controller/service/DTO terpisah dari Expense dan Reconciliation. Adjustment dapat mereferensikan berbagai source type (Booking, Payment Transaction, Refund, Refund Payout, Expense, Payment Exception, Reconciliation Record) dan memiliki reversal linkage. Ini adjustment record dan lifecycle reversal, bukan edit langsung terhadap source transaction. Boundary ini harus dipertahankan. Nama file finance-adjustment.\* saat ini mengulang nama folder; menjadi kandidat rename mekanis ke nama generik lokal (module.ts, controller.ts, service.ts, dan dto.ts) setelah seluruh import/test references diverifikasi.
- **FinanceReconciliation:** module/controller/service dan DTO create/reverse dikelompokkan di folder sendiri. Service mengelola pencocokan source settlement, statement references, reconciliation record, serta reversal; ini bukan sekadar report status. Reconciliation juga merupakan source type yang dapat direferensikan FinanceAdjustment. Pertahankan module terpisah dari FinanceOverview/report projection. Nama finance-reconciliation.module.ts, .controller.ts, .service.ts mengulang nama folder dan merupakan kandidat simplifikasi; folder dto/ tepat karena create dan reverse merupakan kontrak command berbeda.
- **FinanceOverview vs FinanceReports:** overview service menghitung snapshot metrik bersama; report service hanya memproyeksikan salah satu metrik berdasarkan allowlist report key dan date basis. Frontend memisahkan Overview dan Reports sebagai view, tetapi memakai satu FinanceWorkspaceView yang hanya merender area berdasarkan permission. Ini pembagian tanggung jawab yang koheren, bukan dua implementasi perhitungan laporan. FinanceOverviewModule menampung ketiganya karena report/export menggunakan snapshot service yang sama dan satu module read/report boundary.
- **Finance Export security/lifecycle:** export controller/service, worker, artifact storage, dan dedicated DB connection manager merupakan komponen berbeda yang tidak boleh digabung menjadi satu service. Controller menegakkan permission, CSRF, fresh MFA step-up, dan alasan audit; service membuat job dan requester scope; worker memakai queue/reader credentials terpisah, lease/maintenance pause, serta menghasilkan report snapshot; storage menangani AES-GCM, path isolation, checksum, expiry, dan restore invalidation. Test service/controller/worker/storage/database-role terpisah sesuai boundary. File names yang panjang di sini tidak otomatis redundan: prefix finance-export/finance-report-export membedakan dua peran dan mudah dicari dalam module multi-capability.
- **Finance source records vs read-only Finance workspace:** FinanceAdjustment dan FinanceReconciliation tidak ditampilkan sebagai form source-record dalam frontend Finance workspace yang diaudit; UI yang ada menampilkan Overview/Reports dan Expense workspace berdasarkan permission. Ini selaras dengan batas yang tercatat pada §9.503: Owner mengelola source-record, Admin hanya menerima overview/report/export melalui per-user permission. Tidak perlu membuat/memindahkan view hanya untuk menyamakan jumlah frontend/backend folders.
- **Naming consistency dan kandidat:** Expense sudah menggunakan nama generik lokal setelah konsolidasi. FinanceAdjustment dan FinanceReconciliation masih mengulang nama domain pada nama file di dalam foldernya. FinanceOverview memiliki banyak file dalam satu folder yang menggabungkan snapshot, projection, export orchestration, worker, storage, dan DB connections; pemisahan tanggung jawabnya jelas dan tidak layak digabung. Kandidat rename Adjustment/Reconciliation harus dilakukan hanya setelah import graph lengkap dan case-sensitive path checks. Tidak ditemukan file yang identik tanggung jawab untuk digabung.
- **IDR/internal amount representation:** service Expense dan FinanceAdjustment memakai helper bernama amountToCents/cents, sedangkan Reconciliation juga memiliki helper cents dengan representasi yang berbeda. FinanceOverview memakai helper lintas Payment bernama moneyToMinorUnits. Keputusan Owner adalah integer Rupiah tanpa pecahan; DB numeric dapat tetap memakai scale internal .00. Penamaan helper lintas Finance/Payment perlu dinormalisasi dalam audit naming lintas domain, tetapi jangan mengganti unit, faktor 100, schema, atau kontrak saat ini hanya berdasarkan nama helper.
- **Status audit:** Expense dan category **sudah matang pada struktur module/subresource**; FinanceAdjustment dan Reconciliation **sudah matang pada pemisahan source-record/lifecycle** tetapi nama file redundan; FinanceOverview/Reports/Export **sudah matang pada pemisahan read projection dan export lifecycle**. Expense attachment lifecycle masih **kurang lengkap** sebagai gap implementasi, bukan masalah penamaan. Temuan ini tidak menyatakan Finance acceptance/go-live selesai; environment production dan browser E2E khusus UI Export masih merupakan gap yang tercatat.
- **Keputusan struktur:** belum ada file yang dipindah atau digabung dalam audit ini. Kandidat aman untuk batch cleanup berikutnya adalah penyederhanaan nama file FinanceAdjustment dan FinanceReconciliation, setelah import/test references diperiksa menyeluruh. Expense yang sudah dirapikan tidak diubah ulang. Tidak ada perubahan route, DTO, permission, policy, amount arithmetic, source records, audit, transaction, worker, storage, schema, migration, atau UI behavior.

### 9.516 — Audit struktur Notifications dan WhatsApp: Outbox, delivery, provider, webhook, dan reminder

- **Cakupan inventaris:** backend memiliki `modules/outbox/` dengan `outbox.module.ts` dan `outbox.service.ts`; `modules/whatsapp/` memuat settings, automation settings, Cloud API client, delivery persistence/worker, recipient protection, webhook controller/security/service, Owner-only guard, module, dan unit tests. Booking memiliki `participant-payment-reminder.controller.ts` dan `participant-payment-reminder.service.ts`; frontend memisahkan `modules/whatsapp/whatsapp-settings-view.tsx` dan `modules/booking/participant-payment-reminder-view.tsx`. Tabel `notification_deliveries` menghubungkan Outbox message dengan channel WhatsApp; tidak ditemukan folder Notification domain generik terpisah pada inventory ini.
- **Outbox sebagai event transport boundary:** OutboxModule hanya mengekspor OutboxService untuk enqueue event transactional dengan deduplication key, event type/version, aggregate reference, payload, dan status. OutboxService tidak mengirim pesan dan tidak memiliki provider knowledge. Pertahankan Outbox terpisah dari WhatsApp; Outbox merupakan infrastruktur event durable yang dapat dipakai lintas domain, sedangkan WhatsApp adalah channel delivery.
- **WhatsApp module dan sub-responsibility:** WhatsAppModule menggabungkan controller/settings, OwnerOnlyGuard, automation settings, Cloud API client, webhook security/service, recipient protection, delivery persistence, dan worker dalam satu module channel. Masing-masing file memiliki tanggung jawab yang berbeda dan nama prefix `whatsapp-` membantu pencarian lintas folder. Jangan memindahkan provider client atau webhook ke Outbox, dan jangan gabungkan persistence, worker, recipient protection, serta webhook menjadi satu service.
- **Delivery lifecycle dan idempotency:** WhatsAppDeliveryPersistence membuat row `notification_deliveries` dengan referensi Outbox, channel, ciphertext recipient, keyed lookup hash, masked value, dan status; unique conflict handling mengembalikan delivery id yang sudah ada. Nomor plaintext tidak dikirim ke query insert. Recipient hanya dibuka ketika delivery dan source Outbox berada dalam lease worker aktif; jalur notifikasi FORFEITED juga mensyaratkan event dan status peserta FORFEITED. Ini security/lease boundary, bukan helper biasa. Pertahankan file persistence dan test tersendiri.
- **Worker dan maintenance:** WhatsAppDeliveryWorker mengklaim Outbox menggunakan `FOR UPDATE SKIP LOCKED`, lease owner/expiry, retry state, dan batch terbatas; memproses automatic/manual template event serta event participant forfeiture. Worker menghentikan automatic pending messages saat automation OFF, memeriksa runtime maintenance, melakukan drain saat pause, dan resume setelah maintenance. Jangan gabungkan worker dengan Cloud API client atau OutboxService; worker mengorkestrasi dua boundary tersebut. Test worker perlu tetap terpisah dari persistence/provider tests.
- **Provider dan webhook:** WhatsAppCloudApiClient membungkus panggilan Cloud API, validasi template input, timeout, serta error sanitization tanpa mengembalikan token/recipient/provider description. WebhookSecurity menangani challenge dan HMAC signature; WebhookController menerima callback; WebhookService memvalidasi phone number id dan memperbarui delivery status berdasarkan provider message id. Tiga tanggung jawab security, HTTP ingress, dan status projection berbeda; file-file ini bukan duplikasi.
- **Recipient protection dan PII:** WhatsAppRecipientProtectionService memakai ParticipantPiiEncryptionService untuk ciphertext dan keyed HMAC lookup hash serta masked display. Dependency ke Booking security saat ini eksplisit. Jangan memindahkan atau mengganti enkripsi/key boundary sebagai bagian penamaan. Credential/provider configuration tetap environment-side dan tidak boleh ditampilkan dalam CMS.
- **Automation settings dan Owner boundary:** WhatsAppAutomationSettingsService menyimpan toggle pada app_settings, default OFF ketika belum ada row, menguji nomor pengirim melalui provider, dan menulis AuditEvent. Controller hanya untuk Owner dengan MFA, dan perubahan automation/connection test dilindungi CSRF serta fresh step-up. Frontend menggunakan bahasa operasional, menampilkan status koneksi, uji koneksi, serta toggle yang tidak memutus integrasi. Ini sesuai keputusan Owner: ON/OFF hanya mengatur pengiriman otomatis; koneksi dan kredensial tetap dipertahankan. Tidak ada alasan memindahkan settings menjadi bagian CMS umum atau menggabungkan dengan provider client.
- **Reminder pembayaran tetap di Booking:** ParticipantPaymentReminderService mengambil peserta ACTIVE yang masih memiliki sisa pembayaran pada jendela H-7..H-3, membuka nomor hanya untuk kebutuhan daftar, dan mencatat AuditEvent `PARTICIPANT_PII_REMINDER_LIST_READ`. Controller mewajibkan `participant.pii.read`, no-store, dan Vary Cookie/Origin. Frontend hanya menyiapkan tautan WhatsApp untuk Admin menghubungi peserta secara manual; ini bukan bagian worker automation. Lokasi Booking tepat karena data yang ditampilkan adalah participant/payment obligation context. Jangan gabungkan reminder dengan WhatsApp automation atau Participant Read.
- **Keselarasan dengan target komunikasi:** inventory worker saat ini menunjukkan event template generic automatic/manual dan event `booking.participant.forfeited.v1`. Belum ditemukan event/flow konfirmasi `BOOKING_CONFIRMED` per peserta atau scheduler reminder H-7/H-3/keberangkatan, juga belum terlihat workflow ringkasan approval template dan guided sender-number change. Ini adalah gap cakupan notifikasi/acceptance yang sudah sejalan dengan release gap WhatsApp pada PR description, bukan alasan rename folder. Reminder H-7..H-3 yang tersedia adalah daftar operasional manual, bukan scheduler pengiriman otomatis.
- **Naming dan grouping:** `outbox.service.ts` dan `outbox.module.ts` tepat sebagai nama generik lokal di folder outbox. Di WhatsApp, nama file yang mengulang prefix folder tetap membantu karena folder memiliki banyak sub-responsibility dan nama spesifik menghindari ambiguitas saat import/search. Tidak ditemukan file identik tanggung jawab yang aman dikonsolidasikan. Suffix `.spec` mempertahankan batas unit test per security, persistence, worker, provider, settings, dan webhook. Tidak ditemukan kandidat rename/move/merge mekanis dengan manfaat yang cukup untuk membenarkan risiko import graph.
- **Status audit:** Outbox enqueue boundary **sudah matang pada struktur**; WhatsApp provider, webhook security/ingress, recipient protection, delivery persistence, worker, dan Owner automation settings **sudah matang pada pemisahan tanggung jawab**; Payment Reminder **sudah matang pada penempatan domain Booking dan pemisahan akses PII**, tetapi tetap manual. Konfirmasi pembayaran per peserta dan scheduler reminder/keberangkatan **kurang lengkap** sebagai cakupan implementasi/acceptance. Status ini tidak menyatakan WhatsApp production-ready; onboarding Meta, nomor/template approval, dan end-to-end production test tetap merupakan release gap.
- **Keputusan struktur:** tidak dilakukan rename, move, atau merge. Tidak ada perubahan event contract, route, DTO, permission, toggle behavior, provider config, recipient encryption, Outbox/delivery schema, retry/idempotency, lease, worker maintenance, AuditEvent, atau UI behavior. Temuan dicatat untuk menjaga batas domain dan mengarahkan audit selanjutnya.

### 9.517 — Audit struktur Backup, Restore, Runtime Maintenance, dan Health

- **Inventaris:** backend memiliki `modules/system-backup/` dengan `system-backup.module.ts`, backup controller/DTO/service, restore controller/DTO/service, `runtime-maintenance.service.ts`, dan `runtime-workload-coordinator.service.ts`. Primitive operasi backup/restore berada di `apps/api/src/commands/backup-runtime.ts`; state reader maintenance lintas package berada di `packages/database/src/runtime-maintenance-state.ts`. Health dipisah di `modules/health/`. Frontend memiliki satu workspace `modules/system-backup/system-backup-view.tsx`. Skrip verifikasi backup/restore dan browser acceptance berada di `.github/scripts/`; runtime contract canonical tetap `docs/runtime/RuntimeOperations.md`.
- **Backup dan Restore sebagai lifecycle berbeda:** `SystemBackupService` mengelola job BACKUP, idempotency, penyimpanan bundle, download, audit, dan recovery dari job backup. `SystemBackupRestoreService` mengelola upload, verify/preflight, restore, recovery capability, Owner sign-off, rollback, quarantine, dan restore journal. Controller/DTO masing-masing berbeda karena endpoint dan command contract berbeda. Jangan gabungkan kedua service atau controller hanya karena sama-sama berada di SystemBackupModule.
- **Module sebagai composition root:** `SystemBackupModule` mengimpor IdentityAccess, Media, Payment, WhatsApp, dan FinanceOverview untuk mengorkestrasi backup/restore lintas workload; module mengekspor RuntimeMaintenanceService, RuntimeWorkloadCoordinator, dan kedua job service. Penempatan ini sesuai fungsi operasional lintas domain. Tidak perlu memindahkan semua worker/domain ke folder system-backup.
- **Runtime maintenance fence:** RuntimeMaintenanceService mengelola marker persisten `.runtime-maintenance.json`, exclusive create sebagai mutex lintas proses, fase maintenance, request drain, dan middleware gate. Ini bukan sekadar helper backup; marker menjadi koordinasi runtime lintas worker/proses. File service dan test eksklusivitas harus tetap terpisah dari job backup/restore. Marker yang tertinggal atau invalid sengaja menyebabkan startup/gate berhenti aman; jangan mengubah recovery semantics dalam audit nama.
- **Workload coordinator:** RuntimeWorkloadCoordinator mem-pause worker email, media scan/cleanup/variant/cache, payment H-3, WhatsApp, dan Finance export; mengelola disconnect/reconnect Prisma; menginvalidasi artifact Finance setelah restore; dan resume dalam urutan terbalik. Ia mempertahankan rollback pause jika resume parsial gagal. Ini orchestration boundary tersendiri, bukan bagian dari backup archive command atau maintenance marker service. Nama panjang menjelaskan peran coordinator dan tidak perlu disingkat.
- **Command/archive primitives:** `commands/backup-runtime.ts` berisi konfigurasi instalasi, dump/restore database, arsip media, enkripsi AES-GCM, checksum, manifest HMAC, verifikasi, preflight, recovery, dan finalize. Fungsi-fungsi tersebut adalah primitive satu format bundle yang dipakai kedua lifecycle; file berada di folder commands, bukan module API, agar dapat menjalankan command process terisolasi. File cukup besar dan multi-tanggung jawab, tetapi semua fungsi membentuk satu protokol bundle. Memecahnya sekarang berisiko mengubah import/protokol dan bukan tujuan naming-only; tandai untuk audit internal bila nanti diperlukan, bukan pecah otomatis.
- **State reader pada package database:** `runtime-maintenance-state.ts` membaca marker untuk worker/database package agar workload dapat menghormati maintenance tanpa dependency ke NestJS/API. Walau parsing marker mirip RuntimeMaintenanceService, kedua lokasi memiliki boundary dependency berbeda: API menulis/mengelola lifecycle, database package hanya membaca status. Jangan konsolidasikan lintas package atau membuat dependency balik.
- **Health endpoints:** HealthModule/HealthController terpisah dari backup module dan menyediakan liveness serta readiness database. Struktur domain kecil dan tepat. Namun RuntimeMaintenanceService middleware saat ini mengizinkan path `/api/v1/health`, sedangkan controller mendefinisikan `/health/live` dan `/health/ready` (dengan prefix API). Ini perlu diverifikasi terhadap global prefix/middleware mount dan kontrak deployment: jangan menganggap kedua endpoint tetap dapat diakses selama maintenance hanya dari nama module. Dicatat sebagai pemeriksaan runtime contract, bukan perubahan struktur.
- **Frontend:** SystemBackupView menyatukan daftar job backup/restore, upload, download, konfirmasi restore, recovery status, sign-off checklist, dan rollback. Satu workspace masuk akal karena Owner/Admin perlu menjalankan satu prosedur pemulihan terpadu; pemisahan backend lifecycle tidak mengharuskan dua halaman frontend. Kompleksitas komponen perlu evaluasi usability/internal responsibility terpisah, bukan pemecahan file pada audit ini.
- **Skrip dan pengujian:** unit tests RuntimeMaintenanceService dan RuntimeWorkloadCoordinator menguji fence, urutan pause/resume, dan kegagalan resume. Restore service tests memvalidasi state machine, recovery journal, dan kondisi karantina. Shell/browser scripts di `.github/scripts/` adalah acceptance tooling, bukan runtime module. Pertahankan pemisahan unit/integration/browser checks.
- **Naming dan grouping:** `system-backup-*` di folder system-backup mengulang konteks folder tetapi membedakan backup job dan restore lifecycle dengan jelas, terutama karena controller/service/DTO berpasangan. `runtime-maintenance` dan `runtime-workload-coordinator` menggambarkan dua batas tanggung jawab berbeda. Tidak ditemukan file identik yang aman digabung atau kandidat rename/move dengan manfaat nyata. Migration dan SQL behavior tests tetap di `packages/database/prisma/`; jangan pindahkan mengikuti nama domain.
- **Status audit:** Backup/Restore lifecycle, maintenance fence, workload coordinator, dan package-level state reader **sudah matang pada pemisahan tanggung jawab**. Bundle command **perlu penyempurnaan untuk audit internal tanggung jawab** karena ukuran dan banyak primitive, tetapi belum ada alasan aman memecahnya dalam scope ini. Health module **sudah matang secara struktur**, dengan verifikasi kontrak path selama maintenance sebagai tindak lanjut. Restore browser acceptance dan pemulihan production tetap harus dibuktikan melalui release tests; struktur yang matang bukan bukti recovery drill berhasil.
- **Keputusan struktur:** tidak dilakukan rename, move, atau merge. Tidak ada perubahan endpoint, DTO, permission, marker format, backup encryption/checksum/manifest, restore state machine, recovery token, rollback, worker order, maintenance gate, storage path, schema, migration, atau UI behavior.

### 9.518 — Audit struktur Deployment, Environment, CI, dan Repository Tooling

- **Inventaris repository:** root memuat `.env.example`, `.env.test.example`, `docker-compose.yml`, `package.json`, `rush.json`, `.node-version`, dan `common/config/rush/`. Workspace Rush berisi API, Database, dan Web. Konfigurasi frontend memiliki `apps/web/.env.example`; CI hanya memiliki satu workflow `.github/workflows/ci.yml`; acceptance scripts backup/restore berada di `.github/scripts/`; script setup lokal, guard PostgreSQL test, dan provisioning role Finance berada di `scripts/`. Tidak ditemukan folder deployment/infra terpisah, Dockerfile, reverse-proxy config, atau workflow reusable pada tree branch yang diaudit.
- **Root tooling vs project tooling:** root `package.json` hanya menjadi entrypoint Rush untuk build/lint/typecheck/test/format. Versi Rush dan PNPM dipusatkan di `rush.json` serta `common/config/rush/`; konfigurasi per-project berada di masing-masing package. Tiga package Rush sesuai boundary apps/api, packages/database, apps/web. Tidak ada duplikasi package manifest yang layak dikonsolidasikan. Nama `common/scripts/install-run-*.js` merupakan bootstrap Rush dan bukan script domain yang perlu dipindah.
- **CI:** `ci.yml` adalah satu pipeline quality yang menjalankan PostgreSQL 18.7, instalasi Rush, validasi/generate/migrate Prisma, SQL behavior assertions, lint, build API/database dan Web, browser acceptance, Finance reconciliation importer, backup/restore runtime, typecheck, dan test. File workflow tunggal sesuai karena tahapan berbagi satu database/service dan state CI; memecah menjadi workflow paralel tanpa desain dependency/artifact yang jelas berisiko mengubah urutan serta fixture. Nama step panjang bersifat deskriptif, bukan redundansi filename. Tidak ada workflow kedua yang identik untuk digabung.
- **Acceptance scripts:** `.github/scripts/test-backup-restore.sh` membuat role/database sementara, menjalankan backup, restore, rollback, finalization, dan cleanup; `test-system-backup-browser.mjs` menjalankan browser acceptance lintas backup/restore, crew, manifest, dan permit. Walau nama browser script mengandung system-backup, cakupan sekarang telah meluas; nama tersebut berpotensi kurang representatif, tetapi rename perlu memeriksa semua referensi workflow/docs dan bukan kebutuhan mendesak. Kedua script menguji lapisan berbeda (runtime database vs browser) dan tidak boleh digabung.
- **Environment files:** root `.env.example` memuat konfigurasi API, database, security keys, media, identity, Midtrans, dan access grant. `apps/web/.env.example` hanya memuat variabel publik frontend. `.env.test.example` khusus URL database test disposable. Pemisahan ini tepat karena scope dan risiko secret berbeda; jangan gabungkan frontend public env dengan API secret env atau test env.
- **Temuan konsistensi dokumentasi/config (bukan perubahan scope):** README menyatakan Compose override memetakan host PostgreSQL ke port 5433, dan `scripts/setup-local-env.ps1` juga memperingatkan tentang `docker-compose.override.yml`. Namun tree branch yang diaudit hanya berisi `docker-compose.yml`, yang memetakan host port 5432; tidak ada `docker-compose.override.yml`. Sementara `.env.example` dan README mengarahkan `DATABASE_URL` lokal ke 5433. Ini adalah ketidaksesuaian dokumentasi dan konfigurasi lokal yang perlu keputusan/validasi operasional tersendiri. Tidak diperbaiki di audit struktur karena mengubah port Compose, script setup, atau URL database akan mengubah perilaku environment.
- **Environment loading dan test guard:** API memuat root `.env` relatif terhadap source file agar tetap bekerja dari apps/api maupun dist. Script `require-postgres-test-env.mjs` secara eksplisit memuat root `.env.test`, memaksa suffix database `_test`, dan menolak target non-PostgreSQL/tidak valid. Lokasi di `scripts/` sesuai sebagai guard lintas package. Setup PowerShell mempertahankan secret valid, menghasilkan secret lokal bila perlu, dan menjaga media paused saat konfigurasi belum lengkap; script ini bukan provisioning production.
- **Deployment readiness:** tidak ditemukannya Dockerfile, reverse proxy, atau manifest deployment pada repository tidak membuktikan deployment mustahil, tetapi berarti artefak deployment yang dapat diaudit dari tree ini terbatas pada Compose PostgreSQL lokal, environment contract, dan dokumentasi RuntimeOperations. Production deployment, secret provisioning, dedicated DB identities, HTTPS/media storage/scanner, backup destination, dan recovery drill tetap perlu dibuktikan pada environment target, bukan disimpulkan dari konfigurasi development.
- **Status audit:** pembagian root Rush, package manifests, environment examples, CI workflow, local setup/test scripts, dan acceptance scripts **sudah matang pada grouping/penempatan**. Cakupan browser script **perlu penyempurnaan nama/deskripsi** bila acceptance suite terus bertambah di luar System Backup. Ketidaksesuaian port Compose 5432 vs dokumentasi/setup 5433 **salah/tidak sesuai konsistensi repository** dan perlu audit konfigurasi operasional terpisah sebelum perubahan. Production deployment readiness **belum dapat dinyatakan selesai** hanya dari source tree.
- **Keputusan struktur:** tidak dilakukan rename, move, atau merge. Tidak ada perubahan workflow, environment value, Compose port, secret, script behavior, package script, dependency graph, migration, database URL, deployment contract, atau runtime behavior. Kandidat nama script browser dicatat, tetapi tidak diubah sebelum referensi lengkap dan cakupan acceptance disepakati.

### 9.519 — Reference graph dan penyederhanaan nama file Finance

- Reference graph dua domain Finance ditelusuri dari composition root `apps/api/src/app.module.ts`, module, controller, service, dan unit test. Tidak ada barrel export atau path alias khusus untuk file-file tersebut pada batas yang diperiksa.
- Nama file yang mengulang nama folder disederhanakan tanpa mengubah class/export maupun isi logika:
  - `finance-adjustment/finance-adjustment.module.ts` → `finance-adjustment/module.ts`
  - `finance-adjustment/finance-adjustment.controller.ts` → `finance-adjustment/controller.ts`
  - `finance-adjustment/finance-adjustment.service.ts` → `finance-adjustment/service.ts`
  - `finance-adjustment/finance-adjustment.service.spec.ts` → `finance-adjustment/service.spec.ts`
  - `finance-reconciliation/finance-reconciliation.module.ts` → `finance-reconciliation/module.ts`
  - `finance-reconciliation/finance-reconciliation.controller.ts` → `finance-reconciliation/controller.ts`
  - `finance-reconciliation/finance-reconciliation.service.ts` → `finance-reconciliation/service.ts`
  - `finance-reconciliation/finance-reconciliation.service.spec.ts` → `finance-reconciliation/service.spec.ts`
- Import lokal pada module/controller/spec dan import kedua module pada AppModule diperbarui ke path baru. DTO tetap pada lokasi semula karena bentuk kontraknya berbeda: FinanceAdjustment memiliki satu DTO utama, sedangkan FinanceReconciliation memiliki dua command DTO dalam folder `dto/`.
- Verifikasi tree setelah commit memastikan seluruh delapan path lama tidak ada, delapan path baru ada, AppModule menunjuk ke module baru, dan import lokal tidak lagi merujuk nama file lama. Class `FinanceAdjustmentModule/Controller/Service` dan `FinanceReconciliationModule/Controller/Service` dipertahankan.
- Alias frontend `@/features/*` tetap belum dinormalisasi. Alias tersebut memetakan seluruh `src/modules/*` dan berpotensi dipakai lintas banyak domain; penggantian sebagian akan menghasilkan gaya import campuran. Perubahan hanya boleh dilakukan setelah inventaris seluruh import frontend dan pemeriksaan path resolution lengkap. Tidak ada perubahan tsconfig atau import frontend pada batch ini.
- Nama `.github/scripts/test-system-backup-browser.mjs` juga belum diubah. Workflow CI adalah referensi aktif yang ditemukan; nama baru harus mencerminkan cakupan acceptance lintas Backup/Restore, Crew Roster, Manifest, dan Permit, bukan hanya satu domain. Penamaan ulang ditunda sampai pemeriksaan seluruh dokumentasi/referensi selesai.
- **Status:** penyederhanaan nama file FinanceAdjustment dan FinanceReconciliation **selesai** pada tingkat struktur/import yang diperiksa. Alias frontend dan nama browser acceptance script **perlu penyempurnaan** melalui inventaris referensi menyeluruh.
- Tidak ada perubahan class/export, endpoint, DTO, permission, query, aritmetika, audit, transaksi, schema, migration, worker, atau perilaku runtime. Tidak ada CI/test dijalankan pada commit rename; validasi build/typecheck/test tetap menjadi bagian pemeriksaan akhir setelah batch struktur selesai.

### 9.520 — Inventaris alias import frontend dan referensi acceptance browser

- Inventaris dilakukan terhadap seluruh **159 file `.ts`/`.tsx`** yang terdaftar pada tree `apps/web/` di HEAD `3e325c35347af4b6d78a46e6b80c004601875f94`; file-file diperiksa untuk import `@/features/` dan `@/modules/`.
- `apps/web/tsconfig.json` mendefinisikan `@/features/*` → `./src/modules/*`, sedangkan `@/*` → `./src/*`. Dengan demikian, import `@/features/<domain>/<file>` dan `@/modules/<domain>/<file>` menunjuk ke file fisik yang sama di `src/modules/`; tidak ada folder `src/features/`.
- Dua gaya import ditemukan berdampingan pada route publik, dashboard, `lib/data-provider.ts`, dan implementasi internal. Campuran juga muncul dalam satu modul/domain, termasuk Booking, Catalog, Destinations, Packages, Finance, Identity, Operations, Team, dan Website Content. Pola ini adalah inkonsistensi alias lintas aplikasi, bukan bukti adanya dua domain/folder.
- **Arah normalisasi yang paling konsisten:** gunakan `@/modules/...` untuk semua import modul frontend, lalu hapus alias khusus `@/features/*` dari tsconfig setelah seluruh import dan konfigurasi pendukung diperiksa. Jangan memindahkan direktori atau mengganti nama modul hanya untuk menyesuaikan alias.
- Normalisasi belum dilakukan pada tahap inventaris ini. Sebelum perubahan massal, perlu pemeriksaan tambahan atas seluruh sumber teks/config non-TS yang mungkin memuat path alias, serta validasi path resolution/build sesudah penggantian. Tidak dilakukan penggantian parsial karena akan mempertahankan dua gaya import dan memperluas inkonsistensi.
- `.github/scripts/test-system-backup-browser.mjs` terbukti dipanggil oleh `.github/workflows/ci.yml`. Isi script menguji browser flow lintas Backup/Restore, Crew Profile/Roster, Departure Manifest, dan Participant Permit; nama saat ini memang terlalu sempit dibanding cakupannya. Tracker §9.518 sebelumnya juga mencatat ketidaksesuaian ini.
- Rename script belum dilakukan pada inventaris ini: referensi workflow sudah diketahui, tetapi pemeriksaan menyeluruh terhadap semua dokumen/config/script yang mungkin menyebut path lama dan pemilihan nama yang mencerminkan seluruh cakupan masih perlu diselesaikan. Script tidak digabung dengan `.github/scripts/test-backup-restore.sh` karena keduanya menguji lapisan browser dan runtime/database yang berbeda.
- **Status:** inventaris alias frontend **selesai**; konsistensi alias **perlu penyempurnaan** melalui satu batch normalisasi menyeluruh setelah reference check non-TS. Nama acceptance browser script **perlu penyempurnaan**; rename menunggu pemeriksaan referensi lengkap.
- Tidak ada file frontend, tsconfig, workflow, script, route, komponen, atau perilaku aplikasi yang diubah. Tidak ada build/test/CI dijalankan pada tahap inventaris ini.

### 9.521 — Penyederhanaan nama file Finance Overview dan Finance Adjustment

- Inventaris backend pada branch aktif menemukan 45 file di area Finance/Expense (termasuk satu integration test lintas domain). Jumlah ini bukan indikasi duplikasi: Expense, kategori Expense, Adjustment, Reconciliation, Overview/Report/Export memiliki lifecycle, kontrak, atau cakupan test berbeda.
- Di `finance-overview/`, tiga file inti mengulang nama folder tanpa menambah konteks: `finance-overview.module.ts`, `finance-overview.controller.ts`, dan `finance-overview.service.ts`. Ketiganya disederhanakan menjadi `module.ts`, `controller.ts`, dan `service.ts`. Seluruh import internal yang ditemukan pada module, controller, report service, unit/PostgreSQL test, serta registrasi `AppModule` disesuaikan.
- Di `finance-adjustment/`, `create-finance-adjustment.dto.ts` disederhanakan menjadi `create.dto.ts`; konteks domain sudah dinyatakan oleh folder dan class `CreateFinanceAdjustmentDto`. Import controller dan service disesuaikan.
- Nama `finance-report.*`, `finance-report-export.*`, `finance-export-artifact-storage.*`, dan `finance-export-database-connections.*` dipertahankan karena membedakan report projection, export lifecycle, artifact storage, dan koneksi database khusus. File test tetap terpisah sesuai boundary unit/PostgreSQL/controller/service/worker.
- `finance-reconciliation/dto/create-reconciliation.dto.ts` dan `reverse-reconciliation.dto.ts` dipertahankan pada batch ini: keduanya adalah dua command DTO berbeda dan penamaan create/reverse saat ini masih memberi konteks operasi secara langsung. Expense dan Expense Category juga tidak diubah karena penamaan controller/service/dto mereka sudah ringkas dan tanggung jawab category terpisah.
- Tidak ada file Finance yang digabung atau dipindahkan lintas domain. Tidak ada class/export, endpoint, DTO shape, permission, query, aritmetika, audit, transaction, worker, storage, schema, migration, maupun UI behavior yang diubah.
- **Status:** pengulangan nama folder pada file inti Finance Overview dan DTO Finance Adjustment **selesai** untuk kandidat yang telah diperiksa. Struktur Finance lainnya dipertahankan karena nama/batas tanggung jawabnya masih bermakna; audit ini tidak menyatakan seluruh 45 file harus dipendekkan.
- Tidak ada CI/test dijalankan untuk rename-only batch ini; validasi penuh tetap menunggu seluruh audit/cleanup selesai sesuai rencana.

### 9.522 — Penyederhanaan nama DTO Finance Report Export

- Pemeriksaan reference graph pada Finance Overview menemukan `create-finance-report-export.dto.ts` hanya dirujuk oleh `finance-report-export.controller.ts` dan `finance-report-export.service.ts`; tidak ditemukan import langsung dari unit test/PostgreSQL test yang diperiksa.
- Nama file disederhanakan menjadi `create-report-export.dto.ts` karena folder `finance-overview/` sudah memberi konteks domain dan class `CreateFinanceReportExportDto` tetap mempertahankan nama kontrak eksplisit.
- Kedua import langsung diperbarui. DTO shape, validator, konstanta export key, class/export, endpoint, dan perilaku tetap identik.
- File lain yang memuat `finance-report-export` atau `finance-export` dipertahankan karena masing-masing membedakan report projection, export lifecycle, artifact storage, database connection, controller, service, dan worker. Tidak dilakukan penggabungan file atau pemindahan lintas domain.
- **Status:** satu kandidat filename redundan Finance Overview **selesai** setelah reference graph lokal diperiksa. Sisa nama Finance yang panjang tidak otomatis dianggap redundan; perlu dinilai menurut tanggung jawab dan batas lifecycle.
- Tidak ada CI/test dijalankan pada rename-only batch ini; validasi penuh tetap ditunda sampai seluruh audit/cleanup selesai.

### 9.523 — Penamaan acceptance browser lintas Operations

- Reference scan seluruh dokumentasi Markdown, konfigurasi, script, dan workflow pada tree branch menemukan satu referensi operasional aktif ke `.github/scripts/test-system-backup-browser.mjs`, yaitu pemanggilan Node pada `.github/workflows/ci.yml`. Referensi historis lain berada di `ImplementationProgress.md` dan sengaja dipertahankan sebagai catatan kejadian saat nama lama masih berlaku.
- Script tersebut menguji browser acceptance Backup/Restore, Crew Profile dan Crew Roster, Departure Manifest, serta Participant Permit. Nama `test-system-backup-browser.mjs` terlalu mengesankan cakupan hanya System Backup; nama baru `.github/scripts/test-operations-browser.mjs` lebih mewakili acceptance lintas workspace operasional.
- File di-rename tanpa mengubah isi script. Workflow CI diperbarui agar memanggil path baru. `.github/scripts/test-backup-restore.sh` tetap terpisah karena menjalankan acceptance runtime/database, bukan browser.
- Catatan tracker historis yang menyebut nama lama tidak ditulis ulang agar rekam jejak audit tetap akurat. Referensi aktif harus memakai nama baru.
- **Status:** penamaan browser acceptance script **selesai** pada tree dan workflow aktif. Tidak ada perubahan skenario, selector, assertion, browser setup, atau behavior CI.
- CI tidak dijalankan untuk rename-only. Validasi penuh tetap menunggu seluruh batch audit/cleanup.

### 9.524 — Penyederhanaan struktur dan penamaan domain Booking (batch pertama)

- Audit dimulai dari seluruh inventaris `apps/api/src/modules/booking/` yang berisi 51 file pada HEAD sebelum perubahan. Pemeriksaan mencakup file source, test, import lokal, registrasi module, serta pemanggil lintas modul yang relevan.
- Nama file yang mengulang konteks folder `booking` disederhanakan: `booking.module.ts` menjadi `module.ts`; `create-booking.*` menjadi `create.*`; `booking-cancellation.*` menjadi `cancellation.*`; `booking-reschedule.*` menjadi `reschedule.*`; `booking-price-calculator.*` menjadi `price-calculator.*`; `booking-price-snapshot.*` menjadi `price-snapshot.*`; dan `booking-read.*` menjadi `admin-read.*`. Integration test `booking-command-ports.postgres.integration.spec.ts` menjadi `command-ports.postgres.integration.spec.ts`.
- Seluruh import yang terdampak diperbarui, termasuk `module.ts`, controller/service Booking terkait, test yang mengimpor source tersebut, `AppModule`, dan `ParticipantPermitModule`. Pemanggil lintas domain yang diperiksa termasuk command backfill permit; dependensinya pada `security/participant-pii-encryption.service.ts` tidak berubah.
- `checkout-context.*`, `participant-read.*`, `participant-permit.*`, `participant-payment-reminder.*`, `payment-deadline.*`, dan `security/participant-pii-encryption.service.*` dipertahankan karena istilahnya memberi konteks fungsi/batas keamanan yang masih diperlukan. `ParticipantPermitModule` tetap terpisah dari `BookingModule` karena registrasi dan boundary modulnya berbeda.
- Controller, DTO, service, policy, calculator, snapshot, dan test tidak digabung hanya untuk mengurangi jumlah file: masing-masing masih memiliki peran atau lifecycle yang berbeda. Tidak ada file source/test yang dihapus atau isi skenario test yang diubah; perubahan pada test terbatas pada nama file dan import path yang harus mengikuti rename source.
- Tidak ada perubahan pada class/export name, route, DTO shape, business rule, permission, SQL, transaksi, schema, migration, worker, UI, maupun perilaku aplikasi. Tidak ada pemindahan lintas domain pada batch ini.
- **Status:** penyederhanaan nama file Booking pada kandidat yang diperiksa **selesai untuk batch pertama**. Audit konsolidasi dan penempatan seluruh domain Booking masih berlangsung; ini bukan klaim bahwa seluruh struktur Booking atau kesesuaian implementasinya sudah selesai.
- Validasi build/test belum dijalankan pada rename-only batch ini. Pemeriksaan lanjutan akan mencakup reference scan, diff, typecheck/build, dan test suite yang relevan setelah batch audit/cleanup selesai.

### 9.525 — Konsolidasi kebijakan kalender Booking dan perbaikan referensi silang

- `payment-deadline.ts` dan `reschedule.policy.ts` digabung menjadi `calendar-policy.ts`. Keduanya merupakan pure policy/helper untuk perhitungan tanggal kalender Asia/Jakarta; `reschedule.policy.ts` hanya mengimpor helper kalender dari file payment deadline, sehingga pemisahan sebelumnya memecah satu kelompok kebijakan kalender lintas Booking tanpa batas dependency yang diperlukan.
- Fungsi `jakartaCalendarDaysBeforeDeparture`, `h3PaymentDeadlineJakarta`, `isPaymentReceivedBeforeJakartaDeadline`, `classifyRescheduleRequestWindow`, dan `isRescheduleTargetAtOrWithinH3` dipertahankan tanpa perubahan implementasi. Import pada `create.service.ts`, `reschedule.service.ts`, serta kedua unit test terkait diarahkan ke `calendar-policy.js`.
- Reference audit pasca-rename juga menemukan import lama yang belum mengikuti perubahan nama DTO: `cancellation.service.ts` masih menunjuk `booking-cancellation.dto.js`; `reschedule.service.ts` masih menunjuk `booking-reschedule.dto.js` dan `booking-reschedule.policy.js`. Referensi tersebut diperbaiki menjadi `cancellation.dto.js`, `reschedule.dto.js`, dan `calendar-policy.js`.
- Tidak digabung: controller dengan service (lapisan HTTP dan orchestration/domain persistence berbeda); DTO ke controller (kontrak validasi dipakai lintas controller/service dan mudah dicari); `price-calculator.ts` dengan `price-snapshot.service.ts` (pure calculation vs immutable snapshot persistence); checkout-context dengan create-booking (token/slot lifecycle sebelum booking vs create/confirm booking); participant read, permit, payment reminder (read model, permit recordkeeping + PII encryption, dan PII/payment reminder memiliki permission serta audit purpose berbeda); serta `ParticipantPiiEncryptionService` (batas keamanan tersendiri).
- Tidak ada perubahan pada isi fungsi kebijakan kalender, business rule, route, DTO shape, permission, SQL, transaksi, schema, migration, worker, atau UI. Test files hanya diperbarui import path agar menunjuk source gabungan; assertion dan skenario tetap utuh.
- **Status:** satu konsolidasi kalender selesai; referensi silang stale yang ditemukan pada pemeriksaan ini diperbaiki. Audit Booking belum dinyatakan final sebelum seluruh source/test import graph diperiksa ulang dan build/typecheck/test relevan dijalankan.
- Validasi build/typecheck/test belum dijalankan pada batch ini.

### 9.526 — Reference scan lanjutan setelah konsolidasi Booking

- Pemeriksaan import relatif terhadap seluruh 50 file di `apps/api/src/modules/booking/` menemukan dua referensi tambahan yang tertinggal dari rename/konsolidasi: `admin-read.controller.ts` masih mengimpor `booking-read.service.js`, dan `checkout-context.service.ts` masih mengimpor `payment-deadline.js`. Keduanya diperbaiki ke `admin-read.service.js` dan `calendar-policy.js`.
- Import ganda dari `checkout-context.dto.js` di `checkout-context.service.ts` disatukan menjadi satu import yang mencakup value dan type.
- Pemeriksaan ini menegaskan pentingnya memindai seluruh direktori, bukan hanya file pemanggil langsung yang terlihat saat rename. Reference scan final akan diulang setelah semua batch Booking selesai.

### 9.527 — Verifikasi reference graph Booking setelah konsolidasi

- Reference scan diulang terhadap seluruh 50 file dalam `apps/api/src/modules/booking/`, termasuk source dan test. Semua import relatif yang dipindai memiliki target file yang tersedia; tidak ditemukan lagi referensi ke nama lama `booking-cancellation.dto`, `booking-reschedule.dto`, `booking-reschedule.policy`, `payment-deadline.js`, `reschedule.policy.js`, `create-booking.*`, `booking-read.*`, `booking-price-calculator`, `booking-price-snapshot`, atau `booking.module.js`.
- Registrasi lintas file yang diverifikasi: `AppModule` mengimpor `modules/booking/module.js`; `ParticipantPermitModule` mengimpor `./module.js`; `module.ts` mendaftarkan controller/service dengan path baru. Import service/controller/test dalam domain Booking sudah diarahkan ke nama baru.
- Hasil ini merupakan static relative-import/reference check, bukan pengganti TypeScript build atau test run. Build, typecheck, dan test suite tetap menunggu tahap validasi akhir cleanup.

### 9.528 — Konsolidasi unit test Create Booking berdasarkan satu subject

- Empat unit test yang seluruhnya menguji private behavior `CreateBookingService` berada pada file terpisah: `create.service.spec.ts`, `create.calendar.spec.ts`, `create.money.spec.ts`, dan `create.service.address-policy.spec.ts`. Pemisahan tersebut tidak mencerminkan test boundary berbeda; seluruhnya membuat instance prototype service yang sama dan menguji helper di dalam service yang sama.
- Tiga file spesialisasi dikonsolidasikan ke `create.service.spec.ts` menggunakan blok `describe` terpisah untuk public access compatibility, Jakarta/database time, whole-Rupiah DP, dan participant address requirement. Seluruh assertion dan skenario dipertahankan, termasuk pemeriksaan PostgreSQL clock, fail-closed saat waktu DB tidak tersedia, pembulatan DP, serta legacy published snapshot.
- Test HTTP, PostgreSQL integration, dan test service lain tetap terpisah karena memiliki subject atau execution boundary berbeda. Tidak ada source implementation, class/export, business rule, query, transaksi, API, schema, migration, atau UI yang diubah.
- **Status:** konsolidasi test Create Booking **selesai pada struktur file**. Validasi test/build/typecheck tetap menunggu tahap validasi akhir setelah seluruh cleanup.

### 9.529 — Konsolidasi unit test kebijakan kalender Booking

- `payment-deadline.spec.ts` dan `reschedule.policy.spec.ts` sama-sama menguji pure helper dalam satu source `calendar-policy.ts`; tidak ada perbedaan execution environment atau subject yang membenarkan dua test file.
- Kedua suite digabung menjadi `calendar-policy.spec.ts` dengan blok `describe` pembayaran dan reschedule yang terpisah. Semua skenario H-7/H-3, penutupan H-2 00:00 WIB, batas timestamp tepat, jendela normal/admin exception, pergantian tanggal Jakarta, dan settlement target H-3 tetap dipertahankan.
- Test PostgreSQL/HTTP serta test lifecycle service tetap terpisah. Tidak ada implementasi kebijakan kalender, cutoff, API, transaksi, atau perilaku runtime yang diubah.
- **Status:** konsolidasi test pure calendar policy **selesai pada struktur file**; validasi test/build/typecheck tetap menunggu tahap akhir cleanup.

### 9.530 — Audit batas tanggung jawab Catalog Pricing

- `catalog-pricing.service.ts` memiliki 1.221 baris dan mengelompokkan tiga kelompok resource: Meeting Point/master + package meeting-point pricing; Add-on/master + ProductAddOn mapping dan eligibility; serta Price Package beserta tier, inclusion, dan exclusion.
- `catalog-pricing.controller.ts` memiliki 360 baris dan memetakan seluruh route tersebut pada satu Admin API boundary. Permission tetap dibedakan per resource (`pricing.meeting_point.*`, `pricing.add_on.*`, dan `pricing.package.*`). DTO saat ini berada dalam satu file kontrak Catalog Pricing.
- Source service mempunyai pola idempotency, audit, transaksi PostgreSQL, optimistic concurrency, revision coordination, projection, dan error mapping yang digunakan lintas kelompok resource. Namun operasi masing-masing kelompok memiliki lifecycle dan validasi resource yang berbeda; khususnya Package/tier/inclusion/exclusion membentuk satu kelompok yang lebih koheren.
- Kandidat pemisahan yang perlu dirancang lebih lanjut: service MeetingPoint, service AddOn, dan service PricePackage/PackageConfiguration. Controller serta DTO tidak otomatis dipecah. Sebelum implementasi, perlu memutuskan lokasi helper lintas service (idempotency/audit/revision coordination/error mapping) agar tidak membuat duplikasi atau service utilitas yang terlalu generik.
- CatalogPricingService spec saat ini menguji semua kelompok resource dalam satu file 513 baris. Bila service benar-benar dipisah, test unit perlu dikelompokkan berdasarkan service/subject baru; jangan memecah test hanya karena file implementasi dibagi.
- Status: struktur service perlu penyempurnaan karena beberapa lifecycle/resource berbeda terkonsentrasi pada satu file besar. Belum ada pemisahan atau perubahan kode pada tahap audit ini. Business rules, permission, idempotency, optimistic concurrency, transaction boundaries, audit, revision snapshot, DTO/API, schema, dan UI harus tetap identik apabila kelak dipisah.
- Tidak ada build/typecheck/test dijalankan untuk audit ini; validasi penuh tetap menunggu seluruh audit/cleanup.

### 9.531 — Rancangan batas service Catalog Pricing setelah penelusuran transaksi

- Penelusuran method, controller, DTO, module registration, dan unit spec mengonfirmasi tiga kelompok domain operasional yang berbeda:
  - **Meeting Point:** master list/create/update dan konfigurasi biaya Meeting Point per Price Package. Update master mencari seluruh Product yang terdampak melalui tabel package_meeting_point_prices, lalu me-refresh draft revision terkait.
  - **Add-on:** master list/create/update, mapping Product–Add-on, dan eligibility per pasangan Price Package/Departure. Update master mencari seluruh Product yang terdampak melalui product_add_ons; penggantian mapping/eligibility me-refresh draft Product dalam transaksi yang sama.
  - **Price Package:** Package master, tier peserta, inclusion/exclusion, dan Package–Meeting Point fee. Tier/inclusion/exclusion memakai parent Package sebagai concurrency boundary; operasi penggantian inclusion/exclusion juga menyimpan idempotency snapshot dan audit.
- Controller saat ini adalah satu HTTP boundary dengan route yang sengaja mempertahankan permission berbeda: pricing.meeting*point.*, pricing.add*on.*, pricing.package.\*, serta catalog.product.update untuk mapping Product–Add-on. Controller dan DTO tetap satu file/boundary; pemisahan service tidak mengharuskan pemecahan route atau kontrak.
- Setiap write yang mengubah Product projection menjalankan TravelProductRevisionCoordinator.refreshDrafts dalam transaksi PostgreSQL yang sama dengan perubahan sumber dan AuditEvent. Ini wajib dipertahankan. TravelProductRevisionCoordinator sendiri adalah collaborator yang sudah memiliki tanggung jawab jelas dan tidak perlu digabung ke service pricing.
- Idempotency protocol menggunakan advisory transaction lock, actor-scoped key, request hash, expiry 24 jam, serta response snapshot. Create Meeting Point/Add-on/Package dan replace inclusion/exclusion menggunakannya. Helper tidak boleh dipindah ke transaksi terpisah atau diubah menjadi cache/non-transactional behavior.
- Error mapping memetakan constraint lintas tabel: mapping Add-on/eligibility, Meeting Point mapping, Package unique/constraint, serta tier overlap/last-tier. Penanganan error harus tetap menghasilkan kode API yang sama setelah pemisahan.
- Rancangan struktur yang direkomendasikan:
  - meeting-point.service.ts: master Meeting Point dan konfigurasi Package–Meeting Point.
  - add-on.service.ts: master Add-on, ProductAddOn mapping, dan eligibility.
  - price-package.service.ts: Package master, tiers, inclusions, exclusions.
  - catalog-pricing.controller.ts dan dto/catalog-pricing.dto.ts tetap.
  - Shared idempotency persistence helper hanya diekstrak jika bisa mempertahankan executor/transaksi pemanggil dan tidak membentuk generic repository layer; revision coordinator tetap collaborator yang sudah ada.
- Test saat ini terdiri dari 18 skenario lintas ketiga subject dalam satu spec. Bila service dipisah, test harus dikelompokkan berdasarkan subject service baru; skenario validasi silang Add-on/Package dan revision refresh tetap diuji. Tidak ada assertion yang boleh hilang.
- **Status:** audit batas dan rancangan sudah cukup untuk refactor bertahap. Belum ada kode Catalog Pricing yang diubah. Implementasi harus dilakukan per service, dengan controller/DI wiring diperbarui sesudah tiap tahap dan reference scan penuh setelahnya. Tidak ada perubahan route, permission, DTO, DB/schema, business rule, transaction boundary, idempotency, audit, revision semantics, atau frontend behavior yang diizinkan.
- Audit TravelProductAdminService (~60 KB) menunjukkan method-method besar tetap berada dalam satu lifecycle editorial Product: create/draft revision, edit, preview, review, publish/unpublish, snapshot validation, media association, dan relation projection. Revision coordinator, snapshot builder/registry, serta preview media service sudah memisahkan concern lintas lifecycle. Belum ditemukan alasan cukup untuk memecah service ini hanya berdasarkan ukuran; pertahankan satu orchestration boundary sambil audit helper/normalizer internal pada tahap berikutnya.
- Validasi build/typecheck/test belum dijalankan pada batch audit ini.

### 9.532 — Pemetaan frontend Catalog dan pemisahan Catalog CMS vs katalog publik

- Frontend modules/catalog/ berisi layar Admin/CMS untuk Trip, Pricing, Package inclusions/exclusions, Meeting Point, Add-on, eligibility, itinerary, dan media. modules/packages/ berisi model/repository/provider serta UI katalog publik dan detail paket. Keduanya memiliki audience, data access, dan lifecycle berbeda; jangan digabung meskipun sama-sama menyebut Package.
- Komponen Pricing Admin saat ini memiliki layar agregat serta layar khusus Package Meeting Point, Product Add-on, Add-on eligibility, dan inclusion/exclusion. Pemisahan layar tersebut mencerminkan workflow pengguna; tidak otomatis menjadi alasan memecah API controller atau memindah file.
- DTO Catalog Pricing tetap menjadi satu kontrak API. Frontend CMS dan public catalog tetap terpisah; jangan menggabungkan repository/mock data publik dengan repository management CMS.
- **Status:** pemetaan statis awal selesai. Belum dilakukan rename/move frontend pada domain Catalog; audit import graph dan tanggung jawab komponen frontend dilanjutkan sebelum perubahan struktur.

### 9.533 — Audit tanggung jawab frontend Catalog dan Package Management

- Pemeriksaan struktur frontend pada HEAD `1aa7e0b9d7e7b1ad5ec34bdc036030d608a2c832` mencakup 62 file di backend Catalog, `modules/catalog/`, dan `modules/packages/`. Backend Catalog memiliki service terpisah untuk source Destination/Experience Category, itinerary, public projection, Product revision, snapshot, dan media; batas ini mengikuti domain/lifecycle yang berbeda dan tidak perlu disatukan.
- `modules/catalog/catalog-pricing-management-view.tsx` (409 baris) berfungsi sebagai halaman Pricing Admin agregat dan mengomposisikan layar Itinerary, Package inclusions/exclusions, Product Add-ons, serta Package Meeting Points. Layar spesialisasi tetap dipisah karena workflow dan resource yang dikelola berbeda; halaman agregat tidak perlu dipecah menjadi file operasi CRUD.
- `modules/catalog/trip-management-view.tsx` (501 baris) mengelola satu lifecycle editorial TravelProduct: draft, revision, preview, review, publish, dan asosiasi media. Ia mengonsumsi `CatalogProductMediaManager` sebagai child boundary; tidak ditemukan alasan untuk memecah orchestration halaman hanya berdasarkan ukuran.
- `modules/packages/package-management-view.tsx` (947 baris) adalah satu Admin workspace legacy package-management yang memuat load/filter/pagination, editor create/edit, preview, dan status actions. Semua bagian berbagi satu PackageForm, selected record, unsaved-change guard, repository, serta lifecycle submit/status. Pemisahan menjadi beberapa file saat ini akan memerlukan prop/callback/state plumbing yang besar tanpa batas domain baru yang telah terbukti; pertahankan sementara, dan jangan menyamakan halaman legacy ini dengan Catalog Pricing API atau katalog publik.
- `modules/packages/package-catalog-interactive.tsx` (147 baris) adalah public catalog interaction/filter layer dan tetap terpisah dari CMS management. Pemisahan folder `catalog` dan `packages` mencerminkan audience dan repository boundary yang berbeda.
- **Status:** audit struktur frontend Catalog/Packages selesai pada pemeriksaan tanggung jawab utama. Tidak ada rename, move, split, merge, atau perubahan UI pada batch ini. Kandidat besar yang belum memiliki batas aman tidak dipecah secara mekanis; audit lanjutan beralih ke domain CMS/Media dan Finance/Operations sebelum menetapkan batch refactor berikutnya.
- Tidak ada build/typecheck/test dijalankan pada audit ini; validasi menyeluruh tetap dilakukan setelah seluruh cleanup struktural selesai.

### 9.534 — Audit batas service CMS, Media, Scheduling, dan Operations

- Audit ukuran dan method outline dilakukan pada 139 file lintas backend/frontend CMS, Media, Finance, Operations, dan Scheduling. Pemeriksaan mendalam tahap ini mencakup TeamMemberProfile, CMS Page, Media Runtime/Delivery/Cleanup, serta Departure Management.
- TeamMemberProfileService (903 baris) mencakup Admin list/detail, preview + preview media, create/update draft, publish/unpublish/archive/reorder, public list/detail, public media projection, dan WhatsApp link projection. Write/revision lifecycle satu aggregate tetap koheren. Kandidat yang layak dievaluasi lebih lanjut adalah pemisahan read-only public projection (publicList, publicDetail, dan resolver terkait) dari Admin lifecycle, karena public read boundary dan media delivery/cache/security berbeda dari Admin mutation. Jangan memindahkan preview media Admin atau mengubah snapshot/permission tanpa reference dan test audit lengkap.
- CmsPageService (449 baris) mempertahankan satu lifecycle Page: public published projection/redirect, Admin detail, create, update draft + media association, rename slug/redirect/outbox, preview, publish/unpublish. Operasi tersebut berbagi revision ownership, snapshot, media slot validation, optimistic concurrency, dan event semantics; tidak ada split aman yang terbukti hanya dari ukuran.
- MediaRuntimeService (726 baris) menangani upload intent untuk CMS/Catalog serta proof upload Refund Payout dan Payment Exception. Semua alur memakai reserve intent, checksum/MIME/size validation, locked upload, storage version verification, dan completion transition yang sama; domain-specific proof assertions tetap berbeda. Jangan pecah menjadi service upload terpisah sebelum common upload state machine dan controller/permission boundaries benar-benar diekstrak tanpa memindahkan transaksi atau memperlemah authorization.
- MediaDeliveryService (362 baris) mengadaptasi published media dari Page, SiteConfiguration, TravelProduct, Destination, TeamMemberProfile, dan private media object melalui satu public-read database/gateway. Ini satu read/delivery boundary dengan policy per-owner; pertahankan.
- MediaCleanupWorker (356 baris) adalah satu worker lifecycle: maintenance pause/drain/resume, event lease, retention eligibility, delete reservation/start/complete, storage version cleanup, dead-letter/audit. Jangan pecah berdasarkan tahapan worker karena transaksi dan state machine harus tetap konsisten.
- DepartureManagementService (760 baris) mengelola create/list/update/get serta penggantian Meeting Point assignment. Semua write berpusat pada Departure optimistic concurrency/idempotency, capacity allocation consistency, published Product/Package eligibility, dan satu transaction boundary. Meeting Point master/fee tetap Catalog; assignment per Departure tetap Scheduling. Tidak ada alasan memindahkan assignment atau memecah service berdasarkan method CRUD.
- CapacityAllocationService tetap boundary terpisah karena menangani race-safe allocation/release, sedangkan DepartureManagementService mengatur lifecycle Departure dan konfigurasi schedule. Status PARTICIPANT/GROUP versus validator DTO yang pernah terdeteksi adalah audit kontrak tersendiri, bukan bagian cleanup struktur.
- **Status:** batas utama service di atas telah dipetakan. Kandidat public-read TeamMemberProfile akan ditelusuri bersama controller/module/tests sebelum keputusan split; service lain dipertahankan karena satu lifecycle/state machine atau shared transaction boundary. Belum ada source code yang diubah pada domain CMS/Media/Scheduling/Operations.
- Validasi build/typecheck/test belum dijalankan pada batch audit ini; validasi menyeluruh tetap menunggu penyelesaian seluruh audit dan cleanup.

### 9.535 — Pemisahan public read Team Directory dari Admin lifecycle

- TeamMemberProfileService sebelumnya memuat dua HTTP boundary berbeda: Admin controller memakai create/update draft, preview/media preview, publish/unpublish/archive/reorder dan Admin list/detail; Public controller hanya memakai publicList/publicDetail. Public read juga bergantung pada MediaDeliveryService dan published SiteConfiguration WhatsApp contact, sedangkan Admin mutation bergantung pada AuditService dan MediaStorageGateway.
- Public list/detail, resolver media publik, published WhatsApp number, dan CTA Private Trip dipindahkan ke TeamMemberProfilePublicService. Public controller kini menginjeksi service read tersebut; CmsModule mendaftarkannya sebagai provider tersendiri. TeamMemberProfileService kini hanya memiliki Admin lifecycle dan tidak lagi bergantung pada MediaDeliveryService.
- Pemisahan mempertahankan query allowlist, filter ACTIVE + revision.status PUBLISHED, pagination, media delivery fallback hanya untuk NotFoundException, error delivery lainnya tetap diteruskan, media revision pinning, credential projection, published WhatsApp contact validation, dan format CTA. Tidak ada route, response shape, permission, snapshot, database schema, migration, audit mutation, atau public behavior yang diubah.
- Lima test public yang sebelumnya bercampur pada TeamMemberProfileService spec dipindahkan ke TeamMemberProfilePublicService spec: CTA WhatsApp, media tidak tersedia, kegagalan delivery, filter/list status revision, dan public detail allowlist. Test Admin tetap berada pada spec Admin. PostgreSQL media integration kini menguji public detail melalui TeamMemberProfilePublicService setelah publish melalui Admin service.
- **Status:** pemisahan public-read/Admin service dan wiring controller/module/test **diterapkan pada commit `35b9c64d8ad52e649b9bc69853b429bebfc55530`**, dengan koreksi referensi integration test pada commit `2af0d938677a16d7a70874ce16e32d266be7d610`. Static inspection setelah perubahan memastikan Admin service tidak lagi memiliki publicList/publicDetail atau dependency MediaDeliveryService; validasi compile/typecheck/test dan full import/reference scan masih wajib.
- Tidak ada test/build dijalankan secara lokal pada tahap perubahan ini. CI exact-head akan menjadi gerbang berikutnya; hasil belum diklaim lulus.

### 9.536 — Perbaikan seluruh referensi stale yang terungkap pada CI build API

- CI #52199910186 pada exact head 1aa7e0b9d7e7b1ad5ec34bdc036030d608a2c832 gagal hanya pada step Build API and database dependency graph setelah seluruh lint, migration/schema assertions, permission assertions, dan SQL behavior assertions sebelumnya berhasil. Step web build, browser E2E, importer, backup/restore, typecheck, dan full tests dilewati sebagai konsekuensi dependency build API yang gagal.
- Build melaporkan lima TS2307 errors yang berasal dari tiga import path stale:
  - Finance report export controller memiliki dua import ke create-finance-report-export.dto.js, padahal DTO sudah bernama create-report-export.dto.ts.
  - PaymentAttemptService masih mengimpor booking/payment-deadline.js, padahal helper kalender sudah dikonsolidasikan ke booking/calendar-policy.ts.
  - SystemBackupModule masih mengimpor finance-overview/finance-overview.module.js, padahal module Catalog/Finance memakai nama module.ts pada direktori domain.
- Ketiga import diperbarui ke file target yang benar tanpa mengubah class, route, DTO, permission, SQL, transaksi, business rule, atau perilaku. FinanceReportExportController dan FinanceReportExportService sama-sama masih memiliki import lama; keduanya kini diarahkan ke create-report-export.dto.js.
- Log PostgreSQL juga memuat satu pesan guard “Reconciliation exceeds net canonical source amount” selama step concurrency behavior. Step “Assert M3C concurrent canonical source locking” tetap berstatus SUCCESS; pesan tersebut berasal dari jalur negative assertion yang memang menguji guard, bukan penyebab job gagal.
- **Status:** seluruh lima unresolved imports dari build failure telah diperbaiki dalam satu batch tiga file. Exact-head CI berikutnya wajib membuktikan API build, web build, typecheck, serta test penuh berjalan; belum ada klaim validasi lulus.

### 9.537 — Simplifikasi nama file pada submodul Operations

- Dalam folder context-specific `crew-profiles/`, `crew-roster/`, dan `departure-manifest/`, prefix folder sebelumnya diulang pada hampir seluruh nama file. Nama implementasi, controller, module, dan spec disederhanakan menjadi `service.ts`, `controller.ts`, `module.ts`, serta nama test berdasarkan scope (`service.spec.ts`, `private-contact.spec.ts`, `controller.http.integration.spec.ts`, `postgres.integration.spec.ts`). DTO CrewProfile disederhanakan menjadi `create.dto.ts`, `update.dto.ts`, `deactivate.dto.ts`; DTO CrewRoster menjadi `create-entry.dto.ts` dan `update-entry.dto.ts`.
- Perubahan ini hanya rename/move path; isi service, controller route, class/provider token, DTO class/validator, permission, transaction/locking, idempotency, AuditEvent, PII masking, dan test assertions tidak diubah. Test files tetap terpisah menurut cakupan, termasuk private-contact security dan HTTP/PostgreSQL integration.
- Semua relative imports di controller, module, spec, integration spec, dan AppModule diarahkan ke path baru. AppModule tetap mendaftarkan class CrewRosterModule, CrewProfilesModule, dan DepartureManifestModule yang sama.
- **Status:** rename 21 file Operations + update AppModule diterapkan sebagai satu atomic tree commit. Static verification terhadap seluruh path baru dan import target wajib dilakukan sebelum menganggap batch selesai; build/typecheck/test menunggu CI exact-head.
- Tidak ada perubahan business behavior atau D1–D10 pada batch ini.

### 9.538 — Perbaikan lint pasca-pemisahan Team Directory

- CI #52200877161 pada head 49a61ba1fc6ae3eeb74cd5db0226da5c74f521ed mencapai tahap lint dan menemukan satu error: import `vi` tidak lagi dipakai pada TeamMemberProfileService spec setelah lima test public dipindahkan ke public service spec.
- Import yang tidak terpakai dihapus dari spec Admin. Test public tetap mengimpor dan memakai `vi` untuk mock; tidak ada assertion atau skenario yang dihapus.
- Job tersebut gagal hanya pada Lint all Rush projects; langkah build/typecheck/test sesudahnya tidak dijalankan. Exact-head CI berikutnya harus mengonfirmasi lint dan seluruh tahapan berikutnya.

### 9.539 — Simplifikasi nama file Expense Category

- Dalam subfolder `expense/category/`, nama `category.controller.ts`, `category.dto.ts`, `category.service.ts`, dan test dengan prefix `category` mengulang konteks folder. File disederhanakan menjadi `controller.ts`, `dto.ts`, `service.ts`, `service.spec.ts`, dan `postgres.integration.spec.ts`.
- Expense module, controller, service, dan dua test mengimpor path baru. Class `CategoryController`, `ExpenseCategoryService`, DTO class, permission, idempotency, transaction/audit behavior, dan semua test case tetap sama. Category tetap resource/lifecycle terpisah dari Expense.
- **Status:** rename 5 file + pembaruan import selesai pada batch ini. Tidak ada perubahan behavior, schema, API contract, atau docs D1–D10.

### 9.540 — Simplifikasi helper refund dalam folder refund

- File helper di folder `refund/` sebelumnya mengulang nama folder: `refund-calculation.ts`, `refund-source-allocation.ts`, dan dua spec-nya. Nama disederhanakan menjadi `calculation.ts`, `source-allocation.ts`, `calculation.spec.ts`, dan `source-allocation.spec.ts`.
- Semua pemakai diarahkan ke path baru, termasuk `refund-creation.service.ts` di modul Payment dan dependency internal source allocation ke calculation helper.
- Pure entitlement calculation dan FIFO source attribution tetap dua tanggung jawab terpisah; tidak ada fungsi, aturan H-14/H-13/H-7/H-6, rounding, allocation order, atau assertion test yang diubah.
- **Status:** rename 4 file dan update seluruh import yang diketahui selesai. Validasi compile/test tetap menunggu CI exact-head.

### 9.541 — Simplifikasi nama file Health dan exception submodul

- Folder `health/` memakai konteks folder untuk `controller.ts`, `module.ts`, dan `controller.spec.ts`; AppModule dan module/controller spec diarahkan ke nama baru.
- Folder `payment-exceptions/` dan `refund-payout-exceptions/` disederhanakan ke `controller.ts`, `module.ts`, `service.ts`, dan `service.spec.ts`. Class names tetap spesifik (`PaymentExceptionsController/Service`, `RefundPayoutExceptionsController/Service`); DTO folder tetap bernama domain/aksi karena nama tersebut membedakan resource dan operasi.
- FinanceOverview test files yang mengulang prefix folder dipendekkan menjadi `service.spec.ts` dan `postgres.integration.spec.ts`; import subject tetap menunjuk `./service.js`.
- AppModule diperbarui untuk ketiga module path baru. Provider tokens, HTTP routes, permission/step-up/CSRF guards, refund/payment exception lifecycles, DB transaction, audit/outbox, dan semua test assertions tidak diubah.
- **Status:** rename 13 file + update AppModule dan internal imports selesai; static path check dan exact-head CI masih wajib sebelum batch dinyatakan valid.

### 9.542 — Perbaikan import DTO Finance Export yang masih tertinggal

- CI #52201842377 pada head cb3a56b4a18893f0a6746e5bf473014f5f915ae2 menjalankan seluruh preflight, schema/migration assertions, SQL behavior assertions, dan lint dengan sukses, lalu gagal pada Build API karena satu TS2307 tersisa di FinanceReportExportService: import `create-finance-report-export.dto.js`.
- Pemeriksaan ulang terhadap exact branch menemukan controller sudah benar, tetapi service ternyata belum ikut diperbarui. Import service kini diarahkan ke `create-report-export.dto.js`, sesuai nama file aktual. Ini melengkapi koreksi yang sebelumnya dilakukan pada controller.
- Tidak ada perubahan DTO, class, endpoint, permission, query, worker, atau behavior export. Job CI tersebut hanya gagal pada Build API; build web, browser E2E, importer, backup/restore, typecheck, dan tests dilewati setelah dependency build gagal.
- **Status:** import lama pada controller dan service sudah dikoreksi. Exact-head CI berikutnya harus membuktikan seluruh pipeline berjalan; belum ada klaim lulus.

### 9.544 — Perbaikan seluruh stale imports yang terdeteksi typecheck

- CI #52202221759 pada head 4ebff66047f7d96c461f1ad745b37473ae0d002c berhasil menjalankan preflight, schema/migration/SQL assertions, lint, API build, web build, browser E2E, trusted Finance importer, backup/restore, lalu gagal hanya pada Typecheck all Rush projects.
- Typecheck menemukan 13 unresolved imports di tiga integration-test files: completion/departure_and_finance, finance-overview Finance Export database roles, finance-overview report, dan identity-access admin mutation CSRF. Referensi tertinggal berasal dari rename file CrewProfiles/CrewRoster, FinanceAdjustment, PaymentExceptions, dan FinanceOverview service.
- Seluruh import diperbarui ke path aktual baru. Tidak ada test dihapus atau diubah assertion; hanya target module path.
- Log Finance reconciliation importer memuat exit code 1 pada fixture conflict, tetapi workflow step importer sendiri berstatus SUCCESS; kegagalan job hanya pada typecheck. Ini merupakan negative conflict fixture yang diharapkan, bukan kegagalan CI tambahan.
- **Status:** 13 unresolved imports pada tiga file integration test sudah diperbaiki. Exact-head CI berikutnya harus membuktikan typecheck dan test seluruh Rush projects berhasil; belum ada klaim lulus.

### 9.545 — Perbaikan test dependency injection setelah pemisahan Team Directory

- CI #52202639178 pada head 9cd0359e79fc427571a4e255252184f6e97e2374 berhasil menjalankan preflight/schema/SQL assertions, lint, API build, web build, browser E2E, Finance importer, backup/restore, dan Typecheck all Rush projects; gagal hanya pada Test all Rush projects.
- Dua akar kegagalan ditemukan:
  - TeamMemberProfileService spec tidak lagi memuat reflect-metadata setelah import exception Nest yang sebelumnya tidak dipakai dibersihkan. Import `reflect-metadata` ditambahkan eksplisit pada spec Admin dan Public agar decorator metadata selalu tersedia, independen dari urutan test.
  - `cms-media-public-routes.http.integration.spec.ts` masih menyediakan mock TeamMemberProfileService untuk TeamMemberProfilePublicController. Provider dan import diganti ke TeamMemberProfilePublicService sesuai dependency controller baru. Tujuh HTTP test failures berasal dari satu DI mismatch; error teardown app.close() adalah efek lanjutan saat module compilation gagal.
- Log importer menunjukkan fixture conflict menghasilkan IDEMPOTENCY_CONFLICT sebagaimana diharapkan; workflow step importer berstatus SUCCESS. Tidak dihitung sebagai kegagalan terpisah.
- **Status:** kedua akar test failure diperbaiki tanpa menghapus test, mengubah route, permission, response, atau business behavior. Exact-head CI berikutnya harus menjalankan ulang seluruh Test all Rush projects.

### 9.543 — Pemisahan Catalog Pricing berdasarkan resource lifecycle

- Audit 1.221 baris CatalogPricingService menunjukkan tiga kelompok resource dengan lifecycle dan permission yang berbeda: (1) Meeting Point master + Package Meeting Point fees; (2) Add-on master + ProductAddOn mapping + eligibility; (3) Price Package + tiers + inclusions/exclusions. Controller tetap satu HTTP boundary agregat, tetapi dependency service diarahkan per resource.
- Implementasi dipisah menjadi MeetingPointPricingService, AddOnPricingService, dan PricePackageService. Shared CatalogPricingBase menampung hanya dependency dan helper lintas resource yang memang harus konsisten: idempotency lock/hash/snapshot, require Product/Package/ProductAddOn, revision refresh untuk product/meeting-point/add-on, serta mapping error Meeting Point/Add-on.
- Normalizer, projection, dan error mapping spesifik tetap berada pada service resource masing-masing. Tidak ada one-CRUD-one-file; tiga lifecycle dikelompokkan menjadi tiga service, bukan dipecah per endpoint.
- CatalogPricingController mempertahankan seluruh route, HTTP method, permission key, CSRF/session guard, request context, dan response envelope; hanya provider dependency yang diarahkan ke service sesuai resource. CatalogModule mendaftarkan ketiga service.
- 17 unit test lama dipertahankan dan dikelompokkan menjadi 4 spec: PricePackage (10), AddOn (3), Meeting Point (1), serta shared resource boundaries (3). Test lintas resource tetap menguji dua service yang relevan; semua SQL assertions, idempotency/audit expectations, legacy price_override protection, revision refresh, dan whole-Rupiah validation dipertahankan.
- **Status:** source extraction, controller/module wiring, dan regrouping 17 unit tests sudah diterapkan pada commit `88a61c4e65cfdab9cf115eaae35ff21bf2564028`. CI #5326 pada exact head tersebut berhasil menjalankan PostgreSQL migrations/schema/permission/concurrency assertions, lint, API build, web build, browser E2E, Finance importer, serta backup/restore; gagal hanya pada Typecheck all Rush projects karena satu integration spec masih mengimpor CatalogPricingService yang sudah dihapus. Tiga TS7006 implicit-any errors pada baris hasil query merupakan efek lanjutan dari unresolved import yang membuat tipe method hilang. Integration spec kini diarahkan ke PricePackageService, MeetingPointPricingService, dan AddOnPricingService sesuai operasi yang diuji; seluruh setup, concurrency, rollback, revision refresh, dan assertion tetap dipertahankan. Exact-head CI berikutnya wajib membuktikan typecheck dan full test suite.
- Tidak ada perubahan schema, migration, DTO, endpoint, permission, business rule, transaction boundary, query SQL, atau rounding behavior.

### 9.546 — Konsistensi penamaan Catalog dan CMS Team Directory

- Nama file hasil pemisahan Catalog Pricing dan Team Directory diringkas agar tidak mengulang nama folder/domain dan tidak menumpuk kata yang sama. Catalog memakai `pricing.base.ts`, `pricing.controller.ts`, `pricing.dto.ts`, `meeting-point.service.ts`, `add-on.service.ts`, dan `package.service.ts`; module Catalog/CMS memakai `module.ts` seperti pola module lain.
- File Team Directory memakai pola `team-profile.service.ts`, `team-profile-public.service.ts`, `team-profile-admin.controller.ts`, dan `team-profile-public.controller.ts`; nama spec/integration mengikuti subject yang sama. AppModule, module providers, controller, service, unit spec, dan PostgreSQL integration spec diarahkan ke path baru.
- Pola yang dipakai: nama subject ringkas berbentuk kebab-case, tidak mengulang konteks folder, lalu suffix jenis file yang konsisten (`.service.ts`, `.controller.ts`, `.spec.ts`, `.integration.spec.ts`). Nama class, provider token, route, DTO shape, permission, SQL, transaksi, dan business behavior tidak diubah.
- CI #52204449181 pada exact head `eba7cbddac6dcaf5adc035c358b8396ca0d892a7` gagal hanya pada Typecheck all Rush projects. Pemeriksaan log menemukan dua referensi `pricing.updateMeetingPoint` yang tertinggal pada PostgreSQL integration spec setelah service Pricing dipecah; keduanya diarahkan ke `meetingPoints.updateMeetingPoint`. TS7006 pada callback result merupakan efek lanjutan dari unresolved receiver. Pesan IDEMPOTENCY_CONFLICT pada Finance importer adalah negative fixture yang diharapkan; step importer berstatus SUCCESS.
- **Status:** rename path dan pembaruan import disiapkan pada batch yang sama dengan koreksi integration spec. Static import/path verification dan exact-head CI tetap wajib; belum ada klaim build/typecheck/test lulus.

### 9.547 — Penuntasan import setelah rename Catalog dan Team Directory

- Pemeriksaan referensi lintas integration test setelah rename menemukan dua file test di luar kelompok spec utama yang masih mengimpor path lama: Catalog revision PostgreSQL integration dan CMS public media routes HTTP integration.
- Import Catalog diarahkan ke `meeting-point.service.ts`, `add-on.service.ts`, dan `package.service.ts`; import CMS diarahkan ke `team-profile-public.service.ts`. Dua referensi receiver `pricing.updateMeetingPoint` yang dilaporkan CI #52204449181 juga sudah diarahkan ke `meetingPoints.updateMeetingPoint`.
- Tidak ada setup, skenario, assertion, service class, provider token, atau behavior test yang diubah; hanya path import dan receiver yang sebelumnya tertinggal setelah pemisahan service.
- **Status:** referensi yang teridentifikasi diperbarui. Full static import scan dan exact-head CI masih menjadi syarat validasi akhir.

### 9.548 — Koreksi referensi controller/service Team Directory pada HTTP integration tests

- Full scan terhadap seluruh TypeScript dalam folder CMS menemukan dua HTTP integration spec yang masih mengimpor path sebelum rename: `cms-media-public-routes.http.integration.spec.ts` dan `cms-routes.http.integration.spec.ts`.
- Import TeamMemberProfilePublicController, TeamMemberProfileAdminController, dan TeamMemberProfileService diperbarui ke path `team-profile-*.ts`. Provider dan assertions tidak berubah.
- Scan path/import Catalog Pricing pada seluruh folder Catalog tidak menemukan referensi tersisa ke nama file Pricing lama.
- **Status:** kedua HTTP integration spec diperbarui; exact-head CI dan pemeriksaan import resolution tetap wajib.

### 9.549 — Penetapan standar struktur repository monorepo

- Owner menyetujui struktur target yang menyatukan aplikasi backend dan frontend di bawah `apps/backend` dan `apps/frontend`, dengan dokumentasi di root `docs/`, package di `packages/`, tooling workspace Rush di `common/`, otomasi proyek di `scripts/`, dan integrasi repository di `.github/`.
- `packages/database` tetap dipertahankan sebagai package mandiri. `packages/shared` hanya dibuat bila audit membuktikan ada kode netral yang benar-benar dipakai backend dan frontend; package `contracts` terpisah bersifat opsional dan tidak dibuat kosong.
- `common/` yang sudah ada berisi konfigurasi serta launcher Rush dan tetap mengikuti konvensi tooling Rush. Script khusus proyek tetap di root `scripts/`; keduanya tidak boleh menjadi tempat penampungan kode bisnis yang tidak jelas.
- Backend menggunakan pola domain/module-first dengan layer `application`, `domain`, `http`, dan `infrastructure` sesuai kebutuhan. Frontend menggunakan `app/` untuk routing Next.js dan `modules/` untuk implementasi fitur. Semua test aplikasi ditargetkan berada di luar `src/` pada folder `testing/` masing-masing aplikasi.
- Keputusan struktur dan aturan penerapannya didokumentasikan pada [Arsitektur Sistem §8](../architecture/SystemArchitecture.md#8-struktur-repository-dan-kode-target), diringkas pada root README, dan ditautkan dari Peta Dokumentasi. Tidak ada perubahan business rule atau perilaku aplikasi pada pembaruan dokumentasi ini.
- Audit awal pada branch sebelum migrasi: Rush mendaftarkan project API pada `apps/api`, database pada `packages/database`, dan web pada `apps/web`; terdapat 153 test backend dan 5 test frontend di dalam `src/`. Root `common/` sudah digunakan untuk konfigurasi/launcher Rush, sedangkan root `scripts/` memiliki script setup environment dan pengujian/provisioning.
- **Status:** standar struktur telah didokumentasikan. Pemindahan direktori aplikasi, relokasi test, pembaruan konfigurasi Rush/CI/Docker/import, dan validasi exact-head merupakan batch migrasi berikutnya; belum ada klaim bahwa struktur target sudah diterapkan ke source tree.

### 9.550 — Migrasi nama direktori aplikasi monorepo

- CI dokumentasi pada commit `aee6f1c1014de9eb592e20ab95f9ea5937c1a48f` selesai dengan status success (run #5331).
- Direktori aplikasi dipindahkan secara struktural dari `apps/api` menjadi `apps/backend` dan dari `apps/web` menjadi `apps/frontend`. Isi file aplikasi dipertahankan pada batch ini; belum ada pemindahan source atau test di dalam aplikasi.
- Rush project registration, package names, root README, CI working directories/command paths, dan PostgreSQL test environment helper diselaraskan dengan lokasi aplikasi baru.
- Package database tetap di `packages/database`; `common/` tetap menjadi lokasi konfigurasi/launcher Rush; `scripts/` tetap untuk otomasi proyek.
- **Status:** perubahan path aplikasi dan konfigurasi utama telah dibuat. Validasi CI exact-head, audit referensi path residual, dan migrasi test ke `testing/` masih menjadi pekerjaan lanjutan.

### 9.551 — Penyelarasan konfigurasi Rush dan referensi operasional setelah rename aplikasi

- Importer path pada `common/config/rush/pnpm-lock.yaml` diselaraskan dari `apps/api` dan `apps/web` menjadi `apps/backend` dan `apps/frontend`; dependency/version snapshot tidak diubah.
- Perintah Prettier global pada `common/config/rush/command-line.json` diarahkan ke instalasi Prettier di workspace backend yang baru.
- Path command operasional pada `docs/runtime/RuntimeOperations.md` dan script backup/restore CI pada `.github/scripts/test-backup-restore.sh` diperbarui ke `apps/backend`.
- Pemeriksaan ulang memastikan Rush project registration, package names, lockfile importer, command-line config, runtime guide, dan backup/restore script tidak lagi memuat path aplikasi lama. Catatan historis pada tracker tidak ditulis ulang agar riwayat pekerjaan tetap akurat.
- **Status:** penyelarasan referensi yang teridentifikasi selesai. CI untuk head terbaru belum muncul pada daftar Actions; validasi runtime exact-head tetap pending. Sebanyak 153 test backend dan 5 test frontend masih berada di dalam `src/` dan belum dipindahkan pada tahap ini.

### 9.552 — Relokasi test frontend ke testing/

- Lima test frontend dipindahkan dari `src/` ke `testing/unit/` dengan struktur domain yang tetap terbaca: lib, booking, dashboard, dan operations/crew-roster.
- Import relatif pada test diarahkan kembali ke source produksi di `src/`; isi skenario dan assertions dipertahankan.
- Script `test` pada package frontend diperbarui agar menjalankan kelima test dari lokasi baru. Konfigurasi TypeScript sudah mencakup seluruh file TypeScript di workspace dan belum perlu perubahan include/exclude.
- **Status:** relokasi frontend diterapkan sebagai batch struktural. Lint, typecheck, dan test exact-head tetap wajib; belum ada klaim validasi lulus.

### 9.553 — Awal relokasi test backend

- Empat unit test backend dipindahkan dari `src/` ke `testing/unit/`: common API exception filter serta Booking admin-read, calendar-policy, dan cancellation service.
- Import relatif test diarahkan ke source produksi di `src/`; test case dan assertions tidak diubah.
- Konfigurasi Vitest diarahkan membaca `testing/**/*.spec.ts`; TypeScript typecheck memasukkan `testing/**/*.ts`; ESLint mencakup source dan testing. Konfigurasi build produksi tidak diperluas ke folder test.
- **Status:** batch awal relokasi backend diterapkan. Audit konfigurasi build, pemeriksaan seluruh import/path, lint, typecheck, dan full test suite exact-head masih wajib.

### 9.554 — Relokasi lanjutan test unit Booking

- Enam unit test Booking tambahan dipindahkan ke `apps/backend/testing/unit/modules/booking/`: checkout-context DTO/service, create DTO/service, participant payment reminder, dan participant permit service.
- Relative import test dihitung ulang agar tetap menunjuk source produksi pada `src/`; seluruh isi skenario dan assertions dipertahankan.
- **Status:** relokasi unit test Booking berlanjut dalam batch terpisah. HTTP dan PostgreSQL integration test belum dipindahkan pada batch ini; exact-head lint/typecheck/full test masih wajib.

### 9.555 — Relokasi test unit dan boundary Catalog

- Sepuluh test Catalog dipindahkan ke `apps/backend/testing/`: sembilan unit test dalam `unit/modules/catalog/` dan satu test pricing boundary dalam `boundary/modules/catalog/`.
- Relative import yang digunakan test diarahkan ulang ke source produksi pada `src/`. Skenario, mock, dan assertions dipertahankan.
- **Status:** batch relokasi Catalog diterapkan. Test PostgreSQL integration Catalog masih berada di `src/` dan akan dipindahkan terpisah ke `testing/integration/`; exact-head validation tetap pending.

### 9.556 — Relokasi HTTP integration test backend

- Tujuh HTTP integration test dipindahkan dari `src/` ke `apps/backend/testing/http/`, dengan struktur domain booking, CMS, identity-access, operations, dan scheduling.
- Semua relative import pada test diarahkan ulang ke source produksi. Test route, middleware, permission, CSRF, response, dan assertions tidak diubah.
- **Status:** seluruh HTTP integration test backend yang terdeteksi pada audit awal sudah berada di `testing/http/`. PostgreSQL/general integration test masih dalam antrean relokasi; validasi exact-head tetap pending.

### 9.557 — Relokasi PostgreSQL dan runtime integration test

- Dua puluh lima integration test dipindahkan dari `src/` ke `apps/backend/testing/integration/`, mempertahankan struktur domain Booking, Catalog, CMS, Completion, Expense, Finance, Identity, Media, Operations, Payment, dan Scheduling.
- Relative imports dihitung ulang agar seluruh test tetap menunjuk source produksi di `src/`. Test PostgreSQL, concurrency, media runtime, dan skenario integrasi tidak diubah.
- Penamaan `.postgres.integration.spec.ts`, `.integration.spec.ts`, dan `.e2e.integration.spec.ts` dipertahankan agar cakupan test tetap jelas.
- **Status:** seluruh 25 integration test yang terdeteksi pada audit awal sudah dipindahkan. Unit test backend lain masih tersisa di `src/`; exact-head build/typecheck/lint/full tests tetap pending.

### 9.558 — Relokasi unit test Booking, Catalog, dan CMS

- Sepuluh unit test tambahan dipindahkan ke `apps/backend/testing/unit/`, mencakup Booking participant/payment/pricing/security, Catalog DTO/package/revision/snapshot, serta CMS Page controller/service.
- Relative import diarahkan ulang ke source produksi pada `src/`; skenario test dan assertions dipertahankan.
- **Status:** batch unit test domain berikutnya selesai dipindahkan. Masih ada unit test domain CMS, Expense, Finance, Identity, Media, Operations, Payment, Scheduling, Backup, WhatsApp, dan Security yang perlu direlokasi; validasi exact-head tetap pending.

### 9.559 — Relokasi unit test CMS

- Sepuluh unit test CMS dipindahkan ke `apps/backend/testing/unit/modules/cms/`, termasuk controller/service, starter provisioning, template/site-configuration registry, dan DTO.
- Relative imports diperbarui untuk menunjuk source produksi. Assertions dan lifecycle test tidak diubah.
- **Status:** unit test CMS yang dipilih pada batch ini selesai direlokasi. Test CMS lainnya tetap diproses bertahap; exact-head lint/typecheck/test masih pending.

### 9.560 — Relokasi unit test CMS, Expense, dan Finance

- Sepuluh unit test dipindahkan ke `apps/backend/testing/unit/`: dua test Team Profile CMS, empat test Expense, satu Finance Adjustment, serta tiga Finance Overview/export.
- Relative import test diarahkan ke source produksi; test assertions dan service/controller behavior tidak diubah.
- **Status:** batch relokasi selesai. Unit test Finance lain dan domain berikutnya masih perlu dipindahkan; validasi exact-head tetap pending.

### 9.561 — Relokasi unit test Finance, Health, dan Identity

- Sepuluh unit test dipindahkan ke `apps/backend/testing/unit/`: Finance Overview/export/reconciliation, Health controller, serta Identity audit dan auth lifecycle.
- Relative import diarahkan ulang ke source produksi. Test authorization, audit, auth, finance projection/export, dan assertions tetap dipertahankan.
- **Status:** batch relokasi Finance/Identity selesai. Unit test Identity security, Media, Operations, Payment, Scheduling, Backup, WhatsApp, dan Security masih dalam antrean; exact-head validation belum dilakukan.

### 9.562 — Relokasi unit test Identity dan Security

- Sepuluh unit test Identity dipindahkan ke `apps/backend/testing/unit/modules/identity-access/`, meliputi session cookie, authorization/step-up guards, CSRF, delivery envelope/worker, MFA encryption, password hashing, rate limit, dan TOTP.
- Relative imports diarahkan ulang ke source produksi; skenario keamanan dan assertions dipertahankan.
- **Status:** unit test Identity security yang dipilih pada batch ini sudah direlokasi. Unit test Media, Operations, Outbox, Payment, Scheduling, Backup, WhatsApp, dan Security middleware masih perlu dipindahkan; exact-head validation tetap pending.

### 9.563 — Relokasi unit test Media

- Lima belas unit test Media dipindahkan ke `apps/backend/testing/unit/modules/media/`, mencakup ClamAV, filesystem storage, cache/cleanup, delivery, image processing, library, runtime, scanning, storage, variant, dan visibility.
- Relative imports diarahkan ulang ke source produksi; skenario keamanan media, storage, worker, dan delivery dipertahankan.
- **Status:** seluruh 15 unit test Media yang terdeteksi pada audit awal telah direlokasi. Domain Operations, Payment, Scheduling, Backup, WhatsApp, Outbox, dan middleware Security masih tersisa; validasi exact-head pending.

### 9.564 — Relokasi unit test Operations, Outbox, dan Payment

- Sepuluh unit test dipindahkan ke `apps/backend/testing/unit/`: CrewProfiles/CrewRoster/Manifest, Outbox, Payment Exceptions, Midtrans, payment allocation, dan payment attempt admin list.
- Relative import diperbarui agar test tetap menunjuk source produksi di `src/`; test permission, private contact, payment, dan assertions dipertahankan.
- **Status:** batch Operations/Outbox/Payment selesai. Test Payment lainnya, Refund, Scheduling, Backup, WhatsApp, Public Access, dan middleware Security masih dipindahkan bertahap; exact-head validation pending.

### 9.565 — Relokasi unit test Payment dan Refund

- Sepuluh unit test dipindahkan ke `apps/backend/testing/unit/`: PaymentAttempt, H-3 forfeiture, PaymentObligation, refund creation/decision/payout, Public Access grant, Refund Payout Exceptions, serta refund calculation/source allocation.
- Relative import diarahkan ulang ke source produksi; test policy, payment lifecycle, refund eligibility/allocation, dan assertions tidak diubah.
- **Status:** batch Payment/Refund selesai. Unit test Scheduling, Backup, WhatsApp, dan middleware Security masih tersisa; exact-head validation pending.

### 9.566 — Penuntasan relokasi test backend ke testing/

- Enam belas unit test terakhir dipindahkan ke `apps/backend/testing/unit/`: Scheduling, System Backup, WhatsApp, dan security middleware.
- Bersama batch sebelumnya, seluruh 153 test backend dan 5 test frontend yang terdeteksi pada audit awal kini berada di luar `src/` pada folder `testing/` masing-masing.
- Vitest backend diarahkan ke `testing/**/*.spec.ts`, TypeScript typecheck mencakup `testing/**/*.ts`, ESLint backend mencakup source dan testing, dan build Nest tetap mengecualikan `*.spec.ts`/`*.test.ts` dari output produksi.
- **Status:** relokasi path dan pembaruan konfigurasi sudah diterapkan. Belum ada klaim seluruh import, lint, typecheck, build, atau test lulus; validasi exact-head wajib dilakukan berikutnya.

### 9.567 — Cakupan format check frontend setelah relokasi test

- Perintah `format:check` frontend kini memeriksa file TypeScript/TSX pada `src/` dan `testing/`, sehingga test yang telah dipindahkan tidak terlewat oleh pemeriksaan format.
- ESLint frontend tetap mencakup seluruh workspace melalui `eslint .`; TypeScript include sudah mencakup file test di luar `src/`.
- **Status:** cakupan format frontend diselaraskan. Seluruh validasi exact-head tetap menunggu hasil CI.

### 9.568 — Audit struktural setelah relokasi aplikasi dan test

- Pemeriksaan tree pada head `68954d6ba1faa802b47a870a98c3aeb4f4befb27` memastikan 153 test backend dan 5 test frontend berada di `testing/`; tidak ada file test `.spec.ts`/`.test.ts` yang tertinggal di `src/`.
- Seluruh test backend berakhiran `.spec.ts`, sesuai pola Vitest `testing/**/*.spec.ts`; `tsconfig.build.json` mengecualikan `*.spec.ts`/`*.test.ts` dari build produksi. Rush project registration, package name, dan importer lockfile menunjuk `apps/backend` serta `apps/frontend`.
- Pemeriksaan repository tree tidak menemukan path `apps/api/` atau `apps/web/` yang masih aktif. Sampel relative import pada test unit/boundary/HTTP integration sesuai dengan lokasi source di `src/`; pemeriksaan ini belum menjadi bukti kompilasi semua test.
- Belum ditemukan workflow run CI untuk exact head `68954d6ba1faa802b47a870a98c3aeb4f4befb27`. Run sukses sebelumnya pada `aee6f1c1014de9eb592e20ab95f9ea5937c1a48f` bukan bukti validasi head ini.
- **Status:** relokasi struktural dan cakupan konfigurasi telah diaudit secara statis. Full import resolution, lint, typecheck, build, test suite, dan CI exact-head masih pending; tidak ada klaim lulus.

### 9.569 — Sinkronisasi README frontend dengan struktur repository

- README frontend diperbarui agar memakai nama package Rush yang aktif, `@zirocraft/travel-frontend`, bukan nama lama `@zirocraft/travel-web`.
- Struktur dokumentasi frontend kini mencantumkan folder `testing/` yang menampung test di luar `src/`, sesuai relokasi test yang sudah dilakukan.
- Keterangan batas booking/pembayaran diarahkan ke kontrak API yang berlaku dan tracker implementasi, bukan lagi menyatakan secara umum bahwa UI masih menunggu API yang belum tersedia.
- **Status:** koreksi dokumentasi frontend selesai; tidak mengubah source aplikasi atau perilaku runtime.

### 9.570 — Sinkronisasi peta modul frontend

- Audit tree menemukan README `apps/frontend/src/modules/README.md` hanya menyebut sebagian domain lama dan melewatkan folder aktif seperti audit, booking, catalog, finance, operations, scheduling, system-backup, dan whatsapp.
- Peta modul diperbarui agar mencerminkan folder domain yang benar-benar ada pada source frontend. Batas penggunaan subfolder dan aturan menghindari folder per satu file juga diperjelas.
- README menegaskan test tetap berada di `apps/frontend/testing/`, bukan di source produksi.
- **Status:** dokumentasi peta domain frontend sudah sinkron secara statis dengan repository tree. Audit lanjutan tetap diperlukan untuk kandidat nama file redundan dan dependency import sebelum rename file dilakukan.

### 9.571 — Penamaan file modul Health backend

- File generik `controller.ts` dan `module.ts` pada domain Health diganti menjadi `health.controller.ts` dan `health.module.ts`, mengikuti pola nama eksplisit yang sudah dipakai sejumlah modul lain.
- Import pada `AppModule`, import internal modul, dan import unit test diperbarui dalam satu commit struktural. Isi controller dan skenario test tidak diubah.
- **Status:** rename dan pembaruan seluruh referensi yang teridentifikasi pada domain Health sudah diterapkan secara atomik. Belum ada klaim lint/typecheck/build/test atau CI lulus untuk head baru.

### 9.572 — Penamaan file modul Finance Adjustment backend

- File generik pada domain Finance Adjustment dirapikan menjadi `finance-adjustment.controller.ts`, `finance-adjustment.service.ts`, dan `finance-adjustment.module.ts`.
- Import internal controller/module, registrasi di `AppModule`, dan import unit test diperbarui. Isi service/controller dan seluruh skenario/assertion test dipertahankan.
- **Status:** rename path dan referensi yang teridentifikasi sudah diterapkan dalam satu commit. Validasi compiler, lint, test, dan CI exact-head belum dilakukan.

### 9.573 — Penamaan file modul Finance Reconciliation backend

- File generik pada domain Finance Reconciliation diganti menjadi `finance-reconciliation.controller.ts`, `finance-reconciliation.service.ts`, dan `finance-reconciliation.module.ts`.
- Import internal controller/module, registrasi `AppModule`, dan import unit test diperbarui. Implementasi service, controller, DTO, serta isi skenario test tetap dipertahankan.
- **Status:** rename dan referensi yang teridentifikasi diterapkan dalam satu commit. Validasi compiler, lint, test, dan CI exact-head masih pending.

### 9.574 — Penamaan file modul Expense backend

- File generik domain Expense dipertegas menjadi `expense.controller.ts`, `expense.dto.ts`, `expense.service.ts`, dan `expense.module.ts`.
- Subdomain kategori menggunakan `expense-category.controller.ts`, `expense-category.dto.ts`, dan `expense-category.service.ts`.
- Registrasi module, import antarmodul, dan lima unit/integration test yang menggunakan service diperbarui. Implementasi dan isi test dipertahankan; perubahan hanya pada nama file serta path import.
- **Status:** perubahan struktural diterapkan dalam satu commit. Validasi compiler, lint, seluruh test suite, dan CI exact-head belum dilakukan.

### 9.575 — Penamaan file modul Finance Overview backend

- File generik domain Finance Overview dipertegas menjadi `finance-overview.controller.ts`, `finance-overview.service.ts`, dan `finance-overview.module.ts`.
- Registrasi `AppModule`, import internal module/controller, dan unit test service diperbarui. File laporan dan export yang sebelumnya sudah bernama spesifik tidak diubah.
- **Status:** rename dan referensi yang teridentifikasi diterapkan dalam satu commit. Belum ada validasi runtime/compiler/lint/test/CI exact-head.

### 9.576 — Penamaan file modul Crew Roster backend

- File generik domain Crew Roster diganti menjadi `crew-roster.controller.ts`, `crew-roster.service.ts`, dan `crew-roster.module.ts`.
- Registrasi `AppModule`, import internal module/controller, dan unit test service diperbarui. DTO yang sudah memiliki nama spesifik tetap dipertahankan.
- **Status:** rename struktural diterapkan dalam satu commit; validasi runtime/compiler/lint/test/CI exact-head belum dilakukan.

### 9.577 — Penamaan file modul Crew Profiles backend

- File generik domain Crew Profiles diganti menjadi `crew-profiles.controller.ts`, `crew-profiles.service.ts`, dan `crew-profiles.module.ts`.
- Import controller/module, registrasi `AppModule`, serta tiga unit test (controller, private contact, service) diperbarui. DTO yang sudah memiliki nama spesifik tetap dipertahankan.
- **Status:** rename struktural diterapkan dalam satu commit; validasi runtime/compiler/lint/test/CI exact-head belum dilakukan.

### 9.578 — Penamaan file modul Departure Manifest backend

- File generik domain Departure Manifest diganti menjadi `departure-manifest.controller.ts`, `departure-manifest.service.ts`, dan `departure-manifest.module.ts`.
- Import internal, registrasi `AppModule`, HTTP integration test, PostgreSQL integration test, dan unit test service diperbarui. Implementasi dan skenario test dipertahankan.
- **Status:** rename struktural diterapkan dalam satu commit; validasi runtime/compiler/lint/test/CI exact-head belum dilakukan.

### 9.579 — Penamaan file modul Payment Exceptions backend

- File generik domain Payment Exceptions diganti menjadi `payment-exceptions.controller.ts`, `payment-exceptions.service.ts`, dan `payment-exceptions.module.ts`.
- Import internal, registrasi `AppModule`, dan unit test service diperbarui. DTO yang sudah memiliki nama spesifik tidak diubah.
- **Status:** rename struktural diterapkan dalam satu commit; validasi compiler/lint/test/CI exact-head belum dilakukan.

### 9.580 — Penamaan file modul Refund Payout Exceptions backend

- File generik domain Refund Payout Exceptions diganti menjadi `refund-payout-exceptions.controller.ts`, `refund-payout-exceptions.service.ts`, dan `refund-payout-exceptions.module.ts`.
- Import internal, registrasi `AppModule`, dan unit test service diperbarui. DTO yang sudah memiliki nama spesifik tidak diubah.
- **Status:** rename struktural diterapkan dalam satu commit; validasi compiler/lint/test/CI exact-head belum dilakukan.

### 9.581 — Audit struktur nama file backend setelah kelompok Finance, Expense, dan Operations

- Domain yang sudah menggunakan nama file eksplisit setelah audit ini: Health, Finance Adjustment, Finance Reconciliation, Expense (termasuk kategori), Finance Overview, Crew Roster, Crew Profiles, Departure Manifest, Payment Exceptions, dan Refund Payout Exceptions.
- Perubahan mencakup path file serta referensi import/registrasi dan test terkait; tidak dimaksudkan mengubah aturan bisnis atau perilaku runtime.
- Masih ada modul dengan file `module.ts` generik (antara lain Booking, Catalog, CMS) yang perlu diaudit sebelum rename. Audit penamaan belum dianggap selesai.
- **Status:** sepuluh kelompok domain di atas telah dirapikan secara struktural; seluruh validasi build, lint, typecheck, test suite, dan CI pada exact head masih pending.

### 9.582 — Penamaan module Booking, Catalog, dan CMS backend

- Tiga file module generik terakhir di root domain backend diganti menjadi `booking.module.ts`, `catalog.module.ts`, dan `cms.module.ts`.
- Registrasi ketiganya pada `AppModule` diperbarui. Isi module dan seluruh daftar provider/controller tidak diubah.
- **Status:** seluruh file `module.ts` generik yang ditemukan pada root domain backend kini memakai nama domain eksplisit. Validasi compiler, lint, build, test, dan CI exact-head masih pending.

### 9.583 — Audit alias import frontend dan konfigurasi CI

- Konfigurasi `apps/frontend/tsconfig.json` masih memetakan alias `@/features/*` ke folder fisik `src/modules/*`. Ini merupakan ketidaksinkronan penamaan konseptual, bukan bukti path import rusak; belum dimigrasikan karena seluruh referensi lintas app/module/test perlu diinventarisasi sebelum perubahan massal.
- Alias umum `@/*` tetap menunjuk ke `src/*`. Migrasi alias fitur ke nama `@/modules/*` menjadi pekerjaan audit frontend berikutnya.
- Workflow CI memakai event `pull_request` untuk target `main` tanpa filter path. Namun API workflow tidak mengembalikan run untuk exact head `984f94b83874eb9a126238525777f3e64ea518b2`; penyebabnya belum terkonfirmasi.
- **Status:** konfigurasi statis dibaca; alias migration dan investigasi CI masih pending. Tidak ada klaim validasi runtime.

### 9.584 — Audit awal penamaan dan pengelompokan route frontend

- Folder route group Next.js `(admin-auth)`, `(auth)`, `(dashboard)`, dan `(public)` sudah diperiksa. Tanda kurung merupakan sintaks resmi Route Groups Next.js: nama grup tidak menjadi bagian URL, sedangkan pengelompokan membantu memisahkan area route/layout. Karena itu tanda kurung bukan typo atau karakter sisa dan tidak boleh dihapus secara massal.
- `(public)` memiliki layout khusus website publik; `(dashboard)` memiliki layout workspace dashboard. `(auth)` mengelompokkan halaman login, undangan, dan pemulihan password. `(admin-auth)/admin` saat ini merupakan route pengalihan ke `/login`, sehingga perlu dinilai bersama alur autentikasi sebelum dipindahkan atau dihapus.
- Ditemukan ketidaksinkronan alias: `@/features/*` menunjuk ke folder fisik `src/modules/*`, sementara dokumentasi dan struktur source menggunakan istilah `modules`. Belum diubah; seluruh import pada source dan testing perlu diinventarisasi sebelum migrasi alias.
- Audit awal folder domain frontend menunjukkan beberapa domain memiliki satu file atau beberapa file, sedangkan `operations/` sudah dikelompokkan ke subdomain. Belum ada pemindahan folder/file karena tanggung jawab dan seluruh referensi perlu diperiksa sebelum konsolidasi.
- **Status:** hasil audit awal dicatat. Nama route group Next.js dipertahankan sampai ada alasan teknis yang terbukti; audit nama file, alias import, dan konsistensi struktur frontend dilanjutkan. Tidak ada perubahan perilaku aplikasi atau klaim build/test/CI lulus.

### 9.585 — Audit jumlah file dan batas domain frontend

- Inventarisasi `apps/frontend/src/modules/` pada commit audit menghasilkan 15 kelompok domain dan 100 file TypeScript/TSX:
  - `booking` 10, `catalog` 10, `dashboard` 3, `destinations` 17, `finance` 4, `identity` 5, `operations` 5, `packages` 17, `team` 9, `travel` 3, `website-content` 13.
  - `audit`, `scheduling`, `system-backup`, dan `whatsapp` masing-masing 1 file.
- Empat folder satu-file tidak otomatis dihapus. `scheduling`, `system-backup`, dan `whatsapp` masing-masing mewakili area operasional/domain yang berbeda. `audit` perlu dinilai lebih lanjut apakah lebih tepat menjadi bagian `identity`, mengingat tampilan audit berkaitan dengan akses dan audit event; belum dipindahkan sebelum seluruh route/import diperiksa.
- Ditemukan pengulangan awalan domain pada sejumlah nama file di dalam folder domain, misalnya `destination-card.tsx`, `package-card.tsx`, dan `finance-overview-view.tsx`. Ini kandidat penyederhanaan nama, tetapi rename harus didahului inventaris referensi import, test, dan kemungkinan string path.
- Pedoman pada `src/modules/README.md` diperjelas: folder ditentukan oleh batas tanggung jawab domain, bukan jumlah file; folder satu-file boleh dipertahankan jika batas domainnya nyata, tetapi tidak dibuat hanya untuk membungkus satu file yang alami menjadi bagian domain tetangga.
- **Status:** inventarisasi domain dan jumlah file selesai; belum ada pemindahan/rename kode frontend. Audit lanjutan mencakup seluruh referensi alias `@/features/*`, kandidat nama file, serta keputusan khusus folder `audit`. Build, lint, typecheck, test, dan CI exact-head tetap belum divalidasi.

### 9.586 — Audit lanjutan konsistensi alias dan nama file frontend

- Pemeriksaan route dashboard dan beberapa domain mengonfirmasi bahwa import `@/features/*` dan `@/modules/*` dipakai bersamaan untuk folder fisik yang sama di `src/modules/`. Contoh terlihat pada halaman dashboard dinamis, dashboard preview, Finance, Team, dan halaman autentikasi. Karena alias lama masih digunakan luas, perubahan alias tidak dilakukan secara parsial.
- Pedoman nama file pada `src/modules/README.md` menyatakan awalan nama domain tidak perlu diulang jika konteks folder sudah jelas. Audit menemukan sejumlah kandidat yang belum konsisten, terutama pada folder `destinations`, `packages`, `team`, `finance`, dan `dashboard`; rename ditunda sampai seluruh referensi import/test dapat dipetakan agar tidak meninggalkan path rusak.
- Folder `audit` berisi satu tampilan Audit Log dan route dashboard mengimpor langsung dari folder tersebut. Hubungannya dengan domain `identity` cukup dekat, tetapi pemindahan belum diputuskan sebelum seluruh referensi dan batas kepemilikan UI diperiksa.
- **Status:** temuan konsistensi alias dan kandidat nama file tercatat. Belum ada perubahan alias, pemindahan folder domain, atau rename file. Langkah berikutnya adalah inventaris referensi lengkap untuk kelompok rename terpilih dan pemeriksaan status seluruh domain frontend. Tidak ada klaim validasi build/lint/typecheck/test/CI.

### 9.587 — Audit kepemilikan file pada folder travel frontend

- Pemeriksaan isi tiga file di `apps/frontend/src/modules/travel/` menunjukkan bahwa folder ini mencampur tiga tanggung jawab yang berbeda:
  - `contact-message-demo-form.tsx`: formulir kontak/pertanyaan perjalanan yang menyiapkan pesan untuk diteruskan melalui WhatsApp.
  - `policy-status-page.tsx`: komponen presentasi halaman informasi kebijakan berdasarkan data dokumen dan bagian konten.
  - `trip-taxonomy.ts`: tipe domain untuk `TripType`, `TripExperience`, dan `PackagePathway`.
- Ini bukan alasan untuk membuat tiga folder baru secara otomatis. Kandidat penempatan yang perlu diverifikasi adalah komponen kontak dan kebijakan pada domain halaman/konten website, sedangkan taxonomy perlu ditempatkan bersama domain yang benar-benar memiliki kontrak Trip/Package tersebut.
- Pemindahan belum dilakukan karena seluruh pemanggil, import relatif, test, dan kepemilikan tipe `PackagePathway` belum ditelusuri secara lengkap. Folder `travel` tidak boleh dipertahankan sebagai folder penampung hanya karena nama-namanya berhubungan secara umum dengan perjalanan.
- **Status:** audit isi awal selesai; pemetaan referensi dan penentuan pemilik akhir masih terbuka. Tidak ada perubahan kode, route, atau perilaku aplikasi. Build, lint, typecheck, test, dan CI exact-head belum dijalankan.

### 9.588 — Konsolidasi folder travel frontend

- Setelah pemeriksaan route publik dan model yang mengimpor file terkait, folder penampung `travel/` dihapus dengan memindahkan file sesuai tanggung jawabnya:
  - `contact-message-demo-form.tsx` dipindahkan dan dinamai ulang menjadi `website-content/contact-message-form.tsx`; export komponen disederhanakan menjadi `ContactMessageForm`. Route `/contact` diperbarui.
  - `policy-status-page.tsx` dipindahkan ke `website-content/policy-status-page.tsx`; route `/privacy`, `/terms`, dan `/refund` diperbarui.
  - `trip-taxonomy.ts` dipindahkan ke `catalog/trip-taxonomy.ts`; dua model yang ditemukan memakai tipe tersebut (`destinations/destination-model.ts` dan `packages/package-model.ts`) diperbarui ke lokasi baru.
- Pedoman `src/modules/README.md` diperbarui: `website-content` kini secara eksplisit memiliki halaman publik, formulir kontak, dan kebijakan; `catalog` memiliki taxonomy tipe/pengalaman Trip. Tidak dibuat folder tambahan hanya untuk tiga file tersebut.
- Perubahan dilakukan sebagai pemindahan/penamaan dan pembaruan import; isi alur formulir, kebijakan, taxonomy, dan route tidak sengaja diubah.
- **Status validasi:** tree branch menunjukkan ketiga file berada pada lokasi baru dan tidak ada lagi path di `src/modules/travel/`. Referensi langsung yang ditemukan pada route publik dan dua model telah diperbarui. Build, lint, typecheck, test, serta CI exact-head belum dijalankan; pemeriksaan sisa referensi lintas seluruh workspace masih perlu dilanjutkan.

### 9.589 — Audit folder audit dan konsistensi alias frontend

- `apps/frontend/src/modules/audit/audit-log-view.tsx` merupakan satu tampilan baca-saja untuk Audit Log. Komponen ini memuat pencarian/filter, pagination, dan detail event; tidak memiliki tanggung jawab autentikasi atau pengelolaan akun.
- Folder `audit/` dipertahankan sebagai domain keamanan/audit tersendiri. Jumlah satu file bukan alasan yang cukup untuk memindahkannya ke `identity/`; penggabungan justru akan mencampur riwayat tindakan immutable dengan alur identitas dan akses.
- `apps/frontend/tsconfig.json` masih mendefinisikan dua alias yang menunjuk lokasi fisik sama: `@/features/*` dan `@/*` (yang juga menjadi dasar `@/modules/*`). Ini membuat dua gaya import tersedia untuk domain yang sama. Arah standar yang disarankan adalah `@/modules/*`, tetapi alias lama belum dihapus karena inventaris lengkap pemakai lintas source, testing, dan konfigurasi belum terverifikasi pada branch ini.
- Daftar file domain memperlihatkan pengulangan prefix pada banyak nama di `destinations/`, `packages/`, `team/`, dan `finance/`. Sebagian nama masih membedakan tanggung jawab nyata (misalnya `destination-model`, `destination-provider`, `destination-repository`, dan `destination-management-repository`); jangan menghapus prefix atau menyatukan repository hanya berdasarkan kemiripan nama. Perlu pemetaan import, export, dan fungsi setiap file sebelum rename.
- **Status:** keputusan awal untuk mempertahankan `audit/` selesai; alias dan nama file domain masih dalam tahap inventaris. Pencarian kode GitHub tidak menghasilkan hasil yang dapat dipakai untuk membuktikan seluruh referensi pada branch aktif, sehingga tidak ada rename alias atau file domain yang dilakukan dalam tahap ini. Build, lint, typecheck, test, dan CI exact-head belum dijalankan.

### 9.590 — Pemeriksaan nama repository/provider dan batas model CMS

- Pemeriksaan isi file memperjelas bahwa nama berawalan domain di `destinations/` dan `packages/` belum seluruhnya redundan:
  - `destination-provider.ts` dan `package-provider.ts` adalah accessor kecil menuju `getDataRepositories()`; keduanya serupa secara pola, tetapi mengembalikan repository domain yang berbeda dan tidak boleh digabung menjadi satu file hanya karena bentuk kodenya sama.
  - `destination-repository.ts` mendefinisikan kontrak baca publik; `destination-management-repository.ts` mendefinisikan kontrak pengelolaan CMS. Keduanya berbeda tanggung jawab.
  - `package-repository.ts` saat ini hanya alias tipe untuk `PublicTravelProductRepository`. Ini kandidat file wrapper yang mungkin bisa dihapus setelah semua import dan pemakaian tipe diperiksa; belum dihapus.
  - `destination-cms-model.ts` memakai `CmsPublicationStatus` yang didefinisikan di `package-cms-model.ts`. Ini menunjukkan ketergantungan lintas domain untuk tipe status publikasi bersama. Kepemilikan tipe perlu ditinjau sebelum memindahkan/menamai ulang model; jangan menjadikan domain Packages sebagai pemilik status bersama tanpa alasan domain yang jelas.
- Kesimpulan sementara: jangan melakukan penggantian massal prefix `destination-` / `package-` atau menggabungkan file provider/repository hanya untuk mengurangi jumlah karakter. Perluas audit ke semua import dan kontrak pemakai sebelum menghapus wrapper atau memindahkan tipe bersama.
- **Status:** peran delapan file terkait telah diperiksa; belum ada perubahan kode. Audit alias masih terbuka karena pencarian kode yang tersedia tidak memberi hasil branch-specific yang dapat diandalkan. Build, lint, typecheck, test, dan CI exact-head belum dijalankan.

### 9.591 — Audit penamaan Team dan Finance frontend

- Folder `team/` memuat dua kelompok yang perlu dibedakan: pengelolaan direktori tim di CMS (`cms-team-directory-manager.tsx`) dan komponen/pratinjau direktori publik. Nama `team-directory` dan `team-directory-preview` menggambarkan tampilan publik, sedangkan `cms-team-directory-manager` menggambarkan pengelolaan; jangan disatukan atau diganti menjadi nama generik.
- `team-model.ts` dan `demo-team-profiles.ts` saat ini berisi tipe serta data profil demo/ilustratif, bukan model HR atau penugasan kru operasional. Isi `cms-team-directory-manager.tsx` menegaskan batasnya: direktori ini editorial dan tidak mewakili akun kru, availability, atau penugasan. Nama folder `team/` masih tepat untuk domain direktori; nama model dapat ditinjau lagi jika inventaris pemakai lengkap menunjukkan bahwa tipe demo tidak lagi menjadi kontrak aktif.
- `team-provider.ts` merupakan accessor repository; `team-repository.ts` mendefinisikan kontrak baca; `mock-team-repository.ts` adalah implementasi mock. Ketiganya punya peran berbeda sehingga tidak digabung hanya karena file kecil. Namun, `team-repository.ts` masih mengimpor tipe melalui alias `@/features/team/*`, sama seperti file demo; ini memperkuat kebutuhan standardisasi alias setelah inventaris referensi branch lengkap tersedia.
- Empat file utama di `finance/` memiliki batas yang cukup jelas: `finance-workspace-view.tsx` mengatur komposisi dan akses; `finance-overview-view.tsx` menampilkan ringkasan; `finance-reports-view.tsx` menangani laporan dan ekspor; `expense-management-view.tsx` mengelola Expense dan kategori. Prefix `finance-` pada overview/reports/workspace tidak seluruhnya redundan karena nama file dibaca lintas folder dan membedakan jenis tampilan. `expense-management-view` juga tepat karena tanggung jawabnya lebih luas dari sekadar daftar Expense.
- `package-repository.ts` tetap menjadi kandidat wrapper yang tidak menambah perilaku (alias tipe saja), tetapi belum dihapus: seluruh referensi pada branch aktif belum dapat dibuktikan dengan pencarian kode yang tersedia. Tidak ada penghapusan atau rename berdasarkan dugaan.
- **Status:** audit isi file Team dan Finance selesai untuk sampel file di atas; keputusan sementara adalah mempertahankan struktur folder dan nama file utama. Pembersihan alias `@/features/*` dan penghapusan wrapper package repository masih tertunda sampai tersedia inventaris referensi branch-specific yang lengkap. Tidak ada perubahan implementasi. Build, lint, typecheck, test, dan CI exact-head belum dijalankan.

### 9.592 — Audit adapter API dan batas folder Operations

- File `api.ts` pada `destinations/`, `packages/`, `team/`, dan `website-content/` merupakan adapter API per domain, bukan file duplikat. Nama `api.ts` dapat dipertahankan karena konteks folder sudah menentukan domain; mengubah semuanya menjadi nama panjang hanya menambah redundansi.
- `data-provider.ts` menjadi satu titik pemilihan adapter API atau mock. Provider per domain tetap accessor tipis ke registry tersebut; belum ada alasan untuk memecah registry atau menggabungkan adapter yang memetakan kontrak backend berbeda.
- Terlihat ketergantungan lintas domain yang lebih konkret: adapter Packages dan Website Content mengimpor `BackendContractUnavailableError` dari `destinations/destination-repository.ts`. Error tersebut bukan tanggung jawab domain Destinations. Ini kandidat perapian kepemilikan tipe/error bersama, tetapi pemindahan ditunda sampai semua pemakai dan pengujian dapat diinventarisasi agar tidak membuat folder bersama yang tidak perlu.
- Folder `operations/` memiliki subfolder Crew Roster, Departure Manifest, dan Participant Permits. Pemisahan ini mencerminkan area kerja operasional yang berbeda dan beberapa di antaranya terdiri dari beberapa file; subfolder Permits yang saat ini hanya berisi satu workspace tetap layak dipertahankan karena batas domainnya jelas.
- `crew-roster-data.ts` memuat helper pagination dan tipe pilihan CrewProfile yang hanya dipakai panel Crew Roster; lokasinya sudah sesuai dan tidak perlu dipindah ke utilitas umum tanpa pemakai lintas domain.
- **Status:** audit adapter dan batas folder Operations selesai untuk file yang diperiksa. Tidak ada rename atau perubahan implementasi. Inventaris seluruh import pada branch masih belum lengkap, sehingga standardisasi alias `@/features/*` ke `@/modules/*`, penghapusan wrapper `package-repository.ts`, dan pemindahan error bersama belum dilakukan. Build, lint, typecheck, test, dan CI exact-head belum dijalankan.

### 9.593 — Penutupan audit struktur dan penamaan frontend

Pemeriksaan lanjutan atas kontrak repository, model CMS, adapter API/mock, provider, dan pohon file frontend menghasilkan keputusan berikut:

- `PackageRepository` saat ini hanya alias ke `PublicTravelProductRepository`. Namun alias tersebut dipakai oleh `ApiPackageRepository`, `MockPackageRepository`, dan registry `DataRepositories`. Penghapusan memerlukan perubahan kontrak registry dan kedua adapter sekaligus; manfaatnya hanya menghilangkan satu nama domain untuk kontrak publik. Karena nama `PackageRepository` memberi konteks domain pada registry, alias dipertahankan.
- `DestinationRepository` dan `DestinationManagementRepository` sengaja terpisah karena kontrak baca publik berbeda dari operasi pengelolaan CMS. Adapter API/mock dapat mengimplementasikan keduanya, tetapi kontraknya tidak digabung.
- `CmsPublicationStatus` saat ini didefinisikan dalam model CMS Packages dan dipakai oleh model CMS Destinations. Ini kepemilikan lintas domain yang kurang ideal. Belum dipindah karena belum ada modul CMS bersama yang sudah menjadi pemilik alami; membuat folder baru hanya untuk satu union type akan menambah struktur tanpa manfaat yang cukup. Catat sebagai utang desain yang ditunda, bukan perubahan otomatis.
- `BackendContractUnavailableError` didefinisikan pada repository Destinations tetapi dipakai oleh adapter Packages dan Website Content. Penempatan pada domain Destinations tidak ideal. Pemindahan ke `lib/api` merupakan opsi paling sederhana, tetapi tidak dilakukan pada audit ini karena pencarian referensi branch-wide tidak dapat memberikan hasil yang dapat dipercaya. Tidak akan ada penghapusan/rename berdasarkan inventaris yang tidak lengkap.
- Adapter API dan mock tetap berada di folder domain masing-masing. File provider tipis tidak dihapus: provider merupakan pintu masuk domain yang digunakan pemanggil, sedangkan registry memilih implementasi konkret.
- Tidak ditemukan alasan yang cukup untuk menggabungkan folder Team, Finance, Destinations, Packages, Website Content, atau subfolder Operations. Nama file yang mengulang domain hanya dipertahankan bila memperjelas tanggung jawab file atau ketika nama singkat akan menjadi ambigu.
- Pemeriksaan pohon repository memastikan hanya ada satu tracker implementasi, yaitu `docs/implementation/ImplementationProgress.md`, serta tidak ada lagi jalur `apps/api/` atau `apps/web/` pada tree commit yang diperiksa.
- Alias `@/features/*` masih menjadi alias kompatibilitas menuju `src/modules/*`; konfigurasi `@/*` juga tetap diperlukan untuk `src/*`. Migrasi seluruh import `@/features/*` belum dapat dinyatakan aman tanpa inventaris lengkap semua file pada head branch. Alias lama tidak dihapus.

**Kesimpulan audit:** tahap audit penamaan dan struktur frontend selesai untuk ruang lingkup yang dapat diverifikasi. Tidak ada pemindahan atau rename tambahan yang terbukti memberi manfaat bersih tanpa risiko kontrak. Empat item yang belum dimigrasikan (alias import, error bersama, kepemilikan publication status, dan wrapper PackageRepository) sengaja dicatat sebagai pekerjaan tertunda karena memerlukan inventaris atau keputusan arsitektur tambahan; tidak dinyatakan selesai secara palsu. Build, lint, typecheck, test, dan CI tetap belum dijalankan dalam sesi audit ini.

### 9.594 — Audit struktur backend, database, dan dokumentasi

- Struktur backend pada head audit memiliki pembagian yang konsisten: `commands/` berisi entry point tugas operasional terpisah; `common/` berisi komponen lintas modul; `modules/` memuat domain aplikasi; dan `security/` memuat kebijakan HTTP lintas aplikasi. Keempat folder tidak digabung hanya berdasarkan jumlah file.
- `security/origin-policy.ts` dipakai langsung oleh bootstrap HTTP pada `main.ts`, bukan hanya oleh Identity Access. Lokasinya di tingkat aplikasi lebih tepat daripada memindahkannya ke `modules/identity-access/security/`. Test terkait juga berada di `testing/unit/security/`, sehingga pemisahan mengikuti batas tanggung jawab.
- `app.module.ts` merupakan composition root yang mendaftarkan modul-modul Nest. Daftar import yang panjang adalah konsekuensi registrasi modul, bukan duplikasi tanggung jawab; tidak dipindah atau dipecah menjadi folder tambahan.
- Empat command backend memiliki fungsi operasional berbeda (backup runtime, import rekonsiliasi Finance, bootstrap Owner pertama, dan backfill permit). Folder `commands/` dipertahankan; nama command tidak digeneralisasi menjadi utilitas.
- Package database sudah memisahkan Prisma schema/migrations, SQL preflight, SQL behavior tests, serta wrapper runtime TypeScript pada `src/`. `src/index.ts` menjadi export publik package; `database.module.ts`, `prisma.service.ts`, dan `runtime-maintenance-state.ts` memiliki peran berbeda. Tidak ada alasan untuk memecah `src/` menjadi subfolder baru yang hanya berisi satu file.
- Direktori migration tidak dirapikan dengan menggabungkan atau menghapus migration historis. Migration merupakan urutan perubahan database yang harus tetap dapat diterapkan dari awal; koreksi schema berikutnya harus berupa migration forward-only. Nama migration lama yang memuat istilah kebijakan alamat terdaftar tetap merupakan riwayat, bukan bukti bahwa istilah tersebut harus dipertahankan pada kontrak aktif.
- Tiga folder Prisma `migrations/`, `preflight/`, dan `tests/` dipertahankan karena lifecycle dan cara eksekusinya berbeda. Fixture rekonsiliasi berada di `tests/fixtures/`, dekat dengan test yang memakainya.
- Struktur docs berisi sepuluh dokumen induk pada folder topik masing-masing, satu-satunya tracker `docs/implementation/ImplementationProgress.md`, dan satu dokumen pendukung SiteConfiguration di `proposals/`. `docs/README.md` secara eksplisit menyatakan dokumen proposal bukan dokumen induk dan bukan sumber status; tidak perlu dipindahkan atau digabung.
- Folder `common/config/rush/` dan tiga script root saat ini memiliki cakupan kecil tetapi spesifik. Tidak ada dasar yang cukup untuk membuat hierarki tambahan atau memindahkan script ke package tertentu hanya demi menyamakan jumlah file.
- **Status:** audit struktur tingkat atas backend, database, dan dokumentasi selesai untuk pohon dan file yang diperiksa. Tidak ada rename atau perpindahan kode yang terbukti memberi manfaat bersih. Audit ini tidak mengubah implementasi maupun kontrak bisnis. Build, lint, typecheck, test, migrasi database, dan CI exact-head belum dijalankan pada tahap ini.

### 9.595 — Audit batas modul backend dan temuan referensi modul Participant Permit

- Folder domain backend yang diperiksa memiliki batas yang cukup jelas. `booking/` memuat lifecycle Booking/Participant; `catalog/` memuat Destination, TravelProduct, pricing, dan itinerary; `cms/` memuat Page, SiteConfiguration, dan Team Profile editorial; `identity-access/` memisahkan auth, authorization, security, dan audit; `operations/` memisahkan Crew Profiles, Crew Roster, dan Departure Manifest.
- Subfolder `dto/` pada Catalog, CMS, Media, dan Payment dipertahankan karena masing-masing memiliki beberapa DTO. Subfolder `security/` pada Booking dan Identity Access juga memiliki pemilik domain yang jelas. Tidak perlu memindahkan file hanya agar seluruh modul memiliki bentuk folder yang seragam.
- Folder `refund/` yang hanya berisi `calculation.ts` dan `source-allocation.ts` tetap dipertahankan. Kedua file merupakan aturan perhitungan dan atribusi sumber refund yang dipakai oleh layanan Payment; pemisahan ini memberi batas logika domain yang jelas dan menghindari pencampuran algoritme murni ke dalam service transaksi.
- `ParticipantPermitModule` dipisahkan dari `BookingModule` sebagai module Nest tersendiri, tetapi file `apps/backend/src/modules/booking/participant-permit.module.ts` mengimpor `./module.js`. Pada tree branch yang diperiksa tidak ada file `apps/backend/src/modules/booking/module.ts`; file yang tersedia adalah `booking.module.ts`. Ini merupakan referensi modul yang tidak cocok dengan nama file aktual dan berpotensi menggagalkan resolusi TypeScript/build. Temuan dicatat untuk koreksi terarah; tidak diubah dalam audit penamaan/struktur ini agar perubahan implementasi tidak tercampur tanpa verifikasi build.
- Lokasi `participant-permit.module.ts` di bawah `booking/` masih masuk akal karena permit melekat pada peserta Booking, walaupun module-nya diregistrasikan terpisah pada composition root. Tidak perlu memindahkan domain hanya karena ada submodule tersendiri.
- Script root memiliki tujuan terpisah: menyiapkan konfigurasi lokal, mengunci pemakaian database khusus test PostgreSQL, dan provisioning role worker Finance Export. Tidak ada duplikasi yang layak dikonsolidasikan.
- **Status:** audit batas modul dan struktur subfolder selesai untuk kelompok yang diperiksa. Satu temuan referensi import Participant Permit perlu dikoreksi dan diverifikasi melalui typecheck/build; belum ada perubahan kode. Tidak ada test atau CI dijalankan pada tahap ini.

### 9.596 — Koreksi referensi modul Participant Permit

- Verifikasi dependency menunjukkan ParticipantPermitService memakai ParticipantPiiEncryptionService, yang disediakan dan diekspor oleh BookingModule. Karena itu, ParticipantPermitModule memang perlu mengimpor BookingModule; dependency tersebut bukan import yang dapat dihapus.
- Referensi sebelumnya ./module.js tidak memiliki pasangan file TypeScript. Nama file yang benar adalah ./booking.module.js. Import diperbaiki tanpa memindahkan modul, mengubah provider, atau mengubah perilaku domain.
- ParticipantPermitModule sudah didaftarkan pada AppModule; tidak ditemukan kebutuhan untuk menambah registrasi lain. BookingModule tidak mengimpor kembali ParticipantPermitModule, sehingga koreksi ini tidak memperkenalkan siklus module.
- **Status:** kesalahan path import yang teridentifikasi telah diperbaiki. Pemeriksaan ini bersifat struktural melalui file dan tree branch; build, typecheck, lint, test, serta CI exact-head belum dijalankan. Audit tidak dinyatakan tervalidasi runtime sebelum pemeriksaan tersebut berhasil.

### 9.597 — Koreksi referensi Finance Overview pada System Backup

- RuntimeWorkloadCoordinator yang didaftarkan oleh SystemBackupModule menggunakan FinanceReportExportWorker, FinanceExportDatabaseConnections, dan FinanceExportArtifactStorage. Ketiganya disediakan dan diekspor oleh FinanceOverviewModule; integrasi tersebut diperlukan untuk menghentikan worker dan menginvalidasi artefak ekspor saat maintenance/restore.
- SystemBackupModule sebelumnya mengimpor FinanceOverviewModule dari ../finance-overview/module.js, tetapi file tersebut tidak ada. File aktual bernama finance-overview.module.ts. Referensi diperbaiki ke ../finance-overview/finance-overview.module.js tanpa menghapus integrasi worker atau mengubah lifecycle backup/restore.
- **Status:** kesalahan path import kedua yang ditemukan pada pemeriksaan module Nest telah diperbaiki. Build, typecheck, lint, test, dan CI exact-head belum dijalankan; hasil runtime tetap menunggu validasi tersebut.

### 9.598 — Penutupan audit penamaan, struktur, dan komposisi module backend

- Pemeriksaan komposisi mencakup seluruh 23 file `*.module.ts` pada `apps/backend/src/`, termasuk composition root `app.module.ts`. Dua referensi import relatif yang tidak memiliki pasangan file ditemukan dan telah dikoreksi pada §9.596–§9.597: BookingModule untuk Participant Permit dan FinanceOverviewModule untuk System Backup.
- Dependency kedua module diverifikasi terhadap pemilik provider: ParticipantPermitModule memerlukan provider enkripsi yang diekspor BookingModule; RuntimeWorkloadCoordinator memerlukan worker, koneksi database, dan penyimpanan artefak yang diekspor FinanceOverviewModule. Kedua dependency dipertahankan, hanya path file yang dibetulkan.
- Tidak ditemukan alasan untuk membuat folder module tambahan, memindahkan domain, atau menyeragamkan struktur folder secara mekanis. Batas domain, `commands/`, `common/`, `modules/`, `security/`, struktur database, dan satu tracker implementasi dipertahankan sebagaimana keputusan audit sebelumnya.
- Empat item frontend yang tercatat pada §9.593 tetap menjadi keputusan tertunda yang disengaja, bukan temuan yang diabaikan: inventaris lengkap alias `@/features/*`, pemindahan `BackendContractUnavailableError`, kepemilikan bersama `CmsPublicationStatus`, dan evaluasi wrapper `PackageRepository`. Tidak ada rename/pemindahan berisiko berdasarkan pencarian branch yang tidak lengkap atau hanya mengandalkan indeks default branch.
- **Status audit struktur/penamaan:** selesai untuk ruang lingkup audit yang disepakati dan dapat diverifikasi dari branch. Dua kesalahan path module yang ditemukan telah diperbaiki. **Status validasi kode:** belum tervalidasi runtime; build, lint, typecheck, test, serta CI exact-head harus lulus sebelum perbaikan dianggap teruji. Tidak ada perubahan fitur atau keputusan bisnis.

### 9.599 — Pemindahan error kontrak backend ke area API bersama

- `BackendContractUnavailableError` sebelumnya didefinisikan di `destinations/destination-repository.ts`, tetapi digunakan oleh adapter Destinations, Packages, dan Website Content. Error ini menjelaskan ketiadaan kontrak backend, bukan aturan domain Destinations.
- Definisi dipindahkan ke `lib/api/errors.ts`. Adapter Destinations, Packages, dan Website Content kini mengimpor error dari lokasi API bersama. `destination-repository.ts` kembali hanya memuat kontrak repository baca publik.
- Tidak ada perubahan pesan error, nama class, alur exception, maupun perilaku adapter.

### 9.600 — Pemindahan status publikasi CMS ke tipe bersama frontend

- `CmsPublicationStatus` (`DRAFT | PUBLISHED`) dipakai oleh model CMS Packages dan Destinations; kepemilikan sebelumnya di `package-cms-model.ts` menciptakan ketergantungan lintas domain yang tidak tepat.
- Tipe bersama dipindahkan ke `apps/frontend/src/lib/cms.ts`, tanpa membuat folder CMS baru atau mengubah nilai/status publikasi. Kedua model domain mengimpor tipe dari lokasi bersama.
- `PackageRepository` dipertahankan sebagai alias kontrak publik yang memberi konteks domain pada registry. Penghapusan wrapper belum dibenarkan tanpa inventaris referensi branch-wide yang lengkap. Alias path `@/features/*` juga dipertahankan sementara karena belum ada inventaris lengkap yang dapat dibuktikan untuk seluruh head branch; konfigurasi alias kompatibilitas tidak dihapus.
- **Status:** dua masalah kepemilikan lintas domain telah dirapikan. Migrasi alias dan penghapusan wrapper tidak dipaksakan tanpa bukti pemakaian lengkap. Build, lint, typecheck, test, dan CI exact-head belum dijalankan.

### 9.601 — Penutupan cleanup struktur frontend dan backend

- Inventaris pohon pada head audit mencatat 265 file TypeScript/TSX backend source, 153 file backend test, 151 file TypeScript/TSX frontend source, dan 5 file frontend test. Test tetap terpisah dari `src/`.
- Pemeriksaan komposisi module backend mencakup 23 file `*.module.ts`; dua import module yang tidak cocok dengan nama file telah diperbaiki pada §9.596–§9.597.
- Dua ketergantungan lintas domain frontend yang telah teridentifikasi kini memiliki pemilik netral: `BackendContractUnavailableError` berada di `lib/api/errors.ts`, sedangkan `CmsPublicationStatus` berada di `lib/cms.ts`. Import model/adapter yang terlibat telah diperbarui; kontrak dan perilaku runtime tidak diubah.
- `PackageRepository` tetap dipertahankan sebagai alias tipe domain yang digunakan registry dan adapter. Penghapusannya hanya mengurangi satu nama domain tanpa menghilangkan perilaku, sehingga tidak memberikan manfaat yang cukup untuk membenarkan perubahan kontrak registry. `@/features/*` juga tetap menjadi alias kompatibilitas menuju `src/modules/*`; alias ini tidak menunjuk folder `features/` fisik dan tidak mengubah lokasi file. Migrasi massal tidak dilakukan karena inventaris import branch-wide yang dapat dibuktikan belum tersedia. Jangan menghapus alias tersebut sebelum migrasi lengkap diverifikasi.
- Tidak ada file/folder baru yang dibuat untuk membungkus satu domain; dua file helper bersama ditempatkan pada `lib/` dan `lib/api/` yang sudah ada. Tidak ada fitur, endpoint, aturan bisnis, atau migration database yang diubah.
- **Status audit struktur dan cleanup yang dapat dibuktikan:** selesai. Sisa alias kompatibilitas dan wrapper repository merupakan keputusan retensi yang disengaja, bukan file/folder yang tertinggal atau kesalahan resolusi yang telah terbukti. **Status validasi runtime:** masih menunggu build, typecheck, lint, seluruh test, serta CI pada exact head terbaru.

### 9.602 — Penyiapan validasi teknis melalui GitHub Actions

- Workflow CI diperluas agar berjalan pada pull request menuju `main`, push ke `main`, push ke branch remediasi `remediation/audit-findings-2026-12-20`, dan pemicu manual `workflow_dispatch`. Dengan demikian, validasi branch dapat dijalankan tanpa mengubah `main` atau mengubah status Draft PR #177.
- Setelah instalasi dependency, CI menjalankan `rush check` untuk memeriksa konfigurasi/repository Rush. Setelah seluruh lint, build, PostgreSQL/schema assertions, browser E2E, backup/restore, typecheck, dan full Rush tests, CI juga menjalankan `rush format:check`.
- PostgreSQL CI tetap memakai service PostgreSQL 18.7 yang disposable di runner; tidak menggunakan database lokal atau database klien.
- **Status:** perubahan workflow telah didorong ke branch. Belum ada klaim validasi lulus; hasil harus diperiksa pada exact commit head terbaru setelah workflow terpicu. PR #177 harus tetap Open + Draft dan tidak di-merge.

### 9.603 — Koreksi import Finance Report dan hasil CI pertama setelah aktivasi branch trigger

- CI workflow kini berhasil terpicu pada push branch remediasi, tanpa mengubah `main` atau status Draft PR #177. Run pertama pada head `fbb40b5b015b0deeedb22b03e997b5f088c1c9cb` gagal pada tahap build backend setelah 61 step awal berhasil, termasuk install Rush, `rush check`, Prisma validation/generation, migrasi PostgreSQL 18.7, seluruh SQL assertions/preflight, dan lint semua project.
- Build mengungkap import yang belum mengikuti rename file Finance Overview: `finance-report.service.ts` masih mengimpor `./service.js`, sedangkan file aktual adalah `finance-overview.service.ts`. Import diperbaiki ke nama file aktual tanpa mengubah perilaku service.
- Langkah build web, browser E2E, backup/restore, typecheck, full Rush tests, dan format check terlewati karena workflow berhenti pada kegagalan build backend. Belum ada hasil validasi hijau.
- Audit pohon pada head `fbb40b5b015b0deeedb22b03e997b5f088c1c9cb` mencatat 1.125 tree entries, 809 file, 596 file source JS/TS; tidak ditemukan folder lama `apps/api/`, `apps/web/`, folder fisik `apps/frontend/src/features/`, test yang tertinggal di dalam `src/`, atau file generik `module.ts`, `controller.ts`, `service.ts`, dan `dto.ts` pada backend source. Ditemukan 23 file Nest module, 153 backend test, dan 5 frontend test pada lokasi testing.
- Audit import menyeluruh tetap dilanjutkan setelah build menemukan satu path yang terlewat. Alias kompatibilitas `@/features/*` masih dipertahankan menuju `src/modules/*`; ini bukan folder fisik dan tidak dinyatakan telah dimigrasikan ke `@/modules/*`.
- **Status:** satu kesalahan import konkret telah diperbaiki di branch. CI harus dijalankan ulang pada head baru. Belum boleh fetch/pull lokal sebagai dasar menyatakan validasi selesai sampai seluruh job wajib lulus pada exact head.

### 9.604 — Perbaikan import taxonomy setelah build frontend CI

- CI run `52278740390` pada head `ea3fbb81ea949457032441e4a275eedbb4384d95` berhasil melewati lint seluruh Rush projects, build database + backend, dan compile awal frontend. Build frontend gagal saat pemeriksaan tipe karena `apps/frontend/src/modules/packages/package-category-catalog.tsx` masih mengimpor `@/features/travel/trip-taxonomy`, sementara taxonomy sudah dipindahkan ke `src/modules/catalog/trip-taxonomy.ts`.
- Import diperbarui ke path kanonis `@/modules/catalog/trip-taxonomy`. Perubahan ini hanya memperbaiki resolusi modul; tidak mengubah perilaku domain.
- Run tersebut belum mencapai E2E, backup/restore, typecheck seluruh Rush projects, seluruh test Rush, dan format check karena frontend build berhenti lebih dahulu.
- Temuan ini membuktikan audit import sebelumnya belum menyeluruh. Pemeriksaan harus dilanjutkan dengan CI dan penelusuran referensi path lama; jangan menyimpulkan seluruh import sudah selesai hanya dari pemeriksaan nama/folder.
- **Status:** menunggu CI ulang pada commit terbaru.

### 9.605 — Koreksi import taxonomy kedua yang terlewat oleh audit

- CI run `52289834107` pada head `9a66b86aa8ad2f50cf16a3789542a68fb183862c` kembali gagal pada build frontend setelah lint, migrasi, schema assertions, dan seluruh PostgreSQL behavior assertions berhasil.
- Error aktual bukan lagi `package-category-catalog.tsx` yang sudah diperbaiki pada §9.604, melainkan `apps/frontend/src/modules/packages/package-detail-view-model.ts` yang masih mengimpor `@/features/travel/trip-taxonomy`. Import diperbarui ke `@/modules/catalog/trip-taxonomy`.
- Log PostgreSQL juga mencatat penolakan `Reconciliation exceeds net canonical source amount` dari guard saat assertion konkurensi M3C. Step assertion terkait berstatus SUCCESS; catatan log ini adalah penolakan yang diuji, bukan kegagalan step.
- Dua import lama untuk taxonomy menunjukkan bahwa pencarian satu file berdasarkan error CI tidak cukup. Audit lanjutan harus memindai seluruh source frontend pada branch untuk import ke path lama, lalu membedakan alias kompatibilitas `@/features/*` yang memang masih valid dari path yang sudah tidak memiliki target. Jangan menghapus alias kompatibilitas secara massal.
- Build web, E2E, backup/restore, typecheck penuh, test suite, dan format check belum dijalankan pada run ini karena build frontend gagal. Validasi exact-head tetap wajib setelah koreksi.

### 9.606 — Koreksi path aplikasi pada browser E2E setelah rename frontend

- CI run `52290677060` pada head `7d3459921dc891079d03a56e2c7be7d56b96b4b7` berhasil melewati instalasi dependency, validasi Rush/Prisma, migrasi PostgreSQL 18.7, seluruh schema/behavior assertions, lint seluruh project, serta build backend dan frontend. Run gagal pada browser E2E Owner/backup/restore/CrewRoster/Manifest/Permit.
- Log menunjukkan script `.github/scripts/test-operations-browser.mjs` masih menetapkan `webRoot` ke `apps/web`. Folder tersebut sudah diganti menjadi `apps/frontend`; karena working directory tidak ada, child process Next.js gagal dibuat dengan `spawn ... node ENOENT`. Script kini memakai `apps/frontend`, termasuk root yang sama untuk artefak `.next` hasil build Rush.
- Pemeriksaan tambahan terhadap `.github/scripts/test-backup-restore.sh`, `scripts/setup-local-env.ps1`, dan `docker-compose.yml` tidak menemukan referensi `apps/web` atau `apps/api`.
- Pesan PostgreSQL `Reconciliation exceeds net canonical source amount` pada log berasal dari assertion konkurensi M3C yang sengaja menguji penolakan over-allocation; step assertion tersebut SUCCESS dan bukan penyebab workflow gagal.
- Setelah koreksi, CI harus mengulang browser E2E dan melanjutkan trusted Finance importer, backup/restore runtime, typecheck semua project, seluruh test, serta format check. Belum ada klaim CI hijau.

### 9.607 — Koreksi import test HTTP CSRF setelah konsolidasi nama file modul

- Audit statis Claude pada head lama `7d345992` menunjukkan test `admin-mutation-csrf.http.integration.spec.ts` masih mengimpor 10 simbol melalui 10 path generik `controller.js`/`service.js` yang sudah tidak ada setelah file modul diberi nama eksplisit. Pada head branch terbaru `6288cba`, verifikasi langsung mengonfirmasi seluruh 10 import tersebut memang masih stale; file target aktual memakai nama `*.controller.ts` dan `*.service.ts` untuk Expense, FinanceAdjustment, PaymentExceptions, CrewProfiles, dan CrewRoster.
- Seluruh 10 import diperbarui ke path file kanonis tanpa mengubah assertion. Test ini mencakup 13 mutasi cookie-authenticated dan memverifikasi penolakan tanpa/CSRF invalid serta penerimaan token terikat sesi yang valid; karena itu kegagalan import akan menghilangkan validasi keamanan penting dari test suite.
- Path E2E `apps/web` yang juga dilaporkan Claude telah lebih dahulu diperbaiki pada §9.606 dan dikonfirmasi memakai `apps/frontend` pada head terbaru.
- **Status:** koreksi import test sudah didorong. Wajib dibuktikan melalui full Rush test dan seluruh CI pada exact head baru; belum mengklaim test/CI lulus.

### 9.608 — Perbaikan tujuh import test integrasi Completion dan Finance Overview

- CI run `52291730970` pada HEAD `94a20ed` berhasil melewati seluruh tahap sebelumnya, tetapi gagal pada `Typecheck all Rush projects`. Log CI mengonfirmasi tepat tujuh `TS2307` pada empat file test integrasi: empat import Completion (CrewProfiles, CrewRoster, Expense, FinanceAdjustment) dan tiga import Finance Overview.
- Seluruh import diarahkan ke nama service aktual setelah rename: `crew-profiles.service.js`, `crew-roster.service.js`, `expense.service.js`, `finance-adjustment.service.js`, dan `finance-overview.service.js`. Assertion dan skenario test tidak diubah.
- Dua temuan sebelumnya telah ditangani pada commit terdahulu: E2E `apps/web` → `apps/frontend` (§9.606) dan import HTTP CSRF (§9.607). Perbaikan ini mencakup empat file test integrasi tambahan yang belum tersentuh.
- **Status:** koreksi import selesai didorong; wajib validasi typecheck dan test integrasi lewat CI pada HEAD baru. Belum menyatakan lulus.
- **Scope V1:** booking manual/pembayaran offline dan promo/diskon tidak termasuk keputusan produk V1; kedua usulan audit tersebut tidak menjadi backlog implementasi.

### 9.609 — Penetapan konfigurasi Prettier repository

- CI #5348 pada exact head `fc3d8a7a7f4521cd7ca326a74ead1a86da799830` berhasil pada 71 tahapan utama dan gagal hanya pada pemeriksaan format yang melaporkan 533 file.
- Pemeriksaan memakai default Prettier tanpa konfigurasi repository, sedangkan kode TypeScript yang ada konsisten menggunakan single quotes. Tambahkan konfigurasi eksplisit agar format check mengikuti konvensi kode yang sudah digunakan, bukan mengubah gaya seluruh repository secara massal.
- Konfigurasi awal menetapkan `singleQuote: true` dan `printWidth: 100`; hasil CI exact-head berikutnya menjadi verifikasi apakah pengaturan ini cukup atau perlu penyesuaian terukur.
- Tidak ada perubahan pada logika aplikasi, database, atau kebijakan produk.

### 9.610 — Penertiban cakupan pemeriksaan Prettier

- Audit menunjukkan command Rush `format:check` dan `format:write` menjalankan Prettier terhadap seluruh direktori repository (`--check .` / `--write .`) tanpa file ignore khusus. Folder `rush-logs/` yang dihasilkan saat menjalankan Rush ikut terbaca oleh pemeriksaan lokal meskipun tidak terlacak Git; ini dapat memperbesar jumlah file bermasalah dan mencampurkan artefak runtime dengan source.
- Ditambahkan `.prettierignore` untuk mengecualikan Rush logs, output build/cache, direktori generated, `common/temp/`, dan lockfile Rush yang dikelola tooling. Cakupan source dan dokumentasi yang memang berada di repository tetap diperiksa.
- Konfigurasi root Prettier kini menyatakan eksplisit `singleQuote: true`, `trailingComma: all`, `printWidth: 100`, dan `semi: true`, sehingga konsisten dengan konfigurasi frontend yang sudah ada dan default yang sebelumnya tersirat.
- Command Rush `format:check` dan `format:write` kini sama-sama memakai `--ignore-path .prettierignore`. Tidak dilakukan format massal terhadap file source/dokumen; perubahan gaya yang luas tetap memerlukan batch terpisah setelah hasil check baru diketahui.
- **Status validasi:** konfigurasi dan cakupan telah diperbarui pada branch. Jumlah file yang masih tidak sesuai format dan hasil exact-head CI belum diketahui; jalankan ulang `rush format:check` setelah sinkronisasi lokal. Perubahan ini tidak mengubah runtime, database, atau aturan bisnis.

### 9.611 — Inventarisasi awal file yang belum sesuai Prettier

- CI #5353 (run ID `52333484112`) pada commit `f7cdb2138ca142642a965eb0de66c89656038dae` menyelesaikan seluruh tahapan aplikasi, database, lint, build, browser E2E, backup/restore, typecheck, dan test dengan status SUCCESS. Satu-satunya kegagalan job adalah `Check repository formatting`, yang melaporkan 452 file.
- Daftar file dari log Prettier diklasifikasikan menjadi: `apps/backend` 334 file (331 TS, 2 JSON, 1 JS); `apps/frontend` 88 file (63 TSX, 22 TS, 1 JSON, 1 CJS, 1 MD); `packages/database` 7 file; `common` 5 file; `docs` 12 file; root 5 file; dan `scripts` 1 file. Total 422 dari 452 file berada di kedua aplikasi.
- Kelompok non-aplikasi mencakup 12 dokumen D1–D10/tracker/proposal, konfigurasi Rush dan Docker, file tooling, serta source package database. File-file tersebut tidak otomatis dikecualikan: hanya artefak/generated dan lockfile yang dikecualikan pada `.prettierignore`.
- Pemeriksaan sampel menunjukkan variasi tingkat masalah: ada file yang sudah terstruktur tetapi memiliki perbedaan formatting, ada file dokumentasi, dan setidaknya satu halaman frontend (`destinations/[slug]/page.tsx`) yang saat ini sangat padat/minified. File seperti itu perlu ditinjau per kelompok; jangan menganggap seluruh 452 file cukup diselesaikan dengan perubahan konfigurasi.
- Konfigurasi lokal frontend `apps/frontend/prettier.config.cjs` sendiri juga terdeteksi oleh Prettier. Root config dan config frontend saat ini sama-sama menyatakan single quote, trailing comma `all`, print width 100, dan semicolon; keseragaman opsi belum membuktikan seluruh isi file telah diformat.
- **Rencana:** klasifikasikan dan rapikan bertahap per project/domain, mulai dari file tooling/configuration yang kecil, lalu backend, frontend, database, dan dokumentasi. Setiap batch wajib memeriksa diff agar hanya whitespace/layout yang berubah, kemudian menjalankan formatter check serta CI exact-head. Belum dilakukan perubahan massal pada 452 file.
- **Status:** inventarisasi awal selesai; belum ada source atau dokumen yang diformat massal. Tidak ada perubahan runtime, database, atau aturan bisnis.

### 9.612 — Normalisasi format konfigurasi Prettier frontend

- Dari inventaris CI #5353, `apps/frontend/prettier.config.cjs` termasuk file yang dilaporkan tidak sesuai format. Properti terakhir `semi: true` tidak memiliki trailing comma, berbeda dengan hasil Prettier untuk konfigurasi `trailingComma: all`.
- Tambahkan trailing comma pada properti terakhir; tidak ada perubahan nilai opsi, cakupan formatter, atau perilaku aplikasi.
- **Status:** satu file konfigurasi dinormalisasi. Batch berikutnya tetap harus memeriksa diff dan exact-head CI; 451 file lain dari inventaris awal belum ditangani.

### 9.613 — Pengecualian bundle bootstrap Rush yang dihasilkan tooling

- Inventarisasi CI menunjukkan empat file `common/scripts/install-run*.js` terdeteksi sebagai tidak sesuai Prettier. Header setiap file secara eksplisit menyatakan file dihasilkan oleh Rush dan perubahan manual akan ditimpa saat Rush diperbarui; isinya berupa webpack bundle bootstrap/vendor, bukan source proyek yang dipelihara manual.
- Pola spesifik `common/scripts/install-run*.js` ditambahkan ke `.prettierignore`. Pengecualian tidak mencakup `common/scripts/` secara keseluruhan, sehingga script proyek lain tetap diperiksa.
- Tidak mengubah file bundle, konfigurasi Rush, atau perilaku runtime. CI exact-head akan memverifikasi apakah pengecualian mengurangi temuan sebagaimana diharapkan.

### 9.614 — Verifikasi ulang format dan audit awal package database/scripts

- CI #5358 (run ID `52338099001`) pada commit `25a29fdc9f95bd39841b83afa264cc7011ff94a2` berhasil menyelesaikan instalasi, validasi konfigurasi Rush/Prisma, migrasi PostgreSQL 18.7, seluruh schema/behavior assertions, lint, build backend/frontend, browser E2E, backup/restore, typecheck, dan test. Satu-satunya kegagalan tetap `Check repository formatting`, kini melaporkan 447 file setelah pengecualian bundle Rush pada §9.613.
- Pemeriksaan awal terhadap `packages/database/src/index.ts`, `prisma.service.ts`, `runtime-maintenance-state.ts`, dan `scripts/require-postgres-test-env.mjs` tidak menemukan masalah penamaan atau pemisahan tanggung jawab yang memerlukan perubahan struktural. Ada beberapa perbedaan layout yang ditandai Prettier, terutama pemenggalan kondisi panjang pada runtime maintenance state; belum dilakukan perubahan.
- Konfigurasi `rush.json`, `common/config/rush/pnpm-config.json`, dan `docker-compose.yml` juga termasuk daftar warning CI. Secara inspeksi manual, isi konfigurasi tersebut sudah terbaca dan konsisten secara struktural; perlu pemeriksaan formatter yang menghasilkan diff aktual sebelum mengubahnya. Jangan menganggap warning sebagai alasan mengubah nilai konfigurasi.
- **Status:** penyebab kegagalan CI masih murni pemeriksaan format; tidak ada kegagalan aplikasi/database pada run ini. Audit database/scripts baru tahap awal. Tidak dilakukan format massal dan tidak ada perubahan runtime, database, atau aturan bisnis.

### 9.615 — Formatting cleanup batch: database package source and configuration

- CI run for commit `25a29fdc9f95bd39841b83afa264cc7011ff94a2` completed the database migrations, schema assertions, lint, backend/frontend builds, browser operations E2E, typecheck, and test steps successfully; repository formatting remained the sole failing step with 447 files reported.
- Reviewed the non-application formatting inventory and grouped the outstanding files: 421 under `apps/`, 12 canonical/proposal documentation files, 7 database package files, 2 `.github/` files, and a small set of root/common/scripts files. The count is an inventory, not an instruction to mass-format.
- Applied formatting-only layout cleanup to `packages/database/eslint.config.js`, `packages/database/prisma7.config.ts`, `packages/database/src/index.ts`, `packages/database/src/prisma.service.ts`, and `packages/database/src/runtime-maintenance-state.ts`.
- No database behavior, runtime behavior, schema, migrations, or business rules were changed. Canonical D1–D10 documents were not reformatted or substantively edited in this batch.
- CI must verify the formatting output and all existing quality gates on the resulting branch head before this batch is considered validated.

### 9.616 — Audit struktur package database dan tooling PostgreSQL

- Tree `packages/database/src` hanya berisi empat file dengan tanggung jawab terpisah: module, public exports, Prisma service, dan runtime maintenance state. Tidak ditemukan folder/file duplikat atau pemecahan yang tidak perlu; struktur kecil ini dipertahankan.
- Tree `packages/database/prisma` konsisten memisahkan `migrations/`, `schema.prisma`, preflight, dan behavior/schema tests. Nama migration berurutan berdasarkan timestamp dan bersifat forward-only; tidak ada perubahan nama atau pemindahan migration.
- `prisma7.config.ts` memang menjadi target eksplisit semua script Prisma pada `packages/database/package.json` (postinstall, validate, generate, db pull, migrate deploy). Nama tersebut bukan file konfigurasi yatim; jangan rename tanpa memperbarui seluruh pemanggil dan menguji Prisma CLI.
- `.github/scripts/test-operations-browser.mjs` merupakan harness E2E dengan mock API untuk operasi Owner/Departure/Manifest/Permit; tidak terlihat alasan untuk memecahnya hanya berdasarkan panjang file. Format warning-nya akan ditangani terpisah dari audit tanggung jawab.
- **Status:** audit struktur package database dan relasi script Prisma selesai pada level inventarisasi. Tidak ditemukan perubahan struktural yang aman dan bernilai untuk dilakukan sekarang; tidak ada file dipindah/rename dan tidak ada perubahan runtime, database, atau aturan bisnis.

### 9.617 — Formatting cleanup: enam file tersisa

- `rush format:check` mengidentifikasi enam file yang belum sesuai konfigurasi Prettier setelah audit repository; daftar historis CI sebelumnya mencatat 447 temuan, sedangkan kondisi lokal saat ini menyisakan enam.
- Keenam file diformat memakai Prettier yang dipanggil oleh command Rush, dengan .prettierrc.json dan .prettierignore repository. Tidak ada perubahan nilai konfigurasi atau aturan aplikasi yang disengaja.
- `rush format:write` gagal saat inisialisasi Rush (uv_os_get_passwd returned ENOMEM), sehingga Prettier dijalankan langsung hanya pada enam file yang dilaporkan.
- **Status:** perlu verifikasi ulang format, lint, build, typecheck, dan test di environment ini.

- Verifikasi akhir:
  `rush format:check` lulus dan
  `rush lint` lulus untuk backend, frontend, dan database.
  `rush build` berhasil untuk backend/database, tetapi frontend gagal prerender /dashboard/permits (Cannot read properties of null (reading 'useContext')); Next juga mencatat warning React key dan NODE_ENV nonstandard.
- `rush typecheck` dan
  `rush test` gagal sebelum menjalankan project karena Rush mengembalikan uv_os_get_passwd returned ENOMEM. Ini kendala environment, bukan hasil test/typecheck.
- Pemeriksaan ini tidak membersihkan atau menimpa perubahan lokal yang sudah ada.

### 9.618 — Verifikasi typecheck dan test langsung melalui Node (29 Desember 2026)

- Pemeriksaan dilakukan pada branch `remediation/audit-findings-2026-12-20`. Working tree sudah berisi 633 perubahan lokal sebelum tahap validasi; perubahan tersebut dipertahankan, tanpa reset, checkout, stash, atau pembersihan.
- Typecheck backend (`tsc --noEmit -p tsconfig.json`), frontend (`tsc --noEmit`), dan database (`tsc --noEmit -p tsconfig.json`) lulus saat dipanggil langsung melalui Node, tanpa Rush.
- Test backend berjalan: 128 file lulus, 24 dilewati, 1 file gagal; hasilnya 767 test lulus, 76 dilewati, dan 7 gagal. Ketujuh kegagalan berada di `finance-export-artifact-storage.service.spec.ts`: `verifyRoot` mensyaratkan mode direktori POSIX persis `0700`, yang tidak terpenuhi pada filesystem Windows yang digunakan. Satu test tambahan gagal membuat symlink dengan `EPERM`. Ini menunjukkan ketidakcocokan validasi test/storage dengan kemampuan/perilaku environment Windows; belum ada perubahan kode.
- Test unit frontend lulus: 14/14. Package database tidak mendefinisikan skrip `test`; `prisma validate --config prisma7.config.ts` lulus dan mengonfirmasi schema valid. Tidak dijalankan migrasi atau operasi database.
- Tidak ada perubahan source atau konfigurasi selama validasi. Pemeriksaan format/lint/build sebelumnya tetap sesuai catatan sebelumnya; tahap ini menambahkan hasil typecheck, test, dan validasi schema nyata.

### 9.619 — Validasi CI exact-head setelah formatting dan verifikasi lokal

- CI #5367 (run ID `52367246427`) pada commit `35ae81e6ceed8ad6d8edd00733a22737b76508c6` selesai dengan status SUCCESS. Seluruh tahapan wajib lulus, termasuk validasi Prisma, migrasi dan assertions PostgreSQL, lint, build backend/frontend, browser E2E operasi Owner/Departure/Manifest/Permit, Finance reconciliation importer, backup/restore, typecheck seluruh Rush projects, seluruh test Rush, dan pemeriksaan repository formatting.
- Frontend build berhasil pada environment CI dengan konfigurasi API yang diwajibkan; prerender `/dashboard/permits` lulus. Tidak diperlukan perubahan pada AuthGate atau React Context.
- Kegagalan test backend yang ditemukan pada mesin Windows tidak terulang pada CI. Test suite penuh CI lulus; kegagalan lokal yang bergantung pada permission POSIX dan symlink dicatat sebagai keterbatasan environment Windows, bukan kegagalan produk yang terkonfirmasi.
- Hasil ini memvalidasi formatting dan seluruh quality gates pada exact head `35ae81e6`. Tidak ada perubahan source, konfigurasi, schema, migration, atau aturan bisnis dalam pencatatan ini. PR #177 tetap Draft; `main` tidak disentuh.

### 9.620 — Koreksi migrasi snapshot nama aktor AuditEvent

- Validasi lokal pada 29 Desember 2026 menunjukkan `prisma migrate deploy` berhenti di `20261222130000_audit_read_and_actor_snapshot` dengan PostgreSQL `P0001`: UPDATE terhadap `audit_events` ditolak oleh trigger `audit_events_append_only` (`reject_append_only_mutation()`). Tiga migrasi sebelumnya pada 22 Desember telah berhasil diterapkan; migrasi ini belum selesai.
- Akar masalah: migrasi mencoba mengisi `actor_display_name` pada AuditEvent historis, padahal tabel tersebut secara eksplisit append-only sejak initial schema. Menonaktifkan trigger atau mengubah data audit historis bukan perbaikan yang dapat diterima.
- Migrasi dikoreksi agar menambahkan kolom secara idempotent (`ADD COLUMN IF NOT EXISTS`) dan tidak melakukan UPDATE terhadap AuditEvent lama. Snapshot nama tetap diisi oleh trigger `BEFORE INSERT` untuk event HUMAN baru. Event HUMAN historis yang tidak memiliki snapshot tetap immutable dan ditampilkan dengan label eksplisit bahwa nama historis tidak tersedia, bukan disalahartikan sebagai aktor sistem.
- Unit test `AuditReadService` ditambah untuk fallback event HUMAN historis. SQL behavior test yang sudah ada tetap memverifikasi snapshot nama pada insert baru dan penolakan UPDATE/DELETE.
- `IF NOT EXISTS` diperlukan karena percobaan migrasi lokal berhenti setelah perintah penambahan kolom; setelah status migrasi gagal ditandai rolled back, deploy ulang dapat melanjutkan tanpa gagal karena kolom sudah telanjur ada.
- **Status:** perbaikan source/migration/test telah didorong ke branch, tetapi belum divalidasi di mesin lokal. Database lokal masih memiliki catatan migrasi gagal dan harus menjalani recovery terkontrol (`migrate resolve --rolled-back`) sebelum deploy ulang. Jangan menonaktifkan trigger append-only, menghapus AuditEvent, atau reset database. PR #177 tetap Draft dan `main` tidak disentuh.

### 9.621 — Koreksi backfill status ketersediaan TravelProduct

- Setelah migrasi AuditEvent diperbaiki dan berhasil diterapkan di database lokal, deploy berikutnya berhenti pada `20261222140000_trip_availability` dengan PostgreSQL `P0001`: `DRAFT content owner must reference its current draft revision at transaction commit`.
- Akar masalah pada migrasi: backfill availability menjalankan UPDATE terhadap seluruh baris `travel_products`, termasuk baris DRAFT yang tidak berubah secara semantik. UPDATE tersebut tetap memicu deferred constraint trigger `travel_products_draft_pointer_at_commit`; trigger memeriksa pointer revision dan menolak data DRAFT lama yang tidak memiliki `current_draft_revision_id`.
- Migrasi dikoreksi agar hanya mentransisikan baris `UNPUBLISHED` menjadi `availability_status = 'OFF'`, memberi alasan migrasi, dan mengisi `availability_changed_at`. Status `ON` untuk baris lainnya sudah dijamin oleh DEFAULT kolom; tidak perlu UPDATE no-op terhadap semua TravelProduct. Guard CMS tidak diubah atau dinonaktifkan.
- **Status:** koreksi source migration telah didorong ke branch, belum diuji pada database lokal. Karena migrasi `20261222140000_trip_availability` tercatat gagal, pemulihan status migrasi secara terkontrol diperlukan sebelum deploy ulang. Jangan memperbaiki data CMS secara massal atau menonaktifkan trigger tanpa audit terpisah. PR #177 tetap Draft; `main` tidak disentuh.

### 9.622 — Audit nama file dan suffix backend

- Audit mencakup 430 file dan 114 direktori di `apps/backend`, dengan mengabaikan `node_modules`, hasil build, dan `rush-logs/`. Folder `commands/`, `common/`, `modules/`, `security/`, `testing/`, dan `scripts/` dipertahankan sesuai tanggung jawabnya.
- Ditemukan 14 file backend bernama generik (`service.ts`, `controller.ts`, atau `dto.ts`) yang menyamarkan suffix tanggung jawab. File dinamai ulang dengan prefix kontekstual dan suffix yang sesuai: `.service.ts`, `.controller.ts`, serta `.dto.ts`. Sembilan file unit test generik juga diberi nama `.service.spec.ts` atau `.controller.spec.ts` sesuai class yang diuji.
- Import pada source, command, module Nest, unit test, HTTP integration test, dan PostgreSQL integration test diperbarui. Helper `scripts/fix-rename-imports.py` diselaraskan dengan path kanonis. Tidak ada file yang digabung atau dipindah folder; isi implementasi, test assertion, API, database, dan konfigurasi tidak diubah.
- Typecheck backend, ESLint backend, dan build Nest berhasil. Test suite menghasilkan 128 file lulus, 24 dilewati, serta 7 test gagal pada `finance-export-artifact-storage.service.spec.ts`; penyebabnya pemeriksaan mode direktori POSIX pada filesystem Windows dan pembuatan symlink yang ditolak `EPERM`, sesuai temuan environment sebelumnya. Hasil test: 768 lulus, 76 dilewati, 7 gagal.
- **Status:** rename backend selesai dan terverifikasi lewat compiler, lint, test, dan build; kegagalan test filesystem Windows tetap dicatat terpisah. Audit frontend dan pemeriksaan akhir seluruh repository menyusul. `rush-logs/` tidak disentuh.

### 9.623 — Audit alias import dan referensi test frontend

- Audit mencakup 190 file dan 80 direktori di `apps/frontend`, dengan mengabaikan `node_modules`, `.next`, dan `rush-logs/`. Struktur domain `src/modules/`, route group Next.js, `page.tsx`, `layout.tsx`, serta pemisahan test di `testing/` dipertahankan. Nama `model.ts`, `repository.ts`, `provider.ts`, dan `utils.ts` dinilai sesuai konteks folder dan tidak diganti.
- Inventaris menemukan 132 import pada 71 file memakai `@/features/*`, padahal alias tersebut menunjuk `src/modules/*` dan tidak ada folder fisik `src/features/`. Semua import dinormalisasi ke `@/modules/*`; alias kompatibilitas `@/features/*` dihapus dari `tsconfig.json`. Lokasi file dan resolusi modul tetap sama melalui alias `@/*`.
- Script test frontend masih menunjuk dua nama test Dashboard dan Crew Roster yang telah berubah. Path diperbarui ke `summary.test.ts` dan `profile-options.test.ts`. Helper rename diselaraskan agar menggunakan alias frontend kanonis dan melewati dependency/log/build output alih-alih memindai direktori tersebut.
- Tidak ada file frontend yang di-rename atau dipindah karena audit tidak menemukan nama/path yang salah atau berlebihan setelah batch rename terdahulu. Tidak ada konsolidasi, perubahan API, dependency, atau perilaku runtime.
- Typecheck dan lint frontend lulus; kelima test file pada script package lulus (14/14). Build Next berhasil compile dan memeriksa tipe, lalu berhenti saat prerender `/about` karena `NEXT_PUBLIC_API_BASE_URL` tidak dikonfigurasi pada environment lokal.
- **Status:** normalisasi path dan referensi test selesai. Sisa verifikasi akhir dilakukan setelah kedua batch; kegagalan prerender memerlukan environment build dengan URL API yang ditetapkan. `rush-logs/` tidak disentuh.

</details>

## Verifikasi dokumentasi — path workspace kanonis (2026-12-29)

- **Temuan:** D7 menyebut workspace frontend `apps/web`; D8 mengarahkan bootstrap Owner ke `cd apps/api`. Keduanya tidak sesuai dengan tree dan package aktual (`apps/frontend` dan `apps/backend`). Script `identity:bootstrap:first-owner` ada pada `apps/backend/package.json`.
- **Perubahan:** D7 dan D8 diperbarui agar menunjuk direktori aktual. Pencarian seluruh D1–D10 di luar tracker tidak menemukan referensi lain `apps/web` atau `apps/api`; referensi `packages/shared/` di D6 bersifat kondisional dan tetap benar.
- **Verifikasi:** pemeriksaan sumber path/command selesai; Prettier `--check` lulus untuk D7 dan D8. `git diff --check` tidak menemukan whitespace error. `rush.cmd format:check` gagal pada 155 file di tree; ini termasuk banyak file lama dan tracker yang sebelumnya sudah tercatat tidak terformat, sehingga tidak dilakukan format massal. CI commit `4e6fd7a622c264e457a596d51e210e97204bdca6` masih berjalan pada saat validasi ini.
- **Status:** koreksi dokumentasi selesai dan tervalidasi secara terarah; hasil CI penuh masih menunggu.

## Verifikasi runtime — contoh environment operasional (2026-12-29)

- **Temuan:** `.env.example` belum memuat konfigurasi provider WhatsApp, Backup/Restore, Finance export worker, dan Finance reconciliation importer yang dipakai source serta dijelaskan pada D9.
- **Perubahan:** menambahkan nama variabel keempat kelompok tersebut. Secret/credential dikosongkan; restore eksplisit tetap `false`. `BACKUP_MAINTENANCE_CONFIRMED` tidak ditambahkan karena command/service mengatur nilai itu secara internal di dalam operasi terkontrol. Kunci enkripsi bertingkat dicantumkan per versi.
- **Verifikasi:** perbandingan nama variabel langsung dengan source tidak menemukan variabel aplikasi yang hilang selain flag internal tersebut; dynamic key lookup dan `BACKUP_DATABASE_URL` yang dibaca helper tervalidasi terpisah. `git diff --check` lulus. `rush format:check` tetap gagal pada 155 file, termasuk file yang tidak terkait.
- **Status:** dokumentasi contoh environment diperbarui; menunggu CI untuk commit terdorong.

## Verifikasi frontend — route autentikasi (2026-12-29)

- **Temuan:** D7 menyebut `/invite`, sedangkan route Next.js aktual berada di `/invite/accept`. D7 juga belum mencatat halaman `/forgot-password` dan `/password/reset` yang tersedia.
- **Perubahan:** rute diperbaiki dan kedua halaman pemulihan kata sandi dicatat tanpa mengubah kontrak API atau perilaku UI.
- **Verifikasi:** source route aktual ditemukan pada `apps/frontend/src/app/(auth)/invite/accept/page.tsx`, `forgot-password/page.tsx`, dan `password/reset/page.tsx`; `git diff --check` lulus. CI terbaru belum dapat diperiksa karena koneksi TLS GitHub gagal pada percobaan query.
- **Status:** dokumentasi route diperbarui; CI remote perlu diperiksa ulang.

## Audit D5 — heading kontrak System Backup (2026-12-29)

- **Temuan:** D5 memiliki dua heading `### 10. Kesalahan domain` berurutan pada bagian System Backup. Isi heading pertama menjelaskan otorisasi/batas aktivasi, sedangkan heading kedua memuat tabel kode error. Heading penerimaan setelahnya bernomor 11.
- **Perubahan:** heading pertama diganti menjadi `Otorisasi dan batas aktivasi`; bagian kesalahan dan penerimaan dinomori ulang menjadi 11 dan 12. Tidak ada kontrak endpoint atau isi tabel yang diubah.
- **Verifikasi:** audit heading dan pencarian referensi anchor selesai; `git diff --check` lulus dan Prettier `--check` D5 lulus.
- **Status:** koreksi struktur D5 selesai dan terverifikasi lokal; hasil CI commit terkait masih perlu dipantau.

## Identity — self-service ganti kata sandi (2026-12-29)

- **Temuan:** SecuritySpecification dan D10 telah mensyaratkan perubahan kata sandi sendiri, tetapi route runtime dan UI belum ada. D5 juga salah menandai `GET /admin/users` sebagai target, padahal controller dan UI sudah memakainya.
- **Perubahan:** menambahkan `POST /auth/password/change` dengan current-password verification, kebijakan MFA step-up kondisional 300 detik, HMAC request fingerprint untuk idempotency, rotasi hash, pencabutan token reset outstanding dan seluruh session, AuditEvent `PASSWORD_CHANGED` tanpa secret, serta clear cookie. Menambahkan halaman `/dashboard/account`, link header, dan akses self-service terbatas untuk Admin tanpa permission operasional. D5/D7 disinkronkan ke route aktual; lifecycle suspend/disable/reactivate/revoke-all staf tetap menunggu keputusan scope target Owner yang diminta ke Owner.
- **File:** `apps/backend/src/modules/identity-access/auth/identity-lifecycle.{service,controller,dto}.ts`; unit/PostgreSQL integration tests Identity; `apps/frontend/src/modules/identity/{auth,auth-gate,change-password-view}.tsx`; route account dan dashboard layout; D5, D7, tracker.
- **Verifikasi lokal:** backend dan frontend TypeScript typecheck, ESLint pada file terdampak, serta build Nest/Next lulus; Prettier terarah lulus; unit test Identity/Auth 16/16 lulus dengan test bootstrap Owner lama tetap dipertahankan. PostgreSQL integration test baru ditambahkan tetapi tidak dijalankan terhadap database lokal karena tidak ada database test disposable yang dikonfirmasi. Tidak ada schema/migration berubah.
- **CI:** run `52527936690` pada SHA `59ad8f8f` mendahului implementasi ini; lint/build/typecheck/tests pada run itu lulus, tetapi `Check repository formatting` gagal. CI untuk perubahan self-service belum berjalan.
- **Status:** implementasi self-service selesai dan terverifikasi secara lokal; PostgreSQL integration dan CI untuk SHA baru masih menunggu. Tidak ada perubahan ke `main` atau PR #177.

## Identity — lifecycle akun ADMIN (2026-12-29)

- **Keputusan Owner:** hanya user ber-role system `ADMIN` boleh menjadi target suspend, disable, reactivate, dan revoke-all sessions. `OWNER` dan self-target ditolak. Tidak ada transfer atau penghapusan Owner.
- **Perubahan:** menambahkan endpoint suspend/disable/reactivate/revoke-all dengan permission, CSRF, fresh TOTP step-up, reason, Idempotency-Key, audit atomik, transisi status terkunci, dan pencabutan semua sesi saat suspend/disable. Service memeriksa ulang actor aktif/permission dan role target dalam transaksi; grant dua permission lifecycle tersedia sebagai grant individual yang hanya dikelola Owner. Menambahkan forward-only migration permission serta sinkronisasi SecuritySpecification, APIContracts, dan FrontendSpecification.
- **Test:** unit policy memastikan hanya dua permission Identity lifecycle dapat didelegasikan; PostgreSQL integration test mencakup target ADMIN/OWNER, self-target, actor tanpa permission, pencabutan sesi termasuk MFA_PENDING, transisi terminal, dan audit.
- **Verifikasi lokal:** unit IdentityLifecycle policy 12/12 lulus; backend/frontend TypeScript typecheck lulus; ESLint file terdampak lulus; Nest build dan Next production build lulus. Prettier terarah untuk file source dan D5/D7/D8 lulus; `git diff --check` lulus. PostgreSQL integration test tidak dijalankan lokal karena database test disposable tidak tersedia; migration dan seluruh test lulus pada CI run `52540078718`.
- **Database:** hanya migration forward-only yang menambahkan dua permission ke katalog; tidak mengubah struktur tabel atau data operasional yang ada.
- **CI:** run `52538937185` gagal pada langkah test; detail log tidak tersedia dari akses GitHub saat ini. Fixture ganti password yang menguji MFA step-up tanpa credential MFA pada user DB telah diperbaiki. Run ulang `52540078718` melewati `Test all Rush projects` dengan status success; satu-satunya langkah gagal adalah `Check repository formatting`. Kegagalan format repository-wide sudah ada pada baseline (155 file), sedangkan Prettier terarah pada source dan D5/D7/D8 lulus; file tracker D10 juga masih memiliki format historis yang gagal check.
- **Status:** implementasi, build, dan test CI selesai; repository-wide format check masih merah karena baseline format. PostgreSQL test berjalan dan lulus di CI. `main`, PR #177, dan `rush-logs/` tidak disentuh.

## WhatsApp â€” recovery delivery lease kedaluwarsa (2026-12-29)

- **Kondisi sebelum perubahan:** worker hanya mengklaim Outbox `PENDING`/`RETRY_WAIT`; `PROCESSING` dengan lease yang telah habis tidak dipulihkan. Panggilan provider yang mungkin sudah diterima tetapi proses mati sebelum commit tidak dapat dibedakan dengan aman dari panggilan yang belum diterima.
- **Perubahan:** worker memeriksa lease WhatsApp `PROCESSING` yang kedaluwarsa di bawah transaksi dan `FOR UPDATE SKIP LOCKED`. Event FORFEITED yang masih berupa pekerjaan database masuk kembali ke `RETRY_WAIT` dengan deduplication yang sama. Delivery recipient `PENDING`/`RETRY_WAIT` yang belum mulai provider dipulihkan; recipient `PROCESSING` dengan hasil provider tidak diketahui ditandai FAILED dan Outbox masuk DEAD_LETTER `WHATSAPP_DELIVERY_OUTCOME_UNKNOWN`, tanpa retry otomatis. Penyelesaian worker lama tetap ditolak oleh lease owner/status predicate.
- **Test:** unit menguji hasil provider ambigu tanpa resend dan requeue sebelum send; PostgreSQL integration menguji status dead-letter/FAILED, append-only attempt, dan fence terhadap stale owner. Tidak ada migration/schema atau pesan produksi.
- **Verifikasi:** worker unit 7/7 lulus; WhatsApp recovery PostgreSQL integration 1/1 lulus melalui `.env.test` yang menarget `zirocraft_travel_test`; backend typecheck, lint, Prettier terarah, dan `git diff --check` lulus. Pemanggilan `test:postgres` dengan argumen keliru menjalankan suite penuh: 832 lulus, 13 gagal, 15 dilewati. Kegagalan yang terlihat berada di Finance export artifact storage, Booking reschedule/checkout/command ports, refund creation, dan Identity lifecycle; tidak dianggap sebagai verifikasi WhatsApp. Test PostgreSQL WhatsApp terarah setelah itu lulus.
- **Status:** tahap recovery selesai dan tervalidasi secara terarah. Event yang hasil provider-nya tidak diketahui harus ditinjau sebelum tindakan kirim ulang karena Cloud API adapter saat ini tidak memiliki kontrak idempotency provider yang terverifikasi.

## WhatsApp — konfirmasi booking personal per peserta (2026-12-29)

- **Kondisi sebelum perubahan:** Payment sudah menulis `BOOKING_CONFIRMED` secara atomik, tetapi WhatsApp worker tidak mengonsumsi event itu. Tidak ada delivery per peserta. Aturan dokumentasi lama juga menggabungkan beberapa peserta yang memakai nomor sama, bertentangan dengan keputusan Owner terbaru bahwa setiap peserta hanya menerima pesan personal berisi referensinya sendiri.
- **Perubahan:** worker kini mengonsumsi event pembayaran yang ada, memvalidasi bahwa automation aktif pada waktu event dibuat dan masih berlaku, lalu secara atomik membuat satu child Outbox dan satu encrypted delivery per peserta ACTIVE dengan assignment aktif. Dedupe key memakai source event dan participant ID; nomor sama tetap menghasilkan delivery personal berbeda. Data nama, kode, Trip, dan Departure dibaca untuk penerima terkait saat kirim dan tidak disimpan di payload Outbox. Recipient tanpa nomor menjadi dead-letter aman tanpa mengubah Booking/Payment. Template dan bahasa konfirmasi memakai environment config; toggle OFF membuang event lama dan tidak mengirimkannya saat ON kembali.
- **Dokumentasi:** D1, D2, D9, dan D10 diselaraskan dengan pengiriman personal per peserta serta lima parameter template yang diizinkan. D5/D7 tidak berubah karena tahap ini tidak menambahkan route atau UI. `.env.example` menambahkan nama/language template konfirmasi tanpa credential.
- **Test/verifikasi:** WhatsApp unit 38/38 lulus; PostgreSQL integration recovery dan fan-out 2/2 lulus pada database `zirocraft_travel_test` dengan provider mock. Backend typecheck, lint, dan build lulus. Prettier terarah pada source, test, D1/D2/D9/D10 lulus; tracker tetap memiliki kegagalan format historis yang sudah tercatat dan tidak diformat massal. `git diff --check` lulus; tidak ada koneksi atau pesan Meta produksi.
- **Status:** delivery konfirmasi peserta selesai pada worker dan terverifikasi. Ringkasan Booker yang terpisah tetap tercantum pada kontrak D1/D2 dan belum termasuk tahap ini; perlu ditangani agar seluruh kontrak lama terpenuhi. Template approval visibility dan UI monitoring tetap tahap berikut.

## WhatsApp — remediasi pasca fan-out konfirmasi peserta (2026-12-29)

- **Temuan:** source event `BOOKING_CONFIRMED` sebelumnya ditandai `PROCESSED` ketika nama/bahasa template konfirmasi belum dikonfigurasi. Kondisi tersebut menyembunyikan pekerjaan yang belum menghasilkan delivery dan tidak dapat dipulihkan otomatis setelah konfigurasi diperbaiki.
- **Perubahan:** konfigurasi template yang belum valid kini menggunakan jalur retry Outbox dengan error code eksplisit; setelah batas percobaan tercapai, event menjadi `DEAD_LETTER` dan dapat ditinjau untuk tindak lanjut. Tidak ada pengiriman ke provider ketika template belum dikonfigurasi.
- **Test:** unit test baru memastikan event tetap `RETRY_WAIT` dengan error code yang benar. PostgreSQL fan-out integration memperketat assertion bahwa setiap pesan membawa nama dan kode peserta yang cocok pada pesan penerima masing-masing, bukan hanya memastikan himpunan kode peserta muncul.
- **Dokumentasi:** kewenangan menyusun, meninjau, dan menyetujui informasi keberangkatan diselaraskan menjadi Admin; persetujuan template Meta tetap merupakan prasyarat integrasi.
- **Belum selesai:** ringkasan Booker terpisah belum diimplementasikan. Pemeriksaan schema menemukan `bookers.phone` masih berupa kolom plaintext, sedangkan recipient delivery sudah memiliki perlindungan ciphertext/hash; jalur ringkasan harus menggunakan perlindungan recipient yang sama dan tidak boleh menaruh nomor telepon di payload Outbox. Fixture fan-out PostgreSQL masih memakai `session_replication_role = 'replica'`; setup perlu diganti dengan seed yang memenuhi foreign key dan cleanup dengan urutan dependensi yang sah. H-7/H-3 scheduler, Admin-triggered Departure information, CMS Test Send, status monitoring, dan E2E browser tetap menjadi gap terpisah.
- **Verifikasi:** CI run #5442 pada exact head `d3daf67a6d2eaca3eb8f3ede1ead8092752a8d0c` **SUCCESS** setelah normalisasi formatting tracker. Seluruh langkah workflow berhasil; test lokal tetap belum dijalankan dari sesi ini. Tidak ada pengiriman Meta production, perubahan database, atau perubahan `main`.

## WhatsApp — verifikasi CI remediasi (2026-12-29)

- **CI:** run #5443 pada exact head `594c42b12ce6850413f747f8dc26f8c3be13a01a` selesai dengan conclusion **SUCCESS**. Run dipicu oleh push pada branch remediasi dan terkait PR #177 dengan base `main`.
- **Status pekerjaan berikutnya:** ringkasan Booker masih belum tersedia. Model `bookers.phone` masih menyimpan nomor dalam bentuk plaintext; worker perlu membuat delivery terpisah melalui `WhatsAppDeliveryPersistence.createPending` agar recipient pada tabel delivery tetap terenkripsi dan payload Outbox bebas nomor telepon. Ringkasan tidak boleh memuat `participant_reference`, dan harus tetap menjadi pesan terpisah walaupun Booker juga merupakan peserta dengan nomor yang sama.
- **Fixture PostgreSQL:** test fan-out masih menonaktifkan trigger/FK melalui `session_replication_role = 'replica'` pada setup dan cleanup. Perbaikannya memerlukan seed relasi yang valid (termasuk relasi TravelProduct, Departure, Booking, package/meeting point yang diwajibkan) serta cleanup mengikuti dependensi aktual. Tidak menghapus guard integritas atau menonaktifkan trigger sebagai jalan pintas.
- **Batas verifikasi:** CI #5443 memvalidasi exact head sebelum pekerjaan Booker berikutnya. Implementasi Booker, fixture PostgreSQL yang bersih, H-7/H-3, pengiriman informasi Departure oleh Admin, CMS Test Send, dan UI monitoring tetap belum dinyatakan selesai. Tidak ada pesan Meta produksi. PR #177 tetap Draft; `main` tidak disentuh.

## WhatsApp — ringkasan Booker terpisah (2026-12-29)

- **Implementasi:** event `BOOKING_CONFIRMED` kini membuat delivery Outbox kedua yang terpisah untuk Booker, selain satu delivery personal per peserta. Ringkasan memakai event `WHATSAPP_BOOKING_SUMMARY_V1`, template/language environment tersendiri, dan lima parameter: Kode Booking, nama Trip, daftar Departure aktif peserta, jumlah peserta aktif, serta status konfirmasi.
- **Privasi dan idempotensi:** nomor Booker dibaca dari relasi Booking hanya saat fan-out dan langsung diteruskan ke `WhatsAppDeliveryPersistence.createPending`; tabel delivery menyimpan ciphertext/hash/masked recipient, bukan nomor plaintext. Payload Outbox hanya membawa jenis notifikasi, tanpa nomor telepon atau Kode Peserta. Dedupe key Booker terpisah dari dedupe key peserta, sehingga Booker yang memakai nomor sama dengan peserta tetap menerima dua pesan berbeda.
- **Kesiapan template:** template ringkasan menggunakan `WHATSAPP_BOOKING_SUMMARY_TEMPLATE_NAME` dan `WHATSAPP_BOOKING_SUMMARY_TEMPLATE_LANGUAGE_CODE`, diprovisikan setelah template tersendiri disetujui Meta. Bila konfigurasi belum tersedia, delivery masuk retry/dead-letter melalui jalur worker; Booking dan pembayaran tidak berubah.
- **Test:** unit test menutup fan-out Booker terpisah pada nomor sama, payload bebas nomor/kode peserta, dan parameter ringkasan tanpa kode peserta. PostgreSQL integration menambah pemeriksaan bahwa lima pesan peserta plus satu ringkasan Booker dikirim terpisah melalui mock provider, serta recipient Booker tersimpan terenkripsi. Tidak ada Meta production send.
- **Dokumentasi:** D9 RuntimeOperations menambahkan variabel template dan kontrak parameter ringkasan; D10 TestingAndRelease menambahkan assertion privasi dan skenario nomor Booker sama dengan peserta. D1 ProductRequirements dan D2 BusinessRules sudah memuat keputusan ringkasan Booker sehingga tidak diubah.
- **Verifikasi CI dan tindak lanjut:** CI #52565719489 pada exact head `0a46c16f6a0a2ae11987f0d9346a96b52943ba9c` gagal pada `rush typecheck` karena dua type error di test (mock `$queryRawUnsafe` terlalu sempit dan parameter assertion implisit `any`); keduanya diperbaiki pada commit `aa5ea8acbb1158e9e5a1db9297f50dd704608fba` dan `942c06ee06207f077a01807241810236cb8eddbb`. CI #52567549609 kemudian melewati typecheck, tetapi `rush test` menemukan satu assertion unit test lama yang belum memasukkan `WHATSAPP_BOOKING_SUMMARY_V1` ke daftar event yang dibatalkan saat automation OFF. Assertion tersebut diperbarui pada commit `5f7d77e549e5454031b105a505b6133a65ec130c`; CI ulang #52578175613 pada exact head ini sedang berjalan. Test belum dijalankan lokal dari sesi ini. Fixture PostgreSQL masih memakai `session_replication_role = 'replica'` dan tetap menjadi pekerjaan terpisah.

### 9.441 — CI typecheck: WhatsApp worker PII dependency dan fixture typing

- CI run #5499 pada exact head `f5ed9cd2006936c149ce132ef4f734fd93fbd9b0` gagal hanya pada langkah `rush typecheck`. PostgreSQL migrations/schema assertions, seluruh SQL behavior assertions, lint, API/database build, web build, browser E2E yang tersedia, Finance importer, serta encrypted backup/restore runtime berhasil.
- Tiga diagnostic TypeScript ditemukan:
  - `booking-confirmation.postgres.integration.spec.ts` dua kali membuat `WhatsAppDeliveryWorker` dengan empat argumen, sedangkan constructor kini mewajibkan `ParticipantPiiEncryptionService` sebagai argumen kelima.
  - `delivery.worker.spec.ts` memiliki tipe hasil mock `$queryRawUnsafe` yang tidak memuat bentuk row `full_name/full_name_ciphertext` untuk pembacaan nama peserta.
- Perbaikan: kedua worker fixture PostgreSQL kini menginjeksi `ParticipantPiiEncryptionService`. Mock query unit diperluas secara eksplisit untuk bentuk row nama peserta terenkripsi; tidak mengubah production worker, SQL, atau kontrak runtime.
- Commit perbaikan integration fixture: `57c150ac89352561674d978f954452b7553da74f`. Commit perbaikan unit fixture: `5dad8059f61eaec2174b453fd41a719f655cd8ac`.
- **Validasi:** belum ada test/typecheck lokal yang dijalankan dari sesi ini. CI exact-head untuk commit terbaru harus menjadi bukti bahwa seluruh tiga diagnostic hilang; jangan menganggap perbaikan selesai hanya karena patch diterima GitHub.
- PR #177 tetap OPEN/DRAFT, base `main`; `main` tidak disentuh dan PR tidak di-merge.

### 9.442 — CI follow-up: memperbaiki inferensi tipe mock SQL WhatsApp

- CI #5502 pada HEAD `53463d4c393a324d77a094e8ac16754b6deae555` mengonfirmasi bahwa perbaikan constructor worker dan PostgreSQL fixtures telah melewati langkah sebelumnya, tetapi `rush typecheck` masih gagal pada `delivery.worker.spec.ts:112`.
- Akar masalah tersisa bukan bentuk row test yang belum disebutkan dalam union `txQuery`, melainkan inferensi tipe terpisah pada mock `query`: beberapa cabang return menentukan union row tanpa `full_name_ciphertext`, sehingga `mockResolvedValue` menolak fixture encrypted participant.
- Perbaikan: hasil mock `query` kini diberi tipe eksplisit `Promise<Array<Record<string, unknown>>>`, sesuai karakteristik mock raw SQL dan menghindari union inferensi cabang yang tidak lengkap. Tidak mengubah production code.
- Commit koreksi: `35b1f5f7d43c7488b1fb79a93d1c762ab93a12d2`.
- CI #5503 berjalan pada exact HEAD tersebut; hasil typecheck, unit/integration tests, dan seluruh job masih menunggu. Tidak ada klaim lulus sebelum run selesai.
- PR #177 tetap OPEN/DRAFT, base `main`; `main` tidak disentuh.

### Payment Read dan Midtrans Sandbox — 2026-12-30

- Implementasi read-only ditambahkan untuk transaksi PaymentTransaction (list/detail), detail PaymentObligation, dan participant allocation per Booking. Setiap query berada pada transaksi PostgreSQL `REPEATABLE READ READ ONLY`; service tidak menulis PaymentAttempt, obligation, transaction, allocation ledger, adjustment, atau refund.
- Obligation, transaction detail, dan allocation detail mencatat AuditEvent terpisah dengan actor, action/entity, request ID, dan metadata `readOnly` saja; nominal, provider/order reference, participant reference, dan PII tidak disalin ke metadata audit.
- Permission catalog `payment.transaction.read`, `payment.obligation.read`, dan `payment.allocation.read` disiapkan melalui migration forward-only. Migration tidak memasukkan role-wide mapping dan tidak mengubah user grant yang ada; pemberian akses tetap eksplisit per pengguna melalui identity lifecycle.
- UI `/dashboard/payments` menampilkan daftar/detail transaksi, obligation aggregate, dan allocation projection hanya ketika grant yang sesuai tersedia. Data tidak memuat nama/NIK peserta atau Booker; transaksi detail/alokasi hanya menggunakan opaque participant reference.
- Midtrans Sandbox `.env` diverifikasi secret-safe: environment sandbox dan kedua key prefix sandbox cocok; `.env` tidak terlacak dan di-ignore Git. Tidak ada credential yang dicetak atau dimasukkan fixture. Snap create nyata ke host Sandbox mengembalikan token/redirect valid (token tidak dicetak); Get Status untuk Snap yang belum memilih metode mengembalikan HTTP 200 envelope `status_code=404`. Adapter dipetakan ke status belum tersedia (`null`) dan unit test mencakup envelope tersebut. Tidak ada callback publik/tunnel yang dikonfigurasi, sehingga webhook delivery nyata belum diuji.
- Unit dan HTTP permission tests lulus; PostgreSQL integration test dijalankan terhadap `.env.test` yang memvalidasi database `zirocraft_travel_test`, dan fixture synthetic membaca obligation/allocation tanpa mengubah jumlah transaksi. Browser E2E telah ditambahkan pada harness CI untuk detail/list, obligation/allocation, dan permission isolation; hasil run lokal/CI dicatat setelah dijalankan.
- Perubahan masih menunggu build/browser verification akhir, commit/push branch audit, dan CI exact-HEAD. Jangan mengklaim keseluruhan increment selesai sebelum bukti tersebut tercatat.

### Payment Read — penyatuan perhitungan gross allocation (2026-12-30)

- Payment Read tidak lagi menghitung ulang gross participant share melalui SQL dengan aturan pembagian sisa yang berbeda. `PaymentAllocationService.getGrossParticipantShares()` mengekspos hasil dari algoritma snapshot kanonis `splitByLargestRemainder()`; `bookingAllocations()` memakai hasil tersebut untuk `amountDue` dan tetap membaca paid/refund facts secara read-only dalam transaksi `REPEATABLE READ` yang sama.
- Proyeksi peserta mencocokkan setiap participant ID dari query operasional dengan hasil gross snapshot; mismatch gagal tertutup dengan `PAYMENT_ALLOCATION_PARTICIPANT_SNAPSHOT_MISMATCH`. PII tidak ditambahkan.
- Commit implementasi remote: `9c99e5bf493842ea0d83933d8e1acbec6004aa8f` dan `d35fe8180108874e0ad068355ebbd8383d64046d` pada branch remediation. CI run #5522 untuk exact head `d35fe8180108874e0ad068355ebbd8383d64046d` sedang berjalan saat catatan ini dibuat. Pengujian lokal dan PostgreSQL multi-peserta belum dijalankan dari sesi ini; jangan anggap tahap ini tervalidasi sampai CI dan pengujian skenario multi-peserta diperiksa.
- Kebijakan alokasi `BOOKING_SHARED` tidak diubah; pembobotan tetap mengikuti implementasi kanonis yang sudah digunakan PaymentAllocationService. PR #177 tetap Draft dan `main` tidak disentuh.

### Payment Read — validasi snapshot, audit list, dan filter tanggal (2026-12-30)

- **Snapshot validation:** `PaymentAllocationService.grossParticipantShares()` kini memvalidasi jumlah seluruh `line_total` terhadap `subtotal`, lalu memvalidasi `subtotal - discount_total + fee_total + tax_total = grand_total`, dan tetap memeriksa `grand_total = PaymentObligation.amount_due`. Snapshot yang tidak lengkap/tidak konsisten gagal tertutup sebelum alokasi atau proyeksi gross dibentuk.
- **Read consistency:** `bookingAllocations()` memakai hasil Largest Remainder kanonis dari AllocationService. PostgreSQL fixture kini benar-benar membuat dua peserta, participant weights 1:2, satu BOOKING_SHARED line, dan mengharapkan hasil Rp333.333/Rp666.667 untuk grand total Rp1.000.000. Detail transaksi juga diuji terhadap dua alokasi peserta.
- **Audit list:** daftar PaymentTransaction sekarang menerima actor dan request context dari controller dan menulis AuditEvent setelah transaksi read-only selesai. Entity ID virtual menggunakan UUID valid karena kolom AuditEvent di-cast ke UUID; tidak menambahkan filter/nominal/provider reference ke metadata.
- **Filter:** date-only `from` dan `to` didefinisikan sebagai kalender `Asia/Jakarta`; tanggal akhir mencakup seluruh hari dengan batas atas SQL eksklusif pada awal hari berikutnya. Rentang terbalik ditolak, provider yang tidak didukung ditolak. Timestamp ISO tetap memakai instant eksplisit dan batas `to` eksklusif.
- **Midtrans:** envelope HTTP 200 `status_code=404` hanya dipetakan ke `null` bila `status_message` sama dengan pesan not-found resmi Midtrans dan envelope tidak memiliki field transaksi. Envelope lain gagal sebagai response invalid. Rujukan kontrak: dokumentasi resmi Midtrans Get Status API.
- **Migration comment:** komentar permission migration dikoreksi ke nama tabel `user_permission_grants`; tidak ada perubahan SQL migration.
- **Dokumentasi:** D5 dan D10 diperbarui untuk kontrak filter/audit, validasi snapshot, skenario multi-peserta, dan envelope Midtrans.
- **Verifikasi:** perubahan dibuat bertahap melalui GitHub Contents API pada branch remediation; belum ada pengujian lokal yang dijalankan dari sesi ini. CI exact-HEAD belum dinyatakan lulus. Perlu verifikasi typecheck/format, unit, HTTP, PostgreSQL, dan E2E sebelum paket ini dinyatakan stabil.
- **Batas:** tidak mengubah kebijakan pembobotan BOOKING_SHARED, tidak menambahkan PII, tidak membuat settlement/fee/tax estimate, tidak mengubah main, dan PR #177 tetap Draft.

### Payment Read — lookup manusia, konteks snapshot, dan batas PII/rekonsiliasi (2026-12-30)

- **Lookup tanpa UUID:** ditambahkan route read-only untuk obligation dan allocation berdasarkan Booking reference. UI meminta referensi Booking, bukan UUID internal; backend menormalisasi input dan menerapkan permission obligation/allocation masing-masing.
- **Konteks finansial historis:** daftar/detail transaksi, obligation, dan allocation kini mengambil judul Trip, nama paket, tanggal Departure, dan total Booking dari `BookingPriceSnapshot.snapshot_data.sourceSnapshot` (serta reference Departure yang immutable), bukan published revision/package yang dapat berubah setelah Booking dibuat. Fixture PostgreSQL menambahkan snapshot metadata sintetis dan memverifikasi bahwa proyeksi mengembalikan nilai snapshot.
- **Metode/status Midtrans:** hanya field allowlist `paymentType`, provider status, transaction reference/time, dan expiry yang diproyeksikan dari `provider_display_data`; Snap token dan JSON mentah tidak dipilih atau dikirim ke browser.
- **Nama peserta:** Payment UI hanya memanggil Participants read jika `participant.read` tersedia. Owner MFA atau `participant.pii.read` mengizinkan nama; jalur `nameOnly=true` tidak memilih `phone_ciphertext`, tidak mendekripsi/mengembalikan nomor telepon, dan mencatat tujuan audit `PAYMENT_PARTICIPANT_NAME_LOOKUP`.
- **Rekonsiliasi rekening:** bila `finance.reconciliation.read` tersedia, detail transaksi menampilkan baris rekonsiliasi aktual dengan provider statement, account/line reference tersamarkan, nominal, waktu, dan status matched/reversed. Ini diberi label nominal baris rekening, bukan biaya gateway atau net settlement.
- **Biaya gateway/pajak:** belum ada fakta fee/tax terstruktur pada PaymentAttempt/PaymentTransaction/ReconciliationRecord yang bisa dipakai untuk menghitung potongan dan net settlement. UI menyatakan belum tersedia; tidak menggunakan tarif asumsi.
- **Browser E2E:** mock dan selector diperbarui untuk lookup berdasarkan Booking reference, metadata trip snapshot, serta label UI yang ramah pengguna. Perlu verifikasi CI pada exact HEAD setelah seluruh perubahan selesai.
- **Verifikasi:** CI run #5542 membuktikan lint, build, typecheck, dan test suite lulus pada code head saat itu, tetapi `rush format:check` gagal pada enam file. Formatting source/test/docs sedang diperbaiki; beberapa run setelahnya dibatalkan karena update bertahap pada branch. Exact-HEAD CI untuk rangkaian terbaru belum dinyatakan lulus.
- **Batas:** tidak menambah biaya/settlement estimate, tidak mengubah kebijakan `BOOKING_SHARED`, tidak memperluas permission PII, tidak menambah phone exposure, tidak menyentuh `main`; PR #177 tetap Draft.

### Payment Read — konsistensi filter provider dan verifikasi lanjutan (2026-12-30)

- **Temuan tambahan:** filter provider pada query daftar transaksi sudah dinormalisasi ke uppercase, tetapi query COUNT sebelumnya masih menggunakan nilai input mentah. Untuk input seperti `midtrans`, baris transaksi dapat muncul tetapi total pagination menjadi nol. Query COUNT kini memakai nilai provider yang sama dengan query data.
- **Verifikasi:** perubahan formatting dari CI sedang ditinjau dari artefak Prettier; failed job dijalankan ulang. Commit koreksi filter provider memicu CI baru. Status keseluruhan belum dinyatakan stabil sampai CI exact-HEAD selesai tanpa kegagalan.
- **Batas:** tidak mengubah data transaksi, skema, kebijakan pembayaran, atau permission. PR #177 tetap Draft dan `main` tidak disentuh.

### Payment Refund — PostgreSQL multi-peserta dan isolasi FIFO (2026-12-30)

- Fixture refund PostgreSQL diperluas menjadi dua peserta pada satu Booking, masing-masing memiliki alokasi DP dan BALANCE tersendiri sebesar Rp500.000 per transaksi. Total recognized payment tetap Rp2.000.000 dan paid share setiap peserta Rp1.000.000.
- Test tetap menjalankan dua permintaan refund bersamaan untuk peserta pertama guna membuktikan hanya satu reservasi aktif yang berhasil. Setelah itu test membuat refund peserta kedua dan memverifikasi entitlement 50% sebesar Rp500.000 serta sumber FIFO DP peserta kedua tidak mengambil alokasi milik peserta pertama.
- Snapshot refund diverifikasi per participant, termasuk paid share, eligible amount, dan Departure yang efektif pada waktu pembatalan. Tidak mengubah rumus refund, FIFO, policy window, maupun lifecycle produksi.
- **Verifikasi:** perubahan test baru menunggu CI exact-head PostgreSQL 18.7, typecheck, test suite, dan format. Tidak ada klaim lulus sebelum run pada head terbaru selesai. PR #177 tetap Draft; `main` tidak disentuh.

### Payment Refund — koreksi ekspektasi entitlement multi-peserta (2026-12-31)

- CI pada head `44005c1` menjalankan migrasi PostgreSQL, lint, build, dan typecheck dengan sukses; satu PostgreSQL integration test refund gagal karena assertion masih mengharapkan nilai refund bruto paid share Rp1.000.000.
- Koreksi fixture assertion menjadi Rp500.000: paid share peserta Rp1.000.000 dikalikan kebijakan H-13..H-7 sebesar 50%. Alokasi FIFO DP Rp500.000 per peserta tetap dipertahankan; assertion bisnis tidak dilonggarkan.
- Menunggu CI ulang pada head koreksi; status belum dianggap terverifikasi.

### Payment Refund — normalisasi nominal pada response service (2026-12-31)

- CI #5641 pada head `63d1ed47ab56553126585639e952c4b019eb8daf` kembali lulus migration PostgreSQL, seluruh SQL/schema assertions, lint, build API/web, browser flows yang tersedia, backup/restore runtime, dan typecheck; test suite gagal hanya pada assertion `secondRefund.requestedAmount`.
- Nilai aktual response service adalah string integer Rupiah `500000`, sedangkan assertion mengharapkan `500000.00`. Perbaikan hanya menyesuaikan representasi response assertion; pemeriksaan database `numeric` tetap mengharapkan `500000.00`, dan nominal hak refund tetap Rp500.000.
- CI #5643 pada exact head `463ca17c1dbbaf023f19cf4a6fe542b321a090bb` menyelesaikan seluruh migration PostgreSQL, SQL/schema assertions, lint, build, typecheck, dan test suite; test refund multi-peserta serta konkurensi lulus. Satu-satunya kegagalan workflow adalah `rush format:check` pada tracker ini karena jarak kosong setelah dua heading Payment Refund.
- Formatting tracker diperbaiki mengikuti konvensi Markdown Prettier dengan menambahkan baris kosong setelah kedua heading. CI exact-head berikutnya tetap diperlukan untuk memverifikasi seluruh workflow; belum dinyatakan lulus.

### Payment Refund Payout — audit kematangan lifecycle (2026-12-31)

- **Komponen yang tersedia:** backend memiliki daftar Refund/attempt, pembuatan attempt exact-approved-amount, idempotency, status UNKNOWN, retry setelah FAILED terkonfirmasi, completion SUCCEEDED/FAILED, proof upload privat, dan pembacaan proof dengan audit. Frontend `RefundManagementView` menyediakan alur operasional attempt, upload proof, mark UNKNOWN, dan pencatatan hasil. Permission payout dan proof-read dipisahkan.
- **Guard database:** migration `20261225160000_refund_payout_lifecycle` mengikat RefundPayout ke approved amount/currency, attempt aktif PENDING/UNKNOWN, proof intent exact-attempt yang UPLOADED/CLAIMED, asset REFUND_PROOF/RESTRICTED/CLEAN, serta transisi Refund APPROVED→PROCESSING→APPROVED/PAID. SQL behavior test `refund_payout_lifecycle_behavior.sql` menguji exact amount, proof claim, UNKNOWN success, FAILED retry, dan mismatch.
- **Unit evidence:** `refund-payout.service.spec.ts` menguji create attempt, cancellation approval, exact amount, proof intent, UNKNOWN blocking, success, UNKNOWN external verification, dan retry setelah FAILED. Ini belum membuktikan perilaku transaksi nyata PostgreSQL untuk service.
- **Gap terkonfirmasi saat audit awal:** belum ada service-level PostgreSQL integration untuk `RefundPayoutService` dan belum ditemukan browser E2E khusus payout/refund. SQL behavior test dan unit test tidak menggantikan pembuktian transaksi service pada PostgreSQL nyata.
- **Integration yang kini ditambahkan:** suite PostgreSQL refund menggunakan Booking/participant/cancellation/refund yang dibuat melalui alur service nyata; `RefundPayoutService` memakai Prisma/PostgreSQL sungguhan, sedangkan hanya dependency storage/runtime yang tidak dipakai pada skenario ini yang diisolasi. Test menjalankan dua create attempt bersamaan dengan idempotency key berbeda dan memastikan tepat satu berhasil; replay key pemenang mengembalikan response yang sama tanpa membuat attempt kedua; attempt UNKNOWN menahan retry; penyelesaian UNKNOWN tanpa external verification ditolak; setelah kegagalan diverifikasi, Refund kembali APPROVED dan retry baru mendapat nomor attempt berikutnya. Fixture tambahan tidak menonaktifkan trigger/FK untuk skenario payout.
- **Batas coverage yang masih terbuka:** integration baru belum mengeksekusi jalur proof upload/claim sampai Refund PAID; browser E2E alur Admin payout dan proof permission isolation juga belum dibuat. Kedua hal tersebut tetap menjadi tindak lanjut. Tidak ada perubahan kebijakan refund/payout atau pengiriman transfer otomatis.
- **Verifikasi:** CI #5645 pada exact HEAD sebelum perubahan ini SUCCESS 79/79 langkah. CI #5648 menemukan strict-nullability pada akses indeks idempotency key; koreksi non-null assertion saja belum cukup karena `createAttempt` menginferensikan hasil replay idempotency sebagai `unknown`, sehingga `created.attemptId` tetap gagal typecheck. Test kini memberi tipe eksplisit pada response canonical `createAttempt` yang memang dibentuk service. Koreksi test-only ini tidak mengubah production code atau skenario bisnis. Menunggu CI exact-HEAD terbaru; integration belum dinyatakan lulus.

### Payment Refund Payout — koreksi guard pemulihan retry (2026-12-31)

- CI #5652 pada exact HEAD `c80a3ef2367bb68986b7984f31c49ab973322497` melewati 75 dari 79 langkah; satu-satunya langkah gagal adalah `Test all Rush projects`. Integration test payout menemukan bahwa setelah attempt UNKNOWN dinyatakan FAILED dengan verifikasi eksternal, service mengembalikan Refund dari PROCESSING ke APPROVED, tetapi trigger keputusan peserta lama menolak transisi itu karena bukan REQUESTED.
- Akar masalah: trigger `participant_refund_decision_guard` memperlakukan pemulihan lifecycle payout sebagai keputusan awal Refund peserta. Jalur REQUESTED → APPROVED/REJECTED tetap harus mewajibkan actor, timestamp, reason, dan exact approved amount.
- Migration forward-only `20261231100000_refund_payout_retry_decision_guard` memperjelas pemisahan: PROCESSING → APPROVED dilewatkan oleh guard keputusan peserta, sementara guard lifecycle payout yang terpisah tetap mensyaratkan seluruh attempt terminal, minimal satu FAILED, dan tidak ada payout kanonis. Tidak mengubah aturan refund, nominal, atau kelayakan; tidak mengubah jalur keputusan REQUESTED.
- Integration test yang sama tetap membuktikan UNKNOWN tidak dapat diselesaikan tanpa external verification, lalu setelah verifikasi gagal valid Refund kembali APPROVED dan retry mendapat nomor attempt berikutnya. Perlu CI exact-HEAD baru untuk membuktikan migration dan integration bersama-sama; belum dinyatakan lulus.
- PR #177 tetap OPEN/DRAFT; branch remediation saja, `main` tidak disentuh.

### Payment Refund Payout — CI format correction (2026-12-31)

- CI #5655 (run 52825175794) completed with all checks except Check repository formatting passing; Rush reported only apps/backend/testing/integration/modules/payment/refund-creation.postgres.integration.spec.ts.
- The workflow artifact was corrected to include the target file in both the diff and copy allowlists. Applied the exact Prettier output generated by the repository CI environment: constructor call, concurrent Promise.allSettled mapping, and idempotent replay call formatting only. No runtime behavior or payout policy changed.
- Temporary artifact collection changes in .github/workflows/ci.yml are diagnostic-only and are reverted after obtaining the formatted file. Next acceptance is a fresh CI run on the final branch head, including formatting, full Rush tests, and PostgreSQL 18.7 migration/assertion checks.

### Payment Refund Payout — CI format correction follow-up (2026-12-31)

- CI #5660 mengonfirmasi seluruh pemeriksaan selain `rush format:check` lulus; Prettier hanya meminta satu perubahan pada pemetaan `Promise.allSettled` di integration test refund dan penghapusan satu baris kosong berlebih sebelum heading tracker.
- Kedua perubahan diterapkan sesuai output Prettier CI. Tidak ada perubahan perilaku aplikasi, skema, aturan refund, maupun payout.
- Pengumpulan artifact diagnostik sementara sudah dikembalikan ke allowlist normal dalam commit `b3a27f58`; penerimaan akhir menunggu CI exact-HEAD setelah koreksi format dan pembersihan workflow.

### Booking PII — persetujuan keyed substring search dan fondasi indeks (2026-12-31)

- Owner menyetujui rancangan final SecuritySpecification.md §9.1.1 sebagai dasar implementasi keyed substring search Booker dan peserta.
- Tahap fondasi menambahkan normalisasi nama NFKC/case-insensitive, whitespace normalization, distinct Unicode code-point 3-gram, dan HMAC-SHA-256 dengan domain separation untuk application, key version, dan purpose. Search key tetap di luar database dan wajib tepat 32 byte; konfigurasi tidak valid fail closed.
- Migration forward-only menambahkan tabel token terpisah untuk Booker dan peserta, FK ON DELETE CASCADE, validasi key version/gram size/hash length, unique constraint per subject, serta lookup index. Tabel tidak menyimpan nama atau n-gram plaintext.
- **Backfill dan sinkronisasi awal:** command `booking:pii-name-search:backfill` memproses ciphertext Booker/peserta secara batch, mengganti token per subject/key-version dalam transaksi, dan aman dijalankan ulang. Checkout menulis token dalam transaksi yang sama ketika search key aktif; tanpa konfigurasi active key, pencarian tetap belum diaktifkan dan checkout tidak dipaksa bergantung pada key baru. Data dengan nama plaintext tetapi tanpa ciphertext membuat backfill berhenti fail-closed. Perluasan consumer Admin belum dilakukan; perlu ditambahkan verifier coverage/akurasi, candidate intersection + decrypt verification, cursor pagination dan scan budget, audit perubahan nama lain, rotasi/restore tests, lalu consumer cutover. Tidak ada plaintext fallback setelah cutover.
- **Verifikasi:** unit test normalisasi, distinct grams, domain separation, konfigurasi key, query minimum, dan kesiapan key opsional ditambahkan. Backfill memeriksa ulang token yang tersimpan terhadap hasil HMAC per subject dalam transaksi yang sama. CI pertama pada commit fondasi berhasil melewati migration PostgreSQL 18.7, lint, build, typecheck, dan test suite; kegagalan format pada service baru sudah diperbaiki. CI exact-HEAD terbaru tetap menjadi gerbang acceptance.
