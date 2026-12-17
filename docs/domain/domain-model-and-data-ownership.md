# Model Domain dan Kepemilikan Data

> Status: Model domain kanonis V1 yang direkonsiliasi dengan Logical Schema, Data Dictionary, DDL Design, dan Prisma Schema `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` (120 Prisma models, 37 migration directories; CI #3428 SUCCESS). Mencakup CMS Page, TeamMemberProfile, MediaAsset lifecycle/variants, IAM-014, dan paket M1–M3 yang telah digabung. Model ini menjadi acuan kepemilikan dan relasi data; keberadaan tabel tidak berarti use case/API runtime domain sudah diimplementasikan. Kontrak API dan perilaku runtime tetap didefinisikan serta diuji secara terpisah.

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

Pada sisi aplikasi internal, seluruh domain diakses melalui satu Admin Dashboard. CMS, Booking, Payment, Operations, Crew, dan Finance adalah modul peer dengan batas domain dan permission masing-masing. Finance tidak berada di bawah CMS dan tidak memiliki subdomain/aplikasi tersendiri pada V1. Akses Finance harus diperiksa backend secara independen. Lihat [arsitektur website publik, admin, dan Finance](../architecture/backend-system-architecture.md).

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

## Lifecycle dan transisi status domain

<!-- consolidated-source: docs/domain/status-lifecycle-catalog.md -->

> Dipindahkan dari `docs/domain/status-lifecycle-catalog.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Katalog Status dan Lifecycle Domain V1

> Status: Katalog allowlist, state machine, dan transisi V1 direkonsiliasi terhadap Domain Model, Logical Schema, Data Dictionary, DDL, Transaction Specifications, API contracts, dan batas operasional NUN. Baseline schema terkini adalah 120 Prisma models/37 migration directories pada `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938`; CI #3428 SUCCESS. PR #137 telah merged. Status runtime tetap dibedakan dari schema; generic Booking/Participant retention dan Finance archive belum tersedia.

### 1. Prinsip

1. Setiap status hanya menyatakan lifecycle aggregate-nya sendiri. Booking, PaymentObligation, PaymentSubmission (ekstensi generic manual-payment saja), PaymentTransaction, Refund, Departure, dan TripExecution tidak digabung.
2. Kondisi yang dapat dihitung dari data (OVERDUE, FULL/capacity exhausted, booking window open/closed, expired deadline) diturunkan dari fakta sumber, bukan disimpan sebagai status tambahan.
3. PaymentTransaction adalah fakta uang yang diakui; tidak memiliki status VOID/IGNORED. Koreksi memakai reversal/adjustment yang diaudit.
4. Status terminal tidak kembali ke state aktif. Koreksi dilakukan sebagai event/revisi baru.
5. CHECK membatasi nilai yang disimpan; application state machine membatasi transisi, aktor, permission, waktu, dan invariant aggregate.
6. Status worker hanya mencerminkan state yang benar-benar digunakan worker.
7. Allowlist teknis tidak menetapkan hak refund, nominal refund, DP confirmation policy, pelepasan kapasitas, atau konsekuensi force majeure peserta.

### 2. Lifecycle aggregate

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
- Booking menjadi CONFIRMED setelah pembayaran awal agregat pada tingkat Booking diverifikasi pada DP 50% atau pembayaran FULL 100%. Payment memanggil Booking confirmation use case; perubahan Booking dan fakta pembayaran disimpan atomik. Peserta confirmed menjadi eligible untuk manifest berdasarkan Booking dan CapacityAllocation.

#### 2.3 PaymentObligation
Allowlist: UNPAID, PARTIALLY_PAID, PAID.
- Status dihitung dari total PaymentTransaction yang diakui terhadap satu PaymentObligation agregat per Booking; tidak ada status pembayaran per peserta.
- UNPAID → PARTIALLY_PAID setelah pembayaran DEPOSIT agregat diakui.
- UNPAID → PAID setelah pembayaran FULL diakui.
- PARTIALLY_PAID → PAID setelah pembayaran BALANCE untuk seluruh sisa kewajiban diakui.
- PAID terminal.
- OVERDUE diturunkan ketika deadline terlewati dan saldo masih ada. Tidak ada CANCELLED/REFUNDED state; cancellation dan refund lifecycle terpisah.
- Status harus direkonsiliasi dari PaymentTransactions dalam transaksi yang sama.

#### 2.4 PaymentInstruction
Allowlist: ACTIVE, SUPERSEDED, REVOKED.
- ACTIVE → SUPERSEDED saat instruksi baru menggantikan instruksi lama untuk obligation/stage yang sama.
- ACTIVE → REVOKED oleh Admin berwenang.
- Masa berlaku habis diturunkan dari valid_until; bukan status tersimpan.
- Instruksi aktif harus sesuai payment plan dan stage.

#### 2.5 PaymentSubmission — generic manual-payment extension only
Allowlist: PENDING_VERIFICATION, ACCEPTED, REJECTED, WITHDRAWN. Aggregate ini hanya digunakan oleh instalasi yang mengaktifkan pembayaran manual dan upload bukti sesuai policy-nya; bukan jalur pembayaran pelanggan NUN V1.
- Pada NUN V1, pembayaran pelanggan diproses melalui Midtrans webhook + Get Status reconciliation. Tidak ada customer payment-proof upload, PaymentSubmission, atau PaymentVerification endpoint.
- Untuk instalasi manual-payment yang mengaktifkan capability ini: PENDING_VERIFICATION → ACCEPTED atau REJECTED oleh verifier berwenang; dapat → WITHDRAWN oleh pengirim sebelum keputusan.
- ACCEPTED atomik dengan PaymentVerification ACCEPTED dan pembuatan PaymentTransaction.
- REJECTED dapat diikuti submission baru untuk stage yang sama. ACCEPTED tidak dapat diulang untuk stage yang sama.
- REJECTED, WITHDRAWN, ACCEPTED terminal untuk submission tersebut.

#### 2.6 PaymentVerification — generic manual-payment extension only
Decision allowlist: ACCEPTED, REJECTED. Hanya untuk PaymentSubmission dari capability manual-payment; tidak digunakan pada NUN V1 Midtrans. Satu submission maksimal satu keputusan final; actor, timestamp, reason, dan verified amount (bila diterima) wajib konsisten. Koreksi keputusan memerlukan proses kompensasi/audit, bukan overwrite.

#### 2.7 PaymentTransaction
Tidak memiliki status. Baris dibuat hanya untuk uang yang telah diakui. FULL eksklusif dari DEPOSIT/BALANCE; DEPOSIT_AND_BALANCE mengakui satu DP tepat 50% dan satu balance sebesar seluruh sisa kewajiban. Semua Open Trip dan Private Trip mendukung DP; FULL tetap tersedia. Deadline pelunasan adalah H-3 sebelum keberangkatan. Tidak ada cicilan tahap ketiga.

#### 2.8 PrivateTripRequest
Allowlist: SUBMITTED, UNDER_REVIEW, OFFERED, CONVERTED, CANCELLED, CLOSED.
- SUBMITTED → UNDER_REVIEW atau CLOSED.
- UNDER_REVIEW → OFFERED, CANCELLED, atau CLOSED.
- OFFERED → CONVERTED, CANCELLED, atau CLOSED.
- CONVERTED, CANCELLED, CLOSED terminal.
- OFFERED berarti ada offer yang dikirim; status request tidak menggantikan status tiap Offer revision.

#### 2.9 PrivateTripOffer
Allowlist: DRAFT, SENT, ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, WITHDRAWN.
- DRAFT → SENT atau WITHDRAWN.
- SENT → ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, atau WITHDRAWN. WITHDRAWN adalah penarikan Admin atas Offer yang belum diterima, termasuk saat Request ditutup/dibatalkan.
- ACCEPTED hanya jika konversi Departure + Booking + PaymentObligation + capacity allocation berhasil atomik.
- ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, WITHDRAWN terminal untuk revision itu.
- Perubahan material setelah SENT membuat revision baru; revision terkirim tidak diedit.
- Acceptance memeriksa `valid_until` terhadap database time di dalam transaksi yang mengunci Request → access grant (bila dipakai) → Offer; expiry worker tidak menjadi prasyarat penolakan Offer kedaluwarsa.
- Maksimal satu ACCEPTED Offer per Request.

#### 2.10 Departure
Allowlist: DRAFT, PUBLISHED, CANCELLED, ABORTED, COMPLETED.
- DRAFT → PUBLISHED atau CANCELLED.
- PUBLISHED → CANCELLED sebelum trip dimulai; PUBLISHED → ABORTED jika operasi yang sudah dimulai dihentikan sebelum selesai; PUBLISHED → COMPLETED setelah TripExecution selesai.
- CANCELLED, ABORTED, COMPLETED terminal.
- FULL/capacity exhausted dan booking window open/closed diturunkan dari capacity dan timestamp, bukan status.
- Allocation ACTIVE harus menunjuk Departure yang sama dengan `Booking.departure_id`; allocation RELEASED boleh mempertahankan Departure historis setelah reschedule.
- IN_PROGRESS dimiliki TripExecution, bukan Departure.
- Private Trip accepted offer membuat Departure yang terhubung dan berisi snapshot jadwal/Meeting Point/itinerary.

#### 2.10.1 CapacityAllocation
Allowlist: ACTIVE, RELEASED.
- Alokasi baru dibuat sebagai ACTIVE melalui Scheduling dalam transaksi atomik dengan Booking/PrivateTrip conversion yang memilikinya.
- ACTIVE → RELEASED hanya melalui operasi Scheduling yang sah dan idempoten, misalnya cancellation atau reschedule; perubahan status dan penghitung capacity berada dalam transaksi yang sama.
- Maksimal satu allocation ACTIVE per Booking. `allocation_sequence` bernilai 1 untuk alokasi awal dan 2 untuk satu kali reschedule; tidak ada sequence ketiga.
- Allocation ACTIVE wajib menunjuk Departure yang sama dengan `Booking.departure_id`; RELEASED boleh mempertahankan Departure historis setelah reschedule. `capacity_units` dan `participant_count` adalah snapshot; perubahan status peserta CANCELLED/FORFEITED tidak mengubahnya otomatis.
- Penyesuaian unit hanya melalui aksi Admin terotorisasi, beralasan, dan diaudit. PrivateTripRequest tidak menahan kapasitas; allocation GROUP dibuat saat Offer diterima dan Booking dikonversi atomik.

#### 2.11 DepartureCancellationEvent dan DepartureCancellationResolution
- Event allowlist: OPEN, RESOLVED, CLOSED. Event dan status Departure CANCELLED dibuat atomik bersama satu resolution PENDING per Booking yang memiliki allocation ACTIVE; OPEN menunggu pilihan Booker, RESOLVED setelah tidak ada resolution PENDING, CLOSED setelah semua resolution terminal.
- Resolution PENDING menunggu pilihan sehingga `customer_choice`, target, dan decision actor/time masih NULL. Booker menyampaikan pilihan melalui kanal NUN dan Admin berwenang mencatatnya; tidak ada customer account/public resolution endpoint. Setelah diproses, pilihan immutable.
- Resolution allowlist: PENDING, PROCESSING, COMPLETED, CANCELLED.
- customer_choice: FULL_REFUND atau RESCHEDULE.
- FULL_REFUND: PENDING → PROCESSING → COMPLETED setelah Booking dibatalkan, allocation sumber dilepas, dan seluruh paid-share refundable dibayar; bila tidak ada dana diakui, resolution selesai tanpa Refund/Payout sintetis.
- RESCHEDULE: PENDING → PROCESSING → COMPLETED setelah Booking dipindahkan ke target Departure tanpa biaya tambahan; hanya dapat dilakukan jika Booking belum pernah memakai satu kali pemindahan yang diizinkan. Jika target tidak tersedia, source allocation tetap dipertahankan dan resolution tidak boleh dinyatakan selesai.
- Ini hanya lifecycle pembatalan oleh operator. Kebijakan pembatalan peserta ditetapkan terpisah: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 sampai H-0 refund 0% dari nominal yang telah dibayar peserta terkait; lihat Register Keputusan Bisnis.

#### 2.12 BookingParticipant
Allowlist target V1: `ACTIVE`, `CANCELLED`, `FORFEITED`. Satu row adalah satu peserta/slot identitas yang terpisah. `ACTIVE` → `CANCELLED` ketika pembatalan peserta disetujui (termasuk pembatalan H-0 tanpa refund); `ACTIVE` → `FORFEITED` ketika peserta tidak melunasi sampai H-3. `CANCELLED` dan `FORFEITED` terminal; tidak ada reaktivasi otomatis atau pemindahan slot ke peserta lain. Booking dan peserta memiliki lifecycle terpisah: bila seluruh peserta menjadi terminal, status Booking tetap pada status terakhirnya dan tidak otomatis berubah menjadi `CANCELLED` atau masuk workflow penutupan/rekonsiliasi tersendiri. Manifest tidak menampilkan peserta terminal; collectibleBalance menjadi nol bila tidak ada peserta ACTIVE. CapacityAllocation tidak dilepas/diubah otomatis; penyesuaian kapasitas hanya melalui aksi Admin terotorisasi dan diaudit. Booking-level cancellation tetap memerlukan use case scope BOOKING atau operator Departure cancellation yang sah. Lifecycle `ACTIVE/CANCELLED/FORFEITED` telah tersedia pada `main` melalui M2D; tidak diperlukan migration tambahan untuk menambahkan status peserta tersebut.

#### 2.13 BookingCancellationRequest
Allowlist: SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, WITHDRAWN. Cancellation request harus memiliki scope BOOKING atau PARTICIPANT; scope BOOKING wajib memiliki `participant_id = NULL`, sedangkan scope PARTICIPANT wajib membawa `participant_id` yang terikat pada Booking melalui composite FK. Customer request dicatat Admin melalui kanal resmi, bukan endpoint publik. Main telah memiliki field scope/participant dan constraint request aktif melalui M2D; runtime harus mengikuti batas scope dan locking yang ditetapkan di bawah.
- SUBMITTED → UNDER_REVIEW, APPROVED, REJECTED, atau WITHDRAWN.
- UNDER_REVIEW → APPROVED atau REJECTED.
- APPROVED, REJECTED, WITHDRAWN terminal.
- Schema/migration scope BOOKING/PARTICIPANT dan participant reference telah tersedia pada `main` melalui M2D. Satu request BOOKING aktif diperbolehkan per Booking; satu request PARTICIPANT aktif diperbolehkan per peserta. Peserta berbeda boleh memiliki request aktif bersamaan. Scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan pada Booking yang sama; transaksi mengunci Booking sebelum memeriksa konflik scope.
- Approval tidak otomatis menentukan payout, refund amount, atau capacity release; keputusan tersebut tetap workflow terpisah.

##### 2.13.1 BookingReschedule

Booking tidak memperoleh status baru saat reschedule. Reschedule merupakan operasi satu kali yang memindahkan seluruh Booking beserta semua peserta ke Departure kompatibel yang tersedia; tidak ada pemindahan sebagian peserta pada V1. Permintaan pelanggan dicatat dan dijalankan Admin melalui endpoint reschedule, paling lambat H-7 sebelum Departure awal. Pilihan RESCHEDULE pada operator Departure cancellation menggunakan resolution operator tersendiri dan tunduk pada batas satu pemindahan yang sama. Operasi mempertahankan harga, snapshot, PaymentObligation, dan status Booking; tidak ada biaya tambahan atau repricing. Riwayat dibuktikan melalui CapacityAllocation sequence 1 (alokasi awal) dan sequence 2 (satu pemindahan), AuditEvent, serta Outbox event `booking.rescheduled.v1`. Tidak boleh ada sequence ketiga.

#### 2.14 Refund
Allowlist: REQUESTED, APPROVED, REJECTED, PROCESSING, PAID, CANCELLED.
- REQUESTED → APPROVED atau REJECTED.
- APPROVED → PROCESSING atau CANCELLED.
- PROCESSING → PAID atau CANCELLED.
- PAID, REJECTED, CANCELLED terminal.
- PAID hanya ketika tepat satu RefundPayout sukses dengan amount sama persis dengan approved_amount dan bukti/reference payout tersimpan; payout kedua untuk Refund yang sama ditolak oleh UNIQUE (`refund_payouts_one_success_per_refund_uq`) yang tersedia pada `main` melalui M1D.
- Failed payout attempt tidak mengubah Refund dari PROCESSING.
- V1 mendukung refund peserta sesuai policy snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait. Satu Refund yang disetujui memiliki satu payout sukses; attempt gagal tetap tercatat. Multiple successful payout untuk satu Refund tidak diaktifkan.

#### 2.15 RefundPayoutAttempt
Allowlist: PENDING, UNKNOWN, SUCCEEDED, FAILED, EXTERNAL_DUPLICATE.
- PENDING → UNKNOWN hanya oleh Admin berizin dengan fresh MFA step-up, reason, Idempotency-Key, dan bukti bahwa hasil transfer eksternal belum dapat dipastikan; tidak ada payout_id pada state ini. PENDING → SUCCEEDED hanya setelah transfer terverifikasi dengan `payout_id` yang menunjuk payout aktual; PENDING → FAILED hanya setelah kegagalan definitif dengan failure detail.
- UNKNOWN → SUCCEEDED, FAILED, atau EXTERNAL_DUPLICATE hanya setelah hasil eksternal diverifikasi dan dicatat dengan reference/evidence/reason serta AuditEvent. UNKNOWN menahan seluruh retry sampai status final; tidak boleh membuat attempt baru saat UNKNOWN.
- SUCCEEDED, FAILED, dan EXTERNAL_DUPLICATE terminal. Retry membuat attempt_number baru hanya setelah FAILED; attempt gagal/UNKNOWN tidak menjadi uang keluar. EXTERNAL_DUPLICATE harus menunjuk `RefundPayoutException` VERIFIED dan tidak memiliki payout_id canonical.
- RefundPayout menyimpan hanya satu payout sukses canonical per Refund; attempt bukan fakta uang keluar.

#### 2.15.1 RefundPayoutException — Payment-owned
Allowlist: PENDING_REVIEW, VERIFIED, REJECTED.
- PENDING_REVIEW → VERIFIED atau REJECTED satu kali; status final dan identity/source tidak dapat diubah.
- VERIFIED hanya jika satu RefundPayout canonical untuk Refund yang sama sudah ada dan exact RefundPayoutAttempt terkait berstatus EXTERNAL_DUPLICATE; bukti REFUND_PROOF, external provider/account/transfer reference, amount/currency, transferred_at, verifier, dan reason wajib.
- VERIFIED adalah exceptional refund cash-out source terpisah untuk reconciliation; bukan RefundPayout kedua dan tidak mengubah Refund.status PAID. REJECTED bukan cash fact.
- Entitas ini dimiliki Payment, bukan Finance. Finance hanya membaca VERIFIED sebagai source; Finance tidak membuat atau memverifikasinya.

#### 2.16 TripExecution
Allowlist: IN_PROGRESS, COMPLETED, ABORTED.
- Dibuat saat Departure benar-benar dimulai; satu TripExecution per Departure. Start hanya untuk Departure PUBLISHED dan mengunci Departure sebelum membuat execution; Departure terminal tidak dapat dimulai.
- IN_PROGRESS → COMPLETED atau ABORTED. ABORTED setelah trip dimulai tidak otomatis membatalkan Booking, membuat Refund/reschedule, atau mengubah CapacityAllocation. Penanganan peserta dan remedy komersial merupakan SOP/internal NUN di luar workflow Core; Core mencatat lifecycle ABORTED dan Departure History saja.
- COMPLETED dan ABORTED terminal. Penutupan mengubah TripExecution dan Departure ke status terminal secara atomik. Departure History difinalisasi melalui use case Admin terpisah setelah Departure terminal; History untuk Departure CANCELLED menunggu seluruh operator-cancellation resolution terminal.
- Checklist dan crew execution tidak mengubah Booking/payment status secara langsung.

#### 2.17 ChecklistRecord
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

Roster kru Departure merupakan catatan administratif yang dapat ditambah, diedit, dan dihapus; bukan state machine. Konfirmasi, ketersediaan, dan koordinasi penggantian kru tetap dilakukan secara offline. Lihat spesifikasi roster sederhana. CrewAssignment yang terikat pada eksekusi tetap merupakan fakta eksekusi yang terpisah pada schema `main`, tetapi tidak digunakan/dibuat/diekspose pada NUN V1; tidak ada lifecycle actual/planned assignment dalam scope roster sederhana.

#### 2.21 Pemilik CMS dan revision
Owner status (Pages, TravelProducts, SiteConfiguration): DRAFT, PUBLISHED, UNPUBLISHED.
- DRAFT wajib memiliki current_draft_revision_id.
- PUBLISHED/UNPUBLISHED wajib memiliki published_revision_id.
- Edit published content membuat DRAFT revision baru sementara published pointer tetap.
- PUBLISH atomik memindahkan published pointer dan menjaga revision lama sebagai SUPERSEDED.
- UNPUBLISHED menyembunyikan konten tanpa menghapus published revision.
Revision status: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED. Satu DRAFT per owner. Published revision dan revision-media immutable.
Article dan kategori Article bukan use case CMS V1; jangan mengaktifkan lifecycle atau route Article. GalleryAlbum tetap merupakan record sumber dan tidak memiliki publikasi publik mandiri; galeri publik hanya ditampilkan melalui snapshot Page/SiteConfiguration/TravelProduct yang dipublikasikan.

##### 2.21.1 TeamMemberProfile dan revision profil tim/pemandu

Schema/migration dan Admin/Public backend lifecycle TeamMemberProfile tersedia pada `main` setelah PR #137 di-merge. UI Admin/website dan staging E2E tetap terpisah. Lifecycle aggregate ini terpisah dari Page, TravelProduct, dan CrewProfile operasional.

- Aggregate status: ACTIVE, INACTIVE, ARCHIVED.
- Revision status: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.
- Profil baru dimulai INACTIVE dengan satu draft revision; hanya satu draft aktif per profil.
- Setiap perubahan konten atau asosiasi media menghasilkan revision draft immutable baru dan menandai draft sebelumnya DISCARDED; tidak ada edit in-place pada revision atau association row yang sudah tersimpan.
- Publish draft memakai expected draft pointer, mengunci aggregate/revision/media yang dirujuk, memvalidasi snapshot dan seluruh media CMS_CONTENT + CLEAN + PUBLIC, lalu mempromosikan revision serta mengubah aggregate menjadi ACTIVE secara atomik.
- Publish ulang untuk aggregate INACTIVE dapat menunjuk published revision yang sama dengan expected published pointer, setelah validasi ulang semua media. Tidak membuat revision baru.
- Unpublish mengubah aggregate menjadi INACTIVE, mempertahankan published pointer dan histori. Archive mengubah status menjadi ARCHIVED terminal pada V1.
- Public delivery memerlukan aggregate ACTIVE, published pointer tepat menunjuk revision pemilik association, media CMS_CONTENT + CLEAN + PUBLIC, dan usage role yang diizinkan.
- Reorder mengubah sortOrder pada aggregate, bukan revision konten; operasi idempoten dan menginvalidasi cache direktori.
- Preview revision memerlukan cms.team_member.preview, session valid, owner/revision scope, dan Cache-Control: no-store.
- Perubahan status scan setelah publish harus langsung menutup delivery bila asset bukan CLEAN dan memicu invalidasi cache/delivery melalui Outbox.
#### 2.22 Destination and ExperienceCategory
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

#### 2.23.1 MediaAssetUploadIntent — lifecycle yang tersedia pada main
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
- FinanceAdjustment append-only tanpa status; koreksi melalui adjustment baru.
- ReconciliationRecord append-only tanpa status; tepat satu typed source: PaymentTransaction, RefundPayout sukses, RefundPayoutException VERIFIED, atau PaymentExceptionResolution RETURN_FUNDS finalized. Statement-line tuple unik permanen; cumulative source ceiling dihitung dari net unreversed matches; koreksi hanya full reversal append-only.
- FinanceReportExportJob: QUEUED, RUNNING, SUCCEEDED, FAILED, EXPIRED. Worker memakai database-time lease/fencing; artifact, row count, checksum, dan data_as_of hanya ada pada SUCCEEDED; requester-only access, permission/scope recheck, expiry, dan cleanup idempoten.
- FinanceEvidenceArchive: COPY_PENDING → VERIFY_PENDING → VERIFIED atau QUARANTINED. VERIFIED dan QUARANTINED terminal; hanya VERIFIED exact source object version dengan typed source map lengkap dapat mendukung proof read/original cleanup. Archive private/encrypted dan tidak memiliki public URL.
- FinanceEvidenceArchiveSource tidak memiliki status; mapping per archive generation append-only, tepat satu typed Finance source FK (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, atau Expense) dan harus membuktikan source menunjuk MediaAsset yang sama.

#### 2.26 Outbox dan notifikasi
- OutboxMessage: PENDING, PROCESSING, RETRY_WAIT, PROCESSED, DEAD_LETTER.
  - PENDING/RETRY_WAIT → PROCESSING saat worker memperoleh lease.
  - PROCESSING → PROCESSED setelah durable downstream acknowledgement.
  - PROCESSING → RETRY_WAIT untuk kegagalan sementara; → DEAD_LETTER untuk kegagalan permanen/attempt limit.
  - DEAD_LETTER → RETRY_WAIT hanya melalui replay Admin yang diaudit; event payload, event identity, dan deduplication_key tidak berubah.
  - Lease expiry mengizinkan reclaim PROCESSING secara idempotent.
- NotificationDelivery: PENDING, PROCESSING, RETRY_WAIT, DELIVERED, FAILED, CANCELLED.
- NotificationDeliveryAttempt: STARTED, SUCCEEDED, FAILED; identitas attempt tidak dapat diubah dan hasil hanya dapat ditetapkan satu kali dari STARTED menjadi SUCCEEDED/FAILED.
- Channel allowlist: EMAIL, WHATSAPP, SMS, IN_APP. Provider aktif dipilih terpisah.
- Outbox delivery bersifat at-least-once; deduplication_key dan consumer/provider idempotency mencegah efek ganda.

#### 2.27 Legal Hold dan retensi
> Batas implementasi saat ini: `RetentionSubject`/`RetentionAssignment` pada `main` mendukung `MEDIA_ASSET` dan digunakan oleh Media Cleanup Worker. Ini belum menjadi retention worker generik Booking/Participant atau Finance evidence archive. `LegalHoldCase`/`LegalHoldSubject` schema tidak otomatis membuktikan workflow Admin create/close atau enforcement lintas domain sudah tersedia.

- **TARGET state machine, bukan runtime saat ini:** LegalHoldCase OPEN/CLOSED. OPEN menahan RetentionSubject yang tertaut melalui LegalHoldSubject; CLOSED melepas hold setelah proses penutupan tercatat. Create/close target mengunci seluruh RetentionSubject tertaut dalam urutan UUID menaik. Hold yang commit sebelum destructive DB commit menghentikan tindakan; hold setelah DB commit menghentikan propagation eksternal yang belum berjalan, tetapi tidak memulihkan data yang sudah terhapus.
- DataRetentionPolicy: DRAFT, ACTIVE, RETIRED. ACTIVE wajib memiliki approver, basis, dan canonical `retention_duration_value` + `retention_duration_unit` (`DAY`/`MONTH`/`YEAR`); `retention_days` hanya dipertahankan sebagai legacy compatibility/backfill selama migrasi dan bukan field kontrak policy baru. Perhitungan MONTH/YEAR memakai kalender, bukan konversi tetap 30/365 hari. NUN telah menerima minimum operasional peserta `12 MONTH` kalender setelah trip selesai; legal basis/approver formal serta durasi kategori lain tetap menunggu persetujuan NUN/legal owner. Tidak ada default universal.
- **TARGET state machine, bukan runtime saat ini:** RetentionAssignment PENDING, PROCESSING, RETRY, ON_HOLD, PROPAGATION_PENDING, COMPLETED, WAIVED. ON_HOLD menahan assignment/propagation; setelah hold ditutup, re-evaluation target melanjutkan hanya target yang belum selesai. COMPLETED hanya setelah semua target terkonfirmasi; WAIVED memerlukan keputusan beralasan dan audit.
- AuditEvent outcome: SUCCESS, DENIED, FAILED. Audit append-only dan retensinya terpisah.

#### 2.28 PublicBookingAccessGrant

Persistence/migration API-ACCESS-001 telah tersedia pada `main` melalui M2A. Runtime cookie, public read/payment routes, expiry/revocation, security, dan E2E masih belum tersedia lengkap. Grant akses Booker merupakan capability browser yang terikat pada satu Booking, bukan akun pelanggan.
- Secara aktif bila `revoked_at IS NULL` dan waktu server belum melewati `expires_at`.
- Menjadi revoked ketika `revoked_at` terisi; menjadi expired ketika `expires_at` tercapai. Kondisi tersebut diturunkan dari timestamp, bukan kolom status tambahan.
- Rotasi token mengganti `access_token_hash` secara atomik; token lama langsung tidak berlaku.
- Grant tidak boleh digunakan untuk mengakses Booking lain atau PII lengkap peserta.
- Masa berlaku mengikuti akhir Departure atau waktu Booking terminal ditambah retensi konfigurasi engineering.

#### 2.29 PaymentException, PaymentExceptionApplication, dan PaymentExceptionResolution

`PaymentException.status` allowlist: `OPEN`, `UNDER_REVIEW`, `RESOLVED`, `RETURNED`, `CLOSED`.
- `OPEN` → `UNDER_REVIEW` ketika Admin memulai rekonsiliasi.
- `UNDER_REVIEW` → `RESOLVED` ketika seluruh nominal receipt telah diperhitungkan melalui aplikasi ke PaymentTransaction dan/atau pengembalian kelebihan dana yang berhasil.
- `UNDER_REVIEW` → `RETURNED` ketika seluruh nominal receipt dikembalikan; wajib payout reference dan bukti `REFUND_PROOF`.
- `UNDER_REVIEW` → `CLOSED` untuk receipt duplikat/tidak valid dengan alasan dan bukti yang diwajibkan.
- `RESOLVED`, `RETURNED`, dan `CLOSED` terminal. Aplikasi receipt dicatat pada `PaymentExceptionApplication`, bukan sebagai resolution code. Aplikasi/pengembalian sebagian tidak menutup exception selama masih ada nominal yang belum diperhitungkan.
- PaymentException hanya berasal dari provider event dengan signature valid atau rekonsiliasi bank/provider yang diverifikasi Admin. Receipt tidak otomatis menjadi PaymentTransaction, mengonfirmasi Booking, atau mengalokasikan dana peserta.
- PaymentExceptionReturnPayoutAttempt allowlist: PENDING, UNKNOWN, SUCCEEDED, FAILED. PENDING → UNKNOWN hanya oleh Admin berizin dengan fresh step-up, reason, dan Idempotency-Key saat hasil transfer belum pasti; PENDING/UNKNOWN menahan retry sampai hasil eksternal diverifikasi. PENDING/UNKNOWN → SUCCEEDED atau FAILED hanya setelah verifikasi; retry attempt_number baru hanya setelah FAILED. SUCCEEDED wajib terhubung satu-ke-satu ke PaymentExceptionResolution RETURN_FUNDS; REFUND_PROOF harus terikat ke exact attempt yang sama. Attempt PENDING/UNKNOWN/FAILED bukan cash-out dan cash-out hanya diakui melalui resolution yang difinalisasi.
- `PaymentExceptionApplication` dan `PaymentExceptionResolution` merupakan ledger append-only tanpa status tersendiri. RETURN_FUNDS hanya difinalisasi setelah payout attempt SUCCEEDED dan bukti/reference/nominal/currency cocok.

#### 2.30 PublicPrivateTripRequestAccessGrant

Persistence/migration API-ACCESS-002 telah tersedia pada `main` melalui M2A. Runtime cookie, public read/accept/decline routes, expiry/revocation, security, dan E2E masih belum tersedia lengkap. Grant merupakan capability browser hash-only yang terikat pada satu PrivateTripRequest, bukan akun pelanggan.
- Aktif bila `revoked_at IS NULL` dan waktu server belum melewati `expires_at`; masa berlaku maksimum 180 hari.
- Dicabut saat Request ditutup atau dikonversi menjadi Booking. Setelah konversi, akses Booking memakai `PublicBookingAccessGrant` terpisah.
- Expiry diturunkan dari timestamp; tidak memerlukan kolom status.
- Grant tidak memberi akses ke Booking, PII peserta, Request lain, atau Offer milik Request lain.
- Kehilangan cookie ditangani melalui bantuan Admin yang diaudit; tidak ada OTP, magic link, akun pelanggan, atau pemulihan lintas perangkat otomatis.

### 3. Allowlist teknis lain

| Kolom | Allowlist |
|---|---|
| payment_stage | FULL, DEPOSIT, BALANCE |
| payment_exceptions.status | OPEN, UNDER_REVIEW, RESOLVED, RETURNED, CLOSED |
| payment_plan | FULL, DEPOSIT_AND_BALANCE |
| private_trip_offer_lines.line_category | TRIP_SERVICE, TRANSPORT, LODGING |
| price_packages.code | A, B, C |
| capacity_allocations.status | ACTIVE, RELEASED |
| departures.capacity_unit | PARTICIPANT, GROUP |
| operational_checklists.scope | ON_TRIP, POST_TRIP |
| product_safety_notices.severity | INFO, CAUTION, WARNING, CRITICAL |
| notification_templates.channel / delivery channel | EMAIL, WHATSAPP, SMS, IN_APP |
| audit_events.outcome | SUCCESS, DENIED, FAILED |
| data_retention_policies.retention_action | DELETE, ANONYMIZE, ARCHIVE |

### 4. Input NUN yang masih diperlukan saat onboarding atau bila kebutuhan bisnis berubah

Keputusan bisnis wajib untuk desain V1 telah ditetapkan. Tidak ada butir berikut yang menghalangi pematangan dokumentasi atau implementasi dasar:
- SLA refund hanya perlu ditetapkan bila NUN ingin menjanjikan target waktu tertentu kepada pelanggan; saat ini tidak ada SLA publik yang dijanjikan.
- Penyesuaian harga Meeting Point tetap nol secara default; nilai non-nol hanya diaktifkan bila NUN kelak menetapkan nilai komersialnya.
- Durasi retensi per kategori dan dasar hukum/operasional spesifik disampaikan saat onboarding/legal review; tidak ada auto-delete sebelum policy disetujui dan aktif.
- Dokumen/data peserta tambahan hanya ditambahkan bila ada persyaratan resmi spesifik dari tujuan atau otoritas terkait.
- Kontak resmi, brand asset, dan konten kebijakan yang akan ditampilkan merupakan materi onboarding/CMS, bukan keputusan arsitektur.

Pelepasan kapasitas setelah pembatalan yang sah, implementasi persistence/runtime PaymentException dan proof upload, gerbang publikasi serta snapshot kebijakan refund, integrasi provider, konfigurasi kanal notifikasi, permission, dan mekanisme audit merupakan tanggung jawab engineering ZiroCraft. Koordinasi kehadiran peserta/kru tetap proses operasional offline NUN.

### 5. Aturan transisi implementasi

- Gunakan string constants/union types per domain dan validasi request di application layer.
- Conditional UPDATE harus memeriksa status asal dan tepat satu row berubah.
- Lock aggregate root untuk kapasitas, Offer conversion, payment, refund, dan reconciliation.
- Status awal ditulis bersama record/history yang relevan dalam satu transaksi.
- Booking status transition juga membuat BookingStatusHistory.
- Setiap aksi sensitif membuat AuditEvent; audit failure tidak boleh diam-diam diabaikan.
- CHECK SQL berasal dari allowlist dokumen ini. Test harus mencakup seluruh transisi sah, transisi terlarang, state terminal, dan konkurensi.

### 6. Keputusan pembayaran terkonfirmasi dan batas policy

- Pilihan pembayaran V1 hanya FULL 100% atau DP tepat 50%; tidak ada persentase atau nominal DP lain.
- Semua Open Trip dan Private Trip mendukung DP.
- Pelunasan harus diterima paling lambat H-3 sebelum keberangkatan.
- Kebijakan konfirmasi Booking telah diputuskan: pembayaran DP agregat tingkat Booking yang terverifikasi sebesar 50%, atau pembayaran FULL 100% yang terverifikasi, mengubah Booking menjadi CONFIRMED. Verifikasi pembayaran memanggil use case konfirmasi Booking; peserta pada Booking terkonfirmasi menjadi eligible untuk manifest. PaymentObligation dan transaksi provider tetap agregat, tetapi setiap transaksi terverifikasi memiliki ledger alokasi nominal internal per peserta untuk paid-share, remaining, refund ceiling, dan forfeiture; tidak ada transaksi provider individual atau identitas pengirim pada tingkat peserta. Tidak ada pencatatan kehadiran.
- Metode yang ditargetkan adalah QRIS, Virtual Account, dan e-Wallet. Provider integration availability adalah engineering/provider dependency.

Lihat [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md).
