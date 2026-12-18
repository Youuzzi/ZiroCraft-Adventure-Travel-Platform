# Audit Finance, Batas Payment, Rekonsiliasi, dan Transactional Outbox

> Status: audit teknis V1, diperbarui 15 Desember 2026 setelah M3C merged ke `main`; M3D Finance export dan RETENTION-MEDIA archive tetap target terpisah. Finance tetap menjadi modul internal di Admin Dashboard. Definisi akuntansi formal berada di luar V1. Kebijakan refund peserta mengikuti Tigadewa dan telah ditetapkan Owner; atribusi paid-share peserta berasal dari ledger alokasi internal atas transaksi provider agregat.

## 1. Ringkasan

Schema memisahkan sumber fakta operasional dari pencatatan Finance dan efek eksternal:

- Booking memiliki nilai pemesanan, jumlah peserta, status, dan snapshot.
- Payment memiliki satu kewajiban agregat per Booking, submission, keputusan verifikasi, fakta PaymentTransaction agregat yang diakui, serta ledger alokasi nominal internal per peserta untuk paid-share/refund/forfeiture.
- Refund memiliki lifecycle permintaan/persetujuan/pemrosesan; RefundPayout mencatat uang yang benar-benar dikirim; RefundPayoutAttempt mencatat percobaan transfer.
- Finance memiliki expense, adjustment append-only, reconciliation record, dan laporan turunan dari fakta sumber.
- Outbox memiliki pekerjaan pasca-commit yang durable; Notification memiliki status dan percobaan pengiriman.

Finance tidak dapat menulis ulang fakta Booking atau Payment. Notifikasi eksternal tidak boleh dikirim sebelum transaksi sumber berhasil commit.

## 2. Batas domain Finance

Finance adalah domain/modul tersendiri di dalam satu Admin Dashboard, bukan subdomain/aplikasi terpisah pada V1.

Finance boleh:
- Membaca total/snapshot Booking dan PaymentTransaction yang diakui sesuai permission Finance.
- Membaca fakta jatuh tempo/terbayar/sisa PaymentObligation.
- Membaca permintaan, keputusan, dan payout sukses Refund.
- Membaca PaymentException sebagai antrean receipt/unapplied serta RETURN_FUNDS yang telah difinalisasi setelah payout attempt sukses; attempt PENDING/UNKNOWN/FAILED bukan fakta cash-out.
- Membuat/mengelola Expense dan melampirkan evidence privat.
- Membuat FinanceAdjustment append-only dengan alasan dan aktor.
- Membuat ReconciliationRecord append-only terhadap satu sumber canonical: PaymentTransaction yang diakui, RefundPayout sukses, RefundPayoutException VERIFIED, atau PaymentExceptionResolution RETURN_FUNDS yang telah difinalisasi setelah transfer berhasil.
- Membuat laporan menggunakan ukuran yang diberi nama dan definisi eksplisit.

Finance tidak boleh:
- Mengonfirmasi/mengakhiri/membatalkan Booking.
- Memverifikasi customer PaymentSubmission (ekstensi manual yang tidak aktif pada NUN V1) atau membuat PaymentTransaction.
- Mengubah nominal PaymentObligation, payment stage, atau PaymentTransaction yang telah diakui.
- Menyetujui refund atau menandai refund PAID hanya karena Finance mencatat expense/adjustment.
- Membuat/mengubah PaymentExceptionResolution atau memfinalisasi payout attempt; mutasi tersebut tetap dimiliki use case Payment/PaymentException dengan permission, step-up, proof, idempotency, dan audit.
- Menulis ulang snapshot sumber atau keputusan pembatalan operator/peserta.

RBAC Finance bersifat independen. Akses CMS tidak memberi akses Finance; Finance read tidak memberi hak verifikasi Payment atau mutasi Booking.

## 3. Fakta uang dan semantik laporan

Laporan harus memisahkan ukuran berikut:

1. Nilai komersial Booking (grand_total/snapshot harga immutable).
2. Kas yang diterima dan diakui (jumlah PaymentTransaction immutable); ledger alokasi peserta harus direkonsiliasi persis terhadap transaksi sumber.
3. Collectible outstanding (jumlah remainingAmount peserta ACTIVE); gross payment gap (amount_due dikurangi pembayaran yang diakui) dilaporkan terpisah dan bukan otomatis tagihan setelah forfeiture.
4. Refund yang diminta.
5. Refund yang disetujui.
6. Uang keluar aktual yang berhasil: RefundPayout sukses, RefundPayoutException VERIFIED, dan PaymentExceptionResolution RETURN_FUNDS finalized, dilaporkan sebagai kategori terpisah.
7. Record Expense.
8. FinanceAdjustment.
9. Nilai rekonsiliasi yang terhubung ke fakta pembayaran yang diakui.

Nilai Booking bukan otomatis kas yang diterima atau revenue yang diakui secara formal. DP adalah satu tahap pembayaran yang diakui, bukan penjualan Booking kedua. FULL adalah satu tahap 100%; DEPOSIT_AND_BALANCE terdiri dari satu DP tepat 50% dan satu pelunasan collectibleBalance peserta ACTIVE; tanpa perubahan peserta nilainya sama dengan gross remainder setelah DP. Pembayaran kurang/lebih adalah exception yang membutuhkan review; tidak boleh otomatis menandai kewajiban PAID.

Finance V1 bukan general ledger/ERP. Revenue recognition, metode cash/accrual, pajak, penutupan periode akuntansi, chart of accounts, dan laporan keuangan wajib tetap di luar schema sampai kebijakan NUN/akuntansi ditetapkan.

## 4. Kontrol Expense dan adjustment

- `expenses` adalah record milik Finance dengan category, amount, currency, occurred_at, description, lampiran privat opsional, actor, dan status RECORDED/VOIDED.
- Kategori Expense adalah data bisnis yang dapat dikonfigurasi; jangan seed kategori khusus NUN atau hardcode makna kategori.
- Amount Expense harus positif. VOIDED membutuhkan reason dan AuditEvent; Expense yang sudah dicatat tidak dihapus.
- Lampiran Expense menggunakan aturan akses MediaAsset/evidence privat, tidak pernah melalui delivery media publik.
- `finance_adjustments` bersifat append-only. Record dapat menunjuk sumber eksternal melalui reference_type/reference_id, tetapi pointer tersebut bukan database FK. Application service wajib memvalidasi objek domain yang dirujuk dan permission.
- Koreksi membuat adjustment/reversal baru dengan alasan dan audit; record asli tidak ditimpa.
- Tanda/makna adjustment dan perlakuan laporan harus eksplisit dalam adjustment type/policy. Jangan menyimpulkan semantik revenue/expense hanya dari nominal positif/negatif.

## 5. Rekonsiliasi

- ReconciliationRecord mengikat tepat satu canonical source melalui typed source/FK pair: PaymentTransaction committed/diakui (inflow), RefundPayout sukses (refund outflow normal), RefundPayoutException VERIFIED (exceptional refund cash-out), atau PaymentExceptionResolution RETURN_FUNDS finalized setelah transfer sukses (exception-return outflow). Reversal tidak menghapus/mengubah match original; V1 hanya full reversal satu kali dengan nominal persis sama melalui ReconciliationReversal, reason/evidence/actor/idempotency/AuditEvent wajib. Statement-line tuple tetap reserved setelah reversal; net source ceiling dihitung dari match yang belum direverse. SYSTEM_IMPORT hanya workload command internal dengan batch/row/hash/workload provenance + idempotency wajib; bukan endpoint Admin.
- Rekonsiliasi adalah bukti kontrol bahwa fakta uang dari source canonical cocok dengan statement bank/provider eksternal; record ini bukan fakta uang, tidak membuat PaymentTransaction/RefundPayout/Resolution, dan tidak mengubah Booking atau source state.
- Setiap statement line memiliki identitas unik `(statementProvider, settlementAccountReference, statementLineReference)` dan hanya boleh diklaim satu kali. Satu source dapat memiliki partial matches, tetapi cumulative reconciled amount tidak boleh melebihi nominal source dan currency harus sama.
- Request Admin wajib menyertakan reason/evidence reference (`referenceNote`), permission, step-up sesuai policy, Idempotency-Key, dan AuditEvent. System import boleh tidak mengisi referenceNote hanya bila provenance serta idempotency ekuivalen tersedia dan tercatat.
- Rekonsiliasi bersamaan mengunci canonical source row dan statement-line identity secara atomik sebelum memeriksa status/amount/currency dan menyimpan immutable match; lock order stabil mencegah over-reconciliation serta duplicate statement claim.
- Unmatched/duplicate/mismatch menghasilkan discrepancy/audit finding saja. Koreksi menggunakan record reversal/unmatch dan re-match baru dengan alasan, aktor, bukti, idempotency, dan AuditEvent; histori tidak ditimpa.
- Workflow status/variance rekonsiliasi dan format impor bank statement merupakan keputusan desain engineering berdasarkan sumber data/provider yang benar-benar digunakan; jangan menjadikannya pertanyaan desain kepada NUN.

