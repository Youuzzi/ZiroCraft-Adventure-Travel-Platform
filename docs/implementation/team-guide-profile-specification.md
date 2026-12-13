# Spesifikasi Modul Profil Tim dan Pemandu — V1

> Status: tambahan scope V1 yang disetujui Owner untuk ZiroCraft Core / NUN ADVENTURE pada 10 Desember 2026. Pada PR #137 sudah tersedia schema/migration additive, TeamMemberProfile service dan endpoint Admin/Public, validasi revision, asosiasi media, publish lifecycle, public safe-media delivery, serta cache invalidation event. Perubahan belum di-merge. Preview metadata dan endpoint streaming binary safe variant yang tetap terikat session/permission Admin sudah ditambahkan. Kontrak adapter storage untuk streaming exact derived object version sudah ditetapkan, tetapi bukti provider/staging belum tersedia. UI dan E2E upload-to-public-delivery masih harus dituntaskan. Tidak mengubah keputusan operasional bahwa roster penugasan kru per Departure tetap sederhana dan koordinasinya dilakukan di luar Core.

## 1. Tujuan

Modul Profil Tim dan Pemandu menyediakan direktori publik anggota tim operator perjalanan beserta halaman detail profil. Pengunjung dapat mengenali orang yang mendampingi perjalanan, melihat pengalaman/keahlian/kredensial yang dipublikasikan, lalu menghubungi NUN untuk berkonsultasi mengenai rencana Private Trip bersama anggota tim yang dipilih.

Modul ini adalah katalog profil publik dan konten terstruktur yang dikelola melalui Admin Dashboard. Modul bukan sistem HR, bukan akun kru, bukan penjadwalan ketersediaan, dan bukan sistem pemesanan/penugasan guide.

## 2. Cakupan V1

### 2.1 Halaman publik daftar tim

Kode kategori kanonis: `GUIDE`, `ASSISTANT`, `PORTER`, `DOCUMENTER`, dan `ADMIN`; label UI Bahasa Indonesia/brand dapat diubah melalui registry terkontrol tanpa mengubah kode penyimpanan.

- Halaman daftar tim menggunakan CMS Page dengan template code-owned `TEAM_DIRECTORY` dan slug yang dikonfigurasi NUN. Judul, pengantar, dan ringkasan statistik editorial disimpan pada `PageRevision.contentSnapshot` dan dikelola melalui CMS Page editor yang sudah ada.
- Daftar kartu profil merupakan sumber terpisah dari aggregate `TeamMemberProfile`; frontend mengambil konten halaman melalui `GET /public/pages/{slug}` dan kartu/filter/pagination melalui `GET /public/team-members`. Endpoint profil tidak mengembalikan ulang heading, intro, atau ringkasan statistik halaman.
- Kategori/filter awal: Guide, Asisten, Porter, Dokumenter, dan Admin. Kategori yang tidak memiliki profil aktif/published tidak perlu ditampilkan sebagai filter yang dapat dipilih.
- Kartu profil menampilkan foto utama, nama, label jabatan/peran, ringkasan pengalaman (tahun atau durasi sesuai format tampilan), jumlah trip yang ditangani, dan rating/ringkasan ulasan jika diisi.
- Kartu dapat menampilkan spesialisasi ringkas dan membuka halaman detail berdasarkan slug.
- Urutan tampilan ditentukan Admin. Profil nonaktif, draft, atau unpublished tidak muncul di halaman publik.
- Angka agregat tim seperti total anggota, total trip, dan rata-rata rating merupakan nilai editorial yang diinput Admin pada `TEAM_DIRECTORY` PageRevision V1, bukan hasil agregasi transaksi atau review otomatis. Perubahan profil tidak mengubah snapshot statistik halaman secara otomatis.

### 2.2 Halaman detail profil

Detail profil dapat memuat:
- Foto utama dan galeri foto opsional.
- Nama lengkap dan label jabatan/peran (contoh: Guide | Owner).
- Rating dan jumlah review sebagai angka editorial opsional.
- Lama pengalaman atau tahun mulai aktif; contoh tampilan “18 tahun pengalaman (sejak 2008)”.
- Jumlah trip yang pernah ditangani.
- Ringkasan spesialisasi/daerah operasi.
- Biografi/tentang anggota tim dengan teks terformat terbatas.
- Sertifikasi, keanggotaan asosiasi, atau kredensial yang telah diverifikasi oleh Admin.
- CTA **Konsultasi Private Trip** untuk menghubungi NUN bersama anggota tim tersebut.

