# Kontrak API Detail V1 — CMS, Catalog, Pricing, dan Scheduling

> Status: kontrak API V1 untuk domain CMS/Catalog/Pricing/Scheduling. Bagian endpoint target membedakan rancangan dari runtime yang sudah tersedia; subbagian wire runtime CMS–Media mencatat bentuk HTTP aktual pada `main` setelah PR #137 di-merge. Path, payload, response, permission, dan error code menjadi acuan DTO/OpenAPI. Semua identifier UUID, timestamp ISO 8601 UTC, nominal uang decimal string, dan response envelope mengikuti [Kontrak API V1](./api-contracts-v1.md).

## 1. Konvensi domain

- Semua mutasi yang pada [Kontrak API V1](./api-contracts-v1.md) ditandai `Wajib` harus mengirim `Idempotency-Key` dengan scope operasi/resource dan hash payload kanonis. Key sama + payload sama mengembalikan hasil pertama; key sama + payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`.
- `expectedRevisionId`/`expectedUpdatedAt` tetap wajib pada update yang mensyaratkannya; idempotency tidak menggantikan optimistic concurrency.

- Public read hanya mengambil published revision/snapshot. Admin read dapat melihat draft sesuai permission.
- `expectedRevisionId` wajib untuk update/publish revision agar stale editor tidak menimpa perubahan terbaru.
- `contentSnapshot` adalah JSON terstruktur yang divalidasi terhadap `templateKey`/`schemaVersion` allowlist. Ini bukan arbitrary page layout.
- Publish atomik memvalidasi seluruh relasi dan media; public cache hanya berubah setelah commit.
- Record yang sudah dirujuk Booking/revision historis tidak di-hard-delete. Gunakan inactive/archive/unpublish sesuai lifecycle.
- Media binary berada di private object storage. `storageKey` tidak pernah dikirim sebagai URL publik.
- Error code domain yang digunakan: `REVISION_CONFLICT`, `INVALID_TEMPLATE`, `INVALID_CONTENT_SCHEMA`, `MEDIA_NOT_PUBLISHABLE`, `RESOURCE_ALREADY_REFERENCED`, `PACKAGE_SLOT_LIMIT`, `PACKAGE_NOT_BOOKABLE`, `MEETING_POINT_NOT_ALLOWED`, `ITINERARY_INCOMPATIBLE`, `CURRENCY_MISMATCH`, `PRICE_CONFIGURATION_INCOMPLETE`, `DEPARTURE_NOT_BOOKABLE`, `CAPACITY_UNAVAILABLE`.

## 2. CMS pages dan SiteConfiguration

### 2.1 Page endpoints

| Metode & path | Permission | Permintaan | Respons | Notes |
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

Implementasi backend pada `main` setelah PR #137 di-merge mengaktifkan seluruh template tetap `HOME`, `ABOUT`, `CONTACT`, `POLICY`, dan `TEAM_DIRECTORY`. Route Admin aktif pada `main` menggunakan prefix `/admin/cms/pages`: GET daftar/detail, POST create (wajib `Idempotency-Key`), PUT `/{pageId}/draft`, POST `/{pageId}/preview` (body `revisionId`), POST `/{pageId}/rename-slug` (body `newSlug` + `expectedRevisionId`), POST `/{pageId}/publish` (body `expectedRevisionId`), dan POST `/{pageId}/unpublish` (body `expectedPublishedRevisionId`). Public lookup slug lama mengembalikan HTTP 308 ke `/public/pages/{newSlug}`; redirect lama diratakan saat rename berikutnya agar tidak membentuk chain. Create/update/preview/publish/unpublish menggunakan payload sesuai DTO runtime. Update setelah Page dipublikasikan memakai `expectedRevisionId` yang menunjuk published revision untuk membuat draft baru; update draft berikutnya menunjuk current draft revision. Asosiasi media Page disimpan per revision melalui `PageRevisionMedia`. Update draft menerima `mediaAssociations` sebagai penggantian daftar asosiasi revision baru; bila field tidak dikirim, asosiasi revision sumber dipertahankan. `mediaSlots` hanya menerima slot tetap `heroImage`, `sectionImage`, `gallery`, dan `ogImage` yang masing-masing dipetakan ke role `HERO`, `SECTION_IMAGE`, `GALLERY_IMAGE`, dan `OG_IMAGE`. Publish mengunci asset dan mensyaratkan purpose CMS_CONTENT, scan CLEAN, visibility PUBLIC, latch delivery kosong, object version tersedia, serta varian publik thumbnail/display cocok dengan versi dan checksum sumber. Public projection menyelesaikan URL melalui MediaDeliveryService dan tidak mengembalikan storage key. Template `TEAM_DIRECTORY` tidak menggunakan Page media karena foto profil dikelola oleh TeamMemberProfile. Schema V1 yang aktif: HOME (`hero` wajib, `story` opsional, `highlights` opsional maksimal 8); ABOUT (`hero` dan `story` wajib, `highlights` opsional); CONTACT (`title` wajib, `intro` opsional; kanal resmi tetap dari SiteConfiguration); POLICY (`title` wajib, `sections` 1–30 dengan `heading` dan `body`). Seluruh template menolak field tak dikenal dan markup. Page media association memakai `PageRevisionMedia`; jangan menaruh asset ID, storage URL, atau storage key di `contentSnapshot`.

### 2.2 Site configuration endpoints

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/cms/site-configuration` | `cms.site_configuration.read` | — | Singleton owner + revision pointers | One installation-level configuration |
| PUT `/admin/cms/site-configuration/draft` | `cms.site_configuration.manage` | `expectedRevisionId`, `contentSnapshot` (schemaVersion + fixed fields), `mediaAssociations[]?` | New draft revision | Contains header/footer, navigation, FAQ, global SEO/default metadata, and public contact/social fields: `contact.whatsappNumber`, `contact.email`, `social.instagramUrl`, `social.tiktokUrl`; revision-media table is canonical binary association |
| POST `/admin/cms/site-configuration/preview` | `cms.site_configuration.read` | `revisionId` | Preview snapshot | Admin-only |
| POST `/admin/cms/site-configuration/publish` | `cms.site_configuration.manage` | `expectedRevisionId` | Published revision metadata | Publishes navigation/FAQ/header/footer together; media must be CLEAN + PUBLIC + latch NULL; use `cms.media.manage` MakeMediaPublic before publish |
| POST `/admin/cms/site-configuration/unpublish` | `cms.site_configuration.manage` | `reason` | Owner status UNPUBLISHED | Last published revision retained |

SiteConfiguration merupakan batas publikasi untuk konten global website. Pengeditan record sumber navigasi/FAQ tidak langsung mengubah tampilan publik; draft SiteConfiguration baru harus dipreview dan dipublikasikan.

