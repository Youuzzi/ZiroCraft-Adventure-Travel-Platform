# SG-001 / SG-008 — Traceability Dokumentasi dan Pengujian V1

> Status: **pelacak kelengkapan dokumen; eksekusi pengujian menunggu implementasi.** Dokumen ini menghubungkan kebutuhan yang telah ditetapkan dengan spesifikasi implementasi, perilaku frontend, rancangan pengujian, dan bukti rilis. Dokumen ini tidak menyatakan bahwa kode runtime atau E2E sudah tersedia.

## 1. Tujuan dan pengendalian perubahan

Dokumen ini menjadi indeks navigasi dan pelacakan penyelesaian SG-001 dan SG-008. Dokumen diperbarui seiring perkembangan perencanaan implementasi.

Spesifikasi kanonis hanya boleh diubah melalui perubahan dokumentasi/kode yang ditinjau ketika terdapat bukti implementasi terverifikasi atau keputusan bisnis yang disetujui. Kontrak terkait, pengujian, dan status implementasi harus diperbarui secara bersamaan dalam perubahan yang sama.

## 2. Peta dokumen kanonis

| Kebutuhan | SG-001 | SG-008 |
|---|---|---|
| Desain kanonis | [Desain SG-001 V1](./sg-001-booking-public-checkout-design.md) | [Desain SG-008 V1](./sg-008-cms-media-purpose-isolation-design.md) |
| Kontrak data/storage khusus | [Kontrak Input NIK dan Perlindungan Identitas](./restricted-evidence-and-checkout-upload-contract.md) | Desain SG-008 §4–9 |
| Implementasi runtime | [Spesifikasi Implementasi Runtime SG-001](./sg-001-runtime-implementation-specification.md) | [Spesifikasi Runtime Media SG-008](./sg-008-media-runtime-implementation-specification.md) dan [Rencana Runtime SG-008](./sg-008-runtime-implementation-plan.md) |
| Kontrak expiry instruksi pembayaran awal | [API Booking/Payment](../api/api-contracts-booking-payment-v1.md) §4.1–4.2 dan [Spesifikasi Runtime SG-001](./sg-001-runtime-implementation-specification.md) | Tidak berlaku |
| Kontrak API | [API Booking/Payment](../api/api-contracts-booking-payment-v1.md) | [API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md); tidak ada customer payment-proof endpoint atau `PAYMENT_PROOF` pada NUN V1 Midtrans |
| Kontrak frontend | [Spesifikasi Integrasi Frontend](./sg-001-sg-008-frontend-integration-specification.md) | Sama |
| Otorisasi | [Matriks Otorisasi Backend](./backend-authorization-matrix.md) | Sama |
| Integrasi modul | [Kontrak Integrasi Modul Backend](./backend-module-integration-contracts.md) | Sama |
| Strategi pengujian | [Spesifikasi Pengujian Backend](./backend-testing-specification.md) | Sama |
| Keputusan bisnis | [Register Keputusan Klien](../business/client-decisions-and-open-items.md) | Keputusan retensi/legal hold yang memang menjadi kewenangan NUN; Midtrans telah dipilih sebagai provider pembayaran, sedangkan onboarding merchant dan integrasi teknis merupakan tanggung jawab bersama sesuai batas Owner/NUN dan engineering ZiroCraft |

## 3. Baseline yang telah diverifikasi

