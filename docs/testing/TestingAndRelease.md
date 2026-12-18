# Pengujian dan Kriteria Rilis ZiroCraft Adventure Travel Platform

> Dokumen ini menetapkan strategi pengujian, skenario penerimaan, standar bukti, readiness gate, residual risk, dan kriteria rilis. Hasil eksekusi, status modul, exact SHA, PR, CI, environment, dan blocker hanya dicatat pada `ImplementationProgress.md`.

## 1. Tujuan dan otoritas pengujian

Pengujian harus membuktikan behavior backend, bukan hanya controller dapat merespons. Setiap use case kritis harus memiliki bukti untuk happy path, negative authorization, invalid transition, failure/rollback, idempotency, concurrency bila relevan, audit, dan data protection.

Nilai komersial yang dipakai sebagai test fixture (payment plan/DP, refund window, reschedule, dan payment deadline) bersumber dari [Aturan Bisnis](../business/BusinessRules.md). dokumen ini hanya menguji penerapan keputusan tersebut; test case tidak menjadi pemilik policy dan tidak boleh membuat nilai berbeda. Jika nilai berubah, [Aturan Bisnis](../business/BusinessRules.md) diperbarui lebih dahulu lalu fixture/acceptance diselaraskan.

Tidak ada modul yang boleh dinyatakan selesai hanya berdasarkan unit tests atau schema validation. Operasi yang mengandalkan PostgreSQL lock, constraint, trigger, dan transaction harus dibuktikan dengan PostgreSQL nyata.

Kriteria readiness, dependency implementasi, residual risk, dan release gate ditetapkan satu kali pada §18. Bagian ini hanya menetapkan tujuan dan standar pembuktian pengujian.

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

## 3. Skenario pengujian dan keterlacakan

- Beri setiap skenario judul deskriptif berdasarkan alur, kondisi, dan hasil yang diharapkan. Kode kelompok pekerjaan tidak digunakan sebagai struktur dokumentasi.
- ID pada Katalog Use Case adalah parent group. skenario pengujian spesifik dapat ditambahkan ketika file test dibuat. ID/range yang baru tercantum pada Data Traceability tetapi belum memiliki skenario eksplisit di dokumen ini atau test specification terpisah adalah placeholder rencana, bukan test case yang sudah dispesifikasikan dan bukan acceptance evidence. Sebelum modul dinyatakan Ready, setiap use case kritis wajib memiliki skenario positif, negatif, authorization, concurrency/rollback sesuai risiko, serta tautan ke file test dan CI evidence.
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

- hanya profil ACTIVE + PUBLISHED muncul di direktori publik; draft/unpublished/archived tidak bocor.
- filter kategori hanya mengembalikan kategori yang cocok; kategori tanpa profil publik tidak ditampilkan.
- slug unik, slug collision ditolak, detail hanya dapat dibaca untuk published profile.
- setiap save membuat revision immutable baru; expectedRevisionId stale ditolak; satu profil tidak dapat memiliki lebih dari satu DRAFT; published snapshot tidak berubah.
- publish menolak media yang bukan CMS_CONTENT, bukan CLEAN/PUBLIC, atau tidak revision-owned.
- unpublish mengubah aggregate menjadi INACTIVE dan mempertahankan published pointer; publish ulang pointer yang sama mengaktifkan kembali profil tanpa membuat revision baru; archive menjadi ARCHIVED terminal; local public read langsung mengikuti state PostgreSQL + `no-store`, provider/cache mode menginvalidasi cache; histori revision/audit dipertahankan.
- role/category/content allowlist dan rich-text sanitization menolak script/HTML arbitrer/XSS.
- public response tidak mengandung phone pribadi, NIK, alamat, tanggal lahir, data kesehatan, kontak darurat, storage key, atau draft metadata.
- API detail mengembalikan `cta.label` dan `cta.whatsappUrl` yang valid, memakai `contact.whatsappNumber` dari SiteConfigurationRevision published, dinormalisasi E.164 serta nama profil dari revision published (tanpa roleLabel); encoding URL benar dan frontend tidak menyusun ulang pesan.
- nomor WhatsApp belum dikonfigurasi atau tidak ada SiteConfigurationRevision published menghasilkan `cta: null`; perubahan nomor pada draft tidak mengubah CTA publik sampai publish tanpa menghalangi pembacaan profil; tidak ada nomor contoh atau URL fallback yang tidak disetujui.
- CTA hanya membuka WhatsApp dan tidak membuat Booking, PrivateTripRequest, Offer, capacity allocation, PaymentObligation, atau CrewAssignment.
- perubahan statistik editorial/rating tidak membuat atau mengubah transaksi/review dan nilai kosong tidak ditampilkan sebagai nol.
- TeamMemberProfile tidak memberi User/Role Identity dan tidak mengubah CrewProfile/DepartureCrewRosterEntry.
- `contentSnapshot` hanya menerima field allowlist; media hanya berasal dari revision-media; maksimal satu PORTRAIT per revision; kategori, rating/reviewCount, tahun pengalaman, dan sortOrder tervalidasi.
- media profil publik hanya dapat disajikan jika owner ACTIVE, published pointer menunjuk revision yang sama, media CMS_CONTENT CLEAN/PUBLIC, `public_delivery_blocked_at IS NULL`, dan usageRole diizinkan; draft/unpublished/archived tidak menghasilkan delivery URL.
- asosiasi media hanya menerima MediaAsset yang ditemukan dalam database instalasi aktif dan ber-purpose CMS_CONTENT; ID dari instalasi lain, purpose Catalog/Finance, atau asset yang tidak ditemukan ditolak tanpa resource enumeration.
- attach menolak PENDING_SCAN, REJECTED, dan QUARANTINED; asset PRIVATE boleh terkait pada draft tetapi publish menolak PRIVATE, latch terisi, dan setiap asset yang tidak lagi memenuhi syarat saat transaksi publish berlangsung.
- validasi asosiasi menegakkan maksimal satu PORTRAIT per revision, `usageRole` allowlist, `sortOrder` non-negatif, dan sanitasi `altText`/`caption`; melepas asosiasi tidak menghapus binary yang masih dirujuk revision lain.
- upload intent menetapkan purpose CMS_CONTENT di server; client tidak dapat mengubah purpose, `storageKey`, atau status scan; hanya scanner terautentikasi dapat mengubah status scan.
- preview memerlukan `cms.team_member.preview`, session valid, dan resource/revision scope; permission read saja tidak cukup; actor di luar scope menerima 403/404 tanpa kebocoran draft.
- preview mengirim `Cache-Control: no-store`, tidak menghasilkan public media URL, dan tidak masuk CDN/public/query cache.
- reorder/publish/unpublish/archive mengubah state/pointer sumber; local public GET membaca PostgreSQL live + `no-store`, sedangkan cache invalidation hanya diuji pada provider/cache mode.
- perubahan/penghapusan nomor WhatsApp melalui SiteConfiguration publish tercermin pada public response dari published state; local mode live-DB + `no-store`, provider/cache mode menginvalidasi cache detail Team.
- perubahan/detach media draft menghasilkan revision draft pengganti; revision dan association row lama tidak berubah, dan MediaAsset/binary tidak dihapus bila masih direferensikan.
- publish-versus-scan-state transition mengunci MediaAsset secara konsisten; scan downgrade menetapkan `public_delivery_blocked_at` dan langsung menolak delivery. Mode lokal membuktikan live PostgreSQL check + `no-store` tanpa cache purge; mode provider membuktikan invalidasi cache eksternal melalui Outbox dengan retry idempoten. CLEAN rescan tidak menghapus latch, dan owner harus melakukan MakeMediaPublic lagi.

### 4.2 Acceptance media public visibility dan delivery revocation

- **Persetujuan pemilik yang eksplisit:**** PRIVATE→PUBLIC hanya melalui MakeMediaPublic endpoint pada media domain yang tepat; wajib permission manager, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, dan AuditEvent. Upload-intent tidak menerima visibility.
- **Pemeriksaan tujuan, hasil scan, dan asosiasi:**** hanya CMS_CONTENT atau CATALOG_CONTENT yang CLEAN dan memiliki owner association valid dapat dipromosikan; financial/restricted/wrong-purpose/orphan asset ditolak. PUBLIC tanpa published revision association tetap tidak menghasilkan delivery URL.
- **Promosi atomik:**** MakeMediaPublic mengubah visibility ke PUBLIC, menghapus `public_delivery_blocked_at`, memperbarui `updated_at`, dan menulis AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` dalam satu transaksi; audit/outbox failure rollback; replay identik tidak membuat event ganda; stale version/payload conflict ditolak.
- **Penurunan status scan dan penguncian delivery:**** downgrade CLEAN→REJECTED/QUARANTINED saat visibility asset PUBLIC atau terdapat published revision association menetapkan latch atomik. Mode lokal menolak delivery melalui live PostgreSQL check + `no-store`; mode provider menginvalidasi external cache melalui Outbox. CLEAN rescan tidak menghapus latch; delivery tetap denied sampai MakeMediaPublic disetujui ulang.
- **Konsistensi publikasi dan scanner:**** publish, MakeMediaPublic, dan scanner mengunci MediaAsset secara konsisten; tidak ada publish/delivery berdasarkan scan state atau latch yang stale.
- **Isolasi cakupan akses:**** CMS manager hanya dapat mempromosikan CMS_CONTENT dan Catalog manager hanya CATALOG_CONTENT; visibility approval bersifat asset-wide untuk seluruh asosiasi same-purpose yang valid, tetapi delivery tetap mensyaratkan setiap published revision/usage role; tidak ada cross-purpose lookup, finance/evidence exposure, atau storage key pada response/audit.

### 4.3 Kontak publik dan tautan sosial SiteConfiguration

- publish konfigurasi valid; WhatsApp E.164, email normalized, Instagram/TikTok HTTPS URL pada host allowlist tampil hanya dari `/public/site` published snapshot.
- URL sosial non-HTTPS, URL dengan credential, host tidak sesuai, URL malformed, atau format kontak tidak valid ditolak; published revision lama tetap aktif.
- perubahan draft contact/social tanpa publish tidak mengubah `/public/site` atau Team CTA.
- publish atau penghapusan kanal memperbarui public response atomik; local public read menggunakan published snapshot PostgreSQL + `no-store`, provider/cache mode menginvalidasi cache Team CTA; tidak ada fallback ke kontak pribadi/staf.

### 4.4 Legal Hold dan Data Retention acceptance

**Batas scope NUN V1:** persistence RetentionSubject/Assignment dan cleanup worker yang tersedia pada baseline hanya mencakup `MEDIA_ASSET`. skenario pengujian generic di bawah mempertahankan acceptance design bersyarat untuk kemungkinan typed subject lain pada perubahan scope di masa depan; test tersebut bukan persyaratan implementasi atau release gate NUN V1. Jangan membuat generic Booking/Participant retention worker, Finance archive worker, role, atau infrastruktur tambahan berdasarkan test catalog ini. Acceptance V1 MediaAsset mengikuti kontrak [Operasional Runtime](../runtime/RuntimeOperations.md) dan test media yang secara eksplisit terikat pada purpose tersebut.

- **Pembuatan Legal Hold terbatas:**** create LegalHoldCase dengan reason/actor dan RetentionSubject references yang valid; create mengunci semua subject UUID menaik sebelum insert link; hanya subject yang tercantum yang ditahan, tidak ada hold global implisit.
- **Pemblokiran penghapusan sesuai cakupan:**** retention worker menolak destructive DB action hanya untuk RetentionSubject yang memiliki LegalHoldCase OPEN; subject lain tetap dapat diproses sesuai assignment/policy valid.
- **Penutupan dan pelepasan Legal Hold:**** close memerlukan actor/reason dan AuditEvent; close mengunci semua RetentionSubject tertaut UUID menaik lalu case; hold dilepas setelah close commit; concurrent close/replay tidak menghasilkan state atau event ganda.
- **Validasi rancangan kebijakan retensi:**** policy DRAFT memerlukan category allowlist, basis, action, effectiveFrom; duration boleh belum diisi hanya selama DRAFT; tidak ada default duration universal.
- **Persetujuan kebijakan retensi:**** ACTIVE hanya setelah approver, basis, effective period, retention action, serta tepat satu canonical `retentionDurationValue` + `retentionDurationUnit` (DAY/MONTH/YEAR) valid; legacy `retentionDays` hanya compatibility/backfill field dan tidak menjadi sumber perhitungan baru; hanya satu policy ACTIVE per category dan versi lama tetap historis.
- **Penonaktifan kebijakan retensi:**** retire memerlukan reason/effective date, tidak mengubah record policy historis, dan tidak menghapus data sebelum worker menerapkan policy yang berlaku.
- **Pemilihan assignment yang jatuh tempo:**** worker hanya memilih RetentionAssignment dengan `due_at <= database_now` dan immutable policy/category/version provenance valid; policy RETIRED tetap menjadi histori assignment yang sudah terikat padanya; missing/invalid assignment atau provenance tidak pernah menjadi alasan penghapusan.
- **Konsistensi Legal Hold terhadap proses retensi:**** worker mengklaim assignment dengan lease/SKIP LOCKED, lalu mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase; hold yang commit sebelum destructive DB commit menghentikan tindakan. Propagation consumer mengulang pemeriksaan hold sebelum setiap external target.
- **Tindakan dan propagasi retensi:**** DELETE/ANONYMIZE/ARCHIVE mengikuti immutable assignment snapshot; DB mutation + satu OutboxMessage per external target atomik; ARCHIVE mempertahankan source pointer sampai archive target terkonfirmasi; setiap target diproses idempoten dan hold direcheck sebelum eksekusi; partial failure dapat di-retry tanpa menghidupkan data atau menghapus subject lain.
- **Pemisahan audit dan backup:**** worker mencatat AuditEvent tanpa PII/secret; audit failure menghasilkan controlled failure; backup retention tetap terpisah dan tidak menjadi arsip permanen atau memulihkan data yang telah dihapus secara permanen.
- **Jadwal subject bertipe:**** worker hanya memproses RetentionAssignment yang terikat RetentionSubject typed FK, policy category/version composite FK valid, snapshot lengkap, due_at tercapai, dan Legal Hold dapat diverifikasi. Data tanpa assignment/provenance atau hold uncertainty harus fail-closed.
- **Snapshot assignment yang immutable:**** perubahan/retirement policy tidak mengubah assignment lama; worker memakai snapshot policy version, basis, action, duration, start, dan due date. Invalid/missing snapshot atau due calculation mismatch menghasilkan quarantine/no-action dan audit tanpa PII.
- **Integritas relasi subject bertipe:**** setiap active RetentionSubject memiliki tepat satu typed FK Participant, Booking, atau target additive MediaAsset; orphan, duplicate active source, atau pointer/type mismatch ditolak. Setelah DELETE/ANONYMIZE sukses, source pointer dilepas; untuk ARCHIVE, pointer dilepas hanya setelah archive target terkonfirmasi; tombstone non-PII tetap.
- **Prioritas Legal Hold dan kondisi bersamaan:**** worker mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase. Hold yang commit sebelum destructive DB commit wajib menang; hold yang commit setelahnya menghentikan external propagation yang belum berjalan tetapi tidak memulihkan DB mutation yang sudah commit; hold service failure berarti no-action.
- **Skenario:** propagation completion:** DB mutation dan outbox intent atomik; object storage/search/cache/index propagation idempoten; assignment tidak COMPLETED sampai seluruh target terkonfirmasi. Propagation consumer recheck hold sebelum tiap target; hold saat propagation mengubah assignment menjadi ON_HOLD dan membiarkan Outbox target yang belum diproses di RETRY_WAIT; propagation_completed_count hanya bertambah satu kali saat Outbox target pertama kali berubah menjadi PROCESSED; assignment COMPLETED hanya jika seluruh target PROCESSED dan propagation counts sama. Partial failure masuk RETRY tanpa kehilangan provenance; duplicate delivery tidak mengulang efek destruktif.
- **Skenario:** historical backfill safety:** migration tidak menebak retention start/due untuk data lama. Hanya backfill dengan source event/date dan ACTIVE approved policy yang valid; sisanya quarantine/no-action sampai direkonsiliasi.
- **Skenario:** lease recovery, fencing, and lock-order safety:** claim memakai transaksi pendek `FOR UPDATE SKIP LOCKED`, menaikkan `attempt_count` sebagai fencing generation, menetapkan `lease_owner` per claim + `lease_until` DB-time, lalu commit sebelum RetentionSubject/Legal Hold locks; expired lease dapat direclaim; seluruh state/progress update conditional pada tuple claim yang sama sehingga worker lama tidak dapat mengubah status/counter setelah claim baru; claim tidak menahan assignment row lock saat execution transaction mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase.
- **Skenario:** retry exhaustion quarantine:** transient failure memakai bounded backoff/jitter; retry limit tercapai menghasilkan DEAD_LETTER/alert dan tidak pernah fallback ke destructive action.
- **Skenario:** propagation target replay:** setiap target memiliki dedupe identity; replay tidak menggandakan delete/archive/counter, dan assignment COMPLETED hanya setelah semua target PROCESSED satu kali.
- **Skenario:** hold during retry/replay:** Legal Hold aktif atau status hold tidak dapat diverifikasi menahan setiap target yang belum diproses; retry/replay setelah close tetap mengulang hold check.
- **Skenario:** dependency preflight and source detachment:** Booking/Participant financial FK dependencies memaksa ANONYMIZE/tombstone, bukan cascade delete; ARCHIVE mempertahankan source pointer sampai archive target terverifikasi.
- **Skenario:** worker boundary and least privilege:** tidak ada public/Admin route untuk claim/process/retry/resume/complete RetentionAssignment; hanya workload identity yang terdaftar dapat mengakses internal consumer dan haknya terbatas pada operasi retention yang diperlukan.
- **Skenario:** trusted assignment provenance:** public checkout, Booker, CMS, dan Admin tidak dapat membuat assignment atau mengirim retention start/due/policy/action snapshot; hanya lifecycle service tepercaya dapat membuat assignment dari source event yang tervalidasi.
- **Skenario:** Admin command boundary:** `legal_hold.manage` hanya membuat/menutup hold pada subject yang eksplisit; `retention_policy.manage` hanya mengelola policy metadata. Kedua permission tidak dapat mengubah assignment snapshot atau memanggil destructive worker; reason, scope, step-up, idempotency, dan AuditEvent diwajibkan.
- **Skenario:** outbox replay cannot bypass hold:** replay/retry external retention target selalu mengulang typed-subject dan Legal Hold checks; replay tidak dapat menghapus target saat hold aktif/tidak dapat diverifikasi.

**Batas scope:** skenario `RETENTION-*` pada bagian ini adalah acceptance design bersyarat untuk typed retention lintas subject pada scope masa depan, bukan backlog wajib NUN V1. NUN V1 hanya mencakup lifecycle retensi MediaAsset sesuai [Operasional Runtime](../runtime/RuntimeOperations.md) §11.3; generic Booking/Participant retention, Finance evidence archive/source mapping, dan provider propagation dikecualikan dari V1. Tidak ada kewajiban membangun generic worker atau Finance archive worker untuk menutup Docs-First.

## 5. Pengujian kritis: concurrency dan acceptance workstream

**Catatan scope:** baris `RETENTION-*` dalam tabel ini adalah race/locking acceptance bersyarat untuk generic retention di masa depan, bukan gerbang V1. Untuk NUN V1, hanya lifecycle `MEDIA_ASSET` yang aktif; jangan menafsirkan baris ini sebagai persetujuan untuk mengaktifkan Booking/Participant retention atau Finance archive.

| Test group | Skenario | Hasil wajib |
|---|---|---|
| Dua Open Trip booking berebut slot terakhir | Tepat satu berhasil; counter dan allocation ledger konsisten |
| Dua request menerima Offer yang sama/Offer revision berbeda pada Request sama | Hanya satu Offer diterima dan satu Booking tercipta |
| Checkout mengirim jumlah peserta berbeda dari `participantCount`, satu peserta tidak lengkap, atau `bookerAttestation` tidak diberikan | Request ditolak sebelum commit; tidak ada Booking, BookingParticipant, allocation, atau payment obligation parsial |
| Dua peserta berbeda dalam Booking yang sama mengajukan pembatalan bersamaan; request scope BOOKING dan PARTICIPANT juga berlomba | Request peserta berbeda boleh aktif bersamaan; request duplikat untuk peserta sama ditolak; scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan; hanya peserta sasaran yang berubah status |
| Checkout mengirim NIK salah format, field hilang, atau data peserta tidak lengkap | Request ditolak sebelum commit; NIK 16 digit sebagai string, dienkripsi, tidak ada upload KTP/evidence claim |
| Finalize checkout concurrent/retry dengan idempotency key sama | Satu Booking, satu peserta per slot, satu capacity allocation, satu PaymentObligation; tidak ada temporary KTP upload atau evidence claim |
| Booking berhasil dibuat atau Private Trip Offer diterima | Response menerbitkan cookie `PublicBookingAccessGrant`; cookie terikat pada satu Booking dan tidak muncul di body/URL/log |
| Cookie valid untuk Booking A dipakai pada Booking B atau tanpa cookie | Ditolak tanpa membocorkan keberadaan/PII Booking B |
| Response checkout hilang lalu request idempotent yang sama diulang dengan context cookie yang sama | Booking tidak diduplikasi; grant dirotasi dan cookie baru diterbitkan |
| Grant Booking expired/revoked atau Departure di-reschedule | Akses ditolak setelah expiry; expiry diperbarui hanya melalui use case reschedule yang sah |
| Grant Request Private Trip melewati 180 hari, dicabut, atau Request CLOSED/CONVERTED | Akses ditolak; grant tidak memberi akses ke Booking; setelah konversi hanya `PublicBookingAccessGrant` yang berlaku |
| Cookie Request A dipakai untuk Request/Offer B atau locator Offer lain | Ditolak tanpa membocorkan keberadaan Request/Offer B; tidak ada enumeration |
| Policy NUN V1 pada checkout peserta | Server mewajibkan NIK tepat 16 digit dan alamat terdaftar; tidak ada file KTP atau evidence type yang diunggah |
| Policy instalasi lain menggunakan dokumen paspor | Policy dapat mewajibkan PASSPORT + negara penerbit tanpa NIK/alamat KTP; schema Core tidak mengunci kebutuhan NUN |
| Migration alamat peserta dari `ktp_address_ciphertext` legacy ke `registered_address_ciphertext` canonical | Nilai ciphertext dipertahankan byte-for-byte dan tetap terenkripsi; intake version 0 tetap dapat dibaca; tidak ada data alamat yang dihapus/diisi rekaan; rollback otomatis tidak menurunkan schema dan migration bersifat forward-only |
| Backfill record legacy dengan ciphertext opaque | Jenis dokumen tidak boleh disimpulkan dari ciphertext yang tidak dapat dibaca; backfill hanya boleh memakai provenance yang dapat dibuktikan dan policy instalasi yang berlaku |
| Claim evidence identitas pada instalasi yang memang mensyaratkannya | Evidence generik tetap di Restricted Evidence, terikat pada peserta+Booking+slot yang tepat; tidak aktif pada checkout NUN V1 dan tidak dapat dialihkan ke MediaAsset |
| Request dibuat, Offer diterbitkan, dibaca, diterima/ditolak | Cookie `PublicPrivateTripRequestAccessGrant` yang valid dapat membaca Offer SENT milik Request tersebut; locator saja tidak mengotorisasi; grant hash-only, scope satu Request, expiry/revocation ditegakkan; tidak ada akun/OTP/magic link/intake link |
| Admin menutup Request dengan target status yang diizinkan lifecycle | Hanya SUBMITTED→CLOSED, UNDER_REVIEW→CANCELLED/CLOSED, atau OFFERED→CANCELLED/CLOSED; alasan dan actor tercatat; target invalid/terminal ditolak |
| Request close/cancel berhadapan dengan Offer acceptance atau mutasi Offer | Parent Request lock menserialisasi; tepat satu operasi menang; tidak ada Booking, Departure, PaymentObligation, atau GROUP allocation parsial bila closure menang |
| Request ditutup saat memiliki satu atau lebih active access grant dan Offer DRAFT/SENT | Semua grant aktif dicabut dan seluruh Offer DRAFT/SENT menjadi WITHDRAWN dalam transaksi yang sama; AuditEvent/Outbox wajib atomik; kegagalan membuat closure, revocation, dan withdrawal rollback bersama |
| Close request di-replay dengan Idempotency-Key atau expectedUpdatedAt stale | Replay identik mengembalikan hasil pertama; payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`; stale version ditolak; tidak ada event/grant revocation ganda |
| Nominal/tahap pembayaran tidak cocok atau dana diterima di luar kewajiban | Receipt tercatat sebagai PaymentException; tidak membuat PaymentTransaction atau mengonfirmasi Booking otomatis; resolusi Admin diaudit dan idempoten |
| Receipt berasal dari webhook dengan signature valid atau rekonsiliasi bank/provider yang diverifikasi Admin | Sumber tidak tepercaya ditolak; browser/client tidak dapat membuat fakta penerimaan dana |
| Provider mengirim event/reference yang sama berulang atau paralel | UNIQUE provider event/reference dan idempotency mencegah PaymentException duplikat |
| Receipt underpayment, overpayment, tahap/referensi tidak cocok | PaymentException dicatat; tidak membuat PaymentTransaction, tidak melunasi obligation, dan tidak mengonfirmasi Booking otomatis |
| Beberapa receipt exception digabung untuk memenuhi satu tahap | Hanya total tepat sebesar nominal tahap dapat diaplikasikan; satu PaymentTransaction agregat dibuat atomik bersama alokasi peserta dan seluruh aplikasi receipt |
| Jumlah aplikasi pada satu PaymentException melampaui received_amount | Transaksi ditolak; total aplikasi per receipt tidak pernah melebihi dana diterima |
| Total aplikasi ke PaymentTransaction kurang/lebih dari amount transaksi | Commit ditolak; total aplikasi per transaksi harus sama persis dengan nominal transaksi |
| Callback diterima terlambat dengan provider timestamp sebelum/selepas validUntil | Klasifikasi menggunakan timestamp provider terautentikasi, bukan waktu callback diterima atau waktu dari browser |
| Receipt untuk Booking EXPIRED/CANCELLED atau capacity allocation RELEASED | Tidak ada reaktivasi/aplikasi otomatis; pemulihan hanya melalui use case Admin yang memeriksa dan mengalokasikan kapasitas secara atomik |
| Admin menyelesaikan RETURN_FUNDS | Wajib payout reference, resolved amount, reason, actor, dan proof REFUND_PROOF + RESTRICTED melalui upload intent yang terikat pada PaymentExceptionReturnPayoutAttempt sukses milik PaymentException yang sama; claim intent, finalisasi attempt, resolution, dan AuditEvent atomik; proof read terpisah dan teraudit |
| Admin menutup receipt CLOSE_DUPLICATE atau CLOSE_INVALID | Penutupan hanya diterima bila tidak ada dana baru yang harus diakui; resolution menyimpan resolved_amount = 0 serta payout_attempt_id, payout_reference, dan proof_media_asset_id NULL; tidak membuat transaksi pembayaran atau payout dan tidak menjadi reconciliation cash source |
| Resolusi/aplikasi receipt diulang, dikoreksi, atau dilakukan dua Admin bersamaan | Idempotency, lock order, fresh step-up, dan audit ditegakkan; ledger receipt/resolution append-only, koreksi membuat row baru |
| Actor tanpa permission/scope mencoba membaca atau menyelesaikan exception; response memuat data peserta | Ditolak sesuai scope; exception tidak menyimpan PII peserta dan response memask/membatasi field sensitif |
| Satu receipt exception diaplikasikan sebagian ke tahap lalu sisa dana dikembalikan, atau beberapa resolusi RETURN_FUNDS dibuat | Total kumulatif aplikasi + RETURN_FUNDS tidak melebihi `received_amount`; setiap operasi mengunci exception dan menolak over-disposition |
| Aplikasi/resolusi receipt yang sama di-replay atau dua Admin memproses sisa dana secara bersamaan | Idempotency/unique source reference dan lock exception mencegah double-apply/double-return; ledger tetap append-only |
| RETURN_FUNDS baru difinalisasi setelah transfer sukses | PaymentExceptionResolution menjadi canonical cash-out fact hanya setelah successful completion; proof intent terikat pada PaymentExceptionReturnPayoutAttempt yang sama dan attempt harus dimiliki exception tersebut; pending/failed attempt tidak dihitung |
| Transfer RETURN_FUNDS gagal lalu dicoba ulang | Setiap attempt immutable, retry memakai attempt_number baru, tidak membuat resolution/cash-out ganda |
| Reconciliation memilih PaymentException RETURN_FUNDS | Hanya finalized RETURN_FUNDS resolution dapat dipilih sebagai typed source; exception receipt/attempt ditolak |
| Transfer RETURN_FUNDS belum dapat dipastikan setelah attempt dibuat | Admin dapat mengubah PENDING → UNKNOWN dengan reason, fresh step-up, dan Idempotency-Key; tidak ada resolution/cash-out; retry diblokir sampai hasil eksternal diverifikasi |
| Client mencoba menyelesaikan RETURN_FUNDS dengan proofMediaAssetId langsung, intent milik exception lain, intent expired/unclean, atau intent telah di-claim | Request tanpa uploadIntentId valid ditolak; server hanya claim satu CLEAN/RESTRICTED REFUND_PROOF intent yang terikat ke attempt dan exception yang sama; claim + resolution + success atomik/idempoten |
| Dua submission mencoba recognized transaction untuk stage yang sama | Hanya satu transaksi stage diakui |
| FULL bersamaan dengan DEPOSIT/BALANCE | Kombinasi tidak valid ditolak |
| Booking grup 12 peserta memiliki satu PaymentObligation; DP agregat tepat 50% diverifikasi | Satu kewajiban dan transaksi provider tetap agregat per Booking; setiap transaksi yang diakui memiliki ledger alokasi nominal per peserta yang jumlahnya sama persis dengan transaksi sumber; Booking `CONFIRMED`, PaymentObligation `PARTIALLY_PAID` |
| FULL/DEPOSIT/BALANCE terverifikasi pada Booking multi-peserta | Satu allocation per peserta per PaymentTransaction; jumlah seluruh allocation sama persis dengan nominal transaksi sumber; tidak ada provider transaction per peserta |
| DP dan BALANCE dialokasikan berdasarkan price snapshot peserta | Porsi setiap tahap mengikuti komponen harga yang berlaku; tidak memakai harga katalog terkini atau identitas pengirim dana |
| Pembagian menghasilkan sisa pembulatan minor-unit | Largest-remainder dan tie-breaker stabil berdasarkan BookingParticipant.id menghasilkan hasil deterministik; total tetap sama dengan transaksi sumber |
| Add-on/komponen bersama berada pada level Booking | Komponen peserta langsung ke peserta terkait; komponen bersama dibagi proporsional terhadap subtotal peserta sebelum pembulatan; total konservatif |
| Allocation menunjuk peserta, Booking, atau transaksi/currency yang tidak cocok | FK komposit dan validasi transaksi menolak cross-Booking/cross-participant/cross-currency; response tidak mengungkap NIK atau identitas pengirim |
| Read allocation untuk Admin berizin | Menampilkan paid-share, remaining, adjustment net, dan sumber transaksi sesuai scope; tidak menampilkan NIK atau bukti privat secara default |
| Belum ada pembayaran, DP terverifikasi, FULL terverifikasi, dan pelunasan BALANCE | PaymentObligation diturunkan menjadi `UNPAID` / `PARTIALLY_PAID` / `PAID` terhadap gross amount_due; lifecycle Booking tetap terpisah; collectibleBalance dihitung dari remainingAmount peserta ACTIVE dan jatuh tempo H-3 |
| Semua peserta ACTIVE tanpa cancellation/forfeiture | collectibleBalance sama dengan gross amount_due dikurangi DP/recognized payments; BALANCE tepat sama dengan collectibleBalance |
| H-3 worker menemukan peserta ACTIVE dengan remainingAmount > 0 | Hanya peserta tersebut menjadi FORFEITED; paid-share hangus tanpa refund, unpaid remainder tidak lagi ditagih, peserta yang telah lunas tetap ACTIVE |
| Finance outstanding dan instruksi BALANCE setelah ada peserta FORFEITED | Keduanya memakai SUM(remainingAmount) peserta ACTIVE, bukan gross amount_due minus total transaksi; gross snapshot dan recognized cash tidak diubah |
| Peserta CANCELLED sebelum H-3 masih memiliki unpaid remainingAmount | Unpaid share langsung dikeluarkan dari collectibleBalance; tidak ditagihkan atau dialihkan ke peserta ACTIVE lain; gross amount_due dan transaksi historis tidak berubah; instruksi BALANCE stale direvoke/supersede secara atomik |
| Peserta CANCELLED memiliki paid-share dan pembatalan terjadi pada rentang refund H-14+, H-13..H-7, atau di bawah H-7 | Refund dihitung dari paid-share peserta terkait sesuai policy snapshot: 100%, 50%, atau 0%; tidak menggunakan total Booking |
| Peserta membatalkan pada H-3 atau lebih dekat dengan unpaid remainingAmount | Tidak ada refund; unpaid remainder tidak ditagih; slot hangus; peserta lain tetap mengikuti kewajiban masing-masing |
| Race keputusan cancellation peserta vs callback Midtrans BALANCE | Keduanya lock Departure → Booking → PaymentObligation dan revalidate. Jika cancellation commit lebih dulu, collectibleBalance dihitung ulang, instruksi lama direvoke/supersede, callback nominal/stage lama tidak diakui sebagai BALANCE PaymentTransaction dan masuk PaymentException/reconciliation. Jika callback commit lebih dulu dengan nominal yang masih sah, transaksi dan immutable participant allocations commit atomik; keputusan cancellation berikutnya menghitung paid-share/refund ceiling dari ledger terbaru. Tidak ada double collection, stale-instruction acceptance, atau perubahan gross obligation |
| DEPOSIT_AND_BALANCE hanya menerima nominal server-side tepat 50%; client tidak boleh mengirim persentase/nominal DP | 50.00% diterima; 49.99%, 50.01%, 99.99%, 100%, dan NULL ditolak; FULL hanya valid dengan deposit_amount NULL |
| Dua refund approval bersamaan | Total komitmen tidak melebihi sumber dana |
| Adjustment batch memindahkan alokasi antar peserta | Batch append-only, satu Booking/transaksi/currency, minimal dua peserta, source reference/reason/actor sama, dan SUM(amount_delta)=0 |
| Adjustment memakai allocation dari Booking/peserta/transaksi/currency lain | FK komposit menolak tuple sumber yang tidak cocok; tidak ada row parsial |
| Adjustment membuat saldo net peserta negatif atau total allocation berubah | Ditolak; saldo setiap peserta nonnegatif dan total net allocation tetap sama dengan transaksi sumber |
| Adjustment mengurangi allocation di bawah source_amount Refund aktif | Ditolak bila net allocation menjadi lebih kecil daripada source commitment Refund REQUESTED/APPROVED/PROCESSING/PAID untuk peserta/transaksi yang sama |
| Adjustment bersamaan dengan Refund approval terhadap allocation yang sama | Kedua use case memakai lock order kanonis PaymentObligation → PaymentTransaction → allocation → Refund → Refund source → adjustment; satu transaksi menang, transaksi lain menghitung ulang reservation dan ditolak bila ceiling/backing tidak cukup |
| Adjustment di-replay atau key sama dipakai dengan payload berbeda | Key/payload sama idempoten; payload berbeda konflik; ledger adjustment lama tidak diubah atau dihapus |
| Admin membuat Refund dari pembatalan peserta | Satu Refund REQUESTED dibuat untuk BookingParticipant yang tepat; tidak ada endpoint/form refund publik; peserta lain tidak berubah |
| Request mengirim transaksi sumber yang tidak memiliki alokasi untuk peserta Refund | Ditolak; semua sumber wajib memiliki PaymentTransactionParticipantAllocation untuk peserta yang sama |
| Policy evaluation saat cancellation pada H-14+, H-13..H-7, atau H-6..H-0 | Eligible amount masing-masing 100%, 50%, atau 0% dari paid-share peserta; harga Booking bukan basis penghitungan; hanya hasil eligible > 0 yang dapat membuat Refund/source reservation |
| Refund 50% dibuat terhadap paid-share peserta pada H-13..H-7 | requested/eligible amount tepat 50% dari paid-share peserta, tidak melebihi refundable ceiling; ini partial paid-share yang ditentukan policy, bukan partial approval discretionary Admin |
| Refund memakai sumber DP dan BALANCE untuk peserta yang sama | Kedua transaksi dapat menjadi sumber; transaksi peserta lain atau Booking lain ditolak |
| Dua Refund/approval memakai source allocation peserta yang sama | source_amount kumulatif tidak melebihi sisa refundable share allocation; lock sumber mencegah over-commit |
| Refund approval menggunakan mata uang atau Booking/obligation yang tidak cocok | Ditolak oleh validasi komposit; tidak ada komitmen parsial |
| Dua approval Refund berjalan bersamaan pada obligation/source yang sama | Lock order kanonis dan ceiling atomik mencegah total komitmen melampaui pembayaran bersih dan paid-share peserta |
| Admin mencoba menyetujui nominal di bawah/di atas nominal eligible hasil policy atau ceiling | Ditolak; API tidak menerima approvedAmount; saat APPROVED approved_amount wajib sama persis dengan requested_amount hasil policy dan source reservation |
| Refund ditolak oleh Admin | Status REJECTED dan alasan/aktor tercatat; source reservation dilepas atomik; tidak ada payout attempt atau payout |
| Admin membuat payout attempt | intendedAmount harus sama persis dengan approved_amount; attempt baru memakai attempt_number unik dan external reference terikat |
| Upload bukti payout dilakukan untuk attempt tertentu | Upload intent REFUND_PROOF + RESTRICTED terikat pada attempt itu, one-time claim; tidak dapat dipakai oleh attempt/Refund lain |
| Payout attempt diselesaikan sukses dengan nominal berbeda atau tanpa payout reference/proof | Ditolak; amount harus sama dengan intendedAmount dan approved_amount, serta bukti dan payout reference wajib |
| Payout attempt gagal lalu Admin melakukan retry | Attempt gagal tetap tercatat dan bukan uang keluar; retry membuat attempt_number baru, tidak mengubah attempt lama; hanya setelah status FAILED |
| Provider timeout/hasil transfer tidak pasti | Attempt menjadi UNKNOWN; Refund tetap PROCESSING; retry baru ditolak sampai hasil eksternal dipastikan SUCCEEDED atau FAILED |
| Payout sukses dicatat atau completion sukses di-replay | Refund menjadi PAID hanya dengan satu payout tepat approved_amount; replay tidak membuat payout kedua |
| Actor membaca binary proof payout tanpa permission/scope/step-up/reason | Ditolak; pembacaan binary tercatat di AuditEvent dan metadata read tidak memberi binary access |
| Dua payout attempt berbeda untuk Refund yang sama menyelesaikan transfer sukses secara bersamaan atau payout sukses kedua diinsert | Hanya satu RefundPayout canonical dapat tercatat; UNIQUE (`refund_id`) menolak payout kedua; partial UNIQUE menahan satu attempt PENDING/UNKNOWN. Transfer tambahan yang terkonfirmasi ditutup sebagai EXTERNAL_DUPLICATE melalui RefundPayoutException VERIFIED, bukan dipalsukan sebagai FAILED/SUCCEEDED canonical |
| Refund berstatus REQUESTED dibatalkan/ditolak ketika ada operasi adjustment menunggu lock | Satu lock order menserialisasi perubahan; terminal REJECTED/CANCELLED melepas source reservation atomik dan adjustment menghitung ulang ceiling setelah lock diperoleh |
| Transfer eksternal tambahan terbukti sukses setelah RefundPayout canonical sudah tercatat | Satu RefundPayout tetap canonical; attempt terkait menjadi EXTERNAL_DUPLICATE dan RefundPayoutException VERIFIED mencatat amount/reference/time/proof; Refund tetap PAID; exceptional cash-out dihitung terpisah |
| Admin mencoba verifikasi payout exception tanpa proof REFUND_PROOF atau verifikasi bank/provider yang dapat dibuktikan | Ditolak; PENDING_REVIEW/REJECTED bukan cash-out dan tidak dapat dipilih sebagai reconciliation source |
| Duplicate provider/account/reference tuple, concurrent verification, atau replay payout exception | UNIQUE reference/attempt, row lock, Idempotency-Key, dan AuditEvent memastikan satu exception immutable; tidak ada double count atau RefundPayout kedua |
| Admin mencoba mengurangi/menaikkan nominal eligible saat approve | Request tidak menerima approvedAmount; APPROVED hanya menyimpan nilai hasil policy snapshot yang sama dengan requested_amount/source reservation; REJECTED melepas reservation atomik |
| Policy snapshot menghasilkan refund 0% pada H-1 sampai H-6 | Tidak dibuat Refund dengan nominal nol, payout attempt, atau source reservation; cancellation tetap tercatat dan hak refund = 0 |
| Policy boundary calculation pada H-14, H-13, H-7, H-6, H-1, dan H-0 | H-14=100%; H-13=50%; H-7=50%; H-6=0%; H-1=0%; H-0=0%; days_before_departure memakai selisih tanggal kalender lokal DATE(departure_at AT TIME ZONE policy_timezone) - DATE(cancellation_effective_at AT TIME ZONE policy_timezone), bukan pembagian elapsed hours/24; uji timestamp dekat tengah malam dan timezone yang berbeda; snapshot immutable terhadap perubahan policy/jadwal berikutnya |
| Refund calculation snapshot provenance/ownership dan nominal fractional-cent | Snapshot wajib mengikat policy version, Booking, peserta, Departure, departure/cancellation timestamp, timezone, calendar-days-before-departure, percentage, paid-share, eligible amount dan currency; eligible_amount harus sama dengan ROUND(paid_share_amount * refund_percentage / 100, 2) PostgreSQL NUMERIC; uji paid-share 0.01 × 50% = 0.01 dan 0.03 × 50% = 0.02; mismatch ownership, manual edit, policy version drift, atau eligible amount yang tidak cocok ditolak; 0% evaluation tidak membuat Refund/sumber/payout |
| Dua worker/call melepas allocation sama | Counter berkurang satu kali |
| Dua Booking berebut slot terakhir Departure tujuan | Hanya satu sukses; source allocation tidak hilang bila gagal |
| Dua worker claim Outbox row sama | Satu lease aktif; redelivery aman |
| Create Legal Hold dan worker due berlomba untuk RetentionSubject sama | Keduanya mengunci subject dengan urutan konsisten; jika hold commit dahulu, DB deletion no-op; jika destructive DB commit dahulu, hold menghentikan propagation eksternal tersisa |
| Close Legal Hold dan worker due berlomba | Close dan worker diserialisasi oleh RetentionSubject; worker melihat OPEN atau CLOSED secara konsisten; tidak ada deletion setelah hold menang |
| Hold dibuat setelah DB mutation + Outbox commit tetapi sebelum object/index/cache target diproses | Consumer recheck hold dan menahan target tersisa; assignment ON_HOLD, tidak COMPLETED |
| Satu LegalHoldCase menautkan beberapa RetentionSubject sementara case lain/worker berjalan | Semua subject dikunci UUID menaik sebelum link write; tidak deadlock akibat urutan berbeda; batch atomic |
| External target sukses lalu consumer crash sebelum ack; hold dibuat sebelum retry | Retry idempoten tidak mengulang efek; target sukses tetap tercatat; hold menghentikan target yang belum sukses |

