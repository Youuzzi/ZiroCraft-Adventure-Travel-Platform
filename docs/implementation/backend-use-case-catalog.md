# Katalog Use Case Backend V1

> Status: spesifikasi use case rancangan untuk implementasi. ID pada dokumen ini menjadi referensi stabil lintas API, authorization, traceability, dan test. Nama application service adalah tanggung jawab target, bukan klaim bahwa class/runtime tersebut sudah ada. Keputusan bisnis NUN yang belum final tetap ditandai terbuka.

## 1. Cara membaca

Setiap use case mencatat aktor, prasyarat, hasil, invariant/transaksi, permission, dan pengujian minimum. Detail payload mengikuti [Kontrak API V1](../api/api-contracts-v1.md); urutan lock dan rollback mengikuti [Spesifikasi Transaksi](../domain/transaction-specifications.md); status mengikuti [Katalog Lifecycle](../domain/status-lifecycle-catalog.md).

- **Public**: pengunjung/pemesan tanpa akun pelanggan.
- **Admin**: staf dengan session aktif dan permission backend.
- **System**: worker terautentikasi melalui mekanisme workload/service identity.
- **Provider**: sistem eksternal, hanya bila integrasi provider benar-benar diaktifkan.
- Permission selalu diperiksa server-side. Role adalah konfigurasi pemetaan permission, bukan aturan domain.
- Nama service di kolom tanggung jawab adalah nama konseptual yang boleh disesuaikan saat implementasi; kontrak ownership dan perilaku tidak boleh hilang.

## 2. API bootstrap, Health, dan Database

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| CORE-001 | Bootstrap API | System; konfigurasi valid | Composition root memuat feature modules, config, request context, validation, exception mapping | Fail-fast untuk konfigurasi wajib; tidak membuka secret pada error | Missing config, invalid config, request ID, DTO whitelist, safe error |
| CORE-002 | Liveness | Public/monitor; proses hidup | Mengembalikan status proses tanpa dependency check | Tidak gagal hanya karena database down | Liveness tetap sukses saat DB unavailable |
| CORE-003 | Readiness | Monitor; API berjalan | Memeriksa dependency kritis yang diperlukan untuk melayani request | Tidak membocorkan host/credential/query | DB down menghasilkan not-ready; DB pulih menghasilkan ready |
| CORE-004 | Apply schema migration | Deployment identity | Migration runner menerapkan perubahan schema | Migration terurut; tidak ada drift Prisma/DDL/catalog | Clean deploy, upgrade dari baseline, catalog assertion |
| CORE-005 | Close database connection | System; shutdown | Menutup Prisma pool dengan graceful shutdown | Tidak menerima pekerjaan baru saat shutdown | Shutdown menutup koneksi dan tidak meninggalkan worker aktif |

