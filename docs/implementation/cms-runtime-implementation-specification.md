# Spesifikasi Implementasi Runtime CMS V1

> Status: blueprint implementasi CMS V1. Pada `main` setelah PR #137 di-merge sudah tersedia CMS Page runtime untuk lima template tetap, Team Directory Admin/Public, serta API Media Library CMS/Catalog di atas MediaModule. Ini bukan bukti bahwa SiteConfiguration, navigasi, FAQ, atau Gallery management API sudah tersedia. Preview Team Directory kini memiliki endpoint binary safe-variant yang session-bound dan no-store; verifikasi adapter provider/staging, UI, serta E2E penuh masih menjadi pekerjaan lanjutan.

## 1. Tujuan dan keputusan arsitektur

CMS V1 adalah structured content management untuk website operator perjalanan. CMS menyediakan form, validasi, revisioning, preview, publication, media workflow, dan public read projection. CMS **bukan page builder**.

- Layout, komponen, urutan section, dan desain halaman ditentukan oleh template frontend/backend yang dikontrol ZiroCraft.
- Admin mengisi field yang diizinkan, mengaktifkan/nonaktifkan konten, dan mengurutkan item berulang yang memang didefinisikan sebagai list (misalnya item navigasi atau galeri).
- Admin tidak dapat membuat komponen baru, memindahkan section, mengubah layout bebas, memasukkan arbitrary HTML/CSS/JS, atau membuat halaman drag-and-drop.
- Setiap klien memiliki deployment/database terpisah. SiteConfiguration code PRIMARY adalah singleton per deployment, bukan shared multi-tenant site registry.
- Public website hanya membaca published snapshots. Draft, preview, PII, bukti pembayaran, file private/restricted, dan internal notes tidak pernah keluar melalui public CMS API.

### 1.1 Batas CMS Page vs Catalog TravelProduct

| Halaman publik | Aggregate owner | Template | Dibuat melalui |
|---|---|---|---|
| Home, About, Contact, policy/static page | Page / PageRevision (CMS) | Fixed CMS page template | CMS CreatePageDraft |
| Detail Open Trip / Private Trip / travel product | TravelProduct / TravelProductRevision (Catalog) | Fixed travel-product template | Catalog CreateTravelProduct |
| Header, footer, navigation, FAQ global, SEO default | SiteConfiguration / SiteConfigurationRevision (CMS) | Fixed site configuration schema | CMS UpdateSiteConfigurationDraft |

Tombol + untuk membuat konten statis membuat Page. Tombol + untuk membuat halaman Open Trip harus membuat TravelProduct melalui Catalog. UI boleh menyediakan shortcut yang terasa seperti satu content workspace, tetapi backend tidak boleh membuat Page kedua untuk produk perjalanan. Satu detail trip = satu TravelProduct owner, satu public product route, satu sumber revision.

CMS tidak boleh menulis TravelProduct, TravelProductRevision, package, inclusion, Meeting Point, itinerary, atau pricing tables. CMS dapat menggunakan Catalog public-read interface untuk menampilkan pilihan produk pada homepage, tetapi tidak mengambil alih ownership Catalog.

## 2. Model konten dan schema contract

### 2.1 Model Prisma yang sudah tersedia

| Model | Tanggung jawab |
|---|---|
| Page | Identitas/routing static page: slug, template key, status, draft/published revision pointers |
| PageRevision | Content snapshot dan revision lifecycle |
| SiteConfiguration | Singleton konfigurasi global website dan revision pointers |
| SiteConfigurationRevision | Snapshot header/footer, navigation, FAQ, global SEO/default metadata |
| PageRevisionMedia | Media associations milik satu Page revision |
| SiteConfigurationRevisionMedia | Media associations milik satu SiteConfiguration revision |
| FaqItem | Mutable source/editing record; bukan public source langsung |
| NavigationMenu, NavigationItem | Mutable source/editing records; bukan public source langsung |
| GalleryAlbum, GalleryItem | Source/editing records; tidak punya standalone immutable publication owner |
| MediaAsset | Media-owned file metadata, opaque storage key, immutable server-assigned purpose, visibility, scan state, object-version and delivery/deletion lifecycle; CMS consumes it through Media application ports; SG-008 purpose schema is merged via PR #46 |
| TravelProduct, TravelProductRevision | Catalog-owned product identity dan content snapshot |
| TravelProductRevisionMedia | Media associations milik satu product revision |
| ProductMedia | Mutable Catalog editing relation; bukan public source langsung |

Tidak ada PageSection table. Struktur section/field static page berada dalam PageRevision.content_snapshot JSON yang tervalidasi oleh fixed template registry. Jangan menambahkan section table atau page builder tanpa keputusan arsitektur baru.

### 2.2 Content snapshot envelope

Page.template_key adalah template key canonical. PageRevision.content_snapshot wajib memakai envelope berversi dengan bentuk konseptual:

- schemaVersion: versi envelope JSON.
- templateVersion: versi template renderer.
- content: field terstruktur yang didefinisikan template.
- mediaSlots: usage-role/slot key, bukan storage URL atau storage_key.
- seo: title, description, canonicalPath, robots, dan field SEO allowlist.

Contoh content object:

    {
      "schemaVersion": 1,
      "templateVersion": 1,
      "content": {
        "hero": {
          "title": "string",
          "subtitle": "string",
          "body": "restricted-rich-text"
        },
        "sections": {
          "story": { "heading": "string", "body": "restricted-rich-text" },
          "highlights": [
            { "title": "string", "description": "string" }
          ]
        }
      },
      "mediaSlots": {
        "heroImage": "HERO",
        "gallery": "GALLERY_IMAGE"
      },
      "seo": {
        "title": "string",
        "description": "string",
        "canonicalPath": "/about",
        "robots": "index,follow"
      }
    }

Ketentuan:
- Page.template_key menentukan template family dan harus allowlisted.
- mediaSlots hanya menyimpan role/slot names. Asset ID dan metadata media disimpan di PageRevisionMedia, SiteConfigurationRevisionMedia, atau TravelProductRevisionMedia; association table adalah canonical binary reference.
- SEO canonicalPath harus berasal dari route owner, bukan arbitrary external URL.
- JSON tidak boleh memuat arbitrary script, CSS, iframe, embed, event handler, atau raw executable HTML.
- Setiap template memiliki schema khusus, field required, max lengths, list bounds, dan media-role allowlist.

### 2.3 Template Registry

CmsTemplateRegistry adalah code-owned registry, bukan tabel yang dapat diedit Admin.

Registry mendefinisikan:
- templateKey, templateVersion, schemaVersion;
- DTO/schema validator;
- required/optional fields, type, max length, sanitization rules;
- fixed section keys dan urutan render;
- repeatable list definitions, maximum item count, dan apakah sorting diizinkan;
- allowed media roles dan visibility requirement;
- SEO fields;
- preview renderer/public renderer mapping.

V1 static template keys ditetapkan dalam source code: HOME, ABOUT, CONTACT, POLICY, dan TEAM_DIRECTORY. TEAM_DIRECTORY adalah template tetap untuk heading/intro/teamSummary editorial; profile cards diisi dari public TeamMemberProfile query terpisah, bukan ID profil dalam PageRevision.content_snapshot. Tidak ada template editor di Admin.

Schema TEAM_DIRECTORY V1: `content.title` adalah string wajib; `content.intro` adalah string opsional; `content.teamSummary` opsional berisi `totalMembers` (integer non-negatif), `totalTrips` (integer non-negatif), dan `averageRating` (number 0–5). Nilai statistik editorial, tidak dihitung dari transaksi. Template renderer mengisi fixed profile-list slot dari `GET /public/team-members`; PageRevision tidak menyimpan profile IDs.

