# Model Domain dan Kepemilikan Data

> Status: Model domain kanonis V1 yang direkonsiliasi dengan Logical Schema, Data Dictionary, DDL Design, dan Prisma Schema `main` terbaru (114 Prisma models/tables dan 28 migration directories pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS; mencakup paket M1–M3 yang telah digabung). Model ini menjadi acuan kepemilikan dan relasi data; keberadaan tabel tidak berarti use case/API runtime domain sudah diimplementasikan. Kontrak API dan perilaku runtime tetap didefinisikan serta diuji secara terpisah.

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

| Domain | Data yang dimiliki | Batas tanggung jawab |
|---|---|---|
| Identity and Access | Akun staf, role, permission, sesi, MFA, recovery | Autentikasi dan keputusan otorisasi; bukan profil kru atau status bisnis |
| CMS | Halaman, artikel legacy, FAQ, navigasi, galeri, profil tim/pemandu publik, publikasi | Konten dan status publikasi; termasuk profil profesional publik yang bukan data roster operasional; owns content/revision media associations |
| Media | MediaAsset/MediaAssetUploadIntent, metadata dan storage lifecycle, scanner, delivery, deletion latches | Shared asset capability; CMS/Catalog/Payment/Refund/Finance consume typed Media ports while retaining their own source/association ownership |
| Destination Catalog | Destinasi, produk perjalanan, klasifikasi pengalaman, itinerary, fasilitas, persyaratan | Informasi produk yang ditawarkan |
| Pricing | Paket publik, titik kumpul yang dapat dipilih, add-on, aturan harga, dan kalkulasi harga | Sumber harga standar dan kalkulasi; tidak memiliki lifecycle Booking/quotation |
| Scheduling | Keberangkatan, kapasitas, ketersediaan, alokasi kapasitas | Satu-satunya pemilik kapasitas keberangkatan |
| Booking | Pemesan, peserta, permintaan dan penawaran Private Trip, snapshot harga/kebijakan, pemesanan, transisi status | Siklus hidup pemesanan dan kesepakatan komersial khusus |
| Payment | Tagihan/kewajiban, instruksi Midtrans, callback/Get Status, exception receipt, transaksi yang diakui, refund, dan rekonsiliasi Admin atas dana nyata | Fakta dan status pembayaran; PaymentSubmission/PaymentVerification hanya ekstensi generik pembayaran manual, bukan alur NUN V1 |
| Operations | Manifest, checklist, pelaksanaan perjalanan, penugasan | Pelaksanaan perjalanan, bukan status pembayaran |
| Crew | CrewProfile dan data kualifikasi operasional | Identitas kru untuk roster/operasi; bukan sumber profil publik CMS dan tidak memberi hak login |
| Team Profile (CMS-owned) | Profil publik anggota tim/pemandu, kategori, biografi, statistik editorial, spesialisasi, kredensial, media, dan revision | Direktori publik dan halaman detail; tidak mengelola HR, booking guide, ketersediaan, atau penugasan |
| Finance | Kategori biaya, biaya, penyesuaian, rekonsiliasi dan laporan yang disepakati | Pencatatan biaya dan pelaporan; tidak mengubah fakta Booking/Payment |
| Notification | Template, permintaan pengiriman, hasil pengiriman | Pengiriman pesan setelah perubahan domain berhasil |
| Audit | Catatan tindakan dan perubahan sensitif | Jejak audit yang tidak menjadi sumber kebenaran status domain |

Domain tersebut merupakan batas tanggung jawab logis di dalam aplikasi API. Tidak berarti setiap domain harus menjadi package terpisah sejak hari pertama.

Pada sisi aplikasi internal, seluruh domain diakses melalui satu Admin Dashboard. CMS, Booking, Payment, Operations, Crew, dan Finance adalah modul peer dengan batas domain dan permission masing-masing. Finance tidak berada di bawah CMS dan tidak memiliki subdomain/aplikasi tersendiri pada V1. Akses Finance harus diperiksa backend secara independen. Lihat [arsitektur website publik, admin, dan Finance](../architecture/public-admin-finance-architecture.md).

