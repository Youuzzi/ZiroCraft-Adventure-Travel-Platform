# Audit Publikasi CMS, Versi Konten, dan Siklus Hidup Media

> Status: audit schema diperbarui terhadap Prisma/migration main. Temuan lama tentang pointer revision dan published_content yang tidak lagi sesuai schema dianggap superseded oleh baseline saat ini. Blueprint implementasi runtime terperinci ada pada [Spesifikasi Implementasi Runtime CMS V1](../implementation/cms-runtime-implementation-specification.md).

## 1. Model dan ownership yang berlaku

| Aggregate | Owner | Pointer dan sumber public |
|---|---|---|
| Static Page | CMS | Page.current_draft_revision_id dan Page.published_revision_id; konten pada PageRevision.content_snapshot |
| Global site configuration | CMS | SiteConfiguration.current_draft_revision_id dan published_revision_id; snapshot pada SiteConfigurationRevision |
| Travel product / trip detail | Catalog | TravelProduct.current_draft_revision_id dan published_revision_id; snapshot pada TravelProductRevision |
| Media binary | Media subsystem | MediaAsset metadata + revision-specific association; binary pada object storage |

### Temuan schema yang sudah ditutup

1. Page tidak memiliki published_content sebagai sumber publik kedua. Prisma Page menyimpan identitas/routing, template_key, status, current_draft_revision_id, dan published_revision_id. PageRevision.content_snapshot adalah sumber konten.
2. TravelProduct sudah memiliki current_draft_revision_id dan published_revision_id. Temuan audit lama yang menyebut pointer draft belum ada sudah tidak berlaku.
3. SiteConfiguration adalah singleton dengan code PRIMARY, current_draft_revision_id, dan published_revision_id.
4. PageRevisionMedia, TravelProductRevisionMedia, dan SiteConfigurationRevisionMedia sudah tersedia sebagai revision-scoped media associations.
5. Deferred constraint triggers memvalidasi draft pointer pada commit; composite owner/revision FK memastikan pointer berasal dari owner yang sama. Partial unique indexes membatasi satu DRAFT revision per owner.
6. Owner/revision status allowlists, published_at rules, slug lower-case unique expression index, dan revision pointer constraints sudah ada pada PostgreSQL DDL.
7. MediaAsset memiliki storage_key unik, size_bytes nonnegatif, visibility PUBLIC/PRIVATE/RESTRICTED, dan scan_status PENDING_SCAN/CLEAN/REJECTED/QUARANTINED.

## 2. Source records vs published snapshots

- FaqItem, NavigationMenu/NavigationItem, GalleryAlbum/GalleryItem, ProductMedia, PricePackage, inclusions, facilities, requirements, safety notices, Meeting Point, dan itinerary records adalah source/editing records.
- Perubahan source records tidak boleh langsung mengubah public output.
- Navigation, FAQ, header/footer, dan global SEO dibekukan ke SiteConfigurationRevision.content_snapshot.
- Static Page content dibekukan ke PageRevision.content_snapshot.
- TravelProduct presentation dan public product relations dibekukan ke TravelProductRevision.content_snapshot dan revision media associations.
- Public API dan Booking price/snapshot flows tidak boleh membaca mutable source records untuk menentukan fakta yang telah diterbitkan.
- GalleryAlbum/GalleryItem tidak memiliki standalone immutable publication owner; gallery public hanya boleh tampil jika menjadi bagian dari published Page, SiteConfiguration, atau TravelProduct revision.

## 3. Revision lifecycle

- Owner status: DRAFT, PUBLISHED, UNPUBLISHED.
- Revision status: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.
- Satu owner hanya boleh memiliki satu DRAFT revision aktif.
- Owner DRAFT harus memiliki current_draft_revision_id yang menunjuk revision DRAFT.
- Owner PUBLISHED/UNPUBLISHED harus memiliki published_revision_id yang menunjuk revision PUBLISHED.
- Published/SUPERSEDED revision immutable.
- Edit published content membuat draft revision baru; published pointer tidak berubah sampai publish.
- Publish mengunci owner dan revision, validasi expected revision/template/media, mempromosikan revision, memperbarui owner pointers, dan menulis AuditEvent + OutboxMessage dalam transaksi yang sama.
- Unpublish mengubah owner status tanpa menghapus published revision/history.
- Slug rename membuat SlugRedirect; perubahan isi draft tidak boleh mengubah route secara diam-diam.

