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

Contoh ini menggambarkan schema template tetap. Template key, templateVersion, definisi section/field, dan media role yang diizinkan berasal dari CmsTemplateRegistry yang dimiliki kode; API menolak key/field yang tidak dikenal. PageRevisionMedia merupakan penyimpanan asosiasi media kanonis; contentSnapshot tidak pernah berisi storage URL atau storage_key. Admin dapat mengubah nilai dan mengurutkan ulang item yang secara eksplisit dapat diulang oleh template, tetapi tidak dapat mendefinisikan tipe komponen baru atau layout bebas. Endpoint ini hanya membuat CMS Page statis; halaman detail Open Trip/Private Trip merupakan record TravelProduct milik Catalog.

### 2.2 Site configuration endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/site-configuration` | `cms.site_configuration.read` | — | Singleton owner + revision pointers | One installation-level configuration |
| PUT `/admin/cms/site-configuration/draft` | `cms.site_configuration.manage` | `expectedRevisionId`, `contentSnapshot` (schemaVersion + fixed fields), `mediaAssociations[]?` | New draft revision | Contains header/footer, navigation, FAQ, global SEO/default metadata; revision-media table is canonical binary association |
| POST `/admin/cms/site-configuration/preview` | `cms.site_configuration.read` | `revisionId` | Preview snapshot | Admin-only |
| POST `/admin/cms/site-configuration/publish` | `cms.site_configuration.manage` | `expectedRevisionId` | Published revision metadata | Publishes navigation/FAQ/header/footer together |
| POST `/admin/cms/site-configuration/unpublish` | `cms.site_configuration.manage` | `reason` | Owner status UNPUBLISHED | Last published revision retained |

SiteConfiguration is the public publication boundary for global site content. Editing navigation/FAQ source records does not directly change public output; a new SiteConfiguration draft must be previewed and published.

### 2.3 Pengeditan sumber Navigasi dan FAQ

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/navigation-menus` | `cms.navigation.read` | — | Menu list and items | Source/editing records |
| PUT `/admin/cms/navigation-menus/{menuId}/items` | `cms.navigation.manage` | `items[]`: `id?`, `parentId?`, `label`, `targetType`, `targetValue`, `sortOrder`, `isActive` | Validated menu tree | Validate no cycles, valid parent belongs to same menu, unique ordering policy |
| GET `/admin/cms/faqs` | `cms.faq.read` | Query: `category`, `isPublished` | FAQ items | Source/editing records |
| POST `/admin/cms/faqs` | `cms.faq.manage` | `question`, `answer`, `category?`, `sortOrder`, `isPublished` | FAQ item | Included in next SiteConfiguration publication |
| PUT `/admin/cms/faqs/{faqId}` | `cms.faq.manage` | Mutable FAQ fields | Updated FAQ item | Audit changes |
| POST `/admin/cms/faqs/reorder` | `cms.faq.manage` | Ordered `faqIds[]` | Updated ordering | All IDs must belong to allowed scope |

FAQ and Navigation are mutable source records; the public API must never query these tables directly. It reads the published SiteConfigurationRevision snapshot.

### 2.4 Endpoint CMS publik

| Method & path | Public response | Rule |
|---|---|---|
| GET `/public/site` | Published SiteConfiguration snapshot: header/footer, navigation, FAQ, global metadata | Owner must be PUBLISHED and published revision exists |
| GET `/public/pages/{slug}` | Published Page snapshot, template key/version, schema version, revision ID, safe SEO metadata, resolved public media delivery refs | Draft/preview never returned; only owner PUBLISHED + published pointer |

Article is not part of CMS V1 public/admin contract. Prisma `Article`/category tables are not evidence that article runtime or article publication is in scope; they remain unused/future until revisioning and product scope are explicitly approved.

## 3. Media dan galeri

### 3.1 Media endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/media` | `cms.media.read` | Query: `scanStatus`, `visibility`, `page`, `pageSize` | Metadata list with server-assigned purpose | Always scoped to purpose CMS_CONTENT; no Catalog or private evidence metadata |
| POST `/admin/cms/media/upload-intents` | `cms.media.upload` | `originalFilename`, `mimeType`, `sizeBytes`, `checksum`, `visibility` | `mediaAssetId`, `uploadIntentId`, upload target from storage adapter, `uploadExpiresAt` | Server assigns purpose CMS_CONTENT; purpose is not client input; validate allowlisted MIME/size |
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

