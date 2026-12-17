# Spesifikasi Implementasi Runtime Media SG-008 V1

> Status: **Media Runtime SG-008 tersedia pada `main`, tetapi belum dinyatakan siap produksi.** `main` memiliki adapter filesystem lokal, upload capability dan exact-version storage, scanner ClamAV, pemrosesan JPEG/PNG menjadi safe variants, public delivery backend dengan pemeriksaan PostgreSQL per request, Media Cleanup Worker, Media Cache Invalidation Worker, serta MediaAsset retention assignment khusus `MEDIA_ASSET`. CI #3428 pada exact main SHA `65e13f52b537bfb7b213f3952837963a36d6e938` SUCCESS. Pengujian lokal mencakup upload, scan, variants, publikasi/pencabutan, dan cleanup. Populated DB/storage preflight, provisioning VPS, backup/restore, generic Booking/Participant retention, Finance archive, serta staging/production E2E tetap menjadi gerbang.

## 1. Otoritas dan sumber kebenaran

Urutan otoritas:
1. [Desain Isolasi Purpose Media CMS SG-008 V1](./cms-media-purpose-isolation-design.md).
2. [Spesifikasi Implementasi Runtime CMS](./cms-runtime-implementation-specification.md).
3. [Kontrak API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md).
4. [Matriks Otorisasi Backend](./backend-authorization-matrix.md), [Kontrak Integrasi Modul Backend](./backend-module-integration-contracts.md), dan [Spesifikasi Pengujian Backend](./backend-testing-specification.md).
5. Prisma schema dan migration terkini pada `main`, termasuk migration SG-008.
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

