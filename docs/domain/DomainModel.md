# Model Domain dan Aturan Transaksi

> Dokumen ini menjadi sumber utama model domain V1: aggregate, entity, lifecycle, relasi, kepemilikan data, invariant, dan batas transaksi. [Database Schema](../database/DatabaseSchema.md) memiliki struktur fisik; [Kontrak API](../api/APIContracts.md) memiliki endpoint dan DTO; [Operasional Runtime](../runtime/RuntimeOperations.md) menjelaskan pelaksanaan kontrak pada runtime.

## Tujuan dan batas model

Model ini menerjemahkan kebutuhan produk dan alur bisnis menjadi domain, entitas, relasi, dan aturan kepemilikan data. Backend menggunakan modular monolith dengan satu PostgreSQL database untuk setiap instalasi klien.

Setiap instalasi klien berdiri sendiri. Karena itu, tabel bisnis tidak memerlukan kolom tenant_id untuk memisahkan pelanggan antarinstalasi. Pemisahan dilakukan pada tingkat deployment, database, kredensial, dan secret. Jika suatu instalasi kelak membutuhkan beberapa badan usaha atau cabang internal, kebutuhan tersebut harus dimodelkan sebagai organisasi/unit operasional di dalam instalasi, bukan diasumsikan sebagai multi-tenant SaaS.

## Aturan desain data

1. Setiap entitas memiliki satu domain pemilik yang berwenang mengubahnya.
2. Modul lain membaca data melalui kontrak aplikasi yang disediakan pemilik; tidak menulis langsung ke tabel domain lain.
3. Relasi lintas domain menggunakan identifier dan kontrak yang stabil.
4. Data transaksi menyimpan snapshot nilai penting pada saat transaksi dibuat. Perubahan katalog atau harga tidak mengubah transaksi historis.
5. Fakta pembayaran, keputusan verifikasi, refund, dan penyesuaian keuangan harus dapat ditelusuri.
6. Status pemesanan, kewajiban pembayaran, bukti transfer, dan transaksi pembayaran merupakan konsep berbeda.
7. Data publik yang dapat diedit dipisahkan dari data operasional dan data pribadi.
8. Penghapusan fisik tidak digunakan untuk menghapus jejak keuangan atau audit yang harus dipertahankan. Kebijakan arsip dan retensi ditentukan per jenis data.
9. Nama tabel, enum, kolom, dan tipe identifier final diputuskan pada desain skema. UUID menjadi kandidat identifier internal; kode pemesanan yang dapat dibaca manusia harus terpisah dari primary key.

## Peta domain dan pemilik data

| Domain                   | Data yang dimiliki                                                                                                                                   | Batas tanggung jawab                                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and Access      | Akun staf, role, permission, sesi, MFA, recovery                                                                                                     | Autentikasi dan keputusan otorisasi; bukan profil kru atau status bisnis                                                                                              |
| CMS                      | Halaman, artikel legacy, FAQ, navigasi, galeri, profil tim/pemandu publik, publikasi                                                                 | Konten dan status publikasi; termasuk profil profesional publik yang bukan data roster operasional; memiliki konten, revisi, dan relasi media                         |
| Media                    | MediaAsset/MediaAssetUploadIntent, metadata dan siklus hidup penyimpanan, scanner, delivery, deletion latches                                        | Kemampuan penggunaan aset bersama; CMS/Catalog/Payment/Refund/Finance menggunakan antarmuka Media bertipe, tetapi tetap memiliki sumber data dan relasi masing-masing |
| Destination Catalog      | Destinasi, produk perjalanan, klasifikasi pengalaman, itinerary, fasilitas, persyaratan                                                              | Informasi produk yang ditawarkan                                                                                                                                      |
| Pricing                  | Paket publik, titik kumpul yang dapat dipilih, add-on, aturan harga, dan kalkulasi harga                                                             | Sumber harga standar dan kalkulasi; tidak memiliki lifecycle Booking/quotation                                                                                        |
| Scheduling               | Keberangkatan, kapasitas, ketersediaan, alokasi kapasitas                                                                                            | Satu-satunya pemilik kapasitas keberangkatan                                                                                                                          |
| Booking                  | Pemesan, peserta, permintaan dan penawaran Private Trip, snapshot harga/kebijakan, pemesanan, transisi status                                        | Siklus hidup pemesanan dan kesepakatan komersial khusus                                                                                                               |
| Payment                  | Tagihan/kewajiban, instruksi Midtrans, callback/Get Status, exception receipt, transaksi yang diakui, refund, dan rekonsiliasi Admin atas dana nyata | Fakta dan status pembayaran; PaymentSubmission/PaymentVerification hanya ekstensi generik pembayaran manual, bukan alur NUN V1                                        |
| Operations               | Manifest, checklist, pelaksanaan perjalanan, penugasan                                                                                               | Pelaksanaan perjalanan, bukan status pembayaran                                                                                                                       |
| Crew                     | CrewProfile dan data kualifikasi operasional                                                                                                         | Identitas kru untuk roster/operasi; bukan sumber profil publik CMS dan tidak memberi hak login                                                                        |
| Team Profile (CMS-owned) | Profil publik anggota tim/pemandu, kategori, biografi, statistik editorial, spesialisasi, kredensial, media, dan revision                            | Direktori publik dan halaman detail; tidak mengelola HR, booking guide, ketersediaan, atau penugasan                                                                  |
| Finance                  | Kategori biaya, biaya, penyesuaian, rekonsiliasi dan laporan yang disepakati                                                                         | Pencatatan biaya dan pelaporan; tidak mengubah fakta Booking/Payment                                                                                                  |
| Notification             | Template, permintaan pengiriman, hasil pengiriman                                                                                                    | Pengiriman pesan setelah perubahan domain berhasil                                                                                                                    |
| Audit                    | Catatan tindakan dan perubahan sensitif                                                                                                              | Jejak audit yang tidak menjadi sumber kebenaran status domain                                                                                                         |

Domain tersebut merupakan batas tanggung jawab logis di dalam aplikasi API. Tidak berarti setiap domain harus menjadi package terpisah sejak hari pertama.

Pada sisi aplikasi internal, seluruh domain diakses melalui satu Admin Dashboard. CMS, Booking, Payment, Operations, Crew, dan Finance adalah modul peer dengan batas domain dan permission masing-masing. Finance tidak berada di bawah CMS dan tidak memiliki subdomain/aplikasi tersendiri pada V1. Akses Finance harus diperiksa backend secara independen. Lihat [arsitektur website publik, admin, dan Finance](../architecture/SystemArchitecture.md).

## Katalog entitas konseptual

### Identitas dan Akses

| Entitas        | Fungsi dan relasi utama                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User           | Akun staf instalasi; memiliki banyak sesi dan dapat diberi banyak role                                                                                          |
| Role           | Kelompok izin aplikasi; role manusia aktif V1 hanya `OWNER` dan `ADMIN`. Skema generik tetap mendukung role tambahan di masa depan melalui migration terkontrol |
| Permission     | Aksi spesifik yang dapat diberikan kepada role                                                                                                                  |
| UserRole       | Relasi User dan Role                                                                                                                                            |
| RolePermission | Relasi Role dan Permission                                                                                                                                      |
| Session        | Sesi autentikasi milik User; dapat dicabut                                                                                                                      |
| MfaCredential  | Faktor MFA yang terikat ke User                                                                                                                                 |
| RecoveryCode   | Kode pemulihan sekali pakai yang disimpan dalam bentuk hash                                                                                                     |

Role aplikasi tidak sama dengan jabatan organisasi, area kerja, kategori direktori tim, atau penugasan lapangan. Pada V1 hanya `OWNER` dan `ADMIN` yang merupakan role keamanan manusia aktif; Finance, Content Editor, Operations, Guide, Assistant, Porter, dan Dokumenter bukan role keamanan V1. `SYSTEM_WORKER` adalah workload principal non-manusia, bukan role staf. Penambahan role spesialis di masa depan memerlukan keputusan scope dan migration versioned.

### CMS dan Media

| Entitas                        | Fungsi dan relasi utama                                                                                                                                                                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page                           | Halaman terkelola dengan slug, metadata, dan status publikasi                                                                                                                                                                                                                   |
| PageRevision                   | Riwayat revisi konten halaman; relasi ke Page dan aktor editor                                                                                                                                                                                                                  |
| Article                        | Model schema yang tersedia untuk artikel/blog; **bukan fitur CMS/public API V1** sampai lifecycle revision dan cakupannya disetujui melalui perubahan scope                                                                                                                     |
| ArticleCategory                | Model schema kategori artikel; tidak ada endpoint pengelolaan/publikasi artikel pada V1                                                                                                                                                                                         |
| FaqItem                        | Pertanyaan dan jawaban yang dapat dikelompokkan                                                                                                                                                                                                                                 |
| NavigationMenu                 | Kelompok menu Header atau Footer yang dikelola independen dan diproyeksikan ke satu published SiteConfiguration snapshot                                                                                                                                                        |
| NavigationItem                 | Item mandiri dalam daftar datar; Owner dapat mengubah label/target/urutan, menambah, menonaktifkan/menyembunyikan, atau menghapus item; target `PAGE` harus Page published, `URL` harus absolut HTTP/HTTPS, dan `SYSTEM_ROUTE` harus key yang di-allowlist (V1: `TRIP_CATALOG`) |
| GalleryAlbum                   | Kumpulan media galeri                                                                                                                                                                                                                                                           |
| GalleryItem                    | Media dan urutan tampil pada album                                                                                                                                                                                                                                              |
| MediaAsset                     | Metadata berkas, storage key, tipe, ukuran, checksum, visibilitas, status pemindaian, serta delivery/deletion lifecycle latches                                                                                                                                                 |
| MediaAssetUploadIntent         | Otorisasi/klaim unggahan satu kali untuk target sumber daya bertipe; target REFUND_PROOF bertipe tersedia pada PaymentExceptionReturnPayoutAttempt dan RefundPayoutException; intent CLAIMED bukan orphan cleanup candidate                                                     |
| SlugRedirect                   | Pemetaan slug lama ke tujuan baru untuk menjaga tautan yang sudah dibagikan                                                                                                                                                                                                     |
| TeamMemberProfile              | Identitas stabil, slug, kategori, status, urutan, pointer draft/revisi yang telah diterbitkan profil publik                                                                                                                                                                     |
| TeamMemberProfileRevision      | Snapshot tidak dapat diubah biodata, jabatan, statistik editorial, spesialisasi, biografi, sertifikasi, dan referensi media profil                                                                                                                                              |
| TeamMemberProfileRevisionMedia | Referensi tidak dapat diubah foto utama/galeri ke MediaAsset CMS_CONTENT untuk revision profil                                                                                                                                                                                  |

Berkas media disimpan di object storage atau penyimpanan berkas yang ditetapkan kemudian; PostgreSQL menyimpan metadata dan referensi storage, bukan isi biner berkas berukuran besar. Bukti pembayaran tidak menggunakan jalur media publik.

Batas kepemilikan lintas modul: MediaModule adalah owner MediaAsset dan MediaAssetUploadIntent beserta metadata/lifecycle storage, penguncian versi objek, scanner, delivery, dan deletion latches. CMS hanya memiliki Page/SiteConfiguration/TeamMemberProfile/Gallery relasi media dan mengakses asset melalui typed Media application ports; Catalog, Payment, Refund, dan Finance juga mempertahankan relasi domain masing-masing tanpa menulis lifecycle MediaAsset.

**Header/Footer CMS lifecycle:** satu NavigationMenu untuk Header dan satu untuk Footer diprovision tepat satu kali ketika SiteConfiguration PRIMARY belum ada, dalam transaksi inisialisasi yang sama dengan seluruh item awal. Jika konfigurasi sudah ada, provisioning no-op dan tidak memperbaiki/mengisi ulang menu/item yang hilang. Setelah inisialisasi, source CMS menjadi sumber kebenaran dan bootstrap ulang tidak boleh mengubah, menghapus, atau membuat ulang perubahan Owner. SiteConfiguration menyimpan revision snapshot gabungan Header, Footer, headerNavigation, nullable headerCta, footerNavigation, FAQ, SEO default, dan kontak/sosial publik. pembacaan publik hanya menggunakan published pointer. Target Page draft/unpublished/deleted menghasilkan HTTP 404; navigation item dengan target Page yang tidak tersedia disembunyikan dari tampilan publik dan diberi warning di CMS tanpa menghapus source item. Item invalid yang dapat diisolasi tidak menggagalkan publish konten valid lainnya; kegagalan invariant snapshot fatal mempertahankan snapshot published lama.

Role aplikasi tidak sama dengan jabatan organisasi atau penugasan lapangan. Guide, Assistant, Porter, Documenter, Founder, Director, Manager, dan kategori Team Directory bukan otomatis User/Role keamanan aplikasi.

### Katalog Destinasi

| Entitas                     | Fungsi dan relasi utama                                                                                                                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Destination                 | Informasi tempat/destinasi yang dapat dihubungkan dengan satu atau lebih TravelProduct dan satu relasi media cover publik yang dikelola Catalog                                                                                                                          |
| ExperienceCategory          | Klasifikasi format/pengalaman seperti Camping atau One Day Trip. Nama resmi format perjalanan satu hari adalah One Day Trip; istilah atau label alternatif lain tidak digunakan sebagai nama produk.                                                                     |
| TravelProduct               | Identitas produk/routing stabil dengan draf aktif dan penunjuk revisi yang telah diterbitkan; tidak menyimpan konten publik yang dapat diubah sebagai sumber kebenaran                                                                                                   |
| TravelProductRevision       | Revision tidak dapat diubah berisi schemaVersion/templateVersion, editorial content, metadata SEO, pengaturan operasional peserta per Trip (`participantRequirements.registeredAddressRequired`), serta snapshot relasi dan tampilan komersial yang disalin saat publish |
| TravelProductRevisionReview | Bukti hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) bahwa reviewer telah memeriksa Preview halaman penuh dari satu revision draft tertentu; tidak berpindah ke revision berikutnya                                                                     |
| ProductDestination          | Relasi produk dan destinasi                                                                                                                                                                                                                                              |
| DestinationMedia            | Asosiasi satu media cover CATALOG_CONTENT dengan satu Destination; bukan sumber konten komersial atau galeri produk                                                                                                                                                      |
| ProductExperience           | Relasi produk dan kategori pengalaman                                                                                                                                                                                                                                    |
| ItineraryDay                | Urutan hari pada itinerary produk                                                                                                                                                                                                                                        |
| ItineraryItem               | Aktivitas/urutan dalam satu hari itinerary                                                                                                                                                                                                                               |
| ProductFacility             | Fasilitas yang termasuk atau tersedia                                                                                                                                                                                                                                    |
| ProductRequirement          | Persyaratan dan perlengkapan yang harus diketahui peserta                                                                                                                                                                                                                |
| ProductSafetyNotice         | Informasi keselamatan dan peringatan yang relevan                                                                                                                                                                                                                        |

Model partisipasi Open Trip/Private Trip disimpan sebagai atribut/jenis produk yang eksplisit. Kategori pengalaman seperti Camping dan One Day Trip adalah dimensi terpisah dari model partisipasi Open Trip/Private Trip. Gunakan hanya nama One Day Trip untuk format perjalanan satu hari. Jangan membuat satu enum gabungan yang mencampur model partisipasi dan kategori pengalaman.

### Pricing

Cakupan Pricing V1 meliputi harga paket per peserta, biaya tambahan Meeting Point per peserta, serta layanan pelengkap opsional yang melekat pada perjalanan. Harga paket tetap menjadi komponen dasar; Meeting Point menambah biaya dan tidak mengganti harga paket. Add-on hanya dihitung jika dipilih. Satuan penagihan ditentukan per Add-on sesuai jenisnya: PER_PARTICIPANT, PER_BOOKING, PER_UNIT, atau PER_GUIDE. Transportasi dan penginapan hanya dapat menjadi inclusion paket atau Add-on perjalanan yang dikonfigurasi Admin bila relevan. Kebutuhan tujuan di luar katalog ditangani NUN langsung melalui kanal resmi di luar sistem; tidak ada quotation khusus di dalam NUN V1. Tidak ada domain Merchandise/Inventory, EquipmentRental, Fleet/VehicleRental, rental kendaraan, atau pengelolaan penginapan mandiri pada model NUN ADVENTURE V1.

| Entitas                  | Fungsi dan relasi utama                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PricePackage             | Identitas paket harga standar publik A/B/C untuk TravelProduct; bukan satu baris harga untuk setiap rentang peserta. PrivateTripOffer quotation adalah legacy/deferred.                     |
| PackageInclusion         | Item fasilitas/layanan yang termasuk dalam satu PricePackage; dikelola sebagai daftar terurut dan diproyeksikan ke TravelProductRevision saat publish                                       |
| PackageExclusion         | Item fasilitas/layanan/biaya yang tidak termasuk dalam satu PricePackage; dikelola sebagai daftar terurut terpisah per PricePackage dan diproyeksikan ke TravelProductRevision saat publish |
| PricePackageTier         | Tier harga per peserta milik satu PricePackage, dengan rentang peserta inklusif dan nominal per peserta; tier dipilih backend dari participantCount dan tidak dipilih browser.              |
| MeetingPoint             | Titik kumpul yang dapat dipilih                                                                                                                                                             |
| PackageMeetingPointPrice | Eligibility Meeting Point untuk paket dan biaya tambahan per peserta; tidak menggantikan harga tier paket                                                                                   |
| AddOn                    | Layanan pelengkap perjalanan yang melekat pada TravelProduct/Booking; bukan barang dagangan atau aset sewaan                                                                                |
| ProductAddOn             | Add-on master yang tersedia untuk TravelProduct; menyimpan availability global, quantity bounds, dan legacy price_override tanpa mengubah maknanya                                          |
| ProductAddOnEligibility  | Eligibility eksplisit satu ProductAddOn untuk satu PricePackage + Departure pada TravelProduct yang sama; ketiadaan mapping berarti tidak eligible                                          |
| PriceCalculation         | Hasil kalkulasi sementara di memori; bukan entitas/tabel persisten                                                                                                                          |
| BookingPriceSnapshot     | Nilai dan rincian harga yang dibekukan pada Booking, dipetakan ke header dan baris snapshot                                                                                                 |

Setiap perubahan sumber Pricing yang memengaruhi penawaran publik hanya berlaku setelah TravelProductRevision baru dipublikasikan. Public catalog membaca harga/opsi dari revision tersebut; checkout memakai published snapshot yang sama lalu membekukan transaksi pada BookingPriceSnapshot. Availability Departure/capacity/booking window tetap merupakan status operasional terkini dan diperiksa terpisah. Kewajiban alamat adalah pengaturan operasional pada revision Trip, bukan atribut Destination; checkout membaca `participantRequirements.registeredAddressRequired` dari published snapshot server-side dan tidak menerima flag requirement dari client.

V1 tidak membuat tabel generik price_quotes dengan pasangan polimorfik context_type/context_id. PriceCalculation bersifat sementara di memori; harga publik Open Trip dan Private Trip katalog dibekukan ke BookingPriceSnapshot. Booking menyimpan PricePackageTier yang dipilih; PricePackage.base_amount/min/max merupakan ringkasan hasil turunan dari tier, bukan sumber quote. PrivateTripOffer/PrivateTripOfferLine adalah legacy/deferred dan bukan jalur harga V1. Harga per peserta dihitung dari paket/tier yang dipilih + biaya Meeting Point per peserta + Add-on terpilih sesuai unit Add-on yang telah disahkan. Untuk Open Trip, per peserta harga standar dijumlahkan dari harga paket + biaya Meeting Point + Add-on terpilih sesuai unit Add-on yang telah disahkan. Add-on yang tidak dipilih tidak memiliki baris BookingAddOn. Hindari referensi konteks polimorfik untuk relasi inti yang harus memiliki FK ke pemilik konteks.

AddOn V1 dibatasi pada layanan pelengkap perjalanan yang melekat pada produk. AddOn tidak memiliki stok, serial/unit aset, siklus sewa, atau proses pengembalian. Pricing unit yang disetujui: PER_PARTICIPANT, PER_BOOKING, PER_UNIT, dan PER_GUIDE. PER_PARTICIPANT memakai jumlah peserta yang membutuhkan layanan (0..participantCount), PER_BOOKING memakai quantity 1, sedangkan PER_UNIT/PER_GUIDE mengikuti batas minimum/maksimum Admin. Pelanggan tidak perlu memilih identitas peserta tertentu untuk Add-on per peserta. Hanya Add-on terpilih dengan ProductAddOn dan ProductAddOnEligibility aktif untuk paket + Departure yang dipilih yang menjadi BookingAddOn. BookingPriceSnapshot/lines membekukan Add-on, nama, pricing unit, quantity, unit amount, currency, dan subtotal. Seluruh nominal komersial NUN V1 adalah Rupiah bulat tanpa pecahan; gunakan numeric presisi, bukan floating point, dan currency internal selalu IDR. Pricing menghitung harga; Booking menyimpan kesepakatan komersial dan snapshot transaksi. V1 tidak menambahkan inventory, stok, atau subsistem pemenuhan.

### Scheduling

Scheduling V1 hanya mengelola keberangkatan produk perjalanan dan kapasitas peserta/rombongan. Domain ini bukan penjadwalan armada atau kendaraan.

| Entitas               | Fungsi dan relasi utama                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Departure             | Keberangkatan produk dengan tanggal/waktu, status, unit kapasitas, dan total kapasitas                                                                         |
| CapacityAllocation    | Catatan alokasi kapasitas yang terkait dengan pemesanan; unit kapasitas dan jumlah peserta disimpan terpisah                                                   |
| DepartureMeetingPoint | Titik kumpul yang tersedia untuk keberangkatan dan PricePackage tertentu; Meeting Point yang sama dapat tersedia pada beberapa paket dalam Departure yang sama |

Kapasitas dimiliki Scheduling, bukan Booking. Kapasitas setiap Departure dikonfigurasi Admin sebagai batas slot dan dihitung per peserta untuk Open Trip maupun Private Trip V1. Satu peserta memakai satu slot; pelepasan akibat FORFEITED selalu per peserta dan tidak menunggu seluruh Booking/cohort. Sistem menghitung jumlah peserta ACTIVE dan slot tersedia. Kapasitas bukan minimum peserta atau target keberangkatan: tidak ada konfigurasi minimum peserta, progres pemenuhan minimum, auto-cancel, atau auto-abort. Owner/NUN menentukan apakah Departure tetap berangkat dan berapa jumlah peserta yang dianggap cukup.

### Booking

| Entitas                             | Fungsi dan relasi utama                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Booker                              | Data kontak pemesan tamu; bukan akun login                                                                                                                                                             |
| PrivateTripRequest                  | Legacy/deferred persistence; bukan workflow Private Trip NUN V1. Permintaan tujuan khusus ditangani di luar sistem.                                                                                    |
| PrivateTripOffer                    | Legacy/deferred persistence; tidak menjadi sumber harga atau jalur konversi Booking Private Trip katalog publik NUN V1.                                                                                |
| PublicPrivateTripRequestAccessGrant | Legacy/deferred persistence; tidak diterbitkan pada alur pelanggan NUN V1.                                                                                                                             |
| PrivateTripOfferLine                | Legacy/deferred persistence; bukan rincian harga Booking Private Trip katalog publik V1.                                                                                                               |
| Booking                             | Pemesanan resmi dengan kode publik unik, satu produk perjalanan utama, satu jadwal, satu PricePackage, dan satu PricePackageTier untuk checkout katalog V1                                             |
| PublicBookingAccessGrant            | Persistence migrasi capability akses publik milik domain Booking: capability browser untuk membaca ringkasan aman dan menjalankan pembayaran pada satu Booking; token hanya disimpan dalam bentuk hash |
| BookingParticipant                  | Data peserta yang terikat pada Booking, termasuk `hiking_booking_code` opsional yang dapat dicatat Admin dalam scope Departure; bukan status legal atau departure gate                                 |
| BookingAddOn                        | Add-on untuk satu produk utama pada Booking                                                                                                                                                            |
| BookingPriceSnapshot                | Header rincian harga produk utama/add-on yang dibekukan pada Booking                                                                                                                                   |
| BookingPriceSnapshotLine            | Baris rincian harga pada snapshot Booking                                                                                                                                                              |
| BookingRefundPolicySnapshot         | Salinan aturan kebijakan refund yang berlaku saat Booking dibuat                                                                                                                                       |
| BookingStatusHistory                | Riwayat transisi status pemesanan                                                                                                                                                                      |
| IdempotencyRecord                   | Kunci dan hasil operasi mutatif lintas use case; primitive infrastruktur yang dipakai Booking, Payment, dan pekerja latar                                                                              |

Booking V1 memiliki satu produk perjalanan utama, satu Departure asal saat checkout, satu paket publik, satu PricePackageTier, satu BookingPriceSnapshot, satu BookingRefundPolicySnapshot bila kebijakan resmi tersedia, dan nol atau lebih Add-on. bookings.departure_id tetap menjadi Departure asal/snapshot checkout; setelah reschedule parsial, Departure aktif per peserta ditentukan oleh satu BookingParticipantDepartureAssignment ACTIVE per peserta. Satu Booking tetap satu aggregate komersial dan dapat memiliki peserta pada beberapa Departure tanpa child Booking. PrivateTripRequest/Offer tetap legacy/deferred; Booker tidak harus menjadi peserta. Pembelian beberapa produk utama dalam satu Booking ditunda. Booking PENDING_PAYMENT belum menjadi Booking operasional/manifest; setelah DP 50% atau FULL 100% terverifikasi, Booking menjadi CONFIRMED dan peserta/manifest dibaca menurut assignment aktif masing-masing. Peserta yang menjadi FORFEITED karena tidak melunasi sampai H-3 pukul 23.59 WIB kehilangan eligibility ikut/manifest dan collectible balance. Assignment serta capacity membership peserta tersebut dilepas atomik oleh Scheduling; satu slot peserta kembali ke Departure. Peserta lain pada Booking yang sama tidak terpengaruh.

### Payment

