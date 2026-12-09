# Rekonsiliasi Rancangan Skema — Dokumen Identitas, Roster Kru Departure, dan Penjagaan Integritas

> Status: **ACUAN DESAIN ENGINEERING DAN PELACAKAN IMPLEMENTASI.** Dokumen ini menyelaraskan skema fisik saat ini dengan target Core yang netral terhadap jenis dokumen identitas. Branch `core/schema-completion-identity-roster-booker` memuat kandidat perubahan SG-004 berupa model Prisma/tabel SQL roster Departure dan CHECK nama Booker, beserta pemeriksaan perilaku di CI. Migrasi abstraksi dokumen identitas generik serta runtime Restricted Evidence/Media dan modul domain bisnis masih belum tersedia. Tidak ada migrasi atau deployment ke database produksi yang diklaim.

## 1. Temuan dan keputusan

Skema pada `main` merupakan baseline implementasi NUN V1 yang valid, tetapi desain dokumen identitasnya belum sepenuhnya dapat digunakan ulang sebagai Core yang netral terhadap merek dan kebijakan klien:

- Nama `BookingParticipant.identity_reference_ciphertext` bersifat generik, tetapi SG-001 saat ini menafsirkannya sebagai NIK dan mewajibkan tepat satu record Restricted Evidence bertipe `KTP_FRONT` untuk setiap peserta.
- `ktp_address_ciphertext` serta constraint temporary upload/evidence masih mengunci kebutuhan KTP.
- Daftar keputusan klien telah menetapkan bahwa kebijakan WNI-only merupakan kebijakan instalasi NUN, bukan aturan universal Core. Karena itu, constraint fisik tersebut memerlukan migrasi additive lanjutan sebelum Core digunakan kembali untuk klien dengan kebijakan dokumen identitas berbeda.

Roster Departure telah memiliki spesifikasi terpisah. Pada `main`, tabel persistensinya belum tersedia; branch kandidat menambahkan model dan migration tersebut. `CrewAssignment` yang sudah ada tetap terikat dengan `TripExecution` dan tidak boleh dialihfungsikan sebagai roster Departure.

## 2. Abstraksi dokumen identitas

### 2.1 Kepemilikan dan cakupan

Dokumen identitas peserta beserta bukti unggahannya harus tetap berada di domain Restricted Evidence. Data tersebut tidak boleh direpresentasikan sebagai `MediaAsset`, diekspos melalui API publik, atau disalin ke payload audit/event biasa.

Core bersama harus menyimpan referensi identitas dan jenis bukti yang netral terhadap dokumen tertentu. Setiap instalasi klien menyediakan kebijakan checkout berversi miliknya sendiri. Karena setiap klien menggunakan database terpisah, kebijakan tersebut merupakan konfigurasi instalasi. Jangan menambahkan tabel bersama `Tenant` atau kolom `tenant_id`.

### 2.2 Target field peserta

Pertahankan enkripsi saat tersimpan dan hindari identifier dalam bentuk plaintext:

| Target field | Tujuan | Aturan |
|---|---|---|
| `identity_document_type` | Jenis dokumen terkontrol, misalnya `NATIONAL_ID` atau `PASSPORT` | Wajib untuk intake baru; kode tidak mengunci kebijakan satu negara |
| `identity_issuing_country_code` | Negara penerbit ISO 3166-1 alpha-2 | Wajib jika kebijakan dokumen terpilih memerlukan konteks penerbit; boleh kosong untuk data lama |
| `identity_reference_ciphertext` | Nomor/referensi dokumen terenkripsi | Pertahankan field yang ada; jangan menambahkan kolom NIK/paspor plaintext |
| `registered_address_ciphertext` | Alamat terdaftar/tempat tinggal terenkripsi jika diminta | Pengganti generik untuk alamat yang saat ini dinamai khusus KTP; opsional pada tingkat Core |
| `date_of_birth`, `gender_code` | Field profil peserta | Pertahankan semantik saat ini; kebijakan gender dapat dikonfigurasi terpisah jika klien mendatang memerlukannya |

Jangan menyimpan pernyataan kewarganegaraan yang disimpulkan dari NIK/KTP. Jika kebutuhan bisnis mendatang memerlukan kewarganegaraan, kumpulkan dan verifikasi sebagai atribut terpisah dengan asal-usul data yang jelas. Jenis dokumen atau negara penerbit tidak otomatis membuktikan kewarganegaraan.

### 2.3 Target bukti identitas dan unggah checkout

