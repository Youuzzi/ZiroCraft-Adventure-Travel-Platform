# SiteConfiguration Technical Specification

> **Status: DOKUMEN PENDUKUNG / REKAM TEKNIS HISTORIS — BUKAN DOKUMEN INDUK.**
> Dokumen ini dipertahankan untuk konteks desain dan implementasi SiteConfiguration. Jika ada perbedaan, D1–D10 yang telah disahkan adalah sumber kontrak; `ImplementationProgress.md` adalah satu-satunya sumber status/evidence implementasi terkini. Pernyataan status `main` dan catatan usulan lama di dokumen ini tidak boleh dipakai untuk menyimpulkan kesiapan atau membuka kembali keputusan Owner.

## 1. Tujuan dan batas

SiteConfiguration adalah satu aggregate global per instalasi (`code = PRIMARY`) yang mengendalikan satu publikasi website secara konsisten. Scope V1 hanya:

- Identitas Header dan Footer.
- Header Navigation dan Footer Navigation sebagai dua menu terpisah, datar, tanpa children/submenu.
- Satu Header CTA opsional, terpisah dari menu.
- Footer description, kontak, sosial, optional physical address, dan tiga tautan kebijakan.
- FAQ publik yang berasal dari FAQ source records.
- Global SEO default.
- Snapshot publik immutable yang menjadi satu-satunya sumber data untuk `GET /public/site`.

Tidak termasuk: page builder, arbitrary JSON, Article/blog, gallery publication, frontend responsive implementation, SEO resource-specific Catalog/Destination/Package, atau workflow transaksi.

## 2. Keputusan produk yang sudah disahkan

| Area                       | Keputusan                                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Navigasi                   | Header dan Footer dikelola terpisah; keduanya flat tanpa children.                                                                                                                                                             |
| Header menu awal           | `Beranda`, `Tentang Kami`, `Paket Trip`, `FAQ`, `Kontak`.                                                                                                                                                                      |
| Hak kelola menu            | Owner dapat mengubah label, target, urutan, menambah, menyembunyikan/menonaktifkan, dan menghapus item.                                                                                                                        |
| Target Navigation          | `PAGE`, `URL`, atau `SYSTEM_ROUTE`; PAGE harus published; URL absolut HTTP/HTTPS; SYSTEM_ROUTE hanya key allowlisted, V1 saat ini `TRIP_CATALOG`.                                                                              |
| Header CTA                 | Satu CTA terpisah dan nullable; Owner dapat mengarahkannya ke halaman internal atau URL eksternal. Tidak memulai transaksi.                                                                                                    |
| Footer                     | Identitas dan deskripsi brand, Footer Navigation, kontak, sosial, tiga tautan Privacy/Terms/Refund, serta alamat fisik opsional. Item awal Footer Navigation: Kebijakan Privasi, Syarat & Ketentuan, Kebijakan Refund, Kontak. |
| Kontak                     | WhatsApp E.164 dan email valid. Instagram/TikTok harus HTTPS pada host resmi.                                                                                                                                                  |
| Publikasi                  | Source Navigation/FAQ tidak langsung publik. Draft → preview/validasi → publish menjadi immutable snapshot. Public API hanya membaca published snapshot.                                                                       |
| Target Page tidak tersedia | Halaman draft/unpublished/deleted menghasilkan 404. Item Navigation yang target Page-nya tidak tersedia disembunyikan dari public projection, tetap disimpan di CMS, dan diberi warning Owner.                                 |
| SEO                        | Global metadata menjadi default; metadata resource-specific mengungguli global jika tersedia. Tidak menambah field SEO/OG baru.                                                                                                |
| Provisioning               | Eksplisit satu kali, transaksional, idempotent, dan non-destructive. Tidak berjalan saat API startup. Setelah PRIMARY ada, retry no-op dan tidak menambal item yang dihapus Owner.                                             |

## 3. Batas model dan penyimpanan

