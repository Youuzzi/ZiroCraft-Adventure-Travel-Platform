# Matriks Kesiapan Dokumentasi, Skema, Runtime, dan Implementasi V1

> **Batas operasional V1:** panduan peserta PRE_TRIP adalah konten CMS. Koordinasi peserta dan kru, konfirmasi kehadiran, pengingat, keterlambatan, serta penggantian kru merupakan tanggung jawab operasional NUN di luar Core. Tidak ada penyimpanan readiness PRE_TRIP, checklist bukti, approval, attendance, atau check-in. Manifest Departure dibaca dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat. Kemampuan kru V1 hanya roster sederhana per Departure yang dikelola Admin; konfirmasi, ketersediaan, dan komunikasi tetap offline. Lihat [Model Operasional V1](./operational-model-v1.md).

> Status: penilaian ulang 13 Desember 2026 setelah PR #138 merged ke `main` pada commit `0845c0e`; CI post-merge #2659 SUCCESS. `main` memuat 112 Prisma models/tables dan 18 migrations. M2E, M3E, M3F, M2B, dan M3C telah selesai dalam scope backend masing-masing. PR #137 masih berjalan pada branch terpisah dan belum di-merge. Global documentation sign-off dan production-readiness tetap merupakan gerbang terpisah.

## 1. Baseline repository

| Area | Kondisi pada `main` |
|---|---|
| Fondasi API NestJS | Tersedia |
| Health | Runtime tersedia |
| Identity & Access | Fondasi runtime tersedia sebagian, termasuk autentikasi sesi, MFA/TOTP, permission guard, step-up, audit, dan kontrol keamanan terkait; belum boleh dianggap seluruh alur identitas produksi selesai |
| Prisma/PostgreSQL | 112 Prisma models/tables dan 18 migration directories pada `main` setelah PR #138; angka constraint/index harus mengikuti hasil audit katalog terbaru |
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

Status dokumentasi pada tabel ini membedakan kontrak yang sudah diaudit dari kesiapan implementasi. Final sweep telah menyelesaikan pemeriksaan identifier untuk 760 referensi test pada 88 baris Data Traceability dan 116 permission identifier pada tiga kontrak API detail; seluruhnya ditemukan pada spesifikasi pusat yang sesuai. Audit konten penuh masih tersisa pada 42 dokumen cross-audit parsial sebagaimana dirinci dalam Audit Register. Pemeriksaan link pada dua dokumen domain yang baru dipromosikan juga menemukan seluruh empat relative links. Populated production database, provider object versions, secrets/key recovery, deployment topology, dan restore evidence belum diverifikasi. Keberadaan file spesifikasi, endpoint draft, atau schema tidak otomatis berarti modul siap diimplementasikan.

