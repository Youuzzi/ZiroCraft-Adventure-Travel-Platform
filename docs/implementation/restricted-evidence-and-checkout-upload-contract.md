# Restricted Evidence dan Checkout Upload Contract V1

> Status: kontrak engineering SG-001 yang telah direkonsiliasi dengan Prisma model, PostgreSQL migration, dan API contract yang merged ke `main` melalui PR #40. Ini bukan klaim bahwa perubahan telah deployed ke production; object-storage/scanner adapters dan public runtime belum diimplementasikan.

## 1. Keputusan produk dan batasan

> Desain kanonis untuk field checkout, keamanan sesi, target binding, transaksi/idempotency, batas unggahan awal, dan kompatibilitas migration: [Desain SG-001 — Booking dan Checkout Publik V1](./sg-001-booking-public-checkout-design.md). Jika kontrak ini berbeda dari desain SG-001 terperinci, rekonsiliasikan sebelum implementasi; kedua dokumen bukan bukti infrastruktur telah dideploy.

- Public checkout V1 tidak memerlukan akun pelanggan, login pelanggan, OTP pelanggan, participant invitation link, atau halaman pengisian peserta terpisah.
- Booker mengisi data Booker dan seluruh peserta pada satu checkout website. Setiap peserta memiliki satu form dan record tersendiri; satu Booker-level attestation pada checkout mencakup seluruh data peserta.
- Semua field wajib dan bukti KTP yang diwajibkan harus lengkap serta lolos validasi sebelum Booking dibuat.
- Foto KTP adalah Restricted Evidence. Foto KTP tidak pernah menjadi MediaAsset, CMS media, Catalog media, Payment proof, atau public URL.
- Browser boleh mengunggah langsung ke private object storage menggunakan upload authorization sementara dari backend. URL bertanda tangan hanya transport teknis di dalam sesi website; tidak dikirim melalui WhatsApp/email dan bukan participant intake link atau payment link.
- Akun pelanggan adalah pengembangan terpisah di masa depan. Tidak ada akun pelanggan yang diperlukan untuk V1.

## 2. Domain ownership

### 2.1 Permanent business records

- Booking adalah aggregate pemesanan yang dibuat saat checkout berhasil.
- BookingParticipant adalah satu orang peserta yang terdaftar pada Booking.
- RestrictedEvidenceRecord adalah metadata permanen bukti privat setelah Booking berhasil dan file di-claim ke peserta yang tepat.
- MediaAsset hanya untuk media milik domain Media/CMS/Catalog/Payment/Finance sesuai purpose classification SG-008. KTP tidak boleh direferensikan oleh relasi MediaAsset.

Field peserta SG-001, attestation tingkat Booker, PublicCheckoutContext, CheckoutParticipantSlot, TemporaryRestrictedUpload, dan binding RestrictedEvidenceRecord telah digabung ke Prisma schema/migration saat ini melalui PR #40. Gunakan Prisma schema terkini, Data Dictionary PostgreSQL, dan spesifikasi runtime SG-001 sebagai sumber kebenaran; uraian kesenjangan field sebelum PR #40 sudah tidak berlaku dan migration field peserta tidak boleh dibuat ulang.

### 2.2 Ephemeral checkout state

Booking belum ada ketika peserta mengisi formulir dan mengunggah KTP. Karena itu sistem membutuhkan state sementara yang tidak berpura-pura menjadi Booking:

- Checkout context/session: konteks anonim sementara untuk satu proses checkout. Tidak mewakili akun pelanggan atau identitas terverifikasi.
- Participant slot: slot opaque yang dibuat server untuk setiap peserta dalam checkout context. Slot 1/2/3 bukan identitas bisnis permanen.
- Temporary restricted upload: catatan upload sementara yang mengikat object key privat, checkout context, participant slot, checksum, scan state, expiry, dan status claim.
- Nama, NIK, alamat KTP, tanggal lahir, dan binary KTP tidak boleh ditaruh dalam log atau metadata audit. Hindari menyimpan PII pada temporary upload row; data peserta dikirim dan divalidasi pada submit checkout.

