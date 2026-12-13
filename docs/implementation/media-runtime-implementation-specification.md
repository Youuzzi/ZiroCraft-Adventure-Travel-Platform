# Spesifikasi Implementasi Runtime Media SG-008 V1

> Status: **baseline dokumentasi — penegakan database telah digabung; runtime belum diimplementasikan.** Dokumen ini menerjemahkan desain SG-008 dan baseline database yang sudah digabung menjadi kebutuhan runtime, storage, scanner, delivery, dan integrasi yang netral terhadap vendor. Dokumen ini tidak menggantikan atau mengubah sumber yang telah ditetapkan.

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

Berikut baseline engineering ZiroCraft yang telah diterima. Vendor aktual belum dipilih sampai perbandingan kemampuan dan bukti staging selesai.

1. **Object storage:** private-by-default dan versioned object storage (API S3-compatible diutamakan untuk portabilitas), mendukung read/scan/delete berdasarkan versi/generation immutable yang tepat, capability upload write-only satu objek berumur pendek, quarantine terpisah dari delivery publik, dan enkripsi saat tersimpan. Lifecycle rule hanya lapisan pengaman, bukan otoritas penghapusan domain.
2. **Malware scanning:** worker asinkron terautentikasi memindai versi objek tepat yang sudah dipin setelah verifikasi byte/MIME/checksum oleh server. Hanya identitas scanner tepercaya yang dapat menghasilkan CLEAN/REJECTED. Timeout, outage, response rusak, atau hasil tidak pasti tetap diblokir/retryable (fail closed); simpan provenance engine/version/result.
3. **CDN/delivery:** CDN hanya menyajikan safe variant CMS/Catalog publik yang sudah disetujui dan CLEAN. Origin tetap privat dan akses dibatasi ke delivery layer. Bukti/lampiran keuangan serta Restricted Evidence tidak pernah memakai CDN publik. Dukung purge/invalidation saat unpublish, penggantian, revoke, dan penghapusan.
4. **Enkripsi/KMS:** managed KMS dengan envelope encryption untuk Restricted Evidence dan data privat sensitif sesuai kebutuhan. Key dibungkus, berversi, dibatasi scope, dan dapat dirotasi; master key tidak boleh masuk source, DB, log, atau browser. Tetapkan prosedur recovery/restore dan kehilangan key.
5. **Monitoring:** metrik/log/trace terstruktur dan alert untuk error API/DB, latency/availability storage, kegagalan upload, umur/antrian scan, kegagalan worker/retry/dead letter, anomali CDN origin/cache, backlog retensi/penghapusan, drift rekonsiliasi, error KMS, dan backup/restore. Redaksi PII, byte evidence, secret, signed URL, dan raw storage key.
6. **Retensi:** policy configurable berbasis kategori/purpose, bukan satu TTL global. Setiap policy mencatat kategori/purpose, trigger, durasi, dasar hukum/pemilik, tindakan penghapusan, perilaku expiry backup, dan pengecualian. Legal Hold memblokir penghapusan pada storage utama dan cleanup downstream; pelepasan harus diotorisasi dan diaudit. Penghapusan dipropagasikan ke metadata DB, versi objek tepat, derived variant, cache, dan lifecycle backup. Durasi tetap menjadi keputusan NUN/pemilik legal.

## 6. Gerbang preflight provider dan target

Sebelum runtime diaktifkan:

1. Jalankan `packages/database/prisma/preflight/media_asset_purpose_preflight.sql` menggunakan credential read-only terhadap setiap database target yang sudah berisi data. Eksekusi CI terhadap database kosong hanya memvalidasi sintaks/perilaku SQL; bukan preflight data target.
2. Inventarisasi object storage aktual: object, key, version/generation, metadata, MIME, ukuran, checksum, referensi, penggunaan duplikat/lintas purpose, dan orphan object.
3. Pilih/provision private quarantine storage provider yang mendukung read/delete versi/generation immutable tepat, capability upload write-only satu objek, akses private-by-default, dan lifecycle control.
4. Pilih/provision malware scanner yang mendukung scan versi objek tepat, hasil terautentikasi, provenance engine/version/result, timeout handling, dan fail-closed.
5. Tetapkan arsitektur public delivery/CDN, cache invalidation, strategi private signed read, dan origin access control.
6. Provision identity least-privilege untuk aplikasi, scanner, dan cleanup; secret management/rotation; monitoring; backup; incident response; serta retry penghapusan.
7. Buat provider capability manifest berversi dan catat konfigurasi yang diuji tanpa menyimpan secret.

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

