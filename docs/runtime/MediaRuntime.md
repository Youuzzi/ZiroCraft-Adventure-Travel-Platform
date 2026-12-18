# Spesifikasi Media Runtime

> Kontrak runtime Media V1 untuk instalasi per klien: persistent local filesystem, ClamAV, safe variants, PostgreSQL-guarded public delivery, dan MediaCleanupWorker. Dokumen ini membedakan mode lokal, adapter provider opsional, generic retention, Finance archive, serta gerbang deployment.

## 1. Otoritas dan sumber kebenaran

Urutan otoritas:
1. [Desain Isolasi Purpose Media CMS SG-008 V1](../security/MediaAccessRules.md).
2. [Spesifikasi Implementasi Runtime CMS](./CMSRuntime.md).
3. [Kontrak API CMS/Catalog](../api/CMSCatalogAPI.md).
4. [Matriks Otorisasi Backend](../security/AccessControl.md), [Kontrak Integrasi Modul Backend](../architecture/ModuleContracts.md), dan [Spesifikasi Pengujian Backend](../testing/TestingStrategy.md).
5. Prisma schema dan migration history pada repository; definisi field, constraint, dan DDL dimiliki D4.
6. Dokumen ini untuk urutan runtime netral vendor dan rincian operasional.

Ketidaksesuaian dengan sumber yang lebih tinggi harus menghentikan pekerjaan dan diajukan sebagai usulan perubahan. Jangan mengubah taksonomi purpose, visibility, ownership, batas API, constraint schema, atau kontrak permission secara diam-diam.

## 2. Cakupan dan hal yang tidak dikerjakan

### Termasuk
- Port infrastruktur media bersama dan lifecycle metadata.
- Pembuatan upload intent, completion, attachment/claim, read, dan delivery yang dibatasi domain.
- Private quarantine storage, versi objek immutable, verifikasi server, pemindaian malware terautentikasi, dan perilaku fail-closed.
- Gerbang delivery publik CMS/Catalog dan cache invalidation.
- Claim bukti/lampiran terbatas Payment/Refund/Finance.
- Cleanup, retensi, retry, rekonsiliasi, observability, dan runbook keamanan.
- Perilaku integrasi frontend melalui kontrak API khusus domain yang sudah ada.

### Tidak termasuk
- Endpoint upload/list/attach publik generik `/media`.
- Purpose, visibility, ownership, storage key, scan status, atau public URL yang dipilih client.
- Penyimpanan atau delivery KTP/RestrictedEvidence melalui MediaAsset.
- Delivery publik bukti pembayaran atau lampiran expense.
- Nama bucket, header, SDK, atau URL CDN spesifik vendor pada kontrak API.
- Aktivasi production sebelum preflight target, verifikasi provider/scanner, gerbang keamanan, dan bukti E2E.

## 3. Kebijakan purpose dan visibility kanonis

Purpose V1 yang diizinkan hanya:
- `CMS_CONTENT`
- `CATALOG_CONTENT`
- `PAYMENT_PROOF`
- `REFUND_PROOF`
- `EXPENSE_ATTACHMENT`

`OPERATIONAL_PRIVATE` dikecualikan sampai ada asosiasi Operations/Crew nyata. `PUBLIC_CONTENT` bukan purpose MediaAsset yang diizinkan. RestrictedEvidenceRecord untuk dokumen identitas/evidence peserta tetap merupakan subsistem terenkripsi terpisah; NUN V1 tidak mengumpulkan foto KTP.

| Purpose | Domain pemilik | Visibility bawaan | Delivery publik |
|---|---|---|---|
| CMS_CONTENT | CMS | PRIVATE secara default; PUBLIC hanya setelah MakeMediaPublic | Hanya CLEAN + PUBLIC + latch NULL + direferensikan revision publikasi aktif + usage yang diizinkan |
| CATALOG_CONTENT | Catalog | PRIVATE secara default; PUBLIC hanya setelah MakeMediaPublic | Hanya CLEAN + PUBLIC + latch NULL + direferensikan revision publikasi aktif + usage yang diizinkan |
| PAYMENT_PROOF | Payment | RESTRICTED | Tidak pernah |
| REFUND_PROOF | Refund/Payment | RESTRICTED | Tidak pernah |
| EXPENSE_ATTACHMENT | Finance | RESTRICTED | Tidak pernah |

Server menentukan purpose dan visibility dari domain use case serta target resource yang terautentikasi. Browser tidak dapat memilih atau menimpanya. Purpose immutable setelah dibuat. Perubahan visibility memerlukan otorisasi domain pemilik dan harus menjaga invariant publikasi.

## 4. Arsitektur runtime logis

Gunakan NestJS modular monolith dan Prisma/PostgreSQL yang sudah dipilih. Batas berikut merupakan tanggung jawab logis, bukan kewajiban membuat satu endpoint atau satu generic media module per purpose.

| Komponen/port logis | Tanggung jawab |
|---|---|
| MediaStoragePort | Membuat target upload privat satu objek; memverifikasi versi objek immutable; membaca byte tepat untuk scan; menghapus versi tepat secara idempoten; menyediakan referensi delivery opaque |
| MediaScanPort / Worker | Memindai versi objek tepat yang telah diverifikasi; mengautentikasi identitas worker; menghasilkan outcome final dan provenance |
| MediaAssetRepository | Menyimpan/membaca metadata, purpose, visibility, asosiasi owner/target; tidak pernah mengekspos credential atau raw key |
| MediaIntentService | Menegakkan lifecycle intent dan binding purpose/target; mengoordinasikan pemanggilan domain |
| MediaDeliveryService | Menegakkan purpose, visibility, state CLEAN, `public_delivery_blocked_at IS NULL`, revision publikasi, usage role, dan resource scope |
| Outbox / Cleanup Worker | Pekerjaan scan, penghapusan, retry, dan rekonsiliasi yang durable |
| Domain application service | CMS, Catalog, Payment, Refund, dan Finance memiliki pembuatan intent, attach/claim, dan otorisasi |

### 4.1 Kontrak operasi MediaStoragePort

Port storage menyediakan operasi provider-neutral berikut untuk application service dan worker domain. Nama operasi adalah kontrak logis; detail SDK, URL, header provider, bucket, dan credential tetap berada pada adapter.

