# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status: audit statis dan PostgreSQL migration/catalog CI terhadap `main` per 12 Desember 2026. Main memiliki 100 Prisma model/tabel, 876 scalar columns, delapan migration, dan CHECK scope SG-003. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4` setelah PR #98; migration SG-003 menambahkan satu CHECK constraint tanpa menambah tabel atau kolom. Tidak ada klaim database production telah dimigrasikan.

## 1. Hasil cakupan

| Pemeriksaan | Hasil |
|---|---:|
| Prisma model / tabel aplikasi | 100 |
| Scalar columns pada Prisma schema | 876 |
| Foreign key | 187 (33 composite) |
| Unique index non-primary | 122 (25 partial/expression) |
| Operational index | 48 |
| CHECK constraint | 198 (197 baseline main + 1 constraint scope eksekusi SG-003) |
| Trigger buatan pengguna | 53 |
| Scope template PRE_TRIP SG-003 | Ditolak oleh CHECK; hanya ON_TRIP/POST_TRIP |
| Tabel roster Departure SG-004 | Belum dimigrasikan; kontrak roster sederhana sudah ditetapkan, migration persistence masih menunggu implementasi |

Logical Schema, Data Dictionary, DDL Design, Prisma Schema, dan migration chain merupakan kumpulan sumber untuk audit ini. [Rekonsiliasi Desain Schema](../implementation/schema-design-reconciliation-identity-and-roster.md) mencatat discrepancy yang diketahui dan migration target; dokumen tersebut tidak mengubah schema fisik saat ini. CI migration/catalog membuktikan database PostgreSQL 18.7 yang kosong dapat dimigrasikan dan constraint/index/trigger yang diperiksa tersedia. CI tidak membuktikan keamanan data production yang sudah terisi atau perilaku runtime.

## 2. Milestone schema yang sudah diimplementasikan

- Persistence checkout SG-001 telah digabung melalui PR #40: perluasan field peserta, Booker attestation, checkout context, participant slot, dan artefak unggahan sementara Restricted Evidence dari rancangan lama. Keputusan Owner 9 Desember menghapus upload KTP; artefak lama tidak boleh digunakan dan harus dibersihkan melalui migration additive sebelum runtime checkout.
- Isolasi purpose media SG-008 telah digabung melalui PR #46: purpose MediaAsset, MediaAssetUploadIntent, allowlist lima purpose, target finansial bertipe, association-purpose guard, publication guard, dan financial claim satu kali.
- Migration penutupan scope SG-003 `20261208100000_sg003_execution_checklist_scopes` menambahkan `operational_checklists_scope_v1_ck`. Migration gagal secara tertutup jika terdapat nilai scope legacy/tidak dikenal; migration tidak menghapus atau mengklasifikasikan ulang row secara diam-diam.
- DepartureCrewRosterEntry SG-004 tetap menjadi kemampuan schema yang didefinisikan secara terpisah, tetapi migration persistence belum dibuat. Manifest peserta V1 diturunkan dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat.

## 3. Batas schema utama

### Booking dan Restricted Evidence

- BookingParticipant bukan akun User.
- Record context/slot checkout SG-001 saat ini merupakan state intake sementara. NUN V1 hanya mengirim NIK sebagai teks; tidak ada upload KTP, KTP_FRONT, claim RestrictedEvidenceRecord, atau prasyarat scanner pada checkout.
- Baseline Prisma/main masih memiliki guard legacy NIK/KTP_FRONT/ktp_address dari desain sebelumnya. Ini bukan kontrak NUN V1 setelah keputusan 9 Desember: NUN hanya mengetik NIK dan alamat terdaftar, tanpa foto KTP. Guard KTP_FRONT harus dihapus dan field alamat diubah ke abstraksi generik melalui migration additive sebelum runtime checkout serta sebelum Core digunakan ulang.
- Desain target Core menggunakan jenis dokumen identitas generik, konteks penerbit bila diwajibkan, referensi identitas terenkripsi, alamat terdaftar generik, serta kebutuhan Restricted Evidence yang ditentukan policy.
- Restricted Evidence tetap terenkripsi/privat dan tidak pernah menjadi MediaAsset.

### CMS, Catalog, dan media keuangan

- Baseline `main` tetap memiliki 100 tabel/model dan 876 scalar columns; tiga tabel `team_member_profiles`, `team_member_profile_revisions`, dan `team_member_profile_revision_media` adalah target additive PR implementasi berikutnya dan tidak termasuk angka baseline tersebut.
- Team Directory tidak mengganti `CrewProfile`/`CrewAssignment`; profil publik CMS adalah aggregate terpisah. DDL target mensyaratkan composite owner/revision pointer, satu draft per owner, lifecycle status terpisah, revision immutable, media association revision-bound, dan gate CMS_CONTENT + CLEAN + PUBLIC.
- Migration Team Directory harus menambahkan unique slug/category/status/sort-order constraints, deferred owner/revision pointer validation, revision transition/immutability trigger, portrait partial unique index, owner/revision + purpose guard untuk asosiasi media, publication gate Team, dan coverage inventory/orphan cleanup asosiasi kesepuluh. Preflight tidak boleh mengklasifikasi ulang atau menghapus asset yang sudah ada.
- Migration Team Directory tidak memerlukan backfill profil karena tabel target baru; tetap jalankan preflight read-only terhadap integritas purpose/asosiasi MediaAsset baseline, cek konflik nama tabel/index/trigger, dan pastikan sembilan baseline association/reference paths tersedia dan seluruh 13 trigger enforcement SG-008 baseline aktif: lima purpose-association, tiga asset/upload-intent lifecycle/immutability/visibility, tiga financial-claim, dan dua deferred integrity/claimed-source; lalu tambahkan association path kesepuluh dan purpose-association trigger keenam untuk Team Directory.

- Allowlist purpose MediaAsset: CMS_CONTENT, CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT.
- Asset CMS dan Catalog berada pada domain purpose terpisah. Bukti keuangan bersifat privat/terbatas.
- OPERATIONAL_PRIVATE dikecualikan sampai terdapat asosiasi Operations/Crew yang nyata.

### Operations dan Crew

- `operational_checklists.scope` hanya ON_TRIP atau POST_TRIP; tidak ada model persiapan/readiness PRE_TRIP.
- ChecklistRecord tetap terikat pada TripExecution.
- CrewProfile dan CrewAssignment merupakan model yang sudah ada; CrewAssignment tetap terikat pada eksekusi.
- Roster kru Departure sederhana merupakan kontrak record terpisah, bukan perluasan CrewAssignment. Migration persistence-nya belum diimplementasikan. Target tabel/constraint dan perilaku snapshot history telah ditetapkan pada desain rekonsiliasi schema.

## 4. Batas verifikasi CI

