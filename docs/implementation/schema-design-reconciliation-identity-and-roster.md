# Rekonsiliasi Desain Schema — Dokumen Identitas, Roster Kru Departure, dan Penjagaan Integritas

> **Status sumber:** dipulihkan dari baseline `main` untuk crosswalk dan provenance. Rekonsiliasi identity-document abstraction dan persistence roster M2E. Dokumen ini bukan sumber status implementasi terkini dan tidak boleh mengesampingkan D1–D10 atau T. Untuk status/evidence terbaru, gunakan [Implementation Progress](./ImplementationProgress.md).


> Status: **rekonsiliasi desain dan status implementasi.** M1A KTP cleanup, M1B Booker non-blank CHECK, dan M2E Departure Crew Roster telah tersedia pada `main`; bagian roster mendokumentasikan model/kontrak yang sudah diterapkan, bukan migration target baru. Generic identity-document policy lintas instalasi tetap menjadi target engineering terpisah. Dokumen ini tidak mengubah Prisma model, SQL migration, API runtime, atau database production.

> **Status tracking:** PR/migration/test references di sini adalah provenance untuk keputusan dan implementasi schema/roster yang dinyatakan; status progres lintas modul terkini berada pada [Implementation Progress Checklist](./implementation-progress-checklist.md). Dokumen ini tetap canonical untuk rincian rekonsiliasi identity/roster, dan sumber ini tetap `PARTIAL` pada crosswalk sampai catatan yang ditahan selesai ditangani sesuai tahapnya.

## 1. Temuan dan keputusan desain

Schema saat ini merupakan baseline implementasi NUN V1 yang valid, tetapi belum sepenuhnya menjadi desain dokumen identitas yang reusable dan netral merek:

- `BookingParticipant.identity_reference_ciphertext` sudah generik secara fisik; policy NUN V1 menafsirkannya sebagai NIK 16 digit. Migration SG-001 lama pernah menambahkan dependency `KTP_FRONT` pada deferred checkout guard dan temporary upload. M1A melalui PR #128 telah menghapus dependency KTP-specific tersebut dari schema/migration `main`; NUN V1 tetap tidak mengumpulkan foto KTP.
- `ktp_address_ciphertext` adalah nama fisik historis untuk alamat terdaftar yang diketik lalu dienkripsi; bukan file/foto KTP. M1A melalui PR #128 telah mengganti nama field menjadi `registered_address_ciphertext` secara forward-only dengan preservasi ciphertext. Field tetap dipertahankan dan tidak dihapus bersama cleanup upload KTP.
- Register keputusan klien telah menetapkan bahwa WNI-only adalah kebijakan instalasi NUN, bukan aturan universal Core. Karena itu, constraint fisik perlu direkonsiliasi melalui migration aditif sebelum Core digunakan oleh klien dengan kebijakan dokumen identitas berbeda.

Roster kru Departure telah memiliki persistence `DepartureCrewRosterEntry` dan `CrewProfile` pada `main` melalui M2E. `CrewAssignment` yang ada terikat dengan benar pada `TripExecution` dan tidak boleh digunakan ulang sebagai roster Departure.

## 2. Abstraksi dokumen identitas

### 2.1 Kepemilikan dan batas

Dokumen identitas peserta dan file buktinya tetap menjadi bagian domain Restricted Evidence. Data ini tidak boleh direpresentasikan sebagai `MediaAsset`, ditampilkan melalui API publik, atau disalin ke payload audit/event biasa.

Core bersama harus menyimpan referensi identitas yang netral terhadap jenis dokumen serta tipe evidence. Setiap instalasi klien menyediakan checkout policy berversi. Karena deployment menggunakan database-per-client, policy merupakan konfigurasi instalasi; jangan menambahkan tabel bersama `Tenant` atau kolom `tenant_id`.

### 2.2 Target field peserta

Pertahankan enkripsi saat data tersimpan dan hindari identifier plaintext.