Nama model/tabel berikut adalah rekomendasi schema yang dipilih untuk rancangan V1 (belum dimigrasikan):

1. **PublicCheckoutContext** — satu anonymous checkout context; menyimpan context_token_hash, participant_count, status (ACTIVE/COMPLETED/EXPIRED/REVOKED), expires_at, created_at, updated_at. Cookie credential disimpan dalam bentuk hash saja; context ID bukan credential.
2. **CheckoutParticipantSlot** — satu row per peserta; menyimpan checkout_context_id, slot_number, created_at. UNIQUE(checkout_context_id, slot_number). Slot ID opaque dan tidak berisi PII.
3. **TemporaryRestrictedUpload** — satu upload attempt; menyimpan participant_slot_id, evidence_type, storage_key opaque, expected/actual MIME, size/checksum, upload_status (AUTHORIZED/UPLOADED/CLAIMED/EXPIRED/REVOKED/DELETING/DELETED), scan_status (PENDING/CLEAN/REJECTED/ERROR), terminal scan provenance (`scan_completed_at`, `scanner_engine`, `scanner_version`, `scan_result_code`), expires_at, claimed_at, pinned storage object version/generation, delete_reserved_at, deleted_at, claimed_evidence_record_id UNIQUE, created_at/updated_at. Terminal scan outcomes require trusted server-generated provenance; PENDING requires all provenance fields null. Satu slot boleh memiliki riwayat attempt REJECTED/EXPIRED, tetapi hanya satu active/CLEAN unclaimed intent per evidence_type pada satu waktu. V1 allowlist hanya `KTP_FRONT`; `KTP_BACK` tidak diminta atau diterima pada V1 dan hanya dapat ditambahkan melalui perubahan kebijakan serta kontrak versi berikutnya.

Relasi yang diwajibkan: PublicCheckoutContext 1:N CheckoutParticipantSlot; CheckoutParticipantSlot 1:N TemporaryRestrictedUpload; TemporaryRestrictedUpload 0..1 RestrictedEvidenceRecord setelah claim. Constraint/partial unique index mencegah dua active upload untuk kombinasi slot+evidence_type yang sama dan satu upload di-claim ke lebih dari satu evidence record. PublicCheckoutContext bukan customer account dan tidak berelasi ke User/Booker identity.

## 3. End-to-end upload dan checkout lifecycle

### Phase A — Create checkout context

1. Browser meminta checkout context ketika customer memulai checkout.
2. Backend membuat context acak berentropi tinggi, expiry terbatas, dan participant slot opaque sesuai jumlah peserta. Context diikat ke checkout kind dan typed target (Departure untuk Open Trip atau PrivateTripOffer untuk Private Trip); target/count tidak dapat diubah setelah context dibuat.
3. Context credential disimpan pada browser dengan cookie aman (Secure, HttpOnly, SameSite sesuai deployment) atau mekanisme setara yang tidak mengekspos token pada URL. Cookie hanya dikirim ke API checkout; semua state-changing checkout requests memvalidasi Origin allowlist dan CSRF protection sesuai security contract. Context ID di path adalah locator, bukan credential. Public endpoints tetap rate-limited.
4. Server mengikat semua slot dan upload intents pada context tersebut. Client tidak boleh memilih/menebak object key atau mengubah slot milik context lain. participant_count dan slot membership immutable selama context aktif. Jika jumlah peserta berubah, revoke context lama dan buat context/slot baru; frontend mempertahankan slot ID pada form peserta saat urutan UI berubah.
5. Context bukan login, tidak membuat customer account, dan tidak membuktikan identitas hukum Booker/peserta.

### Phase B — Upload KTP untuk satu slot peserta

