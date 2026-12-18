# Rencana Implementasi Runtime SG-008

> **Status sumber:** dipulihkan dari baseline `main` untuk crosswalk dan provenance. Rencana implementasi SG-008 dan snapshot branch PR #137 sebelum merge. Dokumen ini bukan sumber status implementasi terkini dan tidak boleh mengesampingkan D1–D10 atau T. Untuk status/evidence terbaru, gunakan [Implementation Progress](./ImplementationProgress.md).


> Status: **runtime sudah berjalan pada branch PR #137, tetapi belum masuk main dan belum memenuhi seluruh acceptance SG-008.** Database foundation tetap berada di main; PR #137 sedang mengimplementasikan shared Media runtime. Dokumen ini mencatat rencana dan status aktual tanpa mengubah kontrak kanonis purpose, schema, batas API, invariant keamanan, atau kriteria penerimaan.

> **Status tracking:** rincian status PR, test, dan environment di dokumen ini adalah provenance snapshot untuk branch yang disebut; progres implementasi aktif dicatat pada [Implementation Progress Checklist](./implementation-progress-checklist.md). PR #137 tetap terpisah dari `origin/main`; checklist tidak mengubah keputusan integrasi atau acceptance SG-008.
>
> Implementasi runtime telah mendapat otorisasi. Perubahan yang bertentangan dengan kontrak kanonis tetap harus diajukan sebagai discrepancy terpisah dengan bukti dan dampak.

## 1. Sumber kebenaran dan pengendalian perubahan dokumen

Spesifikasi kanonis yang mengatur implementasi:

- [Desain Isolasi Purpose Media CMS SG-008 V1](./cms-media-purpose-isolation-design.md) — taksonomi purpose, schema, state machine, target binding, locking, migration, keamanan, cleanup, dan penerimaan.
- [Spesifikasi Implementasi Runtime CMS](./cms-runtime-implementation-specification.md) — perilaku publikasi CMS, revision, media, dan delivery publik.
- [Kontrak API CMS/Catalog/Scheduling V1](../api/api-contracts-cms-catalog-scheduling-v1.md) — route, DTO, response, permission, dan error kanonis.
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md) — penegakan permission dan resource scope.
- [Kontrak Integrasi Modul Backend](./backend-module-integration-contracts.md) — kepemilikan modul, port, transaction context, Outbox, dan penanganan kegagalan.
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md) — bukti unit, PostgreSQL, API, security, concurrency, dan E2E yang diwajibkan.
- [Spesifikasi Implementasi Runtime Media SG-008](./media-runtime-implementation-specification.md) — lifecycle storage/scanner/delivery netral vendor, integrasi API domain, cleanup, keamanan, dan bukti aktivasi.
- [Spesifikasi Integrasi Frontend SG-001 / SG-008](./frontend-integration-specification.md) — perilaku UI/API untuk checkout anonim dengan input NIK tanpa upload KTP, pembayaran, media CMS/Catalog, dan lampiran terbatas.
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](backend-testing-specification.md) — ID skenario pengujian, bukti rilis, serta kriteria perbedaan penyelesaian dokumentasi dan implementasi.

Selama tahap Docs-First, dokumen kanonis boleh direvisi melalui PR dokumentasi yang ditinjau untuk memperbaiki konflik, keputusan baru, atau bukti yang terverifikasi. Setelah kontrak disetujui sebagai baseline implementasi, PR runtime tidak boleh mengubahnya secara diam-diam. Jika kode menunjukkan kontradiksi/kebutuhan baru, hentikan pekerjaan terkait dan ajukan perubahan terpisah dengan bukti, dampak, dan persetujuan.

Beberapa kalimat status pra-SG-008 pada spesifikasi CMS/API/Authorization lama menyebut migration purpose masih hilang atau menjadi blocker. Kalimat tersebut menggambarkan keadaan saat dokumen dibuat. PR #46 telah menggabungkan schema purpose dan DB guard; rencana ini mencatat keadaan terbaru tanpa menganggap seluruh runtime sudah tersedia.

## 2. Kondisi repository yang telah diverifikasi

### 2.1 Database

Telah digabung ke main:

- PR #44 — penutupan desain engineering SG-008.
- PR #46 — field purpose Prisma, MediaAssetUploadIntent, pemeriksaan purpose/visibility, typed target FK baseline, financial claim terikat sumber, lima purpose-association triggers, tiga asset/upload-intent lifecycle/immutability/visibility triggers, tiga financial-claim triggers, dan dua deferred integrity/claimed-source constraint triggers. Total ada 13 trigger SG-008 yang diperiksa catalog assertion. Team Directory menambahkan purpose-association trigger keenam; trigger lifecycle/pointer/publication khusus Team merupakan tambahan terpisah. Target `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS beserta typed FK/CHECK dan claim/source-binding sudah tersedia di `main` melalui M3B; jangan membuat migration additive duplikat. Perubahan ini bukan purpose-association trigger baru.
- CI PR #46 #47846784125 lulus; CI push main #47847232577 lulus.

Baseline `main` setelah PR #138: 28 migration directories dan 114 Prisma models/tables pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS. Angka 100 tabel/model, 876 scalar columns, dan delapan migration merupakan snapshot historis sebelum M1–M3.

- Snapshot historis sebelum M1–M3: 100 tabel/model dan 876 scalar columns.
- 187 foreign key (33 composite).
- 122 unique index non-primary (25 partial/expression).
- 48 operational index, 198 CHECK constraint, dan 53 trigger setelah constraint scope checklist eksekusi SG-003.

Tidak ada database production yang dimigrasikan. Migration berhenti jika menemukan asset keuangan ambigu/yatim/lintas purpose/dipakai ulang, purpose/visibility tidak valid, atau metadata storage tidak valid. Migration tidak menebak provenance dan tidak menyalin objek secara otomatis.

### 2.2 Aplikasi API

Pada base `main` PR #137, fondasi API masih bertumpu pada DatabaseModule, HealthModule, dan IdentityAccessModule. Branch PR #137 telah menambahkan MediaModule beserta shared storage gateway, MediaRuntimeService, scanner worker, safe-variant worker, public-delivery/cache foundation, dan cleanup worker. Branch juga telah mendaftarkan CmsModule dan CatalogModule dengan route upload-intent, complete, list/detail metadata Media Library, dan make-public per domain. Completion CMS dan Catalog memakai use case terpisah yang memvalidasi purpose serta pembuat upload intent; pengujian unit menutup akses silang purpose dan actor. List/detail hanya mengembalikan metadata aman dan selalu membatasi query ke purpose domain, tanpa storage key. Make-public memakai permission domain, CSRF, MFA step-up, reason, expectedUpdatedAt, dan Idempotency-Key serta tetap menegakkan CLEAN, safe variants, dan owner association pada MediaVisibilityService. Endpoint rescan kini tersedia sebagai retry aman untuk `PENDING_SCAN` dengan pinned object version; terminal scan outcome tidak dapat di-reset. Asosiasi media TeamMemberProfile per revision dan `PageRevisionMedia` CMS Page sudah diimplementasikan pada branch PR #137. Asosiasi Gallery/Navigation serta Catalog product/paket masih merupakan gap terpisah. Integrasi CMS Page lokal telah memiliki E2E upload hingga public GET/unpublish; cakupan domain lain dan bukti target deployment tetap harus dinilai berdasarkan acceptance. Branch belum di-merge.

Kontrak API tetap menetapkan endpoint yang dibatasi per domain. Jangan membuat endpoint upload/attach generik `/media`.

## 3. Gerbang wajib sebelum aktivasi runtime

