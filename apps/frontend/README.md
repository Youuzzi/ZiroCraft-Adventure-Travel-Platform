# Frontend

Frontend Next.js untuk website publik NUN ADVENTURE dan Admin Dashboard. Package Rush: `@zirocraft/travel-frontend`.

## Struktur

- `src/app`: route dan komposisi halaman Next.js.
- `src/modules`: modul fitur per domain.
- `src/components`: komponen visual bersama.
- `src/lib`: API client, session/CSRF memory, dan utilitas.
- `testing`: test frontend di luar source produksi.
- `public`: logo dan aset visual publik.

## Aturan

- UI/UX dan identitas visual NUN ADVENTURE dipertahankan.
- Data dan aturan bisnis berasal dari backend; frontend tidak menghitung harga, kapasitas, pembayaran, atau permission.
- Session menggunakan cookie HttpOnly backend. CSRF token hanya disimpan di memory; jangan simpan session, PII, atau token di browser storage.
- Di dalam folder domain, gunakan nama file pendek dan jelas seperti `model.ts`, `repo.ts`, `api.ts`, `mock.ts`, dan `provider.ts`.
- Mode mock hanya untuk pratinjau lokal. Deployment memakai `NEXT_PUBLIC_DATA_MODE=api`.

## Batas V1

- Website publik berfokus pada Open Trip, Private Trip, Camping, One Day Trip, destinasi, tim, informasi kontak, FAQ, dan kebijakan.
- Dashboard mengikuti domain operasional yang sudah ditetapkan backend.
- Booking dan pembayaran tidak boleh disimulasikan sebagai transaksi nyata. UI mengikuti kontrak API backend yang berlaku; status fitur yang belum lengkap dicatat pada `docs/implementation/ImplementationProgress.md`.
- Merchandise, rental, partnership, layanan transportasi terpisah, dan blog bukan bagian dari V1.
- Galeri hanya berisi inspirasi visual; foto perjalanan bukan penawaran layanan tambahan.