| Entitas                                       | Fungsi dan relasi utama                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PaymentObligation                             | Satu kewajiban agregat untuk total Booking resmi; tetap satu per Booking walaupun peserta berada pada Departure berbeda. Outstanding/paid-share dihitung per peserta dari snapshot dan ledger alokasi.                                                                                                                                                                                                                                                                                                                |
| PaymentAttempt                                | Upaya Midtrans untuk PaymentObligation dan tahap; FULL/DEPOSIT tetap aggregate. BALANCE dapat berscope aggregate (booking_participant_id NULL) atau satu peserta (booking_participant_id terisi), dengan amount dihitung backend.                                                                                                                                                                                                                                                                                     |
| PaymentInstruction                            | Legacy/general payment instruction persistence; tidak menjadi bukti pembayaran dan perlu direkonsiliasi terhadap PaymentAttempt sebelum runtime Midtrans diaktifkan.                                                                                                                                                                                                                                                                                                                                                  |
| PaymentSubmission                             | Generic ekstensi pembayaran manual untuk instalasi yang mengaktifkannya; bukan alur NUN V1 Midtrans dan tidak menerima unggah bukti pembayaran pelanggan pada instalasi NUN                                                                                                                                                                                                                                                                                                                                           |
| PaymentTransaction                            | Fakta dana terverifikasi pada PaymentObligation; FULL/DEPOSIT selalu aggregate, BALANCE dapat aggregate atau scoped ke satu BookingParticipant; tetap bagian satu obligation Booking.                                                                                                                                                                                                                                                                                                                                 |
| PaymentTransactionParticipantAllocation       | Ledger tidak dapat diubah yang mengalokasikan nominal setiap transaksi yang diakui kepada peserta berdasarkan snapshot harga/tahap; transaksi BALANCE scoped hanya dialokasikan kepada peserta yang dituju; tidak mengidentifikasi pengirim dana.                                                                                                                                                                                                                                                                     |
| PaymentAllocationAdjustment                   | Batch koreksi hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) bernilai bersih nol yang memindahkan alokasi antar peserta pada transaksi yang sama; tidak mengubah ledger sumber                                                                                                                                                                                                                                                                                                                       |
| PaymentException                              | Event/status Midtrans yang belum dapat diakui sebagai PaymentTransaction karena mismatch, duplikasi, pembayaran setelah cutoff/provider expiry, reversal, atau kondisi provider lain yang memerlukan pemeriksaan                                                                                                                                                                                                                                                                                                      |
| PaymentExceptionApplication (legacy/deferred) | Artefak schema historis untuk penerapan receipt secara manual; bukan aggregate/use case NUN V1 dan tidak boleh dipakai untuk membuat PaymentTransaction. Penghapusan fisik menunggu preflight data historis dan migrasi forward-only                                                                                                                                                                                                                                                                                  |
| PaymentExceptionReturnPayoutAttempt           | Percobaan transfer RETURN_FUNDS yang dimiliki PaymentException; status PENDING/UNKNOWN/SUCCEEDED/FAILED, UNKNOWN menahan percobaan ulang, dan SUCCEEDED harus terhubung satu-ke-satu ke PaymentExceptionResolution RETURN_FUNDS; bukti REFUND_PROOF terikat ke attempt yang sama; attempt bukan sumber pencairan dana                                                                                                                                                                                                 |
| PaymentExceptionResolution                    | Catatan hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) untuk RETURN_FUNDS, CLOSE_DUPLICATE, atau CLOSE_INVALID; RETURN_FUNDS hanya setelah attempt sukses dan terhubung satu-ke-satu melalui FK; proof_media_asset_id menunjuk REFUND_PROOF yang terikat ke PaymentExceptionReturnPayoutAttempt yang sama, bukan hanya ke PaymentException                                                                                                                                                           |
| PaymentVerification                           | Keputusan verifikasi aktor berizin pada ekstensi generik pembayaran manual; tidak digunakan pada alur Midtrans NUN V1                                                                                                                                                                                                                                                                                                                                                                                                 |
| Refund                                        | Satu permintaan/keputusan refund untuk peserta terkait; menghitung eligible amount dari paid-share peserta dan policy snapshot; lifecycle REQUESTED→APPROVED/REJECTED, APPROVED→PROCESSING, PROCESSING→APPROVED setelah attempt FAILED, atau PROCESSING→PAID setelah satu payout canonical sukses                                                                                                                                                                                                                     |
| RefundPaymentTransactionSource                | Relasi penghubung append-only yang otomatis menghubungkan Refund peserta ke satu atau beberapa PaymentTransaction yang memiliki alokasi net untuk peserta yang sama; sumber dialokasikan backend dengan FIFO `received_at ASC`, lalu UUID transaksi ASC, setelah mengurangi reservasi Refund aktif                                                                                                                                                                                                                    |
| RefundPayout                                  | Fakta dana refund yang benar-benar berhasil dikirim; satu payout sukses per Refund                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| RefundPayoutAttempt                           | Riwayat percobaan payout PENDING/UNKNOWN/SUCCEEDED/FAILED/EXTERNAL_DUPLICATE; PENDING/UNKNOWN menahan retry, UNKNOWN hanya difinalisasi setelah verifikasi eksternal, retry baru hanya setelah FAILED; SUCCEEDED terikat tepat satu RefundPayout dengan nominal approved_amount dan bukti REFUND_PROOF CLEAN+RESTRICTED yang di-claim dari upload intent attempt yang sama; EXTERNAL_DUPLICATE wajib menunjuk satu RefundPayoutException VERIFIED dan bukan payout canonical; attempt gagal/ambigu bukan fakta payout |
| RefundPayoutException (Payment-owned)         | Catatan hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) Payment-owned atas transfer eksternal tambahan setelah satu RefundPayout canonical; terikat satu-ke-satu ke exact RefundPayoutAttempt untuk Refund yang sama; PENDING_REVIEW→VERIFIED/REJECTED satu kali; VERIFIED wajib memiliki REFUND_PROOF, external reference, transferred_at, verifier, dan reason; hanya VERIFIED menjadi exceptional refund sumber pencairan dana; bukan RefundPayout kedua dan tidak mengubah Refund PAID            |
| RefundPolicy                                  | Versi kebijakan pembatalan/pengembalian dana                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| RefundPolicyRule                              | Aturan nominal/persentase berdasarkan kondisi dan rentang waktu                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

BookingPriceSnapshot tidak dapat diubah adalah sumber komersial untuk PaymentObligation. PaymentAttempt merekam setiap permintaan/percobaan pembayaran provider dan tidak pernah dianggap sebagai uang yang diterima. PaymentTransaction adalah fakta dana yang berhasil diverifikasi dan harus terikat pada PaymentAttempt yang tepat. Retry membuat PaymentAttempt baru dengan referensi pesanan baru; attempt pending/unknown tidak boleh diduplikasi sebagai transaksi payable. Webhook Midtrans diproses dengan signature yang telah diverifikasi, idempoten, dan direkonsiliasi melalui Get Status saat ambigu atau tidak berurutan. Mengunggah bukti bukan berarti pembayaran sudah diakui. PaymentSubmission tidak boleh disamakan dengan PaymentTransaction. PaymentObligation tetap satu aggregate per Booking. FULL/DEPOSIT dan BALANCE aggregate menerima nominal provider aggregate; BALANCE participant-scoped menerima hanya remaining share peserta sasaran. Setiap PaymentTransaction menghasilkan ledger alokasi peserta tidak dapat diubah: transaksi aggregate dibagi deterministik sesuai snapshot, sedangkan BALANCE participant-scoped dialokasikan 100% kepada peserta sasaran. Adjustment hanya boleh berupa batch bernilai bersih nol yang mempertahankan total alokasi sama dengan nominal transaksi sumber. Refund untuk peserta dihitung dari paid-share net peserta dan policy snapshot; eligibility H-14/H-13/H-7/H-6 memakai Departure dari assignment peserta yang intervalnya mencakup `cancellation_effective_at` (`assigned_at <= cancellation_effective_at` dan `released_at IS NULL OR released_at > cancellation_effective_at`), bukan `bookings.departure_id` yang tetap menjadi Departure asal checkout setelah reschedule. Reschedule yang terjadi setelah timestamp penerimaan pembatalan tidak mengubah basis policy yang sudah terjadi. Nominal hak Refund tidak dipengaruhi jumlah atau urutan transaksi pembayaran. Admin tidak memilih transaksi sumber. Backend mengalokasikan nominal eligible ke seluruh transaksi terverifikasi yang memiliki alokasi net positif bagi peserta tersebut, dengan FIFO `received_at ASC` dan UUID transaksi ASC sebagai tie-breaker. Setiap sumber hanya menyediakan net allocation setelah dikurangi reservasi Refund aktif (`REQUESTED`, `APPROVED`, `PROCESSING`, `PAID`); alokasi sumber harus tepat sama dengan nominal Refund, append-only, dan dibuat dalam transaksi yang sama dengan Refund/snapshot. Booking row lock menserialisasi pembuatan Refund untuk satu Booking; lock transaksi sumber mengikuti urutan UUID agar request bersamaan tidak membuat reservasi ganda. Jika sumber tersedia tidak cukup, seluruh transaksi gagal tanpa record parsial. FIFO hanya mekanisme atribusi sumber, bukan policy eligibility atau prioritas hak peserta. PaymentException tidak otomatis membuat PaymentTransaction atau alokasi; receipt harus direkonsiliasi lebih dahulu.

Canonical Refund payout adalah pencatatan transfer yang dilakukan Admin di luar sistem, bukan payment provider flow dan bukan bukti keputusan Refund. Membuat attempt PENDING mengubah Refund APPROVED menjadi PROCESSING. PENDING→UNKNOWN mempertahankan PROCESSING dan memblokir attempt baru sampai verifikasi eksternal. PENDING/UNKNOWN→FAILED menyimpan failure facts dan mengembalikan Refund ke APPROVED agar retry membuat attempt baru; attempt lama tetap immutable. PENDING/UNKNOWN→SUCCEEDED hanya boleh terjadi dengan nominal sama persis dengan approved_amount/intended_amount, payout reference, paidAt, dan proof asset REFUND_PROOF yang CLEAN+RESTRICTED serta terikat ke attempt; satu RefundPayout append-only dibuat dan Refund menjadi PAID. RefundPayoutException adalah jalur terpisah untuk transfer tambahan yang diverifikasi setelah payout canonical, bukan pengganti atau pembentuk ulang RefundPayout.

### Operations dan Kru

| Entitas                  | Fungsi dan relasi utama                                                                                                                                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TripExecution            | Catatan pelaksanaan untuk Departure yang dijalankan                                                                                                                                                                                       |
| OperationalChecklist     | Template checklist eksekusi ON_TRIP atau POST_TRIP; PRE_TRIP tidak menjadi scope template V1                                                                                                                                              |
| ChecklistRecord          | Snapshot checklist ON_TRIP/POST_TRIP yang terikat pada TripExecution                                                                                                                                                                      |
| CrewProfile              | Data kru untuk kebutuhan roster/operasi Departure; bukan katalog profil publik CMS dan bukan User/Admin account                                                                                                                           |
| DepartureCrewRosterEntry | Roster administratif CrewProfile per Departure dengan label peran bebas, catatan opsional, dan audit; tidak memiliki state konfirmasi atau handoff                                                                                        |
| CrewAssignment           | Model fakta kru aktual yang sudah ada pada schema; independen dari roster Departure dan tanpa tautan sumber. Tidak digunakan/dibuat oleh runtime NUN V1 dan tidak memiliki use case/API V1; tetap deferred di luar scope roster sederhana |
| OperationalNote          | Catatan kejadian/penyelesaian yang relevan untuk pelaksanaan                                                                                                                                                                              |

Manifest operasional merupakan query/view dari BookingParticipant yang dialokasikan pada Departure. Saat Departure ditutup, sistem membuat DepartureHistoryRecord dan DepartureHistoryParticipant tidak dapat diubah yang menyimpan referensi peserta terdaftar saja. Snapshot tidak membedakan hadir/tidak hadir atau benar-benar berangkat, dan tidak menyalin nama/NIK/dokumen; CrewAssignment tidak otomatis membuat akun aplikasi.

### Finance

| Entitas                                                                                  | Fungsi dan relasi utama                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ExpenseCategory                                                                          | Kategori pengeluaran                                                                                                                                                                                                                                                                                                                                                                                |
| Expense                                                                                  | Catatan biaya operasional, nominal, tanggal, deskripsi, status, dan lampiran                                                                                                                                                                                                                                                                                                                        |
| FinanceAdjustment                                                                        | Penyesuaian pencatatan dengan alasan, aktor, dan referensi                                                                                                                                                                                                                                                                                                                                          |
| FinanceReportExportJob (target additive)                                                 | Job ekspor report dengan snapshot requester/scope/filter/metric tidak dapat diubah, idempotency, lease dan fencing berbasis waktu database, berkas hasil ekspor privat yang terenkripsi, akses yang hanya diberikan kepada pemohon, dan expiry; lifecycle terpisah dari MediaAsset/FinanceEvidenceArchive                                                                                           |
| FinanceEvidenceArchive (target additive)                                                 | Generasi arsip privat terenkripsi dan version-pinned untuk MediaAsset; checksum/byte length/MIME diperiksa; hanya VERIFIED versi sumber yang tepat yang boleh mendukung proof read/original cleanup; tidak ada URL publik                                                                                                                                                                           |
| FinanceEvidenceArchiveSource (target additive)                                           | Mapping tidak dapat diubah dengan tepat satu FK sumber Finance bertipe (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, atau Expense); composite identity membuktikan source menunjuk MediaAsset yang sama; ON DELETE RESTRICT                                                                                                                                        |
| ReconciliationRecord (penyempurnaan sumber rekonsiliasi bertipe typed-source refinement) | Snapshot/match hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) dengan tepat satu sumber kanonis bertipe: PaymentTransaction, RefundPayout sukses, RefundPayoutException VERIFIED, atau PaymentExceptionResolution RETURN_FUNDS finalized; identitas baris mutasi unik, batas kumulatif sumber, dan pembalikan penuh hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) |

Finance membaca fakta pembayaran melalui kontrak Payment. ReconciliationRecord mengikat tepat satu dari empat sumber kanonis bertipe: PaymentTransaction untuk inflow, RefundPayout sukses untuk refund outflow normal, RefundPayoutException VERIFIED untuk exceptional refund cash-out, atau PaymentExceptionResolution RETURN_FUNDS finalized untuk exception-return outflow. PaymentException receipt/queue dan payout upaya berstatus PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE bukan fakta arus kas. Pendapatan tidak boleh dibuat ulang sebagai transaksi pembayaran manual kedua. Pada NUN V1, Midtrans callback/Get Status tervalidasi adalah sumber pengakuan transaksi; tidak ada PaymentSubmission atau PAYMENT_PROOF MediaAsset untuk pelanggan. Refund payout evidence dan Expense attachment tetap merupakan media privat terpisah. Cakupan kas/bank dan rekonsiliasi rinci berada di luar V1; V1 tidak diasumsikan sebagai sistem akuntansi penuh.

### Notification dan Audit

| Entitas                     | Fungsi dan relasi utama                                                                                                                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OutboxMessage               | Pesan kejadian yang ditulis bersama transaksi domain untuk diproses setelah commit                                                                                                            |
| NotificationTemplate        | Template pesan kanal email/WhatsApp/in-app, termasuk identitas template eksternal dan status persetujuan provider yang aman untuk ditampilkan; rahasia autentikasi tidak disimpan di template |
| NotificationDelivery        | Satu delivery logis per pesan, penerima, dan kanal; menyimpan status terkini                                                                                                                  |
| NotificationDeliveryAttempt | Riwayat append-only setiap percobaan pengiriman, termasuk referensi pesan provider dan error code yang telah disanitasi                                                                       |
| AuditEvent                  | Aktor, tindakan, objek, waktu, request ID, dan metadata perubahan yang aman                                                                                                                   |

**Participants workspace bukan domain baru:** Booking tetap memiliki `BookingParticipant`, data Booker, assignment peserta, dan relasi pembayaran. `/dashboard/participants` adalah read projection lintas Booking/Departure/Payment untuk pencarian dan operasi Admin; tidak membuat salinan participant master atau customer account. `participant.read` memberi data operasional minimum, sedangkan `participant.pii.read` membuka nama/kontak untuk purpose terdefinisi dan diaudit. NIK/full identity tetap berada pada use case terpisah.

AuditEvent berbeda dari log teknis. Data sensitif seperti password, token, bukti pembayaran mentah, dan rahasia tidak boleh disimpan dalam audit payload.

## Relasi inti antardomain

```mermaid
erDiagram
  TRAVEL_PRODUCT ||--o{ DEPARTURE : dijadwalkan
  TRAVEL_PRODUCT ||--o{ PRICE_PACKAGE : menawarkan
  TRAVEL_PRODUCT }o--o{ DESTINATION : memiliki
  TRAVEL_PRODUCT }o--o{ EXPERIENCE_CATEGORY : diklasifikasikan
  DEPARTURE ||--o{ CAPACITY_ALLOCATION : menampung
  BOOKER ||--o{ BOOKING : membuat
  BOOKING ||--|{ BOOKING_PARTICIPANT : memuat
  BOOKING ||--|| BOOKING_PRICE_SNAPSHOT : membekukan
  BOOKING ||--o{ CAPACITY_ALLOCATION : memiliki_riwayat_alokasi
  BOOKING ||--o| BOOKING_REFUND_POLICY_SNAPSHOT : membekukan_kebijakan
  PRIVATE_TRIP_REQUEST ||--o{ PRIVATE_TRIP_OFFER : menerima_revisi
  PRIVATE_TRIP_OFFER ||--o| BOOKING : dikonversi
  PRIVATE_TRIP_REQUEST ||--o| PUBLIC_PRIVATE_TRIP_REQUEST_ACCESS_GRANT : akses
  BOOKING ||--o| PUBLIC_BOOKING_ACCESS_GRANT : akses
  BOOKING ||--|| PAYMENT_OBLIGATION : memiliki
  PAYMENT_OBLIGATION ||--o{ PAYMENT_SUBMISSION : menerima
  PAYMENT_OBLIGATION ||--o{ PAYMENT_EXCEPTION : menahan_receipt
  PAYMENT_OBLIGATION ||--o{ PAYMENT_TRANSACTION : mencatat
  PAYMENT_EXCEPTION ||--o{ PAYMENT_EXCEPTION_APPLICATION : diterapkan
  PAYMENT_TRANSACTION ||--o{ PAYMENT_EXCEPTION_APPLICATION : menerima_receipt
  PAYMENT_EXCEPTION ||--o{ PAYMENT_EXCEPTION_RETURN_PAYOUT_ATTEMPT : return_attempt
  PAYMENT_EXCEPTION_RETURN_PAYOUT_ATTEMPT ||--o| PAYMENT_EXCEPTION_RESOLUTION : finalized_as
  PAYMENT_EXCEPTION ||--o{ PAYMENT_EXCEPTION_RESOLUTION : diselesaikan
  PAYMENT_TRANSACTION ||--o{ PAYMENT_TRANSACTION_PARTICIPANT_ALLOCATION : dialokasikan
  BOOKING_PARTICIPANT ||--o{ PAYMENT_TRANSACTION_PARTICIPANT_ALLOCATION : menerima_bagian
  PAYMENT_TRANSACTION_PARTICIPANT_ALLOCATION ||--o{ PAYMENT_ALLOCATION_ADJUSTMENT : dikoreksi
  PAYMENT_TRANSACTION ||--o{ REFUND_PAYMENT_TRANSACTION_SOURCE : sumber_refund
  REFUND ||--o{ REFUND_PAYMENT_TRANSACTION_SOURCE : memakai_sumber
  REFUND ||--o{ REFUND_PAYOUT_ATTEMPT : percobaan_payout
  REFUND_PAYOUT_ATTEMPT ||--o| REFUND_PAYOUT_EXCEPTION : duplicate_cash_out
  REFUND ||--o{ REFUND_PAYOUT_EXCEPTION : exceptional_cash_out
  REFUND ||--o{ REFUND_PAYOUT : payout_sukses
  PAYMENT_TRANSACTION ||--o{ RECONCILIATION_RECORD : source_inflow
  REFUND_PAYOUT ||--o{ RECONCILIATION_RECORD : source_refund_outflow
  REFUND_PAYOUT_EXCEPTION ||--o{ RECONCILIATION_RECORD : source_exception_cash_out
  PAYMENT_EXCEPTION_RESOLUTION ||--o{ RECONCILIATION_RECORD : source_exception_return
  DEPARTURE ||--o| TRIP_EXECUTION : dilaksanakan
  TRIP_EXECUTION ||--o{ CREW_ASSIGNMENT : menugaskan
  CREW_PROFILE ||--o{ CREW_ASSIGNMENT : menjalankan
```

Diagram menunjukkan relasi konseptual V1. CapacityAllocation menyimpan riwayat cohort Booking+Departure; satu cohort maksimal memiliki satu allocation ACTIVE, sementara satu Booking dapat memiliki beberapa allocation ACTIVE bila pesertanya berada pada Departure berbeda. Satu Booking memiliki satu PaymentObligation total; FULL/DEPOSIT_AND_BALANCE direpresentasikan pada kewajiban tersebut. PaymentTransaction FULL/DEPOSIT selalu aggregate, sedangkan BALANCE dapat berupa satu transaksi aggregate atau beberapa transaksi participant-scoped sesuai kebutuhan pelunasan peserta. Satu Booking memiliki satu produk utama dan dapat memiliki beberapa add-on.

PriceCalculation adalah objek kalkulasi sementara, bukan tabel. Manifest operasional adalah view/query, sedangkan departure history merupakan snapshot persisten. Entitas persisten yang ditampilkan dalam model harus dapat dipetakan ke tabel pada rancangan skema; BookingPriceSnapshot dan BookingRefundPolicySnapshot dipetakan ke tabel header/snapshot tersendiri.

## Aturan data PostgreSQL awal

- Gunakan identifier internal yang tidak memuat informasi pribadi; UUID menjadi kandidat standar.
- Gunakan timestamptz untuk waktu absolut dan simpan zona waktu bisnis instalasi sebagai konfigurasi eksplisit.
- Gunakan numeric presisi untuk nilai uang, tanpa floating point. Semua nominal NUN V1 adalah bilangan Rupiah bulat; currency internal konstan IDR.
- Terapkan foreign key, unique constraint, check constraint, dan indeks berdasarkan invariant serta pola query.
- Kode pemesanan publik harus unik, tidak berurutan secara mudah ditebak, dan bukan primary key.
- Simpan tanggal/waktu keberangkatan secara eksplisit; jangan mengasumsikan zona waktu server.
- Gunakan kolom status yang dibatasi pada nilai sah, tetapi transisi tetap divalidasi oleh domain.
- Jangan memakai soft delete secara universal. Pilih arsip/retensi berdasarkan jenis data dan kewajiban audit.
- Hindari menyimpan JSON sebagai pengganti relasi untuk data inti yang perlu divalidasi, dicari, atau direferensikan. JSONB dapat digunakan untuk metadata terbatas yang memang fleksibel.
- Simpan snapshot transaksi sebagai data historis yang tidak ikut berubah ketika master data diperbarui.

## Implikasi keputusan bisnis pada model domain

Keputusan bisnis yang disetujui pada [Aturan Bisnis](../business/BusinessRules.md) adalah satu-satunya sumber kebijakan NUN. Dokumen ini hanya menetapkan konsekuensi struktural/domain dari keputusan tersebut; angka policy, batas waktu, dan prosedur komersial tidak didefinisikan ulang di sini.

- Open Trip dan Private Trip tetap merupakan model partisipasi yang berbeda dari format pengalaman seperti Camping dan One Day Trip.
- Satu Booking V1 memiliki satu produk utama dan Departure asal checkout; Departure aktif setiap peserta dibaca dari assignment aktif. Satu Booking dapat memiliki beberapa cohort Departure setelah reschedule parsial.
- PrivateTripRequest/Offer adalah legacy/deferred dan tidak menahan kapasitas pada V1. Private Trip katalog publik membuat Booking langsung melalui Departure dan PricePackage, lalu memakai aturan capacity allocation standar; tidak ada Offer conversion.
- PaymentObligation tetap satu aggregate per Booking. FULL dan DEPOSIT selalu dibayar secara aggregate; BALANCE dapat dibayar aggregate untuk seluruh collectible balance atau melalui transaksi provider participant-scoped untuk satu peserta yang harus melunasi lebih awal. Semua transaksi menghasilkan ledger paid-share per peserta: aggregate memakai largest-remainder deterministik, participant-scoped BALANCE dialokasikan seluruhnya kepada peserta target. Refund dan forfeiture tetap dihitung per peserta dari ledger dan assignment aktif.
- Manifest adalah model baca dari BookingParticipantDepartureAssignment ACTIVE beserta CapacityAllocationParticipant membership yang eligible; bukan aggregate attendance/check-in. PRE_TRIP coordination tetap di luar Core V1.
- CrewProfile/DepartureCrewRosterEntry adalah data operasional kru; TeamMemberProfile adalah konten publik CMS. Keduanya tidak boleh digabung.
- Finance memiliki fakta biaya, penyesuaian, rekonsiliasi, dan laporan miliknya sendiri; tidak mengubah sumber Booking atau Payment.
- Model Core tetap nationality-neutral. WNI-only, usia minimum, field peserta, dan policy NUN adalah konfigurasi/validasi pada batas instalasi, bukan constraint universal yang membatasi semua klien. Pada NUN V1, satu Booker-level attestation version `NUN_WNI_GROUP_DATA_V1` mengikat deklarasi WNI seluruh peserta, kebenaran data rombongan, dan Privacy Notice yang ditampilkan; ini bukan bukti verifikasi kewarganegaraan.
- Rincian akses Booker, privacy/PII, refund, reschedule, H-3, dan batas operasional mengikuti Aturan Bisnis; field fisik dan migration mengikuti Database Schema; kontrak transport mengikuti Kontrak API; kontrol privacy/security mengikuti Spesifikasi Keamanan.

## Kriteria penerimaan model

- Setiap entitas mempunyai satu pemilik domain.
- Relasi utama dan batas data pribadi terdokumentasi.
- Snapshot harga tidak bergantung pada master data yang dapat berubah.
- Booking, kapasitas, bukti pembayaran, transaksi pembayaran, dan Finance tidak saling mencampur.
- Data klien tidak memerlukan pemisahan tenant di dalam database karena setiap instalasi memiliki database tersendiri.
- Pertanyaan bisnis terbuka ditandai jelas sebelum dibuat menjadi constraint atau enum final.

## Batas transaksi lintas domain

Setiap domain menulis aggregate miliknya sendiri. Use case lintas domain diorkestrasi melalui application/command port dengan satu transaction context bila atomicity diperlukan; tidak ada direct cross-module table write. Detail isolation, urutan lock, idempotency key, rollback, percobaan ulang, dan concurrency berada pada [Spesifikasi Transaksi dan Konsistensi](./DomainModel.md).

