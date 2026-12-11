# Audit Identity, Access Control, Audit Trail, dan Perlindungan Data

> Status: audit desain teknis V1; diperiksa kembali 11 Desember 2026. ZiroCraft menetapkan desain role/permission dan penegakannya; NUN memilih staf nyata yang menerima akses. Minimum retensi operasional data peserta setelah trip telah dikonfirmasi sebagai 12 bulan kalender; basis hukum formal, approver, durasi kategori finansial/khusus, dan lifecycle start untuk Booking tanpa trip tetap memerlukan persetujuan NUN/legal owner sebelum policy terkait ACTIVE. Field identitas peserta wajib sudah CONFIRMED pada Register Keputusan Bisnis. Audit ini tidak mengklaim runtime/schema Identity/Security sudah lengkap.

## 1. Ringkasan hasil

Fondasi schema memisahkan akun staf, pemesan publik, peserta, dan profil kru. RBAC dinormalisasi melalui Role/Permission, MFA/session terpisah, data identitas peserta dienkripsi, evidence archive dibatasi, dan audit/legal hold memiliki lifecycle sendiri.

Tidak ada perubahan tabel yang wajib untuk menutup audit arsitektur ini. Risiko tersisa berada pada implementasi authorization, key management, redaction, sensitive-read auditing, dan retention worker.

## 2. Identitas dan akun

- `users` adalah akun staf yang dapat masuk ke Admin Dashboard; `bookers` adalah identitas pemesan/customer publik; `booking_participants` adalah record peserta per Booking; `crew_profiles` adalah profil kru operasional.
- Crew profile tidak otomatis menjadi akun login. Akun staf yang juga kru menghubungkan user dan crew melalui assignment/relasi eksplisit.
- Status User V1: INVITED, ACTIVE, SUSPENDED, DISABLED. Login hanya untuk ACTIVE. Lockout sementara, MFA step-up, dan session revocation bukan status akun.
- Email login memakai `normalized_email` unik. Password disimpan sebagai password hash dengan algoritma modern; password tidak pernah dicatat pada AuditEvent/log.
- User yang memiliki referensi historis dinonaktifkan atau dianonimkan melalui proses terkontrol, bukan dihapus secara cascade.

## 3. RBAC dan otorisasi

- `roles`, `permissions`, `user_roles`, dan `role_permissions` adalah sumber RBAC ternormalisasi.
- Setiap request terlindungi wajib memeriksa User ACTIVE, session valid, permission, dan konteks resource di backend.
- Tidak ada implicit inheritance: CMS Editor tidak otomatis memiliki akses Finance, Payment Verification, PII peserta, evidence archive, audit, atau disclosure.
- Finance read tidak otomatis memberikan hak memverifikasi PaymentSubmission atau mengubah Booking/Payment.
- Permission sensitif harus dipisah secara granular, setidaknya untuk: melihat PII peserta, melihat identity reference lengkap, mengakses restricted evidence, mengungkap data, mengelola user/role/permission, membaca audit, membaca/mengelola Finance, memverifikasi pembayaran, dan mengelola refund.
- Permission code adalah kontrak teknis milik ZiroCraft. Pemetaan role awal (mis. Owner/Admin/Content Editor/Finance) adalah konfigurasi instalasi NUN; jangan menyamakan nama role dengan permission atau menanam pemeriksaan role langsung di domain.
- Perubahan role/permission assignment, privilege escalation, suspend/disable user, dan perubahan MFA harus menghasilkan AuditEvent.
- `roles.is_system` harus dihormati application service: role sistem tidak dapat dihapus/diubah sembarang melalui CRUD Admin. Perubahan role sistem hanya melalui deployment/migration terkontrol.

## 4. Session, MFA, dan recovery

