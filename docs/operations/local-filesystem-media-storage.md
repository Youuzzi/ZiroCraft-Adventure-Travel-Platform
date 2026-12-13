# Penyimpanan Media Lokal

## Tujuan

Adapter filesystem menjadi pilihan penyimpanan media V1 untuk satu deployment NUN ADVENTURE. File disimpan pada direktori persisten VPS, bukan di direktori source code atau hasil build aplikasi.

## Konfigurasi

Aktifkan adapter dengan konfigurasi environment berikut:

- MEDIA_STORAGE_ADAPTER=local
- MEDIA_STORAGE_ROOT=/var/lib/zirocraft/media
- MEDIA_STORAGE_SIGNING_KEY: rahasia acak minimal 32 byte untuk menandatangani capability upload dan read.
- MEDIA_STORAGE_PUBLIC_BASE_URL: URL dasar backend sampai prefix global API, misalnya https://api.example.com/api/v1.

Jangan menyimpan signing key di repository. Gunakan secret environment deployment. Direktori media harus berada di persistent volume, dimiliki user proses backend, dan tidak boleh menjadi document root web server.

## Struktur file

```text
/var/lib/zirocraft/media/
└── private/
    ├── quarantine/
    │   └── <purpose>/<media-asset-id>
    └── derived/
        └── <media-asset-id>/<variant>
```

Semua file disimpan privat. Tidak ada folder media yang diekspos sebagai static directory oleh NestJS, Nginx, atau reverse proxy.

## Alur upload

1. CMS meminta upload intent melalui endpoint Admin yang sudah dilindungi session, permission, CSRF, dan idempotency.
2. Backend membuat capability bertanda tangan dengan masa berlaku mengikuti upload intent.
3. Browser mengirim raw file bytes menggunakan HTTP PUT ke endpoint internal backend. Capability hanya berlaku untuk satu storage key, tipe, ukuran, checksum, dan batas waktu.
4. Backend menulis ke file sementara, menghitung ukuran dan SHA-256 saat streaming, memeriksa signature awal JPEG/PNG, lalu memasang file dengan operasi create-only. File yang sudah ada tidak dapat ditimpa.
5. Endpoint completion memverifikasi ulang file yang tersimpan dan mem-pin object version berdasarkan SHA-256.

Capability tidak menggantikan otorisasi CMS. Capability hanya mengizinkan satu transfer byte ke satu objek karantina yang telah disetujui backend. Upload endpoint tidak menerima storage key dari browser.

## Pembacaan privat

Pembacaan menggunakan capability bertanda tangan yang singkat masa berlakunya dan menunjuk object version tertentu. Backend memeriksa ulang checksum dan tipe file sebelum mengalirkan byte. Respons menggunakan private, no-store, nosniff, dan no-referrer.

## Batas dan gerbang verifikasi

- Implementasi ini hanya mengganti penyimpanan objek. Scanner, pemrosesan gambar/variant, public delivery, dan cache invalidation tetap memiliki gerbang implementasi tersendiri; jangan menganggap keseluruhan Media Runtime sudah lokal atau siap produksi.
- File yang gagal validasi tetap tidak boleh dipublikasikan.
- Deployment wajib memastikan direktori berada di persistent disk dan memiliki permission yang tepat.
- Backup/restore direktori media harus diuji bersama database.
- Jangan menghapus file secara manual ketika masih direferensikan oleh database atau dilindungi Legal Hold.
- Uji restart proses, batas upload reverse proxy, kapasitas disk, dan pemulihan backup sebelum menerima upload produksi.