1. Browser meminta upload authorization ke backend dengan context aktif, slot peserta, evidence_type yang diizinkan, metadata file, ukuran, MIME yang diharapkan, dan checksum bila tersedia.
2. Backend memvalidasi context belum kedaluwarsa, slot memang milik context, jumlah upload sesuai kebijakan, file type/size allowlist, rate limit, dan tidak ada upload aktif yang bertentangan.
3. Backend membuat upload intent dan object key acak yang hanya berlaku untuk satu objek di private quarantine storage.
4. Backend memberikan short-lived, write-only upload authorization (misalnya presigned PUT). Authorization dibatasi pada object key, method, content length/type/checksum yang didukung storage provider, dan expiry. Tidak ada read/list permission. Storage CORS hanya mengizinkan origin website NUN, method/header yang diperlukan, dan tidak mengirim cookie ke object storage; upload URL tidak boleh masuk Referer, analytics, atau log. Object version/generation atau mekanisme immutable quarantine copy harus dipin saat verifikasi agar signed PUT yang masih hidup tidak dapat mengganti file setelah scanner menyatakan CLEAN. Setelah diverifikasi, hanya cleanup workload yang boleh menghapus object; scanner hanya read. Nonaktifkan auto-expiry lifecycle rule pada prefix quarantine bersama karena penghapusan wajib melalui state DB.
5. Browser mengunggah file langsung ke storage. Object tidak mempunyai public ACL dan tidak dapat dibaca dari CMS/public website.
6. Backend memverifikasi object benar-benar ada dan metadata/checksum/size sesuai intent; jangan mempercayai callback browser sebagai bukti upload berhasil.
7. Scanner tepercaya memindai object di quarantine. Status scan untuk TemporaryRestrictedUpload: PENDING, CLEAN, REJECTED, ERROR. Scanner timeout/error tetap blocked dan tidak dianggap CLEAN. Kegagalan scanner tetap pending/blocked, bukan dianggap clean.
8. Upload baru dapat dipakai checkout bila status CLEAN. File invalid/rejected tidak dapat di-claim; customer dapat mengunggah ulang sesuai retry policy.

Upload authorization adalah URL teknis sementara, bukan link untuk mengisi data peserta. Jangan menyimpan URL bertanda tangan di database, audit log, analytics, atau application log.

### Phase C — Submit Booking

1. Browser mengirim satu request checkout berisi Booker, participants[], pilihan perjalanan, departure, Meeting Point, package/add-ons, dan referensi opaque upload intent untuk slot peserta masing-masing.
2. Backend memvalidasi jumlah participants[] sama dengan participantCount, seluruh required fields lengkap, satu Booker-level attestation tersedia, dan setiap upload intent milik context+slot yang benar.
3. Backend memvalidasi ulang status scanner CLEAN, object existence, checksum/size, belum expired, belum claimed, serta satu upload tidak dipakai dua peserta.
4. Backend menjalankan satu database transaction untuk membuat Booking, seluruh BookingParticipant, snapshot, allocation, payment obligation, history/audit/outbox/idempotency records sesuai Booking transaction contract, RestrictedEvidenceRecord untuk file wajib, dan status temporary upload menjadi CLAIMED.
5. Permanent RestrictedEvidenceRecord menunjuk object key privat yang sama setelah claim; file tidak dipindahkan ke bucket publik atau MediaAsset. Bila provider memerlukan copy/move, operasi itu harus menjadi staged workflow eksplisit dengan retry/reconciliation; jangan menganggap object storage ikut dalam transaksi SQL.
6. Setelah commit sukses, context/upload intents ditutup dari pemakaian ulang. Customer tetap di website NUN untuk langkah pembayaran.

### Phase D — Failure, retry, expiry