Catalog product media associations use `catalog.product.media.manage` (or the existing product-update use case with the same resource check) and only accept CATALOG_CONTENT. They never use CMS media permissions.

The concrete upload target shape (presigned URL, multipart or proxy upload) is supplied by the selected storage adapter. Storage provider is not yet selected; API contract must not hardcode provider-specific headers or bucket names.

### 3.2 Invariant publikasi media

- `MediaAsset.visibility`: PUBLIC, PRIVATE, RESTRICTED.
- `MediaAsset.scan_status`: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED.
- Public publication/delivery requires CMS_CONTENT for Page/SiteConfiguration revisions or CATALOG_CONTENT for TravelProduct revisions, plus CLEAN + PUBLIC + association to the currently published revision.
- SG-008 purpose schema and database guards are already merged via PR #46. CMS media listing/upload runtime remains blocked on populated-target preflight and verified storage/scanner adapters.
- `storage_key` is opaque and never exposed as a public URL.
- CLEAN + PUBLIC alone is insufficient: media must also be associated with the currently published Page/SiteConfiguration/TravelProduct revision and an allowed usage role.
- DRAFT preview never returns public delivery URLs. PRIVATE/RESTRICTED assets and payment/refund/expense evidence never have public delivery.
- Revision media associations retain `usageRole`, `sortOrder`, `altText`, and `caption`.
- Payment proof, refund payout proof, expense evidence and Restricted Evidence never enter CMS/Catalog public media list, attach, or public delivery. CMS media queries are always CMS_CONTENT; Catalog media queries are always CATALOG_CONTENT.
- Detaching media does not delete a media object still referenced by a historical revision or transaction.

### 3.3 Gallery endpoints

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/cms/galleries` | `cms.gallery.read` | Pagination/status filters | Gallery albums and item summaries | Admin source records |
| POST `/admin/cms/galleries` | `cms.gallery.manage` | `slug`, `title`, `description?` | Gallery album | Application assigns initial draft state; slug unique; no arbitrary public binary URL |
| PUT `/admin/cms/galleries/{albumId}/items` | `cms.gallery.manage` | Ordered items with `mediaAssetId`, `sortOrder`, `caption?` | Validated gallery item list | Gallery items are CMS source records only; CMS_CONTENT media can be copied into Page/SiteConfiguration revisions. If the same binary is needed by a TravelProduct, Catalog must create a separate CATALOG_CONTENT asset copy before attaching it to a product revision. |

Gallery persistence currently uses GalleryAlbum/GalleryItem source records; it does not provide a standalone immutable revision owner. Therefore public gallery output must be embedded/referenced through a published Page, SiteConfiguration or TravelProduct snapshot. There is no standalone gallery publish endpoint. Public Gallery is embedded in a published Page, SiteConfiguration or TravelProduct snapshot; no public /gallery source-table endpoint exists.

## 4. Katalog Destinasi dan TravelProduct

### 4.1 Destinasi dan ExperienceCategory

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/destinations` | `catalog.destination.read` | Query: `status`, `search`, pagination | Destination list | Admin can view inactive |
| POST `/admin/catalog/destinations` | `catalog.destination.manage` | `slug`, `name`, `description?`, `region?` | Destination | Slug unique |
| PUT `/admin/catalog/destinations/{destinationId}` | `catalog.destination.manage` | Mutable fields + expected update timestamp/version | Destination | Referenced record is archived, not hard-deleted |
| GET `/admin/catalog/experience-categories` | `catalog.experience_category.read` | — | Category list | Participation type is separate dimension |
| POST `/admin/catalog/experience-categories` | `catalog.experience_category.manage` | `slug`, `name`, `description?` | Category | Slug unique |
| PUT `/admin/catalog/experience-categories/{categoryId}` | `catalog.experience_category.manage` | Mutable fields | Category | Archive/deactivate if referenced |

