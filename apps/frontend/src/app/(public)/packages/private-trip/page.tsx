import Link from 'next/link';
import { ArrowLeft, ArrowRight, Compass } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { EditorialPhoto } from '@/components/editorial-photo';
import { PrivateTripCatalog } from '@/features/packages/private-trip-catalog';
import { visualAssets } from '@/lib/visual-assets';

export default function PrivateTripPage() {
  return (
    <main id="main-content">
      <section className="mx-auto max-w-7xl px-5 pb-14 pt-12 sm:px-8 sm:pb-20 sm:pt-16">
        <Link
          href="/packages"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary transition-colors duration-fast ease-travel hover:text-forest"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Semua paket trip
        </Link>
        <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Private Trip</p>
            <h1 className="mt-4 max-w-3xl font-editorial text-5xl font-normal leading-[1.04] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Perjalanan eksklusif untuk satu rombongan.
            </h1>
          </div>
          <div>
            <EditorialPhoto
              {...visualAssets.roadTrip}
              frameClassName="aspect-[16/10]"
              sizes="(min-width: 1024px) 40vw, 100vw"
            />
            <p className="mt-5 max-w-xl text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
              Pilih produk Private Trip yang sudah dikonfigurasi NUN, lalu tentukan paket,
              Departure, jumlah peserta, dan Meeting Point melalui alur booking standar.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
          <article className="max-w-5xl">
            <Compass size={22} strokeWidth={1.6} className="text-forest" aria-hidden="true" />
            <p className="mt-5 text-sm font-medium text-forest">Produk Private Trip</p>
            <h2 className="mt-3 max-w-2xl font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Jelajahi perjalanan yang tersedia di katalog.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
              Setiap produk menampilkan detail, harga, paket, dan jadwal yang telah disiapkan.
              Kebutuhan destinasi di luar katalog dibahas langsung dengan Admin melalui kanal resmi
              NUN, di luar sistem booking.
            </p>
            <PrivateTripCatalog />
          </article>
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <p className="text-sm text-ink-secondary">
            Semua produk Private Trip yang tersedia dapat dipesan melalui checkout standar.
          </p>
        </div>
        <Link href="/packages" className={buttonStyles({ variant: 'secondary' })}>
          Jelajahi kategori trip
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
