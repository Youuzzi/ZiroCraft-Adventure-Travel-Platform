# SG-001 — Desain Booking dan Public Checkout V1

> Status: rancangan checkout diperbarui berdasarkan keputusan Owner hingga 14 Desember 2026, termasuk kebijakan DP tepat 50% dengan pilihan sistem DP 50% atau FULL 100%, serta penutupan unpaid share peserta CANCELLED. **Tidak ada unggahan foto/scan KTP pada NUN V1.** M1A pada PR #128 telah membersihkan artefak upload KTP dari schema/migration `main`; persistence checkout context/slot tetap tersedia, sedangkan runtime checkout dan akses Booker masih harus diverifikasi. Dokumen ini adalah sumber desain SG-001 setelah keputusan terbaru, bukan bukti runtime atau deployment production.

## 1. Tujuan dan batas

SG-001 menerima Booking publik Open Trip dan penerimaan Offer Private Trip, mengumpulkan data Booker serta seluruh peserta dalam satu sesi checkout, membuat Booking dan fakta transaksinya secara konsisten, serta menyediakan akses Booker setelah checkout.

V1:
- Tidak ada akun pelanggan, login/registrasi pelanggan, OTP pelanggan, participant intake link/token, atau halaman intake peserta terpisah.
- Booker mengisi satu form untuk dirinya dan satu form untuk setiap peserta dalam satu sesi website. Setiap peserta tetap menjadi record individual.
- Tidak ada unggahan foto/scan KTP depan maupun belakang. Peserta mengetik NIK 16 digit sebagai teks.
- Pembayaran tetap diagregasi pada satu PaymentObligation per Booking.
- Booking terkonfirmasi setelah pembayaran awal agregat DP tepat 50% atau FULL 100% berhasil diverifikasi.
- Tidak ada attendance/check-in atau status hadir/tidak hadir di Core V1.

## 2. Data Booker dan peserta

### 2.1 Booker

| Field | Aturan |
|---|---|
| `fullName` | Wajib; nama lengkap sesuai KTP; trim; maks. 180 karakter |
| `email` | Wajib; validasi dan normalisasi sesuai kebijakan |
| `phone` | Wajib; input 08/62/+62 dinormalisasi ke E.164 |

Booker adalah pihak yang mengurus Booking, tidak otomatis peserta, dan tidak otomatis memiliki hak baca seluruh PII peserta.

### 2.2 Peserta

| Field | Aturan |
|---|---|
| `fullName` | Wajib; nama lengkap sesuai KTP |
| `nik` | Wajib; 16 digit; diperlakukan sebagai string, bukan angka |
| `dateOfBirth` | Wajib; usia minimal 17 tahun dihitung server-side pada saat checkout |
| `gender` | Wajib; kode `MALE` / `FEMALE`, label UI Laki-laki / Perempuan |
| `phone` | Wajib; nomor WhatsApp peserta |
| `ktpAddress` | Wajib untuk kebutuhan SIMAKSI |
| `hikingBookingCode` | Wajib sesuai kebutuhan pendakian/SIMAKSI |
| `emergencyContact.name` | Wajib |
| `emergencyContact.relationship` | Wajib |
| `emergencyContact.phone` | Wajib |
| `healthNotes` | Opsional; data sensitif, akses terbatas |

WNI-only merupakan kebijakan instalasi NUN, bukan constraint universal Core. NIK/KTP tidak otomatis membuktikan kewarganegaraan. Tidak ada field nationality atau dukungan WNA/minor pada V1.

### 2.3 Perlindungan NIK dan PII

