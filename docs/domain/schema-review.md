# Hasil Review Teknis Skema PostgreSQL

> Status: review desain logis historis. Temuan yang diterima telah diturunkan ke Logical Schema, Data Dictionary, DDL Design, dan migration 0001–0002. Gunakan schema-ddl-audit untuk status implementasi/CI terkini; catatan risiko tetap menjadi konteks desain.

## Kesimpulan

Rancangan logis mencakup domain inti Adventure Tour Operator Platform. Review ini mendahului audit integritas lanjutan; invariant lintas baris, transaksi bersamaan, dan relasi referensial kemudian direkonsiliasi pada Lampiran A dokumen [rancangan skema PostgreSQL](postgresql-logical-schema.md) dan diwujudkan pada migration 0001–0002.

## Temuan yang harus ditutup

| Area | Risiko | Ketentuan sebelum DDL |
|---|---|---|
| Booking dan sumber harga | Booking dapat mengacu ke paket dan quotation sekaligus, atau tidak ke keduanya | CHECK tepat satu sumber harga; UNIQUE offer pada Booking |
| Konversi Private Trip Offer | Offer dapat berasal dari produk berbeda dari Booking yang dibuat | Simpan travel_product_id pada Offer; composite FK Offer→Request dan Booking→Offer menjaga product/currency; lock dan konversi atomik; satu offer maksimal satu Booking |
| Jadwal Private Trip Offer | Offer menyimpan proposed schedule, Meeting Point reference/snapshot, dan itinerary snapshot; Departure dibuat/ditetapkan saat acceptance | Acceptance mewajibkan jadwal dan Meeting Point final; tidak ada departure_id pada Offer |
| Capacity Allocation | Counter dan baris alokasi dapat berbeda saat request bersamaan | Conditional update/locking, transaksi atomik, reconciliation test |
| Reschedule | Slot asal dilepas padahal slot tujuan gagal | Alokasikan tujuan dahulu dalam transaksi yang sama |
| Payment stage | FULL dapat bercampur dengan DEPOSIT/BALANCE | Validasi kombinasi tahap dengan lock PaymentObligation dan unique index |
| Payment submission | Satu bukti dapat menghasilkan transaksi lebih dari sekali | Unique payment_submission_id dan verifikasi atomik |
| Refund | Akumulasi refund dapat melebihi pembayaran | Lock transaksi asal dan validasi jumlah refund kumulatif |
| Relasi polimorfik | ID target tidak dijamin ada oleh FK | Ganti relasi inti dengan FK bertipe eksplisit atau nyatakan sebagai referensi non-FK |
| Identitas dan slug | Unique case-sensitive dapat menerima duplikasi beda kapitalisasi | Normalisasi dan unique index konsisten |
| Data pribadi | Informasi peserta/kontak darurat dapat tersebar ke log | Minimasi, pembatasan akses, redaksi, dan retensi |

## Keputusan yang sudah menjadi baseline

Audit khusus Meeting Point, variasi paket, inclusion per paket, dan itinerary variant tersedia pada [audit skema Meeting Point dan variasi paket](./meeting-point-and-package-variation-schema-review.md). Audit khusus pembatalan dan refund tersedia pada [audit skema Cancellation dan Refund](./refund-cancellation-schema-review.md); modelnya kini sudah direkonsiliasi ke logical schema, data dictionary, dan DDL design.

- Satu instalasi klien menggunakan database PostgreSQL sendiri.
- Satu Booking V1 berisi satu produk perjalanan utama, satu Departure, dan nol atau lebih add-on.
- Open Trip mengalokasikan kapasitas per peserta.
- Private Trip menggunakan unit kapasitas terkonfigurasi; mode GROUP dapat mengalokasikan satu unit per booking rombongan.
- Private Trip mendukung paket standar publik dan quotation khusus.
- Satu quotation yang diterima hanya boleh dikonversi menjadi satu Booking.
- Pembayaran V1 adalah FULL 100% atau DEPOSIT_AND_BALANCE dengan satu DP agregat per Booking minimal 50% dan kurang dari 100%, lalu satu pelunasan seluruh sisa; cicilan bertahap tidak didukung. Tidak ada alokasi pembayaran/status per peserta.
- Booking/Participant/Payment Transaction/Departure Reference terpisah; setiap peserta memiliki record dan ID stabil sendiri.
- Pembatalan oleh NUN terpisah dari pembatalan peserta: refund 100% dana diterima atau reschedule tanpa biaya tambahan.
- Departure history, restricted evidence, versioned retention policy, dan Legal Hold memiliki model terpisah.
- Refund policy harus versioned dan snapshot per Booking; angka kebijakan belum final.

## Keputusan teknis yang direkomendasikan

1. Gunakan conditional UPDATE pada baris Departure sebagai mekanisme utama pengambilan kapasitas, bukan pola read-then-write.
2. Pertahankan capacity counter hanya sebagai nilai terdenormalisasi yang diperbarui dalam transaksi yang sama dengan allocation ledger. Siapkan reconciliation query/test.
3. Gunakan lock pada PaymentObligation saat verifikasi pembayaran dan pada PaymentTransaction saat persetujuan/penyelesaian refund.
4. Gunakan unique index untuk mencegah duplikasi offer conversion, active allocation, submission recognition, dan payment stage.
5. Jangan gunakan polymorphic reference untuk relasi inti yang memerlukan integritas FK.
6. Simpan snapshot harga dan kebijakan secara immutable setelah Booking resmi dibuat.

## Hal yang masih terbuka

- Tenggat pembayaran dan penanganan pembayaran kurang/lebih.
- Kebijakan refund/pembatalan peserta dan pelepasan kapasitas setelah cancellation peserta.
- Apakah Private Trip memerlukan temporary capacity hold sebelum offer diterima.
- Detail data peserta yang wajib dan retensi data pribadi.
- Detail rekonsiliasi Finance V1.
- Pilihan final strategi locking setelah uji integrasi PostgreSQL.

## Kriteria lanjut ke DDL

Desain dapat masuk tahap DDL setelah semua invariant pada bagian 14 skema mempunyai definisi constraint/transaction yang konkret, tipe dan nullability seluruh kolom disepakati, serta skenario konkurensi dan idempotensi memiliki test plan. Kebijakan bisnis yang masih terbuka dapat tetap dikonfigurasi; tidak perlu menahan desain teknis yang tidak bergantung pada nilainya.