| Dua request memakai TOTP counter sama | Hanya satu diterima |
| Dua request memakai recovery code sama | Hanya satu mengonsumsi code |
| Dua reconciliation memperebutkan ceiling sumber | Ceiling tidak terlampaui |
| IDEMPOTENCY | Dua request same key/same payload bersamaan | Satu business effect; response konsisten |

### 5.1 Acceptance Booking, PRE_TRIP, dan roster Departure

Bagian ini memuat skenario penerimaan terperinci per workstream. Suite tersebut melengkapi pengujian konkurensi §5 dan tidak menyatakan test executable telah dijalankan.

### Skenario penerimaan checkout publik

Kelulusan migration/persistence migrasi penghapusan upload KTP–migrasi satu payout sukses per Refund tidak menggantikan acceptance runtime checkout. Sebelum rilis runtime Booking, jalankan pengujian PostgreSQL/API/keamanan berikut. Pengujian ini tidak mencakup upload KTP atau bukti pembayaran pelanggan; pengujian Media Runtime dan proof finansial berada pada suite isolasi tujuan media/Payment terpisah.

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
### Batas Operasional PRE_TRIP

Skenario lama -..019 tidak lagi berlaku. V1 tidak memiliki DeparturePreparation, CRUD checklist PRE_TRIP, readiness state, evidence center, atau gerbang readiness wajib.

| Skenario | Lapisan | Hasil yang diharapkan |
|---|---|---|
| API + integrasi | TripExecution dapat dimulai tanpa record Preparation/READY PRE_TRIP |
| API/keamanan | Tidak tersedia route untuk membuat, membaca, memperbarui, menyatakan ready, atau membuka kembali Preparation |
| API + PostgreSQL | ChecklistRecord eksekusi hanya digunakan untuk ON_TRIP/POST_TRIP; panduan perlengkapan PRE_TRIP tetap menjadi konten editorial CMS |
| Keamanan/API | Jika diaktifkan oleh policy instalasi, Restricted Evidence menggunakan storage dan permission terpisah; checkout NUN V1 tidak mengunggah KTP/evidence identitas dan evidence tidak dapat diakses melalui CMS Media |

### Roster kru Departure sederhana

Skenario lama -..023 untuk lifecycle planned/actual, penegakan overlap/buffer, katalog role, dan handoff atomik tidak lagi berlaku.

| Skenario | Lapisan | Hasil yang diharapkan |
|---|---|---|
| API + otorisasi | Admin hanya dapat membaca roster pada tenant/Departure yang berada dalam cakupan izinnya |
| API + PostgreSQL | CrewProfile aktif dan role label yang tidak kosong menghasilkan satu entri roster Departure |
| API + audit | Perubahan/penghapusan oleh aktor berizin tersimpan dan tercatat dalam audit administratif; tidak ada state machine lifecycle assignment |
| API + PostgreSQL | CrewProfile nonaktif tidak dapat ditambahkan ke roster |
| API/keamanan | Response roster tidak pernah mengekspos phone_private; akses kontak privat memerlukan otorisasi dan audit terpisah |
| API + PostgreSQL | Departure History menyimpan snapshot display name/role label; roster kosong/belum dikonfirmasi tidak menghalangi TripExecution dan tidak ada handoff otomatis |
| API + PostgreSQL | Update tanpa `expectedVersion` ditolak; versi stale menghasilkan konflik tanpa menimpa perubahan terbaru; versi sukses bertambah tepat satu |
| API + PostgreSQL | Replay Idempotency-Key/payload sama untuk POST/PUT/DELETE tidak menggandakan efek atau AuditEvent; key sama dengan payload berbeda menghasilkan conflict; update tetap memeriksa `expectedVersion` |
| API/keamanan | NUN V1 memakai database terisolasi per instalasi; permission bersifat installation-scoped, tanpa per-user Departure ACL. Semua read/mutation wajib mengikat `departureId` secara eksplisit; update/delete juga mengikat `entryId` pada Departure yang sama. Unknown Departure atau entry lintas-Departure ditolak. |
| PostgreSQL concurrency | Normalisasi `lower(btrim(roleLabel))` mencegah entri aktif duplikat; penambahan/pergantian profil mengunci dan memvalidasi CrewProfile ACTIVE sehingga race deactivation tidak menghasilkan assignment invalid |
| API + PostgreSQL concurrency | Deaktivasi CrewProfile ditolak dengan `CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES` selama masih ada roster aktif; setelah Admin menghapus seluruh entri, deactivation dapat commit; race add/change roster vs deactivate diserialisasi oleh lock CrewProfile dan tidak meninggalkan referensi aktif ke profil nonaktif |

### CrewProfile administrative lifecycle skenario penerimaan

| Area | Acceptance criteria |
|---|---|---|
| API + PostgreSQL | Create/update/deactivate require installation-scoped `crew.manage` and `Idempotency-Key`; update additionally requires `expectedVersion`; exact replay returns first result without duplicate AuditEvent; same key/different payload conflicts; stale version conflicts without overwriting latest profile; unknown profile IDs are denied |
| API/keamanan | `GET /admin/crew` and roster responses mask/omit `phonePrivate`; only `GET /admin/crew/{crewProfileId}/private-contact` with installation-scoped `crew.pii.read`, exact `departureId`, reason, and active `DepartureCrewRosterEntry` for that Departure may return private phone; access writes AuditEvent; deny missing permission/reason, inactive/no roster link, or mismatched Departure |

## 6. Rangkaian pengujian autentikasi dan otorisasi

### 6.1 Login, MFA challenge, recovery, logout, dan current-user acceptance

#### Login
- **Skenario:** active credentials:** User ACTIVE dengan kredensial valid memperoleh session server-side dan cookie HttpOnly; token tidak berada pada response body, URL, atau log.
- **Skenario:** invalid credentials:** password salah atau akun tidak ditemukan menghasilkan response generik yang tidak mengungkap keberadaan akun; tidak ada session baru.
- **Skenario:** inactive account:** INVITED, SUSPENDED, DISABLED, atau status tidak dikenal tidak memperoleh full session; tidak ada jalur yang melewati invitation atau lifecycle.
- **Skenario:** MFA challenge boundary:** bila policy mewajibkan MFA, login hanya membuat session MFA_PENDING; tidak ada effective Admin permission atau data Admin sampai challenge berhasil.
- **Skenario:** session and audit atomicity:** session creation dan AuditEvent mengikuti transaction boundary; kegagalan audit tidak meninggalkan session autentikasi yang tidak tercatat.
- **Skenario:** durable abuse control:** percobaan login lintas instance berbagi rate-limit bucket account/IP yang sama; limit dan outage mengikuti fail-closed policy tanpa account enumeration.

#### MFA login challenge
- **Skenario:** valid TOTP promotion:** matched TOTP pada credential aktif mempromosikan session MFA_PENDING yang sama menjadi full session; tidak membuat session kedua.
- **Skenario:** challenge-only access:** MFA_PENDING hanya dapat memanggil endpoint TOTP/recovery challenge yang diizinkan; Admin API biasa ditolak.
- **Skenario:** invalid TOTP:** kode invalid atau credential tidak verified/revoked ditolak tanpa promosi session.
- **Skenario:** expired challenge:** challenge melewati TTL ditolak dan tidak dapat dipromosikan walaupun TOTP valid.
- **Skenario:** inactive user recheck:** User yang menjadi SUSPENDED/DISABLED setelah password login tidak dapat menyelesaikan challenge.
- **Skenario:** counter replay:** matched counter yang sudah dikonsumsi atau lebih lama dari counter tersimpan ditolak.
- **Skenario:** atomic promotion and audit:** konsumsi counter, promosi auth level/session, cookie rotation, dan AuditEvent atomik; audit/transaction failure tidak menghasilkan promosi parsial.
- **Skenario:** concurrent challenge:** dua koneksi PostgreSQL independen yang memakai credential/counter sama menghasilkan paling banyak satu promosi sukses.

#### MFA recovery login
- **Skenario:** valid single-use code:** recovery code unused milik User yang benar mempromosikan MFA_PENDING session dan dikonsumsi atomik.
- **Skenario:** reused code:** code yang telah dikonsumsi/revoked atau tidak dikenal ditolak; tidak mempromosikan session.
- **Skenario:** ownership isolation:** recovery code User A tidak dapat menyelesaikan challenge User B, termasuk bila kedua request berlangsung bersamaan.
- **Skenario:** session and account state:** expired/revoked MFA_PENDING session atau User non-ACTIVE tidak dapat menggunakan recovery code.
- **Skenario:** atomic consume/promotion:** konsumsi code, promosi session, cookie rotation, dan AuditEvent berada pada satu transaction boundary.
- **Skenario:** concurrent single use:** dua koneksi independen yang memakai recovery code sama menghasilkan tepat satu sukses dan satu penolakan; final DB state memiliki satu consumption.

#### Logout dan current-user
- **Skenario:** valid logout:** logout mencabut session aktif dan menghapus cookie; token/session lama ditolak pada request berikutnya.
- **Skenario:** optional/invalid session:** logout tanpa session atau dengan cookie invalid tetap mengembalikan hasil aman dan clear-cookie; tidak membuat session atau mengungkap status session lain.
- **Skenario:** idempotent logout and audit:** replay logout tidak menghidupkan session atau menggandakan state transition; audit mengikuti outcome contract dan tidak memuat token.
- **Skenario:** full-session profile:** session aktif mengembalikan profil minimum dan effective permission codes terkini; tidak mengembalikan password/hash, session token, MFA secret, recovery code, atau PII yang tidak diperlukan.
- **Skenario:** unauthenticated session:** anonymous, expired, revoked, atau User non-ACTIVE menerima 401 tanpa user/permission data.
- **Skenario:** MFA_PENDING response:** challenge session tidak memperoleh Admin profile/permission yang dapat dipakai untuk mengakses modul terlindungi.
- **Skenario:** authorization freshness:** perubahan status User atau revoke permission tercermin pada request berikutnya; cache stale tidak mempertahankan hak akses.

#### MFA enrollment dan step-up lifecycle
- **Skenario:** enrollment ownership:** enrollment hanya dapat dimulai oleh User ACTIVE pada full session miliknya sendiri; target User ID tidak diterima.
- **Skenario:** pending credential:** enrollment awal membuat credential belum verified; credential pending tidak dapat dipakai untuk login challenge atau step-up.
- **Skenario:** one-time secret disclosure:** TOTP secret/otpauth URI hanya ditampilkan pada response enrollment yang sah satu kali dan tidak masuk DB plaintext, log, AuditEvent, Outbox, atau telemetry.
- **Skenario:** invalid enrollment code:** kode verifikasi invalid/expired tidak mengaktifkan credential dan tidak mengonsumsi state yang tidak terkait.
- **Skenario:** verified enrollment:** kode valid mengaktifkan credential dan menyimpan encrypted secret; status verified dan AuditEvent commit atomik.
- **Skenario:** enrollment counter consumption:** matched counter pada enrollment confirmation langsung dikonsumsi sehingga kode yang sama tidak dapat dipakai ulang untuk login atau step-up.
- **Skenario:** credential uniqueness:** enrollment tidak membuat dua credential aktif tanpa replacement policy yang eksplisit; duplicate/concurrent enrollment ditolak secara konsisten.
- **Skenario:** transaction rollback:** kegagalan penyimpanan credential, counter, atau AuditEvent tidak meninggalkan credential aktif/verified parsial.
- **Skenario:** same-session step-up:** step-up hanya memperbarui freshness pada full session saat ini; bukti MFA dari session lain atau recovery-code login tidak memenuhi guard.
- **Skenario:** freshness expiry:** operasi yang memerlukan step-up menolak freshness yang missing, expired, revoked, atau melampaui batas server-side.
- **Skenario:** step-up anti-replay:** matched TOTP counter hanya dapat dikonsumsi sekali lintas enrollment/login/step-up; counter lama tidak diterima.
- **Skenario:** durable rate limit:** enrollment, verify, recovery, dan step-up mengikuti durable account/session/IP limits lintas instance; DB outage tidak membuat endpoint unlimited.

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
- Session revocation setelah suspend/disable/password change; MFA credential replacement hanya boleh mencabut seluruh session melalui Admin-assisted recovery yang kelak disetujui policy gate , bukan melalui self-service recovery-code rotation.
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
- isolasi tujuan media membedakan MediaAsset association/reference paths dari purpose-association triggers, lifecycle/immutability/visibility guards, financial-claim guards, dan deferred integrity/claimed-source constraints. Team Directory memiliki purpose-association guard tersendiri; typed `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS adalah financial-claim binding, bukan purpose-association trigger baru. Pembacaan binary bukti payment/refund/exception/expense memerlukan permission dan resource scope masing-masing.
- Target MediaAssetUploadIntent harus cocok dengan Booking/RefundPayoutAttempt/PaymentExceptionReturnPayoutAttempt/Expense; `REFUND_PROOF` untuk PaymentExceptionReturnPayoutAttempt hanya dapat di-claim pada payout attempt yang dimiliki exception yang sama dan difinalisasi sebagai RETURN_FUNDS; intent keuangan tidak dapat di-claim dua kali atau dipasang ke resource lain; intent CMS/Catalog tetap dibatasi pada purpose masing-masing.
- Migration melakukan backfill satu intent CLAIMED per sumber keuangan legacy; asset CMS/Catalog legacy boleh tetap tanpa intent; reuse keuangan dalam purpose yang sama dipisah per record sumber.
- Expiry otorisasi upload memblokir upload terlambat; setelah object diverifikasi UPLOADED, expiry otorisasi saja tidak memblokir claim; cleanup menunggu RetentionAssignment `MEDIA_ASSET`/`DELETE` yang disetujui mencapai `retained_until` dan memastikan tidak ada asosiasi/Legal Hold.
**Batas scope V1 untuk :** acceptance MediaAsset orphan cleanup dan MediaAsset-only retention assignment mengikuti [Operasional Runtime](../runtime/RuntimeOperations.md). Finance archive reservation/copy, archive-backed proof read, source-map, atau original-object deletion adalah target masa depan, bukan release gate NUN V1 dan bukan alasan membangun Finance archive worker. Jalur Finance proof tetap live/private dan no-action sampai retention/archive target memiliki policy, schema, approval, serta acceptance yang sah. Default poll/batch/lease/retry MediaScan/Variant/Cleanup/Cache worker adalah konfigurasi spesifik Media Runtime pada [Operasional Runtime](../runtime/RuntimeOperations.md) Provisioning; jangan menerapkan default generic Outbox retry 12 attempts ke worker media yang memiliki batas retry 8 attempts.
- **Skenario:** state/schema parity:** cleanup hanya menerima EXPIRED/REVOKED intent; reservation atomik mengubahnya menjadi DELETING dengan delete_reserved_at; retry mempertahankan DELETING; konfirmasi exact-version absence mengubahnya menjadi DELETED dengan deleted_at dan MediaAsset.storage_deleted_at; state/timestamp CHECK dan transition trigger menolak kombinasi tidak valid.
- **Skenario:** unified lock order:** concurrent upload completion, Expense/Refund claim, CMS/Catalog association, orphan cleanup, Finance archive reservation, and Legal Hold create/release use the documented lock orders; assert no reverse-order deadlock, no writer can bypass MediaAsset FOR UPDATE, and every committed pre-reservation association appears in the snapshot.
- **Skenario:** irreversible reservation/retry:** once MediaAsset.storage_delete_reserved_at and Outbox reservation commit, reject cancellation/claim/association; ambiguous provider response retains intent DELETING and both reservation markers; retry targets the same pinned object version; only confirmed exact-version absence may set DELETED/storage_deleted_at; restore cannot clear either marker.
- **Skenario:** Legal Hold delete-start boundary:** a hold committed before storage_delete_started_at prevents destructive I/O; a hold created during archive copy is detected after copy and preserves both copies; final hold check and delete-start marker serialize with hold creation; a later hold preserves verified archive and prevents any subsequent destructive target; missing/ambiguous legacy hold mapping is quarantine/no-action.
- **Skenario:** claim/association/hold race:** claim atau CMS/Catalog association yang commit lebih dahulu membuat cleanup reservation gagal; reservation DELETING untuk orphan cleanup yang commit lebih dahulu menolak claim/association/read/delivery; Finance archive reservation tetap mengizinkan source-scoped proof read dari exact pinned live object sampai storage_delete_started_at, lalu hanya dari VERIFIED archive; CLAIMED Finance evidence tidak pernah masuk orphan cleanup; Legal Hold aktif atau tidak dapat diverifikasi membuat cleanup no-action/quarantine.
- Reuse asset lintas purpose ditolak; migration preflight menandai asset ambigu/tidak terasosiasi dan split-copy mempertahankan checksum serta idempotency.
- Slug collision/redirect diuji.
- Package A/B/C maximum 3; code unique per product; inactive package tidak dapat dipesan.
- Inclusion vs add-on arithmetic benar dan snapshot tidak berubah setelah master edit.
- Meeting Point dan itinerary compatibility eksplisit; tidak ada implicit wildcard.

### Itinerary Katalog
- **Skenario:** create variant scope:** create hanya berhasil bila TravelProduct ada dan PricePackage dimiliki product yang sama; `duration_days > 0`; relasi composite product/package tetap konsisten. Package milik product lain ditolak tanpa row parsial.
- **Skenario:** day/item integrity:** setiap day memiliki `day_number > 0` dan unik dalam variant; setiap item memiliki `sort_order >= 0` dan tetap berada di day/variant pemiliknya. Duplicate day number, nilai invalid, atau foreign child ID ditolak dan transaksi tidak meninggalkan tree parsial.
- **Skenario:** optimistic update:** PUT memerlukan `expectedUpdatedAt`; update dengan versi terkini berhasil, sedangkan versi stale menghasilkan conflict deterministik. Penggantian tree days/items bersifat atomik dan tidak menimpa perubahan concurrent; stale expectedUpdatedAt returns HTTP 409 `REVISION_CONFLICT`.
- **Skenario:** read/manage authorization:** `catalog.itinerary.read` hanya dapat membaca variant dalam product/package scope; permission read tidak memberi hak create/update/deactivate. Actor di luar product scope menerima deny tanpa membocorkan resource.
- **Skenario:** Meeting Point compatibility:** mapping Departure Open Trip hanya menerima Meeting Point yang diizinkan PricePackage dan itinerary variant yang cocok dengan TravelProduct serta PricePackage Departure. Ketidakcocokan ditolak dengan domain error yang sesuai; tidak ada implicit wildcard; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`; incompatible variant returns HTTP 422 `ITINERARY_INCOMPATIBLE`.
- **Skenario:** configuration versus booking gate:** `itinerary_variant_id` boleh NULL selama konfigurasi Departure Meeting Point, tetapi Booking tidak dapat dibuat dari mapping yang belum memiliki itinerary variant wajib. Setelah variant valid dipilih, mapping dapat dipakai sesuai scope product/package.
- **Skenario:** deactivation and historical references:** deactivate menandai variant tidak aktif dan tidak menghapus variant/day/item atau referensi historis. Variant nonaktif tidak dapat dipilih untuk konfigurasi/Booking baru; Booking dan Departure History lama tetap mempertahankan snapshot yang telah disimpan.
- **Skenario:** snapshot isolation:** Open Trip Booking membekukan itinerary dari Departure + Meeting Point yang dipilih; edit/deactivate master variant setelah commit tidak mengubah snapshot Booking. Itinerary khusus Private Trip tetap berasal dari immutable Offer snapshot dan tidak dipaksa menjadi ItineraryVariant katalog publik.

- Price calculation decimal/currency dan tamper resistance.
- Template registry rejects unknown template/field/schema versions; templateVersion remains compatible with published revisions.
- Page draft optimistic concurrency and partial unique one-draft invariant are enforced.
- Publikasi memvalidasi revision yang diharapkan, asosiasi media CLEAN/PUBLIC, dan pointer owner; pada publikasi bersamaan hanya satu request yang boleh berhasil.
- Audit/outbox failure rolls back publication; consumer failure retries without reverting committed publication.
- Navigation/FAQ source edits do not alter public output until SiteConfiguration snapshot publish.
- Media upload uses private quarantine, server-side object verification, authenticated scan; client cannot set CLEAN.
- Gallery source records do not expose standalone public endpoint; only published revision associations render.
- CMS static Page and Catalog TravelProduct ownership are tested; CMS cannot write Catalog-owned tables.

### Katalog Publik
- **Skenario:** destination list publication filter:** `GET /public/destinations` hanya mengembalikan destination yang dipublikasikan; draft/inactive/unpublished tidak bocor.
- **Skenario:** destination detail relation isolation:** `GET /public/destinations/{slug}` hanya mengembalikan related products yang juga published; draft relation dan internal editing fields tidak ikut.
- **Skenario:** product card publication:** `GET /public/travel-products` hanya menampilkan product dengan published revision dan package yang dapat dipesan; participation type dan experience label berasal dari data publik yang tervalidasi.
- **Skenario:** safe starting price:** harga mulai hanya ditampilkan bila dapat dihitung dari package/policy yang valid dan terpublikasi; tidak ada seed price, angka contoh, atau nilai nol palsu ketika harga belum dikonfigurasi.
- **Skenario:** published snapshot source:** `GET /public/travel-products/{slug}` membaca complete published revision snapshot; tidak melakukan join ke mutable editing records untuk response. Edit draft tidak mengubah output sampai publish berhasil.
- **Skenario:** catalog media delivery:** media publik harus CATALOG_CONTENT + CLEAN + PUBLIC + terasosiasi pada TravelProductRevision published dengan usageRole valid; CMS_CONTENT, private, pending-scan, rejected, detached, atau stale-revision asset tidak pernah dideliver.
- **Skenario:** package/itinerary compatibility:** detail publik menyajikan package/inclusion/itinerary dari published product snapshot, bukan membaca ulang status master mutable. Booking baru tetap hanya dapat memilih package/itinerary aktif dan kompatibel dengan Departure/Meeting Point; perubahan/deaktivasi master tidak menulis ulang snapshot publik atau Booking historis sebelum revision baru dipublikasikan.
- **Skenario:** public data minimization:** response publik tidak memuat draft metadata, internal IDs yang tidak perlu, storage key, private URL, payment/refund/expense evidence, participant PII, atau data Admin.
### Kalkulasi Harga
- **Skenario:** package slot uniqueness:** satu TravelProduct hanya dapat memiliki maksimum tiga slot package berkode A/B/C; code unik per product. Percobaan slot keempat atau duplikasi code ditolak secara deterministik; fourth/duplicate package slot returns HTTP 409 `PACKAGE_SLOT_LIMIT`.
- **Skenario:** package bookability:** package yang belum dipublikasikan, inactive, atau berada di luar masa berlaku tidak ditampilkan sebagai pilihan publik dan ditolak saat Booking; label A/B/C tidak menyiratkan urutan harga atau tier; inactive/unpublished/out-of-validity package returns HTTP 422 `PACKAGE_NOT_BOOKABLE`.
- **Skenario:** participant bounds:** jumlah peserta harus memenuhi `minParticipants` dan `maxParticipants` package; nilai di luar batas ditolak sebelum kapasitas/payment dibuat.
- **Skenario:** inclusion versus add-on:** PackageInclusion adalah bagian dari harga paket dan dibekukan pada Booking snapshot; tidak diperlakukan sebagai AddOn berbayar atau dihitung dua kali. Perubahan inclusion master tidak mengubah Booking lama.
- **Skenario:** Meeting Point eligibility:** Meeting Point hanya valid untuk package bila ada row PackageMeetingPointPrice yang cocok; ketiadaan row menolak pilihan walaupun MeetingPoint master aktif; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`.
- **Skenario:** full-price override and currency:** `fullPriceOverride` menggantikan harga penuh package, bukan menjadi surcharge; NULL memakai `price_packages.base_amount`. Currency row harus sama dengan currency package; mismatch ditolak; currency mismatch returns HTTP 422 `CURRENCY_MISMATCH`.
- **Skenario:** Departure Meeting Point adjustment:** default `price_adjustment` adalah nol. Nilai non-zero tidak boleh ditafsirkan otomatis sebagai per-peserta atau per-Booking; quote harus gagal dengan `PRICE_CONFIGURATION_INCOMPLETE` sampai basis penerapan eksplisit tersedia dalam konfigurasi/policy; unconfigured non-zero adjustment basis returns HTTP 422 `PRICE_CONFIGURATION_INCOMPLETE`.
- **Skenario:** AddOn ownership and scope:** AddOn hanya dapat dipetakan ke TravelProduct yang sah sebagai layanan pelengkap perjalanan; mapping lintas product/currency ditolak. Tidak ada alur merchandise, rental alat, atau AddOn mandiri; cross-product/currency mismatch returns HTTP 422 `CURRENCY_MISMATCH`.
- **Skenario:** AddOn availability and quantity:** AddOn inactive/unavailable tidak dapat dipesan; quantity harus memenuhi min/max dan price override tidak boleh negatif atau berbeda currency dari sumber yang berlaku.
- **Skenario:** authoritative calculation:** backend menghitung ulang total dari package, participant count, Meeting Point, dan AddOn yang valid; nominal/total dari browser tidak dipercaya. Decimal precision dan currency konsisten, tanpa floating-point arithmetic.
- **Skenario:** stale catalog revalidation:** quote awal bukan reservasi; checkout mengulang validasi status/publikasi, periode, package, Meeting Point, AddOn, participant bounds, dan harga dari sumber server yang konsisten. Master yang sudah tidak bookable ditolak sebelum commit.
- **Skenario:** commercial snapshot isolation:** Booking membekukan package, inclusion, harga/override, Meeting Point, AddOn, dan itinerary yang dipilih. Edit/deactivate master setelah commit tidak mengubah snapshot Booking atau nominal historis.

### Jadwal Keberangkatan
- **Skenario:** create source and package boundary:** Departure Open Trip standar harus memiliki TravelProduct dan PricePackage yang cocok; Departure Private Trip khusus hanya dibuat dari konversi PrivateTripOffer yang diterima, bukan endpoint create Departure generik. Product/package mismatch ditolak.
- **Skenario:** schedule and capacity constraints:** `endsAt > startsAt`, `bookingOpensAt < bookingClosesAt <= startsAt`, capacity unit/total valid, dan initial allocated counter tidak melebihi capacity. Request invalid ditolak tanpa Departure parsial.
- **Skenario:** publish eligibility:** hanya Departure DRAFT yang dapat dipublikasikan sesuai transition allowlist dan validasi product/package, jadwal, serta capacity. Jangan mengasumsikan publish mewajibkan itinerary mapping; `itinerary_variant_id` boleh NULL selama konfigurasi dan menjadi gate sebelum Booking.
- **Skenario:** lifecycle ownership:** transisi Departure mengikuti DRAFT → PUBLISHED/CANCELLED dan PUBLISHED → CANCELLED/ABORTED/COMPLETED sesuai precondition. CANCELLED/ABORTED/COMPLETED terminal; IN_PROGRESS adalah status TripExecution, bukan Departure. ABORTED/COMPLETED hanya melalui lifecycle TripExecution.
- **Skenario:** optimistic schedule update:** PUT update mensyaratkan `expectedUpdatedAt`; stale version menghasilkan conflict dan tidak menimpa perubahan terbaru. Perubahan schedule/status yang tidak diizinkan ditolak; stale expectedUpdatedAt returns HTTP 409 `REVISION_CONFLICT`.
- **Skenario:** capacity reduction guard:** update capacity tidak boleh menurunkan `capacity_total` di bawah active allocation; penolakan tidak mengubah counter atau ledger. Capacity counter dan allocation tetap satu sumber transaksi.
- **Skenario:** Meeting Point source boundary:** mapping Meeting Point hanya untuk Departure Open Trip dan harus cocok dengan product/package. Departure Private Trip menggunakan Meeting Point snapshot dari accepted Offer dan tidak membuat mapping package publik.
- **Skenario:** mapping integrity and booking gate:** setiap Departure/Meeting Point hanya memiliki satu mapping; Meeting Point harus eligible untuk package, currency harus cocok, dan itinerary variant harus cocok product/package. Variant boleh NULL saat konfigurasi tetapi Booking ditolak sampai mapping memenuhi requirement. Default `priceAdjustment` nol; non-zero tidak ditafsirkan tanpa basis policy eksplisit; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`; incompatible itinerary returns HTTP 422 `ITINERARY_INCOMPATIBLE`; currency mismatch returns HTTP 422 `CURRENCY_MISMATCH`.
- **Skenario:** public availability isolation:** public departure list/detail hanya mengembalikan opsi aman untuk Departure PUBLISHED dalam booking window dan tidak membocorkan Booking, participant PII, allocation internals, atau Admin fields. Availability/capacity yang ditampilkan bersifat indikatif.
- **Skenario:** booking-time revalidation:** Booking mengulang validasi status, booking window, package, Meeting Point, itinerary, dan kapasitas dalam transaksi yang mengunci Departure. Availability yang stale tidak boleh menyebabkan oversell; counter dan allocation ledger commit/rollback bersama. Hubungkan dengan  race tests; closed/out-of-window Departure returns HTTP 409 `DEPARTURE_NOT_BOOKABLE`; lost capacity returns HTTP 409 `CAPACITY_UNAVAILABLE`.

