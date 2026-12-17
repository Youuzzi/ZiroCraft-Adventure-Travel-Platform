# Rencana Implementasi Runtime Media SG-008

> Dokumen ini hanya mengatur urutan penyelesaian dan aktivasi Media Runtime. Kontrak teknis kanonis berada pada [Media Runtime Implementation Specification](./media-runtime-implementation-specification.md); kontrak API per domain pada D5; acceptance/release gate pada [Backend Testing Specification (D10)](./backend-testing-specification.md); status pekerjaan, blocker, PR, commit, dan test evidence aktif hanya pada [Implementation Progress Checklist (T)](./implementation-progress-checklist.md).

## 1. Baseline dan sumber kebenaran

- PR #137 telah merged ke `main` pada 17 Desember 2026.
- Baseline source setelah merge: `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938`, 120 Prisma models/tables, 37 migration directories; CI #3428 SUCCESS pada exact SHA tersebut.
- Baseline source/CI tersebut bukan bukti populated database, staging/VPS, production, restore drill, provider onboarding, atau current branch CI.
- Shared Media Runtime, CMS Page/Team Directory media association, safe variants, scanner/variant/cleanup lifecycle, dan public delivery backend tersedia pada source `main`. Rincian exact runtime settings, role, locking, lifecycle, failure handling, dan capability boundaries hanya dimiliki D9 parent.
- Jangan menyalin status implementasi ke dokumen ini. Perubahan status hanya dicatat pada T.

## 2. Gerbang sebelum aktivasi per environment

1. **Database preflight:** jalankan MediaAsset purpose/lifecycle preflight dengan credential read-only pada setiap database target berisi data. Catat exact migration ledger, catalog assertions, dan hasil query. CI pada database bersih tidak menggantikan preflight target.
2. **Storage preflight:** inventarisasikan seluruh objek yang direferensikan; cocokkan exact object version, size, checksum, MIME, purpose, owner, dan association. Jangan menebak provenance, meng-copy otomatis, atau menghapus objek ambigu/yatim/lintas purpose.
3. **Runtime lokal:** verifikasi filesystem persisten, ownership/permission direktori, kapasitas, ClamAV, worker process, reverse proxy, HTTPS, dan no-store. NUN V1 memakai local filesystem + ClamAV; object-storage/scanner/CDN provider hanya diperlukan jika instalasi secara eksplisit memilih mode provider.
4. **Security dan recovery:** verifikasi secret aktif, principal in-process `SYSTEM_WORKER`, database capability grants yang digunakan, backup/restore, monitoring, retry/alert, dan runbook rollback. Jangan membuat worker/role/service tambahan di luar kontrak D9.
5. **Acceptance:** luluskan unit, PostgreSQL lifecycle/concurrency, storage/scanner contract, authorization/CSRF, domain API, dan E2E yang diwajibkan D10. Bukti harus berasal dari exact commit/environment yang akan diaktifkan.

## 3. Urutan penyelesaian implementasi

| Tahap | Pekerjaan | Bukti keluar |
|---|---|---|
| 1 | Tutup preflight database dan storage target | Exact migration/catalog evidence, object manifest, checksum/version reconciliation, seluruh blocker diputuskan tanpa destructive guess |
| 2 | Verifikasi runtime lokal yang sudah tersedia pada main | Persistent filesystem, ClamAV, scanner/variant/cleanup worker, role boundary, no-store, health/monitoring |
| 3 | Tutup integrasi CMS/Catalog yang masih menjadi gap | Domain upload-intent/complete/list/detail, safe variant, association/publish/unpublish, authorization dan E2E |
| 4 | Tutup proof lifecycle RefundPayoutException | Proof upload/complete/read, exact payout-attempt binding, scan boundary, audit dan authorization |
| 5 | Implementasikan Finance Expense attachment dan PaymentException RETURN_FUNDS proof/claim bila masuk scope yang disetujui | Target binding, claim satu kali, idempotency, audit, private binary-read, PostgreSQL concurrency/E2E |
| 6 | Implementasikan association Gallery/Navigation dan Catalog product/paket hanya setelah kontrak domain disetujui | Association revision/owner yang tepat, publication guard, no cross-purpose reuse |
| 7 | Integrasikan UI frontend ke kontrak D5/D7 | UI tidak mengarang purpose, tidak mengakses raw storage key, menampilkan scan/publish/error state secara benar |
| 8 | Aktifkan per environment | Preflight, security, backup/restore, monitoring, rollback, dan exact deployment evidence lengkap |

## 4. Batas scope NUN V1

- Tidak ada upload bukti pembayaran pelanggan atau PaymentSubmission; pembayaran NUN V1 menggunakan Midtrans.
- Tidak ada upload foto KTP atau identity evidence melalui MediaAsset; NIK diketik dan dilindungi sesuai D8.
- Tidak ada generic upload/attach endpoint atau pemilihan purpose/visibility dari client.
- Tidak ada public bucket, raw storage key, public signed URL permanen, atau asset reuse lintas purpose.
- Tidak ada Finance archive/original-delete worker atau generic Booking/Participant retention/Legal Hold runtime pada NUN V1. MediaAsset-only RetentionSubject/Assignment, cleanup, dan Legal Hold enforcement tetap mengikuti D9 parent; jangan memperluasnya menjadi generic Booking/Participant runtime.
- Tidak ada purpose `OPERATIONAL_PRIVATE` sampai association Operations/Crew dirancang dan disetujui secara terpisah.
- Cache invalidation eksternal dan provider adapter tidak menjadi prasyarat mode local NUN V1.
- Jangan menambah worker, database role, service, atau infrastruktur baru tanpa kebutuhan keamanan/operasional yang konkret dan disetujui.

## 5. Referensi kanonis

- D9: [Media Runtime Implementation Specification](./media-runtime-implementation-specification.md), [CMS Runtime](./cms-runtime-implementation-specification.md), [RefundPayoutException Runtime](./refund-payout-exception-runtime-specification.md), [Media Runtime Provisioning](../operations/media-runtime-provisioning.md), [Backup and Recovery](../operations/backup-and-recovery-v1.md), [Operational Readiness](./operational-readiness-specification.md).
- D5: [API Contracts V1](../api/api-contracts-v1.md), [CMS/Catalog/Scheduling API](../api/api-contracts-cms-catalog-scheduling-v1.md), [Operations/Finance/Outbox API](../api/api-contracts-operations-finance-outbox-v1.md).
- D10: [Backend Testing Specification](./backend-testing-specification.md).
- T: [Implementation Progress Checklist](./implementation-progress-checklist.md).