## 6. Refund dibanding payout aktual

- `Refund.status` mewakili lifecycle permintaan/keputusan/pemrosesan.
- RefundPayout mewakili transfer uang keluar yang benar-benar berhasil. Record membutuhkan amount, currency, payout reference, proof media, paid_at, dan konteks actor/system.
- RefundPayoutAttempt mewakili percobaan transfer. Attempt FAILED/UNKNOWN tidak dihitung sebagai uang keluar; UNKNOWN berarti hasil eksternal belum pasti dan menahan retry; retry menggunakan attempt_number baru hanya setelah FAILED.
- Satu attempt hanya dapat difinalisasi sekali dari PENDING menjadi SUCCEEDED/FAILED. Attempt sukses harus terhubung ke satu RefundPayout; attempt gagal harus memiliki detail kegagalan.
- Refund.status PAID hanya diizinkan setelah tepat satu RefundPayout sukses dengan amount sama persis dengan approved_amount serta bukti/reference payout tersedia; target schema menegakkan UNIQUE (refund_id).
- Pemeriksaan refund ceiling mengunci sumber pembayaran kanonis dan seluruh Refund reservation REQUESTED/APPROVED/PROCESSING/PAID; total source commitment tidak boleh melebihi net allocation peserta, paid-share, atau total pembayaran bersih. Backend menghitung requested_amount dari policy snapshot dan paid-share; Admin hanya approve nominal eligible itu atau reject. Saat APPROVED, approved_amount wajib sama dengan requested_amount; tidak ada discretionary partial approval atau pengajuan ulang selisih.
- Partial payout terhadap approved_amount dan multiple successful payout untuk satu Refund tidak diaktifkan pada baseline V1. Payout attempt finalization mengunci Refund lalu attempt; UNIQUE `refund_payouts_one_success_per_refund_uq` pada `main` menegakkan satu payout canonical per Refund. Constraint ini tidak mencegah dua transfer eksternal yang sama-sama berhasil; kasus tersebut menjadi exception/reconciliation incident. Nilai Refund tetap boleh parsial terhadap paid-share peserta sesuai policy snapshot; payout tunggal harus sama persis dengan approved_amount. Tidak diperlukan migration tambahan untuk guard satu payout sukses; percobaan gagal tetap dicatat pada RefundPayoutAttempt.
- Kelayakan dan nominal refund pembatalan peserta ditentukan policy snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, H-6 sampai H-0 0% dari paid-share peserta terkait. Backend menghitung nominal eligible; Admin hanya approve nominal itu atau reject, tidak boleh mengurangi/menentukan nominal secara discretionary. Pembatalan oleh operator sebelum trip dimulai terpisah: refund 100% dari uang yang diterima ATAU reschedule tanpa biaya tambahan.

## 6.1 Transfer refund eksternal tambahan (duplicate cash-out)

- Baseline tetap membatasi satu `RefundPayout` canonical per Refund. Jika dua transfer eksternal benar-benar berhasil karena race, transfer kedua tidak boleh dipalsukan sebagai FAILED atau dimasukkan sebagai RefundPayout kedua.
- Tambahkan `RefundPayoutException` append-only yang mengikat Refund dan attempt yang mengalami transfer tambahan; state PENDING_REVIEW → VERIFIED/REJECTED. VERIFIED wajib memiliki amount/currency, external transfer reference unik, waktu transfer, REFUND_PROOF, verifikasi bank/provider, actor/reason, dan AuditEvent. Attempt terkait menjadi EXTERNAL_DUPLICATE; Refund tetap PAID dan satu RefundPayout canonical tetap tidak berubah.
- Hanya VERIFIED exception menjadi typed cash-out source `REFUND_PAYOUT_EXCEPTION`; Finance menampilkan exceptional refund cash-out sebagai metrik terpisah dari refund outflow normal. ReconciliationRecord dapat mencocokkan statement line ke exception VERIFIED, tetapi tetap merupakan control match, bukan cash fact kedua. PENDING_REVIEW/REJECTED/attempt UNKNOWN/EXTERNAL_DUPLICATE tanpa exception VERIFIED bukan cash-out.
- Upload intent REFUND_PROOF memakai typed target `refund_payout_exception_id`, ditambahkan pada PR #133 beserta API, authorization, audit, runtime claim, dan tests. Upload completion dan malware scanning mengikuti SG-008 Media runtime. Finance tidak menulis tabel Payment.