1. **Preflight data target:** jalankan `packages/database/prisma/preflight/media_asset_purpose_preflight.sql` menggunakan credential read-only terhadap setiap database target yang berisi data. CI hanya memvalidasi script pada database bersih; CI tidak memeriksa database developer, staging, atau production.
2. **Preflight storage:** verifikasi setiap objek yang direferensikan tersedia, semantik versi immutable/write-once didukung, dan byte aktual cocok dengan size/checksum/MIME yang tersimpan. Catat manifest berversi. Hentikan proses jika ada objek hilang, checksum mismatch, provenance tidak diketahui, penggunaan lintas purpose, atau penggunaan ulang asset keuangan dalam purpose yang sama.
3. **Pilihan runtime NUN V1:** gunakan filesystem persisten lokal, ClamAV, pemrosesan JPEG/PNG lokal, dan backend public delivery sebagaimana implementasi PR #137. Verifikasi kapasitas, permission filesystem, mount persisten, daemon ClamAV, reverse proxy, dan no-store sebelum aktivasi. Adapter object storage/scanner/CDN provider hanya dipilih dan diverifikasi bila instalasi lain memang mengaktifkan mode provider; bukan prasyarat NUN V1.
4. **Provisioning keamanan:** V1 memakai principal in-process `SYSTEM_WORKER` per instalasi dengan capability per handler. Pertahankan database capability roles Media Runtime yang sempit hanya untuk operasi yang ditegakkan SQL grants/triggers (scan, variant, delivery/public-read, cleanup, dan cache invalidation provider-only); role tersebut bukan service/worker terpisah. Sediakan secret/credential yang benar-benar dipakai mode aktif, permission filesystem persisten, monitoring, serta retry penghapusan. Private bucket policy dan cache invalidation eksternal hanya berlaku bila mode provider/CDN diaktifkan.
5. **Pengujian runtime:** PostgreSQL claim/concurrency test, scanner failure/retry test, negative authorization test, storage adapter contract test, dan domain E2E test harus lulus sebelum aktivasi.

## 4. Arsitektur runtime

Pertahankan infrastruktur media netral vendor dan kepemilikan domain yang eksplisit:

- **MediaStoragePort:** membuat target upload privat satu objek; memverifikasi objek terunggah; membaca byte immutable tepat untuk scan; mengembalikan referensi delivery opaque; menghapus versi objek tepat secara idempoten.
- **MediaScanPort / MediaScanWorker:** memproses upload job terverifikasi, memindai versi objek immutable yang sama, dan memperbarui scan status hanya melalui scanner identity terautentikasi.
- **MediaAssetRepository:** query metadata dan purpose/owner/reference; tidak mengekspos storage credential atau raw storage key.
- **MediaDeliveryService:** menegakkan purpose, visibility, status CLEAN, revision publikasi aktif, usage role, dan resource scope sebelum mengembalikan referensi delivery berumur pendek.
- Domain service memiliki pembuatan upload intent, completion, attachment, claim, dan otorisasi read. Shared media layer tidak memiliki keputusan bisnis CMS, Catalog, Payment, Refund, atau Finance.
- Seluruh pemanggilan storage/scanner eksternal dilakukan di luar transaksi PostgreSQL. Gunakan Outbox/retry untuk side effect eksternal.

### 4.1 Alur kanonis

1. Domain service mengautentikasi actor/resource dan menentukan purpose/visibility di server.
2. Satu transaksi DB membuat MediaAsset (PENDING_SCAN), MediaAssetUploadIntent (AUTHORIZED), audit, dan Outbox job.
3. Setelah commit, MediaStoragePort mengembalikan target upload write-only satu objek berumur pendek pada private quarantine.
4. CMS/Catalog menggunakan endpoint complete khusus domain yang sudah ada. Server memverifikasi byte aktual, checksum, MIME, ukuran, dan versi objek immutable, lalu mengubah intent menjadi UPLOADED dan mengantrekan scan.
5. Refund/Finance mempertahankan endpoint claim/finalization domain yang sudah ada. Endpoint PaymentSubmission hanya berlaku pada ekstensi pembayaran manual generik dan tidak digunakan NUN V1. Endpoint memverifikasi objek terunggah dan mengantrekan scan bila diperlukan; selama scan status belum CLEAN, endpoint mengembalikan MEDIA_SCAN_PENDING yang dapat dicoba ulang tanpa membuat asosiasi sumber atau mengklaim intent.
6. Authenticated scanner worker membaca versi objek immutable yang tepat dan menetapkan CLEAN, REJECTED, atau QUARANTINED.
7. CMS/Catalog hanya dapat attach asset CLEAN dalam purpose masing-masing. Claim bukti/lampiran keuangan hanya satu kali dan atomik dengan asosiasi Booking, RefundPayoutAttempt, atau Expense yang tepat.
8. Delivery publik hanya untuk CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + revision publikasi aktif + usage role yang diizinkan. Purpose keuangan dan RestrictedEvidence tidak pernah masuk daftar CMS/Catalog atau delivery publik.

### 4.2 Batas API domain

Gunakan path dan permission yang sudah ada pada kontrak API:

