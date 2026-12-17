# Provisioning Media Runtime

## Status

Panduan ini menjelaskan identitas dan kontrak deployment Media Runtime yang implementasinya berada pada branch PR #137 dan belum tersedia pada `main` sebelum merge. V1 NUN menggunakan filesystem persisten lokal, ClamAV untuk pemindaian, pemrosesan JPEG/PNG lokal, serta public delivery backend tanpa CDN eksternal. Adapter provider tetap tersedia sebagai batas integrasi, tetapi bukan prasyarat V1. Jangan mengisi endpoint produksi dengan layanan eksternal yang belum melalui keputusan deployment.

## Identitas database scanner

Migration SG-008 membuat role grup media_scanner sebagai NOLOGIN. Worker tidak boleh memakai DATABASE_URL milik API. Buat login deployment khusus dan jadikan anggota role grup:

~~~sql
CREATE ROLE media_scanner_worker LOGIN;
GRANT media_scanner TO media_scanner_worker;
~~~

Password/credential login hanya dibuat dan disimpan melalui secret manager deployment. Jangan menaruh credential di repository, file konfigurasi contoh, atau log.

Set MEDIA_SCANNER_DATABASE_URL ke koneksi PostgreSQL khusus media_scanner_worker. Role grup hanya diberi:
- SELECT media_assets untuk membaca storage key dan metadata authoritative.
- UPDATE kolom scan state/provenance dan delivery latch yang diperlukan.
- SELECT/INSERT Outbox serta UPDATE kolom lease, retry, dan terminal status.
- INSERT AuditEvent.

Jangan berikan membership media_scanner kepada role aplikasi/API umum. guard_media_asset_runtime_lifecycle memeriksa membership database aktif sebelum menerima perubahan scan state.

## Identitas database approval/delivery

Migration membuat role grup `media_delivery_manager` sebagai NOLOGIN. Runtime API tidak memakai DATABASE_URL umum untuk perubahan visibility; provision login khusus:

~~~sql
CREATE ROLE media_delivery_manager_worker LOGIN;
GRANT media_delivery_manager TO media_delivery_manager_worker;
~~~

Set `MEDIA_DELIVERY_DATABASE_URL` ke login tersebut. Haknya dibatasi untuk mengunci/membaca MediaAsset, mengubah hanya visibility dan delivery-revocation latch, memvalidasi asosiasi CMS/Catalog, menulis IdempotencyRecord, AuditEvent, dan Outbox. Role aplikasi umum tidak dapat mengubah visibility atau membuka latch. Setiap perintah MakeMediaPublic tetap memvalidasi permission user, fresh TOTP step-up, reason, expectedUpdatedAt, owner association, CLEAN, object version, dan deletion latch sebelum commit.

## Identitas cache invalidation worker

Migration menyediakan role grup `media_cache_invalidation` sebagai NOLOGIN untuk mode provider. Hanya jika cache eksternal dipakai, provision login worker khusus:

~~~sql
CREATE ROLE media_cache_invalidation_worker LOGIN;
GRANT media_cache_invalidation TO media_cache_invalidation_worker;
~~~

Set `MEDIA_CACHE_INVALIDATION_DATABASE_URL` ke login tersebut. Role hanya dapat membaca event Outbox, asosiasi/revision CMS, dan versi turunan; mengubah status/lease/retry Outbox; serta menulis AuditEvent. Role tidak dapat mengubah visibility atau scan state. Pada V1 lokal, variabel ini tidak diperlukan dan worker tidak dijalankan.

