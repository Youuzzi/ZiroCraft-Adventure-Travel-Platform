# Backup dan Recovery

> Cakupan kontrak: Backup/Recovery V1 mencakup recovery set PostgreSQL + Media Storage terenkripsi, verifikasi integritas artifact, prosedur restore/quarantine, serta target pengembangan backup terjadwal, off-site copy, dan controlled restore. Perintah manual `backup:runtime create` dan `backup:runtime verify` didefinisikan pada §11 sebagai kemampuan CLI lokal; keberadaan command tidak menyatakan backup production atau restore drill telah dibuktikan. Provider hosting, penyimpanan off-site, jadwal, retensi backup, RPO, dan RTO harus ditetapkan melalui keputusan deployment.

## 1. Tujuan dan batas

Backup & Recovery melindungi ketersediaan data dan memungkinkan satu instalasi dipulihkan setelah kehilangan server, kerusakan database, kegagalan media storage, kesalahan operator, atau insiden keamanan.

Target desain V1 mencakup backup terjadwal, salinan off-site, verifikasi backup, manual export melalui Admin CMS, serta restore terkendali dengan pemeriksaan pasca-restore. Setiap kemampuan harus dibuktikan sesuai acceptance dan deployment gate; status implementasi aktual dicatat hanya pada Implementation Progress. V1 **tidak membangun Recovery Control Journal (RCJ) independen** dan tidak mengklaim dapat merekonstruksi otomatis seluruh perubahan keamanan yang terjadi setelah titik backup.

Backup bukan audit log, bukan arsip permanen untuk data yang telah dihapus, dan bukan pengganti kebijakan retensi/legal hold.

## 2. Cakupan backup

Setiap instalasi memiliki backup terpisah yang mencakup:

1. **PostgreSQL** — dump/snapshot konsisten untuk database instalasi, termasuk schema, data, migration state, dan metadata yang diperlukan untuk restore.
2. **Media Storage** — file sumber dan varian media yang masih menjadi bagian dari data aktif, termasuk manifest object/version/checksum yang diperlukan untuk memverifikasi referensi.
3. **Recovery manifest** — identitas instalasi, waktu/titik backup, versi aplikasi/schema, cakupan database dan media, format, checksum, encryption key version reference, serta hasil verifikasi. Manifest tidak berisi secret atau PII yang tidak diperlukan.

Database dan media harus dicadangkan sebagai satu recovery set yang dapat direkonsiliasi. Jika provider tidak mendukung snapshot serentak, manifest harus mencatat titik waktu/cakupan masing-masing dan restore wajib memeriksa split-point secara eksplisit.

## 3. Automatic Backup dan off-site copy

- Backup berjalan otomatis sesuai jadwal yang ditetapkan saat deployment berdasarkan RPO, ukuran data, kapasitas, biaya, dan kemampuan provider. Jadwal final tidak diasumsikan sebelum keputusan deployment.
- Backup PostgreSQL dan Media Storage dijalankan per instalasi; tidak ada backup lintas klien.
- Backup dienkripsi saat transit dan tersimpan. Kredensial backup dan key/encryption material dikelola terpisah dari database runtime.
- Salinan off-site disimpan di failure domain terpisah dari VPS utama. Penyimpanan di direktori lain pada VPS yang sama bukan off-site backup.
- AWS bukan persyaratan. Provider dapat berupa object storage atau layanan backup lain yang memenuhi durability, access control, encryption, dan restore requirements.
- Proses backup memiliki timeout, retry terbatas, idempotency, kapasitas/ruang yang dipantau, dan alert untuk kegagalan atau backup yang melewati freshness target.
- Backup yang gagal atau belum diverifikasi tidak boleh ditampilkan sebagai backup siap-restore.

## 4. Backup verification

Verifikasi minimum:

- Proses menghasilkan artifact dan manifest yang lengkap.
- Checksum/ukuran dan encryption metadata cocok.
- Database dump dapat dibaca dan lolos pemeriksaan format/integritas.
- Media manifest menunjuk object/version yang tersedia dan checksum dapat diverifikasi.
- Recovery set database/media memiliki installation reference yang sama.
- Restore drill berkala membuktikan artifact benar-benar dapat dipulihkan; status backup sukses saja bukan bukti restore berhasil.

Hasil verifikasi, waktu, versi, ukuran, dan alasan kegagalan dicatat dalam backup history. Status tidak boleh disimpulkan dari keberadaan file semata.

## 5. Manual Export melalui Admin CMS

Target System Backup pada Admin CMS menyediakan permintaan export database bagi Owner yang berwenang setelah fitur CMS backup/export diimplementasikan dan diaktifkan.

- CMS meminta backend membuat export; database credential dan proses dump tidak pernah dijalankan di browser.
- Backend membuat artifact terenkripsi atau protected export, memverifikasi hasilnya, lalu menyediakan download terbatas dan berumur pendek.
- Aksi export memerlukan autentikasi aktif, permission Owner khusus, step-up MFA/reason sesuai security policy, rate limit, dan AuditEvent.
- Download tidak boleh membuat permanent public URL. Link/token bersifat short-lived, single-purpose, dan tidak dicatat pada log.
- File export mengandung data sensitif; akses, penyimpanan lokal, dan penghapusan salinannya menjadi tanggung jawab Owner sesuai kebijakan.
- Manual export adalah pelengkap, bukan pengganti automatic backup atau off-site copy.
- V1 tidak menyediakan upload file backup dan tombol restore bebas dari CMS.

## 6. Admin CMS — System Backup

Jika fitur System Backup CMS diaktifkan, CMS hanya menampilkan informasi yang disediakan backend dan tidak menjalankan backup sendiri.

### Database Backup
- Status backup PostgreSQL terakhir.
- Jadwal/konfigurasi backup yang aktif.
- Waktu terakhir, ukuran, dan hasil verifikasi.

### Media Backup
- Status backup Media Storage terakhir.
- Waktu terakhir, ukuran/cakupan, dan hasil verifikasi.

### Manual Export
- Owner dapat meminta export database.
- CMS menampilkan status pekerjaan dan menyediakan download ketika artifact sudah diverifikasi.
- Kegagalan export ditampilkan tanpa membocorkan detail internal atau secret.

### Backup History
- Waktu mulai/selesai.
- Jenis dan cakupan backup.
- Status: RUNNING, SUCCEEDED, FAILED, atau VERIFICATION_FAILED.
- Ukuran dan checksum/manifest reference yang aman untuk ditampilkan.
- Lokasi/tujuan penyimpanan dalam bentuk label aman, bukan credential, bucket secret, atau storage key.
- Hasil verifikasi dan alasan kegagalan yang telah disanitasi.

CMS tidak menampilkan database connection string, storage locator, encryption key, credential, atau raw backup manifest sensitif.

## 7. Controlled Restore

Restore adalah prosedur operasional oleh operator deployment yang berwenang, bukan tindakan mandiri melalui tombol CMS.

1. Nyatakan insiden dan identifikasi installation reference.
2. Hentikan API ingress, autentikasi, public session establishment, dan seluruh worker yang dapat mengubah data atau mengirim side effect.
3. Pilih recovery set database dan media yang telah diverifikasi; catat titik waktu, versi schema/aplikasi, dan perkiraan kehilangan data.
4. Pulihkan database dan media ke lingkungan/volume terisolasi. Jangan menimpa satu-satunya salinan data yang masih sehat.
5. Jalankan migration compatibility dan pemeriksaan schema sebelum API dibuka.
6. Jalankan Post-Restore Verification pada bagian 8.
7. Operator mencatat bukti, keputusan, pengecualian, dan persetujuan membuka kembali layanan.

Jika sumber data tepercaya untuk merekonsiliasi perubahan setelah backup tidak tersedia, layanan tetap dikarantina sampai Owner/operator memutuskan pemulihan alternatif yang dapat dipertanggungjawabkan. Tidak boleh mengklaim bahwa snapshot lama memuat perubahan setelah snapshot.

