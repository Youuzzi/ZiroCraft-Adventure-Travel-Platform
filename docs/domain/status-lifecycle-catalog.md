# Katalog Status dan Lifecycle Domain V1

> Status: Katalog allowlist, state machine, dan transisi V1 telah diaudit penuh terhadap Domain Model, Logical Schema, Data Dictionary, DDL, Transaction Specifications, API contracts, serta batas operasional NUN per 12 Desember 2026. Status target additive dibedakan tegas dari schema yang sudah ada di `main`; audit ini tidak menyatakan runtime/migration sudah tersedia dan bukan Docs-First global sign-off.

## 1. Prinsip

1. Setiap status hanya menyatakan lifecycle aggregate-nya sendiri. Booking, PaymentObligation, PaymentSubmission (ekstensi generic manual-payment saja), PaymentTransaction, Refund, Departure, dan TripExecution tidak digabung.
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
- Invitation acceptance adalah satu-satunya transisi INVITED→ACTIVE; aktivasi mengonsumsi invitation token sekali pakai dan menetapkan password baru.
- ACTIVE→SUSPENDED/DISABLED mencabut seluruh session, termasuk MFA_PENDING, dalam transaksi yang sama dengan perubahan status dan AuditEvent.
- SUSPENDED→ACTIVE tidak memulihkan session/cookie/challenge lama; pengguna harus login ulang. DISABLED tidak memiliki jalur reaktivasi V1.
- Account lockout sementara dan MFA step-up adalah kontrol auth/session, bukan status user.

#### 2.1.1 UserInvitation dan PasswordResetToken

- UserInvitation: PENDING (token outstanding), CONSUMED, REVOKED, EXPIRED (derived saat expires_at terlewati; tidak perlu job untuk menegakkan expiry). Token consumed/revoked tidak dapat kembali ke PENDING.
- PasswordResetToken: PENDING (token outstanding untuk User ACTIVE + email verified), CONSUMED, REVOKED, EXPIRED (derived dari expires_at). Maksimal satu token outstanding per User; penerbitan baru me-revoke token sebelumnya.
- Token state adalah lifecycle credential sementara, bukan status User. Password reset tidak mengubah status User atau MFA credential; hanya mengganti password, consume token, dan revoke semua session secara atomik.
- Bootstrap completion marker bersifat one-way: NOT_COMPLETED→COMPLETED; tidak ada reset marker atau reopen first-Owner bootstrap melalui API.

### 2.2 Booking
Allowlist: PENDING_PAYMENT, CONFIRMED, CANCELLED, EXPIRED, COMPLETED.
- PENDING_PAYMENT → CONFIRMED ketika payment confirmation rule yang berlaku terpenuhi.
- PENDING_PAYMENT → EXPIRED ketika hold/deadline yang ditetapkan habis dan expiry transaction berhasil.
- PENDING_PAYMENT atau CONFIRMED → CANCELLED hanya melalui cancellation/operator-cancellation workflow yang sah.
- CONFIRMED → COMPLETED setelah TripExecution ditutup secara normal; penutupan mengubah seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure tersebut secara atomik bersama TripExecution dan Departure. Departure History difinalisasi melalui use case Admin terpisah, bukan dibuat otomatis saat execution close.
- CANCELLED, EXPIRED, COMPLETED terminal.
- Booking menjadi CONFIRMED setelah pembayaran awal agregat pada tingkat Booking diverifikasi pada DP 50% atau pembayaran FULL 100%. Payment memanggil Booking confirmation use case; perubahan Booking dan fakta pembayaran disimpan atomik. Peserta confirmed menjadi eligible untuk manifest berdasarkan Booking dan CapacityAllocation.

### 2.3 PaymentObligation
Allowlist: UNPAID, PARTIALLY_PAID, PAID.
- Status dihitung dari total PaymentTransaction yang diakui terhadap satu PaymentObligation agregat per Booking; tidak ada status pembayaran per peserta.
- UNPAID → PARTIALLY_PAID setelah pembayaran DEPOSIT agregat diakui.
- UNPAID → PAID setelah pembayaran FULL diakui.
- PARTIALLY_PAID → PAID setelah pembayaran BALANCE untuk seluruh sisa kewajiban diakui.
- PAID terminal.
- OVERDUE diturunkan ketika deadline terlewati dan saldo masih ada. Tidak ada CANCELLED/REFUNDED state; cancellation dan refund lifecycle terpisah.
- Status harus direkonsiliasi dari PaymentTransactions dalam transaksi yang sama.

### 2.4 PaymentInstruction
Allowlist: ACTIVE, SUPERSEDED, REVOKED.
- ACTIVE → SUPERSEDED saat instruksi baru menggantikan instruksi lama untuk obligation/stage yang sama.
- ACTIVE → REVOKED oleh Admin berwenang.
- Masa berlaku habis diturunkan dari valid_until; bukan status tersimpan.
- Instruksi aktif harus sesuai payment plan dan stage.