Jalur CI `main` saat ini memvalidasi Prisma schema/client generation, penerapan migration pada PostgreSQL kosong, catalog assertion, behavior probe purpose media SG-008, assertion/probe scope checklist SG-003, lint, typecheck, test, dan build. Main push CI #47930574976 lulus; validasi baseline schema lengkap berikutnya CI #47932644722 juga lulus. CI PR #62, #63, dan #64 dengan run #48238102958, #48238600676, dan #48238938738 merupakan bukti historis pipeline yang lulus setelah penyelarasan dokumentasi API, schema, serta business/product; tidak satu pun PR tersebut mengubah Prisma atau file migration. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4` menjalankan Prisma validation/generation, PostgreSQL 18.7 clean migration/catalog assertions, SG-008 preflight/behavior, lint, typecheck, tests, dan build setelah PR #97 yang dokumentasi-only.

Belum diverifikasi:
- preflight database target yang sudah berisi data dan inventaris object storage;
- kemampuan staging provider/scanner/CDN/KMS;
- perilaku runtime API/controller/frontend;
- migration roster kru Departure;
- migration policy dokumen identitas generik dan kompatibilitas KTP NUN;
- migration CHECK nama Booker tidak kosong dan preflight data yang sudah terisi;
- pengujian concurrency/keamanan/E2E untuk runtime domain;
- backup/restore production, monitoring, incident response, rollout, atau rollback.

## 5. Keputusan

Schema pada `main` telah melewati validasi migration/catalog CI untuk baseline yang dinyatakan di atas. Hal tersebut **bukan** persetujuan untuk production atau bukti bahwa runtime domain telah tersedia. Schema gap yang tersisa, audit dokumen, migration target berisi data, adapter provider, dan bukti runtime harus ditutup secara terpisah sebelum setiap modul dinyatakan siap.


## 6. Audit langsung migration dan catalog assertion (10 Desember 2026)

Pemeriksaan terhadap `main` pada 10 Desember 2026 mengonfirmasi 100 model Prisma, 100 tabel baseline, dan delapan direktori migration. Tiga model Team Directory belum ada pada Prisma maupun migration `main`; ketiganya adalah target additive. Model PaymentException, ledger alokasi transaksi-peserta, dan batch adjustment yang tercantum dalam desain juga belum tersedia pada Prisma `main` dan tetap membutuhkan migration tersendiri.

### 6.1 Urutan dan dependensi yang benar-benar ada

| Urutan | Migration | Fakta implementasi pada `main` |
|---|---|---|
| 1 | `20261205080000_initial_schema` | Membuat baseline 100 tabel beserta PK/index/FK awal. |
| 2 | `20261205090000_integrity_constraints` | Menambahkan FK komposit, unique/partial/expression index, CHECK, fungsi dan trigger integritas termasuk deferred pointer checks untuk Page, TravelProduct, dan SiteConfiguration. |
| 3–5 | MFA, rate-limit, recovery-code | Perubahan keamanan identitas yang berurutan; tidak menambahkan tabel Team Directory. |
| 6 | `20261207100000_sg001_booking_public_checkout` | Menambahkan checkout context/slot dan field peserta; juga masih membuat `temporary_restricted_uploads` serta guard KTP_FRONT warisan desain lama. |
| 7 | `20261207150000_sg008_media_asset_purpose_isolation` | Menambahkan purpose MediaAsset, upload intent, backfill purpose/intent finansial, unique proof binding, lima purpose-association triggers dalam sembilan association/reference paths baseline, serta keluarga trigger financial-claim, lifecycle/immutability/visibility, dan deferred integrity/claimed-source (13 trigger total). |
| 8 | `20261208100000_sg003_execution_checklist_scopes` | Menutup scope checklist PRE_TRIP; migration berhenti bila menemukan scope legacy/unknown yang belum ditangani. |

SG-008 bergantung pada relasi ke Booking, RefundPayoutAttempt, Expense, User, serta association tables yang dibuat sebelum migration tersebut. Urutan saat ini memenuhi dependensi itu. Team Directory harus dipasang setelah MediaAsset purpose dan guard SG-008 tersedia agar asosiasi media kesepuluh dapat langsung ditegakkan; tidak boleh ada periode runtime yang menerima asosiasi Team tanpa purpose guard.

### 6.2 Catalog assertion yang dijalankan saat ini

SQL `packages/database/prisma/tests/schema_catalog_assertions.sql` saat ini menegakkan angka baseline berikut: 100 tabel dan PK, 187 FK, 33 FK komposit, 122 unique index non-PK, 25 partial/expression unique index, 48 operational index, 198 CHECK, dan 53 user trigger. Script juga memeriksa object spesifik SG-001, SG-003, SG-008, serta beberapa trigger kritis. Angka 876 scalar columns dicatat oleh inventaris schema, tetapi tidak dihitung sebagai assertion eksplisit dalam script ini.

Angka catalog tersebut adalah baseline `main`, bukan target final setelah migration Team, PaymentException, participant lifecycle, atau ledger alokasi. Setiap migration baru wajib memperbarui angka dan daftar object yang diharapkan berdasarkan DDL yang benar-benar dibuat, lalu menguji clean deploy dari nol. Jangan mengubah ekspektasi hanya agar test lulus tanpa rekonsiliasi Prisma, migration, Data Dictionary, dan DDL.

### 6.3 Batas preflight dan deployment

- SG-008 memiliki dua lapisan preflight: blok `DO` di dalam migration yang fail-closed sebelum perubahan purpose, dan script read-only terpisah `preflight/sg008_media_asset_purpose_preflight.sql` untuk inventaris sebelum deploy.
- Script read-only hanya membuktikan konsistensi referensi/metadata database. Ia tidak memeriksa object storage, object version, byte aktual, atau checksum terhadap object. Verifikasi storage harus menjadi hasil terpisah dari adapter/manifest; metadata checksum yang terisi tidak cukup.
- Migration SG-008 sendiri melakukan update purpose MediaAsset, backfill MediaAssetUploadIntent untuk bukti finansial legacy, dan menulis AuditEvent. Ini bukan migration DDL-only dan tidak boleh diperlakukan seperti perubahan tanpa data.
- Delapan file migration `main` tidak memiliki wrapper transaksi eksplisit. Atomicity/partial-apply behavior harus dibuktikan terhadap versi Prisma Migrate yang dipakai, termasuk uji kegagalan di tengah file dan prosedur recovery; jangan menyimpulkannya hanya dari PostgreSQL DDL yang umumnya transaksional.
- Migration rollback untuk data/purpose/storage harus forward-fix atau restore terverifikasi. Tidak boleh menghapus object sumber atau data historis sebagai upaya rollback otomatis.
- SG-001 masih mempertahankan struktur upload KTP legacy. Penghapusan `temporary_restricted_uploads`, guard/constraint KTP_FRONT, dan ekspektasi catalog terkait merupakan migration cleanup additive tersendiri sebelum checkout runtime NUN; jangan menghapusnya langsung dari `main` atau menganggapnya sudah dibersihkan.

### 6.4 Gate Team Directory

Sebelum migration Team Directory diterima, catalog assertion harus memverifikasi tiga tabel target, semua FK owner/revision dan media, partial unique index satu DRAFT dan satu PORTRAIT, CHECK category/status/sort_order/revision state, trigger deferred pointer/lifecycle, trigger revision/association immutability, purpose guard kesepuluh, dan publication gate CLEAN + PUBLIC. Tambahkan behavior probes dan concurrency tests; jumlah object baru harus diturunkan dari migration final, bukan diperkirakan sekarang.