## 8. Post-Restore Verification dan quarantine

Setelah restore, instalasi berada pada mode quarantine/non-public. Autentikasi Admin, public session establishment, dan worker bisnis/destruktif tetap dihentikan sampai pemeriksaan selesai.

Pemeriksaan minimum:

- **Installation/schema:** identitas instalasi, database target, migration state, versi aplikasi, dan konfigurasi environment cocok.
- **Secrets/keys:** key version yang diperlukan tersedia dan dapat digunakan; tidak ada secret dari environment lain.
- **Sessions:** seluruh session hasil restore dianggap tidak tepercaya. Operator melakukan invalidasi global melalui mekanisme deployment yang tersedia (termasuk rotasi session-signing/encryption secret bila sesuai implementasi) sebelum autentikasi dibuka.
- **Owner/Identity/RBAC/MFA:** status Owner, akun privileged, role assignment, dan MFA diverifikasi menggunakan sumber operasional tepercaya yang tersedia. Jika ada ketidakpastian, akses privileged tetap ditolak dan pemulihan akun dilakukan melalui prosedur deployment terverifikasi; jangan mengaktifkan default password, bypass MFA, atau menganggap snapshot sebagai bukti state terkini.
- **AuditEvent/Outbox:** periksa integritas record yang tersedia dan status command eksternal. Jangan mengirim ulang command ambigu tanpa rekonsiliasi provider/target; cegah duplicate side effect.
- **Media:** cocokkan database references, manifest, object versions, checksum, publikasi, dan deletion latch. Objek yang hilang/berbeda atau status yang ambigu tidak boleh dipublikasikan.
- **Legal Hold/retention/erasure:** verifikasi status menggunakan sumber tepercaya di luar snapshot bila tersedia. Bila status hold atau penghapusan tidak dapat dipastikan, tahan subject terkait dan nonaktifkan tindakan destruktif/retention worker sampai review selesai. Snapshot lama tidak membuktikan bahwa tidak ada hold atau deletion request yang dibuat setelah backup.
- **External providers:** verifikasi status pembayaran, refund, notifikasi, dan side effect yang mungkin terjadi setelah backup sebelum Outbox/worker dilanjutkan.

Traffic dibuka kembali hanya setelah seluruh pemeriksaan wajib lulus dan operator mencatat persetujuan. Jika bukti tidak cukup, pertahankan quarantine dan eskalasi; jangan mengubah ketidakpastian menjadi status sukses.

## 9. Batas jaminan V1 tanpa RCJ

- V1 tidak memiliki append-only security journal independen, write-ahead journal protocol, atau sumber replay otomatis untuk seluruh mutasi Identity/Legal Hold/Retention setelah backup point.
- Backup off-site melindungi salinan data dari kegagalan VPS, tetapi tidak dengan sendirinya mencegah rollback perubahan yang terjadi setelah backup.
- AuditEvent yang hanya berada dalam database yang dipulihkan dapat ikut kembali ke snapshot lama. Karena itu, AuditEvent bukan bukti independen atas seluruh aktivitas pasca-backup.
- Session invalidation, verifikasi Owner/RBAC/MFA, Outbox/provider reconciliation, dan Legal Hold/retention review merupakan langkah operasional pasca-restore. Bila tidak ada sumber tepercaya untuk memastikannya, layanan atau operasi terkait tetap dikarantina.
- V1 tidak menjanjikan zero data loss, automatic security-state reconstruction, atau immediate deletion dari backup immutable.
- RPO, RTO, jadwal, retensi backup, dan restore drill ditetapkan saat deployment dan disetujui Owner sebelum go-live.

## 10. Batas tanggung jawab