## Katalog entitas konseptual

### Identitas dan Akses

| Entitas | Fungsi dan relasi utama |
|---|---|
| User | Akun staf instalasi; memiliki banyak sesi dan dapat diberi banyak role |
| Role | Kelompok izin aplikasi seperti Owner, Admin, Finance, Content Editor, Operations |
| Permission | Aksi spesifik yang dapat diberikan kepada role |
| UserRole | Relasi User dan Role |
| RolePermission | Relasi Role dan Permission |
| Session | Sesi autentikasi milik User; dapat dicabut |
| MfaCredential | Faktor MFA yang terikat ke User |
| RecoveryCode | Kode pemulihan sekali pakai yang disimpan dalam bentuk hash |

Role aplikasi tidak sama dengan jabatan organisasi atau penugasan lapangan. Guide, Assistant, dan Porter tidak otomatis menjadi User atau Role.

### CMS dan Media

| Entitas | Fungsi dan relasi utama |
|---|---|
| Page | Halaman terkelola dengan slug, metadata, dan status publikasi |
| PageRevision | Riwayat revisi konten halaman; relasi ke Page dan aktor editor |
| Article | Model schema yang tersedia untuk artikel/blog; **bukan fitur CMS/public API V1** sampai lifecycle revision dan cakupannya disetujui melalui perubahan scope |
| ArticleCategory | Model schema kategori artikel; tidak ada endpoint pengelolaan/publikasi artikel pada V1 |
| FaqItem | Pertanyaan dan jawaban yang dapat dikelompokkan |
| NavigationMenu | Satu menu navigasi |
| NavigationItem | Item menu bertingkat yang merujuk URL, halaman, atau tujuan internal |
| GalleryAlbum | Kumpulan media galeri |
| GalleryItem | Media dan urutan tampil pada album |
| MediaAsset | Metadata berkas, storage key, tipe, ukuran, checksum, visibilitas, status pemindaian, serta delivery/deletion lifecycle latches |
| MediaAssetUploadIntent | One-time upload authorization/claim untuk typed resource target; M3B2 telah menambahkan target REFUND_PROOF bertipe ke PaymentExceptionReturnPayoutAttempt dan RefundPayoutException; intent CLAIMED bukan orphan cleanup candidate |
| SlugRedirect | Pemetaan slug lama ke tujuan baru untuk menjaga tautan yang sudah dibagikan |
| TeamMemberProfile | Identitas stabil, slug, kategori, status, urutan, pointer draft/published revision profil publik |

| TeamMemberProfileRevision | Snapshot immutable biodata, jabatan, statistik editorial, spesialisasi, biografi, sertifikasi, dan referensi media profil |
| TeamMemberProfileRevisionMedia | Referensi immutable foto utama/galeri ke MediaAsset CMS_CONTENT untuk revision profil |

Berkas media disimpan di object storage atau penyimpanan berkas yang ditetapkan kemudian; PostgreSQL menyimpan metadata dan referensi storage, bukan binary berkas besar. Bukti pembayaran tidak menggunakan jalur media publik.

Batas kepemilikan lintas modul: MediaModule adalah owner MediaAsset dan MediaAssetUploadIntent beserta metadata/lifecycle storage, object-version pinning, scanner, delivery, dan deletion latches. CMS hanya memiliki Page/SiteConfiguration/TeamMemberProfile/Gallery media associations dan mengakses asset melalui typed Media application ports; Catalog, Payment, Refund, dan Finance juga mempertahankan relasi domain masing-masing tanpa menulis lifecycle MediaAsset.

### Katalog Destinasi