TravelProduct detail menggunakan Catalog-owned travel-product template registry. CMS tidak mendefinisikan ulang template produk.

### 2.4 Version compatibility

- Published revision lama tetap dirender dengan templateVersion yang tersimpan di snapshot.
- Runtime mempertahankan renderer untuk setiap versi yang masih direferensikan published revision.
- Perubahan template yang mengubah bentuk data menghasilkan versi baru dan draft revision baru; tidak boleh mengubah interpretasi published snapshot diam-diam.
- Template version lama baru boleh dipensiunkan setelah semua owner terkait dimigrasikan dan compatibility test lulus.
- Template/schema registry tidak boleh mengambil field name atau renderer dari user-provided JSON.

### 2.5 Profil Tim dan Pemandu

CMS juga memiliki aggregate terstruktur TeamMemberProfile untuk direktori publik tim/pemandu. Aggregate ini memiliki TeamMemberProfileRevision dan TeamMemberProfileRevisionMedia tersendiri; bukan Page generic, bukan CrewProfile operasional, dan bukan User/Role Identity. Schema, service, serta endpoint Admin/Public TeamMemberProfile telah tersedia pada `main` setelah PR #137 di-merge. Runtime CMS Page untuk template `TEAM_DIRECTORY` kini tersedia secara backend additive pada branch PR #137: validasi fixed template, create/update draft, preview revision, publish/unpublish, audit, Outbox, serta public read projection. Runtime Page V1 pada branch PR #137 kini mengaktifkan seluruh template tetap HOME, ABOUT, CONTACT, POLICY, dan TEAM_DIRECTORY melalui registry code-owned. HOME memakai hero wajib, story opsional, dan highlights opsional (maksimal 8); ABOUT memakai hero dan story wajib serta highlights opsional; CONTACT memakai title dan intro opsional; POLICY memakai title, intro opsional, serta 1–30 section berurutan; TEAM_DIRECTORY mempertahankan title, intro opsional, dan teamSummary editorial. Semua field memiliki allowlist, batas panjang, dan penolakan markup. Kanal kontak resmi tidak diduplikasi di CONTACT Page karena owner datanya adalah SiteConfiguration. Page media slots menggunakan allowlist HERO, SECTION_IMAGE, GALLERY_IMAGE, dan OG_IMAGE. Asset, urutan, alt text, serta caption disimpan pada PageRevisionMedia. Snapshot hanya menyimpan nama slot dan role; update draft membuat asosiasi pada revision baru dan mempertahankan asosiasi revision sumber bila field mediaAssociations tidak dikirim. Publish memvalidasi seluruh asset CMS_CONTENT, CLEAN, PUBLIC, latch delivery kosong, pinned object version, dan safe variants yang sesuai. Public projection menyelesaikan URL melalui MediaDeliveryService. Rename slug kini menggunakan SlugRedirect secara atomik, termasuk redirect permanen dan perataan redirect lama. PageRevisionMedia tidak digunakan untuk template TEAM_DIRECTORY karena gambar kartu profil dimiliki TeamMemberProfile. AuthService pada branch ini menahan seluruh effective permission untuk role OWNER ketika MFA TOTP belum aktif; endpoint enrollment/verifikasi tetap tersedia, dan permission baru muncul pada full session setelah TOTP diverifikasi. First Owner deployment bootstrap command telah diimplementasikan pada branch PR #137, tetapi belum tersedia pada `main` sebelum merge; eksekusi production tetap deployment procedure satu kali. UI Admin/public, assignment role melalui provisioning nyata, dan E2E/provider staging tetap menjadi acceptance lanjutan. Heading/intro/teamSummary tetap menjadi tanggung jawab PageRevision dan tidak boleh dipindahkan ke TeamMemberProfile. Kontak WhatsApp diambil dari SiteConfiguration kontak resmi. CTA hanya membuka WhatsApp dan tidak memulai Booking/PrivateTripRequest.

## 3. Revision lifecycle dan transaction boundaries

### 3.0 TeamMemberProfile lifecycle (backend tersedia pada `main`)

TeamMemberProfile tidak memakai enum status Page. Aggregate memakai `ACTIVE`, `INACTIVE`, `ARCHIVED`; revision memakai `DRAFT`, `PUBLISHED`, `SUPERSEDED`, `DISCARDED`. Publish draft memvalidasi expected draft pointer, seluruh field dan media, lalu mengaktifkan aggregate serta mengganti pointer secara atomik. Re-activate INACTIVE dapat menunjuk kembali published revision yang sama dengan expected pointer; unpublish mengubah aggregate menjadi INACTIVE dan mempertahankan published pointer; ARCHIVED terminal V1. Public query hanya membaca aggregate ACTIVE + pointer published yang konsisten.

Preview memakai revision ID eksplisit, permission `cms.team_member.preview`, owner/revision scope, session valid, dan `Cache-Control: no-store`. Permission `cms.team_member.read` tidak memberikan preview secara implisit.

TeamMemberProfileRevisionMedia menerima hanya asset CMS_CONTENT dari database instalasi yang sama dan berstatus CLEAN saat attach. PRIVATE boleh terkait draft; sebelum publish, owner media manager harus menyetujui MakeMediaPublic. Public delivery memerlukan CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`, owner ACTIVE, published pointer yang menunjuk revision pemilik media, dan role yang valid.



### 3.1 Page lifecycle

Owner status: DRAFT, PUBLISHED, UNPUBLISHED.  
Revision status: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.

Aturan:
- Page baru membuat satu Page dan satu PageRevision(DRAFT) dalam satu transaksi.
- Hanya satu revision DRAFT aktif per Page (partial unique index sudah menjadi schema contract).
- current_draft_revision_id dan published_revision_id harus menunjuk revision milik Page yang sama.
- Owner PUBLISHED/UNPUBLISHED harus mempertahankan published_revision_id.
- Owner DRAFT belum memiliki published pointer.
- Published/SUPERSEDED revision immutable.
- Edit published page membuat draft revision baru dengan snapshot awal hasil copy dari published revision; tidak menulis ulang published revision.
- Update draft menggunakan expectedRevisionId/optimistic concurrency. Save membuat revision draft baru dan menandai draft lama DISCARDED atau SUPERSEDED; partial unique memastikan hanya satu draft aktif.
- Preview membaca revision ID eksplisit, memerlukan permission, mengirim Cache-Control: no-store, dan tidak memakai public cache.
- Unpublish mengubah owner status ke UNPUBLISHED, mempertahankan published_revision_id dan revision history. Public endpoint tidak mengirim konten owner UNPUBLISHED.
- Re-publish memerlukan draft revision baru atau explicit publish operation yang lolos expected-revision check.

### 3.2 PublishPageRevision transaction

1. Lock Page owner (FOR UPDATE).
2. Validasi expectedRevisionId sama dengan current_draft_revision_id.
3. Lock draft revision dan validasi owner ID, state DRAFT, schema version, template version, required fields, slug, SEO, dan media associations.
4. Lock seluruh MediaAsset yang direferensikan dalam urutan ID stabil, lalu validasi CMS_CONTENT + CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` dan association scope/usage role. Asset PRIVATE/blocked harus lebih dahulu melalui `POST /admin/cms/media/{mediaAssetId}/make-public`; command tersebut memerlukan cms.media.manage + fresh step-up + reason + expectedUpdatedAt + Idempotency-Key, mengunci asset, dan mengaudit promosi/clear latch. Lock ini disinkronkan dengan transaksi scanner agar publish tidak lolos berdasarkan scan state usang.
5. Ubah revision published sebelumnya dari PUBLISHED menjadi SUPERSEDED.
6. Ubah draft revision menjadi PUBLISHED dan set published_at.
7. Set published_revision_id ke revision baru, kosongkan current_draft_revision_id, dan set Page menjadi PUBLISHED.
8. Insert AuditEvent dan OutboxMessage `cms.content.published.v1` dalam transaksi yang sama.
9. Commit. Cache invalidation, search/index refresh, dan public projection berjalan setelah commit melalui Outbox.