| Kemampuan | Backend/infrastruktur | Admin CMS |
|---|---|---|
| Automatic PostgreSQL backup | Menjalankan | Menampilkan status |
| Automatic Media Storage backup | Menjalankan | Menampilkan status |
| Off-site copy | Menjalankan/memverifikasi | Menampilkan status |
| Backup verification | Menjalankan | Menampilkan hasil |
| Manual database export | Membuat dan mengamankan artifact | Meminta dan mengunduh |
| Backup history | Menyediakan metadata | Menampilkan |
| Controlled restore | Operator menjalankan runbook | Tidak ada tombol restore bebas |
| Post-Restore Verification | Menjalankan pemeriksaan + operator sign-off | Menampilkan status bila tersedia |

## 11. Runtime lokal tahap pertama

Dari root repository, jalankan command package-specific melalui Rush dengan berpindah ke folder package API: `cd apps/api`, lalu `rushx backup:runtime -- create` atau `rushx backup:runtime -- verify <absolute-backup-set-directory>`. Implementasi command berada pada `apps/api/src/commands/backup-runtime.ts`; gunakan Rush sebagai orchestrator workspace, bukan `pnpm --filter` langsung.

- `create` menjalankan `pg_dump` format custom untuk database instalasi dan `tar` untuk direktori `MEDIA_STORAGE_ROOT`.
- Kedua artifact dienkripsi menggunakan AES-256-GCM sebelum disimpan pada `BACKUP_STORAGE_ROOT`; manifest memuat installation ID, backup ID, waktu, ukuran, SHA-256 plaintext/ciphertext, nonce, authentication tag, dan HMAC manifest.
- Direktori backup wajib persisten, terpisah dari application release dan media root. Temporary plaintext berada pada direktori kerja mode 0700 dan dibersihkan setelah command selesai.
- `verify` memeriksa HMAC manifest, checksum artifact, autentikasi AES-GCM, kemampuan membaca PostgreSQL dump melalui `pg_restore --list`, dan struktur arsip media melalui `tar -tzf`; outputnya `ARTIFACT_VERIFIED`. Command tidak menjalankan restore ke database production dan bukan bukti restore drill.
- Konfigurasi wajib: `DATABASE_URL`, `MEDIA_STORAGE_ROOT`, `BACKUP_STORAGE_ROOT`, `BACKUP_INSTALLATION_ID`, dan `BACKUP_ENCRYPTION_KEY` (base64 dari tepat 32 byte acak). Perintah `create` juga menolak berjalan kecuali `BACKUP_MAINTENANCE_CONFIRMED=true`; operator wajib lebih dahulu menghentikan ingress/API dan seluruh worker yang dapat mengubah database, media, atau mengirim side effect, lalu memastikan tidak ada proses tulis lain selama backup. `verify` tidak memerlukan maintenance flag. `pg_dump`, `pg_restore`, dan `tar` harus tersedia pada host.
- Credential database tidak dimasukkan ke argumen command atau output; koneksi memakai environment libpq. Jangan mengaktifkan command sebelum secret dan direktori persistent disiapkan.

Batas kontrak tahap pertama: command backup lokal dijalankan secara manual. Scheduler, off-site replication, backup history terpusat untuk CMS, alerting, restore orchestrator, dan restore drill merupakan kemampuan terpisah yang memerlukan desain, implementasi, serta acceptance sendiri. Backup database dan media tidak membentuk snapshot atomik lintas PostgreSQL/filesystem; manifest mencatat satu recovery set tetapi tidak menjanjikan titik waktu identik. Karena itu command ini bukan pengganti prosedur restore/quarantine atau bukti backup production lengkap.

## 12. Parameter backup yang ditetapkan per deployment

Nilai berikut ditetapkan oleh Owner/deployment operator untuk setiap instalasi sebelum production launch. Kontrak CLI lokal pada §11 tidak mengubah parameter ini menjadi bukti backup production, off-site copy, atau restore drill:

- Backup destination off-site; provider hosting/VPS dan deployment topology dimiliki [Kesiapan Operasional dan Deployment](./OperationalReadiness.md).
- Backup schedule, RPO, RTO, dan backup retention.
- Encryption/key custody untuk recovery set backup dan prosedur pemulihan key.
- Database/media backup consistency strategy.
- Batas akses, otorisasi, dan masa berlaku download export.
- Alerting untuk backup stale/failed.
- Restore drill, operator, approver, dan bukti hasil.
- Sumber operasional tepercaya untuk verifikasi perubahan Owner/Identity/RBAC, Legal Hold, retention, dan provider side effect setelah backup point.