## 3. Identitas dan Akses

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| IAM-001 | Login password | Admin; akun ACTIVE | Verifikasi credential, audit outcome, buat session atau MFA challenge | Session token hanya cookie; DB menyimpan hash; MFA-enabled tidak memperoleh full session sebelum challenge selesai | Valid/invalid password, disabled user, enumeration resistance, audit |
| IAM-002 | Complete MFA login | Admin; MFA_PENDING challenge valid | Verifikasi TOTP dan aktifkan session | Challenge expiry pendek; counter TOTP dikonsumsi atomik; replay/parallel replay ditolak | Expired challenge, valid/invalid code, replay, race |
| IAM-003 | Login recovery | Admin; MFA_PENDING challenge valid | Verifikasi dan konsumsi satu recovery code | Recovery code hash-only, single-use atomik, audit tanpa secret | Valid/invalid/reused code, concurrent consumption |
| IAM-004 | Logout | Admin; session aktif atau cookie opsional | Revoke session dan clear cookie | Idempoten; session revoked tidak dapat dipakai ulang | Logout dua kali, revoked session rejected |
| IAM-005 | Read current identity | Admin; session valid | Profil minimal, effective permissions, MFA status aman | Tidak mengembalikan token, hash, secret, atau PII yang tidak perlu | Permission list, revoked/expired session, response redaction |
| IAM-006 | Enroll MFA | Admin; authenticated full session; current-user self scope | Buat enrollment pending dan tampilkan secret/URI satu kali | Secret terenkripsi; belum aktif sebelum verifikasi | Secret tidak tersimpan plaintext, pending credential tidak aktif sebelum verifikasi dan diganti secara aman saat enrollment baru dimulai, audit |
| IAM-007 | Verify MFA enrollment | Admin; authenticated full session; current-user self scope; enrollment pending | Aktifkan credential dan keluarkan recovery codes sekali | TOTP replay protection; revoke session lain sesuai security policy | Valid/invalid code, repeated code, session revocation, recovery disclosure once |
| IAM-008 | Rotate recovery codes | Admin; authenticated full session; current-user self scope; fresh TOTP step-up | Buat set baru dan invalidasi semua code lama | Atomic replacement; hanya hash tersimpan | Old codes invalid, new codes single-use, race |
| IAM-009 | Revoke/replace MFA credential | Admin; step-up dan policy yang sesuai | Revoke credential lama atau ganti melalui re-verification | Tidak boleh membuat akun terkunci tanpa recovery path yang aman | Revoke, replacement, revoke-all, audit |
| IAM-010 | Revoke sessions | Admin/system; alasan sah | Revoke satu atau seluruh session user | Suspend/disable/credential compromise mencabut semua session termasuk MFA_PENDING; revoke-all atomik/idempoten | Revoke-all race, old cookie denied, pending challenge denied |
| IAM-011 | First Owner bootstrap | Authorized ZiroCraft deployment identity only | One-time deployment command creates INVITED User, fixed Owner grant, invitation, and BOOTSTRAP AuditEvent | No HTTP bootstrap endpoint/default credential; installation lock + operation reference; role from versioned catalog; acceptance sets password and activates account; privileged access blocked until TOTP enrollment verified | Empty/non-empty install, unauthorized actor, duplicate/concurrent bootstrap, idempotency conflict, invitation expiry/replay, audit rollback |
| IAM-012 | Password reset | ACTIVE User; verified email | Self-service reset request and token confirmation | Generic response; hash-only 15-minute single-use token; reset + revoke all sessions + AuditEvent atomic; MFA unchanged; no auto-login | Enumeration, token expiry/replay, wrong account, rate limit, concurrent confirm, session revoke, audit rollback |
| IAM-020 | Change own password | ACTIVE User; full session | Verify current password and set new password | Same-session TOTP step-up when MFA enabled; revoke all sessions and clear cookie; no Admin target-user password mutation | Wrong current password, missing/stale step-up, password policy, concurrent change, session revocation, audit |
| IAM-021 | Last privileged operator recovery | ZiroCraft break-glass deployment operators; two-person approval | Controlled recovery runbook only; no API endpoint | Independent installation-owner verification, time-bound scoped deployment identity, BOOTSTRAP audit, forced MFA re-enrollment, post-event review; denied if verification fails | Single-operator attempt denied, invalid approval, expired authorization, duplicate operation, audit integrity, no bypass |
| IAM-022 | Read staff directory | Admin; `identity.user.read` | Mengembalikan daftar staf dengan filter/pagination allowlist dan field minimum | Tidak menampilkan credential, session secret, MFA/recovery secret, invitation/reset token, atau PII yang tidak diperlukan; User status tetap terlihat sesuai permission | Missing permission, invalid filter, pagination bounds, response redaction, lifecycle status visibility |
| IAM-013 | Manage staff lifecycle | Admin; `identity.user.manage` | Suspend, reactivate SUSPENDED, disable terminal; activation hanya melalui invitation accept | Suspend/disable + revoke all sessions + AuditEvent satu transaksi; reactivation tidak memulihkan session; self-suspend/self-disable denied; histori dipertahankan | Transition matrix, stale session/MFA_PENDING, cache invalidation, audit rollback, concurrency |
| IAM-019 | Admin-assisted MFA recovery policy gate | ZiroCraft security operator; independent identity verification required | Future workflow only; no V1 endpoint until security policy is approved | Separate from self-service recovery rotation; define identity verification, dual control decision, out-of-band notice, session revoke, one-time re-enrollment; no MFA bypass/default secret | Unauthorized reset denied; no secret disclosure; all sessions revoked; audit; re-enrollment expiry |
| IAM-014 | Manage role grants | Admin; `identity.role.manage` + fresh step-up | Grant/revoke role yang sudah ada untuk user lain melalui delegation allowlist | Role catalog/permission map deployment-managed; seluruh permission role target berada dalam delegation ceiling actor; self-target denied; reason + Idempotency-Key; `user_roles` current-state dan AuditEvent append-only atomik; revoke efektif pada request berikutnya | Delegation boundary, self-grant, indirect escalation, protected system role/catalog, duplicate/concurrent grant, revoke/cache invalidation, audit rollback |
| IAM-015 | Authorize resource action | Admin; session valid | Guard/application policy mengevaluasi permission dan scope resource | Deny-by-default; UI visibility bukan kontrol keamanan | Negative permission, cross-resource, cross-domain access denied |

