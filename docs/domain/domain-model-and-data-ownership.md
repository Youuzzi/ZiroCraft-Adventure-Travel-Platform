# Model Domain dan Kepemilikan Data

> Status: Rancangan konseptual awal untuk V1. Entitas dan relasi di bawah menjadi dasar desain skema, bukan migration atau kontrak API final.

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
| CMS and Media | Halaman, artikel, FAQ, navigasi, galeri, media, publikasi | Konten dan status publikasi |
| Destination Catalog | Destinasi, produk perjalanan, klasifikasi pengalaman, itinerary, fasilitas, persyaratan | Informasi produk yang ditawarkan |
| Pricing | Paket, titik kumpul yang dapat dipilih, add-on, aturan harga, kutipan dan snapshot harga | Kalkulasi dan pembekuan harga transaksi |
| Scheduling | Keberangkatan, kapasitas, ketersediaan, alokasi kapasitas | Satu-satunya pemilik kapasitas keberangkatan |
| Booking | Pemesan, peserta, permintaan Private Trip, penawaran yang terkait proses booking, pemesanan, transisi status | Siklus hidup pemesanan |
| Payment | Tagihan/kewajiban, instruksi, bukti pembayaran, transaksi yang diakui, verifikasi, refund | Fakta dan status pembayaran |
| Operations | Manifest, checklist, pelaksanaan perjalanan, penugasan | Pelaksanaan perjalanan, bukan status pembayaran |
| Crew | Profil kru dan data kualifikasi yang relevan | Identitas profesional kru; tidak memberi hak login |
| Finance | Kategori biaya, biaya, penyesuaian, rekonsiliasi dan laporan yang disepakati | Pencatatan biaya dan pelaporan; tidak mengubah fakta Booking/Payment |
| Notification | Template, permintaan pengiriman, hasil pengiriman | Pengiriman pesan setelah perubahan domain berhasil |
| Audit | Catatan tindakan dan perubahan sensitif | Jejak audit yang tidak menjadi sumber kebenaran status domain |

Domain tersebut merupakan batas tanggung jawab logis di dalam aplikasi API. Tidak berarti setiap domain harus menjadi package terpisah sejak hari pertama.

## Katalog entitas konseptual

### Identity and Access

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

### CMS and Media

| Entitas | Fungsi dan relasi utama |
|---|---|
| Page | Halaman terkelola dengan slug, metadata, dan status publikasi |
| PageRevision | Riwayat revisi konten halaman; relasi ke Page dan aktor editor |
| Article | Artikel/blog dengan slug, ringkasan, isi, metadata, dan status publikasi |
| ArticleCategory | Kategori artikel; relasi banyak-ke-banyak dapat digunakan bila satu artikel masuk beberapa kategori |
| FaqItem | Pertanyaan dan jawaban yang dapat dikelompokkan |
| NavigationMenu | Satu menu navigasi |
| NavigationItem | Item menu bertingkat yang merujuk URL, halaman, atau tujuan internal |
| GalleryAlbum | Kumpulan media galeri |
| GalleryItem | Media dan urutan tampil pada album |
| MediaAsset | Metadata berkas, storage key, tipe, ukuran, checksum, visibilitas, dan status pemindaian |
| SlugRedirect | Pemetaan slug lama ke tujuan baru untuk menjaga tautan yang sudah dibagikan |

Berkas media disimpan di object storage atau penyimpanan berkas yang ditetapkan kemudian; PostgreSQL menyimpan metadata dan referensi storage, bukan binary berkas besar. Bukti pembayaran tidak menggunakan jalur media publik.

### Destination Catalog

| Entitas | Fungsi dan relasi utama |
|---|---|
| Destination | Destinasi yang dapat dihubungkan dengan satu atau lebih produk |
| ExperienceCategory | Klasifikasi aktivitas seperti Camping atau Tektok |
| TravelProduct | Produk perjalanan yang dipublikasikan atau dikelola |
| ProductDestination | Relasi produk dan destinasi |
| ProductExperience | Relasi produk dan kategori pengalaman |
| ItineraryDay | Urutan hari pada itinerary produk |
| ItineraryItem | Aktivitas/urutan dalam satu hari itinerary |
| ProductFacility | Fasilitas yang termasuk atau tersedia |
| ProductRequirement | Persyaratan dan perlengkapan yang harus diketahui peserta |
| ProductSafetyNotice | Informasi keselamatan dan peringatan yang relevan |