| Operasi | Input utama | Output | Batas |
|---|---|---|---|
| `createUploadIntent` | Server-generated key, content type, max bytes, expiry | Upload target, required headers, expiry, uploadIntentId | Satu objek ke private quarantine; capability berumur pendek dan write-only. |
| `verifyUploadedObject` | Storage key, expected size/checksum/type | Verified object metadata dan pinned version | Server-side HEAD/read; client tidak dapat menyatakan upload valid atau CLEAN. |
| `readObjectForScan` | Storage key + pinned object version | Byte stream | Worker-only dengan credential terbatas; tidak tersedia untuk domain caller. |
| `getDeliveryReference` | Storage key, allowed variant, owner/revision context | Opaque delivery reference/URL | Hanya setelah purpose, scan, visibility, latch, published association, usage role, dan resource scope lolos. |
| `deleteObject` | Storage key + exact object version | Deletion result | Hanya setelah reference/retention/Legal Hold checks dan reservation; gunakan Outbox/retry, jangan hapus versi yang ambigu. |

Pemanggilan storage dan scanner eksternal harus dilakukan di luar transaksi PostgreSQL. Gunakan Outbox untuk menjembatani state database yang sudah commit dengan pekerjaan provider asinkron. Jangan menahan row lock selama network call.

## 5. Arah engineering netral vendor yang telah diterima

Baseline deployment NUN V1 menggunakan satu VPS/deployment dengan persistent local filesystem. Adapter provider-neutral dipertahankan sebagai batas teknis, tetapi provider eksternal bukan prasyarat V1.

1. **Penyimpanan:** V1 menggunakan filesystem lokal pada persistent directory di luar release aplikasi. File quarantine dan derived tetap privat; tidak ada static directory atau public bucket. Upload bersifat create-only, object version dipatok dari SHA-256, dan read/delete memeriksa versi tepat.
2. **Pemindaian:** MediaScanWorker mendukung ClamAV daemon lokal melalui INSTREAM. Hanya identitas scanner khusus yang dapat menetapkan CLEAN/REJECTED/QUARANTINED dan provenance. Timeout, outage, response rusak, atau hasil tidak pasti tetap fail-closed.
3. **Pemrosesan gambar:** MediaVariantWorker menggunakan `jpeg-js` dan `pngjs` untuk JPEG/PNG. Sumber diverifikasi berdasarkan object version/checksum; dimensi dan pixel dibatasi; EXIF dihapus dan orientasi dinormalisasi. Output `PUBLIC_THUMBNAIL` dan `PUBLIC_DISPLAY` berupa PNG, tetapi tetap disimpan di prefix privat.
4. **Public delivery:** V1 tidak membutuhkan CDN eksternal. Backend menyajikan safe variant melalui `GET /public/media/:mediaAssetId/:profile/:objectVersion`. Setiap request memeriksa ulang publication pointer, asosiasi owner, purpose, visibility, scan state, latch, dan exact variant version melalui PostgreSQL. Respons `no-store`; invalidasi gateway eksternal menjadi no-op pada mode lokal. Bukti/lampiran keuangan dan Restricted Evidence tidak pernah memakai route publik.
5. **Keamanan penyimpanan:** signing key capability disimpan sebagai secret environment; filesystem tidak menjadi document root. Enkripsi disk/backup dan rotasi secret menjadi tanggung jawab deployment VPS yang harus diverifikasi sebelum go-live. KMS eksternal bukan prasyarat Media Runtime V1.
6. **Monitoring dan pemulihan:** siapkan pemantauan disk, filesystem, API/DB, scan backlog, retry/dead-letter, cleanup, dan backup/restore. Jangan mencatat PII, byte evidence, secret, capability, signed URL, atau raw storage key.
7. **Retensi:** policy configurable per kategori/purpose. Legal Hold memblokir penghapusan; durasi, dasar hukum, approver, dan approval reference harus berasal dari keputusan NUN/pemilik legal, bukan asumsi engineering.

## 6. Gerbang preflight provider dan target

Sebelum aktivasi pada VPS NUN:

1. Jalankan preflight read-only pada database target berisi data; CI database kosong bukan pengganti preflight target.
2. Tetapkan persistent directory di luar release aplikasi, ownership/permission minimum, kapasitas disk, dan larangan static exposure.
3. Provision login PostgreSQL khusus scanner, variant, delivery manager, public read, dan cleanup sesuai hak masing-masing; jangan memakai login API umum untuk worker.
4. Konfigurasikan `MEDIA_STORAGE_ADAPTER=local`, `MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, `MEDIA_STORAGE_PUBLIC_BASE_URL`, ClamAV, dan seluruh database URL worker yang diperlukan.
5. Verifikasi HTTPS, reverse-proxy upload limit, timeout/streaming, serta larangan cache pada route public media.
6. Uji restart worker/API, backup/restore filesystem bersama database, disk penuh, permission salah, ClamAV tidak tersedia, dan retry cleanup.
7. Jalankan alur upload → scan → variants → publish → public read → unpublish → cleanup pada environment staging/VPS dengan data uji. Catat bukti tanpa menyimpan secret atau raw storage key.

Provider storage/scanner/CDN hanya perlu dipilih jika NUN kelak memutuskan berpindah dari baseline lokal; keputusan tersebut harus melalui perubahan arsitektur dan uji staging tersendiri.

Jangan menyimpulkan provider hanya dari SDK yang sudah ada di repository. Pemilihan vendor merupakan keputusan infrastruktur terpisah dan tidak membuka kembali desain purpose/schema/API yang telah ditetapkan.

## 7. Kebijakan file dan verifikasi

Gunakan satu konfigurasi policy server-side bersama. Petunjuk UI, validasi API, storage capability, scanner, dan test harus memakai policy efektif yang sama.

| Kelompok purpose | Format yang diizinkan | Batas maksimum |
|---|---|---|
| CMS_CONTENT / CATALOG_CONTENT | JPEG, PNG | 10 MiB; sisi gambar <= 12.000 px dan total <= 40 MP |
| PAYMENT_PROOF / REFUND_PROOF / EXPENSE_ATTACHMENT | JPEG, PNG, PDF | 10 MiB; PDF <= 20 halaman |

Tolak HEIC, SVG, GIF/gambar animasi, arsip, executable, file office bermacro, MIME/ekstensi tidak dikenal atau tidak cocok, file rusak, PDF berpassword atau mengandung active content, decompression bomb, dan ancaman scanner. Jangan mempercayai ekstensi filename atau MIME dari browser. Validasi byte dan format aktual di server. Hapus metadata EXIF/lokasi gambar dan buat safe image variant untuk delivery sesuai desain SG-008. Pipeline adapter/processing harus mempertahankan original immutable untuk verifikasi/scan, mencatat relasi derived variant, dan membuktikan bahwa delivery publik hanya menyajikan safe variant yang disetujui.

Baseline upload capability:
- 15 menit.
- Hanya satu objek.
- Write-only; tanpa list/read/overwrite.
- Object key dan versi/generation immutable dibuat server.
- Tidak ada public ACL.
- Capability yang kedaluwarsa setelah state UPLOADED terverifikasi tidak membatalkan objek yang sudah diverifikasi.
- Client tidak pernah menerima storage key, bucket URL, credential scanner, atau URL unduh permanen.

## 8. Lifecycle upload kanonis

### 8.1 Membuat intent

Domain-specific application use case mengotorisasi actor/resource/purpose dan memvalidasi metadata file/policy, lalu melakukan satu transaksi:
- Membuat MediaAsset berstatus PENDING_SCAN dengan storage key opaque dari server, purpose yang ditetapkan domain service, visibility awal PRIVATE, owner/target binding, dan metadata envelope immutable.
- Membuat MediaAssetUploadIntent berstatus AUTHORIZED serta actor-bound IdempotencyRecord.
- Menambahkan AuditEvent dan OutboxMessage `media.asset.upload_authorized.v1` dengan payload ID opaque saja.
- Commit sebelum meminta upload target create-only ke storage provider; capability tidak boleh overwrite objek yang sama.

Setelah commit, MediaStoragePort mengembalikan target upload write-only satu objek berumur pendek pada private quarantine. Jika pembuatan target gagal setelah commit awal, revoke intent dan tulis `media.asset.cleanup_candidate.requested.v1`; consumer wajib memuat ulang intent dan melakukan no-reference/no-hold preflight sebelum reservasi orphan cleanup. Retry dengan idempotency key dan payload sama mengembalikan intent logis yang sama dengan capability create-only baru atau conflict deterministik.

### 8.2 Memverifikasi completion

Endpoint complete khusus domain meminta server memverifikasi unggahan; endpoint tidak menerima klaim client sebagai bukti. Di luar transaksi DB:
- Verifikasi objek ada pada opaque key yang diharapkan.
- Pin versi/generation objek tepat.
- Baca byte aktual dan verifikasi ukuran, MIME, checksum, format, dan batas policy.
- Tolak overwrite/version ambiguity atau mismatch.
- Pastikan versi objek yang sama akan dipindai.

Kemudian dalam satu transaksi, lock intent lalu asset, ubah `AUTHORIZED -> UPLOADED`, pertahankan `PENDING_SCAN`, lalu tulis AuditEvent dan OutboxMessage `media.asset.scan_requested.v1` dalam transaksi yang sama. Payload Outbox hanya membawa `mediaAssetId`; consumer memuat ulang storage key, object version, MIME, ukuran, dan checksum dari MediaAsset sebelum memanggil scanner. Completion berulang dengan objek terverifikasi yang sama bersifat idempoten; byte/versi/checksum berbeda ditolak.

### 8.3 Pemindaian

Authenticated scanner worker membaca versi objek immutable tepat yang telah dipin. Worker dapat mengubah scan state menjadi CLEAN, REJECTED, atau QUARANTINED, dengan timestamp scan dari server, engine, version, dan result code. Error/timeout scanner tetap diblokir dan dapat dicoba ulang; tidak pernah menjadi CLEAN. Hanya dedicated scanner identity yang dapat mengubah scan status dan menetapkan `public_delivery_blocked_at` pada downgrade CLEAN → REJECTED/QUARANTINED jika visibility asset PUBLIC atau terdapat published revision association; role DB aplikasi biasa tidak dapat melakukan perubahan scanner tersebut. Perubahan scan state, delivery-revocation latch, `updated_at`, provenance, AuditEvent, dan OutboxMessage `media.asset.scan_state_changed.v1` harus disimpan atomik. Event membawa hanya asset ID, state transition, dan reference IDs minimum yang diperlukan untuk invalidasi; tidak memuat storage key, byte file, atau PII. Jika asset yang sudah dipublikasikan menjadi REJECTED/QUARANTINED, MediaDeliveryService menolak akses pada pemeriksaan PostgreSQL request berikutnya. Pada mode lokal tidak ada cache publik yang perlu dipurge; `no-store` mencegah penyimpanan respons oleh browser/proxy yang mematuhi header. Re-scan CLEAN tidak menghapus `public_delivery_blocked_at`; delivery hanya dapat dibuka kembali melalui MakeMediaPublic yang memerlukan otorisasi pemilik domain, fresh step-up, reason, expected version, idempotency, AuditEvent, dan OutboxMessage `media.asset.public_delivery_approved.v1`. Worker invalidation tetap digunakan pada mode provider.

### 8.4 Attach/claim

- CMS/Catalog hanya dapat attach asset CLEAN yang purpose dan owner/target-nya tepat untuk domain tersebut serta usage role yang diizinkan. TeamMemberProfile memakai relasi `TeamMemberProfileRevisionMedia` dan hanya menerima `CMS_CONTENT` dari database instalasi aktif, dan memvalidasi owner/revision; asset PRIVATE boleh berada pada draft; MakeMediaPublic memerlukan domain media-manager permission, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN + owner association valid, dan mempromosikan PRIVATE→PUBLIC serta menghapus latch/memperbarui `updated_at` dengan AuditEvent + OutboxMessage atomik. Publication/public delivery tetap wajib CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`. Owner harus ACTIVE dan `published_revision_id` harus menunjuk revision pemilik media sebelum public delivery.
- Payment/Refund/Finance hanya dapat claim purpose dan target domain tepat; claim satu kali harus atomik dengan asosiasi sumber.
- Claim bukti/lampiran keuangan tetap diblokir dengan retryable `MEDIA_SCAN_PENDING` sampai CLEAN. Jangan membuat asosiasi sumber atau menandai intent CLAIMED sebelum scan tepercaya.
- Purpose tidak dapat diubah agar asset cocok dengan domain lain. Unggah asset baru dengan purpose yang benar.
- Integritas asosiasi dan target ditegakkan oleh database constraint/trigger SG-008. Typed target `payment_exception_return_payout_attempt_id` mengikat bukti RETURN_FUNDS ke payout attempt yang tepat (M3B); typed binding `RefundPayoutException` mengikat proof ke exception terkait (M3B2). Completion/scanning menggunakan shared Media Runtime, sedangkan PaymentException RETURN_FUNDS dan Finance Expense attachment tetap memiliki integrasi domain tersendiri. Application service tetap harus memvalidasi dan mengembalikan domain error stabil.