### 2.3 Pengeditan sumber Navigasi dan FAQ

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/cms/navigation-menus` | `cms.navigation.read` | — | Menu list and items | Source/editing records |
| PUT `/admin/cms/navigation-menus/{menuId}/items` | `cms.navigation.manage` | `items[]`: `id?`, `parentId?`, `label`, `targetType` (`PAGE` or `URL`), `targetValue` (page slug or HTTPS URL), `sortOrder`, `isActive` | Validated menu tree | Validate no cycles, valid parent belongs to same menu, unique ordering policy |
| GET `/admin/cms/faqs` | `cms.faq.read` | Query: `category`, `isPublished` | FAQ items | Source/editing records |
| POST `/admin/cms/faqs` | `cms.faq.manage` | `question`, `answer`, `category?`, `sortOrder`, `isPublished` | FAQ item | Included in next SiteConfiguration publication |
| PUT `/admin/cms/faqs/{faqId}` | `cms.faq.manage` | Mutable FAQ fields | Updated FAQ item | Audit changes |
| POST `/admin/cms/faqs/reorder` | `cms.faq.manage` | `faqIds[]` berurutan | Urutan terbaru | Seluruh ID wajib berasal dari scope yang diizinkan |

FAQ, Navigation, dan kontak publik adalah data sumber/draft yang dapat diubah; API publik tidak boleh membaca record sumber tersebut secara langsung. API hanya membaca snapshot SiteConfigurationRevision yang sudah dipublikasikan. `contact.whatsappNumber` dinormalisasi dan divalidasi dalam format E.164; `contact.email` dinormalisasi dan divalidasi sebagai alamat email; `social.instagramUrl` dan `social.tiktokUrl` hanya menerima URL HTTPS pada host resmi platform masing-masing. Nilai disimpan pada snapshot immutable dan boleh dikirim pada respons publik sebagai kanal resmi bisnis. Jangan menerima URL arbitrary, username yang dirender sebagai link tanpa validasi, atau `javascript:`/non-HTTPS scheme.

### 2.4 Endpoint CMS publik

| Metode & path | Public response | Aturan |
|---|---|---|
| GET `/public/site` | Snapshot SiteConfiguration yang dipublikasikan: header/footer, navigasi, FAQ, metadata global, serta kontak/sosial publik terpilih (`contact.whatsappNumber`, `contact.email`, `social.instagramUrl`, `social.tiktokUrl`) | Owner wajib berstatus PUBLISHED dan memiliki published revision |
| GET `/public/pages/{slug}` | Published Page snapshot, template key/version, schema version, revision ID, safe SEO metadata, resolved public media delivery refs | Draft/preview never returned; only owner PUBLISHED + published pointer |

Article bukan bagian dari kontrak publik/Admin CMS V1. Keberadaan tabel Prisma `Article`/category tidak berarti runtime artikel atau publikasi artikel termasuk cakupan; tabel tersebut belum digunakan dan tetap menjadi kemungkinan masa depan sampai revisioning dan ruang lingkup produk disetujui secara eksplisit.

### 2.5 Direktori profil tim dan pemandu

Profil tim/pemandu adalah konten CMS terstruktur dengan aggregate/revision khusus; bukan Page arbitrary dan bukan CrewProfile operasional.

| Method / path | Permission | Request | Response | Invariant |
|---|---|---|---|---|
| GET `/admin/team-members` | `cms.team_member.read` | Pagination, category, status, search | Daftar profil Admin termasuk draft/published pointer | Resource scope; data privat dikecualikan |
| GET `/admin/team-members/{id}` | `cms.team_member.read` | Profile ID | Profil, revision history, dan media associations (`mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption`) | `Cache-Control: no-store`; hanya data pada instalasi yang sama; tidak mengembalikan storage locator |
| POST `/admin/team-members/{id}/preview` | `cms.team_member.preview` | `revisionId` | Authorized preview projection, content snapshot, media association metadata, dan status safe-variant | Session + owner/revision scope; `Cache-Control: no-store`; no public media URL; no anonymous/shareable preview |
| GET `/admin/team-members/{id}/preview-media/{mediaAssetId}?revisionId=...` | `cms.team_member.preview` | Profile ID, current draft revision ID, media asset ID | Binary safe `PUBLIC_DISPLAY` JPEG/PNG stream | Session-bound; hanya current DRAFT association + CLEAN asset + current safe variant; exact object version; maksimum 10 MiB; `private, no-store`, `nosniff`; storage URL tidak dikirim ke browser |
| POST `/admin/team-members` | `cms.team_member.create` | Slug, categoryCode, initial draft content | Profil + revision draft | Slug unik; fixed schema; audit; idempotent |
| PUT `/admin/team-members/{id}/draft` | `cms.team_member.update` | `expectedRevisionId`, structured content, `mediaAssociations[]` (`mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption`) | Revision draft baru | Optimistic concurrency; published snapshot tidak berubah; setiap asset harus ditemukan pada database instalasi yang sama dan ber-purpose CMS_CONTENT; tidak ada cross-installation/cross-purpose reference |
| POST `/admin/team-members/{id}/publish` | `cms.team_member.publish` | `expectedRevisionId` | Draft dipublikasikan atau published pointer INACTIVE diaktifkan kembali | Draft wajib lolos validasi snapshot/media; re-activate harus cocok dengan published pointer; audit/cache invalidation |
| POST `/admin/team-members/{id}/unpublish` | `cms.team_member.publish` | `expectedPublishedRevisionId` | Aggregate INACTIVE; published pointer retained | Public endpoint berhenti menyajikan profil; revision/audit retained; cache invalidation |
| POST `/admin/team-members/{id}/archive` | `cms.team_member.archive` | `reason`, `expectedVersion` | Aggregate ARCHIVED | Terminal pada V1; tidak menghapus histori revision/audit; cache invalidation |
| PUT `/admin/team-members/order` | `cms.team_member.reorder` | Ordered profile IDs + expected version | Persisted aggregate `sortOrder` | Hanya profil pada scope instalasi; idempotent; tidak membuat content revision |
| GET `/public/team-members` | Public | `page` (default 1), `pageSize` (default 20, max 100), optional `category` | `data: PublicTeamMemberCard[]`; standard pagination meta | Hanya profil ACTIVE/published; no PII/draft; directory heading/intro/teamSummary are not duplicated here |
| GET `/public/team-members/{slug}` | Public | Slug | Published detail + safe media refs + CTA metadata (NUN copy, official WhatsApp contact, selected profile identity) | Tidak mengembalikan storage key/private data; slug published only |

Team Directory menggunakan CMS Page template tetap `TEAM_DIRECTORY`. Frontend mengambil heading, intro, dan `teamSummary` editorial dari `GET /public/pages/{teamDirectorySlug}` (published PageRevision), lalu mengambil kartu profil dari `GET /public/team-members` secara terpisah. Field halaman adalah `content.title` (string wajib), `content.intro` (string opsional), dan `content.teamSummary` (opsional: `totalMembers` integer non-negatif, `totalTrips` integer non-negatif, `averageRating` number 0–5). `teamSummary` tidak dihitung dari transaksi dan tidak disalin/diulang pada response daftar profil. Admin mengelola konten halaman melalui CMS Page editor; tidak ada endpoint atau aggregate TeamDirectoryConfig tambahan.

`contentSnapshot` mengikuti allowlist field pada Spesifikasi Modul Profil Tim dan Pemandu: `displayName`, `roleLabel`, `biography`, `experienceLabel`, `experienceStartYear`, `tripCount`, `ratingValue`, `reviewCount`, `specialties[]`, dan `credentials[]`. Media hanya berasal dari `TeamMemberProfileRevisionMedia`; `sortOrder` direktori hanya berada pada aggregate. Nilai statistik/rating editorial, bukan agregasi Booking/Review. Publish draft mengaktifkan aggregate dan mengganti published pointer; publish atas published pointer yang sama mengaktifkan kembali aggregate INACTIVE tanpa revision baru; unpublish mengubah status aggregate ke INACTIVE tetapi mempertahankan published pointer; archive bersifat terminal pada V1. Endpoint detail publik mengembalikan `cta: { label, whatsappUrl }` yang dibentuk server dari `contact.whatsappNumber` pada published revision SiteConfiguration `PRIMARY` (bukan source/draft SiteConfiguration); nomor E.164 dikonversi ke digit internasional untuk path `wa.me` dan template NUN yang menyebut **nama anggota tim saja** dari revision terpilih (tanpa `roleLabel`). Jika tidak ada SiteConfiguration published atau kontak resmi belum dikonfigurasi, `cta` bernilai null; ketiadaan CTA tidak menghalangi pembacaan profil. Frontend hanya merender URL tersebut dan tidak menyusun ulang nomor/pesan; tautan tidak membuat Booking atau PrivateTripRequest.

### 2.6 Public CMS response DTO projections

Semua response mengikuti envelope standar API V1: single resource menggunakan `data` + `meta.requestId`; collection menggunakan `data` array + `meta.page`, `pageSize`, `totalItems`, `totalPages`, dan `requestId`. DTO berikut adalah allowlist publik, bukan serialisasi langsung Prisma model.

**Shared PublicMediaRef**
```ts
type PublicMediaRef = {
  url: string;                 // opaque delivery URL/reference from MediaDeliveryService
  usageRole: string;
  altText: string | null;
  caption: string | null;
};
```
`url` hanya URL/reference delivery publik yang sudah lolos CLEAN + PUBLIC + published-owner-association + delivery latch. Dilarang mengirim MediaAsset ID internal, storage key, object version, provider object ID, archive locator, atau signed URL bucket mentah.

**PublicSiteResponse**
```ts
type PublicSiteResponse = {
  revisionId: string;
  header: object;              // versioned SiteConfiguration header schema
  footer: object;              // versioned SiteConfiguration footer schema
  navigation: Array<{
    label: string;
    targetType: "PAGE" | "URL";
    target: string;
    children?: Array<{ label: string; targetType: "PAGE" | "URL"; target: string }>;
  }>;
  faqs: Array<{ question: string; answer: string; category: string | null }>;
  seo: { title: string; description: string | null; canonicalPath: string | null; robots: string | null };
  contact: { whatsappNumber: string | null; email: string | null };
  social: { instagramUrl: string | null; tiktokUrl: string | null };
};
```
Header/footer tetap divalidasi oleh versioned SiteConfiguration template registry; object tersebut tidak boleh menjadi arbitrary client-defined JSON.

**PublicPageResponse**
```ts
type PublicPageResponse = {
  revisionId: string;
  slug: string;
  templateKey: string;
  templateVersion: number;
  schemaVersion: number;
  content: object;              // validated against the code-owned template schema
  media: PublicMediaRef[];
  seo: { title: string; description: string | null; canonicalPath: string | null };
};
```
Untuk template `TEAM_DIRECTORY`, content memakai schema yang ditetapkan pada §2.5: title wajib, intro opsional, dan teamSummary editorial opsional. Profile cards tidak disalin ke PageRevision.

**PublicTeamMemberCard / PublicTeamMemberDetail**
```ts
type PublicTeamMemberCard = {
  slug: string;
  categoryCode: string;
  displayName: string;
  roleLabel: string | null;
  experienceLabel: string | null;
  experienceStartYear: number | null;
  tripCount: number | null;
  ratingValue: number | null;
  reviewCount: number | null;
  specialties: string[];
  portrait: PublicMediaRef | null;
};