| Entitas | Fungsi dan relasi utama |
|---|---|
| Destination | Destinasi yang dapat dihubungkan dengan satu atau lebih produk |
| ExperienceCategory | Klasifikasi format/pengalaman seperti Camping atau One Day Trip. Nama resmi format perjalanan satu hari adalah One Day Trip; istilah atau label alternatif lain tidak digunakan sebagai nama produk. |
| TravelProduct | Produk perjalanan yang dipublikasikan atau dikelola |
| ProductDestination | Relasi produk dan destinasi |
| ProductExperience | Relasi produk dan kategori pengalaman |
| ItineraryDay | Urutan hari pada itinerary produk |
| ItineraryItem | Aktivitas/urutan dalam satu hari itinerary |
| ProductFacility | Fasilitas yang termasuk atau tersedia |
| ProductRequirement | Persyaratan dan perlengkapan yang harus diketahui peserta |
| ProductSafetyNotice | Informasi keselamatan dan peringatan yang relevan |

Model partisipasi Open Trip/Private Trip disimpan sebagai atribut/jenis produk yang eksplisit. Kategori pengalaman seperti Camping dan One Day Trip adalah dimensi terpisah dari model partisipasi Open Trip/Private Trip. Gunakan hanya nama One Day Trip untuk format perjalanan satu hari. Jangan membuat satu enum gabungan yang mencampur model partisipasi dan kategori pengalaman.

### Pricing

Cakupan Pricing V1 meliputi harga produk perjalanan, paket, titik kumpul, serta layanan pelengkap yang melekat pada perjalanan. Transportasi boleh menjadi fasilitas/komponen paket atau quotation untuk semua format perjalanan bila sesuai itinerary; penginapan dapat menjadi komponen quotation Private Trip Camping. Tidak ada domain Merchandise/Inventory, EquipmentRental, Fleet/VehicleRental, rental kendaraan, atau pengelolaan penginapan mandiri pada model NUN ADVENTURE V1.

| Entitas | Fungsi dan relasi utama |
|---|---|
| PricePackage | Paket harga standar publik untuk TravelProduct dengan aturan harga per peserta/per rombongan; quotation khusus dikelola Booking sebagai PrivateTripOffer |
| MeetingPoint | Titik kumpul yang dapat dipilih |
| PackageMeetingPointPrice | Harga atau penyesuaian harga paket berdasarkan titik kumpul |
| AddOn | Layanan pelengkap perjalanan yang melekat pada TravelProduct/Booking; bukan barang dagangan atau aset sewaan |
| ProductAddOn | Add-on yang tersedia untuk produk/paket |
| PriceCalculation | Hasil kalkulasi sementara di memori; bukan entitas/tabel persisten |
| BookingPriceSnapshot | Nilai dan rincian harga yang dibekukan pada Booking, dipetakan ke header dan baris snapshot |

AddOn V1 dibatasi pada layanan pelengkap perjalanan yang melekat pada produk. AddOn tidak memiliki stok, serial/unit aset, siklus sewa, atau proses pengembalian. Harga uang menggunakan tipe numerik desimal yang presisi dan kode mata uang eksplisit, bukan floating point. Pricing menghitung harga; Booking menyimpan kesepakatan khusus dan snapshot transaksi yang telah disetujui. Snapshot menyimpan nama/label, kuantitas, unit price, diskon/biaya, pajak bila berlaku, total, dan aturan yang digunakan pada saat transaksi. Komponen final mengikuti kebijakan harga yang dikonfirmasi.

### Scheduling

Scheduling V1 hanya mengelola keberangkatan produk perjalanan dan kapasitas peserta/rombongan. Domain ini bukan penjadwalan armada atau kendaraan.

| Entitas | Fungsi dan relasi utama |
|---|---|
| Departure | Keberangkatan produk dengan tanggal/waktu, status, unit kapasitas, dan total kapasitas |
| CapacityAllocation | Catatan alokasi kapasitas yang terkait dengan pemesanan; unit kapasitas dan jumlah peserta disimpan terpisah |
| DepartureMeetingPoint | Titik kumpul yang tersedia untuk keberangkatan tertentu bila berbeda dari konfigurasi produk |

Kapasitas dimiliki Scheduling, bukan Booking. Open Trip menghitung kapasitas per peserta. Private Trip menggunakan konfigurasi tersendiri dan dapat menghitung kapasitas per rombongan. CapacityAllocation menyimpan unit kapasitas yang dialokasikan dan jumlah peserta aktual secara terpisah. Unit ditetapkan pada Departure agar tidak disimpulkan dari jumlah peserta.