## 9. Integrasi API domain

Pertahankan route dan DTO tepat seperti pada [Kontrak API CMS/Catalog](../api/CMSCatalogAPI.md) dan [Kontrak API Booking/Payment](../api/BookingPaymentAPI.md). Endpoint media generik tidak diizinkan.

| Domain | Jalur intent/completion/claim | Purpose | Visibility |
|---|---|---|---|
| CMS | `POST /admin/cms/media/upload-intents`, `POST /admin/cms/media/{mediaAssetId}/complete`, route list/read/attach yang tersedia; Team Directory attach melalui `PUT /admin/team-members/{id}/draft` | CMS_CONTENT | Ditentukan server |
| Catalog | `POST /admin/catalog/media/upload-intents`, `POST /admin/catalog/media/{mediaAssetId}/complete`, route list/read/attach yang tersedia | CATALOG_CONTENT | Ditentukan server |
| Payment | Tidak ada jalur upload pada NUN V1; transaksi Midtrans diakui dari callback/status provider tervalidasi. Upload intent + PaymentSubmission hanya generic manual-payment extension untuk instalasi lain dan tidak menjadi route NUN | PAYMENT_PROOF (generic extension only) | RESTRICTED |
| Refund | Refund payout-attempt proof upload intent dan alur completion payout-attempt | REFUND_PROOF | RESTRICTED |
| PaymentException RETURN_FUNDS | `POST /admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents`, lalu finalisasi payout attempt sukses dan resolution RETURN_FUNDS | REFUND_PROOF, target `payment_exception_return_payout_attempt_id` (M3B migration) | RESTRICTED |
| RefundPayoutException | `POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents`, lalu verify/reject | REFUND_PROOF, target `refund_payout_exception_id` (M3B2) | RESTRICTED |
| Finance | `POST /admin/finance/expenses/{expenseId}/attachment-upload-intents`, lalu route asosiasi attachment | EXPENSE_ATTACHMENT | RESTRICTED |

Bentuk request/response/error tepat tetap dimiliki dokumen API kanonis. Field yang hilang atau konflik semantik harus diajukan sebagai discrepancy kontrak, bukan dikarang pada frontend/runtime.

## 10. Delivery publik dan terbatas

### 10.1 CMS/Catalog publik

Delivery publik mensyaratkan seluruh kondisi:
- Purpose adalah CMS_CONTENT atau CATALOG_CONTENT.
- Visibility PUBLIC.
- Scan status CLEAN.
- Asset terasosiasi dengan revision/resource yang saat ini dipublikasikan. Untuk TeamMemberProfile, aggregate harus ACTIVE dan `published_revision_id` harus menunjuk tepat pada revision pemilik asosiasi.
- Usage role diizinkan oleh resource dan revision tersebut.
- Pemeriksaan authorization/publication terkini berhasil.

Asset draft, preview, unpublished, superseded, pending-scan, rejected, quarantined, private, detached, atau stale revision tidak pernah di-deliver secara publik. CMS dan Catalog tidak dapat list/read/attach asset milik domain satu sama lain.

### 10.2 Asset keuangan terbatas

`PAYMENT_PROOF` hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans. REFUND_PROOF dan EXPENSE_ATTACHMENT tetap merupakan attachment privat sesuai purpose. Ketiganya tidak pernah publik. Typed persistence PaymentException RETURN_FUNDS dimiliki M3B, sedangkan RefundPayoutException dan typed proof-nya dimiliki M3B2. Kontrak RefundPayoutException mencakup route upload intent/complete/verify/reject/read yang menggunakan Media Runtime bersama. Typed persistence untuk PaymentException RETURN_FUNDS atau purpose `EXPENSE_ATTACHMENT` tidak dengan sendirinya mendefinisikan route upload/scan/private-read domain tersebut. Jangan membuat migration additive duplikat untuk typed target yang sudah didefinisikan. Binary read tetap terpisah dari metadata read, memerlukan permission domain dan resource scope khusus, serta diaudit. Kembalikan akses baca berumur pendek hanya setelah otorisasi; jangan menyimpan atau mencatat signed read URL. Provider, staging, frontend, dan production operational readiness tetap memerlukan verifikasi terpisah.

### 10.3 Restricted Evidence

RestrictedEvidenceRecord bukan MediaAsset dan tidak dapat di-list, attach, search, atau deliver melalui subsistem ini. Tidak ada generic media query bersama yang boleh mengembalikannya. NUN V1 tidak memiliki upload foto KTP. Migration M1A (`20261212100000_m1a_sg001_ktp_cleanup`) mendefinisikan preflight fail-closed lalu penghapusan tabel `temporary_restricted_uploads` dan constraint KTP-specific yang dicakup migration tersebut. Jangan membuat migration cleanup kedua untuk mengulangi perubahan schema itu. Keberadaan migration dalam source tidak membuktikan populated-database preflight telah dijalankan pada setiap environment atau object storage historis telah diinventarisasi dan didisposisikan. Verifikasi database terisi dan object storage/provider tetap merupakan gerbang operasional sebelum deployment atau cleanup historis; lihat [Kontrak Input NIK dan Perlindungan Identitas](../security/SecurityRules.md).

## 11. Cleanup, retensi, dan pemulihan

