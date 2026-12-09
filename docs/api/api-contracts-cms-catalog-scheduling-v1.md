# Kontrak API Detail V1 — CMS, Catalog, Pricing, dan Scheduling

> Status: kontrak endpoint rancangan untuk domain CMS/Catalog/Pricing/Scheduling. Path, payload, response, permission, dan error code di sini menjadi acuan DTO/OpenAPI. Dokumen ini tidak menyatakan controller telah tersedia. Semua identifier UUID, timestamp ISO 8601 UTC, nominal uang decimal string, dan response envelope mengikuti [Kontrak API V1](./api-contracts-v1.md).

## 1. Konvensi domain

- Public read hanya mengambil published revision/snapshot. Admin read dapat melihat draft sesuai permission.
- `expectedRevisionId` wajib untuk update/publish revision agar stale editor tidak menimpa perubahan terbaru.
- `contentSnapshot` adalah JSON terstruktur yang divalidasi terhadap `templateKey`/`schemaVersion` allowlist. Ini bukan arbitrary page layout.
- Publish atomik memvalidasi seluruh relasi dan media; public cache hanya berubah setelah commit.
- Record yang sudah dirujuk Booking/revision historis tidak di-hard-delete. Gunakan inactive/archive/unpublish sesuai lifecycle.
- Media binary berada di private object storage. `storageKey` tidak pernah dikirim sebagai URL publik.
- Error code domain yang digunakan: `REVISION_CONFLICT`, `INVALID_TEMPLATE`, `INVALID_CONTENT_SCHEMA`, `MEDIA_NOT_PUBLISHABLE`, `RESOURCE_ALREADY_REFERENCED`, `PACKAGE_SLOT_LIMIT`, `PACKAGE_NOT_BOOKABLE`, `MEETING_POINT_NOT_ALLOWED`, `ITINERARY_INCOMPATIBLE`, `CURRENCY_MISMATCH`, `PRICE_CONFIGURATION_INCOMPLETE`, `DEPARTURE_NOT_BOOKABLE`, `CAPACITY_UNAVAILABLE`.

## 2. CMS pages dan SiteConfiguration

### 2.1 Page endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/pages` | `cms.page.read` | Query: `page`, `pageSize`, `status`, `templateKey`, `search` | Paginated page summaries + current draft/published revision IDs | Draft visibility Admin-only |
| POST `/admin/cms/pages` | `cms.page.create` | `slug`, `templateKey`, `contentSnapshot` (schemaVersion + templateVersion + fixed content fields), `mediaAssociations[]?` | Page + initial draft revision | Static Page only; slug unique; code-owned template allowlist; media associations validated separately |
| GET `/admin/cms/pages/{pageId}` | `cms.page.read` | — | Page identity, pointers, draft and published revision metadata | Content access follows permission |
| PUT `/admin/cms/pages/{pageId}/draft` | `cms.page.update` | `expectedRevisionId`, `contentSnapshot`, `mediaAssociations[]?` | New draft revision + revision number | Optimistic concurrency; template/schema version validated; immutable prior published revision |
| POST `/admin/cms/pages/{pageId}/preview` | `cms.page.preview` | `revisionId` | Preview projection + revision ID | Authenticated, no public cache |
| POST `/admin/cms/pages/{pageId}/publish` | `cms.page.publish` | `expectedRevisionId` | Published revision metadata | Step-up per security policy; audit/outbox |
| POST `/admin/cms/pages/{pageId}/unpublish` | `cms.page.publish` | `reason` (optional) | Owner status UNPUBLISHED; last published revision retained | Does not delete history |
| POST `/admin/cms/pages/{pageId}/rename-slug` | `cms.page.update` | `newSlug`, `expectedRevisionId` | New slug + SlugRedirect | Explicit operation; atomic redirect; reject collision/cycle |

Create/update request example:

