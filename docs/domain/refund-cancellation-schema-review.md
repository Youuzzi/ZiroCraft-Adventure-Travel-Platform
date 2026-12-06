> **Status: Historical review.** Rekomendasi awal dalam dokumen ini telah direkonsiliasi. Jangan gunakan dokumen ini sebagai kontrak schema aktif; rujuk [Logical Schema](./postgresql-logical-schema.md), [Data Dictionary](./postgresql-data-dictionary.md), [DDL Design](./postgresql-ddl-design.md), dan [Schema Integrity Review](./schema-integrity-review.md).

# Audit Skema Cancellation dan Refund

> Status: review desain historis, 4 Desember 2026. Struktur cancellation/refund telah direkonsiliasi dan diwujudkan pada migration 0001–0002. Kebijakan pembatalan/refund oleh peserta yang belum disepakati tetap merupakan policy NUN, bukan blocker fondasi database.

## 1. Ringkasan hasil

Model direkonsiliasi untuk memisahkan cancellation request, refund decision/obligation, payout sukses, dan payout attempt. Nilai kebijakan refund, perlakuan DP, bukti payout, dan pelepasan kapasitas tetap merupakan keputusan owner.

Temuan utama:

1. `booking_refund_policy_snapshots` sudah menyediakan fondasi snapshot kebijakan per Booking. Snapshot harus menyimpan versi dan aturan yang benar-benar disetujui; tidak boleh mengaktifkan angka contoh.
2. `booking_status_history` mencatat transisi status Booking, tetapi tidak menggantikan record proses permintaan pembatalan, pihak yang mengajukan, alasan, keputusan review, dan snapshot keputusan.
3. `refunds` sebelumnya menggabungkan permintaan, persetujuan, dan payout. Model terbaru memisahkan keputusan refund, payout aktual, dan histori attempt.
4. Refund kini memiliki relasi nullable ke `booking_cancellation_requests` dan composite FK memastikan request, Booking, PaymentObligation, PaymentTransaction, dan currency cocok.
5. Aturan kapasitas sudah dipisahkan secara konseptual: DP hangus tidak menentukan apakah `capacity_allocations` tetap ACTIVE atau dilepas. Keputusan pelepasan tetap terbuka.
6. Struktur status Refund, payout aktual, dan payout attempt sudah dipisahkan. Allowlist final dan kebijakan payout sebagian masih perlu persetujuan owner.
7. Belum ada kebijakan owner yang terkonfirmasi untuk nominal/tenggat refund, pembatalan oleh operator, force majeure/cuaca/keselamatan, penggantian peserta, maupun slot setelah pembatalan. Tidak ada nilai yang boleh di-hardcode.

## 2. Model yang sudah tersedia

| Area | Struktur saat ini | Penilaian |
|---|---|---|
| Booking | `bookings.status`, `cancelled_at`, `booking_status_history`, `booking_cancellation_requests` | Status/history dan workflow request/review tercakup; status transisi final masih menunggu lifecycle review |
| Policy | `refund_policies`, `refund_policy_rules` | Fondasi versi dan aturan tersedia; finalisasi isi dan aktivasi menunggu owner |
| Snapshot | `booking_refund_policy_snapshots`, `booking_cancellation_requests.policy_evaluation_snapshot` | Snapshot policy saat booking dan konteks evaluasi saat cancellation dipisahkan |
| Payment | `payment_obligations`, `payment_submissions`, `payment_verifications`, `payment_transactions` | Pemisahan klaim pembayaran dan uang yang diakui sudah benar |
| Refund | `refunds`, `refund_payouts`, `refund_payout_attempts` | Kewajiban/keputusan terpisah dari payout sukses dan percobaan transfer |
| Capacity | `capacity_allocations` | Sudah mendukung ACTIVE/RELEASED dan pelepasan idempoten; pemicu bisnis pembatalan masih perlu keputusan |

## 3. Gap matrix

| Kebutuhan | Kondisi saat ini | Gap / risiko |
|---|---|---|
| Siapa yang meminta pembatalan | `booking_cancellation_requests.requested_by_type`, `requested_by_user_id`, `requested_at` | Terstruktur; taksonomi actor final masih perlu owner review |
| Kategori pembatalan | Disebut di transaction specification | Belum ada field terstruktur yang konsisten pada model persisten |
| Review/keputusan pembatalan | `booking_cancellation_requests.reviewed_by_user_id`, `reviewed_at`, `decision_reason`, `status` | Tercakup; allowlist status dan kewenangan reviewer masih perlu finalisasi |
| Snapshot dasar keputusan | `policy_evaluation_snapshot` pada cancellation request | Konteks aturan dan hasil evaluasi dibekukan pada request/keputusan |
| Refund akibat pembatalan | `refunds.cancellation_request_id` nullable | Terhubung langsung; nullable untuk refund yang bukan akibat cancellation |
| Pihak pemohon refund | Belum ada field khusus | Tidak dapat membedakan permintaan customer, staff/operator, atau sistem secara eksplisit |
| Keputusan refund | `refunds.decided_by_user_id`, `decided_at`, `decision_reason`, `status` | Keputusan/penolakan dan alasan dapat diaudit |
| Payout aktual | `refund_payouts` | Fakta transfer sukses terpisah dan immutable; dapat mencatat urutan payout |
| Payout gagal/ulang | `refund_payout_attempts` | Setiap attempt dan kegagalan/retry tercatat tanpa dianggap sebagai uang keluar |
| Payout sebagian | `refund_payouts` mendukung beberapa payout per Refund | Struktur siap; penggunaan sebagian tetap menunggu kebijakan owner |
| Batas total refund | Sudah ditentukan pada review integritas | Harus mengunci sumber pembayaran dan menghitung seluruh refund yang sudah dibayar serta yang masih menjadi komitmen |
| Pelepasan kapasitas | Dipisahkan dari DP/refund | Kebijakan kapan slot dilepas masih terbuka dan tidak boleh disimpulkan dari status uang |

