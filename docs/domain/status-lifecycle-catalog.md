# Katalog Status dan Lifecycle Domain V1

> **SG-003/SG-004 amendment notice:** DeparturePreparation, DeparturePreparationChecklistRecord, DepartureCrewAssignment lifecycle states, and the SG-004 CrewRole lifecycle below are historical proposals superseded for V1. No PRE_TRIP readiness state machine or planned crew assignment state machine is required. See [controlled amendment](../implementation/sg-003-sg-004-operational-simplification-amendment.md).


> Status: baseline teknis final untuk CHECK allowlist dan state machine V1, 5 Desember 2026. Status tidak menetapkan kebijakan komersial NUN yang masih terbuka. Kondisi yang bergantung pada kebijakan tersebut ditandai eksplisit.

## 1. Prinsip

1. Setiap status hanya menyatakan lifecycle aggregate-nya sendiri. Booking, PaymentObligation, PaymentSubmission, PaymentTransaction, Refund, Departure, dan TripExecution tidak digabung.
2. Kondisi yang dapat dihitung dari data (OVERDUE, FULL/capacity exhausted, booking window open/closed, expired deadline) diturunkan dari fakta sumber, bukan disimpan sebagai status tambahan.
3. PaymentTransaction adalah fakta uang yang diakui; tidak memiliki status VOID/IGNORED. Koreksi memakai reversal/adjustment yang diaudit.
4. Status terminal tidak kembali ke state aktif. Koreksi dilakukan sebagai event/revisi baru.
5. CHECK membatasi nilai yang disimpan; application state machine membatasi transisi, aktor, permission, waktu, dan invariant aggregate.
6. Status worker hanya mencerminkan state yang benar-benar digunakan worker.
7. Allowlist teknis tidak menetapkan hak refund, nominal refund, DP confirmation policy, pelepasan kapasitas, atau konsekuensi force majeure peserta.

## 2. Lifecycle aggregate

### 2.1 Users
Allowlist: INVITED, ACTIVE, SUSPENDED, DISABLED.
- INVITED → ACTIVE setelah aktivasi akun dan verifikasi yang diwajibkan.
- ACTIVE → SUSPENDED atau DISABLED.
- SUSPENDED → ACTIVE atau DISABLED.
- DISABLED terminal. Login hanya untuk ACTIVE.
- Account lockout sementara dan MFA step-up adalah kontrol auth/session, bukan status user.

### 2.2 Booking
Allowlist: PENDING_PAYMENT, CONFIRMED, CANCELLED, EXPIRED, COMPLETED.
- PENDING_PAYMENT → CONFIRMED ketika payment confirmation rule yang berlaku terpenuhi.
- PENDING_PAYMENT → EXPIRED ketika hold/deadline yang ditetapkan habis dan expiry transaction berhasil.
- PENDING_PAYMENT atau CONFIRMED → CANCELLED hanya melalui cancellation/operator-cancellation workflow yang sah.
- CONFIRMED → COMPLETED setelah TripExecution ditutup secara normal.
- CANCELLED, EXPIRED, COMPLETED terminal.
- Booking menjadi CONFIRMED setelah tahap pembayaran terpilih berhasil diverifikasi: DP sesuai nominal yang dipilih (minimal 50%, kurang dari 100%) atau FULL 100%. Sistem memiliki transisi; Payment memanggil Booking confirmation use case dan Operations attendance registration berjalan atomik.

### 2.3 PaymentObligation
Allowlist: UNPAID, PARTIALLY_PAID, PAID.
- UNPAID → PARTIALLY_PAID setelah DEPOSIT Transaction diakui.
- UNPAID → PAID setelah FULL Transaction diakui.
- PARTIALLY_PAID → PAID setelah BALANCE Transaction diakui.
- PAID terminal.
- OVERDUE diturunkan ketika deadline terlewati dan saldo masih ada. Tidak ada CANCELLED/REFUNDED state; cancellation dan refund lifecycle terpisah.
- Status harus direkonsiliasi dari PaymentTransactions dalam transaksi yang sama.