| Failure | Required behavior |
|---|---|
| Upload PUT gagal/terputus | Intent tidak dianggap complete; retry hanya untuk authorization/object key yang masih valid atau intent baru |
| Object ada tetapi metadata/checksum tidak cocok | Reject/quarantine; tidak dapat dipakai checkout |
| Scanner unavailable/error | Tetap blocked PENDING_SCAN/error; jangan fail-open |
| Scanner menolak file | Tandai REJECTED, cegah claim, izinkan retry upload |
| Checkout validation gagal sebelum SQL transaction | Tidak membuat Booking; file CLEAN tetap sementara dan dapat dipakai ulang selama context valid |
| SQL transaction rollback | Tidak ada Booking/participant/evidence claim parsial; upload tetap temporary dan retryable |
| Commit berhasil tetapi browser kehilangan response | Idempotency key mengembalikan Booking yang sama; jangan membuat Booking/peserta/evidence duplikat |
| Object storage dan DB tidak sinkron | Reconciliation worker mendeteksi orphan/missing object; jangan membuka object |
| Context/upload kedaluwarsa | Tidak dapat digunakan lagi; cleanup worker menghapus temporary object dan metadata sesuai retention/hold rules |
| Booking berhasil, cleanup berjalan | CLAIMED object tidak boleh dihapus temporary cleanup worker |

Object cleanup harus idempotent, retryable, dan tidak menghapus file yang sudah di-claim atau berada dalam legal hold. Gunakan grace period dan reconciliation sebelum penghapusan permanen. Untuk menutup race claim-vs-cleanup, worker terlebih dahulu melakukan conditional transition pada row `TemporaryRestrictedUpload` dari EXPIRED/REVOKED ke `DELETING` setelah mengunci row, memastikan belum CLAIMED dan tidak ada Legal Hold. Hanya setelah reservation itu commit worker boleh menghapus exact object version di storage, lalu menandai `DELETED`. Booking claim hanya menerima UPLOADED + CLEAN + belum expired + belum claimed dan harus gagal jika status DELETING/DELETED. Jika claim commit lebih dulu, cleanup tidak dapat reserve row; jika cleanup reserve lebih dulu, claim ditolak. Kegagalan delete tetap DELETING untuk retry; jangan mengubahnya kembali menjadi claimable. Worker cleanup tidak mengunci Departure/Booking dan tidak boleh mengambil lock dalam urutan terbalik. Baseline engineering SG-001 adalah 10 MiB per gambar, JPEG/PNG saja (HEIC dinonaktifkan pada V1), 12.000 pixel maksimum per sisi/40 megapixel total, otorisasi upload 15 menit, context idle 30 menit/absolute 2 jam, upload intent 15 menit atau sampai context kedaluwarsa (mana yang lebih dahulu), dan cleanup grace 24 jam. Seluruh batas wajib berasal dari satu konfigurasi dan diterapkan konsisten pada backend, storage, scanner, UI, serta test. Nilai tersebut merupakan kontrak desain, bukan klaim runtime sudah aktif.

## 4. Data protection dan storage controls

- Bucket/container restricted tidak public; block public access dan public ACL.
- Encryption at rest dengan key management terpisah dari secret aplikasi; TLS in transit.
- Object key opaque/random; jangan gunakan nama, NIK, booking reference, atau nama file asli sebagai object key.
- Simpan original filename hanya bila diperlukan; sanitasi dan batasi akses metadata.
- Validate actual file signature/content, bukan hanya extension atau browser MIME.
- Allowlist format image yang benar-benar dibutuhkan; reject executable/polyglot/unsupported content.
- Batas ukuran, dimensi, jumlah upload per slot/context, checksum, dan timeout enforced di backend serta storage policy.
- Scanner harus berasal dari komponen tepercaya. Scanner timeout/error tidak berarti file aman.
- No public CDN, public bucket, public ACL, CMS gallery, static asset path, atau anonymous GET untuk Restricted Evidence.
- Download hanya melalui authorization decision dan short-lived access; jangan expose storage key atau permanent object URL.
- NIK/identity reference disimpan encrypted at rest; tidak di plaintext logs, search index umum, audit payload, analytics, atau error telemetry.
- Health/allergy notes juga PII sensitif dan hanya ditampilkan sesuai purpose/permission.

## 5. Admin search, RBAC, and evidence viewing

### 5.1 Search diperbolehkan, tetapi tidak global secara default