Authenticated scanner worker membaca versi objek immutable tepat yang telah dipin. Worker dapat mengubah scan state menjadi CLEAN, REJECTED, atau QUARANTINED, dengan timestamp scan dari server, engine, version, dan result code. Error/timeout scanner tetap diblokir dan dapat dicoba ulang; tidak pernah menjadi CLEAN. Hanya dedicated scanner identity yang dapat mengubah scan status dan menetapkan `public_delivery_blocked_at` pada downgrade CLEAN → REJECTED/QUARANTINED jika visibility asset PUBLIC atau terdapat published revision association; role DB aplikasi biasa tidak dapat melakukan perubahan scanner tersebut. Perubahan scan state, delivery-revocation latch, `updated_at`, provenance, AuditEvent, dan OutboxMessage `media.asset.scan_state_changed.v1` harus disimpan atomik. Event membawa hanya asset ID, state transition, dan reference IDs minimum yang diperlukan untuk invalidasi; tidak memuat storage key, byte file, atau PII. Jika asset yang sudah dipublikasikan menjadi REJECTED/QUARANTINED, MediaDeliveryService menolak akses secara langsung dan consumer mem-purge cache/derived variants. Re-scan CLEAN tidak menghapus `public_delivery_blocked_at`; delivery hanya dapat dibuka kembali melalui MakeMediaPublic yang memerlukan otorisasi pemilik domain, fresh step-up, reason, expected version, idempotency, AuditEvent, dan OutboxMessage `media.asset.public_delivery_approved.v1` dalam transaksi yang sama; consumer menginvalidasi cache/derived variants secara idempoten.

### 8.4 Attach/claim

- CMS/Catalog hanya dapat attach asset CLEAN yang purpose dan owner/target-nya tepat untuk domain tersebut serta usage role yang diizinkan. TeamMemberProfile memakai `TeamMemberProfileRevisionMedia` (target additive), hanya menerima `CMS_CONTENT` dari database instalasi aktif, dan validasi owner/revision; asset PRIVATE boleh berada pada draft; MakeMediaPublic memerlukan domain media-manager permission, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN + owner association valid, dan mempromosikan PRIVATE→PUBLIC serta menghapus latch/memperbarui `updated_at` dengan AuditEvent + OutboxMessage atomik. Publication/public delivery tetap wajib CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`. Owner harus ACTIVE dan `published_revision_id` harus menunjuk revision pemilik media sebelum public delivery.
- Payment/Refund/Finance hanya dapat claim purpose dan target domain tepat; claim satu kali harus atomik dengan asosiasi sumber.
- Claim bukti/lampiran keuangan tetap diblokir dengan retryable `MEDIA_SCAN_PENDING` sampai CLEAN. Jangan membuat asosiasi sumber atau menandai intent CLAIMED sebelum scan tepercaya.
- Purpose tidak dapat diubah agar asset cocok dengan domain lain. Unggah asset baru dengan purpose yang benar.
- Integritas asosiasi dan target baseline ditegakkan oleh database constraint/trigger yang sudah digabung; target `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS memerlukan migration additive sebelum runtime diaktifkan. Application service tetap harus memvalidasi dan mengembalikan domain error stabil.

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

`PAYMENT_PROOF` hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans. REFUND_PROOF dan EXPENSE_ATTACHMENT tetap merupakan attachment privat sesuai purpose. Ketiganya tidak pernah publik. REFUND_PROOF dapat terikat ke RefundPayoutAttempt atau PaymentExceptionResolution RETURN_FUNDS; target PaymentException belum tersedia pada main dan memerlukan migration additive. Binary read terpisah dari metadata read, memerlukan permission domain dan resource scope khusus, serta diaudit. Kembalikan akses baca berumur pendek hanya setelah otorisasi; jangan menyimpan atau mencatat signed read URL.

