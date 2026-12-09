# Deployment dan Isolasi Data Klien

> Status: Prinsip arsitektur telah disepakati; detail infrastruktur dan provisioning belum dipilih.

## Model instalasi

Setiap klien memperoleh instalasi mandiri yang terdiri dari:
- Deployment backend tersendiri.
- Basis data tersendiri.
- Kredensial basis data dan rahasia aplikasi tersendiri.
- Domain/API origin dan konfigurasi integrasi tersendiri.
- Riwayat migrasi tersendiri.
- Backup, retensi, dan prosedur restore tersendiri.
- Akun Owner awal yang identitas dan proses aktivasinya unik.

Tidak ada data bisnis, akun, password, sesi, token, atau rahasia yang dibagikan antarinstalasi.

## Core dan konfigurasi klien

Core merupakan codebase netral merek milik ZiroCraft. Perbedaan antar klien ditempatkan pada konfigurasi dan data instalasi, bukan hardcode atau fork kode khusus merek.

Template database berarti skema, migrasi, dan baseline data referensi yang aman. Template tidak boleh berisi akun bersama, password default, data pelanggan, transaksi, token, atau rahasia.

## Provisioning instalasi

Proses provisioning harus dapat diulang secara aman dan menghasilkan:
- Database baru dengan hak akses minimum.
- Secret aplikasi unik.
- Konfigurasi domain dan integrasi.
- Migrasi skema yang berhasil.
- Seed data referensi yang aman.
- Satu akun Owner awal dengan identitas yang ditentukan untuk klien.
- Tautan aktivasi atau kredensial acak sekali pakai dengan masa berlaku.
- Verifikasi kesehatan, versi skema, dan kontrol keamanan dasar.

Owner wajib menyelesaikan aktivasi atau mengganti password sebelum menggunakan akun secara normal.

## Origin website, API, dan cookie publik

Alur checkout anonim dan akses Booking menggunakan cookie host-only Secure/HttpOnly. Karena itu, website publik dan API setiap instalasi wajib ditempatkan pada origin yang same-site (misalnya `www.klien.tld` dan `api.klien.tld`) atau API disajikan melalui reverse proxy first-party di bawah situs yang sama. Jangan mengandalkan third-party cookie atau melemahkan kontrol cookie untuk mengatasi domain deployment yang tidak sesuai. Credentialed CORS hanya mengizinkan origin website yang terdaftar; mutasi publik tetap memerlukan validasi Origin dan perlindungan CSRF. Cookie tidak dibagikan antarinstalasi.

## Backup dan pemulihan

- Backup dilakukan per instalasi.
- Uji restore dilakukan berkala dan hasilnya dicatat.
- Restore satu klien tidak boleh memengaruhi instalasi klien lain.
- Retensi backup mengikuti kebutuhan kontrak dan kewajiban hukum.
- Backup dienkripsi dan aksesnya dibatasi.
- Prosedur pemulihan harus mendokumentasikan target kehilangan data dan waktu pemulihan yang disepakati.

## Migrasi dan rilis

- Migrasi skema diberi versi dan disimpan bersama kode.
- Migrasi diuji pada database kosong dan jalur upgrade yang didukung.
- Rilis Core tidak boleh mengasumsikan seluruh klien sudah berada pada versi skema yang sama.
- Strategi deployment harus mendefinisikan urutan backup, migrasi, verifikasi, dan rollback/roll-forward.
- Perubahan yang tidak dapat di-rollback harus memiliki prosedur pemulihan eksplisit.

## Infrastruktur yang belum diputuskan

- Penyedia hosting/container runtime.
- Managed database atau database yang dikelola sendiri. PostgreSQL telah ditetapkan; penyedia dan model operasionalnya belum dipilih.
- Object storage untuk media dan bukti pembayaran.
- Secret manager.
- Domain, TLS, DNS, dan reverse proxy.
- Observability, alerting, dan log retention.
- Target backup, RPO, dan RTO.
- Mekanisme provisioning otomatis.


## Spesifikasi operasional rinci

Prinsip deployment dan isolasi per klien pada dokumen ini diperinci melalui [Spesifikasi Operational Readiness dan Deployment V1](../implementation/operational-readiness-specification.md). Infrastruktur/provider, RPO/RTO, SLO, dan biaya tetap menunggu keputusan deployment.