- CMS: POST /admin/cms/media/upload-intents, POST /admin/cms/media/{mediaAssetId}/complete, GET /admin/cms/media, GET /admin/cms/media/{mediaAssetId}, POST /admin/cms/media/{mediaAssetId}/make-public, POST /admin/cms/media/{mediaAssetId}/rescan. Rescan hanya mengantrekan ulang PENDING_SCAN yang belum memiliki job aktif. Asosiasi media TeamMemberProfile per revision telah diimplementasikan melalui TeamMemberProfile service; asosiasi CMS Page/Gallery/Navigation tetap terpisah dan belum tersedia sebagai alur lengkap.
- Catalog: POST /admin/catalog/media/upload-intents, POST /admin/catalog/media/{mediaAssetId}/complete, GET /admin/catalog/media, GET /admin/catalog/media/{mediaAssetId}, POST /admin/catalog/media/{mediaAssetId}/make-public, POST /admin/catalog/media/{mediaAssetId}/rescan. Rescan hanya mengantrekan ulang PENDING_SCAN yang belum memiliki job aktif; asosiasi media Catalog ke produk/paket belum tersedia sebagai alur lengkap.
- Payment (ekstensi generik untuk instalasi pembayaran manual; tidak aktif pada NUN V1): POST /public/bookings/{bookingReference}/payment-proof-upload-intents, lalu POST /public/bookings/{bookingReference}/payment-submissions. NUN V1 menggunakan Midtrans tanpa upload bukti pelanggan atau PaymentSubmission.
- RefundPayoutException: POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents, lalu POST .../{uploadIntentId}/complete; keputusan verify/reject dan pembacaan proof tetap memakai route exception yang sama.
- Finance: POST /admin/finance/expenses/{expenseId}/attachment-upload-intents, lalu PUT /admin/finance/expenses/{expenseId}/attachment.

Purpose dan visibility tidak pernah dapat dipilih client. Tidak ada route yang menerima pasangan generic resource type/resource ID. Binary read memiliki permission terpisah; metadata read tidak otomatis memberi akses binary.

## 5. Kebijakan file dan storage

- CMS_CONTENT/CATALOG_CONTENT: hanya JPEG dan PNG.
- PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT: JPEG, PNG, dan PDF.
- Maksimum 10 MiB per objek; gambar maksimum 12.000 px per sisi dan 40 MP total; PDF maksimum 20 halaman.
- Tolak HEIC, SVG, GIF/gambar animasi, arsip, executable, file office bermacro, MIME tidak dikenal, ekstensi/MIME tidak cocok, PDF rusak/berpassword/active-content, dan ancaman scanner.
- Hapus metadata EXIF/lokasi gambar dan buat safe variant untuk delivery.
- Upload capability: 15 menit, satu objek, write-only, tanpa list/read/overwrite. Asset UPLOADED yang sudah diverifikasi tidak kedaluwarsa hanya karena TTL capability kemudian lewat.
- Jangan pernah mengekspos storage_key, bucket URL, credential scanner, private signed URL, byte bukti, atau PII pada log, metadata audit, DTO publik, atau pesan error.
- RestrictedEvidenceRecord generik, bila diaktifkan oleh policy instalasi yang sah, tetap menjadi subsistem terenkripsi terpisah dan bukan MediaAsset. NUN V1 tidak membuat evidence identitas/KTP.

## 6. Urutan implementasi

| Tahap | Pekerjaan | Bukti keluar |
|---|---|---|
| 1 | Jalankan preflight DB/storage target aktual dan buat manifest berversi | Tidak ada blocker atau manifest split/quarantine yang ditinjau; bukti checksum/versi objek |
| 2 | Definisikan TypeScript port netral provider dan adapter contract | Unit + contract test dengan fake adapter deterministik |
| 3 | Implementasikan storage dan scanner adapter | Private quarantine, versi objek immutable, authenticated scan, fail-closed retry test |
| 4 | Implementasikan Media infrastructure service dan worker | Lifecycle intent, verifikasi, scan queue, cleanup/outbox, tidak ada kebocoran raw key |
| 5 | Implementasikan route/service media domain CMS dan Catalog | List/create/complete/attach/read dengan scope serta integrasi publikasi |
| 6 | Implementasikan route bukti/lampiran Payment, Refund, Finance | Target binding tepat, claim satu kali, idempotency, audit, permission binary-read |
| 7 | Implementasikan public delivery dan cache invalidation | Hanya media CMS/Catalog CLEAN/PUBLIC pada revision aktif yang dapat di-deliver |
| 8 | Jalankan seluruh security, concurrency, migration, adapter, API, dan E2E suite | Seluruh kriteria penerimaan pada desain SG-008 lulus |
| 9 | Aktifkan per environment | Secret, backup/restore, monitoring, retensi, legal hold, dan runbook rollback terverifikasi |