- NIK disimpan sebagai string terenkripsi pada field ciphertext; jangan menambah plaintext NIK.
- Jangan gunakan NIK sebagai primary key, business reference, URL, idempotency key, atau DOM ID.
- Masking untuk tampilan; full NIK hanya dapat dibaca melalui permission PII dan scope yang tepat.
- Jangan mencatat NIK, alamat, nomor telepon, atau catatan kesehatan pada log, analytics, tracing, atau error telemetry.
- V1 tidak membuat `TemporaryRestrictedUpload`, KTP upload intent, proses scanner KTP, atau `RestrictedEvidenceRecord` KTP.
- Abstraksi dokumen identitas Core tetap harus dapat dikonfigurasi untuk instalasi lain; jangan memaksakan upload dokumen jika policy instalasi tidak memerlukannya.

### 2.4 Booker attestation

Satu attestation Booker pada checkout mencakup data seluruh peserta. Server mencatat aktor Booker, timestamp server, dan versi teks persetujuan. Attestation ini bukan bukti bahwa setiap peserta mengisi atau mengonfirmasi datanya sendiri.

## 3. Model checkout

### 3.1 `PublicCheckoutContext`

Konteks anonim untuk satu checkout. Tidak menyimpan PII. Memuat target bertipe jelas (Departure Open Trip atau PrivateTripOffer), jumlah peserta, status, token hash, waktu idle/absolute expiry, dan waktu penyelesaian.

- Token acak berentropi tinggi hanya berada pada cookie HttpOnly/Secure; simpan hash di database.
- Context ID hanya locator, bukan credential.
- Context hanya dapat diselesaikan satu kali.
- Jika target atau jumlah peserta berubah, cabut context dan buat context/slot baru.

### 3.2 `CheckoutParticipantSlot`

Server membuat satu opaque slot per peserta. Slot menjaga konsistensi urutan/form peserta saat checkout; tidak memuat PII dan bukan credential akses.

### 3.3 `PublicBookingAccessGrant`

Akses setelah checkout harus terpisah dari checkout context. Simpan hash token akses acak yang terikat pada satu Booking. Cookie host-only, Secure, HttpOnly, SameSite=Lax, tidak diletakkan di URL/localStorage/log. Grant hanya memberi akses ke ringkasan Booking yang aman dan instruksi/status pembayaran Midtrans; tidak membuka seluruh PII peserta dan tidak menyediakan upload bukti pembayaran pelanggan pada NUN V1.

Kehilangan cookie ditangani melalui kanal resmi NUN dan bantuan Admin. Tidak ada password, OTP, magic link, atau akun pelanggan.

## 4. Kontrak API dan alur checkout

1. Browser meminta checkout context untuk Departure atau Offer yang valid.
2. Backend membuat context dan satu slot opaque per peserta.
3. Booker mengisi data Booker dan seluruh peserta, termasuk NIK sebagai teks.
4. Browser mengirim `POST /public/bookings` atau endpoint penerimaan Offer dengan `participants[]`, slot reference, dan satu `bookerAttestation: true`.
5. Backend memvalidasi target, jumlah peserta, slot, seluruh field wajib, usia, NIK 16 digit, harga, Meeting Point, add-on, booking window, kapasitas, payment plan, serta policy snapshot.
6. Backend membuat Booking, BookingParticipant per peserta, price snapshot, PaymentObligation agregat, CapacityAllocation, status history, audit, Outbox, idempotency record, dan PublicBookingAccessGrant dalam satu transaksi.
7. Setelah commit, sistem menerbitkan instruksi pembayaran pada halaman website NUN. Efek eksternal/provider dijalankan setelah commit melalui Outbox.
8. Tidak ada upload KTP atau proses claim Restricted Evidence pada langkah mana pun.

Tidak ada endpoint `ktp-upload-intents`, upload completion/status KTP, atau endpoint Restricted Evidence untuk checkout NUN V1.

## 5. Pembayaran dan konfirmasi Booking

