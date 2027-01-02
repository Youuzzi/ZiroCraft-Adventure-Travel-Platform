# Peta Dokumentasi ZiroCraft Adventure Travel Platform

Dokumentasi proyek memiliki **10 dokumen induk** sebagai sumber kebenaran dan satu tracker progres. Setiap informasi memiliki satu pemilik utama. Dokumen induk diselesaikan dan disahkan sebelum implementasi; setelah sign-off, dokumen induk stabil dan tidak diperbarui untuk mencatat progres rutin.

## 10 dokumen induk

1. [Persyaratan Produk](product/ProductRequirements.md) — visi, kebutuhan pengguna, ruang lingkup V1, batas produk, dan kriteria penerimaan.
2. [Aturan Bisnis](business/BusinessRules.md) — keputusan Owner, alur Open Trip/Private Trip, booking, pembayaran, refund, reschedule, dan operasional manual.
3. [Model Domain](domain/DomainModel.md) — entitas, aggregate, ownership, relasi, lifecycle, state, invariant, dan aturan transaksi.
4. [Database Schema](database/DatabaseSchema.md) — data dictionary, struktur fisik, field, relasi, constraint, index, trigger, migration, preflight, dan batas database.
5. [Kontrak API](api/APIContracts.md) — standar API, seluruh endpoint, DTO, permission, error, integrasi, dan perilaku request/response.
6. [Arsitektur Sistem](architecture/SystemArchitecture.md) — modular monolith, batas modul, dependency, use case, integrasi, deployment, dan keputusan teknologi.
7. [Spesifikasi Frontend](frontend/FrontendSpecification.md) — website publik, Admin, checkout, CMS, navigasi, desain UI, accessibility, SEO, dan integrasi API.
8. [Spesifikasi Keamanan](security/SecuritySpecification.md) — Identity, session, MFA, authorization, CSRF, perlindungan data, audit, dan keamanan media.
9. [Operasional Runtime](runtime/RuntimeOperations.md) — runtime Booking/CMS/Media, provisioning, backup/recovery, Finance importer, deployment, dan runbook.
10. [Pengujian dan Rilis](testing/TestingAndRelease.md) — strategi pengujian, skenario penerimaan, quality gate, readiness, risiko, dan release criteria.

## Satu-satunya tracker progres

- [Progress Implementasi](implementation/ImplementationProgress.md) — daftar modul, status, dependency, PR/commit/SHA, hasil CI dan pengujian, evidence, blocker, serta tanggal verifikasi.

## Dokumen pendukung non-kanonis

- [SiteConfiguration Technical Specification](proposals/SiteConfigurationTechnicalSpecification.md) — rekam teknis pendukung SiteConfiguration; bukan dokumen induk, bukan sumber status implementasi, dan harus tunduk pada D1–D10 serta tracker aktif.
- Struktur repository monorepo, pembagian backend/frontend, package bersama, tooling Rush, dan aturan lokasi testing ditetapkan pada [Arsitektur Sistem §8](architecture/SystemArchitecture.md#8-struktur-repository-dan-kode-target).

## Aturan sumber kebenaran

1. Setiap aturan, kontrak, atau keputusan memiliki satu dokumen induk sebagai pemilik informasi.
2. Sepuluh dokumen induk berisi requirement dan kontrak stabil, bukan catatan progres harian.
3. Setelah sign-off, perubahan dokumen induk hanya dilakukan untuk koreksi nyata atau keputusan/kontrak baru yang disetujui Owner.
4. Hanya `ImplementationProgress.md` yang diperbarui rutin untuk mengikuti progres implementasi.
5. Riwayat perubahan disimpan Git melalui commit dan riwayat file. Tidak perlu mempertahankan salinan historis atau dokumen progress tambahan.
6. Dokumen pendukung non-kanonis boleh dipertahankan bila memiliki nilai rekam teknis; dokumen tersebut tidak boleh menduplikasi atau mengalahkan kontrak D1–D10.

Nama file menggunakan PascalCase, singkat, deskriptif, dan mudah dipahami. Istilah teknis yang memang diperlukan tetap digunakan; kode kelompok pekerjaan atau kode skenario tidak digunakan sebagai struktur utama dokumentasi.