Model partisipasi Open Trip/Private Trip disimpan sebagai atribut/jenis produk yang eksplisit. Kategori pengalaman seperti Camping/Tektok adalah dimensi terpisah. Jangan membuat satu enum gabungan yang mencampur dua konsep tersebut.

### Pricing

| Entitas | Fungsi dan relasi utama |
|---|---|
| PricePackage | Paket penawaran untuk TravelProduct |
| MeetingPoint | Titik kumpul yang dapat dipilih |
| PackageMeetingPointPrice | Harga atau penyesuaian harga paket berdasarkan titik kumpul |
| AddOn | Opsi tambahan berbayar atau gratis |
| ProductAddOn | Add-on yang tersedia untuk produk/paket |
| PriceQuote | Hasil kalkulasi untuk konteks pemesanan atau penawaran Private Trip |
| PriceSnapshot | Nilai dan rincian harga yang dibekukan pada transaksi |

Harga uang menggunakan tipe numerik desimal yang presisi dan kode mata uang eksplisit, bukan floating point. Snapshot menyimpan nama/label, kuantitas, unit price, diskon/biaya, pajak bila berlaku, total, dan aturan yang digunakan pada saat transaksi. Komponen final mengikuti kebijakan harga yang dikonfirmasi.

### Scheduling

| Entitas | Fungsi dan relasi utama |
|---|---|
| Departure | Keberangkatan produk dengan tanggal/waktu, status, dan kebijakan kapasitas |
| CapacityAllocation | Catatan alokasi kapasitas yang terkait dengan pemesanan dan dapat dilepas melalui proses resmi |
| DepartureMeetingPoint | Titik kumpul yang tersedia untuk keberangkatan tertentu bila berbeda dari konfigurasi produk |

Kapasitas dimiliki Scheduling, bukan Booking. Model unit kapasitas—per peserta, per rombongan, atau kombinasi—masih menunggu keputusan bisnis. Karena itu, CapacityAllocation perlu menyimpan jumlah unit kapasitas yang dialokasikan tanpa mengasumsikan selalu identik dengan jumlah baris peserta.

### Booking

| Entitas | Fungsi dan relasi utama |
|---|---|
| Booker | Data kontak pemesan tamu; bukan akun login |
| PrivateTripRequest | Permintaan perjalanan privat sebelum menjadi pemesanan resmi |
| PrivateTripOffer | Penawaran harga dan ketentuan dengan masa berlaku |
| Booking | Pemesanan resmi dengan kode publik unik, sumber, model partisipasi, dan status |
| BookingParticipant | Data peserta yang terikat pada Booking |
| BookingItem | Rincian produk/paket/add-on yang dipesan bila dibutuhkan untuk multi-item |
| BookingStatusHistory | Riwayat transisi status pemesanan |
| BookingIdempotencyRecord | Kunci idempotensi dan hasil operasi pembuatan pemesanan |

Booking menyimpan referensi ke Departure, PriceSnapshot, dan CapacityAllocation melalui identifier/kontrak. Booker dan peserta adalah data berbeda: satu pemesan dapat mendaftarkan banyak peserta, dan pemesan tidak harus menjadi peserta. Kebutuhan field peserta dibatasi pada data yang benar-benar diperlukan untuk kontak, operasional, dan keselamatan.

### Payment

| Entitas | Fungsi dan relasi utama |
|---|---|
| PaymentObligation | Kewajiban pembayaran yang terkait dengan Booking atau penawaran yang disetujui |
| PaymentInstruction | Instruksi transfer, rekening tujuan, nominal, dan masa berlaku |
| PaymentSubmission | Klaim pembayaran/bukti yang dikirim pemesan; dapat ditolak atau dikirim ulang |
| PaymentTransaction | Fakta pembayaran yang telah diakui setelah verifikasi atau konfirmasi penyedia |
| PaymentVerification | Keputusan verifikasi oleh aktor berizin beserta alasan dan waktu |
| Refund | Permintaan dan fakta pengembalian dana yang ditelusuri terpisah |

Mengunggah bukti bukan berarti pembayaran sudah diakui. PaymentSubmission tidak boleh disamakan dengan PaymentTransaction. Status kewajiban pembayaran dihitung/dikelola dari fakta transaksi dan refund melalui aturan Payment.

### Operations and Crew

