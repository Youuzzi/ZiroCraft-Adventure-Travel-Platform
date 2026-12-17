# Audit Publikasi CMS, Versi Konten, dan Siklus Hidup Media

> Invariant Page, SiteConfiguration, dan Catalog telah diaudit terhadap Prisma/migration baseline. TeamMemberProfile schema/migration serta Admin/Public backend lifecycle tersedia pada `main` setelah PR #137 di-merge; aturan dan batasnya dirinci terpisah di bawah. Persyaratan UI, staging, dan E2E dijelaskan pada [Spesifikasi Implementasi Runtime CMS](../implementation/cms-runtime-implementation-specification.md).

## 1. Model dan ownership yang berlaku

| Aggregate | Owner | Pointer dan sumber public |
|---|---|---|
| Static Page | CMS | Page.current_draft_revision_id dan Page.published_revision_id; konten pada PageRevision.content_snapshot |
| Global site configuration | CMS | SiteConfiguration.current_draft_revision_id dan published_revision_id; snapshot pada SiteConfigurationRevision |
| Travel product / trip detail | Catalog | TravelProduct.current_draft_revision_id dan published_revision_id; snapshot pada TravelProductRevision |
| Team Directory | CMS | TeamMemberProfile + TeamMemberProfileRevision + TeamMemberProfileRevisionMedia (target additive; belum ada pada main) |
| Media binary | Media subsystem | MediaAsset metadata + revision-specific association; binary pada object storage |

### Temuan schema yang sudah ditutup

1. Page tidak memiliki published_content sebagai sumber publik kedua. Prisma Page menyimpan identitas/routing, template_key, status, current_draft_revision_id, dan published_revision_id. PageRevision.content_snapshot adalah sumber konten.
2. TravelProduct sudah memiliki current_draft_revision_id dan published_revision_id. Temuan audit lama yang menyebut pointer draft belum ada sudah tidak berlaku.
3. SiteConfiguration adalah singleton dengan code PRIMARY, current_draft_revision_id, dan published_revision_id.
4. PageRevisionMedia, TravelProductRevisionMedia, dan SiteConfigurationRevisionMedia sudah tersedia sebagai revision-scoped media associations.
5. Deferred constraint triggers memvalidasi draft pointer pada commit; composite owner/revision FK memastikan pointer berasal dari owner yang sama. Partial unique indexes membatasi satu DRAFT revision per owner.
6. Owner/revision status allowlists, published_at rules, slug lower-case unique expression index, dan revision pointer constraints sudah ada pada PostgreSQL DDL.
7. MediaAsset memiliki storage_key unik, size_bytes nonnegatif, visibility PUBLIC/PRIVATE/RESTRICTED, dan scan_status PENDING_SCAN/CLEAN/REJECTED/QUARANTINED.

## 2. Record sumber dan snapshot publikasi

- FaqItem, NavigationMenu/NavigationItem, GalleryAlbum/GalleryItem, ProductMedia, PricePackage, inclusions, facilities, requirements, safety notices, Meeting Point, dan itinerary records adalah source/editing records.
- Perubahan source records tidak boleh langsung mengubah public output.
- Navigation, FAQ, header/footer, dan global SEO dibekukan ke SiteConfigurationRevision.content_snapshot.
- Static Page content dibekukan ke PageRevision.content_snapshot.
- TravelProduct presentation dan public product relations dibekukan ke TravelProductRevision.content_snapshot dan revision media associations.
- Public API dan Booking price/snapshot flows tidak boleh membaca mutable source records untuk menentukan fakta yang telah diterbitkan.
- GalleryAlbum/GalleryItem tidak memiliki standalone immutable publication owner; gallery public hanya boleh tampil jika menjadi bagian dari published Page, SiteConfiguration, atau TravelProduct revision.

## 3. Lifecycle revision