Worker menginvalidasi event `media.asset.public_delivery_approved.v1`, downgrade `media.asset.scan_state_changed.v1` ke REJECTED/QUARANTINED, `cms.content.published.v1`/`cms.content.unpublished.v1` untuk PAGE atau SITE_CONFIGURATION, `catalog.travel_product.published.v1`/`catalog.travel_product.unpublished.v1` untuk TRAVEL_PRODUCT, serta `cms.team_member.published.v1`, `.unpublished.v1`, `.archived.v1`, dan `.reordered.v1` untuk TEAM_MEMBER_PROFILE. Event owner di-resolve ke seluruh media asset yang pernah terasosiasi, lalu setiap asset dan object version ditargetkan secara idempoten ke adapter. Pada `MEDIA_STORAGE_ADAPTER=local`, worker invalidasi tidak dijalankan karena endpoint public delivery membaca status terkini dari PostgreSQL pada setiap request dan mengirim header no-store. Worker dan identitas database khusus ini hanya diaktifkan pada mode provider yang benar-benar memakai cache eksternal.


## Identitas database cleanup worker

Migration membuat role grup media_cleanup_worker sebagai NOLOGIN. Provision login khusus dan jangan gunakan DATABASE_URL API, scanner, atau variant worker:

~~~sql
CREATE ROLE media_cleanup_worker_login LOGIN;
GRANT media_cleanup_worker TO media_cleanup_worker_login;
~~~

Set MEDIA_CLEANUP_DATABASE_URL ke koneksi login cleanup tersebut. Role membutuhkan SELECT terbatas untuk MediaAsset, UploadIntent, MediaAssetVariant, RetentionSubject/Assignment, LegalHoldSubject/Case, seluruh asosiasi CMS/Catalog/Finance, dan Outbox; UPDATE hanya untuk lease/status Outbox, state cleanup UploadIntent, serta deletion latch MediaAsset. Privilege UPDATE(id) pada tabel retensi/Legal Hold hanya untuk row locking; trigger immutable mencegah perubahan isi subject/assignment. INSERT Outbox dibatasi ke kolom yang diperlukan untuk membuat cleanup candidate. Role tidak dapat membaca RestrictedEvidence atau mengubah scan state/visibility.