### 2.5 PaymentSubmission — generic manual-payment extension only
Allowlist: PENDING_VERIFICATION, ACCEPTED, REJECTED, WITHDRAWN. Aggregate ini hanya digunakan oleh instalasi yang mengaktifkan pembayaran manual dan upload bukti sesuai policy-nya; bukan jalur pembayaran pelanggan NUN V1.
- Pada NUN V1, pembayaran pelanggan diproses melalui Midtrans webhook + Get Status reconciliation. Tidak ada customer payment-proof upload, PaymentSubmission, atau PaymentVerification endpoint.
- Untuk instalasi manual-payment yang mengaktifkan capability ini: PENDING_VERIFICATION → ACCEPTED atau REJECTED oleh verifier berwenang; dapat → WITHDRAWN oleh pengirim sebelum keputusan.
- ACCEPTED atomik dengan PaymentVerification ACCEPTED dan pembuatan PaymentTransaction.
- REJECTED dapat diikuti submission baru untuk stage yang sama. ACCEPTED tidak dapat diulang untuk stage yang sama.
- REJECTED, WITHDRAWN, ACCEPTED terminal untuk submission tersebut.

### 2.6 PaymentVerification — generic manual-payment extension only
Decision allowlist: ACCEPTED, REJECTED. Hanya untuk PaymentSubmission dari capability manual-payment; tidak digunakan pada NUN V1 Midtrans. Satu submission maksimal satu keputusan final; actor, timestamp, reason, dan verified amount (bila diterima) wajib konsisten. Koreksi keputusan memerlukan proses kompensasi/audit, bukan overwrite.

### 2.7 PaymentTransaction
Tidak memiliki status. Baris dibuat hanya untuk uang yang telah diakui. FULL eksklusif dari DEPOSIT/BALANCE; DEPOSIT_AND_BALANCE mengakui satu DP tepat 50% dan satu balance sebesar seluruh sisa kewajiban. Semua Open Trip dan Private Trip mendukung DP; FULL tetap tersedia. Deadline pelunasan adalah H-3 sebelum keberangkatan. Tidak ada cicilan tahap ketiga.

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
- SENT → ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, atau WITHDRAWN. WITHDRAWN adalah penarikan Admin atas Offer yang belum diterima, termasuk saat Request ditutup/dibatalkan.
- ACCEPTED hanya jika konversi Departure + Booking + PaymentObligation + capacity allocation berhasil atomik.
- ACCEPTED, DECLINED, EXPIRED, SUPERSEDED, WITHDRAWN terminal untuk revision itu.
- Perubahan material setelah SENT membuat revision baru; revision terkirim tidak diedit.
- Acceptance memeriksa `valid_until` terhadap database time di dalam transaksi yang mengunci Request → access grant (bila dipakai) → Offer; expiry worker tidak menjadi prasyarat penolakan Offer kedaluwarsa.
- Maksimal satu ACCEPTED Offer per Request.

### 2.10 Departure
Allowlist: DRAFT, PUBLISHED, CANCELLED, ABORTED, COMPLETED.
- DRAFT → PUBLISHED atau CANCELLED.
- PUBLISHED → CANCELLED sebelum trip dimulai; PUBLISHED → ABORTED jika operasi yang sudah dimulai dihentikan sebelum selesai; PUBLISHED → COMPLETED setelah TripExecution selesai.
- CANCELLED, ABORTED, COMPLETED terminal.
- FULL/capacity exhausted dan booking window open/closed diturunkan dari capacity dan timestamp, bukan status.
- Allocation ACTIVE harus menunjuk Departure yang sama dengan `Booking.departure_id`; allocation RELEASED boleh mempertahankan Departure historis setelah reschedule.
- IN_PROGRESS dimiliki TripExecution, bukan Departure.
- Private Trip accepted offer membuat Departure yang terhubung dan berisi snapshot jadwal/Meeting Point/itinerary.

### 2.10.1 CapacityAllocation
Allowlist: ACTIVE, RELEASED.
- Alokasi baru dibuat sebagai ACTIVE melalui Scheduling dalam transaksi atomik dengan Booking/PrivateTrip conversion yang memilikinya.
- ACTIVE → RELEASED hanya melalui operasi Scheduling yang sah dan idempoten, misalnya cancellation atau reschedule; perubahan status dan penghitung capacity berada dalam transaksi yang sama.
- Maksimal satu allocation ACTIVE per Booking. `allocation_sequence` bernilai 1 untuk alokasi awal dan 2 untuk satu kali reschedule; tidak ada sequence ketiga.
- Allocation ACTIVE wajib menunjuk Departure yang sama dengan `Booking.departure_id`; RELEASED boleh mempertahankan Departure historis setelah reschedule. `capacity_units` dan `participant_count` adalah snapshot; perubahan status peserta CANCELLED/FORFEITED tidak mengubahnya otomatis.
- Penyesuaian unit hanya melalui aksi Admin terotorisasi, beralasan, dan diaudit. PrivateTripRequest tidak menahan kapasitas; allocation GROUP dibuat saat Offer diterima dan Booking dikonversi atomik.