| Use case                                        | Orkestrasi dan pemilik                                                                | Fakta yang harus konsisten dalam transaksi                                                                                                                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Open Trip Booking                               | Booking; Scheduling dan Payment melalui command port                                  | Booking, Booker, peserta, snapshot, add-on, CapacityAllocation/counter, PaymentObligation, access grant, history, audit, Outbox, dan idempotency                                                                                                                                     |
| Penerimaan Private Trip Offer (legacy/deferred) | Tidak digunakan pada NUN V1                                                           | Tidak ada Request/Offer conversion atau GROUP allocation dari Offer pada alur pelanggan V1                                                                                                                                                                                           |
| Booking reschedule                              | Booking orchestrator; Scheduling mengelola assignment, cohort allocation, dan counter | Booking.departure_id tetap immutable sebagai Departure asal checkout; assignment ACTIVE peserta berubah, membership/allocation cohort asal dilepas dan cohort tujuan di-reserve, counter asal/tujuan, reschedule history, audit, dan Outbox konsisten dalam satu transaction context |
| Pengakuan pembayaran                            | Payment; Booking transition melalui command port                                      | Provider fact tervalidasi, PaymentTransaction aggregate atau participant-scoped BALANCE, ledger alokasi peserta yang exact-total, PaymentObligation, Booking confirmation bila syarat terpenuhi, history, audit, dan Outbox                                                          |
| Expiry transaksi awal                           | Booking/Payment melalui callback atau rekonsiliasi terotorisasi                       | Booking EXPIRED, allocation/counter release, PaymentAttempt terminal sesuai status penyedia pembayaran, history, audit, dan Outbox; tidak ada auto-reactivation setelah pembayaran terlambat                                                                                         |
| Pembatalan peserta dan refund                   | Booking mengelola participant/cancellation; Payment mengelola Refund/payout           | Participant state dan collectible balance berubah sesuai keputusan; paid-share dihitung dari ledger; Refund hanya dari sumber dana peserta; gross PaymentObligation dan transaksi historis tidak ditulis ulang                                                                       |
| Pembatalan Departure oleh NUN                   | Scheduling orchestrator; Booking dan Payment melalui command port                     | Departure event/resolution/allocation, Booking cancellation atau reschedule, BookingStatusHistory, dan Refund yang relevan; payout setelah commit                                                                                                                                    |
| TripExecution complete/abort                    | Operations orchestrator; Scheduling dan Booking melalui command port bila diperlukan  | TripExecution dan Departure terminal konsisten; ABORTED tidak membuat remedy/refund/reschedule otomatis atau mengubah allocation; History difinalisasi Admin terpisah                                                                                                                |
| Rekonsiliasi Finance                            | Finance                                                                               | ReconciliationRecord hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) menghubungkan statement line ke satu canonical source; tidak menciptakan atau mengubah fakta cash/Booking/Payment                                                                               |

## Katalog Status dan Siklus Hidup Domain V1

> Katalog allowlist, mesin status, dan transisi domain V1. Setiap status menyatakan lifecycle aggregate-nya sendiri; kondisi turunan tidak disimpan sebagai status tambahan. Runtime behavior, physical schema, dan acceptance mengikuti Database Schema–Pengujian dan Rilis.

### 1. Prinsip

1. Setiap status hanya menyatakan lifecycle aggregate-nya sendiri. Booking, PaymentObligation, PaymentSubmission (ekstensi generic pembayaran manual saja), PaymentTransaction, Refund, Departure, dan TripExecution tidak digabung.
2. Kondisi yang dapat dihitung dari data (OVERDUE, FULL/kapasitas habis, jendela pemesanan terbuka/tertutup, tenggat terlewati) diturunkan dari fakta sumber, bukan disimpan sebagai status tambahan.
3. PaymentTransaction adalah fakta uang yang diakui; tidak memiliki status VOID/IGNORED. Koreksi memakai reversal/adjustment yang diaudit.
4. Status terminal tidak kembali ke state aktif. Koreksi dilakukan sebagai event/revisi baru.
5. CHECK membatasi nilai yang disimpan; application mesin status membatasi transisi, aktor, permission, waktu, dan invariant aggregate.
6. Status pekerja latar hanya mencerminkan state yang benar-benar digunakan pekerja latar.
7. Allowlist teknis tidak menetapkan hak refund, nominal refund, DP confirmation policy, pelepasan kapasitas, atau konsekuensi force majeure peserta.

### 2. Siklus hidup aggregate

#### 2.1 Users

Allowlist: INVITED, ACTIVE, SUSPENDED, DISABLED.

- INVITED → ACTIVE setelah aktivasi akun dan verifikasi yang diwajibkan.
- ACTIVE → SUSPENDED atau DISABLED.
- SUSPENDED → ACTIVE atau DISABLED.
- DISABLED terminal. Login hanya untuk ACTIVE.
- Invitation acceptance adalah satu-satunya transisi INVITED→ACTIVE; aktivasi mengonsumsi invitation token sekali pakai dan menetapkan password baru.
- ACTIVE→SUSPENDED/DISABLED mencabut seluruh session, termasuk MFA_PENDING, dalam transaksi yang sama dengan perubahan status dan AuditEvent.
- SUSPENDED→ACTIVE tidak memulihkan session/cookie/challenge lama; pengguna harus login ulang. DISABLED tidak memiliki jalur reaktivasi V1.
- Account lockout sementara dan MFA step-up adalah kontrol auth/session, bukan status user.

##### 2.1.1 UserInvitation dan PasswordResetToken

- UserInvitation: PENDING (token outstanding), CONSUMED, REVOKED, EXPIRED (derived saat expires_at terlewati; tidak perlu job untuk menegakkan expiry). Token consumed/revoked tidak dapat kembali ke PENDING.
- PasswordResetToken: PENDING (token outstanding untuk User ACTIVE + email verified), CONSUMED, REVOKED, EXPIRED (derived dari expires_at). Maksimal satu token outstanding per User; penerbitan baru me-revoke token sebelumnya.
- Token state adalah lifecycle credential sementara, bukan status User. Password reset tidak mengubah status User atau MFA credential; hanya mengganti password, consume token, dan revoke semua session secara atomik.
- Bootstrap completion marker bersifat one-way: NOT_COMPLETED→COMPLETED; tidak ada reset marker atau reopen first-Owner bootstrap melalui API.

#### 2.2 Booking

Allowlist: PENDING_PAYMENT, CONFIRMED, CANCELLED, EXPIRED, COMPLETED.

- PENDING_PAYMENT → CONFIRMED ketika payment confirmation rule yang berlaku terpenuhi.
- PENDING_PAYMENT → EXPIRED ketika hold/deadline yang ditetapkan habis dan expiry transaction berhasil.
- PENDING_PAYMENT atau CONFIRMED → CANCELLED hanya melalui cancellation/operator-cancellation workflow yang sah.
- CONFIRMED → COMPLETED setelah TripExecution ditutup secara normal; penutupan mengubah seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure tersebut secara atomik bersama TripExecution dan Departure. Departure History difinalisasi melalui use case Admin terpisah, bukan dibuat otomatis saat execution close.
- CANCELLED, EXPIRED, COMPLETED terminal.
- Booking menjadi CONFIRMED setelah pembayaran awal agregat pada tingkat Booking diverifikasi sesuai rencana pembayaran dan kebijakan Aturan Bisnis §12.2.5. Payment memanggil Booking confirmation use case; perubahan Booking dan fakta pembayaran disimpan atomik. Peserta confirmed menjadi eligible untuk manifest berdasarkan Booking dan CapacityAllocation. Sebelum transisi tersebut, `PENDING_PAYMENT` tidak boleh muncul pada daftar Booking operasional Admin atau dihitung pada ringkasan peserta Departure. Setelah transisi pertama yang sah, Booking tetap dapat dibaca sebagai riwayat walaupun status berikutnya terminal.

#### 2.3 PaymentObligation

Allowlist: UNPAID, PARTIALLY_PAID, PAID.

- Untuk payment plan DEPOSIT_AND_BALANCE, deposit_amount dihitung dari rasio policy snapshot yang ditetapkan Aturan Bisnis §12.2.5; nominal pelunasan awal adalah amount_due - deposit_amount dan bukan kolom balance_amount terpisah. FULL menggunakan deposit_amount NULL.
- Gross amount_due tidak sama dengan collectible balance saat lifecycle peserta berubah. Collectible balance diturunkan dari kewajiban agregat dikurangi pembayaran yang diakui dan paid-share peserta ACTIVE sesuai ledger; CANCELLED/FORFEITED dikeluarkan sesuai policy. Jangan menyimpan balance_amount terpisah yang dapat drift.
- Status PaymentObligation tetap agregat terhadap gross amount_due. Status/remainingAmount peserta diturunkan dari PaymentTransactionParticipantAllocation dan adjustment; participant-scoped BALANCE tidak membuat PaymentObligation terpisah.
- UNPAID → PARTIALLY_PAID setelah pembayaran DEPOSIT agregat diakui.
- UNPAID → PAID setelah pembayaran FULL diakui.
- PARTIALLY_PAID → PAID setelah seluruh gross amount_due terbayar melalui satu atau beberapa transaksi BALANCE aggregate/scoped yang diakui; status aggregate tidak menggantikan paid/remaining share peserta.
- PAID terminal.
- OVERDUE diturunkan ketika deadline terlewati dan saldo masih ada. Tidak ada CANCELLED/REFUNDED state; cancellation dan refund lifecycle terpisah.
- Status harus direkonsiliasi dari PaymentTransaction dalam transaksi yang sama.

#### 2.3.1 PaymentAttempt

PaymentAttempt adalah record setiap upaya membuat transaksi Midtrans untuk satu PaymentObligation dan satu tahap pembayaran. FULL/DEPOSIT tetap aggregate; BALANCE dapat ditujukan ke satu participant atau aggregate. Semua BALANCE attempt pada obligation diserialisasi oleh lock PaymentObligation; attempt PENDING/UNKNOWN/CREATING menahan attempt BALANCE lainnya sampai terminal/reconciled. Attempt mempunyai provider order reference unik, amount/currency backend-calculated, provider status/expiry, dan bukan fakta dana diterima.

#### 2.4 PaymentInstruction

Allowlist: ACTIVE, SUPERSEDED, REVOKED.

- ACTIVE → SUPERSEDED saat instruksi baru menggantikan instruksi lama untuk obligation/stage yang sama.
- ACTIVE → REVOKED oleh Admin berwenang.
- Masa berlaku tidak menjadi status tersimpan. Untuk generic/legacy instruction, expiry dapat diturunkan dari `valid_until`; pada NUN V1 Midtrans, expiry provider yang otoritatif disimpan pada target additive `provider_expires_at`. Kolom legacy `valid_until` bukan sumber expiry provider dan tidak boleh dipakai untuk mengarang TTL.
- Instruksi aktif harus sesuai payment plan dan stage.

#### 2.5 PaymentSubmission — ekstensi umum pembayaran manual saja

Allowlist: PENDING_VERIFICATION, ACCEPTED, REJECTED, WITHDRAWN. Aggregate ini hanya digunakan oleh instalasi yang mengaktifkan pembayaran manual dan upload bukti sesuai policy-nya; bukan jalur pembayaran pelanggan NUN V1.

- Pada NUN V1, pembayaran pelanggan diproses melalui Midtrans webhook + Get Status reconciliation. Tidak ada customer payment-proof upload, PaymentSubmission, atau PaymentVerification endpoint.
- Untuk instalasi pembayaran manual yang mengaktifkan capability ini: PENDING_VERIFICATION → ACCEPTED atau REJECTED oleh verifier berwenang; dapat → WITHDRAWN oleh pengirim sebelum keputusan.
- ACCEPTED atomik dengan PaymentVerification ACCEPTED dan pembuatan PaymentTransaction.
- REJECTED dapat diikuti submission baru untuk stage yang sama. ACCEPTED tidak dapat diulang untuk stage yang sama.
- REJECTED, WITHDRAWN, ACCEPTED terminal untuk submission tersebut.

#### 2.6 PaymentVerification — ekstensi umum pembayaran manual saja

Decision allowlist: ACCEPTED, REJECTED. Hanya untuk PaymentSubmission dari capability pembayaran manual; tidak digunakan pada NUN V1 Midtrans. Satu submission maksimal satu keputusan final; actor, timestamp, reason, dan verified amount (bila diterima) wajib konsisten. Koreksi keputusan memerlukan proses kompensasi/audit, bukan overwrite.

#### 2.7 PaymentTransaction

Tidak memiliki status. Baris dibuat hanya untuk uang yang telah diakui. FULL eksklusif dari DEPOSIT/BALANCE; DEPOSIT_AND_BALANCE mengakui satu transaksi tahap awal dan satu balance sebesar seluruh sisa collectible obligation. Pilihan payment plan, rasio DP, dan deadline pelunasan mengikuti Aturan Bisnis §12.2.5 dan §12.2.9. Tidak ada cicilan tahap ketiga.

#### 2.8 PrivateTripRequest (warisan/ditunda)

> Seluruh mesin status Request/Offer berikut adalah legacy/deferred persistence, bukan lifecycle NUN V1. Private Trip katalog publik memakai PricePackage tier dan Booking langsung.
> Allowlist: SUBMITTED, UNDER_REVIEW, OFFERED, CONVERTED, CANCELLED, CLOSED.

- SUBMITTED → UNDER_REVIEW atau CLOSED.
- UNDER_REVIEW → OFFERED, CANCELLED, atau CLOSED.
- OFFERED → CONVERTED, CANCELLED, atau CLOSED.
- CONVERTED, CANCELLED, CLOSED terminal.
- OFFERED berarti ada offer yang dikirim; status request tidak menggantikan status tiap Offer revision.

#### 2.9 PrivateTripOffer (warisan/ditunda)

Allowlist: DRAFT, SENT, ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, WITHDRAWN.

- DRAFT → SENT atau WITHDRAWN.
- SENT → ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, atau WITHDRAWN. WITHDRAWN adalah penarikan Admin atas Offer yang belum diterima, termasuk saat Request ditutup/dibatalkan.
- ACCEPTED hanya jika konversi Departure + Booking + PaymentObligation + capacity allocation berhasil atomik.
- ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, WITHDRAWN terminal untuk revision itu.
- Perubahan material setelah SENT membuat revision baru; revision terkirim tidak diedit.
- Penerimaan memeriksa `valid_until` terhadap waktu basis data di dalam transaksi yang mengunci Request → access grant (bila digunakan) → Offer; kedaluwarsa melalui worker latar bukan prasyarat untuk menolak Offer yang sudah kedaluwarsa.
- Maksimal satu ACCEPTED Offer per Request.

#### 2.10 Departure

Allowlist: DRAFT, PUBLISHED, CANCELLED, ABORTED, COMPLETED.

- DRAFT → PUBLISHED atau CANCELLED.
- PUBLISHED → CANCELLED sebelum trip dimulai; PUBLISHED → ABORTED jika operasi yang sudah dimulai dihentikan sebelum selesai; PUBLISHED → COMPLETED setelah TripExecution selesai.
- CANCELLED, ABORTED, COMPLETED terminal.
- FULL/kapasitas habis dan jendela pemesanan terbuka/tertutup diturunkan dari capacity dan timestamp, bukan status.
- BookingParticipantDepartureAssignment ACTIVE menjadi sumber Departure peserta; CapacityAllocation ACTIVE menunjuk cohort Booking+Departure melalui membership peserta. bookings.departure_id tetap Departure asal checkout dan bukan current Departure setelah split.
- IN_PROGRESS dimiliki TripExecution, bukan Departure.
- Legacy/deferred only: PrivateTripOffer acceptance historically membuat Departure dari snapshot Offer. Private Trip katalog V1 memakai Departure dan PricePackage standar; tidak ada Offer conversion.

#### 2.10.1 CapacityAllocation

Allowlist: ACTIVE, RELEASED.

- Alokasi baru dibuat sebagai ACTIVE melalui Scheduling dalam transaksi atomik dengan Booking yang memilikinya. PrivateTripOffer conversion bukan writer V1.
- ACTIVE → RELEASED hanya melalui operasi Scheduling yang sah dan idempoten, misalnya reschedule atau H-3 forfeiture; perubahan status membership, assignment, capacity unit, counter Departure, ledger, AuditEvent, dan Outbox berada dalam transaksi yang sama. H-3 forfeiture melepas tepat satu slot per peserta FORFEITED; allocation cohort tetap ACTIVE selama masih menahan slot peserta lain dan menjadi RELEASED ketika tidak ada slot tersisa.
- Satu allocation ACTIVE diperbolehkan per pasangan Booking+Departure cohort; satu Booking dapat memiliki beberapa allocation ACTIVE pada Departure berbeda. allocation_sequence dan membership ledger menegakkan riwayat cohort, bukan batas reschedule peserta.
- CapacityAllocation ACTIVE harus memiliki minimal satu membership peserta ACTIVE yang assignment Departure-nya sama; RELEASED dapat mempertahankan histori cohort. capacity_units pada seluruh Departure V1 sama dengan jumlah slot peserta yang ditahan dan berubah atomik saat membership peserta join/release; participant_count adalah snapshot awal dan membership table menjadi sumber jumlah anggota saat ini. GROUP merupakan bentuk legacy/deferred dan tidak digunakan untuk Departure V1.
- Penyesuaian unit hanya melalui aksi Admin terotorisasi, beralasan, dan diaudit. PrivateTripRequest/Offer bukan alur V1; Private Trip katalog publik memakai allocation normal pada Booking standar.

#### 2.11 DepartureCancellationEvent dan DepartureCancellationResolution

- Event allowlist: OPEN, RESOLVED, CLOSED. Event dan status Departure CANCELLED dibuat atomik bersama satu resolution PENDING per Booking yang memiliki allocation ACTIVE; OPEN menunggu pilihan Booker, RESOLVED setelah tidak ada resolution PENDING, CLOSED setelah semua resolution terminal.
- Resolution PENDING menunggu pilihan sehingga `customer_choice`, target, dan decision actor/time masih NULL. Booker menyampaikan pilihan melalui kanal NUN dan Admin berwenang mencatatnya; tidak ada customer account/public resolution endpoint. Setelah diproses, pilihan tidak dapat diubah.
- Resolution allowlist: PENDING, PROCESSING, COMPLETED, CANCELLED.
- customer_choice: FULL_REFUND atau RESCHEDULE.
- FULL_REFUND: PENDING → PROCESSING → COMPLETED setelah Booking dibatalkan, allocation sumber dilepas, dan seluruh paid-share refundable dibayar; bila tidak ada dana diakui, resolution selesai tanpa Refund/Payout sintetis.
- RESCHEDULE: PENDING → PROCESSING → COMPLETED setelah peserta pada Departure yang dibatalkan dipindahkan ke target Departure tanpa biaya tambahan; hanya peserta yang masih eligible dan belum memakai jatah reschedule per peserta yang dipindahkan. Peserta Booking yang berada pada Departure lain tidak ikut dipindahkan. Jika target tidak tersedia, source allocation tetap dipertahankan dan resolution tidak boleh dinyatakan selesai.
- Ini hanya lifecycle pembatalan oleh operator. Kebijakan pembatalan peserta dan persentase refund dimiliki Aturan Bisnis §12.2.7; lihat Aturan Bisnis. Domain Model hanya memisahkan lifecycle participant cancellation, operator cancellation, Refund, dan payout.

#### 2.12 BookingParticipant

Allowlist target V1: `ACTIVE`, `CANCELLED`, `FORFEITED`. Satu row adalah satu peserta/slot identitas yang terpisah. `ACTIVE` → `CANCELLED` ketika pembatalan peserta disetujui; `ACTIVE` → `FORFEITED` ketika peserta tidak memenuhi business payment deadline yang ditetapkan Aturan Bisnis. `CANCELLED` dan `FORFEITED` terminal; tidak ada reaktivasi otomatis atau pemindahan slot ke peserta lain. Booking dan peserta memiliki lifecycle terpisah: bila seluruh peserta menjadi terminal, status Booking tetap pada status terakhirnya dan tidak otomatis berubah menjadi `CANCELLED` atau masuk workflow penutupan/rekonsiliasi tersendiri. Manifest tidak menampilkan peserta terminal; collectibleBalance menjadi nol bila tidak ada peserta ACTIVE. Pembatalan peserta CANCELLED tidak otomatis melepas kapasitas; penyesuaian kapasitasnya tetap aksi Admin terotorisasi. Forfeiture H-3 melepas tepat satu slot peserta melalui Scheduling secara atomik; tidak ada perhitungan pelepasan berdasarkan seluruh kelompok. Booking-level cancellation tetap memerlukan use case scope BOOKING atau operator Departure cancellation yang sah. Lifecycle `ACTIVE/CANCELLED/FORFEITED` merupakan allowlist peserta V1; perubahan lifecycle tidak boleh mengubah status Booking secara otomatis. Identitas Core tetap nationality-neutral: NUN V1 menerapkan policy WNI dan mengumpulkan NIK 16 digit, tetapi model domain tidak boleh mengunci seluruh instalasi pada NIK. Abstraksi dokumen identitas masa depan dapat mendukung tipe seperti `NATIONAL_ID` atau `PASSPORT` serta negara penerbit bila policy instalasi membutuhkannya; atribut perluasan tersebut bukan berarti kolom additive sudah ada pada schema baseline.

#### 2.13 BookingCancellationRequest

Allowlist: SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, WITHDRAWN. Cancellation request harus memiliki scope BOOKING atau PARTICIPANT; scope BOOKING wajib memiliki `participant_id = NULL`, sedangkan scope PARTICIPANT wajib membawa `participant_id` yang terikat pada Booking melalui composite FK. Customer request dicatat Admin melalui kanal resmi, bukan endpoint publik. Scope/participant dan constraint request aktif mengikuti Database Schema; runtime harus mengikuti batas scope dan locking yang ditetapkan di bawah.

- SUBMITTED → UNDER_REVIEW, APPROVED, REJECTED, atau WITHDRAWN.
- UNDER_REVIEW → APPROVED atau REJECTED.
- APPROVED, REJECTED, WITHDRAWN terminal.
- Satu request BOOKING aktif diperbolehkan per Booking; satu request PARTICIPANT aktif diperbolehkan per peserta. Peserta berbeda boleh memiliki request aktif bersamaan. Scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan pada Booking yang sama; transaksi mengunci Booking sebelum memeriksa konflik scope.
- Approval tidak otomatis menentukan payout, refund amount, atau capacity release; keputusan tersebut tetap workflow terpisah.

##### 2.13.1 BookingReschedule

Booking tidak memperoleh status baru saat reschedule. Reschedule adalah operasi satu kali per BookingParticipant, bukan per Booking, yang memindahkan peserta terpilih ke Departure kompatibel. Satu Booking dapat memiliki beberapa cohort Departure aktif. Permintaan dicatat Admin melalui endpoint; jendela normal/khusus, pembayaran, eligibility, target, dan biaya mengikuti Aturan Bisnis. Jalur operator Departure cancellation hanya memindahkan peserta yang berada pada Departure yang dibatalkan dan memenuhi eligibility; hak satu kali tetap per peserta. Operasi mempertahankan snapshot komersial, PaymentObligation agregat, dan status Booking. Riwayat dibuktikan oleh BookingParticipantDepartureAssignment sequence 1/2, CapacityAllocationParticipant membership, AuditEvent, dan Outbox `booking.rescheduled.v1`; tidak ada sequence 3 per peserta.

#### 2.14 Refund

Allowlist: REQUESTED, APPROVED, REJECTED, PROCESSING, PAID, CANCELLED.

- REQUESTED → APPROVED atau REJECTED.
- APPROVED → PROCESSING atau CANCELLED.
- PROCESSING → PAID atau CANCELLED.
- PAID, REJECTED, CANCELLED terminal.
- PAID hanya ketika tepat satu RefundPayout sukses dengan amount sama persis dengan approved_amount dan bukti/reference payout tersimpan; payout kedua untuk Refund yang sama ditolak oleh UNIQUE (`refund_payouts_one_success_per_refund_uq`).
- Attempt pencairan yang gagal tidak mengubah status Refund dari PROCESSING.
- Refund peserta dihitung dari bagian pembayaran peserta (`paid-share`) dan snapshot kebijakan yang ditetapkan pada Aturan Bisnis §12.2.7. Satu Refund yang disetujui memiliki satu pencairan berhasil; attempt gagal tetap tercatat. Lebih dari satu pencairan berhasil untuk satu Refund tidak diizinkan.

#### 2.15 RefundPayoutAttempt

Allowlist: PENDING, UNKNOWN, SUCCEEDED, FAILED, EXTERNAL_DUPLICATE.

- PENDING → UNKNOWN hanya dapat dilakukan Admin berizin dengan MFA step-up terbaru, alasan, Idempotency-Key, dan bukti bahwa hasil transfer eksternal belum dapat dipastikan; tidak ada `payout_id` pada status ini. PENDING → SUCCEEDED hanya setelah transfer terverifikasi dengan `payout_id` yang menunjuk pencairan aktual; PENDING → FAILED hanya setelah kegagalan definitif dengan rincian kegagalan.
- UNKNOWN → SUCCEEDED, FAILED, atau EXTERNAL_DUPLICATE hanya setelah hasil eksternal diverifikasi dan dicatat dengan reference/evidence/reason serta AuditEvent. UNKNOWN menahan seluruh percobaan ulang sampai status final; tidak boleh membuat attempt baru saat UNKNOWN.
- SUCCEEDED, FAILED, dan EXTERNAL_DUPLICATE terminal. Retry membuat attempt_number baru hanya setelah FAILED; attempt gagal/UNKNOWN tidak menjadi uang keluar. EXTERNAL_DUPLICATE harus menunjuk `RefundPayoutException` VERIFIED dan tidak memiliki payout_id canonical.
- RefundPayout menyimpan hanya satu payout sukses canonical per Refund; attempt bukan fakta uang keluar.

#### 2.15.1 RefundPayoutException — dimiliki Payment

Allowlist: PENDING_REVIEW, VERIFIED, REJECTED.

- PENDING_REVIEW → VERIFIED atau REJECTED satu kali; status final dan identity/source tidak dapat diubah.
- VERIFIED hanya jika satu RefundPayout canonical untuk Refund yang sama sudah ada dan exact RefundPayoutAttempt terkait berstatus EXTERNAL_DUPLICATE; bukti REFUND_PROOF, external provider/account/transfer reference, amount/currency, transferred_at, verifier, dan reason wajib.
- VERIFIED adalah exceptional refund sumber pencairan dana terpisah untuk reconciliation; bukan RefundPayout kedua dan tidak mengubah Refund.status PAID. REJECTED bukan fakta arus kas.
- Entitas ini dimiliki Payment, bukan Finance. Finance hanya membaca VERIFIED sebagai source; Finance tidak membuat atau memverifikasinya.

#### 2.16 TripExecution — legacy schema, bukan domain V1

Allowlist: IN_PROGRESS, COMPLETED, ABORTED.

- Dibuat saat Departure benar-benar dimulai; satu TripExecution per Departure. Start hanya untuk Departure PUBLISHED dan mengunci Departure sebelum membuat execution; Departure terminal tidak dapat dimulai.
- IN_PROGRESS → COMPLETED atau ABORTED. ABORTED setelah trip dimulai tidak otomatis membatalkan Booking, membuat Refund/reschedule, atau mengubah CapacityAllocation. Penanganan peserta dan remedy komersial merupakan SOP/internal NUN di luar workflow Core; Core mencatat lifecycle ABORTED dan Departure History saja.
- COMPLETED dan ABORTED terminal. Penutupan mengubah TripExecution dan Departure ke status terminal secara atomik. Departure History difinalisasi melalui use case Admin terpisah setelah Departure terminal; History untuk Departure CANCELLED menunggu seluruh operator-cancellation resolution terminal.
- Checklist dan crew execution tidak mengubah Booking/payment status secara langsung.

#### 2.17 ChecklistRecord — legacy schema, bukan domain V1

Allowlist: PENDING, COMPLETED, SKIPPED.