Konfigurasi worker:
- `MEDIA_CLEANUP_DATABASE_URL` untuk koneksi database khusus.
- `MEDIA_STORAGE_ADAPTER=local` untuk V1; `MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, dan `MEDIA_STORAGE_PUBLIC_BASE_URL` harus sama dengan konfigurasi API agar worker memakai persistent filesystem dan konfigurasi adapter yang sama.
- `MEDIA_STORAGE_GATEWAY_URL` dan `MEDIA_STORAGE_GATEWAY_API_KEY` hanya diperlukan pada mode provider.
- `MEDIA_PUBLIC_DELIVERY_GATEWAY_URL` dan `MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY` hanya diperlukan pada mode provider; mode lokal melakukan no-op invalidation karena public GET selalu memeriksa database dan no-store.

Worker melakukan sweep AUTHORIZED yang telah kedaluwarsa menjadi EXPIRED dan membuat Outbox cleanup candidate. Penghapusan tetap mensyaratkan intent REVOKED/EXPIRED yang belum diklaim, retention assignment MEDIA_ASSET/DELETE yang sudah melewati retained_until, tidak ada source association, tidak ada Legal Hold aktif, dan exact object version atau bukti provider bahwa quarantine key kosong. Reservation bersifat irreversible; setelah reservation, claim/association/delivery dan penambahan Legal Hold/retention assignment harus ditolak. Kegagalan/ambiguitas provider mempertahankan latch dan masuk retry/dead-letter; jangan menghapus key tanpa versi atau menganggap timeout sebagai konfirmasi.

Belum ada konfigurasi durasi retensi atau dasar hukum default pada repository. RetentionSubject/RetentionAssignment hanya boleh dibuat melalui proses approval yang berwenang dengan policy dan approval reference nyata. Upload yang sudah UPLOADED juga harus direvoke oleh owner sebelum cleanup; grace period dihitung dari uploaded_at dan harus ditetapkan melalui policy yang disetujui, bukan nilai tebakan.

## Kontrak direct upload capability

Media Storage Gateway menyediakan `POST /v1/upload-targets`. Request JSON berisi `storageKey`, `mimeType`, `sizeBytes`, `checksumSha256`, `expiresAt`, dan `createOnly: true`. Response wajib berbentuk:

~~~json
{
  "method": "PUT",
  "url": "https://storage-provider.example/upload-capability",
  "headers": {
    "content-type": "image/png"
  },
  "expiresAt": "2030-01-01T00:15:00.000Z"
}
~~~

- `method` wajib `PUT` atau `POST`. Ini adalah metode HTTP untuk mengirim byte file secara langsung, bukan metode request API gateway. Gateway mengembalikan nilai provider yang benar-benar berlaku; API tidak menebak atau mengubahnya.
- Transfer memakai raw file bytes sebagai request body, bukan JSON dan bukan multipart/form-data. Provider adapter wajib memastikan metode, URL, dan headers yang diterbitkan cocok dengan bentuk transfer ini.
- Capability harus terikat pada satu quarantine storage key, MIME, ukuran, checksum, dan expiry yang diminta. `createOnly: true` wajib mencegah overwrite objek/quarantine key yang sudah ada.
- URL harus HTTPS, tanpa userinfo atau fragment. Headers hanya boleh memuat nama header capability yang diizinkan gateway; jangan mengirim header aplikasi/session/CSRF ke storage provider.
- Browser melakukan transfer ke `uploadTarget.url` dengan `uploadTarget.method`, seluruh `uploadTarget.headers`, raw File body, `credentials: 'omit'`, dan redirect error. Browser tidak boleh mengirim session cookie atau CSRF token aplikasi ke origin storage.
- Provider CORS harus mengizinkan origin Admin yang dikonfigurasi saat deployment, method PUT/POST yang diterbitkan, dan headers capability yang dikembalikan. Jangan menggunakan wildcard origin bersama credentials.
- API menolak response yang tidak memiliki method, method selain PUT/POST, URL tidak aman, expiry tidak valid, atau headers tidak sesuai allowlist. Response capability tidak boleh dicatat ke log atau disimpan setelah expiry.
- Setelah transfer berhasil, browser memanggil endpoint API `complete`; endpoint tersebut tetap memverifikasi ukuran, MIME, checksum, dan object version di sisi server. Keberhasilan transfer browser bukan bukti upload sudah tervalidasi atau aman.

Jika deployment memilih object storage eksternal, vendor belum dipilih. Adapter provider wajib mengimplementasikan kontrak netral ini dan menjalani uji upload/complete pada staging sebelum integrasi eksternal dinyatakan siap produksi. Pilihan tersebut bukan prasyarat NUN V1 yang menggunakan filesystem lokal.

## Private Admin preview stream adapter

`MediaStorageGateway` menyediakan `POST /v1/object-versions/read` sebagai jalur server-to-server untuk membaca byte safe variant secara streaming. Request berisi `storageKey` pada prefix `private/derived/` dan exact `objectVersion`; autentikasi wajib memakai `MEDIA_STORAGE_GATEWAY_API_KEY`. Response adalah raw body `image/jpeg` atau `image/png` dengan `Content-Length` bila tersedia. Endpoint tidak boleh redirect, tidak boleh mengembalikan signed/public URL, tidak boleh mengubah object, dan harus mengirim byte untuk versi yang diminta secara persis. Runtime membatasi stream maksimum 10 MiB dan menolak content encoding selain identity. Endpoint Admin hanya memanggil adapter setelah session/permission, current DRAFT owner-revision association, purpose `CMS_CONTENT`, scan `CLEAN`, deletion latch kosong, serta `PUBLIC_DISPLAY` variant yang cocok dengan pinned source version/checksum tervalidasi. Binary diproxy melalui response Admin `private, no-store` + `nosniff`; capability storage tidak pernah dikirim ke browser. Adapter provider untuk endpoint ini wajib diuji pada staging sebelum preview dinyatakan siap produksi.

## Public delivery lokal V1

Pada `MEDIA_STORAGE_ADAPTER=local`, backend membentuk URL dari `MEDIA_STORAGE_PUBLIC_BASE_URL` dan menyediakan route `GET /public/media/:mediaAssetId/:profile/:objectVersion`. Profile yang diterima hanya `PUBLIC_THUMBNAIL` dan `PUBLIC_DISPLAY`; original/quarantine/private read tidak dapat diakses melalui route ini. Setiap request memeriksa `MEDIA_PUBLIC_READ_DATABASE_URL` menggunakan role read-only `media_public_delivery`, lalu memvalidasi asset `PUBLIC` dan `CLEAN`, latch pemblokiran/penghapusan kosong, asosiasi owner/revision yang masih published, serta variant dengan source version/checksum dan object version yang tepat. File dialirkan dari `private/derived/` setelah pemeriksaan tersebut.

Respons mengirim `Cache-Control: private, no-store, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Accel-Expires: 0`, `X-Content-Type-Options: nosniff`, dan `Referrer-Policy: no-referrer`. Jangan mengonfigurasi Nginx/reverse proxy untuk meng-cache route ini. Pada mode lokal, invalidasi gateway adalah no-op; unpublish, revoke, scan downgrade, dan deletion latch langsung menutup akses pada pemeriksaan DB request berikutnya. `MEDIA_STORAGE_PUBLIC_BASE_URL` wajib HTTPS di luar test dan harus menunjuk prefix API backend yang benar.

## Public delivery/CDN adapter

Konfigurasikan pasangan secret berikut hanya setelah provider CDN/origin dipilih dan diverifikasi pada staging:
- `MEDIA_PUBLIC_DELIVERY_GATEWAY_URL`: root HTTPS endpoint adapter public delivery.
- `MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY`: bearer credential dari secret manager.

Adapter menyediakan:
- `POST /v1/public-references`: input mediaAssetId, profile, private derived storageKey, dan exact objectVersion; output URL HTTPS publik opaque serta objectVersion yang sama. Adapter hanya boleh mengarahkan ke safe variant yang dipin dan harus mempertahankan origin privat.
- `POST /v1/cache-invalidations`: input mediaAssetId, daftar object version, dan idempotencyKey; output `accepted=true` hanya setelah invalidation diterima untuk semua cache key terkait.

Runtime hanya mengembalikan `PublicMediaRef.url` setelah query asosiasi revision published memverifikasi purpose, visibility PUBLIC, CLEAN, latch kosong, deletion latch kosong, serta source version/checksum varian cocok. Query dipisah untuk PageRevision, SiteConfigurationRevision, dan TravelProductRevision; tidak ada endpoint generik yang menerima storage key atau media ID sebagai bukti publikasi. Adapter tidak boleh mengubah visibility atau scan state.

## Identitas database public read

Public GET tidak memakai login approval. Migration membuat role `media_public_delivery` sebagai NOLOGIN; provision login read-only terpisah:

~~~sql
CREATE ROLE media_public_delivery_worker LOGIN;
GRANT media_public_delivery TO media_public_delivery_worker;
~~~

Set `MEDIA_PUBLIC_READ_DATABASE_URL` ke login tersebut. Role hanya mendapat SELECT atas MediaAsset, MediaAssetVariant, association CMS/Catalog, owner, dan published revision. Role ini tidak dapat mengubah visibility/latch, scan status, object version, Outbox, atau AuditEvent.

## Pemindaian virus

Untuk V1 lokal, gunakan `MEDIA_SCANNER_ADAPTER=clamav`, `MEDIA_STORAGE_ADAPTER=local`, `MEDIA_SCANNER_DATABASE_URL`, dan daemon ClamAV pada jaringan privat/loopback. Mode ini membaca object quarantine exact-version melalui filesystem lokal dan tidak memerlukan gateway scanner eksternal.

Mode provider dapat menggunakan pasangan `MEDIA_SCANNER_GATEWAY_URL` (root HTTPS) dan `MEDIA_SCANNER_GATEWAY_API_KEY` (bearer secret dari secret manager). Worker memanggil POST /v1/scans dengan storageKey, objectVersion, MIME, ukuran, dan SHA-256. Adapter wajib membaca objek privat berdasarkan exact objectVersion, bukan key terbaru. Response wajib mengembalikan object version yang sama, status CLEAN, REJECTED, atau QUARANTINED, nama engine, versi engine, dan result code. Worker menolak mismatch versi atau response yang tidak valid.

Scanner gateway tidak boleh membuat objek publik, mengembalikan URL baca publik, atau mengubah object version. Semua perubahan status dan provenance ditulis worker melalui role database khusus.

## Identitas database variant worker

Migration membuat role grup `media_variant_processor` sebagai NOLOGIN. Buat login deployment terpisah; jangan gunakan login scanner atau DATABASE_URL API:

~~~sql
CREATE ROLE media_variant_worker LOGIN;
GRANT media_variant_processor TO media_variant_worker;
~~~

Simpan credential hanya di secret manager dan set `MEDIA_VARIANT_DATABASE_URL` ke koneksi khusus login tersebut. Hak role grup dibatasi untuk membaca metadata MediaAsset, mengambil row lock dengan privilege UPDATE hanya pada kolom identity yang tidak dapat diubah, mengklaim/menyelesaikan Outbox, membaca/menulis MediaAssetVariant, dan menulis AuditEvent. Role ini tidak mendapat UPDATE pada scan state, object version, visibility, atau deletion latch.

## Pemeriksaan byte dan safe image variants

Untuk V1 lokal, `MEDIA_STORAGE_ADAPTER=local` mengaktifkan pemrosesan JPEG/PNG melalui decoder `jpeg-js` dan `pngjs` di dalam `MediaVariantWorker`; konfigurasi `MEDIA_VARIANT_DATABASE_URL` dan filesystem lokal yang sama wajib tersedia. Jalur ini tidak memerlukan layanan pemrosesan gambar eksternal.

Mode provider dapat memakai pasangan `MEDIA_IMAGE_PROCESSING_GATEWAY_URL` (root HTTPS) dan `MEDIA_IMAGE_PROCESSING_GATEWAY_API_KEY` (bearer secret dari secret manager). Kontrak adapter adalah POST /v1/image-inspections. Input menunjuk storageKey privat dan objectVersion yang sudah dipin, beserta metadata ekspektasi dari MediaAsset. Adapter wajib membaca byte versi tersebut (bukan key terbaru), mendeteksi format dari byte aktual, memverifikasi checksum/ukuran, menolak file rusak dan decompression bomb, membatasi dimensi maksimal 12.000 px per sisi dan total 40 MP, menghapus EXIF/lokasi, menormalisasi orientasi, lalu menghasilkan dua turunan immutable: PUBLIC_THUMBNAIL dan PUBLIC_DISPLAY.

Turunan tetap ditulis ke prefix privat `private/derived/`; nama profil tidak memberi izin publik. Response harus mengikat source object version dan checksum yang sama, mengonfirmasi EXIF removal/orientation normalization, menyertakan dimensi aktual, serta metadata exact-version dan SHA-256 untuk kedua varian. Runtime menolak response yang tidak lengkap, versi sumber berbeda, dimensi di luar batas, profil ganda/hilang, atau key varian di luar prefix privat. Gateway ini belum menjadi jalur delivery dan tidak dengan sendirinya mengubah visibility MediaAsset.

Worker variant mengonsumsi event `media.asset.scan_state_changed.v1` hanya ketika transisi `PENDING_SCAN -> CLEAN`. Worker mengunci pesan Outbox, memeriksa ulang purpose, scan status, object version, checksum, dan deletion latch; pemrosesan byte dilakukan di luar transaksi terhadap versi sumber yang dipin. Setelah hasil valid, worker mengunci ulang pesan dan MediaAsset lalu memasukkan kedua profil dalam satu transaksi bersama AuditEvent dan penyelesaian Outbox. Proses memakai lease 90 detik, batch maksimal lima, idempotensi dengan perbandingan metadata persis, exponential backoff, dan dead-letter setelah delapan percobaan. Kegagalan atau mismatch tidak pernah membuka akses publik.

## Pemrosesan Outbox scanner

Worker scanner mengklaim media.asset.scan_requested.v1 memakai FOR UPDATE SKIP LOCKED, lease 45 detik, dan batch maksimal 10. Setelah hasil scanner diterima, satu transaksi:
1. Mengunci Outbox message lalu MediaAsset.
2. Memastikan object version masih sama dan status masih PENDING_SCAN.
3. Menyimpan terminal scan status dan provenance.
4. Menulis MEDIA_ASSET_SCAN_COMPLETED AuditEvent.
5. Menulis media.asset.scan_state_changed.v1.
6. Menandai scan request sebagai PROCESSED.

Kegagalan transient dijadwalkan ulang dengan exponential backoff; setelah delapan attempt, message masuk DEAD_LETTER dan AuditEvent kegagalan dibuat. Jangan mengubah asset menjadi CLEAN secara manual untuk melewati scanner.

## Operasional fail-closed

Pada mode lokal, scanner ClamAV memerlukan `MEDIA_SCANNER_ADAPTER=clamav`, `MEDIA_SCANNER_DATABASE_URL`, `MEDIA_STORAGE_ADAPTER=local`, konfigurasi filesystem (`MEDIA_STORAGE_ROOT`, `MEDIA_STORAGE_SIGNING_KEY`, `MEDIA_STORAGE_PUBLIC_BASE_URL`), dan daemon ClamAV yang tersedia. Variant worker memerlukan `MEDIA_VARIANT_DATABASE_URL` serta filesystem yang sama. Cleanup worker juga memakai konfigurasi filesystem yang sama. Public read memerlukan `MEDIA_PUBLIC_READ_DATABASE_URL`; kegagalan koneksi atau ketidakcocokan publikasi/versi harus gagal tertutup. Cache invalidation eksternal tidak diperlukan pada mode lokal karena setiap request memeriksa PostgreSQL dan tidak di-cache.

Pada mode provider, pasangan database URL/gateway URL/API key scanner, variant, storage, dan public delivery harus lengkap sesuai worker yang diaktifkan. Public read gagal tertutup jika read database atau public delivery adapter tidak tersedia. Asset tetap PENDING_SCAN dan tidak boleh dipublikasikan atau diklaim sebagai CLEAN.

Role `media_delivery_manager`, `media_public_delivery`, dan `media_cleanup_worker` disiapkan terpisah untuk approval, public read, dan cleanup. Jangan memberikan role tersebut kepada scanner atau variant worker.

## Local filesystem media provisioning

<!-- consolidated-source: docs/operations/local-filesystem-media-storage.md -->

> Dipindahkan dari `docs/operations/local-filesystem-media-storage.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Penyimpanan Media Lokal