### 2.11 DepartureCancellationEvent dan DepartureCancellationResolution
- Event allowlist: OPEN, RESOLVED, CLOSED. Event dan status Departure CANCELLED dibuat atomik bersama satu resolution PENDING per Booking yang memiliki allocation ACTIVE; OPEN menunggu pilihan Booker, RESOLVED setelah tidak ada resolution PENDING, CLOSED setelah semua resolution terminal.
- Resolution PENDING menunggu pilihan sehingga `customer_choice`, target, dan decision actor/time masih NULL. Booker menyampaikan pilihan melalui kanal NUN dan Admin berwenang mencatatnya; tidak ada customer account/public resolution endpoint. Setelah diproses, pilihan immutable.
- Resolution allowlist: PENDING, PROCESSING, COMPLETED, CANCELLED.
- customer_choice: FULL_REFUND atau RESCHEDULE.
- FULL_REFUND: PENDING → PROCESSING → COMPLETED setelah Booking dibatalkan, allocation sumber dilepas, dan seluruh paid-share refundable dibayar; bila tidak ada dana diakui, resolution selesai tanpa Refund/Payout sintetis.
- RESCHEDULE: PENDING → PROCESSING → COMPLETED setelah Booking dipindahkan ke target Departure tanpa biaya tambahan; hanya dapat dilakukan jika Booking belum pernah memakai satu kali pemindahan yang diizinkan. Jika target tidak tersedia, source allocation tetap dipertahankan dan resolution tidak boleh dinyatakan selesai.
- Ini hanya lifecycle pembatalan oleh operator. Kebijakan pembatalan peserta ditetapkan terpisah: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 sampai H-0 refund 0% dari nominal yang telah dibayar peserta terkait; lihat Register Keputusan Bisnis.

### 2.12 BookingParticipant
Allowlist target V1: `ACTIVE`, `CANCELLED`, `FORFEITED`. Satu row adalah satu peserta/slot identitas yang terpisah. `ACTIVE` → `CANCELLED` ketika pembatalan peserta disetujui (termasuk pembatalan H-0 tanpa refund); `ACTIVE` → `FORFEITED` ketika peserta tidak melunasi sampai H-3. `CANCELLED` dan `FORFEITED` terminal; tidak ada reaktivasi otomatis atau pemindahan slot ke peserta lain. Booking dan peserta memiliki lifecycle terpisah: bila seluruh peserta menjadi terminal, status Booking tetap pada status terakhirnya dan tidak otomatis berubah menjadi `CANCELLED` atau masuk workflow penutupan/rekonsiliasi tersendiri. Manifest tidak menampilkan peserta terminal; collectibleBalance menjadi nol bila tidak ada peserta ACTIVE. CapacityAllocation tidak dilepas/diubah otomatis; penyesuaian kapasitas hanya melalui aksi Admin terotorisasi dan diaudit. Booking-level cancellation tetap memerlukan use case scope BOOKING atau operator Departure cancellation yang sah. Lifecycle `ACTIVE/CANCELLED/FORFEITED` telah tersedia pada `main` melalui M2D; tidak diperlukan migration tambahan untuk menambahkan status peserta tersebut.

### 2.13 BookingCancellationRequest
Allowlist: SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, WITHDRAWN. Cancellation request harus memiliki scope BOOKING atau PARTICIPANT; scope BOOKING wajib memiliki `participant_id = NULL`, sedangkan scope PARTICIPANT wajib membawa `participant_id` yang terikat pada Booking melalui composite FK. Customer request dicatat Admin melalui kanal resmi, bukan endpoint publik. Main telah memiliki field scope/participant dan constraint request aktif melalui M2D; runtime harus mengikuti batas scope dan locking yang ditetapkan di bawah.
- SUBMITTED → UNDER_REVIEW, APPROVED, REJECTED, atau WITHDRAWN.
- UNDER_REVIEW → APPROVED atau REJECTED.
- APPROVED, REJECTED, WITHDRAWN terminal.
- Schema/migration scope BOOKING/PARTICIPANT dan participant reference telah tersedia pada `main` melalui M2D. Satu request BOOKING aktif diperbolehkan per Booking; satu request PARTICIPANT aktif diperbolehkan per peserta. Peserta berbeda boleh memiliki request aktif bersamaan. Scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan pada Booking yang sama; transaksi mengunci Booking sebelum memeriksa konflik scope.
- Approval tidak otomatis menentukan payout, refund amount, atau capacity release; keputusan tersebut tetap workflow terpisah.

#### 2.13.1 BookingReschedule

Booking tidak memperoleh status baru saat reschedule. Reschedule merupakan operasi satu kali yang memindahkan seluruh Booking beserta semua peserta ke Departure kompatibel yang tersedia; tidak ada pemindahan sebagian peserta pada V1. Permintaan pelanggan dicatat dan dijalankan Admin melalui endpoint reschedule, paling lambat H-7 sebelum Departure awal. Pilihan RESCHEDULE pada operator Departure cancellation menggunakan resolution operator tersendiri dan tunduk pada batas satu pemindahan yang sama. Operasi mempertahankan harga, snapshot, PaymentObligation, dan status Booking; tidak ada biaya tambahan atau repricing. Riwayat dibuktikan melalui CapacityAllocation sequence 1 (alokasi awal) dan sequence 2 (satu pemindahan), AuditEvent, serta Outbox event `booking.rescheduled.v1`. Tidak boleh ada sequence ketiga.