## 4. Model canonical yang direkonsiliasi

Model memisahkan cancellation request, refund obligation/decision, payout sukses, dan payout attempt. Ini adalah baseline struktur teknis, bukan penetapan kebijakan bisnis.

### 4.1 Cancellation request/case

Gunakan aggregate persisten `booking_cancellation_requests` untuk setiap pengajuan pembatalan.

Record ini perlu dapat menjelaskan:

- Booking yang diminta untuk dibatalkan;
- pihak pengaju: CUSTOMER, OPERATOR/STAFF, SYSTEM, atau SAFETY/EMERGENCY sesuai taksonomi final;
- actor user bila tersedia;
- kategori/alasan dan keterangan;
- waktu pengajuan;
- status review dan keputusan;
- reviewer, waktu review, dan alasan keputusan;
- snapshot policy/kondisi yang digunakan saat keputusan dibuat.

Satu Booking dapat memiliki lebih dari satu pengajuan historis jika pengajuan sebelumnya ditolak atau ditarik. Database harus mencegah lebih dari satu pengajuan yang masih menunggu review untuk Booking yang sama. Pembatalan Booking hanya terjadi melalui transisi domain yang disetujui; membuat request tidak otomatis membatalkan Booking.

### 4.2 Refund decision/obligation

Pertahankan `refunds` sebagai record kewajiban pengembalian dana, bukan sebagai bukti transfer.

Refund perlu memiliki:

- relasi ke PaymentObligation dan PaymentTransaction sumber;
- relasi nullable ke cancellation request bila refund berasal dari pembatalan;
- jenis/pihak pemohon dan waktu permintaan;
- requested amount dan approved amount;
- status keputusan/pemrosesan;
- reviewer, waktu keputusan, dan alasan keputusan;
- currency yang konsisten dengan sumber pembayaran.

Refund dapat juga berasal dari penyesuaian/reschedule yang sah, sehingga relasi ke cancellation request sebaiknya nullable. Jangan membuat refund tanpa sumber uang yang dapat ditelusuri.

### 4.3 Payout sebagai fakta terpisah

Pisahkan fakta payout sukses pada `refund_payouts` dan histori percobaan transfer pada `refund_payout_attempts`:

- refund induk;
- jumlah dan currency;
- reference transfer;
- media bukti payout privat bila diwajibkan;
- waktu payout aktual;
- actor yang mencatat payout;
- nomor urut payout untuk satu Refund.

Setiap `refund_payout_attempts` menyimpan nomor percobaan, nominal yang dicoba, status, waktu, referensi eksternal, dan alasan gagal. Attempt SUCCESS wajib menunjuk satu `refund_payouts`; attempt FAILED tidak boleh membuat record payout sukses.

Record payout hanya dibuat ketika uang benar-benar keluar. Persetujuan refund tidak sama dengan payout. Refund baru berstatus PAID ketika agregat payout sukses memenuhi approved_amount. Beberapa payout didukung secara struktural, tetapi penggunaan payout sebagian harus tetap dinonaktifkan sampai kebijakan NUN mengizinkannya. Percobaan gagal dicatat di `refund_payout_attempts` dan tidak menambah total payout.

### 4.4 Capacity allocation tetap independen

Alur cancellation dapat memicu pelepasan kapasitas dalam transaksi yang sama setelah keputusan pembatalan diterima, tetapi keputusan kapan pelepasan terjadi harus berasal dari kebijakan operasional yang disetujui.

Invariant yang wajib dipertahankan:

- DP hangus tidak otomatis mempertahankan slot.
- Refund belum dibayar tidak otomatis menahan slot.
- Refund selesai tidak menjadi syarat untuk melepas slot.
- Pelepasan allocation harus idempoten dan counter Departure berubah hanya jika transisi ACTIVE → RELEASED benar-benar terjadi.

## 5. Invariant keuangan yang wajib dipertahankan

