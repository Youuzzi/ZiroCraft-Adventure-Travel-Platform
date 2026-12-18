# Audit Siklus Hidup Departure dan Trip Execution

> Otoritas saat ini: schema SG-001 dan baseline purpose isolation SG-008 telah tersedia pada `main`. Penambahan Media Runtime dan Team Directory pada PR #137 masih berada di branch PR dan belum digabung. Persiapan PRE_TRIP V1 ditangani melalui panduan peserta di CMS dan koordinasi offline oleh NUN; tidak diperlukan subsystem readiness. Manifest Departure diturunkan dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat, tanpa workflow kehadiran/check-in fisik. Roster kru Departure sederhana terpisah dari CrewAssignment yang terikat pada eksekusi; CrewAssignment adalah schema existing yang deferred dan tidak digunakan/dibuat/diekspose pada NUN V1. Aturan operasional saat ini dijelaskan pada [Model Operasional V1](../business/business-workflows.md).

## Cakupan

Audit kontrak Departure, penetapan Meeting Point, alokasi kapasitas, pembatalan oleh operator, Trip Execution, checklist operasional, penugasan kru, dan Departure History pada Logical Schema, Data Dictionary, serta DDL Design.

## Temuan dan penyelesaian

### 1. Kepemilikan Departure dan Meeting Point

- `departures.price_package_id` tetap nullable untuk Departure khusus Private Trip yang dibuat dari Private Trip Offer yang diterima.
- `departure_meeting_points` adalah pemetaan Open Trip publik antara Departure berbasis paket dan Meeting Point yang dapat dipilih. Tabel ini bukan sumber kebenaran Meeting Point untuk Private Trip.
- Karena itu, row `departure_meeting_points` wajib memiliki `price_package_id`; `itinerary_variant_id` boleh nullable saat Admin masih mengonfigurasi Departure, tetapi Booking Open Trip tidak boleh diterima sebelum itinerary variant yang sesuai dikonfigurasi.
- FK kepemilikan Departure adalah `(departure_id, travel_product_id) → departures(id, travel_product_id)`. Constraint ini tetap berlaku walaupun Departure khusus Private Trip tidak memiliki paket; tabel mapping itu sendiri tetap berbasis paket.
- Relasi package/product, kelayakan package/Meeting Point, package/currency, dan itinerary-variant/product/package tetap menjadi composite constraint yang terpisah.
- `bookings.meeting_point_id` selalu merujuk master Meeting Point. Pilihan Open Trip divalidasi terhadap `departure_meeting_points` di dalam transaksi Booking. Pilihan Private Trip divalidasi terhadap Offer yang diterima melalui kontrak `(private_trip_offer_id, meeting_point_id) → private_trip_offers(id, meeting_point_id)`. FK universal Booking→DepartureMeetingPoint tidak valid karena Private Trip tidak memakai mapping tersebut.

### 2. Kapasitas dan manifest

- `capacity_allocations.capacity_units` adalah jumlah unit kapasitas yang digunakan; `participant_count` adalah jumlah orang. Keduanya sengaja dipisahkan.
- Open Trip menggunakan `capacity_unit = PARTICIPANT`, sehingga unit kapasitas sama dengan jumlah peserta aktif.
- Private Trip menggunakan `capacity_unit = GROUP`, sehingga satu Booking mengalokasikan satu unit rombongan sambil tetap menyimpan jumlah peserta sebenarnya.
- Row allocation, counter Departure, dan transisi Booking diperbarui secara atomik. Counter adalah cache; row active allocation tetap menjadi sumber untuk rekonsiliasi.
- Satu active allocation diizinkan per Booking. Allocation yang dilepas tetap disimpan sebagai histori; reschedule melepas allocation lama dan membuat sequence allocation baru pada Departure tujuan.
- Live manifest hanya menggabungkan Booking CONFIRMED, allocation ACTIVE yang cocok dengan `Booking.departure_id`, dan BookingParticipant ACTIVE. Departure History yang difinalisasi menggunakan snapshot participant reference immutable, bukan query Booking live.

