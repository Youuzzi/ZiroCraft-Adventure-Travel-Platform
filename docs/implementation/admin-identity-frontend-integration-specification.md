# Spesifikasi Integrasi Frontend Admin — Identity, Session, dan Staff Lifecycle V1

> Status: kontrak integrasi frontend target; Admin frontend belum dianggap tersedia pada baseline `main`. Invitation/password-reset backend tersedia pada `main` melalui PR #131; IAM-014 role catalog/assignment read dan grant/revoke ADMIN serta First Owner bootstrap command berada pada branch PR #137 dan belum merge. UI Admin, provisioning deployment, serta E2E tetap pekerjaan terpisah. Dokumen ini mendefinisikan perilaku UI untuk autentikasi staf dan pengelolaan identitas. Semua route di bawah menggunakan base path `/api/v1` yang ditetapkan pada Kontrak API V1. Kontrak API, security specification, authorization matrix, dan use-case catalog tetap menjadi sumber kebenaran untuk DTO, permission, state transition, serta transaksi.

## 1. Otoritas dan batas

- [Kontrak API V1](../api/api-contracts-v1.md)
- [Kontrak Autentikasi dan Otorisasi Admin API](../api/authentication-and-authorization.md)
- [Spesifikasi Implementasi Identity dan Security V1](./identity-security-implementation-specification.md)
- [Matriks Otorisasi Backend](./backend-authorization-matrix.md)
- [Katalog Use Case Backend](./backend-use-case-catalog.md)
- [Spesifikasi Pengujian Backend](./backend-testing-specification.md)

Frontend hanya menyajikan aksi yang diizinkan oleh effective permission dari `GET /api/v1/auth/me`. Menyembunyikan tombol bukan kontrol keamanan; backend tetap memvalidasi session, status User, permission, target scope, step-up, dan state transition.

Dokumen ini tidak mengaktifkan endpoint target, mengubah role catalog, atau memberi otorisasi implementasi runtime.

## 2. Prinsip integrasi bersama

- Gunakan first-party HttpOnly, Secure, SameSite session cookie; jangan membaca atau menyimpan session token pada JavaScript, localStorage, sessionStorage, analytics, atau error reporting.
- Setiap mutasi cookie-authenticated wajib mengirim credentials, header `X-CSRF-Token`, dan exact Origin/Referer allowlist. `POST /auth/login` mengembalikan `csrfToken` no-store yang terikat pada cookie session baru (full atau `MFA_PENDING`). TOTP/recovery challenge mengirim token tersebut; setelah sukses, server merotasi/mempromosikan session cookie dan mengembalikan token baru. `GET /auth/me` mengembalikan token aktif no-store agar UI dapat pulih setelah reload. Token disimpan hanya di memory dan konsisten untuk cookie session yang sama sehingga tab paralel tidak saling membatalkan; jangan menaruh token di URL, persistent storage, analytics, logs, atau error reporting. Jangan menggunakan token lintas session.
- Gunakan response server sebagai sumber kebenaran untuk session, MFA state, effective permissions, status User, invitation state, dan hasil mutasi.
- Jangan menyimpan password, invitation token, reset token, TOTP secret, recovery code, atau response sensitif pada log, analytics, browser storage, telemetry, atau URL yang menetap.
- Semua mutasi menggunakan Idempotency-Key bila diwajibkan kontrak. Retry hanya memakai key dan payload logis yang sama; key sama dengan payload berbeda harus ditampilkan sebagai konflik, bukan diulang otomatis.
- Tampilkan hasil hanya setelah server mengonfirmasi. Tangani 401, 403, 409, 422, dan 429 sesuai error envelope standar tanpa menampilkan stack trace/provider detail.
- Setelah password change/reset atau revoke session, jangan menganggap session lama masih berlaku. Bersihkan state UI lokal dan minta login kembali bila response menyatakan session saat ini dicabut.

## 3. Login, MFA, dan session

### 3.1 Login