Cleanup adalah operasi domain dengan state, bukan penghapusan bucket secara membabi buta:
1. Pilih intent berstatus EXPIRED atau REVOKED dalam batch terbatas. Intent UPLOADED harus lebih dahulu direvoke/dibatalkan oleh owner. Untuk asset UPLOADED, worker hanya memeriksa `RetentionAssignment.retained_until` yang telah dihitung dari policy dan start event yang disetujui; worker tidak menghitung grace period atau memakai `expires_at` sebagai retention due date.
2. Dalam transaksi DB, lock RetentionSubject (jika ada) → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent sesuai lock order, periksa ulang tidak ada source association (termasuk revision historis/published), tidak ada Legal Hold/hold uncertainty, dan object version dapat dibuktikan. Missing/ambiguous legacy hold mapping berarti quarantine/no-action. Finance archive worker memakai lock order terpisah RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset dan tidak mengunci UploadIntent atau source aggregate. Untuk object yang pernah terverifikasi, gunakan storage_object_version yang immutable. Untuk AUTHORIZED yang belum mencapai UPLOADED dan tidak memiliki pinned version, cleanup hanya boleh lanjut bila provider lookup membuktikan key tidak memiliki object; jika ditemukan object/version yang belum terverifikasi atau hasil lookup ambigu, quarantine/no-action. Untuk UPLOADED yang direvoke, gunakan `RetentionAssignment.retained_until`; bila policy menetapkan `uploaded_at` sebagai start event, perhitungan due date dilakukan saat assignment dibuat/disetujui.
3. Dengan lock UploadIntent → MediaAsset (setelah hold locks), set intent DELETING + intent.delete_reserved_at, MediaAsset.storage_delete_reserved_at, dan Outbox cleanup intent secara atomik. Jangan mengunci source aggregate atau association rows. Latch asset-wide dan intent-local memiliki fungsi berbeda. Setelah reservation commit, claim/association/delivery harus menolak asset tersebut. Jangan menahan DB lock selama I/O.
4. Sebelum destructive provider request pertama, lakukan transaksi final: ulangi pengecekan Legal Hold, dependency/association, exact pinned version, dan Outbox lease dengan lock order yang sama; set MediaAsset.storage_delete_started_at. Baru setelah commit hapus exact storage_object_version yang dipin; jangan menghapus key secara keseluruhan atau versi yang lebih baru. Retry memakai target versi dan deduplication identity yang sama.
5. Bila provider mengonfirmasi exact version sudah tidak ada (termasuk already-absent setelah lookup/verifikasi), tandai intent DELETED, isi deleted_at, dan isi MediaAsset.storage_deleted_at dalam transaksi DB; pertahankan kedua row sebagai tombstone non-PII.
6. Jika gagal/ambigu, pertahankan DELETING, storage_delete_reserved_at, dan storage_delete_started_at; jangan mengizinkan claim/association/read/delivery, dan retry/alert melalui Outbox. Reservation tidak dapat dibatalkan setelah commit, termasuk ketika provider request belum terkonfirmasi. Jangan menandai DELETED hanya berdasarkan timeout atau respons provider yang ambigu.
7. Rekonsiliasi inventaris object store terhadap metadata, pinned version, semua asosiasi, dan Legal Hold. Jika versi tidak dapat dibuktikan atau subject/hold tidak dapat di-resolve, quarantine/no-action.

Perlombaan claim dan cleanup harus memiliki satu pemenang yang dimediasi DB. Jika claim commit lebih dulu, reservasi penghapusan gagal. Jika reservasi penghapusan commit lebih dulu, claim gagal. Association CMS/Catalog juga harus mengunci MediaAsset dan menolak asset dengan intent DELETING/DELETED atau storage_deleted_at terisi. Legal Hold selalu memblokir penghapusan; hold yang tidak dapat diverifikasi berarti no-action. Cleanup DELETING/DELETED hanya untuk unclaimed orphan lifecycle, bukan untuk bukti Finance CLAIMED. Retensi bukti Finance mengikuti RETENTION-MEDIA-003 dan tidak dapat memakai cleanup orphan. Durasi retensi dan otorisasi penghapusan merupakan gerbang policy domain/legal, bukan hasil tebakan lifecycle storage.

Rollback harus menjaga konsistensi database dan memungkinkan retry aman. Jangan menghapus versi objek yang lebih baru atau objek yang sudah di-claim oleh sumber keuangan/revision publikasi. Orphan cleanup hanya boleh berupa laporan sampai keselamatannya terbukti.


### 11.1 Kontrak cleanup runtime

MediaCleanupWorker wajib menegakkan seluruh perilaku berikut:

- MediaCleanupWorker berjalan dengan `MEDIA_CLEANUP_DATABASE_URL` dan database identity khusus. Pada mode lokal, `MEDIA_STORAGE_ADAPTER=local` dan konfigurasi filesystem yang sama dengan API digunakan untuk exact-version delete; kredensial gateway storage eksternal tidak diperlukan.
- Worker hanya mengambil Outbox media.asset.cleanup_candidate.requested.v1, memvalidasi payload, dan memakai FOR UPDATE SKIP LOCKED dengan lease serta retry/dead-letter terbatas.
- Urutan lock adalah RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent → MediaAsset. Pemeriksaan Legal Hold diulang setelah MediaAsset terkunci untuk menutup perlombaan penyisipan hold.
- Penghapusan hanya dapat dimulai untuk intent EXPIRED/REVOKED yang belum diklaim, memiliki RetentionAssignment MEDIA_ASSET dengan tindakan DELETE yang telah melewati retained_until, tidak memiliki asosiasi CMS/Catalog/Finance, dan tidak memiliki Legal Hold aktif atau mapping hold yang ambigu.
- Reservation intent dan asset bersifat durable. Sebelum destructive provider call, worker mengulang pemeriksaan dan mengisi storage_delete_started_at. Claim/association/delivery harus tetap menolak asset setelah reservation.
- Pada mode lokal, invalidasi gateway adalah no-op karena public GET memeriksa PostgreSQL setiap request dan respons `no-store`. Pada mode provider, cache invalidation tetap harus diterima sebelum penghapusan. Safe variants dan source dihapus berdasarkan storage key serta object version tepat; hasil operasi yang ambigu tidak dianggap sukses. Tombstone intent dan asset ditulis hanya setelah seluruh penghapusan terkonfirmasi.
- Untuk intent REVOKED yang belum pernah mencapai UPLOADED dan tidak memiliki pinned version, gateway harus membuktikan bahwa quarantine key benar-benar tidak memiliki versi objek. Jika provider menemukan versi atau tidak dapat memastikan ketiadaan objek, cleanup berhenti tanpa menghapus apa pun.
- Migration menambahkan state intent DELETING/DELETED, reservation/tombstone timestamp, least-privilege grants, guard immutable, serta guard agar Legal Hold atau RetentionAssignment baru tidak dapat disisipkan setelah reservation.