Semua field konten bersifat opsional kecuali nama. UI menyembunyikan field bernilai null/kosong; nilai nol yang secara eksplisit dimasukkan Admin tetap merupakan data editorial yang sah untuk trip count dan statistik numerik lain yang mengizinkannya. `ratingValue` dan `reviewCount` harus sama-sama null bila statistik review tidak ditampilkan; jika diisi, rating berada pada rentang 0–5 dan reviewCount adalah integer minimal 1. Trip count adalah integer non-negatif sehingga nilai 0 tetap sah. Tahun mulai pengalaman harus valid dan tidak berada di masa depan. Backend tidak menghitung rating atau pengalaman dari transaksi.

### 2.3 Pengelolaan melalui Admin Dashboard

- Admin yang berizin dapat membuat, mengedit, mengurutkan, memublikasikan, menurunkan publikasi, mengarsipkan, dan mengaktifkan/menonaktifkan profil.
- Form memakai field terstruktur; bukan page builder dan bukan arbitrary HTML.
- Perubahan profil mengikuti draft/published revision agar perubahan konten tidak mengubah halaman publik sebelum dipublikasikan.
- Admin mengunggah foto melalui Media SG-008 dengan purpose CMS_CONTENT. Media harus CLEAN, PUBLIC, dan terikat ke revision profil sebelum tampil publik.
- Admin bertanggung jawab atas kebenaran klaim pengalaman, jumlah trip, rating, ulasan, sertifikasi, keanggotaan, dan izin publikasi foto/biodata.
- Nomor WhatsApp tujuan berasal dari `contact.whatsappNumber` pada SiteConfigurationRevision yang dipublikasikan, bukan nomor pribadi anggota tim atau data source/draft. Nomor kontak tidak disediakan oleh input profil publik.

## 3. CTA WhatsApp — bukan booking

Tombol pada halaman detail menggunakan label berbahasa NUN, **“Konsultasi Private Trip”**. CTA membuka WhatsApp ke nomor resmi NUN dengan pesan awal yang dibuat Core dan disesuaikan dengan identitas profil yang sedang dibuka.

Pesan awal V1 (template awal milik NUN; bukan salinan referensi):

> Halo NUN ADVENTURE, saya ingin konsultasi mengenai rencana Private Trip bersama **[Nama Anggota Tim]**.  
>   
> Berikut gambaran perjalanan yang ingin saya rencanakan:  
> - Tujuan/gunung:  
> - Tanggal rencana:  
> - Jumlah peserta:  
> - Durasi perjalanan:  
>   
> Mohon arahan dan informasi lebih lanjut. Terima kasih!

Ketentuan:
- Nama anggota tim diisi dari profil published yang sedang dibuka. Jabatan/peran tetap ditampilkan pada profil, tetapi tidak ditambahkan ke template WhatsApp.
- Teks pesan merupakan template milik ZiroCraft/NUN, bukan salinan teks operator referensi. Perubahan template dilakukan melalui konfigurasi versi yang dikontrol, bukan parameter bebas dari URL.
- Nomor WhatsApp adalah `contact.whatsappNumber` pada SiteConfigurationRevision published, kontak resmi NUN yang telah diverifikasi saat onboarding dan disimpan dalam format E.164.
- URL WhatsApp dibentuk server sebagai `https://wa.me/{internationalDigits}?text={urlEncodedMessage}`; `internationalDigits` berasal dari nomor E.164 dengan tanda `+` dihapus. Parameter pesan di-URL-encode UTF-8; nomor tujuan dan isi pesan tidak boleh berasal dari input query pengunjung.
- CTA hanya membuka aplikasi/situs WhatsApp. Core tidak membuat Booking, PrivateTripRequest, Offer, capacity hold, pembayaran, atau penugasan guide.
- Tidak ada webhook atau callback yang menganggap pesan WhatsApp telah dikirim/dibaca/diterima.
- Jika nomor resmi belum dikonfigurasi atau belum ada SiteConfigurationRevision published, API mengembalikan `cta: null`; jangan membuat fallback, nomor contoh, atau membaca nomor dari source/draft.

