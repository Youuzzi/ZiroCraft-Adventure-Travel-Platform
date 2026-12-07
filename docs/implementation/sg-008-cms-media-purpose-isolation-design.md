# SG-008 — CMS Media Purpose and Domain Isolation Design V1

> Status: **ENGINEERING DESIGN — proposed classification and enforcement contract.** This is a design artifact only. No Prisma field, SQL migration, trigger, API/runtime, object-storage configuration, or backfill job has been changed. Current schema remains without MediaAsset purpose.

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

Financial proof/attachment assets must not be reused across source records. Add partial UNIQUE indexes for non-null `payment_submissions.proof_media_asset_id` and `expenses.attachment_media_asset_id`, and a UNIQUE constraint/index for required `refund_payouts.proof_media_asset_id`. CMS_CONTENT and CATALOG_CONTENT may be reused by multiple associations within their own purpose because revision snapshots legitimately reuse a common visual asset.

### 4.3 Domain-bound upload intent persistence

The current Prisma schema has no durable MediaAsset upload-intent model. For financial evidence, purpose alone is not enough: a PAYMENT_PROOF asset uploaded while viewing Booking A must not be attachable to Booking B. Add a typed `MediaAssetUploadIntent` model as the durable binding between the created MediaAsset, domain purpose, source resource, expiry, and one-time claim.

Proposed fields:
- `id uuid PK`, `media_asset_id uuid UNIQUE NOT NULL`, `purpose varchar(32) NOT NULL`
- `booking_id uuid NULL`, `refund_payout_attempt_id uuid NULL`, `expense_id uuid NULL`
- `status varchar(24) NOT NULL`: `AUTHORIZED`, `UPLOADED`, `CLAIMED`, `EXPIRED`, `REVOKED`
- `expires_at timestamptz NOT NULL` (upload authorization expiry), `uploaded_at timestamptz NULL`, `claimed_at timestamptz NULL`, timestamps, optional creator identity.

Required invariants:
- Composite FK `(media_asset_id, purpose)` → `MediaAsset(id, purpose)`; add UNIQUE `(id, purpose)` on MediaAsset.
- Target columns are purpose-bound: PAYMENT_PROOF requires exactly booking_id; REFUND_PROOF requires exactly refund_payout_attempt_id; EXPENSE_ATTACHMENT requires exactly expense_id; CMS_CONTENT/CATALOG_CONTENT have no financial target columns.
- CHECK ensures target XOR/required target according to purpose. No generic polymorphic `resource_type/resource_id` pointer.
- Financial upload intent is one-time claim. Claim status and source association are changed in the same DB transaction; source association also has unique proof/attachment index.
- `MediaAsset.scan_status = CLEAN` is required before claim; upload-intent status alone never implies scanner approval.
- MediaAssetUploadIntent is a durable upload-workflow record, not a mandatory row for every MediaAsset; legacy/imported CMS/Catalog MediaAsset may exist without an intent. New upload workflows create one intent for each new asset.
- CHECK `(status = 'CLAIMED') = (claimed_at IS NOT NULL)`; CLAIMED is valid only for PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT. CMS_CONTENT/CATALOG_CONTENT upload intents remain UPLOADED and are never one-time claimed. UPLOADED/CLAIMED require uploaded_at; expires_at only expires the upload authorization, not an already verified upload. Unassociated UPLOADED assets become cleanup candidates after uploaded_at + configured grace if no association/legal hold exists.
- `media_asset_id`, `purpose`, and typed target references are immutable after intent creation. Only status/claimed_at lifecycle fields may transition under the owning workflow. Allowed status transitions: AUTHORIZED → UPLOADED → CLAIMED (financial only), or AUTHORIZED/UPLOADED → EXPIRED/REVOKED; invalid/reverse transitions are rejected.
- CMS/Catalog assets may remain unclaimed and be attached to multiple same-purpose revision/source records. Financial evidence is one-to-one with its source record.
- Expired/revoked/unclaimed assets are cleanup candidates only after object/reference/legal-hold reconciliation.

This model binds Payment proof to Booking before PaymentSubmission exists, Refund proof to a specific RefundPayoutAttempt, and Finance attachment to an Expense. Therefore Finance flow creates Expense first without attachment, then uploads and attaches; failed upload does not corrupt or duplicate the Expense record.