### Booking

| Entitas | Fungsi dan relasi utama |
|---|---|
| Booker | Data kontak pemesan tamu; bukan akun login |
| PrivateTripRequest | Permintaan perjalanan privat sebelum menjadi pemesanan resmi |
| PrivateTripOffer | Revisi penawaran harga/line, terms, jadwal yang ditawarkan, Meeting Point reference+snapshot, dan itinerary khusus snapshot dengan masa berlaku |
| PublicPrivateTripRequestAccessGrant | Persistence M2A milik PrivateTripRequest: capability browser hash-only yang scope-nya satu Request, maksimum 180 hari, dicabut saat Request ditutup atau dikonversi menjadi Booking |
| PrivateTripOfferLine | Rincian item dalam satu revisi penawaran |
| Booking | Pemesanan resmi dengan kode publik unik, satu produk perjalanan utama, satu jadwal, dan status |
| PublicBookingAccessGrant | Persistence M2A milik domain Booking: capability browser untuk membaca ringkasan aman dan menjalankan pembayaran pada satu Booking; token hanya disimpan dalam bentuk hash |
| BookingParticipant | Data peserta yang terikat pada Booking |
| BookingAddOn | Add-on untuk satu produk utama pada Booking |
| BookingPriceSnapshot | Header rincian harga produk utama/add-on yang dibekukan pada Booking |
| BookingPriceSnapshotLine | Baris rincian harga pada snapshot Booking |
| BookingRefundPolicySnapshot | Salinan aturan kebijakan refund yang berlaku saat Booking dibuat |
| BookingStatusHistory | Riwayat transisi status pemesanan |
| IdempotencyRecord | Kunci dan hasil operasi mutatif lintas use case; primitive infrastruktur yang dipakai Booking, Payment, dan worker |

Booking V1 memiliki satu produk perjalanan utama, satu Departure, tepat satu sumber harga (PricePackage publik atau PrivateTripOffer khusus), satu BookingPriceSnapshot, satu BookingRefundPolicySnapshot bila kebijakan resmi tersedia, dan nol atau lebih add-on. Booker dan peserta adalah data berbeda: satu pemesan dapat mendaftarkan banyak peserta, dan pemesan tidak harus menjadi peserta. Kebutuhan field peserta dibatasi pada data yang benar-benar diperlukan untuk kontak, operasional, dan keselamatan. Pembelian beberapa produk perjalanan utama dalam satu Booking ditunda.

### Payment