## 4. Batas data dan domain

Profil publik anggota tim bukan CrewProfile operasional dan bukan User/Role Identity. Satu orang dapat memiliki profil publik tanpa memiliki akun Admin. Penugasan pada Departure tetap menggunakan CrewProfile dan DepartureCrewRosterEntry sesuai spesifikasi SG-004; data profil publik tidak otomatis menugaskan orang ke suatu Departure.

Untuk menjaga riwayat publikasi dan penggunaan ulang lintas klien, rancangan persistence menggunakan aggregate khusus:
- `TeamMemberProfile`: identitas stabil, slug, kategori, status aktif/arsip, urutan tampilan, dan pointer draft/published revision.
- `TeamMemberProfileRevision`: snapshot immutable dari nama tampilan, jabatan, statistik editorial, spesialisasi, biografi, sertifikasi, serta referensi media.
- Relasi media revision menggunakan pola owner/revision media yang eksplisit dan purpose `CMS_CONTENT`; jangan menyimpan binary pada PostgreSQL.
- Kontak WhatsApp resmi berada pada snapshot `SiteConfigurationRevision` yang sedang dipublikasikan; bukan source/draft SiteConfiguration dan tidak disalin ke setiap profil. Jika belum ada snapshot published atau nomor resmi belum tersedia, API mengembalikan `cta: null`.
- Sumber heading, pengantar, dan statistik editorial Team Directory ditetapkan pada CMS Page template `TEAM_DIRECTORY` di `PageRevision.contentSnapshot`; tidak disimpan pada SiteConfigurationRevision dan tidak memerlukan aggregate/tabel baru. `GET /public/team-members` hanya mengembalikan kartu profil yang ACTIVE/published. Statistik tidak dihitung dari Booking, Departure, atau Review. Struktur field halaman: `content.title: string` wajib; `content.intro: string | null` opsional; `content.teamSummary: { totalMembers?: integer >= 0, totalTrips?: integer >= 0, averageRating?: number 0..5 } | null` opsional. Semua nilai teamSummary adalah editorial dan tidak otomatis berubah ketika profile/Booking berubah.

### 4.1 Kontrak field dan sumber kebenaran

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

Nama tabel/field final, FK, unique constraint, index, migration, dan Prisma model sudah ditetapkan secara additive pada PR #137. Pada branch PR #137, service TeamMemberProfile dan route Admin/Public telah diimplementasikan, termasuk preview metadata dan streaming media draft. CMS Page runtime untuk template `TEAM_DIRECTORY` juga tersedia untuk create/draft/preview/publish/unpublish/rename-slug dan public read. Perubahan belum masuk `main`. Yang masih belum tersedia adalah UI Admin/website, verifikasi adapter storage pada staging, role mapping deployment, dan E2E lintas upload–scan–variant–association–publish–public delivery.

## 5. Kontrak API target

Path berikut telah diimplementasikan pada branch PR #137 dan menjadi kontrak runtime yang harus direkonsiliasi dengan OpenAPI/API contract. Setiap save draft membuat revision immutable baru; `expectedRevisionId` harus sama dengan current draft pointer (null jika belum ada draft). Publish memakai ID draft yang akan dipublikasikan, atau ID published pointer yang sama untuk mengaktifkan kembali profil INACTIVE; unpublish memakai `expectedPublishedRevisionId` agar tidak menurunkan revision yang sudah berubah.
- `GET /public/pages/{teamDirectorySlug}`: snapshot Page published dengan `templateKey=TEAM_DIRECTORY`, heading, intro, dan teamSummary editorial.
- `GET /public/team-members`: kartu profil ACTIVE/published saja, filter kategori, pagination, dan urutan tampilan; tidak mengembalikan header/intro/teamSummary.

