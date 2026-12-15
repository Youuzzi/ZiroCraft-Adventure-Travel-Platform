# Kontrak Input NIK dan Perlindungan Identitas — NUN ADVENTURE V1

> Status: kontrak input NIK dan perlindungan PII untuk checkout NUN V1. Foto/scan KTP tidak dikumpulkan. Dokumen ini bukan spesifikasi aktivasi capability Restricted Evidence generik.

## 1. Keputusan V1

- Formulir peserta meminta NIK 16 digit sebagai string, nama sesuai KTP, tanggal lahir, gender, nomor WhatsApp, alamat sesuai KTP untuk kebutuhan SIMAKSI, kode booking pendakian/SIMAKSI, dan data kontak darurat.
- Peserta mengetik NIK secara langsung. Website **tidak menyediakan unggahan foto/scan KTP**, baik sisi depan maupun belakang.
- V1 tidak membuat `TemporaryRestrictedUpload`, KTP upload intent, upload URL, proses scanner KTP, atau `RestrictedEvidenceRecord` untuk foto KTP.
- Bukti refund dan lampiran Finance menggunakan MediaAsset privat dengan purpose yang sesuai. NUN V1 memakai Midtrans dan tidak menyediakan customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF; manual-payment proof upload hanya ekstensi generik untuk instalasi lain, bukan alur checkout NUN.

## 2. Perlindungan NIK

- NIK diperlakukan sebagai data identitas sensitif: simpan sebagai string, validasi 16 digit sesuai kebijakan NUN WNI-only, enkripsi saat tersimpan, masking pada tampilan, dan batasi pembacaan berdasarkan permission serta scope.
- Jangan gunakan NIK sebagai primary key, business identifier publik, URL, DOM ID, analytics property, atau idempotency key.
- Jangan mencatat NIK lengkap pada application log, audit event biasa, tracing, telemetry, atau laporan error.
- Akses baca NIK harus memiliki alasan dan jejak audit sesuai kebijakan akses PII. Ekspor massal NIK tidak tersedia pada V1.

## 3. Batas Core reusable

Core tidak boleh mengunci semua instalasi pada NIK sebagai satu-satunya jenis identitas. Policy identitas dikonfigurasi per instalasi. NUN V1 memilih NIK; instalasi lain dapat memilih dokumen identitas lain sesuai kebutuhan dan hukum setempat. Mekanisme abstraksi identitas tidak berarti Core harus menyediakan upload dokumen jika policy instalasi tidak memerlukannya.

Restricted Evidence adalah capability generik opsional yang terpisah dari MediaAsset. Capability ini tidak aktif pada NUN V1 dan tidak menjadi bagian checkout, tidak menerima foto KTP, serta tidak menjadi prasyarat Booking. Jika instalasi lain memiliki kebutuhan sah untuk mengaktifkannya, storage, permission, retention, dan audit harus ditetapkan melalui kontrak terpisah.

## 4. Data historis KTP dan Restricted Evidence

- `KTP_FRONT` yang mungkin sudah tersimpan dari implementasi/migrasi historis bukan kebutuhan intake baru dan tidak boleh diminta, dibuat, atau dijadikan syarat checkout NUN V1.
- M1A pada `main` telah menghapus `TemporaryRestrictedUpload` dan guard/constraint KTP-specific dari schema serta deferred checkout path. Tidak boleh dibuat migration cleanup kedua hanya untuk mengulang perubahan tersebut. Record atau object historis yang mungkin masih berada pada penyimpanan eksternal tidak otomatis dihapus; keberadaan dan disposition-nya diverifikasi melalui populated-database/provider-object preflight sebelum deployment atau cleanup operasional.
- Data historis yang masih wajib disimpan dipertahankan sesuai retention/Legal Hold; penghapusan object yang memang telah disetujui dilakukan melalui workflow storage terpisah dan terverifikasi, bukan efek samping `DROP TABLE`.
- Tidak ada migration yang boleh mengubah atau mengenkripsi ulang NIK historis sebagai bagian dari cleanup KTP.

## 5. Kriteria penerimaan

- Checkout dapat diselesaikan tanpa mengunggah file identitas apa pun.
- Tidak ada endpoint, model runtime, UI, atau permission untuk unggah foto KTP pada alur Booking NUN V1.
- NIK tetap dienkripsi, dimasking, dan tidak muncul di log/analytics.
- Penghapusan upload KTP tidak menghapus upload bukti pembayaran, refund, atau lampiran biaya yang memiliki kontrak terpisah.

## 6. Dokumen terkait

- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
- [Kontrak API Booking dan Pembayaran](../api/api-contracts-booking-payment-v1.md)
- [Desain Checkout SG-001](./booking-public-checkout-design.md)
- [Spesifikasi Keamanan Identitas](./identity-security-implementation-specification.md)