## 4. CMS dan Media

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| CMS-001 | Create content draft | Admin; cms create permission | Buat owner dan revision draft dengan template tetap | Slug unik; template/field allowlist; belum public | Duplicate slug, invalid template, public isolation |
| CMS-002 | Edit draft revision | Admin; cms update permission; expected revision | Buat/update draft revision | Optimistic concurrency; edit draft tidak mengubah published snapshot | Stale revision conflict, draft/public separation |
| CMS-003 | Preview content | Admin; preview permission | Render revision tertentu untuk preview terautentikasi | Preview tidak dapat diakses public/cached public | Unauthorized preview, no public leak |
| CMS-004 | Publish revision | Admin; publish permission; step-up bila policy mensyaratkan | Promote revision menjadi public revision | Atomic expected-revision check; audit; cache invalidation/outbox | Concurrent publish, wrong revision, audit failure |
| CMS-005 | Unpublish content | Admin; publish permission | Hentikan public exposure tanpa menghapus history | Published revision tetap historis; invalidasi cache | Unpublish visibility, history retained |
| CMS-006 | Manage site configuration/navigation/FAQ | Admin; resource permission | Kelola structured records dan revisions | Public API hanya membaca published state | Draft isolation, publish, ordering constraints |
| CMS-007 | Create media upload intent | Admin; media upload permission | Buat metadata upload dan target quarantine | Validasi size/type/checksum; private storage | Invalid type/size, unauthorized upload |
| CMS-008 | Complete and scan media | Admin/system scanner | Verifikasi upload dan catat scan result | Media PENDING_SCAN tidak dapat dipublikasikan; scanner callback terautentikasi | Spoofed callback, scan failure, malware rejection |
| CMS-009 | Attach/detach media | Admin; resource update permission | Kaitkan media ke revision/owner | Ownership check; historical revision tidak rusak | Cross-owner attach denied, historical reference retained |
| CMS-010 | Read published public content | Public | Ambil published snapshot untuk website | Draft, preview, private media dan PII tidak pernah keluar | Draft non-disclosure, slug redirect, cache invalidation |
| CMS-011 | Process media scan | System scanner worker | Set scan result dan emit event | Authenticated workload; error tidak pernah dianggap CLEAN | Spoofed callback, malware rejection, retry/idempotency |
| CMS-012 | Manage gallery source records | Admin; cms.gallery.manage | Kelola GalleryAlbum/GalleryItem source records | Gallery bukan standalone public owner; media harus di-attach ke published revision | Cross-owner attach denied, no standalone public gallery |
| CMS-013 | Rename static Page slug | Admin; cms.page.update | Update slug dan buat SlugRedirect atomik | Reject collision/cycle; edit content tidak otomatis rename | Redirect old slug, cycle prevention, concurrent rename |
| CMS-014 | Manage team member profile draft | Admin; cms.team_member.create/update | Membuat dan mengubah profil tim/pemandu terstruktur beserta revision draft | Slug unik; category allowlist; optimistic concurrency; bukan CrewProfile/User | Duplicate slug, stale revision, field validation, public isolation |
| CMS-015 | Publish/unpublish/archive team member profile | Admin; cms.team_member.publish/archive | Mempublikasikan atau menghentikan paparan profil dan mempertahankan histori | Expected revision; media CMS_CONTENT CLEAN/PUBLIC; audit/cache invalidation | Concurrent publish, draft leak, media rejection, unpublish visibility |
| CMS-016 | Reorder team member profiles | Admin; cms.team_member.reorder | Menyimpan urutan profil aktif/published | Scope instalasi; idempotent; tidak mengubah isi revision | Duplicate/missing IDs, stale version, order persistence |
| CMS-017 | Read public team directory/profile | Public | Menyajikan daftar, filter kategori, ringkasan editorial, dan detail profil published | No draft/PII; hanya published/active; rating/statistik editorial bukan agregasi otomatis | Category filter, slug lookup, hidden empty fields, cache invalidation |
| CMS-018 | Open WhatsApp Private Trip consultation | Public browser | Menggunakan `cta.whatsappUrl` dari API detail profil yang dibentuk server dengan kontak resmi dan template bahasa NUN; pesan menyebut nama anggota tim terpilih (tanpa jabatan) serta meminta tujuan/gunung, tanggal rencana, jumlah peserta, dan durasi | Tidak membuat Booking/PrivateTripRequest/Offer/payment/capacity/assignment; nomor resmi dari konfigurasi; nama diambil dari profil aktif | URL encoding, missing official contact, no booking side effect, correct profile identity, template copy |

## 5. Katalog Destinasi dan Pricing

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| CAT-001 | Create/edit destination | Admin; catalog destination permission | Kelola destination draft dan revision | Slug unik; public hanya published | Duplicate slug, draft isolation |
| CAT-002 | Create/edit travel product | Admin; product create/update | Kelola product, format/category, requirements, facilities, safety notices, media | One Day Trip/Tektok satu format dengan label; Open/Private adalah participation model | Invalid relation, duplicate slug, scope validation |
| CAT-003 | Publish catalog revision | Admin; product publish | Publikasikan snapshot katalog | Expected revision, immutable transaction snapshots, audit | Concurrent publish, old booking unchanged |
| CAT-004 | Manage package slots | Admin; pricing package permission | Kelola slot A/B/C per product | Maksimum tiga; A/B/C tidak menyiratkan tier/harga; inactive tidak dapat dipesan | Unique slot, max-three, inactive rejection |
| CAT-005 | Manage package inclusions | Admin; package permission | Kelola inclusion package-specific | Inclusion bukan add-on; snapshot saat Booking | Inclusion snapshot, package edit isolation |
| CAT-006 | Manage add-ons | Admin; pricing permission | Kelola add-on yang melekat pada trip | Tidak menjadi merchandise/rental standalone | Invalid add-on product link, inactive add-on rejection |
| CAT-007 | Mengonfigurasi harga Meeting Point | Admin; pricing permission | Menyimpan konfigurasi penyesuaian tanpa mengarang semantik bisnis | Jika penyesuaian non-nol digunakan, NUN menetapkan nilai serta dasar per peserta/per Booking; jika tidak, gunakan nol | Decimal precision, snapshot konfigurasi, tidak ada interpretasi hardcoded |
| CAT-008 | Calculate quotation/price snapshot | Public/Admin through authorized use case | Hitung total dari master published dan pilihan valid | Backend authoritative; decimal currency; snapshot immutable | Price tampering, currency precision, stale catalog |
| CAT-009 | Manage itinerary variants | Admin; catalog permission | Buat itinerary variant, days, items dan compatibility mapping | Explicit product/package/Meeting Point compatibility; tidak ada implicit wildcard | Incompatible mapping rejected, snapshot stability |
| CAT-010 | Read public catalog | Public | Return published destinations/products/packages/itinerary | Tidak membaca draft relations atau unpublished package | Public isolation, package visibility, media access |

