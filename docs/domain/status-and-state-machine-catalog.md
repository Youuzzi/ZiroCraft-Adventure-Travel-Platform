# Katalog Status dan State Machine V1

> Status: inventaris hasil penelusuran dokumen domain, 4 Desember 2026. Ini adalah draft rekonsiliasi, **bukan persetujuan final seluruh nilai CHECK**. Nilai literal hanya dicatat sebagai terkonfirmasi jika memang sudah disebut eksplisit dalam spesifikasi. Nilai yang belum disebut tidak boleh ditebak atau langsung dimasukkan ke migration.

## 1. Aturan penggunaan katalog

1. Setiap kolom status/decision/visibility/scan state memiliki satu pemilik domain dan satu state machine atau allowlist yang jelas.
2. Status dari domain berbeda tidak boleh digabung. Booking, PaymentObligation, PaymentSubmission, PaymentTransaction, Refund, Departure, dan TripExecution adalah fakta terpisah.
3. Nilai yang disebut sebagai status konseptual belum otomatis menjadi kode database/API. Konsistensi penamaan, panjang kolom, transisi, dan terminal state harus direview sebelum DDL.
4. PaymentTransaction menyimpan fakta pembayaran yang sudah diakui, bukan lifecycle submission. Karena itu tabel ini tidak memiliki status void/ignored.
5. Perubahan status dilakukan melalui use case domain, menghasilkan history/audit sesuai kebutuhan, dan tidak dilakukan dengan update bebas dari frontend.
6. Status terminal tidak dihidupkan kembali. Koreksi transaksi dilakukan melalui alur koreksi/adjustment yang terpisah dan diaudit.

## 2. Status yang sudah disebut eksplisit dalam spesifikasi

| Aggregate / tabel | Nilai yang sudah disebut | Makna dan batas |
|---|---|---|
| Booking / bookings.status | PENDING_PAYMENT, CONFIRMED, CANCELLED, EXPIRED | PENDING_PAYMENT adalah status awal Booking pada checkout. Pembayaran sah dapat mengonfirmasi Booking sesuai kebijakan. Pembatalan dan expiry adalah transisi terpisah; expiry hanya berlaku bila deadline/aturan memang ada. |
| Alokasi kapasitas / capacity_allocations.status | ACTIVE, RELEASED | ACTIVE menghitung kapasitas. Pelepasan hanya melalui transisi bersyarat ACTIVE → RELEASED; counter berkurang hanya sekali. |
| Peserta / booking_participants.status | ACTIVE, REMOVED | Hanya peserta ACTIVE yang dihitung ke participant_count dan kapasitas. Perubahan peserta harus atomik dengan allocation/counter. |
| Penawaran Private Trip / private_trip_offers.status | SENT, ACCEPTED, SUPERSEDED, EXPIRED | SENT dapat diterima bila masih berlaku. ACCEPTED hanya satu revisi per request dan dikonversi ke Booking secara atomik. Revisi lama yang tak lagi dapat diterima menjadi SUPERSEDED atau EXPIRED sesuai alasan. |
| Refund / refunds.status | REQUESTED, APPROVED, REJECTED, PROCESSING, COMPLETED, FAILED, CANCELLED | Lifecycle yang disebut spesifikasi. COMPLETED hanya setelah payout benar-benar dilakukan dan referensi/bukti dicatat. Akumulasi komitmen refund dibatasi terhadap pembayaran bersih dan transaksi sumber. |

**Catatan:** daftar di atas adalah nilai yang ditemukan eksplisit pada dokumen saat ini. Sebelum migration, perlu dipastikan apakah ada state tambahan yang benar-benar dibutuhkan dan apakah semua state di atas memiliki transisi yang sah.

## 3. State machine konseptual yang perlu dipisahkan dari status tabel

### 3.1 Payment stage dan payment plan

Ini adalah jenis tahap/rencana, bukan status:
- payment_plan: FULL atau DEPOSIT_AND_BALANCE.
- payment_stage: FULL, atau DEPOSIT lalu BALANCE.
- FULL eksklusif dari DEPOSIT/BALANCE. Tidak ada cicilan tambahan.
- PaymentTransaction hanya menyimpan tahap yang sudah diakui dan paling banyak satu transaksi per obligation/stage.

### 3.2 Keputusan verifikasi pembayaran