Gunakan model yang sudah ada; tidak menambah tabel atau service infrastructure baru:

- `site_configurations`: singleton owner, `code = PRIMARY`, status, draft pointer, published pointer.
- `site_configuration_revisions`: revision immutable dan `content_snapshot`.
- `site_configuration_revision_media`: relasi media binary per revision.
- `navigation_menus` / `navigation_items`: source editing Header/Footer.
- `faq_items`: source editing FAQ.
- `pages` / `page_revisions`: konten halaman internal.
- `media_assets` / variants: media yang telah melalui Media Runtime.

Semua mutasi multi-record dilakukan dalam transaksi PostgreSQL yang sama dengan AuditEvent. Gunakan optimistic concurrency `expectedRevisionId` dan row lock pada SiteConfiguration PRIMARY. Revision number unik per aggregate. Jangan mengubah isi revision lama; setiap save draft membuat revision baru dan memindahkan current-draft pointer secara atomik.

## 4. Usulan fixed snapshot schemaVersion 1

Usulan bentuk `content_snapshot` berikut adalah fixed allowlist, bukan arbitrary JSON. Semua object menolak unknown keys. Field wajib/opsional dan batas panjang menjadi bagian validator code-owned.

```ts
type SiteConfigurationSnapshotV1 = {
  schemaVersion: 1;
  header: {
    brandName: string;
  };
  footer: {
    brandName: string;
    description: string;
    physicalAddress: string | null;
    policyLinks: {
      privacy: { label: string; pageSlug: string };
      terms: { label: string; pageSlug: string };
      refund: { label: string; pageSlug: string };
    };
  };
  headerCta: null | {
    label: string;
    targetType: 'PAGE' | 'URL';
    target: string;
  };
  headerNavigation: Array<{
    label: string;
    targetType: 'PAGE' | 'URL' | 'SYSTEM_ROUTE';
    target: string;
  }>;
  footerNavigation: Array<{
    label: string;
    targetType: 'PAGE' | 'URL' | 'SYSTEM_ROUTE';
    target: string;
  }>;
  faqs: Array<{
    question: string;
    answer: string;
    category: string | null;
  }>;
  seo: {
    title: string;
    description: string | null;
    canonicalPath: string | null;
    robots: 'index,follow' | 'noindex,follow' | 'noindex,nofollow';
  };
  contact: {
    whatsappNumber: string | null;
    email: string | null;
  };
  social: {
    instagramUrl: string | null;
    tiktokUrl: string | null;
  };
};
```

Catatan:

- Logo/brand image tidak disimpan sebagai storage URL atau key di JSON. Jika Owner memang perlu mengganti logo dari CMS, asosiasi media memakai tabel revision-media dan public resolver. Usulan role media ada di §7.
- Header/Footer Navigation dan FAQ pada snapshot adalah salinan publik dari source state pada saat draft dibuat. Perubahan source setelah draft dibuat tidak mengubah revision tersebut; Owner harus membuat draft revision baru agar perubahan ikut dipublikasikan.
- `headerNavigation`, `footerNavigation`, dan `faqs` disusun server-side dari source records; client tidak boleh mengirim atau memalsukan salinan source tersebut pada draft update.
- Public DTO tetap mengikuti allowlist pada `APIContracts.md`; snapshot internal tidak diserialisasi langsung.

### Validasi field yang diusulkan