- PENDING → COMPLETED atau SKIPPED.
- SKIPPED wajib memiliki alasan pada notes; records yang sudah terminal tidak diubah.
- Checklist item/template snapshot tetap menjaga makna historis.

#### 2.18 CrewProfile

Allowlist: ACTIVE, INACTIVE, ARCHIVED.

- ACTIVE dapat ditugaskan.
- ACTIVE → INACTIVE/ARCHIVED; INACTIVE → ACTIVE/ARCHIVED.
- ARCHIVED terminal untuk penugasan baru; assignment/history lama tetap tersimpan.

#### 2.19 Model operasional PRE_TRIP

V1 tidak memiliki aggregate lifecycle operasional PRE_TRIP. Panduan perlengkapan/persiapan peserta merupakan konten editorial CMS; koordinasi offline oleh NUN berada di luar state sistem. Tidak ada Preparation, READY, penyelesaian checklist, atau status evidence.

#### 2.20 Roster kru Departure

Roster kru Departure merupakan catatan administratif yang dapat ditambah, diedit, dan dihapus; bukan mesin status. Konfirmasi, ketersediaan, dan koordinasi penggantian kru tetap dilakukan secara offline. CrewAssignment yang terikat pada eksekusi tetap merupakan fakta eksekusi yang terpisah, tetapi tidak digunakan/dibuat/diekspose pada NUN V1; tidak ada lifecycle actual/planned assignment dalam scope roster sederhana.

Saat Departure History difinalisasi, snapshot roster kru menyimpan nama tampilan dan label peran sebagai catatan historis, bukan nomor telepon pribadi. Ini terpisah dari snapshot peserta: DepartureHistoryParticipant hanya menyimpan referensi peserta terdaftar dan tidak menyalin nama, NIK, dokumen identitas, atau status kehadiran.

#### 2.21 Pemilik CMS dan revision

Status pemilik data (Pages, TravelProducts, SiteConfiguration): DRAFT, PUBLISHED, UNPUBLISHED.

- DRAFT wajib memiliki current_draft_revision_id.
- PUBLISHED/UNPUBLISHED wajib memiliki published_revision_id.
- Edit published content membuat DRAFT revision baru sementara published pointer tetap.
- PUBLISH memindahkan penunjuk revisi terbit secara atomik dan mempertahankan revision lama sebagai SUPERSEDED.
- UNPUBLISHED menyembunyikan konten tanpa menghapus revisi yang telah diterbitkan.
  Status revisi: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED. Satu DRAFT per owner. Published revision dan revision-media tidak dapat diubah. Bukti Review dicatat terpisah dan hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) per revision. Publish hanya dapat memakai bukti Review dari draf aktif revision yang sama; perubahan draft membentuk revision baru yang belum direview.
  Article dan kategori Article bukan use case CMS V1; jangan mengaktifkan lifecycle atau route Article. GalleryAlbum tetap merupakan record sumber dan tidak memiliki publikasi publik mandiri; galeri publik hanya ditampilkan melalui snapshot Page/SiteConfiguration/TravelProduct yang dipublikasikan.

Konfigurasi global website mencakup kebutuhan presentasi Header/Footer, CTA utama, Navigation, FAQ, dan default SEO. Navigation memiliki tepat dua kelompok menu yang terpisah: `NavigationMenu.code=HEADER` dan `NavigationMenu.code=FOOTER`; `navigation_items.menu_id` menghubungkan setiap item ke kelompoknya. Public DTO memproyeksikan keduanya sebagai `headerNavigation` dan `footerNavigation` yang flat. CTA Header bukan NavigationItem; nilainya disimpan terpisah pada SiteConfigurationRevision sebagai `headerCta` nullable. Perubahan source Navigation/FAQ tidak menjadi public state langsung: konten global mengikuti published SiteConfigurationRevision. Menu hanya merujuk Page/resource yang dimiliki domain asalnya; CMS tidak mengambil alih ownership Catalog TravelProduct.

Metadata SEO global berfungsi sebagai default. Metadata khusus Page dimiliki CMS Page revision; metadata khusus TravelProduct/destinasi atau resource perjalanan lain tetap dimiliki aggregate domain terkait (Catalog bila resource tersebut Catalog-owned). Metadata khusus mengungguli default saat tersedia; jika tidak tersedia, gunakan nilai default global. Field serta resource yang secara teknis mendukung metadata khusus tetap mengikuti kontrak masing-masing. Keputusan domain ini tidak menetapkan bahwa seluruh data Header/Footer/CTA berada di satu row atau satu JSON SiteConfiguration.

##### 2.21.1 TeamMemberProfile dan revision profil tim/pemandu

TeamMemberProfile memiliki lifecycle aggregate yang terpisah dari Page, TravelProduct, dan CrewProfile operasional. UI Admin/website mengikuti Spesifikasi Frontend; publication/media runtime mengikuti Operasional Runtime; acceptance mengikuti Pengujian dan Rilis.

- Aggregate status: ACTIVE, INACTIVE, ARCHIVED.
- Status revisi: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.
- Profil baru dimulai INACTIVE dengan satu draft revision; hanya satu draft aktif per profil.
- Setiap perubahan konten atau asosiasi media menghasilkan revision draft tidak dapat diubah baru dan menandai draft sebelumnya DISCARDED; tidak ada edit in-place pada revision atau association row yang sudah tersimpan.
- Publish draft menggunakan penunjuk draf yang diharapkan, mengunci aggregate/revision/media yang dirujuk, memvalidasi snapshot dan seluruh media CMS_CONTENT + CLEAN + PUBLIC, lalu menerbitkan revision serta mengubah aggregate menjadi ACTIVE secara atomik.
- Penerbitan ulang untuk aggregate INACTIVE dapat menggunakan revisi terbit yang sama dengan penunjuk publikasi yang diharapkan, setelah seluruh media divalidasi ulang. Tidak membuat revision baru.
- Unpublish mengubah aggregate menjadi INACTIVE serta mempertahankan penunjuk publikasi dan riwayat. Archive mengubah status menjadi ARCHIVED sebagai status akhir pada V1.
- Penyajian publik memerlukan aggregate ACTIVE, penunjuk publikasi tepat mengarah ke revision pemilik association, media CMS_CONTENT + CLEAN + PUBLIC, dan usage role yang diizinkan.
- Reorder mengubah sortOrder pada aggregate, bukan revision konten; operasi idempoten dan menginvalidasi cache direktori.
- Preview revision memerlukan cms.team_member.preview, session valid, owner/revision scope, dan Cache-Control: no-store.
- Perubahan status scan setelah publish harus langsung menutup delivery bila asset bukan CLEAN dan memicu invalidasi cache/delivery melalui Outbox.

#### 2.22 Destinasi dan Kategori Pengalaman

Allowlist: ACTIVE, INACTIVE, ARCHIVED.

- ACTIVE dapat dipilih untuk katalog baru dan tampil sesuai publikasi produk.
- INACTIVE tidak tersedia untuk relasi baru tetapi referensi historis dipertahankan.
- ARCHIVED terminal untuk pemakaian baru; tidak menghapus snapshot lama.

#### 2.23 MediaAsset