type PublicTeamMemberDetail = PublicTeamMemberCard & {
  biography: string | null;
  credentials: string[];
  gallery: PublicMediaRef[];
  cta: null | { label: string; whatsappUrl: string };
};
```
CTA dihitung server dari SiteConfigurationRevision resmi; frontend tidak menyusun nomor/pesan dan tidak menerima nomor kontak pribadi profil.

`GET /public/team-members` menerima `page` (default 1), `pageSize` (default 20, maksimum 100), dan `category` opsional; response data berisi PublicTeamMemberCard[] saja. `GET /public/team-members/{slug}` mengembalikan satu PublicTeamMemberDetail. Heading/intro/teamSummary direktori tetap berasal dari PublicPageResponse TEAM_DIRECTORY. Tidak ada raw PII, unpublished/draft field, storage identifier, atau profile private contact pada DTO publik.

Acceptance mapping: CMS-PUB-007 menguji field allowlist pada PublicSiteResponse/PublicPageResponse/PublicTeamMemberCard/PublicTeamMemberDetail dan larangan kebocoran internal/storage/private fields.

Nested header/footer fields dan seluruh Catalog/Admin DTO masih harus ditutup pada OpenAPI artifact; definisi di atas menutup public CMS projection V1 saja dan tidak menandakan API contract global telah lengkap.

## 3. Media dan galeri

### 3.1 Media endpoints

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/cms/media` | `cms.media.read` | Query: `scanStatus`, `visibility`, `page`, `pageSize` | Metadata list with server-assigned purpose and `updatedAt` optimistic-concurrency version | Always scoped to purpose CMS_CONTENT; no Catalog or private evidence metadata |
| POST `/admin/cms/media/upload-intents` | `cms.media.upload` | `originalFilename`, `mimeType`, `sizeBytes`, `checksumSha256` | `mediaAssetId`, `uploadIntentId`, upload target from storage adapter, `uploadExpiresAt` | Server assigns CMS_CONTENT and visibility under CMS owner policy; purpose/visibility are not client inputs; validate allowlisted MIME/size |
| POST `/admin/cms/media/{mediaAssetId}/complete` | `cms.media.upload` | — (binary upload has completed at the short-lived target) | Media metadata with scan status | Server verifies object/size/checksum/MIME; scan remains PENDING_SCAN until authenticated scanner worker sets CLEAN/REJECTED/QUARANTINED |
| POST `/admin/cms/media/{mediaAssetId}/rescan` | `cms.media.manage` | `reason`, `Idempotency-Key` | Scan job reference and `alreadyQueued` | Requeues only an asset that remains `PENDING_SCAN` with a pinned object version; does not reset `CLEAN`, `REJECTED`, or `QUARANTINED`; avoids duplicate active scan jobs; writes AuditEvent + Outbox atomically |
| POST `/admin/cms/media/{mediaAssetId}/make-public` | `cms.media.manage` + fresh step-up | `reason`, `expectedUpdatedAt`, `Idempotency-Key` | Visibility PUBLIC; clear delivery-revocation latch; updatedAt | Requires CMS_CONTENT + CLEAN + at least one valid CMS owner association; AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` atomik; public delivery still requires published revision association |
| GET `/admin/cms/media/{mediaAssetId}` | `cms.media.read` | — | Safe metadata, scan state, and `updatedAt` | Binary access separately authorized |

#### 3.1.0 Kontrak wire runtime CMS–Media pada `main`

Bagian ini mencatat bentuk HTTP yang benar-benar dihasilkan controller/service pada `main` setelah PR #137 di-merge. Bentuk ini lebih spesifik daripada ringkasan tabel endpoint di atas. Jangan mengasumsikan semua endpoint Media memakai envelope `data/meta`: controller Media saat ini mengembalikan hasil service secara langsung, sedangkan controller CMS Page dan Team Directory membungkus resource dengan `{ data, meta }`. Frontend wajib mengikuti bentuk aktual berikut; penyatuan envelope, bila diperlukan, merupakan perubahan runtime terpisah dan tidak boleh diasumsikan.

**Konvensi akses**
- Semua route Admin di bawah memerlukan session autentikasi dan permission yang disebutkan pada tabel. Mutasi memakai CSRF guard.
- Respons Admin memakai `Cache-Control: no-store`; preview media binary memakai `Cache-Control: private, no-store` dan `X-Content-Type-Options: nosniff`.
- Header `Idempotency-Key` wajib pada create upload intent, rescan, make-public, create TeamMemberProfile, reorder TeamMemberProfile, dan create CMS Page. Header dikirim sebagai `Idempotency-Key` (HTTP header case-insensitive). Batas 200 karakter dan masa simpan record 24 jam adalah aturan yang diverifikasi untuk Media Runtime; jangan mengasumsikan durasi penyimpanan yang sama pada command domain lain tanpa memeriksa implementasinya.
- Publish/unpublish TeamMemberProfile dan CMS Page serta archive TeamMemberProfile memerlukan fresh TOTP step-up dalam jendela 300 detik. Make-public juga memerlukan fresh TOTP step-up 300 detik.
- Timestamp dikirim sebagai ISO 8601; UUID memakai format UUID. Frontend harus menangani HTTP error berdasarkan status dan membaca domain `code` bila disediakan; jangan mengandalkan teks pesan untuk branching.

**CMS Media Library**

| Method & path | Request aktual | Wire response aktual |
|---|---|---|
| GET `/admin/cms/media?page=&pageSize=&scanStatus=&visibility=` | Semua query opsional; default page=1, pageSize=50; pageSize maksimum 100 | `{ page, pageSize, total, items: MediaAssetMetadata[] }` |
| GET `/admin/cms/media/{mediaAssetId}` | UUID pada path | Satu `MediaAssetMetadata` |
| POST `/admin/cms/media/upload-intents` | Header `Idempotency-Key`; JSON: `{ originalFilename, mimeType, sizeBytes, checksumSha256 }` | `{ mediaAssetId, uploadIntentId, uploadTarget: { method: 'PUT' | 'POST', url, headers, expiresAt }, uploadExpiresAt, replayed }` |
| POST `/admin/cms/media/{mediaAssetId}/complete` | UUID pada path; body kosong | `{ mediaAssetId, uploadStatus: "UPLOADED", scanStatus, replayed }` |
| POST `/admin/cms/media/{mediaAssetId}/rescan` | Header `Idempotency-Key`; JSON: `{ reason }` | `{ mediaAssetId, scanStatus: "PENDING_SCAN", replayed, alreadyQueued }` |
| POST `/admin/cms/media/{mediaAssetId}/make-public` | Header `Idempotency-Key`; JSON: `{ reason, expectedUpdatedAt }` | `{ mediaAssetId, visibility: "PUBLIC", updatedAt, replayed, alreadyPublic }` |

`MediaAssetMetadata` adalah allowlist: `{ mediaAssetId, originalFilename, mimeType, sizeBytes, purpose, visibility, scanStatus, publicDeliveryBlocked, deleted, createdAt, updatedAt }`. Nilai purpose untuk route ini selalu `CMS_CONTENT`; tidak ada storage key, object version, bucket, provider credential, atau private storage URL di response. `sizeBytes` adalah integer. List memakai `total` (bukan `totalItems`) dan `items` (bukan `data`); detail dan command juga tidak dibungkus `data/meta` pada implementasi saat ini.

Validasi upload aktual: filename 1–255 karakter dan tidak boleh berisi slash/backslash/control character; MIME hanya `image/jpeg` atau `image/png`; ukuran 1–10 MiB; checksum SHA-256 64 digit hexadecimal. Server menetapkan purpose `CMS_CONTENT`, visibility awal `PRIVATE`, storage key quarantine, dan expiry intent 15 menit. `uploadTarget.method`, `uploadTarget.url`, `uploadTarget.headers`, dan `uploadTarget.expiresAt` adalah capability upload singkat dari adapter. Method wajib PUT atau POST. Pada adapter filesystem lokal, target menunjuk endpoint raw-upload backend bertanda tangan; pada adapter provider, target dapat menunjuk origin storage provider. Browser mengirim raw file bytes ke URL tersebut dengan method dan headers persis yang diberikan, `credentials: 'omit'`, serta redirect error. Jangan mengirim byte file ke endpoint JSON NestJS, session cookie, atau CSRF token ke endpoint capability. Transfer bukan multipart/form-data. Jangan menyimpan URL/headers capability setelah expiry atau menggunakannya sebagai URL gambar publik.

Alur upload dan asosiasi Team Directory:
1. Buat upload intent dengan `Idempotency-Key`; upload raw file bytes langsung ke `uploadTarget.url` memakai `uploadTarget.method` dan `uploadTarget.headers` persis dari response, tanpa session/CSRF credentials.
2. Panggil `POST .../{mediaAssetId}/complete`. Server memverifikasi objek, ukuran, MIME, checksum, dan mem-pin object version; respons tetap `PENDING_SCAN` sampai worker tepercaya menyelesaikan scan dan variant processing.
3. Tunggu sampai Media Library menunjukkan `scanStatus: "CLEAN"`. Jangan mengasumsikan complete berarti file sudah siap dipublikasikan.
4. Simpan asosiasi pada draft TeamMemberProfile melalui `PUT /admin/team-members/{profileId}/draft`. Asset harus `CMS_CONTENT` dan CLEAN; asset PRIVATE boleh terpasang pada draft.
5. Setelah asosiasi owner tersimpan dan safe variants tersedia, pemegang `cms.media.manage` dapat memanggil make-public dengan reason, `expectedUpdatedAt` terbaru dari metadata, idempotency key, dan fresh TOTP. Make-public tidak menghasilkan URL delivery.
6. Publish revision TeamMemberProfile dengan `expectedRevisionId`. Publish mensyaratkan seluruh media CLEAN + PUBLIC + tidak diblokir dan varian aman cocok dengan object version/checksum yang dipin.

Rescan hanya menerima asset yang masih `PENDING_SCAN` dan memiliki pinned object version; bukan tombol untuk mengulang scan pada CLEAN/REJECTED/QUARANTINED. Make-public memerlukan safe variant `PUBLIC_THUMBNAIL` dan `PUBLIC_DISPLAY` yang cocok dengan object version/checksum saat ini, serta minimal satu association owner CMS. PUBLIC tidak berarti file otomatis tampil di publik: owner revision tetap harus published/ACTIVE dan delivery gate tetap lolos.

**Team Directory Admin/Public**

Base path Admin: `/admin/team-members`; base path publik: `/public/team-members`. Response Admin/Public Team Directory menggunakan envelope `{ data, meta: { requestId } }`; collection menggunakan `{ data: [...], meta: { page, pageSize, totalItems, totalPages, requestId } }`.

| Method & path | Permission | Request aktual | Catatan |
|---|---|---|---|
| GET `/admin/team-members` | `cms.team_member.read` | Query `page,pageSize,category,status,search` | Default page=1, pageSize=50; maksimum 100 |
| GET `/admin/team-members/{profileId}` | `cms.team_member.read` | UUID path | Detail aggregate, seluruh revision dan media association |
| POST `/admin/team-members` | `cms.team_member.create` | Idempotency-Key; `{ slug, categoryCode, contentSnapshot }` | Membuat profil + revision DRAFT |
| PUT `/admin/team-members/{profileId}/draft` | `cms.team_member.update` | `{ expectedRevisionId, contentSnapshot, mediaAssociations }` | `expectedRevisionId: null` untuk membuat draft pertama jika belum ada draft; UUID untuk mengganti draft aktif. Field wajib hadir; mediaAssociations wajib berupa array (boleh kosong) |
| POST `/admin/team-members/{profileId}/preview` | `cms.team_member.preview` | `{ revisionId }` | Preview metadata; bukan public/shareable URL |
| GET `/admin/team-members/{profileId}/preview-media/{mediaAssetId}?revisionId={revisionId}` | `cms.team_member.preview` | UUID profile, asset, dan revision | Binary stream dari safe display variant; session-bound |
| POST `/admin/team-members/{profileId}/publish` | `cms.team_member.publish` | `{ expectedRevisionId }` | CSRF + fresh TOTP |
| POST `/admin/team-members/{profileId}/unpublish` | `cms.team_member.publish` | `{ expectedPublishedRevisionId }` | CSRF + fresh TOTP |
| POST `/admin/team-members/{profileId}/archive` | `cms.team_member.archive` | `{ expectedVersion, reason }` | CSRF + fresh TOTP; archive terminal |
| PUT `/admin/team-members/order` | `cms.team_member.reorder` | Idempotency-Key; `{ orderedProfileIds, expectedVersions }` | CSRF; optimistic version per profile |
| GET `/public/team-members?page=&pageSize=&category=` | Public | Query opsional | Hanya ACTIVE + published |
| GET `/public/team-members/{slug}` | Public | Slug | Published detail + safe public media refs + CTA bila kontak resmi tersedia |

`contentSnapshot` aktual menerima `displayName` (wajib), `roleLabel?`, `biography?`, `experienceLabel?`, `experienceStartYear?`, `tripCount?`, `ratingValue?`, `reviewCount?`, `specialties[]`, dan `credentials[]`. Credential memiliki `name` wajib serta `issuer?`, `year?`, dan `displayNote?`. Kategori yang diterima: `GUIDE`, `ASSISTANT`, `PORTER`, `DOCUMENTER`, `ADMIN`. Media association menerima `mediaAssetId`, `usageRole` (`PORTRAIT` atau `GALLERY_IMAGE`), `sortOrder`, `altText?`, dan `caption?`; maksimum 21 association dan maksimum satu PORTRAIT divalidasi service. Update draft membuat revision baru dan mengganti draft sebelumnya; tidak mengedit revision lama.

**CMS Page TEAM_DIRECTORY**

Base path Admin: `/admin/cms/pages`; public path: `/public/pages/{slug}`. Runtime pada `main` mendukung seluruh template tetap `HOME`, `ABOUT`, `CONTACT`, `POLICY`, dan `TEAM_DIRECTORY` melalui `CmsTemplateRegistry`. Dukungan template Page ini tidak berarti SiteConfiguration, navigasi, FAQ, atau Gallery sudah memiliki runtime endpoint.

| Method & path | Permission | Request aktual | Catatan |
|---|---|---|---|
| GET `/admin/cms/pages` | `cms.page.read` | Tidak menerima query filter saat ini | `data` berisi daftar Page TEAM_DIRECTORY |
| GET `/admin/cms/pages/{pageId}` | `cms.page.read` | UUID path | `data` berisi pointer + draft/published snapshot |
| POST `/admin/cms/pages` | `cms.page.create` | Idempotency-Key; `{ slug, templateKey: "TEAM_DIRECTORY", contentSnapshot }` | CSRF; create idempotent |
| PUT `/admin/cms/pages/{pageId}/draft` | `cms.page.update` | `{ expectedRevisionId, contentSnapshot }` | CSRF; expected pointer harus current draft, atau published pointer bila membuat draft baru |
| POST `/admin/cms/pages/{pageId}/preview` | `cms.page.preview` | `{ revisionId }` | Preview draft |
| POST `/admin/cms/pages/{pageId}/rename-slug` | `cms.page.update` | `{ newSlug, expectedRevisionId }` | CSRF; membuat/perataan redirect lama secara atomik |
| POST `/admin/cms/pages/{pageId}/publish` | `cms.page.publish` | `{ expectedRevisionId }` | CSRF + fresh TOTP |
| POST `/admin/cms/pages/{pageId}/unpublish` | `cms.page.publish` | `{ expectedPublishedRevisionId }` | CSRF + fresh TOTP |
| GET `/public/pages/{slug}` | Public | Slug | Published snapshot; slug lama memberi HTTP 308 ke path slug baru |

Page create/update memakai `contentSnapshot` tervalidasi registry, bukan layout bebas. Untuk `TEAM_DIRECTORY`, field konten yang didukung adalah `title` (wajib), `intro?`, dan `teamSummary?` (nilai editorial: `totalMembers`, `totalTrips`, `averageRating`). Foto profil dan daftar anggota tetap dimiliki aggregate TeamMemberProfile; tidak dikirim sebagai Page media association.

**Batas kontrak yang belum tersedia**
- SiteConfiguration Admin/Public, pengeditan sumber navigasi/FAQ, dan Gallery belum memiliki runtime endpoint pada `main`. Sebaliknya, CMS Page termasuk asosiasi media per revision, Team Directory, serta subset Media Library CMS/Catalog sudah memiliki controller/service pada `main`.
- Public delivery untuk Team Directory memakai safe media reference yang dihasilkan backend; frontend tidak menyusun URL dari mediaAssetId/storage key.
- Status scan/variant berubah asynchronous. Frontend perlu menampilkan state menunggu/pending/rejected dan menyediakan refresh metadata; tidak ada endpoint polling khusus yang ditambahkan untuk pekerjaan ini.
- Kontrak wire ini mendokumentasikan API yang tersedia pada `main`; keberadaan runtime backend tidak menyatakan UI frontend, provider staging, konfigurasi deployment, atau kesiapan produksi telah selesai.

Visibility is never accepted in upload-intent payloads. The server assigns initial PRIVATE visibility; purpose and visibility are never client-controlled. An authorized CMS media manager may explicitly promote a CLEAN CMS_CONTENT asset through `POST /admin/cms/media/{mediaAssetId}/make-public`. The command requires `cms.media.manage`, fresh TOTP step-up, reason, `expectedUpdatedAt`, and Idempotency-Key; it locks the asset, validates at least one CMS owner association, sets visibility PUBLIC, clears `public_delivery_blocked_at`, advances `updated_at`, and writes AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` atomically. It cannot set scan_status or purpose. Visibility is asset-wide: the manager action applies to all valid same-purpose associations of that asset in the installation; public delivery is still evaluated independently for each published revision/usage role. PUBLIC alone does not create a delivery URL. A generic visibility field is not added to upload requests.