### 8.1 Acceptance CMS, Team Directory, Catalog, dan Media

Seluruh ID pada bagian ini adalah acceptance specification untuk mengisi traceability lintas API, Authorization, CMS runtime, Catalog, isolasi tujuan media, dan frontend. Skenario bukan bukti bahwa executable test/runtime sudah tersedia atau telah dijalankan. Semua operasi media harus tetap mematuhi MediaAsset deletion gate dan Outbox lifecycle yang didefinisikan pada spesifikasi transaksi.

### Template CMS
- **Skenario:** Unknown template key is rejected before Page or revision persistence.:** Unknown template key is rejected before Page or revision persistence; returns HTTP 422 `INVALID_TEMPLATE`.
- **Skenario:** Unknown content field, component, section, or unsupported repeatable item is rejected:** Unknown content field, component, section, or unsupported repeatable item is rejected; Admin cannot define arbitrary layout; returns HTTP 422 `INVALID_CONTENT_SCHEMA`.
- **Skenario:** Unsupported schemaVersion/templateVersion is rejected or routed through an explicit version migration:** Unsupported schemaVersion/templateVersion is rejected or routed through an explicit version migration; no silent reinterpretation; returns HTTP 422 `INVALID_CONTENT_SCHEMA`.

### Revisi CMS
- **Skenario:** Draft update with stale expectedRevisionId returns conflict and does not move owner pointers.:** Draft update with stale expectedRevisionId returns conflict and does not move owner pointers; returns HTTP 409 `REVISION_CONFLICT`.
- **Skenario:** Concurrent draft saves against the same expected revision yield one winner:** Concurrent draft saves against the same expected revision yield one winner; losing write leaves no orphan/current pointer corruption; losing write returns HTTP 409 `REVISION_CONFLICT`; same Idempotency-Key with changed canonical payload returns HTTP 409 `IDEMPOTENCY_CONFLICT`.
- **Skenario:** Editing after publication creates a new immutable DRAFT while the published snapshot and public response remain unchanged.:** Editing after publication creates a new immutable DRAFT while the published snapshot and public response remain unchanged.

### Publikasi CMS
- **Skenario:** Publishing a revision ID that is not the current eligible draft (or valid reactivation pointer) is rejected.:** Publishing a revision ID that is not the current eligible draft (or valid reactivation pointer) is rejected.
- **Skenario:** Page/SiteConfiguration publication rejects wrong-purpose, non-CLEAN, non-PUBLIC, revoked-latch, deletion-reserved, or non-owner media and rolls back all pointer changes.:** Page/SiteConfiguration publication rejects wrong-purpose, non-CLEAN, non-PUBLIC, revoked-latch, deletion-reserved, or non-owner media and rolls back all pointer changes; non-publishable media returns HTTP 422 `MEDIA_NOT_PUBLISHABLE`.
- **Skenario:** Concurrent publish of the same owner/revision state yields one published pointer transition:** Concurrent publish of the same owner/revision state yields one published pointer transition; stale contender conflicts.
- **Skenario:** AuditEvent or publication Outbox insert failure rolls back owner/revision pointer changes atomically.:** AuditEvent or publication Outbox insert failure rolls back owner/revision pointer changes atomically.
- **Skenario:** Unpublish stops public exposure while retaining published revision and history:** public GET membaca published pointer/state terkini dari PostgreSQL dan langsung menolak unpublish; local mode memakai `no-store`, sedangkan provider cache invalidation hanya berlaku bila external cache diaktifkan.
- **Skenario:** Publication commits even if optional provider cache consumer fails:** publication tetap commit; provider-mode Outbox retry memperbaiki external cache tanpa republish/duplicate side effect. Local no-store/live-DB delivery tidak bergantung pada cache consumer.
- **Skenario:** Public CMS response DTO allowlist:** Public Site/Page/Team list/detail return only documented published projection fields and safe PublicMediaRef; no draft/private contact/PII, MediaAsset ID, storage key, object version, provider object ID, archive locator, or raw bucket URL leaks.

### Konfigurasi Situs
- **Skenario:** Editing Navigation/FAQ source records alone does not change GET /public/site before SiteConfiguration publication.:** Editing Navigation/FAQ source records alone does not change GET /public/site before SiteConfiguration publication.
- **Skenario:** Publishing SiteConfiguration switches header, footer, navigation, FAQ, SEO, and public contact/social fields as one immutable snapshot.:** Publishing SiteConfiguration switches header, footer, navigation, FAQ, SEO, and public contact/social fields as one immutable snapshot.
- **Skenario:** Unpublishing SiteConfiguration stops public site snapshot delivery and invalidates caches without deleting history.:** Unpublishing SiteConfiguration stops public site snapshot delivery and invalidates caches without deleting history.
- **Skenario:** WhatsApp contact accepts normalized E.164 only:** WhatsApp contact accepts normalized E.164 only; invalid, blank, or malformed values are rejected or represented as absent according to field contract.
- **Skenario:** Public email is normalized/validated:** Public email is normalized/validated; Instagram and TikTok links require HTTPS and their official host allowlists; javascript/non-HTTPS/arbitrary hosts are rejected.
- **Skenario:** Draft SiteConfiguration, draft contacts, and source FAQ/navigation rows never leak through public API or CDN cache.:** Draft SiteConfiguration, draft contacts, and source FAQ/navigation rows never leak through public API or CDN cache.

### Navigasi CMS
- **Skenario:** Navigation parent must belong to the same menu:** Navigation parent must belong to the same menu; cross-menu parent, self-parent, cycle, duplicate invalid ordering, or invalid target is rejected atomically.

### SEO CMS
- **Skenario:** Slug rename creates one atomic redirect from old slug to new slug:** Slug rename creates one atomic redirect from old slug to new slug; collision, self-loop, and redirect cycle are rejected; stale expected revision conflicts.

### Media CMS
- **Skenario:** Upload intent server-assigns CMS_CONTENT and PRIVATE quarantine:** Upload intent server-assigns CMS_CONTENT and PRIVATE quarantine; client-supplied purpose/visibility is ignored or rejected.
- **Skenario:** Completion verifies exact object, MIME, size, checksum, and pinned version:** Completion verifies exact object, MIME, size, checksum, and pinned version; completion cannot claim CLEAN and remains PENDING_SCAN until authenticated scanner decision.
- **Skenario:** Unauthenticated, wrong-workload, replayed, or cross-installation scanner callback cannot alter scan state.:** Unauthenticated, wrong-workload, replayed, or cross-installation scanner callback cannot alter scan state.
- **Skenario:** PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or CLEAN + PUBLIC with no published revision association never produces public delivery.:** PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or CLEAN + PUBLIC with no published revision association never produces public delivery.
- **Skenario:** CMS list/read/attach rejects Catalog, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, Restricted Evidence, and unclassified assets without metadata leakage.:** CMS list/read/attach rejects Catalog, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, Restricted Evidence, and unclassified assets without metadata leakage.
- **Skenario:** Historical revision media association cannot be mutated/detached in place:** Historical revision media association cannot be mutated/detached in place; replacing draft media creates a new revision and retains historical references.
- **Skenario:** CMS attach/publish/make-public/public delivery rechecks asset purpose, owner/revision association, scan/visibility/latch and all deletion reservation/start/tombstone fields under MediaAsset lock.:** CMS attach/publish/make-public/public delivery rechecks asset purpose, owner/revision association, scan/visibility/latch and all deletion reservation/start/tombstone fields under MediaAsset lock.
- **Skenario:** MakeMediaPublic requires cms.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CMS_CONTENT, valid CMS owner association, and atomically writes AuditEvent + Outbox:** MakeMediaPublic requires cms.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CMS_CONTENT, valid CMS owner association, and atomically writes AuditEvent + Outbox; it cannot clear deletion latches.

### Direktori Tim
- **Skenario:** Create profile requires unique safe slug, allowlisted category code, displayName, and fixed structured snapshot:** Create profile requires unique safe slug, allowlisted category code, displayName, and fixed structured snapshot; duplicate slug/unknown category is rejected.
- **Skenario:** Profile content accepts only allowlisted fields:** Profile content accepts only allowlisted fields; raw HTML/script/arbitrary component and unknown fields are rejected or sanitized by the defined restricted representation.
- **Skenario:** Draft save uses expectedRevisionId:** Draft save uses expectedRevisionId; stale save conflicts and old draft/revision snapshots remain immutable.
- **Skenario:** Two concurrent draft saves against the same profile revision yield one winner and one conflict.:** Two concurrent draft saves against the same profile revision yield one winner and one conflict.
- **Skenario:** Public directory lists only ACTIVE profiles with a valid published pointer:** Public directory lists only ACTIVE profiles with a valid published pointer; DRAFT, INACTIVE, ARCHIVED, and missing-pointer profiles are excluded.
- **Skenario:** Category filter accepts only canonical category codes and hides categories with no published active profiles.:** Category filter accepts only canonical category codes and hides categories with no published active profiles.
- **Skenario:** Public profile detail resolves by published slug only:** Public profile detail resolves by published slug only; unknown, draft, inactive, archived, or stale slug returns not found without revealing private profile state.
- **Skenario:** Optional null/empty editorial fields are omitted:** Optional null/empty editorial fields are omitted; explicitly stored zero tripCount remains visible and is not treated as missing.
- **Skenario:** ratingValue and reviewCount must both be null or a valid pair:** ratingValue and reviewCount must both be null or a valid pair; rating range is 0–5 and reviewCount is at least one.
- **Skenario:** experienceStartYear cannot be in the future:** experienceStartYear cannot be in the future; tripCount must be a non-negative integer; invalid values are rejected.
- **Skenario:** Credentials, specialties, rating, reviewCount, and experience are editorial claims only:** Credentials, specialties, rating, reviewCount, and experience are editorial claims only; no automatic derivation from Booking, reviews, or crew assignment occurs.
- **Skenario:** Media association accepts only same-installation CMS_CONTENT assets in CLEAN state:** Media association accepts only same-installation CMS_CONTENT assets in CLEAN state; foreign-installation, Catalog, private evidence, unscanned, rejected, and quarantined assets are denied.
- **Skenario:** At most one PORTRAIT may exist per revision:** At most one PORTRAIT may exist per revision; GALLERY_IMAGE may repeat with deterministic sortOrder and safe altText/caption.
- **Skenario:** Draft may retain PRIVATE CLEAN media, but publish requires CLEAN + PUBLIC + unblocked + valid revision association for every media slot.:** Draft may retain PRIVATE CLEAN media, but publish requires CLEAN + PUBLIC + unblocked + valid revision association for every media slot.
- **Skenario:** Publish of a DRAFT atomically promotes revision and profile ACTIVE pointer:** Publish of a DRAFT atomically promotes revision and profile ACTIVE pointer; prior published revision becomes SUPERSEDED.
- **Skenario:** Reactivation of INACTIVE profile requires the same valid published pointer and revalidates media:** Reactivation of INACTIVE profile requires the same valid published pointer and revalidates media; it does not create a duplicate revision.
- **Skenario:** Unpublish changes profile to INACTIVE and retains published pointer/history:** public detail/list segera menolak profile INACTIVE berdasarkan PostgreSQL state; local mode no-store, provider cache invalidation hanya bila external cache diaktifkan.
- **Skenario:** Archive requires reason and expected version, becomes terminal ARCHIVED, retains revisions/audit, and cannot be reactivated through ordinary publish.:** Archive requires reason and expected version, becomes terminal ARCHIVED, retains revisions/audit, and cannot be reactivated through ordinary publish.
- **Skenario:** Reorder accepts only unique profile IDs within the installation scope:** Reorder accepts only unique profile IDs within the installation scope; stale version or foreign/duplicate/missing IDs are rejected.
- **Skenario:** Reorder changes aggregate sortOrder only and does not create content revision:** provider/cache mode increments directory cache generation idempotently; local public read uses current PostgreSQL sortOrder and `no-store`.
- **Skenario:** Preview requires authenticated session, cms.team_member.preview, owner/revision scope, and no-store:** Preview requires authenticated session, cms.team_member.preview, owner/revision scope, and no-store; no anonymous/shareable preview or public media URL is issued.
- **Skenario:** Public CTA is null when no published SiteConfiguration or official WhatsApp number exists:** Public CTA is null when no published SiteConfiguration or official WhatsApp number exists; no source/draft/private staff number fallback is allowed.
- **Skenario:** CTA URL is server-generated from official E.164 contact and published profile displayName:** CTA URL is server-generated from official E.164 contact and published profile displayName; message is URL-encoded and excludes roleLabel and visitor-controlled destination/message.
- **Skenario:** Opening WhatsApp CTA has no Booking, PrivateTripRequest, Offer, capacity, payment, guide assignment, or webhook side effect.:** Opening WhatsApp CTA has no Booking, PrivateTripRequest, Offer, capacity, payment, guide assignment, or webhook side effect.
- **Skenario:** Profile publish/unpublish/archive/reorder and SiteConfiguration contact change:** local public read uses live PostgreSQL state + no-store; durable Outbox cache invalidation is provider/cache-mode only and retries are idempotent; stale CDN content cannot survive lifecycle changes when external cache is enabled.
- **Skenario:** TEAM_DIRECTORY page content and TeamMemberProfile list use separate published sources:** Published PageRevision supplies required `content.title`, optional `content.intro`, and optional editorial `content.teamSummary` (`totalMembers` integer ≥0, `totalTrips` integer ≥0, `averageRating` number 0–5); `GET /public/team-members` returns ACTIVE/published profile cards and pagination only; profile changes do not mutate Page snapshot or auto-recalculate editorial stats from Booking/Departure/Review.

### Publikasi Katalog
- **Skenario:** Destination create/update enforces installation scope, normalized unique slug, allowed fields, and expected revision:** Destination create/update enforces installation scope, normalized unique slug, allowed fields, and expected revision; duplicate slug conflicts.
- **Skenario:** TravelProduct create/update validates format/participation model and canonical relations:** TravelProduct create/update validates format/participation model and canonical relations; One Day Trip is the sole canonical label for the one-day trip format; no alternate product label is used.
- **Skenario:** Draft TravelProduct snapshot uses a versioned allowlist:** Draft TravelProduct snapshot uses a versioned allowlist; unknown fields/relations or unsupported snapshot version are rejected.
- **Skenario:** Publishing a TravelProduct requires the current eligible draft and expected revision:** Publishing a TravelProduct requires the current eligible draft and expected revision; stale/wrong revision conflicts; stale/wrong revision returns HTTP 409 `REVISION_CONFLICT`.
- **Skenario:** Product publication validates all destination/category/package/facility/requirement/safety/itinerary relations belong to the same product/installation and satisfy active-state rules.:** Product publication validates all destination/category/package/facility/requirement/safety/itinerary relations belong to the same product/installation and satisfy active-state rules.
- **Skenario:** Product publication rejects CATALOG media with wrong purpose, non-CLEAN, non-PUBLIC, revoked delivery latch, deletion reservation/tombstone, invalid usage role, or stale revision association.:** Product publication rejects CATALOG media with wrong purpose, non-CLEAN, non-PUBLIC, revoked delivery latch, deletion reservation/tombstone, invalid usage role, or stale revision association; non-publishable media returns HTTP 422 `MEDIA_NOT_PUBLISHABLE`.
- **Skenario:** Concurrent product publish attempts serialize and only one revision becomes published:** Concurrent product publish attempts serialize and only one revision becomes published; published snapshot is immutable.
- **Skenario:** AuditEvent/Outbox failure rolls back the product/revision publication pointer atomically.:** AuditEvent/Outbox failure rolls back the product/revision publication pointer atomically.
- **Skenario:** Public destination/product list and detail read only published immutable snapshots:** Public destination/product list and detail read only published immutable snapshots; draft edits do not change public output until publish.
- **Skenario:** Public product relations include only eligible published relations and safe projections:** Public product relations include only eligible published relations and safe projections; no mutable admin-only records, private storage metadata, or unrelated tenant data.
- **Skenario:** Public product response computes starting price only from valid active published package facts:** Public product response computes starting price only from valid active published package facts; missing configuration never becomes zero/sample price.
- **Skenario:** Unpublish removes public exposure and invalidates cache while preserving published revision/history and historical Booking snapshots.:** Unpublish removes public exposure and invalidates cache while preserving published revision/history and historical Booking snapshots.

### Media Katalog
- **Skenario:** Catalog upload intent server-assigns CATALOG_CONTENT and PRIVATE quarantine:** Catalog upload intent server-assigns CATALOG_CONTENT and PRIVATE quarantine; CMS_CONTENT or financial purpose cannot be selected by client.
- **Skenario:** Catalog media list/read is scoped to CATALOG_CONTENT and catalog.product.media.*:** Catalog media list/read is scoped to CATALOG_CONTENT and catalog.product.media.*; CMS and restricted/financial asset metadata never leaks.
- **Skenario:** Completion verifies pinned object version, MIME, size, checksum and remains PENDING_SCAN:** Completion verifies pinned object version, MIME, size, checksum and remains PENDING_SCAN; only authenticated scanner can set CLEAN/REJECTED/QUARANTINED.
- **Skenario:** Catalog product/revision attach accepts only same-installation CATALOG_CONTENT asset in CLEAN state and valid product owner scope.:** Catalog product/revision attach accepts only same-installation CATALOG_CONTENT asset in CLEAN state and valid product owner scope.
- **Skenario:** PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or asset without a published TravelProductRevision association is not publicly delivered.:** PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or asset without a published TravelProductRevision association is not publicly delivered.
- **Skenario:** Catalog public delivery requires CLEAN + PUBLIC + CATALOG_CONTENT + valid usage role + currently published TravelProductRevision pointer + all deletion latches NULL.:** Catalog public delivery requires CLEAN + PUBLIC + CATALOG_CONTENT + valid usage role + currently published TravelProductRevision pointer + all deletion latches NULL.
- **Skenario:** MakeMediaPublic requires catalog.product.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CATALOG_CONTENT and valid Catalog owner association:** MakeMediaPublic requires catalog.product.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CATALOG_CONTENT and valid Catalog owner association; AuditEvent + Outbox are atomic.
- **Skenario:** Catalog media attach/publish/make-public/delivery rejects reserved, delete-started, or tombstoned MediaAsset under row lock:** Catalog media attach/publish/make-public/delivery rejects reserved, delete-started, or tombstoned MediaAsset under row lock; historical revision associations remain immutable.

### 8.2 Acceptance otorisasi CMS, Catalog, Pricing, dan Scheduling

Seluruh skenario menguji permission exact dari API contract dan Authorization Matrix, termasuk deny-by-default, least privilege, installation/resource scope, serta pemisahan read/manage. Permission tidak diwariskan hanya karena actor memiliki permission lain pada modul yang sama.

### CMS authorization
- **Skenario:** Page permission separation:** `cms.page.read` hanya mengizinkan list/detail; `cms.page.create` hanya create; `cms.page.update` hanya draft update/rename-slug; `cms.page.preview` hanya preview; `cms.page.publish` hanya publish/unpublish. Read/create/update/preview tidak saling memberi hak; setiap operasi ditolak bila permission exact atau Page scope tidak ada.
- **Skenario:** SiteConfiguration, Navigation, and FAQ permission separation:** `cms.site_configuration.read` mengizinkan read/preview; `cms.site_configuration.manage` mengizinkan draft/publish/unpublish; `cms.navigation.read` terpisah dari `cms.navigation.manage`; `cms.faq.read` terpisah dari `cms.faq.manage`. Read-only actor tidak dapat mengubah source/draft atau mempublikasikan; manage pada satu resource tidak memberi akses ke resource lain.
- **Skenario:** CMS media and gallery permission separation:** `cms.media.read` hanya list/detail; `cms.media.upload` hanya upload-intent/completion; `cms.media.manage` untuk rescan/MakeMediaPublic; `cms.gallery.read` terpisah dari `cms.gallery.manage`. Upload tidak dapat menetapkan CLEAN/PUBLIC; MakeMediaPublic tetap memerlukan fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, dan owner scope. Scanner tetap workload-only.
- **Skenario:** Team Directory exact permissions:** `cms.team_member.read`, `cms.team_member.preview`, `cms.team_member.create`, `cms.team_member.update`, `cms.team_member.publish`, `cms.team_member.archive`, dan `cms.team_member.reorder` hanya mengizinkan operasi masing-masing. Read tidak mengizinkan preview/mutasi; preview tidak mengizinkan publish; archive tidak dapat diganti publish; seluruh command dibatasi pada installation/profile/revision scope.

### Catalog authorization
- **Skenario:** Destination and ExperienceCategory:** `catalog.destination.read` terpisah dari `catalog.destination.manage`; `catalog.experience_category.read` terpisah dari `catalog.experience_category.manage`. Read tidak dapat create/update/archive; manage destination tidak memberi hak pada ExperienceCategory atau TravelProduct; foreign installation/resource ditolak.
- **Skenario:** TravelProduct lifecycle and relations:** `catalog.product.read` hanya read; `catalog.product.create` hanya create draft; `catalog.product.update` hanya draft/allowed relation updates; `catalog.product.publish` hanya publish/unpublish current eligible revision. Create/update tidak menyiratkan publish; scope product/revision wajib diperiksa.
- **Skenario:** Catalog media:** `catalog.product.media.read` hanya read metadata; `catalog.product.media.upload` hanya upload-intent/completion; `catalog.product.media.manage` untuk media association/media-publication actions yang ditentukan API contract. Asset wajib CATALOG_CONTENT dan owner-scoped; Catalog media permission tidak membuka CMS_CONTENT atau Finance/Restricted Evidence.
- **Skenario:** Itinerary:** `catalog.itinerary.read` hanya membaca variant dalam product/package scope; `catalog.itinerary.manage` create/update/deactivate. Read tidak memberi hak mutasi; variant lintas product/package atau installation ditolak.

### Pricing authorization
- **Skenario:** Package:** `pricing.package.read` hanya membaca package; `pricing.package.manage` create/update/deactivate, inclusions, dan PackageMeetingPoint mapping. Read tidak memberi hak mutasi; package harus berada pada TravelProduct scope yang sama.
- **Skenario:** MeetingPoint:** `pricing.meeting_point.read` hanya membaca master; `pricing.meeting_point.manage` create/update master. Permission manage MeetingPoint tidak otomatis memberi hak mengubah package eligibility atau Departure mapping.
- **Skenario:** AddOn:** `pricing.add_on.read` hanya membaca AddOn; `pricing.add_on.manage` create/update AddOn; mapping AddOn ke TravelProduct menggunakan `catalog.product.update`. Tidak ada permission Pricing yang memberi akses merchandise/rental atau resource product lain.

### Scheduling authorization
- **Skenario:** Departure read/create/update:** `scheduling.departure.read`, `scheduling.departure.create`, dan `scheduling.departure.update` masing-masing hanya mengizinkan operasi yang ditentukan. Update tidak mengizinkan cancellation; actor tanpa permission exact atau scope Departure ditolak.
- **Skenario:** Departure MeetingPoint mapping:** `scheduling.departure.meeting_point.manage` hanya mengubah mapping Departure Open Trip yang sesuai product/package/MeetingPoint/itinerary. `scheduling.departure.update` tidak menggantikan permission khusus mapping; Private Trip snapshot tidak dapat diubah melalui mapping publik.
- **Skenario:** Departure cancellation:** `scheduling.departure.cancel` adalah permission terpisah dari departure.update dan memerlukan fresh MFA step-up, reason, expectedUpdatedAt, Idempotency-Key, Departure scope, serta AuditEvent. Permission ini tidak memberi akses ke resolution/Booking/Payment di luar command port yang diizinkan.

## 9. Rangkaian pengujian Booking, Payment, dan Scheduling