### 2.14 Refund
Allowlist: REQUESTED, APPROVED, REJECTED, PROCESSING, PAID, CANCELLED.
- REQUESTED → APPROVED atau REJECTED.
- APPROVED → PROCESSING atau CANCELLED.
- PROCESSING → PAID atau CANCELLED.
- PAID, REJECTED, CANCELLED terminal.
- PAID hanya ketika tepat satu RefundPayout sukses dengan amount sama persis dengan approved_amount dan bukti/reference payout tersimpan; payout kedua untuk Refund yang sama ditolak oleh UNIQUE (`refund_payouts_one_success_per_refund_uq`) yang tersedia pada `main` melalui M1D.
- Failed payout attempt tidak mengubah Refund dari PROCESSING.
- V1 mendukung refund peserta sesuai policy snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait. Satu Refund yang disetujui memiliki satu payout sukses; attempt gagal tetap tercatat. Multiple successful payout untuk satu Refund tidak diaktifkan.

### 2.15 RefundPayoutAttempt
Allowlist: PENDING, UNKNOWN, SUCCEEDED, FAILED, EXTERNAL_DUPLICATE.
- PENDING → UNKNOWN hanya oleh Admin berizin dengan fresh MFA step-up, reason, Idempotency-Key, dan bukti bahwa hasil transfer eksternal belum dapat dipastikan; tidak ada payout_id pada state ini. PENDING → SUCCEEDED hanya setelah transfer terverifikasi dengan `payout_id` yang menunjuk payout aktual; PENDING → FAILED hanya setelah kegagalan definitif dengan failure detail.
- UNKNOWN → SUCCEEDED, FAILED, atau EXTERNAL_DUPLICATE hanya setelah hasil eksternal diverifikasi dan dicatat dengan reference/evidence/reason serta AuditEvent. UNKNOWN menahan seluruh retry sampai status final; tidak boleh membuat attempt baru saat UNKNOWN.
- SUCCEEDED, FAILED, dan EXTERNAL_DUPLICATE terminal. Retry membuat attempt_number baru hanya setelah FAILED; attempt gagal/UNKNOWN tidak menjadi uang keluar. EXTERNAL_DUPLICATE harus menunjuk `RefundPayoutException` VERIFIED dan tidak memiliki payout_id canonical.
- RefundPayout menyimpan hanya satu payout sukses canonical per Refund; attempt bukan fakta uang keluar.

### 2.15.1 RefundPayoutException — Payment-owned
Allowlist: PENDING_REVIEW, VERIFIED, REJECTED.
- PENDING_REVIEW → VERIFIED atau REJECTED satu kali; status final dan identity/source tidak dapat diubah.
- VERIFIED hanya jika satu RefundPayout canonical untuk Refund yang sama sudah ada dan exact RefundPayoutAttempt terkait berstatus EXTERNAL_DUPLICATE; bukti REFUND_PROOF, external provider/account/transfer reference, amount/currency, transferred_at, verifier, dan reason wajib.
- VERIFIED adalah exceptional refund cash-out source terpisah untuk reconciliation; bukan RefundPayout kedua dan tidak mengubah Refund.status PAID. REJECTED bukan cash fact.
- Entitas ini dimiliki Payment, bukan Finance. Finance hanya membaca VERIFIED sebagai source; Finance tidak membuat atau memverifikasinya.

### 2.16 TripExecution
Allowlist: IN_PROGRESS, COMPLETED, ABORTED.
- Dibuat saat Departure benar-benar dimulai; satu TripExecution per Departure. Start hanya untuk Departure PUBLISHED dan mengunci Departure sebelum membuat execution; Departure terminal tidak dapat dimulai.
- IN_PROGRESS → COMPLETED atau ABORTED. ABORTED setelah trip dimulai tidak otomatis membatalkan Booking, membuat Refund/reschedule, atau mengubah CapacityAllocation. Penanganan peserta dan remedy komersial merupakan SOP/internal NUN di luar workflow Core; Core mencatat lifecycle ABORTED dan Departure History saja.
- COMPLETED dan ABORTED terminal. Penutupan mengubah TripExecution dan Departure ke status terminal secara atomik. Departure History difinalisasi melalui use case Admin terpisah setelah Departure terminal; History untuk Departure CANCELLED menunggu seluruh operator-cancellation resolution terminal.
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



### 2.19 Model operasional PRE_TRIP

V1 tidak memiliki aggregate lifecycle operasional PRE_TRIP. Panduan perlengkapan/persiapan peserta merupakan konten editorial CMS; koordinasi offline oleh NUN berada di luar state sistem. Tidak ada Preparation, READY, penyelesaian checklist, atau status evidence.

### 2.20 Roster kru Departure

Roster kru Departure merupakan catatan administratif yang dapat ditambah, diedit, dan dihapus; bukan state machine. Konfirmasi, ketersediaan, dan koordinasi penggantian kru tetap dilakukan secara offline. Lihat spesifikasi roster sederhana. CrewAssignment yang terikat pada eksekusi tetap merupakan fakta eksekusi yang terpisah pada schema `main`, tetapi tidak digunakan/dibuat/diekspose pada NUN V1; tidak ada lifecycle actual/planned assignment dalam scope roster sederhana.