### 6.5 SG-001 cleanup — daftar object yang wajib direkonsiliasi

Audit SQL dan Prisma mengonfirmasi dependency KTP legacy berikut pada `main`:

| Area | Object legacy | Target migration additive |
|---|---|---|
| Tabel/model | `temporary_restricted_uploads` / Prisma `TemporaryRestrictedUpload` | Hapus setelah preflight dan preservasi historis. |
| Prisma relations | `PublicCheckoutContext.rel_temporary_restricted_uploads_checkout_context_id`; `CheckoutParticipantSlot.rel_temporary_restricted_uploads_participant_slot_id`; `RestrictedEvidenceRecord.rel_temporary_restricted_upload_claimed_evidence_record_id` | Hapus seluruh relation field; pertahankan relasi context-slot dan participant-slot. |
| RestrictedEvidence | `restricted_evidence_records_ktp_front_pair_ck`; `restricted_evidence_records_one_ktp_front_per_participant_uq` | Hapus aturan KTP-specific; pertahankan composite FK participant/Booking generik. |
| Deferred Booking guard | `enforce_v1_booking_checkout_completeness()` dan trigger pada Booking/Participant | Replace function untuk memeriksa Booker, participant completeness/count, dan slot/context saja; tidak query evidence/upload. |
| Deferred evidence guard | `restricted_evidence_v1_checkout_complete_at_commit` | Drop; RestrictedEvidence tidak memengaruhi commit checkout. |
| Deferred context guard | `enforce_public_checkout_context_completion()` / `public_checkout_contexts_completion_guard` | Replace agar validasi Booking target/count dan tepat jumlah slot saja; hapus claimed-upload count/binding. |
| Upload lifecycle | `prevent_claimed_temporary_upload_mutation()` / `temporary_restricted_uploads_claimed_immutable` | Drop setelah table/trigger dilepas. |

Jangan menghapus composite FK `restricted_evidence_records_participant_booking_fkey`: relasi tersebut bersifat generik dan melindungi scope record. Jangan menghapus `restricted_evidence_records` atau record historis. Preflight wajib menginventarisasi semua status upload, claimed evidence, object/version/checksum, retention, dan Legal Hold. Migration berhenti bila ada row/object yang belum memiliki disposition terverifikasi.

Setelah implementasi, schema catalog assertion harus tidak lagi mengharapkan tabel, index, CHECK, dan trigger KTP/upload yang dihapus. Jumlah catalog baru dihitung dari clean deploy aktual. Tambahkan behavior probe checkout tanpa evidence serta upgrade fixture legacy; catalog-only assertion tidak membuktikan behavior deferred trigger.

### 6.6 Audit field peserta dan DP SG-001 — 10 Desember 2026

- API menerima NIK sebagai string 16 digit; Prisma tidak memiliki kolom NIK plaintext dan menyimpan ciphertext pada identity_reference_ciphertext BYTEA. SQL SG-001 hanya memeriksa ciphertext tidak kosong. Format NIK dan enkripsi adalah tanggung jawab runtime; belum ada validasi format pada CHECK database.
- DOB diwajibkan pada intake versi 1, tetapi batas usia 17 tahun tidak ditegakkan oleh SQL CHECK. Server harus menghitung usia pada waktu checkout. Gender MALE/FEMALE sudah memiliki CHECK. ktp_address_ciphertext adalah alamat yang diketik, bukan file KTP; emergency contact wajib dan health notes opsional.
- Status peserta di main hanya ACTIVE. ACTIVE/CANCELLED/FORFEITED merupakan target migration additive, bukan status yang telah tersedia.
- SQL efektif DP pada main tidak tepat 50%: integrity migration awal menetapkan equality, lalu SG-001 menggantinya menjadi >=50% dan <100%. Catalog assertion dan probe DP juga menerima 50.01%/99.99%. Target migration dan assertion harus diperketat bersama menjadi equality 50%; preflight fail-closed untuk kewajiban legacy di luar 50%, tanpa mengubah riwayat pembayaran.
- Katalog baseline 100 tabel/PK, 187 FK, 33 FK komposit, 122 unique index non-PK, 25 partial/expression unique index, 48 operational index, 198 CHECK, dan 53 user trigger tetap merupakan hasil clean deploy main saat ini. Koreksi ekspresi CHECK DP tidak dengan sendirinya mengubah jumlah CHECK; jumlah final sesudah cleanup KTP harus dihitung ulang dari clean deploy, bukan ditebak.

#### 6.6.1 Audit kekuatan assertion catalog dan probe DP

Pembacaan langsung script `schema_catalog_assertions.sql` memperjelas perbedaan angka yang benar-benar ditegakkan dan angka yang hanya dilaporkan:
- Script memiliki IF assertion exact untuk 100 tabel, 100 PK, 187 FK, 33 FK komposit, 122 unique index non-PK, 25 partial/expression unique index, 48 operational index, dan 198 CHECK.
- `trigger_count` benar-benar ditegakkan: script menjalankan `IF trigger_count <> 53 THEN RAISE EXCEPTION`. Jadi 53 user trigger adalah exact-count assertion, bukan sekadar NOTICE. Script juga memeriksa nama trigger kritis satu per satu; kedua lapis assertion harus dipertahankan dan diperbarui bersama setelah cleanup.
- Catalog assertion masih mewajibkan artefak KTP legacy: dua index operasional dan dua partial unique index pada `temporary_restricted_uploads`, partial unique index `restricted_evidence_records_one_ktp_front_per_participant_uq`, tabel/kolom upload dan CHECK `temporary_restricted_uploads_scan_provenance_ck`, serta trigger `restricted_evidence_v1_checkout_complete_at_commit` dan `temporary_restricted_uploads_claimed_immutable`. Seluruh referensi tersebut harus dihapus/diganti sesuai target setelah migration cleanup; `public_checkout_contexts_status_expires_at_absolute_expires_at_idx`, slot uniqueness, serta guard checkout non-evidence tetap diuji.
- DP probe menyalin CHECK produksi dari `pg_constraint` ke temporary table. Pada kondisi main sekarang, probe secara eksplisit memasukkan 50.00%, 50.01%, dan 99.99% sebagai nilai yang diharapkan valid, lalu hanya menolak 49.99%, 100%, dan NULL. Ini membuktikan rentang lama, bukan aturan fixed 50%. Perbarui accepted set menjadi hanya 50.00%; uji penolakan 49.99%, 50.01%, 99.99%, 100%, dan NULL.
- Probe saat ini berada di dalam catalog assertion SQL, tetapi belum menguji deferred checkout trigger dengan transaksi Booking nyata. Dedicated SG-001 behavior probe tetap wajib; jangan menyamakan DP CHECK probe dengan end-to-end SG-001 behavior coverage.

#### 6.6.2 Dampak cleanup KTP terhadap catalog

