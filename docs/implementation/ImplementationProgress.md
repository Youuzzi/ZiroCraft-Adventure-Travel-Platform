### 9.127 — Koreksi kontrak props foto untuk sumber media CMS

- CI #4350 (run ID `51053563113`) pada exact commit `c7244ae67521e221ecba2808b8f33446a35b58f7` berhasil menjalankan migrasi, seluruh PostgreSQL 18.7 schema/behavior assertions, lint, serta build API/database; gagal hanya pada pemeriksaan tipe saat build web.
- Penyebab terukur: varian props CMS pada ABOUT hanya menyediakan `src`, `alt`, dan `caption`, sedangkan `EditorialPhotoProps` masih mewajibkan metadata atribusi foto bawaan (`photographer`, `photoHref`, `source`, `sourceHref`). Komponen tidak menggunakan metadata tersebut untuk render.
- Metadata atribusi yang tidak digunakan pada komponen dijadikan opsional. Ini mempertahankan pemanggil lama yang memasok atribusi dan memungkinkan media CMS memakai metadata caption/alt dari backend tanpa mengarang atribusi.
- Exact-head CI setelah koreksi tetap wajib; belum ada klaim build/typecheck/test lulus.