- Open Trip Booking membuat satu Booking, participant per orang, snapshots, capacity allocation dan PaymentObligation secara atomik; satu Booker-level attestation mencakup seluruh peserta.
- Booker dapat mengisi seluruh participant forms dalam satu checkout; tidak ada participant self-confirmation, guardian flow, customer account, OTP atau intake link.
- Setiap BookingParticipant menyimpan checkout slot ID yang sesuai; NIK peserta harus tervalidasi, terenkripsi, dimasking, dan tidak terekspos pada log/telemetry. Checkout tidak meminta foto/scan KTP.
- **DP tetap 50%:** CHECK `payment_obligations_deposit_amount_ck` menegakkan `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE. Uji target dengan `amount_due=100.00`: 50.00 diterima; 49.99, 50.01, 99.99, 100.00, dan NULL ditolak. FULL menggunakan 100% tanpa `deposit_amount`. PaymentObligation bersifat agregat per Booking. Preflight migration harus mendeteksi seluruh kewajiban legacy dengan `deposit_amount <> ROUND(amount_due * 0.50, 2)`; bila ada, migration berhenti tanpa mengubah nilai historis dan memerlukan rekonsiliasi eksplisit.
- Private Trip Request bukan Booking; Offer acceptance mengonversi semua resource atomik.
- Meeting Point dan itinerary snapshots konsisten.
- FULL 100% atau satu DP agregat tepat 50% per Booking + satu pelunasan seluruh sisa; nominal DP dihitung server-side tanpa input persentase/nominal dari client.
- Satu Booking memiliki satu PaymentObligation dan transaksi provider agregat. Setiap transaksi terverifikasi dialokasikan ke peserta melalui ledger internal; total alokasi harus sama dengan transaksi sumber. Sisa kewajiban, paid-share, refund ceiling, dan forfeiture dihitung per peserta.
- PaymentTransaction, PaymentObligation status (`UNPAID`/`PARTIALLY_PAID`/`PAID`), dan Booking state (`PENDING_PAYMENT`/`CONFIRMED`/...) tidak disatukan. Booking `CONFIRMED` dapat bersamaan dengan PaymentObligation `PARTIALLY_PAID`. PaymentSubmission/PaymentVerification hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans.
- Underpayment/overpayment masuk exception review yang ditinjau Admin; tidak boleh otomatis menandai pembayaran lunas atau mengubah kapasitas.
- **Skenario:** callback authenticity:** invalid signature/provider authenticity ditolak dan dicatat sebagai security event; tidak membuat PaymentTransaction, PaymentException, atau Booking transition.
- **Skenario:** provider event idempotency:** duplicate/replayed event dengan provider event/reference sama tidak membuat PaymentTransaction/allocation/Outbox kedua; same key with different canonical payload conflicts.
- **Skenario:** authoritative status:** pending/authorize/unknown/non-final provider status tidak diakui sebagai pembayaran sukses; Get Status API digunakan untuk rekonsiliasi status yang meragukan.
- **Skenario:** amount/currency/stage binding:** callback order/reference yang tidak cocok dengan Booking, PaymentObligation, payment stage, amount, atau currency ditolak atau masuk exception tanpa melunasi obligation.
- **Skenario:** provider timestamp:** received_at memakai timestamp transaksi provider tervalidasi, bukan waktu callback diterima; callback terlambat untuk pembayaran yang terjadi sebelum deadline tidak salah dianggap pembayaran terlambat.
- **Skenario:** expired Booking:** pembayaran yang benar-benar terjadi setelah instruksi expired atau callback untuk Booking EXPIRED/CANCELLED masuk PaymentException/reconciliation; tidak mengonfirmasi Booking atau reacquire capacity otomatis.
- **Skenario:** atomic recognition:** PaymentTransaction + participant allocations + obligation/Booking transition + idempotency/audit/outbox commit atomik; jumlah allocation sama dengan amount sumber.
- **Skenario:** no customer proof upload:** tidak ada public upload intent, PaymentSubmission, PAYMENT_PROOF MediaAsset, file storage, atau Admin binary proof access untuk transaksi Midtrans NUN V1.
- **Skenario:** Finance audit read:** payment.transaction.read hanya membaca transaksi provider yang diakui beserta provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan; tidak mengubah transaksi atau membuka raw payload/secret/PII.
- **Skenario:** manual reconciliation boundary:** Admin hanya boleh melakukan rekonsiliasi provider-dashboard/API atas dana yang benar-benar diterima dengan reason/actor/time/reference/AuditEvent; screenshot/claim pelanggan tidak menjadi bukti dana.
- **Skenario:** instruction creation:** provider order reference dibuat server-side, unik, dan terikat pada tepat satu PaymentObligation + payment stage; client tidak dapat menentukan amount/currency/order ID.
- **Skenario:** instruction snapshot integrity:** payment method/display snapshot immutable setelah diterbitkan; hanya allowlisted customer-display fields yang disimpan; merchant secret, auth token, raw provider response/webhook, dan PII ditolak.
- **Skenario:** Booker display boundary:** hanya Booker dengan PublicBookingAccessGrant untuk Booking yang sama dapat membaca instruksi provider; reference saja atau cookie Booking lain ditolak.
- **Skenario:** transaction/instruction binding:** PaymentTransaction mengacu pada PaymentInstruction yang benar dan provider transaction reference unik; satu instruction/stage tidak menghasilkan transaksi yang diakui ganda.
- **Skenario:** signature-secret rotation:** notification signature hanya tervalidasi dengan Signature Secret Key aktif pada merchant/environment; secret tidak muncul di logs/config artifacts; rotasi dual-secret overlap bekerja dan secret lama ditolak setelah revoke.
- **Skenario:** durable webhook acknowledgement:** handler tidak mengembalikan 2xx sebelum provider event/inbox idempotency claim tersimpan durable; DB failure menghasilkan non-2xx; response cepat tidak menunggu provider API atau proses bisnis.
- **Skenario:** stable event identity and collision:** duplicate event identik di-ACK tanpa side effect; event/transaction reference sama dengan canonical payload berbeda masuk quarantine/security alert; dedupe key tidak bergantung received-at.
- **Skenario:** monotonic status:** PENDING/EXPIRE/CANCEL/DENY yang datang terlambat tidak menurunkan status SETTLEMENT/CAPTURE; callback out-of-order memicu Get Status API dan hanya state provider terkini yang dapat memengaruhi domain.
- **Skenario:** Get Status authority and scope:** server-side status lookup dicocokkan dengan merchant/environment/order/transaction ID/amount/currency/payment method; public client tidak dapat memanggil reconciliation atau memaksa paid.
- **Skenario:** provider timestamp semantics:** transaction_time dan settlement_time disimpan terpisah bila tersedia; received_at memakai timestamp provider yang menunjukkan status sukses/settled, bukan callback receive time atau waktu transaksi dimulai.
- **Skenario:** notification parser and transport:** HTTPS-only/no redirect, unknown additive JSON fields diabaikan aman, missing/malformed required fields ditolak, signature compare constant-time, dan raw body/secret tidak disimpan.
- **Skenario:** reconciliation worker safety:** pending/uncertain/missing-callback reconciliation dibatasi rate/concurrency, retry/backoff, idempotency, audit, dan tidak membuat PaymentTransaction ganda.
- **..006:** list/detail scope, field minimization, permission separation, read-only behavior, sensitive-access audit, dan provider-event redaction sebagaimana kontrak transaction audit.
- **Skenario:** scoped list:** transaction list hanya mengembalikan transaksi dalam Booking/obligation scope yang diizinkan; cross-Booking enumeration ditolak.
- **Skenario:** detail minimization:** detail menampilkan provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan; tidak menampilkan raw webhook payload, signature, credential, full NIK, atau storage key.
- **Skenario:** permission separation:** `finance.read` atau `payment.obligation.read` saja tidak otomatis memberi akses transaction detail bila `payment.transaction.read` tidak diberikan.
- **Skenario:** read-only:** endpoint list/detail tidak mengubah PaymentTransaction, PaymentObligation, Booking, allocation, PaymentException, atau Refund.
- **Skenario:** audit sensitive access:** akses transaction detail yang ditetapkan sensitif menghasilkan AuditEvent teredaksi tanpa secret/PII berlebih; audit failure mengikuti fail-closed policy.
- **Skenario:** no provider-event disclosure:** provider event/idempotency metadata yang dibaca Admin disanitasi; internal payload/signature/secret tidak pernah diekspos.
- Cancellation request tidak otomatis cancel/release/refund.
- Operator cancellation menyediakan pilihan 100% refund dana diterima atau no-cost reschedule.
- Refund PAID hanya setelah satu RefundPayout sukses dengan amount tepat sama dengan approved_amount serta proof/reference terpenuhi; payout kedua untuk Refund yang sama ditolak.
- Failed payout tidak dihitung sebagai uang keluar.
- Nilai Refund yang disetujui boleh parsial terhadap paid-share peserta sesuai policy snapshot. Namun satu Refund wajib dibayar melalui tepat satu payout sukses dengan nominal sama dengan `approved_amount`; payout parsial terhadap `approved_amount` dan payout sukses kedua untuk Refund yang sama dilarang. Retry hanya membuat `RefundPayoutAttempt` baru; attempt gagal bukan fakta uang keluar. Target schema menegakkan UNIQUE (`refund_id`) pada `refund_payouts`.
- Expiry/reschedule/worker retry idempotent; policy refund final H-14/H-7/H-0 wajib diuji terhadap snapshot Booking.

### 9.1 Pengujian RBAC, delegation, dan role lifecycle
- **Skenario:** role catalog read:** `identity.role.read` dapat membaca role/permission catalog dan current grants yang aman; tanpa permission ditolak.
- **Skenario:** valid grant:** grant hanya untuk role existing yang secara eksplisit delegable dan target User INVITED/ACTIVE; current assignment terbentuk satu kali.
- **Skenario:** delegation ceiling:** tolak grant bila actor tidak memiliki delegation allowlist atau role target membawa permission di luar delegation ceiling actor, termasuk privilege tidak langsung.
- **Skenario:** self-target denial:** actor tidak dapat grant/revoke role pada akunnya sendiri atau memakai user lain untuk menaikkan permission dirinya.
- **Skenario:** catalog protection:** Admin runtime tidak dapat create/update/delete Role, Permission, atau RolePermission; system role tidak dapat diubah/dihapus melalui API.
- **Skenario:** revoke effectiveness:** setelah revoke commit, effective permission hilang pada request berikutnya karena assignment dibaca ulang dari database; tidak ada permission cache lintas-request pada runtime V1.
- **Skenario:** inactive target:** SUSPENDED/DISABLED/unknown user tidak dapat menerima grant atau memakai permission; tidak ada resource enumeration.
- **Skenario:** concurrent grant:** grant identik paralel menghasilkan satu current assignment dan satu logical USER_ROLE_GRANTED AuditEvent; replay key sama mengembalikan hasil aman.
- **Skenario:** grant idempotency conflict:** key sama dengan target/role/reason payload berbeda menghasilkan conflict; tidak membuat grant kedua.
- **Skenario:** revoke idempotency:** revoke current grant menghapus assignment sekali; replay identik tidak menghidupkan atau menghapus assignment lain.
- **Skenario:** step-up and reason:** grant/revoke ditolak untuk missing/stale step-up, missing reason, missing idempotency, atau wrong session freshness.
- **Skenario:** atomic audit and scope:** AuditEvent failure membatalkan grant/revoke; actor di luar target/delegation scope ditolak tanpa perubahan permission.

### 9.2 Pengujian AuditEvent envelope, integrity, dan redaction
- **Skenario:** human actor:** HUMAN event mewajibkan actor_user_id valid dan tidak menerima actor_reference sebagai pengganti.
- **Skenario:** workload actor:** SYSTEM_WORKER/PROVIDER/BOOTSTRAP event menggunakan actor_reference allowlisted dan actor_user_id NULL; tidak membuat User palsu.
- **Skenario:** actor envelope constraints:** kombinasi actor_type/actor_user_id/actor_reference yang tidak sah ditolak oleh database/application validation.
- **Skenario:** request/job correlation:** HTTP event mencatat server request_id; worker event membawa stable job/correlation reference tanpa menerima client-supplied spoofed identity.
- **Skenario:** action/entity taxonomy:** action code dan entity type mengikuti allowlist per domain; event menyebut actor, target entity, optional subject, outcome, dan timestamp.
- **Skenario:** RBAC before/after:** USER_ROLE_GRANTED/REVOKED merekam role code dan target User secara tepat; tidak menyimpan full User/Role object atau credential.
- **Skenario:** Finance audit payload:** Expense void, FinanceAdjustment, reconciliation, dan report export/download merekam reason, actor, target, amount/currency bila relevan, serta idempotency/job reference tanpa PII berlebihan.
- **Skenario:** secret redaction:** password/hash, session/cookie/token, TOTP/recovery code, encryption key/ciphertext, provider secret/raw payload, full NIK, evidence bytes, storage key, dan signed URL tidak muncul di AuditEvent.
- **Skenario:** payload allowlist:** before_data/after_data/metadata mengikuti schema per action, ukuran/depth limit, dan denylist; unknown sensitive keys ditolak atau dihapus.
- **Skenario:** reason/legal basis:** reason wajib untuk privilege change, Finance void/adjustment/reconciliation, sensitive read/disclosure; legal_basis_reference wajib hanya pada action yang secara policy memerlukannya.
- **Skenario:** denied/failed outcomes:** DENIED/FAILED event tidak mengubah state bisnis; response tidak membocorkan data target di luar scope.
- **Skenario:** fail-closed transaction:** kegagalan AuditEvent pada sensitive mutation membatalkan perubahan bisnis dalam transaction yang sama.
- **Skenario:** append-only enforcement:** runtime DB role dan defensive trigger menolak UPDATE/DELETE atas AuditEvent, termasuk lewat direct SQL runtime credentials.
- **Skenario:** audit read boundary:** audit.read diperlukan, filter allowlisted/pagination bounded, response sanitized; audit read tidak memberi akses ke evidence/secret atau kemampuan mutasi event.
- **Skenario:** audit-read access telemetry:** setiap request audit.read termasuk DENIED/FAILED menghasilkan satu record minimal pada security-access telemetry terpisah; telemetry tidak berisi event payload/hasil query/PII/secret dan tidak memanggil AuditRecordPort (no recursive event). Jika telemetry write gagal, endpoint audit read fail-closed.
- **Skenario:** telemetry integrity and retention:** telemetry memiliki append-only writer, integrity/sequence verification, least-privilege read, alert atas gap/tamper, dan retention/access policy terpisah; restore tidak boleh diam-diam menghapus atau memundurkan sequence telemetry.

### 9.3 Pengujian invitation dan staff lifecycle
- **Skenario:** permission gate:** direktori staf hanya dapat dibaca dengan `identity.user.read`; missing/revoked permission ditolak.
- **Skenario:** allowlisted query:** filter status/role/email dan pagination menerima hanya parameter allowlist serta batas page/pageSize; invalid/oversized query ditolak.
- **Skenario:** response minimization:** response tidak memuat password/hash, session identifier/token, MFA secret, recovery code, invitation/reset token, atau PII yang tidak diperlukan.
- **Skenario:** lifecycle visibility:** status INVITED/ACTIVE/SUSPENDED/DISABLED ditampilkan secara konsisten tanpa membuka credential atau mengubah lifecycle melalui read endpoint.
- **Skenario:** status allowlist:** hanya INVITED, ACTIVE, SUSPENDED, DISABLED; transisi mengikuti katalog lifecycle dan DISABLED terminal.
- **Skenario:** invitation token storage:** token acak, hash-only, expiry-bound; plaintext tidak muncul pada DB, logs, AuditEvent, analytics, atau plaintext Outbox.
- **Skenario:** invitation accept:** token valid terikat ke user/email; password setup, token consumption, email verification, status ACTIVE, dan AuditEvent atomik.
- **Skenario:** invitation expiry/replay:** token expired, revoked, consumed, malformed, atau untuk target berbeda ditolak tanpa perubahan state.
- **Skenario:** resend/revoke:** resend membatalkan token outstanding sebelumnya; revoke membuat token tidak dapat digunakan; concurrent resend/accept memiliki satu pemenang.
- **Skenario:** invitation idempotency:** key/payload sama aman; key sama payload berbeda conflict; role assignment tidak dapat diselundupkan melalui invitation.
- **Skenario:** no default credentials:** tidak ada default password, shared Owner, atau MFA secret bawaan; bootstrap harus authorized dan auditable.
- **Skenario:** transition guard:** INVITED→ACTIVE hanya melalui invitation acceptance; ACTIVE→SUSPENDED/DISABLED; SUSPENDED→ACTIVE/DISABLED; DISABLED terminal.
- **Skenario:** self-target denial:** actor tidak dapat suspend/disable akun sendiri; reactivation hanya untuk target SUSPENDED.
- **Skenario:** step-up/reason/idempotency:** lifecycle mutation ditolak tanpa fresh TOTP step-up session yang sama, reason, atau Idempotency-Key.
- **Skenario:** atomic audit:** kegagalan AuditEvent membatalkan perubahan User/invitation.
- **Skenario:** concurrent transitions:** stale expected state/version dan request bersamaan tidak menghasilkan dua transisi yang bertentangan.
- **Skenario:** email delivery safety:** secret invitation hanya dikirim ke target; retry memakai encrypted short-lived delivery envelope; tidak ada token pada telemetry.
- **Skenario:** disabled terminal:** tidak ada endpoint reactivation untuk DISABLED; historis User dan referensi tidak cascade-delete.

### 9.4 Pengujian session revocation dan authorization freshness
- **Skenario:** revoke-all coverage:** semua session target dicabut, termasuk MFA_PENDING.
- **Skenario:** atomic status/revocation:** suspend/disable, revoke sessions, AuditEvent berada dalam transaction boundary yang sama.
- **Skenario:** old cookie denied:** cookie/token dari session revoked ditolak pada request berikutnya, lintas API instance.
- **Skenario:** current authorization state:** setelah suspend/disable/revoke role commit, request berikutnya membaca ulang status User dan assignment permission dari database; tidak ada permission cache lintas-request pada runtime V1.
- **Skenario:** MFA challenge denied:** MFA_PENDING yang dicabut atau milik User non-ACTIVE tidak dapat menyelesaikan TOTP/recovery.
- **Skenario:** reactivation does not restore:** SUSPENDED→ACTIVE tidak mengaktifkan session/cookie/challenge lama.
- **Skenario:** idempotent revoke:** revoke-all replay identik aman; concurrent revoke/status change tidak menghidupkan session.
- **Skenario:** refresh boundary:** tidak ada refresh-token endpoint V1; bila kelak ditambahkan, wajib memeriksa User status dan session revocation yang sama.

### 9.5 Pengujian recovery-code rotation self-service
- **Skenario:** current-session ownership:** hanya full session milik current user yang dapat merotasi recovery code; MFA_PENDING, target user ID, dan staff RBAC permission tidak menjadi jalur otorisasi.
- **Skenario:** fresh same-session TOTP:** rotation memerlukan fresh TOTP step-up dari session yang sama; recovery-code login atau step-up pada session lain tidak memenuhi guard; freshness dikonsumsi setelah rotation.
- **Skenario:** atomic replacement:** seluruh unused code lama direvoke dan hash code baru disimpan dalam satu transaksi; AuditEvent wajib atomik; kegagalan transaksi mempertahankan set lama.
- **Skenario:** one-time disclosure and redaction:** plaintext set baru hanya dikembalikan sekali setelah commit; tidak masuk DB, log, AuditEvent, Outbox, telemetry, atau response berikutnya.
- **Skenario:** concurrent rotation:** dua request memakai freshness yang sama tidak dapat menghasilkan dua set valid; hanya satu rotation berhasil dan request berikutnya memerlukan fresh step-up baru.

### 9.6 Pengujian Admin-assisted MFA recovery policy gate
- **Skenario:** no generic reset:** Admin tidak dapat reset/revoke credential melalui generic user update atau RBAC permission.
- **Skenario:** self-service separation:** Admin reset tidak menggunakan current-user recovery rotation atas target user.
- **Skenario:** identity verification:** workflow belum dapat diaktifkan sebelum independent target identity verification policy disetujui ZiroCraft.
- **Skenario:** dual-control gate:** enforce keputusan dual-control setelah policy ditetapkan; tidak menganggap satu operator cukup secara default.
- **Skenario:** session and enrollment safety:** setiap approved reset mencabut semua session dan mengharuskan re-enrollment satu kali dengan expiry; tidak ada bypass/default secret.
- **Skenario:** audit and notification:** actor, target, approver bila berlaku, reason, outcome, dan out-of-band notice dicatat tanpa secret.

### 9.7 Pengujian password recovery dan password change
- **Skenario:** enumeration resistance:** request untuk email unknown, unverified, INVITED, ACTIVE, SUSPENDED, dan DISABLED menghasilkan response shape/status generik yang sama; timing tidak menjadi oracle yang praktis.
- **Skenario:** eligibility:** hanya User ACTIVE + email_verified_at yang menerima delivery; invitation acceptance tetap jalur untuk INVITED.
- **Skenario:** token storage/delivery:** reset token random 32-byte, SHA-256 hash-only, expiry-bound; plaintext tidak masuk DB/log/AuditEvent/analytics/Outbox plaintext/referrer/telemetry.
- **Skenario:** token expiry/single-use:** expired, consumed, revoked, malformed, atau salah User token ditolak tanpa perubahan password.
- **Skenario:** resend semantics:** request baru revoke token outstanding sebelumnya; hanya satu token outstanding per User.
- **Skenario:** atomic reset:** password_hash update, token consume, all-session revoke termasuk MFA_PENDING, dan AuditEvent satu transaksi; audit failure rollback seluruhnya.
- **Skenario:** concurrent confirmation:** dua confirm paralel menghasilkan tepat satu sukses; final password/session state konsisten.
- **Skenario:** MFA preservation:** reset password tidak menghapus TOTP credential/recovery codes; login berikutnya tetap MFA_REQUIRED.
- **Skenario:** no auto-login:** reset sukses tidak membuat session; user harus login ulang dan menyelesaikan MFA.
- **Skenario:** rate limit/origin:** request/confirm dilindungi durable account+IP rate limit, Origin/CSRF, no-store; tidak ada permanent lockout.
- **Skenario:** password policy:** minimum 12, maximum 128, no silent truncation, common/breached password deny bila checker tersedia; plaintext tidak dikirim ke pihak ketiga.
- **Skenario:** self-service only:** Admin tidak dapat reset password target user; reset/change selalu terikat pada self identity dan verified recovery context.
- **Skenario:** password change:** current password wajib benar; MFA-enabled user memerlukan same-session fresh TOTP step-up; all sessions revoked dan cookie clear.
- **Skenario:** password audit redaction:** PASSWORD_RESET_REQUESTED/COMPLETED, PASSWORD_CHANGED, DENIED event tidak memuat password/hash/token/email plaintext; anonymous request memakai SYSTEM_WORKER identity + HMAC scope dan tidak mengungkap account match.

### 9.8 Pengujian first Owner bootstrap dan privileged-access recovery
- **Skenario:** no public bootstrap:** tidak ada HTTP/public signup route untuk first Owner atau last-operator recovery.
- **Skenario:** authorized deployment actor:** bootstrap hanya menerima authorized ZiroCraft deployment identity; event actor_type BOOTSTRAP, actor_user_id NULL, stable actor_reference.
- **Skenario:** empty installation guard:** bootstrap hanya berhasil pada installation yang belum memiliki completion marker dan belum memiliki Owner grant aktif.
- **Skenario:** fixed role assignment:** bootstrap hanya memberi role Owner yang berasal dari versioned deployment catalog; input tidak dapat memilih arbitrary role/permission.
- **Skenario:** invitation/password separation:** bootstrap menghasilkan INVITED User + invitation token hash-only; password hanya dibuat oleh recipient melalui invitation acceptance.
- **Skenario:** transaction/audit:** User, invitation, fixed Owner grant, completion marker, dan BOOTSTRAP AuditEvent atomik; audit failure rollback.
- **Skenario:** idempotency/concurrency:** operation reference + payload sama idempotent; payload berbeda conflict; dua bootstrap paralel hanya satu sukses.
- **Skenario:** secret hygiene:** email/token/password tidak muncul pada shell history, stdout/stderr, CI/deployment logs, DB plaintext, atau AuditEvent.
- **Skenario:** forced MFA:** setelah invitation acceptance, Owner hanya dapat mengakses current-user MFA enrollment/verification dan logout/session endpoints; seluruh privileged Admin/business permission ditolak sampai TOTP credential verified.
- **Skenario:** break-glass two-person:** last privileged operator recovery ditolak tanpa independent owner verification + requester/approver berbeda + valid time-bound authorization; tidak ada single-person bypass.
- **Skenario:** recovery audit/post-review:** recovery tooling menulis immutable BOOTSTRAP AuditEvent, revokes all sessions, forces MFA re-enrollment, dan menyimpan post-event review reference tanpa secret.
- **Skenario:** no direct credential mutation:** direct SQL password/MFA credential edits, dummy account, shared password, atau reopen bootstrap marker tidak menjadi supported recovery path.

### 9.9 Pengujian restore Identity security state tanpa RCJ
- **Skenario:** session invalidation:** setelah restore, seluruh session hasil snapshot termasuk MFA_PENDING dianggap tidak tepercaya dan ditolak. Uji mekanisme invalidasi global/session-key rotation yang tersedia; cookie lama tidak boleh valid kembali setelah layanan dibuka.
- **Skenario:** privileged credential recovery:** autentikasi privileged tetap ditutup sampai Owner dan akun privileged diverifikasi melalui sumber operasional tepercaya. Password reset dan MFA re-enrollment terkontrol dilakukan bila credential state tidak dapat dipastikan; tidak ada default password atau MFA bypass.
- **Skenario:** User/RBAC reconciliation:** operator memverifikasi status User dan role assignment dari sumber tepercaya yang tersedia. Jika status SUSPENDED/DISABLED atau role revoke setelah restore point tidak dapat dipastikan, akses privileged tetap ditolak; snapshot lama tidak dianggap sebagai bukti state terkini.
- **Skenario:** quarantine and operator sign-off:** API/authentication dan worker sensitif tidak dibuka sebelum checklist restore, bukti verifikasi, pengecualian, dan persetujuan operator tercatat. Missing/ambiguous evidence mempertahankan quarantine; tidak ada automatic journal replay.
- **Skenario:** key recovery:** backup encryption key dan MFA envelope V1/V2 hanya digunakan dengan key version yang sah. Missing key, tampered ciphertext, atau premature key retirement tidak memiliki plaintext/bypass fallback. V1 tidak memiliki journal signing key.

### Outbox dan Notifikasi — Outbox and Notification skenario penerimaan

| Area | Acceptance criteria |
|---|---|---|
| API + PostgreSQL | Source business mutation and OutboxMessage commit in one transaction; rollback leaves neither source mutation nor Outbox row; no worker can observe uncommitted event |
| PostgreSQL concurrency | `FOR UPDATE SKIP LOCKED`/equivalent lease claim prevents two workers holding the same active lease; parallel workers can claim different eligible rows without starvation |
| Worker + PostgreSQL | Crashed worker lease expires; another worker safely reclaims row; stale lease owner cannot mark a reclaimed row processed |
| Worker/provider adapter | Provider timeout after successful send may retry; stable event/delivery idempotency prevents duplicate external effect where provider supports it; attempts remain recorded |
| Worker | Retryable timeout/5xx uses bounded exponential backoff with jitter and maximum attempts/age; every attempt is append-only; no unbounded hot loop |
| Worker | Permanent 4xx follows failure taxonomy and reaches DEAD_LETTER/alert without mutating source business state |
| Worker | Unsupported event/schema version is rejected safely, redacted, dead-lettered and alerted; payload is never guessed or silently reinterpreted |
| API + authorization | Replay requires `outbox.replay`, fresh MFA step-up, non-empty reason, `Idempotency-Key`, and DEAD_LETTER state; exact replay returns first result, changed payload conflicts, non-DEAD_LETTER returns `OUTBOX_NOT_REPLAYABLE`; event/payload/aggregate/deduplication identity remain immutable and AuditEvent commits atomically |
| Security | Worker uses workload identity, not Admin session; Outbox Admin views and error fields redact PII, NIK, evidence, credentials, provider secrets and raw payload |
| API + PostgreSQL | Create/update requires `notification.template.manage` and `Idempotency-Key`; `(code, channel)` uniqueness and channel/content allowlist enforced; PUT requires `expectedUpdatedAt`, stale value conflicts; exact replay does not duplicate AuditEvent |
| API + PostgreSQL | One NotificationDelivery per OutboxMessage/normalized recipient/channel; attempt number unique and append-only; retry never overwrites prior attempt |
| API/security | Delivery list exposes recipient hash/masked value only; provider credentials and raw response payload are never returned; `notification.delivery.read` is separate from template permissions |
| Integration | EMAIL/IN_APP are initial automatic channels; WHATSAPP/SMS are disabled unless separately implemented/configured; NUN WhatsApp coordination remains manual |
| Integration + PostgreSQL | Provider failure/dead-letter/replay never rolls back or mutates committed Booking/Payment/Operations source facts; retry/replay changes only delivery/outbox state and audit metadata |
| Worker + PostgreSQL | Expired lease is reclaimable; stale worker cannot complete/update after lease ownership changes; DB time is authoritative |
| Worker | Transient failure uses bounded exponential backoff + jitter; default 12 attempts (configurable per adapter) leads to DEAD_LETTER and alert; no unbounded retry loop |
| Worker/provider adapter | Timeout after possible provider success performs idempotent retry or provider lookup before repeated side effect; duplicate external effect is prevented |
| API + worker | Admin replay only from DEAD_LETTER with permission, step-up, reason and Idempotency-Key; payload/event/dedupe key remain unchanged and domain guards re-run |
- Expense void/adjustment append-only dan memiliki reason/audit.
- Reconciliation tidak melebihi source transaction.
- Outbox enqueue berada dalam source transaction; rollback tidak mengirim.
- Worker claim/lease/reclaim, backoff, max attempts, dead-letter dan alert diuji.
- At-least-once duplicate delivery tidak menghasilkan duplicate business effect.
- Notification/provider outage tidak membatalkan source transaction yang telah commit.

## 10. Rangkaian pengujian Operations, Departure History, dan Restricted Evidence

Skenario Restricted Evidence adalah capability Core generik yang opsional per instalasi. Seluruh jalur KTP/Restricted Evidence tetap nonaktif pada NUN V1; tidak ada perubahan keputusan NIK-only checkout. Skenario manifest/history mengikuti batas operasional NUN: tidak ada attendance/check-in workflow dan tidak ada klaim bahwa peserta benar-benar hadir/berangkat.

### Manifest Peserta
- **Skenario:** Manifest read requires operations.manifest.read and participant.pii.read:** Manifest read requires operations.manifest.read and participant.pii.read; missing either permission denies the request.
- **Skenario:** Actor must have access to the requested Departure:** Actor must have access to the requested Departure; cross-Departure and cross-installation references return safe denial/not-found.
- **Skenario:** Only Booking CONFIRMED records are eligible:** Only Booking CONFIRMED records are eligible; PENDING_PAYMENT, EXPIRED, CANCELLED, and other non-confirmed bookings are excluded.
- **Skenario:** CapacityAllocation must be ACTIVE and its departure_id must equal Booking.departure_id:** CapacityAllocation must be ACTIVE and its departure_id must equal Booking.departure_id; stale/mismatched allocations are excluded and surfaced for integrity review.
- **Skenario:** Only BookingParticipant ACTIVE rows are included in active manifest:** Only BookingParticipant ACTIVE rows are included in active manifest; CANCELLED/FORFEITED participants are excluded.
- **Skenario:** Manifest contains only registered participants and never infers attendance, check-in, present/absent, or actual departure.:** Manifest contains only registered participants and never infers attendance, check-in, present/absent, or actual departure.
- **Skenario:** participantReference is opaque and stable within the authorized response:** participantReference is opaque and stable within the authorized response; no raw NIK, database key, or evidence locator is exposed.
- **Skenario:** bookingReference is a safe business reference and cannot be used as an authorization credential for another endpoint.:** bookingReference is a safe business reference and cannot be used as an authorization credential for another endpoint.
- **Skenario:** fullName is returned only under the manifest permission contract:** fullName is returned only under the manifest permission contract; no additional identity attributes are implicitly included.
- **Skenario:** phoneMasked exposes only the last four digits:** phoneMasked exposes only the last four digits; raw phone requires a separate scoped participant PII use case and audit.
- **Skenario:** Intake completeness is a non-PII allowlisted projection:** Intake completeness is a non-PII allowlisted projection; it never includes NIK, address, health notes, emergency contact, or uploaded evidence.
- **Skenario:** Manifest never includes DOB, gender, NIK/ciphertext, registered address, hiking/SIMAKSI code, emergency-contact data, health/allergy notes, or free-text special notes.:** Manifest never includes DOB, gender, NIK/ciphertext, registered address, hiking/SIMAKSI code, emergency-contact data, health/allergy notes, or free-text special notes.
- **Skenario:** Full identity verification is a separate use case requiring participant.identity.read_full, fresh MFA step-up, reason, Booking/Participant scope, and AuditEvent.:** Full identity verification is a separate use case requiring participant.identity.read_full, fresh MFA step-up, reason, Booking/Participant scope, and AuditEvent.
- **Skenario:** Manifest cache/export/list projections preserve the same field allowlist and cannot be widened by query filters, sorting, or pagination.:** Manifest cache/export/list projections preserve the same field allowlist and cannot be widened by query filters, sorting, or pagination.

### Riwayat Keberangkatan
- **Skenario:** History read requires operations.departure_history.read and authorized Departure scope:** History read requires operations.departure_history.read and authorized Departure scope; another Departure's history cannot be enumerated.
- **Skenario:** History detail lookup verifies the history record belongs to the requested/authorized Departure and does not treat historyId as a credential.:** History detail lookup verifies the history record belongs to the requested/authorized Departure and does not treat historyId as a credential.
- **Skenario:** First finalization is allowed only after Departure reaches a terminal state and the relevant operator-cancellation event/resolutions are terminal.:** First finalization is allowed only after Departure reaches a terminal state and the relevant operator-cancellation event/resolutions are terminal.
- **Skenario:** First finalization creates revision 1 atomically with immutable Departure, product, schedule, Meeting Point, itinerary, roster, Booking, and registered-participant references.:** First finalization creates revision 1 atomically with immutable Departure, product, schedule, Meeting Point, itinerary, roster, Booking, and registered-participant references.
- **Skenario:** History snapshot includes participants ever registered through an allocation on that Departure, including RELEASED allocations from reschedule/cancellation:** History snapshot includes participants ever registered through an allocation on that Departure, including RELEASED allocations from reschedule/cancellation; it does not assert attendance.
- **Skenario:** Participants never allocated to the Departure are excluded:** Participants never allocated to the Departure are excluded; duplicate allocation history resolves to one participant reference under the defined snapshot rule.
- **Skenario:** Snapshot contains opaque participant references and necessary historical display facts only:** Snapshot contains opaque participant references and necessary historical display facts only; it excludes full NIK, identity documents, payment proof, Restricted Evidence, and unnecessary PII.
- **Skenario:** Finalization is a separate Admin action:** Finalization is a separate Admin action; TripExecution complete/abort never creates Departure History automatically.
- **Skenario:** Correction appends revision N+1 with reason, actor, expectedUpdatedAt, Idempotency-Key, step-up, and AuditEvent:** Correction appends revision N+1 with reason, actor, expectedUpdatedAt, Idempotency-Key, step-up, and AuditEvent; prior revisions/snapshots are immutable.
- **Skenario:** Concurrent finalization/correction serializes on Departure/current revision:** Concurrent finalization/correction serializes on Departure/current revision; stale or duplicate requests cannot create duplicate revisions or mixed roster snapshots.

### Akses Bukti Terbatas
- **Skenario:** Restricted Evidence capability is disabled for NUN V1:** Restricted Evidence capability is disabled for NUN V1; KTP upload/intake/search/read routes and permissions are not enabled and are not a Booking prerequisite.
- **Skenario:** An installation may enable generic Restricted Evidence only through explicit policy/configuration and a reviewed storage, retention, Legal Hold, and authorization setup.:** An installation may enable generic Restricted Evidence only through explicit policy/configuration and a reviewed storage, retention, Legal Hold, and authorization setup.
- **Skenario:** Evidence intake requires evidence.intake, an authorized typed subject scope, approved evidence type/purpose, CLEAN scan result, and valid retention provenance:** Evidence intake requires evidence.intake, an authorized typed subject scope, approved evidence type/purpose, CLEAN scan result, and valid retention provenance; client cannot choose arbitrary subject or storage location.
- **Skenario:** Evidence intake cannot create an unscoped record, bind evidence to a different Booking/Participant, or reuse an existing evidence record across subjects.:** Evidence intake cannot create an unscoped record, bind evidence to a different Booking/Participant, or reuse an existing evidence record across subjects.
- **Skenario:** Restricted Evidence search requires evidence.restricted.search and explicit Booking/Participant/Departure scope:** Restricted Evidence search requires evidence.restricted.search and explicit Booking/Participant/Departure scope; name/phone filters additionally require participant.pii.read.
- **Skenario:** Evidence search never accepts NIK as a search key and never returns storage keys, permanent URLs, binary, cross-scope metadata, or evidence belonging to another subject.:** Evidence search never accepts NIK as a search key and never returns storage keys, permanent URLs, binary, cross-scope metadata, or evidence belonging to another subject.
- **Skenario:** Single-record metadata read requires evidence.restricted.metadata.read and subject scope:** Single-record metadata read requires evidence.restricted.metadata.read and subject scope; PII is masked by default and metadata permission does not grant file access.
- **Skenario:** Binary access requires evidence.restricted.file.read, fresh MFA step-up, explicit purpose/reason, subject scope, and AuditEvent:** Binary access requires evidence.restricted.file.read, fresh MFA step-up, explicit purpose/reason, subject scope, and AuditEvent; delivery is short-lived/read-only and no permanent URL is returned.
- **Skenario:** Disclosure requires evidence.disclose, verified recipient and authority/legal-basis reference, explicit scope/purpose, fresh step-up, and durable audit before or atomically with disclosure.:** Disclosure requires evidence.disclose, verified recipient and authority/legal-basis reference, explicit scope/purpose, fresh step-up, and durable audit before or atomically with disclosure.
- **Skenario:** Search, metadata read, file read, and disclosure permissions are independent:** Search, metadata read, file read, and disclosure permissions are independent; one grant never implies another capability.
- **Skenario:** Restricted binary uses encrypted restricted storage and is never delivered through MediaAsset public URL, CMS/Catalog library, public API, or ordinary Finance/Operations response.:** Restricted binary uses encrypted restricted storage and is never delivered through MediaAsset public URL, CMS/Catalog library, public API, or ordinary Finance/Operations response.
- **Skenario:** Retention and Legal Hold apply to Restricted Evidence:** Retention and Legal Hold apply to Restricted Evidence; missing policy/provenance or uncertain hold state blocks destructive action, and historical KTP records are handled only through audited legacy disposition—not new intake.

### Kebijakan Identitas — installation-bound identity policy acceptance
- **Skenario:** Versioned policy binding:** Checkout context and resulting Booking bind the exact installation policy version; later policy edits do not silently reinterpret existing participant identity data or historical Booking snapshots.
- **Skenario:** Allowed document and issuer rules:** Only document types enabled by the installation policy are accepted; required issuer country must be valid ISO 3166-1 alpha-2; unsupported type or missing required issuer is rejected.
- **Skenario:** Generic encrypted identity reference:** Identity reference is stored only as non-empty ciphertext with policy/version provenance; plaintext NIK/passport is never persisted, logged, exposed as a public identifier, or used to infer citizenship.
- **Skenario:** Optional evidence capability:** NUN V1 policy requires no identity evidence and rejects/omits identity upload intent or KTP evidence; a separate installation that explicitly requires generic evidence must bind exactly one approved evidence record to the same participant and Booking without making it a Core checkout dependency.
- **Skenario:** Configurable registered address:** NUN V1 requires encrypted registered address; another installation may omit it when its policy allows. No universal KTP-specific field/constraint or KTP_FRONT deferred-trigger dependency may be reintroduced into Core.

## 11. Data dan lingkungan pengujian

- Gunakan fixture builder yang menghasilkan UUID/reference unik dan relasi valid.
- Jangan menggunakan data peserta/PII nyata pada test; gunakan synthetic values.
- Test secrets dibuat sementara dan tidak pernah dicommit.
- Test environment harus memisahkan database dan storage dari development/production.
- Test cleanup tidak boleh bergantung pada urutan test; gunakan isolated transaction/schema/database sesuai kemampuan test.
- Seed RBAC eksplisit per test; jangan mengandalkan role default implisit.
- Uji multi-tenant tidak diperlukan dalam satu deployment NUN V1; isolasi deployment per klien tetap diuji di deployment/architecture layer.

## 12. Gerbang kualitas CI

Gerbang CI backend wajib mencakup Rush install, Prisma validation/client generation, migration deployment, PostgreSQL schema/catalog assertions, Media Runtime/Team Directory/retention assignment behavior tests, – SQL behavior/concurrency tests, Finance importer fixture, backup runtime checks, lint, build, typecheck, dan test. Formatting hanya menjadi gate bila workflow secara eksplisit menjalankannya. Exact workflow/run evidence dicatat pada Progress Implementasi.

Setiap PR yang mengubah schema wajib menjalankan clean migration dan catalog assertions. Setiap PR use case wajib menjalankan unit/integration tests relevan dan negative authorization. Test yang memerlukan provider eksternal menggunakan deterministic fake/sandbox, bukan live production credential.

Release gate minimum:
1. CI seluruh job hijau.
2. Migration clean deploy/upgrade dan catalog assertions hijau.
3. Critical concurrency suite hijau.
4. Security negative tests dan data leak tests hijau.
5. OpenAPI/API contract tidak drift.
6. Dokumentasi, traceability, lifecycle, serta Progress Implementasi diperbarui.
7. Tidak ada critical/high vulnerability atau exception yang belum disetujui.

## 13. Kriteria pengecualian

Waiver test hanya boleh digunakan bila:
- test tidak dapat dijalankan karena dependency eksternal yang tidak tersedia;
- ada penjelasan risiko, scope, owner, expiry date, dan compensating control;
- tidak mencakup bypass authorization, payment/capacity concurrency, PII/evidence exposure, atau data integrity critical path;
- CI tetap menunjukkan secara eksplisit test mana yang di-waive.

Flaky test tidak boleh diselesaikan dengan retry tanpa diagnosis. Temukan race, isolation leak, time dependency, shared fixture, atau environment instability sebagai root cause.

Dependensi pengujian tingkat schema untuk checkout publik sampai isolasi tujuan media dijelaskan pada [Blueprint Resolusi Schema Gaps V1](../database/DatabaseSchema.md) dan [Kontrak Restricted Evidence dan Checkout Upload](../security/SecuritySpecification.md). Pengujian terkait menjadi wajib setelah setiap migration disetujui dan digabung.

## 14. Rangkaian pengujian keamanan Identity pada PostgreSQL

PostgreSQL identity integration tests harus memakai dua koneksi Prisma independen untuk membuktikan satu matched TOTP counter hanya dapat dikonsumsi satu session secara concurrent, challenge MFA_PENDING yang expired ditolak, dan rate limit account/IP dibagi lintas instance. Suite wajib berjalan dengan `DATABASE_URL` dan PostgreSQL yang sesuai; test yang dilewati tidak dihitung sebagai bukti lulus. Acceptance juga mencakup recovery-code single-use/rotation rollback, Origin middleware, full NestJS/browser route E2E, session revocation lifecycle, serta encryption restore drill sesuai scope.

Acceptance security harus menjalankan mutasi melalui setiap route CrewProfile/CrewRoster dan membuktikan synchronizer-token coverage; Origin policy global bukan pengganti CSRF route guard. Booking checkout, Midtrans webhook, refund policy calculator, dan alokasi pembayaran end-to-end memerlukan runtime test path tersendiri. SQL  harus memeriksa constraint DP tepat 50%; migrasi alokasi peserta SQL probes memeriksa constraint/trigger, invariant alokasi agregat, adjustment/refund reservation, dan snapshot. Uji numerik pembulatan/hari bukan eksekusi algoritme stable largest-remainder, API checkout, atau kalkulator refund. Acceptance route-level juga wajib untuk CMS Page/Team Directory, CMS Media, Catalog Media, , Finance Reconciliation, RefundPayoutException, dan seluruh kelompok mutasi Admin.

## 15. Acceptance keputusan bisnis lintas domain

### 15.1 Refund peserta dan pembatalan sebagian rombongan
- Booking berisi lima peserta dengan pembayaran agregat harus dapat membatalkan satu peserta tanpa mengubah status empat peserta lain.
- ``: dua peserta berbeda mengajukan cancellation request PARTICIPANT bersamaan; keduanya boleh tersimpan dan tidak saling memblokir.
- ``: dua request aktif untuk peserta yang sama ditolak oleh partial UNIQUE; request yang sudah terminal dapat diikuti request baru bila masih eligible.
- ``: scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan pada Booking yang sama; uji race dengan Booking row lock dan kedua urutan kedatangan.
- ``: approval scope PARTICIPANT hanya mengubah peserta sasaran menjadi CANCELLED; Booking/peserta lain tetap aktif. H-3 mengubah peserta terkait menjadi FORFEITED tanpa refund.
- ``: approval scope BOOKING/PARTICIPANT tidak otomatis melepas CapacityAllocation; pelepasan hanya terjadi melalui aksi Admin terpisah dengan permission, alasan, audit, dan idempotency.
- ``: ketika seluruh BookingParticipant menjadi CANCELLED/FORFEITED melalui keputusan participant-level, Booking.status tetap pada status terakhir dan tidak ada workflow penutupan otomatis; manifest kosong untuk Booking tersebut, collectibleBalance nol, gross PaymentObligation/ledger historis tetap immutable, dan CapacityAllocation tidak dilepas/diubah otomatis. Booking hanya menjadi CANCELLED melalui scope BOOKING atau operator Departure cancellation yang sah.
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
- **Skenario:** provider transaction expiry:** sebelum expiry provider yang tervalidasi, worker tidak mengubah Booking, instruction, atau allocation. Setelah Midtrans menyatakan transaksi expired dan Get Status memastikan tidak ada pembayaran sukses sebelum expiry, Booking menjadi EXPIRED, instruction terkait menjadi REVOKED, dan CapacityAllocation ACTIVE menjadi RELEASED dalam satu transaksi. Jika provider tidak memberi expiry, tidak ada TTL lokal 15 menit.
- **Skenario:** exactly-once expiry:** worker diulang atau berjalan paralel; Booking hanya ditransisikan sekali, allocation counter berkurang sekali, serta satu set BookingStatusHistory/AuditEvent/Outbox yang konsisten tercatat.
- **Skenario:** authenticated provider time:** callback yang diterima setelah deadline tetapi memiliki provider transaction timestamp terautentikasi sebelum deadline tidak salah diklasifikasikan sebagai late payment. Jika Booking sudah EXPIRED dan allocation RELEASED, tidak ada reaktivasi atau reacquisition otomatis; kasus direkonsiliasi Admin.
- **Skenario:** genuinely late/ambiguous payment:** timestamp provider setelah deadline atau bukti waktu tidak tepercaya masuk PaymentException/reconciliation; tidak membuat Booking CONFIRMED, tidak mengubah PaymentObligation menjadi PAID, dan tidak mengambil kapasitas kembali otomatis.
- **Skenario:** H-3 participant forfeiture:** pada H-3, hanya BookingParticipant ACTIVE dengan remainingAmount > 0 menjadi FORFEITED; paid-share hangus, unpaid remainder dikeluarkan dari collectibleBalance, peserta yang telah lunas tetap ACTIVE, dan tidak dibuat Refund.
- **Skenario:** idempotency/concurrency:** provider expiry callback/Get Status reconciliation yang berjalan paralel atau berlomba dengan payment verification menghasilkan satu transisi Booking, satu pelepasan allocation, dan satu set history/audit/outbox; H-3 worker yang berjalan paralel atau berlomba dengan cancellation/payment verification menghasilkan satu state peserta yang sah tanpa double forfeiture/refund, dan tidak pernah melepas CapacityAllocation otomatis.
- **Skenario:** provider expiry vs H-3:** expiry instruksi BALANCE mengikuti expiry provider yang dikonfigurasi/terverifikasi; tidak ada TTL 15 menit yang diwariskan. H-3 adalah deadline pelunasan peserta dan tidak boleh diperlakukan sebagai provider transaction expiry.

### 15.3 Reschedule Booking

- Reschedule atas permintaan pelanggan memindahkan seluruh Booking dan semua peserta; pemindahan sebagian peserta tidak didukung V1.
- Maksimal satu pemindahan Departure per Booking; permintaan pelanggan yang diterima setelah batas H-7 sebelum jadwal awal ditolak. RESCHEDULE dari pembatalan operator memakai resolution operator dan batas satu pemindahan yang sama.
- Target harus kompatibel pada product/participation type/capacity unit, menyediakan Meeting Point yang sama, dan memiliki kapasitas.
- Harga, snapshot, dan PaymentObligation tetap; tidak ada charge/refund selisih atau repricing.
- Uji alokasi tujuan lebih dahulu; jika tujuan penuh atau gagal, transaksi rollback dan alokasi asal tetap ACTIVE.
- Uji allocation_sequence 1 untuk alokasi awal dan 2 untuk satu pemindahan; pemindahan kedua ditolak dan tidak membuat sequence ketiga.
- Uji replay idempotency, konflik key sama dengan payload berbeda, dua reschedule bersamaan, dan audit aktor/alasan/Departure asal-tujuan.
- **Skenario:** authorization and command boundary:** hanya Admin dengan booking.reschedule.manage, fresh MFA step-up, reason, dan Idempotency-Key dapat mencatat permintaan pelanggan; pelanggan tidak memiliki endpoint mutasi reschedule langsung.
- **Skenario:** customer policy:** CUSTOMER_REQUEST hanya diterima ketika Departure asal PUBLISHED dan permintaan diterima paling lambat H-7; target harus sesuai product/participation type dan Meeting Point compatibility serta memiliki kapasitas.
- **Skenario:** whole Booking and terminal participants:** semua peserta dan Booking dipindahkan bersama; peserta CANCELLED/FORFEITED tetap terminal dan tidak masuk manifest tujuan; participant_count/capacity snapshot tidak dikurangi.
- **Skenario:** commercial immutability:** harga, BookingPriceSnapshot, refund-policy snapshot, add-on snapshot, dan PaymentObligation tidak berubah; tidak ada biaya tambahan, repricing, atau refund selisih.
- **Skenario:** shared one-time limit:** setelah satu reschedule customer atau operator digunakan, jalur lain tidak dapat melakukan pemindahan kedua; operator path harus berasal dari DepartureCancellationResolution yang sah.
- **Skenario:** rollback and replay:** target penuh, stale source, atau forced failure tidak mengubah Booking/source allocation/counter; replay idempotent mengembalikan hasil pertama dan payload berbeda konflik.

### 15.4 Snapshot komersial Booking
- **Skenario:** Open Trip source snapshot:** saat Open Trip checkout commit, Booking menyimpan product/package, harga efektif, currency, Meeting Point, itinerary, add-on, terms, dan refund-policy snapshot yang berasal dari pilihan/konfigurasi yang tervalidasi pada transaksi tersebut.
- **Skenario:** Private Trip source snapshot:** saat Offer diterima, Booking mengambil nilai komersial dari Offer SENT yang diterima dan membekukan harga, currency, participant_count, Meeting Point, itinerary, line items, terms, dan policy yang disepakati; bukan membaca ulang harga master publik.
- **Skenario:** master revision isolation:** perubahan atau publikasi baru pada Product, PricePackage, MeetingPoint, itinerary, add-on, atau refund policy setelah Booking commit tidak mengubah snapshot Booking yang sudah ada.
- **Skenario:** atomicity and immutability:** kegagalan checkout/Offer acceptance me-rollback Booking, participant, snapshot, PaymentObligation, dan CapacityAllocation bersama-sama; snapshot historis tidak dapat diedit/dihapus melalui Admin API atau mutasi master.
- **Skenario:** participant roster freeze:** setelah Booking commit, tidak ada API/use case untuk menambah, mengganti, atau menghapus BookingParticipant; `participant_count` dan allocation participant snapshot tetap. CANCELLED/FORFEITED hanya mengubah lifecycle/eligibility, bukan participant snapshot, capacity units, atau slot peserta lain.
- Uji source-to-snapshot currency/amount consistency dan pastikan nilai Open Trip serta Private Trip tidak tercampur atau diambil dari source revision yang salah.
### 15.5 Input NIK tanpa unggahan KTP
- Checkout berhasil tanpa file identitas.
- NIK divalidasi sebagai string 16 digit; angka nol di depan tidak hilang.
- NIK disimpan terenkripsi, dimasking pada response/tampilan, dan tidak muncul di log, analytics, tracing, atau error telemetry.
- API/UI tidak menyediakan endpoint, tombol, upload intent, scanner status, atau penyimpanan foto KTP.
- Migration cleanup identitas wajib memastikan tidak ada `TemporaryRestrictedUpload`, guard/trigger KTP_FRONT, atau dependency checkout terhadap KTP evidence.

### 15.6 Integrasi Midtrans
- Sandbox menguji instruksi FULL, DEPOSIT, BALANCE, webhook signature, duplicate/replay, out-of-order, amount/currency mismatch, expiry, dan callback terlambat.
- Browser redirect atau response frontend tidak dapat mengubah status pembayaran.
- Merchant secret tidak pernah muncul di frontend, repository, atau log.
- Metode pembayaran hanya ditampilkan jika aktif pada merchant NUN.
- Refund API yang tidak didukung metode tertentu dialihkan ke payout manual yang tercatat; sistem tidak mengklaim semua refund otomatis.

### 15.7 Acceptance Payment, Finance, lintas domain, dan keamanan deployment

Suite berikut melengkapi acceptance keputusan bisnis lintas domain pada §15 dengan traceability Payment/Finance, skenario lintas domain, serta negative security/deployment-boundary acceptance.

### Rekonsiliasi Pembayaran — Payment source reconciliation skenario penerimaan
- **Skenario:** canonical incoming source:** accept only committed/accepted PaymentTransaction as incoming source; reject PaymentSubmission, raw provider event, PaymentException receipt/application queue as a standalone source, and unapplied receipt. A finalized PaymentExceptionResolution RETURN_FUNDS is accepted only through the separate PAYMENT_EXCEPTION_RETURN source type, never as inflow.
- **Skenario:** canonical outgoing sources:** accept successful RefundPayout for normal refund outflow, VERIFIED RefundPayoutException for exceptional refund cash-out, and finalized PaymentExceptionResolution RETURN_FUNDS for exception-return outflow; reject PENDING/FAILED/UNKNOWN/EXTERNAL_DUPLICATE attempts without a VERIFIED exception, PENDING_REVIEW/REJECTED RefundPayoutException, non-return resolutions, and duplicate counting of linked attempt/source facts.
- **Skenario:** typed source identity:** require exactly one source type/FK pair; reject mismatched type, both FKs, neither FK, missing source, and cross-installation/source scope.
- **Skenario:** statement-line uniqueness:** same provider/account/statement-line tuple cannot be attached to a second source or ReconciliationRecord, including concurrent requests.
- **Skenario:** idempotency and conflict:** identical replay returns first record; same statement-line identity with changed amount/currency/source/payload returns conflict and creates no second match.
- **Skenario:** amount/currency ceiling:** positive amount and matching currency required; partial match allowed; cumulative reconciled amount cannot exceed the selected canonical source amount under its source-row lock: PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, or finalized PaymentExceptionResolution RETURN_FUNDS.
- **Skenario:** discrepancy isolation:** unmatched, duplicate, amount mismatch, date mismatch, or wrong currency creates discrepancy/audit finding only; no PaymentTransaction, RefundPayout, Booking, PaymentObligation, Refund, or cash-recognition mutation.
- **Skenario:** immutable correction:** no update/delete; unmatch/reversal and re-match require explicit new audited/idempotent records and a distinct or formally released statement-line identity.
- **Skenario:** exception return source:** finalized PaymentExceptionResolution RETURN_FUNDS can be selected as the one PAYMENT_EXCEPTION_RETURN source; pending/failed attempts and non-return resolutions are rejected.
- **Skenario:** exception return ceiling:** currency/amount match and cumulative reconciliation ceiling are enforced under resolution source lock.
- **Skenario:** duplicate refund cash-out source:** only VERIFIED RefundPayoutException may be selected as REFUND_PAYOUT_EXCEPTION; PENDING_REVIEW/REJECTED or EXTERNAL_DUPLICATE attempt without verified exception is rejected.
- **Skenario:** duplicate refund cash-out ceiling:** source row and statement-line identity are locked atomically; currency must match and cumulative unreversed matches cannot exceed verified exception amount.
- **Skenario:** full reversal only:** append one immutable reversal for the exact original amount under source/original-match locks; partial, duplicate, stale-scope, or missing reason/evidence/idempotency reversal is rejected.
- **Skenario:** statement-line identity remains reserved:** reversal does not free provider/account/line tuple; rematch requires a new statement-line identity and cannot mutate/delete original.

### Rekonsiliasi Keuangan — Finance reconciliation skenario penerimaan
- **Skenario:** source coverage:** reconciliation list/report distinguishes PaymentTransaction inflows, successful RefundPayout outflows, VERIFIED RefundPayoutException exceptional refund cash-outs, and finalized PaymentException RETURN_FUNDS outflows without treating ReconciliationRecord as cash.
- **Skenario:** exact source binding:** every record binds one and only one canonical source and inherits/validates source currency.
- **Skenario:** statement reference deduplication:** provider + settlement account + statement line is unique and protected against concurrent claims.
- **Skenario:** replay behavior:** exact replay is idempotent; altered payload on same statement identity is a conflict.
- **Skenario:** cumulative source ceiling:** concurrent partial matches cannot exceed the canonical source amount.
- **Skenario:** payout eligibility:** only successful RefundPayout counts; failed/pending attempts never enter outgoing reconciliation or cash totals.
- **Skenario:** exception return outflow:** finalized PaymentExceptionResolution RETURN_FUNDS is a separately labelled outgoing-cash sub-metric; pending/failed return attempts are excluded.
- **Skenario:** exception return reconciliation isolation:** reconciliation match amount is a control metric only and never adds a second cash-out recognition beside its finalized RETURN_FUNDS source.
- **Skenario:** duplicate refund transfer cash-out:** only VERIFIED RefundPayoutException is a typed exceptional refund cash-out source; PENDING_REVIEW/REJECTED and EXTERNAL_DUPLICATE attempt alone are not cash facts; reconciliation is capped by exception amount and separately reported from canonical RefundPayout.
- **Skenario:** exception receipt non-duplication:** PaymentException receipt is not separately counted after application into PaymentTransaction; unresolved exception remains a separate unapplied-receipt measure.
- **Skenario:** no duplicate recognition:** reports count PaymentTransaction, RefundPayout, VERIFIED RefundPayoutException, and finalized exception-return resolution once each in separate cash metrics; never add linked ReconciliationRecord or payout attempt amounts.
- **Skenario:** discrepancy resolution controls:** source/statement mismatch does not mutate facts; any source-domain resolution uses its owning use case, permission, step-up policy, reason, idempotency, and AuditEvent.
- **Skenario:** authorization and audit:** reject cross-source/account scope, unauthorized read/create/reverse, stale/missing required step-up, and missing reason/evidence; audit successful matching, reversal, import, export, and sensitive reference access.
- **Skenario:** reversal accounting:** source ceiling is calculated from unreversed match amounts; a full reversal releases exactly the original amount without creating/removing cash or source facts.
- **Skenario:** import provenance:** system import is workload-only and requires batch/row reference, canonical payload hash, workload identity, and idempotency; missing/partial provenance or Admin invocation is denied. Acceptance harus menyiapkan dedicated importer login pada test environment, mengimpor fixture ternormalisasi, replay batch yang sama secara idempoten, menolak row identity yang sama dengan nominal berubah sebagai idempotency conflict, lalu menjalankan SQL assertions. This does not prove production credential provisioning or a real bank/provider file parser.
- **Skenario:** permanent line identity:** reversal never releases statement-line uniqueness; corrected rematch uses a new line identity.

### Ringkasan Keuangan — Finance overview skenario penerimaan
- **Skenario:** Booking value is not cash:** Booking value uses Booking price snapshot and selected Booking status scope; never label it as revenue or add it to recognized inflow.
- **Skenario:** recognized inflow:** count each committed PaymentTransaction exactly once using received_at; exclude PaymentSubmission, PaymentException receipt, raw provider event, and ReconciliationRecord.
- **Skenario:** successful refund outflow:** count each RefundPayout exactly once using paid_at; exclude Refund requested/approved amount and every non-successful RefundPayoutAttempt state (PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE). Show VERIFIED RefundPayoutException separately using transferred_at and finalized PaymentException RETURN_FUNDS separately using resolved_at; exclude PENDING_REVIEW/REJECTED exceptions and non-finalized return attempts.
- **Skenario:** outstanding obligation:** calculate collectible outstanding as `SUM(BookingParticipant.remainingAmount)` for ACTIVE participants only, scoped to payable Booking/PaymentObligation state. Do not use gross `PaymentObligation.amount_due - committed PaymentTransaction total` after participant CANCELLED/FORFEITED; unpaid terminal-participant shares are not collectible. Keep gross obligation/payment coverage as a separate historical/status fact, exclude terminal/non-payable obligations, and never treat outstanding as cash.
- **Skenario:** expense measure:** sum RECORDED Expense by occurred_at; exclude VOIDED rows and do not include attachment rows as expense facts.
- **Skenario:** FinanceAdjustment separation:** show signed FinanceAdjustment total separately by currency/created_at; do not add it to cash, refund, Expense, Booking value, or outstanding obligation.
- **Skenario:** PaymentException queue:** show count/amount by current status; OPEN/UNDER_REVIEW queue is not cash, and CLOSE_DUPLICATE/CLOSE_INVALID terminal resolutions must not be misclassified as unresolved cash or outflow.
- **Skenario:** currency/date/join safety:** group by currency, apply each metric's own date basis, and aggregate one-to-many sources before joins so allocations/attachments/reconciliation matches cannot multiply source amounts.

### Siklus Biaya — Expense lifecycle skenario penerimaan
- **Skenario:** create validation:** require active category, positive amount, explicit ISO currency, occurred_at, and valid description length; reject inactive/missing category.
- **Skenario:** idempotent creation:** same Idempotency-Key and payload returns the original Expense; changed payload conflicts and creates no duplicate.
- **Skenario:** immutable expense facts:** amount, currency, category, occurred_at, description, creator, and attachment identity cannot be silently edited after creation.
- **Skenario:** one-way void:** only RECORDED may transition to VOIDED; require non-empty reason, actor, timestamp, and fresh step-up per policy.
- **Skenario:** void metadata:** VOIDED requires voided_at, voided_by_user_id, and void_reason; metadata cannot be altered or cleared.
- **Skenario:** concurrent void:** concurrent/replayed void requests produce one terminal void fact and one logical AuditEvent; no second void/re-activation.
- **Skenario:** atomic audit:** if AuditEvent/void persistence fails, the state transition rolls back; unauthorized/missing reason/step-up does not mutate Expense.
- **Skenario:** category history:** deactivating a category blocks new Expense creation but does not alter historical Expense/category snapshots.
- **Skenario:** attachment binding:** attachment must be CLEAN, RESTRICTED, purpose EXPENSE_ATTACHMENT, and claimed once by the exact Expense; cross-Expense reuse is rejected.
- **Skenario:** voided attachment access:** voiding does not expose/reassign attachment; binary read remains separately authorized, scoped, requires fresh MFA step-up and purpose/reason, and is audited; source-specific access remains available for audit while retained.
- **Skenario:** attachment-claim/void race:** concurrent upload-intent claim and void serialize on the Expense row; claim succeeds only if it commits while Expense is RECORDED; after VOIDED, new claim is rejected; a previously claimed attachment remains bound and private.

### Penyesuaian Keuangan — FinanceAdjustment skenario penerimaan
- **Skenario:** signed non-zero amount:** accept positive/negative non-zero amount with explicit currency; reject zero and unsupported precision/range.
- **Skenario:** actor and reason:** require authorized actor and non-empty reason; record immutable created_at and AuditEvent.
- **Skenario:** reporting-only isolation:** adjustment never creates or changes PaymentTransaction, RefundPayout, Refund, Expense, Booking, PaymentException, or ReconciliationRecord and never affects recognized cash/expense totals.
- **Skenario:** source pointer scope:** allowlist `BOOKING`, `PAYMENT_TRANSACTION`, `REFUND`, `REFUND_PAYOUT`, `EXPENSE`, `PAYMENT_EXCEPTION`, `RECONCILIATION_RECORD`; reference_id must exist in its mapped source table in the same isolated client database. `finance.adjustment.create` is installation-scoped in NUN V1; no per-user source ACL. Service and DB trigger reject unsupported/missing sources. This remains a reporting-only pointer, never a write-through FK or source mutation capability.
- **Skenario:** exact reversal:** reversal links original, has exact opposite amount, same currency/reference, and new reason/actor; original row remains immutable.
- **Skenario:** one reversal only:** partial-index/transaction guard rejects second or concurrent reversal for same original.
- **Skenario:** idempotency:** exact replay returns first adjustment; same key with changed payload conflicts.
- **Skenario:** authorization and audit:** reject missing installation permission, missing step-up, and missing reason; each create/reversal writes one atomic AuditEvent with actor, reason, amount/currency, reference, idempotency record, request ID, source IP, and user-agent.
- **Skenario:** concurrent reversal serialization:** lock original FinanceAdjustment before eligibility check; two concurrent reversals yield exactly one immutable opposite row and one AuditEvent; second request returns the existing result only for an exact idempotent replay, otherwise conflicts; no source row is mutated.
- **Skenario:** mandatory idempotency:** reject create/reversal without Idempotency-Key; same key+payload returns the first row, changed payload conflicts; no system-import exemption exists in V1.

### Laporan dan Ekspor Keuangan — Finance reporting/export skenario penerimaan
- **Skenario:** report key/filter allowlist:** reject unknown report keys, unsupported filters, raw SQL/query fragments, and unbounded export requests.
- **Skenario:** metric date basis:** apply each metric's own timestamp independently: Booking.created_at; PaymentTransaction.received_at; RefundPayout.paid_at; RefundPayoutException.transferred_at; PaymentExceptionResolution.resolved_at; PaymentException.received_at/current status; PaymentObligation due-date basis; Expense.occurred_at; FinanceAdjustment.created_at; and ReconciliationRecord.reconciled_at. Export date_basis_snapshot must preserve these definitions.
- **Skenario:** currency isolation:** report groups by currency and never sums unlike currencies or applies implicit FX.
- **Skenario:** no row multiplication:** one-to-many allocations, payout attempts, attachments, exception applications, and reconciliation rows cannot multiply canonical source amounts.
- **Skenario:** consistent snapshot under concurrent void:** multi-query overview/export runs in read-only REPEATABLE READ with one database snapshot and `data_as_of`; a void committed before snapshot start is excluded from RECORDED expenses, while a void committed after snapshot start does not change that export; no report query holds row locks or spans storage I/O.
- **Skenario:** source/metric semantics:** Booking value, outstanding obligations, recognized inflow, refund outflow, Expense, FinanceAdjustment, exception queue, and reconciliation status remain distinct measures.
- **Skenario:** export metadata:** persist actor, report key, normalized filters, date basis, currency, format, row count, created_at, and AuditEvent.
- **Skenario:** export idempotency:** identical request replay returns original export job; changed filters/format under same key conflicts.
- **Skenario:** PII minimization:** default exports omit NIK/full participant identity, evidence binary, provider secrets, and unnecessary personal fields.
- **Skenario:** step-up and download scope:** sensitive export requires policy step-up/approval; download is separately authorized and scoped.
- **Skenario:** audit lifecycle:** audit export creation, approval, generation outcome, and download; failed generation must not leak partial output.

#### Additional  export-job persistence tests
- **Skenario:** persisted export job:** create FinanceReportExportJob with immutable normalized filter/date/currency/report/format snapshot; job status transitions QUEUED→RUNNING→SUCCEEDED/FAILED and expiry is recorded.
- **Skenario:** private artifact lifecycle:** output stored only in private encrypted storage; no public URL; only SUCCEEDED, unexpired, requester/scope-authorized job can issue short-lived download URL; expired/failed/foreign job download is denied and audited.
- **Skenario:** export worker lease/fencing:** parallel workers cannot publish the same job; stale/expired lease owner cannot complete, replace, or expose an artifact after a newer lease is claimed; DB locks are released before storage/query I/O.
- **Skenario:** consistent data snapshot:** generated artifact records `data_as_of` and uses one consistent database snapshot; metric/date/currency definitions match the immutable job request snapshot.
- **Skenario:** requester-only V1 access:** a different user with `finance.report.export` or `finance.report.download` cannot read/download another requester's job absent explicit delegated scope; current permission and tenant/resource scope are rechecked on every status/download request.
- **Skenario:** expiry/download race:** job expiry and download authorization serialize on the job; URL TTL is bounded by remaining job lifetime; expired/imminently expiring jobs cannot issue URL; cleanup failure never restores eligibility.
- **Skenario:** partial artifact cleanup:** generation failure, worker crash, and stale lease cannot expose partial output; orphan object cleanup is idempotent and alertable.
- **Skenario:** permission separation:** `finance.read` does not imply `finance.report.read`, `finance.report.export`, or `finance.report.download`; each endpoint requires its exact capability.
- **Skenario:** export/download split:** `finance.report.export` may create/read only requester- and source-scoped job status; it does not authorize artifact download without `finance.report.download`.
- **Skenario:** download gates:** deny download for missing/stale step-up, foreign requester/resource scope, non-SUCCEEDED job, expired/imminently expiring job, or revoked permission; never reveal storage key/public URL.
- **Skenario:** requester ownership:** V1 export status and download are restricted to the requesting actor; another user cannot gain access solely by holding the same Finance export/download permission. Any future delegation requires explicit grant and resource scope.
- **Skenario:** Finance/source boundary:** Finance read/write permissions cannot verify/resolve Payment, approve/pay refunds, or mutate Booking/Payment/Refund source facts without the separate owning-domain permission and use case.
- **Skenario:** sensitive Finance writes:** Expense void, FinanceAdjustment create/reversal, and reconciliation create reject missing/stale step-up, missing reason/evidence where required, invalid source scope, or missing idempotency; no partial business mutation.
- **Skenario:** audit fail-closed:** required AuditEvent failure rolls back Expense void, FinanceAdjustment, reconciliation create/reverse, export authorization/download audit actions as specified; no unaudited sensitive transition is committed. Export status/download authorization is fail-closed when its required AuditEvent cannot be committed; a URL must not be issued before the authorization audit commits.
- **Skenario:** reconciliation reversal permission:** create permission alone cannot reverse; only `finance.reconciliation.reverse` with fresh step-up, source/account scope, reason, evidence, and idempotency may append a full reversal.
- **Skenario:** participant PII exclusion:** `finance.read`, `finance.expense.read`, dan Finance report permissions tidak mengembalikan nama/kontak/NIK/identitas penuh peserta melalui join Booking/Participant; permintaan field sensitif ditolak atau dihilangkan secara konsisten dan tidak memungkinkan enumeration peserta.
- **Skenario:** expense attachment isolation:** `finance.expense.read` tidak memberi akses binary, storage key, atau signed URL; hanya `finance.expense.attachment.read` dengan exact Expense scope, fresh MFA step-up, purpose/reason, dan AuditEvent yang dapat memberi short-lived read access; status VOIDED tidak menghapus kontrol ini.

### Rangkaian pengujian tambahan lintas domain

### Scheduling, capacity, reschedule, dan operator cancellation
- **Skenario:** active allocation ownership:** setiap allocation ACTIVE harus menunjuk Departure yang sama dengan `Booking.departure_id`; RELEASED allocation boleh menunjuk Departure asal yang berbeda setelah reschedule.
- **Skenario:** counter/ledger atomicity:** alokasi, pelepasan, dan perubahan unit memperbarui `departures.capacity_allocated` dan allocation ledger dalam satu transaksi; forced failure me-rollback keduanya.
- **Skenario:** partial participant cancellation/forfeiture:** `Booking.participant_count` dan allocation snapshot tidak turun otomatis; slot tidak dialihkan ke peserta lain. Capacity unit hanya berubah melalui aksi Admin terotorisasi dan diaudit.
- **Skenario:** capacity reconciliation drift:** rekonsiliasi membandingkan `departures.capacity_allocated` dengan SUM `capacity_units` allocation ACTIVE, memeriksa satu ACTIVE allocation per Booking dan kecocokan `Booking.departure_id`, serta mendeteksi kapasitas di atas total. RELEASED historical allocation tidak dihitung sebagai kapasitas aktif. Mismatch menghasilkan alert/AuditEvent dan tidak diperbaiki otomatis; koreksi hanya melalui use case Admin terkontrol dengan reason, authorization, concurrency guard, dan audit.
- **Skenario:** historical allocation FK:** reschedule memindahkan Booking, menyimpan allocation sequence 1 RELEASED pada Departure asal, dan sequence 2 ACTIVE pada Departure tujuan; FK tidak menolak row historis.
- **Skenario:** target capacity race:** dua Booking/reschedule berebut unit terakhir; tepat satu berhasil dan transaksi gagal tidak mengubah source Booking/allocation/counter; losing target-capacity reservation returns HTTP 409 `CAPACITY_UNAVAILABLE`.
- **Skenario:** opposite lock order:** dua operasi reschedule dengan source/target input terbalik mengunci Departure berdasarkan UUID menaik dan tidak menimbulkan deadlock yang dapat dihindari.
- **Skenario:** stale source:** Booking departure berubah sebelum lock diperoleh; transaksi membaca ulang dan retry aman, tidak melepas allocation yang bukan sumber aktif.
- **Skenario:** one-time limit:** sequence 1→2 berhasil; sequence 3 atau reschedule kedua dari jalur lain ditolak, termasuk operator cancellation resolution; second reschedule returns HTTP 409 `RESCHEDULE_LIMIT_REACHED`.
- **Skenario:** rollback after target reserve:** kegagalan setelah reserve target me-rollback target counter, source release, Booking departure, dan allocation baru.
- **Skenario:** schema upgrade compatibility:** migration forward-only dari supported prior schema menghapus `capacity_allocations_booking_departure_fkey` dan unique index pendukung `bookings_id_departure_id_key`, menghapus `@@unique([id, departure_id])` dari Prisma schema, mempertahankan FK independen Booking/Departure, menolak active-allocation mismatch saat preflight, dan tetap mempertahankan RELEASED allocation historis.
- **Skenario:** source mode guard:** customer reschedule hanya dari Departure PUBLISHED dalam batas H-7; operator resolution hanya dari Departure CANCELLED dengan event/resolution sah dan tanpa H-7 bypass untuk customer flow; incompatible target returns HTTP 422 `RESCHEDULE_TARGET_INCOMPATIBLE`.
- **Skenario:** module ownership:** Booking module menulis `Booking.departure_id`; Scheduling module menulis CapacityAllocation/counter melalui reserve/release command ports; seluruhnya satu transaction context tanpa cross-module direct write.
- **Skenario:** participant terminal-state preservation:** reschedule tidak mereaktivasi BookingParticipant CANCELLED/FORFEITED; participant_count/capacity_units snapshot dibawa sesuai allocation sumber; manifest tujuan tetap mengecualikan peserta terminal.
- **Skenario:** operator cancellation atomic set:** Departure berubah CANCELLED dan satu resolution PENDING dibuat untuk setiap Booking dengan allocation ACTIVE dalam transaksi yang sama; checkout/reschedule paralel terserialisasi oleh lock Departure.
- **Skenario:** pending choice:** resolution PENDING belum memiliki customer_choice/target/decision actor; event tetap OPEN sampai seluruh Booker terdampak memilih.
- **Skenario:** FULL_REFUND release:** Booking menjadi CANCELLED dengan BookingStatusHistory, allocation sumber RELEASED, counter berkurang tepat sekali, refund hanya sebesar dana yang benar-benar diterima; tanpa paid-share tidak dibuat payout sintetis.
- **Skenario:** RESCHEDULE atomicity:** resolution memindahkan allocation dan Booking dengan transaksi reschedule; jika target penuh, allocation sumber tetap ada dan resolution belum dinyatakan selesai; full target leaves resolution PENDING and returns HTTP 409 `RESOLUTION_TARGET_UNAVAILABLE`.
- **Skenario:** event closure:** event tidak dapat RESOLVED sebelum seluruh resolution meninggalkan PENDING dan tidak dapat CLOSED sebelum seluruh resolution terminal.
- **Skenario:** duplicate resolution:** unique `(departure_cancellation_event_id, booking_id)` dan idempotency mencegah resolution ganda saat retry/worker paralel.
- **Skenario:** no customer account:** Booker menyampaikan pilihan melalui kanal NUN; hanya Admin berwenang yang dapat mencatat keputusan, dengan actor/reason/audit. Tidak ada public endpoint, OTP, atau customer login.
- **Skenario:** module ownership:** Scheduling menulis event/resolution/allocation, Booking.CancelByOperator menulis Booking/BookingStatusHistory, dan Payment.CreateOperatorRefunds menulis Refund/source rows melalui command ports; tidak ada cross-module direct write.

### Private Trip Offer acceptance dan expiry race
- **Skenario:** acceptance vs expiry:** acceptance mengevaluasi `valid_until` menggunakan database time di dalam transaksi yang mengunci Request → access grant (bila dipakai) → Offer. Tidak diperlukan expiry worker untuk menandai Offer expired; Offer yang melewati `valid_until` ditolak dan tidak dapat dikonversi. Hanya satu hasil terminal.
- **Skenario:** accepted atomicity:** Departure, Booking, participants, snapshots, PaymentObligation, allocation GROUP, Request CONVERTED, Offer ACCEPTED/accepted_at, access-grant revocation, AuditEvent, dan Outbox commit bersama atau seluruhnya rollback.
- **Skenario:** request scope race:** dua Offer revisions dari Request sama diterima bersamaan; tepat satu accepted/Booking dan partial unique index tetap menjadi pertahanan terakhir.
- **Skenario:** capacity group race:** dua Offer yang berbeda mencoba mengalokasikan unit terakhir pada Departure GROUP yang sama; tepat satu berhasil.
- **Skenario:** immutable commercial snapshot:** perubahan master product/Meeting Point/itinerary setelah SENT tidak mengubah Offer; Booking mengambil nilai persis dari Offer accepted.
- **Skenario:** request closure:** close/cancel Request mencabut grant aktif dan menolak acceptance bersamaan tanpa Booking atau capacity allocation parsial.

### Manifest, execution, dan Departure History
- **Skenario:** active participant filter:** manifest hanya memasukkan Booking CONFIRMED, allocation ACTIVE yang cocok dengan Booking.departure_id, dan BookingParticipant ACTIVE; CANCELLED/FORFEITED tidak ditampilkan.
- **Skenario:** reschedule visibility:** setelah reschedule commit, peserta hilang dari manifest Departure asal dan muncul pada manifest Departure tujuan tanpa duplikasi.
- **Skenario:** participant privacy field allowlist:** manifest/list/export operasi hanya mengembalikan participantReference, bookingReference, fullName, phoneMasked(last 4), dan non-PII intake completeness; DOB, gender, NIK, address, hiking code, emergency contacts, health/allergy notes, dan specialNotes tidak pernah muncul. Full identity memerlukan use case terpisah, permission, fresh MFA step-up, reason, dan AuditEvent.
- **Skenario:** terminal guard:** Admin tidak dapat memfinalisasi Departure History sebelum Departure terminal; untuk operator cancellation, event harus CLOSED dan semua resolution terminal.
- **Skenario:** immutable registration snapshot:** snapshot menyimpan opaque reference peserta yang pernah terdaftar melalui allocation pada Departure tersebut, termasuk allocation RELEASED untuk histori reschedule/cancellation; tidak menyatakan attendance/presence/departed.
- **Skenario:** correction:** koreksi membuat revision baru dengan reason/actor; revision lama dan participant snapshots lama tidak berubah.
- **Skenario:** explicit finalization:** execution complete/abort tidak membuat history otomatis; endpoint Admin finalization membuat revision pertama setelah terminal guard dan snapshot terkunci.
- **Skenario:** concurrent finalize/correction:** expectedUpdatedAt + lock Departure/current revision memastikan hanya satu revision menang; revision lama tidak ditimpa.
- **Skenario:** roster snapshot consistency:** finalisasi mengunci CrewProfile dan DepartureCrewRosterEntry dalam urutan kanonis; perubahan roster paralel tidak menghasilkan snapshot campuran.
- **Skenario:** append-only correction endpoint:** POST `/admin/operations/departures/{departureId}/history/finalize` membuat revision 1 pada finalisasi awal dan revision N+1 pada koreksi; koreksi memerlukan expectedUpdatedAt revision terkini, reason, Idempotency-Key, step-up, dan AuditEvent; revision/participant snapshot lama tidak pernah diubah atau dihapus; replay identik tidak membuat revision ganda.
- **Skenario:** start guard:** TripExecution hanya dapat dibuat sekali untuk Departure PUBLISHED yang benar-benar dimulai; Departure CANCELLED/ABORTED/COMPLETED tidak dapat dimulai.
- **Skenario:** terminal atomicity:** complete/abort mengunci Departure → Booking rows (UUID order) → allocations → BookingParticipant rows → TripExecution; mengubah TripExecution dan Departure ke status terminal serta menulis AuditEvent/Outbox dalam satu transaksi; timestamp server-authoritative. History tidak dibuat otomatis.
- **Skenario:** abort policy gate:** abort hanya mencatat TripExecution/Departure ABORTED; Departure History difinalisasi Admin melalui use case terpisah. Core tidak mengubah Booking/payment/refund/capacity dan tidak menjalankan remedy; penanganan peserta/komersial merupakan SOP internal NUN di luar workflow Core, bukan keputusan yang menunggu konfirmasi.
- **Skenario:** normal completion:** seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED dan masing-masing menghasilkan BookingStatusHistory atomik bersama TripExecution/Departure.
- **Skenario:** start vs operator cancellation:** lock Departure menentukan satu pemenang; setelah TripExecution IN_PROGRESS, pre-trip cancellation ditolak dan jalur ABORTED digunakan; pre-trip cancellation after execution start returns HTTP 409 `DEPARTURE_EXECUTION_ALREADY_STARTED`.
- **Skenario:** module ownership:** Operations menulis TripExecution saja; Scheduling.CompleteDeparture dan Booking.CompleteForDeparture menulis tabel pemiliknya melalui command ports pada transaction context yang sama; BookingStatusHistory dibuat oleh Booking.
- **Skenario:** payment callback vs operator cancellation:** jika cancellation commit lebih dahulu, callback tidak boleh mengonfirmasi Booking/reaktivasi allocation dan receipt masuk exception/reconciliation; jika payment verification commit lebih dahulu, Booking masuk resolution set cancellation.
- **Skenario:** execution start vs operator cancellation:** Departure lock memastikan cancellation atau start yang menang; tidak boleh Departure CANCELLED dengan TripExecution IN_PROGRESS; cancellation after execution has started returns HTTP 409 `DEPARTURE_EXECUTION_ALREADY_STARTED`.
- **Skenario:** offer mutation vs acceptance:** create/revise/send/supersede/withdraw berlomba dengan acceptance; parent Request lock menyerialisasi operasi, acceptance hanya dapat memakai revision SENT yang masih valid, dan tidak ada Booking ganda.
- **Skenario:** Admin withdraw SENT Offer:** withdrawal mengunci parent Request → grant → Offer, memindahkan SENT ke WITHDRAWN tanpa mengubah snapshot komersial; acceptance paralel hanya memiliki satu pemenang dan replay tidak membuat event ganda.
- **Skenario:** multi-refund payout completion:** resolution tetap PROCESSING sampai seluruh Refund yang terikat ke `departure_cancellation_resolution_id` berstatus PAID; event `refund.payout.succeeded.v1` diproses idempoten, event duplikat tidak menyelesaikan ulang resolution.
- **Skenario:** Admin resolution API contract:** event-create endpoint creates the complete PENDING resolution set; decision endpoint addresses `resolutionId`, requires Idempotency-Key + expectedUpdatedAt + fresh step-up, and records offline Booker choice. Target-capacity conflict returns 409 while leaving resolution PENDING; no public resolution route exists; terminal resolution returns HTTP 409 `CANCELLATION_RESOLUTION_NOT_PENDING`; stale expectedUpdatedAt returns HTTP 409 `CANCELLATION_RESOLUTION_STALE`; full target returns HTTP 409 `RESOLUTION_TARGET_UNAVAILABLE`.

### Backup Runtime CLI acceptance

Acceptance CLI `backup:runtime create/verify` harus menjalankan pemeriksaan berikut; ini bukan restore drill atau bukti backup production lengkap.
- **Skenario:** maintenance confirmation:** `create` harus gagal bila `BACKUP_MAINTENANCE_CONFIRMED=true` tidak diset; tidak boleh memulai dump/copy tanpa operator memastikan ingress, API, worker, dan proses tulis dihentikan.
- **Skenario:** safe filesystem preflight:** `create` harus menolak symlink yang menyamar sebagai temporary upload; jangan mengikuti path yang dapat keluar dari root yang diizinkan.
- **Skenario:** encrypted recovery-set contents:** recovery set tidak menyimpan `database.dump` atau `media.tar.gz` plaintext dan harus berisi tepat tiga artifact sesuai manifest.
- **Skenario:** artifact verification:** `verify` memvalidasi HMAC manifest, checksum, AES-GCM authentication, PostgreSQL dump readability via `pg_restore --list`, dan media archive structure via `tar -tzf`; valid set menghasilkan `ARTIFACT_VERIFIED`.
- **Skenario:** tamper/extra-file rejection:** `verify` menolak file plaintext tambahan dan artifact terenkripsi yang checksum/authentication-nya berubah; tidak mengubah recovery set menjadi valid dengan mengabaikan extra/tampered content.

Batas bukti: CLI checks tidak menjalankan restore ke database production, tidak membuktikan backup set atomik lintas PostgreSQL/filesystem, scheduler/off-site/PITR, atau restore drill; semua itu tetap deployment gates pada [Operasional Runtime](../runtime/RuntimeOperations.md). Exact CI/run evidence dicatat pada Progress Implementasi.

### Retention cross-domain skenario penerimaan
- **Skenario:** participant with immutable finance references:** saat Participant telah jatuh tempo tetapi masih direferensikan PaymentTransactionParticipantAllocation/Refund/history, worker melakukan ANONYMIZE terhadap atribut PII yang disetujui, mempertahankan row/FK opaque minimum, tidak menghapus ledger atau fakta uang, dan melepas RetentionSubject source pointer hanya setelah commit.
- **Skenario:** hard-delete dependency gate:** DELETE ditolak/fail-closed jika masih ada FK, ledger, history, financial source, media association, atau Legal Hold yang memerlukan row; tidak ada cascade deletion.
- **Skenario:** booking financial preservation:** erasure PII Booking tidak mengubah BookingPriceSnapshot, PaymentObligation/Transaction, participant allocation, Refund/Payout, Expense, FinanceAdjustment, atau ReconciliationRecord yang wajib dipertahankan.
- **Skenario:** purpose-aware asset retention:** MediaAsset memiliki RetentionAssignment kategori/purpose; asset yang masih dipakai published revision atau sumber Finance yang masih wajib disimpan tidak dihapus; setiap object version/variant/cache/index target diproses idempoten dan Legal Hold direcheck.
- **Skenario:** independent financial evidence retention:** anonymization Participant tidak menghapus bukti pembayaran/refund/Expense yang terikat sumber keuangan; bukti tetap private dan mengikuti policy sumber Finance yang disetujui.
- **Finance evidence eligibility and archive gate (ringkasan):** `REFUND_PROOF`/`EXPENSE_ATTACHMENT` tidak menjadi due berdasarkan upload time atau sekadar Expense VOIDED/payout terminal; tanpa approved source policy dan trusted Finance/Payment eligibility event worker no-action/quarantine. Finance source FKs tetap menunjuk MediaAsset metadata tombstone dan tidak pernah diputus; hanya binary asli boleh dihapus setelah private archive VERIFIED dan typed source map lengkap. Acceptance ID kanonis dan seluruh detail berada pada definisi  di bawah.
- **Skenario:** restore quarantine for deletion uncertainty:** restore dari backup yang mungkin mendahului erasure/anonymization wajib quarantine/non-public; jika status deletion tidak dapat dibuktikan dari sumber tepercaya, data/target terkait tidak boleh dipublikasikan atau diproses sampai operator menyelesaikan review.
- **Skenario:** backup expiry boundary:** worker tidak mengklaim immediate purge dari immutable backup; backup/version mengikuti expiry schedule yang disetujui. Tanpa deletion journal independen, V1 tidak menjamin tombstone pasca-backup akan tersedia setelah restore lama; batas ini harus dicatat dalam restore evidence.
- **Skenario:** stale Outbox completion after restore:** Outbox target berstatus PROCESSED pada snapshot tidak membuktikan target eksternal saat ini bersih. Operator melakukan provider/target lookup sebelum replay; ambiguous outcome ditahan untuk manual reconciliation dan tidak boleh blind replay atau duplicate side effect.
- **Skenario:** split-point restore reconciliation:** bila database dan Media Storage dipulihkan dari titik waktu berbeda, layanan tetap quarantine sampai tiap object/version, source association, deletion latch, Legal Hold, dan external target diverifikasi. Target gagal/ambigu tetap tertahan; tidak ada automatic tombstone replay guarantee.
- **Skenario:** restore quarantine without RCJ:** restore database/media snapshot yang lebih lama wajib menutup public/Admin authentication dan destructive workers sampai operator menyelesaikan verification checklist. Tidak ada klaim bahwa perubahan pasca-backup dapat direkonstruksi otomatis.
- **Skenario:** Legal Hold manual reconciliation:** operator memeriksa Legal Hold state dari sumber tepercaya di luar snapshot bila tersedia. Jika ada subject/hold yang tidak dapat dipastikan, destructive retention/media action tetap OFF dan subject terkait dipertahankan; jika cakupan hold tidak diketahui, seluruh destructive worker tetap OFF sampai review selesai.
- **Skenario:** retention action reconciliation:** status RetentionAssignment dari snapshot tidak menjadi bukti bahwa tindakan pasca-backup telah selesai. Operator memeriksa policy, provenance, target, dan Legal Hold sebelum melanjutkan; ambiguous assignment tetap tertahan dan tidak di-replay otomatis.
- **Skenario:** AuditEvent restore limitation:** AuditEvent yang ada pada restored DB diverifikasi integritas internalnya, tetapi tidak dianggap bukti lengkap aktivitas setelah backup point. Jika external trusted audit source tersedia, bandingkan; jika tidak, dokumentasikan gap dan jangan mengklaim completeness.
- **Skenario:** Outbox/provider reconciliation:** Outbox command dan provider/target state diperiksa sebelum consumer diaktifkan. PROCESSED dari snapshot tidak membuktikan target saat ini bersih; ambiguous outcome ditahan untuk lookup/manual reconciliation, tanpa blind replay atau duplicate side effect.
- **Skenario:** destructive-operation release gate:** Legal Hold/erasure/retention dan media deletion worker tetap OFF sampai operator memverifikasi status yang relevan, split-point DB/media, target object versions, dan provider outcomes. Tanpa sumber tepercaya, quarantine/hold dipertahankan; tidak ada write-ahead journal guarantee.
- **Skenario:** calendar-month minimum:** NUN participant operational archive policy stores duration as `12 MONTH`; due date is computed with PostgreSQL calendar arithmetic from TripExecution COMPLETED/approved trip-completion event, not `365 DAY`. Leap-year/month-end behavior is deterministic; cancelled/no-trip/ABORTED lifecycle has no inferred start and remains no-action until its event mapping is defined.
- **Skenario:** legacy duration backfill fail-closed:** positive legacy `retention_days` maps exactly to canonical value + `DAY`; NULL/0/invalid duration on an ACTIVE policy is quarantined and blocks worker activation until explicit correction/retirement; migration reports migrated, retained, quarantined, and manually resolved counts; never infer 1 day or silently activate.
- **Skenario:** verified access request:** a request received through official NUN email/WhatsApp is identity-verified; Admin can export only the matching Booking/Participant allowlisted data under scoped permission, with private delivery and AuditEvent; no global participant search/export.
- **Skenario:** deletion request review:** after-trip erasure request checks 12-month operational minimum, category-specific policy/basis, Legal Hold, financial/FK dependencies, and audit obligations; only eligible categories proceed through trusted RetentionAssignment worker. No direct SQL/admin hard-delete or deletion of immutable financial facts.
- **Skenario:** privacy notice and contact readiness:** checkout stores the immutable combined attestation/Privacy Notice version in `attestation_text_version` and Booker acknowledgment timestamp in `data_attested_at`; public privacy contact uses only verified NUN email/WhatsApp values, and go-live fails readiness if contact channels are placeholders or unavailable.
- **Skenario:** access export minimization:** verified request can export only allowlisted data for the exact Booking/Participant scope; no global/bulk search, persistent public URL, cache/log PII, or unauthorized NIK. Full NIK requires the separate full-identity permission and fresh MFA step-up.
- **Skenario:** erasure review is not deletion:** Admin review records per-category disposition only; active Legal Hold, missing/invalid policy or assignment, unexpired 12 MONTH minimum, and financial/FK dependency produce RETAIN/DEFERRED/no-action. No Admin direct delete or assignment mutation; immutable Payment/Refund/Finance facts remain.
- **Skenario:** privacy field non-disclosure:** participant PII is absent from Finance joins/reports, manifest, Departure History, ordinary logs/AuditEvent, and Outbox payloads except the exact documented minimal allowlists; NIK/full identity is never returned without the dedicated permission, fresh MFA step-up, reason, and audited Booking/Participant scope.

-  — Finance evidence eligibility, verified archive, and hold-safe cleanup: (1) no eligibility from upload time, Expense VOIDED, or payout terminal alone; require approved source policy plus trusted Finance/Payment lifecycle event and provenance; absent/ambiguous source event is quarantine/no-action; (2) enumerate every live FK consumer of the MediaAsset and require exact equality with append-only typed finance_evidence_archive_sources rows for RefundPayout, RefundPayoutException, PaymentExceptionResolution, and Expense; unknown consumer blocks; (3) copy only exact pinned source object version into private encrypted archive; verify SHA-256, byte length, MIME, archive object version, encryption-key reference, and readability before VERIFIED; mismatch/timeout is QUARANTINED/no-action; (4) source Finance FKs and source facts remain unchanged; MediaAsset row remains as non-deliverable metadata tombstone and archive lookup is by MediaAsset ID; (5) only after archive VERIFIED and typed source map complete may the original binary be deleted; storage_deleted_at only after exact source-version absence is confirmed; (6) RetentionSubject MEDIA_ASSET pointer detachment is separate from Finance FKs and occurs only after archive + source mapping commit; (7) Legal Hold insertion and worker reservation use RetentionSubject → LegalHoldSubject → LegalHoldCase lock order; active or uncertain hold, including unresolved legacy mapping, blocks archive cleanup/detachment/deletion and keeps both copies; recheck after external I/O and before each target; (8) no external I/O under DB locks; idempotent retries cannot overwrite a verified archive or switch source version; (9) archive and source mapping remain append-only and private; no public URL, PII in Outbox/AuditEvent, or binary through Finance report/export; (10) assert no mutation/deletion of PaymentTransaction, Refund, RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense, FinanceAdjustment, ReconciliationRecord, or immutable Departure History.
-  — Legal Hold race and restore reconciliation: hold committed before worker reservation blocks the destructive target; hold created while archive copy is in flight is observed at the post-copy recheck and preserves source + archive; hold present before RetentionSubject detachment prevents detachment; hold present before source-object deletion prevents deletion; hold/legacy mapping uncertainty is fail-closed. Restore from backup must preserve archive metadata, typed source mappings, tombstones and holds, then reconcile archive/source versions before traffic. -  extension — archive restore consistency: restore split-points (DB before/after archive metadata commit; object storage before/after archive copy/delete) under quarantine. Reconcile archive metadata, typed source mappings, MediaAsset tombstone/storage_deleted_at, source object version, archive object version/checksum/length/MIME, and Legal Hold before traffic. If DB says VERIFIED but archive object is missing/mismatched, or storage has archive without committed metadata/source map, keep Finance proof read unavailable and quarantine; never infer VERIFIED or delete a remaining copy. If original binary reappears from backup after tombstone, deny direct delivery and reapply the tombstone while retaining a valid archive. Preserve archive and source when Legal Hold is active/uncertain; do not resume destructive work until hold and provenance are reconciled.

-  — archive-backed Finance proof read authorization: for each typed source (RefundPayout, RefundPayoutException, PaymentExceptionResolution return-funds, Expense), prove the existing source-specific permission and exact source scope resolve the MediaAsset ID and serve either the pinned live object or VERIFIED archive; no new archive permission/endpoint. Fresh MFA, purpose/reason, and AuditEvent are mandatory for all four, including Expense. Deny wrong-source/tenant/resource scope, missing permission, stale step-up, missing reason, absent/quarantined/unverified/mismatched archive, and tombstoned source without VERIFIED archive. Response/audit must not expose storage key, archive locator, permanent/public URL, raw binary in metadata, or PII; finance reports/exports remain binary-free. Verify the same source row and FK before/after read, and assert no source fact mutation.

-  — archive generation and source identity integrity: allow multiple immutable generations for one MediaAsset without overwriting prior bytes/metadata; enforce unique (media_asset_id, archive_generation), monotonic generation, terminal VERIFIED/QUARANTINED, and deterministic highest VERIFIED generation selection for the exact pinned source version. Reject source-version mismatch, ambiguous generation, archive/source MediaAsset mismatch, wrong typed source FK, duplicate mapping within one generation, mapping update/delete, and VERIFIED transition with incomplete/extra/unknown live source consumers.
-  — Finance source association vs archive cleanup race: concurrent RefundPayout/RefundPayoutException/PaymentExceptionResolution/Expense attachment association and archive reservation serialize on MediaAsset FOR UPDATE. If association commits first it must appear in complete source map; if reservation commits first the association must reject delete_reserved_at/storage_deleted_at. Verify source aggregate → MediaAsset lock order, archive worker does not lock source aggregates, no deadlock, no association can commit after the mapping snapshot, and Finance source facts/FKs remain immutable.

- ** refinement — asset-wide reservation latch:** prove the worker atomically sets MediaAsset.storage_delete_reserved_at under MediaAsset FOR UPDATE before source-map snapshot/Outbox commit; every Finance/CMS/Catalog association or claim checks this latch plus storage_deleted_at under the same row lock. MediaAssetUploadIntent.delete_reserved_at remains intent-local and cannot substitute for the asset-wide latch. Reservation cannot be cancelled after commit; storage_delete_started_at is set after final serialized hold/dependency check and immediately before first destructive provider request, then remains immutable through retry/restore.
- **Skenario:** unified lifecycle lock order and irreversible delete boundary:** concurrently exercise upload completion, claim, revoke, CMS/Catalog association, orphan cleanup, Finance archive, and Legal Hold create/release. Assert canonical lock order; no worker locks source aggregate rows in reverse order; hold committed before storage_delete_started_at blocks deletion; hold during archive copy preserves both copies; reservation cannot be cancelled after commit; retries and restore retain asset-wide latch/start marker; exact pinned-version absence is required before tombstone completion.
- **Skenario:** API reservation enforcement:** concurrently race upload completion, CMS/Catalog revision attach/publish, MakeMediaPublic, Finance proof claim, and archive/orphan reservation. Every writer rechecks all three asset-wide fields under MediaAsset FOR UPDATE; whichever reservation commits first blocks later writes. No endpoint can clear a deletion latch or expose storage identifiers.
- **Skenario:** Outbox command integrity:** assert each orphan/archive/original-delete reservation and its versioned Outbox event commit atomically; payloads contain opaque IDs only; worker reloads authoritative scope/version/hold/source-map from DB; duplicate delivery is idempotent; stale fencing token cannot complete; retry/dead-letter/replay cannot clear latches or bypass guards.
- **Skenario:** proof read during archive/delete phases:** before delete-start, only exact pinned live object may be read; once delete-start exists, only VERIFIED archive matching the same source version may be read; absent/mismatched archive fails closed; after tombstone no live fallback. Verify all four typed Finance sources with their existing permissions/MFA/reason/AuditEvent and no mutation/PII/storage locator exposure.

### API security dan deployment-boundary acceptance

### Trusted proxy dan canonical host

-  — Direct client spoofing: forged Forwarded/X-Forwarded-* tidak dapat mengubah client IP, scheme, host, secure-cookie decision, redirect, rate-limit identity, atau audit request context.
-  — Trusted proxy chain: `TRUST_PROXY` adalah satu-satunya konfigurasi yang didukung (default trust zero); `TRUSTED_PROXY_HOPS` tidak didukung dan harus ditolak oleh deployment config validation, bukan dipakai sebagai fallback. Hanya peer/hop/CIDR yang dikonfigurasi dapat memasok forwarded metadata; malformed value/chain, extra hop, wrong peer, boolean true/trust-all, atau direct-to-app path fail closed.
-  — Host/origin allowlist: unknown Host, forwarded host, scheme downgrade, dan unregistered Origin ditolak; configured per-installation canonical host tetap authoritative.
-  — TLS/cookie edge: production cookie Secure/HttpOnly/host-only/SameSite dan HTTPS redirect diverifikasi di reverse-proxy topology nyata; direct backend exposure tidak dapat bypass edge policy.

### CSRF dan browser session

-  — Session synchronizer token: unsafe cookie-authenticated methods memerlukan `X-CSRF-Token` HMAC-SHA-256 yang terikat pada nama + raw session cookie, memakai `CSRF_HMAC_KEY` per installation; production startup menolak key missing/invalid; token no-store, tidak di URL/body/query/log, constant-time compare. Uji issuance dari `POST /auth/login` dan `GET /auth/me`; MFA promotion/session rotation harus menghasilkan token baru; missing/invalid/expired/other-session token ditolak; rotasi key membatalkan token lama tanpa mencabut session. Coverage Admin wajib mencakup `POST /admin/crew`, `PUT /admin/crew/{crewProfileId}`, `POST /admin/crew/{crewProfileId}/deactivate`, `POST /admin/operations/departures/{departureId}/crew-roster`, `PUT /admin/operations/departures/{departureId}/crew-roster/{entryId}`, dan `DELETE /admin/operations/departures/{departureId}/crew-roster/{entryId}`, `POST /admin/finance/expenses/{expenseId}/void`, `POST /admin/finance/adjustments`, `POST /admin/payment-exceptions/{exceptionId}/return-payout-attempts`, `POST /admin/payment-exception-return-payout-attempts/{attemptId}/unknown`, `POST /admin/payment-exception-return-payout-attempts/{attemptId}/fail`, `POST /admin/payment-exception-return-payout-attempts/{attemptId}/succeed`, dan `POST /admin/payment-exceptions/{exceptionId}/resolutions`. Untuk setiap route, uji token missing/invalid/expired/other-session ditolak dan token valid diterima bersama Origin sah. Setiap route wajib memasang synchronizer-token guard dan memiliki positive/negative route-level HTTP/browser tests; Origin middleware saja bukan synchronizer-token. Public capability cookie tidak tercakup oleh session guard saat ini; lihat .
-  — Login-CSRF: `POST /auth/login` dan bootstrap tanpa cookie authority memakai exact Origin/Referer (Origin malformed/non-allowlisted tidak boleh diselamatkan Referer); login response menerbitkan token untuk full/MFA_PENDING cookie. MFA verify/recovery wajib token challenge dan response sukses merotasi session cookie + token; `GET /auth/me` memulihkan token no-store setelah reload. Logout, enrollment, recovery rotation, password change, dan step-up memerlukan token full-session. Invitation/password-reset token-bound flows memakai exact Origin + single-use operation token/rate limit tanpa synchronizer token; cross-site attempts ditolak.
-  — Public capability synchronizer token: sebelum Open Trip checkout-context atau PrivateTripRequest capability runtime diaktifkan, implementasikan token service/guard yang benar-benar terikat pada capability cookie/authority (bukan session-only `CsrfGuard`). Target issuance: Open Trip context bootstrap mengembalikan context cookie + token; PrivateTripRequest create bootstrap mengembalikan Request grant + token; `GET /public/private-trip-requests/current` mengembalikan token no-store untuk reload. Checkout-context creation/accept/decline memakai Request-grant-bound token; accept juga memerlukan Offer-bound checkout context. Missing/invalid/expired/other-capability token dan cookie dari Request/Booking/context lain ditolak; conversion mencabut Request grant dan Booking grant V1 tetap read-only. Implementasi dan browser tests wajib tersedia sebelum public capability mutation dirilis.
-  — No state-changing safe method: GET/HEAD/OPTIONS tidak memiliki side effect; SameSite dan Fetch Metadata hanya defense-in-depth. CSRF/Origin enforcement berlaku pada browser cookie/capability routes; machine-to-machine callback tidak masuk jalur ini dan wajib memakai provider authentication tersendiri.

### Workload dan provider identity

-  — Worker separation: setiap workload class memiliki authenticated principal berbeda per instalasi/environment; principal berasal dari trusted bootstrap/platform identity (mTLS atau signed short-lived audience-bound credential untuk lintas proses). Admin session, browser cookie, queue payload, actor_reference, dan caller-supplied identity header tidak dapat mengautentikasi worker.
-  — Audience/action scope: wrong audience, unknown workload, revoked/expired credential, wrong environment, atau unauthorized command/resource ditolak dan diaudit tanpa processing.
-  — Least privilege: worker database dan secret-manager grants dibatasi pada job; satu worker tidak dapat memanggil privileged operation milik worker lain.
-  — Callback boundary: endpoint, credential, merchant/environment, adapter actor, inbox, dan idempotency namespace terikat per instalasi; HTTPS-only, signature-verified constant-time, dan payload tidak dapat menetapkan installation/tenant/resource/internal status. Callback POST tanpa Origin/Referer hanya dapat melewati browser-origin middleware pada exact machine-to-machine route allowlist dan hanya diterima setelah signature/merchant/environment verification; invalid signature tetap ditolak.
-  — Callback replay/collision: stale/replayed/duplicate events idempotent; provider identity sama dengan canonical payload berbeda dikarantina dan memicu security alert.
-  — Callback secret rotation: active/overlap secret behavior eksplisit; secret lama ditolak setelah revoke/cutover; secret tidak muncul di log/audit/error/artifact.
-  — Callback network independence: source IP allowlist bukan authentication factor; forged callback tanpa signature valid ditolak dari IP mana pun. Callback sah tanpa Origin/Referer tetap harus lolos signature/merchant binding; broad Origin middleware bypass tidak diperbolehkan.

### Installation dan resource isolation

-  — Installation context berasal dari trusted deployment/database binding; client tenantId/installationId/Host/Forwarded/X-Forwarded-* atau header lain tidak dapat memilih installation lain; edge proxy strips/replaces forwarded headers.
-  — Two-installation isolation: synthetic clients A/B memiliki backend, DB, secrets, provider credentials, storage namespace, dan backup terpisah; credential/object reference A tidak dapat membaca/menulis B.
-  — In-installation ownership: UUID/resource IDs dari Booking/Departure/Finance/CMS scope lain ditolak tanpa enumeration atau side effect.
-  — Provider callback binding: order/reference hanya dicari dalam installation dan merchant terkonfigurasi; cross-installation reference dan wrong merchant/environment ditolak.
-  — Worker installation binding: workload identity dan job payload terikat satu installation/environment; cross-installation event replay ditolak.
-  — Backup/restore boundary: restore satu installation tidak mengekspos atau memutasi DB, Media Storage, off-site backup, backup encryption keys, atau sessions installation lain; proses restore tidak boleh memakai backup artifact/credential lintas instalasi.

## 16. Acceptance Booking, Private Trip, Scheduling, dan Payment

Skenario berikut melengkapi test family yang dirujuk oleh Data Traceability tetapi sebelumnya belum dinyatakan sebagai acceptance ID eksplisit. Skenario generic manual-payment hanya berlaku untuk instalasi yang mengaktifkannya; seluruhnya nonaktif untuk NUN V1 Midtrans. Skenario ini adalah spesifikasi, bukan klaim bahwa runtime test telah dieksekusi.

### Open Trip checkout context
- **Skenario:** Context Open Trip hanya diterbitkan untuk Departure PUBLISHED dan booking window aktif:** Context Open Trip hanya diterbitkan untuk Departure PUBLISHED dan booking window aktif; product/package/Meeting Point/itinerary harus kompatibel.
- **Skenario:** Context menyimpan installation, target type/ID, expiry, dan slot count:** Context menyimpan installation, target type/ID, expiry, dan slot count; client tidak dapat mengganti target atau jumlah slot setelah penerbitan.
- **Skenario:** Context expired, revoked, completed, atau target tidak lagi eligible menolak checkout tanpa membuat Booking.:** Context expired, revoked, completed, atau target tidak lagi eligible menolak checkout tanpa membuat Booking.
- **Skenario:** Context Private Trip hanya terikat pada Offer SENT tertentu:** Context Private Trip hanya terikat pada Offer SENT tertentu; context Offer lain atau Open Trip tidak dapat dipertukarkan.
- **Skenario:** Slot participant dibuat server-side dengan ID stabil:** Slot participant dibuat server-side dengan ID stabil; duplicate, missing, foreign-context, atau consumed slot ditolak.
- **Skenario:** Cookie context opaque, HttpOnly, Secure, SameSite sesuai kontrak:** Cookie context opaque, HttpOnly, Secure, SameSite sesuai kontrak; token mentah tidak disimpan dan tidak masuk log.
- **Skenario:** GET context/current hanya mengungkap state minimum milik cookie yang benar:** GET context/current hanya mengungkap state minimum milik cookie yang benar; tanpa cookie atau cookie lain ditolak aman.
- **Skenario:** Origin/CSRF bootstrap dan mutasi mengikuti API edge contract:** Origin/CSRF bootstrap dan mutasi mengikuti API edge contract; Origin palsu dan Referer fallback yang tidak sah ditolak.
- **Skenario:** Jumlah peserta harus sama dengan slot yang dialokasikan:** Jumlah peserta harus sama dengan slot yang dialokasikan; client tidak dapat menambah/mengurangi slot pada submission.
- **Skenario:** Checkout hanya menerima satu Booker attestation yang mencakup seluruh peserta:** Checkout hanya menerima satu Booker attestation yang mencakup seluruh peserta; timestamp dan text version dibuat server-side.
- **Skenario:** Idempotency key sama dan payload sama mengembalikan hasil pertama:** Idempotency key sama dan payload sama mengembalikan hasil pertama; payload berbeda menghasilkan conflict; changed canonical payload returns HTTP 409 `IDEMPOTENCY_CONFLICT`.
- **Skenario:** Concurrent checkout untuk context/key yang sama menghasilkan satu Booking dan satu CapacityAllocation.:** Concurrent checkout untuk context/key yang sama menghasilkan satu Booking dan satu CapacityAllocation.
- **Skenario:** DB failure pada tahap participant/snapshot/payment obligation/history/audit/outbox mengembalikan seluruh transaksi tanpa state parsial.:** DB failure pada tahap participant/snapshot/payment obligation/history/audit/outbox mengembalikan seluruh transaksi tanpa state parsial.
- **Skenario:** Checkout context credential separation:** Context ID is a locator, not a credential; cookie authority is host-only Secure/HttpOnly, raw cookie secret is never returned in JSON/URL/log, and CSRF token is returned only through the documented no-store bootstrap and bound to the correct cookie/grant.

### Participant checkout dan NIK
- **Skenario:** Setiap slot peserta harus memiliki tepat satu participant payload:** Setiap slot peserta harus memiliki tepat satu participant payload; duplicate/missing slot ditolak.
- **Skenario:** Urutan kartu frontend tidak mengubah slot identity:** Urutan kartu frontend tidak mengubah slot identity; mapping server memakai slot ID, bukan array index.
- **Skenario:** Field wajib peserta divalidasi server-side dan normalisasi tidak mengubah identitas secara ambigu.:** Field wajib peserta divalidasi server-side dan normalisasi tidak mengubah identitas secara ambigu.
- **Skenario:** Nama, tanggal lahir, gender, kontak, alamat, dan data lain hanya disimpan sesuai field contract:** Nama, tanggal lahir, gender, kontak, alamat, dan data lain hanya disimpan sesuai field contract; field tak dikenal ditolak/diabaikan sesuai schema policy.
- **Skenario:** NIK wajib berupa string 16 digit:** NIK wajib berupa string 16 digit; leading zero dipertahankan dan numeric JSON ditolak.
- **Skenario:** NIK dienkripsi sebelum persistence:** NIK dienkripsi sebelum persistence; response hanya masked value sesuai permission dan purpose.
- **Skenario:** NIK plaintext tidak muncul di log, trace, analytics, AuditEvent, Outbox, error, atau telemetry.:** NIK plaintext tidak muncul di log, trace, analytics, AuditEvent, Outbox, error, atau telemetry.
- **Skenario:** Checkout tidak menerima upload KTP, file identity, media intent, scanner result, atau RestrictedEvidence identity.:** Checkout tidak menerima upload KTP, file identity, media intent, scanner result, atau RestrictedEvidence identity.
- **Skenario:** Attestation Booker tunggal berlaku untuk semua peserta dan versi teks disimpan immutable.:** Attestation Booker tunggal berlaku untuk semua peserta dan versi teks disimpan immutable.
- **Skenario:** Semua participant rows, checkout slot claims, snapshots, obligation, allocation, idempotency, history, audit, dan outbox commit atomik.:** Semua participant rows, checkout slot claims, snapshots, obligation, allocation, idempotency, history, audit, dan outbox commit atomik.
- **Skenario:** Batas usia minimum 17 tahun dihitung server-side pada waktu checkout:** Usia di bawah 17 tahun ditolak; usia 17 tahun atau lebih diterima berdasarkan tanggal lahir dan waktu server yang tepercaya, bukan usia/pernyataan dari client.

### Booker access grant
- **Skenario:** Grant hanya diterbitkan setelah Booking berhasil dan terkait tepat satu Booking serta installation.:** Grant hanya diterbitkan setelah Booking berhasil dan terkait tepat satu Booking serta installation.
- **Skenario:** Grant secret opaque ditampilkan satu kali:** Grant secret opaque ditampilkan satu kali; hanya hash disimpan dan token tidak dicatat pada log/audit.
- **Skenario:** Cookie Booking A hanya dapat membaca Booking A:** Cookie Booking A hanya dapat membaca Booking A; reference Booking B tidak memperluas scope.
- **Skenario:** Grant revoked/expired/rotated tidak dapat digunakan:** Grant revoked/expired/rotated tidak dapat digunakan; replay dan cross-installation access ditolak.

### NIK privacy and encryption
- **Skenario:** NIK menerima tepat 16 digit ASCII:** NIK menerima tepat 16 digit ASCII; whitespace, separator, huruf, Unicode lookalike, dan panjang lain ditolak.
- **Skenario:** Leading zero dipertahankan pada validasi, enkripsi, dekripsi terotorisasi, dan tampilan masked.:** Leading zero dipertahankan pada validasi, enkripsi, dekripsi terotorisasi, dan tampilan masked.
- **Skenario:** Ciphertext disimpan dengan key version/nonce/tag yang dibutuhkan dan tidak ada fallback plaintext.:** Ciphertext disimpan dengan key version/nonce/tag yang dibutuhkan dan tidak ada fallback plaintext.
- **Skenario:** Encryption key tidak tersedia untuk frontend/client:** Encryption key tidak tersedia untuk frontend/client; rotasi key mempertahankan kemampuan dekripsi terotorisasi dan audit.
- **Skenario:** Response publik/Booker hanya menampilkan masked NIK:** Response publik/Booker hanya menampilkan masked NIK; full NIK tidak dikembalikan pada list/detail standar.
- **Skenario:** Full NIK read memerlukan permission, resource scope, fresh step-up bila ditentukan, purpose/reason, dan AuditEvent.:** Full NIK read memerlukan permission, resource scope, fresh step-up bila ditentukan, purpose/reason, dan AuditEvent.
- **Skenario:** Search/filter/export/report tidak menerima atau mengeluarkan full NIK:** Search/filter/export/report tidak menerima atau mengeluarkan full NIK; pencarian menggunakan mekanisme yang disetujui tanpa plaintext leakage.
- **Skenario:** Backup/restore dan log redaction tidak mengubah NIK menjadi plaintext atau menghilangkan key-version provenance.:** Backup/restore dan log redaction tidak mengubah NIK menjadi plaintext atau menghilangkan key-version provenance.

### Private Trip Request
- **Skenario:** Public create PrivateTripRequest memvalidasi field minimum, rate limit, idempotency, dan tidak membuat Booking/Departure/Capacity.:** Public create PrivateTripRequest memvalidasi field minimum, rate limit, idempotency, dan tidak membuat Booking/Departure/Capacity.
- **Skenario:** Request grant dibuat bersama Request secara atomik:** Request grant dibuat bersama Request secara atomik; cookie secret ditampilkan satu kali dan hanya hash tersimpan.
- **Skenario:** GET current hanya mengembalikan Request yang terikat pada cookie:** GET current hanya mengembalikan Request yang terikat pada cookie; ID/reference Request lain tidak dapat dipakai sebagai credential.
- **Skenario:** Request closed/cancelled/expired menolak create/read Offer action sesuai lifecycle.:** Request closed/cancelled/expired menolak create/read Offer action sesuai lifecycle.
- **Skenario:** Concurrent duplicate submission dengan idempotency sama membuat satu Request dan satu grant.:** Concurrent duplicate submission dengan idempotency sama membuat satu Request dan satu grant.
- **Skenario:** Audit/outbox failure menggagalkan create atomik:** Audit/outbox failure menggagalkan create atomik; tidak ada Request tanpa grant atau grant tanpa Request.

### Private Trip request-scoped access
- **Skenario:** Cookie grant mengakses hanya satu PrivateTripRequest dalam installation yang sama.:** Cookie grant mengakses hanya satu PrivateTripRequest dalam installation yang sama.
- **Skenario:** Offer reference adalah locator, bukan credential:** Offer reference adalah locator, bukan credential; tanpa request grant akses ditolak.
- **Skenario:** Request grant yang revoked/expired/closed tidak dapat membaca Offer atau menerima/menolak Offer.:** Request grant yang revoked/expired/closed tidak dapat membaca Offer atau menerima/menolak Offer.
- **Skenario:** Cookie Request A tidak dapat membaca Offer milik Request B walaupun offerReference valid.:** Cookie Request A tidak dapat membaca Offer milik Request B walaupun offerReference valid.
- **Skenario:** Offer DRAFT/withdrawn/expired tidak diungkapkan sebagai actionable Offer kepada Booker.:** Offer DRAFT/withdrawn/expired tidak diungkapkan sebagai actionable Offer kepada Booker.
- **Skenario:** Offer SENT yang masih valid dapat dibaca melalui request grant dan response hanya berisi snapshot yang boleh diketahui Booker.:** Offer SENT yang masih valid dapat dibaca melalui request grant dan response hanya berisi snapshot yang boleh diketahui Booker.
- **Skenario:** Grant tidak dapat dipindahkan ke installation lain atau dipakai sebagai Admin identity.:** Grant tidak dapat dipindahkan ke installation lain atau dipakai sebagai Admin identity.
- **Skenario:** Rate limit berlaku lintas instance untuk current/read/accept/decline capability endpoints.:** Rate limit berlaku lintas instance untuk current/read/accept/decline capability endpoints.
- **Skenario:** Cookie rotation/revocation segera membuat token lama tidak berlaku dan response menggunakan no-store.:** Cookie rotation/revocation segera membuat token lama tidak berlaku dan response menggunakan no-store.
- **Skenario:** Access denial tidak membocorkan keberadaan Request/Offer di luar grant scope.:** Access denial tidak membocorkan keberadaan Request/Offer di luar grant scope.

### Private Trip Offer
- **Skenario:** Create Offer hanya untuk Request OPEN yang belum ditutup:** Create Offer hanya untuk Request OPEN yang belum ditutup; Offer tidak membuat Booking/Departure/Capacity.
- **Skenario:** Offer DRAFT memiliki line items tervalidasi dan tidak terlihat sebagai penawaran yang dapat diterima Booker.:** Offer DRAFT memiliki line items tervalidasi dan tidak terlihat sebagai penawaran yang dapat diterima Booker.
- **Skenario:** Update DRAFT memerlukan expectedUpdatedAt:** Update DRAFT memerlukan expectedUpdatedAt; stale update konflik tanpa partial mutation.
- **Skenario:** Submit mengubah DRAFT menjadi SENT secara atomik setelah quote, expiry, terms, dan resource availability tervalidasi.:** Submit mengubah DRAFT menjadi SENT secara atomik setelah quote, expiry, terms, dan resource availability tervalidasi.
- **Skenario:** Offer SENT immutable:** Offer SENT immutable; perubahan komersial memerlukan revision/withdrawal path yang ditentukan, bukan overwrite.
- **Skenario:** Offer withdrawal hanya mengubah lifecycle Offer dan tidak membuat Booking atau mengalokasikan kapasitas.:** Offer withdrawal hanya mengubah lifecycle Offer dan tidak membuat Booking atau mengalokasikan kapasitas.
- **Skenario:** Offer expiry menggunakan database time:** Offer expiry menggunakan database time; Offer expired tidak dapat diterima meskipun client mengirim waktu lama.
- **Skenario:** Accept memerlukan request grant dan offerReference yang benar:** Accept memerlukan request grant dan offerReference yang benar; locator saja tidak cukup.
- **Skenario:** Accept hanya untuk Offer SENT yang belum expired dan Request masih OPEN.:** Accept hanya untuk Offer SENT yang belum expired dan Request masih OPEN.
- **Skenario:** Offer package/price/Meeting Point/itinerary/currency/participant count dibaca dari immutable Offer snapshot.:** Offer package/price/Meeting Point/itinerary/currency/participant count dibaca dari immutable Offer snapshot.
- **Skenario:** Accept memvalidasi semua participant forms dan satu Booker attestation:** Accept memvalidasi semua participant forms dan satu Booker attestation; tidak ada upload KTP.
- **Skenario:** Target Departure/resource compatibility dan GROUP capacity diperiksa di dalam transaction dengan row lock.:** Target Departure/resource compatibility dan GROUP capacity diperiksa di dalam transaction dengan row lock.
- **Skenario:** Concurrent acceptance Offer yang sama menghasilkan tepat satu Booking dan satu allocation GROUP.:** Concurrent acceptance Offer yang sama menghasilkan tepat satu Booking dan satu allocation GROUP.
- **Skenario:** Concurrent acceptance dua Offer yang berebut kapasitas tidak dapat oversell:** Concurrent acceptance dua Offer yang berebut kapasitas tidak dapat oversell; loser menerima conflict/domain rejection.
- **Skenario:** Accept commit Booking, participants, snapshots, obligation, allocation, status history, grant state, idempotency, audit, dan outbox atomik.:** Accept commit Booking, participants, snapshots, obligation, allocation, status history, grant state, idempotency, audit, dan outbox atomik.
- **Skenario:** Failure setelah reservation capacity atau saat insert Booking me-rollback seluruh state dan tidak meninggalkan allocation orphan.:** Failure setelah reservation capacity atau saat insert Booking me-rollback seluruh state dan tidak meninggalkan allocation orphan.

### Booking cancellation request
- **Skenario:** Admin hanya dapat mencatat request melalui kanal resmi NUN:** Admin hanya dapat mencatat request melalui kanal resmi NUN; tidak ada customer cancellation endpoint/form pada V1.
- **Skenario:** Request scope BOOKING memerlukan verified Booking access, permission, reason, idempotency, dan actor audit.:** Request scope BOOKING memerlukan verified Booking access, permission, reason, idempotency, dan actor audit.
- **Skenario:** Request scope PARTICIPANT wajib menunjuk participant yang masih eligible dan milik Booking tersebut.:** Request scope PARTICIPANT wajib menunjuk participant yang masih eligible dan milik Booking tersebut.
- **Skenario:** Foreign participant ID atau Booking/participant mismatch ditolak tanpa mengungkap resource lain.:** Foreign participant ID atau Booking/participant mismatch ditolak tanpa mengungkap resource lain.
- **Skenario:** Duplicate active request untuk scope BOOKING yang sama ditolak:** Duplicate active request untuk scope BOOKING yang sama ditolak; replay idempotent mengembalikan request awal.
- **Skenario:** Duplicate active request untuk participant yang sama ditolak:** Duplicate active request untuk participant yang sama ditolak; participant berbeda dapat memiliki request aktif masing-masing.
- **Skenario:** Scope BOOKING dan PARTICIPANT tidak dapat aktif bersamaan:** Scope BOOKING dan PARTICIPANT tidak dapat aktif bersamaan; uji kedua urutan race dengan Booking row lock.
- **Skenario:** Review memerlukan permission dan expectedUpdatedAt:** Review memerlukan permission dan expectedUpdatedAt; stale request tidak dapat disetujui.
- **Skenario:** Reject request hanya mengubah request lifecycle dan mencatat reason/audit:** Reject request hanya mengubah request lifecycle dan mencatat reason/audit; participant/Booking/allocation tidak berubah.
- **Skenario:** Approval participant hanya mengubah participant sasaran menjadi CANCELLED:** Approval participant hanya mengubah participant sasaran menjadi CANCELLED; peserta lain tetap aktif.
- **Skenario:** Approval BOOKING mengubah Booking sesuai lifecycle policy dan tidak secara implisit membuat refund payout.:** Approval BOOKING mengubah Booking sesuai lifecycle policy dan tidak secara implisit membuat refund payout.
- **Skenario:** Seluruh peserta CANCELLED/FORFEITED tidak otomatis mengubah Booking.status atau CapacityAllocation.:** Seluruh peserta CANCELLED/FORFEITED tidak otomatis mengubah Booking.status atau CapacityAllocation.

### Public Scheduling availability
- **Skenario:** Public availability hanya menampilkan Departure PUBLISHED dalam booking window:** Public availability hanya menampilkan Departure PUBLISHED dalam booking window; DRAFT/terminal tidak bocor.
- **Skenario:** Response tidak memuat participant PII, Booking IDs, allocation ledger, internal counters, atau Admin-only fields.:** Response tidak memuat participant PII, Booking IDs, allocation ledger, internal counters, atau Admin-only fields.
- **Skenario:** Availability/capacity bersifat indikatif dan tidak menjadi reservasi atau jaminan slot.:** Availability/capacity bersifat indikatif dan tidak menjadi reservasi atau jaminan slot.
- **Skenario:** Filter product/date/Meeting Point hanya mengembalikan Departure yang cocok dengan relasi eligible.:** Filter product/date/Meeting Point hanya mengembalikan Departure yang cocok dengan relasi eligible.
- **Skenario:** Departure yang berubah menjadi penuh/closed setelah query ditolak saat checkout melalui transactional revalidation.:** Departure yang berubah menjadi penuh/closed setelah query ditolak saat checkout melalui transactional revalidation.

### Operator Departure cancellation
- **Skenario:** Cancel command hanya Admin berizin dengan fresh step-up, reason, expectedUpdatedAt, dan idempotency.:** Cancel command hanya Admin berizin dengan fresh step-up, reason, expectedUpdatedAt, dan idempotency.
- **Skenario:** Event cancellation snapshot seluruh active allocations pada Departure dalam satu transaction:** Event cancellation snapshot seluruh active allocations pada Departure dalam satu transaction; duplicate event idempotent.
- **Skenario:** Departure CANCELLED dan pending resolution set dibuat atomik:** Departure CANCELLED dan pending resolution set dibuat atomik; failure tidak meninggalkan event parsial.
- **Skenario:** Booker choice dicatat Admin setelah diterima offline:** Booker choice dicatat Admin setelah diterima offline; tidak ada public resolution endpoint atau customer account.
- **Skenario:** FULL_REFUND hanya menghasilkan refund atas paid-share yang eligible:** FULL_REFUND hanya menghasilkan refund atas paid-share yang eligible; tidak melebihi nominal diterima dan tidak membuat payout otomatis sukses.
- **Skenario:** RESCHEDULE hanya dapat dipilih melalui resolution valid:** RESCHEDULE hanya dapat dipilih melalui resolution valid; target kompatibel dan maksimal satu reschedule sesuai policy.

### Payment obligation
- **Skenario:** Satu Booking memiliki tepat satu PaymentObligation:** Satu Booking memiliki tepat satu PaymentObligation; duplicate create ditolak oleh unique invariant.
- **Skenario:** amount_due dan currency berasal dari immutable Booking commercial snapshot:** amount_due dan currency berasal dari immutable Booking commercial snapshot; client amount/currency diabaikan atau ditolak.
- **Skenario:** FULL berarti collectible obligation 100% tanpa deposit_amount.:** FULL berarti collectible obligation 100% tanpa deposit_amount.
- **Skenario:** DEPOSIT_AND_BALANCE mensyaratkan deposit_amount tepat 50% amount_due:** DEPOSIT_AND_BALANCE mensyaratkan deposit_amount tepat 50% amount_due; 49.99/50.01/99.99/100.00 ditolak untuk amount_due 100.00.
- **Skenario:** DP dihitung server-side:** DP dihitung server-side; client tidak dapat mengirim persentase atau nominal variabel.
- **Skenario:** PaymentObligation status UNPAID/PARTIALLY_PAID/PAID dihitung dari recognized PaymentTransaction, tidak dari callback browser.:** PaymentObligation status UNPAID/PARTIALLY_PAID/PAID dihitung dari recognized PaymentTransaction, tidak dari callback browser.
- **Skenario:** Booking CONFIRMED dapat bersamaan dengan obligation PARTIALLY_PAID setelah DP terverifikasi:** Booking CONFIRMED dapat bersamaan dengan obligation PARTIALLY_PAID setelah DP terverifikasi; kedua lifecycle tidak disamakan.
- **Skenario:** Gross obligation tetap immutable:** Gross obligation tetap immutable; collectibleBalance dihitung dari remainingAmount peserta ACTIVE dan tidak mencakup unpaid share peserta CANCELLED/FORFEITED.

### Generic manual PaymentSubmission — nonaktif pada NUN V1
- **Skenario:** Manual submission tersedia hanya untuk instalasi yang mengaktifkan generic manual-payment capability:** Manual submission tersedia hanya untuk instalasi yang mengaktifkan generic manual-payment capability; tidak diaktifkan untuk NUN V1 Midtrans.
- **Skenario:** Submission memerlukan obligation/stage yang eligible dan tidak boleh melebihi outstanding amount.:** Submission memerlukan obligation/stage yang eligible dan tidak boleh melebihi outstanding amount.
- **Skenario:** Submission reference/idempotency unik:** Submission reference/idempotency unik; duplicate request tidak membuat submission kedua.
- **Skenario:** Customer tidak dapat mengubah status menjadi verified atau memasok actor/verifier identity.:** Customer tidak dapat mengubah status menjadi verified atau memasok actor/verifier identity.
- **Skenario:** Manual submission generic tidak boleh dipakai untuk mengakui Midtrans transaction atau bypass provider callback.:** Manual submission generic tidak boleh dipakai untuk mengakui Midtrans transaction atau bypass provider callback.
- **Skenario:** Submission proof intent, bila diaktifkan pada instalasi lain, harus PAYMENT_PROOF dan terikat pada obligation/submission yang sama.:** Submission proof intent, bila diaktifkan pada instalasi lain, harus PAYMENT_PROOF dan terikat pada obligation/submission yang sama.
- **Skenario:** Cross-tenant, cross-Booking, wrong-purpose, unscanned, or unclaimed proof asset ditolak.:** Cross-tenant, cross-Booking, wrong-purpose, unscanned, or unclaimed proof asset ditolak.
- **Skenario:** Admin verification memerlukan permission, source scope, reason, actor, expectedUpdatedAt, dan AuditEvent.:** Admin verification memerlukan permission, source scope, reason, actor, expectedUpdatedAt, dan AuditEvent.
- **Skenario:** Reject/approve decision bersifat idempotent:** Reject/approve decision bersifat idempotent; conflicting terminal decision memerlukan correction workflow terpisah.
- **Skenario:** Manual capability disabled pada NUN menolak endpoint, upload intent, permission grant, dan frontend control.:** Manual capability disabled pada NUN menolak endpoint, upload intent, permission grant, dan frontend control.

### Generic manual PaymentVerification — nonaktif pada NUN V1
- **Skenario:** Verification hanya untuk submission generic yang eligible:** Verification hanya untuk submission generic yang eligible; tidak digunakan untuk Midtrans NUN V1.
- **Skenario:** Verifier tidak dapat memverifikasi submission miliknya sendiri bila separation-of-duties policy melarangnya.:** Verifier tidak dapat memverifikasi submission miliknya sendiri bila separation-of-duties policy melarangnya.
- **Skenario:** Approval mengakui nominal yang benar-benar diverifikasi dan tidak melampaui obligation outstanding.:** Approval mengakui nominal yang benar-benar diverifikasi dan tidak melampaui obligation outstanding.
- **Skenario:** Submission rejected/expired/revoked tidak dapat diverifikasi ulang melalui replay.:** Submission rejected/expired/revoked tidak dapat diverifikasi ulang melalui replay.
- **Skenario:** Duplicate verification request idempotent:** Duplicate verification request idempotent; key sama payload berbeda konflik.
- **Skenario:** Concurrent verification untuk obligation yang sama diserialisasi agar total recognized amount tidak overshoot.:** Concurrent verification untuk obligation yang sama diserialisasi agar total recognized amount tidak overshoot.
- **Skenario:** Wrong Booking/obligation/stage/currency atau mismatched proof asset ditolak.:** Wrong Booking/obligation/stage/currency atau mismatched proof asset ditolak.
- **Skenario:** AuditEvent mencatat actor, reason, source, amount, outcome:** AuditEvent mencatat actor, reason, source, amount, outcome; tidak menyimpan full PII atau storage key.
- **Skenario:** Verification transaction failure tidak meninggalkan PaymentTransaction/obligation partial state.:** Verification transaction failure tidak meninggalkan PaymentTransaction/obligation partial state.
- **Skenario:** Manual verification tidak mengubah provider event status dan tidak dapat mengakui Midtrans callback yang belum tervalidasi.:** Manual verification tidak mengubah provider event status dan tidak dapat mengakui Midtrans callback yang belum tervalidasi.
- **Skenario:** Overpayment/underpayment masuk exception review, bukan auto-paid.:** Overpayment/underpayment masuk exception review, bukan auto-paid.
- **Skenario:** Payment proof read memakai permission terpisah, step-up/reason/audit sesuai source:** Payment proof read memakai permission terpisah, step-up/reason/audit sesuai source; tidak ada public proof URL.
- **Skenario:** Generic proof access tidak mengaktifkan customer proof upload pada NUN.:** Generic proof access tidak mengaktifkan customer proof upload pada NUN.
- **Skenario:** Verification/reconciliation outcome tidak mengubah Booking/Capacity secara tidak sah.:** Verification/reconciliation outcome tidak mengubah Booking/Capacity secara tidak sah.

## 17. Keterlacakan Kebutuhan dan Penerimaan

> Bagian ini menghubungkan kebutuhan, aturan bisnis, invariant API/schema, skenario pengujian, lapisan pengujian, dan bukti penerimaan yang diwajibkan. Status implementasi, hasil eksekusi, exact SHA, environment, dan tanggal verifikasi hanya dicatat pada Progress Implementasi.

### 17.1 Tujuan dan pengendalian perubahan

Bagian ini menjadi peta traceability untuk kebutuhan checkout publik dan isolasi tujuan media. Perubahan skenario pengujian atau acceptance harus ditinjau bersama kontrak domain pemiliknya; bagian ini bukan tracker progres.

Spesifikasi kanonis hanya boleh diubah melalui perubahan dokumentasi/kode yang ditinjau ketika terdapat bukti implementasi terverifikasi atau keputusan bisnis yang disetujui. Kontrak terkait dan pengujian harus diperbarui dalam perubahan yang sama; status implementasi serta bukti eksekusi dicatat pada `ImplementationProgress.md`.

### 17.2 Peta dokumen kanonis

| Kebutuhan | checkout publik | isolasi tujuan media |
|---|---|---|
| Desain kanonis | [Business Workflow NUN V1](../business/BusinessRules.md) | [Desain isolasi tujuan media V1](../security/SecuritySpecification.md) |
| Kontrak data/storage khusus | [Kontrak Input NIK dan Perlindungan Identitas](../security/SecuritySpecification.md) | Desain isolasi tujuan media §4–9 |
| Implementasi runtime | [Spesifikasi Implementasi Runtime checkout publik](../runtime/RuntimeOperations.md) | [Spesifikasi Runtime Media isolasi tujuan media](../runtime/RuntimeOperations.md); provenance rencana/aktivasi isolasi tujuan media: [Rencana Runtime isolasi tujuan media](../runtime/RuntimeOperations.md) |
| Kontrak expiry transaksi provider | [API Booking/Payment](../api/APIContracts.md) §4.1–4.3 dan [Spesifikasi Runtime checkout publik](../runtime/RuntimeOperations.md) | Tidak berlaku |
| Kontrak API | [API Booking/Payment](../api/APIContracts.md) | [API CMS/Catalog](../api/APIContracts.md); tidak ada customer payment-proof endpoint atau `PAYMENT_PROOF` pada NUN V1 Midtrans |
| Kontrak frontend | [Spesifikasi Integrasi Frontend](../frontend/FrontendSpecification.md) | Sama |
| Otorisasi | [Matriks Otorisasi Backend](../security/SecuritySpecification.md) | Sama |
| Integrasi modul | [Kontrak Integrasi Modul Backend](../architecture/SystemArchitecture.md) | Sama |
| Strategi pengujian | [Spesifikasi Pengujian Backend](./TestingAndRelease.md) | Sama |
| Traceability lintas domain (use case → model owner → API/permission → test evidence) | [Backend Data Traceability](../architecture/SystemArchitecture.md) | Sama |
| Keputusan bisnis | [Register Keputusan Klien](../business/BusinessRules.md) | Keputusan retensi/legal hold yang memang menjadi kewenangan NUN; Midtrans telah dipilih sebagai provider pembayaran, sedangkan onboarding merchant dan integrasi teknis merupakan tanggung jawab bersama sesuai batas Owner/NUN dan engineering ZiroCraft |

### 17.2.1 Pemilik keputusan dan kontrak lintas domain

Tabel ini menetapkan pemilik normatif untuk keputusan/kontrak utama. Satu aturan atau angka hanya memiliki satu dokumen pemilik. Dokumen lain boleh menjelaskan penerapan, tetapi harus merujuk ke owner dan tidak membuat salinan keputusan yang dapat berubah sendiri.

| Keputusan atau kontrak | Dokumen pemilik | Dokumen lain hanya merujuk untuk |
|---|---|---|
| Product vision, scope NUN ADVENTURE, deployment reusable per klien, dan V1 non-goals |  — [Product Overview](../product/ProductRequirements.md) | [Aturan Bisnis](../business/BusinessRules.md) business policy; [Arsitektur Sistem](../architecture/SystemArchitecture.md) deployment architecture; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) user experience |
| Modular monolith, satu backend dan database terisolasi per instalasi, tanpa multi-tenant SaaS/control plane | [Arsitektur Sistem](../architecture/SystemArchitecture.md) — [System Architecture](../architecture/SystemArchitecture.md) |  product model; [Operasional Runtime](../runtime/RuntimeOperations.md) deployment/runbook |
| Open Trip/Private Trip, Camping/One Day Trip, WNI-only, no customer account/OTP/public participant link | [Aturan Bisnis](../business/BusinessRules.md) — [Business Decisions](../business/BusinessRules.md) |  scope; [Model Domain](../domain/DomainModel.md) model; [Kontrak API](../api/APIContracts.md) API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) UI; [Spesifikasi Keamanan](../security/SecuritySpecification.md) privacy |
| Participant intake identity policy: WNI-only V1, NIK 16 digit typed-only, minimum age 17 saat checkout, tanpa foto/scan KTP | [Aturan Bisnis](../business/BusinessRules.md) — [Business Decisions](../business/BusinessRules.md) §2.4–§2.4.1 | [Model Domain](../domain/DomainModel.md) participant model; [Database Schema](../database/DatabaseSchema.md) physical fields; [Kontrak API](../api/APIContracts.md) DTO; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) form behavior; [Spesifikasi Keamanan](../security/SecuritySpecification.md) encryption/masking; dokumen ini acceptance |
| DP tepat 50% atau FULL 100%, Midtrans otomatis, tanpa customer payment-proof upload | [Aturan Bisnis](../business/BusinessRules.md) — [Business Decisions](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) payment aggregate/ledger; [Kontrak API](../api/APIContracts.md) API; [Operasional Runtime](../runtime/RuntimeOperations.md) provider runtime; dokumen ini acceptance |
| Refund H-14+ 100%, H-13..H-7 50%, H-6..H-0 0%; reschedule maksimal sekali, minimal H-7, harga sama dan subject to availability | [Aturan Bisnis](../business/BusinessRules.md) — [Business Rules](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) calculation snapshot/transaction; [Kontrak API](../api/APIContracts.md) API; dokumen ini tests |
| H-3 unpaid balance: slot dan paid-share peserta forfeited; tidak ada remaining balance yang ditagih setelah forfeiture | [Aturan Bisnis](../business/BusinessRules.md) — [Business Rules](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) participant allocation/collectible calculation; [Kontrak API](../api/APIContracts.md) API; dokumen ini acceptance |
| Retensi operasional peserta minimum 12 bulan kalender setelah trip selesai; erasure request ditinjau per kategori, tujuan, Legal Hold, dan kewajiban audit/keuangan | [Aturan Bisnis](../business/BusinessRules.md) — [Business Decisions](../business/BusinessRules.md) §2.4.1 | [Database Schema](../database/DatabaseSchema.md) schema; [Spesifikasi Keamanan](../security/SecuritySpecification.md) privacy/Legal Hold controls; [Operasional Runtime](../runtime/RuntimeOperations.md) runtime enforcement; dokumen ini conditional acceptance |
| Resolusi pembatalan Departure oleh NUN: pilihan Booker dicatat Admin melalui kanal operasional; tanpa customer portal atau public resolution endpoint | [Aturan Bisnis](../business/BusinessRules.md) — [Business Decisions](../business/BusinessRules.md) §2.6 | [Model Domain](../domain/DomainModel.md) lifecycle; [Kontrak API](../api/APIContracts.md) Operations API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) Admin UI; [Operasional Runtime](../runtime/RuntimeOperations.md) Booking runtime; dokumen ini acceptance |
| PRE_TRIP manual, manifest tanpa attendance/check-in, Departure ABORTED sebagai SOP internal | [Aturan Bisnis](../business/BusinessRules.md) — [Business Rules](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) lifecycle/history; [Kontrak API](../api/APIContracts.md) Operations API; [Arsitektur Sistem](../architecture/SystemArchitecture.md) module boundary; dokumen ini tests |
| Team Directory categories Guide/Asisten/Porter/Dokumenter/Admin dan publish/unpublish/archive | [Aturan Bisnis](../business/BusinessRules.md) — [Business Decisions](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) TeamMemberProfile; [Kontrak API](../api/APIContracts.md) API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) UI; [Operasional Runtime](../runtime/RuntimeOperations.md) CMS runtime |
| Penutupan Private Trip Request: grant aktif dicabut dan Offer DRAFT/SENT menjadi WITHDRAWN secara atomik; acceptance/close diserialisasi oleh parent Request lock | [Model Domain](../domain/DomainModel.md) — [Transaction Rules](../domain/DomainModel.md) | [Aturan Bisnis](../business/BusinessRules.md) alur bisnis §4; [Database Schema](../database/DatabaseSchema.md) persistence; [Kontrak API](../api/APIContracts.md) route/DTO; [Spesifikasi Keamanan](../security/SecuritySpecification.md) access control; [Operasional Runtime](../runtime/RuntimeOperations.md) Booking runtime; dokumen ini race acceptance |
| PaymentObligation agregat per Booking dan Booking CONFIRMED dapat berstatus PARTIALLY_PAID | [Model Domain](../domain/DomainModel.md) — [Domain Model](../domain/DomainModel.md) | [Aturan Bisnis](../business/BusinessRules.md) policy; [Database Schema](../database/DatabaseSchema.md) schema; [Kontrak API](../api/APIContracts.md) API; dokumen ini tests |
| Stable largest-remainder participant allocation, append-only adjustment, refund/forfeiture paid-share | [Model Domain](../domain/DomainModel.md) — [Transaction Rules](../domain/DomainModel.md) | [Database Schema](../database/DatabaseSchema.md) persistence; [Kontrak API](../api/APIContracts.md) API; [Operasional Runtime](../runtime/RuntimeOperations.md) Finance/refund runtime; dokumen ini tests |
| Domain aggregate, state machine, immutable snapshot, terminal transition, dan source-of-truth ownership | [Model Domain](../domain/DomainModel.md) — [Domain Model](../domain/DomainModel.md) | [Aturan Bisnis](../business/BusinessRules.md) policy; [Database Schema](../database/DatabaseSchema.md) fields/constraints; [Kontrak API](../api/APIContracts.md) routes; [Operasional Runtime](../runtime/RuntimeOperations.md) runtime; dokumen ini acceptance |
| PostgreSQL model/field/type/default/FK/index/check/trigger/migration dependency | [Database Schema](../database/DatabaseSchema.md) — [Data Dictionary](../database/DatabaseSchema.md) dan [Database Design](../database/DatabaseSchema.md) | [Model Domain](../domain/DomainModel.md) semantics; [Spesifikasi Keamanan](../security/SecuritySpecification.md) privacy guard; [Operasional Runtime](../runtime/RuntimeOperations.md) runtime requirement; dokumen ini migration tests |
| Route, method, request/response DTO, error code, idempotency, dan API compatibility | [Kontrak API](../api/APIContracts.md) — dokumen [API](../api/APIContracts.md) dan kontrak domain terkait | [Model Domain](../domain/DomainModel.md)/[Database Schema](../database/DatabaseSchema.md) source contract; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) consumer; [Spesifikasi Keamanan](../security/SecuritySpecification.md) permission; dokumen ini API tests |
| Module boundary, application port, dependency direction, transaction orchestration, dan Outbox envelope | [Arsitektur Sistem](../architecture/SystemArchitecture.md) — [System Architecture](../architecture/SystemArchitecture.md) dan [Module Contracts](../architecture/SystemArchitecture.md) | [Model Domain](../domain/DomainModel.md) aggregate/lock owner; [Kontrak API](../api/APIContracts.md) API; [Operasional Runtime](../runtime/RuntimeOperations.md) adapter; dokumen ini integration tests |
| Frontend route, state, form, loading/error/recovery, accessibility, SEO, dan CMS consumer behavior | [Spesifikasi Frontend](../frontend/FrontendSpecification.md) — [Frontend Guide](../frontend/FrontendSpecification.md) |  scope; [Kontrak API](../api/APIContracts.md) DTO; [Spesifikasi Keamanan](../security/SecuritySpecification.md) security; dokumen ini browser acceptance |
| Session, MFA, CSRF/Origin, permission/resource scope, sensitive data, Media purpose, RestrictedEvidence boundary | [Spesifikasi Keamanan](../security/SecuritySpecification.md) — [Access Control](../security/SecuritySpecification.md), [Security Rules](../security/SecuritySpecification.md), [Media Access Rules](../security/SecuritySpecification.md) sesuai subdomain | [Database Schema](../database/DatabaseSchema.md) schema guard; [Kontrak API](../api/APIContracts.md) API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) consumer; [Operasional Runtime](../runtime/RuntimeOperations.md) enforcement; dokumen ini security tests |
| Expiry transaksi provider dan rekonsiliasi callback terlambat; provider expiry memakai `provider_expires_at`, sedangkan H-3 adalah business deadline terpisah | [Operasional Runtime](../runtime/RuntimeOperations.md) — [Booking Runtime](../runtime/RuntimeOperations.md) | [Aturan Bisnis](../business/BusinessRules.md) H-3 policy; [Database Schema](../database/DatabaseSchema.md) legacy `valid_until` vs provider field; [Kontrak API](../api/APIContracts.md) payment API; dokumen ini provider/late-event tests |
| Booking/CMS/Media/RefundPayoutException runtime, provisioning, worker, backup/recovery, Finance importer, monitoring dan runbook | [Operasional Runtime](../runtime/RuntimeOperations.md) — dokumen [Runtime](../runtime/RuntimeOperations.md), [CMS](../runtime/RuntimeOperations.md), [Media](../runtime/RuntimeOperations.md), [Payout Exceptions](../runtime/RuntimeOperations.md), serta [Operations](../runtime/RuntimeOperations.md) | [Model Domain](../domain/DomainModel.md)/[Database Schema](../database/DatabaseSchema.md)/[Kontrak API](../api/APIContracts.md)/[Spesifikasi Keamanan](../security/SecuritySpecification.md) owner policy/field/API/security; dokumen ini acceptance; T actual execution evidence |
| skenario pengujian, test layer, scenario, acceptance, requirement traceability, CI quality gate dan release criteria | dokumen ini — [Testing Strategy](./TestingAndRelease.md) | dokumen induk domain requirement/contract owners; T actual run results |
| Status implementasi, checkbox, dependency progress, PR/commit/SHA, CI result, blocker dan verification date | T — [Implementation Progress](../implementation/ImplementationProgress.md) | Tidak boleh diduplikasi sebagai status aktif di –dokumen ini atau README |

### 17.3 Prinsip pemetaan bukti

Setiap requirement harus dapat ditelusuri dari keputusan bisnis dan invariant API/schema ke skenario pengujian, lapisan pengujian minimum, serta bentuk bukti penerimaan. skenario pengujian adalah spesifikasi skenario; pencantuman ID tidak menyatakan bahwa kode test tersedia atau pernah dijalankan. Keberadaan file test, hasil CI, status branch, dan bukti environment dicatat hanya pada Progress Implementasi.

### 17.4 Keterlacakan Checkout Publik

ID `-*` dan `-*` pada matriks ini adalah ID kebutuhan/acceptance tingkat SG, bukan ID kasus rinci yang harus muncul identik pada spesifikasi pengujian backend. Kasus rinci yang menjadi rujukan pelaksanaan berada pada [Spesifikasi Pengujian Backend V1](./TestingAndRelease.md). Crosswalk keluarga utama:

| Kebutuhan traceability | Rujukan kasus rinci |
|---|---|
| Context, cookie, Origin/CSRF, slot, dan Booker attestation | `..014`, `..002`, ``, `..004` |
| Field peserta, NIK, usia, enkripsi, dan privasi | `..011`, `..008` |
| Checkout Open Trip, atomicity, dan idempotency | `..013`, ``, ``, `` |
| Private Trip Request, access grant, Offer, expiry, dan acceptance race | `..010`, `..010`, `..024` |
| DP/FULL, satu kewajiban agregat, allocation per peserta, dan Midtrans | `..008`, ``, `..006`, `..012`, `..026` |
| Expiry instruksi awal, pembayaran terlambat, dan forfeiture H-3 | `..007` |
| Pembatalan peserta/Booking, refund, dan reschedule | `..018`, `..026`, `..006`, `..010` |
| Manifest, eksekusi perjalanan, dan Departure History | `..017`, `..006`, `..017` |
| Purpose, upload, scanning, variant, delivery, dan cleanup media | `..008`, `..008`, `..006`, `..007` |
| Team Directory dan publication/media isolation | `..026` |
| Legal Hold, retention, restore, dan privacy erasure | `..005`, `..009`, `..015`, `-*`, `..010`, `..002` |
| Bukti keuangan privat dan otorisasi Restricted Evidence | `..012`, `..019`, `..026` |

Kasus yang secara eksplisit memerlukan browser E2E, provider sandbox, populated-database preflight, atau restore drill tetap merupakan gerbang bukti tersendiri; pencantuman ID pada crosswalk tidak berarti pengujian tersebut sudah dijalankan.

| skenario pengujian | Kebutuhan / skenario | Lapisan minimum | Bukti yang diharapkan |
|---|---|---|---|
| Pembuatan context dengan tepat satu target bertipe | API + PostgreSQL | Satu context, jumlah slot tepat, target/jumlah immutable |
| Cookie/`X-CSRF-Token`, Origin, context, target, expiry, atau state revoked tidak sesuai; Open Trip bootstrap Origin-only token issuance dan PrivateTripRequest grant-bound token recovery salah | API/keamanan | Ditolak; token hanya berlaku untuk cookie authority yang tepat, tidak ada perubahan state atau kebocoran informasi |
| Kepemilikan slot dan binding stabil setelah urutan UI berubah | API + frontend | Slot tetap terikat ke peserta yang sama; lintas-slot ditolak |
| Field wajib, jumlah peserta, NIK string/angka nol di depan, kosakata gender | Unit + API + PostgreSQL | Input tidak valid ditolak sebelum transaksi; nilai kanonis tersimpan |
| Batas usia 16/17 dan perilaku jam server | Unit + API | Usia di bawah 17 ditolak; usia 17+ diterima berdasarkan hitungan server |
| Booker attestation tidak ada/false/timestamp/versi dimanipulasi | API + PostgreSQL | Checkout ditolak kecuali bernilai true; timestamp/versi ditentukan server |
| NIK tidak valid, nilai kosong, panjang bukan 16 digit, atau angka nol di depan berubah | Frontend + API + PostgreSQL | Ditolak; NIK diperlakukan sebagai string dan tidak dikonversi ke angka |
| Akses baca NIK penuh tanpa permission atau kebutuhan tugas | API/keamanan | Ditolak; tampilan biasa masked; akses sensitif diaudit |
| Checkout mencoba mengirim upload intent/foto KTP/evidence claim | Frontend + API | Tidak ada kontrol UI/endpoint upload KTP; payload tambahan ditolak/tidak digunakan |
| NIK muncul di log, analytics, error, atau AuditEvent umum | Keamanan + observability | Nilai lengkap tidak bocor; redaksi dan masking berlaku |
| Jalur berhasil checkout Open Trip | Integrasi API | Satu Booking PENDING_PAYMENT, peserta tepat; tidak ada file KTP/evidence claim, snapshot, alokasi, kewajiban |
| Data peserta tidak lengkap atau jumlah tidak cocok | API + PostgreSQL | Tidak ada penulisan parsial Booking, peserta, alokasi, atau kewajiban |
| Retry dengan key/payload sama dan key sama/payload berbeda | Konkurensi API + PostgreSQL | Retry menghasilkan satu hasil logis; payload berbeda menghasilkan conflict deterministik |
| Perlombaan slot kapasitas terakhir dan validasi ulang harga/state | Konkurensi PostgreSQL | Satu pemenang valid; tidak ada oversell atau state parsial |
| Binding context/penerima/expiry/jumlah peserta Private Trip Offer | Integrasi API | Hanya penerima terverifikasi dan Offer yang tepat dapat diterima |
| Race acceptance/expiry dan atomic conversion Private Trip Offer | PostgreSQL concurrency + API integration | Request → grant → Offer lock order dan database-time expiry; satu hasil terminal; Departure, Booking, participants, snapshots, PaymentObligation, GROUP allocation, grant revocation, AuditEvent, dan Outbox commit atomik atau rollback seluruhnya. Rujuk ..018. |
| Dua Offer revision dari Request yang sama diterima bersamaan | Konkurensi PostgreSQL + API | Tepat satu Offer accepted dan satu Booking; unique request-scope tetap menjadi pertahanan terakhir. Rujuk . |
| Dua Offer berbeda berebut unit kapasitas GROUP terakhir pada Departure yang sama | Konkurensi PostgreSQL | Tepat satu alokasi berhasil; counter dan ledger konsisten. Rujuk . |
| Snapshot komersial Offer tetap immutable setelah master product/Meeting Point/itinerary berubah | API + PostgreSQL | Booking memakai nilai snapshot Offer yang dikirim/disetujui; perubahan master tidak mengubah Offer SENT atau Booking hasil konversi. Rujuk . |
| Request ditutup ketika acceptance sedang berlangsung | Konkurensi PostgreSQL + API | Request close dan acceptance memiliki satu pemenang; grant dicabut; tidak ada Booking atau alokasi kapasitas parsial. Rujuk . |
| Create/revise/send/supersede/withdraw Offer berlomba dengan acceptance | Konkurensi PostgreSQL + API | Parent Request lock menyerialisasi operasi; hanya revision SENT yang masih valid dapat diterima; tidak ada Booking ganda. Rujuk . |
| Admin withdraw SENT Offer bersamaan dengan acceptance | Konkurensi PostgreSQL + API | Withdrawal mengubah lifecycle tanpa mengubah snapshot komersial; acceptance/withdrawal hanya memiliki satu pemenang dan replay tidak menggandakan event. Rujuk . |
| Batas nominal FULL dan DP agregat Booking pada kedua jenis perjalanan | Unit + API + PostgreSQL | FULL=100%; satu DP agregat tepat 50%; satu pelunasan sisa; PostgreSQL harus menerima tepat 50.00% dan menolak 49.99%, 50.01%, 99.99%, 100%, serta NULL; tanpa PaymentObligation/transaksi provider per peserta; ledger alokasi internal tetap tersedia |
| Midtrans provider event tervalidasi vs transaksi diakui dan status agregat | Adapter + API + PostgreSQL | Tidak ada PaymentSubmission/customer proof upload untuk NUN V1; hanya callback/Get Status tervalidasi yang dapat mengakui dana; UNPAID/PARTIALLY_PAID/PAID diturunkan dari PaymentObligation agregat dan terpisah dari status Booking |
| Booking rombongan dengan banyak peserta dan satu pembayaran Midtrans DP agregat | API + PostgreSQL | Satu PaymentObligation dan satu instruksi/transaksi provider agregat per Booking; Booking CONFIRMED dapat bersamaan dengan PaymentObligation PARTIALLY_PAID; ledger alokasi immutable memetakan nominal ke peserta tanpa membuat transaksi provider/status kewajiban individual |
| Expiry transaksi provider untuk Open Trip dan Private Trip publik | Midtrans sandbox + callback/API + PostgreSQL | Callback tervalidasi atau Get Status Admin yang terotorisasi membuktikan expiry provider; Booking menjadi EXPIRED, CapacityAllocation dilepas, dan PaymentInstruction direvoke satu kali secara atomik. Tidak ada payment-expiry worker atau TTL lokal pada V1. |
| Callback provider setelah tenggat, tetapi pembayaran berhasil sebelum tenggat | Adapter provider + rekonsiliasi API/Admin | Timestamp provider terautentikasi mencegah klasifikasi terlambat yang salah; jika kapasitas sudah dilepas, pemulihan hanya melalui keputusan Admin yang diaudit setelah pemeriksaan kapasitas; tidak ada pengambilan kapasitas otomatis |
| Pembayaran benar-benar berhasil setelah expiry atau timestamp ambigu | API + alur Admin | Tidak ada reaktivasi otomatis; pembayaran masuk rekonsiliasi; tidak ada oversell; jalur refund bila kapasitas tidak tersedia |
| Callback expiry dan rekonsiliasi Get Status Admin berjalan bersamaan dengan callback pembayaran | Konkurensi PostgreSQL + adapter provider | Hasil tunggal deterministik; tidak ada pelepasan kapasitas ganda, konfirmasi duplikat, atau downgrade pembayaran tepat waktu yang terverifikasi. Tidak ada worker expiry khusus V1. |
| Midtrans webhook signature, durable acceptance, duplicate/collision, callback out-of-order, Get Status reconciliation | Adapter contract + API + PostgreSQL + provider sandbox | Kriteria penerimaan: ..022 harus lulus; hanya fakta provider tervalidasi mengakui dana, tanpa state downgrade atau transaksi ganda. Ini target pengujian, bukan hasil eksekusi yang telah dibuktikan. |
| Hitung mundur frontend mencapai tenggat dan memuat ulang state server | Komponen frontend + integrasi API | Client tidak dapat memperpanjang deadline, mengonfirmasi pembayaran, atau mengambil kapasitas; arahan setelah expiry mengikuti state API |
| Booking terkonfirmasi menjadi sumber peserta manifest Departure | Integrasi PostgreSQL | Manifest hanya mengembalikan peserta Booking terkonfirmasi dengan CapacityAllocation eligible |
| Manifest tidak tersedia atau gagal dibaca | Integrasi API | Kegagalan read manifest tidak membuat/mengubah attendance dan tidak membatalkan transaksi konfirmasi Booking |
| Enkripsi, masking, pencarian terbatas, permission metadata/file, redaksi audit | Keamanan + integrasi | Least privilege; tidak ada kebocoran PII/evidence |
| Checkout browser, tampilan instruksi Midtrans, return/redirect, status pembayaran provider, dan pemulihan setelah callback terlambat | Browser E2E + provider sandbox | Booker hanya melihat instruksi yang terikat Booking; tidak ada customer receipt upload/PaymentSubmission/PAYMENT_PROOF untuk NUN Midtrans; redirect tidak mengonfirmasi paid; UI mengikuti status API dan rekonsiliasi provider |

### 17.5 Keterlacakan Isolasi Tujuan Media

| skenario pengujian | Kebutuhan / skenario | Lapisan minimum | Bukti yang diharapkan |
|---|---|---|---|
| Taksonomi purpose dan penetapan dari server | Unit + API + PostgreSQL | Hanya lima purpose kanonis; client tidak dapat memilih purpose |
| Purpose tidak dapat diubah setelah dibuat | PostgreSQL | Update langsung ditolak oleh penegakan database |
| Purpose-association guards baseline dan Team Directory | PostgreSQL behavior probes | Lima purpose-association triggers baseline menolak purpose salah pada lima tabel asosiasi CMS/Catalog; migration Team Directory menambah trigger keenam untuk `team_member_profile_revision_media`. Sembilan association/reference paths baseline tidak sama dengan jumlah purpose-association triggers. |
| Pembuatan intent dan idempotency | API + PostgreSQL | Domain target, purpose, visibility, intent, audit/outbox sesuai |
| Capability tulis satu objek saja dan expiry | Kontrak adapter storage | Tidak dapat list/read/overwrite; capability kedaluwarsa ditolak |
| Verifikasi byte, ukuran, MIME, checksum, versi | Adapter storage + API | Ketidakcocokan ditolak; versi immutable yang tepat dikunci |
| Pemindaian terautentikasi atas versi yang dikunci | Worker + adapter | CLEAN/REJECTED/QUARANTINED memiliki provenance tepercaya |
| Scanner tidak tersedia, timeout, job duplikat, hasil palsu | Worker + keamanan | Fail closed; retry idempoten; identitas tidak tepercaya ditolak |
| Attach CMS/Catalog sesuai purpose domain | API + PostgreSQL | Hanya asset milik purpose dan target/penggunaan yang diizinkan diterima |
| Binding sumber tepat dan claim satu kali untuk Payment/Refund/Finance | Konkurensi PostgreSQL + API | Sumber/purpose salah atau claim duplikat ditolak |
| Typed claim bukti PaymentException RETURN_FUNDS | API + PostgreSQL + concurrency | `payment_exception_return_payout_attempt_id` adalah target additive financial-claim; harus menunjuk attempt milik exception yang sama, `REFUND_PROOF`, dan hanya di-claim saat RETURN_FUNDS berhasil; ini bukan purpose-association trigger baru. Rujuk , 015–017 dan /010. |
| TeamMemberProfile revision-media isolation/publication | API + PostgreSQL + browser E2E | Target additive Team Directory hanya menerima CMS_CONTENT dari instalasi sama; attach CLEAN, draft PRIVATE diperbolehkan, publish/public delivery wajib CLEAN+PUBLIC+ACTIVE+published pointer. Rujuk , 015–025. |
| Publikasi hanya CLEAN + PUBLIC + revision aktif + role yang diizinkan | PostgreSQL + API | Transaksi publish ditolak jika salah satu syarat tidak terpenuhi |
| List/read/attach lintas domain CMS/Catalog | API/keamanan | Akses lintas domain ditolak tanpa membocorkan keberadaan asset |
| Permission metadata keuangan berbeda dari permission file | API/keamanan | Grant terpisah ditegakkan dan pembacaan file diaudit |
| Isolasi RestrictedEvidence | PostgreSQL + API | KTP/evidence tidak pernah muncul pada list, attach, atau delivery MediaAsset |
| Delivery publik untuk draft, stale, private, pending, rejected, quarantined, atau asset terlepas | API + CDN/cache | Tidak ada delivery publik |
| Perlombaan claim dengan cleanup, penghapusan versi tepat, Legal Hold | Konkurensi PostgreSQL + storage | Objek yang sudah di-claim/ditahan tidak dihapus; retry idempoten |
| Evaluasi policy retensi berdasarkan kategori/purpose | Unit + PostgreSQL | Trigger/durasi sesuai kategori; tidak mengasumsikan TTL global |
| Legal Hold memblokir penghapusan objek utama dan turunan | API + worker + storage | Hold menjadi otoritas, diaudit, dan mencegah seluruh jalur penghapusan |
| Retensi lintas DB, versi objek, variant, cache CDN, dan backup | Worker + integrasi provider | Penghapusan dapat diaudit, diulang, direkonsiliasi, dan masa berlaku backup terdokumentasi |
| Erasure Participant/Booking dengan FK Finance, immutable allocation/refund, dan Departure History | PostgreSQL + domain integration + concurrency | PII dianonimkan dan pointer dilepas; fakta finansial/history tidak terhapus/cascade; hard DELETE hanya setelah dependency preflight |
| Restore DB/PITR/object version yang memuat data sebelum erasure | Restore drill + worker + storage integration | Instalasi tetap quarantine/non-public; tombstone/deletion ledger diputar ulang, Legal Hold dicek, object versions diverifikasi sebelum traffic dibuka |
| MediaAsset purpose retention dengan financial source association | PostgreSQL + worker + storage integration | Asset CMS/Catalog mengikuti lifecycle purpose; REFUND_PROOF/EXPENSE_ATTACHMENT mengikuti kewajiban sumber Finance; exact object version/variant/cache/backup tiap target direkonsiliasi |
| Gangguan storage/scanner/CDN/KMS/worker dan alert backlog | Integrasi observability | Alert muncul dengan diagnostik yang sudah direduksi dan pemilik tindak lanjut jelas |
| Rekonsiliasi objek/baris yatim dan retry penghapusan | Integrasi worker | Rekonsiliasi dapat dilaporkan, dibatasi, dan idempoten |
| Unggah CMS/Catalog, status scan, attach, publish, retry | Browser E2E | UI terisolasi per domain mengikuti state server |
| Bukti/attachment keuangan dan akses terbatas | Browser E2E | Tidak ada URL publik; permission dan binding sumber tepat |

### 17.6 Tahapan eksekusi pengujian

1. **Persiapan kontrak:** pastikan requirement, keputusan bisnis, invariant API/schema, skenario pengujian, dan acceptance criteria saling tertaut.
2. **Pengujian implementasi:** jalankan unit, PostgreSQL integration, adapter contract, API authorization/CSRF, frontend component/accessibility, serta browser E2E sesuai risiko dan cakupan modul.
3. **Verifikasi rilis:** jalankan pengujian wajib pada exact release-candidate SHA dan konfigurasi environment yang relevan; catat workflow run, versi provider/environment, laporan, serta waiver yang disetujui pada Progress Implementasi.
4. **Batas klaim:** hasil hanya berlaku untuk commit dan environment yang benar-benar diuji. E2E tidak menjadi syarat kelengkapan dokumentasi, tetapi menjadi gate runtime untuk workflow yang memerlukannya.

### 17.7 Perbedaan dokumentasi lengkap dan implementasi lengkap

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

Kedua milestone ini tidak boleh disamakan. Kelengkapan spesifikasi tidak membuktikan implementasi, dan keberadaan source code tidak membuktikan kelengkapan dokumentasi maupun kesiapan deployment.

### 17.8 Kriteria Kesiapan Perubahan Implementasi

PR runtime di masa depan wajib:
- Menyebut SG dan klausul/kontrak yang ditetapkan secara spesifik.
- Merujuk matriks traceability ini dan skenario pengujian yang dicakup.
- Menyatakan kompatibilitas schema/API dan tidak mengubah kontrak yang telah ditetapkan secara diam-diam.
- Menyertakan pengujian positif, negatif, otorisasi, konkurensi, kegagalan, retry, dan audit sesuai ruang lingkup.
- Menyertakan observability operasional serta perilaku rollback/pemulihan.
- Tidak menyatakan seluruh SG selesai hanya berdasarkan satu PR modul parsial.

### 17.9 Pelacak terkait

- [Spesifikasi Implementasi Runtime checkout publik](../runtime/RuntimeOperations.md)
- [Spesifikasi Implementasi Runtime Media isolasi tujuan media](../runtime/RuntimeOperations.md)
- [Spesifikasi Integrasi Frontend checkout publik / isolasi tujuan media](../frontend/FrontendSpecification.md)
- [Spesifikasi Runtime Media](../runtime/RuntimeOperations.md)
- [Progress Implementasi](../implementation/ImplementationProgress.md) — satu-satunya sumber status implementasi dan evidence aktual.

### 17.10 Pemetaan acceptance keputusan bisnis lintas domain

Tabel ini adalah indeks traceability tingkat keputusan, bukan katalog skenario kedua atau sumber kebijakan. Detail acceptance normatif berada pada §15.1–§15.7 dan suite skenario pengujian terkait; dokumen domain dokumen induk domain tetap menjadi pemilik aturan/kontrak. Status eksekusi dan evidence aktual hanya dicatat pada `ImplementationProgress.md`.

| ID uji | Domain | Rujukan skenario terperinci | Bukti penerimaan |
| Booking | §15.1 — pembatalan peserta dan pembatalan parsial rombongan | Hanya peserta target menjadi CANCELLED; peserta lain tetap aktif; slot tidak dialihkan otomatis; CapacityAllocation tidak dilepas otomatis |
| Booking/Payment | §15.1–§15.2 — forfeiture H-3 dan batas tagihan peserta | Peserta menjadi FORFEITED; slot dan seluruh paid-share peserta hangus; peserta lain tidak ikut hangus |
| Booking/Refund | §15.1–§15.2 — refund 0% pada H-0 | Refund 0%; peserta CANCELLED; slot hangus |
| Refund | §15.1 — batas kalender refund | Refund 100%/50%/0% dari nominal yang telah dibayar peserta terkait |
| Refund | §15.1 — refund parsial berbasis paid-share | Nominal tidak melebihi paid-share; satu payout sukses per Refund; attempt gagal tidak dihitung |
| Booking/Scheduling | §15.3 — batas reschedule satu kali | Maksimal satu kali; paling lambat H-7; harga sama; tanpa biaya tambahan; availability tujuan wajib |
| Identity/Booking | §15.5 — NIK typed-only tanpa unggahan KTP | NIK 16 digit sebagai string; terenkripsi/masked; tidak ada endpoint/UI/upload intent/scanner KTP |
| Payment/Integration | §15.6 — autentikasi dan rekonsiliasi callback Midtrans | Hanya callback tervalidasi yang dapat mengubah fakta pembayaran; seluruh anomali masuk exception/audit |
| Refund/Integration | §15.6 — capability refund provider dan payout manual tercatat | Refund otomatis hanya bila didukung; jalur manual memiliki payout reference dan bukti |

Atribusi pembayaran peserta harus dapat direkonsiliasi ke satu PaymentObligation dan settlement agregat Booking. Pengujian wajib mencakup rounding, partial refund, forfeiture, serta ceiling refund agar tidak ada jumlah yang dibayarkan/dikembalikan dua kali.

### 17.11 Gerbang Checkout dan Runtime

Pengujian migration wajib membuktikan invariant schema yang relevan, termasuk tidak adanya artefak upload KTP, field alamat terenkripsi, DP tepat 50%, integritas CapacityAllocation, dan satu payout sukses per Refund. Rujukan SQL behavior/catalog test harus dipertahankan pada traceability evidence yang sesuai; status ketersediaan file dan hasil eksekusinya dicatat hanya pada Progress Implementasi.

Kelulusan migration tidak membuktikan runtime checkout siap. Acceptance runtime wajib menguji transaksi penuh yang membuat Booking, peserta, context, allocation, PaymentObligation, grant, history, audit/Outbox, dan idempotency, termasuk deferred guard saat COMMIT.

Runtime acceptance yang tetap wajib mengikuti matriks checkout publik pada §4:

- Context Open Trip/Private Trip, cookie authority, Origin/CSRF, expiry/revocation, dan binding slot yang tepat.
- Kelengkapan Booker/participant, NIK 16 digit terenkripsi, usia minimal 17 tahun, dan perlindungan PII pada response/log.
- Commit atomik Booking dan seluruh resource terkait; idempotency untuk retry/duplikasi; rollback penuh ketika salah satu guard gagal.
- Penerimaan Private Trip Offer yang terikat pada grant Request dan checkout context Offer; satu konversi atomik tanpa kapasitas hold sebelum acceptance.
- Tidak ada upload KTP, `KTP_FRONT`, RestrictedEvidence identitas, scanner job, customer PaymentSubmission, atau `PAYMENT_PROOF` pada NUN V1.

Preflight database klien yang telah berisi data dan inventaris object historis tetap wajib sebelum deployment. Hasil clean migration CI tidak boleh dipakai sebagai bukti bahwa data production sudah dimigrasikan.

## 18. Kesiapan Rilis, Dependency, dan Risiko

Bagian ini menetapkan kriteria stabil untuk menilai kesiapan implementasi dan produksi. Status aktual per modul, PR, commit, CI, environment, dan tanggal verifikasi hanya dicatat pada tracker `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md); dokumen ini tidak menjadi dashboard status harian.

