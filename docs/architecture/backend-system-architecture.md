# Arsitektur Sistem Backend

> Status: Rancangan arsitektur konseptual. Batas modul final mengikuti pemodelan domain dan validasi implementasi. PostgreSQL telah ditetapkan sebagai basis data relasional proyek.

## Gaya arsitektur

Gunakan modular monolith sebagai bentuk awal. Seluruh domain berjalan dalam satu aplikasi backend dan satu proses deployment per klien, tetapi memiliki batas modul, kepemilikan data, aturan dependensi, dan kontrak internal yang jelas.

Microservices tidak menjadi target awal. Pemisahan layanan hanya dapat dipertimbangkan ketika ada kebutuhan nyata pada skala, isolasi operasional, kepemilikan tim, atau karakteristik beban yang tidak dapat ditangani modular monolith.

## Prinsip batas modul

- Setiap modul memiliki satu tanggung jawab domain yang jelas.
- Modul memiliki data dan aturan bisnis yang menjadi tanggung jawabnya.
- Modul lain tidak boleh mengubah tabel milik modul tersebut secara langsung.
- Komunikasi antarmodul dilakukan melalui public application interface atau domain event internal yang terdokumentasi.
- Hindari circular dependency.
- Controller menangani transport HTTP; aturan bisnis berada pada application/domain layer.
- Integrasi eksternal ditempatkan di adapter/integration layer, bukan tersebar dalam domain.
- Operasi lintas domain harus memiliki batas transaksi dan strategi konsistensi yang eksplisit.

## Domain kandidat

| Domain | Tanggung jawab |
|---|---|
| Identity and Access | Akun staf, autentikasi, sesi, role, permission, MFA |
| CMS and Media | Halaman, artikel, navigasi, FAQ, media, publikasi |
| Destination Catalog | Destinasi, kategori, produk perjalanan, atribut pengalaman |
| Pricing | Paket, meeting point, add-on, kalkulasi, snapshot harga |
| Scheduling | Keberangkatan, ketersediaan, kapasitas, alokasi |
| Booking | Pemesan, peserta, permintaan Private Trip, pemesanan resmi |
| Payment | Tagihan, instruksi, bukti, verifikasi, refund |
| Operations | Manifest, checklist, pelaksanaan, penugasan perjalanan |
| Crew | Profil kru dan relasi penugasan |
| Finance | Biaya, kas/bank bila disepakati, rekonsiliasi, laporan |
| Notification | Template dan pengiriman notifikasi |
| Audit | Catatan tindakan sensitif dan perubahan penting |

Daftar ini adalah batas tanggung jawab awal, bukan kewajiban membuat satu package untuk setiap baris. Domain yang sangat terkait dapat tetap berada dalam satu modul selama kepemilikan dan kontraknya jelas.

## Aturan lintas domain

- Open Trip/Private Trip merupakan model partisipasi; Camping/Tektok merupakan klasifikasi pengalaman.
- Harga memiliki aturan dan snapshot sendiri.
- Scheduling menjadi pemilik kapasitas keberangkatan.
- Booking meminta alokasi kapasitas melalui operasi resmi Scheduling.
- Payment menjadi pemilik status dan fakta pembayaran.
- Booking tidak mengubah status pembayaran secara langsung.
- Finance mengonsumsi fakta pembayaran dan mencatat transaksi keuangan; Finance tidak mengambil alih status Booking atau Payment.
- Crew profile publik, kru yang ditugaskan, dan akun staf merupakan konsep berbeda.
- Identity and Access menyediakan keputusan autentikasi/otorisasi, bukan aturan bisnis domain.

## Struktur kode konseptual

Struktur final menunggu keputusan workspace dan tooling. Bentuk logis yang diharapkan:

```text
apps/
  api/
packages/
  configuration/
  contracts/
  database/
  shared-kernel/
  testing/
```

Modul domain sebaiknya berada di dalam aplikasi API pada awal pengembangan. Package bersama hanya dibuat ketika ada kebutuhan penggunaan ulang yang nyata; jangan membuat package untuk setiap utilitas kecil.

## Alur request

1. HTTP adapter menerima request dan menerapkan parsing/validasi transport.
2. Authentication mengidentifikasi aktor jika endpoint membutuhkan sesi.
3. Authorization memeriksa permission dan konteks sumber daya.
4. Application use case menjalankan orkestrasi.
5. Domain menerapkan invariant dan aturan bisnis.
6. Repository atau adapter menyimpan perubahan dengan transaksi yang sesuai.
7. Domain event/outbox mencatat pekerjaan lanjutan yang harus diproses setelah commit.
8. Response dipetakan ke kontrak API yang stabil.

## Integritas dan konsistensi

- Gunakan transaksi basis data untuk perubahan yang harus berhasil atau gagal bersama.
- Alokasi kapasitas harus aman terhadap request bersamaan.
- Operasi pembayaran dan webhook harus idempoten.
- Efek eksternal seperti email tidak boleh dijalankan sebelum transaksi utama berhasil commit.
- Gunakan outbox atau pola setara ketika pengiriman event setelah commit tidak boleh hilang.
- Perubahan status harus mengikuti transisi yang sah dan tercatat.
- Hindari mengandalkan validasi frontend untuk menjaga invariant.

## Hal yang belum ditetapkan

- Batas modul final dan model dependensi.
- Apakah shared kernel diperlukan atau cukup tipe kontrak.
- Strategi event internal dan outbox.
- Batas transaksi Booking, Scheduling, Pricing, dan Payment.
- Strategi penyimpanan media.
- Strategi job/queue dan scheduler.
