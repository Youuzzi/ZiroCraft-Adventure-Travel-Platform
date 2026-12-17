# SG-004 — Spesifikasi Roster Kru Departure Sederhana V1

> Status per 16 Desember 2026: persistence M2E, controller/service CRUD CrewProfile dan Departure Crew Roster, private-contact read, snapshot roster pada Departure History, serta service tests tersedia di `origin/main` (M2E, sebelumnya PR #129). Ini bukan bukti bahwa keseluruhan alur Crew/Departure atau UI Admin tersedia. Controller mutasi CrewProfile dan CrewRoster yang diperiksa memasang `SessionAuthGuard` dan `PermissionsGuard`, tetapi tidak `CsrfGuard`; synchronizer-token coverage route mutasi belum terbukti dan harus ditindaklanjuti Security/API. Authorization M2E bersifat installation-scoped karena setiap client memakai database terisolasi; tidak ada per-user Departure ACL. API mengikat operasi roster pada `departureId` dan entry terkait. Desain tabel/constraint kanonis direkonsiliasi pada [Rekonsiliasi Desain Schema](./schema-design-reconciliation-identity-and-roster.md).

## 1. Tujuan

Menyediakan satu tempat bagi Admin untuk mencatat CrewProfile yang ditugaskan pada setiap Departure dan peran yang akan dijalankan. Dashboard hanya menyediakan roster administratif. NUN mengonfirmasi ketersediaan dan mengoordinasikan kru melalui WhatsApp/telepon di luar sistem.

## 2. Perjalanan pengguna V1

1. Admin membuka halaman detail Departure.
2. Admin membuka bagian **Crew Roster**.
3. Admin memilih CrewProfile aktif yang sudah tersedia.
4. Admin mengisi label peran berupa teks bebas yang dapat diedit.
5. Admin dapat menambahkan catatan operasional singkat.
6. Roster menampilkan nama tampilan kru, label peran, dan catatan opsional.
7. Admin dapat mengubah atau menghapus baris roster jika pengaturan berubah. NUN menghubungi kru terkait di luar sistem.

Tidak ada status konfirmasi kru terpisah. Penyimpanan baris hanya berarti Admin telah mencatat penugasan, bukan bahwa anggota kru menerima atau mengonfirmasinya.

## 3. Record logis minimal

Model kanonis `DepartureCrewRosterEntry` yang telah tersedia pada `main` melalui M2E:
- `id` uuid PK
- `departure_id` uuid NOT NULL
- `crew_profile_id` uuid NOT NULL
- `role_label` varchar(80) NOT NULL
- `notes` text NULL
- `created_by_user_id` uuid NOT NULL
- `updated_by_user_id` uuid NOT NULL
- `created_at` timestamptz NOT NULL
- `updated_at` timestamptz NOT NULL
- `version` integer NOT NULL DEFAULT 1; wajib untuk optimistic concurrency dan selalu lebih besar dari 0

Constraint:
- FK ke Departure dan CrewProfile.
- CrewProfile harus ACTIVE ketika baris dibuat atau diganti ke profil lain.
- role_label harus tidak kosong setelah trim.
- Tidak ada katalog CrewRole tetap, role code, larangan multi-peran, atau constraint overlap lintas Departure.
- Tolak baris aktif duplikat menggunakan unique expression index pada `(departure_id, crew_profile_id, lower(btrim(role_label)))`; migration SQL memiliki index ini jika Prisma tidak dapat merepresentasikan expression tersebut.
- Penghapusan merupakan penghapusan biasa yang diotorisasi dari roster aktif dan menghasilkan AuditEvent. Jika riwayat immutable diperlukan, snapshot Departure History mempertahankan roster pada saat finalisasi. Jangan menambahkan state machine lifecycle penugasan.

Nama tabel/model kanonis adalah `DepartureCrewRosterEntry` / `departure_crew_roster_entries`. Wajibkan foreign key creator/updater User dan timestamp dari server. Periksa status CrewProfile ACTIVE dalam transaksi application sambil mengunci profil terpilih; aturan lintas tabel ini tidak dapat ditegakkan oleh CHECK lokal pada row. Deaktivasi CrewProfile juga mengunci profil yang sama dan ditolak dengan `CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES` selama masih ada entri roster aktif yang mereferensikannya; Admin harus menghapus entri roster terlebih dahulu. Tidak ada cascade delete atau mutasi roster otomatis. Dengan lock CrewProfile yang sama, race antara add/change roster dan deactivate menjadi serial dan tidak dapat meninggalkan referensi roster aktif ke CrewProfile nonaktif. `CrewAssignment` yang sudah ada pada schema `main` bukan bagian NUN V1 dan tidak boleh digunakan/dibuat/diekspose melalui API; jangan menambahkan actual/planned assignment lifecycle, source link planned-to-actual, atau handoff.

## 4. Kontrak API yang tersedia pada `main` melalui M2E

- GET `/admin/operations/departures/{departureId}/crew-roster` — membaca roster saat ini.
- POST `/admin/operations/departures/{departureId}/crew-roster` — menambahkan `{ crewProfileId, roleLabel, notes? }`; wajib `Idempotency-Key`.
- PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}` — mengubah `{ crewProfileId?, roleLabel?, notes?, expectedVersion }`; `expectedVersion` dan `Idempotency-Key` wajib.
- DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` — menghapus entri roster aktif dan menulis AuditEvent; wajib `Idempotency-Key`.

