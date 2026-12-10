# Audit Teknis Domain

Dokumen audit berikut merangkum invariant dan kontrol lintas domain yang digunakan sebagai acuan implementasi backend. Keputusan bisnis NUN yang belum disepakati tidak boleh ditebak atau di-hardcode. Saat ini tidak ada keputusan bisnis yang menghalangi desain Core V1. Item opsional seperti SLA refund publik atau penyesuaian harga Meeting Point non-nol hanya perlu diputuskan bila NUN ingin membuat komitmen publik atau mengaktifkan konfigurasi tersebut; hal itu tidak membuka kembali refund schedule yang sudah CONFIRMED.

- [Audit Departure dan Trip Execution](./departure-trip-execution-lifecycle-audit.md) — Departure, Meeting Point, kapasitas, manifest, pembatalan/reschedule oleh operator, TripExecution, kru/checklist, dan Departure History.
- [Audit Private Trip Request dan Offer](./private-trip-request-offer-lifecycle-audit.md) — Request, revisi Offer, acceptance, snapshot, dan konversi atomik menjadi Departure/Booking/Payment/Capacity.
- [Audit CMS, publikasi, versi konten, dan media](./cms-publication-versioning-media-audit.md) — fixed template, draft/published revision, snapshot, pemindaian media, dan public delivery.
- [Audit Identity, Access, Audit Trail, dan perlindungan data](./identity-access-audit-trail.md) — RBAC, session/MFA, PII peserta, Restricted Evidence, AuditEvent, retensi, dan Legal Hold.
- [Audit Finance, batas Payment, rekonsiliasi, dan Outbox](./finance-outbox-reconciliation-audit.md) — pemisahan fakta uang, expense/adjustment, refund payout, reconciliation, transactional Outbox, dan pengiriman notifikasi.

## Batas penggunaan

Audit ini adalah kontrak engineering dan daftar kontrol implementasi. Audit tidak menggantikan keputusan bisnis, persetujuan kebijakan NUN, kontrak API, integration/concurrency tests, atau production security review.


## Keputusan bisnis klien yang kanonis

Keputusan bisnis yang telah CONFIRMED serta materi onboarding/legal-operasional yang masih menunggu dicatat pada [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md). Tidak ada keputusan bisnis wajib tambahan yang saat ini menghalangi desain V1. Dokumen audit tidak boleh membuka kembali keputusan CONFIRMED sebagai pertanyaan klien; desain teknis tetap menjadi tanggung jawab ZiroCraft.