### 3. Pembatalan oleh operator dan reschedule

- Satu operator cancellation event dicatat per Departure, terpisah dari permintaan pembatalan customer.
- Setiap Booking terdampak menerima satu resolution per event, dengan key `(departure_cancellation_event_id, booking_id)`.
- `customer_choice` adalah `FULL_REFUND` atau `RESCHEDULE`. Full refund tidak memiliki target Departure; reschedule membutuhkan Departure tujuan yang berbeda dan snapshot jadwal tujuan.
- Snapshot reschedule mempertahankan tanggal, Meeting Point, dan itinerary tujuan pada saat pilihan diproses. Snapshot harga Booking asli tetap immutable; tidak dibuat kewajiban pembayaran tambahan karena reschedule operator yang disepakati tanpa biaya tambahan.
- Refund tetap terhubung ke transaksi pembayaran yang benar-benar diakui. Booking dengan DP dibayar dan balance belum dibayar hanya mengembalikan uang yang benar-benar diterima; tidak dibuat payout sintetis untuk balance yang belum dibayar.
- Kebijakan pembatalan/refund oleh peserta telah dikonfirmasi dan tercatat pada Register Keputusan Bisnis. Audit ini tidak mengulang perhitungan kebijakan tersebut; implementasi harus mengikuti persentase dan batas waktu yang sudah disepakati.

### 4. Trip Execution dan histori final