| Field                | Validasi                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `brandName`          | Trim; 1–120 karakter; teks biasa tanpa markup.                                                                                  |
| Footer `description` | Trim; 1–1.000 karakter; teks biasa.                                                                                             |
| `physicalAddress`    | Nullable; jika diisi 1–500 karakter.                                                                                            |
| Policy label         | 1–80 karakter; teks biasa. Setiap slug harus menunjuk Page POLICY yang published saat publish.                                  |
| Navigation label     | 1–160 karakter; teks biasa.                                                                                                     |
| Navigation target    | PAGE: slug Page published; URL: absolute HTTP/HTTPS; SYSTEM_ROUTE: allowlist `TRIP_CATALOG` saja.                               |
| Header CTA           | Nullable; label 1–120 karakter; target PAGE atau absolute HTTP/HTTPS URL saja.                                                  |
| FAQ                  | question 1–500 karakter; answer 1–10.000 karakter; category nullable maksimal 100 karakter.                                     |
| SEO                  | title 1–180; description nullable maksimal 320; canonicalPath nullable dan harus path lokal; robots hanya tiga nilai allowlist. |
| WhatsApp             | Nullable; E.164.                                                                                                                |
| Email                | Nullable; trim + lowercase + valid email.                                                                                       |
| Instagram/TikTok     | Nullable; HTTPS dan host resmi masing-masing platform, tanpa arbitrary host.                                                    |

## 5. Source capture dan draft revision

Usulan alur `PUT /admin/cms/site-configuration/draft`:

1. Wajib `cms.site_configuration.manage`, session Owner, CSRF, dan `expectedRevisionId` sesuai current draft pointer.
2. Request hanya membawa field editable fixed-schema Header/Footer/CTA/SEO/contact/social dan `mediaAssociations[]?`; tidak membawa source Navigation/FAQ.
3. Dalam satu transaksi, lock PRIMARY, cek expected revision, baca source Header/Footer menu serta FAQ yang berstatus published/active, validasi target/format, lalu buat snapshot immutable baru.
4. Copy Navigation item aktif berdasarkan `sort_order,id`; copy FAQ dengan `is_published=true` berdasarkan `sort_order,id`.
5. Buat revision-media associations untuk revision baru. Draft pointer dipindahkan ke revision baru. AuditEvent mencatat actor, revision, dan field names—bukan isi kontak atau data sensitif.
6. Jika expected revision stale, return conflict dan tidak ada perubahan.

Jika source Navigation/FAQ diubah setelah draft tersimpan, preview/publish revision tersebut tetap menampilkan data yang tertangkap saat draft dibuat. Owner harus save draft baru untuk mengambil perubahan source terbaru.

## 6. Preview, publish, unpublish, dan public read

### Preview

- `POST /admin/cms/site-configuration/preview` dengan `revisionId`.
- Owner-only baseline V1, permission `cms.site_configuration.read`.
- Hanya revision milik PRIMARY; response `Cache-Control: no-store`; tidak mengirim storage locator/private URL.
- Menampilkan warning untuk item PAGE target yang tidak lagi published dan item media yang tidak eligible.

### Publish

- `POST /admin/cms/site-configuration/publish` dengan `expectedRevisionId`.
- Owner-only, `cms.site_configuration.manage`, CSRF, row lock, dan compare-and-set terhadap current draft pointer.
- Validasi seluruh fixed schema dan invariant aggregate.
- Media harus purpose `CMS_CONTENT`, scan `CLEAN`, visibility `PUBLIC`, `public_delivery_blocked_at IS NULL`, tidak dalam proses delete, dan memiliki variant yang cocok dengan object version/checksum. Gunakan `MediaDeliveryService.resolveCmsSiteConfigurationMedia()`; media tidak eligible menggagalkan publish jika association wajib, sesuai aturan association yang disetujui.
- Dalam satu transaksi: revision DRAFT menjadi PUBLISHED, revision published sebelumnya tidak lagi menjadi current published revision, published pointer diganti, status owner menjadi PUBLISHED, dan AuditEvent dicatat.
- Jika validasi/concurrency/media/audit gagal, transaksi rollback; snapshot published lama tetap aktif.
- Item Navigation PAGE target yang tidak tersedia dapat diisolasi: tidak disajikan pada public projection, tetap di source, warning ke Owner. Kegagalan struktur snapshot atau association media wajib tetap membatalkan seluruh publish.

### Unpublish