### SG-001
- Desain engineering telah ditetapkan sebagai baseline.
- Migration Prisma/SQL/API telah digabung ke `main` melalui PR #40.
- Schema saat ini mencakup Booker-level attestation, field/versi intake peserta, `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `TemporaryRestrictedUpload` sebagai artefak legacy upload KTP. Artefak tersebut tidak boleh digunakan pada NUN V1 dan wajib dihapus melalui migration additive sebelum runtime checkout diaktifkan.
- Aturan DP API/application hanya mengizinkan DP tepat 50% pada tingkat Booking; FULL tetap 100%. Client hanya memilih payment plan dan backend menghitung nominal DP. Satu Booking memiliki satu PaymentObligation dan transaksi provider agregat. Ledger alokasi immutable internal per peserta tetap wajib untuk attribution, saldo, refund, dan forfeiture; tidak ada PaymentObligation/transaksi provider individual per peserta.
- Bukti CI yang dicatat pada dokumen desain/kesiapan memvalidasi Prisma, migration PostgreSQL bersih dan pemeriksaan katalog, lint, typecheck, test, serta build.
- Runtime checkout publik, enkripsi application layer/perhitungan usia, adapter storage/scanner Restricted Evidence, frontend, dan pembacaan kelayakan peserta untuk manifest Booking terkonfirmasi belum diimplementasikan.

### SG-008
- Desain engineering ditetapkan melalui PR #44.
- Field purpose Prisma, MediaAssetUploadIntent, penegakan database, typed target binding, klaim sumber keuangan, association guards, publication checks, fail-closed backfill, preflight SQL, dan behavior probes digabung melalui PR #46.
- Pelacak status/traceability, preflight CI, dan rencana runtime ditambahkan melalui PR #47–#49.
- Preflight CI hanya memvalidasi SQL terhadap database CI yang bersih; bukan database target berisi data atau inventaris object storage.
- Adapter storage/scanner/delivery, API runtime media, worker, frontend, dan E2E belum diimplementasikan.

Pelacak ini tidak menyatakan bahwa migration database production, provisioning provider, preflight target berisi data, atau aktivasi production telah dilakukan.

## 4. Matriks traceability pengujian SG-001

| ID Pengujian | Kebutuhan / skenario | Lapisan minimum | Bukti yang diharapkan |
|---|---|---|---|
| SG001-CTX-001 | Pembuatan context dengan tepat satu target bertipe | API + PostgreSQL | Satu context, jumlah slot tepat, target/jumlah immutable |
| SG001-CTX-002 | Cookie/`X-CSRF-Token`, Origin, context, target, expiry, atau state revoked tidak sesuai; Open Trip bootstrap Origin-only token issuance dan PrivateTripRequest grant-bound token recovery salah | API/keamanan | Ditolak; token hanya berlaku untuk cookie authority yang tepat, tidak ada perubahan state atau kebocoran informasi |
| SG001-SLOT-001 | Kepemilikan slot dan binding stabil setelah urutan UI berubah | API + frontend | Slot tetap terikat ke peserta yang sama; lintas-slot ditolak |
| SG001-PAX-001 | Field wajib, jumlah peserta, NIK string/angka nol di depan, kosakata gender | Unit + API + PostgreSQL | Input tidak valid ditolak sebelum transaksi; nilai kanonis tersimpan |
| SG001-AGE-001 | Batas usia 16/17 dan perilaku jam server | Unit + API | Usia di bawah 17 ditolak; usia 17+ diterima berdasarkan hitungan server |
| SG001-ATT-001 | Booker attestation tidak ada/false/timestamp/versi dimanipulasi | API + PostgreSQL | Checkout ditolak kecuali bernilai true; timestamp/versi ditentukan server |
| SG001-PII-001 | NIK tidak valid, nilai kosong, panjang bukan 16 digit, atau angka nol di depan berubah | Frontend + API + PostgreSQL | Ditolak; NIK diperlakukan sebagai string dan tidak dikonversi ke angka |
| SG001-PII-002 | Akses baca NIK penuh tanpa permission atau kebutuhan tugas | API/keamanan | Ditolak; tampilan biasa masked; akses sensitif diaudit |
| SG001-NO-UPLOAD-001 | Checkout mencoba mengirim upload intent/foto KTP/evidence claim | Frontend + API | Tidak ada kontrol UI/endpoint upload KTP; payload tambahan ditolak/tidak digunakan |
| SG001-PII-003 | NIK muncul di log, analytics, error, atau AuditEvent umum | Keamanan + observability | Nilai lengkap tidak bocor; redaksi dan masking berlaku |
| SG001-BKG-001 | Jalur berhasil checkout Open Trip | Integrasi API | Satu Booking PENDING_PAYMENT, peserta tepat; tidak ada file KTP/evidence claim, snapshot, alokasi, kewajiban |
| SG001-BKG-002 | Data peserta tidak lengkap atau jumlah tidak cocok | API + PostgreSQL | Tidak ada penulisan parsial Booking, peserta, alokasi, atau kewajiban |
| SG001-BKG-003 | Retry dengan key/payload sama dan key sama/payload berbeda | Konkurensi API + PostgreSQL | Retry menghasilkan satu hasil logis; payload berbeda menghasilkan conflict deterministik |
| SG001-BKG-004 | Perlombaan slot kapasitas terakhir dan validasi ulang harga/state | Konkurensi PostgreSQL | Satu pemenang valid; tidak ada oversell atau state parsial |
| SG001-PRI-001 | Binding context/penerima/expiry/jumlah peserta Private Trip Offer | Integrasi API | Hanya penerima terverifikasi dan Offer yang tepat dapat diterima |
| SG001-PRI-002 | Race acceptance/expiry dan atomic conversion Private Trip Offer | PostgreSQL concurrency + API integration | Request → grant → Offer lock order dan database-time expiry; satu hasil terminal; Departure, Booking, participants, snapshots, PaymentObligation, GROUP allocation, grant revocation, AuditEvent, dan Outbox commit atomik atau rollback seluruhnya. Rujuk BKG-PRIVATE-OFFER-017..018. |
| SG001-PRI-003 | Dua Offer revision dari Request yang sama diterima bersamaan | Konkurensi PostgreSQL + API | Tepat satu Offer accepted dan satu Booking; unique request-scope tetap menjadi pertahanan terakhir. Rujuk BKG-PRIVATE-OFFER-019. |
| SG001-PRI-004 | Dua Offer berbeda berebut unit kapasitas GROUP terakhir pada Departure yang sama | Konkurensi PostgreSQL | Tepat satu alokasi berhasil; counter dan ledger konsisten. Rujuk BKG-PRIVATE-OFFER-020. |
| SG001-PRI-005 | Snapshot komersial Offer tetap immutable setelah master product/Meeting Point/itinerary berubah | API + PostgreSQL | Booking memakai nilai snapshot Offer yang dikirim/disetujui; perubahan master tidak mengubah Offer SENT atau Booking hasil konversi. Rujuk BKG-PRIVATE-OFFER-021. |
| SG001-PRI-006 | Request ditutup ketika acceptance sedang berlangsung | Konkurensi PostgreSQL + API | Request close dan acceptance memiliki satu pemenang; grant dicabut; tidak ada Booking atau alokasi kapasitas parsial. Rujuk BKG-PRIVATE-OFFER-022. |
| SG001-PRI-007 | Create/revise/send/supersede/withdraw Offer berlomba dengan acceptance | Konkurensi PostgreSQL + API | Parent Request lock menyerialisasi operasi; hanya revision SENT yang masih valid dapat diterima; tidak ada Booking ganda. Rujuk BKG-PRIVATE-OFFER-023. |
| SG001-PRI-008 | Admin withdraw SENT Offer bersamaan dengan acceptance | Konkurensi PostgreSQL + API | Withdrawal mengubah lifecycle tanpa mengubah snapshot komersial; acceptance/withdrawal hanya memiliki satu pemenang dan replay tidak menggandakan event. Rujuk BKG-PRIVATE-OFFER-024. |
| SG001-PAY-001 | Batas nominal FULL dan DP agregat Booking pada kedua jenis perjalanan | Unit + API + PostgreSQL | FULL=100%; satu DP agregat tepat 50%; satu pelunasan sisa; PostgreSQL harus menerima tepat 50.00% dan menolak 49.99%, 50.01%, 99.99%, 100%, serta NULL; tanpa PaymentObligation/transaksi provider per peserta; ledger alokasi internal tetap tersedia |
| SG001-PAY-002 | Midtrans provider event tervalidasi vs transaksi diakui dan status agregat | Adapter + API + PostgreSQL | Tidak ada PaymentSubmission/customer proof upload untuk NUN V1; hanya callback/Get Status tervalidasi yang dapat mengakui dana; UNPAID/PARTIALLY_PAID/PAID diturunkan dari PaymentObligation agregat dan terpisah dari status Booking |
| SG001-PAY-003 | Booking rombongan dengan banyak peserta dan satu pembayaran Midtrans DP agregat | API + PostgreSQL | Satu PaymentObligation dan satu instruksi/transaksi provider agregat per Booking; Booking CONFIRMED dapat bersamaan dengan PaymentObligation PARTIALLY_PAID; ledger alokasi immutable memetakan nominal ke peserta tanpa membuat transaksi provider/status kewajiban individual |
| SG001-EXP-001 | Expiry instruksi pembayaran 15 menit untuk Open Trip dan Private Trip publik | API + PostgreSQL + worker | Deadline server tersimpan; percobaan belum dibayar kedaluwarsa dan melepas kapasitas satu kali; timer browser tidak dapat memperpanjangnya |
| SG001-EXP-002 | Callback provider setelah tenggat, tetapi pembayaran berhasil sebelum tenggat | Adapter provider + rekonsiliasi API/Admin | Timestamp provider terautentikasi mencegah klasifikasi terlambat yang salah; jika kapasitas sudah dilepas, pemulihan hanya melalui keputusan Admin yang diaudit setelah pemeriksaan kapasitas; tidak ada pengambilan kapasitas otomatis |
| SG001-EXP-003 | Pembayaran benar-benar berhasil setelah expiry atau timestamp ambigu | API + alur Admin | Tidak ada reaktivasi otomatis; pembayaran masuk rekonsiliasi; tidak ada oversell; jalur refund bila kapasitas tidak tersedia |
| SG001-EXP-004 | Worker expiry dan callback pembayaran berjalan bersamaan | Konkurensi PostgreSQL + adapter provider | Hasil tunggal deterministik; tidak ada pelepasan kapasitas ganda atau konfirmasi duplikat |
| SG001-PAY-006 | Midtrans webhook signature, durable acceptance, duplicate/collision, callback out-of-order, Get Status reconciliation | Adapter contract + API + PostgreSQL + provider sandbox | PAY-MIDTRANS-015..022 lulus; hanya fakta provider tervalidasi mengakui dana, tanpa state downgrade atau transaksi ganda |
| SG001-EXP-005 | Hitung mundur frontend mencapai tenggat dan memuat ulang state server | Komponen frontend + integrasi API | Client tidak dapat memperpanjang deadline, mengonfirmasi pembayaran, atau mengambil kapasitas; arahan setelah expiry mengikuti state API |
| SG001-OPS-001 | Booking terkonfirmasi menjadi sumber peserta manifest Departure | Integrasi PostgreSQL | Manifest hanya mengembalikan peserta Booking terkonfirmasi dengan CapacityAllocation eligible |
| SG001-OPS-002 | Manifest tidak tersedia atau gagal dibaca | Integrasi API | Kegagalan read manifest tidak membuat/mengubah attendance dan tidak membatalkan transaksi konfirmasi Booking |
| SG001-PRIV-001 | Enkripsi, masking, pencarian terbatas, permission metadata/file, redaksi audit | Keamanan + integrasi | Least privilege; tidak ada kebocoran PII/evidence |
| SG001-FE-001 | Checkout browser, tampilan instruksi Midtrans, return/redirect, status pembayaran provider, dan pemulihan setelah callback terlambat | Browser E2E + provider sandbox | Booker hanya melihat instruksi yang terikat Booking; tidak ada customer receipt upload/PaymentSubmission/PAYMENT_PROOF untuk NUN Midtrans; redirect tidak mengonfirmasi paid; UI mengikuti status API dan rekonsiliasi provider |

## 5. Matriks traceability pengujian SG-008

| ID Pengujian | Kebutuhan / skenario | Lapisan minimum | Bukti yang diharapkan |
|---|---|---|---|
| SG008-PUR-001 | Taksonomi purpose dan penetapan dari server | Unit + API + PostgreSQL | Hanya lima purpose kanonis; client tidak dapat memilih purpose |
| SG008-PUR-002 | Purpose tidak dapat diubah setelah dibuat | PostgreSQL | Update langsung ditolak oleh penegakan database |
| SG008-ASSOC-001 | Purpose-association guards baseline dan Team Directory | PostgreSQL behavior probes | Lima purpose-association triggers baseline menolak purpose salah pada lima tabel asosiasi CMS/Catalog; migration Team Directory menambah trigger keenam untuk `team_member_profile_revision_media`. Sembilan association/reference paths baseline tidak sama dengan jumlah purpose-association triggers. |
| SG008-INT-001 | Pembuatan intent dan idempotency | API + PostgreSQL | Domain target, purpose, visibility, intent, audit/outbox sesuai |
| SG008-UP-001 | Capability tulis satu objek saja dan expiry | Kontrak adapter storage | Tidak dapat list/read/overwrite; capability kedaluwarsa ditolak |
| SG008-UP-002 | Verifikasi byte, ukuran, MIME, checksum, versi | Adapter storage + API | Ketidakcocokan ditolak; versi immutable yang tepat dikunci |
| SG008-SCAN-001 | Pemindaian terautentikasi atas versi yang dikunci | Worker + adapter | CLEAN/REJECTED/QUARANTINED memiliki provenance tepercaya |
| SG008-SCAN-002 | Scanner tidak tersedia, timeout, job duplikat, hasil palsu | Worker + keamanan | Fail closed; retry idempoten; identitas tidak tepercaya ditolak |
| SG008-CLAIM-001 | Attach CMS/Catalog sesuai purpose domain | API + PostgreSQL | Hanya asset milik purpose dan target/penggunaan yang diizinkan diterima |
| SG008-CLAIM-002 | Binding sumber tepat dan claim satu kali untuk Payment/Refund/Finance | Konkurensi PostgreSQL + API | Sumber/purpose salah atau claim duplikat ditolak |
| SG008-CLAIM-003 | Typed claim bukti PaymentException RETURN_FUNDS | API + PostgreSQL + concurrency | `payment_exception_return_payout_attempt_id` adalah target additive financial-claim; harus menunjuk attempt milik exception yang sama, `REFUND_PROOF`, dan hanya di-claim saat RETURN_FUNDS berhasil; ini bukan purpose-association trigger baru. Rujuk PAY-EXCEPTION-009, 015–017 dan PAY-RECON-009/010. |
| SG008-TEAM-001 | TeamMemberProfile revision-media isolation/publication | API + PostgreSQL + browser E2E | Target additive Team Directory hanya menerima CMS_CONTENT dari instalasi sama; attach CLEAN, draft PRIVATE diperbolehkan, publish/public delivery wajib CLEAN+PUBLIC+ACTIVE+published pointer. Rujuk CMS-TEAM-005, 015–025. |
| SG008-PUB-001 | Publikasi hanya CLEAN + PUBLIC + revision aktif + role yang diizinkan | PostgreSQL + API | Transaksi publish ditolak jika salah satu syarat tidak terpenuhi |
| SG008-READ-001 | List/read/attach lintas domain CMS/Catalog | API/keamanan | Akses lintas domain ditolak tanpa membocorkan keberadaan asset |
| SG008-READ-002 | Permission metadata keuangan berbeda dari permission file | API/keamanan | Grant terpisah ditegakkan dan pembacaan file diaudit |
| SG008-READ-003 | Isolasi RestrictedEvidence | PostgreSQL + API | KTP/evidence tidak pernah muncul pada list, attach, atau delivery MediaAsset |
| SG008-DEL-001 | Delivery publik untuk draft, stale, private, pending, rejected, quarantined, atau asset terlepas | API + CDN/cache | Tidak ada delivery publik |
| SG008-CLEAN-001 | Perlombaan claim dengan cleanup, penghapusan versi tepat, Legal Hold | Konkurensi PostgreSQL + storage | Objek yang sudah di-claim/ditahan tidak dihapus; retry idempoten |
| SG008-RET-001 | Evaluasi policy retensi berdasarkan kategori/purpose | Unit + PostgreSQL | Trigger/durasi sesuai kategori; tidak mengasumsikan TTL global |
| SG008-RET-002 | Legal Hold memblokir penghapusan objek utama dan turunan | API + worker + storage | Hold menjadi otoritas, diaudit, dan mencegah seluruh jalur penghapusan |
| SG008-RET-003 | Retensi lintas DB, versi objek, variant, cache CDN, dan backup | Worker + integrasi provider | Penghapusan dapat diaudit, diulang, direkonsiliasi, dan masa berlaku backup terdokumentasi |
| SG008-RET-004 | Erasure Participant/Booking dengan FK Finance, immutable allocation/refund, dan Departure History | PostgreSQL + domain integration + concurrency | PII dianonimkan dan pointer dilepas; fakta finansial/history tidak terhapus/cascade; hard DELETE hanya setelah dependency preflight |
| SG008-RET-005 | Restore DB/PITR/object version yang memuat data sebelum erasure | Restore drill + worker + storage integration | Instalasi tetap quarantine/non-public; tombstone/deletion ledger diputar ulang, Legal Hold dicek, object versions diverifikasi sebelum traffic dibuka |
| SG008-RET-006 | MediaAsset purpose retention dengan financial source association | PostgreSQL + worker + storage integration | Asset CMS/Catalog mengikuti lifecycle purpose; REFUND_PROOF/EXPENSE_ATTACHMENT mengikuti kewajiban sumber Finance; exact object version/variant/cache/backup tiap target direkonsiliasi |
| SG008-OBS-001 | Gangguan storage/scanner/CDN/KMS/worker dan alert backlog | Integrasi observability | Alert muncul dengan diagnostik yang sudah direduksi dan pemilik tindak lanjut jelas |
| SG008-REC-001 | Rekonsiliasi objek/baris yatim dan retry penghapusan | Integrasi worker | Rekonsiliasi dapat dilaporkan, dibatasi, dan idempoten |
| SG008-FE-001 | Unggah CMS/Catalog, status scan, attach, publish, retry | Browser E2E | UI terisolasi per domain mengikuti state server |
| SG008-FE-002 | Bukti/attachment keuangan dan akses terbatas | Browser E2E | Tidak ada URL publik; permission dan binding sumber tepat |

## 6. Tahapan eksekusi pengujian

### Tahap dokumentasi — saat ini
- ID pengujian, skenario, hasil yang diharapkan, lapisan minimum, dan bukti rilis telah dirancang.
- Behavior probe database dan pemeriksaan CI yang sudah ada hanya menjadi bukti untuk kode yang benar-benar diuji.
- Tidak ada pengujian yang boleh ditandai lulus hanya karena skenarionya telah ditulis.

### Tahap implementasi — nanti
1. Unit test untuk validasi domain, transisi state, pemetaan error, dan policy murni.
2. PostgreSQL integration test untuk constraint, transaksi, urutan lock, idempotency, dan konkurensi.
3. Adapter contract test untuk storage, scanner, enkripsi/manajemen kunci, dan delivery.
4. API integration test untuk otorisasi, cookie, Origin/CSRF, DTO, dan kontrak error.
5. Frontend component/accessibility test untuk state form dan unggahan.
6. Browser E2E pada stack berjalan dengan provider palsu/sandbox yang deterministik.
7. Latihan keamanan dan operasional untuk gangguan, pemulihan, penghapusan, retensi, dan audit.

### Tahap rilis — setelah implementasi
- Jalankan seluruh pengujian wajib terhadap CI dan konfigurasi release-candidate.
- Catat workflow run, commit SHA, versi manifest kemampuan environment/provider, laporan pengujian, dan waiver yang disetujui.
- Hasil pengujian hanya sah untuk commit dan environment yang benar-benar diuji.
- E2E tidak wajib untuk menyatakan rancangan dokumentasi lengkap, tetapi wajib untuk gerbang rilis runtime yang relevan.

## 7. Daftar periksa keberadaan artefak dokumentasi

Centang di bawah ini hanya menyatakan artefak terkait sudah tersedia. **Centang bukan sign-off bahwa seluruh isi telah lulus audit Docs-First lintas repository.**

### SG-001
- [x] Baseline desain bisnis/engineering tersedia.
- [x] Baseline schema dan migration telah digabung ke `main`.
- [x] Kontrak API tersedia.
- [x] Kontrak perlindungan PII NIK dan batas Restricted Evidence generik tersedia; checkout NUN V1 tidak memiliki unggahan KTP/evidence identitas.
- [x] Spesifikasi implementasi runtime backend tersedia.
- [x] Kontrak integrasi frontend tersedia.
- [x] Traceability pengujian khusus SG tersedia.
- [x] Policy WNI-only NUN V1 tercatat sebagai kebijakan instalasi; netralitas schema Core tetap menjadi kebutuhan engineering.
- [x] Kebijakan pembatalan/refund peserta telah dikonfirmasi Owner 9 Desember 2026 dan tercatat pada register keputusan serta snapshot policy; SLA refund publik tidak dijanjikan.
- [x] Baseline expiry instruksi pembayaran awal Booking (15 menit), pelepasan kapasitas, dan rekonsiliasi pembayaran terlambat tercatat; forfeiture peserta, slot, dan dana yang sudah dibayar pada H-3 telah dikonfirmasi Owner.
- [x] Kontrak API Booking/Payment mencatat expiry instruksi pembayaran awal dan perilaku rekonsiliasi pada §4.1.
- [x] API Booking/Payment §4.1–4.2 mencatat expiry awal 15 menit, response `validUntil`, otoritas server, transisi state yang sudah ada, rekonsiliasi pembayaran terlambat, serta pengecualian masa berlaku instruksi BALANCE H-3.
- [x] Spesifikasi runtime, frontend, API, dan traceability skenario telah direkonsiliasi terhadap kontrak yang diamendemen; tidak ada keputusan bisnis wajib tambahan yang menunggu NUN. Materi onboarding dan aktivasi provider tetap menjadi gerbang operasional.
- [x] Kebutuhan dan kepemilikan enkripsi/storage/scanner/provider dari sisi ZiroCraft terdokumentasi; pemilihan vendor tetap menjadi gerbang engineering/provider.

### SG-008
- [x] Desain isolasi purpose yang ditetapkan tersedia.
- [x] Penegakan Prisma/SQL dan SQL preflight CI telah digabung.
- [x] Rencana implementasi runtime yang dapat diperbarui tersedia.
- [x] Spesifikasi implementasi runtime media tersedia.
- [x] Kontrak integrasi frontend tersedia.
- [x] Traceability pengujian khusus SG tersedia.
- [x] Retensi terkonfigurasi berbasis kategori/purpose, Legal Hold, penghapusan teraudit, dan masa berlaku backup diterima sebagai baseline engineering. Tidak ada keputusan retensi tambahan yang memblokir desain; ZiroCraft menetapkan mekanisme teknis dan mengikuti kewajiban hukum yang berlaku. NUN hanya menyampaikan ketentuan khusus bila memang ada dasar hukum/operasional spesifik.
- [x] Kebutuhan dan kepemilikan storage/scanner/delivery/KMS/monitoring dari sisi ZiroCraft terdokumentasi; pemilihan vendor tetap menjadi gerbang engineering/provider.

### Gerbang environment/aktivasi SG-008 — bukan checklist kelengkapan dokumentasi
- [ ] Preflight read-only terhadap setiap database target berisi data.
- [ ] Inventaris object storage yang sudah ada beserta manifest berversi.
- [ ] Provider storage/scanner/delivery terpilih dan diverifikasi pada environment representatif.

## 8. Perbedaan dokumentasi lengkap dan implementasi lengkap

### Dokumentasi lengkap

**Dokumentasi Lengkap** berarti:
- Setiap perilaku yang relevan untuk implementasi memiliki sumber otoritatif.
- Spesifikasi API, DB, runtime, frontend, keamanan, operasional, dan pengujian saling tertaut serta konsisten.
- Setiap pilihan bisnis/infrastruktur yang belum diputuskan memiliki pemilik yang jelas dan tidak ada asumsi tersembunyi.
- Kriteria penerimaan dan urutan implementasi dapat diuji.
- Sumber yang sudah ditetapkan hanya berubah melalui pengendalian perubahan yang disetujui.

### Implementasi lengkap

**Implementasi Lengkap** berarti:
- Kode runtime dan frontend tersedia pada branch yang dituju.
- Database, adapter provider, worker, dan integrasi beroperasi.
- Pengujian otomatis dan pemeriksaan keamanan wajib lulus.
- Alur E2E lulus pada environment representatif.
- Runbook operasional, monitoring, pemulihan, retensi, dan gerbang go-live telah disetujui.

Kedua milestone ini tidak boleh disamakan. SG-001 dan SG-008 belum selesai diimplementasikan. Ketersediaan artefak spesifikasi juga belum menjadi bukti bahwa seluruh dokumentasinya telah lulus audit Docs-First.

## 9. Kriteria kesiapan PR implementasi di masa depan

PR runtime di masa depan wajib:
- Menyebut SG dan klausul/kontrak yang ditetapkan secara spesifik.
- Merujuk matriks traceability ini dan ID pengujian yang dicakup.
- Menyatakan kompatibilitas schema/API dan tidak mengubah kontrak yang telah ditetapkan secara diam-diam.
- Menyertakan pengujian positif, negatif, otorisasi, konkurensi, kegagalan, retry, dan audit sesuai ruang lingkup.
- Menyertakan observability operasional serta perilaku rollback/pemulihan.
- Tidak menyatakan seluruh SG selesai hanya berdasarkan satu PR modul parsial.

## 10. Pelacak terkait

- [Spesifikasi Implementasi Runtime SG-001](./sg-001-runtime-implementation-specification.md)
- [Spesifikasi Implementasi Runtime Media SG-008](./sg-008-media-runtime-implementation-specification.md)
- [Spesifikasi Integrasi Frontend SG-001 / SG-008](./sg-001-sg-008-frontend-integration-specification.md)
- [Rencana Implementasi Runtime SG-008](./sg-008-runtime-implementation-plan.md)
- [Matriks Kesiapan Implementasi](./implementation-readiness-matrix.md)


## 11. Traceability keputusan Owner — 9 Desember 2026

| ID uji | Domain | Skenario wajib | Bukti penerimaan |
|---|---|---|---|
| BKG-CANCEL-PARTICIPANT-001 | Booking | Pembatalan satu peserta dari lima peserta | Hanya peserta target menjadi CANCELLED; peserta lain tetap aktif; slot tidak dialihkan otomatis; CapacityAllocation tidak dilepas otomatis |
| BKG-FORFEIT-H3-001 | Booking/Payment | Peserta tidak melunasi sampai H-3 | Peserta menjadi FORFEITED; slot dan seluruh paid-share peserta hangus; peserta lain tidak ikut hangus |
| BKG-CANCEL-H0-001 | Booking/Refund | Pembatalan pada H-0 | Refund 0%; peserta CANCELLED; slot hangus |
| REFUND-TIGADEWA-001 | Refund | H-14+, H-13..H-7, dan di bawah H-7 | Refund 100%/50%/0% dari nominal yang telah dibayar peserta terkait |
| REFUND-PARTIAL-001 | Refund | Refund 50% pada paid-share peserta | Nominal tidak melebihi paid-share; satu payout sukses per Refund; attempt gagal tidak dihitung |
| RESCHEDULE-ONCE-001 | Booking/Scheduling | Reschedule pertama dan percobaan kedua | Maksimal satu kali; paling lambat H-7; harga sama; tanpa biaya tambahan; availability tujuan wajib |
| PII-NIK-NO-UPLOAD-001 | Identity/Booking | Checkout peserta tanpa file KTP | NIK 16 digit sebagai string; terenkripsi/masked; tidak ada endpoint/UI/upload intent/scanner KTP |
| MIDTRANS-WEBHOOK-001 | Payment/Integration | Webhook valid, invalid signature, replay, duplikat, out-of-order, nominal berbeda, callback terlambat | Hanya callback tervalidasi yang dapat mengubah fakta pembayaran; seluruh anomali masuk exception/audit |
| MIDTRANS-REFUND-001 | Refund/Integration | Metode yang mendukung dan tidak mendukung refund API | Refund otomatis hanya bila didukung; jalur manual memiliki payout reference dan bukti |

Atribusi pembayaran peserta harus dapat direkonsiliasi ke satu PaymentObligation dan settlement agregat Booking. Pengujian wajib mencakup rounding, partial refund, forfeiture, serta ceiling refund agar tidak ada jumlah yang dibayarkan/dikembalikan dua kali.


## 12. SG-001 cleanup test gate — tanpa KTP upload

Audit terhadap `packages/database/prisma/tests` pada `main` menemukan `schema_catalog_assertions.sql` dan `sg008_media_purpose_behavior.sql`, tetapi belum ada dedicated PostgreSQL behavior probe untuk SG-001. Setelah migration cleanup, tambahkan probe SG-001 yang menguji:

| Test ID | Skenario | Hasil wajib |
|---|---|---|
| SG001-NO-EVIDENCE-001 | Booking V1 lengkap dengan Booker attestation, seluruh peserta, dan slot valid tanpa RestrictedEvidence/upload | Commit berhasil; tidak ada record/file identitas yang dibuat. |
| SG001-BOOKING-002 | Jumlah peserta kurang/lebih dari participant_count atau field wajib tidak lengkap | Commit ditolak oleh guard yang tetap aktif. |
| SG001-SLOT-003 | Slot tidak ada, duplikat, atau berasal dari checkout context lain | Commit ditolak; tidak ada cross-context binding. |
| SG001-CONTEXT-004 | Completion context dengan Booking target/count yang tidak cocok atau slot count tidak tepat | Commit ditolak. |
| SG001-LEGACY-005 | Upgrade fixture dengan TemporaryRestrictedUpload/KTP_FRONT historis | Migration berhenti bila disposition belum disetujui; data/objek historis yang wajib dipertahankan tidak hilang. |
| SG001-CATALOG-006 | Catalog sesudah cleanup | Tidak ada TemporaryRestrictedUpload, relation-dependent object, KTP pair CHECK/index, atau deferred evidence checkout trigger; semua jumlah catalog sesuai clean deploy. |

Catalog assertion saja tidak membuktikan fungsi deferred trigger. Probe harus menjalankan transaksi nyata dan memeriksa hasil saat COMMIT, termasuk rollback saat guard gagal. Tambahkan clean deploy dari nol dan upgrade fixture dari schema setelah SG-001/SG-008, bukan hanya menjalankan SQL fragment terisolasi.

Status saat audit: probe SG-001 tersebut belum ada pada `main`; ini blocker migration/runtime, bukan bukti bahwa checkout tanpa upload telah lulus pengujian database.


## 13. Audit gap DP fixed 50% — 10 Desember 2026

Migration SG-001 pada `main` saat ini masih mendefinisikan `payment_obligations_deposit_amount_ck` dengan batas `deposit_amount >= ROUND(amount_due * 0.50, 2)` dan `< amount_due`. Constraint tersebut menerima DP di atas 50%, sehingga belum menegakkan keputusan bisnis V1. Migration additive harus mengganti constraint menjadi equality `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk `DEPOSIT_AND_BALANCE`, tetap `deposit_amount IS NULL` untuk `FULL`, dan menggunakan preflight fail-closed jika ada kewajiban historis yang tidak sesuai. Jangan mengubah nominal transaksi historis otomatis. Dedicated behavior probe wajib menguji nominal 50.00% berhasil serta 49.99%, 50.01%, 99.99%, 100%, dan NULL ditolak. Probe catalog yang sekarang hanya menyalin CHECK produksi ke temporary table dan menguji batas minimum 50%; probe itu harus diperbarui bersamaan dengan migration.

