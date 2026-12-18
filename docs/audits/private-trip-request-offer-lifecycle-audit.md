# Audit Siklus Hidup Private Trip Request dan Offer

> Status: audit awal direkonsiliasi terhadap Prisma/SQL `main` dan keputusan Owner 9 Desember 2026. Constraint integritas Private Trip yang dijelaskan di bawah sudah tersedia pada schema `main`; runtime Booking/Payment/Capacity dan transaksi acceptance end-to-end belum diimplementasikan. Kebijakan pembatalan/refund mengikuti Register Keputusan Bisnis NUN ADVENTURE V1 dan tidak ditetapkan ulang oleh audit ini.

## Cakupan

Audit alur Private Trip Request → revisi Offer → pembacaan dan keputusan pelanggan → konversi Departure/Booking/Payment/Capacity. Audit membedakan fakta schema yang sudah ada, invariant aplikasi yang masih harus diterapkan, dan akses publik yang masih memerlukan migration/runtime.

## Temuan awal dan status rekonsiliasi

1. Snapshot jumlah peserta yang disepakati pada Offer sudah tersedia melalui `private_trip_offers.participant_count`, beserta unique key `(id, participant_count)`. **Status: schema tersedia di main.**
2. Kesesuaian Booking terhadap Offer sudah ditegakkan dengan composite FK untuk product/currency/grand total, participant count, dan Meeting Point. **Status: constraint tersedia di migration integritas main.**
3. Aritmetika setiap Offer line sudah ditegakkan melalui CHECK `line_total = round(quantity * unit_amount, 2)`. Pemeriksaan bahwa subtotal Offer sama dengan jumlah seluruh line tetap merupakan invariant transaksi aplikasi. **Status: CHECK per baris tersedia; agregasi subtotal tetap menjadi tanggung jawab runtime.**
4. Satu Request hanya dapat memiliki satu Offer berstatus ACCEPTED dan satu Offer hanya dapat menghasilkan satu Booking melalui partial unique index. Penguncian parent Request sebelum Offer saat acceptance tetap menjadi kewajiban transaction boundary aplikasi. **Status: constraint tersedia; runtime/locking belum diimplementasikan.**
5. Konsistensi Meeting Point Offer/Booking sudah ditegakkan melalui composite FK `(private_trip_offer_id, meeting_point_id)`; pasangan Meeting Point dan snapshot pada Offer juga diperiksa. **Status: schema tersedia di main.**

## Invariant schema dan transaksi

- `PrivateTripRequest.participant_count` menyimpan jumlah yang diminta; `PrivateTripOffer.participant_count` menyimpan jumlah yang disepakati. Keduanya tidak boleh dipertukarkan.
- Offer memiliki unique key untuk referensi product, currency, grand total, participant count, dan Meeting Point yang dipakai composite FK Booking.
- Booking Private Trip harus cocok dengan snapshot Offer yang diterima: product, currency, grand total, participant count, dan Meeting Point. Open Trip tetap menggunakan PricePackage publik.
- Offer line hanya menerima kategori `TRIP_SERVICE`, `TRANSPORT`, dan `LODGING`; quantity positif, unit amount dan line total nonnegatif, serta aritmetika line harus tepat.
- Partial unique index `private_trip_offers_one_accepted_per_request_uq` membatasi satu Offer ACCEPTED per Request. Partial unique index `bookings_one_booking_per_private_offer_uq` membatasi satu Booking per Offer.
- Urutan lock acceptance yang wajib diterapkan runtime adalah PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation. Unique index menjadi perlindungan konkurensi terakhir, bukan pengganti lock order.
- Konversi Offer membuat/menetapkan Departure, Booking, PaymentObligation, dan GROUP capacity allocation dalam satu transaksi. Request tidak menahan kapasitas dan tidak membuat PaymentObligation.
- `accepted_at` wajib ada tepat ketika status Offer ACCEPTED. Namun CHECK status/accepted_at tidak membuktikan bahwa Booking dan alokasi kapasitas berhasil dibuat; runtime harus mengisi ACCEPTED dan accepted_at hanya dalam transaksi konversi yang sama.
- Snapshot Offer SENT/ACCEPTED immutable. Perubahan material membuat revisi baru; Offer yang sudah diterima tidak diedit setelah konversi.
- Akses publik Request/Offer menggunakan `PublicPrivateTripRequestAccessGrant`: token acak minimal 256-bit, hash-only, cookie Secure/HttpOnly/SameSite=Lax, scope satu Request, maksimal 180 hari, dicabut saat Request ditutup atau dikonversi. `offerReference` hanya locator, bukan credential. Persistence grant telah tersedia pada schema/migration `main` melalui M2A; runtime cookie/public read dan E2E tetap harus diverifikasi. Tidak ada akun pelanggan, OTP, magic link, atau pemindahan grant otomatis lintas perangkat.

## Kontrak lifecycle

### PrivateTripRequest

- SUBMITTED → UNDER_REVIEW → OFFERED → CONVERTED.
- Request dapat ditutup/dibatalkan sebelum konversi melalui alur Admin.
- Request bukan Booking dan tidak memesan kapasitas.
- `requested_end_date` boleh null; jika ada, nilainya tidak boleh mendahului `requested_start_date`.
- `participant_count` harus positif.

### PrivateTripOffer

- DRAFT → SENT → ACCEPTED, dengan status terminal/non-acceptance per revisi: DECLINED, EXPIRED, SUPERSEDED, atau WITHDRAWN.
- Hanya DRAFT yang dapat diedit. SENT adalah snapshot komersial/jadwal immutable yang ditujukan kepada pelanggan.
- SENT membutuhkan jadwal usulan valid, referensi + snapshot Meeting Point, dan snapshot itinerary.
- `valid_until` harus lebih besar dari waktu pembuatan; acceptance setelah kedaluwarsa ditolak.
- ACCEPTED membutuhkan `accepted_at`; keduanya hanya ditetapkan setelah konversi Booking berhasil commit.
- Maksimal satu revisi ACCEPTED per Request.