- `POST /admin/cms/site-configuration/unpublish` dengan reason.
- Owner-only; status PRIMARY menjadi UNPUBLISHED; published pointer dan revision terakhir dipertahankan untuk audit/re-publish.
- `GET /public/site` tidak mengembalikan draft atau snapshot ketika owner tidak PUBLISHED; gunakan respons unavailable sesuai pola public endpoint yang disepakati.

### Public projection

- Query hanya melalui PRIMARY.published_revision_id dan revision dengan state PUBLISHED.
- `GET /public/site` memproyeksikan DTO persis sesuai `APIContracts.md`: `revisionId`, `header`, `footer`, `headerNavigation[]`, `headerCta`, `footerNavigation[]`, `faqs[]`, `seo`, `contact`, `social`.
- Tidak membaca NavigationMenu, NavigationItem, atau FaqItem secara langsung pada public request.
- PAGE target harus masih published saat projection dibentuk; jika tidak, item dihilangkan. URL dan SYSTEM_ROUTE divalidasi kembali.
- Media diselesaikan melalui MediaDeliveryService dan hanya PublicMediaRef; tidak mengirim MediaAsset ID, storage key, object version, provider ID, signed bucket URL, atau private preview URL.
- Header/Footer object menggunakan schemaVersion/template registry tetap.

## 7. Approved media role

SiteConfiguration V1 uses one optional media association role:

- `BRAND_LOGO`: maximum one association per revision; the same asset is used by Header and Footer.
- The association is stored in the existing `site_configuration_revision_media` table; no additional table or media infrastructure is introduced.
- The asset purpose is `CMS_CONTENT`; `altText` is required and `caption` is null.
- The existing `MediaDeliveryService.resolveCmsSiteConfigurationMedia()` resolves the public reference. Publication requires CLEAN scan, PUBLIC visibility, `public_delivery_blocked_at IS NULL`, no active deletion state, and current matching public variants.
- The public projection exposes `brandLogo: PublicMediaRef | null`; it never exposes a storage locator or internal MediaAsset ID.

No separate Header/Footer logo uploads and no additional hero, gallery, banner, favicon, or Open Graph roles are part of SiteConfiguration V1.

## 8. Provisioning awal satu kali

Usulan mekanisme:

- Dipanggil sebagai explicit installation provisioning operation setelah CMS Page starter content siap; tidak berjalan otomatis pada setiap API startup dan tidak membuat Owner account.
- Satu transaksi PostgreSQL dengan advisory lock untuk installation-level key.
- Jika SiteConfiguration `PRIMARY` sudah ada, return no-op tanpa memeriksa/menambal menu/item/FAQ/Page yang dihapus atau diedit Owner.
- Jika PRIMARY belum ada, buat tepat satu SiteConfiguration PRIMARY, Header Menu, Footer Menu, revision DRAFT awal, dan starter records yang disepakati. Semua pointer dan revision dibuat dalam transaksi yang sama.
- Gunakan unique constraints yang ada; collision data existing yang tidak sesuai menyebabkan rollback dan error eksplisit, bukan overwrite.
- Tidak ada endpoint create menu baru. Sesudah provisioning, menu dikelola melalui endpoint source yang sudah ada.
- Provisioning tidak publish otomatis; Owner melakukan preview dan publish awal.

### Starter content yang diketahui

Header menu awal:

1. Beranda → PAGE ke starter HOME Page.
2. Tentang Kami → PAGE ke starter ABOUT Page.
3. Paket Trip → SYSTEM_ROUTE `TRIP_CATALOG`.
4. FAQ → target FAQ page/route yang harus disahkan pada §11.
5. Kontak → PAGE ke starter CONTACT Page.