Seluruh operasi memerlukan autentikasi Admin, permission `operations.crew.roster.read/manage` yang sesuai, kontrol resource-scope Departure, dan perilaku not-found yang aman. Mutasi memakai idempotency key dengan scope operasi/resource dan hash payload kanonis; replay key/payload sama mengembalikan hasil pertama, sedangkan key sama dengan payload berbeda menghasilkan conflict. Update juga wajib memeriksa optimistic concurrency melalui `expectedVersion`. Server menentukan actor dan timestamp. Client tidak boleh mengirim actor/waktu sendiri.

## 5. Permission dan privasi

Gunakan kapabilitas Operations dengan scope sempit untuk membaca dan mengelola roster kru Departure. Gunakan kembali kapabilitas crew generik yang ada hanya jika kontraknya benar-benar sesuai dengan scope ini; jika tidak, definisikan pasangan khusus `operations.crew.roster.read/manage`.

- Pembacaan roster hanya mengembalikan nama tampilan CrewProfile dan field operasional publik.
- `phone_private` tidak dikembalikan oleh pembacaan roster.
- Akses detail kontak kru privat tetap memerlukan `crew.pii.read`, resource scope, dan audit sesuai kontrak privasi CrewProfile.
- CrewProfile terpisah dari identitas User dan tidak dapat digunakan untuk login ke dashboard.
- Jangan menyimpan identitas peserta, KTP/NIK, data kesehatan, credential, atau informasi privat yang tidak diperlukan pada catatan roster.

## 6. Departure History

Saat Departure History difinalisasi, snapshot entri roster saat ini sebagai:
- snapshot nama tampilan CrewProfile;
- snapshot label peran;
- catatan operasional opsional hanya jika aman dan berguna untuk riwayat.

Jangan membuat snapshot nomor telepon privat atau credential. Revision riwayat tetap immutable. Koreksi setelahnya membuat revision history baru sesuai kontrak yang ada; koreksi tidak menulis ulang snapshot sebelumnya.

## 7. Batas TripExecution

Pembuatan atau pengubahan roster Departure tidak membuat execution assignment aktual. Memulai TripExecution tidak mensyaratkan roster terisi atau terkonfirmasi dan tidak menyalin baris roster ke `CrewAssignment` yang terikat pada eksekusi.

NUN V1 tidak menyediakan endpoint, permission, atau persistence workflow untuk mencatat partisipasi kru aktual selama TripExecution. Model `CrewAssignment` yang mungkin sudah ada pada schema `main` tetap deferred: tidak digunakan, dibuat, dibaca, diubah, atau diekspos oleh runtime/API NUN V1. Tidak ada actual/planned assignment lifecycle, konfirmasi, source link, handoff dari roster, atau transisi `ACTUALIZED`.

## 8. Pengecualian eksplisit

- Login, undangan, penerimaan, atau konfirmasi mandiri kru.
- Otomasi ketersediaan kru.
- Role kru wajib atau katalog peran yang harus lengkap.
- Validasi multi-peran.
- Pemeriksaan overlap, buffer jadwal, atau resolusi konflik otomatis.
- Lifecycle planned/confirmed/withdrawn/cancelled/superseded/actualized.
- Handoff atomik ke TripExecution.
- Notifikasi otomatis atau integrasi WhatsApp.
- Pelacakan kesiapan perlengkapan/transportasi/konsumsi.

## 9. Kriteria penerimaan