1. Form login mengirim email dan password ke `POST /api/v1/auth/login` dengan credentials dan exact Origin; tidak ada `X-CSRF-Token` sebelum session ada.
2. Response no-store menetapkan HttpOnly session cookie dan mengembalikan `csrfToken` yang terikat pada cookie tersebut, termasuk jika statusnya `MFA_PENDING`; simpan token hanya di memory.
3. Bila server mengembalikan status MFA challenge, UI hanya menampilkan langkah verifikasi MFA dan tidak membuka Admin Dashboard.
4. Bila MFA tidak diwajibkan untuk akun tersebut, UI mengikuti status autentikasi yang diberikan server.
5. Jangan mengasumsikan login berhasil hanya karena kredensial telah dikirim.
6. Setelah reload, panggil `GET /api/v1/auth/me` dan ambil `csrfToken` no-store untuk cookie session yang sedang aktif.

### 3.2 MFA challenge

- TOTP dikirim ke `POST /api/v1/auth/mfa/verify`; recovery code ke `POST /api/v1/auth/mfa/recovery`; keduanya menyertakan `X-CSRF-Token` dari response login.
- Challenge terikat pada session `MFA_PENDING`; UI tidak menyimpan secret atau recovery code setelah submit.
- Response sukses merotasi/mempromosikan session cookie dan mengembalikan `csrfToken` baru untuk full session; ganti token memory secara atomik sebelum memanggil Admin APIs.
- Recovery code bersifat single-use. Setelah digunakan, tampilkan hasil server tanpa mengungkap ulang kode.
- Rate limit 429 dan `Retry-After` harus ditampilkan sebagai batas percobaan, bukan alasan untuk melakukan retry otomatis.

### 3.3 MFA enrollment dan step-up

- Enrollment memanggil `POST /api/v1/auth/mfa/enroll`, lalu verifikasi melalui `POST /api/v1/auth/mfa/enroll/verify`.
- Secret/otpauth URI hanya ditampilkan pada proses enrollment saat server mengembalikannya; beri instruksi penyimpanan aman dan jangan kirim ke telemetry.
- Recovery codes hanya ditampilkan sekali setelah enrollment berhasil. UI harus memperingatkan bahwa kode tidak dapat diminta ulang.
- Rotation dilakukan oleh current user melalui `POST /api/v1/auth/mfa/recovery/rotate`; UI meminta fresh TOTP step-up pada session yang sama, menampilkan set baru hanya sekali setelah server sukses, dan memperingatkan bahwa semua recovery code lama yang belum dipakai langsung tidak berlaku. Tidak ada target user ID atau aksi Admin untuk merotasi recovery code orang lain.
- Aksi yang memerlukan fresh TOTP step-up meminta kode melalui `POST /api/v1/auth/mfa/step-up` pada session yang sama. Step-up tidak boleh disubstitusi oleh flag frontend atau autentikasi ulang yang tidak sesuai kontrak.

## 4. Password recovery dan change

### 4.1 Self-service reset

1. Form meminta email dan mengirim `POST /api/v1/auth/password/reset/request`.
2. Selalu tampilkan pesan generik yang sama, terlepas dari apakah akun ditemukan, aktif, atau memenuhi syarat. Jangan mengungkap keberadaan akun.
3. Email reset hanya dikirim untuk User ACTIVE dengan email terverifikasi; UI tidak mengirim password melalui email.
4. Link email membawa token pada URL fragment (bukan query string). Halaman membaca token dari fragment, segera membersihkan fragment dari address bar/history, lalu mengirim `token` serta `newPassword` ke `POST /api/v1/auth/password/reset/confirm` melalui HTTPS POST body.
5. Token tidak boleh dimasukkan ke analytics, log, error report, referrer, atau persistent browser storage. Jangan meneruskan token ke URL baru atau third-party origin.
6. Validasi client untuk kenyamanan harus mengikuti kebijakan server: panjang 12–128 karakter, tanpa pemotongan diam-diam. Server tetap otoritatif.
7. Setelah sukses, seluruh session dicabut, MFA tetap aktif, dan UI mengarahkan pengguna untuk login ulang. Jangan melakukan auto-login.