```json
{
  "slug": "tentang-kami",
  "templateKey": "ABOUT",
  "contentSnapshot": {
    "schemaVersion": 1,
    "templateVersion": 1,
    "content": {
      "hero": {
        "title": "Tentang NUN ADVENTURE",
        "subtitle": "Konten yang dikelola Admin."
      },
      "story": {
        "heading": "Cerita Kami",
        "body": "Restricted rich-text content."
      }
    },
    "mediaSlots": { "heroImage": "HERO" },
    "seo": {
      "title": "Tentang Kami",
      "description": "Deskripsi halaman",
      "canonicalPath": "/tentang-kami"
    }
  },
  "mediaAssociations": [
    {
      "mediaAssetId": "uuid",
      "usageRole": "HERO",
      "sortOrder": 0,
      "altText": "Pemandangan perjalanan"
    }
  ]
}
```

Contoh tersebut menggambarkan schema template yang tetap. Template key, `templateVersion`, definisi section/field, dan media role yang diizinkan berasal dari CmsTemplateRegistry yang dikelola code; API menolak key/field yang tidak dikenal. PageRevisionMedia merupakan penyimpanan asosiasi media kanonis; contentSnapshot tidak pernah memuat storage URL atau storage_key. Admin dapat mengubah nilai dan mengurutkan ulang item yang memang dinyatakan dapat diulang oleh template, tetapi tidak dapat mendefinisikan jenis komponen baru atau layout bebas. Endpoint ini hanya membuat CMS Page statis; halaman detail Open Trip/Private Trip merupakan record TravelProduct milik Catalog.

### 2.2 Site configuration endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/site-configuration` | `cms.site_configuration.read` | — | Singleton owner + revision pointers | One installation-level configuration |
| PUT `/admin/cms/site-configuration/draft` | `cms.site_configuration.manage` | `expectedRevisionId`, `contentSnapshot` (schemaVersion + fixed fields), `mediaAssociations[]?` | New draft revision | Contains header/footer, navigation, FAQ, global SEO/default metadata; revision-media table is canonical binary association |
| POST `/admin/cms/site-configuration/preview` | `cms.site_configuration.read` | `revisionId` | Preview snapshot | Admin-only |
| POST `/admin/cms/site-configuration/publish` | `cms.site_configuration.manage` | `expectedRevisionId` | Published revision metadata | Publishes navigation/FAQ/header/footer together |
| POST `/admin/cms/site-configuration/unpublish` | `cms.site_configuration.manage` | `reason` | Owner status UNPUBLISHED | Last published revision retained |

SiteConfiguration merupakan batas publikasi konten situs global. Mengubah record sumber navigation/FAQ tidak langsung mengubah tampilan publik; draft SiteConfiguration baru harus di-preview dan dipublikasikan.

