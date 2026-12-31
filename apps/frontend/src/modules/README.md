# Modul frontend

Source frontend dikelompokkan berdasarkan domain agar mudah dicari dan diaudit.

- `audit/` — tampilan riwayat audit.
- `booking/` — booking, peserta, pembayaran, pembatalan, dan refund.
- `catalog/` — pengelolaan katalog, pricing, add-on, meeting point, ketersediaan trip, dan taxonomy tipe/pengalaman Trip.
- `dashboard/` — ringkasan dan data preview dashboard.
- `destinations/` — katalog dan pengelolaan destinasi publik.
- `finance/` — overview, expense, dan laporan Finance.
- `identity/` — autentikasi, undangan, reset password, dan akses Admin.
- `operations/` — CrewRoster, Departure Manifest, dan Permit; subfolder dipakai untuk area operasional yang memiliki beberapa file terkait.
- `packages/` — katalog paket, detail, dan pengelolaan paket.
- `scheduling/` — pengelolaan Departure.
- `system-backup/` — tampilan backup dan restore.
- `team/` — direktori dan pengelolaan profil tim.
- `website-content/` — halaman publik, formulir kontak, kebijakan, navigasi, galeri, media, dan konten website.
- `whatsapp/` — pengaturan otomatisasi WhatsApp.

Folder dibuat berdasarkan tanggung jawab domain, bukan sekadar jumlah file. Folder yang saat ini hanya berisi satu file tetap dapat dipertahankan jika mewakili batas domain atau area operasional yang jelas dan tidak tepat digabung dengan domain lain. Sebaliknya, jangan membuat folder khusus hanya untuk membungkus satu file yang sebenarnya masih menjadi bagian alami dari domain tetangga. Jangan memecah komponen yang masih memiliki lifecycle dan alasan perubahan yang sama.

Nama file di dalam folder domain harus singkat dan spesifik. Hindari mengulang nama domain pada setiap file jika konteks folder sudah jelas; gunakan nama yang lebih lengkap hanya bila diperlukan untuk membedakan tanggung jawab atau menghindari ambiguitas. Test tetap berada di `apps/frontend/testing/`, bukan di dalam `src/modules/`.