Pada setiap deployment target, acceptance operasional minimum mencakup:

1. Jalur operasional untuk membuat RetentionSubject/RetentionAssignment dari keputusan policy legal yang telah disetujui, termasuk audit approval; worker tidak boleh mengarang durasi atau dasar hukum.
2. Penyelesaian dan pengujian integrasi lifecycle revoke untuk upload UPLOADED, perhitungan `retained_until` dari policy/start event yang disetujui, serta seluruh owner/domain yang dapat menghasilkan cleanup candidate.
3. E2E staging pada VPS untuk membuktikan filesystem persistent, ClamAV, pemrosesan gambar, public delivery, unpublish/revoke, exact-version cleanup, retry setelah partial delete, dan restore/rekonsiliasi.
4. Audit race/concurrency terhadap claim, association, Legal Hold, dan assignment retensi menggunakan PostgreSQL integration tests; unit test saja tidak cukup.


### 11.2 Latch penghapusan asset dan enforcement API/Outbox

Tiga field asset-wide `storage_delete_reserved_at`, `storage_delete_started_at`, dan `storage_deleted_at` adalah lifecycle gate yang dikelola server dan tidak dapat dibalik. Setiap upload completion, claim, attach, revision publish, MakeMediaPublic, dan public delivery harus memeriksanya kembali di bawah row lock MediaAsset setelah lock aggregate/attempt pemilik dan (bila relevan) UploadIntent. Nilai non-null pada salah satu field memblokir association/claim/promotion/public delivery baru. Tidak ada API, scanner, upload capability, atau Outbox replay yang boleh mengosongkan field tersebut. MakeMediaPublic hanya boleh mengubah `public_delivery_blocked_at`, yang merupakan safety latch scanner terpisah.