- CMS/Catalog hanya dapat attach asset CLEAN yang purpose dan owner/target-nya tepat untuk domain tersebut serta usage role yang diizinkan. TeamMemberProfile memakai `TeamMemberProfileRevisionMedia` yang tersedia pada `main` setelah PR #137 di-merge, hanya menerima `CMS_CONTENT` dari database instalasi aktif, dan memvalidasi owner/revision; asset PRIVATE boleh berada pada draft; MakeMediaPublic memerlukan domain media-manager permission, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN + owner association valid, dan mempromosikan PRIVATE→PUBLIC serta menghapus latch/memperbarui `updated_at` dengan AuditEvent + OutboxMessage atomik. Publication/public delivery tetap wajib CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`. Owner harus ACTIVE dan `published_revision_id` harus menunjuk revision pemilik media sebelum public delivery.
- Payment/Refund/Finance hanya dapat claim purpose dan target domain tepat; claim satu kali harus atomik dengan asosiasi sumber.
- Claim bukti/lampiran keuangan tetap diblokir dengan retryable `MEDIA_SCAN_PENDING` sampai CLEAN. Jangan membuat asosiasi sumber atau menandai intent CLAIMED sebelum scan tepercaya.
- Purpose tidak dapat diubah agar asset cocok dengan domain lain. Unggah asset baru dengan purpose yang benar.
- Integritas asosiasi dan target baseline ditegakkan oleh database constraint/trigger yang sudah digabung; typed target `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS tersedia pada `main` melalui M3B. Typed binding `RefundPayoutException` juga tersedia melalui M3B2. Upload completion/scanning dan private delivery proof untuk RefundPayoutException sudah terhubung ke shared Media Runtime pada `main`; PaymentException RETURN_FUNDS dan Finance Expense attachment tetap memerlukan integrasi domain tersendiri. Application service tetap harus memvalidasi dan mengembalikan domain error stabil.

## 9. Integrasi API domain

Pertahankan route dan DTO tepat seperti pada [Kontrak API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md) dan [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md). Endpoint media generik tidak diizinkan.

| Domain | Jalur intent/completion/claim | Purpose | Visibility |
|---|---|---|---|
| CMS | `POST /admin/cms/media/upload-intents`, `POST /admin/cms/media/{mediaAssetId}/complete`, route list/read/attach yang tersedia; Team Directory attach melalui `PUT /admin/team-members/{id}/draft` | CMS_CONTENT | Ditentukan server |
| Catalog | `POST /admin/catalog/media/upload-intents`, `POST /admin/catalog/media/{mediaAssetId}/complete`, route list/read/attach yang tersedia | CATALOG_CONTENT | Ditentukan server |
| Payment | Tidak ada jalur upload pada NUN V1; transaksi Midtrans diakui dari callback/status provider tervalidasi. Upload intent + PaymentSubmission hanya generic manual-payment extension untuk instalasi lain dan tidak menjadi route NUN | PAYMENT_PROOF (generic extension only) | RESTRICTED |
| Refund | Refund payout-attempt proof upload intent dan alur completion payout-attempt | REFUND_PROOF | RESTRICTED |
| PaymentException RETURN_FUNDS | `POST /admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents`, lalu finalisasi payout attempt sukses dan resolution RETURN_FUNDS | REFUND_PROOF, target `payment_exception_return_payout_attempt_id` (M3B migration) | RESTRICTED |
| RefundPayoutException | `POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents`, lalu verify/reject | REFUND_PROOF, target `refund_payout_exception_id` (M3B2 PR #133) | RESTRICTED |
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

`PAYMENT_PROOF` hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans. REFUND_PROOF dan EXPENSE_ATTACHMENT tetap merupakan attachment privat sesuai purpose. Ketiganya tidak pernah publik. Pada `main`, persistence typed untuk PaymentException RETURN_FUNDS tersedia melalui M3B, sedangkan RefundPayoutException dan typed proof-nya tersedia melalui M3B2. RefundPayoutException memiliki route upload intent/complete/verify/reject/read yang terhubung ke Media Runtime. Persistence PaymentException RETURN_FUNDS atau purpose `EXPENSE_ATTACHMENT` tidak membuktikan route upload/scan/private-read untuk kedua domain tersebut. Jangan membuat migration additive duplikat untuk typed target yang sudah ada. Binary read tetap terpisah dari metadata read, memerlukan permission domain dan resource scope khusus, serta diaudit. Kembalikan akses baca berumur pendek hanya setelah otorisasi; jangan menyimpan atau mencatat signed read URL. Provider, staging, frontend, dan production operational readiness tetap memerlukan verifikasi terpisah.

### 10.3 Restricted Evidence

RestrictedEvidenceRecord bukan MediaAsset dan tidak dapat di-list, attach, search, atau deliver melalui subsistem ini. Tidak ada generic media query bersama yang boleh mengembalikannya. NUN V1 tidak memiliki upload foto KTP. Source migration M1A (`20261212100000_m1a_sg001_ktp_cleanup`) pada `main` memuat preflight fail-closed lalu penghapusan tabel `temporary_restricted_uploads` dan constraint KTP-specific yang dicakup migration tersebut. Jangan membuat migration cleanup kedua untuk mengulangi perubahan schema itu. Keberadaan migration pada baseline tidak membuktikan migration atau populated-database preflight telah dijalankan pada setiap environment, atau bahwa object storage historis telah diinventarisasi dan didisposisikan. Verifikasi database terisi dan object storage/provider tetap merupakan gerbang operasional sebelum deployment atau cleanup historis; lihat [Kontrak Input NIK dan Perlindungan Identitas](identity-security-implementation-specification.md).

## 11. Cleanup, retensi, dan pemulihan

Cleanup adalah operasi domain dengan state, bukan penghapusan bucket secara membabi buta:
1. Pilih intent berstatus EXPIRED atau REVOKED dalam batch terbatas. Intent UPLOADED harus lebih dahulu direvoke/dibatalkan oleh owner; untuk asset UPLOADED, grace period dihitung dari uploaded_at, bukan expires_at.
2. Dalam transaksi DB, lock RetentionSubject (jika ada) → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent sesuai lock order, periksa ulang tidak ada source association (termasuk revision historis/published), tidak ada Legal Hold/hold uncertainty, dan object version dapat dibuktikan. Missing/ambiguous legacy hold mapping berarti quarantine/no-action. Finance archive worker memakai lock order terpisah RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset dan tidak mengunci UploadIntent atau source aggregate. Untuk object yang pernah terverifikasi, gunakan storage_object_version yang immutable. Untuk AUTHORIZED yang belum mencapai UPLOADED dan tidak memiliki pinned version, cleanup hanya boleh lanjut bila provider lookup membuktikan key tidak memiliki object; jika ditemukan object/version yang belum terverifikasi atau hasil lookup ambigu, quarantine/no-action. Untuk UPLOADED yang direvoke, grace period dihitung dari uploaded_at, bukan expires_at.
3. Dengan lock UploadIntent → MediaAsset (setelah hold locks), set intent DELETING + intent.delete_reserved_at, MediaAsset.storage_delete_reserved_at, dan Outbox cleanup intent secara atomik. Jangan mengunci source aggregate atau association rows. Latch asset-wide dan intent-local memiliki fungsi berbeda. Setelah reservation commit, claim/association/delivery harus menolak asset tersebut. Jangan menahan DB lock selama I/O.
4. Sebelum destructive provider request pertama, lakukan transaksi final: ulangi pengecekan Legal Hold, dependency/association, exact pinned version, dan Outbox lease dengan lock order yang sama; set MediaAsset.storage_delete_started_at. Baru setelah commit hapus exact storage_object_version yang dipin; jangan menghapus key secara keseluruhan atau versi yang lebih baru. Retry memakai target versi dan deduplication identity yang sama.
5. Bila provider mengonfirmasi exact version sudah tidak ada (termasuk already-absent setelah lookup/verifikasi), tandai intent DELETED, isi deleted_at, dan isi MediaAsset.storage_deleted_at dalam transaksi DB; pertahankan kedua row sebagai tombstone non-PII.
6. Jika gagal/ambigu, pertahankan DELETING, storage_delete_reserved_at, dan storage_delete_started_at; jangan mengizinkan claim/association/read/delivery, dan retry/alert melalui Outbox. Reservation tidak dapat dibatalkan setelah commit, termasuk ketika provider request belum terkonfirmasi. Jangan menandai DELETED hanya berdasarkan timeout atau respons provider yang ambigu.
7. Rekonsiliasi inventaris object store terhadap metadata, pinned version, semua asosiasi, dan Legal Hold. Jika versi tidak dapat dibuktikan atau subject/hold tidak dapat di-resolve, quarantine/no-action.

Perlombaan claim dan cleanup harus memiliki satu pemenang yang dimediasi DB. Jika claim commit lebih dulu, reservasi penghapusan gagal. Jika reservasi penghapusan commit lebih dulu, claim gagal. Association CMS/Catalog juga harus mengunci MediaAsset dan menolak asset dengan intent DELETING/DELETED atau storage_deleted_at terisi. Legal Hold selalu memblokir penghapusan; hold yang tidak dapat diverifikasi berarti no-action. Cleanup DELETING/DELETED hanya untuk unclaimed orphan lifecycle, bukan untuk bukti Finance CLAIMED. Retensi bukti Finance mengikuti RETENTION-MEDIA-003 dan tidak dapat memakai cleanup orphan. Durasi retensi dan otorisasi penghapusan merupakan gerbang policy domain/legal, bukan hasil tebakan lifecycle storage.

Rollback harus menjaga konsistensi database dan memungkinkan retry aman. Jangan menghapus versi objek yang lebih baru atau objek yang sudah di-claim oleh sumber keuangan/revision publikasi. Orphan cleanup hanya boleh berupa laporan sampai keselamatannya terbukti.


### 11.1 Implementasi cleanup runtime saat ini

Fondasi cleanup runtime pada branch ini telah mencakup:

- MediaCleanupWorker berjalan dengan `MEDIA_CLEANUP_DATABASE_URL` dan database identity khusus. Pada mode lokal, `MEDIA_STORAGE_ADAPTER=local` dan konfigurasi filesystem yang sama dengan API digunakan untuk exact-version delete; kredensial gateway storage eksternal tidak diperlukan.
- Worker hanya mengambil Outbox media.asset.cleanup_candidate.requested.v1, memvalidasi payload, dan memakai FOR UPDATE SKIP LOCKED dengan lease serta retry/dead-letter terbatas.
- Urutan lock adalah RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent → MediaAsset. Pemeriksaan Legal Hold diulang setelah MediaAsset terkunci untuk menutup perlombaan penyisipan hold.
- Penghapusan hanya dapat dimulai untuk intent EXPIRED/REVOKED yang belum diklaim, memiliki RetentionAssignment MEDIA_ASSET dengan tindakan DELETE yang telah melewati retained_until, tidak memiliki asosiasi CMS/Catalog/Finance, dan tidak memiliki Legal Hold aktif atau mapping hold yang ambigu.
- Reservation intent dan asset bersifat durable. Sebelum destructive provider call, worker mengulang pemeriksaan dan mengisi storage_delete_started_at. Claim/association/delivery harus tetap menolak asset setelah reservation.
- Pada mode lokal, invalidasi gateway adalah no-op karena public GET memeriksa PostgreSQL setiap request dan respons `no-store`. Pada mode provider, cache invalidation tetap harus diterima sebelum penghapusan. Safe variants dan source dihapus berdasarkan storage key serta object version tepat; hasil operasi yang ambigu tidak dianggap sukses. Tombstone intent dan asset ditulis hanya setelah seluruh penghapusan terkonfirmasi.
- Untuk intent REVOKED yang belum pernah mencapai UPLOADED dan tidak memiliki pinned version, gateway harus membuktikan bahwa quarantine key benar-benar tidak memiliki versi objek. Jika provider menemukan versi atau tidak dapat memastikan ketiadaan objek, cleanup berhenti tanpa menghapus apa pun.
- Migration menambahkan state intent DELETING/DELETED, reservation/tombstone timestamp, least-privilege grants, guard immutable, serta guard agar Legal Hold atau RetentionAssignment baru tidak dapat disisipkan setelah reservation.

Batas yang masih harus diselesaikan sebelum SG-008 dapat dinyatakan selesai:

1. Jalur operasional untuk membuat RetentionSubject/RetentionAssignment dari keputusan policy legal yang telah disetujui, termasuk audit approval; worker tidak boleh mengarang durasi atau dasar hukum.
2. Penyelesaian dan pengujian integrasi lifecycle revoke untuk upload UPLOADED, grace period berbasis `uploaded_at`, serta seluruh owner/domain yang dapat menghasilkan cleanup candidate.
3. E2E staging pada VPS untuk membuktikan filesystem persistent, ClamAV, pemrosesan gambar, public delivery, unpublish/revoke, exact-version cleanup, retry setelah partial delete, dan restore/rekonsiliasi.
4. Audit race/concurrency terhadap claim, association, Legal Hold, dan assignment retensi menggunakan PostgreSQL integration tests; unit test saja tidak cukup.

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

## 13. Urutan penyelesaian yang tersisa

Urutan ini adalah dependency/acceptance sequence, bukan status pekerjaan atau checklist progres. Status branch, PR, dan bukti per environment tetap dicatat terpisah.

1. Selesaikan preflight read-only database target berisi data dan buat manifest storage berversi; karantina atau hentikan proses untuk objek hilang, checksum mismatch, versi ambigu, atau provenance tidak diketahui.
2. Finalisasi kontrak `MediaStoragePort`/`MediaScanPort` dan adapter contract tests yang deterministik; jangan mengikat domain pada provider tertentu.
3. Implementasikan dan verifikasi storage/scanner adapter untuk mode yang dipilih, termasuk private quarantine, versi objek immutable, autentikasi scanner, serta retry fail-closed.
4. Selesaikan lifecycle shared Media Runtime: intent, verifikasi byte, scan queue/worker, Outbox, variant, cleanup, dan pencegahan kebocoran storage key.
5. Selesaikan API/service CMS dan Catalog dengan resource scope, attachment, publication, serta DTO/error contract yang sudah ditetapkan.
6. Selesaikan route/service proof dan attachment Payment, Refund, dan Finance dengan target binding tepat, claim satu kali, idempotency, audit, permission binary-read, dan scanning.
7. Selesaikan public delivery dan cache invalidation; hanya asset CMS/Catalog yang CLEAN, PUBLIC, terikat revision aktif, dan memenuhi usage role yang dapat dikirim.
8. Lengkapi acceptance test security, concurrency, migration/catalog, adapter, API, dan E2E lintas domain; hasil harus terikat pada SHA yang diuji.
9. Validasi aktivasi per environment: persistent storage, scanner, reverse proxy/no-store, secret, monitoring, kapasitas, retensi/Legal Hold, backup/restore, recovery, dan runbook. Production/merge gate tetap memerlukan review dan otorisasi terpisah.

UI media library/unggahan frontend harus mengikuti kontrak API khusus domain setelah DTO dan error semantics stabil. UI tidak boleh menetapkan purpose/status sebagai fakta otoritatif atau melewati completion/scanning server-side; detail interaksi UI berada pada [Spesifikasi Integrasi Frontend](./frontend-integration-specification.md).

## 14. Bukti penerimaan wajib sebelum aktivasi

- Preflight read-only pada setiap DB target berisi data dan inventaris storage berversi.
- Storage adapter test untuk upload write-only, akses private, versi immutable, verifikasi byte aktual, read/delete versi tepat, penghapusan idempoten, dan perilaku outage.
- Scanner test untuk clean/rejected/quarantined, file rusak, timeout, outage, job duplikat, provenance, dan retry.
- DB test untuk purpose immutable, seluruh purpose/association guard, financial claim satu kali, source binding, publication gate, dan konkurensi cleanup/claim.
- Authorization test untuk setiap domain/purpose; kasus negatif lintas domain dan IDOR.
- Public delivery test untuk asset draft/stale/private/unscanned/rejected dan cache invalidation. Tambahkan race test publish-versus-scan-state transition: lock MediaAsset harus menghasilkan urutan serial yang deterministik; scan downgrade setelah publish menetapkan latch, menutup delivery, dan mem-purge cache; CLEAN rescan tidak menghapus latch; hanya MakeMediaPublic yang membuka delivery kembali setelah policy/association check dan audit.
- Restricted financial read test dengan permission metadata/binary terpisah dan audit.
- Frontend test untuk progress upload, retry, expiry, pending scan, rejection, dan tidak ada purpose/status yang dikendalikan client.
- E2E test lintas workflow sumber CMS, Catalog, Payment, PaymentException, Refund, dan Finance.
- Runbook diuji untuk storage/scanner outage, scan macet, delete gagal, orphan object, cache leak, rotasi credential, dan pembatasan insiden.

## 15. Keputusan infrastruktur/operasional yang belum ditutup

| Keputusan | Status saat ini | Penutupan yang diperlukan |
|---|---|---|
| Penyimpanan media V1 | Baseline diputuskan: persistent local filesystem | Verifikasi permission, kapasitas, backup/restore, dan pemulihan pada VPS NUN |
| Scanner V1 | Implementasi ClamAV lokal tersedia | Uji daemon, pembaruan signature, timeout/outage, dan restart worker pada VPS |
| Pemrosesan gambar V1 | Implementasi `jpeg-js`/`pngjs` lokal tersedia | Uji file nyata, orientasi EXIF, batas ukuran/pixel, dan output pada staging |
| Public delivery V1 | Route backend lokal + PostgreSQL per-request + `no-store` tersedia | Uji HTTP melalui reverse proxy dan pastikan tidak ada cache di browser/proxy |
| Preflight DB target berisi data | Belum dijalankan | Read-only credential dan inventaris target |
| Inventaris object yang ada | Belum dijalankan | Manifest versi dan rekonsiliasi object-to-row/association jika ada data legacy |
| Retensi/Legal Hold | Mekanisme tersedia; durasi/kewenangan legal menunggu | Policy kategori, approver, approval reference, dan `retained_until` disetujui sebelum cleanup aktif |
| Monitoring operasional | Environment belum disediakan | Tetapkan alert disk, API/DB, worker backlog, retry/dead-letter, cleanup, backup/restore, dan pemilik insiden |

Butir tersebut merupakan gerbang implementasi/provider, bukan alasan untuk mengubah schema atau kontrak API SG-008 yang telah ditetapkan.

## 16. Dokumen terkait

- [Desain SG-008 V1](./cms-media-purpose-isolation-design.md)
- [Rencana Implementasi Runtime SG-008](./media-runtime-implementation-plan.md)
- [Spesifikasi Implementasi Runtime CMS](./cms-runtime-implementation-specification.md)
- [Kontrak API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md)
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md)
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md)
- [Spesifikasi Integrasi Frontend SG-001 / SG-008](./frontend-integration-specification.md)
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](backend-testing-specification.md)


### Integrasi MediaAsset dengan Retention Worker

MediaAsset menjadi typed source `RetentionSubject` (`subject_type=MEDIA_ASSET`) melalui migration `20261213110000_media_retention_assignments` yang sudah tersedia pada `main`. Setiap asset mendapat RetentionAssignment berdasarkan kategori/purpose dan retention-start event yang eksplisit; tidak ada global TTL. Policy CMS_CONTENT/CATALOG_CONTENT ditentukan dari lifecycle publikasi, sedangkan bukti RESTRICTED mengikuti kewajiban sumber Finance/Payment dan tidak boleh dipersingkat oleh erasure Participant/Booking.

Worker wajib memeriksa association owner sebelum menghapus asset: published/draft revision, gallery/catalog reference, Expense, RefundPayoutAttempt, PaymentExceptionReturnPayoutAttempt, Legal Hold, dan sumber transaksi yang masih wajib disimpan. Association tidak boleh dihapus hanya untuk membuat asset tampak eligible. Penghapusan mencakup metadata, versi object yang tepat, derived variants, CDN/cache/search/index, dan backup lifecycle melalui Outbox target terpisah. Legal Hold direcheck sebelum setiap target. Assignment baru COMPLETED setelah seluruh target terkonfirmasi; backup yang belum expired tidak boleh diperlakukan sebagai target yang sudah terhapus.

Asset bukti keuangan mengikuti masa retensi sumber keuangan yang disetujui, bukan masa retensi identitas peserta. Jika sumber keuangan masih wajib disimpan, bukti tetap tersedia pada private storage dengan permission terbatas walaupun Participant telah dianonimkan. Retention duration dan dasar hukum tidak ditentukan engineering.

### Fondasi RetentionSubject dan RetentionAssignment

Migration `20261213110000_media_retention_assignments` menambahkan subject bertipe `MEDIA_ASSET` dan assignment append-only yang menunjuk `DataRetentionPolicy` yang sudah berstatus APPROVED, kategori `MEDIA_ASSET`, tindakan `DELETE`, serta memiliki approver dan approval reference. Pembuatan subject/assignment hanya dapat dilakukan oleh identitas database `media_retention_manager`; cleanup worker hanya mendapat SELECT.

`retained_until` wajib diisi eksplisit oleh proses yang berwenang. Engineering tidak menghitungnya dari TTL global, tidak mengasumsikan nilai dari `retention_days`, dan tidak mengaktifkan penghapusan hanya karena waktu telah lewat. Tidak adanya subject, assignment, policy yang aktif, atau approval reference berarti asset belum eligible dan cleanup harus fail-closed. Assignment dan subject tidak dapat diubah/dihapus; koreksi dilakukan melalui keputusan/policy baru yang teraudit, bukan mutasi historis.

Cleanup worker telah tersedia dan menjalankan pemeriksaan eligibility berdasarkan RetentionSubject, RetentionAssignment, policy yang disetujui, association owner, serta Legal Hold. Worker melakukan reservation dan penghapusan berdasarkan exact pinned source/derivative versions, dengan audit, retry, dan finalisasi tombstone/outbox yang idempoten. Finance evidence yang masih diklaim tidak diproses oleh worker Media; alur retensi Finance tetap menjadi tanggung jawab terpisah. Migration retensi tidak memberi izin penghapusan otomatis: tanpa assignment dan approval yang sah, asset tetap tidak eligible.

### Finance evidence retention boundary

Cleanup worker SG-008 TIDAK BOLEH memproses Finance evidence yang masih berstatus CLAIMED, termasuk REFUND_PROOF dan EXPENSE_ATTACHMENT. Alur retensi terpisah yang dimiliki Finance harus didasarkan pada source policy yang disetujui dan trusted lifecycle event. Sebelum binary asli yang pinned dihapus, alur tersebut wajib membuat serta memverifikasi private archive dan typed source-FK map yang lengkap. Finance source rows dan MediaAsset FKs tetap dipertahankan; metadata MediaAsset menjadi tombstone yang tidak dapat didistribusikan. Legal Hold dan pemetaan legacy yang belum terselesaikan harus fail-closed. Worker tidak boleh menyimpulkan source policy, durasi, atau eligibility sendiri. Acceptance: RETENTION-MEDIA-003..004.


Asosiasi Finance evidence dan cleanup worker SG-008 menggunakan latch asset-wide `MediaAsset.storage_delete_reserved_at` yang dikunci dengan `MediaAsset FOR UPDATE`. `delete_reserved_at` pada level intent tetap hanya menggambarkan status upload intent. Tidak ada association/claim baru yang boleh commit setelah reservation asset-wide. Latch asset tidak pernah dibersihkan setelah reservation commit. Pembatalan sebelum reservation dapat mencabut kandidat; setelah reservation, latch dipertahankan selama retry maupun hasil operasi storage yang ambigu. `storage_delete_started_at` di-commit setelah pemeriksaan Legal Hold terakhir yang terserialisasi dan tepat sebelum operasi penghapusan storage pertama; nilainya tidak pernah di-reset.


## 11.1 API/Outbox enforcement of the asset lifecycle

The three asset-wide fields `storage_delete_reserved_at`, `storage_delete_started_at`, and `storage_deleted_at` are server-managed irreversible lifecycle gates. Every completion, claim, attach, revision publish, MakeMediaPublic, and public delivery path rechecks them under the MediaAsset row lock after the owning aggregate/attempt and (when applicable) UploadIntent locks. Any non-null value blocks a new association/claim/promotion/public delivery. No API, scanner, upload capability, or Outbox replay may clear these fields. MakeMediaPublic clears only `public_delivery_blocked_at`, a distinct scanner safety latch.

Upload completion pins the exact object version outside the transaction, then locks UploadIntent → MediaAsset and rejects reservation/start/tombstone before changing AUTHORIZED → UPLOADED. CMS/Catalog list/detail return safe metadata only; no storage key/version, archive locator, or object URL. Reserved, DELETING, or tombstoned assets cannot be attached or published.

Internal Outbox commands are `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, and `finance.evidence.original_delete.requested.v1`. Reservation + event are atomic. Payloads contain opaque IDs only; worker reloads the exact pinned version, tenant/purpose/scope, source references, archive generation, and Legal Hold from DB. Copy/scan/delete I/O runs outside DB locks. Workers use deterministic idempotency keys and DB-time leases/fencing tokens; stale workers cannot commit state. Finance archive copy and original deletion are separate events: VERIFIED archive + post-copy hold/source-map check must commit before original-delete event is emitted. Before delete, recheck hold, exact version, source map, archive integrity, and lease, then commit storage_delete_started_at; only afterward call provider. Ambiguous result retains reservation and retries same version. Outbox replay cannot bypass guards or clear markers.