### 2.3 Navigation and FAQ source editing

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/navigation-menus` | `cms.navigation.read` | — | Menu list and items | Source/editing records |
| PUT `/admin/cms/navigation-menus/{menuId}/items` | `cms.navigation.manage` | `items[]`: `id?`, `parentId?`, `label`, `targetType`, `targetValue`, `sortOrder`, `isActive` | Validated menu tree | Validate no cycles, valid parent belongs to same menu, unique ordering policy |
| GET `/admin/cms/faqs` | `cms.faq.read` | Query: `category`, `isPublished` | FAQ items | Source/editing records |
| POST `/admin/cms/faqs` | `cms.faq.manage` | `question`, `answer`, `category?`, `sortOrder`, `isPublished` | FAQ item | Included in next SiteConfiguration publication |
| PUT `/admin/cms/faqs/{faqId}` | `cms.faq.manage` | Mutable FAQ fields | Updated FAQ item | Audit changes |
| POST `/admin/cms/faqs/reorder` | `cms.faq.manage` | Ordered `faqIds[]` | Updated ordering | All IDs must belong to allowed scope |

FAQ dan Navigation merupakan record sumber yang dapat diubah; API publik tidak boleh membaca tabel tersebut secara langsung. API publik membaca snapshot SiteConfigurationRevision yang telah dipublikasikan.

### 2.4 Public CMS endpoints

| Method & path | Public response | Rule |
|---|---|---|
| GET `/public/site` | Snapshot SiteConfiguration terpublikasi: header/footer, navigation, FAQ, metadata global | Owner harus berstatus PUBLISHED dan revision terpublikasi harus tersedia |
| GET `/public/pages/{slug}` | Published Page snapshot, template key/version, schema version, revision ID, safe SEO metadata, resolved public media delivery refs | Draft/preview never returned; only owner PUBLISHED + published pointer |

Article bukan bagian dari kontrak publik/Admin CMS V1. Tabel Prisma `Article`/kategori bukan bukti bahwa runtime atau publikasi artikel termasuk cakupan; tabel tersebut tetap tidak digunakan/ditunda sampai revisioning dan cakupan produk disetujui secara eksplisit.

## 3. Media and gallery

### 3.1 Media endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/media` | `cms.media.read` | Query: `scanStatus`, `visibility`, `page`, `pageSize` | Daftar metadata dengan purpose yang ditetapkan server | Selalu dibatasi pada purpose CMS_CONTENT; tidak mencakup metadata Catalog atau bukti privat |
| POST `/admin/cms/media/upload-intents` | `cms.media.upload` | `originalFilename`, `mimeType`, `sizeBytes`, `checksum`, `visibility` | `mediaAssetId`, `uploadIntentId`, target unggah dari storage adapter, `uploadExpiresAt` | Server menetapkan purpose CMS_CONTENT; purpose bukan input client; validasi MIME/size berdasarkan allowlist |
| POST `/admin/cms/media/{mediaAssetId}/complete` | `cms.media.upload` | Upload completion reference/checksum | Media metadata with scan status | Server verifies object/size/checksum/MIME; scan remains PENDING_SCAN until authenticated scanner worker sets CLEAN/REJECTED/QUARANTINED |
| POST `/admin/cms/media/{mediaAssetId}/rescan` | `cms.media.manage` | `reason` | Scan job reference | Privileged operation |
| GET `/admin/cms/media/{mediaAssetId}` | `cms.media.read` | — | Safe metadata and scan state | Binary access separately authorized |

### 3.1.1 Catalog media endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/media` | `catalog.product.media.read` | Query: `scanStatus`, `visibility`, pagination | Metadata list | Always scoped to CATALOG_CONTENT; no CMS/payment/refund/finance metadata |
| POST `/admin/catalog/media/upload-intents` | `catalog.product.media.upload` | `originalFilename`, `mimeType`, `sizeBytes`, `checksum`, `visibility` | `mediaAssetId`, `uploadIntentId`, upload target, `uploadExpiresAt` | Server assigns CATALOG_CONTENT; purpose is not client input |
| POST `/admin/catalog/media/{mediaAssetId}/complete` | `catalog.product.media.upload` | Completion reference/checksum | Safe metadata + scan state | Server verifies object; scanner alone sets CLEAN |
| GET `/admin/catalog/media/{mediaAssetId}` | `catalog.product.media.read` | — | Safe metadata and scan state | Binary access separately authorized |

Asosiasi media produk Catalog menggunakan `catalog.product.media.manage` (atau use case product-update yang sudah ada dengan pemeriksaan resource yang sama) dan hanya menerima CATALOG_CONTENT. Asosiasi tersebut tidak pernah menggunakan permission media CMS.

Bentuk target unggah konkret (presigned URL, multipart, atau proxy upload) disediakan oleh storage adapter yang dipilih. Storage provider belum dipilih; kontrak API tidak boleh mengunci header atau nama bucket khusus provider.

### 3.2 Media publication invariant

