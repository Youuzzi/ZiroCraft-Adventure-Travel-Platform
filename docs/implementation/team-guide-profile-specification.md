# Spesifikasi Modul Profil Tim dan Pemandu — V1

> Status: tambahan scope V1 yang disetujui Owner untuk ZiroCraft Core / NUN ADVENTURE pada 10 Desember 2026. Spesifikasi ini merupakan rancangan Docs-First; bukan bukti schema, API, UI, atau runtime sudah tersedia. Tidak mengubah keputusan operasional bahwa roster penugasan kru per Departure tetap sederhana dan koordinasinya dilakukan di luar Core.

## 1. Tujuan

Modul Profil Tim dan Pemandu menyediakan direktori publik anggota tim operator perjalanan beserta halaman detail profil. Pengunjung dapat mengenali orang yang mendampingi perjalanan, melihat pengalaman/keahlian/kredensial yang dipublikasikan, lalu menghubungi NUN untuk berkonsultasi mengenai rencana Private Trip bersama anggota tim yang dipilih.

Modul ini adalah katalog profil publik dan konten terstruktur yang dikelola melalui Admin Dashboard. Modul bukan sistem HR, bukan akun kru, bukan penjadwalan ketersediaan, dan bukan sistem pemesanan/penugasan guide.

## 2. Cakupan V1

### 2.1 Halaman publik daftar tim

Kode kategori kanonis: `GUIDE`, `ASSISTANT`, `PORTER`, `DOCUMENTER`, dan `ADMIN`; label UI Bahasa Indonesia/brand dapat diubah melalui registry terkontrol tanpa mengubah kode penyimpanan.

- Route publik berupa halaman daftar anggota tim dengan judul, pengantar, dan statistik ringkas tim yang dapat diisi Admin.
- Kategori/filter awal: Guide, Asisten, Porter, Dokumenter, dan Admin. Kategori yang tidak memiliki profil aktif/published tidak perlu ditampilkan sebagai filter yang dapat dipilih.
- Kartu profil menampilkan foto utama, nama, label jabatan/peran, ringkasan pengalaman (tahun atau durasi sesuai format tampilan), jumlah trip yang ditangani, dan rating/ringkasan ulasan jika diisi.
- Kartu dapat menampilkan spesialisasi ringkas dan membuka halaman detail berdasarkan slug.
- Urutan tampilan ditentukan Admin. Profil nonaktif, draft, atau unpublished tidak muncul di halaman publik.
- Angka agregat tim seperti total anggota, total trip, dan rata-rata rating merupakan nilai editorial yang diinput Admin pada V1, bukan hasil agregasi transaksi atau review otomatis.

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
- CTA untuk menghubungi NUN dan mendiskusikan Private Trip bersama anggota tim tersebut.

Semua field bersifat opsional kecuali nama, slug, kategori, dan status publikasi. UI menyembunyikan field yang kosong; tidak menampilkan angka nol atau klaim default seolah-olah fakta. Jika rating diisi, nilainya 0–5 dan jumlah review bilangan bulat tidak negatif; trip count juga bilangan bulat tidak negatif. Tahun mulai pengalaman harus valid dan tidak berada di masa depan. Backend tidak menghitung rating atau pengalaman dari transaksi.

### 2.3 Pengelolaan melalui Admin Dashboard

- Admin yang berizin dapat membuat, mengedit, mengurutkan, memublikasikan, menurunkan publikasi, mengarsipkan, dan mengaktifkan/menonaktifkan profil.
- Form memakai field terstruktur; bukan page builder dan bukan arbitrary HTML.
- Perubahan profil mengikuti draft/published revision agar perubahan konten tidak mengubah halaman publik sebelum dipublikasikan.
- Admin mengunggah foto melalui Media SG-008 dengan purpose CMS_CONTENT. Media harus CLEAN, PUBLIC, dan terikat ke revision profil sebelum tampil publik.
- Admin bertanggung jawab atas kebenaran klaim pengalaman, jumlah trip, rating, ulasan, sertifikasi, keanggotaan, dan izin publikasi foto/biodata.
- Nomor WhatsApp tujuan berasal dari kontak resmi instalasi/site configuration, bukan nomor pribadi anggota tim. Nomor kontak tidak disediakan oleh input profil publik.

