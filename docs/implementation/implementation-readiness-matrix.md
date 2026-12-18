# Matriks Kesiapan Dokumentasi, Skema, Runtime, dan Implementasi V1

> **Status sumber:** dipulihkan dari baseline `main` untuk crosswalk dan provenance. Matriks kesiapan modul dan release gate; snapshot status bertanggal 16 Desember 2026. Dokumen ini bukan sumber status implementasi terkini dan tidak boleh mengesampingkan D1–D10 atau T. Untuk status/evidence terbaru, gunakan [Implementation Progress](./ImplementationProgress.md).


> **Batas operasional V1:** panduan peserta PRE_TRIP adalah konten CMS. Koordinasi peserta dan kru, konfirmasi kehadiran, pengingat, keterlambatan, serta penggantian kru merupakan tanggung jawab operasional NUN di luar Core. Tidak ada penyimpanan readiness PRE_TRIP, checklist bukti, approval, attendance, atau check-in. Manifest Departure dibaca dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat. Kemampuan kru V1 hanya roster sederhana per Departure yang dikelola Admin; konfirmasi, ketersediaan, dan komunikasi tetap offline. Lihat [Model Operasional V1](../business/business-workflows.md).

> Status: penilaian ulang 16 Desember 2026. `origin/main` pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` memuat 114 Prisma models/tables dan 28 migration directories. Dokumen sebelumnya mencatat CI post-merge #2659 SUCCESS pada SHA tersebut; log run tidak tersimpan di working tree dan klaim itu tidak diverifikasi ulang pada checkpoint ini. Branch `origin/feat/sg008-media-runtime-rush-main` (PR #137) tetap terpisah dari `origin/main`; source/fiturnya bukan bukti implementasi baseline. M1A–M1D, M2A, M2B, M2D, M2E, M2G, M3A, M3B, M3B2, M3C, M3E, dan M3F tersedia pada `origin/main` sesuai scope masing-masing. Global documentation sign-off dan production-readiness tetap gerbang terpisah.

> **Status tracking:** tabel dan catatan PR dalam matriks ini adalah snapshot readiness/provenance bertanggal 16 Desember 2026. Tracker progres implementasi terkini dan evidence per modul berada di [Implementation Progress Checklist](./implementation-progress-checklist.md). Jangan menafsirkan kembali snapshot historis sebagai progres terbaru atau mengubah statusnya tanpa evidence baru.

## 1. Baseline repository

| Area | Kondisi pada `main` |
|---|---|
| Fondasi API NestJS | Tersedia |
| Health | Runtime tersedia |
| Identity & Access | Fondasi runtime tersedia sebagian, termasuk autentikasi sesi, MFA/TOTP, permission guard, step-up, audit, dan kontrol keamanan terkait; belum boleh dianggap seluruh alur identitas produksi selesai |
| Prisma/PostgreSQL | 114 Prisma models/tables dan 28 migration directories pada `main` setelah PR #138; angka constraint/index harus mengikuti hasil audit katalog terbaru |
| CMS runtime | Belum tersedia pada `main`; backend Page `TEAM_DIRECTORY`, TeamMemberProfile, CMS/Catalog media API, dan lifecycle Media tersedia pada PR #137 (belum merge) |
| Catalog/Product/Pricing runtime | Belum tersedia |
| Departure/Scheduling/Capacity runtime | Belum tersedia |
| Booking/Private Trip runtime | Belum tersedia |
| Payment/Refund runtime | Belum tersedia |
| Operations/Crew runtime | Backend M2E CrewProfile Admin, private-contact, Departure Crew Roster, dan Departure History roster snapshot 100% selesai dalam scope modul; Admin UI dan Operations runtime lain tetap terpisah |
| Finance runtime | Tersedia sebagian: Expense Void dan FinanceAdjustment create/reversal backend tersedia; Finance runtime keseluruhan belum tersedia |
| Outbox/Notification worker | Belum tersedia |
| Deployment production | Belum tersedia |

CI saat ini memeriksa instalasi dependency, validasi dan pembuatan Prisma Client, penerapan migration pada PostgreSQL 18.7, pemeriksaan katalog schema, lint, typecheck, test, dan build. CI hijau hanya membuktikan pemeriksaan tersebut pada lingkungan CI; bukan bukti kesiapan production, integrasi provider, object storage, pemulihan backup, atau perilaku runtime yang belum dibuat.

## 2. Matriks kondisi per modul

Status dokumentasi pada tabel ini membedakan kontrak yang telah direkonsiliasi dari kesiapan implementasi. Pemeriksaan identifier terdahulu (760 referensi test pada 88 baris Data Traceability dan 116 permission identifier pada tiga kontrak API detail) adalah validasi struktur, bukan bukti test atau runtime. Audit Register terkini mencatat 66 dokumen isi: 23 `FULL AUDIT COMPLETE` dan 43 `PARTIAL CROSS-AUDIT`; dokumen parsial masih memerlukan audit penuh atau penutupan gap yang didukung bukti. Populated production database, provider object versions, secrets/key recovery, deployment topology, dan restore evidence belum diverifikasi. Keberadaan spesifikasi, endpoint draft, schema, atau workflow CI tidak otomatis berarti modul siap diimplementasikan atau dirilis.

| Modul | Kondisi dokumentasi | Fondasi schema pada `main` | Runtime pada `main` | Status dan pekerjaan tersisa |
|---|---|---|---|---|
| API / Health | Kontrak dasar tersedia; perlu pemeriksaan konsistensi akhir | Tidak memerlukan schema domain khusus | Health runtime tersedia | Fondasi tersedia. Pemeriksaan production dan observability tetap diperlukan. |
| Identity / Access | Kontrak login/MFA, RBAC, staff lifecycle/session revoke, M2B invitation/reset, dan Owner bootstrap telah dicross-audit; M2B runtime contract kini terimplementasi | Model identitas, sesi, MFA, recovery, rate limit, invitation, dan password-reset token tersedia | Fondasi runtime + M2B invitation/reset, encrypted delivery worker, CSRF token issuance/guard tersedia | Identity/Access tetap belum production-ready: First Owner bootstrap command serta IAM-014 role catalog/assignment read dan grant/revoke role ADMIN tersedia pada PR #137, belum tersedia di `main` sebelum merge; bootstrap production masih menunggu deployment verification. Fondasi autentikasi/otorisasi yang sudah ada tetap berlaku. Password change, staff lifecycle/session revoke-all, delivery provider deployment config, CSRF coverage lintas modul, browser E2E, secret provisioning, dan key recovery/rotation masih menjadi gate. |
| CMS | Spesifikasi runtime CMS dan Team Directory tersedia; audit publication/media/Team Profile selesai pada sub-area, final cross-audit CMS/frontend telah dilakukan; backend Page `TEAM_DIRECTORY` dan TeamMemberProfile tersedia pada PR #137, UI masih belum tersedia | Page/revision/site config/media/navigation/FAQ/gallery tersedia pada `main`; TeamMemberProfile, revision, revision-media, dan runtime Page `TEAM_DIRECTORY` ditambahkan secara additive pada PR #137 | `main`: belum ada runtime CMS/Team Profile. PR #137: Page `TEAM_DIRECTORY`, TeamMemberProfile Admin/Public, CMS/Catalog media API, serta Media lifecycle/cleanup backend tersedia | UI Admin/website, verifikasi role mapping deployment, bukti provider/staging, dan E2E upload–scan–variant–association–publish–public delivery masih harus ditutup. Runtime Catalog dan template Page selain `TEAM_DIRECTORY` belum tersedia. Team Profile tetap memakai media `CMS_CONTENT` dan kontak WhatsApp resmi dari konfigurasi; tidak menggunakan CrewProfile operasional. |
| Catalog / Product | Blueprint dan kontrak API/domain telah dicross-check; runtime Catalog tetap belum tersedia | TravelProduct/revision/destination/category/relations serta relasi media tersedia | Tidak ada runtime Catalog | Kepemilikan Catalog dan tujuan CATALOG_CONTENT sudah ditetapkan pada desain/schema. Runtime list/upload/attach/publikasi belum tersedia. Registry field TravelProduct contentSnapshot harus terversi dan diuji kompatibilitasnya. |
| Pricing | Kontrak package, inclusions, Meeting Point, dan add-on telah dicross-check terhadap Catalog/Booking; runtime Pricing tetap belum tersedia | Model package, inclusion, MeetingPoint price, dan add-on tersedia | Tidak ada runtime Pricing | ZiroCraft menetapkan formula, validasi, dan snapshot. Default V1 adalah penyesuaian harga Meeting Point nol; konfigurasi non-nol hanya diaktifkan bila NUN kelak memasukkan nilai komersial melalui CMS/Admin. |
| Scheduling / Capacity | Cross-audit kapasitas, reschedule history, cancellation, TripExecution, dan module ownership telah dilakukan; runtime Scheduling tetap belum tersedia | Departure, capacity, itinerary, dan mapping tersedia | Tidak ada runtime Scheduling | Kontrak Scheduling/Capacity dapat diimplementasikan setelah dependency Pricing sesuai urutan pada workplan. Manifest adalah read model dari Booking terkonfirmasi dan CapacityAllocation eligible; tidak ada schema/workflow attendance. SG-003 tidak memiliki persistence PRE_TRIP. |
| Booking / Private Trip | Use case, transaksi, API, integrasi, dan pengujian memiliki dokumen rancangan; kesiapan runtime belum dinyatakan matang | Schema/migration `main` menyediakan field peserta, Booker attestation, checkout context/slot, M1A–M1D, lifecycle peserta M2D, dan access grants M2A. Artefak upload KTP tidak ada pada schema `main`; NUN V1 hanya menerima NIK teks. Generic identity-document policy lintas instalasi belum tersedia. | Core Booking/Private Trip runtime belum tersedia secara lengkap | DP agregat Booking tepat 50% atau FULL 100%; satu PaymentObligation per Booking dengan ledger alokasi nominal internal per peserta. Populated-database preflight tetap wajib sebelum deployment. Gerbang runtime meliputi checkout, validasi/enkripsi NIK, perhitungan usia, cookie dan route access grant Booker/Private Trip, transaction/concurrency, security, serta E2E. Checkout context COMPLETED tidak boleh digunakan sebagai credential. Tidak ada customer account, OTP, participant self-confirmation, intake link, guardian flow, atau attendance subsystem. |
| Payment / Refund | M3B PaymentException dan M3B2 RefundPayoutException telah tersedia pada schema/runtime `main`; core payment orchestration dan Midtrans provider adapter tetap paket terpisah | PaymentObligation/refund/payout persistence, M1B exact-50%, M1D one-successful-payout guard, M3A participant allocation, M3B receipt/application/return resolution, M3B2 exceptional payout, dan M3C typed reconciliation tersedia pada `main` | Exception flows tersedia pada `main`; Media Runtime lokal untuk upload proof tersedia pada PR #137 (belum merge dan belum diverifikasi di staging); Midtrans adapter belum tersedia | Core payment calculation/verification, full refund lifecycle orchestration, dan Midtrans callback/provider adapter belum tersedia. M3D export/archive tetap menjadi gap terpisah. NUN V1 tidak memiliki customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF; manual-payment capability tetap generic untuk instalasi lain. M3B2 hanya mengakui exception VERIFIED sebagai exceptional cash-out; REJECTED/payout attempts bukan cash. Booking dapat CONFIRMED saat DP agregat terverifikasi sementara PaymentObligation PARTIALLY_PAID. Kebijakan refund peserta dan forfeiture H-3 tetap berlaku. |
| Operations | Kontrak manifest, TripExecution, checklist ON_TRIP/POST_TRIP, dan Departure History tersedia sebagai rancangan | TripExecution/checklist/history tersedia; tidak ada DeparturePreparation, attendance, atau check-in persistence | Tidak ada runtime Operations | Manifest dibaca dari Booking terkonfirmasi dan CapacityAllocation eligible. Tidak ada workflow kehadiran fisik. Checklist hanya ON_TRIP/POST_TRIP. |
| Crew | SG-004 dan CrewProfile Admin backend tersedia pada `main` melalui M2E | CrewProfile version dan DepartureCrewRosterEntry tersedia melalui migration M2E; CrewAssignment tetap deferred dan tidak digunakan pada NUN V1 | CrewProfile CRUD, private-contact audit, roster CRUD, history snapshot, dan concurrency tests tersedia; Admin UI tetap terpisah | NUN V1 memakai installation-scoped permissions pada database terisolasi per client; exact Departure/entry binding ditegakkan oleh API. Tidak ada per-user Departure ACL. Admin UI terpisah. Team Directory CMS adalah aggregate terpisah. |
| Finance | M3E Expense Void dan M3F Finance Adjustment backend 100% selesai dalam scope modul melalui PR #129; M3C Finance Reconciliation backend 100% selesai dalam scope modul dan merged melalui PR #136 (commit `430fcbf`) | Void provenance, terminal immutability, actor-bound idempotency, typed reconciliation sources, full reversal, trusted SYSTEM_IMPORT command, dan audit tersedia di main | Expense Void, FinanceAdjustment create/reversal, serta endpoint reconciliation list/create/reverse tersedia di main | M3C backend selesai sesuai scope. M3D export/archive, Finance frontend, parser statement spesifik provider, dan provisioning credential production tetap modul/gerbang terpisah. |
| Outbox / Notification | Kontrak integrasi dan worker telah dicross-check untuk event ownership, retry, dan provider delivery; worker/provider adapter tetap belum tersedia | OutboxMessage/NotificationTemplate/Delivery/Attempt tersedia | Tidak ada worker | Worker dan adapter provider belum tersedia. Konfigurasi provider, sender identity, dan kebijakan persetujuan notifikasi harus diselesaikan sebelum aktivasi. Koordinasi WhatsApp operasional NUN tetap manual. |
| Audit / Evidence / Retention | Kontrak audit, keamanan, dan retensi tersedia sebagai rancangan | AuditEvent/LegalHold/RestrictedEvidence/DataRetention tersedia | `main`: fondasi audit/retensi legacy; PR #137: `RetentionSubject`/`RetentionAssignment` polymorphic khusus `MEDIA_ASSET` dan cleanup worker, belum merge | Restricted Evidence generik tidak diaktifkan pada NUN V1 dan bukan blocker checkout. PR #137 menyediakan MediaAsset retention assignment/cleanup dengan locking, retry, dan exact-version handling; producer approval/assignment untuk lifecycle nyata, provisioning, dan staging proof belum selesai. Generic Booking/Participant retention, direct typed LegalHoldSubject linkage, dan erasure/anonymization PII belum tersedia. Legacy `retention_days` backfill harus mengarantina NULL/0/invalid ACTIVE policy dan membuktikan jumlah migrated/retained/quarantined/manually resolved sebelum aktivasi. Bukti refund/Finance memakai private MediaAsset SG-008, bukan Restricted Evidence; NUN Midtrans V1 tidak memiliki customer payment-proof upload. Participant yang masih direferensikan ledger dianonimkan, bukan dihapus; financial facts dipertahankan. Restore V1 memakai quarantine dan rekonsiliasi operator; tidak ada RCJ atau jaminan replay otomatis tombstone pasca-backup. Finance archive merupakan target terpisah yang memerlukan trusted eligibility, approved policy/legal basis/duration, empat typed source FK, immutable archive generation, exact-version verification, Legal Hold, safe detachment/tombstone, worker, restore, dan acceptance evidence. Historical/ambiguous records tetap quarantine/no-action. |

**Keputusan desain engineering:** model target generik `RetentionSubject` + `RetentionAssignment` telah dipilih untuk lifecycle retensi lintas domain. Model target tersebut mencakup typed source FK Booking/Participant dan MediaAsset, snapshot policy/basis/action/duration/version yang immutable, serta due timestamp; Legal Hold akan terikat langsung ke subject retensi. Implementasi PR #137 baru mencakup subject/assignment `MEDIA_ASSET`, belum FK Booking/Participant, direct typed LegalHoldSubject linkage, atau producer approval/assignment generik. Worker hanya boleh menyelesaikan target setelah DB/Outbox intent atomik, propagasi eksternal idempoten, dan konfirmasi per target; source pointer hanya dilepas setelah destructive action sah dan tombstone non-PII dipertahankan.

**OPEN — ENGINEERING / generic Retention dan Finance archive blocker:** typed Booking/Participant subject, generic lifecycle assignment producer/approval, safe historical backfill, direct typed Legal Hold linkage/race handling, Finance archive schema/worker, external archive propagation, dan acceptance evidence belum tersedia. PR #137 telah menyediakan MediaAsset-specific retention assignment dan cleanup worker dengan locking/retry/exact-version handling; kemampuan itu tidak membuktikan generic Booking/Participant erasure atau Finance archive. Historical records tanpa start date/provenance tepercaya harus dikarantina, bukan diberi deadline tebakan. NUN/legal owner tetap harus menyetujui durasi dan legal basis per kategori sebelum policy diaktifkan.

| Operasi production | Dokumen deployment, secret, backup, observability, dan runbook tersedia; production-readiness review terpisah tetap diperlukan | Command backup lokal terenkripsi untuk PostgreSQL + Media Storage tersedia pada PR #137; verifikasi artifact memakai pg_restore --list dan tar -tzf | Belum dideploy | Belum siap. Command masih manual dan belum memiliki scheduler, off-site copy, CMS history/export, alerting, restore orchestrator/drill, RPO/RTO, provider, secret/key custody production, monitoring, kepemilikan insiden, dan bukti staging. Backup command bukan bukti pemulihan penuh atau snapshot atomik DB/media. |

## 3. Batas desain dan urutan kerja

Dokumentasi dan fondasi schema SG-001 serta SG-008 tersedia pada `main`. Runtime SG-001 belum diimplementasikan. Untuk SG-008, `main` masih belum memiliki runtime Media; PR #137 menambahkan backend Media lifecycle/cleanup, TeamMemberProfile, serta CMS Page `TEAM_DIRECTORY` secara additive dan belum di-merge. PR #128 membawa fondasi M1/M2/M3 awal; PR #129 menuntaskan acceptance backend M2E/M3E/M3F; PR #136 menuntaskan M3C; PR #138 merekonsiliasi dokumentasi M3C. Ketersediaan schema atau CI tidak berarti seluruh frontend, provider staging, Finance runtime, atau deployment selesai.

Urutan dependensi pada [Rencana Kerja Implementasi V1](./v1-implementation-workplan.md) tetap menjadi referensi historis. Batch M1/M2/M3 yang dinyatakan tersedia pada bagian pembaruan PR #128 sudah melewati tahap implementasi awal dan CI; pekerjaan lanjutan hanya dimulai setelah batch berjalan ditutup dan scope berikutnya disetujui:

1. **SG-001 — Booking/checkout:** fondasi desain dan Prisma/SQL tersedia. Abstraksi identity document policy generik masih menjadi gap schema (IDENTITY-001). Runtime checkout, layanan enkripsi NIK, perhitungan usia, dan validasi PII belum tersedia. Upload foto KTP serta Restricted Evidence KTP dikeluarkan dari V1. WNI-only adalah kebijakan instalasi NUN; schema Core tetap nationality-neutral. Instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan. Pelunasan BALANCE memiliki tenggat H-3 dan tidak mewarisi aturan expiry 15 menit. Pembayaran terlambat masuk rekonsiliasi dan tidak mengaktifkan ulang Booking atau mengambil kapasitas otomatis.
2. **SG-008 — CMS/Media:** `main` memiliki purpose/association baseline; PR #137 menambahkan upload/complete/scan/variant/delivery/cleanup backend, TeamMemberProfile lifecycle, dan Page `TEAM_DIRECTORY` runtime secara additive. Yang masih harus dibuktikan adalah preflight database/storage target, persistent filesystem dan ClamAV pada staging/VPS, reverse proxy/no-store, E2E upload–scan–variant–association–publish–delivery, role mapping, dan UI Admin/website. Adapter provider/CDN eksternal bukan prasyarat NUN V1 lokal. Finance CLAIMED evidence tetap dikecualikan dari orphan cleanup dan menunggu RETENTION-MEDIA-003 approved source eligibility + safe archive/detachment. Restricted Evidence tetap merupakan domain penyimpanan terpisah untuk kebutuhan tenant yang menggunakannya; bukan prasyarat checkout NUN V1.
3. **Operations/Crew:** PRE_TRIP readiness dan attendance tetap di luar V1. Backend CrewProfile Admin, private-contact, Departure Crew Roster, dan Departure History roster snapshot tersedia pada `main` melalui M2E. Frontend/UI dan integrasi operasional lintas repository tetap terpisah.
4. Untuk pekerjaan lanjutan di luar batch PR #128, lakukan pemeriksaan dependensi dan kesiapan lintas repository sebelum membuka modul berikutnya.

Fondasi durable rate limiting dan MFA challenge expiry sudah berada di `main`. Status tersebut tidak boleh dipakai sebagai bukti bahwa seluruh Identity & Access atau security production telah selesai.

## 4. Kriteria kesiapan setiap PR implementasi

Setiap PR implementasi wajib:
- Merujuk satu atau lebih Use Case ID.
- Mengimplementasikan tanggung jawab modul yang terbatas; tidak melakukan penulisan langsung ke tabel milik modul lain.
- Memperbarui kontrak API/OpenAPI bila relevan, matriks otorisasi, data traceability, kontrak integrasi, spesifikasi transaksi, dan spesifikasi pengujian.
- Menyertakan migration dan pemeriksaan katalog bila schema berubah.
- Menyertakan unit test serta PostgreSQL integration/concurrency test untuk invariant database.
- Memastikan setiap Test ID kritis memiliki skenario eksplisit pada Backend Testing Specification atau spec test khusus; rentang placeholder di Data Traceability bukan acceptance evidence sampai case dan file test tersedia.
- Menyertakan pengujian otorisasi positif dan negatif.
- Menyertakan AuditEvent/Outbox sesuai kebutuhan.
- Tidak mengodekan kebijakan bisnis yang belum diputuskan sebagai nilai default.
- Lulus CI dan memperbarui dokumentasi sumber pada PR yang sama.
- Memisahkan fitur yang benar-benar tersedia dari kontrak desain atau endpoint yang belum memiliki runtime.

## 5. Kebijakan terkonfirmasi dan dependensi onboarding

Tidak ada OPEN DECISION bisnis yang saat ini menahan desain sistem V1. Penanganan peserta dan remedy komersial ketika perjalanan yang sudah dimulai dihentikan (`Departure ABORTED`) merupakan SOP/internal NUN di luar workflow Core. Core hanya mencatat lifecycle abort dan Departure History; tidak membangun workflow remedy atau otomasi refund/reschedule akibat abort. Perlakuan unpaid remainingAmount peserta CANCELLED sebelum H-3 sudah dikonfirmasi pada 10 Desember 2026: unpaid remainder dihapus dari collectibleBalance dan tidak dialihkan ke peserta lain; paid-share mengikuti refund policy snapshot. Butir berikut adalah batas komitmen publik, materi onboarding/compliance, atau konfigurasi yang dapat diselesaikan saat penyiapan instalasi; bukan blocker dokumentasi atau alasan untuk membuka kembali keputusan yang sudah CONFIRMED.

- **Pembatalan yang diminta peserta:** kebijakan telah CONFIRMED mengikuti refund policy Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait.
- **Trip dihentikan setelah mulai (ABORTED):** penanganan peserta, komunikasi, dan remedy komersial menjadi SOP/internal NUN, bukan workflow Core V1. Core hanya mencatat TripExecution/Departure ABORTED dan Departure History; tidak ada kalkulasi kompensasi, refund otomatis, reschedule otomatis, atau perubahan Booking/capacity akibat abort. Aturan pembatalan peserta dan reschedule normal tetap berlaku pada use case masing-masing dan tidak diperluas menjadi kebijakan abort.
- **SLA refund:** jangan menjanjikan target tujuh hari atau waktu lain kepada pelanggan sebelum NUN menetapkannya.
- **Meeting Point:** nilai awal/standar adalah nol. Jika NUN kelak menetapkan biaya khusus, ZiroCraft mengonfigurasikan cakupan per peserta atau per Booking saat penyiapan katalog; hal ini bukan keputusan bisnis yang menahan desain atau dokumentasi V1.
- **Konsekuensi H-3:** sudah final; peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang sudah dibayar hangus tanpa refund. Schema/migration ledger alokasi immutable, adjustment append-only, dan sumber refund per peserta telah tersedia pada `main` melalui M3A. Sisa pekerjaan adalah runtime orchestration/API, algoritme aplikasi dan koreksi, locking, idempotency, serta pengujian lintas alur.
- **Retensi data:** NUN telah menerima minimum operasional peserta `12 MONTH` kalender setelah trip selesai; nilai minimum ini adalah business requirement yang disepakati, bukan 365 fixed days dan bukan auto-delete tepat pada bulan ke-12. Legal basis/approver formal serta durasi kategori lain tetap memerlukan persetujuan NUN/legal owner sebelum policy kategori tersebut ACTIVE. Permintaan penghapusan ditinjau per kategori, tujuan, Legal Hold, dan kewajiban audit/keuangan. Booking yang ditutup tanpa trip dan Departure ABORTED tetap no-action sampai trusted lifecycle start event ditetapkan; engineering tidak boleh menebak tanggal mulai atau membuat assignment.
- **Profil Tim/Pemandu:** keputusan penambahan scope V1 telah dikonfirmasi Owner 10 Desember 2026. Isi profil, foto, kategori, statistik editorial, sertifikasi, dan kredensial disediakan/diverifikasi NUN saat onboarding; desain aggregate, schema, API, dan UI menjadi tanggung jawab ZiroCraft.
- **Penetapan staf:** NUN menentukan orang/staf nyata yang memerlukan akses. ZiroCraft menentukan katalog permission, scope, guard, step-up, dan audit.

Hal-hal berikut merupakan tanggung jawab engineering dan **bukan pertanyaan untuk NUN**: desain kapasitas/locking setelah pembatalan yang sah, model exception under/overpayment, pilihan provider dan konfigurasi webhook, batas payout: nominal Refund dihitung dari immutable policy snapshot dan paid-share; Admin hanya approve nominal eligible penuh atau reject, sedangkan satu Refund hanya memiliki satu payout sukses tepat sebesar approved_amount; partial payout terhadap approved_amount dan payout sukses kedua dilarang, serta mekanisme teknis pemisahan aktor approval/payout. Proses koordinasi peserta/kru melalui WhatsApp juga tetap berada di luar Core.

## 6. Pengecualian eksplisit V1

- Katalog, persediaan, dan penjualan merchandise.
- Penyewaan alat secara mandiri.
- Rental transportasi/armada atau pengelolaan pengemudi secara mandiri.
- Inventaris/reservasi penginapan secara mandiri.
- Page builder atau layout halaman bebas.
- Runtime/API publik Article CMS.
- General Ledger/ERP penuh, pengakuan pendapatan formal, pelaporan pajak, dan proses tutup buku akuntansi.
- Keranjang multi-trip dan cicilan lebih dari dua tahap. Kebijakan pembayaran awal adalah DP tepat 50%; pilihan sistem hanya DP 50% atau FULL 100%, diikuti satu pelunasan seluruh sisa.
- Formulir refund publik.
- Eksekusi payout refund otomatis tanpa verifikasi hasil provider atau pencatatan transfer sukses; policy refund peserta sendiri telah disetujui dan disimpan sebagai snapshot.
- Attendance/check-in, konfirmasi hadir/tidak hadir, pelacakan keberangkatan aktual, PRE_TRIP readiness, evidence center, approval, dan READY gate.

## 7. Aturan penetapan kesiapan

Modul baru dapat dinyatakan siap implementasi jika seluruh syarat berikut terpenuhi:

1. Use case, kontrak API, kepemilikan data, otorisasi, batas transaksi, integrasi, dan bukti pengujian telah eksplisit.
2. Schema yang diperlukan tersedia dan diverifikasi melalui pemeriksaan katalog.
3. Semua dependensi hulu memiliki kontrak stabil.
4. Tidak ada kesenjangan schema yang menghalangi alur inti.
5. Keputusan NUN yang belum final telah diisolasi dan tidak mengubah kebijakan secara diam-diam.
6. Audit dokumentasi lintas modul telah ditutup; kontrak dan acceptance criteria konsisten.
7. CI PR implementasi dan CI `main` lulus.
8. Integrasi eksternal, backup/restore, security, dan deployment memiliki bukti sesuai risiko.

Matriks ini harus diperbarui setelah setiap PR implementasi digabungkan ke `main`. Status audit dokumentasi diperbarui hanya setelah pemeriksaan isi dan konflik lintas dokumen benar-benar selesai.

## 8. Keputusan CONFIRMED yang tidak boleh ditanyakan ulang

- DP ditetapkan tepat 50%; tidak ada pilihan persentase atau nominal bebas.
- FULL 100% tetap tersedia.
- Semua produk Open Trip dan Private Trip mendukung DP.
- Pelunasan collectibleBalance peserta ACTIVE paling lambat H-3; peserta CANCELLED langsung dikeluarkan dari collectibleBalance dan unpaid remainder tidak dialihkan ke peserta lain.
- Data wajib Booker dan peserta mengikuti Register Keputusan Bisnis.
- Satu akun bootstrap Owner yang nyata; tidak ada akun dummy. First Owner dibuat melalui one-time ZiroCraft deployment command, fixed Owner grant, invitation acceptance, dan BOOTSTRAP AuditEvent; tidak ada HTTP bootstrap endpoint/default credential. Password reset/change self-service dengan token hash-only, rate limit, session revoke-all, audit atomik, dan MFA preservation. Last privileged operator recovery tetap membutuhkan approved two-person break-glass runbook/tooling sebelum production.
- Pembatalan oleh NUN memberi pilihan refund 100% dana yang diterima tanpa potongan atau reschedule tanpa biaya tambahan.
- Koordinasi PRE_TRIP dan kehadiran peserta/kru dilakukan NUN di luar Core.
- Manifest peserta berasal dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat; bukan daftar attendance.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md) sebagai sumber keputusan bisnis terkonfirmasi dan materi onboarding/legal-operasional yang masih menunggu.


### Catatan blocker SG-001 legacy KTP

Snapshot historis sebelum PR #128: main belum memuat cleanup SG-001; M1A kemudian digabung melalui PR #128 bersama M1B–M1D. M1A menghapus TemporaryRestrictedUpload dan guard KTP-specific, mempertahankan checkout contexts/slots dan generic RestrictedEvidence, serta me-rename `ktp_address_ciphertext` menjadi `registered_address_ciphertext` tanpa mengubah ciphertext bytes. Populated-database/provider-side object preflight tetap wajib sebelum deployment.

## Audit detail SG-001: persistence dan batas implementasi — 10 Desember 2026

- NIK pada API berupa string 16 digit; Prisma menyimpan identity_reference_ciphertext BYTEA, bukan plaintext. Validasi 16 digit dan enkripsi belum merupakan invariant SQL dan harus dilakukan runtime.
- DOB wajib untuk intake V1, tetapi usia minimal 17 tahun belum memiliki CHECK database; server menghitung pada waktu checkout. Gender MALE/FEMALE memiliki CHECK. Alamat sesuai KTP adalah teks terenkripsi, bukan upload KTP. Emergency contact wajib; health notes opsional.
- **Snapshot historis sebelum M2D:** Participant status saat itu hanya ACTIVE. M2D kini menyediakan lifecycle CANCELLED/FORFEITED dan cancellation scope peserta pada `main`.
- DP tepat 50% adalah keputusan final V1 dan constraint M1B pada `main` telah menegakkannya; catalog assertion dan boundary probe fixed-50% telah lulus CI. Populated-database preflight untuk kewajiban historis tetap wajib sebelum runtime checkout/payment dinyatakan siap.
- M1A/M1B memiliki migration behavior dan catalog probes pada CI. Bukti tersebut membuktikan schema cleanup dan fixed-50% constraint, bukan kesiapan runtime checkout; validasi request, encryption, transaction/concurrency, dan browser E2E tetap perlu dibuktikan sebelum runtime Booking siap.


### Gerbang verifikasi catalog setelah cleanup SG-001

- Baseline main terbaru adalah 114 Prisma models/tables dan 28 migration directories pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`. Hitungan rinci PK/FK/index/CHECK/trigger yang tercatat di snapshot 100 tabel adalah data historis; jangan gunakan sebagai katalog terkini tanpa pemeriksaan ulang.
- **Proyeksi historis sebelum M1A:** perhitungan 99 tabel dan perubahan katalog yang diperkirakan dari penghapusan object upload/KTP telah disupersede oleh migration M1A pada PR #128. Angka proyeksi tersebut bukan baseline maupun target assertion saat ini dan tidak boleh dipakai untuk menilai `main` terkini.
- **Catatan historis proyeksi M1A:** perhitungan pengurangan index/CHECK/trigger di bawah snapshot lama tidak berlaku sebagai angka katalog terkini setelah M1A–M3C. Gunakan hasil PostgreSQL catalog assertion aktual pada `main`, bukan proyeksi.
- Migration final wajib menjalankan clean deploy dan upgrade fixture, menghitung ulang seluruh kategori katalog dari PostgreSQL aktual, lalu memperbarui exact-count serta name assertions secara atomik. Jangan mengendurkan assertion atau menganggap proyeksi sebagai bukti.
- Gate behavior terpisah wajib membuktikan checkout commit tanpa RestrictedEvidence/upload, sementara Booker attestation, kelengkapan/count peserta, context target, dan exact slot binding tetap menolak transaksi invalid. Upgrade fixture wajib membuktikan preservasi row/object historis sesuai manifest dan Legal Hold.


