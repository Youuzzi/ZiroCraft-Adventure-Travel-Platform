# Spesifikasi Runtime M3B2 — RefundPayoutException

> Status: persistence dan lifecycle backend M3B2 tersedia pada `main`. Integrasi proof upload/completion/scanning memakai shared Media Runtime yang tersedia pada `main` setelah PR #137 di-merge; verifikasi staging/VPS dan UI tetap terpisah. Dokumen ini tidak mengubah ownership Payment PAY-014 / PAY-REFUND-020..022 atau kontrak Finance read-only.

## 1. Batas domain

`RefundPayout` tetap satu-satunya payout canonical untuk satu Refund. `RefundPayoutException` mencatat transfer eksternal tambahan yang terbukti benar-benar keluar setelah payout canonical tercatat. Exception tidak membuat `RefundPayout` kedua dan tidak mengubah Refund dari `PAID`.

- Hanya exception `VERIFIED` yang merupakan typed exceptional cash-out source.
- Exception `PENDING_REVIEW` belum menjadi fakta uang.
- Exception `REJECTED` bukan fakta uang; payout attempt terkait ditutup sebagai `FAILED`.
- Payout attempt `EXTERNAL_DUPLICATE` sendiri bukan cash source; harus ada exception `VERIFIED` yang mengikatnya.
- M3C reconciliation membaca exception `VERIFIED` secara read-only; tidak ada mutasi Payment dari Finance.

## 2. State machine dan invariant

| Entitas | Transisi | Syarat |
|---|---|---|
| RefundPayoutAttempt | INSERT → `PENDING` | Percobaan baru selalu dimulai PENDING |
| RefundPayoutAttempt | `PENDING → UNKNOWN/FAILED/SUCCEEDED` | Hasil provider sesuai alur payout |
| RefundPayoutAttempt | `UNKNOWN → EXTERNAL_DUPLICATE` | Hanya setelah RefundPayoutException VERIFIED; external_reference sama dengan external_transfer_reference; payout_id tetap NULL |
| RefundPayoutAttempt | `UNKNOWN → FAILED/SUCCEEDED` | Hasil provider telah dipastikan |
| RefundPayoutException | INSERT → `PENDING_REVIEW` | Refund PAID, satu RefundPayout canonical ada, attempt UNKNOWN dan belum memiliki payout_id; transferred_at harus sesudah paid_at canonical |
| RefundPayoutException | `PENDING_REVIEW → VERIFIED` | Proof REFUND_PROOF sudah CLAIMED, CLEAN, RESTRICTED; verifier dan timestamp tersedia; attempt menjadi EXTERNAL_DUPLICATE |
| RefundPayoutException | `PENDING_REVIEW → REJECTED` | Proof dan keputusan ter-audit tersedia; attempt menjadi FAILED dengan failure reason |
| RefundPayoutException | terminal | Tidak dapat diedit atau dipindah ke keputusan terminal lain |

Database menegakkan:
- UNIQUE satu exception per payout attempt.
- UNIQUE tuple external provider + settlement account reference + external transfer reference.
- FK komposit untuk refund, payout attempt, currency, dan proof MediaAsset.
- Satu attempt PENDING/UNKNOWN per Refund.
- Append-only untuk exception dan payout attempt.
- Lock order Refund → attempt → exception → upload intent → MediaAsset.

## 3. API dan otorisasi

| API | Permission | Pengamanan | Bukti implementasi |
|---|---|---|---|
| `GET /admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.read` | Metadata rekening/reference termasking dan AuditEvent | `MAIN`: route/controller tersedia |
| `POST /admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.manage` | CSRF, fresh MFA step-up, Idempotency-Key, reason, AuditEvent | `MAIN`: route/controller dan service tersedia |
| `POST .../{exceptionId}/proof-upload-intents` | `payment.refund.payout.exception.manage` | CSRF, fresh MFA step-up, metadata file, intent REFUND_PROOF + RESTRICTED di private quarantine; kegagalan target merevoke intent dan mengantrekan cleanup | `MAIN`: create-intent route tersedia; target upload bukan bukti bahwa byte telah diterima atau dipindai |
| `POST .../{exceptionId}/proof-upload-intents/{uploadIntentId}/complete` | `payment.refund.payout.exception.manage` | CSRF, fresh MFA step-up; MediaRuntimeService memverifikasi byte/metadata melalui adapter storage yang aktif, mem-pin object version, mengubah intent menjadi UPLOADED, dan mengantrekan scan | `MAIN`: route/controller tersedia pada `main`; service meneruskan completion ke MediaRuntimeService untuk validasi object/metadata dan enqueue scan |
| `POST .../{exceptionId}/verify` | `payment.refund.payout.exception.manage` | CSRF, fresh MFA step-up, Idempotency-Key, proof CLEAN, verification reference, reason | `MAIN`: route/controller, service, dan Media Runtime tersedia; keputusan verify/reject tetap mensyaratkan proof berstatus CLEAN |
| `POST .../{exceptionId}/reject` | `payment.refund.payout.exception.manage` | CSRF, fresh MFA step-up, Idempotency-Key, proof CLEAN, reason | `MAIN`: route/controller, service, dan Media Runtime tersedia; keputusan verify/reject tetap mensyaratkan proof berstatus CLEAN |
| `GET .../{exceptionId}/proof` | `payment.refund.payout.exception.proof.read` | Fresh MFA step-up, reason, source-scope check, AuditEvent, no-store, signed read target terikat ke exact object version | `MAIN`: route/controller dan Media Runtime tersedia; staging/VPS, UI, dan E2E end-to-end tetap perlu diverifikasi |