## 3. CTA WhatsApp — bukan booking

Tombol pada halaman detail menggunakan label berbahasa NUN, **“Konsultasi Private Trip”**. CTA membuka WhatsApp ke nomor resmi NUN dengan pesan awal yang dibuat Core dan disesuaikan dengan identitas profil yang sedang dibuka.

Pesan awal V1 (template awal milik NUN; bukan salinan referensi):

> Halo NUN ADVENTURE, saya ingin konsultasi mengenai rencana Private Trip bersama **[Nama Anggota Tim] | [Jabatan/Peran]**.  
>   
> Berikut gambaran perjalanan yang ingin saya rencanakan:  
> - Tujuan/gunung:  
> - Tanggal rencana:  
> - Jumlah peserta:  
> - Durasi perjalanan:  
>   
> Mohon arahan dan informasi lebih lanjut. Terima kasih!

Ketentuan:
- Nama dan label jabatan/peran anggota tim diisi dari profil published yang sedang dibuka; contoh format tampilan: `Muhammad Rifqi Maulana | Owner`.
- Teks pesan merupakan template milik ZiroCraft/NUN, bukan salinan teks operator referensi. Perubahan template dilakukan melalui konfigurasi versi yang dikontrol, bukan parameter bebas dari URL.
- Nomor WhatsApp adalah kontak resmi NUN yang telah diverifikasi saat onboarding.
- URL WhatsApp dibentuk dengan encoding parameter yang benar; nomor tujuan dan isi pesan tidak boleh berasal dari input query pengunjung.
- CTA hanya membuka aplikasi/situs WhatsApp. Core tidak membuat Booking, PrivateTripRequest, Offer, capacity hold, pembayaran, atau penugasan guide.
- Tidak ada webhook atau callback yang menganggap pesan WhatsApp telah dikirim/dibaca/diterima.
- Jika nomor resmi belum dikonfigurasi, CTA disembunyikan atau tampilkan fallback kontak resmi yang telah disetujui; jangan membuat nomor contoh.

## 4. Batas data dan domain

Profil publik anggota tim bukan CrewProfile operasional dan bukan User/Role Identity. Satu orang dapat memiliki profil publik tanpa memiliki akun Admin. Penugasan pada Departure tetap menggunakan CrewProfile dan DepartureCrewRosterEntry sesuai spesifikasi SG-004; data profil publik tidak otomatis menugaskan orang ke suatu Departure.

Untuk menjaga riwayat publikasi dan penggunaan ulang lintas klien, rancangan persistence menggunakan aggregate khusus:
- `TeamMemberProfile`: identitas stabil, slug, kategori, status aktif/arsip, urutan tampilan, dan pointer draft/published revision.
- `TeamMemberProfileRevision`: snapshot immutable dari nama tampilan, jabatan, statistik editorial, spesialisasi, biografi, sertifikasi, serta referensi media.
- Relasi media revision menggunakan pola owner/revision media yang eksplisit dan purpose `CMS_CONTENT`; jangan menyimpan binary pada PostgreSQL.
- Kontak WhatsApp resmi berada pada SiteConfiguration/konfigurasi kontak instalasi yang sudah menjadi sumber kebenaran; tidak disalin ke setiap profil.
- Statistik tim agregat dapat berada pada SiteConfigurationRevision atau konfigurasi halaman yang sesuai; bukan hasil query transaksi pada V1.

Nama tabel/field final, FK, unique constraint, index, migration, dan Prisma model harus ditetapkan pada rekonsiliasi schema lanjutan. Jangan mengklaim entitas tersebut sudah tersedia pada `main`.

## 5. Kontrak API target