## 9. Hasil audit akhir lintas domain — 10 Desember 2026

### Penilaian kesiapan dokumentasi

- Kontrak identitas: login/MFA, RBAC, staff lifecycle, revoke session, password reset, one-time Owner bootstrap, dan larangan API bypass/break-glass memiliki use case, permission, API target, transaksi, schema, serta acceptance IDs. M2B invitation/reset migration/runtime/encrypted delivery dan PostgreSQL concurrency/rollback tests diimplementasikan melalui PR #131. Owner bootstrap, password change, lifecycle/session revoke-all, role-management runtime, provider delivery configuration, cross-module CSRF, dan browser E2E tetap belum selesai.
- Kapasitas dan operasi: reschedule mempertahankan allocation RELEASED pada Departure asal sebagai histori; ownership Booking/Scheduling/Payment/Operations memakai command ports dan satu transaction context; operator cancellation dan TripExecution completion/abort/history dipisahkan.
- Finance: Refund source reservation dimulai saat REQUESTED; active commitment dihitung terhadap participant net allocation/paid-share; allocation adjustment tidak boleh mengurangi backing. Payout UNKNOWN menahan retry sampai status eksternal dipastikan. PaymentException RETURN_FUNDS baru menjadi cash-out setelah attempt sukses dan resolution finalized; reconciliation memakai typed source terpisah.
- Keputusan unpaid share peserta CANCELLED sebelum H-3 telah CLOSED. Penanganan Departure ABORTED setelah perjalanan dimulai adalah SOP/internal NUN dan berada di luar workflow Core V1; tidak ada OPEN DECISION bisnis untuk scope sistem ini.
- Frontend memiliki spesifikasi integrasi website publik/Admin, tetapi tidak ada frontend runtime pada baseline repository. Kontrak machine-readable OpenAPI dan browser E2E masih merupakan gerbang implementasi/integrasi.