| Modul | Kondisi dokumentasi | Fondasi schema pada `main` | Runtime pada `main` | Status dan pekerjaan tersisa |
|---|---|---|---|---|
| API / Health | Kontrak dasar tersedia; perlu pemeriksaan konsistensi akhir | Tidak memerlukan schema domain khusus | Health runtime tersedia | Fondasi tersedia. Pemeriksaan production dan observability tetap diperlukan. |
| Identity / Access | Kontrak login/MFA, RBAC, staff lifecycle/session revoke, M2B invitation/reset, dan Owner bootstrap telah dicross-audit; M2B runtime contract kini terimplementasi | Model identitas, sesi, MFA, recovery, rate limit, invitation, dan password-reset token tersedia | Fondasi runtime + M2B invitation/reset, encrypted delivery worker, CSRF token issuance/guard tersedia | Identity/Access tetap belum production-ready: First Owner bootstrap command tersedia pada PR #137 dengan database/deployment target checks, fixed OWNER grant, idempotency, encrypted invitation, dan AuditEvent; eksekusi production masih menunggu deployment verification. Password change, staff lifecycle/session revoke-all, RBAC runtime, delivery provider deployment config, CSRF coverage lintas modul, browser E2E, secret provisioning, dan key recovery/rotation masih menjadi gate. |
| CMS | Spesifikasi runtime CMS dan Team Directory tersedia; audit publication/media/Team Profile selesai pada sub-area, final cross-audit CMS/frontend telah dilakukan; backend Page `TEAM_DIRECTORY` dan TeamMemberProfile tersedia pada PR #137, UI masih belum tersedia | Page/revision/site config/media/navigation/FAQ/gallery tersedia pada `main`; TeamMemberProfile, revision, revision-media, dan runtime Page `TEAM_DIRECTORY` ditambahkan secara additive pada PR #137 | `main`: belum ada runtime CMS/Team Profile. PR #137: Page `TEAM_DIRECTORY`, TeamMemberProfile Admin/Public, CMS/Catalog media API, serta Media lifecycle/cleanup backend tersedia | UI Admin/website, verifikasi role mapping deployment, bukti provider/staging, dan E2E upload–scan–variant–association–publish–public delivery masih harus ditutup. Runtime Catalog dan template Page selain `TEAM_DIRECTORY` belum tersedia. Team Profile tetap memakai media `CMS_CONTENT` dan kontak WhatsApp resmi dari konfigurasi; tidak menggunakan CrewProfile operasional. |
| Catalog / Product | Blueprint dan kontrak API/domain telah dicross-check; runtime Catalog tetap belum tersedia | TravelProduct/revision/destination/category/relations serta relasi media tersedia | Tidak ada runtime Catalog | Kepemilikan Catalog dan tujuan CATALOG_CONTENT sudah ditetapkan pada desain/schema. Runtime list/upload/attach/publikasi belum tersedia. Registry field TravelProduct contentSnapshot harus terversi dan diuji kompatibilitasnya. |
| Pricing | Kontrak package, inclusions, Meeting Point, dan add-on telah dicross-check terhadap Catalog/Booking; runtime Pricing tetap belum tersedia | Model package, inclusion, MeetingPoint price, dan add-on tersedia | Tidak ada runtime Pricing | ZiroCraft menetapkan formula, validasi, dan snapshot. Default V1 adalah penyesuaian harga Meeting Point nol; konfigurasi non-nol hanya diaktifkan bila NUN kelak memasukkan nilai komersial melalui CMS/Admin. |
| Scheduling / Capacity | Cross-audit kapasitas, reschedule history, cancellation, TripExecution, dan module ownership telah dilakukan; runtime Scheduling tetap belum tersedia | Departure, capacity, itinerary, dan mapping tersedia | Tidak ada runtime Scheduling | Kontrak Scheduling/Capacity dapat diimplementasikan setelah dependency Pricing sesuai urutan pada workplan. Manifest adalah read model dari Booking terkonfirmasi dan CapacityAllocation eligible; tidak ada schema/workflow attendance. SG-003 tidak memiliki persistence PRE_TRIP. |
| Booking / Private Trip | Use case, transaksi, API, integrasi, dan pengujian memiliki dokumen rancangan; belum dinyatakan matang | Field peserta SG-001, Booker attestation, checkout context/slot, M1A–M1D payment/schema integrity, dan model upload legacy beserta migration tersedia di `main`; upload KTP dikeluarkan dari NUN V1 dan memerlukan migration cleanup. Abstraksi identity document policy generik (IDENTITY-001) belum tersedia; `PARTICIPANT-LIFECYCLE-001` juga memerlukan status CANCELLED/FORFEITED dan scope participant pada cancellation request; kontrak `PublicBookingAccessGrant` telah dirancang tetapi migration/runtime belum tersedia | Tidak ada runtime Booking | DP agregat Booking tepat 50% atau FULL 100%; satu PaymentObligation per Booking dengan ledger alokasi nominal internal per peserta. CHECK DP tepat 50% telah diperketat melalui M1B pada `main`; populated-database preflight tetap wajib sebelum deployment. Runtime checkout, policy identitas generik dan migration kompatibilitas, validasi/enkripsi NIK, perhitungan usia, migration lifecycle participant/cancellation scope, persistence/cookie `PublicBookingAccessGrant`, serta migration penghapusan artefak upload KTP lama belum tersedia. Upload/scanner foto KTP bukan kebutuhan NUN V1. Kontrak akses Booker pasca-checkout melalui `PublicBookingAccessGrant` telah dirancang; migration, provisioning cookie, dan runtime masih menjadi blocker. Checkout context yang telah COMPLETED tidak boleh digunakan sebagai credential. Kontrak baca/accept Offer Private Trip melalui `PublicPrivateTripRequestAccessGrant` hash-only juga telah dirancang; migration dan runtime grant/read masih belum tersedia. Tidak ada customer account, OTP, participant self-confirmation, intake link, guardian flow, atau attendance subsystem. |
| Payment / Refund | M3B PaymentException sudah memiliki migration/runtime di `main` melalui PR #123; M3B2 RefundPayoutException memiliki migration/runtime di PR #133. Payment/Refund core orchestration dan provider adapter tetap merupakan paket terpisah | Obligation/refund/payout persistence, M1B exact-50%, M1D one-successful-payout guard, M3A participant allocation ledger, M3B receipt/application/return resolution, dan M3B2 exceptional payout cash-out tersedia | Runtime exception flows tersedia; generic Media upload completion/scanning lokal tersedia pada PR #137 (belum merge dan belum diverifikasi di staging); provider Midtrans belum tersedia | Belum tersedia core payment calculation/verification, full refund lifecycle orchestration, Midtrans callback/provider adapter, M3C typed reconciliation, dan M3D export. NUN V1 tidak memiliki customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF; manual-payment capability tetap generic untuk instalasi lain. M3B2 hanya mengakui exception VERIFIED sebagai exceptional cash-out; REJECTED/payout attempts bukan cash. Booking dapat CONFIRMED saat DP agregat terverifikasi sementara PaymentObligation PARTIALLY_PAID. Kebijakan refund peserta dan forfeiture H-3 tetap berlaku; status peserta tidak otomatis mengubah Booking atau CapacityAllocation. |
| Operations | Kontrak manifest, TripExecution, checklist ON_TRIP/POST_TRIP, dan Departure History tersedia sebagai rancangan | TripExecution/checklist/history tersedia; tidak ada DeparturePreparation, attendance, atau check-in persistence | Tidak ada runtime Operations | Manifest dibaca dari Booking terkonfirmasi dan CapacityAllocation eligible. Tidak ada workflow kehadiran fisik. Checklist hanya ON_TRIP/POST_TRIP. |
| Crew | SG-004 dan CrewProfile Admin backend 100% selesai pada PR #129 | CrewProfile version dan DepartureCrewRosterEntry tersedia melalui migration M2E; CrewAssignment tetap deferred dan tidak digunakan pada NUN V1 | CrewProfile CRUD, private-contact audit, roster CRUD, history snapshot, dan concurrency tests tersedia | NUN V1 memakai installation-scoped permissions pada database terisolasi per client; exact Departure/entry binding ditegakkan oleh API. Tidak ada per-user Departure ACL. Admin UI terpisah. Team Directory CMS adalah aggregate terpisah. |
| Finance | M3E Expense Void dan M3F Finance Adjustment backend 100% selesai dalam scope modul melalui PR #129; M3C Finance Reconciliation backend 100% selesai dalam scope modul dan merged melalui PR #136 (commit `430fcbf`) | Void provenance, terminal immutability, actor-bound idempotency, typed reconciliation sources, full reversal, trusted SYSTEM_IMPORT command, dan audit tersedia di main | Expense Void, FinanceAdjustment create/reversal, serta endpoint reconciliation list/create/reverse tersedia di main | M3C backend selesai sesuai scope. M3D export/archive, Finance frontend, parser statement spesifik provider, dan provisioning credential production tetap modul/gerbang terpisah. |
| Outbox / Notification | Kontrak integrasi dan worker telah dicross-check untuk event ownership, retry, dan provider delivery; worker/provider adapter tetap belum tersedia | OutboxMessage/NotificationTemplate/Delivery/Attempt tersedia | Tidak ada worker | Worker dan adapter provider belum tersedia. Konfigurasi provider, sender identity, dan kebijakan persetujuan notifikasi harus diselesaikan sebelum aktivasi. Koordinasi WhatsApp operasional NUN tetap manual. |
| Audit / Evidence / Retention | Kontrak audit, keamanan, dan retensi tersedia sebagai rancangan | AuditEvent/LegalHold/RestrictedEvidence/DataRetention tersedia | Hanya fondasi penulisan audit | Restricted Evidence generik tidak diaktifkan pada NUN V1 dan bukan blocker checkout; penyimpanannya hanya diperlukan bila policy instalasi lain mengaktifkan use case yang sah. Workflow Legal Hold, retention worker, dan propagasi penghapusan untuk kategori data yang memang digunakan tetap harus diselesaikan. Legacy retention_days backfill hanya menerima nilai positif; NULL/0/invalid ACTIVE policy harus dikarantina dan count migrated/retained/quarantined/manually resolved dibuktikan sebelum aktivasi. Bukti payout/refund/Finance mengikuti private MediaAsset SG-008, bukan Restricted Evidence; tidak ada customer payment-proof upload pada NUN Midtrans V1. Participant yang masih direferensikan ledger dianonimkan, bukan dihapus; financial facts dipertahankan. MediaAsset retention memerlukan typed RetentionSubject additive, purpose-aware schedule, dan exact-version propagation. Restore V1 memakai quarantine dan rekonsiliasi operator; tidak ada jaminan replay otomatis tombstone pasca-backup tanpa RCJ independen. Finance archive target design telah ditentukan: trusted lifecycle eligibility, approved source policy/legal basis/duration, empat typed source FK, immutable archive generation, exact-version verification, Legal Hold, dan safe detachment/tombstone. Seluruhnya tetap OPEN — ENGINEERING karena schema/migration, safe historical backfill, provider object-version evidence, worker, restore, dan acceptance tests belum diimplementasikan/dibuktikan. Bukti legacy/ambiguous tetap quarantine/no-action. |

