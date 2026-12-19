# Web

Frontend Next.js untuk website publik NUN ADVENTURE dan Admin Dashboard. Package Rush: `@zirocraft/travel-web`.

## Struktur

- `src/app`: route dan komposisi halaman Next.js.
- `src/features`: modul fitur per domain.
- `src/components`: komponen visual bersama.
- `src/lib`: API client, session/CSRF memory, dan utilitas.
- `public`: logo dan aset visual publik.

## Aturan

- UI/UX dan identitas visual NUN ADVENTURE dipertahankan.
- Data dan aturan bisnis berasal dari backend; frontend tidak menghitung harga, kapasitas, pembayaran, atau permission.
- Session menggunakan cookie HttpOnly backend. CSRF token hanya disimpan di memory; jangan simpan session, PII, atau token di browser storage.
- Di dalam folder domain, gunakan nama file pendek dan jelas seperti `model.ts`, `repo.ts`, `api.ts`, `mock.ts`, dan `provider.ts`.
- Mode mock hanya untuk pratinjau lokal. Deployment memakai `NEXT_PUBLIC_DATA_MODE=api`.