| Target field | Tujuan | Aturan |
|---|---|---|
| `identity_document_type` | Jenis dokumen terkontrol, misalnya `NATIONAL_ID`, `PASSPORT` | Wajib untuk intake baru; kode tidak mengunci policy satu klien |
| `identity_issuing_country_code` | Negara penerbit ISO 3166-1 alpha-2 | Wajib bila policy dokumen memerlukan konteks penerbit; nullable untuk data legacy |
| `identity_reference_ciphertext` | Nomor/referensi dokumen terenkripsi | Pertahankan field yang ada; jangan menambahkan kolom NIK/paspor plaintext |
| `registered_address_ciphertext` | Alamat terdaftar/tinggal terenkripsi bila diminta | Nama fisik canonical pada `main`; opsional pada level Core dan diwajibkan oleh policy NUN V1 |
| `date_of_birth`, `gender_code` | Data profil peserta | Pertahankan semantik field saat ini; policy gender dapat dikonfigurasi terpisah bila klien masa depan berbeda |

Jangan menyimpan pernyataan kewarganegaraan yang disimpulkan dari NIK/KTP. Jika kebutuhan bisnis masa depan memerlukan kewarganegaraan, modelkan sebagai atribut yang dikumpulkan dan diverifikasi secara terpisah, lengkap dengan asal/verifikasi datanya. Jenis dokumen atau negara penerbit tidak otomatis membuktikan kewarganegaraan.

### 2.3 Target evidence dan unggahan checkout

- M1A pada `main` telah menghapus kewajiban `KTP_FRONT` dan seluruh temporary upload KTP dari checkout NUN V1. Core boleh mempertahankan abstraksi dokumen identitas generik untuk instalasi lain, tetapi tidak boleh memaksakan upload bila policy instalasi tidak memerlukannya.
- Subsystem Restricted Evidence harus dapat menyimpan kode evidence yang didukung tanpa mengunci seluruh Core pada KTP. Setiap record evidence tetap terikat tepat pada satu peserta dan satu Booking.
- Tidak ada temporary upload subsystem atau upload-intent yang menjadi bagian dari kontrak identity Core/NUN V1. Jika instalasi lain kelak membutuhkan pengumpulan file identitas, itu memerlukan desain capability upload terpisah dengan lifecycle, scanner, storage, retention, dan kontrol aksesnya sendiri; kebutuhan itu tidak boleh menghidupkan kembali `TemporaryRestrictedUpload` atau menjadi dependency checkout NUN.
- Policy NUN V1 mewajibkan Booker mengetik NIK 16 digit dan alamat terdaftar yang dibutuhkan untuk SIMAKSI. Tidak ada foto/scan KTP, `KTP_FRONT`, upload intent, scanner, atau RestrictedEvidenceRecord KTP. Persyaratan NIK/alamat ditegakkan melalui validasi checkout dan policy NUN yang berversi.
- Policy paspor di instalasi masa depan dapat meminta halaman biodata paspor dan negara penerbit; policy tersebut tidak boleh mewajibkan NIK atau alamat KTP.

### 2.4 Desain penegakan aturan

Gunakan checkout identity policy berversi pada level instalasi yang direferensikan oleh Booking/intake context. Policy menentukan:

1. Jenis dokumen identitas yang diizinkan.
2. Profil validasi referensi terenkripsi yang diwajibkan.
3. Apakah jenis evidence generik diperlukan oleh policy instalasi; default NUN V1 adalah tidak ada evidence identitas.
4. Apakah alamat terdaftar diwajibkan.
5. Apakah negara penerbit diwajibkan.

Application layer memiliki validasi format khusus dokumen dan enkripsi. Constraint database menegakkan integritas struktural: nilai terenkripsi wajib tidak kosong, referensi/versi policy valid, dan pengikatan peserta/Booking/slot. Jika policy instalasi lain memerlukan evidence generik, record evidence harus terikat pada peserta/Booking yang tepat. Tidak ada temporary upload claim atau evidence upload wajib pada checkout NUN V1. Jangan menanam panjang NIK universal atau literal `KTP_FRONT` pada deferred trigger Core bersama. NUN V1 memvalidasi NIK 16 digit pada application policy; tidak ada file identitas.