## 6. Scheduling, Departure, dan Capacity

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| SCH-001 | Create/update Departure | Admin; scheduling permission | Kelola schedule, status, capacity configuration | Valid product/time/state; perubahan dibatasi saat allocation aktif | Invalid transition, protected fields |
| SCH-002 | Configure Departure Meeting Points | Admin; scheduling permission | Map Meeting Point ke Departure | Open Trip pilihan berasal dari mapping Departure; Private Trip dari accepted Offer snapshot | Unavailable Meeting Point rejected |
| SCH-003 | Query availability | Public | Hitung availability dari allocation ledger | Availability bukan sumber kebenaran untuk create; transaksi tetap revalidasi | Concurrent availability stale safely handled |
| SCH-004 | Allocate Open Trip capacity | Booking application service | Reserve participant units | Atomic, idempotent, no oversell | Last-seat race, duplicate key, rollback |
| SCH-005 | Allocate Private Trip capacity | Private Trip conversion | Reserve GROUP units | participant_count terpisah dari capacity unit | Concurrent acceptance, group limit |
| SCH-006 | Release capacity | Booking/Scheduling authorized workflow | Release allocation berdasarkan keputusan lifecycle/policy | Idempoten; tidak otomatis dipicu oleh refund/DP forfeiture | Double release, policy branch |
| SCH-007 | Reconcile capacity | System/Admin with operational permission | Bandingkan counter dan allocation ledger | Repair hanya lewat controlled reconciliation dengan audit | Drift detection, concurrent mutation |
| SCH-008 | Cancel Departure by operator | Admin; scheduling cancellation permission | Scheduling menulis Departure/cancellation event/resolution dan CapacityAllocation miliknya; memanggil Booking.CancelByOperator/Booking.Reschedule serta Payment.CreateOperatorRefunds melalui command ports | Booker choice dicatat Admin; no customer account/public endpoint; FULL_REFUND/RESCHEDULE sesuai policy; Payment payout async via Outbox/event; tidak ada cross-module table write | Race dengan checkout/payment/start, duplicate resolution, payout completion event, target capacity |

