import Link from 'next/link';
import { ArrowLeft, ArrowRight, TentTree } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { EditorialPhoto } from '@/components/editorial-photo';
import { PackageCategoryCatalog } from '@/features/packages/package-category-catalog';
import { visualAssets } from '@/lib/visual-assets';

const productInformation = [
  'Durasi, itinerary, dan alur perjalanan',
  'Area bermalam dan kondisi destinasi',
  'Perlengkapan, konsumsi, serta logistik',
  'Fasilitas, persyaratan peserta, dan keselamatan',
];

export default function OpenTripCampingPage() {
  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:py-24">
        <div>
          <Link
            href="/packages"
            className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary transition-colors duration-fast ease-travel hover:text-forest"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Semua paket trip
          </Link>
          <p className="mt-10 text-sm font-medium text-forest">Open Trip / Camping</p>
          <h1 className="mt-4 max-w-xl font-editorial text-5xl font-normal leading-[1.04] tracking-tight text-ink sm:text-6xl">
            Berangkat bersama, menikmati alam dengan waktu yang lebih lapang.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-ink-secondary">
            Open Trip Camping mempertemukan peserta dalam jadwal keberangkatan yang ditetapkan
            operator. Rencana bermalam, karakter jalur, logistik, dan persiapan dijelaskan secara
            spesifik untuk setiap perjalanan.
          </p>
        </div>

        <div>
          <EditorialPhoto
            {...visualAssets.campsiteNight}
            frameClassName="aspect-[4/3]"
            imageClassName="object-[center_58%]"
            sizes="(min-width: 1024px) 52vw, 100vw"
          />
          <div className="mt-8 border-l border-accent pl-6 sm:pl-8">
            <TentTree size={25} strokeWidth={1.5} className="text-forest" aria-hidden="true" />
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-accent-ink">
              Informasi produk
            </p>
            <h2 className="mt-2 font-editorial text-2xl font-normal leading-snug text-ink sm:text-3xl">
              Rencana bermalam mengikuti karakter dan aturan destinasi.
            </h2>
            <ul className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
              {productInformation.map((item, index) => (
                <li key={item} className="flex gap-4 py-3 text-sm leading-6 text-ink-secondary">
                  <span className="font-editorial text-accent-ink">0{index + 1}</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-surface-muted px-5 py-14 sm:px-8 sm:py-16">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Keberangkatan Open Trip Camping</p>
            <h2 className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Rencanakan keberangkatan bersama.
            </h2>
          </div>
          <div className="max-w-2xl lg:pt-1">
            <p className="text-base leading-7 text-ink-secondary">
              Untuk membahas destinasi, tanggal, titik keberangkatan, fasilitas, dan biaya,
              sampaikan rencana perjalanan kepada tim NUN ADVENTURE. Setiap keberangkatan memiliki
              rincian layanan dan kebutuhan persiapan tersendiri.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
              <Link
                href="/packages/open-trip/one-day-trip"
                className={buttonStyles({ variant: 'secondary' })}
              >
                Jelajahi One Day Trip
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link
                href="/packages"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline decoration-border underline-offset-4 transition-colors duration-fast ease-travel hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Semua kategori perjalanan
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PackageCategoryCatalog tripType="OPEN" experience="CAMPING" />
    </main>
  );
}
