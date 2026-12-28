# Modul frontend

Source frontend dikelompokkan berdasarkan domain agar mudah dicari dan diaudit.

- `audit/` — tampilan riwayat audit.
- `booking/` — booking, peserta, pembayaran, pembatalan, dan refund.
- `catalog/` — pengelolaan katalog, pricing, add-on, meeting point, dan ketersediaan trip.
- `dashboard/` — ringkasan dan data preview dashboard.
- `destinations/` — katalog dan pengelolaan destinasi publik.
- `finance/` — overview, expense, dan laporan Finance.
- `identity/` — autentikasi, undangan, reset password, dan akses Admin.
- `operations/` — CrewRoster, Departure Manifest, dan Permit; subfolder dipakai untuk area operasional yang memiliki beberapa file terkait.
- `packages/` — katalog paket, detail, dan pengelolaan paket.
- `scheduling/` — pengelolaan Departure.
- `system-backup/` — tampilan backup dan restore.
- `team/` — direktori dan pengelolaan profil tim.
- `travel/` — konten kontak, kebijakan, dan taxonomy perjalanan.
- `website-content/` — halaman, navigasi, galeri, media, dan konten website.
- `whatsapp/` — pengaturan otomatisasi WhatsApp.

Folder lain hanya ditambahkan saat ada tanggung jawab domain yang nyata. Jangan membuat folder per satu file atau memecah komponen yang masih memiliki lifecycle dan alasan perubahan yang sama.

Nama file di dalam folder domain harus singkat dan spesifik. Hindari mengulang nama domain pada setiap file jika konteks folder sudah jelas; gunakan nama yang lebih lengkap hanya bila diperlukan untuk membedakan tanggung jawab atau menghindari ambiguitas. Test tetap berada di `apps/frontend/testing/`, bukan di dalam `src/modules/`.