### 18.1 Model bukti dan otoritas status

Tiga lapisan bukti harus dibedakan:
1. Design/contract evidence: keputusan bisnis, domain model, schema target, API contract, security control, UI specification, dan acceptance criteria sudah terdokumentasi.
2. Repository/runtime evidence: source code, Prisma model/migration, controller/guard, worker, adapter, executable test, dan exact commit pada repository.
3. Environment/release evidence: populated-database preflight, provider sandbox/onboarding, staging/browser E2E, deployment, backup/restore drill, monitoring, key recovery, dan production smoke test.

Satu lapisan tidak menggantikan lapisan berikutnya. Prisma model tidak membuktikan runtime; backend runtime tidak membuktikan frontend integration; CI clean database tidak membuktikan populated client database; local backup tidak membuktikan recovery production.

- dokumen induk domain adalah pemilik kontrak/desain per domain.
- dokumen ini adalah pemilik test catalog, acceptance, release gates, residual risks, dan sign-off evidence.
- T adalah satu-satunya sumber status pekerjaan yang berubah: module checkbox, PR, commit SHA, CI run, test evidence, blocker, dan verification date.
- Setiap klaim test/CI harus mencantumkan exact SHA, workflow/run, event, dan cakupan. File test yang ada bukan bukti test tersebut pernah dieksekusi.
- Baseline source, exact SHA, workflow run, dan bukti environment dicatat pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md); dokumen ini hanya menetapkan jenis bukti dan kriteria penerimaannya.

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
- Inventory cookie-authenticated mutation wajib mencakup CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, PaymentException, dan seluruh controller mutasi lain yang masuk scope. Setiap route wajib memakai synchronizer-token `CsrfGuard` serta positive/negative route-level tests sebelum workflow Admin terkait diaktifkan. Origin middleware adalah mitigasi cross-origin, bukan pengganti CSRF token.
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

