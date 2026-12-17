# SG-008 — Desain Isolasi Purpose Media CMS dan Domain V1

> Status: **DESAIN ENGINEERING DITETAPKAN — baseline teknis V1.** Dokumen ini merupakan kontrak desain SG-008 yang dibekukan dan mempertahankan alasan desain awal. Database purpose/association guard sudah berada pada `main` melalui PR #46; Team Directory, lifecycle MediaAsset, MediaAssetVariant, Media Runtime lokal, public delivery, dan cleanup worker sudah berada pada `main` setelah PR #137 di-merge. Ini belum membuktikan kesiapan production: populated-database/storage preflight, konfigurasi deployment, staging, dan E2E tetap wajib. Bagian yang berjudul baseline awal harus dibaca sebagai kondisi historis sebelum SG-008, bukan keadaan schema saat ini. NUN V1 menggunakan Midtrans: `PAYMENT_PROOF`, `PaymentSubmission`, dan upload bukti pembayaran pelanggan **tidak aktif**. Referensi alur tersebut di bawah adalah ekstensi generik untuk instalasi yang secara eksplisit memilih pembayaran manual; bukan alur website NUN. Gunakan [Spesifikasi Runtime SG-008](./media-runtime-implementation-specification.md) dan [Provisioning Media Runtime](../operations/media-runtime-provisioning.md) untuk status runtime aktual.

## 1. Tujuan dan keputusan desain

SG-008 memastikan setiap MediaAsset memiliki satu pemilik domain/purpose yang ditentukan server dan tidak dapat dipakai lintas domain secara tidak sah. Keamanan tidak hanya bergantung pada filter CMS API atau frontend; PostgreSQL harus menolak asosiasi lintas purpose.

**Keputusan desain utama:** pisahkan CMS dan Catalog menjadi purpose yang berbeda. Menggabungkan keduanya ke satu `PUBLIC_CONTENT` terlalu luas karena CMS Media Library dapat melihat aset Catalog hanya karena keduanya sama-sama konten publik. Public/private visibility adalah sumbu terpisah dari ownership.

Purpose V1 yang direkomendasikan:

| Purpose | Association owner | Klasifikasi |
|---|---|---|
| `CMS_CONTENT` | CMS | Konten halaman, site configuration, dan gallery |
| `CATALOG_CONTENT` | Catalog | Gambar produk dan revision product |
| `PAYMENT_PROOF` | Payment | Bukti pembayaran manual; ekstensi generik non-NUN V1 |
| `REFUND_PROOF` | Refund/Payment | Bukti payout refund |
| `EXPENSE_ATTACHMENT` | Finance | Lampiran expense |

`OPERATIONAL_PRIVATE` tidak dimasukkan ke allowlist V1 karena audit schema saat ini tidak menemukan association table MediaAsset milik Operations/Crew. Tambahkan purpose tersebut hanya ketika domain association nyata dirancang. `RestrictedEvidenceRecord` untuk evidence identitas/peserta yang diizinkan policy instalasi bukan MediaAsset dan tidak masuk purpose taxonomy ini; NUN V1 tidak membuat RestrictedEvidenceRecord KTP.

## 2. Baseline fisik terverifikasi

Audit dilakukan pada `packages/database/prisma/schema.prisma`, `20261205080000_initial_schema/migration.sql`, `20261205090000_integrity_constraints/migration.sql`, [CMS Publication, Versioning, and Media Audit](../audits/cms-publication-versioning-media-audit.md), [CMS Runtime Specification](./cms-runtime-implementation-specification.md), dan [Backend Authorization Matrix](./backend-authorization-matrix.md).

### 2.1 MediaAsset pada baseline sebelum SG-008

Prisma `MediaAsset` berisi:
- `id`, `storage_key`, `original_filename`, `mime_type`, `size_bytes`, `checksum`
- `visibility`, `scan_status`, `uploaded_by_user_id`, `created_at`

Pada baseline sebelum SG-008 belum ada `purpose`; `owner_domain` juga bukan field fisik V1. Pada `main` saat ini, `purpose` sudah NOT NULL dan `storage_key` tetap unik. Model `MediaAsset` juga memiliki `updated_at`, `storage_object_version varchar(500)`, `scanned_at`, metadata scanner, `public_delivery_blocked_at`, `storage_delete_reserved_at`, `storage_delete_started_at`, dan `storage_deleted_at`. Tabel `MediaAssetVariant` menyimpan varian aman yang diturunkan dari object version terpin. SQL migration 0002 pada baseline awal sudah memiliki CHECK:
- `size_bytes >= 0`
- `visibility IN ('PUBLIC','PRIVATE','RESTRICTED')`
- `scan_status IN ('PENDING_SCAN','CLEAN','REJECTED','QUARANTINED')`

Migration 0002 pada baseline awal mempunyai publish-time trigger untuk Page, TravelProduct, dan SiteConfiguration yang memeriksa CLEAN + PUBLIC. Migration SG-008 pada `main` telah memperluas gate tersebut untuk purpose, `public_delivery_blocked_at IS NULL`, dan association/published pointer yang benar. Guard immutable-purpose dan cross-purpose association juga sudah tersedia pada `main`.

### 2.2 Seluruh association yang diverifikasi

| Association table / column | Domain owner | Purpose target | Existing nullability / behavior |
|---|---|---|---|
| `gallery_items.media_asset_id` | CMS | `CMS_CONTENT` | NOT NULL; source/editing gallery record |
| `page_revision_media.media_asset_id` | CMS | `CMS_CONTENT` | NOT NULL; revision snapshot; draft-only association guard sudah ada |
| `site_configuration_revision_media.media_asset_id` | CMS | `CMS_CONTENT` | NOT NULL; revision snapshot; draft-only association guard sudah ada |
| `team_member_profile_revision_media.media_asset_id` | CMS / Team Directory | `CMS_CONTENT` | Schema/association serta owner/revision/publish guards tersedia pada `main` setelah PR #137 di-merge. Publish mensyaratkan owner ACTIVE + published pointer menunjuk revision ini + CLEAN/PUBLIC |
| `product_media.media_asset_id` | Catalog | `CATALOG_CONTENT` | NOT NULL; source/editing relation |
| `travel_product_revision_media.media_asset_id` | Catalog | `CATALOG_CONTENT` | NOT NULL; revision snapshot; draft-only association guard sudah ada |
| `payment_submissions.proof_media_asset_id` | Payment | `PAYMENT_PROOF` | Nullable until proof submitted |
| `refund_payouts.proof_media_asset_id` | Refund/Payment | `REFUND_PROOF` | NOT NULL; SQL CHECK also requires proof |
| `payment_exception_resolutions.proof_media_asset_id` | Payment | `REFUND_PROOF` | Nullable; wajib hanya untuk RETURN_FUNDS dan harus terikat ke PaymentException yang sama |
| `expenses.attachment_media_asset_id` | Finance | `EXPENSE_ATTACHMENT` | Nullable |

Semua relasi saat ini hanya memakai FK ke `media_assets.id`. FK membuktikan asset ada, tetapi tidak membuktikan asset berasal dari domain yang benar. Karena itu satu asset saat ini secara struktur dapat direferensikan bersamaan oleh CMS, Payment, Refund, dan Finance.

Tidak ditemukan relasi MediaAsset untuk KTP, Restricted Evidence, atau Crew/Operations documents. Jangan menambahkan purpose fiktif untuk domain yang belum mempunyai association.

## 3. Kepemilikan, purpose, visibility, dan status pemindaian

Empat konsep harus tetap terpisah:

- **Purpose**: domain owner yang boleh mengelola/menautkan asset.
- **Visibility**: apakah binary boleh public, internal/private, atau restricted.
- **Scan status**: hasil quarantine/scanning.
- **Publication association**: apakah asset benar-benar dipakai oleh revision yang sedang dipublikasikan.

Contoh:
- `CMS_CONTENT + PRIVATE + CLEAN`: CMS boleh mengelola sesuai permission; tidak public sampai explicit MakeMediaPublic.
- `CMS_CONTENT + PUBLIC + PENDING_SCAN`: belum boleh public.
- `CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + public_delivery_blocked_at NOT NULL`: tetap tidak public sampai owner media manager mengotorisasi ulang melalui MakeMediaPublic.
- `CATALOG_CONTENT + PUBLIC + CLEAN`: belum public hanya karena status asset; harus terkait ke published TravelProductRevision yang aktif.
- `PAYMENT_PROOF + RESTRICTED + CLEAN`: hanya Payment proof access path yang berwenang.
- `EXPENSE_ATTACHMENT + RESTRICTED + CLEAN`: hanya Finance attachment access path yang berwenang.

Tidak ada purpose yang otomatis berarti public.

## 4. Model data dan invarian DB

### 4.1 Perluasan MediaAsset