- Ganti kewajiban universal `KTP_FRONT` dengan slot/jenis bukti identitas generik, misalnya `IDENTITY_DOCUMENT_PRIMARY`. Metadata subtype khusus dokumen tetap dapat disimpan jika berguna untuk penanganan dokumen.
- Subsystem Restricted Evidence harus dapat menyimpan kode bukti dokumen yang didukung tanpa membatasi seluruh Core pada KTP. Setiap record bukti tetap terikat tepat pada satu peserta dan satu Booking.
- Record unggahan sementara tetap terikat pada checkout context dan participant slot yang immutable. MIME, ukuran berkas, batas halaman/gambar, penanganan scanner, retensi, dan enkripsi merupakan konfigurasi policy/security, bukan aturan kewarganegaraan.
- Kebijakan NUN V1 memetakan dokumen wajib ke KTP Indonesia, mewajibkan NIK 16 digit, bukti sisi depan KTP, serta alamat terdaftar untuk SIMAKSI. Semua kebutuhan tersebut tetap divalidasi oleh checkout NUN dan policy berversi miliknya.
- Kebijakan paspor di masa depan dapat mewajibkan halaman biodata paspor dan negara penerbit; kebijakan tersebut tidak boleh mewajibkan NIK atau alamat KTP.

### 2.4 Desain penegakan aturan

Gunakan checkout identity policy berversi pada tingkat instalasi dan referensikan policy tersebut dari Booking/intake context. Policy mendefinisikan:

1. Jenis dokumen identitas yang diizinkan.
2. Profil validasi referensi terenkripsi yang diwajibkan.
3. Slot/jenis bukti dan jumlah bukti yang diwajibkan.
4. Apakah alamat terdaftar wajib diisi.
5. Apakah negara penerbit wajib diisi.

Validasi aplikasi bertanggung jawab atas format khusus dokumen dan enkripsi. Constraint database menjaga integritas struktural: nilai terenkripsi wajib tidak kosong, referensi/versi policy valid, keterikatan peserta/Booking/slot, klaim satu kali, serta bukti wajib sesuai kebutuhan policy yang tersimpan. Jangan menanam panjang NIK universal atau literal `KTP_FRONT` ke deferred trigger bersama.

Untuk instalasi NUN saat ini, versi policy tetap mewajibkan KTP depan dan NIK. Tidak ada alur WNA yang ditambahkan ke NUN V1 dan tidak ada keputusan bisnis NUN yang diubah.

### 2.5 Urutan migrasi aman untuk abstraksi identitas

1. **Preflight saja:** inventarisasi versi intake yang ada, jenis bukti dokumen, bukti yatim/tidak cocok, duplikasi KTP, serta nilai lama dan yang sudah terisi. Hentikan proses jika ditemukan baris ambigu; jangan mengklasifikasikan otomatis dokumen yang tidak diketahui.
2. Tambahkan field jenis dokumen/negara penerbit/alamat generik yang nullable serta record policy/versi instalasi. Pertahankan byte ciphertext dan referensi object bukti yang sudah ada.
3. Backfill baris peserta NUN V1 yang ada sebagai policy KTP NUN hanya jika keterkaitannya dengan kontrak checkout V1 yang ada dapat dibuktikan. Jangan menyimpulkan jenis KTP hanya dari referensi terenkripsi yang tidak dapat dibaca.
4. Tambahkan pemetaan kebutuhan bukti generik dan ganti deferred guard/index khusus KTP dengan pemeriksaan berbasis policy. Pertahankan jaminan keterikatan tepat peserta/Booking/checkout slot dan klaim unggahan satu kali.
5. Pertahankan jalur baca kompatibilitas untuk record `KTP_FRONT` yang sudah ada. Jangan mengubah object key atau mengenkripsi ulang data dalam migration yang sama.
6. Validasi constraint setelah preflight data. Hapus constraint struktural khusus KTP hanya setelah seluruh runtime consumer berpindah ke kontrak generik.
7. Perbarui Prisma, pemeriksaan katalog migration, behavior tests, API contracts, data dictionary, dan DDL audit secara bersamaan.

Strategi rollback harus mengutamakan perubahan additive dan forward-fix: jangan membuang metadata baru atau menulis ulang bukti terenkripsi. Jangan jalankan migration pada database target yang sudah berisi data sebelum preflight data nyata dan rencana backup/restore dinyatakan lolos.

## 3. Persistensi roster kru Departure

### 3.1 Tabel roster

Tabel `departure_crew_roster_entries` merupakan record roster administratif yang terpisah:

| Kolom | Tipe | Aturan |
|---|---|---|
| `id` | UUID | Primary key |
| `departure_id` | UUID | FK wajib ke `departures`, RESTRICT |
| `crew_profile_id` | UUID | FK wajib ke `crew_profiles`, RESTRICT |
| `role_label` | varchar(80) | Wajib, teks bebas yang tidak kosong setelah trim |
| `notes` | text | Opsional, hanya konteks operasional yang tidak sensitif |
| `created_by_user_id`, `updated_by_user_id` | UUID | FK aktor wajib ke `users`, RESTRICT |
| `created_at`, `updated_at` | timestamptz | Dibuat oleh server |

Index dan constraint:
- PK pada `id`; FK ke Departure, CrewProfile, dan record User aktor.
- Unique current row pada `(departure_id, crew_profile_id, lower(btrim(role_label)))` untuk mencegah baris duplikat setelah normalisasi. Gunakan SQL expression index jika Prisma tidak dapat merepresentasikannya.
- CHECK `length(btrim(role_label)) > 0`.
- Saat menambah atau mengganti profil kru, status CrewProfile harus `ACTIVE`. Tegakkan dalam application transaction sambil mengunci baris CrewProfile; CHECK biasa tidak dapat menegakkan status lintas tabel secara aman.
- Tidak ada kolom status/lifecycle, katalog role tetap, pemeriksaan overlap, aturan multi-role, capacity/buffer engine, source link, atau handoff ke TripExecution.

