import Link from 'next/link';
import { ArrowRight, Compass } from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { DestinationCatalog } from '@/features/destinations/destination-catalog';
import { visualAssets } from '@/lib/visual-assets';

export default function DestinationsPage() {
  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-20">
        <div className="max-w-xl">
          <p className="text-sm font-medium text-forest">Jelajahi destinasi</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.06] tracking-tight text-ink sm:text-6xl">
            Kenali tempatnya sebelum merencanakan perjalanan.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-ink-secondary">
            Kenali karakter perjalanan sebelum memilih. Detail destinasi resmi akan mengikuti
            informasi yang dikonfirmasi oleh tim NUN ADVENTURE.
          </p>
          <a
            href="#catalogue"
            className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-ink transition-colors duration-fast ease-travel hover:text-forest"
          >
            Jelajahi pilihan perjalanan
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>

        <EditorialPhoto
          {...visualAssets.destinationLandscape}
          frameClassName="aspect-[4/3] rounded-panel"
          sizes="(min-width: 1024px) 54vw, 100vw"
        />
      </section>

      <DestinationCatalog />

      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-3 text-sm text-ink-secondary">
          <Compass size={18} className="text-accent-ink" aria-hidden="true" />
          <p>Informasi katalog akan diperbarui saat detail perjalanan tersedia.</p>
        </div>
        <Link
          href="/"
          className="text-sm font-semibold text-ink transition-colors duration-fast ease-travel hover:text-forest"
        >
          Kembali ke beranda
        </Link>
      </section>
    </main>
  );
}
