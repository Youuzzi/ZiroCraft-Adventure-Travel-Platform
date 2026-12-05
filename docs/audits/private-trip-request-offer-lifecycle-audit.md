# Audit Siklus Hidup Private Trip Request dan Offer

## Cakupan

Audit alur Private Trip Request → revisi Offer → penerimaan customer → konversi Departure/Booking/Payment/Capacity. Audit ini tidak menetapkan kebijakan pembatalan atau refund customer.

## Temuan

1. Request menyimpan jumlah peserta yang diminta customer, tetapi Offer belum menyimpan snapshot jumlah peserta yang disepakati, padahal kontrak transaksi menyatakan penawaran Admin mencakup jumlah tersebut.
2. Booking merujuk produk dan currency Offer, tetapi belum memastikan jumlah peserta dan grand total Booking sama dengan Offer yang diterima.
3. Baris Offer line memvalidasi nominal nonnegatif, tetapi belum memvalidasi aritmetika lokal antara quantity, unit amount, dan line total.
4. Proses acceptance melakukan serialisasi pada row Offer, tetapi belum secara eksplisit mengunci parent Request terlebih dahulu, padahal hanya satu revisi per Request yang boleh diterima.
5. Konsistensi Meeting Point Offer/Booking sudah dicakup composite contract private_trip_offer_id + meeting_point_id; audit ini memperluas kontrak konversi immutable yang sama ke jumlah peserta dan total.

## Desain yang ditetapkan

- Tambahkan `participant_count` pada `private_trip_offers` sebagai snapshot jumlah peserta yang disepakati. Field ini terpisah dari `private_trip_requests.participant_count`, yang mencatat permintaan awal.
- Tambahkan unique key target `(id, participant_count)` dan `(id, travel_product_id, currency, grand_total)` pada Offer.
- Konversi Booking wajib mencocokkan produk, currency, grand total, jumlah peserta, dan Meeting Point dengan Offer yang diterima melalui composite FK.
- Satu Private Trip Offer hanya dapat menghasilkan maksimal satu Booking. Satu Request hanya dapat memiliki satu revisi Offer yang diterima.
- CHECK pada baris Offer line: `line_total = ROUND(quantity * unit_amount, 2)`. Subtotal Offer harus sama dengan jumlah seluruh line dalam transaksi yang sama; pemeriksaan aggregate ini ditegakkan oleh application transaction, bukan row CHECK.
- Urutan lock acceptance dimulai dari PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation; partial unique accepted-offer index tetap menjadi perlindungan konkurensi terakhir.
- Konversi Offer membuat/menetapkan Departure, Booking, payment obligation, dan GROUP capacity allocation dalam satu transaksi. Request saja tidak pernah memesan kapasitas atau membuat payment obligation.
- `accepted_at` hanya diisi ketika konversi Booking berhasil dalam transaksi yang sama. Jika konversi gagal, Offer tetap SENT dan tidak ada state Departure/Booking/Payment/Capacity parsial yang tersisa.
- Snapshot Offer SENT/ACCEPTED tetap immutable. Perubahan material membuat revisi baru. Offer yang diterima tidak diedit setelah konversi.

## Kontrak lifecycle

### PrivateTripRequest

- SUBMITTED → UNDER_REVIEW → OFFERED → CONVERTED.
- Request dapat dibatalkan/ditutup sebelum konversi sesuai alur Admin.
- Request bukan Booking dan tidak memesan kapasitas.
- `requested_end_date` boleh null; jika ada, nilainya tidak boleh mendahului `requested_start_date`.
- `participant_count` harus positif.

### PrivateTripOffer

- DRAFT → SENT → ACCEPTED, dengan status terminal/non-acceptance per revisi: DECLINED, EXPIRED, SUPERSEDED, atau WITHDRAWN.
- Hanya DRAFT yang dapat diedit. SENT adalah snapshot komersial/jadwal immutable yang ditujukan ke customer.
- SENT membutuhkan jadwal usulan valid, referensi+snapshot Meeting Point, dan snapshot itinerary.
- `valid_until` harus lebih besar dari waktu pembuatan; acceptance setelah kedaluwarsa ditolak.
- ACCEPTED membutuhkan `accepted_at`, dan `accepted_at` hanya diisi setelah konversi berhasil commit.
- Maksimal satu revisi ACCEPTED per Request.

### Konversi Booking

- OPEN_TRIP tetap menggunakan PricePackage publik dan Departure Meeting Point yang diizinkan.
- PRIVATE_TRIP menggunakan Offer yang diterima sebagai satu-satunya sumber harga, jumlah peserta, Meeting Point, itinerary, dan syarat.
- Nilai Booking harus sama dengan snapshot Offer yang diterima: product, currency, grand total, participant count, dan Meeting Point.
- Departure khusus Private Trip boleh tidak memiliki public PricePackage dan tidak membuat row pada mapping Open Trip `departure_meeting_points`.
- `capacity_unit = GROUP`; satu Booking menggunakan satu unit grup sementara participant count tetap menyimpan jumlah orang sebenarnya.

## Batas engineering

- Kategori Offer line tetap TRIP_SERVICE, TRANSPORT, dan LODGING. TRANSPORT adalah komponen perjalanan, bukan rental kendaraan; LODGING hanya komponen quotation Camping.
- Tidak ada merchandise, equipment rental, fleet, atau inventaris penginapan mandiri.
- Kanal/bukti penerimaan Offer dan detail aktor dapat ditingkatkan nanti tanpa mengubah invariant konversi; jangan mengarang model akun eksternal sekarang.
- Kebijakan pembatalan/refund customer tetap menjadi keputusan NUN yang terpisah.