### Tujuan

Adapter filesystem menjadi pilihan penyimpanan media V1 untuk satu deployment NUN ADVENTURE. Implementasi adapter dan integrasi Media Runtime berada pada branch PR #137 dan belum tersedia pada `main` sebelum merge; deployment VPS/backup/restore belum dibuktikan. File disimpan pada direktori persisten VPS, bukan di direktori source code atau hasil build aplikasi.

### Konfigurasi

Aktifkan adapter dengan konfigurasi environment berikut:

- MEDIA_STORAGE_ADAPTER=local
- MEDIA_STORAGE_ROOT=/var/lib/zirocraft/media
- MEDIA_STORAGE_SIGNING_KEY: rahasia acak minimal 32 byte untuk menandatangani capability upload dan read.
- MEDIA_STORAGE_PUBLIC_BASE_URL: URL dasar backend sampai prefix global API, misalnya https://api.example.com/api/v1.

Jangan menyimpan signing key di repository. Gunakan secret environment deployment. Direktori media harus berada di persistent volume, dimiliki user proses backend, dan tidak boleh menjadi document root web server.

### Struktur file

```text
/var/lib/zirocraft/media/
└── private/
    ├── quarantine/
    │   └── <purpose>/<media-asset-id>
    └── derived/
        └── <media-asset-id>/<variant>
```