- `MediaAsset.visibility`: PUBLIC, PRIVATE, RESTRICTED.
- `MediaAsset.scan_status`: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED.
- Publikasi/delivery publik mewajibkan CMS_CONTENT untuk revision Page/SiteConfiguration atau CATALOG_CONTENT untuk revision TravelProduct, ditambah status CLEAN + PUBLIC + asosiasi ke revision yang sedang dipublikasikan.
- Schema purpose dan database guards SG-008 telah digabungkan melalui PR #46. Runtime daftar/unggah media CMS masih menunggu preflight target yang sudah berisi data serta storage/scanner adapter yang terverifikasi.
- `storage_key` bersifat opaque dan tidak pernah diekspos sebagai URL publik.
- Status CLEAN + PUBLIC saja tidak cukup: media juga harus diasosiasikan dengan revision Page/SiteConfiguration/TravelProduct yang sedang dipublikasikan serta usage role yang diizinkan.
- DRAFT preview never returns public delivery URLs. PRIVATE/RESTRICTED assets and payment/refund/expense evidence never have public delivery.
- Revision media associations retain `usageRole`, `sortOrder`, `altText`, and `caption`.
- Bukti Payment, bukti payout refund, bukti Expense, dan Restricted Evidence tidak pernah masuk ke daftar media publik CMS/Catalog, proses attach, atau public delivery. Query media CMS selalu menggunakan CMS_CONTENT; query media Catalog selalu menggunakan CATALOG_CONTENT.
- Melepaskan asosiasi media tidak menghapus object yang masih direferensikan oleh revision historis atau transaksi.

### 3.3 Gallery endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/galleries` | `cms.gallery.read` | Pagination/status filters | Gallery albums and item summaries | Admin source records |
| POST `/admin/cms/galleries` | `cms.gallery.manage` | `slug`, `title`, `description?` | Gallery album | Application assigns initial draft state; slug unique; no arbitrary public binary URL |
| PUT `/admin/cms/galleries/{albumId}/items` | `cms.gallery.manage` | Ordered items with `mediaAssetId`, `sortOrder`, `caption?` | Validated gallery item list | Gallery items are CMS source records only; CMS_CONTENT media can be copied into Page/SiteConfiguration revisions. If the same binary is needed by a TravelProduct, Catalog must create a separate CATALOG_CONTENT asset copy before attaching it to a product revision. |

Persistensi Gallery saat ini menggunakan record sumber GalleryAlbum/GalleryItem; belum tersedia pemilik revision immutable yang berdiri sendiri. Karena itu, output gallery publik harus ditanamkan/direferensikan melalui snapshot Page, SiteConfiguration, atau TravelProduct yang telah dipublikasikan. Tidak ada endpoint publikasi gallery mandiri. Gallery publik menjadi bagian dari snapshot Page, SiteConfiguration, atau TravelProduct yang telah dipublikasikan; tidak ada endpoint publik `/gallery` yang membaca tabel sumber.

## 4. Destination Catalog and TravelProduct

### 4.1 Destination and ExperienceCategory

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/destinations` | `catalog.destination.read` | Query: `status`, `search`, pagination | Destination list | Admin can view inactive |
| POST `/admin/catalog/destinations` | `catalog.destination.manage` | `slug`, `name`, `description?`, `region?` | Destination | Slug unique |
| PUT `/admin/catalog/destinations/{destinationId}` | `catalog.destination.manage` | Mutable fields + expected update timestamp/version | Destination | Referenced record is archived, not hard-deleted |
| GET `/admin/catalog/experience-categories` | `catalog.experience_category.read` | — | Category list | Participation type is separate dimension |
| POST `/admin/catalog/experience-categories` | `catalog.experience_category.manage` | `slug`, `name`, `description?` | Category | Slug unique |
| PUT `/admin/catalog/experience-categories/{categoryId}` | `catalog.experience_category.manage` | Mutable fields | Category | Archive/deactivate if referenced |

One Day Trip and Tektok are labels for one experience format, not two independent business rules. Open Trip/Private Trip are participation models and must not be encoded as experience categories.

### 4.2 TravelProduct revision endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products` | `catalog.product.read` | Query: `participationType`, `status`, `search`, pagination | Product summaries and revision pointers | Draft/public status explicit |
| POST `/admin/catalog/travel-products` | `catalog.product.create` | `slug`, `participationType`, `contentSnapshot` | Product + initial draft revision | No publication by creation |
| GET `/admin/catalog/travel-products/{productId}` | `catalog.product.read` | — | Product identity, relations and revision metadata | Draft access Admin-only |
| PUT `/admin/catalog/travel-products/{productId}/draft` | `catalog.product.update` | `expectedRevisionId`, `contentSnapshot` | New draft revision | Optimistic concurrency |
| POST `/admin/catalog/travel-products/{productId}/preview` | `catalog.product.read` | `revisionId` | Preview of that revision | No public cache |
| POST `/admin/catalog/travel-products/{productId}/publish` | `catalog.product.publish` | `expectedRevisionId` | Published revision | Validates all relations/media and immutable snapshot |
| POST `/admin/catalog/travel-products/{productId}/unpublish` | `catalog.product.publish` | `reason` | Status UNPUBLISHED | Last published revision retained |