Admin/staff dengan grant yang sesuai boleh menemukan evidence melalui konteks operasional yang sah, misalnya Booking reference, participant reference, atau Departure/manifest yang menjadi scope tugasnya.

Search V1 tidak menyediakan global listing seluruh KTP, pencarian NIK plaintext, bulk export, atau enumerasi lintas Booking/Departure. Search result hanya mengembalikan metadata minimum: evidence reference, evidence type, participant/booking reference yang sudah di-scope, scan/retention state, dan timestamp yang diperlukan. Pencarian nama peserta/nomor WhatsApp hanya boleh dilakukan bila actor juga memiliki participant.pii.read dan query tetap dibatasi ke Booking/Departure scope yang boleh diaksesnya. NIK tidak menjadi search key.

### 5.2 Separate permissions

Permission code dan role-to-permission mapping merupakan kontrak desain ZiroCraft. NUN menetapkan staf nyata yang memerlukan akses berdasarkan tugasnya. Jangan memberi seluruh permission ini otomatis kepada setiap role bernama Admin.

| Permission | Allowed operation | Required boundary |
|---|---|---|
| evidence.intake | Terima/claim Restricted Evidence melalui Booking/worker flow | Service/use-case only; valid context, scan CLEAN, retention policy |
| evidence.restricted.search | Cari metadata evidence | Booking/participant/Departure scope; tidak mengembalikan binary/storage key |
| evidence.restricted.metadata.read | Baca metadata satu evidence | Subject/Booking scope; PII tetap masked kecuali permission terpisah |
| evidence.restricted.file.read | Buka/download file KTP | Explicit subject scope, fresh step-up, reason, audit, short-lived read authorization |
| evidence.disclose | Disclosure ke pihak berwenang | Legal basis, recipient, subject scope, reason, approval/audit sesuai policy |
| participant.pii.read | Baca PII peserta yang diperlukan | Booking/Departure scope; data minimization |
| participant.identity.read_full | Baca identitas penuh/NIK | Fresh step-up, reason, explicit audit; no bulk access |

Jika legacy evidence.restricted.read masih ada pada seed/branch lama, migrasikan secara eksplisit ke permission search, metadata-read, dan file-read sebelum runtime implementation; jangan diam-diam mengartikan satu grant sebagai ketiganya. Permission evaluation tetap default-deny.

### 5.3 UI and query behavior

- Dashboard menyediakan pencarian dari halaman Booking, detail peserta, dan manifest Departure.
- Query API selalu memerlukan resource context dan melakukan authorization sebelum membaca metadata sensitif.
- Search endpoint tidak menerima unbounded query, unrestricted pagination, atau arbitrary export.
- Result list tidak memuat image thumbnail atau pre-signed GET URL.
- File view action menjalankan ulang authorization saat file dibuka; akses metadata sebelumnya tidak cukup.
- File access authorization menghasilkan short-lived read-only URL atau proxied stream. Prefer proxied stream bila praktis; jika signed GET digunakan, TTL sangat singkat, scope satu object, tidak dicatat di log, dan tidak dapat dipakai untuk list/write.
- CMS Editor, Catalog Editor, Finance-only, manifest-only, dan public visitor tidak memperoleh Restricted Evidence access hanya karena dapat membaca modul mereka.
- NUN menentukan staf/role yang memperoleh grant tersebut; system tidak menyamakan jabatan Admin dengan akses seluruh KTP.

### 5.4 Audit requirements

Catat minimal: actor/service identity, action (SEARCH, METADATA_READ, FILE_ACCESS_GRANTED, FILE_ACCESS_DENIED, DISCLOSE), evidence/subject reference, related Booking/Departure scope, timestamp, request/correlation ID, outcome, purpose/reason, step-up context, dan recipient/legal-basis reference bila relevan.

Jangan catat binary file, NIK plaintext, full KTP address, signed URL, storage credentials, raw checkout token, atau full request body. Audit failure pada akses file/disclosure harus fail closed. Audit search/access harus cukup untuk investigasi tanpa menggandakan PII.

## 6. SG-008 — MediaAsset is not Restricted Evidence

