### 9.127 — Koreksi kontrak props foto untuk sumber media CMS

- CI #4350 (run ID `51053563113`) pada exact commit `c7244ae67521e221ecba2808b8f33446a35b58f7` berhasil menjalankan migrasi, seluruh PostgreSQL 18.7 schema/behavior assertions, lint, serta build API/database; gagal hanya pada pemeriksaan tipe saat build web.
- Penyebab terukur: varian props CMS pada ABOUT hanya menyediakan `src`, `alt`, dan `caption`, sedangkan `EditorialPhotoProps` masih mewajibkan metadata atribusi foto bawaan (`photographer`, `photoHref`, `source`, `sourceHref`). Komponen tidak menggunakan metadata tersebut untuk render.
- Metadata atribusi yang tidak digunakan pada komponen dijadikan opsional. Ini mempertahankan pemanggil lama yang memasok atribusi dan memungkinkan media CMS memakai metadata caption/alt dari backend tanpa mengarang atribusi.
- Exact-head CI setelah koreksi tetap wajib; belum ada klaim build/typecheck/test lulus.


### 9.128 — Pengelolaan dan publikasi Galeri CMS

- CI #4351 (run ID `51054813057`) pada exact commit `f5a06d4ff361e76aea174bb722a27ac853494304` SUCCESS.
- Kontrak backend yang tersedia mendukung asosiasi banyak media `GALLERY_IMAGE` pada revisi Page, menyimpan `sortOrder`, `altText`, dan `caption`, serta memproyeksikan hanya media publik yang lolos pemeriksaan delivery pada endpoint published page. Tidak diperlukan endpoint atau template baru.
- Workspace CMS halaman HOME kini dapat memilih beberapa aset CLEAN untuk Gallery, mengatur urutan dan metadata alt/caption, menghapus pilihan, lalu menyimpan semuanya sebagai asosiasi revisi draft. Asosiasi role lain tetap dipertahankan; validasi/publikasi tetap melalui lifecycle CMS dan backend.
- Halaman publik `/gallery` membaca daftar `GALLERY_IMAGE` dari revisi HOME yang telah diterbitkan. Hanya URL yang dikembalikan endpoint publik digunakan; media privat/revoked yang tidak lolos delivery tidak ditampilkan. Galeri editorial bawaan tetap menjadi fallback bila belum ada foto CMS yang tersedia.
- Perubahan ini tidak menambah template CMS, tidak mengubah D1–D10, dan tidak mengubah lifecycle Draft → validasi → Publish.
- Exact-head CI untuk commit implementasi ini masih wajib.


### 9.129 — Koreksi lint integrasi Gallery

- CI #4352 (run ID `51063404247`) pada exact commit `820e56a524cf300bd175841bda89beaa35b7a537` gagal pada `Lint all Rush projects`; ESLint melaporkan variabel `index` tidak digunakan pada daftar metadata asosiasi Gallery di `cms-landing-page-editor.tsx`.
- Variabel tidak terpakai dihapus. Input `sortOrder` juga dinormalisasi menjadi integer non-negatif di browser agar sesuai dengan DTO backend (`IsInt`, `Min(0)`); validasi backend tetap otoritatif.
- Perbaikan dan exact-head CI berikutnya masih wajib.


### 9.130 — Workspace source Gallery Admin

- Pemeriksaan kontrak D1–D10 pada `main` menegaskan GalleryAlbum/GalleryItem adalah source/editing records tanpa publication owner mandiri; galeri publik hanya boleh dirender dari Page/SiteConfiguration/TravelProduct snapshot yang telah diterbitkan.
- Ditambahkan workspace Admin `/dashboard/gallery` dengan permission `cms.gallery.read`; create album memakai `POST /admin/cms/galleries` dan penggantian item/urutan/caption memakai `PUT /admin/cms/galleries/{albumId}/items`, keduanya dengan Idempotency-Key. Media yang dapat dipilih dibatasi pada aset CMS CLEAN dari Media Library; backend tetap memvalidasi purpose, scan, dan deletion latch.
- UI secara eksplisit menyatakan album sumber tidak otomatis tampil publik. Publikasi tetap melalui asosiasi media pada revisi Page dan lifecycle Draft → validasi → Publish; halaman `/gallery` membaca hanya media GALLERY_IMAGE yang diproyeksikan oleh published HOME Page.
- Tidak ada endpoint publik baru, tidak ada publikasi mandiri GalleryAlbum, dan tidak ada perubahan D1–D10.
- CI exact-head untuk workspace Gallery masih wajib.