Migration SG-001 membentuk temporary_restricted_uploads dengan satu PK, tiga FK, beberapa UNIQUE/CHECK constraints, dua partial unique indexes, dua operational indexes, serta satu trigger claimed-immutable. Ia juga menambah FK/unique relation ke tabel upload dari context, slot, dan RestrictedEvidence. Cleanup tidak boleh memperkirakan delta total hanya dari drop table: seluruh constraint/index/FK dan relation-backed object harus dihitung dari hasil clean deploy sesudah migration additive. Drop deferred evidence trigger dan penggantian fungsi guard juga mengubah user-trigger/function catalog. Catalog final harus diverifikasi dengan query yang sama seperti assertion CI dan dibandingkan terhadap expected inventory yang direview.

Dependency graph yang diperiksa langsung pada migration SG-001 dan schema Prisma:
- `enforce_v1_booking_checkout_completeness()` dipasang sebagai deferred constraint trigger pada `bookings`, `booking_participants`, dan `restricted_evidence_records`. Implementasi saat ini membaca Booking, peserta, slot, RestrictedEvidence, dan temporary upload; target mempertahankan trigger Booking + Participant, menghapus trigger RestrictedEvidence, lalu mengganti body function agar hanya memvalidasi attestation Booker, jumlah/kelengkapan peserta, dan binding slot/context. Jangan menghapus trigger pada Booking/Participant.
- `enforce_public_checkout_context_completion()` hanya dipasang pada `public_checkout_contexts`. Ia membaca Booking target/count, slot, temporary upload CLAIMED, RestrictedEvidence, dan peserta untuk membuktikan claim-to-slot. Target mempertahankan trigger context dan fungsi dengan validasi Booking target/count serta exact slot count; hapus seluruh query/count/binding upload/evidence.
- `prevent_claimed_temporary_upload_mutation()` hanya dipakai oleh `temporary_restricted_uploads_claimed_immutable`. Drop trigger bersama tabel dan drop function sesudah dependency trigger dilepas.
- `protect_public_checkout_context_identity()`, `reject_checkout_participant_slot_mutation()`, dan `prevent_intake_version_downgrade()` tidak bergantung pada KTP/upload. Pertahankan fungsi dan trigger masing-masing: context identity immutable, slot immutable, dan intake version monotonic pada Booking/Participant.
- `restricted_evidence_records_participant_booking_fkey` adalah composite FK generik yang ditambahkan SG-001 untuk konsistensi scope evidence; tetap pertahankan. FK awal `restricted_evidence_records_participant_id_fkey`, `restricted_evidence_records_booking_id_fkey`, retention policy, dan created-by juga bukan objek KTP-only.
- Upload table memiliki 3 FK (context; slot+context composite; claimed evidence), 2 unique constraints (storage key dan claimed evidence id), 9 CHECK constraints, 2 partial unique indexes, 2 operational indexes, 1 PK, dan 1 trigger. Drop table akan menghapus objek internal tersebut; migration tetap harus melepas relation Prisma dan membersihkan assertion object-name yang merujuknya.
- Pada RestrictedEvidence, hapus hanya `restricted_evidence_records_ktp_front_pair_ck` dan `restricted_evidence_records_one_ktp_front_per_participant_uq`. Jangan menghapus `restricted_evidence_records_storage_key_key`, composite participant/Booking FK, maupun generic FKs.
- Pertahankan `public_checkout_contexts_status_expires_at_absolute_expires_at_idx`, `checkout_participant_slots_checkout_context_id_slot_number_key`, `checkout_participant_slots_id_checkout_context_id_key`, dan `booking_participants_checkout_participant_slot_id_key`. Ketiganya menjaga expiry/context-slot/participant-slot invariants yang masih dipakai tanpa KTP.

Urutan implementasi cleanup yang aman: (1) preflight + disposition manifest historis upload/evidence/storage; (2) drop deferred RestrictedEvidence trigger; (3) replace dua completion functions dan pertahankan trigger Booking/Participant/context; (4) drop upload-only trigger lalu upload table, constraints/index/FKs otomatis; (5) drop fungsi claimed-upload yang sudah tidak direferensikan; (6) hapus Prisma model/relations dan KTP-only CHECK/index; (7) revisi catalog assertions untuk nama objek dan exact count. Trigger count baseline 53 berkurang dua menjadi 51 jika cleanup hanya menghapus dua trigger upload/evidence dan tidak ada perubahan trigger lain; 51 adalah ekspektasi aritmetis sementara, bukan angka final sebelum clean deploy CI membuktikannya.


**Proyeksi aritmetis katalog (sementara, diturunkan dari definisi query catalog dan object migration):** jika cleanup hanya menghapus `temporary_restricted_uploads`, tiga FK-nya, dua unique constraints-nya, sembilan CHECK upload, dua partial unique upload index, dua operational upload index, satu KTP_FRONT CHECK, satu KTP_FRONT partial unique index, deferred evidence trigger, dan upload immutable trigger—tanpa object lain berubah—maka expected count kandidat menjadi: 99 tabel, 99 PK, 184 FK, 32 composite FK, 117 non-PK unique indexes, 22 partial/expression unique indexes, 46 operational indexes, 188 CHECK, dan 51 user triggers. Perhatian: partial unique indexes juga termasuk dalam total `unique_index_count`, sehingga total unique turun lima (dua unique constraint indexes + tiga partial unique indexes), bukan hanya dua. Ini proyeksi yang dapat diaudit dari inventory, tetapi bukan pengganti clean deploy; migration final dan CI harus membuktikan angka aktual sebelum expected values dikunci.

## 7. Audit Domain ↔ Database ↔ Transaction Consistency — 10 Desember 2026

### Baseline `main` yang diverifikasi

Inspeksi langsung `packages/database/prisma/schema.prisma` dan migration SG-001 pada `main` menemukan:
- `PaymentObligation.amount_due` dan `deposit_amount` memakai Decimal(14,2). SQL efektif SG-001 tetap menerima deposit `>= 50%` dan `< 100%`; ini tidak memenuhi keputusan produk fixed 50%.
- Model `Refund` masih memiliki `payment_transaction_id` NOT NULL dan belum memiliki `booking_participant_id` maupun `RefundPaymentTransactionSource`/join table. Model Refund saat ini belum merepresentasikan refund peserta multi-sumber.
- `PaymentTransactionParticipantAllocation` dan `PaymentAllocationAdjustment` belum ada pada Prisma/migration `main`; seluruh ledger per peserta dan adjustment merupakan target additive.
- Status `BookingParticipant` pada main masih ACTIVE saja; lifecycle CANCELLED/FORFEITED dan scope cancellation participant tetap target migration additive.
- Migration SG-001 masih membangun TemporaryRestrictedUpload/KTP_FRONT dan deferred completion guard berbasis evidence. Cleanup checkout tanpa upload KTP tetap menjadi migration gate terpisah yang sudah dicatat pada audit SG-001.

### Temuan dan koreksi kontrak