SG-008 menangani MediaAsset purpose/domain classification untuk aset media lintas CMS, Catalog, Payment, Refund, dan Finance. RestrictedEvidenceRecord tetap jalur terpisah.

- MediaAsset.purpose adalah domain/purpose owner, server-assigned, NOT NULL, dan immutable. Lima nilai yang sudah diterapkan pada main via SG-008 PR #46: CMS_CONTENT, CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT.
- CMS_CONTENT mencakup GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia; CATALOG_CONTENT mencakup ProductMedia dan TravelProductRevisionMedia. Payment, Refund, dan Finance memakai purpose bukti masing-masing.
- visibility tetap menjelaskan PUBLIC/PRIVATE/RESTRICTED delivery visibility.
- scan_status tetap menjelaskan hasil quarantine/scanning.
- Ketiganya adalah kontrol terpisah dan tidak saling menggantikan.
- CMS/Catalog media list dan attach hanya boleh melihat purpose yang diizinkan.
- Payment proof, Refund payout proof, dan Expense attachment harus memiliki purpose masing-masing dan tidak bisa dipasang sebagai CMS content.
- KTP tidak boleh memiliki MediaAsset row atau menggunakan cms.media.* permission.
- DB constraints/association guards harus mencegah cross-purpose association, bukan hanya filter frontend/API.
- Public delivery hanya untuk asset dengan purpose CMS_CONTENT atau CATALOG_CONTENT, visibility PUBLIC, scan CLEAN, dan terikat ke published revision valid milik domain yang sesuai.
- SG-008 migration dan purpose/association guards sudah diterapkan pada main. Jangan membuat ulang purpose column, MediaAssetUploadIntent, atau trigger yang sudah ada.
- Sebelum runtime media diaktifkan, lakukan read-only preflight pada target DB/storage yang terisi dan verifikasi object-store/scanner/CDN/KMS adapter. Ambiguous provenance, missing objects, checksum mismatch, atau cross-purpose reuse yang belum diselesaikan harus menghentikan aktivasi. OPERATIONAL_PRIVATE tetap tidak diizinkan sampai ada asosiasi Operations/Crew nyata.

## 7. Existing schema baseline and runtime security gates

1. Field peserta SG-001, Booker-level attestation, checkout context/slot, temporary upload, dan binding RestrictedEvidenceRecord sudah tersedia pada Prisma/migration melalui PR #40. Jangan membuat ulang migration schema tersebut.
2. Token context hanya disimpan sebagai hash; Context ID adalah locator, bukan credential autentikasi. Runtime wajib menegakkan aturan ini pada penanganan cookie, log API, dan telemetry.
3. Identifier slot yang diterbitkan server bersifat opaque dan unik dalam satu checkout context; setiap upload intent harus terikat pada context dan slot peserta yang sesuai.
4. Runtime upload intents must pin object key/version, expiry, MIME/size/checksum, upload/scan state, claim state, and claimed evidence reference.
5. Existing PostgreSQL constraints enforce slot/evidence uniqueness and one-time claim boundaries; retain PostgreSQL integration/catalog assertions when changing related Prisma/SQL.
6. Pembuatan Booking melakukan claim setiap upload wajib yang CLEAN dan membuat RestrictedEvidenceRecord secara atomik; kegagalan transaksi SQL tidak boleh meninggalkan Booking/evidence claim parsial.
7. Cleanup hanya boleh memilih record expired/revoked yang belum di-claim; evidence berstatus CLAIMED atau berada dalam Legal Hold tidak boleh dihapus.
8. Sebelum mengaktifkan runtime storage/scanner, jalankan preflight DB/object-store pada target berisi data, verifikasi versi object/checksum yang immutable, dan uji perilaku retry/rekonsiliasi. CI terhadap DB kosong bukan bukti kesiapan lingkungan target.
9. Kegagalan/ketidaktersediaan scanner harus fail-closed; browser atau penyelesaian upload saja tidak boleh menandai upload sebagai CLEAN.
10. Guard purpose/asosiasi MediaAsset SG-008 sudah digabung melalui PR #46; RestrictedEvidence tetap menjadi subsistem terenkripsi yang terpisah dan tidak boleh dialirkan melalui MediaAsset.