**Engineering design decision resolved:** generic `RetentionSubject` + `RetentionAssignment` is the selected target model. It stores typed Booking/Participant source FK plus target additive MediaAsset source FK, immutable policy/basis/action/duration/version snapshot, and due timestamp; Legal Hold binds to the retention subject; successful destructive action detaches the source pointer while preserving a non-PII tombstone. Worker completion requires atomic DB/outbox intent and confirmed idempotent propagation. LegalHoldSubject uses a direct FK to RetentionSubject; RetentionAssignment uses a composite FK to policy id/category/version.

**OPEN — ENGINEERING / implementation blocker:** schema migration, safe historical backfill, lifecycle assignment creation, worker locking/retry, Legal Hold race handling, external propagation, and acceptance evidence remain unimplemented. Historical records without reliable start date/policy provenance must be quarantined, never assigned guessed deadlines. NUN/legal owner still must approve category-specific duration and legal basis before policy activation.

| Operasi production | Dokumen deployment, secret, backup, observability, dan runbook tersedia; production-readiness review terpisah tetap diperlukan | Command backup lokal terenkripsi untuk PostgreSQL + Media Storage tersedia pada PR #137; verifikasi artifact memakai pg_restore --list dan tar -tzf | Belum dideploy | Belum siap. Command masih manual dan belum memiliki scheduler, off-site copy, CMS history/export, alerting, restore orchestrator/drill, RPO/RTO, provider, secret/key custody production, monitoring, kepemilikan insiden, dan bukti staging. Backup command bukan bukti pemulihan penuh atau snapshot atomik DB/media. |

