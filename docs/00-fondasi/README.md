# Stage 0 — Fondasi Produk dan Arsitektur

Folder ini berisi dokumen fondasi sebelum keputusan teknologi, desain data, keamanan, dan implementasi backend dimulai.

## Urutan dokumen

| Urutan | Dokumen | Tujuan |
|---|---|---|
| 01 | [Visi Produk dan Kebutuhan](./01_VISI_PRODUK_DAN_KEBUTUHAN.md) | Tujuan produk, aktor, prinsip Core, batas arsitektur |
| 02 | [Cakupan V1 dan Matriks Fitur](./02_CAKUPAN_V1_DAN_MATRIKS_FITUR.md) | Fitur V1, batas, prioritas, dan keputusan terbuka |
| 03 | [Spesifikasi Alur Bisnis](./03_SPESIFIKASI_ALUR_BISNIS.md) | Alur publik, pemesanan, pembayaran, operasional, Finance |
| 04 | [Kebutuhan API dan Integrasi](./04_KEBUTUHAN_API_DAN_INTEGRASI.md) | Kontrak kebutuhan backend untuk frontend dan layanan terkait |
| 05 | [Audit Produk Referensi: Tiga Dewa Adventure](./05_AUDIT_PRODUK_REFERENSI_TIGA_DEWA_ADVENTURE.md) | Pola referensi, temuan, batas verifikasi |
| 06 | [Sitemap dan Spesifikasi URL Website](./06_SITEMAP_DAN_SPESIFIKASI_URL_WEBSITE.md) | Struktur URL publik dan portal internal sebagai acuan frontend |

## Keputusan fondasi yang sudah disepakati

- Kode Core bersifat netral merek dan dimiliki/dipelihara ZiroCraft.
- Setiap klien memperoleh deployment backend dan basis data terpisah.
- NUN ADVENTURE menjadi implementasi klien pertama dan referensi penerapan.
- Repository ini khusus backend; frontend publik dan portal admin berada di repository terpisah.
- Setiap instalasi dimulai dengan tepat satu akun Owner unik yang diaktifkan secara aman.
- Tidak ada kredensial, sesi, atau data bisnis yang dibagikan antarklien.
- Pemesanan tamu didukung; akun pelanggan tidak wajib pada V1.
- Open Trip/Private Trip merupakan model partisipasi; Camping/Tektok merupakan klasifikasi pengalaman.
- Status pemesanan dan pembayaran terpisah.
- Finance tidak mengambil alih kepemilikan status pemesanan/pembayaran.
- Otorisasi selalu ditegakkan backend.

## Status

Dokumen Stage 0 telah disusun sebagai baseline produk. Item yang ditandai perlu dikonfirmasi tetap terbuka sampai ada keputusan bisnis yang eksplisit. Stack teknologi, batas paket, model data, state machine final, dan kontrak endpoint final belum diputuskan pada Stage 0; semuanya menjadi pekerjaan tahap berikutnya.