### 2.4 PaymentInstruction
Allowlist: ACTIVE, SUPERSEDED, REVOKED.
- ACTIVE → SUPERSEDED saat instruksi baru menggantikan instruksi lama untuk obligation/stage yang sama.
- ACTIVE → REVOKED oleh Admin berwenang.
- Masa berlaku habis diturunkan dari valid_until; bukan status tersimpan.
- Instruksi aktif harus sesuai payment plan dan stage.

### 2.5 PaymentSubmission
Allowlist: PENDING_VERIFICATION, ACCEPTED, REJECTED, WITHDRAWN.
- PENDING_VERIFICATION → ACCEPTED atau REJECTED oleh verifier berwenang; dapat → WITHDRAWN oleh pengirim sebelum keputusan.
- ACCEPTED atomik dengan PaymentVerification ACCEPTED dan pembuatan PaymentTransaction.
- REJECTED dapat diikuti submission baru untuk stage yang sama. ACCEPTED tidak dapat diulang untuk stage yang sama.
- REJECTED, WITHDRAWN, ACCEPTED terminal untuk submission tersebut.

### 2.6 PaymentVerification
Decision allowlist: ACCEPTED, REJECTED. Satu submission maksimal satu keputusan final; actor, timestamp, reason, dan verified amount (bila diterima) wajib konsisten. Koreksi keputusan memerlukan proses kompensasi/audit, bukan overwrite.

### 2.7 PaymentTransaction
Tidak memiliki status. Baris dibuat hanya untuk uang yang telah diakui. FULL eksklusif dari DEPOSIT/BALANCE; DEPOSIT_AND_BALANCE mengakui satu DP minimal 50% (kurang dari 100%) dan satu balance sebesar seluruh sisa kewajiban. Semua Open Trip dan Private Trip mendukung DP; FULL tetap tersedia. Deadline pelunasan adalah H-3 sebelum keberangkatan. Tidak ada cicilan tahap ketiga.

### 2.8 PrivateTripRequest
Allowlist: SUBMITTED, UNDER_REVIEW, OFFERED, CONVERTED, CANCELLED, CLOSED.
- SUBMITTED → UNDER_REVIEW atau CLOSED.
- UNDER_REVIEW → OFFERED, CANCELLED, atau CLOSED.
- OFFERED → CONVERTED, CANCELLED, atau CLOSED.
- CONVERTED, CANCELLED, CLOSED terminal.
- OFFERED berarti ada offer yang dikirim; status request tidak menggantikan status tiap Offer revision.

### 2.9 PrivateTripOffer
Allowlist: DRAFT, SENT, ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, WITHDRAWN.
- DRAFT → SENT atau WITHDRAWN.
- SENT → ACCEPTED, DECLINED, EXPIRED, atau SUPERSEDED.
- ACCEPTED hanya jika konversi Departure + Booking + PaymentObligation + capacity allocation berhasil atomik.
- ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, WITHDRAWN terminal untuk revision itu.
- Perubahan material setelah SENT membuat revision baru; revision terkirim tidak diedit.
- Maksimal satu ACCEPTED Offer per Request.

### 2.10 Departure
Allowlist: DRAFT, PUBLISHED, CANCELLED, ABORTED, COMPLETED.
- DRAFT → PUBLISHED atau CANCELLED.
- PUBLISHED → CANCELLED sebelum trip dimulai; PUBLISHED → ABORTED jika operasi yang sudah dimulai dihentikan sebelum selesai; PUBLISHED → COMPLETED setelah TripExecution selesai.
- CANCELLED, ABORTED, COMPLETED terminal.
- FULL/capacity exhausted dan booking window open/closed diturunkan dari capacity dan timestamp, bukan status.
- IN_PROGRESS dimiliki TripExecution, bukan Departure.
- Private Trip accepted offer membuat Departure yang terhubung dan berisi snapshot jadwal/Meeting Point/itinerary.