## 3. Batas desain dan urutan kerja

Dokumentasi dan fondasi schema SG-001 serta SG-008 tersedia pada `main`. Runtime SG-001 belum diimplementasikan. Untuk SG-008, `main` masih belum memiliki runtime Media; PR #137 menambahkan backend Media lifecycle/cleanup, TeamMemberProfile, serta CMS Page `TEAM_DIRECTORY` secara additive dan belum di-merge. PR #128 membawa fondasi M1/M2/M3 awal; PR #129 menuntaskan acceptance backend M2E/M3E/M3F; PR #136 menuntaskan M3C; PR #138 merekonsiliasi dokumentasi M3C. Ketersediaan schema atau CI tidak berarti seluruh frontend, provider staging, Finance runtime, atau deployment selesai.

Urutan dependensi pada [Rencana Kerja Implementasi V1](./v1-implementation-workplan.md) tetap menjadi referensi historis. Batch M1/M2/M3 yang dinyatakan tersedia pada bagian pembaruan PR #128 sudah melewati tahap implementasi awal dan CI; pekerjaan lanjutan hanya dimulai setelah batch berjalan ditutup dan scope berikutnya disetujui:

1. **SG-001 — Booking/checkout:** fondasi desain dan Prisma/SQL tersedia. Abstraksi identity document policy generik masih menjadi gap schema (IDENTITY-001). Runtime checkout, layanan enkripsi NIK, perhitungan usia, dan validasi PII belum tersedia. Upload foto KTP serta Restricted Evidence KTP dikeluarkan dari V1. WNI-only adalah kebijakan instalasi NUN; schema Core tetap nationality-neutral. Instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan. Pelunasan BALANCE memiliki tenggat H-3 dan tidak mewarisi aturan expiry 15 menit. Pembayaran terlambat masuk rekonsiliasi dan tidak mengaktifkan ulang Booking atau mengambil kapasitas otomatis.
2. **SG-008 — CMS/Media:** `main` memiliki purpose/association baseline; PR #137 menambahkan upload/complete/scan/variant/delivery/cleanup backend, TeamMemberProfile lifecycle, dan Page `TEAM_DIRECTORY` runtime secara additive. Yang masih harus dibuktikan adalah preflight database/storage target, persistent filesystem dan ClamAV pada staging/VPS, reverse proxy/no-store, E2E upload–scan–variant–association–publish–delivery, role mapping, dan UI Admin/website. Adapter provider/CDN eksternal bukan prasyarat NUN V1 lokal. Finance CLAIMED evidence tetap dikecualikan dari orphan cleanup dan menunggu RETENTION-MEDIA-003 approved source eligibility + safe archive/detachment. Restricted Evidence tetap merupakan domain penyimpanan terpisah untuk kebutuhan tenant yang menggunakannya; bukan prasyarat checkout NUN V1.
3. **Operations/Crew:** PRE_TRIP readiness dan attendance tetap di luar V1. Backend CrewProfile Admin, private-contact, Departure Crew Roster, dan Departure History roster snapshot 100% selesai pada PR #129. Frontend/UI dan integrasi operasional lintas repository tetap terpisah.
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
- **Meeting Point:** keputusan NUN hanya diperlukan bila ada penyesuaian harga non-nol; tentukan nilai dan apakah berlaku per peserta atau per Booking. Bila semua titik kumpul berharga sama, gunakan penyesuaian nol.
- **Konsekuensi H-3:** sudah final; peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang sudah dibayar hangus tanpa refund. Sisa pekerjaan adalah mematangkan schema, API, algoritme, locking, idempotency, koreksi, dan pengujian ledger alokasi peserta; keputusan produk untuk menggunakan alokasi internal sudah disetujui.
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
- Keranjang multi-trip dan cicilan lebih dari dua tahap. Pilihan pembayaran hanya FULL 100% atau satu pembayaran DP tepat 50% diikuti satu pelunasan seluruh sisa.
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