### 10.3 Restricted Evidence

RestrictedEvidenceRecord bukan MediaAsset dan tidak dapat di-list, attach, search, atau deliver melalui subsistem ini. Tidak ada generic media query bersama yang boleh mengembalikannya. NUN V1 tidak memiliki upload foto KTP; artefak temporary KTP lama pada main harus dihapus melalui migration checkout terpisah.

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

- MediaCleanupWorker berjalan dengan MEDIA_CLEANUP_DATABASE_URL dan database identity khusus; provider I/O tetap menggunakan gateway storage dan public-delivery yang dikonfigurasi terpisah.
- Worker hanya mengambil Outbox media.asset.cleanup_candidate.requested.v1, memvalidasi payload, dan memakai FOR UPDATE SKIP LOCKED dengan lease serta retry/dead-letter terbatas.
- Urutan lock adalah RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAssetUploadIntent → MediaAsset. Pemeriksaan Legal Hold diulang setelah MediaAsset terkunci untuk menutup perlombaan penyisipan hold.
- Penghapusan hanya dapat dimulai untuk intent EXPIRED/REVOKED yang belum diklaim, memiliki RetentionAssignment MEDIA_ASSET dengan tindakan DELETE yang telah melewati retained_until, tidak memiliki asosiasi CMS/Catalog/Finance, dan tidak memiliki Legal Hold aktif atau mapping hold yang ambigu.
- Reservation intent dan asset bersifat durable. Sebelum destructive provider call, worker mengulang pemeriksaan dan mengisi storage_delete_started_at. Claim/association/delivery harus tetap menolak asset setelah reservation.
- Cache invalidation dilakukan sebelum penghapusan. Safe variants dan source dihapus berdasarkan storage key serta object version tepat; hasil provider yang ambigu tidak dianggap sukses. Tombstone intent dan asset ditulis hanya setelah seluruh penghapusan terkonfirmasi.
- Untuk intent REVOKED yang belum pernah mencapai UPLOADED dan tidak memiliki pinned version, gateway harus membuktikan bahwa quarantine key benar-benar tidak memiliki versi objek. Jika provider menemukan versi atau tidak dapat memastikan ketiadaan objek, cleanup berhenti tanpa menghapus apa pun.
- Migration menambahkan state intent DELETING/DELETED, reservation/tombstone timestamp, least-privilege grants, guard immutable, serta guard agar Legal Hold atau RetentionAssignment baru tidak dapat disisipkan setelah reservation.

Batas yang masih harus diselesaikan sebelum SG-008 dapat dinyatakan selesai:

1. Jalur operasional untuk membuat RetentionSubject/RetentionAssignment dari keputusan policy legal yang telah disetujui, termasuk audit approval; worker tidak boleh mengarang durasi atau dasar hukum.
2. Lifecycle revoke untuk upload yang sudah UPLOADED, grace period berbasis uploaded_at, dan integrasi semua owner/domain yang dapat menghasilkan cleanup candidate.
3. Provider capability manifest dan E2E staging untuk membuktikan inspect-absence, exact-version delete, cache purge, retry setelah partial delete, serta restore/rekonsiliasi.
4. Audit race/concurrency terhadap claim, association, Legal Hold, dan assignment retensi menggunakan PostgreSQL integration tests, bukan hanya unit test.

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

## 13. Urutan runtime