- Upload completion mem-pin exact object version di luar transaksi, lalu mengunci UploadIntent → MediaAsset dan menolak reservation/start/tombstone sebelum mengubah AUTHORIZED → UPLOADED.
- List/detail CMS/Catalog hanya mengembalikan metadata aman; tidak mengembalikan storage key/version, archive locator, atau object URL. Asset reserved, DELETING, atau tombstoned tidak dapat di-attach atau dipublikasikan.
- Internal Outbox commands: `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, dan `finance.evidence.original_delete.requested.v1`. Reservation dan event harus atomik; payload hanya berisi opaque IDs.
- Worker memuat ulang exact pinned version, tenant/purpose/scope, source references, archive generation, dan Legal Hold dari database. Copy/scan/delete I/O berjalan di luar DB lock. Worker memakai deterministic idempotency key serta DB-time lease/fencing token; stale worker tidak boleh commit state.
- Finance archive copy dan original deletion adalah dua event terpisah. VERIFIED archive dan post-copy hold/source-map check harus commit sebelum event original-delete diterbitkan. Sebelum delete, periksa ulang hold, exact version, source map, archive integrity, dan lease; commit `storage_delete_started_at` sebelum memanggil storage provider.
- Hasil operasi ambigu mempertahankan reservation dan retry pada versi yang sama. Outbox replay tidak dapat melewati guard atau menghapus lifecycle latch.
- Finance proof resolver hanya menyajikan live exact-pinned object sebelum delete-start. Setelah delete-start, resolver hanya boleh menyajikan VERIFIED archive yang cocok dengan MediaAsset dan pinned source version; jika tidak, fail closed. Setelah `storage_deleted_at` terisi, live fallback dilarang.
- Permission source-scope, fresh MFA, reason/purpose, dan AuditEvent tetap wajib untuk private evidence access.

### 11.3 RetentionSubject, RetentionAssignment, dan Legal Hold

Migration `20261213110000_media_retention_assignments` mendefinisikan typed subject `MEDIA_ASSET` dan append-only assignment. Assignment menunjuk `DataRetentionPolicy` yang telah APPROVED, kategori `MEDIA_ASSET`, tindakan `DELETE`, dan memiliki approver serta approval reference.

- Subject/assignment hanya dapat dibuat oleh identity database `media_retention_manager`; cleanup worker hanya memperoleh SELECT.
- `retained_until` harus diisi eksplisit oleh proses berwenang. Engineering tidak menghitung dari TTL global, tidak menebak nilai `retention_days`, dan tidak mengaktifkan delete hanya karena waktu lewat.
- Subject/assignment bersifat immutable; koreksi membutuhkan policy/decision baru yang teraudit.
- Tanpa subject, assignment, policy aktif, atau approval reference yang sah, asset tidak eligible dan cleanup fail closed.
- Worker memeriksa RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset, association owner, source reference, dan Legal Hold sebelum reservation dan sebelum setiap destructive target.
- Legal Hold aktif, status hold tidak pasti, atau legacy mapping yang tidak dapat di-resolve berarti ON_HOLD/no-action. Hold juga berlaku pada archive representation.
- Penghapusan mencakup metadata, exact source object version, derived variants, CDN/cache/search/index, serta backup lifecycle melalui target Outbox yang sesuai. Assignment baru COMPLETED setelah seluruh target terkonfirmasi; backup yang belum expired bukan target yang telah terhapus.
- CMS_CONTENT/CATALOG_CONTENT mengikuti lifecycle publikasi dan policy yang disetujui. Tidak ada satu TTL global untuk semua purpose.

### 11.4 Batas Finance evidence dan archive target

Cleanup worker SG-008 tidak boleh memproses Finance evidence yang masih CLAIMED, termasuk REFUND_PROOF dan EXPENSE_ATTACHMENT. Retention bukti keuangan dimiliki Finance dan harus berdasarkan source policy yang disetujui serta trusted lifecycle event. Status Expense VOIDED atau payout terminal saja tidak membuktikan retensi finansial telah selesai.

Sebelum binary asli yang dipin dihapus, alur Finance target harus:
1. Membuat private archive generation yang immutable, encrypted, dan version-pinned.
2. Memverifikasi checksum, byte length, MIME, object version, dan archive key.
3. Memastikan typed source-FK map lengkap untuk semua sumber Finance yang masih mereferensikan MediaAsset.
4. Memastikan archive berstatus VERIFIED dan Legal Hold tidak aktif/ambigu.
5. Mempertahankan MediaAsset metadata tombstone serta seluruh FK pada Finance source rows.
6. Menghapus hanya exact original object version setelah second hold/dependency check.

Finance archive dan typed source map merupakan target additive yang memerlukan schema, runtime, policy, approval, dan acceptance tersendiri. Sampai seluruh prasyarat itu disepakati dan dipenuhi, Finance proof tetap no-action/quarantine dan tidak boleh dihapus oleh MediaCleanupWorker. Durasi dan dasar hukum retensi ditetapkan NUN/legal owner, bukan engineering.


## 12. Persyaratan keamanan dan privasi

- Purpose dan owner ditentukan server; purpose immutable.
- Least privilege: role aplikasi tidak dapat mengubah scan status; role scanner hanya dapat memperbarui field hasil scan; storage credential dibatasi berdasarkan operasi/prefix/object dan environment.
- Tidak ada public bucket/object ACL; browser tidak memiliki capability read/list/overwrite.
- Identitas worker terautentikasi dan provenance wajib untuk hasil scan.
- Secret tidak pernah masuk source, log, metadata DB, payload audit, atau client bundle.
- Batasi TTL, audience, method, object, dan content header signed URL.
- Validasi Origin/CSRF dan otorisasi pada endpoint domain.
- Cegah IDOR/cross-tenant/cross-domain read/write; gunakan resource scope dan exact target binding.
- Audit pembuatan/revoke intent, completion, hasil scan, attach/claim, restricted read, perubahan visibility, publish/unpublish, reservasi penghapusan, penyelesaian penghapusan, dan administrative override.
- Jangan mengekspos storage key, nama bucket, detail internal scanner, byte bukti, atau detail response provider sensitif pada DTO/error publik.
- Tetapkan prosedur rotasi key/secret, incident response, backup/restore, cache invalidation, dan provider outage sebelum go-live.

## 13. Urutan verifikasi dan aktivasi

Urutan berikut adalah dependency dan acceptance sequence, bukan checklist progres. Gunakan kembali komponen shared Media Runtime yang memenuhi kontrak; jangan membuat adapter, worker, migration, atau service duplikat. Status implementasi dan bukti per environment dicatat hanya pada T — [Progress Implementasi](../implementation/ImplementationProgress.md).

1. Jalankan preflight read-only database target berisi data dan buat manifest storage berversi; karantina atau hentikan proses untuk objek hilang, checksum mismatch, versi ambigu, atau provenance tidak diketahui.
2. Verifikasi adapter contract tests untuk mode lokal yang dipilih. Adapter provider storage/scanner/CDN hanya dibangun dan diuji jika instalasi secara eksplisit memilih mode provider.
3. Provision dan verifikasi filesystem persisten lokal, exact-version storage, ClamAV, autentikasi worker, serta retry fail-closed pada environment target.
4. Uji lifecycle intent, completion/byte verification, scan queue/worker, Outbox, safe variants, cleanup, dan pencegahan kebocoran storage key melalui integration/E2E pada environment target.
5. Pastikan batas CMS Page, Team Directory, Media Library CMS/Catalog, SiteConfiguration/Navigation/FAQ/Gallery, dan Catalog Destination/TravelProduct tetap mengikuti owner domain masing-masing; jangan memindahkan tanggung jawab Catalog ke Media Runtime.
6. Uji integrasi RefundPayoutException proof upload/completion/scanning/read melalui shared Media Runtime. PaymentException RETURN_FUNDS dan Finance Expense attachment tetap merupakan scope domain terpisah; implementasikan hanya sesuai API/permission/acceptance masing-masing, tanpa migration target duplikat.
7. Uji public delivery lokal: hanya asset CMS/Catalog CLEAN, PUBLIC, terikat revision aktif, dan memenuhi usage role yang dapat dikirim; setiap request memeriksa PostgreSQL dan memakai `no-store`. Cache invalidation worker hanya digunakan pada mode provider/cache eksternal.
8. Lengkapi acceptance test security, concurrency, migration/catalog, adapter, API, dan E2E lintas domain; hasil harus terikat pada SHA yang diuji.
9. Validasi aktivasi per environment: persistent storage, scanner, reverse proxy/no-store, secret, monitoring, kapasitas, retensi/Legal Hold, backup/restore, recovery, dan runbook. Production/merge gate tetap memerlukan review dan otorisasi terpisah.

UI media library/unggahan frontend harus mengikuti kontrak API khusus domain setelah DTO dan error semantics stabil. UI tidak boleh menetapkan purpose/status sebagai fakta otoritatif atau melewati completion/scanning server-side; detail interaksi UI berada pada [Spesifikasi Integrasi Frontend](../frontend/FrontendGuide.md).

### 13.1 Future generic retention dan Finance archive activation gates — bukan cleanup MediaAsset V1

Urutan berikut hanya berlaku untuk target generic Booking/Participant retention, Finance archive/source-map, dan original-object deletion masa depan; bukan perluasan otomatis scope cleanup MediaAsset V1. Setiap target memerlukan keputusan policy, schema, permission, acceptance, dan persetujuan tersendiri:

1. Run M0 read-only inventory of MediaAsset/UploadIntent, CMS/Catalog associations, every Finance source FK consumer, Outbox, Retention/Legal Hold, provider object versions, and backup metadata. Record quarantined/unresolved rows; no mutation.
2. Apply additive expand migration hanya untuk generic typed Retention/Legal Hold linkage dan Finance archive/source-map yang telah disetujui, setelah seluruh source dependencies tersedia. Jangan membuat migration duplikat untuk MediaAsset lifecycle fields/latches atau MediaAsset-only RetentionSubject/Assignment yang sudah didefinisikan pada kontrak schema. Reuse existing Outbox table dan keep seluruh producer/worker generic baru disabled sampai gate selesai.
3. Validate the upgrade path against a populated copy of the supported prior schema, not only an empty PostgreSQL database. Run catalog assertions for every field, nullability, FK/delete action, composite FK, CHECK, partial index, trigger, and function dependency. Resolve violations only through deterministic approved mapping; otherwise quarantine.
4. Deploy compatible API code that rejects missing/unverified lifecycle provenance and enforces asset-wide latches. Verify upload/association/publish/MakeMediaPublic/public-delivery races before enabling API reservation producers.
5. Prove provider object-version pinning, private ACL, encryption/key reference and recovery, checksum/read-back, exact-version absence, and restore reconciliation. Unversioned legacy objects remain no-action.
6. Untuk target masa depan, aktifkan producer/consumer generic retention atau Finance archive-copy secara terpisah dengan allowlist kecil, concurrency terbatas, alert, dan dead-letter review. Gunakan lifecycle MediaAsset orphan-cleanup yang menjadi bagian kontrak V1; jangan membuat worker duplikat. Jangan gabungkan original-object deletion pada aktivasi pertama.
7. Enable Finance proof resolution from VERIFIED archive only after exact source-map completeness, source-specific authorization/MFA/reason/audit, and RETENTION-MEDIA-009 pass.
8. Enable original-object deletion only as a separate approval after archive verification, Legal Hold race tests, split-point restore drill, and exact-version provider deletion/absence proof. Set irreversible delete-start only after the final DB guard and immediately before external I/O.
9. After each stage, reconcile DB rows against object storage and Outbox states, record migration/artifact/commit/operator/outcome, and preserve quarantine on ambiguity.

A schema migration passing on an empty CI database does not prove populated-client safety. Rollback is forward recovery: never clear a committed asset deletion latch, delete a verified archive, detach Finance source FKs, or remove MediaAsset tombstones to restore an earlier application version.

## 14. Preflight operasional dan bukti aktivasi

Daftar ini menetapkan pemeriksaan teknis per environment sebelum Media Runtime diaktifkan; ini bukan katalog test ID kedua. Test ID, skenario terperinci, dan release acceptance dimiliki D10 — [Strategi Testing Backend](../testing/TestingStrategy.md). Status eksekusi, exact SHA, environment, dan tanggal verifikasi dicatat hanya pada T — [Progress Implementasi](../implementation/ImplementationProgress.md).

- Preflight read-only pada setiap DB target berisi data dan inventaris storage berversi.
- Storage adapter test untuk upload write-only, akses private, versi immutable, verifikasi byte aktual, read/delete versi tepat, penghapusan idempoten, dan perilaku outage.
- Scanner test untuk clean/rejected/quarantined, file rusak, timeout, outage, job duplikat, provenance, dan retry.
- DB test untuk purpose immutable, seluruh purpose/association guard, financial claim satu kali, source binding, publication gate, dan konkurensi cleanup/claim.
- Authorization test untuk setiap domain/purpose; kasus negatif lintas domain dan IDOR.
- Public delivery test untuk asset draft/stale/private/unscanned/rejected dan cache behavior per mode. Tambahkan race test publish-versus-scan-state transition: lock MediaAsset harus menghasilkan urutan serial yang deterministik; scan downgrade setelah publish menetapkan latch dan menutup delivery. Mode lokal membuktikan live PostgreSQL check + `no-store` tanpa cache purge; mode provider membuktikan invalidasi cache eksternal; CLEAN rescan tidak menghapus latch; hanya MakeMediaPublic yang membuka delivery kembali setelah policy/association check dan audit.
- Restricted financial read test dengan permission metadata/binary terpisah dan audit.
- Frontend test untuk progress upload, retry, expiry, pending scan, rejection, dan tidak ada purpose/status yang dikendalikan client.
- E2E test lintas workflow sumber CMS, Catalog, Payment, PaymentException, Refund, dan Finance.
- Runbook diuji untuk storage/scanner outage, scan macet, delete gagal, orphan object, cache leak, rotasi credential, dan pembatasan insiden.

## 15. Keputusan infrastruktur dan gerbang deployment

| Area | Kontrak V1 | Verifikasi sebelum aktivasi |
|---|---|---|
| Penyimpanan media | Persistent local filesystem pada direktori privat di luar release aplikasi; exact object version dan checksum menjadi identitas objek. | Permission minimum, kapasitas, persistensi restart, backup/restore, dan pemulihan pada VPS NUN. |
| Scanner | ClamAV lokal; hasil tidak pasti selalu fail-closed. | Daemon, pembaruan signature, timeout/outage, autentikasi worker, dan restart/retry. |
| Pemrosesan gambar | JPEG/PNG melalui pipeline lokal `jpeg-js`/`pngjs`; EXIF dinormalisasi/dihapus dan safe variant tetap privat. | File uji nyata, orientasi EXIF, batas ukuran/pixel, checksum, dan output staging. |
| Public delivery | Backend memeriksa PostgreSQL pada setiap request dan mengirim `no-store`; tidak bergantung pada CDN eksternal untuk mode lokal. | HTTP melalui reverse proxy; pastikan tidak ada cache browser/proxy yang melanggar kontrak. |
| Database dan object inventory | Preflight read-only dan manifest object berversi wajib sebelum operasi pada data legacy. | Read-only credential, manifest versi, checksum, serta rekonsiliasi object-to-row/association. |
| Retensi dan Legal Hold | Tidak ada TTL global. Destructive action memerlukan policy, approver, approval reference, `retained_until`, source mapping, dan hold check yang sah. | Persetujuan policy per kategori dan uji race/restore sebelum target retention/archive masa depan diaktifkan. |
| Monitoring | Pantau disk, API/DB, worker backlog, retry/dead-letter, cleanup, backup/restore, dan insiden. | Tentukan threshold, alert routing, operator, dan pemilik insiden pada setiap deployment. |

Butir tersebut merupakan gerbang implementasi/provider, bukan alasan untuk mengubah schema atau kontrak API SG-008 yang telah ditetapkan.

## 16. Dokumen terkait

- [Desain SG-008 V1](../security/MediaAccessRules.md)
- [Spesifikasi Implementasi Runtime CMS](./CMSRuntime.md)
- [Kontrak API CMS/Catalog](../api/CMSCatalogAPI.md)
- [Kontrak API Booking/Payment](../api/BookingPaymentAPI.md)
- [Matriks Otorisasi Backend](../security/AccessControl.md)
- [Spesifikasi Pengujian Backend](../testing/TestingStrategy.md)
- [Spesifikasi Integrasi Frontend SG-001 / SG-008](../frontend/FrontendGuide.md)
- [Provisioning Media Runtime](../operations/RuntimeSetup.md) — identitas database, konfigurasi worker, storage, scanner, variant, dan public delivery.
- [Spesifikasi Backup dan Recovery V1](../operations/BackupRecovery.md) — backup set, controlled restore, dan rekonsiliasi pasca-restore.