Main baseline masih belum memuat cleanup SG-001; implementasi forward-only kini tersedia pada PR #112 branch. M1A mengganti deferred Booking/context functions, menghapus TemporaryRestrictedUpload dan hanya trigger/index/CHECK KTP-specific, serta mempertahankan checkout contexts/slots dan generic RestrictedEvidence. Kolom `ktp_address_ciphertext` telah di-rename menjadi `registered_address_ciphertext` tanpa mengubah ciphertext bytes. Clean PostgreSQL 18.7 migration, catalog assertions, dan behavior probes CI telah SUCCESS pada exact head PR #112. Checkout runtime tetap belum boleh diaktifkan sampai PR digabung dan populated-database/provider-side object preflight selesai; setiap row/objek legacy yang ditemukan memerlukan disposition eksplisit.

## Audit detail SG-001: persistence dan batas implementasi — 10 Desember 2026

- NIK pada API berupa string 16 digit; Prisma menyimpan identity_reference_ciphertext BYTEA, bukan plaintext. Validasi 16 digit dan enkripsi belum merupakan invariant SQL dan harus dilakukan runtime.
- DOB wajib untuk intake V1, tetapi usia minimal 17 tahun belum memiliki CHECK database; server menghitung pada waktu checkout. Gender MALE/FEMALE memiliki CHECK. Alamat sesuai KTP adalah teks terenkripsi, bukan upload KTP. Emergency contact wajib; health notes opsional.
- Participant status main hanya ACTIVE. Lifecycle CANCELLED/FORFEITED dan cancellation scope peserta tetap blocker migration additive.
- DP tepat 50% adalah keputusan final V1 dan constraint M1B pada `main` telah menegakkannya; catalog assertion dan boundary probe fixed-50% telah lulus CI. Populated-database preflight untuk kewajiban historis tetap wajib sebelum runtime checkout/payment dinyatakan siap.
- SG-001 clean deploy main saat ini tidak membuktikan checkout tanpa evidence; dedicated transaction behavior probe masih belum ada. Jangan menandai SG-001 siap sebelum probe commit/rollback tanpa KTP, upgrade fixture historis, serta test DP exact-50% tersedia dan lulus.


### Gerbang verifikasi catalog setelah cleanup SG-001

- Angka baseline `main` yang saat ini ditegakkan catalog assertion adalah 100 tabel, 100 PK, 187 FK, 33 FK komposit, 122 non-PK unique indexes, 25 partial/expression unique indexes, 48 operational indexes, 198 CHECK, dan 53 user triggers.
- Proyeksi jika hanya object upload/KTP yang diaudit di blueprint dihapus adalah 99 tabel, 99 PK, 184 FK, 32 FK komposit, 117 non-PK unique indexes, 22 partial/expression unique indexes, 46 operational indexes, 188 CHECK, dan 51 user triggers. Angka ini **provisional**, bukan target assertion yang boleh disalin tanpa bukti.
- `unique_index_count` mencakup partial unique indexes; penurunan lima index terdiri dari dua unique-constraint indexes pada tabel upload dan tiga partial unique indexes upload/KTP. CHECK berkurang sepuluh dan trigger berkurang dua hanya jika tidak ada object lain berubah.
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

**Belum dinyatakan siap implementasi secara global.** Cross-audit domain/API/security dan rekonsiliasi baseline Prisma/migration terhadap source `main` telah dilakukan dan dicatat pada Audit Register. Final sweep batches 1–7 serta follow-up CMS/Catalog/Scheduling, Finance/Retention/Media, API/error/permission, DDL, dan Team Directory telah direkonsiliasi terhadap source `main`. Sembilan commit dokumentasi-only setelah baseline PR #98 telah masuk ke `main`; Main CI #2242 SUCCESS pada exact main commit `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`. Seluruh 776 referensi acceptance ID pada 88 baris Data Traceability ditemukan pada Backend Testing Specification; 673 explicit acceptance IDs tidak memiliki duplikasi; 116 permission identifier pada tiga kontrak API detail cocok dengan Authorization Matrix. Untuk CMS/Catalog/Pricing/Scheduling, 95/95 route mentions, 47/47 permission identifiers, 19 active error-code mappings, dan 14 permission-family acceptance scenarios telah direkonsiliasi; 75 CMS/Catalog acceptance scenarios kini eksplisit; public CMS DTO allowlists sudah ditetapkan, tetapi OpenAPI DTO seluruh Admin/Catalog/Pricing/Scheduling dan integration-test evidence masih terbuka. Pemeriksaan ini bukan full audit seluruh 66 dokumen isi dan bukan bukti executable tests. Inventaris 66 dokumen isi kini mencakup 24 audit penuh dan 42 cross-audit parsial; gerbang Docs-First masih terbuka untuk penutupan/klasifikasi 42 dokumen parsial, final review sumber/status, dan sign-off; populated production DB, provider object versions, secrets/key recovery, deployment topology, dan restore evidence belum diverifikasi. Setelah sign-off dokumentasi, implementasi tetap dimulai melalui schema/migration preflight dan bounded migrations—bukan menganggap target schema di dokumen sudah ada di database.

