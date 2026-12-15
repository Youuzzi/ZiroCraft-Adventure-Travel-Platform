# Penyimpanan Media Lokal

## Tujuan

Adapter filesystem menjadi pilihan penyimpanan media V1 untuk satu deployment NUN ADVENTURE. Implementasi adapter dan integrasi Media Runtime berada pada branch PR #137 dan belum tersedia pada `main` sebelum merge; deployment VPS/backup/restore belum dibuktikan. File disimpan pada direktori persisten VPS, bukan di direktori source code atau hasil build aplikasi.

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

- Mode filesystem lokal mendukung scanner ClamAV, pemrosesan gambar JPEG/PNG menjadi dua variant PNG, dan public delivery melalui endpoint backend `GET /public/media/{mediaAssetId}/{profile}/{objectVersion}`. Setiap GET memeriksa ulang status publikasi, visibility, scan state, deletion latch, asosiasi owner yang sedang published, serta object version di PostgreSQL sebelum mengalirkan variant. Respons menggunakan `Cache-Control: private, no-store, max-age=0`, `Pragma: no-cache`, `Expires: 0`, dan `X-Accel-Expires: 0`; karena tidak ada cache publik yang diaktifkan, invalidasi gateway eksternal menjadi no-op pada mode lokal. Ini bukan bukti kesiapan produksi: backup/restore, reverse proxy, dan verifikasi VPS tetap wajib.
- File yang gagal validasi tetap tidak boleh dipublikasikan.
- Deployment wajib memastikan direktori berada di persistent disk dan memiliki permission yang tepat.
- Backup/restore direktori media harus diuji bersama database.
- Jangan menghapus file secara manual ketika masih direferensikan oleh database atau dilindungi Legal Hold.
- Uji restart proses, batas upload reverse proxy, kapasitas disk, dan pemulihan backup sebelum menerima upload produksi.
- Uji beban pemrosesan gambar hingga batas 40 MP dengan batch worker aktual (maksimal lima pesan paralel) pada kapasitas VPS yang dipilih. Pastikan konsumsi memori aman dan setiap pemrosesan selesai sebelum lease 90 detik berakhir; jika tidak, turunkan batch/concurrency atau tambahkan mekanisme lease renewal sebelum aktivasi. Jangan mengklaim kapasitas aman hanya dari unit test.

## Pemindaian antivirus lokal (ClamAV)

Untuk satu VPS yang menggunakan filesystem lokal, scanner dapat dijalankan melalui daemon ClamAV pada jaringan privat/loopback:

- MEDIA_SCANNER_ADAPTER=clamav
- MEDIA_STORAGE_ADAPTER=local
- MEDIA_CLAMAV_HOST=127.0.0.1 (default)
- MEDIA_CLAMAV_PORT=3310 (default)
- MEDIA_SCANNER_DATABASE_URL tetap wajib untuk menjalankan worker.

Mode ClamAV membaca objek karantina berdasarkan storage key dan object version yang sudah dipin backend. Ukuran maksimum mengikuti batas upload 10 MiB. Koneksi menggunakan protokol INSTREAM; daemon tidak perlu menerima URL atau path dari browser. Respons OK menjadi CLEAN, signature FOUND menjadi REJECTED. Kegagalan koneksi, timeout, ukuran, atau respons protokol tidak pernah dianggap CLEAN dan mengikuti retry worker.

Jalankan daemon pada host/jaringan privat dan jangan mengekspos port scanner ke internet. Pastikan signature database ClamAV diperbarui melalui mekanisme operasional host. Mode HTTP tetap tersedia dengan MEDIA_SCANNER_ADAPTER=http. Jangan mengaktifkan kedua mode sekaligus.

## Pembersihan media pada mode filesystem lokal

MediaCleanupWorker berjalan in-process pada API dan dapat menghapus objek melalui MediaStorageGateway lokal tanpa kredensial storage provider. Konfigurasikan `MEDIA_CLEANUP_DATABASE_URL` dengan login database capability `media_cleanup` yang dibatasi SQL grants/triggers; ini bukan proses atau service worker terpisah. Set `MEDIA_STORAGE_ADAPTER=local`. Pada mode lokal, `MediaPublicDeliveryGateway` tidak memanggil gateway invalidasi eksternal: setiap GET memeriksa PostgreSQL dan respons tidak boleh disimpan cache (`no-store`). Kredensial `MEDIA_STORAGE_GATEWAY_*` dan `MEDIA_PUBLIC_DELIVERY_GATEWAY_*` tidak diperlukan untuk jalur lokal. Pada mode provider, konfigurasi gateway storage dan public delivery tetap wajib; invalidasi harus diterima sebelum exact-version delete.


## Pemrosesan gambar lokal

Pada `MEDIA_STORAGE_ADAPTER=local`, MediaVariantWorker menggunakan decoder JavaScript `jpeg-js` dan `pngjs` tanpa layanan pemrosesan eksternal. Worker variant V1 berjalan in-process pada API, hanya aktif pada adapter filesystem lokal, dan memakai login database capability `MEDIA_VARIANT_DATABASE_URL`; login ini bukan service account untuk proses worker terpisah. Mode provider lain tetap ditahan sampai adapter pemrosesan dan storage yang sesuai tersedia. Sumber dibaca ulang berdasarkan object version dan checksum yang dipin. Header dimensi diperiksa sebelum decode; input dibatasi 10 MiB, dimensi maksimum 12.000 piksel per sisi, dan total maksimum 40 megapiksel. JPEG mengikuti EXIF orientation 1–8, lalu kedua format di-encode ulang sebagai PNG sehingga metadata sumber tidak ikut terbawa.

Worker membuat `PUBLIC_THUMBNAIL` maksimum 480 piksel dan `PUBLIC_DISPLAY` maksimum 1.280 piksel pada direktori privat `private/derived/`. Penulisan bersifat create-only. Retry menerima objek yang sudah ada hanya jika checksum dan ukuran byte sama persis; objek yang berbeda tidak pernah ditimpa. Metadata variant dicatat ke PostgreSQL setelah objek berhasil diverifikasi. Format hasil PNG sengaja dipilih agar deployment tidak memerlukan native image binary.