1. Spesifikasi transaksi global masih memakai frasa “DP terverifikasi minimal 50%”. Frasa diperbaiki menjadi tepat 50%; acceptance test DP sekarang menerima hanya 50.00% dan menolak 49.99%, 50.01%, 99.99%, 100%, dan NULL.
2. DDL FK langsung `Refund.payment_transaction_id` ditandai sebagai pointer legacy nullable setelah migration; sumber canonical baru adalah `refund_payment_transaction_sources` yang dapat memuat DP dan BALANCE.
3. Migration Refund wajib memetakan historis secara fail-closed. Main tidak menyimpan participant attribution pada Refund, sehingga peserta dan source_amount historis tidak boleh ditebak. Pointer legacy dipertahankan; source join hanya di-backfill bila semua identitas dan nominal dapat dibuktikan.
4. Adjustment ledger diperketat: selain zero-sum dan nonnegative, net allocation peserta/transaksi tidak boleh turun di bawah source_amount Refund aktif yang telah dikomitmenkan. Race adjustment-versus-refund diuji dengan lock order kanonis.
5. Precision uang `numeric(14,2)` membatasi currency exponent 0–2. NUN V1 memakai IDR (0 digit pecahan), tanpa FX; currency exponent 3 tidak boleh diaktifkan sebelum precision dan rounding contract diperluas.

### Traceability dan test coverage

- PAY-ALLOCATION-001..006 kini didefinisikan untuk pembagian per peserta, largest-remainder, komponen bersama, composite scope, dan read minimization.
- PAY-ALLOC-007..012 kini didefinisikan untuk zero-sum, scope integrity, nonnegative conservation, refund backing, race condition, dan idempotency.
- Data Traceability PAY-011/PAY-012 diperbarui untuk mencerminkan gap Prisma main dan test IDs yang kini benar-benar didefinisikan.
- Semua perubahan hanya dokumentasi; tidak ada perubahan Prisma, migration SQL, database, atau runtime.

### 7.1 Gross obligation vs collectible balance

`PaymentObligation.amount_due` tetap gross Booking snapshot. CollectibleBalance untuk penagihan dihitung dari remainingAmount peserta ACTIVE; peserta CANCELLED/FORFEITED dikeluarkan dari collectible balance tanpa mengubah gross amount_due atau transaksi historis. Unpaid share peserta CANCELLED tidak dialihkan ke peserta lain; paid-share mengikuti refund policy snapshot. Status PaymentObligation tetap mengukur coverage terhadap gross amount_due dan bukan ukuran collectible outstanding.

## 8. Audit FK CapacityAllocation — Prisma vs migration — 10 Desember 2026

Pemeriksaan langsung terhadap `packages/database/prisma/schema.prisma` dan migration `20261205090000_integrity_constraints` menemukan drift spesifik:

- Prisma `CapacityAllocation` mendefinisikan dua FK independen: `booking_id → bookings.id` dan `departure_id → departures.id`.
- Migration SQL menambahkan composite FK tambahan `capacity_allocations_booking_departure_fkey` pada `(booking_id, departure_id) → bookings(id, departure_id)`.
- Composite FK tambahan tersebut bertentangan dengan reschedule yang wajib memperbarui `Booking.departure_id` sambil mempertahankan allocation sequence 1 RELEASED pada Departure asal.

Migration additive yang direncanakan harus melakukan preflight referential integrity dan memastikan allocation ACTIVE cocok dengan Booking.departure_id, kemudian menghapus hanya `capacity_allocations_booking_departure_fkey`. Dua FK independen yang sudah ada tetap dipertahankan. Tidak ada backfill atau perubahan row allocation; test upgrade harus membuktikan row RELEASED historis tetap valid dan sequence 2 ACTIVE menunjuk Departure baru.

### 8.1 Dampak unique index pendukung

Initial migration `20261205080000_initial_schema` membuat `bookings_id_departure_id_key`; Prisma model `Booking` mendeklarasikan `@@unique([id, departure_id])`. Integrity migration berikutnya memakai pasangan tersebut sebagai target composite FK CapacityAllocation. Karena target model menggunakan FK independen dan allocation RELEASED harus menyimpan Departure historis, migration forward-only harus melepas `capacity_allocations_booking_departure_fkey` terlebih dahulu, lalu menghapus `bookings_id_departure_id_key` dan deklarasi Prisma `@@unique([id, departure_id])`. Preflight harus memastikan tidak ada FK lain yang bergantung pada index tersebut.




**Subsequent implementation branch update:** PR #112 now applies M1A–M1D as four additive migrations. On that branch only, the SG-001 upload table/KTP-only guards are removed, `ktp_address_ciphertext` is renamed to `registered_address_ciphertext`, the exact 50% DP and Booker full_name checks are enforced, the invalid CapacityAllocation composite FK/supporting index are removed, and one successful RefundPayout per Refund is enforced. Main remains the eight-migration/100-table baseline until PR #112 is merged.

## 9. MediaAsset lifecycle schema / Data Dictionary / DDL cross-audit — 11 Desember 2026

### Temuan dan alignment

1. **MediaAsset logical schema drift:** Logical Schema previously listed only the pre-lifecycle columns. It now explicitly includes target-additive `storage_object_version`, `public_delivery_blocked_at`, `storage_delete_reserved_at`, `storage_delete_started_at`, `storage_deleted_at`, and `updated_at`, and marks all absent from main. Data Dictionary/DDL remain the detailed source for type, immutability, lock gate, and tombstone behavior.
2. **UploadIntent lifecycle parity:** Logical Schema now lists `delete_reserved_at` and `deleted_at` and the target DELETING/DELETED state transitions, while preserving the distinction between intent-local reservation and asset-wide MediaAsset latch.
3. **Finance archive source-map identity:** Data Dictionary and DDL now agree that each archive-source row stores `media_asset_id`, references archive by composite `(finance_evidence_archive_id, media_asset_id)`, and must prove the selected typed Finance source FK points to that same MediaAsset. A one-non-null typed-source CHECK alone is insufficient. Archive metadata required at creation is NOT NULL; copied/verified timestamps remain lifecycle nullable. Archive generations are immutable and scoped per exact source object version.
4. **Outbox persistence:** The three event names are registered against the existing `outbox_messages` table, not modeled as new tables or public endpoints. Event identity/payload remain immutable; reservation + Outbox commit atomically; consumers reload authoritative facts and use deduplication, DB-time leases/fencing, retry/dead-letter, and guarded replay.
5. **Target migration dependency:** Finance archive/source-map tables are created after MediaAsset and all four typed Finance source tables; RetentionSubject/Assignment and direct LegalHoldSubject FK are additive, with deterministic legacy-hold mapping. None of these target tables/columns/workers is claimed as present on main.
6. **Implementation status:** Prisma implementation status now lists the MediaAsset lifecycle/archive/Outbox schema gaps explicitly. Existing main baseline remains 100 models/8 migrations; docs-only target additions do not change catalog counts.

### Acceptance / limits

- Cross-document acceptance: exact object-version pinning; irreversible asset-wide latch; intent-local state parity; one typed source per archive-source row plus same-MediaAsset composite identity; complete source map before VERIFIED; separate archive-copy and original-delete events; Legal Hold lock/recheck; proof-read phase boundary; tombstone retention; and no storage I/O under DB locks.
- No Prisma schema, SQL migration, database, runtime, Outbox producer/consumer, storage/archive adapter, or executable test was changed or run. This audit updates documentation only. Main implementation status and global Docs-First sign-off remain unchanged.


