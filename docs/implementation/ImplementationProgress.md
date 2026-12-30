# Implementation Progress — NUN ADVENTURE

Tracker ini adalah satu-satunya ringkasan status implementasi. Status di bawah merupakan snapshot branch, bukan klaim go-live. Riwayat terperinci sebelum peringkasan tetap tersedia pada Git commit `ec691ee1b839888e44bb3268e930e3964cd2f017`; perubahan ini mengganti log kronologis, bukan menghapus bukti dari Git.

## Snapshot branch — 2026-12-31

| Area | Status | Bukti terverifikasi |
| --- | --- | --- |
| Branch | `remediation/audit-findings-2026-12-20` | HEAD sebelum pembaruan tracker: `ec691ee1b839888e44bb3268e930e3964cd2f017`. |
| PR #177 | OPEN / DRAFT / UNMERGED | Base `main`; tidak diubah menjadi ready dan tidak di-merge. |
| Main | Tidak disentuh langsung | `main` tetap pada `ff4ee2efd802a05a21f4b024871d58338d86c7a2`; branch remediation menggabungkan commit tersebut melalui merge commit `964fb4b1f178d45401583457846b3d78d021270b`. |
| Divergence | Branch tidak tertinggal dari main | Compare branch terhadap `main`: ahead 2610, behind 0 sebelum pembaruan tracker. |
| CI terakhir sebelum rangkaian WP | GAGAL pada format saja | Run `52841455124`, exact SHA `76f47fe94fbfee67080663a489629d657af0d20a`: typecheck dan full Rush tests sukses; `rush format:check` gagal pada dua file PII name search. Workflow masih memiliki dua langkah diagnostik sementara pada saat run tersebut. |
| CI exact HEAD terbaru | Menunggu | Perubahan WP1–WP4 dan tracker belum diverifikasi oleh satu CI final pada exact HEAD terbaru. Jangan menyatakan hijau sebelum run tersebut selesai. |
| Rush lokal | Belum dijalankan pada sesi ini | Tidak ada checkout runtime repository yang dapat digunakan untuk menjalankan command Rush lokal; acceptance dijalankan melalui CI PostgreSQL 18.7 pada exact HEAD final. |

## Urutan kerja aktif — Fase A

1. WP1 Format: dua file yang ditandai CI sudah diberi koreksi format tanpa perubahan logika. Verifikasi akhir tetap `rush format:check`.
2. WP2 CI: dua langkah diagnostik Prettier sementara sudah dihapus; langkah permanen lain dipertahankan. Pemakaian kata temporary pada pesan uji backup bukan langkah diagnostik dan tetap ada.
3. WP3 Kebersihan repo: alat verifikasi rename sekali pakai dihapus; `origin/main` digabung dengan merge commit dua-parent `964fb4b1f178d45401583457846b3d78d021270b`. Main tidak ditulis atau dipindahkan.
4. WP4 Dokumentasi: route API yang terbukti belum tercatat, konfigurasi runtime/route operasional, kolom database, path arsitektur, serta route/section frontend yang berbeda dari kode telah diselaraskan. Validasi format dan exact-head CI masih wajib.
5. WP5 Tracker: riwayat detail diringkas menjadi satu baris per workstream. Versi lengkap sebelum peringkasan tersimpan pada commit `ec691ee1b839888e44bb3268e930e3964cd2f017`.

## Status workstream