## 4. Fixed template boundary

- Page.template_key menggunakan allowlist code-owned.
- PageRevision.content_snapshot memuat schemaVersion dan templateVersion di dalam JSON; tidak ada template builder yang dapat diedit Admin.
- Template registry menentukan field schema, required values, section order, repeatable list slots, media roles, SEO fields, dan validator.
- Admin dapat mengisi field dan mengurutkan item berulang yang didukung template, tetapi tidak dapat membuat component baru, memindahkan section, atau mengubah layout bebas.
- Detail Open Trip/Private Trip adalah Catalog TravelProduct page, bukan Page row kedua di CMS.
- Article tidak memiliki lifecycle revision yang disetujui dan tetap di luar CMS V1.

## 5. Media lifecycle dan public exposure

> Canonical SG-008 classification and migration design: [SG-008 — CMS Media Purpose and Domain Isolation Design V1](../implementation/sg-008-cms-media-purpose-isolation-design.md). CMS and Catalog use separate purposes; public delivery rules are owner-specific.

- MediaAsset.storage_key adalah opaque storage identifier, bukan URL publik.
- Binary disimpan pada object storage; PostgreSQL hanya menyimpan metadata.
- scan_status dan visibility independen. CLEAN + PRIVATE tetap tidak public; PUBLIC + PENDING_SCAN juga tidak public.
- Public delivery mensyaratkan purpose CMS_CONTENT untuk Page/SiteConfiguration atau CATALOG_CONTENT untuk TravelProduct, scan_status CLEAN, visibility PUBLIC, association ke revision yang sedang published, usage role yang diizinkan template, dan owner status PUBLISHED.
- Payment proof, refund payout proof, expense attachments, Restricted Evidence, dan private crew docs tidak boleh keluar melalui CMS public response atau CMS Media Library. KTP dicari/dibuka hanya melalui Restricted Evidence API dengan granular RBAC; tidak pernah melalui CMS.
- Asset tanpa relation/provenance yang dapat dibuktikan tidak boleh otomatis diklasifikasikan CMS_CONTENT, CATALOG_CONTENT, atau purpose lain. Unclassified assets tetap blocked sampai ditinjau; cross-purpose references harus di-split.
- Client tidak dapat mengubah scan status. Hanya authenticated scanner worker/callback yang boleh memindahkan state.
- Revision-media FK menggunakan RESTRICT. Historical references tidak boleh rusak akibat detach/delete.
- Orphan cleanup/physical object deletion harus memeriksa seluruh domain references dan retention/legal hold melalui worker/outbox.

## 6. Engineering decisions sebelum runtime

1. Template registry keys/versions dan field schemas harus disejajarkan dengan frontend fixed templates.
2. Storage adapter menggunakan provider-neutral port; provider/bucket/CDN dipilih pada deployment.
3. Upload selalu ke private quarantine, server memverifikasi object, scanner menentukan CLEAN/REJECTED/QUARANTINED.
4. Rich text menggunakan restricted representation + sanitizer; raw HTML/CSS/JS tidak diizinkan.
5. MIME/size/dimension allowlist, image variants, CDN cache, signed/public delivery, orphan cleanup, dan retention window harus ditetapkan.
6. Public product page tetap Catalog-owned; CMS hanya memakai CatalogPublishedReadPort untuk product cards/selection.
7. SG-008 purpose backfill, immutability trigger, and DB association-purpose guards are merged and covered by PostgreSQL CI (PR #46). Before CMS media runtime, run the populated-target DB/storage preflight and verify the selected storage/scanner/CDN adapters; do not recreate the migration.

Tidak ada kebijakan NUN yang belum diputuskan untuk menetapkan batas ownership dan publication model ini. NUN mengelola nilai konten dan pilihan publikasi; ZiroCraft memiliki template, validation, revision engine, storage abstraction, media security, dan transaction contract.
