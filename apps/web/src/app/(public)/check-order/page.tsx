export default function CheckOrderPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-5 py-24 text-center sm:px-8">
      <p className="text-xs font-semibold text-forest">NUN ADVENTURE</p>
      <h1 className="mt-3 font-editorial text-3xl text-ink">Akses Booking bersifat pribadi.</h1>
      <p className="mt-4 text-sm leading-6 text-ink-secondary">
        Status pembayaran hanya dapat dibuka pada browser yang digunakan saat checkout dan memiliki
        cookie akses Booking. Tidak tersedia pencarian publik berdasarkan nomor referensi.
      </p>
      <a
        href="/packages"
        className="mt-7 inline-flex min-h-11 items-center border border-slate-300 px-5 text-sm font-semibold text-ink"
      >
        Kembali ke katalog
      </a>
    </main>
  );
}