Finance proof resolver serves exact pinned live object before delete-start. Once delete-start is set, it may serve only a VERIFIED archive matching the same MediaAsset and pinned source version; otherwise fail closed. After storage_deleted_at, live fallback is forbidden. Existing source-scoped permissions, fresh MFA, reason/purpose, and AuditEvent remain mandatory.

## Stable Media runtime architecture and acceptance

<!-- consolidated-sections: docs/implementation/media-runtime-implementation-plan.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 1. Sumber kebenaran dan pengendalian perubahan dokumen

Spesifikasi kanonis yang mengatur implementasi:

- [Desain Isolasi Purpose Media CMS SG-008 V1](cms-media-purpose-isolation-design.md) — taksonomi purpose, schema, state machine, target binding, locking, migration, keamanan, cleanup, dan penerimaan.
- [Spesifikasi Implementasi Runtime CMS](cms-runtime-implementation-specification.md) — perilaku publikasi CMS, revision, media, dan delivery publik.
- [Kontrak API CMS/Catalog/Scheduling V1](../api/api-contracts-cms-catalog-scheduling-v1.md) — route, DTO, response, permission, dan error kanonis.
- [Matriks Otorisasi Backend](backend-authorization-matrix.md) — penegakan permission dan resource scope.
- [Kontrak Integrasi Modul Backend](backend-module-integration-contracts.md) — kepemilikan modul, port, transaction context, Outbox, dan penanganan kegagalan.
- [Spesifikasi Pengujian Backend](backend-testing-specification.md) — bukti unit, PostgreSQL, API, security, concurrency, dan E2E yang diwajibkan.
- [Spesifikasi Implementasi Runtime Media SG-008](media-runtime-implementation-specification.md) — lifecycle storage/scanner/delivery netral vendor, integrasi API domain, cleanup, keamanan, dan bukti aktivasi.
- [Spesifikasi Integrasi Frontend SG-001 / SG-008](frontend-integration-specification.md) — perilaku UI/API untuk checkout anonim dengan input NIK tanpa upload KTP, pembayaran, media CMS/Catalog, dan lampiran terbatas.
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](backend-testing-specification.md) — ID skenario pengujian, bukti rilis, serta kriteria perbedaan penyelesaian dokumentasi dan implementasi.