## 14. Rekonsiliasi SG-001: hasil audit source main — 10 Desember 2026

**Field peserta:** API menerima NIK sebagai string 16 digit, sedangkan Prisma menyimpan identity_reference_ciphertext BYTEA tanpa kolom plaintext. SQL hanya mensyaratkan ciphertext nonkosong pada intake V1; format digit dan enkripsi adalah tanggung jawab runtime. DOB diwajibkan SQL, tetapi batas usia 17 tahun harus diuji pada server saat checkout karena belum ada CHECK usia. Gender MALE/FEMALE memiliki CHECK. Alamat KTP adalah teks yang diketik dan dienkripsi, bukan foto; emergency contact wajib dan health notes opsional. Status peserta main hanya ACTIVE; CANCELLED/FORFEITED membutuhkan migration additive.
**DP:** Migration integrity awal menegakkan equality 50%, tetapi migration SG-001 menggantinya dengan rentang >=50% dan <100%. Catalog assertion saat ini memeriksa ekspresi rentang dan probe menerima 50.01% serta 99.99%. Karena keputusan Owner adalah DP tepat 50%, migration additive harus mengembalikan equality, preflight fail-closed untuk kewajiban legacy yang tidak cocok, dan catalog/behavior probes harus menerima hanya 50.00% serta menolak 49.99%, 50.01%, 99.99%, 100%, dan NULL. FULL tetap 100% dengan deposit_amount NULL. Tidak boleh ada perubahan otomatis terhadap riwayat transaksi.
**Keterbatasan bukti test saat ini:** schema_catalog_assertions.sql berisi catalog checks dan DP CHECK probe, tetapi bukan dedicated SG-001 transaction behavior probe. Test DP yang ada saat ini menguji rentang lama, bukan fixed 50%. Checkout tanpa evidence, Booker/participant/slot/context deferred guard, dan rollback transaksi harus diuji melalui dedicated probe yang menjalankan transaksi nyata setelah migration cleanup.