### 2.11 DepartureCancellationEvent dan DepartureCancellationResolution
- Event allowlist: OPEN, RESOLVED, CLOSED. OPEN saat proses operator cancellation dibuat; RESOLVED setelah setiap Booking terdampak memiliki pilihan/resolution; CLOSED setelah semua resolution selesai.
- Resolution allowlist: PENDING, PROCESSING, COMPLETED, CANCELLED.
- customer_choice: FULL_REFUND atau RESCHEDULE.
- FULL_REFUND: PENDING → PROCESSING → COMPLETED setelah Refund payout 100% yang disetujui berhasil.
- RESCHEDULE: PENDING → PROCESSING → COMPLETED setelah Booking dipindahkan ke target Departure tanpa biaya tambahan.
- Ini hanya operator cancellation policy yang sudah disepakati. Tidak menetapkan kebijakan participant-side cancellation.

### 2.12 BookingParticipant
Allowlist: ACTIVE saja untuk V1. Satu row adalah satu peserta/slot identitas yang terpisah. Status Booking mengatur apakah pemesanan aktif; status participant tidak dipakai untuk mengimplementasikan kebijakan pembatalan peserta yang belum diputuskan. Data readiness divalidasi berdasarkan field wajib saat submit/confirm.

### 2.13 BookingCancellationRequest
Allowlist: SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, WITHDRAWN.
- SUBMITTED → UNDER_REVIEW, APPROVED, REJECTED, atau WITHDRAWN.
- UNDER_REVIEW → APPROVED atau REJECTED.
- APPROVED, REJECTED, WITHDRAWN terminal.
- Approval tidak otomatis menentukan payout, refund amount, atau capacity release; keputusan tersebut tetap workflow terpisah.

### 2.14 Refund
Allowlist: REQUESTED, APPROVED, REJECTED, PROCESSING, PAID, CANCELLED.
- REQUESTED → APPROVED atau REJECTED.
- APPROVED → PROCESSING atau CANCELLED.
- PROCESSING → PAID atau CANCELLED.
- PAID, REJECTED, CANCELLED terminal.
- PAID hanya ketika aggregate payout sukses memenuhi approved_amount dan bukti/reference payout tersimpan.
- Failed payout attempt tidak mengubah Refund dari PROCESSING.
- PARTIALLY_PAID tidak diaktifkan V1 sampai NUN menyetujui partial payout. Refund eligibility/amount participant-side tetap kebijakan NUN.

### 2.15 RefundPayoutAttempt
Allowlist: PENDING, SUCCEEDED, FAILED.
- PENDING → SUCCEEDED dengan payout_id yang menunjuk payout aktual, atau FAILED dengan failure detail.
- Retry membuat attempt_number baru; attempt gagal tidak menjadi uang keluar.
- RefundPayout menyimpan hanya payout sukses, bukan status attempt.

### 2.16 TripExecution
Allowlist: IN_PROGRESS, COMPLETED, ABORTED.
- Dibuat saat Departure benar-benar dimulai; satu TripExecution per Departure.
- IN_PROGRESS → COMPLETED atau ABORTED.
- COMPLETED dan ABORTED terminal. Penutupan membuat Departure History snapshot.
- Checklist dan crew execution tidak mengubah Booking/payment status secara langsung.

### 2.17 ChecklistRecord
Allowlist: PENDING, COMPLETED, SKIPPED.
- PENDING → COMPLETED atau SKIPPED.
- SKIPPED wajib memiliki alasan pada notes; records yang sudah terminal tidak diubah.
- Checklist item/template snapshot tetap menjaga makna historis.

