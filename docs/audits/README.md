# Audit Teknis Domain

Dokumen audit berikut menjadi catatan hasil review lintas domain sebelum dan selama implementasi backend. Keputusan bisnis NUN yang belum disepakati tetap ditandai sebagai non-blocker desain dan tidak boleh ditebak.

- [Departure & Trip Execution Lifecycle](./departure-trip-execution-lifecycle-audit.md) — Departure, Meeting Point, capacity, manifest, operator cancellation/reschedule, TripExecution, crew/checklist, dan Departure History.
- [Private Trip Request & Offer Lifecycle](./private-trip-request-offer-lifecycle-audit.md) — Request, Offer revision, acceptance, snapshot, dan konversi atomik menjadi Departure/Booking/Payment/Capacity.
- [CMS Publication, Content Versioning & Media](./cms-publication-versioning-media-audit.md) — fixed templates, draft/published revisions, snapshot, media scanning, dan public delivery.
- [Identity, Access Control, Audit Trail & Data Protection](./identity-access-audit-trail.md) — RBAC, session/MFA, participant PII, Restricted Evidence, AuditEvent, retention, dan Legal Hold.
- [Finance, Payment Boundary, Reconciliation & Outbox](./finance-outbox-reconciliation-audit.md) — pemisahan fakta uang, expense/adjustment, refund payout, reconciliation, transactional Outbox, dan notification delivery.

## Batas penggunaan

Audit ini adalah kontrak engineering dan daftar kontrol implementasi. Audit tidak menggantikan keputusan bisnis, persetujuan kebijakan NUN, API contract, integration/concurrency tests, atau production security review.