| Entitas | Fungsi dan relasi utama |
|---|---|
| TripExecution | Catatan pelaksanaan untuk Departure yang dijalankan |
| Manifest | Daftar peserta operasional untuk suatu keberangkatan; sumber relasi tetap BookingParticipant |
| OperationalChecklist | Template checklist persiapan/pelaksanaan |
| ChecklistRecord | Hasil checklist pada TripExecution |
| CrewProfile | Profil Guide, Assistant, Porter, dokumenter, atau peran lapangan lain |
| CrewAssignment | Penugasan CrewProfile ke TripExecution/Departure beserta fungsi dan rentang tugas |
| OperationalNote | Catatan kejadian/penyelesaian yang relevan untuk pelaksanaan |

Manifest merupakan tampilan/artefak operasional yang merujuk peserta terdaftar, bukan salinan bebas yang dapat mengubah Booking. CrewAssignment tidak otomatis membuat akun aplikasi.

### Finance

| Entitas | Fungsi dan relasi utama |
|---|---|
| ExpenseCategory | Kategori pengeluaran |
| Expense | Catatan biaya operasional, nominal, tanggal, deskripsi, status, dan lampiran |
| FinanceAdjustment | Penyesuaian pencatatan dengan alasan, aktor, dan referensi |
| ReconciliationRecord | Catatan pencocokan fakta pembayaran dengan kas/bank bila ruang lingkup rekonsiliasi disetujui |

Finance membaca fakta pembayaran melalui kontrak Payment. Pendapatan tidak boleh dibuat ulang sebagai transaksi pembayaran manual kedua. Cakupan kas/bank dan rekonsiliasi rinci masih terbuka; V1 tidak diasumsikan sebagai sistem akuntansi penuh.

### Notification and Audit

| Entitas | Fungsi dan relasi utama |
|---|---|
| OutboxMessage | Pesan kejadian yang ditulis bersama transaksi domain untuk diproses setelah commit |
| NotificationTemplate | Template pesan email atau notifikasi portal |
| NotificationDelivery | Percobaan dan hasil pengiriman ke penerima |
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
  BOOKING ||--|| PRICE_SNAPSHOT : membekukan
  BOOKING ||--o| CAPACITY_ALLOCATION : mengalokasikan
  BOOKING ||--o{ PAYMENT_OBLIGATION : memiliki
  PAYMENT_OBLIGATION ||--o{ PAYMENT_SUBMISSION : menerima
  PAYMENT_OBLIGATION ||--o{ PAYMENT_TRANSACTION : mencatat
  PAYMENT_TRANSACTION ||--o{ REFUND : dapat_dikembalikan
  DEPARTURE ||--o| TRIP_EXECUTION : dilaksanakan
  TRIP_EXECUTION ||--o{ CREW_ASSIGNMENT : menugaskan
  CREW_PROFILE ||--o{ CREW_ASSIGNMENT : menjalankan
```

Diagram menunjukkan relasi konseptual. Kardinalitas tepat, nullable, dan kemungkinan beberapa invoice/obligation untuk satu booking harus mengikuti keputusan DP, pelunasan, serta Private Trip.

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

Hal berikut belum boleh dikunci sebagai aturan final:
1. Kapasitas dihitung per peserta, per rombongan, atau kombinasi.
2. Private Trip memakai harga tetap, kalkulasi dinamis, atau penawaran manual.
3. Satu Booking dapat memiliki satu atau beberapa kewajiban pembayaran (DP/pelunasan).
4. Aturan nominal DP, tenggat, pembayaran terlambat, dan pembatalan.
5. Kebijakan refund penuh/sebagian dan biaya pembatalan.
6. Data peserta wajib, termasuk kebutuhan kontak darurat/kesehatan yang benar-benar relevan.
7. Apakah rekonsiliasi kas/bank masuk V1.
8. Apakah satu produk/booking dapat memiliki beberapa item atau V1 dibatasi satu produk per booking.

## Kriteria penerimaan model

- Setiap entitas mempunyai satu pemilik domain.
- Relasi utama dan batas data pribadi terdokumentasi.
- Snapshot harga tidak bergantung pada master data yang dapat berubah.
- Booking, kapasitas, bukti pembayaran, transaksi pembayaran, dan Finance tidak saling mencampur.
- Data klien tidak memerlukan pemisahan tenant di dalam database karena setiap instalasi memiliki database tersendiri.
- Pertanyaan bisnis terbuka ditandai jelas sebelum dibuat menjadi constraint atau enum final.