### 2.18 CrewProfile
Allowlist: ACTIVE, INACTIVE, ARCHIVED.
- ACTIVE dapat ditugaskan.
- ACTIVE → INACTIVE/ARCHIVED; INACTIVE → ACTIVE/ARCHIVED.
- ARCHIVED terminal untuk penugasan baru; assignment/history lama tetap tersimpan.

### 2.19 DepartureParticipantAttendance — SG-002 proposed
Operational row is created only when Booking becomes CONFIRMED; checkout PENDING_PAYMENT creates no attendance row. Registration, presence, and actual departure are separate axes:
- registrationStatus: ACTIVE, CANCELLED, RESCHEDULED. ACTIVE may transition to CANCELLED or RESCHEDULED; terminal registration states remain in history but leave active manifest.
- attendanceStatus: PENDING, PRESENT, ABSENT. PENDING → PRESENT/ABSENT; corrections require separate permission, reason, expectedVersion, and audit.
- departureStatus: PENDING, DEPARTED, NOT_DEPARTED. PENDING → DEPARTED/NOT_DEPARTED; ABSENT atomically sets NOT_DEPARTED; DEPARTED requires PRESENT.
- Valid combinations: PENDING/PENDING; PRESENT/PENDING; PRESENT/DEPARTED; PRESENT/NOT_DEPARTED; ABSENT/NOT_DEPARTED. CANCELLED/RESCHEDULED registration is excluded from active manifest.
- Before history finalization, every ACTIVE row must have terminal attendance/departure decisions. Finalized rows are immutable; post-finalization correction creates a new history revision.

### 2.20 DeparturePreparation — SG-003 proposed
Allowlist: DRAFT, READY, CANCELLED.
- Created once per Departure; captures immutable snapshots of selected active PRE_TRIP template/items. Template edits/deactivation never mutate existing snapshots.
- DRAFT → READY only when all required items are COMPLETED; optional items may remain PENDING or be SKIPPED with a reason. Required items cannot be SKIPPED.
- READY may reopen to DRAFT only with permission, non-empty reason, expectedVersion, and audit, and only before TripExecution exists.
- Departure cancellation makes preparation CANCELLED. If NUN approves the mandatory-preparation policy, TripExecution start requires READY; an empty applicable checklist still requires an explicit no-checklist acknowledgement/reason. Until approval, mandatory readiness is a recommendation, not an active business rule.
- Once TripExecution exists (including ABORTED), preparation/checklist snapshots are read-only.

### 2.21 DeparturePreparationChecklistRecord — SG-003 proposed
Allowlist: PENDING, COMPLETED, SKIPPED.
- PENDING → COMPLETED or SKIPPED; SKIPPED is allowed only for optional items and requires non-empty notes as the skip reason.
- Required item must be COMPLETED before preparation READY. Existing snapshots are not rewritten by template changes.

### 2.22 DepartureCrewAssignment — SG-004 proposed
Allowlist: PLANNED, CONFIRMED, WITHDRAWN, CANCELLED, SUPERSEDED, ACTUALIZED.
- PLANNED → CONFIRMED, WITHDRAWN, CANCELLED, SUPERSEDED.
- CONFIRMED → WITHDRAWN, CANCELLED, SUPERSEDED, ACTUALIZED.
- TripExecution start rejects while any PLANNED row remains; Admin must confirm or transition each unresolved row to a reasoned terminal state before start.
- ACTUALIZED records the immutable handoff to an actual CrewAssignment; do not reuse or re-actualize it.
- Only PLANNED/CONFIRMED reserve crew availability; terminal/superseded rows remain for audit. No hard delete.

### 2.23 CrewAssignment — SG-004 proposed actual assignment state
Allowlist: ACTIVE, REMOVED.
- Created only as an atomic TripExecution-start snapshot of CONFIRMED planned assignment or as an explicitly audited ad-hoc addition while execution is IN_PROGRESS; ad-hoc source-null rows require non-empty notes as reason.
- ACTIVE → REMOVED only while TripExecution is IN_PROGRESS, with actor/time/reason and audit. COMPLETED/ABORTED execution freezes actual assignment rows.
- Actualized source planned assignment, Departure, CrewProfile, and role must match. Removal is soft state; no hard delete.