Tidak ada provider AWS, VPS kedua, jadwal, biaya, RPO/RTO, atau durasi retensi yang diasumsikan telah dipilih. Kriteria acceptance backup CLI dan release gate dimiliki D10 — [Strategi Testing](../testing/TestingStrategy.md); status eksekusi, exact SHA, environment, dan tanggal verifikasi hanya dicatat pada T — [Progress Implementasi](../implementation/ImplementationProgress.md).

## 13. Restore-time enforcement untuk erasure dan anonymization

Backup/PITR dan object versioning memiliki expiry schedule tersendiri; penghapusan dari database aktif tidak berarti seluruh backup langsung terhapus. Setiap erasure/anonymization tetap harus mengikuti policy dan lifecycle backup yang disetujui. V1 tidak memiliki deletion journal independen yang dapat merekonstruksi otomatis seluruh tindakan setelah restore point.

Setelah restore database atau Media Storage, instalasi wajib masuk quarantine/non-public mode dan seluruh autentikasi Admin/public session establishment serta worker bisnis/destruktif tetap ditutup. Operator memverifikasi titik restore, seluruh session hasil restore dianggap tidak tepercaya dan harus diinvalidasi sebelum autentikasi dibuka, lalu status Owner/Identity/RBAC/MFA, AuditEvent/Outbox, MediaAsset/object version, Legal Hold/retention, dan provider side effect direkonsiliasi menggunakan sumber operasional tepercaya yang tersedia. Snapshot lama tidak membuktikan bahwa session revoke, password/MFA change, RBAC revoke, Legal Hold, atau erasure yang terjadi setelah snapshot tidak pernah ada. Jika status hold/penghapusan tidak dapat dipastikan, tahan subject/target terkait dan nonaktifkan destructive worker sampai review selesai. Jika status privileged identity tidak dapat dipastikan, autentikasi privileged tetap ditutup sampai pemulihan akun dilakukan melalui prosedur deployment terverifikasi. Outbox PROCESSED dari snapshot tidak membuktikan target eksternal saat ini masih bersih; operator harus memeriksa provider/target state sebelum replay agar tidak membuat duplicate side effect. Split-point database/media restore wajib diverifikasi per target. Hanya setelah pemeriksaan dan persetujuan operator, layanan dapat dibuka. V1 tidak menjanjikan automatic replay atas semua perubahan pasca-backup atau immediate purge dari backup immutable; RPO/RTO, backup TTL, PITR window, object version expiry, dan sumber rekonsiliasi ditetapkan saat deployment.


### 13.1 Finance evidence archive restore reconciliation

A restore involving FinanceEvidenceArchive is not ready for traffic merely because generic deletion tombstones were replayed. While the installation remains quarantine/non-public, reconciliation must compare (a) MediaAsset tombstone and pinned original object version, (b) FinanceEvidenceArchive metadata and exact archive object version/checksum/byte length/MIME/encryption-key reference, (c) complete typed FinanceEvidenceArchiveSource mappings against live Finance source FKs, and (d) Legal Hold state including unresolved legacy subject mappings. VERIFIED metadata with a missing or mismatched archive object is a hard quarantine; an archive object with missing/uncommitted metadata or source mappings is also quarantine. If a deleted original object reappears from backup, deny direct delivery and reapply the tombstone; do not remove a valid archive. If a valid archive is missing from a split-point restore, Finance binary reads remain unavailable until integrity is re-established from a trusted copy. Preserve both copies when hold is active or uncertain. Reconcile per target and audit before opening traffic; no storage key or binary enters logs. Provider-specific archive backup/versioning, expiry, key recovery, and restore drill remain deployment gates; no immediate purge from immutable backup is promised.