- `FULL` = 100% dalam satu pembayaran.
- `DEPOSIT_AND_BALANCE` = DP tepat 50% dari total Booking, lalu satu kali pelunasan seluruh sisa.
- Backend menghitung nominal DP; client tidak mengirim nominal DP bebas.
- Satu PaymentObligation tetap agregat per Booking. Tidak ada PaymentObligation atau status pembayaran individual peserta.
- Pembayaran awal yang terverifikasi (DP 50% atau FULL 100%) mengubah Booking menjadi `CONFIRMED`; PaymentObligation dapat tetap `PARTIALLY_PAID` sampai saldo lunas.
- Instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan. Expiry mengubah Booking menjadi `EXPIRED`, mencabut instruksi, dan melepas alokasi kapasitas tepat satu kali.
- Pembayaran terlambat tidak mengaktifkan Booking kembali otomatis; masuk rekonsiliasi Admin dengan timestamp transaksi provider yang terautentikasi.
- Pelunasan sisa paling lambat H-3. Jika peserta tidak melunasi sampai H-3, peserta terkait, slotnya, dan seluruh dana yang telah dibayarkan untuk peserta tersebut hangus tanpa refund. Tidak ada toleransi otomatis karena peserta masih berkomunikasi dengan Admin.

## 6. Kebijakan pembatalan, refund, dan reschedule

### 6.1 Pembatalan oleh peserta

Mengikuti kebijakan Tigadewa Adventure. Persentase dihitung dari nominal yang telah dibayarkan untuk peserta yang membatalkan:

| Waktu pembatalan | Refund |
|---|---:|
| H-14 atau lebih awal | 100% |
| H-13 sampai H-7 | 50% |
| Di bawah H-7 sampai H-0 | 0% |

- Jika satu peserta dari Booking rombongan membatalkan, hanya porsi peserta tersebut yang diproses. Slot peserta yang membatalkan hangus dan tidak dialihkan otomatis.
- Reschedule maksimal satu kali, diajukan paling lambat H-7 sebelum keberangkatan awal, tanpa biaya tambahan, sesuai ketersediaan, dan harga jadwal pengganti sama.
- Pembatalan peserta mengikuti tabel yang sama pada semua tanggal: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari nominal yang sudah dibayar peserta terkait. Karena H-0 berada di bawah H-7, refund-nya 0% dan slot peserta hangus.

### 6.2 Pembatalan oleh NUN

Pelanggan memilih refund 100% dari dana yang diterima tanpa potongan atau reschedule ke tanggal lain tanpa biaya tambahan.

### 6.3 Desain perhitungan tingkat peserta — pekerjaan engineering

Provider settlement dan PaymentObligation tetap agregat per Booking, tetapi keputusan refund/forfeiture berlaku per peserta. Setiap transaksi provider yang terverifikasi harus menghasilkan ledger alokasi nominal internal per peserta secara deterministik dari price snapshot per peserta dan tahap pembayaran. Perhitungan harus:
- dapat menjelaskan porsi nominal yang telah dibayar untuk setiap peserta;
- menangani pembulatan mata uang secara konsisten;
- mencegah refund melebihi nominal yang telah dibayar/eligible untuk peserta;
- memakai satuan minor mata uang dan metode largest-remainder dengan tie-breaker stabil agar jumlah alokasi sama persis dengan transaksi agregat;
- menyimpan referensi transaksi sumber, peserta, tahap, nominal, algoritme/versi, dan timestamp;
- menolak alokasi untuk dana under/overpayment yang masih berstatus exception sampai direkonsiliasi;
- mempertahankan rekonsiliasi antara total atribusi peserta dan jumlah pembayaran agregat Booking;
- tidak membuat seolah-olah setiap peserta melakukan transfer/provider transaction tersendiri.

Jangan mengubah satu PaymentObligation agregat menjadi kewajiban provider per peserta. Ledger alokasi internal adalah fakta turunan yang dapat diaudit, bukan transaksi provider individual. Pemetaan dan algoritmenya merupakan pekerjaan engineering ZiroCraft, bukan pertanyaan desain kepada NUN.

Satu Refund yang disetujui memiliki satu payout sukses; percobaan payout gagal dicatat terpisah. Pada rentang H-13 sampai H-7, refund adalah 50% dari nominal yang telah dibayar peserta terkait. Multiple successful payout untuk satu Refund tidak diaktifkan.