Penghapusan menghapus baris dari roster saat ini dan mencatat AuditEvent. Departure History menyimpan snapshot akhir; jangan membuat soft-delete state atau state machine lifecycle roster.

### 3.2 Batas History dan eksekusi

Saat Departure History difinalisasi, sertakan snapshot `crewRoster` pada `DepartureHistoryRecord.snapshot_data` yang immutable. Snapshot dapat memuat ID/referensi roster jika berguna, snapshot display name, snapshot role label, dan catatan opsional yang aman. Jangan menyalin `phone_private`, kredensial, atau PII yang tidak terkait.

`CrewAssignment` tetap merupakan fakta kru aktual saat eksekusi dan hanya terhubung ke `TripExecution`. Membuat/mengubah/menghapus baris roster Departure tidak boleh membuat, memperbarui, atau menghapus `CrewAssignment`. Memulai TripExecution tidak boleh mensyaratkan roster terisi atau terkonfirmasi.

### 3.3 API dan otorisasi

Pertahankan route dan semantik SG-004. Backend menentukan aktor dan timestamp, membatasi setiap operasi pada Departure yang diminta, memeriksa status CrewProfile `ACTIVE` saat penambahan/perubahan, dan menulis audit event. Hasil baca roster hanya menampilkan display name dan role label; nomor telepon pribadi kru tetap dilindungi permission PII dan jalur audit terpisah. Catatan harus menolak atau melarang data identitas, kesehatan, peserta, dan kredensial yang sensitif.

## 4. Integritas nama lengkap Booker

Saat ini `bookers.full_name` sudah NOT NULL, tetapi belum memiliki CHECK database yang menolak teks kosong setelah trim. Pertahankan field kontak legacy yang nullable, lalu tambahkan constraint yang dikelola migration:

```sql
CHECK (length(btrim(full_name)) > 0)
```

Sebelum menambahkannya, jalankan preflight read-only untuk `full_name IS NULL OR length(btrim(full_name)) = 0`. Kolom sudah NOT NULL; jika terdapat baris legacy kosong, hentikan migration dan minta keputusan remediasi data secara eksplisit. Utamakan penambahan CHECK sebagai NOT VALID, lalu validasi setelah preflight. Validasi aplikasi tetap wajib dan membatasi nama ternormalisasi maksimal 180 karakter. Jangan melakukan trim atau menulis ulang nama historis secara otomatis.

## 5. Koreksi komentar CI

Workflow CI sudah menggunakan `pnpm install --frozen-lockfile` dan `pnpm-lock.yaml` yang dikomit. Komentar bootstrap lama sudah tidak sesuai dan dihapus pada branch kandidat. Perubahan ini hanya menghapus komentar; perilaku instalasi maupun keputusan penggunaan PNPM Workspace tidak berubah.

## 6. Urutan pekerjaan dan kriteria penerimaan

Status pekerjaan pada branch kandidat:

1. **SG-004 roster Departure:** model Prisma, migration SQL, pemeriksaan katalog, dan behavior tests sudah ditambahkan pada branch kandidat.
2. **Integritas nama Booker:** preflight, CHECK non-blank, dan behavior probe sudah ditambahkan pada branch kandidat.
3. **Abstraksi dokumen identitas generik:** masih berupa target desain; migration dan tests belum dibuat.
4. **Runtime Restricted Evidence dan Media:** belum diimplementasikan.
5. **API roster, validasi CrewProfile ACTIVE dengan row locking, audit integration, dan Departure History snapshot:** masih menjadi pekerjaan runtime.
6. Rekonsiliasi SG-001/SG-004, logical schema, data dictionary, daftar keputusan, dan implementation readiness harus tetap sinkron dengan hasil implementasi yang benar-benar masuk ke `main`.

Kriteria penerimaan desain dan implementasi:
- NUN V1 tetap mewajibkan NIK + KTP depan + alamat terdaftar; tidak ada checkout WNA.
- Instalasi terpisah dapat menetapkan bukti paspor tanpa constraint NIK/KTP di shared schema.
- Bukti tidak dapat diikat silang antar peserta, Booking, atau checkout slot.
- Baris roster dibatasi per Departure, dapat diaudit, menjaga privasi, dan terpisah dari execution-bound `CrewAssignment`.
- Roster kosong tidak menghalangi TripExecution.
- Nama Booker kosong ditolak tanpa mengubah baris legacy secara diam-diam.

## 7. Hal yang tidak berubah

Tidak ada shared-database tenant model; tidak ada field atau workflow attendance/check-in; tidak ada perubahan keputusan DP/pembayaran; tidak ada akun pelanggan/OTP; tidak ada PRE_TRIP readiness workflow; tidak ada migrasi/deployment produksi; tidak ada migrasi package manager/Rush. PNPM Workspace tetap menjadi pilihan setup repository.
