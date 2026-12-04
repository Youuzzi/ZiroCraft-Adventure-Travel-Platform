# ZiroCraft Adventure Travel Platform

Platform backend untuk operator wisata petualangan yang dibangun di atas Core netral merek milik ZiroCraft.

## Prinsip proyek

- Core dapat digunakan ulang untuk klien berbeda tanpa fork khusus merek.
- Setiap klien memiliki deployment backend dan basis data terpisah.
- NUN ADVENTURE merupakan implementasi klien pertama dan referensi penerapan.
- Repository ini khusus backend. Website publik dan portal admin dibangun pada repository frontend terpisah.
- Kontrak API dan dokumentasi integrasi menjadi penghubung backend dengan frontend.

## Dokumentasi

Dokumentasi proyek tersedia pada [direktori docs](./docs/README.md), dikelompokkan berdasarkan bidang produk, bisnis, API, riset referensi, dan website.

## Rencana rekayasa

Pekerjaan dilanjutkan secara berurutan berdasarkan dependensi keputusan: arsitektur dan teknologi, pemodelan domain dan data, keamanan dan kontrol akses, fondasi repository, implementasi backend, lalu integrasi dan rilis.

Keputusan teknologi belum dikunci. Pemilihan runtime, framework, pengelola workspace, ORM, basis data, batas modul, strategi deployment, pengujian, dan observabilitas akan didokumentasikan sebelum implementasi dimulai.