## 7. Booking dan Private Trip

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| BKG-001 | Membuat Booking Open Trip | Publik; product/Departure/package valid | Membuat Booking, record BookingParticipant dari checkout `participants[]`, snapshot, alokasi kapasitas, dan payment obligation | Satu product + satu Departure + `participantCount` + add-on perjalanan; atomik/idempoten | Race kursi terakhir, request duplikat, rollback |
| BKG-002 | Memvalidasi dan menyimpan form checkout peserta | Checkout publik; pembuatan Booking | Memvalidasi `participants[]` dan membuat satu BookingParticipant per orang dalam transaksi Booking | Satu form per peserta; seluruh field wajib lengkap termasuk NIK 16 digit; satu attestation tingkat Booker; tidak ada konfirmasi individual/token/link/OTP atau upload KTP | Ketidakcocokan jumlah, field wajib hilang, submission/idempotency duplikat, redaksi/enkripsi PII |
| BKG-003 | Membaca ringkasan Booking | Publik; cookie akses Booker yang valid | Mengembalikan ringkasan Booking minimum | Reference saja bukan otorisasi; tidak ada PII peserta yang tidak diperlukan | Cookie tidak valid/kedaluwarsa, enumeration, scope |
| BKG-004 | Membuat Private Trip Request dan grant akses | Publik | Menyimpan Request dan menerbitkan cookie `PublicPrivateTripRequestAccessGrant` | Request bukan Booking; grant hash-only, scope satu Request, maksimum 180 hari, tidak ada akun/OTP/link pelanggan | Idempotency duplikat, grant tidak bocor ke JSON/URL/log, revoke dan expiry |
| BKG-015 | Membaca Request/Offer Private Trip | Publik; cookie request-scoped valid | Membaca ringkasan Request dan Offer SENT yang customer-facing | Locator bukan credential; cookie wajib; tidak ada enumeration atau internal notes | Cookie hilang/expired/revoked, akses lintas Request, enumeration, Offer revision salah |
| BKG-005 | Membuat/merevisi/mengirim Private Trip Offer | Admin; permission Private Trip Offer | Membuat snapshot Offer dan revision | SENT bersifat immutable; perubahan material membuat revision baru; jadwal/Meeting Point/itinerary/offer line dibekukan | Revision, pengiriman data usang, audit |
| BKG-006 | Menerima Private Trip Offer | Penerima; request-scoped access terverifikasi dan checkout context untuk Offer yang sama | Mengubah Offer yang diterima menjadi Departure, Booking, allocation GROUP, dan payment obligation secara atomik | Satu Offer diterima per Request; satu Booking per Offer; urutan lock kanonis | Penerimaan bersamaan, replay, rollback pada setiap tahap |
| BKG-007 | Menolak/mengakhiri Offer | Penerima/sistem | Memperbarui lifecycle dan mempertahankan riwayat | Expiry/penolakan tidak boleh membuat Booking atau kapasitas | Penerimaan bersamaan dengan expiry |
| BKG-008 | Mencatat permintaan pembatalan Booking dari pelanggan | Admin; booking cancellation permission | Admin mencatat permintaan yang diterima melalui kanal resmi NUN | Tidak ada formulir/endpoint pembatalan publik; pencatatan tidak otomatis membatalkan Booking/melepas kapasitas/membuat Refund | Duplicate active request, invalid Booking scope, audit actor/time |
| BKG-009 | Meninjau permintaan pembatalan | Admin; permission review | Menyetujui/menolak untuk peserta terkait dengan aktor, alasan, dan snapshot policy | Hanya peserta target berubah state; peserta lain tetap aktif; keputusan kapasitas dan refund tetap terpisah | Review bersamaan, keputusan duplikat, audit |
| BKG-010 | Mengakhiri Booking yang tidak dibayar | System worker | Menerapkan expiry instruksi pembayaran awal `FULL`/`DEPOSIT` dan forfeiture peserta H-3 | Tenggat 15 menit hanya untuk instruksi awal; Booking yang belum dibayar menjadi EXPIRED dan kapasitas dilepas satu kali. Untuk saldo DP, setiap peserta yang tidak melunasi paid-share sampai H-3 menjadi FORFEITED; slot dan seluruh paid-share peserta tersebut hangus tanpa refund, peserta lain tetap aktif jika kewajibannya terpenuhi. Instruksi `BALANCE` tidak mewarisi expiry 15 menit | Worker duplikat, batas deadline, callback provider terlambat, alokasi peserta salah, tidak ada reaktivasi otomatis |
| BKG-011 | Menjadwalkan ulang Booking | Admin; pelanggan menyampaikan permintaan melalui kanal resmi | Booking mengubah pointer Departure miliknya dan memanggil Scheduling reserve/release CapacityAllocation command ports dalam transaction context yang sama | Booking tidak menulis tabel Scheduling; allocation source dipertahankan jika target gagal; CUSTOMER_REQUEST wajib Departure PUBLISHED + H-7; OPERATOR_CANCELLATION hanya event/resolution sah; one-time limit berlaku bersama | Race kursi terakhir, source-mode guard, rollback, module ownership |
| BKG-012 | Memfinalisasi snapshot Booking | Booking application service | Menyimpan snapshot harga, terms, itinerary, Meeting Point, dan policy | Perubahan data master tidak mengubah Booking yang sudah ada | Immutability snapshot |
| BKG-013 | Menerbitkan dan memvalidasi akses Booker setelah checkout | Public; checkout context valid untuk create/replay idempotent | Membuat/merotasi `PublicBookingAccessGrant` dan mengirim cookie host-only pada response Booking/Offer acceptance | Token 256-bit hanya disimpan sebagai hash; scope satu Booking; tidak membuka PII peserta; kehilangan cookie ditangani melalui kanal resmi NUN, bukan OTP/link | Cookie hilang/tidak cocok/expired/revoked, replay idempotent, dua request bersamaan, akses lintas Booking ditolak, cookie tidak masuk log |
| BKG-014 | Membaca Request/Offer Private Trip dan memverifikasi akses penerima | Publik; request-scoped context/access grant yang valid | Menampilkan status Request dan Offer yang ditujukan kepada Booker serta menerima/menolak Offer melalui website | `offerCode` hanya locator, bukan credential; tidak ada akun pelanggan, OTP, magic link, atau participant-intake link; grant Request-scoped telah dirancang; migration/runtime dan pengujian masih belum tersedia | Cookie/context tidak valid atau expired, akses lintas Request ditolak, Offer tidak sesuai Request, replay, enumeration, kehilangan cookie |

| BKG-017 | Menyelesaikan Booking setelah TripExecution normal | Internal command port; dipanggil Operations.CompleteExecution | Booking mengubah Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED dan menulis BookingStatusHistory | Hanya setelah TripExecution/Departure normal COMPLETED; Booking module satu-satunya writer Booking/history; idempoten dalam transaction context bersama | Booking di luar Departure, status terminal, duplicate completion, module boundary |
| BKG-018 | Membatalkan Booking akibat operator Departure cancellation | Internal command port; dipanggil Scheduling.OperatorCancellation | Booking mengubah status menjadi CANCELLED dan menulis BookingStatusHistory | Hanya untuk DepartureCancellationResolution FULL_REFUND yang valid; Booking tidak membuat Refund atau melepas CapacityAllocation | Duplicate command, Booking sudah terminal, audit actor/reason, module boundary |