Token delivery dan handoff browser harus memakai mekanisme secure delivery yang ditetapkan backend; jangan membuat pola URL/token alternatif di frontend.

### 4.2 Change own password

- Hanya tersedia untuk current user pada session aktif; tidak ada UI atau endpoint untuk mengganti password staf lain.
- Kirim `currentPassword`, `newPassword`, dan Idempotency-Key ke `POST /api/v1/auth/password/change`.
- Bila MFA aktif, minta fresh TOTP step-up dari session yang sama.
- Setelah berhasil, seluruh session user dicabut dan cookie saat ini dibersihkan; UI kembali ke halaman login.

## 5. Staff directory dan invitation

### 5.1 Staff directory

- `GET /api/v1/admin/users` hanya dipanggil jika effective permission memuat `identity.user.read`.
- Filter dan pagination harus menggunakan allowlist server; tampilkan data minimum seperti identitas kerja, status, dan metadata yang memang diizinkan.
- Jangan menampilkan password/hash, session identifier/token, MFA secret, recovery code, invitation/reset token, atau detail credential.
- Status yang ditampilkan mengikuti enum lifecycle: `INVITED`, `ACTIVE`, `SUSPENDED`, `DISABLED`.

### 5.2 Create, resend, dan revoke invitation

- Create: `POST /api/v1/admin/users/invitations` dengan `email`, optional `displayName`, `reason`, dan Idempotency-Key.
- Resend: `POST /api/v1/admin/users/{userId}/invitations/resend` dengan `reason` dan Idempotency-Key.
- Revoke: `POST /api/v1/admin/users/{userId}/invitations/revoke` dengan `reason` dan Idempotency-Key.
- Ketiga operasi memerlukan `identity.user.invite` dan fresh TOTP step-up. UI tidak boleh mengirim role atau arbitrary permissions pada invitation payload.
- Role grant adalah alur terpisah. UI hanya menawarkan role yang backend izinkan melalui delegation policy; jangan menebak dari nama role.
- Resend menggugurkan invitation outstanding sebelumnya. UI harus menampilkan hasil token/delivery secara aman tanpa pernah menampilkan token plaintext kepada Admin.
- Invitation acceptance: penerima mengirim token dan password ke `POST /api/v1/auth/invitations/accept`. Token single-use, expiry-bound, dan email-bound. Sukses mengaktifkan User setelah password setup dan verifikasi email dalam transaksi server.

## 6. Staff lifecycle dan session revocation

Semua aksi di bagian ini memerlukan reason, Idempotency-Key, fresh TOTP step-up dari session actor yang sama, permission, scope, dan konfirmasi UI yang jelas.

| Aksi | Endpoint | Permission | Perilaku yang harus ditampilkan |
|---|---|---|---|
| Suspend | `POST /api/v1/admin/users/{userId}/suspend` | `identity.user.manage` | ACTIVE→SUSPENDED; semua session target termasuk MFA_PENDING dicabut |
| Reactivate | `POST /api/v1/admin/users/{userId}/reactivate` | `identity.user.manage` | Hanya SUSPENDED→ACTIVE; session lama tidak dipulihkan |
| Disable | `POST /api/v1/admin/users/{userId}/disable` | `identity.user.manage` | ACTIVE/SUSPENDED→DISABLED terminal; semua session dicabut |
| Revoke all sessions | `POST /api/v1/admin/users/{userId}/sessions/revoke-all` | `identity.session.revoke` | Mencabut semua session target user lain, termasuk MFA_PENDING |

- Jangan tampilkan aksi suspend/disable untuk current user; backend tetap menolak self-suspend/self-disable.
- Jangan tampilkan reactivation untuk DISABLED; status DISABLED terminal.
- Setelah mutasi sukses, refresh staff record dan permission-aware view dari server.
- UI tidak boleh menjanjikan pemulihan session, cookie, MFA challenge, atau device lama setelah reactivation.