Model Prisma dan migration SG-001 sudah digabung ke main melalui PR #40. Perubahan schema berikutnya mewajibkan pembaruan Prisma, SQL, Data Dictionary/DDL, serta catalog/integration assertion PostgreSQL secara bersamaan.

## 8. Acceptance and security test contract

- Anonymous checkout tanpa akun/login/OTP dapat membuat checkout context.
- Context/slot tidak dapat ditebak, dipakai lintas context, atau dialihkan ke slot peserta lain.
- Expired context dan upload authorization ditolak.
- Signed upload authorization hanya PUT satu object, bounded content type/length/checksum, no GET/list, dan expiry enforced.
- Object tidak dapat diakses dari public website/CDN/CMS.
- Spoofed MIME, extension mismatch, oversized file, malformed image, duplicate object, checksum mismatch, dan scanner rejection ditolak.
- Scanner timeout/unavailable tidak fail-open.
- Checkout tiga peserta mengirim checkoutParticipantSlotId + satu ktpUploadIntent per required evidence_type untuk setiap participant; backend memastikan kedua ID menunjuk slot yang sama. Reordering form tidak boleh menukar binding; swapping slot/upload ditolak. Perubahan participantCount memerlukan context/slot baru.
- Missing/duplicate upload untuk required KTP menolak checkout sebelum commit.
- Concurrent finalize dengan idempotency key sama hanya membuat satu Booking dan satu evidence association per participant.
- SQL rollback tidak meninggalkan Booking/participant/evidence claim parsial; temporary upload tetap retryable.
- Cleanup tidak menghapus CLAIMED evidence; expired unclaimed orphan dibersihkan idempotently.
- Race test membuktikan hanya satu yang menang antara claim Booking dan reservation DELETING; object exact-version tidak dihapus jika CLAIMED/Legal Hold, dan retry delete tidak membuat row kembali claimable.
- CMS list/search tidak dapat menemukan Restricted Evidence.
- User dengan evidence.restricted.search saja tidak dapat membaca metadata detail/binary bila permission terpisah tidak ada.
- Metadata read tidak otomatis mengizinkan file read.
- File read memerlukan subject scope, fresh step-up, reason, short-lived access, dan AuditEvent.
- Finance/CMS/Catalog/manifest-only roles tidak dapat mengakses KTP tanpa explicit grants.
- No bulk evidence export/global search by default; denial dan allowed access auditable.
- Audit payload/logs tidak berisi NIK, file binary, signed URL, atau storage secret.
- SG-008 purpose cross-association dan public delivery guards diverifikasi dengan PostgreSQL catalog/integration tests.

## 9. Implementation boundaries

1. Kontrak SG-001 beserta rujukan API, authorization, data-traceability, schema, dan readiness telah direkonsiliasi melalui PR #40 dan audit dokumentasi repository; perubahan kontrak berikutnya wajib memperbarui seluruh artefak tersebut secara bersamaan.
2. Pemetaan purpose SG-008 dan database association guard telah diimplementasikan melalui PR #46 dan direkonsiliasi terhadap relasi MediaAsset saat ini. Setiap asosiasi MediaAsset baru memerlukan purpose guard yang sesuai dan PostgreSQL catalog/integration assertion.
3. Pemisahan Restricted Evidence/MediaAsset saat ini tidak memerlukan migration baru. Jangan membuat ulang schema yang sudah ada; pertahankan state Restricted Evidence sementara secara terpisah dari klasifikasi purpose MediaAsset.
4. Implementasikan storage/scanner adapter setelah schema, provider-neutral port, secrets, lifecycle, dan failure behavior disetujui.
5. Jangan klaim runtime readiness sampai code, PostgreSQL tests, security tests, storage/scanner integration, dan CI evidence tersedia.