Record pemilik TravelProduct menyimpan identitas/routing yang stabil serta pointer `current_draft_revision_id` dan `published_revision_id`. Revision snapshot merupakan sumber kebenaran untuk tampilan publik. Halaman detail produk dimiliki Catalog dan tidak boleh dibuat sebagai duplikasi record CMS Page. `TravelProductRevision.content_snapshot` wajib memuat `schemaVersion` dan `templateVersion`. Snapshot berisi seluruh presentasi produk tervalidasi yang dibutuhkan public renderer: judul/nama dan deskripsi produk, referensi destinasi/kategori pengalaman, fasilitas, persyaratan, safety notice, definisi paket/inclusion, Meeting Point yang memenuhi syarat beserta konfigurasi harga, variasi itinerary, dan referensi media publik. Daftar field yang tepat diberi versi melalui `contentSnapshot.schemaVersion`; perubahan terhadapnya memerlukan keputusan kompatibilitas/migrasi dan pembaruan OpenAPI schema.

Snapshot tidak boleh memuat data pribadi peserta, bukti Payment, data Finance, catatan staf, atau Restricted Evidence. Revision yang telah dipublikasikan bersifat immutable.

### 4.3 Product relation editing

Record sumber berikut dikelola melalui endpoint Admin dengan cakupan produk dan disalin ke snapshot TravelProductRevision berikutnya saat publish:

| Resource | Endpoint | Permission | Fields |
|---|---|---|---|
| Destinations | PUT `/admin/catalog/travel-products/{id}/destinations` | `catalog.product.update` | `destinationIds[]` |
| Experience categories | PUT `/admin/catalog/travel-products/{id}/experience-categories` | `catalog.product.update` | `experienceCategoryIds[]` |
| Facilities | PUT `/admin/catalog/travel-products/{id}/facilities` | `catalog.product.update` | `name`, `description?`, `isIncluded`, `sortOrder` |
| Requirements | PUT `/admin/catalog/travel-products/{id}/requirements` | `catalog.product.update` | `title`, `description?`, `isMandatory`, `sortOrder` |
| Safety notices | PUT `/admin/catalog/travel-products/{id}/safety-notices` | `catalog.product.update` | `title`, `content`, `severity`, `sortOrder` |
| Product media | PUT `/admin/catalog/travel-products/{id}/media` | `catalog.product.media.manage` | `mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption` |

Setiap media asset yang direferensikan harus berasal dari instalasi yang sama dan memiliki purpose CATALOG_CONTENT. Penggunaan publik juga mewajibkan status CLEAN/PUBLIC serta asosiasi dengan TravelProductRevision yang telah dipublikasikan. Relasi divalidasi terhadap pemilik produk dan tidak dapat dipasang lintas produk tanpa permission eksplisit.

### 4.4 Public Catalog endpoints

| Method & path | Response | Rule |
|---|---|---|
| GET `/public/destinations` | Published destination summaries | Public only |
| GET `/public/destinations/{slug}` | Published destination and related published products | No draft relations |
| GET `/public/travel-products` | Kartu produk terpublikasi, jenis partisipasi, label pengalaman, harga mulai yang aman jika dikonfigurasi | Hanya revision terpublikasi dan paket yang dapat dipesan |
| GET `/public/travel-products/{slug}` | Complete published product snapshot: description, facilities, requirements, safety, packages, inclusions, media, itinerary | Never join mutable editing records for response |

## 5. Pricing: packages, inclusions, Meeting Points and add-ons

