# Audit Publikasi CMS, Versi Konten, dan Siklus Hidup Media

## Temuan

1. Page memiliki field konten yang dapat berubah dan nilai JSON `published_content` terpisah, sementara `page_revisions` sudah menyimpan snapshot konten. Kondisi ini menciptakan dua sumber publikasi dan belum memiliki pointer draft aktif yang eksplisit.
2. TravelProduct memiliki `published_revision_id`, tetapi belum memiliki `current_draft_revision_id`. Konten publik dan relasi turunannya dapat berbeda dari revisi yang seharusnya dipublikasikan.
3. Relasi produk yang dapat berubah (paket, inclusions, fasilitas, persyaratan, safety notes, Meeting Point, itinerary variant, dan media produk) tidak boleh dibaca langsung oleh API publik atau kalkulasi Booking setelah draft diedit.
4. Snapshot revisi Page dan produk menyimpan referensi media tanpa relasi revision-media yang dijamin foreign key.
5. Navigasi, FAQ, dan konten header/footer situs belum memiliki satu snapshot konfigurasi publikasi yang immutable. Relasi galeri dan media produk juga membutuhkan batas yang jelas antara draft dan published.
6. Status pemindaian media dan visibility harus independen: file dapat bersih tetapi privat, atau dimaksudkan publik tetapi masih dikarantina. Pengiriman publik wajib mensyaratkan CLEAN dan PUBLIC.
7. Article belum memiliki lifecycle revisi dan tidak termasuk cakupan CMS halaman/katalog V1 yang disepakati; konten artikel tetap non-public/masa depan sampai kontrak revisinya disetujui.

## Model konten yang ditetapkan

- Page, TravelProduct, dan singleton SiteConfiguration menggunakan pointer eksplisit `current_draft_revision_id` dan `published_revision_id`.
- Tabel revisi menjadi sumber konten otoritatif. Setiap revisi menyimpan `content_snapshot` lengkap dan immutable, termasuk seluruh field serta konten terkait yang dibutuhkan public renderer.
- Page hanya menyimpan identitas dan routing stabil: slug, template_key, status, pointer revisi, dan timestamp. Judul, konten, dan SEO publik berada pada `page_revisions.content_snapshot`.
- TravelProduct hanya menyimpan identitas dan kepemilikan katalog yang stabil: slug, participation_type, status, pointer revisi, dan timestamp. Nama, deskripsi, fasilitas, paket, inclusions, Meeting Point, itinerary, safety, dan referensi media dibekukan dalam `travel_product_revisions.content_snapshot`.
- Revisi SiteConfiguration menyimpan snapshot header/footer, navigasi, FAQ, SEO global/default metadata, dan elemen global tetap lainnya. Tabel navigasi/FAQ yang ada tetap menjadi sumber editing; API publik membaca snapshot konfigurasi yang telah diterbitkan.
- PricePackage, package inclusions, fasilitas, persyaratan, safety notice, Meeting Point, itinerary variant, product_media, gallery album/item, navigasi, dan FAQ adalah record sumber/editing. Proses publish menyalin state tervalidasi ke snapshot revisi immutable yang sesuai. API publik dan kalkulasi Booking tidak membaca tabel sumber mutable tersebut secara langsung.
- Duplikasi `pages.published_content` dihapus. Pointer published revision menjadi satu-satunya sumber kebenaran.
- ON/OFF hanya mengubah status owner; tidak menghapus atau menulis ulang published revision. UNPUBLISHED tetap menyimpan revisi terakhir yang diterbitkan.
- Mengedit item yang sudah diterbitkan membuat revisi DRAFT baru. Konten publik tetap menggunakan `published_revision_id` sampai revisi baru diterbitkan.
- Preview membaca `current_draft_revision_id` dan membutuhkan autentikasi Admin; endpoint publik hanya membaca `published_revision_id` ketika status owner PUBLISHED.

## Siklus hidup revisi