## 10. Migration dependency and execution-plan cross-audit — 11 Desember 2026

### Findings

1. **Clean-deploy vs populated-upgrade gap:** Existing CI evidence validates the eight-migration baseline on an empty PostgreSQL database. It does not prove that MediaAsset rows, UploadIntent lifecycle, Finance source associations, polymorphic Legal Hold subjects, provider object versions, or backup/object-store split points can be migrated safely. A read-only M0 inventory and populated-upgrade test are now explicit gates.
2. **Typed dependency ordering:** RetentionSubject/Assignment and direct LegalHoldSubject FK depend on deterministic mapping of current Legal Hold subjects. FinanceEvidenceArchiveSource depends on all four typed Finance source relations and MediaAsset; if PaymentException/Resolution persistence is introduced separately, archive migration must depend on that migration. No placeholder source table or FK is allowed.
3. **Expand/contract sequencing:** New MediaAsset version/latch/tombstone fields and UploadIntent delete timestamps/state are additive and nullable initially. Outbox reuses the existing `outbox_messages` table. API/worker activation remains OFF through schema deploy, catalog validation, provider version proof, and compatible application rollout.
4. **No inferred historical provenance:** Null object version, ambiguous storage key, unknown Finance FK consumer, or unresolved polymorphic Legal Hold subject remains quarantine/no-action. No upload timestamp or guessed lifecycle event creates RetentionAssignment eligibility.
5. **Trigger/function dependency:** New association/source guards are installed only after all referenced relations exist. Dependent functions are replaced before obsolete triggers are removed; catalog assertions verify both presence of new guards and absence of obsolete guards. Deferred archive VERIFIED guard proves same-MediaAsset source identity and complete mapping.
6. **Destructive boundary and recovery:** Orphan cleanup, Finance archive copy, and Finance original deletion are separate worker gates. Original-delete activation is last; `storage_delete_started_at` is irreversible and set only after final Legal Hold/source-map/version/lease recheck. Provider ambiguity, interrupted I/O, or split-point restore preserves copies and quarantine.
7. **No migration-side external I/O:** SQL migrations only alter/validate DB schema and deterministic metadata. Object storage copy/delete, provider lookup, encryption-key validation, and archive read-back occur through workers/adapters after committed reservations and outside DB locks.

### Approved target execution order (not yet implemented)

- **M0:** read-only inventory + disposition manifest for all current references, source FK consumers, Outbox, Retention/Legal Hold, provider versions, and backups.
- **M1:** expand-only MediaAsset/UploadIntent columns, state checks, indexes; retain nullable legacy compatibility and keep flags OFF.
- **M2:** typed RetentionSubject/Assignment and deterministic LegalHoldSubject mapping/FK; unresolved rows remain legacy/quarantined.
- **M3:** ensure all four Finance source relations exist; create immutable FinanceEvidenceArchive generations and typed source map with composite MediaAsset identity and deferred completeness guard.
- **M4:** install lifecycle/source-association/transition guards in dependency order and validate all catalog objects.
- **M5:** compatible API deploy, no destructive workers; run populated-upgrade and concurrency/security tests.
- **M6:** provider-backed exact object-version inventory; unversioned objects quarantine.
- **M7:** independently enable API reservation/Outbox producers, orphan cleanup and archive-copy on allowlisted targets.
- **M8:** verify private archive read-back, full source map and post-I/O Legal Hold; enable VERIFIED archive proof reads.
- **M9:** separately approve original deletion after restore drill; set irreversible delete-start immediately before exact-version provider I/O and tombstone only after absence proof.

### Verification and limits

- CI must cover both clean deploy and populated upgrade from the supported prior migration chain, including legacy holds, missing object versions, multiple typed Finance source consumers, claimed Finance evidence, orphan candidates, pending/leased/dead-letter Outbox rows, and every interruption split point.
- Catalog assertions must verify columns/types/nullability/defaults, PK/FK/composite-FK targets and delete actions, CHECKs, partial/unique indexes, trigger/function dependency graph, and obsolete guard absence.
- No migration IDs/timestamps are assigned in this audit; they are reserved for implementation after dependency review. No Prisma schema, SQL migration, database, provider adapter, worker, or executable test was changed/run. This is documentation-only; main baseline remains 100 models/8 migrations and global Docs-First sign-off remains pending.


## 11. Cross-domain migration dependency graph audit — 11 Desember 2026

The target schema gaps were grouped by bounded context and FK/trigger dependencies, not SG number. Detailed DAG, preflight rules, package gates and parallel branches are in [Schema Gap Resolution Blueprint §11](../implementation/schema-gap-resolution-blueprint.md).

Principal hard edges:
- SG-001 KTP-upload cleanup preserves checkout context/slots, encrypted typed address and generic RestrictedEvidence. Generic identity policy is a later separate Core enhancement.
- Fixed 50% DP, Booker nonblank, CapacityAllocation FK correction and one-successful-payout uniqueness are independent integrity migrations after common inventory; each has its own fail-closed preflight.
- Participant Lifecycle precedes participant allocation/refund-source migration. One-successful-payout uniqueness precedes participant Refund and Payment Exception payout behavior.
- Payment Exception/Resolution and the separate RefundPayoutException source package must exist before typed Finance reconciliation and Finance archive-source FKs.
- Typed Retention/Legal Hold mapping and MediaAsset lifecycle fields are separate foundations. Finance archive waits for both and all four typed Finance consumers: RefundPayout, RefundPayoutException, PaymentExceptionResolution and Expense. Typed reconciliation is a separate dependent consumer, not automatically an archive prerequisite.
- Team Directory depends on CMS revision/site configuration and MediaAsset CMS_CONTENT. SG-004 roster depends on Departure + CrewProfile; neither aggregate replaces the other.
- Public access grants, identity invitation/reset, generic identity policy and independent integrity fixes are parallel branches when their baseline FKs exist.
- Outbox workers are not migration-time effects. Producers, archive-copy and original-delete are separately activated; original deletion is last after exact-version archive and restore proof.

Audit limits: no migration IDs/timestamps assigned. Production catalog/populated data/provider storage were not inspected. Exact target SQL constraint names must be verified when migrations are authored. Identity invitation/reset, RefundPayoutException ownership, Finance reconciliation import/reversal, and Finance export DDL are specified in the target design docs; they are implementation gaps, not unresolved schema ownership/design. No schema/runtime/migration was changed or run; main remains eight migrations / 100 models / 876 scalar columns.


## 12. Exact Prisma and migration object verification — 11 Desember 2026

Direct inspection of `main`'s Prisma schema and all eight migration SQL files validates the graph's main hard edges and identifies the following exact baseline objects:

- **CapacityAllocation:** `capacity_allocations_booking_departure_fkey` is the composite FK `(booking_id, departure_id) → bookings(id, departure_id)`; `bookings_id_departure_id_key` is its supporting unique index. Prisma separately declares the Booking and Departure FKs. No trigger is attached specifically to CapacityAllocation in the eight migrations. Drop order is dependent FK first, supporting unique index second, only after catalog dependency preflight.
- **SG-001 KTP cleanup:** `temporary_restricted_uploads`, `restricted_evidence_records_ktp_front_pair_ck`, and `restricted_evidence_records_one_ktp_front_per_participant_uq` are KTP-specific. The function `enforce_v1_booking_checkout_completeness()` is invoked by deferred constraint triggers on Booking, BookingParticipant, and RestrictedEvidence and requires KTP_FRONT. `enforce_public_checkout_context_completion()` / `public_checkout_contexts_completion_guard` also requires claimed KTP uploads. Replace/remove only the KTP-dependent function/trigger behavior and upload-specific objects. Retain checkout context/slots, `public_checkout_contexts_identity_immutable`, `checkout_participant_slots_immutable`, intake-version monotonic guards, encrypted typed-address data, and generic RestrictedEvidence. `temporary_restricted_uploads_claimed_immutable` is upload-specific.
- **SG-008:** current five CMS/Catalog association triggers are `zz_gallery_items_media_purpose_guard`, `zz_page_revision_media_purpose_guard`, `zz_site_configuration_revision_media_purpose_guard`, `zz_product_media_purpose_guard`, and `zz_travel_product_revision_media_purpose_guard`. `CMS_CONTENT` is already an allowed purpose; SiteConfigurationRevision and its media join already exist. Team Directory adds the sixth purpose-association trigger and tenth association/reference path. Existing media identity/visibility/upload lifecycle and financial claim/source guards remain intact.
- **Finance:** `refund_payouts`, `refund_payout_attempts`, and `expenses` exist. Existing payout uniqueness is `(refund_id, payout_sequence)`, not one successful payout per Refund. PaymentException/Resolution/return-payout-attempt and RefundPayoutException tables are absent. `RefundPayoutException` is now explicitly Payment-owned per §13, separate from PAY-EXCEPTION-001; its persistence remains absent from main.
- **Retention/Outbox:** `data_retention_policies`, `legal_hold_cases`, `legal_hold_subjects`, and `outbox_messages` exist. LegalHoldSubject currently uses polymorphic `subject_type`/`subject_id` with only a typed LegalHoldCase FK. Outbox already stores event type/version, payload, unique deduplication key, lease/retry/dead-letter state. Typed RetentionSubject/Assignment, direct Legal Hold subject FK, and lifecycle producers/consumers remain target additions.
- **CMS/Crew/Identity:** `site_configuration_revisions`, `site_configuration_revision_media`, `departures`, and `crew_profiles` exist. TeamMemberProfile revision/media and DepartureCrewRosterEntry do not. CrewAssignment is TripExecution-bound. User status INVITED exists; `user_invitations` and `password_reset_tokens` are target tables fully specified in Logical Schema/Data Dictionary/Identity Security Specification, but absent from Prisma/migrations. Invitation/reset semantics are no longer an open contract question.

Baseline migration names are the eight directories listed in [Prisma Schema Implementation Status](../architecture/prisma-schema-implementation-status.md). This verification is source-level only: no populated database, production catalog, external object store, or deployed runtime was inspected. No schema or migration was changed/run.

## 13. Follow-up target-contract verification — 11 Desember 2026

Cross-document inspection of the target DDL Design, Logical Schema, Data Dictionary, Identity Security Specification, Finance/Outbox Audit, Operations/Finance API, Transaction Specification and Backend Data Traceability resolves the prior audit's remaining ownership/DDL wording:

- Identity invitation/reset target schema is `user_invitations` + `password_reset_tokens`, token hash-only/single-use, one outstanding per User, invitation for INVITED and reset for ACTIVE + verified email. Reset atomically revokes sessions. The design is complete; Prisma/migration/runtime remain absent.
- `refund_payout_exceptions` is explicitly Payment-owned (PAY-014 / PAY-REFUND-020..022), separate from PAY-EXCEPTION-001. It represents a verified duplicate external payout bound to a RefundPayoutAttempt; VERIFIED only is a typed exceptional cash-out source.
- Reconciliation design is explicit: four typed sources (PaymentTransaction, RefundPayout, RefundPayoutException, finalized PaymentExceptionResolution RETURN_FUNDS), permanent unique statement-line tuple, ADMIN vs internal SYSTEM_IMPORT provenance, mandatory idempotency, source ceiling/locking, and append-only full reversal. Existing `reconciliation_records` baseline must be additively refined; `reconciliation_reversals` is new.
- Finance export design is explicit as `finance_report_export_jobs`, with immutable tenant/requester/filter/metric snapshots, requester-only reauthorization, REPEATABLE READ `data_as_of`, database-time lease/fencing, private encrypted artifact, expiry and idempotent cleanup. It follows typed reconciliation (M3C) as M3D and is independent of MediaAsset proof archive M4C.

These are design-complete but implementation-pending. No target constraint/index names are asserted as existing physical objects; those must be named and verified when SQL migrations are authored.

## 14. Current main source and catalog verification — 12 Desember 2026

- Direct source inspection of `packages/database/prisma/schema.prisma` confirms 100 Prisma models; the repository tree contains exactly eight migration directories. Main CI #2250 SUCCESS on exact commit `10d92eec1d6a1637a4472699954ba8a3064ea97c` confirms clean PostgreSQL 18.7 migration/catalog, Prisma validation/generation, SG-008 preflight/behavior, lint, typecheck, tests, and build.
- Catalog assertions enforce 100 tables and PK, 187 FK (33 composite), 122 non-primary unique indexes (25 partial/expression), 48 operational indexes, 198 CHECK constraints, and 53 user triggers. The 876 scalar-column count is an inventory result, not an explicit scalar-column count assertion in `schema_catalog_assertions.sql`.
- The eight source migration files and Prisma schema were inspected directly. CapacityAllocation composite FK/supporting unique index, SG-001 KTP-only objects/functions/triggers, five SG-008 purpose-association triggers, 13 total SG-008 enforcement triggers, existing Finance/Retention/Outbox/CMS/Crew tables, and target-table absences described in §12 were confirmed. Nine baseline MediaAsset association/reference paths must not be mislabeled as nine purpose-association triggers.
- The prior §12 wording that treated RefundPayoutException ownership/API as unresolved is corrected: §13 establishes Payment ownership, separate from PAY-EXCEPTION-001; persistence remains a target migration gap.
- PR #94–#97 are documentation-only; they do not change Prisma schema, migration SQL, or database catalog. The baseline remains 100 models/tables, 876 scalar columns, and eight migrations.
- All three relative Markdown links in this audit resolve. This is source-level/CI verification only: no populated production database, provider storage/versioning, deployed runtime, or restore drill was inspected. No migration, runtime, or executable test was changed.

- PR #98 memperbaiki taksonomi SG-008 dan kepemilikan RefundPayoutException; exact-head CI #2199 SUCCESS. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4` setelah merge. Tidak ada perubahan Prisma/schema/migration; audit tetap cross-audit partial.


### 14.1 Exact baseline DataRetentionPolicy constraint vs target policy gate

