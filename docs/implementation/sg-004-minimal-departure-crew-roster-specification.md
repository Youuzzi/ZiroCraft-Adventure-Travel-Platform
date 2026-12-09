# SG-004 — Spesifikasi Roster Kru Departure Minimal V1

> Status: Kontrak logis/API SG-004 serta migration persistensi Prisma/SQL telah dibuat pada branch `core/schema-completion-identity-roster-booker`. API runtime, transaksi penugasan dengan penguncian CrewProfile berstatus `ACTIVE`, integrasi snapshot Departure History, dan Admin UI belum dibuat. Rancangan tabel dan constraint kanonis diselaraskan dalam [Rekonsiliasi Rancangan Skema](./schema-design-reconciliation-identity-and-roster.md).

## 1. Tujuan

Menyediakan satu tempat bagi Admin untuk mencatat CrewProfile yang ditugaskan pada setiap Departure beserta peran yang dijalankan. Dashboard hanya berfungsi sebagai roster administratif. NUN tetap mengonfirmasi ketersediaan dan mengoordinasikan seluruh kru melalui WhatsApp/telepon.

## 2. Alur penggunaan V1

1. Admin membuka halaman detail Departure.
2. Admin membuka bagian **Roster Kru**.
3. Admin memilih CrewProfile aktif yang sudah tersedia.
4. Admin mengisi label peran yang digunakan NUN. Label berupa teks yang dapat diedit; tidak ada katalog peran tetap dan menyeluruh sebelum NUN mengonfirmasi kosakata operasionalnya.
5. Admin dapat menambahkan catatan operasional singkat.
6. Roster menampilkan nama kru, label peran, dan catatan opsional.
7. Admin dapat mengubah atau menghapus baris roster jika pengaturan berubah. NUN menghubungi kru terkait di luar sistem.

Tidak ada status konfirmasi kru terpisah. Menyimpan baris hanya berarti Admin mencatat penugasan; hal tersebut bukan bukti bahwa anggota kru menerima atau mengonfirmasi penugasan.

## 3. Record logis minimal

Model `DepartureCrewRosterEntry` memiliki field:

- `id` — UUID, primary key.
- `departure_id` — UUID, wajib.
- `crew_profile_id` — UUID, wajib.
- `role_label` — varchar(80), wajib.
- `notes` — text, opsional.
- `created_by_user_id` — UUID, wajib.
- `updated_by_user_id` — UUID, wajib.
- `created_at` dan `updated_at` — timestamptz, dibuat/dikelola server.

Constraint:
- FK ke Departure dan CrewProfile.
- CrewProfile harus berstatus `ACTIVE` ketika baris baru dibuat atau profil diganti.
- `role_label` tidak boleh kosong setelah trim.
- Tidak ada katalog `CrewRole` tetap, role code, larangan multi-role, atau constraint overlap lintas Departure.
- Tolak baris duplikat setelah normalisasi menggunakan unique expression index pada `(departure_id, crew_profile_id, lower(btrim(role_label)))`. Index ini dikelola melalui SQL migration jika Prisma tidak dapat merepresentasikan ekspresinya.
- Penghapusan merupakan penghapusan biasa yang terotorisasi dari roster saat ini dan harus menghasilkan AuditEvent. Jika diperlukan riwayat immutable, snapshot Departure History menyimpan roster pada saat finalisasi. Jangan menambahkan state machine lifecycle penugasan.

Nama model/tabel kanonis adalah `DepartureCrewRosterEntry` / `departure_crew_roster_entries`. FK pembuat/pengubah ke User dan timestamp dari server wajib tersedia. Pemeriksaan status CrewProfile `ACTIVE` dilakukan dalam application transaction sambil mengunci profil terpilih; aturan ini tidak dapat ditegakkan dengan CHECK yang hanya memeriksa satu baris. Jangan mengalihfungsikan `CrewAssignment` yang terikat pada eksekusi atau menambahkan source link dari roster rencana ke penugasan aktual.

## 4. Bentuk API

- `GET /admin/operations/departures/{departureId}/crew-roster` — membaca roster saat ini.
- `POST /admin/operations/departures/{departureId}/crew-roster` — menambahkan `{ crewProfileId, roleLabel, notes? }`.
- `PUT /admin/operations/departures/{departureId}/crew-roster/{entryId}` — mengubah `{ crewProfileId?, roleLabel?, notes?, expectedVersion? }`.
- `DELETE /admin/operations/departures/{departureId}/crew-roster/{entryId}` — menghapus baris roster saat ini dan menulis AuditEvent.