### Konversi Booking

- OPEN_TRIP tetap menggunakan PricePackage publik dan Departure Meeting Point yang diizinkan.
- PRIVATE_TRIP menggunakan Offer yang diterima sebagai satu-satunya sumber harga, jumlah peserta, Meeting Point, itinerary, dan syarat.
- Nilai Booking harus sama dengan snapshot Offer yang diterima: product, currency, grand total, participant count, dan Meeting Point.
- Departure khusus Private Trip boleh tidak memiliki public PricePackage dan tidak membuat row pada mapping Open Trip `departure_meeting_points`.
- `capacity_unit = GROUP`; satu Booking menggunakan satu unit grup sementara participant_count tetap menyimpan jumlah orang sebenarnya.

## Batas engineering

- Kategori Offer line tetap TRIP_SERVICE, TRANSPORT, dan LODGING. TRANSPORT adalah komponen perjalanan, bukan rental kendaraan; LODGING hanya komponen quotation Camping.
- Tidak ada merchandise, equipment rental, fleet, atau inventaris penginapan mandiri.
- Kanal/bukti penerimaan Offer dan detail aktor dapat ditingkatkan nanti tanpa mengubah invariant konversi; jangan mengarang model akun eksternal sekarang.
- Kebijakan pembatalan/refund peserta telah dikonfirmasi pada Register Keputusan Bisnis: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait; reschedule maksimal satu kali, minimal H-7, gratis, harga sama, sesuai ketersediaan. Audit Private Trip ini tidak mengubah policy tersebut.
- Schema constraint yang sudah ada bukan bukti runtime siap. Endpoint Request/Offer, grant cookie, acceptance transaction, locking, idempotency, konversi Booking, dan kapasitas tetap harus diimplementasikan serta diuji sebelum modul dinyatakan siap.

## Audit lanjutan — Private Trip acceptance/expiry race — 10 Desember 2026

- Acceptance wajib memeriksa `valid_until` menggunakan database time di dalam transaksi; status Offer EXPIRED yang belum dipersist oleh worker tidak boleh memungkinkan acceptance kedaluwarsa.
- Acceptance dan expiry/close mengunci parent Request sebelum grant dan Offer. Request/Offer/Departure/Booking/participant/snapshot/PaymentObligation/GROUP allocation/Offer ACCEPTED + accepted_at/Request CONVERTED/grant revocation/AuditEvent/Outbox harus commit atomik.
- Dua revisi Offer pada Request yang sama diserialisasi melalui parent Request lock dan dilindungi partial UNIQUE satu ACCEPTED per Request; satu Offer juga hanya menghasilkan satu Booking.
- Allocation GROUP tetap satu unit per Booking, terpisah dari jumlah peserta; concurrent acceptance pada Departure GROUP berbagi kapasitas dengan conditional update/row lock.
- Skenario acceptance BKG-PRIVATE-OFFER-017..023 ditambahkan pada dokumentasi traceability; pencarian source `origin/main` tidak menemukan executable test atau runtime Request/Offer/acceptance. Tidak ada akun pelanggan, OTP, magic link, atau capacity hold sebelum acceptance.

### Konsistensi seluruh mutasi Offer

Lock parent Request bukan hanya untuk acceptance/expiry: create, revise, send, supersede, withdraw, decline, acceptance, expiry, serta close/cancel Request wajib memakai urutan Request → access grant (bila relevan) → Offer. Dengan begitu, Offer revision yang sedang diubah tidak dapat diterima secara paralel dari snapshot stale; partial UNIQUE satu ACCEPTED per Request tetap menjadi guard terakhir.


## Audit lanjutan — Request closure dan Offer withdrawal — 11 Desember 2026

- Cross-audit API ↔ lifecycle menemukan endpoint Admin `POST /admin/private-trip-offers/{offerId}/withdraw` mengizinkan penarikan Offer, tetapi state machine sebelumnya hanya mengizinkan DRAFT → WITHDRAWN dan tidak mengizinkan SENT → WITHDRAWN. Lifecycle kini mengizinkan penarikan Admin atas Offer SENT tanpa mengubah snapshot komersial; hanya status revision yang berubah.
- Request terminalisasi sebelumnya belum memiliki endpoint Admin. Kontrak kini menyediakan `POST /admin/private-trip-requests/{requestId}/close` dengan target CANCELLED/CLOSED yang dibatasi transisi state machine, reason, expectedUpdatedAt, Idempotency-Key, fresh step-up, parent Request lock, dan pencabutan grant aktif.
- Untuk mencegah Offer DRAFT/SENT tetap terlihat aktif setelah Request ditutup, closure atomik mengubah semua revision DRAFT/SENT milik Request menjadi WITHDRAWN, mencabut seluruh grant aktif, dan menulis AuditEvent/Outbox. Offer ACCEPTED tidak dapat ditutup melalui jalur ini karena Request CONVERTED bersifat terminal. Tidak ada Booking, Departure, PaymentObligation, atau CapacityAllocation yang dibuat/diubah oleh closure.
- BKG-016 dan skenario acceptance BKG-PRIVATE-REQUEST-007..010 serta BKG-PRIVATE-OFFER-024 mendefinisikan transisi, withdrawal-vs-acceptance race, rollback, dan replay. Ini koreksi kontrak/acceptance; persistence terkait tersedia pada `main`, tetapi runtime, executable test, dan test execution untuk workflow Request/Offer belum tersedia. Status audit/inventaris tidak dinaikkan.