Semua file disimpan privat. Tidak ada folder media yang diekspos sebagai static directory oleh NestJS, Nginx, atau reverse proxy.

### Alur upload

1. CMS meminta upload intent melalui endpoint Admin yang sudah dilindungi session, permission, CSRF, dan idempotency.
2. Backend membuat capability bertanda tangan dengan masa berlaku mengikuti upload intent.
3. Browser mengirim raw file bytes menggunakan HTTP PUT ke endpoint internal backend. Capability hanya berlaku untuk satu storage key, tipe, ukuran, checksum, dan batas waktu.
4. Backend menulis ke file sementara, menghitung ukuran dan SHA-256 saat streaming, memeriksa signature awal JPEG/PNG, lalu memasang file dengan operasi create-only. File yang sudah ada tidak dapat ditimpa.
5. Endpoint completion memverifikasi ulang file yang tersimpan dan mem-pin object version berdasarkan SHA-256.

Capability tidak menggantikan otorisasi CMS. Capability hanya mengizinkan satu transfer byte ke satu objek karantina yang telah disetujui backend. Upload endpoint tidak menerima storage key dari browser.

### Pembacaan privat

Pembacaan menggunakan capability bertanda tangan yang singkat masa berlakunya dan menunjuk object version tertentu. Backend memeriksa ulang checksum dan tipe file sebelum mengalirkan byte. Respons menggunakan private, no-store, nosniff, dan no-referrer.