### 9.131 — Penghubung album sumber ke draft HOME dan hasil CI Gallery

- CI #4354 (run ID `51064332506`) pada exact commit `fb42c9c63ca6adb4a6d0e19ab95002e46056f233` SUCCESS; lint, build API/database/web, typecheck, dan seluruh test workspace berhasil.
- Editor HOME kini dapat menyalin item dari GalleryAlbum sumber ke asosiasi `GALLERY_IMAGE` pada draft Page. Operasi hanya menyalin referensi media, sortOrder, dan caption; album sumber tidak diubah. Owner/Admin dapat melengkapi alt text pada asosiasi Page sebelum menyimpan draft.
- Halaman publik `/gallery` memakai fallback editorial hanya saat sumber CMS tidak dapat dijangkau. Jika published HOME tersedia tetapi tidak memiliki media `GALLERY_IMAGE`, halaman menampilkan empty state dan tidak menampilkan placeholder statis yang dapat mengabaikan keputusan Owner.
- Exact-head CI setelah penghubung album ini masih wajib.


### 9.132 — Fallback galeri menghormati Page HOME yang belum terbit

- Penanganan HTTP 404 dari `GET /public/pages/home` dibedakan dari kegagalan koneksi/API. Jika HOME belum memiliki published revision, `/gallery` menampilkan empty state dan tidak mengganti konten yang belum diterbitkan dengan gambar statis.
- Fallback editorial bawaan hanya dipakai saat sumber CMS tidak dapat dijangkau karena kegagalan non-404, sebagai fallback runtime yang sudah ada.
- Exact-head CI untuk koreksi ini masih wajib.


### 9.134 — Validasi integrasi published Gallery

- CI #4356 (run ID `51065270854`) pada exact commit `9ebe691d2b58bd8bc7cb91d25c4800ed3039a944` SUCCESS; lint, build, typecheck, migrasi/assertion PostgreSQL 18.7, dan test seluruh workspace berhasil.
- Koreksi 404 Gallery serta penghubung album sumber ke Page draft tervalidasi pada exact head tersebut.
- Implementasi Navigation pada §9.133 menunggu exact-head CI tersendiri.


### 9.135 — SiteConfiguration: logo dan tautan kebijakan Footer

- CI #4357 (run ID `51065951143`) pada exact commit `59e6d73ccceffc7f87060eb273daf5d45780bc74` SUCCESS; lint, build, typecheck, dan test workspace berhasil.
- Workspace Navigation menyediakan pengelolaan Header/Footer flat melalui API source. Refetch tidak lagi terjadi setiap kali tab Header/Footer diganti.
- Editor SiteConfiguration kini mengelola asosiasi `BRAND_LOGO` melalui Media Library CMS dengan alt text wajib, serta label dan slug untuk Kebijakan Privasi, Syarat & Ketentuan, dan Refund. Save draft mengirim asosiasi media eksplisit; penghapusan logo memakai daftar asosiasi kosong. Preview/publish tetap memakai lifecycle SiteConfiguration dan gate media backend.
- Exact-head CI untuk perubahan SiteConfiguration ini masih wajib.


### 9.136 — Preview visual berbasis snapshot Page

- CI #4358 (run ID `51066796151`) pada exact commit `9a2be15b140aa7c70cbdecea5d48a2b8a170f6cb` SUCCESS; lint, build, typecheck, migrasi/assertion PostgreSQL 18.7, dan test seluruh workspace berhasil.
- Tombol validasi Page kini memakai payload snapshot yang dikembalikan endpoint preview backend untuk merender panel preview editorial draft: judul, intro, story, slug, template, serta daftar asosiasi media beserta alt text/caption dan status delivery yang diketahui.
- Tidak ada URL/binary media privat yang dibuat atau diambil oleh frontend. Preview menjelaskan bahwa gambar direpresentasikan sebagai metadata karena endpoint backend belum menyediakan private preview URL. Publikasi tetap hanya aktif untuk revision ID yang sama dengan hasil preview.
- Perubahan ini memperbaiki review konten sebelum publish tanpa menambah endpoint media atau memperluas akses file privat.
- Exact-head CI setelah preview visual Page masih wajib.


### 9.138 — Validasi Team Directory Admin workspace