One Day Trip dan Tektok merupakan dua label untuk satu format pengalaman, bukan dua aturan bisnis terpisah. Open Trip/Private Trip merupakan model partisipasi dan tidak boleh dikodekan sebagai kategori pengalaman.

### 4.2 Endpoint revisi TravelProduct

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products` | `catalog.product.read` | Query: `participationType`, `status`, `search`, pagination | Product summaries and revision pointers | Draft/public status explicit |
| POST `/admin/catalog/travel-products` | `catalog.product.create` | `slug`, `participationType`, `contentSnapshot` | Product + initial draft revision | No publication by creation |
| GET `/admin/catalog/travel-products/{productId}` | `catalog.product.read` | — | Product identity, relations and revision metadata | Draft access Admin-only |
| PUT `/admin/catalog/travel-products/{productId}/draft` | `catalog.product.update` | `expectedRevisionId`, `contentSnapshot` | New draft revision | Optimistic concurrency |
| POST `/admin/catalog/travel-products/{productId}/preview` | `catalog.product.read` | `revisionId` | Preview of that revision | No public cache |
| POST `/admin/catalog/travel-products/{productId}/publish` | `catalog.product.publish` | `expectedRevisionId` | Published revision | Validates all relations/media and immutable snapshot |
| POST `/admin/catalog/travel-products/{productId}/unpublish` | `catalog.product.publish` | `reason` | Status UNPUBLISHED | Last published revision retained |

TravelProduct menyimpan identitas/routing stabil serta pointer current_draft_revision_id/published_revision_id. Snapshot revision merupakan sumber kebenaran untuk tampilan publik. Halaman detail produk dimiliki Catalog dan tidak boleh diduplikasi sebagai row CMS Page. TravelProductRevision.content_snapshot wajib memuat schemaVersion dan templateVersion. Isinya merupakan presentasi produk tervalidasi yang diperlukan public renderer: judul/nama dan deskripsi produk, referensi destinasi/pengalaman, fasilitas, persyaratan, safety notice, definisi/inclusions paket, Meeting Point yang memenuhi syarat beserta konfigurasi harga, variasi itinerary, dan referensi media publik. Registry field yang tepat diberi versi melalui `contentSnapshot.schemaVersion`; perubahan memerlukan keputusan kompatibilitas/migration dan pembaruan schema OpenAPI.

The snapshot must not contain private participant data, Payment evidence, Finance data, staff notes, or Restricted Evidence. Published revisions are immutable.

### 4.3 Pengelolaan relasi produk

The following source records are managed through product-scoped Admin endpoints and copied into the next TravelProductRevision snapshot on publish:

| Resource | Endpoint | Permission | Fields |
|---|---|---|---|
| Destinations | PUT `/admin/catalog/travel-products/{id}/destinations` | `catalog.product.update` | `destinationIds[]` |
| Experience categories | PUT `/admin/catalog/travel-products/{id}/experience-categories` | `catalog.product.update` | `experienceCategoryIds[]` |
| Facilities | PUT `/admin/catalog/travel-products/{id}/facilities` | `catalog.product.update` | `name`, `description?`, `isIncluded`, `sortOrder` |
| Requirements | PUT `/admin/catalog/travel-products/{id}/requirements` | `catalog.product.update` | `title`, `description?`, `isMandatory`, `sortOrder` |
| Safety notices | PUT `/admin/catalog/travel-products/{id}/safety-notices` | `catalog.product.update` | `title`, `content`, `severity`, `sortOrder` |
| Product media | PUT `/admin/catalog/travel-products/{id}/media` | `catalog.product.media.manage` | `mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption` |

Every referenced media asset must belong to the installation and have purpose CATALOG_CONTENT. Public use additionally requires CLEAN/PUBLIC and a published TravelProductRevision association. Relations are validated against product owner and cannot be attached across products without explicit permission.

### 4.4 Endpoint Catalog publik

| Method & path | Response | Rule |
|---|---|---|
| GET `/public/destinations` | Published destination summaries | Public only |
| GET `/public/destinations/{slug}` | Published destination and related published products | No draft relations |
| GET `/public/travel-products` | Published product cards, participation type, experience labels, safe price-from if configured | Only published revisions and bookable packages |
| GET `/public/travel-products/{slug}` | Complete published product snapshot: description, facilities, requirements, safety, packages, inclusions, media, itinerary | Never join mutable editing records for response |

## 5. Pricing: paket, inclusions, Meeting Point, dan add-on

### 5.1 Endpoint paket

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/pricing/packages` | `pricing.package.read` | Query: `travelProductId`, `isActive`, `isPublic` | Package summaries | Admin can inspect archived/inactive |
| POST `/admin/pricing/packages` | `pricing.package.manage` | `travelProductId`, `code` A/B/C, `name`, `description?`, `terms?`, `pricingMode`, `pricingUnit`, `minParticipants`, `maxParticipants?`, `baseAmount`, `currency`, `isPublic`, `validFrom`, `validUntil?` | Package | Maximum three slots; unique code per product |
| PUT `/admin/pricing/packages/{packageId}` | `pricing.package.manage` | Mutable package fields | Updated package source record | Existing Booking snapshots unchanged |
| POST `/admin/pricing/packages/{packageId}/deactivate` | `pricing.package.manage` | `reason` | Inactive package | Referenced package is not physically deleted |