Selama tahap Docs-First, dokumen kanonis boleh direvisi melalui PR dokumentasi yang ditinjau untuk memperbaiki konflik, keputusan baru, atau bukti yang terverifikasi. Setelah kontrak disetujui sebagai baseline implementasi, PR runtime tidak boleh mengubahnya secara diam-diam. Jika kode menunjukkan kontradiksi/kebutuhan baru, hentikan pekerjaan terkait dan ajukan perubahan terpisah dengan bukti, dampak, dan persetujuan.

Beberapa kalimat status pra-SG-008 pada spesifikasi CMS/API/Authorization lama menyebut migration purpose masih hilang atau menjadi blocker. Kalimat tersebut menggambarkan keadaan saat dokumen dibuat. PR #46 telah menggabungkan schema purpose dan DB guard; rencana ini mencatat keadaan terbaru tanpa menganggap seluruh runtime sudah tersedia.

### 3. Gerbang wajib sebelum aktivasi runtime

1. **Preflight data target:** jalankan `packages/database/prisma/preflight/media_asset_purpose_preflight.sql` menggunakan credential read-only terhadap setiap database target yang berisi data. CI hanya memvalidasi script pada database bersih; CI tidak memeriksa database developer, staging, atau production.
2. **Preflight storage:** verifikasi setiap objek yang direferensikan tersedia, semantik versi immutable/write-once didukung, dan byte aktual cocok dengan size/checksum/MIME yang tersimpan. Catat manifest berversi. Hentikan proses jika ada objek hilang, checksum mismatch, provenance tidak diketahui, penggunaan lintas purpose, atau penggunaan ulang asset keuangan dalam purpose yang sama.
3. **Pilihan runtime NUN V1:** gunakan filesystem persisten lokal, ClamAV, pemrosesan JPEG/PNG lokal, dan backend public delivery yang tersedia pada `main` setelah PR #137 di-merge. Verifikasi kapasitas, permission filesystem, mount persisten, daemon ClamAV, reverse proxy, dan no-store sebelum aktivasi. Adapter object storage/scanner/CDN provider hanya dipilih dan diverifikasi bila instalasi lain memang mengaktifkan mode provider; bukan prasyarat NUN V1.
4. **Provisioning keamanan:** V1 memakai principal in-process `SYSTEM_WORKER` per instalasi dengan capability per handler. Pertahankan database capability roles Media Runtime yang sempit hanya untuk operasi yang ditegakkan SQL grants/triggers (scan, variant, delivery/public-read, cleanup, dan cache invalidation provider-only); role tersebut bukan service/worker terpisah. Sediakan secret/credential yang benar-benar dipakai mode aktif, permission filesystem persisten, monitoring, serta retry penghapusan. Private bucket policy dan cache invalidation eksternal hanya berlaku bila mode provider/CDN diaktifkan.
5. **Pengujian runtime:** PostgreSQL claim/concurrency test, scanner failure/retry test, negative authorization test, storage adapter contract test, dan domain E2E test harus lulus sebelum aktivasi.