## 8. Pembayaran dan Refund

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| PAY-001 | Membuat kewajiban pembayaran | Booking/konversi Private Trip | Membuat satu PaymentObligation agregat untuk total Booking dan payment plan | FULL 100%; DEPOSIT_AND_BALANCE satu pembayaran DP agregat tepat 50%, lalu satu pelunasan sebesar collectibleBalance peserta ACTIVE; transaksi provider tetap agregat; alokasi nominal internal per peserta dibuat dari snapshot harga dan tahap pembayaran | Nominal setiap tahap, pembulatan, obligation duplikat, total agregat, derivasi status agregat, pemisahan status Booking/Payment, konsistensi ledger alokasi per peserta |
| PAY-002 | Menerbitkan instruksi pembayaran | Sistem/Admin | Menyediakan instruksi metode pembayaran yang terintegrasi/tersedia (QRIS, Virtual Account, e-Wallet) | Instruksi tidak membuktikan dana telah diterima | Instruksi kedaluwarsa, duplikasi |
| PAY-003 | Mengirim bukti pembayaran | Publik; cookie akses Booking valid | Membuat submission dan memasang evidence privat | Submission ≠ verification ≠ transaksi yang diakui; keunikan tahap ditegakkan saat pengakuan pembayaran | File tidak valid, klaim tahap duplikat, retry setelah penolakan |
| PAY-004 | Memverifikasi/menolak submission pembayaran | Admin; permission verifikasi Payment + step-up sesuai policy | Mencatat keputusan dan PaymentTransaction jika diterima | Lock sumber atomik; under/overpayment tidak boleh otomatis lunas; persistence exception PAY-EXCEPTION-001 belum tersedia | Verifikasi bersamaan, pengakuan duplikat, nominal salah, dana tidak teralokasi |
| PAY-005 | Memproses webhook provider | Provider; signature valid; hanya jika gateway diaktifkan | Memverifikasi event dan merekonsiliasikannya dengan kewajiban | Signature, timestamp/replay, idempotency; provider tidak dapat mengatur status Booking secara bebas | Signature tidak valid, replay, event duplikat |
| PAY-006 | Membuat record refund | Admin; permission pembuatan refund | Mencatat nominal, alasan, dan sumber refund yang diminta | Kebijakan refund mengikuti Tigadewa: H-14+ 100%, H-13 sampai H-7 50%, di bawah H-7 0% dari nominal yang dibayar peserta | Melebihi nominal yang dapat di-refund, request duplikat |
| PAY-007 | Menyetujui/menolak refund | Admin; permission approval + step-up | Mencatat keputusan dan snapshot policy | Persetujuan bukan payout; urutan lock kanonis; partial refund didukung sesuai policy snapshot dan nilai yang telah dibayar | Batas approval bersamaan, keputusan tanpa otorisasi |
| PAY-008 | Menjalankan/mencatat payout refund | Admin; payout permission + step-up | Mencatat payout attempt dan bukti/referensi payout sukses | Hanya payout sukses yang dihitung; baseline V1 satu payout sukses untuk setiap Refund yang disetujui; partial refund didukung, multiple successful payout tidak diaktifkan | Failed attempt tidak dihitung, bukti wajib, ceiling |
| PAY-009 | Merekonsiliasi fakta Payment/refund | Admin/sistem; finance.reconciliation.read/create dan source scope | Membuat immutable match antara statement line dan tepat satu PaymentTransaction committed (inflow) atau RefundPayout sukses (outflow); menghasilkan discrepancy untuk unmatched/mismatch | ReconciliationRecord bukan fakta uang; statement-line tuple unik/idempoten; cumulative match <= source amount; no mutation of source state; no duplicate recognition | Statement line replay/dupe, payload conflict, wrong currency/source, failed payout selected, partial/cumulative ceiling, unmatched/mismatch, concurrent claim, reversal/re-match, unauthorized scope |
| PAY-010 | Mencatat dan menyelesaikan dana yang belum dapat diakui | Provider tepercaya/Admin rekonsiliasi | Mencatat PaymentException, menggabungkan receipt untuk memenuhi tahap, mengembalikan dana, atau menutup exception | Dana exception tidak membuat PaymentTransaction otomatis; penerapan harus tepat nominal tahap, Booking/kapasitas eligible, step-up, dan audit; persistence/migration belum tersedia | Nominal kurang/lebih, callback terlambat, duplikat, receipt gabungan, refund manual, replay, audit/idempotency |
| PAY-011 | Mengalokasikan transaksi agregat ke peserta | Payment application service | Membuat ledger alokasi immutable untuk setiap transaksi agregat yang diakui | Total alokasi sama dengan transaksi sumber; largest-remainder; tie-breaker peserta stabil; under/overpayment exception tidak dialokasikan | Pembulatan, alokasi duplikat, peserta tidak cocok, replay, jumlah tidak sama |
| PAY-012 | Mengoreksi alokasi peserta | Admin; payment.allocation.adjust + fresh step-up | Membuat batch adjustment append-only dan memperbarui proyeksi paid-share | Minimal dua peserta berbeda, total delta nol, satu transaksi/Booking, source reference dan alasan wajib; tidak mengubah ledger sumber; audit dan idempotency | Batch non-zero-sum, sumber lintas Booking/transaksi, saldo negatif, over-allocation, scope salah |