A/B/C are fixed slot identifiers only. They do not imply cheapest/mid/premium. An unused/inactive/unpublished package is hidden from public booking and rejected for new Booking.

### 5.2 Inclusions paket

| Method & path | Permission | Request | Response |
|---|---|---|---|
| PUT `/admin/pricing/packages/{packageId}/inclusions` | `pricing.package.manage` | Ordered `items[]`: `title`, `description?`, `isActive`, `sortOrder` | Package inclusions |

Inclusion means included in the package price. Optional extra is an AddOn, not an inclusion. Booking snapshot freezes inclusions at purchase time.

### 5.3 Kelayakan dan harga Meeting Point

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/meeting-points` | `pricing.meeting_point.read` | Query: `isActive`, search | Meeting Point master list |
| POST `/admin/meeting-points` | `pricing.meeting_point.manage` | `code`, `name`, `description?`, `address`, `latitude?`, `longitude?`, `mapUrl?`, `meetingInstructions?` | Meeting Point |
| PUT `/admin/meeting-points/{id}` | `pricing.meeting_point.manage` | Mutable fields | Meeting Point |
| PUT `/admin/pricing/packages/{packageId}/meeting-points` | `pricing.package.manage` | `items[]`: `meetingPointId`, `fullPriceOverride?`, `currency` | Package Meeting Point eligibility and price overrides |

Rules:
- A row in `PackageMeetingPointPrice` is required to make a Meeting Point eligible for a package.
- `fullPriceOverride` maps to `package_meeting_point_prices.amount`; when NULL, use `price_packages.base_amount`. It is a full-price override, not a surcharge.
- Currency must equal package currency.
- `DepartureMeetingPoint.price_adjustment` merupakan penyesuaian terpisah pada tingkat jadwal. Tanda nilai dan dasar penerapannya secara bisnis (per peserta atau per Booking) tetap menjadi keputusan NUN. Sampai keputusan tersebut dinyatakan secara eksplisit, quote calculator tidak boleh menafsirkan nilai non-nol secara diam-diam.
- Booking Open Trip hanya dapat memilih Meeting Point yang dipetakan ke Departure tersebut. Private Trip menggunakan snapshot Meeting Point dari Offer yang diterima dan tidak membuat pemetaan package publik palsu.

### 5.4 Endpoint add-on

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/pricing/add-ons` | `pricing.add_on.read` | Query: `isActive`, search | AddOn list | Service supplements only |
| POST `/admin/pricing/add-ons` | `pricing.add_on.manage` | `code`, `name`, `description?`, `pricingUnit`, `baseAmount`, `currency` | AddOn | No merchandise/equipment rental |
| PUT `/admin/pricing/add-ons/{id}` | `pricing.add_on.manage` | Mutable fields | AddOn | Historical BookingAddOn snapshot unchanged |
| PUT `/admin/catalog/travel-products/{productId}/add-ons` | `catalog.product.update` | `items[]`: `addOnId`, `priceOverride?`, `isAvailable`, `minQuantity`, `maxQuantity?` | ProductAddOn mapping | Validate quantity bounds and currency |