### 2.21 Pemilik CMS dan revision
Owner status (Pages, TravelProducts, SiteConfiguration): DRAFT, PUBLISHED, UNPUBLISHED.
- DRAFT wajib memiliki current_draft_revision_id.
- PUBLISHED/UNPUBLISHED wajib memiliki published_revision_id.
- Edit published content membuat DRAFT revision baru sementara published pointer tetap.
- PUBLISH atomik memindahkan published pointer dan menjaga revision lama sebagai SUPERSEDED.
- UNPUBLISHED menyembunyikan konten tanpa menghapus published revision.
Revision status: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED. Satu DRAFT per owner. Published revision dan revision-media immutable.
Article dan kategori Article bukan use case CMS V1; jangan mengaktifkan lifecycle atau route Article. GalleryAlbum tetap merupakan record sumber dan tidak memiliki publikasi publik mandiri; galeri publik hanya ditampilkan melalui snapshot Page/SiteConfiguration/TravelProduct yang dipublikasikan.

#### 2.21.1 TeamMemberProfile dan revision profil tim/pemandu

Schema/migration dan Admin/Public backend lifecycle TeamMemberProfile tersedia pada branch PR #137, tetapi belum tersedia pada `main` sebelum merge. UI Admin/website dan staging E2E tetap terpisah. Lifecycle aggregate ini terpisah dari Page, TravelProduct, dan CrewProfile operasional.

- Aggregate status: ACTIVE, INACTIVE, ARCHIVED.
- Revision status: DRAFT, PUBLISHED, SUPERSEDED, DISCARDED.
- Profil baru dimulai INACTIVE dengan satu draft revision; hanya satu draft aktif per profil.
- Setiap perubahan konten atau asosiasi media menghasilkan revision draft immutable baru dan menandai draft sebelumnya DISCARDED; tidak ada edit in-place pada revision atau association row yang sudah tersimpan.
- Publish draft memakai expected draft pointer, mengunci aggregate/revision/media yang dirujuk, memvalidasi snapshot dan seluruh media CMS_CONTENT + CLEAN + PUBLIC, lalu mempromosikan revision serta mengubah aggregate menjadi ACTIVE secara atomik.
- Publish ulang untuk aggregate INACTIVE dapat menunjuk published revision yang sama dengan expected published pointer, setelah validasi ulang semua media. Tidak membuat revision baru.
- Unpublish mengubah aggregate menjadi INACTIVE, mempertahankan published pointer dan histori. Archive mengubah status menjadi ARCHIVED terminal pada V1.
- Public delivery memerlukan aggregate ACTIVE, published pointer tepat menunjuk revision pemilik association, media CMS_CONTENT + CLEAN + PUBLIC, dan usage role yang diizinkan.
- Reorder mengubah sortOrder pada aggregate, bukan revision konten; operasi idempoten dan menginvalidasi cache direktori.
- Preview revision memerlukan cms.team_member.preview, session valid, owner/revision scope, dan Cache-Control: no-store.
- Perubahan status scan setelah publish harus langsung menutup delivery bila asset bukan CLEAN dan memicu invalidasi cache/delivery melalui Outbox.
### 2.22 Destination and ExperienceCategory
Allowlist: ACTIVE, INACTIVE, ARCHIVED.
- ACTIVE dapat dipilih untuk katalog baru dan tampil sesuai publikasi produk.
- INACTIVE tidak tersedia untuk relasi baru tetapi referensi historis dipertahankan.
- ARCHIVED terminal untuk pemakaian baru; tidak menghapus snapshot lama.

### 2.23 MediaAsset
- visibility: PUBLIC, PRIVATE, RESTRICTED.
- scan_status: PENDING_SCAN, CLEAN, REJECTED, QUARANTINED.
- PENDING_SCAN → CLEAN atau REJECTED.
- CLEAN → QUARANTINED bila terdeteksi risiko setelah scan.
- QUARANTINED → PENDING_SCAN untuk re-scan; dapat → REJECTED.
- REJECTED terminal.
- Public delivery mensyaratkan CLEAN + PUBLIC + `public_delivery_blocked_at IS NULL` + `storage_delete_reserved_at IS NULL` + `storage_delete_started_at IS NULL` + `storage_deleted_at IS NULL`. `public_delivery_blocked_at` adalah scanner/owner revocation latch yang terpisah dari tiga deletion latches asset-wide.
- Scanner downgrade/risiko setelah publikasi memblokir delivery segera; rescan CLEAN tidak otomatis membuka kembali delivery. Pembukaan ulang memerlukan MakeMediaPublic owner approval dengan permission, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, AuditEvent, dan Outbox invalidation.
- `storage_delete_reserved_at` tidak dapat dibersihkan untuk membuka kembali asset; `storage_delete_started_at` ditetapkan setelah final dependency/Legal Hold checks sebelum destructive provider request; `storage_deleted_at` hanya setelah exact pinned object version dipastikan tidak ada. Metadata MediaAsset dipertahankan sebagai tombstone non-deliverable.