### Status

**Snapshot historis per 10 Desember 2026:** pada saat itu register berisi 66 dokumen, 24 full dan 42 partial; angka dan status tersebut telah digantikan oleh register terkini (23 full, 43 partial). Catatan CI #2242 pada commit `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2` juga merupakan catatan historis di dokumen, bukan bukti yang diperiksa pada checkpoint ini. Daftar hitungan identifier/permission di atas adalah pemeriksaan struktur yang dicatat pada checkpoint terdahulu dan bukan bukti executable tests. Docs-First sign-off global tetap terbuka; populasi database produksi, provider object versions, secret/key recovery, deployment topology, dan restore evidence belum diverifikasi.

### Gerbang sebelum Docs-First ditutup

1. Tutup atau klasifikasikan 43 dokumen `PARTIAL CROSS-AUDIT` sesuai kriteria audit penuh dan bukti; pertahankan link/anchor serta acceptance traceability sebagai pemeriksaan terpisah. Jangan menaikkan status hanya berdasarkan pemeriksaan sebagian.
2. Pastikan keputusan dan konfigurasi onboarding dibedakan dari invariant Core; tidak ada kontak/brand NUN yang di-hardcode pada backend.
3. Rekonsiliasi DDL/Prisma terhadap source `main` untuk legacy KTP cleanup, fixed DP 50%, participant lifecycle, CapacityAllocation reschedule FK, participant allocation/refund sources, PaymentException, Team Directory, invitation/password reset, dan crew roster telah dilakukan pada level source/migration; sebelum implementasi, ulangi catalog/data preflight pada database target yang benar-benar akan dimigrasikan.
4. Pastikan API, authorization, use case, transaction, tests, traceability, dan readiness memiliki status yang sama.
5. Setelah perubahan implementasi, jalankan dan verifikasi CI pada exact PR head; catat SHA dan run URL. Catatan CI historis atau definisi workflow tidak membuktikan head baru.
6. Tutup Docs-First melalui keputusan eksplisit; setelah itu baru Rush + PNPM dan implementasi sesuai workplan.