## 6. Endpoint itinerary

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.read` | Query: `packageId`, `isActive` | Itinerary variants | Scoped to product |
| POST `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.manage` | `packageId`, `title`, `summary?`, `durationDays`, `days[]` | Variant with day/item tree | Package must belong to product |
| PUT `/admin/catalog/itineraries/{variantId}` | `catalog.itinerary.manage` | `expectedUpdatedAt`, title/summary/duration/days/items | Updated variant | Existing Booking snapshots unchanged |
| POST `/admin/catalog/itineraries/{variantId}/deactivate` | `catalog.itinerary.manage` | `reason` | Inactive variant | Cannot remove referenced historical variant |
| PUT `/admin/scheduling/departures/{departureId}/meeting-points` | `scheduling.departure.meeting_point.manage` | `items[]`: `meetingPointId`, `itineraryVariantId?`, `priceAdjustment`, `currency` | Departure Meeting Point mapping | Open Trip only; product/package/Meeting Point/itinerary compatibility validated |

Itinerary variant is scoped to one TravelProduct and one PricePackage. A Departure mapping explicitly selects the applicable variant for a Meeting Point. Booking derives itinerary from Departure + Meeting Point; customer does not independently choose an arbitrary itinerary. Private Trip custom itinerary remains on Offer/Booking snapshot.

## 7. Endpoint Scheduling dan ketersediaan

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| GET `/admin/scheduling/departures` | `scheduling.departure.read` | Query: product, package, date range, status | Departure summaries | Admin |
| POST `/admin/scheduling/departures` | `scheduling.departure.create` | `travelProductId`, `pricePackageId?`, `startsAt`, `endsAt`, `bookingOpensAt`, `bookingClosesAt`, `capacityUnit`, `capacityTotal` | Departure | Public Open Trip normally requires package; Private Trip special Departure is created by Offer conversion |
| GET `/admin/scheduling/departures/{id}` | `scheduling.departure.read` | — | Departure, mappings, allocation summary | No unnecessary PII |
| PUT `/admin/scheduling/departures/{id}` | `scheduling.departure.update` | `expectedUpdatedAt`, mutable schedule/status/capacity fields | Departure | Reject unsafe capacity reduction while allocations exist |
| POST `/admin/scheduling/departures/{id}/cancel` | `scheduling.departure.cancel` + step-up | `reasonCategory`, `reason` | Operator cancellation event | NUN cancellation flow, not customer cancellation |
| POST `/admin/scheduling/departure-cancellation-events/{eventId}/resolutions` | `scheduling.departure.cancel` + step-up | `bookingId`, `customerChoice` (`FULL_REFUND` or `RESCHEDULE`), `targetDepartureId?` | Cancellation resolution + orchestrated result | FULL_REFUND calculates 100% received funds; RESCHEDULE requires target Departure and no additional charge; no client-supplied refund amount |
| GET `/public/departures` | Public | Query: `travelProductId`, `from`, `to`, `packageId?` | Bookable departures, available Meeting Points, indicative capacity | Availability is indicative; booking revalidates atomically |
| GET `/public/departures/{departureId}` | Public | — | Safe schedule and available options | No participant/Booking details |

Operator cancellation is distinct from customer cancellation. Each affected Booking receives one resolution. FULL_REFUND creates source-linked Refund records for 100% of received funds; RESCHEDULE transfers the allocation to the target Departure without additional charge and preserves the original price snapshot. The endpoint must not accept a client-calculated refund amount or bypass Payment payout proof requirements.

Capacity allowlist follows the status/lifecycle contract: Open Trip uses PARTICIPANT; Private Trip uses GROUP. Public endpoints never expose internal allocation rows or participant identities.

## 8. Penambahan katalog permission

The following codes extend the base permission catalog. They must be seeded/registered in the permission catalog before endpoints are implemented:

- CMS: `cms.site_configuration.read`, `cms.site_configuration.manage`, `cms.navigation.read`, `cms.navigation.manage`, `cms.faq.read`, `cms.faq.manage`, `cms.gallery.read`, `cms.gallery.manage`, `cms.media.manage`.
- Catalog: `catalog.experience_category.read`, `catalog.experience_category.manage`, `catalog.itinerary.read`, `catalog.itinerary.manage`, `catalog.product.media.read`, `catalog.product.media.upload`, `catalog.product.media.manage`.
- Pricing: `pricing.meeting_point.read`, `pricing.meeting_point.manage`, `pricing.add_on.read`, `pricing.add_on.manage`.
- Scheduling: `scheduling.departure.meeting_point.manage`, `scheduling.departure.cancel`.

Ini adalah kapabilitas permission, bukan nama role. Pemetaan role NUN tetap menjadi konfigurasi instalasi yang terpisah.

## 9. Kesalahan kontrak API

| Error code | HTTP | When |
|---|---:|---|
| `REVISION_CONFLICT` | 409 | expectedRevisionId no longer current |
| `INVALID_TEMPLATE` | 422 | templateKey is not registered |
| `INVALID_CONTENT_SCHEMA` | 422 | contentSnapshot does not satisfy template/schema version |
| `MEDIA_NOT_PUBLISHABLE` | 422 | referenced media is not CLEAN/PUBLIC |
| `RESOURCE_ALREADY_REFERENCED` | 409 | hard delete/archive would break historical references |
| `PACKAGE_SLOT_LIMIT` | 409 | more than three A/B/C slots or duplicate slot |
| `PACKAGE_NOT_BOOKABLE` | 422 | inactive/unpublished/out-of-validity package |
| `MEETING_POINT_NOT_ALLOWED` | 422 | Meeting Point is not eligible for package/Departure |
| `ITINERARY_INCOMPATIBLE` | 422 | variant does not match product/package/Meeting Point mapping |
| `CURRENCY_MISMATCH` | 422 | package, override, adjustment or add-on currency mismatch |
| `PRICE_CONFIGURATION_INCOMPLETE` | 422 | required pricing basis is unresolved or invalid |
| `DEPARTURE_NOT_BOOKABLE` | 422 | status/window/product/package not bookable |
| `CAPACITY_UNAVAILABLE` | 409 | atomic allocation cannot be made |

## 10. Daftar periksa kelengkapan kontrak

Before CMS/Catalog/Scheduling implementation is marked Ready:

- [ ] Template registry and JSON schema versions are defined for all V1 Page templates.
- [ ] TravelProduct content snapshot field registry is versioned and mapped to public renderer.
- [ ] SiteConfiguration snapshot covers header/footer, navigation, FAQ and global SEO.
- [ ] Article remains excluded from V1; no public Article endpoint.
- [x] MediaAsset.purpose schema migration SG-008 and purpose mismatch guards are merged (PR #46); runtime remains gated by target preflight and provider/scanner verification.
- [ ] Media upload provider contract, MIME allowlist, size limits and scan integration are selected.
- [ ] Static Page template registry and version envelope are code-owned; Product page template remains Catalog-owned.
- [ ] Media delivery requires CLEAN + PUBLIC + published revision association; storage_key never reaches public API.
- [ ] Package A/B/C and package inclusion semantics match the V1 decisions.
- [ ] Formula override Meeting Point serta dasar penyesuaian yang belum diputuskan dijelaskan secara eksplisit.
- [ ] Itinerary/Meeting Point/Departure compatibility rules are represented in request validation and tests.
- [ ] Public endpoints only query immutable published snapshots.
- [ ] OpenAPI request/response/error schemas and integration tests match these tables.
- [ ] Permission additions are seeded and negative authorization tests exist.