Struktur yang telah diterapkan pada `main` melalui PR #46:
- `purpose varchar(32)` pada `MediaAsset`.
- CHECK allowlist V1: `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, `EXPENSE_ATTACHMENT`.
- Kolom final harus NOT NULL setelah backfill selesai. Jangan memakai default `CMS_CONTENT`, `CATALOG_CONTENT`, atau purpose lain.
- Purpose ditentukan oleh alur upload domain yang dijalankan server; client tidak mengirim atau mengubah purpose.
- Purpose bersifat immutable setelah dibuat. Backfill dilakukan sebelum immutable trigger dipasang. Perubahan purpose saat runtime ditolak, termasuk melalui SQL langsung dari role database aplikasi.
- `storage_key` immutable setelah asset dibuat; database menolak perubahan agar objek yang telah dipindai tidak dapat diganti di bawah metadata yang sama.

### 4.2 Pemetaan asosiasi ke purpose

Database harus menegakkan pemetaan di §2.2 untuk semua INSERT dan UPDATE FK media. Association tidak boleh berpindah ke asset dengan purpose lain. `team_member_profile_revision_media` belum ada pada baseline sebelum Team Directory; migration PR #137 yang sudah merged ke `main` menambahkan purpose guard CMS_CONTENT pada INSERT/UPDATE serta owner/revision guard yang memastikan revision milik aggregate yang sama. Publication gate memastikan aggregate ACTIVE dan `published_revision_id` menunjuk revision pemilik media. Jangan membuat migration duplikat.

**Penegakan pada `main`:** fungsi trigger PL/pgSQL generik menerima expected purpose melalui `TG_ARGV` dan telah dipasang pada lima tabel asosiasi CMS/Catalog baseline; migration Team Directory PR #137 menambahkan purpose-association trigger keenam untuk `team_member_profile_revision_media`. Jalur finansial memakai claimed-source/typed-target validation terpisah. Trigger:
1. berjalan sebelum INSERT atau UPDATE kolom `media_asset_id`;
2. jika media ID NULL dan relasi memang nullable, lanjutkan;
3. membaca `media_assets.purpose` dari parent row;
4. menolak bila parent tidak ada atau purpose tidak sama dengan expected purpose;
5. tetap mempertahankan FK normal sebagai referential integrity.

Tambahkan trigger terpisah yang menolak UPDATE `media_assets.purpose` dan `storage_key` setelah create. Trigger DB bukan pengganti authorization service; keduanya wajib.

Alternatif composite FK dengan discriminator purpose pada setiap row asosiasi dapat digunakan bila hasil prototype menunjukkan pendekatan tersebut lebih sederhana. Namun, pendekatan ini menambah kolom discriminator berulang dan beban sinkronisasi Prisma/SQL. Rekomendasi baseline adalah trigger karena setiap tabel asosiasi memiliki satu konstanta purpose yang diharapkan dan FK yang sudah ada tetap dipertahankan. CHECK biasa tidak dapat membaca row MediaAsset lain sehingga tidak cukup untuk menegakkan purpose lintas tabel.

Asset bukti/lampiran keuangan tidak boleh digunakan ulang pada record sumber yang berbeda. Baseline menegakkan one-time binding melalui `MediaAssetUploadIntent.media_asset_id` yang UNIQUE, target bertipe yang immutable, dan financial-claim triggers yang memverifikasi sumber serta target yang sama sebelum intent menjadi CLAIMED. M3B menambahkan claim binding untuk PaymentException RETURN_FUNDS; M3B2 menambahkan claim binding untuk RefundPayoutException. Karena itu, dokumen ini tidak mengklaim adanya unique index langsung pada setiap kolom `proof_media_asset_id`/`attachment_media_asset_id`; trigger + satu intent per asset adalah enforcement yang tersedia pada `main`. Jika kelak ada source path yang tidak memakai typed intent/claim guard, barulah diperlukan constraint/index source-specific terpisah. CMS_CONTENT dan CATALOG_CONTENT boleh digunakan oleh beberapa asosiasi dalam purpose masing-masing karena snapshot revision dapat menggunakan ulang asset visual yang sama.

### 4.3 Persistensi intent upload yang terikat pada domain

`MediaAssetUploadIntent` merupakan record workflow upload yang mengikat MediaAsset yang dibuat dengan purpose domain, resource sumber, expiry, dan one-time claim. Untuk evidence keuangan, purpose saja tidak cukup: asset PAYMENT_PROOF yang diunggah saat membuka Booking A tidak boleh dipasang ke Booking B. Model bertipe dasar beserta penegakan target-binding telah diimplementasikan pada `main` melalui PR #46. M3B telah menambahkan `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS; M3B2 menambahkan `refund_payout_exception_id` untuk bukti RefundPayoutException. Keduanya memiliki typed FK/CHECK dan claim/source-binding ke target Payment-owned yang tepat. Penyelesaian upload/scanning untuk proof ini memakai Media Runtime yang sudah tersedia pada `main` setelah PR #137 di-merge. Perluasan financial target ini terpisah dari lima purpose-association triggers dan keluarga enforcement SG-008 lainnya. Migration SG-008 baseline membuat 13 trigger yang diperiksa catalog assertion: lima purpose-association, tiga asset/upload-intent lifecycle/immutability/visibility, tiga financial-claim, dan dua deferred integrity/claimed-source. Team Directory menambahkan purpose-association trigger keenam; trigger lifecycle/pointer/publication khusus Team dihitung terpisah.

Field canonical MediaAssetUploadIntent (baseline SG-008 + typed extensions M3B/M3B2):
- `id uuid PK`, `media_asset_id uuid UNIQUE NOT NULL`, `purpose varchar(32) NOT NULL`
- `booking_id uuid NULL`, `refund_payout_attempt_id uuid NULL`, `payment_exception_return_payout_attempt_id uuid NULL` (M3B), `refund_payout_exception_id uuid NULL` (M3B2), `expense_id uuid NULL`
- `status varchar(24) NOT NULL`: `AUTHORIZED`, `UPLOADED`, `CLAIMED`, `EXPIRED`, `REVOKED`, `DELETING`, `DELETED`; state cleanup tersedia pada `main` setelah PR #137 di-merge.
- `expires_at timestamptz NOT NULL` (upload authorization expiry), `uploaded_at timestamptz NULL`, `claimed_at timestamptz NULL`, `delete_reserved_at timestamptz NULL`, `deleted_at timestamptz NULL`, timestamps, optional creator identity; deletion fields tersedia pada `main`.
- `expires_at` hanya berlaku selama status `AUTHORIZED`. Jika object diverifikasi sebelum waktu kedaluwarsa, intent berubah menjadi `UPLOADED`; kedaluwarsa tidak membatalkan object yang sudah diverifikasi dan bukan batas waktu claim.

Invarian wajib:
- Composite FK `(media_asset_id, purpose)` → `MediaAsset(id, purpose)`; UNIQUE `(id, purpose)` pada MediaAsset telah tersedia di `main` melalui baseline SG-008/PR #46.
- Kolom target terikat pada purpose: PAYMENT_PROOF wajib memiliki tepat satu `booking_id`; REFUND_PROOF wajib memiliki tepat satu dari `refund_payout_attempt_id` (RefundPayout), `payment_exception_return_payout_attempt_id` (PaymentExceptionReturnPayoutAttempt dengan resolution RETURN_FUNDS), atau `refund_payout_exception_id` (RefundPayoutException); EXPENSE_ATTACHMENT wajib memiliki tepat satu `expense_id`; CMS_CONTENT/CATALOG_CONTENT tidak memiliki kolom target keuangan. Typed FK/CHECK dan claim/source-binding untuk target PaymentException RETURN_FUNDS tersedia melalui M3B dan RefundPayoutException melalui M3B2 pada `main`; jangan membuat migration duplikat.
- CHECK memastikan kombinasi target eksklusif dan target wajib sesuai purpose. Jangan gunakan pointer polymorphic generik `resource_type/resource_id`.
- Upload intent keuangan hanya dapat di-claim satu kali. Status claim dan asosiasi sumber diubah dalam transaksi DB yang sama; non-reuse dibuktikan oleh `media_asset_id` UNIQUE, target intent immutable, dan trigger typed claim. Jangan mengasumsikan unique index langsung pada setiap kolom proof/attachment.
- `MediaAsset.scan_status = CLEAN` wajib sebelum claim; status upload intent saja tidak berarti scanner telah menyetujui asset.
- MediaAssetUploadIntent merupakan record workflow upload yang persisten, bukan row wajib untuk setiap MediaAsset. MediaAsset CMS/Catalog legacy/impor dapat tersedia tanpa intent; workflow upload baru membuat satu intent untuk setiap asset baru.
- CHECK `(status = 'CLAIMED') = (claimed_at IS NOT NULL)`; CLAIMED hanya valid untuk PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT. REFUND_PROOF dapat di-claim oleh RefundPayout, PaymentExceptionResolution RETURN_FUNDS melalui PaymentExceptionReturnPayoutAttempt, atau RefundPayoutException. Upload intent CMS_CONTENT/CATALOG_CONTENT tetap UPLOADED dan tidak pernah di-claim satu kali. Status UPLOADED/CLAIMED mewajibkan `uploaded_at`; `expires_at` hanya mengakhiri otorisasi upload, bukan upload yang sudah diverifikasi. Asset UPLOADED yang belum terasosiasi menjadi kandidat cleanup setelah `uploaded_at` + masa tenggang konfigurasi jika tidak memiliki asosiasi/Legal Hold.
- `media_asset_id`, `purpose`, dan referensi target bertipe bersifat immutable setelah intent dibuat. Field lifecycle `status`, `claimed_at`, `delete_reserved_at`, dan `deleted_at` hanya berubah melalui workflow pemiliknya. Transisi upload: AUTHORIZED → UPLOADED; AUTHORIZED → EXPIRED setelah `expires_at`; AUTHORIZED/UPLOADED → REVOKED bila dibatalkan/ditolak; UPLOADED → CLAIMED hanya untuk purpose keuangan. Pada cleanup runtime `main`: EXPIRED/REVOKED → DELETING setelah reservation atomik; DELETING dapat di-retry dengan pinned object version dan latch tetap aktif; DELETING → DELETED hanya setelah exact-version absence terkonfirmasi. CLAIMED dan DELETED terminal; DELETING tidak dapat di-claim. EXPIRED hanya berlaku sebelum upload terverifikasi; UPLOADED tidak menjadi expired hanya karena `expires_at` terlewati.
- Asset CMS/Catalog boleh tetap tidak di-claim dan dipasang ke beberapa record revision/sumber dengan purpose yang sama. Evidence keuangan memiliki relasi satu-ke-satu dengan record sumbernya.
- Asset expired/revoked/belum di-claim hanya boleh menjadi kandidat cleanup setelah grace period (untuk UPLOADED), rekonsiliasi seluruh association, exact object version, dan Legal Hold. Dengan lock UploadIntent → MediaAsset (dan hold locks lebih dahulu), intent DELETING/delete_reserved_at, MediaAsset.storage_delete_reserved_at, dan Outbox cleanup intent dibuat atomik sebelum I/O; claim/association yang datang setelah reservation ditolak. Retry mempertahankan DELETING, kedua reservation latch, dan menargetkan versi yang sama. Reservation tidak dapat dibatalkan setelah commit; `storage_delete_started_at` menandai batas irreversible tepat sebelum destructive provider request pertama dan tidak pernah di-reset. Setelah provider mengonfirmasi versi itu sudah tidak ada (termasuk hasil idempoten already-absent yang diverifikasi), satu transaksi menandai intent DELETED dan MediaAsset.storage_deleted_at; row MediaAsset/intent dipertahankan sebagai tombstone. CLAIMED financial evidence tidak pernah masuk orphan cleanup ini; ia tetap no-action sampai RETENTION-MEDIA-003 safe archive/detachment contract diselesaikan.

Model ini mengikat bukti pembayaran manual generik (bila diaktifkan instalasi lain) ke Booking, bukti Refund ke RefundPayoutAttempt, bukti RETURN_FUNDS ke PaymentExceptionReturnPayoutAttempt, bukti exceptional duplicate transfer ke RefundPayoutException, dan lampiran Finance ke Expense. NUN V1 memakai Midtrans dan tidak mengaktifkan PaymentSubmission/customer payment-proof upload. Alur Finance membuat Expense terlebih dahulu tanpa lampiran, kemudian melakukan upload dan attach; kegagalan upload tidak merusak atau menggandakan record Expense.