### 2.23.1 MediaAssetUploadIntent — target lifecycle
Allowlist target: AUTHORIZED, UPLOADED, CLAIMED, EXPIRED, REVOKED, DELETING, DELETED.
- AUTHORIZED → UPLOADED hanya setelah completion mem-pin exact provider object version/checksum dan recheck asset lifecycle latches.
- UPLOADED → CLAIMED hanya satu kali setelah aggregate pemilik mengikat intent/asset yang tepat; CLAIMED Finance evidence tidak pernah masuk orphan cleanup.
- AUTHORIZED dapat berakhir EXPIRED (berdasarkan expires_at) atau REVOKED oleh owner. UPLOADED tidak menjadi EXPIRED hanya karena capability expiry; owner harus merevoke/membatalkan intent terlebih dahulu sebelum orphan cleanup. CLAIMED tidak dapat masuk orphan cleanup. Hanya EXPIRED/REVOKED yang dapat masuk DELETING lalu DELETED.
- `delete_reserved_at` wajib konsisten untuk DELETING/DELETED; `deleted_at` hanya terisi pada DELETED. DELETED hanya setelah exact pinned object version dipastikan tidak ada.
- Reservation intent tidak menggantikan asset-wide MediaAsset deletion latches. Provider I/O tidak dilakukan saat DB lock dipegang.

### 2.24 User MFA
mfa_credentials.type: TOTP untuk V1. Credential aktif hanya setelah verified_at terisi dan revoked_at NULL. Recovery code hashed, single-use. MFA step-up policy ditegakkan oleh authorization service; credential state bukan user status.

### 2.25 Finance
- Expense: RECORDED, VOIDED. VOIDED wajib disertai reason dan AuditEvent; sumber Booking/Payment tidak ditulis ulang.
- RefundPolicy: DRAFT, ACTIVE, RETIRED. Satu versi aktif per code sesuai effective period.
- FinanceAdjustment append-only tanpa status; koreksi melalui adjustment baru.
- ReconciliationRecord append-only tanpa status; tepat satu typed source: PaymentTransaction, RefundPayout sukses, RefundPayoutException VERIFIED, atau PaymentExceptionResolution RETURN_FUNDS finalized. Statement-line tuple unik permanen; cumulative source ceiling dihitung dari net unreversed matches; koreksi hanya full reversal append-only.
- FinanceReportExportJob: QUEUED, RUNNING, SUCCEEDED, FAILED, EXPIRED. Worker memakai database-time lease/fencing; artifact, row count, checksum, dan data_as_of hanya ada pada SUCCEEDED; requester-only access, permission/scope recheck, expiry, dan cleanup idempoten.
- FinanceEvidenceArchive: COPY_PENDING → VERIFY_PENDING → VERIFIED atau QUARANTINED. VERIFIED dan QUARANTINED terminal; hanya VERIFIED exact source object version dengan typed source map lengkap dapat mendukung proof read/original cleanup. Archive private/encrypted dan tidak memiliki public URL.
- FinanceEvidenceArchiveSource tidak memiliki status; mapping per archive generation append-only, tepat satu typed Finance source FK (RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, atau Expense) dan harus membuktikan source menunjuk MediaAsset yang sama.

### 2.26 Outbox dan notifikasi
- OutboxMessage: PENDING, PROCESSING, RETRY_WAIT, PROCESSED, DEAD_LETTER.
  - PENDING/RETRY_WAIT → PROCESSING saat worker memperoleh lease.
  - PROCESSING → PROCESSED setelah durable downstream acknowledgement.
  - PROCESSING → RETRY_WAIT untuk kegagalan sementara; → DEAD_LETTER untuk kegagalan permanen/attempt limit.
  - DEAD_LETTER → RETRY_WAIT hanya melalui replay Admin yang diaudit; event payload, event identity, dan deduplication_key tidak berubah.
  - Lease expiry mengizinkan reclaim PROCESSING secara idempotent.
- NotificationDelivery: PENDING, PROCESSING, RETRY_WAIT, DELIVERED, FAILED, CANCELLED.
- NotificationDeliveryAttempt: STARTED, SUCCEEDED, FAILED; identitas attempt tidak dapat diubah dan hasil hanya dapat ditetapkan satu kali dari STARTED menjadi SUCCEEDED/FAILED.
- Channel allowlist: EMAIL, WHATSAPP, SMS, IN_APP. Provider aktif dipilih terpisah.
- Outbox delivery bersifat at-least-once; deduplication_key dan consumer/provider idempotency mencegah efek ganda.

