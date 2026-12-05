# Dokumentasi Produk dan Backend

Dokumentasi proyek dikelompokkan berdasarkan bidang tanggung jawab agar mudah ditemukan dan dipelihara.

## Direktori

| Direktori | Isi |
|---|---|
| [product](./product/) | Visi produk, kebutuhan, dan cakupan fitur |
| [business](./business/) | Alur bisnis dan aturan operasional |
| [domain](./domain/) | Pemodelan domain, kepemilikan data, relasi, skema PostgreSQL, transaksi, dan konsistensi |
| [api](./api/) | Kebutuhan API dan integrasi frontend |
| [reference-research](./reference-research/) | Analisis produk referensi |
| [website](./website/) | Arsitektur informasi dan URL website sebagai acuan integrasi |
| [architecture](./architecture/) | Evaluasi teknologi, arsitektur backend, isolasi deployment, dan strategi kualitas |
| [audits](./audits/) | Audit lifecycle, keamanan, CMS, Finance, Outbox, dan integritas schema |

## Prinsip dokumentasi

- Seluruh isi dokumentasi proyek menggunakan bahasa Indonesia.
- Nama direktori dan berkas menggunakan istilah teknis yang jelas, konsisten, dan profesional.
- Penomoran hanya digunakan jika memiliki makna teknis atau kebutuhan referensi yang nyata.
- Dokumen menjelaskan kondisi dan keputusan aktual; hal yang belum diputuskan harus ditandai sebagai terbuka.
- Perubahan kontrak API, domain, keamanan, dan alur bisnis harus diikuti pembaruan dokumentasi terkait.

- [Hasil review teknis skema PostgreSQL](domain/schema-review.md)
- [Data dictionary PostgreSQL V1](domain/postgresql-data-dictionary.md)
- [Spesifikasi transaksi dan konsistensi](domain/transaction-specifications.md)
- [Arsitektur website publik, Admin Dashboard, dan Finance](architecture/public-admin-finance-architecture.md)

- [Audit Departure dan Trip Execution](audits/departure-trip-execution-lifecycle-audit.md)
- [Audit Private Trip Request dan Offer](audits/private-trip-request-offer-lifecycle-audit.md)
- [Audit CMS Publication, Versioning, dan Media](audits/cms-publication-versioning-media-audit.md)
- [Audit Identity, Access, Audit Trail, dan Data Protection](audits/identity-access-audit-trail.md)
- [Audit Finance, Outbox, dan Reconciliation](audits/finance-outbox-reconciliation-audit.md)