- Finance evidence archive / RETENTION-MEDIA-003..004 — OPEN — ENGINEERING: target additive finance_evidence_archives + typed finance_evidence_archive_sources preserve the original MediaAsset metadata tombstone and every Finance source FK; archive must be private, encrypted, exact-version pinned, SHA-256/byte-length/MIME verified, and mapped to the complete source FK consumer set before original binary deletion. Legal Hold lock order and post-I/O rechecks are specified; any hold, uncertain mapping, missing source policy/trusted lifecycle event, or incomplete source map remains no-action/quarantine. No legal retention duration/basis is inferred; NUN/legal owner approval remains pending. Prisma, migration, archive adapter, worker, restore drill, and executable acceptance are not implemented.


- **Finance archive-backed proof access / RETENTION-MEDIA-005 — OPEN — ENGINEERING:** existing source-specific proof permissions are retained; all four binary read paths (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, Expense) require exact source scope, fresh MFA, purpose/reason, and AuditEvent. API internally resolves live pinned object or VERIFIED archive; no archive endpoint/permission/locator or public URL. Expense attachment read now explicitly follows fresh MFA. Runtime archive resolver, private read adapter, source authorization integration, restore verification, and executable tests remain unimplemented.
- **Finance archive restore — OPEN — DEPLOYMENT/ENGINEERING:** quarantine restore must reconcile archive object/version/checksum/length/MIME/key reference, typed source map, available MediaAsset tombstone/latch state, and Legal Hold across split-point DB/storage recovery before traffic. Because V1 has no independent RCJ, post-backup deletion/hold changes must be verified from trusted operational records; if absent/ambiguous, preserve both copies, keep destructive workers OFF, and retain quarantine. Backup/versioning, encryption-key recovery, archive expiry, and restore drill depend on provider selection and remain deployment gates.