Target-binding guards on financial associations must validate both purpose and source resource:
- PaymentSubmission: the upload intent must be PAYMENT_PROOF, unexpired, UPLOADED, MediaAsset CLEAN, and `MediaAssetUploadIntent.booking_id` must equal the Booking reached through `PaymentSubmission.payment_obligation_id`. Claim intent and create PaymentSubmission in the same transaction.
- RefundPayout: the upload intent must be REFUND_PROOF and target a RefundPayoutAttempt whose `refund_id` equals the payout's `refund_id`; the successful attempt's `payout_id` must point to that RefundPayout. Use a deferred constraint trigger or equivalent transaction-level validation because payout and attempt link are completed in one transaction.
- Expense: the upload intent must be EXPENSE_ATTACHMENT, target the same Expense.id, be unexpired/UPLOADED, and MediaAsset must be CLEAN. Attach and mark CLAIMED atomically.
- A claimed financial upload intent cannot be re-used or moved to another source record. Association UPDATE that changes the proof/attachment must require a new intent and must preserve the old asset's audit/retention lifecycle.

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

Every upload intent is created by a domain-scoped API/use case. There is no generic endpoint where a client selects purpose.

| Domain | Proposed upload intent boundary | Purpose assigned by server |
|---|---|---|
| CMS | `POST /admin/cms/media/upload-intents` | CMS_CONTENT |
| Catalog | `POST /admin/catalog/media/upload-intents` | CATALOG_CONTENT |
| Payment | Booking-bound payment proof upload intent on the NUN website | PAYMENT_PROOF |
| Refund | Refund payout-attempt-bound proof upload intent | REFUND_PROOF |
| Finance | Expense attachment upload intent | EXPENSE_ATTACHMENT |

Each flow creates a quarantined MediaAsset, verifies object/checksum/size/MIME, and waits for authenticated scanner state before the owner domain can attach/use it. Upload intent expiry/orphan cleanup is handled by the media/storage subsystem; attaching an asset to a domain is a separate owner-authorized operation. Public payment proof upload remains inside the existing NUN website Booking/payment journey and is not a payment link or hosted checkout.

### 5.3 Read and authorization boundaries

- CMS Media Library list/read/attach hanya untuk `CMS_CONTENT`; tidak dapat menemukan `CATALOG_CONTENT`, payment/refund/expense assets.
- Catalog media management hanya untuk `CATALOG_CONTENT`; tidak memakai CMS permission.
- Payment submission metadata dan binary adalah dua operasi berbeda. `payment.submission.read` tidak otomatis memberi file download. Tambahkan permission granular `payment.submission.proof.read` untuk binary dengan Booking/Payment scope, reason, audit, dan step-up sesuai sensitivity policy.
- Refund metadata dan payout proof dipisahkan. Tambahkan `payment.refund.payout.proof.read` untuk binary, subject scope, fresh step-up, reason, dan audit.
- Finance expense metadata tidak otomatis memberi file access. Tambahkan `finance.expense.attachment.read`; upload mengikuti `finance.expense.create` plus explicit attachment upload authorization atau permission `finance.expense.attachment.upload`.
- Public visitor tidak dapat membaca MediaAsset langsung berdasarkan UUID/storage key. Public delivery hanya melalui MediaDeliveryService yang memeriksa publication snapshot.
- `RestrictedEvidenceRecord` memakai permission `evidence.restricted.*`, bukan CMS/Media permissions.

Permission names di atas adalah rekomendasi engineering. Role-to-permission assignment tetap ditentukan NUN berdasarkan job responsibility; tidak ada role Admin yang otomatis mendapat semua permission.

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

Read-only SQL preflight (run against the exact target database before writing a migration manifest):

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
- Empty/null storage key, checksum, invalid size, or non-CLEAN scan state: quarantine/reconcile; do not publish or attach as trusted proof.
- The query inventories database associations only. A separate storage-adapter verification must confirm object existence, immutable object version, byte size, and checksum; do not infer object existence from a non-null storage_key.
- Persist the result, source rows, object verification, proposed split/remap, reviewer, and decision in a signed/versioned migration manifest. Re-run immediately before migration and abort if the manifest no longer matches the live inventory.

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

If unresolved assets remain, Stage D must fail rather than assigning a generic private/public default. Unknown assets stay blocked and must be resolved explicitly.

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