| Entitas | Fungsi dan relasi utama |
|---|---|
| PaymentObligation | Satu kewajiban pembayaran agregat untuk total Booking resmi; tidak membuat kewajiban atau transaksi provider individual per peserta; paid-share dan status peserta diturunkan dari ledger alokasi internal |
| PaymentInstruction | Instruksi transfer, rekening tujuan, nominal, dan masa berlaku |
| PaymentSubmission | Generic manual-payment extension untuk instalasi yang mengaktifkannya; bukan alur NUN V1 Midtrans dan tidak menerima customer receipt upload pada instalasi NUN |
| PaymentTransaction | Fakta pembayaran agregat yang telah diakui setelah verifikasi atau konfirmasi penyedia |
| PaymentTransactionParticipantAllocation | Ledger immutable yang mengalokasikan nominal setiap transaksi agregat kepada peserta berdasarkan snapshot harga dan tahap pembayaran; tidak mengidentifikasi pengirim dana |
| PaymentAllocationAdjustment | Batch koreksi append-only zero-sum yang memindahkan alokasi antar peserta pada transaksi yang sama; tidak mengubah ledger sumber |
| PaymentException | Receipt aktual yang belum dapat diakui sebagai PaymentTransaction karena underpayment, overpayment, late payment, duplikasi, atau mismatch |
| PaymentExceptionApplication | Catatan immutable yang menghubungkan satu atau beberapa receipt exception ke PaymentTransaction tahap yang nominalnya tepat |
| PaymentExceptionReturnPayoutAttempt | Percobaan transfer RETURN_FUNDS yang dimiliki PaymentException; status PENDING/UNKNOWN/SUCCEEDED/FAILED, UNKNOWN menahan retry, dan SUCCEEDED harus terhubung satu-ke-satu ke PaymentExceptionResolution RETURN_FUNDS; bukti REFUND_PROOF terikat ke attempt yang sama; attempt bukan cash-out source |
| PaymentExceptionResolution | Catatan append-only untuk RETURN_FUNDS, CLOSE_DUPLICATE, atau CLOSE_INVALID; RETURN_FUNDS hanya setelah attempt sukses dan terhubung satu-ke-satu melalui FK; proof_media_asset_id menunjuk REFUND_PROOF yang terikat ke PaymentExceptionReturnPayoutAttempt yang sama, bukan hanya ke PaymentException |
| PaymentVerification | Keputusan verifikasi aktor berizin pada ekstensi generik pembayaran manual; tidak digunakan pada alur Midtrans NUN V1 |
| Refund | Satu permintaan/keputusan refund untuk peserta terkait; menghitung eligible amount dari paid-share peserta dan policy snapshot |
| RefundPaymentTransactionSource | Join immutable yang menghubungkan Refund peserta ke satu atau beberapa transaksi sumber; setiap sumber harus memiliki alokasi untuk peserta yang sama |
| RefundPayout | Fakta dana refund yang benar-benar berhasil dikirim; satu payout sukses per Refund |
| RefundPayoutAttempt | Riwayat percobaan payout PENDING/UNKNOWN/SUCCEEDED/FAILED/EXTERNAL_DUPLICATE; UNKNOWN menahan retry sampai verifikasi eksternal, retry baru hanya setelah FAILED; EXTERNAL_DUPLICATE wajib menunjuk satu RefundPayoutException VERIFIED dan bukan payout canonical; attempt gagal/ambigu bukan fakta payout | 
| RefundPayoutException (Payment-owned) | Catatan append-only Payment-owned atas transfer eksternal tambahan setelah satu RefundPayout canonical; terikat satu-ke-satu ke exact RefundPayoutAttempt untuk Refund yang sama; PENDING_REVIEW→VERIFIED/REJECTED satu kali; VERIFIED wajib memiliki REFUND_PROOF, external reference, transferred_at, verifier, dan reason; hanya VERIFIED menjadi exceptional refund cash-out source; bukan RefundPayout kedua dan tidak mengubah Refund PAID |
| RefundPolicy | Versi kebijakan pembatalan/pengembalian dana |
| RefundPolicyRule | Aturan nominal/persentase berdasarkan kondisi dan rentang waktu |

Mengunggah bukti bukan berarti pembayaran sudah diakui. PaymentSubmission tidak boleh disamakan dengan PaymentTransaction. PaymentObligation dan settlement provider tetap agregat per Booking; setiap PaymentTransaction yang diakui menghasilkan alokasi internal immutable per peserta. Adjustment hanya boleh berupa batch zero-sum yang mempertahankan total alokasi sama dengan nominal transaksi sumber. Refund peserta hanya dapat memakai sumber transaksi yang memiliki alokasi untuk peserta yang sama. PaymentException tidak otomatis membuat PaymentTransaction atau alokasi; receipt harus direkonsiliasi lebih dahulu.

### Operations dan Kru

| Entitas | Fungsi dan relasi utama |
|---|---|
| TripExecution | Catatan pelaksanaan untuk Departure yang dijalankan |
| OperationalChecklist | Template checklist eksekusi ON_TRIP atau POST_TRIP; PRE_TRIP tidak menjadi scope template V1 |
| ChecklistRecord | Snapshot checklist ON_TRIP/POST_TRIP yang terikat pada TripExecution |
| CrewProfile | Data kru untuk kebutuhan roster/operasi Departure; bukan katalog profil publik CMS dan bukan User/Admin account |
| DepartureCrewRosterEntry | Roster administratif CrewProfile per Departure dengan role label bebas, catatan opsional, dan audit; tidak memiliki state konfirmasi atau handoff |
| CrewAssignment | Model fakta kru aktual yang sudah ada pada schema; independen dari roster Departure dan tanpa source link. Tidak digunakan/dibuat oleh runtime NUN V1 dan tidak memiliki use case/API V1; tetap deferred di luar scope roster sederhana |
| OperationalNote | Catatan kejadian/penyelesaian yang relevan untuk pelaksanaan |

