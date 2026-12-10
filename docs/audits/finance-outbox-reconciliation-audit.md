# Audit Finance, Batas Payment, Rekonsiliasi, dan Transactional Outbox

> Status: audit teknis V1, diselaraskan 10 Desember 2026. Finance tetap menjadi modul internal di Admin Dashboard. Definisi akuntansi formal berada di luar V1. Kebijakan refund peserta mengikuti Tigadewa dan telah ditetapkan Owner; atribusi paid-share peserta berasal dari ledger alokasi internal atas transaksi provider agregat.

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
- Membuat/mengelola Expense dan melampirkan evidence privat.
- Membuat FinanceAdjustment append-only dengan alasan dan aktor.
- Membuat ReconciliationRecord append-only terhadap PaymentTransaction yang diakui.
- Membuat laporan menggunakan ukuran yang diberi nama dan definisi eksplisit.

Finance tidak boleh:
- Mengonfirmasi/mengakhiri/membatalkan Booking.
- Memverifikasi PaymentSubmission atau membuat PaymentTransaction.
- Mengubah nominal PaymentObligation, payment stage, atau PaymentTransaction yang telah diakui.
- Menyetujui refund atau menandai refund PAID hanya karena Finance mencatat expense/adjustment.
- Menulis ulang snapshot sumber atau keputusan pembatalan operator/peserta.

RBAC Finance bersifat independen. Akses CMS tidak memberi akses Finance; Finance read tidak memberi hak verifikasi Payment atau mutasi Booking.

## 3. Fakta uang dan semantik laporan

Laporan harus memisahkan ukuran berikut:

1. Nilai komersial Booking (grand_total/snapshot harga immutable).
2. Kas yang diterima dan diakui (jumlah PaymentTransaction immutable); ledger alokasi peserta harus direkonsiliasi persis terhadap transaksi sumber.
3. Collectible outstanding (jumlah remainingAmount peserta ACTIVE); gross payment gap (amount_due dikurangi pembayaran yang diakui) dilaporkan terpisah dan bukan otomatis tagihan setelah forfeiture.
4. Refund yang diminta.
5. Refund yang disetujui.
6. Uang keluar aktual yang berhasil (jumlah row RefundPayout).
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

- ReconciliationRecord terhubung ke satu PaymentTransaction yang diakui dan mencatat nominal, waktu, aktor, serta catatan referensi opsional.
- Rekonsiliasi adalah bukti bahwa fakta pembayaran yang diterima cocok dengan statement bank/provider eksternal; rekonsiliasi tidak membuat PaymentTransaction atau mengubah status Booking.
- Akumulasi nominal rekonsiliasi tidak boleh melebihi nominal PaymentTransaction sumber.
- Rekonsiliasi bersamaan mengunci PaymentTransaction sumber (dengan urutan lock stabil) sebelum memeriksa sisa nominal dan memasukkan record immutable baru.
- Koreksi menggunakan record reconciliation/reversal baru dengan alasan; histori rekonsiliasi tidak ditimpa.
- Workflow status/variance rekonsiliasi dan format impor bank statement merupakan keputusan desain engineering berdasarkan sumber data/provider yang benar-benar digunakan; jangan menjadikannya pertanyaan desain kepada NUN.

## 6. Refund dibanding payout aktual

- `Refund.status` mewakili lifecycle permintaan/keputusan/pemrosesan.
- RefundPayout mewakili transfer uang keluar yang benar-benar berhasil. Record membutuhkan amount, currency, payout reference, proof media, paid_at, dan konteks actor/system.
- RefundPayoutAttempt mewakili percobaan transfer. Attempt FAILED tidak pernah dihitung sebagai uang keluar; retry menggunakan attempt_number baru.
- Satu attempt hanya dapat difinalisasi sekali dari PENDING menjadi SUCCEEDED/FAILED. Attempt sukses harus terhubung ke satu RefundPayout; attempt gagal harus memiliki detail kegagalan.
- Refund.status PAID hanya diizinkan setelah tepat satu RefundPayout sukses dengan amount sama persis dengan approved_amount serta bukti/reference payout tersedia; target schema menegakkan UNIQUE (refund_id).
- Pemeriksaan refund ceiling mengunci sumber pembayaran kanonis dan aggregate refund sebelum payout diterima; total approved/processing/paid tidak boleh melebihi sumber pembayaran yang berlaku.
- Partial payout terhadap approved_amount dan multiple successful payout untuk satu Refund tidak diaktifkan pada baseline V1. Nilai Refund tetap boleh parsial terhadap paid-share peserta sesuai policy snapshot; payout tunggal harus sama persis dengan approved_amount. UNIQUE (refund_id) adalah target schema; main saat ini belum memiliki constraint tersebut dan memerlukan migration additive. Percobaan gagal tetap dicatat pada RefundPayoutAttempt.
- Kelayakan, nominal, dan timeline refund untuk pembatalan oleh peserta adalah kebijakan NUN. Pembatalan oleh operator sudah ditetapkan terpisah: refund 100% dari uang yang diterima ATAU reschedule tanpa biaya tambahan.

## 7. Transactional Outbox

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

Urutan lock kanonis tetap:
Departure → Booking → BookingCancellationRequest (bila relevan) → PaymentObligation → PaymentSubmission → PaymentTransaction → Refund.

Jalur khusus konversi Private Trip:
PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation.

Persyaratan tambahan:
- Alokasi kapasitas dan pembaruan counter harus atomik/idempoten.
- Keunikan payment stage ditegakkan melalui unique obligation/stage dan relasi transaction/verification.
- Pemeriksaan Refund payout mengunci sumber pembayaran dan aggregate Refund.
- Pemeriksaan rekonsiliasi mengunci PaymentTransaction sumber.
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

Schema/migration pada main menyediakan fondasi ledger, Outbox, dan Notification, tetapi belum cukup untuk menyatakan kontrak Payment/Finance siap diimplementasikan. Audit silang menemukan blocker PAY-EXCEPTION-001 (persistence dana diterima yang belum dapat diakui sebagai PaymentTransaction), API-ACCESS-001 (akses Booker pasca-checkout), dan API-ACCESS-002 (akses Request/Offer Private Trip). Ketiganya harus ditutup pada dokumentasi Domain/Database/API/Application/Security/Testing sebelum runtime bisnis dimulai. Setelah gerbang Docs-First ditutup, pekerjaan implementasi juga memerlukan integration/concurrency test, konfigurasi provider, dan definisi laporan Finance yang eksplisit.

### Reconciliation note — collectible outstanding after participant forfeiture

Finance outstanding is a collectible measure, not a gross cash-coverage gap. Calculate it as the sum of `remainingAmount` for ACTIVE BookingParticipants. Do not calculate it as gross `PaymentObligation.amount_due - recognized PaymentTransactions` after a participant becomes FORFEITED or CANCELLED. Keep gross payment gap and collectible receivable as separately labelled measures. For a participant CANCELLED before H-3 with unpaid remainingAmount, the collection treatment is pending NUN confirmation and must not be inferred.