- Finance archive schema integrity / RETENTION-MEDIA-006..007 — OPEN — ENGINEERING: archive supports immutable generations (no overwrite), typed map rows are per-generation and must prove source FK points to the same MediaAsset, and deferred completeness guard must match all live source references. Every source-association writer and archive reservation serializes on MediaAsset FOR UPDATE; existing aggregate locks precede it, archive worker does not lock source aggregates, and reservation + source-map snapshot commit atomically before external I/O. Migration must include composite identity guards, immutable/status-transition triggers, and concurrency acceptance; none is implemented.


- **MediaAsset API gate + Outbox event inventory — OPEN — ENGINEERING:** sebelum media runtime dinyatakan Ready, migration/Prisma harus memuat `storage_object_version`, `storage_delete_reserved_at`, `storage_delete_started_at`, `storage_deleted_at` dan state/timestamp parity untuk UploadIntent. Semua upload completion, CMS/Catalog association/publish, MakeMediaPublic, Finance proof claim, dan public delivery wajib memeriksa ketiga latch di bawah canonical row-lock order; no API path may clear the deletion latch. Implementasikan MakeMediaPublic approval Outbox `media.asset.public_delivery_approved.v1` dan atomic reservation + Outbox producer untuk `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, dan `finance.evidence.original_delete.requested.v1`; payload opaque IDs only, authoritative reload from DB, deterministic deduplication, DB-time lease/fencing, bounded retry/dead-letter, and guard-preserving replay. Ketiganya merupakan internal worker commands, bukan HTTP/Admin endpoints.
- **Orphan cleanup readiness:** exact provider object-version pinning, proof of exact-version absence, reference/association preflight, Legal Hold checks, DELETING/DELETED tombstone behavior, and race tests MEDIA-CLEANUP-001..007 must pass. CLAIMED Finance proof is excluded.
- **Finance archive/delete readiness:** approved source policy + trusted lifecycle eligibility + legal basis/duration must exist before assignment/eligibility; all Finance source FK consumers must be enumerated and mapped per immutable archive generation; archive must be private/encrypted, read-back verified (SHA-256, byte length, MIME, key reference), and VERIFIED before a separate original-delete command is created. Legal Hold must be rechecked after external I/O and before irreversible delete-start; original deletion requires complete typed source map and exact-version absence. Source FKs and MediaAsset metadata tombstone remain.
- **Finance proof read readiness:** all four typed sources resolve exact live pinned object before delete-start and only matching VERIFIED archive after delete-start; no live fallback after tombstone. Existing source-specific permission/scope, fresh MFA, purpose/reason, AuditEvent, no locator exposure, and RETENTION-MEDIA-009 tests must pass.
- **Restore/deployment readiness:** provider versioning, private storage ACL, encryption/key recovery, object retention/backup policy, alerting, quarantine, split-point DB/object-store restore reconciliation, and restore drill are deployment gates. Restore must reconcile archive generations, source maps, tombstones/latches when present, exact object versions/checksums, and Legal Hold using trusted operational records before traffic. A stale backup may omit post-backup deletion/hold changes; if they cannot be verified independently, preserve affected data/objects, keep destructive workers OFF, and retain quarantine. V1 does not claim automatic tombstone replay.
- **Locking/failure readiness:** preserve owning aggregate/attempt → UploadIntent when applicable → MediaAsset for API/claim/orphan cleanup; CMS/Catalog association writers lock aggregate/revision → MediaAsset; Finance retention locks RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset and never locks Finance source aggregates or UploadIntent. No storage I/O under DB locks. Ambiguous provider outcome keeps reservation and retries same immutable target; exhausted retries dead-letter/quarantine; no false VERIFIED/DELETED state.


## 10. Cross-domain schema migration dependency audit — 11 Desember 2026

The canonical DAG and work-package acceptance rules are in [Schema Gap Resolution Blueprint §11](./schema-gap-resolution-blueprint.md). Critical path:

1. M0 read-only inventory and explicit legacy disposition.
2. Independent integrity migrations: KTP upload cleanup, fixed 50% DP/Booker validation, CapacityAllocation FK correction, and one-successful-payout uniqueness.
3. Independent capability branches: public access grants, staff invitation/reset, generic identity policy (after KTP cleanup), participant lifecycle, Departure roster, and CMS Team Directory.
4. Participant allocation/refund-source migration after participant lifecycle and payout uniqueness.
5. Payment Exception and separately Payment-owned RefundPayoutException source packages before typed Finance reconciliation and archive source-map creation.
6. Finance report export persistence/worker is a separate package after typed reconciliation; it does not depend on MediaAsset proof archive.
7. Typed Retention/Legal Hold and MediaAsset lifecycle foundations before Finance archive.
8. Outbox producer/worker activation only after schema, compatible API, provider version proof and restore gates; original-object deletion is the final separate release gate.

M1A–M1D and independent M2 branches may proceed in parallel after M0. M2D → M3A, M1D → M3A/M3B/M3B2, M3B+M3B2 → M3C → M3D, M3B+M3B2+M4A+M4B → M4C, and M4C → M4D are hard dependencies. SG-004 roster and Team Directory are independent. SG-003 PRE_TRIP and attendance/check-in are not V1 schema gaps.

This is engineering sequencing, not a client decision or implementation approval. Exact migration IDs/timestamps and final object names require direct Prisma/migration dependency verification.


### 10.1 Exact Prisma/migration dependency verification — 11 Desember 2026

Snapshot ini adalah verifikasi historis 11 Desember 2026 dan telah disupersede oleh merge setelahnya. Pada baseline `main` exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`, M1A–M1D, M2B, M2E/M3E/M3F, M3B, M3B2, dan M3C telah tersedia sesuai scope masing-masing. M3D export/archive, SG-008 runtime pada PR #137, RetentionSubject/Assignment dan Legal Hold typed linkage, serta M4 archive/worker tetap merupakan gap terpisah; gunakan Schema Gap Resolution Blueprint untuk status paket terkini.