1. Setiap Refund menunjuk PaymentObligation dan PaymentTransaction yang benar-benar terkait.
2. Currency Refund harus sama dengan currency sumber.
3. `approved_amount` tidak boleh melebihi `requested_amount`.
4. Total payout sukses untuk satu Refund tidak boleh melebihi `approved_amount`.
5. Total refund yang telah dibayar ditambah refund yang sudah disetujui/berkomitmen tidak boleh melebihi pembayaran bersih yang diterima pada PaymentObligation.
6. Total refund terhadap satu PaymentTransaction tidak boleh melebihi nilai transaksi tersebut.
7. Persetujuan dua refund yang berjalan bersamaan harus diserialisasi dengan lock sumber yang konsisten.
8. Refund REJECTED/CANCELLED tidak boleh dihitung sebagai komitmen payout.
9. Booking CANCELLED tidak otomatis berarti Refund COMPLETED.
10. Koreksi payout atau kesalahan pencatatan harus menghasilkan jejak audit/reversal, bukan menghapus fakta historis.

## 6. Pengamanan lintas-record yang wajib pada implementasi

- Refund ceiling diperiksa dalam transaksi dengan lock PaymentObligation lalu PaymentTransaction dalam urutan konsisten. Hitung pembayaran bersih, payout sukses, dan refund yang telah disetujui/berkomitmen sebelum keputusan commit.
- Payout attempt gagal tidak menambah total payout; hanya `refund_payouts` merupakan fakta uang keluar. Payout sebagian tetap tidak aktif sampai owner menyetujuinya.
- V1 mengakui satu PaymentTransaction per tahap FULL/DEPOSIT/BALANCE. Nominal transfer kurang/lebih dari kewajiban tahap masuk exception/review dan tidak boleh otomatis mengubah PaymentObligation menjadi PAID.
- Booking dan PriceSnapshot harus memiliki currency serta grand_total identik; sumber harga package/offer harus cocok dengan produk dan currency Booking.

## 7. Keputusan bisnis yang tetap ditunda

Hal-hal berikut tidak boleh ditentukan oleh desain teknis:

- jendela waktu dan persentase refund;
- perlakuan DP pada setiap jendela;
- biaya administrasi/potongan;
- pembatalan oleh operator;
- cuaca ekstrem, penutupan jalur, dan kondisi keselamatan;
- penggantian nama/peserta;
- reschedule dan perlakuan selisih harga;
- apakah payout boleh dicicil/sebagian atau harus satu transfer;
- apakah checkout boleh berlangsung sebelum policy resmi tersedia dan disetujui;
- kapan capacity allocation dilepas untuk setiap jenis pembatalan.

Deadline pelunasan H-3 sebelum keberangkatan telah dikonfirmasi dan berlaku untuk payment balance; ini bukan refund SLA. Target refund tujuh hari dan titik mulai perhitungannya tetap PENDING NUN.

## 8. Rencana rekonsiliasi dokumen

Setelah model disetujui secara teknis, perubahan harus diselaraskan pada:

1. `postgresql-logical-schema.md`;
2. `postgresql-data-dictionary.md`;
3. `postgresql-ddl-design.md`;
4. `domain-model-and-data-ownership.md`;
5. `transaction-specifications.md`;
6. `schema-integrity-review.md`;
7. `status-lifecycle-catalog.md`;
8. `ddl-readiness-and-open-decisions.md`;
9. API contract dan workflow bila kontrak endpoint sudah ditulis.

Catatan implementasi: Prisma Schema dan migration 0001–0002 kini tersedia dan lulus clean deploy pada PostgreSQL 18.7 CI. Gunakan dokumen ini sebagai riwayat keputusan; kontrak aktif berada pada Logical Schema, Data Dictionary, DDL Design, dan audit lifecycle terbaru.

## 9. Kesimpulan audit

Fondasi pemisahan cancellation case, refund obligation/decision, payout aktual, dan payment facts sudah tercermin pada schema. Gap yang tersisa adalah enforcement lintas-record melalui lock kanonis dan pengujian concurrency, serta keputusan bisnis yang memang milik NUN. Audit ini tidak mengaktifkan angka contoh atau kebijakan payout.


## 10. Keputusan klien yang telah dikonfirmasi dan open policy

**CONFIRMED:** Jika NUN membatalkan trip, pelanggan memilih refund 100% dari dana yang telah diterima tanpa potongan atau reschedule ke tanggal lain tanpa biaya tambahan. Refund tetap dicatat melalui Admin Dashboard dan payout aktual harus memiliki reference serta bukti.

**PENDING NUN:** pembatalan peserta, perlakuan DP, refund window/amount, force majeure pada pembatalan peserta, participant substitution, capacity release timing, refund SLA, dan aktivasi partial/multiple payout. Model multi-payout yang tersedia tidak berarti fitur tersebut aktif. Rekomendasi V1 adalah satu payout sukses per Refund.

**Checkout gate:** rekomendasi engineering adalah paid public checkout production memerlukan refund policy resmi yang published, displayed, accepted, dan snapshot tersimpan pada Booking. Keputusan final go-live masih pending.

Payment deadline H-3 adalah pelunasan trip, bukan H-3 refund rule. Lihat [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md).