Untuk instalasi NUN saat ini, policy mewajibkan NIK 16 digit dan alamat terdaftar; tidak ada upload foto KTP. Tidak ada alur WNA yang ditambahkan pada NUN V1.

### 2.5 Urutan migration yang aman — implementasi masa depan

1. **Preflight saja:** inventarisasi versi intake, tipe evidence dokumen, evidence yatim/tidak cocok, duplikasi record KTP, serta nilai populated/legacy. Hentikan proses jika ada baris ambigu; jangan mengklasifikasikan dokumen yang tidak diketahui secara otomatis.
2. Tambahkan field generik jenis dokumen/issuer/alamat yang nullable dan record policy/versi instalasi. Pertahankan byte ciphertext serta referensi objek evidence yang sudah ada.
3. Backfill peserta NUN V1 sebagai policy NIK-only sesuai kontrak instalasi yang telah dikonfirmasi. Jangan membuat atau mengasumsikan evidence KTP dari NIK ciphertext atau field alamat yang ada.
4. Pertahankan relasi RestrictedEvidence generik dan composite FK peserta+Booking; jangan membuat dependency checkout baru terhadap evidence. Jika instalasi lain membutuhkan upload/evidence intake, desain dan migrasikan capability tersebut secara terpisah, tanpa mengubah guard checkout NUN.
5. M1A telah melakukan fail-closed preflight dan menghapus artefak KTP-specific dari schema/migration `main`. Sebelum deployment pada database klien, jalankan populated-database preflight dan pastikan tidak ada data/object historis tanpa disposition yang sah; jangan mengarang atau memigrasikan data evidence.
6. Validasi constraint dan hasil cleanup M1A setelah populated-database preflight. Penghapusan constraint KTP-specific dan dependency upload checkout telah dilakukan oleh M1A pada `main`; jangan membuat migration cleanup kedua atau mengulang perubahan yang sama. Pertahankan record/object historis sesuai manifest, retention, dan Legal Hold.
7. Jika masih ditemukan artefak KTP-specific pada database klien, perlakukan sebagai temuan preflight yang memerlukan disposition eksplisit; jangan menebak atau menghapusnya otomatis. Desain identity policy generik untuk instalasi lain adalah perubahan terpisah dan tidak boleh menunda atau mengaburkan penghapusan dependency KTP legacy NUN.

Rollback harus berorientasi aditif/forward-fix: jangan membuang metadata baru atau menulis ulang evidence terenkripsi. Migration tidak boleh dijalankan pada database target berisi data sebelum preflight data nyata dan rencana backup/restore lulus.

## 3. Persistence roster kru Departure — M2E tersedia pada `main`

### 3.1 Model kanonis yang telah diterapkan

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

### 3.2 Batas riwayat dan eksekusi

Saat finalisasi Departure History, sertakan snapshot `crewRoster` pada `DepartureHistoryRecord.snapshot_data` yang immutable: ID/referensi entri bila berguna, snapshot nama tampilan, snapshot label peran, dan catatan opsional yang aman. Jangan pernah menyalin `phone_private`, kredensial, atau PII yang tidak terkait.

`CrewAssignment` tetap merupakan fakta kru aktual yang hanya terhubung ke `TripExecution`. Pembuatan/pengeditan/penghapusan roster Departure tidak boleh membuat, memperbarui, atau menghapus `CrewAssignment`. Memulai TripExecution tidak mensyaratkan roster terisi atau terkonfirmasi.

### 3.3 API dan otorisasi

Pertahankan route dan semantik SG-004. Backend menentukan actor dan timestamp, membatasi setiap operasi pada Departure yang diminta, memeriksa CrewProfile berstatus ACTIVE saat penambahan/perubahan, dan menulis audit event. Pembacaan roster hanya menampilkan nama dan label peran; nomor telepon pribadi kru tetap dilindungi permission PII terpisah dan jalur audit. Notes harus menolak atau melarang data identitas sensitif, kesehatan, peserta, dan kredensial.