#### 3.1.1 Endpoint media Catalog

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/media` | `catalog.product.media.read` | Query: `scanStatus`, `visibility`, pagination | Metadata list including `updatedAt` | Always scoped to CATALOG_CONTENT; no CMS/payment/refund/finance metadata |
| POST `/admin/catalog/media/upload-intents` | `catalog.product.media.upload` | `originalFilename`, `mimeType`, `sizeBytes`, `checksumSha256` | `mediaAssetId`, `uploadIntentId`, upload target, `uploadExpiresAt` | Server assigns CATALOG_CONTENT and visibility under Catalog owner policy; purpose/visibility are not client inputs |
| POST `/admin/catalog/media/{mediaAssetId}/complete` | `catalog.product.media.upload` | — (binary upload has completed at the short-lived target) | Safe metadata + scan state | Server verifies object; scanner alone sets CLEAN |
| POST `/admin/catalog/media/{mediaAssetId}/rescan` | `catalog.product.media.manage` | `reason`, `Idempotency-Key` | Scan job reference and `alreadyQueued` | Requeues only `PENDING_SCAN` with pinned object version; does not reset terminal scan outcomes; avoids duplicate active scan jobs; AuditEvent + Outbox atomik |
| POST `/admin/catalog/media/{mediaAssetId}/make-public` | `catalog.product.media.manage` + fresh step-up | `reason`, `expectedUpdatedAt`, `Idempotency-Key` | Visibility PUBLIC; clear delivery-revocation latch; updatedAt | Requires CATALOG_CONTENT + CLEAN + at least one Catalog owner association; asset-level approval applies to all valid same-purpose associations; AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` atomik; public delivery still requires published TravelProductRevision association |
| GET `/admin/catalog/media/{mediaAssetId}` | `catalog.product.media.read` | — | Safe metadata, scan state, and `updatedAt` | Binary access separately authorized |