1. Admin dapat membaca roster kru aktif untuk Departure yang berada dalam scope otorisasinya.
2. Admin dapat menambahkan CrewProfile aktif dengan label peran yang tidak kosong.
3. Admin dapat mengubah CrewProfile terpilih, label peran, atau catatan.
4. Admin dapat menghapus entri roster; perubahan dapat diaudit.
5. CrewProfile nonaktif tidak dapat ditugaskan sebagai penugasan baru.
6. Pembacaan roster tidak pernah membuka `phone_private`; akses kontak privat tetap diotorisasi dan diaudit secara terpisah.
7. Isolasi instalasi dan Departure ditegakkan pada setiap operasi.
8. Departure History menyimpan snapshot nama tampilan kru dan label peran tanpa nomor telepon privat.
9. Memulai TripExecution tidak diblokir oleh roster kosong/belum dikonfirmasi dan tidak melakukan handoff otomatis.
10. Tidak ada akun kru, overlap otomatis, validasi multi-peran, atau mesin buffer yang diperkenalkan.

## 10. Catatan label peran — bukan keputusan penghambat

Tidak ada keputusan NUN yang menghambat kontrak roster sederhana ini. Label peran sengaja berupa teks bebas yang dapat diedit; Admin dapat mengisinya menggunakan istilah operasional NUN. ZiroCraft tidak boleh memaksakan katalog peran tetap. Catatan opsional hanya untuk konteks operasional non-sensitif dan tidak boleh berisi nomor telepon privat, identitas, data kesehatan, atau data terbatas lainnya.

## Materi terkonsolidasi: Rekonsiliasi Desain Schema — Dokumen Identitas, Roster Kru Departure, dan Penjagaan Integritas (schema-design-reconciliation-identity-and-roster.md)

<!-- consolidated-sections: docs/implementation/schema-design-reconciliation-identity-and-roster.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 3. Persistence roster kru Departure — M2E tersedia pada `main`

#### 3.1 Model kanonis yang telah diterapkan

`departure_crew_roster_entries` adalah model roster administratif yang tersedia pada `main` melalui M2E.

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | UUID | Primary key |
| `departure_id` | UUID | FK wajib ke `departures`, RESTRICT |
| `crew_profile_id` | UUID | FK wajib ke `crew_profiles`, RESTRICT |
| `role_label` | varchar(80) | Wajib, teks bebas setelah trim dan tidak kosong |
| `notes` | text | Opsional, hanya konteks operasional non-sensitif |
| `created_by_user_id`, `updated_by_user_id` | UUID | FK actor wajib ke `users`, RESTRICT |
| `created_at`, `updated_at` | timestamptz | Dibuat server |
| `version` | integer NOT NULL DEFAULT 1 | Wajib; API update mensyaratkan `expectedVersion`, dan nilai harus > 0 |

Index/constraint:

- PK pada `id`; FK ke Departure, CrewProfile, dan actor User.
- Unique current row pada `(departure_id, crew_profile_id, lower(btrim(role_label)))` untuk mencegah duplikasi setelah normalisasi. Gunakan SQL expression index jika Prisma tidak dapat merepresentasikannya.
- CHECK `length(btrim(role_label)) > 0`; CHECK `version > 0` wajib karena `version` merupakan kolom concurrency wajib.
- CrewProfile harus berstatus ACTIVE saat ditambahkan atau diganti. Tegakkan dalam transaksi application dengan mengunci row CrewProfile; CHECK biasa tidak dapat menegakkan status lintas tabel secara aman.
- Tidak ada kolom status/lifecycle, katalog peran tetap, pemeriksaan overlap, aturan multi-peran, mesin kapasitas/buffer, source link, atau handoff TripExecution.

Penghapusan menghapus entri dari roster aktif dan menghasilkan AuditEvent. Departure History mempertahankan snapshot akhir; jangan membuat soft-delete state atau state machine lifecycle roster.

#### 3.2 Batas riwayat dan eksekusi

Saat finalisasi Departure History, sertakan snapshot `crewRoster` pada `DepartureHistoryRecord.snapshot_data` yang immutable: ID/referensi entri bila berguna, snapshot nama tampilan, snapshot label peran, dan catatan opsional yang aman. Jangan pernah menyalin `phone_private`, kredensial, atau PII yang tidak terkait.

`CrewAssignment` tetap merupakan fakta kru aktual yang hanya terhubung ke `TripExecution`. Pembuatan/pengeditan/penghapusan roster Departure tidak boleh membuat, memperbarui, atau menghapus `CrewAssignment`. Memulai TripExecution tidak mensyaratkan roster terisi atau terkonfirmasi.

#### 3.3 API dan otorisasi

Pertahankan route dan semantik SG-004. Backend menentukan actor dan timestamp, membatasi setiap operasi pada Departure yang diminta, memeriksa CrewProfile berstatus ACTIVE saat penambahan/perubahan, dan menulis audit event. Pembacaan roster hanya menampilkan nama dan label peran; nomor telepon pribadi kru tetap dilindungi permission PII terpisah dan jalur audit. Notes harus menolak atau melarang data identitas sensitif, kesehatan, peserta, dan kredensial.