Footer navigation awal mengikuti urutan yang telah disetujui: Kebijakan Privasi, Syarat & Ketentuan, Kebijakan Refund, Kontak. Tiga policy links menunjuk starter POLICY Pages (Privacy, Terms, Refund). Starter Page menggunakan fixed template HOME, ABOUT, CONTACT, FAQ, dan POLICY. Page FAQ memakai slug `faq` dan hanya menyimpan title/intro; daftar pertanyaan dan jawaban tetap berasal dari FAQ source snapshot SiteConfiguration. Jangan mengarahkan FAQ ke arbitrary URL atau memperluas SYSTEM_ROUTE allowlist.

Jangan menyalin FAQ frontend saat ini tanpa koreksi: teks pembayaran lama memuat DP 60%/70%, bertentangan dengan keputusan final pembayaran DP tepat 50% atau FULL 100%.

## 9. Authorization dan audit

- SiteConfiguration read/manage tetap Owner-only pada baseline V1, sesuai migration permission khusus.
- Admin tidak otomatis mendapat permission SiteConfiguration hanya karena memiliki CMS Navigation/FAQ source permissions.
- Guard menggunakan SessionAuthGuard, PermissionsGuard, CSRF untuk mutasi, dan current authenticated user. Tidak membuat RBAC bypass khusus.
- Semua create/update/preview/publish/unpublish menghasilkan AuditEvent sesuai tindakan; mutation dan audit atomik.
- Response Admin no-store. Public response hanya snapshot published dan safe media refs.

## 10. Acceptance tests minimum

1. Snapshot schemaVersion 1 menerima field valid dan menolak unknown keys, tipe salah, markup, URL scheme/host tidak valid, E.164/email invalid, dan SYSTEM_ROUTE di luar allowlist.
2. Draft membuat revision baru; revision lama immutable; stale expectedRevisionId ditolak.
3. Navigation dan FAQ source edits tidak mengubah published public response sebelum draft baru dipublish.
4. Preview hanya Owner, hanya revision PRIMARY, no-store, tidak membocorkan storage locator.
5. Publish atomik; rollback mempertahankan published pointer lama ketika schema, concurrency, media, atau audit gagal.
6. Media harus CMS_CONTENT + CLEAN + PUBLIC + latch NULL + valid variants; blocked/deleting/stale variant tidak dapat dipublish.
7. Unpublish mempertahankan published pointer tetapi public API tidak menyajikan konten.
8. Public projection tidak membaca source tables dan tidak pernah mengembalikan draft/unpublished records.
9. PAGE target unpublished/deleted disembunyikan dari menu publik dan menghasilkan warning Admin; Page endpoint tetap 404.
10. Provisioning pertama membuat satu set starter records; retry no-op; item yang sengaja dihapus Owner tidak dibuat ulang; data tidak ditimpa.
11. Owner negative/positive authorization tests; Admin tidak memiliki akses SiteConfiguration pada baseline V1.
12. Public DTO allowlist tests: tidak ada internal IDs selain revisionId yang diizinkan, storage keys, object versions, private contacts, draft data, atau raw Prisma rows.

## 11. Keputusan V1 dan status rekonsiliasi

Bagian ini menggantikan tabel persetujuan lama. Keputusan yang telah disahkan tidak lagi berstatus pending.