Admin mengubah heading/intro/teamSummary melalui CMS Page create/draft/publish yang sudah ada; Admin mengubah kartu melalui TeamMemberProfile endpoints. Tidak ada endpoint atau aggregate konfigurasi direktori baru.
- `GET /public/team-members/{slug}`: detail profil published beserta safe media delivery reference dan CTA metadata.
- `GET /admin/team-members`: daftar sumber/draft/published sesuai permission.
- `POST /admin/team-members/{id}/preview`: merender revision ID eksplisit untuk actor CMS berizin `cms.team_member.preview`; wajib session, resource-scope check, dan `Cache-Control: no-store`. Draft media hanya dapat dilihat melalui MediaDeliveryService Admin yang terotorisasi, berumur pendek, dan no-store; preview tidak menerbitkan URL media publik, storage key, atau tautan anonim/shareable.
- `POST /admin/team-members`: membuat profil dan revision draft.
- `PUT /admin/team-members/{id}/draft`: membuat/memperbarui draft dengan `expectedRevisionId` dan optimistic concurrency.
- `POST /admin/team-members/{id}/publish`: memublikasikan revision setelah validasi field dan media.
- `POST /admin/team-members/{id}/unpublish`: menerima `expectedPublishedRevisionId`, mengubah status aggregate menjadi INACTIVE, dan menghentikan paparan publik tanpa menghapus published pointer/histori.
- `POST /admin/team-members/{id}/archive`: menerima alasan dan expected version, mengubah status menjadi ARCHIVED tanpa menghapus revision/audit; status ARCHIVED terminal pada V1.
- `PUT /admin/team-members/order`: menyimpan `sortOrder` pada aggregate secara tervalidasi dan idempoten; tidak membuat revision konten.

Semua endpoint Admin memerlukan session dan permission eksplisit. Public endpoint hanya mengembalikan published snapshot; tidak pernah mengembalikan draft, private phone, data staf internal, audit metadata, atau storage key.

## 6. Permission dan audit

Permission target:
- `cms.team_member.read`
- `cms.team_member.preview`
- `cms.team_member.create`
- `cms.team_member.update`
- `cms.team_member.publish`
- `cms.team_member.archive`
- `cms.team_member.reorder`

Permission `cms.team_member.*` telah didaftarkan melalui migration permission catalog pada branch PR #137. Migration tersebut tidak otomatis memberikan permission kepada role apa pun. Pemetaan ke Owner/Admin harus dilakukan melalui role seed deployment yang dikelola terpisah dan diverifikasi sebelum akses produksi diberikan. Preview dipisahkan dari read: permission read tidak otomatis memberi akses preview draft. Mutasi dan publikasi dicatat dalam AuditEvent dengan actor, resource, revision, waktu, dan hasil. Akses media mengikuti permission/media scope CMS; tidak ada akses binary hanya karena pengguna dapat membaca profil.

## 7. Keamanan, privasi, dan konten

- Hanya data profesional yang memang disetujui untuk publikasi boleh masuk published snapshot.
- Jangan memasukkan NIK, alamat rumah, tanggal lahir, nomor telepon pribadi, data kesehatan, kontak darurat, dokumen identitas, atau informasi sensitif lain.
- Klaim APGI/asosiasi, sertifikasi, gelar, jabatan akademik, pengalaman, trip count, rating, dan review harus diperiksa Admin sebelum publikasi.
- Rating/review V1 adalah editorial/manual. Tidak ada review submission pelanggan, verifikasi transaksi, moderasi review, atau perhitungan rating otomatis.
- Rich text dibatasi pada format aman yang di-allowlist; sanitasi saat penyimpanan/rendering; tidak menerima script, embed arbitrer, atau HTML bebas.
- Foto memakai pipeline upload quarantine, validasi MIME/ukuran, scanner, CLEAN state, dan public delivery revision-bound dari SG-008.
- Slug unik dan aman; output memakai encoding; filter/search tidak boleh membocorkan draft.
- Unpublish/arsip menghapus paparan publik dan memicu cache invalidation, tetapi tidak menghapus histori audit/revision yang masih direferensikan.

## 8. Acceptance criteria V1