Target-binding guard pada asosiasi keuangan wajib memvalidasi purpose dan resource sumber:
- PaymentSubmission: upload intent harus PAYMENT_PROOF, UPLOADED, MediaAsset CLEAN + RESTRICTED, dan `MediaAssetUploadIntent.booking_id` harus sama dengan Booking yang ditelusuri melalui `PaymentSubmission.payment_obligation_id`. `expires_at` tidak diperiksa ulang setelah status menjadi UPLOADED. Claim intent dan pembuatan PaymentSubmission dilakukan dalam transaksi yang sama.
- RefundPayout: upload intent harus REFUND_PROOF dan menargetkan RefundPayoutAttempt dengan `refund_id` yang sama dengan `refund_id` payout; `payout_id` pada attempt yang berhasil harus menunjuk ke RefundPayout tersebut. Gunakan deferred constraint trigger atau validasi setara pada tingkat transaksi karena relasi payout dan attempt diselesaikan dalam satu transaksi.
- PaymentException RETURN_FUNDS: upload intent harus REFUND_PROOF dan `payment_exception_return_payout_attempt_id` harus menunjuk payout attempt yang sama; attempt harus dimiliki exception yang di-resolve. Asset harus UPLOADED/CLEAN/RESTRICTED; claim intent, finalisasi payout attempt, pembuatan PaymentExceptionResolution, dan AuditEvent harus atomik. `proof_media_asset_id` tidak digunakan untuk CLOSE_DUPLICATE/CLOSE_INVALID.
- Expense: upload intent harus EXPENSE_ATTACHMENT, menargetkan Expense.id yang sama, berstatus UPLOADED, dan MediaAsset CLEAN + RESTRICTED. `expires_at` tidak diperiksa ulang setelah status UPLOADED. Pemasangan lampiran dan perubahan status menjadi CLAIMED dilakukan secara atomik.
- Upload intent keuangan yang sudah di-claim tidak dapat digunakan ulang atau dipindahkan ke record sumber lain. UPDATE asosiasi yang mengganti proof/attachment harus menggunakan intent baru serta mempertahankan jejak audit dan retensi asset lama.

### 4.4 Matriks guard purpose

