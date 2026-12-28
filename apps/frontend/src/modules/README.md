# Modul frontend

Source frontend dikelompokkan berdasarkan domain agar mudah dicari dan diaudit.

- `app/` — route dan layout Next.js.
- `components/` — komponen UI yang dipakai lintas halaman.
- `modules/` — fitur berdasarkan domain: identity, destinations, packages, team, website-content, travel, dan dashboard.
- `lib/` — konfigurasi, API client, dan utilitas bersama.

Nama file dijaga singkat dan spesifik dalam folder domain, misalnya `model.ts`, `repo.ts`, `api.ts`, `mock.ts`, `provider.ts`, dan `editor.tsx`. Jangan membuat folder atau layanan baru jika belum dibutuhkan V1.