- Page/SiteConfiguration/TravelProduct owner status: DRAFT, PUBLISHED, UNPUBLISHED. TeamMemberProfile tidak memakai status tersebut; target lifecycle-nya ACTIVE, INACTIVE, ARCHIVED.
- Revision status untuk owner revisioned: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.
- Satu owner hanya boleh memiliki satu DRAFT revision aktif.
- Untuk Page/SiteConfiguration/TravelProduct, owner DRAFT harus memiliki current_draft_revision_id yang menunjuk revision DRAFT; owner PUBLISHED/UNPUBLISHED harus memiliki published_revision_id yang menunjuk revision PUBLISHED.
- Untuk TeamMemberProfile target additive, aggregate ACTIVE/INACTIVE mempertahankan published_revision_id yang menunjuk revision PUBLISHED; ARCHIVED terminal. Aggregate INACTIVE dapat diaktifkan kembali memakai published pointer yang sama setelah validasi ulang media.
- Published/SUPERSEDED revision immutable.
- Edit published content membuat draft revision baru; published pointer tidak berubah sampai publish.
- Publish mengunci owner dan revision, validasi expected revision/template/media, mempromosikan revision, memperbarui owner pointers, dan menulis AuditEvent + OutboxMessage dalam transaksi yang sama.
- Unpublish Page/SiteConfiguration/TravelProduct mengubah owner status tanpa menghapus published revision/history. Unpublish TeamMemberProfile mengubah aggregate menjadi INACTIVE dengan published pointer tetap; archive menjadi ARCHIVED tanpa menghapus histori.
- Slug rename membuat SlugRedirect; perubahan isi draft tidak boleh mengubah route secara diam-diam.

## 4. Batas template tetap

- Page.template_key menggunakan allowlist code-owned.
- PageRevision.content_snapshot memuat schemaVersion dan templateVersion di dalam JSON; tidak ada template builder yang dapat diedit Admin.
- Template registry menentukan field schema, required values, section order, repeatable list slots, media roles, SEO fields, dan validator.
- Admin dapat mengisi field dan mengurutkan item berulang yang didukung template, tetapi tidak dapat membuat component baru, memindahkan section, atau mengubah layout bebas.
- Detail Open Trip/Private Trip adalah Catalog TravelProduct page, bukan Page row kedua di CMS.
- Article tidak memiliki lifecycle revision yang disetujui dan tetap di luar CMS V1.

## 5. Lifecycle media dan paparan publik

> Klasifikasi dan rancangan migration kanonis SG-008: [SG-008 — Desain Isolasi Purpose Media CMS dan Domain V1](../implementation/cms-media-purpose-isolation-design.md). CMS dan Catalog memakai purpose terpisah; aturan public delivery mengikuti pemilik data.

- MediaAsset.storage_key adalah opaque storage identifier, bukan URL publik.
- Binary disimpan pada object storage; PostgreSQL hanya menyimpan metadata.
- scan_status dan visibility independen. CLEAN + PRIVATE tetap tidak public; PUBLIC + PENDING_SCAN juga tidak public.
- Public delivery mensyaratkan purpose CMS_CONTENT untuk Page/SiteConfiguration/TeamMemberProfile atau CATALOG_CONTENT untuk TravelProduct, scan_status CLEAN, visibility PUBLIC, association ke revision yang sedang published, dan usage role yang diizinkan. Page/SiteConfiguration/TravelProduct harus berstatus PUBLISHED; TeamMemberProfile harus ACTIVE dengan published pointer yang tepat menunjuk revision pemilik media.
- Payment proof, refund payout proof, expense attachments, Restricted Evidence, dan private crew docs tidak boleh keluar melalui CMS public response atau CMS Media Library. Restricted Evidence generik hanya dapat diakses melalui API khusus dengan granular RBAC jika policy instalasi memang mewajibkannya; NUN V1 tidak mengumpulkan foto/scan KTP dan tidak memiliki alur pencarian atau pembukaan KTP.
- Asset tanpa relation/provenance yang dapat dibuktikan tidak boleh otomatis diklasifikasikan CMS_CONTENT, CATALOG_CONTENT, atau purpose lain. Unclassified assets tetap blocked sampai ditinjau; cross-purpose references harus di-split.
- Client tidak dapat mengubah scan status. Hanya authenticated scanner worker/callback yang boleh memindahkan state. Perubahan scan state setelah publikasi harus segera menutup delivery bila bukan CLEAN dan memicu invalidasi cache/delivery melalui Outbox.
- Revision-media FK menggunakan RESTRICT. Historical references tidak boleh rusak akibat detach/delete. Untuk TeamMemberProfile, perubahan/detach asosiasi pada draft dilakukan dengan membuat revision pengganti; association row revision lama tidak diubah in-place.
- Orphan cleanup/physical object deletion harus memeriksa seluruh domain references dan retention/legal hold melalui worker/outbox.