### Batas dan gerbang verifikasi

- Mode filesystem lokal mendukung scanner ClamAV, pemrosesan gambar JPEG/PNG menjadi dua variant PNG, dan public delivery melalui endpoint backend `GET /public/media/{mediaAssetId}/{profile}/{objectVersion}`. Setiap GET memeriksa ulang status publikasi, visibility, scan state, deletion latch, asosiasi owner yang sedang published, serta object version di PostgreSQL sebelum mengalirkan variant. Respons menggunakan `Cache-Control: private, no-store, max-age=0`, `Pragma: no-cache`, `Expires: 0`, dan `X-Accel-Expires: 0`; karena tidak ada cache publik yang diaktifkan, invalidasi gateway eksternal menjadi no-op pada mode lokal. Ini bukan bukti kesiapan produksi: backup/restore, reverse proxy, dan verifikasi VPS tetap wajib.
- File yang gagal validasi tetap tidak boleh dipublikasikan.
- Deployment wajib memastikan direktori berada di persistent disk dan memiliki permission yang tepat.
- Backup/restore direktori media harus diuji bersama database.
- Jangan menghapus file secara manual ketika masih direferensikan oleh database atau dilindungi Legal Hold.
- Uji restart proses, batas upload reverse proxy, kapasitas disk, dan pemulihan backup sebelum menerima upload produksi.
- Uji beban pemrosesan gambar hingga batas 40 MP dengan batch worker aktual (maksimal lima pesan paralel) pada kapasitas VPS yang dipilih. Pastikan konsumsi memori aman dan setiap pemrosesan selesai sebelum lease 90 detik berakhir; jika tidak, turunkan batch/concurrency atau tambahkan mekanisme lease renewal sebelum aktivasi. Jangan mengklaim kapasitas aman hanya dari unit test.