Asosiasi media produk Catalog menggunakan `catalog.product.media.manage` (atau use case product-update yang sudah ada dengan pemeriksaan resource yang sama) dan hanya menerima CATALOG_CONTENT. Permission media CMS tidak boleh digunakan.

Bentuk target upload (presigned URL, multipart, atau proxy upload) disediakan oleh storage adapter yang dipilih. Provider storage belum dipilih; kontrak API tidak boleh mengunci header atau nama bucket khusus provider.

#### 3.1.2 Alur asosiasi media Profil Tim

- Admin membuat upload intent melalui `/admin/cms/media/upload-intents`; server menetapkan purpose `CMS_CONTENT`. Client tidak dapat mengirim atau mengganti purpose.
- Setelah upload selesai, `/complete` hanya memverifikasi object, ukuran, checksum, dan MIME lalu mempertahankan status `PENDING_SCAN`; hanya scanner terautentikasi yang dapat mengubahnya menjadi `CLEAN`, `REJECTED`, atau `QUARANTINED`.
- `PUT /admin/team-members/{id}/draft` menerima asosiasi revision media (`mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption`). Lookup asset wajib dilakukan pada database instalasi aktif; asset yang tidak ditemukan, berasal dari purpose selain `CMS_CONTENT`, atau tidak memenuhi batas resource ditolak. Tidak ada endpoint attach yang menerima `storageKey` atau URL dari client.
- Asosiasi ke revision hanya menerima asset `CLEAN`; `PENDING_SCAN`, `REJECTED`, dan `QUARANTINED` ditolak sejak attach. Asset `PRIVATE` boleh tetap berada pada draft, tetapi publish memvalidasi ulang seluruh asosiasi secara atomik dan menolak jika ada asset yang tidak `PUBLIC`, memiliki `public_delivery_blocked_at` terisi, bukan `CMS_CONTENT`, atau tidak valid untuk role/revision. Status yang berubah saat publish harus ditangani dengan validasi di dalam transaksi/lock yang sesuai.
- `PORTRAIT` maksimal satu per revision; `GALLERY_IMAGE` dapat berulang dan diurutkan. `altText`/`caption` adalah teks konten yang disanitasi dan tidak boleh memuat HTML aktif.
- Melepas asosiasi pada draft tidak menghapus asset. Penghapusan object yatim mengikuti lifecycle/retention SG-008; endpoint Team tidak boleh menghapus binary secara langsung.

##### 3.1.2.1 Cache dan invalidasi Team Directory

- Public directory cache key mencakup filter, pagination, dan `directoryVersion`/generation yang berubah pada setiap reorder serta perubahan keanggotaan ACTIVE/PUBLISHED.
- Public detail cache key mencakup `TeamMemberProfile.publishedRevisionId` dan ID `SiteConfigurationRevision` published yang memasok nomor WhatsApp CTA. Cache CTA harus diinvalidasi ketika SiteConfiguration published berubah, termasuk saat nomor kontak dihapus.
- Publish/unpublish/archive/reorder menulis OutboxMessage dalam transaksi perubahan aggregate yang sama; consumer memproses setelah commit dan menginvalidasi direktori serta detail terkait secara idempoten. `cms.content.published.v1` untuk SiteConfiguration juga menginvalidasi detail Team Directory karena CTA berubah.
- Public response boleh menggunakan ETag yang terikat pada revision/generation tersebut; CDN/browser TTL ditetapkan deployment policy dan tidak boleh mempertahankan data setelah invalidasi. Unpublish/archive harus menghasilkan 404 setelah invalidasi, bukan konten cache lama.
- Preview Admin tidak pernah memakai public cache dan wajib mengirim `Cache-Control: no-store`.

### 3.2 Invariant publikasi media

- `MediaAsset.visibility`: PUBLIC, PRIVATE, RESTRICTED.
- `MediaAsset.scan_status`: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED.
- Publikasi/pengiriman publik mensyaratkan CMS_CONTENT untuk revision Page/SiteConfiguration/TeamMemberProfile atau CATALOG_CONTENT untuk revision TravelProduct, serta status CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` + asosiasi ke revision yang sedang dipublikasikan.
- Schema purpose dan database guard SG-008 telah digabung melalui PR #46. Runtime listing/upload Media CMS/Catalog telah tersedia pada `main` setelah PR #137 di-merge. Sebelum production, tetap wajib menyelesaikan preflight pada database instalasi berisi data serta memverifikasi konfigurasi storage, scanner/variant adapter, dan persistensi object storage.
- `storage_key` is opaque and never exposed as a public URL.
- CLEAN + PUBLIC saja tidak cukup: media juga harus terasosiasi dengan revision Page/SiteConfiguration/TeamMemberProfile/TravelProduct yang sedang dipublikasikan dan usage role yang diizinkan. Untuk TeamMemberProfile, aggregate harus ACTIVE dan published pointer harus menunjuk revision pemilik media.
- DRAFT preview never returns public delivery URLs. PRIVATE/RESTRICTED assets and payment/refund/expense evidence never have public delivery.
- Revision media associations retain `usageRole`, `sortOrder`, `altText`, and `caption`.
- Bukti pembayaran, bukti payout Refund, bukti biaya, dan Restricted Evidence tidak pernah masuk ke daftar media publik CMS/Catalog, proses attach, atau delivery publik. Query media CMS selalu memakai CMS_CONTENT; query media Catalog selalu memakai CATALOG_CONTENT.
- Melepas asosiasi media tidak menghapus object yang masih dirujuk revision historis atau transaksi.

### 3.3 Gallery endpoints

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/cms/galleries` | `cms.gallery.read` | Pagination/status filters | Gallery albums and item summaries | Admin source records |
| POST `/admin/cms/galleries` | `cms.gallery.manage` | `slug`, `title`, `description?` | Gallery album | Application assigns initial draft state; slug unique; no arbitrary public binary URL |
| PUT `/admin/cms/galleries/{albumId}/items` | `cms.gallery.manage` | Item berurutan dengan `mediaAssetId`, `sortOrder`, `caption?` | Daftar item galeri tervalidasi | Gallery item hanya record sumber CMS; media CMS_CONTENT dapat disalin ke Page/SiteConfiguration revisions. If the same binary is needed by a TravelProduct, Catalog must create a separate CATALOG_CONTENT asset copy before attaching it to a product revision. |