## 9. Operations dan Kru

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| OPS-001 | Menyusun manifest Departure | Admin; permission baca manifest + PII sesuai kebutuhan | Membaca peserta Booking terkonfirmasi untuk Departure dengan CapacityAllocation eligible | Manifest hanya daftar peserta terdaftar; tidak mengumpulkan fakta attendance/check-in | Agregasi beberapa Booking, hanya allocation terkonfirmasi/eligible, tidak ada kebocoran lintas Departure, masking PII |
| OPS-004 | Manage TripExecution | Admin; execution manage | Operations menulis TripExecution; completion memanggil Scheduling.CompleteDeparture + Booking.CompleteForDeparture, abort memanggil Scheduling.AbortDeparture via command ports dalam satu transaction context | Operations tidak menulis tabel Booking/Scheduling; normal completion menghasilkan BookingStatusHistory; abort tidak membuat remedy komersial otomatis | Invalid transition, start-vs-cancel race, concurrent completion, module ownership |
| OPS-005 | Manage execution checklist | Admin; checklist permission | ON_TRIP/POST_TRIP templates and records tied to TripExecution; no PRE_TRIP template or preparation aggregate | Checklist scope/status allowlist; execution-bound only | Invalid item, duplicate completion, invalid transition |
| OPS-006 | Record incident/operational note | Admin; scoped permission | Record operational event/note | No unnecessary health/PII; access restricted | Scope, redaction, audit |
| OPS-007 | Manage crew profile and Departure roster | Admin; crew and roster permissions | Manage CrewProfile and simple DepartureCrewRosterEntry; optional actual CrewAssignment remains execution-bound and separate | Crew profile != staff account; free-text role label; no automated handoff/overlap engine | Unauthorized roster CRUD, duplicate row, inactive crew, private-phone redaction |
| OPS-008 | Finalize Departure History | Admin/System; finalize permission | Freeze Departure details, registered participant references, crew display/role snapshots, and execution facts | Not AuditEvent or Evidence Archive; correction via controlled event | Immutable history, anonymized participant link, no private crew phone |

## 10. Finance

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| FIN-001 | Membaca ringkasan Finance | Admin; finance.read | Menampilkan Booking value, recognized inflow, outstanding obligation, successful refund outflow, RECORDED expenses, FinanceAdjustment, PaymentException queue, dan reconciliation status sebagai metrik terpisah per currency | Date basis/source per metric; aggregate 1:N before joins; no cross-currency sum; no duplicate cash recognition; no participant allocation ledger exposure; not GL/revenue recognition | Formula/date basis, status scope, currency isolation, duplicate-join, source exclusion, authorization |
| FIN-002 | Record expense | Admin; finance.expense.create | Create RECORDED Expense with active category, amount/currency/occurredAt and optional exact-Expense restricted attachment | Positive amount; idempotent; core facts immutable; category must be active on creation | Invalid/inactive category, invalid currency/amount, replay/conflict, attachment target mismatch |
| FIN-003 | Void expense | Admin; finance.expense.void + step-up per policy | One-way RECORDED→VOIDED with voided_at/by/reason and AuditEvent | One-time/idempotent; no reactivation; immutable expense facts; voided amount excluded from recorded expense totals | Missing reason/step-up, repeated/concurrent void, altered facts, unauthorized void, audit rollback |
| FIN-004 | Create Finance adjustment | Admin; finance.adjustment.create + step-up per policy | Append signed non-zero reporting-only adjustment or exact reversal row | Never a cash/expense/Booking/refund fact; source pointer validated but non-FK; exact negative same-currency/reference reversal; one reversal only; idempotent | Zero amount, duplicate idempotency, duplicate reversal, wrong amount/currency/reference, source mutation attempt |
| FIN-005 | Reconcile payment transaction | Admin; reconciliation create | Link statement/reconciliation fact to recognized PaymentTransaction | Ceiling/source locks; no modification of PaymentTransaction | Concurrent ceiling, source mismatch |
| FIN-006 | Generate/export report | Admin; finance.report.read/export/download | Return allowlisted report projection or persisted FinanceReportExportJob; separately authorize scoped download | Reuse metric/date/currency definitions; requester/source scope; private encrypted artifact; idempotency; expiry; PII minimization; no arbitrary query; audit creation/download | Date-basis boundary, filter allowlist, currency split, export replay/conflict, job state/expiry, private artifact, row multiplication, PII, unauthorized download |
| FIN-007 | Read source facts | Finance service | Read-only Booking/Payment/Refund interfaces | Finance cannot mutate source domains | Mutation denied, cross-domain contract |

## 11. Outbox, Notifikasi, dan Audit

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| INT-001 | Enqueue post-commit work | Source application service | Insert OutboxMessage in same source transaction | No external side effect before commit | Rollback removes message; commit persists |
| INT-002 | Claim Outbox message | System worker | Acquire lease for eligible message | Multi-instance claim safe; lease reclaim idempotent | Double claim, expired lease |
| INT-003 | Deliver notification | System worker/provider | Create delivery attempt and call provider after commit | At-least-once; idempotent consumer; no exactly-once assumption | Retry/backoff, duplicate, provider outage |
| INT-004 | Dead-letter/alert | System worker | Mark terminal failure and alert operations | Poison event not silently dropped | Max attempts, alert, replay controls |
| INT-005 | Record AuditEvent | Application/system | Record actor, action, entity, outcome, request and sanitized metadata | Append-only; allowlist redaction; fail-closed for sensitive actions | Audit failure, tamper denial, redaction |
| INT-006 | Read AuditEvent | Admin; audit read | Query filtered event metadata | Restricted access; no secret/PII payload | Permission deny, pagination, redaction |
| INT-007 | Sensitive read/disclosure | Admin; explicit sensitive permission and verified legal basis where applicable | Record purpose, scope, actor, recipient/outcome | No automatic authority disclosure; audit before/with action | Unauthorized disclosure, missing basis, audit failure |

## 12. Orkestrasi lintas domain