Direct inspection of Prisma and the first two migration SQL files confirms that current `main` has nullable `retention_days`, `data_retention_policies_days_ck` allowing NULL or values >= 0, and `data_retention_policies_active_approval_ck` requiring `retention_days IS NOT NULL`, nonblank basis, and approver for ACTIVE. The target canonical duration migration must preserve this legacy behavior during expand, backfill only positive legacy days to value + DAY, quarantine NULL/0/invalid ACTIVE rows, add the composite policy identity, and replace the ACTIVE gate to require positive `retention_duration_value` + allowlisted `retention_duration_unit` + basis + approver. This is a target migration requirement, not a claim that canonical duration columns or checks exist on main.
## 15. M1A–M1D implementation branch verification — 12 Desember 2026

PR #112 (`feat/m1-schema-integrity-foundation`) exact head `6f7639444d986bf68ad7c3cc4503aca195ade359` passed CI run #2269 / `48892320412` with SUCCESS. Validation covered Prisma validate/generate, all 12 migration directories applied to clean PostgreSQL 18.7, catalog assertions, SG-008 preflight/behavior, M1A–M1D behavior probes, lint, typecheck, tests, and build.

The target branch schema has **99 Prisma models/tables and 852 scalar fields**. Catalog counts after M1A–M1D are **99 tables, 99 PK, 183 FK (31 composite), 117 non-primary unique indexes (22 partial/expression), 46 operational indexes, 189 CHECK constraints, and 51 user triggers**. These counts are asserted by `schema_catalog_assertions.sql`; the 852 scalar fields are an inventory result, not yet a dedicated catalog assertion.

M1A is fail-closed on any remaining TemporaryRestrictedUpload or KTP_FRONT RestrictedEvidence rows. M1B is fail-closed on any non-50% PaymentObligation or blank Booker full_name. M1C checks ACTIVE allocation consistency and all FK dependencies on the supporting Booking unique index. M1D is fail-closed on duplicate successful RefundPayout facts. No historical financial/evidence rows are silently rewritten or deleted.

This proves a clean-database migration path only. Populated-database preflight and provider-side object inventory remain deployment gates; no production database has been migrated. PR #112 remains Draft/Open/Unmerged. Main baseline remains eight migrations, 100 models/tables, 876 scalar fields, and its prior catalog counts until merge.

## 16. M2G + M2A implementation branch verification — 12 Desember 2026

The stacked PR #114 branch contains M1A–M1D, M2G, and M2A: **101 Prisma models/tables and 870 scalar fields across 14 migrations**. PostgreSQL catalog assertions expect **101 tables/PK, 185 FK (31 composite), 121 non-primary unique indexes (23 partial/expression), 50 operational indexes, 195 CHECK constraints, and 54 user triggers**.

CI #2282 / run `48896814690` is SUCCESS on exact head `0c54a603fb9c1f6af8d599483311900942474508`. It validates all 14 migrations on clean PostgreSQL 18.7, catalog assertions, M1/M2G/M2A behavior probes, Prisma validation/generation, lint, typecheck, tests, and build. M2G CI #2280 / run `48895338866` separately passed on its exact head. PR #112, #113, and #114 remain Draft/Open/Unmerged; main is still the 100-model/eight-migration baseline.

M2A delivers schema and reusable grant primitives only. Public Booking/Request controllers, checkout integration, safe read models, and Request/Offer accept/decline runtime are not implemented by these grants. No production database was migrated; populated DB and provider-side object preflight remain deployment gates.
## 17. M2D participant lifecycle implementation branch verification — 12 Desember 2026

PR #115 adds no new table, but changes the target branch inventory to **101 Prisma models/tables and 872 scalar fields across 15 migrations**. Expected PostgreSQL catalog: **101 tables/PK, 186 FK (32 composite), 123 non-primary unique indexes (25 partial/expression), 50 operational indexes, 196 CHECK constraints, and 56 user triggers**.

M2D deterministically backfills all pre-existing BookingCancellationRequest rows to scope BOOKING because the prior schema had only Booking-level requests. It adds optional participant_id with composite participant_id+booking_id FK, one active Booking-scope request per Booking, one active Participant-scope request per participant, and a Booking-row lock guard preventing both scopes from being active together. BookingParticipant supports ACTIVE/CANCELLED/FORFEITED; new rows must start ACTIVE and terminal states cannot be reactivated or changed to the other terminal state.

This PR is schema/constraint only. Cancellation review/refund execution and the H-3 forfeiture worker depend on M3A participant payment allocation ledger; no partial refund or forfeiture calculation is implemented ahead of that ledger. CI is pending on PR #115 exact head. Main remains unchanged and no production DB was migrated.


## 19. M3B PaymentException schema — PR #118 branch, 12 Desember 2026

M3B migration `20261212180000_m3b_payment_exceptions` adds `payment_exceptions`, `payment_exception_applications`, `payment_exception_return_payout_attempts`, and `payment_exception_resolutions`; it extends `media_asset_upload_intents` with `payment_exception_return_payout_attempt_id` for REFUND_PROOF. It adds composite currency/source FKs, unique provider event/reference identity, append-only application/resolution triggers, and a deferred RETURN_FUNDS guard that requires a SUCCEEDED attempt with matching amount/reference plus a CLAIMED REFUND_PROOF intent bound to that exact attempt. Prisma validation/generation, clean PostgreSQL 18.7 migration, catalog assertions, lint, typecheck, tests, and build passed in CI #2348 on exact head `b37707de0403c03c6c65ea74fbd3a312df55f637`. This is schema-only: provider callback trust verification, Admin workflows, receipt application, payout transition service, cross-row amount-ceiling locking, and adversarial PostgreSQL integration tests remain pending. PR #118 is Draft/Open/Unmerged; main and production DB are unchanged.


## 20. M3B PaymentException Admin runtime — PR #119 branch, 12 Desember 2026

PR #119 adds permission-guarded PaymentException list/detail and Admin return-payout/close workflows. Every mutation requires fresh TOTP step-up, reason, and Idempotency-Key; exception row lock serializes return amount checks. PENDING/UNKNOWN blocks another attempt; only a verified FAILED outcome permits retry. Finalization locks exception → attempt → upload intent → MediaAsset, claims the exact attempt-bound REFUND_PROOF (purpose REFUND_PROOF, UPLOADED, unexpired by DB time, CLEAN, RESTRICTED), inserts RETURN_FUNDS resolution, updates attempt SUCCEEDED and exception status, and records AuditEvent in one transaction. DB migration `20261212190000_m3b_payment_exception_state_guards` protects receipt facts, payout attempt identity/state transitions, no-delete history, and deferred `applications + RETURN_FUNDS <= received_amount`. CI #2364 passed on exact head `9872f92f6d5a568d0bd2084194ccd9c11760c1f8` (PostgreSQL 18.7 clean migrations/catalog, lint, typecheck, tests, build). Trusted provider callback/receipt ingestion, PaymentExceptionApplication→PaymentTransaction, binary proof read/storage adapter, Admin UI, and adversarial PostgreSQL transaction tests remain pending. PR #119 remains Draft/Open/Unmerged; main was restored to the pre-runtime tree and Main CI #2357 passed.