Semua operasi memerlukan autentikasi Admin, kontrol akses khusus instalasi, otorisasi cakupan Departure, serta perilaku not-found yang aman. Request yang mengubah data mengikuti konvensi idempotency/konkurensi umum repository jika relevan. Server menentukan aktor dan timestamp. Client tidak boleh mengirim aktor atau waktu.

## 5. Permission dan privasi

Gunakan kapabilitas Operations dengan cakupan sempit untuk membaca dan mengelola roster kru Departure. Gunakan ulang kapabilitas kru generik yang sudah ada hanya jika kontraknya benar-benar sesuai; jika tidak, tetapkan pasangan permission khusus `operations.crew.roster.read/manage`.

- Hasil baca roster hanya mengembalikan display name CrewProfile dan field operasional publik.
- `phone_private` tidak boleh dikembalikan oleh endpoint roster.
- Akses ke kontak pribadi kru tetap memerlukan `crew.pii.read`, resource scope, dan audit sesuai kontrak privasi CrewProfile.
- CrewProfile tetap terpisah dari identitas User dan tidak dapat digunakan untuk login ke dashboard.
- Jangan menyimpan identitas peserta, KTP/NIK, data kesehatan, kredensial, atau informasi privat yang tidak diperlukan di catatan roster.

## 6. Departure History

Saat Departure History difinalisasi, snapshot setiap baris roster saat ini dalam bentuk:

- Snapshot display name CrewProfile.
- Snapshot role label.
- Catatan operasional opsional hanya jika aman dan berguna sebagai catatan historis.

Jangan menyimpan nomor telepon pribadi atau kredensial dalam snapshot. Revisi History tetap immutable. Koreksi di kemudian hari membuat revisi History baru sesuai kontrak yang berlaku dan tidak menulis ulang snapshot sebelumnya.

## 7. Batas TripExecution

Membuat atau mengubah roster Departure tidak membuat penugasan kru aktual. Memulai TripExecution tidak mensyaratkan roster terisi atau terkonfirmasi dan tidak menyalin baris roster ke `CrewAssignment` yang terikat pada eksekusi.

Jika Operations tetap mencatat kru aktual selama TripExecution berstatus `IN_PROGRESS`, record tersebut tetap menjadi fakta eksekusi terpisah dengan otorisasi dan lifecycle yang sudah berlaku. Handoff roster ke penugasan aktual bukan kebutuhan V1.

## 8. Pengecualian eksplisit

- Login mandiri kru, undangan, penerimaan, atau konfirmasi penugasan.
- Pemeriksaan ketersediaan kru otomatis.
- Peran kru wajib atau katalog peran menyeluruh.
- Validasi multi-role.
- Pemeriksaan overlap, buffer jadwal, atau penyelesaian konflik otomatis.
- Lifecycle planned/confirmed/withdrawn/cancelled/superseded/actualized.
- Handoff atomik ke TripExecution.
- Notifikasi otomatis atau integrasi WhatsApp.
- Pelacakan kesiapan peralatan/transportasi/konsumsi.

## 9. Kriteria penerimaan

1. Admin dapat membaca roster kru saat ini untuk Departure yang boleh diaksesnya.
2. Admin dapat menambahkan CrewProfile aktif dengan label peran yang tidak kosong.
3. Admin dapat mengubah CrewProfile terpilih, label peran, atau catatan.
4. Admin dapat menghapus baris roster dan perubahan tersebut dapat diaudit.
5. CrewProfile nonaktif tidak dapat ditugaskan sebagai penugasan baru.
6. Pembacaan roster tidak pernah membuka `phone_private`; akses kontak pribadi tetap memerlukan otorisasi dan audit terpisah.
7. Isolasi instalasi dan cakupan Departure ditegakkan pada setiap operasi.
8. Departure History menyimpan snapshot nama kru dan label peran tanpa nomor telepon pribadi.
9. TripExecution tidak terhalang oleh roster kosong/tidak terkonfirmasi dan tidak menjalankan handoff otomatis.
10. Tidak ada akun kru, pemeriksaan overlap otomatis, validasi multi-role, atau buffer engine.

## 10. Catatan kosakata yang tidak menghambat

Tidak ada keputusan NUN yang menghalangi kontrak roster minimal ini. Label peran kru sengaja berupa teks yang dapat diedit dan dapat diisi Admin menggunakan istilah operasional NUN. ZiroCraft tidak boleh memaksakan katalog peran tetap. Catatan opsional hanya untuk konteks operasional non-sensitif dan tidak boleh memuat nomor telepon pribadi, identitas, kesehatan, atau data terbatas lainnya.