**Dependency/trigger cleanup yang wajib dibuktikan pada probe SG-001:**
- Commit Booking V1 tetap menjalankan deferred guard pada Booking dan BookingParticipant, tetapi tidak lagi memerlukan RestrictedEvidence atau upload KTP.
- Penyelesaian PublicCheckoutContext tetap menjalankan deferred context guard untuk kecocokan target Booking, participant_count, dan exact slot count; tidak ada klaim upload/evidence.
- Trigger RestrictedEvidence deferred dan temporary-upload immutable harus tidak ada; fungsi `prevent_claimed_temporary_upload_mutation()` tidak lagi tersisa sebagai fungsi yatim.
- Trigger identity context, slot immutable, dan intake-version monotonic tetap ada.
- Catalog test menghapus object-name assertions untuk temporary upload, KTP_FRONT unique index, deferred evidence trigger, dan upload immutable trigger. Pertahankan object assertions context/slot/participant-slot dan completion guards yang masih digunakan.
- Test positif: checkout lengkap tanpa satu pun RestrictedEvidence/media upload dapat commit. Test negatif: participant count mismatch, participant field wajib tidak lengkap, context target mismatch, dan slot count mismatch tetap rollback. Test juga membuktikan RestrictedEvidence generik yang sah tetap dapat dibuat sesuai policy tanpa memengaruhi kelulusan checkout.


