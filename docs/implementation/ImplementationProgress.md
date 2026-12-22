# Progres Implementasi NUN ADVENTURE V1

Dokumen ini adalah satu-satunya tracker progres implementasi. Persyaratan, keputusan, invariant, kontrak, dan kriteria penerimaan dimiliki 10 dokumen induk; dokumen ini hanya mencatat progres, ketergantungan, PR/commit, hasil pemeriksaan, bukti aktual, dan penghambat.

## 1. Aturan Pencatatan

- Satu baris untuk setiap alur kerja; pecah menjadi PR yang dapat ditinjau jika implementasi telah diizinkan.
- Status harus membedakan kode sumber yang tersedia di `main`, rancangan target, pekerjaan yang belum dimulai, dan bukti lingkungan/pemasangan.
- `AVAILABLE ON MAIN` hanya membuktikan artefak tersedia pada kode sumber, bukan seluruh use case selesai atau sudah dipasang.
- `TARGET DESIGN` berarti kontrak/rancangan tersedia, tetapi runtime atau penyimpanan yang dibutuhkan belum terbukti.
- `NOT VERIFIED` berarti kode sumber, repositori, atau lingkungan belum diperiksa. `NOT STARTED` berarti belum ada bukti pekerjaan selesai.
- Setiap bukti mencantumkan tanggal, SHA persis atau PR, pengujian/pemeriksaan, lingkungan, hasil, dan peninjau bila relevan. Jangan menandai selesai hanya dari model, kode sumber migrasi, dokumen, atau alur kerja CI.
- Perubahan keputusan atau kriteria penerimaan tidak dicatat sebagai perubahan status; perubahan tersebut harus lebih dulu disetujui dan diperbarui pada dokumen pemilik domain.
- `ImplementationProgress.md` tidak memberi izin implementasi, perubahan cakupan, atau peluncuran produksi.

## 2. Bukti Baseline

| Bukti | Ringkasan terverifikasi | Batas klaim |
|---|---|---|
| Backend `main` | Main saat tracker diperbarui berada pada commit penggabungan `c19636cd83585481444d2e6638d6b310a1c30ce3` setelah PR #173 telah digabungkan; CI PR #173 pada head persis #50606518293 SUCCESS; CI main setelah penggabungan #50606764586 SUCCESS. | Kode sumber dan CI membuktikan baseline repositori; tidak membuktikan pemeriksaan awal basis data klien yang sudah berisi data, staging/production, simulasi pemulihan, penyiapan akun penyedia, pengujian penerimaan melalui browser, atau seluruh alur kerja V1. |
| Dokumentasi | PR #139, #153, #154, #155, #164, #165, #166, #167, #168, #169, #170, #171, #172, dan #173 telah merged. PR #169–#172 mencatat audit kode sumber secara mendalam; PR #173 menyelaraskan semua referensi PrivateTripRequest/Offer menjadi warisan/ditunda. | Dokumen induk diperbarui; keputusan tidak menyatakan runtime yang belum tersedia sebagai pekerjaan selesai. |
| Frontend `apps/web` dalam monorepo | Digabungkan melalui PR #159; PR head `9d04d6e1ed5b3c03ecfbc8c79a788bb3e75e8902`; CI #3646 SUCCESS dan post-merge CI #3649 SUCCESS pada main `cdfdb977f95877a60ef7057676e35149b19742aa`. Main terbaru `c19636cd83585481444d2e6638d6b310a1c30ce3`; PR #173 CI #50606518293 SUCCESS; CI main setelah penggabungan #50606764586 SUCCESS. | FAQ/Kebijakan publik dan penyunting FAQ/Kebijakan CMS memakai CMS API. Admin Destination/ExperienceCategory memakai API sumber Catalog; adapter API Destination/Package publik masih menampilkan keadaan kosong; Booking belum menjalankan checkout dan pencarian pesanan masih berupa demo. Pengujian penerimaan melalui browser dan pemasangan belum dibuktikan. |
| Audit akhir baseline `main` | `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`; 457 berkas terlacak; 42 direktori migrasi; CI #50621065442 SUCCESS. | Hanya audit kode sumber akhir; pemeriksaan awal basis data klien yang sudah berisi data, staging/production, penyiapan akun penyedia, UAT melalui browser, and simulasi pemulihan remain unverified. |
| Branch perbaikan | PR draft #177, `remediation/audit-findings-2026-12-20`; head kode terakhir `eb0db49206d8915688f9bb365c6adfe817277ea7`. CI #4237 (run `50886081902`) FAILED pada merge checkout `379d4b86`, yang menggabungkan head kode `589b3783` dengan base `b4b26ac0`. | Semua migration/assertion PostgreSQL, lint, build API/database dan web, Finance importer, serta encrypted backup runtime berhasil. `rush typecheck` gagal karena hasil `TravelProductAdminService.create()` dan `updateDraft()` bertipe `unknown` pada integration test lifecycle; `rush test` dilewati akibat typecheck gagal. Commit `eb0db492` menambahkan structural result types pada test; exact-head CI masih menunggu. PR tetap OPEN/DRAFT dan belum disetujui untuk merge atau produksi. |

## 2.1. Riwayat snapshot repositori sebelum audit akhir — 2026-12-20

Snapshot repositori yang diverifikasi pada audit ini:

- Main berada pada commit penggabungan `c19636cd83585481444d2e6638d6b310a1c30ce3` setelah PR #173 telah digabungkan; CI PR #173 pada head persis #50606518293 SUCCESS; CI main setelah penggabungan #50606764586 SUCCESS.
- PR #164 (Pricing Meeting Point/Add-on contract + koreksi frontend mock) merged; CI #3687 SUCCESS pada exact head 34460de509e6150996163ab38a7a716c4a5e1f3e. Post-merge CI main run 50595952073 SUCCESS pada exact main SHA 9d0e41ab3ba1a724f4871997515b41229d096983.
- CI main sebelumnya #3685 SUCCESS pada SHA 6d351775f56670d6e0ea0904fe68942ac2f64713.
- Main tree saat audit berisi 456 berkas terlacak dan 42 direktori migrasi. PR #165, #166, #167, #168, #169, #170, #171, #172, dan #173 hanya mengubah dokumentasi; kode sumber runtime dan migrasi tidak berubah. CI/kode sumber hanya membuktikan baseline repositori; bukan bukti staging/produksi, pemeriksaan awal basis data klien yang sudah berisi data, pengujian penerimaan melalui browser, penyiapan akun penyedia, atau seluruh alur kerja V1.
- apps/api/src/app.module.ts mengimpor modul API health, identity-access, public-access, payment-exceptions, refund-payout-exceptions, crew roster/profiles, expense-void, finance-adjustment, finance-reconciliation, CMS, dan Catalog. Tidak ditemukan modul runtime booking, payment, pricing, atau scheduling pada apps/api/src/modules. CatalogSourceController/Service hanya menyediakan Destination dan ExperienceCategory, bukan TravelProduct/Pricing.
- Catalog API yang tersedia mengelola Destination dan ExperienceCategory; belum membuktikan siklus revisi/publikasi TravelProduct, CRUD PricePackage/MeetingPoint/Add-on, kalkulator penawaran harga, atau proyeksi produk publik. penyedia package/destination pada Web masih memakai MockRepository berbasis localStorage; halaman Booking hanya mengarahkan ke Contact dan halaman referensi memakai OrderLookupDemo. PrivateTripRequestForm hanya menyusun pesan WhatsApp di browser, tidak membuat catatan di backend.
- Skema penyimpanan memuat BookingPriceSnapshot, BookingPriceSnapshotLine, PaymentObligation, PaymentTransaction, alokasi peserta, serta catatan exception/refund. Database memiliki trigger append-only untuk header dan baris snapshot (integrity migration + M3A), tetapi belum ditemukan runtime Booking untuk membuat snapshot secara transaksional. PaymentAttempt belum memiliki penyimpanan. payment-exceptions hanya menangani exception/payout workflows. PublicCheckoutContext saat ini hanya mendukung OPEN_TRIP_BOOKING dan PRIVATE_TRIP_OFFER_ACCEPTANCE; Booking/Departure masih mengikat Private Trip tertentu ke Offer, sehingga perlu migration forward-only untuk Private Trip katalog.
- PR #162 tetap Draft dan tidak menjadi source of truth. Keputusan Private Trip katalog publik (tier harga per peserta, mulai satu peserta; tujuan khusus di luar katalog ditangani langsung di luar sistem) sudah direkonsiliasi selektif pada PR #165/#167; PrivateTripRequest/Offer lama tetap ditunda. Wording pricing lama di PR #162 sudah digantikan kontrak pada PR #164.
- Keputusan BookingPriceSnapshot + PaymentAttempt + PaymentTransaction + Midtrans Snap sudah disetujui dan diselaraskan pada PR #165. PR #165 merged pada `b51e574621fdcf4409fbfb18a69997c66658dd65`; CI run `50599492301` SUCCESS pada head PR yang tepat `c7690949d8f12211471d78b258603d3c060513c6`. Runtime PaymentAttempt/Midtrans tetap belum tersedia.
- Branch fix/audit-security-docs diverged dari main (20 commit lebih maju dan 3 commit tertinggal), tetapi pemeriksaan blob SHA membuktikan berkas kode sumber perbaikan keamanan dan tests yang relevan identik dengan versi pada main. Perubahan SiteConfiguration StepUpGuard, CrewProfile private-contact no-store, ApiExceptionFilter, dan controller tests sudah tersedia di main; branch lama tidak perlu digabungkan ulang. Dokumentasi pada branch lama tetap kedaluwarsa dan tidak menjadi sumber kebenaran.
- Semua status modul di §3 tetap merupakan status tingkat kode sumber; tidak menyatakan sudah dipasang, diterima melalui UAT, atau siap produksi tanpa evidence khusus.

## 3. Tracker alur kerja

Kolom kotak centang menandai pekerjaan implementasi yang belum memiliki bukti selesai. Tanggal verifikasi hanya diisi ketika pemeriksaan benar-benar dilakukan.

| ID / alur kerja | Status baseline | Bergantung pada | Daftar pekerjaan | PR / SHA | Pengujian dan bukti aktual | Penghambat | Tanggal verifikasi |
|---|---|---|---|---|---|---|---|
| **01 — Fondasi Repositori dan Pengiriman** | SIAP DENGAN SYARAT | — | [x] Baseline GitHub main dan riwayat CI telah diverifikasi; [ ] workspace lokal/pohon kerja bersih; [ ] pemeriksaan kandidat pada SHA persis | main `c19636cd83585481444d2e6638d6b310a1c30ce3`; PR #173 CI #50606518293 SUCCESS; CI main setelah penggabungan #50606764586 SUCCESS | CI #3685 SUCCESS pada SHA main sebelumnya 6d351775f56670d6e0ea0904fe68942ac2f64713; CI head PR #164 #3687 SUCCESS; PR #165 CI pada head persis #50599492301 SUCCESS; PR #166 CI pada head persis #50600422970 SUCCESS; PR #167 CI pada head persis #50601336383 SUCCESS; PR #169 CI pada head persis #50603769826 SUCCESS; PR #170 CI pada head persis #50604304578 SUCCESS; PR #171 CI pada head persis #50604630963 SUCCESS; CI main setelah penggabungan #50604852445 SUCCESS. | Pohon kerja lokal tidak dapat diverifikasi melalui GitHub; belum ada pengujian penerimaan staging/produksi. | 2026-12-20 |
| **02 — Keamanan Basis Data dan Migrasi** | SIAP DENGAN SYARAT | 01; ketergantungan skema setiap modul | [x] Assertion migrasi/katalog pada kode sumber; [x] migrasi tambahan tier Private Trip/checkout langsung dan kelayakan Pricing beserta pengujian perilakunya; [ ] pemeriksaan awal basis data klien yang sudah berisi data; [ ] simulasi migrasi/pemeriksaan rollback | Baseline main `c19636cd83585481444d2e6638d6b310a1c30ce3`; remediation PR #177, head implementasi kode sumber `0711e0370f33cb0ecd9fef65c5f97b4e2b65a9bd` | Migrasi 20261220120000_catalog_tier_checkout_eligibility menambahkan PricePackageTier, ProductAddOnEligibility yang eksplisit, NOT NULL MeetingPoint fees, pemetaan DepartureMeetingPoint khusus paket and konteks checkout langsung Private Trip. pengujian perilaku PostgreSQL cover tumpang tindih tier/perlindungan tier terakhir, ringkasan paket hasil turunan, kepemilikan Add-on and Private Trip context. | Belum ada bukti basis data klien yang sudah berisi data, simulasi migrasi terhadap data klien, cadangan di lokasi terpisah, or verifikasi pemulihan terkendali. CI on head implementasi kode sumber failed later at Build dependency graph; current doc-only head CI pending. | 2026-12-21 |
| **03 — Identitas, Akses, dan Keamanan** | PARTIAL — KONTROL BASELINE TERSEDIA DI MAIN; PENERIMAAN TERBUKA | 01–02 | [x] Primitif Session/MFA/CSRF/permission; [x] step-up terbaru untuk publish/unpublish SiteConfiguration; [x] CrewProfile private-contact no-store; [ ] pengujian penolakan permission untuk seluruh route; [ ] proxy tepercaya/pengelolaan kunci/pemulihan; [ ] pemeriksaan penuh cache PII | main `c19636cd83585481444d2e6638d6b310a1c30ce3`; PR #173 CI #50606518293 SUCCESS; CI main setelah penggabungan #50606764586 SUCCESS | Controller SiteConfiguration menggunakan CsrfGuard + StepUpGuard + 300s same-session step-up for publish/unpublish; CrewProfile private contact has no-store. Pengujian kontrak controller terkait dan pengujian ApiExceptionFilter untuk respons aman sudah tersedia pada main. | Pengujian negatif pemetaan route ke permission, konfigurasi proxy tepercaya, pengelolaan/pemulihan kunci, siklus hidup staf/pencabutan seluruh sesi, akses publik yang terikat kapabilitas and pemeriksaan penuh respons PII remain open. | 2026-12-20 |
| **04 — Runtime CMS dan Media** | KODE SUMBER TERSEDIA — PENERIMAAN SEBAGIAN | 01–03 | [x] pemindaian/varian/penyajian/pembersihan Media lokal; [x] halaman/revisi CMS dan template tetap; [x] Direktori Tim; [x] API sumber SiteConfiguration dan konten; [x] SiteConfiguration publish/unpublish step-up; [x] Crew private-contact no-store; [ ] pengujian autentikasi negatif pada route; [ ] browser/staging/bukti basis data klien yang sudah berisi data | PR #137, #144, #147, #149, #153–#159; main `c19636cd83585481444d2e6638d6b310a1c30ce3`; PR #173 CI #50606518293 SUCCESS; CI main setelah penggabungan #50606764586 SUCCESS | Kode sumber memuat runtime CMS/Media serta antarmuka publik/Admin; PR #159 mengintegrasikan UI FAQ/Kebijakan. CI main setelah penggabungan #50604852445 SUCCESS. | Pengujian penerimaan browser, penyiapan awal Owner, konten hukum, pemeriksaan awal basis data klien yang sudah berisi data, VPS/staging, backup/simulasi pemulihan and remaining route/security acceptance. | 2026-12-20 |
| **05 — Katalog dan Pricing** | PARTIAL — API PRICING + SIKLUS TRAVELPRODUCT TERSEDIA; VALIDASI POSTGRESQL LIFECYCLE MENUNGGU | 01–04 | [x] API sumber Destination/ExperienceCategory dan UI Admin; [x] aturan Meeting Point/Add-on; [x] skema tier peserta dan eligibility Add-on; [x] API Admin Package/MeetingPoint/Add-on; [x] public read TravelProduct published snapshot; [x] create/draft/revision/preview/review/publish/unpublish; [x] Snapshot Builder dan revision media pinning; [ ] integration test PostgreSQL Preview/Review/Publish/Unpublish pada exact head; [ ] kalkulasi penawaran harga dan pengujian lintas checkout | PR #177, kode `d8fec4d3` (idempotency lock Admin), `456ea380` (lifecycle integration tests) | `TravelProductAdminService` menyediakan lifecycle draft dan review evidence; Publish mensyaratkan review untuk revision persis yang dipublikasikan, memvalidasi snapshot dan media, lalu mengubah pointer secara atomik. Unpublish mempertahankan published revision agar dapat dipublikasikan ulang. Snapshot Builder mem-pin media ke revision. CI #4234 SUCCESS pada SHA sebelumnya `de9fbc8b`; belum mencakup dua commit lifecycle terbaru. | Validasi PostgreSQL exact head untuk lifecycle dan media gate masih menunggu; kalkulasi penawaran/checkout, integrasi UI Admin, UAT browser, dan pemeriksaan basis data klien tetap terbuka. |
| **06 — Meeting Point & Itinerary** | PARTIAL — API MEETING POINT, ITINERARY, DAN REVISION LINKAGE TERSEDIA; DEPARTURE TERBUKA | 02, 05 | [x] MeetingPoint fee dan mapping Departure per paket; [x] master MeetingPoint dan package-fee API; [x] Add-on package/Departure eligibility; [x] PostgreSQL schema behavior; [x] itinerary source CRUD; [x] perubahan itinerary memicu TravelProduct draft revision dalam transaksi sumber yang sama; [ ] Departure CRUD/availability runtime; [ ] PostgreSQL rollback/concurrency test master MeetingPoint/AddOn dan itinerary; [ ] klasifikasi `price_adjustment` historis sebelum cleanup | PR #177, `catalog-itinerary.service.ts`, `travel-product-revision.coordinator.ts` | Itinerary create/update/deactivate terhubung ke Revision Coordinator; ProductMedia, relasi Destinations/ExperienceCategories/Facilities/Requirements/SafetyNotices juga me-refresh draft revision. CI #4234 SUCCESS pada SHA `de9fbc8b`; integration test lifecycle tambahan menunggu exact-head CI. | Runtime Departure/availability belum tersedia. `price_adjustment` historis dipertahankan untuk kompatibilitas dan tidak boleh digunakan untuk kalkulasi harga V1 atau dihapus sebelum klasifikasi data terisi. UAT browser dan basis data klien belum diperiksa. |
| **07 — Departure & Capacity** | BELUM SIAP — HANYA PENYIMPANAN DATA | 02, 05–06 | [ ] Departure Admin/API publik; [ ] runtime penahanan/alokasi/pelepasan kapasitas secara atomik; [ ] perintah pembatalan/penjadwalan ulang; [ ] rekonsiliasi counter; [ ] pengujian kelebihan pemesanan/konkurensi | PR #168 merged; main `c19636cd83585481444d2e6638d6b310a1c30ce3`; PR #171 CI #50604630963 SUCCESS; post-merge #50604852445 SUCCESS | `Departure` menyimpan status, jendela pemesanan, capacity_unit PARTICIPANT/GROUP, capacity_total/capacity_allocated. `CapacityAllocation` memiliki FK Booking/Departure yang independen dan UNIQUE parsial agar hanya ada satu alokasi ACTIVE per Booking. M1C mempertahankan Departure historis pada alokasi berstatus RELEASED. Tidak ditemukan modul/API Scheduling atau alur kapasitas ujung ke ujung. | Pemeriksaan basis data hanya memastikan `0 <= capacity_allocated <= capacity_total`; kesamaan dengan SUM(ACTIVE capacity_units) merupakan invariant transaksi aplikasi. DB allocation_sequence CHECK is >0; V1 1/2 reschedule limit is kebijakan aplikasi. Belum ada penguncian runtime/pembaruan bersyarat, alur penahanan/pelepasan/penjadwalan ulang/pembatalan, atau pengujian konkurensi. | 2026-12-20 |
| **08 — Booking dan Peserta** | NOT READY — RUNTIME CHECKOUT/API BELUM ADA; FONDASI BASIS DATA + SKEMA KATALOG PRIVATE TRIP SEBAGIAN | 01–03, 05–07 | [x] perlindungan append-only basis data untuk header/baris BookingPriceSnapshot; [x] primitif layanan PublicBookingAccessGrant; [x] konteks checkout katalog Private Trip langsung dan skema pengikatan tier; [ ] checkout publik + pembuatan Booking; [ ] runtime pengumpulan data peserta/PII; [ ] snapshot transaksional + PaymentObligation + alokasi kapasitas; [ ] endpoint grant publik; [ ] pengujian HTTP/E2E/keamanan/konkurensi | Remediation PR #177, inspected head `0711e0370f33cb0ecd9fef65c5f97b4e2b65a9bd` | Migrasi adds Booking tier binding and direct catalog Private Trip checkout context while preserving legacy Offer records. Snapshot header/lines remain append-only; existing public access grant primitive remains available. | Belum ada modul atau layanan API Booking/Checkout/Participant; belum ada transaksi yang membuat Booking, peserta, snapshot keuangan yang tidak dapat diubah, PaymentObligation, dan CapacityAllocation secara atomik. No endpoint grant publik or HTTP/E2E/concurrency acceptance. Dukungan skema tidak berarti runtime checkout sudah tersedia. | 2026-12-21 |
| **09 — Pembayaran dan Midtrans** | NOT READY — INTI PEMBAYARAN BELUM ADA; SUBSISTEM PENGECUALIAN SEBAGIAN | 02–03, 08 | [ ] penyimpanan PaymentAttempt + siklus hidup pesanan; [ ] adapter Midtrans Snap; [ ] penerimaan webhook tepercaya/signature/idempotensi; [ ] rekonsiliasi Get Status; [ ] pengakuan PaymentTransaction; [ ] penerapan receipt PaymentException; [ ] bukti sandbox | main `c19636cd83585481444d2e6638d6b310a1c30ce3`; PR #171 CI #50604630963 SUCCESS; post-merge #50604852445 SUCCESS | PaymentObligation and PaymentTransaction persistence exist; PaymentTransaction is append-only and unique per obligation/stage. M3A alokasi peserta ledger/guards exist. PaymentExceptionsModule menyediakan daftar/rincian Admin and hanya tindakan percobaan pencairan dana kembali/penutupan. Belum ada model/migrasi PaymentAttempt, API inti Payment, adapter Midtrans Snap/webhook/Get Status, or pengujian sandbox penyedia. | PaymentInstruction remains skema transfer manual lama; PaymentSubmission/Verification are ekstensi manual generik. PaymentTransaction belum terikat pada PaymentAttempt/provider_code. PaymentException masih merujuk payment_instruction_id lama; penerimaan receipt and PaymentExceptionApplication endpoint/layanan belum tersedia meskipun tabel/kontrak basis data sudah tersedia. Bergantung pada Booking runtime, kredensial/penyiapan merchant, kebijakan route callback yang tepat, additive migration and pemetaan status penyedia. | 2026-12-20 |
| **10 — Refund, Pencairan Dana, dan Finance** | PARTIAL — INTI REFUND/PENCAIRAN BELUM ADA; PERANGKAT FINANCE SEBAGIAN | 02, 04, 08–09 | [x] perlindungan basis data kebijakan refund peserta/buku besar sumber; [x] perlindungan status satu pencairan sukses dan percobaan pencairan; [x] PaymentException/RefundPayoutException workflows; [x] FinanceAdjustment/ExpenseVoid; [x] rekonsiliasi/impor Finance bertipe; [ ] runtime pembuatan/perhitungan/persetujuan/penolakan Refund; [ ] alur percobaan pencairan normal/bukti; [ ] UI/API ringkasan/laporan/ekspor Finance; [ ] pengujian penerimaan ujung ke ujung | main `c19636cd83585481444d2e6638d6b310a1c30ce3`; PR #171 CI #50604630963 SUCCESS; post-merge #50604852445 SUCCESS | M3A provides immutable RefundPolicyCalculationSnapshot, participant paid-share/source reservations and refund source guards. M1D enforces one successful RefundPayout per Refund; M3B2 guards payout attempt lifecycle and duplicate external transfer exceptions. API only has RefundPayoutException operations, FinanceAdjustment create, ExpenseVoid, and typed FinanceReconciliation list/create/reverse plus import CLI. No normal Refund/Payout service or API/worker/UI laporan dan ekspor Finance. | Booking/Payment runtime facts; aturan Admin hanya menyetujui hasil kalkulasi atau menolak needs penegakan nominal secara tepat (constraint refunds_approved_amount_ck saat ini mengizinkan approved_amount <= requested_amount); payout provider/operational proof; report/export design/source; Finance UI and E2E evidence. No FinanceReportExportJob Prisma model/source found. Tax/PPN calculation is outside V1 system scope. | 2026-12-20 |
| **11 — Private Trip** | PARTIAL — CATALOG CHECKOUT SCHEMA / TIER MODEL IMPLEMENTED; BOOKING RUNTIME OPEN | 03, 05–08 | [x] PricePackage participant-count tiers; [x] Booking PRIVATE_TRIP catalog package/tier relation; [x] direct catalog checkout context schema; [x] public published-product projection; [ ] Booking + Capacity checkout runtime; [ ] catalog Private Trip browser/API acceptance | Remediation PR #177, inspected head `0711e0370f33cb0ecd9fef65c5f97b4e2b65a9bd` | Migrasi menambahkan PricePackageTier, Booking tier binding and direct Private Trip catalog checkout context. Public TravelProduct projection reads published snapshots. Approved V1 remains direct catalog booking from one participant; custom destinations and PrivateTripRequest/Offer remain outside V1 / legacy-deferred. | No Booking or Capacity runtime yet; therefore Private Trip is schema/public-read capable but not bookable end-to-end. Current CI pada head persis failure; populated-client migration preflight/rehearsal remains open. | 2026-12-21 |
| **12 — Public Website & Checkout** | PARTIAL — FAQ/POLICY + PUBLISHED PRODUCT READ AVAILABLE; CHECKOUT NOT READY | 04–09; 11 for Private Trip catalog | [x] FAQ/Policy CMS public integration; [x] published TravelProduct list/detail projection; [ ] published Destination projection; [ ] Booking checkout + Midtrans Snap payment; [ ] real Booking/order lookup; [ ] browser E2E/accessibility/SEO/legal acceptance | Remediation PR #177, inspected head `0711e0370f33cb0ecd9fef65c5f97b4e2b65a9bd` | Public TravelProduct endpoints return only PUBLISHED revision snapshots and media yang terikat pada revisi; exact decimal starting-price logic and pagination count are covered by source tests. FAQ/Policy integration remains available. | No Booking checkout, order lookup, Midtrans payment, public Destination projection or pengujian penerimaan melalui browser. Product read endpoints do not imply product Admin lifecycle or transactional booking. Current CI pada head persis failure. | 2026-12-21 |
| **13 — Admin Frontend & Operator UX** | PARTIAL — CMS + DESTINATION/CATEGORY SOURCE UI ONLY; PRICING ADMIN API EXISTS WITHOUT UI | 03–08, 10 | [x] CMS page/FAQ/Policy editor; [x] Destination/ExperienceCategory source UI; [ ] auth/MFA/CSRF browser flow; [ ] TravelProduct/Pricing/Booking/Finance workflows; [ ] accessibility/UAT | PR #159, #163, #164, #165, #166, #167; remediation PR #177 adds backend Pricing APIs, current head implementasi kode sumber `0711e0370f33cb0ecd9fef65c5f97b4e2b65a9bd` | Dashboard API mode still uses CatalogSourceManagementView for Destination/ExperienceCategory. Backend CatalogPricingService now exposes package/tier, MeetingPoint fee and Add-on eligibility management APIs, but matching UI Admin is not implemented. Public TravelProduct read endpoints do not provide the TravelProduct Admin lifecycle UI. | Missing TravelProduct lifecycle, Pricing Admin, Departure/Itinerary, Booking, Finance, Payment and Refund UI workflows; browser security acceptance and operator UAT remain open. | 2026-12-21 |
| **14 — Operations, Crew & Coordination** | PARTIAL — CREW PROFILE/ROSTER RUNTIME; TRIP EXECUTION ABSENT | 01–03, 07–08; UI Admin 13 | [x] CrewProfile/CrewRoster CRUD; [x] private-contact reason/roster scope/no-store; [x] CSRF/permission/idempotency/audit; [x] deactivation-vs-roster concurrency evidence; [ ] Admin Crew UI; [ ] TripExecution/manifest/checklist/history workflow only if required by approved V1 scope; [ ] SOP evidence | PR #128/#129, #142; main `c19636cd83585481444d2e6638d6b310a1c30ce3` | CrewProfile/CrewRoster controllers and services are registered. Private contact requires `crew.pii.read`, meaningful reason, active roster link, and `Cache-Control: no-store`; writes use CSRF, permission, idempotency and audit. M2E migration explicitly states crew availability/confirmation remain offline and there is no TripExecution handoff. PostgreSQL integration test source covers concurrent CrewProfile deactivation vs roster create (conditional on DATABASE_URL). | No TripExecution, manifest, checklist, or DepartureHistory API/controller found; dashboard Team is preview-only in API mode. No attendance/check-in workflow (not V1); do not activate CrewAssignment or build operational workers without an approved use case. | 2026-12-20 |
| **15 — Cross-module Quality, Security & Observability** | PARTIAL — DOMAIN-SPECIFIC WORKERS/HEALTH CHECKS; OBSERVABILITY ACCEPTANCE OPEN | 01–14 sesuai scope | [x] Media worker lease/retry tests; [x] identity delivery envelope tests; [x] health live/readiness endpoints; [x] Crew/Finance concurrency integration test source; [ ] identity email worker delivery tests; [ ] metrics/alerts/monitoring ownership; [ ] cross-module acceptance for enabled workflows | main `c19636cd83585481444d2e6638d6b310a1c30ce3` | IdentityEmailDeliveryWorker consumes only IDENTITY_INVITATION_EMAIL/PASSWORD_RESET_EMAIL with AES-256-GCM envelope, active-token revalidation, 45s lease, batch 10, bounded retry/dead-letter. Media scan/variant/cleanup workers consume domain-specific event types; local cache invalidation is disabled for local no-store delivery. No generic cross-domain Outbox consumer. Health live is process-only; ready checks DB SELECT 1. | No general Booking/Payment/Refund notifications while those workflows are absent; no dedicated identity worker behavior test found (envelope tests only); no metrics/alert thresholds/on-call ownership or production monitoring evidence. Keep workers domain-specific; no generic worker mandate. | 2026-12-20 |
| **16 — Deployment, Recovery & Production Gate** | NOT READY | 01–15 dan otorisasi release | [ ] per-client install/preflight + isolated DB; [x] local PostgreSQL+media encrypted backup create/verify source; [ ] off-site copy; [ ] controlled restore rehearsal; [ ] pengelolaan/pemulihan kunci; [ ] staging/pengujian penerimaan melalui browser; [ ] release approval | main `c19636cd83585481444d2e6638d6b310a1c30ce3` | `backup-runtime create` uses pg_dump + media tar, AES-256-GCM artifacts, HMAC manifest, checksums, separate storage roots and explicit maintenance confirmation. `verify` decrypts/checks artifacts, runs pg_restore --list and tar -tzf; it does not restore to a database or storage target. docker-compose contains PostgreSQL only. No restore command/drill or off-site transfer found. | Per-client environment/DB/storage preflight, cadangan di lokasi terpisah copy, verifikasi pemulihan terkendali, encryption pengelolaan/pemulihan kunci, VPS/staging, provider owner/secrets, monitoring/on-call, and release approval. PITR is not a V1 blocker unless an approved recovery requirement demonstrates need; retain simple PostgreSQL+media backup. | 2026-12-20 |

## 4. Dependency implementasi dan critical path

Dependency aktual per alur kerja tetap mengacu pada tabel §3. Jalur berikut menetapkan urutan integrasi; status selesai, blocker, evidence, dan perubahan dependency diperbarui hanya pada tracker ini.

| Jalur | Urutan dependency | Gerbang utama |
|---|---|---|
| Fondasi | Repository/toolchain → schema/migration verification → Identity/Security | Build reproducible, populated DB preflight, CSRF/authorization, key/proxy boundary. |
| Katalog publik | CMS Page/Media → Catalog content/product → Pricing/Meeting Point/Itinerary → Public Frontend → E2E | Published snapshot, Media purpose/variant, product/price snapshot, API publik contract. |
| Booking berbayar | Fondasi → Catalog/Pricing → Meeting Point/Itinerary → Departure/Capacity → Booking/Participant → Payment/Midtrans → Public Frontend → Integration/Security/E2E → Deployment | Atomic capacity, Booking transaction, access grant, provider signature/replay/idempotency, alokasi peserta, browser E2E. |
| Private Trip katalog | Catalog/TravelProduct → PricePackage participant tiers → MeetingPoint/package/Departure eligibility → shared Booking/Participant/Capacity runtime → Public/UI Admin → E2E | Direct catalog booking mulai satu peserta; tier harga per peserta dikonfigurasi Admin; satu ownership Booking/Payment/Capacity; Request/Offer bukan workflow V1. Tujuan custom di luar katalog ditangani NUN di luar sistem. |
| Refund dan Finance | Booking/Payment facts → alokasi peserta/refund calculation → alur pencairan normal + payout exception → Finance reconciliation/report → UI Admin → E2E | Immutable calculation snapshot, Admin approve exact calculated amount or reject, one successful payout, no duplicate cash recognition, private evidence access. |
| Operasional Admin | Identity/MFA/CSRF → CMS/Direktori Tim → Crew/Departure/Finance APIs → UI Admin → permission-negative E2E | Permission per action/resource, CSRF token, fresh step-up, audit, sensitive-data masking. |
| Rilis produksi | Candidate SHA + critical E2E → populated DB/storage preflight → staging → backup/restore/monitoring → Owner bootstrap → production | Isolated per-client environment, secret/key recovery, penyiapan akun penyedia, cadangan di lokasi terpisah dan simulasi pemulihan. |

**Critical path Booking berbayar:** Fondasi/Database → Identity/Security → Catalog/Pricing → Meeting Point/Itinerary → Departure/Capacity → Booking → Payment/Midtrans → Public Frontend → Integration/Security/E2E → Deployment. Refund penuh menambah alokasi peserta/refund calculation dan alur pencairan normal sebelum refund dapat ditawarkan. Private Trip katalog memakai shared Pricing/MeetingPoint/Capacity/Booking ports untuk direct booking, bukan Request/Offer, dan tidak boleh membuat duplicate Booking/Capacity ownership.

### Paralelisme yang aman

- Pembuatan kerangka/frontend dan eksplorasi desain boleh menggunakan mock/kontrak berversi, tetapi tidak boleh diklaim sudah terintegrasi atau mengunci DTO yang belum final.
- Catalog content dan CMS UI dapat berjalan paralel setelah publication/read ports dan versioned product snapshot stabil.
- Crew UI dapat menggunakan CrewProfile/CrewRoster API setelah CSRF/authorization gates; Direktori Tim bukan dependency Crew UI.
- Pekerjaan skema lintas modul tidak boleh dijalankan paralel tanpa pemeriksaan ketergantungan, urutan lock, urutan migration, dan peninjauan kepemilikan.
- Pekerjaan Payment tidak dimulai sebelum kontrak Booking/alokasi peserta stabil; pekerjaan refund tidak dimulai sebelum ledger paid-share dan fakta transaksi penyedia stabil.
- Tidak menambah service, worker, queue, role, archive, cache, atau infrastructure tanpa kebutuhan terukur dan review least-privilege.
- Dokumentasi induk tetap stabil setelah sign-off; pembaruan status, dependency, critical path, evidence, dan blocker dilakukan pada tracker ini.

## 5. Gate pekerjaan

### Sebelum implementasi

- [ ] User memberi otorisasi scope implementasi secara eksplisit.
- [ ] Owner backend, database, frontend, security, operations, dan reviewer ditentukan.
- [ ] Exact baseline branch/SHA dan working tree implementasi diverifikasi; perubahan lokal yang tidak terkait dilindungi.
- [ ] API/domain/schema owner dan migration dependency/lock order untuk slice pertama disepakati.
- [ ] Key custody, trusted proxy, CSRF/origin, audit redaction, environment config, serta data preflight yang relevan memiliki owner.

### Sebelum production

- [ ] Acceptance, negative, concurrency, dan security checks untuk release scope lulus pada exact candidate SHA.
- [ ] Populated client DB preflight, migration rehearsal, data/object disposition, dan rollback/recovery diterima.
- [ ] Merchant/provider, webhook, storage/scanner/proxy, secret rotation, TLS, dan role mapping diverifikasi.
- [ ] Backup/simulasi pemulihan, key recovery, monitoring/alert, incident response, on-call, dan Owner bootstrap dibuktikan.
- [ ] Frontend browser E2E, accessibility, privacy/security, dan API compatibility lulus bila frontend masuk scope.
- [ ] Residual gaps ditulis dan diterima eksplisit oleh approver release.

## 6. Format evidence

`YYYY-MM-DD | status | PR/commit + base..head SHA | tests/checks + hasil | environment | reviewer/approval | blocker tersisa`

Gunakan kata `merged` hanya bila merge tercatat pada branch target. PR, commit, migration, CI, dan deployment adalah jenis evidence berbeda dan tidak saling menggantikan.


## 7. Checkpoint kelanjutan dari implementasi terakhir

Bagian ini menggantikan catatan gerbang dokumentasi yang sudah selesai. Riwayat konsolidasi dokumentasi tetap berada di Git/PR #139; bagian ini hanya menyimpan checkpoint implementasi yang berguna.

| Urutan | Modul / pekerjaan | Evidence pada `main` | Status |
|---|---|---|---|
| Fondasi database dan audit | M1 Schema Integrity, M2G actor provenance, PaymentException foundation | PR #121, #122, #123; seluruhnya merged sebelum integrasi modul lanjutan. | Tersedia pada source; tetap tunduk pada acceptance per alur kerja. |
| Kru dan Finance operations | M2E CrewProfile/CrewRoster, M3E Expense Void, M3F FinanceAdjustment | PR #128 + audit/fix PR #129; commit penggabungan #129 `e5c54cb7d47b97282095d742d95d73d23635a704`. | Backend scope yang diaudit selesai; jangan implementasikan ulang. |
| Identity lifecycle | M2B Invitation dan Password Reset | PR #131; commit penggabungan `1b1eae5d6ad0b97d53106c0ce98eee5159ed441a`. | Backend scope PR tersedia; environment/key custody dan UI tetap terpisah. |
| Refund payout exception | M3B2 RefundPayoutException | PR #133; commit penggabungan `444358a4490cb15959ccecf316f4416cd3962812`. | Backend lifecycle tersedia; provider/full payout orchestration belum selesai. |
| Finance reconciliation | M3C rekonsiliasi/impor Finance bertipeer | PR #136; commit penggabungan `430fcbf2dd978dcee890fa11dc56c3ac9a8e8729`. | Backend scope PR tersedia; export/UI dan integrasi penyedia tetap terpisah. |
| CMS dan Media Runtime | CMS Page fixed templates, Direktori Tim, Media Runtime lokal, ClamAV, variants, delivery, cleanup, bootstrap/IAM-014 | PR #137; commit penggabungan `65e13f52b537bfb7b213f3952837963a36d6e938`; CI #3427 SUCCESS pada head PR yang tepat. | Fondasi backend tersedia; SiteConfiguration, Navigation/FAQ/Gallery source APIs, CMS UI, dan environment gates belum selesai. |
| Dokumentasi kanonis | 10 dokumen induk + tracker + indeks | PR #139 merged; commit penggabungan `1384751d753b97967a7e7d828abe2d637be38367`; CI #3431 dan post-merge CI #3432 SUCCESS. | Gerbang dokumentasi ditutup; dokumen induk stabil. |

### Hasil pemeriksaan lokal 2026-12-18

Repository lokal terverifikasi pada `main`, HEAD `127d46339b70457927e206ff1952ec44a5f78e95`; working tree bersih sebelum pemeriksaan. Prisma models/tabel SiteConfiguration, FAQ, Navigation, dan Gallery tersedia, tetapi `CmsModule` belum mendaftarkan runtime untuk resource tersebut. Tidak ada source atau migration diubah dan tidak ada test dijalankan dalam pemeriksaan ini.

Catatan historis pemeriksaan awal 2026-12-18: kontrak SiteConfiguration saat itu belum cukup terurai untuk memulai runtime. Kesenjangan kontrak produk/struktur Header/Footer kini ditutup melalui keputusan Owner yang disetujui dan didokumentasikan pada PR #155 (ProductRequirements, BusinessRules, DomainModel, DatabaseSchema, APIContracts, RuntimeOperations, FrontendSpecification, SecuritySpecification, dan TestingAndRelease). Penghambat keputusan Owner/schema produk tersebut CLOSED; SiteConfiguration runtime, route acceptance, dan bukti PostgreSQL/staging tetap pekerjaan implementasi yang belum selesai.

Tidak ada pertanyaan atau keputusan Owner yang masih tertunda untuk kontrak Header/Footer/CTA V1. Dokumen induk menjadi baseline yang stabil; jangan membuka ulang keputusan tersebut. Perubahan selanjutnya hanya untuk koreksi faktual atau keputusan/kontrak baru yang secara eksplisit disetujui.

### Hasil implementasi lokal Workstream 04 — CMS source management

| Resource | Status lokal | Acceptance yang tersedia pada source | Gap / dependency |
|---|---|---|---|
| Navigation | PARTIALLY READY | Admin read dan transactional replacement daftar datar; validasi ID/order, PAGE/HTTPS; ID lama dipertahankan dan UUID baru menjadi item mandiri; payload legacy `parentId` ditolak; replay snapshot lama menghapus field parent dan hash request parentless tetap kompatibel; migration mempertahankan seluruh item serta menormalkan urutan berdasarkan `sort_order,id`. Prisma validation, PostgreSQL migration/catalog assertions, Rush lint/typecheck/test, dan CMS Source PostgreSQL integration lulus pada PR CI #50462933872. | Menu provisioning, public grouping/publication, target missing, dan HTTP route acceptance masih pending. |
| FAQ | PARTIALLY READY | Admin list/filter/create/update/reorder; response snapshot create/update; reorder response deterministik; audit transaksional; sortOrder unik untuk create/update dan reorder memvalidasi set lengkap; OWNER/ADMIN source grants tersedia; CMS Source PostgreSQL integration teruji pada CI #50462933872. | Public publication dan HTTP route-level acceptance masih pending. |
| Gallery | PARTIALLY READY | Admin paginated list/filter dan album/item source management; Gallery create menyimpan response snapshot, item replacement deterministic; CMS_CONTENT+CLEAN tanpa deletion latch; duplicate media/order ditolak; replacement atomik; camelCase projection; OWNER/ADMIN source grants tersedia. | Publication melalui revision owner masih pending; HTTP route-level acceptance dan staging evidence belum lengkap. |
| CMS Page / Media Runtime yang telah ada | PARTIALLY READY (baseline) | Pemeriksaan source dan regression suite CMS/Media tetap lulus; tidak ada perubahan pada lifecycle yang telah tersedia. | 3 CMS integration files dan 2 Media integration files ter-skip; PostgreSQL integration tidak dapat dijalankan karena `DATABASE_URL` tidak dikonfigurasi. Environment storage/scanner tetap terpisah. |

Evidence lokal `2026-12-18` pada source kerja di atas baseline `main` SHA `127d46339b70457927e206ff1952ec44a5f78e95` (perubahan lokal belum merged): CMS suite 8 files passed/3 skipped, 90 tests passed/8 skipped; Media suite 16 files passed/2 skipped, 107 tests passed/3 skipped; API typecheck, seluruh API lint, dan API build berhasil; `git diff --check` berhasil. Unit suite baru mencakup 4 input-boundary tests. Skips adalah integration tests karena `DATABASE_URL` tidak tersedia; belum ada HTTP/PostgreSQL acceptance evidence untuk route baru. Workstream 04 tetap PARTIALLY READY; SiteConfiguration belum selesai. CRUD Navigation/FAQ/Gallery lokal tidak membuktikan public publication.

### Penyelarasan keputusan Owner — 2026-12-18

Keputusan Owner untuk kebutuhan Header/Footer/CMS dan navbar V1 datar berstatus **APPROVED**; rincian normatif berada di [D1 §3.4](../product/ProductRequirements.md) dan [D7 §§13.5.1–13.5.2](../frontend/FrontendSpecification.md). Teknologi frontend yang dipakai dipertahankan, dengan audit repositori frontend menunggu backend/API stabil.

**KONTRAK HEADER/FOOTER CMS — DISETUJUI DAN DIDOKUMENTASIKAN:** penyiapan awal satu kali secara atomik hanya ketika SiteConfiguration PRIMARY belum ada; percobaan ulang setelah inisialisasi tidak melakukan perubahan dan tidak pernah membuat ulang item yang dihapus Owner; tepat dua kelompok menu yang tetap (HEADER dan FOOTER); item datar yang dapat diubah; target internal berupa Page yang telah diterbitkan / target eksternal berupa URL HTTP/HTTPS absolut; headerCta terpisah yang bersifat opsional; Page yang tidak ditemukan mengembalikan HTTP 404; target navigasi yang tidak tersedia tetap disimpan di CMS dengan peringatan kepada Owner dan tidak ditampilkan ke publik; Draf → Pratinjau → validasi → Publikasi atomik; snapshot yang sebelumnya telah diterbitkan tetap aktif jika terjadi kegagalan fatal. Rincian normatif berada pada ProductRequirements §3.4, BusinessRules §8, DomainModel bagian CMS, APIContracts §2.2/§2.6, DatabaseSchema §4.2.1, RuntimeOperations §3.4, FrontendSpecification §13.5, TestingAndRelease §8.1, dan SecuritySpecification §3.1. Keputusan ini bukan keputusan Owner yang masih tertunda.

**RBAC V1 — DUA ROLE MANUSIA AKTIF:** hanya `OWNER` dan `ADMIN` yang menjadi role keamanan manusia yang aktif. Semua akun `ADMIN` memakai pemetaan permission yang sama; tidak ada pengaturan khusus per pengguna. Finance, Content Editor, dan Operations adalah area kerja/aktor fungsional, bukan role aktif V1; Guide/Assistant/Porter/Documenter adalah kategori tim/penugasan, bukan role keamanan. `SYSTEM_WORKER` tetap principal beban kerja non-manusia. Skema role/permission tetap umum untuk kemungkinan role spesialis masa depan, tetapi role baru tidak disiapkan tanpa keputusan cakupan dan migrasi berversi. Baseline dokumentasi menetapkan OWNER memiliki CMS SiteConfiguration + pengelolaan CMS/media, permission siklus hidup pengguna Identity, dan `identity.role.read/manage`; ADMIN memiliki CMS Page/Team Member/Navigation/FAQ/Gallery management, CMS media read/upload, dan `identity.role.read`, tanpa `cms.site_configuration.*`, `cms.media.manage`, atau grant administrasi pengguna Identity secara bawaan. **Pemetaan migrasi OWNER untuk `identity.user.*`/`identity.session.revoke` dan pengujian penolakan untuk Admin harus diverifikasi terhadap kode sumber sebelum dinyatakan tersedia.** Pemberian role V1 hanya dapat mendelegasikan `ADMIN`; OWNER hanya melalui bootstrap. Permission domain lain tidak otomatis diwariskan berdasarkan nama area kerja; bila dibutuhkan pada V1, grant harus ditambahkan secara eksplisit ke OWNER atau ADMIN melalui migration dan berlaku sama bagi semua pengguna role tersebut. Pengujian otorisasi positif/negatif wajib membuktikan batas ini.

**KONTRAK TEKNIS LAIN YANG MASIH TERBUKA:** daftar izin/metadata respons SEO Catalog/Destination dan ownership metadata harus ditetapkan oleh pemilik skema/API domain. Rincian responsif navbar desktop/tablet/mobile tetap pekerjaan pada fase frontend; struktur data tetap flat.

### Audit idempotensi CMS — 2026-12-19

Audit bersama menemukan `idempotency_records` digunakan oleh CMS Source, CMS Page, Team Member, Media, Finance Adjustment, Payment Exception Resolution, Reconciliation create/reversal/import, Expense Void, Refund/Payout exceptions, dan Crew Roster. `response_reference` dipakai sebagai penunjuk/relasi operasional oleh beberapa modul dan trigger; tipe, makna, constraint, dan relasinya dipertahankan.

Migrasi tambahan `20261219120000_idempotency_response_snapshot` menambahkan `response_snapshot JSONB NULL` dan mempersempit SELECT/INSERT role basis data dengan akses terbatas menjadi grant pada tingkat kolom tanpa akses ke snapshot. CMS Source hanya menyimpan DTO hasil operasi yang diperlukan pada transaksi bisnis yang sama. CMS Page create dan Team Member create turut menyimpan snapshot karena hasil pemutaran ulang sebelumnya tidak lengkap/dibaca ulang. FAQ reorder, Team Member reorder, dan Gallery item replacement replay dari permintaan kanonis yang deterministik tanpa mengubah bentuk respons. Catatan lama tanpa snapshot yang dibutuhkan akan gagal dengan `IDEMPOTENCY_RESULT_UNAVAILABLE`; tidak membaca status terbaru dan tidak menjalankan mutasi lagi. Modul Finance, rekonsiliasi, payment, expense, media, dan roster tetap memakai `response_reference` dan tidak diubah.

**Bukti pengujian:** GitHub Actions CI run [#50373645670](https://github.com/Youuzzi/ZiroCraft-Adventure-Travel-Platform/actions/runs/50373645670) pada commit `3b27f278` berstatus SUCCESS. CI memvalidasi dan menerapkan seluruh migrasi ke PostgreSQL 18.7 sementara, lalu meluluskan seluruh pemeriksaan skema/constraint SQL, siklus hidup dan konkurensi Media Runtime, Direktori Tim, CMS Page, permission role CMS/Media, retention, integritas domain, rekonsiliasi/impor Finance, serta backup. `rush lint`, `rush build`, `rush typecheck`, dan `rush test` juga SUCCESS. PR #144 telah digabungkan melalui commit `3b27f278`; perbaikannya mencakup assertion grant pada tingkat kolom untuk kedua role dengan akses terbatas dan kueri advisory lock yang mengembalikan tipe integer yang didukung Prisma.

Desain dipilih: kolom JSONB nullable pada tabel bersama bersifat tambahan dan mempertahankan semua konsumen lama. `response_reference` tidak berubah. Hanya respons DTO yang masuk daftar izin disimpan; tidak menyimpan permintaan mentah, token, kredensial, penunjuk penyimpanan, atau PII sensitif. Snapshot, mutasi, catatan idempotensi, dan audit di-commit/rollback bersama.

Migrasi idempotency snapshot dan Navigation datar telah diaplikasikan serta diuji pada PostgreSQL 18.7 sementara di CI; keduanya belum dijalankan pada basis data pada lingkungan pemasangan klien. PR #153 CI #50462933872 SUCCESS pada head PR yang tepat `3cb9c7195100fa91a1703027cfe83a97c0034112`, mencakup validasi Prisma, assertion migrasi/katalog, Rush lint, typecheck, dan seluruh pengujian termasuk integrasi CMS Source dengan PostgreSQL. CMS Source Management tetap PARTIALLY READY karena penyiapan Navigation, publikasi publik, pengujian penerimaan route HTTP, dan bukti staging masih tertunda; permission sumber Admin/FAQ/Gallery sudah memiliki grant OWNER/ADMIN pada main.
### Tahap implementasi berikutnya

**Lanjutkan dari Alur Kerja 04 — Runtime CMS dan Media.** Kontrak produk Header/Footer/CTA dan prinsip RBAC V1 telah disetujui serta didokumentasikan. Tidak ada perubahan dokumen induk tambahan yang direncanakan; lanjutkan implementasi terhadap baseline yang stabil dan catat progres/bukti hanya pada tracker ini.

Urutan pengiriman yang disetujui Owner:
1. Implementasikan dan uji kontrak CMS Header/Footer yang telah disetujui serta stabilkan runtime/proyeksi publik SiteConfiguration, penyiapan awal, dan publikasi/snapshot; SEO Catalog/Destination tetap mengikuti kontrak pemilik domain.
2. Implementasikan dan uji backend CMS sesuai kontrak induk yang sudah disahkan; jika menemukan gap teknis nyata, catat dan selesaikan sebagai pekerjaan rekayasa tanpa membuka kembali keputusan Owner yang sudah disepakati.
3. Verifikasi endpoint dan proyeksi API publik terhadap kontrak yang sudah terdokumentasi, termasuk bukti pengujian yang relevan.
4. Setelah itu audit repositori frontend untuk memastikan tumpukan teknologi aktual dan rencana integrasi; repository tersebut bukan cakupan pekerjaan saat ini.
5. Integrasikan frontend dengan backend, lalu kembangkan modul frontend bertahap satu per satu sebagai pekerjaan terpisah.

Alur Kerja 05 Katalog dan Pricing baru dievaluasi setelah ketergantungan CMS diselesaikan.

Batas implementasi tahap ini: tidak membangun pembuat halaman, Article/blog, publikasi galeri mandiri, infrastruktur cache/penyedia baru, atau worker baru tanpa kebutuhan V1 yang terbukti. Tidak mengulang penyimpanan/pemindai/varian/pembersihan MediaAsset/Direktori Tim/CMS Page lifecycle yang sudah tersedia pada main.

### Audit branch integrasi frontend — 2026-12-20

Snapshot kandidat yang diperiksa: branch `feat/frontend-rush-integration`, PR #159, HEAD yang tepat `5018b64a4db546271d2bdd396f9909a0c480f0bf`. Perubahan lingkungan pengembangan lokal pada commit ini telah lulus GitHub Actions run [#50513816124](https://github.com/Youuzzi/ZiroCraft-Adventure-Travel-Platform/actions/runs/50513816124) pada SHA tersebut: Rush lint/build/typecheck/test, Prisma validation/generation, migration PostgreSQL 18.7, schema/domain assertions, dan backup runtime SUCCESS. Ini adalah bukti kode sumber/CI untuk kandidat branch; belum membuktikan runtime lokal, pengujian E2E browser, staging, atau produksi.

Audit kode sumber pada branch kandidat menemukan:
- Berkas `.env` di root sebelumnya tidak dimuat secara konsisten ketika API dan Prisma CLI dijalankan dari direktori kerja masing-masing paket. Commit `5018b64a` menambahkan satu pemuat `.env` root untuk API dan path `.env` root yang ditetapkan secara eksplisit pada konfigurasi Prisma; README dan `.env.example` diperbarui.
- Worker media kini dijeda secara bawaan pada lingkungan lokal bila adapter/kredensial belum disiapkan. Runtime Media lokal belum dinyatakan siap; konfigurasi penyimpanan lokal tetap membutuhkan direktori penyimpanan permanen dengan path absolut, URL dasar publik HTTPS, dan identitas basis data khusus untuk worker. ClamAV tidak disediakan oleh Compose yang hanya menyediakan PostgreSQL.
- `RateLimitService` dan `PublicAccessGrantService` mendekode `RATE_LIMIT_HMAC_KEY` dan `PUBLIC_ACCESS_TOKEN_HMAC_KEY` sebagai Base64 32-byte. Nilai hex 64 karakter bukan format yang sah untuk kedua key tersebut. Nilai secret sebenarnya tidak dicatat di tracker/Git.
- `AppModule` mendaftarkan CMS Page, Direktori Tim, dan CMS source Navigation/FAQ/Gallery, tetapi belum tersedia controller/service/proyeksi publik/penyiapan awal runtime SiteConfiguration. Tabel Prisma SiteConfiguration serta revisi/media tersedia; kontrak endpoint telah ditulis. Migrasi grant `cms.site_configuration.read/manage` belum ditemukan pada branch ini.
- `CatalogModule` saat ini hanya mendaftarkan Catalog Media controller. Belum tersedia runtime API Destination/TravelProduct/Pricing; repositori API frontend untuk Destination dan Package secara eksplisit mengembalikan koleksi kosong dan menolak operasi tulis.
- Belum tersedia modul/route runtime Booking checkout, Midtrans adapter/callback, Private Trip Request/Offer, atau kalkulator refund/snapshot kebijakan yang lengkap. Keberadaan skema/penyimpanan dan kerangka UI tidak dihitung sebagai alur kerja yang selesai.
- Frontend yang tergabung pada branch ini masih berupa kerangka untuk katalog, checkout, dan alur kerja Admin. Direktori Tim dan halaman utama CMS sudah menggunakan pembacaan API; integrasi tersebut tidak membuktikan seluruh situs publik/Admin sudah beroperasi.

Urutan rekayasa berikutnya tetap mengikuti ketergantungan yang disetujui:
1. Alur Kerja 04: SiteConfiguration registry skema, penyiapan awal yang idempoten, draf/pratinjau/publikasi/pembatalan publikasi, proyeksi publik dari konten yang telah diterbitkan, gerbang asosiasi media, grant role khusus OWNER sesuai baseline, dan pengujian penerimaan route/PostgreSQL. Sebelum implementasi, lengkapi skema field teknis Header/Footer dan pemetaan usage-role media dari kategori konten yang sudah disetujui; jangan membuat JSON bebas/pembuat halaman atau mengubah keputusan produk.
2. Verifikasi seluruh otorisasi CMS/Media dan pengujian negatif pada tingkat route; lakukan verifikasi PostgreSQL/runtime lokal setelah environment lokal siap.
3. Baru mulai Alur Kerja 05 Katalog dan Pricing. Booking/Payment/Private Trip dan integrasi frontend tetap menunggu ketergantungan domain tersebut.

Tidak ada perubahan pada `main`, penggabungan PR, bootstrap Owner, atau pemasangan pada snapshot audit ini.


### Audit permission dan kontrak SiteConfiguration — 2026-12-20

Migrasi `20261220100000_cms_site_configuration_permissions` telah diterapkan pada branch `feat/frontend-rush-integration` melalui commit `fb7465223937027e12241ae6666bf998cd1b9f45`. GitHub Actions run [#50515589564](https://github.com/Youuzzi/ZiroCraft-Adventure-Travel-Platform/actions/runs/50515589564) berstatus SUCCESS pada SHA tersebut. Migrasi menambahkan `cms.site_configuration.read/manage` dan hanya memberikan keduanya kepada system role OWNER; migrasi tidak membuat akun Owner. System OWNER role dibuat oleh migrasi role CMS/Media sebelumnya, sehingga urutan ketergantungan migrasi terpenuhi.

Audit lanjutan memastikan tabel `site_configurations`, `site_configuration_revisions`, `site_configuration_revision_media`, Navigation, dan FAQ sudah tersedia. `MediaDeliveryService.resolveCmsSiteConfigurationMedia()` juga sudah tersedia dan memeriksa published pointer, purpose CMS_CONTENT, scan CLEAN, visibility PUBLIC, delivery latch, object version, checksum, serta public variants. Runtime controller/service/proyeksi/penyiapan awal SiteConfiguration tetap belum tersedia.

**Celah kontrak teknis yang harus ditutup sebelum implementasi runtime (tanpa mengubah keputusan produk):** APIContracts.md menetapkan kelompok field SiteConfiguration, aturan Header/Footer/CTA, target navigasi, kontak/sosial, serta media association table, tetapi belum memberikan satu definisi snapshot tingkat field schemaVersion 1 yang lengkap dan daftar izin usageRole SiteConfiguration. Jangan menebak schema key atau media role, dan jangan menyimpan penunjuk penyimpanan dalam snapshot. Array Header/Footer frontend yang sudah ditulis tetap dapat menjadi masukan audit, bukan kontrak backend secara otomatis. FAQ frontend yang ditulis tetap juga memuat pilihan DP 60%/70% yang bertentangan dengan keputusan pembayaran final DP 50% atau FULL; jangan menyalinnya sebagai FAQ awal.

Urutan berikutnya: tetapkan pemetaan teknis snapshot tetap dan media role dari kontrak kategori konten yang telah disetujui; setelah mapping terverifikasi, implementasikan registry + penyiapan awal eksplisit satu kali (transaksional, percobaan ulang tanpa perubahan), lalu draf/pratinjau/publikasi/pembatalan publikasi dan public published-only projection. Tidak ada endpoint untuk membuat menu dan penyiapan awal tidak dijalankan otomatis saat API dimulai. PR #159 tetap OPEN/DRAFT, base main; tidak ada merge, perubahan main, Owner bootstrap, atau deployment.


**Koreksi batas keputusan SiteConfiguration:** penelusuran riwayat keputusan Owner pada 2026-12-18 mengonfirmasi bahwa skema tingkat field, DTO/proyeksi publik, identitas/kode menu, item navigasi awal, data awal FAQ, mekanisme penyiapan awal, dan daftar izin usageRole media memang belum disetujui. Contoh logo/brand/CTA/footer/SEO yang pernah dibahas hanya ilustrasi, bukan skema yang disahkan. Tidak boleh mengasumsikan kode/nama menu atau konten awal dari frontend statis. Implementasi runtime/penyiapan awal SiteConfiguration tetap BLOCKED sampai spesifikasi teknis tersebut diajukan dan mendapat persetujuan Owner. Keputusan produk yang sudah disetujui (Header/Footer navigation terpisah, Header CTA, Footer identity/contact/social/policy links, global SEO fallback, dan publikasi melalui immutable published snapshot) tetap dipertahankan; jangan membuka ulang keputusan tersebut.

### Draf spesifikasi teknis SiteConfiguration — 2026-12-20

Draft proposal dibuat pada `docs/proposals/SiteConfigurationTechnicalSpecification.md`, commit `4fead84e3f87640bfb6e6235618a8737692b750a`. Dokumen memisahkan keputusan produk yang telah disahkan dari detail teknis yang masih memerlukan persetujuan Owner. Isinya mencakup usulan fixed `schemaVersion: 1`, capture Navigation/FAQ source ke immutable revision, lifecycle draf/pratinjau/publikasi/pembatalan publikasi, public published-only projection, media delivery gate, authorization Owner-only, acceptance tests, serta daftar keputusan terbuka.

Belum ada runtime SiteConfiguration yang diimplementasikan. Keputusan terbuka mencakup snapshot tetap field schema, brand logo/media role, FAQ target/template, starter Page slugs/content, menu identity codes, Footer starter items, initial Header CTA, data awal FAQ, provisioning trigger, dan public unavailable response. Draft secara eksplisit menolak menyalin FAQ frontend yang stale karena masih memuat DP 60%/70%, tidak memperluas SYSTEM_ROUTE allowlist secara diam-diam, dan tidak menambah page builder. Perlu review/persetujuan Owner sebelum implementasi. PR #159 tetap OPEN/DRAFT, base `main`; tidak ada merge, Owner bootstrap, atau deployment.


### Persetujuan Owner — arah SiteConfiguration V1 — 2026-12-20

Owner menyetujui arah dasar berikut: snapshot tetap `schemaVersion: 1`; tepat satu menu Header dan satu menu Footer; target navigasi `PAGE`, `URL`, dan `SYSTEM_ROUTE=TRIP_CATALOG` yang masuk daftar izin; isi awal FAQ mengikuti aturan bisnis yang telah disetujui; gunakan kembali `usageRole` media yang sudah ada hanya jika sesuai dan jangan membuat peran baru berdasarkan asumsi; penyiapan awal dilakukan secara eksplisit, satu kali, dan dalam satu transaksi; percobaan ulang tidak mengubah data; tidak ada penyiapan otomatis saat aplikasi dimulai; serta perubahan Owner tidak boleh ditimpa atau dibuat ulang. Frontend hanya menjadi acuan UI/UX dan kedalaman konten; logika bisnisnya bukan sumber kebenaran. Pembayaran tetap DP tepat 50% atau FULL 100%; naskah FAQ frontend lama yang menyebut DP 60%/70% tidak digunakan.

Pekerjaan tersisa berupa penyelarasan teknis, bukan pembukaan kembali keputusan tersebut: sesuaikan tujuan FAQ dengan template CMS Page tetap, periksa prasyarat Page awal dan kontrak sumber Footer, pastikan kebutuhan asosiasi media SiteConfiguration, serta lengkapi DTO/validator sesuai kontrak API yang telah disahkan. Jangan membuat `usageRole` media baru atau memperluas daftar izin `SYSTEM_ROUTE`. Runtime belum diimplementasikan sampai seluruh pemeriksaan ini selesai.

## Keputusan Halaman FAQ SiteConfiguration — 2026-12-20

- Owner menyetujui template CMS Page tetap `FAQ` dengan slug `faq`.
- Revisi Page hanya memiliki `title` dan `intro` opsional; revisi tersebut tidak menggandakan pertanyaan/jawaban FAQ.
- Entri FAQ tetap disimpan pada catatan sumber FAQ dan hanya ditampilkan kepada publik melalui snapshot SiteConfiguration yang telah diterbitkan.
- Susunan halaman publik: `GET /public/pages/faq` menyediakan judul/intro halaman; `GET /public/site` menyediakan `faqs[]` yang telah diterbitkan. Frontend tidak boleh membaca catatan sumber FAQ.
- Navigasi FAQ Header/Footer menggunakan `PAGE` target slug `faq`; tidak ada key `SYSTEM_ROUTE` baru.
- Penyiapan awal membuat FAQ Page beserta konten awal. Percobaan ulang setelah `PRIMARY` tersedia tidak mengubah data dan tidak pernah membuat ulang Page yang sengaja dihapus.
- Pembaruan kontrak kanonis: `docs/api/APIContracts.md`; catatan keputusan teknis: `docs/proposals/SiteConfigurationTechnicalSpecification.md`.
- Commit dokumentasi: `26f221e788c23755983f1d13e83a8ef199dfb0c9` dan `e6546d80a26a0022347a69695c970da5f84be0ff`. Hasil CI untuk commit tersebut masih menunggu verifikasi.
- Batas cakupan: frontend hanya menyumbangkan acuan UI/UX dan kedalaman informasi. Redaksi FAQ frontend yang menyebut DP 60%/70% sudah kedaluwarsa dan tidak digunakan; pilihan pembayaran yang disetujui tetap DP 50% atau FULL 100%.
- Implementasi runtime belum dimulai sampai rincian penyiapan awal yang tersisa diselaraskan dengan kontrak induk dan skema yang sudah tersedia.

### Tahap implementasi template FAQ — 2026-12-20

- Menambahkan `FAQ` ke daftar izin `CmsTemplateRegistry` yang tetap.
- Snapshot FAQ Page hanya menerima `content.title` (wajib) dan `content.intro` (opsional), sesuai pola editorial tingkat halaman yang telah ditetapkan. Field `faqs` yang tidak dikenal ditolak agar entri FAQ tidak digandakan dalam revisi Page.
- Menambahkan pengujian unit registry untuk metadata FAQ Page yang valid dan penolakan array FAQ yang disisipkan.
- Commit kode sumber: registry `9b782f2add1bb64eb8873305e7f29790c104bbec`; unit test `4745cd6b19fa42ba411b93a5be528d86ca16678e`.
- CI #50519112718 sedang berjalan pada commit pengujian/kode sumber yang tepat `4745cd6b19fa42ba411b93a5be528d86ca16678e`; jangan menyatakan berhasil sebelum selesai.
- Commit penyelarasan proposal: `0daf0beb464ae2fa4da53b98db2def08251a3e98`.
- Tahap ini belum mengimplementasikan SiteConfiguration revision/publication endpoints, FAQ provisioning, atau penggunaan oleh frontend. FAQ frontend masih statis sampai kontrak publik backend diimplementasikan dan diverifikasi.

## 4. Keputusan SiteConfiguration V1 yang disetujui (2026-12-20)

- SiteConfiguration menjadi satu-satunya batas publikasi untuk navigasi Header/Footer publik, CTA Header, konten FAQ, nilai bawaan SEO global, kontak, tautan media sosial, dan identitas merek.
- Header dan Footer menggunakan satu asosiasi media logo merek dengan peran daftar izin aplikasi `BRAND_LOGO`; jangan membuat unggahan logo Header/Footer terpisah, tabel media baru, atau layanan/worker media baru.
- Asosiasi tersebut menjadi bagian dari revisi SiteConfiguration dan hanya diselesaikan melalui jalur penyajian media yang sudah ada. Publikasi mensyaratkan aset media CMS terkait berstatus `CLEAN`, `PUBLIC`, dan memiliki `public_delivery_blocked_at IS NULL`; varian publik wajib harus sesuai dengan versi/checksum aset saat ini.
- Skema snapshot tetap menggunakan `schemaVersion: 1`. Penyiapan awal dilakukan secara eksplisit, satu kali, dalam satu transaksi, dan idempoten; operasi menjadi tanpa perubahan jika `PRIMARY` sudah tersedia. Proses ini tidak boleh membuat ulang konten awal yang telah dihapus atau menimpa perubahan Owner.
- Header/Footer masing-masing menggunakan satu menu datar. Satu-satunya `SYSTEM_ROUTE` V1 adalah `TRIP_CATALOG`. Template halaman FAQ `FAQ` pada `/faq` menampilkan entri FAQ hanya dari snapshot SiteConfiguration yang telah diterbitkan; jangan menggandakan konten FAQ dalam PageRevision atau menghidupkan kembali aturan bisnis FAQ frontend lama.

### Tahap implementasi SiteConfiguration — sedang berjalan (2026-12-20)

- Menambahkan `SiteConfigurationRegistry` yang dikelola kode untuk memvalidasi snapshot tetap `schemaVersion: 1`, menolak kunci yang tidak dikenal, memeriksa daftar izin target navigasi dan field FAQ/kontak/media sosial/SEO, serta menolak markup. Pengujian unit ditambahkan pada `site-configuration.registry.spec.ts`.
- Menambahkan `SiteConfigurationMediaAssociationDto` dengan satu peran `BRAND_LOGO` yang telah disetujui dan teks alternatif wajib, beserta pengujian validasi DTO. Snapshot registry didaftarkan pada `CmsModule`.
- Memperbarui spesifikasi teknis SiteConfiguration dan kontrak API: logo bersama disediakan sebagai `brandLogo: PublicMediaRef | null` serta menggunakan asosiasi media revisi dan jalur penyajian media yang sudah ada.
- Relevant source commits: registry `ba1fcd9d791341f25a48c5839c5427ed15193a42`; DTO/tests `2bb1f1fb42ae6146f4c0fb11d385f4e8bde4b93c8` / `28964350335d6527f687fedf8e4d58059581df06`; module registration `868f213ef0ccd1893181c2e529089d35fd9b8499`; API contract `037a5121137fdaba75cc02f69d5fb9294becda3b`; approved media specification `2ef2caa3df5f147878e49ed27e278f43b1403491`.
- **Belum diverifikasi:** hasil CI/pengujian unit untuk bagian kode sumber terbaru ini belum terlihat. Controller/service SiteConfiguration, penyiapan awal, alur revisi, publikasi/pembatalan publikasi, dan proyeksi publik saat itu belum diimplementasikan. Jangan tandai Alur Kerja 04 selesai.

### Runtime pembacaan SiteConfiguration — sedang berjalan (2026-12-20)

- Menambahkan `SiteConfigurationService.getAdmin()` untuk membaca agregat `PRIMARY`, penunjuk revisi, snapshot revisi yang tidak dapat diubah, dan asosiasi media revisi melalui endpoint Admin CMS yang telah diotorisasi.
- Menambahkan `SiteConfigurationService.getPublic()` dan `GET /public/site`. Pembacaan publik dibatasi pada penunjuk `PRIMARY` yang telah diterbitkan dan revisi berstatus `PUBLISHED`; catatan sumber Navigation/FAQ tidak dibaca pada permintaan publik. Target navigasi `PAGE` dan CTA Header yang tidak tersedia disaring saat proyeksi dibuat.
- `BRAND_LOGO` bersama yang bersifat opsional diselesaikan melalui `MediaDeliveryService.resolveCmsSiteConfigurationMedia()` yang sudah ada dan hanya disediakan sebagai `PublicMediaRef | null`. Pengujian service ditambahkan untuk proyeksi khusus konten terbit, penyaringan target PAGE, penyelesaian logo, serta pembacaan revisi/media oleh Admin.
- Commit kode sumber: public/admin controllers `300acb50b43b919b4821dbcf7dc1490d7f4733f2` / `13d40021547c8c090fe14db08054558fa4269ae2`; service `68ebdae3aa307c14ed8dffc2227cf4a13e7c38f8`; module wiring `61da2832c0573506e9dbb5fd5d22611869a658a8`; tests `0c0f2ac4b9eb821e1e98f7f751a2ae4c5ff7c7ad`; projection invariant fix `260c83b5c5da6af2bb71e4e4f90aa8545c5a37e4`.
- CI on previous head `ea54506be6d5b8e1329272134641dd0f6656097e` failed three registry tests because root canonical path `/` was rejected. Fixed by `94b227bf6a3320d1a4b1a7d53d6056fdcf4f9e70`. A workflow run for the current head has not yet appeared; current changes remain unverified by CI.
- **Belum diimplementasikan:** penyimpanan draf/pengambilan data sumber, pratinjau, publikasi/pembatalan publikasi, penyiapan awal, dan pengujian PostgreSQL menyeluruh. Jangan tandai SiteConfiguration selesai.

### Alur publikasi SiteConfiguration — sedang berjalan (2026-12-20)

- Menambahkan route Admin dengan permission Owner untuk `GET /admin/cms/site-configuration`, `POST .../preview`, `POST .../publish`, dan `POST .../unpublish`, serta route publik `GET /public/site`.
- Pratinjau hanya membaca revisi `DRAFT` saat ini, melaporkan target PAGE yang tidak tersedia dan peringatan kesiapan media, serta mencatat AuditEvent.
- Publikasi mengunci `PRIMARY`, memverifikasi penunjuk draf yang diharapkan, memvalidasi snapshot tetap dan halaman POLICY yang telah diterbitkan, memeriksa kelayakan `BRAND_LOGO` serta varian publik terkini, lalu mengubah penunjuk revisi dan publikasi bersama AuditEvent dalam satu transaksi.
- Pembatalan publikasi memerlukan alasan, hanya mengubah status agregat, mempertahankan penunjuk publikasi terakhir, dan mencatat AuditEvent dalam transaksi yang sama.
- Menambahkan pengujian unit untuk pembacaan khusus konten terbit, pembacaan Admin, peringatan pratinjau, jalur publikasi atomik, dan pemertahanan penunjuk setelah pembatalan publikasi.
- Relevant commits: workflow service `59a954e3ba76ff6accfd894261c7d329af2822db`; DTOs `3bbdc29f1e898d7622b4d1833848ba32491acb23`; controller `34334edb1ca0fbd0eb09a2ff5c5cb4dcfcef0adc`; controller cleanup `899f199dad3b1c5225724dc6b3994b6d76b8ae49`; test setup `183f5dec74197b760aa3984b77f445ea2eaa36da`; workflow tests `8c8b0882ca8b0139925b1d2f4539ba9b50a97888`.
- **Status CI:** head sebelumnya gagal pada tiga pengujian registry karena kasus jalur kanonis root; perbaikan tercatat pada `94b227bf6a3320d1a4b1a7d53d6056fdcf4f9e70`. GitHub Actions belum melaporkan run untuk head branch saat ini, sehingga bagian alur kerja ini belum terverifikasi oleh CI.
- **Masih tertunda:** penyimpanan draf/pengambilan data sumber, penyiapan awal, dan pengujian integrasi PostgreSQL. Spesifikasi teknis masih memiliki rincian kode/konten menu awal dan CTA awal yang belum ditetapkan; jangan mengarangnya atau menandai SiteConfiguration selesai.

### Rincian menu Footer awal yang dikonfirmasi Owner (2026-12-20)

- Menelusuri kembali urutan Footer Navigation yang sebelumnya disetujui Owner: `Kebijakan Privasi`, `Syarat & Ketentuan`, `Kebijakan Refund`, `Kontak`. Urutan tersebut dicatat dalam spesifikasi teknis SiteConfiguration.
- Pembahasan sebelumnya juga menggunakan label CTA Header `Pesan Trip` yang dapat dikelola, tetapi belum menetapkan tujuan awalnya. Jangan mengarang target PAGE/URL. Tanya-jawab FAQ awal dan konten hukum halaman kebijakan juga belum dikonfirmasi.
- Menambahkan pengujian publikasi negatif untuk `expectedRevisionId` yang kedaluwarsa dan BRAND_LOGO yang bukan PUBLIC; keduanya memastikan tidak ada penulisan publikasi maupun audit keberhasilan.


### Diagnosis dan perbaikan kegagalan CI — 2026-12-20

- GitHub Actions run #50526810801 pada head `ac2eeae5ba0354c6686ef5eb7958c067f3b43bdf` gagal pada operasi pengujian Rush. Install, validasi/pembuatan Prisma, pemeriksaan migration/katalog PostgreSQL, lint, pemeriksaan ketergantungan build, pengujian runtime pencadangan, dan typecheck semuanya selesai dengan sukses.
- Satu-satunya pengujian yang dilaporkan gagal adalah `SiteConfigurationService > publishes atomically after policy and media invariants pass`: mock mengharapkan tiga pemanggilan `$executeRaw`, tetapi fixture pengujian tidak memiliki revisi terbit sebelumnya. Karena itu, jalur yang benar hanya menjalankan dua pembaruan (menerbitkan revisi + memperbarui penunjuk PRIMARY). Logika produksi memang hanya menjalankan pembaruan ketiga bila revisi terbit sebelumnya tersedia.
- Memperbaiki ekspektasi pengujian dari 3 menjadi 2 pada commit `3f64505e7011b6913380713010f2afedbb4255e9`. Perubahan ini hanya memperbaiki ekspektasi pengujian; perilaku produksi tidak berubah.
- Run CI baru untuk perbaikan tersebut belum terlihat. Bagian ini tetap berstatus belum terverifikasi CI sampai alur kerja pada head yang telah diperbaiki selesai dengan hasil sukses.

### Draf redaksi FAQ awal — 2026-12-20

- Menambahkan usulan draf FAQ berisi empat entri ke `docs/proposals/SiteConfigurationTechnicalSpecification.md`: pilihan pembayaran (DP 50% atau FULL 100%), penghangusan akibat pelunasan yang belum dilakukan pada H-3, ketentuan persentase refund yang telah disetujui, serta Open Trip/Private Trip dengan Camping/One Day Trip resmi.
- Redaksi tersebut secara tegas ditandai sebagai draf untuk ditinjau Owner. Konten belum disiapkan, disimpan sebagai catatan sumber awal, atau diterbitkan. Tidak ada redaksi pembayaran lama 60%/70% yang disalin dan tidak ada janji refund atau pembayaran tambahan yang diperkenalkan.


### Verifikasi CI setelah perbaikan pengujian — 2026-12-20

- GitHub Actions CI run #50527296253 (run number 3613) completed **SUCCESS** on exact head `8ba9529e5032d7afa068ca2f0b28ae0346b2a0a8`.
- Pengujian unit publikasi SiteConfiguration yang telah diperbaiki lulus bersama seluruh alur Rush, termasuk lint, build, typecheck, test, pemeriksaan migrasi/katalog PostgreSQL, dan tahapan validasi backend yang sudah ada.
- Hasil tersebut mengonfirmasi perbaikan pengujian dan keadaan kode sumber pada commit persis di atas. Hasil itu tidak membuktikan runtime lokal Windows, E2E browser, penyiapan awal/penyimpanan draf SiteConfiguration secara menyeluruh, atau kesiapan produksi.


### Runtime penyimpanan draf SiteConfiguration — sedang berjalan (2026-12-20)

- Menambahkan `PUT /admin/cms/site-configuration/draft` dengan permission Owner `cms.site_configuration.manage`, SessionAuthGuard, CSRF, dan respons no-store.
- Permintaan hanya menerima field skema tetap yang dapat diedit (`header`, `footer`, `headerCta` yang boleh bernilai null, `seo`, `contact`, `social`) serta nol atau satu asosiasi media `BRAND_LOGO` yang telah disetujui. Snapshot navigasi dan FAQ yang dikirim klien ditolak.
- Dalam satu transaksi PostgreSQL, service mengunci `PRIMARY`, memeriksa `expectedRevisionId` terhadap draf saat ini (atau revisi terakhir yang diterbitkan jika belum ada draf), mengambil item Header/Footer Navigation yang aktif dan catatan FAQ yang telah diterbitkan, memvalidasi seluruh snapshot `schemaVersion 1`, membuat revisi `DRAFT` baru yang tidak dapat diubah, mempertahankan atau mengganti asosiasi media opsional, memajukan penunjuk draf, dan mencatat AuditEvent.
- Revisi `DRAFT` sebelumnya ditandai `SUPERSEDED`; penunjuk/status publikasi tidak berubah. `expectedRevisionId` yang sudah kedaluwarsa menyebabkan konflik sebelum data sumber dibaca atau ditulis.
- Kode menu sumber diperlakukan sebagai pengenal internal yang stabil, yaitu `HEADER_PRIMARY` dan `FOOTER_PRIMARY`; penyiapan awal wajib membuat keduanya tepat satu kali. Endpoint mengembalikan konflik yang menyatakan penyiapan awal belum dilakukan sampai prasyarat tersebut terpenuhi.
- Pengujian unit mencakup pengambilan data sumber/revisi baru dan penolakan revisi kedaluwarsa. Pengujian integrasi PostgreSQL dan CI untuk commit persis ini masih tertunda; hasil ini belum menjadi bukti runtime lokal atau produksi.


### Halaman FAQ dan kebijakan frontend — integrasi CMS sedang berjalan (2026-12-20)

- Menambahkan pembaca konten publik untuk endpoint CMS terbit yang sudah tersedia: `GET /public/pages/:slug` dan `GET /public/site`.
- Mengganti FAQ publik yang sebelumnya ditulis langsung di kode dengan metadata FAQ Page tetap (`/public/pages/faq`) serta `faqs[]` dari SiteConfiguration yang telah diterbitkan (`/public/site`). Frontend tidak lagi memuat redaksi pembayaran FAQ lama (DP 60%/70%) atau menggandakan konten sumber FAQ di dalam Page.
- Entri FAQ yang membahas refund/pembatalan ditautkan ke halaman kebijakan khusus `/refund`.
- Mengganti konten Privacy, Terms, dan Refund yang sebelumnya ditulis langsung di kode dengan pembacaan CMS POLICY Page terbit menggunakan slug `privacy`, `terms`, dan `refund`. Perender kebijakan bersama kini mendukung metadata intro/tanggal opsional dan mempertahankan pemisah baris pada isi bagian.
- Perubahan ini hanya mengintegrasikan pembaca konten. Perubahan tersebut tidak mengisi atau menerbitkan naskah hukum yang disetujui, membuat catatan sumber FAQ awal, menyiapkan tiga POLICY Page, atau menyediakan UI penyuntingan CMS. Sampai Page dan SiteConfiguration tersebut disiapkan serta diterbitkan, frontend dengan benar mengembalikan not-found alih-alih menampilkan konten lama yang ditulis langsung di kode.
- Commit kode sumber: public reader `1e9f4b631810068499b973685451d312be77a51e`; FAQ `9b81c9997c96b825605a1d5d670435f2aa70050f` / typing correction `30e3201aa3dddf61cac0067b41ba45af5be2b2de`; policy renderer `17a304f217a17c1881c75772af486fb2f0711afe`; Refund `bbb8f952598e4036d4160c1e7e6b1041fc0b012d`; Terms `ec54ebf9d4ed9900d87bb8c697c0e091089b6e33`; Privacy `3713768c2db9b159ac19bbd976bbade4a83b854e`.
- CI run #50532866123 is pending for exact head `30e3201aa3dddf61cac0067b41ba45af5be2b2de`; do not claim validation until it completes.
- Ketergantungan berikutnya: implementasikan dan uji penyiapan awal CMS yang eksplisit, satu kali, dan transaksional untuk FAQ Page, tiga POLICY Page, catatan sumber FAQ awal, navigasi Header/Footer, serta SiteConfiguration `PRIMARY`, tanpa menimpa konten Owner yang sudah ada. Setelah itu, masukkan naskah FAQ/kebijakan final yang telah disetujui ke data awal, selaraskan tanggal publikasi dan detail kontak resmi yang masih berupa placeholder, lalu verifikasi melalui endpoint publik.


### Penyiapan konten awal CMS dan naskah hukum — 2026-12-20

- Menambahkan `POST /admin/cms/site-configuration/provision` yang hanya dapat dijalankan Owner dan dilindungi CSRF, dengan permission `cms.site_configuration.manage`; operasi ini harus dipanggil secara eksplisit dan tidak dijalankan saat API dimulai.
- Penyiapan awal berjalan dalam satu transaksi PostgreSQL dengan installation advisory lock. Operasi langsung tanpa perubahan jika SiteConfiguration `PRIMARY` sudah tersedia; setelah inisialisasi, proses tidak memeriksa, memperbaiki, membuat ulang, atau menimpa catatan yang dikelola Owner.
- Penyiapan awal pertama membuat FAQ Page tetap `faq`, POLICY Page `refund`, `terms`, `privacy`, delapan catatan sumber FAQ, tepat satu Header Menu dan satu Footer Menu dengan item awal yang disetujui, serta SiteConfiguration `PRIMARY` dengan revisi `DRAFT` berisi snapshot publik awal. Proses ini tidak menerbitkan Page atau konfigurasi situs.
- Jika slug Page awal (tanpa membedakan huruf besar/kecil), kode menu, atau salah satu catatan sumber FAQ sudah tersedia ketika `PRIMARY` belum ada, penyiapan awal dibatalkan dengan konflik dan seluruh transaksi di-rollback; proses tidak menggabungkan atau menimpa data parsial.
- Data awal FAQ mengikuti naskah yang disetujui: DP 50% atau FULL 100%; pelunasan H-3; pembayaran Midtrans tanpa bukti transfer manual; satu pertanyaan singkat tentang refund/pembatalan yang tertaut ke `/refund`; jawaban ringkas untuk pemesanan beberapa peserta; serta pertanyaan informasi trip lain yang telah disetujui. Istilah internal V1 dan redaksi lama DP 60%/70% tidak dimasukkan.
- Data awal Refund POLICY memuat ketentuan persentase refund yang disetujui, bagian perhitungan/proses/peninjauan/pencairan, serta redaksi pembatalan oleh NUN yang diberikan Owner secara persis di bawah judul `Bagaimana jika NUN ADVENTURE membatalkan keberangkatan?`. Terms dan Privacy menggunakan naskah yang diberikan Owner.
- Skema POLICY Page kini menerima metadata `lastUpdated` opsional dan halaman kebijakan frontend menampilkannya. Draf hukum awal sengaja mempertahankan placeholder `[Tanggal publikasi]`, `[Nomor resmi]`, dan `[Email resmi]`; tidak ada konten yang diterbitkan otomatis. Ganti placeholder tersebut dengan tanggal publikasi dan detail kontak yang telah dikonfirmasi sebelum penerbitan.
- Menambahkan pengujian unit untuk penyiapan awal tanpa perubahan, pembuatan konten awal secara atomik, pembatalan akibat benturan data, dan validasi tanggal publikasi kebijakan.
- Provisioning implementation commit: `e128b5c0d5af7ec15226a79492115e0e2d6d8e36`; API contract documentation commit: `4f1e26b61c396aae1f1d010593feeaa9fe64ec8e`. CI run #50533772204 was pending for the API-contract commit at checkpoint time; no CI success is claimed here.
- Pekerjaan tersisa: periksa hasil CI; verifikasi penyiapan awal dan publikasi CMS Page/SiteConfiguration pada PostgreSQL; selaraskan tujuan publik Home/About/Contact (belum dibuat oleh bagian penyiapan awal ini) sebelum mengharapkan seluruh target navigasi awal tampil; ganti placeholder hukum; lalu verifikasi route FAQ dan kebijakan publik dari respons API yang telah diterbitkan.


## 14. CMS Admin — FAQ dan halaman kebijakan

| Alur kerja | Status | Bukti | Batas klaim |
|---|---|---|---|
| Penyunting FAQ dan kebijakan CMS Admin | DIIMPLEMENTASIKAN PADA PR — CI PERUBAHAN TERBARU MENUNGGU | PR #159, branch `feat/frontend-rush-integration`; UI editor tersedia di `apps/web/src/modules/website-content/cms-content-editor.tsx`, route `/dashboard/cms`, dan navigasi dashboard. Commit awal editor: `530521904923f861cb1deac8ab203e414ac1fa18`; follow-up untuk mencegah FAQ diedit sebelum SiteConfiguration provisioning: `06732af0f13cb2a1e6db1c1be2b8889871b03337`. | CI run #3646 SUCCESS pada head sebelumnya `9d04d6e1ed5b3c03ecfbc8c79a788bb3e75e8902`; follow-up terbaru belum diverifikasi CI. Pengujian penerimaan browser dan deployment tetap belum dibuktikan. |
| FAQ | DIIMPLEMENTASIKAN PADA PR — RUNTIME BELUM DIVERIFIKASI | UI membaca dan mengubah FAQ melalui endpoint admin yang tersedia; snapshot SiteConfiguration menangkap FAQ aktif dari sumber database. Akses editor FAQ dikunci sampai SiteConfiguration terdeteksi sudah diprovisikan agar tidak membuat konflik dengan provisioning satu kali. | Tidak ada FAQ yang diubah atau dipublikasikan pada environment klien oleh pekerjaan ini; pengujian penerimaan melalui browser belum dilakukan. |
| Halaman FAQ dan kebijakan | DIIMPLEMENTASIKAN PADA PR — RUNTIME BELUM DIVERIFIKASI | UI mengedit draft halaman FAQ, Refund, Terms, dan Privacy; save draft, publish, serta unpublish menggunakan API yang sudah tersedia. Publish halaman mengikuti MFA step-up. | Tidak ada halaman yang diterbitkan. Placeholder tanggal publikasi, nomor resmi, dan email resmi tetap harus diganti sebelum kebijakan dapat dipublikasikan. |
| Penyiapan awal CMS | UI TERSEDIA PADA PR — BELUM DIJALANKAN | Tombol provisioning eksplisit memanggil endpoint satu kali yang sudah tersedia; hasil provisioning tetap DRAFT. | Tidak menjalankan provisioning, tidak membuat akun Owner, tidak melakukan publikasi, dan tidak mengubah data deployment. |
| Navigasi Dashboard | DIGABUNGKAN KE MAIN — CI TERVERIFIKASI | Navigasi `CMS Website` menuju `/dashboard/cms`; konten homepage tetap terpisah. | PR #159 merged; post-merge CI #3649 SUCCESS pada main SHA `cdfdb977f95877a60ef7057676e35149b19742aa`. Pengujian penerimaan browser dan deployment tetap belum dibuktikan. |


### Penyelarasan lengkap dokumen/kode sumber V1 — 2026-12-20

Audit awal dilakukan terhadap main SHA 9d0e41ab3ba1a724f4871997515b41229d096983 dan source tree yang berisi 456 berkas terlacak serta 42 direktori migrasi.

**Keputusan yang direkonsiliasi pada branch audit ini:**
- Harga paket adalah harga dasar per peserta; Meeting Point merupakan biaya tambahan per peserta; Add-on opsional dengan unit PER_PARTICIPANT, PER_BOOKING, PER_UNIT, atau PER_GUIDE dan aturan quantity sesuai Business Rules.
- Private Trip katalog publik dapat dipesan langsung mulai satu peserta dengan tier harga per peserta yang dikonfigurasi Admin; permintaan tujuan khusus di luar katalog ditangani NUN di luar sistem V1. PrivateTripRequest/Offer merupakan fitur warisan/ditunda.
- BookingPriceSnapshot yang tidak dapat diubah menjadi sumber nilai komersial PaymentObligation. Setiap upaya Midtrans Snap memiliki PaymentAttempt terpisah; PaymentTransaction hanya mencatat dana yang berhasil diverifikasi. Webhook wajib diverifikasi tanda tangannya dan idempoten; Get Status digunakan untuk rekonsiliasi.
- Keputusan Payment sudah didokumentasikan pada BusinessRules, DomainModel, DatabaseSchema, APIContracts, RuntimeOperations, dan TestingAndRelease. Tidak ada klaim bahwa runtime PaymentAttempt/Midtrans telah diimplementasikan.

**Temuan implementasi awal:**
- API Catalog hanya mengelola Destination dan ExperienceCategory; siklus hidup TravelProduct, PricePackage, MeetingPoint, Add-on, kalkulator penawaran harga, checkout Booking, inti Payment, dan runtime Scheduling belum ditemukan sebagai modul backend.
- Skema memiliki sebagian besar penyimpanan Booking/Pricing/Payment, tetapi beberapa bagian belum sesuai keputusan: relasi tier Private Trip/Booking, kelayakan Add-on berdasarkan paket/Departure, nilai Meeting Point yang masih nullable, `DepartureMeetingPoint.price_adjustment` warisan, serta belum adanya PaymentAttempt.
- UI frontend CMS FAQ/Policy dan Destination/ExperienceCategory sudah terhubung; halaman katalog/package masih menggunakan mock/adapter kosong dan checkout Booking belum terintegrasi.
- PR #164 sudah merged; CI #3687 SUCCESS dan post-merge CI run 50595952073 SUCCESS pada main SHA 9d0e41ab3ba1a724f4871997515b41229d096983.
- PR #162 tetap Draft/tidak di-merge; Private Trip decision diambil selektif, bukan merge PR secara keseluruhan.
- Branch keamanan fix/audit-security-docs memiliki CI SUCCESS pada head 9a134f7a79477e941fcdb6bbdcdb3496b8c70665, tetapi masih berbeda 20 commit lebih maju dan 3 commit tertinggal dari main serta belum digabungkan. Wajib ditinjau dan diselaraskan sebelum penggabungan.

**Prioritas penyelesaian setelah audit dokumentasi:** perbaikan keamanan dan cakupan route; Catalog/TravelProduct; skema + runtime Pricing; MeetingPoint/Itinerary; Departure/Capacity; Booking/Participant + snapshot yang tidak dapat diubah; PaymentAttempt/Midtrans; UI Refund/Finance; integrasi publik/Admin; penerimaan lingkungan/rilis. Status akhir tetap dicatat pada tracker §3 beserta bukti yang tepat.

### Audit mendalam Catalog dan TravelProduct — 2026-12-20

Audit dilakukan pada main `b51e574621fdcf4409fbfb18a69997c66658dd65` setelah PR #165 merge dan post-merge CI #50599696570 SUCCESS.

**Backend yang benar-benar tersedia:**
- `apps/api/src/modules/catalog/catalog.module.ts` mendaftarkan `CatalogSourceController`, `CatalogMediaController`, dan `CatalogSourceService`.
- `CatalogSourceController` hanya memiliki `GET/POST/PUT /admin/catalog/destinations` serta `GET/POST/PUT /admin/catalog/experience-categories`. Tidak ada delete endpoint; lifecycle source menggunakan status ACTIVE/INACTIVE/ARCHIVED.
- `CatalogSourceService` melakukan penyaringan/penomoran halaman dengan parameter, validasi slug/teks, pembuatan data dengan Idempotency-Key + snapshot respons + AuditEvent dalam satu transaksi, serta pembaruan menggunakan `expectedUpdatedAt` untuk kendali konkurensi optimistis. Ini adalah CRUD data sumber yang tersedia, bukan CRUD TravelProduct.
- `CatalogMediaController` menyediakan daftar/rincian/upload-intent/complete/rescan/make-public untuk media katalog. Fitur ini mengelola pustaka media; belum ada perintah untuk mengaitkan media dengan revisi TravelProduct atau menerbitkan produk.
- `20261220110000_catalog_source_permissions` hanya memberi permission `catalog.destination.*` dan `catalog.experience_category.*` kepada OWNER/ADMIN. Permission media katalog terpisah dan tidak membuktikan permission TravelProduct management.

**Frontend yang benar-benar tersedia:**
- `apps/web/src/app/(dashboard)/dashboard/[section]/page.tsx` menghubungkan section destinations ke `CatalogSourceManagementView` hanya pada API mode. Section packages pada API mode tetap `DashboardPreviewTable` kosong.
- `apps/web/src/modules/catalog/catalog-source-management-view.tsx` memakai API Admin Destination/ExperienceCategory. `apps/web/src/modules/destinations/api.ts` dan `apps/web/src/modules/packages/api.ts` mengembalikan collection kosong; operasi write package/destination yang belum didukung melempar `BackendContractUnavailableError`.
- `apps/web/src/lib/data-provider.ts` memilih adapter API atau mock. Mock Destination/Package menyimpan data di `localStorage` browser; ini bukan penyimpanan backend dan tidak boleh dianggap sebagai data katalog produksi.
- Halaman publik Destination/Package membaca repository tersebut. Dalam mode API, katalog akan menampilkan keadaan kosong sampai API proyeksi publik tersedia.
- Halaman `/packages/private-trip` masih menampilkan helper konsultasi custom yang mengarahkan ke `/private-trip/request`; form tersebut hanya merangkai pesan WhatsApp di browser dan tidak membuat PrivateTripRequest atau Booking backend. Perlakukan sebagai helper kontak, bukan Request/Offer workflow V1.

**Penyimpanan yang tersedia dan kesenjangan skema:**
- Prisma memiliki `Destination`, `ExperienceCategory`, `TravelProduct`, `TravelProductRevision`, relasi ProductDestination/ProductExperience/ProductMedia, ProductFacility/Requirement/SafetyNotice, dan `TravelProductRevisionMedia`. DB juga memiliki unique lower-case slug, satu draft revision per product, status/participation CHECK, revision-pointer CHECK + deferred pointer guard, published-revision immutability (PUBLISHED hanya dapat menjadi SUPERSEDED tanpa mengubah content), media-link draft-only, dan CLEAN+PUBLIC media check saat publish. Guard ini membuktikan sebagian integrity lifecycle di database, bukan API/use case Admin atau public projection. `ProductMedia` dan `TravelProductRevisionMedia` sama-sama tersedia; peran/source-of-truth keduanya perlu ditegaskan sebelum runtime.
- `PricePackage` memiliki UNIQUE `(travel_product_id, code)`, sehingga satu produk hanya dapat memiliki satu baris untuk kode A/B/C; struktur ini belum mendukung beberapa tier harga untuk satu kode paket Private Trip berdasarkan jumlah peserta.
- `ProductAddOn` hanya mengikat Add-on ke TravelProduct dan quantity bounds; belum menyatakan eligibility terhadap PricePackage serta Departure.
- `PackageMeetingPointPrice.amount` masih nullable; `DepartureMeetingPoint.price_adjustment` masih tersedia sebagai penyesuaian warisan. Keduanya harus diselaraskan melalui migration forward-only sebelum runtime penawaran harga dibuat.
- `Departure.price_package_id` masih nullable dan relasi Booking PRIVATE_TRIP pada baseline masih terkait Offer. Ini merupakan penghambat terpisah dari CRUD TravelProduct.

**Pengujian/bukti dan kesiapan:**
- `catalog-source.service.spec.ts` menguji validasi slug/text/pagination/status/search, parameterized list query, dan empty update. `catalog_source_role_permissions_behavior.sql` memverifikasi grant OWNER/ADMIN untuk empat permission Destination/ExperienceCategory dan memastikan grant tersebut tidak meluas ke Product media/Itinerary/Booking/Payment/Refund. `schema_catalog_assertions.sql` memeriksa katalog schema umum. Tidak ditemukan controller/HTTP test khusus seluruh route permission/CSRF, create idempotency replay/conflict, audit rollback, atau behavior TravelProduct lifecycle.
- Data sumber Catalog Destination/ExperienceCategory dinilai TELAH DIIMPLEMENTASIKAN pada kode sumber, tetapi penerimaan melalui browser/pemasangan belum diverifikasi. Siklus hidup/proyeksi publik TravelProduct dinilai BELUM SIAP. Pricing tetap BELUM SIAP dan akan diaudit sebagai bagian terpisah setelah kontrak Product siap.
- Urutan implementasi yang disarankan: (1) tetapkan kontrak draf/revisi/publikasi/pembatalan publikasi/arsip TravelProduct dan proyeksi publik berdasarkan dokumen induk; (2) tinjau skema/asosiasi media revisi dan permission; (3) implementasikan satu bagian backend Catalog Product beserta pengujiannya; (4) hubungkan UI Admin dan proyeksi publik; (5) lanjutkan Pricing/Meeting Point/Add-on. Jangan membangun ulang API Destination/ExperienceCategory dan jangan memulai kalkulator Pricing sebelum skema/kelayakannya disetujui.
### Audit mendalam Pricing, Meeting Point, dan Add-on — 2026-12-20

Audit source dilakukan pada main `d8bc88a312b393ea641e3636fdd3dde061f7c56b`; post-merge CI #50600657019 SUCCESS. Tidak ditemukan `PricingModule`, Pricing controller/service, MeetingPoint controller/service, quote endpoint, atau calculator runtime pada `apps/api/src/modules`.

**Frontend:**
- Dashboard API mode masih menampilkan Package sebagai `DashboardPreviewTable` kosong. Public Package/Destination repositories memakai empty API adapters; mode mock menyimpan data browser melalui `localStorage`. Belum ada Admin Package/Pricing/MeetingPoint/Add-on workflow yang tersambung ke backend.
- `PriceCalculation` hanya merupakan kalkulasi sementara menurut DomainModel; tidak ada tabel `price_quotes` generik. Pertahankan kalkulasi di memori dan snapshot transaksi; jangan menambah penyimpanan penawaran harga tanpa kebutuhan nyata.

**PricePackage:**
- `PricePackage` menyimpan product, code A/B/C, pricing_mode, pricing_unit, min/max participants, base_amount, currency, public/active, dan validity. CHECK tersedia untuk code A/B/C, min/max participants, base_amount >= 0, dan valid period.
- UNIQUE `(travel_product_id, code)` berarti satu produk hanya dapat memiliki satu row per kode A/B/C. Ini tidak mendukung beberapa tier participantCount untuk kode paket Private Trip yang sama; perlu tier relation atau model schema lain yang disetujui.
- `pricing_mode` dan `pricing_unit` masih VARCHAR tanpa CHECK daftar izin yang ditemukan. Backend harus membatasi nilainya sesuai kontrak harga per peserta V1; skema target perlu menegakkan daftar izin jika disetujui.

**Meeting Point dan Departure mapping:**
- `MeetingPoint` persistence memiliki code/name/address/coordinates/map/instructions/is_active; coordinate pair/range CHECK tersedia. Tidak ada CRUD runtime.
- `PackageMeetingPointPrice` unik per `(price_package_id, meeting_point_id)`; `amount` nullable dengan CHECK `amount IS NULL OR amount >= 0`. Karena fee nol adalah nilai sah, NULL tidak boleh dianggap nol. Semantik NULL vs kombinasi unavailable vs fee 0 perlu diputuskan dan data lama dipreflight sebelum migration.
- `DepartureMeetingPoint` memiliki `departure_id`, `meeting_point_id`, `price_package_id`, `itinerary_variant_id`, dan legacy `price_adjustment` default 0; UNIQUE saat ini hanya `(departure_id, meeting_point_id)`. Karena row juga mengikat satu package, constraint ini dapat menghalangi Meeting Point yang sama tersedia untuk beberapa paket pada Departure yang sama. Booking saat ini tidak memiliki FK langsung ke mapping Departure/MeetingPoint/package yang dipilih; validasi compatibility belum memiliki runtime.
- Business Rules menetapkan Meeting Point sebagai tambahan per peserta terhadap harga paket, bukan full-price override. `price_adjustment` tidak boleh menjadi sumber biaya baru; perlu disposition/backfill forward-only dari data historis.

**Add-on:**
- `AddOn` menyimpan pricing_unit/base_amount/currency/is_active. DB CHECK hanya memastikan base_amount >= 0; allowlist pricing_unit PER_PARTICIPANT, PER_BOOKING, PER_UNIT, PER_GUIDE belum ditegakkan oleh DB constraint.
- `ProductAddOn` hanya mengikat Add-on ke TravelProduct; quantity min/max dan price_override >= 0 sudah memiliki CHECK. Belum ada mapping eligibility untuk PricePackage dan Departure seperti kontrak bisnis yang disetujui.
- `BookingAddOn` menyimpan description_snapshot, quantity, unit_amount, line_total, dan currency, tetapi belum memiliki snapshot `pricing_unit` bertipe atau UNIQUE `(booking_id, add_on_id)`. Snapshot JSON/baris harus menjadi sumber riwayat yang tidak dapat diubah; runtime perlu menyimpan satuan dan aturan harga yang digunakan, bukan membaca ulang konfigurasi AddOn saat menampilkan Booking lama.

**BookingPriceSnapshot dan bukti immutability:**
- Header `BookingPriceSnapshot` memiliki trigger append-only pada migration integrity; `BookingPriceSnapshotLine` memiliki trigger append-only pada M3A. Baris snapshot juga memiliki penjagaan allocation_scope dan composite FK participant/booking. Jadi penjagaan basis data untuk header dan baris sudah tersedia; kesenjangannya adalah belum ada runtime Booking yang membuat snapshot dan belum ada pengujian menyeluruh yang membuktikan seluruh komponen harga tercatat dengan benar.
- Header menyimpan currency; baris menyimpan line_type/source_reference/description/quantity/unit_amount/line_total. Satuan harga harus ikut dibekukan dalam `snapshot_data`; format/versi skema snapshot perlu ditetapkan dan divalidasi oleh runtime karena belum ada kolom satuan bertipe pada baris snapshot/BookingAddOn.
- `BookingPriceSnapshot.tax_total` default 0. V1 tidak menghitung PPN/pajak; Owner menangani kewajiban pajak di luar sistem. Runtime V1 tidak boleh mengisi tax_total melalui tax engine.

**Readiness dan urutan:**
- Runtime Pricing, MeetingPoint, dan Add-on dinilai BELUM SIAP. Struktur penyimpanan sudah tersedia, tetapi kesesuaian skema belum sepenuhnya mengikuti keputusan V1 dan API/runtime penawaran harga belum tersedia.
- Sebelum migration: tetapkan tier Private Trip; makna NULL/0 MeetingPoint; pemetaan Departure/MeetingPoint/PricePackage; kelayakan Add-on berdasarkan product/package/Departure; daftar izin pricing_unit; dan bentuk snapshot Add-on yang tidak dapat diubah. Lakukan pemeriksaan awal data yang sudah terisi dan pengisian balik secara terkendali; jangan mengubah nominal historis secara otomatis.
- Setelah kontrak/skema disetujui: implementasikan CRUD Admin + perhitungan penawaran harga di memori + validasi kesesuaian/jumlah + penyimpanan BookingPriceSnapshot dalam satu transaksi. Tambahkan pengujian untuk harga paket, biaya Meeting Point per peserta, biaya nol, pilihan/unit/jumlah Add-on, dan snapshot yang tidak dapat diubah. Tidak diperlukan tabel penawaran harga generik, kalkulator biaya operasional, mesin pajak, worker, atau subsistem inventaris.
### Audit mendalam Departure, Itinerary, dan Capacity — 2026-12-20

Audit dilakukan pada main `84ce4f58e22aeecd66cedd84a2b99c6d3af09b42` setelah PR #167 merged. PR #167 CI pada head persis #50601336383 SUCCESS; CI main setelah penggabungan #50601583236 masih IN_PROGRESS saat audit ini dicatat.

**Runtime/API dan frontend:**
- `apps/api/src/app.module.ts` tidak mengimpor modul Scheduling/Departure/Capacity. Operations/crew/TripExecution bukan runtime Scheduling; tidak ditemukan controller/service untuk CRUD Departure, CRUD Itinerary, ketersediaan, penahanan/pelepasan kapasitas, penjadwalan ulang, atau penyelesaian pembatalan.
- Dashboard Admin untuk `departures` masih menggunakan `DashboardPreviewTable`. Rincian destination publik menggunakan `DestinationItinerarySelector` dan data `destination.itineraryOptions` dari repository frontend; belum ada API publik ketersediaan itinerary/Departure yang terhubung.

**Departure dan capacity persistence:**
- `Departure` menyimpan product, optional `price_package_id`, start/end, booking open/close, status, `capacity_unit`, `capacity_total`, dan `capacity_allocated`. DB CHECK status DRAFT/PUBLISHED/CANCELLED/ABORTED/COMPLETED; capacity_unit PARTICIPANT/GROUP; end > start; open < close <= start; dan 0 <= allocated <= total.
- Open Trip memakai capacity unit per participant; Private Trip menggunakan GROUP. `CapacityAllocation` menyimpan `capacity_units` dan `participant_count` secara terpisah; jumlah peserta adalah snapshot dan tidak turun otomatis ketika peserta CANCELLED/FORFEITED.
- `CapacityAllocation` memiliki FK terpisah ke Booking dan Departure, UNIQUE `(booking_id, allocation_sequence)`, partial UNIQUE untuk satu alokasi ACTIVE per Booking, serta CHECK `units/participant_count > 0`. Migrasi M1C memeriksa alokasi ACTIVE terhadap Departure Booking saat ini, lalu menghapus composite FK agar alokasi RELEASED dapat tetap merujuk Departure historis setelah penjadwalan ulang.
- DB CHECK untuk `allocation_sequence` saat ini hanya `> 0`; aturan V1 sequence 1 untuk alokasi awal dan 2 untuk satu kali reschedule adalah invariant aplikasi/domain. DatabaseSchema diperbaiki agar tidak mengklaim CHECK IN (1,2).
- `departures.capacity_allocated = SUM(capacity_units)` untuk alokasi ACTIVE merupakan invariant transaksi aplikasi. Basis data hanya membatasi nilai penghitung agar tidak negatif/melebihi `capacity_total`; belum ada runtime Scheduling yang menjaga penghitung dan ledger dalam satu transaksi atau melakukan rekonsiliasi.
- `DepartureCancellationEvent` dan `DepartureCancellationResolution` sudah memiliki penyimpanan/penjagaan, tetapi belum ada perintah/API untuk membatalkan Departure dan memproses pilihan FULL_REFUND atau RESCHEDULE. Ketentuan penjadwalan ulang satu kali, seluruh Booking/peserta dipindahkan bersama, H-7, dan tanpa biaya tambahan tetap mengikuti BusinessRules.

**Itinerary dan Meeting Point mapping:**
- `ItineraryVariant` terikat pada TravelProduct + PricePackage dan memiliki title/summary/duration/is_active; `ItineraryDay` unik per variant/day; `ItineraryItem` memiliki sort_order. Tidak ditemukan FK dari ItineraryVariant ke TravelProductRevision atau penjagaan revisi terbit yang tidak dapat diubah. Sumber kebenaran/snapshot itinerary publik harus ditetapkan agar perubahan variant tidak diam-diam mengubah itinerary Departure/Booking lama.
- `DepartureMeetingPoint` mengikat Departure, MeetingPoint, Product, PricePackage, dan ItineraryVariant opsional. UNIQUE saat ini `(departure_id, meeting_point_id)` hanya mengizinkan satu paket untuk pasangan tersebut, sedangkan Private Trip katalog V1 memerlukan kelayakan Meeting Point berdasarkan paket. Migration target harus memungkinkan kombinasi paket per Departure/MeetingPoint dan runtime Booking wajib memvalidasi tuple yang dipilih.
- `DepartureMeetingPoint.price_adjustment` tetap legacy dan tidak boleh menjadi komponen harga; biaya Meeting Point berasal dari `PackageMeetingPointPrice.amount` per peserta. Mapping current schema dideskripsikan untuk Open Trip, sehingga perlu diperluas untuk Private Trip katalog tanpa menghidupkan PrivateTripOffer special flow.

**Readiness dan urutan:**
- Departure, Itinerary, Capacity, dan pembatalan/penjadwalan ulang saat ini hanya tersedia sebagai struktur penyimpanan; belum ada runtime/API Scheduling, frontend operator, ketersediaan publik, atau bukti pengujian overbooking/konkurensi.
- Sebelum implementasi: finalkan pemetaan Departure/MeetingPoint berdasarkan paket untuk Open Trip + Private Trip katalog; sumber kebenaran dan snapshot itinerary; aturan kapasitas PARTICIPANT/GROUP; serta invariant penghitung/ledger dan penjadwalan ulang satu kali. Jangan menambah tabel penghitung kapasitas atau worker generik.
- Implementasi berikutnya harus berupa satu bagian Scheduling sederhana dalam modular monolith: CRUD Departure/Itinerary oleh Admin, pembacaan ketersediaan publik, perintah alokasi/pelepasan kapasitas/penjadwalan ulang/pembatalan secara transaksional, keatomikan penghitung+ledger, lock/pembaruan bersyarat, audit/riwayat, serta pengujian konkurensi/rollback/idempotensi. Jangan membuat worker terpisah jika transaksi/perintah terbatas sudah mencukupi.
### Audit mendalam Booking dan Peserta — 2026-12-20

Audit dilakukan pada main `287b4649aa96b953be8fe8a4b8ac5c17fe4e9d82`; CI setelah penggabungan #50602461409 SUCCESS. Pemeriksaan mencakup pendaftaran modul API, daftar route, halaman/adapter Booking frontend, skema Prisma, serta migration SG-001/M1A/M1B/M1C/M2A/M2D/M3A.

**Runtime/API dan frontend:**
- `apps/api/src/app.module.ts` mendaftarkan PublicAccess, PaymentException, RefundPayoutException, Finance, CMS, Catalog, Identity, Media, Operations, dan Health; belum ada modul Booking, Checkout, atau Participant. Direktori `apps/api/src/modules` tidak memiliki controller/service Booking/Checkout/Participant. `PublicAccessGrantService` merupakan layanan dasar untuk menerbitkan/memvalidasi/mencabut token kapabilitas, bukan API Booking.
- `apps/web/src/app/(public)/booking/page.tsx` hanya menampilkan CTA menuju Contact; `/booking/[reference]` menampilkan `OrderLookupDemo`. Belum ada pembuatan Booking, pengiriman formulir peserta ke backend, proyeksi status Booking, atau route akses pelanggan yang terhubung.
- Tidak ditemukan pengujian HTTP/integrasi/E2E/konkurensi Booking. `PublicAccessGrantService` memiliki pengujian unit untuk token HMAC, validasi grant, kedaluwarsa, pencabutan, dan cookie; `schema_catalog_assertions.sql` memeriksa keberadaan sebagian struktur basis data. Pengujian integrasi yang tersedia berfokus pada Crew/Expense/Finance, bukan Booking.

**Booking dan Private Trip schema:**
- Prisma `Booking` memiliki `departure_id` dan `meeting_point_id` non-null, `price_package_id` nullable, serta `private_trip_offer_id` nullable. Integrity CHECK `bookings_source_exclusive_ck` hanya mengizinkan OPEN_TRIP dengan PricePackage tanpa Offer, atau PRIVATE_TRIP tanpa PricePackage dan wajib memiliki PrivateTripOffer. Karena itu, skema saat ini belum dapat merepresentasikan keputusan Private Trip katalog yang langsung menggunakan tier PricePackage tanpa Request/Offer.
- `PublicCheckoutContext` mewajibkan `OPEN_TRIP_BOOKING` dengan Departure atau `PRIVATE_TRIP_OFFER_ACCEPTANCE` dengan PrivateTripOffer. Trigger penyelesaian tertunda juga memvalidasi target Offer untuk Private Trip. Struktur ini belum mendukung checkout langsung Private Trip katalog. Diperlukan rancangan dan migration forward-only; jangan menghidupkan kembali Request/Offer sebagai alur V1.
- Terdapat ketidaksesuaian kontrak dokumentasi: bagian Private Trip Request/Offer pada `docs/api/APIContracts.md` masih memuat endpoint pembuatan/penerimaan Offer dan alur penerimaan seolah-olah aktif pada V1, sedangkan keputusan terbaru menandainya sebagai fitur warisan/ditunda. Sebelum implementasi Booking, bagian tersebut harus ditandai sebagai warisan/ditunda atau dikeluarkan dari kriteria penerimaan V1; jangan membangun endpoint tersebut.
- Booking V1 memerlukan tuple source/Departure/package/MeetingPoint yang konsisten, Booker, peserta, alokasi kapasitas, snapshot, PaymentObligation, dan grant akses publik dalam satu transaksi. Belum ada use case yang mengoordinasikan seluruh invariant lintas tabel tersebut.

**Participant, privacy, dan public access:**
- SG-001 awalnya menambahkan persyaratan unggah/bukti KTP, tetapi migration M1A telah menghapus ketergantungan checkout pada TemporaryRestrictedUpload/KTP_FRONT setelah pemeriksaan awal fail-closed; ciphertext alamat dipertahankan byte-for-byte dan kolom diubah menjadi `registered_address_ciphertext`. Ini sesuai keputusan V1: tidak ada unggahan foto KTP; NIK dan alamat disimpan dalam bentuk terenkripsi.
- Penjagaan basis data tertunda V1 mewajibkan Booker memiliki email+phone, jumlah BookingParticipant tepat sama dengan participant_count, setiap peserta memiliki NIK/alamat terenkripsi, phone, DOB, gender, hiking booking code, kontak darurat lengkap, dan slot checkout yang terikat pada context yang selesai. Keterikatan slot/peserta dijaga di basis data. Ini merupakan penjagaan penyimpanan, bukan formulir/API runtime.
- M2D mengizinkan status peserta ACTIVE/CANCELLED/FORFEITED; status akhir tidak dapat diaktifkan kembali. CancellationRequest memiliki cakupan BOOKING atau PARTICIPANT dan basis data mencegah permintaan aktif tingkat Booking berjalan bersamaan dengan permintaan tingkat peserta. Belum ada endpoint/use case untuk menjalankan siklus hidup tersebut.
- M2A + `PublicAccessGrantService` menyediakan satu grant Booking, token acak 256-bit, hanya digest HMAC yang disimpan, masa berlaku berdasarkan nilai maksimum (akhir Departure, waktu terminal Booking) + masa tenggang, pencabutan, serta cookie Secure/HttpOnly/SameSite=Lax. Service ini belum dipanggil oleh controller pembuatan/pembacaan Booking karena controller tersebut belum tersedia.

**Snapshot dan payment/capacity boundary:**
- Header BookingPriceSnapshot tidak dapat diubah melalui trigger migration integrity; barisnya tidak dapat diubah melalui M3A. Composite FK memastikan baris snapshot/peserta berada pada Booking yang sama; allocation_scope membedakan PARTICIPANT dan BOOKING_SHARED. Penjagaan basis data sudah tersedia, tetapi belum ada runtime Booking yang menghitung/mencatat paket + Meeting Point + Add-on opsional ke snapshot secara atomik.
- M1B menegakkan PaymentObligation FULL atau DEPOSIT_AND_BALANCE dengan uang muka tepat 50%; `Booker.full_name` tidak boleh kosong. Nilai basis data `DEPOSIT_AND_BALANCE` harus dipetakan secara eksplisit ke pilihan pelanggan DP 50% pada API. PaymentAttempt/Midtrans tetap menjadi bagian Payment berikutnya, bukan bagian dari penyimpanan Booking saat ini.
- CapacityAllocation memiliki skema ledger/penjagaan, tetapi belum ada transaksi Booking yang membuat Booking + snapshot + obligation + allocation bersama penghitung kapasitas Scheduling. Nilai bawaan BookingPriceSnapshot.tax_total adalah 0 dan tidak boleh mengaktifkan mesin pajak; Owner menangani pajak di luar V1.

**Readiness dan urutan implementasi:**
- Booking/Participant dinilai BELUM SIAP — struktur penyimpanan/primitif keamanan baru tersedia sebagian; belum ada runtime Booking/Checkout atau alur browser. Penjagaan field PII, siklus hidup peserta, snapshot yang tidak dapat diubah, dan primitif kapabilitas publik bukan bukti alur Booking menyeluruh.
- Prasyarat sebelum runtime: kesesuaian Catalog/PricePackage dan MeetingPoint/Departure telah final; transaksi alokasi/pelepasan kapasitas Scheduling siap; skema tambahan untuk Booking Private Trip katalog + checkout context tersedia; enkripsi PII/pengelolaan kunci terverifikasi. Pertahankan keputusan M1A tanpa foto KTP.
- Implementasi nantinya berupa satu bagian Booking dalam modular monolith: public checkout context/slot, masukan harga tervalidasi, Booker/peserta, BookingPriceSnapshot yang tidak dapat diubah, PaymentObligation, alokasi kapasitas, riwayat status, capability grant, audit/idempotensi dalam satu transaksi terbatas. Tambahkan pengujian route, rollback transaksi, konkurensi/overbooking, privasi peserta, pembatasan grant, dan E2E browser. Jangan membuat worker Booking terpisah atau mengulang penjagaan skema yang sudah tersedia.
### Audit mendalam Pembayaran dan Midtrans — 2026-12-20

Audit source dilakukan pada main `287b4649aa96b953be8fe8a4b8ac5c17fe4e9d82`; PR #169 yang kemudian merged hanya mengubah dokumentasi Booking/Participant. Payment source diperiksa melalui app module registration, API tree, package dependencies, Prisma models, migrations integrity/M1B/M3A/M3B, PaymentException service/controller/tests, dan kontrak API/Runtime.

**Inti Payment dan integrasi penyedia:**
- `apps/api/src/app.module.ts` hanya mendaftarkan `PaymentExceptionsModule`, bukan PaymentModule. Pohon kode sumber API tidak memiliki controller/service PaymentAttempt, Midtrans, Snap, webhook/notifikasi, atau Get Status. `apps/api/package.json` tidak memiliki SDK Midtrans; tidak ditemukan kontrak environment khusus penyedia pada `apps/api/src/env.ts` (berkas tersebut hanya memuat dotenv). Belum ada pengujian sandbox penyedia.
- `PaymentExceptionsController` hanya menyediakan daftar/rincian PaymentException untuk Admin, pembuatan/penandaan-tidak-diketahui/kegagalan/keberhasilan upaya pengembalian dana, dan penutupan penyelesaian. Controller menggunakan SessionAuth, permission, step-up, serta CSRF pada mutasi. Fitur ini menangani bukti anomali/pengembalian dana, bukan transaksi pelanggan melalui Midtrans.
- `PaymentExceptionsService` mengelola daftar/rincian, upaya pengembalian dana, dan penutupan. Tidak ada method untuk menerima notifikasi penyedia tepercaya, membuat PaymentTransaction dari event Midtrans, atau menerapkan bukti PaymentException ke PaymentTransaction. Tabel `payment_exception_applications` sudah tersedia pada basis data, tetapi belum ada operasi controller/service untuk membuat baris penerapan meskipun APIContracts mendokumentasikan route tersebut.
- APIContracts/RuntimeOperations mendeskripsikan PaymentAttempt, Snap token, webhook bertanda tangan, pengakuan penerimaan sinkron dan atomik, serta rekonsiliasi Get Status sebagai target V1. Kode sumber belum memiliki endpoint/adapter yang menjalankan kontrak tersebut. Route callback machine-to-machine yang tepat juga belum ditemukan pada kode sumber.

**Persistence dan integrity yang sudah ada:**
- Satu `PaymentObligation` berlaku untuk setiap Booking dan menyimpan gross amount_due, currency, payment_plan, deposit_amount, tanggal jatuh tempo, serta status. CHECK basis data menerima `FULL` atau `DEPOSIT_AND_BALANCE`; untuk DP, deposit_amount wajib tepat `ROUND(amount_due * 0.50, 2)` melalui migration integrity dan M1B. API nantinya harus memetakan pilihan pelanggan DP ke nilai penyimpanan `DEPOSIT_AND_BALANCE`; tahap pembayaran yang disimpan adalah FULL/DEPOSIT/BALANCE.
- `PaymentTransaction` sudah tersedia dan bersifat append-only melalui `payment_transactions_append_only`; UNIQUE `(payment_obligation_id, payment_stage)` membatasi satu fakta transaksi yang diakui untuk setiap tahap. Ledger alokasi peserta M3A memiliki FK/penjagaan kepemilikan dan validasi total alokasi transaksi. Namun, Prisma/model+migration saat ini belum memiliki `payment_attempt_id` atau `provider_code` pada PaymentTransaction; `provider_reference` saja masih nullable dan belum cukup untuk mengidentifikasi attempt/order.
- `PaymentInstruction` hanya menyimpan amount/stage, destination_name/account manual, valid_until, status, dan timestamps. Tidak ada provider order reference, nomor percobaan ulang, Snap token, metode pembayaran, status penyedia, atau masa berlaku penyedia. Ini merupakan penyimpanan instruksi umum/warisan, bukan PaymentAttempt.
- `PaymentSubmission` dan `PaymentVerification` merupakan perluasan pembayaran manual yang bersifat umum. Business/API contract sudah menegaskan keduanya tidak digunakan untuk Midtrans NUN V1; jangan membuka unggahan bukti pembayaran pelanggan atau verifikasi manual sebagai jalur cadangan.
- `PaymentException` M3B menyimpan fakta bukti tepercaya dengan provider event/reference unik dan source_payload_hash, serta penjagaan fakta/status yang tidak dapat diubah. Namun, migration/skema masih menggunakan `payment_instruction_id` sebagai FK warisan dan belum memiliki keterikatan `payment_attempt_id`. `PaymentExceptionApplication` serta upaya/penyelesaian pengembalian dana merupakan ledger penanganan exception; upaya pengembalian dana bukan PaymentAttempt pelanggan.

**Tests dan coverage:**
- `payment_exception_behavior.sql` menguji fakta bukti yang tidak dapat diubah dan transisi status upaya pencairan; pengujian unit `PaymentExceptionsService` menguji operasi exception pencairan. `participant_payment_allocation_behavior.sql` memeriksa katalog/penjagaan alokasi dan kebijakan numerik. Belum ada pengujian pembuatan Snap, verifikasi tanda tangan/merchant/order/nominal webhook, idempotensi/urutan event penyedia, percobaan ulang/kedaluwarsa PaymentAttempt, rekonsiliasi Get Status, atau pembuatan PaymentTransaction dari callback.
- Migration `PaymentException` menyatakan bukti tidak boleh dibuat dari klaim browser atau tanda tangan yang tidak valid, tetapi belum ada runtime penerimaan tepercaya yang memenuhi prasyarat tersebut. Jangan menganggap keberadaan tabel/kunci event unik sebagai bukti bahwa webhook sudah dibangun.

**Readiness dan urutan implementasi:**
- Payment/Midtrans dinilai BELUM SIAP — runtime inti belum tersedia; subsistem exception baru tersedia sebagian. PaymentExceptionsModule bukan bukti bahwa pemrosesan pembayaran telah selesai.
- Migration tambahan PaymentAttempt harus menjadi sumber kebenaran untuk setiap upaya Snap dan direferensikan oleh PaymentTransaction serta PaymentException. Migration harus mempertahankan PaymentInstruction historis dan perluasan pembayaran manual; jangan mengubah instruksi warisan menjadi attempt. Tetapkan keunikan `provider_order_reference`, urutan attempt, status akhir/UNKNOWN, masa berlaku penyedia, pengelolaan kredensial, dan field identitas yang hanya dapat ditambahkan.
- Alur penerapan PaymentException perlu ditetapkan/diimplementasikan sesuai kontrak: hanya bukti tepercaya yang cocok yang dapat diterapkan secara atomik ke PaymentTransaction, total bukti harus tepat sama dengan transaksi, batas maksimum tidak boleh terlampaui, serta idempotensi/audit harus dijaga. Pencairan pengembalian dana tetap menjadi penanganan exception yang terpisah.
- Urutan runtime: selesaikan transaksi Booking yang membuat BookingPriceSnapshot + PaymentObligation dan mengikat CapacityAllocation; setelah itu bangun PaymentAttempt + adapter Midtrans Snap/webhook/Get Status, pencatatan PaymentTransaction, penerimaan/penerapan exception, pengujian sandbox penyedia, dan alur pembayaran browser. Webhook V1 tetap sinkron, terbatas, dan atomik; jangan menambah worker khusus hanya untuk callback atau kedaluwarsa.
### Audit mendalam Refund, Pencairan Dana, dan Finance — 2026-12-20

Audit kode sumber dilakukan pada main `ba8bbfdfa48b8dc2c4aa037377df3e4da4cde1d4`; PR #170 yang kemudian digabungkan hanya mengubah dokumentasi Payment/Midtrans. Pemeriksaan mencakup daftar modul API, controller/service RefundPayoutException/Finance, model Prisma, migration M1D/M3A/M3B2, pengujian perilaku SQL, perintah impor Finance, serta route dashboard/frontend dan refund publik.

**Refund policy dan participant ledger persistence:**
- M3A membuat `RefundPolicyCalculationSnapshot` yang tidak dapat diubah. Insert guard memverifikasi waktu Departure terhadap Booking, ID/versi kebijakan terhadap `BookingRefundPolicySnapshot` yang diterima, paid_share_amount terhadap alokasi bersih `PaymentTransactionParticipantAllocation` peserta (termasuk penyesuaian), days_before_departure berdasarkan tanggal kalender lokal policy_timezone, serta eligible_amount = ROUND(paid_share × percentage / 100, 2). Snapshot memiliki composite ownership FK ke Booking/participant/Departure dan tidak dapat diperbarui/dihapus.
- Refund baru wajib mengacu pada BookingParticipant dan snapshot kebijakan yang tidak dapat diubah; baris Refund historis tetap dipertahankan. Penjagaan reservasi sumber tertunda mewajibkan snapshot eligible yang positif sama persis dengan requested_amount, sumber PaymentTransaction dari peserta yang sama, total baris sumber tepat sama dengan requested_amount, serta reservasi aktif tidak melebihi alokasi bersih peserta. `RefundPaymentTransactionSource` tidak dapat diubah.
- Ini merupakan integritas basis data, bukan kalkulator atau alur runtime Refund. Tidak ada RefundController/RefundService pada daftar API; belum ada endpoint untuk membuat Refund, mengambil hasil perhitungan, menyetujui/menolak, atau mengubah status REQUESTED → PROCESSING → PAID.
- CHECK basis data `refunds_approved_amount_ck` saat ini hanya mengizinkan approved_amount NULL atau 0..requested_amount. Belum ada penjagaan basis data yang mewajibkan APPROVED sama persis dengan requested_amount. Ini belum memenuhi keputusan bahwa Admin hanya boleh menyetujui nominal hasil perhitungan atau menolak; migration/runtime perlu menegakkan kesamaan tersebut setelah pemeriksaan data historis secara fail-closed.

**Payout dan exception boundary:**
- M1D membuat partial UNIQUE agar hanya ada satu `RefundPayout` sukses per Refund. Penyimpanan `RefundPayoutAttempt` membedakan PENDING/UNKNOWN/SUCCEEDED/FAILED; M3B2 menambahkan EXTERNAL_DUPLICATE, satu attempt aktif per Refund, identitas yang tidak dapat diubah, penjagaan status awal PENDING, penjagaan transisi status akhir, dan larangan penghapusan.
- `RefundPayoutExceptionController/Service` bukan pemroses pencairan normal. Exception hanya dapat dibuat untuk Refund yang sudah PAID dan memiliki tepat satu RefundPayout kanonis yang valid, terkait attempt pencairan UNKNOWN tanpa payout_id, serta transfer eksternal yang terjadi setelah pencairan kanonis. Bukti harus berstatus CLEAN/RESTRICTED dan telah di-claim; Admin memutuskan VERIFIED/REJECTED. VERIFIED menandai attempt sebagai EXTERNAL_DUPLICATE, bukan membuat RefundPayout kedua.
- Belum ada API/service RefundPayoutAttempt normal untuk membuat attempt, memulai transfer, menandai unknown/fail/success, atau membuat RefundPayout kanonis setelah pencairan oleh penyedia/manual selesai. Belum ada API siklus hidup Refund yang menghubungkan Refund yang disetujui ke pencairan normal.

**Finance runtime dan UI:**
- API sumber yang tersedia: FinanceAdjustment hanya memiliki POST (anotasi pelaporan, bukan kas/jurnal); ExpenseVoid hanya POST; FinanceReconciliation memiliki GET/POST/reverse untuk rekonsiliasi sumber bertipe; perintah `finance:reconciliation:import` mengimpor kumpulan statement terstruktur. PaymentException dan RefundPayoutException mengelola bukti/transaksi pengecualian, bukan ringkasan Finance.
- Tidak ditemukan controller ringkasan/laporan/ekspor Finance, worker pembuat laporan, atau model Prisma `FinanceReportExportJob`. Dashboard `finance` dalam mode API hanya menampilkan keadaan kosong tanpa contoh total; halaman publik `/refund` merupakan konten CMS POLICY, bukan formulir permintaan Refund atau portal pencairan pelanggan.
- Rekonsiliasi Finance merupakan snapshot/pencocokan terhadap fakta sumber dan tidak mengubah PaymentTransaction/Refund/Payout. FinanceAdjustment bukan transaksi atau fakta kas. Sesuai cakupan V1, tidak ada mesin pajak/PPN, laba bersih, atau pelaporan pajak; Owner menangani pajak di luar sistem.

**Tests dan readiness:**
- `participant_payment_allocation_behavior.sql` memeriksa M3A guard definitions, deferred triggers, refund formula rounding, dan calendar-day calculation; `refund_payout_exception_behavior.sql` menguji duplicate payout exception/payout attempt guard. FinanceAdjustment, FinanceReconciliationImport, dan ExpenseVoid memiliki test source. Tidak ditemukan Refund HTTP/service tests, normal payout API integration, Finance report/export tests, atau browser Finance E2E.
- Refund/Payout dinilai PENYIMPANAN + SUBSISTEM EXCEPTION TERSEDIA SEBAGIAN; runtime refund dan pencairan normal belum tersedia. Finance dinilai SEBAGIAN: fitur dasar rekonsiliasi/impor/penyesuaian/pembatalan tersedia, tetapi UI/API ringkasan/laporan/ekspor belum tersedia.
- Urutan implementasi: setelah fakta Booking + Payment stabil, bangun satu Refund application service yang menghitung snapshot kebijakan/paid-share dari ledger peserta yang tidak dapat diubah, menerima keputusan Admin untuk menyetujui tepat nominal hasil perhitungan atau menolak, membuat reservasi sumber secara atomik, lalu menjalankan attempt pencairan normal/pencairan kanonis dengan idempotensi, bukti, dan penanganan exception. Laporan/ekspor Finance mengikuti fakta sumber yang telah stabil; jangan menambah mesin akuntansi/pajak di luar V1.
### Audit mendalam Operations, Notifikasi, Pemantauan, dan Pemulihan — 2026-12-20

Audit dilakukan pada main `ba8bbfdfa48b8dc2c4aa037377df3e4da4cde1d4`; PR #171 yang kemudian merged hanya mengubah tracker Refund/Payout/Finance. Source yang diperiksa: CrewProfile/CrewRoster controllers/services/tests, M2E migration, IdentityEmailDeliveryWorker/envelope, media workers, HealthController, backup-runtime, docker-compose, dan API mode dashboard.

**Operations/Crew:**
- CrewProfile dan CrewRoster merupakan runtime API nyata, bukan sekadar skema. CrewProfile mendukung daftar/buat/perbarui/nonaktifkan; CrewRoster mendukung daftar/buat/perbarui/hapus per Departure. Mutasi menggunakan SessionAuth, permission, CSRF, idempotensi, pengendalian versi optimistis, dan AuditEvent.
- Kontak pribadi dibaca melalui endpoint khusus dengan `crew.pii.read`, alasan akses yang jelas, keterkaitan roster aktif ke Departure, audit event, dan `Cache-Control: no-store`. Penonaktifan CrewProfile ditolak selama masih memiliki entri roster aktif.
- Migration M2E menyatakan ketersediaan/konfirmasi kru tetap dilakukan di luar sistem dan tidak ada serah terima TripExecution. Daftar API tidak memiliki controller/service TripExecution, manifest, checklist, atau DepartureHistory. Dashboard Admin Team dalam mode API masih berupa pratinjau. Ini tidak berarti pencatatan kehadiran/check-in harus ditambahkan; fitur tersebut tetap di luar V1.
- Test source meliputi CrewProfile/CrewRoster unit tests, private-contact scope tests, controller tests, dan PostgreSQL concurrency integration test yang conditional pada DATABASE_URL untuk race deactivation-vs-roster-create. Tidak ada bukti browser Admin Crew UI/UAT.

**Notification/Outbox dan worker scope:**
- IdentityEmailDeliveryWorker merupakan konsumen khusus untuk `IDENTITY_INVITATION_EMAIL` dan `IDENTITY_PASSWORD_RESET_EMAIL`, bukan konsumen notifikasi generik. Payload menggunakan envelope AES-256-GCM; worker memvalidasi ulang token aktif sebelum pengiriman, mengambil kumpulan maksimal 10 pesan dengan lease 45 detik, menggunakan endpoint HTTPS yang tidak bergantung pada penyedia tertentu, batas waktu 10 detik, idempotency key per pesan, serta percobaan ulang eksponensial terbatas hingga 8 kali sebelum DEAD_LETTER.
- Pemindaian media, pembuatan varian, pembersihan, dan pembatalan cache merupakan worker khusus per domain/jenis event. Penyajian publik lokal menggunakan no-store sehingga worker pembatalan cache memang dinonaktifkan pada mode tersebut. Ini sesuai prinsip bahwa worker hanya dibuat untuk kebutuhan yang terbukti; tidak ada Outbox worker generik lintas Booking/Payment/Finance.
- Belum ada alur notifikasi pelanggan Booking/Payment/Refund karena runtime domain tersebut belum tersedia. Envelope Identity memiliki pengujian; pengujian khusus perilaku pengiriman/percobaan ulang worker belum ditemukan. Pengujian worker media dan integrasi runtime tersedia.

**Observability dan Recovery:**
- Health endpoint menyediakan pemeriksaan liveness proses saja dan readiness yang menjalankan `SELECT 1` ke PostgreSQL; ini bukan rangkaian metrik/peringatan/pemantauan. Tidak ditemukan metrics exporter, ambang peringatan, penanggung jawab on-call, atau bukti pemantauan produksi.
- CLI cadangan `backup-runtime create` menjalankan pg_dump + arsip tar media, mengenkripsi kedua artefak dengan AES-256-GCM, membuat manifest HMAC/checksum, menggunakan direktori akar cadangan/media terpisah, izin akses terbatas, dan konfirmasi pemeliharaan. Perintah `verify` mendekripsi dan memverifikasi checksum, menjalankan `pg_restore --list` dan `tar -tzf`; perintah tersebut tidak memulihkan ke basis data/penyimpanan tujuan. Belum ditemukan perintah pemulihan, simulasi pemulihan, atau runtime pemindahan cadangan ke lokasi terpisah.
- docker-compose yang tersedia hanya menjalankan PostgreSQL lokal. Tidak ada bukti konfigurasi VPS/produksi, otomatisasi penyiapan per klien, salinan cadangan di lokasi terpisah, simulasi pemulihan, atau pemulihan kunci. Jangan menjadikan PITR sebagai penghambat V1 tanpa kebutuhan pemulihan yang disetujui; target yang disepakati tetap cadangan PostgreSQL+media sederhana, salinan di lokasi terpisah, verifikasi, dan pemulihan terkendali.

**Kesimpulan:**
- Operations/Crew TERSEDIA SEBAGIAN: backend CrewProfile/CrewRoster aman dan memiliki bukti pengujian konkurensi; TripExecution dan UI Admin belum tersedia. Jangan membangun ulang roster atau mengaktifkan CrewAssignment/attendance.
- Notifications/Quality TERSEDIA SEBAGIAN: email Identity dan worker media bersifat khusus domain dengan pemrosesan terbatas; tidak ada alasan membuat konsumen Outbox generik. Penerimaan operasional observability belum tersedia.
- Deployment/Recovery BELUM SIAP: kode sumber pembuatan/verifikasi cadangan tersedia, tetapi salinan di lokasi terpisah, bukti pemulihan terkendali, staging/pemeriksaan awal per klien, pemulihan kunci, dan gerbang rilis belum terbukti.

### Schema readiness audit — 2026-12-20 (main 0caec8f)

**Verifikasi baseline**
- GitHub `main`: `0caec8f9bf9d4a06858d8e09ec7c6ab0ae0cec55`.
- Post-merge CI run `50607285132`: SUCCESS on the exact baseline SHA.
- Prisma schema: `packages/database/prisma/schema.prisma`; 42 direktori migrasi in `packages/database/prisma/migrations`.
- Cakupan pemeriksaan: model skema, skema awal, constraint integritas, migration checkout publik, integritas payment plan M1B, riwayat kapasitas M1C, alokasi pembayaran peserta M3A, migration permission Catalog, assertion katalog skema, perilaku integritas skema, DatabaseSchema, dan tracker ini.
- Audit hanya berdasarkan kode sumber. Tidak ada basis data klien yang sudah berisi data atau basis data produksi/staging yang diakses; tidak ada migration yang dijalankan.

**Temuan terverifikasi**
- BookingPriceSnapshot header is protected by `booking_price_snapshots_append_only`; snapshot lines are protected by M3A `booking_price_snapshot_lines_immutable` plus ownership/allocation-scope guards. This corrects any earlier statement that append-only enforcement was not present. Atomic Booking creation remains unimplemented.
- PaymentObligation bersifat unik per Booking dan M1B mewajibkan DP tepat 50% atau FULL tanpa nominal uang muka untuk pilihan FULL. PaymentAttempt belum tersedia. PaymentTransaction bersifat append-only dan unik per obligation/tahap; catatan ini merupakan fakta dana yang diakui, bukan mesin status percobaan penyedia. PaymentInstruction/Submission/Verification tetap merupakan penyimpanan pembayaran manual warisan dan bukan alur Midtrans NUN V1.
- Checkout Private Trip katalog masih terhambat oleh CHECK source-exclusive warisan pada Booking, target Private Trip yang hanya menerima Offer pada PublicCheckoutContext, referensi paket Departure yang masih nullable untuk trip khusus warisan, dan UNIQUE PricePackage `(travel_product_id, code)`.
- PricePackage sudah menyimpan jumlah minimum/maksimum peserta dan nominal dasar, tetapi belum dapat mewakili beberapa tier untuk satu kode paket A/B/C. Representasi relasional antara identitas paket yang tetap dan catatan tier harus ditetapkan sebelum migration.
- PackageMeetingPointPrice.amount masih nullable. Nilai NULL historis harus diklasifikasikan melalui pemeriksaan hanya-baca dan memiliki bukti pengisian balik yang jelas sebelum diubah menjadi NOT NULL.
- UNIQUE DepartureMeetingPoint `(departure_id, meeting_point_id)` bertentangan dengan ketersediaan berdasarkan paket. `price_adjustment` tetap merupakan field warisan dan tidak boleh digunakan dalam perhitungan penawaran V1; periksa nilai non-zero sebelum pembersihan apa pun.
- ProductAddOn saat ini hanya menyatakan pemetaan tingkat produk; kelayakan berdasarkan paket/Departure yang telah disetujui masih memerlukan representasi skema bertipe.
- CapacityAllocation mempertahankan riwayat alokasi yang dilepas dan membatasi satu alokasi ACTIVE per Booking; konsistensi penghitung/alokasi tetap menjadi invariant transaksi yang harus diimplementasikan dan diuji.

**Pekerjaan migration berikutnya, sesuai urutan ketergantungan**
1. Pemeriksaan awal hanya-baca atas data yang sudah terisi dan inventaris seluruh baris/constraint yang terdampak.
2. Skema Pricing: model paket/tier, penetapan nominal Meeting Point, pemetaan Departure/Meeting Point berdasarkan paket, serta kelayakan Add-on berdasarkan paket/Departure.
3. Checkout Private Trip katalog: constraint sumber Booking, kewajiban Departure/paket untuk trip katalog baru, target bertipe dan completion guard PublicCheckoutContext; pertahankan data Offer warisan.
4. Penyimpanan Payment: PaymentAttempt, identitas komersial PaymentObligation yang tidak dapat diubah, keterkaitan PaymentTransaction yang terverifikasi, idempotensi, dan keunikan referensi penyedia.
5. Simulasi migration, assertion skema, pengujian perilaku/konkurensi PostgreSQL, kemudian pekerjaan runtime.

**Status**
- Alur Kerja 02 tetap SIAP DENGAN SYARAT; audit tingkat skema sudah dicatat, tetapi pemeriksaan awal data terisi/simulasi belum selesai.
- Alur Kerja 05 tetap TERSEDIA SEBAGIAN; API sumber Catalog sudah tersedia, tetapi siklus hidup TravelProduct dan runtime Pricing belum selesai.
- Alur Kerja 06–07 tetap BELUM SIAP untuk runtime.
- Alur Kerja 08–09 tetap BELUM SIAP untuk runtime Booking/Payment.
- Audit ini tidak mengubah runtime, skema Prisma, migration, atau keputusan bisnis V1. Urutan migration dan gerbang keselamatan secara rinci dicatat pada DatabaseSchema.md §15.

### Pemeriksaan awal data skema hanya-baca — disiapkan, belum dijalankan

- Menambahkan `packages/database/prisma/preflight/catalog_booking_payment_schema_readiness.sql` pada PR #176.
- SQL dijalankan di dalam `BEGIN TRANSACTION READ ONLY` dan menginventarisasi baris terdampak untuk Catalog/Pricing, Meeting Point, Add-on, checkout Private Trip warisan, snapshot Booking, PaymentObligation, PaymentTransaction, dan BookingAddOn.
- Tidak ada basis data klien berisi data yang dihubungkan atau diperiksa. Tidak ada hasil keluaran atau klaim bahwa jumlah baris adalah nol.
- Gerbang berikutnya: jalankan skrip pada salinan basis data berisi data yang representatif dengan kredensial hanya-baca, klasifikasikan setiap baris non-zero, lalu siapkan SQL pengisian balik/migration. Jangan pernah menebak nominal harga historis atau mengubah NULL menjadi nol.


## Branch perbaikan — 2026-12-20

- Branch: `remediation/audit-findings-2026-12-20`, created from `main` at `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`.
- PR: draft #177; do not merge until the complete audit register, dependency work, review, and gerbang riliss are resolved.
- Interpretasi tracker: temuan pada audit baseline/main dan deep-audit sections di atas adalah snapshot historis pada SHA yang disebut di masing-masing bagian, bukan pernyataan kondisi branch remediation saat ini. Untuk status sesudah perbaikan, gunakan daftar `Completed source changes` dan `Validation` pada bagian ini; Private Trip katalog V1 sekarang memakai direct checkout berbasis Departure + PricePackage + PricePackageTier, sedangkan Request/Offer tetap warisan/ditunda.
- Perubahan kode sumber yang telah diselesaikan:
  - Bukti exception pencairan Refund hanya menerima JPEG/PNG pada DTO, service, penyimpanan lokal, dan ClamAV. Pengujian penolakan PDF ditambahkan.
  - Pembacaan daftar/rincian Payment Exception mencatat audit event dalam transaksi yang sama; controller meneruskan konteks aktor/permintaan yang telah terautentikasi. Pengujian service ditambahkan.
  - Upaya pengembalian dana Payment Exception memiliki route upload-intent dan penyelesaian bukti terbatas yang terikat pada attempt. MediaRuntime memverifikasi keterikatan attempt secara tepat dan mengirim bukti melalui jalur penyimpanan/pemindaian privat yang sudah ada. Respons kapabilitas menggunakan `no-store`.
  - Bukti yang sudah selesai diunggah tetap dapat diproses setelah kapabilitas unggah kedaluwarsa; masa berlaku hanya membatasi jendela unggah, bukan bukti yang sudah diunggah dan dikaitkan.
  - Publikasi/pembatalan publikasi halaman CMS dan publikasi snapshot FAQ menggunakan MFA step-up; StepUpGuard backend tetap ditegakkan.
  - Migrasi `20261220120000_catalog_tier_checkout_eligibility` menambahkan PricePackageTier, ProductAddOnEligibility yang eksplisit, NOT NULL Meeting Point fees, package-specific DepartureMeetingPoint uniqueness, Booking tier binding, and konteks checkout langsung Private Trip. The migration preserves PricePackage A/B/C identity, backfills one tier from existing package summaries, rejects overlapping tiers, retains at least one tier, and does not infer Add-on eligibility from old product-level mappings.
  - Menambahkan pengujian perilaku basis data untuk tier yang tumpang tindih/perlindungan tier terakhir, ringkasan paket hasil turunan, kepemilikan Add-on pada produk yang sama, dan target konteks katalog Private Trip.
  - Menambahkan `CatalogPricingService` dan route Admin untuk membuat/memperbarui/menampilkan PricePackage, CRUD tier peserta, membuat/memperbarui/menampilkan data induk MeetingPoint, mengganti biaya MeetingPoint per paket, membuat/memperbarui/menampilkan data induk AddOn, mengganti pemetaan ProductAddOn, serta menampilkan/mengganti ProductAddOnEligibility secara eksplisit.
  - Mutasi harga Catalog menggunakan nominal uang dalam string desimal, idempotensi untuk pembuatan data, expectedUpdatedAt untuk catatan yang dapat diubah, validasi kelayakan pada produk yang sama, penonaktifan lunak/penggantian penuh, serta audit event dalam transaksi yang sama. API V1 tidak menyediakan atau menggunakan `ProductAddOn.price_override` warisan; pemetaan baru mengaturnya ke NULL dan pembaruan mempertahankan nilai historis.
  - README dan dokumen induk bisnis/domain/basis data/API/frontend/pengujian diselaraskan dengan monorepo, navigasi yang disetujui, harga bertingkat, kelayakan Add-on eksplisit, dan checkout Private Trip berbasis katalog.
- Validation: CI #50639026106 SUCCESS on schema implementation head `66492134192f01054f0ffddef3b475ff2122af24`; CI #50639793771 SUCCESS on documentation-aligned head `8d28f63910fb74ec7c2d249fc64b622edb290126`; CI #50642850815 SUCCESS on Catalog Pricing API runtime head `fc48592a63690831b3287d4ecdfe4b0f7c7df78c`. These runs passed Rush lint, dependency graph, Prisma validation/generation, PostgreSQL 18.7 migrations/schema assertions/behavior tests, typecheck, and all Rush tests. CI uses an ephemeral database; it is not a populated client DB preflight. CI #50643295113 also passed on documentation/progress head `e6bdbffc202b570cc78aef90fded77babbd03c85`, including the Catalog pricing administration acceptance scenarios.
- Tidak ada basis data klien berisi data, lingkungan staging/produksi, akun penyedia aktif, UAT melalui browser, atau simulasi pemulihan produksi yang diakses maupun diklaim.
- Temuan audit yang tersisa masih terbuka dan harus ditangani sesuai urutan ketergantungan; bagian ini merupakan catatan progres, bukan pernyataan bahwa seluruh temuan audit telah diselesaikan.


### Keputusan Owner — Catalog/Pricing role grants dan publikasi media — 2026-12-21

**APPROVED:** OWNER dan ADMIN harus dapat menyelesaikan pekerjaan operasional katalog V1 tanpa approval Owner tambahan. Kedua role memperoleh permission exact yang sama untuk TravelProduct (read/create/update/publish), Catalog Product Media (read/upload/manage), Destination, Experience Category, Itinerary, Pricing Package/tier, Meeting Point, dan Add-on/eligibility (read/manage). ADMIN dapat mengunggah media Catalog dan mempromosikan media PRIVATE→PUBLIC secara langsung setelah memenuhi validasi keamanan/publikasi. Promosi tetap membutuhkan fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, asset CATALOG_CONTENT + CLEAN + owner association, delivery-latch handling, AuditEvent, dan Outbox atomik. CMS media tetap terpisah: `cms.media.manage` dan SiteConfiguration tetap OWNER-only sesuai baseline yang sudah disetujui.

**Dokumentasi:** D8 SecuritySpecification dan D10 TestingAndRelease diperbarui agar role parity dan acceptance/negative tests eksplisit. Ini keputusan role grant Catalog/Pricing, bukan pemberian akses Admin ke CMS SiteConfiguration, CMS media management, Booking, Payment, Finance, atau PII.

**Implemented source changes:** migration additive `20261221100000_catalog_product_pricing_role_permissions` membuat permission Product/Product Media/Itinerary/Pricing dan memberikan grant yang sama kepada system role OWNER dan ADMIN; grant Destination/ExperienceCategory yang sudah ada dipertahankan. PostgreSQL behavior test `catalog_source_role_permissions_behavior.sql` kini memverifikasi seluruh grant Catalog/Pricing untuk kedua role, batas CMS SiteConfiguration/CMS media management tetap Owner-only, dan tidak ada implikasi grant Booking/Payment/Refund. CI pada exact branch head masih berjalan; belum ada klaim hasil validasi untuk batch ini.

**Decision closed — TravelProduct publication boundary (2026-12-21):** Owner approved that public product content and commercial presentation are immutable per published TravelProductRevision. PricePackage/tier, PackageInclusion, Meeting Point fee, AddOn amount/unit/eligibility, and itinerary source changes become public only after a new product revision is published. Public catalog and checkout use the same published snapshot; live Departure/capacity/booking-window availability remains operational state and is revalidated separately. D5 now defines the `TRAVEL_PRODUCT` schemaVersion 1/templateVersion 1 draft and published projection contract, including SEO title/description/canonicalPath fallback and source-owned relation projection. D1/D3/D4/D7/D10 are aligned.

**Implemented source changes — snapshot validation and public projection:** `travel-product-snapshot.registry.ts` validates the fixed V1 editorial envelope (including facilities, requirements, safety notices), SEO allowlist, markup/unknown-field rejection, and published package/tier identity, currency, and decimal values. `TravelProductPublicController` exposes GET `/public/travel-products` and GET `/public/travel-products/{slug}`. Both read only the product's `published_revision_id` joined to a PUBLISHED revision and require product status PUBLISHED; no mutable PricePackage/Pricing/Itinerary source join is used for public content or price. List starting price is compared with exact decimal arithmetic from snapshot tier strings. Detail media is loaded only from the same revision's media association and resolved through the existing Catalog public-delivery gate; revoked/unavailable individual assets are omitted, while infrastructure failures propagate. Tests cover public revision isolation, media pinning/fail-closed behavior, invalid filters, and high-value decimal comparison. D5 APIContracts and D10 acceptance criteria now describe this read path.

**Validation status:** CI #50659318775 SUCCESS on earlier SHA `690de68de45b9be0ba92ddb4f60925c7e6afb253` validated the registry/docs before the public read implementation. Newer public projection and test commits require a fresh CI run; do not treat that earlier success as validation of current HEAD.

**Follow-up hardening — 2026-12-21:** published package snapshot validation now checks the complete D5 V1 child structure rather than only asserting that inclusions, Meeting Points, Add-ons, and itineraries are arrays. It validates their allowlisted fields, UUID identities, plain text/length limits, decimal-string amounts, package currency consistency, quantity bounds, eligible Departure IDs, itinerary day sequence, and non-overlapping participant tiers. Added tests for malformed nested values, currency mismatch, invalid money, itinerary day mismatch, and tier overlap. Public list pagination now runs a separate count query so a page beyond the last result still reports the true total. Added tests for empty-page totals and propagation of media delivery infrastructure failures. These commits are on the remediation branch; the latest CI pada head persis run is queued and no success is claimed yet.

**Remaining implementation:** TravelProduct Admin create/list/detail/draf/pratinjau/publikasi/pembatalan publikasi; pembangun snapshot transaksional from product-owned Catalog/Pricing/Itinerary source rows; revision media association management and publish-time validation/pinning; checkout binding to published revision; PostgreSQL lifecycle and HTTP authorization/idempotency/audit tests. Public read endpoints are implemented but Catalog lifecycle is not ready until these remaining gates and CI pass.


## 8. Rekonsiliasi temuan audit asli terhadap remediation — 2026-12-21

Bagian ini menjadi register status temuan dari dokumen audit/final audit pass yang dikirim Owner. ID dan substansi temuan dipertahankan; status hanya berubah bila ada perubahan source/test pada branch remediation yang dapat ditunjuk. Temuan baseline adalah snapshot historis pada main SHA b4b26ac023c11c96de0d6565685a3d6bc07a19b8; status berikut direkonsiliasi terhadap PR draft #177 pada exact head 0711e0370f33cb0ecd9fef65c5f97b4e2b65a9bd.

**Arti status:** FIXED = source/schema dan test relevan tersedia; PARTIAL = sebagian lapisan tersedia tetapi use case/acceptance belum lengkap; OPEN = belum ada implementasi yang menutup temuan; DEFERRED/LEGACY = secara eksplisit bukan workflow V1 atau menunggu keputusan/data disposition. FIXED tidak berarti deployed atau lolos populated-client migration, UAT melalui browser, atau production acceptance.

### 8.1 Penghambat V1 — B01 sampai B10

| ID | Status saat ini | Rekonsiliasi dan bukti |
|---|---|---|
| B01 — Booking runtime dari checkout publik | OPEN | Belum ada Booking/Checkout/Participant controller-service runtime atau transaksi checkout end-to-end. Snapshot, PaymentObligation, allocation, dan access-grant persistence/primitive bukan pengganti proses Booking. |
| B02 — Catalog lifecycle lengkap | PARTIAL | Pricing master APIs dan published TravelProduct public read/projection tersedia. TravelProduct create/draft/revision/preview/publish/unpublish, snapshot builder, revision-media management, runtime Departure, dan integrasi Admin belum lengkap. |
| B03 — Validasi pilihan dan kalkulasi harga | PARTIAL | Package/tier, MeetingPoint fee, AddOn dan eligibility source APIs tersedia. Quote calculator yang memvalidasi kombinasi checkout dan menghitung total akhir belum tersedia. |
| B04 — Private Trip katalog, bukan Offer | PARTIAL | Schema direct catalog checkout, PricePackageTier, Booking tier binding, dan checkout context ditambahkan. Booking/Capacity runtime belum ada; Request/Offer tetap warisan/ditunda. |
| B05 — Checkout atomik + kapasitas | OPEN | Belum ada transaksi yang membuat Booking, participant, immutable snapshot, PaymentObligation, CapacityAllocation, history, audit dan outbox secara atomik. |
| B06 — PaymentAttempt/Midtrans/webhook | OPEN | PaymentAttempt persistence, Snap adapter, trusted webhook, signature/status/amount verification, Get Status, dan normal reconciliation belum tersedia. PaymentTransaction tetap ledger fact, bukan attempt state machine. |
| B07 — Refund normal | OPEN | Refund calculation/application/approval/rejection dan alur pencairan normal belum tersedia. Refund/payout exception subsystem bukan pengganti lifecycle normal. |
| B08 — Published SiteConfiguration pada website publik | PARTIAL | Backend published SiteConfiguration tersedia, tetapi Header/Footer/CTA/logo/contact/social/SEO frontend belum sepenuhnya membaca konfigurasi Owner. |
| B09 — Admin step-up MFA UI | PARTIAL | CMS page publish/unpublish dan FAQ snapshot publication kini menggunakan step-up; backend guard tetap aktif. Pengelolaan/enrollment MFA Admin dan seluruh operasi sensitif belum memiliki pengujian penerimaan melalui browser lengkap. |
| B10 — Privacy access/export dan erasure review | OPEN | Controller/service runtime untuk permintaan access/export dan erasure review belum tersedia. |

### 8.2 Defect dan schema mismatch — D01 sampai D10

| ID | Status saat ini | Rekonsiliasi dan bukti |
|---|---|---|
| D01 — Private Trip checkout masih Offer-centric | FIXED — schema/context | Migrasi 20261220120000_catalog_tier_checkout_eligibility menambahkan direct catalog Private Trip checkout context dan Booking tier binding. Booking runtime end-to-end tetap tercakup B04/B01 dan masih PARTIAL/OPEN. |
| D02 — Package A/B/C tidak dapat memiliki beberapa tier | FIXED — schema | PricePackageTier memisahkan tier peserta dari identitas Package; migration mempertahankan identitas A/B/C, backfill tier awal, menolak overlap dan menjaga minimal satu tier. |
| D03 — MeetingPoint fee nullable | FIXED — schema/API | Fee MeetingPoint dibuat eksplisit NOT NULL; nominal nol dinyatakan eksplisit, bukan NULL. Admin API mendukung pengelolaan fee per package. |
| D04 — Departure–MeetingPoint tidak package-specific | FIXED — schema | Migrasi mengganti batas uniqueness agar mapping dapat dibedakan per package. Departure operational runtime tetap belum tersedia. |
| D05 — AddOn eligibility hanya product-level | FIXED — schema/API | ProductAddOnEligibility menyediakan eligibility eksplisit untuk product/package/Departure; CatalogPricingService menyediakan read/replacement dengan validasi same-product. Tidak ada inferensi eligibility dari mapping historis. |
| D06 — PaymentAttempt/provider linkage belum ada | OPEN | Belum ada PaymentAttempt model/migration atau lifecycle provider/attempt yang disetujui. |
| D07 — Approved refund amount belum dipaksa sama dengan eligible amount | OPEN — belum ada evidence perbaikan | Belum ada perubahan remediation yang membuktikan constraint dan runtime Admin approval telah selaras dengan aturan approve exact calculated amount atau reject. Periksa DDL + service sebelum menandai selesai. |
| D08 — PDF diterima padahal pipeline lokal JPEG/PNG | FIXED | Allowlist bukti refund diselaraskan menjadi JPEG/PNG pada DTO/service/storage/scanner dan ditambah test penolakan PDF. Tidak mengklaim PDF didukung. |
| D09 — Payment Exception list/detail tidak audit-read | FIXED | List/detail read menulis audit event dalam transaksi yang sama; actor/request context diteruskan controller dan service tests ditambahkan. |
| D10 — Proof upload/application route Payment Exception tidak lengkap | FIXED — route/pipeline | Attempt-bound restricted proof upload-intent dan completion routes tersedia; MediaRuntime memverifikasi binding attempt dan menggunakan private scan/storage pipeline. Bukti yang sudah dipin tetap dapat difinalisasi setelah capability upload kedaluwarsa. |

### 8.3 Temuan database final pass — DB-01 sampai DB-07

| ID | Status saat ini | Rekonsiliasi dan batas |
|---|---|---|
| DB-01 — Tier peserta untuk Package | FIXED — schema | Ditangani oleh PricePackageTier dan behavior tests. |
| DB-02 — Relasi Departure–Package–MeetingPoint | PARTIAL | Mapping package-specific sudah didukung schema; runtime Departure dan end-to-end eligibility validation belum tersedia. |
| DB-03 — PackageMeetingPointPrice.amount nullable | FIXED — schema/API | NOT NULL fee dan admin replacement API tersedia. Populated-client preflight/backfill tetap belum dijalankan. |
| DB-04 — AddOn product/package/Departure eligibility | FIXED — schema/API | Typed eligibility dan admin API tersedia; checkout quote enforcement belum tersedia. |
| DB-05 — Legacy price_adjustment dan package mapping | PARTIAL / HISTORICAL DATA GATE | Package-specific mapping sudah ditangani. Kolom legacy DepartureMeetingPoint.price_adjustment dipertahankan; tidak boleh dipakai dalam V1 quote. Nilai historis harus diklasifikasikan sebelum cleanup/migration lanjutan. |
| DB-06 — Private Trip katalog checkout | FIXED — schema/context | Booking tier binding dan direct catalog checkout context ditambahkan; Booking runtime belum tersedia. |
| DB-07 — PaymentTransaction belum terikat PaymentAttempt/provider | OPEN | PaymentAttempt/provider linkage belum dibangun. |

### 8.4 Backend API, CMS, Finance, Privacy dan Admin

| ID | Status saat ini | Rekonsiliasi dan bukti |
|---|---|---|
| API-01 — Booking/Pricing/Payment/Scheduling modules | PARTIAL | Catalog Pricing API tersedia di CatalogModule; Booking, normal Payment dan Scheduling runtime belum tersedia. |
| API-02 — Catalog API dan TravelProduct lifecycle | PARTIAL | Pricing APIs dan public TravelProduct projection tersedia; TravelProduct Admin lifecycle, snapshot builder dan Departure API belum tersedia. |
| API-03 — Public access grant terintegrasi dengan checkout | OPEN | Primitive grant tersedia, tetapi belum dipanggil dari Booking checkout dan belum ada endpoint alur publik Booking. |
| API-04 — Atomic Booking orchestration | OPEN | Belum ada service transaksi lintas Booking/participant/snapshot/obligation/capacity/history/audit/outbox. |
| API-05 — PaymentAttempt + Midtrans | OPEN | Belum ada persistence dan normal provider runtime. |
| API-06 — Refund approved amount exact eligible amount | OPEN | Belum ada bukti constraint + application service memenuhi aturan nominal exact. |
| API-07 — Refund calculation/approval/payout normal | OPEN | Belum ada normal Refund application/payout workflow. |
| CMS-01 — Published SiteConfiguration belum dipakai Header/Footer | PARTIAL | Published backend source ada; integrasi Header/Footer frontend belum selesai. |
| CMS-02 — Desktop navigation masih statis | OPEN | Integrasi konfigurasi Owner ke Header belum dibuktikan selesai. |
| CMS-03 — Mobile masih hamburger/berbagi menu desktop | OPEN | Keputusan mobile terpisah tetap harus diterapkan dan diuji pada frontend. |
| CMS-04 — CTA statis | OPEN | Header CTA belum terbukti membaca target published SiteConfiguration. |
| CMS-05 — Footer statis | OPEN | Footer belum terbukti membaca published configuration. |
| CMS-06 — Logo statis | OPEN | BRAND_LOGO published belum terintegrasi pada logo publik. |
| CMS-07 — SiteConfiguration Admin editor belum lengkap | OPEN | Editor Header/Footer/CTA/contact/social/SEO/logo belum lengkap. |
| CMS-08 — Homepage editor belum menyimpan draft/publish | OPEN | Alur penyimpanan dan publication homepage belum dibuktikan tersedia. |
| CMS-09 — Gallery public/Admin integration | PARTIAL | Source management tersedia; public Gallery endpoint dan UI integrasi belum lengkap. |
| CMS-10 — Template halaman editor terbatas | OPEN | Cakupan editor belum sesuai semua fixed template yang tersedia/diizinkan. |
| FIN-01 — FinanceAdjustment read/list | IMPLEMENTED — CI VERIFIED | `GET /admin/finance/adjustments` supports reference type/ID, currency, date range, pagination, permission guard, no-store response and audited reads; head PR yang tepat CI passed. |
| FIN-02 — Expense list/create/attachment workflow | PARTIAL | Expense list + active category read, idempotent create, and existing void lifecycle are implemented. Attachment workflow and pengujian penerimaan melalui browser remain open. |
| FIN-03 — Finance reconciliation/reporting | PARTIAL | Reconciliation list/create/reverse dan importer tersedia; Finance overview/report/export tetap belum tersedia. |
| FIN-04 — Finance overview/report/export/download authorization | OPEN | Belum ada report/export job/API dan download authorization runtime. |
| PRIV-01 — Privacy access/export/erasure | OPEN | Belum ada controller/service runtime. |
| ADMIN-01 — Identity Admin lifecycle UI | PARTIAL | Invite/password reset/role management/MFA settings UI belum lengkap. |
| ADMIN-02 — Domain UI Admin | PARTIAL | Catalog Pricing backend API bertambah, tetapi UI TravelProduct/Pricing/Booking/Finance/Payment/Refund/Team/Gallery/Media belum lengkap sesuai domain. |

### 8.5 Test, dokumentasi, dan release acceptance

| Area | Status saat ini | Bukti/batas |
|---|---|---|
| PostgreSQL schema behavior untuk tier, eligibility, MeetingPoint, Private Trip | SOURCE TESTS ADDED; CURRENT CI NOT GREEN | Behavior tests ditambahkan pada PR #177. CI #50661951651 berhasil menjalankan migration/schema assertions dan SQL behavior steps yang dijadwalkan sebelum Rush lint; Build dependency graph gagal, sehingga typecheck dan Rush tests dilewati. |
| Catalog Pricing service tests | SOURCE TESTS ADDED; CURRENT CI NOT GREEN | Unit/service tests dan acceptance scenarios tercatat pada PR #177; current CI pada head persis belum menyelesaikan keseluruhan pipeline. |
| Public TravelProduct snapshot/projection tests | SOURCE TESTS ADDED; CURRENT CI NOT GREEN | Tests mencakup published pointer isolation, nested snapshot validation, media pinning/fail-closed, exact decimal, invalid filters dan empty-page total; current CI pada head persis gagal sebelum typecheck/Rush tests. |
| Booking/Capacity HTTP, transaction, rollback, race/idempotency | OPEN | Runtime belum tersedia sehingga acceptance belum dapat dijalankan. |
| Payment/Midtrans provider sandbox/webhook | OPEN | Runtime/penyiapan akun penyedia belum tersedia. |
| Normal Refund/Payout acceptance | OPEN | Runtime belum tersedia. |
| CMS/Admin browser E2E dan accessibility | OPEN | Belum ada bukti pengujian penerimaan melalui browser; build/typecheck bukan pengganti E2E. |
| Privacy/Finance authorization/export acceptance | OPEN | Runtime dan test acceptance belum lengkap. |
| Populated-client DB preflight dan migration rehearsal | OPEN | Read-only preflight SQL tersedia dari PR #176, tetapi belum dijalankan pada populated clone/client DB; tidak ada data disposition atau rehearsal evidence. |
| Staging/production, penyiapan akun penyedia, backup simulasi pemulihan, monitoring/on-call | OPEN / NOT VERIFIED | Tidak ada environment evidence yang diakses atau diklaim. |

### 8.6 Pertanyaan alignment dan legacy yang tidak boleh dihapus sepihak

- ProductAddOn.price_override: V1 CatalogPricing API tidak mengekspos atau memakai field ini; mapping baru menyetelnya NULL dan update mempertahankan nilai historis. Ini bukan keputusan untuk menghapus kolom. Pertahankan sebagai pertanyaan alignment dan lakukan audit data historis sebelum perubahan schema.
- DepartureMeetingPoint.price_adjustment: dipertahankan untuk kompatibilitas historis dan tidak digunakan dalam V1 quote. Klasifikasikan nilai non-zero sebelum cleanup.
- PrivateTripRequest/PrivateTripOffer: warisan/ditunda, bukan jalur Private Trip V1.
- PaymentInstruction/PaymentSubmission/PaymentVerification: legacy manual-payment persistence, bukan flow Midtrans V1.
- Tidak termasuk V1: ERP/general ledger/tax engine, kalkulasi transport/jarak/kendaraan/cost basis, custom-destination Private Trip quotation, attendance/check-in, public participant portal, foto/scan KTP, customer payment-proof upload, crew self-service/assignment engine, generic Restricted Evidence workflow, generic cross-domain worker, dan infrastruktur tambahan tanpa kebutuhan terukur.

### 8.7 Current branch verification snapshot

- PR #177 masih OPEN dan DRAFT; branch `remediation/audit-findings-2026-12-20`; base `main`; current head diperbarui pada §8.8.
- CI run #50666270955 pada exact current PR head `ec154f2e95327968bd1fc2f031a5fdf50bb94ef0` berstatus COMPLETED / SUCCESS. Ini memverifikasi pipeline pada snapshot tersebut, bukan penyelesaian seluruh acceptance V1.
- Eksekusi wajib mempertahankan empat alur kerja paralel: (1) fondasi operasional Catalog/Pricing/Scheduling/Departure/Itinerary/Capacity; (2) modul independen CMS/Finance/Admin-Security sesuai dependency; (3) alur transaksi Booking/Participant/Payment/Midtrans/Refund setelah kontrak fondasi siap; dan (4) Frontend sebagai alur kerja kelas satu yang menghubungkan halaman publik/Admin ke API nyata secara incremental. Jangan membatasi pekerjaan pada satu modul.
- UI/UX frontend yang sudah ada wajib dipertahankan: tata letak, komposisi, warna, tipografi, jarak, perilaku responsif, interaksi, dan aset visual. Konten statis/mock yang merupakan data bisnis harus diganti dengan data backend yang telah diterbitkan; jangan mengarang field atau menyamarkan endpoint yang belum tersedia dengan mock. Lengkapi status memuat, kosong, gagal, dan cadangan. Pisahkan navigasi mobile dari desktop sesuai keputusan Owner.
- Integrasi frontend mengikuti kontrak API aktual. Jika kontrak belum tersedia, selesaikan workflow backend yang diperlukan terlebih dahulu; jangan mengisi model editorial frontend dengan data rekaan.
- Midtrans Sandbox credential belum diperlukan untuk membangun persistence, payment-attempt lifecycle, provider adapter contract, dan webhook verification. Minta credential sandbox hanya saat tes integrasi provider sungguhan siap; jangan meminta Server Key melalui chat.
- Midtrans Sandbox credential belum diperlukan untuk membangun persistence, payment-attempt lifecycle, provider adapter contract, dan webhook verification. Minta credential sandbox hanya saat tes integrasi provider sungguhan siap; jangan meminta Server Key melalui chat.
- Tidak ada populated client DB, staging/production, live Midtrans account, UAT melalui browser, atau production simulasi pemulihan yang diakses/diklaim.
- Persentase progres audit harus dihitung dari jumlah temuan unik baseline yang FIXED dan didukung evidence, bukan jumlah checkbox alur kerja atau jumlah file. PARTIAL tidak dihitung sebagai temuan selesai.


### 8.8 Implementasi lanjutan — Finance Expense dan integrasi SiteConfiguration frontend (2026-12-21)

**Finance Expense — PARTIAL:** `GET /admin/finance/expenses/categories` menampilkan kategori aktif dengan permission `finance.expense.read`. Admin Finance UI membaca daftar Expense dan kategori aktif dari API, menyediakan form create dengan validasi input dasar, menggunakan `Idempotency-Key`, menampilkan loading/error/empty/success state, dan memuat ulang daftar setelah create. Backend create tetap menghitung/memvalidasi nominal dan kategori aktif, menulis audit dalam transaksi, serta idempotency replay. Expense void backend tetap memiliki step-up dan idempotency; UI void/attachment belum diklaim tersedia. CI #50676333583 SUCCESS pada SHA `ea7bb27bf74540313a2d3807c7e49d733e8ead39` memverifikasi Expense Create integration sebelum perubahan CMS di bawah.

**CMS public SiteConfiguration — frontend integration added, pending CI pada head persis:** Header kini membaca logo BRAND_LOGO yang dipublikasikan dari `/public/site`; Footer membaca konfigurasi terpublikasi untuk logo, navigation/policy links, alamat, WhatsApp, email, Instagram, dan TikTok. Repository API tidak lagi mengganti HTTP 404 dari published SiteConfiguration/Homepage dengan default content yang dapat menyamarkan CMS yang belum dipublikasikan; kegagalan konfigurasi ditangani sebagai unavailable/error state. Header/Footer layout existing dipertahankan. Keputusan mobile navigation terpisah masih memerlukan pengujian penerimaan melalui browser dan tidak ditandai selesai hanya dari perubahan ini.

**Exact branch verification:** PR #177 tetap OPEN/DRAFT, base `main`, branch `remediation/audit-findings-2026-12-20`. Head saat catatan ini ditulis: `740807634773cc5eccf0a05cdd9c4fb71fd12942`. CI run #50677037808 untuk exact head tersebut sedang berjalan; belum ada kesimpulan CI yang dapat diklaim. Tidak ada perubahan pada `main` atau D1–D10 canonical docs.


### 8.9 CMS SiteConfiguration Admin editor (2026-12-21)

Admin CMS kini menyediakan tab Identitas & SEO untuk mengubah nama brand Header/Footer, deskripsi/alamat Footer, CTA Header (PAGE atau URL), WhatsApp, email, Instagram, TikTok, dan SEO dasar. Penyimpanan menggunakan revision optimistis (`expectedRevisionId`) dan menghasilkan draf baru; navigasi tetap berasal dari modul Navigation, FAQ tetap berasal dari sumber FAQ, dan asosiasi logo tetap dikelola melalui Media CMS. Tombol Preview memanggil endpoint pratinjau di server dan menampilkan peringatan target halaman/logo; publish hanya aktif jika revision draf yang sama sudah dipratinjau tanpa peringatan, lalu tetap mewajibkan MFA Step-Up. Perubahan formulir setelah pratinjau membatalkan status pratinjau sehingga revision yang belum diperiksa tidak dapat diterbitkan. Deskripsi Footer wajib diisi sesuai validasi registry.

CI #50685456874 SUCCESS pada SHA `a3e45f1f303dd064e8b0f700175c10ca8cea00fa` memvalidasi editor CMS draft/preview/publish awal, termasuk lint, build API/database, build web, typecheck, dan test. CI #50685773813 SUCCESS pada SHA `dea4fdfb511d70ecfff9fa0741c45686b420e943` memvalidasi perbaikan preview invalidation dan tracker; lint, migration/schema checks, build API/database, build web, typecheck, dan test seluruh proyek lulus. PR #177 tetap OPEN/DRAFT, base `main`; tidak ada perubahan ke `main` atau canonical D1–D10.


### 8.10 Keamanan percobaan ulang Catalog Source Admin (2026-12-21)

Antarmuka Catalog Source Management kini mempertahankan idempotency key pembuatan yang sama ketika payload pembuatan yang benar-benar sama dicoba ulang setelah kegagalan pengiriman/response. Jika payload atau jenis sumber berubah, key baru dibuat; setelah pembuatan berhasil, key tertunda dihapus. Hal ini mencegah percobaan ulang pengguna membuat Destination/ExperienceCategory kedua secara tidak sengaja ketika permintaan pertama sebenarnya sudah tersimpan, tetapi responsnya hilang. Idempotensi API dan perilaku audit yang sudah ada tetap menjadi acuan. CI #50687676351 SUCCESS pada head tepat `5c89e0d6420641953c1ab699ad7ce1d79cd94f81` memvalidasi perubahan ini.

### 8.11 Pemeriksaan ulang dokumen induk dan integrasi frontend Catalog (2026-12-21)

- `main` saat itu berada pada `b4b26ac023c11c96de0d6565685a3d6bc07a19b8` (termasuk PR #176); head branch remediasi berada pada `5c89e0d6420641953c1ab699ad7ce1d79cd94f81`. PR #177 tetap OPEN/DRAFT dan dapat digabungkan. CI #50687676351 selesai SUCCESS pada head branch tersebut (49/49 langkah). Tidak ada perubahan yang ditulis ke `main`.
- Memeriksa ulang dokumen induk D1–D10 terhadap `main` saat itu dan branch remediasi. D1 ProductRequirements identik pada kedua ref. Branch remediasi memuat pembaruan yang telah ditinjau pada D2 BusinessRules, D3 DomainModel, D4 DatabaseSchema, D5 APIContracts, D7 FrontendSpecification, D8 SecuritySpecification, dan D10 TestingAndRelease; D6 SystemArchitecture serta D9 RuntimeOperations tidak memiliki perbedaan branch terhadap `main` saat itu. Perbandingan ini tidak menunjukkan perlunya memperbarui seluruh dokumen induk sekaligus.
- Pemeriksaan implementasi Catalog: `GET /public/travel-products` dan `GET /public/travel-products/:slug` publik telah terdaftar dan hanya membaca snapshot revisi yang sudah diterbitkan. Registry snapshot publik saat ini memvalidasi konten editorial produk (title, shortDescription, description, highlights, facilities, requirements, safetyNotices), referensi destination/category, serta data paket (A/B/C, tiers, inclusions, Meeting Points, Add-ons, itineraries). Adapter frontend `apps/web/src/modules/packages/api.ts` dan `apps/web/src/modules/destinations/api.ts` masih kosong; model UI yang ada mengharapkan properti destination/editorial yang lebih lengkap. Endpoint Destination publik yang dijelaskan dalam APIContracts belum tersedia pada runtime Catalog yang diperiksa.
- **Ketidaksesuaian kontrak induk — menunggu keputusan Owner:** D1 ProductRequirements §3.2 mencantumkan paket/destinasi/itinerary/inclusions/**exclusions** sebagai konten bisnis yang disediakan NUN melalui CMS/Catalog. Snapshot TravelProduct kanonis pada D5 APIContracts §4.2 dan registry runtime belum mendefinisikan field exclusions secara eksplisit (inclusions paket sudah tersedia). Pembahasan sebelumnya menegaskan tanggung jawab konten secara umum dan kebutuhan detail editorial produk yang kaya, tetapi belum ditemukan keputusan terdahulu yang menetapkan bentuk field exclusions terstruktur/kepemilikannya (tingkat produk atau paket) maupun bentuk validasi/penyimpanannya. Jangan menambahkan field, mengubah D1/D4/D5, atau mengarang konten UI sebelum Owner memutuskan. Ini merupakan pertanyaan penyelarasan, bukan klaim bahwa seluruh konten editorial belum tersedia.
- Ketergantungan implementasi berikutnya tetap mencakup siklus hidup TravelProduct Admin + snapshot builder/pengikatan media serta proyeksi Destination publik yang belum tersedia sebelum integrasi Catalog menyeluruh. Adapter frontend hanya boleh memetakan field yang benar-benar disediakan snapshot terbit dan harus mempertahankan UI/UX yang ada; jangan menggunakan mock atau mengarang fakta bisnis. Tidak ada implementasi baru atau perubahan dokumen induk pada pemeriksaan ini.

### 8.12 Persetujuan Owner atas exclusions paket dan penyelarasan dokumentasi Ruang Kerja Produk (2026-12-21)

**Keputusan Owner:** Exclusions dikelola secara terpisah untuk setiap PricePackage A/B/C, sama seperti inclusions. Owner/Admin menyediakan isi bisnis; ZiroCraft menyediakan field terstruktur, validasi, penyimpanan, API, publikasi, dan penyajian. Exclusions menjelaskan hal yang tidak termasuk dalam paket; item tersebut tidak otomatis menjadi Add-on berbayar. Owner tidak mengubah tata letak situs publik, struktur komponen, penempatan elemen, warna, tipografi, jarak, perilaku responsif, animasi, atau design system melalui CMS/Catalog Admin.

**Audit dan pembaruan dokumen induk D1–D10:** memeriksa ulang kesepuluh dokumen induk pada branch PR saat ini berdasarkan kepemilikan masing-masing. Dokumen yang diperbarui:
- D1 ProductRequirements: memperjelas bahwa konten bisnis terstruktur dikelola Owner dan membatasi kewenangan tersebut dari kepemilikan desain frontend.
- D2 BusinessRules: menetapkan bahwa konten produk/paket dimiliki Catalog/Pricing, dikelola Owner/Admin melalui field terstruktur, serta inclusions/exclusions setiap paket dikelola secara terpisah.
- D3 DomainModel: menambahkan PackageInclusion dan PackageExclusion sebagai konsep turunan milik PricePackage serta memasukkan keduanya ke dalam ketentuan revision produk terbit yang tidak dapat diubah.
- D4 DatabaseSchema: mendokumentasikan `package_exclusions` dengan FK paket, item aktif berurutan, dan proyeksi snapshot terbit. Ini hanya kontrak skema target; perubahan dokumentasi ini tidak mengklaim adanya migration atau tabel runtime.
- D5 APIContracts: menambahkan exclusions paket ke snapshot paket TravelProduct, menetapkan kontrak penggantian exclusions oleh Admin pada cakupan paket, dan mempertahankan kompatibilitas revision terbit lama yang belum memiliki properti tersebut dengan memperlakukannya sebagai daftar kosong. Implementasi endpoint runtime belum diklaim.
- D6 SystemArchitecture: memperjelas kepemilikan Pricing atas inclusions/exclusions khusus setiap paket.
- D7 FrontendSpecification: menetapkan pola Ruang Kerja Produk Catalog untuk Admin (ringkasan produk, bagian kontekstual, panel paket dinamis, penyunting item berulang yang ringkas, penampilan bertahap, draf/pratinjau/publikasi, pengurutan ulang yang aksesibel tanpa seret dan lepas, serta tanpa pembuat halaman/desain).
- D10 TestingAndRelease: menambahkan kriteria penerimaan penyimpanan/API/publikasi/snapshot warisan dan Ruang Kerja Produk, beserta peta kepemilikan keputusan.

D8 SecuritySpecification telah ditinjau dan tidak diubah: kontrak autentikasi, otorisasi cakupan sumber daya, permission, CSRF, step-up, dan audit yang sudah ada telah mengatur mutasi tersebut; mengulanginya dalam keputusan UX konten akan mengaburkan kepemilikan dokumen. D9 RuntimeOperations juga telah ditinjau dan tidak diubah: cakupan runtime saat ini tidak memiliki skema editorial Catalog atau UX Admin; kontrak data publikasi/runtime tetap dimiliki D3–D5/D6 dan kriteria penerimaan pengujian dimiliki D10.

**Kesimpulan kajian UX:** utamakan Ruang Kerja Produk dibandingkan satu formulir yang sangat panjang atau wizard linear yang wajib diikuti. Ruang kerja dapat menggunakan navigasi tingkat produk, ringkasan/status, bagian kontekstual, panel paket A/B/C aktif/nonaktif, dan penyuntingan rincian yang terarah. Item inclusions/exclusions berulang menggunakan penyunting item berurutan yang ringkas. Tab, navigasi samping, panel yang dapat dibuka/tutup, kartu ringkasan, atau panel detail merupakan pilihan penyajian; pembaruan dokumentasi ini tidak mengizinkan implementasi desain visual atau kemampuan pembuat produk baru. Referensi kajian: Sanity structured Studio/customizable editor dan model konten terstruktur Contentful; pola progressive disclosure CMS.gov; panduan formulir Carbon/Pega. Referensi tersebut hanya menjadi acuan UX, bukan penyedia/ketergantungan yang dipilih untuk platform NUN.

**Batas implementasi:** kelompok perubahan ini hanya mengubah dokumentasi induk. Perubahan ini tidak menambahkan model/migration Prisma, DTO/controller/service, validasi registry, layar frontend, atau endpoint runtime. Seluruhnya tetap menjadi pekerjaan implementasi dan harus diselaraskan dengan kontrak yang disetujui sebelum pengodean. Pernyataan sebelumnya pada §8.11 bahwa struktur exclusions belum memiliki keputusan Owner digantikan oleh persetujuan Owner yang dinyatakan di sini.

**Keamanan branch:** PR #177 tetap OPEN/DRAFT terhadap `main`; `main` tidak diubah. Head PR sebelum kelompok perubahan dokumentasi ini adalah `ba838d94bc290e75f2ca00c42fb6f43a96de1ef8`; bagian ini di-commit sebagai bagian dari kelompok perubahan dokumentasi. CI/bukti untuk head hasil perubahan harus diperiksa secara terpisah sebelum menyatakan validasi berhasil.

### 8.13 Persetujuan Owner atas pratinjau Review Produk dan perilaku responsif (2026-12-21)

**Penjelasan Owner/UX yang disetujui:** Ruang Kerja Produk mempertahankan pola penyuntingan terstruktur dan kontekstual yang sudah ada. Sebelum publikasi, Owner/Admin menggunakan tindakan khusus `Review` untuk membuka pratinjau satu halaman penuh yang dapat digulir vertikal dari revision draf tersimpan terbaru. Tampilan dan perilakunya harus sama dengan halaman detail TravelProduct publik yang dilihat peserta, dengan menggunakan kembali komponen/tata letak/penyajian halaman publik yang sebenarnya agar peninjau dapat membaca dan memeriksa seluruh konten. Pratinjau ini bukan checklist, laporan ringkasan saja, atau tampilan terpisah bergaya Admin. Review bersifat hanya-baca dan privat, tidak mengubah atau menerbitkan draf, serta menyediakan jalur kembali ke ruang kerja untuk penyuntingan.

**Perilaku responsif:** tidak ada pemilih pratinjau Desktop/Mobile. Review mengikuti viewport/perangkat yang sedang digunakan dan aturan penyajian frontend yang telah disetujui. Keputusan mobile yang eksplisit sudah tercantum pada D7 §13.5.1 di branch ini: mobile memiliki susunan Header/navigasi tersendiri seperti aplikasi native, tetap datar, dan tidak boleh mengecilkan/menggunakan ulang navbar desktop atau menambahkan navigasi hamburger/drawer. D1 §3.2–3.4 sudah menetapkan bahwa penyajian responsif dan design system merupakan tanggung jawab frontend; keduanya bukan konten CMS yang dapat diubah Owner.

**Keamanan revision:** Review berlaku untuk revision draf tersimpan terbaru yang tepat. Perubahan draf berikutnya membatalkan Review sebelumnya; perubahan yang belum disimpan tidak boleh diam-diam dianggap sudah ditinjau. Publish harus menargetkan revision terbaru yang telah ditinjau dan tetap menjalankan validasi server serta pemeriksaan permission/step-up yang diwajibkan. Pratinjau draf tidak boleh bocor melalui endpoint publik, URL publik, CDN, atau cache publik/kueri; peserta publik tetap hanya menerima revision yang telah diterbitkan.

**Audit dokumen induk D1–D10:** memeriksa ulang seluruh dokumen kanonis pada `main` dan `remediation/audit-findings-2026-12-20`. D1–D8 dan D10 memiliki perubahan branch yang telah ditinjau; D9 RuntimeOperations identik dengan `main`. Konten D1 yang sudah ada telah menetapkan kepemilikan penyajian responsif oleh frontend, dan D7 §13.5.1 telah memuat keputusan navigasi mobile terpisah, sehingga keduanya tidak memerlukan keputusan baru atau aturan duplikat. D7 FrontendSpecification §2.1 diperluas dengan ketentuan Review satu halaman penuh, perilaku responsif tanpa pemilih perangkat, dan pembatalan Review berdasarkan revision yang tepat. Kriteria penerimaan Ruang Kerja Produk pada D10 TestingAndRelease diperluas dengan pratinjau yang dapat digulir dan setara halaman publik, isolasi draf privat, cakupan browser desktop/mobile, serta keamanan publikasi revision yang telah ditinjau. D2–D6 dan D8 tidak memiliki kewenangan atas interaksi pratinjau Admin ini sehingga tidak diubah.

**Batas implementasi:** perubahan ini hanya memperbarui dokumentasi/kriteria penerimaan. Commit ini tidak mengklaim bahwa UI Product Review, endpoint pratinjau, gerbang publikasi backend, atau pengujian browser telah diimplementasikan. Implementasi harus diverifikasi terhadap kontrak revision/preview Catalog yang sudah ada sebelum menambah atau mengubah API. PR #177 tetap OPEN/DRAFT terhadap `main`; tidak ada perubahan pada `main`.

### 8.14 Melanjutkan implementasi — kesiapan PackageExclusion dan penghambat kontrak (2026-12-21)

- Memvalidasi ulang PR #177: OPEN/DRAFT, basis `main` pada `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`, head branch sebelum catatan tracker ini `899d5b3581b13315df302e48437654aa84c1b7a2`, unggul 206 commit/tidak tertinggal, dan dapat digabungkan. Tidak ada perubahan pada `main`.
- Memeriksa ulang D1–D10 terhadap `main`: D1–D8 dan D10 memiliki perubahan branch yang telah ditinjau; D9 RuntimeOperations identik dengan `main`. Keputusan yang telah disetujui mengenai exclusions paket dan Ruang Kerja Produk/Review tetap tercantum pada dokumen branch. Tidak ada dokumen induk yang diubah selama pemeriksaan implementasi ini.
- Kesenjangan runtime yang terkonfirmasi pada branch: Prisma memiliki `PackageInclusion`, tetapi belum memiliki `PackageExclusion`; belum tersedia migration/tabel/model exclusions maupun route/service/DTO Admin untuk exclusions; `TravelProductSnapshotRegistry` saat itu hanya menerima `inclusions` dan menolak `exclusions` paket; proyeksi publik hanya memvalidasi dan menyajikan snapshot yang telah diterbitkan. This is the first implementation slice to complete.
- **Penghambat kontrak yang memerlukan keputusan Owner sebelum implementasi:** D5 APIContracts §5.2.1 menetapkan `PUT /admin/pricing/packages/{packageId}/exclusions` hanya dengan field `items[]` berurutan (`title`, `description` opsional, `isActive`, `sortOrder`), tetapi belum menetapkan `expectedUpdatedAt` atau `Idempotency-Key`. Kriteria penerimaan Inclusions/Exclusions pada D10 mewajibkan pengendalian perubahan bersamaan/idempotensi “sesuai kontrak API”. Mutasi data induk paket yang sudah ada menggunakan `expectedUpdatedAt`; pola penggantian koleksi berbeda-beda. Jangan mengarang field permintaan atau diam-diam melemahkan D10. Tunggu keputusan Owner apakah penggantian exclusions harus menyertakan `expectedUpdatedAt` (menggunakan revision induk PricePackage) dan `Idempotency-Key`, atau menggunakan kontrak perubahan bersamaan/pengulangan lain yang didokumentasikan secara eksplisit.
- CI #50694919695 pada head saat itu `899d5b3581b13315df302e48437654aa84c1b7a2` masih IN_PROGRESS ketika diperiksa; pemeriksaan migration/skema PostgreSQL, Rush lint, build ketergantungan API/basis data, build web, pemeriksaan cadangan, dan typecheck telah selesai dengan sukses; pengujian Rush masih berjalan. Tidak ada klaim bahwa CI telah berhasil.
- Tidak ada kode sumber atau migration yang diubah dalam pemeriksaan ini. Langkah implementasi berikutnya hanya tertahan oleh keputusan Owner di atas; setelah keputusan diberikan, perbarui D5/D10 bila diperlukan (dengan persetujuan Owner), lalu implementasikan migration/model Prisma, API, kompatibilitas snapshot, pengujian, integrasi ruang kerja frontend, dan tracker ini.

### 8.15 Persetujuan Owner atas kontrak perubahan bersamaan API PackageExclusion (2026-12-21)

- **Keputusan Owner:** menyetujui pengendalian perubahan bersamaan secara optimistis menggunakan `expectedUpdatedAt` dan kewajiban `Idempotency-Key` untuk `PUT /admin/pricing/packages/{packageId}/exclusions`.
- Memperbarui D5 §5.2.1: `expectedUpdatedAt` merupakan timestamp PricePackage induk; penulisan dengan timestamp kedaluwarsa mengembalikan HTTP 409 `REVISION_CONFLICT`. Penggantian seluruh koleksi berurutan, pembaruan `updatedAt` induk, dan audit event berlangsung secara atomik. Idempotency key yang sama dengan payload kanonis yang sama mengembalikan ulang respons awal tanpa menjalankan kembali mutasi/audit; key yang sama dengan payload berbeda mengembalikan HTTP 409 `IDEMPOTENCY_CONFLICT`. Otorisasi diperiksa ulang saat pemutaran ulang.
- Updated D10 Package Inclusion/Exclusion acceptance with the concrete headers, stale-write and replay outcomes, shared parent revision semantics, and transaction rollback requirements.
- Catatan ini menggantikan keputusan Owner yang masih tertunda pada §8.14. Pembaruan dokumentasi ini tidak mengklaim adanya perubahan kode runtime atau migration. Langkah berikutnya: implementasikan penyimpanan/API/dukungan snapshot PackageExclusion beserta pengujian yang sesuai dengan kontrak yang kini telah disetujui.
- PR #177 tetap OPEN/DRAFT terhadap `main`; tidak ada perubahan pada `main`. CI untuk head dokumentasi hasil perubahan harus diperiksa pada SHA yang tepat sebelum validasi dinyatakan berhasil.

### 8.16 Implementasi penyimpanan dan API PackageExclusion (2026-12-21)

- Penyimpanan sumber telah diterapkan: model Prisma `PackageExclusion` dan migration `20261221140000_package_exclusions` dengan FK ke PricePackage, field pengurutan, status aktif, timestamp, check constraint, dan indeks package/order.
- Admin `PUT /api/v1/admin/pricing/packages/{packageId}/exclusions` telah diterapkan (route controller menggunakan prefix global `/api/v1`): sesi, permission `pricing.package.manage`, CSRF, DTO penggantian daftar yang tervalidasi dan berurutan, `Idempotency-Key` wajib, pengendalian perubahan bersamaan secara optimistis berdasarkan `PricePackage.updatedAt`, serta operasi penghapusan/penyisipan, pembaruan timestamp induk, audit, dan penyimpanan snapshot respons idempotensi dalam satu transaksi atomik.
- Validasi registry untuk PackageExclusion dan kompatibilitas snapshot terbitan lama telah ditambahkan. Properti `exclusions` yang tidak tersedia pada snapshot lama dinormalisasi menjadi `[]`. Pengujian unit service dan registry juga telah ditambahkan.
- **Kesenjangan kemudahan penggunaan API yang ditemukan saat peninjauan implementasi:** Admin `GET /admin/catalog/travel-products/{productId}/packages` saat ini hanya mengembalikan field utama paket; belum ada endpoint baca untuk mengambil daftar PackageExclusion yang tersimpan. Product Workspace belum dapat memuat daftar exclusion yang sudah ada melalui Admin API. D5 sebelumnya hanya menetapkan route PUT. Saya tidak menambahkan kontrak ini secara sepihak; diperlukan keputusan Owner untuk menambahkan `GET /admin/pricing/packages/{packageId}/exclusions` dengan permission `pricing.package.read` dan respons no-store sebelum memperluas D5/runtime.
- Snapshot registry sudah memvalidasi dan menormalisasi field tersebut, tetapi pembentukan draft/revision TravelProduct dan alur publikasinya masih merupakan pekerjaan Catalog terpisah yang belum selesai. Belum dapat diklaim bahwa revision baru sudah dibentuk atau dipublikasikan dengan exclusions.
- SHA branch saat itu `8ec1477104c10cd607763d906013833618f3166b`; PR #177 tetap OPEN/DRAFT dan branch dasar `main` tidak berubah. Pada saat pemeriksaan, belum terlihat workflow run atau commit status untuk SHA tersebut; kelulusan CI tidak diklaim.

### 8.17 API baca PackageExclusion (disetujui Owner, 2026-12-21)

- Owner menyetujui penambahan `GET /admin/pricing/packages/{packageId}/exclusions` agar Product Workspace dapat memuat daftar yang sudah tersimpan sebelum melakukan perubahan.
- D5 kini menetapkan permission `pricing.package.read`, respons no-store, urutan deterministik berdasarkan `sortOrder, id`, pengembalian seluruh item aktif dan nonaktif, serta `updatedAt` milik parent. Package yang tidak ditemukan menghasilkan not-found; operasi baca tidak melakukan mutasi atau menimbulkan efek samping audit.
- D10 kini mencakup permission baca, kelengkapan daftar, pengurutan, revision parent, dan kriteria penerimaan no-store.
- Route controller dan jalur baca service telah diterapkan. Pengujian unit memastikan item nonaktif ikut dikembalikan dengan urutan deterministik. Pengamanan PUT yang sudah ada tetap dipertahankan.
- API baca ini mengembalikan data sumber/draft hanya kepada Admin/Owner yang berwenang; data draft tidak diekspos melalui endpoint publik.

### 8.18 Penyelesaian jalur baca PackageExclusion (2026-12-21)

- `GET /api/v1/admin/pricing/packages/{packageId}/exclusions` telah diterapkan dengan permission `pricing.package.read`, otorisasi session, respons no-store, pemeriksaan keberadaan package, pengembalian seluruh item aktif/nonaktif, urutan deterministik berdasarkan `sortOrder, id`, dan nilai `updatedAt` parent terkini.
- Query pada `requirePackage` diperluas agar mengambil `updated_at` yang telah diformat, sehingga respons baca dapat memberikan token konkurensi yang diperlukan oleh PUT berikutnya.
- Cakupan pengujian unit service ditambah/diperbarui untuk memastikan item nonaktif dikembalikan dan timestamp revision parent disertakan.
- D5 dan D10 kini menetapkan kontrak baca beserta kriteria penerimaannya; tidak ada route publik yang mengekspos draft exclusions.
- SHA branch pada saat pembaruan tracker ini adalah `65eb55363ff699275c0487f595444fa5bc16fc23`. PR #177 tetap OPEN/DRAFT dengan base `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`; branch tercatat 221 commit di depan dan 0 di belakang pada pemeriksaan tersebut. Belum terlihat workflow run/status untuk SHA terkait; CI dan validasi runtime masih menunggu.

### 8.19 Pemeriksaan ulang alur draf/publikasi TravelProduct (2026-12-21)

- D1–D10 kanonis diperiksa ulang pada branch saat ini dengan membandingkannya terhadap baseline `main` yang tercatat dan implementasi terbaru. D3 menetapkan kepemilikan TravelProduct/`TravelProductRevision` immutable serta exclusions per paket dalam snapshot terbitan; D4 menetapkan pointer revision dan pemisahan data sumber/terbitan; D5 §4.2–4.4 menetapkan kontrak create/list/detail/draf/pratinjau/publikasi/pembatalan publikasi dan bentuk snapshot kanonis; D5 §5.2.1 menetapkan bahwa hanya exclusions aktif yang disertakan serta normalisasi `[]` untuk revision lama; D10 memuat kriteria penerimaan publikasi dan isolasi data publik. Tidak ditemukan keputusan Owner yang belum tercakup dalam kontrak tersebut, dan tidak ada dokumen induk kanonis yang diubah dalam pemeriksaan ini.
- Kesenjangan implementasi diverifikasi pada SHA branch `0794efccfc96a30974d4b94e048a106c789a7147`: Catalog saat ini memiliki pengelolaan sumber Destination/ExperienceCategory, endpoint Pricing, serta endpoint daftar/detail TravelProduct publik. Belum tersedia Admin controller/service TravelProduct untuk pembuatan produk, penyimpanan draft revision, preview, publish, atau unpublish; route pengelolaan relasi produk sesuai D5 §4.3 juga belum tersedia; dan belum ada snapshot builder transaksional dari tabel sumber ke revision. Registry saat ini hanya memvalidasi kandidat snapshot terbitan dan menormalkan snapshot lama yang tidak memiliki exclusions; registry belum merakit snapshot dari tabel sumber atau membuat/menerbitkan revision.
- Isolasi data publik sudah diterapkan pada read service yang ada: endpoint daftar/detail hanya melakukan join dari `TravelProduct.published_revision_id` ke revision milik produk yang sama dengan `publication_state='PUBLISHED'`. Media detail juga hanya diambil dari asosiasi media revision tersebut. Pengujian public read mencakup pembacaan melalui published pointer, tetapi belum ada lifecycle draft yang dapat digunakan untuk menguji kebocoran draft secara menyeluruh.
- Penyimpanan sumber PackageExclusion serta Admin GET/PUT sudah diterapkan, tetapi pemetaan exclusion aktif ke revision baru yang diterbitkan belum diterapkan atau dibuktikan. Pengujian registry yang ada hanya membuktikan validasi bentuk data dan kompatibilitas revision lama; pengujian tersebut belum membuktikan alur publikasi dari database ke snapshot.
- Tahap implementasi berikutnya: tambahkan lifecycle Admin TravelProduct sesuai kontrak D5 dan snapshot builder transaksional, termasuk exclusions aktif dengan urutan deterministik `sortOrder, id` serta array kosong eksplisit; pertahankan revision/asosiasi media immutable dan published pointer yang sudah ada bila validasi gagal; lalu tambahkan pengujian publikasi berbasis PostgreSQL dan pengujian isolasi draft dari endpoint publik. Jangan menyatakan publikasi Catalog atau PackageExclusion selesai menyeluruh sebelum pengujian tersebut dan CI untuk SHA yang tepat berhasil.
- PR #177 tetap OPEN/DRAFT terhadap `main`; SHA yang diperiksa adalah `0794efccfc96a30974d4b94e048a106c789a7147`, dengan base SHA `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`. Tidak ada perubahan yang dilakukan pada `main`.

### 8.20 Acuan implementasi siklus hidup dan pemeriksaan prasyarat (2026-12-21)

- Setelah pembetulan bahasa dokumentasi, pola lifecycle CMS Page ditinjau sebagai acuan implementasi yang sudah berjalan: transaksi dengan row lock, revision baru yang immutable, optimistic concurrency berbasis revision ID, preview privat/no-store, validasi media saat publish, penggantian published pointer secara atomik, audit, serta pengujian integrasi PostgreSQL.
- Pola CMS tidak akan disalin mentah. Catalog memiliki bentuk snapshot dan sumber relasi berbeda; implementasi TravelProduct harus membangun proyeksi dari tabel sumber Catalog/Pricing dalam transaksi publish sesuai D5 §4.2–4.3, bukan menerima salinan relasi/harga dari client.
- Permission `catalog.product.read/create/update/publish` dan permission media Catalog sudah tersedia pada migration role. Permission untuk itinerary juga tersedia. Endpoint pengelolaan relasi produk yang ditetapkan D5 §4.3 belum ditemukan pada runtime.
- Ruang lingkup berikutnya mencakup lifecycle identitas/revision TravelProduct, pengelolaan relasi produk yang belum tersedia, pembentukan snapshot penuh dari tabel sumber, validasi media Catalog, dan pengujian integrasi PostgreSQL. Exclusions aktif harus diproyeksikan dengan urutan `sortOrder, id`; item nonaktif tidak boleh masuk snapshot; revision baru wajib memiliki array `exclusions`, termasuk ketika kosong.
- Dokumen yang diubah pada pembetulan bahasa: bagian PackageExclusion di D5 dan bagian §8.16–§8.19 tracker. Isi penjelasan menggunakan bahasa Indonesia; identifier kode, nama model/tabel, endpoint, permission, field, dan istilah teknis dipertahankan. D10 tidak diubah karena bagian kriteria terkait sudah berbahasa Indonesia.
- PR #177 tetap OPEN/DRAFT dan `main` tidak diubah. Pemeriksaan commit setelah pembetulan bahasa belum menunjukkan workflow run atau commit status; CI belum dapat dinyatakan lulus.

### 8.21 Audit dua jalur — baseline `main` dan perbaikan PR #177 — 2026-12-21

**Cakupan pemeriksaan awal:** membandingkan baseline `main` dan branch `remediation/audit-findings-2026-12-20` secara terpisah; memeriksa D1–D10, tracker, inventaris modul/API/migration/test, source Catalog/Pricing, PaymentAttempt, Scheduling, Finance Expense, CMS, serta integrasi frontend publik/Admin. Audit source dan kontrak lintas-modul masih berlangsung. Belum ada source code atau dokumen induk yang diubah pada tahap audit ini; `main` tetap tidak disentuh.

| Jalur | SHA yang diperiksa | CI | Status |
|---|---|---|---|
| `main` | `b4b26ac023c11c96de0d6565685a3d6bc07a19b8` | Run #50621065442 — SUCCESS | Baseline terverifikasi |
| PR #177 | `eb51bef74fa03684b59fff481262d7ef3e073591` | Run #50754374900 — FAILURE | Masih DRAFT; build API berhenti pada TypeScript TS2551 di `catalog-pricing.service.ts:520`: `parent.updatedAt` tidak tersedia pada `PackageRow`; field yang ada adalah `updated_at` |

#### Temuan kode sumber dan kontrak yang sudah terverifikasi

1. **Catalog/TravelProduct:** public read TravelProduct sudah ada di PR, tetapi lifecycle Admin create/draf/pratinjau/publikasi/pembatalan publikasi dan builder snapshot sumber-ke-revision belum ditemukan. Relasi produk pada D5 §4.3 belum memiliki endpoint runtime.
2. **Pricing:** endpoint PackageInclusion yang ditetapkan D5 §5.2 belum ada di controller/service. GET/POST PricePackage menggunakan route yang berbeda dari D5 §5.1. PackageExclusion GET/PUT tersedia, tetapi build terhalang TS2551 di atas. Validasi query `isActive` pada `listAddOns` melempar `Error` biasa dan perlu diubah menjadi error HTTP input yang sesuai.
3. **Frontend katalog:** `ApiPackageRepository` masih mengembalikan array kosong meskipun public TravelProduct API tersedia. `ApiDestinationRepository` juga mengembalikan array kosong karena public Destination API belum tersedia. Komponen katalog menangkap kegagalan request lalu mengubahnya menjadi daftar kosong; status kosong dan kegagalan layanan belum dibedakan.
4. **UX mobile dan Product Workspace:** Header pada `main` dan PR masih memakai tombol menu/panel navigasi mobile, bertentangan dengan D7 §13.5.1 yang melarang hamburger/drawer dan mewajibkan komposisi mobile tersendiri. Product Workspace dan tombol Review full-page preview belum ditemukan.
5. **CMS Admin:** backend SiteConfiguration dan public projection sudah tersedia, tetapi UI Navigation, Media/logo, dan pengelolaan tautan kebijakan belum ditemukan. Homepage editor pada mode API hanya baca. CMS Page editor belum menyediakan alur preview yang terlihat sebelum publish. Menu yang dirujuk sebagai menu Navigation belum tersedia sebagai halaman Admin pada frontend yang diperiksa.
6. **Scheduling:** PR menambahkan pembacaan daftar Departure saja. Belum ditemukan runtime mutasi Departure, itinerary, kapasitas, atau ketersediaan checkout.
7. **Payment:** migration PR sudah membuat `payment_attempts` dan relasi opsional `payment_transactions.payment_attempt_id`; belum ada PaymentAttempt lifecycle/service/controller Midtrans. Ada perbedaan dengan target D4 yang perlu direkonsiliasi: `payment_exceptions.payment_attempt_id` belum ditambahkan, composite FK belum mencakup `payment_stage`, `payment_transactions.provider_code` belum ada, dan nama/kelengkapan field PaymentAttempt berbeda dari target D4.
8. **Media:** DTO dan service upload `REFUND_PROOF` pada jalur RefundPayoutException serta PaymentException membatasi MIME ke JPEG/PNG, sedangkan D8 §media menetapkan JPEG, PNG, dan PDF. Perlu penyelarasan agar tidak mempersempit kebijakan bukti refund yang disetujui.
9. **Finance:** Expense read/create sudah ditambahkan di PR, tetapi lampiran Expense, Finance overview/transactions/report/export, dan integrasi penuh sumber Payment/Refund masih belum terverifikasi sebagai runtime selesai.
10. **Pengujian frontend:** tidak ditemukan test/spec frontend, Playwright, atau Cypress pada inventaris branch. CI build/lint/typecheck web tidak menggantikan browser E2E dan acceptance responsive/accessibility.

#### Temuan dokumentasi awal

- Narasi bahasa Inggris nonteknis masih ditemukan pada D4 §15, D5 terutama §4 dan §5.1, sejumlah kriteria D8/D9, D10, serta heading/uraian lama pada tracker. Audit bahasa seluruh D1–D10 dan tracker belum selesai.
- D5 §5.1 masih menyebut desain pricingMode/tier Private Trip belum ditetapkan, padahal tier schema dan API sudah mulai diimplementasikan. Kontrak endpoint PackageInclusion dan route Package juga belum selaras dengan source.
- D4 memuat target PaymentAttempt yang belum seluruhnya dipenuhi migration PR. Perbedaan ini belum boleh diselesaikan dengan mengubah dokumen atau schema berdasarkan asumsi; perlu rekonsiliasi terhadap keputusan Owner.
- D9 tidak berubah pada PR. Perlu dipastikan apakah perubahan modul dan batas runtime yang ada memerlukan pembaruan atau memang tetap sesuai tanggung jawab D9.

**Batas status:** seluruh butir di atas merupakan temuan audit awal, bukan klaim bahwa audit dua jalur sudah selesai. Tidak ada gap yang dinyatakan FIXED hanya berdasarkan dokumentasi atau keberadaan migration. Setelah audit lintas-modul selesai, seluruh gap akan dipisahkan menjadi gap baseline `main`, gap PR yang belum tertutup, perubahan PR yang sudah memenuhi kontrak, serta regresi/perbedaan baru. Perbaikan source dilakukan terkonsolidasi pada branch PR; perubahan D1–D10 menunggu rekonsiliasi/keputusan Owner bila menyentuh kontrak kanonis. Setiap verifikasi CI berikutnya harus merujuk SHA tepat yang diuji.

### 8.22 Audit lanjutan — Booking, CMS, Finance, Tim, dan UX frontend — 2026-12-21

Pemeriksaan lanjutan terhadap source frontend dan kontrak D5/D7/D8/D10 menambahkan temuan berikut. Status masih AUDIT; belum ada source fix pada tahap ini.

1. **Booking publik belum menjadi checkout V1.** Route `/booking` hanya menampilkan ajakan menghubungi tim; `/booking/[reference]` mengabaikan parameter reference dan menampilkan instruksi kontak statis. Belum ditemukan halaman sukses/status Booking yang terhubung ke API, public checkout context, atau Booking runtime.
2. **Direktori Tim fallback tidak sesuai kontrak.** `TeamDirectory` mempertahankan judul/pengantar default ketika `GET /public/pages/team` mengembalikan 404. D7 §6.1 mewajibkan halaman direktori menghasilkan 404 jika Page `TEAM_DIRECTORY` tidak published.
3. **CMS UI Admin belum lengkap.** `CmsContentEditor` hanya menyediakan tab halaman kebijakan, FAQ, dan identitas/SEO. Belum ada UI Navigation, Media/logo, Team Member CMS, atau Product Workspace. Field `policyLinks` ada dalam model editor tetapi tidak memiliki kontrol input. `HomepageContentEditor` mode API hanya baca dan penyimpanan dinonaktifkan. Page editor tidak menyediakan aksi preview revision sebelum publish; FAQ snapshot memiliki jalur publish langsung tanpa langkah preview yang terlihat.
4. **Pemetaan route Admin tidak lengkap.** D7 mencantumkan area `/cms/media`, `/cms/navigation`, dan `/cms/team-members`; route frontend yang diperiksa hanya menyediakan satu halaman CMS gabungan, bukan workspace terpisah untuk resource tersebut.
5. **Team/Crew dan Operations:** API CrewProfile/CrewRoster ada, tetapi belum ditemukan UI Admin Crew/Roster. Backend `operations` yang diperiksa berisi CrewProfile dan CrewRoster; TripExecution/OperationalChecklist runtime belum ditemukan.
6. **Scheduling:** halaman Admin hanya menampilkan daftar Departure read-only; controller/service yang diperiksa hanya menyediakan GET. Tidak ada UI/API create/update Departure, itinerary, capacity allocation, availability, atau reschedule pada alur kerja ini.
7. **Finance Expense:** DTO dan frontend memakai `categoryId`, sementara D5 mencantumkan `expenseCategoryId`; implementasi mewajibkan `description`, sementara D5 menandainya opsional. Form menghasilkan Idempotency-Key baru pada setiap submit, sehingga retry manual setelah hasil request ambigu tidak menjamin deduplikasi. Lampiran Expense dan Finance report/export belum tersedia.
8. **Frontend test automation:** `apps/web/package.json` tidak memiliki script test; inventaris branch tidak menemukan test/spec frontend, Playwright, atau Cypress. CI web build/lint/typecheck belum mencakup browser E2E, responsive acceptance, atau automated accessibility.
9. **Direktori Tim public contract:** perilaku fallback 404 perlu diselaraskan dengan D7, bukan mengganti Page CMS yang tidak published dengan konten hardcoded.
10. **PR description:** uraian validasi masih menyebut CI lama sebagai latest inspected run dan mengklaim PDF rejection untuk RefundPayoutException proof. Klaim PDF rejection perlu direkonsiliasi dengan D8 §media yang masih mengizinkan PDF untuk REFUND_PROOF sebelum dianggap sebagai keputusan Owner.

**Status branch setelah pencatatan audit:** commit tracker `e291d8d60d6cab289d5e656772ed0bb8a3bd162e` memicu CI baru #50756197725; saat pencatatan, run masih IN_PROGRESS. Tidak ada hasil CI untuk commit tersebut yang boleh diklaim sebelum run selesai.

### 8.23 Audit bahasa dokumen, keputusan yang belum tertulis, dan CI terbaru — 2026-12-21

- Pemeriksaan bahasa dilakukan pada D1–D10 di `main` dan branch PR. Narasi nonteknis berbahasa Inggris masih ada di kedua jalur; temuan paling jelas ada pada D4 bagian audit schema, D5 bagian kontrak Catalog/Public TravelProduct dan beberapa catatan endpoint, D6 satu uraian lifecycle CMS, D8 beberapa kriteria, D9 beberapa uraian/tabel, dan D10 banyak kriteria acceptance. D1–D3 dan D7 relatif konsisten menggunakan narasi bahasa Indonesia. Istilah teknis, identifier, nama status, nama permission, dan route tetap dipertahankan.
- Tracker lama masih memiliki heading/uraian berbahasa Inggris dan beberapa status alur kerja historis yang belum direkonsiliasi dengan implementasi terbaru. Terjemahan dan pembaruan status perlu dilakukan setelah audit selesai, tetap pada satu tracker ini.
- Pencarian istilah keputusan Owner pada D1–D10 belum menemukan pengecualian eksplisit bahwa fitur kolaborasi dengan public figure sama sekali tidak termasuk V1. Keputusan tersebut perlu dicatat pada dokumen induk yang tepat setelah Owner menyetujui lokasi/rumusannya.
- D4 bagian §15 merupakan catatan audit bertanggal dan harus dipertahankan sebagai sejarah pemeriksaan pada saat itu; jangan menimpa angka/matriks historis seolah-olah merupakan status terkini. Status terkini branch harus ditambahkan terpisah dan rekonsiliasi target schema PaymentAttempt tetap terbuka.
- Pemeriksaan frontend menemukan bahwa `/booking` dan `/booking/[reference]` masih berupa halaman kontak statis; keduanya tidak berubah dari `main`. `TeamDirectory` juga tidak berubah dari `main` dan masih fallback ke konten bawaan ketika Page TEAM_DIRECTORY 404, bertentangan dengan D7 §6.1.
- `ExpenseManagementView` mengirim `categoryId` dan membuat Idempotency-Key baru pada setiap submit; D5 mencantumkan `expenseCategoryId`. Perlu rekonsiliasi kontrak sebelum perubahan.
- CI exact-head `2214bb3286fdb093cec6f743f94a3a56508a985a` — run #50756509263 — selesai FAILURE. Seluruh migration, validasi Prisma, schema assertion, SQL behavior, dan lint berhasil; build API gagal pada satu error TypeScript yang sama: `catalog-pricing.service.ts:520`, `parent.updatedAt` versus `PackageRow.updated_at`. Build web, typecheck, dan seluruh Rush tests dilewati setelah kegagalan build. Tidak ada source fix pada commit ini.
- Pada pemeriksaan PR, PR #177 masih OPEN/DRAFT, base `main` tetap `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`, head `2214bb3286fdb093cec6f743f94a3a56508a985a`, 228 commit di atas base, dan 78 file berubah. `main` tidak diubah.

**Batas audit:** hasil ini masih merupakan audit lintas jalur tahap awal. Pemeriksaan detail semua modul backend, migration/data compatibility, permission matrix, API route matrix, serta test-to-requirement traceability harus diselesaikan sebelum mulai memperbaiki source secara terkonsolidasi.

### 8.24 Audit RBAC — inventaris lengkap role_permissions pada 49 migration — 2026-12-21

Pemeriksaan seluruh 49 file migration pada branch menunjukkan hanya migration berikut yang menjalankan `INSERT INTO role_permissions`: `20261213160000_cms_media_role_permissions`, `20261214100000_identity_role_delegation`, `20261218100000_cms_source_management_permissions`, `20261220100000_cms_site_configuration_permissions`, `20261220110000_catalog_source_permissions`, `20261221100000_catalog_product_pricing_role_permissions`, `20261221110000_scheduling_departure_read_permission`, `20261221111000_finance_expense_read_permission`, dan `20261221130000_finance_expense_create_permission`.

Temuan lintas-check:
- `PermissionsGuard` hanya memeriksa `request.auth.permissions`; tidak ada bypass otomatis untuk OWNER.
- `AuthService` membangun daftar permission melalui join `user_roles → role_permissions → permissions`. Owner/Admin hanya memperoleh permission yang benar-benar dipetakan pada `role_permissions`.
- Migrasi yang membuat permission `payment.exception.read/resolve/proof.read`, `payment.refund.payout.exception.*`, `crew.*`, dan `operations.crew.roster.*` tidak membuat role grant.
- Tidak ditemukan provisioning permission/grant yang sesuai untuk `finance.expense.void`, `finance.adjustment.*`, `finance.reconciliation.*`, atau permission mutasi Scheduling yang tercantum di D8.
- D8 §3 mencantumkan operasi-operasi tersebut sebagai permission catalog, tetapi controller yang memakai permission tanpa row/grant yang sesuai akan ditolak oleh `PermissionsGuard`. Untuk permission yang tidak ada pada tabel `permissions`, grant juga tidak dapat diberikan melalui assignment role biasa.
- `identity.role.manage` hanya mengelola assignment role user dan tidak mengubah katalog `permissions` atau `role_permissions`; sehingga kekurangan mapping ini tidak dapat diperbaiki oleh Owner melalui workflow role assignment.

**Klasifikasi:** temuan RBAC prioritas tinggi. Sebelum dianggap sebagai blocker final untuk setiap endpoint, cocokkan semua permission code controller dengan row `permissions` dan mapping OWNER/ADMIN, lalu tambahkan migration role-grant yang eksplisit sesuai D8 dan keputusan Admin operasional. Jangan memberi wildcard atau bypass Owner; gunakan mapping granular yang sudah disetujui. Pemeriksaan ini belum mengubah migration/source.

### 8.25 Matriks controller → permission → penyiapan akun — 2026-12-21

Pemeriksaan controller API branch dilanjutkan dengan membandingkan seluruh decorator `RequirePermissions` pada 28 controller terhadap permission insert dan grant pada 49 migration.

| Area/controller | Permission yang dipakai | Hasil provisioning |
|---|---|---|
| CMS Page/Media/Team Member | `cms.page.*`, `cms.media.*`, `cms.team_member.*` | Grant OWNER/ADMIN sesuai migration; `cms.media.manage` Owner-only sesuai D8 |
| CMS Navigation/FAQ/Gallery | `cms.navigation.*`, `cms.faq.*`, `cms.gallery.*` | Grant OWNER/ADMIN tersedia |
| SiteConfiguration | `cms.site_configuration.*` | Grant OWNER-only tersedia |
| Catalog source, media, Pricing | `catalog.*`, `pricing.*` | Grant OWNER/ADMIN tersedia untuk permission yang diprovision |
| Scheduling Departure | `scheduling.departure.read` | Grant OWNER/ADMIN hanya untuk read; controller hanya GET |
| Finance Expense read/create | `finance.expense.read/create` | Grant OWNER/ADMIN tersedia |
| Expense void | `finance.expense.void` | Controller memakai permission ini, tetapi row permission/grant tidak ditemukan pada migration |
| Finance Adjustment | `finance.adjustment.read/create` | Controller memakai permission ini, tetapi provisioning permission/grant tidak ditemukan pada migration |
| Finance Reconciliation | `finance.reconciliation.read/create/reverse` | Controller memakai permission ini, tetapi provisioning permission/grant tidak ditemukan pada migration |
| PaymentException | `payment.exception.read/resolve` | Permission dibuat, tetapi grant OWNER/ADMIN tidak ditemukan |
| RefundPayoutException | `payment.refund.payout.exception.read/manage/proof.read` | Permission dibuat, tetapi grant OWNER/ADMIN tidak ditemukan |
| CrewProfile | `crew.read/manage/pii.read` | Permission dibuat, tetapi grant OWNER/ADMIN tidak ditemukan |
| CrewRoster | `operations.crew.roster.read/manage` | Permission dibuat, tetapi grant OWNER/ADMIN tidak ditemukan |
| Identity invitation | `identity.user.invite` | Controller memakai permission ini, tetapi row permission/grant tidak ditemukan; `identity.role.read/manage` saja yang diprovision |

`PermissionsGuard` tidak memberi bypass role OWNER. `AuthService` memuat permission hanya dari join `user_roles`, `role_permissions`, dan `permissions`. Oleh karena itu, area yang tidak memiliki row/grant tidak dapat digunakan oleh role melalui controller tersebut. Perbaikan harus menambahkan permission dan grant eksplisit sesuai D8 serta kebijakan Admin/Owner, disertai SQL behavior test yang membuktikan OWNER/ADMIN allowed/denied sesuai matriks.

D8 juga mencantumkan permission target untuk Booking, Payment normal, Refund normal, mutasi Departure, TripExecution, checklist, DepartureHistory, Finance report/export/download, Expense attachment, dan user lifecycle/session revoke. Controller runtime untuk domain-domain tersebut belum ditemukan dalam inventaris API branch. Ini merupakan gap implementasi, bukan sekadar grant yang tertinggal.

**Klasifikasi:** RBAC controller coverage belum lengkap. Jangan menyimpulkan endpoint terlindungi dengan benar hanya karena decorator `RequirePermissions` ada; harus dibuktikan bahwa permission row, role grant, dan test allow/deny tersedia.


### 8.26 Keterlacakan dua jalur — inventaris repositori, route, migration, dan pengujian — 2026-12-21

Pemeriksaan dilakukan pada baseline `main` SHA `b4b26ac023c11c96de0d6565685a3d6bc07a19b8` dan branch PR SHA `22ecea185441b97b23796ee5554f566401161acf`. Compare GitHub menunjukkan branch PR tepat 231 commit di depan dan 0 commit di belakang baseline; perubahan belum masuk ke `main`.

#### Inventaris terukur

| Komponen | `main` | Branch PR | Catatan |
|---|---:|---:|---|
| File dalam recursive repository tree | 613 | 658 | Selisih 45 file |
| Migrasi SQL | 42 | 49 | PR menambah 7 migration |
| File test/spec dan SQL test yang terdeteksi | 95 | 102 | PR menambah 7 artefak test; jumlah file bukan ukuran coverage |
| Modul API | 13 kelompok | 16 kelompok | PR menambah Expense create/read dan Scheduling |
| Controller API | 23 | 28 | PR menambah Pricing, public TravelProduct, Expense create/read, Scheduling |
| Route halaman Next.js | 26 | 26 | Tidak ada route page baru pada PR |

Daftar route halaman publik/Admin yang terdeteksi sama antara `main` dan PR. Artinya, penambahan backend Catalog/Pricing, TravelProduct public read, Expense, dan Scheduling belum disertai route halaman baru untuk sebagian besar workspace Admin/public yang dijanjikan D7. Ini memperkuat temuan bahwa UI yang ada masih parsial; perubahan beberapa komponen pada route yang sama tidak dianggap sebagai penyelesaian halaman/workflow.

#### Hasil pemetaan dokumen induk terhadap perubahan branch

| Dokumen | Perubahan pada PR dibanding `main` | Status keterlacakan awal |
|---|---|---|
| D1 ProductRequirements | Berubah sangat kecil | Perlu pastikan perubahan benar-benar memuat keputusan V1; pengecualian kolaborasi public figure belum tertulis eksplisit |
| D2 BusinessRules | Berubah | Sebagian keputusan bisnis tercermin; alur Booking/Payment/Refund masih belum tersedia di runtime |
| D3 DomainModel | Berubah | Model lebih lengkap daripada runtime; gap lifecycle Booking/Payment/Refund/Scheduling tetap terbuka |
| D4 DatabaseSchema | Berubah | Ada schema baru, tetapi beberapa kontrak PaymentAttempt dan FK historis masih perlu rekonsiliasi |
| D5 APIContracts | Berubah | Sebagian route Catalog/Pricing dan TravelProduct ditambahkan; masih ada endpoint yang dijanjikan tetapi tidak ditemukan pada controller |
| D6 SystemArchitecture | Berubah | Batas arsitektur relatif stabil; keterlacakan modul/runtime tetap harus dibuktikan melalui implementasi |
| D7 FrontendSpecification | Berubah | Route page tidak bertambah; beberapa Admin workspace, checkout, review, dan UX mobile masih belum memenuhi kontrak |
| D8 SecuritySpecification | Berubah | Permission catalog lebih luas daripada provisioning/grant dan controller runtime; lifecycle Identity belum lengkap |
| D9 RuntimeOperations | Tidak berubah | Harus diperiksa terhadap perubahan runtime, deployment, preflight, dan batas operasional terbaru; jangan menganggap otomatis selaras hanya karena tidak ada perubahan |
| D10 TestingAndRelease | Berubah | Test SQL/API bertambah, tetapi belum ada browser E2E frontend; test file count tidak membuktikan semua acceptance terpenuhi |

#### Temuan tambahan keterlacakan

1. **Perbedaan route vs kontrak:** API controller branch bertambah dari 23 menjadi 28, tetapi route page Next.js tetap 26 dan sama dengan baseline. Controller baru belum membuktikan adanya Admin workflow atau customer journey yang dapat digunakan.
2. **Keterlacakan test:** file test branch bertambah dari 95 menjadi 102. Tambahan test teridentifikasi untuk Catalog Pricing, TravelProduct snapshot/public read, Expense read/create, Scheduling read, dan PaymentAttempt persistence. Belum ada bukti browser E2E untuk booking checkout, Admin CMS/Product Workspace, responsive mobile/desktop, atau aksesibilitas.
3. **Keterlacakan migration:** 7 migration baru branch mencakup tier/checkout eligibility, Catalog/Pricing grants, Scheduling read grant, Expense read/create grant, PaymentAttempt persistence, dan PackageExclusion. Tidak ada migration baru yang menutup seluruh grant D8 untuk Finance Adjustment/Reconciliation/Expense void, Payment Exception, Refund Payout Exception, Crew/Roster, atau Identity invitation.
4. **Pemisahan implementasi dan keputusan:** D9 tidak berubah meski branch menambah runtime Expense, Pricing, Scheduling, dan PaymentAttempt. Perlu cek isi D9 terhadap kontrak runtime yang benar-benar berubah. Bila hanya status implementasi yang berubah, status tetap berada di tracker; D9 hanya diubah jika kontrak operasional kanonis memang tidak sesuai.
5. **Tidak ada bukti route baru untuk checkout:** halaman `/booking` dan `/booking/[reference]` tetap route yang sama dan belum memiliki integrasi checkout. Perubahan API di Catalog belum menghasilkan workflow pemesanan end-to-end.

#### CI pada head yang tepat

CI #50757930566 untuk PR head `22ecea185441b97b23796ee5554f566401161acf` selesai **FAILURE**. Prisma validation/generation, seluruh migration PostgreSQL 18.7, schema assertions, seluruh SQL behavior checks yang dijalankan, dan Rush lint berhasil. `rush build --to @zirocraft/travel-api` gagal pada `apps/api/src/modules/catalog/catalog-pricing.service.ts:520`: `parent.updatedAt` tidak tersedia pada `PackageRow`; field yang didefinisikan adalah `updated_at`. Build web, typecheck, dan Rush test dilewati akibat kegagalan build. Tidak boleh menyatakan CI berhasil untuk SHA ini.

**Batas status:** audit keterlacakan masih berlangsung. Angka inventaris di atas bersumber dari recursive Git tree dan menunjukkan cakupan file, bukan kualitas atau kelengkapan fitur. Source belum diperbaiki. Setelah penelusuran semua kontrak D1–D10 selesai, gap akan diklasifikasikan sebagai baseline `main`, sudah ditangani PR, masih terbuka pada PR, regresi/perbedaan PR, atau keputusan Owner yang diperlukan. `main` tetap tidak diubah.


### 8.27 Penelusuran kontrak D5/D7/D8/D10 ke controller aktual — 2026-12-21

Pemeriksaan lanjutan mengambil bagian kontrak endpoint D5 untuk Catalog/Pricing/Scheduling/Finance dan membandingkannya dengan controller branch, route frontend, permission decorator, serta daftar test.

1. **TravelProduct lifecycle (D5 §4.2–4.4):** branch memiliki daftar/rincian publik read dan registry snapshot, tetapi belum ditemukan controller Admin untuk list/detail draft, create/update draft, preview, publish/unpublish, maupun builder snapshot yang membaca seluruh source relation secara transaksional. Kontrak D5 jauh lebih luas daripada dua public read route yang tersedia.
2. **Relasi produk (D5 §4.3):** controller Admin untuk mapping experience category/facility/requirement/safety, package, dan itinerary tidak lengkap. CatalogPricingController hanya memuat relasi ProductAddOn dan eligibility yang diperiksa; tidak ada rangkaian lengkap relasi produk sesuai D5.
3. **Package Inclusion (D5 §5.2):** tidak ditemukan GET/PUT controller atau service untuk PackageInclusion. PackageExclusion (D5 §5.2.1) sudah memiliki GET/PUT dan migration, tetapi build API masih gagal pada penggunaan parent.updatedAt alih-alih parent.updated_at.
4. **Pricing Package (D5 §5.1/§5.3):** route yang ada mencakup list/create package melalui /admin/catalog/travel-products/:productId/packages, update melalui /admin/pricing/packages/:packageId, dan tier CRUD. Perlu dipastikan seluruh path, permission, request field, dan response identik dengan tabel D5; keberadaan service tidak cukup bila route berbeda. D5 masih memuat catatan lama bahwa pricingMode/tier Private Trip memerlukan desain eksplisit, sementara schema dan API tier sudah ada. Catatan kontrak ini perlu dikoreksi setelah hasil audit final dan tanpa mengubah keputusan harga.
5. **Scheduling (D5 §7):** controller DepartureManagementController hanya menyediakan GET list pada /admin/scheduling/departures dengan scheduling.departure.read. Endpoint create/update/cancel, cancellation resolution, public availability, capacity hold/allocation/release, dan reschedule belum ditemukan pada controller runtime. Test SQL Departure crew roster tidak membuktikan workflow scheduling tersebut.
6. **Finance Expense (D5 §6.1):** Expense read/create tersedia di branch, tetapi route create menerima DTO CreateExpenseDto dan route read memfilter dengan categoryId; D5 menyebut expenseCategoryId. D5 juga mengizinkan description?, sedangkan DTO/service saat ini mewajibkannya. Ini merupakan ketidaksesuaian kontrak yang harus diputuskan melalui rekonsiliasi D5 dan implementasi, bukan asumsi.
7. **Finance Adjustment/Reconciliation (D5 §6.2):** controller runtime sudah ada pada baseline, namun migration RBAC branch belum memprovision permission/grant yang dipakai controller. Test service/SQL untuk adjustment dan typed reconciliation tersedia; test tersebut tidak membuktikan user OWNER/ADMIN dapat melewati PermissionsGuard.
8. **Finance report/export dan Expense attachment (D5 §6.1/§6.3):** tidak ditemukan controller/runtime untuk ringkasan Finance, transaksi lintas sumber, report/export, maupun attachment Expense pada inventaris route branch. D10 memiliki acceptance terkait laporan/ekspor; acceptance belum terpenuhi oleh test yang tersedia.
9. **Identity lifecycle (D5/D8):** controller mendukung role catalog/assignment dan invitation, tetapi tidak menyediakan endpoint user suspend/reactivate/disable dan session revoke/revoke-all yang ditetapkan pada D8 §11.2. Permission identity.user.invite juga belum diprovision pada migration; role read/manage saja tidak menutup kebutuhan ini.
10. **Frontend route dan workflow (D7):** jumlah route Next.js tidak berubah dari baseline. CMS satu halaman gabungan belum memenuhi workspace Navigation, Media, Team Members, dan Product Workspace; halaman /booking tetap placeholder kontak; Scheduling dan Crew UI belum lengkap; tidak ada UI untuk Finance report/export atau Expense attachment. D7 §13.5.1 juga menetapkan mobile sebagai pengalaman terpisah dan native-app-like, sedangkan header mobile saat ini masih menggunakan hamburger/drawer/panel.
11. **Test-to-acceptance (D10):** test API/service dan SQL membuktikan sejumlah invariant teknis, termasuk migration, media lifecycle, CMS, payment exception, reconciliation, crew roster, expense void, adjustment, dan PaymentAttempt persistence. Namun test file inventory tidak menemukan browser E2E/frontend test. Acceptance checkout publik, PaymentAttempt/Midtrans normal, refund normal, scheduling/capacity/reschedule, finance export, CMS review workflow, mobile/desktop responsive behavior, serta aksesibilitas belum memiliki bukti end-to-end yang sepadan.
12. **Validasi input controller:** CatalogPricingController.listAddOns melempar generic Error untuk nilai isActive yang invalid. D5/API error contract mensyaratkan kesalahan input dipetakan menjadi response validation/domain error yang konsisten; ini berisiko menghasilkan HTTP 500 alih-alih 400 bila tidak ditangani secara khusus.

**Klasifikasi sementara:** temuan di atas mencakup gap baseline yang masih ada pada PR, fitur backend yang baru ditambahkan namun belum memiliki UI, ketidaksesuaian D5 ↔ DTO/controller, dan acceptance D10 yang belum terbukti. Belum ada perubahan source pada tahap audit. D1–D10 tidak diubah dalam pencatatan ini; bila kontrak kanonis perlu dikoreksi, laporkan dahulu bagian dan dampaknya kepada Owner sebelum edit.


### 8.28 Audit bahasa D1–D10 dan konsistensi dokumen — 2026-12-21

Pemeriksaan ulang isi lengkap D1–D10 pada baseline dan branch mengonfirmasi bahwa narasi nonteknis berbahasa Inggris masih tersebar pada kedua jalur. Perubahan branch belum menyelesaikan standardisasi bahasa secara menyeluruh.

| Dokumen | Temuan bahasa/konsistensi yang teridentifikasi |
|---|---|
| D1 ProductRequirements | Sebagian besar narasi Indonesia, tetapi beberapa istilah/kalimat campuran masih perlu disunting. Daftar pengecualian V1 belum menyebut secara eksplisit bahwa kolaborasi public figure/influencer tidak termasuk scope sama sekali. |
| D2 BusinessRules | Narasi utama Indonesia, tetapi masih ada frasa campuran seperti rating/review, trip count, guide, workflow, dan beberapa paragraf teknis berbahasa Inggris. Identitas dan kontak Owner yang pernah dicatat tetap harus diperlakukan sebagai data konfigurasi, bukan konstanta. |
| D3 DomainModel | Banyak istilah teknis dan tabel masih berbahasa Inggris, termasuk deskripsi ownership seperti “owns content/revision media associations”. Beberapa bagian acceptance/concurrency memakai kalimat Inggris penuh. Perlu dibedakan identifier/istilah baku dari prosa yang harus diterjemahkan. |
| D4 DatabaseSchema | Bagian “Forward-only migration sequence” dan langkah preflight/migration masih berisi prosa Inggris penuh. Bagian audit historis dan preflight harus tetap dipertahankan sebagai catatan sejarah; terjemahkan prosa tanpa mengubah fakta historis atau status saat itu. |
| D5 APIContracts | Sejumlah Notes, batas endpoint, dan keterangan implementasi masih berbahasa Inggris, termasuk catatan lama bahwa pricingMode/tier Private Trip belum dirancang walaupun schema/API tier sudah tersedia. Route dan DTO harus diaudit per endpoint, bukan hanya diterjemahkan. |
| D6 SystemArchitecture | Tabel domain/ownership, nama application boundary, dan beberapa kalimat prinsip masih berbahasa Inggris. Istilah modular monolith, application port, dependency, dan persistence boundary boleh dipertahankan sebagai istilah teknis; prosa penjelasnya perlu Indonesia. |
| D7 FrontendSpecification | Banyak prosa campuran/Inggris pada kontrak UI, route, accessibility, browser E2E, serta cross-reference. §13.5.1 sudah menetapkan mobile tanpa hamburger/drawer, tetapi source Header mobile masih memakai pola hamburger/drawer/panel. |
| D8 SecuritySpecification | Sebagian besar isi teknis bercampur Inggris, terutama audit preflight/migration, media purpose, scanner/storage, acceptance, dan deployment. Permission/status/field/SQL identifiers tidak diterjemahkan; kalimat kebijakan dan instruksi harus menggunakan bahasa Indonesia. |
| D9 RuntimeOperations | Tidak berubah pada PR dan masih memiliki banyak paragraf serta daftar kriteria berbahasa Inggris, terutama pada bagian readiness/go-live, privacy, security test, provider/storage, dan deployment. Karena D9 tidak berubah, audit wajib menentukan apakah kontrak runtime masih cocok dengan runtime branch; status implementasi tetap hanya di tracker. |
| D10 TestingAndRelease | Banyak tabel acceptance dan uraian test masih menggunakan kalimat Inggris atau campuran, misalnya “Browser E2E wajib mencakup…”, “RBAC grant/revoke”, dan beberapa expected outcome. Terjemahan tidak boleh mengubah expected behavior atau identifier. |

#### Temuan sinkronisasi kanonis

1. D9 tidak berubah pada PR meskipun branch menambah controller Expense, Catalog/Pricing, Scheduling, PaymentAttempt persistence, serta beberapa migration dan test. D9 perlu pemeriksaan kontrak runtime lebih lanjut; jangan menambahkan status progres ke D9.
2. D5 memiliki catatan yang sudah tertinggal mengenai desain tier/pricingMode Private Trip. Implementasi tier sudah mulai ada, tetapi kontrak endpoint dan runtime masih belum sepenuhnya cocok. Perlu pembaruan kontrak hanya setelah seluruh route/schema dipetakan dan keputusan harga tetap utuh.
3. D7 menetapkan mobile tanpa hamburger/drawer dan pengalaman berbeda dari desktop; source belum sesuai. Ini adalah ketidaksesuaian implementasi terhadap keputusan yang sudah ada, bukan keputusan baru.
4. D1–D10 belum memuat pengecualian eksplisit public figure/influencer collaboration. Keputusan Owner sebelumnya adalah fitur kolaborasi tersebut dikecualikan sepenuhnya dari V1. Rekomendasi lokasi pencatatan adalah D1 pada daftar scope/pengecualian, dengan aturan bisnis tambahan pada D2 hanya bila diperlukan untuk menjelaskan batas komersial; tidak perlu membuat domain atau endpoint baru.
5. Bahasa dokumen harus Indonesia untuk prosa/penjelasan. Bahasa Inggris tetap dipakai untuk nama file, route, DTO, class/method, field, enum/status, permission code, SQL, dan istilah teknis standar yang lebih tepat dipertahankan.

**Batas status:** belum ada terjemahan atau edit D1–D10 pada tahap audit ini. Setelah daftar final gap dua jalur lengkap, perubahan dokumen kanonis akan dipisahkan dari status tracker. Fakta historis pada D4/D8 tidak boleh ditulis ulang seolah-olah merupakan status saat ini.


### 8.29 Inventaris service dan batas siklus hidup domain — 2026-12-21

Recursive source inventory pada kedua SHA menunjukkan:

| Komponen | main | PR |
|---|---:|---:|
| Modul API | 13 | 16 |
| Controller | 23 | 28 |
| File service non-test | 26 | 31 |

Service baru pada PR terkonsentrasi pada Catalog Pricing, TravelProduct public read, Expense read/create, dan Departure read. Tidak ditemukan BookingService/BookingController, PaymentAttempt lifecycle service/controller, Midtrans Snap/webhook/Get Status runtime, Refund lifecycle service/controller, atau Finance report/export service/controller. Modul PaymentException dan RefundPayoutException yang sudah ada merupakan jalur exception, bukan pengganti alur pembayaran normal dan refund normal NUN V1.

Temuan ini memperjelas perbedaan antara persistence dan workflow:
- PaymentAttempt table/migration dan SQL behavior test membuktikan struktur serta constraint persistence, bukan instruksi pembayaran provider atau pengakuan transaksi normal.
- PublicAccessGrant, participant lifecycle, allocation, PaymentException, dan RefundPayoutException adalah komponen pendukung yang sudah ada; komponen tersebut belum membentuk atomic public Booking workflow.
- CrewProfile/CrewRoster service dan controller ada, tetapi tidak menggantikan TripExecution, OperationalChecklist, atau UI Admin roster.
- Service/controller Finance Adjustment/Reconciliation tersedia, tetapi penyiapan permission serta ringkasan/laporan/ekspor Finance masih belum lengkap.
- CMS Page/SiteConfiguration/Team Member service ada, tetapi tidak otomatis membuktikan kelengkapan seluruh editor Admin, Review workflow, ataupun konsistensi Header/Footer desktop/mobile terhadap published SiteConfiguration.

**Klasifikasi:** gap lifecycle utama masih ada pada baseline dan tetap terbuka di PR. Tambahan service pada PR adalah kemajuan parsial, bukan penyelesaian modul V1 secara end-to-end. Tidak ada source fix pada tahap audit.


### 8.30 Status audit dan CI setelah pencatatan temuan — 2026-12-21

- PR #177 tetap OPEN/DRAFT, base SHA tetap `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`, dan branch audit tetap menjadi satu-satunya workspace perubahan.
- Head PR setelah pencatatan audit terbaru: `ad8f8cc244b10f8de6b9d0894a66a6ea79d21127` (234 commit di atas baseline; 78 file berubah). Perubahan terbaru hanya memperluas tracker audit; tidak ada source fix.
- Pencarian workflow untuk exact head `ad8f8cc244b10f8de6b9d0894a66a6ea79d21127` belum mengembalikan run CI. Karena itu tidak ada hasil CI exact-head yang dapat diklaim untuk head terbaru.
- Run CI #50757930566 pada source head `22ecea185441b97b23796ee5554f566401161acf` tetap menjadi bukti validasi source terakhir yang diperiksa dan hasilnya FAILURE pada TS2551 `parent.updatedAt` vs `updated_at`. Source tidak berubah sejak source head tersebut; namun status CI head terbaru tetap belum terverifikasi.

Audit keterlacakan belum ditutup. Tahap yang masih harus diselesaikan sebelum daftar final: rekonsiliasi seluruh permission decorator terhadap migration/grant dan negative test; pemetaan D1–D10 terhadap service/use case serta schema constraints untuk domain Booking, Payment, Refund, Scheduling, Operations, CMS, Finance, Identity, dan Media; pemeriksaan setiap acceptance D10 terhadap test file yang benar-benar membuktikan behavior; serta klasifikasi semua temuan terhadap baseline `main` atau perubahan PR. Tidak ada perubahan D1–D10 maupun source pada tahap ini.


### 8.31 Audit lengkap permission route terhadap grant role dan pengujian — 2026-12-21

Pemeriksaan seluruh controller aktual pada branch PR menunjukkan bahwa `PermissionsGuard` menerapkan pemeriksaan ketat: setiap permission pada decorator harus terdapat pada `request.auth.permissions`; tidak ada Owner bypass. `AuthService.authenticateSession()` mengambil permission hanya melalui join `user_roles → role_permissions → permissions`. Karena itu permission decorator tanpa permission row dan grant yang sesuai akan menghasilkan 403, termasuk untuk OWNER.

#### Peta route yang memerlukan permission

| Area | Permission pada controller | Grant migration saat ini | Hasil |
|---|---|---|---|
| CMS Page | `cms.page.*` | OWNER dan ADMIN | Ada; sesuai grant CMS awal |
| CMS Media | `cms.media.read/upload/manage` | OWNER semua; ADMIN read/upload tanpa manage | Ada; media publication tetap Owner-only sesuai D8 |
| CMS Team Member | `cms.team_member.*` | OWNER dan ADMIN | Ada |
| CMS Navigation/FAQ/Gallery | `cms.navigation.*`, `cms.faq.*`, `cms.gallery.*` | OWNER dan ADMIN | Ada |
| CMS SiteConfiguration | `cms.site_configuration.read/manage` | OWNER saja | Ada; Admin tidak otomatis memperoleh akses instalasi-wide |
| Catalog source | `catalog.destination.*`, `catalog.experience_category.*` | OWNER dan ADMIN | Ada |
| Catalog Product/Pricing | `catalog.product.*`, `catalog.product.media.*`, `catalog.itinerary.*`, `pricing.package.*`, `pricing.meeting_point.*`, `pricing.add_on.*` | OWNER dan ADMIN | Ada di migration Catalog/Pricing |
| Scheduling Departure | `scheduling.departure.read` | OWNER dan ADMIN | Ada; hanya GET route yang tersedia |
| Finance Expense | `finance.expense.read/create` | OWNER dan ADMIN | Ada |
| Finance Expense void | `finance.expense.void` | Tidak ditemukan permission row/grant | Tidak dapat diakses oleh OWNER/ADMIN melalui guard |
| Finance Adjustment | `finance.adjustment.read/create` | Tidak ditemukan permission row/grant | Tidak dapat diakses oleh OWNER/ADMIN melalui guard |
| Finance Reconciliation | `finance.reconciliation.read/create/reverse` | Tidak ditemukan permission row/grant | Tidak dapat diakses oleh OWNER/ADMIN melalui guard |
| Payment Exception | `payment.exception.read/resolve` | Permission row ada, grant tidak ada | Tidak dapat diakses oleh OWNER/ADMIN melalui guard |
| Refund Payout Exception | `payment.refund.payout.exception.read/manage/proof.read` | Permission row ada, grant tidak ada | Tidak dapat diakses oleh OWNER/ADMIN melalui guard |
| Crew Profile | `crew.read`, `crew.pii.read`, `crew.manage` | Tidak ditemukan grant | Tidak dapat diakses oleh OWNER/ADMIN melalui guard |
| Crew Roster | `operations.crew.roster.read/manage` | Tidak ditemukan grant | Tidak dapat diakses oleh OWNER/ADMIN melalui guard |
| Identity invitation | `identity.user.invite` | Tidak ditemukan permission row/grant | Invitation Admin routes tidak dapat diakses melalui guard |
| Identity Role | `identity.role.read/manage` | OWNER read/manage; ADMIN read | Ada |

#### Bukti pengujian dan celahnya

- `catalog_source_role_permissions_behavior.sql` menguji OWNER dan ADMIN memperoleh seluruh permission Catalog/Pricing dan mencegah grant implisit Booking/Payment/Refund.
- `cms_media_role_permissions_behavior.sql` menguji grant CMS, pembatasan `cms.media.manage` untuk Owner, serta pembatasan Finance/Payment/Booking/Scheduling yang belum disetujui.
- `identity-lifecycle.service.integration.spec.ts` menguji role grant/revoke service dan invitation lifecycle, tetapi tidak menguji akses HTTP route melalui `PermissionsGuard` dengan permission map hasil migration.
- `auth.service.spec.ts` menguji permission retrieval dan First Owner MFA gate; `step-up.guard.spec.ts` menguji step-up, bukan RBAC route matrix.
- Tidak ditemukan test khusus `PermissionsGuard` atau HTTP integration matrix yang membuktikan 200/403 untuk setiap role/permission route.

#### Kesimpulan RBAC

1. Tidak ada bypass Owner; perilaku ini benar-benar eksplisit. Namun sejumlah route memakai permission yang belum diberi grant sehingga Owner pun terkunci. Ini bukan sekadar keterbatasan Admin.
2. Grant OWNER/ADMIN untuk Catalog Product media management sudah ada; hal ini sesuai keputusan bahwa Admin boleh mengelola dan memublikasikan media Catalog dengan validasi serta audit. Jangan menyamakan permission Catalog media dengan `cms.media.manage` yang memang Owner-only.
3. Finance Expense read/create sudah diberi grant, tetapi Finance Adjustment/Reconciliation/Expense void belum memiliki permission row/grant. Payment/Refund exception dan Crew/Roster memiliki permission row namun belum memiliki grant. `identity.user.invite` tidak memiliki row/grant.
4. Jangan menambah wildcard, Owner bypass, atau grant luas. Perbaikan kelak harus berupa permission granular dan matrix eksplisit sesuai D8 dan keputusan Admin/Owner, dengan positive dan negative HTTP authorization tests.

**Klasifikasi:** gap RBAC pada modul Finance, Payment Exception, Refund Payout Exception, Crew/Roster, dan Identity Invitation ada pada branch PR dan berasal dari baseline atau belum ditutup oleh PR. Ini merupakan blocker operasional. Belum ada perubahan permission, migration, controller, atau test pada tahap audit.


### 8.32 Rekonsiliasi D4 terhadap Prisma dan migration Payment — 2026-12-21

Pemeriksaan langsung D4, `schema.prisma`, dan migration `20261221120000_payment_attempt_persistence` menemukan ketidaksesuaian spesifik berikut. Ini bukan sekadar catatan historis D4 tentang schema sebelum PaymentAttempt ditambahkan; beberapa baris data dictionary saat ini masih mendeskripsikan kolom/FK yang tidak ada pada schema aktual.

1. **PaymentAttempt provider field:** D4 memakai nama `provider_code` pada data dictionary/indeks target, sedangkan Prisma dan migration membuat `payment_attempts.provider`. Schema membatasi nilai provider ke MIDTRANS di SQL. Perlu diseragamkan nama kontrak dokumentasi dan schema; jangan mengganti nama kolom tanpa migration keputusan.
2. **PaymentTransaction provider code:** D4 mendokumentasikan kolom `provider_code` dan unique `(provider_code, provider_reference)`, tetapi model Prisma `PaymentTransaction` hanya memiliki `provider_reference`; migration PaymentAttempt tidak menambahkan `provider_code` pada `payment_transactions`. Unique yang ada adalah `payment_attempt_id` dan scope FK `(payment_attempt_id, payment_obligation_id, currency)`.
3. **PaymentAttempt stage ownership:** D4 menyebut composite FK attempt/obligation/stage. Migrasi dan Prisma hanya memiliki composite identity `(payment_attempt_id, payment_obligation_id, currency)` dan tidak menautkan `payment_stage` milik PaymentTransaction ke `payment_stage` milik PaymentAttempt. Kesesuaian stage belum ditegakkan oleh FK komposit aktual.
4. **PaymentException → PaymentAttempt:** D4 §4.6 dan §6 mendeskripsikan `payment_exceptions.payment_attempt_id` sebagai nullable target additive. Prisma `PaymentException` hanya memiliki `booking_id`, `payment_obligation_id`, dan `payment_instruction_id`; migration PaymentAttempt tidak menambahkan `payment_attempt_id` atau FK terkait pada `payment_exceptions`. Ini adalah ketidaksesuaian nyata antara data dictionary dan schema/migration saat ini.
5. **PaymentAttempt lifecycle:** tabel `payment_attempts` dan FK opsional pada `payment_transactions` sudah ada pada PR; tetapi belum ada service/controller untuk membuat attempt, meminta transaksi Midtrans, menerima/menandatangani webhook, memanggil Get Status, atau mengakui transaksi. Persistence belum memenuhi lifecycle Payment D5/D6.
6. **PackageInclusion:** model dan tabel ada dengan parent FK, `sort_order`, dan `is_active`, tetapi belum ada API Admin GET/PUT. Ini gap runtime, bukan gap schema.
7. **PackageExclusion:** model/migration sudah ada dengan index `(price_package_id, sort_order, id)` dan endpoint GET/PUT. Build masih gagal pada akses field `parent.updatedAt` yang seharusnya disesuaikan dengan row shape `updated_at`.
8. **CapacityAllocation:** model memakai FK independen ke Booking dan Departure, serta `allocation_sequence`; hal ini konsisten dengan kontrak reschedule yang mempertahankan Departure asal pada allocation RELEASED. Jangan mengembalikan composite FK Booking/Departure yang lama. Invariant allocation ACTIVE sama dengan `bookings.departure_id` tetap memerlukan transaksi/use case dan test runtime karena tidak dapat ditegakkan oleh dua FK independen saja.
9. **Booking financial snapshot:** D4 menyatakan BookingPriceSnapshot header/lines immutable dan audit source mengonfirmasi trigger serta ownership FK telah ada. Gap tersisa adalah runtime Booking yang menulis seluruh snapshot secara atomik dan acceptance test end-to-end; jangan menambah trigger duplikat.

#### Dampak dan klasifikasi

- Temuan 1–4 adalah ketidaksesuaian D4 ↔ Prisma/migration yang memerlukan rekonsiliasi kontrak sebelum perubahan schema. Perlu dipastikan apakah dokumentasi harus mengikuti schema yang sudah berjalan atau schema perlu migration additive untuk memenuhi kontrak yang disetujui. Tidak dilakukan asumsi atau perubahan otomatis.
- Temuan 5–7 adalah gap runtime API/use case pada branch PR.
- Temuan 8–9 adalah kontrak integritas yang sudah memiliki sebagian enforcement database tetapi masih memerlukan bukti transaksi runtime dan test.

Tidak ada perubahan pada schema, migration, API, atau D4 pada tahap audit ini.


### 8.33 Pemetaan D10 terhadap bukti pengujian aktual — 2026-12-21

D10 memiliki cakupan acceptance yang luas dan cukup rinci, termasuk Booking/checkout, Midtrans PaymentAttempt, refund, RBAC, Finance, Scheduling/capacity, Operations, CMS/Catalog, media, serta frontend. Audit ini membedakan **skenario yang ditulis di D10** dari **test yang benar-benar tersedia di source**.

| Acceptance D10 | Bukti test yang tersedia di branch | Status keterlacakan |
|---|---|---|
| CMS Page/revision/publish | CMS controller/service specs, PostgreSQL page/media integration, SQL page runtime behavior | Parsial; route admin UI/review browser belum dibuktikan |
| Navigation/FAQ/Gallery | CMS source controller/service specs dan HTTP integration | Backend parsial; UI CMS workspace dan browser E2E belum ada |
| SiteConfiguration | DTO/controller/service/registry/provisioning specs | Backend parsial; seluruh field Owner-editable dan responsive public rendering belum dibuktikan browser |
| Direktori Tim | Team Member service/controller/media PostgreSQL specs dan SQL behavior | Backend kuat; frontend E2E `/team`/`/team/:slug` dan fallback 404 belum dibuktikan |
| Catalog source/Pricing | Catalog source/pricing service specs dan SQL role grants | Parsial; Product Workspace lifecycle, PackageInclusion API, preview/publish, dan UI belum ada |
| PackageExclusion | Pricing service specs dan migration/schema | Parsial; route/service ada, tetapi CI API build gagal dan test HTTP route/optimistic concurrency perlu diverifikasi |
| Public TravelProduct | Public service/snapshot registry specs | Read path parsial; tidak ada Admin lifecycle/preview/publish workflow |
| Booking checkout | Tidak ditemukan Booking controller/service atau Booking integration test runtime | Tidak terpenuhi; D10 acceptance checkout belum mempunyai runtime pembuktian |
| PaymentAttempt/Midtrans normal | SQL `payment_attempt_behavior.sql` dan persistence migration | Hanya persistence; tidak ada Midtrans adapter/webhook/Get Status/payment lifecycle test |
| PaymentException/Refund payout exception | Service specs dan SQL behavior tests | Exception workflow parsial tersedia; tidak menggantikan payment/refund normal |
| Refund normal | Tidak ditemukan Refund controller/service/API integration test | Tidak terpenuhi |
| RBAC | Catalog/CMS role-grant SQL tests; auth/identity service specs | Parsial; permission decorator coverage belum ada `PermissionsGuard`/HTTP role matrix test; sejumlah grants hilang |
| Finance Expense | Expense read/create/void service specs; SQL expense void behavior | Parsial; route/controller/DTO mapping, attachment, browser workflow dan permission matrix belum lengkap |
| Finance Adjustment/Reconciliation | Service specs dan SQL adjustment/reconciliation behavior/concurrency | Service/database behavior tersedia; route authorization terblokir karena permission row/grant tidak ada; frontend belum ada |
| Finance report/export | D10 menyebut report/export dan export job acceptance; tidak ditemukan service/controller/UI atau test implementasi export | Tidak terpenuhi |
| Scheduling/capacity/reschedule/operator cancellation | Departure read service spec, Departure crew roster SQL behavior, completion integration | Sangat parsial; tidak ada full scheduling mutation/capacity/reschedule workflow test atau controller |
| CrewProfile/CrewRoster | Service/controller specs dan roster SQL behavior | Backend tersedia; permission grant hilang untuk Crew/Roster dan UI/E2E belum tersedia |
| Operations TripExecution/checklist/history | Completion integration dan SQL tests terkait Departure/finance; TripExecution/checklist runtime belum ditemukan | Parsial; bukan bukti seluruh execution/checklist lifecycle |
| Media lifecycle | Banyak unit/integration/SQL tests untuk scan, variant, storage, delivery, retention, concurrency | Relatif kuat di backend; UI state/flow dan cross-browser E2E masih belum terbukti |
| Identity lifecycle | Auth, invitation, role lifecycle, MFA, CSRF, session, security PostgreSQL tests | Parsial; D8 staff suspend/reactivate/disable/session revoke API belum ada; RBAC permission route tests belum lengkap |
| Frontend checkout, responsive, accessibility | Tidak ada test/spec frontend browser atau component test terdeteksi; package web tidak memiliki test script | Tidak terpenuhi sebagai acceptance evidence |

#### Catatan khusus D10

1. D10 §17.6 dan §19 menyatakan browser E2E/component/accessibility test diperlukan untuk acceptance frontend dan workflow berisiko. Inventaris branch tidak menemukan Playwright/Cypress atau frontend test suite. CI lint/build tidak menggantikan bukti browser behavior.
2. Test SQL membuktikan constraint/trigger/database behavior, bukan otorisasi HTTP, DTO validation, error mapping, CSRF, optimistic concurrency pada route, atau workflow UI. Test service juga tidak membuktikan decorator/guard/grant efektif pada request nyata.
3. Banyak test D10 yang ditulis sebagai target belum mempunyai implementasi domain yang dapat diuji (Booking, Payment normal, Refund normal, Scheduling mutasi/reschedule, Finance export). Ini bukan alasan untuk menghapus acceptance; implementasi harus memenuhi kontrak yang telah disepakati.
4. Exact-head CI yang terakhir berhasil dijalankan untuk source head `22ecea1` gagal pada API build. Dengan demikian acceptance yang bergantung pada build/test lanjutan belum terverifikasi pada source head tersebut; head PR terbaru setelah update tracker belum memiliki run CI yang ditemukan.

**Klasifikasi:** D10 cukup rinci sebagai kontrak, tetapi coverage implementasi/test tertinggal pada workflow utama. File test yang tersedia tidak boleh dipakai sebagai klaim bahwa domain lengkap. Tidak ada test baru atau perubahan source pada tahap audit.


### 8.34 Verifikasi D7/D9 terhadap kode sumber frontend dan runtime operasional — 2026-12-21

#### D7 — kode sumber frontend aktual

1. `public-site-header.tsx` memiliki state `menuOpen`, tombol MENU, dan mobile navigation berbentuk dialog/panel. Ini bertentangan langsung dengan D7 §13.5.1 yang menetapkan pengalaman mobile terpisah dan tidak menggunakan hamburger/drawer. Desktop navigation flat masih sesuai dengan keputusan tanpa mega menu/submenu.
2. `dashboard/[section]/page.tsx` mengarahkan beberapa section ke view Catalog source, Departure read, Expense, Homepage/CMS; section lain jatuh ke `DashboardPreviewTable` dengan data preview. Dashboard page sendiri menyatakan Booking/checkout/Payment/Refund masih nonaktif. Ini konsisten dengan gap runtime yang sudah ditemukan dan bukan bukti Admin workspace lengkap.
3. `dashboard` masih memiliki `Booking demo` pada mode non-API, sedangkan API mode menghapus menu tersebut. Data demo bersifat sintetis dan UI menyebut preview only; jangan menganggapnya sebagai Booking runtime.
4. `/booking` mengembalikan halaman placeholder yang mengarahkan ke Kontak; `/booking/[reference]` menerima parameter reference tetapi belum menggunakan reference untuk membaca Booking. D7 checkout flow belum diimplementasikan.
5. Tidak ditemukan halaman Product Workspace terpisah atau komponen Review workflow untuk preview full-page menggunakan public components. CMS view yang ada bukan pengganti Review/publish workflow Catalog yang disetujui.
6. Tidak ditemukan frontend test suite, Playwright/Cypress config, component test, atau accessibility automation. `apps/web/package.json` hanya mendefinisikan build/start/lint; tidak ada script test.
7. Public route inventory 26 halaman sama dengan baseline `main`. Halaman `/team` dan `/team/:slug` ada; keberadaan route tidak membuktikan seluruh pengujian penerimaan melalui browser (404 unpublished Page, cache invalidation, private preview, responsive layout, dan CTA) telah lulus.

#### D9 — kode sumber runtime aktual

1. `GET /health/live` hanya menguji proses; `GET /health/ready` menjalankan `SELECT 1` dan mengembalikan 503 generik bila database tidak tersedia. Ini sesuai dengan batas liveness/readiness D9; detail dependency tidak membocorkan host/credential.
2. `apps/api/src/commands/backup-runtime.ts` menyediakan perintah CLI `create` dan `verify` untuk recovery set database + media yang dienkripsi AES-256-GCM, manifest HMAC, checksum, dan pemeriksaan symlink/temporary media entries. Pembuatan backup memerlukan maintenance confirmation. Tidak ditemukan subcommand restore pada CLI.
3. D9 §3 Backup/Recovery secara eksplisit menyatakan CLI manual bukan bukti backup production/simulasi pemulihan; scheduler, off-site replication, PITR, controlled restore, dan simulasi pemulihan adalah kemampuan terpisah. Karena itu ketidakhadiran scheduler/restore CLI adalah **gap aktivasi/operasional**, bukan kontradiksi dokumentasi. Belum ada bukti provider off-site, jadwal, RPO/RTO, atau simulasi pemulihan.
4. `docker-compose.yml` hanya memprovision PostgreSQL lokal untuk development; tidak membuktikan topologi production, API, web, ClamAV, reverse proxy, secret manager, cadangan di lokasi terpisah, atau monitoring production.
5. CI workflow mencakup migration/schema behavior, lint, API build, web build, reconciliation importer, backup CLI checks, dan Rush tests. Namun run exact source head terakhir yang diperiksa gagal pada API build; head terbaru belum memiliki run CI yang ditemukan.
6. Media Runtime lokal dan ClamAV adapter/test telah tersedia. D9 tetap menetapkan local filesystem + ClamAV sebagai NUN V1 baseline, dan tidak mewajibkan AWS/R2/CDN. Aktivasi production tetap memerlukan konfigurasi filesystem, scanner, permission database, TLS/encryption, retention, backup, dan smoke tests sesuai D9.
7. Booking/Payment/Refund/Forfeiture runtime, generic workflow worker, dan sejumlah module boundaries D9 masih kontrak target; source inventory belum menunjukkan service/controller yang mengimplementasikan keseluruhan use case. Status ini sudah dipisahkan dari kesiapan media/backup.

**Klasifikasi:** D7 memiliki mismatch implementasi yang nyata pada mobile navigation dan gap frontend workflow. D9 secara umum sudah membedakan kontrak target dari status aktual; gap utamanya adalah belum ada bukti deployment/operasional production dan belum tersedia runtime domain Booking/Payment/Refund yang menjadi dependency. D9 tidak perlu diubah hanya untuk mencatat status implementasi; status tetap berada di tracker.


### 8.35 Rekap keterlacakan D1–D10 dan klasifikasi sementara dua jalur — 2026-12-21

Audit source, schema, migration, controller/permission, frontend route/component, service, test, dan runtime telah menghasilkan klasifikasi sementara berikut. Klasifikasi ini memisahkan fakta pada baseline dari hasil PR; belum menjadi izin untuk melakukan remediation sebelum daftar final dan keputusan dokumentasi disetujui.

#### A. Kesenjangan bawaan `main` yang masih terbuka pada PR

- Alur Booking checkout menyeluruh, PaymentAttempt/Midtrans normal, Refund normal, serta integrasi transaksi lintas domain belum tersedia sebagai controller/service runtime pada baseline maupun PR.
- Scheduling mutation, capacity allocation/reschedule/operator cancellation, TripExecution/checklist, dan Departure History lifecycle runtime belum lengkap; beberapa schema/SQL/integration artifacts sudah ada.
- Laporan/ekspor Finance, ringkasan Finance, dan lampiran Expense belum tersedia sebagai alur kerja lengkap.
- CMS/Product Workspace dan sejumlah UI Admin (Navigation, Media, Team Member, Product Workspace, Crew/Roster, Finance) belum lengkap; route halaman frontend tetap 26 pada kedua jalur.
- Rangkaian pengujian E2E browser, komponen, dan aksesibilitas frontend belum tersedia pada kedua branch.
- Mobile header masih memakai hamburger/drawer meskipun D7 sudah menetapkan pengalaman mobile terpisah.
- D1–D10 masih mengandung prosa nonteknis berbahasa Inggris/campuran; standardisasi bahasa Indonesia belum dilakukan.
- D1/D2 belum menyebut eksplisit pengecualian kolaborasi public figure/influencer yang sebelumnya sudah disetujui sebagai di luar V1.

#### B. Kesenjangan yang telah ditangani sebagian oleh PR, tetapi belum selesai

- Catalog/Pricing source, Product public read, PricePackage/tier, Meeting Point/Add-on mapping, PackageExclusion, Expense read/create, Scheduling Departure read, dan PaymentAttempt persistence ditambahkan.
- CMS Navigation/FAQ/Gallery dan SiteConfiguration backend tersedia/bertambah; CMS Page/Team Member/media lifecycle memiliki sejumlah test dan guard.
- Permission/grant Catalog/Pricing, Scheduling read, Expense read/create, CMS, dan Identity role mulai diprovision secara eksplisit.
- Test SQL dan service untuk schema, CMS, media, payment exception, refund payout exception, finance adjustment/reconciliation, crew, expense, dan PaymentAttempt bertambah.
- Penambahan tersebut belum menyelesaikan UI, lifecycle runtime, route authorization, atau acceptance end-to-end pada semua domain.

#### C. Ketidaksesuaian atau penghambat khusus branch PR

- CI source head terakhir yang diuji (`22ecea1`) gagal API build karena `parent.updatedAt` vs `PackageRow.updated_at`; head PR terkini memiliki run CI queued.
- Permission row/grant tidak lengkap untuk Finance Expense void, Finance Adjustment/Reconciliation, Payment Exception, Refund Payout Exception, Crew/Roster, dan Identity Invitation. PermissionsGuard default-deny tanpa Owner bypass sehingga route terkait akan 403 untuk Owner maupun Admin.
- D4 tidak selaras dengan Prisma/migration pada PaymentAttempt/PaymentTransaction provider naming, payment_stage composite binding, dan PaymentException.payment_attempt_id.
- D5 Expense DTO/query berbeda dengan kontrak `expenseCategoryId`/optional description; `listAddOns` memakai generic Error untuk invalid `isActive`.
- D5 PackageInclusion dijanjikan tetapi belum memiliki controller/service; D5 TravelProduct lifecycle jauh lebih lengkap daripada runtime public-read yang tersedia.
- `/booking` masih placeholder kontak dan `/booking/[reference]` belum menggunakan reference untuk mengambil Booking.
- D7 mobile nav bertentangan dengan source; Product Workspace Review UX belum tersedia.

#### D. Dokumen kanonis yang perlu direkonsiliasi setelah audit

- **D1:** tambahkan pengecualian public figure/influencer ke daftar scope/bukan sasaran V1; jangan membuat domain atau fitur baru.
- **D2:** tambahkan batas bisnis yang konsisten bila dibutuhkan untuk mencegah penawaran/kolaborasi tersebut dianggap bagian dari layanan V1.
- **D4:** rekonsiliasi nama field/FK PaymentAttempt/PaymentTransaction/PaymentException dengan Prisma dan migration aktual; pisahkan fakta historis baseline dari target/kontrak saat ini.
- **D5:** sinkronkan kontrak endpoint Pricing/PackageInclusion/TravelProduct/Expense dengan route/DTO aktual dan keputusan harga yang sudah disetujui.
- **D7:** kontrak mobile sudah benar, source perlu mengikuti; tambah/melengkapi Product Workspace Review dan Admin workflows tanpa mengubah keputusan mobile.
- **D8:** permission catalog dan Owner/Admin grant matrix harus direkonsiliasi dengan seluruh controller dan role grant migration; pertahankan prinsip explicit granular permissions tanpa Owner bypass.
- **D9:** kontrak runtime umumnya membedakan target dari bukti implementasi. Belum ada bukti deployment production, cadangan di lokasi terpisah, schedule, simulasi pemulihan, penyiapan akun penyedia, atau seluruh workflow Booking/Payment.
- **D10:** acceptance target sudah luas, tetapi banyak skenario belum memiliki source/runtime/test; tambahkan traceability bukti per acceptance, jangan menghapus acceptance hanya karena implementasi belum ada.
- **D3/D6:** domain/use-case boundaries sudah menjelaskan ownership dan lifecycle; implementasi runtime belum lengkap. Tidak perlu menambah prosa status implementasi ke dokumen ini.

#### E. Batas audit dan keputusan

- Source code, Prisma schema, dan migration belum diubah pada tahap audit ini. Semua perubahan sejak baseline yang tercatat di branch PR adalah hasil pekerjaan sebelumnya dan pencatatan tracker audit.
- D1–D10 belum diedit dalam tahap audit ini. Semua discrepancy yang dapat mengubah kontrak atau nama schema dikumpulkan untuk review Owner.
- `main` tetap tidak disentuh. PR #177 tetap OPEN/DRAFT.
- Audit ini sudah mencakup inventory dua jalur, controller/permission/grant, seluruh 49 migration inventory branch, D1–D10, service/lifecycle, frontend routes/components, test inventory, serta runtime/backup/health. Sebelum menutup audit final, masih perlu satu pemeriksaan silang akhir atas semua temuan dan status CI pada head persis.

#### Status CI terkini

PR #177 head `68d8a051df53bb50206dda861d36ddd35b20fd52`, base `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`, OPEN/DRAFT. CI run #50761624169 untuk exact head terbaru berstatus **QUEUED**; belum ada conclusion. Tidak boleh mengklaim lulus/gagal untuk head ini sebelum workflow selesai.


### 8.36 Pemeriksaan akhir CI dan integritas jalur audit — 2026-12-21

- Head PR sebelum catatan final ini adalah `68d8a051df53bb50206dda861d36ddd35b20fd52`; CI run #50761624169 sempat QUEUED lalu IN_PROGRESS, tetapi job berakhir **CANCELLED** sebelum checkout. Semua langkah build/test dilewati. Ini bukan pass maupun failure source.
- Setelah tracker diperbarui, head PR menjadi `535eb01659f422a46400013153af2ff74ff627b8`; pencarian workflow exact-head tidak menemukan run CI. Dengan demikian tidak ada CI valid untuk head terbaru.
- PR #177 tetap OPEN/DRAFT, base SHA `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`, 241 commits ahead, 78 changed files. `main` tidak berubah.
- Audit source tidak membuat perubahan source code, Prisma schema, migration, controller, frontend, atau test. Aktivitas audit hanya memperbarui tracker di branch PR.
- Temuan utama D1–D10 sudah dipetakan pada §8.26–§8.35. Status audit: pemeriksaan keterlacakan utama selesai pada tingkat inventaris dan traceability, daftar final gap dua jalur dapat disusun. Sebelum remediation, Owner perlu meninjau ketidaksesuaian kontrak D4 Payment provider/FK dan D5 Expense DTO/PackageInclusion/TravelProduct, serta menyetujui penempatan catatan pengecualian public figure/influencer pada D1/D2. Tidak ada keputusan baru yang diasumsikan.


### 8.37 Daftar akhir perbaikan dua jalur dan urutan pengerjaan — 2026-12-21

#### A. Kesenjangan baseline main yang wajib ditutup untuk NUN ADVENTURE V1

Daftar ini mengacu pada baseline main SHA b4b26ac023c11c96de0d6565685a3d6bc07a19b8 dan hasil perbandingan sampai head PR yang tercatat saat audit. Ini adalah gap baseline, bukan seluruhnya regresi PR.

1. **Catalog dan Product Workspace:** lifecycle Admin TravelProduct belum utuh, termasuk create/manage product, draft revision, Review privat, publish/unpublish, dan pembentukan immutable snapshot dari sumber Catalog/Pricing/itinerary/media. Belum ada Product Workspace dan Review yang memakai komponen halaman publik yang sama, mengikuti viewport aktual, serta mengisolasi draft dari API publik/cache. PackageInclusion belum memiliki API runtime; PackageExclusion perlu dituntaskan sampai masuk revision yang dipublikasikan.
2. **Booking dan peserta:** belum ada checkout runtime yang membuat Booking, Participant, immutable financial snapshot, PaymentObligation, CapacityAllocation, status/history, audit, dan Outbox secara atomik. Halaman checkout/success/status belum terhubung ke record nyata; halaman placeholder bukan bukti workflow.
3. **Payment dan Refund normal:** belum ada lifecycle PaymentAttempt runtime, Midtrans Snap, signature-verified webhook, rekonsiliasi Get Status, dan pengakuan PaymentTransaction idempotent. Refund normal—kalkulasi, approval/rejection, payout, dan rekonsiliasi—belum tersedia. Payment/Refund Exception tidak menggantikan alur normal.
4. **Scheduling dan Operations:** mutasi Departure, availability, capacity hold/allocation/release, reschedule, pembatalan operator, history, TripExecution, checklist, dan lifecycle operasional lapangan belum lengkap.
5. **Finance:** Expense attachment, ringkasan/laporan Finance, ekspor, dan workflow bukti belum utuh. Finance Adjustment/Reconciliation tetap memerlukan otorisasi dan UI operasional yang dapat digunakan.
6. **CMS dan Admin:** backend CMS lebih maju daripada Admin Workspace; Navigation, Media, kebijakan, Homepage, Gallery, dan pengelolaan konten belum seluruhnya tersedia sebagai workflow UI. Identity/staff lifecycle belum lengkap untuk suspend/reactivate/disable dan pencabutan session.
7. **Frontend quality:** Header mobile belum mengikuti komposisi tersendiri tanpa hamburger/drawer. Belum ditemukan browser E2E, component test, atau automation accessibility yang membuktikan alur utama.
8. **Operasional dan rilis:** pemeriksaan awal basis data klien yang sudah berisi data/rehearsal, staging, penyiapan akun penyedia, simulasi pemulihan, monitoring, dan release evidence tetap menjadi gate terpisah. CI dengan ephemeral database tidak membuktikan kesiapan production.

#### B. Perubahan PR #177 yang perlu dipertahankan

Perubahan berikut merupakan fondasi bernilai dan tidak boleh dihapus hanya karena workflow belum lengkap. Setiap item tetap harus lulus build/test dan pemeriksaan integrasi sebelum dinyatakan selesai.

- Catalog source/Pricing: PricePackage, tier, Meeting Point, Add-on, mapping eligibility, validasi ownership, nominal uang dalam string desimal, optimistic concurrency, idempotency, dan audit transaksi.
- TravelProduct public read dan snapshot registry sebagai fondasi validasi/proyeksi publik; ini belum menggantikan lifecycle Admin dan snapshot builder.
- PackageExclusion persistence serta GET/PUT management API, setelah build, route-level authorization, concurrency, replay, audit, dan publication projection tervalidasi.
- CMS Navigation/FAQ/Gallery/SiteConfiguration backend, CMS Page revision/publish, Direktori Tim, serta media lifecycle dengan permission/step-up/audit.
- Expense read/create/void, Finance Adjustment/Reconciliation, CrewProfile/CrewRoster, Departure read, serta PaymentAttempt persistence.
- Migrasi dan pengujian perilaku PostgreSQL yang menegakkan constraint, immutability, isolation, dan concurrency.
- Perbaikan CI workflow dan dokumentasi monorepo selama tidak mengurangi kontrol atau acceptance.

#### C. Pekerjaan PR yang masih sebagian

- Catalog/Pricing: PackageInclusion API, TravelProduct Admin lifecycle, snapshot builder, quote, preview/publish, serta UI belum lengkap.
- Scheduling: Departure read tersedia, tetapi mutation, capacity, availability, reschedule, dan pembatalan belum lengkap.
- Booking/Payment/Refund: PaymentAttempt baru persistence; checkout, Midtrans normal, Refund normal, dan payout normal belum tersedia.
- CMS: backend memiliki banyak kemampuan, tetapi UI Admin dan integrasi semua field Owner-editable belum lengkap.
- Finance: sebagian operasi Expense/Adjustment/Reconciliation tersedia, tetapi report/export, attachment, dan UI belum lengkap.
- Identity/RBAC: sebagian lifecycle tersedia; invitation/staff lifecycle dan grant route belum lengkap.
- Crew/Roster: backend tersedia tetapi grant dan UI/E2E belum lengkap.
- Media: backend cukup kuat, tetapi UI dan pengujian penerimaan melalui browser belum lengkap.
- Frontend: API publik integration dan error/empty-state handling belum selesai; jumlah route yang sama tidak menunjukkan workflow sudah terhubung.
- Test: unit/SQL/PostgreSQL tests bertambah, tetapi belum membuktikan seluruh HTTP guard/permission/CSRF, browser workflow, responsive, dan accessibility.

#### D. Ketidaksesuaian atau kemunduran khusus branch PR

1. **CI blocker pada exact head f32b1051c1ffbf26ed7e2f4d713f96e475d14405.** Run #50761774255 berstatus FAILURE. PostgreSQL migration, schema assertions, preflight/behavior checks, dan Rush lint berhasil; Build API and database dependency graph gagal. Web build, trusted Finance importer/backup runtime, typecheck, dan Rush tests dilewati. Root cause harus diambil dari log build, diperbaiki, lalu seluruh langkah lanjutan dijalankan ulang pada SHA baru.
2. **RBAC provisioning:** permission row/grant belum lengkap untuk Finance Adjustment/Reconciliation/Expense void, Payment Exception, Refund Payout Exception, Crew/Roster, serta Identity Invitation. PermissionsGuard default-deny dan tidak ada Owner bypass; setiap controller harus dipetakan ke permission row, Owner/Admin grant, dan positive/negative HTTP tests. Jangan memakai wildcard atau bypass.
3. **D4 Payment schema:** rekonsiliasi target D4 dengan Prisma/migration untuk nama provider field, payment_stage composite binding, dan payment_exceptions.payment_attempt_id. Pertahankan fakta historis; jangan mengubah schema berdasarkan tebakan. Periksa seluruh FK, constraint, migration, generated client, dan test sebelum menetapkan bentuk final.
4. **D5/API mismatch:** selaraskan Package/PackageInclusion route, Expense categoryId vs expenseCategoryId, optionality description, TravelProduct lifecycle, dan error mapping listAddOns. Kontrak menjadi sumber keputusan; bila kontraknya salah, ajukan perubahan eksplisit sebelum source diubah.
5. **D7/frontend mismatch:** ganti mobile hamburger/drawer dengan komposisi Header mobile terpisah sesuai kontrak; implementasikan Product Workspace Review dan workflow Admin yang dijanjikan. Review bukan checklist dan bukan preview CMS.
6. **Media policy:** verifikasi seluruh purpose dan alur bukti berdasarkan D8. Temuan historis REFUND_PROOF JPEG/PNG-only harus diperiksa terhadap kontrak media terbaru dan seluruh jalur DTO/service/storage/scanner; jangan memperluas atau mempersempit MIME secara parsial.
7. **Frontend data/error states:** repository yang selalu mengembalikan array kosong dan catch-error yang menyamarkan kegagalan harus diganti dengan integrasi API yang membedakan empty state sah, loading, dan service error.
8. **Idempotency Expense:** kunci retry harus stabil untuk satu logical operation sampai hasil diketahui; jangan membuat key baru untuk retry operasi yang sama.
9. **D7 dokumentasi:** sisa narasi/campuran bahasa dan rujukan placeholder perlu dirapikan tanpa mengubah pemilik kontrak atau isi teknis.
10. **D4 dokumentasi:** bagian audit schema masih memiliki prosa bahasa Inggris dan angka/status historis yang perlu diberi label sebagai catatan historis atau diperbarui berdasarkan fakta terkini. Jangan menghapus audit historis yang masih berguna.
11. **Kesalahan input:** generic Error pada invalid query isActive harus menjadi domain/HTTP validation error yang sesuai dan diuji sebagai 4xx, bukan 500.
12. **Atomicity:** mutasi bisnis harus mempertahankan atomicity dengan AuditEvent/Outbox sesuai kontrak; uji rollback bila salah satu langkah gagal.

#### E. Rekonsiliasi dokumen induk dan keputusan Owner

Tidak ada perubahan D1–D10 dalam pencatatan daftar ini. Sebelum source/schema yang kontraknya berbeda diubah, lakukan rekonsiliasi berikut:

- **D1/D2:** tambahkan keputusan eksplisit bahwa kolaborasi/fitur public figure atau influencer bukan bagian dari NUN ADVENTURE V1. Ini pencatatan keputusan yang sudah disepakati, bukan pengajuan fitur baru.
- **D4:** tetapkan satu model final PaymentAttempt/PaymentTransaction/PaymentException berdasarkan keputusan V1 dan kebutuhan provider; cocokkan D4, Prisma, migration, FK, serta SQL tests.
- **D5:** tetapkan kontrak final PackageInclusion dan route Package, TravelProduct lifecycle (draft/Review/publish/unpublish), serta Expense field/optionality. Perbedaan harus diselesaikan sebagai keputusan kontrak, bukan disembunyikan dengan adapter ambigu.
- **D7:** pertahankan keputusan mobile terpisah tanpa hamburger/drawer dan Review full-page berbasis komponen publik; perbaiki source agar sesuai. Rapikan narasi bahasa campuran dan placeholder/typo referensi.
- **D8:** lengkapi permission catalog dan role grant matrix per controller/action, termasuk Owner/Admin, invitation, Finance, Payment exception, Refund exception, dan Crew/Roster. Tidak ada Owner bypass.
- **D9:** tidak perlu mengubah kontrak hanya untuk menyatakan runtime belum siap. Perbarui hanya jika audit membuktikan prosedur/kontrak operasionalnya sendiri tidak sesuai; status evidence tetap di tracker.
- **D10:** pertahankan acceptance yang belum terpenuhi; tambahkan test yang membuktikan perilaku aktual. Jangan menghapus acceptance karena source belum tersedia.
- **Seluruh D1–D10:** narasi, penjelasan, persyaratan, dan acceptance menggunakan bahasa Indonesia. Pertahankan identifier, nama endpoint, class, field, permission, enum/status, SQL, dan istilah teknis baku dalam bahasa Inggris. Jangan melakukan terjemahan massal yang mengubah makna atau menghapus catatan historis.
- **D3/D6:** tidak perlu menyalin status implementasi ke dokumen domain/arsitektur; status aktual tetap hanya di tracker.

#### F. Urutan perbaikan dan gerbang penerimaan

**Tahap 0 — Baseline dan CI**
- Kunci baseline main dan head PR; pastikan branch tetap fast-forward dari main dan tidak ada perubahan langsung ke main.
- Ambil log lengkap kegagalan CI exact-head, perbaiki blocker build, jalankan lint/build/typecheck/test seluruh Rush, migration PostgreSQL, schema assertions, SQL behavior, dan integration tests.
- Acceptance: CI hijau pada exact SHA; tidak ada langkah penting yang dilewati; hasil dan SHA dicatat.

**Tahap 1 — Kontrak, bahasa, dan schema reconciliation**
- Audit ulang D1–D10 terhadap keputusan Owner; perbaiki bahasa Indonesia dan ketidaksesuaian D4/D5/D8 setelah keputusan teknis yang diperlukan jelas.
- Cocokkan Prisma, seluruh migration, FK/unique/check/trigger, DTO, controller route, permission, dan test.
- Jalankan populated-data preflight read-only sebelum perubahan migration berisiko; jangan mengarang backfill.
- Acceptance: satu kontrak konsisten per capability; migration additive/forward-only; schema assertions dan pengujian perilaku PostgreSQL lulus; keputusan tidak saling bertentangan.

**Tahap 2 — Security/RBAC dan fondasi bersama**
- Lengkapi permission rows/grants granular dan role matrix; uji OWNER, ADMIN, role tanpa izin, resource lintas scope, CSRF, MFA step-up, audit actor provenance, serta idempotency.
- Perbaiki error mapping dan transaction/audit atomicity.
- Acceptance: seluruh controller terpetakan ke permission; positive dan negative HTTP tests membuktikan akses; tidak ada wildcard/Owner bypass; kegagalan transaksi tidak meninggalkan mutasi parsial.

**Tahap 3 — Catalog/Pricing/Product Workspace**
- Lengkapi PackageInclusion/Exclusion API; TravelProduct Admin lifecycle; snapshot builder dari sumber resmi Catalog/Pricing/itinerary/media; quote sesuai aturan harga V1; draft/Review/publish/unpublish.
- Review harus privat, berupa halaman penuh, menggunakan komponen publik yang sama, mengikuti viewport aktual, meninjau revision tersimpan terbaru, dan menjadi tidak berlaku bila draf berubah. Publish hanya boleh menerbitkan revision yang telah ditinjau dan lolos validasi; draf tidak boleh masuk ke endpoint/cache publik.
- Acceptance: inclusion/exclusion aktif terurut masuk snapshot baru; item nonaktif tidak ditampilkan; revision immutable; revision lama tanpa exclusions dibaca sebagai array kosong; public hanya membaca published pointer; Booking lama tetap memakai snapshot historis.

**Tahap 4 — Scheduling, capacity, dan Operations**
- Lengkapi Departure mutation, availability, capacity hold/allocation/release, reschedule/cancellation, roster, TripExecution, checklist, dan history sesuai batas V1.
- Acceptance: concurrent allocation tidak melebihi kuota; hold expiry/release dan rollback konsisten; reschedule/cancellation menghasilkan history/audit; tidak ada attendance/check-in.

**Tahap 5 — Booking/Participant/Payment**
- Implementasikan checkout guest, validasi peserta, immutable financial snapshot, PaymentObligation, capacity allocation, public access grant, dan Outbox dalam transaksi atomik.
- Implementasikan PaymentAttempt lifecycle, Midtrans Snap, webhook signature verification, rekonsiliasi Get Status, late/duplicate/out-of-order callback handling, dan PaymentTransaction.
- Acceptance: DP tepat 50% atau FULL 100%; hanya pilihan harga yang dipilih dijumlahkan; tidak ada operational cost/tax/profit engine; duplicate request/callback tidak menggandakan transaksi; kapasitas dan Booking tidak terpisah; historical snapshots immutable.

**Tahap 6 — Refund/Finance**
- Implementasikan Refund normal, kalkulasi sesuai rentang kebijakan, Admin approval/rejection, payout, ledger/reconciliation, Expense attachment, report/export.
- Acceptance: nilai refund sesuai aturan; satu payout per refund; exception flow terpisah; ceiling/reconciliation invariant tidak dapat dilampaui; attachment mengikuti purpose/visibility/scan/retention; export memiliki audit dan tidak membocorkan PII.

**Tahap 7 — CMS/Identity/Crew/UI Admin**
- Lengkapi UI Navigation, Media, SiteConfiguration, Homepage, Gallery, policy links, Direktori Tim, Identity/staff lifecycle, Crew/Roster, Finance, dan Admin workspace sesuai permission.
- Acceptance: Owner mengelola konten melalui field terstruktur; Admin menyelesaikan operasi rutin tanpa approval Owner yang tidak diperlukan; draft privat; publik hanya versi published; suspend/reactivate/disable/session revocation teruji.

**Tahap 8 — Frontend, browser E2E, accessibility**
- Hubungkan public catalog dan UI Admin ke API nyata; bedakan empty/loading/error; implementasikan mobile Header terpisah tanpa hamburger/drawer; checkout dan booking status nyata.
- Tambahkan browser E2E, component tests, accessibility automation, responsive tests, dan visual regression terpilih.
- Acceptance: alur utama desktop dan mobile lulus pada browser; Review tidak bocor; 404/fallback/cache sesuai kontrak; keyboard/screen-reader/accessibility checks lulus.

**Tahap 9 — Operasional dan release readiness**
- Jalankan populated-client rehearsal, backup verification dan controlled simulasi pemulihan, staging, penyiapan akun penyedia, secret rotation, monitoring/alerting, trusted worker/proxy checks, serta isolation tests per instalasi.
- Acceptance: seluruh evidence environment-spesifik disimpan; tidak ada klaim production-ready dari CI ephemeral; release hanya setelah Owner menerima hasil akhir.

#### G. Aturan pelaksanaan

- Remediasi dilakukan terpusat pada branch remediation/audit-findings-2026-12-20; main tidak disentuh langsung dan PR #177 tetap DRAFT.
- Setiap batch wajib memperbarui tracker ini, menjalankan test relevan, dan mencatat exact SHA serta hasil CI.
- Perubahan D1–D10 hanya dilakukan pada dokumen pemilik kontrak setelah discrepancy dan dampaknya dijelaskan; jangan menyalin status implementasi ke semua dokumen.
- Tidak ada perubahan scope V1, schema, business rule, atau data migration berdasarkan asumsi.
- Daftar ini menjadi peta remediasi tunggal. Temuan baru ditambahkan ke bagian terkait di tracker, bukan dibuat sebagai dokumen progres paralel.

**Status daftar final:** disusun berdasarkan audit dua jalur; belum berarti seluruh remediasi telah dikerjakan. Source code dan D1–D10 tidak diubah dalam batch penyusunan daftar ini.


### 8.38 Perbaikan blocker CI pertama — 2026-12-21

- Log job CI #50761774255 telah diperiksa. Kegagalan Build API berasal dari TypeScript TS2551 pada catalog-pricing.service.ts:520: PackageRow mendefinisikan updated_at, tetapi proyeksi GET PackageExclusions membaca parent.updatedAt.
- Perbaikan dilakukan dengan membaca parent.updated_at. Tidak ada perubahan kontrak API, skema database, atau perilaku bisnis.
- Commit perbaikan: cd6f28b9d8225c47fe17e9491af05e9f90185ed6.
- Validasi berikutnya wajib dijalankan pada exact head terbaru. Status lulus belum diklaim sebelum seluruh job selesai; khususnya build API, web build, typecheck, Rush tests, dan langkah integrasi yang sebelumnya terlewati.


### 8.39 Validasi CI exact head dan pemeriksaan awal RBAC — 2026-12-21

- GitHub Actions CI run #50772324598 berjalan pada head PR yang tepat `286c6203b3a5a0c1aa886dbeba743e5699d1ed64` dan berstatus `success`.
- Seluruh job `Build, lint, typecheck and test` selesai sukses. Langkah yang terverifikasi mencakup validasi Prisma, migration PostgreSQL 18.7, schema catalog, preflight read-only, behavior assertions untuk CMS/Media/Catalog/Finance/Identity/Payment/Departure, lint, API/database build, web build, typecheck, dan Rush tests. Tidak ada langkah utama yang dilewati pada run ini.
- PR #177 tetap OPEN/DRAFT, base `main`, head `remediation/audit-findings-2026-12-20`; `main` tidak diubah. GitHub saat pemeriksaan melaporkan `mergeable: true`, yang tidak mengubah gerbang rilis atau izin merge.
- Pemeriksaan awal D8 terhadap kontrak keamanan dan migration terbaru mengonfirmasi grant OWNER/ADMIN untuk Catalog/Pricing, Scheduling Departure read, Finance Expense read, dan Finance Expense create. Guard tetap default-deny dan tidak memiliki Owner bypass.
- Daftar permission lain yang belum memiliki provisioning/grant harus diverifikasi terhadap seluruh controller, migration, dan test sebelum menambah migration. Tidak ada grant baru yang dibuat pada batch ini agar tidak memberi akses berdasarkan asumsi.
- Tahap 0 (CI exact-head) diterima. Pekerjaan berikutnya melanjutkan Tahap 1/2: audit kontrak D4/D5/D8 terhadap Prisma, migration, controller, dan pengujian perilaku PostgreSQL; setiap perbedaan schema/kontrak yang memerlukan keputusan Owner tetap ditahan, sedangkan gap implementasi yang sudah ditentukan kontrak akan diperbaiki secara forward-only.


### 8.40 Perbaikan kontrak Expense dan temuan rekonsiliasi D4/D8 — 2026-12-21

#### Expense API/UI

- D5/API menetapkan request Expense memakai `expenseCategoryId` dan `description?`. Source sebelumnya memakai `categoryId` dan mewajibkan `description`, meskipun Prisma serta D4 DatabaseSchema sudah mengizinkan `expenses.description` NULL.
- DTO, service, unit test, dan Finance Expense UI diselaraskan ke `expenseCategoryId`; description kini opsional, tetap divalidasi minimal 3 dan maksimal 1.000 karakter bila dikirim.
- UI Finance mengirim field `description` hanya bila tidak kosong. Idempotency-Key kini dipertahankan untuk percobaan ulang dengan payload yang sama ketika hasil permintaan belum pasti; key dilepas setelah berhasil atau respons 4xx non-conflict memastikan operasi ditolak. Jika payload diubah setelah hasil ambigu, server tetap menolak penggunaan key yang sama dengan payload berbeda.
- Perubahan source:
  - DTO: `ffaf72f483002d36f262610093a312466cf52436`
  - Service: `7ba88ae7539c0496ae053fb1ace17e4d2026253e`
  - Unit test: `768b8c7cafb67a919eadef4ec78d200dd1322058`
  - UI: `678e95b434ef3568b1e0658c80df7b33b8678bb7`, `2ae035d96a7311ab9ac198a5d34a9f90e1de7985`
- CI untuk batch source ini belum diverifikasi pada exact head saat catatan ini ditulis.

#### Rekonsiliasi D4 Payment

- Prisma dan migration PaymentAttempt terbaru sudah menambahkan tabel dan FK PaymentTransaction→PaymentAttempt, tetapi nama kolom fisik masih `provider` dan `amount`, sedangkan target schema D4 menyebut `provider_code` dan `amount_expected`; field `payment_method` juga belum ada pada model/migration.
- D4 mencatat `payment_exceptions.payment_attempt_id` sebagai target additive, tetapi model Prisma dan migration yang diperiksa belum menyediakan kolom/FK tersebut. Trigger immutability M3B juga belum memasukkan field itu dalam daftar fakta yang tidak boleh diubah.
- D4 masih memiliki kalimat historis bahwa PaymentAttempt belum tersedia pada baseline Prisma, padahal migration `20261221120000_payment_attempt_persistence` sudah membuatnya. Catatan implementasi harus diperbarui setelah rekonsiliasi fisik selesai.
- Belum ada perubahan schema/migration pada batch ini. Perubahan ditahan sampai seluruh kontrak Payment dan kebutuhan field provider dipastikan konsisten; jangan menebak tipe/allowlist `payment_method` atau mengubah data historis.

#### Pemeriksaan awal D8 RBAC

- `PermissionsGuard` terbukti default-deny dan tidak memiliki Owner bypass.
- Controller Finance Expense void, Finance Adjustment/Reconciliation, Crew Roster, Payment Exception, Refund Payout Exception, dan Identity Invitation memakai permission exact masing-masing.
- Migrasi yang diperiksa menunjukkan beberapa capability hanya membuat permission row tanpa role grant (Crew Roster dan Refund Payout Exception); migration Expense void, Finance Adjustment/Reconciliation, serta Identity Invitation juga belum menunjukkan provisioning/grant lengkap. Finance Expense read/create dan Catalog/Pricing grants OWNER/ADMIN sudah tersedia.
- D8 menetapkan `identity.user.invite` untuk OWNER, bukan ADMIN. D8 juga melarang grant otomatis `booking.*`, `payment.*`, `finance.*`, dan `scheduling.*`; setiap grant domain harus eksplisit. Karena itu role matrix Finance/Payment/Scheduling tidak diubah berdasarkan asumsi. Perlu penetapan Owner per permission yang belum memiliki grant.
- Belum ada migration RBAC baru pada batch ini.

**Status batch:** Expense source diselaraskan ke kontrak; CI menunggu exact head. D4 schema reconciliation dan role grant matrix tetap menjadi blocker kontrak sebelum implementasi terkait dilanjutkan.


### 8.41 Provisioning permission undangan staf sesuai D8 — 2026-12-21

- Pemeriksaan D8 dan `IdentityLifecycleController` menunjukkan endpoint create/resend/revoke invitation memakai `identity.user.invite`, tetapi migration sebelumnya belum membuat permission row/grant yang dibutuhkan. `PermissionsGuard` default-deny sehingga endpoint tidak dapat dipakai meskipun Owner telah login.
- D8 menetapkan `identity.user.invite` diberikan kepada OWNER dan tidak diberikan kepada ADMIN secara default. Migrasi forward-only `20261221150000_identity_invitation_permissions` kini membuat permission tersebut dan memberi grant hanya kepada system OWNER; tidak membuat akun atau assignment `user_roles`.
- Ditambahkan PostgreSQL behavior test `identity_invitation_role_permissions_behavior.sql` yang memastikan OWNER menerima grant dan ADMIN tidak menerimanya.
- CI workflow kini menjalankan assertion tersebut setelah identity token persistence test.
- Perubahan:
  - Migrasi: `7cbf571300f532794118f5a1efa1a966d5d6bba1`
  - Behavior test: `275ecbde013d5c990ba7587b9f98b8681e35d299`
  - CI workflow: `87340aa42648f74c3bafed4063ec5dfdb226750e`
- Validasi migration/test baru menunggu CI pada exact head terbaru. Grant Finance/Payment/Scheduling/Crew lainnya tetap tidak diubah sebelum matriks role disetujui berdasarkan D8 dan keputusan Owner.


### 8.42 Binding PaymentException ke PaymentAttempt — 2026-12-21

- D4 DatabaseSchema sudah mendefinisikan `payment_exceptions.payment_attempt_id` sebagai target additive dan mewajibkan FK ke PaymentAttempt yang sesuai. Model Prisma serta migration sebelumnya belum memiliki field/relasi tersebut.
- Migrasi forward-only `20261221160000_payment_exception_attempt_binding` menambahkan kolom nullable, composite FK ke pasangan PaymentAttempt/PaymentObligation/currency, CHECK bahwa attempt yang terikat harus memiliki PaymentObligation, dan index lookup. Receipt legacy/unmatched tetap dapat memiliki `payment_attempt_id = NULL`; tidak ada backfill atau perubahan data historis.
- Fungsi trigger M3B diperbarui agar `payment_attempt_id` menjadi bagian dari immutable receipt identity. Relasi Prisma ditambahkan pada PaymentException dan PaymentAttempt.
- `payment_attempt_behavior.sql` kini memeriksa keberadaan composite FK, CHECK obligation, dan guard immutability.
- Perubahan:
  - Migrasi: `6705912689e47d5031791ce072f3bb3027c2d6ed`
  - Prisma schema: `40ae17dc54a7867bf75d70b2162fa51dad4f5d0f`
  - PostgreSQL behavior assertion: `726486f30576ef2dd1defbee17f0c4db5103941c`
- Validasi Prisma/migration/behavior test menunggu CI pada exact head terbaru. Ketidaksesuaian nama kolom PaymentAttempt (`provider`/`amount` vs target D4 `provider_code`/`amount_expected`) dan ketiadaan `payment_method` belum diubah karena rekonsiliasi keseluruhan kontrak Payment masih berlangsung.


### 8.43 Grant operasional Crew untuk OWNER/ADMIN sesuai batas data privat — 2026-12-21

- D8 mendefinisikan CrewProfile dan DepartureCrewRoster sebagai operasi Admin, dengan permission privat `crew.pii.read` yang terpisah, terbatas pada Departure, wajib reason dan AuditEvent.
- Mengikuti keputusan Owner bahwa Admin harus dapat menyelesaikan operasi rutin tanpa bottleneck persetujuan Owner, migration `20261221170000_crew_role_permissions` memberi `crew.read`, `crew.manage`, `operations.crew.roster.read`, dan `operations.crew.roster.manage` kepada OWNER serta ADMIN.
- Akses kontak privat `crew.pii.read` hanya diberikan kepada OWNER pada baseline. ADMIN tidak mendapat akses massal/privat secara default; permission terpisah tetap dapat dievaluasi bila kebutuhan operasional nyata memerlukannya, dengan reason dan audit.
- Ditambahkan PostgreSQL behavior test `crew_role_permissions_behavior.sql` dan langkah CI khusus untuk memastikan matrix tersebut.
- Perubahan:
  - Migrasi: `6e49e221347fdc343b5911bdf80b2df331ed1b73`
  - Behavior test: `2544eb0d1cb820a7f18c5eb7fab652d73090bcd7`
  - CI workflow: `313af0f8f9d94cde619771650967b5bc4726c380`
- Validasi exact-head masih menunggu CI setelah batch ini. Grant Finance/Payment dan akses PII kru untuk ADMIN tidak ditambahkan tanpa keputusan role matrix yang eksplisit.


### 8.44 Koreksi assertion SQL grant Crew — 2026-12-21

- Pemeriksaan ulang file `crew_role_permissions_behavior.sql` menemukan nama variabel PL/pgSQL berpotensi ambigu dengan kolom `permission_id`. Variabel diganti menjadi `v_permission_id` dan seluruh pembandingan diperiksa ulang.
- Koreksi test: `238e0b8ccbec6852149b987eb8a624a8a924d025`.
- CI exact-head tetap menjadi bukti wajib untuk migration dan behavior assertion Crew/Identity/Payment/Expense.


### 8.45 Perbaikan typecheck CI pada unit test Expense — 2026-12-21

- CI run #50774722537 untuk PR head `5aa9bcd890c3564d2fcc983fa1f41acb4da519d1` menyelesaikan migration PostgreSQL, seluruh assertion schema/behavior, lint, build API/database/web, dan runtime importer/backup checks. Tahap `rush typecheck` gagal pada satu error TS2379 di `expense-create.service.spec.ts`: test mengirim properti `description: undefined`, yang tidak sesuai `exactOptionalPropertyTypes`.
- Kontrak tetap `description?: string`; tidak mengubah DTO maupun runtime contract. Test sekarang membentuk objek request dengan menghilangkan properti `description` melalui destructuring, sehingga benar-benar menguji field yang tidak dikirim.
- Perubahan test: `618a26f5e037f76de1ba739b60b42e7f4c6b2e93`.
- CI exact-head untuk perbaikan ini belum selesai/terdeteksi pada saat catatan ditulis. Tahap Rush tests sebelumnya dilewati karena typecheck gagal; harus dibuktikan ulang setelah typecheck lulus.


### 8.46 Perbaikan lint CI pada unit test Expense — 2026-12-21

- CI run #50776142201 pada merge SHA `a651fce96c4472186db67b680c53e68380e90a8c` (PR head `ca067ddeed14247c4ddd9b846e0151ab64759f4e`) gagal di `rush lint`, bukan pada migration/database assertions. Lint menemukan `_description` tidak digunakan di `expense-create.service.spec.ts` (ESLint `@typescript-eslint/no-unused-vars`).
- Test tetap menguji request tanpa properti `description`, tetapi objek sekarang dibentuk eksplisit hanya dari field wajib. Tidak ada perubahan kontrak atau service runtime.
- Seluruh PostgreSQL migration dan behavior assertions pada run tersebut lulus; lint API adalah blocker yang teridentifikasi. Build/typecheck/test lanjutan dilewati akibat urutan CI yang berhenti pada lint.
- Perbaikan test: `05c9135fa2ddeb605dbb92229ad29988e60809f0`.
- CI exact-head setelah perbaikan telah lulus pada run #50776536576 (run #3989), SHA `45fa62c15617a65de396cffc552f775ec307add9`. Seluruh 46 langkah utama selesai sukses: Prisma validation/generation, migration PostgreSQL 18.7, schema dan behavior assertions, Rush lint, build API/database dan web, runtime importer/backup checks, Rush typecheck, serta seluruh Rush tests. Tidak ada langkah utama yang dilewati.


### 8.47 Implementasi PackageInclusion API — 2026-12-21

- Pemeriksaan D5, Prisma, dan source memastikan tabel `package_inclusions` serta model `PackageInclusion` sudah tersedia, tetapi route `PUT /admin/pricing/packages/{packageId}/inclusions` belum diimplementasikan.
- Ditambahkan DTO ordered `items[]` dengan `title`, `description?`, `isActive`, dan `sortOrder`; validasi service membatasi 100 item, panjang title/description, sortOrder non-negatif, dan posisi urut unik.
- Ditambahkan endpoint PUT dengan session, permission exact `pricing.package.manage`, CSRF, `Cache-Control: no-store`, serta `Idempotency-Key` wajib.
- Penggantian daftar berjalan dalam satu transaksi: idempotency, row lock pada PricePackage, pembaruan `updated_at` parent, penggantian seluruh child rows, audit event, dan penyimpanan response snapshot. Item aktif maupun nonaktif dipertahankan pada response; urutan deterministik berdasarkan `sortOrder` lalu ID. Tidak ada perubahan skema/migration atau business rule.
- Ditambahkan unit tests untuk normalisasi/validasi dan penggantian atomik + audit.
- Commit:
  - DTO: `45fae6424276e803a837e9165102c5dfc60089ee`
  - Controller: `6e7900547e55c9f5b23a14d90a631b0e6516a0e5`
  - Service: `4e071343da41f36de23e96d0f8f94ab6d60936a1`
  - Unit tests: `e7793c9538cd187787322b734e206038200451d8`
- Validasi batch inclusion lulus pada CI #50777362527 (run #3992), exact head `a1de054e6fa92c85dba35a0443b7ebcc533e2864`: 51/51 langkah sukses, termasuk PostgreSQL migration/behavior assertions, Rush lint, build API/database dan web, runtime checks, typecheck, serta seluruh Rush tests.


### 8.48 Implementasi awal lifecycle Admin TravelProduct — 2026-12-21

- D5 menetapkan route list/create/detail/update draft TravelProduct. Sebelumnya hanya public read/projection tersedia; belum ada Admin runtime untuk mengelola identitas produk dan draft revision.
- Ditambahkan DTO dan controller untuk:
  - GET `/admin/catalog/travel-products` dengan filter participation type/status/search dan pagination tervalidasi.
  - POST `/admin/catalog/travel-products` untuk membuat identitas produk dan revision draft pertama.
  - GET `/admin/catalog/travel-products/{productId}` untuk identitas, pointer, metadata revision, destination/category IDs, dan package summaries.
  - PUT `/admin/catalog/travel-products/{productId}/draft` untuk membuat revision draft baru dengan optimistic concurrency terhadap draft terkini atau published revision sebagai basis edit pertama.
- Create/update memakai permission exact D8 (`catalog.product.create`/`catalog.product.update`), session, CSRF, `Idempotency-Key`, AuditEvent dalam transaksi, dan response snapshot untuk replay. Konten editorial divalidasi oleh `TravelProductSnapshotRegistry`; revision sebelumnya tidak diubah in-place dan draft lama ditandai DISCARDED saat diganti.
- Create menginisialisasi product + revision + penunjuk draf dalam satu transaksi agar deferred pointer guard terpenuhi. Update mengunci product, memeriksa `expectedRevisionId`, menaikkan nomor revision, lalu memindahkan penunjuk secara atomik. Penunjuk/status publikasi tetap dipertahankan ketika draf baru dibuat.
- Ditambahkan unit tests untuk create atomic/idempotent, edit pertama dari published revision, optimistic concurrency setup, dan validasi snapshot.
- Perubahan:
  - DTO: `29d4c2071cace966d26957deff67116babc6deb3`; validasi DTO juga diselaraskan agar menerima slug campuran huruf besar/kecil sebelum normalisasi lowercase oleh service (`40f5ab20cb9b69aac075ea77efcbead35ad72a81`).
  - Service: `1e5b3548b7daff20d2e57af3c43a5b9273de9c14`
  - Controller: `8fe6dddb22b675fadee13c94e7da810922e7fee6`
  - Module registration: `3114f1a679ee28ac8ccc9fe4b9433d90d2a017ae`
  - Unit tests: `c787f599ed68feb7e6efac8711a7997b4bc41297`
- Cakupan belum lengkap: Preview privat full-page, builder snapshot dari relasi source, revision media association/pinning, publish gate termasuk bukti Review revision terbaru, dan unpublish belum diimplementasikan. Tidak ada perubahan skema atau D1–D10 pada batch ini.
- CI exact-head untuk batch lifecycle ini wajib diperiksa sebelum menyatakan implementasi tervalidasi.


### 8.49 Perbaikan CI lifecycle TravelProduct — 2026-12-21

- CI #4000 (`50778583577`) pada merge SHA `61e1127b3929ac7ea11dcb9087ee2e3744f7ee17`: seluruh PostgreSQL schema/migration/behavior assertions, lint, API/database build, web build, runtime checks, dan typecheck berhasil; satu kegagalan berada di unit test `TravelProductAdminService`.
- Test memakai mock hasil INSERT yang mengembalikan ID fixture tetap, sedangkan service menulis audit menggunakan ID acak hasil `randomUUID()` yang dikirim sebagai parameter INSERT. Di PostgreSQL nyata, nilai ID hasil INSERT sama dengan parameter; namun audit lebih tepat merujuk nilai ID yang dikembalikan database, bukan variabel lokal sebelum INSERT.
- Perbaikan: `TRAVEL_PRODUCT_CREATED` memakai `products[0].id` sebagai `AuditEvent.entityId`, dan metadata revision memakai `revisions[0].id` hasil INSERT. Ini menyelaraskan audit dengan row yang benar-benar dibuat dan membuat pengujian mock deterministik tanpa melemahkan assertion.
- Commit perbaikan service: `005de8305fec0666586d4137dd53809c6a3aad9a`.
- CI exact-head setelah perbaikan wajib diperiksa; belum dinyatakan lulus.


### 8.50 Validasi CI dan rekonsiliasi lifecycle TravelProduct — 2026-12-21

- CI #4002 (run ID `50780590390`) SUCCESS pada head PR yang tepat `27530dad5fba2cfa57f23d5e74627c83a6a5f35d`. Seluruh 50 langkah job selesai sukses, termasuk Prisma validation/generation, migration PostgreSQL 18.7, schema catalog assertions, seluruh behavior assertions, Rush lint, build API/database, build web, runtime importer/backup checks, typecheck, dan seluruh Rush tests. Tidak ada step utama yang gagal atau dilewati.
- Pemeriksaan ulang D1–D10 pada branch PR dan source Catalog mengonfirmasi kontrak TravelProduct: snapshot publik harus dibangun dari relasi sumber dalam transaksi publish; media harus dipin ke TravelProductRevision; public read hanya memakai published revision; publish/unpublish atomik dan mempertahankan revision historis. Tidak ditemukan kebutuhan mengubah aturan bisnis V1 untuk bagian tersebut.
- Ditemukan celah kontrak yang belum dapat diimplementasikan tanpa keputusan persistence: D7 mensyaratkan hanya revision terbaru yang telah di-Review boleh dipublikasikan; D5 baru mendefinisikan endpoint Preview dan Publish serta belum mendefinisikan command/payload untuk mencatat Review; D4 TravelProductRevision belum memiliki kolom atau entitas bukti Review. Membuka Preview saja tidak membuktikan pengguna telah menyelesaikan pemeriksaan halaman penuh. Jangan menambah schema atau melemahkan publish gate sebelum mekanisme bukti Review ditetapkan.
- Source lifecycle Admin saat ini baru list/create/detail/update draft; Preview, snapshot builder, media association/pinning, publish, dan unpublish belum tersedia. Pekerjaan lanjutan pada bagian tersebut menunggu penyelarasan mekanisme Review di kontrak D4/D5/D7.


### 8.51 Mekanisme Review TravelProduct, sinkronisasi kontrak, dan matriks status — 2026-12-21

**Keputusan Owner yang diterapkan**
- Owner menyetujui penyimpanan bukti Review secara terpisah untuk setiap revision. Review merupakan konfirmasi eksplisit setelah Admin/Owner memeriksa pratinjau halaman penuh; membuka Preview saja tidak mencatat Review.
- Bukti Review disimpan append-only pada `travel_product_revision_reviews`, terikat dengan pasangan revision/product, reviewer, dan waktu. Bukti revision lama tetap historis dan tidak berlaku untuk revision draft baru.
- Permission baru `catalog.product.review` diberikan secara eksplisit kepada OWNER dan ADMIN. Review menggunakan SessionAuth, PermissionsGuard, CSRF, Idempotency-Key, no-store, dan AuditEvent dalam transaksi yang sama.
- Service mengunci TravelProduct dan menolak Review jika revision bukan `current_draft_revision_id` atau bukan berstatus DRAFT. GET detail menampilkan bukti Review yang terkait dengan current draft saja.
- Kontrak Publish kini mewajibkan bukti Review pada revision aktif yang tepat sama. Gerbang publikasi runtime belum selesai karena endpoint Publish dan snapshot builder belum diimplementasikan; jangan menandai siklus hidup selesai sebelum gerbang tersebut benar-benar dijalankan dan diuji.

**Perubahan kode/schema/kontrak**
- Migrasi baru: `20261221180000_travel_product_revision_reviews` — tabel append-only, composite FK ke revision/product, FK reviewer, index, trigger immutability, permission `catalog.product.review`, grant OWNER/ADMIN.
- Prisma schema menambahkan `TravelProductRevisionReview` dan relasi User/TravelProductRevision.
- API: DTO `ReviewTravelProductRevisionDto`, endpoint `POST /admin/catalog/travel-products/{productId}/review`, validasi current DRAFT, idempotency response snapshot, AuditEvent, serta pembacaan status Review current draft.
- Unit tests menambahkan skenario Review berhasil dan stale revision ditolak. PostgreSQL schema catalog assertions memeriksa tabel, composite FK, trigger immutability, permission, serta grant OWNER/ADMIN.
- Kontrak diselaraskan pada D3 DomainModel, D4 DatabaseSchema, D5 APIContracts, D6 SystemArchitecture, D7 FrontendSpecification, D8 SecuritySpecification, D9 RuntimeOperations, dan D10 TestingAndRelease. D1 ProductRequirements dan D2 BusinessRules tidak diubah karena tidak ada perubahan kebutuhan/aturan bisnis produk.
- Commit implementasi utama: schema `c760d586a23fb9994cd16e17918d930b88201e1c`; migration `258df94376dd4df2fed8166cd70e0c517614cc5d`; service `d8607ef304335bed040dc7d2bd38b94c2829151e`; DTO/controller `0bda276308292a2319a88f0014b0b1abe5b13570` / `f00c0ffcefab959551b65fdf34ef2bbe7fc97a72d`; GET review status `f700f22d3d1ae360c172321c9caaa0fd7cd88050`; unit tests `8008a5b3021f35e9e52158503bb045e0bcc2a411`; PostgreSQL assertion `3fc2a504b9a69305995bfad7b8cb18468275599c`.
- Commit kontrak: API `72385b8db383f408f2242a97f97bcdc3a53bc173`; D4 `980db822c71060e2f7ebe802e218b170ae38c60f`; D3 `b6e290566bf237c82e3139d132be1f3c3955d7b0`; D7 `e36c92a944a992522f5c9907677c221f62af75a2`; D8 `8b5b502fc9dc249c3ee3951892775d8d26087da4`; D10 `bcb8a630eb64665b40b52a4d461f4a42c2da049c`; D6 `4963cf16e3d7741f5064bc5364fddb332618c658`; D9 `be0213426b6a11fd612e0fe04e95ead859ffb7ca`.

**Bahasa dokumentasi**
- Belum dapat dinyatakan bahwa seluruh D1–D10 sudah 100% Bahasa Indonesia. Bahasa utama sebagian besar dokumen adalah Bahasa Indonesia, tetapi audit sampling menemukan paragraf/catatan tabel/acceptance criteria berbahasa Inggris yang masih perlu diterjemahkan. Istilah teknis, nama entity/field/API/permission/status, SQL, dan identifier dipertahankan dalam bentuk kanonis.
- `ImplementationProgress.md` menggunakan Bahasa Indonesia untuk catatan pekerjaan dan keputusan, dengan istilah teknis yang diterima; tetapi entri historis masih memiliki sejumlah label/kalimat bahasa Inggris. Audit dan penyelarasan bahasa seluruh D1–D10 serta tracker belum selesai dan tidak boleh diklaim selesai.
- Perubahan kontrak di atas ditulis dalam Bahasa Indonesia. Audit bahasa menyeluruh dicatat sebagai pekerjaan terpisah dan harus memperbarui tracker ini.

**Matriks gap dan status modul (satu-satunya ringkasan status aktif)**

| Area / modul | Gap atau ruang lingkup | Status |
|---|---|---|
| Baseline `main` dan PR #177 | Isolasi branch, main tidak diubah, PR tetap Draft | ☑ Selesai; PR tetap Draft |
| CI TravelProduct dasar | List/create/detail/update draft dan audit event pada exact head sebelumnya | ☑ Selesai; CI #4002 SUCCESS pada `27530dad...` |
| Review revision TravelProduct | Schema, migration, permission, endpoint, idempotency, AuditEvent, unit/schema assertions | ☑ Selesai pada source; CI #4032 SUCCESS exact head `b10b070...` |
| Preview privat full-page | Endpoint preview aman dan proyeksi yang sama dengan halaman publik | ☐ Belum selesai |
| Snapshot builder Catalog | Bentuk snapshot dari seluruh relasi Catalog/Pricing/itinerary dalam transaksi publish | ☐ Belum selesai |
| Media revision pinning | Validasi asset CATALOG_CONTENT/CLEAN/PUBLIC, attach ke revision, urutan dan alt/caption | ☐ Belum selesai |
| Publish / unpublish TravelProduct | Gate bukti Review revision terbaru, validasi relasi/media, pointer atomik, cache invalidation, audit | ☐ Belum selesai |
| PackageInclusion API | Replacement daftar, validasi, optimistic concurrency parent, idempotency, audit | ☑ Selesai; CI #4132 SUCCESS pada exact head `5bc1af11191ce44e711a87b713dd09244673b7c1` |
| Scheduling / Departure / Capacity | Mutasi Departure, kapasitas, hold/allocation/release/reschedule/cancellation | ☐ Belum selesai |
| Booking / Participant / Checkout | Alur Booking atomik, peserta, immutable financial snapshot, capacity allocation dan access grant | ☐ Belum selesai |
| Payment / Midtrans | Snap, PaymentAttempt, webhook signature, rekonsiliasi Get Status dan ledger recognition | ☐ Belum selesai |
| Refund / Payout | Kalkulasi, approval/rejection, satu payout, exception dan audit | ☐ Belum selesai |
| Finance | Adjustment, reconciliation, expense void, laporan dan export Excel/PDF | ◐ Parsial; perlu audit permission/UI/workflow |
| CMS / SiteConfiguration | Header/Footer, CTA, Homepage, FAQ, Gallery, Direktori Tim dan Admin editor terintegrasi | ◐ Backend parsial; UI/integrasi belum selesai |
| Identity / RBAC | Lifecycle user/role, suspend/reactivate, session revocation, matriks permission seluruh controller | ◐ Parsial; audit cakupan masih berjalan |
| Frontend publik dan Admin | Integrasi API, loading/empty/error state, mobile header native-app-like tanpa hamburger/drawer | ◐ Parsial; belum memenuhi seluruh D7 |
| Browser E2E / accessibility | Alur lintas modul, viewport mobile/desktop, keyboard/focus/reduced motion | ☐ Belum selesai |
| Runtime / release | Preflight DB client, rehearsal staging, penyiapan akun penyedia, backup restore, monitoring, release acceptance | ☐ Belum selesai |
| Bahasa D1–D10 | Audit per dokumen, terjemahkan seluruh uraian non-teknis, sederhanakan kalimat, dan periksa konsistensi istilah | ◐ Pemeriksaan awal dan perapian sebagian telah dilakukan; audit lengkap seluruh dokumen belum selesai |
| Bahasa tracker implementasi | Audit dan rapikan seluruh entri historis; pertahankan identifier/istilah teknis | ◐ Catatan baru sudah berbahasa Indonesia; audit dan perapian entri historis masih berjalan |

**Aturan pembaruan matriks:** status hanya boleh menjadi ☑ setelah implementasi, dokumentasi, tes, dan CI pada exact head terkait tervalidasi. ◐ berarti parsial atau menunggu bukti; ☐ berarti belum selesai. Setiap batch lanjutan wajib memperbarui tabel ini dan catatan kronologis pada dokumen ini.


### 8.52 Diagnosis lint CI dan koreksi format — 2026-12-21

- CI #4019 (run ID `50784255829`) pada merge head PR yang membawa source `308c0a60d079c3cfb3e87edd10dcb7a6c2e1313f` gagal hanya pada `rush lint` untuk API: `travel-product-admin.service.ts:186:88 Parsing error: Invalid character`.
- Prisma validation/generation, migration PostgreSQL 18.7, schema catalog assertions, dan seluruh behavior SQL assertions pada run tersebut telah melewati tahapnya sebelum lint. Build/typecheck/test tidak dijalankan setelah lint gagal.
- Akar masalah: karakter literal backslash-`n` tidak sengaja masuk ke source TypeScript saat menambahkan field `currentDraftReviews`. Diperbaiki menjadi newline sebenarnya pada commit `5b019c6226587b8b9f19837934f8ae84e80a30a8`. Pemisah paragraf literal pada D5 APIContracts juga dibetulkan pada commit `9c3ec68ab7fd3660ad23ba37be0780111e0de65b`.
- Run #4019 adalah kegagalan nyata dan tidak dihitung sebagai lulus. CI baru untuk exact head `9c3ec68ab7fd3660ad23ba37be0780111e0de65b` terdeteksi sebagai run #4020 / ID `50784546504`, status QUEUED saat dicatat. Validasi akhir menunggu run tersebut atau run exact-head yang lebih baru.


### 8.53 Penguatan invariant Review di database — 2026-12-21

- Bukti Review tidak lagi hanya bergantung pada validasi service. Migration `20261221180000_travel_product_revision_reviews` kini menambahkan trigger `travel_product_revision_reviews_current_draft_guard` yang mengunci baris TravelProduct dan menolak INSERT bila revision bukan `current_draft_revision_id` atau status revision bukan DRAFT.
- Trigger `travel_product_revision_reviews_immutable_trg` tetap menolak UPDATE/DELETE. Ini menjaga bukti Review append-only sekaligus mencegah insert langsung untuk revision stale melalui jalur SQL lain.
- `schema_catalog_assertions.sql` kini memverifikasi kedua trigger tersebut. D4 DatabaseSchema dan D10 TestingAndRelease diperbarui untuk mencerminkan invariant database.
- Commit penguatan migration `85943b2622328e9e94f8689a4a005858f4476553`; assertion `43f6b605b68acd965437166f1bc00e3555ae3bd9`; D4 `beea8adc08ccf7b4feac0003f03617564bfc9b95`; D10 `e7884703ce45c036bfcd65d46493242c37cf6498`.
- CI #4019 gagal pada lint karena literal newline pada source; perbaikan telah masuk. CI #4020 untuk head `9c3ec68...` sempat berjalan tetapi kemudian tersupersede oleh perubahan penguatan DB. CI exact head terbaru wajib diverifikasi sebelum status Review berubah menjadi selesai.


### 8.54 Perbaikan delimiter migration dan sinkronisasi index Prisma — 2026-12-21

- CI #4028 (run ID `50784886987`) memvalidasi Prisma schema/generation, tetapi migration `20261221180000_travel_product_revision_reviews` gagal dengan PostgreSQL SQLSTATE `42601`: delimiter fungsi trigger tertulis `AS $` dan penutup `$;`, bukan dollar-quoted body yang lengkap.
- Delimiter fungsi diperbaiki menjadi `$review_guard$` pada commit `6e47bfdcd96e5a587214d82207eeabd0317d2ec6`.
- Index Prisma `TravelProductRevisionReview` diselaraskan dengan migration: urutan `travel_product_revision_id, reviewed_at DESC, id` dan nama index fisik dipetakan eksplisit pada commit `796bd37f0ccebd70397e41b3022366229316689f`.
- CI #4028 adalah FAILURE dan tidak dihitung lulus. Menunggu CI exact head terbaru setelah perbaikan delimiter/index.


### 8.55 Diagnosis dan perbaikan kegagalan migrasi Review — 2026-12-21

- CI #4030 (run ID `50785188369`) pada PR head `11f1e9e1e44230dff99ec7d8f11a0a76ee677f02` gagal pada langkah **Apply migrations to PostgreSQL 18.7**. Validasi Prisma dan generate client berhasil; seluruh langkah sesudah migrasi dilewati karena kegagalan ini.
- Log PostgreSQL menunjukkan `unterminated dollar-quoted string` pada fungsi `guard_travel_product_revision_review_insert()`. Pembuka fungsi sudah memakai `$review_guard$`, tetapi delimiter penutup aktual di file masih `$;`. Ini adalah kesalahan source migration; catatan §8.54 sebelumnya keliru menyatakan delimiter sudah diperbaiki sepenuhnya.
- Migrasi diperbaiki dengan menutup fungsi menggunakan delimiter yang sama, yaitu `$review_guard$;`. Tidak ada perubahan aturan bisnis, skema, atau kontrak selain memperbaiki sintaks fungsi trigger yang sudah disetujui.
- Commit perbaikan: `2f9f724f47ca681cd4c613e41b14aa0f7ec23555`.
- CI #4030 tetap dicatat sebagai FAILURE dan tidak dihitung lulus. Validasi migrasi, seluruh assertion PostgreSQL, lint, build, typecheck, dan test harus diperiksa ulang pada head PR yang tepat setelah perbaikan ini.


### 8.56 Penyelarasan optimistic concurrency PackageInclusion — 2026-12-21

- Audit ulang menunjukkan PackageInclusion API sebenarnya sudah tersedia pada `PUT /admin/pricing/packages/{packageId}/inclusions`, lengkap dengan validasi daftar, transaksi, idempotency response snapshot, dan AuditEvent. Status ☐ pada matriks sebelumnya tidak akurat untuk keberadaan endpoint; yang belum terpenuhi adalah optimistic concurrency yang diwajibkan D10.
- Berbeda dari PackageExclusion, replacement PackageInclusion sebelumnya memperbarui `PricePackage.updatedAt` tanpa membandingkan versi yang dikirim editor. Dua editor dapat menimpa daftar terbaru tanpa menerima `REVISION_CONFLICT`.
- DTO sekarang mewajibkan `expectedUpdatedAt` ISO 8601. Service membandingkan timestamp parent pada conditional UPDATE; bila parent tidak ada hasilnya 404, bila timestamp stale hasilnya 409. Request hash idempotency mencakup timestamp dan daftar item. Parent update, replacement item, AuditEvent, dan response snapshot tetap satu transaksi.
- Kontrak D5 diperbarui agar identik dengan acceptance D10: `Idempotency-Key` + `expectedUpdatedAt`, response menyertakan `updatedAt`, stale edit ditolak, dan replay tidak membuat audit kedua.
- Unit test memverifikasi conditional update memakai timestamp yang dikirim client. Validasi CI exact head setelah perubahan ini masih menunggu.


## Catatan audit bahasa dokumentasi — tahap 1 (21 Desember 2026)

Pekerjaan pengembangan fitur dihentikan sementara untuk mendahulukan pemeriksaan dan perapian bahasa seluruh dokumen. Bahasa utama dokumentasi adalah Bahasa Indonesia yang jelas, sederhana, konsisten, dan mudah dipahami. Istilah teknis, nama modul, nama tabel/field, endpoint, permission, enum, kode, serta nama standar dipertahankan bila diperlukan; uraian, judul, petunjuk, dan keterangan tetap ditulis dalam Bahasa Indonesia.

- **D1 — Persyaratan Produk:** pemeriksaan awal selesai. Uraian dasarnya sudah berbahasa Indonesia; istilah dan frasa penjelas yang tidak perlu berbahasa Inggris mulai dirapikan. Contoh: judul bagian Header/Footer/Navigation, pengisian konten awal, status halaman terbit, alur Draf–Pratinjau–Terbitkan, dan istilah pembuat halaman. Pemeriksaan menyeluruh terhadap seluruh istilah dan konsistensi silang masih perlu dilanjutkan.
- **D2 — Aturan Bisnis:** pemeriksaan awal selesai. Uraian dasarnya sudah berbahasa Indonesia; beberapa istilah penjelas seperti rencana pembayaran, konfirmasi Booking, pembayaran terlambat, unggah bukti pembayaran, serta model operasional dirapikan. Pemeriksaan menyeluruh terhadap seluruh istilah dan konsistensi silang masih perlu dilanjutkan.
- **D3–D10:** belum dinyatakan selesai. Masih perlu audit per bagian, penerjemahan uraian berbahasa Inggris, penyederhanaan kalimat, dan pemeriksaan konsistensi istilah.
- **Tracker ini:** belum dinyatakan selesai. Catatan historis berbahasa Inggris harus diperiksa dan diterjemahkan tanpa mengubah nama status teknis, kode, SHA, nama workflow, atau bukti historis.

Perubahan dokumentasi pada tahap ini:
- D1: `33248212a717cfe1d7c31dad577c32b6e63c5ddc`
- D2: `9129fa77c12c063042a5f2e9c3761f0b39ab303b`

Tahap ini hanya merapikan bahasa. Tidak ada keputusan produk, aturan bisnis, kontrak teknis, batas V1, atau perilaku sistem yang diubah. Status audit bahasa D1–D10 dan tracker tetap **berjalan**, belum selesai.


## Catatan audit bahasa dokumentasi — tahap 2 (21 Desember 2026)

Pemeriksaan D3 dimulai dari bagian tujuan/model, peta domain, CMS/Media, katalog destinasi, Pricing, Scheduling, Booking, dan Payment. Uraian bahasa Inggris yang ditemukan pada deskripsi kepemilikan data dan istilah penjelas telah dirapikan menjadi Bahasa Indonesia, dengan mempertahankan nama domain, entitas, tabel, field, enum, identifier, serta istilah teknis yang memang menjadi bagian kontrak. Contohnya: sumber kebenaran, revisi yang telah diterbitkan, draf aktif, tampilan publik, aset bersama, siklus hidup penyimpanan, tahap pembayaran, dan referensi pesanan.

Perubahan D3: `38626e3634ea06bf9fec93f68cdd62591311b631`.

D3 masih **dalam pemeriksaan**. Perapian istilah pada bagian yang sudah dibaca bukan bukti bahwa seluruh 1.338 baris telah diaudit. Bagian lanjutan dan konsistensi istilah pada seluruh dokumen tetap harus diperiksa. D1 dan D2 juga masih memerlukan pemeriksaan akhir dan pemeriksaan silang.


## Catatan audit bahasa dokumentasi — tahap 3 (21 Desember 2026)

Pemeriksaan D3 dilanjutkan pada bagian Payment, Operations/Kru, Finance, Notification/Audit, relasi antardomain, aturan PostgreSQL, implikasi keputusan bisnis, batas transaksi lintas domain, dan katalog status/lifecycle. Uraian penjelas yang masih berbahasa Inggris telah dirapikan, antara lain istilah sumber pencairan dana, sumber kanonis bertipe, fakta arus kas, model baca, pembalikan penuh, pembayaran terlambat, mesin status, pekerja latar, dan akses khusus pemohon. Nama status, nama entitas, kode, dan istilah yang menjadi bagian kontrak tetap dipertahankan.

Perubahan D3 lanjutan: `88437048d7166770e13e4d1a202652e1a60dba0a`. Pemeriksaan tambahan dilakukan terhadap hasil penggantian untuk memastikan istilah yang diterjemahkan tidak masuk ke identifier/kode yang harus tetap persis.

D3 tetap **belum selesai**: dokumen perlu ditinjau kembali secara menyeluruh untuk menemukan kalimat yang masih bercampur bahasa, menyederhanakan kalimat yang terlalu padat, dan memeriksa konsistensi istilah di seluruh bagian. Tidak ada perubahan keputusan atau kontrak domain.


## Catatan audit bahasa dokumentasi — tahap 4 (21 Desember 2026)

Pemeriksaan D4 dimulai pada konvensi umum, Identity & Access, CMS/Media/Katalog, Payment/Refund/Finance, serta uraian migrasi dan bukti audit. Judul dokumen diselaraskan menjadi **Skema Basis Data dan Kamus Data PostgreSQL**. Paragraf temuan audit yang sebelumnya berbahasa Inggris telah diterjemahkan. Istilah penjelas seperti penyewaan peralatan, penyewaan armada/kendaraan, fasilitas yang termasuk dalam paket, pemeriksaan awal, media revisi publik, dan pemeriksaan sebelum publikasi juga dirapikan.

Perubahan D4:
- `3eccecc650243516ed0b842a2bdfe1d57bce17df`
- `7ee35ce014c15fa660ae6a7370697bec65ee9949` (pemulihan nama field teknis yang sempat ikut terkena penggantian istilah)
- `1052272f89b284d16079d35106367f916d7077ce`

Pemeriksaan D4 masih berlangsung. Karena dokumen berisi banyak tabel dan uraian historis, seluruh kolom, catatan migrasi, indeks, constraint, nama field, dan contoh SQL harus diperiksa agar perapian bahasa tidak mengubah identifier atau kontrak skema. D4 belum dinyatakan selesai.


## Catatan audit bahasa dokumentasi — tahap 5 (21 Desember 2026)

Pemeriksaan D5 dimulai pada tujuan/batas kontrak, konvensi umum, format respons dan kesalahan, keamanan permintaan, idempotensi/konkurensi, struktur kontrak per domain, serta standar minimum operasi. Uraian yang tidak perlu berbahasa Inggris mulai dirapikan, termasuk istilah format respons, autentikasi, keamanan permintaan, pemantauan sistem, kriteria penerimaan, bukti pengujian, dan perilaku pemutaran ulang.

Perubahan D5:
- `9650f93712cc71f6a2816b2f454b05f7e3fdc0d3`
- `214d141a922010d85e313de68e1dd3613413225e`

Pemeriksaan awal juga menemukan beberapa kalimat yang perlu disederhanakan lebih lanjut agar tidak menjadi campuran istilah yang janggal. Bagian endpoint per domain pada D5 masih sangat panjang dan belum seluruhnya diperiksa. D5 belum dinyatakan selesai; nama endpoint, field, enum, permission, header, dan kode respons harus tetap persis.


## Catatan audit bahasa dokumentasi — tahap 6 (21 Desember 2026)

Pemeriksaan D6 dimulai pada arsitektur dan model pemasangan, batas instalasi, prinsip batas modul, peta kepemilikan, aturan komunikasi antardomain, pola request/transaksi, area aplikasi, serta baseline teknologi. Sejumlah uraian berbahasa Inggris telah dialihkan ke Bahasa Indonesia, misalnya arah ketergantungan, batas penyimpanan, pencadangan/pemulihan, daftar izin, pengelolaan paket, pemeriksaan kompatibilitas, dan perangkat kerja untuk menjaga mutu.

Perubahan D6:
- `d45778597d9e86427e44f85e4609a82b7895a40c`
- `0e0d402fe349250aae69c97a8432d159a6baf513`
- `07a530a6837119602cc13ddd75be3e9f81137da0` (pemulihan path dan nama teknis yang harus tetap persis)

D6 masih dalam audit. Beberapa istilah campuran perlu penyuntingan lanjutan agar kalimatnya alami dan mudah dipahami. Seluruh bagian lanjutan, lampiran, contoh kode, nama path, dan tautan silang belum selesai diperiksa. D6 belum dinyatakan selesai.


## Catatan audit bahasa dokumentasi — tahap 7 (21 Desember 2026)

Pemeriksaan D7 dimulai pada otoritas/cakupan frontend, prinsip bersama, Ruang Kerja Katalog Produk Admin, checkout publik, pembayaran, penanganan kesalahan, serta integrasi CMS Direktori Tim dan Media. Istilah antarmuka dan uraian alur yang tidak perlu berbahasa Inggris mulai diterjemahkan, termasuk daftar/akses produk, ringkasan produk, bagian kontekstual, penampilan bertahap, ruang kerja paket, penyuntingan konten, draf/pratinjau/publikasi, peninjauan responsif, pemulihan checkout, dan pernyataan persetujuan Booker.

Perubahan D7:
- `2e536f021b7a090c1d86e26d4425db76c6ea6c4b`
- `b051706d99008fea4f9fe969b4448614af48f283`

Pemeriksaan hasil awal menunjukkan masih ada istilah campuran yang perlu diperhalus, terutama di bagian checkout dan pembayaran. Seluruh bagian D7 setelah bagian yang telah dibaca, lampiran, serta contoh integrasi belum selesai diperiksa. Nama route, field, enum, header, nama komponen, dan identifier teknis tetap harus dipertahankan persis. D7 belum dinyatakan selesai.


## Catatan audit bahasa dokumentasi — tahap 8 (21 Desember 2026)

Pemeriksaan D8 dimulai pada tujuan/batas keamanan, kepemilikan dan kepercayaan, sesi/cookie, challenge MFA, TOTP, kode pemulihan, step-up, Origin/CORS/CSRF, serta proxy tepercaya. Uraian awal telah dialihkan ke Bahasa Indonesia, termasuk byte acak aman secara kriptografis, sesi yang dicabut, aktivasi kembali, batas waktu challenge, penggunaan counter secara atomik, kode pemulihan sekali pakai, pengujian penerimaan, fallback Referer, pertahanan berlapis, dan klasifikasi route.

Perubahan D8:
- `4737f313a6d512172a1d40e14f381508d5987e03`
- `e36bf672b9c6093d650bd3af8ac50f36439b8955` (pemulihan istilah teknis Restricted Evidence dan identifier kebijakan)

D8 belum selesai. Masih terdapat kalimat yang perlu disunting agar tidak bercampur atau terdengar janggal, dan bagian-bagian selanjutnya tentang izin, PII, media, retensi, audit, serta kontrol runtime harus diperiksa. Nama permission, field, env var, guard, header, route, enum, dan identifier keamanan tidak boleh diterjemahkan atau diubah.


## Catatan audit bahasa dokumentasi — tahap 9 (21 Desember 2026)

Pemeriksaan D9 dimulai pada kontrak runtime Booking/Checkout, tujuan/otoritas, cakupan, batas modul, akses Booker, konteks checkout, pengumpulan/validasi peserta, perlindungan identitas, pembuatan Booking, dan integrasi pembayaran Midtrans. Uraian awal mulai dirapikan, antara lain pencadangan/pemulihan, penyiapan awal, siklus hidup konteks checkout, kolom isian, kredensial, pemeriksaan kelayakan, kebijakan refund, dan istilah penyedia pembayaran.

Perubahan D9:
- `197aaab808f952bbe7005ce561e4b2a5891c12e8`
- `802e5a04095291a755ecff7deb63f2998d09e325` (pemulihan nama kolom `scope` pada contoh SQL)

D9 masih jauh dari selesai. Dokumen ini hampir 2.000 baris dan berisi runbook serta contoh perintah/SQL/JSON. Bagian selanjutnya perlu diaudit per kelompok; setiap contoh kode, nama kolom, environment variable, command, status, dan kontrak runtime harus dipertahankan persis. D9 belum dinyatakan selesai.


## Catatan audit bahasa dokumentasi — tahap 10 (21 Desember 2026)

Pemeriksaan D10 dimulai pada tujuan/otoritas pengujian, lapisan pengujian, keterlacakan, integrasi PostgreSQL, pengujian direktori Tim/Pemandu, visibilitas media publik, Legal Hold, dan retensi data. Istilah penjelas pada bagian awal telah dirapikan, termasuk lapisan integrasi, data acuan pengujian, objek tiruan, pengujian ujung ke ujung, kompatibilitas kontrak, pemasangan bersih, serta pengujian konkurensi dan rollback.

Perubahan D10: `4c2fa3b05ffed5074e5a14992fdffc2a94a8b1fa`.

D10 belum selesai. Bagian berikutnya berisi banyak tabel skenario, gerbang rilis, serta catatan teknis historis yang perlu diperiksa satu per satu. Status, kode, nama permission, enum, SQL, dan bukti CI harus tetap persis. D10 belum dinyatakan selesai.


## Catatan audit bahasa dokumentasi — tahap 11 (21 Desember 2026)

Pemeriksaan awal dan perapian sebagian telah dilakukan pada seluruh berkas sasaran: D1–D10 serta tracker ini. D1 dan D2 pada dasarnya sudah menggunakan Bahasa Indonesia, tetapi masih memerlukan pemeriksaan istilah dan konsistensi akhir. D3–D10 telah menerima perapian pada bagian awal/terpilih, tetapi belum seluruh bagian, tabel, catatan historis, dan contoh integrasinya diterjemahkan atau disunting. Tracker juga baru dirapikan pada bagian awal dan beberapa istilah umum; catatan historis yang panjang masih memerlukan penerjemahan bertahap.

**Status resmi:** audit bahasa D1–D10 dan tracker adalah **parsial/berjalan**, bukan selesai. Pengembangan fitur tetap ditunda sampai seluruh dokumen selesai diaudit, seluruh uraian non-teknis mudah dipahami dalam Bahasa Indonesia, istilah konsisten, dan identifier/kode/kontrak telah diperiksa agar tidak berubah. Tidak ada keputusan produk, aturan bisnis, kontrak API, skema basis data, atau perilaku sistem yang diubah oleh pekerjaan bahasa ini.


## Catatan audit bahasa dokumentasi — tahap 12 (21 Desember 2026)

Audit bahasa tracker dilanjutkan pada catatan historis keputusan Owner, kontrak Header/Footer CMS, RBAC V1, audit idempotensi CMS, urutan implementasi CMS, audit integrasi frontend, dan keputusan SiteConfiguration/FAQ. Judul serta uraian penjelas yang sebelumnya berbahasa Inggris telah diterjemahkan atau disederhanakan, termasuk penyiapan awal satu kali, publikasi atomik, pengelolaan role, grant tingkat kolom, pemutaran ulang idempoten, proyeksi publik, dan alur kerja penyiapan konten awal.

Perubahan tracker: `38256700b87555d75f21333f60db8c39ccea52a9`.

Pemeriksaan historis tracker masih berlanjut setelah bagian ini. Catatan teknis, hasil CI, dan keputusan lama harus tetap lengkap; hanya uraian penjelas yang diterjemahkan. Status bahasa D1–D10 dan tracker tetap parsial.


## Catatan audit bahasa dokumentasi — tahap 13 (21 Desember 2026)

Penyuntingan dilanjutkan pada Model Domain, Skema Basis Data, Kontrak API, Arsitektur Sistem, Spesifikasi Frontend, dan Operasional Runtime. Uraian bahasa Inggris yang ditemukan pada publikasi CMS Page, pembacaan daftar/detail TravelProduct, pengarsipan Finance, migrasi skema, serta beberapa istilah status dan alur telah diterjemahkan. Istilah yang masih diperlukan untuk ketepatan teknis—seperti nama enum, field, endpoint, permission, class, tabel, dan komponen—dipertahankan.

Pemeriksaan redaksi frontend dan keamanan juga menemukan beberapa campuran istilah yang tidak konsisten serta satu pengulangan kata. Bagian tersebut telah dirapikan, termasuk penggantian istilah umum seperti lifecycle, allowlist, fail-closed, dan authenticated session ke padanan Bahasa Indonesia pada uraian penjelas. Perubahan ini hanya menyunting redaksi; kode, identifier, aturan, dan perilaku kontrak harus tetap dipertahankan.

Perubahan utama tahap ini: `8c24262a95fda02776d97fdcb2ee2e2b3487c48b`, `5c4b365375f51cebc44665b9846da9101e6fc9ad`, `687312000af2f8427f051cda1647db9eff4cae43`, `35445e783d0a4ce78a3f9a68fe8753370725aaeb`, `165f0f9234e5afde32acb5fcd8bc33981d16fdb0`, `8402f1a2a85ecdbb45169f8244b20d2c9f499dc5`, dan `bd3eb36522564167a2491384978b6927763ae828`.

**Status:** audit bahasa seluruh dokumen tetap parsial. Bagian tabel, uraian historis, dan seluruh bagian lain yang belum diperiksa masih harus ditinjau. Perlu pemeriksaan akhir untuk memastikan penggantian istilah tidak mengubah teks identifier atau contoh teknis.


## Catatan audit bahasa dokumentasi — tahap 14 (21 Desember 2026)

Penyuntingan lanjutan mencakup Spesifikasi Keamanan, Operasional Runtime, Kontrak API, serta Pengujian dan Rilis. Tabel konfigurasi keamanan, endpoint Identity, proses aktivasi Media Runtime, pengujian akses, dan beberapa uraian teknis yang sebelumnya berbahasa Inggris telah diterjemahkan. Redaksi yang campur bahasa dan tidak alami juga diperbaiki, termasuk kalimat tentang penolakan aman saat pembatasan laju permintaan gagal.

Perubahan utama tahap ini: `463d2a5207e7f68337ab307f71e0788ed9102dca`, `1314a38545b5091cc56c4533fa32e27d36291dfa`, `e868d737adb346be86866dbd5fac6fca8d9ce7ed`, `047df6d6837683a6d5340670d7e6ea424d6f8cc1`, `0b5a7b281a312153890c74164be6428084bec855`, `0bc7648d2019c3161ad060960cf76a68a463a4f4`, `603d05876237704fd2a030cb1a5e8ebb1fe3288e`, dan `ef809adb815dfd8e8b0ad1601e94075c2f1afe77`.

Pemeriksaan lanjutan masih diperlukan untuk judul tabel, kolom, catatan historis, dan paragraf campuran bahasa yang belum tersentuh. Status audit keseluruhan tetap parsial; belum ada dokumen yang dinyatakan selesai hanya berdasarkan penyuntingan sebagian.


## Catatan audit bahasa dokumentasi — tahap 15 (21 Desember 2026)

Penyuntingan difokuskan pada tabel Skema Basis Data, tabel endpoint Kontrak API, serta istilah pada Model Domain. Keterangan tabel mengenai snapshot SiteConfiguration, tier harga paket, Departure, alokasi kapasitas, Booking, media, dan laporan Finance telah diperjelas dalam Bahasa Indonesia. Tabel endpoint Identity dan Catalog juga dirapikan agar judul kolom serta keterangan perilakunya mudah dipahami tanpa mengubah nama route, permission, field, enum, atau bentuk respons.

Perubahan utama tahap ini: `1e49c46e090a5f4bfbf5cfa99be69202d2efe918`, `7111d93afe0e646fa09dcfcb8d2484fa21bf618c`, dan `76d2f1c82448caad212c5456a6bc8e694f5eb7bd`.

Audit belum selesai. Tabel dan uraian yang masih bercampur bahasa di D4–D10 serta catatan historis tracker tetap perlu diperiksa per bagian. Seluruh status pekerjaan dan keputusan teknis tetap dipertahankan; perubahan tahap ini hanya menyunting redaksi.


## Catatan audit bahasa dokumentasi — tahap 16 (21 Desember 2026)

- Melanjutkan pemeriksaan `ImplementationProgress.md`, terutama riwayat keputusan dan implementasi SiteConfiguration pada bagian akhir dokumen.
- Menerjemahkan uraian berbahasa Inggris dan campuran yang ditemukan pada persetujuan Owner, kontrak SiteConfiguration, alur revisi/publikasi, integrasi FAQ/kebijakan, penyiapan awal CMS, serta status tabel Admin CMS.
- Nama kode, endpoint, field, enum, permission, class, file, istilah teknis yang diperlukan, SHA commit, dan bukti CI dipertahankan agar tetap akurat.
- Pemeriksaan bahasa dokumen tracker masih berlangsung; bagian historis lain dan seluruh dokumen induk D1–D10 belum dinyatakan selesai.


## Catatan audit bahasa dokumentasi — tahap 17 (21 Desember 2026)

- Melanjutkan audit bahasa pada riwayat pemeriksaan katalog, TravelProduct, Pricing, Meeting Point, dan Add-on di tracker.
- Memperjelas istilah status kesiapan serta menerjemahkan uraian teknis yang sebelumnya masih bercampur bahasa Inggris, tanpa mengubah temuan, keputusan, atau batas bukti.
- Audit bahasa tracker masih berlangsung. Riwayat audit Scheduling, Booking, Payment, Refund, Finance, serta pemeriksaan akhir D1–D10 masih perlu ditinjau.


## Catatan audit bahasa dokumentasi — tahap 18 (21 Desember 2026)

- Menerjemahkan riwayat audit Scheduling, Booking, peserta, dan batas integrasi Payment pada tracker.
- Menjaga seluruh nama model, field, endpoint, migration, guard, status, dan bukti teknis agar tetap sama dengan kode sumber.
- Audit bahasa tracker masih berlangsung; bagian lanjutan Payment, Refund, Finance, Operasional, dan rilis serta audit final dokumen induk D1–D10 belum ditutup.


## Catatan audit bahasa dokumentasi — tahap 19 (21 Desember 2026)

- Menerjemahkan catatan audit Payment/Midtrans, Refund/Pencairan Dana, Finance, Operasional kru, worker, pencadangan, serta temuan kesiapan skema dan pekerjaan perbaikan.
- Menjaga nilai kebijakan, nama model/field, status teknis, nomor migration, SHA, dan bukti CI tanpa perubahan makna.
- Audit bahasa tracker belum selesai; catatan keputusan Owner, implementasi TravelProduct, dan seluruh bagian D1–D10 masih memerlukan pemeriksaan akhir lintas dokumen.


## Catatan audit bahasa dokumentasi — tahap 20 (21 Desember 2026)

- Merapikan redaksi historis tracker terkait persiapan frontend, ketergantungan skema, runtime media lokal, integrasi Catalog, kesenjangan PackageExclusion, serta status kesiapan Booking/Payment/Refund/Finance.
- Memastikan catatan diagnosis CI terdahulu menggunakan Bahasa Indonesia dan tetap membedakan hasil pengujian dari bukti implementasi produksi.
- Audit bahasa tracker masih berlanjut; bagian historis lain dan pemeriksaan akhir seluruh D1–D10 belum dinyatakan selesai.


## Catatan audit bahasa dokumentasi — tahap 21 (21 Desember 2026)

- Memeriksa ulang redaksi pada D1–D10 dengan pencarian kalimat berbahasa Inggris, judul bagian, tabel, dan catatan penerimaan; D1 ProductRequirements dan D2 BusinessRules relatif konsisten menggunakan Bahasa Indonesia dan menjadi acuan gaya.
- Memperbaiki kalimat campuran/berbahasa Inggris yang ditemukan pada D3 DomainModel, D4 DatabaseSchema, D5 APIContracts, D6 SystemArchitecture, D8 SecuritySpecification, D9 RuntimeOperations, dan D10 TestingAndRelease.
- Menjaga istilah teknis yang memang merupakan nama model, field, endpoint, permission, status, standar, atau perintah agar tidak diterjemahkan secara keliru.
- Audit akhir belum ditutup. D7 FrontendSpecification, sisa tabel/heading D3–D10, dan catatan historis tracker masih perlu pemeriksaan rinci; CI untuk dokumentasi terbaru belum dijalankan sesuai instruksi Owner.


### 8.57 Validasi CI setelah penyelesaian audit bahasa — 21 Desember 2026

- CI #4132 (run ID `50804942683`) berhasil pada exact head `5bc1af11191ce44e711a87b713dd09244673b7c1`.
- Seluruh langkah berhasil: validasi dan generate Prisma, migrasi PostgreSQL 18.7, pemeriksaan katalog skema dan perilaku database, lint, build API/database dan web, typecheck seluruh proyek Rush, serta seluruh pengujian Rush.
- Dengan hasil ini, perubahan optimistic concurrency PackageInclusion tervalidasi pada exact head tersebut; statusnya pada matriks gap diperbarui menjadi selesai.
- Audit bahasa D1–D10 dan tracker telah ditutup pada tahap 22. CI memvalidasi kode dan pengujian, bukan menggantikan audit redaksi dokumen.
- PR #177 tetap terbuka dan Draft. Branch `main` tidak diubah.


## Catatan audit bahasa dokumentasi — tahap 22 (21 Desember 2026)

- Menyelesaikan pemeriksaan bahasa D1–D10 dan tracker aktif dengan meninjau kalimat, judul bagian, tabel, catatan, kriteria penerimaan, serta riwayat implementasi yang sebelumnya masih menggunakan redaksi bahasa Inggris.
- Merapikan istilah umum menjadi Bahasa Indonesia yang lebih mudah dipahami. Nama model, tabel, field, endpoint, permission, enum/status, perintah, standar, dan istilah teknis yang menjadi bagian dari kontrak kode tetap dipertahankan agar tidak mengubah makna teknis.
- Memperbaiki pengulangan kata pada judul FinanceAdjustment dan beberapa redaksi campuran yang ditemukan saat pemeriksaan silang.
- D1 ProductRequirements dan D2 BusinessRules telah diperiksa sebagai acuan gaya; D3 DomainModel, D4 DatabaseSchema, D5 APIContracts, D6 SystemArchitecture, D7 FrontendSpecification, D8 SecuritySpecification, D9 RuntimeOperations, dan D10 TestingAndRelease telah diperiksa serta dirapikan bertahap. Tracker ini juga telah diperiksa dan diperbarui pada setiap tahap.
- **Status audit bahasa: selesai.** Pemeriksaan ini tidak mengubah keputusan bisnis atau kontrak teknis. Istilah teknis yang memang merupakan identifier tetap berbahasa aslinya.
- **Gerbang berikutnya:** jalankan CI pada head PR terbaru setelah catatan audit ini masuk ke branch. Hasil CI belum diklaim sampai workflow pada SHA yang tepat selesai.


### 8.58 Perapian rujukan dokumen runtime — 21 Desember 2026

- Pemeriksaan akhir menemukan tautan ganda ke Skema Basis Data pada urutan otoritas bagian Runtime Booking dan Checkout.
- Tautan kedua diperbaiki menjadi Model Domain agar urutan rujukan mencakup sumber aturan bisnis, identitas, API, skema fisik, dan model domain tanpa duplikasi.
- Perubahan hanya memperbaiki rujukan silang; tidak mengubah kontrak atau perilaku sistem.
- CI #4132 berhasil pada head sebelum pembaruan catatan ini. CI untuk perubahan dokumentasi terbaru harus diperiksa pada exact head setelah commit tracker.

### 8.60 — Kontrak konsistensi revision TravelProduct disetujui dan diselaraskan

**Keputusan Owner (2026-12-21):** setiap mutasi data sumber yang memengaruhi halaman/penawaran publik TravelProduct wajib membuat TravelProductRevision DRAFT baru dalam transaksi database yang sama. Perubahan sumber bersama MeetingPoint/AddOn harus membuat revision untuk seluruh produk terdampak secara atomik. Revision lama tidak diedit; Review hanya berlaku untuk revision ID yang sama; Publish hanya menerima current draft terbaru yang telah direview. Status scan/delivery media dan availability Departure tetap menjadi gate terpisah, bukan pemicu revision konten otomatis.

**Dokumentasi kanonis diperbarui pada branch PR #177:**
- D1 ProductRequirements.md: cakupan data sumber dan pengecualian lifecycle asset operasional.
- D2 BusinessRules.md: aturan transaksi atomik, dampak master bersama, rollback, invalidasi Review.
- D3 DomainModel.md: batas konsistensi aggregate TravelProduct dan urutan lock multi-produk.
- D4 DatabaseSchema.md: source tables tetap sebagai model editing; revision snapshot sebagai sumber publik; tanpa versioning per tabel.
- D5 APIContracts.md: transaction boundary, response revision IDs untuk produk terdampak, Preview/Review/Publish.
- D6 SystemArchitecture.md: coordinator/snapshot builder dimiliki Catalog dan public/draft read boundary.
- D7 FrontendSpecification.md: UI memperbarui revision ID dan mengharuskan Preview/Review ulang.
- D10 TestingAndRelease.md: atomicity, rollback, multi-product, concurrency, idempotency, invalidation, dan isolation acceptance.

**Batas status:** perubahan ini baru menyelaraskan kontrak dan acceptance criteria. Runtime belum boleh dinyatakan selesai: audit implementasi berikutnya harus memetakan seluruh mutation path Catalog/Pricing/Itinerary/Media, membangun satu snapshot builder transaksional, menghubungkan seluruh mutation path ke coordinator, serta menambah pengujian PostgreSQL untuk rollback dan concurrency. Jangan menandai lifecycle siap publish sampai Preview/Publish/Unpublish, revision media pinning, dan seluruh mutation path lulus CI pada SHA persis.

### 8.61 — Inventaris mutation path sebelum implementasi coordinator

Pemeriksaan kode pada branch PR #177 setelah penyelarasan kontrak menemukan batas implementasi berikut:

- `TravelProductAdminController` saat ini hanya menyediakan list/create/detail/review/update-draft. Route Preview, Publish, dan Unpublish belum ada pada controller.
- `TravelProductAdminService.get()` membaca relasi destination/category/package secara terpisah; belum ada builder snapshot publik lengkap yang menyusun seluruh source rows menjadi revision draft.
- `TravelProductSnapshotRegistry` sudah memvalidasi envelope draft dan struktur snapshot publik, termasuk package/tier/inclusion/exclusion/MeetingPoint/AddOn/itinerary; registry ini validator, bukan snapshot builder.
- `CatalogPricingService` memiliki mutation path MeetingPoint master, PackageMeetingPointPrice, AddOn master, ProductAddOn, PricePackage, tier, inclusion/exclusion, dan ProductAddOnEligibility. Mutation tersebut saat ini mencatat audit dalam transaksi masing-masing, tetapi belum mengorkestrasi revision baru untuk seluruh produk terdampak.
- `CatalogSourceService` mengubah Destination dan ExperienceCategory; mutation path tersebut juga belum membentuk revision TravelProduct yang menggunakan sumber terkait.
- `CatalogMediaController` saat ini mengelola daftar/detail asset, upload-intent/completion, rescan, dan promosi PRIVATE→PUBLIC. Tidak ada endpoint asosiasi media ke revision pada controller ini.
- Tidak ditemukan `itinerary.controller.ts` atau `itinerary.service.ts` di lokasi Catalog yang diperiksa, dan `CatalogModule` belum mendaftarkan runtime itinerary. Tabel itinerary sudah ada, tetapi lifecycle mutation runtime belum tersedia.

**Implikasi:** tidak aman menambahkan satu pemanggilan revision bump sederhana ke sebagian endpoint. Implementasi harus lebih dulu membuat Catalog-owned snapshot builder/coordinator yang bisa dipanggil memakai transaction executor yang sama, mengembalikan revision baru bagi seluruh produk terdampak, dan mempertahankan relasi media revision. Seluruh mutation path yang ada kemudian dihubungkan ke coordinator; endpoint itinerary dan asosiasi media harus dilengkapi sebagai bagian dari cakupan ini. Tidak ada klaim runtime telah berubah pada tahap inventaris ini.

**Repositori:** PR #177 OPEN/DRAFT, base SHA `b4b26ac023c11c96de0d6565685a3d6bc07a19b8`; dokumentasi kontrak diselaraskan sampai commit `48df454de77bb3c4e8d26fc24016f7e3b0f03533`. CI untuk head tersebut belum muncul saat pemeriksaan; tidak ada klaim CI sukses. PR tetap tidak merge.

### 8.62 — Pemetaan lengkap jalur mutasi Catalog/Pricing

Pemeriksaan controller dan service pada branch PR #177 mengidentifikasi jalur mutasi berikut yang harus dihubungkan ke Revision Coordinator. Inventaris ini melengkapi §8.61 dan menjadi daftar wajib untuk integrasi serta pengujian:

| Sumber | Jalur mutasi | Produk terdampak |
|---|---|---|
| MeetingPoint master | `createMeetingPoint`, `updateMeetingPoint` | Create belum berdampak sebelum dipakai; update berdampak ke semua produk melalui `package_meeting_point_prices` dan `price_packages`. |
| MeetingPoint per paket | `replacePackageMeetingPointPrices` | Satu produk pemilik `price_package_id`. |
| AddOn master | `createAddOn`, `updateAddOn` | Create belum berdampak sebelum dipakai; update berdampak ke semua produk melalui `product_add_ons`. |
| AddOn per produk | `replaceProductAddOns` | Produk dari `productId`. |
| Paket | `createPackage`, `updatePackage` | Produk pemilik `price_package_id`/`travel_product_id`. |
| Inclusion/Exclusion | `replacePackageInclusions`, `replacePackageExclusions` | Produk pemilik paket. |
| Tier harga | `createPackageTier`, `updatePackageTier`, `deletePackageTier` | Produk pemilik paket. |
| Eligibility AddOn | `replaceProductAddOnEligibility` | Produk dari `productId`; harus memvalidasi bahwa departure/package masih milik produk. |
| Destination | `updateDestination` | Semua produk yang mengacu melalui `product_destinations`. Create belum berdampak sebelum dihubungkan. |
| Experience Category | `updateExperienceCategory` | Semua produk yang mengacu melalui `product_experiences`. Create belum berdampak sebelum dihubungkan. |
| Editorial produk | `TravelProductAdminService.updateDraft` | Satu produk; sudah membuat revision baru, tetapi perlu memakai builder yang sama agar snapshot lengkap dan konsisten. |
| Itinerary | Belum ada endpoint/service Admin yang terdaftar | Harus dibuat; sumber `ItineraryVariant`, `ItineraryDay`, `ItineraryItem` dan seluruh mutasinya wajib terikat ke coordinator. |
| Media produk | Belum ada endpoint asosiasi revision yang terdaftar; `CatalogMediaController` hanya menangani asset/upload/scan/visibility | Perubahan asosiasi, urutan, role, caption, alt text harus membuat revision baru dan menyalin pin asosiasi ke revision baru. Upload/scan/visibility asset sendiri tidak membuat revision konten. |

**Catatan rancangan implementasi:** master MeetingPoint dan AddOn memiliki dampak lintas produk; master Destination dan ExperienceCategory juga memiliki relasi lintas produk. Coordinator harus menghitung impacted product IDs dari relasi sumber, lalu melakukan lock dalam urutan ID stabil sebelum snapshot dibangun. Package/tier/children/eligibility bersifat product-scoped. `Departure` dan status scan/delivery media tidak boleh ikut disalin sebagai data operasional ke snapshot produk; eligibility departure perlu tetap konsisten dengan kontrak validator dan perlu dipisahkan dari state ketersediaan aktual.

**Urutan implementasi yang ditetapkan:** (1) snapshot builder lengkap berbasis typed source rows dan registry validator; (2) coordinator transaction-aware untuk satu atau banyak produk; (3) hubungkan seluruh mutation service di atas; (4) implementasikan itinerary dan revision-media association; (5) Preview private read-only; (6) Review gate; (7) Publish/Unpublish; (8) PostgreSQL integration tests untuk rollback, multi-product, concurrency, media pinning, dan invalidasi Review. Tidak boleh mengaktifkan Publish sebelum semua jalur mutasi terhubung.

### 8.63 — Perbaikan fencing worker email Identity

- Mengubah klaim outbox worker dari batch 10 pesan menjadi satu pesan per siklus. Ini mencegah pesan pada bagian akhir batch menunggu terlalu lama hingga lease 45 detiknya habis sebelum mulai diproses.
- Perubahan status `notification_deliveries` menjadi `PROCESSING` kini mensyaratkan outbox masih dimiliki worker yang sama dan lease belum kedaluwarsa.
- Penyelesaian `PROCESSED`/`DELIVERED`, pembatalan token yang tidak lagi aktif, serta penjadwalan retry/dead-letter kini dibatasi oleh status `PROCESSING`, pemilik lease, dan `lease_until > NOW()`.
- Jika klaim notification delivery tidak dapat dipasangkan dengan outbox yang masih dimiliki worker, klaim outbox dilepas sebagai `CANCELLED`; worker tidak mengirim pesan tanpa klaim delivery yang sah.
- Pembaruan notification dan pencatatan attempt hanya dijalankan setelah perubahan outbox berhasil dimiliki worker pada transaksi yang sama. Worker lama yang lease-nya telah berpindah tidak dapat menimpa status hasil worker baru.
- Provider tetap menerima `x-idempotency-key` berbasis ID outbox untuk mengurangi risiko pengiriman ganda ketika proses eksternal selesai tetapi lease berubah sebelum pencatatan hasil.
- Perubahan kode: `b6581bef23095ce0be755a6dd817800539dcbf28` dan `04d69025251e48e752c695814cba68d6ab0b62ea`.
- **Status validasi:** perubahan runtime telah masuk ke branch PR #177. Pengujian khusus worker belum tersedia dan CI untuk exact head setelah perubahan belum dijalankan/ditinjau. Perbaikan ini belum boleh dinyatakan tervalidasi sampai pengujian dan CI selesai.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.64 — Perbaikan integrasi profil Tim dan navigasi mobile

- Adapter Team Directory kini meneruskan `experienceLabel`, `experienceStartYear`, `tripCount`, `ratingValue`, dan `reviewCount` dari API ke model frontend; sebelumnya field tersebut tersedia pada kontrak adapter tetapi hilang sebelum mencapai model tampilan.
- Kartu direktori Tim kini menampilkan metrik yang benar-benar tersedia tanpa membuat nilai pengganti. `useMemo` juga memasukkan koleksi profil sebagai dependency agar hasil filter ikut berubah saat data API diperbarui.
- Header mobile tidak lagi menggunakan tombol `MENU` dan panel drawer layar penuh. Navigasi mobile kini menjadi baris navigasi horizontal tersendiri, sedangkan desktop tetap menggunakan navbar pada breakpoint desktop. Label CTA mobile memakai nilai CMS yang sama dengan desktop, bukan teks tetap `Kontak`.
- Perubahan model/adapter/tampilan Tim: `958f99dfe3e9b31334d0c217903ead438e0b9f32`, `8e14688e4006d425961bef6fe7b07ee8a99c0fa4`, `c8a4d5f02e9c13bed3f8760e79a156b1c2396764`.
- Perubahan Header mobile: `e2e22bc80a8a50e47e3331cc08ad69aec95a1934`.
- **Status validasi:** perubahan telah masuk ke branch PR #177. Build, typecheck, lint, dan pengujian frontend belum dijalankan pada exact head terbaru; tampilan mobile juga masih memerlukan pemeriksaan browser pada ukuran layar nyata.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.65 — Pengujian unit worker email Identity

- Menambahkan `identity-email-delivery.worker.spec.ts` untuk memeriksa bahwa worker mengklaim satu pesan tepat sebelum pemrosesan, tidak mengirim pesan ketika baris delivery tidak berhasil diklaim, dan tidak memperbarui delivery/mencatat keberhasilan ketika pembaruan outbox menunjukkan lease telah hilang.
- Pemrosesan dibatasi maksimal 10 pesan per siklus, tetapi setiap pesan diklaim secara terpisah tepat sebelum diproses. Dengan demikian, antrean tetap dapat dikuras tanpa membuat pesan berikutnya menunggu dengan lease yang sudah berjalan.
- Pengujian memakai mock Prisma dan provider HTTP; ini merupakan pengujian unit, bukan pengganti pengujian konkurensi PostgreSQL multi-worker.
- Perubahan pemrosesan klaim bertahap: `fa465bd0241dc4a6365d298bb4ee7521ad56f4d7` dan `248e761cc04423cf46fa38d800078e975c72839c`.
- Berkas pengujian baru: `de56478095fed50f30f0ea130ad02a9ad72b5aab`.
- **Status validasi:** CI #50821696044 telah terdaftar pada exact head saat pengujian ditambahkan dan masih berstatus antre. Hasilnya belum diketahui; jangan menyatakan lulus sebelum seluruh pekerjaan CI selesai.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.66 — Penyelarasan kontrak endpoint Pricing

- Memperbaiki D5 §5.1 yang sebelumnya masih mendokumentasikan `GET/POST /admin/pricing/packages` dan route deactivate yang tidak tersedia pada runtime.
- Kontrak kini menggunakan `GET/POST /admin/catalog/travel-products/{productId}/packages` dan `PUT /admin/pricing/packages/{packageId}`, sesuai route `CatalogPricingController` dan perilaku service saat ini.
- Detail CRUD tier tetap berada pada §5.3; tidak ada perubahan kode runtime atau aturan bisnis.
- Perubahan D5: `32ec491e8ff62e0815bb7ee5ac3ff94df8f9d575`.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.67 — Penguatan konsistensi transisi worker dan status validasi

- Worker kini juga mewajibkan tepat satu baris `notification_deliveries` berhasil berubah sebelum mencatat attempt `CANCELLED`, `DELIVERED`, `FAILED`, atau `RETRY_WAIT`. Jika transisi delivery tidak cocok, transaksi dibatalkan sehingga status outbox dan attempt tidak dapat commit secara parsial.
- Pengujian unit tambahan mencakup konflik ketika outbox berhasil diubah tetapi baris notification delivery tidak lagi berstatus `PROCESSING`; pencatatan sukses harus dibatalkan dan jalur retry tidak boleh menulis attempt sukses.
- Perubahan fencing lanjutan: `10f73a429e5580c11dac15627fa997e875de567d`; pengujian konflik: `f420a4e77710436309dd5959b4526c3ff13937a5`.
- **Koreksi status CI:** run #4141–#4151 yang muncul selama rangkaian commit berurutan dibatalkan oleh pembaruan commit berikutnya. Pembatalan bukan hasil lulus/gagal pengujian. CI #4140 sukses hanya pada baseline sebelumnya (`0fe5d3f31e7288d074a7de4c0ee2b4e1613adfa2`), bukan pada perubahan perbaikan ini.
- **Status validasi terkini:** belum ada hasil CI final pada head perbaikan. Setelah perubahan dikonsolidasikan, CI harus dijalankan pada satu exact head dan seluruh pekerjaan harus selesai sebelum perbaikan dinyatakan tervalidasi.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.68 — Konsolidasi hasil audit dan gerbang CI perbaikan

- Matriks audit awal telah diturunkan menjadi pekerjaan perbaikan yang dapat ditindaklanjuti; batch kode pertama mencakup fencing worker email, pengujian unit worker, kelengkapan metrik Team Directory, navigasi mobile, dan koreksi kontrak route Pricing.
- Deskripsi PR #177 diperbarui agar membedakan pekerjaan yang sudah ada, perbaikan audit terbaru, bukti CI lama, dan ruang lingkup V1 yang belum selesai. PR tetap OPEN/DRAFT.
- CI #4154 pada commit `f420a4e77710436309dd5959b4526c3ff13937a5` dibatalkan setelah head branch bergerak ke `15001f2ea6e146ef5d46ed359d31c7d4966cfc03`. Hasil tersebut tidak dapat dipakai sebagai validasi final.
- Commit tracker ini menjadi pemicu CI berikutnya setelah batch perubahan dikonsolidasikan. Hasil hanya akan dinyatakan valid setelah run pada exact head ini selesai dan seluruh job wajib berhasil.
- `main` tetap tidak berubah. Tidak ada perubahan aturan bisnis atau scope V1.

### 8.69 — Perbaikan assertion unit test worker email Identity setelah CI #4156

- CI #4156 (run ID `50822534868`) selesai dengan status **FAILURE** pada commit `6ee2ea1a0765bb841801d503e78c71ca9793d150`. Seluruh tahap persiapan PostgreSQL, validasi/generasi Prisma, migration, assertion database, lint, build web, backup runtime, dan typecheck berhasil.
- Satu-satunya kegagalan adalah unit test `identity-email-delivery.worker.spec.ts`, pada skenario rollback ketika baris notification delivery bukan lagi `PROCESSING`. Test mengasumsikan nilai status retry tertanam sebagai literal SQL, padahal Prisma mengirimnya sebagai parameter tagged-template.
- Memperbaiki test agar memeriksa fragmen query `UPDATE outbox_messages SET status =` dan nilai parameter terikat `RETRY_WAIT` secara terpisah. Tidak mengubah perilaku worker/runtime.
- Commit perbaikan test: `3aae9e4d1907794dc5e47ab1337f9d6cedde8fdc`.
- **Status validasi:** perbaikan assertion sudah masuk branch; menunggu CI baru pada exact head yang mencakup perubahan test dan tracker. Belum dinyatakan lulus sampai seluruh job selesai.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.70 — CI pulih dan fondasi TravelProduct Snapshot Builder

- CI #4158 (run ID `50823383229`) **SUCCESS** pada exact head `92c549db6eb7142902db7be68e1355fbb2db4be5`. Seluruh langkah job selesai, termasuk PostgreSQL, validasi/generasi Prisma, migration dan assertion database, lint, build web, typecheck seluruh proyek, test seluruh proyek, serta runtime backup terenkripsi.
- Menambahkan `TravelProductSnapshotBuilder` sebagai penyusun satu snapshot publik dari sumber relasional TravelProduct: Destination, Experience Category, fasilitas, persyaratan, safety notice, paket aktif/publik, tier, inclusion/exclusion, Meeting Point, AddOn dan eligibility, itinerary, serta asosiasi media.
- Builder memvalidasi hasil melalui `TravelProductSnapshotRegistry` dan menyalin asosiasi `ProductMedia` ke `TravelProductRevisionMedia` di dalam transaksi revision yang sama. Status scan/delivery media tidak disalin sebagai konten snapshot; gate delivery tetap terpisah.
- `TravelProductAdminService.create` dan `updateDraft` kini membuat revision row terlebih dahulu di dalam transaksi, membangun snapshot lengkap, memperbarui `content_snapshot`, lalu menggeser pointer draft. Kegagalan validasi atau pin media membatalkan transaksi.
- Menambahkan pengujian unit dasar untuk snapshot produk tanpa relasi dan pinning media, serta memastikan snapshot editorial tidak valid ditolak sebelum pinning.
- **Batas implementasi saat ini:** builder baru terintegrasi pada create/updateDraft TravelProduct. Mutation path Pricing, master Catalog, itinerary, dan asosiasi media belum seluruhnya dihubungkan ke Revision Coordinator; Preview/Publish belum boleh diaktifkan. Perlu pengujian integrasi PostgreSQL untuk sumber data berisi, rollback, multi-produk, serta concurrency sebelum menyatakan lifecycle konsisten penuh.
- CI #4158 memvalidasi commit sebelumnya yang hanya memperbaiki assertion worker. Perubahan builder pada bagian ini masih menunggu CI berikutnya.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.71 — Koreksi pelestarian konten editorial pada Snapshot Builder

- Builder menggunakan data relasional fasilitas, persyaratan, dan safety notice jika tersedia. Jika relasi sumber belum memiliki baris, builder mempertahankan array editorial dari draft agar konten yang sudah dikirim melalui kontrak draft tidak hilang saat snapshot dibentuk.
- Normalisasi bentuk data `inclusions`, `exclusions`, dan item itinerary ke properti camelCase yang diwajibkan registry (`sortOrder`, `timeLabel`). Tipe input builder memakai `TravelProductDraftSnapshot` yang diekspor registry agar kontrak TypeScript tetap sama dengan validator draft.
- Commit koreksi: `c4e576c12e3a6c633f681613dfddbafd6bb3f7fb`.
- **Status validasi:** menunggu CI untuk batch Snapshot Builder pada exact head setelah tracker ini diperbarui.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.72 — Koreksi build Snapshot Builder setelah CI #4162

- CI #4162 (run ID `50825381791`) gagal pada tahap build API. Tiga error TypeScript menunjukkan bahwa validator draft menerima `facilities`, `requirements`, dan `safetyNotices`, tetapi tipe `TravelProductDraftSnapshot.content` belum mendeklarasikan ketiga field tersebut.
- Menyelaraskan tipe draft dengan field yang memang sudah divalidasi, termasuk tipe severity safety notice.
- Memperbarui pengujian `TravelProductAdminService` untuk menyuntikkan mock Snapshot Builder dan menyesuaikan urutan assertion setelah pembaruan `content_snapshot` pada revision row.
- Lint, validasi Prisma, migration, dan assertion PostgreSQL pada CI #4162 selesai; build API menghentikan job sebelum tahap build web/typecheck/test lanjutan. Error database reconciliation yang muncul sebagai log pada fixture bukan step CI yang menggagalkan job ini.
- Commit koreksi: `725b897ae35efbc531ded32d6e03c0959f00ddb2`.
- **Status validasi:** menunggu CI ulang pada exact head setelah koreksi.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.73 — Koreksi injeksi Snapshot Builder pada seluruh pengujian Admin

- CI #4164 (run ID `50825908227`) berhasil melewati validasi database, lint, build API, dan build web. Tahap typecheck menemukan dua pemanggilan `TravelProductAdminService` pada test yang belum menyertakan dependency Snapshot Builder.
- Melengkapi dua pemanggilan test tersebut dengan mock builder yang mempertahankan snapshot editorial, konsisten dengan test create/update draft lainnya. Tidak ada perubahan runtime pada batch koreksi ini.
- Commit koreksi test: `97234f1ec0b3625217ac9d478f20744697cd9558`.
- **Status validasi:** menunggu CI ulang pada exact head yang memuat koreksi semua constructor test.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.74 — Perbaikan fixture pengujian Snapshot Builder setelah CI #4166

- CI #4166 (run ID `50826476343`) lulus pada validasi PostgreSQL, lint, build API/web, dan typecheck seluruh proyek. Tahap test menemukan dua masalah fixture: test `updateDraft` belum menyediakan hasil query untuk pembaruan `content_snapshot`, dan test invalid snapshot mengharapkan pesan exception mentah padahal builder memetakan error validasi menjadi `ConflictException` dengan `response.code`.
- Menambahkan hasil mock `completedRevision` pada urutan query test `updateDraft` dan mengubah assertion invalid snapshot agar memeriksa `response.code = TRAVEL_PRODUCT_TITLE_INVALID`.
- Commit koreksi test: `2e91ebed6f8135c7f3e1e4f54ef6cf3be5bf109f`.
- **Status validasi:** menunggu CI ulang pada exact head yang memuat fixture test terbaru.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.75 — Perbaikan fixture Snapshot Builder setelah CI #4168

- CI #4168 (run ID `50827126002`) gagal pada dua unit test `TravelProductAdminService`; validasi database, lint, build API/web, dan typecheck telah berhasil.
- Akar masalah adalah urutan mock `$queryRawUnsafe` yang belum mengikuti query tambahan untuk memperbarui `content_snapshot`: fixture create memiliki satu hasil berlebih, sedangkan fixture updateDraft belum menyediakan hasil terpisah untuk pembaruan snapshot dan pointer produk.
- Menyelaraskan urutan fixture dengan transaksi aktual: create (insert product, insert revision, update snapshot, update pointer) dan updateDraft (lock product, hitung revision, insert revision, update snapshot, update pointer). Tidak ada perubahan runtime.
- Perbaikan test: `9748c207b802f92987ac6ec8eed6e4c98d15f0ba`.
- **Status validasi:** menunggu CI pada exact head setelah tracker diperbarui. Snapshot Builder baru terhubung pada create/updateDraft; Revision Coordinator untuk seluruh mutation path masih belum selesai.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.76 — Fondasi TravelProduct Revision Coordinator

- CI #4169 berhasil pada HEAD `82143b91f88bc25435b31476d930b39c62c06c84`; workflow pull_request berstatus `completed/success`.
- Menambahkan `TravelProductRevisionCoordinator.refreshDrafts` sebagai fondasi transaksi untuk mutation source: deduplikasi dan pengurutan UUID produk, `SELECT ... FOR UPDATE` deterministik, validasi base revision draft/published, discard draft lama, alokasi revision number, pembuatan snapshot melalui Snapshot Builder, pembaruan pointer dengan optimistic guard, serta AuditEvent per produk. Kegagalan pada satu produk melempar exception sehingga transaksi pemanggil wajib rollback seluruh batch.
- Mendaftarkan coordinator pada `CatalogModule` dan menambahkan unit test untuk urutan lock serta penolakan produk tanpa base revision.
- Commits: coordinator `df30354390c687040b266c503f5be1d6a4e9e53b`; provider `23b436e79855d0b37e159d85de35bcebf901cbed`; tests `dab50580781f8fdfc3fb007ef97505766120e05c`.
- **Batas implementasi:** coordinator ini baru fondasi dan belum dihubungkan ke mutation path CatalogPricing/CatalogSource/Itinerary/Media. Jangan menganggap revision otomatis telah terjamin sampai seluruh pemanggil diintegrasikan dan integration tests membuktikan rollback multi-produk. Publish tetap harus ditahan.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.77 — Perbaikan kontrak executor Audit pada Revision Coordinator setelah CI #4173

- CI #4173 (run ID `50829543341`) gagal pada tahap build API setelah validasi PostgreSQL, assertion database, dan lint berhasil. Kegagalan tunggal TypeScript berada di `travel-product-revision.coordinator.ts:129`: executor transaksi coordinator belum mendeklarasikan `$executeRaw` yang diwajibkan `AuditService.record`.
- Memperluas tipe `RevisionExecutor` agar menyertakan `$executeRaw` dan melengkapi mock executor pada unit test. Perubahan ini menyelaraskan kontrak tipe dengan pemanggilan AuditEvent dalam transaksi yang sama; tidak mengubah perilaku runtime.
- Commit koreksi: `e0d3893f854474a652e1df854b784ff00fc88203`; commit fixture test: `f576090636d7dd1441b1da300824158017fd4bdb`.
- **Status validasi:** menunggu CI pada exact head setelah koreksi. CI #4173 tidak melanjutkan build web, typecheck, atau test karena build API gagal. Pesan PostgreSQL reconciliation yang muncul di log merupakan fixture negatif yang ditangani dan bukan penyebab kegagalan job.
- Coordinator tetap belum terhubung ke mutation path CatalogPricing/CatalogSource/Itinerary/Media; Preview/Publish tetap ditahan sampai seluruh jalur dan rollback diuji.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.78 — Koreksi typecheck test Revision Coordinator setelah CI #4175

- CI #4175 (run ID `50831076524`) berhasil menyelesaikan PostgreSQL migration/assertion, seluruh assertion database, lint, build API/database, build web, dan pemeriksaan backup/import. Typecheck gagal hanya pada dua akses indeks `mock.calls[0][0]` dan `mock.calls[0][1]` di `travel-product-revision.coordinator.spec.ts` karena TypeScript menganggap elemen pertama array panggilan mungkin tidak tersedia.
- Mengubah kedua assertion menjadi akses indeks opsional agar sesuai strict type checking. Tidak mengubah runtime coordinator.
- Commit koreksi test: `16d1d4dd36b80192da56ffca4cb0f5c4638a0c91`.
- **Status validasi:** menunggu CI pada exact HEAD setelah koreksi; tahap test belum dijalankan pada CI #4175 karena typecheck gagal. CI #4175 tidak menunjukkan kegagalan migration, build, atau lint.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.79 — Perbaikan startup API dan skrip setup lingkungan lokal

- Memperbaiki ekspor `CsrfTokenService` dari `IdentityAccessModule` agar dependency `CsrfGuard` dapat di-resolve oleh modul NestJS yang menggunakannya. Sebelum perbaikan, API gagal saat inisialisasi; setelah perbaikan, API berhasil startup dan health endpoint `live` serta `ready` mengembalikan status OK.
- Memperbaiki dua kondisi PowerShell pada `scripts/setup-local-env.ps1` yang sebelumnya menyebabkan ParserError akibat operator logika `-or` ditempatkan pada awal baris lanjutan.
- Menjalankan setup environment lokal, Prisma Client generation, dan deployment 53 migration hingga berhasil. PostgreSQL lokal berjalan pada port 5433 agar tidak mengganggu layanan PostgreSQL proyek lain.
- Validasi lokal API: typecheck berhasil, ESLint berhasil, dan 77 test files dengan 485 test berhasil (0 gagal, 0 skipped). Pemeriksaan sintaks PowerShell dan `git diff --check` juga berhasil.
- Perbaikan telah dikomit pada `7dbf64d926514d6596b3d4e93e0f18c135106df1` dan dipush ke branch PR #177. File `.env`, konfigurasi Docker override, serta artefak instalasi lokal tidak dimasukkan ke repository.
- **Status CI:** CI lokal di atas kemudian dikonfirmasi oleh CI #4177 pada exact commit tersebut; rincian hasil dicatat pada entri 8.80.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.80 — CI #4177 berhasil pada exact commit perbaikan startup dan setup lokal

- CI #4177 (run ID `50847752050`) berstatus **SUCCESS** pada exact HEAD `7dbf64d926514d6596b3d4e93e0f18c135106df1` di branch `remediation/audit-findings-2026-12-20`.
- Seluruh job `Build, lint, typecheck and test` selesai sukses. Semua langkah berhasil, termasuk instalasi Rush/dependency, validasi dan generate Prisma, migration PostgreSQL 18.7, assertion schema dan perilaku database lintas modul, lint seluruh workspace, build API/database, build web, Finance reconciliation importer, encrypted PostgreSQL/media backup runtime, typecheck seluruh workspace, dan test seluruh workspace.
- Tidak ada step gagal. Hasil CI ini memvalidasi exact commit yang memuat ekspor `CsrfTokenService` dan koreksi sintaks `scripts/setup-local-env.ps1`.
- PR #177 tetap OPEN/DRAFT dengan base `main`. Keberhasilan CI tidak menyatakan seluruh ruang lingkup NUN ADVENTURE V1 selesai dan bukan persetujuan merge/release.
- `main` tidak diubah.


### 8.81 — Audit awal integrasi TravelProduct Revision Coordinator

- CI #4177 telah memvalidasi seluruh workflow pada exact commit kode 7dbf64d926514d6596b3d4e93e0f18c135106df1; pembaruan tracker hasil CI dicatat pada commit dokumentasi terpisah.
- Pemeriksaan source branch menunjukkan TravelProductRevisionCoordinator sudah terdaftar sebagai provider CatalogModule, tetapi belum diinjeksi/dipanggil oleh CatalogPricingService maupun CatalogSourceService. Tidak ditemukan pemanggilan refreshDrafts pada kedua service tersebut.
- TravelProductAdminService.create dan updateDraft masih membangun snapshot secara langsung melalui TravelProductSnapshotBuilder; jalur ini harus dipertahankan konsisten atau direfaktor dengan hati-hati agar tidak membuat dua revision untuk satu mutasi.
- Inventaris mutation path Pricing yang memengaruhi snapshot mencakup perubahan package, tier, inclusions/exclusions, package-meeting-point prices, product add-ons, add-on eligibility, serta perubahan master MeetingPoint/AddOn yang digunakan oleh produk. Perubahan master perlu menemukan seluruh produk terdampak dan me-refresh draft dalam transaksi yang sama.
- Perubahan Destination/ExperienceCategory perlu memetakan produk yang terhubung melalui product_destinations dan product_experiences. Perubahan media scan/delivery/visibility tidak otomatis menjadi perubahan konten; asosiasi product_media harus ditangani hanya pada jalur perubahan asosiasi/metadata editorialnya.
- Status: audit awal mengonfirmasi integrasi coordinator belum selesai. Belum ada perubahan runtime pada entri ini. Sebelum implementasi, verifikasi ulang D1–D10 terhadap main dan keputusan Owner, lalu selesaikan peta dependency/affected-product untuk seluruh mutation path. Implementasi wajib menjaga source mutation, revision snapshot/pinning, pointer update, dan AuditEvent dalam transaksi yang sama; sertakan uji PostgreSQL untuk rollback multi-produk, urutan lock deterministik, idempotency replay, dan concurrency.
- Preview/Review/Publish/Unpublish tetap ditahan sampai seluruh jalur sumber dan gate revision terbukti konsisten. main tidak diubah; PR #177 tetap OPEN/DRAFT.
### 8.82 — Integrasi perubahan master Catalog dengan TravelProduct Revision Coordinator

- `CatalogSourceService.updateSource` kini memetakan Destination ke `product_destinations` dan Experience Category ke `product_experiences` untuk menemukan seluruh TravelProduct terdampak.
- Setelah perubahan sumber berhasil di dalam transaksi, service memanggil `TravelProductRevisionCoordinator.refreshDrafts` untuk seluruh produk terdampak. Penguncian dan pembuatan snapshot dilakukan coordinator dalam transaksi yang sama; kegagalan satu produk membatalkan perubahan master dan seluruh revision batch.
- AuditEvent perubahan master tetap dicatat dalam transaksi yang sama dan metadata mencatat jumlah produk terdampak. Operasi create master tidak memicu refresh karena master baru belum memiliki relasi produk.
- Menambahkan unit test service yang memverifikasi pemanggilan refresh untuk seluruh produk terdampak dalam callback transaksi. Pengujian ini belum menggantikan integration test PostgreSQL untuk rollback multi-produk dan concurrency.
- Commit implementasi: `c0c1a81e3aba3956b9b59395fe9d5d58dfe88977`; commit test: `664dc762cc09317d02303f81057f088de81a102c`; koreksi fixture constructor: `dcea01dbb532d1264d38944128e2357e24100c63`.
- **Status validasi:** CI #4182 berjalan pada head sebelumnya `e12a1dff1cbad6648b04beae5e3fc2c2a86971c8`, sebelum koreksi fixture constructor. Head terbaru setelah koreksi dan pembaruan tracker akan memerlukan CI tersendiri. Belum ada klaim bahwa jalur Pricing, Itinerary, Media, atau seluruh lifecycle revision sudah terintegrasi.
- `main` tetap tidak berubah; PR #177 tetap OPEN/DRAFT.

### 8.83 — Koreksi assertion integrasi Revision Coordinator setelah CI #4184

- CI #4184 (run ID `50856216329`) gagal hanya pada unit test `CatalogSourceService input boundaries > refreshes every dependent product revision inside the catalog source transaction`. Seluruh validasi Prisma, migrasi PostgreSQL, assertion schema/perilaku database, lint, build API/database, build web, Finance importer, backup runtime, dan typecheck berhasil.
- Akar masalah berada pada fixture test: hasil `invokePrivate(..., 'updateSource', ...)` sudah di-`await`, sehingga Promise telah menjadi object sebelum matcher Vitest `.resolves` dipanggil. Perbaikan menghapus `await` pada pemanggilan tersebut agar matcher memeriksa Promise yang sebenarnya; perilaku runtime tidak berubah.
- Commit koreksi test: `f1bfb7bd364834ed47e58914a330e7af9a48240c`.
- **Status validasi:** menunggu CI pada exact head setelah koreksi test dan pembaruan tracker ini. Belum ada klaim bahwa integrasi seluruh mutation path Pricing/Itinerary/Media atau lifecycle Preview/Review/Publish telah selesai.
- `main` tetap tidak berubah; PR #177 tetap OPEN/DRAFT.

### 8.84 — CI #4186 berhasil dan verifikasi ulang status Revision Coordinator

- CI #4186 (run ID `50859576411`) berstatus **SUCCESS** pada exact head `db4da822105297a9e3c1b7ab03673ec71761da5c`. Seluruh job selesai sukses, termasuk validasi/generate Prisma, PostgreSQL migration dan assertion schema, seluruh assertion perilaku database lintas modul, lint, build API/database, build web, Finance reconciliation importer, encrypted PostgreSQL/media backup runtime, typecheck, dan test seluruh workspace.
- Koreksi assertion Promise pada test `CatalogSourceService` telah tervalidasi oleh CI ini.
- Audit lanjutan Pricing menemukan mutation path yang masih perlu dihubungkan ke coordinator: perubahan master MeetingPoint/AddOn, package dan package tiers, inclusions/exclusions, package–MeetingPoint prices, product AddOns, serta eligibility AddOn. Setiap jalur perlu menyelesaikan affected-product mapping dan refresh di transaksi yang sama; idempotency replay tidak boleh membuat revision baru.
- Belum ada perubahan runtime Pricing pada entri ini. Implementasi akan dilakukan per kelompok jalur dengan unit/integration test yang membuktikan affected-product mapping, atomic rollback, dan idempotency. Preview/Review/Publish tetap ditahan sampai coverage seluruh mutation path termasuk Itinerary dan Media terverifikasi.
- main tetap tidak berubah; PR #177 tetap OPEN/DRAFT.


### 8.85 — Integrasi mutation path Pricing ke TravelProduct Revision Coordinator

- Menghubungkan perubahan yang memengaruhi snapshot TravelProduct ke TravelProductRevisionCoordinator.refreshDrafts dalam transaksi sumber yang sama: perubahan master MeetingPoint dan AddOn; perubahan package; tier create/update/delete; penggantian inclusion/exclusion; harga package–MeetingPoint; ProductAddOn; serta eligibility AddOn.
- Perubahan master MeetingPoint memetakan seluruh produk melalui package_meeting_point_prices dan price_packages; perubahan master AddOn memetakan seluruh produk melalui product_add_ons. Coordinator menerima daftar produk hasil deduplikasi query dan mengunci dalam urutan UUID deterministik.
- Mutasi package/tier dan relasi turunannya me-refresh produk pemilik package; ProductAddOn/eligibility me-refresh produk yang bersangkutan. Penghapusan tier kini juga mengunci package sebelum mutasi agar identitas produk induk stabil.
- Jalur create master MeetingPoint/AddOn tidak membuat revision karena master baru belum memiliki relasi produk. Idempotency replay pada create package/tier dan replacement inclusion/exclusion tetap mengembalikan response snapshot sebelum pemanggilan refresh, sehingga replay tidak menggandakan revision.
- Dependency coordinator dibuat opsional pada constructor agar unit test service lama tetap dapat membuat instance tanpa mengubah fixture yang tidak menguji lifecycle revision; NestJS CatalogModule tetap menyediakan coordinator sebagai provider runtime. Perlu test eksplisit yang membuktikan injection dan refresh multi-produk pada jalur master.
- Status validasi: perubahan runtime Pricing sudah dikomit; CI untuk exact head setelah pembaruan tracker masih menunggu. Unit/integration test khusus rollback multi-produk, concurrency, idempotency replay, dan lock order belum ditambahkan dalam batch ini. Jalur Itinerary dan product-media association juga masih perlu ditelusuri dan diintegrasikan.
- Preview/Review/Publish tetap ditahan. main tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.86 — Test pemetaan produk terdampak untuk master Pricing

- Menambahkan unit test service untuk perubahan master MeetingPoint dan AddOn. Test memastikan setiap jalur menjalankan query pemetaan produk terdampak dan meneruskan seluruh ID produk ke Revision Coordinator dengan transaction executor yang sama dengan mutasi sumber.
- Test mencakup lebih dari satu produk untuk masing-masing master, serta memastikan audit tetap dijalankan setelah refresh berhasil.
- Belum ada klaim pengujian PostgreSQL integrasi untuk rollback multi-produk atau concurrency; test baru ini memverifikasi wiring dan pemetaan service. Perlu dilengkapi sebelum lifecycle dinyatakan matang.
- CI #4193 pada head sebelumnya sedang berjalan saat test ini ditambahkan; commit terbaru memerlukan validasi CI baru pada exact head.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.87 — Koreksi helper pada jalur penggantian Package Exclusions

- Review lintas seluruh mutation method Pricing menemukan satu pemanggilan helper lama yang tertinggal pada jalur replacement Package Exclusions setelah pemetaan produk diubah agar memakai travel_product_id yang dikembalikan oleh optimistic update parent package.
- Menghapus pemanggilan helper usang; jalur Exclusions kini hanya me-refresh produk pemilik package satu kali dalam transaksi yang sama, tanpa query pemetaan tambahan.
- Ini merupakan koreksi source sebelum validasi; CI #4195 pada head sebelumnya perlu dianggap tidak mewakili exact head terbaru dan akan digantikan CI baru.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.88 — Penyelarasan tipe hasil optimistic update Package Inclusions

- Pemeriksaan tipe setelah integrasi Pricing menemukan bahwa query optimistic update Package Inclusions sudah mengembalikan travel_product_id dan jalur refresh menggunakannya, tetapi generic hasil query belum mendeklarasikan field tersebut.
- Menyelaraskan tipe hasil query agar kontrak TypeScript sesuai kolom RETURNING dan produk pemilik package dapat diteruskan ke coordinator tanpa query tambahan.
- CI #4197 pada head sebelum koreksi tipe tidak menjadi validasi exact head terbaru. Menunggu CI baru pada commit setelah koreksi dan tracker ini.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.89 — CI #4199 berhasil memvalidasi integrasi Pricing

- CI #4199 (run ID `50862436920`) berstatus SUCCESS pada exact head sebelum koreksi dokumentasi D4, yaitu commit `05aa5d46311559c28845abf7ac6c38295f9a1a32`.
- Seluruh job berhasil: instalasi Rush/dependency, validasi dan generate Prisma, PostgreSQL migration, assertion schema dan perilaku database, lint seluruh workspace, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, typecheck, serta test seluruh workspace. Tidak ada step gagal.
- CI ini memvalidasi runtime Pricing dan test pemetaan master MeetingPoint/AddOn. Ia tidak membuktikan rollback/concurrency multi-produk pada PostgreSQL integrasi atau menyelesaikan itinerary/product-media endpoint yang belum ada.
- PR #177 tetap OPEN/DRAFT dan `main` tidak berubah.

### 8.90 — Koreksi kontrak source-of-truth itinerary pada D4

- Audit silang D4 dengan D1/D3/D5 menemukan catatan D4 `itinerary_variants` yang menyatakan source-of-truth/snapshot itinerary publik belum ditetapkan, padahal D1/D3/D5 sudah menetapkan itinerary sebagai mutable Catalog source yang diproyeksikan ke TravelProductRevision snapshot dan public read hanya dari published revision.
- Memperbarui baris `itinerary_variants` di D4 untuk menghapus status keputusan yang sudah kedaluwarsa dan menegaskan pemisahan source mutable dengan immutable published snapshot. Tidak mengubah keputusan Owner atau menambahkan skema baru.
- Jalur API itinerary dan ProductMedia tetap belum tersedia di runtime; implementasinya harus mengikuti kontrak D5 dan menghubungkan mutasi sumber dengan Revision Coordinator dalam transaksi yang sama.
- Koreksi D4 berada pada branch PR #177 saja; `main` tidak diubah. PR #177 tetap OPEN/DRAFT.


### 8.91 — CI #4201 berhasil setelah koreksi kontrak D4

- CI #4201 (run ID \`50863028918\`) berstatus SUCCESS pada exact head \`215a5bdc9ec24a05dea2a64a3a399f4166080fba\`.
- Seluruh job berhasil: PostgreSQL migration/assertion, seluruh pemeriksaan perilaku database, lint, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, typecheck, serta test seluruh workspace.
- CI memvalidasi koreksi dokumentasi D4 yang menyelaraskan source itinerary dengan snapshot TravelProductRevision. Belum memvalidasi endpoint itinerary dan product-media yang ditambahkan pada batch berikutnya.
- \`main\` tidak diubah; PR #177 tetap OPEN/DRAFT.

### 8.92 — Implementasi endpoint itinerary dan asosiasi media TravelProduct

- Menambahkan API itinerary sesuai kontrak D5: list scoped per produk dengan filter package/status, create variant beserta days/items, update dengan expectedUpdatedAt dan replacement days/items, serta deactivate dengan reason.
- Semua mutasi itinerary mengunci TravelProduct, memvalidasi kepemilikan package, mengubah sumber dan membangun draft revision melalui Revision Coordinator dalam transaksi yang sama. Deactivation ditolak bila variant masih direferensikan Departure MeetingPoint sehingga referensi historis tidak terputus.
- Menambahkan PUT \`/admin/catalog/travel-products/{productId}/media\` dengan permission \`catalog.product.media.manage\`; validasi CATALOG_CONTENT, duplicate asset, role COVER/GALLERY, dan maksimum satu COVER. Penggantian product_media dan pinning revision baru berlangsung atomik; status scan/delivery tetap mengikuti lifecycle Media.
- OWNER dan ADMIN memakai permission yang sudah tersedia; tidak menambah migration atau permission baru. Unit test dasar mencakup pembuatan itinerary, larangan deactivate variant yang masih direferensikan, dan penggantian asosiasi media dalam transaksi.
- Status validasi: perubahan ini menunggu CI pada exact head setelah commit batch. Pengujian PostgreSQL integrasi untuk rollback multi-sumber dan concurrency masih perlu ditambahkan.
- \`main\` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.93 — Koreksi escaping pada source Catalog Itinerary

- Review source setelah commit 8.92 menemukan escaping literal yang tertinggal dari proses pembuatan file pada template SQL di CatalogItineraryService. Hal ini dapat membuat source TypeScript tidak valid dan ekspresi lock SQL tidak dievaluasi.
- Mengoreksi literal template dan interpolasi dinamis sebelum CI; batch 8.92 tidak dianggap tervalidasi sampai CI exact head setelah koreksi selesai.
- Tidak ada perubahan kontrak API atau perilaku domain. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 8.94 — Penguatan lock itinerary dan validasi media source

- Menambahkan penguncian row ItineraryVariant sebelum pemeriksaan referensi Departure pada deactivate. Ini menyelaraskan urutan lock produk → variant → mapping dan menutup celah race dengan penambahan mapping yang mengikuti lock variant.
- Penggantian asosiasi ProductMedia kini menolak asset yang sudah dihapus atau sedang dalam lifecycle penghapusan; asset PRIVATE/PENDING_SCAN tetap boleh diasosiasikan untuk alur upload/scan yang normal, sedangkan gerbang publish tetap memeriksa CLEAN/PUBLIC.
- Membatasi sortOrder item itinerary ke rentang integer PostgreSQL agar input tidak lolos validasi lalu gagal sebagai overflow database.
- Perubahan ini memperkuat batch itinerary/media; CI exact head terbaru masih menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 8.95 — Harmonisasi urutan lock Catalog dan Scheduling

- Review lintas Pricing/Itinerary menemukan potensi deadlock bila create itinerary mengunci TravelProduct lalu mengunci PricePackage, sementara mutation Pricing dapat memegang lock PricePackage sebelum Revision Coordinator mengunci TravelProduct.
- Itinerary create kini mengunci TravelProduct terlebih dahulu dan hanya membaca/validasi ownership PricePackage tanpa row lock; FK menjaga relasi package/product. Ini menghindari inversi lock dengan Pricing.
- Deactivation tetap mengunci ItineraryVariant sebelum memeriksa referensi Departure, tetapi query referensi bersifat read-only agar tidak mengambil lock mapping dalam urutan yang dapat berlawanan dengan mutation Scheduling. Implementasi mapping Scheduling berikutnya wajib mengunci product/variant dan memvalidasi is_active sebelum insert.
- CI batch 8.92/8.94 harus dijalankan ulang pada exact head terbaru.


### 8.96 — Koreksi exactOptionalPropertyTypes pada filter Itinerary

- CI #4205 menemukan satu error TypeScript pada controller GET itinerary: object filter mengirim properti `undefined` eksplisit, sedangkan service menggunakan exact optional property types.
- Controller kini hanya mengirim properti filter yang benar-benar diberikan; tidak ada perubahan kontrak HTTP atau perilaku filter.
- CI #4205 gagal hanya pada build API akibat error ini; tahap setelah build (web/typecheck/test workspace) tidak dijalankan. Menunggu CI exact head setelah koreksi.


### 8.97 — Koreksi test create itinerary dan penyelarasan error contract

- CI #4206 berhasil melewati lint, build API/database, build web, serta typecheck, tetapi gagal pada satu unit test create itinerary karena mock mengembalikan ID yang berbeda dari UUID yang dibuat service untuk INSERT dan audit.
- Service kini memakai ID dari row RETURNING sebagai ID aggregate untuk child rows, audit, dan response; test memverifikasi satu identitas konsisten. Ini juga membuat kontrak audit eksplisit mengikuti record yang benar-benar tersimpan.
- Menyelaraskan error package/Departure reference dengan error domain D5 (`ITINERARY_INCOMPATIBLE`, `RESOURCE_ALREADY_REFERENCED`) dan menjadikan deactivation ulang pada variant yang sudah inactive sebagai operasi idempotent tanpa revision tambahan.
- Menunggu CI exact head setelah koreksi.


### 8.98 — CI #4207 berhasil memvalidasi itinerary dan ProductMedia

- CI #4207 (run ID `50865483309`) **SUCCESS** pada exact head `35456b0f79ff224f636d9d72aac23a19abdb1c20`.
- Seluruh job berhasil: instalasi Rush, validasi/generate Prisma, PostgreSQL migration, assertion schema/perilaku database, lint seluruh workspace, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, typecheck, dan test seluruh workspace.
- CI memvalidasi endpoint itinerary dan PUT asosiasi media TravelProduct, termasuk test unit pembuatan itinerary, proteksi deactivation variant yang masih direferensikan, dan replacement asosiasi media dalam transaksi.
- Bukti ini belum mencakup PostgreSQL integration test khusus rollback/concurrency lintas aggregate. Product source relations lain, Departure MeetingPoint mapping, serta Preview/Publish/Unpublish masih perlu diaudit/dituntaskan.
- `main` tidak diubah; PR #177 tetap OPEN/DRAFT.


### 8.99 — Koreksi semantik deactivation itinerary dan lifecycle ProductMedia

- Audit silang D5 dengan D10 menemukan bahwa deactivation itinerary memang harus mempertahankan variant/day/item serta mapping Departure historis; larangan berlaku untuk hard-delete, bukan penonaktifan. Menghapus guard yang keliru menolak deactivation saat mapping historis ada. Variant ditandai inactive, mapping tidak dihapus, dan Booking baru tetap harus menolak variant inactive.
- `RESOURCE_ALREADY_REFERENCED` tetap reserved karena tidak ada hard-delete V1; tidak digunakan oleh deactivation. Unit test kini membuktikan deactivation tetap membuat revision dan tidak menjalankan DELETE/mengubah mapping Departure.
- Menyelaraskan D5 media: `product_media` adalah mutable association source; Revision Coordinator mem-pin asosiasi ke `TravelProductRevisionMedia`. Asosiasi boleh dilakukan pada asset PRIVATE/PENDING_SCAN, tetapi asset deleted/deletion-reserved ditolak; publish/public delivery tetap mewajibkan CLEAN/PUBLIC.
- D5 ProductMedia request kini eksplisit memakai ordered `mediaAssociations[]`; D5/D10 deactivation dan media-attach criteria diperjelas agar konsisten.
- CI #4207 SUCCESS memvalidasi head sebelumnya; perubahan semantik ini memerlukan CI baru pada exact head.


### 9.00 — Sinkronisasi acceptance ProductMedia dengan lifecycle asset

- Memperbaiki satu acceptance D10 yang masih mensyaratkan CLEAN pada saat attach ProductMedia, padahal D5 membedakan asosiasi sumber dari gerbang publish/public delivery. Asosiasi sumber kini boleh PRIVATE/PENDING_SCAN selama asset CATALOG_CONTENT, satu instalasi, dan tidak deleted/deletion-reserved; publish/delivery tetap CLEAN/PUBLIC dan pinned ke published revision.
- D5 menegaskan product_media sebagai mutable source dan TravelProductRevisionMedia sebagai pin revision. D10 menegaskan deactivate itinerary mempertahankan mapping historis; RESOURCE_ALREADY_REFERENCED tetap reserved untuk hard-delete yang belum menjadi kontrak.
- Tidak ada perubahan keputusan Owner; hanya menyelaraskan kontrak dan acceptance yang sebelumnya saling bertentangan.


### 9.01 — Lengkapi relasi sumber TravelProduct dan urutan editorial

- Menambahkan mutation path PUT Destinations, ExperienceCategories, Facilities, Requirements, dan Safety Notices sesuai kontrak D5. Semua replacement mengunci TravelProduct, memvalidasi sumber master ACTIVE bila relevan, menyimpan perubahan dalam satu transaksi, membuat draft revision melalui Coordinator, dan menulis AuditEvent.
- ProductFacility, ProductRequirement, dan ProductSafetyNotice memperoleh sort_order. Migration backfill mempertahankan urutan snapshot lama (name/title lalu ID) sebagai sort order awal sebelum builder beralih ke sort_order/ID.
- SnapshotBuilder kini mengabaikan Destination/ExperienceCategory non-ACTIVE pada snapshot baru dan menyusun facilities/requirements/safety notices berdasarkan sort_order stabil. Snapshot payload tetap mengikuti schema registry; sort_order mengatur urutan, bukan menjadi field publik baru.
- Safety notice API mengikuti allowlist snapshot yang berlaku: INFO/WARNING/CRITICAL. Nilai CAUTION yang masih diizinkan oleh legacy DB CHECK tidak dapat masuk melalui API V1 dan akan ditolak oleh snapshot registry jika ditemukan pada data lama.
- Unit test dasar mencakup replacement Destination/ExperienceCategory, fasilitas terurut, serta penolakan severity di luar published snapshot allowlist. PostgreSQL migration/build/test CI exact head masih menunggu.
- main tidak diubah; PR #177 tetap OPEN/DRAFT.


### 9.02 — CI #4211 dan sinkronisasi D4/fixture ProductMedia

- CI #4211 (run ID `50867594852`) **SUCCESS** pada exact head `795ea06c7fa7e94d6603ad627dc57ac5c9074637`. PostgreSQL migration termasuk penambahan sort_order berhasil; seluruh assertion database, lint, build API/web, Finance importer, encrypted backup, typecheck, dan seluruh test workspace lulus.
- Menyelaraskan matriks constraint D4 untuk sort_order baru dan menghapus catatan lama yang menyiratkan itinerary tidak memiliki immutable snapshot; D4 kini konsisten dengan D1/D3/D5 dan runtime Revision Coordinator.
- Memperbaiki fixture SnapshotBuilder dari role `HERO` menjadi `COVER`, sesuai CHECK `travel_product_revision_media` dan kontrak D4/D5 (`COVER`/`GALLERY`).
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 9.03 — CI #4212 berhasil memvalidasi D4 dan fixture media

- CI #4212 (run ID `50868063202`) **SUCCESS** pada exact head `241162bb9784572369f46d46fa13156721564636`.
- Seluruh pipeline kembali lulus setelah pembaruan D4 integrity matrix dan fixture `COVER`: Prisma validation/generation, PostgreSQL migrations/assertions, lint, build API/web, Finance importer, encrypted backup, typecheck, dan seluruh test workspace.
- Tidak ada perubahan runtime pada commit ini; perubahan hanya dokumentasi D4 dan fixture unit test yang diselaraskan dengan enum role media database.


### 9.04 — Implementasi Preview, Publish, dan Unpublish TravelProduct

- Menambahkan Preview privat berdasarkan revisionId dengan owner/revision scope, validasi schema, no-store, dan asosiasi media revision yang dipin.
- Menambahkan Publish atomik: lock product, exact current revision, bukti Review append-only untuk revision yang sama, validasi published snapshot, gate asset CATALOG_CONTENT CLEAN/PUBLIC + latch/deletion kosong + object version + PUBLIC_THUMBNAIL/PUBLIC_DISPLAY versi/checksum cocok, supersede published revision lama, dan update pointer/status dalam transaksi yang sama.
- Publish retry untuk revision yang sama bersifat idempotent; product UNPUBLISHED tanpa draft baru dapat dipublish kembali memakai published revision yang masih current dan bukti Review yang sama, dengan media gate diperiksa ulang.
- Menambahkan Unpublish idempotent yang mengubah status owner menjadi UNPUBLISHED, mempertahankan published pointer dan revision history; tidak mengubah snapshot revision.
- Unit tests dasar untuk Preview scope, Publish review/media gates, dan Unpublish retention/idempotency ditambahkan. CI exact head masih menunggu.


### 9.05 — Koreksi build Preview/Publish dan selaraskan gate varian publik

- CI #4214 menemukan compile error pada nama property registry (`snapshots`, bukan `snapshotRegistry`) dan nama variabel audit (`republishing`). Keduanya dikoreksi.
- Publish gate diperketat agar hanya menghitung varian PUBLIC_THUMBNAIL/PUBLIC_DISPLAY yang memiliki storage object version dan storage key pada prefix `private/derived/`, sesuai resolver public media delivery. Unit test memastikan predicate ini tetap ada.
- CI exact head setelah koreksi menunggu.


### 9.06 — CI #4215 và audit cakupan mutation revision

- CI #4215 (run ID `50869700808`) **SUCCESS** pada exact head `7b974c169b0baf59c87d9d318a1dd8004c9bbe31`: build API/web, lint, typecheck, seluruh test workspace, Finance importer, dan encrypted backup runtime lulus.
- Audit jalur itinerary mengonfirmasi create/update/deactivate memanggil `TravelProductRevisionCoordinator.refreshDrafts` di transaksi source yang sama.
- Audit Pricing mengonfirmasi package create/update, tier create/update/delete, inclusions/exclusions, MeetingPoint price mapping, ProductAddOn, eligibility, serta perubahan master MeetingPoint/AddOn telah memiliki pemanggilan refresh. Master MeetingPoint/AddOn mengambil semua product terdampak secara DISTINCT; coordinator mengurutkan UUID, mengunci semua product, dan menggagalkan batch secara atomik jika satu snapshot gagal.
- Audit media association mengonfirmasi `replaceMedia` menulis `product_media` lalu membangun revision baru dalam transaksi yang sama. Scan/visibility operasional tetap tidak membuat revision.
- Gap validasi tersisa: bukti yang tersedia saat ini didominasi unit tests; belum ditemukan PostgreSQL integration test khusus yang membuktikan rollback lintas beberapa product, urutan lock deterministik pada database, dan concurrency/idempotency end-to-end untuk coordinator + pricing. Lanjutkan dengan test integrasi nyata sebelum lifecycle dinyatakan matang.


### 9.07 — Mengembalikan metadata revision dari mutasi sumber

- Coordinator kini mengembalikan `productId`, `revisionId`, dan `revisionNumber` untuk setiap produk yang berhasil direfresh.
- Response mutasi Destination/ExperienceCategory, Itinerary, dan editorial/media TravelProduct membawa `revisionUpdates[]` agar Admin dapat langsung mengetahui revision yang perlu Preview dan Review.
- Integrasi response Pricing masih menjadi bagian berikutnya; CI exact head menunggu.


### 9.08 — Metadata revision pada seluruh response mutasi Pricing

- Response update MeetingPoint/AddOn, perubahan harga MeetingPoint per paket, ProductAddOn, paket/tier, inclusions/exclusions, dan eligibility kini menyertakan `revisionUpdates[]` dari coordinator.
- Untuk endpoint yang menggunakan idempotency snapshot, metadata revision disimpan bersama response pertama dan dikembalikan persis saat replay; coordinator tidak dijalankan ulang.
- Perubahan master yang belum dipakai produk menghasilkan daftar kosong; perubahan master yang dipakai beberapa produk mengembalikan seluruh revision hasil refresh. CI exact head menunggu.


### 9.10 — Koreksi response deactivation Itinerary

- Jalur deactivation aktif sekarang mengembalikan `revisionUpdates` hasil coordinator; retry pada variant yang sudah nonaktif mengembalikan `revisionUpdates: []` dan tidak membuat revision baru.
- CI #4217 menemukan lint unused variable pada metadata deactivation; koreksi ini memastikan metadata dipakai di response. CI exact head berikutnya menunggu.


### 9.11 — Penyesuaian test contract response revisionUpdates

- Memperbarui test Pricing dan Admin untuk bentuk response `revisionUpdates[]`, termasuk array replacement yang kini dibungkus sebagai `{ items, revisionUpdates }`.
- Create Destination/ExperienceCategory, MeetingPoint, dan AddOn mengembalikan `revisionUpdates: []` karena master baru belum terhubung ke produk. Replay idempotency menyimpan dan mengembalikan field tersebut.
- CI sebelumnya menemukan tujuh assertion yang masih memakai response lama; fixture test diselaraskan dengan kontrak baru. CI berikutnya menunggu.


### 9.12 — Pastikan metadata master AddOn diteruskan ke response

- Memperbaiki helper `refreshAddOnDrafts` agar mengembalikan hasil coordinator, bukan membuangnya; update AddOn kini benar-benar menyertakan seluruh `revisionUpdates` yang dibuat.
- Test master MeetingPoint/AddOn diperketat untuk memastikan response mengandung metadata revision yang dikembalikan coordinator.
- CI exact head menunggu.


### 9.13 — Koreksi assertion exclusions Pricing

- CI #4221 hanya menyisakan satu assertion lama pada response penggantian PackageExclusions; assertion kini mencakup `revisionUpdates: []` untuk fixture tanpa coordinator.
- Lint, build API/web, dan typecheck pada CI #4221 telah lulus; test workspace akan diulang pada exact head baru.


### 9.14 — CI #4222 berhasil untuk kontrak response revision

- CI #4222 (run ID `50878286309`) **SUCCESS** pada exact head `faef61cf70f33a9d197671b6cd32315e9d988cb2`.
- Validasi Prisma, migrasi PostgreSQL, seluruh assertion schema/behavior, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, typecheck seluruh workspace, dan test seluruh workspace lulus.
- Kontrak API diperjelas: mutasi no-op tanpa revision baru mengembalikan `revisionUpdates: []`, sedangkan idempotency replay mengembalikan response tersimpan beserta metadata revision asli tanpa membuat revision tambahan.
- PR #177 tetap OPEN/DRAFT; pekerjaan berikutnya adalah memperkuat PostgreSQL integration coverage untuk rollback multi-product, lock ordering, concurrency, dan idempotency end-to-end.


### 9.15 — PostgreSQL integration test Revision Coordinator

- Menambahkan integration test PostgreSQL nyata untuk rollback atomik lintas dua TravelProduct ketika builder gagal pada produk kedua; verifikasi pointer draft, revision lama, dan audit tetap utuh.
- Menambahkan test dua transaksi bersamaan dengan urutan input produk berlawanan untuk membuktikan coordinator mengunci dalam urutan UUID deterministik, menghasilkan revision number berurutan, hanya menyisakan satu current draft per produk, dan mengembalikan metadata revision setiap produk.
- Test memakai database CI melalui `DATABASE_URL`; validasi exact head menunggu.


### 9.16 — CI #4224 dan PostgreSQL integration Revision Coordinator

- CI #4224 (run ID `50879270984`) **SUCCESS** pada exact head `0087ced1fedd4022a44b939ff917d187db7bf055`.
- PostgreSQL integration test baru lulus untuk rollback atomik lintas dua produk ketika snapshot build gagal pada produk kedua; current draft pointers, revision DRAFT lama, dan audit tetap tidak berubah.
- Test konkurensi dua transaksi dengan urutan input terbalik juga lulus: lock order deterministik, kedua refresh terserialisasi, revision number mencapai 3 pada kedua produk, hanya satu DRAFT current per produk, dan empat audit event tercatat.
- Lint, build API/database, build web, typecheck seluruh workspace, test seluruh workspace, migrasi PostgreSQL, Finance importer, dan encrypted backup runtime lulus.


### 9.17 — PostgreSQL integration idempotency Pricing

- Menambahkan integration test end-to-end `CatalogPricingService.createPackage` dengan PostgreSQL, SnapshotBuilder, RevisionCoordinator, dan AuditService nyata.
- Dua request bersamaan memakai idempotency key yang sama; test memastikan response snapshot dan `revisionUpdates` identik, satu package tersimpan, hanya satu revision baru dibuat, dan satu audit event tercatat.
- Cleanup integration fixture mencakup audit package, idempotency record, dan package fixture. CI exact head menunggu.

### 9.18 — Koreksi typecheck fixture PostgreSQL idempotency Pricing

- CI #4226 (run ID `50880012725`) gagal hanya pada tahap typecheck seluruh workspace; migrasi PostgreSQL, seluruh assertion database, lint, build API/database, build web, Finance importer, dan encrypted backup runtime sebelumnya lulus.
- Dua diagnostic pada `travel-product-revision.coordinator.postgres.integration.spec.ts` berasal dari widening literal `code: 'A'` menjadi `string`, sehingga fixture tidak kompatibel dengan `CreatePricePackageDto.code` yang dibatasi ke `"A" | "B" | "C"`.
- Memperbaiki fixture dengan `code: 'A' as const`; tidak mengubah perilaku runtime maupun kontrak API.
- Test workspace belum dijalankan pada CI #4226 karena typecheck gagal lebih dahulu. Validasi ulang exact head setelah koreksi masih menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.19 — Koreksi struktur PostgreSQL integration test setelah CI #4228

- CI #4228 (run ID `50880842813`) berhasil pada seluruh tahap migrasi/assertion PostgreSQL, lint, build API/database, build web, Finance importer, encrypted backup runtime, dan typecheck seluruh workspace.
- Test workspace gagal karena blok test concurrency pada `travel-product-revision.coordinator.postgres.integration.spec.ts` belum ditutup sebelum deklarasi test idempotency Pricing. Vitest kemudian mendeteksi deklarasi test bersarang dan menolak pengumpulan test.
- Menutup test concurrency dengan `});` sebelum test idempotency Pricing; tidak ada perubahan runtime atau assertion bisnis.
- Koreksi dikomit pada `c70d629df02c37d467d898a655e0e792333da26d`. Validasi CI pada exact head koreksi masih menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 9.20 — Koreksi penutup berlebih pada PostgreSQL integration test setelah CI #4230

- CI #4229 (run ID `50882175164`) berstatus `cancelled` dan hanya menjalankan setup; tidak menghasilkan validasi test.
- CI #4230 (run ID `50882197536`) menjalankan migrasi PostgreSQL dan seluruh assertion database hingga selesai, tetapi gagal pada `rush lint`.
- ESLint melaporkan parsing error pada baris 257 file `travel-product-revision.coordinator.postgres.integration.spec.ts`: terdapat satu penutup `});` berlebih setelah test idempotency Pricing. Penutupan test concurrency yang ditambahkan sebelumnya sudah benar; penutup berlebih berada di akhir blok `describe`.
- Menghapus hanya penutup berlebih tersebut. Perubahan dikomit pada `1a47259719a1b1437b84c49a5da21daf711450fe`; validasi CI exact head setelah koreksi masih menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.21 — Perbaikan deserialisasi advisory lock pada idempotency Pricing

- CI #4231 attempt pertama dibatalkan saat inisialisasi runner; attempt kedua berjalan dan melewati migrasi/assertion PostgreSQL, lint, build API/database, build web, Finance importer, encrypted backup runtime, serta typecheck seluruh workspace.
- rush test menemukan Prisma gagal mendeserialisasi hasil void dari SELECT pg_advisory_xact_lock(...) pada CatalogPricingService.consumeIdempotency.
- Mengubah query menjadi CTE MATERIALIZED yang tetap mengeksekusi advisory transaction lock, tetapi hanya mengembalikan kolom integer acquired kepada Prisma. Scope lock dan urutan transaksi tidak berubah.
- Perbaikan kode dikomit pada 2c7d596d793f8181c32bbb37c72f202d0bce6a53. Validasi CI exact head setelah koreksi masih menunggu.
- PR #177 tetap OPEN/DRAFT; main tidak diubah.


### 9.22 — CI #4234 berhasil dan penguatan lifecycle TravelProduct

- CI #4234 (run ID `50884854174`) **SUCCESS** pada exact head `de9fbc8bc4d075fdf483e90db46e81a81a4def20`. Seluruh tahap berhasil, termasuk migrasi/assertion PostgreSQL, lint, build API/web, Finance importer, encrypted backup runtime, typecheck, dan `rush test`.
- Pemeriksaan ulang dokumen induk D1–D10 pada baseline `main` dan kontrak yang dibawa branch PR #177 tidak menghasilkan keputusan Owner baru untuk lifecycle TravelProduct; tidak ada perubahan dokumen induk pada batch ini.
- Pemeriksaan service menemukan jalur idempotensi `TravelProductAdminService` masih membaca hasil `void` langsung dari `pg_advisory_xact_lock`. Query diperbaiki memakai CTE MATERIALIZED yang mempertahankan transaction advisory lock dan mengembalikan kolom integer; commit kode `d8fec4d3a8e4c9f943167345b05c5ee1377bcb49`.
- Menambahkan PostgreSQL integration test nyata untuk Preview, Publish yang ditolak sebelum Review, Review, Publish, Unpublish, republish revision yang sama, konsistensi pointer final, serta invalidasi Review lama ketika draft revision baru dibuat. Test menggunakan `TravelProductAdminService`, Snapshot Builder, AuditService, dan PostgreSQL CI; commit kode `456ea38012070697b8ea4787e1eb028848620734`.
- CI #4234 tidak mencakup dua commit di atas. Validasi exact head setelah perubahan Admin lock dan integration test lifecycle masih menunggu; tidak ada klaim lulus sebelum CI menjalankannya.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 9.23 — Perbaikan typecheck integration test lifecycle setelah CI #4237

- CI #4237 (run ID `50886081902`) gagal pada `rush typecheck` untuk API. Migrasi/assertion PostgreSQL, lint, build API/database, build web, Finance importer, dan encrypted backup runtime seluruhnya berhasil; `rush test` dilewati karena typecheck gagal.
- Error TS18046 terjadi pada hasil `TravelProductAdminService.create()` dan `updateDraft()` yang memang diinferensikan sebagai `unknown` karena jalur replay idempotency mengembalikan snapshot generik. Integration test mengakses `id` dan `currentDraftRevision` tanpa mempersempit tipe hasil.
- Mempersempit tipe hasil di batas test menggunakan structural type yang hanya menyatakan field yang dipakai; tidak mengubah kontrak runtime/service atau menyembunyikan error melalui `any`.
- Perbaikan test dikomit pada `eb0db49206d8915688f9bb365c6adfe817277ea7`. Validasi typecheck dan test PostgreSQL exact head masih menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 9.24 — Koreksi cleanup PostgreSQL lifecycle setelah CI #4239

- CI #4239 (run ID `50886734539`) berhasil melewati migrasi/assertion PostgreSQL, lint, build API/database, build web, Finance importer, encrypted backup runtime, dan typecheck seluruh workspace; `rush test` gagal pada cleanup fixture integration lifecycle.
- Akar masalah: test berhasil mem-publish TravelProduct, tetapi `afterAll` mengosongkan `published_revision_id` sementara status produk masih `PUBLISHED`. CHECK `travel_products_revision_pointer_ck` dengan benar menolak baris PUBLISHED tanpa published revision. Ini kegagalan cleanup test, bukan kegagalan lifecycle runtime.
- Memperbaiki cleanup agar mengembalikan status fixture ke `DRAFT` dalam statement yang sama saat mengosongkan current/published revision pointer, sebelum revision dan product dihapus. Tidak mengubah constraint maupun perilaku aplikasi.
- Perbaikan dikomit pada `e45c0de20d68a937d99988e377a28cedf7236428`. Validasi ulang PostgreSQL integration dan seluruh `rush test` pada exact head masih menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 9.25 — CI #4241 berhasil memvalidasi lifecycle TravelProduct

- CI #4241 (run ID `50888590932`) **SUCCESS** pada exact head `118e75db0ef79cdb1881db63912b9dadbbecd166`.
- Seluruh tahap berhasil: setup PostgreSQL 18.7, Prisma validation/generation, migrations, seluruh assertion schema dan behavior database, lint seluruh proyek Rush, build API/database, build web, Finance reconciliation importer, encrypted PostgreSQL/media backup runtime, typecheck seluruh workspace, dan `rush test` seluruh workspace.
- Test PostgreSQL lifecycle TravelProduct kini lulus, termasuk Preview, penolakan Publish sebelum Review, Review, Publish, Unpublish, republish, konsistensi pointer, invalidasi Review lama setelah draft baru, dan cleanup fixture yang menghormati CHECK constraint.
- Akar kegagalan #4239 telah dikoreksi pada commit kode `e45c0de20d68a937d99988e377a28cedf7236428`; tidak ada perubahan constraint atau perilaku runtime untuk memperbaiki cleanup test.
- CI ini memvalidasi exact head tersebut. Pembaruan tracker ini akan menghasilkan head baru dan memerlukan CI berikutnya untuk memvalidasi exact head terbaru.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Pematangan modul V1 berlanjut sesuai daftar pekerjaan yang masih terbuka.


### 9.26 — Penguatan PostgreSQL integration gate media publik TravelProduct

- Setelah CI #4241 sukses pada exact head sebelumnya, menambahkan PostgreSQL integration test end-to-end pada service Publish yang memakai database nyata, revision media association, dan Review evidence.
- Test membuktikan Publish menolak media revision yang masih PENDING_SCAN, derivative yang tidak cocok dengan source object version, derivative yang belum lengkap, visibility PRIVATE, public-delivery latch aktif, serta storage deletion reservation aktif.
- Setelah scan provenance lengkap, kedua safe variants terikat pada object version/checksum sumber yang tepat, visibility PUBLIC, latch kosong, dan deletion lifecycle kosong, Publish berhasil untuk revision yang sama.
- Fixture menggunakan media asset dan variant khusus test; perubahan state fixture yang melewati lifecycle worker dilakukan hanya di transaksi test dengan trigger dinonaktifkan secara lokal, dan cleanup menghapus association, variants, serta asset sebelum revision. Tidak mengubah runtime service, constraint, atau keputusan Owner.
- Commit test + tracker dilakukan sebagai satu commit atomik; CI #4242 pada head sebelumnya dapat dibatalkan oleh pembaruan ini. Validasi PostgreSQL integration, typecheck, dan seluruh `rush test` pada head baru menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.27 — CI #4244 berhasil memvalidasi lifecycle dan media gate TravelProduct

- CI #4244 (run ID `50891911638`) **SUCCESS** pada exact head `3cb66c7e285281f29e3b83e847f72b04803d2298`.
- Seluruh pipeline berhasil: PostgreSQL 18.7, Prisma validation/generation, migrations, schema dan behavior assertions lintas modul, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, typecheck seluruh workspace, dan `rush test`.
- PostgreSQL integration test TravelProduct membuktikan Preview/Review/Publish/Unpublish/republish, pointer/review invalidation, serta penolakan Publish sampai media revision berstatus CLEAN, visibility PUBLIC, safe variants lengkap dan cocok dengan source object version/checksum, public-delivery latch kosong, serta tidak ada storage deletion reservation.
- Fixture media yang memerlukan bypass trigger dilakukan hanya dalam transaksi test melalui pengaturan lokal; tidak ada perubahan runtime, schema, atau keputusan Owner.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Pematangan berikutnya berfokus pada pengujian PostgreSQL untuk konsistensi perubahan shared MeetingPoint/AddOn master terhadap seluruh TravelProduct terdampak, termasuk rollback, urutan lock, concurrency, dan idempotency.

### 9.28 — PostgreSQL integration shared catalog master updates

- Menambahkan fixture PostgreSQL untuk satu MeetingPoint dan satu AddOn yang masing-masing digunakan oleh dua TravelProduct melalui PackageMeetingPointPrice dan ProductAddOn.
- Integration test menjalankan update MeetingPoint yang gagal saat snapshot produk kedua dibangun; memastikan perubahan master, pointer/revision kedua produk, dan audit event seluruhnya rollback.
- Setelah rollback, test memvalidasi update master berhasil merefresh kedua produk, lalu menjalankan update MeetingPoint dan AddOn secara bersamaan terhadap himpunan produk yang sama. Test memeriksa metadata revision kedua produk, urutan nomor revision yang terserialisasi, satu current draft per produk, dan audit event yang tepat.
- Idempotency request create Pricing tetap diuji terpisah pada test PostgreSQL yang sudah ada; endpoint update master tidak memiliki kontrak idempotency key dan tidak ditambahkan perilaku baru.
- Validasi exact-head CI menunggu. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.29 — Koreksi CI shared master snapshot assertion

- CI #4251 gagal hanya pada PostgreSQL integration test shared MeetingPoint/AddOn: query assertion membandingkan JSON text `item->>'id'` dengan UUID fixture sehingga PostgreSQL menolak operator `text = uuid`.
- Mengubah sisi fixture/assertion menjadi perbandingan text dengan `masterPackageIds.id::text`; tidak mengubah runtime, schema, atau kontrak API.
- Tahap Prisma, migrasi, seluruh assertion database, lint, build API/database/web, Finance importer, encrypted backup runtime, dan typecheck pada CI #4251 berhasil. Test workspace gagal pada assertion tersebut; validasi ulang exact-head menunggu.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.

### 9.30 — Koreksi ekspektasi audit event setelah CI #4252

- CI #4252 (run ID `50897362089`) berhasil melewati seluruh tahap hingga typecheck; `rush test` gagal hanya pada assertion jumlah audit event di PostgreSQL integration test shared MeetingPoint/AddOn.
- Test mengharapkan tiga event MeetingPoint, padahal hanya ada dua update yang berhasil dikomit. Update ketiga sengaja memicu kegagalan snapshot builder dalam transaksi dan seluruh transaksinya, termasuk audit event, harus rollback.
- Mengoreksi assertion menjadi dua event. Ini menegaskan atomicity transaksi dan tidak mengubah runtime, schema, atau kontrak API.
- Validasi CI exact-head setelah koreksi masih menunggu. PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 9.31 Validasi CI #4253 dan penilaian penyelesaian modul — 2026-12-22

#### Hasil CI exact-head

GitHub Actions CI #4253 (run ID `50897917309`) pada commit `b9913a813b122f257e5c1e4bcbef2cd7bf1ef928` selesai **SUCCESS**. Satu job `Build, lint, typecheck and test` dan seluruh langkahnya berhasil, termasuk validasi Prisma, penerapan seluruh migration ke PostgreSQL 18.7 sementara, schema/domain SQL assertions, permission/lifecycle/concurrency checks, Rush lint, build API/database, build web, typecheck, dan test seluruh workspace. Finance reconciliation importer serta encrypted PostgreSQL/media backup runtime checks juga berhasil.

CI ini memvalidasi source pada SHA tersebut. CI tidak membuktikan pemasangan pada database klien, browser E2E, UAT, staging, konfigurasi provider produksi, backup off-site, restore drill, monitoring, atau kesiapan produksi. Koreksi assertion audit MeetingPoint yang dicatat pada §9.30 telah tervalidasi.

#### Apakah ada modul V1 yang benar-benar selesai?

**Belum ada domain/modul V1 yang dapat dinyatakan selesai secara menyeluruh (end-to-end) berdasarkan kontrak D1–D10 dan acceptance D10.** Kelulusan CI berarti source yang diuji lulus pemeriksaan otomatis yang tersedia; bukan berarti seluruh use case, UI, otorisasi route, dan acceptance domain telah selesai.

Penilaian berbasis bukti saat ini:

| Modul/area | Penilaian | Batas yang masih menghalangi status selesai |
|---|---|---|
| Media Runtime | Backend paling matang; lifecycle inti memiliki test unit, PostgreSQL, SQL, dan concurrency | Belum ada bukti UI Admin/browser E2E menyeluruh, staging, konfigurasi scanner/storage klien, serta backup/restore operasional |
| Identity & Access | Fondasi autentikasi, MFA, session, role, dan beberapa lifecycle tersedia | Lifecycle staf/session belum lengkap; permission route matrix HTTP positif/negatif belum menyeluruh; beberapa grant/permission masih perlu verifikasi |
| CMS & SiteConfiguration | Backend Page, Team Member, Navigation, FAQ, Gallery, SiteConfiguration tersedia dalam bagian-bagian teruji | UI Admin/workflow preview-review-publish, public rendering menyeluruh, route acceptance, dan browser E2E belum lengkap |
| Catalog & Pricing | Source, relasi/pricing tertentu, snapshot/revision infrastructure, dan test database bertambah | Product Workspace dan lifecycle penuh belum lengkap; beberapa endpoint/relasi kontrak belum tersedia; browser acceptance belum ada |
| Scheduling & Capacity | Schema, Departure read, crew roster dan sebagian invariant database tersedia | Departure mutation, availability, hold/allocation/release, reschedule, cancellation, dan concurrency workflow belum lengkap |
| Booking & Participant | Beberapa model, invariant, participant lifecycle, dan fondasi akses tersedia | Belum ada checkout runtime atomik yang menghubungkan Booking, peserta, snapshot finansial, PaymentObligation, dan kapasitas |
| Payment & Midtrans | Persistence PaymentAttempt dan exception workflow memiliki bukti schema/test | PaymentAttempt normal lifecycle, Snap, webhook signature/status, Get Status, dan pengakuan transaksi normal belum tersedia |
| Refund & Payout | Exception handling dan sebagian Finance/Payout support tersedia | Refund normal, kalkulasi kebijakan, approval, payout, dan rekonsiliasi end-to-end belum tersedia |
| Finance | Expense read/create/void, Adjustment, Reconciliation memiliki sebagian service/database tests | RBAC untuk beberapa route, laporan/export, ringkasan, attachment, dan integrasi transaksi lintas domain belum lengkap |
| Crew & Operations | CrewProfile/CrewRoster dan sebagian roster behavior tersedia | Grant/route acceptance dan UI Admin; TripExecution, checklist, manifest, serta Departure History belum lengkap |
| Frontend & customer journey | Build web berhasil | Checkout, Product Workspace, sejumlah Admin workspace, mobile navigation sesuai D7, browser E2E, accessibility, dan responsive acceptance belum selesai |

#### Kriteria untuk menyatakan modul selesai

Modul baru dapat diberi status **SELESAI** jika seluruh kondisi berikut terbukti pada ruang lingkup modul tersebut:
1. Seluruh use case V1 dan kontrak API/domain yang berlaku telah diimplementasikan; tidak ada placeholder atau jalur inti yang masih hilang.
2. Schema, migration, transaksi, idempotency, audit, dan invariant sesuai D1–D6 serta D8.
3. Permission OWNER/ADMIN terbukti melalui pengujian route/guard positif dan negatif, bukan hanya keberadaan decorator atau migration.
4. Test unit, integration PostgreSQL, rollback/concurrency, dan acceptance D10 yang relevan lulus.
5. UI/workflow yang menjadi tanggung jawab modul terhubung dan lulus browser E2E, responsive, serta accessibility acceptance sesuai D7/D10.
6. Dokumentasi kontrak kanonis dan tracker sinkron; tidak ada keputusan Owner yang belum dipenuhi.
7. Batas operasional modul diuji pada environment yang sesuai; klaim staging/produksi hanya dibuat jika bukti environment tersebut benar-benar tersedia.

Komponen yang sudah matang tetap boleh dinyatakan **selesai pada sub-scope teknisnya** jika scope dan bukti dibatasi secara eksplisit. Jangan menaikkan status seluruh modul hanya karena satu service, tabel, endpoint, atau test telah selesai.

#### Status branch

PR #177 tetap OPEN/DRAFT, base `main` tidak berubah, dan branch ini tetap menjadi workspace pengerjaan. Setelah pembaruan tracker ini, CI baru harus diperiksa pada commit tracker terbaru; hasil #4253 tetap menjadi bukti validasi source pada SHA `b9913a8`, bukan otomatis bukti CI untuk commit berikutnya.


### 9.32 — CI #4254 berhasil dan fondasi pembuatan Departure

- CI #4254 (run ID `50898759407`) **SUCCESS** pada exact head `3905a8a8aeb0bf190ec1df8a97c82bda2bcb2708`. Seluruh langkah wajib berhasil, termasuk migrasi PostgreSQL 18.7, seluruh assertion database, lint, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, typecheck, serta seluruh test workspace.
- Penilaian penyelesaian modul diperjelas: belum ada domain V1 yang lengkap end-to-end sampai UI/browser acceptance dan bukti operasional; namun sub-scope backend yang dibatasi dengan jelas telah selesai, termasuk PackageInclusion API dan TravelProduct backend lifecycle/snapshot pipeline. Media Runtime backend juga memiliki bukti kuat untuk lifecycle inti. Status keseluruhan modul tetap mengikuti gap UI, route authorization, E2E, staging, dan acceptance masing-masing.
- Memulai Alur Kerja Scheduling berdasarkan kontrak D4/D5/D8/D10 yang sudah ada. Migration `20261222110000_scheduling_departure_management_permissions` menambahkan permission granular `scheduling.departure.create/update/meeting_point.manage/cancel` dan grant eksplisit OWNER/ADMIN. Pembatalan tetap wajib fresh MFA step-up dan reason sesuai D5/D8; tidak ada wildcard atau Owner bypass.
- Endpoint `POST /admin/scheduling/departures` ditambahkan dengan SessionAuth, PermissionsGuard, CSRF, permission `scheduling.departure.create`, Idempotency-Key, AuditEvent, dan response snapshot dalam transaksi yang sama. Departure baru berstatus DRAFT dan kapasitas awal nol; validasi mengikat capacity unit ke jenis partisipasi produk (OPEN_TRIP=PARTICIPANT, PRIVATE_TRIP=GROUP), memeriksa rentang waktu, serta memastikan PricePackage aktif dimiliki TravelProduct yang dipilih.
- Unit tests baru mencakup create transaction/audit/idempotency snapshot, ketidakcocokan capacity unit, dan package ownership. SQL behavior test membuktikan grant OWNER/ADMIN untuk permission Scheduling; CI workflow menjalankan assertion tersebut.
- Perubahan ini baru merupakan fondasi create Departure. GET detail, update dengan optimistic concurrency, mapping MeetingPoint/itinerary, publication/availability, capacity allocation, cancellation/resolution, dan PostgreSQL integration tests masih belum selesai. CI untuk commit ini menunggu exact head.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah.


### 9.33 — Koreksi assertion RBAC setelah grant Scheduling eksplisit

- CI #4255 (run ID `50899681154`) gagal pada step `Assert CMS and Media Owner/Admin permission boundaries`. PostgreSQL migration, schema catalog, dan assertion sebelum step tersebut berhasil. Log menunjukkan assertion lama menolak setiap permission `scheduling.*` selain `scheduling.departure.read`.
- Akar masalah adalah test CMS/Media yang belum diperbarui setelah migration Scheduling memberi grant granular kepada OWNER/ADMIN. Ini bukan kegagalan migrasi atau runtime Scheduling.
- Assertion diperbaiki agar tetap menolak permission Scheduling yang belum disetujui, tetapi mengizinkan tepat lima permission yang tercatat pada D8: `read`, `create`, `update`, `meeting_point.manage`, dan `cancel`. D8 §3.1 diperbarui untuk merekam pengecualian eksplisit OWNER/ADMIN dan kontrol step-up pada pembatalan.
- Tidak ada perubahan terhadap migration atau runtime pada koreksi ini. CI ulang wajib memvalidasi ulang assertion RBAC dan seluruh test pada exact head baru.


### 9.34 — Koreksi unit test validasi capacity unit Departure

- CI #4256 (run ID `50900181079`) berhasil melewati migrasi PostgreSQL 18.7, seluruh SQL assertions termasuk CMS/Media dan Scheduling role grants, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, serta typecheck.
- Satu unit test gagal karena mengharapkan mismatch capacity unit ditolak sebelum transaksi dibuka. Implementasi harus membaca `participation_type` dari TravelProduct di dalam transaksi agar keputusan capacity unit memakai sumber data otoritatif dan konsisten terhadap perubahan bersamaan.
- Test diperbaiki dengan mock transaksi yang mengembalikan OPEN_TRIP, lalu memverifikasi GROUP ditolak setelah pembacaan produk dan sebelum package/departure write, audit, atau snapshot idempotency. Runtime tidak diubah.
- CI ulang pada exact head setelah koreksi masih wajib; belum boleh menyatakan batch create Departure lulus penuh.


### 9.35 — CI #4257 berhasil untuk fondasi Departure create

- CI #4257 (run ID `50900823048`) **SUCCESS** pada exact head `0b753c66ad07b4ca0b62b16502434d43da426573`.
- Seluruh langkah CI berhasil: Prisma validation/generation, seluruh migration pada PostgreSQL 18.7, schema catalog assertions, seluruh SQL behavior tests (termasuk CMS/Media role boundary dan Scheduling OWNER/ADMIN grants), Rush lint, build API/database, build web, Finance reconciliation importer, encrypted PostgreSQL/media backup runtime, typecheck, dan seluruh test workspace.
- Test mismatch capacity unit sekarang memverifikasi urutan yang benar: idempotency lock/record → baca participation type TravelProduct → reject capacity unit yang tidak cocok → tidak melakukan package/departure write, audit, atau response snapshot.
- Hasil ini memvalidasi source dan unit/SQL test yang tersedia pada SHA tersebut. Belum ada PostgreSQL integration test yang menjalankan POST Departure melalui service/controller terhadap DB nyata; karena itu endpoint create belum dinyatakan selesai secara acceptance.
- Status Scheduling: fondasi permission dan POST create tersedia serta CI lulus; GET detail, PUT update/optimistic concurrency, publish/availability, Departure MeetingPoint/itinerary mapping, capacity allocation, cancellation/resolution, serta API PostgreSQL integration/E2E masih terbuka.


### 9.36 — CI #4258 berhasil dan Admin Departure detail

- CI #4258 (run ID `50901387899`) **SUCCESS** pada exact head `18ac53e2a5e96b5efc52b65a9e01835bed2c758f`. Ini memvalidasi pembaruan D8 dan tracker setelah CI #4257.
- Menambahkan `GET /admin/scheduling/departures/{id}` dengan permission `scheduling.departure.read` dan `Cache-Control: no-store`. Projection detail mencakup jadwal/status/kapasitas, mapping MeetingPoint + package + itinerary variant, serta agregat jumlah allocation ACTIVE dan unit kapasitas.
- Query detail tidak membaca BookingParticipant atau kolom PII. Test unit memeriksa mapping/summary dan memastikan query tidak memproyeksikan data peserta atau identitas.
- Endpoint ini belum memiliki PostgreSQL integration test/API guard E2E; statusnya implemented + unit-tested, belum diterima sebagai complete.
- Berikutnya: PUT Departure update dengan expectedUpdatedAt, status transition allowlist, capacity reduction guard, lock Departure, dan audit. Setelah itu mapping MeetingPoint/itinerary dan public availability.


### 9.37 — CI #4259 berhasil dan Departure update lifecycle

- CI #4259 (run ID `50901961187`) **SUCCESS** pada exact head `483ba3f11216952d7d0b0d251f5fea65af478ded`. Admin Departure detail dan safe projection telah lolos lint, build, typecheck, dan test workspace.
- Menambahkan `PUT /admin/scheduling/departures/{id}` dengan permission `scheduling.departure.update`, CSRF, `Idempotency-Key`, `expectedUpdatedAt`, row lock Departure, AuditEvent, dan response snapshot dalam transaksi yang sama.
- PUT hanya mengizinkan DRAFT→PUBLISHED; cancellation terpisah dan ABORTED/COMPLETED tetap dimiliki lifecycle TripExecution. Publish memvalidasi TravelProduct published revision, package publik/aktif/valid + tier, jadwal, serta kecocokan capacity unit; itinerary mapping tidak menjadi publish gate sesuai D10.
- Perubahan jadwal ditolak jika ada allocation ACTIVE. Capacity reduction tidak boleh di bawah unit allocation ACTIVE; counter/ledger drift menolak update dan memerlukan controlled reconciliation. Semua validasi dilakukan setelah lock Departure.
- D5 dan D10 diperbarui untuk kontrak error dan acceptance optimistic update, schedule lock, capacity guard, serta publish eligibility. Unit tests menutup update normal dan capacity reduction guard.
- CI exact-head untuk batch ini menunggu. PostgreSQL integration tests untuk update/publish, route authorization E2E, mapping, availability, allocation, dan cancellation masih terbuka.


### 9.38 — Pemeriksaan kontrak PUT Departure sebelum CI

- Setelah CI #4259 **SUCCESS** pada SHA `483ba3f11216952d7d0b0d251f5fea65af478ded`, PUT Departure ditambahkan pada batch berikutnya.
- Pemeriksaan statis sebelum CI menemukan import type `UpdateDepartureDto` belum ditambahkan pada service. Import tersebut diperbaiki sebelum validasi CI; tidak ada perubahan perilaku runtime akibat koreksi ini.
- D5 §9 ditambah error code yang benar-benar digunakan oleh PUT: transition invalid, active allocations, capacity reduction, counter/ledger reconciliation, capacity unit mismatch, dan unpublished TravelProduct.
- Exact-head CI untuk batch PUT setelah koreksi ini masih menunggu.


### 9.39 — Penyelarasan HTTP status untuk publish validation

- Sebelum exact-head CI PUT Departure selesai, review kontrak menemukan tiga kegagalan publish yang merupakan validasi kelayakan input, bukan konflik concurrency: TravelProduct belum published, capacity unit tidak cocok, dan PricePackage tidak bookable.
- Service kini memetakan kondisi tersebut ke HTTP 422 sesuai D5/D10; konflik state/concurrency/capacity ledger tetap HTTP 409. Tidak mengubah business rule atau schema.
- Exact-head CI setelah penyelarasan ini masih menunggu.


### 9.40 — Koreksi ekspektasi unit test HTTP 422

- CI #4262 (run ID `50903144336`) melewati migration PostgreSQL, seluruh SQL behavior assertions, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, dan typecheck.
- Satu unit test capacity unit masih mengharapkan `BadRequestException` setelah validasi create diselaraskan ke HTTP 422 sesuai D5/D10. Runtime menghasilkan `UnprocessableEntityException` dengan code `DEPARTURE_CAPACITY_UNIT_INVALID`, sesuai kontrak.
- Ekspektasi test diperbarui menjadi `UnprocessableEntityException`; tidak ada perubahan runtime.
- Exact-head CI setelah koreksi ini masih wajib.


### 9.41 — CI #4263 berhasil untuk Departure update/publish

- CI #4263 (run ID `50903700207`) **SUCCESS** pada exact head `8eb523836e0c408bd7a5bdbed9b2f8c1a57a7aac`.
- Seluruh langkah wajib lulus: migration PostgreSQL 18.7, schema catalog dan seluruh SQL behavior assertions, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, typecheck, dan semua test workspace.
- Dengan hasil ini, POST create, GET detail, dan PUT update/publish Departure telah melewati CI dan unit tests. PUT memiliki optimistic concurrency, idempotency snapshot, audit, row lock, publish eligibility, schedule lock saat allocation aktif, capacity reduction guard, dan counter/ledger reconciliation guard.
- Belum ada PostgreSQL integration test yang memanggil POST/PUT service melalui database nyata, belum ada HTTP route authorization E2E, dan belum ada browser Admin acceptance. Maka ini tetap backend implementation slice, bukan modul Scheduling selesai.
- Pekerjaan berikutnya: Departure MeetingPoint mapping + itinerary variant assignment, diikuti public availability, atomic capacity allocation/hold/release, cancellation/resolution, serta integration/concurrency tests.


### 9.42 — Departure MeetingPoint package-specific mapping

- Menambahkan `PUT /admin/scheduling/departures/{id}/meeting-points` dengan permission khusus, session + CSRF, no-store, `Idempotency-Key`, `expectedUpdatedAt`, dan full replacement.
- Setiap item mengikat `pricePackageId + meetingPointId + itineraryVariantId?`; berlaku untuk Open Trip dan Private Trip katalog. Validasi memastikan package milik product, MeetingPoint aktif dan memiliki PackageMeetingPointPrice eligibility, serta itinerary (jika diisi) aktif dan cocok product/package.
- Currency diturunkan dari PricePackage. Legacy `price_adjustment` selalu ditulis nol; tidak ada input currency/nominal/price adjustment dari client.
- Mutasi, timestamp Departure, AuditEvent, dan idempotency response snapshot berada dalam satu transaksi. Mapping yang tidak berubah secara semantik diurutkan deterministik untuk request hash.
- Menambahkan guard agar ItineraryVariant yang masih direferensikan DepartureMeetingPoint tidak dapat dinonaktifkan.
- D4, D5, D8, dan D10 diselaraskan sebagai koreksi atas keputusan V1 Private Trip katalog langsung menggunakan PricePackage dan mapping package-specific yang telah ada di D1/D4; tidak ada keputusan bisnis baru.
- Unit tests ditambahkan untuk replacement, derivasi currency, duplicate tuple, dan referensi itinerary. PostgreSQL integration, route authorization E2E, concurrency/failure-injection, dan browser Admin acceptance masih terbuka.
- CI exact-head wajib dijalankan sebelum slice ini dapat dinyatakan tervalidasi.


### 9.43 — Audit sinkronisasi D4 untuk Catalog/Pricing/Private Trip

- Audit ulang D1–D10 terhadap `main` dan head PR menemukan narasi lama D4 §4.1 serta §Scope V1 masih menyebut tier, fee MeetingPoint NOT NULL, eligibility Add-on, dan direct Private Trip Booking belum tersedia, padahal migration `20261220120000_catalog_tier_checkout_eligibility` telah menerapkannya.
- D4 dikoreksi agar membedakan schema yang sudah tersedia dari runtime Booking/Capacity dan preflight database klien yang masih belum tersedia. Tidak ada keputusan bisnis baru.
- Baris relasional `departure_meeting_points` juga sudah diselaraskan dengan UNIQUE package-specific yang aktif; D5/D8/D10 telah diselaraskan pada commit sebelumnya.


### 9.44 — CI #4271 sukses untuk Departure MeetingPoint mapping awal

- CI #4271 (run ID `50906715984`) **SUCCESS** pada exact implementation head `a5124ab254d82e883ae927363bbbb6622ef18041`.
- Migration PostgreSQL 18.7, schema/catalog assertions, lint seluruh Rush projects, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, typecheck, dan seluruh test workspace lulus.
- Unit tests mapping replacement, duplicate tuple, currency derivation, dan guard deactivation itinerary ikut lulus pada CI.
- Status tetap **partial backend slice**: PostgreSQL integration khusus endpoint mapping, route authorization/CSRF E2E, failure-injection/concurrency tests, browser Admin acceptance, public availability, Booking gate, serta atomic capacity allocation/hold/release belum selesai.
- Commit dokumentasi ini memerlukan CI exact-head baru; keberhasilan #4271 tidak otomatis membuktikan commit dokumentasi turunannya.


### 9.45 — Koreksi sisa narasi Private Trip legacy pada D10

- Audit seluruh D1–D10 menemukan dua kriteria D10 lama yang masih menyatakan itinerary/MeetingPoint Private Trip V1 berasal dari accepted PrivateTripOffer.
- D10 dikoreksi: Open Trip dan Private Trip katalog sama-sama memakai Departure + PricePackage + MeetingPoint + itinerary mapping; snapshot Offer hanya untuk data legacy/deferred.
- Koreksi ini menyelaraskan D10 dengan keputusan direct Private Trip catalog Booking dan schema migration yang sudah ada; tidak ada keputusan Owner baru.

### 9.46 — CI #4272 sukses setelah sinkronisasi D4

- CI #4272 (run ID `50907219237`) **SUCCESS** pada exact head `29bf5c632cb4b8a643089f2241390b48d1860a24`.
- PostgreSQL migration/schema assertions, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, typecheck, dan seluruh test workspace lulus.
- Perubahan berikutnya pada D10/tracker tetap memerlukan CI exact-head baru.


### 9.47 — CI #4273 sukses setelah koreksi D10 Private Trip

- CI #4273 (run ID `50907808790`) **SUCCESS** pada exact head `1b3941d11a12f4e34a2884d025f012a50454bec6`.
- PostgreSQL migration/schema assertions, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, typecheck, dan seluruh test workspace lulus.
- D4/D5/D8/D10 kini konsisten bahwa Private Trip katalog V1 menggunakan PricePackage + Departure package-specific MeetingPoint/itinerary mapping; PrivateTripOffer tetap legacy/deferred.
- CI ini membuktikan perubahan source dan dokumen pada head tersebut. CI #4274 (run ID `50908349159`) juga **SUCCESS** pada exact head tracker `ed710e3cd4c7f7cf86b2ad6216e8a2f0a74c1f81`.


### 9.48 — Public Departure availability (implementasi awal)

- Menambahkan `GET /public/departures` dan `GET /public/departures/{id}` tanpa autentikasi, dengan `Cache-Control: no-store`.
- Query hanya menampilkan Departure PUBLISHED yang TravelProduct-nya PUBLISHED, booking window sedang terbuka menurut waktu PostgreSQL, jadwal masih di masa depan, dan kapasitas tersedia.
- Package, MeetingPoint, dan ItineraryVariant harus aktif/eligible dan tercantum pada published TravelProductRevision yang sama. Mapping tanpa itinerary aktif tidak ditampilkan sebagai opsi Booking.
- Respons mengelompokkan opsi MeetingPoint per PricePackage, mengembalikan kapasitas tersedia yang indikatif, serta tidak membaca atau mengekspos Booking/participant PII/allocation rows.
- Query filters travelProductId, packageId, from, to divalidasi sebelum akses database; hasil dibatasi 200 Departure.
- Unit tests ditambahkan untuk query gates, published snapshot isolation, safe projection, dan filter validation. PostgreSQL integration, HTTP route tests, concurrent Booking/capacity revalidation, dan browser acceptance tetap terbuka.
- CI exact-head wajib dijalankan; slice ini belum dinyatakan selesai.


### 9.49 — Remediasi lint Public Departure availability

- CI #4276 (run ID `50909507971`) gagal hanya pada lint `@typescript-eslint/no-empty-object-type` di signature query service yang menggunakan union `| {}`; migration/schema assertions telah lewat.
- Mengganti tipe kosong dengan `Partial<PublicDepartureFilters>` dan normalisasi null yang eksplisit. Tidak ada perubahan query/aturan bisnis.
- Exact-head CI setelah koreksi wajib dijalankan.


### 9.50 — CI #4277 sukses untuk public Departure availability awal

- CI #4277 (run ID `50909862356`) **SUCCESS** pada exact implementation head `c852daa08be2def15b5103c1d53f51ea1c1e1032`.
- Migration/schema assertions, lint, build API/database, build web, Finance reconciliation importer, encrypted backup runtime, typecheck, dan seluruh unit/workspace tests lulus.
- Query public availability telah lulus lint/build/unit tests. PostgreSQL integration untuk eksekusi query terhadap published snapshot dan mapping nyata ditambahkan pada langkah berikutnya; route E2E dan booking-time capacity revalidation tetap terbuka.
- Commit integrasi ini memerlukan CI exact-head baru.


### 9.51 — Remediasi fixture PostgreSQL public availability

- CI #4278 (run ID `50910580625`) melewati migration, lint, build, dan typecheck, tetapi PostgreSQL integration fixture gagal pada CHECK `travel_products_revision_pointer_ck`.
- Akar masalah: fixture memasukkan TravelProduct berstatus PUBLISHED sebelum mengisi `published_revision_id`; CHECK berlaku meski trigger dinonaktifkan untuk fixture.
- Fixture diperbaiki: insert sebagai DRAFT, buat revision PUBLISHED, lalu set pointer + status PUBLISHED dalam satu UPDATE. Cleanup mengembalikan status DRAFT sebelum melepas pointer.
- Runtime public availability tidak berubah; exact-head CI wajib diulang.


### 9.52 — Koreksi constraint fixture PostgreSQL public Departure

- CI #4279 (run ID `50911121450`) melewati migrasi PostgreSQL 18.7, seluruh schema/behavior assertions, lint, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, serta typecheck. `rush test` gagal pada suite PostgreSQL `departure-public.postgres.integration.spec.ts`.
- Akar masalah: fixture membuat `travel_product_revisions` dengan `publication_state='PUBLISHED'` tetapi tidak mengisi `published_at`, sehingga CHECK `travel_product_revisions_published_at_ck` menolak insert. Status/pointer TravelProduct sudah disusun dalam urutan yang benar pada koreksi sebelumnya; fixture revisi masih belum memenuhi invariant publikasi.
- Fixture kini mengisi `published_at` menggunakan waktu PostgreSQL (`clock_timestamp()`) pada insert revision PUBLISHED. Tidak ada perubahan runtime, schema, kontrak, atau keputusan produk.
- Exact-head CI setelah koreksi ini wajib dijalankan; public availability belum dinyatakan lulus PostgreSQL integration sampai hasil tersebut berhasil.


### 9.53 — CI #4280 sukses untuk PostgreSQL public Departure availability

- CI #4280 (run ID `50911812130`) **SUCCESS** pada exact head `5efd25cc6a818a43a7f1697bd83ef207366a54bb` setelah koreksi fixture `published_at`.
- Seluruh 47 langkah workflow berhasil, termasuk migrasi PostgreSQL 18.7, schema/behavior assertions, lint, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, typecheck, serta `rush test`.
- PostgreSQL integration `departure-public.postgres.integration.spec.ts` berhasil menjalankan query terhadap fixture published TravelProductRevision, package/tier, MeetingPoint eligibility, itinerary variant, Departure, dan mapping; filter serta safe projection juga lulus.
- Public availability kini memiliki bukti query PostgreSQL nyata pada exact head ini. Hasil tetap bersifat indikatif; checkout harus mengulang validasi dan alokasi kapasitas secara atomik. Route-level HTTP authorization/cache tests, transactional capacity reserve/release, concurrency, Booking integration, dan browser acceptance masih terbuka.
- PR #177 tetap OPEN/DRAFT; tidak ada perubahan pada `main`. Commit dokumentasi ini memerlukan CI exact-head tersendiri.


### 9.54 — HTTP boundary tests untuk public Departure availability

- Menambahkan HTTP integration tests untuk `GET /public/departures` dan `GET /public/departures/{id}` melalui Nest application nyata dengan service/Prisma dependency yang terisolasi.
- Membuktikan route publik tidak membutuhkan session, kedua route mengirim `Cache-Control: no-store`, filter diteruskan sebagai parameter bertipe, filter UUID malformed ditolak sebelum query PostgreSQL, dan Departure yang tidak bookable tidak dienumerasi (404).
- Ini melengkapi PostgreSQL query integration pada §9.53; belum menguji browser, checkout, atau atomic capacity reservation. Exact-head CI wajib dijalankan.


### 9.55 — Koreksi assertion HTTP public Departure

- CI #50912804256 gagal hanya pada satu assertion di `departure-public.routes.http.integration.spec.ts`; seluruh tahapan sebelumnya dan tiga HTTP test lainnya lulus.
- Akar masalah: test mengharapkan payload Nest generik `{ statusCode: 404 }`, sedangkan exception contract API yang benar mengembalikan `{ code: 'DEPARTURE_NOT_FOUND' }`. Status HTTP tetap 404 dan `Cache-Control: no-store` juga sudah benar.
- Assertion diperbaiki agar memverifikasi payload error domain yang aktual. Tidak ada perubahan runtime, query, schema, atau kontrak API.
- Exact-head CI setelah koreksi wajib lulus sebelum scope dilanjutkan.


### 9.56 — CI #50913541338 sukses dan sinkronisasi kontrak Booking

- CI #50913541338 **SUCCESS** pada exact head `36ae9672904b6deef4188ea4a88ac10a411bff29`; seluruh 47 langkah utama workflow berhasil, termasuk migrasi PostgreSQL 18.7, schema/behavior assertions, lint, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, typecheck, serta `rush test`.
- Kegagalan CI sebelumnya pada HTTP test Public Departure telah diselesaikan dengan assertion error contract `DEPARTURE_NOT_FOUND`; tidak ada perubahan runtime pada perbaikan tersebut.
- Pemeriksaan ulang kontrak checkout menemukan narasi fisik D4 yang tertinggal dari migration `20261220120000_catalog_tier_checkout_eligibility`: source Booking V1 Open Trip dan Private Trip katalog sama-sama memakai PricePackage, dan checkout context Private Trip katalog memakai typed target `PRIVATE_TRIP_BOOKING` yang terikat pada Departure. D4 diselaraskan dengan schema/migration aktif; D8 memperjelas bahwa bootstrap CSRF berlaku untuk kedua jenis produk katalog; D9 memperjelas bahwa checkout context V1 tidak memakai PrivateTripOffer.
- Tidak ada keputusan bisnis baru dan tidak ada perubahan schema/runtime. Booking checkout API/service tetap belum tersedia; berikutnya implementasi runtime context + Booking atomik harus mengikuti D1–D10 dan acceptance PostgreSQL pada D10.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Commit sinkronisasi dokumen ini memerlukan CI exact-head baru.


### 9.57 — CI #4284 sukses untuk sinkronisasi kontrak checkout

- CI #4284 (run ID `50914650586`) **SUCCESS** pada exact head `4c222452cb04685ae2fb61fb166c805ef386642d`; seluruh 47 langkah utama berhasil, termasuk validasi/generate Prisma, migrasi dan schema assertions PostgreSQL 18.7, behavior assertions lintas modul, lint, build API/database dan web, Finance reconciliation importer, encrypted backup runtime, typecheck, serta `rush test`.
- Pemeriksaan kontrak lanjutan menemukan D5 §2.0/keamanan dan D8 §kapabilitas publik masih menyebut checkout Open Trip saja. Keduanya diperjelas agar berlaku untuk Open Trip dan Private Trip katalog yang memakai Departure; PrivateTripRequest/Offer tetap legacy/deferred.
- Tidak ada perubahan keputusan bisnis, schema, atau runtime. Implementasi checkout context dan Booking runtime masih belum tersedia dan menjadi pekerjaan berikutnya.
- PR #177 tetap OPEN/DRAFT; `main` tidak diubah. Perubahan dokumentasi ini memerlukan CI exact-head baru.


### 9.58 — Bootstrap checkout context publik (implementasi awal)

- Menambahkan endpoint POST /public/checkout/contexts untuk target Departure Open Trip dan Private Trip katalog; typed target legacy PrivateTripOffer tidak diterima.
- Bootstrap menggunakan Origin/Referer policy global, rate limit, Idempotency-Key, response no-store, cookie capability host-only/HttpOnly/SameSite=Lax, serta CSRF token yang terikat pada nama dan nilai cookie. Token tidak dikembalikan dalam JSON.
- Context dan slot peserta dibuat dalam satu transaksi PostgreSQL; token hanya disimpan sebagai HMAC hash. Bootstrap tidak mengalokasikan atau menahan kapasitas; kapasitas dari public availability hanya pemeriksaan awal dan wajib divalidasi ulang saat Booking commit.
- Menambahkan unit test cookie, CSRF capability, serta HTTP route boundary. Slice ini belum memiliki bukti PostgreSQL integration untuk persistence/idempotency/rollback dan belum melengkapi POST /public/bookings; karena itu modul Booking tetap partial / belum selesai.
- D1–D10 dibandingkan ulang terhadap main; perbedaan yang ada merupakan keputusan/kontrak yang sudah diselaraskan pada branch, termasuk Private Trip katalog berbasis Departure dan PRIVATE_TRIP_BOOKING. Tidak ditemukan keputusan Owner baru yang memerlukan perubahan canonical docs.
- Exact-head CI wajib dijalankan setelah seluruh perubahan source dan tracker pada commit ini.


### 9.60 — Verifikasi bootstrap checkout context dan hardening waktu

- CI #4287 SUCCESS pada exact SHA c867ec8ba42238f37173f956d64e94d936213b42; 52 langkah lulus, termasuk PostgreSQL migrations/schema behavior, lint, build, backup runtime, typecheck, dan seluruh Rush tests. CI #4286 sebelumnya gagal hanya karena Prisma tidak dapat membaca hasil `void` advisory lock; perbaikan di §9.59 tervalidasi.
- Audit ulang D1–D10 menemukan batas context idle 30 menit dan absolute 2 jam pada D8. Validasi expiry idempotency/context dipindahkan ke database clock agar tidak bergantung pada jam proses aplikasi.
- Actor audit bootstrap diperbaiki menjadi `BOOTSTRAP` (bukan `SYSTEM_WORKER`) agar provenance aktor sesuai asal request publik.
- Context COMPLETED hanya dapat direplay melalui idempotency yang sama selama batas expiry masih valid; tidak dapat digunakan untuk membuat Booking baru. Penggunaan baru tetap hanya ACTIVE.
- Langkah berikutnya tetap melengkapi validasi tier participantCount dan POST /public/bookings dengan transaksi Booking/capacity/payment-obligation/snapshot/grant/history/audit/outbox/idempotency yang atomik. Modul Booking belum selesai.


### 9.61 — Koreksi regresi query lock pada hardening expiry

- Saat menggabungkan hardening expiry §9.60, source checkout context tanpa sengaja mengambil versi query advisory lock sebelum perbaikan Prisma §9.59. Ini mengembalikan hasil `void` dan berisiko mengulang kegagalan CI #4286.
- Query dikembalikan ke bentuk yang sudah terbukti lulus CI #4287 (`IS NULL AS acquired`) sambil mempertahankan expiry berbasis database clock dan replay context COMPLETED yang identik.
- Audit actor bootstrap disetel ke `BOOTSTRAP`, sesuai provenance request publik.
- Commit ini harus divalidasi pada exact-head CI sebelum pekerjaan Booking berikutnya digabungkan.


### 9.62 — CI hardening checkout context sukses

- CI #4289 SUCCESS pada exact SHA b450c7531f4f2387e7b4f6fe26c52c0803a09f30; seluruh 52 langkah lulus, termasuk migrasi PostgreSQL, schema/behavior assertions, lint, API/web build, backup runtime, typecheck, dan seluruh Rush tests.
- Validasi mencakup hasil advisory lock Prisma, idempotency replay, persistence context/slot, rollback saat audit gagal, HTTP bootstrap route, cookie capability, serta CSRF binding.
- Bootstrap context tetap merupakan slice awal; belum menyelesaikan validasi tier participantCount, endpoint POST /public/bookings, enkripsi PII peserta, atomic capacity allocation, financial snapshot, PaymentObligation, PublicBookingAccessGrant, history, Outbox, dan concurrency/oversell acceptance end-to-end.
- PR #177 tetap OPEN/DRAFT. Lanjutkan ke validasi checkout final dan orkestrasi Booking sesuai urutan lock D2/D9; jangan mengubah main.


### 9.63 — Validasi descendant CI dan koreksi scope cookie Booking

- CI #4290 SUCCESS pada exact SHA 9879358b870ad926d99208efecf63edf12a89d68; 52 langkah lulus. Ini memvalidasi commit tracker-only setelah CI #4289 dan memastikan evidence §9.62 ikut berada pada descendant hijau.
- Audit kontrak D5/D8 menemukan PublicAccessGrantService memakai prefix __Host- dengan Path=/, sedangkan D5 menetapkan __Secure-booking-access-{bookingReference} dan D8 mengharuskan cookie host-only yang dibatasi path ke satu Booking. Prefix __Host- memang mewajibkan Path=/, sehingga tidak dapat memenuhi scope per Booking.
- Cookie Booking dikoreksi ke __Secure-booking-access-{reference} tanpa atribut Domain (tetap host-only), dengan Path /api/v1/public/bookings/{reference}. Clear-cookie wajib memakai path yang sama. Cookie legacy PrivateTripRequest tidak diaktifkan pada NUN V1 dan tidak diubah.
- Perubahan ini mengikuti kontrak keamanan/API yang telah ada; bukan keputusan produk baru. Exact-head CI wajib membuktikan perubahan dan test cookie.


### 9.64 — Koreksi pemetaan file pada tree cookie Booking

- Pemeriksaan tree setelah commit §9.63 menemukan blob spec test dan blob tracker tertukar pada path masing-masing. Perbaikan ini hanya mengoreksi pemetaan path/blob; source service cookie tetap sama.
- Spec `public-access-grant.service.spec.ts` dipetakan ke blob test yang benar dan `ImplementationProgress.md` ke tracker yang benar. CI #4291 pada tree perantara dibatalkan oleh update ref; exact-head CI berikutnya menjadi bukti valid.


### 9.65 — Enkripsi PII peserta versi awal

- CI #4292 SUCCESS pada exact SHA 0c25f9ae67c8512d313e75ac9b00c01122ccf0f3; 52 langkah lulus. Cookie grant Booking sekarang memakai prefix `__Secure-`, host-only (tanpa Domain), dan path `/api/v1/public/bookings/{reference}`; test set/clear cookie memakai path yang sama.
- Menambahkan `PiiEncryptionService` pada IdentityAccessModule untuk field NIK, alamat terdaftar, dan catatan kesehatan peserta: AES-256-GCM, IV acak, tag autentikasi, envelope key version v1/v2, serta AAD yang mengikat participant id dan nama field. Production gagal startup bila active key tidak tersedia.
- D8 §14.2 dan D9 §3.1 diselaraskan dengan format envelope, rotasi key, dan secret-manager provisioning. Tidak ada key material atau data historis yang dimasukkan ke repository; tidak ada migration re-encryption historis.
- Unit test mencakup round-trip, rotasi versi, field/participant binding, tampering, malformed envelope, missing/invalid key, dan production fail-closed.
- Booking runtime masih partial. Berikutnya implementasi orchestrator POST /public/bookings beserta CapacityAllocation, PaymentObligation, Outbox, snapshots, context completion, dan acceptance concurrency PostgreSQL.


### 9.66 — Penguatan test tampering envelope PII

- Test integritas envelope PII diubah agar memodifikasi byte authentication tag secara langsung. Ini menghindari false negative akibat perubahan karakter Base64URL pada bit padding yang tidak mengubah byte hasil decode.
- Tidak ada perubahan runtime atau kontrak; exact-head CI tetap menjadi gerbang validasi.


### 9.67 — Perbaikan import type PII encryption

- CI #4294 gagal pada API build dengan TypeScript TS1484: `OnModuleInit` merupakan type dan harus diimpor menggunakan `import type` karena `verbatimModuleSyntax` aktif.
- Import dipisahkan menjadi runtime `Injectable` dan type-only `OnModuleInit`. Lint dan database migrations pada CI tersebut sudah lulus; build berhenti tepat pada satu error kompilasi ini.
- Exact-head CI setelah koreksi wajib memvalidasi ulang API/web build, typecheck, dan seluruh tests.


### 9.68 — Penarikan implementasi PII yang belum memiliki keputusan Owner

- Review keputusan keamanan terdahulu menegaskan bahwa NUN V1 mewajibkan input NIK tanpa upload KTP dan skema ciphertext tersedia, tetapi algoritma enkripsi, desain key custody/rotation/restore, akses dekripsi, redaction, retention, serta deletion belum disetujui atau dibuktikan. Tidak ada durasi retensi baru yang boleh diasumsikan.
- Karena itu, implementasi PiiEncryptionService AES-GCM dan perubahan spesifik D8/D9 yang dibuat pada §9.65–§9.67 ditarik kembali. File service/test dihapus dan IdentityAccessModule serta D8/D9 dikembalikan ke baseline sebelum perubahan tersebut. Tidak ada jalur yang menyimpan NIK/alamat/catatan kesehatan sebagai plaintext.
- CI #4294 gagal pada TS1484 sebelum build selesai; CI #4295 untuk import fix dibatalkan saat penarikan ini. Tidak ada CI sukses yang diklaim untuk PII runtime.
- Booking participant persistence/POST /public/bookings tetap diblokir sampai Owner menyetujui desain enkripsi dan key management yang sesuai keputusan keamanan. Komponen kapasitas, PaymentObligation, Outbox, serta validasi katalog dapat dimatangkan terpisah.


### 9.69 — Verifikasi penarikan PII dan command ports lintas modul

- CI #4296 SUCCESS pada exact SHA 90635a90ded97c3ec7e719f34944be40023919ea; 52 langkah lulus setelah penarikan implementasi PII yang belum disetujui. D8/D9 dan IdentityAccessModule kembali ke baseline; cookie Booking path-scoped tetap dipertahankan.
- Menambahkan command port `CapacityAllocationService` pada Scheduling untuk reserve atomik (counter Departure + CapacityAllocation dalam satu SQL statement) dan release dengan urutan lock Departure sebelum CapacityAllocation. Open Trip memakai unit per peserta; Private Trip memakai satu unit GROUP.
- Menambahkan `PaymentObligationService` pada Payment untuk satu kewajiban per Booking, status awal UNPAID, FULL tanpa deposit, dan DP dengan deposit tepat 50% menggunakan aritmetika integer minor units.
- Menambahkan `OutboxService` untuk append envelope versioned/deduplicated berstatus PENDING. Tidak ada worker, provider call, atau efek eksternal di dalam transaksi.
- Ketiga service menerima transaction executor dari Booking orchestrator; tidak membuka transaksi sendiri. BookingService/POST /public/bookings belum dibuat karena proteksi PII peserta masih memerlukan keputusan Owner.
- Unit tests dibuat untuk reserve/release capacity, DP/FULL obligation, dan Outbox envelope. Exact-head CI berikutnya wajib memvalidasi command ports.


### 9.70 — Hardening serialisasi Outbox

- Sebelum CI, review tipe TypeScript menemukan `JSON.stringify` dapat menghasilkan `undefined` untuk objek dengan `toJSON` khusus. Outbox sekarang menolak hasil non-string sebelum query persistence, selain menangani circular/serialization error.
- Perubahan ini menjaga payload Outbox selalu berupa JSON object valid; exact-head CI menjadi bukti validasi seluruh command ports.


### 9.71 — Import type-only untuk transaction executor

- Review sebelum typecheck menemukan `PrismaService` pada CapacityAllocation, PaymentObligation, dan Outbox hanya digunakan sebagai tipe transaction executor. Import disesuaikan menjadi `import type` agar kompatibel dengan `verbatimModuleSyntax`.
- Tidak ada perubahan runtime; exact-head CI berikutnya memvalidasi semua command port dan unit tests.


### 9.72 — Validasi jumlah peserta terhadap tier paket terpublikasi

- CI #4299 SUCCESS pada exact SHA 37ddcdc918e38ab300ea2eb58e93ef7a83f03989; 52 langkah lulus untuk CapacityAllocationService, PaymentObligationService, OutboxService, SchedulingModule, dan unit tests.
- `DeparturePublicService.hasEligibleParticipantCount` memeriksa jumlah peserta terhadap tier yang benar-benar ada pada published `TravelProductRevision` dan mencocokkan id, rentang peserta, unit amount, serta currency terhadap row `PricePackageTier` aktif. Ini mencegah tier relational yang berubah tetapi belum terpublikasi dipakai untuk checkout.
- `CheckoutContextService` menolak jumlah peserta yang tidak didukung tier sebelum context/idempotency record dibuat. Test mencakup SQL contract, input invalid, dan tidak ada persistence saat tier tidak eligible.
- Validasi ini hanya preflight; Booking final tetap harus mengulang seluruh validasi di transaksi checkout dengan row lock dan alokasi kapasitas atomik.


### 9.73 — Lengkapi acceptance tier pada PostgreSQL context test

- Acceptance PostgreSQL untuk `CheckoutContextService` ditambahkan pada lokasi test suite yang benar: saat `DeparturePublicService` menyatakan tidak ada tier yang cocok, bootstrap harus mengembalikan `DEPARTURE_PARTICIPANT_COUNT_UNAVAILABLE` dan tidak membuat `IdempotencyRecord` atau context.
- Test juga memastikan package id dan participant count diteruskan ke query eligibility. Exact-head CI berikutnya memvalidasi service, integration test, dan tracker.


### 9.74 — Kalkulator harga Booking V1

- CI #4301 SUCCESS pada exact SHA 7f4dd4435f33b72f75cb93def10cf0f5c793d328; 52 langkah lulus, termasuk test PostgreSQL bootstrap context dan validasi tier peserta.
- Menambahkan `BookingPriceCalculator` sebagai kalkulator murni berbasis integer minor units. Harga tier paket dan biaya Meeting Point dihitung per peserta; AddOn opsional dihitung sesuai `PER_PARTICIPANT`, `PER_BOOKING`, `PER_UNIT`, atau `PER_GUIDE` dan quantity rules D2/D5. AddOn yang quantity 0 tidak menghasilkan snapshot/biaya.
- Snapshot lines memisahkan alokasi `PARTICIPANT` (paket/Meeting Point per participant) dan `BOOKING_SHARED` (AddOn tanpa pemetaan identitas peserta). Discount, fee, dan tax tetap 0; tidak ada biaya operasional atau harga dari client.
- Kalkulator didaftarkan di BookingModule dan diuji untuk semua unit, quantity, currency mismatch, duplikasi, zero quantity, dan aritmetika tanpa floating point.
- Booking orchestrator tetap belum diaktifkan karena proteksi PII dan key management belum mendapat keputusan Owner.


### 9.75 — Perbaikan registrasi kalkulator pada BookingModule

- CI #4302 gagal pada lint karena `BookingPriceCalculator` diimpor ke controller, padahal provider dideklarasikan di `booking.module.ts`; import controller tidak terpakai. API build telah mencapai lint dan hanya menemukan error tersebut.
- Registrasi diperbaiki pada modul yang benar: `BookingPriceCalculator` menjadi provider dan export `BookingModule`, sementara import yang tidak terpakai di controller dihapus. Tidak ada perubahan kalkulasi atau API.


### 9.76 — Penguncian dan finalisasi CheckoutContext

- CI #4303 SUCCESS pada exact SHA fbd8af8a61c691278d78cc7947a9a012a6978da4; 52 langkah lulus untuk kalkulator harga Booking dan tier eligibility.
- `CheckoutContextService.lockForBooking` men-lock context dengan hash capability token, memvalidasi kind/Departure/participant count, memperpanjang idle expiry hanya dalam absolute TTL, lalu men-lock seluruh slot secara berurutan. Slot harus cocok tepat dengan request dan belum dipakai; replay COMPLETED hanya diizinkan untuk Booking yang sama.
- `completeForBooking` mengubah context ACTIVE menjadi COMPLETED hanya jika semua slot telah terhubung ke participant milik Booking yang sama. Semua operasi menerima transaction executor; tidak membuka transaksi sendiri.
- Test unit dan PostgreSQL integration mencakup active lock, exact slot binding, completed replay, slot mismatch, dan finalization guard. Endpoint POST /public/bookings tetap menunggu keputusan desain PII sebelum dapat diaktifkan.


### 9.77 — Perbaikan import mock pada test context finalization

- Review pre-CI menemukan test baru memakai `vi.fn()` tetapi belum mengimpor `vi` dari Vitest. Import ditambahkan sebelum exact-head CI; tidak ada perubahan runtime.


### 9.78 — Deklarasi tipe hasil query context lock

- CI #4305 gagal pada API build dengan TS2304 karena dua tipe hasil query `LockedContextRow` dan `LockedSlotRow` dipakai oleh metode finalisasi tetapi belum dideklarasikan. Lint dan pemeriksaan database telah lulus.
- Kedua tipe ditambahkan sesuai proyeksi SQL context dan slot; tidak ada perubahan query, runtime behavior, atau kontrak API.


### 9.79 — Perbaikan fixture PostgreSQL CheckoutContext lock

- CI #4306 gagal pada TypeScript TS2304 karena test finalisasi CheckoutContext mereferensikan `fixtures` yang tidak didefinisikan pada suite ini. Test sudah memiliki fixture PostgreSQL tunggal (`departureId`) dan menggunakan OPEN_TRIP_BOOKING dengan tiga slot; test kini memakai fixture lokal eksplisit tersebut.
- Tidak ada perubahan runtime. Perbaikan hanya menyelaraskan test dengan data yang benar-benar dibuat oleh `beforeAll`; exact-head CI harus membuktikan typecheck dan PostgreSQL integration.


### 9.80 — Validasi fixture CheckoutContext PostgreSQL

- CI #4307 SUCCESS pada exact SHA bb2e45fe7c36c1ed1b4ddb2dd7c07f7dcf79dd60; seluruh 52 langkah lulus, termasuk PostgreSQL migrations/schema assertions, lint, API/database dan web build, typecheck, serta `rush test`.
- Perbaikan §9.79 terbukti: fixture lokal OPEN_TRIP_BOOKING dengan tiga participant slot menyelesaikan TS2304 pada test `lockForBooking`. Tidak ada perubahan runtime atau schema.
- Command ports CapacityAllocation, PaymentObligation, dan Outbox tetap terdaftar pada modul pemiliknya; test unit tersedia. Berikutnya tambahkan bukti PostgreSQL untuk capacity race/rollback dan audit konsistensi counter-ledger sebelum Booking orchestrator.


### 9.81 — Acceptance PostgreSQL CapacityAllocation

- CI #4308 SUCCESS pada exact SHA f6d050b0ab7140314255c2803ed7e416621a0d04; 52 langkah lulus setelah tracker §9.80.
- Menambahkan integration test PostgreSQL untuk dua transaksi yang berebut slot terakhir (tepat satu sukses, tidak over-capacity), release idempoten dengan counter sama dengan ledger ACTIVE, dan rollback counter ketika insert allocation gagal pada unique sequence.
- Test memakai PostgreSQL CI nyata dan foreign key Booking/Departure pada command path; fixture hanya melewati constraint sumber yang tidak terkait dengan capacity command. Tidak ada perubahan runtime/schema.
- Exact-head CI berikutnya wajib membuktikan ketiga skenario berjalan pada database integration, bukan sekadar unit mock.


### 9.82 — Koreksi literal SQL pada acceptance CapacityAllocation

- CI #4309 gagal di lint karena literal SQL pada integration test menggunakan escape apostrof ganda (`\\'`) di dalam string TypeScript, sehingga parser menganggap string berakhir sebelum waktunya.
- Escape diperbaiki menjadi satu backslash (`\'`) pada literal SQL fixture dan query assertion. Ini hanya koreksi sintaks test; service/runtime tidak berubah.
- Exact-head CI berikutnya wajib menjalankan ulang lint, typecheck, dan PostgreSQL concurrency/rollback acceptance.


### 9.83 — Acceptance PostgreSQL PaymentObligation dan Outbox

- CI #4310 SUCCESS pada exact SHA 7775034d712ce3ee76843b79ba9db0095e242515; seluruh 52 langkah lulus setelah koreksi escape SQL §9.82.
- Menambahkan PostgreSQL integration lintas command ports: DP 50% menyimpan satu PaymentObligation UNPAID dan event Outbox PENDING dalam transaksi yang sama; FULL menyimpan deposit/balance deadline NULL; unique Booking obligation dan Outbox deduplication key ditegakkan; kegagalan transaksi membatalkan kedua insert.
- Test tidak mengaktifkan provider, worker, atau Booking endpoint. Command ports tetap menerima transaction executor dan tidak membuka transaksi sendiri.
- Exact-head CI berikutnya memvalidasi integration test pada PostgreSQL 18.7.


### 9.84 — Koreksi escape SQL command-port integration

- Preflight review menemukan literal SQL pada integration test PaymentObligation/Outbox masih memiliki escape apostrof ganda dari pembentukan file. Escape dikoreksi menjadi satu backslash sebelum CI lint berjalan.
- Tidak ada perubahan service/runtime; exact-head CI memvalidasi syntax, DB integration, dan seluruh suite.


### 9.85 — Perbaikan import PaymentObligation pada integration test

- CI #4312 lulus lint dan build aplikasi, tetapi typecheck gagal karena test lintas modul Booking mengimpor `PaymentObligationService` dari direktori Booking. Implementasi service berada di `modules/payment`.
- Import diperbaiki menjadi `../payment/payment-obligation.service.js`. Error tipe `created` yang muncul sebagai dampak import tidak ditemukan diharapkan ikut hilang setelah symbol ter-resolve.
- Tidak ada perubahan runtime; exact-head CI berikutnya memvalidasi typecheck dan acceptance PostgreSQL.


### 9.86 — Persistensi BookingPriceSnapshot

- CI #4313 SUCCESS pada exact SHA 42a7e76cac853e2af2cf325f1e8d81096eee6c70; seluruh 52 langkah lulus setelah import PaymentObligationService diperbaiki.
- Menambahkan `BookingPriceSnapshotService` sebagai command port yang menerima transaction executor: menyimpan header immutable beserta JSON snapshot, setiap line dengan participant/shared scope, dan hanya AddOn terpilih pada `BookingAddOn`.
- Validasi memastikan UUID/scope peserta, line totals, grand total, currency, dan AddOn snapshot konsisten sebelum persistence. Service tidak membuka transaksi sendiri.
- Unit dan PostgreSQL integration tests ditambahkan untuk participant lines, shared AddOn, snapshot header, dan persistensi hanya pada AddOn terpilih. Exact-head CI berikutnya menjadi bukti validasi.


### 9.87 — Koreksi escape SQL snapshot integration

- Preflight lint review menemukan literal SQL fixture BookingPriceSnapshot masih menggunakan escape apostrof ganda dari generator teks. Diperbaiki menjadi escape TypeScript satu backslash sebelum CI validasi.
- Tidak ada perubahan runtime atau perilaku snapshot; exact-head CI berikutnya menjalankan ulang seluruh pemeriksaan.


### 9.88 — Validasi persistensi BookingPriceSnapshot

- CI #4315 SUCCESS pada exact SHA f7716a31aad362733cf4f9467bc1972eaffbfc78; seluruh 52 langkah lulus, termasuk PostgreSQL 18.7, lint, API/database dan web build, typecheck, serta `rush test`.
- `BookingPriceSnapshotService` dan test-nya tervalidasi: header snapshot, line peserta, line shared AddOn, dan BookingAddOn terpilih tersimpan pada transaksi pemanggil. Unit tests menolak participant scope/total/duplicate AddOn yang tidak konsisten.
- Kapasitas kini memiliki acceptance concurrency/release/rollback PostgreSQL; PaymentObligation dan Outbox memiliki acceptance DP/FULL, deduplication, dan rollback atomik.
- Booking POST orchestrator masih belum diaktifkan: proteksi PII peserta (NIK, alamat terdaftar, catatan kesehatan), key custody/rotation/restore, masking dan akses dekripsi harus memiliki keputusan Owner dan bukti readiness sebelum data peserta dapat dipersist.


### 9.89 — Acceptance PostgreSQL untuk PaymentAttempt

- CI #4316 SUCCESS pada exact SHA 8037ec57e5454517a67073e97433d1079a317ccd; seluruh 52 langkah lulus. Ini memvalidasi baseline setelah persistensi BookingPriceSnapshot dan command ports sebelumnya.
- Menambahkan PostgreSQL integration test untuk persistensi PaymentAttempt yang terikat pada PaymentObligation, stage, amount, currency, dan provider MIDTRANS.
- Test juga memverifikasi constraint database menolak provider order reference duplikat, nomor attempt duplikat pada obligation+stage yang sama, dan provider selain MIDTRANS.
- Test tidak membuat transaksi provider, tidak mengakui dana, tidak mengubah Booking/PaymentObligation, dan tidak mengaktifkan callback. Tidak ada perubahan schema/runtime pada batch ini.
- PaymentAttempt runtime orchestration dan Midtrans adapter tetap pekerjaan berikutnya; Snap token, status provider, webhook signature, Get Status, idempotency request, serta PaymentTransaction harus tetap mengikuti D5/D9 dan belum boleh dianggap aktif hanya karena persistence lulus.
- Booking POST tetap diblokir sampai keputusan Owner dan readiness keamanan PII peserta diselesaikan. Jangan menyimpan data peserta plaintext atau mengaktifkan checkout setengah jadi.


### 9.90 — Validasi acceptance PostgreSQL PaymentAttempt

- CI #4317 SUCCESS pada exact PR head SHA 0d7803d997bd583e73db8b297530bc5fae8290df; seluruh 52 langkah lulus, termasuk PaymentAttempt persistence constraints, lint, API/database dan web build, Finance importer, encrypted backup runtime, typecheck, serta rush test.
- PostgreSQL integration test §9.89 lulus bersama suite workspace. Bukti mencakup persistensi attempt dan penolakan order reference/sequence/provider yang tidak valid.
- Cakupan yang lulus ini membuktikan persistence dan constraint, bukan PaymentAttempt orchestration, integrasi Midtrans Snap, webhook, Get Status, atau pengakuan PaymentTransaction. Komponen tersebut harus dikembangkan sebagai alur terpisah sesuai D2/D5/D9 dan tidak boleh menerima nominal/status dari browser.
- Booking POST tetap diblokir sampai desain perlindungan PII peserta dan key management memperoleh keputusan Owner serta bukti readiness. Jangan mengaktifkan penyimpanan NIK/alamat/catatan kesehatan sebelum gerbang tersebut terpenuhi.


### 9.91 — Validasi tracker setelah PaymentAttempt

- CI #4318 SUCCESS pada exact SHA 511d97b39fed7cf1226f4a9f80ef0abfb30d01e7; seluruh 52 langkah lulus.
- Commit ini hanya mencatat hasil CI #4317 pada tracker; tidak mengubah runtime/schema.
- PaymentAttempt persistence dan constraint telah tervalidasi. Payment orchestration, Midtrans Snap, webhook, provider status verification, dan PaymentTransaction tetap belum dinyatakan selesai.
- Catatan sinkronisasi aturan keberangkatan: keputusan Owner terdahulu menetapkan Open Trip minimum 15 peserta; Private Trip katalog publik dapat berangkat mulai 1 peserta. Aturan minimum khusus Camping dan One Day Trip belum ditemukan sebagai keputusan terpisah. D2/D3 saat ini belum memuat aturan minimum Open Trip tersebut secara eksplisit; dokumentasi kanonis perlu disinkronkan dengan keputusan yang sudah disetujui sebelum perilaku scheduling/checkout diimplementasikan.


### 9.92 — Sinkronisasi keputusan minimum peserta keberangkatan

- D2 §12.2.1 dan D3 §Scheduling disinkronkan dengan keputusan Owner yang sudah disetujui: Open Trip memerlukan minimum 15 peserta agregat pada satu Departure; Private Trip katalog publik dapat berjalan mulai satu peserta tanpa minimum keberangkatan.
- Minimum 15 adalah ambang total peserta pada Departure, bukan jumlah minimum peserta yang wajib dimasukkan dalam satu Booking.
- Camping dan One Day Trip adalah kategori pengalaman, bukan participation type; ambang mengikuti Open Trip/Private Trip.
- Tidak ditetapkan auto-cancel/auto-abort jika Open Trip belum mencapai 15 peserta. Keputusan operasional tersebut tidak boleh diciptakan oleh implementasi.
- Pemeriksaan kode Scheduling saat ini menunjukkan reserve capacity hanya menjaga kapasitas maksimum dan jendela/status Departure; belum ditemukan enforcement agregat minimum 15 peserta untuk keberangkatan. PricePackage/PricePackageTier min_participants adalah batas rentang harga/paket, bukan pengganti threshold keberangkatan.
- Karena itu, minimum Open Trip sudah merupakan keputusan bisnis, tetapi enforcement operasional dan bukti PostgreSQL masih terbuka. Sebelum mengimplementasikannya, tentukan event/status peserta yang dihitung sebagai peserta minimum agar Booking pending/unpaid tidak salah dianggap sebagai peserta yang siap berangkat.


### 9.93 — Koreksi minimum peserta menjadi konfigurasi fleksibel

- Klarifikasi Owner menggantikan angka tetap 15 peserta: minimum keberangkatan bukan angka universal dan tidak boleh di-hardcode. Owner/Admin dapat menetapkan nilai sesuai kebutuhan masing-masing Departure; nilai dapat berbeda antar-Departure.
- Peserta yang dihitung untuk progres minimum adalah peserta dari Booking dengan pembayaran DP 50% atau FULL 100% yang telah berhasil diverifikasi. Booking yang belum memiliki pembayaran terverifikasi tidak dihitung.
- Sistem bertugas menyimpan konfigurasi, menghitung/menampilkan progres, serta mencatat perubahan dan aktivitas melalui audit log. Sistem tidak menentukan angka bisnis dan tidak otomatis membatalkan atau memutuskan keberangkatan ketika minimum belum tercapai.
- D2 §12.2.1 dan D3 §Scheduling diselaraskan. Ini perubahan dokumentasi keputusan Owner; belum ada perubahan schema/runtime atau enforcement. Implementasi perlu memeriksa model Departure dan batas CMS/Admin yang tersedia sebelum memilih representasi konfigurasi.


### 9.94 — Audit lintas dokumen dan implementasi V1 berdasarkan klarifikasi Owner

**Ruang lingkup:** D1–D10 dan indeks dokumentasi; dokumen tambahan di luar indeks; Prisma schema/migration; backend route/controller/service; frontend repository/component; test PostgreSQL dan CI pada PR #177. Pemeriksaan runtime/schema ini read-only; temuan dicatat untuk remediation terkonsolidasi setelah semantik permission Admin dikonfirmasi.

**Bukti CI baseline:** CI #4321 (run 51019313662) SUCCESS pada exact SHA f83ef567c0637a4524f67e72fe41252647290123. Seluruh 52 langkah berhasil, termasuk migrasi PostgreSQL 18.7, schema catalog assertions (125 tabel, 113 trigger), behavior checks CMS/Media/Catalog/Scheduling/Crew/Finance/Identity/PaymentAttempt, Rush lint/build/typecheck/test, dan backup runtime. CI tidak membuktikan browser E2E; tidak ditemukan test suite browser pada apps/web.

**RBAC dan Identity — GAP KRITIS:**
- Role manusia aktif tetap OWNER dan ADMIN. Effective permission saat ini dihitung hanya dari user_roles → role_permissions → permissions; schema belum memiliki relasi grant/override permission per User. Admin A dan Admin B dengan role ADMIN menerima permission yang sama.
- IdentityLifecycleService hanya grant/revoke role ADMIN; tidak ada endpoint grant/revoke permission individual. Identity controller belum menyediakan staff directory lengkap/suspend-disable flow yang disebut sebagai target dokumentasi, dan frontend hanya memiliki login/MFA/accept-invitation; belum ada Owner workspace untuk mengelola staf dan permission per Admin.
- D1, D2, D5, D7, D8, D10 serta dokumen teknis SiteConfiguration masih menyatakan mapping ADMIN global seragam/tidak ada per-user override. D3/D4 juga belum memiliki model/schema penetapan permission per User. Ini bertentangan dengan klarifikasi Owner terbaru: Owner harus dapat memberikan hak berbeda kepada masing-masing Admin tanpa menambah role manusia baru.
- Permission backend sudah dipisah per operasi pada banyak route dan umumnya memakai SessionAuthGuard, PermissionsGuard, CSRF untuk mutasi, serta step-up untuk tindakan sensitif. Namun mapping default ADMIN masih mencakup sejumlah hak update/publish/manage pada CMS, Catalog, Pricing, Scheduling, dan Crew. Keputusan apakah Admin secara default hanya read/create atau juga dapat update perlu ditegaskan sebelum mengubah grant baseline.

**Audit log — integritas dasar ada, workflow belum lengkap:**
- Migration 20261205090000_integrity_constraints memasang trigger audit_events_append_only yang menolak UPDATE dan DELETE. AuditService hanya menyediakan pencatatan.
- Tidak ditemukan endpoint/API read AuditEvent, permission audit.read aktif di migration, maupun UI Audit pada Dashboard. D8/D10 menetapkan audit read sebagai kebutuhan, tetapi belum ada runtime consumer.
- Test audit_actor_provenance_behavior.sql memeriksa provenance/insert, bukan percobaan UPDATE/DELETE langsung terhadap AuditEvent. Tambahkan PostgreSQL behavior assertion khusus append-only agar perlindungan trigger terbukti secara perilaku.

**CMS — backend tersedia sebagian, UI Admin belum mencakup seluruh alur:**
- Backend CMS Page, SiteConfiguration, Navigation/FAQ/Gallery source, Media, dan TeamMemberProfile memiliki route/service tertentu; Page dan SiteConfiguration mendukung draft/preview/publish, dan public header/footer membaca published SiteConfiguration.
- UI CMS yang ada mengelola sebagian Page kebijakan, FAQ, dan sebagian field identitas/SEO/kontak/CTA. UI belum menyediakan pengelolaan Navigation Header/Footer, Gallery, Media Library, logo/brand media, dan seluruh field Footer/policy links. Homepage editor masih mock/local browser dan ApiWebsiteContentRepository.saveHomepageHero() sengaja melempar BackendContractUnavailableError. Team Directory Admin workspace belum ditemukan.
- Public Gallery masih memakai data statis; tidak terhubung dengan Gallery source API/published revision. Navigation source API ada tetapi belum ditemukan UI untuk menggunakannya.
- Fondasi CMS backend bukan bukti CMS end-to-end telah siap digunakan Owner/Admin.

**Catalog dan website publik — integrasi belum selesai:**
- Backend TravelProduct revision/review/publish, public product read, Catalog source, Pricing, Itinerary, dan Catalog Media route tersedia.
- Frontend ApiDestinationRepository dan ApiPackageRepository menyatakan route read/write belum diimplementasikan dan mengembalikan koleksi kosong; Destination/Package management view pada mode mock menyimpan perubahan di browser. Public catalog API mode belum tersambung ke backend TravelProduct sebagai sumber operasional.
- Catalog source management view memiliki integrasi API terbatas, tetapi belum menggantikan Product/Package/Pricing workspace end-to-end.

**Booking dan Payment — GAP KRITIS end-to-end:**
- BookingModule hanya mendaftarkan CheckoutContextController, CheckoutContextService, BookingPriceCalculator, dan BookingPriceSnapshotService. Route yang tersedia membuat checkout context/participant slots; belum ada public Booking creation/orchestration controller/service yang mengubah checkout menjadi Booking + participant + capacity allocation + snapshot + PaymentObligation secara atomik.
- Halaman publik /booking saat ini menampilkan ajakan menghubungi tim, sedangkan /booking/[reference] menggunakan OrderLookupDemo; keduanya belum merupakan checkout/Booking customer V1.
- PaymentModule hanya berisi PaymentObligationService dan tidak didaftarkan oleh AppModule. PaymentAttempt schema/persistence dan constraint sudah ada serta memiliki integration test; belum ditemukan Midtrans Snap adapter, webhook controller/signature validation, Get Status orchestration, PaymentAttempt lifecycle, maupun PaymentTransaction recognition runtime.
- Dokumen bisnis/API/acceptance menjelaskan alur Booking dan Midtrans lebih lengkap daripada runtime. CI hijau tidak boleh ditafsirkan sebagai bukti Booking/Payment end-to-end selesai.

**Scheduling minimum peserta — keputusan fleksibel sudah didokumentasikan, implementasi belum:**
- D2/D3 telah dikoreksi menjadi konfigurasi minimum per Departure oleh Owner/Admin; peserta progres dihitung dari Booking dengan DP 50% atau FULL 100% yang pembayarannya berhasil diverifikasi; sistem tidak memutuskan pembatalan/keberangkatan otomatis.
- Prisma Departure, CreateDepartureDto/UpdateDepartureDto, DepartureManagementService, dan UI Departure belum memiliki field minimum peserta/progress. Belum ada penghitungan agregat peserta yang telah membayar atau PostgreSQL acceptance untuk aturan ini.

**Finance — fondasi transaksi biaya/reconciliation ada, laporan V1 belum utuh:**
- Backend Expense read/create/void, FinanceAdjustment, FinanceReconciliation, dan import command tersedia dengan permission/audit pada use case terkait.
- Frontend Finance yang ditemukan hanya Expense management; belum ada UI laporan pemasukan/pengeluaran, rekonsiliasi, payment transaction, refund/payout, atau ekspor laporan. Payment ledger/runtime juga belum tersedia sehingga laporan keuangan berbasis fakta Booking/Payment belum dapat dianggap selesai.
- Tidak ditemukan Finance report/export controller/module sebagai workflow laporan V1.

**Dokumentasi dan ownership:**
- Dokumen tambahan docs/proposals/SiteConfigurationTechnicalSpecification.md berada di luar indeks D1–D10 dan memuat kontrak SiteConfiguration duplikat, termasuk baseline Owner-only. Perlu konsolidasi agar tidak menjadi sumber aturan paralel/stale; jangan membuat dokumen keputusan baru.
- Temuan audit di atas harus diselaraskan pada D1–D10 dan tracker setelah kontrak permission Admin ditetapkan. Tidak ada perubahan runtime/schema dalam pemeriksaan ini.


### 9.95 — Klarifikasi Owner: permission per Admin, Audit Log immutable, Finance read/export, Trip ON/OFF, dan kesiapan go-live

**Keputusan Owner (2026-12-22):** role manusia tetap OWNER/ADMIN; Owner mengatur permission granular per akun Admin; hak Admin dapat berbeda. Admin berizin dapat mengelola dan memublikasikan CMS/Catalog/Trip sesuai grant. Semua tindakan penting Owner/Admin diaudit dengan timestamp, identitas akun, tindakan, objek, hasil, alasan/keterangan, dan correlation context. Audit Log hanya dapat dibaca Owner/Admin berizin; AuditEvent immutable/append-only untuk semua pihak termasuk Owner. Finance report hanya view/export bagi Owner/Admin berizin, tidak dapat diedit/dihapus; koreksi dilakukan pada transaksi sumber melalui workflow domain resmi yang diaudit. Trip published memiliki status operasional ON/OFF terpisah dari publication revision; OFF menghentikan penawaran/Booking baru tanpa menghapus Trip atau histori. Website harus sudah lengkap dan siap publik pada go-live pertama; provisioning awal tidak boleh menimpa perubahan CMS setelah konfigurasi ada.

**Gap terverifikasi yang harus ditutup:** model RBAC masih role-wide dan belum memiliki assignment permission per User; belum ada Owner UI/API grant/revoke per Admin. Audit append-only trigger tersedia, tetapi Audit read API/UI/permission khusus belum ditemukan dan perlu PostgreSQL UPDATE/DELETE rejection test. Finance report/export API/UI belum tersedia. TravelProduct belum memiliki operational ON/OFF terpisah dari publication lifecycle. Release gate harus membuktikan starter content lengkap/published dan public browser smoke test. Belum ada perubahan runtime/schema pada commit dokumentasi ini. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.96 — Penegasan Owner: Trip revision lifecycle, availability OFF, clean public UI, dan starter content go-live (2026-12-22)

**Keputusan yang dikonsolidasikan ke D1–D10:**
- Trip baru dan Trip yang sudah ada menggunakan lifecycle tunggal: Create/Save Draft → Edit → Preview/Review → pilihan eksplisit Save Draft atau Publish oleh Owner/Admin berizin. Save tidak pernah otomatis Publish. Publish hanya untuk revision tersimpan yang sudah direview; perubahan setelah review membatalkan review revision sebelumnya.
- Setiap perubahan membuat TravelProductRevision baru; revision lama immutable. Partial update mempertahankan seluruh field/relasi yang tidak diubah. Trip OFF tetap bisa dibuka langsung ke editor, diedit, Preview/Review, dan Publish revision baru tanpa mengubah OFF.
- Availability ON/OFF terpisah dari publication state. OFF menghilangkan Trip dari katalog, filter, pencarian, rekomendasi, sitemap, detail termasuk URL langsung, serta memblokir checkout/Booking baru. Public UI tidak menampilkan badge/status ON/OFF atau metadata CMS. ON menampilkan published revision terbaru saja; draft tidak menjadi publik karena ON.
- OFF memerlukan alasan dan audit; workspace Trip Availability menampilkan status, alasan, aktor/waktu, dan tautan edit. Notifikasi internal ringan/kontekstual. OFF/ON tidak mengubah Booking/payment yang sudah ada atau memutuskan pembatalan keberangkatan.
- First go-live harus memiliki starter pages/konten awal yang lengkap, valid, disetujui, dan siap publik; provisioning awal hanya ketika belum ada konfigurasi dan retry tidak menimpa CMS edits.
- Penegasan RBAC/Audit/Finance dari §9.95 tetap berlaku: grant per Admin, default-deny, AuditEvent immutable dan read permission khusus, Finance report view/export only.

**Audit dokumen:** D1–D10 dan proposal SiteConfiguration diperbarui dengan kontrak di atas; ketentuan stale role-wide ADMIN dan Owner-only SiteConfiguration pada proposal ditandai superseded. Perubahan ini hanya dokumentasi; runtime/schema/UI belum diubah dan tidak diklaim selesai.

**Langkah remediasi berikutnya:** audit ulang Prisma/schema/migrations dan semua route/service/frontend/test terhadap kontrak baru; implementasi RBAC per User dan audit/finance safeguards; lalu Trip availability + revision lifecycle/UI, starter content readiness, serta PostgreSQL/browser E2E. PR #177 tetap OPEN/DRAFT; main tidak diubah.

### 9.97 — Remediasi awal RBAC per akun Admin

**Perubahan implementasi pada branch audit:**
- Prisma schema menambahkan model konseptual/persisten UserPermissionGrant dengan riwayat grant dan revoke, aktor Owner, alasan, timestamp, unique active grant, dan relasi ke User/Permission.
- Migration 20261222120000_per_user_permission_grants membuat tabel, trigger yang hanya mengizinkan revoke satu kali oleh Owner, permission catalog/manage khusus Owner, serta menghapus mapping role_permissions global dari ADMIN.
- AuthService menghitung permission Owner dari role OWNER dan permission Admin dari grant aktif per User. Admin tanpa grant memperoleh permission kosong (default-deny).
- IdentityLifecycleController/Service menambahkan permission catalog, pembacaan assignment per akun, grant, dan revoke. Grant/revoke dibatasi ke Owner, memerlukan CSRF, fresh step-up, idempotency, reason, dan AuditEvent atomik.
- Behavior test baru memeriksa Admin A dan Admin B menerima grant berbeda, pencabutan menyimpan histori, serta ADMIN tidak memiliki role-wide permission. Role permission behavior tests Catalog/CMS/Crew/Scheduling disesuaikan dengan model per-user. Schema catalog assertion memeriksa tabel/trigger baru.

**Batas verifikasi:** perubahan ini belum dinyatakan lulus sebelum CI exact-head. UI Owner untuk mengelola grant per akun belum dibuat; Audit Log read API/UI, Finance report view/export, Trip availability ON/OFF, CMS Trip workspace, dan browser E2E masih terbuka. Tidak ada perubahan pada main; PR #177 tetap OPEN/DRAFT.

### 9.98 — Koreksi CI setelah migrasi RBAC per akun

- CI run #51028344166 pada commit 7ed5ae1 berhasil memvalidasi Prisma dan menerapkan seluruh migration, tetapi berhenti pada schema catalog assertion lama yang masih mengharuskan ADMIN memiliki role-wide catalog.product.review.
- Assertion diperbarui agar memastikan OWNER mempertahankan review permission, ADMIN tidak menerima permission melalui role_permissions, dan tabel user_permission_grants tersedia.
- Workflow CI ditambah langkah eksplisit untuk menjalankan user_permission_grants_behavior.sql sehingga perbedaan grant Admin A/Admin B, revoke, dan retensi histori diuji di PostgreSQL 18.7.
- Hasil koreksi belum dianggap lulus sampai workflow pada exact commit berikutnya selesai.

### 9.99 — Sinkronisasi ulang kontrak RBAC lintas dokumen induk

- Pernyataan lama yang menyebut seluruh akun ADMIN menerima mapping permission seragam telah diperbaiki pada D1, D2, D5, D8, dan D10. D4 sekarang mendefinisikan user_permission_grants pada kamus data dan relasi FK; D3/D6/D7/D9 tetap memuat batas domain/arsitektur/frontend/runtime yang telah diselaraskan pada §9.96.
- D8 mengganti matriks Owner/Admin role-wide dengan Owner baseline dan Admin default-deny per akun; permission Audit/Finance dan domain operasional mengikuti grant individual.
- D10 mengganti role parity dan fixed role grants dengan acceptance per-user grant/revoke serta retensi histori.
- Status CI untuk commit f1c332cf1f8c6bebded9361d150869d3a14ff16c belum tersedia saat pencatatan ini; CI sebelumnya pada 7ed5ae1 gagal di assertion lama dan koreksinya sudah di-commit.
- Perubahan dokumentasi ini tidak mengubah keputusan lain; PR #177 tetap OPEN/DRAFT dan main tidak disentuh.

### 9.100 — Koreksi ambiguitas SQL pada behavior test RBAC

- CI run #51028813060 pada commit f1c332c melewati schema catalog assertion, migrasi, CMS/Media permission behavior, dan Catalog source permission behavior; gagal pada scheduling_departure_role_permissions_behavior.sql karena nama variabel PL/pgSQL permission_id ambigu dengan kolom permission_id.
- Test Crew dan Scheduling diperbaiki menggunakan nama variabel terpisah serta alias tabel eksplisit agar query tidak ambigu.
- Belum ada klaim CI lulus; exact-head run setelah koreksi diperlukan untuk memverifikasi seluruh behavior test termasuk grant/revoke Admin per akun.

### 9.101 — Audit Log read dan actor provenance

- AuditEvent tetap append-only/immutable; migration 20261222130000_audit_read_and_actor_snapshot menambah actor_display_name snapshot dan permission audit.read untuk baseline OWNER.
- AuditService menyimpan nama akun aktor saat event dibuat, serta menerima beforeData/afterData teredaksi untuk perubahan yang memerlukannya.
- AuditReadService/Controller menyediakan list dan detail GET dengan filter waktu, actor, action, target, outcome, paginasi, permission audit.read, dan Cache-Control private/no-store. Tidak ada route mutasi.
- Behavior test PostgreSQL secara langsung mencoba UPDATE dan DELETE AuditEvent dan memverifikasi baris tetap utuh; workflow CI menjalankan test tersebut.
- UI Audit Log belum dibuat; audit coverage before/after untuk setiap command penting masih perlu ditinjau per domain. CI exact-head untuk tranche ini belum tersedia.

### 9.102 — Perbaikan privilege snapshot nama aktor AuditEvent

- CI run #51030581414 pada commit e706ced gagal saat Finance reconciliation importer menulis AuditEvent: query snapshot actor display name di AuditService membutuhkan SELECT langsung ke tabel users, yang memang tidak diberikan kepada workload importer.
- Hak database importer tidak dilonggarkan. Pengisian actor_display_name dipindahkan ke trigger BEFORE INSERT SECURITY DEFINER dengan search_path tetap dan akses fungsi PUBLIC dicabut; trigger hanya membaca display_name untuk actor_user_id pada event yang sedang ditulis.
- AuditReadService tidak lagi JOIN ke users; nama aktor berasal dari snapshot immutable atau actor_reference untuk system actor.
- PostgreSQL behavior test diperluas untuk membuktikan snapshot nama akun dan penolakan UPDATE/DELETE. Exact-head CI berikutnya harus membuktikan Finance importer tetap bekerja dan seluruh test Audit lolos.

### 9.105 — Owner Admin Access workspace

- Backend GET /admin/users menampilkan daftar akun ADMIN, status, email/display name, createdAt, dan jumlah active permission grants; otorisasi identity.permission.read.
- Frontend Admin Access workspace menampilkan daftar akun, pencarian permission, status grant per akun, dan form grant/revoke dengan reason wajib serta MFA step-up.
- Grant/revoke memakai CSRF otomatis dari API client dan Idempotency-Key acak; backend tetap memvalidasi Owner, target ADMIN, permission catalog, dan audit atomik.
- Navigasi dashboard menampilkan Hak akses Admin hanya untuk effective permission identity.permission.manage.
- Build/typecheck/browser E2E untuk perubahan ini menunggu exact-head CI.

### 9.111 — Trip Management dan Availability UI baseline

- Frontend menambahkan Trip Management workspace: create Draft, edit editorial content, Preview, Review, Publish, serta direct Edit dari Trip Availability workspace.
- Frontend menambahkan Trip Availability workspace dengan filter ON/OFF, publication state, alasan, aktor/waktu, Edit shortcut, dan konfirmasi ON/OFF dengan MFA step-up, reason, serta Idempotency-Key.
- OFF state tetap CMS-only; editor menampilkan internal warning dan tidak otomatis mengaktifkan Trip setelah Publish.
- Batas cakupan tranche ini: editor baru mengelola slug, participation type, title, short/long description, dan SEO. Relasi destination/category, package/tier pricing, Meeting Point, Add-on, itinerary, media, Departure, dan starter content belum terhubung end-to-end di UI; jangan klaim CMS Trip V1 selesai.
- Exact-head CI dan browser E2E untuk workspace ini masih harus dijalankan.

### 9.113 — Koreksi mock optimistic concurrency untuk partial revision merge

- CI #51037166352 membuktikan migration/schema, PostgreSQL Trip Availability behavior, API build, web build, dan typecheck berhasil.
- Satu unit test TravelProductAdminService gagal karena mock urutan query belum menyediakan content_snapshot untuk base revision setelah service menambahkan pembacaan revision base sebelum MAX(revision_number).
- Test diperbarui untuk memodelkan query base revision baru dan assertion urutan query. Tidak ada perubahan kontrak/runtime selain koreksi fixture test.
- Exact-head CI ulang diperlukan.


### 9.115 — Koreksi lint pada guard availability checkout

- CI #4338 pada commit `0d4c301af46123d0592d027cfbd6066a523d9bea` berhasil melewati migrasi/schema catalog dan seluruh PostgreSQL behavior assertions, lalu gagal pada lint API karena satu literal string SQL di `DeparturePublicService.hasEligibleParticipantCount` kehilangan penutup kutip.
- Kesalahan sintaks diperbaiki tanpa mengubah logika guard availability. Exact-head CI ulang diperlukan sebelum tranche dinyatakan lulus.


### 9.116 — Koreksi fixture PostgreSQL untuk uji Trip OFF

- CI #4339 pada exact commit `25b84d8370276ae4284df69fd7c5ba3eb975af2b` melewati lint, API/database build, web build, schema/migration, seluruh behavior assertions, Finance reconciliation importer, backup runtime, dan typecheck.
- Satu PostgreSQL integration test gagal karena fixture membuat TravelProduct berstatus DRAFT tanpa current draft revision; perubahan availability memicu deferred integrity trigger `DRAFT content owner must reference its current draft revision at transaction commit`.
- Fixture kini mengubah availability melalui transaksi khusus dengan trigger replication role dinonaktifkan, sehingga pengujian mengisolasi guard checkout terhadap status ON/OFF dan tidak menguji ulang invariant draft yang bukan target test ini. Constraint/check tetap aktif.
- Exact-head CI ulang wajib dilakukan. Belum ada klaim tranche lulus.


### 9.117 — Verifikasi CI pengamanan Trip OFF pada checkout

- CI #4340 (run ID `51041539315`) SUCCESS pada exact commit `8abb2d572635fa2390cc742014ecc1e26a3b53e6`.
- Seluruh 52 langkah berhasil: PostgreSQL 18.7, schema/migrations dan catalog assertions, behavior assertions seluruh domain, Trip ON/OFF behavior, lint, API/database build, web build, Finance reconciliation importer, backup runtime, typecheck, dan seluruh Rush tests.
- Checkout context baru ditolak ketika Trip OFF; context ACTIVE diperiksa ulang sebelum finalisasi. Ini belum menyelesaikan Booking/Payment V1 end-to-end.
- PR #177 tetap OPEN/DRAFT; `main` tidak disentuh.

### 9.118 — Audit lanjutan CMS website dan kelengkapan Trip workspace

**CMS website — GAP GO-LIVE terverifikasi:**
- `CmsStarterProvisioningService` hanya membuat halaman FAQ, Refund, Terms, dan Privacy; HOME, ABOUT, dan CONTACT belum diprovisikan sebagai CMS Pages.
- Starter Page revisions dan SiteConfiguration dibuat DRAFT. Ada placeholder publik potensial `[Tanggal publikasi]`, `[Nomor resmi]`, dan `[Email resmi]`; provisioning belum membuktikan starter content siap tayang.
- Halaman homepage/about/contact masih memiliki copy dan struktur statis di frontend. `HomepageContentEditor` API mode hanya membaca published HOME hero; `saveHomepageHero` sengaja melempar `BackendContractUnavailableError`.
- `CmsContentEditor` saat ini hanya mengedit FAQ dan POLICY; tidak mengedit HOME/ABOUT/CONTACT. Gallery publik masih hardcoded dari `visualAssets`, sementara CMS Gallery API tersedia tetapi belum ada workspace editor.
- Navigation API tersedia, tetapi belum ada UI CMS yang terhubung untuk mengelola menu Header/Footer. Media Library UI dan seluruh brand/footer media workflow juga belum end-to-end.
- Go-live acceptance harus memastikan semua halaman wajib dan SiteConfiguration sudah lengkap, valid, tanpa placeholder, published, dan dapat dibaca publik; provisioning ulang tidak boleh menimpa Owner changes.

**Trip workspace — GAP EDITORIAL/RELATIONAL terverifikasi:**
- `TripManagementView` hanya mengedit slug, participation type, title, short/long description, dan SEO. Workflow Draft/Preview/Review/Publish sudah terhubung.
- Backend TravelProduct API sudah menyediakan pengelolaan destination/category/facilities/requirements/safety/media. Catalog Pricing API menyediakan Package/Tier, MeetingPoint, Add-on, inclusion/exclusion, dan eligibility; Catalog Itinerary serta Scheduling Departure API juga tersedia.
- UI belum menghubungkan relasi-relasi tersebut ke Trip workspace. `ApiDestinationRepository` dan `ApiPackageRepository` masih mengembalikan koleksi kosong dan tidak menyediakan write integration; Destination/Package management view masih bergantung pada mock repository.
- Artinya, lifecycle publikasi Trip sudah ada, tetapi pembuatan/edit Trip secara lengkap dari konten hingga paket, harga, itinerary, media, meeting point, add-on, dan Departure belum terbukti end-to-end.

**Urutan remediation:** perluas Trip editor dan integrasi API per domain; hubungkan public catalog ke TravelProduct published snapshot; lengkapi HOME/ABOUT/CONTACT CMS, Navigation, Gallery, Media Library, dan starter website release gate. Finance report view/export tetap menunggu sumber income/payment ledger yang lengkap agar angka laporan berasal dari transaksi kanonis, bukan estimasi. Tidak ada perubahan runtime pada audit ini.


### 9.119 — CMS starter website siap tampil pada provisioning pertama

- Menutup gap go-live: provisioning awal kini menyiapkan tujuh halaman HOME, ABOUT, CONTACT, FAQ, REFUND, TERMS, dan PRIVACY; bukan hanya empat halaman FAQ/kebijakan.
- Header navigation yang sejak awal menunjuk `home`, `about`, dan `contact` kini memiliki halaman nyata.
- Starter pages dan SiteConfiguration pertama diterbitkan sebagai baseline publik dalam transaksi provisioning yang sama. Ini hanya bootstrap pertama saat belum ada PRIMARY; mekanisme idempotensi tetap no-op jika konfigurasi sudah ada dan tidak menimpa perubahan Owner.
- Setelah bootstrap, pengeditan tetap mengikuti Draft → Preview/Review → Publish; menyimpan revisi tidak otomatis mengubah versi publik.
- Konten awal HOME/ABOUT/CONTACT berupa copy editorial dasar yang dapat diedit. Placeholder tanggal, nomor WhatsApp, dan email resmi dihapus; kanal kontak diarahkan ke kanal sosial yang telah disediakan pada SiteConfiguration. Tidak ada klaim pengalaman/sertifikasi/rekam jejak yang belum terverifikasi.
- Test provisioning diperbarui untuk memverifikasi tujuh slug. CI exact-head wajib memvalidasi deferred publication integrity triggers.


### 9.120 — CI starter website first-go-live

- CI #4343 (run ID `51045306618`) SUCCESS pada exact commit `dd8eb4145b062ffe0afa49ef638eac265c36b166`; 55/55 langkah selesai, tanpa failure.
- Lint, API/database build, web build, typecheck, seluruh Rush tests, PostgreSQL 18.7, schema/migration catalog, serta behavior assertions termasuk AuditEvent append-only, per-user Admin permission, dan Trip ON/OFF lulus.
- Starter provisioning baseline tujuh halaman dan SiteConfiguration published berhasil melewati lint/typecheck/build/unit tests. CI ini belum membuktikan browser public smoke test terhadap halaman CMS.
- **Batas klaim:** frontend HOME masih merender beberapa section editorial statis; ABOUT dan CONTACT juga masih berupa halaman statis. CMS HOME/ABOUT/CONTACT belum menjadi sumber render penuh pada public website. Starter Pages kini tersedia dan published di API, tetapi pekerjaan integrasi frontend public renderer/editor tetap GAP terbuka.
- Berikutnya: hubungkan renderer publik HOME/ABOUT/CONTACT ke published CMS Page snapshot dan buat editor yang mengelola konten sesuai template; lanjutkan Navigation/Gallery/Media Library UI. Tambahkan browser E2E untuk membuktikan public pages, menu, Footer, dan preview/publish.


## 9.121 — Integrasi renderer publik halaman CMS ABOUT/CONTACT

- Baseline: PR #177 head `fd62b7620c1698136df030103d049b963100120d`; PR tetap OPEN/DRAFT dan `main` tidak diubah.
- API `GET /public/pages/:slug` menyediakan published revision snapshot tervalidasi. Hero HOME telah membaca konten CMS melalui repository website-content yang ada.
- Slice ini menambahkan pembaca typed untuk published page HOME/ABOUT/CONTACT. Halaman ABOUT mengambil hero dan story dari snapshot ABOUT; halaman CONTACT mengambil title dan intro dari snapshot CONTACT. Copy bundel tetap menjadi fallback ketika API tidak tersedia.
- Batas: prinsip editorial ABOUT selain hero/story masih statis; form CONTACT masih memakai alur kanal komunikasi yang sudah ada; media slot CMS belum dirender; editor HOME/ABOUT/CONTACT belum tersedia; HOME selain hero masih statis. Belum merupakan CMS publik yang sepenuhnya dinamis.
- Validasi: perubahan sumber disiapkan pada branch remediation; exact-head CI dan browser E2E belum diverifikasi saat pencatatan.


## 9.122 — CMS editor untuk HOME/ABOUT/CONTACT

- Menambahkan workspace editorial CMS untuk halaman HOME, ABOUT, dan CONTACT yang membaca daftar serta revisi dari API admin.
- Form mengikuti template backend: HOME mengedit hero; ABOUT mengedit hero dan story; CONTACT mengedit title dan intro. Snapshot mempertahankan mediaSlots, SEO, serta konten template lain yang tidak diedit.
- Alur UI mengikuti Draft → Preview → Publish: simpan membuat revisi draft, preview memanggil endpoint validasi backend, tombol publish baru aktif untuk revision ID yang sama setelah preview berhasil dan membutuhkan MFA step-up. Mengubah field membatalkan status preview lokal.
- Dashboard `/dashboard/content` kini menggunakan editor CMS API, bukan editor penyimpanan browser mock.
- Batas: pengelolaan media slot, highlights HOME/ABOUT, preview visual browser, dan E2E belum termasuk slice ini. Tidak mengklaim seluruh CMS website selesai.
- Validasi: menunggu CI exact-head.


### 9.123 — CMS Media Library: upload dan daftar aset

- Menambahkan workspace /dashboard/media yang terhubung ke GET /admin/cms/media dengan filter scan status/visibility dan paginasi.
- Upload JPEG/PNG maksimal 10 MiB menghitung SHA-256 di browser, meminta upload intent ber-idempotency, mengirim byte langsung ke short-lived storage capability, lalu memanggil endpoint complete. Browser tidak mengirim capability ke API umum atau menyimpan file di localStorage.
- Workspace menampilkan metadata/status hasil backend; upload tetap PRIVATE dan status pemindaian ditampilkan apa adanya. Tidak ada klaim media sudah dapat dipakai publik.
- Navigasi hanya ditampilkan kepada akun yang memiliki permission cms.media.read; endpoint upload tetap memeriksa cms.media.upload di backend. Persetujuan public delivery tetap melalui asosiasi revision + CLEAN variants + permission/MFA backend, dan belum disediakan di UI tranche ini.
- Batas: preview privat, asosiasi mediaSlots ke revisi HOME/ABOUT/CONTACT, approval UI, rescan UI, serta browser E2E belum termasuk.
- Validasi: menunggu CI exact-head.


### 9.124 — Persetujuan public delivery dari Media Library

- Media Library menyediakan tindakan persetujuan untuk aset CMS berstatus CLEAN dan PRIVATE.
- Alur meminta alasan (minimal 10 karakter) dan MFA step-up, lalu memanggil endpoint make-public dengan expectedUpdatedAt dan Idempotency-Key.
- Backend tetap memvalidasi asosiasi ke konten CMS, safe variants, status deletion, versi aset, permission, MFA, dan audit. UI tidak mengasumsikan persetujuan berhasil sebelum respons backend diterima.
- Batas: asosiasi mediaSlots pada editor halaman dan preview visual masih belum tersedia; approval hanya dapat berhasil setelah aset terhubung ke owner CMS.
- Validasi: menunggu CI exact-head.


### 9.125 — Asosiasi media CMS pada revisi HOME/ABOUT/CONTACT

- Editor halaman CMS kini membaca hingga 100 aset CMS berstatus CLEAN dan menyediakan pemilihan media untuk slot `heroImage` (HERO), `sectionImage` (SECTION_IMAGE), dan `ogImage` (OG_IMAGE) sesuai halaman.
- Penyimpanan draft mengirim `mediaSlots` serta `mediaAssociations` ke endpoint revisi; asosiasi `GALLERY_IMAGE` dan role lain yang tidak dikelola UI dipertahankan dari revisi sumber. Pemilihan mencegah satu aset dipakai pada lebih dari satu role dalam revisi.
- Aset CLEAN yang masih PRIVATE dapat dihubungkan ke draft. Publikasi tetap ditolak backend sampai seluruh media yang terasosiasi memenuhi public-delivery approval dan safe-variant gate; tidak ada bypass di frontend.
- Tombol preview diperjelas menjadi validasi draft karena endpoint `/preview` hanya memvalidasi revisi dan tidak menghasilkan visual/browser preview. Perubahan konten maupun media membatalkan status validasi lokal.
- Batas: daftar pemilih saat ini menampilkan maksimal 100 aset CLEAN terbaru; tidak ada preview gambar privat, multi-item Gallery editor, atau browser E2E. Renderer publik HOME/ABOUT/CONTACT belum sepenuhnya mengonsumsi seluruh slot media.
- Validasi: implementasi menunggu lint, build, typecheck, seluruh Rush tests, dan CI PostgreSQL 18.7 pada exact commit; belum dinyatakan lulus.


### 9.126 — Renderer media publik HOME/ABOUT/CONTACT

- Kontrak frontend `PublicCmsContentPage` kini memuat proyeksi `media` dari endpoint publik CMS: URL delivery, usage role, alt text, caption, dan urutan.
- Helper memilih media berdasarkan role tetap. Renderer HOME memakai media HERO untuk latar hero dan konten hero CMS untuk copy; ABOUT memakai HERO serta SECTION_IMAGE; CONTACT memakai SECTION_IMAGE. Gambar CMS memakai URL publik hasil resolusi backend dan `next/image` mode unoptimized agar tidak memerlukan allowlist host dinamis.
- Fallback visual bawaan tetap digunakan jika halaman belum dipublikasikan, media tidak tersedia/dicabut, atau API gagal. Frontend tidak menyusun URL media dan tidak meminta aset PRIVATE; backend hanya mengembalikan media dari revisi terpublikasi yang lolos CLEAN/PUBLIC/safe variants/delivery checks.
- Batas: `ogImage` belum diterapkan ke metadata dinamis; gallery multi-item belum dirender; HOME highlights/story dan ABOUT/CONTACT seluruh field masih belum sepenuhnya dikelola CMS; preview visual draft belum tersedia. Preview draft yang aman memerlukan mekanisme preview terotorisasi khusus, bukan endpoint publik.
- Validasi: menunggu CI exact-head termasuk web lint/build/typecheck dan seluruh backend tests.