### 4. Arsitektur runtime

Pertahankan infrastruktur media netral vendor dan kepemilikan domain yang eksplisit:

- **MediaStoragePort:** membuat target upload privat satu objek; memverifikasi objek terunggah; membaca byte immutable tepat untuk scan; mengembalikan referensi delivery opaque; menghapus versi objek tepat secara idempoten.
- **MediaScanPort / MediaScanWorker:** memproses upload job terverifikasi, memindai versi objek immutable yang sama, dan memperbarui scan status hanya melalui scanner identity terautentikasi.
- **MediaAssetRepository:** query metadata dan purpose/owner/reference; tidak mengekspos storage credential atau raw storage key.
- **MediaDeliveryService:** menegakkan purpose, visibility, status CLEAN, revision publikasi aktif, usage role, dan resource scope sebelum mengembalikan referensi delivery berumur pendek.
- Domain service memiliki pembuatan upload intent, completion, attachment, claim, dan otorisasi read. Shared media layer tidak memiliki keputusan bisnis CMS, Catalog, Payment, Refund, atau Finance.
- Seluruh pemanggilan storage/scanner eksternal dilakukan di luar transaksi PostgreSQL. Gunakan Outbox/retry untuk side effect eksternal.

#### 4.1 Alur kanonis

1. Domain service mengautentikasi actor/resource dan menentukan purpose/visibility di server.
2. Satu transaksi DB membuat MediaAsset (PENDING_SCAN), MediaAssetUploadIntent (AUTHORIZED), audit, dan Outbox job.
3. Setelah commit, MediaStoragePort mengembalikan target upload write-only satu objek berumur pendek pada private quarantine.
4. CMS/Catalog menggunakan endpoint complete khusus domain yang sudah ada. Server memverifikasi byte aktual, checksum, MIME, ukuran, dan versi objek immutable, lalu mengubah intent menjadi UPLOADED dan mengantrekan scan.
5. Refund/Finance mempertahankan endpoint claim/finalization domain yang sudah ada. Endpoint PaymentSubmission hanya berlaku pada ekstensi pembayaran manual generik dan tidak digunakan NUN V1. Endpoint memverifikasi objek terunggah dan mengantrekan scan bila diperlukan; selama scan status belum CLEAN, endpoint mengembalikan MEDIA_SCAN_PENDING yang dapat dicoba ulang tanpa membuat asosiasi sumber atau mengklaim intent.
6. Authenticated scanner worker membaca versi objek immutable yang tepat dan menetapkan CLEAN, REJECTED, atau QUARANTINED.
7. CMS/Catalog hanya dapat attach asset CLEAN dalam purpose masing-masing. Claim bukti/lampiran keuangan hanya satu kali dan atomik dengan asosiasi Booking, RefundPayoutAttempt, atau Expense yang tepat.
8. Delivery publik hanya untuk CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + revision publikasi aktif + usage role yang diizinkan. Purpose keuangan dan RestrictedEvidence tidak pernah masuk daftar CMS/Catalog atau delivery publik.

