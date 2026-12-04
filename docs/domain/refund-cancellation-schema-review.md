# Audit Skema Cancellation dan Refund

> Status: audit desain terhadap `main`, 4 Desember 2026. Ini adalah hasil audit dan rekomendasi perubahan model. Belum mengubah DDL, belum membuat migration, dan belum menetapkan kebijakan bisnis NUN ADVENTURE.

## 1. Ringkasan hasil

Model direkonsiliasi untuk memisahkan cancellation request, refund decision/obligation, payout sukses, dan payout attempt. Nilai kebijakan refund, perlakuan DP, bukti payout, dan pelepasan kapasitas tetap merupakan keputusan owner.

Temuan utama:

1. `booking_refund_policy_snapshots` sudah menyediakan fondasi snapshot kebijakan per Booking. Snapshot harus menyimpan versi dan aturan yang benar-benar disetujui; tidak boleh mengaktifkan angka contoh.
2. `booking_status_history` mencatat transisi status Booking, tetapi tidak menggantikan record proses permintaan pembatalan, pihak yang mengajukan, alasan, keputusan review, dan snapshot keputusan.
3. `refunds` sebelumnya menggabungkan permintaan, persetujuan, dan payout. Model terbaru memisahkan keputusan refund, payout aktual, dan histori attempt.
4. Refund terhubung ke `payment_obligations` dan `payment_transactions`, tetapi belum memiliki relasi eksplisit ke proses pembatalan yang melatarbelakanginya.
5. Aturan kapasitas sudah dipisahkan secara konseptual: DP hangus tidak menentukan apakah `capacity_allocations` tetap ACTIVE atau dilepas. Keputusan pelepasan tetap terbuka.
6. State machine Refund sudah memiliki alur utama, tetapi detail penolakan, alasan keputusan, payout gagal, percobaan ulang, dan payout sebagian belum cukup terdefinisi.
7. Belum ada kebijakan owner yang terkonfirmasi untuk nominal/tenggat refund, pembatalan oleh operator, force majeure/cuaca/keselamatan, penggantian peserta, maupun slot setelah pembatalan. Tidak ada nilai yang boleh di-hardcode.

## 2. Model yang sudah tersedia

| Area | Struktur saat ini | Penilaian |
|---|---|---|
| Booking | `bookings.status`, `cancelled_at`, `booking_status_history` | Cukup untuk status dan histori transisi, belum cukup untuk workflow cancellation request/review |
| Policy | `refund_policies`, `refund_policy_rules` | Fondasi versi dan aturan tersedia; finalisasi isi dan aktivasi menunggu owner |
| Snapshot | `booking_refund_policy_snapshots` | Sudah tepat sebagai snapshot per Booking; perlu memastikan snapshot mencakup konteks persetujuan dan aturan efektif |
| Payment | `payment_obligations`, `payment_submissions`, `payment_verifications`, `payment_transactions` | Pemisahan klaim pembayaran dan uang yang diakui sudah benar |
| Refund | `refunds`, `refund_payouts`, `refund_payout_attempts` | Kewajiban/keputusan terpisah dari payout sukses dan percobaan transfer |
| Capacity | `capacity_allocations` | Sudah mendukung ACTIVE/RELEASED dan pelepasan idempoten; pemicu bisnis pembatalan masih perlu keputusan |

## 3. Gap matrix

| Kebutuhan | Kondisi saat ini | Gap / risiko |
|---|---|---|
| Siapa yang meminta pembatalan | Booking history punya actor, tetapi bukan request record | Tidak ada satu record yang menyatukan pihak pemohon, alasan, dan waktu permintaan |
| Kategori pembatalan | Disebut di transaction specification | Belum ada field terstruktur yang konsisten pada model persisten |
| Review/keputusan pembatalan | Booking status history mencatat transisi akhir | Tidak jelas siapa reviewer, kapan diputuskan, alasan keputusan, atau apakah request ditolak |
| Snapshot dasar keputusan | Snapshot refund policy tersedia | Perlu mengikat versi policy dan hasil penilaian pada cancellation case, bukan hanya mengandalkan master policy saat ini |
| Refund akibat pembatalan | Refund terhubung ke kewajiban dan transaksi | Belum ada relasi eksplisit ke cancellation case |
| Pihak pemohon refund | Belum ada field khusus | Tidak dapat membedakan permintaan customer, staff/operator, atau sistem secara eksplisit |
| Keputusan refund | `approved_by_user_id` tersedia | Alasan keputusan, waktu review, dan actor penolakan belum jelas |
| Payout aktual | `payout_reference` dan `completed_at` berada di `refunds` | Payout tidak menjadi record finansial terpisah; histori lebih dari satu payout tidak dapat dicatat |
| Payout gagal/ulang | State Refund menyebut FAILED | Tidak ada catatan percobaan payout dan kegagalannya yang terstruktur |
| Payout sebagian | Tidak ditentukan | Skema belum menyatakan apakah satu Refund boleh dibayar dalam beberapa transfer |
| Batas total refund | Sudah ditentukan pada review integritas | Harus mengunci sumber pembayaran dan menghitung seluruh refund yang sudah dibayar serta yang masih menjadi komitmen |
| Pelepasan kapasitas | Dipisahkan dari DP/refund | Kebijakan kapan slot dilepas masih terbuka dan tidak boleh disimpulkan dari status uang |

## 4. Rekomendasi pemisahan model

Rekomendasi desain adalah memisahkan tiga fakta berikut. Ini adalah rekomendasi teknis, bukan penetapan kebijakan bisnis.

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

## 6. Keputusan bisnis yang tetap ditunda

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

Interpretasi H-7/H-3 yang pernah dibahas tidak diperlakukan sebagai policy final sampai owner mengonfirmasi secara tertulis.

## 7. Rencana rekonsiliasi dokumen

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

Belum membuat migration SQL atau Prisma schema. Setelah semua relasi, constraint, lifecycle, lock order, dan keputusan yang memengaruhi DDL direkonsiliasi, barulah migration dapat dibuat dan diuji terhadap PostgreSQL nyata.

## 8. Kesimpulan audit

Fondasi policy snapshot dan batas refund terhadap uang masuk sudah benar secara arah. Gap utama bukan angka policy, melainkan belum adanya pemisahan record cancellation case, refund obligation/decision, dan payout aktual. Rekomendasi adalah memperbaiki model konseptual tersebut sebelum migration pertama, sambil tetap menunda angka dan keputusan bisnis yang menunggu owner.