## 7. Transactional Outbox

Bagian ini menetapkan kontrak target Outbox lintas domain. `OutboxMessage` dan Notification persistence tersedia pada schema `main`; pada API source `main` yang diperiksa, worker yang ditemukan adalah worker pengiriman email Identity (`identity-email-delivery.worker.ts`). Worker generik untuk seluruh event Booking/Payment/Finance/Media, endpoint Admin list/replay Outbox, serta Notification Admin workflow tidak boleh dianggap tersedia hanya dari kontrak schema atau worker Identity.

Setiap transaksi sumber yang membutuhkan side effect pasca-commit memasukkan OutboxMessage dalam transaksi database yang sama dengan mutasi sumber.

- `deduplication_key` unik mencegah pembuatan event ganda untuk operasi logis yang sama.
- `event_type` + `event_version` menentukan kontrak consumer; payload bersifat immutable dan versioned.
- `aggregate_type/id` mengidentifikasi aggregate sumber. Payload sebaiknya berisi referensi stabil dan metadata minimum yang dibutuhkan consumer, bukan salinan PII peserta lengkap, NIK, bukti pembayaran, secret, atau dokumen restricted.
- Worker mengklaim row PENDING/RETRY_WAIT menggunakan lease, mengubah status menjadi PROCESSING, lalu mengakui penyelesaian downstream sebagai PROCESSED.
- Lease expiry memungkinkan worker lain mengambil ulang row PROCESSING; idempotensi consumer/provider wajib karena delivery bersifat at-least-once.
- Kegagalan sementara mengubah status menjadi RETRY_WAIT dengan backoff/available_at. Kegagalan permanen atau habis percobaan mengubah status menjadi DEAD_LETTER.
- Replay DEAD_LETTER adalah operasi Admin eksplisit yang diaudit untuk mengubahnya ke RETRY_WAIT; identitas event, payload, dan deduplication_key tetap sama.
- Identitas/payload Outbox tidak boleh diperbarui; hanya status, attempt_count, metadata retry/lease, last_error, dan completion timestamp yang dapat berubah. Row Outbox tidak boleh dihapus.
- Rollback transaksi sumber juga harus me-rollback row Outbox. Panggilan eksternal tidak boleh berjalan sebelum commit.

## 8. Pengiriman Notification

- NotificationDelivery adalah status pengiriman per penerima/channel yang diturunkan dari Outbox event.
- NotificationDeliveryAttempt mencatat satu percobaan pengiriman. Identitas attempt immutable; STARTED hanya dapat difinalisasi sekali menjadi SUCCEEDED/FAILED. Row attempt tidak boleh dihapus.
- Nilai penerima dan referensi provider adalah PII/data operasional terbatas. Detail error harus disanitasi; jangan log credential, token, identitas peserta lengkap, atau secret provider.
- Schema/API channel vocabulary adalah EMAIL, WHATSAPP, SMS, IN_APP; vocabulary ini bukan berarti seluruh channel aktif pada V1. Email/in-app menjadi kanal otomatis awal. Koordinasi WhatsApp NUN berlangsung manual; pengiriman WhatsApp/SMS otomatis memerlukan implementasi dan konfigurasi yang disetujui terpisah.
- Pengiriman event duplikat tidak boleh menyebabkan side effect bisnis ganda. Kegagalan Notification tidak membatalkan transaksi Booking/Payment yang sudah commit.

## 9. Invariant locking dan konkurensi