### Pemindaian antivirus lokal (ClamAV)

Untuk satu VPS yang menggunakan filesystem lokal, scanner dapat dijalankan melalui daemon ClamAV pada jaringan privat/loopback:

- MEDIA_SCANNER_ADAPTER=clamav
- MEDIA_STORAGE_ADAPTER=local
- MEDIA_CLAMAV_HOST=127.0.0.1 (default)
- MEDIA_CLAMAV_PORT=3310 (default)
- MEDIA_SCANNER_DATABASE_URL tetap wajib untuk menjalankan worker.

Mode ClamAV membaca objek karantina berdasarkan storage key dan object version yang sudah dipin backend. Ukuran maksimum mengikuti batas upload 10 MiB. Koneksi menggunakan protokol INSTREAM; daemon tidak perlu menerima URL atau path dari browser. Respons OK menjadi CLEAN, signature FOUND menjadi REJECTED. Kegagalan koneksi, timeout, ukuran, atau respons protokol tidak pernah dianggap CLEAN dan mengikuti retry worker.

Jalankan daemon pada host/jaringan privat dan jangan mengekspos port scanner ke internet. Pastikan signature database ClamAV diperbarui melalui mekanisme operasional host. Mode HTTP tetap tersedia dengan MEDIA_SCANNER_ADAPTER=http. Jangan mengaktifkan kedua mode sekaligus.