### Gerbang sebelum Docs-First ditutup

1. Tutup atau klasifikasikan 42 dokumen cross-audit parsial melalui pemeriksaan konten penuh atau bukti audit yang jelas; pertahankan link/anchor dan acceptance traceability check sebagai pemeriksaan terpisah.
2. Pastikan keputusan dan konfigurasi onboarding dibedakan dari invariant Core; tidak ada kontak/brand NUN yang di-hardcode pada backend.
3. Rekonsiliasi DDL/Prisma terhadap source `main` untuk legacy KTP cleanup, fixed DP 50%, participant lifecycle, CapacityAllocation reschedule FK, participant allocation/refund sources, PaymentException, Team Directory, invitation/password reset, dan crew roster telah dilakukan pada level source/migration; sebelum implementasi, ulangi catalog/data preflight pada database target yang benar-benar akan dimigrasikan.
4. Pastikan API, authorization, use case, transaction, tests, traceability, dan readiness memiliki status yang sama.
5. Jalankan dan verifikasi CI pada exact PR head; jangan menganggap CI lama sebagai bukti head baru.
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

Snapshot ini adalah hasil verifikasi historis 11 Desember 2026 terhadap baseline `main` pada saat itu, bukan status schema terkini. Setelah snapshot tersebut, PR #128 mengintegrasikan M1A–M1D, PR #123 mengintegrasikan PaymentException M3B, PR #131 mengintegrasikan Identity M2B, dan PR #129 mengintegrasikan M2E/M3E/M3F. PR #133 membawa RefundPayoutException M3B2 pada branch implementasi. Karena itu typed PaymentException/Resolution dan token invitation/reset tidak lagi boleh ditandai absent; RefundPayoutException berada pada PR #133 dan belum masuk `main` sampai PR tersebut lulus serta di-merge. SG-008 upload completion/scanning, RetentionSubject/Assignment, direct Legal Hold subject FK, archive tables, M3C typed reconciliation, dan M3D export tetap merupakan gap terpisah.

The 11 December source-verification update itself did not change schema. Subsequent PR #112 now implements M1A–M1D on a separate branch; its clean PostgreSQL 18.7 migration/catalog/behavior/lint/typecheck/test/build CI is SUCCESS on exact head `6f7639444d986bf68ad7c3cc4503aca195ade359`. The PR is Draft/Open/Unmerged. Populated-database preflight, provider-side object inventory, and production evidence remain outstanding.


### 10.4 M1A–M1D schema implementation status — PR #112

| Package | Branch implementation | Remaining gate |
|---|---|---|
| M1A SG-001 KTP cleanup | Migration, Prisma, catalog and behavior probes pass CI; ciphertext-preserving address rename; generic RestrictedEvidence retained | Merge PR #112; run populated baseline preflight and provider-side object inventory before deployment |
| M1B exact 50% DP + Booker name | Exact equality CHECK and nonblank `full_name` CHECK pass CI; no historical data rewritten | Run populated PaymentObligation/Booker preflight; reconcile any nonzero rows manually |
| M1C CapacityAllocation | Composite FK/supporting unique removed; independent Booking/Departure FKs retained; catalog passes | Run populated dependency preflight; preserve RELEASED history |
| M1D one payout per Refund | Unique `refund_id` index passes catalog/behavior probes | Run duplicate-successful-payout preflight; manual reconciliation if duplicates exist |

CI run #2269 (`48892320412`) is SUCCESS on exact head `6f7639444d986bf68ad7c3cc4503aca195ade359`. This is schema foundation only; Booking/Payment/Refund runtime is still absent and will be implemented after the next dependency packages.

### 10.3 API security dan deployment boundary readiness — 12 Desember 2026

Cross-audit of the deployment, identity, API, authorization, integration, and test contracts establishes the following go-live gates. All are **OPEN — ENGINEERING/DEPLOYMENT** unless verified in a real target environment:

| Boundary | Target contract | Evidence still required |
|---|---|---|
| Trusted proxy / canonical host | `TRUST_PROXY` only; default trust 0; exact hop count or explicit trusted CIDRs; edge strips/re-writes forwarded headers; direct app access blocked; host/origin from per-installation allowlist. `TRUSTED_PROXY_HOPS` is unsupported. | Startup validation for malformed config; ingress topology/CIDR or hop evidence; spoofed header tests through trusted/untrusted paths; TLS/canonical host/cookie behavior on deployed topology. |
| CSRF / Origin | Browser cookie mutation requires `X-CSRF-Token` HMAC-bound to session/capability cookie plus exact Origin and strict Referer fallback only when Origin is absent. Identity login/MFA_PENDING, `/auth/me`, logout, MFA mutations, and Admin invitation mutations now issue/verify session-bound token on `main` through PR #131; MFA challenge success rotates the session cookie and reissues the CSRF token. Initial no-cookie bootstrap remains Origin-only. | Remaining: public capability token issuance for Open Trip/PrivateTripRequest, synchronizer token coverage for CMS/Booking/Finance and other cookie routes, per-installation CSRF HMAC key provisioning/rotation, browser E2E and negative cross-origin tests. Identity/MFA CSRF runtime exists on `main`; do not treat it as global route coverage. |
| Workload identity | Distinct trusted principal per workload class and installation; no Admin session, caller-supplied identity, or cross-installation privilege; capability/resource allowlist and least-privilege DB/secret access. | Provisioned credentials or trusted in-process bootstrap, issuer/audience/expiry/revocation/rotation, per-worker DB grants, negative cross-worker/cross-installation tests. Worker runtime is not available on `main`. |
| Provider callback | Midtrans endpoint, merchant/environment, signature secret, adapter actor, inbox, and idempotency namespace are installation-bound; payload cannot select tenant/resource/status. Exact callback route may bypass browser Origin middleware only after route classification and must require provider authentication. | `main` currently applies Origin middleware globally, so callback without Origin/Referer would be rejected. Refactor route classification before enabling adapter; then merchant onboarding, secret custody/rotation, HTTPS ingress, signature/replay/collision tests, durable inbox, Get Status/settlement reconciliation. Payment callback adapter is not available on `main`. |
| Tenant / resource isolation | V1 tenant boundary is one backend + DB + secrets + provider credentials + storage + backup/recovery domain per client; resource ownership checks remain mandatory inside each installation. Shared DB multi-tenancy is out of scope. RCJ independen tidak termasuk V1. | Two-installation synthetic isolation test covering DB, storage, secrets, provider callback, worker identity, backup, off-site destination, and controlled restore; no client-controlled tenant/install selector. |
| Privilege boundary / RBAC | Default-deny granular permissions; no implicit cross-domain grants; role catalog is deployment-managed; role assignment only for explicitly delegable roles within actor delegation ceiling; no self-grant; resource scope enforced in application layer; fresh MFA/reason/idempotency/audit for privilege changes. | Existing target acceptance `IAM-RBAC-001..012` and negative authorization matrix cover delegation ceiling, indirect privilege, self-target, catalog protection, revoke/cache freshness, concurrency, idempotency, step-up, audit atomicity, and resource scope. Role Admin API/runtime and complete endpoint tests are not available on `main`; implementation + PostgreSQL/API adversarial tests remain OPEN. |

CI success does not satisfy these deployment gates. No proxy topology, global CSRF coverage beyond Identity/MFA, workload credential, provider callback adapter, tenant runtime, Admin RBAC role-management runtime, or browser E2E was implemented by this documentation audit.

### 10.2 Finance and Identity target-schema traceability correction — 11 Desember 2026

A follow-up cross-document audit against the branch's DDL Design, Logical Schema, Data Dictionary, Identity Security Specification, Finance/Outbox Audit, Operations/Finance API, Transaction Specification, and Backend Data Traceability resolves three previously overstated open findings:

- **Identity M2B is implemented in PR #131.** `user_invitations` and `password_reset_tokens` use hash-only, single-use 32-byte random tokens; one outstanding token per User; invitation only for INVITED; reset only for ACTIVE + verified email; reset atomically revokes all sessions and never auto-logs in. Delivery tokens remain encrypted in Outbox and are decrypted only by the configured HTTPS delivery worker. PostgreSQL tests cover concurrent acceptance/reset and audit-failure rollback. Provider endpoint/credentials remain deployment configuration; Owner bootstrap is a separate IAM-011 implementation.
- **Finance M3B2 implementation is in PR #133.** `refund_payout_exceptions` remains Payment-owned (PAY-014 / PAY-REFUND-020..022), separate from PAY-EXCEPTION-001; one-to-one payout-attempt binding, Refund/currency identity, unique external transfer identity, REFUND_PROOF, verifier/reason, and VERIFIED-only exceptional cash-out are implemented on the branch. SG-008 upload completion/scanning remains a separate provider/runtime gate.
- **Finance M3C/M3D designs exist.** M3C specifies four typed reconciliation sources, stable statement-line identity, ADMIN/SYSTEM_IMPORT provenance, idempotency, source ceiling and locking, and one full append-only reversal. M3D is the separate `finance_report_export_jobs` lifecycle with immutable snapshots, requester-only authorization, REPEATABLE READ `data_as_of`, database-time lease/fencing, private encrypted artifact, expiry and idempotent cleanup. M3D follows M3C but is independent of MediaAsset proof archive M4C.