- `sessions.token_hash` menyimpan hash token session, bukan bearer token plaintext. Session memiliki expiry dan revoked_at.
- Logout, suspend/disable user, reset credential, revoke MFA, dan incident response harus dapat mencabut session aktif melalui use case yang sesuai.
- MFA V1 menggunakan TOTP. `mfa_credentials.secret_ciphertext` harus dienkripsi di application layer menggunakan key yang dikelola KMS/secret manager; key tidak disimpan di database atau repository.
- MFA baru dianggap aktif setelah `verified_at` terisi. `revoked_at` menghentikan credential.
- Recovery code disimpan sebagai hash, hanya dapat dipakai sekali, dan konsumsi code dicatat. Recovery code tidak pernah dikirim ke AuditEvent atau log.
- Sensitive action menggunakan step-up authorization; daftar aksi dan freshness window dikelola security policy, bukan frontend.
- MFA TOTP secret, password hash, session token, API token, dan recovery code tidak boleh masuk payload Outbox, metadata AuditEvent, error logs, atau response API.

## 5. PII peserta dan identity reference

- Satu peserta memiliki `participant_reference` stabil dan unik yang tidak bergantung pada nama, NIK, Booking payment, atau transaksi.
- `booking_participants.identity_reference_ciphertext` menyimpan ciphertext; full NIK/identity reference bukan PK, FK, atau participant ID.
- Akses default Admin menampilkan data minimal/masked. Identity reference lengkap hanya tersedia melalui permission sensitif khusus dan harus mencatat alasan akses.
- `departure_history_participants` menyimpan snapshot participant_reference/booking_reference; tidak menyimpan nama, NIK, dokumen identitas, atau status kehadiran fisik.
- `participant_id` pada historical participant record boleh NULL setelah erasure/anonymization yang sah; snapshot operasional tidak boleh menjadi salinan identitas permanen.
- `special_notes` tidak boleh menjadi tempat bebas untuk data kesehatan atau informasi sensitif yang tidak diperlukan. Field tambahan hanya boleh dibuat bila tujuan, dasar pemrosesan, permission, dan retensinya jelas.
- Dokumen identitas yang memang diwajibkan oleh policy suatu instalasi disimpan di Restricted Evidence Archive, bukan MediaAsset publik atau AuditEvent. NUN V1 hanya mengumpulkan NIK yang diketik sebagai teks; tidak ada foto/scan KTP atau RestrictedEvidenceRecord KTP.

## 6. Restricted Evidence Archive

- `restricted_evidence_records` hanya menyimpan metadata dan opaque `storage_key`; binary berada pada private object storage.
- Object harus dienkripsi saat transit dan tersimpan; `encryption_key_reference` menunjuk key terkelola, bukan secret/key material.
- Record mengikat evidence ke participant/Booking seperlunya, `retention_policy_id`, `retention_basis`, dan `retained_until`.
- Evidence tidak pernah dapat diakses melalui public API atau media URL publik. Akses menggunakan authorized backend endpoint/short-lived delivery mechanism dan diaudit.
- Akses, download, ekspor, perubahan retention, legal hold, serta disclosure evidence ke pihak berwenang menghasilkan AuditEvent.
- Permintaan resmi pihak berwenang wajib diverifikasi kewenangan dan dasar hukumnya sebelum data diungkap. AuditEvent mencatat request reference, recipient authority, subject scope, legal basis reference, actor, waktu, dan outcome melalui metadata terstruktur yang disanitasi. Tidak ada pengungkapan otomatis.

## 7. AuditEvent

AuditEvent bukan operational history, Departure History, atau evidence archive. AuditEvent menjawab siapa melakukan apa, pada objek/subjek mana, kapan, dari request mana, dan dengan hasil apa.