Urutan lock kanonis NUN V1 untuk transaksi Booking/Payment/Refund:
Departure → Booking → BookingCancellationRequest (bila relevan) → PaymentObligation → PaymentTransaction → Refund.

`PaymentSubmission` bukan bagian dari alur Midtrans NUN V1; model/lock tersebut hanya relevan bagi instalasi lain yang secara eksplisit mengaktifkan ekstensi pembayaran manual.

Jalur khusus PaymentException RETURN_FUNDS:
PaymentException → PaymentExceptionReturnPayoutAttempt → MediaAssetUploadIntent → MediaAsset → PaymentExceptionResolution.

Finalisasi payout attempt, claim bukti, resolution RETURN_FUNDS, dan AuditEvent harus atomik. Jalur ini tidak boleh mengambil lock Booking/PaymentObligation kecuali use case aplikasi receipt secara eksplisit memerlukan sumber tersebut; jika beberapa jalur bertemu, satu urutan global terdokumentasi wajib dipatuhi untuk menghindari deadlock.

Jalur khusus konversi Private Trip:
PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation.

Persyaratan tambahan:
- Alokasi kapasitas dan pembaruan counter harus atomik/idempoten.
- Keunikan payment stage ditegakkan melalui unique obligation/stage dan relasi transaction/verification.
- Pemeriksaan Refund payout mengunci sumber pembayaran dan aggregate Refund.
- Pemeriksaan rekonsiliasi mengunci satu canonical source row sebelum memeriksa status/amount/currency: PaymentTransaction, RefundPayout sukses, RefundPayoutException VERIFIED, atau PaymentExceptionResolution RETURN_FUNDS finalized; statement-line tuple diklaim dalam transaksi yang sama.
- Worker Outbox mengklaim pekerjaan melalui row lock/lease dengan SKIP LOCKED atau mekanisme aman yang setara.
- Tidak ada network/provider call di dalam transaksi database; simpan intent/outbox, commit, lalu panggil provider.

## 10. Persyaratan audit dan akses

Audit minimal mencakup:
- Pembuatan/pembatalan Expense dan akses lampiran.
- Pembuatan/reversal FinanceAdjustment.
- Pembuatan/reversal/ekspor Reconciliation.
- Pembuatan/ekspor laporan Finance dan akses laporan sensitif.
- Persetujuan Refund, hasil payout attempt, payout sukses, dan akses bukti payout.
- Replay Outbox/dead-letter intervention.
- Konfigurasi template/provider Notification dan akses penerima sensitif.

Tabel dan laporan Finance membutuhkan permission Finance di backend. API publik tidak pernah mengekspos Expense, adjustment, reconciliation, Refund, payout proof, atau detail verifikasi pembayaran internal.

## 11. Gerbang implementasi

| Area | Desain | Gerbang implementasi |
|---|---|---|
| Batas sumber Finance | Siap | Domain service dan authorization tests |
| Lifecycle Expense/adjustment | Siap | Void/reversal integration tests |
| Ceiling rekonsiliasi | Siap | Concurrent source-lock tests |
| Refund vs payout | Siap | Payout aggregate dan failed-attempt tests |
| Atomicity/idempotency Outbox | Siap | Rollback, duplicate, lease reclaim, replay tests |
| Notification attempts | Siap | Finalisasi satu kali dan PII-redaction tests |
| Semantik akuntansi formal | Kebijakan NUN/akuntansi menunggu | Tetap di luar laporan V1 sampai didefinisikan |
| Setup provider dan Notification | Konfigurasi deployment menunggu | Pilihan provider, secret, dan limit ditetapkan oleh engineering saat deployment |
| Kebijakan pembatalan/refund peserta | CONFIRMED | H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait; implementasi wajib mengikuti snapshot policy dan ledger alokasi peserta |

## 12. Kesimpulan

Baseline `main` memiliki PaymentException dan RefundPayoutException controller/service runtime, M3A persistence ledger alokasi peserta beserta Refund source join, serta M3C typed-source reconciliation API/service. Empat typed reconciliation sources yang tersedia adalah committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, dan finalized PaymentExceptionResolution RETURN_FUNDS. PaymentExceptionReturnPayoutAttempt mencatat percobaan sebelum exception-return sukses. Keputusan unpaid share peserta CANCELLED sebelum H-3 telah CLOSED oleh Owner: unpaid remainder dikeluarkan dari collectibleBalance dan tidak dialihkan ke peserta lain. Ini subset kemampuan, bukan bukti Booking/checkout, provider Midtrans, refund orchestration, Finance dashboard, atau Outbox general runtime telah tersedia.