#### 4.2 Batas API domain

Gunakan path dan permission yang sudah ada pada kontrak API:

- CMS: POST /admin/cms/media/upload-intents, POST /admin/cms/media/{mediaAssetId}/complete, GET /admin/cms/media, GET /admin/cms/media/{mediaAssetId}, POST /admin/cms/media/{mediaAssetId}/make-public, POST /admin/cms/media/{mediaAssetId}/rescan. Rescan hanya mengantrekan ulang PENDING_SCAN yang belum memiliki job aktif. Asosiasi media TeamMemberProfile per revision telah diimplementasikan melalui TeamMemberProfile service; asosiasi CMS Page/Gallery/Navigation tetap terpisah dan belum tersedia sebagai alur lengkap.
- Catalog: POST /admin/catalog/media/upload-intents, POST /admin/catalog/media/{mediaAssetId}/complete, GET /admin/catalog/media, GET /admin/catalog/media/{mediaAssetId}, POST /admin/catalog/media/{mediaAssetId}/make-public, POST /admin/catalog/media/{mediaAssetId}/rescan. Rescan hanya mengantrekan ulang PENDING_SCAN yang belum memiliki job aktif; asosiasi media Catalog ke produk/paket belum tersedia sebagai alur lengkap.
- Payment (ekstensi generik untuk instalasi pembayaran manual; tidak aktif pada NUN V1): POST /public/bookings/{bookingReference}/payment-proof-upload-intents, lalu POST /public/bookings/{bookingReference}/payment-submissions. NUN V1 menggunakan Midtrans tanpa upload bukti pelanggan atau PaymentSubmission.
- RefundPayoutException: POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents, lalu POST .../{uploadIntentId}/complete; keputusan verify/reject dan pembacaan proof tetap memakai route exception yang sama.
- Finance: POST /admin/finance/expenses/{expenseId}/attachment-upload-intents, lalu PUT /admin/finance/expenses/{expenseId}/attachment.