Catatan ini adalah status historis sebelum PR #128/PR #112 terintegrasi. M1A–M1D kini tersedia pada `main`; populated-database preflight tetap menjadi gerbang deployment.


### 10.4 M1A–M1D schema implementation status — PR #112

| Package | Branch implementation | Remaining gate |
|---|---|---|
| M1A SG-001 KTP cleanup | Migration, Prisma, catalog and behavior probes merged to `main`; ciphertext-preserving address rename; generic RestrictedEvidence retained | Run populated baseline preflight before deployment |
| M1B exact 50% DP + Booker name | Exact equality CHECK and nonblank `full_name` CHECK merged to `main`; no historical data rewritten | Run populated PaymentObligation/Booker preflight; reconcile any nonzero rows manually |
| M1C CapacityAllocation | Composite FK/supporting unique removed; independent Booking/Departure FKs retained; catalog passes on clean CI database | Run populated dependency preflight; preserve RELEASED history |
| M1D one payout per Refund | Unique `refund_id` index merged to `main` and passes catalog/behavior probes | Run duplicate-successful-payout preflight; manual reconciliation if duplicates exist |

**Snapshot historis sebelum PR #128–#138:** CI run #2269 (`48892320412`) SUCCESS pada exact head `6f7639444d986bf68ad7c3cc4503aca195ade359`. Snapshot tersebut hanya membuktikan fondasi schema pada saat itu; paket M1A–M3C berikutnya kemudian digabung ke `main`. Status runtime dan deployment harus mengikuti matriks terkini di atas, bukan kesimpulan snapshot lama.

### 10.3 API security dan deployment boundary readiness — 12 Desember 2026

Cross-audit of the deployment, identity, API, authorization, integration, and test contracts establishes the following go-live gates. All are **OPEN — ENGINEERING/DEPLOYMENT** unless verified in a real target environment:

| Boundary | Target contract | Evidence still required |
|---|---|---|
| Trusted proxy / canonical host | `TRUST_PROXY` only; default trust 0; exact hop count or explicit trusted CIDRs; edge strips/re-writes forwarded headers; direct app access blocked; host/origin from per-installation allowlist. `TRUSTED_PROXY_HOPS` is unsupported. | Startup validation for malformed config; ingress topology/CIDR or hop evidence; spoofed header tests through trusted/untrusted paths; TLS/canonical host/cookie behavior on deployed topology. |
| CSRF / Origin | Browser cookie mutation requires `X-CSRF-Token` HMAC-bound to session/capability cookie plus exact Origin and strict Referer fallback only when Origin is absent. Identity login/MFA_PENDING, `/auth/me`, logout, MFA mutations, and Admin invitation mutations now issue/verify session-bound token on `main` through PR #131; MFA challenge success rotates the session cookie and reissues the CSRF token. Initial no-cookie bootstrap remains Origin-only. | Remaining: public capability token issuance for Open Trip/PrivateTripRequest, synchronizer token coverage for CMS/Booking/Finance and other cookie routes, per-installation CSRF HMAC key provisioning/rotation, browser E2E and negative cross-origin tests. Identity/MFA CSRF runtime exists on `main`; do not treat it as global route coverage. |
| Workload identity | Principal `SYSTEM_WORKER` in-process dari trusted bootstrap per instalasi; capability/resource allowlist per handler; tanpa Admin session, caller-supplied identity, atau privilege lintas instalasi. Media Runtime memiliki database capability roles sempit yang ditegakkan SQL grants/triggers untuk scan/variant/delivery/public-read/cleanup dan cache invalidation provider-only. | Uji trusted bootstrap, penolakan principal dari caller, scope capability per handler, isolasi antar instalasi, dan grants tiap media role. Credential jaringan terpisah hanya diwajibkan jika worker dipisah menjadi proses/service deployment independen. Worker runtime generik belum tersedia pada `main`; Media Runtime role boundary ada pada PR #137. |
| Provider callback | Midtrans endpoint, merchant/environment, signature secret, adapter actor, inbox, and idempotency namespace are installation-bound; payload cannot select tenant/resource/status. Exact callback route may bypass browser Origin middleware only after route classification and must require provider authentication. | `main` currently applies Origin middleware globally, so callback without Origin/Referer would be rejected. Refactor route classification before enabling adapter; then merchant onboarding, secret custody/rotation, HTTPS ingress, signature/replay/collision tests, durable inbox, Get Status/settlement reconciliation. Payment callback adapter is not available on `main`. |
| Tenant / resource isolation | V1 tenant boundary is one backend + DB + secrets + provider credentials + storage + backup/recovery domain per client; resource ownership checks remain mandatory inside each installation. Shared DB multi-tenancy is out of scope. RCJ independen tidak termasuk V1. | Two-installation synthetic isolation test covering DB, storage, secrets, provider callback, worker identity, backup, off-site destination, and controlled restore; no client-controlled tenant/install selector. |
| Privilege boundary / RBAC | Default-deny granular permissions; no implicit cross-domain grants; role catalog is deployment-managed; role assignment only for explicitly delegable roles within actor delegation ceiling; no self-grant; resource scope enforced in application layer; fresh MFA/reason/idempotency/audit for privilege changes. | Existing target acceptance `IAM-RBAC-001..012` and negative authorization matrix cover delegation ceiling, indirect privilege, self-target, catalog protection, revoke/cache freshness, concurrency, idempotency, step-up, audit atomicity, and resource scope. Role Admin API/runtime and complete endpoint tests are not available on `main`; implementation + PostgreSQL/API adversarial tests remain OPEN. |