- visibility: PUBLIC, PRIVATE, RESTRICTED.
- scan_status: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED.
- PENDING_SCAN → CLEAN atau REJECTED.
- CLEAN → QUARANTINED bila terdeteksi risiko setelah scan.
- QUARANTINED → PENDING_SCAN untuk re-scan; dapat → REJECTED.
- REJECTED terminal.
- Public delivery mensyaratkan CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` + `storage_delete_reserved_at IS NULL` + `storage_delete_started_at IS NULL` + `storage_deleted_at IS NULL`. `public_delivery_blocked_at` adalah scanner/owner revocation latch yang terpisah dari tiga deletion latches asset-wide.
- Scanner downgrade/risiko setelah publikasi memblokir delivery segera; rescan CLEAN tidak otomatis membuka kembali delivery. Pembukaan ulang memerlukan MakeMediaPublic owner approval dengan permission, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, AuditEvent, dan Outbox invalidation.
- `storage_delete_reserved_at` tidak dapat dibersihkan untuk membuka kembali asset; `storage_delete_started_at` ditetapkan setelah final dependency/Legal Hold checks sebelum destructive provider request; `storage_deleted_at` hanya setelah exact pinned object version dipastikan tidak ada. Metadata MediaAsset dipertahankan sebagai tombstone non-deliverable.

#### 2.23.1 Siklus hidup MediaAssetUploadIntent

Allowlist target: AUTHORIZED, UPLOADED, CLAIMED, EXPIRED, REVOKED, DELETING, DELETED.

- AUTHORIZED → UPLOADED hanya setelah completion mem-pin exact provider object version/checksum dan recheck asset lifecycle latches.
- UPLOADED → CLAIMED hanya satu kali setelah aggregate pemilik mengikat intent/asset yang tepat; CLAIMED Finance evidence tidak pernah masuk orphan cleanup.
- AUTHORIZED dapat berakhir EXPIRED (berdasarkan expires_at) atau REVOKED oleh owner. UPLOADED tidak menjadi EXPIRED hanya karena capability expiry; owner harus merevoke/membatalkan intent terlebih dahulu sebelum orphan cleanup. CLAIMED tidak dapat masuk orphan cleanup. Hanya EXPIRED/REVOKED yang dapat masuk DELETING lalu DELETED.
- `delete_reserved_at` wajib konsisten untuk DELETING/DELETED; `deleted_at` hanya terisi pada DELETED. DELETED hanya setelah exact pinned object version dipastikan tidak ada.
- Reservation intent tidak menggantikan asset-wide MediaAsset deletion latches. Provider I/O tidak dilakukan saat DB lock dipegang.

#### 2.24 User MFA

mfa_credentials.type: TOTP untuk V1. Credential aktif hanya setelah verified_at terisi dan revoked_at NULL. Recovery code hashed, single-use. MFA step-up policy ditegakkan oleh authorization service; credential state bukan user status.

#### 2.25 Finance

- Expense: RECORDED, VOIDED. VOIDED wajib disertai reason dan AuditEvent; sumber Booking/Payment tidak ditulis ulang.
- RefundPolicy: DRAFT, ACTIVE, RETIRED. Satu versi aktif per code sesuai effective period.
- FinanceAdjustment hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) tanpa status; koreksi melalui adjustment baru.
- ReconciliationRecord hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) tanpa status; tepat satu typed source: PaymentTransaction, RefundPayout sukses, RefundPayoutException VERIFIED, atau PaymentExceptionResolution RETURN_FUNDS finalized. Statement-line tuple unik permanen; batas kumulatif sumber dihitung dari net unreversed matches; koreksi hanya pembalikan penuh hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)).
- FinanceReportExportJob: QUEUED, RUNNING, SUCCEEDED, FAILED, EXPIRED. Worker memakai database-time lease/fencing; artifact, row count, checksum, dan data_as_of hanya ada pada SUCCEEDED; akses yang hanya diberikan kepada pemohon, permission/scope recheck, expiry, dan cleanup idempoten.
- FinanceEvidenceArchive: COPY_PENDING → VERIFY_PENDING → VERIFIED atau QUARANTINED. VERIFIED dan QUARANTINED terminal; hanya VERIFIED exact source object version dengan typed source map lengkap dapat mendukung proof read/original cleanup. Archive private/encrypted dan tidak memiliki URL publik.
- FinanceEvidenceArchiveSource tidak memiliki status; mapping per archive generation hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)), tepat satu FK sumber Finance bertipe (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, atau Expense) dan harus membuktikan source menunjuk MediaAsset yang sama.

#### 2.26 Outbox dan notifikasi

- OutboxMessage: PENDING, PROCESSING, RETRY_WAIT, PROCESSED, DEAD_LETTER.
  - PENDING/RETRY_WAIT → PROCESSING saat pekerja latar memperoleh lease.
  - PROCESSING → PROCESSED setelah durable downstream acknowledgement.
  - PROCESSING → RETRY_WAIT untuk kegagalan sementara; → DEAD_LETTER untuk kegagalan permanen/attempt limit.
  - DEAD_LETTER → RETRY_WAIT hanya melalui replay Admin yang diaudit; event payload, event identity, dan deduplication_key tidak berubah.
  - Lease expiry mengizinkan reclaim PROCESSING secara idempoten.
- NotificationDelivery: PENDING, PROCESSING, RETRY_WAIT, DELIVERED, FAILED, CANCELLED.
- NotificationDeliveryAttempt: STARTED, SUCCEEDED, FAILED; identitas attempt tidak dapat diubah dan hasil hanya dapat ditetapkan satu kali dari STARTED menjadi SUCCEEDED/FAILED.
- Channel allowlist: EMAIL, WHATSAPP, SMS, IN_APP. Provider aktif dipilih terpisah.
- Outbox delivery bersifat at-least-once; deduplication_key dan consumer/provider idempotency mencegah efek ganda.

#### 2.27 Legal Hold dan retensi

> Batas schema V1: `RetentionSubject`/`RetentionAssignment` mengikat retensi `MEDIA_ASSET`. Retensi generik Booking/Participant dan Finance evidence archive bukan scope generic retention engine. Pengecualian V1 adalah cleanup checkout gagal yang tidak pernah menghasilkan transaksi valid: PII Booker dan detail personal peserta dibersihkan setelah 3 hari dari expiry/terminal provider terverifikasi terakhir, setelah seluruh PaymentAttempt terminal dan tidak ada status UNKNOWN, rekonsiliasi, atau exception terbuka. Ini tidak menggunakan `RetentionSubject`/`RetentionAssignment`; tombstone non-PII minimum tetap dipertahankan.

- **TARGET mesin status, bukan runtime saat ini:** LegalHoldCase OPEN/CLOSED. OPEN menahan RetentionSubject yang tertaut melalui LegalHoldSubject; CLOSED melepas hold setelah proses penutupan tercatat. Create/close target mengunci seluruh RetentionSubject tertaut dalam urutan UUID menaik. Hold yang commit sebelum destructive DB commit menghentikan tindakan; hold setelah DB commit menghentikan propagation eksternal yang belum berjalan, tetapi tidak memulihkan data yang sudah terhapus.
- `DataRetentionPolicy`: DRAFT, ACTIVE, RETIRED. ACTIVE wajib memiliki approver, basis, dan canonical `retention_duration_value` + `retention_duration_unit` (`DAY`/`MONTH`/`YEAR`); `retention_days` hanya dipertahankan sebagai legacy compatibility/backfill selama migrasi. Perhitungan MONTH/YEAR memakai kalender. Kebijakan PII peserta valid NUN adalah 12 MONTH kalender dengan tanggal acuan per peserta: Departure aktif `ends_at` terjadwal; timestamp status terminal untuk CANCELLED/FORFEITED sebelum perjalanan; Departure pengganti aktif `ends_at` setelah reschedule. PII Booker mengikuti tanggal retensi paling akhir peserta dalam Booking. Financial/audit facts dan legal obligations tetap dipertahankan; tidak ada default universal.
- **TARGET mesin status, bukan runtime saat ini:** RetentionAssignment PENDING, PROCESSING, RETRY, ON_HOLD, PROPAGATION_PENDING, COMPLETED, WAIVED. ON_HOLD menahan assignment/propagation; setelah hold ditutup, re-evaluation target melanjutkan hanya target yang belum selesai. COMPLETED hanya setelah semua target terkonfirmasi; WAIVED memerlukan keputusan beralasan dan audit.
- AuditEvent outcome: SUCCESS, DENIED, FAILED. Audit hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) dan retensinya terpisah.

#### 2.28 PublicBookingAccessGrant

`PublicBookingAccessGrant` adalah capability browser yang terikat pada satu Booking, bukan akun pelanggan. Cookie, public read/payment routes, expiry/revocation, dan security mengikuti kontrak Kontrak API/Spesifikasi Keamanan/Operasional Runtime; acceptance E2E dimiliki Pengujian dan Rilis.

- Secara aktif bila `revoked_at IS NULL` dan waktu server belum melewati `expires_at`.
- Menjadi revoked ketika `revoked_at` terisi; menjadi expired ketika `expires_at` tercapai. Kondisi tersebut diturunkan dari timestamp, bukan kolom status tambahan.
- Rotasi token mengganti `access_token_hash` secara atomik; token lama langsung tidak berlaku.
- Grant tidak boleh digunakan untuk mengakses Booking lain atau PII lengkap peserta.
- Masa berlaku mengikuti akhir Departure atau waktu Booking terminal ditambah retensi konfigurasi engineering.

#### 2.29 PaymentException dan PaymentExceptionResolution (PaymentExceptionApplication legacy/deferred)

`PaymentException.status` pada schema historis mencakup `OPEN`, `UNDER_REVIEW`, `RESOLVED`, `RETURNED`, `CLOSED`; `RESOLVED` hanya status legacy dari desain aplikasi receipt dan tidak dihasilkan oleh runtime NUN V1.

- `OPEN` dibuat saat event/status Midtrans yang terverifikasi tidak dapat diakui sebagai PaymentTransaction; tidak ada endpoint Admin untuk membuat receipt atau menandai lunas.
- `UNDER_REVIEW` dapat mencerminkan pengembalian dana exception yang masih parsial; `RETURNED` hanya setelah seluruh nominal exception dikembalikan melalui RETURN_FUNDS yang berhasil. Status `RESOLVED` tidak menjadi jalur runtime V1.
- `CLOSED` hanya untuk disposition CLOSE_DUPLICATE/CLOSE_INVALID dengan alasan dan audit; tidak membuat atau mengakui transaksi pembayaran.
- PaymentExceptionReturnPayoutAttempt mengelola percobaan pengembalian dana exception; payout yang berhasil harus diverifikasi dan ditautkan ke PaymentExceptionResolution RETURN_FUNDS.
  NUN V1 tidak memiliki use case aplikasi receipt. PaymentExceptionApplication hanya artefak historis/deferred dan tidak boleh dibuat atau diubah oleh runtime; row lama hanya boleh dibaca untuk audit/migrasi sampai preflight data historis selesai.
- PaymentException hanya berasal dari webhook/event Midtrans dengan signature valid atau hasil Get Status Midtrans yang diverifikasi server. Screenshot/struk peserta melalui WhatsApp hanya konteks penelusuran; tidak ada rekonsiliasi bank/manual receipt atau transfer langsung ke Owner pada NUN V1. Receipt tidak otomatis menjadi PaymentTransaction, mengonfirmasi Booking, atau mengalokasikan dana peserta.
- PaymentExceptionReturnPayoutAttempt allowlist: PENDING, UNKNOWN, SUCCEEDED, FAILED. PENDING → UNKNOWN hanya oleh Admin berizin dengan fresh step-up, reason, dan Idempotency-Key saat hasil transfer belum pasti; PENDING/UNKNOWN menahan percobaan ulang sampai hasil eksternal diverifikasi. PENDING/UNKNOWN → SUCCEEDED atau FAILED hanya setelah verifikasi; percobaan ulang attempt_number baru hanya setelah FAILED. SUCCEEDED wajib terhubung satu-ke-satu ke PaymentExceptionResolution RETURN_FUNDS; REFUND_PROOF harus terikat ke exact attempt yang sama. Attempt PENDING/UNKNOWN/FAILED bukan cash-out dan cash-out hanya diakui melalui resolution yang difinalisasi.
  `PaymentExceptionResolution` merupakan ledger append-only untuk disposition exception dan RETURN_FUNDS. PaymentExceptionApplication tidak termasuk ledger aktif NUN V1; jangan menambah endpoint, permission, atau write path untuk aggregate tersebut.

#### 2.30 PublicPrivateTripRequestAccessGrant (warisan/ditunda)

> Legacy/deferred persistence only — `PublicPrivateTripRequestAccessGrant` tidak diterbitkan pada alur pelanggan NUN V1. Private Trip katalog publik memakai `PublicBookingAccessGrant` setelah Booking standar. Detail grant di bawah dipertahankan hanya sebagai referensi schema historis, bukan route/customer acceptance.

- Aktif bila `revoked_at IS NULL` dan waktu server belum melewati `expires_at`; masa berlaku maksimum 180 hari.
- Dicabut saat Request ditutup atau dikonversi menjadi Booking. Setelah konversi, akses Booking memakai `PublicBookingAccessGrant` terpisah.
- Expiry diturunkan dari timestamp; tidak memerlukan kolom status.
- Grant tidak memberi akses ke Booking, PII peserta, Request lain, atau Offer milik Request lain.
- Kehilangan cookie ditangani melalui bantuan Admin yang diaudit; tidak ada OTP, magic link, akun pelanggan, atau pemulihan lintas perangkat otomatis.

### 3. Allowlist teknis lain

| Kolom                                             | Allowlist                                      |
| ------------------------------------------------- | ---------------------------------------------- |
| payment_stage                                     | FULL, DEPOSIT, BALANCE                         |
| payment_exceptions.status                         | OPEN, UNDER_REVIEW, RESOLVED, RETURNED, CLOSED |
| payment_plan                                      | FULL, DEPOSIT_AND_BALANCE                      |
| private_trip_offer_lines.line_category            | TRIP_SERVICE, TRANSPORT, LODGING               |
| price_packages.code                               | A, B, C                                        |
| capacity_allocations.status                       | ACTIVE, RELEASED                               |
| departures.capacity_unit                          | PARTICIPANT, GROUP                             |
| operational_checklists.scope                      | ON_TRIP, POST_TRIP                             |
| product_safety_notices.severity                   | INFO, CAUTION, WARNING, CRITICAL               |
| notification_templates.channel / delivery channel | EMAIL, WHATSAPP, SMS, IN_APP                   |
| audit_events.outcome                              | SUCCESS, DENIED, FAILED                        |
| data_retention_policies.retention_action          | DELETE, ANONYMIZE, ARCHIVE                     |

### 4. Rujukan keputusan bisnis dan onboarding

Keputusan bisnis CONFIRMED, nilai konfigurasi, dan informasi onboarding dikelola pada [Aturan Bisnis NUN ADVENTURE V1](../business/BusinessRules.md). Dokumen ini tidak membuat ulang daftar pertanyaan klien. Kebutuhan engineering yang belum selesai dicatat pada Pengujian dan Rilis dan tracker `ImplementationProgress.md`; tidak boleh ditulis sebagai keputusan bisnis yang masih menunggu NUN.

### 5. Aturan transisi implementasi

- Gunakan string constants/union types per domain dan validasi request di application layer.
- Conditional UPDATE harus memeriksa status asal dan tepat satu row berubah.
- Lock aggregate root untuk kapasitas, Offer conversion, payment, refund, dan reconciliation.
- Status awal ditulis bersama record/history yang relevan dalam satu transaksi.
- Booking status transition juga membuat BookingStatusHistory.
- Setiap aksi sensitif membuat AuditEvent; audit failure tidak boleh diam-diam diabaikan.
- CHECK SQL berasal dari allowlist dokumen ini. Test harus mencakup seluruh transisi sah, transisi terlarang, state terminal, dan konkurensi.

### 6. Invariant model pembayaran

BookingPriceSnapshot tidak dapat diubah adalah sumber komersial untuk PaymentObligation. PaymentAttempt merupakan jejak setiap attempt provider dan dapat berulang pada satu stage, tetapi hanya satu PaymentTransaction yang diakui per stage. Setiap PaymentTransaction yang diakui memiliki ledger alokasi nominal internal tidak dapat diubah per BookingParticipant; ledger ini menjadi dasar perhitungan paid-share, remaining amount, refund ceiling, dan forfeiture, tetapi tidak mengidentifikasi pengirim dana. Refund untuk peserta hanya boleh memakai sumber transaksi yang memiliki alokasi untuk peserta yang sama. Tidak ada transaksi provider atau PaymentObligation individual per peserta. Nilai DP, deadline, refund schedule, dan konsekuensi komersial tetap ditentukan pada Aturan Bisnis, bukan diulang pada katalog lifecycle ini.

## Aturan Transaksi dan Konsistensi

> Spesifikasi transaksi V1 untuk isolation, lock order, idempotency, rollback, concurrency, dan cross-domain transaction boundary. Dokumen ini menjadi acuan application transaction dan pengujian PostgreSQL; bukan migration SQL atau kontrak API final.

### 1. Tujuan dan prinsip global

Dokumen ini menetapkan urutan operasi atomik, perlindungan konkurensi, idempotensi, dan efek setelah commit untuk transaksi inti Adventure Tour Operator Platform.

Prinsip wajib:

1. Satu use case aplikasi mengorkestrasi satu transaksi PostgreSQL untuk seluruh perubahan yang harus atomik.
2. Transaksi tidak mencakup panggilan HTTP, gateway, email, WhatsApp, object storage, atau layanan eksternal.
3. Semua harga dihitung di server dari katalog/kebijakan yang berlaku. Nilai harga dari browser tidak dipercaya.
4. Nominal uang menggunakan numeric presisi dan selalu bilangan Rupiah bulat tanpa desimal. NUN V1 hanya menggunakan IDR; tidak ada pilihan currency, konversi FX, pengelompokan multi-currency, atau penjumlahan lintas currency. Kolom fisik numeric(14,2) dipertahankan untuk kompatibilitas relasi/snapshot, tetapi migration memasang CHECK amount = trunc(amount) pada seluruh kolom uang numeric(14,2) dan gagal bila data historis mengandung pecahan Rupiah.
5. Snapshot harga, syarat penawaran, dan kebijakan refund yang disetujui tidak berubah akibat perubahan master data.
6. Status Booking, PaymentObligation, PaymentTransaction, Refund, Departure, dan TripExecution adalah state terpisah. `PaymentSubmission`/`PaymentVerification` hanya ekstensi generik pembayaran manual dan tidak digunakan pada NUN V1 Midtrans.
7. Setiap transisi status dilakukan melalui use case domain yang berwenang, dicatat pada history/audit yang sesuai.
8. Kegagalan sebelum commit membatalkan seluruh perubahan atomik; efek eksternal dijalankan setelah commit melalui Outbox.
9. Konflik kapasitas, unique constraint, dan idempotency ditangani sebagai hasil domain yang terdefinisi, bukan diabaikan.
10. Payment plan, DP ratio, deadline pelunasan, refund schedule, forfeiture, dan reschedule adalah keputusan bisnis yang hanya dimiliki [Aturan Bisnis](../business/BusinessRules.md). Dokumen transaksi ini menetapkan orkestrasi PaymentObligation agregat, alokasi peserta, BALANCE aggregate/scoped, locking, idempotency, dan transisi atomik tanpa membuat ulang nilai policy.

### Identifier dan pencarian lintas transaksi

- Saat Booking dibuat, backend menghasilkan `booking_reference` yang unik; reference tidak menunggu pembayaran.
- Setiap row peserta mendapat `participant_reference` unik dan stabil, independen dari nama, NIK, atau pembayaran.
- Setiap PaymentTransaction yang diakui mendapat `transaction_reference` tersendiri; DP dan BALANCE adalah transaksi berbeda.
- Setiap Departure memiliki `departure_reference` tersendiri.
- UUID tetap menjadi primary key relasional; reference bisnis hanya identifier pencarian yang unik dan tidak boleh dipakai sebagai FK.
- Admin yang berwenang dapat menelusuri Booking → peserta → transaksi pembayaran → Departure. Akses sensitif/ekspor/disclosure harus melewati permission check, verifikasi kewenangan/dasar hukum, dan audit event. Jangan menggunakan payment reference sebagai participant identity.

### 2. Batas transaksi, isolation, dan locking

#### 2.1 Isolation level

Baseline V1 menggunakan PostgreSQL `READ COMMITTED` dengan conditional UPDATE dan row-level lock untuk resource yang diperebutkan. Ini cukup untuk pola transaksi yang ditentukan di dokumen ini jika semua jalur penulisan mengikuti aturan lock.

`SERIALIZABLE` bukan default. Gunakan hanya bila invariant tertentu tidak dapat dijamin dengan unique constraint, conditional update, atau row lock yang terukur. Jika digunakan, aplikasi wajib menangani serialization failure dengan percobaan ulang terbatas dan idempotensi yang sama.

Jangan menggunakan SELECT biasa untuk membaca kapasitas lalu melakukan INSERT alokasi tanpa penguncian atau conditional update.

#### 2.2 Urutan lock kanonis

Urutan lock normal untuk resource yang saling terkait adalah:

1. IdempotencyRecord (unique claim) untuk operasi idempoten.
2. Departure yang terlibat, urut berdasarkan UUID menaik bila lebih dari satu.
3. PublicCheckoutContext rows (khusus checkout finalization), urut berdasarkan UUID menaik.
4. Checkout context dan participant slots yang relevan, setelah lock Departure/Offer sesuai urutan kanonis.
5. Booking rows, urut berdasarkan UUID menaik.
6. CapacityAllocation rows yang terkait, urut berdasarkan Departure lalu Booking.
7. BookingParticipant rows yang terlibat, urut berdasarkan UUID menaik; scope BOOKING mengunci seluruh peserta pada Booking.
8. BookingCancellationRequest rows yang diputuskan, urut berdasarkan UUID menaik.
9. DepartureCancellationResolution rows yang diputuskan, urut berdasarkan UUID menaik.
10. PaymentObligation.
11. PaymentException rows, urut UUID menaik bila lebih dari satu.
12. PaymentExceptionReturnPayoutAttempt rows, urut UUID menaik bila transfer RETURN_FUNDS sedang difinalisasi.
13. PaymentExceptionResolution rows yang sudah ada, bila resolusi sedang ditinjau/dikoreksi; row baru bersifat hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)).
14. PaymentSubmission (hanya generic ekstensi pembayaran manual).
15. PaymentAttempt/provider-order claim, bila use case memvalidasi atau mengakui upaya transaksi provider.
16. PaymentTransaction, urut UUID menaik bila lebih dari satu.
    PaymentExceptionApplication rows historis hanya diperiksa dalam read-only audit/preflight sebelum rencana migrasi penghapusan; runtime V1 tidak membuat atau mengaplikasikan row baru.
17. PaymentTransactionParticipantAllocation rows, urut UUID menaik untuk peserta yang terlibat.
18. Refund rows yang sudah ada/akan diubah, urut UUID menaik.
19. RefundPaymentTransactionSource rows terkait, urut UUID menaik.
20. PaymentAllocationAdjustment batch/rows terkait, setelah Refund dan source reservation dikunci.
21. RefundPayoutAttempt lalu RefundPayout rows terkait, urut UUID menaik. Finalisasi payout selalu mengunci Refund lebih dahulu.
22. RefundPayoutException rows terkait, urut UUID menaik; verifikasi duplicate external transfer mengunci Refund → attempt → exception → upload intent/MediaAsset.
23. ReconciliationRecord rows terkait dikunci setelah canonical source row dan dalam urutan UUID menaik; statement-line unique key diklaim pada transaksi yang sama.
24. TripExecution (existing row, atau insert di dalam transaksi start).
25. CrewProfile rows, urut UUID menaik (hanya untuk roster writes yang perlu validasi profile).
26. DepartureCrewRosterEntry rows, urut UUID menaik setelah CrewProfile bila snapshot roster/finalisasi History memerlukannya.
27. DepartureHistoryRecord dan DepartureHistoryParticipant rows.
28. Expense rows untuk void atau pemasangan lampiran, urut UUID menaik; MediaAssetUploadIntent lalu MediaAsset dikunci setelah Expense.
29. FinanceAdjustment original rows untuk reversal, urut UUID menaik. Create adjustment tanpa reversal target tidak mengambil lock sumber operasional.

#### 2.3 Urutan lock khusus Legal Hold dan Retention

> **Batas NUN V1:** urutan ini digunakan untuk Legal Hold dan cleanup MediaAsset yang memang diaktifkan pada V1. Generic Booking/Participant retention, Finance evidence archive, RetentionAssignment queue/lease pekerja latar, serta propagation pekerja latar adalah future target dan tidak diaktifkan. Langkah yang menyebut lease/propagation generic menjelaskan target desain, bukan pekerja latar V1.

Retention merupakan lock domain tersendiri dan tidak menambahkan Booking/payment lock ke urutan kanonis umum. Semua jalur Legal Hold dan destructive retention wajib mengikuti urutan berikut:

1. **Lease claim adalah transaksi pendek dan terpisah.** Worker memilih satu RetentionAssignment due dengan `FOR UPDATE SKIP LOCKED`, menaikkan `attempt_count` sebagai fencing generation monotonik, menetapkan `lease_owner` unik untuk eksekusi claim dan `lease_until` berdasarkan database time, lalu commit. Row lock assignment dilepas sebelum pekerja latar mengunci RetentionSubject atau melakukan I/O; claim transaction tidak pernah memegang lock domain lain.
2. **Execution transaction dimulai setelah claim commit.** Worker memvalidasi ulang status PROCESSING dan pasangan `lease_owner` + `lease_until` + `attempt_count` claim, lalu mengunci `RetentionSubject` terkait (`FOR UPDATE`).
3. Worker mengunci/membaca seluruh `LegalHoldSubject` untuk retention subject tersebut, lalu `LegalHoldCase` terkait dalam urutan UUID menaik; status OPEN berarti hold aktif. Jika subject memiliki MediaAsset target, MediaAsset dikunci setelah seluruh lock Legal Hold.
4. Worker memvalidasi ulang tidak dapat diubah policy snapshot, due timestamp berbasis database time, typed source pointer, dan status hold. Hold aktif atau status hold tidak dapat diverifikasi menghasilkan tanpa tindakan/ON_HOLD; tidak ada destructive DB mutation.
5. Setiap perubahan state/progress RetentionAssignment memakai conditional fenced UPDATE yang mensyaratkan status PROCESSING serta `lease_owner`, `lease_until`, dan `attempt_count` masih sama dengan claim yang sedang berjalan. Update dilakukan setelah lock RetentionSubject → LegalHoldSubject → LegalHoldCase (dan MediaAsset bila relevan); mismatch/expired lease berarti pekerja latar stale dan seluruh transaksi domain dibatalkan. Tindakan database DELETE/ANONYMIZE, pelepasan typed source pointer, perubahan assignment ke PROPAGATION_PENDING, AuditEvent, dan Outbox intent dilakukan atomik. Tidak ada external I/O saat lock ditahan.
6. Setiap target eksternal memiliki satu OutboxMessage dengan deduplication key deterministik assignment+target dan opaque reference tanpa PII. Consumer wajib mengunci RetentionSubject lalu memeriksa ulang Legal Hold sebelum menghapus/mengubah object/index/cache/archive. Hold yang sudah commit menghentikan target yang belum diproses (Outbox tetap RETRY_WAIT); target yang telah selesai tidak dapat dipulihkan oleh hold yang datang belakangan. Assignment COMPLETED hanya jika semua target PROCESSED dan propagation_completed_count = propagation_target_count.

Pembuatan Legal Hold wajib mengunci semua RetentionSubject target dalam urutan UUID menaik sebelum memasukkan LegalHoldSubject; penutupan Legal Hold wajib mengunci semua RetentionSubject tertaut dalam urutan yang sama, lalu LegalHoldCase, sebelum mengubah status menjadi CLOSED. Dengan demikian pekerja latar, create, dan close memakai urutan RetentionSubject → LegalHoldSubject → LegalHoldCase dan tidak membentuk lock inversion. Insert case dan link subject tetap satu transaksi; kegagalan satu subject membatalkan seluruh batch. Untuk hold dengan banyak subject, lock seluruh subject secara terurut sebelum menulis link pertama.

**Titik linearization:** hold yang commit sebelum transaksi destructive DB commit wajib menang dan membatalkan/no-op tindakan database. Hold yang commit setelah destructive DB commit tidak membalikkan perubahan database yang sudah commit, tetapi wajib menghentikan propagation eksternal yang belum berjalan. API/operasional tidak boleh menyatakan data yang sudah dihapus dapat dipulihkan oleh Legal Hold. Assignment baru berstatus COMPLETED hanya setelah seluruh target yang diwajibkan terkonfirmasi; hold selama propagation membuat assignment ON_HOLD dan menyisakan target yang belum diproses.

#### 2.4 Kepemilikan modul dan transaksi command-port

Setiap module hanya menulis tabel milik domainnya. Orchestrator boleh mengoordinasikan beberapa module dalam satu TransactionRunner/connection, tetapi perubahan ke tabel module lain wajib melalui application command port milik module tersebut; query lintas module menggunakan query port/read contract. Jangan menggunakan repository/Prisma model module lain untuk direct table write. Command ports menerima transaction context yang sama sehingga atomicity tidak berubah menjadi beberapa commit. Outbox/event dipakai untuk efek setelah commit seperti payout, notifikasi, dan sinkronisasi resolution.

> **Legacy/deferred — bukan workflow NUN V1.** Urutan berikut dipertahankan hanya sebagai referensi persistence historis; jangan implementasikan sebagai jalur Private Trip katalog.
>
> Legacy/deferred only — konversi PrivateTripOffer adalah satu-satunya alur historis yang memakai urutan khusus: IdempotencyRecord (jika digunakan) → PrivateTripRequest → PublicPrivateTripRequestAccessGrant (untuk verifikasi/revoke grant) → PrivateTripOffer → Departure → PublicCheckoutContext/CheckoutParticipantSlots → Booking → CapacityAllocation → BookingParticipant rows → PaymentObligation. Create/revise/send/supersede/withdraw/accept/decline/expiry dan close Request harus mengunci parent Request terlebih dahulu, lalu grant (bila ada untuk public capability), lalu Offer agar revision mutation, acceptance, expiry, dan closure memiliki urutan konsisten. Admin withdraw memindahkan Offer DRAFT atau SENT ke WITHDRAWN tanpa mengubah snapshot; close/cancel Request juga memindahkan seluruh revision DRAFT/SENT miliknya ke WITHDRAWN dalam transaksi yang sama. Grant Request yang dicabut pada penutupan/konversi harus dikunci setelah parent Request dan sebelum Offer/Departure. Tidak ada alur lain yang boleh mengunci PrivateTripOffer setelah mengunci Departure atau Booking. Dengan demikian tidak terbentuk siklus lock balik antara konversi quotation dan use case Booking lainnya. PublicCheckoutContext dan CheckoutParticipantSlot hanya dikunci saat finalisasi checkout. Tidak ada upload intent identitas atau upload KTP yang mengunci checkout context. Penguncian MediaAssetUploadIntent, MediaAsset, dan resource tujuan mengikuti kontrak Media terpisah serta tidak boleh membalik urutan lock Departure/Booking; cleanup media tidak boleh mengambil lock parent setelah mengunci objek upload.

- Pembatalan membaca sumber Departure dari assignment aktif peserta sasaran, lalu mengunci Departure relevan dalam urutan UUID menaik sebelum Booking, participant, assignment, CapacityAllocation, membership, dan request.
- Reschedule dapat melibatkan peserta pada Departure asal berbeda. Baca assignment aktif tanpa lock, kumpulkan seluruh Departure sumber dan target, kunci Departure unik dalam urutan UUID menaik, lalu Booking, participants/assignments, PaymentObligation, allocations/memberships, dan request. Setelah lock, validasi ulang assignment aktif, eligibility, target dan kapasitas; `bookings.departure_id` tetap immutable sebagai Departure asal checkout.
- Pengakuan pembayaran Midtrans yang dapat mengubah Booking menjadi CONFIRMED mengklaim provider-event IdempotencyRecord terlebih dahulu, membaca Departure tanpa lock, lalu mengunci Departure → Booking → PaymentObligation → PaymentAttempt/provider-order claim → PaymentTransaction → PaymentTransactionParticipantAllocation rows dalam urutan peserta yang stabil. PaymentSubmission tidak menjadi source/lock pada NUN V1. Setelah konfirmasi, peserta menjadi eligible untuk manifest berdasarkan Booking dan CapacityAllocation; tidak ada attendance write.
- Konfirmasi Booking, penulisan roster kru Departure, pembaruan jadwal Departure, dan finalisasi history mengunci Departure sebelum row turunan yang berada dalam scope-nya. Konfirmasi Booking tidak mengunci Booking sebelum Departure.
- Departure crew roster writes lock Departure → CrewProfile rows in stable UUID order → roster entry rows. No CrewRole, overlap, buffer, or planned/actual handoff locks exist for roster kru sederhana V1.
- Awal TripExecution mengunci Departure dan membuat TripExecution; proses ini tidak mengunci atau memvalidasi Preparation PRE_TRIP dan tidak menyalin row roster kru.
- History correction setelah finalization mengunci Departure → current history revision → participant snapshots; revision lama tidak diubah.
- Jangan menahan lock sambil menunggu tindakan manusia, provider, atau layanan eksternal.
- Deadlock PostgreSQL tetap mungkin terjadi karena operasi lain; tangani SQLSTATE deadlock dengan percobaan ulang terbatas pada keseluruhan use case yang idempoten.

#### 2.5 Batas waktu dan percobaan ulang

Transaksi harus singkat. Query yang melakukan scan besar, upload file, pengiriman notifikasi, atau kalkulasi eksternal dikerjakan di luar transaksi. Gunakan batas percobaan ulang kecil dengan jitter untuk deadlock/serialization failure; jangan percobaan ulang semua error database. Unique violation yang menunjukkan request duplikat harus dibaca sebagai hasil idempotensi atau konflik domain.

#### 2.6 Penguncian khusus Finance dan snapshot laporan

- Expense void dan attachment claim sama-sama mengunci row Expense terlebih dahulu. Setelah Expense, attachment claim mengunci MediaAssetUploadIntent lalu MediaAsset; void tidak mengambil lock media karena tidak mengubah attachment. Attachment claim hanya boleh berhasil saat Expense masih RECORDED. Jika void telah commit lebih dahulu, claim ditolak; jika claim commit lebih dahulu, void tetap mempertahankan attachment yang sudah terpasang. Tidak ada alur yang mengunci MediaAsset/intent lalu mengambil lock Expense.
- FinanceAdjustment reversal mengunci original FinanceAdjustment row sebelum memeriksa ulang eligibility/reversal target dan memasukkan reversal. UNIQUE partial index tetap menjadi guard terakhir terhadap reversal kedua; konflik concurrent dipetakan ke hasil domain yang deterministik. Tidak ada lock pada referenced operational source karena pointer tersebut bukan write-through FK.
- Overview dan export report yang membutuhkan satu keadaan lintas-query harus membaca dalam satu transaksi read-only `REPEATABLE READ`. Snapshot PostgreSQL pertama menjadi batas konsistensi; `data_as_of` diambil dari database pada awal transaksi/snapshot dan disimpan bersama hasil export. Jangan memakai beberapa query `READ COMMITTED` terpisah lalu mengklaim satu snapshot konsisten. Transaksi report tidak mengambil row lock dan tidak menahan transaksi selama storage I/O. Expense void yang commit sebelum snapshot terlihat VOIDED; void yang commit setelah snapshot tidak mengubah hasil snapshot tersebut. Overview yang menjalankan satu query atomik boleh memakai statement snapshot tunggal.

### 3. Idempotensi dan request berulang

#### 3.1 Kontrak key

Operasi mutatif dari klien publik atau provider wajib menerima/membentuk idempotency key dengan scope yang jelas. Record mengikat:

- scope operasi dan identitas pemanggil;
- idempotency key;
- hash payload kanonis (untuk payload publik yang memuat PII gunakan keyed HMAC, bukan hash tanpa kunci yang memungkinkan tebakan offline);
- status/hasil operasi;
- referensi hasil yang dapat dibaca ulang;
- waktu pembuatan dan kebijakan retensi.

Record disimpan pada tabel `idempotency_records`; scope mencakup jenis operasi dan identitas pemanggil, sedangkan response_reference adalah referensi hasil non-FK yang tidak boleh digunakan untuk melewati otorisasi. Key yang sama dan hash payload sama mengembalikan hasil operasi pertama, bukan membuat transaksi baru. Key yang sama dengan hash berbeda ditolak sebagai konflik. Key tidak boleh digunakan lintas akun/scope untuk mengakses hasil milik pihak lain.

Pembuatan record key dan hasil bisnis harus berada pada transaksi yang sama. Jika proses perlu status IN_PROGRESS lintas transaksi, desain lease/timeout harus ditambahkan secara eksplisit; baseline V1 menghindari proses transaksi panjang.

#### 3.2 Operasi yang wajib idempoten

- Pembuatan Booking.
- Penerimaan PrivateTripOffer (legacy/deferred; bukan operasi idempoten V1).
- Pengiriman PaymentSubmission (generic ekstensi pembayaran manual; tidak tersedia pada NUN V1 Midtrans).
- Verifikasi PaymentSubmission (generic ekstensi pembayaran manual; tidak tersedia pada NUN V1 Midtrans).
- Webhook provider pembayaran.
- Pembatalan Booking.
- Pelepasan CapacityAllocation.
- Reschedule Booking.
- Expiry pekerja latar.
- Pemrosesan Outbox dan notifikasi.

Daftar di atas memuat use case inti dan bukan allowlist tertutup. Seluruh mutasi Admin yang pada API V1 summary/kontrak domain ditandai `Wajib` atau mewajibkan `Idempotency-Key` juga harus mengikuti kontrak key §3.1, meskipun tidak diulang satu per satu pada daftar ini. Kontrak endpoint tetap menjadi sumber eksplisit header/key per route; tidak boleh ada detail route yang menghilangkan key ketika API summary menyatakan Wajib. Worker/Outbox consumer harus memakai deduplication identity deterministik dan memvalidasi ulang guard domain sebelum side effect.

Unique constraint tetap diperlukan sebagai pertahanan database, karena idempotency key tidak menggantikan unique business key.

### 4. Booking Open Trip

#### 4.1 Validasi sebelum transaksi

Aplikasi memvalidasi format request dan menghitung kalkulasi awal dari sumber tepercaya:

- Produk berstatus dapat dipesan dan bertipe OPEN_TRIP.
- Departure milik produk yang sama, aktif, berada dalam booking window, dan belum ditutup.
- Paket harga berlaku untuk produk dan periode pemesanan.
- Add-on tersedia untuk produk dan kuantitas berada dalam batas.
- Titik kumpul tersedia untuk Departure; penyesuaian harga mengikuti aturan paket.
- Jumlah peserta valid dan memenuhi batas paket.
- Kontak pemesan dan data peserta memenuhi field wajib yang telah ditetapkan.
- Kebijakan refund resmi yang berlaku harus tersedia, ditampilkan, disetujui pelanggan, dan disimpan sebagai tidak dapat diubah snapshot sebelum checkout berbayar production diaktifkan. NUN menyediakan/menyetujui isi kebijakan bisnis; ZiroCraft membangun publication gate dan snapshot. Jika kebijakan belum tersedia, checkout berbayar production diblokir. Sistem tidak boleh mengarang aturan.

Hasil kalkulasi awal bukan reservasi dan tidak menjamin slot tersedia. Harga dan kelayakan diperiksa kembali saat transaksi.

#### 4.2 Validasi data peserta sebelum transaksi Booking

Tidak ada upload KTP pada V1. NIK dikirim sebagai teks, divalidasi, dan dienkripsi saat BookingParticipant disimpan.

1. Website membuat PublicCheckoutContext dengan expiry terbatas dan CheckoutParticipantSlot yang dibuat server.
2. Browser tidak meminta upload KTP. Booker mengirim data peserta sebagai teks, termasuk NIK.
3. Browser mengirim data peserta termasuk NIK sebagai string; backend memvalidasi format dan menerapkan enkripsi sebelum penyimpanan.
4. Checkout hanya dapat difinalisasi setelah seluruh field wajib peserta valid, termasuk NIK 16 digit.
5. Checkout context dan slot peserta adalah identifier teknis sementara; keduanya bukan akun pelanggan, login, OTP, invitation link, atau payment link.
6. NIK dan PII peserta dienkripsi dan dibatasi aksesnya. Tidak ada file identitas atau MediaAsset KTP.

> Detail checkout, data peserta, akses Booker, transaksi, dan kriteria penerimaan: [Desain checkout dan identitas peserta V1](../runtime/RuntimeOperations.md). Checkout context dan slot peserta adalah state intake sementara; tidak ada upload foto KTP.

#### 4.2.1 Urutan transaksi Booking

1. Mulai transaksi dan klaim IdempotencyRecord.
2. Untuk Open Trip maupun Private Trip katalog publik, kunci Departure dan PricePackage dalam urutan kanonis; urutan khusus PrivateTripRequest → PrivateTripOffer hanya legacy/deferred dan tidak digunakan pada NUN V1.
3. Kunci PublicCheckoutContext dan validasi cookie credential, target, status/expiry/count, serta membership seluruh slot peserta. Tidak ada row upload KTP atau pemanggilan storage/scanner.
4. Revalidasi status Departure/Offer, booking window, package, Meeting Point, participant count, refund-policy snapshot requirement, dan kapasitas.
5. Hitung ulang harga dari data server yang konsisten.
6. Buat Booker sesuai aturan no-PII-dedup; buat Booking berstatus awal `PENDING_PAYMENT`.
7. Buat satu BookingParticipant per peserta dengan `checkout_participant_slot_id` yang sesuai. Validasi NIK 16 digit sebagai string dan enkripsi sebelum persistence. Tidak ada RestrictedEvidenceRecord KTP atau TemporaryRestrictedUpload yang di-claim.
8. Buat add-on, snapshot harga/syarat/refund policy, dan satu PaymentObligation dengan payment plan yang dipilih.
9. Buat CapacityAllocation ACTIVE dan perbarui counter kapasitas dalam transaksi yang sama.
10. Buat `PublicBookingAccessGrant` dan simpan hash token capability dalam transaksi yang sama; token mentah hanya diterbitkan melalui `Set-Cookie` setelah commit.
11. Buat BookingStatusHistory (bukan DepartureHistory), AuditEvent, OutboxMessage, dan selesaikan PublicCheckoutContext menjadi COMPLETED.
12. Simpan hasil idempotensi dan commit.

Booking tetap `PENDING_PAYMENT` sampai pembayaran awal terverifikasi; selama state ini Booking tidak tampil pada workspace operasional Admin dan peserta tidak dihitung pada Departure. Saat Booking berubah menjadi `CONFIRMED`, Booking masuk workspace operasional dan peserta menjadi eligible untuk manifest melalui Booking dan CapacityAllocation. Tidak ada attendance row, attendance port, atau transaksi Operations tambahan.

> Legacy/deferred only — kontrak historis penerimaan PrivateTripOffer tidak dijalankan pada NUN V1. Tidak ada konversi Offer menjadi Booking. Private Trip katalog publik menggunakan Departure + PricePackage tier dan alur Booking standar.

**Re-scope checkout dan identitas peserta — direct participant checkout:** seluruh data peserta dikumpulkan pada form per orang di halaman checkout website publik. Checkout mengirim `participants[]`; satu Booker dapat mengisi seluruhnya dan mengirim satu Booker-level attestation. Backend membuat satu BookingParticipant per orang dalam transaksi Booking dan menyimpan slot ID yang sesuai. Tidak ada akun pelanggan, participant-intake token, invitation link, delivery channel, OTP, expiry, atau reissue. Backend menggunakan anonymous checkout context + participant slots untuk menjaga konsistensi slot peserta; tidak ada temporary upload KTP atau RestrictedEvidenceRecord KTP. `BookingParticipant.full_name` NOT NULL memastikan Booking tidak dibuat dengan placeholder kosong. migrasi penghapusan upload KTP menghapus persistence dan deferred guard upload KTP lama; tidak diperlukan migration cleanup tambahan sebelum runtime checkout diaktifkan. Kontrak payload/alur berada pada [API Booking & Payment](../api/APIContracts.md) dan [Restricted Evidence dan Checkout Upload Contract](../security/SecuritySpecification.md).

Jika langkah apa pun gagal, rollback juga mengembalikan counter kapasitas. Checkout Booking tidak mengunggah dokumen identitas dan tidak melakukan klaim Restricted Evidence. Unggahan media lain—seperti konten CMS/Katalog, bukti payout refund manual, dan lampiran Finance—mengikuti lifecycle Media terpisah. Bukti pembayaran manual hanya merupakan generic extension untuk instalasi lain dan tidak digunakan pada NUN V1 Midtrans; verifikasi object/scanner dan claim asset tidak menjadi bagian dari transaksi finalisasi checkout identitas. Implementasi boleh mengalokasikan counter sebelum insert Booking atau setelah insert Booking, selama semua perubahan checkout berada dalam satu transaksi dan urutan lock konsisten.

#### 4.3 Rumus kapasitas Open Trip

Untuk Departure dengan `capacity_unit = PARTICIPANT`:

- `requested_units = jumlah peserta aktif yang akan dipesan`.
- Conditional update hanya berhasil jika Departure masih menerima booking dan `capacity_allocated + requested_units <= capacity_total`.
- Jika tidak ada baris yang berubah, kembalikan hasil kuota tidak tersedia.
- Pada saat Booking dibuat, `participant_count` sama dengan jumlah BookingParticipant yang dibuat dari checkout slots; `capacity_units` dan counter konsisten dengan unit kapasitas yang dialokasikan. Setelah cancellation/forfeiture, jumlah ACTIVE boleh lebih kecil tanpa mengubah snapshot `Booking.participant_count`.

Booker dapat mengisi seluruh formulir peserta dalam satu sesi checkout. Setiap peserta tetap disimpan sebagai record tersendiri; data satu peserta tidak boleh disalin otomatis untuk memenuhi data peserta lain. Harga paket dan biaya Meeting Point dihitung per peserta; Add-on hanya masuk ke snapshot jika dipilih dan mengikuti unit/quantity yang telah disahkan. Perubahan harga katalog setelah commit tidak mengubah tagihan Booking.

### 5. Private Trip warisan: Request/Offer/penerimaan (ditunda)

> Legacy/deferred. Tidak ada Request/Offer/acceptance/conversion workflow pada NUN V1. Private Trip katalog publik memakai alur Booking standar; kebutuhan tujuan khusus di luar katalog ditangani NUN di luar sistem.

#### 5.1 Request bukan Booking

PrivateTripRequest menyimpan kebutuhan pelanggan. Pembuatan request:

- tidak membuat Booking;
- tidak membuat PaymentObligation;
- tidak mengunci atau mengalokasikan kapasitas;
- tidak menjanjikan harga atau jadwal sebelum penawaran resmi diterbitkan.

Paket Private Trip standar yang tersedia untuk pembelian publik mengikuti jalur Booking standar. Kebutuhan di luar katalog ditangani langsung melalui kanal komunikasi resmi NUN di luar sistem; tidak ada quotation khusus atau Request/Offer workflow di dalam NUN V1.

#### 5.2 Penerbitan penawaran

Admin membuat revisi penawaran baru yang memuat ruang lingkup, rincian biaya, mata uang, jadwal/rentang tanggal (`proposed_start_at`/`proposed_end_at`), jumlah peserta yang disepakati (`private_trip_offers.participant_count`), kapasitas yang diperlukan, masa berlaku, syarat, dan kebijakan perubahan/pembatalan yang berlaku. Nilai participant_count pada Offer membekukan hasil negosiasi dan tidak bergantung pada requested count awal di Request. Bila Meeting Point dipilih, Offer menyimpan referensi master dan snapshot nama/alamat/instruksi. Itinerary khusus disimpan sebagai ordered `itinerary_snapshot` pada Offer, bukan dipaksakan menjadi itinerary katalog publik. Setiap `private_trip_offer_line` memiliki `line_category`: `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`. Kategori `TRANSPORT` dapat digunakan untuk format perjalanan apa pun bila sesuai itinerary; `LODGING` hanya digunakan pada Private Trip Camping bila diperlukan. Validasi konteks dilakukan pada use case karena CHECK row-local tidak dapat membaca relasi produk/kategori. Kategori tersebut tidak mewakili rental transportasi, armada, atau inventaris penginapan mandiri.

- Setiap revisi memiliki `revision_number` unik dalam satu PrivateTripRequest. Maksimal satu revisi per request boleh berstatus ACCEPTED; unique partial index menjadi perlindungan database. Revisi penawaran yang telah dikirim/diterima tidak boleh diedit diam-diam. Perubahan material membuat revisi baru.
- Revisi lama yang tidak lagi dapat diterima ditandai SUPERSEDED atau EXPIRED sesuai alasan.
- Total penawaran harus sama dengan penjumlahan baris setelah diskon/biaya yang dinyatakan.
- Penawaran yang dikirim adalah snapshot komersial yang dapat diterima pelanggan: line items, harga/currency, terms, jadwal yang ditawarkan, Meeting Point snapshot, dan itinerary snapshot dibekukan bersama revisi. Perubahan material membuat revisi baru.
- Penawaran yang diterima tidak boleh diubah; perubahan berikutnya membutuhkan kesepakatan/revisi baru sesuai kebijakan.

#### 5.3 Penerimaan dan konversi menjadi Booking (legacy/deferred)

> **Bukan workflow NUN ADVENTURE V1.** Rincian transaksi di bawah dipertahankan sebagai dokumentasi historis untuk persistence PrivateTripRequest/PrivateTripOffer. V1 tidak menerima Offer atau mengonversi Offer menjadi Booking. Pemesanan Private Trip publik menggunakan Departure + PricePackage tier dan checkout Booking standar, sama seperti kontrak V1 lainnya.

Dalam satu transaksi (alur legacy):

1. Klaim idempotency key penerimaan.
2. Kunci PrivateTripRequest, lalu PrivateTripOffer.
3. Validasi bahwa Offer milik Request yang benar, Request belum CONVERTED/CANCELLED/CLOSED, Offer berstatus SENT, `valid_until > database transaction time`, belum diterima, pelanggan berhak menerimanya, serta jadwal, agreed participant_count, Meeting Point, dan itinerary yang disepakati sudah terisi pada snapshot. Pemeriksaan waktu database tetap otoritatif meskipun pekerja latar belum sempat menandai Offer EXPIRED.
4. Kunci Departure yang ditetapkan untuk penawaran, jika sudah dibuat; validasi produk, tanggal, status, capacity_unit GROUP, dan kapasitas.
5. Buat atau tetapkan Departure Private Trip dari jadwal yang disetujui pada Offer; salin Meeting Point reference/snapshot dan itinerary snapshot ke Departure/Booking sesuai model, tanpa mengubah snapshot Offer. Itinerary khusus tetap berasal dari Offer snapshot, tidak perlu membuat itinerary_variants publik.
6. Buat Booking dengan referensi Offer sebagai satu-satunya sumber harga khusus; product, currency, grand_total, participant_count, dan Meeting Point Booking harus sama persis dengan Offer.
7. Buat peserta, snapshot harga dari offer, snapshot syarat, satu PaymentObligation, dan CapacityAllocation.
8. Ubah status Offer menjadi ACCEPTED dan Request menjadi CONVERTED; isi accepted_at. Status ACCEPTED berarti pelanggan telah menyetujui Offer dan konversi Booking berhasil dalam transaksi yang sama; tidak ada status CONVERTED terpisah pada Offer.
9. Buat history, audit, outbox, dan hasil idempotensi.
10. Commit.

Unique partial index pada `private_trip_offers.private_trip_request_id WHERE status='ACCEPTED'` memastikan satu Request hanya memiliki satu Offer diterima; unique partial index pada `bookings.private_trip_offer_id` memastikan satu Offer tidak menghasilkan lebih dari satu Booking. Lock Request→Offer menserialisasi revisi yang berbeda; kedua partial unique index tetap menjadi perlindungan database terakhir. Request duplikat dengan key sama menerima hasil pertama.

#### 5.4 Unit kapasitas Private Trip

Untuk Departure dengan `capacity_unit = GROUP`, satu Booking/rombongan memakai satu unit GROUP. Offer participant_count harus sama dengan Booking participant_count dan digunakan untuk manifest, sedangkan capacity_units tetap satu. `capacity_total=1` berarti jadwal khusus satu rombongan; nilai lebih besar memungkinkan beberapa rombongan berbagi Departure bila NUN memilihnya. Jumlah orang tetap disimpan pada `participant_count` dan digunakan untuk manifest, keselamatan, serta batas paket; jangan menyimpulkan unit GROUP dari participant_count.

### 6. Alokasi kapasitas, pelepasan, dan rekonsiliasi

#### 6.1 Assignment peserta ke Departure

BookingParticipantDepartureAssignment adalah sumber kebenaran Departure aktif per peserta setelah checkout. Checkout membuat satu assignment sequence 1 per peserta ke Departure asal. Reschedule menutup assignment ACTIVE lama menjadi RELEASED dan membuat assignment sequence 2 ACTIVE untuk peserta yang dipindahkan. Maksimal satu reschedule pelanggan/operator per peserta; unique participant+sequence dan partial UNIQUE satu assignment ACTIVE per peserta menegakkan batas tersebut. bookings.departure_id tetap Departure asal checkout dan bukan pointer Departure aktif setelah fitur ini.

#### 6.2 CapacityAllocation per cohort Booking–Departure

Satu CapacityAllocation ACTIVE mewakili satu cohort dari Booking yang berada pada satu Departure. Satu Booking dapat memiliki beberapa allocation ACTIVE jika pesertanya tersebar pada Departure berbeda. CapacityAllocationParticipant menghubungkan allocation dengan peserta dan assignment yang tepat. Partial UNIQUE satu allocation ACTIVE per pasangan Booking+Departure mencegah dua allocation cohort aktif terpisah untuk Booking yang sama pada Departure yang sama. Jika peserta dari Booking yang sama bergabung ke Departure yang sudah memiliki allocation aktif, membership ditambahkan ke allocation itu.

Untuk seluruh Departure V1, setiap membership ACTIVE mewakili tepat satu slot peserta. Pelepasan membership peserta FORFEITED mengurangi capacity_units dan menambah kapasitas tersedia tepat satu, tanpa menunggu status peserta lain pada cohort. GROUP merupakan legacy/deferred dan tidak boleh dipilih untuk Departure V1 baru. CapacityAllocation mempertahankan snapshot dan release history; counter dan membership/ledger diperbarui dalam transaksi yang sama.

#### 6.3 Reserve, release, dan rekonsiliasi

Semua Departure sumber dan tujuan dikunci dengan UUID menaik, kemudian Booking, peserta, PaymentObligation, allocation, dan membership sesuai urutan lock kanonis. Target capacity di-reserve sebelum source membership dilepas pada reschedule; H-3 forfeiture melepas tepat satu membership/slot peserta melalui Scheduling command port. Semua mutasi atomik. Rekonsiliasi membandingkan counter Departure dengan SUM capacity_units allocation ACTIVE dan memeriksa membership peserta tepat satu assignment/allocation aktif. Tidak ada auto-correction.

### 7. Pembayaran FULL atau DP + BALANCE

#### 7.1 Kewajiban agregat dan alokasi peserta

Satu Booking memiliki tepat satu PaymentObligation agregat yang amount_due-nya berasal dari BookingPriceSnapshot. FULL dan DEPOSIT 50% tetap dibayar sebagai transaksi provider aggregate per Booking. Setelah DP diakui, BALANCE dapat dibayar dengan dua scope: (a) aggregate sebesar SUM remainingAmount peserta ACTIVE hanya selama seluruh peserta masih berada pada satu active Departure cohort; atau (b) participant-scoped sebesar remainingAmount satu BookingParticipant. Setelah peserta split ke beberapa active Departure cohort, BALANCE wajib participant-scoped. Kedua scope tetap menunjuk PaymentObligation yang sama; tidak membuat child obligation/Booking/provider account.

Nominal participantAmountDue berasal dari BookingPriceSnapshot dan pembagian komponen/add-on yang sudah ditetapkan. paidAmount berasal dari PaymentTransactionParticipantAllocation setelah adjustment yang sah; remainingAmount = max(participantAmountDue - paidAmount, 0). Participant-scoped BALANCE membuat satu PaymentTransaction dan allocation 100% kepada peserta target. Aggregate BALANCE membagi amount secara deterministik ke seluruh peserta ACTIVE menggunakan largest-remainder/tie-breaker yang sudah berlaku. Pengirim dana tidak disimpulkan dari participant scope.

Status PaymentObligation tetap agregat terhadap gross amount_due. Status dan remainingAmount peserta adalah proyeksi ledger individual; PaymentObligation PAID hanya bila gross obligation telah dibayar seluruhnya, sementara collectibleBalance dapat nol setelah peserta FORFEITED/CANCELLED tanpa mengubah gross snapshot atau transaksi historis. `balance_due_at` pada PaymentObligation tidak menjadi deadline otoritatif setelah peserta tersebar pada Departure berbeda; deadline H-3 dibaca dari BookingParticipantDepartureAssignment aktif.

#### 7.2 Ekstensi umum pembayaran manual

PaymentSubmission/PaymentVerification tetap generic extension untuk instalasi lain dan tidak digunakan pada NUN V1 Midtrans. Tidak ada unggah bukti transfer manual.

#### 7.3 Pengakuan otomatis Midtrans

Setiap attempt memiliki provider order reference unik. Webhook signature/merchant/environment/order/amount/currency/status/timestamp divalidasi sebelum pengakuan. Dalam transaksi, lock scope yang relevan dengan urutan Departure UUID menaik → Booking → BookingParticipant/assignment → PaymentObligation → PaymentAttempt. Participant-scoped BALANCE mengunci assignment/participant target; aggregate BALANCE mengunci seluruh active participant assignments terkait sebelum obligation. Provider I/O/Get Status tidak dilakukan saat row lock ditahan. PaymentTransaction, exact participant allocations, obligation status, idempotency, AuditEvent, dan Outbox disimpan atomik.

PaymentTransaction hanya dibuat dari provider success terverifikasi dan harus terikat ke PaymentAttempt yang tepat. Callback duplikat identik idempotent; collision payload/reference atau late/ambiguous status masuk PaymentException/reconciliation. PaymentException tidak membuat transaksi atau alokasi otomatis.

#### 7.4 Invariant tahap dan scope

- FULL eksklusif dengan DEPOSIT/BALANCE dan selalu aggregate.
- DEPOSIT hanya satu transaksi aggregate dan tepat 50% sesuai policy.
- BALANCE hanya setelah DP diakui; amount aggregate = collectibleBalance hanya saat satu active Departure cohort; setelah split amount wajib participant-scoped = remainingAmount peserta yang dituju.
- Satu BALANCE attempt non-terminal pada satu PaymentObligation memblokir attempt BALANCE aggregate maupun participant-scoped lain. Ini mencegah dua Snap order mengklaim saldo yang sama. Retry hanya setelah attempt terminal atau direkonsiliasi.
- Database unique scope: satu PaymentTransaction aggregate per obligation/stage saat booking_participant_id NULL; satu transaksi participant-scoped per obligation/stage/participant saat booking_participant_id terisi. FULL/DEPOSIT tidak boleh memiliki participant scope.
- Semua transaksi mempunyai participant allocation exact-total; participant-scoped transaction hanya boleh memiliki allocation untuk participant yang dituju.
- Under/overpayment, amount mismatch, provider late success, dan unresolved status ditangani sebagai PaymentException; tidak ada pelunasan otomatis berdasarkan UI/browser.

#### 7.5 Dana aktual yang belum dapat diakui

Setiap dana yang diterima provider secara sah tetapi tidak memenuhi obligation/stage/scope/amount/timestamp masuk PaymentException. Receipt tidak membuat PaymentTransaction atau mengonfirmasi pelunasan sampai direkonsiliasi melalui proses yang sah. Untuk participant-scoped BALANCE, exception harus tetap membawa scope participant yang dapat diverifikasi dari attempt; jangan mengalokasikan dana ke peserta lain.

#### 7.6 Saldo setelah lifecycle peserta dan reschedule

collectibleBalance = SUM remainingAmount peserta ACTIVE. Peserta CANCELLED/FORFEITED dikeluarkan dari collectibleBalance; unpaid share tidak dialihkan ke peserta lain. Reschedule normal mengubah assignment Departure dan deadline H-3 peserta tanpa mengubah price snapshot/remainingAmount. Reschedule khusus hanya mensyaratkan remainingAmount peserta sasaran nol bila Departure target H-3 atau lebih dekat; bila target lebih dari H-3, saldo boleh tersisa dan deadline mengikuti H-3 target. Pembayaran/attempt/exception yang relevan harus terverifikasi atau direkonsiliasi sebelum perpindahan. Deadline worker memakai assignment aktif, bukan Booking.departure_id atau satu balance_due_at agregat.

### 8. Pembatalan dan refund

#### 8.1 Pembatalan Booking

V1 tidak menyediakan public refund request form. Pelanggan menghubungi Admin melalui kanal resmi (telepon/WhatsApp); Admin mencatat permintaan dan alasan di Dashboard. Backend membuat `RefundPolicyCalculationSnapshot` tidak dapat diubah per peserta dan menghitung `requested_amount` dari policy version, `paid_share_amount`, dan persentase policy; nominal tidak dikirim/ditentukan pelanggan atau Admin. `days_before_departure` adalah selisih tanggal kalender lokal `DATE(departure_at AT TIME ZONE policy_timezone) - DATE(cancellation_effective_at AT TIME ZONE policy_timezone)`; H-0 berarti kedua tanggal lokal sama. `eligible_amount = ROUND(paid_share_amount * refund_percentage / 100, 0)` memakai PostgreSQL NUMERIC rounding ke Rupiah bulat dengan half-up (nilai positif tepat setengah dibulatkan naik). Admin hanya dapat menyetujui tepat nominal hasil perhitungan atau menolak permintaan. Status PAID hanya ditetapkan setelah satu RefundPayout sukses dengan amount tepat sama dengan approved_amount, payout_reference, dan proof_media_asset_id tersedia; UNIQUE (refund_id) membatasi satu payout sukses, sedangkan percobaan ulang gagal dicatat pada RefundPayoutAttempt.

Pembatalan terdiri dari pengajuan (case) dan keputusan. Mengajukan pembatalan tidak otomatis mengubah status Booking, melepas kapasitas, atau membuat payout.

**Pengajuan cancellation:**

1. Untuk scope PARTICIPANT, baca assignment Departure ACTIVE peserta sasaran; untuk scope BOOKING, kumpulkan seluruh Departure aktif peserta. Kunci Departure unik dengan UUID menaik, lalu Booking dan participants/assignments, kemudian validasi ulang scope/status.
2. Kunci CapacityAllocation terkait, kemudian BookingParticipant sasaran untuk scope PARTICIPANT atau seluruh peserta untuk scope BOOKING (urut UUID menaik) sesuai urutan lock kanonis.
3. Tentukan `scope_type` BOOKING atau PARTICIPANT; scope PARTICIPANT wajib menyertakan `participant_id` yang berada pada Booking tersebut, sedangkan scope BOOKING wajib mengirim `participant_id = NULL`.
4. Di bawah Booking row lock, tolak scope BOOKING bila ada request PARTICIPANT aktif dan tolak scope PARTICIPANT bila ada request BOOKING aktif. Dua peserta berbeda boleh memiliki request PARTICIPANT aktif bersamaan; request duplikat untuk peserta sama ditolak oleh partial UNIQUE.
5. Buat `booking_cancellation_requests` dengan requester type, scope, participant_id, alasan/kategori, waktu, dan snapshot konteks kebijakan.
6. BookingParticipant, Booking, dan CapacityAllocation tidak berubah hanya karena request dibuat.

**Keputusan cancellation:**

1. Kumpulkan Departure dari assignment ACTIVE peserta yang terdampak, kunci Departure unik dengan UUID menaik, lalu Booking dan participants/assignments; jangan memakai bookings.departure_id sebagai pointer jadwal aktif setelah split.
2. Kunci CapacityAllocation, BookingParticipant rows yang terlibat, BookingCancellationRequest, lalu PaymentObligation bila ada, mengikuti urutan lock kanonis.
3. Validasi kewenangan reviewer, status request, waktu keberangkatan, scope, dan aturan pembatalan.
4. Catat keputusan, aktor, waktu, alasan, dan evaluasi policy snapshot.
5. Jika scope BOOKING disetujui, transisikan Booking ke CANCELLED melalui use case Booking. Jika scope PARTICIPANT disetujui, ubah hanya BookingParticipant sasaran menjadi CANCELLED; Booking dan peserta lain tidak ikut dibatalkan. Recompute `collectibleBalance` dari peserta ACTIVE saja, sehingga unpaid `remainingAmount` peserta CANCELLED langsung dihapus dari tagihan dan tidak dialihkan ke peserta lain. Refresh/revoke instruksi BALANCE aktif yang stale secara atomik. Paid-share peserta CANCELLED mengikuti refund policy snapshot; sesuai refund percentage pada policy snapshot [Aturan Bisnis](../business/BusinessRules.md).
6. Jika scope BOOKING disetujui, Booking menjadi CANCELLED. Jika seluruh peserta menjadi terminal melalui pembatalan/forfeiture per peserta, status Booking tidak berubah otomatis dan tidak ada workflow penutupan/rekonsiliasi Booking tambahan; status peserta, Booking, PaymentObligation, dan CapacityAllocation tetap merupakan fakta terpisah. Manifest tidak menampilkan peserta terminal dan collectibleBalance menjadi nol bila tidak ada peserta ACTIVE. Pengajuan/persetujuan cancellation request maupun seluruh peserta yang terminal tidak otomatis melepas atau mengubah CapacityAllocation. Pembatalan peserta CANCELLED tidak otomatis melepas kapasitas; Admin dapat melakukan penyesuaian kapasitas terotorisasi. Forfeiture H-3 secara otomatis melepas tepat satu slot untuk setiap peserta sasaran melalui Scheduling dalam transaksi yang sama; tidak ada unit kapasitas GROUP pada Departure V1. Slot peserta yang hangus tidak dialihkan otomatis. Pembatalan Departure oleh NUN mengikuti DepartureCancellationResolution tersendiri dan hanya mengubah kapasitas sesuai keputusan eksplisit resolution.
7. Buat kewajiban/record refund bila diperlukan sesuai kebijakan; jangan menandainya selesai.
8. Simpan status history, audit, outbox, lalu commit.

Untuk pembatalan peserta yang disetujui, peserta terkait menjadi `CANCELLED`; pada business deadline [Aturan Bisnis](../business/BusinessRules.md) status menjadi `FORFEITED`. Peserta lain dalam Booking tetap aktif bila kewajiban mereka terpenuhi. Slot peserta yang CANCELLED atas permintaan peserta tidak dilepas otomatis dan memerlukan penyesuaian Admin terotorisasi. Sebaliknya, peserta FORFEITED pada H-3 melepas tepat satu slot secara otomatis melalui Scheduling. Keduanya tidak memengaruhi slot peserta lain. Pelepasan kapasitas tidak menunggu payout refund. Kegagalan payout tidak mengembalikan peserta/Booking menjadi aktif.

#### 8.2 Kebijakan refund

- Kebijakan yang berlaku saat pelanggan menyetujui Booking dibekukan pada booking_refund_policy_snapshots.
- Refund percentage, eligibility window, reschedule frequency/deadline/price, dan availability rule mengikuti keputusan tunggal [Aturan Bisnis](../business/BusinessRules.md). Backend menghitung nominal eligible dari snapshot; Admin hanya approve seluruh nominal hasil perhitungan atau reject. Pada rentang 0%, tidak dibuat Refund dengan nominal nol.
- Pembatalan peserta dan pembatalan oleh NUN adalah aggregate/proses terpisah. Pilihan operator cancellation mengikuti keputusan [Aturan Bisnis](../business/BusinessRules.md).
- Checkout berbayar production baru boleh dibuat setelah kebijakan refund resmi dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot. Booking legacy yang tidak memiliki snapshot kebijakan tidak boleh diberi angka rekaan; kasusnya ditangani melalui review/manual sesuai keputusan yang tercatat dan audit.
- Kebijakan yang diubah berlaku ke Booking baru sesuai effective period; jangan mengubah snapshot Booking lama.

#### 8.3 Persetujuan dan payout refund

Refund memiliki lifecycle tersendiri: REQUESTED → APPROVED/REJECTED → PROCESSING → PAID atau CANCELLED sesuai kebijakan final. Kegagalan transfer adalah status attempt, bukan kegagalan terminal kewajiban Refund. Timeout/hasil provider yang tidak pasti menjadi attempt UNKNOWN (bukan FAILED); selama UNKNOWN, Refund tetap PROCESSING dan attempt baru dilarang sampai status eksternal direkonsiliasi menjadi SUCCEEDED atau FAILED.

Saat menyetujui:

1. Semua operasi yang membuat/mengubah komitmen refund atau backing allocation memakai satu lock order: PaymentObligation → seluruh PaymentTransaction sumber (UUID menaik) → seluruh PaymentTransactionParticipantAllocation terkait (UUID menaik) → seluruh Refund yang sudah/akan memakai allocation tersebut (UUID menaik) → RefundPaymentTransactionSource rows (UUID menaik) → PaymentAllocationAdjustment rows (UUID menaik); adjustment batch identity tetap append-only dan tidak perlu dikunci terpisah karena Booking lock menserialisasi penulisan batch. Untuk cancellation, Departure dan Booking dikunci lebih dahulu sebelum urutan payment ini. Lock set harus mencakup seluruh Refund REQUESTED/APPROVED/PROCESSING/PAID yang menunjuk allocation sumber, bukan hanya Refund yang sedang diproses.
2. Setiap PaymentTransaction sumber wajib memiliki alokasi untuk peserta Refund yang sama; transaksi milik peserta lain tidak boleh menjadi sumber Refund. Saat Refund REQUESTED dibuat, `refund_payment_transaction_sources` mengikat source_amount per transaksi dan menjadi reservation/commitment terhadap refundable share; total source_amount per Refund harus sama dengan nominal eligible `requested_amount` hasil policy snapshot. Saat APPROVED, `approved_amount` wajib sama persis dengan `requested_amount`; Admin tidak dapat menurunkan/menaikkan nominal atau membuat amendment discretionary. Koreksi hanya melalui pembatalan/penolakan dan evaluasi ulang policy/sumber melalui use case terotorisasi.
3. Hitung source commitment seluruh Refund berstatus REQUESTED, APPROVED, PROCESSING, PAID, termasuk Refund yang dibuat bersamaan; REJECTED/CANCELLED tidak lagi mengunci refundable ceiling setelah terminal transition commit.
4. Pastikan total source commitment seluruh Refund aktif tidak melebihi total pembayaran bersih PaymentObligation maupun paid-share peserta; source_amount per transaksi tidak melebihi net allocation peserta setelah seluruh adjustment. Perhitungan dilakukan dari ledger sumber dan reservation aktif, bukan hanya approved_amount.
5. Pastikan `approved_amount = requested_amount` saat APPROVED dan mata uang cocok. `requested_amount` adalah nominal hasil perhitungan server, bukan input bebas; jika policy menghasilkan 0%, tidak dibuat Refund.
6. Simpan aktor, alasan, nominal hasil policy, versi snapshot, dan status keputusan. APPROVED menetapkan `approved_amount` sama dengan `requested_amount`; REJECTED tidak menghasilkan payout.

Refund baru PAID setelah tepat satu `RefundPayout` sukses dengan amount sama persis dengan `approved_amount`, `payout_reference`, dan `proof_media_asset_id` tercatat. Finalisasi payout attempt mengunci Refund lalu attempt (dan tidak mengubah source reservation); hanya satu upaya berstatus PENDING/UNKNOWN boleh aktif per Refund. Attempt UNKNOWN menahan percobaan ulang sampai hasil transfer dipastikan. Admin dapat menandai UNKNOWN dengan reason/idempotency; status hanya berubah menjadi SUCCEEDED, FAILED, atau EXTERNAL_DUPLICATE setelah verifikasi eksternal. Retry hanya dibuat setelah attempt sebelumnya FAILED. Satu unique RefundPayout per refund_id adalah pertahanan database terakhir. Dua transfer eksternal yang sama-sama berhasil karena race tetap hanya menghasilkan satu RefundPayout canonical. Transfer tambahan yang diverifikasi dicatat sebagai RefundPayoutException hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)), dan attempt terkait menjadi EXTERNAL_DUPLICATE; exception VERIFIED adalah typed sumber pencairan dana terpisah, tidak mengubah Refund PAID atau membuat payout kedua. Bukti REFUND_PROOF, external reference, waktu, reason, actor, verifikasi bank/provider, dan AuditEvent wajib; Finance merekonsiliasinya sebagai exceptional refund cash-out. UNIQUE (`refund_id`) pada `refund_payouts` menegakkan satu payout sukses per Refund melalui migrasi batas satu payout sukses per Refund; migrasi RefundPayoutException menegakkan UNKNOWN → EXTERNAL_DUPLICATE hanya setelah RefundPayoutException VERIFIED; kegagalan/percobaan ulang tetap dicatat sebagai `RefundPayoutAttempt` dan tidak dihitung sebagai uang keluar. Finance mengakui fakta refund selesai; perubahan status Booking tidak menulis ulang transaksi pembayaran.

#### 8.4 Pembatalan Departure oleh NUN

Pembatalan oleh operator tidak menggunakan `booking_cancellation_requests`, karena tabel tersebut merekam permintaan pembatalan pelanggan. Operator cancellation dimulai dari satu `departure_cancellation_events` pada Departure, lalu satu `departure_cancellation_resolutions` per Booking terdampak.

1. Admin mengunci Departure dan membuat `DepartureCancellationEvent`, mengubah Departure PUBLISHED → CANCELLED, serta membuat satu resolution PENDING untuk setiap Booking yang memiliki allocation ACTIVE pada Departure tersebut; semua perubahan ini atomik. Departure CANCELLED langsung menolak checkout/acceptance baru.
2. Resolution PENDING menunggu pilihan Booker; `customer_choice` NULL. Booker menyampaikan pilihan kepada NUN melalui kanal operasional; Admin berwenang mencatatnya pada Admin workflow. Tidak ada customer account, OTP, customer portal, atau public resolution endpoint. FULL_REFUND dapat diproses setelah pilihan dan actor/time Admin dicatat. Untuk RESCHEDULE, pilihan dan target hanya di-commit bersama transaksi pemindahan setelah Departure tujuan lolos validasi dan kapasitas berhasil di-reserve. Lock Departure asal/tujuan UUID menaik → Booking → allocation/resolution. Jika target penuh/tidak kompatibel, rollback dan resolution tetap PENDING tanpa choice/target agar Booker dapat memilih target lain atau FULL_REFUND. Pilihan yang sudah diproses tidak dapat diganti diam-diam.
3. Untuk `FULL_REFUND`, Scheduling mengunci Departure sumber → Booking → allocation → resolution, lalu mengorkestrasi tiga owner: `Booking.CancelByOperator` (Booking menulis status CANCELLED + BookingStatusHistory), Scheduling melepaskan allocation/counter miliknya, dan `Payment.CreateOperatorRefunds` (Payment menulis Refund/source/payout request). Semua record database yang wajib atomik memakai transaction context yang sama; tidak ada cross-module table write. Payment menjalankan payout setelah commit melalui Outbox. Bila tidak ada dana yang pernah diakui, Payment tidak membuat Refund/Payout sintetis dan Scheduling dapat menyelesaikan resolution sebagai no-cash outcome dengan AuditEvent.
4. `RESCHEDULE` memindahkan seluruh Booking ke Departure tujuan yang tersedia tanpa biaya tambahan hanya jika Booking belum pernah dipindahkan sebelumnya. Untuk CUSTOMER_REQUEST, Booking menjadi orchestrator per peserta: Booking menutup assignment Departure aktif asal, meminta Scheduling join/reserve membership pada target, lalu meminta Scheduling release membership sumber dalam transaction context yang sama. `bookings.departure_id` tidak berubah. Untuk OPERATOR_CANCELLATION, Scheduling tetap menjadi orchestrator dan meminta Booking memindahkan hanya peserta yang berada pada Departure yang dibatalkan; peserta Booking pada Departure lain tidak ikut dipindahkan. Kedua jalur tidak mengubah pointer Departure checkout pada Booking. Kedua jalur memakai transaction context yang sama dan tidak membentuk dependency cycle antar-orchestrator. Jika target tidak tersedia, rollback dan resolution tetap PENDING; jangan melepaskan allocation sumber sebelum target berhasil.
5. Status resolution COMPLETED hanya setelah pembatalan/refund yang diwajibkan atau reschedule berhasil. Status event RESOLVED setelah semua resolution tidak lagi PENDING; CLOSED setelah semua resolution terminal (COMPLETED/CANCELLED). Setiap perubahan dicatat AuditEvent/Outbox; notifikasi gagal tidak membatalkan transaksi sumber.

Alur ini hanya untuk pembatalan oleh NUN (misalnya cuaca/force majeure atau kuota tidak terpenuhi), dengan pilihan operator cancellation sesuai [Aturan Bisnis](../business/BusinessRules.md). Pembatalan yang diminta peserta menggunakan `BookingCancellationRequest` dan policy snapshot peserta pada §8.2; jangan menerapkan pilihan operator ini sebagai pengganti kebijakan peserta.

### 9. Reschedule Booking

Reschedule adalah perpindahan satu atau beberapa peserta dari satu Booking ke Departure pengganti, tanpa membuat Booking baru atau mengubah harga/snapshot komersial. Permintaan masuk melalui WhatsApp resmi NUN dan Admin memprosesnya pada Dashboard; tidak ada portal peserta, login, public link, atau public mutation endpoint.

- Identitas/entitlement reschedule melekat pada BookingParticipant.participant_reference (Kode Peserta) di bawah booking_reference, bukan pada Booking. Maksimal satu kali per peserta sepanjang jalur pelanggan/operator. Peserta yang tidak ikut dipindahkan tidak menghabiskan haknya. Peserta FORFEITED/CANCELLED tidak dapat dipindahkan.
- Jalur normal: request diterima paling lambat H-7 sebelum Departure assignment aktif asal. Tidak wajib melunasi saat perpindahan; remainingAmount peserta mengikuti deadline H-3 Departure pengganti.
- Admin-assisted WhatsApp exception: request setelah cutoff H-7 dapat diproses dengan approval Admin. Peserta tidak boleh FORFEITED atau pernah reschedule; target harus memenuhi eligibility/capacity rules. RemainingAmount wajib lunas dan terverifikasi sebelum execute hanya jika target H-3 atau lebih dekat; target lebih dari H-3 boleh menyisakan saldo dengan deadline H-3 target.
- Kedua jalur boleh memilih Departure mendatang mana pun tanpa batasan dekat/jauh, selama Trip/TravelProduct, participation type/format, dan PricePackage tetap sama; target PUBLISHED, availability ON, booking window terbuka, Meeting Point kompatibel, dan kapasitas cukup.
- Harga dan kewajiban komersial tetap dari BookingPriceSnapshot awal. Tidak ada reschedule fee, repricing, charge, atau refund selisih.
- Kode Peserta hanya identifier; Admin wajib memverifikasi pemohon melalui nomor WhatsApp terdaftar atau prosedur setara.
- Jika reschedule rombongan, backend mengevaluasi setiap peserta sendiri; hanya peserta yang eligible dan memenuhi syarat pembayaran dipindahkan. Peserta lain tetap di Departure masing-masing.

Dalam satu transaksi perintah reschedule:

1. Klaim IdempotencyRecord; Admin mengattestasi pemohon telah diverifikasi melalui nomor WhatsApp terdaftar/prosedur setara; simpan requester_verified_at dan requester_verification_method dari server. Catat request_received_at dari pesan WhatsApp dan recorded_at server terpisah. Klasifikasi jalur dihitung backend dari request_received_at terhadap Departure aktif asal; Admin tidak mengirim enum jalur otoritatif.
2. Kunci seluruh Departure asal/tujuan dalam urutan UUID menaik, lalu Booking, peserta target, assignment, PaymentObligation, CapacityAllocation, dan membership; baca ulang eligibility setelah lock.
3. Pastikan tiap peserta belum FORFEITED/CANCELLED, belum memiliki assignment sequence 2, masih memiliki tepat satu assignment ACTIVE, serta target memenuhi seluruh compatibility/published/availability/window/capacity checks.
4. Untuk kedua jalur, attempt PENDING/UNKNOWN/CREATING atau PaymentException unresolved yang terkait peserta (atau aggregate legacy) memblokir perpindahan. RemainingAmount wajib 0 sebelum execute hanya jika Departure target H-3 atau lebih dekat; jika target lebih dari H-3, saldo boleh tersisa dan deadline dipindahkan ke H-3 target.
5. Reserve/join cohort allocation tujuan dan insert membership peserta baru; release membership asal. Untuk seluruh Departure V1, reserve dan release kapasitas per peserta. GROUP adalah legacy/deferred dan tidak menjadi jalur reschedule V1.
6. Booking module menutup assignment lama dan membuat assignment baru sequence 2 per peserta yang dipindahkan. bookings.departure_id, BookingPriceSnapshot, PaymentObligation, grand_total, participant_count, dan harga peserta tidak berubah.
7. Deadline H-3 peserta mengikuti Departure assignment aktif yang baru; jalur normal dan jalur khusus dengan target lebih dari H-3 boleh membawa sisa saldo dengan deadline H-3 target. Jika target H-3 atau lebih dekat, sisa saldo wajib lunas sebelum assignment baru dibuat.
8. Simpan request/movement history, AuditEvent, Outbox, dan idempotency result atomik.

PaymentObligation tetap satu per Booking. BALANCE PaymentAttempt/PaymentTransaction dapat scoped ke satu booking_participant_id atau aggregate. Untuk participant-scoped BALANCE, amount = remainingAmount peserta itu; transaction allocation seluruhnya ke peserta tersebut. Untuk aggregate BALANCE, amount = SUM remainingAmount peserta ACTIVE dan hanya boleh digunakan saat Booking memiliki satu active Departure cohort; setelah split, request wajib participant-scoped. Satu attempt BALANCE non-terminal pada satu obligation mengunci pembayaran BALANCE lain (aggregate maupun participant-scoped) hingga status terminal/reconciled; ini menjaga nominal scoped/aggregate tidak overlap. FULL/DEPOSIT tetap aggregate. Unique transaction scope membatasi satu transaksi sukses aggregate BALANCE atau satu transaksi sukses BALANCE per peserta; callback/provider references tetap unik.

### 10. Manifest peserta dan batas operasional offline

1. Departure memiliki jadwal, opsi Meeting Point yang dikonfigurasi, kompatibilitas paket/itinerary, dan kapasitas.
2. Manifest peserta aktif diturunkan dari Booking CONFIRMED, BookingParticipant ACTIVE, BookingParticipantDepartureAssignment ACTIVE, dan CapacityAllocationParticipant ACTIVE yang allocation serta assignment-nya menunjuk Departure yang sama. Jangan menggunakan bookings.departure_id untuk menentukan Departure peserta saat ini. PENDING_PAYMENT, CANCELLED, FORFEITED, dan membership/allocation RELEASED tidak disertakan.
3. Konfirmasi Booking tidak membuat peserta Operations atau record kehadiran terpisah. Verifikasi pembayaran mengubah Booking melalui use case Booking; Payment tidak pernah menulis data milik Operations.
4. Core V1 tidak menyimpan kehadiran fisik, check-in, status hadir/tidak hadir, atau status keberangkatan aktual. NUN mengonfirmasi kehadiran, mengirim pengingat, menangani keterlambatan, dan mengoordinasikan peserta secara langsung melalui kanal operasionalnya.
5. Departure History menyimpan snapshot akhir Departure, Meeting Point/itinerary terpilih, referensi Booking, dan referensi peserta yang pernah terdaftar melalui ACTIVE/RELEASED CapacityAllocationParticipant membership yang terhubung ke assignment pada Departure tersebut (termasuk membership RELEASED untuk jejak reschedule/operator cancellation), snapshot nama/tugas kru, dan fakta eksekusi yang relevan. Dokumen ini bukan daftar kehadiran.
6. Departure History difinalisasi melalui use case Admin terpisah setelah Departure terminal; untuk operator cancellation, seluruh resolution harus terminal dan event CLOSED. Finalisasi mengunci Departure → Booking rows → CapacityAllocation → BookingParticipant rows → TripExecution → CrewProfile rows → DepartureCrewRosterEntry rows → current history revision, lalu membuat snapshot yang tidak dapat diubah. Koreksi membuat revision baru dengan actor/reason; V1 tidak menambahkan alur koreksi kehadiran atau revisi attendance.
7. Panduan perlengkapan peserta tetap menjadi konten editorial CMS. Operations tidak menyimpan kesiapan PRE_TRIP. Roster kru Departure adalah catatan administrasi sederhana; konfirmasi dan ketersediaan kru tetap offline. Awal TripExecution tidak melakukan handoff kru.
8. Start TripExecution mengunci Departure dan hanya menerima Departure PUBLISHED; bila operator cancellation mengunci dan membatalkan Departure lebih dahulu, start ditolak. Sebaliknya, bila start berhasil lebih dahulu, operator cancellation sebelum-trip ditolak dan penghentian berikutnya menggunakan TripExecution abort.
9. `Operations.CompleteExecution` mengunci Departure → Booking rows (UUID menaik) → CapacityAllocation rows → BookingParticipant rows (UUID menaik) → TripExecution. Operations menulis TripExecution; ia memanggil `Scheduling.CompleteDeparture` untuk status Departure dan `Booking.CompleteForDeparture` untuk Booking CONFIRMED dengan allocation ACTIVE. Booking menulis BookingStatusHistory. Seluruh command ports memakai transaction context yang sama; tidak ada Operations direct write ke tabel Booking/Scheduling. Abort mengubah TripExecution melalui Operations dan memanggil `Scheduling.AbortDeparture` untuk status Departure; tidak ada Booking/Payment side effect otomatis. Departure History bukan efek otomatis dari execution close.
10. Abort mengubah TripExecution ABORTED melalui Operations dan Departure ABORTED melalui Scheduling.AbortDeparture dalam satu transaksi. History difinalisasi kemudian melalui use case Admin terpisah. Abort tidak otomatis mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation. Penanganan peserta dan remedy komersial setelah trip dimulai lalu dihentikan merupakan SOP/internal NUN di luar workflow Core; Core tidak mengotomatisasi refund, kompensasi, reschedule, atau perubahan kapasitas.

### 11. Booking expiry dan pekerja latar

Expiry transaksi Midtrans yang dikonfigurasi/dikembalikan dan diverifikasi setelah merchant onboarding disimpan pada `PaymentAttempt.provider_expires_at`; kolom legacy `payment_instructions.valid_until` bukan sumber expiry provider. Tidak boleh mengasumsikan `issued_at + 15 minutes`. Jika provider menyatakan transaksi expired, proses expiry mengunci Booking/Departure/PaymentAttempt sesuai urutan lock kanonis, memeriksa Get Status dan timestamp transaksi provider, lalu mengubah Booking menjadi `EXPIRED`, menandai PaymentAttempt terminal sesuai status penyedia pembayaran, dan mengubah CapacityAllocation menjadi `RELEASED` secara atomik/idempoten tepat satu kali. Callback yang terlambat tidak otomatis berarti pembayaran terlambat. Tidak ada reaktivasi Booking atau reacquisition kapasitas otomatis. Business deadline peserta tetap merupakan policy terpisah yang dimiliki [Aturan Bisnis](../business/BusinessRules.md).

Worker:

1. Memilih kandidat yang due dengan query terindeks dan `FOR UPDATE SKIP LOCKED`.
2. Memvalidasi ulang deadline dan status setelah lock.
3. Mengunci Departure lalu Booking mengikuti urutan kanonis; bila diperlukan, ambil kandidat tanpa lock terlebih dahulu kemudian jalankan transaksi per Booking.
4. Transisikan Booking menjadi EXPIRED jika masih memenuhi syarat.
5. Lepaskan alokasi hanya jika masih ACTIVE.
6. Terapkan aturan payment/refund untuk uang yang telah diterima sebagai proses terpisah; pembayaran terlambat tidak otomatis mengaktifkan Booking.
7. Simpan history, audit, outbox, lalu commit.

Worker boleh berjalan berulang atau paralel. Transisi status dan pelepasan alokasi harus idempoten. Gunakan indeks pada status dan deadline untuk menghindari scan seluruh tabel.

### 12. Outbox transaksional dan notifikasi

- OutboxMessage ditulis dalam transaksi yang sama dengan perubahan domain yang menghasilkan event.
- Worker mengklaim pesan tersedia dengan `FOR UPDATE SKIP LOCKED`, mencatat lease/attempt, lalu melakukan pengiriman di luar transaksi database utama.
- Semantik pengiriman adalah at-least-once; duplikasi mungkin terjadi. Setiap consumer/provider call menggunakan event ID atau idempotency key agar efek ganda dicegah.
- Kegagalan sementara dijadwalkan ulang menggunakan backoff dan batas percobaan ulang. Kegagalan permanen masuk dead-letter/manual review.
- NotificationDelivery adalah satu delivery per pesan, penerima, dan kanal; setiap percobaan disimpan hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) pada tabel NotificationDeliveryAttempt agar riwayat percobaan ulang tidak hilang.
- Outbox tidak menyimpan secret, bukti pembayaran, atau PII berlebihan. Payload membawa identifier dan data minimum; pekerja latar mengambil detail dengan otorisasi internal.
- Email/WhatsApp gagal tidak membatalkan Booking, pembayaran, pembatalan, atau reschedule yang telah commit.

### 13. Rekonsiliasi Finance

Rekonsiliasi Finance adalah catatan pencocokan dan kontrol antara statement dengan fakta sumber. Rekonsiliasi bukan ledger keuangan kedua dan bukan sumber pengakuan kas.

#### 13.1 Fakta keuangan kanonis

Tidak ada receipt exception yang dapat diaplikasikan pada NUN V1. Inflow hanya dihitung dari PaymentTransaction yang dibentuk melalui fakta Midtrans tervalidasi; row PaymentExceptionApplication historis tidak menjadi sumber dana atau inflow.

- Kas refund keluar yang diakui hanya bersumber dari RefundPayout sukses yang telah di-commit (maksimal satu per Refund sesuai kontrak V1). RefundPayoutAttempt berstatus PENDING/FAILED bukan fakta kas keluar. Attempt SUCCEEDED direpresentasikan oleh RefundPayout yang terhubung; jangan menghitung kedua row.
- ReconciliationRecord adalah snapshot/match tidak dapat diubah antara statement dan satu source. Record ini tidak membuat, mengakui, membalikkan, atau mengubah kas; tidak boleh mengubah state PaymentTransaction, RefundPayout, Refund, PaymentObligation, atau Booking. ReconciliationRecord tidak pernah ditambahkan ke total inflow/outflow yang diakui.
- Model baca Finance harus menampilkan ukuran secara terpisah: nilai Booking, dana masuk PaymentTransaction yang diakui, RefundPayout berhasil, RefundPayoutException VERIFIED (pengeluaran dana refund pengecualian), PaymentException RETURN_FUNDS yang berhasil, bukti PaymentException yang belum terselesaikan, serta status/selisih rekonsiliasi. Exception-return outflow hanya bersumber dari resolution RETURN_FUNDS final setelah transfer sukses; exceptional refund cash-out hanya dari RefundPayoutException VERIFIED. Exception pending/rejected dan payout attempt pending/failed/unknown dikecualikan. Jangan menyimpulkan kas dari nilai Booking, submission, payout attempt, receipt exception yang sudah diaplikasikan, atau row rekonsiliasi.

#### 13.2 Identitas sumber dan baris statement deterministik

Setiap baris rekonsiliasi harus menunjuk tepat satu source kanonis:

- `source_type=PAYMENT_TRANSACTION` dengan tepat satu `payment_transaction_id`; atau
- `source_type=REFUND_PAYOUT` dengan tepat satu `refund_payout_id`; atau
- `source_type=REFUND_PAYOUT_EXCEPTION` dengan tepat satu `refund_payout_exception_id` yang menunjuk RefundPayoutException VERIFIED; atau
- `source_type=PAYMENT_EXCEPTION_RETURN` dengan tepat satu `payment_exception_resolution_id` yang menunjuk resolution RETURN_FUNDS final.

Target database menggunakan typed nullable FK dan CHECK yang memastikan hanya satu pasangan source_type/FK yang cocok. Identitas source tidak dapat diubah adalah pasangan bertipe (source_type, source UUID); free-form source ID dari caller tidak pernah menjadi otoritas. Currency source diwarisi dan harus sama dengan currency statement line. Set typed FK/CHECK target tepat salah satu dari `payment_transaction_id`, `refund_payout_id`, `refund_payout_exception_id`, atau `payment_exception_resolution_id`, dipasangkan dengan source_type yang sesuai.

Setiap statement line bank/provider yang diimpor atau dimasukkan manual memiliki tuple stabil `(statement_provider, settlement_account_reference, statement_line_reference)`. Tuple unik per instalasi dan tidak boleh ditautkan ke ReconciliationRecord kedua. Rekonsiliasi yang dibuat Admin wajib memiliki `reference_note` berisi alasan/referensi evidence yang tidak kosong. Satu-satunya jalur V1 tanpa reference_note adalah internal workload command `SYSTEM_IMPORT` (bukan HTTP/Admin caller), yang mencatat `creation_channel`, `import_batch_reference`, `import_row_reference`, `import_payload_hash`, dan `created_by_workload_id`; `idempotency_record_id` tetap wajib untuk kedua channel. Row Admin wajib memiliki user actor dan tanpa import provenance; row system-import wajib memiliki workload identity dan import provenance lengkap serta tidak memiliki user actor. Replay tuple dan canonical payload yang sama mengembalikan record pertama; tuple sama dengan payload berbeda menghasilkan conflict. Satu statement line hanya boleh cocok dengan maksimal satu source kanonis; satu source dapat memiliki beberapa partial match hanya jika jumlah kumulatif tetap dalam batas nominal source dan setiap statement line berbeda.

#### 13.3 Perilaku rekonsiliasi atomik

- Kunci row source kanonis sebelum memeriksa status, amount, dan currency: PaymentTransaction untuk source PAYMENT_TRANSACTION, payout sukses untuk REFUND_PAYOUT, exception VERIFIED untuk REFUND_PAYOUT_EXCEPTION, dan resolution RETURN_FUNDS final untuk PAYMENT_EXCEPTION_RETURN. Klaim unique key statement line dilakukan pada transaksi yang sama.
- Source eligible hanya PaymentTransaction committed, RefundPayout sukses, RefundPayoutException VERIFIED, dan PaymentExceptionResolution RETURN_FUNDS final. RefundPayoutAttempt gagal/pending/unknown/EXTERNAL_DUPLICATE tanpa exception VERIFIED, RefundPayoutException pending/rejected, PaymentExceptionReturnPayoutAttempt PENDING/FAILED, PaymentException belum selesai, PaymentSubmission, atau arbitrary provider event tidak dapat dipilih sebagai source.
- `reconciled_amount > 0`; jumlah match kumulatif untuk satu source tidak boleh melebihi nominal kanonisnya. Batas source exception-return memakai resolved_amount pada resolution final. Partial match tetap partial dan tidak mengubah state source. Statement line unmatched/duplicate/mismatch hanya membuat discrepancy/audit finding; tidak membuat fakta finansial.
- Koreksi tidak pernah mengubah atau menghapus match sebelumnya. Unmatch V1 hanya mendukung **pembalikan penuh**: tambahkan tepat satu ReconciliationReversal untuk match asal, dengan nominal sama persis dengan seluruh `reconciled_amount`, actor, reason, evidence reference, idempotency, dan AuditEvent. Partial reversal tidak didukung. Jika nominal atau mapping source perlu diubah, reverse match lama sepenuhnya lalu buat match baru dengan **identitas baris mutasi baru**. Tuple provider/account/line asal tetap dicadangkan permanen dan tidak boleh dipakai ulang setelah reversal. Net matched amount untuk source ceiling dihitung dari match yang belum direverse; reversal dan source ceiling diserialisasi dengan lock row source yang sama. Urutan lock reversal adalah row source kanonis terlebih dahulu, lalu row ReconciliationRecord asal; tidak ada provider I/O selama lock ditahan.
- Resolusi discrepancy oleh Admin adalah use case terpisah yang memerlukan authorization, lock source/statement, reason, step-up bila diwajibkan policy, idempotency, dan audit. Resolusi hanya boleh membuat fakta source-domain yang sesuai melalui use case milik Payment/Refund/PaymentException; rekonsiliasi sendiri tidak boleh membuatnya.
- PaymentException RETURN_FUNDS adalah fakta kas keluar tersendiri yang hanya direpresentasikan oleh PaymentExceptionResolution final setelah PaymentExceptionReturnPayoutAttempt sukses. Nilai ini dilaporkan terpisah dari RefundPayout dan tidak boleh disimpulkan dari row rekonsiliasi.

### 14. Pelaporan Finance, siklus hidup Expense, dan batas FinanceAdjustment

#### 14.1 Ringkasan Finance dan kontrak metrik laporan

Ringkasan Finance terdiri dari metrik operasional yang diberi label terpisah, bukan satu angka aditif “total revenue/cash”. Seluruh source menggunakan IDR sehingga metrik tidak dikelompokkan per currency dan seluruh nominal ditampilkan sebagai Rupiah bulat.

| Metrik                           | Source kanonis dan basis tanggal                                                      | Perhitungan / pengecualian                                                                                                                                                                                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nilai Booking                    | Booking; `Booking.created_at`                                                         | Jumlah snapshot harga Booking untuk status Booking yang dipilih. Ini nilai komersial yang dibukukan, bukan recognized revenue atau kas diterima. Scope status harus selalu ditampilkan.                                                                                                                                    |
| Inflow diakui                    | PaymentTransaction committed; `received_at`                                           | Jumlahkan setiap PaymentTransaction satu kali. Kecualikan PaymentSubmission, receipt PaymentException, provider event, dan row rekonsiliasi.                                                                                                                                                                               |
| Refund outflow diakui            | RefundPayout sukses; `paid_at`                                                        | Jumlahkan nominal setiap payout tidak dapat diubah yang sukses satu kali dan maksimal satu payout per Refund. Kecualikan request/approved amount Refund dan seluruh RefundPayoutAttempt yang tidak sukses (PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE).                                                                     |
| Exceptional refund cash-out      | RefundPayoutException berstatus VERIFIED; `transferred_at`                            | Jumlahkan transfer eksternal tambahan yang telah diverifikasi secara terpisah dari refund outflow normal; exception PENDING_REVIEW/REJECTED dan row attempt dikecualikan.                                                                                                                                                  |
| PaymentException return cash-out | PaymentExceptionResolution final dengan `resolution_code=RETURN_FUNDS`; `resolved_at` | Jumlahkan hanya setelah transfer sukses dan proof/reference wajib tersimpan. Return attempt PENDING/FAILED dikecualikan.                                                                                                                                                                                                   |
| Outstanding obligation           | PaymentObligation; basis filter due date                                              | Untuk collectible outstanding, jumlahkan `remainingAmount` hanya dari BookingParticipant ACTIVE. Jangan memakai gross `amount_due - total PaymentTransaction` setelah peserta FORFEITED/CANCELLED. Ini receivable/balance operasional, bukan kas; obligation terminal/non-payable dikecualikan sesuai mesin status.        |
| Expense tercatat                 | Expense; `occurred_at`                                                                | Jumlahkan hanya status RECORDED. Expense VOIDED dikecualikan; jumlah/nilainya boleh ditampilkan terpisah.                                                                                                                                                                                                                  |
| Finance adjustments              | FinanceAdjustment; `created_at`                                                       | Jumlahkan row adjustment bertanda sebagai metrik pelaporan terpisah dalam IDR. Jangan tambahkan ke inflow diakui, refund outflow, expense, nilai Booking, atau outstanding obligation.                                                                                                                                     |
| Antrean PaymentException         | PaymentException; `received_at` dan status terkini                                    | Tampilkan jumlah/nominal exception per status sebagai metrik antrean operasional. Ini bukan metrik kas dan tidak boleh ditambahkan ke total PaymentTransaction. Jangan menghitung nilai unresolved hanya dengan mengurangi application/RETURN_FUNDS tanpa memperhitungkan resolusi terminal CLOSE_DUPLICATE/CLOSE_INVALID. |
| Status rekonsiliasi              | ReconciliationRecord; `reconciled_at`                                                 | Tampilkan matched/partial/unmatched/discrepancy secara terpisah sebagai metrik kontrol; nominal yang direkonsiliasi tidak pernah ditambahkan ke kas source.                                                                                                                                                                |

Filter tanggal mengikuti basis tanggal tiap metrik, bukan satu timestamp bersama. Response harus menyebut basis tanggal dan currency tetap IDR. Satu source record maksimal muncul satu kali pada tiap metrik; join terhadap relasi one-to-many harus mengagregasi tiap source secara terpisah sebelum join untuk mencegah row multiplication. Report tidak boleh menjumlahkan total lintas currency.

#### 14.2 Siklus hidup Expense

- ExpenseCategory memiliki `code` unik yang dinormalisasi uppercase dan immutable setelah dibuat. `name` dapat diperbarui dan `is_active` dapat diubah melalui command terotorisasi, dengan optimistic concurrency, Idempotency-Key, dan AuditEvent. Category tidak memiliki hard delete; referensi Expense yang sudah ada tetap valid ketika kategori dinonaktifkan. Expense baru hanya boleh menunjuk kategori aktif. Perubahan nama kategori tidak mengubah category ID atau fakta nominal/tanggal Expense.
- Expense adalah record biaya operasional, bukan PaymentTransaction atau event sumber kas. Expense baru memerlukan category aktif, amount positif berupa Rupiah bulat, currency internal IDR, dan occurred_at; amount/currency/category/occurred_at/description serta identitas attachment tidak dapat diubah setelah dibuat.
- Satu-satunya transisi lifecycle V1 adalah RECORDED → VOIDED. Void adalah transisi state satu kali yang terkontrol, bukan penghapusan atau pengeditan fakta asal. Void wajib memiliki reason tidak kosong, actor, timestamp, step-up yang diwajibkan, dan AuditEvent dalam satu transaksi. Simpan `voided_at`, `voided_by_user_id`, dan `void_reason`; setelah terisi nilainya tidak dapat diubah. Tidak ada reaktivasi atau void kedua.
- Total Expense hanya memasukkan RECORDED. Record VOIDED tetap dapat dibaca untuk audit dan dikecualikan dari total net expense; report boleh menampilkan jumlah/nilai void secara terpisah. Void tidak membuat kas masuk/keluar dan tidak mengubah Payment/Booking/Refund.
- Attachment tetap terikat pada purpose RESTRICTED dan Expense yang tepat, serta hanya dapat dibaca melalui alur attachment-read yang diotorisasi terpisah. Claim upload-intent mengunci Expense → intent → MediaAsset dan hanya berhasil ketika Expense RECORDED; void mengunci Expense yang sama terlebih dahulu. Dengan demikian claim concurrent hanya dapat commit sebelum void dan tetap terikat, atau kalah terhadap void dan ditolak. Void tidak memindahkan, melepaskan, atau mempublikasikan attachment; binary read yang diotorisasi terpisah tetap tersedia untuk audit selama asset dipertahankan.

#### 14.3 FinanceAdjustment — khusus pelaporan, bertanda, hanya dapat ditambahkan (append-only)

- FinanceAdjustment hanya merupakan anotasi/koreksi pelaporan operasional manual. Ini bukan payment, refund, expense, receivable, journal entry, atau fakta kas. FinanceAdjustment tidak dapat membuat, mengubah, atau membalikkan Booking, PaymentTransaction, Refund, RefundPayout, Expense, PaymentException, atau ReconciliationRecord.
- `amount` bertanda dan tidak boleh nol; nilai positif/negatif diperbolehkan untuk menunjukkan arah koreksi pelaporan. Nominal harus Rupiah bulat dan currency internal selalu IDR. Setiap row wajib memiliki reason dan actor serta tidak dapat diubah setelah dibuat. `reference_type/reference_id` adalah referensi non-FK tervalidasi ke konteks operasional terkait; referensi ini tidak memberi kewenangan menulis source tersebut.
- Reversal adalah row FinanceAdjustment baru yang ditautkan melalui `reversal_of_adjustment_id`, dengan nominal berlawanan tepat, currency sama, dan reference target sama seperti original. Satu original hanya boleh memiliki satu reversal. Command mengunci row original, memvalidasi ulang bahwa row bukan reversal dan belum memiliki reversal, lalu memasukkan row baru serta AuditEvent secara atomik; unique partial index menjadi guard concurrency terakhir. Create dan reversal sama-sama mewajibkan Idempotency-Key. Tidak ada UPDATE/DELETE atau overwrite diam-diam.
- FinanceAdjustment hanya berkontribusi pada metrik Finance adjustments yang diberi label terpisah. Nilainya tidak pernah ditambahkan ke kas diakui, refund outflow, expense, nilai Booking, atau outstanding obligation. Jika kebutuhan masa depan memerlukan koreksi kas aktual, gunakan canonical source-domain use case Payment/Refund/PaymentException, bukan FinanceAdjustment.

#### 14.4 Kontrol laporan dan ekspor

- Report key dan filter field harus masuk daftar izin; caller tidak boleh memilih nama model/table/column sembarang atau memasukkan raw query fragment.
- Report/export menggunakan source scope dan definisi metrik yang sama dengan overview. Pembuatan report multi-query memakai satu snapshot PostgreSQL read-only REPEATABLE READ dan mencatat database `data_as_of` pada awal snapshot. Void yang commit setelah titik tersebut memang tidak terlihat pada export itu; void yang commit sebelumnya harus terlihat. Setiap export dilacak oleh FinanceReportExportJob yang menyimpan snapshot yang tidak dapat diubah actor/requester dan tenant/resource scope, report key, filter ternormalisasi, currency/date-basis dan definisi metrik, format, status, metadata pekerja latar attempt/lease, row count, waktu generation/data-as-of, private storage key/checksum, idempotency reference, created/completed/expiry timestamp, dan AuditEvent.
- Generation menggunakan snapshot database konsisten dan menulis output ke private encrypted storage dengan opaque tidak dapat diubah object key. Tidak ada URL publik atau signed URL yang disimpan. Worker mengklaim job QUEUED/percobaan ulang eligible memakai lease database-time, melepas DB lock sebelum query/storage I/O, dan hanya menyelesaikan job dengan lease fencing token yang cocok; pekerja latar stale tidak dapat menerbitkan atau menimpa artifact lebih baru. Artifact gagal/parsial tidak dapat diunduh dan dibersihkan secara idempoten.
- Download memeriksa ulang permission yang tepat, fresh step-up, requester ownership, tenant/resource scope, status SUCCEEDED, dan expiry database-time dalam authorization boundary yang sama serta tercatat sebelum menerbitkan URL berumur pendek. URL TTL tidak boleh melebihi configured short TTL atau sisa umur job; URL tidak diterbitkan bila expiry sudah dekat. Download V1 hanya untuk requester (tanpa akses tim/shared implisit); delegation memerlukan kontrak permission/scope tersendiri.
- Job expired menjadi EXPIRED dan artifact privat dihapus secara idempoten. Cleanup failure di-percobaan ulang/alert dan tidak memperpanjang eligibility download. Data export diminimalkan: tanpa NIK/identitas peserta penuh, detail kontak di luar field masked yang disetujui, atau binary evidence secara default.
- Replay permintaan export dengan idempotency scope sama mengembalikan job asal; filter berubah dengan key sama menghasilkan conflict. Download diotorisasi dan diaudit secara terpisah. Step-up/approval mengikuti sensitivity policy.

### 15. Arsip bukti Finance dan serah terima retensi — target masa depan

Lifecycle binary bukti Finance terpisah dari lifecycle fakta finansial tidak dapat diubah. FK RefundPayout.proof_media_asset_id, RefundPayoutException.proof_media_asset_id, PaymentExceptionResolution.proof_media_asset_id, dan Expense.attachment_media_asset_id tetap terikat pada row MediaAsset asal. Retensi tidak mengosongkan source FK dan tidak menghapus atau menulis ulang PaymentTransaction, Refund, RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense, FinanceAdjustment, ReconciliationRecord, atau tidak dapat diubah Departure History.

Jika source policy tepercaya dan event eligibility lifecycle telah disetujui, workflow retensi dapat menyalin exact pinned MediaAsset object version ke archive privat terenkripsi. Archive baru eligible setelah verifikasi independen terhadap archive object version, SHA-256 checksum, byte length, MIME type, encryption-key reference, dan read-back sukses. Typed source map hanya dapat ditambahkan (hanya dapat ditambahkan (append-only)) harus mencakup setiap live Finance FK consumer; set yang dipetakan harus sama dengan set source reference yang ditemukan dari database. Archive di-resolve dari MediaAsset ID yang dipertahankan; row MediaAsset tetap ada sebagai tombstone non-deliverable setelah binary asli dihapus. Tidak ada URL publik dan export Finance default tidak menyertakan binary.

Worker melakukan copy/verifikasi eksternal tanpa DB lock, lalu memperoleh kembali retention lock order (RetentionSubject → LegalHoldSubject → LegalHoldCase) dan memeriksa ulang hold, source reference, pinned version, serta assignment provenance. Hold atau ketidakpastian mempertahankan kedua copy dan mencegah detachment pointer RetentionSubject maupun penghapusan object asli. Sebelum setiap storage target destruktif, Legal Hold dan integritas archive diperiksa ulang. FK sumber Finance tidak diubah dalam kondisi apa pun. Tanpa source policy yang disetujui, trusted lifecycle event, typed source map lengkap, atau archive terverifikasi, tindakan Finance evidence tetap no-action/quarantine; durasi atau dasar hukum tidak boleh diasumsikan. Seluruh archive Finance ini adalah future target dan tidak diaktifkan pada NUN V1.

#### 15.1 Pembacaan bukti Finance berbasis arsip

Pembacaan proof Finance tetap dimiliki source domain, bukan archive. Caller harus memakai permission dan source scope yang sudah berlaku untuk RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, atau Expense. Service me-resolve MediaAsset ID dari source lalu memilih live pinned object atau FinanceEvidenceArchive VERIFIED secara internal. Semua binary read memerlukan fresh MFA step-up, purpose/reason eksplisit, dan AuditEvent; binary read attachment Expense mengikuti syarat yang sama.

Archive yang hilang/tidak VERIFIED/tidak cocok, atau MediaAsset tombstone tanpa archive VERIFIED, harus fail-closed. Tidak ada client-facing archive endpoint, storage key, archive locator, permanent URL, atau generic archive permission. Metadata dan Finance report/export tetap tanpa binary. Source row, source FK, dan fakta finansial hanya dibaca saat akses proof.

#### 15.2 Pembuatan arsip dan konkurensi asosiasi sumber

Satu MediaAsset source version dapat memiliki beberapa generasi FinanceEvidenceArchive tidak dapat diubah; generasi tidak pernah ditimpa. Generasi lebih tinggi adalah replacement/correction terpisah yang diaudit; resolusi proof memilih generasi VERIFIED tertinggi yang cocok dengan tidak dapat diubah pinned source object version. Generasi VERIFIED dan QUARANTINED bersifat terminal. Typed archive-source map tidak dapat diubah per generasi dan harus mewakili tepat seluruh Finance source FK consumer yang masih hidup; setiap typed source pointer harus terbukti menunjuk MediaAsset yang sama.

Semua writer yang mengasosiasikan Finance evidence harus mengunci row MediaAsset FOR UPDATE sebelum commit source FK dan menolak deletion reservation atau storage tombstone. Writer mengambil aggregate lock yang sudah berlaku terlebih dahulu (misalnya Expense, lalu upload intent, lalu MediaAsset). Setelah memperoleh RetentionSubject → LegalHoldSubject → LegalHoldCase, archive pekerja latar mengunci MediaAsset hanya untuk serialisasi source-association, mengambil snapshot source reference yang telah commit, lalu menulis generation map lengkap dan delete reservation secara atomik sebelum commit dan external I/O. Worker tidak mengunci Finance source aggregate atau UploadIntent sehingga tidak membentuk lock-order inversion. Writer yang commit sebelum lock pekerja latar akan masuk ke snapshot; writer yang menunggu setelah reservation ditolak. Preflight tanpa lock atau completeness query tertunda tanpa shared lock ini tidak cukup.

### 16. Siklus hidup MediaAsset dan batas penghapusan permanen

#### 16.1 Batas unggah, claim, pembersihan, dan urutan lock

V1 hanya mengaktifkan MediaAsset upload/scan/public delivery dan orphan cleanup yang disetujui. Finance evidence archive/original deletion serta generic Booking/Participant retention pada bagian berikut adalah future target; tidak ada pekerja latar atau migration V1 untuk mengaktifkannya.

Urutan lock kanonis upload intent adalah domain aggregate/attempt → MediaAssetUploadIntent → MediaAsset. Penyelesaian upload mem-pin exact provider version dan mengubah AUTHORIZED → UPLOADED dengan lock intent dan MediaAsset. Claim mengunci owner aggregate → intent → MediaAsset, lalu secara atomik memasang source association dan mengubah UPLOADED → CLAIMED setelah pemeriksaan CLEAN/purpose/resource. Revoke/expiry memakai urutan intent → MediaAsset dan tidak dapat membalikkan CLAIMED. Asosiasi CMS/Catalog tanpa upload intent mengunci owning aggregate/revision → MediaAsset. Semua jalur association/claim menolak asset-wide latch storage_delete_reserved_at, storage_delete_started_at, atau storage_deleted_at.

pengelolaan media orphan cleanup lebih dulu mengunci hold yang relevan (RetentionSubject → LegalHoldSubject → LegalHoldCase), lalu MediaAssetUploadIntent → MediaAsset. Worker secara atomik mencadangkan intent DELETING/delete_reserved_at, MediaAsset.storage_delete_reserved_at, dan Outbox sebelum external I/O; pekerja latar tidak mengunci source aggregate/association row. Finance archive retention memakai RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset dan tidak mengunci Finance source aggregate atau UploadIntent. Pembuatan/penutupan hold memakai urutan RetentionSubject/LegalHoldSubject/LegalHoldCase/MediaAsset yang sama. Pemetaan Legal Hold warisan yang hilang atau ambigu menyebabkan karantina/tanpa tindakan.

Reservation asset-wide tidak dapat dibatalkan setelah commit. Sebelum provider request destruktif pertama, pekerja latar melakukan pemeriksaan final yang terserialisasi terhadap Legal Hold, source map, dependency, exact version, dan Outbox lease, lalu menetapkan storage_delete_started_at. Hold yang commit sebelum batas ini menghentikan deletion. Hold yang terlihat setelah archive copy tetapi sebelum batas ini mempertahankan source dan archive serta mengubah retention menjadi ON_HOLD. Hold yang datang lebih akhir mempertahankan verified archive dan seluruh copy yang tersisa serta menghentikan target destruktif berikutnya. Tidak ada DB lock selama external I/O. Hasil provider yang ambigu mempertahankan reservation dan percobaan ulang exact version yang sama. Hanya konfirmasi provider bahwa exact version sudah tidak ada yang mengizinkan storage_deleted_at/DELETED. Reservation/start marker tidak pernah dibersihkan oleh percobaan ulang, cancellation, atau restore; cancellation sebelum reservation boleh mencabut candidate tanpa latch.

#### 16.2 Gerbang API dan perintah Outbox

API command bukan trust boundary terpisah dari retention. Upload completion, CMS/Catalog attach, Finance claim, revision publish, dan MakeMediaPublic mengunci owning aggregate/attempt terlebih dahulu, lalu UploadIntent bila berlaku, kemudian MediaAsset. API memvalidasi ulang purpose, owner/tenant, target binding, scan state, serta storage_delete_reserved_at/storage_delete_started_at/storage_deleted_at di bawah asset row lock. Lifecycle field non-null apa pun menolak association/claim/promotion/publication baru; tidak ada API yang boleh mengosongkan field tersebut. MakeMediaPublic hanya boleh mengosongkan scanner latch terpisah public_delivery_blocked_at.

Outbox event adalah internal command berversi: media.asset.orphan_cleanup.requested.v1, finance.evidence.archive.requested.v1, dan finance.evidence.original_delete.requested.v1. Reservation/state transition dan OutboxMessage terkait harus di-commit atomik. Payload hanya berisi opaque ID dan generation metadata; pekerja latar memuat ulang exact pinned source version, purpose, tenant/resource scope, storage coordinates, source map lengkap, dan Legal Hold dari row database otoritatif. Storage key, signed URL, bytes, NIK, atau PII tidak boleh dimasukkan ke payload/log/dead-letter.

Pengarsipan Finance memiliki dua tahap yang tersimpan secara permanen. Worker pengarsipan menyalin dan memverifikasi versi sumber yang tepat di luar penguncian basis data. Transaksi berikutnya memeriksa kembali kesamaan peta sumber dan status Legal Hold, menyimpan metadata VERIFIED, lalu menerbitkan event penghapusan sumber asli. Worker penghapusan menjalankan pemeriksaan akhir atas lease berpagar, peta sumber, keutuhan arsip, dan Legal Hold; menyimpan storage_delete_started_at; kemudian memanggil penyedia penyimpanan di luar penguncian basis data. Penghapusan hanya dapat diselesaikan jika versi sumber yang tepat sudah tidak tersedia. Pengiriman setidaknya satu kali menggunakan kunci idempotensi deterministik berdasarkan target, versi sumber, dan generasi; lease fencing mencegah penyelesaian oleh proses lama. Pemutaran ulang menjalankan seluruh pemeriksaan kembali dan tidak pernah mengosongkan penanda reservasi atau penanda awal penghapusan. Jika Legal Hold aktif atau statusnya tidak dapat dipastikan, kedua salinan tetap dipertahankan dan tahap penghapusan dihentikan.

### 17. Matriks rollback dan hasil yang diharapkan

| Skenario                                                            | Hasil wajib                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Kuota tidak cukup                                                   | Tidak ada Booking, allocation, atau counter berubah                  |
| Error setelah counter dialokasikan sebelum commit                   | Seluruh transaksi rollback; counter kembali                          |
| Idempotency key dan payload sama                                    | Hasil awal dikembalikan tanpa duplikasi                              |
| Idempotency key sama, payload berbeda                               | Konflik; tidak ada perubahan                                         |
| Dua penerimaan offer bersamaan                                      | Satu Booking saja                                                    |
| Dua callback/provider event pembayaran yang sama diterima bersamaan | Satu pengakuan dan satu PaymentTransaction saja                      |
| PaymentException receipt ditolak/tidak dapat diterapkan             | Tidak ada PaymentTransaction; receipt dan resolusinya tetap tercatat |
| Pembatalan diulang                                                  | Counter tidak berkurang dua kali                                     |
| Refund approval bersamaan                                           | Total komitmen tidak melebihi batas pembayaran                       |
| Reschedule tujuan penuh                                             | Booking dan alokasi asal tidak berubah                               |
| Expiry pekerja latar berjalan paralel                               | Satu transisi EXPIRED dan satu pelepasan                             |
| Email/provider gagal setelah commit                                 | Transaksi bisnis tetap commit; Outbox percobaan ulang                |
| Webhook provider duplikat                                           | Tidak ada PaymentTransaction kedua                                   |
| Harga katalog berubah                                               | Snapshot transaksi lama tetap identik                                |

### 18. Matriks pengujian konkurensi dan integrasi

Pengujian wajib memakai PostgreSQL nyata dengan dua atau lebih koneksi/transaksi bersamaan; mock repository tidak cukup untuk membuktikan lock dan constraint.

1. Dua Open Trip booking memperebutkan satu slot tersisa; hanya satu berhasil.
2. Dua Private Trip acceptance memproses offer sama; satu Booking tercipta.
3. Dua callback/provider event berbeda mencoba memenuhi tahap pembayaran yang sama; hanya satu transaksi tahap yang dapat diakui.
4. FULL dan DEPOSIT bersamaan untuk obligation yang sama; kombinasi ditolak.
5. Dua refund disetujui bersamaan; ceiling tetap terjaga.
6. Dua cancellation/expiry mencoba melepas alokasi sama; counter hanya berkurang sekali.
7. Dua reschedule ke Departure tujuan yang sama berebut slot terakhir; satu berhasil.
8. Dua reschedule yang melibatkan Departure sama dengan urutan input terbalik; lock sorting mencegah deadlock yang dapat dihindari.
9. Worker Outbox mengklaim pesan yang sama; hanya satu lease aktif, consumer tetap aman terhadap redelivery.
10. Deadlock/serialization failure yang disimulasikan; percobaan ulang terbatas tidak membuat duplikasi.
11. Constraint FK komposit menolak Booking/Allocation lintas Departure/produk.
12. Reconciliation mendeteksi counter dan participant_count yang tidak sesuai.

### 19. Kepemilikan keputusan dan batas kontrak

Keputusan komersial dan batas operasional NUN dimiliki [Aturan Bisnis](../business/BusinessRules.md); model aggregate, state, dan pemilik data dimiliki [Model Domain](./DomainModel.md); dokumen ini menetapkan transaction context, isolation, lock order, idempotency, rollback, dan concurrency. Physical schema/FK/constraint/migration dimiliki Database Schema; route/DTO/error/permission API dimiliki Kontrak API; module boundary dan Outbox envelope dimiliki Arsitektur Sistem; frontend contract Spesifikasi Frontend; privacy/security Spesifikasi Keamanan; pekerja latar/storage/deployment runtime Operasional Runtime; skenario pengujian, acceptance, dan release gate Pengujian dan Rilis. Peta pemilik keputusan lintas domain berada di [Pengujian dan Rilis §17.2.1](../testing/TestingAndRelease.md).

PrivateTripRequest/Offer dan GROUP allocation dari Offer adalah legacy/deferred, bukan workflow V1. Private Trip katalog publik memakai Booking + Departure + CapacityAllocation standar dengan unit sesuai konfigurasi Departure; tidak ada Offer acceptance. Expiry transaksi provider mengikuti konfigurasi/response Midtrans yang diverifikasi, sedangkan business deadline tetap mengikuti [Aturan Bisnis](../business/BusinessRules.md) §12.2.9. Tidak ada provider/HTTP/email/WhatsApp/scanner/object-storage call saat PostgreSQL transaction lock masih ditahan; Outbox mencatat efek setelah commit.

### 20. Penerimaan dan bukti

skenario pengujian, transaction/concurrency acceptance, CI/release gate, dan sign-off criteria dimiliki Pengujian dan Rilis. Status implementasi, exact SHA, migration run, test evidence, blocker, serta environment verification hanya dicatat pada `ImplementationProgress.md`.

## Konsistensi Aggregate TravelProduct

TravelProductRevision adalah batas konsistensi konten dan penawaran publik. Setiap mutasi sumber yang memengaruhi proyeksi TravelProduct harus, dalam transaksi yang sama, membangun revision DRAFT baru untuk setiap TravelProduct terdampak. Sumber product-scoped mencakup editorial, relasi destinasi/kategori, itinerary, PricePackage/tier, inclusion/exclusion, mapping dan fee MeetingPoint, ProductAddOn/eligibility, serta asosiasi media produk. Perubahan master MeetingPoint atau AddOn yang dipakai bersama dapat berdampak pada beberapa TravelProduct; seluruh aggregate terdampak harus dikunci dan memperoleh revision baru secara atomik. Revision sebelumnya tidak diubah; draft aktif lama menjadi DISCARDED, Review hanya berlaku untuk revision ID yang tepat, dan published revision tetap immutable. Perubahan status scan/delivery asset dan ketersediaan Departure tetap mengikuti lifecycle pemiliknya dan tidak otomatis membuat revision konten.

## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

## Keputusan domain Owner — permission per akun, audit, Finance, dan Trip lifecycle (2026-12-22)

- Role manusia V1 tetap OWNER dan ADMIN. Permission ADMIN adalah grant granular per User, bukan mapping global yang identik. Default untuk Admin adalah deny sampai Owner memberi grant; Owner dapat memberi/mencabut permission individual tanpa membuat role baru.
- Identity harus memodelkan assignment/grant permission ke akun User dan provenance perubahan grant. Effective permission dihitung dari grant akun tersebut.
- AuditEvent adalah fakta append-only/immutable untuk semua aktor termasuk Owner. Domain Audit menyediakan read model terotorisasi; event mencakup actor/account, server timestamp, action, target, outcome, reason, correlation/request context, dan before/after field diff yang aman.
- Finance report adalah read model dari fakta Booking/Payment/Expense/Adjustment/Reconciliation. Pengguna berizin hanya dapat view/export; tidak ada mutasi report atau ledger melalui report UI/API. Koreksi sumber menggunakan domain command terpisah yang tervalidasi dan diaudit.
- TravelProduct memiliki dua sumbu independen: revision publication state dan operational availability ON/OFF. OFF menutup seluruh public discovery/detail/booking baru tanpa menghapus revision. Perubahan saat OFF tetap melalui Draft → Preview/Review → Publish; ON menampilkan published revision terbaru saja.
- Trip baru dan perubahan Trip lama menggunakan satu revision lifecycle. Save tidak publish; publish eksplisit; revision yang tidak berubah dipertahankan; published revision immutable.

### TravelProduct operational availability

TravelProduct memiliki publication state (DRAFT/PUBLISHED/UNPUBLISHED) dan availability state (ON/OFF) yang independen. OFF wajib menyimpan reason, changed_at, changed_by; OFF tidak mengubah published_revision_id/current_draft_revision_id. Public eligibility memerlukan publication PUBLISHED dan availability ON. Revision baru dapat dibuat, di-review, dan dipublish saat OFF tanpa mengubah availability.

**Koreksi lintas-lifecycle reschedule:** setiap referensi historis yang menyebut satu allocation aktif, satu Departure aktif, satu reschedule per Booking, atau satu BALANCE transaction aggregate harus dibaca sesuai model terbaru pada §6, §7, dan §9: assignment/membership per peserta, allocation per cohort Booking+Departure, satu reschedule per peserta, dan BALANCE aggregate hanya untuk satu active cohort atau participant-scoped setelah split di bawah satu PaymentObligation.

## Kebijakan nominal IDR bulat (keputusan Owner 2026-12-27)

Seluruh nilai uang NUN V1 menggunakan IDR dan bilangan Rupiah bulat tanpa desimal. numeric(14,2) tetap menjadi tipe penyimpanan presisi, dengan CHECK database bahwa setiap nilai uang sama dengan trunc(value). API menolak nominal pecahan. Hasil perhitungan persentase atau pembagian menggunakan half-up ke Rupiah terdekat (0,5 naik). DP 50% dibulatkan terlebih dahulu, lalu balance = grand total - DP; refund eligible amount dibulatkan half-up ke Rupiah bulat. Tidak ada konversi FX atau pengelompokan laporan per currency. Currency field tetap disimpan internal sebagai IDR untuk integritas snapshot dan verifikasi Midtrans.