Persistence Gallery saat ini menggunakan record sumber GalleryAlbum/GalleryItem; belum tersedia pemilik revision immutable yang berdiri sendiri. Karena itu, output galeri publik harus ditanamkan/dirujuk melalui snapshot Page, SiteConfiguration, atau TravelProduct yang telah dipublikasikan. Tidak ada endpoint publikasi galeri tersendiri maupun endpoint publik yang membaca tabel sumber `/gallery` secara langsung.

## 4. Katalog Destinasi dan TravelProduct

### 4.1 Destinasi dan ExperienceCategory

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/destinations` | `catalog.destination.read` | Query: `status`, `search`, pagination | Destination list | Admin can view inactive |
| POST `/admin/catalog/destinations` | `catalog.destination.manage` | `slug`, `name`, `description?`, `region?` | Destination | Slug unique |
| PUT `/admin/catalog/destinations/{destinationId}` | `catalog.destination.manage` | Mutable fields + expected update timestamp/version | Destination | Referenced record is archived, not hard-deleted |
| GET `/admin/catalog/experience-categories` | `catalog.experience_category.read` | — | Category list | Participation type is separate dimension |
| POST `/admin/catalog/experience-categories` | `catalog.experience_category.manage` | `slug`, `name`, `description?` | Category | Slug unique |
| PUT `/admin/catalog/experience-categories/{categoryId}` | `catalog.experience_category.manage` | Mutable fields | Category | Archive/deactivate if referenced |

One Day Trip adalah satu-satunya nama resmi untuk format pengalaman perjalanan satu hari. Open Trip/Private Trip merupakan model partisipasi dan tidak boleh dikodekan sebagai kategori pengalaman.

### 4.2 Endpoint revisi TravelProduct

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products` | `catalog.product.read` | Query: `participationType`, `status`, `search`, pagination | Product summaries and revision pointers | Draft/public status explicit |
| POST `/admin/catalog/travel-products` | `catalog.product.create` | `slug`, `participationType`, `contentSnapshot` | Product + initial draft revision | No publication by creation |
| GET `/admin/catalog/travel-products/{productId}` | `catalog.product.read` | — | Product identity, relations and revision metadata | Draft access Admin-only |
| PUT `/admin/catalog/travel-products/{productId}/draft` | `catalog.product.update` | `expectedRevisionId`, `contentSnapshot` | New draft revision | Optimistic concurrency |
| POST `/admin/catalog/travel-products/{productId}/preview` | `catalog.product.read` | `revisionId` | Preview of that revision | No public cache |
| POST `/admin/catalog/travel-products/{productId}/publish` | `catalog.product.publish` | `expectedRevisionId` | Published revision | Validates all relations/media and immutable snapshot |
| POST `/admin/catalog/travel-products/{productId}/unpublish` | `catalog.product.publish` | `reason` | Status UNPUBLISHED | Last published revision retained |

TravelProduct menyimpan identitas/routing stabil serta pointer current_draft_revision_id/published_revision_id. Snapshot revision merupakan sumber kebenaran untuk tampilan publik. Halaman detail produk dimiliki Catalog dan tidak boleh diduplikasi sebagai row CMS Page. TravelProductRevision.content_snapshot wajib memuat schemaVersion dan templateVersion. Isinya merupakan presentasi produk tervalidasi yang diperlukan public renderer: judul/nama dan deskripsi produk, referensi destinasi/pengalaman, fasilitas, persyaratan, safety notice, definisi/inclusions paket, Meeting Point yang memenuhi syarat beserta konfigurasi harga, variasi itinerary, dan referensi media publik. Registry field yang tepat diberi versi melalui `contentSnapshot.schemaVersion`; perubahan memerlukan keputusan kompatibilitas/migration dan pembaruan schema OpenAPI.

Snapshot tidak boleh memuat data privat peserta, bukti Payment, data Finance, catatan staf, atau Restricted Evidence. Revision yang telah dipublikasikan bersifat immutable.

### 4.3 Pengelolaan relasi produk

Record sumber berikut dikelola melalui endpoint Admin yang dibatasi pada produk terkait dan disalin ke snapshot TravelProductRevision berikutnya saat publish:

| Resource | Endpoint | Permission | Fields |
|---|---|---|---|
| Destinations | PUT `/admin/catalog/travel-products/{id}/destinations` | `catalog.product.update` | `destinationIds[]` |
| Experience categories | PUT `/admin/catalog/travel-products/{id}/experience-categories` | `catalog.product.update` | `experienceCategoryIds[]` |
| Facilities | PUT `/admin/catalog/travel-products/{id}/facilities` | `catalog.product.update` | `name`, `description?`, `isIncluded`, `sortOrder` |
| Requirements | PUT `/admin/catalog/travel-products/{id}/requirements` | `catalog.product.update` | `title`, `description?`, `isMandatory`, `sortOrder` |
| Safety notices | PUT `/admin/catalog/travel-products/{id}/safety-notices` | `catalog.product.update` | `title`, `content`, `severity`, `sortOrder` |
| Product media | PUT `/admin/catalog/travel-products/{id}/media` | `catalog.product.media.manage` | `mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption` |

Setiap media asset yang dirujuk harus berasal dari instalasi yang sama dan memiliki purpose CATALOG_CONTENT. Penggunaan publik juga mensyaratkan CLEAN/PUBLIC dan asosiasi ke TravelProductRevision yang dipublikasikan. Relasi divalidasi terhadap pemilik produk dan tidak dapat dipasang lintas produk tanpa permission eksplisit.

### 4.4 Endpoint Catalog publik

| Metode & path | Respons | Aturan |
|---|---|---|
| GET `/public/destinations` | Published destination summaries | Public only |
| GET `/public/destinations/{slug}` | Published destination and related published products | No draft relations |
| GET `/public/travel-products` | Kartu produk yang dipublikasikan, participation type, label pengalaman, harga mulai yang aman jika dikonfigurasi | Hanya revision terpublikasi dan package yang dapat dipesan |
| GET `/public/travel-products/{slug}` | Complete published product snapshot: description, facilities, requirements, safety, packages, inclusions, media, itinerary | Never join mutable editing records for response |

## 5. Pricing: paket, inclusions, Meeting Point, dan add-on

### 5.1 Endpoint paket

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/pricing/packages` | `pricing.package.read` | Query: `travelProductId`, `isActive`, `isPublic` | Package summaries | Admin can inspect archived/inactive |
| POST `/admin/pricing/packages` | `pricing.package.manage` | `travelProductId`, `code` A/B/C, `name`, `description?`, `terms?`, `pricingMode`, `pricingUnit`, `minParticipants`, `maxParticipants?`, `baseAmount`, `currency`, `isPublic`, `validFrom`, `validUntil?` | Package | Maximum three slots; unique code per product |
| PUT `/admin/pricing/packages/{packageId}` | `pricing.package.manage` | Mutable package fields | Updated package source record | Existing Booking snapshots unchanged |
| POST `/admin/pricing/packages/{packageId}/deactivate` | `pricing.package.manage` | `reason` | Inactive package | Referenced package is not physically deleted |

A/B/C hanya merupakan identifier slot tetap. Kode tersebut tidak berarti termurah/menengah/premium. Paket yang belum digunakan, nonaktif, atau belum dipublikasikan disembunyikan dari pemesanan publik dan ditolak untuk Booking baru.

### 5.2 Inclusions paket

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| PUT `/admin/pricing/packages/{packageId}/inclusions` | `pricing.package.manage` | Ordered `items[]`: `title`, `description?`, `isActive`, `sortOrder` | Package inclusions |

Inclusion berarti sudah termasuk dalam harga paket. Tambahan opsional merupakan AddOn, bukan inclusion. Snapshot Booking membekukan daftar inclusion saat pembelian.

### 5.3 Kelayakan dan harga Meeting Point

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/meeting-points` | `pricing.meeting_point.read` | Query: `isActive`, search | Meeting Point master list |
| POST `/admin/meeting-points` | `pricing.meeting_point.manage` | `code`, `name`, `description?`, `address`, `latitude?`, `longitude?`, `mapUrl?`, `meetingInstructions?` | Meeting Point |
| PUT `/admin/meeting-points/{id}` | `pricing.meeting_point.manage` | Mutable fields | Meeting Point |
| PUT `/admin/pricing/packages/{packageId}/meeting-points` | `pricing.package.manage` | `items[]`: `meetingPointId`, `fullPriceOverride?`, `currency` | Package Meeting Point eligibility and price overrides |