CI success does not satisfy these deployment gates. No proxy topology, global CSRF coverage beyond Identity/MFA, workload credential, provider callback adapter, tenant runtime, Admin RBAC role-management runtime, or browser E2E was implemented by this documentation audit.

### 10.2 Finance and Identity target-schema traceability correction — 11 Desember 2026

A follow-up cross-document audit against the branch's DDL Design, Logical Schema, Data Dictionary, Identity Security Specification, Finance/Outbox Audit, Operations/Finance API, Transaction Specification, and Backend Data Traceability resolves three previously overstated open findings:

- **Identity M2B is implemented in PR #131.** `user_invitations` and `password_reset_tokens` use hash-only, single-use 32-byte random tokens; one outstanding token per User; invitation only for INVITED; reset only for ACTIVE + verified email; reset atomically revokes all sessions and never auto-logs in. Delivery tokens remain encrypted in Outbox and are decrypted only by the configured HTTPS delivery worker. PostgreSQL tests cover concurrent acceptance/reset and audit-failure rollback. Provider endpoint/credentials remain deployment configuration; Owner bootstrap is a separate IAM-011 implementation.
- **Finance M3B2 telah tersedia pada `main` melalui PR #133.** `refund_payout_exceptions` tetap Payment-owned (PAY-014 / PAY-REFUND-020..022), terpisah dari PAY-EXCEPTION-001; one-to-one payout-attempt binding, Refund/currency identity, unique external transfer identity, REFUND_PROOF, verifier/reason, dan VERIFIED-only exceptional cash-out telah diimplementasikan. SG-008 upload completion/scanning tetap merupakan gerbang runtime terpisah.
- **Finance M3C telah tersedia pada `main`; M3D export/archive masih merupakan gap terpisah.** M3C mencakup empat typed reconciliation sources, stable statement-line identity, ADMIN/SYSTEM_IMPORT provenance, idempotency, source ceiling/locking, dan satu full append-only reversal. M3D merupakan lifecycle export terpisah yang memerlukan job persisten, snapshot immutable, akses khusus requester, `data_as_of` REPEATABLE READ, lease/fencing berbasis waktu database, artifact privat terenkripsi, expiry, dan cleanup idempoten. M3D mengikuti M3C dan terpisah dari MediaAsset proof archive M4C.

These are not remaining DDL-design questions. They remain unimplemented Prisma/migration/runtime and executable acceptance work. The canonical DAG is updated in Schema Gap Resolution Blueprint §11.

## 11. Final sweep traceability and deployment boundary — 12 Desember 2026

- PR #82 Identity, #83 Booking/Payment/Scheduling, #84 CMS/Catalog, #85 Operations/Evidence, #87 Finance/Outbox, dan #88 Finance blueprint/schema target alignment telah merged ke `main`; seluruh exact-head CI berhasil. Main CI #2183 sukses pada commit `fa6d4bf7b17603141cfbddb54191ed79e6a767ba` setelah merge PR #88. Ini adalah baseline historis batch 1–5.
- Repository-wide Data Traceability check memperluas seluruh rentang pada 88 table rows menjadi 760 individual test references; seluruh ID ditemukan pada Backend Testing Specification. Central specification memiliki 657 explicit acceptance IDs tanpa duplikasi. Ini pemeriksaan identifier/struktur, bukan bukti test runtime telah dieksekusi atau cakupan semantik penuh.
- Permission cross-check tiga kontrak API detail menghasilkan 116 identifier; semuanya ditemukan pada Backend Authorization Matrix. Ini tidak menggantikan endpoint-by-endpoint negative authorization execution.
- Snapshot historis 12 Desember sebelum PR #128–#136 mencatat 100 Prisma models/tables, 876 scalar columns, dan 8 migration directories. Baseline terbaru setelah PR #131 dan PR #136 adalah 114 Prisma models/tables dan 28 migration directories; lihat status di bagian awal dokumen.
- Deployment readiness tetap OPEN: populated database preflight, production hosting/network/proxy topology, per-installation secrets/KMS and key recovery, object storage/scanner/CDN/provider object-version proof, Midtrans merchant/webhook verification, workload credentials, backup/PITR/RPO/RTO, split-point restore drills, browser E2E, and operational monitoring are not evidenced by CI.
- Audit inventory tetap 61 dokumen isi: 24 audit penuh, 37 cross-audit parsial, 0 belum diperiksa; Backend System Architecture dan detailed Operations/Finance API telah dipromosikan ke audit penuh setelah pemeriksaan konten dan link. Cross-audit terarah tidak otomatis mempromosikan dokumen ke audit penuh. Docs-First global sign-off belum diberikan.
- Perubahan dokumentasi ini tidak mengizinkan runtime/migration implementation. Setelah seluruh cross-audit parsial ditutup atau diklasifikasikan dengan evidence, sign-off eksplisit diperlukan sebelum Implementation Planning backend + frontend.


## 12. Final sweep batch 7 — Booking/Payment API contract audit — 12 Desember 2026

- `api-contracts-booking-payment-v1.md` selesai diaudit penuh terhadap API summary, Authorization Matrix, Data Traceability, Backend Testing Specification, Use Case Catalog, dan Transaction Specifications.
- 49 method/path unik; 0 duplicate route; 24 permission identifiers semuanya terdaftar di Authorization Matrix; seluruh route tercantum di Data Traceability.
- Idempotency-Key untuk mutasi Admin yang berstatus Wajib di API summary telah disamakan dengan kontrak detail. BKG-CANCEL-001..018, PAY-OBLIGATION, PAY-BALANCE, PAY-MIDTRANS, PAY-EXCEPTION, dan PAY-REFUND acceptance families diperiksa terhadap spesifikasi test.
- Lima relative links pada kontrak detail valid. Dokumen dipromosikan ke full audit; inventaris menjadi 61 dokumen isi: 24 full, 37 partial, 0 unchecked. Docs-First global sign-off tetap pending.
- Runtime PR #137 kini mencakup IAM-014, local media upload/publication/cleanup integration, guarded First Owner bootstrap command, dan command backup lokal terenkripsi PostgreSQL + Media Storage. Tidak ada perubahan schema/migration/database/frontend/provider/worker untuk backup command ini. Automatic scheduling, off-site replication, CMS history/export, restore orchestration/drill, production deployment, merchant onboarding, provider credentials, populated DB preflight, dan restore evidence tetap open.

- Subsequent docs-only PR #94–#96 menyelaraskan Finance proof-read/idempotency, struktur heading/lock-order, dan DDL readiness status. Main CI #2196 SUCCESS pada exact commit `29e147fc8b8df010d06971f85ad6b7c1fbe56090`; tidak ada perubahan Prisma/schema/migration.

- PR #97 menyinkronkan status readiness/schema setelah PR #94–#96; Main CI #2201 SUCCESS pada exact main commit `d675549aaffba592c9bc03fd79923d2fa11698a4`.

- PR #98 menutup koreksi taksonomi SG-008 dan ownership RefundPayoutException pada Schema/DDL Audit. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4`; audit inventory tetap 24 full / 37 partial.

- Main CI #2218 SUCCESS pada exact main commit `ce1a5346faf41eade6f6c3753ff934a6a5ef5dad`; PR #104 menyelaraskan readiness, Data Traceability, dan acceptance CMS/Catalog/Scheduling.

- Team Directory editorial page content is owned by a published CMS Page using the fixed `TEAM_DIRECTORY` template; profile cards are a separate TeamMemberProfile read. CMS-TEAM-026 verifies the separation; no new table/migration is required.