Path berikut merupakan target kontrak dan harus diselaraskan dengan convention API V1/OpenAPI:
- `GET /public/team-members`: daftar profil published, filter kategori, pagination, dan urutan tampilan.
- `GET /public/team-members/{slug}`: detail profil published beserta safe media delivery reference dan CTA metadata.
- `GET /admin/team-members`: daftar sumber/draft/published sesuai permission.
- `POST /admin/team-members`: membuat profil dan revision draft.
- `PUT /admin/team-members/{id}/draft`: membuat/memperbarui draft dengan `expectedRevisionId` dan optimistic concurrency.
- `POST /admin/team-members/{id}/publish`: memublikasikan revision setelah validasi field dan media.
- `POST /admin/team-members/{id}/unpublish`: menghentikan paparan publik tanpa menghapus histori.
- `POST /admin/team-members/{id}/archive`: arsipkan profil sesuai aturan referensial/historis.
- `PUT /admin/team-members/order`: menyimpan urutan tampilan secara tervalidasi dan idempoten.

Semua endpoint Admin memerlukan session dan permission eksplisit. Public endpoint hanya mengembalikan published snapshot; tidak pernah mengembalikan draft, private phone, data staf internal, audit metadata, atau storage key.

## 6. Permission dan audit

Permission target:
- `cms.team_member.read`
- `cms.team_member.create`
- `cms.team_member.update`
- `cms.team_member.publish`
- `cms.team_member.archive`
- `cms.team_member.reorder`

Permission katalog adalah rancangan, belum dianggap terdaftar pada runtime. Mutasi dan publikasi dicatat dalam AuditEvent dengan actor, resource, revision, waktu, dan hasil. Akses media mengikuti permission/media scope CMS; tidak ada akses binary hanya karena pengguna dapat membaca profil.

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
6. Foto hanya tampil jika MediaAsset CLEAN, PUBLIC, purpose CMS_CONTENT, dan terikat pada revision published.
7. CTA menggunakan nomor resmi NUN dan pesan khas NUN yang menyebut nama serta jabatan/peran profil aktif.
8. CTA hanya membuka WhatsApp; tidak membuat booking, request record, capacity allocation, payment, atau assignment.
9. Profil publik tidak mengungkap data pribadi dan tidak menciptakan akun/role Identity.
10. CrewProfile/DepartureCrewRosterEntry tetap menjadi sumber data roster operasional dan tidak digabung dengan katalog profil publik.
11. Perubahan publish/unpublish, pengurutan, dan pengelolaan profil tercatat audit dan aman terhadap concurrent edit.
12. Test meliputi permission deny, draft isolation, media rejection, slug collision, XSS/rich-text sanitization, invalid WhatsApp configuration, URL encoding, dan tidak adanya efek samping Booking.

## 9. Di luar V1

- Rating dan review yang dikirim pelanggan.
- Statistik trip/review otomatis dari Booking atau Departure.
- Kalender ketersediaan guide, shift, absensi, atau pengelolaan SDM.
- Booking/request guide di dalam Core, pemilihan guide sebagai resource capacity, assignment otomatis, dan komisi.
- Chat internal, WhatsApp API automation, delivery/read receipt, atau notifikasi otomatis.
- Verifikasi sertifikasi melalui integrasi pihak ketiga.
- Portal akun publik bagi guide untuk mengelola profil sendiri.

## 10. Dependensi dan status implementasi

Modul memerlukan perubahan lintas Product, Domain, Database, API, CMS Application, Authorization, Media, Frontend integration, Testing, dan Readiness. Schema saat ini memiliki CrewProfile operasional, tetapi belum memiliki aggregate profil publik berversi yang sesuai. Karena itu:
- Jangan menyimpan profil publik langsung ke CrewProfile hanya demi menghindari migration.
- Jangan membuat asumsi bahwa Page CMS generic otomatis memenuhi kebutuhan profil terstruktur, filter, urutan, dan revision lifecycle.
- Tambahkan schema/migration secara additive setelah audit Docs-First menyelesaikan nama field, constraints, media association, dan migration preflight.
- Implementasi runtime tetap menunggu selesainya gerbang Docs-First dan otorisasi implementasi berikutnya.