### 2.27 Legal Hold dan retensi
- LegalHoldCase: OPEN, CLOSED. OPEN menahan hanya RetentionSubject yang tertaut melalui FK LegalHoldSubject; CLOSED melepas hold setelah proses penutupan tercatat. Create/close mengunci seluruh RetentionSubject tertaut dalam urutan UUID menaik sebelum LegalHoldCase. Hold yang commit sebelum destructive DB commit menghentikan tindakan; hold setelah DB commit menghentikan propagation eksternal yang belum berjalan, tetapi tidak memulihkan data yang sudah terhapus.
- DataRetentionPolicy: DRAFT, ACTIVE, RETIRED. ACTIVE wajib memiliki approver, basis, dan canonical `retention_duration_value` + `retention_duration_unit` (`DAY`/`MONTH`/`YEAR`); `retention_days` hanya dipertahankan sebagai legacy compatibility/backfill selama migrasi dan bukan field kontrak policy baru. Perhitungan MONTH/YEAR memakai kalender, bukan konversi tetap 30/365 hari. NUN telah menerima minimum operasional peserta `12 MONTH` kalender setelah trip selesai; legal basis/approver formal serta durasi kategori lain tetap menunggu persetujuan NUN/legal owner. Tidak ada default universal.
- RetentionAssignment: PENDING, PROCESSING, RETRY, ON_HOLD, PROPAGATION_PENDING, COMPLETED, WAIVED. ON_HOLD menahan assignment/propagation; setelah hold ditutup, re-evaluation worker melanjutkan hanya target yang belum selesai. COMPLETED hanya setelah semua target terkonfirmasi; WAIVED memerlukan keputusan beralasan dan audit.
- AuditEvent outcome: SUCCESS, DENIED, FAILED. Audit append-only dan retensinya terpisah.

### 2.28 PublicBookingAccessGrant

Persistence/migration API-ACCESS-001 telah tersedia pada `main` melalui M2A. Runtime cookie, public read/payment routes, expiry/revocation, security, dan E2E masih belum tersedia lengkap. Grant akses Booker merupakan capability browser yang terikat pada satu Booking, bukan akun pelanggan.
- Secara aktif bila `revoked_at IS NULL` dan waktu server belum melewati `expires_at`.
- Menjadi revoked ketika `revoked_at` terisi; menjadi expired ketika `expires_at` tercapai. Kondisi tersebut diturunkan dari timestamp, bukan kolom status tambahan.
- Rotasi token mengganti `access_token_hash` secara atomik; token lama langsung tidak berlaku.
- Grant tidak boleh digunakan untuk mengakses Booking lain atau PII lengkap peserta.
- Masa berlaku mengikuti akhir Departure atau waktu Booking terminal ditambah retensi konfigurasi engineering.

### 2.29 PaymentException, PaymentExceptionApplication, dan PaymentExceptionResolution

`PaymentException.status` allowlist: `OPEN`, `UNDER_REVIEW`, `RESOLVED`, `RETURNED`, `CLOSED`.
- `OPEN` → `UNDER_REVIEW` ketika Admin memulai rekonsiliasi.
- `UNDER_REVIEW` → `RESOLVED` ketika seluruh nominal receipt telah diperhitungkan melalui aplikasi ke PaymentTransaction dan/atau pengembalian kelebihan dana yang berhasil.
- `UNDER_REVIEW` → `RETURNED` ketika seluruh nominal receipt dikembalikan; wajib payout reference dan bukti `REFUND_PROOF`.
- `UNDER_REVIEW` → `CLOSED` untuk receipt duplikat/tidak valid dengan alasan dan bukti yang diwajibkan.
- `RESOLVED`, `RETURNED`, dan `CLOSED` terminal. Aplikasi receipt dicatat pada `PaymentExceptionApplication`, bukan sebagai resolution code. Aplikasi/pengembalian sebagian tidak menutup exception selama masih ada nominal yang belum diperhitungkan.
- PaymentException hanya berasal dari provider event dengan signature valid atau rekonsiliasi bank/provider yang diverifikasi Admin. Receipt tidak otomatis menjadi PaymentTransaction, mengonfirmasi Booking, atau mengalokasikan dana peserta.
- PaymentExceptionReturnPayoutAttempt allowlist: PENDING, UNKNOWN, SUCCEEDED, FAILED. PENDING → UNKNOWN hanya oleh Admin berizin dengan fresh step-up, reason, dan Idempotency-Key saat hasil transfer belum pasti; PENDING/UNKNOWN menahan retry sampai hasil eksternal diverifikasi. PENDING/UNKNOWN → SUCCEEDED atau FAILED hanya setelah verifikasi; retry attempt_number baru hanya setelah FAILED. SUCCEEDED wajib terhubung satu-ke-satu ke PaymentExceptionResolution RETURN_FUNDS; REFUND_PROOF harus terikat ke exact attempt yang sama. Attempt PENDING/UNKNOWN/FAILED bukan cash-out dan cash-out hanya diakui melalui resolution yang difinalisasi.
- `PaymentExceptionApplication` dan `PaymentExceptionResolution` merupakan ledger append-only tanpa status tersendiri. RETURN_FUNDS hanya difinalisasi setelah payout attempt SUCCEEDED dan bukti/reference/nominal/currency cocok.

### 2.30 PublicPrivateTripRequestAccessGrant