### 5.1 Package endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/pricing/packages` | `pricing.package.read` | Query: `travelProductId`, `isActive`, `isPublic` | Package summaries | Admin can inspect archived/inactive |
| POST `/admin/pricing/packages` | `pricing.package.manage` | `travelProductId`, `code` A/B/C, `name`, `description?`, `terms?`, `pricingMode`, `pricingUnit`, `minParticipants`, `maxParticipants?`, `baseAmount`, `currency`, `isPublic`, `validFrom`, `validUntil?` | Package | Maximum three slots; unique code per product |
| PUT `/admin/pricing/packages/{packageId}` | `pricing.package.manage` | Mutable package fields | Updated package source record | Existing Booking snapshots unchanged |
| POST `/admin/pricing/packages/{packageId}/deactivate` | `pricing.package.manage` | `reason` | Inactive package | Referenced package is not physically deleted |

A/B/C hanya merupakan identifier slot tetap. Slot tersebut tidak menyiratkan kategori termurah/menengah/premium. Paket yang tidak digunakan/nonaktif/belum dipublikasikan disembunyikan dari pemesanan publik dan ditolak untuk Booking baru.

### 5.2 Package inclusions

| Method & path | Permission | Request | Response |
|---|---|---|---|
| PUT `/admin/pricing/packages/{packageId}/inclusions` | `pricing.package.manage` | Ordered `items[]`: `title`, `description?`, `isActive`, `sortOrder` | Package inclusions |

Inclusion berarti fasilitas/layanan yang sudah termasuk dalam harga paket. Tambahan opsional merupakan AddOn, bukan inclusion. Booking snapshot membekukan daftar inclusion pada saat pembelian.

### 5.3 Meeting Point eligibility and price

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/meeting-points` | `pricing.meeting_point.read` | Query: `isActive`, search | Meeting Point master list |
| POST `/admin/meeting-points` | `pricing.meeting_point.manage` | `code`, `name`, `description?`, `address`, `latitude?`, `longitude?`, `mapUrl?`, `meetingInstructions?` | Meeting Point |
| PUT `/admin/meeting-points/{id}` | `pricing.meeting_point.manage` | Mutable fields | Meeting Point |
| PUT `/admin/pricing/packages/{packageId}/meeting-points` | `pricing.package.manage` | `items[]`: `meetingPointId`, `fullPriceOverride?`, `currency` | Package Meeting Point eligibility and price overrides |

Rules:
- Baris pada `PackageMeetingPointPrice` wajib tersedia agar Meeting Point memenuhi syarat untuk suatu paket.
- `fullPriceOverride` dipetakan ke `package_meeting_point_prices.amount`; jika NULL, gunakan `price_packages.base_amount`. Nilai ini merupakan pengganti harga penuh, bukan biaya tambahan.
- Currency must equal package currency.
- `DepartureMeetingPoint.price_adjustment` merupakan penyesuaian terpisah pada tingkat jadwal. Tanda nilai dan dasar penerapannya dalam bisnis (per peserta atau per Booking) masih menjadi keputusan NUN. Sampai keputusan tersebut eksplisit, adjustment non-zero tidak boleh ditafsirkan diam-diam oleh kalkulator quotation.
- Booking Open Trip hanya dapat memilih Meeting Point yang dipetakan ke Departure terkait. Private Trip menggunakan snapshot Meeting Point dari Offer yang diterima dan tidak membuat mapping paket publik palsu.

### 5.4 Add-on endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/pricing/add-ons` | `pricing.add_on.read` | Query: `isActive`, search | AddOn list | Service supplements only |
| POST `/admin/pricing/add-ons` | `pricing.add_on.manage` | `code`, `name`, `description?`, `pricingUnit`, `baseAmount`, `currency` | AddOn | No merchandise/equipment rental |
| PUT `/admin/pricing/add-ons/{id}` | `pricing.add_on.manage` | Mutable fields | AddOn | Historical BookingAddOn snapshot unchanged |
| PUT `/admin/catalog/travel-products/{productId}/add-ons` | `catalog.product.update` | `items[]`: `addOnId`, `priceOverride?`, `isAvailable`, `minQuantity`, `maxQuantity?` | ProductAddOn mapping | Validate quantity bounds and currency |