| Risiko | Exit criteria |
|---|---|---|
| Runtime/schema existing tidak terintegrasi ke consumer | Reuse runtime yang sudah ada; bukti API/UI/E2E harus menunjukkan consumer benar-benar terhubung. |
| Frontend repository terpisah dan scaffold belum tentu integrated | Public/Admin API integration, protected session, responsive/accessibility, dan browser E2E pada exact frontend commit. |
| Booking/Payment/Midtrans belum menjadi workflow end-to-end | Checkout, capacity, Booking transaction, provider sandbox/webhook, reconciliation, participant allocation, and browser E2E lulus. |
| CSRF/authorization route coverage tidak merata | Inventory seluruh cookie mutation, guard coverage, valid/invalid token tests, permission-denial and resource-scope tests. |
| Owner bootstrap dan credential custody | One-time production procedure, verified approver, secure credential handoff, MFA, audit, recovery path. |
| Populated database belum diverifikasi | Client-specific preflight, migration/backfill disposition, catalog assertions, compatibility and rollback evidence. |
| Legal basis/duration belum lengkap untuk kategori retensi opsional yang kelak diaktifkan | Sebelum kategori tersebut diaktifkan, Legal/Owner menyetujui duration/unit, typed subject assignment, Legal Hold, dan restore/recovery test. Ini bukan gate peluncuran umum NUN V1 dan tidak mengaktifkan generic Booking/Participant/Finance retention worker. |
| Media local runtime belum membuktikan staging/VPS production | Persistent volume, ClamAV, reverse proxy/no-store, storage preflight, backup/recovery, staging E2E. |
| Refund/Finance evidence dan archive boundaries | Complete payout/refund workflow, source reconciliation, private MediaAsset permission, no unsafe deletion, exact evidence. |
| CI/test result tidak mewakili seluruh environment | Exact SHA/run evidence plus separate browser, populated DB/storage, provider, staging and production verification. |
| Observability/recovery belum dibuktikan | Monitoring/alerting, on-call/incident ownership, off-site backup, key recovery, successful restore drill. |
| Over-engineering retention/archive/worker | Tidak menambah generic retention/Finance archive worker, role, service, atau infrastructure tanpa kebutuhan, policy, least-privilege, dan persetujuan. |
| API/frontend/domain contract drift | One canonical route/DTO/permission owner, generated/validated OpenAPI, contract tests, cross-reference audit. |
| Public checkout privacy/abuse | Server-side validation, encryption, rate limit, log redaction, idempotency, abuse tests, browser E2E. |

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
1. Finalisasi –dokumen ini parent dan appendix yang memiliki detail teknis unik.
2. Crosswalk seluruh source lama; pastikan tidak ada business decision, invariant, field/enum/constraint, route/DTO/error/permission, skenario pengujian, acceptance, dependency, risk, atau legal/operational boundary yang hilang.
3. Jalankan link/heading/ID/term/status/traceability integrity audit.
4. Migrasikan seluruh status progres ke tracker `ImplementationProgress.md`; parent docs menyimpan kontrak stabil, bukan status harian.
5. Bersihkan source lama hanya setelah crosswalk terbukti lengkap; jangan menghapus berdasarkan nama atau status historical semata.
6. Perbarui README/dashboard setelah parent stabil.
7. Lakukan final diff review dan jalankan CI sekali pada penutupan.
8. Sajikan hasil audit, daftar file yang dipertahankan/dihapus, exact SHA, CI evidence, dan residual risk.
9. Tunggu persetujuan eksplisit Owner sebelum implementation/coding dimulai.