| Area                | Keputusan / status                                                                                                                                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Snapshot            | Fixed `schemaVersion: 1`; server captures Header/Footer Navigation and published FAQ source records into immutable revisions.                                                                                                                              |
| Brand media         | **DISETUJUI:** satu asosiasi `BRAND_LOGO` dipakai bersama Header/Footer melalui revision-media dan Media Runtime yang sudah ada; tidak ada tabel, service, atau worker baru. Publication requires CLEAN, PUBLIC, and `public_delivery_blocked_at IS NULL`. |
| FAQ page            | **DISETUJUI:** fixed CMS Page template `FAQ` pada `/faq`; Page revision hanya menyimpan title/intro, sedangkan FAQ entries hanya berasal dari published SiteConfiguration.                                                                                 |
| Starter content     | Starter provisioning membuat FAQ Page, tiga POLICY Pages, delapan FAQ source records, satu Header Menu, satu Footer Menu, dan SiteConfiguration PRIMARY dalam satu transaksi. Konten tetap DRAFT dan tidak dipublikasikan otomatis.                        |
| Menu identity       | Kode tetap `HEADER_PRIMARY` dan `FOOTER_PRIMARY`.                                                                                                                                                                                                          |
| Footer starter menu | **DISETUJUI:** Kebijakan Privasi, Syarat & Ketentuan, Kebijakan Refund, Kontak.                                                                                                                                                                            |
| Header CTA          | Nullable dan dapat dikelola Owner. Tujuan awal tidak boleh ditebak; bila tidak dikonfigurasi, CTA tidak ditampilkan.                                                                                                                                       |
| FAQ seed            | Delapan FAQ awal mengikuti keputusan DP 50%/FULL 100%, pelunasan H-3, Midtrans tanpa bukti transfer manual, refund melalui halaman `/refund`, dan informasi trip yang disetujui.                                                                           |
| Provisioning        | **DISETUJUI dan diimplementasikan:** eksplisit, satu kali, transactional, idempotent; no-op bila PRIMARY sudah ada; tidak dijalankan saat API startup dan tidak menimpa edit Owner.                                                                        |
| Public read         | `GET /public/site` hanya membaca published snapshot; tidak pernah fallback ke draft/source. Respons unavailable mengikuti kontrak public API.                                                                                                              |
| Authorization       | Mutasi memakai session, permission, CSRF, dan AuditEvent. Publish/unpublish memerlukan fresh same-session TOTP step-up maksimal 300 detik sesuai SecuritySpecification.                                                                                    |

Legal POLICY starter content sengaja tetap DRAFT selama placeholder `[Tanggal publikasi]`, `[Nomor resmi]`, dan `[Email resmi]` belum diganti dengan informasi resmi yang dikonfirmasi. Tidak ada publikasi otomatis.

## 12. Implementasi dan batas verifikasi

Catatan historis implementasi pada saat PR #159 digabung ke `main` (bukan status terkini branch audit):

1. Fixed snapshot registry dan DTO validation.
2. Explicit one-time starter provisioning dengan transaksi dan collision/no-op behavior.
3. Draft save, source capture, immutable revision, dan optimistic concurrency.
4. Preview, publish, unpublish, media eligibility checks, dan AuditEvent.
5. Public published-only SiteConfiguration projection.
6. FAQ Page template dan integrasi halaman FAQ/policy frontend dengan public CMS API.
7. CMS Admin UI untuk FAQ dan halaman kebijakan.

Ketersediaan source dan CI pada saat PR #159 tidak membuktikan seluruh acceptance operasional. Hal berikut merupakan daftar verifikasi historis dan harus dibaca bersama D1–D10 serta `ImplementationProgress.md` terkini:

- Negative authorization tests untuk seluruh route dan role.
- Fresh MFA step-up untuk SiteConfiguration publish/unpublish (perbaikan keamanan sedang disiapkan pada branch audit; belum tersedia di `main`).
- Browser acceptance pada Admin dan website publik.
- Populated client database/storage preflight, deployment VPS, staging lifecycle, dan backup/restore drill.
- Penggantian placeholder legal dengan tanggal dan kontak resmi yang telah dikonfirmasi sebelum publikasi.

Jangan membuat akun Owner pertama, menjalankan provisioning pada deployment klien, mempublikasikan konten, atau melakukan deployment sebagai bagian dari perubahan kode ini tanpa otorisasi eksplisit.

## Owner approval update — 2026-12-20

Owner approved the following V1 technical direction in the conversation on 2026-12-20:

- Reuse the frontend repository only as a reference for UI/UX and the depth/detail of descriptions and informational content. Frontend business logic and stale content do not override approved backend/business rules.
- Payment information remains exactly DP 50% or FULL 100%; frontend FAQ text containing DP 60%/70% must not be copied.
- SiteConfiguration uses a fixed, code-owned `schemaVersion: 1` snapshot; no arbitrary JSON or page builder.
- Keep exactly one Header Menu and one Footer Menu.
- Navigation target types remain `PAGE`, `URL`, and allowlisted `SYSTEM_ROUTE`; V1 `SYSTEM_ROUTE` allowlist remains `TRIP_CATALOG` only.
- Starter FAQ content must follow already approved business rules.
- Reuse an existing media `usageRole` only if it is demonstrably compatible; do not invent a role/enum value.
- Provisioning is an explicit, one-time, transactional operation; retries are no-op and must not overwrite Owner edits or recreate intentionally deleted records. It must not run automatically on API startup.

Keputusan Owner pada 2026-12-20 dan kontrak D1–D10 yang telah diselaraskan menggantikan catatan usulan/pertanyaan terbuka sebelumnya dalam dokumen ini. FAQ routing, Footer starter items, CTA nullable, starter Page prerequisites, dan asosiasi media harus mengikuti kontrak kanonis yang telah disahkan serta implementasi aktual; daftar pertanyaan lama tidak lagi menjadi blocker atau alasan untuk meminta keputusan ulang. Jangan membuka kembali keputusan Owner yang sudah disahkan.

### Owner approval update — FAQ page decision — 2026-12-20

Owner approved a fixed CMS Page template `FAQ` at the stable slug `/faq`.

- The FAQ Page is a page identity and presentation entry point, not a second FAQ content store.
- Its own fixed Page snapshot contains only page-level editorial fields `title` and optional `intro`; it must not contain a copied FAQ question/answer array.
- FAQ question/answer entries remain owned by FAQ source records and become public only through the published SiteConfiguration snapshot.
- The public FAQ page consumes the published Page projection for its page-level title/intro and the published `GET /public/site` projection for FAQ entries. It must never read FAQ source records directly.
- Navigation uses target type `PAGE` with target slug `faq`; no new `SYSTEM_ROUTE` key is added.
- Provisioning creates the FAQ Page only when the installation's starter content is first provisioned. A retry after PRIMARY exists remains a no-op and never recreates a deleted page.
- This adds one fixed template only. No page builder, duplicate FAQ aggregate, or arbitrary layout/content schema is introduced.

The existing FAQ seed content must be authored or reviewed against approved business rules. Frontend FAQ is a UI/UX and informational-depth reference only; stale DP 60%/70% statements are excluded. Payment wording must state exactly DP 50% or FULL 100%.

## Owner approval update — brand media (2026-12-20)

Owner approved one CMS-managed brand logo association using the application allowlist role `BRAND_LOGO`, shared by Header and Footer. The association is stored in the existing `site_configuration_revision_media` table and resolved through the existing `MediaDeliveryService.resolveCmsSiteConfigurationMedia()` path. No separate Header/Footer uploads, new media table, new worker, or new media service are introduced. Publication must enforce the existing CMS media eligibility gates: purpose `CMS_CONTENT`, scan `CLEAN`, visibility `PUBLIC`, `public_delivery_blocked_at IS NULL`, no active deletion state, and current matching public variants. The logo's alt text is required and caption is null.

### Confirmed initial Footer Navigation (retrieved from prior Owner discussion)

The initial Footer Menu item labels and order are confirmed as: **Kebijakan Privasi**, **Syarat & Ketentuan**, **Kebijakan Refund**, **Kontak**. This confirms labels/order only; target Page slugs and legal policy content remain subject to the existing starter-page reconciliation. The Header CTA is manageable and was discussed with the label “Pesan Trip”, but its initial destination was not confirmed; do not invent a target.

### Proposed starter FAQ content — draft for Owner review (2026-12-20)

