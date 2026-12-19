import Link from 'next/link';
import { ArrowRight, CalendarDays, Compass } from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { buttonStyles } from '@/components/ui/button';
import { PackagePathways } from '@/features/packages/package-pathways';
import { PackageCatalog } from '@/features/packages/package-catalog';
import { visualAssets } from '@/lib/visual-assets';

export default function PackagesPage() {
  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-20">
        <EditorialPhoto
          {...visualAssets.travelJournal}
          frameClassName="aspect-[5/4] rounded-panel"
          imageClassName="object-[center_55%]"
          sizes="(min-width: 1024px) 50vw, 100vw"
        />

        <div className="max-w-xl lg:justify-self-end">
          <p className="text-sm font-medium text-forest">Paket perjalanan</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.06] tracking-tight text-ink sm:text-6xl">
            Setiap petualangan layak direncanakan dengan baik.
          </h1>
          <p className="mt-6 text-base leading-7 text-ink-secondary">
            Kenali Open Trip Camping, Open Trip One Day Trip, atau Private Trip. Kategori ini
            menjelaskan bentuk perjalanan. Hubungi tim kami untuk membahas destinasi, jadwal, dan
            kebutuhan rombongan.
          </p>
          <a
            href="#packages"
            className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-ink transition-colors duration-fast ease-travel hover:text-forest"
          >
            Jelajahi pilihan perjalanan
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </section>

      <PackagePathways layout="rows" />

      <PackageCatalog />

      <section id="packages" className="bg-brand-700 text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div>
            <div className="flex size-11 items-center justify-center rounded-full border border-white/25 text-accent">
              <CalendarDays size={19} strokeWidth={1.6} aria-hidden="true" />
            </div>
            <p className="mt-5 text-sm font-medium text-accent">Status katalog</p>
            <h2 className="mt-2 max-w-lg font-editorial text-3xl font-normal leading-tight sm:text-4xl">
              Perjalanan yang direncanakan untuk kebutuhanmu.
            </h2>
          </div>
          <div className="max-w-2xl lg:pt-2">
            <p className="text-base leading-7 text-white/75">
              Setiap perjalanan memiliki kebutuhan berbeda. Tim kami akan membantu membahas rute,
              titik keberangkatan, perlengkapan, jadwal, dan rincian biaya sebelum rencana
              disepakati.
            </p>
            <Link
              href="/destinations"
              className={buttonStyles({
                variant: 'secondary',
                className: 'mt-6 border-transparent',
              })}
            >
              Kenali pengalaman perjalanan
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-3 text-sm text-ink-secondary">
          <Compass size={18} className="text-accent" aria-hidden="true" />
          <p>
            Pilihan layanan dan penawaran disesuaikan dengan destinasi, tanggal, serta kebutuhan
            perjalanan.
          </p>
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