## 6. Keputusan engineering sebelum runtime

1. Template registry keys/versions dan field schemas harus disejajarkan dengan frontend fixed templates.
2. Storage adapter menggunakan provider-neutral port; provider/bucket/CDN dipilih pada deployment.
3. Upload selalu ke private quarantine, server memverifikasi object, scanner menentukan CLEAN/REJECTED/QUARANTINED.
4. Rich text menggunakan restricted representation + sanitizer; raw HTML/CSS/JS tidak diizinkan.
5. MIME/size/dimension allowlist, image variants, CDN cache, signed/public delivery, orphan cleanup, dan retention window harus ditetapkan.
6. Public product page tetap Catalog-owned; CMS hanya memakai CatalogPublishedReadPort untuk product cards/selection.
7. Backfill purpose SG-008, immutability trigger, dan association-purpose guard database sudah digabung dan tercakup dalam PostgreSQL CI (PR #46). PR #137 telah merged dan migration additive serta runtime lokal sudah berada pada `main`; jangan membuat ulang migration. Sebelum aktivasi deployment, jalankan preflight database/storage pada target berisi data dan verifikasi persistent filesystem, ClamAV, reverse proxy/no-store, serta E2E upload sampai public delivery. Provider/CDN eksternal hanya diverifikasi bila mode tersebut dipilih.

Tidak ada kebijakan NUN yang belum diputuskan untuk menetapkan batas ownership dan publication model ini. NUN mengelola nilai konten dan pilihan publikasi; ZiroCraft memiliki template, validation, revision engine, storage abstraction, media security, dan transaction contract.


## Audit lanjutan — owner-authorized media publication approval — 11 Desember 2026

- Gap PRIVATE→PUBLIC kini ditutup pada level kontrak melalui `POST /admin/cms/media/{mediaAssetId}/make-public` (`cms.media.manage`) dan `POST /admin/catalog/media/{mediaAssetId}/make-public` (`catalog.product.media.manage`). Keduanya memerlukan fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, purpose domain yang tepat, scan CLEAN, owner association valid, dan AuditEvent atomik. Upload-intent tetap tidak menerima visibility; asset awal PRIVATE.
- Untuk mempertahankan keputusan bahwa CLEAN rescan tidak otomatis membuka delivery, target additive `media_assets.public_delivery_blocked_at` ditetapkan sebagai revocation latch. Scanner mengisinya saat downgrade CLEAN→REJECTED/QUARANTINED pada asset yang pernah public/published; re-scan CLEAN tidak menghapusnya. MakeMediaPublic mempromosikan visibility PUBLIC dan menghapus latch setelah policy checks.
- Public delivery mensyaratkan purpose tepat, CLEAN, PUBLIC, latch NULL, published revision association, owner/published pointer, dan usage role. PUBLIC saja tidak menghasilkan URL. MakeMediaPublic tidak mengekspos storage key atau binary.
- API, CMS runtime, SG-008 design/runtime, Data Dictionary, DDL target, Authorization Matrix, Use Case Catalog (CMS-019/CAT-011), Data Traceability, Module Integration Contracts, dan MEDIA-PUBLIC-001..006 acceptance scenarios telah diselaraskan. PR #137 telah merged; migration latch dan backend runtime lokal kini tersedia pada `main` dan belum membuktikan target data preflight, staging/VPS, reverse proxy, frontend, atau E2E penuh. Provider/scanner gateway eksternal bukan prasyarat mode lokal. Tidak ada klaim bahwa CMS/Catalog sudah Ready.


### Implementasi kontrak media approval — version dan event

MakeMediaPublic menggunakan target additive `MediaAsset.updated_at` sebagai optimistic-concurrency version untuk `expectedUpdatedAt`. Scanner dan command visibility/latch sama-sama memperbarui version tersebut. Promosi/clear latch wajib menulis AuditEvent dan OutboxMessage `media.asset.public_delivery_approved.v1` dalam transaksi yang sama agar cache/derived variants diinvalidasi; kegagalan audit/outbox membatalkan perubahan visibility/latch. Pada baseline `main` kedua field tersebut (`public_delivery_blocked_at` dan `updated_at`) belum tersedia; migration additive untuk keduanya berada pada PR #137 bersama implementasi runtime yang menggunakannya. Sampai PR digabung dan target deployment lolos preflight, jangan menganggap main atau production telah siap.