Persetujuan atas rencana konsolidasi atau readiness planning bukan persetujuan untuk mulai coding. Final Docs-First sign-off dan explicit user approval adalah gate terpisah dari production release approval.

## 19. Kriteria Penerimaan Frontend

Bagian ini adalah pemilik acceptance frontend. [Spesifikasi Frontend](../frontend/FrontendSpecification.md) menetapkan pengalaman UI, consumer behavior, dan integrasi; dokumen ini menetapkan acceptance/skenario pengujian. Browser E2E execution evidence, exact SHA, environment, dan tanggal verifikasi dicatat pada `ImplementationProgress.md`.

### 19.1 Checkout Publik

### Checkout Publik
- Jalur Open Trip dan Private Trip menggunakan typed context target yang tepat.
- Jumlah peserta tepat dan binding slot stabil setelah pengurutan ulang.
- Seluruh field wajib serta umpan balik usia/kelayakan benar.
- NIK ditangani sebagai string dan angka nol di depan tetap terjaga.
- Label UI dipetakan ke kode gender kanonis.
- Checkout tidak menyediakan unggahan foto/scan KTP; NIK diketik sebagai string 16 digit.
- Checkout hanya bergantung pada kelengkapan/validitas field peserta dan validasi server; tidak ada evidence identitas atau status scanner sebagai prasyarat checkout.
- Booker attestation merupakan satu pernyataan untuk seluruh rombongan.
- Pengiriman idempoten tidak membuat Booking duplikat saat retry.
- Pembayaran tetap first-party; transaksi/provider event yang belum diakui tidak pernah ditampilkan sebagai lunas/confirmed.
- Total dan status kewajiban/pembayaran provider ditampilkan pada tingkat Booking. Ledger alokasi internal per peserta dipakai Admin/Finance untuk menghitung share, refund, dan forfeiture; tidak ada PaymentObligation atau transaksi provider individual per peserta.
- DP tepat 50% yang terverifikasi dapat menghasilkan Booking `CONFIRMED` dengan PaymentObligation `PARTIALLY_PAID`; UI tidak boleh menganggap kombinasi ini inkonsisten.
- Data sensitif tidak muncul pada browser storage, analytics, logs, atau session replay.