Finance outstanding adalah ukuran collectible, bukan gross cash-coverage gap: SUM `remainingAmount` peserta ACTIVE. Gross `PaymentObligation.amount_due` dan gross payment gap tetap ditampilkan terpisah dari collectible receivable. Setelah keputusan CANCELLED diterapkan, jangan menagih unpaid remainder peserta CANCELLED dan jangan mengubah gross obligation atau transaksi provider historis.

### Audit lanjutan — canonical cash-out untuk PaymentException RETURN_FUNDS

- `PaymentExceptionResolution` RETURN_FUNDS sudah menyimpan resolved_amount, payout_reference, proof, reason, dan actor, tetapi kontrak Finance sebelumnya mengecualikannya dari sumber rekonsiliasi dan recognized refund outflow karena bukan RefundPayout.
- Menganggapnya sekadar queue disposition membuat uang yang benar-benar dikembalikan dari receipt exception tidak muncul sebagai cash-out yang dapat direkonsiliasi. Sebaliknya, menghitungnya sebagai outflow sebelum transfer sukses akan salah mengakui kas.
- Target: RETURN_FUNDS resolution hanya dibuat/finalized setelah transfer berhasil dan menjadi canonical cash-out fact dengan timestamp, currency, amount, reference, proof, dan actor. Percobaan transfer sebelum sukses dicatat terpisah sebagai append-only `PaymentExceptionReturnPayoutAttempt`; PENDING/UNKNOWN/FAILED attempt bukan cash-out. Admin dapat menandai PENDING menjadi UNKNOWN dengan fresh step-up, reason, dan Idempotency-Key; retry ditahan sampai hasil eksternal diverifikasi. Endpoint SUCCEEDED hanya menerima uploadIntentId; server mengklaim intent REFUND_PROOF CLEAN/RESTRICTED yang terikat pada attempt yang sama secara atomik bersama resolution dan AuditEvent. Satu resolution RETURN_FUNDS hanya boleh memiliki satu successful completion.
- `ReconciliationRecord` menambah typed source `PAYMENT_EXCEPTION_RETURN` yang menunjuk tepat satu PaymentExceptionResolution RETURN_FUNDS. Source harus sukses, amount/currency match, statement-line tuple unik, cumulative reconciliation tidak melebihi amount, dan source lock/statement claim atomik. Reconciliation tetap bukan cash fact.
- Finance menampilkan refund outflow dari RefundPayout sukses, exceptional refund cash-out dari RefundPayoutException VERIFIED, dan exception-return outflow dari PaymentExceptionResolution RETURN_FUNDS sebagai sub-metrik terpisah; total cash-out boleh menjumlahkan ketiganya dalam currency yang sama. Jangan hitung PaymentException.received_amount atau payout attempt sebagai cash-out.
- Ini keputusan engineering, bukan keputusan bisnis NUN. M3B/M3B2 dan M3C kemudian diimplementasikan serta digabung ke `main`; migration, backend runtime, dan integration tests untuk typed reconciliation tersedia melalui PR #136. Sisa bukti provider/deployment dan Finance frontend tetap merupakan gerbang terpisah.


## 9. Cross-audit addendum — immutable reversal dan import provenance (11 Desember 2026)

- Reconciliation reversal harus memiliki persistence terpisah (`ReconciliationReversal`), endpoint Admin dan permission `finance.reconciliation.reverse`; tidak boleh UPDATE/DELETE match original. V1 hanya full reversal satu kali, amount sama dengan original, reason/evidence/idempotency/AuditEvent wajib.
- Reversal mengurangi net source ceiling, tetapi tidak melepaskan unique statement-line tuple. Rematch membutuhkan statement-line identity baru. Create dan reversal menggunakan source lock yang sama; reversal mengunci original match setelah source.
- SYSTEM_IMPORT bukan endpoint Admin. Setiap row memerlukan workload identity, batch reference, row reference, canonical payload hash, dan idempotency record. Import menjalankan eligibility, locking, uniqueness, currency, ceiling, dan audit yang sama.
- **Status pada 11 Desember 2026:** API, Transaction Specification, DDL, Data Dictionary, Authorization Matrix, Use Case Catalog, Data Traceability, Integration Contracts, dan acceptance tests telah diselaraskan sebagai target desain. M3C kemudian diimplementasikan dan digabung melalui PR #136; lihat §14 untuk bukti implementasi dan pengujian.