## 7. Batas transaksi, idempotensi, dan konkurensi

- Semua perubahan Booking, peserta, price snapshot, PaymentObligation, CapacityAllocation, context completion, access grant, status history, audit, Outbox, dan idempotency berada dalam batas transaksi PostgreSQL yang konsisten.
- Tidak ada panggilan provider pembayaran, email, storage, atau scanner di dalam transaksi.
- Lock Departure dan aggregate terkait mengikuti urutan lock kanonis; capacity revalidation dilakukan di dalam transaksi untuk mencegah oversell.
- Retry dengan idempotency key dan request hash yang sama mengembalikan hasil Booking yang sama; key sama dengan payload berbeda ditolak.
- Kegagalan sebelum commit tidak meninggalkan Booking, peserta, alokasi, atau obligation parsial.

## 8. Privasi dan keamanan

- Checkout memakai cookie context HttpOnly/Secure, validasi Origin/CSRF, rate limit, cache-control no-store, dan redaksi payload.
- Data sensitif hanya berada di memori browser selama checkout; jangan simpan NIK pada localStorage/sessionStorage/IndexedDB.
- Public Booking access grant tidak memberikan akses ke seluruh PII peserta.
- Admin search, metadata read, dan PII read merupakan permission terpisah dengan scope Booking/participant/Departure dan audit.
- Foto KTP tidak dikumpulkan; jangan membangun kontrol storage/scanner khusus KTP untuk NUN V1.

## 9. Kondisi schema dan migration

M1A pada PR #128 telah menghapus `TemporaryRestrictedUpload`, upload KTP, dan guard/deferred trigger KTP_FRONT dari schema/migration `main`. `PublicCheckoutContext` dan `CheckoutParticipantSlot` tetap dipertahankan; tidak ada upload KTP pada NUN V1.

Sebelum implementasi runtime checkout, status schema tidak lagi menjadi blocker KTP. Gerbang yang tersisa adalah:
1. Verifikasi populated-database preflight dan disposition data/object historis sesuai prosedur M1A.
2. Jangan mengubah migration historis; M1A sudah menjadi migration additive forward-only pada `main`.
3. Pertahankan field NIK terenkripsi dan validasi checkout NUN sesuai policy.
4. `PublicCheckoutContext` dan `CheckoutParticipantSlot` tetap digunakan untuk konteks anonim/slot dan tidak mensyaratkan upload.
5. Persistence `PublicBookingAccessGrant` telah tersedia melalui M2A; route/cookie runtime, security, dan E2E harus diverifikasi sebelum checkout publik dinyatakan siap.

Jangan menyamakan ketersediaan schema/migration dengan kesiapan runtime checkout, provider, browser E2E, atau deployment.

## 10. Kriteria penerimaan

- Booker dapat mengisi dirinya dan semua peserta dalam satu checkout.
- Setiap peserta memiliki record individual dan semua field wajib tervalidasi.
- NIK diperlakukan sebagai string 16 digit, dienkripsi, dimasking, dan tidak terekspos di log/analytics.
- Checkout berhasil tanpa unggahan foto/scan KTP atau Restricted Evidence KTP.
- Booking dibuat atomik dengan price snapshot, PaymentObligation, CapacityAllocation, access grant, audit, Outbox, dan idempotency.
- DP tepat 50% atau FULL 100% yang terverifikasi mengonfirmasi Booking.
- Expiry awal 15 menit dan rekonsiliasi pembayaran terlambat mengikuti kontrak.
- Refund, reschedule, pembatalan sebagian peserta, H-3 forfeiture, dan H-0 forfeiture mengikuti kebijakan yang dicatat di register keputusan.
- Manifest hanya membaca peserta Booking terkonfirmasi dan CapacityAllocation eligible; tidak ada attendance/check-in.

## 11. Dokumen kanonis terkait

- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
- [Kontrak API Booking dan Pembayaran](../api/api-contracts-booking-payment-v1.md)
- [Spesifikasi Transaksi dan Konsistensi](../domain/transaction-specifications.md)
- [Rancangan Skema Logis PostgreSQL](../domain/postgresql-logical-schema.md)
- [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md)
- [Kontrak Data Identitas Terbatas dan Checkout](./restricted-evidence-and-checkout-upload-contract.md)
- [Matriks Kesiapan Implementasi](./implementation-readiness-matrix.md)


## 12. Rencana migration cleanup artefak KTP legacy — catatan historis 10 Desember 2026 (diselesaikan M1A / PR #128)

**Snapshot historis sebelum M1A / PR #128:** audit SQL pada baseline lama menunjukkan cleanup tidak cukup dengan menghapus tabel `temporary_restricted_uploads`; migration SG-001 lama juga menanamkan KTP_FRONT ke dalam invariant transaksi checkout. M1A kemudian menghapus artefak tersebut dari schema/migration `main`. Rincian berikut dipertahankan sebagai jejak alasan perubahan, bukan instruksi migration yang masih harus dijalankan:

- `enforce_v1_booking_checkout_completeness()` menghitung satu `KTP_FRONT` per peserta, memvalidasi upload berstatus CLAIMED, dan mengikat upload ke slot serta Booking.
- `enforce_public_checkout_context_completion()` mensyaratkan jumlah upload CLAIMED sama dengan jumlah peserta dan memvalidasi pasangan upload/evidence/participant.
- Deferred trigger `restricted_evidence_v1_checkout_complete_at_commit` ikut memanggil guard checkout ketika tabel RestrictedEvidence berubah.
- Constraint `restricted_evidence_records_ktp_front_pair_ck` dan partial unique index `restricted_evidence_records_one_ktp_front_per_participant_uq` merupakan aturan KTP spesifik, bukan kebutuhan relasi RestrictedEvidence generik.
- Prisma masih memiliki model `TemporaryRestrictedUpload` dan tiga sisi relasi dari `PublicCheckoutContext`, `CheckoutParticipantSlot`, serta `RestrictedEvidenceRecord`.

### 12.1 Bentuk hasil M1A yang kini berlaku pada `main`

1. Pertahankan `PublicCheckoutContext`, `CheckoutParticipantSlot`, slot immutable, token hash, expiry, typed target, dan completion guard. Penyelesaian context hanya mensyaratkan Booking V1 yang cocok serta tepat satu slot per peserta; tidak ada upload/evidence count.
2. Pertahankan deferred Booking/participant completeness guard untuk Booker, jumlah peserta, field peserta, versi intake, dan binding slot ke context yang sama. Hapus seluruh query/join/count ke `restricted_evidence_records`, `temporary_restricted_uploads`, dan KTP_FRONT dari fungsi tersebut.
3. Hapus deferred trigger `restricted_evidence_v1_checkout_complete_at_commit`; tidak ada lagi trigger RestrictedEvidence yang memengaruhi keberhasilan checkout.
4. Hapus `temporary_restricted_uploads`, seluruh FK/index/CHECK/trigger/fungsi yang khusus untuk tabel tersebut, serta model Prisma dan seluruh relasi baliknya.
5. Hapus constraint KTP pair dan partial unique KTP_FRONT pada `restricted_evidence_records`. Pertahankan composite FK umum `(participant_id, booking_id)` ke `booking_participants(id, booking_id)`, karena ini mencegah evidence generik mengarah lintas Booking dan tidak mensyaratkan dokumen KTP.
6. Jangan menghapus tabel `restricted_evidence_records` generik, field NIK ciphertext pada BookingParticipant, alamat terenkripsi, atau MediaAsset SG-008. `REFUND_PROOF` dan `EXPENSE_ATTACHMENT` tetap digunakan untuk bukti Finance privat; `PAYMENT_PROOF` hanya ekstensi pembayaran manual generik dan tidak aktif pada NUN V1.