| Workstream | Status, bukti, dan blocker |
| --- | --- |
| Identity, Session, MFA, RBAC, AuditEvent | Fondasi session/authentication, MFA, permission per akun, CSRF, dan AuditEvent tersedia. CI #52841455124 menjalankan typecheck dan full test suite dengan sukses pada SHA `76f47fe94fbfee67080663a489629d657af0d20a`; hasil itu bukan bukti exact HEAD terbaru. |
| CMS, Catalog, Pricing, Scheduling | Page/SiteConfiguration, Media, Destination/TravelProduct, revision review/publish, pricing, meeting point, add-on, Departure, dan availability tersedia. WP4a/WP4e menyelaraskan route/section yang diverifikasi; tidak ada klaim semua acceptance browser telah lengkap. |
| Booking dan PII | Checkout, Booking read, participant identity controls, encrypted participant phone, dan ciphertext Booker/peserta tersedia. Owner menyetujui implementasi bertahap keyed substring search; fondasi HMAC 3-gram, tabel token, backfill, dan checkout token write tersedia. Belum ada independent verifier, candidate intersection + decrypt verification, seluruh consumer cutover, update-name sync audit, full Unicode default case-fold conformance, rotasi/restore test, atau production backfill. Plaintext tetap ada; jangan drop/NULL kolom tanpa gerbang terpisah dan persetujuan Owner. |
| Payment, Refund, Payout | Midtrans PaymentAttempt/webhook, PaymentObligation, allocation read/adjustment, refund calculation/decision, payout attempt/proof, dan retry guard tersedia. CI #5663 (run `52831152432`) SUCCESS 79/79 pada SHA `88b79fdf9d3886fa070e717562ea4bd20eddf289`. Run #52841455124 pada SHA `76f47fe94fbfee67080663a489629d657af0d20a` juga menyelesaikan full Rush tests; exact HEAD terbaru masih menunggu CI. |
| Operations | CrewProfile/CrewRoster, Departure Manifest, dan Permit tracking tersedia. Permit bersifat pencatatan, tidak memutuskan validitas aturan destinasi dan tidak memblokir Departure karena data belum lengkap. Browser E2E Owner/backup/restore/CrewRoster/Manifest/Permit lulus pada run #52841455124; test-double/CI evidence bukan pengganti UAT database klien. TripExecution dan Departure cancellation workflow penuh tetap belum menjadi acceptance V1 yang selesai. |
| Finance | Expense, FinanceAdjustment, Reconciliation/import, Finance Overview/Reports/Export tersedia pada branch. CI #5185 SUCCESS 74/74 pada SHA `7133b371391cd4aa82e1fce91549649cbb278365`. Provisioning dedicated worker/reader database URL, encryption key/storage per instalasi, dan browser E2E UI Finance masih merupakan gerbang deployment/acceptance. Expense attachment lifecycle belum lengkap. |
| WhatsApp | Transport Meta, webhook signature verification, delivery persistence/lease, Owner automation toggle default OFF, konfirmasi booking personal per peserta, dan notifikasi FORFEITED tersedia. Scheduler H-7/H-3, pemberitahuan Departure yang disetujui Admin, CMS test send, monitoring status Accepted/Sent/Delivered/Read/Failed, guided sender-number change, dan production Meta onboarding masih terbuka. Tidak ada provider email pelanggan yang disetujui/ditambahkan. |
| Backup, Restore, Runtime | Backup/recovery bundle terenkripsi, restore workflow, media runtime, dan pause/resume worker tersedia. CI #52841455124 melewati encrypted backup runtime serta isolated restore/rollback/finalization pada SHA `76f47fe94fbfee67080663a489629d657af0d20a`. Deployment VPS/staging, populated-database restore drill, topology, proxy/CSRF, secrets, dan UAT tetap belum dibuktikan. |
| Retention | Cleanup bounded 7 hari untuk abandoned checkout/failed-expired PaymentAttempt belum memiliki worker terjadwal. Scope hard-delete/anonymize/tombstone dan retensi Booking/Participant belum disetujui; jangan membangun worker atau destructive cleanup berdasarkan asumsi. |
| Test dan release | CI #52841455124 pada SHA `76f47fe94fbfee67080663a489629d657af0d20a` menyelesaikan migration PostgreSQL 18.7, schema assertions, lint, build API/web, browser E2E, typecheck, dan full Rush tests; hanya format check gagal. Perubahan sesudahnya membutuhkan satu run CI final pada exact HEAD terbaru. Tidak ada klaim production-ready atau go-live. |

## Keputusan dan blocker terbuka

- **Keyed PII search:** Owner telah menyetujui implementasi bertahap §9.1.1. Persetujuan itu bukan izin menghapus plaintext. Cutover final/drop kolom memerlukan bukti coverage/decryptability, seluruh consumer, akurasi pencarian, permission/rate limit, pagination/scan budget, rotasi, backup/restore, dan keputusan Owner terpisah.
- **Pembatalan Departure:** lifecycle cancellation penuh dan efek terhadap kapasitas, PaymentObligation, Refund, serta reschedule belum boleh dibangun tanpa kontrak/keputusan Owner.
- **Retensi:** cleanup 7 hari belum memiliki worker; destructive disposition, anonymization/tombstone, dan retention start untuk sebagian cohort belum diputuskan.
- **Finance reconciliation:** klasifikasi source tanpa ReconciliationRecord dan date basis perlu keputusan/definisi sebelum cakupan laporan diperluas.
- **Deployment:** tidak ada bukti UAT pada database klien terisi, staging/VPS restore drill, atau Meta production onboarding.

## Batas kerja

- Fase A hanya WP1–WP5 sesuai instruksi Owner. Jangan melakukan perubahan lain yang ditemukan saat audit; laporkan terpisah dan tunggu keputusan.
- Tidak membuat file baru di `docs/`, tidak mengganti nama/memindahkan file, tidak mengubah route/permission/class/test title kecuali diizinkan WP terkait, dan tidak mengedit migration historis.
- Fase B tidak dimulai tanpa pesan Owner yang memuat persis `OWNER-GO: <kode item>`. B2, B6, dan B10 memerlukan keputusan Owner sebelum proposal; B11 hanya proposal bertahap dan tidak boleh menghapus plaintext tanpa `OWNER-GO: B11` serta bukti verifier bersih.
- PR #177 tetap OPEN/DRAFT, base `main`; jangan merge, close, atau mark ready. Jangan push ke `main`, force-push, atau rebase branch remediation.