- Public CMS response DTO allowlists are now documented in API §2.6 and tested by CMS-PUB-007; full Admin/Catalog/Scheduling OpenAPI and integration-test evidence remain open.

- Schema/Retention/Finance cross-audit: Logical Schema, Data Dictionary, DDL Design, Transaction Specifications, Schema Gap Blueprint, and DDL Readiness were reconciled for typed Retention, Legal Hold, Finance archive/source map, lock/fencing, Outbox and M3/M4 dependency contracts. No runtime/schema migration was introduced; all remain scoped cross-audit findings, not full-document sign-off.

- Data Dictionary inventory check found and corrected one omitted baseline table definition (`refund_policies`) and clarified target-only tables absent from Prisma/main. This is documentation coverage correction only; no schema change and no audit-full promotion.

- Data Dictionary/Prisma field reconciliation also identified unassigned target-only column groups for Expense void lifecycle, FinanceAdjustment reversal/idempotency, and AuditEvent system-actor identity. Schema Gap Blueprint records these as engineering classification gaps; they remain blockers to a complete schema inventory and are not treated as implemented.



## Pembaruan implementasi pada `main` — PR #128–#138, 15 Desember 2026

Bagian ini merangkum status implementasi pada `main` setelah PR #128–#138. Pernyataan lama yang menyebut paket berikut belum memiliki migration/API/runtime adalah status historis sebelum merge dan tidak lagi menggambarkan `main`.

| Paket | Status pada `main` setelah PR #128–#138 | Batas yang masih berlaku |
|---|---|---|
| M1A–M1D | Empat migration integritas telah diterapkan pada main: cleanup upload KTP, DP tepat 50% + Booker name, koreksi riwayat CapacityAllocation, dan satu payout sukses per Refund. | Preflight populated database dan inventory object provider tetap wajib sebelum deployment. |
| M2G | AuditEvent actor provenance telah dimigrasikan dan diuji. | Tidak mengarang provenance historis yang tidak dapat dibuktikan. |
| M2A / M2D | Public access grants dan participant lifecycle/cancellation scope telah dimigrasikan dan diuji. | Runtime Booking/Private Trip penuh dan integrasi frontend belum selesai hanya karena fondasi ini tersedia. |
| M2E | CrewProfile Admin, private-contact audit, DepartureCrewRosterEntry, exact Departure binding, dan privacy-safe Departure History snapshot 100% selesai pada PR #129. | Tidak menambah attendance/check-in; koordinasi kru tetap SOP NUN. |
| M3A / M3B / M3B2 / M3C | Ledger alokasi peserta, PaymentException, RefundPayoutException, dan typed Finance reconciliation telah tersedia pada schema/migration serta backend lifecycle `main`. | Adapter Midtrans, Media Runtime proof upload/scanning, integrasi end-to-end, dan deployment evidence tetap merupakan gerbang terpisah. |
| M3E | Expense void lifecycle 100% selesai: RECORDED → VOIDED, actor/reason/request provenance, actor-bound idempotency, terminal immutability, atomic AuditEvent, dan concurrent void guard. | Attachment/storage/scanner adapter bukan bagian dari lifecycle void ini. |
| M3F | FinanceAdjustment 100% selesai: append-only, full reversal satu kali, allowlisted source context/existence guard, actor-bound idempotency, request provenance, dan concurrent reversal guard. | Tidak mencakup reconciliation M3C atau Finance export M3D. |

PR #129 merupakan snapshot historis setelah merge dengan 110 Prisma models dan 17 migrations. Baseline `main` terkini setelah PR #128–#138 adalah 114 Prisma models/tables dan 28 migration directories pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`. CI post-merge #2659 SUCCESS pada SHA itu tercatat dalam catatan historis; run tidak diverifikasi ulang pada checkpoint ini. Branch PR #137 saat ini memuat 120 Prisma models dan 37 migration directories, belum merge. CI clean migration/catalog/behavior tidak membuktikan populated production upgrade atau deployment readiness.

## 13. Penilaian readiness checkpoint — 16 Desember 2026

Status berikut menilai bukti yang tersedia pada repository dan hasil audit kelompok terdahulu. `NOT READY` berarti kriteria penerimaan belum terbukti; bukan pernyataan bahwa dokumentasi target tidak tersedia.

| Area | Status | Kondisi dan gap utama | Pemilik/dependensi | Kriteria penerimaan objektif |
|---|---|---|---|---|
| Documentation readiness | NOT COMPLETE | 66 dokumen isi: 23 full, 43 partial; beberapa cross-audit, traceability, dan klaim historis masih harus ditutup atau dipertahankan sebagai gap eksplisit. | Pemilik kelompok dokumentasi; hasil checkpoint lintas kelompok. | Inventory/register konsisten; setiap dokumen scope lulus seluruh kriteria audit atau gap lengkap terdokumentasi; tidak ada status partial yang disamarkan; sign-off eksplisit. |
| Implementation readiness | NOT READY | `origin/main` memiliki fondasi dan subset Identity, Operations/Crew, serta Finance; Booking/checkout/Midtrans, CMS/Media/Catalog/Scheduling runtime, dan frontend tidak tersedia lengkap. PR #137 tetap terpisah. | Backend/API, Schema/Database, Frontend; urutan dependency pada workplan. | Use case kritis V1 yang disetujui terimplementasi pada branch implementasi, migrasi kompatibel, authorization/transaction/error behavior memenuhi kontrak, dan gap target diputuskan sebelum rilis fitur terkait. |
| Integration readiness | NOT READY | Integrasi frontend-backend, Midtrans/webhook, provider email, object storage/scanner pada staging, dan worker umum belum dibuktikan. | Backend, Frontend, Security, Operations; provider/Owner onboarding. | Contract/API tests dan E2E kritis lulus pada environment representatif; callback terautentikasi dan idempoten; integrasi provider diuji tanpa credential production pada test. |
| Testing readiness | PARTIAL | `origin/main` memiliki test source/CI untuk subset; checkout/payment/refund, route-level CSRF penuh, browser E2E, dan execution result terikat SHA masih kurang. | Testing bersama Backend, API, Security, Frontend. | Setiap requirement critical ditautkan ke invariant/case/file; negative, concurrency, integration, dan browser tests yang relevan lulus; hasil CI menyertakan SHA, run, cakupan, serta waiver yang disetujui. |
| Security readiness | NOT READY | Kontrol Identity/Origin tersedia sebagian; synchronizer-token route coverage tidak menyeluruh. PII checkout runtime, secret/key custody, rotation/recovery, dan deployment controls belum dibuktikan. | Security, Backend, Operations; Owner/legal untuk kebijakan yang memang memerlukan keputusan. | Coverage route mutasi berbasis cookie terpetakan dan diuji; negative authorization/CSRF tests lulus; key lifecycle, least privilege, redaction, serta deployment controls dibuktikan pada staging. |
| Operational readiness | NOT READY | Provider, hosting, network/proxy, secrets, monitoring/alert owner, backup off-site, restore/PITR, RPO/RTO, runbook owner, dan incident/recovery drill belum dibuktikan. | Operations/Deployment dan Owner NUN; hosting/provider serta legal/privacy owner sesuai keputusan. | Staging checklist selesai; backup terverifikasi dan restore drill memenuhi RPO/RTO yang disetujui; key recovery dan incident exercise tercatat; alert/escalation memiliki owner. |
| Production readiness | NOT READY | Tidak ada bukti production deployment atau end-to-end runtime operasional. Checklist §12 pada Operational Readiness tetap gerbang rilis, bukan status yang telah dicapai. | Owner NUN dan tim implementasi/operasi setelah gap prasyarat ditutup. | Semua gate yang berlaku di §12 dipenuhi dan dibuktikan; smoke/E2E kritis lulus pada release candidate SHA; deployment, migrasi, backup/restore, security, biaya, ownership, dan rollback/roll-forward disetujui. |

Status ini tidak memberi persentase kesiapan dan tidak mengubah keputusan produk. DP tetap 50% atau FULL 100%; One Day Trip tetap nama resmi; PaymentObligation tetap per Booking dengan alokasi internal per peserta; kebijakan refund/reschedule tetap; tidak ada participant portal, KTP upload, attendance/check-in, atau asumsi Midtrans runtime. Generic Booking/Participant/Finance retention, route-level CSRF coverage, production key recovery, restore/PITR, dan incident drill tetap belum terbukti.