Rules:
- Row pada `PackageMeetingPointPrice` wajib tersedia agar Meeting Point memenuhi syarat untuk suatu paket.
- `fullPriceOverride` dipetakan ke `package_meeting_point_prices.amount`; jika NULL, gunakan `price_packages.base_amount`. Nilai ini menggantikan harga penuh, bukan biaya tambahan.
- Mata uang harus sama dengan mata uang paket.
- `DepartureMeetingPoint.price_adjustment` merupakan penyesuaian terpisah pada tingkat jadwal. Tanda nilai dan dasar penerapannya secara bisnis (per peserta atau per Booking) tetap menjadi keputusan NUN. Sampai keputusan tersebut dinyatakan secara eksplisit, quote calculator tidak boleh menafsirkan nilai non-nol secara diam-diam.
- Booking Open Trip hanya dapat memilih Meeting Point yang dipetakan ke Departure tersebut. Private Trip menggunakan snapshot Meeting Point dari Offer yang diterima dan tidak membuat pemetaan package publik palsu.

### 5.4 Endpoint add-on

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/pricing/add-ons` | `pricing.add_on.read` | Query: `isActive`, search | AddOn list | Service supplements only |
| POST `/admin/pricing/add-ons` | `pricing.add_on.manage` | `code`, `name`, `description?`, `pricingUnit`, `baseAmount`, `currency` | AddOn | No merchandise/equipment rental |
| PUT `/admin/pricing/add-ons/{id}` | `pricing.add_on.manage` | Mutable fields | AddOn | Historical BookingAddOn snapshot unchanged |
| PUT `/admin/catalog/travel-products/{productId}/add-ons` | `catalog.product.update` | `items[]`: `addOnId`, `priceOverride?`, `isAvailable`, `minQuantity`, `maxQuantity?` | ProductAddOn mapping | Validate quantity bounds and currency |

## 6. Endpoint itinerary

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.read` | Query: `packageId`, `isActive` | Itinerary variants | Scoped to product |
| POST `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.manage` | `packageId`, `title`, `summary?`, `durationDays`, `days[]` | Variant with day/item tree | Package must belong to product |
| PUT `/admin/catalog/itineraries/{variantId}` | `catalog.itinerary.manage` | `expectedUpdatedAt`, title/summary/duration/days/items | Updated variant | Existing Booking snapshots unchanged |
| POST `/admin/catalog/itineraries/{variantId}/deactivate` | `catalog.itinerary.manage` | `reason` | Inactive variant | Cannot remove referenced historical variant |
| PUT `/admin/scheduling/departures/{departureId}/meeting-points` | `scheduling.departure.meeting_point.manage` | `items[]`: `meetingPointId`, `itineraryVariantId?`, `priceAdjustment`, `currency` | Departure Meeting Point mapping | Open Trip only; product/package/Meeting Point/itinerary compatibility validated |

Varian itinerary dibatasi pada satu TravelProduct dan satu PricePackage. Mapping Departure memilih varian yang berlaku untuk Meeting Point. Booking mengambil itinerary dari Departure + Meeting Point; pelanggan tidak memilih itinerary secara bebas. Itinerary khusus Private Trip tetap berada pada snapshot Offer/Booking.

## 7. Endpoint Scheduling dan ketersediaan

| Metode & path | Permission | Permintaan | Respons | Notes |
|---|---|---|---|---|
| GET `/admin/scheduling/departures` | `scheduling.departure.read` | Query: product, package, date range, status | Departure summaries | Admin |
| POST `/admin/scheduling/departures` | `scheduling.departure.create` | `travelProductId`, `pricePackageId?`, `startsAt`, `endsAt`, `bookingOpensAt`, `bookingClosesAt`, `capacityUnit`, `capacityTotal` | Departure | Public Open Trip normally requires package; Private Trip special Departure is created by Offer conversion |
| GET `/admin/scheduling/departures/{id}` | `scheduling.departure.read` | — | Departure, mappings, allocation summary | No unnecessary PII |
| PUT `/admin/scheduling/departures/{id}` | `scheduling.departure.update` | `expectedUpdatedAt`, mutable schedule/status/capacity fields | Departure | Reject unsafe capacity reduction while allocations exist |
| POST `/admin/scheduling/departures/{id}/cancel` | `scheduling.departure.cancel` + fresh MFA step-up | `Idempotency-Key`, `expectedUpdatedAt`, `reasonCategory`, `reason` | DepartureCancellationEvent OPEN + one resolution PENDING per Booking with CapacityAllocation ACTIVE; affected count | NUN cancellation before execution starts; atomic affected-booking snapshot; not customer cancellation |
| GET `/admin/scheduling/departure-cancellation-events/{eventId}` | `scheduling.departure.read` | — | Event status and affected Booking resolution summaries | No participant PII beyond Admin scope |
| POST `/admin/scheduling/departure-cancellation-resolutions/{resolutionId}/decision` | `scheduling.departure.cancel` + fresh MFA step-up | `Idempotency-Key`, `expectedUpdatedAt`, `customerChoice` (`FULL_REFUND` or `RESCHEDULE`), `targetDepartureId?`, `reason` | Resolution PROCESSING for payout-backed FULL_REFUND; COMPLETED for successful RESCHEDULE or no-cash outcome | Booker choice is received offline and recorded by Admin; no public/customer endpoint. FULL_REFUND calculates 100% recognized paid-share and payout runs asynchronously; RESCHEDULE requires compatible available target and no additional charge; if target unavailable request returns 409 and resolution remains PENDING; no client-supplied refund amount |
| GET `/public/departures` | Public | Query: `travelProductId`, `from`, `to`, `packageId?` | Bookable departures, available Meeting Points, indicative capacity | Availability is indicative; booking revalidates atomically |
| GET `/public/departures/{departureId}` | Public | — | Safe schedule and available options | No participant/Booking details |

Pembatalan oleh operator berbeda dari pembatalan yang diminta pelanggan. Event creation membuat satu resolution PENDING per Booking dengan allocation ACTIVE; endpoint decision hanya mengisi pilihan pada resolution tersebut, bukan membuat resolution baru. Booker menyampaikan pilihan melalui kanal NUN dan Admin berwenang mencatatnya; tidak ada customer account, OTP, portal, atau public resolution endpoint. FULL_REFUND membuat satu Refund untuk setiap peserta dengan paid-share refundable sebesar 100% recognized paid-share; satu Refund dapat mengacu pada beberapa transaksi sumber (DP dan BALANCE) yang memiliki alokasi untuk peserta yang sama. RESCHEDULE memindahkan Booking tanpa biaya tambahan dan mempertahankan snapshot harga awal, hanya jika belum pernah memakai satu kali reschedule. Status peserta CANCELLED/FORFEITED tidak direaktivasi. Endpoint tidak menerima nominal refund hasil kalkulasi client atau melewati persyaratan bukti payout Payment.

Allowlist kapasitas mengikuti kontrak status/lifecycle: Open Trip menggunakan PARTICIPANT; Private Trip menggunakan GROUP. Endpoint publik tidak pernah mengekspos baris alokasi internal atau identitas peserta.

## 8. Penambahan katalog permission

Kode berikut memperluas katalog permission dasar. Migration additive PR #137 yang telah merged ke `main` mendaftarkan `cms.team_member.*`, `cms.media.*`, dan `catalog.product.media.*`; permission lain pada daftar berikut tetap harus didaftarkan sebelum endpoint terkait diimplementasikan:

- CMS: `cms.team_member.read`, `cms.team_member.preview`, `cms.team_member.create`, `cms.team_member.update`, `cms.team_member.publish`, `cms.team_member.archive`, `cms.team_member.reorder`, `cms.site_configuration.read`, `cms.site_configuration.manage`, `cms.navigation.read`, `cms.navigation.manage`, `cms.faq.read`, `cms.faq.manage`, `cms.gallery.read`, `cms.gallery.manage`, `cms.media.manage`.
- Catalog: `catalog.experience_category.read`, `catalog.experience_category.manage`, `catalog.itinerary.read`, `catalog.itinerary.manage`, `catalog.product.media.read`, `catalog.product.media.upload`, `catalog.product.media.manage`.
- Pricing: `pricing.meeting_point.read`, `pricing.meeting_point.manage`, `pricing.add_on.read`, `pricing.add_on.manage`.
- Scheduling: `scheduling.departure.meeting_point.manage`, `scheduling.departure.cancel`.