#### 3.2.1 PublishTeamMemberProfileRevision transaction (backend tersedia pada `main`)

1. Lock TeamMemberProfile aggregate (FOR UPDATE); validasi scope instalasi dan expectedRevisionId terhadap current draft pointer.
2. Lock draft revision dan validasi owner ID, state DRAFT, schema/field allowlist, slug, kategori, statistik editorial, kredensial, serta batas media association.
3. Lock semua MediaAsset yang dirujuk dalam urutan ID stabil. Validasi database instalasi yang sama, purpose CMS_CONTENT, scan CLEAN, visibility PUBLIC, `public_delivery_blocked_at IS NULL`, usageRole allowlist, maksimal satu PORTRAIT, dan association benar-benar milik revision tersebut. Asset PRIVATE/blocked harus lebih dahulu disetujui melalui MakeMediaPublic; re-activation memakai endpoint yang sama dengan expectedPublishedRevisionId dan tetap mengaudit.
4. Ubah revision published sebelumnya menjadi SUPERSEDED; promosikan draft menjadi PUBLISHED; set published pointer ke revision baru, kosongkan draft pointer, dan ubah aggregate menjadi ACTIVE.
5. Insert AuditEvent dan OutboxMessage cms.team_member.published.v1 dalam transaksi yang sama; kegagalan salah satunya me-rollback seluruh perubahan.
6. Untuk re-activate, lock aggregate dan published revision yang ditunjuk; validasi expectedPublishedRevisionId sama dengan pointer saat ini, status INACTIVE, status revision PUBLISHED, dan validasi ulang seluruh media dengan syarat yang sama. Ubah aggregate menjadi ACTIVE dan kirim event lifecycle Team tanpa membuat revision baru.
7. Unpublish mengubah ACTIVE menjadi INACTIVE dengan expectedPublishedRevisionId; mempertahankan published pointer/revision dan mengirim cms.team_member.unpublished.v1 secara atomik dengan AuditEvent.
8. Archive mengubah aggregate menjadi ARCHIVED secara terminal dengan expected version/reason, mempertahankan revision/history, dan mengirim cms.team_member.archived.v1. Reorder mengubah sortOrder aggregate secara idempoten dan mengirim cms.team_member.reordered.v1.
9. Semua consumer Outbox bersifat idempoten. Lookup publik memeriksa status ACTIVE dan published pointer; unpublish/archive tidak boleh bergantung hanya pada cache invalidation untuk menolak akses.

#### 3.2.2 Aturan bersama scan-state race dan cache

Transaksi scanner mengunci MediaAsset yang sama sebelum mengubah scan state dan menulis event Outbox dalam transaksi yang sama. Jika asset dengan visibility PUBLIC atau published revision association berubah menjadi REJECTED atau QUARANTINED, scanner menetapkan `public_delivery_blocked_at` dan memperbarui `updated_at` secara atomik; MediaDeliveryService langsung menolak delivery berdasarkan state sumber/latch dan consumer mem-purge cache/derived variants. CLEAN hasil re-scan tidak menghapus latch; owner harus mengotorisasi ulang melalui MakeMediaPublic setelah policy dan association checks. Kegagalan consumer tidak boleh membuat asset yang tidak CLEAN dapat diakses.


### 3.3 SiteConfiguration publication

SiteConfiguration memiliki code PRIMARY dan satu published snapshot per installation.

- NavigationMenu/NavigationItem dan FaqItem adalah mutable editing records.
- Perubahan source record tidak mengubah public website secara langsung.
- SiteConfigurationRevision.content_snapshot membekukan header/footer, navigation tree, FAQ list, global SEO/default metadata, dan kontak/sosial publik. Allowlist V1: `contact.whatsappNumber` (E.164), `contact.email` (normalized email), `social.instagramUrl` (HTTPS instagram.com/www.instagram.com), dan `social.tiktokUrl` (HTTPS tiktok.com/www.tiktok.com); seluruh field boleh null bila kanal tidak digunakan. Tolak URL dengan credential, port non-default, scheme selain HTTPS, host tidak sesuai, atau redirect URL yang tidak canonical. Nilai hanya berubah melalui draft + publish.
- Publish SiteConfiguration memvalidasi navigation tree (parent dalam menu sama, no cycles, target type allowlist), FAQ content, media roles, global schema, format WhatsApp/email, dan allowlist host sosial. Media pada revision harus sudah CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL`; PRIVATE/blocked asset lebih dahulu melalui MakeMediaPublic dengan `cms.media.manage`.
- Publish mengganti snapshot global secara atomik. Public GET /public/site membaca hanya published_revision_id.
- Draft navigation/FAQ tidak boleh bocor ke public response sebelum SiteConfiguration publish.

#### 3.3.1 Kontak resmi dan tautan sosial

- Kontak publik berasal dari SiteConfigurationRevision published, bukan environment variable yang ditampilkan sebagai konten, profile draft, atau field per anggota tim.
- WhatsApp disimpan E.164; email dinormalisasi; URL Instagram/TikTok hanya HTTPS dan host platform allowlist. Nilai kosong menghasilkan tidak ada link, bukan fallback ke akun pribadi.
- Frontend hanya merender URL kanonis dari `GET /public/site`; jangan menyusun link dari handle mentah atau menerima URL dari query pengunjung.
- Perubahan draft tidak mengubah website sampai publish. Publish memicu `cms.content.published.v1` dan cache invalidation untuk header/footer/contact/social serta CTA Team Directory.

### 3.4 Slug dan routing

- Slug Page adalah routing identity; lowercase normalization dan unique expression index harus ditegakkan.
- Rename slug adalah explicit operation dengan SlugRedirect (old slug → Page owner/current slug) dalam transaksi yang sama.
- Edit content draft tidak boleh otomatis mengubah slug.
- Public lookup pada slug lama mengembalikan redirect sesuai contract; redirect chain/cycle harus ditolak.
- Product slug adalah milik Catalog; CMS tidak membuat redirect product sendiri.

## 4. Media storage adapter dan lifecycle

### 4.1 Ownership

Peta SG-008 setelah PR #137 di-merge pada `main` memiliki sepuluh association/reference paths dan purpose-association trigger keenam untuk TeamMemberProfileRevisionMedia. Jumlah trigger lain mencakup lifecycle/immutability/visibility, financial-claim, dan deferred integrity; jangan menyamakan jumlah trigger dengan jumlah purpose-association guard. Typed claim untuk bukti RETURN_FUNDS PaymentException merupakan perluasan financial-claim validation, bukan purpose-association trigger. Rincian migration/backfill dan permission ada pada [Desain SG-008 V1](./cms-media-purpose-isolation-design.md). Upload CMS hanya menetapkan `CMS_CONTENT`; aset Catalog menggunakan `CATALOG_CONTENT` dan tidak boleh muncul pada Media Library CMS.

MediaAsset menyimpan metadata saja; binary berada pada storage privat yang dikelola MediaModule. `storage_key` opaque, server-generated, unik, dan tidak pernah dikirim sebagai public URL. Purpose classification dan database guards SG-008 sudah merged melalui PR #46. Backend runtime lokal (filesystem persisten, ClamAV, safe variants, public delivery backend, dan cleanup) tersedia pada `main` setelah PR #137 di-merge; preflight database/storage target, verifikasi staging/VPS, dan UI frontend tetap menjadi gerbang sebelum aktivasi.

MediaModule memiliki MediaAsset/MediaAssetUploadIntent metadata, upload-intent lifecycle, pinned object-version verification, scan state/provenance, MediaStoragePort, MediaDeliveryService, dan MakeMediaPublic approval. CMS Media application adapter hanya mengorkestrasi route/permission/resource scope serta CMS revision associations melalui typed Media ports; adapter tidak memiliki MediaAsset/UploadIntent repository, storage key, scan state, atau delivery implementation. Storage provider SDK tidak boleh bocor ke CMS domain/application layer.

### 4.2 Port interface

MediaModule mengimplementasikan adapter provider-neutral berikut; CMS/Catalog/Payment/Refund/Finance mengaksesnya hanya melalui typed application ports:

| Operation | Input | Output | Rule |
|---|---|---|---|
| createUploadIntent | server-generated key, content type, max bytes, expiry | upload target + required headers + expiry + uploadIntentId | Upload ke private quarantine; short-lived |
| verifyUploadedObject | storage key, expected size/checksum/type | verified object metadata | Server-side HEAD/read; client tidak dapat mengklaim upload valid |
| readObjectForScan | storage key | byte stream | Worker-only, restricted credential |
| getDeliveryReference | storage key, allowed variant | opaque delivery reference/URL | CMS_CONTENT for Page/SiteConfiguration/TeamMemberProfile or CATALOG_CONTENT for TravelProduct, plus CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` + attached published revision + allowed usage role; TeamMemberProfile owner ACTIVE + matching published pointer |
| deleteObject | storage key | result | Hanya setelah reference/retention check; outbox/retry |

