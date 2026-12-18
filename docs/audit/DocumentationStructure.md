# Struktur Dokumentasi D1–D10

> Dokumen kerja ini menetapkan struktur tujuan konsolidasi D1–D10 dan tracker T. Sepuluh kode D1–D10 adalah keluarga kepemilikan informasi, bukan batas jumlah file. Struktur ini menjadi dasar crosswalk dan restrukturisasi akhir; bukan dokumen status implementasi.

## 1. Standar penamaan yang disetujui

Nama file dokumentasi menggunakan **PascalCase** dengan ekstensi `.md`.

- Utamakan 1–3 kata; gunakan maksimal 4 kata bila diperlukan agar makna tidak ambigu.
- Nama harus langsung menunjukkan isi dan mudah dipindai saat audit.
- Jangan gunakan prefix nomor/stage, tanda hubung, atau nama generik yang tidak menambah makna.
- Pertahankan ejaan istilah teknis/acronym yang lazim, misalnya `API`, `CMS`, `PostgreSQL`.
- Nama folder tetap lowercase berdasarkan domain.
- Setelah rename, seluruh internal link, indeks, referensi silang, dan link dari root README harus diperbarui.
- Rename dilakukan setelah crosswalk isi selesai, bukan sebelum pemilik konten dipastikan.

## 2. Hirarki folder tujuan

```text
docs/
├── README.md
├── product/
│   └── ProductOverview.md
├── business/
│   ├── BusinessRules.md
│   └── BusinessDecisions.md
├── domain/
│   ├── DomainModel.md
│   └── TransactionRules.md
├── database/
│   ├── DataDictionary.md
│   └── DatabaseDesign.md
├── api/
│   ├── APIContracts.md
│   ├── BookingPaymentAPI.md
│   ├── CMSCatalogAPI.md
│   ├── OperationsFinanceAPI.md
│   └── AuthenticationAPI.md
├── architecture/
│   ├── SystemArchitecture.md
│   ├── BackendUseCases.md
│   ├── ModuleContracts.md
│   └── DataTraceability.md
├── frontend/
│   └── FrontendGuide.md
├── security/
│   ├── SecurityRules.md
│   ├── AccessControl.md
│   └── MediaAccessRules.md
├── runtime/
│   ├── BookingRuntime.md
│   ├── CMSRuntime.md
│   ├── MediaRuntime.md
│   └── PayoutExceptions.md
├── operations/
│   ├── RuntimeSetup.md
│   ├── BackupRecovery.md
│   ├── FinanceImporter.md
│   └── OperationalReadiness.md
├── testing/
│   └── TestingStrategy.md
└── implementation/
    └── ImplementationProgress.md
```

Jumlah dan pemisahan appendix final dapat berubah bila crosswalk membuktikan ada detail unik yang perlu dipisahkan. Jangan memaksakan batas jumlah file dengan mengorbankan keterbacaan atau detail teknis.

## 3. Kepemilikan D1–D10

| Kode | Folder | Dokumen induk/appendix | Batas kepemilikan |
|---|---|---|---|
| D1 — Product | `product/` | `ProductOverview.md` | Visi, persona, tujuan, ruang lingkup V1, non-goals, kebutuhan produk, dan acceptance produk. |
| D2 — Business | `business/` | `BusinessRules.md`, `BusinessDecisions.md` | Alur bisnis dan keputusan Owner/NUN yang telah dikonfirmasi. Tidak menjadi pemilik detail field, API, atau status implementasi. |
| D3 — Domain | `domain/` | `DomainModel.md`, `TransactionRules.md` | Aggregate, entity, lifecycle domain, data ownership, relasi, invariant, transaksi, locking, dan idempotency. |
| D4 — Database | `database/` | `DataDictionary.md`, `DatabaseDesign.md` | Model fisik, field, tipe, FK, index, unique/check, trigger, DDL, migration dependency, preflight, dan kompatibilitas data. |
| D5 — API | `api/` | `APIContracts.md` dan appendix domain | Konvensi API, route, DTO, request/response, error semantics, idempotency, dan kontrak endpoint. |
| D6 — Architecture & Backend | `architecture/` | `SystemArchitecture.md`, `BackendUseCases.md`, `ModuleContracts.md`, `DataTraceability.md` | Modular monolith, installation boundary, module ownership, dependency, ports, use case, event/outbox, dan integrasi backend. |
| D7 — Frontend | `frontend/` | `FrontendGuide.md` | Public website, Admin, route, UI state, CMS, checkout, API integration, accessibility, SEO, dan browser acceptance. |
| D8 — Security | `security/` | `SecurityRules.md`, `AccessControl.md`, `MediaAccessRules.md` | Identity, session, MFA, authorization, CSRF/Origin, trusted proxy, PII/NIK, encryption, audit/redaction, media purpose isolation, dan Legal Hold controls. |
| D9 — Runtime & Operations | `runtime/`, `operations/` | Runtime domain specs dan operational appendices | Implementasi runtime, adapter, worker, provisioning, backup/recovery, importer, deployment, runbook, dan operational gates. |
| D10 — Testing & Quality | `testing/` | `TestingStrategy.md` | Test layers, test ID, traceability acceptance, concurrency/security tests, CI/release gate, residual risk, dan kriteria sign-off. |
| T — Implementation Progress | `implementation/` | `ImplementationProgress.md` | Satu-satunya sumber status progres, checkbox pekerjaan, dependency implementasi, PR/commit/SHA, test/CI evidence, blocker, dan tanggal verifikasi. |