1. **Open Trip Booking**: Booking application service memvalidasi Catalog/Pricing yang telah dipublikasikan dan ketersediaan Departure, lalu mengoordinasikan alokasi Capacity, pembuatan Booking/peserta/snapshot, Payment obligation, AuditEvent, dan Outbox sesuai batas transaksi pada Spesifikasi Transaksi.
2. **Penerimaan Private Trip**: satu transaksi terorkestrasi mengubah Offer yang diterima menjadi Departure, Booking, allocation GROUP, snapshot, dan Payment obligation. Tidak boleh ada keberhasilan parsial.
3. **Verifikasi Payment**: Payment memiliki submission, verification, dan transaksi yang diakui. Status Booking hanya berubah melalui application contract yang disepakati; Finance membaca fakta hasilnya secara read-only.
4. **Pembatalan/refund**: cancellation request, keputusan, pelepasan kapasitas, dan payout refund merupakan use case terpisah serta diaudit secara independen.
5. **Reschedule Booking**: Admin memindahkan seluruh Booking dan peserta ke Departure kompatibel yang tersedia, maksimal satu kali, dengan batas H-7 untuk permintaan pelanggan; kapasitas tujuan dialokasikan sebelum alokasi asal dilepas, tanpa biaya atau perubahan snapshot harga/payment.
6. **Pembatalan oleh operator**: pembatalan oleh NUN berbeda dari pembatalan yang diminta pelanggan dan menawarkan refund 100% dari dana diterima atau reschedule tanpa biaya, sesuai keputusan yang telah disepakati.
7. **Outbox**: pekerjaan email/provider eksternal diantrekan secara atomik bersama state sumber dan dijalankan hanya setelah commit.

## 13. Keputusan dan pekerjaan yang masih terbuka

### 13.1 Keputusan NUN
Tidak ada keputusan bisnis wajib tambahan yang masih menghalangi desain V1. Pembatalan peserta, refund, reschedule, forfeiture H-3/H-0, input NIK tanpa upload KTP, dan ketentuan komersial telah ditetapkan pada [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md). SLA refund publik hanya perlu ditetapkan jika NUN ingin menjanjikan target waktu; hal ini tidak menghalangi pencatatan refund internal. Kontak resmi, brand asset, dokumen merchant Midtrans, serta informasi domain/hosting merupakan materi onboarding.

### 13.2 Pekerjaan engineering ZiroCraft

- Implementasi persistence/runtime PaymentException, aplikasi receipt, resolusi underpayment/overpayment, proof RETURN_FUNDS, dan alur Admin yang dapat diaudit; kontrak desainnya telah ditetapkan.
- Mekanisme pelepasan CapacityAllocation setelah hasil pembatalan yang sah, termasuk locking, idempotency, dan rekonsiliasi.
- Default tidak menahan kapasitas Private Trip sebelum Offer diterima; perubahan hanya melalui keputusan produk dan desain kapasitas yang ditinjau.
- Masa berlaku instruksi BALANCE dan jendela resubmission pembayaran berdasarkan kemampuan provider dan kontrak pembayaran; jangan menerapkan expiry 15 menit instruksi awal secara otomatis pada BALANCE.
- Refund per peserta dihitung dari persentase kebijakan dan nominal yang telah dibayar peserta terkait; satu payout sukses per Refund yang disetujui, multiple successful payout tidak diaktifkan. Tidak perlu meminta keputusan NUN kecuali ada kebutuhan baru.
- Integrasi Midtrans yang telah dipilih untuk pembayaran V1, konfigurasi webhook, kanal notifikasi, dan konfigurasi credential/merchant.
- Finance V1 tetap operational recordkeeping/reconciliation, bukan akuntansi formal, General Ledger, ERP, pajak, atau tutup buku.

### 13.3 Keputusan yang sudah CONFIRMED dan tidak boleh dibuka kembali

- Data wajib peserta dan Booker, satu Booker-level attestation, WNI-only, usia minimum 17 tahun, NIK diketik manual; tidak ada upload foto KTP.
- Tidak ada customer account, OTP, participant intake link/token, atau konfirmasi individual peserta.
- Pilihan pembayaran FULL 100% atau DP tepat 50% + satu pelunasan; satu PaymentObligation agregat per Booking; pelunasan H-3.
- Expiry instruksi pembayaran awal 15 menit dan rekonsiliasi pembayaran terlambat tanpa reaktivasi otomatis.
- Pembatalan oleh NUN: refund 100% dana diterima atau reschedule tanpa biaya tambahan.
- Tidak ada attendance/check-in, PRE_TRIP readiness workflow, atau konfirmasi kru digital di Core V1.

## 14. Aturan penyelesaian

Implementasi use case tidak selesai hanya karena endpoint mengembalikan sukses. Implementasi harus memenuhi permission, resource scope, transaksi, transisi state, audit, privasi, idempotency, kegagalan, dan PostgreSQL integration test yang tertaut. Perbarui katalog ini dan matriks traceability dalam PR yang sama saat ada perubahan perilaku material.


Baseline field peserta (termasuk KTP/NIK, kode/alamat SIMAKSI, kontak darurat, serta catatan kesehatan/alergi opsional) sudah dikonfirmasi dan tercatat pada [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md). Jangan mengangkatnya kembali sebagai pertanyaan desain kepada klien. Formulir peserta merupakan bagian checkout website publik; SG-001 hanya menangani kekurangan persistence/constraint, bukan infrastruktur token atau delivery link.