## 15. Ketepatan cakupan catalog assertion — 10 Desember 2026

Audit ulang script catalog mengonfirmasi exact-count IF checks untuk 100 tabel, 100 PK, 187 FK, 33 FK komposit, 122 unique index non-PK, 25 partial/expression unique index, 48 operational index, 198 CHECK, dan 53 user trigger (`IF trigger_count <> 53`). Pemeriksaan nama trigger kritis tetap terpisah. Catalog assertion masih menyebut tabel/kolom/CHECK upload KTP, index KTP, trigger evidence deferred, dan trigger immutable temporary upload; hapus/ganti assertion tersebut dalam target migration cleanup, lalu hitung ulang semua exact count dari clean deploy. Jangan mengendurkan assertion trigger count atau menghapus pemeriksaan trigger kritis hanya untuk meloloskan cleanup.
DP probe yang ada menyalin CHECK produksi ke temporary table dan saat ini menerima 50.00%, 50.01%, serta 99.99%. Probe harus diperbarui agar hanya menerima 50.00% dan menolak 49.99%, 50.01%, 99.99%, 100%, serta NULL. Ini tetap hanya CHECK behavior, bukan bukti deferred checkout behavior.


**Kandidat expected catalog setelah cleanup (belum final):** 99 tabel, 99 PK, 184 FK, 32 FK komposit, 117 non-PK unique indexes, 22 partial/expression unique indexes, 46 operational indexes, 188 CHECK, dan 51 user triggers. Perhitungan mengikuti query `schema_catalog_assertions.sql`: unique_index_count mencakup semua non-PK unique index, termasuk partial unique index. Karena itu drop dua unique constraints dan tiga partial unique indexes upload/KTP mengurangi total unique sebanyak lima. Wajib jalankan clean deploy dengan migration final dan verifikasi catalog aktual sebelum mengunci expected counts.