1. Selesaikan preflight database target berisi data dan inventaris object storage.
2. Provision dan verifikasi kemampuan storage/scanner/delivery netral vendor.
3. Implementasikan port dan adapter contract test.
4. Implementasikan lifecycle pembuatan intent dan verifikasi objek.
5. Implementasikan authenticated scan worker, Outbox retry, dan transisi state.
6. Implementasikan cleanup reservation, exact-version delete, retensi, dan rekonsiliasi.
7. Implementasikan list/read/attach CMS/Catalog yang dibatasi domain serta integrasi publikasi.
8. Implementasikan integrasi bukti/lampiran terbatas Payment/Refund/Finance.
9. Implementasikan public delivery dan cache invalidation.
10. Selesaikan test keamanan, konkurensi, PostgreSQL, API, frontend, dan E2E.
11. Aktifkan runtime secara bertahap hanya setelah release gate dan persetujuan operasional.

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
| Provider object storage | Vendor belum dipilih; arah engineering diterima | Bandingkan storage private/versioned dan buktikan operasi exact-version, upload terbatas, restore, deletion |
| Provider malware scanner | Vendor belum dipilih; arah engineering diterima | Buktikan authenticated exact-version scan, provenance, fail-closed timeout/retry |
| Public delivery/CDN | Vendor belum dipilih; arah engineering diterima | Buktikan private origin, approved public variant, purge/invalidation, tanpa paparan file privat |
| Enkripsi/KMS | Vendor belum dipilih; arah managed KMS/envelope diterima | Buktikan isolasi key, versioning, rotation, recovery, restore |
| Preflight DB target berisi data | Belum dijalankan | Read-only credential dan inventaris target |
| Inventaris object yang ada | Belum dijalankan | Manifest berversi dan rekonsiliasi object-to-row/association |
| Retensi/Legal Hold | Mekanisme diterima; durasi/kewenangan legal menunggu | Policy kategori yang dapat dikonfigurasi, Legal Hold, penghapusan teraudit, propagasi expiry backup; jadwal disetujui sebelum aktivasi |
| Monitoring operasional | Arah engineering diterima; environment belum disediakan | Tetapkan SLO, alert, pemilik worker, dashboard, cakupan insiden/runbook, dan verifikasi pada staging |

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
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](./documentation-and-test-traceability.md)


### Integrasi MediaAsset dengan Retention Worker

MediaAsset menjadi typed source `RetentionSubject` (`subject_type=MEDIA_ASSET`) melalui target migration additive. Setiap asset mendapat RetentionAssignment berdasarkan kategori/purpose dan retention-start event yang eksplisit; tidak ada global TTL. Policy CMS_CONTENT/CATALOG_CONTENT ditentukan dari lifecycle publikasi, sedangkan bukti RESTRICTED mengikuti kewajiban sumber Finance/Payment dan tidak boleh dipersingkat oleh erasure Participant/Booking.

Worker wajib memeriksa association owner sebelum menghapus asset: published/draft revision, gallery/catalog reference, Expense, RefundPayoutAttempt, PaymentExceptionReturnPayoutAttempt, Legal Hold, dan sumber transaksi yang masih wajib disimpan. Association tidak boleh dihapus hanya untuk membuat asset tampak eligible. Penghapusan mencakup metadata, versi object yang tepat, derived variants, CDN/cache/search/index, dan backup lifecycle melalui Outbox target terpisah. Legal Hold direcheck sebelum setiap target. Assignment baru COMPLETED setelah seluruh target terkonfirmasi; backup yang belum expired tidak boleh diperlakukan sebagai target yang sudah terhapus.

Asset bukti keuangan mengikuti masa retensi sumber keuangan yang disetujui, bukan masa retensi identitas peserta. Jika sumber keuangan masih wajib disimpan, bukti tetap tersedia pada private storage dengan permission terbatas walaupun Participant telah dianonimkan. Retention duration dan dasar hukum tidak ditentukan engineering.

### Fondasi RetentionSubject dan RetentionAssignment

Migration `20261213110000_media_retention_assignments` menambahkan subject bertipe `MEDIA_ASSET` dan assignment append-only yang menunjuk `DataRetentionPolicy` yang sudah berstatus APPROVED, kategori `MEDIA_ASSET`, tindakan `DELETE`, serta memiliki approver dan approval reference. Pembuatan subject/assignment hanya dapat dilakukan oleh identitas database `media_retention_manager`; cleanup worker hanya mendapat SELECT.

`retained_until` wajib diisi eksplisit oleh proses yang berwenang. Engineering tidak menghitungnya dari TTL global, tidak mengasumsikan nilai dari `retention_days`, dan tidak mengaktifkan penghapusan hanya karena waktu telah lewat. Tidak adanya subject, assignment, policy yang aktif, atau approval reference berarti asset belum eligible dan cleanup harus fail-closed. Assignment dan subject tidak dapat diubah/dihapus; koreksi dilakukan melalui keputusan/policy baru yang teraudit, bukan mutasi historis.