### 12.2 Catatan preflight historis M1A — bukan pekerjaan migration yang belum dilakukan

Migration cleanup wajib fail-closed dan tidak boleh menghapus object storage atau bukti historis secara implisit:

- Hitung seluruh row `temporary_restricted_uploads` menurut status, termasuk AUTHORIZED, UPLOADED, CLAIMED, EXPIRED, REVOKED, DELETING, dan DELETED; inventaris storage key/object version serta relasi `claimed_evidence_record_id`.
- Inventaris `restricted_evidence_records` dengan `evidence_type = 'KTP_FRONT'`, relasi peserta/Booking, retention policy, Legal Hold, dan keberadaan object/version/checksum melalui storage adapter.
- Jika masih ada row upload legacy atau object yang belum memiliki disposition terverifikasi, hentikan migration. Jangan mengandalkan `DROP TABLE` untuk menjadi mekanisme cleanup object.
- Bukti KTP historis yang memiliki kewajiban retensi tidak dihapus atau dipindahkan ke MediaAsset. Pertahankan record, storage object, retention basis, dan Legal Hold sesuai policy; nonaktifkan akses/intake NUN V1. Jika metadata upload diperlukan untuk provenance, arsipkan secara immutable sebelum tabel upload dilepas.
- Upload sementara yang tidak diklaim hanya boleh dihapus setelah status, expiry, retensi, Legal Hold, dan penghapusan object immutable dibuktikan melalui proses cleanup terpisah. Catat manifest dan hasilnya.
- Jangan mengubah atau mengenkripsi ulang NIK melalui migration ini. Field NIK ciphertext dan perlindungan PII tetap menjadi kontrak checkout.

### 12.3 Urutan DDL historis M1A — sudah diterapkan melalui PR #128