Purpose dan visibility tidak pernah dapat dipilih client. Tidak ada route yang menerima pasangan generic resource type/resource ID. Binary read memiliki permission terpisah; metadata read tidak otomatis memberi akses binary.

### 5. Kebijakan file dan storage

- CMS_CONTENT/CATALOG_CONTENT: hanya JPEG dan PNG.
- PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT: JPEG, PNG, dan PDF.
- Maksimum 10 MiB per objek; gambar maksimum 12.000 px per sisi dan 40 MP total; PDF maksimum 20 halaman.
- Tolak HEIC, SVG, GIF/gambar animasi, arsip, executable, file office bermacro, MIME tidak dikenal, ekstensi/MIME tidak cocok, PDF rusak/berpassword/active-content, dan ancaman scanner.
- Hapus metadata EXIF/lokasi gambar dan buat safe variant untuk delivery.
- Upload capability: 15 menit, satu objek, write-only, tanpa list/read/overwrite. Asset UPLOADED yang sudah diverifikasi tidak kedaluwarsa hanya karena TTL capability kemudian lewat.
- Jangan pernah mengekspos storage_key, bucket URL, credential scanner, private signed URL, byte bukti, atau PII pada log, metadata audit, DTO publik, atau pesan error.
- RestrictedEvidenceRecord generik, bila diaktifkan oleh policy instalasi yang sah, tetap menjadi subsistem terenkripsi terpisah dan bukan MediaAsset. NUN V1 tidak membuat evidence identitas/KTP.

### 7. Hal yang tidak termasuk pada tahap implementasi ini

- Tidak ada perubahan taksonomi purpose SG-008, schema, batas route API, atau permission.
- Tidak ada purpose OPERATIONAL_PRIVATE sampai asosiasi Operations/Crew nyata dirancang secara terpisah.
- Tidak ada page builder CMS atau unggahan HTML/CSS/JS bebas.
- Tidak ada delivery langsung dari public bucket atau penggunaan ulang asset lintas domain secara generik.
- Tidak ada aktivasi production sebelum preflight target dan gerbang provider/scanner lulus.
- Tidak ada pengeditan sumber desain/baseline yang telah disetujui melalui PR implementasi biasa.