Manifest operasional merupakan query/view dari BookingParticipant yang dialokasikan pada Departure. Saat Departure ditutup, sistem membuat DepartureHistoryRecord dan DepartureHistoryParticipant immutable yang menyimpan referensi peserta terdaftar saja. Snapshot tidak membedakan hadir/tidak hadir atau benar-benar berangkat, dan tidak menyalin nama/NIK/dokumen; CrewAssignment tidak otomatis membuat akun aplikasi.

### Finance

| Entitas | Fungsi dan relasi utama |
|---|---|
| ExpenseCategory | Kategori pengeluaran |
| Expense | Catatan biaya operasional, nominal, tanggal, deskripsi, status, dan lampiran |
| FinanceAdjustment | Penyesuaian pencatatan dengan alasan, aktor, dan referensi |
| FinanceReportExportJob (target additive) | Job ekspor report dengan snapshot requester/scope/filter/metric immutable, idempotency, DB-time lease/fencing, artifact privat terenkripsi, requester-only access, dan expiry; lifecycle terpisah dari MediaAsset/FinanceEvidenceArchive |
| FinanceEvidenceArchive (target additive) | Generasi arsip privat terenkripsi dan version-pinned untuk MediaAsset; checksum/byte length/MIME diverifikasi; hanya VERIFIED exact source version yang boleh mendukung proof read/original cleanup; tidak ada public URL |
| FinanceEvidenceArchiveSource (target additive) | Mapping immutable dengan tepat satu typed Finance source FK (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, atau Expense); composite identity membuktikan source menunjuk MediaAsset yang sama; ON DELETE RESTRICT |
| ReconciliationRecord (M3C typed-source refinement tersedia pada `main`) | Snapshot/match append-only dengan tepat satu typed canonical source: PaymentTransaction, RefundPayout sukses, RefundPayoutException VERIFIED, atau PaymentExceptionResolution RETURN_FUNDS finalized; statement-line identity unik, cumulative source ceiling, dan full reversal append-only |

Finance membaca fakta pembayaran melalui kontrak Payment. ReconciliationRecord mengikat tepat satu dari empat typed canonical source: PaymentTransaction untuk inflow, RefundPayout sukses untuk refund outflow normal, RefundPayoutException VERIFIED untuk exceptional refund cash-out, atau PaymentExceptionResolution RETURN_FUNDS finalized untuk exception-return outflow. PaymentException receipt/queue dan payout attempt PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE bukan cash fact. Pendapatan tidak boleh dibuat ulang sebagai transaksi pembayaran manual kedua. Pada NUN V1, Midtrans callback/Get Status tervalidasi adalah sumber pengakuan transaksi; tidak ada PaymentSubmission atau PAYMENT_PROOF MediaAsset untuk pelanggan. Refund payout evidence dan Expense attachment tetap merupakan media privat terpisah. Cakupan kas/bank dan rekonsiliasi rinci masih terbuka; V1 tidak diasumsikan sebagai sistem akuntansi penuh.

### Notification dan Audit

| Entitas | Fungsi dan relasi utama |
|---|---|
| OutboxMessage | Pesan kejadian yang ditulis bersama transaksi domain untuk diproses setelah commit |
| NotificationTemplate | Template pesan email atau notifikasi portal |
| NotificationDelivery | Satu delivery logis per pesan, penerima, dan kanal; menyimpan status terkini |
| NotificationDeliveryAttempt | Riwayat append-only setiap percobaan pengiriman |
| AuditEvent | Aktor, tindakan, objek, waktu, request ID, dan metadata perubahan yang aman |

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