## 7. RBAC grant/revoke

- Baca katalog melalui `GET /api/v1/admin/roles` dan grant aktif melalui `GET /api/v1/admin/users/{userId}/roles`.
- Grant/revoke memakai endpoint `/api/v1/admin/users/{userId}/roles/{roleCode}/grant` dan `/revoke`.
- Memerlukan `identity.role.manage`, fresh step-up, reason, Idempotency-Key, target user lain, role delegable, dan delegation ceiling yang diperiksa backend.
- UI tidak boleh menyediakan editor role catalog atau role-permission mapping. Keduanya deployment-managed.
- Setelah revoke, refresh effective permission dan tampilkan perubahan berdasarkan response server; backend wajib membuat revoke efektif pada request berikutnya.

## 8. Owner bootstrap dan recovery privileged terakhir

- First Owner tidak dibuat dari UI publik, Admin Dashboard, atau generic invitation form. Bootstrap dilakukan melalui deployment command ZiroCraft tanpa HTTP endpoint.
- Setelah invitation diterima, Owner hanya dapat mengakses enrollment/verifikasi MFA dan session/logout sampai TOTP terverifikasi; privileged access tetap ditolak sebelum MFA aktif.
- Last privileged operator recovery adalah prosedur deployment break-glass dua orang yang disetujui terpisah; bukan tombol Admin, API, password reset, atau MFA bypass.
- Admin-assisted MFA recovery tetap policy gate; jangan menampilkan aksi reset MFA staf sampai kebijakan independen dan endpoint disetujui.

## 9. Acceptance checklist frontend

| ID | Skenario | Hasil wajib |
|---|---|---|
| FEA-IAM-001 | Login dengan MFA aktif | Dashboard tidak terbuka sebelum challenge berhasil |
| FEA-IAM-002 | Password reset request untuk email ada/tidak ada | Pesan UI generik identik; tidak ada account enumeration |
| FEA-IAM-003 | Password reset berhasil | Session dicabut; MFA tetap aktif; login ulang diwajibkan |
| FEA-IAM-004 | Invitation create/resend/revoke | Aksi permission-gated, step-up, reason, dan idempotency; token tidak terekspos |
| FEA-IAM-005 | Invitation acceptance | Token invalid/expired/replayed ditolak; tidak ada password via email |
| FEA-IAM-006 | Suspend/disable/revoke sessions | UI mengonfirmasi dampak; refresh state; tidak menganggap session lama valid |
| FEA-IAM-007 | Reactivate | Hanya SUSPENDED yang dapat diaktifkan; session lama tidak dipulihkan |
| FEA-IAM-008 | RBAC grant/revoke | Hanya role delegable; tidak ada editor catalog; perubahan berasal dari server |
| FEA-IAM-009 | Last Owner / MFA recovery | Tidak ada UI bypass atau endpoint yang tidak disetujui |
| FEA-IAM-010 | 401/403/409/422/429 | Error aman, dapat ditindaklanjuti, tanpa secret/PII mentah |
| FEA-IAM-011 | Staff directory read | Filter/pagination allowlist; lifecycle status tampil; credential dan PII tidak perlu tidak pernah dirender |

Acceptance checklist ini melengkapi, bukan menggantikan, backend test IAM-PASS, IAM-BOOT, IAM-LIFE, IAM-SESSION, IAM-RBAC, dan IAM-MFA-ADMIN.

## 10. Batas implementasi

Seluruh route invitation, password recovery/change, staff lifecycle, session revoke-all, dan Admin RBAC yang belum tersedia pada `main` tetap target contract. UI tidak boleh menganggapnya dapat dipanggil sebelum backend, migration, secure delivery, authorization, audit, dan integration tests tersedia. Dokumen ini tidak mengubah baseline runtime.