## 10. Cross-audit addendum — Finance export authorization dan worker lifecycle (11 Desember 2026)

- Pemeriksaan menemukan bahwa desain export sebelumnya menyebut requester/resource scope, status/expiry, dan short-lived URL tetapi belum menentukan requester-only V1, tenant/resource scope snapshot, worker lease/fencing, consistent data snapshot, URL TTL versus remaining job lifetime, serta cleanup partial/orphan artifact. Semantik worker race dan expiry/download race belum dapat diuji secara tegas.
- Kontrak diperketat: V1 status/download requester-only; permission dan resource scope diperiksa ulang pada setiap request; tenant/resource/filter/metric snapshots immutable; worker menggunakan database-time lease + fencing token; DB lock dilepas sebelum query/storage I/O; hasil hanya dipublish oleh lease owner aktif; data_as_of dan checksum/row count direkam; artifact private/encrypted tanpa URL tersimpan; expiry dan download diserialisasi pada job; TTL URL dibatasi sisa umur job; FAILED/partial/EXPIRED tidak dapat diunduh dan cleanup idempoten/alertable.
- Acceptance ditambah untuk stale worker, snapshot konsisten, requester isolation, expiry race, dan partial artifact cleanup. Authorization matrix menegaskan requester-only serta audit fail-closed. API summary/contract dan schema dictionary/DDL diselaraskan.
- Ini perubahan target desain dokumentasi. Belum ada Prisma/schema migration, runtime worker/storage, atau executable test. Finance tetap OPEN — ENGINEERING; Docs-First global sign-off belum diberikan.

### Finance evidence archive and source-FK preservation cross-audit — 11 December 2026

- RETENTION-MEDIA-003 sebelumnya meminta safe archive/detachment secara umum, tetapi belum mendefinisikan archive metadata, typed mapping seluruh pemakai FK, atau resolusi bukti setelah binary asli dihapus. DDL/Data Dictionary kini menargetkan finance_evidence_archives (private encrypted archive, exact object version, SHA-256, byte length, MIME, key reference, verification timestamps) dan finance_evidence_archive_sources dengan typed FK ke RefundPayout, RefundPayoutException, PaymentExceptionResolution, dan Expense.
- Semua Finance source FK tetap menunjuk MediaAsset row yang dipertahankan sebagai metadata tombstone. Archive lookup memakai MediaAsset ID; source FK tidak pernah dikosongkan. Hanya binary original dapat dihapus setelah archive VERIFIED dan mapping source FK lengkap; fakta Finance/ledger/reconciliation tidak berubah.
- Legal Hold dan worker memakai lock order RetentionSubject → LegalHoldSubject → LegalHoldCase; recheck setelah external I/O dan sebelum tiap target. Hold aktif/ambigu/legacy mapping unresolved mempertahankan source + archive dan menahan detachment/deletion. Tidak ada external I/O saat DB lock dipegang.
- RETENTION-MEDIA-003 diperluas dan RETENTION-MEDIA-004 ditambahkan untuk archive integrity, complete typed source mapping, hold race, serta restore reconciliation. Eligibility policy dan trusted lifecycle event tetap belum disetujui; duration/legal basis menunggu NUN/legal owner.
- Specification-only. Tidak ada Prisma, migration SQL, runtime archive adapter/worker, object storage, database, frontend, atau executable test. Audit inventory tidak dinaikkan; Docs-First global sign-off belum diberikan.


### Finance archive-backed proof access and restore cross-audit — 11 December 2026