### CMS Team & Guide Directory
- `/team` menggabungkan published Page `TEAM_DIRECTORY` dan `GET /public/team-members` sebagai sumber terpisah; heading/intro/teamSummary berasal dari PageRevision, profile cards dari TeamMemberProfile ACTIVE/PUBLISHED. Gunakan pagination envelope dari server; kategori tanpa profil aktif tidak perlu ditampilkan.
- `teamSummary` bersifat editorial/manual dan tidak dihitung dari Booking/Departure/Review atau berubah otomatis saat profil diedit.
- Page belum published menghasilkan 404; perubahan profil tidak memutasi PageRevision; cache page/list/detail mengikuti revision/version masing-masing.
- `/team/:slug` menampilkan hanya allowlisted published detail. Field null disembunyikan; tripCount 0 sah; ratingValue/reviewCount harus sama-sama null atau rating 0–5 dan reviewCount minimal 1; pengalaman/tahun mulai divalidasi server; tidak ada agregasi otomatis.
- CTA berlabel “Konsultasi Private Trip” memakai `cta` server-computed dari published profile dan published SiteConfigurationRevision; pesan menyebut nama profil saja, tidak menyertakan role label, dan tidak membuat Booking/Offer/capacity/payment/assignment. Jika `cta` null, sembunyikan tanpa fallback.
- PublicMediaRef hanya memakai delivery reference dari MediaDeliveryService; UI tidak boleh membaca storage key, object version, provider ID, archive locator, atau URL bucket. Foto harus CLEAN/PUBLIC/CMS_CONTENT dan terikat revision published dari profil ACTIVE.
- Admin preview memerlukan `cms.team_member.preview`, exact revision scope, binary preview terotorisasi, dan `Cache-Control: no-store`; draft tidak masuk public cache/CDN atau menghasilkan URL media publik.
- Publish/unpublish/archive/reorder dan perubahan kontak resmi menginvalidasi cache terkait secara idempoten; unpublish/archive harus menghasilkan 404 setelah invalidasi, bukan menyajikan cache lama.
- Profil tidak mengungkap data pribadi, tidak membuat akun/role Identity, dan tidak menjadi CrewProfile/DepartureCrewRosterEntry.

### Isolasi Tujuan Media
- Pustaka media CMS dan Catalog terisolasi.
- Purpose/visibility/scan status tidak pernah dianggap otoritatif dari client.
- State unggahan dan scan dibedakan serta ditampilkan secara akurat.
- Asset yang belum bersih, ditolak, dikarantina, privat, stale, atau salah purpose tidak dapat di-attach/publish/delivery.
- Lampiran keuangan tetap terbatas dan terpisah dari CMS/Catalog.
- Restricted Evidence tidak pernah muncul pada UI MediaAsset.
- Permission metadata dan binary read dibedakan.
- Perilaku expiry, retry, penghapusan, dan cache invalidation mengikuti response server.

### 19.2 Admin Identity, Staff Directory, dan RBAC

| Skenario | Hasil wajib |
|---|---|---|
| Login dengan MFA aktif | Dashboard tidak terbuka sebelum challenge berhasil |
| Password reset request untuk email ada/tidak ada | Pesan UI generik identik; tidak ada account enumeration |
| Password reset berhasil | Session dicabut; MFA tetap aktif; login ulang diwajibkan |
| Invitation create/resend/revoke | Aksi permission-gated, step-up, reason, dan idempotency; token tidak terekspos |
| Invitation acceptance | Token invalid/expired/replayed ditolak; tidak ada password via email |
| Suspend/disable/revoke sessions | UI mengonfirmasi dampak; refresh state; tidak menganggap session lama valid |
| Reactivate | Hanya SUSPENDED yang dapat diaktifkan; session lama tidak dipulihkan |
| RBAC grant/revoke | Hanya role delegable; tidak ada editor catalog; perubahan berasal dari server |
| Last Owner / MFA recovery | Tidak ada UI bypass atau endpoint yang tidak disetujui |
| 401/403/409/422/429 | Error aman, dapat ditindaklanjuti, tanpa secret/PII mentah |
| Staff directory read | Filter/pagination allowlist; lifecycle status tampil; credential dan PII tidak perlu tidak pernah dirender |

Acceptance UI Identity melengkapi, bukan menggantikan, backend test ..014, ..012, ..014, ..008, , dan ..006. Browser E2E wajib mencakup login/MFA, invitation, password recovery/change, staff lifecycle, RBAC, CSRF, session revocation, dan recovery.

### 19.3 CrewProfile dan Departure Crew Roster

- Daftar CrewProfile dan roster menampilkan hanya field yang diizinkan dan tidak membocorkan kontak privat.
- Admin dapat membuat/mengubah/menonaktifkan CrewProfile sesuai permission dan versioning.
- Admin dapat membaca/menambah/mengubah/menghapus roster untuk Departure yang tepat.
- Label peran bebas, notes opsional, dan optimistic concurrency ditangani dengan benar.
- Duplicate, inactive CrewProfile, stale version, idempotency conflict, not-found scope, dan authorization errors memiliki state UI yang jelas.
- Tidak ada attendance/check-in, konfirmasi kru, overlap automation, CrewAssignment, atau handoff TripExecution.
- Route-level CSRF positive/negative tests untuk seluruh CrewProfile/CrewRoster mutations lulus sebelum UI/runtime diaktifkan.

### 19.4 Sitemap, URL, SEO, dan Navigasi

- Semua URL publik memiliki definisi halaman dan sumber data.
- Halaman detail menggunakan slug stabil, termasuk detail profil Tim/Pemandu.
- Direktori Tim/Pemandu hanya menyajikan profil ACTIVE + PUBLISHED; halaman detail tidak membocorkan draft atau data pribadi.
- CTA profil hanya merender URL `cta` hasil komputasi server dari published profile dan published SiteConfiguration; jika kontak resmi tidak tersedia, CTA disembunyikan. CTA tidak membuat Booking atau penugasan kru.
- Preview Admin profil menggunakan permission `cms.team_member.preview`, pemeriksaan scope revision, dan `Cache-Control: no-store`; tidak ada preview publik/shareable.
- Filter dan paginasi memiliki kontrak query terdokumentasi.
- Status publikasi dihormati API.
- Portal internal dan Finance berada pada satu aplikasi admin dengan kontrol izin.
- Tidak ada data privat yang bocor melalui URL atau API publik.
- Semua tindakan memiliki hasil API yang didefinisikan.
- Sitemap dan kontrak API diperbarui bersama saat rute/fitur berubah.