Diagram menunjukkan relasi konseptual V1. CapacityAllocation dapat memiliki beberapa baris riwayat untuk satu Booking, tetapi maksimal satu berstatus ACTIVE pada satu waktu. Satu Booking memiliki satu PaymentObligation total; skema FULL atau DEPOSIT_AND_BALANCE direpresentasikan pada kewajiban tersebut, sedangkan pembayaran yang diakui dicatat sebagai satu atau dua PaymentTransaction. Satu Booking memiliki satu produk utama dan dapat memiliki beberapa add-on.

PriceCalculation adalah objek kalkulasi sementara, bukan tabel. Manifest operasional adalah view/query, sedangkan departure history merupakan snapshot persisten. Entitas persisten yang ditampilkan dalam model harus dapat dipetakan ke tabel pada rancangan skema; BookingPriceSnapshot dan BookingRefundPolicySnapshot dipetakan ke tabel header/snapshot tersendiri.

## Aturan data PostgreSQL awal

- Gunakan identifier internal yang tidak memuat informasi pribadi; UUID menjadi kandidat standar.
- Gunakan timestamptz untuk waktu absolut dan simpan zona waktu bisnis instalasi sebagai konfigurasi eksplisit.
- Gunakan numeric untuk nilai uang, disertai kode mata uang.
- Terapkan foreign key, unique constraint, check constraint, dan indeks berdasarkan invariant serta pola query.
- Kode pemesanan publik harus unik, tidak berurutan secara mudah ditebak, dan bukan primary key.
- Simpan tanggal/waktu keberangkatan secara eksplisit; jangan mengasumsikan zona waktu server.
- Gunakan kolom status yang dibatasi pada nilai sah, tetapi transisi tetap divalidasi oleh domain.
- Jangan memakai soft delete secara universal. Pilih arsip/retensi berdasarkan jenis data dan kewajiban audit.
- Hindari menyimpan JSON sebagai pengganti relasi untuk data inti yang perlu divalidasi, dicari, atau direferensikan. JSONB dapat digunakan untuk metadata terbatas yang memang fleksibel.
- Simpan snapshot transaksi sebagai data historis yang tidak ikut berubah ketika master data diperbarui.

## Keputusan bisnis yang masih memengaruhi skema

Keputusan berikut telah ditetapkan sebagai baseline V1:
1. Open Trip menghitung kapasitas per peserta.
2. Private Trip menggunakan konfigurasi kapasitas tersendiri dan dapat menghitung per rombongan.
3. Private Trip mendukung harga standar publik dan penawaran khusus untuk kebutuhan di luar paket publik.
4. Satu Booking memiliki satu kewajiban pembayaran dengan pilihan FULL atau DEPOSIT_AND_BALANCE; tidak ada cicilan bertahap.
5. Satu Booking V1 memiliki satu produk perjalanan utama dan dapat memiliki beberapa add-on.

Keputusan bisnis yang telah ditetapkan dan pekerjaan engineering yang tersisa:
1. DP tepat 50% atau FULL 100% telah dikonfirmasi; backend menghitung nominal DP dari total Booking.
2. Refund peserta mengikuti kebijakan Tigadewa; reschedule memindahkan seluruh Booking beserta semua peserta maksimal satu kali, dengan permintaan pelanggan paling lambat H-7, gratis, harga/snapshot sama, dan mengikuti ketersediaan. RESCHEDULE dari operator cancellation menggunakan resolution terpisah tetapi berbagi batas satu pemindahan per Booking. Forfeiture H-3 dan pembatalan H-0 telah ditetapkan. Schema/migration ledger alokasi immutable, batch adjustment zero-sum, dan sumber refund per peserta telah tersedia pada `main` melalui M3A; runtime orchestration, locking, dan pengujian lintas alur tetap menjadi tanggung jawab engineering.
3. Private Trip Request tidak menahan kapasitas; alokasi GROUP dibuat saat Offer diterima dan Booking dikonversi atomik. Ini keputusan desain engineering V1.
4. Rekonsiliasi kas/bank V1 adalah pencatatan Finance-lite yang terhubung ke fakta pembayaran; bukan keputusan akuntansi formal.
5. Penyesuaian harga Meeting Point default nol; jika kelak NUN mengonfigurasi biaya tertentu, snapshot harga per Booking mempertahankan nilai yang berlaku saat checkout.