- `trip_executions` adalah record operasional yang unik per Departure. Record dibuat ketika Departure benar-benar dimulai; Departure yang dibatalkan sebelum mulai tidak memiliki TripExecution.
- Lifecycle TripExecution terpisah dari status Booking dan lifecycle Departure. TripExecution melacak progres pelaksanaan; bukan arsip immutable.
- Departure terminal dapat difinalisasi menjadi snapshot `departure_history_records` immutable melalui use case Admin terpisah, termasuk ketika Departure dibatalkan sebelum pelaksanaan. Execution close tidak membuat History otomatis. Karena itu, `trip_execution_id` pada history boleh null.
- Snapshot mencatat Departure/product/package/Meeting Point/itinerary/crew dan fakta operasional. Koreksi ditambahkan sebagai revisi baru; histori sebelumnya tidak ditimpa.
- ``departure_history_participants` menyimpan snapshot referensi peserta terdaftar dan Booking; tidak menyimpan kehadiran fisik, nama, NIK, atau dokumen identitas. FK peserta boleh menjadi null setelah penghapusan yang sah, sementara snapshot opaque reference tetap dipertahankan.

### 5. Checklist dan histori kru

- Checklist template V1 hanya memiliki scope ON_TRIP/POST_TRIP; PRE_TRIP tidak menjadi checklist operasional. Database scope CHECK menolak PRE_TRIP template.
- ChecklistRecord tetap terikat pada TripExecution dan menyimpan snapshot nama checklist, scope, label item, sort order, dan required flag agar perubahan template tidak mengubah makna historis.
- CrewProfile bukan akun login. SG-004 roster adalah record administratif Departure dengan role label bebas; konfirmasi/availability offline. Departure History menyimpan snapshot display name dan role label, tanpa private phone.
- CrewAssignment yang sudah ada pada schema `main` tetap merupakan model fakta aktual yang terikat TripExecution, terpisah dari Departure roster dan tanpa planned-to-actual source link; model ini tidak digunakan/dibuat/diekspose pada NUN V1 dan tidak memiliki lifecycle/API V1.

## Invariant lifecycle yang harus diimplementasikan

1. Rentang waktu Departure valid: end setelah start, booking open sebelum booking close, dan booking close tidak melewati waktu start.
2. Capacity total dan allocated nonnegatif; allocated tidak pernah melebihi total.
3. Setiap active allocation memiliki capacity units dan participant count positif; allocation released memiliki release timestamp.
4. `capacity_allocated = SUM(capacity_units WHERE allocation.status = ACTIVE)`; perubahan counter dan allocation harus commit bersama.
5. Booking Open Trip menggunakan paket dan Departure Meeting Point yang diizinkan; Booking Private Trip menggunakan Offer yang diterima dan Meeting Point yang sama dengan Offer.
6. Departure khusus Private Trip boleh tidak memiliki paket; jangan memaksanya melalui mapping Meeting Point Open Trip.
7. `RESCHEDULE` membutuhkan target Departure dan snapshot jadwal tujuan; `FULL_REFUND` tidak. Keduanya mempertahankan ketentuan tanpa biaya tambahan yang disepakati untuk pembatalan operator.
8. TripExecution unik per Departure dan completion timestamp tidak boleh mendahului start.
9. Departure History dan checklist snapshot bersifat append-only/immutable; PII peserta tidak disalin ke roster historis.

## Item bisnis tersisa (bukan blocker desain)

- Kebijakan pembatalan peserta sudah CONFIRMED: H-14+ refund 100%, H-13 sampai H-7 50%, di bawah H-7 termasuk H-0 0% dari nominal yang telah dibayar; reschedule satu kali minimal H-7, gratis, harga sama. Pembatalan oleh NUN terpisah: refund 100% dana diterima atau reschedule tanpa biaya tambahan. Konfirmasi kehadiran, pengingat, keterlambatan, dan koordinasi peserta adalah SOP NUN melalui komunikasi personal; Core hanya menyediakan manifest peserta terdaftar. Tidak ada attendance/check-in contract di Core V1.
- Label peran kru berupa teks bebas yang dapat diedit Admin; tidak ada katalog role tetap dan tidak ada keputusan NUN yang menghambat kontrak roster sederhana. Scope checklist hanya ON_TRIP/POST_TRIP.

## Audit konsistensi lanjutan — CapacityAllocation history, cancellation, dan execution — 10 Desember 2026

### Temuan kritis: composite FK menghalangi histori reschedule

DDL sebelumnya mendefinisikan `capacity_allocations(booking_id, departure_id) → bookings(id, departure_id)`. Namun reschedule wajib mengubah `bookings.departure_id` dan tetap menyimpan allocation sequence 1 RELEASED pada Departure asal. Composite FK tersebut akan membuat row historis tidak valid setelah Booking berpindah. Koreksi target schema: dua FK independen (`booking_id → bookings.id`, `departure_id → departures.id`); allocation ACTIVE wajib cocok dengan `Booking.departure_id` melalui transaksi dan reconciliation, sedangkan allocation RELEASED boleh menunjuk Departure historis. Partial UNIQUE satu allocation ACTIVE per Booking tetap berlaku.

### Kontrak transaksi yang diperjelas

- Reschedule mengunci Departure asal/tujuan berdasarkan UUID menaik, kemudian Booking dan allocation. Reserve counter tujuan secara conditional, release allocation/counter asal, update Booking departure, lalu insert allocation sequence 2 ACTIVE; seluruhnya satu transaksi. Failure di titik mana pun mengembalikan source allocation/counter dan Booking ke kondisi awal.
- `capacity_allocated` harus sama dengan SUM allocation ACTIVE. Pada commit, allocation ACTIVE harus menunjuk `Booking.departure_id`; participant_count adalah snapshot dan tidak otomatis turun saat CANCELLED/FORFEITED. Slot tidak dialihkan otomatis; capacity_units hanya disesuaikan melalui aksi Admin terotorisasi dan audit.
- Manifest hanya membaca Booking CONFIRMED + allocation ACTIVE yang cocok dengan Booking.departure_id + BookingParticipant ACTIVE. Reschedule menghapus peserta dari manifest asal dan memasukkannya pada tujuan.
- Operator cancellation mengubah Departure menjadi CANCELLED dan membuat resolution PENDING untuk setiap Booking yang memiliki allocation ACTIVE secara atomik. Resolution menunggu pilihan Booker; FULL_REFUND membatalkan Booking dan melepas allocation, RESCHEDULE memakai transaksi reschedule yang sama. Dana yang belum diterima tidak menghasilkan Refund/Payout sintetis.
- Departure History difinalisasi setelah Departure terminal; operator-cancelled Departure menunggu semua resolution terminal. History adalah snapshot referensi pendaftaran, bukan attendance. Koreksi revision append-only.
- TripExecution start hanya untuk Departure PUBLISHED. Complete/abort mengunci Departure → Booking → allocation → participant → TripExecution dan menutup Departure/Booking sesuai hasil execution secara atomik; History difinalisasi melalui use case Admin terpisah setelah terminal.
- Setiap perubahan status Booking oleh FULL_REFUND atau TripExecution complete juga menulis BookingStatusHistory atomik.
- Skenario acceptance SCH-RESCHEDULE-001..008, SCH-CANCEL-007..015, BKG-PRIVATE-OFFER-017..023, OPS-MANIFEST-015..016, OPS-HISTORY-011..016, OPS-EXEC-001..005, dan SCH-CAPACITY-015..017 tercatat pada dokumentasi traceability. Skenario tersebut bukan bukti executable test: pencarian source `origin/main` tidak menemukan ID ini atau test/controller TripExecution dan Departure History.
- Perubahan docs-only; tidak ada Prisma, migration SQL, runtime, database, atau Rush/tooling changes.

### Penegasan sumber snapshot History

Departure History bukan live manifest. Saat finalisasi, referensi peserta diambil dari BookingParticipant yang pernah terhubung ke allocation pada Departure tersebut, termasuk allocation RELEASED akibat reschedule atau operator cancellation. Snapshot tetap hanya opaque participant/Booking references; tidak menyalin NIK, nama peserta, dokumen, atau status kehadiran. Untuk operator cancellation, finalisasi menunggu event CLOSED dan semua resolution terminal.

### Batas operasional internal — abort setelah trip dimulai

Audit membedakan operator cancellation sebelum mulai (`Departure.CANCELLED`, dengan pilihan FULL_REFUND/RESCHEDULE yang telah dikonfirmasi) dari abort setelah TripExecution IN_PROGRESS (`Departure.ABORTED`). Penanganan peserta dan remedy komersial setelah trip dimulai lalu dihentikan merupakan SOP/internal NUN di luar workflow Core. Core V1 hanya mencatat TripExecution/Departure ABORTED dan Departure History; tidak ada workflow remedy, refund/reschedule/kompensasi otomatis, atau perubahan Booking, Payment, Refund, maupun CapacityAllocation.

### Verifikasi baseline Prisma dan migration `main`

Pemeriksaan terkini terhadap Prisma dan migration `main` menunjukkan `CapacityAllocation` memakai dua FK independen: `booking_id → Booking.id` dan `departure_id → Departure.id`. FK komposit historis `capacity_allocations_booking_departure_fkey` telah dihapus secara forward-only melalui M1C pada PR #128; mismatch tersebut tidak lagi menjadi blocker reschedule pada `main`.

Tidak diperlukan migration tambahan untuk menghapus FK komposit tersebut. Invariant yang tetap wajib ditegakkan runtime adalah allocation ACTIVE harus menunjuk `Booking.departure_id`, sedangkan allocation RELEASED boleh menunjuk Departure historis. Reschedule harus mempertahankan sequence 1 RELEASED dan membuat sequence 2 ACTIVE secara atomik, tanpa menghapus allocation historis.

### Klarifikasi pemisahan execution close dan History finalization

Kontrak API menyediakan endpoint Admin `POST /admin/operations/departures/{departureId}/history/finalize` dengan `expectedUpdatedAt`, reason, permission, dan step-up. Karena itu, TripExecution complete/abort hanya menutup TripExecution + Departure dan menulis AuditEvent/Outbox secara atomik; ia tidak membuat DepartureHistory otomatis. Admin memfinalisasi snapshot melalui transaksi terpisah setelah Departure terminal; operator-cancelled Departure wajib menunggu event CLOSED dan semua resolution terminal. Koreksi setelahnya membuat revision baru.

### Source-mode guard untuk reschedule

Reschedule normal yang diajukan Booker hanya berlaku dari Departure PUBLISHED dan harus memenuhi batas H-7 sebelum jadwal asal. Operator-cancellation resolution boleh memindahkan Booking dari Departure CANCELLED, tetapi hanya jika ada event/resolution PENDING yang sah; jalur khusus ini tidak melonggarkan batas H-7 untuk permintaan pelanggan. Kedua jalur berbagi one-time allocation sequence 1→2, target compatibility/capacity guard, dan transaksi atomic yang sama.

- Kontrak finalisasi History mengharuskan CrewProfile dan DepartureCrewRosterEntry dikunci dalam urutan stabil sebelum revision dibuat agar perubahan roster paralel tidak menghasilkan snapshot campuran. OPS-HISTORY-016 adalah acceptance scenario dokumenter; belum ditemukan executable test atau endpoint History pada source `origin/main`.

### Reschedule mempertahankan lifecycle peserta

Reschedule memindahkan Booking secara keseluruhan tetapi tidak mengubah status BookingParticipant. Peserta CANCELLED/FORFEITED tetap terminal dan tidak direaktivasi; capacity_units serta participant_count snapshot dibawa dari allocation sumber. Manifest Departure tujuan tetap hanya menampilkan peserta ACTIVE. SCH-RESCHEDULE-010 adalah acceptance scenario dokumenter; belum ditemukan executable test runtime reschedule di `origin/main`.

### Unique index pendukung composite FK

**Snapshot historis sebelum M1C / PR #128:** Prisma `main` saat itu mendeklarasikan `Booking @@unique([id, departure_id])`; initial migration membuat unique index `bookings_id_departure_id_key`, dan integrity migration memakainya sebagai target `capacity_allocations_booking_departure_fkey`. M1C melalui PR #128 telah menghapus FK komposit dan unique index pendukung serta deklarasi `@@unique([id, departure_id])` secara forward-only; dua FK independen Booking dan Departure tetap dipertahankan.

### Refund payout fan-in untuk operator cancellation

Satu DepartureCancellationResolution dapat memiliki beberapa Refund peserta/sumber pembayaran. Scheduling hanya menandai resolution COMPLETED setelah semua Refund yang terikat pada resolution tersebut PAID; event `refund.payout.succeeded.v1` dikonsumsi idempoten dan status keseluruhan diperiksa melalui Payment query port. Satu payout sukses tidak boleh menyelesaikan resolution ketika Refund lain masih PROCESSING/FAILED.


## Audit lanjutan — endpoint koreksi Departure History — 11 Desember 2026

- Kontrak menyatakan History immutable setelah finalisasi dan koreksi harus membuat revision baru, sementara API hanya menyediakan satu endpoint `POST /admin/operations/departures/{departureId}/history/finalize`. Endpoint yang sama kini ditegaskan membuat revision 1 saat finalisasi pertama dan revision N+1 saat koreksi; tidak ada update/delete revision lama.
- Koreksi memerlukan `expectedUpdatedAt` revision terkini, reason, Idempotency-Key, permission `operations.departure_history.finalize`, fresh step-up, dan AuditEvent. Data Traceability serta OPS-HISTORY-017 mendefinisikan skenario replay, stale revision, serta immutability snapshot peserta lama; skenario tersebut belum dibuktikan oleh executable test pada `origin/main`.
- Error code `HISTORY_ALREADY_FINALIZED` yang berpotensi menyiratkan koreksi ditolak diganti menjadi `HISTORY_REVISION_IMMUTABLE` untuk percobaan mutasi/penghapusan revision historis; koreksi dilakukan dengan membuat revision baru. Pada `origin/main`, persistence M2E dan controller/service CrewProfile/CrewRoster tersedia. Namun pencarian controller/source tidak menemukan runtime TripExecution atau Departure History; test service M2E yang ada tidak membuktikan endpoint History atau skenario OPS-HISTORY. Kontrak History dan Execution tetap TARGET dan membutuhkan implementasi serta test tersendiri.