The following FAQ entries are a proposed starter set for the published SiteConfiguration snapshot. They intentionally use only approved V1 business rules and do not copy legacy frontend payment wording. This is a content draft, not a claim that the FAQ seed has been provisioned or published.

1. **Apa pilihan pembayaran yang tersedia?**
   - Kamu dapat memilih DP sebesar tepat 50% atau pembayaran FULL sebesar 100% dari total kewajiban Booking. Nominal DP dihitung oleh sistem berdasarkan total Booking; tidak ada pilihan persentase DP lain.
   - Category: Pembayaran
2. **Kapan sisa pembayaran harus dilunasi?**
   - Jika memilih DP, sisa pembayaran wajib diselesaikan sesuai batas pelunasan H-3. Apabila sisa pembayaran masih belum lunas pada H-3 sebelum keberangkatan, Booking dinyatakan forfeited sesuai ketentuan.
   - Category: Pembayaran
3. **Bagaimana ketentuan refund berdasarkan waktu pembatalan?**
   - Perhitungan refund mengikuti waktu pembatalan: H-14 atau lebih awal sebesar 100%; H-13 sampai H-7 sebesar 50%; dan H-6 sampai H-0 sebesar 0%. Nilai refund dihitung berdasarkan kebijakan yang berlaku dan diproses melalui alur persetujuan Admin.
   - Category: Pembatalan & Refund
4. **Jenis perjalanan apa yang tersedia?**
   - NUN ADVENTURE menyediakan Open Trip dan Private Trip. Pilihan kegiatan V1 mencakup Camping dan One Day Trip resmi; ketersediaan masing-masing mengikuti paket dan jadwal yang dipublikasikan.
   - Category: Paket Perjalanan

Owner review is still required before these exact question/answer strings are inserted into starter FAQ source records. No extra cancellation exception, refund processing timeline, payment channel instruction, or operational promise is added here.

## 13. Draft-save implementation note

The draft-save endpoint now follows the source-capture boundary described in §5:

- Client sends only editable fixed-schema fields: `header`, `footer`, `headerCta`, `seo`, `contact`, and `social`. The server owns `schemaVersion`, navigation, and FAQ snapshot fields.
- The transaction reads active Navigation items from internal menu codes `HEADER_PRIMARY` and `FOOTER_PRIMARY`, and published FAQ source records, then validates the assembled schemaVersion 1 snapshot before creating a revision.
- The expected revision is the current DRAFT pointer, or the last published revision when no draft exists. This permits a new draft after publish/unpublish while retaining optimistic concurrency.
- A prior draft is marked `SUPERSEDED`; the published pointer and aggregate publication status are unchanged. Media associations are copied forward when omitted, or replaced by the supplied zero-or-one `BRAND_LOGO` association list.
- Initial provisioning remains separate and is required to create PRIMARY and the two source menus. It is not invoked by this endpoint or API startup.

## Owner decision supersession — 2026-12-22

This proposal's earlier Owner-only SiteConfiguration permission baseline and any role-wide identical ADMIN permission assumptions are superseded by the approved per-Admin permission model. Owner may grant CMS permissions to individual Admin accounts. All relevant actions remain audited; AuditEvent is immutable. See canonical D1–D10 documents and ImplementationProgress.md §9.95 for the approved cross-domain contract.

## Supersession Owner — kontrak lintas domain (2026-12-22)

Ketentuan teknis SiteConfiguration yang lebih lama pada dokumen ini yang menyatakan Owner-only permission, mapping ADMIN identik, atau tidak ada grant per akun telah digantikan oleh kontrak kanonis D1–D10: Owner mengelola permission granular per User ADMIN; AuditEvent immutable untuk semua pihak dengan read permission khusus; Finance report hanya view/export; Trip lifecycle dan availability ON/OFF terpisah dari publication revision. Dokumen ini tidak boleh digunakan sebagai sumber aturan paralel. SiteConfiguration mengikuti grant per Admin sesuai permission CMS yang diberikan Owner.