### 2.24 CrewRole — SG-004 proposed
`is_active=true/false`; only active role codes may be used for new planned/actual assignments. Role code is immutable; deactivate old code and create a new code for a renamed business role. Historical assignments keep the original code/display-name snapshot.

### 2.25 CMS owners and revisions
Owner status (Pages, TravelProducts, SiteConfiguration): DRAFT, PUBLISHED, UNPUBLISHED.
- DRAFT wajib memiliki current_draft_revision_id.
- PUBLISHED/UNPUBLISHED wajib memiliki published_revision_id.
- Edit published content membuat DRAFT revision baru sementara published pointer tetap.
- PUBLISH atomik memindahkan published pointer dan menjaga revision lama sebagai SUPERSEDED.
- UNPUBLISHED menyembunyikan konten tanpa menghapus published revision.
Revision status: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED. Satu DRAFT per owner. Published revision dan revision-media immutable.
Articles (non-public V1) dan GalleryAlbum: DRAFT, PUBLISHED, UNPUBLISHED. Articles tidak boleh di-route publik sampai revision lifecycle disetujui.

### 2.25 Destination and ExperienceCategory
Allowlist: ACTIVE, INACTIVE, ARCHIVED.
- ACTIVE dapat dipilih untuk katalog baru dan tampil sesuai publikasi produk.
- INACTIVE tidak tersedia untuk relasi baru tetapi referensi historis dipertahankan.
- ARCHIVED terminal untuk pemakaian baru; tidak menghapus snapshot lama.

### 2.26 MediaAsset
- visibility: PUBLIC, PRIVATE, RESTRICTED.
- scan_status: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED.
- PENDING_SCAN → CLEAN atau REJECTED.
- CLEAN → QUARANTINED bila terdeteksi risiko setelah scan.
- QUARANTINED → PENDING_SCAN untuk re-scan; dapat → REJECTED.
- REJECTED terminal.
- Public delivery mensyaratkan CLEAN + PUBLIC; perubahan visibility tidak melewati scan.

### 2.27 User MFA
mfa_credentials.type: TOTP untuk V1. Credential aktif hanya setelah verified_at terisi dan revoked_at NULL. Recovery code hashed, single-use. MFA step-up policy ditegakkan oleh authorization service; credential state bukan user status.

### 2.28 Finance
- Expense: RECORDED, VOIDED. VOIDED wajib disertai reason dan AuditEvent; sumber Booking/Payment tidak ditulis ulang.
- RefundPolicy: DRAFT, ACTIVE, RETIRED. Satu versi aktif per code sesuai effective period.
- FinanceAdjustment append-only tanpa status; koreksi melalui adjustment baru.
- ReconciliationRecord append-only; jumlah kumulatif tidak melebihi PaymentTransaction sumber.

### 2.29 Outbox and notifications
- OutboxMessage: PENDING, PROCESSING, RETRY_WAIT, PROCESSED, DEAD_LETTER.
  - PENDING/RETRY_WAIT → PROCESSING saat worker memperoleh lease.
  - PROCESSING → PROCESSED setelah durable downstream acknowledgement.
  - PROCESSING → RETRY_WAIT untuk kegagalan sementara; → DEAD_LETTER untuk kegagalan permanen/attempt limit.
  - DEAD_LETTER → RETRY_WAIT hanya melalui replay Admin yang diaudit; event payload, event identity, dan deduplication_key tidak berubah.
  - Lease expiry mengizinkan reclaim PROCESSING secara idempotent.