Asset deletion is not a CMS endpoint. Orphan cleanup checks all eight association tables, upload state, legal hold, and retention. Historical revision and transaction associations remain RESTRICT-protected; do not delete a binary merely because it is detached from the current draft.

## 8. Acceptance and database tests

### Database / migration
- A PAYMENT_PROOF asset cannot be attached to more than one PaymentSubmission; REFUND_PROOF cannot be reused across RefundPayout rows; EXPENSE_ATTACHMENT cannot be reused across Expense rows.
- Migration creates one CLAIMED MediaAssetUploadIntent bound to each legacy financial source record; same-purpose financial reuse is split per source; legacy CMS/Catalog assets may have no upload intent.
- MediaAssetUploadIntent target columns and purpose are immutable; invalid status transitions are rejected; target mismatch across Booking/RefundPayoutAttempt/Expense is rejected; a claimed intent cannot be claimed again.
- Each of eight associations accepts only its expected purpose.
- All eight association INSERT paths reject wrong-purpose asset.
- All eight UPDATE paths reject reassignment to wrong-purpose asset.
- Nullable PaymentSubmission/Expense media references may remain NULL but cannot reference wrong purpose when set.
- RefundPayout still requires proof and the proof must have REFUND_PROOF.
- MediaAsset purpose cannot be changed after create; storage_key cannot be replaced after create.
- Purpose allowlist rejects unknown values; no default purpose exists.
- Composite/publication triggers require correct purpose as well as CLEAN/PUBLIC.
- Migration preflight reports all referenced/unreferenced assets, ambiguous/cross-purpose references, missing objects, and checksum mismatches.
- Cross-purpose split is idempotent, checksum-preserving, resumable, and rollback-safe.

### API/security
- CMS list/read/attach cannot enumerate or access CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, or EXPENSE_ATTACHMENT.
- Catalog list/read/attach cannot enumerate or access CMS/payment/refund/finance assets.
- Payment/Refund/Finance proof access requires domain permission, resource scope, and audit; metadata permission does not imply binary read.
- Public delivery requires matching public purpose, CLEAN, PUBLIC, current published revision, and valid usage role.
- Direct storage key, UUID, stale URL, or guessed object path cannot bypass MediaDeliveryService.
- Purpose is not accepted from client request or changed by scanner callback.
- RestrictedEvidence/KTP cannot be created as MediaAsset and is not visible in any MediaAsset list.

## 9. Open decisions and implementation gates

### ENGINEERING — ZiroCraft
- Finalize permission names and exact step-up policy; role assignments remain NUN-owned.
- Select storage provider, scanner, immutable object-version strategy, and CDN/delivery adapter.
- Determine whether `OPERATIONAL_PRIVATE` is needed only when a real Operations/Crew MediaAsset association is introduced.
- Implement migration manifest/job, purpose trigger, association guards, publication trigger extension, API filters, and tests.

### Data-dependent gates
- Run the preflight query against the actual target database before selecting backfill actions. The repository migrations establish schema only; they do not prove production data is empty or all objects exist.
- If no existing MediaAsset rows exist in target deployment, record the zero-row proof and still install purpose/guard enforcement before CMS Media runtime.
- If any ambiguous or cross-purpose assets exist, resolve via manifest before purpose becomes NOT NULL.

## 10. Design closure verdict

The domain classification, association map, ownership boundaries, enforcement strategy, backfill rules, failure handling, and acceptance tests are specified. SG-008 can move to **ENGINEERING DESIGN REVIEW** after the preflight SQL inventory query set is added to the migration runbook and the permission matrix/API/CMS specs are reconciled.

SG-008 remains **DESIGN HOLD** until:
1. The eight association paths are covered in API/runtime contracts and tests.
2. The existing migration trigger behavior is reconciled with purpose-aware publish/delivery checks.
3. Permission matrix includes explicit proof/attachment binary read boundaries.
4. Preflight/backfill manifest and rollback procedure are executable and reviewed.
5. Implementation Readiness Matrix authorizes a separate implementation PR.

This design does not authorize schema/runtime changes.

## 11. Related documents

- [CMS Publication, Versioning, and Media Audit](../audits/cms-publication-versioning-media-audit.md)
- [CMS Runtime Implementation Specification](./cms-runtime-implementation-specification.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Schema Gap Design Closure Workplan](./schema-gap-design-closure-workplan.md)