1. Pengunjung dapat melihat daftar profil published dan memfilter kategori yang memiliki profil.
2. Pengunjung dapat membuka detail profil berdasarkan slug.
3. Field opsional kosong disembunyikan; klaim/statistik tidak dibuat otomatis.
4. Admin dapat membuat, mengubah, mengurutkan, publish, unpublish, dan archive profil melalui Admin Dashboard sesuai permission.
5. Draft tidak dapat diakses melalui endpoint publik atau cache publik.
6. Foto hanya tampil jika MediaAsset CLEAN, PUBLIC, purpose CMS_CONTENT, dan terikat pada TeamMemberProfileRevision published yang ditunjuk published pointer dari profil ACTIVE. URL delivery tidak boleh diterbitkan untuk draft, inactive, archived, atau revision superseded.
7. CTA menggunakan nomor resmi NUN dan pesan khas NUN yang menyebut nama profil aktif saja; `roleLabel` tidak dimasukkan ke pesan WhatsApp.
8. CTA hanya membuka WhatsApp; tidak membuat booking, request record, capacity allocation, payment, atau assignment.
9. Profil publik tidak mengungkap data pribadi dan tidak menciptakan akun/role Identity.
10. CrewProfile/DepartureCrewRosterEntry tetap menjadi sumber data roster operasional dan tidak digabung dengan katalog profil publik.
11. Perubahan publish/unpublish, pengurutan, dan pengelolaan profil tercatat audit dan aman terhadap concurrent edit. Reorder menginvalidasi cache direktori; publish/unpublish/archive menginvalidasi cache direktori dan detail terkait. Perubahan SiteConfiguration yang mengganti nomor WhatsApp resmi juga menginvalidasi cache detail profil karena CTA bergantung pada published SiteConfigurationRevision.
12. Preview revision hanya tersedia untuk actor terautentikasi dengan permission preview dan selalu `no-store`; draft tidak boleh masuk CDN/public cache atau menghasilkan public media URL.
13. Cache publik menggunakan revision TeamMemberProfile yang dipublikasikan serta versi direktori untuk hasil list; cache detail juga memperhitungkan revision SiteConfiguration yang memasok kontak CTA. Publish/unpublish/archive/reorder dan publish SiteConfiguration mengirim Outbox event untuk invalidasi idempoten; unpublish/archive harus menghasilkan 404 setelah invalidasi, bukan menyajikan cache lama.
14. Test meliputi permission deny, draft isolation, media rejection, slug collision, XSS/rich-text sanitization, invalid WhatsApp configuration, URL encoding, dan tidak adanya efek samping Booking.
15. TEAM_DIRECTORY title/intro/teamSummary berasal dari published CMS PageRevision, sedangkan GET /public/team-members hanya mengembalikan profile cards; kedua published sources tidak saling mengubah.

## 9. Di luar V1

- Rating dan review yang dikirim pelanggan.
- Statistik trip/review otomatis dari Booking atau Departure.
- Kalender ketersediaan guide, shift, absensi, atau pengelolaan SDM.
- Booking/request guide di dalam Core, pemilihan guide sebagai resource capacity, assignment otomatis, dan komisi.
- Chat internal, WhatsApp API automation, delivery/read receipt, atau notifikasi otomatis.
- Verifikasi sertifikasi melalui integrasi pihak ketiga.
- Portal akun publik bagi guide untuk mengelola profil sendiri.

## 10. Dependensi dan status implementasi

Modul memerlukan perubahan lintas Product, Domain, Database, API, CMS Application, Authorization, Media, Frontend integration, Testing, dan Readiness. Schema `main` sebelumnya hanya memiliki CrewProfile operasional; PR #137 kini menambahkan aggregate profil publik berversi secara additive. Karena itu:
- Jangan menyimpan profil publik langsung ke CrewProfile hanya demi menghindari migration.
- Jangan membuat asumsi bahwa Page CMS generic otomatis memenuhi kebutuhan profil terstruktur, filter, urutan, dan revision lifecycle.
- Migration additive dan Prisma model berada di PR #137; CI harus membuktikan schema, FK, trigger, dan SQL behavior pada exact HEAD.
- Runtime Admin/Public, revision lifecycle, preview, asosiasi media, public delivery gate, cache invalidation event, permission catalog, audit, dan CMS Page `TEAM_DIRECTORY` backend telah tersedia pada branch PR #137. Sisa acceptance mencakup role mapping deployment yang diverifikasi, UI Admin/website, E2E upload-to-public-delivery, serta bukti provider/staging. PR tidak boleh dinyatakan selesai hanya berdasarkan unit test, PostgreSQL lifecycle integration, dan SQL behavior assertions.