payment_verifications.decision merepresentasikan keputusan atas satu submission. Dokumen menyebut keputusan diterima atau ditolak, tetapi kode literal final belum ditetapkan. Jangan menyamakan decision ini dengan payment_submissions.status.

### 3.3 Status kewajiban pembayaran

payment_obligations.status merupakan hasil turunan dari amount_due, PaymentTransaction yang diakui, dan refund yang selesai. Daftar kode status final belum ditetapkan. Definisi harus konsisten untuk:
- belum ada pembayaran yang diakui;
- DP telah diakui tetapi saldo masih ada;
- seluruh kewajiban telah dibayar;
- refund selesai yang mengubah net paid;
- pembayaran terlambat/kurang/lebih yang sedang direview.

Jangan mengarang kode status atau menyimpan agregat yang dapat berbeda dari sumber transaksi tanpa strategi rekonsiliasi.

## 4. Inventaris kolom yang memerlukan allowlist final

| Domain | Tabel/kolom | Yang diketahui sekarang | Yang masih harus ditetapkan |
|---|---|---|---|
| Identity | users.status | Akun staf memiliki status akun | Kode status, transisi aktivasi/suspend/disable, efek terhadap sesi dan MFA |
| CMS | pages.status | Konten halaman memiliki status | Draft/review/publish/archive atau alur lain; siapa yang boleh transisi |
| CMS | articles.status | Artikel memiliki status | State dan transisi editorial; jangan otomatis menyamakan dengan pages tanpa keputusan |
| CMS | gallery_albums.status | Album galeri memiliki status | State publikasi/arsip |
| Media | media_assets.visibility | Ada pembeda visibilitas media; bukti pembayaran bersifat privat | Nilai allowlist dan aturan akses publik/private |
| Media | media_assets.scan_status | Ada proses pemindaian keamanan file | State scan, kegagalan, karantina, dan kapan file boleh diakses |
| Catalog | destinations.status | Destinasi dapat memiliki status | Nilai dan aturan publikasi/arsip |
| Catalog | experience_categories.status | Kategori pengalaman dapat memiliki status | Nilai dan aturan aktif/nonaktif |
| Catalog | travel_products.status | Produk harus berada pada status yang dapat dipesan untuk checkout | State draft/publish/active/inactive dan transisi; pisahkan status katalog dari kelayakan booking |
| Scheduling | departures.status | Departure divalidasi aktif dan dapat/tidak dapat menerima booking | State perencanaan, pembukaan, penutupan, pembatalan, selesai; bedakan status operasional dan booking window |
| Private Trip | private_trip_requests.status | Request belum menjadi Booking dan belum mengunci kapasitas | Lifecycle request: diterima, ditinjau, perlu informasi, ditolak/ditutup, atau state lain yang disetujui |
| Pricing | price_packages.is_active | Boolean aktif/nonaktif | Bukan status enum; definisikan efek terhadap booking baru dan Booking historis |
| Pricing | meeting_points.is_active, add_ons.is_active, product_add_ons.is_available | Boolean ketersediaan | Bukan status enum; definisikan efek terhadap transaksi baru, tanpa mengubah snapshot historis |
| Payment | payment_obligations.status | Status turunan dari transaksi yang diakui dan refund selesai | Kode status final dan aturan derivasi |
| Payment | payment_instructions.status | Instruksi punya lifecycle dan valid_until | Kode status, expiry, pembatalan, serta relasi dengan tahap pembayaran |
| Payment | payment_submissions.status | Submission menunggu keputusan; submission ditolak tetap menjadi riwayat; submission baru digunakan untuk retry | Kode status persis, state sebelum/sesudah review, dan aturan duplikasi |
| Payment | payment_verifications.decision | Keputusan append-only; semantik diterima/ditolak | Kode literal final dan apakah keputusan selain accept/reject diperlukan |
| Refund policy | refund_policies.status | Policy berversi; hanya policy resmi yang disetujui boleh diaktifkan | State draft/review/active/retired atau nilai yang disetujui, serta aturan aktivasi |
| Finance | expenses.status | Pengeluaran dicatat sebagai fakta finance | Apakah perlu draft/submitted/approved/paid/void atau cukup satu status minimal; approval flow harus diputuskan |
| Operations | trip_executions.status | Eksekusi terkait satu Departure | State planned/ready/in-progress/completed/cancelled atau state lain berdasarkan alur operasi yang disetujui |
| Operations | checklist_records.status | Catatan checklist per item | State belum dikerjakan/selesai/tidak berlaku dan bukti/aktor/waktu yang diwajibkan |
| Crew | crew_profiles.status | Profil kru bukan akun login | Kode ketersediaan/aktif/nonaktif; jangan samakan dengan status user login |
| Messaging | outbox_messages.status | Worker memakai lease, retry, processed, dan dead-letter | Kode status database final dan transisi claim/reclaim/retry/final |
| Messaging | notification_deliveries.status | Satu delivery per pesan/penerima/kanal | Kode status delivery dan aturan terminal |
| Messaging | notification_delivery_attempts.status | Setiap percobaan dicatat append-only | Kode hasil attempt, termasuk retryable/permanent failure bila dibutuhkan |

