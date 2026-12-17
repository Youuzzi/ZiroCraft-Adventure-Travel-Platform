# Spesifikasi Pengujian Backend V1


> Status: spesifikasi strategi dan acceptance testing. Test ID merujuk [Katalog Use Case Backend V1](./backend-use-case-catalog.md). Dokumen ini mendefinisikan bukti minimum; tidak mengklaim semua test telah tersedia atau lulus.

## 1. Tujuan dan gerbang rilis

Pengujian harus membuktikan behavior backend, bukan hanya controller dapat merespons. Setiap use case kritis harus memiliki bukti untuk happy path, negative authorization, invalid transition, failure/rollback, idempotency, concurrency bila relevan, audit, dan data protection.

Tidak ada modul yang boleh dinyatakan selesai hanya berdasarkan unit tests atau schema validation. Operasi yang mengandalkan PostgreSQL lock, constraint, trigger, dan transaction harus dibuktikan dengan PostgreSQL nyata.

## 2. Lapisan pengujian

| Lapisan | Fokus | Dependensi | Kriteria |
|---|---|---|---|
| Unit | Domain policy, calculation, validation, state transition, mapping | Isolated; fake hanya pada port boundary | Cepat, deterministic, no database |
| Application/service | Orchestration, permission decision, transaction invocation, audit/outbox intent | Test doubles untuk adapter; real policy | Membuktikan urutan dan error mapping |
| PostgreSQL integration | Repository, FK/CHECK/unique/trigger, transactions, locks, rollback, idempotency | PostgreSQL 18.7 atau versi target yang sama | Wajib untuk semua critical writes |
| API integration | Routing, DTO, guards, cookies, response/error, serialization | NestJS app + PostgreSQL test DB | Membuktikan kontrak endpoint dan auth |
| End-to-end | Public booking, Admin workflows, payment, operations, finance | Full application stack dengan provider sandbox/fake server | Menguji alur lintas modul dari boundary nyata |
| Contract | Module ports, provider adapters, event envelope, API/OpenAPI compatibility | Consumer/provider contract fixtures | Breaking change terdeteksi |
| Security | Authentication, authorization, CSRF/Origin, rate limit, replay, PII/evidence, audit redaction | Real app; PostgreSQL untuk stateful security | Negative tests wajib |
| Migration/catalog | Clean deploy, upgrade, schema counts, indexes, constraints, triggers | PostgreSQL target version | Wajib pada setiap migration PR |

## 3. ID pengujian dan traceability

- Gunakan format `<DOMAIN>-<USECASE>-<NNN>`, misalnya `BKG-OPEN-001`, `PAY-VERIFY-004`, `IAM-MFA-LOGIN-003`.
- ID pada Katalog Use Case adalah parent group. Test ID spesifik dapat ditambahkan ketika file test dibuat. ID/range yang baru tercantum pada Data Traceability tetapi belum memiliki skenario eksplisit di dokumen ini atau test specification terpisah adalah placeholder rencana, bukan test case yang sudah dispesifikasikan dan bukan acceptance evidence. Sebelum modul dinyatakan Ready, setiap use case kritis wajib memiliki skenario positif, negatif, authorization, concurrency/rollback sesuai risiko, serta tautan ke file test dan CI evidence.
- Data Traceability harus menghubungkan setiap use case kritis ke test file/ID dan CI run.
- Test harus menguji behavior eksternal dan invariant; jangan mengikat test ke private method atau struktur folder yang tidak kontraktual.
- Test yang disabled/skipped/flaky tidak dihitung sebagai acceptance evidence tanpa alasan dan waiver tertulis.

## 4. Persyaratan integrasi PostgreSQL

Gunakan PostgreSQL versi sama dengan CI/target (saat ini pipeline memakai PostgreSQL 18.7). SQLite, in-memory substitute, mocked repository, atau test database yang berbeda engine tidak dapat menggantikan bukti untuk:

- Row lock dan `FOR UPDATE`.
- `FOR UPDATE SKIP LOCKED`.
- Conditional UPDATE dan row count.
- Unique/partial/expression indexes.
- Composite foreign keys.
- CHECK constraints dan triggers.
- Transaction rollback dan isolation behavior.
- Deadlock/serialization retry.
- Concurrent idempotency and duplicate submission.
- Append-only AuditEvent.
- Migration order dan clean deployment.

Setiap test concurrency harus menggunakan setidaknya dua koneksi/transaksi terpisah dan sinkronisasi barrier yang deterministic. Assert final database state, bukan hanya HTTP response.

### 4.1 Pengujian direktori profil tim/pemandu

- CMS-TEAM-001: hanya profil ACTIVE + PUBLISHED muncul di direktori publik; draft/unpublished/archived tidak bocor.
- CMS-TEAM-002: filter kategori hanya mengembalikan kategori yang cocok; kategori tanpa profil publik tidak ditampilkan.
- CMS-TEAM-003: slug unik, slug collision ditolak, detail hanya dapat dibaca untuk published profile.
- CMS-TEAM-004: setiap save membuat revision immutable baru; expectedRevisionId stale ditolak; satu profil tidak dapat memiliki lebih dari satu DRAFT; published snapshot tidak berubah.
- CMS-TEAM-005: publish menolak media yang bukan CMS_CONTENT, bukan CLEAN/PUBLIC, atau tidak revision-owned.
- CMS-TEAM-006: unpublish mengubah aggregate menjadi INACTIVE dan mempertahankan published pointer; publish ulang pointer yang sama mengaktifkan kembali profil tanpa membuat revision baru; archive menjadi ARCHIVED terminal; seluruh perubahan menginvalidasi cache tanpa menghapus histori revision/audit.
- CMS-TEAM-007: role/category/content allowlist dan rich-text sanitization menolak script/HTML arbitrer/XSS.
- CMS-TEAM-008: public response tidak mengandung phone pribadi, NIK, alamat, tanggal lahir, data kesehatan, kontak darurat, storage key, atau draft metadata.
- CMS-TEAM-009: API detail mengembalikan `cta.label` dan `cta.whatsappUrl` yang valid, memakai `contact.whatsappNumber` dari SiteConfigurationRevision published, dinormalisasi E.164 serta nama profil dari revision published (tanpa roleLabel); encoding URL benar dan frontend tidak menyusun ulang pesan.
- CMS-TEAM-010: nomor WhatsApp belum dikonfigurasi atau tidak ada SiteConfigurationRevision published menghasilkan `cta: null`; perubahan nomor pada draft tidak mengubah CTA publik sampai publish tanpa menghalangi pembacaan profil; tidak ada nomor contoh atau URL fallback yang tidak disetujui.
- CMS-TEAM-011: CTA hanya membuka WhatsApp dan tidak membuat Booking, PrivateTripRequest, Offer, capacity allocation, PaymentObligation, atau CrewAssignment.
- CMS-TEAM-012: perubahan statistik editorial/rating tidak membuat atau mengubah transaksi/review dan nilai kosong tidak ditampilkan sebagai nol.
- CMS-TEAM-013: TeamMemberProfile tidak memberi User/Role Identity dan tidak mengubah CrewProfile/DepartureCrewRosterEntry.
- CMS-TEAM-014: `contentSnapshot` hanya menerima field allowlist; media hanya berasal dari revision-media; maksimal satu PORTRAIT per revision; kategori, rating/reviewCount, tahun pengalaman, dan sortOrder tervalidasi.
- CMS-TEAM-015: media profil publik hanya dapat disajikan jika owner ACTIVE, published pointer menunjuk revision yang sama, media CMS_CONTENT CLEAN/PUBLIC, `public_delivery_blocked_at IS NULL`, dan usageRole diizinkan; draft/unpublished/archived tidak menghasilkan delivery URL.
- CMS-TEAM-016: asosiasi media hanya menerima MediaAsset yang ditemukan dalam database instalasi aktif dan ber-purpose CMS_CONTENT; ID dari instalasi lain, purpose Catalog/Finance, atau asset yang tidak ditemukan ditolak tanpa resource enumeration.
- CMS-TEAM-017: attach menolak PENDING_SCAN, REJECTED, dan QUARANTINED; asset PRIVATE boleh terkait pada draft tetapi publish menolak PRIVATE, latch terisi, dan setiap asset yang tidak lagi memenuhi syarat saat transaksi publish berlangsung.
- CMS-TEAM-018: validasi asosiasi menegakkan maksimal satu PORTRAIT per revision, `usageRole` allowlist, `sortOrder` non-negatif, dan sanitasi `altText`/`caption`; melepas asosiasi tidak menghapus binary yang masih dirujuk revision lain.
- CMS-TEAM-019: upload intent menetapkan purpose CMS_CONTENT di server; client tidak dapat mengubah purpose, `storageKey`, atau status scan; hanya scanner terautentikasi dapat mengubah status scan.
- CMS-TEAM-020: preview memerlukan `cms.team_member.preview`, session valid, dan resource/revision scope; permission read saja tidak cukup; actor di luar scope menerima 403/404 tanpa kebocoran draft.
- CMS-TEAM-021: preview mengirim `Cache-Control: no-store`, tidak menghasilkan public media URL, dan tidak masuk CDN/public/query cache.
- CMS-TEAM-022: reorder menginvalidasi cache direktori; publish/unpublish/archive menginvalidasi direktori serta detail terkait; unpublish/archive menghasilkan 404 setelah invalidasi.
- CMS-TEAM-023: perubahan/penghapusan nomor WhatsApp melalui SiteConfiguration publish menginvalidasi cache detail Team dan response baru mencerminkan nomor published atau `cta: null`.
- CMS-TEAM-024: perubahan/detach media draft menghasilkan revision draft pengganti; revision dan association row lama tidak berubah, dan MediaAsset/binary tidak dihapus bila masih direferensikan.
- CMS-TEAM-025: publish-versus-scan-state transition mengunci MediaAsset secara konsisten; scan downgrade menetapkan `public_delivery_blocked_at`, langsung menolak delivery dan menginvalidasi cache/variant melalui Outbox; consumer retry idempoten, CLEAN rescan tidak menghapus latch, dan owner harus melakukan MakeMediaPublic lagi.

### 4.2 Acceptance media public visibility dan delivery revocation

- **MEDIA-PUBLIC-001 — explicit owner approval:** PRIVATE→PUBLIC hanya melalui MakeMediaPublic endpoint pada media domain yang tepat; wajib permission manager, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, dan AuditEvent. Upload-intent tidak menerima visibility.
- **MEDIA-PUBLIC-002 — purpose/scan/association gate:** hanya CMS_CONTENT atau CATALOG_CONTENT yang CLEAN dan memiliki owner association valid dapat dipromosikan; financial/restricted/wrong-purpose/orphan asset ditolak. PUBLIC tanpa published revision association tetap tidak menghasilkan delivery URL.
- **MEDIA-PUBLIC-003 — atomic promotion:** MakeMediaPublic mengubah visibility ke PUBLIC, menghapus `public_delivery_blocked_at`, memperbarui `updated_at`, dan menulis AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` dalam satu transaksi; audit/outbox failure rollback; replay identik tidak membuat event ganda; stale version/payload conflict ditolak.
- **MEDIA-PUBLIC-004 — scan downgrade latch:** downgrade CLEAN→REJECTED/QUARANTINED saat visibility asset PUBLIC atau terdapat published revision association menetapkan latch atomik dan mem-purge cache; CLEAN rescan tidak menghapus latch; delivery tetap denied sampai MakeMediaPublic disetujui ulang.
- **MEDIA-PUBLIC-005 — publish/scanner race:** publish, MakeMediaPublic, dan scanner mengunci MediaAsset secara konsisten; tidak ada publish/delivery berdasarkan scan state atau latch yang stale.
- **MEDIA-PUBLIC-006 — scope isolation:** CMS manager hanya dapat mempromosikan CMS_CONTENT dan Catalog manager hanya CATALOG_CONTENT; visibility approval bersifat asset-wide untuk seluruh asosiasi same-purpose yang valid, tetapi delivery tetap mensyaratkan setiap published revision/usage role; tidak ada cross-purpose lookup, finance/evidence exposure, atau storage key pada response/audit.

### 4.3 Kontak publik dan tautan sosial SiteConfiguration

- CMS-SITE-003: publish konfigurasi valid; WhatsApp E.164, email normalized, Instagram/TikTok HTTPS URL pada host allowlist tampil hanya dari `/public/site` published snapshot.
- CMS-SITE-004: URL sosial non-HTTPS, URL dengan credential, host tidak sesuai, URL malformed, atau format kontak tidak valid ditolak; published revision lama tetap aktif.
- CMS-SITE-005: perubahan draft contact/social tanpa publish tidak mengubah `/public/site` atau Team CTA.
- CMS-SITE-006: publish atau penghapusan kanal memperbarui public response atomik dan menginvalidasi cache Team CTA; tidak ada fallback ke kontak pribadi/staf.

### 4.4 Legal Hold dan Data Retention acceptance

- **LEGAL-HOLD-001 — scoped hold creation:** create LegalHoldCase dengan reason/actor dan RetentionSubject references yang valid; create mengunci semua subject UUID menaik sebelum insert link; hanya subject yang tercantum yang ditahan, tidak ada hold global implisit.
- **LEGAL-HOLD-002 — scoped deletion block:** retention worker menolak destructive DB action hanya untuk RetentionSubject yang memiliki LegalHoldCase OPEN; subject lain tetap dapat diproses sesuai assignment/policy valid.
- **LEGAL-HOLD-003 — close and release:** close memerlukan actor/reason dan AuditEvent; close mengunci semua RetentionSubject tertaut UUID menaik lalu case; hold dilepas setelah close commit; concurrent close/replay tidak menghasilkan state atau event ganda.
- **RETENTION-POLICY-001 — draft validation:** policy DRAFT memerlukan category allowlist, basis, action, effectiveFrom; duration boleh belum diisi hanya selama DRAFT; tidak ada default duration universal.
- **RETENTION-POLICY-002 — approval gate:** ACTIVE hanya setelah approver, basis, effective period, retention action, serta tepat satu canonical `retentionDurationValue` + `retentionDurationUnit` (DAY/MONTH/YEAR) valid; legacy `retentionDays` hanya compatibility/backfill field dan tidak menjadi sumber perhitungan baru; hanya satu policy ACTIVE per category dan versi lama tetap historis.
- **RETENTION-POLICY-003 — retirement:** retire memerlukan reason/effective date, tidak mengubah record policy historis, dan tidak menghapus data sebelum worker menerapkan policy yang berlaku.
- **RETENTION-WORKER-001 — due and policy selection:** worker hanya memilih RetentionAssignment dengan `due_at <= database_now` dan immutable policy/category/version provenance valid; policy RETIRED tetap menjadi histori assignment yang sudah terikat padanya; missing/invalid assignment atau provenance tidak pernah menjadi alasan penghapusan.
- **RETENTION-WORKER-002 — hold race:** worker mengklaim assignment dengan lease/SKIP LOCKED, lalu mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase; hold yang commit sebelum destructive DB commit menghentikan tindakan. Propagation consumer mengulang pemeriksaan hold sebelum setiap external target.
- **RETENTION-WORKER-003 — action and propagation:** DELETE/ANONYMIZE/ARCHIVE mengikuti immutable assignment snapshot; DB mutation + satu OutboxMessage per external target atomik; ARCHIVE mempertahankan source pointer sampai archive target terkonfirmasi; setiap target diproses idempoten dan hold direcheck sebelum eksekusi; partial failure dapat di-retry tanpa menghidupkan data atau menghapus subject lain.
- **RETENTION-WORKER-004 — audit and backup isolation:** worker mencatat AuditEvent tanpa PII/secret; audit failure menghasilkan controlled failure; backup retention tetap terpisah dan tidak menjadi arsip permanen atau memulihkan data yang telah dihapus secara permanen.
- **RETENTION-WORKER-005 — generic subject schedule:** worker hanya memproses RetentionAssignment yang terikat RetentionSubject typed FK, policy category/version composite FK valid, snapshot lengkap, due_at tercapai, dan Legal Hold dapat diverifikasi. Data tanpa assignment/provenance atau hold uncertainty harus fail-closed.
- **RETENTION-WORKER-006 — immutable assignment snapshot:** perubahan/retirement policy tidak mengubah assignment lama; worker memakai snapshot policy version, basis, action, duration, start, dan due date. Invalid/missing snapshot atau due calculation mismatch menghasilkan quarantine/no-action dan audit tanpa PII.
- **RETENTION-WORKER-007 — typed subject integrity:** setiap active RetentionSubject memiliki tepat satu typed FK Participant, Booking, atau target additive MediaAsset; orphan, duplicate active source, atau pointer/type mismatch ditolak. Setelah DELETE/ANONYMIZE sukses, source pointer dilepas; untuk ARCHIVE, pointer dilepas hanya setelah archive target terkonfirmasi; tombstone non-PII tetap.
- **RETENTION-WORKER-008 — Legal Hold precedence and race:** worker mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase. Hold yang commit sebelum destructive DB commit wajib menang; hold yang commit setelahnya menghentikan external propagation yang belum berjalan tetapi tidak memulihkan DB mutation yang sudah commit; hold service failure berarti no-action.
- **RETENTION-WORKER-009 — propagation completion:** DB mutation dan outbox intent atomik; object storage/search/cache/index propagation idempoten; assignment tidak COMPLETED sampai seluruh target terkonfirmasi. Propagation consumer recheck hold sebelum tiap target; hold saat propagation mengubah assignment menjadi ON_HOLD dan membiarkan Outbox target yang belum diproses di RETRY_WAIT; propagation_completed_count hanya bertambah satu kali saat Outbox target pertama kali berubah menjadi PROCESSED; assignment COMPLETED hanya jika seluruh target PROCESSED dan propagation counts sama. Partial failure masuk RETRY tanpa kehilangan provenance; duplicate delivery tidak mengulang efek destruktif.
- **RETENTION-WORKER-010 — historical backfill safety:** migration tidak menebak retention start/due untuk data lama. Hanya backfill dengan source event/date dan ACTIVE approved policy yang valid; sisanya quarantine/no-action sampai direkonsiliasi.
- **RETENTION-WORKER-011 — lease recovery, fencing, and lock-order safety:** claim memakai transaksi pendek `FOR UPDATE SKIP LOCKED`, menaikkan `attempt_count` sebagai fencing generation, menetapkan `lease_owner` per claim + `lease_until` DB-time, lalu commit sebelum RetentionSubject/Legal Hold locks; expired lease dapat direclaim; seluruh state/progress update conditional pada tuple claim yang sama sehingga worker lama tidak dapat mengubah status/counter setelah claim baru; claim tidak menahan assignment row lock saat execution transaction mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase.
- **RETENTION-WORKER-012 — retry exhaustion quarantine:** transient failure memakai bounded backoff/jitter; retry limit tercapai menghasilkan DEAD_LETTER/alert dan tidak pernah fallback ke destructive action.
- **RETENTION-WORKER-013 — propagation target replay:** setiap target memiliki dedupe identity; replay tidak menggandakan delete/archive/counter, dan assignment COMPLETED hanya setelah semua target PROCESSED satu kali.
- **RETENTION-WORKER-014 — hold during retry/replay:** Legal Hold aktif atau status hold tidak dapat diverifikasi menahan setiap target yang belum diproses; retry/replay setelah close tetap mengulang hold check.
- **RETENTION-WORKER-015 — dependency preflight and source detachment:** Booking/Participant financial FK dependencies memaksa ANONYMIZE/tombstone, bukan cascade delete; ARCHIVE mempertahankan source pointer sampai archive target terverifikasi.
- **RETENTION-AUTH-011 — worker boundary and least privilege:** tidak ada public/Admin route untuk claim/process/retry/resume/complete RetentionAssignment; hanya workload identity yang terdaftar dapat mengakses internal consumer dan haknya terbatas pada operasi retention yang diperlukan.
- **RETENTION-AUTH-012 — trusted assignment provenance:** public checkout, Booker, CMS, dan Admin tidak dapat membuat assignment atau mengirim retention start/due/policy/action snapshot; hanya lifecycle service tepercaya dapat membuat assignment dari source event yang tervalidasi.
- **RETENTION-AUTH-013 — Admin command boundary:** `legal_hold.manage` hanya membuat/menutup hold pada subject yang eksplisit; `retention_policy.manage` hanya mengelola policy metadata. Kedua permission tidak dapat mengubah assignment snapshot atau memanggil destructive worker; reason, scope, step-up, idempotency, dan AuditEvent diwajibkan.
- **RETENTION-AUTH-014 — outbox replay cannot bypass hold:** replay/retry external retention target selalu mengulang typed-subject dan Legal Hold checks; replay tidak dapat menghapus target saat hold aktif/tidak dapat diverifikasi.

Acceptance ini terutama menguji target generic retention/Legal Hold design. Pada `main`, persistence RetentionSubject/Assignment yang dibatasi `MEDIA_ASSET`, Media Cleanup Worker, dan SQL behavior tests untuk media retention assignment sudah tersedia. Generic Booking/Participant retention worker, Finance evidence archive, typed source mapping, Legal Hold workflow, provider propagation, dan executable tests lintas domain tetap OPEN — ENGINEERING.

## 5. Rangkaian pengujian konkurensi kritis

| Test group | Skenario | Hasil wajib |
|---|---|---|
| SCH-CAPACITY | Dua Open Trip booking berebut slot terakhir | Tepat satu berhasil; counter dan allocation ledger konsisten |
| BKG-OFFER | Dua request menerima Offer yang sama/Offer revision berbeda pada Request sama | Hanya satu Offer diterima dan satu Booking tercipta |
| BKG-PAX-CHECKOUT | Checkout mengirim jumlah peserta berbeda dari `participantCount`, satu peserta tidak lengkap, atau `bookerAttestation` tidak diberikan | Request ditolak sebelum commit; tidak ada Booking, BookingParticipant, allocation, atau payment obligation parsial |
| BKG-CANCEL-SCOPE (`BKG-CANCEL-013..017`) | Dua peserta berbeda dalam Booking yang sama mengajukan pembatalan bersamaan; request scope BOOKING dan PARTICIPANT juga berlomba | Request peserta berbeda boleh aktif bersamaan; request duplikat untuk peserta sama ditolak; scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan; hanya peserta sasaran yang berubah status |
| IDENTITY-NIK-CHECKOUT | Checkout mengirim NIK salah format, field hilang, atau data peserta tidak lengkap | Request ditolak sebelum commit; NIK 16 digit sebagai string, dienkripsi, tidak ada upload KTP/evidence claim |
| BKG-CHECKOUT-IDEMPOTENCY | Finalize checkout concurrent/retry dengan idempotency key sama | Satu Booking, satu peserta per slot, satu capacity allocation, satu PaymentObligation; tidak ada temporary KTP upload atau evidence claim |
| BKG-ACCESS | Booking berhasil dibuat atau Private Trip Offer diterima | Response menerbitkan cookie `PublicBookingAccessGrant`; cookie terikat pada satu Booking dan tidak muncul di body/URL/log |
| BKG-ACCESS-SCOPE | Cookie valid untuk Booking A dipakai pada Booking B atau tanpa cookie | Ditolak tanpa membocorkan keberadaan/PII Booking B |
| BKG-ACCESS-REPLAY | Response checkout hilang lalu request idempotent yang sama diulang dengan context cookie yang sama | Booking tidak diduplikasi; grant dirotasi dan cookie baru diterbitkan |
| BKG-ACCESS-EXPIRY | Grant Booking expired/revoked atau Departure di-reschedule | Akses ditolak setelah expiry; expiry diperbarui hanya melalui use case reschedule yang sah |
| BKG-PRIVATE-ACCESS-EXPIRY | Grant Request Private Trip melewati 180 hari, dicabut, atau Request CLOSED/CONVERTED | Akses ditolak; grant tidak memberi akses ke Booking; setelah konversi hanya `PublicBookingAccessGrant` yang berlaku |
| BKG-PRIVATE-ACCESS-SCOPE | Cookie Request A dipakai untuk Request/Offer B atau locator Offer lain | Ditolak tanpa membocorkan keberadaan Request/Offer B; tidak ada enumeration |
| IDENTITY-POLICY-001 | Policy NUN V1 pada checkout peserta | Server mewajibkan NIK tepat 16 digit dan alamat terdaftar; tidak ada file KTP atau evidence type yang diunggah |
| IDENTITY-POLICY-002 | Policy instalasi lain menggunakan dokumen paspor | Policy dapat mewajibkan PASSPORT + negara penerbit tanpa NIK/alamat KTP; schema Core tidak mengunci kebutuhan NUN |
| IDENTITY-POLICY-003 | Migration alamat peserta dari `ktp_address_ciphertext` legacy ke `registered_address_ciphertext` canonical | Nilai ciphertext dipertahankan byte-for-byte dan tetap terenkripsi; intake version 0 tetap dapat dibaca; tidak ada data alamat yang dihapus/diisi rekaan; rollback otomatis tidak menurunkan schema dan migration bersifat forward-only |
| IDENTITY-BACKFILL-001 | Backfill record legacy dengan ciphertext opaque | Jenis dokumen tidak boleh disimpulkan dari ciphertext yang tidak dapat dibaca; backfill hanya boleh memakai provenance yang dapat dibuktikan dan policy instalasi yang berlaku |
| IDENTITY-EVIDENCE-001 | Claim evidence identitas pada instalasi yang memang mensyaratkannya | Evidence generik tetap di Restricted Evidence, terikat pada peserta+Booking+slot yang tepat; tidak aktif pada checkout NUN V1 dan tidak dapat dialihkan ke MediaAsset |
| BKG-PRIVATE-ACCESS | Request dibuat, Offer diterbitkan, dibaca, diterima/ditolak | Cookie `PublicPrivateTripRequestAccessGrant` yang valid dapat membaca Offer SENT milik Request tersebut; locator saja tidak mengotorisasi; grant hash-only, scope satu Request, expiry/revocation ditegakkan; tidak ada akun/OTP/magic link/intake link |
| BKG-PRIVATE-REQUEST-007 | Admin menutup Request dengan target status yang diizinkan lifecycle | Hanya SUBMITTED→CLOSED, UNDER_REVIEW→CANCELLED/CLOSED, atau OFFERED→CANCELLED/CLOSED; alasan dan actor tercatat; target invalid/terminal ditolak |
| BKG-PRIVATE-REQUEST-008 | Request close/cancel berhadapan dengan Offer acceptance atau mutasi Offer | Parent Request lock menserialisasi; tepat satu operasi menang; tidak ada Booking, Departure, PaymentObligation, atau GROUP allocation parsial bila closure menang |
| BKG-PRIVATE-REQUEST-009 | Request ditutup saat memiliki satu atau lebih active access grant dan Offer DRAFT/SENT | Semua grant aktif dicabut dan seluruh Offer DRAFT/SENT menjadi WITHDRAWN dalam transaksi yang sama; AuditEvent/Outbox wajib atomik; kegagalan membuat closure, revocation, dan withdrawal rollback bersama |
| BKG-PRIVATE-REQUEST-010 | Close request di-replay dengan Idempotency-Key atau expectedUpdatedAt stale | Replay identik mengembalikan hasil pertama; payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`; stale version ditolak; tidak ada event/grant revocation ganda |
| PAY-EXCEPTION | Nominal/tahap pembayaran tidak cocok atau dana diterima di luar kewajiban | Receipt tercatat sebagai PaymentException; tidak membuat PaymentTransaction atau mengonfirmasi Booking otomatis; resolusi Admin diaudit dan idempoten |
| PAY-EXCEPTION-001 | Receipt berasal dari webhook dengan signature valid atau rekonsiliasi bank/provider yang diverifikasi Admin | Sumber tidak tepercaya ditolak; browser/client tidak dapat membuat fakta penerimaan dana |
| PAY-EXCEPTION-002 | Provider mengirim event/reference yang sama berulang atau paralel | UNIQUE provider event/reference dan idempotency mencegah PaymentException duplikat |
| PAY-EXCEPTION-003 | Receipt underpayment, overpayment, tahap/referensi tidak cocok | PaymentException dicatat; tidak membuat PaymentTransaction, tidak melunasi obligation, dan tidak mengonfirmasi Booking otomatis |
| PAY-EXCEPTION-004 | Beberapa receipt exception digabung untuk memenuhi satu tahap | Hanya total tepat sebesar nominal tahap dapat diaplikasikan; satu PaymentTransaction agregat dibuat atomik bersama alokasi peserta dan seluruh aplikasi receipt |
| PAY-EXCEPTION-005 | Jumlah aplikasi pada satu PaymentException melampaui received_amount | Transaksi ditolak; total aplikasi per receipt tidak pernah melebihi dana diterima |
| PAY-EXCEPTION-006 | Total aplikasi ke PaymentTransaction kurang/lebih dari amount transaksi | Commit ditolak; total aplikasi per transaksi harus sama persis dengan nominal transaksi |
| PAY-EXCEPTION-007 | Callback diterima terlambat dengan provider timestamp sebelum/selepas validUntil | Klasifikasi menggunakan timestamp provider terautentikasi, bukan waktu callback diterima atau waktu dari browser |
| PAY-EXCEPTION-008 | Receipt untuk Booking EXPIRED/CANCELLED atau capacity allocation RELEASED | Tidak ada reaktivasi/aplikasi otomatis; pemulihan hanya melalui use case Admin yang memeriksa dan mengalokasikan kapasitas secara atomik |
| PAY-EXCEPTION-009 | Admin menyelesaikan RETURN_FUNDS | Wajib payout reference, resolved amount, reason, actor, dan proof REFUND_PROOF + RESTRICTED melalui upload intent yang terikat pada PaymentExceptionReturnPayoutAttempt sukses milik PaymentException yang sama; claim intent, finalisasi attempt, resolution, dan AuditEvent atomik; proof read terpisah dan teraudit |
| PAY-EXCEPTION-010 | Admin menutup receipt CLOSE_DUPLICATE atau CLOSE_INVALID | Penutupan hanya diterima bila tidak ada dana baru yang harus diakui; resolution menyimpan resolved_amount = 0 serta payout_attempt_id, payout_reference, dan proof_media_asset_id NULL; tidak membuat transaksi pembayaran atau payout dan tidak menjadi reconciliation cash source |
| PAY-EXCEPTION-011 | Resolusi/aplikasi receipt diulang, dikoreksi, atau dilakukan dua Admin bersamaan | Idempotency, lock order, fresh step-up, dan audit ditegakkan; ledger receipt/resolution append-only, koreksi membuat row baru |
| PAY-EXCEPTION-012 | Actor tanpa permission/scope mencoba membaca atau menyelesaikan exception; response memuat data peserta | Ditolak sesuai scope; exception tidak menyimpan PII peserta dan response memask/membatasi field sensitif |
| PAY-EXCEPTION-013 | Satu receipt exception diaplikasikan sebagian ke tahap lalu sisa dana dikembalikan, atau beberapa resolusi RETURN_FUNDS dibuat | Total kumulatif aplikasi + RETURN_FUNDS tidak melebihi `received_amount`; setiap operasi mengunci exception dan menolak over-disposition |
| PAY-EXCEPTION-014 | Aplikasi/resolusi receipt yang sama di-replay atau dua Admin memproses sisa dana secara bersamaan | Idempotency/unique source reference dan lock exception mencegah double-apply/double-return; ledger tetap append-only |
| PAY-EXCEPTION-015 | RETURN_FUNDS baru difinalisasi setelah transfer sukses | PaymentExceptionResolution menjadi canonical cash-out fact hanya setelah successful completion; proof intent terikat pada PaymentExceptionReturnPayoutAttempt yang sama dan attempt harus dimiliki exception tersebut; pending/failed attempt tidak dihitung |
| PAY-EXCEPTION-016 | Transfer RETURN_FUNDS gagal lalu dicoba ulang | Setiap attempt immutable, retry memakai attempt_number baru, tidak membuat resolution/cash-out ganda |
| PAY-EXCEPTION-017 | Reconciliation memilih PaymentException RETURN_FUNDS | Hanya finalized RETURN_FUNDS resolution dapat dipilih sebagai typed source; exception receipt/attempt ditolak |
| PAY-EXCEPTION-018 | Transfer RETURN_FUNDS belum dapat dipastikan setelah attempt dibuat | Admin dapat mengubah PENDING → UNKNOWN dengan reason, fresh step-up, dan Idempotency-Key; tidak ada resolution/cash-out; retry diblokir sampai hasil eksternal diverifikasi |
| PAY-EXCEPTION-019 | Client mencoba menyelesaikan RETURN_FUNDS dengan proofMediaAssetId langsung, intent milik exception lain, intent expired/unclean, atau intent telah di-claim | Request tanpa uploadIntentId valid ditolak; server hanya claim satu CLEAN/RESTRICTED REFUND_PROOF intent yang terikat ke attempt dan exception yang sama; claim + resolution + success atomik/idempoten |
| PAY-STAGE | Dua submission mencoba recognized transaction untuk stage yang sama | Hanya satu transaksi stage diakui |
| PAY-PLAN | FULL bersamaan dengan DEPOSIT/BALANCE | Kombinasi tidak valid ditolak |
| PAY-AGGREGATE | Booking grup 12 peserta memiliki satu PaymentObligation; DP agregat tepat 50% diverifikasi | Satu kewajiban dan transaksi provider tetap agregat per Booking; setiap transaksi yang diakui memiliki ledger alokasi nominal per peserta yang jumlahnya sama persis dengan transaksi sumber; Booking `CONFIRMED`, PaymentObligation `PARTIALLY_PAID` |
| PAY-ALLOCATION-001 | FULL/DEPOSIT/BALANCE terverifikasi pada Booking multi-peserta | Satu allocation per peserta per PaymentTransaction; jumlah seluruh allocation sama persis dengan nominal transaksi sumber; tidak ada provider transaction per peserta |
| PAY-ALLOCATION-002 | DP dan BALANCE dialokasikan berdasarkan price snapshot peserta | Porsi setiap tahap mengikuti komponen harga yang berlaku; tidak memakai harga katalog terkini atau identitas pengirim dana |
| PAY-ALLOCATION-003 | Pembagian menghasilkan sisa pembulatan minor-unit | Largest-remainder dan tie-breaker stabil berdasarkan BookingParticipant.id menghasilkan hasil deterministik; total tetap sama dengan transaksi sumber |
| PAY-ALLOCATION-004 | Add-on/komponen bersama berada pada level Booking | Komponen peserta langsung ke peserta terkait; komponen bersama dibagi proporsional terhadap subtotal peserta sebelum pembulatan; total konservatif |
| PAY-ALLOCATION-005 | Allocation menunjuk peserta, Booking, atau transaksi/currency yang tidak cocok | FK komposit dan validasi transaksi menolak cross-Booking/cross-participant/cross-currency; response tidak mengungkap NIK atau identitas pengirim |
| PAY-ALLOCATION-006 | Read allocation untuk Admin berizin | Menampilkan paid-share, remaining, adjustment net, dan sumber transaksi sesuai scope; tidak menampilkan NIK atau bukti privat secara default |
| PAY-STATUS | Belum ada pembayaran, DP terverifikasi, FULL terverifikasi, dan pelunasan BALANCE | PaymentObligation diturunkan menjadi `UNPAID` / `PARTIALLY_PAID` / `PAID` terhadap gross amount_due; lifecycle Booking tetap terpisah; collectibleBalance dihitung dari remainingAmount peserta ACTIVE dan jatuh tempo H-3 |
| PAY-BALANCE-001 | Semua peserta ACTIVE tanpa cancellation/forfeiture | collectibleBalance sama dengan gross amount_due dikurangi DP/recognized payments; BALANCE tepat sama dengan collectibleBalance |
| PAY-BALANCE-002 | H-3 worker menemukan peserta ACTIVE dengan remainingAmount > 0 | Hanya peserta tersebut menjadi FORFEITED; paid-share hangus tanpa refund, unpaid remainder tidak lagi ditagih, peserta yang telah lunas tetap ACTIVE |
| PAY-BALANCE-003 | Finance outstanding dan instruksi BALANCE setelah ada peserta FORFEITED | Keduanya memakai SUM(remainingAmount) peserta ACTIVE, bukan gross amount_due minus total transaksi; gross snapshot dan recognized cash tidak diubah |
| PAY-BALANCE-004 | Peserta CANCELLED sebelum H-3 masih memiliki unpaid remainingAmount | Unpaid share langsung dikeluarkan dari collectibleBalance; tidak ditagihkan atau dialihkan ke peserta ACTIVE lain; gross amount_due dan transaksi historis tidak berubah; instruksi BALANCE stale direvoke/supersede secara atomik |
| PAY-BALANCE-005 | Peserta CANCELLED memiliki paid-share dan pembatalan terjadi pada rentang refund H-14+, H-13..H-7, atau di bawah H-7 | Refund dihitung dari paid-share peserta terkait sesuai policy snapshot: 100%, 50%, atau 0%; tidak menggunakan total Booking |
| PAY-BALANCE-006 | Peserta membatalkan pada H-3 atau lebih dekat dengan unpaid remainingAmount | Tidak ada refund; unpaid remainder tidak ditagih; slot hangus; peserta lain tetap mengikuti kewajiban masing-masing |
| PAY-BALANCE-007 | Race keputusan cancellation peserta vs callback Midtrans BALANCE | Keduanya lock Departure → Booking → PaymentObligation dan revalidate. Jika cancellation commit lebih dulu, collectibleBalance dihitung ulang, instruksi lama direvoke/supersede, callback nominal/stage lama tidak diakui sebagai BALANCE PaymentTransaction dan masuk PaymentException/reconciliation. Jika callback commit lebih dulu dengan nominal yang masih sah, transaksi dan immutable participant allocations commit atomik; keputusan cancellation berikutnya menghitung paid-share/refund ceiling dari ledger terbaru. Tidak ada double collection, stale-instruction acceptance, atau perubahan gross obligation |
| PAY-DP-FIXED | DEPOSIT_AND_BALANCE hanya menerima nominal server-side tepat 50%; client tidak boleh mengirim persentase/nominal DP | 50.00% diterima; 49.99%, 50.01%, 99.99%, 100%, dan NULL ditolak; FULL hanya valid dengan deposit_amount NULL |
| PAY-REFUND | Dua refund approval bersamaan | Total komitmen tidak melebihi sumber dana |
| PAY-ALLOC-007 | Adjustment batch memindahkan alokasi antar peserta | Batch append-only, satu Booking/transaksi/currency, minimal dua peserta, source reference/reason/actor sama, dan SUM(amount_delta)=0 |
| PAY-ALLOC-008 | Adjustment memakai allocation dari Booking/peserta/transaksi/currency lain | FK komposit menolak tuple sumber yang tidak cocok; tidak ada row parsial |
| PAY-ALLOC-009 | Adjustment membuat saldo net peserta negatif atau total allocation berubah | Ditolak; saldo setiap peserta nonnegatif dan total net allocation tetap sama dengan transaksi sumber |
| PAY-ALLOC-010 | Adjustment mengurangi allocation di bawah source_amount Refund aktif | Ditolak bila net allocation menjadi lebih kecil daripada source commitment Refund REQUESTED/APPROVED/PROCESSING/PAID untuk peserta/transaksi yang sama |
| PAY-ALLOC-011 | Adjustment bersamaan dengan Refund approval terhadap allocation yang sama | Kedua use case memakai lock order kanonis PaymentObligation → PaymentTransaction → allocation → Refund → Refund source → adjustment; satu transaksi menang, transaksi lain menghitung ulang reservation dan ditolak bila ceiling/backing tidak cukup |
| PAY-ALLOC-012 | Adjustment di-replay atau key sama dipakai dengan payload berbeda | Key/payload sama idempoten; payload berbeda konflik; ledger adjustment lama tidak diubah atau dihapus |
| PAY-REFUND-001 | Admin membuat Refund dari pembatalan peserta | Satu Refund REQUESTED dibuat untuk BookingParticipant yang tepat; tidak ada endpoint/form refund publik; peserta lain tidak berubah |
| PAY-REFUND-002 | Request mengirim transaksi sumber yang tidak memiliki alokasi untuk peserta Refund | Ditolak; semua sumber wajib memiliki PaymentTransactionParticipantAllocation untuk peserta yang sama |
| PAY-REFUND-003 | Policy evaluation saat cancellation pada H-14+, H-13..H-7, atau H-6..H-0 | Eligible amount masing-masing 100%, 50%, atau 0% dari paid-share peserta; harga Booking bukan basis penghitungan; hanya hasil eligible > 0 yang dapat membuat Refund/source reservation |
| PAY-REFUND-004 | Refund 50% dibuat terhadap paid-share peserta pada H-13..H-7 | requested/eligible amount tepat 50% dari paid-share peserta, tidak melebihi refundable ceiling; ini partial paid-share yang ditentukan policy, bukan partial approval discretionary Admin |
| PAY-REFUND-005 | Refund memakai sumber DP dan BALANCE untuk peserta yang sama | Kedua transaksi dapat menjadi sumber; transaksi peserta lain atau Booking lain ditolak |
| PAY-REFUND-006 | Dua Refund/approval memakai source allocation peserta yang sama | source_amount kumulatif tidak melebihi sisa refundable share allocation; lock sumber mencegah over-commit |
| PAY-REFUND-007 | Refund approval menggunakan mata uang atau Booking/obligation yang tidak cocok | Ditolak oleh validasi komposit; tidak ada komitmen parsial |
| PAY-REFUND-008 | Dua approval Refund berjalan bersamaan pada obligation/source yang sama | Lock order kanonis dan ceiling atomik mencegah total komitmen melampaui pembayaran bersih dan paid-share peserta |
| PAY-REFUND-009 | Admin mencoba menyetujui nominal di bawah/di atas nominal eligible hasil policy atau ceiling | Ditolak; API tidak menerima approvedAmount; saat APPROVED approved_amount wajib sama persis dengan requested_amount hasil policy dan source reservation |
| PAY-REFUND-010 | Refund ditolak oleh Admin | Status REJECTED dan alasan/aktor tercatat; source reservation dilepas atomik; tidak ada payout attempt atau payout |
| PAY-REFUND-011 | Admin membuat payout attempt | intendedAmount harus sama persis dengan approved_amount; attempt baru memakai attempt_number unik dan external reference terikat |
| PAY-REFUND-012 | Upload bukti payout dilakukan untuk attempt tertentu | Upload intent REFUND_PROOF + RESTRICTED terikat pada attempt itu, one-time claim; tidak dapat dipakai oleh attempt/Refund lain |
| PAY-REFUND-013 | Payout attempt diselesaikan sukses dengan nominal berbeda atau tanpa payout reference/proof | Ditolak; amount harus sama dengan intendedAmount dan approved_amount, serta bukti dan payout reference wajib |
| PAY-REFUND-014 | Payout attempt gagal lalu Admin melakukan retry | Attempt gagal tetap tercatat dan bukan uang keluar; retry membuat attempt_number baru, tidak mengubah attempt lama; hanya setelah status FAILED |
| PAY-REFUND-019 | Provider timeout/hasil transfer tidak pasti | Attempt menjadi UNKNOWN; Refund tetap PROCESSING; retry baru ditolak sampai hasil eksternal dipastikan SUCCEEDED atau FAILED |
| PAY-REFUND-015 | Payout sukses dicatat atau completion sukses di-replay | Refund menjadi PAID hanya dengan satu payout tepat approved_amount; replay tidak membuat payout kedua |
| PAY-REFUND-016 | Actor membaca binary proof payout tanpa permission/scope/step-up/reason | Ditolak; pembacaan binary tercatat di AuditEvent dan metadata read tidak memberi binary access |
| PAY-REFUND-017 | Dua payout attempt berbeda untuk Refund yang sama menyelesaikan transfer sukses secara bersamaan atau payout sukses kedua diinsert | Hanya satu RefundPayout canonical dapat tercatat; UNIQUE (`refund_id`) menolak payout kedua; partial UNIQUE menahan satu attempt PENDING/UNKNOWN. Transfer tambahan yang terkonfirmasi ditutup sebagai EXTERNAL_DUPLICATE melalui RefundPayoutException VERIFIED, bukan dipalsukan sebagai FAILED/SUCCEEDED canonical |
| PAY-REFUND-018 | Refund berstatus REQUESTED dibatalkan/ditolak ketika ada operasi adjustment menunggu lock | Satu lock order menserialisasi perubahan; terminal REJECTED/CANCELLED melepas source reservation atomik dan adjustment menghitung ulang ceiling setelah lock diperoleh |
| PAY-REFUND-020 | Transfer eksternal tambahan terbukti sukses setelah RefundPayout canonical sudah tercatat | Satu RefundPayout tetap canonical; attempt terkait menjadi EXTERNAL_DUPLICATE dan RefundPayoutException VERIFIED mencatat amount/reference/time/proof; Refund tetap PAID; exceptional cash-out dihitung terpisah |
| PAY-REFUND-021 | Admin mencoba verifikasi payout exception tanpa proof REFUND_PROOF atau verifikasi bank/provider yang dapat dibuktikan | Ditolak; PENDING_REVIEW/REJECTED bukan cash-out dan tidak dapat dipilih sebagai reconciliation source |
| PAY-REFUND-022 | Duplicate provider/account/reference tuple, concurrent verification, atau replay payout exception | UNIQUE reference/attempt, row lock, Idempotency-Key, dan AuditEvent memastikan satu exception immutable; tidak ada double count atau RefundPayout kedua |
| PAY-REFUND-023 | Admin mencoba mengurangi/menaikkan nominal eligible saat approve | Request tidak menerima approvedAmount; APPROVED hanya menyimpan nilai hasil policy snapshot yang sama dengan requested_amount/source reservation; REJECTED melepas reservation atomik |
| PAY-REFUND-024 | Policy snapshot menghasilkan refund 0% pada H-1 sampai H-6 | Tidak dibuat Refund dengan nominal nol, payout attempt, atau source reservation; cancellation tetap tercatat dan hak refund = 0 |
| PAY-REFUND-025 | Policy boundary calculation pada H-14, H-13, H-7, H-6, H-1, dan H-0 | H-14=100%; H-13=50%; H-7=50%; H-6=0%; H-1=0%; H-0=0%; days_before_departure memakai selisih tanggal kalender lokal DATE(departure_at AT TIME ZONE policy_timezone) - DATE(cancellation_effective_at AT TIME ZONE policy_timezone), bukan pembagian elapsed hours/24; uji timestamp dekat tengah malam dan timezone yang berbeda; snapshot immutable terhadap perubahan policy/jadwal berikutnya |
| PAY-REFUND-026 | Refund calculation snapshot provenance/ownership dan nominal fractional-cent | Snapshot wajib mengikat policy version, Booking, peserta, Departure, departure/cancellation timestamp, timezone, calendar-days-before-departure, percentage, paid-share, eligible amount dan currency; eligible_amount harus sama dengan ROUND(paid_share_amount * refund_percentage / 100, 2) PostgreSQL NUMERIC; uji paid-share 0.01 × 50% = 0.01 dan 0.03 × 50% = 0.02; mismatch ownership, manual edit, policy version drift, atau eligible amount yang tidak cocok ditolak; 0% evaluation tidak membuat Refund/sumber/payout |
| SCH-RELEASE | Dua worker/call melepas allocation sama | Counter berkurang satu kali |
| BKG-RESCHEDULE | Dua Booking berebut slot terakhir Departure tujuan | Hanya satu sukses; source allocation tidak hilang bila gagal |
| INT-OUTBOX | Dua worker claim Outbox row sama | Satu lease aktif; redelivery aman |
| RETENTION-HOLD-CREATE-RACE | Create Legal Hold dan worker due berlomba untuk RetentionSubject sama | Keduanya mengunci subject dengan urutan konsisten; jika hold commit dahulu, DB deletion no-op; jika destructive DB commit dahulu, hold menghentikan propagation eksternal tersisa |
| RETENTION-HOLD-CLOSE-RACE | Close Legal Hold dan worker due berlomba | Close dan worker diserialisasi oleh RetentionSubject; worker melihat OPEN atau CLOSED secara konsisten; tidak ada deletion setelah hold menang |
| RETENTION-HOLD-PROPAGATION | Hold dibuat setelah DB mutation + Outbox commit tetapi sebelum object/index/cache target diproses | Consumer recheck hold dan menahan target tersisa; assignment ON_HOLD, tidak COMPLETED |
| RETENTION-MULTI-SUBJECT | Satu LegalHoldCase menautkan beberapa RetentionSubject sementara case lain/worker berjalan | Semua subject dikunci UUID menaik sebelum link write; tidak deadlock akibat urutan berbeda; batch atomic |
| RETENTION-OUTBOX-REPLAY | External target sukses lalu consumer crash sebelum ack; hold dibuat sebelum retry | Retry idempoten tidak mengulang efek; target sukses tetap tercatat; hold menghentikan target yang belum sukses |

| IAM-TOTP | Dua request memakai TOTP counter sama | Hanya satu diterima |
| IAM-RECOVERY | Dua request memakai recovery code sama | Hanya satu mengonsumsi code |
| FIN-RECON | Dua reconciliation memperebutkan ceiling sumber | Ceiling tidak terlampaui |
| IDEMPOTENCY | Dua request same key/same payload bersamaan | Satu business effect; response konsisten |

## Rangkaian pengujian penerimaan terperinci SG-001

Checkout runtime belum dinyatakan siap hanya karena persistence M1A–M1D tersedia pada `main`. Sebelum rilis runtime Booking, jalankan pengujian PostgreSQL/API/keamanan berikut. Pengujian ini tidak mencakup upload KTP atau bukti pembayaran pelanggan; pengujian Media Runtime dan proof finansial berada pada suite SG-008/Payment terpisah.

- Context harus terikat pada target yang benar: Open Trip ke Departure, Private Trip ke Offer yang diterima; context expired/revoked/completed, cookie salah, Origin/CSRF salah, dan slot lintas context ditolak.
- Slot peserta duplikat/hilang, urutan kartu UI berubah, jumlah slot tidak sama dengan `participantCount`, atau peserta wajib tidak lengkap harus ditolak sebelum commit.
- Satu Booker-level attestation wajib mencakup seluruh array peserta; tidak ada attestation individual, guardian flow, OTP, participant self-confirmation, atau intake link.
- NIK harus berupa string 16 digit sebelum enkripsi; NIK plaintext tidak boleh muncul pada database, log, audit, APM, atau error response. Nomor telepon dinormalisasi dan tanggal lahir disimpan sebagai date-only.
- Usia minimal 17 tahun dihitung oleh backend pada waktu checkout; gender menggunakan controlled code `MALE`/`FEMALE`; alamat terdaftar diketik dan dienkripsi. Validasi otoritatif tetap berada di backend.
- Checkout NUN V1 tidak membuat upload intent, temporary upload, `KTP_FRONT`, `RestrictedEvidenceRecord` identitas, scanner job, atau `PAYMENT_PROOF`. Endpoint/payload yang mencoba mengaitkan bukti identitas atau bukti pembayaran pelanggan harus ditolak atau tidak tersedia.
- Booking, Booker, peserta, snapshot harga/terms/refund policy, CapacityAllocation, PaymentObligation, checkout context completion, PublicBookingAccessGrant, history, audit, Outbox, dan idempotency harus commit atomik.
- Dua request checkout bersamaan dengan idempotency key/payload yang sama hanya membuat satu Booking dan satu alokasi kapasitas; key sama dengan payload berbeda menghasilkan conflict. Retry setelah response hilang mengembalikan hasil pertama.
- Penerimaan Private Trip Offer memakai grant Request dan checkout context yang terikat pada Offer yang tepat; dua acceptance bersamaan hanya menghasilkan satu konversi Offer, Booking, dan GROUP allocation.
- Rollback setelah penulisan peserta, allocation, PaymentObligation, BookingStatusHistory, grant, audit/Outbox, atau idempotency tidak boleh meninggalkan state parsial, attendance row, atau evidence/upload identitas.
- Baris legacy intake version 0 tetap dapat dibaca tanpa backfill PII rekaan; Booking V1 baru wajib menggunakan intake version 1 dan seluruh field peserta wajib yang telah disepakati.
## SG-003 — cakupan PRE_TRIP yang disederhanakan

Skenario lama SG003-PREP-001..019 tidak lagi berlaku. V1 tidak memiliki DeparturePreparation, CRUD checklist PRE_TRIP, readiness state, evidence center, atau gerbang readiness wajib.

| Skenario | Lapisan | Hasil yang diharapkan |
|---|---|---|
| SG003-OPS-001 — tidak bergantung pada PRE_TRIP readiness | API + integrasi | TripExecution dapat dimulai tanpa record Preparation/READY PRE_TRIP |
| SG003-OPS-002 — tidak ada route persiapan PRE_TRIP | API/keamanan | Tidak tersedia route untuk membuat, membaca, memperbarui, menyatakan ready, atau membuka kembali Preparation |
| SG003-OPS-003 — cakupan checklist | API + PostgreSQL | ChecklistRecord eksekusi hanya digunakan untuk ON_TRIP/POST_TRIP; panduan perlengkapan PRE_TRIP tetap menjadi konten editorial CMS |
| SG003-OPS-004 — batas Restricted Evidence generik | Keamanan/API | Jika diaktifkan oleh policy instalasi, Restricted Evidence menggunakan storage dan permission terpisah; checkout NUN V1 tidak mengunggah KTP/evidence identitas dan evidence tidak dapat diakses melalui CMS Media |

## SG-004 — roster kru Departure sederhana

Skenario lama SG004-CREW-001..023 untuk lifecycle planned/actual, penegakan overlap/buffer, katalog role, dan handoff atomik tidak lagi berlaku.

| Skenario | Lapisan | Hasil yang diharapkan |
|---|---|---|
| SG004-ROSTER-001 — cakupan baca roster | API + otorisasi | Admin hanya dapat membaca roster pada tenant/Departure yang berada dalam cakupan izinnya |
| SG004-ROSTER-002 — menambah entri roster | API + PostgreSQL | CrewProfile aktif dan role label yang tidak kosong menghasilkan satu entri roster Departure |
| SG004-ROSTER-003 — mengubah/menghapus entri roster | API + audit | Perubahan/penghapusan oleh aktor berizin tersimpan dan tercatat dalam audit administratif; tidak ada state machine lifecycle assignment |
| SG004-ROSTER-004 — kru nonaktif | API + PostgreSQL | CrewProfile nonaktif tidak dapat ditambahkan ke roster |
| SG004-ROSTER-005 — privasi | API/keamanan | Response roster tidak pernah mengekspos phone_private; akses kontak privat memerlukan otorisasi dan audit terpisah |
| SG004-ROSTER-006 — snapshot riwayat dan independensi eksekusi | API + PostgreSQL | Departure History menyimpan snapshot display name/role label; roster kosong/belum dikonfirmasi tidak menghalangi TripExecution dan tidak ada handoff otomatis |
| SG004-ROSTER-007 — optimistic concurrency | API + PostgreSQL | Update tanpa `expectedVersion` ditolak; versi stale menghasilkan konflik tanpa menimpa perubahan terbaru; versi sukses bertambah tepat satu |
| SG004-ROSTER-008 — idempotency create/update/delete | API + PostgreSQL | Replay Idempotency-Key/payload sama untuk POST/PUT/DELETE tidak menggandakan efek atau AuditEvent; key sama dengan payload berbeda menghasilkan conflict; update tetap memeriksa `expectedVersion` |
| SG004-ROSTER-009 — permission dan resource scope | API/keamanan | NUN V1 memakai database terisolasi per instalasi; permission bersifat installation-scoped, tanpa per-user Departure ACL. Semua read/mutation wajib mengikat `departureId` secara eksplisit; update/delete juga mengikat `entryId` pada Departure yang sama. Unknown Departure atau entry lintas-Departure ditolak. |
| SG004-ROSTER-010 — role label uniqueness dan active profile race | PostgreSQL concurrency | Normalisasi `lower(btrim(roleLabel))` mencegah entri aktif duplikat; penambahan/pergantian profil mengunci dan memvalidasi CrewProfile ACTIVE sehingga race deactivation tidak menghasilkan assignment invalid |
| SG004-ROSTER-011 — deactivation dengan roster aktif | API + PostgreSQL concurrency | Deaktivasi CrewProfile ditolak dengan `CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES` selama masih ada roster aktif; setelah Admin menghapus seluruh entri, deactivation dapat commit; race add/change roster vs deactivate diserialisasi oleh lock CrewProfile dan tidak meninggalkan referensi aktif ke profil nonaktif |

### CrewProfile administrative lifecycle acceptance tests

| ID | Area | Acceptance criteria |
|---|---|---|
| CREW-PROFILE-001 — CRUD authorization and idempotency | API + PostgreSQL | Create/update/deactivate require installation-scoped `crew.manage` and `Idempotency-Key`; update additionally requires `expectedVersion`; exact replay returns first result without duplicate AuditEvent; same key/different payload conflicts; stale version conflicts without overwriting latest profile; unknown profile IDs are denied |
| CREW-PROFILE-002 — private contact isolation | API/keamanan | `GET /admin/crew` and roster responses mask/omit `phonePrivate`; only `GET /admin/crew/{crewProfileId}/private-contact` with installation-scoped `crew.pii.read`, exact `departureId`, reason, and active `DepartureCrewRosterEntry` for that Departure may return private phone; access writes AuditEvent; deny missing permission/reason, inactive/no roster link, or mismatched Departure |

## 6. Rangkaian pengujian autentikasi dan otorisasi

### 6.1 Login, MFA challenge, recovery, logout, dan current-user acceptance

#### Login

- **IAM-LOGIN-001 — active credentials:** User ACTIVE dengan kredensial valid memperoleh session server-side dan cookie HttpOnly; token tidak berada pada response body, URL, atau log.
- **IAM-LOGIN-002 — invalid credentials:** password salah atau akun tidak ditemukan menghasilkan response generik yang tidak mengungkap keberadaan akun; tidak ada session baru.
- **IAM-LOGIN-003 — inactive account:** INVITED, SUSPENDED, DISABLED, atau status tidak dikenal tidak memperoleh full session; tidak ada jalur yang melewati invitation atau lifecycle.
- **IAM-LOGIN-004 — MFA challenge boundary:** bila policy mewajibkan MFA, login hanya membuat session MFA_PENDING; tidak ada effective Admin permission atau data Admin sampai challenge berhasil.
- **IAM-LOGIN-005 — session and audit atomicity:** session creation dan AuditEvent mengikuti transaction boundary; kegagalan audit tidak meninggalkan session autentikasi yang tidak tercatat.
- **IAM-LOGIN-006 — durable abuse control:** percobaan login lintas instance berbagi rate-limit bucket account/IP yang sama; limit dan outage mengikuti fail-closed policy tanpa account enumeration.

#### MFA login challenge

- **IAM-MFA-LOGIN-001 — valid TOTP promotion:** matched TOTP pada credential aktif mempromosikan session MFA_PENDING yang sama menjadi full session; tidak membuat session kedua.
- **IAM-MFA-LOGIN-002 — challenge-only access:** MFA_PENDING hanya dapat memanggil endpoint TOTP/recovery challenge yang diizinkan; Admin API biasa ditolak.
- **IAM-MFA-LOGIN-003 — invalid TOTP:** kode invalid atau credential tidak verified/revoked ditolak tanpa promosi session.
- **IAM-MFA-LOGIN-004 — expired challenge:** challenge melewati TTL ditolak dan tidak dapat dipromosikan walaupun TOTP valid.
- **IAM-MFA-LOGIN-005 — inactive user recheck:** User yang menjadi SUSPENDED/DISABLED setelah password login tidak dapat menyelesaikan challenge.
- **IAM-MFA-LOGIN-006 — counter replay:** matched counter yang sudah dikonsumsi atau lebih lama dari counter tersimpan ditolak.
- **IAM-MFA-LOGIN-007 — atomic promotion and audit:** konsumsi counter, promosi auth level/session, cookie rotation, dan AuditEvent atomik; audit/transaction failure tidak menghasilkan promosi parsial.
- **IAM-MFA-LOGIN-008 — concurrent challenge:** dua koneksi PostgreSQL independen yang memakai credential/counter sama menghasilkan paling banyak satu promosi sukses.

#### MFA recovery login

- **IAM-MFA-RECOVERY-001 — valid single-use code:** recovery code unused milik User yang benar mempromosikan MFA_PENDING session dan dikonsumsi atomik.
- **IAM-MFA-RECOVERY-002 — reused code:** code yang telah dikonsumsi/revoked atau tidak dikenal ditolak; tidak mempromosikan session.
- **IAM-MFA-RECOVERY-003 — ownership isolation:** recovery code User A tidak dapat menyelesaikan challenge User B, termasuk bila kedua request berlangsung bersamaan.
- **IAM-MFA-RECOVERY-004 — session and account state:** expired/revoked MFA_PENDING session atau User non-ACTIVE tidak dapat menggunakan recovery code.
- **IAM-MFA-RECOVERY-005 — atomic consume/promotion:** konsumsi code, promosi session, cookie rotation, dan AuditEvent berada pada satu transaction boundary.
- **IAM-MFA-RECOVERY-006 — concurrent single use:** dua koneksi independen yang memakai recovery code sama menghasilkan tepat satu sukses dan satu penolakan; final DB state memiliki satu consumption.

#### Logout dan current-user

- **IAM-SESSION-LOGOUT-001 — valid logout:** logout mencabut session aktif dan menghapus cookie; token/session lama ditolak pada request berikutnya.
- **IAM-SESSION-LOGOUT-002 — optional/invalid session:** logout tanpa session atau dengan cookie invalid tetap mengembalikan hasil aman dan clear-cookie; tidak membuat session atau mengungkap status session lain.
- **IAM-SESSION-LOGOUT-003 — idempotent logout and audit:** replay logout tidak menghidupkan session atau menggandakan state transition; audit mengikuti outcome contract dan tidak memuat token.
- **IAM-ME-001 — full-session profile:** session aktif mengembalikan profil minimum dan effective permission codes terkini; tidak mengembalikan password/hash, session token, MFA secret, recovery code, atau PII yang tidak diperlukan.
- **IAM-ME-002 — unauthenticated session:** anonymous, expired, revoked, atau User non-ACTIVE menerima 401 tanpa user/permission data.
- **IAM-ME-003 — MFA_PENDING response:** challenge session tidak memperoleh Admin profile/permission yang dapat dipakai untuk mengakses modul terlindungi.
- **IAM-ME-004 — authorization freshness:** perubahan status User atau revoke permission tercermin pada request berikutnya; cache stale tidak mempertahankan hak akses.

#### MFA enrollment dan step-up lifecycle

- **IAM-MFA-LIFECYCLE-001 — enrollment ownership:** enrollment hanya dapat dimulai oleh User ACTIVE pada full session miliknya sendiri; target User ID tidak diterima.
- **IAM-MFA-LIFECYCLE-002 — pending credential:** enrollment awal membuat credential belum verified; credential pending tidak dapat dipakai untuk login challenge atau step-up.
- **IAM-MFA-LIFECYCLE-003 — one-time secret disclosure:** TOTP secret/otpauth URI hanya ditampilkan pada response enrollment yang sah satu kali dan tidak masuk DB plaintext, log, AuditEvent, Outbox, atau telemetry.
- **IAM-MFA-LIFECYCLE-004 — invalid enrollment code:** kode verifikasi invalid/expired tidak mengaktifkan credential dan tidak mengonsumsi state yang tidak terkait.
- **IAM-MFA-LIFECYCLE-005 — verified enrollment:** kode valid mengaktifkan credential dan menyimpan encrypted secret; status verified dan AuditEvent commit atomik.
- **IAM-MFA-LIFECYCLE-006 — enrollment counter consumption:** matched counter pada enrollment confirmation langsung dikonsumsi sehingga kode yang sama tidak dapat dipakai ulang untuk login atau step-up.
- **IAM-MFA-LIFECYCLE-007 — credential uniqueness:** enrollment tidak membuat dua credential aktif tanpa replacement policy yang eksplisit; duplicate/concurrent enrollment ditolak secara konsisten.
- **IAM-MFA-LIFECYCLE-008 — transaction rollback:** kegagalan penyimpanan credential, counter, atau AuditEvent tidak meninggalkan credential aktif/verified parsial.
- **IAM-MFA-LIFECYCLE-009 — same-session step-up:** step-up hanya memperbarui freshness pada full session saat ini; bukti MFA dari session lain atau recovery-code login tidak memenuhi guard.
- **IAM-MFA-LIFECYCLE-010 — freshness expiry:** operasi yang memerlukan step-up menolak freshness yang missing, expired, revoked, atau melampaui batas server-side.
- **IAM-MFA-LIFECYCLE-011 — step-up anti-replay:** matched TOTP counter hanya dapat dikonsumsi sekali lintas enrollment/login/step-up; counter lama tidak diterima.
- **IAM-MFA-LIFECYCLE-012 — durable rate limit:** enrollment, verify, recovery, dan step-up mengikuti durable account/session/IP limits lintas instance; DB outage tidak membuat endpoint unlimited.

Setiap Admin endpoint harus memiliki:
- Anonymous → 401.
- Invalid/expired/revoked session → 401.
- User non-ACTIVE → deny dan session revocation behavior.
- Authenticated tanpa permission → 403.
- Permission benar tetapi resource scope salah → deny tanpa resource enumeration.
- Cross-module privilege denial (CMS → Finance, Finance → Payment write, Payment verify → refund payout).
- Missing/stale step-up untuk operasi yang diwajibkan → deny.
- CSRF/Origin matrix untuk cookie mutation, termasuk Origin absent, Referer absent, allowlisted, non-allowlisted, malformed, dan cross-site.
- Durable rate limit across multiple application instances untuk login/MFA/recovery/step-up dan public anti-abuse.
- Session revocation setelah suspend/disable/password change; MFA credential replacement hanya boleh mencabut seluruh session melalui Admin-assisted recovery yang kelak disetujui policy gate IAM-019, bukan melalui self-service recovery-code rotation.
- MFA TOTP replay dan recovery single-use.
- Audit success/denial/failure sesuai event contract.

Public endpoint harus menguji tidak ada akses draft/preview, participant PII, private evidence, Admin Finance, AuditEvent, Restricted Evidence, dan Booking lain.



## 7. Rangkaian pengujian perlindungan data dan audit

- Password, session token, MFA secret, recovery code, provider secret, full NIK, evidence binary dan PII tidak muncul pada log, error response, AuditEvent metadata, Outbox payload atau test snapshots.
- Field allowlist diuji dengan seeded sensitive values untuk mendeteksi kebocoran.
- Default participant response masked/minimal; full identity membutuhkan explicit permission, purpose, step-up dan audit.
- Restricted Evidence dan bukti pembayaran/refund/lampiran keuangan hanya disimpan pada private storage; tidak ada public URL atau unsigned permanent URL. Upload bukti memakai authorization singkat yang terikat pada purpose dan resource. Tidak ada upload KTP atau upload authorization identitas pada checkout NUN V1.
- Scanner unavailable/error tidak fail-open; hanya CLEAN evidence yang dapat di-claim.
- SQL rollback tidak meninggalkan BookingParticipant, Booking, PaymentObligation, CapacityAllocation, access grant, atau Outbox parsial. Checkout identitas tidak membuat upload intent atau evidence claim.
- Cleanup menghapus expired unclaimed objects secara idempotent dan tidak pernah menghapus CLAIMED/Legal Hold evidence.
- Jika instalasi mengaktifkan Restricted Evidence generik, search, metadata read, dan file read diuji sebagai permission terpisah; role tanpa grant ditolak. Capability ini tidak diaktifkan pada NUN V1.
- Pada instalasi yang mengaktifkannya, evidence search selalu subject-scoped; tidak ada global listing, pencarian NIK, atau bulk export secara default.
- File read Restricted Evidence yang diaktifkan memerlukan fresh step-up, purpose/reason, short-lived access, dan AuditEvent; signed URL/storage key tidak masuk log.
- CMS/MediaAsset list/attach/delivery tidak dapat membaca atau mengaitkan RestrictedEvidenceRecord generik. NUN V1 tidak membuat RestrictedEvidenceRecord KTP.
- AuditEvent append-only: UPDATE/DELETE ditolak oleh DB trigger/runtime grants.
- Sensitive read/disclosure audit terjadi sebelum/bersama disclosure; audit failure fail-closed.
- Data erasure/anonymization tidak menghapus financial records yang masih memiliki retention basis; Legal Hold mencegah deletion pada subject terkait.

## 8. Rangkaian pengujian CMS, Catalog, dan Media

- Draft edit tidak mengubah public revision.
- Preview memerlukan permission dan tidak masuk public cache.
- Publish menggunakan expected revision; concurrent publish menghasilkan satu pemenang.
- Unpublish menghentikan public visibility tetapi menyimpan history.
- Media upload melalui quarantine dan scan; unscanned/rejected media tidak dapat dipublikasikan.
- MediaAsset purpose immutable dan scoped; CMS_CONTENT hanya dapat diakses CMS, CATALOG_CONTENT hanya oleh Catalog, dan tidak satu pun dapat list/attach Payment, Refund, atau Expense assets.
- Public delivery mensyaratkan CMS_CONTENT untuk Page/SiteConfiguration/TeamMemberProfile atau CATALOG_CONTENT untuk TravelProduct, visibility PUBLIC, scan CLEAN, published relation valid, dan storage_deleted_at IS NULL.
- RestrictedEvidenceRecord generik tidak memiliki MediaAsset association dan tidak dapat muncul pada CMS media search; NUN V1 tidak mengaktifkan penyimpanan foto KTP.
- `main` memiliki sepuluh MediaAsset association/reference paths dan enam purpose-association triggers. Baseline SG-008 sebelum Team Directory memiliki sembilan paths dan 13 trigger yang diperiksa catalog assertion: lima purpose-association, tiga asset/upload-intent lifecycle/immutability/visibility, tiga financial-claim, dan dua deferred integrity/claimed-source constraint triggers. Team Directory menambah path dan trigger purpose-association keenam; trigger lifecycle/pointer/publication Team dihitung terpisah. Typed `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS sudah tersedia melalui M3B pada `main` dan bukan purpose-association trigger baru. Pembacaan binary bukti payment/refund/exception/expense memerlukan permission dan resource scope masing-masing.
- Target MediaAssetUploadIntent harus cocok dengan Booking/RefundPayoutAttempt/PaymentExceptionReturnPayoutAttempt/Expense; `REFUND_PROOF` untuk PaymentExceptionReturnPayoutAttempt hanya dapat di-claim pada payout attempt yang dimiliki exception yang sama dan difinalisasi sebagai RETURN_FUNDS; intent keuangan tidak dapat di-claim dua kali atau dipasang ke resource lain; intent CMS/Catalog tetap dibatasi pada purpose masing-masing.
- Migration melakukan backfill satu intent CLAIMED per sumber keuangan legacy; asset CMS/Catalog legacy boleh tetap tanpa intent; reuse keuangan dalam purpose yang sama dipisah per record sumber.
- Expiry otorisasi upload memblokir upload terlambat; setelah object diverifikasi UPLOADED, expiry otorisasi saja tidak memblokir claim; cleanup menunggu uploaded_at + masa tenggang dan memastikan tidak ada asosiasi/Legal Hold.
- **MEDIA-CLEANUP-001 — state/schema parity:** cleanup hanya menerima EXPIRED/REVOKED intent; reservation atomik mengubahnya menjadi DELETING dengan delete_reserved_at; retry mempertahankan DELETING; konfirmasi exact-version absence mengubahnya menjadi DELETED dengan deleted_at dan MediaAsset.storage_deleted_at; state/timestamp CHECK dan transition trigger menolak kombinasi tidak valid.
- **MEDIA-CLEANUP-003 — unified lock order:** concurrent upload completion, Expense/Refund claim, CMS/Catalog association, orphan cleanup, Finance archive reservation, and Legal Hold create/release use the documented lock orders; assert no reverse-order deadlock, no writer can bypass MediaAsset FOR UPDATE, and every committed pre-reservation association appears in the snapshot.
- **MEDIA-CLEANUP-004 — irreversible reservation/retry:** once MediaAsset.storage_delete_reserved_at and Outbox reservation commit, reject cancellation/claim/association; ambiguous provider response retains intent DELETING and both reservation markers; retry targets the same pinned object version; only confirmed exact-version absence may set DELETED/storage_deleted_at; restore cannot clear either marker.
- **MEDIA-CLEANUP-005 — Legal Hold delete-start boundary:** a hold committed before storage_delete_started_at prevents destructive I/O; a hold created during archive copy is detected after copy and preserves both copies; final hold check and delete-start marker serialize with hold creation; a later hold preserves verified archive and prevents any subsequent destructive target; missing/ambiguous legacy hold mapping is quarantine/no-action.
- **MEDIA-CLEANUP-002 — claim/association/hold race:** claim atau CMS/Catalog association yang commit lebih dahulu membuat cleanup reservation gagal; reservation DELETING untuk orphan cleanup yang commit lebih dahulu menolak claim/association/read/delivery; Finance archive reservation tetap mengizinkan source-scoped proof read dari exact pinned live object sampai storage_delete_started_at, lalu hanya dari VERIFIED archive; CLAIMED Finance evidence tidak pernah masuk orphan cleanup; Legal Hold aktif atau tidak dapat diverifikasi membuat cleanup no-action/quarantine.
- Reuse asset lintas purpose ditolak; migration preflight menandai asset ambigu/tidak terasosiasi dan split-copy mempertahankan checksum serta idempotency.
- Slug collision/redirect diuji.
- Package A/B/C maximum 3; code unique per product; inactive package tidak dapat dipesan.
- Inclusion vs add-on arithmetic benar dan snapshot tidak berubah setelah master edit.
- Meeting Point dan itinerary compatibility eksplisit; tidak ada implicit wildcard.

### CAT-ITINERARY — acceptance tests

- **CAT-ITINERARY-001 — create variant scope:** create hanya berhasil bila TravelProduct ada dan PricePackage dimiliki product yang sama; `duration_days > 0`; relasi composite product/package tetap konsisten. Package milik product lain ditolak tanpa row parsial.
- **CAT-ITINERARY-002 — day/item integrity:** setiap day memiliki `day_number > 0` dan unik dalam variant; setiap item memiliki `sort_order >= 0` dan tetap berada di day/variant pemiliknya. Duplicate day number, nilai invalid, atau foreign child ID ditolak dan transaksi tidak meninggalkan tree parsial.
- **CAT-ITINERARY-003 — optimistic update:** PUT memerlukan `expectedUpdatedAt`; update dengan versi terkini berhasil, sedangkan versi stale menghasilkan conflict deterministik. Penggantian tree days/items bersifat atomik dan tidak menimpa perubahan concurrent; stale expectedUpdatedAt returns HTTP 409 `REVISION_CONFLICT`.
- **CAT-ITINERARY-004 — read/manage authorization:** `catalog.itinerary.read` hanya dapat membaca variant dalam product/package scope; permission read tidak memberi hak create/update/deactivate. Actor di luar product scope menerima deny tanpa membocorkan resource.
- **CAT-ITINERARY-005 — Meeting Point compatibility:** mapping Departure Open Trip hanya menerima Meeting Point yang diizinkan PricePackage dan itinerary variant yang cocok dengan TravelProduct serta PricePackage Departure. Ketidakcocokan ditolak dengan domain error yang sesuai; tidak ada implicit wildcard; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`; incompatible variant returns HTTP 422 `ITINERARY_INCOMPATIBLE`.
- **CAT-ITINERARY-006 — configuration versus booking gate:** `itinerary_variant_id` boleh NULL selama konfigurasi Departure Meeting Point, tetapi Booking tidak dapat dibuat dari mapping yang belum memiliki itinerary variant wajib. Setelah variant valid dipilih, mapping dapat dipakai sesuai scope product/package.
- **CAT-ITINERARY-007 — deactivation and historical references:** deactivate menandai variant tidak aktif dan tidak menghapus variant/day/item atau referensi historis. Variant nonaktif tidak dapat dipilih untuk konfigurasi/Booking baru; Booking dan Departure History lama tetap mempertahankan snapshot yang telah disimpan.
- **CAT-ITINERARY-008 — snapshot isolation:** Open Trip Booking membekukan itinerary dari Departure + Meeting Point yang dipilih; edit/deactivate master variant setelah commit tidak mengubah snapshot Booking. Itinerary khusus Private Trip tetap berasal dari immutable Offer snapshot dan tidak dipaksa menjadi ItineraryVariant katalog publik.

- Price calculation decimal/currency dan tamper resistance.
- Template registry rejects unknown template/field/schema versions; templateVersion remains compatible with published revisions.
- Page draft optimistic concurrency and partial unique one-draft invariant are enforced.
- Publikasi memvalidasi revision yang diharapkan, asosiasi media CLEAN/PUBLIC, dan pointer owner; pada publikasi bersamaan hanya satu request yang boleh berhasil.
- Audit/outbox failure rolls back publication; consumer failure retries without reverting committed publication.
- Navigation/FAQ source edits do not alter public output until SiteConfiguration snapshot publish.
- Media upload uses private quarantine, server-side object verification, authenticated scan; client cannot set CLEAN.
- Gallery source records do not expose standalone public endpoint; only published revision associations render.
- CMS static Page and Catalog TravelProduct ownership are tested; CMS cannot write Catalog-owned tables.

### CAT-PUBLIC — acceptance tests

- **CAT-PUBLIC-001 — destination list publication filter:** `GET /public/destinations` hanya mengembalikan destination yang dipublikasikan; draft/inactive/unpublished tidak bocor.
- **CAT-PUBLIC-002 — destination detail relation isolation:** `GET /public/destinations/{slug}` hanya mengembalikan related products yang juga published; draft relation dan internal editing fields tidak ikut.
- **CAT-PUBLIC-003 — product card publication:** `GET /public/travel-products` hanya menampilkan product dengan published revision dan package yang dapat dipesan; participation type dan experience label berasal dari data publik yang tervalidasi.
- **CAT-PUBLIC-004 — safe starting price:** harga mulai hanya ditampilkan bila dapat dihitung dari package/policy yang valid dan terpublikasi; tidak ada seed price, angka contoh, atau nilai nol palsu ketika harga belum dikonfigurasi.
- **CAT-PUBLIC-005 — published snapshot source:** `GET /public/travel-products/{slug}` membaca complete published revision snapshot; tidak melakukan join ke mutable editing records untuk response. Edit draft tidak mengubah output sampai publish berhasil.
- **CAT-PUBLIC-006 — catalog media delivery:** media publik harus CATALOG_CONTENT + CLEAN + PUBLIC + terasosiasi pada TravelProductRevision published dengan usageRole valid; CMS_CONTENT, private, pending-scan, rejected, detached, atau stale-revision asset tidak pernah dideliver.
- **CAT-PUBLIC-007 — package/itinerary compatibility:** detail publik menyajikan package/inclusion/itinerary dari published product snapshot, bukan membaca ulang status master mutable. Booking baru tetap hanya dapat memilih package/itinerary aktif dan kompatibel dengan Departure/Meeting Point; perubahan/deaktivasi master tidak menulis ulang snapshot publik atau Booking historis sebelum revision baru dipublikasikan.
- **CAT-PUBLIC-008 — public data minimization:** response publik tidak memuat draft metadata, internal IDs yang tidak perlu, storage key, private URL, payment/refund/expense evidence, participant PII, atau data Admin.
### PRICE-CALC — acceptance tests

- **PRICE-CALC-001 — package slot uniqueness:** satu TravelProduct hanya dapat memiliki maksimum tiga slot package berkode A/B/C; code unik per product. Percobaan slot keempat atau duplikasi code ditolak secara deterministik; fourth/duplicate package slot returns HTTP 409 `PACKAGE_SLOT_LIMIT`.
- **PRICE-CALC-002 — package bookability:** package yang belum dipublikasikan, inactive, atau berada di luar masa berlaku tidak ditampilkan sebagai pilihan publik dan ditolak saat Booking; label A/B/C tidak menyiratkan urutan harga atau tier; inactive/unpublished/out-of-validity package returns HTTP 422 `PACKAGE_NOT_BOOKABLE`.
- **PRICE-CALC-003 — participant bounds:** jumlah peserta harus memenuhi `minParticipants` dan `maxParticipants` package; nilai di luar batas ditolak sebelum kapasitas/payment dibuat.
- **PRICE-CALC-004 — inclusion versus add-on:** PackageInclusion adalah bagian dari harga paket dan dibekukan pada Booking snapshot; tidak diperlakukan sebagai AddOn berbayar atau dihitung dua kali. Perubahan inclusion master tidak mengubah Booking lama.
- **PRICE-CALC-005 — Meeting Point eligibility:** Meeting Point hanya valid untuk package bila ada row PackageMeetingPointPrice yang cocok; ketiadaan row menolak pilihan walaupun MeetingPoint master aktif; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`.
- **PRICE-CALC-006 — full-price override and currency:** `fullPriceOverride` menggantikan harga penuh package, bukan menjadi surcharge; NULL memakai `price_packages.base_amount`. Currency row harus sama dengan currency package; mismatch ditolak; currency mismatch returns HTTP 422 `CURRENCY_MISMATCH`.
- **PRICE-CALC-007 — Departure Meeting Point adjustment:** default `price_adjustment` adalah nol. Nilai non-zero tidak boleh ditafsirkan otomatis sebagai per-peserta atau per-Booking; quote harus gagal dengan `PRICE_CONFIGURATION_INCOMPLETE` sampai basis penerapan eksplisit tersedia dalam konfigurasi/policy; unconfigured non-zero adjustment basis returns HTTP 422 `PRICE_CONFIGURATION_INCOMPLETE`.
- **PRICE-CALC-008 — AddOn ownership and scope:** AddOn hanya dapat dipetakan ke TravelProduct yang sah sebagai layanan pelengkap perjalanan; mapping lintas product/currency ditolak. Tidak ada alur merchandise, rental alat, atau AddOn mandiri; cross-product/currency mismatch returns HTTP 422 `CURRENCY_MISMATCH`.
- **PRICE-CALC-009 — AddOn availability and quantity:** AddOn inactive/unavailable tidak dapat dipesan; quantity harus memenuhi min/max dan price override tidak boleh negatif atau berbeda currency dari sumber yang berlaku.
- **PRICE-CALC-010 — authoritative calculation:** backend menghitung ulang total dari package, participant count, Meeting Point, dan AddOn yang valid; nominal/total dari browser tidak dipercaya. Decimal precision dan currency konsisten, tanpa floating-point arithmetic.
- **PRICE-CALC-011 — stale catalog revalidation:** quote awal bukan reservasi; checkout mengulang validasi status/publikasi, periode, package, Meeting Point, AddOn, participant bounds, dan harga dari sumber server yang konsisten. Master yang sudah tidak bookable ditolak sebelum commit.
- **PRICE-CALC-012 — commercial snapshot isolation:** Booking membekukan package, inclusion, harga/override, Meeting Point, AddOn, dan itinerary yang dipilih. Edit/deactivate master setelah commit tidak mengubah snapshot Booking atau nominal historis.

### SCH-DEPARTURE — acceptance tests

- **SCH-DEPARTURE-001 — create source and package boundary:** Departure Open Trip standar harus memiliki TravelProduct dan PricePackage yang cocok; Departure Private Trip khusus hanya dibuat dari konversi PrivateTripOffer yang diterima, bukan endpoint create Departure generik. Product/package mismatch ditolak.
- **SCH-DEPARTURE-002 — schedule and capacity constraints:** `endsAt > startsAt`, `bookingOpensAt < bookingClosesAt <= startsAt`, capacity unit/total valid, dan initial allocated counter tidak melebihi capacity. Request invalid ditolak tanpa Departure parsial.
- **SCH-DEPARTURE-003 — publish eligibility:** hanya Departure DRAFT yang dapat dipublikasikan sesuai transition allowlist dan validasi product/package, jadwal, serta capacity. Jangan mengasumsikan publish mewajibkan itinerary mapping; `itinerary_variant_id` boleh NULL selama konfigurasi dan menjadi gate sebelum Booking.
- **SCH-DEPARTURE-004 — lifecycle ownership:** transisi Departure mengikuti DRAFT → PUBLISHED/CANCELLED dan PUBLISHED → CANCELLED/ABORTED/COMPLETED sesuai precondition. CANCELLED/ABORTED/COMPLETED terminal; IN_PROGRESS adalah status TripExecution, bukan Departure. ABORTED/COMPLETED hanya melalui lifecycle TripExecution.
- **SCH-DEPARTURE-005 — optimistic schedule update:** PUT update mensyaratkan `expectedUpdatedAt`; stale version menghasilkan conflict dan tidak menimpa perubahan terbaru. Perubahan schedule/status yang tidak diizinkan ditolak; stale expectedUpdatedAt returns HTTP 409 `REVISION_CONFLICT`.
- **SCH-DEPARTURE-006 — capacity reduction guard:** update capacity tidak boleh menurunkan `capacity_total` di bawah active allocation; penolakan tidak mengubah counter atau ledger. Capacity counter dan allocation tetap satu sumber transaksi.
- **SCH-DEPARTURE-007 — Meeting Point source boundary:** mapping Meeting Point hanya untuk Departure Open Trip dan harus cocok dengan product/package. Departure Private Trip menggunakan Meeting Point snapshot dari accepted Offer dan tidak membuat mapping package publik.
- **SCH-DEPARTURE-008 — mapping integrity and booking gate:** setiap Departure/Meeting Point hanya memiliki satu mapping; Meeting Point harus eligible untuk package, currency harus cocok, dan itinerary variant harus cocok product/package. Variant boleh NULL saat konfigurasi tetapi Booking ditolak sampai mapping memenuhi requirement. Default `priceAdjustment` nol; non-zero tidak ditafsirkan tanpa basis policy eksplisit; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`; incompatible itinerary returns HTTP 422 `ITINERARY_INCOMPATIBLE`; currency mismatch returns HTTP 422 `CURRENCY_MISMATCH`.
- **SCH-DEPARTURE-009 — public availability isolation:** public departure list/detail hanya mengembalikan opsi aman untuk Departure PUBLISHED dalam booking window dan tidak membocorkan Booking, participant PII, allocation internals, atau Admin fields. Availability/capacity yang ditampilkan bersifat indikatif.
- **SCH-DEPARTURE-010 — booking-time revalidation:** Booking mengulang validasi status, booking window, package, Meeting Point, itinerary, dan kapasitas dalam transaksi yang mengunci Departure. Availability yang stale tidak boleh menyebabkan oversell; counter dan allocation ledger commit/rollback bersama. Hubungkan dengan SCH-CAPACITY race tests; closed/out-of-window Departure returns HTTP 409 `DEPARTURE_NOT_BOOKABLE`; lost capacity returns HTTP 409 `CAPACITY_UNAVAILABLE`.

## 8A. Final sweep batch 3 — CMS, Team Directory, Catalog, dan Media acceptance

Seluruh ID pada bagian ini adalah acceptance specification untuk mengisi traceability lintas API, Authorization, CMS runtime, Catalog, SG-008, dan frontend. Skenario bukan bukti bahwa executable test/runtime sudah tersedia atau telah dijalankan. Semua operasi media harus tetap mematuhi MediaAsset deletion gate dan Outbox lifecycle yang didefinisikan pada spesifikasi transaksi.

### CMS-TPL — acceptance scenarios
- **CMS-TPL-001 — Unknown template key is rejected before Page or revision persistence.:** Unknown template key is rejected before Page or revision persistence; returns HTTP 422 `INVALID_TEMPLATE`.
- **CMS-TPL-002 — Unknown content field, component, section, or unsupported repeatable item is rejected:** Unknown content field, component, section, or unsupported repeatable item is rejected; Admin cannot define arbitrary layout; returns HTTP 422 `INVALID_CONTENT_SCHEMA`.
- **CMS-TPL-003 — Unsupported schemaVersion/templateVersion is rejected or routed through an explicit version migration:** Unsupported schemaVersion/templateVersion is rejected or routed through an explicit version migration; no silent reinterpretation; returns HTTP 422 `INVALID_CONTENT_SCHEMA`.

### CMS-REV — acceptance scenarios
- **CMS-REV-001 — Draft update with stale expectedRevisionId returns conflict and does not move owner pointers.:** Draft update with stale expectedRevisionId returns conflict and does not move owner pointers; returns HTTP 409 `REVISION_CONFLICT`.
- **CMS-REV-002 — Concurrent draft saves against the same expected revision yield one winner:** Concurrent draft saves against the same expected revision yield one winner; losing write leaves no orphan/current pointer corruption; losing write returns HTTP 409 `REVISION_CONFLICT`; same Idempotency-Key with changed canonical payload returns HTTP 409 `IDEMPOTENCY_CONFLICT`.
- **CMS-REV-003 — Editing after publication creates a new immutable DRAFT while the published snapshot and public response remain unchanged.:** Editing after publication creates a new immutable DRAFT while the published snapshot and public response remain unchanged.

### CMS-PUB — acceptance scenarios
- **CMS-PUB-001 — Publishing a revision ID that is not the current eligible draft (or valid reactivation pointer) is rejected.:** Publishing a revision ID that is not the current eligible draft (or valid reactivation pointer) is rejected.
- **CMS-PUB-002 — Page/SiteConfiguration publication rejects wrong-purpose, non-CLEAN, non-PUBLIC, revoked-latch, deletion-reserved, or non-owner media and rolls back all pointer changes.:** Page/SiteConfiguration publication rejects wrong-purpose, non-CLEAN, non-PUBLIC, revoked-latch, deletion-reserved, or non-owner media and rolls back all pointer changes; non-publishable media returns HTTP 422 `MEDIA_NOT_PUBLISHABLE`.
- **CMS-PUB-003 — Concurrent publish of the same owner/revision state yields one published pointer transition:** Concurrent publish of the same owner/revision state yields one published pointer transition; stale contender conflicts.
- **CMS-PUB-004 — AuditEvent or publication Outbox insert failure rolls back owner/revision pointer changes atomically.:** AuditEvent or publication Outbox insert failure rolls back owner/revision pointer changes atomically.
- **CMS-PUB-005 — Unpublish stops public exposure after cache invalidation while retaining published revision and history.:** Unpublish stops public exposure after cache invalidation while retaining published revision and history.
- **CMS-PUB-006 — Publication commits even if downstream cache consumer fails:** Publication commits even if downstream cache consumer fails; durable Outbox retry eventually repairs cache without republishing or duplicate side effects.
- **CMS-PUB-007 — Public CMS response DTO allowlist:** Public Site/Page/Team list/detail return only documented published projection fields and safe PublicMediaRef; no draft/private contact/PII, MediaAsset ID, storage key, object version, provider object ID, archive locator, or raw bucket URL leaks.

### CMS-SITE — acceptance scenarios
- **CMS-SITE-001 — Editing Navigation/FAQ source records alone does not change GET /public/site before SiteConfiguration publication.:** Editing Navigation/FAQ source records alone does not change GET /public/site before SiteConfiguration publication.
- **CMS-SITE-002 — Publishing SiteConfiguration switches header, footer, navigation, FAQ, SEO, and public contact/social fields as one immutable snapshot.:** Publishing SiteConfiguration switches header, footer, navigation, FAQ, SEO, and public contact/social fields as one immutable snapshot.
- **CMS-SITE-003 — Unpublishing SiteConfiguration stops public site snapshot delivery and invalidates caches without deleting history.:** Unpublishing SiteConfiguration stops public site snapshot delivery and invalidates caches without deleting history.
- **CMS-SITE-004 — WhatsApp contact accepts normalized E.164 only:** WhatsApp contact accepts normalized E.164 only; invalid, blank, or malformed values are rejected or represented as absent according to field contract.
- **CMS-SITE-005 — Public email is normalized/validated:** Public email is normalized/validated; Instagram and TikTok links require HTTPS and their official host allowlists; javascript/non-HTTPS/arbitrary hosts are rejected.
- **CMS-SITE-006 — Draft SiteConfiguration, draft contacts, and source FAQ/navigation rows never leak through public API or CDN cache.:** Draft SiteConfiguration, draft contacts, and source FAQ/navigation rows never leak through public API or CDN cache.

### CMS-NAV — acceptance scenarios
- **CMS-NAV-001 — Navigation parent must belong to the same menu:** Navigation parent must belong to the same menu; cross-menu parent, self-parent, cycle, duplicate invalid ordering, or invalid target is rejected atomically.

### CMS-SEO — acceptance scenarios
- **CMS-SEO-001 — Slug rename creates one atomic redirect from old slug to new slug:** Slug rename creates one atomic redirect from old slug to new slug; collision, self-loop, and redirect cycle are rejected; stale expected revision conflicts.

### CMS-MEDIA — acceptance scenarios
- **CMS-MEDIA-001 — Upload intent server-assigns CMS_CONTENT and PRIVATE quarantine:** Upload intent server-assigns CMS_CONTENT and PRIVATE quarantine; client-supplied purpose/visibility is ignored or rejected.
- **CMS-MEDIA-002 — Completion verifies exact object, MIME, size, checksum, and pinned version:** Completion verifies exact object, MIME, size, checksum, and pinned version; completion cannot claim CLEAN and remains PENDING_SCAN until authenticated scanner decision.
- **CMS-MEDIA-003 — Unauthenticated, wrong-workload, replayed, or cross-installation scanner callback cannot alter scan state.:** Unauthenticated, wrong-workload, replayed, or cross-installation scanner callback cannot alter scan state.
- **CMS-MEDIA-004 — PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or CLEAN + PUBLIC with no published revision association never produces public delivery.:** PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or CLEAN + PUBLIC with no published revision association never produces public delivery.
- **CMS-MEDIA-005 — CMS list/read/attach rejects Catalog, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, Restricted Evidence, and unclassified assets without metadata leakage.:** CMS list/read/attach rejects Catalog, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, Restricted Evidence, and unclassified assets without metadata leakage.
- **CMS-MEDIA-006 — Historical revision media association cannot be mutated/detached in place:** Historical revision media association cannot be mutated/detached in place; replacing draft media creates a new revision and retains historical references.
- **CMS-MEDIA-007 — CMS attach/publish/make-public/public delivery rechecks asset purpose, owner/revision association, scan/visibility/latch and all deletion reservation/start/tombstone fields under MediaAsset lock.:** CMS attach/publish/make-public/public delivery rechecks asset purpose, owner/revision association, scan/visibility/latch and all deletion reservation/start/tombstone fields under MediaAsset lock.
- **CMS-MEDIA-008 — MakeMediaPublic requires cms.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CMS_CONTENT, valid CMS owner association, and atomically writes AuditEvent + Outbox:** MakeMediaPublic requires cms.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CMS_CONTENT, valid CMS owner association, and atomically writes AuditEvent + Outbox; it cannot clear deletion latches.

### CMS-TEAM — acceptance scenarios
- **CMS-TEAM-001 — Create profile requires unique safe slug, allowlisted category code, displayName, and fixed structured snapshot:** Create profile requires unique safe slug, allowlisted category code, displayName, and fixed structured snapshot; duplicate slug/unknown category is rejected.
- **CMS-TEAM-002 — Profile content accepts only allowlisted fields:** Profile content accepts only allowlisted fields; raw HTML/script/arbitrary component and unknown fields are rejected or sanitized by the defined restricted representation.
- **CMS-TEAM-003 — Draft save uses expectedRevisionId:** Draft save uses expectedRevisionId; stale save conflicts and old draft/revision snapshots remain immutable.
- **CMS-TEAM-004 — Two concurrent draft saves against the same profile revision yield one winner and one conflict.:** Two concurrent draft saves against the same profile revision yield one winner and one conflict.
- **CMS-TEAM-005 — Public directory lists only ACTIVE profiles with a valid published pointer:** Public directory lists only ACTIVE profiles with a valid published pointer; DRAFT, INACTIVE, ARCHIVED, and missing-pointer profiles are excluded.
- **CMS-TEAM-006 — Category filter accepts only canonical category codes and hides categories with no published active profiles.:** Category filter accepts only canonical category codes and hides categories with no published active profiles.
- **CMS-TEAM-007 — Public profile detail resolves by published slug only:** Public profile detail resolves by published slug only; unknown, draft, inactive, archived, or stale slug returns not found without revealing private profile state.
- **CMS-TEAM-008 — Optional null/empty editorial fields are omitted:** Optional null/empty editorial fields are omitted; explicitly stored zero tripCount remains visible and is not treated as missing.
- **CMS-TEAM-009 — ratingValue and reviewCount must both be null or a valid pair:** ratingValue and reviewCount must both be null or a valid pair; rating range is 0–5 and reviewCount is at least one.
- **CMS-TEAM-010 — experienceStartYear cannot be in the future:** experienceStartYear cannot be in the future; tripCount must be a non-negative integer; invalid values are rejected.
- **CMS-TEAM-011 — Credentials, specialties, rating, reviewCount, and experience are editorial claims only:** Credentials, specialties, rating, reviewCount, and experience are editorial claims only; no automatic derivation from Booking, reviews, or crew assignment occurs.
- **CMS-TEAM-012 — Media association accepts only same-installation CMS_CONTENT assets in CLEAN state:** Media association accepts only same-installation CMS_CONTENT assets in CLEAN state; foreign-installation, Catalog, private evidence, unscanned, rejected, and quarantined assets are denied.
- **CMS-TEAM-013 — At most one PORTRAIT may exist per revision:** At most one PORTRAIT may exist per revision; GALLERY_IMAGE may repeat with deterministic sortOrder and safe altText/caption.
- **CMS-TEAM-014 — Draft may retain PRIVATE CLEAN media, but publish requires CLEAN + PUBLIC + unblocked + valid revision association for every media slot.:** Draft may retain PRIVATE CLEAN media, but publish requires CLEAN + PUBLIC + unblocked + valid revision association for every media slot.
- **CMS-TEAM-015 — Publish of a DRAFT atomically promotes revision and profile ACTIVE pointer:** Publish of a DRAFT atomically promotes revision and profile ACTIVE pointer; prior published revision becomes SUPERSEDED.
- **CMS-TEAM-016 — Reactivation of INACTIVE profile requires the same valid published pointer and revalidates media:** Reactivation of INACTIVE profile requires the same valid published pointer and revalidates media; it does not create a duplicate revision.
- **CMS-TEAM-017 — Unpublish changes profile to INACTIVE, retains published pointer/history, and stops public detail/list exposure after cache invalidation.:** Unpublish changes profile to INACTIVE, retains published pointer/history, and stops public detail/list exposure after cache invalidation.
- **CMS-TEAM-018 — Archive requires reason and expected version, becomes terminal ARCHIVED, retains revisions/audit, and cannot be reactivated through ordinary publish.:** Archive requires reason and expected version, becomes terminal ARCHIVED, retains revisions/audit, and cannot be reactivated through ordinary publish.
- **CMS-TEAM-019 — Reorder accepts only unique profile IDs within the installation scope:** Reorder accepts only unique profile IDs within the installation scope; stale version or foreign/duplicate/missing IDs are rejected.
- **CMS-TEAM-020 — Reorder changes aggregate sortOrder only, does not create content revision, and increments directory cache generation idempotently.:** Reorder changes aggregate sortOrder only, does not create content revision, and increments directory cache generation idempotently.
- **CMS-TEAM-021 — Preview requires authenticated session, cms.team_member.preview, owner/revision scope, and no-store:** Preview requires authenticated session, cms.team_member.preview, owner/revision scope, and no-store; no anonymous/shareable preview or public media URL is issued.
- **CMS-TEAM-022 — Public CTA is null when no published SiteConfiguration or official WhatsApp number exists:** Public CTA is null when no published SiteConfiguration or official WhatsApp number exists; no source/draft/private staff number fallback is allowed.
- **CMS-TEAM-023 — CTA URL is server-generated from official E.164 contact and published profile displayName:** CTA URL is server-generated from official E.164 contact and published profile displayName; message is URL-encoded and excludes roleLabel and visitor-controlled destination/message.
- **CMS-TEAM-024 — Opening WhatsApp CTA has no Booking, PrivateTripRequest, Offer, capacity, payment, guide assignment, or webhook side effect.:** Opening WhatsApp CTA has no Booking, PrivateTripRequest, Offer, capacity, payment, guide assignment, or webhook side effect.
- **CMS-TEAM-025 — Profile publish/unpublish/archive/reorder and SiteConfiguration contact change emit durable Outbox invalidation:** Profile publish/unpublish/archive/reorder and SiteConfiguration contact change emit durable Outbox invalidation; retries are idempotent and stale CDN content cannot survive lifecycle changes.
- **CMS-TEAM-026 — TEAM_DIRECTORY page content and TeamMemberProfile list use separate published sources:** Published PageRevision supplies required `content.title`, optional `content.intro`, and optional editorial `content.teamSummary` (`totalMembers` integer ≥0, `totalTrips` integer ≥0, `averageRating` number 0–5); `GET /public/team-members` returns ACTIVE/published profile cards and pagination only; profile changes do not mutate Page snapshot or auto-recalculate editorial stats from Booking/Departure/Review.

### CAT-PUBLISH — acceptance scenarios
- **CAT-PUBLISH-001 — Destination create/update enforces installation scope, normalized unique slug, allowed fields, and expected revision:** Destination create/update enforces installation scope, normalized unique slug, allowed fields, and expected revision; duplicate slug conflicts.
- **CAT-PUBLISH-002 — TravelProduct create/update validates format/participation model and canonical relations:** TravelProduct create/update validates format/participation model and canonical relations; One Day Trip is the sole canonical label for the one-day trip format; no alternate product label is used.
- **CAT-PUBLISH-003 — Draft TravelProduct snapshot uses a versioned allowlist:** Draft TravelProduct snapshot uses a versioned allowlist; unknown fields/relations or unsupported snapshot version are rejected.
- **CAT-PUBLISH-004 — Publishing a TravelProduct requires the current eligible draft and expected revision:** Publishing a TravelProduct requires the current eligible draft and expected revision; stale/wrong revision conflicts; stale/wrong revision returns HTTP 409 `REVISION_CONFLICT`.
- **CAT-PUBLISH-005 — Product publication validates all destination/category/package/facility/requirement/safety/itinerary relations belong to the same product/installation and satisfy active-state rules.:** Product publication validates all destination/category/package/facility/requirement/safety/itinerary relations belong to the same product/installation and satisfy active-state rules.
- **CAT-PUBLISH-006 — Product publication rejects CATALOG media with wrong purpose, non-CLEAN, non-PUBLIC, revoked delivery latch, deletion reservation/tombstone, invalid usage role, or stale revision association.:** Product publication rejects CATALOG media with wrong purpose, non-CLEAN, non-PUBLIC, revoked delivery latch, deletion reservation/tombstone, invalid usage role, or stale revision association; non-publishable media returns HTTP 422 `MEDIA_NOT_PUBLISHABLE`.
- **CAT-PUBLISH-007 — Concurrent product publish attempts serialize and only one revision becomes published:** Concurrent product publish attempts serialize and only one revision becomes published; published snapshot is immutable.
- **CAT-PUBLISH-008 — AuditEvent/Outbox failure rolls back the product/revision publication pointer atomically.:** AuditEvent/Outbox failure rolls back the product/revision publication pointer atomically.
- **CAT-PUBLISH-009 — Public destination/product list and detail read only published immutable snapshots:** Public destination/product list and detail read only published immutable snapshots; draft edits do not change public output until publish.
- **CAT-PUBLISH-010 — Public product relations include only eligible published relations and safe projections:** Public product relations include only eligible published relations and safe projections; no mutable admin-only records, private storage metadata, or unrelated tenant data.
- **CAT-PUBLISH-011 — Public product response computes starting price only from valid active published package facts:** Public product response computes starting price only from valid active published package facts; missing configuration never becomes zero/sample price.
- **CAT-PUBLISH-012 — Unpublish removes public exposure and invalidates cache while preserving published revision/history and historical Booking snapshots.:** Unpublish removes public exposure and invalidates cache while preserving published revision/history and historical Booking snapshots.

### CAT-MEDIA — acceptance scenarios
- **CAT-MEDIA-001 — Catalog upload intent server-assigns CATALOG_CONTENT and PRIVATE quarantine:** Catalog upload intent server-assigns CATALOG_CONTENT and PRIVATE quarantine; CMS_CONTENT or financial purpose cannot be selected by client.
- **CAT-MEDIA-002 — Catalog media list/read is scoped to CATALOG_CONTENT and catalog.product.media.*:** Catalog media list/read is scoped to CATALOG_CONTENT and catalog.product.media.*; CMS and restricted/financial asset metadata never leaks.
- **CAT-MEDIA-003 — Completion verifies pinned object version, MIME, size, checksum and remains PENDING_SCAN:** Completion verifies pinned object version, MIME, size, checksum and remains PENDING_SCAN; only authenticated scanner can set CLEAN/REJECTED/QUARANTINED.
- **CAT-MEDIA-004 — Catalog product/revision attach accepts only same-installation CATALOG_CONTENT asset in CLEAN state and valid product owner scope.:** Catalog product/revision attach accepts only same-installation CATALOG_CONTENT asset in CLEAN state and valid product owner scope.
- **CAT-MEDIA-005 — PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or asset without a published TravelProductRevision association is not publicly delivered.:** PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or asset without a published TravelProductRevision association is not publicly delivered.
- **CAT-MEDIA-006 — Catalog public delivery requires CLEAN + PUBLIC + CATALOG_CONTENT + valid usage role + currently published TravelProductRevision pointer + all deletion latches NULL.:** Catalog public delivery requires CLEAN + PUBLIC + CATALOG_CONTENT + valid usage role + currently published TravelProductRevision pointer + all deletion latches NULL.
- **CAT-MEDIA-007 — MakeMediaPublic requires catalog.product.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CATALOG_CONTENT and valid Catalog owner association:** MakeMediaPublic requires catalog.product.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CATALOG_CONTENT and valid Catalog owner association; AuditEvent + Outbox are atomic.
- **CAT-MEDIA-008 — Catalog media attach/publish/make-public/delivery rejects reserved, delete-started, or tombstoned MediaAsset under row lock:** Catalog media attach/publish/make-public/delivery rejects reserved, delete-started, or tombstoned MediaAsset under row lock; historical revision associations remain immutable.

## 8B. Final sweep batch 7 — CMS, Catalog, Pricing, dan Scheduling authorization acceptance

Seluruh skenario menguji permission exact dari API contract dan Authorization Matrix, termasuk deny-by-default, least privilege, installation/resource scope, serta pemisahan read/manage. Permission tidak diwariskan hanya karena actor memiliki permission lain pada modul yang sama.

### CMS authorization

- **CMS-AUTH-001 — Page permission separation:** `cms.page.read` hanya mengizinkan list/detail; `cms.page.create` hanya create; `cms.page.update` hanya draft update/rename-slug; `cms.page.preview` hanya preview; `cms.page.publish` hanya publish/unpublish. Read/create/update/preview tidak saling memberi hak; setiap operasi ditolak bila permission exact atau Page scope tidak ada.
- **CMS-AUTH-002 — SiteConfiguration, Navigation, and FAQ permission separation:** `cms.site_configuration.read` mengizinkan read/preview; `cms.site_configuration.manage` mengizinkan draft/publish/unpublish; `cms.navigation.read` terpisah dari `cms.navigation.manage`; `cms.faq.read` terpisah dari `cms.faq.manage`. Read-only actor tidak dapat mengubah source/draft atau mempublikasikan; manage pada satu resource tidak memberi akses ke resource lain.
- **CMS-AUTH-003 — CMS media and gallery permission separation:** `cms.media.read` hanya list/detail; `cms.media.upload` hanya upload-intent/completion; `cms.media.manage` untuk rescan/MakeMediaPublic; `cms.gallery.read` terpisah dari `cms.gallery.manage`. Upload tidak dapat menetapkan CLEAN/PUBLIC; MakeMediaPublic tetap memerlukan fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, dan owner scope. Scanner tetap workload-only.
- **CMS-AUTH-004 — Team Directory exact permissions:** `cms.team_member.read`, `cms.team_member.preview`, `cms.team_member.create`, `cms.team_member.update`, `cms.team_member.publish`, `cms.team_member.archive`, dan `cms.team_member.reorder` hanya mengizinkan operasi masing-masing. Read tidak mengizinkan preview/mutasi; preview tidak mengizinkan publish; archive tidak dapat diganti publish; seluruh command dibatasi pada installation/profile/revision scope.

### Catalog authorization

- **CAT-AUTH-001 — Destination and ExperienceCategory:** `catalog.destination.read` terpisah dari `catalog.destination.manage`; `catalog.experience_category.read` terpisah dari `catalog.experience_category.manage`. Read tidak dapat create/update/archive; manage destination tidak memberi hak pada ExperienceCategory atau TravelProduct; foreign installation/resource ditolak.
- **CAT-AUTH-002 — TravelProduct lifecycle and relations:** `catalog.product.read` hanya read; `catalog.product.create` hanya create draft; `catalog.product.update` hanya draft/allowed relation updates; `catalog.product.publish` hanya publish/unpublish current eligible revision. Create/update tidak menyiratkan publish; scope product/revision wajib diperiksa.
- **CAT-AUTH-003 — Catalog media:** `catalog.product.media.read` hanya read metadata; `catalog.product.media.upload` hanya upload-intent/completion; `catalog.product.media.manage` untuk media association/media-publication actions yang ditentukan API contract. Asset wajib CATALOG_CONTENT dan owner-scoped; Catalog media permission tidak membuka CMS_CONTENT atau Finance/Restricted Evidence.
- **CAT-AUTH-004 — Itinerary:** `catalog.itinerary.read` hanya membaca variant dalam product/package scope; `catalog.itinerary.manage` create/update/deactivate. Read tidak memberi hak mutasi; variant lintas product/package atau installation ditolak.

### Pricing authorization

- **PRICE-AUTH-001 — Package:** `pricing.package.read` hanya membaca package; `pricing.package.manage` create/update/deactivate, inclusions, dan PackageMeetingPoint mapping. Read tidak memberi hak mutasi; package harus berada pada TravelProduct scope yang sama.
- **PRICE-AUTH-002 — MeetingPoint:** `pricing.meeting_point.read` hanya membaca master; `pricing.meeting_point.manage` create/update master. Permission manage MeetingPoint tidak otomatis memberi hak mengubah package eligibility atau Departure mapping.
- **PRICE-AUTH-003 — AddOn:** `pricing.add_on.read` hanya membaca AddOn; `pricing.add_on.manage` create/update AddOn; mapping AddOn ke TravelProduct menggunakan `catalog.product.update`. Tidak ada permission Pricing yang memberi akses merchandise/rental atau resource product lain.

### Scheduling authorization

- **SCH-AUTH-001 — Departure read/create/update:** `scheduling.departure.read`, `scheduling.departure.create`, dan `scheduling.departure.update` masing-masing hanya mengizinkan operasi yang ditentukan. Update tidak mengizinkan cancellation; actor tanpa permission exact atau scope Departure ditolak.
- **SCH-AUTH-002 — Departure MeetingPoint mapping:** `scheduling.departure.meeting_point.manage` hanya mengubah mapping Departure Open Trip yang sesuai product/package/MeetingPoint/itinerary. `scheduling.departure.update` tidak menggantikan permission khusus mapping; Private Trip snapshot tidak dapat diubah melalui mapping publik.
- **SCH-AUTH-003 — Departure cancellation:** `scheduling.departure.cancel` adalah permission terpisah dari departure.update dan memerlukan fresh MFA step-up, reason, expectedUpdatedAt, Idempotency-Key, Departure scope, serta AuditEvent. Permission ini tidak memberi akses ke resolution/Booking/Payment di luar command port yang diizinkan.

## 9. Rangkaian pengujian Booking, Payment, dan Scheduling

- Open Trip Booking membuat satu Booking, participant per orang, snapshots, capacity allocation dan PaymentObligation secara atomik; satu Booker-level attestation mencakup seluruh peserta.
- Booker dapat mengisi seluruh participant forms dalam satu checkout; tidak ada participant self-confirmation, guardian flow, customer account, OTP atau intake link.
- Setiap BookingParticipant menyimpan checkout slot ID yang sesuai; NIK peserta harus tervalidasi, terenkripsi, dimasking, dan tidak terekspos pada log/telemetry. Checkout tidak meminta foto/scan KTP.
- **Snapshot historis sebelum M1B:** CHECK `payment_obligations_deposit_amount_ck` pernah mengizinkan rentang DP >=50% dan <100%. M1B pada PR #128 telah memperketat CHECK di `main` menjadi `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE. Uji target dengan `amount_due=100.00`: 50.00 diterima; 49.99, 50.01, 99.99, 100.00, dan NULL ditolak. FULL menggunakan 100% tanpa `deposit_amount`. PaymentObligation bersifat agregat per Booking. Preflight migration harus mendeteksi seluruh kewajiban legacy dengan `deposit_amount <> ROUND(amount_due * 0.50, 2)`; bila ada, migration berhenti tanpa mengubah nilai historis dan memerlukan rekonsiliasi eksplisit.
- Private Trip Request bukan Booking; Offer acceptance mengonversi semua resource atomik.
- Meeting Point dan itinerary snapshots konsisten.
- FULL 100% atau satu DP agregat tepat 50% per Booking + satu pelunasan seluruh sisa; nominal DP dihitung server-side tanpa input persentase/nominal dari client.
- Satu Booking memiliki satu PaymentObligation dan transaksi provider agregat. Setiap transaksi terverifikasi dialokasikan ke peserta melalui ledger internal; total alokasi harus sama dengan transaksi sumber. Sisa kewajiban, paid-share, refund ceiling, dan forfeiture dihitung per peserta.
- PaymentTransaction, PaymentObligation status (`UNPAID`/`PARTIALLY_PAID`/`PAID`), dan Booking state (`PENDING_PAYMENT`/`CONFIRMED`/...) tidak disatukan. Booking `CONFIRMED` dapat bersamaan dengan PaymentObligation `PARTIALLY_PAID`. PaymentSubmission/PaymentVerification hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans.
- Underpayment/overpayment masuk exception review yang ditinjau Admin; tidak boleh otomatis menandai pembayaran lunas atau mengubah kapasitas.
- **PAY-MIDTRANS-001 — callback authenticity:** invalid signature/provider authenticity ditolak dan dicatat sebagai security event; tidak membuat PaymentTransaction, PaymentException, atau Booking transition.
- **PAY-MIDTRANS-002 — provider event idempotency:** duplicate/replayed event dengan provider event/reference sama tidak membuat PaymentTransaction/allocation/Outbox kedua; same key with different canonical payload conflicts.
- **PAY-MIDTRANS-003 — authoritative status:** pending/authorize/unknown/non-final provider status tidak diakui sebagai pembayaran sukses; Get Status API digunakan untuk rekonsiliasi status yang meragukan.
- **PAY-MIDTRANS-004 — amount/currency/stage binding:** callback order/reference yang tidak cocok dengan Booking, PaymentObligation, payment stage, amount, atau currency ditolak atau masuk exception tanpa melunasi obligation.
- **PAY-MIDTRANS-005 — provider timestamp:** received_at memakai timestamp transaksi provider tervalidasi, bukan waktu callback diterima; callback terlambat untuk pembayaran yang terjadi sebelum deadline tidak salah dianggap pembayaran terlambat.
- **PAY-MIDTRANS-006 — expired Booking:** pembayaran yang benar-benar terjadi setelah instruksi expired atau callback untuk Booking EXPIRED/CANCELLED masuk PaymentException/reconciliation; tidak mengonfirmasi Booking atau reacquire capacity otomatis.
- **PAY-MIDTRANS-007 — atomic recognition:** PaymentTransaction + participant allocations + obligation/Booking transition + idempotency/audit/outbox commit atomik; jumlah allocation sama dengan amount sumber.
- **PAY-MIDTRANS-008 — no customer proof upload:** tidak ada public upload intent, PaymentSubmission, PAYMENT_PROOF MediaAsset, file storage, atau Admin binary proof access untuk transaksi Midtrans NUN V1.
- **PAY-MIDTRANS-009 — Finance audit read:** payment.transaction.read hanya membaca transaksi provider yang diakui beserta provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan; tidak mengubah transaksi atau membuka raw payload/secret/PII.
- **PAY-MIDTRANS-010 — manual reconciliation boundary:** Admin hanya boleh melakukan rekonsiliasi provider-dashboard/API atas dana yang benar-benar diterima dengan reason/actor/time/reference/AuditEvent; screenshot/claim pelanggan tidak menjadi bukti dana.
- **PAY-MIDTRANS-011 — instruction creation:** provider order reference dibuat server-side, unik, dan terikat pada tepat satu PaymentObligation + payment stage; client tidak dapat menentukan amount/currency/order ID.
- **PAY-MIDTRANS-012 — instruction snapshot integrity:** payment method/display snapshot immutable setelah diterbitkan; hanya allowlisted customer-display fields yang disimpan; merchant secret, auth token, raw provider response/webhook, dan PII ditolak.
- **PAY-MIDTRANS-013 — Booker display boundary:** hanya Booker dengan PublicBookingAccessGrant untuk Booking yang sama dapat membaca instruksi provider; reference saja atau cookie Booking lain ditolak.
- **PAY-MIDTRANS-014 — transaction/instruction binding:** PaymentTransaction mengacu pada PaymentInstruction yang benar dan provider transaction reference unik; satu instruction/stage tidak menghasilkan transaksi yang diakui ganda.
- **PAY-MIDTRANS-015 — signature-secret rotation:** notification signature hanya tervalidasi dengan Signature Secret Key aktif pada merchant/environment; secret tidak muncul di logs/config artifacts; rotasi dual-secret overlap bekerja dan secret lama ditolak setelah revoke.
- **PAY-MIDTRANS-016 — durable webhook acknowledgement:** handler tidak mengembalikan 2xx sebelum provider event/inbox idempotency claim tersimpan durable; DB failure menghasilkan non-2xx; response cepat tidak menunggu provider API atau proses bisnis.
- **PAY-MIDTRANS-017 — stable event identity and collision:** duplicate event identik di-ACK tanpa side effect; event/transaction reference sama dengan canonical payload berbeda masuk quarantine/security alert; dedupe key tidak bergantung received-at.
- **PAY-MIDTRANS-018 — monotonic status:** PENDING/EXPIRE/CANCEL/DENY yang datang terlambat tidak menurunkan status SETTLEMENT/CAPTURE; callback out-of-order memicu Get Status API dan hanya state provider terkini yang dapat memengaruhi domain.
- **PAY-MIDTRANS-019 — Get Status authority and scope:** server-side status lookup dicocokkan dengan merchant/environment/order/transaction ID/amount/currency/payment method; public client tidak dapat memanggil reconciliation atau memaksa paid.
- **PAY-MIDTRANS-020 — provider timestamp semantics:** transaction_time dan settlement_time disimpan terpisah bila tersedia; received_at memakai timestamp provider yang menunjukkan status sukses/settled, bukan callback receive time atau waktu transaksi dimulai.
- **PAY-MIDTRANS-021 — notification parser and transport:** HTTPS-only/no redirect, unknown additive JSON fields diabaikan aman, missing/malformed required fields ditolak, signature compare constant-time, dan raw body/secret tidak disimpan.
- **PAY-MIDTRANS-022 — reconciliation worker safety:** pending/uncertain/missing-callback reconciliation dibatasi rate/concurrency, retry/backoff, idempotency, audit, dan tidak membuat PaymentTransaction ganda.
- **PAY-TRANSACTION-READ-001..006:** list/detail scope, field minimization, permission separation, read-only behavior, sensitive-access audit, dan provider-event redaction sebagaimana kontrak transaction audit.
- **PAY-TRANSACTION-READ-001 — scoped list:** transaction list hanya mengembalikan transaksi dalam Booking/obligation scope yang diizinkan; cross-Booking enumeration ditolak.
- **PAY-TRANSACTION-READ-002 — detail minimization:** detail menampilkan provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan; tidak menampilkan raw webhook payload, signature, credential, full NIK, atau storage key.
- **PAY-TRANSACTION-READ-003 — permission separation:** `finance.read` atau `payment.obligation.read` saja tidak otomatis memberi akses transaction detail bila `payment.transaction.read` tidak diberikan.
- **PAY-TRANSACTION-READ-004 — read-only:** endpoint list/detail tidak mengubah PaymentTransaction, PaymentObligation, Booking, allocation, PaymentException, atau Refund.
- **PAY-TRANSACTION-READ-005 — audit sensitive access:** akses transaction detail yang ditetapkan sensitif menghasilkan AuditEvent teredaksi tanpa secret/PII berlebih; audit failure mengikuti fail-closed policy.
- **PAY-TRANSACTION-READ-006 — no provider-event disclosure:** provider event/idempotency metadata yang dibaca Admin disanitasi; internal payload/signature/secret tidak pernah diekspos.
- Cancellation request tidak otomatis cancel/release/refund.
- Operator cancellation menyediakan pilihan 100% refund dana diterima atau no-cost reschedule.
- Refund PAID hanya setelah satu RefundPayout sukses dengan amount tepat sama dengan approved_amount serta proof/reference terpenuhi; payout kedua untuk Refund yang sama ditolak.
- Failed payout tidak dihitung sebagai uang keluar.
- Nilai Refund yang disetujui boleh parsial terhadap paid-share peserta sesuai policy snapshot. Namun satu Refund wajib dibayar melalui tepat satu payout sukses dengan nominal sama dengan `approved_amount`; payout parsial terhadap `approved_amount` dan payout sukses kedua untuk Refund yang sama dilarang. Retry hanya membuat `RefundPayoutAttempt` baru; attempt gagal bukan fakta uang keluar. Target schema menegakkan UNIQUE (`refund_id`) pada `refund_payouts`.
- Expiry/reschedule/worker retry idempotent; policy refund final H-14/H-7/H-0 wajib diuji terhadap snapshot Booking.



### 9.1 Pengujian RBAC, delegation, dan role lifecycle

- **IAM-RBAC-001 — role catalog read:** `identity.role.read` dapat membaca role/permission catalog dan current grants yang aman; tanpa permission ditolak.
- **IAM-RBAC-002 — valid grant:** grant hanya untuk role existing yang secara eksplisit delegable dan target User INVITED/ACTIVE; current assignment terbentuk satu kali.
- **IAM-RBAC-003 — delegation ceiling:** tolak grant bila actor tidak memiliki delegation allowlist atau role target membawa permission di luar delegation ceiling actor, termasuk privilege tidak langsung.
- **IAM-RBAC-004 — self-target denial:** actor tidak dapat grant/revoke role pada akunnya sendiri atau memakai user lain untuk menaikkan permission dirinya.
- **IAM-RBAC-005 — catalog protection:** Admin runtime tidak dapat create/update/delete Role, Permission, atau RolePermission; system role tidak dapat diubah/dihapus melalui API.
- **IAM-RBAC-006 — revoke effectiveness:** setelah revoke commit, effective permission hilang pada request berikutnya karena assignment dibaca ulang dari database; tidak ada permission cache lintas-request pada runtime V1.
- **IAM-RBAC-007 — inactive target:** SUSPENDED/DISABLED/unknown user tidak dapat menerima grant atau memakai permission; tidak ada resource enumeration.
- **IAM-RBAC-008 — concurrent grant:** grant identik paralel menghasilkan satu current assignment dan satu logical USER_ROLE_GRANTED AuditEvent; replay key sama mengembalikan hasil aman.
- **IAM-RBAC-009 — grant idempotency conflict:** key sama dengan target/role/reason payload berbeda menghasilkan conflict; tidak membuat grant kedua.
- **IAM-RBAC-010 — revoke idempotency:** revoke current grant menghapus assignment sekali; replay identik tidak menghidupkan atau menghapus assignment lain.
- **IAM-RBAC-011 — step-up and reason:** grant/revoke ditolak untuk missing/stale step-up, missing reason, missing idempotency, atau wrong session freshness.
- **IAM-RBAC-012 — atomic audit and scope:** AuditEvent failure membatalkan grant/revoke; actor di luar target/delegation scope ditolak tanpa perubahan permission.

### 9.2 Pengujian AuditEvent envelope, integrity, dan redaction

- **SEC-AUDIT-001 — human actor:** HUMAN event mewajibkan actor_user_id valid dan tidak menerima actor_reference sebagai pengganti.
- **SEC-AUDIT-002 — workload actor:** SYSTEM_WORKER/PROVIDER/BOOTSTRAP event menggunakan actor_reference allowlisted dan actor_user_id NULL; tidak membuat User palsu.
- **SEC-AUDIT-003 — actor envelope constraints:** kombinasi actor_type/actor_user_id/actor_reference yang tidak sah ditolak oleh database/application validation.
- **SEC-AUDIT-004 — request/job correlation:** HTTP event mencatat server request_id; worker event membawa stable job/correlation reference tanpa menerima client-supplied spoofed identity.
- **SEC-AUDIT-005 — action/entity taxonomy:** action code dan entity type mengikuti allowlist per domain; event menyebut actor, target entity, optional subject, outcome, dan timestamp.
- **SEC-AUDIT-006 — RBAC before/after:** USER_ROLE_GRANTED/REVOKED merekam role code dan target User secara tepat; tidak menyimpan full User/Role object atau credential.
- **SEC-AUDIT-007 — Finance audit payload:** Expense void, FinanceAdjustment, reconciliation, dan report export/download merekam reason, actor, target, amount/currency bila relevan, serta idempotency/job reference tanpa PII berlebihan.
- **SEC-AUDIT-008 — secret redaction:** password/hash, session/cookie/token, TOTP/recovery code, encryption key/ciphertext, provider secret/raw payload, full NIK, evidence bytes, storage key, dan signed URL tidak muncul di AuditEvent.
- **SEC-AUDIT-009 — payload allowlist:** before_data/after_data/metadata mengikuti schema per action, ukuran/depth limit, dan denylist; unknown sensitive keys ditolak atau dihapus.
- **SEC-AUDIT-010 — reason/legal basis:** reason wajib untuk privilege change, Finance void/adjustment/reconciliation, sensitive read/disclosure; legal_basis_reference wajib hanya pada action yang secara policy memerlukannya.
- **SEC-AUDIT-011 — denied/failed outcomes:** DENIED/FAILED event tidak mengubah state bisnis; response tidak membocorkan data target di luar scope.
- **SEC-AUDIT-012 — fail-closed transaction:** kegagalan AuditEvent pada sensitive mutation membatalkan perubahan bisnis dalam transaction yang sama.
- **SEC-AUDIT-013 — append-only enforcement:** runtime DB role dan defensive trigger menolak UPDATE/DELETE atas AuditEvent, termasuk lewat direct SQL runtime credentials.
- **SEC-AUDIT-014 — audit read boundary:** audit.read diperlukan, filter allowlisted/pagination bounded, response sanitized; audit read tidak memberi akses ke evidence/secret atau kemampuan mutasi event.
- **SEC-AUDIT-015 — audit-read access telemetry:** setiap request audit.read termasuk DENIED/FAILED menghasilkan satu record minimal pada security-access telemetry terpisah; telemetry tidak berisi event payload/hasil query/PII/secret dan tidak memanggil AuditRecordPort (no recursive event). Jika telemetry write gagal, endpoint audit read fail-closed.
- **SEC-AUDIT-016 — telemetry integrity and retention:** telemetry memiliki append-only writer, integrity/sequence verification, least-privilege read, alert atas gap/tamper, dan retention/access policy terpisah; restore tidak boleh diam-diam menghapus atau memundurkan sequence telemetry.

### 9.3 Pengujian invitation dan staff lifecycle

- **IAM-USER-READ-001 — permission gate:** direktori staf hanya dapat dibaca dengan `identity.user.read`; missing/revoked permission ditolak.
- **IAM-USER-READ-002 — allowlisted query:** filter status/role/email dan pagination menerima hanya parameter allowlist serta batas page/pageSize; invalid/oversized query ditolak.
- **IAM-USER-READ-003 — response minimization:** response tidak memuat password/hash, session identifier/token, MFA secret, recovery code, invitation/reset token, atau PII yang tidak diperlukan.
- **IAM-USER-READ-004 — lifecycle visibility:** status INVITED/ACTIVE/SUSPENDED/DISABLED ditampilkan secara konsisten tanpa membuka credential atau mengubah lifecycle melalui read endpoint.


- **IAM-LIFE-001 — status allowlist:** hanya INVITED, ACTIVE, SUSPENDED, DISABLED; transisi mengikuti katalog lifecycle dan DISABLED terminal.
- **IAM-LIFE-002 — invitation token storage:** token acak, hash-only, expiry-bound; plaintext tidak muncul pada DB, logs, AuditEvent, analytics, atau plaintext Outbox.
- **IAM-LIFE-003 — invitation accept:** token valid terikat ke user/email; password setup, token consumption, email verification, status ACTIVE, dan AuditEvent atomik.
- **IAM-LIFE-004 — invitation expiry/replay:** token expired, revoked, consumed, malformed, atau untuk target berbeda ditolak tanpa perubahan state.
- **IAM-LIFE-005 — resend/revoke:** resend membatalkan token outstanding sebelumnya; revoke membuat token tidak dapat digunakan; concurrent resend/accept memiliki satu pemenang.
- **IAM-LIFE-006 — invitation idempotency:** key/payload sama aman; key sama payload berbeda conflict; role assignment tidak dapat diselundupkan melalui invitation.
- **IAM-LIFE-007 — no default credentials:** tidak ada default password, shared Owner, atau MFA secret bawaan; bootstrap harus authorized dan auditable.
- **IAM-LIFE-008 — transition guard:** INVITED→ACTIVE hanya melalui invitation acceptance; ACTIVE→SUSPENDED/DISABLED; SUSPENDED→ACTIVE/DISABLED; DISABLED terminal.
- **IAM-LIFE-009 — self-target denial:** actor tidak dapat suspend/disable akun sendiri; reactivation hanya untuk target SUSPENDED.
- **IAM-LIFE-010 — step-up/reason/idempotency:** lifecycle mutation ditolak tanpa fresh TOTP step-up session yang sama, reason, atau Idempotency-Key.
- **IAM-LIFE-011 — atomic audit:** kegagalan AuditEvent membatalkan perubahan User/invitation.
- **IAM-LIFE-012 — concurrent transitions:** stale expected state/version dan request bersamaan tidak menghasilkan dua transisi yang bertentangan.
- **IAM-LIFE-013 — email delivery safety:** secret invitation hanya dikirim ke target; retry memakai encrypted short-lived delivery envelope; tidak ada token pada telemetry.
- **IAM-LIFE-014 — disabled terminal:** tidak ada endpoint reactivation untuk DISABLED; historis User dan referensi tidak cascade-delete.

### 9.4 Pengujian session revocation dan authorization freshness

- **IAM-SESSION-001 — revoke-all coverage:** semua session target dicabut, termasuk MFA_PENDING.
- **IAM-SESSION-002 — atomic status/revocation:** suspend/disable, revoke sessions, AuditEvent berada dalam transaction boundary yang sama.
- **IAM-SESSION-003 — old cookie denied:** cookie/token dari session revoked ditolak pada request berikutnya, lintas API instance.
- **IAM-SESSION-004 — current authorization state:** setelah suspend/disable/revoke role commit, request berikutnya membaca ulang status User dan assignment permission dari database; tidak ada permission cache lintas-request pada runtime V1.
- **IAM-SESSION-005 — MFA challenge denied:** MFA_PENDING yang dicabut atau milik User non-ACTIVE tidak dapat menyelesaikan TOTP/recovery.
- **IAM-SESSION-006 — reactivation does not restore:** SUSPENDED→ACTIVE tidak mengaktifkan session/cookie/challenge lama.
- **IAM-SESSION-007 — idempotent revoke:** revoke-all replay identik aman; concurrent revoke/status change tidak menghidupkan session.
- **IAM-SESSION-008 — refresh boundary:** tidak ada refresh-token endpoint V1; bila kelak ditambahkan, wajib memeriksa User status dan session revocation yang sama.

### 9.5 Pengujian recovery-code rotation self-service

- **IAM-MFA-ROTATE-001 — current-session ownership:** hanya full session milik current user yang dapat merotasi recovery code; MFA_PENDING, target user ID, dan staff RBAC permission tidak menjadi jalur otorisasi.
- **IAM-MFA-ROTATE-002 — fresh same-session TOTP:** rotation memerlukan fresh TOTP step-up dari session yang sama; recovery-code login atau step-up pada session lain tidak memenuhi guard; freshness dikonsumsi setelah rotation.
- **IAM-MFA-ROTATE-003 — atomic replacement:** seluruh unused code lama direvoke dan hash code baru disimpan dalam satu transaksi; AuditEvent wajib atomik; kegagalan transaksi mempertahankan set lama.
- **IAM-MFA-ROTATE-004 — one-time disclosure and redaction:** plaintext set baru hanya dikembalikan sekali setelah commit; tidak masuk DB, log, AuditEvent, Outbox, telemetry, atau response berikutnya.
- **IAM-MFA-ROTATE-005 — concurrent rotation:** dua request memakai freshness yang sama tidak dapat menghasilkan dua set valid; hanya satu rotation berhasil dan request berikutnya memerlukan fresh step-up baru.

### 9.6 Pengujian Admin-assisted MFA recovery policy gate

- **IAM-MFA-ADMIN-001 — no generic reset:** Admin tidak dapat reset/revoke credential melalui generic user update atau RBAC permission.
- **IAM-MFA-ADMIN-002 — self-service separation:** Admin reset tidak menggunakan current-user recovery rotation atas target user.
- **IAM-MFA-ADMIN-003 — identity verification:** workflow belum dapat diaktifkan sebelum independent target identity verification policy disetujui ZiroCraft.
- **IAM-MFA-ADMIN-004 — dual-control gate:** enforce keputusan dual-control setelah policy ditetapkan; tidak menganggap satu operator cukup secara default.
- **IAM-MFA-ADMIN-005 — session and enrollment safety:** setiap approved reset mencabut semua session dan mengharuskan re-enrollment satu kali dengan expiry; tidak ada bypass/default secret.
- **IAM-MFA-ADMIN-006 — audit and notification:** actor, target, approver bila berlaku, reason, outcome, dan out-of-band notice dicatat tanpa secret.

### 9.7 Pengujian password recovery dan password change

- **IAM-PASS-001 — enumeration resistance:** request untuk email unknown, unverified, INVITED, ACTIVE, SUSPENDED, dan DISABLED menghasilkan response shape/status generik yang sama; timing tidak menjadi oracle yang praktis.
- **IAM-PASS-002 — eligibility:** hanya User ACTIVE + email_verified_at yang menerima delivery; invitation acceptance tetap jalur untuk INVITED.
- **IAM-PASS-003 — token storage/delivery:** reset token random 32-byte, SHA-256 hash-only, expiry-bound; plaintext tidak masuk DB/log/AuditEvent/analytics/Outbox plaintext/referrer/telemetry.
- **IAM-PASS-004 — token expiry/single-use:** expired, consumed, revoked, malformed, atau salah User token ditolak tanpa perubahan password.
- **IAM-PASS-005 — resend semantics:** request baru revoke token outstanding sebelumnya; hanya satu token outstanding per User.
- **IAM-PASS-006 — atomic reset:** password_hash update, token consume, all-session revoke termasuk MFA_PENDING, dan AuditEvent satu transaksi; audit failure rollback seluruhnya.
- **IAM-PASS-007 — concurrent confirmation:** dua confirm paralel menghasilkan tepat satu sukses; final password/session state konsisten.
- **IAM-PASS-008 — MFA preservation:** reset password tidak menghapus TOTP credential/recovery codes; login berikutnya tetap MFA_REQUIRED.
- **IAM-PASS-009 — no auto-login:** reset sukses tidak membuat session; user harus login ulang dan menyelesaikan MFA.
- **IAM-PASS-010 — rate limit/origin:** request/confirm dilindungi durable account+IP rate limit, Origin/CSRF, no-store; tidak ada permanent lockout.
- **IAM-PASS-011 — password policy:** minimum 12, maximum 128, no silent truncation, common/breached password deny bila checker tersedia; plaintext tidak dikirim ke pihak ketiga.
- **IAM-PASS-012 — self-service only:** Admin tidak dapat reset password target user; reset/change selalu terikat pada self identity dan verified recovery context.
- **IAM-PASS-013 — password change:** current password wajib benar; MFA-enabled user memerlukan same-session fresh TOTP step-up; all sessions revoked dan cookie clear.
- **IAM-PASS-014 — password audit redaction:** PASSWORD_RESET_REQUESTED/COMPLETED, PASSWORD_CHANGED, DENIED event tidak memuat password/hash/token/email plaintext; anonymous request memakai SYSTEM_WORKER identity + HMAC scope dan tidak mengungkap account match.

### 9.8 Pengujian first Owner bootstrap dan privileged-access recovery

- **IAM-BOOT-001 — no public bootstrap:** tidak ada HTTP/public signup route untuk first Owner atau last-operator recovery.
- **IAM-BOOT-002 — authorized deployment actor:** bootstrap hanya menerima authorized ZiroCraft deployment identity; event actor_type BOOTSTRAP, actor_user_id NULL, stable actor_reference.
- **IAM-BOOT-003 — empty installation guard:** bootstrap hanya berhasil pada installation yang belum memiliki completion marker dan belum memiliki Owner grant aktif.
- **IAM-BOOT-004 — fixed role assignment:** bootstrap hanya memberi role Owner yang berasal dari versioned deployment catalog; input tidak dapat memilih arbitrary role/permission.
- **IAM-BOOT-005 — invitation/password separation:** bootstrap menghasilkan INVITED User + invitation token hash-only; password hanya dibuat oleh recipient melalui invitation acceptance.
- **IAM-BOOT-006 — transaction/audit:** User, invitation, fixed Owner grant, completion marker, dan BOOTSTRAP AuditEvent atomik; audit failure rollback.
- **IAM-BOOT-007 — idempotency/concurrency:** operation reference + payload sama idempotent; payload berbeda conflict; dua bootstrap paralel hanya satu sukses.
- **IAM-BOOT-008 — secret hygiene:** email/token/password tidak muncul pada shell history, stdout/stderr, CI/deployment logs, DB plaintext, atau AuditEvent.
- **IAM-BOOT-009 — forced MFA:** setelah invitation acceptance, Owner hanya dapat mengakses current-user MFA enrollment/verification dan logout/session endpoints; seluruh privileged Admin/business permission ditolak sampai TOTP credential verified.
- **IAM-BOOT-010 — break-glass two-person:** last privileged operator recovery ditolak tanpa independent owner verification + requester/approver berbeda + valid time-bound authorization; tidak ada single-person bypass.
- **IAM-BOOT-011 — recovery audit/post-review:** recovery tooling menulis immutable BOOTSTRAP AuditEvent, revokes all sessions, forces MFA re-enrollment, dan menyimpan post-event review reference tanpa secret.
- **IAM-BOOT-012 — no direct credential mutation:** direct SQL password/MFA credential edits, dummy account, shared password, atau reopen bootstrap marker tidak menjadi supported recovery path.

### 9.9 Pengujian restore Identity security state tanpa RCJ

- **IAM-RESTORE-001 — session invalidation:** setelah restore, seluruh session hasil snapshot termasuk MFA_PENDING dianggap tidak tepercaya dan ditolak. Uji mekanisme invalidasi global/session-key rotation yang tersedia; cookie lama tidak boleh valid kembali setelah layanan dibuka.
- **IAM-RESTORE-002 — privileged credential recovery:** autentikasi privileged tetap ditutup sampai Owner dan akun privileged diverifikasi melalui sumber operasional tepercaya. Password reset dan MFA re-enrollment terkontrol dilakukan bila credential state tidak dapat dipastikan; tidak ada default password atau MFA bypass.
- **IAM-RESTORE-003 — User/RBAC reconciliation:** operator memverifikasi status User dan role assignment dari sumber tepercaya yang tersedia. Jika status SUSPENDED/DISABLED atau role revoke setelah restore point tidak dapat dipastikan, akses privileged tetap ditolak; snapshot lama tidak dianggap sebagai bukti state terkini.
- **IAM-RESTORE-004 — quarantine and operator sign-off:** API/authentication dan worker sensitif tidak dibuka sebelum checklist restore, bukti verifikasi, pengecualian, dan persetujuan operator tercatat. Missing/ambiguous evidence mempertahankan quarantine; tidak ada automatic journal replay.
- **IAM-RESTORE-005 — key recovery:** backup encryption key dan MFA envelope V1/V2 hanya digunakan dengan key version yang sah. Missing key, tampered ciphertext, atau premature key retirement tidak memiliki plaintext/bypass fallback. V1 tidak memiliki journal signing key.


### INT-OUTBOX — Outbox and Notification acceptance tests

| ID | Area | Acceptance criteria |
|---|---|---|
| INT-OUTBOX-001 — atomic source commit | API + PostgreSQL | Source business mutation and OutboxMessage commit in one transaction; rollback leaves neither source mutation nor Outbox row; no worker can observe uncommitted event |
| INT-OUTBOX-002 — concurrent worker claim | PostgreSQL concurrency | `FOR UPDATE SKIP LOCKED`/equivalent lease claim prevents two workers holding the same active lease; parallel workers can claim different eligible rows without starvation |
| INT-OUTBOX-003 — lease expiry and reclaim | Worker + PostgreSQL | Crashed worker lease expires; another worker safely reclaims row; stale lease owner cannot mark a reclaimed row processed |
| INT-OUTBOX-004 — at-least-once delivery deduplication | Worker/provider adapter | Provider timeout after successful send may retry; stable event/delivery idempotency prevents duplicate external effect where provider supports it; attempts remain recorded |
| INT-OUTBOX-005 — bounded retry schedule | Worker | Retryable timeout/5xx uses bounded exponential backoff with jitter and maximum attempts/age; every attempt is append-only; no unbounded hot loop |
| INT-OUTBOX-006 — permanent provider failure | Worker | Permanent 4xx follows failure taxonomy and reaches DEAD_LETTER/alert without mutating source business state |
| INT-OUTBOX-007 — unknown schema/poison event | Worker | Unsupported event/schema version is rejected safely, redacted, dead-lettered and alerted; payload is never guessed or silently reinterpreted |
| INT-OUTBOX-008 — controlled Admin replay | API + authorization | Replay requires `outbox.replay`, fresh MFA step-up, non-empty reason, `Idempotency-Key`, and DEAD_LETTER state; exact replay returns first result, changed payload conflicts, non-DEAD_LETTER returns `OUTBOX_NOT_REPLAYABLE`; event/payload/aggregate/deduplication identity remain immutable and AuditEvent commits atomically |
| INT-OUTBOX-009 — worker identity and payload redaction | Security | Worker uses workload identity, not Admin session; Outbox Admin views and error fields redact PII, NIK, evidence, credentials, provider secrets and raw payload |
| INT-OUTBOX-010 — template create/update validation | API + PostgreSQL | Create/update requires `notification.template.manage` and `Idempotency-Key`; `(code, channel)` uniqueness and channel/content allowlist enforced; PUT requires `expectedUpdatedAt`, stale value conflicts; exact replay does not duplicate AuditEvent |
| INT-OUTBOX-011 — delivery and attempt history | API + PostgreSQL | One NotificationDelivery per OutboxMessage/normalized recipient/channel; attempt number unique and append-only; retry never overwrites prior attempt |
| INT-OUTBOX-012 — notification privacy | API/security | Delivery list exposes recipient hash/masked value only; provider credentials and raw response payload are never returned; `notification.delivery.read` is separate from template permissions |
| INT-OUTBOX-013 — channel activation boundary | Integration | EMAIL/IN_APP are initial automatic channels; WHATSAPP/SMS are disabled unless separately implemented/configured; NUN WhatsApp coordination remains manual |
| INT-OUTBOX-014 — delivery failure isolation | Integration + PostgreSQL | Provider failure/dead-letter/replay never rolls back or mutates committed Booking/Payment/Operations source facts; retry/replay changes only delivery/outbox state and audit metadata |
| INT-OUTBOX-015 — lease expiry/reclaim | Worker + PostgreSQL | Expired lease is reclaimable; stale worker cannot complete/update after lease ownership changes; DB time is authoritative |
| INT-OUTBOX-016 — bounded retry and dead-letter | Worker | Transient failure uses bounded exponential backoff + jitter; default 12 attempts (configurable per adapter) leads to DEAD_LETTER and alert; no unbounded retry loop |
| INT-OUTBOX-017 — ambiguous external outcome | Worker/provider adapter | Timeout after possible provider success performs idempotent retry or provider lookup before repeated side effect; duplicate external effect is prevented |
| INT-OUTBOX-018 — replay after repair | API + worker | Admin replay only from DEAD_LETTER with permission, step-up, reason and Idempotency-Key; payload/event/dedupe key remain unchanged and domain guards re-run |
- Expense void/adjustment append-only dan memiliki reason/audit.
- Reconciliation tidak melebihi source transaction.
- Outbox enqueue berada dalam source transaction; rollback tidak mengirim.
- Worker claim/lease/reclaim, backoff, max attempts, dead-letter dan alert diuji.
- At-least-once duplicate delivery tidak menghasilkan duplicate business effect.
- Notification/provider outage tidak membatalkan source transaction yang telah commit.

## 10. Rangkaian pengujian Operations, Departure History, dan Restricted Evidence

Skenario Restricted Evidence adalah capability Core generik yang opsional per instalasi. Seluruh jalur KTP/Restricted Evidence tetap nonaktif pada NUN V1; tidak ada perubahan keputusan NIK-only checkout. Skenario manifest/history mengikuti batas operasional NUN: tidak ada attendance/check-in workflow dan tidak ada klaim bahwa peserta benar-benar hadir/berangkat.

### OPS-MANIFEST — acceptance scenarios
- **OPS-MANIFEST-001 — Manifest read requires operations.manifest.read and participant.pii.read:** Manifest read requires operations.manifest.read and participant.pii.read; missing either permission denies the request.
- **OPS-MANIFEST-002 — Actor must have access to the requested Departure:** Actor must have access to the requested Departure; cross-Departure and cross-installation references return safe denial/not-found.
- **OPS-MANIFEST-003 — Only Booking CONFIRMED records are eligible:** Only Booking CONFIRMED records are eligible; PENDING_PAYMENT, EXPIRED, CANCELLED, and other non-confirmed bookings are excluded.
- **OPS-MANIFEST-004 — CapacityAllocation must be ACTIVE and its departure_id must equal Booking.departure_id:** CapacityAllocation must be ACTIVE and its departure_id must equal Booking.departure_id; stale/mismatched allocations are excluded and surfaced for integrity review.
- **OPS-MANIFEST-005 — Only BookingParticipant ACTIVE rows are included in active manifest:** Only BookingParticipant ACTIVE rows are included in active manifest; CANCELLED/FORFEITED participants are excluded.
- **OPS-MANIFEST-006 — Manifest contains only registered participants and never infers attendance, check-in, present/absent, or actual departure.:** Manifest contains only registered participants and never infers attendance, check-in, present/absent, or actual departure.
- **OPS-MANIFEST-007 — participantReference is opaque and stable within the authorized response:** participantReference is opaque and stable within the authorized response; no raw NIK, database key, or evidence locator is exposed.
- **OPS-MANIFEST-008 — bookingReference is a safe business reference and cannot be used as an authorization credential for another endpoint.:** bookingReference is a safe business reference and cannot be used as an authorization credential for another endpoint.
- **OPS-MANIFEST-009 — fullName is returned only under the manifest permission contract:** fullName is returned only under the manifest permission contract; no additional identity attributes are implicitly included.
- **OPS-MANIFEST-010 — phoneMasked exposes only the last four digits:** phoneMasked exposes only the last four digits; raw phone requires a separate scoped participant PII use case and audit.
- **OPS-MANIFEST-011 — Intake completeness is a non-PII allowlisted projection:** Intake completeness is a non-PII allowlisted projection; it never includes NIK, address, health notes, emergency contact, or uploaded evidence.
- **OPS-MANIFEST-012 — Manifest never includes DOB, gender, NIK/ciphertext, registered address, hiking/SIMAKSI code, emergency-contact data, health/allergy notes, or free-text special notes.:** Manifest never includes DOB, gender, NIK/ciphertext, registered address, hiking/SIMAKSI code, emergency-contact data, health/allergy notes, or free-text special notes.
- **OPS-MANIFEST-013 — Full identity verification is a separate use case requiring participant.identity.read_full, fresh MFA step-up, reason, Booking/Participant scope, and AuditEvent.:** Full identity verification is a separate use case requiring participant.identity.read_full, fresh MFA step-up, reason, Booking/Participant scope, and AuditEvent.
- **OPS-MANIFEST-014 — Manifest cache/export/list projections preserve the same field allowlist and cannot be widened by query filters, sorting, or pagination.:** Manifest cache/export/list projections preserve the same field allowlist and cannot be widened by query filters, sorting, or pagination.

### OPS-HISTORY — acceptance scenarios
- **OPS-HISTORY-001 — History read requires operations.departure_history.read and authorized Departure scope:** History read requires operations.departure_history.read and authorized Departure scope; another Departure's history cannot be enumerated.
- **OPS-HISTORY-002 — History detail lookup verifies the history record belongs to the requested/authorized Departure and does not treat historyId as a credential.:** History detail lookup verifies the history record belongs to the requested/authorized Departure and does not treat historyId as a credential.
- **OPS-HISTORY-003 — First finalization is allowed only after Departure reaches a terminal state and the relevant operator-cancellation event/resolutions are terminal.:** First finalization is allowed only after Departure reaches a terminal state and the relevant operator-cancellation event/resolutions are terminal.
- **OPS-HISTORY-004 — First finalization creates revision 1 atomically with immutable Departure, product, schedule, Meeting Point, itinerary, roster, Booking, and registered-participant references.:** First finalization creates revision 1 atomically with immutable Departure, product, schedule, Meeting Point, itinerary, roster, Booking, and registered-participant references.
- **OPS-HISTORY-005 — History snapshot includes participants ever registered through an allocation on that Departure, including RELEASED allocations from reschedule/cancellation:** History snapshot includes participants ever registered through an allocation on that Departure, including RELEASED allocations from reschedule/cancellation; it does not assert attendance.
- **OPS-HISTORY-006 — Participants never allocated to the Departure are excluded:** Participants never allocated to the Departure are excluded; duplicate allocation history resolves to one participant reference under the defined snapshot rule.
- **OPS-HISTORY-007 — Snapshot contains opaque participant references and necessary historical display facts only:** Snapshot contains opaque participant references and necessary historical display facts only; it excludes full NIK, identity documents, payment proof, Restricted Evidence, and unnecessary PII.
- **OPS-HISTORY-008 — Finalization is a separate Admin action:** Finalization is a separate Admin action; TripExecution complete/abort never creates Departure History automatically.
- **OPS-HISTORY-009 — Correction appends revision N+1 with reason, actor, expectedUpdatedAt, Idempotency-Key, step-up, and AuditEvent:** Correction appends revision N+1 with reason, actor, expectedUpdatedAt, Idempotency-Key, step-up, and AuditEvent; prior revisions/snapshots are immutable.
- **OPS-HISTORY-010 — Concurrent finalization/correction serializes on Departure/current revision:** Concurrent finalization/correction serializes on Departure/current revision; stale or duplicate requests cannot create duplicate revisions or mixed roster snapshots.

### EVD-ACCESS — acceptance scenarios
- **EVD-ACCESS-001 — Restricted Evidence capability is disabled for NUN V1:** Restricted Evidence capability is disabled for NUN V1; KTP upload/intake/search/read routes and permissions are not enabled and are not a Booking prerequisite.
- **EVD-ACCESS-002 — An installation may enable generic Restricted Evidence only through explicit policy/configuration and a reviewed storage, retention, Legal Hold, and authorization setup.:** An installation may enable generic Restricted Evidence only through explicit policy/configuration and a reviewed storage, retention, Legal Hold, and authorization setup.
- **EVD-ACCESS-003 — Evidence intake requires evidence.intake, an authorized typed subject scope, approved evidence type/purpose, CLEAN scan result, and valid retention provenance:** Evidence intake requires evidence.intake, an authorized typed subject scope, approved evidence type/purpose, CLEAN scan result, and valid retention provenance; client cannot choose arbitrary subject or storage location.
- **EVD-ACCESS-004 — Evidence intake cannot create an unscoped record, bind evidence to a different Booking/Participant, or reuse an existing evidence record across subjects.:** Evidence intake cannot create an unscoped record, bind evidence to a different Booking/Participant, or reuse an existing evidence record across subjects.
- **EVD-ACCESS-005 — Restricted Evidence search requires evidence.restricted.search and explicit Booking/Participant/Departure scope:** Restricted Evidence search requires evidence.restricted.search and explicit Booking/Participant/Departure scope; name/phone filters additionally require participant.pii.read.
- **EVD-ACCESS-006 — Evidence search never accepts NIK as a search key and never returns storage keys, permanent URLs, binary, cross-scope metadata, or evidence belonging to another subject.:** Evidence search never accepts NIK as a search key and never returns storage keys, permanent URLs, binary, cross-scope metadata, or evidence belonging to another subject.
- **EVD-ACCESS-007 — Single-record metadata read requires evidence.restricted.metadata.read and subject scope:** Single-record metadata read requires evidence.restricted.metadata.read and subject scope; PII is masked by default and metadata permission does not grant file access.
- **EVD-ACCESS-008 — Binary access requires evidence.restricted.file.read, fresh MFA step-up, explicit purpose/reason, subject scope, and AuditEvent:** Binary access requires evidence.restricted.file.read, fresh MFA step-up, explicit purpose/reason, subject scope, and AuditEvent; delivery is short-lived/read-only and no permanent URL is returned.
- **EVD-ACCESS-009 — Disclosure requires evidence.disclose, verified recipient and authority/legal-basis reference, explicit scope/purpose, fresh step-up, and durable audit before or atomically with disclosure.:** Disclosure requires evidence.disclose, verified recipient and authority/legal-basis reference, explicit scope/purpose, fresh step-up, and durable audit before or atomically with disclosure.
- **EVD-ACCESS-010 — Search, metadata read, file read, and disclosure permissions are independent:** Search, metadata read, file read, and disclosure permissions are independent; one grant never implies another capability.
- **EVD-ACCESS-011 — Restricted binary uses encrypted restricted storage and is never delivered through MediaAsset public URL, CMS/Catalog library, public API, or ordinary Finance/Operations response.:** Restricted binary uses encrypted restricted storage and is never delivered through MediaAsset public URL, CMS/Catalog library, public API, or ordinary Finance/Operations response.
- **EVD-ACCESS-012 — Retention and Legal Hold apply to Restricted Evidence:** Retention and Legal Hold apply to Restricted Evidence; missing policy/provenance or uncertain hold state blocks destructive action, and historical KTP records are handled only through audited legacy disposition—not new intake.

### IDENTITY-POLICY — installation-bound identity policy acceptance
- **IDENTITY-POLICY-004 — Versioned policy binding:** Checkout context and resulting Booking bind the exact installation policy version; later policy edits do not silently reinterpret existing participant identity data or historical Booking snapshots.
- **IDENTITY-POLICY-005 — Allowed document and issuer rules:** Only document types enabled by the installation policy are accepted; required issuer country must be valid ISO 3166-1 alpha-2; unsupported type or missing required issuer is rejected.
- **IDENTITY-POLICY-006 — Generic encrypted identity reference:** Identity reference is stored only as non-empty ciphertext with policy/version provenance; plaintext NIK/passport is never persisted, logged, exposed as a public identifier, or used to infer citizenship.
- **IDENTITY-POLICY-007 — Optional evidence capability:** NUN V1 policy requires no identity evidence and rejects/omits identity upload intent or KTP evidence; a separate installation that explicitly requires generic evidence must bind exactly one approved evidence record to the same participant and Booking without making it a Core checkout dependency.
- **IDENTITY-POLICY-008 — Configurable registered address:** NUN V1 requires encrypted registered address; another installation may omit it when its policy allows. No universal KTP-specific field/constraint or KTP_FRONT deferred-trigger dependency may be reintroduced into Core.

## 11. Data dan lingkungan pengujian

- Gunakan fixture builder yang menghasilkan UUID/reference unik dan relasi valid.
- Jangan menggunakan data peserta/PII nyata pada test; gunakan synthetic values.
- Test secrets dibuat sementara dan tidak pernah dicommit.
- Test environment harus memisahkan database dan storage dari development/production.
- Test cleanup tidak boleh bergantung pada urutan test; gunakan isolated transaction/schema/database sesuai kemampuan test.
- Seed RBAC eksplisit per test; jangan mengandalkan role default implisit.
- Uji multi-tenant tidak diperlukan dalam satu deployment NUN V1; isolasi deployment per klien tetap diuji di deployment/architecture layer.

## 12. Gerbang kualitas CI

Workflow CI pada `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` mendefinisikan Rush install, Prisma validation/client generation, migration deployment, PostgreSQL schema/catalog assertions, Media Runtime/Team Directory/retention assignment behavior tests, M1–M3 SQL behavior/concurrency tests, Finance importer fixture, backup runtime checks, lint, build, typecheck, dan test. CI #3428 pada SHA tersebut berstatus SUCCESS. Workflow belum memiliki separate formatting step. Audit ini membaca workflow/run evidence, tetapi tidak menjalankan CI baru.

Setiap PR yang mengubah schema wajib menjalankan clean migration dan catalog assertions. Setiap PR use case wajib menjalankan unit/integration tests relevan dan negative authorization. Test yang memerlukan provider eksternal menggunakan deterministic fake/sandbox, bukan live production credential.

Release gate minimum:
1. CI seluruh job hijau.
2. Migration clean deploy/upgrade dan catalog assertions hijau.
3. Critical concurrency suite hijau.
4. Security negative tests dan data leak tests hijau.
5. OpenAPI/API contract tidak drift.
6. Docs, traceability, lifecycle dan status implementasi diperbarui.
7. Tidak ada critical/high vulnerability atau exception yang belum disetujui.

## 13. Kriteria pengecualian

Waiver test hanya boleh digunakan bila:
- test tidak dapat dijalankan karena dependency eksternal yang tidak tersedia;
- ada penjelasan risiko, scope, owner, expiry date, dan compensating control;
- tidak mencakup bypass authorization, payment/capacity concurrency, PII/evidence exposure, atau data integrity critical path;
- CI tetap menunjukkan secara eksplisit test mana yang di-waive.

Flaky test tidak boleh diselesaikan dengan retry tanpa diagnosis. Temukan race, isolation leak, time dependency, shared fixture, atau environment instability sebagai root cause.



Dependensi pengujian tingkat schema untuk SG-001 sampai SG-008 dijelaskan pada [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md) dan [Kontrak Restricted Evidence dan Checkout Upload](identity-security-implementation-specification.md). Pengujian terkait menjadi wajib setelah setiap migration disetujui dan digabung.


## 14. Rangkaian pengujian keamanan Identity pada PostgreSQL

`identity-security.postgres.integration.spec.ts` menggunakan dua koneksi Prisma independen untuk membuktikan satu matched TOTP counter hanya dapat dikonsumsi oleh satu session secara concurrent, challenge MFA_PENDING yang expired ditolak, dan rate limit account/IP dibagi lintas instance. Suite ini dilewati bila `DATABASE_URL` tidak tersedia; workflow `main` mendefinisikan PostgreSQL 18.7 dan `rush test`. CI #3428 pada SHA `65e13f52b537bfb7b213f3952837963a36d6e938` SUCCESS. Recovery-code single-use/rotation rollback dan Origin middleware behavior memiliki test source; full NestJS/browser route E2E, session revocation lifecycle tambahan, dan encryption restore drill tetap belum terbukti.

Audit test source `main` menemukan unit/integration test Origin policy/middleware, tetapi tidak menemukan test API/browser yang menjalankan mutasi melalui route CrewProfile atau CrewRoster untuk membuktikan synchronizer-token coverage. Origin policy global tersedia sebagai kontrol alternatif; ketiadaan test route spesifik adalah gap bukti, bukan bukti exploit. Booking checkout, Midtrans webhook, refund policy calculator, dan alokasi pembayaran end-to-end belum mempunyai runtime implementation/test path pada `main`; SQL M1 memeriksa constraint DP tepat 50%. M3A SQL probes memeriksa katalog constraint/trigger dan definisi guard, termasuk invariant alokasi agregat, adjustment/refund reservation, serta snapshot; uji numerik di dalamnya hanya menghitung contoh pembulatan/hari. Itu bukan eksekusi algoritme stable largest-remainder, API checkout, atau kalkulator refund. CMS Page/Team Directory HTTP integration tests, CMS Media HTTP integration tests, dan Team Directory controller tests sudah tersedia pada `main`; Catalog Media, IAM-014, Finance Reconciliation, RefundPayoutException, serta lima kelompok mutasi tanpa CsrfGuard masih memerlukan route-level security tests.


## 15. Uji penerimaan keputusan Owner — 9–10 Desember 2026

### 15.1 Refund peserta dan pembatalan sebagian rombongan
- Booking berisi lima peserta dengan pembayaran agregat harus dapat membatalkan satu peserta tanpa mengubah status empat peserta lain.
- `BKG-CANCEL-013`: dua peserta berbeda mengajukan cancellation request PARTICIPANT bersamaan; keduanya boleh tersimpan dan tidak saling memblokir.
- `BKG-CANCEL-014`: dua request aktif untuk peserta yang sama ditolak oleh partial UNIQUE; request yang sudah terminal dapat diikuti request baru bila masih eligible.
- `BKG-CANCEL-015`: scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan pada Booking yang sama; uji race dengan Booking row lock dan kedua urutan kedatangan.
- `BKG-CANCEL-016`: approval scope PARTICIPANT hanya mengubah peserta sasaran menjadi CANCELLED; Booking/peserta lain tetap aktif. H-3 mengubah peserta terkait menjadi FORFEITED tanpa refund.
- `BKG-CANCEL-017`: approval scope BOOKING/PARTICIPANT tidak otomatis melepas CapacityAllocation; pelepasan hanya terjadi melalui aksi Admin terpisah dengan permission, alasan, audit, dan idempotency.
- `BKG-CANCEL-018`: ketika seluruh BookingParticipant menjadi CANCELLED/FORFEITED melalui keputusan participant-level, Booking.status tetap pada status terakhir dan tidak ada workflow penutupan otomatis; manifest kosong untuk Booking tersebut, collectibleBalance nol, gross PaymentObligation/ledger historis tetap immutable, dan CapacityAllocation tidak dilepas/diubah otomatis. Booking hanya menjadi CANCELLED melalui scope BOOKING atau operator Departure cancellation yang sah.
- Dua peserta berbeda boleh memiliki cancellation request PARTICIPANT aktif secara bersamaan; dua request aktif untuk peserta yang sama ditolak. Request scope BOOKING dan PARTICIPANT saling eksklusif di bawah Booking row lock.
- Persetujuan scope PARTICIPANT mengubah hanya peserta sasaran menjadi CANCELLED; Booking dan peserta lain tetap aktif. Scope BOOKING membatalkan Booking sesuai policy.
- Forfeiture H-3 mengubah peserta terkait menjadi FORFEITED tanpa membuat refund; status peserta terminal tidak dapat diaktifkan kembali otomatis.
- Persentase refund dihitung dari nominal yang telah dibayarkan untuk peserta terkait, bukan dari total harga Booking.
- Batas policy: H-14 atau lebih awal = 100%; H-13 sampai H-7 = 50%; di bawah H-7 sampai H-0 = 0%.
- Uji DP tepat 50% dan FULL 100% untuk memastikan paid-share per peserta konsisten dengan total PaymentObligation agregat; request client yang menyertakan persentase/nominal DP harus ditolak.
- Refund 50% harus menghasilkan partial refund yang valid, tidak melebihi paid-share peserta, dan hanya satu payout sukses untuk satu Refund.
- Payout untuk Refund harus sama persis dengan `approved_amount`; dua completion sukses yang berjalan bersamaan atau payout kedua untuk `refund_id` yang sama hanya boleh menghasilkan satu payout, ditolak oleh constraint UNIQUE (`refund_id`); retry setelah attempt FAILED menggunakan attempt_number baru dan tetap hanya satu payout sukses.
- Satu Refund peserta dapat merujuk sumber pembayaran DP dan BALANCE melalui join table; setiap sumber wajib memiliki alokasi transaksi untuk peserta yang sama, sumber lintas peserta ditolak, SUM(source_amount) per Refund harus sama dengan requested_amount; source_amount tidak boleh melebihi refundable net share allocation setelah reservation Refund aktif lain, dan total active commitments tidak boleh melampaui paid-share peserta.
- Uji pembatalan peserta sebelum BALANCE dan setelah BALANCE: sumber transaksi refund hanya mencakup nominal yang benar-benar diterima untuk peserta tersebut.
- Uji alokasi transaksi agregat ke peserta dengan pembulatan largest-remainder, tie-breaker stabil, replay idempoten, dan invariant jumlah alokasi = nominal transaksi sumber.
- Uji under/overpayment: dana exception tidak boleh dialokasikan sebagai pembayaran yang diakui sebelum rekonsiliasi Admin yang diaudit.
- Uji penggabungan beberapa receipt exception untuk memenuhi satu tahap dengan nominal tepat; satu PaymentTransaction dan beberapa PaymentExceptionApplication harus commit atomik.
- Uji RETURN_FUNDS dengan payout reference dan bukti `REFUND_PROOF` yang diunggah melalui intent milik PaymentException yang sama; penautan asset lintas exception harus ditolak. Uji pembacaan binary dengan permission `payment.exception.proof.read`, step-up terbaru, alasan, dan audit. Uji CLOSE_DUPLICATE/CLOSE_INVALID, event provider duplikat, signature tidak valid, serta larangan aktivasi ulang otomatis pada Booking EXPIRED.
- Uji batch adjustment append-only: minimal dua peserta berbeda, jumlah delta nol, satu Booking/transaksi sumber, saldo net peserta tidak negatif, total alokasi tetap sama dengan transaksi sumber, batch atomik/idempoten, dan ledger alokasi lama tidak berubah. Uji single-sided/non-zero-sum batch harus ditolak.
- Slot peserta yang CANCELLED tidak dialihkan otomatis; CapacityAllocation tidak dilepas otomatis. Perubahan kapasitas hanya melalui aksi Admin terotorisasi dan audit.

### 15.2 Forfeiture H-3, expiry instruksi awal, dan worker Booking

- Peserta ACTIVE yang masih memiliki remainingAmount saat H-3 berubah menjadi FORFEITED; slot dan paid-share hangus tanpa refund, unpaid remainder tidak lagi ditagih, peserta lain yang telah lunas tetap ACTIVE.
- Peserta lain dalam Booking yang sama tetap aktif bila kewajibannya terpenuhi.
- H-0 cancellation menghasilkan refund 0%, status peserta terminal, dan slot hangus.
- Tidak ada toleransi otomatis karena peserta masih berkomunikasi dengan Admin.
- Callback/payment yang terlambat tidak boleh mengaktifkan kembali peserta atau Booking secara otomatis.
- Pastikan atribusi paid-share, rounding, forfeiture, dan rekonsiliasi agregat tidak membuat total alokasi peserta melebihi PaymentTransaction/PaymentObligation.
- **BKG-LIFECYCLE-001 — provider transaction expiry:** sebelum expiry provider yang tervalidasi, worker tidak mengubah Booking, instruction, atau allocation. Setelah Midtrans menyatakan transaksi expired dan Get Status memastikan tidak ada pembayaran sukses sebelum expiry, Booking menjadi EXPIRED, instruction terkait menjadi REVOKED, dan CapacityAllocation ACTIVE menjadi RELEASED dalam satu transaksi. Jika provider tidak memberi expiry, tidak ada TTL lokal 15 menit.
- **BKG-LIFECYCLE-002 — exactly-once expiry:** worker diulang atau berjalan paralel; Booking hanya ditransisikan sekali, allocation counter berkurang sekali, serta satu set BookingStatusHistory/AuditEvent/Outbox yang konsisten tercatat.
- **BKG-LIFECYCLE-003 — authenticated provider time:** callback yang diterima setelah deadline tetapi memiliki provider transaction timestamp terautentikasi sebelum deadline tidak salah diklasifikasikan sebagai late payment. Jika Booking sudah EXPIRED dan allocation RELEASED, tidak ada reaktivasi atau reacquisition otomatis; kasus direkonsiliasi Admin.
- **BKG-LIFECYCLE-004 — genuinely late/ambiguous payment:** timestamp provider setelah deadline atau bukti waktu tidak tepercaya masuk PaymentException/reconciliation; tidak membuat Booking CONFIRMED, tidak mengubah PaymentObligation menjadi PAID, dan tidak mengambil kapasitas kembali otomatis.
- **BKG-LIFECYCLE-005 — H-3 participant forfeiture:** pada H-3, hanya BookingParticipant ACTIVE dengan remainingAmount > 0 menjadi FORFEITED; paid-share hangus, unpaid remainder dikeluarkan dari collectibleBalance, peserta yang telah lunas tetap ACTIVE, dan tidak dibuat Refund.
- **BKG-LIFECYCLE-006 — idempotency/concurrency:** expiry worker yang berjalan paralel atau berlomba dengan payment verification menghasilkan satu transisi Booking, satu pelepasan allocation, dan satu set history/audit/outbox; H-3 worker yang berjalan paralel atau berlomba dengan cancellation/payment verification menghasilkan satu state peserta yang sah tanpa double forfeiture/refund, dan tidak pernah melepas CapacityAllocation otomatis.
- **BKG-LIFECYCLE-007 — provider expiry vs H-3:** expiry instruksi BALANCE mengikuti expiry provider yang dikonfigurasi/terverifikasi; tidak ada TTL 15 menit yang diwariskan. H-3 adalah deadline pelunasan peserta dan tidak boleh diperlakukan sebagai provider transaction expiry.

### 15.3 Reschedule Booking

- Reschedule atas permintaan pelanggan memindahkan seluruh Booking dan semua peserta; pemindahan sebagian peserta tidak didukung V1.
- Maksimal satu pemindahan Departure per Booking; permintaan pelanggan yang diterima setelah batas H-7 sebelum jadwal awal ditolak. RESCHEDULE dari pembatalan operator memakai resolution operator dan batas satu pemindahan yang sama.
- Target harus kompatibel pada product/participation type/capacity unit, menyediakan Meeting Point yang sama, dan memiliki kapasitas.
- Harga, snapshot, dan PaymentObligation tetap; tidak ada charge/refund selisih atau repricing.
- Uji alokasi tujuan lebih dahulu; jika tujuan penuh atau gagal, transaksi rollback dan alokasi asal tetap ACTIVE.
- Uji allocation_sequence 1 untuk alokasi awal dan 2 untuk satu pemindahan; pemindahan kedua ditolak dan tidak membuat sequence ketiga.
- Uji replay idempotency, konflik key sama dengan payload berbeda, dua reschedule bersamaan, dan audit aktor/alasan/Departure asal-tujuan.
- **BKG-RESCHEDULE-001 — authorization and command boundary:** hanya Admin dengan booking.reschedule.manage, fresh MFA step-up, reason, dan Idempotency-Key dapat mencatat permintaan pelanggan; pelanggan tidak memiliki endpoint mutasi reschedule langsung.
- **BKG-RESCHEDULE-002 — customer policy:** CUSTOMER_REQUEST hanya diterima ketika Departure asal PUBLISHED dan permintaan diterima paling lambat H-7; target harus sesuai product/participation type dan Meeting Point compatibility serta memiliki kapasitas.
- **BKG-RESCHEDULE-003 — whole Booking and terminal participants:** semua peserta dan Booking dipindahkan bersama; peserta CANCELLED/FORFEITED tetap terminal dan tidak masuk manifest tujuan; participant_count/capacity snapshot tidak dikurangi.
- **BKG-RESCHEDULE-004 — commercial immutability:** harga, BookingPriceSnapshot, refund-policy snapshot, add-on snapshot, dan PaymentObligation tidak berubah; tidak ada biaya tambahan, repricing, atau refund selisih.
- **BKG-RESCHEDULE-005 — shared one-time limit:** setelah satu reschedule customer atau operator digunakan, jalur lain tidak dapat melakukan pemindahan kedua; operator path harus berasal dari DepartureCancellationResolution yang sah.
- **BKG-RESCHEDULE-006 — rollback and replay:** target penuh, stale source, atau forced failure tidak mengubah Booking/source allocation/counter; replay idempotent mengembalikan hasil pertama dan payload berbeda konflik.

### 15.4 Snapshot komersial Booking

- **BKG-SNAPSHOT-001 — Open Trip source snapshot:** saat Open Trip checkout commit, Booking menyimpan product/package, harga efektif, currency, Meeting Point, itinerary, add-on, terms, dan refund-policy snapshot yang berasal dari pilihan/konfigurasi yang tervalidasi pada transaksi tersebut.
- **BKG-SNAPSHOT-002 — Private Trip source snapshot:** saat Offer diterima, Booking mengambil nilai komersial dari Offer SENT yang diterima dan membekukan harga, currency, participant_count, Meeting Point, itinerary, line items, terms, dan policy yang disepakati; bukan membaca ulang harga master publik.
- **BKG-SNAPSHOT-003 — master revision isolation:** perubahan atau publikasi baru pada Product, PricePackage, MeetingPoint, itinerary, add-on, atau refund policy setelah Booking commit tidak mengubah snapshot Booking yang sudah ada.
- **BKG-SNAPSHOT-004 — atomicity and immutability:** kegagalan checkout/Offer acceptance me-rollback Booking, participant, snapshot, PaymentObligation, dan CapacityAllocation bersama-sama; snapshot historis tidak dapat diedit/dihapus melalui Admin API atau mutasi master.
- **BKG-SNAPSHOT-005 — participant roster freeze:** setelah Booking commit, tidak ada API/use case untuk menambah, mengganti, atau menghapus BookingParticipant; `participant_count` dan allocation participant snapshot tetap. CANCELLED/FORFEITED hanya mengubah lifecycle/eligibility, bukan participant snapshot, capacity units, atau slot peserta lain.
- Uji source-to-snapshot currency/amount consistency dan pastikan nilai Open Trip serta Private Trip tidak tercampur atau diambil dari source revision yang salah.
### 15.5 Input NIK tanpa unggahan KTP
- Checkout berhasil tanpa file identitas.
- NIK divalidasi sebagai string 16 digit; angka nol di depan tidak hilang.
- NIK disimpan terenkripsi, dimasking pada response/tampilan, dan tidak muncul di log, analytics, tracing, atau error telemetry.
- API/UI tidak menyediakan endpoint, tombol, upload intent, scanner status, atau penyimpanan foto KTP.
- M1A pada PR #128 telah menghapus guard upload KTP dari schema/migration `main`; test migrasi dan catalog harus terus memastikan tidak ada `TemporaryRestrictedUpload`, guard/trigger KTP_FRONT, atau dependency checkout terhadap KTP evidence.

### 15.6 Integrasi Midtrans
- Sandbox menguji instruksi FULL, DEPOSIT, BALANCE, webhook signature, duplicate/replay, out-of-order, amount/currency mismatch, expiry, dan callback terlambat.
- Browser redirect atau response frontend tidak dapat mengubah status pembayaran.
- Merchant secret tidak pernah muncul di frontend, repository, atau log.
- Metode pembayaran hanya ditampilkan jika aktif pada merchant NUN.
- Refund API yang tidak didukung metode tertentu dialihkan ke payout manual yang tercatat; sistem tidak mengklaim semua refund otomatis.


## PAY-RECON — Payment source reconciliation acceptance tests

- **PAY-RECON-001 — canonical incoming source:** accept only committed/accepted PaymentTransaction as incoming source; reject PaymentSubmission, raw provider event, PaymentException receipt/application queue as a standalone source, and unapplied receipt. A finalized PaymentExceptionResolution RETURN_FUNDS is accepted only through the separate PAYMENT_EXCEPTION_RETURN source type, never as inflow.
- **PAY-RECON-002 — canonical outgoing sources:** accept successful RefundPayout for normal refund outflow, VERIFIED RefundPayoutException for exceptional refund cash-out, and finalized PaymentExceptionResolution RETURN_FUNDS for exception-return outflow; reject PENDING/FAILED/UNKNOWN/EXTERNAL_DUPLICATE attempts without a VERIFIED exception, PENDING_REVIEW/REJECTED RefundPayoutException, non-return resolutions, and duplicate counting of linked attempt/source facts.
- **PAY-RECON-003 — typed source identity:** require exactly one source type/FK pair; reject mismatched type, both FKs, neither FK, missing source, and cross-installation/source scope.
- **PAY-RECON-004 — statement-line uniqueness:** same provider/account/statement-line tuple cannot be attached to a second source or ReconciliationRecord, including concurrent requests.
- **PAY-RECON-005 — idempotency and conflict:** identical replay returns first record; same statement-line identity with changed amount/currency/source/payload returns conflict and creates no second match.
- **PAY-RECON-006 — amount/currency ceiling:** positive amount and matching currency required; partial match allowed; cumulative reconciled amount cannot exceed the selected canonical source amount under its source-row lock: PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, or finalized PaymentExceptionResolution RETURN_FUNDS.
- **PAY-RECON-007 — discrepancy isolation:** unmatched, duplicate, amount mismatch, date mismatch, or wrong currency creates discrepancy/audit finding only; no PaymentTransaction, RefundPayout, Booking, PaymentObligation, Refund, or cash-recognition mutation.
- **PAY-RECON-008 — immutable correction:** no update/delete; unmatch/reversal and re-match require explicit new audited/idempotent records and a distinct or formally released statement-line identity.
- **PAY-RECON-009 — exception return source:** finalized PaymentExceptionResolution RETURN_FUNDS can be selected as the one PAYMENT_EXCEPTION_RETURN source; pending/failed attempts and non-return resolutions are rejected.
- **PAY-RECON-010 — exception return ceiling:** currency/amount match and cumulative reconciliation ceiling are enforced under resolution source lock.
- **PAY-RECON-011 — duplicate refund cash-out source:** only VERIFIED RefundPayoutException may be selected as REFUND_PAYOUT_EXCEPTION; PENDING_REVIEW/REJECTED or EXTERNAL_DUPLICATE attempt without verified exception is rejected.
- **PAY-RECON-012 — duplicate refund cash-out ceiling:** source row and statement-line identity are locked atomically; currency must match and cumulative unreversed matches cannot exceed verified exception amount.
- **PAY-RECON-013 — full reversal only:** append one immutable reversal for the exact original amount under source/original-match locks; partial, duplicate, stale-scope, or missing reason/evidence/idempotency reversal is rejected.
- **PAY-RECON-014 — statement-line identity remains reserved:** reversal does not free provider/account/line tuple; rematch requires a new statement-line identity and cannot mutate/delete original.

## FIN-RECON — Finance reconciliation acceptance tests

- **FIN-RECON-001 — source coverage:** reconciliation list/report distinguishes PaymentTransaction inflows, successful RefundPayout outflows, VERIFIED RefundPayoutException exceptional refund cash-outs, and finalized PaymentException RETURN_FUNDS outflows without treating ReconciliationRecord as cash.
- **FIN-RECON-002 — exact source binding:** every record binds one and only one canonical source and inherits/validates source currency.
- **FIN-RECON-003 — statement reference deduplication:** provider + settlement account + statement line is unique and protected against concurrent claims.
- **FIN-RECON-004 — replay behavior:** exact replay is idempotent; altered payload on same statement identity is a conflict.
- **FIN-RECON-005 — cumulative source ceiling:** concurrent partial matches cannot exceed the canonical source amount.
- **FIN-RECON-006 — payout eligibility:** only successful RefundPayout counts; failed/pending attempts never enter outgoing reconciliation or cash totals.
- **FIN-RECON-011 — exception return outflow:** finalized PaymentExceptionResolution RETURN_FUNDS is a separately labelled outgoing-cash sub-metric; pending/failed return attempts are excluded.
- **FIN-RECON-012 — exception return reconciliation isolation:** reconciliation match amount is a control metric only and never adds a second cash-out recognition beside its finalized RETURN_FUNDS source.
- **FIN-RECON-013 — duplicate refund transfer cash-out:** only VERIFIED RefundPayoutException is a typed exceptional refund cash-out source; PENDING_REVIEW/REJECTED and EXTERNAL_DUPLICATE attempt alone are not cash facts; reconciliation is capped by exception amount and separately reported from canonical RefundPayout.
- **FIN-RECON-007 — exception receipt non-duplication:** PaymentException receipt is not separately counted after application into PaymentTransaction; unresolved exception remains a separate unapplied-receipt measure.
- **FIN-RECON-008 — no duplicate recognition:** reports count PaymentTransaction, RefundPayout, VERIFIED RefundPayoutException, and finalized exception-return resolution once each in separate cash metrics; never add linked ReconciliationRecord or payout attempt amounts.
- **FIN-RECON-009 — discrepancy resolution controls:** source/statement mismatch does not mutate facts; any source-domain resolution uses its owning use case, permission, step-up policy, reason, idempotency, and AuditEvent.
- **FIN-RECON-010 — authorization and audit:** reject cross-source/account scope, unauthorized read/create/reverse, stale/missing required step-up, and missing reason/evidence; audit successful matching, reversal, import, export, and sensitive reference access.
- **FIN-RECON-014 — reversal accounting:** source ceiling is calculated from unreversed match amounts; a full reversal releases exactly the original amount without creating/removing cash or source facts.
- **FIN-RECON-015 — import provenance:** system import is workload-only and requires batch/row reference, canonical payload hash, workload identity, and idempotency; missing/partial provenance or Admin invocation is denied.
- **FIN-RECON-016 — permanent line identity:** reversal never releases statement-line uniqueness; corrected rematch uses a new line identity.


## FIN-OVERVIEW — Finance overview acceptance tests

- **FIN-OVERVIEW-001 — Booking value is not cash:** Booking value uses Booking price snapshot and selected Booking status scope; never label it as revenue or add it to recognized inflow.
- **FIN-OVERVIEW-002 — recognized inflow:** count each committed PaymentTransaction exactly once using received_at; exclude PaymentSubmission, PaymentException receipt, raw provider event, and ReconciliationRecord.
- **FIN-OVERVIEW-003 — successful refund outflow:** count each RefundPayout exactly once using paid_at; exclude Refund requested/approved amount and every non-successful RefundPayoutAttempt state (PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE). Show VERIFIED RefundPayoutException separately using transferred_at and finalized PaymentException RETURN_FUNDS separately using resolved_at; exclude PENDING_REVIEW/REJECTED exceptions and non-finalized return attempts.
- **FIN-OVERVIEW-004 — outstanding obligation:** calculate collectible outstanding as `SUM(BookingParticipant.remainingAmount)` for ACTIVE participants only, scoped to payable Booking/PaymentObligation state. Do not use gross `PaymentObligation.amount_due - committed PaymentTransaction total` after participant CANCELLED/FORFEITED; unpaid terminal-participant shares are not collectible. Keep gross obligation/payment coverage as a separate historical/status fact, exclude terminal/non-payable obligations, and never treat outstanding as cash.
- **FIN-OVERVIEW-005 — expense measure:** sum RECORDED Expense by occurred_at; exclude VOIDED rows and do not include attachment rows as expense facts.
- **FIN-OVERVIEW-006 — FinanceAdjustment separation:** show signed FinanceAdjustment total separately by currency/created_at; do not add it to cash, refund, Expense, Booking value, or outstanding obligation.
- **FIN-OVERVIEW-007 — PaymentException queue:** show count/amount by current status; OPEN/UNDER_REVIEW queue is not cash, and CLOSE_DUPLICATE/CLOSE_INVALID terminal resolutions must not be misclassified as unresolved cash or outflow.
- **FIN-OVERVIEW-008 — currency/date/join safety:** group by currency, apply each metric's own date basis, and aggregate one-to-many sources before joins so allocations/attachments/reconciliation matches cannot multiply source amounts.

## FIN-EXPENSE — Expense lifecycle acceptance tests

- **FIN-EXPENSE-001 — create validation:** require active category, positive amount, explicit ISO currency, occurred_at, and valid description length; reject inactive/missing category.
- **FIN-EXPENSE-002 — idempotent creation:** same Idempotency-Key and payload returns the original Expense; changed payload conflicts and creates no duplicate.
- **FIN-EXPENSE-003 — immutable expense facts:** amount, currency, category, occurred_at, description, creator, and attachment identity cannot be silently edited after creation.
- **FIN-EXPENSE-004 — one-way void:** only RECORDED may transition to VOIDED; require non-empty reason, actor, timestamp, and fresh step-up per policy.
- **FIN-EXPENSE-005 — void metadata:** VOIDED requires voided_at, voided_by_user_id, and void_reason; metadata cannot be altered or cleared.
- **FIN-EXPENSE-006 — concurrent void:** concurrent/replayed void requests produce one terminal void fact and one logical AuditEvent; no second void/re-activation.
- **FIN-EXPENSE-007 — atomic audit:** if AuditEvent/void persistence fails, the state transition rolls back; unauthorized/missing reason/step-up does not mutate Expense.
- **FIN-EXPENSE-008 — category history:** deactivating a category blocks new Expense creation but does not alter historical Expense/category snapshots.
- **FIN-EXPENSE-009 — attachment binding:** attachment must be CLEAN, RESTRICTED, purpose EXPENSE_ATTACHMENT, and claimed once by the exact Expense; cross-Expense reuse is rejected.
- **FIN-EXPENSE-010 — voided attachment access:** voiding does not expose/reassign attachment; binary read remains separately authorized, scoped, requires fresh MFA step-up and purpose/reason, and is audited; source-specific access remains available for audit while retained.
- **FIN-EXPENSE-011 — attachment-claim/void race:** concurrent upload-intent claim and void serialize on the Expense row; claim succeeds only if it commits while Expense is RECORDED; after VOIDED, new claim is rejected; a previously claimed attachment remains bound and private.

## FIN-ADJUSTMENT — FinanceAdjustment acceptance tests

- **FIN-ADJUSTMENT-001 — signed non-zero amount:** accept positive/negative non-zero amount with explicit currency; reject zero and unsupported precision/range.
- **FIN-ADJUSTMENT-002 — actor and reason:** require authorized actor and non-empty reason; record immutable created_at and AuditEvent.
- **FIN-ADJUSTMENT-003 — reporting-only isolation:** adjustment never creates or changes PaymentTransaction, RefundPayout, Refund, Expense, Booking, PaymentException, or ReconciliationRecord and never affects recognized cash/expense totals.
- **FIN-ADJUSTMENT-004 — source pointer scope:** allowlist `BOOKING`, `PAYMENT_TRANSACTION`, `REFUND`, `REFUND_PAYOUT`, `EXPENSE`, `PAYMENT_EXCEPTION`, `RECONCILIATION_RECORD`; reference_id must exist in its mapped source table in the same isolated client database. `finance.adjustment.create` is installation-scoped in NUN V1; no per-user source ACL. Service and DB trigger reject unsupported/missing sources. This remains a reporting-only pointer, never a write-through FK or source mutation capability.
- **FIN-ADJUSTMENT-005 — exact reversal:** reversal links original, has exact opposite amount, same currency/reference, and new reason/actor; original row remains immutable.
- **FIN-ADJUSTMENT-006 — one reversal only:** partial-index/transaction guard rejects second or concurrent reversal for same original.
- **FIN-ADJUSTMENT-007 — idempotency:** exact replay returns first adjustment; same key with changed payload conflicts.
- **FIN-ADJUSTMENT-008 — authorization and audit:** reject missing installation permission, missing step-up, and missing reason; each create/reversal writes one atomic AuditEvent with actor, reason, amount/currency, reference, idempotency record, request ID, source IP, and user-agent.
- **FIN-ADJUSTMENT-009 — concurrent reversal serialization:** lock original FinanceAdjustment before eligibility check; two concurrent reversals yield exactly one immutable opposite row and one AuditEvent; second request returns the existing result only for an exact idempotent replay, otherwise conflicts; no source row is mutated.
- **FIN-ADJUSTMENT-010 — mandatory idempotency:** reject create/reversal without Idempotency-Key; same key+payload returns the first row, changed payload conflicts; no system-import exemption exists in V1.

## FIN-REPORT — Finance reporting/export acceptance tests

- **FIN-REPORT-001 — report key/filter allowlist:** reject unknown report keys, unsupported filters, raw SQL/query fragments, and unbounded export requests.
- **FIN-REPORT-002 — metric date basis:** apply each metric's own timestamp independently: Booking.created_at; PaymentTransaction.received_at; RefundPayout.paid_at; RefundPayoutException.transferred_at; PaymentExceptionResolution.resolved_at; PaymentException.received_at/current status; PaymentObligation due-date basis; Expense.occurred_at; FinanceAdjustment.created_at; and ReconciliationRecord.reconciled_at. Export date_basis_snapshot must preserve these definitions.
- **FIN-REPORT-003 — currency isolation:** report groups by currency and never sums unlike currencies or applies implicit FX.
- **FIN-REPORT-004 — no row multiplication:** one-to-many allocations, payout attempts, attachments, exception applications, and reconciliation rows cannot multiply canonical source amounts.
- **FIN-REPORT-018 — consistent snapshot under concurrent void:** multi-query overview/export runs in read-only REPEATABLE READ with one database snapshot and `data_as_of`; a void committed before snapshot start is excluded from RECORDED expenses, while a void committed after snapshot start does not change that export; no report query holds row locks or spans storage I/O.
- **FIN-REPORT-005 — source/metric semantics:** Booking value, outstanding obligations, recognized inflow, refund outflow, Expense, FinanceAdjustment, exception queue, and reconciliation status remain distinct measures.
- **FIN-REPORT-006 — export metadata:** persist actor, report key, normalized filters, date basis, currency, format, row count, created_at, and AuditEvent.
- **FIN-REPORT-007 — export idempotency:** identical request replay returns original export job; changed filters/format under same key conflicts.
- **FIN-REPORT-008 — PII minimization:** default exports omit NIK/full participant identity, evidence binary, provider secrets, and unnecessary personal fields.
- **FIN-REPORT-009 — step-up and download scope:** sensitive export requires policy step-up/approval; download is separately authorized and scoped.
- **FIN-REPORT-010 — audit lifecycle:** audit export creation, approval, generation outcome, and download; failed generation must not leak partial output.


### Additional FIN-REPORT export-job persistence tests

- **FIN-REPORT-011 — persisted export job:** create FinanceReportExportJob with immutable normalized filter/date/currency/report/format snapshot; job status transitions QUEUED→RUNNING→SUCCEEDED/FAILED and expiry is recorded.
- **FIN-REPORT-012 — private artifact lifecycle:** output stored only in private encrypted storage; no public URL; only SUCCEEDED, unexpired, requester/scope-authorized job can issue short-lived download URL; expired/failed/foreign job download is denied and audited.
- **FIN-REPORT-013 — export worker lease/fencing:** parallel workers cannot publish the same job; stale/expired lease owner cannot complete, replace, or expose an artifact after a newer lease is claimed; DB locks are released before storage/query I/O.
- **FIN-REPORT-014 — consistent data snapshot:** generated artifact records `data_as_of` and uses one consistent database snapshot; metric/date/currency definitions match the immutable job request snapshot.
- **FIN-REPORT-015 — requester-only V1 access:** a different user with `finance.report.export` or `finance.report.download` cannot read/download another requester's job absent explicit delegated scope; current permission and tenant/resource scope are rechecked on every status/download request.
- **FIN-REPORT-016 — expiry/download race:** job expiry and download authorization serialize on the job; URL TTL is bounded by remaining job lifetime; expired/imminently expiring jobs cannot issue URL; cleanup failure never restores eligibility.
- **FIN-REPORT-017 — partial artifact cleanup:** generation failure, worker crash, and stale lease cannot expose partial output; orphan object cleanup is idempotent and alertable.
- **FIN-AUTH-001 — permission separation:** `finance.read` does not imply `finance.report.read`, `finance.report.export`, or `finance.report.download`; each endpoint requires its exact capability.
- **FIN-AUTH-002 — export/download split:** `finance.report.export` may create/read only requester- and source-scoped job status; it does not authorize artifact download without `finance.report.download`.
- **FIN-AUTH-003 — download gates:** deny download for missing/stale step-up, foreign requester/resource scope, non-SUCCEEDED job, expired/imminently expiring job, or revoked permission; never reveal storage key/public URL.
- **FIN-AUTH-010 — requester ownership:** V1 export status and download are restricted to the requesting actor; another user cannot gain access solely by holding the same Finance export/download permission. Any future delegation requires explicit grant and resource scope.
- **FIN-AUTH-004 — Finance/source boundary:** Finance read/write permissions cannot verify/resolve Payment, approve/pay refunds, or mutate Booking/Payment/Refund source facts without the separate owning-domain permission and use case.
- **FIN-AUTH-005 — sensitive Finance writes:** Expense void, FinanceAdjustment create/reversal, and reconciliation create reject missing/stale step-up, missing reason/evidence where required, invalid source scope, or missing idempotency; no partial business mutation.
- **FIN-AUTH-006 — audit fail-closed:** required AuditEvent failure rolls back Expense void, FinanceAdjustment, reconciliation create/reverse, export authorization/download audit actions as specified; no unaudited sensitive transition is committed. Export status/download authorization is fail-closed when its required AuditEvent cannot be committed; a URL must not be issued before the authorization audit commits.
- **FIN-AUTH-009 — reconciliation reversal permission:** create permission alone cannot reverse; only `finance.reconciliation.reverse` with fresh step-up, source/account scope, reason, evidence, and idempotency may append a full reversal.
- **FIN-AUTH-007 — participant PII exclusion:** `finance.read`, `finance.expense.read`, dan Finance report permissions tidak mengembalikan nama/kontak/NIK/identitas penuh peserta melalui join Booking/Participant; permintaan field sensitif ditolak atau dihilangkan secara konsisten dan tidak memungkinkan enumeration peserta.
- **FIN-AUTH-008 — expense attachment isolation:** `finance.expense.read` tidak memberi akses binary, storage key, atau signed URL; hanya `finance.expense.attachment.read` dengan exact Expense scope, fresh MFA step-up, purpose/reason, dan AuditEvent yang dapat memberi short-lived read access; status VOIDED tidak menghapus kontrol ini.

## Rangkaian pengujian tambahan lintas domain

### Scheduling, capacity, reschedule, dan operator cancellation

- **SCH-CAPACITY-015 — active allocation ownership:** setiap allocation ACTIVE harus menunjuk Departure yang sama dengan `Booking.departure_id`; RELEASED allocation boleh menunjuk Departure asal yang berbeda setelah reschedule.
- **SCH-CAPACITY-016 — counter/ledger atomicity:** alokasi, pelepasan, dan perubahan unit memperbarui `departures.capacity_allocated` dan allocation ledger dalam satu transaksi; forced failure me-rollback keduanya.
- **SCH-CAPACITY-017 — partial participant cancellation/forfeiture:** `Booking.participant_count` dan allocation snapshot tidak turun otomatis; slot tidak dialihkan ke peserta lain. Capacity unit hanya berubah melalui aksi Admin terotorisasi dan diaudit.
- **SCH-CAPACITY-018 — capacity reconciliation drift:** rekonsiliasi membandingkan `departures.capacity_allocated` dengan SUM `capacity_units` allocation ACTIVE, memeriksa satu ACTIVE allocation per Booking dan kecocokan `Booking.departure_id`, serta mendeteksi kapasitas di atas total. RELEASED historical allocation tidak dihitung sebagai kapasitas aktif. Mismatch menghasilkan alert/AuditEvent dan tidak diperbaiki otomatis; koreksi hanya melalui use case Admin terkontrol dengan reason, authorization, concurrency guard, dan audit.
- **SCH-RESCHEDULE-001 — historical allocation FK:** reschedule memindahkan Booking, menyimpan allocation sequence 1 RELEASED pada Departure asal, dan sequence 2 ACTIVE pada Departure tujuan; FK tidak menolak row historis.
- **SCH-RESCHEDULE-002 — target capacity race:** dua Booking/reschedule berebut unit terakhir; tepat satu berhasil dan transaksi gagal tidak mengubah source Booking/allocation/counter; losing target-capacity reservation returns HTTP 409 `CAPACITY_UNAVAILABLE`.
- **SCH-RESCHEDULE-003 — opposite lock order:** dua operasi reschedule dengan source/target input terbalik mengunci Departure berdasarkan UUID menaik dan tidak menimbulkan deadlock yang dapat dihindari.
- **SCH-RESCHEDULE-004 — stale source:** Booking departure berubah sebelum lock diperoleh; transaksi membaca ulang dan retry aman, tidak melepas allocation yang bukan sumber aktif.
- **SCH-RESCHEDULE-005 — one-time limit:** sequence 1→2 berhasil; sequence 3 atau reschedule kedua dari jalur lain ditolak, termasuk operator cancellation resolution; second reschedule returns HTTP 409 `RESCHEDULE_LIMIT_REACHED`.
- **SCH-RESCHEDULE-006 — rollback after target reserve:** kegagalan setelah reserve target me-rollback target counter, source release, Booking departure, dan allocation baru.
- **SCH-RESCHEDULE-007 — schema upgrade compatibility:** migration forward-only dari main menghapus `capacity_allocations_booking_departure_fkey` dan unique index pendukung `bookings_id_departure_id_key`, menghapus `@@unique([id, departure_id])` dari Prisma schema, mempertahankan FK independen Booking/Departure, menolak active-allocation mismatch saat preflight, dan tetap mempertahankan RELEASED allocation historis.
- **SCH-RESCHEDULE-008 — source mode guard:** customer reschedule hanya dari Departure PUBLISHED dalam batas H-7; operator resolution hanya dari Departure CANCELLED dengan event/resolution sah dan tanpa H-7 bypass untuk customer flow; incompatible target returns HTTP 422 `RESCHEDULE_TARGET_INCOMPATIBLE`.
- **SCH-RESCHEDULE-009 — module ownership:** Booking module menulis `Booking.departure_id`; Scheduling module menulis CapacityAllocation/counter melalui reserve/release command ports; seluruhnya satu transaction context tanpa cross-module direct write.
- **SCH-RESCHEDULE-010 — participant terminal-state preservation:** reschedule tidak mereaktivasi BookingParticipant CANCELLED/FORFEITED; participant_count/capacity_units snapshot dibawa sesuai allocation sumber; manifest tujuan tetap mengecualikan peserta terminal.
- **SCH-CANCEL-007 — operator cancellation atomic set:** Departure berubah CANCELLED dan satu resolution PENDING dibuat untuk setiap Booking dengan allocation ACTIVE dalam transaksi yang sama; checkout/reschedule paralel terserialisasi oleh lock Departure.
- **SCH-CANCEL-008 — pending choice:** resolution PENDING belum memiliki customer_choice/target/decision actor; event tetap OPEN sampai seluruh Booker terdampak memilih.
- **SCH-CANCEL-009 — FULL_REFUND release:** Booking menjadi CANCELLED dengan BookingStatusHistory, allocation sumber RELEASED, counter berkurang tepat sekali, refund hanya sebesar dana yang benar-benar diterima; tanpa paid-share tidak dibuat payout sintetis.
- **SCH-CANCEL-010 — RESCHEDULE atomicity:** resolution memindahkan allocation dan Booking dengan transaksi reschedule; jika target penuh, allocation sumber tetap ada dan resolution belum dinyatakan selesai; full target leaves resolution PENDING and returns HTTP 409 `RESOLUTION_TARGET_UNAVAILABLE`.
- **SCH-CANCEL-011 — event closure:** event tidak dapat RESOLVED sebelum seluruh resolution meninggalkan PENDING dan tidak dapat CLOSED sebelum seluruh resolution terminal.
- **SCH-CANCEL-012 — duplicate resolution:** unique `(departure_cancellation_event_id, booking_id)` dan idempotency mencegah resolution ganda saat retry/worker paralel.
- **SCH-CANCEL-015 — no customer account:** Booker menyampaikan pilihan melalui kanal NUN; hanya Admin berwenang yang dapat mencatat keputusan, dengan actor/reason/audit. Tidak ada public endpoint, OTP, atau customer login.
- **SCH-CANCEL-016 — module ownership:** Scheduling menulis event/resolution/allocation, Booking.CancelByOperator menulis Booking/BookingStatusHistory, dan Payment.CreateOperatorRefunds menulis Refund/source rows melalui command ports; tidak ada cross-module direct write.

### Private Trip Offer acceptance dan expiry race

- **BKG-PRIVATE-OFFER-017 — acceptance vs expiry:** acceptance dan expiry worker mengunci Request → access grant (bila dipakai) → Offer; database time `valid_until` menjadi otoritas. Hanya satu hasil terminal, dan Offer expired tidak dapat dikonversi walau worker belum berjalan.
- **BKG-PRIVATE-OFFER-018 — accepted atomicity:** Departure, Booking, participants, snapshots, PaymentObligation, allocation GROUP, Request CONVERTED, Offer ACCEPTED/accepted_at, access-grant revocation, AuditEvent, dan Outbox commit bersama atau seluruhnya rollback.
- **BKG-PRIVATE-OFFER-019 — request scope race:** dua Offer revisions dari Request sama diterima bersamaan; tepat satu accepted/Booking dan partial unique index tetap menjadi pertahanan terakhir.
- **BKG-PRIVATE-OFFER-020 — capacity group race:** dua Offer yang berbeda mencoba mengalokasikan unit terakhir pada Departure GROUP yang sama; tepat satu berhasil.
- **BKG-PRIVATE-OFFER-021 — immutable commercial snapshot:** perubahan master product/Meeting Point/itinerary setelah SENT tidak mengubah Offer; Booking mengambil nilai persis dari Offer accepted.
- **BKG-PRIVATE-OFFER-022 — request closure:** close/cancel Request mencabut grant aktif dan menolak acceptance bersamaan tanpa Booking atau capacity allocation parsial.

### Manifest, execution, dan Departure History

- **OPS-MANIFEST-015 — active participant filter:** manifest hanya memasukkan Booking CONFIRMED, allocation ACTIVE yang cocok dengan Booking.departure_id, dan BookingParticipant ACTIVE; CANCELLED/FORFEITED tidak ditampilkan.
- **OPS-MANIFEST-016 — reschedule visibility:** setelah reschedule commit, peserta hilang dari manifest Departure asal dan muncul pada manifest Departure tujuan tanpa duplikasi.
- **OPS-MANIFEST-017 — participant privacy field allowlist:** manifest/list/export operasi hanya mengembalikan participantReference, bookingReference, fullName, phoneMasked(last 4), dan non-PII intake completeness; DOB, gender, NIK, address, hiking code, emergency contacts, health/allergy notes, dan specialNotes tidak pernah muncul. Full identity memerlukan use case terpisah, permission, fresh MFA step-up, reason, dan AuditEvent.
- **OPS-HISTORY-011 — terminal guard:** Admin tidak dapat memfinalisasi Departure History sebelum Departure terminal; untuk operator cancellation, event harus CLOSED dan semua resolution terminal.
- **OPS-HISTORY-012 — immutable registration snapshot:** snapshot menyimpan opaque reference peserta yang pernah terdaftar melalui allocation pada Departure tersebut, termasuk allocation RELEASED untuk histori reschedule/cancellation; tidak menyatakan attendance/presence/departed.
- **OPS-HISTORY-013 — correction:** koreksi membuat revision baru dengan reason/actor; revision lama dan participant snapshots lama tidak berubah.
- **OPS-HISTORY-014 — explicit finalization:** execution complete/abort tidak membuat history otomatis; endpoint Admin finalization membuat revision pertama setelah terminal guard dan snapshot terkunci.
- **OPS-HISTORY-015 — concurrent finalize/correction:** expectedUpdatedAt + lock Departure/current revision memastikan hanya satu revision menang; revision lama tidak ditimpa.
- **OPS-HISTORY-016 — roster snapshot consistency:** finalisasi mengunci CrewProfile dan DepartureCrewRosterEntry dalam urutan kanonis; perubahan roster paralel tidak menghasilkan snapshot campuran.
- **OPS-HISTORY-017 — append-only correction endpoint:** POST `/admin/operations/departures/{departureId}/history/finalize` membuat revision 1 pada finalisasi awal dan revision N+1 pada koreksi; koreksi memerlukan expectedUpdatedAt revision terkini, reason, Idempotency-Key, step-up, dan AuditEvent; revision/participant snapshot lama tidak pernah diubah atau dihapus; replay identik tidak membuat revision ganda.
- **OPS-EXEC-001 — start guard:** TripExecution hanya dapat dibuat sekali untuk Departure PUBLISHED yang benar-benar dimulai; Departure CANCELLED/ABORTED/COMPLETED tidak dapat dimulai.
- **OPS-EXEC-002 — terminal atomicity:** complete/abort mengunci Departure → Booking rows (UUID order) → allocations → BookingParticipant rows → TripExecution; mengubah TripExecution dan Departure ke status terminal serta menulis AuditEvent/Outbox dalam satu transaksi; timestamp server-authoritative. History tidak dibuat otomatis.
- **OPS-EXEC-003 — abort policy gate:** abort hanya mencatat TripExecution/Departure ABORTED; Departure History difinalisasi Admin melalui use case terpisah. Core tidak mengubah Booking/payment/refund/capacity dan tidak menjalankan remedy; penanganan peserta/komersial merupakan SOP internal NUN di luar workflow Core, bukan keputusan yang menunggu konfirmasi.
- **OPS-EXEC-004 — normal completion:** seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED dan masing-masing menghasilkan BookingStatusHistory atomik bersama TripExecution/Departure.
- **OPS-EXEC-005 — start vs operator cancellation:** lock Departure menentukan satu pemenang; setelah TripExecution IN_PROGRESS, pre-trip cancellation ditolak dan jalur ABORTED digunakan; pre-trip cancellation after execution start returns HTTP 409 `DEPARTURE_EXECUTION_ALREADY_STARTED`.
- **OPS-EXEC-006 — module ownership:** Operations menulis TripExecution saja; Scheduling.CompleteDeparture dan Booking.CompleteForDeparture menulis tabel pemiliknya melalui command ports pada transaction context yang sama; BookingStatusHistory dibuat oleh Booking.
- **SCH-CANCEL-013 — payment callback vs operator cancellation:** jika cancellation commit lebih dahulu, callback tidak boleh mengonfirmasi Booking/reaktivasi allocation dan receipt masuk exception/reconciliation; jika payment verification commit lebih dahulu, Booking masuk resolution set cancellation.
- **SCH-CANCEL-014 — execution start vs operator cancellation:** Departure lock memastikan cancellation atau start yang menang; tidak boleh Departure CANCELLED dengan TripExecution IN_PROGRESS; cancellation after execution has started returns HTTP 409 `DEPARTURE_EXECUTION_ALREADY_STARTED`.

- **BKG-PRIVATE-OFFER-023 — offer mutation vs acceptance:** create/revise/send/supersede/withdraw berlomba dengan acceptance; parent Request lock menyerialisasi operasi, acceptance hanya dapat memakai revision SENT yang masih valid, dan tidak ada Booking ganda.
- **BKG-PRIVATE-OFFER-024 — Admin withdraw SENT Offer:** withdrawal mengunci parent Request → grant → Offer, memindahkan SENT ke WITHDRAWN tanpa mengubah snapshot komersial; acceptance paralel hanya memiliki satu pemenang dan replay tidak membuat event ganda.

- **SCH-CANCEL-017 — multi-refund payout completion:** resolution tetap PROCESSING sampai seluruh Refund yang terikat ke `departure_cancellation_resolution_id` berstatus PAID; event `refund.payout.succeeded.v1` diproses idempoten, event duplikat tidak menyelesaikan ulang resolution.

- **SCH-CANCEL-018 — Admin resolution API contract:** event-create endpoint creates the complete PENDING resolution set; decision endpoint addresses `resolutionId`, requires Idempotency-Key + expectedUpdatedAt + fresh step-up, and records offline Booker choice. Target-capacity conflict returns 409 while leaving resolution PENDING; no public resolution route exists; terminal resolution returns HTTP 409 `CANCELLATION_RESOLUTION_NOT_PENDING`; stale expectedUpdatedAt returns HTTP 409 `CANCELLATION_RESOLUTION_STALE`; full target returns HTTP 409 `RESOLUTION_TARGET_UNAVAILABLE`.


### Retention cross-domain acceptance tests

- **RETENTION-PII-001 — participant with immutable finance references:** saat Participant telah jatuh tempo tetapi masih direferensikan PaymentTransactionParticipantAllocation/Refund/history, worker melakukan ANONYMIZE terhadap atribut PII yang disetujui, mempertahankan row/FK opaque minimum, tidak menghapus ledger atau fakta uang, dan melepas RetentionSubject source pointer hanya setelah commit.
- **RETENTION-PII-002 — hard-delete dependency gate:** DELETE ditolak/fail-closed jika masih ada FK, ledger, history, financial source, media association, atau Legal Hold yang memerlukan row; tidak ada cascade deletion.
- **RETENTION-BOOKING-001 — booking financial preservation:** erasure PII Booking tidak mengubah BookingPriceSnapshot, PaymentObligation/Transaction, participant allocation, Refund/Payout, Expense, FinanceAdjustment, atau ReconciliationRecord yang wajib dipertahankan.
- **RETENTION-MEDIA-001 — purpose-aware asset retention:** MediaAsset memiliki RetentionAssignment kategori/purpose; asset yang masih dipakai published revision atau sumber Finance yang masih wajib disimpan tidak dihapus; setiap object version/variant/cache/index target diproses idempoten dan Legal Hold direcheck.
- **RETENTION-MEDIA-002 — independent financial evidence retention:** anonymization Participant tidak menghapus bukti pembayaran/refund/Expense yang terikat sumber keuangan; bukti tetap private dan mengikuti policy sumber Finance yang disetujui.
- **RETENTION-MEDIA-003 — Finance evidence eligibility and archive:** `REFUND_PROOF`/`EXPENSE_ATTACHMENT` tidak menjadi due berdasarkan upload time atau sekadar Expense VOIDED/payout terminal; tanpa approved source policy dan trusted Finance/Payment eligibility event worker no-action/quarantine. Finance source FKs tetap menunjuk MediaAsset metadata tombstone dan tidak pernah diputus; hanya binary asli boleh dihapus setelah private archive VERIFIED dan typed source map lengkap. Detail archive, Legal Hold, dan acceptance rinci berada pada sub-skenario lanjutan RETENTION-MEDIA-003 di bawah.
- **RETENTION-BACKUP-001 — restore quarantine for deletion uncertainty:** restore dari backup yang mungkin mendahului erasure/anonymization wajib quarantine/non-public; jika status deletion tidak dapat dibuktikan dari sumber tepercaya, data/target terkait tidak boleh dipublikasikan atau diproses sampai operator menyelesaikan review.
- **RETENTION-BACKUP-002 — backup expiry boundary:** worker tidak mengklaim immediate purge dari immutable backup; backup/version mengikuti expiry schedule yang disetujui. Tanpa deletion journal independen, V1 tidak menjamin tombstone pasca-backup akan tersedia setelah restore lama; batas ini harus dicatat dalam restore evidence.
- **RETENTION-BACKUP-003 — stale Outbox completion after restore:** Outbox target berstatus PROCESSED pada snapshot tidak membuktikan target eksternal saat ini bersih. Operator melakukan provider/target lookup sebelum replay; ambiguous outcome ditahan untuk manual reconciliation dan tidak boleh blind replay atau duplicate side effect.
- **RETENTION-BACKUP-004 — split-point restore reconciliation:** bila database dan Media Storage dipulihkan dari titik waktu berbeda, layanan tetap quarantine sampai tiap object/version, source association, deletion latch, Legal Hold, dan external target diverifikasi. Target gagal/ambigu tetap tertahan; tidak ada automatic tombstone replay guarantee.
- **RETENTION-BACKUP-005 — restore quarantine without RCJ:** restore database/media snapshot yang lebih lama wajib menutup public/Admin authentication dan destructive workers sampai operator menyelesaikan verification checklist. Tidak ada klaim bahwa perubahan pasca-backup dapat direkonstruksi otomatis.
- **RETENTION-BACKUP-006 — Legal Hold manual reconciliation:** operator memeriksa Legal Hold state dari sumber tepercaya di luar snapshot bila tersedia. Jika ada subject/hold yang tidak dapat dipastikan, destructive retention/media action tetap OFF dan subject terkait dipertahankan; jika cakupan hold tidak diketahui, seluruh destructive worker tetap OFF sampai review selesai.
- **RETENTION-BACKUP-007 — retention action reconciliation:** status RetentionAssignment dari snapshot tidak menjadi bukti bahwa tindakan pasca-backup telah selesai. Operator memeriksa policy, provenance, target, dan Legal Hold sebelum melanjutkan; ambiguous assignment tetap tertahan dan tidak di-replay otomatis.
- **RETENTION-BACKUP-008 — AuditEvent restore limitation:** AuditEvent yang ada pada restored DB diverifikasi integritas internalnya, tetapi tidak dianggap bukti lengkap aktivitas setelah backup point. Jika external trusted audit source tersedia, bandingkan; jika tidak, dokumentasikan gap dan jangan mengklaim completeness.
- **RETENTION-BACKUP-009 — Outbox/provider reconciliation:** Outbox command dan provider/target state diperiksa sebelum consumer diaktifkan. PROCESSED dari snapshot tidak membuktikan target saat ini bersih; ambiguous outcome ditahan untuk lookup/manual reconciliation, tanpa blind replay atau duplicate side effect.
- **RETENTION-BACKUP-010 — destructive-operation release gate:** Legal Hold/erasure/retention dan media deletion worker tetap OFF sampai operator memverifikasi status yang relevan, split-point DB/media, target object versions, dan provider outcomes. Tanpa sumber tepercaya, quarantine/hold dipertahankan; tidak ada write-ahead journal guarantee.

- **RETENTION-POLICY-004 — calendar-month minimum:** NUN participant operational archive policy stores duration as `12 MONTH`; due date is computed with PostgreSQL calendar arithmetic from TripExecution COMPLETED/approved trip-completion event, not `365 DAY`. Leap-year/month-end behavior is deterministic; cancelled/no-trip/ABORTED lifecycle has no inferred start and remains no-action until its event mapping is defined.
- **RETENTION-POLICY-005 — legacy duration backfill fail-closed:** positive legacy `retention_days` maps exactly to canonical value + `DAY`; NULL/0/invalid duration on an ACTIVE policy is quarantined and blocks worker activation until explicit correction/retirement; migration reports migrated, retained, quarantined, and manually resolved counts; never infer 1 day or silently activate.
- **PRIVACY-RIGHTS-001 — verified access request:** a request received through official NUN email/WhatsApp is identity-verified; Admin can export only the matching Booking/Participant allowlisted data under scoped permission, with private delivery and AuditEvent; no global participant search/export.
- **PRIVACY-RIGHTS-002 — deletion request review:** after-trip erasure request checks 12-month operational minimum, category-specific policy/basis, Legal Hold, financial/FK dependencies, and audit obligations; only eligible categories proceed through trusted RetentionAssignment worker. No direct SQL/admin hard-delete or deletion of immutable financial facts.
- **PRIVACY-RIGHTS-003 — privacy notice and contact readiness:** checkout stores the immutable combined attestation/Privacy Notice version in `attestation_text_version` and Booker acknowledgment timestamp in `data_attested_at`; public privacy contact uses only verified NUN email/WhatsApp values, and go-live fails readiness if contact channels are placeholders or unavailable.
- **PRIVACY-RIGHTS-004 — access export minimization:** verified request can export only allowlisted data for the exact Booking/Participant scope; no global/bulk search, persistent public URL, cache/log PII, or unauthorized NIK. Full NIK requires the separate full-identity permission and fresh MFA step-up.
- **PRIVACY-RIGHTS-005 — erasure review is not deletion:** Admin review records per-category disposition only; active Legal Hold, missing/invalid policy or assignment, unexpired 12 MONTH minimum, and financial/FK dependency produce RETAIN/DEFERRED/no-action. No Admin direct delete or assignment mutation; immutable Payment/Refund/Finance facts remain.
- **PRIVACY-RIGHTS-006 — privacy field non-disclosure:** participant PII is absent from Finance joins/reports, manifest, Departure History, ordinary logs/AuditEvent, and Outbox payloads except the exact documented minimal allowlists; NIK/full identity is never returned without the dedicated permission, fresh MFA step-up, reason, and audited Booking/Participant scope.

- RETENTION-MEDIA-003 — Finance evidence eligibility, verified archive, and hold-safe cleanup: (1) no eligibility from upload time, Expense VOIDED, or payout terminal alone; require approved source policy plus trusted Finance/Payment lifecycle event and provenance; absent/ambiguous source event is quarantine/no-action; (2) enumerate every live FK consumer of the MediaAsset and require exact equality with append-only typed finance_evidence_archive_sources rows for RefundPayout, RefundPayoutException, PaymentExceptionResolution, and Expense; unknown consumer blocks; (3) copy only exact pinned source object version into private encrypted archive; verify SHA-256, byte length, MIME, archive object version, encryption-key reference, and readability before VERIFIED; mismatch/timeout is QUARANTINED/no-action; (4) source Finance FKs and source facts remain unchanged; MediaAsset row remains as non-deliverable metadata tombstone and archive lookup is by MediaAsset ID; (5) only after archive VERIFIED and typed source map complete may the original binary be deleted; storage_deleted_at only after exact source-version absence is confirmed; (6) RetentionSubject MEDIA_ASSET pointer detachment is separate from Finance FKs and occurs only after archive + source mapping commit; (7) Legal Hold insertion and worker reservation use RetentionSubject → LegalHoldSubject → LegalHoldCase lock order; active or uncertain hold, including unresolved legacy mapping, blocks archive cleanup/detachment/deletion and keeps both copies; recheck after external I/O and before each target; (8) no external I/O under DB locks; idempotent retries cannot overwrite a verified archive or switch source version; (9) archive and source mapping remain append-only and private; no public URL, PII in Outbox/AuditEvent, or binary through Finance report/export; (10) assert no mutation/deletion of PaymentTransaction, Refund, RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense, FinanceAdjustment, ReconciliationRecord, or immutable Departure History.
- RETENTION-MEDIA-004 — Legal Hold race and restore reconciliation: hold committed before worker reservation blocks the destructive target; hold created while archive copy is in flight is observed at the post-copy recheck and preserves source + archive; hold present before RetentionSubject detachment prevents detachment; hold present before source-object deletion prevents deletion; hold/legacy mapping uncertainty is fail-closed. Restore from backup must preserve archive metadata, typed source mappings, tombstones and holds, then reconcile archive/source versions before traffic.


- RETENTION-MEDIA-005 — archive-backed Finance proof read authorization: for each typed source (RefundPayout, RefundPayoutException, PaymentExceptionResolution return-funds, Expense), prove the existing source-specific permission and exact source scope resolve the MediaAsset ID and serve either the pinned live object or VERIFIED archive; no new archive permission/endpoint. Fresh MFA, purpose/reason, and AuditEvent are mandatory for all four, including Expense. Deny wrong-source/tenant/resource scope, missing permission, stale step-up, missing reason, absent/quarantined/unverified/mismatched archive, and tombstoned source without VERIFIED archive. Response/audit must not expose storage key, archive locator, permanent/public URL, raw binary in metadata, or PII; finance reports/exports remain binary-free. Verify the same source row and FK before/after read, and assert no source fact mutation.
- RETENTION-MEDIA-004 extension — archive restore consistency: restore split-points (DB before/after archive metadata commit; object storage before/after archive copy/delete) under quarantine. Reconcile archive metadata, typed source mappings, MediaAsset tombstone/storage_deleted_at, source object version, archive object version/checksum/length/MIME, and Legal Hold before traffic. If DB says VERIFIED but archive object is missing/mismatched, or storage has archive without committed metadata/source map, keep Finance proof read unavailable and quarantine; never infer VERIFIED or delete a remaining copy. If original binary reappears from backup after tombstone, deny direct delivery and reapply the tombstone while retaining a valid archive. Preserve archive and source when Legal Hold is active/uncertain; do not resume destructive work until hold and provenance are reconciled.

- RETENTION-MEDIA-006 — archive generation and source identity integrity: allow multiple immutable generations for one MediaAsset without overwriting prior bytes/metadata; enforce unique (media_asset_id, archive_generation), monotonic generation, terminal VERIFIED/QUARANTINED, and deterministic highest VERIFIED generation selection for the exact pinned source version. Reject source-version mismatch, ambiguous generation, archive/source MediaAsset mismatch, wrong typed source FK, duplicate mapping within one generation, mapping update/delete, and VERIFIED transition with incomplete/extra/unknown live source consumers.
- RETENTION-MEDIA-007 — Finance source association vs archive cleanup race: concurrent RefundPayout/RefundPayoutException/PaymentExceptionResolution/Expense attachment association and archive reservation serialize on MediaAsset FOR UPDATE. If association commits first it must appear in complete source map; if reservation commits first the association must reject delete_reserved_at/storage_deleted_at. Verify source aggregate → MediaAsset lock order, archive worker does not lock source aggregates, no deadlock, no association can commit after the mapping snapshot, and Finance source facts/FKs remain immutable.


- **RETENTION-MEDIA-007 refinement — asset-wide reservation latch:** prove the worker atomically sets MediaAsset.storage_delete_reserved_at under MediaAsset FOR UPDATE before source-map snapshot/Outbox commit; every Finance/CMS/Catalog association or claim checks this latch plus storage_deleted_at under the same row lock. MediaAssetUploadIntent.delete_reserved_at remains intent-local and cannot substitute for the asset-wide latch. Reservation cannot be cancelled after commit; storage_delete_started_at is set after final serialized hold/dependency check and immediately before first destructive provider request, then remains immutable through retry/restore.

- **RETENTION-MEDIA-008 — unified lifecycle lock order and irreversible delete boundary:** concurrently exercise upload completion, claim, revoke, CMS/Catalog association, orphan cleanup, Finance archive, and Legal Hold create/release. Assert canonical lock order; no worker locks source aggregate rows in reverse order; hold committed before storage_delete_started_at blocks deletion; hold during archive copy preserves both copies; reservation cannot be cancelled after commit; retries and restore retain asset-wide latch/start marker; exact pinned-version absence is required before tombstone completion.


- **MEDIA-CLEANUP-006 — API reservation enforcement:** concurrently race upload completion, CMS/Catalog revision attach/publish, MakeMediaPublic, Finance proof claim, and archive/orphan reservation. Every writer rechecks all three asset-wide fields under MediaAsset FOR UPDATE; whichever reservation commits first blocks later writes. No endpoint can clear a deletion latch or expose storage identifiers.
- **MEDIA-CLEANUP-007 — Outbox command integrity:** assert each orphan/archive/original-delete reservation and its versioned Outbox event commit atomically; payloads contain opaque IDs only; worker reloads authoritative scope/version/hold/source-map from DB; duplicate delivery is idempotent; stale fencing token cannot complete; retry/dead-letter/replay cannot clear latches or bypass guards.
- **RETENTION-MEDIA-009 — proof read during archive/delete phases:** before delete-start, only exact pinned live object may be read; once delete-start exists, only VERIFIED archive matching the same source version may be read; absent/mismatched archive fails closed; after tombstone no live fallback. Verify all four typed Finance sources with their existing permissions/MFA/reason/AuditEvent and no mutation/PII/storage locator exposure.


## API security dan deployment-boundary acceptance

### Trusted proxy dan canonical host

- SEC-PROXY-001 — Direct client spoofing: forged Forwarded/X-Forwarded-* tidak dapat mengubah client IP, scheme, host, secure-cookie decision, redirect, rate-limit identity, atau audit request context.
- SEC-PROXY-002 — Trusted proxy chain: `TRUST_PROXY` adalah satu-satunya konfigurasi yang didukung (default trust zero); `TRUSTED_PROXY_HOPS` tidak didukung dan harus ditolak oleh deployment config validation, bukan dipakai sebagai fallback. Hanya peer/hop/CIDR yang dikonfigurasi dapat memasok forwarded metadata; malformed value/chain, extra hop, wrong peer, boolean true/trust-all, atau direct-to-app path fail closed.
- SEC-PROXY-003 — Host/origin allowlist: unknown Host, forwarded host, scheme downgrade, dan unregistered Origin ditolak; configured per-installation canonical host tetap authoritative.
- SEC-PROXY-004 — TLS/cookie edge: production cookie Secure/HttpOnly/host-only/SameSite dan HTTPS redirect diverifikasi di reverse-proxy topology nyata; direct backend exposure tidak dapat bypass edge policy.

### CSRF dan browser session

- SEC-CSRF-001 — Synchronizer token: cookie-authenticated unsafe methods memerlukan `X-CSRF-Token` yang terikat pada cookie session/capability (HMAC-SHA-256 dengan key CSRF per instalasi; no-store, no URL/body/query/log, constant-time compare). Uji issuance dari `POST /auth/login`, challenge `MFA_PENDING`, `GET /auth/me`, Open Trip `POST /public/checkout/contexts`, PrivateTripRequest create dan `GET /public/private-trip-requests/current`; token response harus no-store dan token harus konsisten untuk cookie authority yang sama. Missing/invalid/expired/other-session/other-capability token ditolak; Origin invalid tetap ditolak walau Referer valid; cookie rotation/revoke membuat token lama invalid.
- SEC-CSRF-002 — Login-CSRF: `POST /auth/login` dan bootstrap tanpa cookie authority memakai exact Origin/Referer (Origin malformed/non-allowlisted tidak boleh diselamatkan Referer); login response menerbitkan token untuk full/MFA_PENDING cookie. MFA verify/recovery wajib token challenge dan response sukses merotasi session cookie + token; `GET /auth/me` memulihkan token no-store setelah reload. Logout, enrollment, recovery rotation, password change, dan step-up memerlukan token full-session. Invitation/password-reset token-bound flows memakai exact Origin + single-use operation token/rate limit tanpa synchronizer token; cross-site attempts ditolak.
- SEC-CSRF-003 — Public capability mutation: Open Trip context bootstrap tanpa cookie authority memakai exact Origin/Referer + rate limit/idempotency, lalu response menetapkan context cookie dan CSRF token; `POST /public/bookings` memerlukan token context. PrivateTripRequest create adalah origin-only bootstrap yang mengembalikan token terikat pada Request grant; `GET /public/private-trip-requests/current` mengembalikan token no-store untuk reload; checkout-context creation/accept/decline memakai token Request grant, dan accept juga memerlukan checkout context Offer-bound. Token/cookie dari Request/Booking/context lain ditolak; setelah conversion Request grant dicabut dan Booking grant V1 read-only.
- SEC-CSRF-004 — No state-changing safe method: GET/HEAD/OPTIONS tidak memiliki side effect; SameSite dan Fetch Metadata hanya defense-in-depth. CSRF/Origin enforcement berlaku pada browser cookie/capability routes; machine-to-machine callback tidak masuk jalur ini dan wajib memakai provider authentication tersendiri.

### Workload dan provider identity

- SEC-WORKLOAD-001 — Worker separation: setiap workload class memiliki authenticated principal berbeda per instalasi/environment; principal berasal dari trusted bootstrap/platform identity (mTLS atau signed short-lived audience-bound credential untuk lintas proses). Admin session, browser cookie, queue payload, actor_reference, dan caller-supplied identity header tidak dapat mengautentikasi worker.
- SEC-WORKLOAD-002 — Audience/action scope: wrong audience, unknown workload, revoked/expired credential, wrong environment, atau unauthorized command/resource ditolak dan diaudit tanpa processing.
- SEC-WORKLOAD-003 — Least privilege: worker database dan secret-manager grants dibatasi pada job; satu worker tidak dapat memanggil privileged operation milik worker lain.
- PAY-MIDTRANS-023 — Callback boundary: endpoint, credential, merchant/environment, adapter actor, inbox, dan idempotency namespace terikat per instalasi; HTTPS-only, signature-verified constant-time, dan payload tidak dapat menetapkan installation/tenant/resource/internal status. Callback POST tanpa Origin/Referer hanya dapat melewati browser-origin middleware pada exact machine-to-machine route allowlist dan hanya diterima setelah signature/merchant/environment verification; invalid signature tetap ditolak.
- PAY-MIDTRANS-024 — Callback replay/collision: stale/replayed/duplicate events idempotent; provider identity sama dengan canonical payload berbeda dikarantina dan memicu security alert.
- PAY-MIDTRANS-025 — Callback secret rotation: active/overlap secret behavior eksplisit; secret lama ditolak setelah revoke/cutover; secret tidak muncul di log/audit/error/artifact.
- PAY-MIDTRANS-026 — Callback network independence: source IP allowlist bukan authentication factor; forged callback tanpa signature valid ditolak dari IP mana pun. Callback sah tanpa Origin/Referer tetap harus lolos signature/merchant binding; broad Origin middleware bypass tidak diperbolehkan.

### Installation dan resource isolation

- TENANT-ISOLATION-001 — Installation context berasal dari trusted deployment/database binding; client tenantId/installationId/Host/Forwarded/X-Forwarded-* atau header lain tidak dapat memilih installation lain; edge proxy strips/replaces forwarded headers.
- TENANT-ISOLATION-002 — Two-installation isolation: synthetic clients A/B memiliki backend, DB, secrets, provider credentials, storage namespace, dan backup terpisah; credential/object reference A tidak dapat membaca/menulis B.
- TENANT-ISOLATION-003 — In-installation ownership: UUID/resource IDs dari Booking/Departure/Finance/CMS scope lain ditolak tanpa enumeration atau side effect.
- TENANT-ISOLATION-004 — Provider callback binding: order/reference hanya dicari dalam installation dan merchant terkonfigurasi; cross-installation reference dan wrong merchant/environment ditolak.
- TENANT-ISOLATION-005 — Worker installation binding: workload identity dan job payload terikat satu installation/environment; cross-installation event replay ditolak.
- TENANT-ISOLATION-006 — Backup/restore boundary: restore satu installation tidak mengekspos atau memutasi DB, Media Storage, off-site backup, backup encryption keys, atau sessions installation lain; proses restore tidak boleh memakai backup artifact/credential lintas instalasi.


## 16. Final sweep batch 2 — Booking, Private Trip, Scheduling, dan Payment traceability

Skenario berikut melengkapi test family yang dirujuk oleh Data Traceability tetapi sebelumnya belum dinyatakan sebagai acceptance ID eksplisit. Skenario generic manual-payment hanya berlaku untuk instalasi yang mengaktifkannya; seluruhnya nonaktif untuk NUN V1 Midtrans. Skenario ini adalah spesifikasi, bukan klaim bahwa runtime test telah dieksekusi.

### Open Trip checkout context
- **BKG-OPEN-001 — Context Open Trip hanya diterbitkan untuk Departure PUBLISHED dan booking window aktif:** Context Open Trip hanya diterbitkan untuk Departure PUBLISHED dan booking window aktif; product/package/Meeting Point/itinerary harus kompatibel.
- **BKG-OPEN-002 — Context menyimpan installation, target type/ID, expiry, dan slot count:** Context menyimpan installation, target type/ID, expiry, dan slot count; client tidak dapat mengganti target atau jumlah slot setelah penerbitan.
- **BKG-OPEN-003 — Context expired, revoked, completed, atau target tidak lagi eligible menolak checkout tanpa membuat Booking.:** Context expired, revoked, completed, atau target tidak lagi eligible menolak checkout tanpa membuat Booking.
- **BKG-OPEN-004 — Context Private Trip hanya terikat pada Offer SENT tertentu:** Context Private Trip hanya terikat pada Offer SENT tertentu; context Offer lain atau Open Trip tidak dapat dipertukarkan.
- **BKG-OPEN-005 — Slot participant dibuat server-side dengan ID stabil:** Slot participant dibuat server-side dengan ID stabil; duplicate, missing, foreign-context, atau consumed slot ditolak.
- **BKG-OPEN-006 — Cookie context opaque, HttpOnly, Secure, SameSite sesuai kontrak:** Cookie context opaque, HttpOnly, Secure, SameSite sesuai kontrak; token mentah tidak disimpan dan tidak masuk log.
- **BKG-OPEN-007 — GET context/current hanya mengungkap state minimum milik cookie yang benar:** GET context/current hanya mengungkap state minimum milik cookie yang benar; tanpa cookie atau cookie lain ditolak aman.
- **BKG-OPEN-008 — Origin/CSRF bootstrap dan mutasi mengikuti API edge contract:** Origin/CSRF bootstrap dan mutasi mengikuti API edge contract; Origin palsu dan Referer fallback yang tidak sah ditolak.
- **BKG-OPEN-009 — Jumlah peserta harus sama dengan slot yang dialokasikan:** Jumlah peserta harus sama dengan slot yang dialokasikan; client tidak dapat menambah/mengurangi slot pada submission.
- **BKG-OPEN-010 — Checkout hanya menerima satu Booker attestation yang mencakup seluruh peserta:** Checkout hanya menerima satu Booker attestation yang mencakup seluruh peserta; timestamp dan text version dibuat server-side.
- **BKG-OPEN-011 — Idempotency key sama dan payload sama mengembalikan hasil pertama:** Idempotency key sama dan payload sama mengembalikan hasil pertama; payload berbeda menghasilkan conflict; changed canonical payload returns HTTP 409 `IDEMPOTENCY_CONFLICT`.
- **BKG-OPEN-012 — Concurrent checkout untuk context/key yang sama menghasilkan satu Booking dan satu CapacityAllocation.:** Concurrent checkout untuk context/key yang sama menghasilkan satu Booking dan satu CapacityAllocation.
- **BKG-OPEN-013 — DB failure pada tahap participant/snapshot/payment obligation/history/audit/outbox mengembalikan seluruh transaksi tanpa state parsial.:** DB failure pada tahap participant/snapshot/payment obligation/history/audit/outbox mengembalikan seluruh transaksi tanpa state parsial.

- **BKG-OPEN-014 — Checkout context credential separation:** Context ID is a locator, not a credential; cookie authority is host-only Secure/HttpOnly, raw cookie secret is never returned in JSON/URL/log, and CSRF token is returned only through the documented no-store bootstrap and bound to the correct cookie/grant.

### Participant checkout dan NIK
- **BKG-PAX-CHECKOUT-001 — Setiap slot peserta harus memiliki tepat satu participant payload:** Setiap slot peserta harus memiliki tepat satu participant payload; duplicate/missing slot ditolak.
- **BKG-PAX-CHECKOUT-002 — Urutan kartu frontend tidak mengubah slot identity:** Urutan kartu frontend tidak mengubah slot identity; mapping server memakai slot ID, bukan array index.
- **BKG-PAX-CHECKOUT-003 — Field wajib peserta divalidasi server-side dan normalisasi tidak mengubah identitas secara ambigu.:** Field wajib peserta divalidasi server-side dan normalisasi tidak mengubah identitas secara ambigu.
- **BKG-PAX-CHECKOUT-004 — Nama, tanggal lahir, gender, kontak, alamat, dan data lain hanya disimpan sesuai field contract:** Nama, tanggal lahir, gender, kontak, alamat, dan data lain hanya disimpan sesuai field contract; field tak dikenal ditolak/diabaikan sesuai schema policy.
- **BKG-PAX-CHECKOUT-005 — NIK wajib berupa string 16 digit:** NIK wajib berupa string 16 digit; leading zero dipertahankan dan numeric JSON ditolak.
- **BKG-PAX-CHECKOUT-006 — NIK dienkripsi sebelum persistence:** NIK dienkripsi sebelum persistence; response hanya masked value sesuai permission dan purpose.
- **BKG-PAX-CHECKOUT-007 — NIK plaintext tidak muncul di log, trace, analytics, AuditEvent, Outbox, error, atau telemetry.:** NIK plaintext tidak muncul di log, trace, analytics, AuditEvent, Outbox, error, atau telemetry.
- **BKG-PAX-CHECKOUT-008 — Checkout tidak menerima upload KTP, file identity, media intent, scanner result, atau RestrictedEvidence identity.:** Checkout tidak menerima upload KTP, file identity, media intent, scanner result, atau RestrictedEvidence identity.
- **BKG-PAX-CHECKOUT-009 — Attestation Booker tunggal berlaku untuk semua peserta dan versi teks disimpan immutable.:** Attestation Booker tunggal berlaku untuk semua peserta dan versi teks disimpan immutable.
- **BKG-PAX-CHECKOUT-010 — Semua participant rows, checkout slot claims, snapshots, obligation, allocation, idempotency, history, audit, dan outbox commit atomik.:** Semua participant rows, checkout slot claims, snapshots, obligation, allocation, idempotency, history, audit, dan outbox commit atomik.
- **BKG-PAX-CHECKOUT-011 — Batas usia minimum 17 tahun dihitung server-side pada waktu checkout:** Usia di bawah 17 tahun ditolak; usia 17 tahun atau lebih diterima berdasarkan tanggal lahir dan waktu server yang tepercaya, bukan usia/pernyataan dari client.

### Booker access grant
- **BKG-ACCESS-001 — Grant hanya diterbitkan setelah Booking berhasil dan terkait tepat satu Booking serta installation.:** Grant hanya diterbitkan setelah Booking berhasil dan terkait tepat satu Booking serta installation.
- **BKG-ACCESS-002 — Grant secret opaque ditampilkan satu kali:** Grant secret opaque ditampilkan satu kali; hanya hash disimpan dan token tidak dicatat pada log/audit.
- **BKG-ACCESS-003 — Cookie Booking A hanya dapat membaca Booking A:** Cookie Booking A hanya dapat membaca Booking A; reference Booking B tidak memperluas scope.
- **BKG-ACCESS-004 — Grant revoked/expired/rotated tidak dapat digunakan:** Grant revoked/expired/rotated tidak dapat digunakan; replay dan cross-installation access ditolak.

### NIK privacy and encryption
- **IDENTITY-NIK-CHECKOUT-001 — NIK menerima tepat 16 digit ASCII:** NIK menerima tepat 16 digit ASCII; whitespace, separator, huruf, Unicode lookalike, dan panjang lain ditolak.
- **IDENTITY-NIK-CHECKOUT-002 — Leading zero dipertahankan pada validasi, enkripsi, dekripsi terotorisasi, dan tampilan masked.:** Leading zero dipertahankan pada validasi, enkripsi, dekripsi terotorisasi, dan tampilan masked.
- **IDENTITY-NIK-CHECKOUT-003 — Ciphertext disimpan dengan key version/nonce/tag yang dibutuhkan dan tidak ada fallback plaintext.:** Ciphertext disimpan dengan key version/nonce/tag yang dibutuhkan dan tidak ada fallback plaintext.
- **IDENTITY-NIK-CHECKOUT-004 — Encryption key tidak tersedia untuk frontend/client:** Encryption key tidak tersedia untuk frontend/client; rotasi key mempertahankan kemampuan dekripsi terotorisasi dan audit.
- **IDENTITY-NIK-CHECKOUT-005 — Response publik/Booker hanya menampilkan masked NIK:** Response publik/Booker hanya menampilkan masked NIK; full NIK tidak dikembalikan pada list/detail standar.
- **IDENTITY-NIK-CHECKOUT-006 — Full NIK read memerlukan permission, resource scope, fresh step-up bila ditentukan, purpose/reason, dan AuditEvent.:** Full NIK read memerlukan permission, resource scope, fresh step-up bila ditentukan, purpose/reason, dan AuditEvent.
- **IDENTITY-NIK-CHECKOUT-007 — Search/filter/export/report tidak menerima atau mengeluarkan full NIK:** Search/filter/export/report tidak menerima atau mengeluarkan full NIK; pencarian menggunakan mekanisme yang disetujui tanpa plaintext leakage.
- **IDENTITY-NIK-CHECKOUT-008 — Backup/restore dan log redaction tidak mengubah NIK menjadi plaintext atau menghilangkan key-version provenance.:** Backup/restore dan log redaction tidak mengubah NIK menjadi plaintext atau menghilangkan key-version provenance.

### Private Trip Request
- **BKG-PRIVATE-REQUEST-001 — Public create PrivateTripRequest memvalidasi field minimum, rate limit, idempotency, dan tidak membuat Booking/Departure/Capacity.:** Public create PrivateTripRequest memvalidasi field minimum, rate limit, idempotency, dan tidak membuat Booking/Departure/Capacity.
- **BKG-PRIVATE-REQUEST-002 — Request grant dibuat bersama Request secara atomik:** Request grant dibuat bersama Request secara atomik; cookie secret ditampilkan satu kali dan hanya hash tersimpan.
- **BKG-PRIVATE-REQUEST-003 — GET current hanya mengembalikan Request yang terikat pada cookie:** GET current hanya mengembalikan Request yang terikat pada cookie; ID/reference Request lain tidak dapat dipakai sebagai credential.
- **BKG-PRIVATE-REQUEST-004 — Request closed/cancelled/expired menolak create/read Offer action sesuai lifecycle.:** Request closed/cancelled/expired menolak create/read Offer action sesuai lifecycle.
- **BKG-PRIVATE-REQUEST-005 — Concurrent duplicate submission dengan idempotency sama membuat satu Request dan satu grant.:** Concurrent duplicate submission dengan idempotency sama membuat satu Request dan satu grant.
- **BKG-PRIVATE-REQUEST-006 — Audit/outbox failure menggagalkan create atomik:** Audit/outbox failure menggagalkan create atomik; tidak ada Request tanpa grant atau grant tanpa Request.

### Private Trip request-scoped access
- **BKG-PRIVATE-ACCESS-001 — Cookie grant mengakses hanya satu PrivateTripRequest dalam installation yang sama.:** Cookie grant mengakses hanya satu PrivateTripRequest dalam installation yang sama.
- **BKG-PRIVATE-ACCESS-002 — Offer reference adalah locator, bukan credential:** Offer reference adalah locator, bukan credential; tanpa request grant akses ditolak.
- **BKG-PRIVATE-ACCESS-003 — Request grant yang revoked/expired/closed tidak dapat membaca Offer atau menerima/menolak Offer.:** Request grant yang revoked/expired/closed tidak dapat membaca Offer atau menerima/menolak Offer.
- **BKG-PRIVATE-ACCESS-004 — Cookie Request A tidak dapat membaca Offer milik Request B walaupun offerReference valid.:** Cookie Request A tidak dapat membaca Offer milik Request B walaupun offerReference valid.
- **BKG-PRIVATE-ACCESS-005 — Offer DRAFT/withdrawn/expired tidak diungkapkan sebagai actionable Offer kepada Booker.:** Offer DRAFT/withdrawn/expired tidak diungkapkan sebagai actionable Offer kepada Booker.
- **BKG-PRIVATE-ACCESS-006 — Offer SENT yang masih valid dapat dibaca melalui request grant dan response hanya berisi snapshot yang boleh diketahui Booker.:** Offer SENT yang masih valid dapat dibaca melalui request grant dan response hanya berisi snapshot yang boleh diketahui Booker.
- **BKG-PRIVATE-ACCESS-007 — Grant tidak dapat dipindahkan ke installation lain atau dipakai sebagai Admin identity.:** Grant tidak dapat dipindahkan ke installation lain atau dipakai sebagai Admin identity.
- **BKG-PRIVATE-ACCESS-008 — Rate limit berlaku lintas instance untuk current/read/accept/decline capability endpoints.:** Rate limit berlaku lintas instance untuk current/read/accept/decline capability endpoints.
- **BKG-PRIVATE-ACCESS-009 — Cookie rotation/revocation segera membuat token lama tidak berlaku dan response menggunakan no-store.:** Cookie rotation/revocation segera membuat token lama tidak berlaku dan response menggunakan no-store.
- **BKG-PRIVATE-ACCESS-010 — Access denial tidak membocorkan keberadaan Request/Offer di luar grant scope.:** Access denial tidak membocorkan keberadaan Request/Offer di luar grant scope.

### Private Trip Offer
- **BKG-PRIVATE-OFFER-001 — Create Offer hanya untuk Request OPEN yang belum ditutup:** Create Offer hanya untuk Request OPEN yang belum ditutup; Offer tidak membuat Booking/Departure/Capacity.
- **BKG-PRIVATE-OFFER-002 — Offer DRAFT memiliki line items tervalidasi dan tidak terlihat sebagai penawaran yang dapat diterima Booker.:** Offer DRAFT memiliki line items tervalidasi dan tidak terlihat sebagai penawaran yang dapat diterima Booker.
- **BKG-PRIVATE-OFFER-003 — Update DRAFT memerlukan expectedUpdatedAt:** Update DRAFT memerlukan expectedUpdatedAt; stale update konflik tanpa partial mutation.
- **BKG-PRIVATE-OFFER-004 — Submit mengubah DRAFT menjadi SENT secara atomik setelah quote, expiry, terms, dan resource availability tervalidasi.:** Submit mengubah DRAFT menjadi SENT secara atomik setelah quote, expiry, terms, dan resource availability tervalidasi.
- **BKG-PRIVATE-OFFER-005 — Offer SENT immutable:** Offer SENT immutable; perubahan komersial memerlukan revision/withdrawal path yang ditentukan, bukan overwrite.
- **BKG-PRIVATE-OFFER-006 — Offer withdrawal hanya mengubah lifecycle Offer dan tidak membuat Booking atau mengalokasikan kapasitas.:** Offer withdrawal hanya mengubah lifecycle Offer dan tidak membuat Booking atau mengalokasikan kapasitas.
- **BKG-PRIVATE-OFFER-007 — Offer expiry menggunakan database time:** Offer expiry menggunakan database time; Offer expired tidak dapat diterima meskipun client mengirim waktu lama.
- **BKG-PRIVATE-OFFER-008 — Accept memerlukan request grant dan offerReference yang benar:** Accept memerlukan request grant dan offerReference yang benar; locator saja tidak cukup.
- **BKG-PRIVATE-OFFER-009 — Accept hanya untuk Offer SENT yang belum expired dan Request masih OPEN.:** Accept hanya untuk Offer SENT yang belum expired dan Request masih OPEN.
- **BKG-PRIVATE-OFFER-010 — Offer package/price/Meeting Point/itinerary/currency/participant count dibaca dari immutable Offer snapshot.:** Offer package/price/Meeting Point/itinerary/currency/participant count dibaca dari immutable Offer snapshot.
- **BKG-PRIVATE-OFFER-011 — Accept memvalidasi semua participant forms dan satu Booker attestation:** Accept memvalidasi semua participant forms dan satu Booker attestation; tidak ada upload KTP.
- **BKG-PRIVATE-OFFER-012 — Target Departure/resource compatibility dan GROUP capacity diperiksa di dalam transaction dengan row lock.:** Target Departure/resource compatibility dan GROUP capacity diperiksa di dalam transaction dengan row lock.
- **BKG-PRIVATE-OFFER-013 — Concurrent acceptance Offer yang sama menghasilkan tepat satu Booking dan satu allocation GROUP.:** Concurrent acceptance Offer yang sama menghasilkan tepat satu Booking dan satu allocation GROUP.
- **BKG-PRIVATE-OFFER-014 — Concurrent acceptance dua Offer yang berebut kapasitas tidak dapat oversell:** Concurrent acceptance dua Offer yang berebut kapasitas tidak dapat oversell; loser menerima conflict/domain rejection.
- **BKG-PRIVATE-OFFER-015 — Accept commit Booking, participants, snapshots, obligation, allocation, status history, grant state, idempotency, audit, dan outbox atomik.:** Accept commit Booking, participants, snapshots, obligation, allocation, status history, grant state, idempotency, audit, dan outbox atomik.
- **BKG-PRIVATE-OFFER-016 — Failure setelah reservation capacity atau saat insert Booking me-rollback seluruh state dan tidak meninggalkan allocation orphan.:** Failure setelah reservation capacity atau saat insert Booking me-rollback seluruh state dan tidak meninggalkan allocation orphan.

### Booking cancellation request
- **BKG-CANCEL-001 — Admin hanya dapat mencatat request melalui kanal resmi NUN:** Admin hanya dapat mencatat request melalui kanal resmi NUN; tidak ada customer cancellation endpoint/form pada V1.
- **BKG-CANCEL-002 — Request scope BOOKING memerlukan verified Booking access, permission, reason, idempotency, dan actor audit.:** Request scope BOOKING memerlukan verified Booking access, permission, reason, idempotency, dan actor audit.
- **BKG-CANCEL-003 — Request scope PARTICIPANT wajib menunjuk participant yang masih eligible dan milik Booking tersebut.:** Request scope PARTICIPANT wajib menunjuk participant yang masih eligible dan milik Booking tersebut.
- **BKG-CANCEL-004 — Foreign participant ID atau Booking/participant mismatch ditolak tanpa mengungkap resource lain.:** Foreign participant ID atau Booking/participant mismatch ditolak tanpa mengungkap resource lain.
- **BKG-CANCEL-005 — Duplicate active request untuk scope BOOKING yang sama ditolak:** Duplicate active request untuk scope BOOKING yang sama ditolak; replay idempotent mengembalikan request awal.
- **BKG-CANCEL-006 — Duplicate active request untuk participant yang sama ditolak:** Duplicate active request untuk participant yang sama ditolak; participant berbeda dapat memiliki request aktif masing-masing.
- **BKG-CANCEL-007 — Scope BOOKING dan PARTICIPANT tidak dapat aktif bersamaan:** Scope BOOKING dan PARTICIPANT tidak dapat aktif bersamaan; uji kedua urutan race dengan Booking row lock.
- **BKG-CANCEL-008 — Review memerlukan permission dan expectedUpdatedAt:** Review memerlukan permission dan expectedUpdatedAt; stale request tidak dapat disetujui.
- **BKG-CANCEL-009 — Reject request hanya mengubah request lifecycle dan mencatat reason/audit:** Reject request hanya mengubah request lifecycle dan mencatat reason/audit; participant/Booking/allocation tidak berubah.
- **BKG-CANCEL-010 — Approval participant hanya mengubah participant sasaran menjadi CANCELLED:** Approval participant hanya mengubah participant sasaran menjadi CANCELLED; peserta lain tetap aktif.
- **BKG-CANCEL-011 — Approval BOOKING mengubah Booking sesuai lifecycle policy dan tidak secara implisit membuat refund payout.:** Approval BOOKING mengubah Booking sesuai lifecycle policy dan tidak secara implisit membuat refund payout.
- **BKG-CANCEL-012 — Seluruh peserta CANCELLED/FORFEITED tidak otomatis mengubah Booking.status atau CapacityAllocation.:** Seluruh peserta CANCELLED/FORFEITED tidak otomatis mengubah Booking.status atau CapacityAllocation.

### Public Scheduling availability
- **SCH-AVAILABILITY-001 — Public availability hanya menampilkan Departure PUBLISHED dalam booking window:** Public availability hanya menampilkan Departure PUBLISHED dalam booking window; DRAFT/terminal tidak bocor.
- **SCH-AVAILABILITY-002 — Response tidak memuat participant PII, Booking IDs, allocation ledger, internal counters, atau Admin-only fields.:** Response tidak memuat participant PII, Booking IDs, allocation ledger, internal counters, atau Admin-only fields.
- **SCH-AVAILABILITY-003 — Availability/capacity bersifat indikatif dan tidak menjadi reservasi atau jaminan slot.:** Availability/capacity bersifat indikatif dan tidak menjadi reservasi atau jaminan slot.
- **SCH-AVAILABILITY-004 — Filter product/date/Meeting Point hanya mengembalikan Departure yang cocok dengan relasi eligible.:** Filter product/date/Meeting Point hanya mengembalikan Departure yang cocok dengan relasi eligible.
- **SCH-AVAILABILITY-005 — Departure yang berubah menjadi penuh/closed setelah query ditolak saat checkout melalui transactional revalidation.:** Departure yang berubah menjadi penuh/closed setelah query ditolak saat checkout melalui transactional revalidation.

### Operator Departure cancellation
- **SCH-CANCEL-001 — Cancel command hanya Admin berizin dengan fresh step-up, reason, expectedUpdatedAt, dan idempotency.:** Cancel command hanya Admin berizin dengan fresh step-up, reason, expectedUpdatedAt, dan idempotency.
- **SCH-CANCEL-002 — Event cancellation snapshot seluruh active allocations pada Departure dalam satu transaction:** Event cancellation snapshot seluruh active allocations pada Departure dalam satu transaction; duplicate event idempotent.
- **SCH-CANCEL-003 — Departure CANCELLED dan pending resolution set dibuat atomik:** Departure CANCELLED dan pending resolution set dibuat atomik; failure tidak meninggalkan event parsial.
- **SCH-CANCEL-004 — Booker choice dicatat Admin setelah diterima offline:** Booker choice dicatat Admin setelah diterima offline; tidak ada public resolution endpoint atau customer account.
- **SCH-CANCEL-005 — FULL_REFUND hanya menghasilkan refund atas paid-share yang eligible:** FULL_REFUND hanya menghasilkan refund atas paid-share yang eligible; tidak melebihi nominal diterima dan tidak membuat payout otomatis sukses.
- **SCH-CANCEL-006 — RESCHEDULE hanya dapat dipilih melalui resolution valid:** RESCHEDULE hanya dapat dipilih melalui resolution valid; target kompatibel dan maksimal satu reschedule sesuai policy.

### Payment obligation
- **PAY-OBLIGATION-001 — Satu Booking memiliki tepat satu PaymentObligation:** Satu Booking memiliki tepat satu PaymentObligation; duplicate create ditolak oleh unique invariant.
- **PAY-OBLIGATION-002 — amount_due dan currency berasal dari immutable Booking commercial snapshot:** amount_due dan currency berasal dari immutable Booking commercial snapshot; client amount/currency diabaikan atau ditolak.
- **PAY-OBLIGATION-003 — FULL berarti collectible obligation 100% tanpa deposit_amount.:** FULL berarti collectible obligation 100% tanpa deposit_amount.
- **PAY-OBLIGATION-004 — DEPOSIT_AND_BALANCE mensyaratkan deposit_amount tepat 50% amount_due:** DEPOSIT_AND_BALANCE mensyaratkan deposit_amount tepat 50% amount_due; 49.99/50.01/99.99/100.00 ditolak untuk amount_due 100.00.
- **PAY-OBLIGATION-005 — DP dihitung server-side:** DP dihitung server-side; client tidak dapat mengirim persentase atau nominal variabel.
- **PAY-OBLIGATION-006 — PaymentObligation status UNPAID/PARTIALLY_PAID/PAID dihitung dari recognized PaymentTransaction, tidak dari callback browser.:** PaymentObligation status UNPAID/PARTIALLY_PAID/PAID dihitung dari recognized PaymentTransaction, tidak dari callback browser.
- **PAY-OBLIGATION-007 — Booking CONFIRMED dapat bersamaan dengan obligation PARTIALLY_PAID setelah DP terverifikasi:** Booking CONFIRMED dapat bersamaan dengan obligation PARTIALLY_PAID setelah DP terverifikasi; kedua lifecycle tidak disamakan.
- **PAY-OBLIGATION-008 — Gross obligation tetap immutable:** Gross obligation tetap immutable; collectibleBalance dihitung dari remainingAmount peserta ACTIVE dan tidak mencakup unpaid share peserta CANCELLED/FORFEITED.

### Generic manual PaymentSubmission — nonaktif pada NUN V1
- **PAY-SUBMISSION-001 — Manual submission tersedia hanya untuk instalasi yang mengaktifkan generic manual-payment capability:** Manual submission tersedia hanya untuk instalasi yang mengaktifkan generic manual-payment capability; tidak diaktifkan untuk NUN V1 Midtrans.
- **PAY-SUBMISSION-002 — Submission memerlukan obligation/stage yang eligible dan tidak boleh melebihi outstanding amount.:** Submission memerlukan obligation/stage yang eligible dan tidak boleh melebihi outstanding amount.
- **PAY-SUBMISSION-003 — Submission reference/idempotency unik:** Submission reference/idempotency unik; duplicate request tidak membuat submission kedua.
- **PAY-SUBMISSION-004 — Customer tidak dapat mengubah status menjadi verified atau memasok actor/verifier identity.:** Customer tidak dapat mengubah status menjadi verified atau memasok actor/verifier identity.
- **PAY-SUBMISSION-005 — Manual submission generic tidak boleh dipakai untuk mengakui Midtrans transaction atau bypass provider callback.:** Manual submission generic tidak boleh dipakai untuk mengakui Midtrans transaction atau bypass provider callback.
- **PAY-SUBMISSION-006 — Submission proof intent, bila diaktifkan pada instalasi lain, harus PAYMENT_PROOF dan terikat pada obligation/submission yang sama.:** Submission proof intent, bila diaktifkan pada instalasi lain, harus PAYMENT_PROOF dan terikat pada obligation/submission yang sama.
- **PAY-SUBMISSION-007 — Cross-tenant, cross-Booking, wrong-purpose, unscanned, or unclaimed proof asset ditolak.:** Cross-tenant, cross-Booking, wrong-purpose, unscanned, or unclaimed proof asset ditolak.
- **PAY-SUBMISSION-008 — Admin verification memerlukan permission, source scope, reason, actor, expectedUpdatedAt, dan AuditEvent.:** Admin verification memerlukan permission, source scope, reason, actor, expectedUpdatedAt, dan AuditEvent.
- **PAY-SUBMISSION-009 — Reject/approve decision bersifat idempotent:** Reject/approve decision bersifat idempotent; conflicting terminal decision memerlukan correction workflow terpisah.
- **PAY-SUBMISSION-010 — Manual capability disabled pada NUN menolak endpoint, upload intent, permission grant, dan frontend control.:** Manual capability disabled pada NUN menolak endpoint, upload intent, permission grant, dan frontend control.

### Generic manual PaymentVerification — nonaktif pada NUN V1
- **PAY-VERIFY-001 — Verification hanya untuk submission generic yang eligible:** Verification hanya untuk submission generic yang eligible; tidak digunakan untuk Midtrans NUN V1.
- **PAY-VERIFY-002 — Verifier tidak dapat memverifikasi submission miliknya sendiri bila separation-of-duties policy melarangnya.:** Verifier tidak dapat memverifikasi submission miliknya sendiri bila separation-of-duties policy melarangnya.
- **PAY-VERIFY-003 — Approval mengakui nominal yang benar-benar diverifikasi dan tidak melampaui obligation outstanding.:** Approval mengakui nominal yang benar-benar diverifikasi dan tidak melampaui obligation outstanding.
- **PAY-VERIFY-004 — Submission rejected/expired/revoked tidak dapat diverifikasi ulang melalui replay.:** Submission rejected/expired/revoked tidak dapat diverifikasi ulang melalui replay.
- **PAY-VERIFY-005 — Duplicate verification request idempotent:** Duplicate verification request idempotent; key sama payload berbeda konflik.
- **PAY-VERIFY-006 — Concurrent verification untuk obligation yang sama diserialisasi agar total recognized amount tidak overshoot.:** Concurrent verification untuk obligation yang sama diserialisasi agar total recognized amount tidak overshoot.
- **PAY-VERIFY-007 — Wrong Booking/obligation/stage/currency atau mismatched proof asset ditolak.:** Wrong Booking/obligation/stage/currency atau mismatched proof asset ditolak.
- **PAY-VERIFY-008 — AuditEvent mencatat actor, reason, source, amount, outcome:** AuditEvent mencatat actor, reason, source, amount, outcome; tidak menyimpan full PII atau storage key.
- **PAY-VERIFY-009 — Verification transaction failure tidak meninggalkan PaymentTransaction/obligation partial state.:** Verification transaction failure tidak meninggalkan PaymentTransaction/obligation partial state.
- **PAY-VERIFY-010 — Manual verification tidak mengubah provider event status dan tidak dapat mengakui Midtrans callback yang belum tervalidasi.:** Manual verification tidak mengubah provider event status dan tidak dapat mengakui Midtrans callback yang belum tervalidasi.
- **PAY-VERIFY-011 — Overpayment/underpayment masuk exception review, bukan auto-paid.:** Overpayment/underpayment masuk exception review, bukan auto-paid.
- **PAY-VERIFY-012 — Payment proof read memakai permission terpisah, step-up/reason/audit sesuai source:** Payment proof read memakai permission terpisah, step-up/reason/audit sesuai source; tidak ada public proof URL.
- **PAY-VERIFY-013 — Generic proof access tidak mengaktifkan customer proof upload pada NUN.:** Generic proof access tidak mengaktifkan customer proof upload pada NUN.
- **PAY-VERIFY-014 — Verification/reconciliation outcome tidak mengubah Booking/Capacity secara tidak sah.:** Verification/reconciliation outcome tidak mengubah Booking/Capacity secara tidak sah.


## 10A. Final sweep batch 4 — Operations, Departure History, dan Restricted Evidence acceptance

Skenario Restricted Evidence adalah capability Core generik yang opsional per instalasi. Seluruh jalur KTP/Restricted Evidence tetap nonaktif pada NUN V1; tidak ada perubahan keputusan NIK-only checkout. Skenario manifest/history mengikuti batas operasional NUN: tidak ada attendance/check-in workflow dan tidak ada klaim bahwa peserta benar-benar hadir/berangkat.

### OPS-MANIFEST — acceptance scenarios
- **OPS-MANIFEST-001 — Manifest read requires operations.manifest.read and participant.pii.read:** Manifest read requires operations.manifest.read and participant.pii.read; missing either permission denies the request.
- **OPS-MANIFEST-002 — Actor must have access to the requested Departure:** Actor must have access to the requested Departure; cross-Departure and cross-installation references return safe denial/not-found.
- **OPS-MANIFEST-003 — Only Booking CONFIRMED records are eligible:** Only Booking CONFIRMED records are eligible; PENDING_PAYMENT, EXPIRED, CANCELLED, and other non-confirmed bookings are excluded.
- **OPS-MANIFEST-004 — CapacityAllocation must be ACTIVE and its departure_id must equal Booking.departure_id:** CapacityAllocation must be ACTIVE and its departure_id must equal Booking.departure_id; stale/mismatched allocations are excluded and surfaced for integrity review.
- **OPS-MANIFEST-005 — Only BookingParticipant ACTIVE rows are included in active manifest:** Only BookingParticipant ACTIVE rows are included in active manifest; CANCELLED/FORFEITED participants are excluded.
- **OPS-MANIFEST-006 — Manifest contains only registered participants and never infers attendance, check-in, present/absent, or actual departure.:** Manifest contains only registered participants and never infers attendance, check-in, present/absent, or actual departure.
- **OPS-MANIFEST-007 — participantReference is opaque and stable within the authorized response:** participantReference is opaque and stable within the authorized response; no raw NIK, database key, or evidence locator is exposed.
- **OPS-MANIFEST-008 — bookingReference is a safe business reference and cannot be used as an authorization credential for another endpoint.:** bookingReference is a safe business reference and cannot be used as an authorization credential for another endpoint.
- **OPS-MANIFEST-009 — fullName is returned only under the manifest permission contract:** fullName is returned only under the manifest permission contract; no additional identity attributes are implicitly included.
- **OPS-MANIFEST-010 — phoneMasked exposes only the last four digits:** phoneMasked exposes only the last four digits; raw phone requires a separate scoped participant PII use case and audit.
- **OPS-MANIFEST-011 — Intake completeness is a non-PII allowlisted projection:** Intake completeness is a non-PII allowlisted projection; it never includes NIK, address, health notes, emergency contact, or uploaded evidence.
- **OPS-MANIFEST-012 — Manifest never includes DOB, gender, NIK/ciphertext, registered address, hiking/SIMAKSI code, emergency-contact data, health/allergy notes, or free-text special notes.:** Manifest never includes DOB, gender, NIK/ciphertext, registered address, hiking/SIMAKSI code, emergency-contact data, health/allergy notes, or free-text special notes.
- **OPS-MANIFEST-013 — Full identity verification is a separate use case requiring participant.identity.read_full, fresh MFA step-up, reason, Booking/Participant scope, and AuditEvent.:** Full identity verification is a separate use case requiring participant.identity.read_full, fresh MFA step-up, reason, Booking/Participant scope, and AuditEvent.
- **OPS-MANIFEST-014 — Manifest cache/export/list projections preserve the same field allowlist and cannot be widened by query filters, sorting, or pagination.:** Manifest cache/export/list projections preserve the same field allowlist and cannot be widened by query filters, sorting, or pagination.

### OPS-HISTORY — acceptance scenarios
- **OPS-HISTORY-001 — History read requires operations.departure_history.read and authorized Departure scope:** History read requires operations.departure_history.read and authorized Departure scope; another Departure's history cannot be enumerated.
- **OPS-HISTORY-002 — History detail lookup verifies the history record belongs to the requested/authorized Departure and does not treat historyId as a credential.:** History detail lookup verifies the history record belongs to the requested/authorized Departure and does not treat historyId as a credential.
- **OPS-HISTORY-003 — First finalization is allowed only after Departure reaches a terminal state and the relevant operator-cancellation event/resolutions are terminal.:** First finalization is allowed only after Departure reaches a terminal state and the relevant operator-cancellation event/resolutions are terminal.
- **OPS-HISTORY-004 — First finalization creates revision 1 atomically with immutable Departure, product, schedule, Meeting Point, itinerary, roster, Booking, and registered-participant references.:** First finalization creates revision 1 atomically with immutable Departure, product, schedule, Meeting Point, itinerary, roster, Booking, and registered-participant references.
- **OPS-HISTORY-005 — History snapshot includes participants ever registered through an allocation on that Departure, including RELEASED allocations from reschedule/cancellation:** History snapshot includes participants ever registered through an allocation on that Departure, including RELEASED allocations from reschedule/cancellation; it does not assert attendance.
- **OPS-HISTORY-006 — Participants never allocated to the Departure are excluded:** Participants never allocated to the Departure are excluded; duplicate allocation history resolves to one participant reference under the defined snapshot rule.
- **OPS-HISTORY-007 — Snapshot contains opaque participant references and necessary historical display facts only:** Snapshot contains opaque participant references and necessary historical display facts only; it excludes full NIK, identity documents, payment proof, Restricted Evidence, and unnecessary PII.
- **OPS-HISTORY-008 — Finalization is a separate Admin action:** Finalization is a separate Admin action; TripExecution complete/abort never creates Departure History automatically.
- **OPS-HISTORY-009 — Correction appends revision N+1 with reason, actor, expectedUpdatedAt, Idempotency-Key, step-up, and AuditEvent:** Correction appends revision N+1 with reason, actor, expectedUpdatedAt, Idempotency-Key, step-up, and AuditEvent; prior revisions/snapshots are immutable.
- **OPS-HISTORY-010 — Concurrent finalization/correction serializes on Departure/current revision:** Concurrent finalization/correction serializes on Departure/current revision; stale or duplicate requests cannot create duplicate revisions or mixed roster snapshots.

### EVD-ACCESS — acceptance scenarios
- **EVD-ACCESS-001 — Restricted Evidence capability is disabled for NUN V1:** Restricted Evidence capability is disabled for NUN V1; KTP upload/intake/search/read routes and permissions are not enabled and are not a Booking prerequisite.
- **EVD-ACCESS-002 — An installation may enable generic Restricted Evidence only through explicit policy/configuration and a reviewed storage, retention, Legal Hold, and authorization setup.:** An installation may enable generic Restricted Evidence only through explicit policy/configuration and a reviewed storage, retention, Legal Hold, and authorization setup.
- **EVD-ACCESS-003 — Evidence intake requires evidence.intake, an authorized typed subject scope, approved evidence type/purpose, CLEAN scan result, and valid retention provenance:** Evidence intake requires evidence.intake, an authorized typed subject scope, approved evidence type/purpose, CLEAN scan result, and valid retention provenance; client cannot choose arbitrary subject or storage location.
- **EVD-ACCESS-004 — Evidence intake cannot create an unscoped record, bind evidence to a different Booking/Participant, or reuse an existing evidence record across subjects.:** Evidence intake cannot create an unscoped record, bind evidence to a different Booking/Participant, or reuse an existing evidence record across subjects.
- **EVD-ACCESS-005 — Restricted Evidence search requires evidence.restricted.search and explicit Booking/Participant/Departure scope:** Restricted Evidence search requires evidence.restricted.search and explicit Booking/Participant/Departure scope; name/phone filters additionally require participant.pii.read.
- **EVD-ACCESS-006 — Evidence search never accepts NIK as a search key and never returns storage keys, permanent URLs, binary, cross-scope metadata, or evidence belonging to another subject.:** Evidence search never accepts NIK as a search key and never returns storage keys, permanent URLs, binary, cross-scope metadata, or evidence belonging to another subject.
- **EVD-ACCESS-007 — Single-record metadata read requires evidence.restricted.metadata.read and subject scope:** Single-record metadata read requires evidence.restricted.metadata.read and subject scope; PII is masked by default and metadata permission does not grant file access.
- **EVD-ACCESS-008 — Binary access requires evidence.restricted.file.read, fresh MFA step-up, explicit purpose/reason, subject scope, and AuditEvent:** Binary access requires evidence.restricted.file.read, fresh MFA step-up, explicit purpose/reason, subject scope, and AuditEvent; delivery is short-lived/read-only and no permanent URL is returned.
- **EVD-ACCESS-009 — Disclosure requires evidence.disclose, verified recipient and authority/legal-basis reference, explicit scope/purpose, fresh step-up, and durable audit before or atomically with disclosure.:** Disclosure requires evidence.disclose, verified recipient and authority/legal-basis reference, explicit scope/purpose, fresh step-up, and durable audit before or atomically with disclosure.
- **EVD-ACCESS-010 — Search, metadata read, file read, and disclosure permissions are independent:** Search, metadata read, file read, and disclosure permissions are independent; one grant never implies another capability.
- **EVD-ACCESS-011 — Restricted binary uses encrypted restricted storage and is never delivered through MediaAsset public URL, CMS/Catalog library, public API, or ordinary Finance/Operations response.:** Restricted binary uses encrypted restricted storage and is never delivered through MediaAsset public URL, CMS/Catalog library, public API, or ordinary Finance/Operations response.
- **EVD-ACCESS-012 — Retention and Legal Hold apply to Restricted Evidence:** Retention and Legal Hold apply to Restricted Evidence; missing policy/provenance or uncertain hold state blocks destructive action, and historical KTP records are handled only through audited legacy disposition—not new intake.

### IDENTITY-POLICY — installation-bound identity policy acceptance
- **IDENTITY-POLICY-004 — Versioned policy binding:** Checkout context and resulting Booking bind the exact installation policy version; later policy edits do not silently reinterpret existing participant identity data or historical Booking snapshots.
- **IDENTITY-POLICY-005 — Allowed document and issuer rules:** Only document types enabled by the installation policy are accepted; required issuer country must be valid ISO 3166-1 alpha-2; unsupported type or missing required issuer is rejected.
- **IDENTITY-POLICY-006 — Generic encrypted identity reference:** Identity reference is stored only as non-empty ciphertext with policy/version provenance; plaintext NIK/passport is never persisted, logged, exposed as a public identifier, or used to infer citizenship.
- **IDENTITY-POLICY-007 — Optional evidence capability:** NUN V1 policy requires no identity evidence and rejects/omits identity upload intent or KTP evidence; a separate installation that explicitly requires generic evidence must bind exactly one approved evidence record to the same participant and Booking without making it a Core checkout dependency.
- **IDENTITY-POLICY-008 — Configurable registered address:** NUN V1 requires encrypted registered address; another installation may omit it when its policy allows. No universal KTP-specific field/constraint or KTP_FRONT deferred-trigger dependency may be reintroduced into Core.

## 17. Traceability kebutuhan, pengujian, dan evidence provenance

> Status: **pelacak kelengkapan dokumen; eksekusi pengujian menunggu implementasi.** Dokumen ini menghubungkan kebutuhan yang telah ditetapkan dengan spesifikasi implementasi, perilaku frontend, rancangan pengujian, dan bukti rilis. Dokumen ini tidak menyatakan bahwa kode runtime atau E2E sudah tersedia.

### 1. Tujuan dan pengendalian perubahan

Dokumen ini menjadi indeks navigasi dan pelacakan penyelesaian SG-001 dan SG-008. Dokumen diperbarui seiring perkembangan perencanaan implementasi.

Spesifikasi kanonis hanya boleh diubah melalui perubahan dokumentasi/kode yang ditinjau ketika terdapat bukti implementasi terverifikasi atau keputusan bisnis yang disetujui. Kontrak terkait, pengujian, dan status implementasi harus diperbarui secara bersamaan dalam perubahan yang sama.

### 2. Peta dokumen kanonis

| Kebutuhan | SG-001 | SG-008 |
|---|---|---|
| Desain kanonis | [Business Workflow NUN V1](../business/business-workflows.md) | [Desain SG-008 V1](cms-media-purpose-isolation-design.md) |
| Kontrak data/storage khusus | [Kontrak Input NIK dan Perlindungan Identitas](identity-security-implementation-specification.md) | Desain SG-008 §4–9 |
| Implementasi runtime | [Spesifikasi Implementasi Runtime SG-001](booking-runtime-implementation-specification.md) | [Spesifikasi Runtime Media SG-008](media-runtime-implementation-specification.md) dan [Rencana Runtime SG-008](media-runtime-implementation-specification.md) |
| Kontrak expiry transaksi provider | [API Booking/Payment](../api/api-contracts-booking-payment-v1.md) §4.1–4.3 dan [Spesifikasi Runtime SG-001](booking-runtime-implementation-specification.md) | Tidak berlaku |
| Kontrak API | [API Booking/Payment](../api/api-contracts-booking-payment-v1.md) | [API CMS/Catalog](../api/api-contracts-cms-catalog-scheduling-v1.md); tidak ada customer payment-proof endpoint atau `PAYMENT_PROOF` pada NUN V1 Midtrans |
| Kontrak frontend | [Spesifikasi Integrasi Frontend](frontend-integration-specification.md) | Sama |
| Otorisasi | [Matriks Otorisasi Backend](backend-authorization-matrix.md) | Sama |
| Integrasi modul | [Kontrak Integrasi Modul Backend](backend-module-integration-contracts.md) | Sama |
| Strategi pengujian | [Spesifikasi Pengujian Backend](backend-testing-specification.md) | Sama |
| Keputusan bisnis | [Register Keputusan Klien](../business/client-decisions-and-open-items.md) | Keputusan retensi/legal hold yang memang menjadi kewenangan NUN; Midtrans telah dipilih sebagai provider pembayaran, sedangkan onboarding merchant dan integrasi teknis merupakan tanggung jawab bersama sesuai batas Owner/NUN dan engineering ZiroCraft |

### 3. Baseline yang telah diverifikasi

#### SG-001
- Desain engineering telah ditetapkan sebagai baseline.
- Migration Prisma/SQL/API telah digabung ke `main` melalui PR #40.
- Schema `main` mencakup Booker-level attestation, field/versi intake peserta, `PublicCheckoutContext`, dan `CheckoutParticipantSlot`. M1A melalui PR #128 telah menghapus `TemporaryRestrictedUpload`, guard KTP_FRONT, serta dependency deferred checkout terhadap upload KTP; field alamat kini `registered_address_ciphertext`.
- Aturan DP API/application hanya mengizinkan DP tepat 50% pada tingkat Booking; FULL tetap 100%. Client hanya memilih payment plan dan backend menghitung nominal DP. M1B telah menegakkan CHECK tepat 50% pada schema `main`. Satu Booking memiliki satu PaymentObligation dan transaksi provider agregat; ledger alokasi immutable internal per peserta tersedia melalui M3A untuk attribution, saldo, refund, dan forfeiture. Tidak ada PaymentObligation/transaksi provider individual per peserta.
- Bukti CI yang dicatat pada dokumen desain/kesiapan memvalidasi Prisma, migration PostgreSQL bersih dan pemeriksaan katalog, lint, typecheck, test, serta build.
- Pada `main`, runtime checkout publik/Booking, perhitungan usia dalam alur checkout, adapter Midtrans, dan frontend checkout belum tersedia. CMS Page, Media Runtime, Team Directory, dan backup lokal manual sudah tersedia setelah PR #137 merged. Kehadiran schema atau runtime foundation tidak menutup gap Booking/Payment.

#### SG-008
- Desain engineering ditetapkan melalui PR #44.
- Field purpose Prisma, MediaAssetUploadIntent, penegakan database, typed target binding, klaim sumber keuangan, association guards, publication checks, fail-closed backfill, preflight SQL, dan behavior probes digabung melalui PR #46.
- Pelacak status/traceability, preflight CI, dan rencana runtime ditambahkan melalui PR #47–#49.
- Preflight CI hanya memvalidasi SQL terhadap database CI yang bersih; bukan database target berisi data atau inventaris object storage.
- `main` telah memuat adapter storage/scanner/delivery, API Media runtime, MediaScanWorker, MediaVariantWorker, MediaCleanupWorker, serta MediaCacheInvalidationWorker provider-mode. E2E lokal CMS Page dan Media telah tersedia pada source main; staging/VPS, frontend UI, populated storage preflight, dan production E2E belum dibuktikan.

#### Snapshot bukti Testing pada `main` — 17 Desember 2026
- Inventory source pada exact main SHA `65e13f52b537bfb7b213f3952837963a36d6e938` berisi 54 file TypeScript `*.spec.ts`/`*.test.ts` di `apps/api/src`, 25 file SQL di `packages/database/prisma/tests/`, dan dua dedicated SQL preflight scripts di `packages/database/prisma/preflight/`. Ini adalah hitungan file, bukan jumlah acceptance scenario atau bukti semua test dijalankan satu per satu.
- Source test pada `main` mencakup Identity/MFA/session/Origin, Finance reconciliation/adjustment/expense void, PaymentException/RefundPayoutException, CrewProfile/CrewRoster, CMS Page, Team Directory, CMS/Media Runtime, local Media E2E, Backup, dan PostgreSQL integration. Tidak ditemukan browser E2E runner atau test Playwright/Cypress pada tree frontend.
- `.github/workflows/ci.yml` pada `main` mendefinisikan CI dengan PostgreSQL 18.7, Prisma validation/generation/migration, SQL assertions, lint/build/typecheck, importer fixture, dan `rush test`. CI #3428 SUCCESS pada exact main SHA tersebut.
- Backup lokal manual create/verify tersedia pada `main`; ini bukan bukti backup produksi, off-site replication, PITR, controlled restore, atau recovery drill.
- Hasil CI #3428 SUCCESS terikat pada exact SHA `65e13f52b537bfb7b213f3952837963a36d6e938`. Test file inventory tetap bukan bukti bahwa semua scenario atau deployment environment telah teruji.

Pelacak ini tidak menyatakan bahwa migration database production, provisioning provider, preflight target berisi data, atau aktivasi production telah dilakukan.

#### Traceability prioritas dan bukti yang tersedia

Tabel berikut menambahkan rantai `Requirement → Business Rule → API/Schema Invariant → Test Case → Test File → Execution Evidence` untuk kontrak kritis. ID pada kolom test case adalah skenario acceptance yang didokumentasikan; ID tidak dengan sendirinya berarti executable test tersedia. Path test dicocokkan terhadap tree `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938`. Keberadaan file adalah bukti source test, bukan bukti bahwa seluruh skenario pernah dijalankan.

| Requirement | Business rule | API / schema invariant | Test case (ID spesifikasi) | Test file pada `main` | Execution / operational evidence |
|---|---|---|---|---|---|
| Booking dan checkout publik | Booker mengirim seluruh peserta dan satu attestation; tidak ada unggah KTP. [Keputusan](../business/client-decisions-and-open-items.md) | Checkout API target: [kontrak Booking/Payment](../api/api-contracts-booking-payment-v1.md); context/slot persistence pada [Domain Model](../domain/domain-model-and-data-ownership.md) tidak membuktikan alur runtime. | `BKG-OPEN-009..014`, `BKG-PAX-CHECKOUT-009..010`, `SG001-BKG-001..004` ([spesifikasi kasus](backend-testing-specification.md)) | Tidak ditemukan test route atau checkout runtime pada main. `m1_schema_integrity_behavior.sql` hanya membuktikan assertion/constraint schema yang dicakupnya. | Tidak ada execution evidence untuk checkout pada SHA baseline; runtime checkout dan browser E2E belum tersedia/terbukti. |
| DP 50% / FULL 100% | Hanya DP tepat 50% atau FULL 100%; client mengirim `paymentPlan`, bukan nominal/persentase. [Keputusan](../business/client-decisions-and-open-items.md) | Kontrak [Booking/Payment](../api/api-contracts-booking-payment-v1.md); CHECK `payment_obligations_deposit_amount_ck` pada [Domain Model](../domain/domain-model-and-data-ownership.md) menegakkan DP tepat 50%. | `PAY-DP-FIXED`, `SG001-PAY-001` ([spesifikasi kasus](backend-testing-specification.md)) | `packages/database/prisma/tests/m1_schema_integrity_behavior.sql`; `packages/database/prisma/tests/schema_catalog_assertions.sql` | Test source memeriksa invariant schema; tidak ditemukan hasil eksekusi yang terikat pada SHA baseline. Tidak membuktikan API checkout. |
| Payment dan Midtrans | Pembayaran provider agregat per Booking; Midtrans otomatis adalah target V1. [Keputusan](../business/client-decisions-and-open-items.md) | Kontrak [Booking/Payment](../api/api-contracts-booking-payment-v1.md); `PaymentObligation` tetap per Booking pada [Domain Model](../domain/domain-model-and-data-ownership.md); adapter/webhook Midtrans belum tersedia sebagai runtime main. | `PAY-MIDTRANS-001..026`, `SG001-PAY-002..003`, `SG001-PAY-006` ([spesifikasi kasus](backend-testing-specification.md)) | Tidak ditemukan test adapter/webhook Booking/Midtrans pada main. | Test source, provider sandbox result, dan execution evidence tidak tersedia pada baseline; provider/deployment evidence belum tersedia. |
| Alokasi pembayaran peserta | Alokasi internal memakai stable largest-remainder; adjustment append-only. [Keputusan](../business/client-decisions-and-open-items.md) | Kontrak [Booking/Payment](../api/api-contracts-booking-payment-v1.md) dan [Transaction Specifications](../domain/transaction-specifications.md); M3A menyimpan allocation dan preflight/schema guards. | `PAY-ALLOCATION-001..012` ([spesifikasi kasus](backend-testing-specification.md)) | `packages/database/prisma/tests/m3a_participant_payment_allocation_behavior.sql`; `packages/database/prisma/tests/m3a_participant_payment_allocation_preflight.sql` | Ada test source SQL untuk persistence/probe; tidak ditemukan run evidence terikat pada SHA baseline atau test orkestrasi runtime. |
| Refund dan reschedule | Refund berdasarkan paid-share peserta dan policy final; Admin tidak dapat mengubah nominal kalkulasi; reschedule satu kali paling lambat H-7. [Keputusan](../business/client-decisions-and-open-items.md) | [Kontrak Booking/Payment](../api/api-contracts-booking-payment-v1.md), [Transaction Specifications](../domain/transaction-specifications.md), dan [Domain Model](../domain/domain-model-and-data-ownership.md); policy calculation/orchestration belum terbukti lengkap. | `PAY-REFUND-001..026`, `BKG-RESCHEDULE-001..006`, `SCH-RESCHEDULE-001..010` ([spesifikasi kasus backend](backend-testing-specification.md)); `REFUND-TIGADEWA-001` dan `RESCHEDULE-ONCE-001` (§11 dokumen ini) | Tidak ditemukan test runtime policy/refund/reschedule pada main. Test exception payout yang ada tidak membuktikan kalkulasi refund atau reschedule. | Test execution dan provider payout evidence belum tersedia untuk alur penuh. |
| Private Trip Request/Offer | Request/Offer, bukan instant checkout; close mencabut grant dan menarik DRAFT/SENT secara atomik. [Keputusan](../business/client-decisions-and-open-items.md) dan [workflow](../business/business-workflows.md) | [Kontrak API](../api/api-contracts-booking-payment-v1.md) dan [Domain Model](../domain/domain-model-and-data-ownership.md); persistence grant/Request/Offer tidak membuktikan conversion transaction atau locking runtime. | `BKG-PRIVATE-REQUEST-001..010`, `BKG-PRIVATE-OFFER-017..024`, `SG001-PRI-002..008` ([spesifikasi kasus](backend-testing-specification.md)) | `apps/api/src/modules/public-access/public-access-grant.service.spec.ts` hanya menguji grant service; tidak ditemukan test acceptance/closure Request/Offer runtime. | Tidak ada execution evidence untuk acceptance/close workflow pada main. |
| Departure dan manifest | Manifest berasal dari Booking/CapacityAllocation; tidak ada attendance/check-in. [Keputusan](../business/client-decisions-and-open-items.md) dan [workflow](../business/business-workflows.md) | [Kontrak Operations/Finance](../api/api-contracts-operations-finance-outbox-v1.md) dan [Domain Model](../domain/domain-model-and-data-ownership.md); CrewProfile/CrewRoster tidak membuktikan manifest atau TripExecution lengkap. | `OPS-MANIFEST-001..017`, `OPS-EXEC-001..006` ([spesifikasi kasus](backend-testing-specification.md)) | `packages/database/prisma/tests/m2e_departure_crew_roster_behavior.sql`, `apps/api/src/modules/operations/crew-roster/crew-roster.service.spec.ts`, dan `apps/api/src/modules/operations/crew-profiles/crew-profiles.service.spec.ts` menguji roster/profile; tidak ditemukan test manifest atau TripExecution pada main. | Tidak ada execution evidence untuk manifest/TripExecution yang terikat pada baseline. |
| CSRF route-level | Mutasi berbasis cookie memerlukan synchronizer token; Origin policy adalah kontrol terpisah. [Authentication API](../api/authentication-and-authorization.md), [Identity Security](identity-security-implementation-specification.md) | Guard dipasang pada sebagian route, bukan global; route coverage dibandingkan dengan [Authorization Matrix](backend-authorization-matrix.md). | `SEC-CSRF-001..004` ([spesifikasi kasus](backend-testing-specification.md)) | `apps/api/src/modules/identity-access/security/csrf-token.service.spec.ts`, `apps/api/src/security/origin-policy.spec.ts`, `apps/api/src/security/origin-policy.middleware.spec.ts`; test ini tidak membuktikan coverage setiap controller/route. | Tidak ditemukan test HTTP/controller yang membuktikan token valid/invalid pada seluruh route mutasi berbasis session. Gap coverage tetap terbuka, bukan bukti exploit. |
| Finance dan reconciliation | Empat typed source; append-only reversal/import provenance dan audit. [Business workflow](../business/business-workflows.md) | [Kontrak Operations/Finance](../api/api-contracts-operations-finance-outbox-v1.md), [Domain Model](../domain/domain-model-and-data-ownership.md), dan [Transaction Specifications](../domain/transaction-specifications.md); M3C source/ceiling tersedia sebagai subset main. | `FIN-RECON-001..016` ([spesifikasi kasus](backend-testing-specification.md)) | `apps/api/src/modules/finance-reconciliation/finance-reconciliation.service.spec.ts`, `packages/database/prisma/tests/m3c_typed_reconciliation_behavior.sql`, `packages/database/prisma/tests/m3c_typed_reconciliation_concurrency.sql`, `packages/database/prisma/tests/m3c_importer_integration_setup.sql`, `packages/database/prisma/tests/m3c_importer_integration_assert.sql` | Test source tersedia untuk subset service/database/importer; tidak ditemukan hasil eksekusi terikat pada SHA baseline atau provisioning credential production. |
| PII/privacy | NIK teks terenkripsi; tidak ada foto KTP; akses sensitif dibatasi dan diaudit. [Keputusan](../business/client-decisions-and-open-items.md) | [Kontrak identitas](identity-security-implementation-specification.md), [Domain Model](../domain/domain-model-and-data-ownership.md); generic retention Booking/Participant/Finance belum terbukti. | `IDENTITY-NIK-CHECKOUT-001..008`, `SG001-PII-001..003`, `RETENTION-PII-001..002` ([spesifikasi kasus](backend-testing-specification.md)) | `apps/api/src/modules/identity-access/security/identity-security.postgres.integration.spec.ts` dan `packages/database/prisma/tests/m1_schema_integrity_behavior.sql` mencakup sebagian Identity/schema; tidak ditemukan checkout PII E2E atau cakupan seluruh route/resource. | Tidak ada execution evidence untuk checkout PII end-to-end, generic retention/deletion, atau key recovery. |
| Backup dan recovery | Backup, restore, PITR, key recovery, dan drill harus dibuktikan per deployment. [Backup/Recovery](../operations/backup-and-recovery-v1.md) dan [Readiness](operational-readiness-specification.md) | Kontrak prosedural tidak berarti runtime backup produksi tersedia; backup command manual pada `main` bukan bukti backup produksi, off-site, PITR, atau restore drill. | `RETENTION-BACKUP-001..010` ([spesifikasi kasus](backend-testing-specification.md)) | Tidak ditemukan backup/restore/PITR test pada main. | Production backup, restore/PITR, key recovery, dan recovery drill belum memiliki evidence yang dapat diverifikasi. |

FR-05 ditutup hanya untuk pemetaan dokumentasi pada baris di atas: gap test atau execution kini disebutkan eksplisit. Gap bukti yang tercantum tetap OPEN dan tidak dianggap selesai oleh tabel ini.

#### Security, privacy, dan operasi: kepemilikan referensi

Tiga dokumen mandiri berikut belum ditemukan dalam inventory dan tidak dibuat pada rekonsiliasi ini: `docs/implementation/security-threat-model.md`, `docs/operations/security-incident-response.md`, dan `docs/operations/data-retention-and-privacy.md`. Materi yang tersedia tetap dimiliki dokumen berikut; rujukan ini bukan pernyataan bahwa cakupan atau bukti operasionalnya lengkap.

| Topik | Dokumen pemilik yang tersedia | Gap yang tetap terbuka |
|---|---|---|
| Authentication, authorization, session, dan kontrol Identity | [Authentication dan Authorization](../api/authentication-and-authorization.md), [Spesifikasi Implementasi Identity Security](identity-security-implementation-specification.md), [Audit Identity dan Access Trail](../audits/identity-access-audit-trail.md) | Threat coverage terpadu, route-level CSRF penuh, serta evidence security test belum lengkap. |
| Backup, recovery, dan security operasi | [Backup dan Recovery V1](../operations/backup-and-recovery-v1.md), [Spesifikasi Operational Readiness](operational-readiness-specification.md), [Arsitektur Backend D6](../architecture/backend-system-architecture.md), [Media Runtime D9](media-runtime-implementation-specification.md), dan [Backup dan Recovery V1](../operations/backup-and-recovery-v1.md) | Backup produksi, restore/PITR, key recovery, secret provisioning, incident response owner/runbook, dan drill belum terbukti. |
| Privacy, PII, retention, dan Legal Hold | [Kontrak Input NIK dan Perlindungan Identitas](identity-security-implementation-specification.md), [Data Dictionary PostgreSQL](../domain/domain-model-and-data-ownership.md), [Spesifikasi Operational Readiness](operational-readiness-specification.md), [Backup dan Recovery V1](../operations/backup-and-recovery-v1.md) | Retention generik, jadwal/legal basis final, deletion evidence, dan verifikasi operational Legal Hold belum terbukti. Draft minimum 12 bulan tidak dinyatakan sebagai jadwal hukum final. |

Ketiadaan dokumen mandiri dicatat sebagai documentation gap/keputusan struktur dokumentasi untuk masa mendatang. Penyebutan kontrol pada dokumen pemilik tidak menutup gap threat assessment, incident response, legal basis, atau operational drill.

### 4. Matriks traceability pengujian SG-001

ID `SG001-*` dan `SG008-*` pada matriks ini adalah ID kebutuhan/acceptance tingkat SG, bukan ID kasus rinci yang harus muncul identik pada spesifikasi pengujian backend. Kasus rinci yang menjadi rujukan pelaksanaan berada pada [Spesifikasi Pengujian Backend V1](backend-testing-specification.md). Crosswalk keluarga utama:

| Kebutuhan traceability | Rujukan kasus rinci |
|---|---|
| Context, cookie, Origin/CSRF, slot, dan Booker attestation | `BKG-OPEN-001..014`, `BKG-PAX-CHECKOUT-001..002`, `BKG-PAX-CHECKOUT-009`, `BKG-ACCESS-001..004` |
| Field peserta, NIK, usia, enkripsi, dan privasi | `BKG-PAX-CHECKOUT-003..011`, `IDENTITY-NIK-CHECKOUT-001..008` |
| Checkout Open Trip, atomicity, dan idempotency | `BKG-OPEN-009..013`, `BKG-PAX-CHECKOUT-010`, `SCH-CAPACITY`, `BKG-CHECKOUT-IDEMPOTENCY` |
| Private Trip Request, access grant, Offer, expiry, dan acceptance race | `BKG-PRIVATE-REQUEST-001..010`, `BKG-PRIVATE-ACCESS-001..010`, `BKG-PRIVATE-OFFER-001..024` |
| DP/FULL, satu kewajiban agregat, allocation per peserta, dan Midtrans | `PAY-OBLIGATION-001..008`, `PAY-DP-FIXED`, `PAY-ALLOCATION-001..006`, `PAY-ALLOC-007..012`, `PAY-MIDTRANS-001..026` |
| Expiry instruksi awal, pembayaran terlambat, dan forfeiture H-3 | `BKG-LIFECYCLE-001..007` |
| Pembatalan peserta/Booking, refund, dan reschedule | `BKG-CANCEL-001..018`, `PAY-REFUND-001..026`, `BKG-RESCHEDULE-001..006`, `SCH-RESCHEDULE-001..010` |
| Manifest, eksekusi perjalanan, dan Departure History | `OPS-MANIFEST-001..017`, `OPS-EXEC-001..006`, `OPS-HISTORY-001..017` |
| Purpose, upload, scanning, variant, delivery, dan cleanup media | `CMS-MEDIA-001..008`, `CAT-MEDIA-001..008`, `MEDIA-PUBLIC-001..006`, `MEDIA-CLEANUP-001..007` |
| Team Directory dan publication/media isolation | `CMS-TEAM-001..026` |
| Legal Hold, retention, restore, dan privacy erasure | `RETENTION-POLICY-001..005`, `RETENTION-MEDIA-001..009`, `RETENTION-WORKER-001..015`, `RETENTION-HOLD-*`, `RETENTION-BACKUP-001..010`, `RETENTION-PII-001..002` |
| Bukti keuangan privat dan otorisasi Restricted Evidence | `EVD-ACCESS-001..012`, `PAY-EXCEPTION-001..019`, `PAY-REFUND-020..026` |

Kasus yang secara eksplisit memerlukan browser E2E, provider sandbox, populated-database preflight, atau restore drill tetap merupakan gerbang bukti tersendiri; pencantuman ID pada crosswalk tidak berarti pengujian tersebut sudah dijalankan.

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
| SG001-EXP-001 | Expiry transaksi provider untuk Open Trip dan Private Trip publik | API + PostgreSQL + worker + Midtrans sandbox | Expiry provider yang terverifikasi menjadi sumber kebenaran; tidak ada TTL lokal 15 menit; Booking/capacity berubah satu kali secara atomik setelah Get Status dan callback direkonsiliasi |
| SG001-EXP-002 | Callback provider setelah tenggat, tetapi pembayaran berhasil sebelum tenggat | Adapter provider + rekonsiliasi API/Admin | Timestamp provider terautentikasi mencegah klasifikasi terlambat yang salah; jika kapasitas sudah dilepas, pemulihan hanya melalui keputusan Admin yang diaudit setelah pemeriksaan kapasitas; tidak ada pengambilan kapasitas otomatis |
| SG001-EXP-003 | Pembayaran benar-benar berhasil setelah expiry atau timestamp ambigu | API + alur Admin | Tidak ada reaktivasi otomatis; pembayaran masuk rekonsiliasi; tidak ada oversell; jalur refund bila kapasitas tidak tersedia |
| SG001-EXP-004 | Worker expiry dan callback pembayaran berjalan bersamaan | Konkurensi PostgreSQL + adapter provider | Hasil tunggal deterministik; tidak ada pelepasan kapasitas ganda atau konfirmasi duplikat |
| SG001-PAY-006 | Midtrans webhook signature, durable acceptance, duplicate/collision, callback out-of-order, Get Status reconciliation | Adapter contract + API + PostgreSQL + provider sandbox | Kriteria penerimaan: PAY-MIDTRANS-015..022 harus lulus; hanya fakta provider tervalidasi mengakui dana, tanpa state downgrade atau transaksi ganda. Ini target pengujian, bukan hasil eksekusi yang telah dibuktikan. |
| SG001-EXP-005 | Hitung mundur frontend mencapai tenggat dan memuat ulang state server | Komponen frontend + integrasi API | Client tidak dapat memperpanjang deadline, mengonfirmasi pembayaran, atau mengambil kapasitas; arahan setelah expiry mengikuti state API |
| SG001-OPS-001 | Booking terkonfirmasi menjadi sumber peserta manifest Departure | Integrasi PostgreSQL | Manifest hanya mengembalikan peserta Booking terkonfirmasi dengan CapacityAllocation eligible |
| SG001-OPS-002 | Manifest tidak tersedia atau gagal dibaca | Integrasi API | Kegagalan read manifest tidak membuat/mengubah attendance dan tidak membatalkan transaksi konfirmasi Booking |
| SG001-PRIV-001 | Enkripsi, masking, pencarian terbatas, permission metadata/file, redaksi audit | Keamanan + integrasi | Least privilege; tidak ada kebocoran PII/evidence |
| SG001-FE-001 | Checkout browser, tampilan instruksi Midtrans, return/redirect, status pembayaran provider, dan pemulihan setelah callback terlambat | Browser E2E + provider sandbox | Booker hanya melihat instruksi yang terikat Booking; tidak ada customer receipt upload/PaymentSubmission/PAYMENT_PROOF untuk NUN Midtrans; redirect tidak mengonfirmasi paid; UI mengikuti status API dan rekonsiliasi provider |

### 5. Matriks traceability pengujian SG-008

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

### 6. Tahapan eksekusi pengujian

#### Tahap dokumentasi — saat ini
- ID pengujian, skenario, hasil yang diharapkan, lapisan minimum, dan bukti rilis telah dirancang.
- Behavior probe database dan pemeriksaan CI yang sudah ada hanya menjadi bukti untuk kode yang benar-benar diuji.
- Tidak ada pengujian yang boleh ditandai lulus hanya karena skenarionya telah ditulis.

#### Tahap implementasi — nanti
1. Unit test untuk validasi domain, transisi state, pemetaan error, dan policy murni.
2. PostgreSQL integration test untuk constraint, transaksi, urutan lock, idempotency, dan konkurensi.
3. Adapter contract test untuk storage, scanner, enkripsi/manajemen kunci, dan delivery.
4. API integration test untuk otorisasi, cookie, Origin/CSRF, DTO, dan kontrak error.
5. Frontend component/accessibility test untuk state form dan unggahan.
6. Browser E2E pada stack berjalan dengan provider palsu/sandbox yang deterministik.
7. Latihan keamanan dan operasional untuk gangguan, pemulihan, penghapusan, retensi, dan audit.

#### Tahap rilis — setelah implementasi
- Jalankan seluruh pengujian wajib terhadap CI dan konfigurasi release-candidate.
- Catat workflow run, commit SHA, versi manifest kemampuan environment/provider, laporan pengujian, dan waiver yang disetujui.
- Hasil pengujian hanya sah untuk commit dan environment yang benar-benar diuji.
- E2E tidak wajib untuk menyatakan rancangan dokumentasi lengkap, tetapi wajib untuk gerbang rilis runtime yang relevan.

### 7. Daftar periksa keberadaan artefak dokumentasi

Centang di bawah ini hanya menyatakan artefak terkait sudah tersedia. **Centang bukan sign-off bahwa seluruh isi telah lulus audit Docs-First lintas repository.**

#### SG-001
- [x] Baseline desain bisnis/engineering tersedia.
- [x] Baseline schema dan migration telah digabung ke `main`.
- [x] Kontrak API tersedia.
- [x] Kontrak perlindungan PII NIK dan batas Restricted Evidence generik tersedia; checkout NUN V1 tidak memiliki unggahan KTP/evidence identitas.
- [x] Spesifikasi implementasi runtime backend tersedia.
- [x] Kontrak integrasi frontend tersedia.
- [x] Traceability pengujian khusus SG tersedia.
- [x] Policy WNI-only NUN V1 tercatat sebagai kebijakan instalasi; netralitas schema Core tetap menjadi kebutuhan engineering.
- [x] Kebijakan pembatalan/refund peserta telah dikonfirmasi Owner 9 Desember 2026 dan tercatat pada register keputusan serta snapshot policy; SLA refund publik tidak dijanjikan.
- [x] Kontrak expiry transaksi awal Midtrans dipisahkan dari TTL transfer manual lama; expiry provider harus diverifikasi setelah onboarding, sedangkan forfeiture peserta/slot/paid-share pada H-3 adalah keputusan Owner.
- [x] Kontrak API Booking/Payment mencatat expiry provider yang diverifikasi dan perilaku rekonsiliasi pada §4.1–4.3.
- [x] API Booking/Payment §4.1–4.3 mencatat expiry provider yang terverifikasi, larangan hardcode TTL 15 menit, otoritas server/provider, transisi state yang sudah ada, rekonsiliasi callback terlambat, serta pemisahan dari deadline pelunasan H-3.
- [x] Spesifikasi runtime, frontend, API, dan traceability skenario telah direkonsiliasi terhadap kontrak yang diamendemen; tidak ada keputusan bisnis wajib tambahan yang menunggu NUN. Materi onboarding dan aktivasi provider tetap menjadi gerbang operasional.
- [x] Kebutuhan dan kepemilikan enkripsi/storage/scanner/provider dari sisi ZiroCraft terdokumentasi; pemilihan vendor tetap menjadi gerbang engineering/provider.

#### SG-008
- [x] Desain isolasi purpose yang ditetapkan tersedia.
- [x] Penegakan Prisma/SQL dan SQL preflight CI telah digabung.
- [x] Rencana implementasi runtime yang dapat diperbarui tersedia.
- [x] Spesifikasi implementasi runtime media tersedia.
- [x] Kontrak integrasi frontend tersedia.
- [x] Traceability pengujian khusus SG tersedia.
- [x] Retensi terkonfigurasi berbasis kategori/purpose, Legal Hold, penghapusan teraudit, dan masa berlaku backup diterima sebagai baseline engineering. Tidak ada keputusan retensi tambahan yang memblokir desain; ZiroCraft menetapkan mekanisme teknis dan mengikuti kewajiban hukum yang berlaku. NUN hanya menyampaikan ketentuan khusus bila memang ada dasar hukum/operasional spesifik.
- [x] Kebutuhan dan kepemilikan storage/scanner/delivery/KMS/monitoring dari sisi ZiroCraft terdokumentasi; pemilihan vendor tetap menjadi gerbang engineering/provider.

#### Gerbang environment/aktivasi SG-008 — bukan checklist kelengkapan dokumentasi
- [ ] Preflight read-only terhadap setiap database target berisi data.
- [ ] Inventaris object storage yang sudah ada beserta manifest berversi.
- [ ] Provider storage/scanner/delivery terpilih dan diverifikasi pada environment representatif.

### 8. Perbedaan dokumentasi lengkap dan implementasi lengkap

#### Dokumentasi lengkap

**Dokumentasi Lengkap** berarti:
- Setiap perilaku yang relevan untuk implementasi memiliki sumber otoritatif.
- Spesifikasi API, DB, runtime, frontend, keamanan, operasional, dan pengujian saling tertaut serta konsisten.
- Setiap pilihan bisnis/infrastruktur yang belum diputuskan memiliki pemilik yang jelas dan tidak ada asumsi tersembunyi.
- Kriteria penerimaan dan urutan implementasi dapat diuji.
- Sumber yang sudah ditetapkan hanya berubah melalui pengendalian perubahan yang disetujui.

#### Implementasi lengkap

**Implementasi Lengkap** berarti:
- Kode runtime dan frontend tersedia pada branch yang dituju.
- Database, adapter provider, worker, dan integrasi beroperasi.
- Pengujian otomatis dan pemeriksaan keamanan wajib lulus.
- Alur E2E lulus pada environment representatif.
- Runbook operasional, monitoring, pemulihan, retensi, dan gerbang go-live telah disetujui.

Kedua milestone ini tidak boleh disamakan. SG-001 dan SG-008 belum selesai diimplementasikan. Ketersediaan artefak spesifikasi juga belum menjadi bukti bahwa seluruh dokumentasinya telah lulus audit Docs-First.

### 9. Kriteria kesiapan PR implementasi di masa depan

PR runtime di masa depan wajib:
- Menyebut SG dan klausul/kontrak yang ditetapkan secara spesifik.
- Merujuk matriks traceability ini dan ID pengujian yang dicakup.
- Menyatakan kompatibilitas schema/API dan tidak mengubah kontrak yang telah ditetapkan secara diam-diam.
- Menyertakan pengujian positif, negatif, otorisasi, konkurensi, kegagalan, retry, dan audit sesuai ruang lingkup.
- Menyertakan observability operasional serta perilaku rollback/pemulihan.
- Tidak menyatakan seluruh SG selesai hanya berdasarkan satu PR modul parsial.

### 10. Pelacak terkait

- [Spesifikasi Implementasi Runtime SG-001](booking-runtime-implementation-specification.md)
- [Spesifikasi Implementasi Runtime Media SG-008](media-runtime-implementation-specification.md)
- [Spesifikasi Integrasi Frontend SG-001 / SG-008](frontend-integration-specification.md)
- [Rencana Implementasi Runtime SG-008](media-runtime-implementation-specification.md)
- [Matriks Kesiapan Implementasi](backend-testing-specification.md)

### 11. Traceability keputusan Owner — 9 Desember 2026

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

### 12. SG-001 migration evidence dan runtime acceptance gate

Migration M1A–M1D telah tersedia pada `main`. `schema_catalog_assertions.sql` dan `m1_schema_integrity_behavior.sql` memverifikasi cleanup artefak KTP, rename field alamat, DP tepat 50%, koreksi CapacityAllocation, serta satu payout sukses per Refund. Tidak ada migration cleanup KTP atau migration DP tambahan yang tersisa.

Pengujian migration tersebut tidak membuktikan runtime checkout siap. Runtime Booking belum tersedia secara lengkap; karena itu, transaksi penuh yang membuat Booking, peserta, context, allocation, PaymentObligation, grant, history, audit/Outbox, dan idempotency lalu memicu deferred guard saat COMMIT masih menjadi acceptance gate sebelum rilis.

Runtime acceptance yang tetap wajib mengikuti matriks SG-001 pada §4:

- Context Open Trip/Private Trip, cookie authority, Origin/CSRF, expiry/revocation, dan binding slot yang tepat.
- Kelengkapan Booker/participant, NIK 16 digit terenkripsi, usia minimal 17 tahun, dan perlindungan PII pada response/log.
- Commit atomik Booking dan seluruh resource terkait; idempotency untuk retry/duplikasi; rollback penuh ketika salah satu guard gagal.
- Penerimaan Private Trip Offer yang terikat pada grant Request dan checkout context Offer; satu konversi atomik tanpa kapasitas hold sebelum acceptance.
- Tidak ada upload KTP, `KTP_FRONT`, RestrictedEvidence identitas, scanner job, customer PaymentSubmission, atau `PAYMENT_PROOF` pada NUN V1.

Preflight database klien yang telah berisi data dan inventaris object historis tetap wajib sebelum deployment. Hasil clean migration CI tidak boleh dipakai sebagai bukti bahwa data production sudah dimigrasikan.

## 18. Release readiness, dependency, dan risk framework

Bagian ini menetapkan kriteria stabil untuk menilai kesiapan implementasi dan produksi. Status aktual per modul, PR, commit, CI, environment, dan tanggal verifikasi hanya dicatat pada tracker T implementation-progress-checklist.md; dokumen ini tidak menjadi dashboard status harian.

### 18.1 Model bukti dan otoritas status

Tiga lapisan bukti harus dibedakan:
1. Design/contract evidence: keputusan bisnis, domain model, schema target, API contract, security control, UI specification, dan acceptance criteria sudah terdokumentasi.
2. Repository/runtime evidence: source code, Prisma model/migration, controller/guard, worker, adapter, executable test, dan exact commit pada repository.
3. Environment/release evidence: populated-database preflight, provider sandbox/onboarding, staging/browser E2E, deployment, backup/restore drill, monitoring, key recovery, dan production smoke test.

Satu lapisan tidak menggantikan lapisan berikutnya. Prisma model tidak membuktikan runtime; backend runtime tidak membuktikan frontend integration; CI clean database tidak membuktikan populated client database; local backup tidak membuktikan recovery production.

- D1–D9 adalah pemilik kontrak/desain per domain.
- D10 adalah pemilik test catalog, acceptance, release gates, residual risks, dan sign-off evidence.
- T adalah satu-satunya sumber status pekerjaan yang berubah: module checkbox, PR, commit SHA, CI run, test evidence, blocker, dan verification date.
- Setiap klaim test/CI harus mencantumkan exact SHA, workflow/run, event, dan cakupan. File test yang ada bukan bukti test tersebut pernah dieksekusi.
- Snapshot baseline main yang digunakan dalam audit ini adalah SHA 65e13f52b537bfb7b213f3952837963a36d6e938; bukti historis pada SHA itu tidak boleh disalin sebagai status branch atau deployment terbaru.

### 18.2 Gerbang kesiapan per workstream

| Workstream | Bukti keluar minimum sebelum consumer/release terkait |
|---|---|
| Repository dan development foundation | Toolchain/version pin konsisten, reproducible install/build, lint/typecheck/test/build gates, secrets tidak masuk repository, dependency graph tanpa circular dependency. |
| Database dan migration | Prisma validation/generation, clean migration, populated-database preflight, catalog assertions, backfill/disposition plan, rollback boundary, compatibility checks, concurrency/integrity tests. |
| Identity dan Security | Session/MFA/Owner bootstrap, permission/resource scope, route-level CSRF negative tests untuk setiap cookie mutation, Origin/trusted proxy, rate limit, audit/redaction, key custody/recovery, negative authorization tests. |
| CMS dan Media | Revision/publish lifecycle, typed media association, purpose/visibility, scan/variant, public delivery/revocation, cleanup/Legal Hold, private preview, Admin/public UI, upload-to-delivery E2E, populated storage preflight. |
| Catalog, Pricing, dan Scheduling | CRUD/publish projection, package/itinerary/Meeting Point/add-on, immutable price snapshot, quote validation, Departure availability, atomic capacity allocation/release/expiry, race/concurrency tests. |
| Booking dan public checkout | Booker + seluruh participant intake satu sesi, NIK typed-only/encrypted, server-side age/policy validation, context/slot binding, atomic Booking/capacity transaction, idempotency, access grant, browser E2E, no KTP photo or customer account flow. |
| Payment dan Midtrans | PaymentObligation per Booking, DP tepat 50% atau FULL 100%, signed/replay-safe webhook, provider status reconciliation, satu balance payment, immutable participant allocation ledger, provider sandbox evidence, duplicate/late/ambiguous event tests. |
| Cancellation, refund, dan reschedule | Policy snapshot immutable, participant paid-share calculation, H-14/H-13..H-7/H-6..H-0 boundaries, Admin approve-calculated-or-reject only, one-time H-7 reschedule, payout idempotency, exception/retry and reconciliation tests. |
| Operations dan Crew | Manifest berasal dari Booking/CapacityAllocation, Departure History/TripExecution hanya sesuai approved scope, CrewProfile/CrewRoster terpisah dari TeamMemberProfile, permission/CSRF negative tests; no attendance/check-in subsystem. |
| Finance dan Outbox | Typed source reconciliation, append-only adjustment/reversal, expense lifecycle, payment/refund exception, private MediaAsset evidence access, durable Outbox/idempotency, reporting/export acceptance, permission/step-up/audit. |
| Public dan Admin frontend | CMS-backed content, route/sitemap/SEO, responsive/accessibility, protected session/MFA/CSRF, permission-aware UI, loading/empty/error/recovery states, public checkout/Admin workflows, browser E2E on supported browsers. |
| Testing dan quality | Unit/domain, PostgreSQL integration, schema/catalog/preflight, concurrency, API/authorization, security negative, frontend browser E2E, regression and release candidate evidence mapped to requirement IDs. |
| Deployment, backup, recovery, production operations | Per-client isolation, persistent storage, proxy/no-store, secret/key recovery, provider credentials, monitoring/alerting, off-site backup, PITR/controlled restore plan, successful restore drill, incident/on-call ownership, production smoke test. |

### 18.3 Security and privacy release gates

- CSRF synchronizer-token enforcement is route-level. Origin/CORS middleware alone is not a substitute.
- Every cookie-authenticated mutation must have a tested CSRF guard; every privileged/sensitive action must have authorization, resource scope, audit, and step-up where required.
- NIK is typed-only for NUN V1, encrypted before persistence, masked in UI, excluded from logs/analytics/tracing/error payload, and never used as a public identifier or search key.
- WNI-only and minimum age are installation/business policy, not universal Core schema constraints.
- RestrictedEvidence is separate from MediaAsset. NUN V1 does not enable KTP upload or make identity evidence a checkout prerequisite.
- Retention/Legal Hold is fail-closed. No destructive generic retention or Finance archive may be activated without approved policy, explicit duration/legal basis, assignment/provenance, hold checks, and tested recovery.
- Trusted proxy, canonical Host/Origin, CORS allowlist, cookie domain, session secret, encryption keys, and provider credentials must be deployment-configured and tested per client.

### 18.4 Dependency sequence dan critical path

| Jalur | Urutan dependency | Gerbang utama |
|---|---|---|
| Foundation | Repository/toolchain → schema/migration verification → Identity/Security | Reproducible build, populated DB preflight, CSRF/authorization, key/proxy boundary. |
| Public catalogue | CMS Page/Media → Catalog content/product → Pricing/MeetingPoint/Itinerary → Public Frontend → E2E | Published snapshot, Media purpose/variant, product/price snapshot, public API contract. |
| Paid Booking | Foundation → Catalog/Pricing → MeetingPoint/Itinerary → Departure/Capacity → Booking/Participant → Payment/Midtrans → Public Frontend → Integration/Security/E2E → Deployment | Atomic capacity, Booking transaction, access grant, provider signature/replay/idempotency, participant allocation, browser E2E. |
| Private Trip | Identity/Security + Pricing/MeetingPoint/Capacity contracts → Request/Offer → acceptance to Booking → Admin/Public UI → race/security E2E | Offer revision, expiry, grant revoke, atomic close, no capacity hold before acceptance. |
| Refund and Finance | Booking/Payment facts → participant allocation/refund calculation → payout exception/provider → Finance reconciliation → Admin UI → E2E | Immutable calculation snapshot, one successful payout, no duplicate cash recognition, private evidence access. |
| Admin operations | Identity/MFA/CSRF → CMS/Team Directory → Crew/Departure/Finance APIs → Admin UI → permission-negative E2E | Permission per action/resource, CSRF token, fresh step-up, audit, sensitive-data masking. |
| Production release | Candidate SHA + critical E2E → populated DB/storage preflight → staging → backup/restore/monitoring → Owner bootstrap → production | Separate per-client environment, secret/key recovery, provider onboarding, off-site backup and restore drill. |

Critical path Booking berbayar: Foundation/Database → Identity/Security → Catalog/Pricing → MeetingPoint/Itinerary → Departure/Capacity → Booking → Payment/Midtrans → Public Frontend → Integration/Security/E2E → Deployment. Refund penuh menambah participant allocation/refund calculation dan payout workflow sebelum refund dapat ditawarkan. Private Trip memakai shared Pricing/Capacity/Identity ports dan tidak boleh membuat duplicate Booking/Capacity ownership.

### 18.5 Risk register dan exit criteria

| ID | Risiko | Exit criteria |
|---|---|---|
| IRP-01 | Runtime/schema existing tidak terintegrasi ke consumer | Reuse runtime yang sudah ada; bukti API/UI/E2E harus menunjukkan consumer benar-benar terhubung. |
| IRP-02 | Frontend repository terpisah dan scaffold belum tentu integrated | Public/Admin API integration, protected session, responsive/accessibility, dan browser E2E pada exact frontend commit. |
| IRP-03 | Booking/Payment/Midtrans belum menjadi workflow end-to-end | Checkout, capacity, Booking transaction, provider sandbox/webhook, reconciliation, participant allocation, and browser E2E lulus. |
| IRP-04 | CSRF/authorization route coverage tidak merata | Inventory seluruh cookie mutation, guard coverage, valid/invalid token tests, permission-denial and resource-scope tests. |
| IRP-05 | Owner bootstrap dan credential custody | One-time production procedure, verified approver, secure credential handoff, MFA, audit, recovery path. |
| IRP-06 | Populated database belum diverifikasi | Client-specific preflight, migration/backfill disposition, catalog assertions, compatibility and rollback evidence. |
| IRP-07 | Legal basis/duration retention belum lengkap untuk kategori tertentu | Legal/Owner approval, explicit policy duration/unit, typed subject assignment, Legal Hold behavior, restore/recovery test. |
| IRP-08 | Media local runtime belum membuktikan staging/VPS production | Persistent volume, ClamAV, reverse proxy/no-store, storage preflight, backup/recovery, staging E2E. |
| IRP-09 | Refund/Finance evidence dan archive boundaries | Complete payout/refund workflow, source reconciliation, private MediaAsset permission, no unsafe deletion, exact evidence. |
| IRP-10 | CI/test result tidak mewakili seluruh environment | Exact SHA/run evidence plus separate browser, populated DB/storage, provider, staging and production verification. |
| IRP-11 | Observability/recovery belum dibuktikan | Monitoring/alerting, on-call/incident ownership, off-site backup, key recovery, successful restore drill. |
| IRP-12 | Over-engineering retention/archive/worker | Tidak menambah generic retention/Finance archive worker, role, service, atau infrastructure tanpa kebutuhan, policy, least-privilege, dan persetujuan. |
| IRP-13 | API/frontend/domain contract drift | One canonical route/DTO/permission owner, generated/validated OpenAPI, contract tests, cross-reference audit. |
| IRP-14 | Public checkout privacy/abuse | Server-side validation, encryption, rate limit, log redaction, idempotency, abuse tests, browser E2E. |

### 18.6 Paralelisme yang aman

- Dokumentasi dan crosswalk dapat direkonsiliasi per domain tanpa mengubah runtime/schema.
- Frontend scaffolding/design exploration dapat memakai mock/versioned contract, tetapi tidak boleh mengklaim integrated atau mengunci DTO yang belum final.
- Catalog content dan CMS UI dapat berjalan paralel setelah publication/read ports dan versioned product snapshot stabil.
- Crew UI dapat menggunakan CrewProfile/CrewRoster API setelah CSRF/authorization gates; Team Directory bukan dependency Crew UI.
- Schema work lintas modul tidak diparalelkan tanpa dependency, lock order, migration ordering, dan ownership review.
- Payment tidak dimulai sebelum Booking/participant allocation contract stabil; refund tidak dimulai sebelum paid-share ledger dan provider transaction facts stabil.
- Tidak menambah service, worker, queue, role, archive, cache, atau infrastructure tanpa kebutuhan terukur dan review least-privilege.

### 18.7 Scope exclusions V1

Tidak termasuk V1: customer account/portal/OTP, participant self-service/public intake link, attendance/check-in, PRE_TRIP readiness/checklist/evidence subsystem, customer payment-proof upload/manual verification, merchandise, equipment rental, standalone transportation/fleet, payroll/full ERP, multi-tenant SaaS/control plane, microservices, generic Booking/Participant retention worker, dan Finance archive worker.

### 18.8 Docs-First closure dan approval gate

Urutan penutupan dokumentasi:
1. Finalisasi D1–D10 parent dan appendix yang memiliki detail teknis unik.
2. Crosswalk seluruh source lama; pastikan tidak ada business decision, invariant, field/enum/constraint, route/DTO/error/permission, test ID, acceptance, dependency, risk, atau legal/operational boundary yang hilang.
3. Jalankan link/heading/ID/term/status/traceability integrity audit.
4. Migrasikan seluruh status progres ke tracker T; parent docs menyimpan kontrak stabil, bukan status harian.
5. Bersihkan source lama hanya setelah crosswalk terbukti lengkap; jangan menghapus berdasarkan nama atau status historical semata.
6. Perbarui README/dashboard setelah parent stabil.
7. Lakukan final diff review dan jalankan CI sekali pada penutupan.
8. Sajikan hasil audit, daftar file yang dipertahankan/dihapus, exact SHA, CI evidence, dan residual risk.
9. Tunggu persetujuan eksplisit Owner sebelum implementation/coding dimulai.

Persetujuan atas rencana konsolidasi atau readiness planning bukan persetujuan untuk mulai coding. Final Docs-First sign-off dan explicit user approval adalah gate terpisah dari production release approval.

### 18.9 Crosswalk sumber readiness dan audit lama

| Sumber lama | Materi yang dipertahankan | Pemilik setelah konsolidasi |
|---|---|---|
| implementation-readiness-matrix.md | Baseline evidence, per-workstream exit criteria, PR gates, confirmed decisions, V1 exclusions, schema/security gates | D10 §§18.1–18.8 untuk kriteria; T untuk status aktual; D2/D4/D8/D9 untuk domain decision. |
| implementation-readiness-planning.md | Evidence model, readiness assessment A–I, dependency/critical path, risk register, acceptance, 9-step Docs-First/approval sequence | D10 §§18.1–18.8; live status ke T; architecture dependency ke D6. |
| v1-implementation-workplan.md | Manual PRE_TRIP/WhatsApp operation, manifest, cross-workstream invariant, sequencing | D2 untuk SOP/workflow; D3 untuk invariant; D6/D10 untuk dependency; T untuk progress. Tidak menghidupkan attendance/check-in atau PRE_TRIP subsystem. |
| documentation-audit-register.md | Inventory/provenance yang masih diperlukan, audit group closure, confirmed decision source, accepted gaps, final sign-off evidence | D1–D9 sesuai ownership; D10 untuk acceptance/sign-off; T untuk progress; assessment untuk crosswalk. Snapshot historis yang sudah digantikan tidak menjadi current truth. |

Penghapusan file sumber pada branch belum dianggap final hanya berdasarkan status Git removed. Final deletion hanya aman setelah setiap baris dan keputusan unik memiliki tujuan kanonis yang terverifikasi serta semua link/citation diperbarui.
