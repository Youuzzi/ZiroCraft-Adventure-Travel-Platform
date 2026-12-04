# Strategi Kualitas dan Rekayasa

> Status: Standar rancangan untuk disempurnakan sebelum fondasi repository dibuat.

## Prinsip

Kualitas tidak diukur dari jumlah alat yang dipasang. Setiap pemeriksaan harus memiliki tujuan, hasil yang dapat ditindaklanjuti, dan tempat dalam workflow lokal atau CI.

## Lapisan pengujian

| Lapisan | Fokus |
|---|---|
| Unit | Aturan domain, kalkulasi harga, transisi status, policy |
| Integration | Repository, database, transaksi, adapter, queue |
| Contract | Kesesuaian request/response dengan OpenAPI dan consumer |
| End-to-end | Alur kritis dari API hingga database dan integrasi terkontrol |
| Security | Dependency, secret, static analysis, konfigurasi, API security |
| Performance | Kapasitas, katalog, query, dan operasi konkurensi |

## Skenario yang wajib diuji

- Dua atau lebih request mencoba mengambil sisa kapasitas yang sama.
- Request booking diulang karena timeout atau retry.
- Webhook pembayaran diterima lebih dari satu kali.
- Bukti pembayaran dikirim untuk booking yang sudah tidak valid.
- Perubahan harga setelah booking dibuat tidak mengubah snapshot transaksi.
- Finance tidak dapat mengubah status domain Payment atau Booking tanpa alur resmi.
- User tanpa permission tidak dapat mengakses endpoint walaupun mengetahui URL.
- Konten draf tidak muncul pada API publik.
- Akun dan sesi dari satu instalasi tidak berlaku pada instalasi lain.
- Migrasi dan restore dapat dijalankan pada lingkungan bersih.

## Pemeriksaan otomatis

Tool final dipilih setelah runtime, framework, dan package manager ditetapkan. Pengujian integrasi wajib menggunakan PostgreSQL yang sama dengan database target, bukan menggantinya dengan SQLite. Kebutuhan pemeriksaan meliputi:
- Format dan lint.
- Type checking.
- Unit dan integration tests.
- Contract tests.
- Build reproducibility.
- Dependency vulnerability scanning.
- Secret scanning.
- Static application security testing.
- Container/image scanning jika menggunakan container.
- API dynamic security testing pada lingkungan terisolasi.
- Validasi workflow CI dan dependency action.

## Kebijakan pull request

- Perubahan harus memiliki tujuan dan cakupan jelas.
- Perubahan domain memperbarui dokumentasi dan kontrak terkait.
- Pemeriksaan wajib harus lulus sebelum merge.
- Test yang dinonaktifkan harus memiliki alasan dan tindak lanjut.
- Dependency baru harus memiliki alasan dan lisensi yang dapat diterima.
- Secret dan data pelanggan tidak boleh masuk repository atau log.
- Perubahan database harus disertai migrasi dan pengujian upgrade.
- Perubahan endpoint harus mempertimbangkan kompatibilitas frontend.

## Observabilitas

- Log terstruktur dengan request/correlation ID.
- Metrik untuk error, latency, throughput, job, dan database.
- Audit bisnis terpisah dari log teknis.
- Rahasia, password, token, bukti pembayaran, dan data pribadi sensitif tidak boleh dicatat mentah.
- Alert harus mengarah ke tindakan operasional yang jelas.

## Kriteria siap implementasi

Fondasi repository baru boleh dibuat setelah:
- Stack runtime/framework/package manager/database/ORM disetujui.
- Struktur package dan batas modul disepakati.
- Strategi API dan kontrak ditentukan.
- Strategi deployment dan isolasi data dapat dijalankan.
- CI dan standar pengujian dirancang.
- Konfigurasi keamanan dasar dan pengelolaan secret didefinisikan.
