# SG-001 — Desain Booking dan Public Checkout V1

> Status: rancangan checkout diperbarui berdasarkan keputusan Owner 9 Desember 2026. **Tidak ada unggahan foto/scan KTP pada NUN V1.** Schema/migration di `main` masih memuat artefak upload KTP dari rancangan sebelumnya; artefak tersebut wajib direkonsiliasi melalui migration additive sebelum runtime checkout dibuat. Dokumen ini adalah sumber desain SG-001 setelah keputusan terbaru, bukan bukti runtime atau deployment production.

## 1. Tujuan dan batas

SG-001 menerima Booking publik Open Trip dan penerimaan Offer Private Trip, mengumpulkan data Booker serta seluruh peserta dalam satu sesi checkout, membuat Booking dan fakta transaksinya secara konsisten, serta menyediakan akses Booker setelah checkout.

V1:
- Tidak ada akun pelanggan, login/registrasi pelanggan, OTP pelanggan, participant intake link/token, atau halaman intake peserta terpisah.
- Booker mengisi satu form untuk dirinya dan satu form untuk setiap peserta dalam satu sesi website. Setiap peserta tetap menjadi record individual.
- Tidak ada unggahan foto/scan KTP depan maupun belakang. Peserta mengetik NIK 16 digit sebagai teks.
- Pembayaran tetap diagregasi pada satu PaymentObligation per Booking.
- Booking terkonfirmasi setelah pembayaran awal agregat DP 50%, 60%, 70%, atau FULL 100% berhasil diverifikasi.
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

Akses setelah checkout harus terpisah dari checkout context. Simpan hash token akses acak yang terikat pada satu Booking. Cookie host-only, Secure, HttpOnly, SameSite=Lax, tidak diletakkan di URL/localStorage/log. Grant hanya memberi akses ke ringkasan Booking yang aman, instruksi pembayaran, dan pengiriman bukti pembayaran; tidak membuka seluruh PII peserta.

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
- `DEPOSIT_AND_BALANCE` = DP tetap 50%, 60%, atau 70% dari total Booking, lalu satu kali pelunasan seluruh sisa.
- Backend menghitung nominal DP; client tidak mengirim nominal DP bebas.
- Satu PaymentObligation tetap agregat per Booking. Tidak ada PaymentObligation atau status pembayaran individual peserta.
- Pembayaran awal yang terverifikasi (DP 50/60/70 atau FULL 100%) mengubah Booking menjadi `CONFIRMED`; PaymentObligation dapat tetap `PARTIALLY_PAID` sampai saldo lunas.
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

Schema/migration di `main` saat ini masih memiliki artefak desain lama: `TemporaryRestrictedUpload`, upload KTP, dan guard/deferred trigger yang mensyaratkan KTP_FRONT. Artefak tersebut tidak boleh dipakai oleh runtime NUN V1.

Sebelum implementasi runtime checkout:
1. Audit migration dan constraint yang terkait `TemporaryRestrictedUpload`, `KTP_FRONT`, serta claim `RestrictedEvidenceRecord`.
2. Buat migration additive untuk menghapus tabel/kolom/constraint/trigger KTP upload yang tidak lagi diperlukan, tanpa mengubah sejarah migration yang sudah diterapkan.
3. Pertahankan field NIK terenkripsi dan validasi checkout NUN sesuai policy.
4. Pertahankan `PublicCheckoutContext` dan `CheckoutParticipantSlot` hanya jika masih dibutuhkan untuk konteks anonim/slot; keduanya tidak boleh mensyaratkan upload.
5. Lengkapi `PublicBookingAccessGrant` dan tes migrasi bersih/upgrade sebelum kontrak API dinyatakan final.

Jangan mengklaim schema sudah direvisi atau migration sudah diterapkan sebelum perubahan tersebut benar-benar ada dan CI memvalidasinya.

## 10. Kriteria penerimaan

- Booker dapat mengisi dirinya dan semua peserta dalam satu checkout.
- Setiap peserta memiliki record individual dan semua field wajib tervalidasi.
- NIK diperlakukan sebagai string 16 digit, dienkripsi, dimasking, dan tidak terekspos di log/analytics.
- Checkout berhasil tanpa unggahan foto/scan KTP atau Restricted Evidence KTP.
- Booking dibuat atomik dengan price snapshot, PaymentObligation, CapacityAllocation, access grant, audit, Outbox, dan idempotency.
- DP 50/60/70 atau FULL 100% yang terverifikasi mengonfirmasi Booking.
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
