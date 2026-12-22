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


### 9.137 — Workspace Admin Team Directory

- D1/D3/D5/D7/D8/D10 pada `main` diverifikasi kembali: TeamMemberProfile merupakan aggregate CMS terpisah dari CrewProfile/roster operasional; kategori tetap GUIDE/ASSISTANT/PORTER/DOCUMENTER/ADMIN; media hanya CMS_CONTENT; preview harus privat/no-store; publish/unpublish/archive memerlukan MFA step-up; reorder memakai expectedVersions + Idempotency-Key.
- Ditambahkan workspace `/dashboard/team` untuk daftar, create draft, edit revision, media PORTRAIT/GALLERY_IMAGE, reorder, preview privat, publish, unpublish, reaktivasi dari published pointer yang sama, dan archive terminal dengan alasan. UI memakai endpoint dan permission yang telah tersedia; tidak menambah endpoint domain.
- Preview binary memakai authorized Admin `preview-media` route, cookie session, no-store, object URL sementara, dan revoke object URL saat preview diganti/unmount. Hanya safe variant JPEG/PNG yang dikembalikan backend yang ditampilkan; tidak ada public URL/storage key.
- Konten editorial mencakup displayName, roleLabel, biography, experience, statistik manual, specialties, credentials, alt text/caption, dan urutan media. UI menjelaskan bahwa kredensial/statistik bukan verifikasi atau agregasi transaksi.
- Exact-head CI untuk workspace Team Directory masih wajib.