Pada `main`, controller M3B2 menyediakan list, create exception, create proof upload intent, complete proof upload, verify/reject, dan read-proof. Completion meneruskan ke MediaRuntimeService untuk memverifikasi upload, mem-pin object version, dan mengantrekan scan. Keberadaan route/runtime backend tidak membuktikan UI, staging/VPS, atau workflow payout end-to-end telah siap.

`Idempotency-Key` wajib pada create, verify, dan reject. Replay dengan request hash sama mengembalikan hasil awal; key yang sama dengan payload berbeda ditolak. Mutasi menggunakan transaction DB yang sama untuk perubahan state dan AuditEvent.

## 4. Kontrak Media privat

Domain Payment tidak memilih vendor storage. Proof RefundPayoutException menggunakan `MediaStorageGateway` yang sama dengan shared Media Runtime; tidak ada adapter storage khusus Refund:

### Membuat target upload

`MediaStorageGateway.createUploadTarget(...)` melalui adapter aktif. Pada NUN V1 (`MEDIA_STORAGE_ADAPTER=local`), `LocalFilesystemStorageAdapter` menerbitkan capability HMAC berumur pendek dan URL backend `/internal/media-storage/uploads`; `MEDIA_STORAGE_GATEWAY_URL` tidak diperlukan. Pada mode provider, gateway eksternal menerima `POST /v1/upload-targets`.

Request JSON:
- `storageKey`: key opaque yang dibuat server.
- `mimeType`, `sizeBytes`, `checksumSha256`: metadata file.
- `expiresAt`: batas waktu intent (15 menit).

Target upload mengembalikan `method` (`PUT` atau `POST`), `url`, `headers`, dan `expiresAt`. Mode lokal menggunakan `PUT` dengan header `content-type` serta `x-media-upload-capability`; mode provider mengembalikan method/header capability yang tervalidasi oleh MediaStorageGateway. Browser mengirim raw bytes, tanpa cookie/session/CSRF aplikasi.

### Membuat target baca

`MediaStorageGateway.createReadTarget(...)` melalui adapter aktif. Mode lokal menandatangani capability read dan mengarahkannya ke backend; mode provider memanggil `POST /v1/read-targets`.

Request JSON memuat `storageKey` dan `expiresAt` (maksimum 60 detik). Response memuat URL HTTPS dan waktu kedaluwarsa. URL tidak disimpan atau dicatat pada AuditEvent/log. Storage key tidak pernah dikembalikan ke caller.

Pada mode provider, request gateway memakai `Authorization: Bearer {MEDIA_STORAGE_GATEWAY_API_KEY}`, menolak redirect, mewajibkan HTTPS (HTTP loopback hanya untuk test), dan gagal tertutup jika gateway tidak tersedia atau response/expiry tidak valid. Pada mode lokal, capability ditandatangani server menggunakan `MEDIA_STORAGE_SIGNING_KEY`; tidak ada credential gateway eksternal. Kedua mode gagal tertutup jika target/expiry tidak valid.

### Batas SG-008

M3B2 membuat metadata MediaAsset dan upload intent serta memperoleh target upload. Shared SG-008 Media Runtime bertanggung jawab atas completion upload, verifikasi byte/object version/checksum, malware scanning, dan transisi intent menjadi UPLOADED serta MediaAsset menjadi CLEAN. Jalur local filesystem + ClamAV telah tersedia pada `main` setelah PR #137 di-merge; staging/VPS dan E2E end-to-end tetap perlu diverifikasi. Sebelum kondisi UPLOADED + CLEAN terpenuhi, verify/reject ditolak. Target URL yang berhasil dibuat bukan bukti upload/scanning selesai.

## 5. Acceptance dan test evidence

- Migration PostgreSQL menambah table, typed proof target, unique/FK/check constraints, dan state guards.
- Schema catalog assertions memeriksa object M3B2.
- PostgreSQL behavior test memeriksa duplicate transfer identity, satu active attempt, larangan direct EXTERNAL_DUPLICATE, VERIFIED/REJECTED, terminal immutability, canonical payout tetap tunggal, dan Refund tetap PAID.
- Service tests memeriksa create, verify, reject, proof upload/read, masked metadata, AuditEvent, dan idempotency paths.
- Rush CI harus lulus pada exact PR head sebelum merge.

M3C typed reconciliation merupakan paket domain terpisah dan persistence/service subset-nya sudah tersedia pada `main`; M3D Finance export tetap scope terpisah yang belum boleh dianggap tersedia. SG-008 completion/scanning adalah shared Media Runtime yang sudah terintegrasi ke jalur proof M3B2 pada `main` setelah PR #137, bukan pekerjaan completion/scanning baru di dalam M3B2.