## 6. Itinerary endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.read` | Query: `packageId`, `isActive` | Itinerary variants | Scoped to product |
| POST `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.manage` | `packageId`, `title`, `summary?`, `durationDays`, `days[]` | Variant dengan struktur hari/item | Package harus menjadi milik produk tersebut |
| PUT `/admin/catalog/itineraries/{variantId}` | `catalog.itinerary.manage` | `expectedUpdatedAt`, title/summary/duration/days/items | Updated variant | Existing Booking snapshots unchanged |
| POST `/admin/catalog/itineraries/{variantId}/deactivate` | `catalog.itinerary.manage` | `reason` | Inactive variant | Cannot remove referenced historical variant |
| PUT `/admin/scheduling/departures/{departureId}/meeting-points` | `scheduling.departure.meeting_point.manage` | `items[]`: `meetingPointId`, `itineraryVariantId?`, `priceAdjustment`, `currency` | Departure Meeting Point mapping | Open Trip only; product/package/Meeting Point/itinerary compatibility validated |

Itinerary variant dibatasi pada satu TravelProduct dan satu PricePackage. Mapping Departure secara eksplisit memilih variant yang berlaku untuk suatu Meeting Point. Booking menentukan itinerary dari Departure + Meeting Point; pelanggan tidak memilih itinerary sembarang secara mandiri. Itinerary khusus Private Trip tetap disimpan pada snapshot Offer/Booking.

## 7. Scheduling and availability endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/scheduling/departures` | `scheduling.departure.read` | Query: product, package, date range, status | Departure summaries | Admin |
| POST `/admin/scheduling/departures` | `scheduling.departure.create` | `travelProductId`, `pricePackageId?`, `startsAt`, `endsAt`, `bookingOpensAt`, `bookingClosesAt`, `capacityUnit`, `capacityTotal` | Departure | Public Open Trip normally requires package; Private Trip special Departure is created by Offer conversion |
| GET `/admin/scheduling/departures/{id}` | `scheduling.departure.read` | — | Departure, mappings, allocation summary | No unnecessary PII |
| PUT `/admin/scheduling/departures/{id}` | `scheduling.departure.update` | `expectedUpdatedAt`, mutable schedule/status/capacity fields | Departure | Reject unsafe capacity reduction while allocations exist |
| POST `/admin/scheduling/departures/{id}/cancel` | `scheduling.departure.cancel` + step-up | `reasonCategory`, `reason` | Operator cancellation event | NUN cancellation flow, not customer cancellation |
| POST `/admin/scheduling/departure-cancellation-events/{eventId}/resolutions` | `scheduling.departure.cancel` + step-up | `bookingId`, `customerChoice` (`FULL_REFUND` or `RESCHEDULE`), `targetDepartureId?` | Cancellation resolution + orchestrated result | FULL_REFUND calculates 100% received funds; RESCHEDULE requires target Departure and no additional charge; no client-supplied refund amount |
| GET `/public/departures` | Publik | Query: `travelProductId`, `from`, `to`, `packageId?` | Departure yang dapat dipesan, Meeting Point yang tersedia, kapasitas indikatif | Ketersediaan hanya indikatif; Booking memvalidasi ulang secara atomik |
| GET `/public/departures/{departureId}` | Public | — | Safe schedule and available options | No participant/Booking details |

Pembatalan oleh operator berbeda dari pembatalan oleh pelanggan. Setiap Booking yang terdampak menerima satu resolution. FULL_REFUND membuat record Refund yang terhubung ke sumber sebesar 100% dana yang diterima; RESCHEDULE memindahkan alokasi ke Departure tujuan tanpa biaya tambahan dan mempertahankan snapshot harga awal. Endpoint tidak boleh menerima nominal refund hasil kalkulasi client atau melewati persyaratan bukti payout Payment.

Allowlist kapasitas mengikuti kontrak status/lifecycle: Open Trip menggunakan PARTICIPANT; Private Trip menggunakan GROUP. Endpoint publik tidak pernah mengekspos baris alokasi internal atau identitas peserta.

## 8. Permission catalog additions

Kode berikut memperluas permission catalog dasar. Kode harus di-seed/didaftarkan pada permission catalog sebelum endpoint diimplementasikan:

- CMS: `cms.site_configuration.read`, `cms.site_configuration.manage`, `cms.navigation.read`, `cms.navigation.manage`, `cms.faq.read`, `cms.faq.manage`, `cms.gallery.read`, `cms.gallery.manage`, `cms.media.manage`.
- Catalog: `catalog.experience_category.read`, `catalog.experience_category.manage`, `catalog.itinerary.read`, `catalog.itinerary.manage`, `catalog.product.media.read`, `catalog.product.media.upload`, `catalog.product.media.manage`.
- Pricing: `pricing.meeting_point.read`, `pricing.meeting_point.manage`, `pricing.add_on.read`, `pricing.add_on.manage`.
- Scheduling: `scheduling.departure.meeting_point.manage`, `scheduling.departure.cancel`.

Kode tersebut merupakan kapabilitas permission, bukan nama role. Pemetaan role NUN tetap menjadi konfigurasi instalasi terpisah.

## 9. API contract errors

| Error code | HTTP | When |
|---|---:|---|
| `REVISION_CONFLICT` | 409 | expectedRevisionId no longer current |
| `INVALID_TEMPLATE` | 422 | templateKey is not registered |
| `INVALID_CONTENT_SCHEMA` | 422 | contentSnapshot does not satisfy template/schema version |
| `MEDIA_NOT_PUBLISHABLE` | 422 | Media yang direferensikan tidak berstatus CLEAN/PUBLIC |
| `RESOURCE_ALREADY_REFERENCED` | 409 | hard delete/archive would break historical references |
| `PACKAGE_SLOT_LIMIT` | 409 | more than three A/B/C slots or duplicate slot |
| `PACKAGE_NOT_BOOKABLE` | 422 | inactive/unpublished/out-of-validity package |
| `MEETING_POINT_NOT_ALLOWED` | 422 | Meeting Point tidak memenuhi syarat untuk paket/Departure |
| `ITINERARY_INCOMPATIBLE` | 422 | variant does not match product/package/Meeting Point mapping |
| `CURRENCY_MISMATCH` | 422 | package, override, adjustment or add-on currency mismatch |
| `PRICE_CONFIGURATION_INCOMPLETE` | 422 | required pricing basis is unresolved or invalid |
| `DEPARTURE_NOT_BOOKABLE` | 422 | status/window/product/package not bookable |
| `CAPACITY_UNAVAILABLE` | 409 | atomic allocation cannot be made |

## 10. Contract completion checklist

Sebelum implementasi CMS/Catalog/Scheduling dinyatakan Ready:

- [ ] Template registry dan versi JSON schema ditetapkan untuk seluruh template Page V1.
- [ ] Daftar field TravelProduct content snapshot diberi versi dan dipetakan ke public renderer.
- [ ] SiteConfiguration snapshot covers header/footer, navigation, FAQ and global SEO.
- [ ] Article remains excluded from V1; no public Article endpoint.
- [x] Schema migration MediaAsset.purpose dan purpose mismatch guards SG-008 telah digabungkan (PR #46); runtime masih menunggu preflight target dan verifikasi provider/scanner.
- [ ] Kontrak provider unggah media, MIME allowlist, batas ukuran, dan integrasi scan telah dipilih.
- [ ] Static Page template registry dan version envelope dimiliki oleh code; template halaman produk tetap dimiliki Catalog.
- [ ] Media delivery requires CLEAN + PUBLIC + published revision association; storage_key never reaches public API.
- [ ] Semantik paket A/B/C dan package inclusion sesuai keputusan V1.
- [ ] Formula override Meeting Point dan dasar adjustment yang belum diputuskan telah dijelaskan secara eksplisit.
- [ ] Aturan kompatibilitas Itinerary/Meeting Point/Departure direpresentasikan dalam validasi request dan tests.
- [ ] Public endpoints only query immutable published snapshots.
- [ ] OpenAPI request/response/error schema dan integration tests sesuai dengan tabel-tabel ini.
- [ ] Permission tambahan telah di-seed dan negative authorization tests tersedia.