### Pembersihan media pada mode filesystem lokal

MediaCleanupWorker berjalan in-process pada API dan dapat menghapus objek melalui MediaStorageGateway lokal tanpa kredensial storage provider. Konfigurasikan `MEDIA_CLEANUP_DATABASE_URL` dengan login database capability `media_cleanup` yang dibatasi SQL grants/triggers; ini bukan proses atau service worker terpisah. Set `MEDIA_STORAGE_ADAPTER=local`. Pada mode lokal, `MediaPublicDeliveryGateway` tidak memanggil gateway invalidasi eksternal: setiap GET memeriksa PostgreSQL dan respons tidak boleh disimpan cache (`no-store`). Kredensial `MEDIA_STORAGE_GATEWAY_*` dan `MEDIA_PUBLIC_DELIVERY_GATEWAY_*` tidak diperlukan untuk jalur lokal. Pada mode provider, konfigurasi gateway storage dan public delivery tetap wajib; invalidasi harus diterima sebelum exact-version delete.

### Pemrosesan gambar lokal

Pada `MEDIA_STORAGE_ADAPTER=local`, MediaVariantWorker menggunakan decoder JavaScript `jpeg-js` dan `pngjs` tanpa layanan pemrosesan eksternal. Worker variant V1 berjalan in-process pada API, hanya aktif pada adapter filesystem lokal, dan memakai login database capability `MEDIA_VARIANT_DATABASE_URL`; login ini bukan service account untuk proses worker terpisah. Mode provider lain tetap ditahan sampai adapter pemrosesan dan storage yang sesuai tersedia. Sumber dibaca ulang berdasarkan object version dan checksum yang dipin. Header dimensi diperiksa sebelum decode; input dibatasi 10 MiB, dimensi maksimum 12.000 piksel per sisi, dan total maksimum 40 megapiksel. JPEG mengikuti EXIF orientation 1–8, lalu kedua format di-encode ulang sebagai PNG sehingga metadata sumber tidak ikut terbawa.

Worker membuat `PUBLIC_THUMBNAIL` maksimum 480 piksel dan `PUBLIC_DISPLAY` maksimum 1.280 piksel pada direktori privat `private/derived/`. Penulisan bersifat create-only. Retry menerima objek yang sudah ada hanya jika checksum dan ukuran byte sama persis; objek yang berbeda tidak pernah ditimpa. Metadata variant dicatat ke PostgreSQL setelah objek berhasil diverifikasi. Format hasil PNG sengaja dipilih agar deployment tidak memerlukan native image binary.