- Setiap event baru menyimpan `actor_type` dan provenance yang valid: HUMAN mengikat `actor_user_id` dan melarang `actor_reference`; SYSTEM_WORKER/PROVIDER/BOOTSTRAP mewajibkan opaque nonblank `actor_reference` dan melarang `actor_user_id`. Historical rows tanpa `actor_user_id` tetap unattributed (nullable actor fields); migration hanya backfill HUMAN ketika `actor_user_id` membuktikan User. Event juga menyimpan action, entity_type/entity_id, optional subject_type/subject_id, request_id, outcome SUCCESS/DENIED/FAILED, reason/legal_basis_reference, source_ip/user_agent, dan before/after/metadata yang telah disanitasi.
- Catat perubahan role/permission, akses/ekspor PII, akses evidence, disclosure, Finance export/reconciliation, Payment verification/refund, perubahan policy, Legal Hold, dan aksi Admin sensitif.
- Sensitive read harus diaudit, bukan hanya INSERT/UPDATE/DELETE. Audit event untuk read tidak boleh berisi isi PII/evidence; cukup target, scope, purpose/reason, actor, outcome, dan correlation.
- `before_data`, `after_data`, dan `metadata` memakai allowlist field per event. Redaction dilakukan sebelum persistence; jangan mengandalkan masking UI.
- AuditEvent append-only dilindungi trigger database dan runtime DB role tanpa UPDATE/DELETE. Kegagalan pencatatan audit harus menghasilkan alert/controlled failure untuk aksi sensitif; jangan diam-diam mengabaikan audit failure.
- Pembacaan AuditEvent melalui `audit.read` juga merupakan akses sensitif: setiap request termasuk DENIED/FAILED wajib dicatat ke security-access telemetry terpisah, append-only, dan berisi actor, filter/scope allowlisted, request/correlation reference, waktu, serta outcome saja. Jangan menulis telemetry tersebut kembali sebagai AuditEvent (hindari recursive audit); jika telemetry tidak dapat dicatat, tolak pembacaan audit secara fail-closed. Telemetry tidak menyimpan event payload, PII, secret, atau hasil query.
- Audit log memiliki retention/access policy tersendiri dan hanya dapat dibaca role berizin.

## 8. Historical records, retensi, dan Legal Hold

Tiga lapisan data tetap dipisahkan:

1. Operational Database: data aktif untuk Booking, participant, payment, operasi, dan Finance.
2. Departure Historical Records: snapshot fakta Departure, manifest peserta terdaftar, dan operational facts.
3. Restricted Evidence Archive: dokumen/identity evidence terenkripsi yang masih memiliki dasar retensi.

- Data peserta disimpan selama diperlukan untuk administrasi, keselamatan, incident handling, dispute, dan kewajiban hukum yang relevan.
- Dokumen transaksi/keuangan mengikuti masa simpan yang berlaku untuk kategorinya; kewajiban retensi dokumen perusahaan tidak otomatis berarti seluruh PII peserta disimpan selamanya.
- Saat tujuan dan dasar retensi berakhir, data dihapus atau dianonimkan sesuai proses. Legal Hold OPEN menahan hanya subject yang terhubung; CLOSED melepas hold setelah penutupan tercatat.
- Retention policy ACTIVE wajib memiliki basis, approver, action, dan durasi. NUN telah menetapkan minimum operasional peserta sebesar `12 MONTH` kalender setelah TripExecution COMPLETED; ini bukan tanggal auto-delete. Basis hukum formal/approver, durasi kategori finansial dan kategori khusus, serta event start bagi Booking tanpa trip tetap menunggu NUN/legal owner. Tidak ada policy terkait yang boleh ACTIVE tanpa persetujuan tersebut.
- Retention worker harus memeriksa Legal Hold sebelum tindakan, membuat audit trail, menghapus object storage sesuai urutan, dan menangani backup melalui lifecycle backup terbatas. Backup bukan arsip permanen.
- RetentionSubject/RetentionAssignment/Outbox pada database aktif bukan satu-satunya recovery authority karena snapshot lama dapat menghilangkan perubahan setelah backup point. Recovery Control Journal independen juga mencakup Identity security state: session revocation, password/MFA credential generation, recovery-code consumption, accepted TOTP counter, User status, RBAC grant/revoke, Owner bootstrap/break-glass, AuditEvent ID/digest, dan Outbox command/dedup identity. Journal non-PII memakai write-ahead intent + DB commit marker; tidak menyimpan password/hash, token, MFA secret, recovery code, TOTP code, PII, provider payload, atau storage locator. Restore mencabut semua session termasuk MFA_PENDING, mencegah credential/counter rollback, merekonstruksi User/RBAC state, dan memverifikasi AuditEvent/Outbox sebelum membuka autentikasi/traffic.
- Legal Hold OPEN intent dan retention PREPARED dicatat sebelum mutasi; CLOSE hanya dianggap berlaku dengan post-commit marker dan DB subject-link yang cocok. Intent ambigu ditangani konservatif: revoke/disable/consume/OPEN menang; grant/reactivate/enroll/CLOSE tidak dianggap committed. Journal sequence/integrity failure, key loss, atau event yang tidak dapat direkonstruksi membuat instalasi quarantine/ON_HOLD; tidak ada auth atau destructive worker sampai rekonsiliasi selesai.
- Data yang telah dihapus permanen tidak dijanjikan dapat dipulihkan. Historical snapshot sengaja tidak menyimpan identitas langsung agar fakta perjalanan tetap ada tanpa mempertahankan PII yang tidak diperlukan.

