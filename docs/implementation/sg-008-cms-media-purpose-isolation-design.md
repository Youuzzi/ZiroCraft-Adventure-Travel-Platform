# SG-008 — CMS Media Purpose and Domain Isolation Design V1

> Status: **ENGINEERING DESIGN CLOSED — V1 technical baseline.** This is the frozen SG-008 design contract. Its schema and SQL sections were authored before implementation and preserve the original design rationale; the database portions are now implemented on `main` through PR #46 (MediaAsset.purpose, MediaAssetUploadIntent, migration/backfill, immutability and association guards). Do not read pre-PR #46 statements below as current schema status; use the current Prisma schema, PostgreSQL Data Dictionary, and [SG-008 runtime specification](./sg-008-media-runtime-implementation-specification.md) for implementation state. Object-storage/scanner/CDN runtime and production activation remain unimplemented.

## 1. Tujuan dan keputusan desain

SG-008 memastikan setiap MediaAsset memiliki satu pemilik domain/purpose yang ditentukan server dan tidak dapat dipakai lintas domain secara tidak sah. Keamanan tidak hanya bergantung pada filter CMS API atau frontend; PostgreSQL harus menolak asosiasi lintas purpose.

**Keputusan desain utama:** pisahkan CMS dan Catalog menjadi purpose yang berbeda. Menggabungkan keduanya ke satu `PUBLIC_CONTENT` terlalu luas karena CMS Media Library dapat melihat aset Catalog hanya karena keduanya sama-sama konten publik. Public/private visibility adalah sumbu terpisah dari ownership.

Purpose V1 yang direkomendasikan:

| Purpose | Association owner | Klasifikasi |
|---|---|---|
| `CMS_CONTENT` | CMS | Konten halaman, site configuration, dan gallery |
| `CATALOG_CONTENT` | Catalog | Gambar produk dan revision product |
| `PAYMENT_PROOF` | Payment | Bukti transfer/payment submission |
| `REFUND_PROOF` | Refund/Payment | Bukti payout refund |
| `EXPENSE_ATTACHMENT` | Finance | Lampiran expense |

`OPERATIONAL_PRIVATE` tidak dimasukkan ke allowlist V1 karena audit schema saat ini tidak menemukan association table MediaAsset milik Operations/Crew. Tambahkan purpose tersebut hanya ketika domain association nyata dirancang. `RestrictedEvidenceRecord` (KTP dan evidence peserta) bukan MediaAsset dan tidak masuk purpose taxonomy ini.

## 2. Verified physical baseline

Audit dilakukan pada `packages/database/prisma/schema.prisma`, `20261205080000_initial_schema/migration.sql`, `20261205090000_integrity_constraints/migration.sql`, [CMS Publication, Versioning, and Media Audit](../audits/cms-publication-versioning-media-audit.md), [CMS Runtime Specification](./cms-runtime-implementation-specification.md), dan [Backend Authorization Matrix](./backend-authorization-matrix.md).

### 2.1 MediaAsset saat ini

Prisma `MediaAsset` berisi:
- `id`, `storage_key`, `original_filename`, `mime_type`, `size_bytes`, `checksum`
- `visibility`, `scan_status`, `uploaded_by_user_id`, `created_at`

Belum ada `purpose` atau `owner_domain` field. `storage_key` unik. SQL migration 0002 sudah memiliki CHECK:
- `size_bytes >= 0`
- `visibility IN ('PUBLIC','PRIVATE','RESTRICTED')`
- `scan_status IN ('PENDING_SCAN','CLEAN','REJECTED','QUARANTINED')`

Migration 0002 juga sudah mempunyai publish-time trigger untuk Page, TravelProduct, dan SiteConfiguration yang memeriksa CLEAN + PUBLIC. Trigger tersebut belum dapat memeriksa purpose karena field purpose belum ada. Belum ditemukan immutable-purpose trigger atau cross-purpose association guard.

### 2.2 Seluruh association yang diverifikasi

| Association table / column | Domain owner | Purpose target | Existing nullability / behavior |
|---|---|---|---|
| `gallery_items.media_asset_id` | CMS | `CMS_CONTENT` | NOT NULL; source/editing gallery record |
| `page_revision_media.media_asset_id` | CMS | `CMS_CONTENT` | NOT NULL; revision snapshot; draft-only association guard sudah ada |
| `site_configuration_revision_media.media_asset_id` | CMS | `CMS_CONTENT` | NOT NULL; revision snapshot; draft-only association guard sudah ada |
| `product_media.media_asset_id` | Catalog | `CATALOG_CONTENT` | NOT NULL; source/editing relation |
| `travel_product_revision_media.media_asset_id` | Catalog | `CATALOG_CONTENT` | NOT NULL; revision snapshot; draft-only association guard sudah ada |
| `payment_submissions.proof_media_asset_id` | Payment | `PAYMENT_PROOF` | Nullable until proof submitted |
| `refund_payouts.proof_media_asset_id` | Refund/Payment | `REFUND_PROOF` | NOT NULL; SQL CHECK also requires proof |
| `expenses.attachment_media_asset_id` | Finance | `EXPENSE_ATTACHMENT` | Nullable |

Semua relasi saat ini hanya memakai FK ke `media_assets.id`. FK membuktikan asset ada, tetapi tidak membuktikan asset berasal dari domain yang benar. Karena itu satu asset saat ini secara struktur dapat direferensikan bersamaan oleh CMS, Payment, Refund, dan Finance.

Tidak ditemukan relasi MediaAsset untuk KTP, Restricted Evidence, atau Crew/Operations documents. Jangan menambahkan purpose fiktif untuk domain yang belum mempunyai association.

## 3. Ownership, purpose, visibility, dan scan state

Empat konsep harus tetap terpisah:

- **Purpose**: domain owner yang boleh mengelola/menautkan asset.
- **Visibility**: apakah binary boleh public, internal/private, atau restricted.
- **Scan status**: hasil quarantine/scanning.
- **Publication association**: apakah asset benar-benar dipakai oleh revision yang sedang dipublikasikan.

Contoh:
- `CMS_CONTENT + PRIVATE + CLEAN`: CMS boleh mengelola sesuai permission; tidak public.
- `CMS_CONTENT + PUBLIC + PENDING_SCAN`: belum boleh public.
- `CATALOG_CONTENT + PUBLIC + CLEAN`: belum public hanya karena status asset; harus terkait ke published TravelProductRevision yang aktif.
- `PAYMENT_PROOF + RESTRICTED + CLEAN`: hanya Payment proof access path yang berwenang.
- `EXPENSE_ATTACHMENT + RESTRICTED + CLEAN`: hanya Finance attachment access path yang berwenang.