## Kriteria penerimaan model

- Setiap entitas mempunyai satu pemilik domain.
- Relasi utama dan batas data pribadi terdokumentasi.
- Snapshot harga tidak bergantung pada master data yang dapat berubah.
- Booking, kapasitas, bukti pembayaran, transaksi pembayaran, dan Finance tidak saling mencampur.
- Data klien tidak memerlukan pemisahan tenant di dalam database karena setiap instalasi memiliki database tersendiri.
- Pertanyaan bisnis terbuka ditandai jelas sebelum dibuat menjadi constraint atau enum final.


## Keputusan klien yang relevan dengan kepemilikan domain

Setiap Booking memiliki `PublicBookingAccessGrant` terpisah dari `PublicCheckoutContext`. Context hanya berlaku selama checkout dan tidak memberi akses setelah statusnya COMPLETED. Grant menerbitkan cookie host-only Secure/HttpOnly yang terikat pada satu Booking; token tidak disimpan mentah dan tidak memberi akses ke PII lengkap peserta. Rincian lifecycle dan batas akses ditetapkan pada [Desain SG-001 V1](../implementation/booking-public-checkout-design.md).

Data Pemesan terpisah dari setiap BookingParticipant. Satu peserta adalah satu record individual; seluruh form peserta dikumpulkan langsung pada halaman checkout website publik, satu bagian per orang, dan dapat seluruhnya diisi oleh satu Booker. Satu Booker-level attestation mencakup data seluruh peserta; tidak ada konfirmasi individual. V1 tidak memakai akun pelanggan, participant intake link/token, atau OTP. NIK dikirim sebagai teks dalam payload peserta, divalidasi 16 digit, dan dienkripsi sebelum persistence. Tidak ada upload foto/scan KTP, upload intent, scanner, atau RestrictedEvidenceRecord KTP pada NUN V1. Checkout context dan participant slots hanya menjaga integritas sesi dan binding peserta. Field peserta wajib tercatat pada [Client Decision Register](../business/client-decisions-and-open-items.md). M1A pada `main` telah menghapus `TemporaryRestrictedUpload`, upload KTP, dan guard/deferred trigger KTP_FRONT dari schema/migration; tidak diperlukan migration cleanup KTP tambahan untuk NUN V1. Field peserta dan attestation Booker tersedia pada schema, sedangkan runtime checkout masih harus diimplementasikan dan diverifikasi. NIK tidak boleh menjadi primary key; NIK wajib dienkripsi, dimasking, dan dibatasi melalui permission PII; foto KTP tidak dikumpulkan.

Payment V1: FULL 100% atau satu DP agregat pada tingkat Booking tepat 50% + satu pelunasan seluruh sisa; semua Open Trip/Private Trip mendukung DP dan balance deadline H-3. Booking menjadi CONFIRMED setelah DP agregat tepat 50% yang diverifikasi atau FULL 100% yang diverifikasi. Provider settlement dan PaymentObligation tetap agregat per Booking. Setiap transaksi terverifikasi dialokasikan secara internal ke peserta melalui ledger immutable berdasarkan price snapshot dan tahap pembayaran; ledger tidak mencatat siapa yang mengirim dana. Paid-share, saldo, refund, dan forfeiture dihitung per peserta. Instruksi awal FULL/DEPOSIT berlaku 15 menit setelah diterbitkan; pembayaran terlambat masuk rekonsiliasi tanpa auto-reactivation. Peserta yang tidak melunasi sampai H-3, slot, dan seluruh paid-share-nya hangus tanpa refund. Pembatalan peserta mengikuti kebijakan Tigadewa dan reschedule satu kali minimal H-7, gratis, harga sama. Masa berlaku BALANCE merupakan keputusan engineering; SLA refund publik tidak dijanjikan.