Ini adalah kapabilitas permission, bukan nama role. Pemetaan role NUN tetap menjadi konfigurasi instalasi yang terpisah.

## 9. Kesalahan kontrak API

| Kode kesalahan | HTTP | Kondisi | Acceptance test |
|---|---:|---|---|
| `IDEMPOTENCY_CONFLICT` | 409 | Idempotency-Key sama pada scope operasi/resource yang sama tetapi canonical payload berbeda | BKG-OPEN-011; BKG-PRIVATE-REQUEST-010; CMS-REV-002 |
| `REVISION_CONFLICT` | 409 | expectedRevisionId/expectedUpdatedAt tidak lagi current | CMS-REV-001; CMS-REV-002; CAT-PUBLISH-004; CAT-ITINERARY-003; SCH-DEPARTURE-005 |
| `INVALID_TEMPLATE` | 422 | templateKey tidak terdaftar | CMS-TPL-001 |
| `INVALID_CONTENT_SCHEMA` | 422 | contentSnapshot memiliki field/component/schemaVersion yang tidak didukung | CMS-TPL-002; CMS-TPL-003 |
| `MEDIA_NOT_PUBLISHABLE` | 422 | referenced media bukan CLEAN/PUBLIC | CMS-PUB-002; CAT-PUBLISH-006 |
| `RESOURCE_ALREADY_REFERENCED` | 409 | Reserved: tidak ada route CMS/Catalog/Pricing/Scheduling V1 saat ini yang melakukan hard-delete atau operasi yang mengeluarkan kode ini; jangan emit sebelum route + acceptance test didefinisikan | Reserved; no active V1 test |
| `PACKAGE_SLOT_LIMIT` | 409 | lebih dari tiga slot A/B/C atau slot code duplikat per TravelProduct | PRICE-CALC-001 |
| `PACKAGE_NOT_BOOKABLE` | 422 | package inactive, unpublished, atau di luar validity window | PRICE-CALC-002 |
| `MEETING_POINT_NOT_ALLOWED` | 422 | Meeting Point tidak eligible untuk package/Departure | PRICE-CALC-005; SCH-DEPARTURE-008 |
| `ITINERARY_INCOMPATIBLE` | 422 | itinerary variant tidak cocok dengan product/package/Meeting Point mapping | CAT-ITINERARY-005; SCH-DEPARTURE-008 |
| `CURRENCY_MISMATCH` | 422 | package, override, adjustment, atau add-on currency mismatch | PRICE-CALC-006; PRICE-CALC-008; SCH-DEPARTURE-008 |
| `PRICE_CONFIGURATION_INCOMPLETE` | 422 | required pricing basis belum ditentukan atau invalid | PRICE-CALC-007; SCH-DEPARTURE-008 |
| `DEPARTURE_NOT_BOOKABLE` | 409 | Departure status atau booking window tidak lagi mengizinkan Booking | SCH-DEPARTURE-010; SCH-AVAILABILITY-005 |
| `RESCHEDULE_LIMIT_REACHED` | 409 | Booking telah menggunakan satu kali pemindahan Departure yang diizinkan | SCH-RESCHEDULE-005 |
| `RESCHEDULE_TARGET_INCOMPATIBLE` | 422 | target Departure tidak kompatibel dengan Booking/Meeting Point snapshot | SCH-RESCHEDULE-008 |
| `DEPARTURE_EXECUTION_ALREADY_STARTED` | 409 | TripExecution sudah IN_PROGRESS; pre-trip cancellation ditolak, gunakan abort flow | SCH-CANCEL-014; OPS-EXEC-005 |
| `CANCELLATION_RESOLUTION_NOT_PENDING` | 409 | Resolution sudah diproses atau terminal | SCH-CANCEL-018 |
| `CANCELLATION_RESOLUTION_STALE` | 409 | expectedUpdatedAt tidak cocok; refresh resolution sebelum retry | SCH-CANCEL-018 |
| `RESOLUTION_TARGET_UNAVAILABLE` | 409 | Target tidak memiliki kapasitas; transaksi rollback dan resolution tetap PENDING | SCH-CANCEL-010; SCH-CANCEL-018 |
| `CAPACITY_UNAVAILABLE` | 409 | atomic allocation cannot be made | SCH-RESCHEDULE-002; SCH-DEPARTURE-010; SCH-CANCEL-018 |

## 10. Daftar periksa kelengkapan kontrak

Sebelum implementasi CMS/Catalog/Scheduling dinyatakan Siap:

- [x] Template registry dan validasi schema versi untuk seluruh template Page V1 tersedia pada `main`.
- [ ] TravelProduct content snapshot field registry is versioned and mapped to public renderer.
- [ ] SiteConfiguration snapshot covers header/footer, navigation, FAQ and global SEO.
- [ ] Article remains excluded from V1; no public Article endpoint.
- [x] Migration schema MediaAsset.purpose dan purpose mismatch guard SG-008 sudah digabung (PR #46); runtime masih menunggu preflight target serta verifikasi provider/scanner.
- [x] Kontrak upload Media, allowlist MIME, batas ukuran, dan integrasi scan/variant telah tersedia pada runtime `main`; verifikasi adapter dan konfigurasi deployment tetap menjadi gerbang operasional.
- [x] Static Page template registry dan version envelope dimiliki kode; template halaman produk tetap dimiliki Catalog.
- [x] Media delivery mewajibkan CLEAN + PUBLIC + asosiasi revision terbit; `storage_key` tidak pernah dikirim melalui API publik.
- [ ] Package A/B/C and package inclusion semantics match the V1 decisions.
- Penyesuaian harga Meeting Point default adalah nol. Jika NUN kelak menetapkan biaya tambahan untuk Meeting Point tertentu, Admin mengonfigurasikan nominal pada data Meeting Point; mekanisme harus menyimpan nilai snapshot pada Booking. Tidak ada keputusan harga tambahan yang diasumsikan untuk V1.
- [ ] Itinerary/Meeting Point/Departure compatibility rules are represented in request validation and tests.
- [ ] Public endpoints only query immutable published snapshots.
- [ ] OpenAPI request/response/error schemas and integration tests match these tables.

Public CMS response DTO projections untuk Site, Page, Media, dan Team sudah ditetapkan pada §2.6; item checklist ini tetap terbuka untuk seluruh Admin/Catalog/Pricing/Scheduling DTO, machine-readable OpenAPI, dan integration-test evidence.
- [x] Permission catalog entries `cms.team_member.*`, `cms.media.*`, dan `catalog.product.media.*` telah didaftarkan melalui migration PR #137 yang sekarang sudah merged ke `main`.
- [ ] Verifikasi `role_permissions` untuk Owner/Admin pada deployment seed. Permission catalog migration tidak otomatis memberi akses kepada role; repository branch ini belum membuktikan mapping role instalasi NUN.
- [ ] Negative authorization tests untuk seluruh CMS/Catalog permission dan resource scope. Test controller/HTTP integration pada `main` telah mencakup pemeriksaan permission dan CSRF untuk CMS Page, Team Directory, serta CMS Media; Team Directory juga menguji penolakan `cms.team_member.read` untuk preview. Cakupan menyeluruh seluruh permission, resource scope, Catalog/Pricing/Scheduling, dan browser E2E masih perlu dilengkapi.


#### 3.1.3 MediaAsset deletion-reservation and tombstone gate

All CMS/Catalog media operations that complete upload, attach media to a draft/revision, publish a revision, promote visibility, or resolve public delivery must recheck `storage_delete_reserved_at`, `storage_delete_started_at`, and `storage_deleted_at` under the MediaAsset row lock after the owning aggregate/revision and (for upload) MediaAssetUploadIntent locks. Any non-null field rejects new attachment, publication, MakeMediaPublic, and public delivery. Upload completion also rejects these fields before AUTHORIZED → UPLOADED. No API or scanner path may clear them. MakeMediaPublic clears only `public_delivery_blocked_at`; the deletion latch is independent and irreversible.

CMS/Catalog list/detail expose safe metadata only. A reserved/DELETING/tombstoned asset cannot be attached or published and is not publicly delivered, even if scan status is CLEAN and visibility PUBLIC. Draft historical references remain immutable; cleanup must not delete an asset still referenced by a current or historical revision. The same gate applies to TeamMemberProfile, Gallery, Page, SiteConfiguration, and TravelProduct media association/publish paths.