## 9. Temuan dan kontrol implementasi

| Area | Status desain | Gerbang implementasi |
|---|---|---|
| Pemisahan User/booker/participant/crew | Siap | Auth service dan relasi domain |
| RBAC ternormalisasi | Siap | Permission catalog, role seed, authorization tests |
| Pemisahan CMS dan Finance | Siap | Negative tests untuk privilege escalation |
| Password login/session cookie | Implementasi awal | MFA challenge, rate limit, invitation/provisioning, dan integration tests |
| Hash/revocation session token | Implementasi awal | Secure cookie/session lifecycle tests dan revoke-all flows |
| RBAC guard | Fondasi tersedia | Permission catalog/seed, endpoint coverage, authorization tests |
| TOTP dan recovery code | Implemented on main via PR #29/#30; PostgreSQL replay/recovery/rate-limit tests passed in CI. Remaining production gates include Owner provisioning, broader session lifecycle, key management/restore drills, sensitive-read coverage, and full browser E2E | Operational key rotation/restore, Owner provisioning, session lifecycle, and broader browser/security evidence |
| Enkripsi identitas peserta | Siap secara desain | KMS envelope encryption dan key rotation |
| Audit sensitive read/disclosure | Siap secara kontrak | Audit interceptor/use case coverage |
| AuditEvent append-only | Trigger tersedia | Runtime DB grants dan tamper tests |
| Restricted Evidence Archive | Siap secara struktur | Private object storage, authorization, retention |
| Legal Hold/retention | Siap secara struktur | Retention worker, legal review, deletion propagation |
| Redaction audit data | Sanitizer dasar tersedia | Allowlist per event, request context, leak tests, dan runtime DB grants |

## 10. Materi onboarding dan legal-operasional yang masih diperlukan dari NUN

- Durasi retensi per kategori serta dasar hukum/operasional khusus yang wajib dipenuhi NUN.
- Penetapan staf nyata yang memerlukan permission sensitif Restricted Evidence (search metadata, metadata read, atau file read). Ini merupakan konfigurasi onboarding, bukan keputusan desain RBAC.
- Kewajiban dan kanal penanganan data-subject request atau permintaan data dari otoritas hanya jika diwajibkan oleh kebijakan/hukum yang berlaku; penanganan operasional tidak otomatis menjadi workflow Core V1.

Main sekarang memiliki login/logout/me berbasis session cookie, scrypt password hashing, hashed session token, permission guard, request ID, strict origin policy, AuditEvent writer, TOTP MFA, replay protection, recovery codes/rotation, step-up, dan PostgreSQL durable rate limiting (PR #29/#30; CI #181/#182 pada baseline sebelumnya). Ini belum siap production: initial Owner provisioning/invitation, password reset, full participant PII/Restricted Evidence encryption and authorization, sensitive-read coverage, runtime DB grants, CSRF/anti-CSRF verification, broader integration/browser E2E, key rotation/restore drills, and operational runbooks masih harus diselesaikan.


## Decision alignment

Setiap instalasi NUN memiliki tepat satu bootstrap Owner nyata; tidak ada akun dummy atau kredensial bawaan bersama. Owner mengelola akun staf setelah provisioning aman. Field identitas peserta wajib dan minimisasi data sudah ditetapkan pada [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md); NIK lengkap tidak boleh masuk audit/log biasa dan NUN V1 tidak mengumpulkan foto/scan KTP.