Persistence/migration API-ACCESS-002 telah tersedia pada `main` melalui M2A. Runtime cookie, public read/accept/decline routes, expiry/revocation, security, dan E2E masih belum tersedia lengkap. Grant merupakan capability browser hash-only yang terikat pada satu PrivateTripRequest, bukan akun pelanggan.
- Aktif bila `revoked_at IS NULL` dan waktu server belum melewati `expires_at`; masa berlaku maksimum 180 hari.
- Dicabut saat Request ditutup atau dikonversi menjadi Booking. Setelah konversi, akses Booking memakai `PublicBookingAccessGrant` terpisah.
- Expiry diturunkan dari timestamp; tidak memerlukan kolom status.
- Grant tidak memberi akses ke Booking, PII peserta, Request lain, atau Offer milik Request lain.
- Kehilangan cookie ditangani melalui bantuan Admin yang diaudit; tidak ada OTP, magic link, akun pelanggan, atau pemulihan lintas perangkat otomatis.

## 3. Allowlist teknis lain

| Kolom | Allowlist |
|---|---|
| payment_stage | FULL, DEPOSIT, BALANCE |
| payment_exceptions.status | OPEN, UNDER_REVIEW, RESOLVED, RETURNED, CLOSED |
| payment_plan | FULL, DEPOSIT_AND_BALANCE |
| private_trip_offer_lines.line_category | TRIP_SERVICE, TRANSPORT, LODGING |
| price_packages.code | A, B, C |
| capacity_allocations.status | ACTIVE, RELEASED |
| departures.capacity_unit | PARTICIPANT, GROUP |
| operational_checklists.scope | ON_TRIP, POST_TRIP |
| product_safety_notices.severity | INFO, CAUTION, WARNING, CRITICAL |
| notification_templates.channel / delivery channel | EMAIL, WHATSAPP, SMS, IN_APP |
| audit_events.outcome | SUCCESS, DENIED, FAILED |
| data_retention_policies.retention_action | DELETE, ANONYMIZE, ARCHIVE |

## 4. Input NUN yang masih diperlukan saat onboarding atau bila kebutuhan bisnis berubah

Keputusan bisnis wajib untuk desain V1 telah ditetapkan. Tidak ada butir berikut yang menghalangi pematangan dokumentasi atau implementasi dasar:
- SLA refund hanya perlu ditetapkan bila NUN ingin menjanjikan target waktu tertentu kepada pelanggan; saat ini tidak ada SLA publik yang dijanjikan.
- Penyesuaian harga Meeting Point tetap nol secara default; nilai non-nol hanya diaktifkan bila NUN kelak menetapkan nilai komersialnya.
- Durasi retensi per kategori dan dasar hukum/operasional spesifik disampaikan saat onboarding/legal review; tidak ada auto-delete sebelum policy disetujui dan aktif.
- Dokumen/data peserta tambahan hanya ditambahkan bila ada persyaratan resmi spesifik dari tujuan atau otoritas terkait.
- Kontak resmi, brand asset, dan konten kebijakan yang akan ditampilkan merupakan materi onboarding/CMS, bukan keputusan arsitektur.

Pelepasan kapasitas setelah pembatalan yang sah, implementasi persistence/runtime PaymentException dan proof upload, gerbang publikasi serta snapshot kebijakan refund, integrasi provider, konfigurasi kanal notifikasi, permission, dan mekanisme audit merupakan tanggung jawab engineering ZiroCraft. Koordinasi kehadiran peserta/kru tetap proses operasional offline NUN.

## 5. Aturan transisi implementasi

- Gunakan string constants/union types per domain dan validasi request di application layer.
- Conditional UPDATE harus memeriksa status asal dan tepat satu row berubah.
- Lock aggregate root untuk kapasitas, Offer conversion, payment, refund, dan reconciliation.
- Status awal ditulis bersama record/history yang relevan dalam satu transaksi.
- Booking status transition juga membuat BookingStatusHistory.
- Setiap aksi sensitif membuat AuditEvent; audit failure tidak boleh diam-diam diabaikan.
- CHECK SQL berasal dari allowlist dokumen ini. Test harus mencakup seluruh transisi sah, transisi terlarang, state terminal, dan konkurensi.


## 6. Keputusan pembayaran terkonfirmasi dan batas policy

- Pilihan pembayaran V1 hanya FULL 100% atau DP tepat 50%; tidak ada persentase atau nominal DP lain.
- Semua Open Trip dan Private Trip mendukung DP.
- Pelunasan harus diterima paling lambat H-3 sebelum keberangkatan.
- Kebijakan konfirmasi Booking telah diputuskan: pembayaran DP agregat tingkat Booking yang terverifikasi sebesar 50%, atau pembayaran FULL 100% yang terverifikasi, mengubah Booking menjadi CONFIRMED. Verifikasi pembayaran memanggil use case konfirmasi Booking; peserta pada Booking terkonfirmasi menjadi eligible untuk manifest. PaymentObligation dan transaksi provider tetap agregat, tetapi setiap transaksi terverifikasi memiliki ledger alokasi nominal internal per peserta untuk paid-share, remaining, refund ceiling, dan forfeiture; tidak ada transaksi provider individual atau identitas pengirim pada tingkat peserta. Tidak ada pencatatan kehadiran.
- Metode yang ditargetkan adalah QRIS, Virtual Account, dan e-Wallet. Provider integration availability adalah engineering/provider dependency.

Lihat [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md).