| Asosiasi | Purpose yang diharapkan | Boleh NULL |
|---|---|---|
| gallery_items | CMS_CONTENT | No |
| page_revision_media | CMS_CONTENT | No |
| site_configuration_revision_media | CMS_CONTENT | No |
| team_member_profile_revision_media (tersedia pada main setelah PR #137 merge) | CMS_CONTENT | No |
| product_media | CATALOG_CONTENT | No |
| travel_product_revision_media | CATALOG_CONTENT | No |
| payment_submissions.proof_media_asset_id | PAYMENT_PROOF | Yes |
| refund_payouts.proof_media_asset_id | REFUND_PROOF | No |
| payment_exception_resolutions.proof_media_asset_id | REFUND_PROOF | Yes; required only for RETURN_FUNDS |
| expenses.attachment_media_asset_id | EXPENSE_ATTACHMENT | Yes |

Trigger juga harus memvalidasi UPDATE yang mengganti `media_asset_id`, bukan hanya INSERT. Trigger tidak boleh mengubah visibility atau scan state.

## 5. Kontrak upload, baca, pemasangan, dan delivery domain

### 5.1 Penetapan purpose oleh server

| Workflow domain | Purpose yang ditetapkan server | Asosiasi yang diizinkan |
|---|---|---|
| CMS Media upload | CMS_CONTENT | GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia, TeamMemberProfileRevisionMedia |
| Catalog media upload | CATALOG_CONTENT | ProductMedia, TravelProductRevisionMedia |
| Generic manual-payment proof upload (non-NUN V1) | PAYMENT_PROOF | PaymentSubmission |
| Refund payout proof upload | REFUND_PROOF | RefundPayout |
| PaymentException return-funds proof upload | REFUND_PROOF | PaymentExceptionResolution |
| Finance expense attachment upload | EXPENSE_ATTACHMENT | Expense |

Tidak ada parameter `purpose` generik yang dikendalikan client. Domain owner memanggil Media application port dengan actor/service context terautentikasi; Media service memvalidasi domain pemanggil dan membuat asset dengan purpose yang sesuai.

### 5.2 Titik masuk upload yang dibatasi per domain

Setiap upload intent dibuat melalui API/use case yang dibatasi pada domain tertentu. Tidak ada endpoint generik yang memungkinkan client memilih purpose.

| Domain | Proposed upload intent boundary | Purpose assigned by server |
|---|---|---|
| CMS | `POST /admin/cms/media/upload-intents` | CMS_CONTENT |
| Catalog | `POST /admin/catalog/media/upload-intents` | CATALOG_CONTENT |
| Payment (ekstensi manual generik; tidak aktif pada NUN V1) | Booking-bound payment proof upload intent | PAYMENT_PROOF |
| Refund | Refund payout-attempt-bound proof upload intent | REFUND_PROOF |
| Payment | `POST /admin/payment-exceptions/{exceptionId}/proof-upload-intents` | REFUND_PROOF bound to exact PaymentException; claim by RETURN_FUNDS resolution |
| Finance | Expense attachment upload intent | EXPENSE_ATTACHMENT |

Setiap alur membuat MediaAsset dalam quarantine, memverifikasi object/checksum/ukuran/MIME, dan menunggu status scanner terautentikasi sebelum domain pemilik dapat memasang/menggunakannya. Expiry upload intent/orphan cleanup ditangani subsistem media/storage; pemasangan asset ke domain merupakan operasi terpisah yang diotorisasi owner. Alur upload bukti pembayaran ini hanya berlaku pada instalasi yang memilih pembayaran manual. NUN V1 menggunakan Midtrans dan tidak menyediakan upload bukti pembayaran pelanggan, `PaymentSubmission`, atau `PAYMENT_PROOF`.

### 5.3 Batas pembacaan dan otorisasi

- Operasi list/read/attach CMS Media Library hanya berlaku untuk `CMS_CONTENT`; asset `CATALOG_CONTENT`, payment/refund/expense tidak dapat ditemukan.
- Pengelolaan media Catalog hanya berlaku untuk `CATALOG_CONTENT` dan tidak menggunakan permission CMS.
- Pembacaan metadata PaymentSubmission dan binary merupakan dua operasi berbeda. `payment.submission.read` tidak otomatis memberi hak mengunduh file. Tambahkan permission granular `payment.submission.proof.read` untuk binary dengan scope Booking/Payment, alasan, audit, dan step-up sesuai kebijakan sensitivitas.
- Pembacaan metadata Refund dan bukti payout dipisahkan. Tambahkan `payment.refund.payout.proof.read` untuk binary dengan scope subjek, fresh step-up, alasan, dan audit.
- Pembacaan metadata Expense tidak otomatis memberi akses file. Tambahkan `finance.expense.attachment.read`; upload mengikuti `finance.expense.create` ditambah otorisasi upload lampiran eksplisit atau permission `finance.expense.attachment.upload`.
- Pengunjung publik tidak dapat membaca MediaAsset secara langsung berdasarkan UUID/storage key. Delivery publik hanya melalui MediaDeliveryService yang memeriksa snapshot publikasi.
- `RestrictedEvidenceRecord` memakai permission `evidence.restricted.*`, bukan CMS/Media permissions.

Nama permission dan role-to-permission mapping ditentukan ZiroCraft sebagai desain engineering. NUN menetapkan staf nyata yang memperoleh akses berdasarkan tanggung jawabnya; tidak ada role Admin yang otomatis mendapat semua permission.

### 5.4 Gerbang delivery publik

Public delivery hanya untuk:
- `purpose = CMS_CONTENT` atau `CATALOG_CONTENT`;
- `visibility = PUBLIC`;
- `scan_status = CLEAN`;
- `public_delivery_blocked_at IS NULL`;
- association berasal dari revision yang saat ini dipublikasikan; owner Page/SiteConfiguration/TravelProduct harus PUBLISHED, sedangkan TeamMemberProfile harus ACTIVE dan `published_revision_id` menunjuk revision pemilik media;
- usage role diizinkan oleh template;
- tidak ada kondisi unpublish/supersede/withdraw yang membatalkan delivery.

`GalleryItem` dan `ProductMedia` merupakan relasi sumber/editing, bukan sumber delivery publik secara langsung. Website publik membaca snapshot PageRevisionMedia, SiteConfigurationRevisionMedia, TravelProductRevisionMedia, atau TeamMemberProfileRevisionMedia sesuai owner. Status CLEAN + PUBLIC + latch NULL tanpa asosiasi revision yang dipublikasikan tidak menghasilkan public URL.

Asset Payment/refund/expense tidak pernah bersifat publik walaupun `visibility` salah dikonfigurasi menjadi PUBLIC; purpose guard pada delivery harus menolaknya. Sebagai defense-in-depth, purpose non-publik wajib menggunakan `visibility = RESTRICTED` saat dibuat dan delivery tetap harus menolak akses publik.

## 6. Rencana backfill dan migration

### 6.1 Inventarisasi preflight

Sebelum migration enforcement:
1. Hitung seluruh MediaAsset.
2. Hitung references dari sembilan association columns yang tersedia pada baseline saat preflight dijalankan. Setelah migration Team Directory menambahkan `team_member_profile_revision_media`, perluas inventory/cleanup ke seluruh sepuluh association columns.
3. Bentuk reference set per asset ID dan kelompokkan menurut purpose.
4. Audit asal upload dan metadata audit bila asset belum memiliki asosiasi.
5. Simpan manifest asset sumber, jumlah referensi, checksum, versi object storage, dan klasifikasi yang diusulkan.
6. Migration harus dihentikan bila object hilang, checksum tidak cocok, asal-usul ambigu, atau asset lintas purpose belum terselesaikan.

Preflight SQL read-only (jalankan terhadap database target yang tepat sebelum membuat manifest migration):

```sql
WITH media_refs AS (
  SELECT media_asset_id, 'CMS_CONTENT'::text AS purpose, 'gallery_items'::text AS source_table, id::text AS source_id
  FROM gallery_items
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'page_revision_media', id::text
  FROM page_revision_media
  UNION ALL
  SELECT media_asset_id, 'CMS_CONTENT', 'site_configuration_revision_media', id::text
  FROM site_configuration_revision_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'product_media', id::text
  FROM product_media
  UNION ALL
  SELECT media_asset_id, 'CATALOG_CONTENT', 'travel_product_revision_media', id::text
  FROM travel_product_revision_media
  UNION ALL
  SELECT proof_media_asset_id, 'PAYMENT_PROOF', 'payment_submissions', id::text
  FROM payment_submissions
  WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT proof_media_asset_id, 'REFUND_PROOF', 'refund_payouts', id::text
  FROM refund_payouts
  UNION ALL
  SELECT proof_media_asset_id, 'REFUND_PROOF', 'payment_exception_resolutions', id::text
  FROM payment_exception_resolutions
  WHERE proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT attachment_media_asset_id, 'EXPENSE_ATTACHMENT', 'expenses', id::text
  FROM expenses
  WHERE attachment_media_asset_id IS NOT NULL
),
asset_inventory AS (
  SELECT
    ma.id,
    ma.storage_key,
    ma.mime_type,
    ma.size_bytes,
    ma.checksum,
    ma.visibility,
    ma.scan_status,
    COUNT(mr.media_asset_id) AS reference_count,
    COUNT(DISTINCT mr.purpose) AS purpose_count,
    COUNT(DISTINCT mr.source_table || ':' || mr.source_id) AS distinct_source_count,
    ARRAY_AGG(DISTINCT mr.purpose) FILTER (WHERE mr.purpose IS NOT NULL) AS purposes
  FROM media_assets ma
  LEFT JOIN media_refs mr ON mr.media_asset_id = ma.id
  GROUP BY ma.id
)
SELECT *
FROM asset_inventory
ORDER BY purpose_count DESC, reference_count DESC, id;
```

Interpretation:
- `purpose_count > 1`: asset lintas purpose; pisahkan dan petakan ulang sebelum penegakan.
- `purpose_count = 1` dan purpose bersifat finansial dengan `distinct_source_count > 1`: penggunaan ulang asset finansial dalam purpose yang sama; pisahkan per record sumber.
- `reference_count = 0`: kandidat orphan; buktikan asal upload/legal hold atau karantina/pensiunkan. Jangan menetapkan CMS_CONTENT sebagai default.
- Storage key/checksum kosong/null, ukuran tidak valid, atau scan state bukan CLEAN: quarantine/rekonsiliasi; jangan publikasikan atau pasang sebagai bukti tepercaya.
- Query hanya menginventarisasi asosiasi database. Verifikasi storage adapter secara terpisah wajib memastikan object tersedia, versi object immutable, ukuran byte, dan checksum; jangan menyimpulkan object tersedia hanya karena `storage_key` tidak null.
- Simpan hasil, row sumber, verifikasi object, rencana split/remap, reviewer, dan keputusan dalam migration manifest bertanda tangan/berversi. Jalankan ulang tepat sebelum migration dan batalkan jika manifest tidak lagi cocok dengan inventaris aktual.

### 6.2 Aturan klasifikasi

| Referensi yang ada | Klasifikasi |
|---|---|
| Satu atau lebih CMS associations saja | CMS_CONTENT |
| Satu atau lebih Catalog associations saja | CATALOG_CONTENT |
| PaymentSubmission proof saja | PAYMENT_PROOF |
| RefundPayout proof saja | REFUND_PROOF |
| PaymentExceptionResolution proof saja | REFUND_PROOF |
| Expense attachment saja | EXPENSE_ATTACHMENT |
| Beberapa CMS_CONTENT/CATALOG_CONTENT associations dalam satu purpose group | Satu asset boleh dipakai bersama dalam purpose group itu |
| Satu financial asset direferensikan oleh lebih dari satu source record dalam purpose yang sama | Split per source record; financial proof/attachment tidak boleh dipakai ulang walaupun purpose sama |
| References lintas dua atau lebih purpose groups | Split asset: salin binary ke object key baru, buat MediaAsset baru dengan purpose kedua, lalu pindahkan association rows sesuai domain owner |
| Tidak ada association | Gunakan provenance upload yang dapat dibuktikan; jika tidak ada, biarkan unclassified/blocked dan lakukan manual review atau retire |
| Object missing/checksum invalid | Quarantine; jangan klasifikasikan atau publish |

Untuk setiap asosiasi finansial legacy yang valid dan unik, buat MediaAssetUploadIntent berstatus CLAIMED dengan target bertipe yang sesuai (Booking, RefundPayoutAttempt, PaymentException hanya setelah migration target tersedia, atau Expense) dan `claimed_at` yang dapat ditelusuri. Jika satu asset dipakai oleh lebih dari satu record sumber finansial, pisahkan binary/MediaAsset terlebih dahulu dan buat satu intent CLAIMED per record sumber. Asset CMS/Catalog legacy tidak wajib memiliki upload intent.

Jangan menebak purpose dari `uploaded_by_user_id` saja. Uploader dapat memiliki lebih dari satu tanggung jawab; provenance harus berasal dari route/domain upload yang dapat dibuktikan atau association yang tidak ambigu.

### 6.3 Pemisahan lintas purpose

Object storage bukan bagian dari transaksi SQL. Untuk asset yang dipakai lintas purpose:
1. Buat migration job/manifest yang durable dan memuat asset sumber, target purpose, storage key baru, checksum/versi yang diharapkan, serta status.
2. Copy object ke private migration/quarantine namespace dengan key baru.
3. Verifikasi target object size/checksum/version sama dengan source.
4. Dalam satu SQL transaction, buat MediaAsset target dengan purpose baru dan pindahkan hanya association rows milik domain tersebut.
5. Reconcile source/target object and association counts.
6. Hapus source copy hanya setelah tidak ada references dan retention/legal hold mengizinkan; jangan menghapus selama migration/rollback window.

Semua langkah harus idempotent dan resumable. SQL rollback tidak boleh menghapus source object. Jika copy gagal, association lama tetap menunjuk source dan migration job dapat diulang.

### 6.4 Tahapan migration

- **Tahap A — Perluasan:** tambahkan purpose nullable tanpa default; tambahkan migration job/manifest bila terdapat penyalinan lintas purpose. Penulisan dari aplikasi yang sudah ada harus mulai mengirim purpose sebelum penegakan ketat diaktifkan.
- **Tahap B — Klasifikasi/pemisahan:** lakukan inventarisasi dan backfill; selesaikan penggunaan ulang lintas purpose maupun penggunaan ulang asset finansial dalam purpose yang sama; buat MediaAssetUploadIntent CLAIMED untuk setiap proof/lampiran finansial legacy; karantina asset yang tidak dikenal/orphan.
- **Tahap C — Verifikasi:** pastikan setiap asset yang direferensikan memiliki tepat satu purpose yang konsisten dengan seluruh asosiasinya; pastikan tidak ada penggunaan ulang lintas purpose atau penggunaan ulang finansial dalam purpose yang sama; pastikan setiap asosiasi finansial memiliki satu upload intent CLAIMED yang terikat ke resource sumber yang tepat; pastikan object storage tersedia dan checksum/versinya cocok.
- **Tahap D — Penegakan:** tetapkan purpose sebagai NOT NULL; tambahkan CHECK allowlist; pasang trigger immutable untuk purpose/storage_key; aktifkan lima purpose-association trigger baseline pada asosiasi CMS/Catalog; migration Team Directory menambahkan purpose-association trigger keenam untuk `team_member_profile_revision_media`; pertahankan guard financial claim, upload-intent lifecycle, visibility, dan deferred integrity sebagai keluarga terpisah; perluas publication trigger sesuai pemilik revision.
- **Tahap E — Penutupan:** hapus jalur fallback/filter transisi; perbarui API list/read/attach/delivery dan monitoring; simpan manifest migration untuk audit sampai jendela rollback ditutup.

Jika masih ada asset yang belum terselesaikan, Stage D wajib gagal daripada menetapkan default private/public generik. Asset yang tidak diketahui tetap diblokir dan harus diselesaikan secara eksplisit.

## 7. Kegagalan, rollback, dan keselamatan operasional

| Failure | Required behavior |
|---|---|
| Purpose missing on new upload | Reject asset creation |
| Client submits purpose manually | Ignore/reject; server derives purpose from authorized domain route |
| Cross-purpose association insert/update | DB trigger rejects and transaction rolls back |
| Purpose update attempt | Immutable-purpose trigger rejects |
| CMS requests Catalog/Payment/Refund/Finance asset | Deny/not-found; no metadata leakage |
| Payment/Refund/Finance route requests another purpose | Deny and audit |
| Public URL requested for private purpose | Deny regardless of visibility |
| Scanner pending/rejected/quarantined | No public delivery; sensitive read follows domain policy |
| Backfill ambiguous/orphan asset | Keep unclassified/blocked; stop strict migration if unresolved |
| Cross-purpose object copy fails | Keep original associations/source object; retry job |
| SQL re-association fails after object copy | Leave copied object quarantined/orphaned for reconciliation; do not delete source |
| Cleanup races with association insert | FK/trigger/locking and post-commit orphan check prevent deletion of referenced object |
| Migration rollback | Restore association mapping from manifest; preserve both objects until verified |

Penghapusan asset bukan endpoint CMS. Orphan cleanup baseline memeriksa sembilan tabel asosiasi yang sudah ada; setelah migration Team Directory, inventory, orphan cleanup, dan race guard wajib memeriksa seluruh sepuluh tabel asosiasi, state upload, Legal Hold, dan retensi. Asosiasi revision historis dan transaksi tetap dilindungi RESTRICT; jangan menghapus binary hanya karena sudah dilepas dari draft saat ini.

## 8. Kriteria penerimaan dan pengujian database

### Database / migration
- Asset PAYMENT_PROOF tidak dapat dipasang ke lebih dari satu PaymentSubmission; REFUND_PROOF tidak dapat digunakan ulang pada row RefundPayout atau PaymentExceptionResolution berbeda; EXPENSE_ATTACHMENT tidak dapat digunakan ulang pada row Expense berbeda.
- Migration membuat satu MediaAssetUploadIntent CLAIMED yang terikat pada setiap record sumber finansial legacy; penggunaan ulang asset finansial dalam purpose yang sama dipisahkan per sumber; asset CMS/Catalog legacy boleh tidak memiliki upload intent.
- Kolom target dan purpose MediaAssetUploadIntent bersifat immutable; transisi status yang tidak valid ditolak; ketidakcocokan target Booking/RefundPayoutAttempt/PaymentException/Expense ditolak; intent yang sudah di-claim tidak dapat di-claim ulang.
- Sembilan asosiasi baseline menerima hanya purpose yang diharapkan; setelah migration Team Directory, pengujian mencakup asosiasi kesepuluh `team_member_profile_revision_media`.
- Seluruh sembilan jalur INSERT baseline dan jalur kesepuluh target Team Directory harus menolak asset dengan purpose yang salah.
- Seluruh sembilan jalur UPDATE baseline dan jalur kesepuluh target Team Directory menolak reassignment ke asset dengan purpose yang salah.
- Referensi media PaymentSubmission/Expense yang nullable boleh tetap NULL, tetapi tidak boleh menunjuk purpose yang salah jika diisi.
- RefundPayout tetap mewajibkan proof dengan purpose REFUND_PROOF; PaymentExceptionResolution RETURN_FUNDS juga mewajibkan REFUND_PROOF yang terikat pada exception yang sama.
- Purpose MediaAsset tidak dapat diubah setelah dibuat; `storage_key` tidak dapat diganti setelah dibuat.
- Purpose allowlist rejects unknown values; no default purpose exists.
- Composite/publication trigger wajib memeriksa purpose yang benar selain status CLEAN/PUBLIC.
- Preflight migration melaporkan seluruh asset yang direferensikan/tidak direferensikan, referensi ambigu/lintas purpose, object hilang, dan checksum yang tidak cocok.
- Pemisahan lintas purpose harus idempoten, mempertahankan checksum, dapat dilanjutkan, dan aman untuk rollback.

### API/keamanan
- Operasi list/read/attach CMS tidak dapat membuat daftar atau mengakses CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, maupun EXPENSE_ATTACHMENT.
- Operasi list/read/attach Catalog tidak dapat menemukan atau mengakses asset CMS/payment/refund/finance.
- Akses bukti Payment/Refund/Finance memerlukan permission domain, scope resource, dan audit; permission metadata tidak berarti memiliki hak membaca binary.
- Delivery publik mensyaratkan purpose publik yang sesuai, status CLEAN, visibility PUBLIC, revision publikasi terkini, dan role penggunaan yang valid.
- Direct storage key, UUID, stale URL, or guessed object path cannot bypass MediaDeliveryService.
- Purpose tidak diterima dari request client dan tidak diubah oleh callback scanner.
- RestrictedEvidence generik tidak dapat dibuat sebagai MediaAsset dan tidak terlihat pada daftar MediaAsset mana pun. NUN V1 tidak membuat evidence identitas/KTP.

## 9. Kontrak engineering final — V1

Bagian ini menutup keputusan teknis yang sebelumnya masih berupa rekomendasi. API path dan permission yang sudah ditetapkan di API contract/Authorization Matrix tetap canonical; SG-008 tidak membuat permission atau route generik baru.

### 9.1 Matriks final purpose dan visibility

| Purpose | Visibility yang diizinkan | Pemilik upload | Perilaku claim | Delivery publik |
|---|---|---|---|---|
| CMS_CONTENT | PUBLIC, PRIVATE | CMS | UPLOADED; dapat dipasang pada beberapa asosiasi CMS | Hanya revision Page/SiteConfiguration/TeamMemberProfile yang sedang dipublikasikan, CLEAN, `public_delivery_blocked_at IS NULL`, dan usage role valid |
| CATALOG_CONTENT | PUBLIC, PRIVATE | Catalog | UPLOADED; dapat dipasang pada beberapa asosiasi Catalog | Hanya revision TravelProduct yang sedang dipublikasikan, CLEAN, `public_delivery_blocked_at IS NULL`, dan usage role valid |
| PAYMENT_PROOF | RESTRICTED saja | Payment | Satu kali CLAIMED oleh satu PaymentSubmission | Tidak pernah |
| REFUND_PROOF | RESTRICTED saja | Refund/Payment | Satu kali CLAIMED oleh satu RefundPayout atau satu PaymentExceptionResolution | Tidak pernah |
| EXPENSE_ATTACHMENT | RESTRICTED saja | Finance | Satu kali CLAIMED oleh satu Expense | Tidak pernah |

Database CHECK wajib menolak RESTRICTED untuk asset CMS/Catalog V1 dan menolak PUBLIC/PRIVATE untuk purpose keuangan. Aturan ini menjaga Restricted Evidence identitas tetap di luar MediaAsset; NUN V1 tidak mengunggah KTP. Visibility tetap independen dari purpose; PUBLIC saja tidak pernah memberikan akses pengiriman publik.

### 9.2 Bentuk akhir Prisma/SQL

MediaAsset:
- Tambahkan field `purpose String @db.VarChar(32)` tanpa default dan tetapkan NOT NULL pada skema final.
- Field `public_delivery_blocked_at DateTime? @db.Timestamptz(6)` sebagai latch pencabutan public delivery dan `updated_at DateTime @updatedAt @db.Timestamptz(6)` sebagai optimistic-concurrency version sudah tersedia pada `main`.
- Add @@unique([id, purpose]) to support composite references.
- Tambahkan CHECK untuk allowlist lima purpose dan CHECK purpose/visibility sesuai §9.1.
- Pertahankan `storage_key` unik dan immutable. Storage adapter wajib menegakkan semantik object write-once; database key yang immutable saja tidak mencegah object-store overwrite.
- `storage_object_version varchar(500) NULL` merupakan versi/generation immutable yang dipin saat verifikasi object; NULL hanya sebelum object completion terverifikasi. `storage_deleted_at timestamptz NULL` menjadi tombstone metadata setelah penghapusan exact-version terkonfirmasi. Kedua field sudah tersedia pada `main` setelah PR #137 di-merge.
- `purpose`, `storage_key`, `mime_type`, `size_bytes`, dan checksum menjadi immutable setelah verifikasi upload; `storage_object_version` immutable sejak pertama kali dipin dan tidak boleh diganti oleh overwrite/retry. `storage_deleted_at` hanya dapat diisi oleh cleanup worker setelah verifikasi exact-version deletion dan tidak dapat dihapus/di-reset. Asset dengan `storage_deleted_at` terisi tidak dapat di-attach, di-claim, dibaca, atau di-deliver; row metadata tetap disimpan sebagai tombstone dan FK/audit history tidak dihapus. `scan_status` hanya diubah oleh workflow scanner tepercaya. Role DB aplikasi runtime tidak boleh memiliki privilege UPDATE untuk `scan_status`; role/koneksi DB scanner terpisah dengan least privilege hanya boleh mengubah kolom tersebut. Pada downgrade CLEAN → REJECTED/QUARANTINED, scanner menetapkan `public_delivery_blocked_at` saat downgrade jika visibility asset PUBLIC atau terdapat published revision association dan memperbarui `updated_at`, dalam transaksi yang sama dengan scan state dan Outbox. Re-scan CLEAN tidak menghapus latch. Hanya command MakeMediaPublic terotorisasi yang dapat mempromosikan PRIVATE → PUBLIC dan/atau menghapus latch setelah CLEAN + purpose + association checks, serta memperbarui `updated_at`. Perubahan visibility harus diotorisasi owner dan tidak boleh membuat revision published kehilangan media publik tanpa proses yang eksplisit.

MediaAssetUploadIntent:
- id UUID PK
- media_asset_id UUID NOT NULL UNIQUE
- purpose VARCHAR(32) NOT NULL
- booking_id UUID NULL
- refund_payout_attempt_id UUID NULL
- payment_exception_return_payout_attempt_id UUID NULL (tersedia melalui M3B di `main`)
- expense_id UUID NULL
- status VARCHAR(24) NOT NULL
- expires_at TIMESTAMPTZ NOT NULL
- uploaded_at TIMESTAMPTZ NULL
- claimed_at TIMESTAMPTZ NULL
- `delete_reserved_at TIMESTAMPTZ NULL`, `deleted_at TIMESTAMPTZ NULL` sebagai metadata cleanup; `created_at`, `updated_at`, dan `created_by_user_id` opsional (nullable untuk bukti pembayaran Booking publik).
- Composite FK (media_asset_id, purpose) → media_assets(id, purpose).
- Typed FK ke `bookings(id)`, `refund_payout_attempts(id)`, `payment_exception_return_payout_attempts(id)`, `refund_payout_exceptions(id)`, dan `expenses(id)`, seluruhnya ON DELETE RESTRICT; relasi PaymentException menggunakan attempt/exception target yang typed, bukan FK langsung ke `payment_exceptions`.
- CHECK bentuk target: CMS_CONTENT/CATALOG_CONTENT mewajibkan semua kolom target bernilai NULL; PAYMENT_PROOF hanya memerlukan `booking_id`; REFUND_PROOF hanya memerlukan tepat satu dari `refund_payout_attempt_id`, `payment_exception_return_payout_attempt_id`, atau `refund_payout_exception_id`; EXPENSE_ATTACHMENT hanya memerlukan `expense_id`. Target `payment_exception_return_payout_attempt_id` hanya valid untuk payout attempt RETURN_FUNDS; typed FK/CHECK tersedia pada `main` melalui M3B/M3B2.
- CHECK bentuk status/timestamp: AUTHORIZED tidak memiliki `uploaded_at`/`claimed_at`; UPLOADED memiliki `uploaded_at` tanpa `claimed_at`; CLAIMED memiliki kedua timestamp dan hanya berlaku untuk alur keuangan; EXPIRED tidak memiliki `uploaded_at`/`claimed_at`; REVOKED tidak memiliki `claimed_at` dan boleh mempertahankan `uploaded_at` jika object yang telah diunggah dicabut; DELETING/DELETED hanya boleh berasal dari EXPIRED/REVOKED, mewajibkan `delete_reserved_at`, dan DELETED juga mewajibkan `deleted_at`. Status DELETING/DELETED tidak dapat di-claim. DB trigger menegakkan transisi yang sah serta sifat immutable kolom asset/purpose/target.
- Tambahkan indeks untuk `(status, expires_at)`, `(purpose, status, uploaded_at)`, dan setiap pencarian target bertipe yang tidak null. Jangan menambahkan `resource_type/resource_id` generik.

Financial source uniqueness:
- Indeks unik parsial pada `payment_submissions(proof_media_asset_id)` dengan kondisi `proof_media_asset_id IS NOT NULL`.
- Unique index/constraint on refund_payouts(proof_media_asset_id).
- Indeks unik parsial pada `expenses(attachment_media_asset_id)` dengan kondisi `attachment_media_asset_id IS NOT NULL`.
- Perilaku nullable yang sudah ada tetap dipertahankan: PaymentSubmission dan Expense boleh tidak memiliki lampiran jika workflow/metode mengizinkannya; RefundPayout tetap mewajibkan bukti.

Purpose-association dan financial-claim guards:
- Lima purpose-association trigger baseline masing-masing memakai expected purpose tetap untuk GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia, ProductMedia, dan TravelProductRevisionMedia. Migration Team Directory menambah trigger keenam untuk TeamMemberProfileRevisionMedia.
- Setiap guard asosiasi menolak asset yang hilang/purpose salah/sedang dihapus dan mempertahankan FK yang sudah ada. INSERT dan UPDATE harus diuji.
- Untuk alur keuangan, validasi target-binding memeriksa resource sumber yang tepat dan one-time upload-intent claim. Alur PaymentException memeriksa exception yang sama dan hanya RETURN_FUNDS; ini merupakan financial-claim validation, bukan purpose-association trigger.
- Upload-intent lifecycle, claimed-source, identity immutability, visibility-change, dan deferred integrity triggers adalah keluarga enforcement terpisah; jangan menggabungkan jumlahnya dengan purpose-association triggers.
- Trigger dan workflow upload/claim/revoke mengambil lock dalam urutan kanonis: domain aggregate/attempt → MediaAssetUploadIntent → MediaAsset. CMS/Catalog association tanpa intent memakai owning aggregate/revision → MediaAsset. Orphan cleanup memakai hold locks (RetentionSubject → LegalHoldSubject → LegalHoldCase) → MediaAssetUploadIntent → MediaAsset; Finance archive memakai RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset dan tidak mengunci UploadIntent/source aggregate. Tidak boleh ada transaksi yang mengunci MediaAsset dahulu lalu menunggu UploadIntent.
- Publication trigger untuk Page, SiteConfiguration, dan TravelProduct memverifikasi purpose yang sesuai (CMS_CONTENT atau CATALOG_CONTENT), CLEAN + PUBLIC, `public_delivery_blocked_at IS NULL`, dan association revision. Migration Team Directory PR #137 yang sudah merged menambahkan gate untuk TeamMemberProfile: CMS_CONTENT + CLEAN + PUBLIC + latch NULL + revision yang sama dengan published pointer + owner ACTIVE. Gate tersebut tersedia pada `main`.

### 9.3 Siklus hidup intent upload dan semantik kedaluwarsa

| Status | Makna | Status berikutnya yang diizinkan |
|---|---|---|
| AUTHORIZED | Server created asset + intent; upload capability issued | UPLOADED, EXPIRED, REVOKED |
| UPLOADED | Server verified exact object bytes/size/MIME/checksum; scanner may still be pending | CLAIMED (financial only), REVOKED |
| CLAIMED | Financial asset atomically attached to its exact source | Terminal |
| EXPIRED | Upload was not completed before expires_at | Terminal |
| REVOKED | Owner/security workflow cancelled an unclaimed intent | DELETING |
| DELETING | Cleanup reservation committed; exact object version is being deleted/reconciled | DELETED |
| DELETED | Exact object version is confirmed absent; MediaAsset metadata remains as a non-deliverable tombstone | Terminal |

- TTL upload capability: 15 menit. Capability hanya berlaku untuk satu object, write-only, dan tidak dapat melakukan list/read/overwrite object storage.
- Upload yang telah selesai tidak ikut kedaluwarsa saat TTL capability 15 menit berakhir. Claim keuangan dapat dilakukan kemudian selama workflow sumber masih eligible dan intent tetap UPLOADED.
- Penyelesaian upload memverifikasi keberadaan object, jumlah byte aktual, checksum, MIME sniffing, dan sifat immutable object sebelum menetapkan UPLOADED; nilai callback browser tidak pernah dipercaya sebagai bukti.
- CMS/Catalog menggunakan endpoint media-complete eksplisit yang sudah ada. Payment/Refund/Finance tetap menggunakan endpoint claim/finalization kanonis milik domain: endpoint tersebut memverifikasi penyelesaian object dan mengantrekan scanning bila diperlukan. Selama `scan_status` belum CLEAN, endpoint mengembalikan MEDIA_SCAN_PENDING yang dapat di-retry tanpa membuat asosiasi sumber atau melakukan claim intent. Tidak ada endpoint media-complete publik generik.
- `MediaAsset.scan_status` tetap PENDING_SCAN sampai scanner terautentikasi melaporkan CLEAN/REJECTED/QUARANTINED. Penyelesaian upload tidak pernah menetapkan CLEAN.
- Kegagalan/timeout scanner harus fail-closed: pertahankan object dalam quarantine, catat scan job yang dapat di-retry, dan jangan pernah beralih ke pengiriman publik.
- Intent CMS/Catalog tetap berstatus UPLOADED setelah attachment; attachment direpresentasikan oleh association table dan dapat digunakan ulang dalam purpose yang sama sesuai aturan. Intent keuangan berubah menjadi CLAIMED tepat satu kali.
- Upload keuangan yang ditolak/ditinggalkan dicabut dan menjadi kandidat cleanup; submission/attempt baru memerlukan asset dan intent baru.

### 9.4 Validasi file dan kontrak adapter storage

V1 accepted content:
- CMS_CONTENT/CATALOG_CONTENT: JPEG and PNG images only.
- PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT: JPEG, PNG, and PDF.
- HEIC, SVG, GIF/gambar animasi, archive, executable, dokumen Office bermacro, dan seluruh MIME type yang tidak terdaftar ditolak pada V1.
- Ukuran upload maksimum adalah 10 MiB per object. Gambar dibatasi 12.000 pixel pada setiap sisi dan total 40 megapixel. PDF dibatasi maksimal 20 halaman.
- Validasi extension, MIME yang dinyatakan, dan hasil sniffing konten secara terpisah; tolak bila tidak cocok. Sanitasi nama file; storage key harus acak dan dibuat server. Hapus metadata EXIF/lokasi gambar dan buat varian gambar yang aman untuk delivery. PDF dengan active content, file tertanam, proteksi password, struktur rusak, atau ancaman hasil scanner harus ditolak/dikarantina.
- HEIC stays disabled; enabling it requires verified decoder + scanner support and a separately approved change proposal.

Provider-neutral MediaStoragePort must implement:
1. `createUploadTarget`: target quarantine privat untuk satu object, write-only, kedaluwarsa 15 menit, tanpa izin list/read/overwrite.
2. verifyUploadedObject: server-side object existence, byte count, checksum, sniffed MIME, and immutable object/version verification.
3. readObjectForScan: exact verified object bytes, worker-only credential.
4. `getDeliveryReference`: reference opaque hanya setelah pemeriksaan purpose/visibility/scan/revision/usage-role; jangan pernah mengembalikan `storage_key`.
5. deleteObject: idempotent deletion by opaque internal object reference, invoked through retryable worker/outbox.

Adapter wajib membuat object yang telah diverifikasi menjadi immutable sebelum persetujuan scanner (write-once key atau immutable object version). Scanner dan delivery harus merujuk byte immutable yang sama. SDK, nama bucket, URL, atau credential khusus provider tidak boleh masuk ke kontrak domain/application. Pemilihan provider/scanner/CDN merupakan keputusan deployment dan tidak mengubah baseline schema/API ini.

### 9.5 Peta API kanonis dan otorisasi

Kontrak yang sudah ada ini merupakan acuan kanonis; jangan membuat endpoint upload `/media` generik atau menerima purpose yang dikirim client.

| Domain | Batas route yang tersedia | Pengikatan purpose/target | Permission |
|---|---|---|---|
| CMS | POST /admin/cms/media/upload-intents, POST /admin/cms/media/{mediaAssetId}/complete, GET /admin/cms/media | CMS_CONTENT; no financial target | cms.media.upload, cms.media.read, cms.media.manage for rescan/lifecycle |
| Catalog | POST /admin/catalog/media/upload-intents, POST /admin/catalog/media/{mediaAssetId}/complete, GET /admin/catalog/media | CATALOG_CONTENT; no financial target | catalog.product.media.upload, catalog.product.media.read, catalog.product.media.manage |
| Payment (ekstensi pembayaran manual generik; non-NUN V1) | POST /public/bookings/{bookingReference}/payment-proof-upload-intents, then POST /public/bookings/{bookingReference}/payment-submissions | PAYMENT_PROOF terikat ke Booking; submission mengklaim satu kali | Verified Booking access + rate limit + Idempotency-Key; binary read payment.submission.proof.read |
| Refund | POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents, then POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/complete | REFUND_PROOF bound to exact RefundPayoutAttempt; successful completion creates RefundPayout and claims once | payment.refund.payout + fresh MFA step-up; binary read payment.refund.payout.proof.read |
| Payment exception | POST /admin/payment-exceptions/{exceptionId}/proof-upload-intents, then POST /admin/payment-exceptions/{exceptionId}/resolutions | REFUND_PROOF bound to exact PaymentException; claimed only by RETURN_FUNDS resolution | payment.exception.resolve + fresh MFA step-up; binary read payment.exception.proof.read |
| Finance | POST /admin/finance/expenses/{expenseId}/attachment-upload-intents, then PUT /admin/finance/expenses/{expenseId}/attachment | EXPENSE_ATTACHMENT bound to exact Expense; attach claims once | finance.expense.attachment.upload; binary read finance.expense.attachment.read |

Untuk Payment, Refund, PaymentException, dan Finance, server menentukan purpose dan visibility; client tidak pernah mengirim kedua nilai tersebut. Mutasi publik Payment memerlukan akses Booking terverifikasi, rate limit, kontrol Origin/CSRF yang tepat sesuai kontrak mutasi publik, dan Idempotency-Key. Operasi upload/attach staf memerlukan resource scope dan audit. Penyelesaian payout Refund memerlukan step-up terbaru dan tidak dapat mencatat sukses tanpa proof intent CLEAN yang tepat. Hak baca metadata tidak otomatis memberikan hak baca binary keuangan.

Metadata dan preview CMS/Catalog dibatasi pada purpose masing-masing. Pengiriman publik hanya melalui MediaDeliveryService dan revision yang sedang dipublikasikan; tidak diizinkan bypass menggunakan UUID, storage key, direct bucket URL, URL draft lama, atau private signed URL permanen.

### 9.6 Kontrak transaksi, konkurensi, dan idempotency

- Pembuatan intent: validasi aktor/resource/purpose dan metadata file; dalam satu transaksi SQL buat MediaAsset (PENDING_SCAN) + MediaAssetUploadIntent (AUTHORIZED) + AuditEvent/Outbox. Lakukan commit sebelum meminta target upload dari provider. Jika pembuatan target gagal, cabut intent dan antrekan cleanup; retry dengan idempotency key yang sama mengembalikan intent logis yang sama atau conflict deterministik.
- Penyelesaian upload: verifikasi object immutable di luar transaksi SQL; kemudian kunci intent → asset, ubah AUTHORIZED menjadi UPLOADED, pertahankan scan state PENDING_SCAN, dan antrekan pekerjaan scanner + audit dalam satu transaksi. Penyelesaian berulang dengan object terverifikasi yang sama bersifat idempoten; byte/checksum yang berbeda ditolak.
- Pemasangan CMS/Catalog: kunci aggregate/revision milik domain → asset; verifikasi purpose, CLEAN, visibility, role, dan constraint DRAFT/owner yang berlaku; buat asosiasi dan audit dalam transaksi yang sama. Jangan melakukan claim pada upload intent CMS/Catalog.
- Claim Payment pada ekstensi pembayaran manual generik: kunci Booking → PaymentObligation → upload intent → MediaAsset; verifikasi target Booking, PAYMENT_PROOF, UPLOADED, CLEAN, RESTRICTED; buat PaymentSubmission dan tandai intent CLAIMED dalam transaksi yang sama. Kedaluwarsa intent tidak diperiksa ulang setelah UPLOADED. NUN V1 tidak menjalankan alur ini karena pembayaran pelanggan memakai Midtrans.
- Claim Refund: kunci Refund → RefundPayoutAttempt → upload intent → MediaAsset; verifikasi Refund yang sama, attempt yang tepat, REFUND_PROOF, UPLOADED, CLEAN, RESTRICTED; buat RefundPayout, hubungkan attempt sukses melalui `payout_id`, dan tandai intent CLAIMED dalam transaksi yang sama. Deferred constraint trigger memvalidasi siklus payout/attempt saat commit.
- Claim bukti RETURN_FUNDS PaymentException: kunci PaymentException → PaymentExceptionReturnPayoutAttempt → upload intent → MediaAsset; verifikasi attempt milik exception yang sama, REFUND_PROOF, UPLOADED, CLEAN, RESTRICTED; finalisasi attempt SUCCEEDED, buat PaymentExceptionResolution, dan tandai intent CLAIMED dalam transaksi yang sama. Typed target `payment_exception_return_payout_attempt_id` beserta FK/CHECK dan claim/source-binding sudah tersedia pada `main` melalui M3B; route tetap memerlukan Media Runtime PR #137 untuk upload, scan, dan delivery bukti.
- Claim Expense: kunci Expense → upload intent → MediaAsset; verifikasi target Expense yang tepat, EXPENSE_ATTACHMENT, UPLOADED, CLEAN, RESTRICTED; pasang attachment dan ubah status menjadi CLAIMED dalam transaksi yang sama.
- Claim menggunakan transisi state kondisional `WHERE status = UPLOADED`; hanya satu claimant konkuren yang dapat berhasil. Semua route upload/submission publik yang mengubah state mewajibkan Idempotency-Key; operasi create/complete/attach staf harus idempoten berdasarkan request key berscope atau expected resource version.
- Penyalinan/penghapusan storage dan pemanggilan scanner tidak boleh berjalan selama lock Booking/Refund/Expense masih dipegang. Efek eksternal dijalankan melalui outbox/retry setelah commit.

### 9.7 Cleanup, retensi, dan rollback

- Otorisasi upload kedaluwarsa setelah 15 menit. Intent AUTHORIZED yang melewati expiry berubah menjadi EXPIRED. Asset keuangan berstatus UPLOADED tetapi belum di-claim menjadi kandidat cleanup setelah 24 jam; asset CMS/Catalog berstatus UPLOADED tetap tersedia pada Media Library dan baru menjadi kandidat cleanup setelah 30 hari tanpa asosiasi.
- Asset REJECTED/QUARANTINED mengikuti aturan investigasi keamanan/retensi tersendiri; asset tersebut tidak langsung dihapus oleh orphan cleanup biasa.
- Cleanup baseline memeriksa sembilan tabel asosiasi yang ada; setelah migration Team Directory, cleanup wajib memeriksa seluruh sepuluh tabel asosiasi, state upload intent, Legal Hold, dan DataRetentionPolicy aktif. Gunakan protokol row-lock/conditional delete agar asosiasi konkuren yang commit lebih dahulu akan terlihat/ditolak oleh cleanup, atau kalah terhadap penghapusan asset/FK. Referensi revision historis dan keuangan tetap dilindungi RESTRICT.
- Untuk asset eligible yang tidak direferensikan, satu transaksi DB mencatat event deletion Outbox internal dan menghapus row upload-intent/MediaAsset yang belum di-claim; worker Outbox menghapus object immutable yang tepat setelah commit. Penghapusan storage bersifat idempoten/dapat di-retry. Jangan mengekspos storage key internal pada API, proyeksi Outbox publik, atau AuditEvent.
- Asset keuangan yang telah di-claim tetap disimpan bersama record sumbernya sesuai retention policy aktif dan Legal Hold. Penggantian lampiran Expense memerlukan intent baru; intent dan asset lama yang sudah di-claim tetap dapat diaudit/disimpan dan tidak digunakan ulang.
- Penyalinan lintas purpose mengikuti urutan copy → verifikasi checksum/version → remap asosiasi SQL + insert asset baru → rekonsiliasi. Object sumber tidak pernah dihapus selama jendela migration/rollback.
- Migration menggunakan tahapan expand/backfill/verify/enforce/contract. Sebelum purpose menjadi NOT NULL, setiap MediaAsset aktif harus memiliki purpose yang dapat dibuktikan; setiap penggunaan ulang lintas purpose dan reuse finansial dalam purpose yang sama harus dipisah; setiap referensi keuangan legacy harus memiliki satu intent CLAIMED yang terikat dengan benar; setiap object yang direferensikan harus tersedia dan cocok checksum-nya.
- Asset unknown/orphan tidak pernah diberi default purpose. Selesaikan provenance secara eksplisit atau quarantine/pensiunkan asset di luar kumpulan MediaAsset aktif menggunakan manifest berversi. Jika record yang belum terselesaikan tidak dapat dikeluarkan dari kumpulan aktif dengan aman, hentikan proses sebelum penegakan NOT NULL.
- Rollback sebelum pemisahan data dapat mengembalikan kolom/trigger additive setelah rollback aplikasi. Setelah object disalin atau asosiasi di-remap, rollback mengikuti manifest dan mempertahankan object sumber/target sampai rekonsiliasi; jangan mengandalkan down migration otomatis yang destruktif. Utamakan perbaikan forward atau restore database/storage yang telah diverifikasi.

### 9.8 Bukti penerimaan wajib

Database/migration:
- Deploy migration PostgreSQL yang bersih serta jalankan Prisma validate/generate.
- Jalankan upgrade fixture test untuk: satu purpose CMS, satu purpose Catalog, satu purpose finansial, penggunaan ulang lintas purpose CMS+Catalog, penggunaan ulang CMS+finansial, penggunaan ulang asset finansial dalam purpose yang sama pada beberapa row sumber, orphan dengan provenance, orphan tanpa provenance, object hilang, checksum tidak cocok, dan payout refund tanpa attempt sukses yang cocok.
- Seluruh sembilan baseline MediaAsset association/reference paths (upload intent, lima asosiasi CMS/Catalog, PaymentSubmission, RefundPayout, dan Expense) harus menolak purpose/owner/target yang tidak cocok melalui guard yang sesuai. Migration Team Directory menambah association path kesepuluh dan purpose-association trigger keenam. Referensi PaymentSubmission/Expense yang nullable tetap boleh NULL; bukti RefundPayout tetap wajib.
- Migration Team Directory preflight: pastikan sembilan baseline MediaAsset association/reference paths tersedia dan seluruh enforcement SG-008 baseline aktif (lima purpose-association triggers serta trigger lifecycle/immutability/visibility/claimed-source/deferred integrity yang terpisah); tidak ada konflik nama tabel/index/trigger target; audit purpose dan referensi media baseline tidak menemukan mismatch/orphan yang belum diselesaikan. Tiga tabel Team baru tidak memiliki backfill; jangan mengubah purpose, association, visibility, atau scan state asset lama.
- TeamMemberProfile DB invariant pada `main` setelah PR #137 di-merge: category/status/sortOrder CHECK; ACTIVE memerlukan published pointer; pointer composite harus menunjuk revision milik owner yang sama dan state yang benar; maksimal satu DRAFT per owner; revision number positif; content_snapshot object JSON dengan displayName nonkosong; ratingValue/reviewCount keduanya null atau pasangan valid; transisi revision dan content immutable ditegakkan trigger.
- TeamMemberProfileRevisionMedia DB invariant pada `main` setelah PR #137 di-merge: hanya PORTRAIT/GALLERY_IMAGE, sortOrder nonnegatif, satu PORTRAIT per revision, owner/revision DRAFT scope dan CMS_CONTENT purpose guard, association row immutable, FK RESTRICT, serta publish gate CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` dan published pointer/ACTIVE owner yang tepat.
- Migration catalog assertion harus memeriksa tiga tabel, FK komposit, partial unique index draft/portrait, CHECK, pointer/revision/association triggers, dan publication gate Team. Tambahkan concurrency tests untuk create/update draft CAS, publish dua revision bersamaan, publish versus scanner downgrade, reorder, serta detach yang menghasilkan revision baru tanpa mengubah association historis.
- Uji CHECK untuk lima purpose, matriks purpose/visibility, XOR target upload intent, konsistensi status/timestamp, dan penolakan purpose yang tidak dikenal.
- Uji konkurensi untuk double claim, dua row sumber yang bersaing meng-claim satu intent, race antara asosiasi dan cleanup, retry scanner, serta percobaan mengubah purpose/storage key yang immutable.
- Pemisahan lintas purpose bersifat idempoten, dapat dilanjutkan, mempertahankan checksum, dan membiarkan object sumber tetap utuh sampai jendela rollback ditutup.

Application/security:
- Uji permission untuk setiap route CMS/Catalog/Payment/PaymentException/Refund/Finance beserta scope resource-nya.
- Purpose/visibility dan scan status yang dikirim client ditolak/diabaikan; callback scanner tanpa identitas worker terautentikasi ditolak.
- CMS tidak dapat membuat daftar/membaca/memasang asset Catalog atau keuangan; Catalog tidak dapat membuat daftar/membaca/memasang asset CMS atau keuangan. TeamMemberProfile hanya dapat memasang CMS_CONTENT yang CLEAN ke revision miliknya pada database instalasi yang sama; attach pending/rejected/quarantined ditolak dan publish memerlukan PUBLIC.
- Pada ekstensi pembayaran manual generik, bukti Payment hanya dapat di-claim oleh PaymentSubmission dengan PaymentObligation yang mengarah ke Booking yang sama dengan target intent. Aturan ini tidak mengaktifkan PaymentSubmission atau upload bukti pembayaran pada NUN V1.
- Bukti Refund hanya dapat di-claim oleh RefundPayoutAttempt yang tepat dan terhubung ke RefundPayout hasil serta Refund yang sama.
- Lampiran Finance hanya dapat di-claim oleh Expense yang tepat.
- Delivery publik mensyaratkan CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + revision publikasi terkini + role yang diizinkan. Untuk TeamMemberProfile, owner harus ACTIVE dan pointer harus menunjuk revision pemilik media. Storage key/UUID/URL lama tidak boleh melewati MediaDeliveryService.
- Pembacaan binary Payment/Refund/PaymentException/Finance memerlukan permission proof/attachment khusus, scope resource, alasan, audit, dan step-up bila ditetapkan. RestrictedEvidence identitas tidak pernah masuk ke MediaAsset.
- Kegagalan scanner/storage harus fail-closed; kegagalan audit/outbox me-rollback transisi state DB terkait; signed URL, byte file, credential storage, PII, atau metadata proof lengkap tidak boleh masuk ke log/audit.

## 10. Kesiapan implementasi dan urutan kerja

### Keputusan desain yang telah ditetapkan ZiroCraft
- Allowlist lima purpose dan sembilan pemetaan asosiasi baseline telah ditetapkan; Team Directory menambahkan pemetaan CMS_CONTENT kesepuluh melalui migration additive sebelum runtime diaktifkan.
- OPERATIONAL_PRIVATE is excluded until a real Operations/Crew MediaAsset association is designed.
- RestrictedEvidenceRecord generik tetap terpisah dari MediaAsset; NUN V1 tidak mengumpulkan atau menyimpan foto KTP.
- Invarian purpose/visibility/status/target-binding, kontrak object immutable, semantik kedaluwarsa upload, batas API, permission, transaction lock, perilaku backfill, cleanup, dan acceptance test telah ditetapkan dalam dokumen ini.
- Tidak diperlukan keputusan bisnis NUN tambahan untuk mengimplementasikan SG-008. NUN memilih grant role dan mengelola konten; ZiroCraft memiliki batas teknis dan penegakannya.

### Gerbang implementasi (bukan keputusan desain yang masih terbuka)
1. Jalankan preflight read-only terhadap setiap database target dan lingkungan storage yang sebenarnya; validasi schema CI repository tidak membuktikan data production/dev kosong atau object storage lengkap.
2. Catat bukti hasil nol row atau setujui migration manifest berversi untuk klasifikasi/pemisahan/quarantine. Hentikan proses jika provenance ambigu, object hilang, checksum tidak cocok, atau referensi lintas purpose belum terselesaikan.
3. Vendor provider/scanner/CDN bukan penghambat schema maupun prasyarat NUN V1. `main` setelah PR #137 di-merge telah menyediakan adapter local filesystem, ClamAV, safe variants, backend public delivery dengan pemeriksaan PostgreSQL per request dan no-store, serta cleanup worker. Sebelum runtime diaktifkan pada deployment, verifikasi persistent volume, permission/ownership, object immutability, scanner worker identity, reverse proxy/no-store, backup/restore, dan retry exact-version deletion. Jika deployment memilih mode provider, barulah adapter provider, object versioning, scanner gateway, delivery invalidation, dan retry penghapusan wajib diverifikasi secara terpisah.
4. Implementasikan Prisma model + migration additive + CHECK purpose/visibility + guard immutable purpose/storage + lima purpose-association trigger baseline + trigger purpose-association keenam untuk Team Directory + perluasan publication gate + constraint keunikan finansial dan pengikatan sumber. Pertahankan keluarga enforcement lain secara terpisah.
5. Luluskan pengujian migration PostgreSQL, fixture backfill, keamanan, konkurensi, dan rollback sebelum schema PR digabung.
6. Implementasi backend upload/complete/attach/read yang dibatasi domain dan worker lokal telah tersedia pada `main`; keberadaan runtime tersebut tidak berarti sudah aktif atau siap production. Pertahankan endpoint per-domain dan jangan merilis endpoint media generik.
7. Runtime media CMS/Catalog sudah berada pada `main`; sebelum aktivasi production, preflight database target harus lulus dan filesystem persisten, ClamAV, reverse proxy/no-store, serta E2E upload-to-public-delivery harus diverifikasi. Alur bukti Payment/Refund/Finance menggunakan batas Media yang sama dengan purpose dan permission masing-masing.
8. Aktivasi production juga memerlukan provisioning secret/credential, backup/restore, monitoring/alerting, verifikasi retensi/legal hold, dan runbook rollback operasional. CDN/cache invalidation eksternal hanya berlaku jika mode provider/CDN dipilih; mode lokal wajib no-store.

## 11. Kesimpulan penetapan desain

SG-008 berstatus **DESAIN ENGINEERING DITUTUP — IMPLEMENTASI BELUM DIMULAI**. Dokumen ini merupakan baseline teknis tetap untuk implementasi SG-008. Desain ini tidak mengotorisasi rollout production; implementasi wajib melewati seluruh gerbang pada §10.

PR implementasi wajib mengikuti dokumen ini dan tidak boleh mengubahnya sebagai bagian dari pekerjaan schema/runtime biasa. Jika implementasi menemukan kontradiksi nyata atau kebutuhan baru, hentikan perubahan terkait dan ajukan proposal perubahan terpisah dengan bukti, analisis dampak, dan persetujuan sebelum memperbarui baseline ini.


## 12. Dokumen kanonis terkait

- [CMS Publication, Versioning, and Media Audit](../audits/cms-publication-versioning-media-audit.md)
- [CMS Runtime Implementation Specification](./cms-runtime-implementation-specification.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [PostgreSQL DDL Design](../domain/postgresql-ddl-design.md) untuk physical schema; [Backend Testing Specification (D10)](./backend-testing-specification.md) untuk acceptance/release gate; status progres pada [Implementation Progress Checklist (T)](./implementation-progress-checklist.md).
- [Booking/Payment API Contracts](../api/api-contracts-booking-payment-v1.md)
- [Operations/Finance API Contracts](../api/api-contracts-operations-finance-outbox-v1.md)
- [Backend Transaction Specifications](../domain/transaction-specifications.md)


## 12. Hasil audit SQL preflight dan migration aktual (10 Desember 2026)

Audit terhadap file aktual pada `main` membedakan bukti database dari bukti object storage:

- `packages/database/prisma/preflight/sg008_media_asset_purpose_preflight.sql` menjalankan transaksi READ ONLY dan menginventarisasi jumlah referensi, purpose, reuse finansial, orphan, visibility, storage key kosong, checksum kosong, ukuran tidak valid, serta payout yang tidak memiliki attempt sukses yang cocok.
- Script tersebut secara eksplisit tidak memeriksa apakah object benar-benar ada di provider storage, versi object yang immutable, byte count aktual, atau checksum yang dihitung dari bytes. Status `REVIEW: VERIFY_STORAGE_OBJECT_AND_CLASSIFICATION` bukan hasil verifikasi object; ini adalah pekerjaan lanjutan pada adapter/manifest storage.
- Blok preflight di migration SG-008 kembali menolak orphan, cross-purpose, reuse finansial, visibility mismatch, metadata kosong/tidak valid, dan payout/attempt yang tidak cocok sebelum menambahkan purpose. Setelah itu migration melakukan backfill purpose dari association yang tidak ambigu, membuat MediaAssetUploadIntent CLAIMED untuk sumber keuangan legacy, dan mencatat AuditEvent. Jadi migration ini memodifikasi data; jangan menyebutnya DDL-only atau menjalankannya tanpa hasil preflight dan rencana rekonsiliasi.
- Script behavior probe SG-008 berjalan dalam transaksi dan diakhiri ROLLBACK; ia menguji lifecycle intent, immutability purpose/storage key, matrix purpose/visibility, target binding, expiry, serta purpose guard generik. Probe tersebut bukan bukti integrasi storage/scanner provider.
- Trigger publikasi Page, TravelProduct, dan SiteConfiguration yang sudah ada diganti implementasi fungsinya oleh migration SG-008 agar memeriksa purpose + CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`. Migration Team Directory telah menambahkan publication gate tersendiri untuk TeamMemberProfile; trigger Team tersedia pada `main` setelah PR #137 di-merge.

### 12.1 Kriteria bukti sebelum enforce atau aktivasi runtime

1. Simpan output SQL preflight read-only per database target dengan timestamp, identitas environment, dan checksum artefak migration.
2. Lampirkan hasil inventory storage yang mencocokkan setiap asset yang direferensikan terhadap object/version, byte count, dan checksum aktual. Jangan menandai storage preflight lulus hanya karena kolom metadata tidak kosong.
3. Selesaikan manifest copy/quarantine/remap untuk orphan atau reuse lintas purpose; pastikan idempotent, resumable, dan sumber object tetap tersedia sampai rekonsiliasi.
4. Jalankan clean migration deploy serta behavior probe SG-008 pada PostgreSQL 18.7 yang sama dengan CI; jalankan juga failure-injection untuk memastikan recovery bila migration terhenti.
5. Verifikasi scanner, storage write-once/versioning, private/public delivery, CDN invalidation, retensi, Legal Hold, dan cleanup race secara terpisah sebelum mengaktifkan runtime media.

`main` saat ini memiliki sepuluh MediaAsset association/reference paths: satu relasi upload intent, enam asosiasi CMS/Catalog termasuk Team Directory, dan tiga sumber finansial (PaymentSubmission, RefundPayout, Expense). Enam asosiasi CMS/Catalog menggunakan purpose-association triggers. Sebelum Team Directory, baseline memiliki sembilan paths dan lima purpose-association triggers. Secara terpisah, migration SG-008 baseline membuat 13 trigger yang diperiksa catalog assertion: lima purpose-association, tiga asset/upload-intent lifecycle/immutability/visibility, tiga financial-claim, dan dua deferred integrity/claimed-source. Trigger lifecycle/pointer/publication khusus Team merupakan tambahan tersendiri. PaymentException typed claim target memperluas validasi finansial, bukan purpose-association trigger atau association path CMS/Catalog.

### Finance evidence retention handoff

CLAIMED REFUND_PROOF and EXPENSE_ATTACHMENT are not eligible for SG-008 orphan cleanup. They may enter a separate Finance-owned retention flow only after RETENTION-MEDIA-003 source policy and trusted lifecycle eligibility are approved. That flow archives the exact pinned source version to private encrypted storage, verifies archive integrity and every typed Finance FK consumer, and preserves the original MediaAsset row as a metadata tombstone. Finance source FKs are never nulled. Legal Hold blocks detachment and destructive cleanup; unresolved legacy hold mapping remains quarantine/no-action. See Data Dictionary, DDL Design, Transaction Specification §19, and RETENTION-MEDIA-003..004.