## 5. Transisi yang sudah memiliki invariant eksplisit

| Proses | Transisi/aturan yang telah ditulis | Perlindungan wajib |
|---|---|---|
| Booking awal | Dibuat sebagai PENDING_PAYMENT | Satu transaksi dengan participant, snapshot, obligation, allocation, history, audit, outbox |
| Konfirmasi Booking | Dapat menjadi CONFIRMED setelah pembayaran sah sesuai kebijakan | Verifikasi dan pengakuan pembayaran atomik; jangan konfirmasi dari submission saja |
| Pembatalan Booking | Menjadi CANCELLED jika aktor, waktu, dan policy mengizinkan | Lepas allocation secara idempoten; refund proses terpisah |
| Expiry Booking | Menjadi EXPIRED hanya jika deadline/status memenuhi aturan | Worker paralel aman; lepas allocation hanya jika ACTIVE |
| Capacity allocation | ACTIVE → RELEASED | Conditional update; counter berubah hanya saat transisi benar-benar terjadi |
| Private Trip Offer | SENT → ACCEPTED | Offer lock, validasi expiry/ownership, create Booking dan allocation atomik |
| Private Trip revision | Revisi lama → SUPERSEDED atau EXPIRED | Revisi diterima tidak diedit; satu ACCEPTED per request |
| Refund | REQUESTED → APPROVED/REJECTED → PROCESSING → COMPLETED atau FAILED/CANCELLED | Lock obligation dan transaksi sumber; ceiling refund; payout reference saat selesai |
| Outbox | Tersedia → diklaim/lease → diproses atau dead-letter | SKIP LOCKED, lease expiry/reclaim, retry terbatas, efek eksternal idempoten |

Tabel ini bukan pengganti state machine diagram per aggregate. Sebelum implementasi, setiap transition perlu mendefinisikan aktor, precondition, side effect, history/audit, dan idempotency.

## 6. Aturan DDL untuk status

- Semua status string memakai panjang yang telah ditentukan data dictionary dan CHECK allowlist yang berasal dari katalog final.
- Jangan menambah nilai status hanya karena dibutuhkan UI; tentukan dahulu makna domain dan transisinya.
- Hindari status yang sebenarnya bisa diturunkan dari fakta lain, kecuali diperlukan untuk query/performa dan memiliki rekonsiliasi.
- Boolean is_active, is_available, is_published tidak otomatis diubah menjadi status enum.
- Status publikasi konten, status akun staf, status Departure, dan status Booking harus tetap independen.
- Tabel append-only seperti history, verification decision, PaymentTransaction, audit, dan delivery attempt tidak boleh diedit untuk memundurkan lifecycle.
- CHECK database memvalidasi nilai, sedangkan state machine aplikasi memvalidasi transisi. Keduanya diperlukan.

## 7. Gerbang review berikutnya

- [x] Inventaris kolom status/decision/visibility/scan state ditelusuri dari data dictionary.
- [x] Nilai status yang eksplisit pada spesifikasi dicatat tanpa menambah state baru.
- [ ] Pemilik domain menyetujui state machine untuk setiap baris pada Bagian 4.
- [ ] Semua transisi memiliki aktor, precondition, side effect, dan aturan idempotensi.
- [ ] Status turunan PaymentObligation dan lifecycle payment submission/instruction disepakati.
- [ ] State operasional Departure, TripExecution, checklist, dan crew disepakati.
- [ ] Allowlist final direkonsiliasi ke data dictionary, DDL design, API contract, dan test matrix.

Sampai gerbang tersebut selesai, DDL boleh direview secara struktural tetapi CHECK status final tidak boleh dibuat berdasarkan asumsi.
