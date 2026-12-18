# Audit Teknis Domain

Lima laporan audit berikut dipertahankan sebagai evidence dan provenance historis dari pemeriksaan lintas domain. Laporan audit bukan pengganti keputusan bisnis, kontrak D1–D10, atau acceptance D10; status progres implementasi terkini hanya berada pada T.

- [Audit Departure dan Trip Execution](./departure-trip-execution-lifecycle-audit.md) — Departure, kapasitas, manifest, TripExecution, kru, checklist, dan Departure History.
- [Audit Private Trip Request dan Offer](./private-trip-request-offer-lifecycle-audit.md) — Request, Offer, acceptance, snapshot, dan konversi atomik.
- [Audit CMS, publikasi, versi konten, dan media](./cms-publication-versioning-media-audit.md) — fixed templates, revision, media scan, dan public delivery.
- [Audit Identity, Access, Audit Trail, dan perlindungan data](./identity-access-audit-trail.md) — RBAC, session/MFA, PII, Restricted Evidence, AuditEvent, retensi, dan Legal Hold.
- [Audit Finance, batas Payment, rekonsiliasi, dan Outbox](./finance-outbox-reconciliation-audit.md) — fakta uang, Expense/Adjustment, Refund payout, reconciliation, Outbox, dan notifikasi.

## Batas penggunaan

Keputusan bisnis yang CONFIRMED dimiliki [Business Decisions](../business/BusinessDecisions.md). Alur operasional dimiliki [Business Rules](../business/BusinessRules.md). Audit historis tidak boleh membuka kembali keputusan yang sudah disahkan atau menjadi tracker progres baru.