Fondasi tabel ini belum berarti cleanup worker sudah tersedia. Sebelum worker boleh melakukan reservation atau provider delete, masih wajib ada: pemetaan semua association ke eligibility, pemeriksaan Legal Hold pada transaksi reservation dan tepat sebelum delete-start, pemeriksaan seluruh CMS/Catalog revision references, larangan menghapus Finance evidence melalui worker ini, penghapusan exact pinned source dan derivative versions, serta tombstone/outbox finalization yang idempoten. Migration ini hanya menyiapkan bukti retensi yang diperlukan; belum memberi izin penghapusan apa pun.

### Finance evidence retention boundary

The SG-008 cleanup worker MUST NOT process CLAIMED Finance evidence, including REFUND_PROOF and EXPENSE_ATTACHMENT. A separate Finance-owned retention workflow is gated by approved source policy and trusted lifecycle event, then must create and verify the private archive plus complete typed source-FK map before deleting only the original pinned binary. The Finance source rows and their MediaAsset FKs remain intact; MediaAsset metadata is retained as a non-deliverable tombstone. Legal Hold and unresolved legacy mapping fail closed. No source policy, duration, or eligibility may be inferred by this worker. Acceptance: RETENTION-MEDIA-003..004.


Finance evidence association and the SG-008 cleanup worker share the asset-wide MediaAsset.storage_delete_reserved_at latch under MediaAsset FOR UPDATE. The intent-local delete_reserved_at continues to describe the upload-intent state only. No new association/claim may commit after the asset-wide reservation. The asset latch is never cleared after reservation commit. A pre-reservation cancellation may revoke the candidate; after reservation, the latch remains through retries and ambiguous provider outcomes. `storage_delete_started_at` is committed after the final serialized Legal Hold check and immediately before the first destructive provider request; it is never reset.


## 11.1 API/Outbox enforcement of the asset lifecycle

The three asset-wide fields `storage_delete_reserved_at`, `storage_delete_started_at`, and `storage_deleted_at` are server-managed irreversible lifecycle gates. Every completion, claim, attach, revision publish, MakeMediaPublic, and public delivery path rechecks them under the MediaAsset row lock after the owning aggregate/attempt and (when applicable) UploadIntent locks. Any non-null value blocks a new association/claim/promotion/public delivery. No API, scanner, upload capability, or Outbox replay may clear these fields. MakeMediaPublic clears only `public_delivery_blocked_at`, a distinct scanner safety latch.

Upload completion pins the exact object version outside the transaction, then locks UploadIntent → MediaAsset and rejects reservation/start/tombstone before changing AUTHORIZED → UPLOADED. CMS/Catalog list/detail return safe metadata only; no storage key/version, archive locator, or object URL. Reserved, DELETING, or tombstoned assets cannot be attached or published.

Internal Outbox commands are `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, and `finance.evidence.original_delete.requested.v1`. Reservation + event are atomic. Payloads contain opaque IDs only; worker reloads the exact pinned version, tenant/purpose/scope, source references, archive generation, and Legal Hold from DB. Copy/scan/delete I/O runs outside DB locks. Workers use deterministic idempotency keys and DB-time leases/fencing tokens; stale workers cannot commit state. Finance archive copy and original deletion are separate events: VERIFIED archive + post-copy hold/source-map check must commit before original-delete event is emitted. Before delete, recheck hold, exact version, source map, archive integrity, and lease, then commit storage_delete_started_at; only afterward call provider. Ambiguous result retains reservation and retries same version. Outbox replay cannot bypass guards or clear markers.

Finance proof resolver serves exact pinned live object before delete-start. Once delete-start is set, it may serve only a VERIFIED archive matching the same MediaAsset and pinned source version; otherwise fail closed. After storage_deleted_at, live fallback is forbidden. Existing source-scoped permissions, fresh MFA, reason/purpose, and AuditEvent remain mandatory.