- NotificationDelivery: PENDING, PROCESSING, RETRY_WAIT, DELIVERED, FAILED, CANCELLED.
- NotificationDeliveryAttempt: STARTED, SUCCEEDED, FAILED; attempt identity is immutable and the result may be finalized once from STARTED to SUCCEEDED/FAILED.
- Channel allowlist: EMAIL, WHATSAPP, SMS, IN_APP. Provider aktif dipilih terpisah.
- Outbox delivery bersifat at-least-once; deduplication_key dan consumer/provider idempotency mencegah efek ganda.

### 2.30 Legal Hold and retention
- LegalHoldCase: OPEN, CLOSED. OPEN menahan hanya subject yang tertaut; CLOSED melepas hold setelah proses penutupan tercatat.
- DataRetentionPolicy: DRAFT, ACTIVE, RETIRED. ACTIVE wajib memiliki approver, basis, dan retention_days. Durasi tiap kategori tetap menunggu validasi dasar hukum/operasional; tidak ada default universal.
- AuditEvent outcome: SUCCESS, DENIED, FAILED. Audit append-only dan retensinya terpisah.

## 3. Allowlist teknis lain

| Kolom | Allowlist |
|---|---|
| payment_stage | FULL, DEPOSIT, BALANCE |
| payment_plan | FULL, DEPOSIT_AND_BALANCE |
| private_trip_offer_lines.line_category | TRIP_SERVICE, TRANSPORT, LODGING |
| price_packages.code | A, B, C |
| capacity_allocations.status | ACTIVE, RELEASED |
| departures.capacity_unit | PARTICIPANT, GROUP |
| operational_checklists.scope | PRE_TRIP, ON_TRIP, POST_TRIP |
| product_safety_notices.severity | INFO, CAUTION, WARNING, CRITICAL |
| notification_templates.channel / delivery channel | EMAIL, WHATSAPP, SMS, IN_APP |
| audit_events.outcome | SUCCESS, DENIED, FAILED |
| data_retention_policies.retention_action | DELETE, ANONYMIZE, ARCHIVE |

## 4. Policy NUN yang tetap terpisah

Tidak ada status tambahan yang perlu ditambahkan untuk menutupi keputusan bisnis yang belum dibuat. Yang masih memerlukan NUN:
- Eligibility, nominal, dan timeline refund untuk pembatalan oleh peserta.
- Apakah kapasitas dilepas segera atau ditahan setelah participant-side cancellation.
- Durasi retensi per kategori dan dasar hukum/operasionalnya.
- Provider dan konfigurasi kanal notifikasi yang benar-benar dipakai.
- Detail alasan operasional dan format laporan Finance.

## 5. Aturan transisi implementasi

- Gunakan string constants/union types per domain dan validasi request di application layer.
- Conditional UPDATE harus memeriksa status asal dan tepat satu row berubah.
- Lock aggregate root untuk kapasitas, Offer conversion, payment, refund, dan reconciliation.
- Status awal ditulis bersama record/history yang relevan dalam satu transaksi.
- Booking status transition juga membuat BookingStatusHistory.
- Setiap aksi sensitif membuat AuditEvent; audit failure tidak boleh diam-diam diabaikan.
- CHECK SQL berasal dari allowlist dokumen ini. Test harus mencakup seluruh transisi sah, transisi terlarang, state terminal, dan konkurensi.


## 6. Keputusan pembayaran terkonfirmasi dan batas policy

- DP minimal 50%, bukan harus tepat 50%. FULL 100% tetap tersedia.
- Semua Open Trip dan Private Trip mendukung DP.
- Pelunasan harus diterima paling lambat H-3 sebelum keberangkatan.
- Booking confirmation policy telah diputuskan: verified selected DP stage (minimum 50%, below 100%) or verified FULL payment (100%) changes Booking to CONFIRMED. Payment verification invokes the Booking confirmation use case; Operations attendance registration commits in the same transaction.
- Metode yang ditargetkan adalah QRIS, Virtual Account, dan e-Wallet. Provider integration availability adalah engineering/provider dependency.

Lihat [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md).