1. Jalankan preflight read-only untuk jumlah row, status, foreign-key references, KTP_FRONT records, retention/Legal Hold, dan manifest storage.
2. Hentikan deployment bila ditemukan row/object yang belum memiliki keputusan preservasi atau penghapusan terverifikasi.
3. Ubah Prisma schema: hapus model `TemporaryRestrictedUpload` serta relation fields pada `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `RestrictedEvidenceRecord`; pertahankan relasi slot Booking.
4. Dalam SQL migration, drop deferred evidence trigger dan trigger immutability temporary upload; replace fungsi deferred Booking/context agar hanya memeriksa data Booking/participant/slot; hilangkan referensi ke tabel upload/evidence/KTP.
5. Drop constraint dan partial unique index KTP spesifik pada RestrictedEvidence; pertahankan composite FK participant/Booking yang generik.
6. Drop tabel upload legacy dan fungsi PL/pgSQL yang tidak lagi direferensikan. Jangan gunakan CASCADE tanpa daftar dependency yang telah diaudit.
7. Perbarui schema catalog assertions berdasarkan object yang benar-benar dihapus; jalankan Prisma validate/generate, clean migration, upgrade fixture, dan behavior probes.

### 12.4 Bukti wajib dan batas perubahan

Behavior probe PostgreSQL harus membuktikan checkout V1 dapat commit tanpa row RestrictedEvidence atau upload apa pun; jumlah peserta harus tepat; Booker attestation dan seluruh field wajib tetap enforced; slot harus berasal dari context yang sama dan context hanya COMPLETED untuk Booking yang cocok. Tambahkan negative probes untuk slot lintas context, jumlah peserta kurang/lebih, field wajib kosong, context target mismatch, dan manipulasi status/identity context. Tambahkan fixture legacy KTP/upload untuk memastikan migration berhenti atau mempertahankan data sesuai manifest, bukan menghapusnya.

Rencana ini telah diwujudkan sebagai M1A pada PR #128 dan tersedia pada schema/migration `main`. Catatan ini dipertahankan sebagai bukti alasan, urutan preflight, dan batas preservasi historis; jangan memperlakukannya sebagai migration yang masih harus dibuat.


## Catatan rekonsiliasi database DP

Kebijakan pembayaran awal NUN V1 menetapkan **DP tepat 50%**. Pilihan yang disediakan sistem hanya DP 50% atau FULL 100%; tidak ada pilihan DP di bawah/di atas 50%, persentase lain, atau nominal bebas. Untuk `DEPOSIT_AND_BALANCE`, nominal yang dihitung backend tetap tepat 50%. Audit historis menemukan CHECK `payment_obligations_deposit_amount_ck` pernah mengizinkan nilai lebih besar dari 50% selama di bawah 100%. Migration integritas M1B pada `main` kini telah menggantinya dengan equality terhadap `ROUND(amount_due * 0.50, 2)`; migration historis tidak diedit. Boundary/catalog probes CI memverifikasi hanya 50.00% diterima. Sebelum deployment pada database berisi data, tetap jalankan preflight fail-closed untuk kewajiban lama yang tidak sesuai. FULL tetap 100% dengan `deposit_amount IS NULL`. Behavior probe harus membuktikan 50.00% diterima dan nilai di bawah maupun di atas 50% ditolak.

## Audit konsistensi field peserta dan invariant SG-001 — 10 Desember 2026

Audit terhadap Prisma schema dan SQL migration pada main menetapkan batas implementasi berikut:
- Payload API menerima NIK sebagai string 16 digit. Persistence Prisma tidak memiliki kolom plaintext nik; nilai disimpan pada BookingParticipant.identity_reference_ciphertext Bytes?. SQL SG-001 hanya memeriksa ciphertext tidak null/tidak kosong untuk intake versi 1. Validasi format tepat 16 digit dan enkripsi sebelum persistence adalah tanggung jawab aplikasi; jangan mengklaim SQL CHECK memvalidasi digit NIK.
- date_of_birth disimpan sebagai DATE dan diwajibkan untuk intake versi 1. Tidak ditemukan CHECK SQL yang menghitung usia minimal 17 tahun. Backend wajib menghitung usia server-side pada waktu checkout dan menolak usia di bawah 17; jangan menghitung dari jam browser atau mengklaim constraint database sudah menegakkannya.
- `gender_code` memiliki CHECK SQL MALE/FEMALE. `registered_address_ciphertext` adalah alamat terdaftar yang diketik peserta dan dienkripsi, bukan foto/scan KTP. Emergency contact name, relationship, dan phone wajib pada intake versi 1; `health_notes_ciphertext` tetap opsional.
- Lifecycle peserta `ACTIVE/CANCELLED/FORFEITED` dan cancellation scope `BOOKING/PARTICIPANT` telah tersedia pada schema/migration `main` melalui M2D. Runtime cancellation/forfeiture orchestration, locking, idempotency, refund calculation, dan E2E tetap harus dinilai terpisah; jangan menyamakan persistence dengan runtime siap.
- DP tepat 50% merupakan aturan bisnis V1. SG-001 historis pernah menimpa CHECK equality dengan rentang 50% sampai kurang dari 100%; M1B pada `main` telah memulihkan equality melalui migration additive dan boundary/catalog probes CI. Preflight fail-closed tetap wajib untuk PaymentObligation historis yang tidak cocok; riwayat transaksi/nominal tidak boleh diubah otomatis.
- Catalog assertion dan boundary probe M1B pada `main` telah memvalidasi equality: hanya 50.00% diterima untuk `DEPOSIT_AND_BALANCE`; 49.99%, 50.01%, 99.99%, 100%, dan NULL ditolak. FULL tetap 100% dengan `deposit_amount IS NULL`. Catatan lama yang meminta pembaruan assertion/probe merupakan status sebelum M1B dan telah disupersede.

Semua butir di atas adalah hasil audit source `main`, bukan klaim bahwa runtime Booking/checkout sudah tersedia. Branch PR #137 juga memuat implementasi Media Runtime, Team Directory, dan backup lokal; pekerjaan tersebut belum masuk `main` dan tidak menggantikan gap runtime Booking/Payment.
