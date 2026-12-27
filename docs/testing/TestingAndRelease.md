# Pengujian dan Kriteria Rilis ZiroCraft Adventure Travel Platform

> Dokumen ini menetapkan strategi pengujian, skenario penerimaan, standar bukti, gerbang kesiapan, risiko tersisa, dan kriteria rilis. Hasil eksekusi, status modul, SHA, PR, CI, lingkungan, dan penghambat hanya dicatat pada `ImplementationProgress.md`.

## 1. Tujuan dan otoritas pengujian

Pengujian harus membuktikan perilaku backend, bukan sekadar controller dapat merespons. Setiap kasus penggunaan kritis harus memiliki bukti untuk alur berhasil, penolakan otorisasi, transisi tidak valid, kegagalan/rollback, idempotensi, konkurensi bila relevan, audit, serta perlindungan data.

Nilai komersial untuk data acuan pengujian (rencana pembayaran/DP, periode refund, penjadwalan ulang, dan tenggat pembayaran) bersumber dari [Aturan Bisnis](../business/BusinessRules.md). Dokumen ini hanya menguji penerapan keputusan tersebut; skenario pengujian bukan pemilik kebijakan dan tidak boleh menetapkan nilai berbeda. Jika nilai berubah, [Aturan Bisnis](../business/BusinessRules.md) diperbarui lebih dahulu, lalu fixture dan kriteria penerimaan diselaraskan.

Tidak ada modul yang boleh dinyatakan selesai hanya berdasarkan pengujian unit atau validasi skema. Operasi yang mengandalkan penguncian, constraint, trigger, dan transaksi PostgreSQL harus dibuktikan dengan PostgreSQL nyata.

Kriteria kesiapan, ketergantungan implementasi, risiko tersisa, dan gerbang rilis ditetapkan satu kali pada §18. Bagian ini hanya menetapkan tujuan dan standar pembuktian pengujian.

## 2. Lapisan pengujian

| Lapisan | Fokus | Dependensi | Kriteria |
|---|---|---|---|
| Unit | Kebijakan domain, perhitungan, validasi, transisi status, dan pemetaan | Terisolasi; objek tiruan hanya digunakan pada batas port | Cepat, deterministik, tanpa basis data |
| Application/service | Orkestrasi, keputusan izin, pemanggilan transaksi, dan niat audit/outbox | Objek tiruan untuk adapter; kebijakan asli | Membuktikan urutan proses dan pemetaan kesalahan |
| Integrasi PostgreSQL | Repository, FK/CHECK/unique/trigger, transaksi, penguncian, rollback, dan idempotensi | PostgreSQL 18.7 atau versi target yang sama | Wajib untuk seluruh penulisan kritis |
| Integrasi API | Routing, DTO, guard, cookie, respons/kesalahan, dan serialisasi | Aplikasi NestJS + basis data PostgreSQL untuk pengujian | Membuktikan kontrak endpoint dan autentikasi |
| Ujung ke ujung | Pemesanan publik, alur kerja Admin, pembayaran, operasional, dan keuangan | Seluruh tumpukan aplikasi dengan sandbox penyedia/server tiruan | Menguji alur lintas modul dari batas integrasi yang nyata |
| Kontrak | Port modul, adapter penyedia, format peristiwa, dan kompatibilitas API/OpenAPI | Data acuan kontrak konsumen/penyedia | Perubahan yang merusak kompatibilitas dapat terdeteksi |
| Keamanan | Autentikasi, otorisasi, CSRF/Origin, pembatasan laju, pemutaran ulang, PII/bukti, dan penyamaran data audit | Aplikasi nyata; PostgreSQL untuk pengujian keamanan yang menyimpan status | Pengujian penolakan wajib tersedia |
| Migrasi/katalog | Pemasangan bersih, peningkatan versi, jumlah skema, indeks, constraint, dan trigger | Versi PostgreSQL target | Wajib pada setiap PR migrasi |

## 3. Skenario pengujian dan keterlacakan

- Beri setiap skenario judul deskriptif berdasarkan alur, kondisi, dan hasil yang diharapkan. Kode kelompok pekerjaan tidak digunakan sebagai struktur dokumentasi.
- Setiap kasus penggunaan kritis harus memiliki skenario positif, negatif, otorisasi, serta pengujian konkurensi atau rollback sesuai risikonya. Skenario yang belum memiliki berkas pengujian dan hasil CI tetap berstatus rancangan, bukan bukti penerimaan.
- Keterlacakan setiap kasus penggunaan menghubungkan aturan pemilik, kontrak API/skema, skenario pengujian, berkas pengujian, dan hasil CI. Peta keterlacakan domain berada pada bagian Arsitektur Sistem; hasil eksekusi aktual hanya dicatat pada `ImplementationProgress.md`.
- Pengujian harus memeriksa perilaku eksternal dan invariant; jangan mengikat test ke metode internal atau struktur folder yang tidak kontraktual.
- Pengujian yang dinonaktifkan/dilewati/tidak stabil tidak dihitung sebagai bukti penerimaan tanpa alasan dan pengecualian tertulis.

## 4. Persyaratan integrasi PostgreSQL

Gunakan versi PostgreSQL yang sama dengan CI/target (saat ini alur CI memakai PostgreSQL 18.7). SQLite, pengganti dalam memori, repository tiruan, atau basis data pengujian dengan mesin berbeda tidak dapat menggantikan bukti untuk:

- Penguncian baris dan `FOR UPDATE`.
- `FOR UPDATE SKIP LOCKED`.
- Conditional UPDATE dan row count.
- Indeks unik/parsial/ekspresi.
- Foreign key gabungan.
- Constraint CHECK dan trigger.
- Rollback transaksi dan perilaku isolasi.
- Percobaan ulang deadlock/serialisasi.
- Idempotensi bersamaan dan pengiriman duplikat.
- Append-only AuditEvent.
- Urutan migrasi dan pemasangan bersih.

Setiap pengujian konkurensi harus menggunakan setidaknya dua koneksi/transaksi yang terpisah dan penghalang sinkronisasi yang deterministik. Pastikan status akhir basis data, bukan hanya respons HTTP.

### 4.1 Pengujian direktori profil tim/pemandu

- hanya profil ACTIVE + PUBLISHED yang muncul di direktori publik; draf/belum diterbitkan/diarsipkan tidak boleh terlihat.
- filter kategori hanya mengembalikan profil dengan kategori yang sesuai; kategori tanpa profil publik tidak ditampilkan.
- slug unik, slug yang bentrok ditolak, rincian hanya dapat dibaca untuk profil yang telah diterbitkan.
- setiap penyimpanan membuat revisi baru yang tidak dapat diubah; expectedRevisionId yang kedaluwarsa ditolak; satu profil tidak dapat memiliki lebih dari satu DRAFT; snapshot yang telah diterbitkan tidak berubah.
- publikasi menolak media yang bukan CMS_CONTENT, tidak berstatus CLEAN/PUBLIC, atau tidak dimiliki oleh revisi tersebut.
- pembatalan publikasi mengubah aggregate menjadi INACTIVE dan mempertahankan penunjuk revisi yang diterbitkan; menerbitkan ulang revisi yang sama mengaktifkan kembali profil tanpa membuat revisi baru; pengarsipan mengubah status menjadi ARCHIVED sebagai status akhir; pembacaan publik pada lingkungan lokal langsung mengikuti status PostgreSQL + `no-store`, mode penyedia/cache membatalkan cache; riwayat revisi/audit dipertahankan.
- daftar izin role/kategori/konten dan sanitasi teks kaya menolak script/HTML sewenang-wenang/XSS.
- respons publik tidak mengandung nomor telepon pribadi, NIK, alamat, tanggal lahir, data kesehatan, kontak darurat, kunci penyimpanan, atau metadata draf.
- API detail mengembalikan `cta.label` dan `cta.whatsappUrl` yang valid dengan memakai `contact.whatsappNumber` dari SiteConfigurationRevision yang telah diterbitkan, dinormalisasi E.164 serta nama profil dari revisi yang telah diterbitkan (tanpa roleLabel); pengodean URL benar dan frontend tidak menyusun ulang pesan.
- nomor WhatsApp belum dikonfigurasi atau tidak ada SiteConfigurationRevision yang telah diterbitkan menghasilkan `cta: null`; perubahan nomor pada draf tidak mengubah CTA publik sampai diterbitkan tanpa menghalangi pembacaan profil; tidak ada nomor contoh atau URL pengganti otomatis yang tidak disetujui.
- CTA hanya membuka WhatsApp dan tidak membuat Booking, PrivateTripRequest, Offer, alokasi kapasitas, PaymentObligation, atau CrewAssignment.
- perubahan statistik editorial/rating tidak membuat atau mengubah transaksi/peninjauan dan nilai kosong tidak ditampilkan sebagai nol.
- TeamMemberProfile tidak memberikan User/Role Identity dan tidak mengubah CrewProfile/DepartureCrewRosterEntry.
- `contentSnapshot` hanya menerima field allowlist; media hanya berasal dari relasi revision-media; maksimal satu PORTRAIT per revisi; kategori, rating/reviewCount, tahun pengalaman, dan sortOrder harus tervalidasi.
- media profil publik hanya dapat ditampilkan jika pemilik berstatus ACTIVE, penunjuk publikasi menunjuk revisi yang sama, media CMS_CONTENT CLEAN/PUBLIC, `public_delivery_blocked_at IS NULL`, dan usageRole termasuk daftar izin; draf/belum diterbitkan/diarsipkan tidak menghasilkan URL penyajian.
- asosiasi media hanya menerima MediaAsset yang ditemukan dalam database instalasi aktif dan ber-purpose CMS_CONTENT; ID dari instalasi lain, purpose Catalog/Finance, atau aset yang tidak ditemukan ditolak tanpa membocorkan daftar sumber daya.
- proses attach menolak PENDING_SCAN, REJECTED, dan QUARANTINED; aset PRIVATE boleh dihubungkan ke draf, tetapi publikasi ditolak jika aset masih PRIVATE, latch terisi, atau aset tidak lagi memenuhi syarat saat transaksi publikasi berlangsung.
- validasi asosiasi menegakkan maksimal satu PORTRAIT per revisi, `usageRole` allowlist, `sortOrder` non-negatif, dan sanitasi `altText`/`caption`; melepas asosiasi tidak menghapus berkas biner yang masih dirujuk revisi lain.
- upload intent menetapkan purpose CMS_CONTENT di server; klien tidak dapat mengubah purpose, `storageKey`, atau status scan; hanya pemindai yang telah terautentikasi dapat mengubah status scan.
- pratinjau memerlukan `cms.team_member.preview`, sesi valid, dan cakupan sumber daya/revisi; izin baca saja tidak cukup; aktor di luar cakupan menerima 403/404 tanpa kebocoran draft.
- pratinjau mengirim `Cache-Control: no-store`, tidak menghasilkan URL media publik, dan tidak masuk CDN/cache publik/cache kueri.
- mengurutkan ulang/menerbitkan/membatalkan publikasi/mengarsipkan mengubah status/penunjuk sumber; GET publik pada lingkungan lokal membaca data PostgreSQL terkini + `no-store`, sedangkan invalidasi cache hanya diuji pada mode penyedia/cache.
- perubahan/penghapusan nomor WhatsApp melalui SiteConfiguration publish tercermin pada respons publik dari published state; local mode live-DB + `no-store`, mode penyedia/cache membatalkan cache detail Team.
- perubahan/pelepasan media draf menghasilkan revisi draf pengganti; revisi dan baris asosiasi lama tidak berubah, dan MediaAsset/berkas biner tidak dihapus bila masih direferensikan.
- transisi publikasi dan status pemindaian mengunci MediaAsset dengan urutan yang konsisten; penurunan status pemindaian menetapkan `public_delivery_blocked_at` dan langsung menolak penyajian. Mode lokal membuktikan pemeriksaan langsung pada PostgreSQL + `no-store` tanpa pembersihan cache; mode provider membuktikan pembatalan cache eksternal melalui Outbox dengan percobaan ulang idempoten. CLEAN rescan tidak menghapus latch, dan pemilik harus menjalankan MakeMediaPublic kembali.

### 4.2 Visibilitas publik media dan pencabutan delivery

- **Publikasi media katalog oleh operator berwenang:** PRIVATE→PUBLIC hanya melalui MakeMediaPublic endpoint; OWNER dan ADMIN sama-sama dapat menjalankannya dengan `catalog.product.media.manage`, tanpa approval Owner tambahan. Keduanya wajib fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, dan AuditEvent. Upload-intent tidak menerima visibility. Ketentuan ini khusus CATALOG_CONTENT; CMS media tetap mengikuti `cms.media.manage`.
- **Pemeriksaan tujuan, hasil scan, dan asosiasi:** hanya CMS_CONTENT atau CATALOG_CONTENT yang CLEAN dan memiliki owner association valid dapat dipromosikan; financial/restricted/wrong-purpose/orphan asset ditolak. PUBLIC tanpa revisi yang telah diterbitkan association tetap tidak menghasilkan delivery URL.
- **Promosi atomik:** MakeMediaPublic mengubah visibility ke PUBLIC, menghapus `public_delivery_blocked_at`, memperbarui `updated_at`, dan menulis AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` dalam satu transaksi; audit/outbox failure rollback; replay identik tidak membuat event ganda; stale version/payload conflict ditolak.
- **Penurunan status scan dan penguncian delivery:** downgrade CLEAN→REJECTED/QUARANTINED saat visibility asset PUBLIC atau terdapat revisi yang telah diterbitkan association menetapkan latch atomik. Mode lokal menolak penyajian melalui pemeriksaan langsung pada PostgreSQL + `no-store`; mode provider menginvalidasi external cache melalui Outbox. CLEAN rescan tidak menghapus latch; delivery tetap denied sampai MakeMediaPublic disetujui ulang.
- **Konsistensi publikasi dan scanner:** publish, MakeMediaPublic, dan scanner mengunci MediaAsset secara konsisten; tidak ada publish/delivery berdasarkan scan state atau latch yang stale.
- **Isolasi cakupan akses:** CMS manager hanya dapat mempromosikan CMS_CONTENT dan Catalog manager hanya CATALOG_CONTENT; visibility approval bersifat asset-wide untuk seluruh asosiasi same-purpose yang valid, tetapi delivery tetap mensyaratkan setiap revisi yang telah diterbitkan/usage role; tidak ada cross-purpose lookup, finance/evidence exposure, atau kunci penyimpanan pada response/audit.

### 4.3 Kontak publik dan tautan sosial SiteConfiguration

- publikasi konfigurasi valid; WhatsApp E.164, email ternormalisasi, dan URL HTTPS Instagram/TikTok pada host daftar izin hanya tampil dari snapshot `/public/site` yang telah diterbitkan.
- URL sosial non-HTTPS, URL dengan credential, host tidak sesuai, URL malformed, atau format kontak tidak valid ditolak; revisi yang telah diterbitkan lama tetap aktif.
- perubahan draft contact/social tanpa publish tidak mengubah `/public/site` atau Team CTA.
- publikasi atau penghapusan kanal memperbarui respons publik secara atomik; pembacaan publik pada lingkungan lokal menggunakan snapshot PostgreSQL yang telah diterbitkan + `no-store`, sedangkan mode penyedia/cache membatalkan cache CTA Tim; tidak ada fallback ke kontak pribadi/staf.

### 4.4 Legal Hold dan retensi data

**Batas cakupan NUN V1:** penyimpanan RetentionSubject/Assignment dan worker pembersihan yang tersedia pada baseline hanya mencakup `MEDIA_ASSET`. skenario pengujian generik di bawah merupakan rancangan kriteria penerimaan bersyarat untuk kemungkinan subject bertipe lain jika cakupan diperluas pada masa depan; pengujian tersebut bukan persyaratan implementasi atau gerbang rilis NUN V1. Jangan membuat worker retensi Booking/Participant generik, worker pengarsipan Finance, role, atau infrastruktur tambahan berdasarkan katalog pengujian ini. Kriteria penerimaan MediaAsset V1 mengikuti kontrak [Operasional Runtime](../runtime/RuntimeOperations.md) dan pengujian media yang secara eksplisit terikat pada purpose tersebut.

- **Pembuatan Legal Hold terbatas:** buat LegalHoldCase dengan reason/actor dan referensi RetentionSubject yang valid; pembuatan mengunci semua subject berdasarkan urutan UUID menaik sebelum menyimpan relasi; hanya subject yang tercantum yang ditahan, tidak ada penahanan global secara implisit.
- **Pemblokiran penghapusan sesuai cakupan:** worker retensi menolak tindakan penghapusan/perubahan permanen pada basis data hanya untuk RetentionSubject yang memiliki LegalHoldCase OPEN; subject lain tetap dapat diproses sesuai assignment/kebijakan yang valid.
- **Penutupan dan pelepasan Legal Hold:** penutupan memerlukan actor/reason dan AuditEvent; proses penutupan mengunci semua RetentionSubject tertaut UUID menaik lalu case; penahanan dilepas setelah transaksi penutupan commit; penutupan/pemutaran ulang yang berjalan bersamaan tidak menghasilkan state atau event ganda.
- **Validasi rancangan kebijakan retensi:** kebijakan berstatus DRAFT memerlukan category allowlist, basis, action, effectiveFrom; durasi boleh belum diisi hanya selama DRAFT; tidak ada durasi bawaan universal.
- **Persetujuan kebijakan retensi:** ACTIVE hanya setelah approver, basis, periode berlaku, dan tindakan retensi, serta tepat satu `retentionDurationValue` kanonis + `retentionDurationUnit` (DAY/MONTH/YEAR) valid; `retentionDays` lama hanya merupakan field kompatibilitas/backfill dan tidak menjadi sumber perhitungan baru; hanya satu kebijakan ACTIVE per kategori dan versi lama tetap historis.
- **Penonaktifan kebijakan retensi:** retire memerlukan reason/tanggal efektif, tidak mengubah catatan kebijakan historis, dan tidak menghapus data sebelum worker menerapkan kebijakan yang berlaku.
- **Pemilihan assignment yang jatuh tempo:** worker hanya memilih RetentionAssignment dengan `due_at <= database_now` dan provenance kebijakan/kategori/versi yang tidak dapat diubah dan valid; kebijakan RETIRED tetap menjadi histori assignment yang sudah terikat padanya; assignment atau provenance yang tidak ada/tidak valid tidak pernah menjadi alasan penghapusan.
- **Konsistensi Legal Hold terhadap proses retensi:** worker mengklaim assignment dengan lease/SKIP LOCKED, lalu mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase; penahanan yang commit sebelum destructive DB commit menghentikan tindakan. Konsumen propagasi mengulang pemeriksaan hold sebelum setiap target eksternal.
- **Tindakan dan propagasi retensi:** DELETE/ANONYMIZE/ARCHIVE mengikuti snapshot assignment yang tidak dapat diubah; DB mutation + satu OutboxMessage per target eksternal atomik; ARCHIVE mempertahankan penunjuk sumber sampai target arsip terkonfirmasi; setiap target diproses idempoten dan hold direcheck sebelum eksekusi; kegagalan sebagian dapat di-retry tanpa menghidupkan data atau menghapus subject lain.
- **Pemisahan audit dan pencadangan:** worker mencatat AuditEvent tanpa PII/secret; kegagalan audit menghasilkan kegagalan terkendali; retensi cadangan tetap terpisah dan tidak menjadi arsip permanen atau memulihkan data yang telah dihapus secara permanen.
- **Jadwal subject bertipe:** worker hanya memproses RetentionAssignment yang terikat RetentionSubject FK bertipe, FK gabungan kategori/versi kebijakan valid, snapshot lengkap, due_at tercapai, dan Legal Hold dapat diverifikasi. Data tanpa assignment/provenance atau status penahanan yang tidak dapat dipastikan harus menolak tindakan jika pemeriksaan gagal.
- **Snapshot assignment yang immutable:** perubahan/pensiun kebijakan tidak mengubah assignment lama; worker memakai snapshot versi kebijakan, basis, action, duration, start, dan due date. Snapshot tidak valid/tidak tersedia atau ketidaksesuaian perhitungan tenggat menghasilkan karantina/tanpa tindakan dan audit tanpa PII.
- **Integritas relasi subject bertipe:** setiap RetentionSubject aktif memiliki tepat satu FK bertipe Participant, Booking, atau target additive MediaAsset; sumber yatim, sumber aktif duplikat, atau ketidaksesuaian penunjuk/tipe ditolak. Setelah DELETE/ANONYMIZE sukses, penunjuk sumber dilepas; untuk ARCHIVE, pointer dilepas hanya setelah target arsip terkonfirmasi; tombstone tanpa PII tetap dipertahankan.
- **Prioritas Legal Hold dan kondisi bersamaan:** worker mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase. Hold yang commit sebelum destructive DB commit wajib menang; penahanan yang commit setelahnya menghentikan propagasi eksternal yang belum berjalan tetapi tidak memulihkan DB mutation yang sudah commit; kegagalan layanan Legal Hold berarti tidak ada tindakan.
- **Penyelesaian propagasi:** mutasi basis data dan niat outbox dilakukan secara atomik; propagasi object storage/search/cache/index idempoten; assignment tidak COMPLETED sampai seluruh target terkonfirmasi. Konsumen propagasi recheck hold sebelum tiap target; hold saat propagation mengubah assignment menjadi ON_HOLD dan membiarkan target Outbox yang belum diproses di RETRY_WAIT; propagation_completed_count hanya bertambah satu kali saat Outbox target pertama kali berubah menjadi PROCESSED; assignment COMPLETED hanya jika seluruh target PROCESSED dan propagation counts sama. Kegagalan sebagian masuk RETRY tanpa kehilangan provenance; pengiriman duplikat tidak mengulangi tindakan destruktif.
- **Keamanan backfill historis:** migrasi tidak menebak waktu mulai/tenggat retensi untuk data lama. Hanya backfill dengan peristiwa/tanggal sumber dan kebijakan ACTIVE yang telah disetujui yang valid; sisanya karantina/tanpa tindakan sampai direkonsiliasi.
- **Pemulihan lease, fencing, dan urutan lock:** claim menggunakan transaksi singkat `FOR UPDATE SKIP LOCKED`, menaikkan `attempt_count` sebagai generasi fencing, menetapkan `lease_owner` untuk setiap claim + `lease_until` berdasarkan waktu basis data, lalu commit sebelum RetentionSubject/Legal Hold locks; lease kedaluwarsa dapat diambil ulang; seluruh pembaruan status/progres bersyarat pada tuple claim yang sama sehingga worker lama tidak dapat mengubah status/counter setelah claim baru; claim tidak menahan penguncian baris assignment saat transaksi pelaksanaan mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase.
- **Karantina setelah batas retry:** kegagalan sementara memakai backoff/jitter dengan batas; batas percobaan ulang tercapai menghasilkan DEAD_LETTER/peringatan dan tidak pernah beralih ke tindakan destruktif.
- **Replay target propagasi:** setiap target memiliki identitas deduplikasi; pemutaran ulang tidak menggandakan penghapusan/pengarsipan/counter, dan assignment COMPLETED hanya setelah semua target PROCESSED satu kali.
- **Legal Hold saat retry/replay:** Legal Hold aktif atau status penahanan tidak dapat diverifikasi menahan setiap target yang belum diproses; retry/replay setelah close tetap mengulang hold check.
- **Pemeriksaan awal ketergantungan dan pelepasan source:** Booking/Participant financial FK dependencies memaksa ANONYMIZE/tombstone, bukan cascade delete; ARCHIVE mempertahankan penunjuk sumber sampai target arsip terverifikasi.
- **Batas worker dan hak akses minimum:** tidak ada public/Admin route untuk claim/process/retry/resume/complete RetentionAssignment; hanya identitas beban kerja yang terdaftar dapat mengakses konsumen internal dan haknya terbatas pada operasi retention yang diperlukan.
- **Provenance assignment tepercaya:** public checkout, Booker, CMS, dan Admin tidak dapat membuat assignment atau mengirim retention start/due/policy/action snapshot; hanya lifecycle service tepercaya dapat membuat assignment dari peristiwa sumber yang telah divalidasi.
- **Batas perintah Admin:** `legal_hold.manage` hanya membuat/menutup hold pada subject yang ditentukan secara eksplisit; `retention_policy.manage` hanya mengelola policy metadata. Kedua permission tidak dapat mengubah assignment snapshot atau memanggil worker yang melakukan tindakan destruktif; reason, scope, step-up, idempotency, dan AuditEvent diwajibkan.
- **Replay Outbox tidak melewati Legal Hold:** replay/retry external retention target selalu mengulang typed-subject dan Legal Hold checks; replay tidak dapat menghapus target saat hold aktif/tidak dapat diverifikasi.

**Batas scope:** skenario `skenario retensi generik` pada bagian ini adalah acceptance design bersyarat untuk typed retention lintas subject pada scope masa depan, bukan backlog wajib NUN V1. NUN V1 hanya mencakup lifecycle retensi MediaAsset sesuai [Operasional Runtime](../runtime/RuntimeOperations.md) §11.3; generic Booking/Participant retention, Finance evidence archive/source mapping, dan provider propagation dikecualikan dari V1. Tidak ada kewajiban membangun generic worker atau worker pengarsipan Finance untuk menutup Docs-First.

## 5. Pengujian kritis: konkurensi dan kriteria penerimaan lintas domain

**Catatan scope:** baris `skenario retensi generik` dalam tabel ini adalah race/locking acceptance bersyarat untuk generic retention di masa depan, bukan gerbang V1. Untuk NUN V1, hanya lifecycle `MEDIA_ASSET` yang aktif; jangan menafsirkan baris ini sebagai persetujuan untuk mengaktifkan Booking/Participant retention atau Finance archive.

| Skenario | Hasil wajib |
|---|---|
| Dua Open Trip booking berebut slot terakhir | Tepat satu berhasil; counter dan allocation ledger konsisten |
| Private Trip katalog dipesan langsung melalui checkout standar | Satu Booking tercipta dari Departure + PricePackage tier yang cocok dengan participantCount; tidak ada Request/Offer conversion |
| Checkout mengirim jumlah peserta berbeda dari `participantCount`, satu peserta tidak lengkap, atau `bookerAttestationVersion` tidak diberikan/tidak sama dengan `NUN_WNI_GROUP_DATA_V1` | Request ditolak sebelum commit; tidak ada Booking, BookingParticipant, allocation, atau payment obligation parsial |
| Dua peserta berbeda dalam Booking yang sama mengajukan pembatalan bersamaan; request scope BOOKING dan PARTICIPANT juga berlomba | Request peserta berbeda boleh aktif bersamaan; request duplikat untuk peserta sama ditolak; scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan; hanya peserta sasaran yang berubah status |
| Checkout mengirim NIK salah format, field hilang, atau data peserta tidak lengkap | Request ditolak sebelum commit; NIK 16 digit sebagai string, dienkripsi, tidak ada upload KTP/evidence claim |
| Finalize checkout concurrent/retry dengan idempotency key sama | Satu Booking, satu peserta per slot, satu alokasi kapasitas, satu PaymentObligation; tidak ada temporary KTP upload atau evidence claim |
| Open Trip atau Private Trip katalog berhasil dibuat melalui Booking standar | Response menerbitkan cookie `PublicBookingAccessGrant`; cookie terikat pada satu Booking dan tidak muncul di body/URL/log |
| Cookie valid untuk Booking A dipakai pada Booking B atau tanpa cookie | Ditolak tanpa membocorkan keberadaan/PII Booking B |
| Response checkout hilang lalu request idempotent yang sama diulang dengan context cookie yang sama | Booking tidak diduplikasi; grant dirotasi dan cookie baru diterbitkan |
| Grant Booking expired/revoked atau Departure di-reschedule | Akses ditolak setelah expiry; expiry diperbarui hanya melalui use case reschedule yang sah |
| Grant Request Private Trip legacy melewati 180 hari, dicabut, atau Request CLOSED/CONVERTED | Legacy/deferred; tidak termasuk acceptance NUN V1. |
| Cookie Request A legacy dipakai untuk Request/Offer B atau locator Offer lain | Legacy/deferred; tidak termasuk acceptance NUN V1; tidak boleh memberi akses lintas Request. |
| Form Booking NUN V1 | Server mewajibkan NIK tepat 16 digit, menolak attestation selain `NUN_WNI_GROUP_DATA_V1`, dan mewajibkan alamat hanya bila published Trip revision menetapkan `participantRequirements.registeredAddressRequired=true`; field alamat tetap tersedia saat opsional; tidak ada file KTP atau evidence type yang diunggah |
| Policy instalasi lain menggunakan dokumen paspor | Policy dapat mewajibkan PASSPORT + negara penerbit tanpa NIK/alamat KTP; schema Core tidak mengunci kebutuhan NUN |
| Migration alamat peserta dari `ktp_address_ciphertext` legacy ke `registered_address_ciphertext` canonical | Nilai ciphertext dipertahankan byte-for-byte dan tetap terenkripsi; intake version 0 tetap dapat dibaca; tidak ada data alamat yang dihapus/diisi rekaan; rollback otomatis tidak menurunkan schema dan migration bersifat forward-only |
| Backfill record legacy dengan ciphertext opaque | Jenis dokumen tidak boleh disimpulkan dari ciphertext yang tidak dapat dibaca; backfill hanya boleh memakai provenance yang dapat dibuktikan dan policy instalasi yang berlaku |
| Claim evidence identitas pada instalasi yang memang mensyaratkannya | Evidence generik tetap di Restricted Evidence, terikat pada peserta+Booking+slot yang tepat; tidak aktif pada checkout NUN V1 dan tidak dapat dialihkan ke MediaAsset |
| Request/Offer legacy dibuat, dibaca, diterima/ditolak | Legacy/deferred; tidak termasuk acceptance NUN V1. Bila persistence historis diuji, cookie `PublicPrivateTripRequestAccessGrant` harus scope satu Request dan tidak memberi akses lintas Request. |
| Admin menutup PrivateTripRequest legacy | Legacy/deferred; bukan endpoint atau acceptance V1. Bila persistence historis diuji, status/actor/reason tetap mengikuti legacy schema guard |
| Request close/cancel berhadapan dengan Offer acceptance atau mutasi Offer (legacy/deferred; bukan V1 acceptance) | Jika persistence historis diuji, parent Request lock menserialisasi; tidak ada customer workflow V1 untuk skenario ini |
| Request legacy ditutup saat memiliki access grant dan Offer DRAFT/SENT | Legacy/deferred; bukan V1 workflow. Jika diuji sebagai historical persistence, closure/revocation/withdrawal harus atomik |
| Close PrivateTripRequest legacy di-replay dengan Idempotency-Key atau expectedUpdatedAt stale | Legacy/deferred; bukan V1 endpoint atau acceptance. Jika historical path diuji, idempotency/optimistic version tetap dijaga |
| Nominal/tahap pembayaran tidak cocok atau dana diterima di luar kewajiban | Receipt tercatat sebagai PaymentException; tidak membuat PaymentTransaction atau mengonfirmasi Booking otomatis; resolusi Admin diaudit dan idempoten |
| Receipt berasal dari webhook dengan signature valid atau rekonsiliasi bank/provider yang diverifikasi Admin | Sumber tidak tepercaya ditolak; browser/client tidak dapat membuat fakta penerimaan dana |
| Provider mengirim event/reference yang sama berulang atau paralel | UNIQUE provider event/reference dan idempotency mencegah PaymentException duplikat |
| Receipt underpayment, overpayment, tahap/referensi tidak cocok | PaymentException dicatat; tidak membuat PaymentTransaction, tidak melunasi obligation, dan tidak mengonfirmasi Booking otomatis |
| Beberapa receipt exception digabung untuk memenuhi satu tahap | Hanya total tepat sebesar nominal tahap dapat diaplikasikan; satu PaymentTransaction agregat dibuat atomik bersama alokasi peserta dan seluruh aplikasi receipt |
| Jumlah aplikasi pada satu PaymentException melampaui received_amount | Transaksi ditolak; total aplikasi per receipt tidak pernah melebihi dana diterima |
| Total aplikasi ke PaymentTransaction kurang/lebih dari amount transaksi | Commit ditolak; total aplikasi per transaksi harus sama persis dengan nominal transaksi |
| Callback diterima terlambat dengan provider timestamp sebelum/selepas validUntil | Klasifikasi menggunakan timestamp provider terautentikasi, bukan waktu callback diterima atau waktu dari browser |
| Receipt untuk Booking EXPIRED/CANCELLED atau alokasi kapasitas RELEASED | Tidak ada reaktivasi/aplikasi otomatis; pemulihan hanya melalui use case Admin yang memeriksa dan mengalokasikan kapasitas secara atomik |
| Admin menyelesaikan RETURN_FUNDS | Wajib payout reference, resolved amount, reason, actor, dan proof REFUND_PROOF + RESTRICTED melalui upload intent yang terikat pada PaymentExceptionReturnPayoutAttempt sukses milik PaymentException yang sama; claim intent, finalisasi attempt, resolution, dan AuditEvent atomik; proof read terpisah dan teraudit |
| Admin menutup receipt CLOSE_DUPLICATE atau CLOSE_INVALID | Penutupan hanya diterima bila tidak ada dana baru yang harus diakui; resolution menyimpan resolved_amount = 0 serta payout_attempt_id, payout_reference, dan proof_media_asset_id NULL; tidak membuat transaksi pembayaran atau payout dan tidak menjadi reconciliation cash source |
| Resolusi/aplikasi receipt diulang, dikoreksi, atau dilakukan dua Admin bersamaan | Idempotency, lock order, fresh step-up, dan audit ditegakkan; ledger receipt/resolution append-only, koreksi membuat row baru |
| Actor tanpa permission/scope mencoba membaca atau menyelesaikan exception; response memuat data peserta | Ditolak sesuai scope; exception tidak menyimpan PII peserta dan response memask/membatasi field sensitif |
| Satu receipt exception diaplikasikan sebagian ke tahap lalu sisa dana dikembalikan, atau beberapa resolusi RETURN_FUNDS dibuat | Total kumulatif aplikasi + RETURN_FUNDS tidak melebihi `received_amount`; setiap operasi mengunci exception dan menolak over-disposition |
| Aplikasi/resolusi receipt yang sama di-replay atau dua Admin memproses sisa dana secara bersamaan | Idempotency/unique source reference dan lock exception mencegah double-apply/double-return; ledger tetap append-only |
| RETURN_FUNDS baru difinalisasi setelah transfer sukses | PaymentExceptionResolution menjadi canonical cash-out fact hanya setelah successful completion; proof intent terikat pada PaymentExceptionReturnPayoutAttempt yang sama dan attempt harus dimiliki exception tersebut; pending/failed attempt tidak dihitung |
| Transfer RETURN_FUNDS gagal lalu dicoba ulang | Setiap attempt immutable, retry memakai attempt_number baru, tidak membuat resolution/cash-out ganda |
| Reconciliation memilih PaymentException RETURN_FUNDS | Hanya finalized RETURN_FUNDS resolution dapat dipilih sebagai typed source; exception receipt/attempt ditolak |
| Transfer RETURN_FUNDS belum dapat dipastikan setelah attempt dibuat | Admin dapat mengubah PENDING → UNKNOWN dengan reason, fresh step-up, dan Idempotency-Key; tidak ada resolution/cash-out; retry diblokir sampai hasil eksternal diverifikasi |
| Client mencoba menyelesaikan RETURN_FUNDS dengan proofMediaAssetId langsung, intent milik exception lain, intent expired/unclean, atau intent telah di-claim | Request tanpa uploadIntentId valid ditolak; server hanya claim satu CLEAN/RESTRICTED REFUND_PROOF intent yang terikat ke attempt dan exception yang sama; claim + resolution + success atomik/idempoten |
| Dua submission mencoba recognized transaction untuk stage yang sama | Hanya satu transaksi stage diakui |
| FULL bersamaan dengan DEPOSIT/BALANCE | Kombinasi tidak valid ditolak |
| Booking grup 12 peserta memiliki satu PaymentObligation; DP agregat tepat 50% diverifikasi | Satu kewajiban dan transaksi provider tetap agregat per Booking; setiap transaksi yang diakui memiliki ledger alokasi nominal per peserta yang jumlahnya sama persis dengan transaksi sumber; Booking `CONFIRMED`, PaymentObligation `PARTIALLY_PAID` |
| FULL/DEPOSIT/BALANCE terverifikasi pada Booking multi-peserta | Satu allocation per peserta per PaymentTransaction; jumlah seluruh allocation sama persis dengan nominal transaksi sumber; tidak ada provider transaction per peserta |
| POST payment-attempt dengan Idempotency-Key sama dan payload sama | Attempt/order reference/token yang sama direplay; Idempotency-Key sama dengan stage/Booking berbeda ditolak; PENDING/UNKNOWN/CREATING memblokir attempt payable kedua |
| Snap create ditolak sebelum request provider karena config/input lokal invalid | Attempt menjadi FAILED, tidak dianggap pembayaran, dan retry hanya dapat dibuat dengan Idempotency-Key baru setelah penyebab diperbaiki |
| Snap create outcome tidak diketahui karena timeout/response ambigu | Attempt menjadi UNKNOWN; tidak ada attempt payable kedua; Admin hanya dapat Get Status dengan permission per-user, reason, Idempotency-Key, dan AuditEvent |
| Webhook Midtrans signature/merchant tidak valid | HTTP ditolak, Security AuditEvent dicatat, tidak ada PaymentTransaction/PaymentException/Booking confirmation |
| Webhook valid berulang atau concurrent untuk event provider yang sama | Transaction-scoped advisory lock menserialisasi event key sebelum idempotency lookup; satu hasil idempotensi; tidak ada PaymentTransaction/alokasi/konfirmasi ganda |
| Provider event key sama tetapi normalized payload berbeda | Ditolak sebagai idempotency conflict dan tidak mengubah PaymentAttempt/Booking/ledger |
| Midtrans settlement atau capture fraud_status=accept dengan order/amount/currency/stage cocok | Satu PaymentTransaction append-only, unique provider transaction reference, participant allocations exact-total, PaymentObligation dihitung ulang, Booking dikonfirmasi atomik hanya untuk FULL/DEPOSIT |
| Midtrans capture fraud_status=challenge atau status pending/authorize | PaymentAttempt tetap PENDING; tidak membuat PaymentTransaction dan Booking tidak dikonfirmasi |
| Midtrans amount/currency/order/stage mismatch atau provider reversal | PaymentException/reconciliation; tidak membuat PaymentTransaction atau mengubah Booking menjadi CONFIRMED |
| Provider transaction_time melewati providerExpiresAt terverifikasi | PaymentException; Booking PENDING_PAYMENT menjadi EXPIRED, CapacityAllocation dilepas satu kali, tidak ada auto-confirm atau reactivation |
| Midtrans expiry callback diverifikasi | PaymentAttempt EXPIRED dan Booking PENDING_PAYMENT → EXPIRED + CapacityAllocation RELEASED atomik; callback duplikat tidak melepas kapasitas dua kali |
| Timestamp Midtrans format YYYY-MM-DD HH:mm:ss | Diinterpretasikan sebagai GMT+7 sebelum disimpan/dibandingkan; tidak bergantung timezone host API |
| Snap token dibaca Booker | Hanya melalui booking access grant dan respons private, no-store; token dihapus dari provider display/idempotency snapshot saat attempt terminal |
| Admin Get Status reconciliation | payment.attempt.reconcile wajib explicit per-user grant; reason 8–500, Idempotency-Key, Booking resource scope, AuditEvent; tidak ada role-wide ADMIN mapping |
| Origin exemption webhook | Hanya exact POST /api/v1/public/payments/midtrans/notifications; GET, trailing slash, dan route POST lain tetap ditolak bila Origin tidak diizinkan |
| CTA detail produk menuju checkout | `/checkout?product={slug}&package={pricePackageId}` memuat produk/paket yang benar dan hanya Departure yang published, ON, dalam booking window, eligible tier, dan punya Meeting Point tersedia |
| Checkout context dibuat | Server menerbitkan slot peserta dan cookie HttpOnly; client memakai slot IDs tepat, CSRF context, dan tidak menyimpan token di URL/localStorage |
| Form peserta WNI-only | Teks attestation persis `NUN_WNI_GROUP_DATA_V1` dan link Privacy Notice published ditampilkan; umur minimal 17, NIK 16 digit, alamat hanya bila policy REQUIRED, hikingBookingCode opsional, tanpa unggahan KTP |
| Add-on checkout | PER_PARTICIPANT menerima quantity 1..participantCount tanpa memilih nama; PER_BOOKING quantity satu; PER_UNIT/PER_GUIDE mengikuti batas Admin; subtotal hanya estimasi client dan total otoritatif dari server |
| Booking submit berhasil | POST membawa slot IDs, paymentPlan FULL atau DEPOSIT_AND_BALANCE, add-ons, dan Idempotency-Key; `meta.csrfToken` booking grant menggantikan token checkout dalam memori; route `/booking/{reference}` dibuka |
| Booking submit outcome tidak diketahui | Form tidak mengizinkan edit/back/new context; retry menggunakan Idempotency-Key dan payload yang sama; tidak membuat Booking duplikat |
| Refresh halaman status pembayaran | GET payment-instructions mengirim `meta.csrfToken` baru untuk booking cookie; POST attempt berikutnya berhasil CSRF check tanpa perlu cookie dibaca JavaScript |
| Payment status page | Tanpa cookie grant tampilkan akses ditolak yang aman; dengan cookie tampilkan status agregat saja tanpa NIK/alamat/catatan kesehatan; route `check-order` tidak mencari Booking berdasarkan reference |
| Midtrans Snap frontend | Hanya official sandbox/production host dan Client Key publik dimuat; Server Key/Signature Secret Key tidak ada di bundle; Snap callback hanya memicu refresh, bukan konfirmasi Booking |
| UNKNOWN payment attempt pada UI | Tidak ada tombol bayar ulang; hanya status menunggu dan refresh; retry baru muncul setelah status terminal yang diizinkan server |
| Provider event idempotency collision | Identitas event mengikat order_id + transaction_id + transaction_status + status_code; event identik idempotent; transaction_id sama pada order berbeda membuka PaymentException dan tidak membuat PaymentTransaction kedua |
| Midtrans Get Status 404 recovery | UNKNOWN tanpa Snap token → FAILED/retry aman; UNKNOWN dengan Snap token tersimpan → PENDING; CREATING tanpa token hanya FAILED setelah 30 detik dan Get Status 404; status lain tidak diubah hanya karena 404 |
| Capture fraud challenge | `capture + fraud_status=challenge` tetap PENDING tanpa PaymentTransaction; `capture + fraud_status=deny` menjadi DENIED; hanya capture accept/settlement yang memenuhi validasi final dapat diakui |
| DP dan BALANCE dialokasikan berdasarkan price snapshot peserta | Porsi setiap tahap mengikuti komponen harga yang berlaku; tidak memakai harga katalog terkini atau identitas pengirim dana |
| Pembagian menghasilkan sisa pembulatan minor-unit | Largest-remainder dan tie-breaker stabil berdasarkan BookingParticipant.id menghasilkan hasil deterministik; total tetap sama dengan transaksi sumber |
| Add-on/komponen bersama berada pada level Booking | Komponen peserta langsung ke peserta terkait; komponen bersama dibagi proporsional terhadap subtotal peserta sebelum pembulatan; total konservatif |
| Allocation menunjuk peserta, Booking, atau transaksi/currency yang tidak cocok | FK komposit dan validasi transaksi menolak cross-Booking/cross-participant/cross-currency; response tidak mengungkap NIK atau identitas pengirim |
| Read allocation untuk Admin berizin | Menampilkan paid-share, remaining, adjustment net, dan sumber transaksi sesuai scope; tidak menampilkan NIK atau bukti privat secara default |
| Belum ada pembayaran, DP terverifikasi, FULL terverifikasi, dan pelunasan BALANCE | PaymentObligation diturunkan menjadi `UNPAID` / `PARTIALLY_PAID` / `PAID` terhadap gross amount_due; lifecycle Booking tetap terpisah; collectibleBalance dihitung dari remainingAmount peserta ACTIVE dan jatuh tempo H-3 |
| Semua peserta ACTIVE tanpa cancellation/forfeiture | collectibleBalance sama dengan gross amount_due dikurangi DP/recognized payments; BALANCE tepat sama dengan collectibleBalance |
| H-3 worker menemukan peserta ACTIVE dengan remainingAmount > 0 | Hanya peserta tersebut menjadi FORFEITED; paid-share hangus tanpa refund, unpaid remainder tidak lagi ditagih, peserta yang telah lunas tetap ACTIVE; assignment dan capacity membership peserta FORFEITED dilepas atomik, satu slot kembali ke kapasitas Departure, peserta lain tetap ACTIVE, dan booking window tidak dibuka kembali |
| H-7 sampai H-3 untuk Booking baru | Checkout hanya menawarkan FULL 100%; backend menolak DEPOSIT_AND_BALANCE. H-7 adalah tanggal warning/reminder, bukan tanggal forfeiture |
| Existing DP participant pada H-3 | Timestamp penerimaan provider terautentikasi sampai H-3 23.59.59.999 WIB diterima walaupun callback tiba kemudian; H-2 00.00 WIB mulai worker forfeiture setelah provider reconciliation |
| Booking baru pada H-2 atau lebih dekat | Checkout/API menolak booking normal walaupun kapasitas Departure masih tersedia |
| Departure capacity | Semua Departure V1 memakai satu slot per peserta untuk Open Trip dan Private Trip; GROUP legacy tidak dapat dipakai untuk Departure V1 baru |
| Departure jumlah peserta di bawah ekspektasi Owner | Sistem tetap menampilkan jumlah peserta/slot; tidak menetapkan minimum peserta, auto-cancel, atau keputusan keberangkatan |
| Finance outstanding dan instruksi BALANCE setelah ada peserta FORFEITED | Keduanya memakai SUM(remainingAmount) peserta ACTIVE, bukan gross amount_due minus total transaksi; gross snapshot dan recognized cash tidak diubah |
| Peserta CANCELLED sebelum H-3 masih memiliki unpaid remainingAmount | Unpaid share langsung dikeluarkan dari collectibleBalance; tidak ditagihkan atau dialihkan ke peserta ACTIVE lain; gross amount_due dan transaksi historis tidak berubah; instruksi BALANCE stale direvoke/supersede secara atomik |
| Peserta CANCELLED memiliki paid-share dan pembatalan terjadi pada rentang refund H-14+, H-13..H-7, atau di bawah H-7 | Refund dihitung dari paid-share peserta terkait sesuai policy snapshot: 100%, 50%, atau 0%; tidak menggunakan total Booking |
| Peserta membatalkan pada H-3 atau lebih dekat dengan unpaid remainingAmount | Tidak ada refund; unpaid remainder tidak ditagih; slot hangus; peserta lain tetap mengikuti kewajiban masing-masing |
| Race keputusan cancellation peserta vs callback Midtrans BALANCE | Keduanya lock Departure → Booking → PaymentObligation dan revalidate. Jika cancellation commit lebih dulu, collectibleBalance dihitung ulang, instruksi lama direvoke/supersede, callback nominal/stage lama tidak diakui sebagai BALANCE PaymentTransaction dan masuk PaymentException/reconciliation. Jika callback commit lebih dulu dengan nominal yang masih sah, transaksi dan immutable participant allocations commit atomik; keputusan cancellation berikutnya menghitung paid-share/refund ceiling dari ledger terbaru. Tidak ada double collection, stale-instruction acceptance, atau perubahan gross obligation |
| DEPOSIT_AND_BALANCE hanya menerima nominal di sisi server tepat 50%; client tidak boleh mengirim persentase/nominal DP | 50.00% diterima; 49.99%, 50.01%, 99.99%, 100%, dan NULL ditolak; FULL hanya valid dengan deposit_amount NULL |
| Dua refund approval bersamaan | Total komitmen tidak melebihi sumber dana |
| Adjustment batch memindahkan alokasi antar peserta | Batch append-only, satu Booking/transaksi/currency, minimal dua peserta, source reference/reason/actor sama, dan SUM(amount_delta)=0 |
| Adjustment memakai allocation dari Booking/peserta/transaksi/currency lain | FK komposit menolak tuple sumber yang tidak cocok; tidak ada row parsial |
| Adjustment membuat saldo net peserta negatif atau total allocation berubah | Ditolak; saldo setiap peserta nonnegatif dan total net allocation tetap sama dengan transaksi sumber |
| Adjustment mengurangi allocation di bawah source_amount Refund aktif | Ditolak bila net allocation menjadi lebih kecil daripada source commitment Refund REQUESTED/APPROVED/PROCESSING/PAID untuk peserta/transaksi yang sama |
| Adjustment bersamaan dengan Refund approval terhadap allocation yang sama | Kedua use case memakai lock order kanonis PaymentObligation → PaymentTransaction → allocation → Refund → Refund source → adjustment; satu transaksi menang, transaksi lain menghitung ulang reservation dan ditolak bila ceiling/backing tidak cukup |
| Adjustment di-replay atau key sama dipakai dengan payload berbeda | Key/payload sama idempoten; payload berbeda konflik; ledger adjustment lama tidak diubah atau dihapus |
| Admin membuat Refund dari pembatalan peserta | Satu Refund REQUESTED dibuat untuk BookingParticipant yang tepat; tidak ada endpoint/form refund publik; peserta lain tidak berubah |
| Finance report export create/status/download | Create memakai `finance.report.export` + MFA step-up 300 detik + reason 8–500 karakter; status memakai `finance.report.export`; download memakai `finance.report.download` + MFA step-up 300 detik + reason; setiap create/download tercatat AuditEvent, requester lain tidak dapat membaca job, artefak privat kedaluwarsa setelah 24 jam |
| Request mengirim transaksi sumber yang tidak memiliki alokasi untuk peserta Refund | Ditolak; semua sumber wajib memiliki PaymentTransactionParticipantAllocation untuk peserta yang sama |
| Policy evaluation saat cancellation pada H-14+, H-13..H-7, atau H-6..H-0 | Eligible amount masing-masing 100%, 50%, atau 0% dari paid-share peserta; harga Booking bukan basis penghitungan; hanya hasil eligible > 0 yang dapat membuat Refund/source reservation |
| Refund 50% dibuat terhadap paid-share peserta pada H-13..H-7 | requested/eligible amount tepat 50% dari paid-share peserta, tidak melebihi refundable ceiling; ini partial paid-share yang ditentukan policy, bukan partial approval discretionary Admin |
| Refund memakai sumber DP dan BALANCE untuk peserta yang sama | Kedua transaksi dapat menjadi sumber; transaksi peserta lain atau Booking lain ditolak |
| Dua Refund/approval memakai source allocation peserta yang sama | source_amount kumulatif tidak melebihi sisa refundable share allocation; lock sumber mencegah over-commit |
| Refund approval menggunakan mata uang atau Booking/obligation yang tidak cocok | Ditolak oleh validasi komposit; tidak ada komitmen parsial |
| Dua approval Refund berjalan bersamaan pada obligation/source yang sama | Lock order kanonis dan ceiling atomik mencegah total komitmen melampaui pembayaran bersih dan paid-share peserta |
| Admin mencoba menyetujui nominal di bawah/di atas nominal eligible hasil policy atau ceiling | Ditolak; API tidak menerima approvedAmount; saat APPROVED approved_amount wajib sama persis dengan requested_amount hasil policy dan source reservation |
| Refund ditolak oleh Admin | Status REJECTED dan alasan/aktor tercatat; source reservation dilepas atomik; tidak ada payout attempt atau payout |
| Admin membuat payout attempt | intendedAmount harus sama persis dengan approved_amount; attempt baru memakai attempt_number unik dan external reference terikat |
| Admin membuat proof upload intent untuk attempt tertentu | Idempotency-Key mengembalikan resource intent yang sama; purpose REFUND_PROOF + RESTRICTED, attempt binding tepat, upload capability berumur pendek, tidak ada asset reuse lintas attempt |
| Proof upload diselesaikan | Storage object diverifikasi berdasarkan MIME/size/checksum dan pinned version; upload intent menjadi UPLOADED; payout tetap PROCESSING sampai scan CLEAN dan complete payout |
| RefundPayout insert dengan amount/currency berbeda dari approved_amount atau tanpa proof clean restricted yang terikat pada attempt aktif | Database guard menolak; tidak ada payout atau status PAID parsial |
| Refund status lifecycle | APPROVED→PROCESSING hanya dengan satu attempt PENDING/UNKNOWN; PROCESSING→APPROVED hanya setelah attempt FAILED tanpa payout; PROCESSING→PAID hanya dengan satu RefundPayout exact amount + attempt SUCCEEDED; PAID terminal |
| Refund payout behavior SQL test | `refund_payout_lifecycle_behavior.sql` memverifikasi permission tanpa role-wide grant, proof source binding dan auto-claim, exact amount, one-success, PENDING/UNKNOWN success, retry setelah FAILED, dan PAID terminal |
| RefundPayoutService unit tests | Mencakup create attempt exact approved amount, amount mismatch fail-closed, proof intent idempotent dan source-bound, UNKNOWN menahan PROCESSING, SUCCEEDED hanya dengan clean restricted proof, UNKNOWN wajib external verification, dan FAILED mengembalikan Refund ke APPROVED |


| Upload bukti payout dilakukan untuk attempt tertentu | Upload intent REFUND_PROOF + RESTRICTED terikat pada attempt itu, one-time claim; tidak dapat dipakai oleh attempt/Refund lain |
| Payout attempt diselesaikan sukses dengan nominal berbeda atau tanpa payout reference/proof | Ditolak; amount harus sama dengan intendedAmount dan approved_amount, serta bukti dan payout reference wajib |
| Payout attempt gagal lalu Admin melakukan retry | Attempt gagal tetap tercatat dan bukan uang keluar; retry membuat attempt_number baru, tidak mengubah attempt lama; hanya setelah status FAILED |
| Provider timeout/hasil transfer tidak pasti | Attempt menjadi UNKNOWN; Refund tetap PROCESSING; retry baru ditolak sampai hasil eksternal dipastikan SUCCEEDED atau FAILED |
| Payout sukses dicatat atau completion sukses di-replay | Refund menjadi PAID hanya dengan satu payout tepat approved_amount; replay tidak membuat payout kedua |
| Actor membaca binary proof payout tanpa permission/scope/step-up/reason | Ditolak; pembacaan binary tercatat di AuditEvent dan metadata read tidak memberi binary access |
| Dua payout attempt berbeda untuk Refund yang sama menyelesaikan transfer sukses secara bersamaan atau payout sukses kedua diinsert | Hanya satu RefundPayout canonical dapat tercatat; UNIQUE (`refund_id`) menolak payout kedua; partial UNIQUE menahan satu attempt PENDING/UNKNOWN. Transfer tambahan yang terkonfirmasi ditutup sebagai EXTERNAL_DUPLICATE melalui RefundPayoutException VERIFIED, bukan dipalsukan sebagai FAILED/SUCCEEDED canonical |
| Refund berstatus REQUESTED dibatalkan/ditolak ketika ada operasi adjustment menunggu lock | Satu lock order menserialisasi perubahan; terminal REJECTED/CANCELLED melepas source reservation atomik dan adjustment menghitung ulang ceiling setelah lock diperoleh |
| Transfer eksternal tambahan terbukti sukses setelah RefundPayout canonical sudah tercatat | Satu RefundPayout tetap canonical; attempt terkait menjadi EXTERNAL_DUPLICATE dan RefundPayoutException VERIFIED mencatat amount/reference/time/proof; Refund tetap PAID; exceptional cash-out dihitung terpisah |
| Admin mencoba verifikasi payout exception tanpa proof REFUND_PROOF atau verifikasi bank/provider yang dapat dibuktikan | Ditolak; PENDING_REVIEW/REJECTED bukan cash-out dan tidak dapat dipilih sebagai reconciliation source |
| Duplicate provider/account/reference tuple, concurrent verification, atau replay payout exception | UNIQUE reference/attempt, row lock, Idempotency-Key, dan AuditEvent memastikan satu exception immutable; tidak ada double count atau RefundPayout kedua |
| Admin mencoba mengurangi/menaikkan nominal eligible saat approve | Request tidak menerima approvedAmount; APPROVED hanya menyimpan nilai hasil policy snapshot yang sama dengan requested_amount/source reservation; REJECTED melepas reservation atomik |
| Policy snapshot menghasilkan refund 0% pada H-1 sampai H-6 | Tidak dibuat Refund dengan nominal nol, payout attempt, atau source reservation; cancellation tetap tercatat dan hak refund = 0 |
| Policy boundary calculation pada H-14, H-13, H-7, H-6, H-1, dan H-0 | H-14=100%; H-13=50%; H-7=50%; H-6=0%; H-1=0%; H-0=0%; days_before_departure memakai selisih tanggal kalender lokal DATE(departure_at AT TIME ZONE policy_timezone) - DATE(cancellation_effective_at AT TIME ZONE policy_timezone), bukan pembagian elapsed hours/24; uji timestamp dekat tengah malam dan timezone yang berbeda; snapshot immutable terhadap perubahan policy/jadwal berikutnya |
| Refund calculation snapshot provenance/ownership dan pembulatan Rupiah bulat | Snapshot wajib mengikat policy version, Booking, peserta, Departure, departure/cancellation timestamp, timezone, calendar-days-before-departure, percentage, paid-share, eligible amount dan currency; eligible_amount harus sama dengan ROUND(paid_share_amount * refund_percentage / 100, 0) PostgreSQL NUMERIC; uji paid-share Rp1 × 50% = Rp1, Rp2 × 50% = Rp1, dan Rp3 × 50% = Rp2; mismatch ownership, manual edit, policy version drift, atau eligible amount yang tidak cocok ditolak; 0% evaluation tidak membuat Refund/sumber/payout |
| Dua worker/call melepas allocation sama | Counter berkurang satu kali |
| Dua Booking berebut slot terakhir Departure tujuan | Hanya satu sukses; source allocation tidak hilang bila gagal |
| Dua worker claim Outbox row sama | Satu lease aktif; redelivery aman |
| Create Legal Hold dan worker due berlomba untuk RetentionSubject sama | Keduanya mengunci subject dengan urutan konsisten; jika hold commit dahulu, DB deletion no-op; jika destructive DB commit dahulu, hold menghentikan propagation eksternal tersisa |
| Close Legal Hold dan worker due berlomba | Close dan worker diserialisasi oleh RetentionSubject; worker melihat OPEN atau CLOSED secara konsisten; tidak ada deletion setelah hold menang |
| Hold dibuat setelah DB mutation + Outbox commit tetapi sebelum object/index/cache target diproses | Consumer recheck hold dan menahan target tersisa; assignment ON_HOLD, tidak COMPLETED |
| Satu LegalHoldCase menautkan beberapa RetentionSubject sementara case lain/worker berjalan | Semua subject dikunci UUID menaik sebelum link write; tidak deadlock akibat urutan berbeda; batch atomic |
| External target sukses lalu consumer crash sebelum ack; hold dibuat sebelum retry | Retry idempoten tidak mengulang efek; target sukses tetap tercatat; hold menghentikan target yang belum sukses |

| Dua request memakai TOTP counter sama | Hanya satu diterima |
| Dua request memakai recovery code sama | Hanya satu mengonsumsi code |
| Dua reconciliation memperebutkan ceiling sumber | Ceiling tidak terlampaui |
| Dua request same key/same payload bersamaan (idempotency) | Satu business effect; response konsisten |

### 5.1 Kriteria penerimaan Booking, PRE_TRIP, dan roster Departure

Bagian ini memuat skenario penerimaan terperinci per workstream. Suite tersebut melengkapi pengujian konkurensi §5 dan tidak menyatakan kode pengujian yang dapat dijalankan telah dijalankan.

### Skenario penerimaan checkout publik

Kelulusan migration dan persistence untuk penghapusan unggahan KTP dan pembatasan satu payout sukses per Refund tidak menggantikan kriteria penerimaan runtime checkout. Sebelum rilis runtime Booking, jalankan pengujian PostgreSQL/API/keamanan berikut. Pengujian ini tidak mencakup upload KTP atau bukti pembayaran pelanggan; pengujian Media Runtime dan proof finansial berada pada suite isolasi tujuan media/Payment terpisah.

- Context checkout V1 harus terikat pada Departure untuk Open Trip maupun Private Trip katalog; context expired/revoked/completed, cookie salah, Origin/CSRF salah, dan slot lintas context ditolak. PrivateTripRequest/Offer acceptance tetap legacy/deferred dan tidak menjadi jalur checkout V1.
- Slot peserta duplikat/hilang, urutan kartu UI berubah, jumlah slot tidak sama dengan `participantCount`, atau peserta wajib tidak lengkap harus ditolak sebelum commit.
- Satu Booker-level attestation `NUN_WNI_GROUP_DATA_V1` wajib mencakup deklarasi WNI seluruh peserta, kebenaran data rombongan, dan versi Privacy Notice yang ditampilkan; versi hilang/lama/unknown ditolak. Ini deklarasi Booker, bukan bukti verifikasi kewarganegaraan. Tidak ada attestation individual, guardian flow, OTP, participant self-confirmation, atau intake link.
- NIK harus berupa string 16 digit sebelum enkripsi; NIK plaintext tidak boleh muncul pada database, log, audit, APM, atau error response. Nomor telepon dinormalisasi dan tanggal lahir disimpan sebagai date-only.
- Usia minimal 17 tahun dihitung oleh backend pada waktu checkout; gender menggunakan controlled code `MALE`/`FEMALE`; field alamat selalu tersedia dan wajib hanya bila published Trip snapshot menyatakan `participantRequirements.registeredAddressRequired=true`. Jika false, alamat opsional dan ciphertext disimpan NULL bila tidak dikirim. Validasi otoritatif tetap berada di backend.
- Kewajiban alamat tidak berasal dari Destination dan tidak memengaruhi publish gate. `participantRequirements.registeredAddressRequired` disalin ke immutable published Trip snapshot; perubahan pengaturan membuat draft revision baru dan berlaku hanya setelah publish. Booking/snapshot lama tidak berubah.
- Booking intake version 2: alamat wajib untuk setiap peserta hanya jika published Trip snapshot menetapkan `participantRequirements.registeredAddressRequired=true`; jika false, alamat opsional. Snapshot kebutuhan peserta yang malformed atau tidak tersedia ditolak sebelum commit.
- PostgreSQL deferred completeness guard mempertahankan aturan alamat wajib historis untuk intake version 1 dan menerapkan aturan per Trip dari `BookingPriceSnapshot.snapshot_data.sourceSnapshot.travelProduct.participantRequirements` untuk intake version 2.
- Checkout NUN V1 tidak membuat upload intent, temporary upload, `KTP_FRONT`, `RestrictedEvidenceRecord` identitas, scanner job, atau `PAYMENT_PROOF`. Endpoint/payload yang mencoba mengaitkan bukti identitas atau bukti pembayaran pelanggan harus ditolak atau tidak tersedia.
- Booking, Booker, peserta, snapshot harga/terms/refund policy, CapacityAllocation, PaymentObligation, checkout context completion, PublicBookingAccessGrant, history, audit, Outbox, dan idempotency harus commit atomik.
- Dua request checkout bersamaan dengan idempotency key/payload yang sama hanya membuat satu Booking dan satu alokasi kapasitas; key sama dengan payload berbeda menghasilkan conflict. Retry setelah response hilang mengembalikan hasil pertama.
- Private Trip katalog publik memakai checkout context yang terikat pada Departure dan jumlah peserta, lalu memilih PricePackage tier yang sesuai; dua checkout bersamaan tetap mengikuti idempotency dan alokasi kapasitas Booking standar. Penerimaan Offer tetap legacy/deferred.
- Rollback setelah penulisan peserta, allocation, PaymentObligation, BookingStatusHistory, grant, audit/Outbox, atau idempotency tidak boleh meninggalkan state parsial, attendance row, atau evidence/upload identitas.
- Baris legacy intake version 0 tetap dapat dibaca tanpa backfill PII rekaan; Booking V1 baru wajib menggunakan intake version 1 dan seluruh field peserta wajib yang telah disepakati.
### Batas Operasional PRE_TRIP

Skenario checklist persiapan PRE_TRIP tidak lagi berlaku. V1 tidak memiliki DeparturePreparation, CRUD checklist PRE_TRIP, readiness state, evidence center, atau gerbang readiness wajib.

| Lapisan | Hasil yang diharapkan |
|---|---|
| API + integrasi | TripExecution dapat dimulai tanpa record Preparation/READY PRE_TRIP |
| API/keamanan | Tidak tersedia route untuk membuat, membaca, memperbarui, menyatakan ready, atau membuka kembali Preparation |
| API + PostgreSQL | ChecklistRecord eksekusi hanya digunakan untuk ON_TRIP/POST_TRIP; panduan perlengkapan PRE_TRIP tetap menjadi konten editorial CMS |
| Keamanan/API | Jika diaktifkan oleh policy instalasi, Restricted Evidence menggunakan storage dan permission terpisah; checkout NUN V1 tidak mengunggah KTP/evidence identitas dan evidence tidak dapat diakses melalui CMS Media |

### Roster kru Departure sederhana

Skenario lifecycle penugasan kru planned/actual, penegakan overlap/buffer, katalog role, dan handoff atomik tidak termasuk V1.

| Lapisan | Hasil yang diharapkan |
|---|---|
| API + otorisasi | Admin hanya dapat membaca roster pada tenant/Departure yang berada dalam cakupan izinnya |
| API + PostgreSQL | CrewProfile aktif dan role label yang tidak kosong menghasilkan satu entri roster Departure |
| API + audit | Perubahan/penghapusan oleh aktor berizin tersimpan dan tercatat dalam audit administratif; tidak ada state machine lifecycle assignment |
| API + PostgreSQL | CrewProfile nonaktif tidak dapat ditambahkan ke roster |
| API/keamanan | Response roster tidak pernah mengekspos phone_private; akses kontak privat memerlukan otorisasi dan audit terpisah |
| API + PostgreSQL | Departure History menyimpan snapshot display name/role label; roster kosong/belum dikonfirmasi tidak menghalangi TripExecution dan tidak ada handoff otomatis |
| API + PostgreSQL | Update tanpa `expectedVersion` ditolak; versi stale menghasilkan konflik tanpa menimpa perubahan terbaru; versi sukses bertambah tepat satu |
| API + PostgreSQL | Replay Idempotency-Key/payload sama untuk POST/PUT/DELETE tidak menggandakan efek atau AuditEvent; key sama dengan payload berbeda menghasilkan conflict; update tetap memeriksa `expectedVersion` |
| API/keamanan | NUN V1 memakai database terisolasi per instalasi; permission bersifat installation-scoped, tanpa per-user Departure ACL. Semua read/mutation wajib mengikat `departureId` secara eksplisit; update/delete juga mengikat `entryId` pada Departure yang sama. Unknown Departure atau entry lintas-Departure ditolak. |
| PostgreSQL concurrency | Normalisasi `lower(btrim(roleLabel))` mencegah entri aktif duplikat; penambahan/pergantian profil mengunci dan memvalidasi CrewProfile ACTIVE sehingga race deactivation tidak menghasilkan assignment invalid |
| API + PostgreSQL concurrency | Deaktivasi CrewProfile ditolak dengan `CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES` selama masih ada roster aktif; setelah Admin menghapus seluruh entri, deactivation dapat commit; race add/change roster vs deactivate diserialisasi oleh lock CrewProfile dan tidak meninggalkan referensi aktif ke profil nonaktif |

### Skenario penerimaan siklus hidup administrasi CrewProfile

| Area | Acceptance criteria |
|---|---|
| API + PostgreSQL | Create/update/deactivate require installation-scoped `crew.manage` and `Idempotency-Key`; update additionally requires `expectedVersion`; exact replay returns first result without duplicate AuditEvent; same key/different payload conflicts; stale version conflicts without overwriting latest profile; unknown profile IDs are denied |
| API/keamanan | `GET /admin/crew` and roster responses mask/omit `phonePrivate`; only `GET /admin/crew/{crewProfileId}/private-contact` with installation-scoped `crew.pii.read`, exact `departureId`, reason, and active `DepartureCrewRosterEntry` for that Departure may return private phone; access writes AuditEvent; deny missing permission/reason, inactive/no roster link, or mismatched Departure |

## 6. Rangkaian pengujian autentikasi dan otorisasi

### 6.1 Kriteria penerimaan login, tantangan MFA, pemulihan, logout, dan pengguna aktif

#### Login
- **Kredensial aktif:** User ACTIVE dengan kredensial valid memperoleh session di sisi server dan cookie HttpOnly; token tidak berada pada response body, URL, atau log.
- **Kredensial tidak valid:** password salah atau akun tidak ditemukan menghasilkan response generik yang tidak mengungkap keberadaan akun; tidak ada session baru.
- **Akun nonaktif:** INVITED, SUSPENDED, DISABLED, atau status tidak dikenal tidak memperoleh sesi penuh; tidak ada jalur yang melewati invitation atau lifecycle.
- **Batas tantangan MFA:** bila policy mewajibkan MFA, login hanya membuat session MFA_PENDING; tidak ada effective Admin permission atau data Admin sampai challenge berhasil.
- **Atomisitas session dan audit:** session creation dan AuditEvent mengikuti transaction boundary; kegagalan audit tidak meninggalkan session autentikasi yang tidak tercatat.
- **Pembatasan penyalahgunaan persisten:** percobaan login lintas instance berbagi rate-limit bucket account/IP yang sama; limit dan outage mengikuti menolak tindakan jika pemeriksaan gagal policy tanpa penelusuran akun.

#### Tantangan MFA saat login
- **Promosi session dengan TOTP valid:** matched TOTP pada credential aktif mempromosikan session MFA_PENDING yang sama menjadi sesi penuh; tidak membuat session kedua.
- **Akses terbatas pada tantangan:** MFA_PENDING hanya dapat memanggil endpoint TOTP/recovery challenge yang diizinkan; Admin API biasa ditolak.
- **TOTP tidak valid:** kode invalid atau credential tidak verified/revoked ditolak tanpa promosi session.
- **Tantangan kedaluwarsa:** challenge melewati TTL ditolak dan tidak dapat dipromosikan walaupun TOTP valid.
- **Pemeriksaan ulang status pengguna:** User yang menjadi SUSPENDED/DISABLED setelah password login tidak dapat menyelesaikan challenge.
- **Pencegahan replay counter:** matched counter yang sudah dikonsumsi atau lebih lama dari counter tersimpan ditolak.
- **Promosi dan audit atomik:** konsumsi counter, promosi auth level/session, cookie rotation, dan AuditEvent atomik; audit/transaction failure tidak menghasilkan promosi parsial.
- **Tantangan bersamaan:** dua koneksi PostgreSQL independen yang memakai credential/counter sama menghasilkan paling banyak satu promosi sukses.

#### Pemulihan MFA saat login
- **Kode sekali pakai yang valid:** recovery code unused milik User yang benar mempromosikan MFA_PENDING session dan dikonsumsi atomik.
- **Kode yang digunakan ulang:** code yang telah dikonsumsi/revoked atau tidak dikenal ditolak; tidak mempromosikan session.
- **Isolasi kepemilikan:** recovery code User A tidak dapat menyelesaikan challenge User B, termasuk bila kedua request berlangsung bersamaan.
- **Status session dan akun:** expired/revoked MFA_PENDING session atau User non-ACTIVE tidak dapat menggunakan recovery code.
- **Konsumsi dan promosi atomik:** konsumsi code, promosi session, cookie rotation, dan AuditEvent berada pada satu transaction boundary.
- **Konsumsi sekali pakai secara bersamaan:** dua koneksi independen yang memakai recovery code sama menghasilkan tepat satu sukses dan satu penolakan; final DB state memiliki satu consumption.

#### Logout dan pengguna aktif
- **Logout valid:** logout mencabut session aktif dan menghapus cookie; token/session lama ditolak pada request berikutnya.
- **Session opsional/tidak valid:** logout tanpa session atau dengan cookie invalid tetap mengembalikan hasil aman dan clear-cookie; tidak membuat session atau mengungkap status session lain.
- **Logout idempoten dan audit:** replay logout tidak menghidupkan session atau menggandakan state transition; audit mengikuti outcome contract dan tidak memuat token.
- **Profil session penuh:** session aktif mengembalikan profil minimum dan effective permission codes terkini; tidak mengembalikan password/hash, session token, MFA secret, recovery code, atau PII yang tidak diperlukan.
- **Session tanpa autentikasi:** anonymous, expired, revoked, atau User non-ACTIVE menerima 401 tanpa user/permission data.
- **Respons MFA_PENDING:** challenge session tidak memperoleh Admin profile/permission yang dapat dipakai untuk mengakses modul terlindungi.
- **Kesegaran otorisasi:** perubahan status User atau revoke permission tercermin pada request berikutnya; cache stale tidak mempertahankan hak akses.

#### Siklus hidup pendaftaran MFA dan step-up
- **Kepemilikan enrollment:** enrollment hanya dapat dimulai oleh User ACTIVE pada sesi penuh miliknya sendiri; target User ID tidak diterima.
- **Kredensial pending:** enrollment awal membuat credential belum verified; credential pending tidak dapat dipakai untuk login challenge atau step-up.
- **Pengungkapan secret satu kali:** TOTP secret/otpauth URI hanya ditampilkan pada response enrollment yang sah satu kali dan tidak masuk DB plaintext, log, AuditEvent, Outbox, atau telemetry.
- **Kode enrollment tidak valid:** kode verifikasi invalid/expired tidak mengaktifkan credential dan tidak mengonsumsi state yang tidak terkait.
- **Enrollment terverifikasi:** kode valid mengaktifkan credential dan menyimpan encrypted secret; status verified dan AuditEvent commit atomik.
- **Konsumsi counter enrollment:** matched counter pada enrollment confirmation langsung dikonsumsi sehingga kode yang sama tidak dapat dipakai ulang untuk login atau step-up.
- **Keunikan kredensial:** enrollment tidak membuat dua credential aktif tanpa replacement policy yang eksplisit; duplicate/concurrent enrollment ditolak secara konsisten.
- **Rollback transaksi:** kegagalan penyimpanan credential, counter, atau AuditEvent tidak meninggalkan credential aktif/verified parsial.
- **Step-up pada sesi yang sama:** step-up hanya memperbarui masa kesegaran verifikasi pada sesi penuh saat ini; bukti MFA dari session lain atau recovery-code login tidak memenuhi guard.
- **Kedaluwarsa masa kesegaran verifikasi:** operasi yang memerlukan step-up menolak masa kesegaran verifikasi yang missing, expired, revoked, atau melampaui batas di sisi server.
- **Pencegahan replay step-up:** matched TOTP counter hanya dapat dikonsumsi sekali lintas enrollment/login/step-up; counter lama tidak diterima.
- **Rate limit persisten:** enrollment, verify, recovery, dan step-up mengikuti batas persisten untuk akun/sesi/IP lintas instance; DB outage tidak membuat endpoint unlimited.

Setiap endpoint Admin harus memiliki:
- Pengguna tanpa autentikasi → 401.
- Sesi tidak valid/kedaluwarsa/dicabut → 401.
- User non-ACTIVE → tolak dan jalankan perilaku pencabutan sesi.
- Pengguna terautentikasi tanpa permission → 403.
- Permission benar tetapi cakupan sumber daya salah → tolak tanpa membocorkan keberadaan sumber daya.
- Cross-module privilege denial (CMS → Finance, Finance → Payment write, Payment verify → refund payout).
- Step-up tidak tersedia/kedaluwarsa untuk operasi yang diwajibkan → tolak.
- CSRF/Origin matrix untuk cookie mutation, termasuk Origin absent, Referer absent, termasuk daftar izin, non-termasuk daftar izin, malformed, dan cross-site.
- pembatasan laju permintaan yang persisten pada beberapa instance aplikasi untuk login/MFA/recovery/step-up dan perlindungan penyalahgunaan pada akses publik.
- Session revocation setelah suspend/disable/password change; MFA credential replacement hanya boleh mencabut seluruh session melalui Admin-assisted recovery yang kelak disetujui policy gate , bukan melalui self-service recovery-code rotation.
- MFA TOTP replay dan recovery sekali pakai.
- Audit keberhasilan/penolakan/kegagalan sesuai kontrak event.

Endpoint publik harus diuji agar tidak memberikan akses ke draf/pratinjau, PII peserta, bukti privat, Finance Admin, AuditEvent, Restricted Evidence, atau Booking milik pihak lain.

## 7. Rangkaian pengujian perlindungan data dan audit

- Kata sandi, token sesi, secret MFA, kode pemulihan, secret penyedia, NIK lengkap, berkas bukti, dan PII tidak boleh muncul pada log, respons kesalahan, metadata AuditEvent, payload Outbox, atau snapshot pengujian.
- Daftar izin field diuji menggunakan nilai sensitif yang disiapkan dalam data uji untuk mendeteksi kebocoran.
- Respons peserta secara bawaan harus tersamarkan dan minimal; identitas lengkap memerlukan permission, purpose, step-up, dan audit yang diberikan secara eksplisit.
- Restricted Evidence dan bukti pembayaran/refund/lampiran keuangan hanya disimpan pada penyimpanan privat; tidak ada URL publik atau URL permanen tanpa tanda tangan. Upload bukti memakai authorization singkat yang terikat pada purpose dan resource. Tidak ada upload KTP atau otorisasi unggah identitas pada checkout NUN V1.
- Pemindai yang tidak tersedia/mengalami kesalahan tidak boleh membuat sistem meloloskan data; hanya bukti berstatus CLEAN yang dapat diklaim.
- Rollback SQL tidak boleh meninggalkan BookingParticipant, Booking, PaymentObligation, CapacityAllocation, access grant, atau Outbox parsial. Checkout identitas tidak membuat upload intent atau evidence claim.
- Proses pembersihan menghapus objek yang kedaluwarsa dan belum diklaim secara idempoten dan tidak pernah menghapus CLAIMED/Legal Hold evidence.
- Jika instalasi mengaktifkan Restricted Evidence generik, pencarian, pembacaan metadata, dan pembacaan berkas diuji sebagai permission terpisah; role tanpa grant ditolak. Capability ini tidak diaktifkan pada NUN V1.
- Pada instalasi yang mengaktifkannya, evidence search selalu subject-scoped; tidak ada daftar global, pencarian NIK, atau ekspor massal secara default.
- Pembacaan berkas Restricted Evidence yang diaktifkan memerlukan step-up terbaru, purpose/reason, akses berumur pendek, dan AuditEvent; URL bertanda tangan/kunci penyimpanan tidak masuk log.
- CMS/MediaAsset list/attach/delivery tidak dapat membaca atau mengaitkan RestrictedEvidenceRecord generik. NUN V1 tidak membuat RestrictedEvidenceRecord KTP.
- AuditEvent append-only: UPDATE/DELETE ditolak oleh DB trigger/runtime grants.
- Sensitive read/disclosure audit terjadi sebelum/bersama disclosure; audit failure menolak tindakan jika pemeriksaan gagal.
- Data erasure/anonymization tidak menghapus catatan keuangan yang masih memiliki retention basis; Legal Hold mencegah deletion pada subject terkait.

## 8. Rangkaian pengujian CMS, Catalog, dan Media

- Perubahan draf tidak mengubah revisi publik.
- Pratinjau memerlukan permission dan tidak masuk cache publik.
- Publikasi menggunakan expected revision; publikasi bersamaan hanya menghasilkan satu pemenang.
- Pembatalan publikasi menghentikan keterlihatan publik, tetapi tetap menyimpan riwayat.
- Media yang diunggah harus melalui karantina dan pemindaian; media yang belum dipindai/ditolak tidak dapat diterbitkan.
- MediaAsset purpose immutable dan scoped; CMS_CONTENT hanya dapat diakses CMS, CATALOG_CONTENT hanya oleh Catalog, dan tidak satu pun dapat list/attach Payment, Refund, atau Expense assets.
- Public delivery mensyaratkan CMS_CONTENT untuk Page/SiteConfiguration/TeamMemberProfile atau CATALOG_CONTENT untuk TravelProduct, visibility PUBLIC, scan CLEAN, published relation valid, dan storage_deleted_at IS NULL.
- RestrictedEvidenceRecord generik tidak memiliki MediaAsset association dan tidak dapat muncul pada CMS media search; NUN V1 tidak mengaktifkan penyimpanan foto KTP.
- isolasi tujuan media membedakan MediaAsset association/reference paths dari purpose-association triggers, lifecycle/immutability/visibility guards, penjagaan klaim keuangan, dan deferred integrity/claimed-source constraints. Team Directory memiliki purpose-association guard tersendiri; typed `payment_exception_return_payout_attempt_id` untuk bukti RETURN_FUNDS adalah financial-claim binding, bukan purpose-association trigger baru. Pembacaan binary bukti payment/refund/exception/expense memerlukan permission dan cakupan sumber daya masing-masing.
- Target MediaAssetUploadIntent harus cocok dengan Booking/RefundPayoutAttempt/PaymentExceptionReturnPayoutAttempt/Expense; `REFUND_PROOF` untuk PaymentExceptionReturnPayoutAttempt hanya dapat di-claim pada payout attempt yang dimiliki exception yang sama dan difinalisasi sebagai RETURN_FUNDS; intent keuangan tidak dapat di-claim dua kali atau dipasang ke resource lain; intent CMS/Catalog tetap dibatasi pada purpose masing-masing.
- Migration melakukan backfill satu intent CLAIMED per sumber keuangan legacy; asset CMS/Catalog legacy boleh tetap tanpa intent; reuse keuangan dalam purpose yang sama dipisah per record sumber.
- Expiry otorisasi upload memblokir upload terlambat; setelah object diverifikasi UPLOADED, expiry otorisasi saja tidak memblokir claim; cleanup menunggu RetentionAssignment `MEDIA_ASSET`/`DELETE` yang disetujui mencapai `retained_until` dan memastikan tidak ada asosiasi/Legal Hold.
**Batas scope V1 untuk retensi:** acceptance MediaAsset orphan cleanup dan MediaAsset-only retention assignment mengikuti [Operasional Runtime](../runtime/RuntimeOperations.md). Finance archive reservation/copy, archive-backed proof read, source-map, atau original-object deletion adalah target masa depan, bukan release gate NUN V1 dan bukan alasan membangun worker pengarsipan Finance. Jalur Finance proof tetap live/private dan no-action sampai retention/target arsip memiliki policy, schema, approval, serta acceptance yang sah. Default poll/batch/lease/retry MediaScan/Variant/Cleanup/Cache worker adalah konfigurasi spesifik Media Runtime pada [Operasional Runtime](../runtime/RuntimeOperations.md) Provisioning; jangan menerapkan default generic Outbox retry 12 attempts ke worker media yang memiliki batas retry 8 attempts.
- **Kesetaraan state dan schema:** cleanup hanya menerima EXPIRED/REVOKED intent; reservation atomik mengubahnya menjadi DELETING dengan delete_reserved_at; retry mempertahankan DELETING; konfirmasi exact-version absence mengubahnya menjadi DELETED dengan deleted_at dan MediaAsset.storage_deleted_at; state/timestamp CHECK dan transition trigger menolak kombinasi tidak valid.
- **Urutan lock terpadu:** penyelesaian upload, claim Expense/Refund, asosiasi CMS/Catalog, pembersihan orphan, reservasi arsip Finance, serta pembuatan/penutupan Legal Hold yang berjalan bersamaan harus mengikuti urutan lock terdokumentasi; pastikan tidak ada deadlock akibat urutan terbalik, tidak ada penulis yang melewati `MediaAsset FOR UPDATE`, dan setiap asosiasi yang dikomit sebelum reservasi tercakup dalam snapshot.
- **Reservation dan retry yang tidak dapat dibatalkan:** once MediaAsset.storage_delete_reserved_at and Outbox reservation commit, reject cancellation/claim/association; ambiguous provider response retains intent DELETING and both reservation markers; retry targets the same pinned object version; only confirmed exact-version absence may set DELETED/storage_deleted_at; restore cannot clear either marker.
- **Batas Legal Hold sebelum penghapusan:** hold yang dikomit sebelum `storage_delete_started_at` mencegah I/O destruktif; hold yang dibuat selama penyalinan arsip harus terdeteksi setelah penyalinan dan mempertahankan kedua salinan; pemeriksaan hold terakhir dan penanda `delete-start` diserialisasi terhadap pembuatan hold; hold yang dibuat kemudian mempertahankan arsip terverifikasi dan mencegah target destruktif berikutnya; pemetaan hold legacy yang hilang/tidak jelas menyebabkan karantina tanpa tindakan.
- **Kondisi bersamaan claim/asosiasi/Legal Hold:** claim atau CMS/Catalog association yang commit lebih dahulu membuat cleanup reservation gagal; reservation DELETING untuk orphan cleanup yang commit lebih dahulu menolak claim/association/read/delivery; Finance archive reservation tetap mengizinkan source-scoped proof read dari exact pinned live object sampai storage_delete_started_at, lalu hanya dari VERIFIED archive; CLAIMED Finance evidence tidak pernah masuk orphan cleanup; Legal Hold aktif atau tidak dapat diverifikasi membuat cleanup no-action/quarantine.
- Reuse asset lintas purpose ditolak; migration preflight menandai asset ambigu/tidak terasosiasi dan split-copy mempertahankan checksum serta idempotency.
- Slug collision/redirect diuji.
- Package A/B/C maximum 3; code unique per product; inactive package tidak dapat dipesan.
- Inclusion vs add-on arithmetic benar dan snapshot tidak berubah setelah master edit.
- Meeting Point dan itinerary compatibility eksplisit; tidak ada implicit wildcard.

### Inclusions dan Exclusions per paket
- Setiap PricePackage A/B/C memiliki daftar PackageInclusion dan PackageExclusion independen; item milik paket lain tidak dapat dibaca, diubah, atau dipublikasikan melalui package ID yang tidak sesuai.
- Admin dapat membaca seluruh PackageExclusion (aktif dan nonaktif) untuk package ID yang valid melalui `GET /admin/pricing/packages/{packageId}/exclusions` dengan `pricing.package.read`; response no-store, urut `sortOrder` lalu ID stabil, serta membawa parent `updatedAt`. Package ID yang tidak ada menghasilkan not-found; pembacaan tidak mengubah data atau audit state.
- Create/update/reorder/soft-disable kedua daftar memvalidasi title, optional description, active state, sortOrder, dan package ownership; urutan publik deterministik. Untuk replacement PackageExclusion, request wajib membawa `expectedUpdatedAt` milik parent PricePackage dan `Idempotency-Key`; stale timestamp menghasilkan HTTP 409 `REVISION_CONFLICT`, key sama + payload sama me-replay response awal tanpa mutasi/audit ulang, dan key sama + payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`.
- Replacement PackageExclusion, pembaruan `PricePackage.updatedAt`, dan audit event harus atomik dalam satu transaksi. Concurrent child-collection edits menggunakan parent timestamp yang sama sehingga stale replacement tidak menimpa perubahan terbaru; kegagalan apa pun me-rollback seluruh operasi.
- Exclusion tidak dihitung sebagai harga, tidak otomatis membuat AddOn, dan tidak menambah Booking total. Hanya AddOn yang dipilih secara eksplisit yang dapat menambah harga sesuai aturan Pricing.
- Draft perubahan data sumber pada inclusion/exclusion tidak mengubah published TravelProductRevision. Publish menyalin item aktif dari masing-masing paket ke revision snapshot; revision lama tetap immutable.
- Snapshot revision lama tanpa properti exclusions tetap valid dan dibaca sebagai daftar kosong; snapshot baru selalu memproyeksikan array exclusions, termasuk bila tidak ada item.
- Public list/detail menampilkan hanya inclusions/exclusions dari paket pada revisi yang telah diterbitkan; perubahan master baru terlihat setelah publish revision baru.
- Booking yang sudah terbentuk tetap memakai BookingPriceSnapshot/terms komersial yang dibuat pada saat Booking; perubahan inclusion/exclusion atau harga setelahnya tidak mengubah transaksi historis.
- Owner/Admin Product Workspace menampilkan paket A/B/C dengan status aktif/nonaktif, membuka detail paket secara kontekstual, dan mengelola daftar berulang melalui add/edit/remove/reorder yang dapat diakses keyboard. Paket nonaktif tidak dapat dipesan dan tidak dihapus dari histori.
- Product Workspace mengelompokkan informasi produk, paket, perjalanan, media, dan publikasi tanpa form tunggal yang terlalu panjang; navigasi bagian, progressive disclosure, draft/preview/publish, loading/error/conflict, dan perilaku Admin yang responsif diuji. UI tidak menyediakan page builder atau kontrol layout/warna/typography website.
- Tombol `Review` membuka pratinjau halaman penuh yang dapat digulir dari revision draft produk tersimpan paling baru, menggunakan komponen/layout/presentasi detail produk publik yang sama; Owner/Admin dapat membaca seluruh konten, paket, media, itinerary, dan bagian lain sebelum publish. Review bukan checklist/laporan dan tidak mengubah atau memublikasikan draft.
- Review tetap privat dan tidak dapat diakses melalui endpoint publik, URL publik, CDN, atau public/query cache; peserta hanya menerima revisi yang telah diterbitkan. Kembali dari Review ke Workspace tidak menghilangkan draft.
- Review mengikuti viewport aktual tanpa pemilih Desktop/Mobile. Pengujian penerimaan peramban mencakup desktop dan mobile; mobile memakai pola navigasi/Header khusus mobile yang disepakati (native-app-like, flat, tanpa hamburger/drawer), bukan navbar desktop yang diperkecil.
- Perubahan draft setelah Review membatalkan review untuk revision sebelumnya. Publish hanya menerbitkan revision terbaru yang telah direview, dengan validasi server dan permission/step-up tetap dijalankan; unsaved changes tidak boleh dianggap sudah direview.

### Itinerary Katalog
- **Cakupan pembuatan varian:** create hanya berhasil bila TravelProduct ada dan PricePackage dimiliki product yang sama; `duration_days > 0`; relasi composite product/package tetap konsisten. Package milik product lain ditolak tanpa row parsial.
- **Integritas hari/item:** setiap day memiliki `day_number > 0` dan unik dalam variant; setiap item memiliki `sort_order >= 0` dan tetap berada di day/variant pemiliknya. Duplicate day number, nilai invalid, atau foreign child ID ditolak dan transaksi tidak meninggalkan tree parsial.
- **Pembaruan optimistis:** PUT memerlukan `expectedUpdatedAt`; update dengan versi terkini berhasil, sedangkan versi stale menghasilkan conflict deterministik. Penggantian tree days/items bersifat atomik dan tidak menimpa perubahan concurrent; stale expectedUpdatedAt returns HTTP 409 `REVISION_CONFLICT`.
- **Otorisasi baca/kelola:** `catalog.itinerary.read` hanya dapat membaca variant dalam product/package scope; permission read tidak memberi hak create/update/deactivate. Actor di luar product scope menerima deny tanpa membocorkan resource.
- **Kompatibilitas Meeting Point:** mapping Departure Open Trip dan Private Trip katalog wajib package-specific; hanya menerima Meeting Point aktif yang diizinkan PricePackage dan itinerary variant aktif yang cocok dengan TravelProduct + PricePackage. Ketidakcocokan ditolak dengan domain error yang sesuai; tidak ada implicit wildcard; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`; incompatible variant returns HTTP 422 `ITINERARY_INCOMPATIBLE`.
- **Gerbang konfigurasi dan Booking:** `itinerary_variant_id` boleh NULL selama konfigurasi Departure Meeting Point, tetapi Booking tidak dapat dibuat dari mapping yang belum memiliki itinerary variant wajib. Setelah variant valid dipilih, mapping dapat dipakai sesuai scope product/package.
- **Penonaktifan dan referensi historis:** deactivate menandai variant tidak aktif dan tidak menghapus variant/day/item atau mapping Departure historis. Variant nonaktif tidak dapat dipilih untuk konfigurasi/Booking baru; Booking dan Departure History lama tetap mempertahankan snapshot yang telah disimpan. Deactivation tidak menggunakan RESOURCE_ALREADY_REFERENCED karena bukan hard-delete.
- **Isolasi snapshot:** Open Trip dan Private Trip katalog membekukan itinerary dari mapping Departure + PricePackage + MeetingPoint yang dipilih ketika Booking dibuat; edit/deactivate master variant setelah commit tidak mengubah snapshot Booking. Snapshot Offer hanya berlaku untuk data PrivateTripOffer legacy/deferred dan bukan jalur Booking V1.

- Price calculation integer Rupiah/IDR dan tamper resistance.
- Registry template menolak versi template/field/skema yang tidak dikenal; `templateVersion` tetap kompatibel dengan revisi yang telah diterbitkan.
- Pengendalian perubahan bersamaan pada draf Page dan partial unique invariant satu draf ditegakkan.
- Publikasi memvalidasi revision yang diharapkan, asosiasi media CLEAN/PUBLIC, dan pointer owner; pada publikasi bersamaan hanya satu request yang boleh berhasil.
- Kegagalan audit/outbox membatalkan publikasi; kegagalan consumer memicu percobaan ulang tanpa membatalkan publikasi yang sudah tersimpan.
- Perubahan sumber Navigation/FAQ tidak mengubah tampilan publik sampai snapshot SiteConfiguration diterbitkan.
- Unggahan media menggunakan karantina privat, verifikasi objek di sisi server, dan pemindaian terautentikasi; client tidak dapat menetapkan status CLEAN.
- Catatan sumber Gallery tidak menyediakan endpoint publik tersendiri; hanya asosiasi pada revisi yang telah diterbitkan yang ditampilkan.
- Kepemilikan CMS atas Page statis dan Catalog atas TravelProduct diuji; CMS tidak dapat menulis tabel yang dimiliki Catalog.

### Katalog Publik
- **Filter publikasi daftar destinasi:** `GET /public/destinations` hanya mengembalikan destination yang dipublikasikan; draft/inactive/unpublished tidak bocor.
- **Isolasi relasi detail destinasi:** `GET /public/destinations/{slug}` hanya mengembalikan related products yang juga published; draft relation dan internal editing fields tidak ikut.
- **Publikasi kartu produk:** `GET /public/travel-products` hanya menampilkan product dengan revisi yang telah diterbitkan dan package yang dapat dipesan; participation type dan experience label berasal dari data publik yang tervalidasi.
- **Harga awal yang valid:** harga mulai hanya ditampilkan bila dapat dihitung dari package/policy yang valid dan terpublikasi; tidak ada seed price, angka contoh, atau nilai nol palsu ketika harga belum dikonfigurasi.
- **Public projection isolation:** public list/detail hanya join `TravelProduct.published_revision_id` dengan revision berstatus PUBLISHED; draft, unpublished, missing-pointer, dan mismatched-owner revision tidak pernah muncul.
- **Public price source:** list price berasal dari tier integer Rupiah string di published snapshot, bukan mutable PricePackageTier; detail media berasal dari association revision yang sama dan melewati public media delivery gate.
- **Draft price isolation:** update PricePackage/tier, Meeting Point fee, Add-on amount/unit/eligibility, inclusion, dan itinerary source tidak mengubah public list/detail sebelum revision produk baru dipublikasikan.
- **Published price consistency:** setelah publish revision baru, list/detail menampilkan nominal baru; checkout memakai revisi yang telah diterbitkan yang sama, tidak membaca mutable nominal source sebagai fallback, dan BookingPriceSnapshot menyimpan komponen/nominal final yang dipakai.
- **Operational availability:** Departure/capacity/booking window tetap diperiksa live; opsi yang sudah ada di published snapshot dapat ditolak untuk checkout bila sudah tidak bookable, tanpa menulis ulang revision.
- **Sumber snapshot publikasi:** `GET /public/travel-products/{slug}` membaca complete revisi yang telah diterbitkan snapshot; tidak melakukan join ke mutable editing records untuk response. Edit draft tidak mengubah output sampai publish berhasil.
- **Penyajian media katalog:** media publik harus CATALOG_CONTENT + CLEAN + PUBLIC + terasosiasi pada TravelProductRevision published dengan usageRole valid; CMS_CONTENT, private, pending-scan, rejected, detached, atau stale-revision asset tidak pernah dideliver.
- **Validasi nested snapshot:** publish/public read menolak package snapshot dengan child field tak dikenal, UUID invalid, nominal bukan integer Rupiah, currency lintas package/Meeting Point/Add-on yang tidak konsisten, quantity bounds invalid, eligible Departure duplikat, itinerary day sequence tidak lengkap, atau participant tier overlap.
- **Pagination public catalog:** total hasil tetap akurat ketika page yang diminta berada setelah halaman terakhir; delivery infrastructure error tidak boleh disamarkan sebagai media yang sekadar unavailable.
- **Kompatibilitas paket/itinerary:** detail publik menyajikan package/inclusion/itinerary dari published product snapshot, bukan membaca ulang status master mutable. Booking baru tetap hanya dapat memilih package/itinerary aktif dan kompatibel dengan Departure/Meeting Point; perubahan/deaktivasi master tidak menulis ulang snapshot publik atau Booking historis sebelum revision baru dipublikasikan.
- **Minimisasi data publik:** response publik tidak memuat metadata draf, internal IDs yang tidak perlu, kunci penyimpanan, private URL, payment/refund/expense evidence, participant PII, atau data Admin.
### Kalkulasi Harga
- **Keunikan slot paket:** satu TravelProduct hanya dapat memiliki maksimum tiga slot package berkode A/B/C; code unik per product. Percobaan slot keempat atau duplikasi code ditolak secara deterministik; fourth/duplicate package slot returns HTTP 409 `PACKAGE_SLOT_LIMIT`.
- **Kelayakan paket untuk dipesan:** package yang belum dipublikasikan, inactive, atau berada di luar masa berlaku tidak ditampilkan sebagai pilihan publik dan ditolak saat Booking; label A/B/C tidak menyiratkan urutan harga atau tier; inactive/unpublished/out-of-validity package returns HTTP 422 `PACKAGE_NOT_BOOKABLE`.
- **PricePackage tier selection:** setiap PricePackage A/B/C memiliki minimal satu PricePackageTier; rentang peserta inklusif tidak boleh overlap, tidak boleh menghapus tier terakhir, dan backend memilih tepat satu tier yang cocok dengan participantCount. Tidak ada tier yang cocok berarti HTTP 422 `PACKAGE_TIER_NOT_AVAILABLE`; browser tidak mengirim tier ID atau nominal.
- **Pemisahan inclusion dan add-on:** PackageInclusion adalah bagian dari harga paket dan dibekukan pada Booking snapshot; tidak diperlakukan sebagai AddOn berbayar atau dihitung dua kali. Perubahan inclusion master tidak mengubah Booking lama.
- **Kelayakan Meeting Point:** Meeting Point hanya valid untuk package bila ada row PackageMeetingPointPrice yang cocok; ketiadaan row menolak pilihan walaupun MeetingPoint master aktif; ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`.
- **Meeting Point additional fee and currency:** biaya Meeting Point per peserta ditambahkan ke `price_package_tiers.base_amount`; bukan override. Nilai nol valid dan menghasilkan tanpa surcharge. `package_meeting_point_prices.amount` wajib NOT NULL; migration menolak tindakan jika pemeriksaan gagal bila data lama masih NULL. Currency row harus sama dengan currency package; mismatch ditolak; currency mismatch returns HTTP 422 `CURRENCY_MISMATCH`.
- **Departure Meeting Point legacy adjustment:** `price_adjustment` tidak menjadi sumber biaya V1 dan tidak boleh dijumlahkan ke biaya tambahan `PackageMeetingPointPrice.amount`. Quote harus mengabaikan kolom legacy tersebut; keberadaan kolom tidak menghalangi runtime selama tidak dibaca sebagai harga.
- **AddOn ownership and scope:** ProductAddOnEligibility harus mengikat ProductAddOn, PricePackage, dan Departure ke TravelProduct yang sama; mapping lintas product ditolak oleh composite FK. Tidak ada alur merchandise, rental alat, atau AddOn mandiri; cross-product mismatch returns HTTP 422 `ADD_ON_NOT_ELIGIBLE`.
- **AddOn optionality:** request tanpa field `addOns` atau dengan `addOns: []` berhasil tanpa biaya Add-on dan tanpa BookingAddOn rows. Add-on tidak boleh otomatis ditambahkan atau dianggap wajib.
- **AddOn availability and quantity:** hanya Add-on yang dipilih dapat dipesan; AddOn inactive/unavailable atau tidak memiliki ProductAddOnEligibility aktif untuk product/package/Departure yang dipilih ditolak; `PER_PARTICIPANT` menerima quantity 0..participantCount; `PER_BOOKING` hanya quantity 1; `PER_UNIT` dan `PER_GUIDE` harus memenuhi min/max Admin; quantity 0 tidak menghasilkan BookingAddOn. Semantik `ProductAddOn.price_override` harus diselesaikan sebelum quote runtime menggunakannya. Customer tidak mengirim pricing unit atau unit amount. Tidak ada pemetaan identitas peserta atau inventory/stock workflow.
- **authoritative calculation:** backend menghitung ulang total dari harga paket, biaya Meeting Point per peserta, dan Add-on yang benar-benar dipilih sesuai unit yang disahkan; nominal/total dari browser tidak dipercaya. Integer Rupiah dan currency IDR konsisten, tanpa floating-point arithmetic.
- **stale catalog revalidation:** quote awal bukan reservasi; checkout mengulang validasi status/publikasi, periode, package, Meeting Point, AddOn, participant bounds, dan harga dari sumber server yang konsisten. Master yang sudah tidak bookable ditolak sebelum commit.
- **commercial snapshot isolation:** Booking membekukan package, inclusion, harga/override, Meeting Point, AddOn terpilih, pricing unit, quantity, unit amount, currency, subtotal, dan itinerary yang dipilih. Edit/deactivate master setelah commit tidak mengubah snapshot Booking atau nominal historis.

### Administrasi harga Catalog
- **PricePackage lifecycle:** create requires Idempotency-Key, stable code A/B/C, valid currency and validity window; server sets TIERED/PER_PARTICIPANT and the database creates exactly one initial PricePackageTier from the initial participant range/amount. Duplicate code returns HTTP 409 `PRICE_PACKAGE_CODE_CONFLICT`; package code and summary price fields are not editable through metadata update.
- **Package metadata concurrency:** update requires expectedUpdatedAt; stale updates return HTTP 409 `REVISION_CONFLICT`. Deactivation/public visibility changes do not mutate Booking snapshots.
- **Tier administration:** create is idempotent; update/delete use expectedUpdatedAt. Inclusive participant ranges cannot overlap; the last tier cannot be deleted; a tier referenced by Booking cannot be deleted. Monetary values are integer Rupiah strings; currency is fixed to IDR.
- **MeetingPoint master:** create is idempotent; code is immutable; coordinates must be both present or both absent and within geographic bounds; update uses expectedUpdatedAt; deactivation hides the point from new package mapping/checkout without rewriting historical Booking data.
- **Package MeetingPoint fees:** full replacement accepts only active MeetingPoint IDs and matching package currency; amount zero is valid; NULL/negative values are rejected; removing a mapping referenced by DepartureMeetingPoint is rejected and leaves the prior mapping intact.
- **AddOn master and ProductAddOn mapping:** create is idempotent; pricing unit is one of PER_PARTICIPANT/PER_BOOKING/PER_UNIT/PER_GUIDE; ProductAddOn replacement disables omitted rows, validates quantity bounds, creates new rows with price_override NULL, and preserves existing legacy price_override without exposing it as a V1 quote source.
- **AddOn eligibility:** ProductAddOnEligibility replacement accepts only PricePackage + Departure pairs belonging to the same TravelProduct; omitted prior rows become unavailable, not deleted; duplicate pairs and cross-product pairs are rejected.
- **Audit and transaction behavior:** every successful master/mapping mutation writes its audit event in the same transaction; failed validation, FK conflict, stale revision, or idempotency conflict leaves the previous configuration unchanged.

### Jadwal Keberangkatan
- **create source and package boundary:** Departure Open Trip dan Private Trip katalog publik harus memiliki TravelProduct yang cocok. Departure.price_package_id boleh NULL bila Departure tidak dibatasi pada satu paket; Booking tetap wajib memilih PricePackage dan PricePackageTier yang valid. PrivateTripOffer conversion bukan jalur V1. Product/package mismatch ditolak.
- **schedule and capacity constraints:** `endsAt > startsAt`, `bookingOpensAt < bookingClosesAt <= startsAt`, capacity unit/total valid, dan initial allocated counter tidak melebihi capacity. Request invalid ditolak tanpa Departure parsial.
- **publish eligibility:** hanya Departure DRAFT yang dapat dipublikasikan sesuai transition allowlist dan validasi TravelProduct berstatus PUBLISHED dengan published revision, PricePackage aktif/publik yang valid sepanjang booking window hingga tanggal Departure (atau minimal satu paket demikian jika Departure tidak dibatasi package), jadwal, capacity unit yang cocok dengan participation type, dan capacity. Jangan mengasumsikan publish mewajibkan itinerary mapping; `itinerary_variant_id` boleh NULL selama konfigurasi dan menjadi gate sebelum Booking.
- **lifecycle ownership:** transisi Departure mengikuti DRAFT → PUBLISHED/CANCELLED dan PUBLISHED → CANCELLED/ABORTED/COMPLETED sesuai precondition. CANCELLED/ABORTED/COMPLETED terminal; IN_PROGRESS adalah status TripExecution, bukan Departure. ABORTED/COMPLETED hanya melalui lifecycle TripExecution.
- **optimistic schedule update:** PUT update mensyaratkan `expectedUpdatedAt` dan `Idempotency-Key`; stale version menghasilkan conflict dan tidak menimpa perubahan terbaru. Schedule hanya dapat diubah bila tidak ada allocation ACTIVE; perubahan schedule saat allocation aktif ditolak HTTP 409 `DEPARTURE_HAS_ACTIVE_ALLOCATIONS`. Perubahan status yang tidak diizinkan ditolak; hanya DRAFT → PUBLISHED melalui PUT, sedangkan cancellation dan TripExecution terminal transitions memakai use case terpisah.
- **capacity reduction guard:** update capacity tidak boleh menurunkan `capacity_total` di bawah SUM unit allocation ACTIVE; penolakan menghasilkan HTTP 409 `CAPACITY_REDUCTION_BELOW_ALLOCATION` dan tidak mengubah counter atau ledger. Jika counter berbeda dari ledger, update ditolak HTTP 409 `CAPACITY_RECONCILIATION_REQUIRED`; capacity counter dan allocation tetap satu sumber transaksi.
- **Meeting Point source boundary:** mapping package-specific berlaku untuk Departure Open Trip dan Private Trip katalog; Booking langsung Private Trip V1 memakai Departure + PricePackage + MeetingPoint + itinerary mapping yang sama. PrivateTripOffer tetap legacy/deferred dan tidak menjadi sumber MeetingPoint atau itinerary Booking V1.
- **mapping integrity and Booking gate:** setiap kombinasi Departure + PricePackage + MeetingPoint hanya memiliki satu mapping; MeetingPoint harus eligible untuk package; currency diturunkan dari PricePackage; itinerary variant bila diisi harus cocok product/package. Variant boleh NULL saat konfigurasi tetapi Booking ditolak sampai mapping memenuhi requirement. Endpoint memakai full replacement dengan expectedUpdatedAt + Idempotency-Key; request replay tidak mengulang audit/mutasi, stale timestamp menghasilkan HTTP 409 REVISION_CONFLICT, duplicate tuple ditolak, dan `price_adjustment` selalu ditulis nol serta tidak dihitung sebagai harga. Berlaku untuk Open Trip dan Private Trip katalog; legacy PrivateTripOffer tidak memakai mapping ini. Ineligible Meeting Point returns HTTP 422 `MEETING_POINT_NOT_ALLOWED`; incompatible/inactive itinerary returns HTTP 422 `ITINERARY_INCOMPATIBLE`; currency is never client-supplied.
- **public availability isolation:** public departure list/detail hanya mengembalikan opsi aman untuk Departure PUBLISHED dalam booking window dan tidak membocorkan Booking, participant PII, allocation internals, atau Admin fields. Availability/capacity yang ditampilkan bersifat indikatif.
- **booking-time revalidation:** Booking mengulang validasi status, booking window, package, Meeting Point, itinerary, dan kapasitas dalam transaksi yang mengunci Departure. Availability yang stale tidak boleh menyebabkan oversell; counter dan allocation ledger commit/rollback bersama. Hubungkan dengan  race tests; closed/out-of-window Departure returns HTTP 409 `DEPARTURE_NOT_BOOKABLE`; lost capacity returns HTTP 409 `CAPACITY_UNAVAILABLE`.

### 8.1 Kriteria penerimaan CMS, Direktori Tim, Catalog, dan Media

Seluruh skenario pada bagian ini menetapkan kriteria penerimaan lintas API, otorisasi, runtime CMS, katalog, pengelolaan media, dan frontend. Skenario bukan bukti bahwa executable test/runtime sudah tersedia atau telah dijalankan. Semua operasi media harus tetap mematuhi MediaAsset deletion gate dan Outbox lifecycle yang didefinisikan pada spesifikasi transaksi.

### Template CMS
- **Unknown template key is rejected before Page or revision persistence.:** Unknown template key is rejected before Page or revision persistence; returns HTTP 422 `INVALID_TEMPLATE`.
- **Unknown content field, component, section, or unsupported repeatable item is rejected:** Admin cannot define arbitrary layout; returns HTTP 422 `INVALID_CONTENT_SCHEMA`.
- **Unsupported schemaVersion/templateVersion is rejected or routed through an explicit version migration:** no silent reinterpretation; returns HTTP 422 `INVALID_CONTENT_SCHEMA`.

### Revisi CMS
- **Pembaruan draft dengan `expectedRevisionId` usang ditolak:** pointer pemilik tidak berubah dan server mengembalikan HTTP 409 `REVISION_CONFLICT`.
- **Concurrent draft saves against the same expected revision yield one winner:** losing write leaves no orphan/current pointer corruption; losing write returns HTTP 409 `REVISION_CONFLICT`; same Idempotency-Key with changed canonical payload returns HTTP 409 `IDEMPOTENCY_CONFLICT`.
- **Editing after publication creates a new immutable DRAFT while the published snapshot and respons publik remain unchanged.:**

### Publikasi CMS
- **Publishing a revision ID that is not the current eligible draft (or valid reactivation pointer) is rejected.:**
- **Page/SiteConfiguration publication rejects wrong-purpose, non-CLEAN, non-PUBLIC, revoked-latch, deletion-reserved, or non-owner media and rolls back all pointer changes.:** Page/SiteConfiguration publication rejects wrong-purpose, non-CLEAN, non-PUBLIC, revoked-latch, deletion-reserved, or non-owner media and rolls back all pointer changes; non-publishable media returns HTTP 422 `MEDIA_NOT_PUBLISHABLE`.
- **Concurrent publish of the same owner/revision state yields one penunjuk publikasi transition:** stale contender conflicts.
- **AuditEvent or publication Outbox insert failure rolls back owner/revision pointer changes atomically.:**
- **Unpublish stops public exposure while retaining revisi yang telah diterbitkan and history:** public GET membaca penunjuk publikasi/state terkini dari PostgreSQL dan langsung menolak unpublish; local mode memakai `no-store`, sedangkan provider invalidasi cache hanya berlaku bila external cache diaktifkan.
- **Publication commits even if optional provider cache consumer fails:** publication tetap commit; provider-mode Outbox retry memperbaiki external cache tanpa republish/duplicate side effect. Local no-store/live-DB delivery tidak bergantung pada cache consumer.
- **Public CMS response DTO allowlist:** Public Site/Page/Team list/detail return only documented published projection fields and safe PublicMediaRef; no draft/private contact/PII, MediaAsset ID, kunci penyimpanan, object version, provider object ID, archive locator, or raw bucket URL leaks.

### Konfigurasi Situs
- **Editing Navigation/FAQ source records alone does not change GET /public/site before SiteConfiguration publication.:**
- **Publishing SiteConfiguration switches header, footer, navigation, FAQ, SEO, and public contact/social fields as one immutable snapshot.:**
- **Unpublishing SiteConfiguration stops public site snapshot delivery and invalidates caches without deleting history.:**
- **WhatsApp contact accepts normalized E.164 only:** invalid, blank, or malformed values are rejected or represented as absent according to field contract.
- **Public email is normalized/validated:** Instagram and TikTok links require HTTPS and their official host allowlists; javascript/non-HTTPS/arbitrary hosts are rejected.
- **Draft SiteConfiguration, draft contacts, and source FAQ/navigation rows never leak through public API or CDN cache.:**
- **Header/Footer Navigation remain separate in the published website experience:** source edits do not change public output until publication; each group is sourced from the same approved published SiteConfiguration boundary and returned as flat `headerNavigation` / `footerNavigation` arrays without child items.
- **Owner-managed Header CTA is delivered only through the published SiteConfiguration public snapshot:** `headerCta` is either null or contains a label and a target; `PAGE` targets resolve through an internal page slug, while `URL` targets accept absolute `http://` or `https://` URLs only. Reject `javascript:`, other schemes, malformed URLs, and invalid/missing target values. Draft edits never appear publicly before publication; a null CTA has no frontend fallback.
- **Footer policy links and optional physical address:** the three approved policy links can be rendered from published content; a physical address is absent unless Owner explicitly publishes it.
- **Per-resource SEO precedence:** published resource metadata overrides global default; global default is used when resource metadata is absent. Test Page/CMS and relevant Catalog resource ownership independently; do not require new SEO fields before their owner contract defines support.
- **Initial Navigation provisioning is one-time, atomic, and non-destructive:** when SiteConfiguration PRIMARY is absent, provisioning creates exactly one `HEADER` and one `FOOTER` menu plus all starter items in one transaction. When SiteConfiguration already exists, retry is a no-op: it does not recreate deleted defaults, repair missing items, duplicate menus, reset Owner edits, or delete Owner-added items.
- **Owner menu editing:** Owner can independently rename, retarget, reorder, add, hide/deactivate, and delete Header/Footer items; duplicate links across groups are valid; item labels need not equal Page title; no parent/child or submenu fields are accepted.
- **Navigation target validation:** PAGE targets must resolve to a Page with a revisi yang telah diterbitkan; external URL targets must be absolute HTTP/HTTPS URLs; SYSTEM_ROUTE accepts only termasuk daftar izin keys (V1: `TRIP_CATALOG`) and never arbitrary frontend paths. Malformed URLs, javascript/data schemes, unknown route keys, and unavailable PAGE targets on direct edit are rejected. If a previously valid Page becomes draft/unpublished/deleted, its navigation item remains in CMS with an Owner warning and is omitted from public projection without automatic deletion.
- **Unavailable Page behavior:** public lookup of draft, unpublished, or deleted Page returns HTTP 404; only an explicit valid SlugRedirect may redirect. Draft content never leaks through Page or SiteConfiguration public APIs.
- **Publish atomicity:** valid SiteConfiguration publish atomically switches Header, Footer, both navigation groups, CTA, FAQ, SEO default, and public contacts; fatal validation/concurrency/media failure leaves prior published snapshot unchanged. Isolated unavailable navigation targets are omitted with warning and do not block otherwise valid publication.
- **CTA:** `headerCta` is separate and nullable; Owner can set label and PAGE/URL target; PAGE must be published; URL must be absolute HTTP/HTTPS; unsupported schemes are rejected; no default fallback CTA is inserted when null.

### Navigasi CMS
- **CMS mutation replay returns the first result:** Navigation replacement, FAQ create/update, and Gallery create return the saved response snapshot on same-key/same-payload replay; changing the resource after first commit does not change the replay response and does not repeat mutation or AuditEvent. Same key with changed payload returns 409 `IDEMPOTENCY_CONFLICT`; expired keys return `IDEMPOTENCY_KEY_EXPIRED`; legacy records without required snapshots fail closed with 409 `IDEMPOTENCY_RESULT_UNAVAILABLE`.
- **Deterministic CMS reorder/item replay:** FAQ reorder, Team Member reorder, and Gallery item replacement return the same response shape and payload on replay without a second mutation/audit. A `replayed` property is returned only by operations whose first response contract includes it.
- **CMS creation snapshots:** Page create and Team Member create replay the original IDs, revision, slug, initial status/version, and response fields after subsequent reperubahan data sumber; only `replayed` changes from false to true. Legacy null snapshots fail closed and are not re-executed.
- **Transaction boundary:** response snapshot, idempotency record, business mutation, and required AuditEvent commit or roll back together. Concurrent identical keys produce one business mutation and one audit record; changed payload never reaches the business mutation.
- **Restricted database-role compatibility:** `media_delivery_manager` and `finance_reconciliation_importer` retain only column-level SELECT/INSERT access to the idempotency fields they use; neither role can read or write `response_snapshot`.
- **Navigation V1 selalu datar:** payload yang mengirim `parentId` ditolak; tidak ada self-parent, cross-menu parent, atau cycle karena relasi parent-child tidak tersedia. Duplicate ID/order dan target tidak valid tetap ditolak secara atomik.
- **Header Menu and Footer Menu are independently manageable:** repeated link targets across groups are allowed; additions, label/target/order changes, and deactivation affect public output only after the associated SiteConfiguration snapshot is published.
- **Menu provisioning preserves Owner edits:** retry cannot create duplicate initial menu records or overwrite menu changes already made by Owner; exact missing-page/resource behavior is not testable until specified.

### SEO CMS
- **Slug rename creates one atomic redirect from old slug to new slug:** collision, self-loop, and redirect cycle are rejected; stale expected revision conflicts.

### Media CMS
- **Upload intent server-assigns CMS_CONTENT and PRIVATE quarantine:** client-supplied purpose/visibility is ignored or rejected.
- **Completion verifies exact object, MIME, size, checksum, and pinned version:** completion cannot claim CLEAN and remains PENDING_SCAN until authenticated scanner decision.
- **Unauthenticated, wrong-workload, replayed, or cross-installation scanner callback cannot alter scan state.:**
- **PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or CLEAN + PUBLIC with no revisi yang telah diterbitkan association never produces public delivery.:**
- **CMS list/read/attach rejects Catalog, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, Restricted Evidence, and unclassified assets without metadata leakage.:**
- **Historical revision media association cannot be mutated/detached in place:** replacing draft media creates a new revision and retains historical references.
- **CMS attach/publish/make-public/public delivery rechecks asset purpose, owner/revision association, scan/visibility/latch and all deletion reservation/start/tombstone fields under MediaAsset lock.:**
- **MakeMediaPublic requires cms.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CMS_CONTENT, valid CMS owner association, and atomically writes AuditEvent + Outbox:** it cannot clear deletion latches.

### Direktori Tim
- **Create profile requires unique safe slug, termasuk daftar izin category code, displayName, and fixed structured snapshot:** duplicate slug/unknown category is rejected.
- **Konten profil hanya menerima field yang diizinkan:** HTML/script mentah, komponen bebas, dan field yang tidak dikenal ditolak atau disanitasi sesuai representasi terbatas yang ditetapkan.
- **Draft save uses expectedRevisionId:** stale save conflicts and old draft/revision snapshots remain immutable.
- **Two concurrent draft saves against the same profile revision yield one winner and one conflict.:**
- **Direktori publik hanya menampilkan profil `ACTIVE` dengan pointer publikasi yang valid:** profil `DRAFT`, `INACTIVE`, `ARCHIVED`, dan profil tanpa pointer dikecualikan.
- **Filter kategori hanya menerima kode kategori kanonis dan menyembunyikan kategori tanpa profil aktif yang telah dipublikasikan.**
- **Public profile detail resolves by published slug only:** unknown, draft, inactive, archived, or stale slug returns not found without revealing private profile state.
- **Field editorial opsional yang bernilai null/kosong tidak ditampilkan:** nilai `tripCount` nol yang disimpan secara eksplisit tetap ditampilkan dan tidak dianggap sebagai data yang hilang.
- **ratingValue dan reviewCount harus sama-sama NULL atau membentuk pasangan valid:** rating berada pada rentang 0–5 dan reviewCount minimal satu.
- **experienceStartYear tidak boleh berada di masa depan:** tripCount harus berupa bilangan bulat non-negatif; nilai tidak valid ditolak.
- **Kredensial, spesialisasi, rating, reviewCount, dan pengalaman hanya merupakan klaim editorial:** tidak ada penghitungan otomatis dari Booking, ulasan, atau penugasan kru.
- **Media association accepts only same-installation CMS_CONTENT assets in CLEAN state:** foreign-installation, Catalog, bukti privat, unscanned, rejected, and quarantined assets are denied.
- **At most one PORTRAIT may exist per revision:** GALLERY_IMAGE may repeat with deterministic sortOrder and safe altText/caption.
- **Draft may retain PRIVATE CLEAN media, but publish requires CLEAN + PUBLIC + unblocked + valid revision association for every media slot.:**
- **Publish of a DRAFT atomically promotes revision and profile ACTIVE pointer:** prior revisi yang telah diterbitkan becomes SUPERSEDED.
- **Pengaktifan kembali profil `INACTIVE` mewajibkan pointer publikasi yang sama dan valid serta memvalidasi ulang media:** tindakan ini tidak membuat revision duplikat.
- **Unpublish changes profile to INACTIVE and retains penunjuk publikasi/history:** public detail/list segera menolak profile INACTIVE berdasarkan PostgreSQL state; local mode no-store, provider invalidasi cache hanya bila external cache diaktifkan.
- **Archive requires reason and expected version, becomes terminal ARCHIVED, retains revisions/audit, and cannot be reactivated through ordinary publish.:**
- **Reorder accepts only unique profile IDs within the installation scope:** stale version or foreign/duplicate/missing IDs are rejected.
- **Pengurutan ulang hanya mengubah `sortOrder` aggregate dan tidak membuat content revision:** mode provider/cache menaikkan generasi cache direktori secara idempoten; pembacaan publik lokal menggunakan `sortOrder` PostgreSQL terkini dan `no-store`.
- **Preview requires authenticated session, cms.team_member.preview, owner/revision scope, and no-store:** no anonymous/shareable preview or public media URL is issued.
- **Public CTA is null when no published SiteConfiguration or official WhatsApp number exists:** no source/draft/private staff number fallback is allowed.
- **CTA URL is server-generated from official E.164 contact and published profile displayName:** message is URL-encoded and excludes roleLabel and visitor-controlled destination/message.
- **CTA WhatsApp hanya membuka kanal komunikasi:** tidak membuat Booking, Private Trip Request, Offer, alokasi kapasitas, kewajiban pembayaran, penugasan pemandu, atau webhook.
- **Perubahan publish/unpublish/archive/reorder profil dan kontak SiteConfiguration:** pembacaan publik lokal menggunakan state PostgreSQL langsung dan `no-store`; invalidasi cache Outbox durable hanya digunakan pada mode provider/cache dan retry bersifat idempoten; konten CDN usang tidak boleh bertahan setelah perubahan lifecycle saat cache eksternal diaktifkan.
- **Konten halaman TEAM_DIRECTORY dan daftar TeamMemberProfile memakai sumber publikasi terpisah:** PageRevision terpublikasi menyediakan `content.title` wajib, `content.intro` opsional, dan `content.teamSummary` editorial opsional (`totalMembers` integer ≥0, `totalTrips` integer ≥0, `averageRating` angka 0–5); `GET /public/team-members` hanya mengembalikan kartu profil ACTIVE/terpublikasi dan pagination; perubahan profil tidak mengubah snapshot Page atau menghitung ulang statistik editorial dari Booking/Departure/Review.

### Publikasi Katalog
- **Destination create/update enforces installation scope, normalized unique slug, allowed fields, and expected revision:** duplicate slug conflicts.
- **Pembuatan/pembaruan TravelProduct memvalidasi format/model partisipasi dan relasi kanonis:** `One Day Trip` adalah satu-satunya label kanonis untuk format perjalanan satu hari; tidak ada label produk alternatif.
- **Draft TravelProduct snapshot uses a versioned allowlist:** unknown fields/relations or unsupported snapshot version are rejected.
- **Publishing a TravelProduct requires the current eligible draft and expected revision:** stale/wrong revision conflicts; stale/wrong revision returns HTTP 409 `REVISION_CONFLICT`.
- **Product publication validates all destination/category/package/facility/requirement/safety/itinerary relations belong to the same product/installation and satisfy active-state rules.:**
- **Product publication rejects CATALOG media with wrong purpose, non-CLEAN, non-PUBLIC, revoked delivery latch, deletion reservation/tombstone, invalid usage role, or stale revision association.:** Product publication rejects CATALOG media with wrong purpose, non-CLEAN, non-PUBLIC, revoked delivery latch, deletion reservation/tombstone, invalid usage role, or stale revision association; non-publishable media returns HTTP 422 `MEDIA_NOT_PUBLISHABLE`.
- **Concurrent product publish attempts serialize and only one revision becomes published:** published snapshot is immutable.
- **AuditEvent/Outbox failure rolls back the product/revision publication pointer atomically.:**
- **Daftar dan detail destinasi/produk publik hanya membaca snapshot immutable yang telah dipublikasikan:** perubahan draft tidak mengubah keluaran publik sebelum proses publish.
- **Public product relations include only eligible published relations and safe projections:** no mutable admin-only records, penyimpanan privat metadata, or unrelated tenant data.
- **Public product response computes starting price only from valid active published package facts:** missing configuration never becomes zero/sample price.
- **Published TravelProduct snapshot enforces IDR-only and whole-Rupiah amounts:** package, tier, Meeting Point, and Add-on currency must be IDR; monetary strings accept integer Rupiah or legacy `.00` representation only, rejecting any nonzero fractional value. New snapshots normalize numeric database values to integer strings, and public `startingPrice` is returned as an integer string without decimals.
- **Destination public product summaries use the same whole-IDR contract as TravelProduct cards:** minimum tier price is compared as integer Rupiah, legacy `.00` is normalized, fractional nonzero values are rejected by snapshot validation, and currency is IDR only.
- **Unpublish removes public exposure and invalidates cache while preserving revisi yang telah diterbitkan/history and historical Booking snapshots.:**

### Media Katalog
- **Catalog upload intent server-assigns CATALOG_CONTENT and PRIVATE quarantine:** CMS_CONTENT or financial purpose cannot be selected by client.
- **Catalog media list/read is scoped to CATALOG_CONTENT and catalog.product.media.*:** CMS and restricted/financial asset metadata never leaks.
- **Completion verifies pinned object version, MIME, size, checksum and remains PENDING_SCAN:** only authenticated scanner can set CLEAN/REJECTED/QUARANTINED.
- **Catalog product/revision attach accepts only same-installation CATALOG_CONTENT asset that is not deleted/deletion-reserved and belongs to the product owner scope:** PRIVATE/PENDING_SCAN association is allowed during upload/scan; publication and public delivery still require CLEAN/PUBLIC plus an association pinned to the published revision.
- **PUBLIC + PENDING_SCAN, CLEAN + PRIVATE, or asset without a published TravelProductRevision association is not publicly delivered.:**
- **Catalog public delivery requires CLEAN + PUBLIC + CATALOG_CONTENT + valid usage role + currently published TravelProductRevision pointer + all deletion latches NULL.:**
- **MakeMediaPublic requires catalog.product.media.manage, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN CATALOG_CONTENT and valid Catalog owner association:** AuditEvent + Outbox are atomic.
- **Catalog media attach/publish/make-public/delivery rejects reserved, delete-started, or tombstoned MediaAsset under row lock:** historical revision associations remain immutable.

### 8.2 Kriteria penerimaan otorisasi CMS, Catalog, Pricing, dan Scheduling

Seluruh skenario menguji permission exact dari API contract dan Authorization Matrix, termasuk deny-by-default, hak akses minimum, installation/cakupan sumber daya, serta pemisahan read/manage. Permission tidak diwariskan hanya karena actor memiliki permission lain pada modul yang sama.

### Otorisasi CMS
- **Page permission separation:** `cms.page.read` hanya mengizinkan list/detail; `cms.page.create` hanya create; `cms.page.update` hanya draft update/rename-slug; `cms.page.preview` hanya preview; `cms.page.publish` hanya publish/unpublish. Read/create/update/preview tidak saling memberi hak; setiap operasi ditolak bila permission exact atau Page scope tidak ada.
- **SiteConfiguration, Navigation, and FAQ permission separation:** `cms.site_configuration.read` mengizinkan read/preview; `cms.site_configuration.manage` mengizinkan draft/publish/unpublish; `cms.navigation.read` terpisah dari `cms.navigation.manage`; `cms.faq.read` terpisah dari `cms.faq.manage`. Read-only actor tidak dapat mengubah source/draft atau mempublikasikan; manage pada satu resource tidak memberi akses ke resource lain.
- **CMS media and gallery permission separation:** `cms.media.read` hanya list/detail; `cms.media.upload` hanya upload-intent/completion; `cms.media.manage` untuk rescan/MakeMediaPublic; `cms.gallery.read` terpisah dari `cms.gallery.manage`. Upload tidak dapat menetapkan CLEAN/PUBLIC; MakeMediaPublic tetap memerlukan fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, dan owner scope. Scanner tetap workload-only.
- **Team Directory exact permissions:** `cms.team_member.read`, `cms.team_member.preview`, `cms.team_member.create`, `cms.team_member.update`, `cms.team_member.publish`, `cms.team_member.archive`, dan `cms.team_member.reorder` hanya mengizinkan operasi masing-masing. Read tidak mengizinkan preview/mutasi; preview tidak mengizinkan publish; archive tidak dapat diganti publish; seluruh command dibatasi pada installation/profile/revision scope.

### Otorisasi Catalog

- **Per-user Admin catalog permissions:** OWNER memperoleh baseline permission Catalog/Pricing yang disetujui. ADMIN tidak memperoleh role-wide grants; setiap akun hanya dapat membaca/membuat/mengubah/Review/Publish resource bila Owner memberi permission exact melalui user_permission_grants. Admin A dan Admin B harus dapat diuji dengan permission set berbeda; tidak ada approval Owner tambahan setelah grant yang diperlukan untuk pekerjaan rutin.
- **Catalog media upload and publication:** OWNER dan Admin yang memiliki grant per-akun untuk permission media terkait dapat membaca metadata media Catalog, membuat upload intent/completion, attach/detach media, dan MakeMediaPublic. Upload selalu PRIVATE/quarantine; hanya scanner dapat menetapkan CLEAN. MakeMediaPublic tetap memerlukan fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, asset CATALOG_CONTENT + CLEAN + owner association valid, delivery-latch update atomik, AuditEvent, dan OutboxMessage.
- **Negative authorization and isolation:** ADMIN tanpa grant exact ditolak; grant Catalog tidak otomatis memberi `cms.media.manage`, `cms.site_configuration.*`, Finance, Audit, Booking, Payment, Refund, PII, atau Restricted Evidence. Grant hanya membuka permission code yang diberikan. OWNER dan ADMIN sama-sama tidak dapat memintas scan/public-delivery gates.
- **Destination and ExperienceCategory:** `catalog.destination.read` terpisah dari `catalog.destination.manage`; `catalog.experience_category.read` terpisah dari `catalog.experience_category.manage`. Read tidak dapat create/update/archive; manage destination tidak memberi hak pada ExperienceCategory atau TravelProduct; foreign installation/resource ditolak.
- **TravelProduct Review evidence:** OWNER atau ADMIN dengan grant per-user `catalog.product.review` dapat mencatat Review hanya untuk current saved DRAFT revision; request memakai CSRF dan Idempotency-Key; retry payload sama mengembalikan response snapshot yang sama; revision lama/stale ditolak; bukti menyimpan reviewer/waktu, trigger database menolak insert untuk revision stale/non-DRAFT dan menolak update/delete, serta AuditEvent atomik; membuka Preview saja tidak membuat bukti Review.
- **TravelProduct lifecycle and relations:** `catalog.product.read` hanya read; `catalog.product.create` hanya create draft; `catalog.product.update` hanya draft/allowed relation updates; `catalog.product.review` hanya mencatat bukti Review current revision; `catalog.product.publish` hanya publish/unpublish current eligible revision yang memiliki bukti Review pada revision yang sama. Create/update tidak menyiratkan publish; scope product/revision wajib diperiksa.
- **Catalog media:** `catalog.product.media.read` hanya read metadata; `catalog.product.media.upload` hanya upload-intent/completion; `catalog.product.media.manage` untuk media association/media-publication actions yang ditentukan API contract. Asset wajib CATALOG_CONTENT dan owner-scoped; Catalog media permission tidak membuka CMS_CONTENT atau Finance/Restricted Evidence.
- **Itinerary:** `catalog.itinerary.read` hanya membaca variant dalam product/package scope; `catalog.itinerary.manage` create/update/deactivate. Read tidak memberi hak mutasi; variant lintas product/package atau installation ditolak.

### Otorisasi Pricing
- **Package:** `pricing.package.read` hanya membaca package; `pricing.package.manage` create/update/deactivate, inclusions, dan PackageMeetingPoint mapping. Read tidak memberi hak mutasi; package harus berada pada TravelProduct scope yang sama.
- **MeetingPoint:** `pricing.meeting_point.read` hanya membaca master; `pricing.meeting_point.manage` create/update master. Permission manage MeetingPoint tidak otomatis memberi hak mengubah package eligibility atau Departure mapping.
- **AddOn:** `pricing.add_on.read` hanya membaca AddOn; `pricing.add_on.manage` create/update AddOn; mapping AddOn ke TravelProduct menggunakan `catalog.product.update`. Tidak ada permission Pricing yang memberi akses merchandise/rental atau resource product lain.

### Otorisasi Scheduling
- **Departure read/create/update:** `scheduling.departure.read`, `scheduling.departure.create`, dan `scheduling.departure.update` masing-masing hanya mengizinkan operasi yang ditentukan. Update tidak mengizinkan cancellation; actor tanpa permission exact atau scope Departure ditolak.
- **Departure MeetingPoint mapping:** `scheduling.departure.meeting_point.manage` hanya mengubah mapping package-specific Departure Open Trip dan Private Trip katalog yang sesuai product/package/MeetingPoint/itinerary. Full replacement memerlukan Idempotency-Key + expectedUpdatedAt; session + CSRF + permission khusus + no-store wajib. `scheduling.departure.update` tidak menggantikan permission mapping; PrivateTripOffer legacy tidak dapat diubah melalui endpoint ini.
- **Departure cancellation:** `scheduling.departure.cancel` adalah permission terpisah dari departure.update dan memerlukan fresh MFA step-up, reason, expectedUpdatedAt, Idempotency-Key, Departure scope, serta AuditEvent. Permission ini tidak memberi akses ke resolution/Booking/Payment di luar command port yang diizinkan.

## 9. Rangkaian pengujian Booking, Payment, dan Scheduling

### Booking Financial Snapshot dan Midtrans PaymentAttempt

- Saat Booking dibuat, BookingPriceSnapshot harus menyimpan semua komponen harga yang dipilih, quantity/unit, unit amount, currency, subtotal, dan grand total; snapshot tidak dapat diubah setelah commit.
- Private Trip katalog publik dapat dipesan mulai satu peserta; harga per peserta dipilih dari tier yang dikonfigurasi Admin untuk jumlah/rentang peserta. Tier yang tidak ada atau ambigu harus menolak tindakan jika pemeriksaan gagal; tidak boleh fallback ke Offer atau menghitung harga dari asumsi biaya.
- Perubahan harga Package, Meeting Point, atau Add-on setelah Booking dibuat tidak mengubah snapshot maupun PaymentObligation.amount_due.
- PaymentObligation.amount_due harus sama persis dengan grand total snapshot. FULL bernilai 100%; DEPOSIT bernilai tepat 50% dan dihitung backend; BALANCE memakai collectibleBalance yang diturunkan dari paid-share peserta ACTIVE.
- Setiap PaymentAttempt memiliki provider order reference unik. Idempotency-Key dan request hash sama menghasilkan attempt yang sama; retry yang sah menghasilkan attempt baru tanpa menimpa attempt sebelumnya.
- Attempt PENDING/UNKNOWN tidak boleh memunculkan attempt payable kedua untuk stage yang sama. Get Status harus menyelesaikan status ambigu sebelum retry.
- Snap token hanya dikirim ke pemegang PublicBookingAccessGrant melalui response no-store. Server Key/Signature Secret Key tidak pernah ada di browser, response, snapshot, atau log.
- Webhook dengan signature invalid, merchant/environment salah, order reference tidak dikenal, amount/currency mismatch, atau status yang tidak diizinkan tidak membuat PaymentTransaction atau mengubah Booking menjadi lunas.
- Webhook identik yang dikirim berulang hanya menghasilkan satu efek; provider transaction reference/order reference unik dan claim idempotency dilakukan atomik.
- Webhook out-of-order, hilang, atau status ambigu memicu Get Status reconciliation. Status reversal/chargeback/refund tidak menghapus fakta transaksi historis dan harus menghasilkan state/exception yang dapat diaudit.
- Satu PaymentTransaction sukses yang diakui per obligation/stage. Duplicate successful payment, late payment setelah Booking expiry/cancellation, atau mismatch masuk PaymentException/reconciliation; tidak menggandakan participant allocation.
- BALANCE yang status suksesnya baru terverifikasi setelah callback terlambat tetap dibandingkan dengan waktu penerimaan provider terautentikasi (`settlement_time`, fallback `transaction_time`) terhadap `balance_due_at`. Jika penerimaan provider melewati H-3, PaymentAttempt menjadi `LATE_SUCCESS`, PaymentException dibuat, dan tidak ada PaymentTransaction/alokasi/konfirmasi pelunasan otomatis.
- H-3 forfeiture tidak boleh memfinalisasi peserta ketika PaymentAttempt BALANCE masih `CREATING`, `PENDING`, `UNKNOWN`, atau `EXCEPTION`, atau terdapat PaymentException OPEN/UNDER_REVIEW yang bukan late receipt BALANCE terverifikasi. Exception CLOSED/RETURNED yang sudah diselesaikan tidak terus memblokir; attempt EXCEPTION/LATE_SUCCESS tanpa row exception yang cocok tetap menunda. Pengecualian: jika Get Status Midtrans mengembalikan not-found dan attempt tidak memiliki provider_status maupun provider transaction reference setelah grace teknis 30 detik pasca-deadline, attempt lokal ditutup sebagai CANCELLED oleh worker; ini memungkinkan peserta yang belum pernah membuat transaksi provider diforfeit tanpa menganggap timeout/network error sebagai gagal. Worker merekonsiliasi status provider terlebih dahulu dan status ambigu menunda forfeiture. `LATE_SUCCESS` yang terikat pada exception late-receipt adalah fakta dana diterima setelah deadline: peserta tetap `FORFEITED`, PaymentException tetap terbuka untuk resolusi dana, dan tidak ada reaktivasi otomatis. Worker juga tidak memforfeit peserta jika Departure sudah bukan `PUBLISHED` (misalnya dibatalkan, ABORTED, atau selesai).
- PaymentTransaction yang diakui menghasilkan alokasi peserta immutable dengan total alokasi sama persis dengan nominal transaksi; duplicate callback tidak menggandakan alokasi.
- Test tidak boleh mengandalkan status/nominal yang dikirim browser sebagai bukti pembayaran.
- Booking `PENDING_PAYMENT` yang belum pernah memiliki pembayaran awal sukses tidak muncul pada `GET /admin/bookings`, workspace operasional CMS, manifest, atau hitungan peserta terdaftar Departure. Booker tetap dapat membaca statusnya sendiri melalui `PublicBookingAccessGrant`.
- `GET /admin/bookings` requires effective `booking.read`; OWNER bypasses permission checks, while ADMIN must have an active per-user `user_permission_grants` row. An ADMIN without the grant is denied even if another ADMIN has it; no role-wide ADMIN mapping is permitted. The response includes only the allowlisted Booking/Booker display/payment summary and never includes Booker email/phone or participant PII. Pagination/search/date filters are validated and bounded.
- `GET /admin/payments/attempts` default list excludes non-actionable Snap-only `PENDING`/`FAILED`/`CANCELLED` attempts without a real provider status or provider transaction reference (internal MIDTRANS_STATUS_NOT_FOUND/MIDTRANS_STATUS_NOT_SELECTED sentinels do not count) and fresh `CREATING` attempts. `UNKNOWN`, stale `CREATING`, provider-backed statuses, and exceptions remain visible; targeted Booking/order search can reveal hidden attempts for investigation. Pagination/status/search apply the same visibility predicate to data and count queries.
- CapacityAllocation untuk Booking `PENDING_PAYMENT` tetap merupakan hold kapasitas sementara selama jendela pembayaran, bukan peserta terdaftar; hold dilepas tepat satu kali setelah expiry provider diverifikasi. Hitungan peserta terdaftar/manifest tetap mengecualikan Booking tersebut.
- Setelah pembayaran awal DP 50% atau FULL 100% diverifikasi, transisi Booking menjadi `CONFIRMED` dan Booking + seluruh peserta muncul satu kali pada workspace operasional. Webhook duplikat tidak menggandakan baris, peserta, kapasitas, atau hitungan Departure.
- DP yang telah diakui menampilkan `DP Terbayar · Sisa Belum Lunas` bila masih ada collectible balance; FULL yang diakui menampilkan `Lunas`. Booking yang pernah dikonfirmasi tetap tersedia pada riwayat setelah status terminal berikutnya, tetapi peserta CANCELLED/FORFEITED tidak dihitung sebagai peserta aktif Departure.


- Open Trip Booking membuat satu Booking, participant per orang, snapshots, alokasi kapasitas dan PaymentObligation secara atomik; satu Booker-level attestation mencakup seluruh peserta.
- Booker dapat mengisi seluruh participant forms dalam satu checkout; tidak ada participant self-confirmation, guardian flow, customer account, OTP atau intake link.
- Setiap BookingParticipant menyimpan checkout slot ID yang sesuai; NIK peserta harus tervalidasi, terenkripsi, dimasking, dan tidak terekspos pada log/telemetry. Checkout tidak meminta foto/scan KTP.
- **DP tetap 50%:** CHECK `payment_obligations_deposit_amount_ck` menegakkan `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE. Uji target dengan `amount_due=100.00`: 50.00 diterima; 49.99, 50.01, 99.99, 100.00, dan NULL ditolak. FULL menggunakan 100% tanpa `deposit_amount`. PaymentObligation bersifat agregat per Booking. Preflight migration harus mendeteksi seluruh kewajiban legacy dengan `deposit_amount <> ROUND(amount_due * 0.50, 2)`; bila ada, migration berhenti tanpa mengubah nilai historis dan memerlukan rekonsiliasi eksplisit.
- PrivateTripRequest/Offer adalah legacy/deferred dan tidak digunakan pada V1. Private Trip katalog membuat Booking langsung dengan Departure + PricePackage tier; custom destination di luar katalog ditangani NUN di luar sistem.
- Meeting Point dan itinerary snapshots konsisten.
- FULL 100% atau satu DP agregat tepat 50% per Booking + satu pelunasan seluruh sisa; nominal DP dihitung di sisi server tanpa input persentase/nominal dari client.
- Satu Booking memiliki satu PaymentObligation dan transaksi provider agregat. Setiap transaksi terverifikasi dialokasikan ke peserta melalui ledger internal; total alokasi harus sama dengan transaksi sumber. Sisa kewajiban, paid-share, refund ceiling, dan forfeiture dihitung per peserta.
- PaymentTransaction, PaymentObligation status (`UNPAID`/`PARTIALLY_PAID`/`PAID`), dan Booking state (`PENDING_PAYMENT`/`CONFIRMED`/...) tidak disatukan. Booking `CONFIRMED` dapat bersamaan dengan PaymentObligation `PARTIALLY_PAID`. PaymentSubmission/PaymentVerification hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans.
- Underpayment/overpayment masuk exception review yang ditinjau Admin; tidak boleh otomatis menandai pembayaran lunas atau mengubah kapasitas.
- **callback authenticity:** invalid signature/provider authenticity ditolak dan dicatat sebagai security event; tidak membuat PaymentTransaction, PaymentException, atau Booking transition.
- **provider event idempotency:** duplicate/replayed event dengan provider event/reference sama tidak membuat PaymentTransaction/allocation/Outbox kedua; same key with different canonical payload conflicts.
- **authoritative status:** pending/authorize/unknown/non-final provider status tidak diakui sebagai pembayaran sukses; Get Status API digunakan untuk rekonsiliasi status yang meragukan.
- **amount/currency/stage binding:** callback order/reference yang tidak cocok dengan Booking, PaymentObligation, payment stage, amount, atau currency ditolak atau masuk exception tanpa melunasi obligation.
- **provider timestamp:** received_at memakai timestamp transaksi provider tervalidasi, bukan waktu callback diterima; callback terlambat untuk pembayaran yang terjadi sebelum deadline tidak salah dianggap pembayaran terlambat.
- **expired Booking:** pembayaran yang benar-benar terjadi setelah instruksi expired atau callback untuk Booking EXPIRED/CANCELLED masuk PaymentException/reconciliation; tidak mengonfirmasi Booking atau reacquire capacity otomatis.
- **atomic recognition:** PaymentTransaction + participant allocations + obligation/Booking transition + idempotency/audit/outbox commit atomik; jumlah allocation sama dengan amount sumber.
- **no customer proof upload:** tidak ada public upload intent, PaymentSubmission, PAYMENT_PROOF MediaAsset, file storage, atau Admin binary proof access untuk transaksi Midtrans NUN V1.
- **Finance audit read:** payment.transaction.read hanya membaca transaksi provider yang diakui beserta provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan; tidak mengubah transaksi atau membuka raw payload/secret/PII.
- **Midtrans-only exception boundary:** Admin menelusuri PaymentException melalui Get Status Midtrans; tidak ada aplikasi receipt manual, transfer langsung ke Owner, atau aksi mark-paid. Screenshot/struk yang dikirim via WhatsApp hanya konteks pencarian. Status UNKNOWN/tidak tersedia tetap unresolved sampai provider dapat diverifikasi.
- **instruction creation:** provider order reference dibuat di sisi server, unik, dan terikat pada tepat satu PaymentObligation + payment stage; client tidak dapat menentukan amount/currency/order ID.
- **instruction snapshot integrity:** payment method/display snapshot immutable setelah diterbitkan; hanya termasuk daftar izin customer-display fields yang disimpan; merchant secret, auth token, raw provider response/webhook, dan PII ditolak.
- **Booker display boundary:** hanya Booker dengan PublicBookingAccessGrant untuk Booking yang sama dapat membaca instruksi provider; reference saja atau cookie Booking lain ditolak.
- **transaction/attempt binding:** PaymentTransaction mengacu pada PaymentAttempt yang benar dan provider transaction reference unik; satu attempt/stage tidak menghasilkan transaksi yang diakui ganda.
- **signature-secret rotation:** notification signature hanya tervalidasi dengan Signature Secret Key aktif pada merchant/environment; secret tidak muncul di logs/config artifacts; rotasi dual-secret overlap bekerja dan secret lama ditolak setelah revoke.
- **abandoned checkout retention boundary:** sebelum 7 hari setelah provider expiry/terminal terakhir, PII tidak dibersihkan oleh job; tepat setelah due time + provider terminal verification, PII Booker dan detail personal peserta dihapus/di-anonymize secara idempotent sementara tombstone Booking/PaymentObligation/PaymentAttempt non-PII tetap tersedia.
- **cleanup fail-closed:** attempt UNKNOWN, status provider ambigu, Get Status gagal, webhook sukses tertunda, PaymentException/reconciliation unresolved, atau ada bukti pembayaran yang harus dipertahankan membuat cleanup defer/no-action; cleanup tidak boleh menghapus PaymentTransaction, PaymentException evidence, atau audit finansial yang wajib.
- **late webhook and cleanup race:** webhook sukses yang diverifikasi lebih dahulu mencegah cleanup; cleanup yang memperoleh lock dan memverifikasi semua attempt terminal harus tetap mempertahankan tombstone yang dapat mengenali event terlambat dan mengarahkan dana yang tidak dapat diakui ke exception, tanpa mengaktifkan Booking atau kapasitas otomatis.
- **bounded/idempotent scheduled execution:** job berjalan dengan database time, batch terbatas, lease/fencing, dan dapat diulang/paralel tanpa penghapusan ganda, deadlock, atau PII yang masuk AuditEvent/log; tidak memerlukan layanan scheduler pihak ketiga.
- **durable webhook acknowledgement:** handler tidak mengembalikan 2xx sebelum provider event/inbox idempotency claim tersimpan durable; DB failure menghasilkan non-2xx; response cepat tidak menunggu provider API atau proses bisnis.
- **stable event identity and collision:** duplicate event identik di-ACK tanpa side effect; event/transaction reference sama dengan canonical payload berbeda masuk quarantine/security alert; dedupe key tidak bergantung received-at.
- **monotonic status:** PENDING/EXPIRE/CANCEL/DENY yang datang terlambat tidak menurunkan status SETTLEMENT/CAPTURE; callback out-of-order memicu Get Status API dan hanya state provider terkini yang dapat memengaruhi domain.
- **Get Status authority and scope:** di sisi server status lookup dicocokkan dengan merchant/environment/order/transaction ID/amount/currency/payment method; public client tidak dapat memanggil reconciliation atau memaksa paid.
- **provider timestamp semantics:** transaction_time dan settlement_time disimpan terpisah bila tersedia; received_at memakai timestamp provider yang menunjukkan status sukses/settled, bukan callback receive time atau waktu transaksi dimulai.
- **notification parser and transport:** HTTPS-only/no redirect, unknown additive JSON fields diabaikan aman, missing/malformed required fields ditolak, signature compare constant-time, dan raw body/secret tidak disimpan.
- **reconciliation worker safety:** pending/uncertain/missing-callback reconciliation dibatasi rate/concurrency, retry/backoff, idempotency, audit, dan tidak membuat PaymentTransaction ganda.
- **Daftar dan detail transaksi:** membatasi cakupan data, meminimalkan field, memisahkan izin baca, menjaga perilaku read-only, mencatat akses sensitif, dan menyamarkan metadata event provider sesuai kontrak audit transaksi.
- **scoped list:** transaction list hanya mengembalikan transaksi dalam Booking/obligation scope yang diizinkan; cross-Booking enumeration ditolak.
- **detail minimization:** detail menampilkan provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan; tidak menampilkan raw webhook payload, signature, credential, full NIK, atau kunci penyimpanan.
- **permission separation:** `finance.read` atau `payment.obligation.read` saja tidak otomatis memberi akses transaction detail bila `payment.transaction.read` tidak diberikan.
- **read-only:** endpoint list/detail tidak mengubah PaymentTransaction, PaymentObligation, Booking, allocation, PaymentException, atau Refund.
- **audit sensitive access:** akses transaction detail yang ditetapkan sensitif menghasilkan AuditEvent teredaksi tanpa secret/PII berlebih; audit failure mengikuti menolak tindakan jika pemeriksaan gagal policy.
- **no provider-event disclosure:** provider event/idempotency metadata yang dibaca Admin disanitasi; internal payload/signature/secret tidak pernah diekspos.
- Cancellation request tidak otomatis cancel/release/refund.
- Operator cancellation menyediakan pilihan 100% refund dana diterima atau no-cost reschedule.
- Refund berstatus PAID hanya setelah satu RefundPayout berhasil dengan nominal tepat sama dengan approved_amount serta bukti/referensi terpenuhi; pencairan kedua untuk Refund yang sama ditolak.
- Pencairan yang gagal tidak dihitung sebagai uang keluar.
- Nilai Refund yang disetujui boleh parsial terhadap paid-share peserta sesuai policy snapshot. Namun satu Refund wajib dibayar melalui tepat satu payout sukses dengan nominal sama dengan `approved_amount`; payout parsial terhadap `approved_amount` dan payout sukses kedua untuk Refund yang sama dilarang. Retry hanya membuat `RefundPayoutAttempt` baru; attempt gagal bukan fakta uang keluar. Target schema menegakkan UNIQUE (`refund_id`) pada `refund_payouts`.
- Expiry/reschedule/worker retry idempotent; policy refund final H-14/H-7/H-0 wajib diuji terhadap snapshot Booking.

### 9.1 Pengujian RBAC, delegasi, dan siklus hidup role
- **V1 role allowlist:** katalog role manusia hanya mengembalikan `OWNER` dan `ADMIN`; `FINANCE`, `CONTENT_EDITOR`, dan `OPERATIONS` tidak diprovision atau dapat di-assign pada V1.
- **per-user V1 permission grants:** role ADMIN tidak memiliki role-wide permission mapping. Admin default-deny sampai Owner memberikan grant granular per akun; dua akun Admin dapat memiliki permission set berbeda. Grant/revoke dicatat dengan actor, reason, timestamp, dan AuditEvent; histori revoke dipertahankan.
- **Owner grant boundary:** `OWNER` hanya dibuat melalui bootstrap deployment; tidak dapat di-grant/revoke melalui Admin API dan tidak muncul sebagai opsi grant UI.
- **Owner user administration:** `OWNER` dapat menggunakan `identity.user.read/invite/manage` dan `identity.session.revoke`; `ADMIN` tanpa grant eksplisit tidak dapat membaca/mengundang/mengelola staf atau mencabut session user lain.
- **SiteConfiguration Owner boundary:** `OWNER` dapat membaca/mengelola SiteConfiguration; `ADMIN` ditolak untuk `cms.site_configuration.read/manage` pada baseline V1.
- **role catalog read:** `identity.role.read` dapat membaca role/permission catalog dan current grants yang aman; tanpa permission ditolak.
- **valid grant:** grant hanya untuk role existing yang secara eksplisit delegable dan target User INVITED/ACTIVE; current assignment terbentuk satu kali.
- **delegation ceiling:** tolak grant bila actor tidak memiliki delegation allowlist atau role target membawa permission di luar delegation ceiling actor, termasuk privilege tidak langsung.
- **self-target denial:** actor tidak dapat grant/revoke role pada akunnya sendiri atau memakai user lain untuk menaikkan permission dirinya.
- **catalog protection:** Admin runtime tidak dapat create/update/delete Role, Permission, atau RolePermission; system role tidak dapat diubah/dihapus melalui API.
- **revoke effectiveness:** setelah revoke commit, effective permission hilang pada request berikutnya karena assignment dibaca ulang dari database; tidak ada permission cache lintas-request pada runtime V1.
- **inactive target:** SUSPENDED/DISABLED/unknown user tidak dapat menerima grant atau memakai permission; tidak ada resource enumeration.
- **concurrent grant:** grant identik paralel menghasilkan satu current assignment dan satu logical USER_ROLE_GRANTED AuditEvent; replay key sama mengembalikan hasil aman.
- **grant idempotency conflict:** key sama dengan target/role/reason payload berbeda menghasilkan conflict; tidak membuat grant kedua.
- **role revoke idempotency:** revoke role ADMIN menghapus current user_roles assignment sekali; replay identik aman.
- **permission grant/revoke:** Owner dapat grant/revoke setiap permission code kepada satu akun ADMIN; Admin tidak dapat self-grant atau mendelegasikan. Grant aktif unik per pasangan User/Permission; revoke menandai revoked_at/revoked_by tanpa menghapus histori. Percobaan UPDATE field lain atau DELETE grant ditolak database. Revoke menghilangkan effective permission pada request berikutnya; audit failure rollback mutasi.
- **step-up and reason:** grant/revoke ditolak untuk missing/stale step-up, missing reason, missing idempotency, atau wrong session masa kesegaran verifikasi.
- **atomic audit and scope:** AuditEvent failure membatalkan grant/revoke; actor di luar target/delegation scope ditolak tanpa perubahan permission.

### 9.2 Pengujian envelope AuditEvent, integritas, dan penyamaran data
- **human actor:** HUMAN event mewajibkan actor_user_id valid dan tidak menerima actor_reference sebagai pengganti.
- **workload actor:** SYSTEM_WORKER/PROVIDER/BOOTSTRAP event menggunakan actor_reference termasuk daftar izin dan actor_user_id NULL; tidak membuat User palsu.
- **actor envelope constraints:** kombinasi actor_type/actor_user_id/actor_reference yang tidak sah ditolak oleh database/application validation.
- **request/job correlation:** HTTP event mencatat server request_id; worker event membawa stable job/correlation reference tanpa menerima client-supplied spoofed identity.
- **action/entity taxonomy:** action code dan entity type mengikuti allowlist per domain; event menyebut actor, target entity, optional subject, outcome, dan timestamp.
- **RBAC before/after:** USER_ROLE_GRANTED/REVOKED merekam role code dan target User secara tepat; tidak menyimpan full User/Role object atau credential.
- **Finance audit payload:** Expense void, FinanceAdjustment, reconciliation, dan report export/download merekam reason, actor, target, amount/currency bila relevan, serta idempotency/job reference tanpa PII berlebihan.
- **secret redaction:** password/hash, session/cookie/token, TOTP/recovery code, encryption key/ciphertext, provider secret/raw payload, full NIK, evidence bytes, kunci penyimpanan, dan URL bertanda tangan tidak muncul di AuditEvent.
- **payload allowlist:** before_data/after_data/metadata mengikuti schema per action, ukuran/depth limit, dan denylist; unknown sensitive keys ditolak atau dihapus.
- **reason/legal basis:** reason wajib untuk privilege change, Finance void/adjustment/reconciliation, sensitive read/disclosure; legal_basis_reference wajib hanya pada action yang secara policy memerlukannya.
- **denied/failed outcomes:** DENIED/FAILED event tidak mengubah state bisnis; response tidak membocorkan data target di luar scope.
- **menolak tindakan jika pemeriksaan gagal transaction:** kegagalan AuditEvent pada sensitive mutation membatalkan perubahan bisnis dalam transaction yang sama.
- **append-only enforcement:** runtime DB role dan defensive trigger menolak UPDATE/DELETE atas AuditEvent, termasuk lewat direct SQL runtime credentials.
- **audit read boundary:** audit.read diperlukan, filter termasuk daftar izin/pagination bounded, response sanitized; audit read tidak memberi akses ke evidence/secret atau kemampuan mutasi event.
- **audit-read access telemetry:** setiap request audit.read termasuk DENIED/FAILED menghasilkan satu record minimal pada security-access telemetry terpisah; telemetry tidak berisi event payload/hasil query/PII/secret dan tidak memanggil AuditRecordPort (no recursive event). Jika telemetry write gagal, endpoint audit read menolak tindakan jika pemeriksaan gagal.
- **telemetry integrity and retention:** telemetry memiliki append-only writer, integrity/sequence verification, least-privilege read, alert atas gap/tamper, dan retention/access policy terpisah; restore tidak boleh diam-diam menghapus atau memundurkan sequence telemetry.

### 9.3 Pengujian undangan dan siklus hidup staf
- **permission gate:** direktori staf hanya dapat dibaca dengan `identity.user.read`; missing/revoked permission ditolak.
- **termasuk daftar izin query:** filter status/role/email dan pagination menerima hanya parameter allowlist serta batas page/pageSize; invalid/oversized query ditolak.
- **response minimization:** response tidak memuat password/hash, session identifier/token, MFA secret, recovery code, invitation/reset token, atau PII yang tidak diperlukan.
- **lifecycle visibility:** status INVITED/ACTIVE/SUSPENDED/DISABLED ditampilkan secara konsisten tanpa membuka credential atau mengubah lifecycle melalui read endpoint.
- **status allowlist:** hanya INVITED, ACTIVE, SUSPENDED, DISABLED; transisi mengikuti katalog lifecycle dan DISABLED terminal.
- **invitation token storage:** token acak, hash-only, expiry-bound; plaintext tidak muncul pada DB, logs, AuditEvent, analytics, atau plaintext Outbox.
- **invitation accept:** token valid terikat ke user/email; password setup, token consumption, email verification, status ACTIVE, dan AuditEvent atomik.
- **invitation expiry/replay:** token expired, revoked, consumed, malformed, atau untuk target berbeda ditolak tanpa perubahan state.
- **resend/revoke:** resend membatalkan token outstanding sebelumnya; revoke membuat token tidak dapat digunakan; concurrent resend/accept memiliki satu pemenang.
- **invitation idempotency:** key/payload sama aman; key sama payload berbeda conflict; role assignment tidak dapat diselundupkan melalui invitation.
- **no default credentials:** tidak ada default password, shared Owner, atau MFA secret bawaan; bootstrap harus authorized dan auditable.
- **transition guard:** INVITED→ACTIVE hanya melalui invitation acceptance; ACTIVE→SUSPENDED/DISABLED; SUSPENDED→ACTIVE/DISABLED; DISABLED terminal.
- **self-target denial:** actor tidak dapat suspend/disable akun sendiri; reactivation hanya untuk target SUSPENDED.
- **step-up/reason/idempotency:** lifecycle mutation ditolak tanpa fresh TOTP step-up sesi yang sama, reason, atau Idempotency-Key.
- **atomic audit:** kegagalan AuditEvent membatalkan perubahan User/invitation.
- **concurrent transitions:** stale expected state/version dan request bersamaan tidak menghasilkan dua transisi yang bertentangan.
- **email delivery safety:** secret invitation hanya dikirim ke target; retry memakai encrypted short-lived delivery envelope; tidak ada token pada telemetry.
- **disabled terminal:** tidak ada endpoint reactivation untuk DISABLED; historis User dan referensi tidak cascade-delete.

### 9.4 Pengujian pencabutan sesi dan otorisasi masa berlaku verifikasi
- **revoke-all coverage:** semua session target dicabut, termasuk MFA_PENDING.
- **atomic status/revocation:** suspend/disable, revoke sessions, AuditEvent berada dalam transaction boundary yang sama.
- **old cookie denied:** cookie/token dari session revoked ditolak pada request berikutnya, lintas API instance.
- **current authorization state:** setelah suspend/disable/revoke role commit, request berikutnya membaca ulang status User dan assignment permission dari database; tidak ada permission cache lintas-request pada runtime V1.
- **MFA challenge denied:** MFA_PENDING yang dicabut atau milik User non-ACTIVE tidak dapat menyelesaikan TOTP/recovery.
- **reactivation does not restore:** SUSPENDED→ACTIVE tidak mengaktifkan session/cookie/challenge lama.
- **idempotent revoke:** revoke-all replay identik aman; concurrent revoke/status change tidak menghidupkan session.
- **refresh boundary:** tidak ada refresh-token endpoint V1; bila kelak ditambahkan, wajib memeriksa User status dan session revocation yang sama.

### 9.5 Pengujian rotasi kode pemulihan mandiri
- **current-session ownership:** hanya sesi penuh milik current user yang dapat merotasi recovery code; MFA_PENDING, target user ID, dan staff RBAC permission tidak menjadi jalur otorisasi.
- **fresh same-session TOTP:** rotation memerlukan fresh TOTP step-up dari sesi yang sama; recovery-code login atau step-up pada session lain tidak memenuhi guard; masa kesegaran verifikasi dikonsumsi setelah rotation.
- **atomic replacement:** seluruh unused code lama direvoke dan hash code baru disimpan dalam satu transaksi; AuditEvent wajib atomik; kegagalan transaksi mempertahankan set lama.
- **one-time disclosure and redaction:** plaintext set baru hanya dikembalikan sekali setelah commit; tidak masuk DB, log, AuditEvent, Outbox, telemetry, atau response berikutnya.
- **concurrent rotation:** dua request memakai masa kesegaran verifikasi yang sama tidak dapat menghasilkan dua set valid; hanya satu rotation berhasil dan request berikutnya memerlukan fresh step-up baru.

### 9.6 Pengujian gerbang kebijakan pemulihan MFA dengan bantuan Admin
- **no generic reset:** Admin tidak dapat reset/revoke credential melalui generic user update atau RBAC permission.
- **self-service separation:** Admin reset tidak menggunakan current-user recovery rotation atas target user.
- **identity verification:** workflow belum dapat diaktifkan sebelum independent target identity verification policy disetujui ZiroCraft.
- **dual-control gate:** enforce keputusan dual-control setelah policy ditetapkan; tidak menganggap satu operator cukup secara default.
- **session and enrollment safety:** setiap approved reset mencabut semua session dan mengharuskan re-enrollment satu kali dengan expiry; tidak ada bypass/default secret.
- **audit and notification:** actor, target, approver bila berlaku, reason, outcome, dan out-of-band notice dicatat tanpa secret.

### 9.7 Pengujian pemulihan dan perubahan kata sandi
- **enumeration resistance:** request untuk email unknown, unverified, INVITED, ACTIVE, SUSPENDED, dan DISABLED menghasilkan response shape/status generik yang sama; timing tidak menjadi oracle yang praktis.
- **eligibility:** hanya User ACTIVE + email_verified_at yang menerima delivery; invitation acceptance tetap jalur untuk INVITED.
- **token storage/delivery:** reset token random 32-byte, SHA-256 hash-only, expiry-bound; plaintext tidak masuk DB/log/AuditEvent/analytics/Outbox plaintext/referrer/telemetry.
- **token expiry/sekali pakai:** expired, consumed, revoked, malformed, atau salah User token ditolak tanpa perubahan password.
- **resend semantics:** request baru revoke token outstanding sebelumnya; hanya satu token outstanding per User.
- **atomic reset:** password_hash update, token consume, all-session revoke termasuk MFA_PENDING, dan AuditEvent satu transaksi; audit failure rollback seluruhnya.
- **concurrent confirmation:** dua confirm paralel menghasilkan tepat satu sukses; final password/session state konsisten.
- **MFA preservation:** reset password tidak menghapus TOTP credential/recovery codes; login berikutnya tetap MFA_REQUIRED.
- **no auto-login:** reset sukses tidak membuat session; user harus login ulang dan menyelesaikan MFA.
- **rate limit/origin:** request/confirm dilindungi durable account+IP rate limit, Origin/CSRF, no-store; tidak ada permanent lockout.
- **password policy:** minimum 12, maximum 128, no silent truncation, common/breached password deny bila checker tersedia; plaintext tidak dikirim ke pihak ketiga.
- **self-service only:** Admin tidak dapat reset password target user; reset/change selalu terikat pada self identity dan verified recovery context.
- **password change:** current password wajib benar; MFA-enabled user memerlukan same-session fresh TOTP step-up; all sessions revoked dan cookie clear.
- **password audit redaction:** PASSWORD_RESET_REQUESTED/COMPLETED, PASSWORD_CHANGED, DENIED event tidak memuat password/hash/token/email plaintext; anonymous request memakai SYSTEM_WORKER identity + HMAC scope dan tidak mengungkap account match.

### 9.8 Pengujian bootstrap Owner pertama dan pemulihan akses istimewa
- **no public bootstrap:** tidak ada HTTP/public signup route untuk first Owner atau last-operator recovery.
- **authorized deployment actor:** bootstrap hanya menerima authorized ZiroCraft deployment identity; event actor_type BOOTSTRAP, actor_user_id NULL, stable actor_reference.
- **empty installation guard:** bootstrap hanya berhasil pada installation yang belum memiliki completion marker dan belum memiliki Owner grant aktif.
- **fixed role assignment:** bootstrap hanya memberi role Owner yang berasal dari versioned deployment catalog; input tidak dapat memilih arbitrary role/permission.
- **invitation/password separation:** bootstrap menghasilkan INVITED User + invitation token hash-only; password hanya dibuat oleh recipient melalui invitation acceptance.
- **transaction/audit:** User, invitation, fixed Owner grant, completion marker, dan BOOTSTRAP AuditEvent atomik; audit failure rollback.
- **idempotency/concurrency:** operation reference + payload sama idempotent; payload berbeda conflict; dua bootstrap paralel hanya satu sukses.
- **secret hygiene:** email/token/password tidak muncul pada shell history, stdout/stderr, CI/deployment logs, DB plaintext, atau AuditEvent.
- **forced MFA:** setelah invitation acceptance, Owner hanya dapat mengakses current-user MFA enrollment/verification dan logout/session endpoints; seluruh privileged Admin/business permission ditolak sampai TOTP credential verified.
- **break-glass two-person:** last privileged operator recovery ditolak tanpa independent owner verification + requester/approver berbeda + valid time-bound authorization; tidak ada single-person bypass.
- **recovery audit/post-review:** recovery tooling menulis immutable BOOTSTRAP AuditEvent, revokes all sessions, forces MFA re-enrollment, dan menyimpan post-event review reference tanpa secret.
- **no direct credential mutation:** direct SQL password/MFA credential edits, dummy account, shared password, atau reopen bootstrap marker tidak menjadi supported recovery path.

### 9.9 Pengujian pemulihan status keamanan Identity tanpa RCJ
- **session invalidation:** setelah restore, seluruh session hasil snapshot termasuk MFA_PENDING dianggap tidak tepercaya dan ditolak. Uji mekanisme invalidasi global/session-key rotation yang tersedia; cookie lama tidak boleh valid kembali setelah layanan dibuka.
- **privileged credential recovery:** autentikasi privileged tetap ditutup sampai Owner dan akun privileged diverifikasi melalui sumber operasional tepercaya. Password reset dan MFA re-enrollment terkontrol dilakukan bila credential state tidak dapat dipastikan; tidak ada default password atau MFA bypass.
- **User/RBAC reconciliation:** operator memverifikasi status User dan role assignment dari sumber tepercaya yang tersedia. Jika status SUSPENDED/DISABLED atau role revoke setelah restore point tidak dapat dipastikan, akses privileged tetap ditolak; snapshot lama tidak dianggap sebagai bukti state terkini.
- **quarantine and operator sign-off:** API/authentication dan worker sensitif tidak dibuka sebelum checklist restore, bukti verifikasi, pengecualian, dan persetujuan operator tercatat. Missing/ambiguous evidence mempertahankan quarantine; tidak ada automatic journal replay.
- **key recovery:** backup encryption key dan MFA envelope V1/V2 hanya digunakan dengan key version yang sah. Missing key, tampered ciphertext, atau premature key retirement tidak memiliki plaintext/bypass fallback. V1 tidak memiliki journal signing key.

### Skenario penerimaan Outbox dan Notifikasi

| Area | Acceptance criteria |
|---|---|
| API + PostgreSQL | Source business mutation and OutboxMessage commit in one transaction; rollback leaves neither source mutation nor Outbox row; no worker can observe uncommitted event |
| PostgreSQL concurrency | `FOR UPDATE SKIP LOCKED`/equivalent lease claim prevents two workers holding the same active lease; parallel workers can claim different eligible rows without starvation |
| Worker + PostgreSQL | Crashed worker lease expires; another worker safely reclaims row; stale lease owner cannot mark a reclaimed row processed |
| Worker/provider adapter | Provider timeout after successful send may retry; stable event/delivery idempotency prevents duplicate external effect where provider supports it; attempts remain recorded |
| Worker | Retryable timeout/5xx uses bounded exponential backoff with jitter and maximum attempts/age; every attempt is append-only; no unbounded hot loop |
| Worker | Permanent 4xx follows failure taxonomy and reaches DEAD_LETTER/peringatan without mutating source business state |
| Worker | Unsupported event/schema version is rejected safely, redacted, dead-lettered and alerted; payload is never guessed or silently reinterpreted |
| API + authorization | Replay requires `outbox.replay`, fresh MFA step-up, non-empty reason, `Idempotency-Key`, and DEAD_LETTER state; exact replay returns first result, changed payload conflicts, non-DEAD_LETTER returns `OUTBOX_NOT_REPLAYABLE`; event/payload/aggregate/deduplication identity remain immutable and AuditEvent commits atomically |
| Keamanan | Worker uses identitas beban kerja, not Admin session; Outbox Admin views and error fields redact PII, NIK, evidence, credentials, provider secrets and raw payload |
| API + PostgreSQL | Create/update requires `notification.template.manage` and `Idempotency-Key`; `(code, channel)` uniqueness and channel/content allowlist enforced; PUT requires `expectedUpdatedAt`, stale value conflicts; exact replay does not duplicate AuditEvent |
| API + PostgreSQL | One NotificationDelivery per OutboxMessage/normalized recipient/channel; attempt number unique and append-only; retry never overwrites prior attempt |
| API/security | Delivery list exposes recipient hash/masked value only; provider credentials and raw response payload are never returned; `notification.delivery.read` is separate from template permissions |
| Integration | WhatsApp Automation default OFF; when OFF no new WhatsApp delivery is sent or accumulated for later bulk replay; booking/payment success remains independent; manual Admin fallback remains available |
| Integration + PostgreSQL | Provider failure/dead-letter/replay never rolls back or mutates committed Booking/Payment/Operations source facts; retry/replay changes only delivery/outbox state and audit metadata |
| Worker + PostgreSQL | Expired lease is reclaimable; stale worker cannot complete/update after lease ownership changes; DB time is authoritative |
| Worker | Transient failure uses bounded exponential backoff + jitter; default 12 attempts (configurable per adapter) leads to DEAD_LETTER and alert; no unbounded retry loop |
| Worker/provider adapter | Timeout after possible provider success performs idempotent retry or provider lookup before repeated side effect; duplicate external effect is prevented |
| API + worker | Admin replay only from DEAD_LETTER with permission, step-up, reason and Idempotency-Key; payload/event/dedupe key remain unchanged and domain guards re-run |
- Expense void/adjustment append-only dan memiliki reason/audit.
- Reconciliation tidak melebihi source transaction.
- Outbox enqueue berada dalam source transaction; rollback tidak mengirim.
- Worker claim/lease/reclaim, backoff, max attempts, dead-letter dan alert diuji.
- At-least-once duplicate delivery tidak menghasilkan duplicate business effect.
- Notification/provider outage tidak membatalkan source transaction yang telah commit.
- Meta credential hanya dibaca dari secret store/environment; tidak pernah masuk database, CMS response, AuditEvent, Outbox payload, log, backup plaintext, atau error response.
- Owner CMS tidak meminta token/ID teknis; tanpa konfigurasi developer yang valid, UI menjelaskan status belum siap dan menolak enable.
- WhatsApp ON/OFF memerlukan Owner + MFA step-up; OFF menghentikan pengiriman baru dan tidak menyebabkan backlog blast ketika ON kembali.
- Konfirmasi pembayaran dibuat per peserta, dikirim ke nomor peserta, dan Booker menerima ringkasan tanpa kode peserta lain; nomor sama dideduplikasi tanpa membocorkan data peserta lain.
- H-7/H-3 hanya dikirim kepada peserta ACTIVE yang memiliki sisa pembayaran pada window Asia/Jakarta; H-2 hanya setelah status FORFEITED final dan rekonsiliasi attempt/provider selesai.
- Template WhatsApp hanya dikirim setelah status template approved pada Meta; template draft/rejected/paused tidak dapat digunakan.
- Webhook memverifikasi challenge/signature, menolak signature invalid/replay/cross-installation, dan memproses delivery status idempoten.
- Provider timeout/5xx retry bounded; attempt append-only; delivery status delivered/read/failed dipetakan aman; duplicate webhook tidak menggandakan perubahan.
- Test send memakai nomor yang diizinkan/nomor Owner dan menampilkan peringatan biaya produksi; environment test tidak menghubungi peserta nyata.
- Participants workspace memisahkan `participant.read` dari `participant.pii.read`; NIK/full identity tidak ikut list/detail umum dan memerlukan permission/step-up khusus.

## 10. Rangkaian pengujian Operations, Riwayat Departure, dan Restricted Evidence

Skenario Restricted Evidence adalah capability Core generik yang opsional per instalasi. Seluruh jalur KTP/Restricted Evidence tetap nonaktif pada NUN V1; tidak ada perubahan keputusan NIK-only checkout. Skenario manifest/history mengikuti batas operasional NUN: tidak ada attendance/check-in workflow dan tidak ada klaim bahwa peserta benar-benar hadir/berangkat.

### Manifest Peserta
- **Manifest read requires operations.manifest.read and participant.pii.read:** missing either permission denies the request.
- **Aktor harus memiliki akses ke Departure yang diminta:** referensi lintas Departure atau lintas instalasi menghasilkan penolakan aman atau not-found.
- **Only Booking CONFIRMED records are eligible:** PENDING_PAYMENT, EXPIRED, CANCELLED, and other non-confirmed bookings are excluded.
- **Manifest cohort harus cocok dengan assignment aktif:** Booking CONFIRMED + participant ACTIVE + BookingParticipantDepartureAssignment ACTIVE + CapacityAllocationParticipant ACTIVE pada CapacityAllocation ACTIVE di Departure yang sama dengan assignment. `bookings.departure_id` adalah Departure checkout dan bukan current Departure setelah reschedule parsial.
- **Only BookingParticipant ACTIVE rows are included in active manifest:** CANCELLED/FORFEITED participants are excluded.
- **Manifest contains only registered participants and never infers attendance, check-in, present/absent, or actual departure.:**
- **`participantReference` bersifat opaque dan stabil dalam response yang diotorisasi:** NIK mentah, database key, atau locator evidence tidak boleh terekspos.
- **bookingReference is a safe business reference and cannot be used as an authorization credential for another endpoint.:**
- **`fullName` hanya dikembalikan sesuai kontrak permission manifest:** atribut identitas tambahan tidak boleh ikut disertakan secara implisit.
- **phoneMasked exposes only the last four digits:** raw phone requires a separate scoped participant PII use case and audit.
- **Intake completeness is a non-PII termasuk daftar izin projection:** it never includes NIK, address, health notes, emergency contact, or uploaded evidence.
- **Manifest never includes DOB, gender, NIK/ciphertext, registered address, hiking booking code, emergency-contact data, health/allergy notes, or free-text special notes.:**
- **Full identity verification is a separate use case requiring participant.identity.read_full, fresh MFA step-up, reason, Booking/Participant scope, and AuditEvent.:**
- **Manifest cache/export/list projections preserve the same field allowlist and cannot be widened by query filters, sorting, or pagination.:**

### Riwayat Keberangkatan
- **History read requires operations.departure_history.read and authorized Departure scope:** another Departure's history cannot be enumerated.
- **Snapshot roster kru pada Departure History:** finalisasi menyimpan nama tampilan dan label peran kru, tidak menyimpan nomor telepon pribadi; snapshot peserta hanya menyimpan referensi peserta terdaftar tanpa nama/NIK/dokumen atau status kehadiran; revision lama immutable dan koreksi membuat revision baru.
- **Pencarian detail riwayat memverifikasi bahwa record riwayat dimiliki Departure yang diminta/diotorisasi dan tidak memperlakukan `historyId` sebagai kredensial.**
- **Finalisasi pertama hanya diizinkan setelah Departure mencapai state terminal dan event/resolution pembatalan oleh operator terkait juga terminal.**
- **First finalization creates revision 1 atomically with immutable Departure, product, schedule, Meeting Point, itinerary, roster, Booking, and registered-participant references.:**
- **History snapshot includes participants ever registered through an allocation on that Departure, including RELEASED allocations from reschedule/cancellation:** it does not assert attendance.
- **Participants never allocated to the Departure are excluded:** duplicate allocation history resolves to one participant reference under the defined snapshot rule.
- **Snapshot contains opaque participant references and necessary historical display facts only:** it excludes full NIK, identity documents, payment proof, Restricted Evidence, and unnecessary PII.
- **Finalization is a separate Admin action:** TripExecution complete/abort never creates Departure History automatically.
- **Correction appends revision N+1 with reason, actor, expectedUpdatedAt, Idempotency-Key, step-up, and AuditEvent:** prior revisions/snapshots are immutable.
- **Concurrent finalization/correction serializes on Departure/current revision:** stale or duplicate requests cannot create duplicate revisions or mixed roster snapshots.

### Akses Bukti Terbatas
- **Kemampuan Restricted Evidence dinonaktifkan untuk NUN V1:** rute dan permission unggah/intake/pencarian/pembacaan KTP tidak diaktifkan dan bukan prasyarat Booking.
- **An installation may enable generic Restricted Evidence only through explicit policy/configuration and a reviewed storage, retention, Legal Hold, and authorization setup.:**
- **Evidence intake requires evidence.intake, an authorized typed subject scope, approved evidence type/purpose, CLEAN scan result, and valid retention provenance:** client cannot choose arbitrary subject or storage location.
- **Evidence intake cannot create an unscoped record, bind evidence to a different Booking/Participant, or reuse an existing evidence record across subjects.:**
- **Restricted Evidence search requires evidence.restricted.search and explicit Booking/Participant/Departure scope:** name/phone filters additionally require participant.pii.read.
- **Evidence search never accepts NIK as a search key and never returns kunci penyimpanans, permanent URLs, binary, cross-scope metadata, or evidence belonging to another subject.:**
- **Pembacaan metadata satu record mewajibkan `evidence.restricted.metadata.read` dan subject scope:** PII disamarkan secara default dan permission metadata tidak memberikan akses file.
- **Binary access requires evidence.restricted.file.read, fresh MFA step-up, explicit purpose/reason, subject scope, and AuditEvent:** delivery is short-lived/read-only and no permanent URL is returned.
- **Disclosure requires evidence.disclose, verified recipient and authority/legal-basis reference, explicit scope/purpose, fresh step-up, and durable audit before or atomically with disclosure.:**
- **Search, metadata read, file read, and disclosure permissions are independent:** one grant never implies another capability.
- **Restricted binary uses encrypted restricted storage and is never delivered through MediaAsset URL publik, CMS/Catalog library, public API, or ordinary Finance/Operations response.:**
- **Retention and Legal Hold apply to Restricted Evidence:** missing policy/provenance or uncertain hold state blocks destructive action, and historical KTP records are handled only through audited legacy disposition—not new intake.

### Kebijakan Identitas yang terikat pada instalasi
- **Pengikatan policy berversi:** checkout context dan Booking yang dihasilkan terikat pada versi policy instalasi yang tepat; perubahan policy berikutnya tidak boleh diam-diam menafsirkan ulang data identitas peserta yang sudah ada atau snapshot Booking historis.
- **Aturan jenis dan penerbit dokumen:** hanya jenis dokumen yang diaktifkan oleh kebijakan instalasi yang diterima; negara penerbit wajib menggunakan kode ISO 3166-1 alpha-2 yang valid bila diwajibkan; jenis yang tidak didukung atau negara penerbit wajib yang tidak tersedia harus ditolak.
- **Generic encrypted identity reference:** Identity reference is stored only as non-empty ciphertext with policy/version provenance; plaintext NIK/passport is never persisted, logged, exposed as a public identifier, or used to infer citizenship.
- **Kapabilitas bukti opsional:** kebijakan NUN V1 tidak memerlukan bukti identitas dan menolak atau tidak menyediakan upload intent maupun bukti KTP. Instalasi lain yang secara eksplisit memerlukan bukti generik harus mengikat tepat satu record bukti yang disetujui ke peserta dan Booking yang sama tanpa menjadikannya dependency checkout Core.
- **Configurable registered address:** NUN V1 requires encrypted registered address; another installation may omit it when its policy allows. No universal KTP-specific field/constraint or KTP_FRONT deferred-trigger dependency may be reintroduced into Core.

## 11. Data dan lingkungan pengujian

- Gunakan fixture builder yang menghasilkan UUID/reference unik dan relasi valid.
- Jangan menggunakan data peserta/PII nyata pada test; gunakan synthetic values.
- Test secrets dibuat sementara dan tidak pernah dicommit.
- Test environment harus memisahkan database dan storage dari development/production.
- Test cleanup tidak boleh bergantung pada urutan test; gunakan isolated transaction/schema/database sesuai kemampuan test.
- Seed RBAC eksplisit per test; jangan mengandalkan role default implisit.
- Uji multi-tenant tidak diperlukan dalam satu deployment NUN V1; isolasi deployment per klien tetap diuji di deployment/architecture layer.

## 12. Gerbang kualitas CI

Gerbang CI backend wajib mencakup pemasangan Rush, validasi/pembuatan client Prisma, penerapan migration, assertion skema/katalog PostgreSQL, pengujian perilaku Media Runtime/Team Directory/retention assignment, pengujian perilaku/konkurensi SQL, fixture Finance importer, pemeriksaan runtime pencadangan, lint, build, typecheck, dan test. Formatting hanya menjadi gerbang bila alur kerja secara eksplisit menjalankannya. Bukti workflow/run yang tepat dicatat pada ImplementationProgress.md.

Setiap PR yang mengubah schema wajib menjalankan clean migration dan catalog assertions. Setiap PR use case wajib menjalankan unit/integration tests relevan dan negative authorization. Test yang memerlukan provider eksternal menggunakan deterministic fake/sandbox, bukan live production credential.

Gerbang rilis minimum:
1. CI seluruh job hijau.
2. Migration clean deploy/upgrade dan catalog assertions hijau.
3. Critical concurrency suite hijau.
4. Security negative tests dan data leak tests hijau.
5. OpenAPI/API contract tidak drift.
6. Dokumentasi, keterlacakan, lifecycle, serta Progress Implementasi diperbarui.
7. Tidak ada critical/high vulnerability atau exception yang belum disetujui.

## 13. Kriteria pengecualian

Waiver test hanya boleh digunakan bila:
- test tidak dapat dijalankan karena dependency eksternal yang tidak tersedia;
- ada penjelasan risiko, scope, owner, expiry date, dan compensating control;
- tidak mencakup bypass otorisasi, konkurensi pembayaran/kapasitas, paparan PII/bukti, atau jalur kritis integritas data;
- CI tetap menunjukkan secara eksplisit test mana yang di-waive.

Flaky test tidak boleh diselesaikan dengan retry tanpa diagnosis. Temukan race, isolation leak, time dependency, shared fixture, atau environment instability sebagai root cause.

Dependensi pengujian tingkat schema untuk checkout publik sampai isolasi tujuan media dijelaskan pada [Database Schema](../database/DatabaseSchema.md) dan [Kontrak Restricted Evidence dan Checkout Upload](../security/SecuritySpecification.md). Pengujian terkait menjadi wajib setelah setiap migration disetujui dan digabung.

## 14. Rangkaian pengujian keamanan Identity pada PostgreSQL

PostgreSQL identity integration tests harus memakai dua koneksi Prisma independen untuk membuktikan satu matched TOTP counter hanya dapat dikonsumsi satu session secara concurrent, challenge MFA_PENDING yang expired ditolak, dan rate limit account/IP dibagi lintas instance. Suite wajib berjalan dengan `DATABASE_URL` dan PostgreSQL yang sesuai; test yang dilewati tidak dihitung sebagai bukti lulus. Pengujian penerimaan juga mencakup kode pemulihan sekali pakai/rollback rotasi, middleware Origin, E2E route NestJS/peramban menyeluruh, siklus pencabutan sesi, serta simulasi pemulihan enkripsi sesuai cakupan.

Pengujian penerimaan keamanan harus menjalankan mutasi melalui setiap route CrewProfile/CrewRoster dan membuktikan cakupan synchronizer-token; kebijakan Origin global bukan pengganti CSRF route guard. Booking checkout, Midtrans webhook, refund policy calculator, dan alokasi pembayaran end-to-end memerlukan runtime test path tersendiri. SQL behavior probe harus memeriksa constraint DP tepat 50%; migrasi alokasi peserta SQL probes memeriksa constraint/trigger, invariant alokasi agregat, adjustment/refund reservation, dan snapshot. Uji numerik pembulatan/hari bukan eksekusi algoritme stable largest-remainder, API checkout, atau kalkulator refund. Acceptance route-level juga wajib untuk CMS Page/Team Directory, CMS Media, Catalog Media, Finance Reconciliation, RefundPayoutException, dan seluruh kelompok mutasi Admin.

## 15. Kriteria penerimaan keputusan bisnis lintas domain

### 15.1 Refund peserta dan pembatalan sebagian rombongan
- Booking berisi lima peserta dengan pembayaran agregat harus dapat membatalkan satu peserta tanpa mengubah status empat peserta lain.
- Dua peserta berbeda boleh memiliki cancellation request PARTICIPANT aktif secara bersamaan; dua request aktif untuk peserta yang sama ditolak. Request scope BOOKING dan PARTICIPANT saling eksklusif di bawah Booking row lock.
- Persetujuan scope PARTICIPANT mengubah hanya peserta sasaran menjadi CANCELLED; Booking dan peserta lain tetap aktif. Scope BOOKING membatalkan Booking sesuai policy.
- Forfeiture H-3 mengubah peserta terkait menjadi FORFEITED tanpa membuat refund; status peserta terminal tidak dapat diaktifkan kembali otomatis.
- Persentase refund dihitung dari nominal yang telah dibayarkan untuk peserta terkait, bukan dari total harga Booking.
- Batas policy: H-14 atau lebih awal = 100%; H-13 sampai H-7 = 50%; di bawah H-7 sampai H-0 = 0%.
- Uji DP tepat 50% dan FULL 100% untuk memastikan paid-share per peserta konsisten dengan total PaymentObligation agregat; request client yang menyertakan persentase/nominal DP harus ditolak.
- Refund 50% harus menghasilkan partial refund yang valid, tidak melebihi paid-share peserta, dan hanya satu payout sukses untuk satu Refund.
- Payout untuk Refund harus sama persis dengan `approved_amount`; dua completion sukses yang berjalan bersamaan atau payout kedua untuk `refund_id` yang sama hanya boleh menghasilkan satu payout, ditolak oleh constraint UNIQUE (`refund_id`); retry setelah attempt FAILED menggunakan attempt_number baru dan tetap hanya satu payout sukses.
- Satu Refund peserta dapat merujuk sumber pembayaran DP dan BALANCE melalui join table; setiap sumber wajib memiliki alokasi transaksi untuk peserta yang sama, sumber lintas peserta ditolak, SUM(source_amount) per Refund harus sama dengan requested_amount; source_amount tidak boleh melebihi refundable net share allocation setelah reservation Refund aktif lain, dan total active commitments tidak boleh melampaui paid-share peserta.
- Uji pembatalan peserta sebelum BALANCE dan setelah BALANCE: sumber transaksi refund hanya mencakup nominal yang benar-benar diterima untuk peserta tersebut.
- Uji alokasi transaksi agregat ke peserta dengan pembulatan largest-remainder, tie-breaker stabil, replay idempoten, dan invariant jumlah alokasi = nominal transaksi sumber.
- Uji under/overpayment, duplikasi, dan mismatch tetap unresolved sebagai PaymentException sampai status Midtrans diverifikasi; screenshot WhatsApp tidak mengubah status. Pembayaran sebelum cutoff H-3 tetap diakui bila provider timestamp terautentikasi membuktikannya meskipun callback terlambat.
- Uji bahwa PaymentException tidak dapat membuat PaymentTransaction/participant allocation secara manual; tidak ada route/permission untuk aplikasi receipt. Hanya webhook/Get Status Midtrans tervalidasi yang dapat mengakui transaksi.
- Uji RETURN_FUNDS dengan payout reference dan bukti `REFUND_PROOF` yang diunggah melalui intent milik PaymentException yang sama; penautan asset lintas exception harus ditolak. Uji pembacaan binary dengan permission `payment.exception.proof.read`, step-up terbaru, alasan, dan audit. Uji CLOSE_DUPLICATE/CLOSE_INVALID, event provider duplikat, signature tidak valid, serta larangan aktivasi ulang otomatis pada Booking EXPIRED.
- Uji batch adjustment append-only: minimal dua peserta berbeda, jumlah delta nol, satu Booking/transaksi sumber, saldo net peserta tidak negatif, total alokasi tetap sama dengan transaksi sumber, batch atomik/idempoten, dan ledger alokasi lama tidak berubah. Uji single-sided/non-zero-sum batch harus ditolak.
- Slot peserta yang CANCELLED atas permintaan peserta tidak dialihkan otomatis; CapacityAllocation tidak dilepas otomatis untuk pembatalan peserta tersebut. FORFEITED H-3 merupakan pengecualian yang disetujui Owner dan harus mengembalikan kapasitas secara atomik/idempoten.

### 15.2 Penghangusan H-3, kedaluwarsa instruksi awal, dan worker Booking

- Peserta ACTIVE yang masih memiliki remainingAmount saat H-3 berubah menjadi FORFEITED; paid-share hangus tanpa refund, unpaid remainder tidak lagi ditagih, peserta lain yang telah lunas tetap ACTIVE. Kapasitas unit PARTICIPANT dikembalikan sebanyak peserta FORFEITED; setiap peserta FORFEITED mengembalikan tepat satu slot; tidak menunggu kelompok menjadi kosong.
- Peserta lain dalam Booking yang sama tetap aktif bila kewajibannya terpenuhi.
- H-0 cancellation menghasilkan refund 0%, status peserta terminal, dan slot hangus.
- Tidak ada toleransi otomatis karena peserta masih berkomunikasi dengan Admin.
- Callback/payment yang terlambat tidak boleh mengaktifkan kembali peserta atau Booking secara otomatis.
- Pastikan atribusi paid-share, rounding, forfeiture, dan rekonsiliasi agregat tidak membuat total alokasi peserta melebihi PaymentTransaction/PaymentObligation.
- **provider transaction expiry:** sebelum expiry provider yang tervalidasi, worker tidak mengubah Booking, instruction, atau allocation. Setelah Midtrans menyatakan transaksi expired dan Get Status memastikan tidak ada pembayaran sukses sebelum expiry, Booking menjadi EXPIRED, instruction terkait menjadi REVOKED, dan CapacityAllocation ACTIVE menjadi RELEASED dalam satu transaksi. Jika provider tidak memberi expiry, tidak ada TTL lokal 15 menit.
- **exactly-once expiry:** worker diulang atau berjalan paralel; Booking hanya ditransisikan sekali, allocation counter berkurang sekali, serta satu set BookingStatusHistory/AuditEvent/Outbox yang konsisten tercatat.
- **authenticated provider time:** callback yang diterima setelah deadline tetapi memiliki provider transaction timestamp terautentikasi sebelum deadline tidak salah diklasifikasikan sebagai late payment. Jika Booking sudah EXPIRED dan allocation RELEASED, tidak ada reaktivasi atau reacquisition otomatis; kasus direkonsiliasi Admin.
- **genuinely late/ambiguous payment:** timestamp provider setelah deadline atau bukti waktu tidak tepercaya masuk PaymentException/reconciliation; tidak membuat Booking CONFIRMED, tidak mengubah PaymentObligation menjadi PAID, dan tidak mengambil kapasitas kembali otomatis.
- **H-3 participant forfeiture:** pada H-3, hanya BookingParticipant ACTIVE dengan remainingAmount > 0 menjadi FORFEITED; paid-share hangus, unpaid remainder dikeluarkan dari collectibleBalance, peserta yang telah lunas tetap ACTIVE, dan tidak dibuat Refund.
- **idempotency/concurrency:** provider expiry callback/Get Status reconciliation yang berjalan paralel atau berlomba dengan payment verification menghasilkan satu transisi Booking, satu pelepasan allocation, dan satu set history/audit/outbox; H-3 worker yang berjalan paralel atau berlomba dengan cancellation/payment verification menghasilkan satu state peserta yang sah tanpa double forfeiture/refund atau double capacity release.
- **partial capacity return:** Booking dengan beberapa peserta dan allocation unit PARTICIPANT melepas tepat jumlah peserta FORFEITED; peserta lunas tetap menahan slot. Setiap peserta FORFEITED melepaskan tepat satu slot, termasuk ketika Booking memiliki beberapa peserta; peserta lain tetap menahan slot masing-masing. Retry tidak mengurangi counter dua kali.
- **booking window remains authoritative:** kapasitas yang dikembalikan tidak mengubah status Departure, availability ON/OFF, booking_opens_at, atau booking_closes_at. Booking baru pada H-7 sampai H-3 (inklusif) hanya dapat memilih FULL 100%; mulai H-2 pukul 00.00 WIB booking window normal tertutup.
- **provider expiry vs H-3:** expiry instruksi BALANCE mengikuti expiry provider yang dikonfigurasi/terverifikasi; tidak ada TTL 15 menit yang diwariskan. H-3 adalah deadline pelunasan peserta dan tidak boleh diperlakukan sebagai provider transaction expiry.

### Refund dan pembatalan peserta — approval boundary

- Refund customer-cancellation tidak dapat dibuat dari request SUBMITTED, UNDER_REVIEW, atau REJECTED; request harus APPROVED dan participant harus CANCELLED.
- RefundDecision APPROVED wajib mengunci ulang dan memvalidasi status cancellation request + participant; request yang pending/berubah tidak boleh menghasilkan approved_amount.
- Direct SQL INSERT/UPDATE pada Refund dengan booking_cancellation_request_id harus ditolak oleh trigger database jika request belum APPROVED, bukan CUSTOMER, scope tidak cocok, atau participant belum CANCELLED. Direct UPDATE status menjadi APPROVED juga harus ditolak; transisi REQUESTED→REJECTED tetap boleh dilakukan. INSERT/UPDATE payout attempt dan payout juga harus ditolak jika relasi Refund customer-cancellation tidak lagi memenuhi approval boundary.
- Refund REJECTED tetap dapat diproses sebagai keputusan penolakan untuk Refund REQUESTED tanpa memenuhi guard approval.
- Unit/integration test membuktikan pending cancellation tidak dapat membuat atau menyetujui Refund, membuat payout attempt, atau mencatat payout; source reservation/payout tidak terbentuk.

### 15.3 Penjadwalan ulang peserta lintas Departure

- **Jakarta calendar boundaries:** uji H-14 dan H-7 sebagai NORMAL; H-6 dan H-0 sebagai ADMIN_EXCEPTION; H-15 dan setelah Departure dimulai sebagai REJECTED. Uji pergantian tanggal WIB yang berbeda dari batas elapsed 24 jam.
- **participant entitlement:** tiap participantReference maksimal satu reschedule; peserta yang tidak dipindahkan tetap memiliki hak; participant FORFEITED/CANCELLED atau assignment sequence 2 ditolak; hak peserta lain tidak ikut terpakai.
- **request window:** requestReceivedAt H-14..H-7 kalender Asia/Jakarta = NORMAL; H-6..H-0 = Admin-assisted WhatsApp exception dengan approval; lebih awal dari H-14 atau setelah Departure asal dimulai = REJECTED. recordedAt server time terpisah; backend mengklasifikasi per peserta terhadap active assignment.
- **payment policy:** NORMAL tidak wajib melunasi saat pindah dan deadline remaining balance mengikuti H-3 Departure target. ADMIN_EXCEPTION perlu approval; remainingAmount wajib lunas/terverifikasi sebelum execute hanya bila target H-3 atau lebih dekat berdasarkan tanggal kalender Asia/Jakarta. Target lebih jauh mengikuti deadline H-3 target; peserta lain tidak dipaksa melunasi.
- **target selection:** kedua jalur dapat memilih Departure mendatang mana pun, dekat/jauh, dengan Trip/format/package sama, published, availability ON, booking window open, Meeting Point compatible, dan capacity cukup.
- **per-participant payment attempt:** FULL/DEPOSIT aggregate; BALANCE participantReference scoped membebankan tepat remainingAmount peserta dan alokasi transaksi hanya kepada peserta tersebut; aggregate BALANCE hanya mengambil total remainingAmount peserta ACTIVE. PaymentObligation tetap satu per Booking; attempt BALANCE non-terminal mengunci attempt lain pada obligation.
- **partial group move:** peserta yang eligible pindah, peserta yang pernah reschedule/terminal/kurang bayar tetap pada Departure asal; satu Booking dapat mempunyai beberapa cohort aktif; tidak membuat child Booking.
- **capacity per participant:** seluruh Departure V1 menggunakan satu slot per peserta, termasuk Private Trip katalog. Setiap membership peserta yang FORFEITED dilepas sendiri; tidak ada unit kapasitas kelompok. Capacity counter dan membership ledger atomik/idempoten.
- **atomicity:** target reserve/join, source release, assignment history, request status, audit/outbox, dan idempotency satu transaksi; forced failure mengembalikan seluruh keadaan.
- **PostgreSQL integration/concurrency:** request WhatsApp normal dibuat 10 hari sebelum Departure asal; request lebih awal dari H-14 disimpan sebagai BLOCKED/REJECTED dan tidak dapat dieksekusi; dua execute paralel dengan Idempotency-Key yang sama hanya menghasilkan satu perpindahan, satu assignment aktif pada target, satu pelepasan source membership/counter, dan replay response yang identik. Fixture Departure dihitung relatif terhadap waktu test agar tidak kedaluwarsa.
- **payment concurrency:** aggregate BALANCE vs scoped BALANCE race, callback vs execute, callback vs H-3 forfeiture, late success, duplicate webhook, UNKNOWN attempt, and stale target all fail closed without double collection or accidental movement.
- **migration:** backfill sequence-1 assignment and membership from existing Booking.departure_id/ACTIVE allocation; preflight mismatch stops migration without rewriting historical financial snapshots.
- **security/frontend:** Admin sees per-participant entitlement/window/balance/deadline and per-participant block reasons; participant code is identifier only and Admin verifies registered WhatsApp; no public participant portal/mutation route.

### 15.4 Snapshot komersial Booking
- **Open Trip source snapshot:** saat Open Trip checkout commit, Booking menyimpan product/package, harga efektif, currency, Meeting Point, itinerary, add-on, terms, dan refund-policy snapshot yang berasal dari pilihan/konfigurasi yang tervalidasi pada transaksi tersebut.
- **Private Trip catalog snapshot:** saat Booking Private Trip katalog dibuat, sistem memilih tier harga per peserta yang cocok dengan participantCount dari konfigurasi server, lalu membekukan product/package/tier, nominal per peserta, Meeting Point, Add-on terpilih, currency, itinerary, terms, dan policy dalam BookingPriceSnapshot. Tidak ada Offer acceptance.
- **master revision isolation:** perubahan atau publikasi baru pada Product, PricePackage, MeetingPoint, itinerary, add-on, atau refund policy setelah Booking commit tidak mengubah snapshot Booking yang sudah ada.
- **atomicity and immutability:** kegagalan checkout me-rollback Booking, participant, snapshot, PaymentObligation, dan CapacityAllocation bersama-sama; snapshot historis tidak dapat diedit/dihapus melalui Admin API atau mutasi master.
- **participant roster freeze:** setelah Booking commit, tidak ada API/use case untuk menambah, mengganti, atau menghapus BookingParticipant; `participant_count` dan allocation participant snapshot tetap. CANCELLED/FORFEITED hanya mengubah lifecycle/eligibility, bukan participant snapshot, capacity units, atau slot peserta lain.
- Uji source-to-snapshot currency/amount consistency dan pastikan nilai Open Trip serta Private Trip tidak tercampur atau diambil dari source revision yang salah.
### 15.5 Input NIK tanpa unggahan KTP
- Checkout berhasil tanpa file identitas.
- NIK divalidasi sebagai string 16 digit; angka nol di depan tidak hilang.
- NIK disimpan terenkripsi, dimasking pada response/tampilan, dan tidak muncul di log, analytics, tracing, atau error telemetry.
- API/UI tidak menyediakan endpoint, tombol, upload intent, scanner status, atau penyimpanan foto KTP.
- Migration cleanup identitas wajib memastikan tidak ada `TemporaryRestrictedUpload`, guard/trigger KTP_FRONT, atau dependency checkout terhadap KTP evidence.

### 15.6 Integrasi Midtrans
- Sandbox menguji instruksi FULL, DEPOSIT, BALANCE, webhook signature, duplicate/replay, out-of-order, amount/currency mismatch, expiry, dan callback terlambat.
- Browser redirect atau response frontend tidak dapat mengubah status pembayaran.
- Merchant secret tidak pernah muncul di frontend, repository, atau log.
- Metode pembayaran hanya ditampilkan jika aktif pada merchant NUN.
- Refund API yang tidak didukung metode tertentu dialihkan ke payout manual yang tercatat; sistem tidak mengklaim semua refund otomatis.

### 15.7 Kriteria penerimaan Payment, Finance, lintas domain, dan keamanan deployment

Suite berikut melengkapi acceptance keputusan bisnis lintas domain pada §15 dengan keterlacakan Payment/Finance, skenario lintas domain, serta negative security/deployment-boundary acceptance.

### Finance report export
- **Allowlist and consistency:** only the ten canonical D3 metric report keys are exportable; exported rows must equal the selected FinanceReport projection from one REPEATABLE READ READ ONLY snapshot, with explicit date basis, dataAsOf, and fixed IDR scope.
- **Output and minimization:** V1 export is CSV UTF-8 with spreadsheet formula neutralization, maximum 5,000 aggregated rows, and no participant PII, identity, provider secrets, storage paths, or raw evidence.
- **Job lifecycle:** actor-bound Idempotency-Key returns the original job; only QUEUED jobs can be claimed; lease uses database time and fencing token; stale workers cannot finalize; retries are bounded to three; FAILED is terminal; no manual status override.
- **Artifact security:** encrypted AES-256-GCM private artifact uses a dedicated root and versioned key; missing key fails closed; checksum is verified before decrypt; plaintext is never persisted; public/signed URL is never returned.
- **Authorization:** status and download are requester-only; download separately requires finance.report.download, fresh MFA step-up, reason, SUCCEEDED, and not expired; wrong requester/permission/MFA/status/expiry is denied and audited.
- **Expiry/maintenance:** download is denied immediately at database-time expiry; cleanup is idempotent; backup excludes ephemeral report artifacts; restore invalidates all existing export jobs/artifacts before worker resume; backup/restore pauses worker and recovers stale leases only after Post-Restore Verification.

### Rekonsiliasi Pembayaran
- **Sumber dana masuk kanonis:** hanya `PaymentTransaction` yang telah dikomit/diterima yang boleh menjadi sumber dana masuk; tolak `PaymentSubmission`, raw provider event, receipt/antrean aplikasi PaymentException sebagai sumber mandiri, dan receipt yang belum diaplikasikan. `PaymentExceptionResolution RETURN_FUNDS` yang telah difinalisasi hanya diterima melalui tipe sumber terpisah `PAYMENT_EXCEPTION_RETURN`, bukan sebagai dana masuk.
- **canonical outgoing sources:** accept successful RefundPayout for normal refund outflow, VERIFIED RefundPayoutException for exceptional refund cash-out, and finalized PaymentExceptionResolution RETURN_FUNDS for exception-return outflow; reject PENDING/FAILED/UNKNOWN/EXTERNAL_DUPLICATE attempts without a VERIFIED exception, PENDING_REVIEW/REJECTED RefundPayoutException, non-return resolutions, and duplicate counting of linked attempt/source facts.
- **typed source identity:** require exactly one source type/FK pair; reject mismatched type, both FKs, neither FK, missing source, and cross-installation/source scope.
- **statement-line uniqueness:** same provider/account/statement-line tuple cannot be attached to a second source or ReconciliationRecord, including concurrent requests.
- **idempotency and conflict:** identical replay returns first record; same statement-line identity with changed amount/currency/source/payload returns conflict and creates no second match.
- **amount/currency ceiling:** positive amount and matching currency required; partial match allowed; cumulative reconciled amount cannot exceed the selected canonical source amount under its source-row lock: PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, or finalized PaymentExceptionResolution RETURN_FUNDS.
- **discrepancy isolation:** unmatched, duplicate, amount mismatch, date mismatch, or wrong currency creates discrepancy/audit finding only; no PaymentTransaction, RefundPayout, Booking, PaymentObligation, Refund, or cash-recognition mutation.
- **immutable correction:** no update/delete; unmatch/reversal and re-match require explicit new audited/idempotent records and a distinct or formally released statement-line identity.
- **exception return source:** finalized PaymentExceptionResolution RETURN_FUNDS can be selected as the one PAYMENT_EXCEPTION_RETURN source; pending/failed attempts and non-return resolutions are rejected.
- **exception return ceiling:** currency/amount match and cumulative reconciliation ceiling are enforced under resolution source lock.
- **duplicate refund cash-out source:** only VERIFIED RefundPayoutException may be selected as REFUND_PAYOUT_EXCEPTION; PENDING_REVIEW/REJECTED or EXTERNAL_DUPLICATE attempt without verified exception is rejected.
- **Batas pengembalian dana ganda:** baris sumber dan identitas baris rekening koran dikunci secara atomik; currency harus cocok dan total rekonsiliasi bersih yang belum dibalik tidak boleh melebihi nominal exception terverifikasi.
- **full reversal only:** append one immutable reversal for the exact original amount under source/original-match locks; partial, duplicate, stale-scope, or missing reason/evidence/idempotency reversal is rejected.
- **statement-line identity remains reserved:** reversal does not free provider/account/line tuple; rematch requires a new statement-line identity and cannot mutate/delete original.

### Pembayaran dan Rekonsiliasi Midtrans
- **Admin payment attempt listing:** hanya pengguna dengan `payment.attempt.reconcile` atau OWNER dapat membaca daftar PaymentAttempt; response hanya berisi referensi Booking/Trip, tahap, nominal/currency, status, dan timestamps, tanpa PII/provider secret. Filter status ditolak bila tidak termasuk allowlist; pagination dibatasi 1–100.
- **Admin Get Status:** rekonsiliasi membutuhkan CSRF, Idempotency-Key, alasan 8–500 karakter, authorization, dan AuditEvent; UI tidak dapat mengubah nominal atau memaksa status paid.

### Rekonsiliasi Keuangan
- **source coverage:** reconciliation list/report distinguishes PaymentTransaction inflows, successful RefundPayout outflows, VERIFIED RefundPayoutException exceptional refund cash-outs, and finalized PaymentException RETURN_FUNDS outflows without treating ReconciliationRecord as cash.
- **exact source binding:** every record binds one and only one canonical source and inherits/validates source currency.
- **statement reference deduplication:** provider + settlement account + statement line is unique and protected against concurrent claims.
- **replay behavior:** exact replay is idempotent; altered payload on same statement identity is a conflict.
- **cumulative source ceiling:** concurrent partial matches cannot exceed the canonical source amount.
- **payout eligibility:** only successful RefundPayout counts; failed/pending attempts never enter outgoing reconciliation or cash totals.
- **exception return outflow:** finalized PaymentExceptionResolution RETURN_FUNDS is a separately labelled outgoing-cash sub-metric; pending/failed return attempts are excluded.
- **exception return reconciliation isolation:** reconciliation match amount is a control metric only and never adds a second cash-out recognition beside its finalized RETURN_FUNDS source.
- **Pencairan refund transfer duplikat:** hanya `RefundPayoutException` berstatus `VERIFIED` yang menjadi sumber cash-out refund pengecualian bertipe; status `PENDING_REVIEW`/`REJECTED` dan attempt `EXTERNAL_DUPLICATE` saja bukan fakta kas; rekonsiliasi dibatasi sebesar nominal exception dan dilaporkan terpisah dari `RefundPayout` kanonis.
- **Pencegahan penghitungan ganda receipt exception:** receipt PaymentException tidak dihitung terpisah setelah diaplikasikan ke PaymentTransaction; exception yang belum terselesaikan tetap menjadi metrik receipt yang belum diaplikasikan.
- **no duplicate recognition:** reports count PaymentTransaction, RefundPayout, VERIFIED RefundPayoutException, and finalized exception-return resolution once each in separate cash metrics; never add linked ReconciliationRecord or payout attempt amounts.
- **discrepancy resolution controls:** source/statement mismatch does not mutate facts; any source-domain resolution uses its owning use case, permission, step-up policy, reason, idempotency, and AuditEvent.
- **authorization and audit:** reject cross-source/account scope, unauthorized read/create/reverse, stale/missing required step-up, and missing reason/evidence; audit successful matching, reversal, import, export, and sensitive reference access.
- **Akuntansi reversal:** batas sumber dihitung dari nominal match yang belum dibalik; full reversal melepaskan tepat sebesar nominal asli tanpa membuat/menghapus kas atau fakta sumber.
- **Provenance impor:** impor sistem hanya boleh dijalankan oleh workload dan mewajibkan referensi batch/baris, hash payload kanonis, identitas workload, serta idempotency; provenance yang hilang/tidak lengkap atau pemanggilan oleh Admin harus ditolak. Pengujian harus menyiapkan login importer khusus pada test environment, mengimpor fixture yang telah dinormalisasi, mengulang batch yang sama secara idempoten, menolak identitas baris yang sama dengan nominal yang berubah sebagai konflik idempotency, lalu menjalankan pemeriksaan SQL. Pengujian ini tidak membuktikan provisioning kredensial production atau parser berkas bank/provider nyata.
- **permanent line identity:** reversal never releases statement-line uniqueness; corrected rematch uses a new line identity.

### Ringkasan Keuangan
- **Booking value is not cash:** Booking value uses Booking price snapshot and selected Booking status scope; never label it as revenue or add it to recognized inflow.
- **recognized inflow:** count each committed PaymentTransaction exactly once using received_at; exclude PaymentSubmission, PaymentException receipt, raw provider event, and ReconciliationRecord.
- **successful refund outflow:** count each RefundPayout exactly once using paid_at; exclude Refund requested/approved amount and every non-successful RefundPayoutAttempt state (PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE). Show VERIFIED RefundPayoutException separately using transferred_at and finalized PaymentException RETURN_FUNDS separately using resolved_at; exclude PENDING_REVIEW/REJECTED exceptions and non-finalized return attempts.
- **Kewajiban terutang:** hitung saldo yang masih dapat ditagih sebagai `SUM(BookingParticipant.remainingAmount)` hanya untuk peserta `ACTIVE`, sesuai state Booking/PaymentObligation yang masih dapat dibayar. Jangan gunakan `PaymentObligation.amount_due - total PaymentTransaction yang dikomit` setelah peserta berstatus `CANCELLED`/`FORFEITED`; porsi belum dibayar milik peserta terminal tidak dapat ditagih. Pertahankan cakupan gross obligation/pembayaran sebagai fakta historis/status terpisah, kecualikan kewajiban terminal/tidak dapat dibayar, dan jangan pernah memperlakukan saldo terutang sebagai kas.
- **expense measure:** sum RECORDED Expense by occurred_at; exclude VOIDED rows and do not include attachment rows as expense facts.
- **FinanceAdjustment separation:** show signed FinanceAdjustment total separately by created_at in IDR; do not add it to cash, refund, Expense, Booking value, or outstanding obligation.
- **Antrean PaymentException:** tampilkan jumlah dan nominal menurut status terkini. Antrean OPEN/UNDER_REVIEW bukan arus kas; resolusi terminal CLOSE_DUPLICATE/CLOSE_INVALID tidak boleh salah diklasifikasikan sebagai dana belum terselesaikan atau arus keluar.
- **currency/date/join safety:** use IDR only, apply each metric's own date basis, and aggregate one-to-many sources before joins so allocations/attachments/reconciliation matches cannot multiply source amounts.

### Siklus Biaya
- **create validation:** require active category, positive amount, fixed IDR currency, occurred_at, and valid description length; reject inactive/missing category.
- **idempotent creation:** same Idempotency-Key and payload returns the original Expense; changed payload conflicts and creates no duplicate.
- **immutable expense facts:** amount, currency, category, occurred_at, description, creator, and attachment identity cannot be silently edited after creation.
- **one-way void:** only RECORDED may transition to VOIDED; require non-empty reason, actor, timestamp, and fresh step-up per policy.
- **void metadata:** VOIDED requires voided_at, voided_by_user_id, and void_reason; metadata cannot be altered or cleared.
- **concurrent void:** concurrent/replayed void requests produce one terminal void fact and one logical AuditEvent; no second void/re-activation.
- **atomic audit:** if AuditEvent/void persistence fails, the state transition rolls back; unauthorized/missing reason/step-up does not mutate Expense.
- **category history:** deactivating a category blocks new Expense creation but does not alter historical Expense/category snapshots.
- **Pengikatan lampiran:** lampiran harus berstatus CLEAN, bersifat RESTRICTED, memiliki purpose EXPENSE_ATTACHMENT, dan diklaim satu kali oleh Expense yang tepat; penggunaan ulang lintas Expense ditolak.
- **Akses lampiran yang dibatalkan:** proses void tidak membuka atau memindahkan lampiran; pembacaan binary tetap memerlukan otorisasi dan scope terpisah, MFA step-up terbaru, purpose/alasan, serta audit; akses spesifik sumber tetap tersedia untuk kebutuhan audit selama data dipertahankan.
- **Race claim lampiran dan void:** claim upload-intent dan void yang berjalan bersamaan diserialisasi pada row Expense; claim hanya berhasil jika dikomit saat Expense masih `RECORDED`; setelah `VOIDED`, claim baru ditolak; lampiran yang sudah di-claim tetap terikat dan privat.

### Penyesuaian Keuangan
- **signed non-zero amount:** accept positive/negative non-zero amount with explicit currency; reject zero and unsupported precision/range.
- **actor and reason:** require authorized actor and non-empty reason; record immutable created_at and AuditEvent.
- **reporting-only isolation:** adjustment never creates or changes PaymentTransaction, RefundPayout, Refund, Expense, Booking, PaymentException, or ReconciliationRecord and never affects recognized cash/expense totals.
- **Cakupan pointer sumber:** allowlist `BOOKING`, `PAYMENT_TRANSACTION`, `REFUND`, `REFUND_PAYOUT`, `EXPENSE`, `PAYMENT_EXCEPTION`, `RECONCILIATION_RECORD`; `reference_id` harus tersedia pada tabel sumber yang dipetakan dalam database klien yang sama. `finance.adjustment.create` berlaku pada tingkat instalasi di NUN V1, tanpa ACL sumber per pengguna. Service dan trigger database menolak sumber yang tidak didukung atau tidak ditemukan. Pointer ini hanya untuk pelaporan, bukan FK write-through atau izin mengubah sumber.
- **exact reversal:** reversal links original, has exact opposite amount, same currency/reference, and new reason/actor; original row remains immutable.
- **one reversal only:** partial-index/transaction guard rejects second or concurrent reversal for same original.
- **idempotency:** exact replay returns first adjustment; same key with changed payload conflicts.
- **authorization and audit:** reject missing installation permission, missing step-up, and missing reason; each create/reversal writes one atomic AuditEvent with actor, reason, amount/currency, reference, idempotency record, request ID, source IP, and user-agent.
- **Serialisasi reversal bersamaan:** kunci FinanceAdjustment asli sebelum memeriksa kelayakan; dua reversal bersamaan harus menghasilkan tepat satu row lawan yang immutable dan satu AuditEvent; request kedua mengembalikan hasil yang sudah ada hanya untuk replay idempoten yang persis sama, selain itu menghasilkan konflik; tidak ada row sumber yang diubah.
- **mandatory idempotency:** reject create/reversal without Idempotency-Key; same key+payload returns the first row, changed payload conflicts; no system-import exemption exists in V1.

### Laporan dan Ekspor Keuangan
- **report key/filter allowlist:** reject unknown report keys, unsupported filters, raw SQL/query fragments, and unbounded export requests.
- **Dasar tanggal metrik:** setiap metrik memakai timestamp miliknya sendiri: `Booking.created_at`, `PaymentTransaction.received_at`, `RefundPayout.paid_at`, `RefundPayoutException.transferred_at`, `PaymentExceptionResolution.resolved_at`, `PaymentException.received_at`/status terkini, dasar tanggal jatuh tempo `PaymentObligation`, `Expense.occurred_at`, `FinanceAdjustment.created_at`, dan `ReconciliationRecord.reconciled_at`. `date_basis_snapshot` pada ekspor harus mempertahankan definisi tersebut.
- **currency isolation:** report uses IDR only; no currency grouping or FX.
- **no row multiplication:** one-to-many allocations, payout attempts, legacy PaymentExceptionApplication rows, and reconciliation rows cannot multiply canonical source amounts. Legacy application rows are historical provenance only and never count as new inflow.
- **Snapshot konsisten saat void berlangsung:** overview/ekspor multi-query berjalan dalam mode read-only `REPEATABLE READ` dengan satu snapshot database dan `data_as_of`; void yang dikomit sebelum snapshot dimulai tidak masuk dalam Expense `RECORDED`, sedangkan void yang dikomit setelah snapshot dimulai tidak mengubah hasil ekspor tersebut; query laporan tidak menahan row lock atau mencakup I/O storage.
- **source/metric semantics:** Booking value, outstanding obligations, recognized inflow, refund outflow, Expense, FinanceAdjustment, exception queue, and reconciliation status remain distinct measures.
- **export metadata:** persist actor, report key, normalized filters, date basis, currency, format, row count, created_at, and AuditEvent.
- **export idempotency:** identical request replay returns original export job; changed filters/format under same key conflicts.
- **PII minimization:** default exports omit NIK/full participant identity, evidence binary, provider secrets, and unnecessary personal fields.
- **step-up and download scope:** sensitive export requires policy step-up/approval; download is separately authorized and scoped.
- **Siklus audit:** catat pembuatan ekspor, persetujuan, hasil pembuatan, dan unduhan; kegagalan pembuatan tidak boleh membocorkan keluaran parsial.

#### Pengujian penyimpanan pekerjaan ekspor tambahan
- **persisted export job:** create FinanceReportExportJob with immutable normalized filter/date/currency/report/format snapshot; job status transitions QUEUED→RUNNING→SUCCEEDED/FAILED and expiry is recorded.
- **Siklus hidup artefak privat:** output hanya disimpan pada storage privat terenkripsi dan tidak memiliki URL publik; hanya job `SUCCEEDED` yang belum kedaluwarsa serta requester/scope-nya terotorisasi yang dapat menerbitkan URL unduhan berumur singkat; unduhan dari job kedaluwarsa/gagal/milik pihak lain ditolak dan diaudit.
- **Lease/fencing worker ekspor:** worker paralel tidak dapat memublikasikan job yang sama; pemilik lease usang/kedaluwarsa tidak dapat menyelesaikan, mengganti, atau mengekspos artefak setelah lease baru di-claim; DB lock dilepas sebelum I/O storage/query.
- **consistent data snapshot:** generated artifact records `data_as_of` and uses one consistent database snapshot; metric/date/currency definitions match the immutable job request snapshot.
- **requester-only V1 access:** a different user with `finance.report.export` or `finance.report.download` cannot read/download another requester's job absent explicit delegated scope; current permission and tenant/cakupan sumber daya are rechecked on every status/download request.
- **expiry/download race:** job expiry and download authorization serialize on the job; URL TTL is bounded by remaining job lifetime; expired/imminently expiring jobs cannot issue URL; cleanup failure never restores eligibility.
- **partial artifact cleanup:** generation failure, worker crash, and stale lease cannot expose partial output; orphan object cleanup is idempotent and alertable.
- **permission separation:** `finance.read` does not imply `finance.report.read`, `finance.report.export`, or `finance.report.download`; each endpoint requires its exact capability.
- **Pemisahan ekspor/unduhan:** `finance.report.export` hanya boleh membuat/membaca status job dalam cakupan requester dan sumber; permission ini tidak mengizinkan unduhan artefak tanpa `finance.report.download`.
- **download gates:** deny download for missing/stale step-up, foreign requester/cakupan sumber daya, non-SUCCEEDED job, expired/imminently expiring job, or revoked permission; never reveal kunci penyimpanan/URL publik.
- **requester ownership:** V1 export status and download are restricted to the requesting actor; another user cannot gain access solely by holding the same Finance export/download permission. Any future delegation requires explicit grant and cakupan sumber daya.
- **Finance/source boundary:** Finance read/write permissions cannot verify/resolve Payment, approve/pay refunds, or mutate Booking/Payment/Refund source facts without the separate owning-domain permission and use case.
- **sensitive Finance writes:** Expense void, FinanceAdjustment create/reversal, and reconciliation create reject missing/stale step-up, missing reason/evidence where required, invalid source scope, or missing idempotency; no partial business mutation.
- **Audit menolak tindakan jika pemeriksaan gagal:** kegagalan AuditEvent yang diwajibkan membatalkan void Expense, FinanceAdjustment, pembuatan/pembalikan rekonsiliasi, serta aksi audit otorisasi/unduhan ekspor sesuai kontrak. Tidak ada transisi sensitif yang boleh dikomit tanpa audit. Status ekspor dan otorisasi unduhan bersifat menolak tindakan jika pemeriksaan gagal jika AuditEvent tidak dapat dikomit; URL tidak boleh diterbitkan sebelum audit otorisasi berhasil dikomit.
- **reconciliation reversal permission:** create permission alone cannot reverse; only `finance.reconciliation.reverse` with fresh step-up, source/account scope, reason, evidence, and idempotency may append a full reversal.
- **participant PII exclusion:** `finance.read`, `finance.expense.read`, dan Finance report permissions tidak mengembalikan nama/kontak/NIK/identitas penuh peserta melalui join Booking/Participant; permintaan field sensitif ditolak atau dihilangkan secara konsisten dan tidak memungkinkan enumeration peserta.
- **expense attachment isolation:** `finance.expense.read` tidak memberi akses binary, kunci penyimpanan, atau URL bertanda tangan; hanya `finance.expense.attachment.read` dengan exact Expense scope, fresh MFA step-up, purpose/reason, dan AuditEvent yang dapat memberi short-lived read access; status VOIDED tidak menghapus kontrol ini.

### Rangkaian pengujian tambahan lintas domain

### Scheduling, capacity, reschedule, dan operator cancellation
- **active assignment ownership:** setiap BookingParticipant ACTIVE tepat satu assignment Departure ACTIVE; assignment dan membership menunjuk Departure yang sama; bookings.departure_id tetap Departure asal checkout.
- **cohort capacity:** satu Booking boleh memiliki allocation ACTIVE pada beberapa Departure; maksimal satu allocation ACTIVE per Booking+Departure. Seluruh Departure V1 memakai satu unit kapasitas per peserta; GROUP legacy/deferred tidak boleh digunakan untuk Departure V1 baru.
- **counter/ledger atomicity:** assignment, membership, reserve/release, dan departures.capacity_allocated diperbarui dalam satu transaksi; forced failure me-rollback semuanya.
- **participant cancellation vs H-3 forfeiture:** pembatalan peserta CANCELLED tidak otomatis melepas kapasitas dan memerlukan penyesuaian Admin; H-3 FORFEITED otomatis melepas tepat satu slot peserta sasaran. Tidak ada group-unit release pada Departure V1.
- **capacity reconciliation:** counter dibandingkan dengan allocation ACTIVE dan membership aktif per Departure; mismatch menghasilkan alert/AuditEvent, bukan auto-correction.
- **request window:** requestReceivedAt H-14..H-7 kalender Asia/Jakarta = NORMAL; H-6..H-0 = Admin-assisted WhatsApp exception dengan approval; lebih awal dari H-14 atau setelah Departure asal dimulai = REJECTED. recordedAt server time terpisah; backend mengklasifikasi per peserta terhadap active assignment.
- **exception settlement:** remainingAmount peserta wajib lunas/terverifikasi sebelum execute hanya bila Departure target H-3 atau lebih dekat; target lebih dari H-3 boleh menyisakan saldo dan deadline berpindah ke H-3 target. Attempt/PaymentException yang relevan dan ambigu memblokir sampai direkonsiliasi; peserta lain tidak dipaksa melunasi.
- **normal settlement:** remainingAmount boleh tetap ada; H-3 deadline berpindah ke Departure pengganti.
- **target choice:** normal dan special boleh target Departure mendatang mana pun, dekat atau jauh, jika Trip/format/package sama, PUBLISHED, availability ON, booking window open, Meeting Point kompatibel, dan kapasitas cukup.
- **per-participant limit:** participantReference yang sudah sequence 2 ditolak; peserta yang tidak dipindahkan tetap sequence 1 dan haknya tidak terpakai; peserta FORFEITED/CANCELLED tidak dapat dipindahkan.
- **group partial move:** peserta eligible berpindah; peserta used/terminal/unpaid tetap pada Departure asal; satu Booking tidak dipecah menjadi child Booking.
- **payment scope:** FULL/DEPOSIT aggregate; BALANCE aggregate atau participant-scoped; PaymentObligation tetap satu per Booking; satu non-terminal BALANCE attempt memblokir attempt BALANCE lain pada obligation.
- **allocation correctness:** participant-scoped transaction allocation 100% ke peserta target; aggregate transaction allocations exact-total dengan largest-remainder; tidak ada cross-booking/currency allocation.
- **provider callback races:** callback vs special reschedule execute, callback vs H-3 forfeiture, duplicate webhook, late success, unknown attempt, aggregate-vs-scoped attempt race all fail closed and remain idempotent.
- **migration backfill:** sequence-1 assignment dan membership dibuat dari Booking.departure_id + allocation ACTIVE; inconsistent participant/allocation counts abort migration without rewriting historical money/snapshots.
- **operator cancellation:** resolution per Booking hanya memindahkan peserta yang assignment-nya pada Departure yang dibatalkan; peserta lain pada Departure berbeda dalam Booking yang sama tidak ikut berpindah; one-time participant entitlement berlaku juga pada operator path.
- **module ownership:** Booking owns participant assignments/reschedule requests; Scheduling owns CapacityAllocation/cohort membership/counters; Payment owns attempts/transactions/participant allocation; command ports share one transaction context; no cross-module direct writes.
### Penerimaan Private Trip Offer dan persaingan kedaluwarsa (warisan/ditunda)

> Kasus uji historis untuk PrivateTripRequest/Offer; tidak termasuk acceptance V1. Private Trip katalog publik diuji melalui checkout Booking standar dengan Departure, PricePackage tier, dan alokasi kapasitas.

- **acceptance vs expiry:** acceptance mengevaluasi `valid_until` menggunakan database time di dalam transaksi yang mengunci Request → access grant (bila dipakai) → Offer. Tidak diperlukan expiry worker untuk menandai Offer expired; Offer yang melewati `valid_until` ditolak dan tidak dapat dikonversi. Hanya satu hasil terminal.
- **accepted atomicity:** Departure, Booking, participants, snapshots, PaymentObligation, allocation GROUP, Request CONVERTED, Offer ACCEPTED/accepted_at, access-grant revocation, AuditEvent, dan Outbox commit bersama atau seluruhnya rollback.
- **request scope race:** dua Offer revisions dari Request sama diterima bersamaan; tepat satu accepted/Booking dan partial unique index tetap menjadi pertahanan terakhir.
- **capacity legacy:** GROUP capacity race hanya menjadi regression coverage untuk data/flow legacy-deferred dan tidak boleh dipakai untuk Departure V1 baru.
- **immutable commercial snapshot:** perubahan master product/Meeting Point/itinerary setelah SENT tidak mengubah Offer; Booking mengambil nilai persis dari Offer accepted.
- **request closure:** close/cancel Request mencabut grant aktif dan menolak acceptance bersamaan tanpa Booking atau alokasi kapasitas parsial.

### Manifest, eksekusi, dan riwayat Departure
- **active participant filter:** manifest Departure hanya memasukkan Booking CONFIRMED, BookingParticipant ACTIVE, BookingParticipantDepartureAssignment ACTIVE, serta CapacityAllocationParticipant ACTIVE yang assignment dan allocation-nya menunjuk Departure yang sama. Jangan membandingkan `CapacityAllocation.departure_id` dengan `Booking.departure_id`; `Booking.departure_id` tetap immutable sebagai Departure checkout/original, sedangkan assignment aktif menentukan Departure peserta saat ini. CANCELLED/FORFEITED tidak ditampilkan.
- **reschedule visibility:** setelah reschedule commit, peserta hilang dari manifest Departure asal dan muncul pada manifest Departure tujuan tanpa duplikasi.
- **participant privacy field allowlist:** manifest/list/export operasi hanya mengembalikan participantReference, bookingReference, fullName, phoneMasked(last 4), dan non-PII intake completeness; DOB, gender, NIK, address, hiking code, emergency contacts, health/allergy notes, dan specialNotes tidak pernah muncul. Full identity memerlukan use case terpisah, permission, fresh MFA step-up, reason, dan AuditEvent.
- **permit workspace scope and permission:** hanya peserta ACTIVE pada Booking CONFIRMED dengan assignment, membership, dan parent allocation ACTIVE untuk Departure yang diminta; hanya `participant.permit.read` dapat membaca kode dan hanya `participant.permit.manage` dapat menulis. `participant.read`, `participant.pii.read`, Booking list, Manifest, dan Finance tidak mengungkap kode.
- **permit update concurrency and audit:** mutasi exact Departure/participant menggunakan `expectedUpdatedAt`, Idempotency-Key, session CSRF, dan AuditEvent atomik; stale update/participant pindah Departure ditolak; kode mentah tidak ditulis pada AuditEvent; kegagalan audit membatalkan mutasi.
- **permit is not a legal decision:** kode kosong ditampilkan hanya sebagai belum dicatat; tidak menyatakan dokumen/izin terpenuhi atau tidak terpenuhi dan tidak memblokir Departure.
- **terminal guard:** Admin tidak dapat memfinalisasi Departure History sebelum Departure terminal; untuk operator cancellation, event harus CLOSED dan semua resolution terminal.
- **immutable registration snapshot:** snapshot menyimpan opaque reference peserta yang pernah terdaftar melalui membership CapacityAllocationParticipant + assignment pada Departure tersebut, termasuk assignment/membership RELEASED untuk histori reschedule/cancellation; tidak menyatakan attendance/presence/departed.
- **correction:** koreksi membuat revision baru dengan reason/actor; revision lama dan participant snapshots lama tidak berubah.
- **explicit finalization:** execution complete/abort tidak membuat history otomatis; endpoint Admin finalization membuat revision pertama setelah terminal guard dan snapshot terkunci.
- **concurrent finalize/correction:** expectedUpdatedAt + lock Departure/current revision memastikan hanya satu revision menang; revision lama tidak ditimpa.
- **roster snapshot consistency:** finalisasi mengunci CrewProfile dan DepartureCrewRosterEntry dalam urutan kanonis; perubahan roster paralel tidak menghasilkan snapshot campuran.
- **append-only correction endpoint:** POST `/admin/operations/departures/{departureId}/history/finalize` membuat revision 1 pada finalisasi awal dan revision N+1 pada koreksi; koreksi memerlukan expectedUpdatedAt revision terkini, reason, Idempotency-Key, step-up, dan AuditEvent; revision/participant snapshot lama tidak pernah diubah atau dihapus; replay identik tidak membuat revision ganda.
- **start guard:** TripExecution hanya dapat dibuat sekali untuk Departure PUBLISHED yang benar-benar dimulai; Departure CANCELLED/ABORTED/COMPLETED tidak dapat dimulai.
- **terminal atomicity:** complete/abort mengunci Departure → Booking rows (UUID order) → allocations → BookingParticipant rows → TripExecution; mengubah TripExecution dan Departure ke status terminal serta menulis AuditEvent/Outbox dalam satu transaksi; timestamp server-authoritative. History tidak dibuat otomatis.
- **abort policy gate:** abort hanya mencatat TripExecution/Departure ABORTED; Departure History difinalisasi Admin melalui use case terpisah. Core tidak mengubah Booking/payment/refund/capacity dan tidak menjalankan remedy; penanganan peserta/komersial merupakan SOP internal NUN di luar workflow Core, bukan keputusan yang menunggu konfirmasi.
- **normal completion:** seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED dan masing-masing menghasilkan BookingStatusHistory atomik bersama TripExecution/Departure.
- **start vs operator cancellation:** lock Departure menentukan satu pemenang; setelah TripExecution IN_PROGRESS, pre-trip cancellation ditolak dan jalur ABORTED digunakan; pre-trip cancellation after execution start returns HTTP 409 `DEPARTURE_EXECUTION_ALREADY_STARTED`.
- **module ownership:** Operations menulis TripExecution saja; Scheduling.CompleteDeparture dan Booking.CompleteForDeparture menulis tabel pemiliknya melalui command ports pada transaction context yang sama; BookingStatusHistory dibuat oleh Booking.
- **payment callback vs operator cancellation:** jika cancellation commit lebih dahulu, callback tidak boleh mengonfirmasi Booking/reaktivasi allocation dan receipt masuk exception/reconciliation; jika payment verification commit lebih dahulu, Booking masuk resolution set cancellation.
- **execution start vs operator cancellation:** Departure lock memastikan cancellation atau start yang menang; tidak boleh Departure CANCELLED dengan TripExecution IN_PROGRESS; cancellation after execution has started returns HTTP 409 `DEPARTURE_EXECUTION_ALREADY_STARTED`.
- **offer mutation vs acceptance:** create/revise/send/supersede/withdraw berlomba dengan acceptance; parent Request lock menyerialisasi operasi, acceptance hanya dapat memakai revision SENT yang masih valid, dan tidak ada Booking ganda.
- **Admin withdraw SENT Offer:** withdrawal mengunci parent Request → grant → Offer, memindahkan SENT ke WITHDRAWN tanpa mengubah snapshot komersial; acceptance paralel hanya memiliki satu pemenang dan replay tidak membuat event ganda.
- **multi-refund payout completion:** resolution tetap PROCESSING sampai seluruh Refund yang terikat ke `departure_cancellation_resolution_id` berstatus PAID; event `refund.payout.succeeded.v1` diproses idempoten, event duplikat tidak menyelesaikan ulang resolution.
- **Admin resolution API contract:** event-create endpoint creates the complete PENDING resolution set; decision endpoint addresses `resolutionId`, requires Idempotency-Key + expectedUpdatedAt + fresh step-up, and records offline Booker choice. Target-capacity conflict returns 409 while leaving resolution PENDING; no public resolution route exists; terminal resolution returns HTTP 409 `CANCELLATION_RESOLUTION_NOT_PENDING`; stale expectedUpdatedAt returns HTTP 409 `CANCELLATION_RESOLUTION_STALE`; full target returns HTTP 409 `RESOLUTION_TARGET_UNAVAILABLE`.

### Kriteria penerimaan CLI pencadangan runtime

Pengujian penerimaan CLI `backup:runtime create/verify` harus menjalankan pemeriksaan berikut; ini bukan simulasi pemulihan atau bukti pencadangan produksi yang lengkap.
- **maintenance confirmation:** `create` harus gagal bila `BACKUP_MAINTENANCE_CONFIRMED=true` tidak diset; tidak boleh memulai dump/copy tanpa operator memastikan ingress, API, worker, dan proses tulis dihentikan.
- **safe filesystem preflight:** `create` harus menolak symlink yang menyamar sebagai temporary upload; jangan mengikuti path yang dapat keluar dari root yang diizinkan.
- **encrypted recovery-set contents:** recovery set tidak menyimpan `database.dump` atau `media.tar.gz` plaintext dan harus berisi tepat tiga artifact sesuai manifest.
- **artifact verification:** `verify` memvalidasi HMAC manifest, checksum, AES-GCM authentication, PostgreSQL dump readability via `pg_restore --list`, dan media archive structure via `tar -tzf`; valid set menghasilkan `ARTIFACT_VERIFIED`.
- **tamper/extra-file rejection:** `verify` menolak file plaintext tambahan dan artifact terenkripsi yang checksum/authentication-nya berubah; tidak mengubah recovery set menjadi valid dengan mengabaikan extra/tampered content.

Batas bukti: CLI checks tidak menjalankan restore ke database production, tidak membuktikan backup set atomik lintas PostgreSQL/filesystem, scheduler/off-site/PITR, atau restore drill; semua itu tetap deployment gates pada [Operasional Runtime](../runtime/RuntimeOperations.md). Exact CI/run evidence dicatat pada Progress Implementasi.

### Skenario penerimaan retensi lintas domain
- **participant with immutable finance references:** saat Participant telah jatuh tempo tetapi masih direferensikan PaymentTransactionParticipantAllocation/Refund/history, worker melakukan ANONYMIZE terhadap atribut PII yang disetujui, mempertahankan row/FK opaque minimum, tidak menghapus ledger atau fakta uang, dan melepas RetentionSubject penunjuk sumber hanya setelah commit.
- **hard-delete dependency gate:** DELETE ditolak/menolak tindakan jika pemeriksaan gagal jika masih ada FK, ledger, history, financial source, media association, atau Legal Hold yang memerlukan row; tidak ada cascade deletion.
- **booking financial preservation:** erasure PII Booking tidak mengubah BookingPriceSnapshot, PaymentObligation/Transaction, participant allocation, Refund/Payout, Expense, FinanceAdjustment, atau ReconciliationRecord yang wajib dipertahankan.
- **purpose-aware asset retention:** MediaAsset memiliki RetentionAssignment kategori/purpose; asset yang masih dipakai revisi yang telah diterbitkan atau sumber Finance yang masih wajib disimpan tidak dihapus; setiap object version/variant/cache/index target diproses idempoten dan Legal Hold direcheck.
- **independent financial evidence retention:** anonymization Participant tidak menghapus bukti pembayaran/refund/Expense yang terikat sumber keuangan; bukti tetap private dan mengikuti policy sumber Finance yang disetujui.
- **Finance evidence eligibility and archive gate (ringkasan):** `REFUND_PROOF`/`EXPENSE_ATTACHMENT` tidak menjadi due berdasarkan upload time atau sekadar Expense VOIDED/payout terminal; tanpa approved source policy dan trusted Finance/Payment eligibility event worker no-action/quarantine. Finance source FKs tetap menunjuk MediaAsset metadata tombstone dan tidak pernah diputus; hanya binary asli boleh dihapus setelah private archive VERIFIED dan typed source map lengkap. Skenario penerimaan kanonis dan seluruh detail berada pada definisi  di bawah.
- **restore quarantine for deletion uncertainty:** restore dari backup yang mungkin mendahului erasure/anonymization wajib quarantine/non-public; jika status deletion tidak dapat dibuktikan dari sumber tepercaya, data/target terkait tidak boleh dipublikasikan atau diproses sampai operator menyelesaikan review.
- **backup expiry boundary:** worker tidak mengklaim immediate purge dari immutable backup; backup/version mengikuti expiry schedule yang disetujui. Tanpa deletion journal independen, V1 tidak menjamin tombstone pasca-backup akan tersedia setelah restore lama; batas ini harus dicatat dalam restore evidence.
- **stale Outbox completion after restore:** Outbox target berstatus PROCESSED pada snapshot tidak membuktikan target eksternal saat ini bersih. Operator melakukan provider/target lookup sebelum replay; ambiguous outcome ditahan untuk manual reconciliation dan tidak boleh blind replay atau duplicate side effect.
- **split-point restore reconciliation:** bila database dan Media Storage dipulihkan dari titik waktu berbeda, layanan tetap quarantine sampai tiap object/version, source association, deletion latch, Legal Hold, dan target eksternal diverifikasi. Target gagal/ambigu tetap tertahan; tidak ada automatic tombstone replay guarantee.
- **restore quarantine without RCJ:** restore database/media snapshot yang lebih lama wajib menutup public/Admin authentication dan worker yang melakukan tindakan destruktifs sampai operator menyelesaikan verification checklist. Tidak ada klaim bahwa perubahan pasca-backup dapat direkonstruksi otomatis.
- **Legal Hold manual reconciliation:** operator memeriksa Legal Hold state dari sumber tepercaya di luar snapshot bila tersedia. Jika ada subject/hold yang tidak dapat dipastikan, destructive retention/media action tetap OFF dan subject terkait dipertahankan; jika cakupan hold tidak diketahui, seluruh worker yang melakukan tindakan destruktif tetap OFF sampai review selesai.
- **retention action reconciliation:** status RetentionAssignment dari snapshot tidak menjadi bukti bahwa tindakan pasca-backup telah selesai. Operator memeriksa policy, provenance, target, dan Legal Hold sebelum melanjutkan; ambiguous assignment tetap tertahan dan tidak di-replay otomatis.
- **AuditEvent restore limitation:** AuditEvent yang ada pada restored DB diverifikasi integritas internalnya, tetapi tidak dianggap bukti lengkap aktivitas setelah backup point. Jika external trusted audit source tersedia, bandingkan; jika tidak, dokumentasikan gap dan jangan mengklaim completeness.
- **Outbox/provider reconciliation:** Outbox command dan provider/target state diperiksa sebelum consumer diaktifkan. PROCESSED dari snapshot tidak membuktikan target saat ini bersih; ambiguous outcome ditahan untuk lookup/manual reconciliation, tanpa blind replay atau duplicate side effect.
- **destructive-operation release gate:** Legal Hold/erasure/retention dan media deletion worker tetap OFF sampai operator memverifikasi status yang relevan, split-point DB/media, target object versions, dan provider outcomes. Tanpa sumber tepercaya, quarantine/hold dipertahankan; tidak ada write-ahead journal guarantee.
- **Minimum bulan kalender:** kebijakan arsip operasional peserta NUN menyimpan durasi sebagai `12 MONTH`; tanggal jatuh tempo dihitung dengan aritmetika kalender PostgreSQL dari TripExecution `COMPLETED`/event penyelesaian perjalanan yang disetujui, bukan `365 DAY`. Perilaku tahun kabisat/akhir bulan harus deterministik; lifecycle `CANCELLED`/tanpa perjalanan/`ABORTED` tidak memiliki waktu mulai yang boleh disimpulkan dan tetap tanpa tindakan sampai pemetaan event ditetapkan.
- **legacy duration backfill menolak tindakan jika pemeriksaan gagal:** positive legacy `retention_days` maps exactly to canonical value + `DAY`; NULL/0/invalid duration on an ACTIVE policy is quarantined and blocks worker activation until explicit correction/retirement; migration reports migrated, retained, quarantined, and manually resolved counts; never infer 1 day or silently activate.
- **Permintaan akses terverifikasi:** permintaan yang diterima melalui email/WhatsApp resmi NUN harus diverifikasi identitasnya; Admin hanya dapat mengekspor data Booking/Peserta yang cocok dan diizinkan dalam scope permission, melalui delivery privat dan AuditEvent; tidak ada pencarian/ekspor peserta secara global.
- **deletion request review:** after-trip erasure request checks 12-month operational minimum, category-specific policy/basis, Legal Hold, financial/FK dependencies, and audit obligations; only eligible categories proceed through trusted RetentionAssignment worker. No direct SQL/admin hard-delete or deletion of immutable financial facts.
- **Pemberitahuan privasi dan kesiapan kontak:** checkout menyimpan versi attestation/Privacy Notice gabungan yang immutable pada `attestation_text_version` dan waktu persetujuan Booker pada `data_attested_at`; kontak privasi publik hanya menggunakan email/WhatsApp NUN yang telah diverifikasi, dan go-live tidak lulus jika kanal kontak masih berupa placeholder atau tidak tersedia.
- **Minimisasi ekspor akses:** permintaan terverifikasi hanya dapat mengekspor data yang diizinkan untuk scope Booking/Peserta yang tepat; tidak ada pencarian global/massal, URL publik permanen, PII pada cache/log, atau NIK tanpa otorisasi. NIK lengkap mewajibkan permission identitas penuh yang terpisah dan MFA step-up terbaru.
- **Peninjauan penghapusan bukan tindakan penghapusan:** tinjauan Admin hanya mencatat disposition per kategori; Legal Hold aktif, policy/assignment hilang atau tidak valid, minimum `12 MONTH` yang belum berakhir, dan dependency keuangan/FK menghasilkan `RETAIN`/`DEFERRED`/tanpa tindakan. Admin tidak dapat menghapus langsung atau mengubah assignment; fakta Payment/Refund/Finance yang immutable tetap dipertahankan.
- **Larangan pengungkapan field privasi:** PII peserta tidak boleh muncul pada join/laporan Finance, manifest, Departure History, log/AuditEvent biasa, atau payload Outbox kecuali pada allowlist minimum yang didokumentasikan secara persis; NIK/identitas lengkap tidak pernah dikembalikan tanpa permission khusus, MFA step-up terbaru, alasan, dan scope Booking/Peserta yang diaudit.

- **Kelayakan bukti Finance, arsip terverifikasi, dan pembersihan yang aman terhadap Legal Hold:** (1) kelayakan tidak boleh ditentukan hanya dari waktu upload, Expense `VOIDED`, atau payout terminal; wajib ada kebijakan sumber yang disetujui serta event lifecycle Finance/Payment tepercaya beserta provenance; event sumber yang hilang/tidak jelas menyebabkan karantina/tanpa tindakan; (2) inventarisasi setiap FK aktif yang memakai MediaAsset dan wajibkan kecocokan persis dengan row bertipe append-only `finance_evidence_archive_sources` untuk RefundPayout, RefundPayoutException, PaymentExceptionResolution, dan Expense; consumer yang tidak dikenal memblokir proses; (3) salin hanya versi objek sumber yang tepat dan telah dipatok ke arsip privat terenkripsi; verifikasi SHA-256, panjang byte, MIME, versi objek arsip, referensi encryption key, dan keterbacaan sebelum status `VERIFIED`; ketidakcocokan/timeout menjadi `QUARANTINED`/tanpa tindakan; (4) FK dan fakta sumber Finance tidak berubah; row MediaAsset tetap sebagai tombstone metadata yang tidak dapat di-deliver dan pencarian arsip menggunakan ID MediaAsset; (5) binary asli hanya boleh dihapus setelah arsip `VERIFIED` dan source map bertipe lengkap; `storage_deleted_at` hanya diisi setelah ketiadaan versi sumber yang tepat dikonfirmasi; (6) pelepasan pointer `RetentionSubject MEDIA_ASSET` terpisah dari FK Finance dan hanya dilakukan setelah arsip serta source mapping dikomit; (7) pembuatan Legal Hold dan reservasi worker menggunakan urutan lock RetentionSubject → LegalHoldSubject → LegalHoldCase; hold aktif/tidak pasti, termasuk pemetaan legacy yang belum terselesaikan, memblokir cleanup/pelepasan/penghapusan arsip dan mempertahankan kedua salinan; periksa ulang setelah I/O eksternal dan sebelum setiap target; (8) tidak ada I/O eksternal saat DB lock dipegang; retry idempoten tidak boleh menimpa arsip terverifikasi atau mengganti versi sumber; (9) arsip dan source mapping tetap append-only dan privat; tidak ada URL publik, PII pada Outbox/AuditEvent, atau binary melalui laporan/ekspor Finance; (10) pastikan tidak ada mutasi/penghapusan PaymentTransaction, Refund, RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense, FinanceAdjustment, ReconciliationRecord, atau Departure History immutable.
- **Perlombaan Legal Hold dan rekonsiliasi pemulihan:** hold yang dikomit sebelum reservasi worker memblokir target destruktif; hold yang dibuat saat penyalinan arsip berlangsung harus terdeteksi pada pemeriksaan ulang setelah penyalinan dan mempertahankan sumber serta arsip; hold yang ada sebelum pelepasan RetentionSubject mencegah pelepasan; hold yang ada sebelum penghapusan objek sumber mencegah penghapusan; ketidakpastian hold/pemetaan legacy harus ditangani secara menolak tindakan jika pemeriksaan gagal. Pemulihan dari backup wajib mempertahankan metadata arsip, pemetaan sumber bertipe, tombstone, dan hold, lalu merekonsiliasi versi arsip/sumber sebelum trafik dibuka.
- **Pemulihan arsip:** konsistensi pemulihan arsip harus diuji pada titik pemisahan proses (DB sebelum/sesudah commit metadata arsip; object storage sebelum/sesudah penyalinan/penghapusan arsip) dalam kondisi karantina. Rekonsiliasikan metadata arsip, pemetaan sumber bertipe, tombstone/storage_deleted_at MediaAsset, versi objek sumber, versi/checksum/panjang/MIME objek arsip, dan Legal Hold sebelum trafik dibuka. Jika DB menyatakan `VERIFIED` tetapi objek arsip hilang/tidak cocok, atau storage memiliki arsip tanpa metadata/source map yang telah dikomit, pembacaan bukti Finance harus tetap dinonaktifkan dan instalasi dikarantina; jangan menyimpulkan status `VERIFIED` atau menghapus salinan yang masih ada. Jika binary asli muncul kembali dari backup setelah tombstone, tolak delivery langsung dan terapkan kembali tombstone sambil mempertahankan arsip valid. Pertahankan arsip dan sumber saat Legal Hold aktif/tidak pasti; jangan lanjutkan pekerjaan destruktif sampai hold dan provenance direkonsiliasi.

- **Otorisasi pembacaan bukti Finance dari arsip:** untuk setiap sumber bertipe (RefundPayout, RefundPayoutException, PaymentExceptionResolution return-funds, Expense), buktikan bahwa permission spesifik sumber dan scope yang tepat menyelesaikan ID MediaAsset serta menyajikan objek live yang dipatok atau arsip `VERIFIED`; tidak ada permission/endpoint arsip baru. MFA terbaru, purpose/alasan, dan AuditEvent wajib untuk keempat sumber, termasuk Expense. Tolak sumber/tenant/cakupan sumber daya yang salah, permission hilang, step-up usang, alasan hilang, arsip tidak ada/dikarantina/belum terverifikasi/tidak cocok, dan sumber tombstone tanpa arsip `VERIFIED`. Response/audit tidak boleh mengekspos kunci penyimpanan, locator arsip, URL permanen/publik, binary mentah dalam metadata, atau PII; laporan/ekspor Finance tetap tanpa binary. Verifikasi row sumber dan FK yang sama sebelum/sesudah pembacaan, serta pastikan tidak ada fakta sumber yang berubah.

- **Integritas generasi arsip dan identitas sumber:** izinkan beberapa generasi immutable untuk satu MediaAsset tanpa menimpa byte/metadata sebelumnya; tegakkan keunikan `(media_asset_id, archive_generation)`, urutan generasi yang meningkat, status terminal `VERIFIED`/`QUARANTINED`, dan pemilihan deterministik generasi `VERIFIED` tertinggi untuk versi sumber yang tepat dan telah dipatok. Tolak ketidakcocokan versi sumber, generasi ambigu, ketidakcocokan MediaAsset arsip/sumber, FK sumber bertipe yang salah, pemetaan duplikat dalam satu generasi, perubahan/penghapusan mapping, dan transisi ke `VERIFIED` jika consumer sumber aktif tidak lengkap/berlebih/tidak dikenal.
- **Perlombaan asosiasi sumber Finance dengan pembersihan arsip:** asosiasi lampiran RefundPayout/RefundPayoutException/PaymentExceptionResolution/Expense dan reservasi arsip yang berjalan bersamaan diserialisasi pada `MediaAsset FOR UPDATE`. Jika asosiasi dikomit lebih dahulu, asosiasi tersebut wajib muncul dalam source map lengkap; jika reservasi dikomit lebih dahulu, asosiasi harus menolak `delete_reserved_at`/`storage_deleted_at`. Verifikasi urutan lock source aggregate → MediaAsset, worker arsip tidak mengunci source aggregate, tidak terjadi deadlock, tidak ada asosiasi yang dapat dikomit setelah snapshot mapping, dan fakta/FK sumber Finance tetap immutable.

- **Penanda reservasi seluruh asset:** buktikan worker menetapkan `MediaAsset.storage_delete_reserved_at` secara atomik di bawah `MediaAsset FOR UPDATE` sebelum snapshot source map/commit Outbox; setiap asosiasi atau claim Finance/CMS/Catalog memeriksa latch ini beserta `storage_deleted_at` di bawah row lock yang sama. `MediaAssetUploadIntent.delete_reserved_at` tetap bersifat lokal pada intent dan tidak dapat menggantikan latch seluruh asset. Reservasi tidak dapat dibatalkan setelah commit; `storage_delete_started_at` ditetapkan setelah pemeriksaan akhir hold/dependency yang terserialisasi dan tepat sebelum request destruktif pertama ke provider, lalu tetap immutable selama retry/pemulihan.
- **Urutan penguncian lifecycle dan batas penghapusan yang tidak dapat dibatalkan:** uji secara bersamaan penyelesaian upload, claim, revoke, asosiasi CMS/Catalog, pembersihan orphan, arsip Finance, serta pembuatan/penutupan Legal Hold. Pastikan urutan lock kanonis dipatuhi; worker tidak mengunci row source aggregate dengan urutan terbalik; hold yang dikomit sebelum `storage_delete_started_at` memblokir penghapusan; hold selama penyalinan arsip mempertahankan kedua salinan; reservasi tidak dapat dibatalkan setelah commit; retry dan pemulihan mempertahankan latch/penanda mulai seluruh asset; ketiadaan versi yang tepat dan telah dipatok wajib dibuktikan sebelum tombstone diselesaikan.
- **Penegakan reservasi pada API:** concurrently race upload completion, CMS/Catalog revision attach/publish, MakeMediaPublic, Finance proof claim, and archive/orphan reservation. Every writer rechecks all three asset-wide fields under MediaAsset FOR UPDATE; whichever reservation commits first blocks later writes. No endpoint can clear a deletion latch or expose storage identifiers.
- **Integritas perintah Outbox:** assert each orphan/archive/original-delete reservation and its versioned Outbox event commit atomically; payloads contain opaque IDs only; worker reloads authoritative scope/version/hold/source-map from DB; duplicate delivery is idempotent; stale fencing token cannot complete; retry/dead-letter/replay cannot clear latches or bypass guards.
- **Pembacaan bukti selama fase pengarsipan/penghapusan:** sebelum `delete-start`, hanya objek live dengan versi tepat yang telah dipatok yang boleh dibaca; setelah `delete-start` ada, hanya arsip `VERIFIED` yang cocok dengan versi sumber yang sama yang boleh dibaca; arsip yang hilang/tidak cocok harus ditolak secara menolak tindakan jika pemeriksaan gagal; setelah tombstone tidak ada fallback ke objek live. Verifikasi keempat sumber Finance bertipe menggunakan permission/MFA/alasan/AuditEvent yang sudah ada, tanpa mutasi atau paparan PII/storage locator.

### Keamanan API dan batas deployment

### Trusted proxy dan host kanonis

- **Skenario tambahan:** Direct client spoofing: forged Forwarded/X-Forwarded-* tidak dapat mengubah client IP, scheme, host, secure-cookie decision, redirect, rate-limit identity, atau audit request context.
- **Skenario tambahan:** Trusted proxy chain: `TRUST_PROXY` adalah satu-satunya konfigurasi yang didukung (default trust zero); `TRUSTED_PROXY_HOPS` tidak didukung dan harus ditolak oleh deployment config validation, bukan dipakai sebagai fallback. Hanya peer/hop/CIDR yang dikonfigurasi dapat memasok forwarded metadata; malformed value/chain, extra hop, wrong peer, boolean true/trust-all, atau direct-to-app path fail closed.
- **Skenario tambahan:** Host/origin allowlist: unknown Host, forwarded host, scheme downgrade, dan unregistered Origin ditolak; configured per-installation canonical host tetap authoritative.
- **Skenario tambahan:** TLS/cookie edge: production cookie Secure/HttpOnly/host-only/SameSite dan HTTPS redirect diverifikasi di reverse-proxy topology nyata; direct backend exposure tidak dapat bypass edge policy.

### CSRF dan sesi peramban

- **Skenario tambahan:** Session synchronizer token: unsafe cookie-authenticated methods memerlukan `X-CSRF-Token` HMAC-SHA-256 yang terikat pada nama + raw session cookie, memakai `CSRF_HMAC_KEY` per installation; production startup menolak key missing/invalid; token no-store, tidak di URL/body/query/log, constant-time compare. Uji issuance dari `POST /auth/login` dan `GET /auth/me`; MFA promotion/session rotation harus menghasilkan token baru; missing/invalid/expired/other-session token ditolak; rotasi key membatalkan token lama tanpa mencabut session. Coverage Admin wajib mencakup `POST /admin/crew`, `PUT /admin/crew/{crewProfileId}`, `POST /admin/crew/{crewProfileId}/deactivate`, `POST /admin/operations/departures/{departureId}/crew-roster`, `PUT /admin/operations/departures/{departureId}/crew-roster/{entryId}`, dan `DELETE /admin/operations/departures/{departureId}/crew-roster/{entryId}`, `POST /admin/finance/expenses/{expenseId}/void`, `POST /admin/finance/adjustments`, `POST /admin/payment-exceptions/{exceptionId}/return-payout-attempts`, `POST /admin/payment-exception-return-payout-attempts/{attemptId}/unknown`, `POST /admin/payment-exception-return-payout-attempts/{attemptId}/fail`, `POST /admin/payment-exception-return-payout-attempts/{attemptId}/succeed`, dan `POST /admin/payment-exceptions/{exceptionId}/resolutions`. Untuk setiap route, uji token missing/invalid/expired/other-session ditolak dan token valid diterima bersama Origin sah. Setiap route wajib memasang synchronizer-token guard dan memiliki positive/negative route-level HTTP/browser tests; Origin middleware saja bukan synchronizer-token. Public capability cookie tidak tercakup oleh session guard saat ini; lihat .
- **Skenario tambahan:** Login-CSRF: `POST /auth/login` dan bootstrap tanpa cookie authority memakai exact Origin/Referer (Origin malformed/non-termasuk daftar izin tidak boleh diselamatkan Referer); login response menerbitkan token untuk full/MFA_PENDING cookie. MFA verify/recovery wajib token challenge dan response sukses merotasi session cookie + token; `GET /auth/me` memulihkan token no-store setelah reload. Logout, enrollment, recovery rotation, password change, dan step-up memerlukan token full-session. Invitation/password-reset token-bound flows memakai exact Origin + sekali pakai operation token/rate limit tanpa synchronizer token; cross-site attempts ditolak.
- **Sinkronisasi token capability publik — runtime V1 sudah tersedia:** `POST /public/checkout/contexts` mengeluarkan cookie context dan token CSRF terikat cookie; `POST /public/bookings` memverifikasi token tersebut, mengikat Booking ke context/slot yang sama, lalu menerbitkan `PublicBookingAccessGrant` dan token CSRF yang terikat pada cookie Booking. Test service/HTTP saat ini mencakup bootstrap no-store, penolakan target Offer legacy, context aktif/expiry, slot peserta, Trip OFF, dan idempotent replay. Lengkapi HTTP/browser adversarial coverage untuk exact Origin pada bootstrap, missing/invalid token, token/cookie lintas context atau Booking, rotasi/revokasi grant, dan cross-site form/fetch. `CsrfGuard` session-only bukan kontrol capability; route capability wajib mempertahankan verifikasi token yang terikat pada cookie secara eksplisit. PrivateTripRequest/Offer grant flow tetap legacy/deferred dan bukan V1.
- **Skenario tambahan:** No state-changing safe method: GET/HEAD/OPTIONS tidak memiliki side effect; SameSite dan Fetch Metadata hanya defense-in-depth. CSRF/Origin enforcement berlaku pada browser cookie/capability routes; machine-to-machine callback tidak masuk jalur ini dan wajib memakai provider authentication tersendiri.

### Identitas beban kerja dan penyedia

- **Skenario tambahan:** Worker separation: setiap workload class memiliki authenticated principal berbeda per instalasi/environment; principal berasal dari trusted bootstrap/platform identity (mTLS atau signed short-lived audience-bound credential untuk lintas proses). Admin session, browser cookie, queue payload, actor_reference, dan caller-supplied identity header tidak dapat mengautentikasi worker.
- **Skenario tambahan:** Audience/action scope: wrong audience, unknown workload, revoked/expired credential, wrong environment, atau unauthorized command/resource ditolak dan diaudit tanpa processing.
- **Skenario tambahan:** Least privilege: worker database dan secret-manager grants dibatasi pada job; satu worker tidak dapat memanggil privileged operation milik worker lain.
- **Skenario tambahan:** Callback boundary: endpoint, credential, merchant/environment, adapter actor, inbox, dan idempotency namespace terikat per instalasi; HTTPS-only, signature-verified constant-time, dan payload tidak dapat menetapkan installation/tenant/resource/internal status. Callback POST tanpa Origin/Referer hanya dapat melewati browser-origin middleware pada exact machine-to-machine route allowlist dan hanya diterima setelah signature/merchant/environment verification; invalid signature tetap ditolak.
- **Skenario tambahan:** Callback replay/collision: stale/replayed/duplicate events idempotent; provider identity sama dengan canonical payload berbeda dikarantina dan memicu security alert.
- **Skenario tambahan:** Callback secret rotation: active/overlap secret behavior eksplisit; secret lama ditolak setelah revoke/cutover; secret tidak muncul di log/audit/error/artifact.
- **Skenario tambahan:** Callback network independence: source IP allowlist bukan authentication factor; forged callback tanpa signature valid ditolak dari IP mana pun. Callback sah tanpa Origin/Referer tetap harus lolos signature/merchant binding; broad Origin middleware bypass tidak diperbolehkan.

### Isolasi instalasi dan resource

- **Skenario tambahan:** Installation context berasal dari trusted deployment/database binding; client tenantId/installationId/Host/Forwarded/X-Forwarded-* atau header lain tidak dapat memilih installation lain; edge proxy strips/replaces forwarded headers.
- **Skenario tambahan:** Two-installation isolation: synthetic clients A/B memiliki backend, DB, secrets, provider credentials, storage namespace, dan backup terpisah; credential/object reference A tidak dapat membaca/menulis B.
- **Skenario tambahan:** In-installation ownership: UUID/resource IDs dari Booking/Departure/Finance/CMS scope lain ditolak tanpa enumeration atau side effect.
- **Skenario tambahan:** Provider callback binding: order/reference hanya dicari dalam installation dan merchant terkonfigurasi; cross-installation reference dan wrong merchant/environment ditolak.
- **Skenario tambahan:** Worker installation binding: identitas beban kerja dan job payload terikat satu installation/environment; cross-installation event replay ditolak.
- **Skenario tambahan:** Backup/restore boundary: restore satu installation tidak mengekspos atau memutasi DB, Media Storage, off-site backup, backup encryption keys, atau sessions installation lain; proses restore tidak boleh memakai backup artifact/credential lintas instalasi.

## 16. Kriteria penerimaan Booking, Private Trip, Scheduling, dan Payment

Skenario berikut melengkapi cakupan pengujian lintas domain yang sebelumnya belum dijelaskan secara utuh. Skenario generic manual-payment hanya berlaku untuk instalasi yang mengaktifkannya; seluruhnya nonaktif untuk NUN V1 Midtrans. Skenario ini adalah spesifikasi, bukan klaim bahwa runtime test telah dieksekusi.

### Konteks checkout Open Trip
- **Context Open Trip hanya diterbitkan untuk Departure PUBLISHED dan booking window aktif:** product/package/Meeting Point/itinerary harus kompatibel.
- **Context menyimpan installation, target type/ID, expiry, dan slot count:** client tidak dapat mengganti target atau jumlah slot setelah penerbitan.
- **Context expired, revoked, completed, atau target tidak lagi eligible menolak checkout tanpa membuat Booking.:**
- **Legacy/deferred only — Context Private Trip terikat pada Offer SENT tertentu:** bukan target checkout V1. Private Trip katalog checkout context terikat pada Departure dan memakai PricePackage tier.
- **Slot participant dibuat di sisi server dengan ID stabil:** duplicate, missing, foreign-context, atau consumed slot ditolak.
- **Cookie context opaque, HttpOnly, Secure, SameSite sesuai kontrak:** token mentah tidak disimpan dan tidak masuk log.
- **GET context/current hanya mengungkap state minimum milik cookie yang benar:** tanpa cookie atau cookie lain ditolak aman.
- **Origin/CSRF bootstrap dan mutasi mengikuti API edge contract:** Origin palsu dan Referer fallback yang tidak sah ditolak.
- **Jumlah peserta harus sama dengan slot yang dialokasikan:** client tidak dapat menambah/mengurangi slot pada submission.
- **Checkout hanya menerima satu Booker attestation yang mencakup seluruh peserta:** timestamp dan text version dibuat di sisi server.
- **Idempotency key sama dan payload sama mengembalikan hasil pertama:** payload berbeda menghasilkan conflict; changed canonical payload returns HTTP 409 `IDEMPOTENCY_CONFLICT`.
- **Concurrent checkout untuk context/key yang sama menghasilkan satu Booking dan satu CapacityAllocation.:**
- **DB failure pada tahap participant/snapshot/payment obligation/history/audit/outbox mengembalikan seluruh transaksi tanpa state parsial.:**
- **Pemisahan kredensial checkout context:** Context ID hanya locator, bukan kredensial; cookie authority bersifat host-only Secure/HttpOnly, raw cookie secret tidak pernah dikembalikan melalui JSON/URL/log, dan token CSRF hanya dikembalikan melalui bootstrap `no-store` yang terdokumentasi serta terikat pada cookie/grant yang benar.

### Checkout peserta dan NIK
- **Setiap slot peserta harus memiliki tepat satu participant payload:** duplicate/missing slot ditolak.
- **Urutan kartu frontend tidak mengubah slot identity:** mapping server memakai slot ID, bukan array index.
- **Field wajib peserta divalidasi di sisi server dan normalisasi tidak mengubah identitas secara ambigu.:**
- **Nama, tanggal lahir, gender, kontak, alamat, dan data lain hanya disimpan sesuai field contract:** field tak dikenal ditolak/diabaikan sesuai schema policy.
- **NIK wajib berupa string 16 digit:** leading zero dipertahankan dan numeric JSON ditolak.
- **NIK dienkripsi sebelum persistence:** response hanya masked value sesuai permission dan purpose.
- **NIK plaintext tidak muncul di log, trace, analytics, AuditEvent, Outbox, error, atau telemetry.:**
- **Checkout tidak menerima upload KTP, file identity, media intent, scanner result, atau RestrictedEvidence identity.:**
- **Attestation Booker tunggal berlaku untuk semua peserta dan versi teks disimpan immutable.:**
- **Semua participant rows, checkout slot claims, snapshots, obligation, allocation, idempotency, history, audit, dan outbox commit atomik.:**
- **Batas usia minimum 17 tahun dihitung di sisi server pada waktu checkout:** Usia di bawah 17 tahun ditolak; usia 17 tahun atau lebih diterima berdasarkan tanggal lahir dan waktu server yang tepercaya, bukan usia/pernyataan dari client.

### Grant akses Booker
- **Grant hanya diterbitkan setelah Booking berhasil dan terkait tepat satu Booking serta installation.:**
- **Grant secret opaque ditampilkan satu kali:** hanya hash disimpan dan token tidak dicatat pada log/audit.
- **Cookie Booking A hanya dapat membaca Booking A:** reference Booking B tidak memperluas scope.
- **Grant revoked/expired/rotated tidak dapat digunakan:** replay dan cross-installation access ditolak.

### Privasi dan enkripsi NIK
- **NIK menerima tepat 16 digit ASCII:** whitespace, separator, huruf, Unicode lookalike, dan panjang lain ditolak.
- **Leading zero dipertahankan pada validasi, enkripsi, dekripsi terotorisasi, dan tampilan masked.:**
- **Ciphertext disimpan dengan key version/nonce/tag yang dibutuhkan dan tidak ada fallback plaintext.:**
- **Encryption key tidak tersedia untuk frontend/client:** rotasi key mempertahankan kemampuan dekripsi terotorisasi dan audit.
- **Response publik/Booker hanya menampilkan masked NIK:** full NIK tidak dikembalikan pada list/detail standar.
- **Full NIK read memerlukan permission, cakupan sumber daya, fresh step-up bila ditentukan, purpose/reason, dan AuditEvent.:**
- **Search/filter/export/report tidak menerima atau mengeluarkan full NIK:** pencarian menggunakan mekanisme yang disetujui tanpa plaintext leakage.
- **Backup/restore dan log redaction tidak mengubah NIK menjadi plaintext atau menghilangkan key-version provenance.:**

### Private Trip Request (warisan/ditunda)

> Legacy/deferred test cases. Tidak termasuk acceptance V1 dan tidak boleh digunakan untuk menyatakan Private Trip runtime selesai. Private Trip katalog publik wajib diuji melalui alur Booking standar dan price tier.
- **Public create PrivateTripRequest memvalidasi field minimum, rate limit, idempotency, dan tidak membuat Booking/Departure/Capacity.:**
- **Request grant dibuat bersama Request secara atomik:** cookie secret ditampilkan satu kali dan hanya hash tersimpan.
- **GET current hanya mengembalikan Request yang terikat pada cookie:** ID/reference Request lain tidak dapat dipakai sebagai credential.
- **Request closed/cancelled/expired menolak create/read Offer action sesuai lifecycle.:**
- **Concurrent duplicate submission dengan idempotency sama membuat satu Request dan satu grant.:**
- **Audit/outbox failure menggagalkan create atomik:** tidak ada Request tanpa grant atau grant tanpa Request.

### Akses Private Trip yang dibatasi per Request (warisan/ditunda)
- **Cookie grant mengakses hanya satu PrivateTripRequest dalam installation yang sama.:**
- **Offer reference adalah locator, bukan credential:** tanpa request grant akses ditolak.
- **Request grant yang revoked/expired/closed tidak dapat membaca Offer atau menerima/menolak Offer.:**
- **Cookie Request A tidak dapat membaca Offer milik Request B walaupun offerReference valid.:**
- **Offer DRAFT/withdrawn/expired tidak diungkapkan sebagai actionable Offer kepada Booker.:**
- **Offer SENT yang masih valid dapat dibaca melalui request grant dan response hanya berisi snapshot yang boleh diketahui Booker.:**
- **Grant tidak dapat dipindahkan ke installation lain atau dipakai sebagai Admin identity.:**
- **Rate limit berlaku lintas instance untuk current/read/accept/decline capability endpoints.:**
- **Cookie rotation/revocation segera membuat token lama tidak berlaku dan response menggunakan no-store.:**
- **Access denial tidak membocorkan keberadaan Request/Offer di luar grant scope.:**

### Checkout katalog Private Trip

- **Direct catalog booking:** Private Trip catalog product uses `PRIVATE_TRIP_BOOKING` checkout context bound to a Departure; Booking is created directly without PrivateTripRequest/Offer.
- **Package tier:** backend resolves one PricePackageTier from the selected PricePackage and participantCount; no tier ID/amount is accepted from the browser.
- **Meeting Point eligibility:** selected Meeting Point must have both PackageMeetingPointPrice eligibility and DepartureMeetingPoint mapping for the selected PricePackage.
- **Capacity and atomicity:** Booking, participant rows, immutable financial snapshot, PaymentObligation, and CapacityAllocation commit atomically; capacity conflict leaves no partial Booking.
- **Legacy isolation:** existing PrivateTripRequest/Offer rows remain readable, but no V1 catalog checkout depends on Offer acceptance.

### Private Trip Offer (warisan/ditunda)

> Legacy/deferred test cases; tidak termasuk acceptance V1. Private Trip katalog publik menggunakan Booking langsung dan tier harga per peserta.
- **Create Offer hanya untuk Request OPEN yang belum ditutup:** Offer tidak membuat Booking/Departure/Capacity.
- **Offer DRAFT memiliki line items tervalidasi dan tidak terlihat sebagai penawaran yang dapat diterima Booker.:**
- **Update DRAFT memerlukan expectedUpdatedAt:** stale update konflik tanpa partial mutation.
- **Submit mengubah DRAFT menjadi SENT secara atomik setelah quote, expiry, terms, dan resource availability tervalidasi.:**
- **Offer SENT immutable:** perubahan komersial memerlukan revision/withdrawal path yang ditentukan, bukan overwrite.
- **Offer withdrawal hanya mengubah lifecycle Offer dan tidak membuat Booking atau mengalokasikan kapasitas.:**
- **Offer expiry menggunakan database time:** Offer expired tidak dapat diterima meskipun client mengirim waktu lama.
- **Accept memerlukan request grant dan offerReference yang benar:** locator saja tidak cukup.
- **Accept hanya untuk Offer SENT yang belum expired dan Request masih OPEN.:**
- **Offer package/price/Meeting Point/itinerary/currency/participant count dibaca dari immutable Offer snapshot.:**
- **Accept memvalidasi semua participant forms dan satu Booker attestation:** tidak ada upload KTP.
- **Target Departure/resource compatibility dan kapasitas per peserta diperiksa di dalam transaction dengan row lock.:**
- **Concurrent acceptance Offer yang sama menghasilkan tepat satu Booking dan satu allocation GROUP.:**
- **Concurrent acceptance dua Offer yang berebut kapasitas tidak dapat oversell:** loser menerima conflict/domain rejection.
- **Accept commit Booking, participants, snapshots, obligation, allocation, status history, grant state, idempotency, audit, dan outbox atomik.:**
- **Failure setelah reservation capacity atau saat insert Booking me-rollback seluruh state dan tidak meninggalkan allocation orphan.:**

### Permintaan pembatalan Booking
- **Admin hanya dapat mencatat request melalui kanal resmi NUN:** tidak ada customer cancellation endpoint/form pada V1.
- **Request scope BOOKING memerlukan verified Booking access, permission, reason, idempotency, dan actor audit.:**
- **Request scope PARTICIPANT wajib menunjuk participant yang masih eligible dan milik Booking tersebut.:**
- **Foreign participant ID atau Booking/participant mismatch ditolak tanpa mengungkap resource lain.:**
- **Duplicate active request untuk scope BOOKING yang sama ditolak:** replay idempotent mengembalikan request awal.
- **Duplicate active request untuk participant yang sama ditolak:** participant berbeda dapat memiliki request aktif masing-masing.
- **Scope BOOKING dan PARTICIPANT tidak dapat aktif bersamaan:** uji kedua urutan race dengan Booking row lock.
- **Review memerlukan permission dan expectedUpdatedAt:** stale request tidak dapat disetujui.
- **Reject request hanya mengubah request lifecycle dan mencatat reason/audit:** participant/Booking/allocation tidak berubah.
- **Approval participant hanya mengubah participant sasaran menjadi CANCELLED:** peserta lain tetap aktif.
- **Approval BOOKING mengubah Booking sesuai lifecycle policy dan tidak secara implisit membuat refund payout.:**
- **Seluruh peserta CANCELLED/FORFEITED tidak otomatis mengubah Booking.status atau CapacityAllocation.:**

### Ketersediaan Scheduling publik
- **Public availability hanya menampilkan Departure PUBLISHED dalam booking window:** DRAFT/terminal tidak bocor.
- **Response tidak memuat participant PII, Booking IDs, allocation ledger, internal counters, atau Admin-only fields.:**
- **Availability/capacity bersifat indikatif dan tidak menjadi reservasi atau jaminan slot.:**
- **Filter product/date/Meeting Point hanya mengembalikan Departure yang cocok dengan relasi eligible.:**
- **Departure yang berubah menjadi penuh/closed setelah query ditolak saat checkout melalui transactional revalidation.:**

### Pembatalan Departure oleh operator
- **Cancel command hanya Admin berizin dengan fresh step-up, reason, expectedUpdatedAt, dan idempotency.:**
- **Event cancellation snapshot seluruh active allocations pada Departure dalam satu transaction:** duplicate event idempotent.
- **Departure CANCELLED dan pending resolution set dibuat atomik:** failure tidak meninggalkan event parsial.
- **Booker choice dicatat Admin setelah diterima offline:** tidak ada public resolution endpoint atau customer account.
- **FULL_REFUND hanya menghasilkan refund atas paid-share yang eligible:** tidak melebihi nominal diterima dan tidak membuat payout otomatis sukses.
- **RESCHEDULE hanya dapat dipilih melalui resolution valid:** target kompatibel dan maksimal satu reschedule sesuai policy.

### Kewajiban pembayaran
- **Satu Booking memiliki tepat satu PaymentObligation:** duplicate create ditolak oleh unique invariant.
- **amount_due dan currency berasal dari immutable Booking commercial snapshot:** client amount/currency diabaikan atau ditolak.
- **FULL berarti collectible obligation 100% tanpa deposit_amount.:**
- **DEPOSIT_AND_BALANCE mensyaratkan deposit_amount tepat 50% amount_due:** 49.99/50.01/99.99/100.00 ditolak untuk amount_due 100.00.
- **DP dihitung di sisi server:** client tidak dapat mengirim persentase atau nominal variabel.
- **PaymentObligation status UNPAID/PARTIALLY_PAID/PAID dihitung dari recognized PaymentTransaction, tidak dari callback browser.:**
- **Booking CONFIRMED dapat bersamaan dengan obligation PARTIALLY_PAID setelah DP terverifikasi:** kedua lifecycle tidak disamakan.
- **Gross obligation tetap immutable:** collectibleBalance dihitung dari remainingAmount peserta ACTIVE dan tidak mencakup unpaid share peserta CANCELLED/FORFEITED.

### Pelunasan BALANCE per peserta
- **Payment-instructions selalu menampilkan sisa saldo per peserta ACTIVE:** berlaku untuk satu maupun beberapa Departure cohort; peserta terminal/fully-paid tidak ditawarkan sebagai target.
- **Participant-scoped BALANCE hanya menagih remainingAmount peserta sasaran:** request menggunakan participantReference milik Booking yang sama; peserta lain tidak diwajibkan membayar lebih awal.
- **Participant-scoped BALANCE tersedia untuk cohort tunggal maupun multi-cohort:** perubahan jumlah cohort tidak boleh menghilangkan pilihan bayar per peserta.
- **Aggregate BALANCE satu cohort, bila ditampilkan, harus jelas sebagai opsi melunasi seluruh peserta:** aksi ini terpisah dari pelunasan per peserta dan tidak boleh disamarkan sebagai pembayaran peserta tunggal.
- **Satu pembayaran BALANCE aktif/reconciliation-pending mengunci pembuatan BALANCE lain sampai statusnya jelas:** UI tidak boleh menawarkan aksi yang backend akan tolak; attempt PENDING yang sama tetap dapat dilanjutkan.
- **Deadline dan forfeiture dihitung per peserta:** peserta yang melewati deadline tidak dapat membuat attempt baru; peserta lain tetap mengikuti deadline masing-masing; tidak ada pembayaran ulang/pengaktifan kembali setelah peserta gugur.

### PaymentSubmission manual umum — nonaktif pada NUN V1
- **Manual submission tersedia hanya untuk instalasi yang mengaktifkan generic manual-payment capability:** tidak diaktifkan untuk NUN V1 Midtrans.
- **Submission memerlukan obligation/stage yang eligible dan tidak boleh melebihi outstanding amount.:**
- **Submission reference/idempotency unik:** duplicate request tidak membuat submission kedua.
- **Customer tidak dapat mengubah status menjadi verified atau memasok actor/verifier identity.:**
- **Manual submission generic tidak boleh dipakai untuk mengakui Midtrans transaction atau bypass provider callback.:**
- **Submission proof intent, bila diaktifkan pada instalasi lain, harus PAYMENT_PROOF dan terikat pada obligation/submission yang sama.:**
- **Cross-tenant, cross-Booking, wrong-purpose, unscanned, or unclaimed proof asset ditolak.:**
- **Admin verification memerlukan permission, source scope, reason, actor, expectedUpdatedAt, dan AuditEvent.:**
- **Reject/approve decision bersifat idempotent:** conflicting terminal decision memerlukan correction workflow terpisah.
- **Manual capability disabled pada NUN menolak endpoint, upload intent, permission grant, dan frontend control.:**

### PaymentVerification manual umum — nonaktif pada NUN V1
- **Verification hanya untuk submission generic yang eligible:** tidak digunakan untuk Midtrans NUN V1.
- **Verifier tidak dapat memverifikasi submission miliknya sendiri bila separation-of-duties policy melarangnya.:**
- **Approval mengakui nominal yang benar-benar diverifikasi dan tidak melampaui obligation outstanding.:**
- **Submission rejected/expired/revoked tidak dapat diverifikasi ulang melalui replay.:**
- **Duplicate verification request idempotent:** key sama payload berbeda konflik.
- **Concurrent verification untuk obligation yang sama diserialisasi agar total recognized amount tidak overshoot.:**
- **Wrong Booking/obligation/stage/currency atau mismatched proof asset ditolak.:**
- **AuditEvent mencatat actor, reason, source, amount, outcome:** tidak menyimpan full PII atau kunci penyimpanan.
- **Verification transaction failure tidak meninggalkan PaymentTransaction/obligation partial state.:**
- **Manual verification tidak mengubah provider event status dan tidak dapat mengakui Midtrans callback yang belum tervalidasi.:**
- **Overpayment/underpayment masuk exception review, bukan auto-paid.:**
- **Payment proof read memakai permission terpisah, step-up/reason/audit sesuai source:** tidak ada public proof URL.
- **Generic proof access tidak mengaktifkan customer proof upload pada NUN.:**
- **Verification/reconciliation outcome tidak mengubah Booking/Capacity secara tidak sah.:**

## 17. Keterlacakan Kebutuhan dan Kriteria Penerimaan

> Bagian ini menghubungkan kebutuhan, aturan bisnis, invariant API/schema, skenario pengujian, lapisan pengujian, dan bukti penerimaan yang diwajibkan. Status implementasi, hasil eksekusi, exact SHA, environment, dan tanggal verifikasi hanya dicatat pada Progress Implementasi.

### 17.1 Tujuan dan pengendalian perubahan

Bagian ini menjadi peta keterlacakan kebutuhan checkout publik dan pengelolaan media. Perubahan skenario pengujian atau acceptance harus ditinjau bersama kontrak domain pemiliknya; bagian ini bukan tracker progres.

Spesifikasi kanonis hanya boleh diubah melalui perubahan dokumentasi/kode yang ditinjau ketika terdapat bukti implementasi terverifikasi atau keputusan bisnis yang disetujui. Kontrak terkait dan pengujian harus diperbarui dalam perubahan yang sama; status implementasi serta bukti eksekusi dicatat pada `ImplementationProgress.md`.

### 17.2 Pemilik keputusan dan kontrak lintas domain

Tabel ini menetapkan pemilik normatif untuk keputusan/kontrak utama. Satu aturan atau angka hanya memiliki satu dokumen pemilik. Dokumen lain boleh menjelaskan penerapan, tetapi harus merujuk ke owner dan tidak membuat salinan keputusan yang dapat berubah sendiri.

| Keputusan atau kontrak | Dokumen pemilik | Dokumen lain hanya merujuk untuk |
|---|---|---|
| Product vision, scope NUN ADVENTURE, deployment reusable per klien, dan V1 non-goals | [Persyaratan Produk](../product/ProductRequirements.md) | [Aturan Bisnis](../business/BusinessRules.md) business policy; [Arsitektur Sistem](../architecture/SystemArchitecture.md) deployment architecture; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) user experience |
| Modular monolith, satu backend dan database terisolasi per instalasi, tanpa multi-tenant SaaS/control plane | [Arsitektur Sistem](../architecture/SystemArchitecture.md) — [System Architecture](../architecture/SystemArchitecture.md) |  product model; [Operasional Runtime](../runtime/RuntimeOperations.md) deployment/runbook |
| Open Trip/Private Trip, Camping/One Day Trip, WNI-only, no customer account/OTP/public participant link | [Aturan Bisnis](../business/BusinessRules.md) [Aturan Bisnis](../business/BusinessRules.md) |  scope; [Model Domain](../domain/DomainModel.md) model; [Kontrak API](../api/APIContracts.md) API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) UI; [Spesifikasi Keamanan](../security/SecuritySpecification.md) privacy |
| Participant intake identity policy: WNI-only V1, NIK 16 digit typed-only, minimum age 17 saat checkout, tanpa foto/scan KTP | [Aturan Bisnis](../business/BusinessRules.md) §12.2.4–§12.2.4.1 | [Model Domain](../domain/DomainModel.md) participant model; [Database Schema](../database/DatabaseSchema.md) physical fields; [Kontrak API](../api/APIContracts.md) DTO; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) form behavior; [Spesifikasi Keamanan](../security/SecuritySpecification.md) encryption/masking; dokumen ini acceptance |
| DP tepat 50% atau FULL 100%, Midtrans otomatis, tanpa customer payment-proof upload | [Aturan Bisnis](../business/BusinessRules.md) — [Aturan Bisnis](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) payment aggregate/ledger; [Kontrak API](../api/APIContracts.md) API; [Operasional Runtime](../runtime/RuntimeOperations.md) provider runtime; dokumen ini acceptance |
| Refund H-14+ 100%, H-13..H-7 50%, H-6..H-0 0%; reschedule maksimal sekali per peserta, cutoff normal H-7 dan Admin-assisted WhatsApp exception setelah cutoff; settlement hanya wajib bila target H-3 atau lebih dekat | [Aturan Bisnis](../business/BusinessRules.md) — [Business Rules](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) calculation snapshot/transaction; [Kontrak API](../api/APIContracts.md) API; dokumen ini tests |
| H-3 unpaid balance: slot dan paid-share peserta forfeited; tidak ada remaining balance yang ditagih setelah forfeiture | [Aturan Bisnis](../business/BusinessRules.md) — [Business Rules](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) participant allocation/collectible calculation; [Kontrak API](../api/APIContracts.md) API; dokumen ini acceptance |
| Retensi operasional peserta minimum 12 bulan kalender setelah trip selesai; erasure request ditinjau per kategori, tujuan, Legal Hold, dan kewajiban audit/keuangan | [Aturan Bisnis](../business/BusinessRules.md) — [Aturan Bisnis](../business/BusinessRules.md) §12.2.4.1 | [Database Schema](../database/DatabaseSchema.md) schema; [Spesifikasi Keamanan](../security/SecuritySpecification.md) privacy/Legal Hold controls; [Operasional Runtime](../runtime/RuntimeOperations.md) runtime enforcement; dokumen ini conditional acceptance |
| Resolusi pembatalan Departure oleh NUN: pilihan Booker dicatat Admin melalui kanal operasional; tanpa customer portal atau public resolution endpoint | [Aturan Bisnis](../business/BusinessRules.md) — [Aturan Bisnis](../business/BusinessRules.md) §12.2.6 | [Model Domain](../domain/DomainModel.md) lifecycle; [Kontrak API](../api/APIContracts.md) Operations API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) Admin UI; [Operasional Runtime](../runtime/RuntimeOperations.md) Booking runtime; dokumen ini acceptance |
| PRE_TRIP manual, manifest tanpa attendance/check-in, Departure ABORTED sebagai SOP internal | [Aturan Bisnis](../business/BusinessRules.md) — [Business Rules](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) lifecycle/history; [Kontrak API](../api/APIContracts.md) Operations API; [Arsitektur Sistem](../architecture/SystemArchitecture.md) module boundary; dokumen ini tests |
| Team Directory categories Guide/Asisten/Porter/Dokumenter/Admin dan publish/unpublish/archive | [Aturan Bisnis](../business/BusinessRules.md) — [Aturan Bisnis](../business/BusinessRules.md) | [Model Domain](../domain/DomainModel.md) TeamMemberProfile; [Kontrak API](../api/APIContracts.md) API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) UI; [Operasional Runtime](../runtime/RuntimeOperations.md) CMS runtime |
| Penutupan Private Trip Request (legacy/deferred; bukan V1 acceptance): grant aktif dicabut dan Offer DRAFT/SENT menjadi WITHDRAWN secara atomik; acceptance/close diserialisasi oleh parent Request lock | [Model Domain](../domain/DomainModel.md) — [Aturan Transaksi](../domain/DomainModel.md) | [Aturan Bisnis](../business/BusinessRules.md) alur bisnis §4; [Database Schema](../database/DatabaseSchema.md) persistence; [Kontrak API](../api/APIContracts.md) route/DTO; [Spesifikasi Keamanan](../security/SecuritySpecification.md) access control; [Operasional Runtime](../runtime/RuntimeOperations.md) Booking runtime; dokumen ini race acceptance |
| PaymentObligation agregat per Booking dan Booking CONFIRMED dapat berstatus PARTIALLY_PAID | [Model Domain](../domain/DomainModel.md) — [Domain Model](../domain/DomainModel.md) | [Aturan Bisnis](../business/BusinessRules.md) policy; [Database Schema](../database/DatabaseSchema.md) schema; [Kontrak API](../api/APIContracts.md) API; dokumen ini tests |
| Stable largest-remainder participant allocation, append-only adjustment, refund/forfeiture paid-share | [Model Domain](../domain/DomainModel.md) — [Transaction Rules](../domain/DomainModel.md) | [Database Schema](../database/DatabaseSchema.md) persistence; [Kontrak API](../api/APIContracts.md) API; [Operasional Runtime](../runtime/RuntimeOperations.md) Finance/refund runtime; dokumen ini tests |
| Domain aggregate, state machine, immutable snapshot, terminal transition, dan source-of-truth ownership | [Model Domain](../domain/DomainModel.md) — [Domain Model](../domain/DomainModel.md) | [Aturan Bisnis](../business/BusinessRules.md) policy; [Database Schema](../database/DatabaseSchema.md) fields/constraints; [Kontrak API](../api/APIContracts.md) routes; [Operasional Runtime](../runtime/RuntimeOperations.md) runtime; dokumen ini acceptance |
| PostgreSQL model/field/type/default/FK/index/check/trigger/migration dependency | [Database Schema](../database/DatabaseSchema.md) [Database Schema](../database/DatabaseSchema.md) dan [Database Schema](../database/DatabaseSchema.md) | [Model Domain](../domain/DomainModel.md) semantics; [Spesifikasi Keamanan](../security/SecuritySpecification.md) privacy guard; [Operasional Runtime](../runtime/RuntimeOperations.md) runtime requirement; dokumen ini migration tests |
| Route, method, request/response DTO, error code, idempotency, dan API compatibility | [Kontrak API](../api/APIContracts.md) — dokumen [API](../api/APIContracts.md) dan kontrak domain terkait | [Model Domain](../domain/DomainModel.md)/[Database Schema](../database/DatabaseSchema.md) source contract; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) consumer; [Spesifikasi Keamanan](../security/SecuritySpecification.md) permission; dokumen ini API tests |
| Module boundary, application port, dependency direction, transaction orchestration, dan Outbox envelope | [Arsitektur Sistem](../architecture/SystemArchitecture.md) — [System Architecture](../architecture/SystemArchitecture.md) dan [Arsitektur Sistem](../architecture/SystemArchitecture.md) | [Model Domain](../domain/DomainModel.md) aggregate/lock owner; [Kontrak API](../api/APIContracts.md) API; [Operasional Runtime](../runtime/RuntimeOperations.md) adapter; dokumen ini integration tests |
| Frontend route, state, form, loading/error/recovery, accessibility, SEO, dan CMS consumer behavior | [Spesifikasi Frontend](../frontend/FrontendSpecification.md) [Spesifikasi Frontend](../frontend/FrontendSpecification.md) |  scope; [Kontrak API](../api/APIContracts.md) DTO; [Spesifikasi Keamanan](../security/SecuritySpecification.md) security; dokumen ini browser acceptance |
| Kepemilikan konten produk, PackageInclusion/PackageExclusion, published TravelProductRevision, dan batas Product Workspace terhadap design system | [Persyaratan Produk](../product/ProductRequirements.md) untuk kebutuhan; [Aturan Bisnis](../business/BusinessRules.md) untuk policy; [Model Domain](../domain/DomainModel.md) untuk ownership/aggregate; [Database Schema](../database/DatabaseSchema.md) untuk persistence; [Kontrak API](../api/APIContracts.md) untuk API/snapshot; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) untuk UX | Dokumen ini acceptance; [ImplementationProgress.md](../implementation/ImplementationProgress.md) untuk status dan evidence |
| Session, MFA, CSRF/Origin, permission/cakupan sumber daya, sensitive data, Media purpose, RestrictedEvidence boundary | [Spesifikasi Keamanan](../security/SecuritySpecification.md) [Spesifikasi Keamanan](../security/SecuritySpecification.md), [Spesifikasi Keamanan](../security/SecuritySpecification.md), [Spesifikasi Keamanan](../security/SecuritySpecification.md) sesuai subdomain | [Database Schema](../database/DatabaseSchema.md) schema guard; [Kontrak API](../api/APIContracts.md) API; [Spesifikasi Frontend](../frontend/FrontendSpecification.md) consumer; [Operasional Runtime](../runtime/RuntimeOperations.md) enforcement; dokumen ini security tests |
| Expiry transaksi provider dan rekonsiliasi callback terlambat; provider expiry memakai `provider_expires_at`, sedangkan H-3 adalah business deadline terpisah | [Operasional Runtime](../runtime/RuntimeOperations.md) [Operasional Runtime](../runtime/RuntimeOperations.md) | [Aturan Bisnis](../business/BusinessRules.md) H-3 policy; [Database Schema](../database/DatabaseSchema.md) legacy `valid_until` vs provider field; [Kontrak API](../api/APIContracts.md) payment API; dokumen ini provider/late-event tests |
| Booking/CMS/Media/RefundPayoutException runtime, provisioning, worker, backup/recovery, Finance importer, monitoring dan runbook | [Operasional Runtime](../runtime/RuntimeOperations.md) — dokumen [Runtime](../runtime/RuntimeOperations.md), [CMS](../runtime/RuntimeOperations.md), [Media](../runtime/RuntimeOperations.md), [Operasional Runtime](../runtime/RuntimeOperations.md), serta [Operations](../runtime/RuntimeOperations.md) | [Model Domain](../domain/DomainModel.md)/[Database Schema](../database/DatabaseSchema.md)/[Kontrak API](../api/APIContracts.md)/[Spesifikasi Keamanan](../security/SecuritySpecification.md) owner policy/field/API/security; dokumen ini acceptance; `ImplementationProgress.md` untuk bukti eksekusi aktual |
| skenario pengujian, lapisan pengujian, keterlacakan kebutuhan, gerbang kualitas CI, dan kriteria rilis | dokumen ini — [Pengujian dan Rilis](./TestingAndRelease.md) | dokumen induk domain requirement/contract owners; `ImplementationProgress.md` untuk hasil eksekusi aktual |
| Status implementasi, checkbox, dependency, PR/commit/SHA, hasil CI, blocker, dan tanggal verifikasi | [ImplementationProgress.md](../implementation/ImplementationProgress.md) | Tidak boleh diduplikasi sebagai status aktif di dokumen ini atau README |

### 17.3 Prinsip pemetaan bukti

Setiap requirement harus dapat ditelusuri dari keputusan bisnis dan invariant API/schema ke skenario pengujian, lapisan pengujian minimum, serta bentuk bukti penerimaan. skenario pengujian adalah spesifikasi skenario; pencantuman skenario tidak menyatakan bahwa kode pengujian tersedia atau pernah dijalankan. Keberadaan file test, hasil CI, status branch, dan bukti environment dicatat hanya pada Progress Implementasi.

### 17.4 Keterlacakan Checkout Publik

Tabel berikut memetakan kebutuhan checkout dan pengelolaan media ke kelompok skenario terperinci di dalam dokumen ini. Setiap baris menyebutkan cakupan perilaku yang harus dibuktikan; tidak menggunakan kode internal sebagai acuan audit.

| Kebutuhan yang harus ditelusuri | Cakupan skenario penerimaan |
|---|---|
| Context, cookie, Origin/CSRF, slot, dan Booker attestation | Penerbitan context, kepemilikan cookie, validasi Origin/CSRF, binding slot, dan attestation Booker. |
| Field peserta, NIK, usia, enkripsi, dan privasi | Validasi data peserta, NIK typed-only, batas usia, enkripsi, masking, dan redaksi. |
| Checkout Open Trip, atomicity, dan idempotency | Pembuatan Booking atomik, alokasi kapasitas, idempotensi, rollback, dan retry. |
| Private Trip Request, access grant, Offer, expiry, dan acceptance race (legacy/deferred) | Tidak termasuk requirement-to-scenario acceptance V1; referensi persistence historis saja. |
| DP/FULL, satu kewajiban agregat, allocation per peserta, dan Midtrans | DP 50% atau FULL 100%, kewajiban agregat, pembagian nominal peserta, validasi callback, dan rekonsiliasi provider. |
| Expiry instruksi awal, pembayaran terlambat, dan forfeiture H-3 | Expiry provider, callback terlambat, pemeriksaan status, serta forfeiture peserta pada H-3. |
| Pembatalan peserta/Booking, refund, dan reschedule | Pembatalan parsial, kalkulasi refund dari paid-share, satu payout sukses, dan batas reschedule. |
| Manifest, eksekusi perjalanan, dan Departure History | Snapshot peserta, roster kru, TripExecution, dan riwayat Departure. |
| Purpose, upload, scanning, variant, delivery, dan cleanup media | Isolasi tujuan, validasi upload, pemindaian, pembuatan varian, delivery, retensi, dan penghapusan aman. |
| Team Directory dan publication/media isolation | Lifecycle profil, publikasi, asosiasi media, dan batas akses publik. |
| Legal Hold, retention, restore, dan privacy erasure | Persetujuan retensi, penahanan legal, pemulihan, dan peninjauan permintaan penghapusan data. |
| Bukti keuangan privat dan otorisasi Restricted Evidence | Pembatasan akses bukti keuangan, audit akses, dan pemisahan dari Media CMS/Katalog. |

Kasus yang secara eksplisit memerlukan browser E2E, provider sandbox, populated-database preflight, atau restore drill tetap merupakan gerbang bukti tersendiri; pencantuman skenario pada tabel ini tidak berarti pengujian tersebut sudah dijalankan.

| Kebutuhan / skenario | Lapisan minimum | Bukti yang diharapkan |
|---|---|---|
| Pembuatan context dengan tepat satu target bertipe | API + PostgreSQL | Satu context, jumlah slot tepat, target/jumlah immutable |
| Cookie/`X-CSRF-Token`, Origin, context, target, expiry, atau state revoked tidak sesuai; Open Trip bootstrap salah (PrivateTripRequest grant-bound token recovery adalah legacy/deferred) | API/keamanan | Open Trip dan Private Trip katalog menolak token/authority yang tidak cocok; Request-grant recovery tidak termasuk V1 acceptance |
| Kepemilikan slot dan binding stabil setelah urutan UI berubah | API + frontend | Slot tetap terikat ke peserta yang sama; lintas-slot ditolak |
| Field wajib, jumlah peserta, NIK string/angka nol di depan, kosakata gender | Unit + API + PostgreSQL | Input tidak valid ditolak sebelum transaksi; nilai kanonis tersimpan |
| Batas usia 16/17 dan perilaku jam server | Unit + API | Usia di bawah 17 ditolak; usia 17+ diterima berdasarkan hitungan server |
| Booker attestation tidak ada/false/timestamp/versi dimanipulasi | API + PostgreSQL | Checkout ditolak kecuali bernilai true; timestamp/versi ditentukan server |
| NIK tidak valid, nilai kosong, panjang bukan 16 digit, atau angka nol di depan berubah | Frontend + API + PostgreSQL | Ditolak; NIK diperlakukan sebagai string dan tidak dikonversi ke angka |
| Akses baca NIK penuh tanpa permission atau kebutuhan tugas | API/keamanan | Ditolak; tampilan biasa masked; akses sensitif diaudit |
| Checkout mencoba mengirim upload intent/foto KTP/evidence claim | Frontend + API | Tidak ada kontrol UI/endpoint upload KTP; payload tambahan ditolak/tidak digunakan |
| NIK muncul di log, analytics, error, atau AuditEvent umum | Keamanan + observability | Nilai lengkap tidak bocor; redaksi dan masking berlaku |
| Jalur berhasil checkout Open Trip | Integrasi API | Satu Booking PENDING_PAYMENT, peserta tepat; tidak ada file KTP/evidence claim, snapshot, alokasi, kewajiban |
| Data peserta tidak lengkap atau jumlah tidak cocok | API + PostgreSQL | Tidak ada penulisan parsial Booking, peserta, alokasi, atau kewajiban |
| Retry dengan key/payload sama dan key sama/payload berbeda | Konkurensi API + PostgreSQL | Retry menghasilkan satu hasil logis; payload berbeda menghasilkan conflict deterministik |
| Perlombaan slot kapasitas terakhir dan validasi ulang harga/state | Konkurensi PostgreSQL | Satu pemenang valid; tidak ada oversell atau state parsial |
| Binding context/penerima/expiry/jumlah peserta Private Trip Offer (legacy/deferred) | Integrasi API | Tidak termasuk V1 acceptance; Private Trip katalog memakai context Departure + PricePackage tier dan Booking standar |
| Race acceptance/expiry dan atomic conversion Private Trip Offer (legacy/deferred) | PostgreSQL concurrency + Integrasi API | Tidak termasuk V1 acceptance. Private Trip katalog diuji melalui Booking standar, Departure/PricePackage eligibility, participant tier, dan alokasi kapasitas. |
| Dua Offer revision dari Request yang sama diterima bersamaan (legacy/deferred) | Konkurensi PostgreSQL + API | Tidak termasuk V1 acceptance; persistence historis saja. |
| Dua Offer berbeda berebut unit kapasitas GROUP terakhir pada Departure yang sama (legacy/deferred) | Konkurensi PostgreSQL | Tidak termasuk V1 acceptance; Private Trip katalog memakai capacity rule Booking standar. |
| Snapshot komersial Offer tetap immutable setelah master product/Meeting Point/itinerary berubah (legacy/deferred) | API + PostgreSQL | Tidak termasuk V1 acceptance; Booking katalog memakai BookingPriceSnapshot. |
| Request ditutup ketika Offer acceptance sedang berlangsung (legacy/deferred) | Konkurensi PostgreSQL + API | Tidak termasuk V1 acceptance. |
| Create/revise/send/supersede/withdraw Offer berlomba dengan acceptance (legacy/deferred) | Konkurensi PostgreSQL + API | Tidak termasuk V1 acceptance. |
| Admin withdraw SENT Offer bersamaan dengan acceptance (legacy/deferred) | Konkurensi PostgreSQL + API | Tidak termasuk V1 acceptance. |
| Batas nominal FULL dan DP agregat Booking pada kedua jenis perjalanan | Unit + API + PostgreSQL | FULL=100%; satu DP agregat tepat 50%; satu pelunasan sisa; PostgreSQL harus menerima tepat 50.00% dan menolak 49.99%, 50.01%, 99.99%, 100%, serta NULL; tanpa PaymentObligation/transaksi provider per peserta; ledger alokasi internal tetap tersedia |
| Midtrans provider event tervalidasi vs transaksi diakui dan status agregat | Adapter + API + PostgreSQL | Tidak ada PaymentSubmission/customer proof upload untuk NUN V1; hanya callback/Get Status tervalidasi yang dapat mengakui dana; UNPAID/PARTIALLY_PAID/PAID diturunkan dari PaymentObligation agregat dan terpisah dari status Booking |
| Booking rombongan dengan banyak peserta dan satu pembayaran Midtrans DP agregat | API + PostgreSQL | Satu PaymentObligation dan satu instruksi/transaksi provider agregat per Booking; Booking CONFIRMED dapat bersamaan dengan PaymentObligation PARTIALLY_PAID; ledger alokasi immutable memetakan nominal ke peserta tanpa membuat transaksi provider/status kewajiban individual |
| Expiry transaksi provider untuk Open Trip dan Private Trip publik | Midtrans sandbox + callback/API + PostgreSQL | Callback tervalidasi atau Get Status Admin yang terotorisasi membuktikan expiry provider; Booking menjadi EXPIRED, CapacityAllocation dilepas, dan PaymentAttempt ditandai terminal satu kali secara atomik. Tidak ada payment-expiry worker atau TTL lokal pada V1. |
| Callback provider setelah tenggat, tetapi pembayaran berhasil sebelum tenggat | Adapter provider + rekonsiliasi API/Admin | Timestamp provider terautentikasi mencegah klasifikasi terlambat yang salah; jika kapasitas sudah dilepas, pemulihan hanya melalui keputusan Admin yang diaudit setelah pemeriksaan kapasitas; tidak ada pengambilan kapasitas otomatis |
| Pembayaran benar-benar berhasil setelah expiry atau timestamp ambigu | API + alur Admin | Tidak ada reaktivasi otomatis; pembayaran masuk rekonsiliasi; tidak ada oversell; jalur refund bila kapasitas tidak tersedia |
| Callback expiry dan rekonsiliasi Get Status Admin berjalan bersamaan dengan callback pembayaran | Konkurensi PostgreSQL + adapter provider | Hasil tunggal deterministik; tidak ada pelepasan kapasitas ganda, konfirmasi duplikat, atau downgrade pembayaran tepat waktu yang terverifikasi. Tidak ada worker expiry khusus V1. |
| Midtrans webhook signature, durable acceptance, duplicate/collision, callback out-of-order, Get Status reconciliation | Adapter contract + API + PostgreSQL + provider sandbox | Kriteria penerimaan: skenario validasi webhook Midtrans pada bagian ini harus lulus; hanya fakta provider tervalidasi mengakui dana, tanpa state downgrade atau transaksi ganda. Ini target pengujian, bukan hasil eksekusi yang telah dibuktikan. |
| Hitung mundur frontend mencapai tenggat dan memuat ulang state server | Komponen frontend + integrasi API | Client tidak dapat memperpanjang deadline, mengonfirmasi pembayaran, atau mengambil kapasitas; arahan setelah expiry mengikuti state API |
| Booking terkonfirmasi menjadi sumber peserta manifest Departure | Integrasi PostgreSQL | Manifest hanya mengembalikan peserta Booking terkonfirmasi melalui ACTIVE BookingParticipantDepartureAssignment + ACTIVE CapacityAllocationParticipant yang cocok dengan Departure cohort; Booking.departure_id tetap checkout/original |
| Manifest tidak tersedia atau gagal dibaca | Integrasi API | Kegagalan read manifest tidak membuat/mengubah attendance dan tidak membatalkan transaksi konfirmasi Booking |
| Permit code diisolasi dari workspace peserta umum | API authorization + PostgreSQL permission behavior + browser E2E | Dedicated per-user read/manage permission; exact Departure scope; audit/no-store; field tidak tampil pada Participants, Booking, Manifest, atau Finance |
| Permit-code write menangani scope, retry, concurrency, dan audit | Unit + HTTP + PostgreSQL + browser E2E | Same-key retry idempotent; stale timestamp dan peserta yang berpindah Departure ditolak; gagal AuditEvent tidak mengubah kode; browser save menampilkan hasil server |
| Enkripsi, masking, pencarian terbatas, permission metadata/file, redaksi audit | Keamanan + integrasi | Least privilege; tidak ada kebocoran PII/evidence |
| Checkout browser, tampilan instruksi Midtrans, return/redirect, status pembayaran provider, dan pemulihan setelah callback terlambat | Browser E2E + provider sandbox | Booker hanya melihat instruksi yang terikat Booking; tidak ada customer receipt upload/PaymentSubmission/PAYMENT_PROOF untuk NUN Midtrans; redirect tidak mengonfirmasi paid; UI mengikuti status API dan rekonsiliasi provider |

### 17.5 Keterlacakan Isolasi Tujuan Media

| Kebutuhan / skenario | Lapisan minimum | Bukti yang diharapkan |
|---|---|---|
| Taksonomi purpose dan penetapan dari server | Unit + API + PostgreSQL | Hanya lima purpose kanonis; client tidak dapat memilih purpose |
| Purpose tidak dapat diubah setelah dibuat | PostgreSQL | Update langsung ditolak oleh penegakan database |
| Purpose-association guards baseline dan Team Directory | PostgreSQL behavior probes | Lima purpose-association triggers baseline menolak purpose salah pada lima tabel asosiasi CMS/Catalog; migration Team Directory menambah trigger keenam untuk `team_member_profile_revision_media`. Sembilan association/reference paths baseline tidak sama dengan jumlah purpose-association triggers. |
| Pembuatan intent dan idempotency | API + PostgreSQL | Domain target, purpose, visibility, intent, audit/outbox sesuai |
| Capability tulis satu objek saja dan expiry | Kontrak adapter storage | Tidak dapat list/read/overwrite; capability kedaluwarsa ditolak |
| Verifikasi byte, ukuran, MIME, checksum, versi | Adapter storage + API | Ketidakcocokan ditolak; versi immutable yang tepat dikunci |
| Pemindaian terautentikasi atas versi yang dikunci | Worker + adapter | CLEAN/REJECTED/QUARANTINED memiliki provenance tepercaya |
| Scanner tidak tersedia, timeout, job duplikat, hasil palsu | Worker + keamanan | Fail closed; retry idempoten; identitas tidak tepercaya ditolak |
| Attach CMS/Catalog sesuai purpose domain | API + PostgreSQL | Hanya asset milik purpose dan target/penggunaan yang diizinkan diterima |
| Binding sumber tepat dan claim satu kali untuk Payment/Refund/Finance | Konkurensi PostgreSQL + API | Sumber/purpose salah atau claim duplikat ditolak |
| Typed claim bukti PaymentException RETURN_FUNDS | API + PostgreSQL + concurrency | `payment_exception_return_payout_attempt_id` adalah target additive financial-claim; harus menunjuk attempt milik exception yang sama, `REFUND_PROOF`, dan hanya di-claim saat RETURN_FUNDS berhasil; ini bukan purpose-association trigger baru. Rujuk , 015–017 dan /010. |
| TeamMemberProfile revision-media isolation/publication | API + PostgreSQL + browser E2E | Target additive Team Directory hanya menerima CMS_CONTENT dari instalasi sama; attach CLEAN, draft PRIVATE diperbolehkan, publish/public delivery wajib CLEAN+PUBLIC+ACTIVE+penunjuk publikasi. Rujuk , 015–025. |
| Publikasi hanya CLEAN + PUBLIC + revision aktif + role yang diizinkan | PostgreSQL + API | Transaksi publish ditolak jika salah satu syarat tidak terpenuhi |
| List/read/attach lintas domain CMS/Catalog | API/keamanan | Akses lintas domain ditolak tanpa membocorkan keberadaan asset |
| Permission metadata keuangan berbeda dari permission file | API/keamanan | Grant terpisah ditegakkan dan pembacaan file diaudit |
| Isolasi RestrictedEvidence | PostgreSQL + API | KTP/evidence tidak pernah muncul pada list, attach, atau delivery MediaAsset |
| Delivery publik untuk draft, stale, private, pending, rejected, quarantined, atau asset terlepas | API + CDN/cache | Tidak ada delivery publik |
| Perlombaan claim dengan cleanup, penghapusan versi tepat, Legal Hold | Konkurensi PostgreSQL + storage | Objek yang sudah di-claim/ditahan tidak dihapus; retry idempoten |
| Evaluasi policy retensi berdasarkan kategori/purpose | Unit + PostgreSQL | Trigger/durasi sesuai kategori; tidak mengasumsikan TTL global |
| Legal Hold memblokir penghapusan objek utama dan turunan | API + worker + storage | Hold menjadi otoritas, diaudit, dan mencegah seluruh jalur penghapusan |
| Retensi lintas DB, versi objek, variant, cache CDN, dan backup | Worker + integrasi provider | Penghapusan dapat diaudit, diulang, direkonsiliasi, dan masa berlaku backup terdokumentasi |
| Erasure Participant/Booking dengan FK Finance, immutable allocation/refund, dan Departure History | PostgreSQL + domain integration + concurrency | PII dianonimkan dan pointer dilepas; fakta finansial/history tidak terhapus/cascade; hard DELETE hanya setelah dependency preflight |
| Restore DB/PITR/object version yang memuat data sebelum erasure | Restore drill + worker + storage integration | Instalasi tetap quarantine/non-public; tombstone/deletion ledger diputar ulang, Legal Hold dicek, object versions diverifikasi sebelum traffic dibuka |
| MediaAsset purpose retention dengan financial source association | PostgreSQL + worker + storage integration | Asset CMS/Catalog mengikuti lifecycle purpose; REFUND_PROOF/EXPENSE_ATTACHMENT mengikuti kewajiban sumber Finance; exact object version/variant/cache/backup tiap target direkonsiliasi |
| Gangguan storage/scanner/CDN/KMS/worker dan alert backlog | Integrasi observability | Alert muncul dengan diagnostik yang sudah direduksi dan pemilik tindak lanjut jelas |
| Rekonsiliasi objek/baris yatim dan retry penghapusan | Integrasi worker | Rekonsiliasi dapat dilaporkan, dibatasi, dan idempoten |
| Unggah CMS/Catalog, status scan, attach, publish, retry | Browser E2E | UI terisolasi per domain mengikuti state server |
| Bukti/attachment keuangan dan akses terbatas | Browser E2E | Tidak ada URL publik; permission dan binding sumber tepat |

### 17.6 Tahapan eksekusi pengujian

1. **Persiapan kontrak:** pastikan requirement, keputusan bisnis, invariant API/schema, skenario pengujian, dan acceptance criteria saling tertaut.
2. **Pengujian implementasi:** jalankan unit, Integrasi PostgreSQL, adapter contract, API authorization/CSRF, frontend component/accessibility, serta browser E2E sesuai risiko dan cakupan modul.
3. **Verifikasi rilis:** jalankan pengujian wajib pada exact release-candidate SHA dan konfigurasi environment yang relevan; catat workflow run, versi provider/environment, laporan, serta waiver yang disetujui pada Progress Implementasi.
4. **Batas klaim:** hasil hanya berlaku untuk commit dan environment yang benar-benar diuji. E2E tidak menjadi syarat kelengkapan dokumentasi, tetapi menjadi gate runtime untuk workflow yang memerlukannya.

### 17.7 Perbedaan kelengkapan dokumentasi dan implementasi

#### Dokumentasi lengkap

**Dokumentasi Lengkap** berarti:
- Setiap perilaku yang relevan untuk implementasi memiliki sumber otoritatif.
- Spesifikasi API, DB, runtime, frontend, keamanan, operasional, dan pengujian saling tertaut serta konsisten.
- Setiap pilihan bisnis/infrastruktur yang belum diputuskan memiliki pemilik yang jelas dan tidak ada asumsi tersembunyi.
- Kriteria penerimaan dan urutan implementasi dapat diuji.
- Sumber yang sudah ditetapkan hanya berubah melalui pengendalian perubahan yang disetujui.

#### Implementasi lengkap

**Implementasi Lengkap** berarti:
- Kode runtime dan frontend tersedia pada branch yang dituju.
- Database, adapter provider, worker, dan integrasi beroperasi.
- Pengujian otomatis dan pemeriksaan keamanan wajib lulus.
- Alur E2E lulus pada environment representatif.
- Runbook operasional, monitoring, pemulihan, retensi, dan gerbang go-live telah disetujui.

Kedua tonggak ini tidak boleh disamakan. Kelengkapan spesifikasi tidak membuktikan implementasi, dan keberadaan source code tidak membuktikan kelengkapan dokumentasi maupun kesiapan deployment.

### 17.8 Kriteria Kesiapan Perubahan Implementasi

PR runtime di masa depan wajib:
- Menyebut bagian dan kontrak pemilik yang relevan secara spesifik.
- Merujuk matriks keterlacakan ini dan skenario pengujian yang dicakup.
- Menyatakan kompatibilitas schema/API dan tidak mengubah kontrak yang telah ditetapkan secara diam-diam.
- Menyertakan pengujian positif, negatif, otorisasi, konkurensi, kegagalan, retry, dan audit sesuai ruang lingkup.
- Menyertakan observability operasional serta perilaku rollback/pemulihan.
- Tidak menyatakan seluruh pekerjaan domain selesai hanya berdasarkan satu PR modul parsial.

### 17.9 Dokumen induk terkait

- [Operasional Runtime](../runtime/RuntimeOperations.md)
- [Operasional Runtime](../runtime/RuntimeOperations.md)
- [Spesifikasi Frontend](../frontend/FrontendSpecification.md)
- [Spesifikasi Runtime Media](../runtime/RuntimeOperations.md)
- [Progress Implementasi](../implementation/ImplementationProgress.md) — satu-satunya sumber status implementasi dan evidence aktual.

### 17.10 Pemetaan kriteria penerimaan keputusan bisnis lintas domain

Tabel ini adalah indeks keterlacakan tingkat keputusan, bukan katalog skenario kedua atau sumber kebijakan. Detail acceptance normatif berada pada §15.1–§15.7 dan suite skenario pengujian terkait; dokumen domain dokumen induk domain tetap menjadi pemilik aturan/kontrak. Status eksekusi dan evidence aktual hanya dicatat pada `ImplementationProgress.md`.

| Domain | Rujukan skenario terperinci | Bukti penerimaan |
|---|---|---|
| Booking | §15.1 — pembatalan peserta dan pembatalan parsial rombongan | Hanya peserta target menjadi CANCELLED; peserta lain tetap aktif; slot tidak dialihkan otomatis; CapacityAllocation tidak dilepas otomatis |
| Booking/Payment | §15.1–§15.2 — forfeiture H-3 dan batas tagihan peserta | Peserta menjadi FORFEITED; slot dan seluruh paid-share peserta hangus; peserta lain tidak ikut hangus |
| Booking/Refund | §15.1–§15.2 — refund 0% pada H-0 | Refund 0%; peserta CANCELLED; slot hangus |
| Refund | §15.1 — batas kalender refund | Refund 100%/50%/0% dari nominal yang telah dibayar peserta terkait |
| Refund | §15.1 — refund parsial berbasis paid-share | Nominal tidak melebihi paid-share; satu payout sukses per Refund; attempt gagal tidak dihitung |
| Booking/Scheduling | §15.3 — reschedule per peserta | Maksimal satu kali per peserta; cutoff normal H-7, Admin-assisted WhatsApp exception setelah cutoff; settlement sebelum pindah hanya wajib bila target H-3 atau lebih dekat; target kompatibel; harga/snapshot tetap |
| Identity/Booking | §15.5 — NIK typed-only tanpa unggahan KTP | NIK 16 digit sebagai string; terenkripsi/masked; tidak ada endpoint/UI/upload intent/scanner KTP |
| Payment/Integration | §15.6 — autentikasi dan rekonsiliasi callback Midtrans | Hanya callback tervalidasi yang dapat mengubah fakta pembayaran; seluruh anomali masuk exception/audit |
| Refund/Integration | §15.6 — capability refund provider dan payout manual tercatat | Refund otomatis hanya bila didukung; jalur manual memiliki payout reference dan bukti |

Atribusi pembayaran peserta harus dapat direkonsiliasi ke satu PaymentObligation dan settlement agregat Booking. Pengujian wajib mencakup rounding, partial refund, forfeiture, serta ceiling refund agar tidak ada jumlah yang dibayarkan/dikembalikan dua kali.

### 17.11 Gerbang Checkout dan Runtime

Pengujian migration wajib membuktikan invariant schema yang relevan, termasuk tidak adanya artefak upload KTP, field alamat terenkripsi, DP tepat 50%, integritas CapacityAllocation, dan satu payout sukses per Refund. Rujukan SQL behavior/catalog test harus dipertahankan pada keterlacakan evidence yang sesuai; status ketersediaan file dan hasil eksekusinya dicatat hanya pada Progress Implementasi.

Kelulusan migration tidak membuktikan runtime checkout siap. Acceptance runtime wajib menguji transaksi penuh yang membuat Booking, peserta, context, allocation, PaymentObligation, grant, history, audit/Outbox, dan idempotency, termasuk deferred guard saat COMMIT.

Runtime acceptance yang tetap wajib mengikuti matriks checkout publik pada §4:

- Context Open Trip/Private Trip, cookie authority, Origin/CSRF, expiry/revocation, dan binding slot yang tepat.
- Kelengkapan Booker/participant, NIK 16 digit terenkripsi, usia minimal 17 tahun, dan perlindungan PII pada response/log.
- Commit atomik Booking dan seluruh resource terkait; idempotency untuk retry/duplikasi; rollback penuh ketika salah satu guard gagal.
- Private Trip katalog publik dapat membuat Booking langsung melalui checkout context Departure, memvalidasi PricePackage tier berdasarkan jumlah peserta, dan mengalokasikan kapasitas secara atomik; tidak ada Request grant atau Offer acceptance pada V1.
- Tidak ada upload KTP, `KTP_FRONT`, RestrictedEvidence identitas, scanner job, customer PaymentSubmission, atau `PAYMENT_PROOF` pada NUN V1.

Preflight database klien yang telah berisi data dan inventaris object historis tetap wajib sebelum deployment. Hasil clean migration CI tidak boleh dipakai sebagai bukti bahwa data production sudah dimigrasikan.

## 18. Kesiapan Rilis, Dependency, dan Risiko

Bagian ini menetapkan kriteria stabil untuk menilai kesiapan implementasi dan produksi. Status aktual per modul, PR, commit, CI, environment, dan tanggal verifikasi hanya dicatat pada tracker `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md); dokumen ini tidak menjadi dashboard status harian.

### 18.1 Model bukti dan otoritas status

Tiga lapisan bukti harus dibedakan:
1. Design/contract evidence: keputusan bisnis, domain model, schema target, API contract, security control, UI specification, dan acceptance criteria sudah terdokumentasi.
2. Repository/runtime evidence: source code, Prisma model/migration, controller/guard, worker, adapter, executable test, dan exact commit pada repository.
3. Environment/release evidence: populated-database preflight, provider sandbox/onboarding, staging/browser E2E, deployment, backup/restore drill, monitoring, key recovery, dan production smoke test.

Satu lapisan tidak menggantikan lapisan berikutnya. Prisma model tidak membuktikan runtime; backend runtime tidak membuktikan frontend integration; CI clean database tidak membuktikan populated client database; local backup tidak membuktikan recovery production.

- dokumen induk domain adalah pemilik kontrak/desain per domain.
- dokumen ini adalah pemilik katalog pengujian, acceptance, release gates, residual risks, dan sign-off evidence.
- T adalah satu-satunya sumber status pekerjaan yang berubah: module checkbox, PR, commit SHA, CI run, test evidence, blocker, dan verification date.
- Setiap klaim test/CI harus mencantumkan exact SHA, workflow/run, event, dan cakupan. File test yang ada bukan bukti test tersebut pernah dieksekusi.
- Baseline source, exact SHA, workflow run, dan bukti environment dicatat pada `ImplementationProgress.md` — [Progress Implementasi](../implementation/ImplementationProgress.md); dokumen ini hanya menetapkan jenis bukti dan kriteria penerimaannya.

### 18.2 Gerbang kesiapan per alur kerja

| Workstream | Bukti keluar minimum sebelum consumer/release terkait |
|---|---|
| Repository dan development foundation | Toolchain/version pin konsisten, reproducible install/build, lint/typecheck/test/build gates, secrets tidak masuk repository, dependency graph tanpa circular dependency. |
| Database dan migration | Prisma validation/generation, clean migration, populated-database preflight, catalog assertions, backfill/disposition plan, rollback boundary, compatibility checks, concurrency/integrity tests. |
| Identity dan Security | Session/MFA/Owner bootstrap, permission/cakupan sumber daya, route-level CSRF negative tests untuk setiap cookie mutation, Origin/trusted proxy, rate limit, audit/redaction, key custody/recovery, negative authorization tests. |
| CMS dan Media | Revision/publish lifecycle, typed media association, purpose/visibility, scan/variant, public delivery/revocation, cleanup/Legal Hold, private preview, Admin/public UI, upload-to-delivery E2E, populated storage preflight. |
| Catalog, Pricing, dan Scheduling | CRUD/publish projection, package/itinerary/Meeting Point/add-on, immutable price snapshot, quote validation, Departure availability, atomic alokasi kapasitas/release/expiry, race/concurrency tests. |
| Booking dan public checkout | Booker + seluruh participant intake satu sesi, NIK typed-only/encrypted, di sisi server age/policy validation, context/slot binding, atomic Booking/capacity transaction, idempotency, access grant, browser E2E, no KTP photo or customer account flow. |
| Payment dan Midtrans | PaymentObligation per Booking, DP tepat 50% atau FULL 100%, signed/replay-safe webhook, provider status reconciliation, satu balance payment, immutable participant allocation ledger, provider sandbox evidence, duplicate/late/ambiguous event tests. |
| Cancellation, refund, dan reschedule | Policy snapshot immutable, participant paid-share calculation, H-14/H-13..H-7/H-6..H-0 boundaries, Admin approve-calculated-or-reject only, one-time per-participant reschedule windows/payment gates, payout idempotency, exception/retry and reconciliation tests. |
| Operations dan Crew | Manifest berasal dari Booking/CapacityAllocation, Departure History/TripExecution hanya sesuai approved scope, CrewProfile/CrewRoster terpisah dari TeamMemberProfile, permission/CSRF negative tests; no attendance/check-in subsystem. |
| Finance dan Outbox | Typed source reconciliation, append-only adjustment/reversal, expense lifecycle, payment/refund exception, private MediaAsset evidence access, durable Outbox/idempotency, reporting/export acceptance, permission/step-up/audit. |
| Frontend publik dan Admin | Konten dari CMS, route/sitemap/SEO, responsive/accessibility, session/MFA/CSRF terlindungi, UI sesuai permission, state loading/empty/error/recovery, alur checkout publik/Admin, serta browser E2E pada browser yang didukung. |
| Pengujian dan kualitas | Pengujian unit/domain, integrasi PostgreSQL, schema/catalog/preflight, konkurensi, API/otorisasi, keamanan negatif, frontend browser E2E, regresi, dan bukti release candidate yang dipetakan ke kebutuhan pemiliknya. |
| Deployment, backup, recovery, production operations | Per-client isolation, persistent storage, proxy/no-store, secret/key recovery, provider credentials, monitoring/alerting, off-site backup, CMS Owner backup/export/upload/verify/confirm, safe staging/swap/rollback, quarantine/sign-off, successful restore drill, incident/on-call ownership, production smoke test. |

### 18.3 Gerbang rilis keamanan dan privasi

- Penegakan CSRF synchronizer-token wajib dilakukan pada setiap route. Middleware Origin/CORS saja bukan penggantinya.
- Setiap mutasi yang menggunakan autentikasi cookie wajib memiliki CSRF guard yang telah diuji; setiap tindakan istimewa/sensitif wajib memiliki otorisasi, pemeriksaan cakupan sumber daya, audit, dan step-up bila diwajibkan.
- Inventory cookie-authenticated mutation wajib mencakup CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, PaymentException, dan seluruh controller mutasi lain yang masuk scope. Setiap route wajib memakai synchronizer-token `CsrfGuard` serta positive/negative route-level tests sebelum workflow Admin terkait diaktifkan. Origin middleware adalah mitigasi cross-origin, bukan pengganti CSRF token.
- NIK pada NUN V1 hanya diinput sebagai teks, dienkripsi sebelum disimpan, ditampilkan secara tersamarkan, tidak dimasukkan ke log/analytics/tracing/error payload, dan tidak pernah digunakan sebagai identifier publik atau kunci pencarian.
- Ketentuan khusus WNI dan batas usia minimum merupakan kebijakan instalasi/bisnis, bukan constraint skema Core yang berlaku universal.
- RestrictedEvidence terpisah dari MediaAsset. NUN V1 tidak mengaktifkan unggahan KTP atau menjadikan evidence identitas sebagai prasyarat checkout.
- Retention/Legal Hold menerapkan prinsip menolak tindakan jika pemeriksaan gagal. Retensi generik destruktif atau arsip Finance tidak boleh diaktifkan tanpa policy yang disetujui, durasi/dasar hukum eksplisit, assignment/provenance, pemeriksaan hold, dan pemulihan yang telah diuji.
- Trusted proxy, Host/Origin kanonis, daftar izin CORS, domain cookie, session secret, encryption key, dan kredensial penyedia wajib dikonfigurasi serta diuji pada setiap pemasangan klien.

### 18.4 Acceptance System Backup & Pemulihan CMS

- Anonymous dan ADMIN tidak dapat membaca riwayat, meminta backup, mengunduh, mengunggah, atau mengonfirmasi restore; Owner tanpa permission/step-up/CSRF yang tepat juga ditolak. `system.backup.*` tidak dapat diberikan melalui per-user grant kepada ADMIN.
- Backup create memerlukan reason, Idempotency-Key, fresh MFA, maintenance fence, dan no concurrent writer; duplicate key/payload idempoten dan payload berbeda conflict. Safety backup dan hasil verifikasi wajib tersedia sebelum restore dapat dijalankan.
- Recovery bundle hanya menerima satu format/version dan exact entry allowlist. Format v2 harus mempertahankan ACL/grant PostgreSQL (tanpa owner reassignment) agar role runtime yang sudah diprovisioning tetap memperoleh privilege yang benar; role names/permissions harus diverifikasi sebelum swap. Format v1 yang dibuat dengan `--no-acl` hanya boleh diverifikasi/diunduh sebagai arsip lama dan tidak kompatibel untuk CMS restore. Format v2 wajib mencatat application version dan latest applied migration/schema version; restore menolak schema mismatch sebelum maintenance/swap. Uji malformed archive, path traversal, absolute path, symlink/hardlink, special file, duplicate/extra/missing entry, oversized artifact, decompression bomb, checksum/HMAC/AES-GCM tampering, wrong key, wrong installation, incompatible schema/application version, truncated upload, and retry/collision.
- Upload/verify tidak boleh mengubah database/media aktif. Restore confirm wajib memuat backup ID exact, reason, fresh MFA, Idempotency-Key, dan hanya satu restore aktif. No direct pg_restore terhadap database aktif.
- Preflight menolak multi API replica, worker terpisah/tidak terkoordinasi, external media adapter, missing shared persistent backup/control root, missing PostgreSQL staging/swap privilege, unavailable `pg_dump`/`pg_restore`/`tar`, or inability to drain in-flight writes. Feature unavailable harus fail closed.
- Maintenance fence memblokir semua HTTP writes dan public session creation, menghentikan semua worker/external side effect, menunggu active mutation/batch/lease selesai, serta tetap bertahan melewati crash/restart. Status restore dapat dibaca hanya melalui Owner-scoped recovery channel.
- Restore database dan media ke staging terisolasi; validasi schema/migration, installation, DB ownership, media archive, checksum, and references before swap. Current DB/media and safety backup remain intact until staging validation succeeds.
- Uji kegagalan sebelum swap, di antara DB/media swap, setelah swap sebelum pool reconnect, selama worker reconnect, dan saat proses restart. Recovery journal harus menentukan safe resume/rollback; ambiguity leaves quarantine and never reopens public traffic.
- Uji Prisma dan seluruh worker DB pools disconnect/reconnect terhadap restored database; stale connections, active leases, duplicate external side effects, and worker resume races must fail safely.
- Session hasil restore dianggap tidak tepercaya. Recovery-only capability harus single-purpose, actor/restore-bound, short-lived, HttpOnly cookie or equivalent protected channel, non-readable by JS, no business-data access, and revoked after sign-off/expiry. Owner sign-off tidak boleh bypass verifikasi Owner/RBAC/MFA, Legal Hold/retention, AuditEvent/Outbox, media, or provider reconciliation.
- UI browser E2E mencakup backup request/progress/download, upload/progress/verification, warning snapshot age/data loss, exact backup-ID confirmation, step-up/reason, restore progress, quarantine checklist, failure/retry states, Owner sign-off, and Admin/anonymous denial. Semua status hanya ditampilkan setelah backend mengonfirmasi.
- Staging/VPS restore drill wajib membuktikan satu recovery bundle yang diunggah dari browser benar-benar memulihkan database dan media, mempertahankan rollback set, merekonsiliasi external providers/Legal Hold, dan hanya membuka traffic setelah sign-off. CI synthetic tidak menggantikan drill ini.

### 18.5 Ketergantungan dan urutan implementasi

Urutan dependency, jalur kritis, dan paralelisme aman hanya dicatat pada [ImplementationProgress.md](../implementation/ImplementationProgress.md). Batas modul dan dependency arsitektural tetap mengikuti [Arsitektur Sistem](../architecture/SystemArchitecture.md).

### 18.6 Daftar risiko dan kriteria penutupan

| Risiko | Exit criteria |
|---|---|
| Runtime/schema existing tidak terintegrasi ke consumer | Reuse runtime yang sudah ada; bukti API/UI/E2E harus menunjukkan consumer benar-benar terhubung. |
| Frontend repository terpisah dan scaffold belum tentu integrated | Public/Admin Integrasi API, protected session, responsive/accessibility, dan browser E2E pada exact frontend commit. |
| Booking/Payment/Midtrans belum menjadi workflow end-to-end | Checkout, capacity, Booking transaction, provider sandbox/webhook, reconciliation, participant allocation, and browser E2E lulus. |
| CSRF/authorization route coverage tidak merata | Inventory seluruh cookie mutation, guard coverage, valid/invalid token tests, permission-denial and resource-scope tests. |
| Owner bootstrap dan credential custody | One-time production procedure, verified approver, secure credential handoff, MFA, audit, recovery path. |
| Populated database belum diverifikasi | Client-specific preflight, migration/backfill disposition, catalog assertions, compatibility and rollback evidence. |
| Legal basis/duration belum lengkap untuk kategori retensi opsional yang kelak diaktifkan | Sebelum kategori tersebut diaktifkan, Legal/Owner menyetujui duration/unit, typed subject assignment, Legal Hold, dan restore/recovery test. Ini bukan gate peluncuran umum NUN V1 dan tidak mengaktifkan generic Booking/Participant/Finance retention worker. |
| Media local runtime belum membuktikan staging/VPS production | Persistent volume, ClamAV, reverse proxy/no-store, storage preflight, backup/recovery, staging E2E. |
| Refund/Finance evidence dan archive boundaries | Complete payout/refund workflow, source reconciliation, private MediaAsset permission, no unsafe deletion, exact evidence. |
| CI/test result tidak mewakili seluruh environment | Exact SHA/run evidence plus separate browser, populated DB/storage, provider, staging and production verification. |
| Observability/recovery belum dibuktikan | Monitoring/alerting, on-call/incident ownership, off-site backup, key recovery, successful restore drill. |
| Over-engineering retention/archive/worker | Tidak menambah generic retention/worker pengarsipan Finance, role, service, atau infrastructure tanpa kebutuhan, policy, least-privilege, dan persetujuan. |
| API/frontend/domain contract drift | One canonical route/DTO/permission owner, generated/validated OpenAPI, contract tests, cross-reference audit. |
| Public checkout privacy/abuse | Server-side validation, encryption, rate limit, log redaction, idempotency, abuse tests, browser E2E. |


### 18.7 Batas cakupan pengujian V1

Pengujian hanya mencakup fitur dan non-goals yang disetujui dalam [Persyaratan Produk](../product/ProductRequirements.md) dan [Aturan Bisnis](../business/BusinessRules.md). Fitur yang secara eksplisit dikecualikan dari V1 bukan release gate dan tidak boleh dimasukkan sebagai pekerjaan tersembunyi.

## 19. Kriteria Penerimaan Frontend

Bagian ini adalah pemilik acceptance frontend. [Spesifikasi Frontend](../frontend/FrontendSpecification.md) menetapkan pengalaman UI, consumer behavior, dan integrasi; dokumen ini menetapkan acceptance/skenario pengujian. Browser E2E execution evidence, exact SHA, environment, dan tanggal verifikasi dicatat pada `ImplementationProgress.md`.

### 19.1 Checkout Publik

- Jalur Open Trip dan Private Trip menggunakan typed context target yang tepat.
- Jumlah peserta tepat dan binding slot stabil setelah pengurutan ulang.
- Seluruh field wajib serta umpan balik usia/kelayakan benar.
- NIK ditangani sebagai string dan angka nol di depan tetap terjaga.
- Label UI dipetakan ke kode gender kanonis.
- Checkout tidak menyediakan unggahan foto/scan KTP; NIK diketik sebagai string 16 digit.
- Checkout hanya bergantung pada kelengkapan/validitas field peserta dan validasi server; tidak ada evidence identitas atau status scanner sebagai prasyarat checkout.
- Booker attestation merupakan satu pernyataan untuk seluruh rombongan.
- Pengiriman idempoten tidak membuat Booking duplikat saat retry.
- Pembayaran tetap first-party; transaksi/provider event yang belum diakui tidak pernah ditampilkan sebagai lunas/confirmed.
- Total dan status kewajiban/pembayaran provider ditampilkan pada tingkat Booking. Ledger alokasi internal per peserta dipakai Admin/Finance untuk menghitung share, refund, dan forfeiture; tidak ada PaymentObligation atau transaksi provider individual per peserta.
- DP tepat 50% yang terverifikasi dapat menghasilkan Booking `CONFIRMED` dengan PaymentObligation `PARTIALLY_PAID`; UI tidak boleh menganggap kombinasi ini inkonsisten.
- Data sensitif tidak muncul pada browser storage, analytics, logs, atau session replay.

### CMS Direktori Tim dan Pemandu
- `/team` menggabungkan published Page `TEAM_DIRECTORY` dan `GET /public/team-members` sebagai sumber terpisah; heading/intro/teamSummary berasal dari PageRevision, profile cards dari TeamMemberProfile ACTIVE/PUBLISHED. Gunakan pagination envelope dari server; kategori tanpa profil aktif tidak perlu ditampilkan.
- `teamSummary` bersifat editorial/manual dan tidak dihitung dari Booking/Departure/Review atau berubah otomatis saat profil diedit.
- Page belum published menghasilkan 404; perubahan profil tidak memutasi PageRevision; cache page/list/detail mengikuti revision/version masing-masing.
- `/team/:slug` menampilkan hanya termasuk daftar izin published detail. Field null disembunyikan; tripCount 0 sah; ratingValue/reviewCount harus sama-sama null atau rating 0–5 dan reviewCount minimal 1; pengalaman/tahun mulai divalidasi server; tidak ada agregasi otomatis.
- CTA berlabel “Konsultasi Private Trip” memakai `cta` server-computed dari published profile dan published SiteConfigurationRevision; pesan menyebut nama profil saja, tidak menyertakan role label, dan tidak membuat Booking/Offer/capacity/payment/assignment. Jika `cta` null, sembunyikan tanpa fallback.
- PublicMediaRef hanya memakai delivery reference dari MediaDeliveryService; UI tidak boleh membaca kunci penyimpanan, object version, provider ID, archive locator, atau URL bucket. Foto harus CLEAN/PUBLIC/CMS_CONTENT dan terikat revision published dari profil ACTIVE.
- Admin pratinjau memerlukan `cms.team_member.preview`, exact revision scope, binary preview terotorisasi, dan `Cache-Control: no-store`; draft tidak masuk public cache/CDN atau menghasilkan URL media publik.
- Publish/unpublish/archive/reorder dan perubahan kontak resmi menginvalidasi cache terkait secara idempoten; unpublish/archive harus menghasilkan 404 setelah invalidasi, bukan menyajikan cache lama.
- Profil tidak mengungkap data pribadi, tidak membuat akun/role Identity, dan tidak menjadi CrewProfile/DepartureCrewRosterEntry.

### Isolasi Tujuan Media
- Pustaka media CMS dan Catalog terisolasi.
- Purpose/visibility/scan status tidak pernah dianggap otoritatif dari client.
- State unggahan dan scan dibedakan serta ditampilkan secara akurat.
- Asset yang belum bersih, ditolak, dikarantina, privat, stale, atau salah purpose tidak dapat di-attach/publish/delivery.
- Lampiran keuangan tetap terbatas dan terpisah dari CMS/Catalog.
- Restricted Evidence tidak pernah muncul pada UI MediaAsset.
- Permission metadata dan binary read dibedakan.
- Perilaku expiry, retry, penghapusan, dan invalidasi cache mengikuti response server.

### 19.2 Identitas Admin, Direktori Staf, dan RBAC

| Skenario | Hasil wajib |
|---|---|
| Login dengan MFA aktif | Dashboard tidak terbuka sebelum challenge berhasil |
| Password reset request untuk email ada/tidak ada | Pesan UI generik identik; tidak ada penelusuran akun |
| Password reset berhasil | Session dicabut; MFA tetap aktif; login ulang diwajibkan |
| Invitation create/resend/revoke | Aksi permission-gated, step-up, reason, dan idempotency; token tidak terekspos |
| Invitation acceptance | Token invalid/expired/replayed ditolak; tidak ada password via email |
| Suspend/disable/revoke sessions | UI mengonfirmasi dampak; refresh state; tidak menganggap session lama valid |
| Reactivate | Hanya SUSPENDED yang dapat diaktifkan; session lama tidak dipulihkan |
| RBAC grant/revoke | Hanya role delegable; tidak ada editor catalog; perubahan berasal dari server |
| Last Owner / MFA recovery | Tidak ada UI bypass atau endpoint yang tidak disetujui |
| 401/403/409/422/429 | Error aman, dapat ditindaklanjuti, tanpa secret/PII mentah |
| Staff directory read | Filter/pagination allowlist; lifecycle status tampil; credential dan PII tidak perlu tidak pernah dirender |

Penerimaan UI Identity melengkapi, bukan menggantikan, pengujian backend untuk autentikasi, MFA, session, invitation, recovery, RBAC, dan audit. Browser E2E wajib mencakup login/MFA, invitation, password recovery/change, staff lifecycle, RBAC, CSRF, session revocation, dan recovery.

### 19.3 CrewProfile dan Roster Kru Departure

- Daftar CrewProfile dan roster menampilkan hanya field yang diizinkan dan tidak membocorkan kontak privat.
- Admin dapat membuat/mengubah/menonaktifkan CrewProfile sesuai permission dan versioning.
- Admin dapat membaca/menambah/mengubah/menghapus roster untuk Departure yang tepat.
- Label peran bebas, notes opsional, dan optimistic concurrency ditangani dengan benar.
- Duplicate, inactive CrewProfile, stale version, idempotency conflict, not-found scope, dan authorization errors memiliki state UI yang jelas.
- Tidak ada attendance/check-in, konfirmasi kru, overlap automation, CrewAssignment, atau handoff TripExecution.
- Route-level CSRF positive/negative tests untuk seluruh CrewProfile/CrewRoster mutations lulus sebelum UI/runtime diaktifkan.

### 19.4 Sitemap, URL, SEO, dan Navigasi

- Semua URL publik memiliki definisi halaman dan sumber data.
- Halaman detail menggunakan slug stabil, termasuk detail profil Tim/Pemandu.
- Direktori Tim/Pemandu hanya menyajikan profil ACTIVE + PUBLISHED; halaman detail tidak membocorkan draft atau data pribadi.
- CTA profil hanya merender URL `cta` hasil komputasi server dari published profile dan published SiteConfiguration; jika kontak resmi tidak tersedia, CTA disembunyikan. CTA tidak membuat Booking atau penugasan kru.
- Preview Admin profil menggunakan permission `cms.team_member.preview`, pemeriksaan scope revision, dan `Cache-Control: no-store`; tidak ada preview publik/shareable.
- Filter dan paginasi memiliki kontrak query terdokumentasi.
- Status publikasi dihormati API.
- Portal internal dan Finance berada pada satu aplikasi admin dengan kontrol izin.
- Tidak ada data privat yang bocor melalui URL atau API publik.
- Semua tindakan memiliki hasil API yang didefinisikan.
- Product Workspace mengizinkan Owner/Admin mengedit konten Catalog/Pricing terstruktur tanpa mengubah desain website; paket aktif/nonaktif dan panel detail berperilaku sesuai server, daftar inclusions/exclusions dapat dikelola tanpa tabel lebar atau drag-only interaction, dan preview menampilkan revision yang dipilih tanpa mempublikasikan draft.
- Sitemap dan kontrak API diperbarui bersama saat rute/fitur berubah.

## Kriteria Penerimaan Konsistensi Revision TravelProduct

- Setiap mutasi product-scoped yang memengaruhi halaman/penawaran TravelProduct membuat tepat satu revision DRAFT baru untuk produk pemiliknya dalam transaksi yang sama; uji berlaku untuk itinerary, PricePackage/tier, inclusion/exclusion, MeetingPoint fee/mapping, ProductAddOn/eligibility, destination/category, facilities/requirements/safety, dan asosiasi media.
- **Product media preview safety:** preview hanya menerima current DRAFT revision; media hanya dapat di-stream bila merupakan safe `PUBLIC_DISPLAY` variant yang CLEAN, purpose CATALOG_CONTENT, terasosiasi pada revision tersebut, tidak diblokir/dihapus, dan versi/checksum cocok. Stream private/no-store; revision lama, asset tidak terasosiasi, atau varian tidak aman ditolak.
- **Product media mutation concurrency:** PUT replacement wajib menyertakan `expectedRevisionId`; stale pointer harus gagal sebelum operasi DELETE/INSERT asosiasi. GET asosiasi membutuhkan product.read + media.read; upload dan manage tetap permission terpisah.
- Perubahan master MeetingPoint atau AddOn yang dipakai lebih dari satu produk membuat revision baru bagi seluruh produk terdampak dalam satu transaksi; uji bahwa kegagalan validasi, konflik, atau audit pada salah satu produk me-rollback perubahan master dan seluruh revision.
- Uji concurrency dua mutasi pada produk yang sama, penguncian multi-produk dengan urutan stabil, idempotency replay, dan expected-version conflict; tidak boleh ada revision hilang/duplikat atau pointer draft yang tertinggal.
- Setelah perubahan sumber, Review revision sebelumnya tidak memenuhi publish gate; Preview dan Review harus dilakukan kembali pada revision terbaru.
- Published revision dan Booking snapshot historis tidak berubah akibat perubahan sumber berikutnya; public API hanya berubah setelah revision baru berhasil dipublikasikan.
- Perubahan status scan, visibility, delivery-revocation latch, atau ketersediaan Departure tidak membuat revision konten otomatis, tetapi tetap ditegakkan sebagai gate delivery/publish/checkout yang relevan.


### Departure MeetingPoint mapping
- Full replacement hanya menerima package, MeetingPoint, dan itinerary yang berada pada product/Departure yang sama; package/MeetingPoint tuple duplikat ditolak sebelum mutasi.
- Package harus aktif; MeetingPoint harus aktif dan memiliki PackageMeetingPointPrice row untuk package tersebut. Harga/currency berasal dari PricePackage/Pricing, bukan payload mapping.
- ItineraryVariant boleh NULL selama konfigurasi; bila diisi harus aktif serta cocok dengan product dan package. Variant yang masih direferensikan mapping tidak dapat dinonaktifkan.
- Mapping yang disimpan selalu menulis legacy `price_adjustment = 0`; nilai legacy historis tidak dibaca atau dijumlahkan.
- Departure dengan package terikat hanya menerima mapping untuk package tersebut; Departure tanpa package dapat memetakan beberapa package dari product yang sama.
- Optimistic concurrency, idempotency replay/conflict, transaction rollback, audit atomicity, route permission, CSRF, dan Cache-Control no-store diuji.
- Booking gate (kelengkapan itinerary) dan public availability/atomic capacity tetap merupakan acceptance terpisah.


## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.


Acceptance tests must prove different permission sets for two Admin accounts, Owner-only grant/revoke, audit provenance and append-only rejection of UPDATE/DELETE, Finance read/export-only access, Trip ON/OFF without loss of publication history, and first-go-live public content completeness.

## Acceptance tambahan Owner — RBAC, Audit, Finance, CMS lifecycle dan Trip availability (2026-12-22)

1. Admin A dan Admin B dengan grant berbeda menghasilkan effective permissions berbeda; Admin tanpa grant ditolak (default-deny). Owner dapat grant/revoke; non-Owner tidak dapat mengubah grant; setiap perubahan tercatat.
2. AuditEvent menolak UPDATE dan DELETE langsung pada PostgreSQL, termasuk percobaan oleh Owner-level application principal. Tidak ada route/UI edit/delete. Audit read tanpa permission ditolak; dengan permission dapat filter dan melihat timestamp, actor, action, target, outcome, reason, dan correlation context.
3. Semua tindakan penting Owner/Admin menghasilkan audit atomik; kegagalan audit me-roll back mutasi yang diwajibkan diaudit. Metadata tidak mengandung secret/PII yang tidak diperlukan.
4. Finance report tanpa permission ditolak; view dan export dapat dilakukan; create/update/delete report dan perubahan angka dari report surface tidak tersedia. Koreksi sumber hanya lewat adjustment/reversal sah dan diaudit. Export mencatat actor, waktu, scope, format, outcome.
5. Trip baru tersimpan sebagai Draft; Save tidak membuatnya publik. Preview/review hanya menampilkan revision terpilih; perubahan setelah review membatalkan review lama; Publish memerlukan review revision terbaru.
6. Trip yang sudah Published dapat OFF tanpa menghapus published revision. OFF menghilangkan Trip dari katalog, filter, search, rekomendasi, sitemap, detail URL langsung, dan checkout; tidak ada badge ON/OFF di website publik.
7. Trip OFF tetap dapat diedit, preview/review, dan publish revision baru oleh akun berizin. Publish ketika OFF tidak membuatnya publik. ON hanya menampilkan latest published revision; draft belum dipublish tetap privat.
8. Partial update mempertahankan semua field/relasi yang tidak berubah; regression test membuktikan deskripsi/itinerary/media yang tidak disentuh tidak hilang.
9. Existing Booking/payment tidak berubah akibat OFF/ON. OFF tidak otomatis membatalkan Booking atau Departure.
10. Workspace Trip Availability menampilkan status/alasan/aktor/waktu, menyediakan direct edit, dan notifikasi ringan tanpa spam atau auto-ON.
11. Go-live ditolak jika starter page/konten yang disepakati belum lengkap, placeholder belum diselesaikan, atau public browser smoke test gagal. Provisioning retry tidak menimpa perubahan CMS.

### Acceptance tambahan — Trip availability dan revision merge

- **New Trip lifecycle:** Create selalu menghasilkan DRAFT; Save Draft tidak memublikasikan; Preview tidak membuat Review; Review harus menunjuk exact current revision; Publish hanya exact revision yang sudah direview; Save Draft dan Publish adalah tindakan eksplisit.
- **Partial revision merge:** perubahan hanya pada content.description/SEO title mempertahankan title, shortDescription, highlights, SEO description, canonicalPath, dan seluruh field/array lain yang tidak dikirim. Array yang dikirim mengganti array secara utuh. Perubahan setelah Review membuat bukti Review lama tidak berlaku untuk revision baru.
- **OFF public suppression:** OFF menghilangkan Trip dari public catalog, count/pagination, filter/search, rekomendasi, direct slug detail (not-found), public Departure, checkout context, dan setiap jalur Booking baru.
- **OFF retention:** OFF tidak mengubah status publikasi, published_revision_id/content snapshot, draft revision, media, Departure, Booking lama, Payment, atau Refund. AuditEvent mencatat actor, reason, from/to, target, timestamp.
- **ON restoration:** ON mengembalikan hanya published revision terakhir; draft yang belum dipublish tidak tampil. Tidak ada auto-publish/auto-ON.
- **No public CMS badge:** tidak ada teks/badge ON/OFF, status CMS, alasan internal, atau histori internal pada website peserta.
- **Permission and step-up:** Admin tanpa catalog.product.availability.manage ditolak; Admin dengan grant dapat mengubah status; reason wajib; CSRF, step-up 300 detik, Idempotency-Key, dan AuditEvent atomik diuji.


### Destination public projection acceptance

- Destination INACTIVE tidak muncul pada list/detail publik.
- Destination ACTIVE tanpa produk publik (tidak ada produk, hanya DRAFT/unpublished, atau hanya OFF) tidak muncul.
- Destination tanpa cover, cover non-CATALOG_CONTENT, non-PUBLIC, scan non-CLEAN, public-delivery-blocked, deletion-reserved/started/deleted, atau variant tidak cocok tidak muncul dan media object tidak dapat di-resolve.
- Hanya produk PUBLISHED dengan published revision valid dan availability ON muncul pada detail Destination.
- Penggantian/penghapusan cover menggunakan expectedUpdatedAt; stale update ditolak, audit tercatat, MediaAsset/storage object tidak dihapus.
- Public list/detail tervalidasi, pagination/filter tervalidasi, 404 untuk slug yang tidak memenuhi syarat, dan error delivery non-404 tidak disamarkan sebagai data kosong.

- Media cleanup: asset yang masih direferensikan DestinationMedia tidak boleh dianggap orphan atau dihapus; unit test memverifikasi SQL dependency check mencakup destination_media.
- Perubahan Destination dan relasi produk pada draft TravelProduct tidak boleh mengubah Destination publik sampai revision produk dipublikasikan; public projection dan media resolver harus menggunakan published snapshot, bukan ProductDestination mutable.
- Migration DestinationMedia memberi SELECT hanya kepada media_cleanup_worker, media_delivery_manager, dan media_public_delivery; verifikasi worker restricted-role harus memastikan cleanup tidak menghapus cover aktif dan delivery/approval dapat membaca asosiasi.
- Restore staging integration test wajib memakai PostgreSQL non-superuser restore role dengan CREATEDB + pg_signal_backend + target DB ownership; buktikan staging create/pg_restore/schema validation/database rename, media stage/swap, and exact rollback after injected failure. Jangan memakai superuser hanya agar test lolos.
- Crash recovery test wajib menguji setiap journal phase (PREPARED, DATABASE_OLD_RENAMED, DATABASE_NEW_RENAMED, MEDIA_OLD_RENAMED, MEDIA_NEW_RENAMED, SWAP_COMPLETE, RELEASED) dan memastikan no app/worker traffic sebelum recovery/sign-off selesai.
- CMS test wajib mencakup multipart upload limit, malformed archive, preflight unavailable, idempotency replay/conflict, fresh MFA/CSRF, exact confirmation phrase, recovery cookie flags/scope/expiry, same-origin recovery endpoints, checklist incomplete, restored Owner/MFA missing, rollback, and successful release.
- Interrupted restore before maintenance marker/journal must be recovered as a safe pre-swap failure, audited, and retryable only after a new Owner confirmation with fresh MFA/reason/idempotency key; a prior terminal journal from another restore must not be mistaken for the current job, while a non-terminal journal without its marker must fail startup closed.
- Interrupted backup maintenance test wajib membuktikan Owner-only + fresh MFA recovery, artifact verification, audit-before-release, and no traffic/worker resume when audit or verification fails.


### Owner system permission guard
- Owner dengan MFA aktif dapat menjalankan permission yang tidak diberikan sebagai user grant karena Owner adalah system authority; Owner tanpa MFA tidak mendapat bypass. Admin non-Owner tetap memerlukan permission eksplisit per user.
- Unit tests harus mencakup Owner MFA aktif, Owner tanpa MFA, dan Admin non-Owner dengan/tanpa grant.


## Acceptance nominal IDR bulat (keputusan Owner 2026-12-27)

| Area | Acceptance wajib |
|---|---|
| API nominal | Seluruh DTO harga paket/tier, Add-on, Meeting Point, Expense, FinanceAdjustment, Reconciliation, Payment, Refund, dan payout menolak input dengan digit pecahan; nominal positif/negatif mengikuti semantik domain dan tetap Rupiah bulat. |
| Database | Migration preflight memindai seluruh kolom uang numeric(14,2), gagal sebelum memasang constraint bila satu nilai fractional Rupiah ditemukan, dan memasang CHECK nilai = trunc(nilai) untuk seluruh kolom tersebut. Tidak ada auto-conversion historical amount. |
| DP 50% | Nominal DP dibulatkan half-up ke Rupiah bulat. Uji total Rp1 → DP Rp1; Rp2 → DP Rp1; Rp3 → DP Rp2. Balance selalu total - DP dan DP + balance harus sama persis dengan total. |
| Refund | Paid-share harus integer Rupiah; persentase policy dihitung dengan integer/NUMERIC presisi dan hasil eligible amount dibulatkan half-up ke Rupiah bulat. Uji 1 × 50% = 1; 2 × 50% = 1; 3 × 50% = 2. Admin tidak dapat mengubah nominal hasil policy. |
| UI | Semua nominal ditampilkan dalam IDR tanpa digit pecahan; tidak ada pemilih mata uang atau input nominal desimal. Input memakai numeric keyboard dan menolak titik/koma. |
| Finance | Expense, adjustment, reconciliation, overview, report, dan export memakai satu scope IDR; tidak ada grouping atau filter multi-currency. |
| Provider | Amount dan currency Midtrans tetap dibandingkan exact dengan fakta lokal; currency internal harus IDR. Provider callback tidak dapat mengubah currency atau nominal. |