Nama interface dan provider SDK final ditentukan saat deployment adapter dipilih. API contract tidak boleh mengunci provider-specific headers, bucket name, CDN hostname, atau presigned URL format.

### 4.3 Upload and scan state machine

1. Admin meminta upload intent dengan filename, declared MIME, size, dan checksum; request tidak menerima purpose atau visibility.
2. CMS route meneruskan perintah ter-scope ke MediaModule. MediaModule memvalidasi extension/MIME allowlist, size bound, actor/resource authorization dari context terverifikasi, menetapkan purpose=CMS_CONTENT (server-side; bukan input client), membuat MediaAsset PENDING_SCAN dengan visibility PRIVATE, `public_delivery_blocked_at = NULL`, `updated_at = created_at`, storage key random di quarantine, dan membuat MediaAssetUploadIntent yang terikat pada MediaAsset/purpose.
3. Storage adapter membuat short-lived upload target ke private quarantine.
4. Client upload langsung atau melalui proxy sesuai adapter.
5. Complete memverifikasi object benar-benar ada, size, checksum, dan MIME hasil sniffing; client tidak dapat mengubah scan status.
6. MediaModule scanner worker memindai file dari quarantine. Callback/worker identity harus terautentikasi dan scan-state/provenance ditulis oleh MediaModule.
7. State berubah PENDING_SCAN → CLEAN | REJECTED | QUARANTINED. Error scanner tidak boleh dianggap CLEAN.
8. Asset hanya boleh dilampirkan ke domain owner yang sesuai: CMS_CONTENT untuk CMS (termasuk TeamMemberProfile) dan CATALOG_CONTENT untuk Catalog. Attach TeamMemberProfile menolak asset non-CLEAN; PRIVATE boleh berada di draft. Untuk menjaga revision immutable, perubahan atau detach asosiasi pada draft membuat revision draft pengganti dan tidak mengubah association row revision lama. Publish/public delivery harus CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` dan terkait ke published Page/SiteConfiguration/TeamMemberProfile/TravelProduct revision dengan owner/pointer yang sesuai.

Kontrak upload-intent tidak menerima visibility dari browser; server menetapkan visibility awal PRIVATE dan `public_delivery_blocked_at = NULL`. Owner-authorized transition kini ditetapkan sebagai `POST /admin/cms/media/{mediaAssetId}/make-public` (permission `cms.media.manage`) dan `POST /admin/catalog/media/{mediaAssetId}/make-public` (permission `catalog.product.media.manage`), keduanya memerlukan fresh step-up, reason, expectedUpdatedAt, dan Idempotency-Key. Command hanya menerima asset purpose domain yang benar, CLEAN, dan sudah memiliki owner association; command mempromosikan PRIVATE→PUBLIC, menghapus delivery-revocation latch, memperbarui `updated_at`, dan menulis AuditEvent dan OutboxMessage `media.asset.public_delivery_approved.v1` atomik untuk cache/variant invalidation, serta tidak mengembalikan URL/storage key. Public delivery tetap mensyaratkan published revision association/usage role. Scanner downgrade menetapkan latch dan CLEAN rescan tidak menghapusnya; re-approval eksplisit diperlukan. Jangan menambahkan field visibility pada request upload.
9. Rescan adalah privileged operation melalui CMS route yang memanggil MediaModule; reason dan AuditEvent wajib. Hanya MediaModule yang mengantrekan scan dan mengubah scan state.

visibility dan scan_status adalah dua sumbu berbeda. CLEAN + PRIVATE tetap tidak public; PUBLIC + PENDING_SCAN juga tidak public.

### 4.4 Public/private media policy

- Public delivery memerlukan seluruh kondisi: purpose CMS_CONTENT untuk Page/SiteConfiguration/TeamMemberProfile atau CATALOG_CONTENT untuk TravelProduct, scan CLEAN, visibility PUBLIC, association ke revision yang sedang published, usage role diizinkan template; owner Page/SiteConfiguration/TravelProduct harus PUBLISHED, sedangkan TeamMemberProfile harus ACTIVE dengan published pointer yang menunjuk revision pemilik media.
- CLEAN + PUBLIC + latch NULL tanpa published association tidak boleh menghasilkan public URL.
- Page/TravelProduct/SiteConfiguration DRAFT media tidak masuk public cache.
- PRIVATE dan RESTRICTED tidak memiliki public delivery route.
- Payment proof, refund payout proof, expense attachment, restricted evidence, dan crew/private docs tidak boleh diserialisasi oleh CMS public response atau muncul di CMS media list. RestrictedEvidenceRecord memakai encrypted evidence storage terpisah, bukan MediaAsset. Jika instalasi lain memang mewajibkan dokumen identitas/evidence, Admin/staff hanya dapat mengaksesnya melalui Restricted Evidence search/detail/access API dengan permission `evidence.restricted.search`, `evidence.restricted.metadata.read`, dan `evidence.restricted.file.read` yang terpisah; CMS Media Library bukan alat pencarian dokumen identitas. NUN V1 tidak mengumpulkan foto/scan KTP dan tidak menyediakan pencarian atau akses KTP melalui Restricted Evidence.
- CMS media list/read/attach hanya boleh mengakses purpose CMS_CONTENT. Catalog media list/read/attach hanya boleh mengakses CATALOG_CONTENT melalui permission Catalog tersendiri. PAYMENT_PROOF, REFUND_PROOF, dan EXPENSE_ATTACHMENT harus terisolasi dari CMS/Catalog permissions. OPERATIONAL_PRIVATE tidak menjadi purpose V1 karena belum ada association Operations/Crew di schema. Asset tanpa provenance/relation yang dapat dibuktikan tetap unclassified/blocked; jangan backfill otomatis menjadi CMS_CONTENT, CATALOG_CONTENT, atau purpose lain.
- API tidak pernah mengembalikan storage_key, storage credentials, quarantine URL, scanner internals, atau raw object metadata yang sensitif.
- Public delivery URL dibuat oleh MediaDeliveryService/adapter, bukan disimpan pada content_snapshot.
- Detach media tidak menghapus asset yang direferensikan revision historis/transaction.
- Tidak ada public delete endpoint untuk MediaAsset V1. Orphan cleanup/physical deletion adalah worker retention terpisah yang memeriksa seluruh foreign-key/reference domains.

### 4.5 Media roles

Role allowlist ditentukan template/domain, bukan string bebas:
- Page: HERO, SECTION_IMAGE, GALLERY_IMAGE, OG_IMAGE.
- SiteConfiguration: SITE_LOGO, FOOTER_LOGO, GLOBAL_OG_IMAGE.
- TravelProduct: COVER, GALLERY.
- Gallery source item dapat dipilih untuk Page/Product, tetapi public output tetap harus menjadi association pada revision yang diterbitkan.

alt_text wajib untuk image yang menyampaikan informasi; dekoratif boleh menggunakan empty alt sesuai accessibility contract. caption opsional. sort_order nonnegatif dan hanya mengurutkan item pada list yang sudah didefinisikan template.

## 5. Application module structure

Target NestJS modules:

    media/
      media.module.ts
      media-asset/
        media-asset.repository.ts
        media-intent.application-service.ts
        media-scan.worker.ts
        media-storage.port.ts
        media-delivery.service.ts
        media-publication-approval.port.ts
    cms/
      cms.module.ts
      pages/
        page.controller.ts
        page.application-service.ts
        page.repository.ts
        page.dto.ts
        page-public.controller.ts
      site-configuration/
        site-configuration.controller.ts
        site-configuration.application-service.ts
        site-configuration.repository.ts
      navigation/
        navigation.controller.ts
        navigation.application-service.ts
      faq/
        faq.controller.ts
        faq.application-service.ts
      gallery/
        gallery.controller.ts
        gallery.application-service.ts
      team-members/
        team-member.controller.ts
        team-member.application-service.ts
        team-member.repository.ts
        team-member.dto.ts
      media/
        cms-media.controller.ts
        cms-media.application-service.ts
        cms-media-association.repository.ts
      templates/
        cms-template.registry.ts
        templates/
          home.v1.schema.ts
          about.v1.schema.ts
          contact.v1.schema.ts
          policy.v1.schema.ts
      public-read/
        cms-public-read.service.ts

MediaModule owns MediaAsset/MediaAssetUploadIntent persistence, storage lifecycle, object-version pinning, scanner, delivery, and MakeMediaPublic approval ports. The cms/media adapter owns CMS route/permission orchestration and CMS revision associations only; it must call typed Media application ports and must not contain a MediaAsset repository or storage SDK boundary. CMS owns Page/SiteConfiguration/Gallery/TeamMemberProfile associations and snapshots. Catalog, Payment, Refund, and Finance use the same Media ports under their own resource/permission boundaries.

CatalogModule memiliki TravelProduct dan lifecycle revision produk. CMS boleh menggunakan CatalogPublishedReadPort untuk pemilihan produk/homepage publik; CMS tidak boleh mengimpor repository Catalog atau menulis tabel Catalog. Pemanggilan lintas modul menggunakan application port, bukan penulisan Prisma ke tabel modul lain.

### 5.1 Application service responsibilities

| Service / use case | Owns | Must not do |
|---|---|---|
| CreatePageDraft | Validate template, slug, permission; create Page + initial revision | Create TravelProduct |
| UpdatePageDraft | Validate expected revision, snapshot schema, CMS media associations through Media port; create next draft | Mutate published revision or write MediaAsset lifecycle columns |
| PreviewPageRevision | Authorized draft rendering with no-store | Publish or expose to public |
| PublishPageRevision | Atomic owner/revision/media validation, audit, outbox; call Media port under canonical owner→MediaAsset lock order | Directly invalidate cache before commit or write MediaAsset lifecycle columns |
| UnpublishPage | Owner status transition, audit, outbox | Delete published history |
| UpdateSiteConfigurationDraft | Snapshot navigation/FAQ/header/footer/SEO | Publicly expose mutable source rows |
| PublishSiteConfiguration | Atomic global publication; revalidate MediaAsset through Media port | Partially publish navigation/FAQ or bypass Media lifecycle gate |
| CMSMediaManagement | CMS-scoped list/read/upload-intent/complete/rescan/MakeMediaPublic orchestration; CMS owner associations remain CMS-owned | Own MediaAsset/UploadIntent persistence, storage key, scan state, object version, or storage SDK |
| MediaModule.CreateUploadIntent / CompleteUpload | MediaModule owns intent lifecycle, pinned-version verification, and upload completion; CMS adapter forwards scoped commands and enforces CMS owner scope | Trust client MIME/checksum/scan result or mark CLEAN |
| MediaModule.ProcessMediaScan | MediaModule scanner worker owns authenticated callback, scan state, provenance, and Outbox | Accept unauthenticated callback or be nested under CMS |
| AttachMediaToRevision | CMS owns Page/SiteConfiguration/TeamMemberProfile revision association; Media port validates asset purpose/state/latches | Attach private/restricted evidence to public revision or mutate MediaAsset lifecycle |
| GetPublicPage | Resolve published pointer and projection; Media delivery port resolves eligible media | Read current draft or expose storage identifiers |
| GetPublicSite | Resolve published SiteConfiguration snapshot; Media delivery port resolves eligible media | Read mutable navigation/FAQ source tables |

### 5.2 Repository boundaries

- PageRepository: Page + PageRevision + PageRevisionMedia + SlugRedirect.
- SiteConfigurationRepository: SiteConfiguration + SiteConfigurationRevision + SiteConfigurationRevisionMedia.
- NavigationRepository: NavigationMenu + NavigationItem.
- FaqRepository: FaqItem.
- GalleryRepository: GalleryAlbum + GalleryItem (source records only).
- CmsMediaAssociationRepository: PageRevisionMedia, SiteConfigurationRevisionMedia, TeamMemberProfileRevisionMedia, and CMS owner/reference queries only.
- MediaAssetRepository, MediaIntentService, MediaStoragePort, MediaScanWorker, MediaDeliveryService, and MediaPublicationApprovalPort are owned/provided by MediaModule; CMS must not import their repositories or provider adapters directly. Use typed Media application ports.
- CatalogPublishedReadPort: read-only product projections. No CMS write access to Catalog repository.
- Outbox dan Audit menggunakan application port bersama; CMS tidak menyisipkan data ke tabel tersebut dengan SQL ad-hoc.

## 6. API and authorization contract

Path endpoint pada api-contracts-cms-catalog-scheduling-v1.md tetap menjadi acuan kanonis. Spesifikasi ini menambahkan persyaratan implementasi:

- Setiap route Admin menggunakan SessionAuthGuard + resource permission guard; kepemilikan resource dan revision diperiksa di sisi server.
- cms.page.preview terpisah dari read dan selalu menggunakan no-store.
- cms.page.publish dan cms.site_configuration.manage menggunakan expected revision ID serta step-up sesuai matriks authorization.
- Upload intent, completion, rescan, attach, dan delivery media merupakan operasi terpisah. cms.media.upload tidak memberikan cms.media.manage atau akses ke evidence privat.
- GET publik /public/site dan /public/pages/{slug} tidak memerlukan sesi, tetapi hanya mengembalikan owner dengan status PUBLISHED dan published pointer.
- Route detail produk publik merupakan API publik Catalog, bukan API Page CMS.
- Article dan kategori Article bukan use case publik/Admin CMS V1.

### 6.1 Public response and cache rules

- Include revisionId, templateKey, templateVersion, schemaVersion, and stable slug in public content response.
- TEAM_DIRECTORY content is served through the normal published CMS Page route. Its heading/intro/teamSummary come only from the PageRevision snapshot; the profile collection is fetched separately from `GET /public/team-members`, which returns profile cards and pagination only. Never calculate or silently refresh editorial stats from Booking/Departure/Review.
- Cache key includes owner ID/slug + published revision ID. New publish/unpublish emits an Outbox event for cache invalidation.
- Draft preview never shares public cache; TeamMemberProfile preview uses its dedicated permission and `Cache-Control: no-store`.
- Saat Page/SiteConfiguration UNPUBLISHED atau TeamMemberProfile INACTIVE/ARCHIVED, lookup publik mengembalikan not found (404), bukan konten cache lama; invalidasi cache harus idempoten. Perubahan scan state asset terpublikasi ke REJECTED/QUARANTINED juga menutup delivery dan mem-purge cache/variant terkait.
- Team directory cache key mencakup query/filter/pagination dan directory generation; detail cache key mencakup published profile revision serta published SiteConfigurationRevision untuk CTA. Reorder, profile lifecycle, dan SiteConfiguration publish menginvalidasi cache terkait melalui Outbox.
- Slug redirect mengembalikan permanent redirect sesuai kontrak API dan tidak boleh mengekspos perubahan slug draft.
- PublicSiteResponse/PublicPageResponse/PublicTeamMemberCard/PublicTeamMemberDetail hanya mengeluarkan field allowlist yang ditetapkan API detail §2.6; semua response memakai envelope data/meta standar dan list page/pageSize metadata.
- PublicMediaRef hanya memuat delivery URL/reference + usageRole/altText/caption. Response publik menghapus internal ID yang tidak dibutuhkan frontend, metadata editor, user ID, storage key, object version, provider ID, archive locator, detail scan, dan konteks audit.

## 7. Outbox events and audit

Minimum events:
- cms.content.published.v1
- cms.content.unpublished.v1
- cms.team_member.published.v1
- cms.team_member.unpublished.v1
- cms.team_member.archived.v1
- cms.team_member.reordered.v1
- media.asset.scan_state_changed.v1
- media.asset.public_delivery_approved.v1
- media.asset.orphan_cleanup.requested.v1

Event envelope includes event ID, event type, occurred time, aggregate type/ID, revision ID, schema version, request/correlation ID, and minimal non-PII metadata.

Audit actions:
- page created/updated/previewed/published/unpublished/slug-renamed;
- TeamMemberProfile created/updated/previewed/published/unpublished/archived/reordered;
- site configuration updated/published/unpublished;
- navigation/FAQ/gallery source updated;
- media upload intent created/completed, scan result, rescan, attach/detach, access denied.

Metadata audit tidak boleh memuat byte file, signed URL, credential storage, isi konten privat, atau PII sembarang. Publikasi Outbox di-commit bersama state revision; aksi eksternal cache/index/storage dilakukan setelah commit.

## 8. Test matrix and acceptance criteria

| Test ID | Scenario | Expected result |
|---|---|---|
| CMS-TPL-001 | Unknown template key | Reject; no Page/revision created |
| CMS-TPL-002 | Unknown field or component in snapshot | Reject; no arbitrary layout/content accepted |
| CMS-TPL-003 | Unsupported template/schema version | Reject or explicit migration path; never silently reinterpret |
| CMS-REV-001 | Update with stale expectedRevisionId | 409 conflict; no pointer change |
| CMS-REV-002 | Two concurrent draft saves | Exactly one expected revision wins |
| CMS-REV-003 | Edit after publish | New DRAFT; published snapshot remains unchanged |
| CMS-PUB-001 | Publish wrong revision ID | Reject |
| CMS-PUB-002 | Publish Page/SiteConfiguration with non-CMS_CONTENT, or TravelProduct with non-CATALOG_CONTENT, PENDING_SCAN, or non-PUBLIC media | Reject; transaction rolls back |
| CMS-PUB-003 | Concurrent publish | Exactly one revision becomes PUBLISHED |
| CMS-PUB-004 | Audit/outbox insert failure | Owner/revision pointer update rolls back |
| CMS-PUB-005 | Unpublish | Public 404 after cache invalidation; history retained |
| CMS-SITE-001 | Edit Navigation/FAQ source only | Public /public/site remains unchanged |
| CMS-SITE-002 | Publish SiteConfiguration | Header/footer/navigation/FAQ switch atomically |
| CMS-MEDIA-001 | Upload intent assigns CMS_CONTENT and PRIVATE quarantine; client cannot select purpose/visibility | Purpose and visibility are server-controlled; invalid client claims are ignored/rejected |
| CMS-MEDIA-002 | Completion verifies exact object, MIME, size, checksum, and pinned version | Completion cannot claim CLEAN; asset remains PENDING_SCAN until authenticated scanner decision |
| CMS-MEDIA-003 | Unauthenticated, wrong-workload, replayed, or cross-installation scanner callback | Reject; scan state and provenance remain unchanged |
| CMS-MEDIA-004 | PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or CLEAN + PUBLIC without published revision association | No public delivery URL or binary response |
| CMS-MEDIA-005 | CMS list/read/attach requests Catalog, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, Restricted Evidence, or unclassified assets | Deny/not-found without metadata leakage |
| CMS-MEDIA-006 | Attempt to mutate/detach historical revision media association | Historical association remains immutable; replacement creates a new draft revision |
| CMS-MEDIA-007 | CMS attach/publish/MakeMediaPublic/public delivery races with asset lifecycle reservation/start/tombstone | Recheck purpose, owner/revision, scan/visibility/latch, and all deletion fields under MediaAsset lock; reject any non-null deletion latch |
| CMS-MEDIA-008 | CMS MakeMediaPublic command | Require cms.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CMS_CONTENT and valid CMS owner association; AuditEvent + Outbox commit atomically; never clear deletion latches |
| MEDIA-PUBLIC-001 | Explicit owner approval for PRIVATE→PUBLIC | Only the domain MakeMediaPublic endpoint with exact manager permission, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, and AuditEvent can approve; upload-intent has no visibility input |
| MEDIA-PUBLIC-002 | Purpose, scan-state, and owner-association gate | Only CLEAN CMS_CONTENT/CATALOG_CONTENT with valid owner association may be promoted; financial/restricted/wrong-purpose/orphan assets are denied; PUBLIC without published revision association is not delivered |
| MEDIA-PUBLIC-003 | Atomic MakeMediaPublic promotion | PUBLIC visibility, cleared public_delivery_blocked_at, updated_at, AuditEvent, and media.asset.public_delivery_approved.v1 commit atomically; failure rolls back and identical replay does not duplicate event |
| MEDIA-PUBLIC-004 | Scanner downgrade from CLEAN to REJECTED/QUARANTINED | Set delivery-revocation latch and purge cache atomically; CLEAN rescan does not clear latch; explicit owner re-approval required |
| MEDIA-PUBLIC-005 | Concurrent publish, MakeMediaPublic, and scanner transition | Serialize on MediaAsset lock; no publish or delivery uses stale scan/latch state |
| MEDIA-PUBLIC-006 | CMS vs Catalog approval scope | CMS manager can approve CMS_CONTENT only; Catalog manager CATALOG_CONTENT only; asset-wide approval applies only to valid same-purpose associations; no cross-purpose/evidence exposure |
| CAT-MEDIA-007 | Catalog MakeMediaPublic command | Require catalog.product.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CATALOG_CONTENT and valid Catalog owner association; AuditEvent + Outbox are atomic |
| CAT-MEDIA-008 | Catalog media operations race with deletion reservation/start/tombstone | Attach/publish/MakeMediaPublic/delivery reject reserved, delete-started, or tombstoned assets under row lock; historical revision associations remain immutable |
| CMS-NAV-001 | Parent from another menu or navigation cycle | Reject |
| CMS-SEO-001 | Slug rename | SlugRedirect created atomically; no redirect cycle |
| CMS-PUB-006 | Publish succeeds but cache consumer fails | Publication remains committed; outbox retry repairs cache |
| CMS-PUB-007 | Public Site/Page/Team DTO allowlist | Only documented published fields and safe PublicMediaRef; no PII/private contact, draft, storage key, object version, provider ID, or raw bucket URL |
| CMS-TEAM-021 | TeamMemberProfile preview requires authenticated session, cms.team_member.preview, and owner/revision scope | Deny outside scope; response is `Cache-Control: no-store`; no draft data, public media URL, or public/CDN cache exposure |
| CMS-TEAM-025 | Profile publish/unpublish/archive/reorder and SiteConfiguration contact change invalidate directory/detail caches | Durable Outbox invalidation; retries are idempotent; stale CDN content cannot survive lifecycle/contact changes |
| CMS-TEAM-026 | TEAM_DIRECTORY Page content and TeamMemberProfile list use separate published sources | Published PageRevision supplies title/intro/editorial teamSummary; GET /public/team-members supplies ACTIVE/published cards only; profile changes never mutate Page snapshot or auto-recalculate editorial stats |

Required evidence:
- unit tests for template registry and DTO validation;
- PostgreSQL integration tests for revision pointers, partial unique draft index, publish concurrency, media FK and rollback;
- authorization tests for each permission and resource scope;
- public non-disclosure tests for draft/private/restricted media;
- outbox idempotency and cache invalidation tests.

## 9. Explicit V1 exclusions

- Page builder, arbitrary section/component creation, drag-and-drop layout, custom HTML/CSS/JS.
- CMS Article publication and public article API.
- Standalone media marketplace or direct public bucket browsing.
- Publikasi galeri publik mandiri; galeri harus ditanamkan pada revision Page/SiteConfiguration/TravelProduct yang telah dipublikasikan.
- Direct CMS mutation of Catalog product/pricing/scheduling records.
- Media upload through permanent public bucket before scan.
- Public preview URLs or anonymous draft preview.
- Cross-client shared content database.

## 10. Keputusan baseline runtime dan gerbang deployment tersisa

Baseline NUN V1 telah ditetapkan dan diimplementasikan pada mode lokal di `main` setelah PR #137 di-merge: persistent filesystem privat, ClamAV, JPEG/PNG dengan batas upload 10 MiB dan safe variants, public delivery backend dengan pemeriksaan PostgreSQL per request serta no-store, dan cleanup worker. Provider object storage, scanner gateway, serta CDN hanya diperlukan bila deployment lain secara eksplisit memilih mode provider; bukan prasyarat NUN V1.

Gerbang deployment yang masih harus dibuktikan:
1. Persistent volume filesystem, ownership/permission, kapasitas disk, restart behavior, dan backup/restore bersama PostgreSQL.
2. ClamAV daemon pada jaringan privat, update signature, timeout, dan fail-closed behavior.
3. Reverse proxy/body-size/timeout serta larangan cache pada public media route.
4. Deployment secrets dan database workload identity sesuai provisioning guide.
5. UI frontend dan E2E Admin upload → completion → scan → variants → association → publish → public delivery.
6. Jadwal cleanup, grace period, dan retention/legal basis hanya setelah policy Owner yang sah ditetapkan; jangan mengarang durasi.
7. Provider/CDN mode, bila kelak dipilih, memerlukan adapter dan verifikasi staging tersendiri.

NUN mengisi nilai konten, naskah, gambar, detail paket/produk melalui CMS/Catalog, dan menentukan konten yang dipublikasikan. ZiroCraft memiliki template schema, revision engine, validasi, keamanan media, abstraksi storage, dan konsistensi publikasi.

## 11. Gerbang lanjutan sebelum CMS dinyatakan siap

Bagian ini awalnya ditulis sebagai Definition of Ready sebelum runtime PR pertama. PR #137 kini sudah merged ke `main` dan membawa sebagian backend CMS/Media runtime; keberadaan implementasi tersebut tidak berarti Docs-First global telah ditandatangani atau CMS V1 siap digunakan. Daftar berikut menjadi gerbang untuk perluasan implementasi berikutnya, merge, staging, dan aktivasi deployment:
1. Sebelum membuka scope implementasi bisnis/CMS berikutnya, audit Docs-First seluruh modul yang relevan harus ditutup dan spesifikasi Product/Business, Domain, Database, API, Application/Integration, Security, dan Testing/Acceptance terkait telah disetujui. PR #137 yang sudah berjalan tidak boleh dianggap sebagai pengganti sign-off dokumentasi.
2. Template registry key CMS dan versioning envelope disepakati bersama frontend renderer.
3. Page vs TravelProduct ownership is reflected in Admin navigation and API routing.
4. Migration MediaAsset.purpose SG-008 dan guard purpose-mismatch sudah digabung melalui PR #46. Migration lifecycle MediaAsset, Team Directory, dan backend runtime lokal PR #137 juga sudah berada pada `main`. Sebelum aktivasi pada deployment, jalankan preflight database/storage pada target berisi data dan verifikasi filesystem, ClamAV, reverse proxy, serta public delivery. **Jangan membuat ulang migration; branch implementation belum berarti staging/production siap.**
5. Kontrak storage adapter, alur quarantine/scan, dan kebijakan public delivery ditetapkan pada tingkat interface yang netral terhadap provider.
6. Matriks permission dan data traceability memetakan setiap use case CMS ke owner model, service, endpoint/worker, permission, dan test.
7. PostgreSQL tests are defined for revision pointer, one-draft, publish concurrency, media purpose isolation, and publication gates.
8. No V1 exclusion is reintroduced by an implementation PR.

Setiap PR implementasi CMS wajib memperbarui spesifikasi ini, kontrak API, data traceability, matriks authorization, kontrak integrasi, dan pengujian pada PR yang sama.

## TeamMemberProfile CMS ownership dan Admin lifecycle

<!-- consolidated-sections: docs/implementation/team-guide-profile-specification.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 4. Batas data dan domain

Profil publik anggota tim bukan CrewProfile operasional dan bukan User/Role Identity. Satu orang dapat memiliki profil publik tanpa memiliki akun Admin. Penugasan pada Departure tetap menggunakan CrewProfile dan DepartureCrewRosterEntry sesuai spesifikasi SG-004; data profil publik tidak otomatis menugaskan orang ke suatu Departure.

Untuk menjaga riwayat publikasi dan penggunaan ulang lintas klien, rancangan persistence menggunakan aggregate khusus:
- `TeamMemberProfile`: identitas stabil, slug, kategori, status aktif/arsip, urutan tampilan, dan pointer draft/published revision.
- `TeamMemberProfileRevision`: snapshot immutable dari nama tampilan, jabatan, statistik editorial, spesialisasi, biografi, sertifikasi, serta referensi media.
- Relasi media revision menggunakan pola owner/revision media yang eksplisit dan purpose `CMS_CONTENT`; jangan menyimpan binary pada PostgreSQL.
- Kontak WhatsApp resmi berada pada snapshot `SiteConfigurationRevision` yang sedang dipublikasikan; bukan source/draft SiteConfiguration dan tidak disalin ke setiap profil. Jika belum ada snapshot published atau nomor resmi belum tersedia, API mengembalikan `cta: null`.
- Sumber heading, pengantar, dan statistik editorial Team Directory ditetapkan pada CMS Page template `TEAM_DIRECTORY` di `PageRevision.contentSnapshot`; tidak disimpan pada SiteConfigurationRevision dan tidak memerlukan aggregate/tabel baru. `GET /public/team-members` hanya mengembalikan kartu profil yang ACTIVE/published. Statistik tidak dihitung dari Booking, Departure, atau Review. Struktur field halaman: `content.title: string` wajib; `content.intro: string | null` opsional; `content.teamSummary: { totalMembers?: integer >= 0, totalTrips?: integer >= 0, averageRating?: number 0..5 } | null` opsional. Semua nilai teamSummary adalah editorial dan tidak otomatis berubah ketika profile/Booking berubah.

#### 4.1 Kontrak field dan sumber kebenaran

`TeamMemberProfile` menyimpan identitas dan lifecycle aggregate:
- `id`, `slug`, `categoryCode`, `status`, `sortOrder`, `currentDraftRevisionId`, dan `publishedRevisionId`.
- `categoryCode` hanya menerima `GUIDE`, `ASSISTANT`, `PORTER`, `DOCUMENTER`, atau `ADMIN`; `roleLabel` pada revision adalah label jabatan yang ditulis Admin dan tidak menggantikan kategori.
- `status` hanya `ACTIVE`, `INACTIVE`, atau `ARCHIVED`. Profil baru dimulai `INACTIVE`; publish draft membuatnya `ACTIVE`; unpublish mengubahnya menjadi `INACTIVE` tanpa menghapus published pointer; archive menjadi `ARCHIVED` dan tidak dapat dipulihkan melalui operasi publish biasa.
- `sortOrder` berada pada aggregate, bukan di `contentSnapshot`. Nilainya bilangan bulat non-negatif; urutan kategori tetap mengikuti sortOrder global dan filter kategori hanya menyaring hasil.

`TeamMemberProfileRevision.contentSnapshot` adalah JSON terstruktur dengan allowlist berikut:
- `displayName: string` — wajib, nama yang disetujui untuk publikasi.
- `roleLabel: string | null` — label jabatan/peran untuk tampilan publik.
- `biography: string | null` — teks/format terbatas yang disanitasi; bukan HTML bebas.
- `experienceLabel: string | null` — teks pengalaman editorial, misalnya “18 tahun pengalaman”.
- `experienceStartYear: integer | null` — tahun mulai pengalaman, tidak boleh di masa depan; tidak digunakan untuk mengubah nilai editorial tanpa revisi.
- `tripCount: integer | null` — bilangan non-negatif; null berarti tidak ditampilkan, sedangkan nilai 0 yang secara eksplisit dimasukkan Admin adalah data dan boleh ditampilkan.
- `ratingValue: number | null` dan `reviewCount: integer | null` — pasangan opsional; keduanya null untuk tidak menampilkan rating, atau rating 0–5 dengan reviewCount minimal 1.
- `specialties: string[]` — daftar spesialisasi yang telah disetujui untuk publikasi.
- `credentials: { name: string, issuer?: string, year?: integer, displayNote?: string }[]` — kredensial yang telah diperiksa Admin sebelum publish; bukan hasil verifikasi pihak ketiga oleh Core.

Foto utama dan galeri **tidak** disimpan sebagai field/ID dalam JSON snapshot. Sumber kebenarannya hanya `TeamMemberProfileRevisionMedia`, dengan `usageRole` `PORTRAIT` atau `GALLERY_IMAGE`, `sortOrder`, `altText`, dan `caption`. Maksimal satu PORTRAIT per revision; galeri diurutkan berdasarkan sortOrder. Relasi harus menunjuk MediaAsset yang ditemukan dalam database instalasi yang sama dan memiliki purpose `CMS_CONTENT`; ID dari instalasi lain atau purpose lain ditolak sebagai resource tidak ditemukan/tidak valid tanpa membocorkan keberadaannya. Asosiasi media ke revision hanya boleh dibuat setelah asset berstatus `CLEAN`; `PENDING_SCAN`, `REJECTED`, dan `QUARANTINED` ditolak sejak proses attach. Asset `PRIVATE` boleh tetap menjadi draft tetapi tidak dapat dipublikasikan; publish wajib memvalidasi ulang `CLEAN` + `PUBLIC`. Setiap asosiasi draft harus menyimpan `usageRole`, `sortOrder`, `altText`, dan `caption` yang tervalidasi; maksimal satu `PORTRAIT`. Perubahan atau detach asosiasi media pada draft dilakukan dengan membuat revision draft pengganti yang memuat daftar asosiasi terbaru; revision dan association row lama tidak diubah in-place. Melepas asosiasi tidak menghapus MediaAsset/binary yang masih memiliki referensi historis atau relasi lain yang sah. Media yang belum terasosiasi mengikuti kebijakan orphan cleanup SG-008 dan tidak boleh dihapus langsung oleh endpoint profil.

Seluruh revision bersifat immutable. Penyimpanan draft berikutnya membuat revision baru dan menandai draft sebelumnya `DISCARDED`; tidak mengubah snapshot revision lama. Satu profil maksimal memiliki satu revision `DRAFT`. Publish draft mengubah draft terpilih menjadi `PUBLISHED`, revision published sebelumnya menjadi `SUPERSEDED`, dan memperbarui pointer secara atomik. Jika profil `INACTIVE` masih memiliki published pointer dan tidak ada draft baru, publish dengan `expectedRevisionId` yang sama dengan published pointer mengaktifkan kembali revision tersebut tanpa membuat revision baru. Unpublish hanya mengubah status aggregate ke `INACTIVE`; published revision dan histori tetap tersimpan. Profil `ARCHIVED` tidak dapat diaktifkan kembali pada V1. Endpoint publik wajib memeriksa status aggregate `ACTIVE` serta published pointer, bukan publication_state saja.

Nama tabel/field final, FK, unique constraint, index, migration, dan Prisma model TeamMemberProfile telah berada pada `main` melalui PR #137. Service TeamMemberProfile dan route Admin/Public tersedia, termasuk preview metadata dan streaming media draft. CMS Page runtime untuk template `TEAM_DIRECTORY` juga tersedia untuk create/draft/preview/publish/unpublish/rename-slug dan public read. Yang masih belum tersedia adalah UI Admin/website, verifikasi adapter storage pada staging, role mapping deployment, dan E2E lintas upload–scan–variant–association–publish–public delivery.

### 6. Permission dan audit

Permission target:
- `cms.team_member.read`
- `cms.team_member.preview`
- `cms.team_member.create`
- `cms.team_member.update`
- `cms.team_member.publish`
- `cms.team_member.archive`
- `cms.team_member.reorder`

Permission `cms.team_member.*` telah didaftarkan melalui migration permission catalog PR #137 yang sudah merged ke `main`. Migration tersebut tidak otomatis memberikan permission kepada role apa pun. Pemetaan ke Owner/Admin harus dilakukan melalui role seed deployment yang dikelola terpisah dan diverifikasi sebelum akses produksi diberikan. Preview dipisahkan dari read: permission read tidak otomatis memberi akses preview draft. Mutasi dan publikasi dicatat dalam AuditEvent dengan actor, resource, revision, waktu, dan hasil. Akses media mengikuti permission/media scope CMS; tidak ada akses binary hanya karena pengguna dapat membaca profil.