Tidak ada purpose yang otomatis berarti public.

## 4. Data model dan DB invariants

### 4.1 MediaAsset extension

Usulan:
- Tambahkan `purpose varchar(32)` ke `MediaAsset`.
- Final CHECK allowlist V1: `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, `EXPENSE_ATTACHMENT`.
- Kolom final harus NOT NULL setelah backfill selesai. Jangan memakai default `CMS_CONTENT`, `CATALOG_CONTENT`, atau purpose lain.
- Purpose ditentukan oleh server-side domain upload workflow; client tidak mengirim atau mengubah purpose.
- Purpose immutable setelah create. Backfill dilakukan sebelum immutable trigger dipasang. Runtime update purpose ditolak, termasuk oleh direct SQL dari application DB role.
- Rekomendasi tambahan: `storage_key` immutable setelah asset dibuat agar objek yang telah dipindai tidak dapat diganti di bawah metadata yang sama.

### 4.2 Association-to-purpose map

Database harus menegakkan pemetaan di §2.2 untuk semua INSERT dan UPDATE FK media. Association tidak boleh berpindah ke asset dengan purpose lain.

**Rekomendasi enforcement V1:** generic PL/pgSQL trigger function yang menerima expected purpose melalui `TG_ARGV`, dipasang pada delapan association tables. Trigger:
1. berjalan sebelum INSERT atau UPDATE kolom `media_asset_id`;
2. jika media ID NULL dan relasi memang nullable, lanjutkan;
3. membaca `media_assets.purpose` dari parent row;
4. menolak bila parent tidak ada atau purpose tidak sama dengan expected purpose;
5. tetap mempertahankan FK normal sebagai referential integrity.

Tambahkan trigger terpisah yang menolak UPDATE `media_assets.purpose` dan `storage_key` setelah create. Trigger DB bukan pengganti authorization service; keduanya wajib.

Alternatif composite FK dengan discriminator purpose pada setiap association row dapat digunakan bila hasil prototype menunjukkan lebih sederhana, tetapi menambah kolom discriminator berulang dan sinkronisasi Prisma/SQL. Baseline rekomendasi adalah trigger karena tiap association table mempunyai satu expected constant dan FK existing tetap utuh. CHECK biasa tidak dapat membaca row MediaAsset lain, sehingga tidak cukup untuk cross-table purpose enforcement.

Asset bukti/lampiran keuangan tidak boleh digunakan ulang pada record sumber yang berbeda. Tambahkan partial UNIQUE index untuk `payment_submissions.proof_media_asset_id` dan `expenses.attachment_media_asset_id` yang tidak null, serta UNIQUE constraint/index untuk `refund_payouts.proof_media_asset_id` yang wajib terisi. CMS_CONTENT dan CATALOG_CONTENT boleh digunakan oleh beberapa asosiasi dalam purpose masing-masing karena snapshot revision dapat menggunakan ulang asset visual yang sama.

### 4.3 Domain-bound upload intent persistence

`MediaAssetUploadIntent` merupakan record workflow upload yang mengikat MediaAsset yang dibuat dengan purpose domain, resource sumber, expiry, dan one-time claim. Untuk evidence keuangan, purpose saja tidak cukup: asset PAYMENT_PROOF yang diunggah saat membuka Booking A tidak boleh dipasang ke Booking B. Model bertipe ini beserta penegakan target-binding telah diimplementasikan pada `main` melalui PR #46; lihat Data Dictionary dan Prisma schema terkini untuk field yang sudah diterapkan.

Proposed fields:
- `id uuid PK`, `media_asset_id uuid UNIQUE NOT NULL`, `purpose varchar(32) NOT NULL`
- `booking_id uuid NULL`, `refund_payout_attempt_id uuid NULL`, `expense_id uuid NULL`
- `status varchar(24) NOT NULL`: `AUTHORIZED`, `UPLOADED`, `CLAIMED`, `EXPIRED`, `REVOKED`
- `expires_at timestamptz NOT NULL` (upload authorization expiry), `uploaded_at timestamptz NULL`, `claimed_at timestamptz NULL`, timestamps, optional creator identity.
- `expires_at` applies only while status is `AUTHORIZED`. If the object is verified before expiry, the intent becomes `UPLOADED`; expiry does not invalidate an already verified object and is not a claim deadline.

Required invariants:
- Composite FK `(media_asset_id, purpose)` → `MediaAsset(id, purpose)`; add UNIQUE `(id, purpose)` on MediaAsset.
- Kolom target terikat pada purpose: PAYMENT_PROOF wajib memiliki tepat satu `booking_id`; REFUND_PROOF wajib memiliki tepat satu `refund_payout_attempt_id`; EXPENSE_ATTACHMENT wajib memiliki tepat satu `expense_id`; CMS_CONTENT/CATALOG_CONTENT tidak memiliki kolom target keuangan.
- CHECK ensures target XOR/required target according to purpose. No generic polymorphic `resource_type/resource_id` pointer.
- Upload intent keuangan hanya dapat di-claim satu kali. Status claim dan asosiasi sumber diubah dalam transaksi DB yang sama; asosiasi sumber juga memiliki unique index untuk proof/attachment.
- `MediaAsset.scan_status = CLEAN` is required before claim; upload-intent status alone never implies scanner approval.
- MediaAssetUploadIntent merupakan record workflow upload yang persisten, bukan row wajib untuk setiap MediaAsset; MediaAsset CMS/Catalog legacy/impor dapat tersedia tanpa intent. Workflow upload baru membuat satu intent untuk setiap asset baru.
- CHECK `(status = 'CLAIMED') = (claimed_at IS NOT NULL)`; CLAIMED hanya valid untuk PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT. Upload intent CMS_CONTENT/CATALOG_CONTENT tetap UPLOADED dan tidak pernah di-claim satu kali. Status UPLOADED/CLAIMED mewajibkan `uploaded_at`; `expires_at` hanya mengakhiri otorisasi upload, bukan upload yang sudah diverifikasi. Asset UPLOADED yang belum terasosiasi menjadi kandidat cleanup setelah `uploaded_at` + masa tenggang konfigurasi jika tidak memiliki asosiasi/Legal Hold.
- `media_asset_id`, `purpose`, and typed target references are immutable after intent creation. Only status/claimed_at lifecycle fields may transition under the owning workflow. Allowed status transitions: AUTHORIZED → UPLOADED; AUTHORIZED → EXPIRED setelah expires_at; AUTHORIZED/UPLOADED → REVOKED bila dibatalkan atau ditolak security workflow; UPLOADED → CLAIMED hanya untuk financial purpose. EXPIRED, REVOKED, dan CLAIMED terminal. EXPIRED hanya berlaku sebelum upload terverifikasi; UPLOADED tidak menjadi expired hanya karena expires_at lewat.
- Asset CMS/Catalog boleh tetap tidak di-claim dan dipasang ke beberapa record revision/sumber dengan purpose yang sama. Evidence keuangan memiliki relasi satu-ke-satu dengan record sumbernya.
- Expired/revoked/unclaimed assets are cleanup candidates only after object/reference/legal-hold reconciliation.

Model ini mengikat bukti Payment ke Booking sebelum PaymentSubmission tersedia, bukti Refund ke RefundPayoutAttempt tertentu, dan lampiran Finance ke Expense. Karena itu, alur Finance membuat Expense terlebih dahulu tanpa lampiran, kemudian melakukan upload dan attach; kegagalan upload tidak merusak atau menggandakan record Expense.

Target-binding guard pada asosiasi keuangan wajib memvalidasi purpose dan resource sumber:
- PaymentSubmission: upload intent harus PAYMENT_PROOF, UPLOADED, MediaAsset CLEAN + RESTRICTED, dan `MediaAssetUploadIntent.booking_id` harus sama dengan Booking yang ditelusuri melalui `PaymentSubmission.payment_obligation_id`. `expires_at` tidak diperiksa ulang setelah status menjadi UPLOADED. Claim intent dan pembuatan PaymentSubmission dilakukan dalam transaksi yang sama.
- RefundPayout: upload intent harus REFUND_PROOF dan menargetkan RefundPayoutAttempt dengan `refund_id` yang sama dengan `refund_id` payout; `payout_id` pada attempt yang berhasil harus menunjuk ke RefundPayout tersebut. Gunakan deferred constraint trigger atau validasi setara pada tingkat transaksi karena relasi payout dan attempt diselesaikan dalam satu transaksi.
- Expense: upload intent harus EXPENSE_ATTACHMENT, target Expense.id yang sama, berstatus UPLOADED, dan MediaAsset CLEAN + RESTRICTED. expires_at tidak diperiksa ulang setelah status UPLOADED. Attach dan mark CLAIMED secara atomik.
- Upload intent keuangan yang sudah di-claim tidak dapat digunakan ulang atau dipindahkan ke record sumber lain. UPDATE asosiasi yang mengganti proof/attachment harus menggunakan intent baru dan mempertahankan lifecycle audit/retensi asset lama.

### 4.4 Purpose guard matrix

| Association | Expected purpose | Null allowed |
|---|---|---|
| gallery_items | CMS_CONTENT | No |
| page_revision_media | CMS_CONTENT | No |
| site_configuration_revision_media | CMS_CONTENT | No |
| product_media | CATALOG_CONTENT | No |
| travel_product_revision_media | CATALOG_CONTENT | No |
| payment_submissions.proof_media_asset_id | PAYMENT_PROOF | Yes |
| refund_payouts.proof_media_asset_id | REFUND_PROOF | No |
| expenses.attachment_media_asset_id | EXPENSE_ATTACHMENT | Yes |

Trigger juga harus memvalidasi UPDATE yang mengganti `media_asset_id`, bukan hanya INSERT. Trigger tidak boleh mengubah visibility atau scan state.

## 5. Domain upload, read, attach, dan delivery contracts

### 5.1 Server-side purpose assignment

| Domain workflow | Purpose yang ditetapkan server | Permitted association |
|---|---|---|
| CMS Media upload | CMS_CONTENT | GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia |
| Catalog media upload | CATALOG_CONTENT | ProductMedia, TravelProductRevisionMedia |
| Public payment proof upload | PAYMENT_PROOF | PaymentSubmission |
| Refund payout proof upload | REFUND_PROOF | RefundPayout |
| Finance expense attachment upload | EXPENSE_ATTACHMENT | Expense |

Tidak ada generic client-controlled `purpose` parameter. Domain owner memanggil Media application port dengan actor/service context yang terautentikasi; Media service memvalidasi domain caller dan membuat asset dengan purpose yang sesuai.

### 5.2 Domain-scoped upload entry points

Setiap upload intent dibuat oleh API/use case yang dibatasi pada domain tertentu. Tidak ada endpoint generik yang memungkinkan client memilih purpose.

| Domain | Proposed upload intent boundary | Purpose assigned by server |
|---|---|---|
| CMS | `POST /admin/cms/media/upload-intents` | CMS_CONTENT |
| Catalog | `POST /admin/catalog/media/upload-intents` | CATALOG_CONTENT |
| Payment | Booking-bound payment proof upload intent on the NUN website | PAYMENT_PROOF |
| Refund | Refund payout-attempt-bound proof upload intent | REFUND_PROOF |
| Finance | Expense attachment upload intent | EXPENSE_ATTACHMENT |

Setiap alur membuat MediaAsset dalam quarantine, memverifikasi object/checksum/ukuran/MIME, dan menunggu status scanner terautentikasi sebelum domain pemilik dapat memasang/menggunakannya. Expiry upload intent/orphan cleanup ditangani subsistem media/storage; pemasangan asset ke domain merupakan operasi terpisah yang diotorisasi owner. Upload bukti pembayaran publik tetap berada dalam alur Booking/pembayaran website NUN yang sama, bukan payment link atau hosted checkout.

### 5.3 Read and authorization boundaries

- CMS Media Library list/read/attach hanya untuk `CMS_CONTENT`; tidak dapat menemukan `CATALOG_CONTENT`, payment/refund/expense assets.
- Catalog media management hanya untuk `CATALOG_CONTENT`; tidak memakai CMS permission.
- Payment submission metadata dan binary adalah dua operasi berbeda. `payment.submission.read` tidak otomatis memberi file download. Tambahkan permission granular `payment.submission.proof.read` untuk binary dengan Booking/Payment scope, reason, audit, dan step-up sesuai sensitivity policy.
- Refund metadata dan payout proof dipisahkan. Tambahkan `payment.refund.payout.proof.read` untuk binary, subject scope, fresh step-up, reason, dan audit.
- Finance expense metadata tidak otomatis memberi file access. Tambahkan `finance.expense.attachment.read`; upload mengikuti `finance.expense.create` plus explicit attachment upload authorization atau permission `finance.expense.attachment.upload`.
- Public visitor tidak dapat membaca MediaAsset langsung berdasarkan UUID/storage key. Public delivery hanya melalui MediaDeliveryService yang memeriksa publication snapshot.
- `RestrictedEvidenceRecord` memakai permission `evidence.restricted.*`, bukan CMS/Media permissions.

Nama permission dan role-to-permission mapping ditentukan ZiroCraft sebagai desain engineering. NUN menetapkan staf nyata yang memperoleh akses berdasarkan tanggung jawabnya; tidak ada role Admin yang otomatis mendapat semua permission.

### 5.4 Public delivery gate

Public delivery hanya untuk:
- `purpose = CMS_CONTENT` atau `CATALOG_CONTENT`;
- `visibility = PUBLIC`;
- `scan_status = CLEAN`;
- association berasal dari revision yang saat ini dipublikasikan dan owner status PUBLISHED;
- usage role diizinkan oleh template;
- tidak ada kondisi unpublish/supersede/withdraw yang membatalkan delivery.

`GalleryItem` dan `ProductMedia` adalah source/editing relations, bukan public delivery source langsung. Public website membaca snapshot PageRevisionMedia, SiteConfigurationRevisionMedia, atau TravelProductRevisionMedia sesuai owner. CLEAN + PUBLIC tanpa published revision association tidak menghasilkan public URL.

Payment/refund/expense assets tidak pernah public walaupun `visibility` salah dikonfigurasi menjadi PUBLIC; purpose guard pada delivery harus menolak. Sebagai defense-in-depth, non-public purposes wajib menggunakan `visibility = RESTRICTED` pada create dan delivery tetap deny public.

## 6. Backfill dan migration plan

### 6.1 Preflight inventory

Sebelum migration enforcement:
1. Hitung seluruh MediaAsset.
2. Hitung references dari masing-masing delapan association columns.
3. Bentuk reference set per asset ID dan kelompokkan menurut purpose.
4. Audit upload origin/audit metadata bila asset belum mempunyai association.
5. Simpan manifest source asset, reference counts, checksum, storage object version, dan proposed classification.
6. Migration berhenti bila ada missing object, checksum mismatch, ambiguous provenance, or unresolved cross-purpose asset.

Preflight SQL read-only (jalankan terhadap database target yang tepat sebelum membuat migration manifest):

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
- `purpose_count > 1`: cross-purpose asset; split and remap before enforcement.
- `purpose_count = 1` and purpose is financial with `distinct_source_count > 1`: same-purpose financial reuse; split per source record.
- `reference_count = 0`: orphan candidate; prove upload provenance/legal hold or quarantine/retire. Do not default to CMS_CONTENT.
- Storage key/checksum kosong/null, ukuran tidak valid, atau scan state bukan CLEAN: quarantine/rekonsiliasi; jangan publikasikan atau pasang sebagai bukti tepercaya.
- Query hanya menginventarisasi asosiasi database. Verifikasi storage adapter secara terpisah wajib memastikan object tersedia, versi object immutable, ukuran byte, dan checksum; jangan menyimpulkan object tersedia hanya karena `storage_key` tidak null.
- Simpan hasil, row sumber, verifikasi object, rencana split/remap, reviewer, dan keputusan dalam migration manifest bertanda tangan/berversi. Jalankan ulang tepat sebelum migration dan batalkan jika manifest tidak lagi cocok dengan inventaris aktual.

### 6.2 Classification rules

| Existing references | Classification |
|---|---|
| Satu atau lebih CMS associations saja | CMS_CONTENT |
| Satu atau lebih Catalog associations saja | CATALOG_CONTENT |
| PaymentSubmission proof saja | PAYMENT_PROOF |
| RefundPayout proof saja | REFUND_PROOF |
| Expense attachment saja | EXPENSE_ATTACHMENT |
| Beberapa CMS_CONTENT/CATALOG_CONTENT associations dalam satu purpose group | Satu asset boleh dipakai bersama dalam purpose group itu |
| Satu financial asset direferensikan oleh lebih dari satu source record dalam purpose yang sama | Split per source record; financial proof/attachment tidak boleh dipakai ulang walaupun purpose sama |
| References lintas dua atau lebih purpose groups | Split asset: salin binary ke object key baru, buat MediaAsset baru dengan purpose kedua, lalu pindahkan association rows sesuai domain owner |
| Tidak ada association | Gunakan provenance upload yang dapat dibuktikan; jika tidak ada, biarkan unclassified/blocked dan lakukan manual review atau retire |
| Object missing/checksum invalid | Quarantine; jangan klasifikasikan atau publish |

Untuk setiap legacy financial association yang valid dan unik, buat MediaAssetUploadIntent berstatus CLAIMED dengan typed target yang cocok (Booking, RefundPayoutAttempt, atau Expense) dan claimed_at yang dapat ditelusuri. Jika satu asset dipakai oleh lebih dari satu financial source record, split binary/MediaAsset terlebih dahulu dan buat satu intent CLAIMED per source record. Legacy CMS/Catalog asset tidak wajib memiliki upload intent.

Jangan menebak purpose dari `uploaded_by_user_id` saja. Uploader dapat memiliki lebih dari satu tanggung jawab; provenance harus berasal dari route/domain upload yang dapat dibuktikan atau association yang tidak ambigu.

### 6.3 Cross-purpose split

Object storage bukan bagian dari transaksi SQL. Untuk asset yang dipakai lintas purpose:
1. Buat durable migration job/manifest berisi source asset, target purpose, new storage key, expected checksum/version, status.
2. Copy object ke private migration/quarantine namespace dengan key baru.
3. Verifikasi target object size/checksum/version sama dengan source.
4. Dalam satu SQL transaction, buat MediaAsset target dengan purpose baru dan pindahkan hanya association rows milik domain tersebut.
5. Reconcile source/target object and association counts.
6. Hapus source copy hanya setelah tidak ada references dan retention/legal hold mengizinkan; jangan menghapus selama migration/rollback window.

Semua langkah harus idempotent dan resumable. SQL rollback tidak boleh menghapus source object. Jika copy gagal, association lama tetap menunjuk source dan migration job dapat diulang.

### 6.4 Migration stages

- **Stage A — Expand:** add nullable purpose; no default; add migration job/manifest if cross-purpose copies exist. Existing application writes must begin supplying purpose before strict enforcement.
- **Stage B — Classify/split:** inventory and backfill; resolve cross-purpose and financial same-purpose reuse; create CLAIMED MediaAssetUploadIntent for every legacy financial proof/attachment; quarantine unknown/orphan assets.
- **Stage C — Verify:** assert every referenced asset has exactly one purpose consistent with every association; assert no cross-purpose or financial same-purpose reuse; assert each financial association has one CLAIMED upload intent bound to its exact source resource; assert storage object exists and checksum/version matches.
- **Stage D — Enforce:** set purpose NOT NULL; add CHECK allowlist; add immutable purpose/storage_key triggers; add eight association-purpose guards; extend publication triggers to check CMS_CONTENT/CATALOG_CONTENT according to revision owner.
- **Stage E — Contract:** remove transitional fallback/filter paths; update API list/read/attach/delivery and monitoring; keep migration manifest for audit until rollback window closes.

Jika masih ada asset yang belum terselesaikan, Stage D wajib gagal daripada menetapkan default private/public generik. Asset yang tidak diketahui tetap diblokir dan harus diselesaikan secara eksplisit.

## 7. Failure, rollback, and operational safety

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

Penghapusan asset bukan endpoint CMS. Orphan cleanup memeriksa seluruh delapan tabel asosiasi, state upload, Legal Hold, dan retensi. Asosiasi revision historis dan transaksi tetap dilindungi RESTRICT; jangan menghapus binary hanya karena sudah dilepas dari draft saat ini.

## 8. Acceptance and database tests

### Database / migration
- Asset PAYMENT_PROOF tidak dapat dipasang ke lebih dari satu PaymentSubmission; REFUND_PROOF tidak dapat digunakan ulang pada row RefundPayout berbeda; EXPENSE_ATTACHMENT tidak dapat digunakan ulang pada row Expense berbeda.
- Migration creates one CLAIMED MediaAssetUploadIntent bound to each legacy financial source record; same-purpose financial reuse is split per source; legacy CMS/Catalog assets may have no upload intent.
- Kolom target dan purpose MediaAssetUploadIntent bersifat immutable; transisi status yang tidak valid ditolak; ketidakcocokan target Booking/RefundPayoutAttempt/Expense ditolak; intent yang sudah di-claim tidak dapat di-claim ulang.
- Each of eight associations accepts only its expected purpose.
- All eight association INSERT paths reject wrong-purpose asset.
- All eight UPDATE paths reject reassignment to wrong-purpose asset.
- Referensi media PaymentSubmission/Expense yang nullable boleh tetap NULL, tetapi tidak boleh menunjuk purpose yang salah jika diisi.
- RefundPayout still requires proof and the proof must have REFUND_PROOF.
- Purpose MediaAsset tidak dapat diubah setelah dibuat; `storage_key` tidak dapat diganti setelah dibuat.
- Purpose allowlist rejects unknown values; no default purpose exists.
- Composite/publication triggers require correct purpose as well as CLEAN/PUBLIC.
- Migration preflight reports all referenced/unreferenced assets, ambiguous/cross-purpose references, missing objects, and checksum mismatches.
- Cross-purpose split is idempotent, checksum-preserving, resumable, and rollback-safe.

### API/security
- CMS list/read/attach cannot enumerate or access CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, or EXPENSE_ATTACHMENT.
- Catalog list/read/attach cannot enumerate or access CMS/payment/refund/finance assets.
- Akses bukti Payment/Refund/Finance memerlukan permission domain, scope resource, dan audit; permission metadata tidak berarti memiliki hak membaca binary.
- Public delivery requires matching public purpose, CLEAN, PUBLIC, current published revision, and valid usage role.
- Direct storage key, UUID, stale URL, or guessed object path cannot bypass MediaDeliveryService.
- Purpose is not accepted from client request or changed by scanner callback.
- RestrictedEvidence/KTP tidak dapat dibuat sebagai MediaAsset dan tidak terlihat pada daftar MediaAsset mana pun.

## 9. Final engineering contract — V1

Bagian ini menutup keputusan teknis yang sebelumnya masih berupa rekomendasi. API path dan permission yang sudah ditetapkan di API contract/Authorization Matrix tetap canonical; SG-008 tidak membuat permission atau route generik baru.

### 9.1 Final purpose and visibility matrix

| Purpose | Allowed visibility | Upload owner | Claim behavior | Public delivery |
|---|---|---|---|---|
| CMS_CONTENT | PUBLIC, PRIVATE | CMS | UPLOADED; may attach to multiple CMS associations | Only current published Page/SiteConfiguration revision |
| CATALOG_CONTENT | PUBLIC, PRIVATE | Catalog | UPLOADED; may attach to multiple Catalog associations | Only current published TravelProduct revision |
| PAYMENT_PROOF | RESTRICTED only | Payment | One-time CLAIMED by one PaymentSubmission | Never |
| REFUND_PROOF | RESTRICTED only | Refund/Payment | One-time CLAIMED by one RefundPayout | Never |
| EXPENSE_ATTACHMENT | RESTRICTED only | Finance | One-time CLAIMED by one Expense | Never |

Database CHECK wajib menolak RESTRICTED untuk asset CMS/Catalog V1 dan menolak PUBLIC/PRIVATE untuk purpose keuangan. Aturan ini menjaga Restricted Evidence/KTP tetap di luar MediaAsset. Visibility tetap independen dari purpose; PUBLIC saja tidak pernah memberikan akses pengiriman publik.

### 9.2 Final Prisma/SQL shape

MediaAsset:
- Add purpose String @db.VarChar(32) with no default and final NOT NULL.
- Add @@unique([id, purpose]) to support composite references.
- Tambahkan CHECK untuk allowlist lima purpose dan CHECK purpose/visibility sesuai §9.1.
- Pertahankan `storage_key` unik dan immutable. Storage adapter wajib menegakkan semantik object write-once; database key yang immutable saja tidak mencegah object-store overwrite.
- `purpose`, `storage_key`, `mime_type`, `size_bytes`, dan checksum menjadi immutable setelah verifikasi upload. `scan_status` hanya diubah oleh workflow scanner tepercaya. Role DB aplikasi runtime tidak boleh memiliki privilege UPDATE untuk `scan_status`; role/koneksi DB scanner terpisah dengan least privilege hanya boleh mengubah kolom tersebut. Perubahan visibility harus diotorisasi owner dan ditolak selama revision yang sedang dipublikasikan masih bergantung pada asset jika perubahan itu membuat revision menjadi non-public.

MediaAssetUploadIntent:
- id UUID PK
- media_asset_id UUID NOT NULL UNIQUE
- purpose VARCHAR(32) NOT NULL
- booking_id UUID NULL
- refund_payout_attempt_id UUID NULL
- expense_id UUID NULL
- status VARCHAR(24) NOT NULL
- expires_at TIMESTAMPTZ NOT NULL
- uploaded_at TIMESTAMPTZ NULL
- claimed_at TIMESTAMPTZ NULL
- created_at, updated_at, and optional created_by_user_id (nullable for public Booking payment proof).
- Composite FK (media_asset_id, purpose) → media_assets(id, purpose).
- Typed FK ke `bookings(id)`, `refund_payout_attempts(id)`, dan `expenses(id)`, seluruhnya ON DELETE RESTRICT.
- CHECK bentuk target: CMS_CONTENT/CATALOG_CONTENT mewajibkan ketiga kolom target bernilai NULL; PAYMENT_PROOF hanya memerlukan `booking_id`; REFUND_PROOF hanya memerlukan `refund_payout_attempt_id`; EXPENSE_ATTACHMENT hanya memerlukan `expense_id`.
- CHECK bentuk status/timestamp: AUTHORIZED tidak memiliki `uploaded_at`/`claimed_at`; UPLOADED memiliki `uploaded_at` tanpa `claimed_at`; CLAIMED memiliki kedua timestamp dan hanya berlaku untuk alur keuangan; EXPIRED tidak memiliki `uploaded_at`/`claimed_at`; REVOKED tidak memiliki `claimed_at` dan boleh mempertahankan `uploaded_at` jika object yang telah diunggah dicabut. DB trigger menegakkan transisi yang sah serta sifat immutable kolom asset/purpose/target.
- Tambahkan indeks untuk `(status, expires_at)`, `(purpose, status, uploaded_at)`, dan setiap pencarian target bertipe yang tidak null. Jangan menambahkan `resource_type/resource_id` generik.

Financial source uniqueness:
- Partial unique index on payment_submissions(proof_media_asset_id) WHERE proof_media_asset_id IS NOT NULL.
- Unique index/constraint on refund_payouts(proof_media_asset_id).
- Partial unique index on expenses(attachment_media_asset_id) WHERE attachment_media_asset_id IS NOT NULL.
- Perilaku nullable yang sudah ada tetap dipertahankan: PaymentSubmission dan Expense boleh tidak memiliki lampiran jika workflow/metode mengizinkannya; RefundPayout tetap mewajibkan bukti.

Eight association guards:
- Satu purpose guard generik menerima expected purpose sebagai argumen trigger tetap; pemanggil tidak dapat memasok nilainya.
- Guard dijalankan pada INSERT dan UPDATE referensi media, menolak asset yang hilang/purpose salah/sedang dihapus, serta mempertahankan FK yang sudah ada.
- Untuk alur keuangan, validasi target-binding juga memeriksa resource sumber yang tepat dan one-time intent claim. Alur CMS/Catalog hanya memeriksa purpose tetap beserta owner/revision guard yang sudah ada.
- Trigger mengambil lock dalam urutan kanonis: domain aggregate/attempt → upload intent → MediaAsset. Trigger tidak boleh mengunci MediaAsset terlebih dahulu lalu menunggu upload intent ketika transaksi claim lain memegang row tersebut dalam urutan terbalik.
- Publication trigger untuk Page, SiteConfiguration, dan TravelProduct juga memverifikasi purpose yang sesuai (CMS_CONTENT atau CATALOG_CONTENT) selain pemeriksaan CLEAN + PUBLIC yang sudah ada.

### 9.3 Upload intent lifecycle and expiry semantics

| State | Meaning | Allowed next state |
|---|---|---|
| AUTHORIZED | Server created asset + intent; upload capability issued | UPLOADED, EXPIRED, REVOKED |
| UPLOADED | Server verified exact object bytes/size/MIME/checksum; scanner may still be pending | CLAIMED (financial only), REVOKED |
| CLAIMED | Financial asset atomically attached to its exact source | Terminal |
| EXPIRED | Upload was not completed before expires_at | Terminal |
| REVOKED | Owner/security workflow cancelled an unclaimed intent | Terminal |

- Upload capability TTL: 15 minutes. It is single-object, write-only, and cannot list/read/overwrite storage objects.
- A completed upload is not expired by the 15-minute capability TTL. A financial claim may occur later while the source workflow remains eligible and the intent remains UPLOADED.
- Upload completion verifies object existence, actual byte count, checksum, MIME sniffing, and object immutability before setting UPLOADED; browser callback values are never trusted as proof.
- CMS/Catalog use their existing explicit media complete endpoints. Payment/Refund/Finance keep the canonical domain claim/finalization endpoints: those endpoints verify object completion and queue scanning if needed; while scan_status is not CLEAN they return a retryable MEDIA_SCAN_PENDING without creating the source association or claiming the intent. No generic public media-complete endpoint is introduced.
- MediaAsset.scan_status remains PENDING_SCAN until the authenticated scanner reports CLEAN/REJECTED/QUARANTINED. Upload completion never sets CLEAN.
- Scanner failure/timeout is fail-closed: keep the object quarantined, record a retryable scan job, and never fall back to public delivery.
- Intent CMS/Catalog tetap berstatus UPLOADED setelah attachment; attachment direpresentasikan oleh association table dan dapat digunakan ulang dalam purpose yang sama sesuai aturan. Intent keuangan berubah menjadi CLAIMED tepat satu kali.
- A rejected or abandoned financial upload is revoked and becomes a cleanup candidate; a new submission/attempt requires a new asset and intent.

### 9.4 File validation and storage adapter contract

V1 accepted content:
- CMS_CONTENT/CATALOG_CONTENT: JPEG and PNG images only.
- PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT: JPEG, PNG, and PDF.
- HEIC, SVG, GIF/animated images, archives, executables, office macro documents, and all unlisted MIME types are rejected in V1.
- Maximum upload size is 10 MiB per object. Images are limited to 12,000 pixels on either edge and 40 megapixels total. PDFs are limited to 20 pages.
- Validate extension, declared MIME, and sniffed content independently; mismatch is rejected. Sanitize filenames; storage keys are random server-generated values. Strip image EXIF/location metadata and generate delivery-safe image variants. PDF active content, embedded files, password-protected files, malformed structures, and scanner-detected threats are rejected/quarantined.
- HEIC stays disabled; enabling it requires verified decoder + scanner support and a separately approved change proposal.

Provider-neutral MediaStoragePort must implement:
1. createUploadTarget: private quarantine target, one object, write-only, 15-minute expiry, no list/read/overwrite.
2. verifyUploadedObject: server-side object existence, byte count, checksum, sniffed MIME, and immutable object/version verification.
3. readObjectForScan: exact verified object bytes, worker-only credential.
4. getDeliveryReference: opaque reference only after purpose/visibility/scan/revision/usage-role checks; never return storage_key.
5. deleteObject: idempotent deletion by opaque internal object reference, invoked through retryable worker/outbox.

The adapter must make a verified object immutable before scanner approval (write-once key or immutable object version). Scanner and delivery must refer to the same immutable bytes. No provider-specific SDK, bucket name, URL, or credential may enter domain/application contracts. Provider/scanner/CDN selection is a deployment decision and does not change this schema/API baseline.

### 9.5 Canonical API and authorization map

These existing contracts are canonical; do not create a generic /media upload endpoint or accept client-supplied purpose.

| Domain | Existing route boundary | Purpose/target binding | Permission |
|---|---|---|---|
| CMS | POST /admin/cms/media/upload-intents, POST /admin/cms/media/{mediaAssetId}/complete, GET /admin/cms/media | CMS_CONTENT; no financial target | cms.media.upload, cms.media.read, cms.media.manage for rescan/lifecycle |
| Catalog | POST /admin/catalog/media/upload-intents, POST /admin/catalog/media/{mediaAssetId}/complete, GET /admin/catalog/media | CATALOG_CONTENT; no financial target | catalog.product.media.upload, catalog.product.media.read, catalog.product.media.manage |
| Payment | POST /public/bookings/{bookingReference}/payment-proof-upload-intents, then POST /public/bookings/{bookingReference}/payment-submissions | PAYMENT_PROOF bound to Booking; submission claims once | Verified Booking access + rate limit + Idempotency-Key; binary read payment.submission.proof.read |
| Refund | POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents, then POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/complete | REFUND_PROOF bound to exact RefundPayoutAttempt; successful completion creates RefundPayout and claims once | payment.refund.payout + fresh MFA step-up; binary read payment.refund.payout.proof.read |
| Finance | POST /admin/finance/expenses/{expenseId}/attachment-upload-intents, then PUT /admin/finance/expenses/{expenseId}/attachment | EXPENSE_ATTACHMENT bound to exact Expense; attach claims once | finance.expense.attachment.upload; binary read finance.expense.attachment.read |

For Payment, Refund, and Finance, the server derives purpose and visibility; clients never submit either value. Payment public mutations require verified Booking access, rate limiting, exact Origin/CSRF controls already defined for public mutations, and Idempotency-Key. Staff upload/attach operations require resource scope and audit. Refund payout completion requires fresh step-up and cannot record success without the exact CLEAN proof intent. Metadata read never implies financial binary read.

CMS/Catalog metadata and preview are scoped to their own purpose. Public delivery is only through MediaDeliveryService and the current published revision; no UUID, storage key, direct bucket URL, stale draft URL, or permanent private signed URL bypass is allowed.

### 9.6 Transaction, concurrency, and idempotency contract

- Create intent: validate actor/resource/purpose and file metadata; in one SQL transaction create MediaAsset (PENDING_SCAN) + MediaAssetUploadIntent (AUTHORIZED) + AuditEvent/Outbox. Commit before obtaining the provider upload target. If target creation fails, revoke the intent and enqueue cleanup; retry with the same idempotency key returns the same logical intent or a deterministic conflict.
- Complete upload: verify the immutable object outside the SQL transaction; then lock intent → asset, transition AUTHORIZED to UPLOADED, preserve scan state PENDING_SCAN, and enqueue scanner work + audit in one transaction. Repeated completion with identical verified object is idempotent; different bytes/checksum are rejected.
- CMS/Catalog attach: lock owner aggregate/revision → asset; verify purpose, CLEAN, visibility, role, and existing DRAFT/owner constraints; create association and audit in the same transaction. Do not claim the CMS/Catalog upload intent.
- Payment claim: lock Booking → PaymentObligation → upload intent → MediaAsset; verify Booking target, PAYMENT_PROOF, UPLOADED, CLEAN, RESTRICTED; create PaymentSubmission and mark intent CLAIMED in the same transaction. The intent expiry is not re-evaluated after UPLOADED.
- Refund claim: lock Refund → RefundPayoutAttempt → upload intent → MediaAsset; verify same Refund, exact attempt, REFUND_PROOF, UPLOADED, CLEAN, RESTRICTED; create RefundPayout, link the successful attempt through payout_id, and mark intent CLAIMED in the same transaction. A deferred constraint trigger validates the payout/attempt cycle at commit.
- Expense claim: lock Expense → upload intent → MediaAsset; verify exact Expense target, EXPENSE_ATTACHMENT, UPLOADED, CLEAN, RESTRICTED; set attachment and CLAIMED in the same transaction.
- A claim uses conditional state transition WHERE status = UPLOADED; only one concurrent claimant can win. All public mutating upload/submission routes require Idempotency-Key; staff create/complete/attach operations are idempotent by scoped request key or expected resource version.
- Storage copy/delete and scanner calls never run while holding Booking/Refund/Expense locks. External effects use outbox/retry after commit.

### 9.7 Cleanup, retention, and rollback

- Upload authorization expiry is 15 minutes. AUTHORIZED intents past expiry transition to EXPIRED. Financial UPLOADED-but-unclaimed assets become cleanup candidates after 24 hours; CMS/Catalog UPLOADED assets remain available in their Media Library and become cleanup candidates only after 30 days without any association.
- REJECTED/QUARANTINED assets follow a separate security investigation/retention rule; they are not immediately deleted by ordinary orphan cleanup.
- Cleanup rechecks all eight association tables, upload intent state, Legal Hold, and active DataRetentionPolicy. It must use a row-lock/conditional delete protocol so a concurrent association either commits first (cleanup sees/rejects the reference) or loses to the asset deletion/FK. Historical revision and financial references remain RESTRICT-protected.
- For an eligible unreferenced asset, one DB transaction records an internal deletion outbox event and removes the unclaimed upload-intent/MediaAsset rows; the outbox worker deletes the exact immutable object after commit. Storage deletion is idempotent/retryable. Never expose the internal storage key in API, public outbox projections, or AuditEvent.
- Claimed financial assets remain retained with their source records according to the active retention policy and Legal Hold. Replacing an Expense attachment requires a new intent; the prior claimed intent and asset remain auditable/retained and are not re-used.
- Cross-purpose copy is copy → verify checksum/version → SQL association remap + new asset insert → reconcile. The source object is never deleted during the migration/rollback window.
- Migration uses expand/backfill/verify/enforce/contract stages. Before purpose NOT NULL, every active MediaAsset must have one provable purpose; every cross-purpose and same-purpose financial reuse must be split; every legacy financial reference must have one correctly bound CLAIMED intent; every referenced object must exist and match checksum.
- Unknown/orphan assets are never assigned a default purpose. Resolve provenance explicitly or quarantine/retire them outside the active MediaAsset set with a versioned manifest. If unresolved records cannot safely leave the active set, stop before NOT NULL enforcement.
- Rollback before data split may revert additive columns/triggers after application rollback. After object copies or association remaps, rollback is manifest-driven and preserves both source/target objects until reconciliation; do not rely on a destructive automatic down migration. Prefer forward repair or verified database/storage restore.

### 9.8 Required acceptance evidence

Database/migration:
- Clean PostgreSQL migration deploy and Prisma validate/generate.
- Upgrade fixture tests for: one CMS purpose, one Catalog purpose, one financial purpose, CMS+Catalog cross-purpose reuse, CMS+financial reuse, financial same-purpose reuse across multiple source rows, orphan with provenance, orphan without provenance, missing object, checksum mismatch, and refund payout without matching successful attempt.
- All eight association INSERT and UPDATE paths reject wrong purpose; nullable PaymentSubmission/Expense references remain NULL-capable; RefundPayout proof remains required.
- CHECK tests for five purposes, purpose/visibility matrix, upload-intent target XOR, status/timestamp consistency, and unknown purpose rejection.
- Concurrency tests for double claim, two source rows racing to claim one intent, association-vs-cleanup race, scanner retry, and immutable-purpose/storage-key update attempts.
- Cross-purpose split is idempotent, resumable, checksum-preserving, and leaves source objects intact until the rollback window closes.

Application/security:
- Permission tests for every CMS/Catalog/Payment/Refund/Finance route and resource scope.
- Client-supplied purpose/visibility and scan status are rejected/ignored; scanner callback without authenticated worker identity is rejected.
- CMS cannot enumerate/read/attach Catalog or financial assets; Catalog cannot enumerate/read/attach CMS or financial assets.
- Payment proof can only be claimed by a PaymentSubmission whose PaymentObligation resolves to the same Booking as the intent.
- Refund proof can only be claimed by the exact RefundPayoutAttempt linked to the resulting RefundPayout and same Refund.
- Finance attachment can only be claimed by the exact Expense.
- Public delivery requires CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + current published revision + allowed role. Direct storage key/UUID/stale URL cannot bypass the delivery service.
- Payment/Refund/Finance binary reads require their dedicated proof/attachment permission, resource scope, reason, audit, and step-up where defined. RestrictedEvidence/KTP never enters MediaAsset.
- Scanner/storage failure is fail-closed; audit/outbox failure rolls back the corresponding DB state transition; no signed URL, file bytes, storage credentials, PII, or full proof metadata enters logs/audit.

## 10. Implementation readiness and sequencing

### Design decisions closed by ZiroCraft
- Five-purpose allowlist and all eight association mappings are final for V1.
- OPERATIONAL_PRIVATE is excluded until a real Operations/Crew MediaAsset association is designed.
- RestrictedEvidenceRecord and KTP remain separate from MediaAsset.
- Purpose/visibility/status/target-binding invariants, immutable object contract, upload expiry semantics, API boundaries, permissions, transaction locks, backfill behavior, cleanup, and acceptance tests are closed in this document.
- No additional NUN business decision is required to implement SG-008. NUN chooses role grants and manages content; ZiroCraft owns the technical boundary and enforcement.

### Implementation gates (not design-open decisions)
1. Run read-only preflight against each actual target database and storage environment; repository CI schema validation does not prove production/dev data is empty or object storage is complete.
2. Record zero-row proof or approve a versioned migration manifest for classification/splitting/quarantine. Stop on ambiguous provenance, missing object, checksum mismatch, or unresolved cross-purpose references.
3. Provider/scanner/CDN vendors are not schema blockers. Before upload runtime is activated, select provider adapters and verify private quarantine, immutable object semantics, worker-only scan access, delivery invalidation, and deletion retry.
4. Implement Prisma model + additive migration + purpose/visibility CHECKs + immutable-purpose/storage guards + eight association guards + publication trigger extensions + financial uniqueness and source-binding constraints.
5. Pass PostgreSQL migration, backfill fixture, security, concurrency, and rollback tests before merging the schema PR.
6. Implement domain-scoped upload/complete/attach/read flows and storage/scanner workers only after DB enforcement is merged. Do not ship a generic media endpoint.
7. Enable CMS/Catalog media runtime only after SG-008 DB guards and provider-neutral storage/scanner adapter are verified. Payment/Refund/Finance proof flows use the same Media boundary with their own purpose and permissions.
8. Production activation additionally requires secrets/credential provisioning, backup/restore, monitoring/alerting, retention/legal-hold verification, CDN/cache invalidation, and an operational rollback runbook.

## 11. Design closure verdict

SG-008 is **ENGINEERING DESIGN CLOSED — IMPLEMENTATION NOT YET STARTED**. This document is the frozen technical baseline for the SG-008 implementation. The design does not authorize a production rollout; implementation must pass the gates in §10.

Implementation PRs must follow this document and must not edit it as part of ordinary schema/runtime work. If implementation discovers a genuine contradiction or new requirement, stop the affected change and submit a separate change proposal with evidence, impact analysis, and approval before revising this baseline.


## 12. Related canonical documents

- [CMS Publication, Versioning, and Media Audit](../audits/cms-publication-versioning-media-audit.md)
- [CMS Runtime Implementation Specification](./cms-runtime-implementation-specification.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Schema Gap Design Closure Workplan](./v1-implementation-workplan.md)
- [Booking/Payment API Contracts](../api/api-contracts-booking-payment-v1.md)
- [Operations/Finance API Contracts](../api/api-contracts-operations-finance-outbox-v1.md)
- [Backend Transaction Specifications](../domain/transaction-specifications.md)