- CI #4359 (run ID `51067720301`) pada exact commit `3cf6e00ee9c3bdf48c1348fcebfb21fe70d8bc8e` SUCCESS; seluruh lint, build, typecheck, PostgreSQL 18.7 schema/behavior assertions, dan test workspace berhasil.
- Workspace Team Directory menggunakan permission serta lifecycle endpoint yang sudah tersedia. Nilai specialties/credentials dan angka editorial divalidasi lebih awal di UI, tetapi backend tetap menjadi otoritas final.
- Reorder memuat seluruh profil hingga batas 200 dan memakai expectedVersions; setelah reorder, detail/version profil terpilih dimuat ulang agar archive tidak memakai version stale.
- Exact-head CI setelah workspace Team Directory tetap wajib.


### 9.139 — Koreksi nullability Team Directory preview

- CI #4361 (run ID `51069892628`) pada exact commit `e7c452fba17d5ce174b3b2def3b8088b0b7e6978` gagal hanya pada TypeScript build web: field statistik TeamMemberContent opsional, sehingga pemeriksaan `!== null` belum mempersempit tipe `undefined` sebelum `toFixed`.
- Render preview kini memakai pemeriksaan `typeof === 'number'` untuk experienceStartYear, tripCount, ratingValue, dan reviewCount. Ini menjaga field yang tidak diisi tetap tersembunyi dan menghindari asumsi nilai.
- Exact-head CI setelah koreksi masih wajib.


### 9.140 — Koreksi envelope pagination Team Directory

- Kontrak controller Admin mengembalikan `data: { page, pageSize, total, items }`, bukan `data[] + meta.totalItems`. Workspace kini membaca envelope yang sesuai, memuat maksimal dua halaman (200 profil), dan hanya mengaktifkan reorder ketika total tidak melebihi batas backend 200.
- Repository publik Team Directory memuat seluruh halaman sesuai `meta.totalPages`, agar pagination/filter frontend tidak kehilangan profil setelah 100 item.
- Kode error MFA ditangani sebelum status 403 generik agar pesan step-up akurat.
- Exact-head CI setelah koreksi envelope masih wajib.


### 9.141 — Penegasan kontrak pagination Admin Team

- Re-inspeksi controller `TeamMemberProfileAdminController.list` menunjukkan endpoint membungkus `result.items` sebagai `data[]` dan metadata `meta.totalItems/totalPages`. Workspace Admin memakai kontrak controller tersebut; service internal `{page,pageSize,total,items}` tidak diekspos langsung.
- Koreksi envelope internal yang tidak sesuai dibatalkan. Public Team repository tetap memakai kontrak publik `data[] + meta` yang sama dan mengambil seluruh halaman.
- Exact-head CI untuk Team Directory masih wajib.


### 9.143 — Halaman publik Team Directory memakai Page terbit

- Route `/team` kini mewajibkan published Page `team` bertemplate `TEAM_DIRECTORY` saat API mode; jika halaman belum diterbitkan atau template tidak sesuai, route mengembalikan 404, bukan fallback konten statis.
- Hero/title/intro dan teamSummary dibaca dari published Page. Daftar profil hanya mengambil TeamMemberProfile ACTIVE melalui repository publik.
- Filter kategori hanya menampilkan kategori dengan profil aktif; direktori memiliki pagination 12 item per halaman dan repository memuat semua halaman API.
- Konten statis di route `/team` yang menduplikasi judul CMS dan daftar role telah dihapus. Detail profil tidak lagi menyebut bahasa atau kredensial sebagai “terverifikasi” ketika sistem hanya menyimpan klaim editorial.
- Exact-head CI setelah perubahan publik Team Directory masih wajib.


### 9.144 — Test provisioning TEAM_DIRECTORY

- Test `CmsStarterProvisioningService` diperbarui untuk mengunci keberadaan slug `team` bertemplate `TEAM_DIRECTORY` pada provisioning instalasi baru; jumlah insert transaction bertambah satu sesuai page starter baru.
- Perilaku instalasi yang sudah memiliki PRIMARY tetap no-op dan tidak melakukan repair/overwrite; pembuatan halaman untuk instalasi lama dilakukan eksplisit melalui CMS Page editor.
- Exact-head CI setelah penambahan assertion provisioning masih wajib.


### 9.145 — Koreksi projection list TeamMemberProfile Admin

- `listAdmin` controller memproyeksikan `draft` dan `published` sebagai ContentSnapshot lengkap, sedangkan `getAdmin` memproyeksikan `revision.content` sebagai konten langsung. Tipe list Admin dan label profil kini membaca `draft.content.displayName` / `published.content.displayName`.
- Ini mencegah UI mengasumsikan bentuk payload detail pada endpoint list.
- Exact-head CI masih wajib.