- Cross-check API v1, Operations/Finance API, Authorization Matrix, Transaction Specification, and testing found that source-specific proof read permissions existed, but archive-backed read resolution was not defined; Expense attachment binary access also did not explicitly require fresh MFA step-up.
- Existing source-specific permissions are retained without a generic archive permission or new endpoint. All four typed source reads (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, Expense) require exact source scope, fresh MFA, purpose/reason, and AuditEvent. The service resolves live pinned object or VERIFIED archive internally; no archive locator, storage key, permanent/public URL is exposed. Missing/mismatched archive fails closed.
- RETENTION-MEDIA-005 added for archive-backed proof authorization and source immutability. RETENTION-MEDIA-004 extended with split-point restore reconciliation for archive metadata/object integrity, typed source map, MediaAsset tombstone, and Legal Hold. Operational Readiness and Readiness Matrix now identify provider-specific backup/versioning/key-recovery/restore drill as deployment gates.
- Specification-only. No runtime resolver, permission middleware, archive adapter, migration, database, object storage, frontend, or executable tests were implemented/executed. Finance source facts/FKs remain immutable. Audit inventory unchanged; Docs-First global sign-off not granted.

### Finance archive schema integrity and association-race cross-audit — 11 December 2026

- Schema review found the initial target UNIQUE(media_asset_id) permitted only one archive generation despite the requirement for separately audited replacement/correction. It is replaced by immutable per-asset archive generations with unique (media_asset_id, archive_generation); prior bytes and VERIFIED metadata are never overwritten.
- The original typed-source CHECK (exactly one nullable source FK) did not prove that the typed source row's own MediaAsset FK matched the archive's MediaAsset. Target design now requires composite identity plus deferred validation against each source row and complete live FK consumer set.
- An unlocked completeness query was race-prone: a concurrent Finance evidence association could appear after the snapshot. All source association writers now serialize on MediaAsset FOR UPDATE; they reject an existing deletion reservation/tombstone. The archive worker takes that row lock without locking source aggregates, snapshots all committed source references, persists complete map + reservation atomically, then releases locks before external I/O. Existing aggregate locks precede MediaAsset for writers, avoiding reverse lock-order deadlocks.
- Added RETENTION-MEDIA-006..007 for generation/source identity and association race. These are schema/runtime acceptance targets only; no trigger, constraint, migration, database, or concurrency test was implemented/executed. Source policy/trusted lifecycle event/legal basis/duration remain unapproved and destructive work remains no-action. Audit inventory unchanged; Docs-First sign-off not granted.


## 14. Status implementasi M3C — PR #136

PR #136 telah di-merge ke `main` melalui squash commit `430fcbf2dd978dcee890fa11dc56c3ac9a8e8729`. CI PR #2648 pada exact HEAD `862d7a61103aaf9a85a0d1e65b9a7bd7581c296d` dan CI main #2654 setelah merge sama-sama SUCCESS.

Cakupan yang telah dibangun:
- Endpoint Admin list, create, dan full reversal dengan permission, step-up, CSRF, request audit context, dan idempotency.
- Typed source/FK pair untuk PaymentTransaction, RefundPayout, RefundPayoutException VERIFIED, serta PaymentExceptionResolution RETURN_FUNDS setelah payout attempt SUCCEEDED.
- Filter list berdasarkan source type/ID, provider, settlement account, rentang tanggal, limit, dan offset; referensi rekening/statement ditampilkan secara masked. Status record yang tersimpan ditampilkan sebagai MATCHED atau REVERSED.
- Source row locking, statement-line uniqueness, cumulative source ceiling, full reversal, dan append-only guard pada PostgreSQL.
- Import JSON ternormalisasi melalui command internal dengan login PostgreSQL `finance_reconciliation_importer`, provenance workload/batch/row/hash, idempotency per row, dan AuditEvent SYSTEM_WORKER. Importer tidak diekspos sebagai endpoint HTTP.
- Runbook provisioning role importer dan environment command tersedia di `docs/operations/finance-reconciliation-importer.md`.

Pengujian mencakup empat typed source, penolakan RefundPayoutException PENDING_REVIEW, source ceiling setelah reversal, replay/conflict idempotency Admin, dua sesi PostgreSQL yang bersaing atas satu source, serta integrasi command importer untuk import/replay/conflict dan AuditEvent.

Batas yang tetap terpisah:
- M3D Finance export/report archive bukan bagian M3C.
- Parser statement spesifik bank/provider belum dipilih; command menerima format JSON ternormalisasi.
- Provisioning credential/role importer pada setiap deployment tetap mengikuti runbook; CI membuktikan role boundary dengan role sementara.
- Finance frontend/dashboard dan production deployment bukan bagian backend M3C.