- Status owner: DRAFT, PUBLISHED, UNPUBLISHED.
- Status revisi: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.
- Hanya satu revisi DRAFT aktif untuk setiap Page, TravelProduct, atau SiteConfiguration.
- Publish adalah satu transaksi: kunci owner dan draft revision, validasi fixed template/schema, validasi seluruh media yang direferensikan, ubah revisi published sebelumnya menjadi SUPERSEDED, ubah draft menjadi PUBLISHED, perbarui `published_revision_id`, kosongkan `current_draft_revision_id`, dan set status owner menjadi PUBLISHED.
- Unpublish mengubah status owner menjadi UNPUBLISHED dan mempertahankan `published_revision_id` serta riwayat revisi.
- Slug merupakan identitas/routing stabil. Perubahan slug adalah operasi rename eksplisit dengan record `slug_redirects`; edit draft tidak boleh diam-diam mengubah route publik.

## Siklus hidup media

- Tambahkan tabel penghubung media berbasis revisi untuk Page, TravelProduct, dan SiteConfiguration. Tabel menyimpan `media_asset_id`, `usage_role`, `sort_order`, `alt_text`, `caption`, dan waktu pembuatan.
- `MediaAsset.storage_key` adalah identifier storage opaque, bukan URL publik. Binary disimpan di object storage, bukan PostgreSQL.
- Allowlist `scan_status`: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED. Allowlist `visibility`: PUBLIC, PRIVATE, RESTRICTED.
- Publikasi/pengiriman publik mensyaratkan `scan_status=CLEAN` dan `visibility=PUBLIC`. Bukti pembayaran privat dan dokumen restricted tidak pernah masuk ke media revisi publik.
- FK revision-media menggunakan RESTRICT. Media yang direferensikan revisi published atau historis tidak dapat dihapus secara fisik; penghapusan object yang tidak lagi direferensikan dilakukan melalui proses retention/outbox.
- `MediaAsset.size_bytes` harus nonnegatif. Storage key unik. Content type dan batas ukuran divalidasi upload service.

## Batas fixed template dan V1

- `Page.template_key` menggunakan allowlist yang ditentukan kode. `content_snapshot` divalidasi terhadap skema terstruktur tetap milik template tersebut. Admin dapat mengisi field dan mengurutkan ulang item berulang yang secara eksplisit didukung; Admin tidak dapat membuat komponen atau layout arbitrer.
- CMS bukan page builder.
- Article tetap menjadi fitur masa depan/non-public pada V1 sampai desain revisioning artikel dibuat.
- Navigasi, FAQ, dan header/footer diterbitkan melalui snapshot SiteConfiguration; galeri dan media produk diterbitkan melalui revision media Page/TravelProduct.
- Public catalog dan pembuatan Booking menggunakan snapshot revisi TravelProduct yang telah diterbitkan. Perubahan draft harga/paket tidak memengaruhi harga publik atau snapshot Booking yang sudah ada.

## Integritas SQL yang wajib

- Composite owner/revision FK memastikan `current_draft_revision_id` dan `published_revision_id` berasal dari Page, TravelProduct, atau SiteConfiguration yang sama.
- Unique key `(id, owner_id)` pada setiap tabel revisi.
- Partial unique index untuk membatasi satu revisi DRAFT per owner.
- CHECK status owner memastikan PUBLISHED/UNPUBLISHED selalu memiliki `published_revision_id`; DRAFT tidak boleh mengklaim revisi published.
- CHECK/transisi status revisi dan proteksi immutable untuk revisi published.
- Unique association revision-media dan `sort_order` nonnegatif.
- Kelayakan media untuk dibaca publik divalidasi pada transaksi publish dan query policy publik; tidak disimpulkan dari nama file atau URL.

## Tidak ada kebijakan NUN yang belum diputuskan untuk menyelesaikan desain ini

Nama dan nilai field konten tetap dikelola NUN. Platform menetapkan fixed template, revision pointer, transaksi publikasi, lifecycle media, dan kontrol akses.