## 4. Integritas nama lengkap Booker

`main` telah menambahkan CHECK `bookers_full_name_nonblank_ck` melalui M1B (`20261212110000_payment_plan_booker_integrity`) untuk menolak `full_name` kosong atau hanya whitespace. Migration melakukan preflight dan gagal jika menemukan nilai historis yang tidak memenuhi aturan; constraint aktif menegakkan `length(btrim(full_name)) > 0`. Field kontak legacy tetap nullable. Tidak diperlukan migration tambahan untuk constraint nama ini.

Validasi aplikasi tetap wajib dan membatasi nama ternormalisasi maksimal 180 karakter. Preflight deployment atas database berisi data tetap diperlukan sesuai prosedur migration; jangan melakukan trim atau menulis ulang nama historis secara otomatis.

## 5. Koreksi komentar CI

Workflow CI sudah menggunakan `pnpm install --frozen-lockfile` dan `pnpm-lock.yaml` yang telah dikomit. Komentar bootstrap lama sudah tidak sesuai dan perlu dihapus. Perubahan ini hanya pada komentar; tidak mengubah perilaku instalasi atau keputusan PNPM workspace.

## 6. Status implementasi dan penerimaan

Status berikut membedakan pekerjaan yang sudah diterapkan pada `main` dari target identity abstraction yang masih terpisah. Jangan membuat ulang migration M1A/M2E atau menganggap desain identity generik sudah diimplementasikan.

1. Migration additive M1A pada PR #128 telah menghapus dependency KTP_FRONT/TemporaryRestrictedUpload, mempertahankan alamat terenkripsi dan RestrictedEvidence generik, serta menyediakan migration/catalog behavior probes. Populated-database preflight tetap wajib sebelum deployment; runtime checkout commit tanpa evidence tetap acceptance gate terpisah.
2. Setelah kontrak identity policy generik disetujui, implementasikan field/policy kompatibilitas secara terpisah; jangan menganggap generic identity policy sebagai alasan mempertahankan temporary upload atau menunda cleanup NUN.
3. **M2E roster Departure telah tersedia pada `main`** melalui Prisma model, SQL migration, catalog assertions, backend CRUD/private-contact/history snapshot, dan behavior tests. Tidak diperlukan migration roster tambahan; sisa UI Admin tetap di repository frontend.
4. Verifikasi constraint M1B `bookers_full_name_nonblank_ck` terhadap catalog dan perilaku database; jangan membuat migration duplikat. Preflight deployment untuk data historis tetap menjadi gate.
5. Rekonsiliasi spesifikasi SG-001/SG-004, logical schema, data dictionary, register keputusan, dan matriks kesiapan.
6. Jalankan Prisma validate/generate, migration pada PostgreSQL bersih, catalog/behavior assertions, lint, typecheck, unit/integration tests, dan build.

Kriteria penerimaan:

- NUN V1 mewajibkan NIK 16 digit dan alamat terdaftar; tidak ada unggahan foto KTP dan tidak ada checkout WNA.
- Instalasi terpisah dapat menetapkan policy referensi identitas paspor tanpa constraint NIK/KTP pada schema bersama; jika memerlukan file paspor, upload capability harus dirancang dan diotorisasi terpisah.
- Evidence tidak dapat tertukar antar peserta, Booking, atau checkout slot.
- Roster terikat pada Departure, dapat diaudit, aman terhadap privasi, dan terpisah dari CrewAssignment eksekusi.
- Roster kosong tidak menghalangi TripExecution.
- Nama Booker kosong ditolak oleh CHECK M1B tanpa mengubah baris legacy secara diam-diam.

## 7. Hal yang tidak berubah

Tidak ada model tenant pada database bersama; tidak ada field/workflow attendance/check-in; tidak ada perubahan keputusan DP/pembayaran; tidak ada akun pelanggan/OTP; tidak ada workflow readiness PRE_TRIP; tidak ada migration/deployment production pada tahap desain ini; tidak ada migrasi package manager/Rush. PNPM Workspace tetap menjadi pilihan repository.