UI media library/unggahan frontend harus terintegrasi terhadap kontrak API khusus domain yang stabil setelah DTO dan error semantics diimplementasikan. UI tidak boleh mengarang nilai purpose sisi client atau melewati completion/scanning server-side.


### 6.1 Status implementasi pada PR #137

PR #137 masih Draft/Open dan belum di-merge. Status branch saat ini:

- **Tersedia:** shared MediaStorageGateway (create-only upload, server verification, exact-version read/delete, inspect-absence), MediaRuntimeService create/complete untuk CMS/Catalog dan completion REFUND_PROOF yang terikat ke RefundPayoutException, authenticated MediaScanWorker, safe-variant processing worker, public delivery backend, asosiasi media CMS Page (`PageRevisionMedia`) dan TeamMemberProfile per revision, MediaCleanupWorker dengan database capability identity khusus, expiry sweep, Outbox lease/retry, pemeriksaan retention/Legal Hold/association, reservation, exact-version cleanup, dan tombstone; kegagalan penerbitan target proof kini merevoke intent dan mengantrekan cleanup.
- **Sudah diuji pada level kode/SQL di branch:** storage gateway contract tests, cleanup worker unit tests, PostgreSQL lifecycle/role-boundary assertions, tombstone guards, race guard untuk penambahan Legal Hold dan RetentionAssignment setelah reservation, serta E2E CMS Page lokal menggunakan PostgreSQL dan filesystem nyata dari upload, scan boundary deterministik, varian PNG, asosiasi revision, approval PUBLIC, publish, public HTTP GET, unpublish, hingga URL lama 404. Hasil CI exact HEAD harus dilihat terpisah; commit sebelumnya tidak menjadi bukti untuk HEAD baru.
- **Belum menjadi bukti target deployment:** preflight terhadap database target berisi data, inventory/consistency filesystem persisten, provisioning ClamAV pada VPS, reverse proxy/no-store, staging contract/E2E, backup/restore, dan operational alerting. Provider capability manifest, private bucket, serta CDN provisioning hanya diperlukan jika mode provider dipilih; CDN eksternal bukan prasyarat NUN V1.
- **Masih tersisa pada runtime:** penyelesaian integrasi upload/claim/read untuk seluruh domain yang menggunakan media, terutama alur attach/claim bukti RefundPayoutException dan lampiran Finance; asosiasi Gallery/Navigation serta Catalog product/paket; perluasan bukti byte-level, EXIF/PDF dan safe-variant lintas tipe/domain; pengujian end-to-end domain selain CMS Page; workflow approval RetentionAssignment berdasarkan keputusan legal nyata; revoke UPLOADED oleh owner dan grace period dari `uploaded_at`; rekonsiliasi serta E2E lintas domain. MakeMediaPublic dan public delivery CMS Page lokal telah tercakup dalam E2E branch, tetapi belum menjadi bukti staging/production.

Cleanup worker tidak mengarang policy. Tanpa RetentionSubject/RetentionAssignment yang disetujui dan retained_until yang telah lewat, worker tidak menghapus. Upload tanpa pinned version hanya dapat dilanjutkan setelah provider membuktikan quarantine key kosong; object version yang ditemukan atau hasil lookup ambigu berarti fail-closed.

## 7. Hal yang tidak termasuk pada tahap implementasi ini

- Tidak ada perubahan taksonomi purpose SG-008, schema, batas route API, atau permission.
- Tidak ada purpose OPERATIONAL_PRIVATE sampai asosiasi Operations/Crew nyata dirancang secara terpisah.
- Tidak ada page builder CMS atau unggahan HTML/CSS/JS bebas.
- Tidak ada delivery langsung dari public bucket atau penggunaan ulang asset lintas domain secara generik.
- Tidak ada aktivasi production sebelum preflight target dan gerbang provider/scanner lulus.
- Tidak ada pengeditan sumber desain/baseline yang telah disetujui melalui PR implementasi biasa.