## 4. Aturan canonical parent dan appendix

1. Setiap keputusan, invariant, dan kontrak memiliki satu canonical owner.
2. Appendix dipertahankan hanya bila memiliki detail teknis unik yang tidak nyaman atau tidak tepat digabung ke parent.
3. Parent memuat konteks, ownership, prinsip, dan link appendix; appendix tidak menyalin ulang keputusan parent.
4. D5 boleh mempertahankan appendix route/DTO per domain karena jumlah endpoint dan detail kontraknya besar.
5. D8 boleh mempertahankan appendix authorization dan media purpose karena matriks permission serta guard association membutuhkan tabel rinci.
6. D9 boleh memisahkan runtime domain dan panduan operations/provisioning karena pembaca serta tujuan operasionalnya berbeda.
7. D10 tetap satu parent; tidak boleh ada readiness matrix atau test-progress tracker kedua.
8. T hanya untuk implementasi. Crosswalk dokumentasi sementara dikelola dalam audit konsolidasi sampai final sign-off, lalu dihapus bila tidak lagi memiliki nilai referensi.

## 5. Disposition sumber saat ini

Pada baseline SHA `65e13f52b537bfb7b213f3952837963a36d6e938` terdapat 58 file Markdown di bawah `docs/`, ditambah root `README.md` (59 entri). Setelah restrukturisasi terdapat 33 file Markdown di bawah `docs/` (30 canonical, 2 audit sementara, dan `docs/README.md`), ditambah root `README.md` (34 entri). Crosswalk memetakan seluruh 59 entri baseline; angka 48 pada catatan sebelumnya tidak cocok dengan tree exact-SHA dan telah digantikan.

- Dokumen D1–D10 yang telah menjadi parent tetap dipertahankan, dikonsolidasikan, dan kemudian di-rename sesuai standar di atas.
- Dokumen audit historis dipetakan ke parent berdasarkan keputusan, invariant, API, schema, dan test detail yang unik; file sumber dihapus hanya setelah crosswalk lengkap.
- Dokumen schema-gap/identity-roster/checkout yang bersifat komposit dipetakan ke D2–D10 sesuai ownership; jangan dipertahankan sebagai sumber kebenaran kedua.
- `schema-implementation-status-and-readiness.md` adalah sumber audit/provenance schema; status pekerjaan dipindahkan ke T, sedangkan DDL/migration detail yang unik dipindahkan ke D4.
- `booking-public-checkout-design.md`, `departure-crew-roster-specification.md`, dan `media-runtime-implementation-plan.md` dinilai terhadap parent terkait untuk memastikan tidak ada invariant/acceptance unik yang hilang sebelum disposition.
- `tiga-dewa-adventure-analysis.md` hanya menjadi provenance referensi visual/UX. Identitas, copy, katalog, dan konten NUN tetap milik NUN/CMS.
- `DocumentationAudit.md` dan dokumen ini merupakan artefak kerja sementara, bukan dokumen kanonis setelah sign-off.

## 6. Gerbang konsolidasi akhir

1. Crosswalk 59 entri baseline (58 Markdown di `docs/` + root `README.md`) dan pemetaan canonical owner telah dibuat pada `DocumentationAudit.md`.
2. Parent, appendix, provenance, dan source yang tidak diperlukan telah ditetapkan dalam crosswalk.
3. Keputusan, field/model, migration, route/DTO, permission, test ID, acceptance, dan batas runtime direkonsiliasi ke D1–D10/T.
4. Snapshot progres dipindahkan dari dokumen canonical; checkbox implementasi hanya ada pada T. Test ID/acceptance frontend dipindahkan ke D10.
5. Parent utama dikonsolidasikan; file sumber lama yang terserap dihapus setelah crosswalk.
6. Perbandingan tree baseline dengan branch menunjukkan 57 path lama tidak lagi ada, 32 path baru (30 canonical + 2 artefak audit), dan 2 path tetap sama. Perbedaan path mencakup rename serta penggabungan/penghapusan; path diff saja tidak membuktikan konten sumber aman dihapus. Disposition konten harus diverifikasi melalui crosswalk.
7. Audit keberadaan relative Markdown link menghasilkan 0 link rusak; heading/anchor dan konsistensi akhir masih termasuk final review.
8. `docs/README.md` dan root `README.md` telah dibangun ulang mengikuti struktur final.
9. Review diff lengkap dan CI satu kali pada penutupan belum dijalankan.
10. Bukti final dilaporkan kepada Owner untuk sign-off sebelum PR/merge. Branch `main` tetap tidak disentuh.