These are not remaining DDL-design questions. They remain unimplemented Prisma/migration/runtime and executable acceptance work. The canonical DAG is updated in Schema Gap Resolution Blueprint §11.

## 11. Final sweep traceability and deployment boundary — 12 Desember 2026

- PR #82 Identity, #83 Booking/Payment/Scheduling, #84 CMS/Catalog, #85 Operations/Evidence, #87 Finance/Outbox, dan #88 Finance blueprint/schema target alignment telah merged ke `main`; seluruh exact-head CI berhasil. Main CI #2183 sukses pada commit `fa6d4bf7b17603141cfbddb54191ed79e6a767ba` setelah merge PR #88. Ini adalah baseline historis batch 1–5.
- Repository-wide Data Traceability check memperluas seluruh rentang pada 88 table rows menjadi 760 individual test references; seluruh ID ditemukan pada Backend Testing Specification. Central specification memiliki 657 explicit acceptance IDs tanpa duplikasi. Ini pemeriksaan identifier/struktur, bukan bukti test runtime telah dieksekusi atau cakupan semantik penuh.
- Permission cross-check tiga kontrak API detail menghasilkan 116 identifier; semuanya ditemukan pada Backend Authorization Matrix. Ini tidak menggantikan endpoint-by-endpoint negative authorization execution.
- Source `main` tetap 100 Prisma models/tables, 876 scalar columns, dan 8 migration directories; PR #82, #83, #84, #85, #87, #88, #91, #92, #93, #94, #95, #96, dan #97 tidak mengubah Prisma/schema/migration.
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



## Pembaruan implementasi pada `main` — PR #129 merged, 12 Desember 2026

Bagian ini menjadi status implementasi terbaru pada `main` setelah PR #129 merged. Pernyataan lama yang menyebut paket berikut belum memiliki migration/API/runtime adalah status historis sebelum merge dan tidak lagi menggambarkan `main`.

| Paket | Status pada `main` setelah PR #129 | Batas yang masih berlaku |
|---|---|---|
| M1A–M1D | Empat migration integritas telah diterapkan pada branch: cleanup upload KTP, DP tepat 50% + Booker name, koreksi riwayat CapacityAllocation, dan satu payout sukses per Refund. | Preflight populated database dan inventory object provider tetap wajib sebelum deployment. |
| M2G | AuditEvent actor provenance telah dimigrasikan dan diuji. | Tidak mengarang provenance historis yang tidak dapat dibuktikan. |
| M2A / M2D | Public access grants dan participant lifecycle/cancellation scope telah dimigrasikan dan diuji. | Runtime Booking/Private Trip penuh dan integrasi frontend belum selesai hanya karena fondasi ini tersedia. |
| M2E | CrewProfile Admin, private-contact audit, DepartureCrewRosterEntry, exact Departure binding, dan privacy-safe Departure History snapshot 100% selesai pada PR #129. | Tidak menambah attendance/check-in; koordinasi kru tetap SOP NUN. |
| M3A / M3B | Ledger alokasi pembayaran peserta dan PaymentException beserta state guards tersedia pada branch. | Provider Midtrans, workflow Payment/Refund penuh, dan paket M3C/M3D tetap pekerjaan terpisah. |
| M3E | Expense void lifecycle 100% selesai: RECORDED → VOIDED, actor/reason/request provenance, actor-bound idempotency, terminal immutability, atomic AuditEvent, dan concurrent void guard. | Attachment/storage/scanner adapter bukan bagian dari lifecycle void ini. |
| M3F | FinanceAdjustment 100% selesai: append-only, full reversal satu kali, allowlisted source context/existence guard, actor-bound idempotency, request provenance, dan concurrent reversal guard. | Tidak mencakup reconciliation M3C atau Finance export M3D. |

PR #129 merged dengan merge commit `e5c54cb7d47b97282095d742d95d73d23635a704`; CI exact-head #48974477328 SUCCESS. `main` memuat 110 Prisma models dan 17 migrations. CI membuktikan clean migration/catalog/behavior path, bukan populated production upgrade atau deployment readiness.
