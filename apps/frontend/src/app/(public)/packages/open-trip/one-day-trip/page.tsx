import Link from 'next/link';
import { ArrowLeft, ArrowRight, Clock3, Footprints, ShieldCheck, Sunrise } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { EditorialPhoto } from '@/components/editorial-photo';
import { PackageCategoryCatalog } from '@/features/packages/package-category-catalog';
import { visualAssets } from '@/lib/visual-assets';

const tripConsiderations = [
  'Durasi perjalanan naik, turun, dan keseluruhan kegiatan',
  'Waktu keberangkatan, batas waktu, serta estimasi kembali',
  'Elevasi, profil jalur, dan tingkat kesulitan',
  'Kesiapan fisik dan perlengkapan yang diperlukan',
  'Kebutuhan air, konsumsi, serta kapasitas pendamping',
  'Panduan keselamatan dan langkah menghadapi keadaan darurat',
];

export default function OpenTripOneDayTripPage() {
  return (
    <main id="main-content">
      <section className="bg-brand-700 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-20">
          <div>
            <Link
              href="/packages"
              className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-white/75 transition-colors duration-fast ease-travel hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Semua paket perjalanan
            </Link>
            <p className="mt-9 text-sm font-medium text-accent">Open Trip / One Day Trip</p>
            <h1 className="mt-4 max-w-2xl font-editorial text-5xl font-normal leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">
              Satu hari di jalur. Persiapan tetap utama.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">
              Pendakian tanpa bermalam memberi pengalaman yang berbeda pada setiap jalur. Durasi,
              tingkat kesulitan, dan kesiapan yang diperlukan harus dinilai untuk tiap destinasi;
              One Day Trip adalah perjalanan satu hari tanpa menginap, tetapi tidak selalu berarti
              mudah.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#persiapan" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
                Pahami persiapannya
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <a
                href="#keberangkatan"
                className="inline-flex min-h-12 items-center px-4 text-sm font-semibold text-white underline decoration-white/40 underline-offset-4 transition-colors duration-fast ease-travel hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Status keberangkatan
              </a>
            </div>
          </div>

          <EditorialPhoto
            {...visualAssets.dayHike}
            frameClassName="aspect-[4/3]"
            imageClassName="object-[center_58%]"
            captionOnDark
            captionClassName="text-white/80"
            sizes="(min-width: 1024px) 43vw, 100vw"
            priority
          />
        </div>
      </section>

      <section
        id="persiapan"
        aria-labelledby="preparation-heading"
        className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20"
      >
        <div>
          <p className="text-sm font-medium text-forest">Sebelum memilih jalur</p>
          <h2
            id="preparation-heading"
            className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl"
          >
            Informasi yang membantu perjalanan terasa lebih terencana.
          </h2>
          <p className="mt-4 text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
            Setiap halaman produk perlu menjelaskan detail yang sudah ditinjau untuk destinasi dan
            keberangkatan tersebut. Informasi ini tidak digeneralisasi ke semua gunung atau jalur.
          </p>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-4 border-y border-slate-200 py-5">
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <Sunrise size={18} className="text-accent-ink" aria-hidden="true" />
              Tanpa bermalam
            </div>
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <Footprints size={18} className="text-forest" aria-hidden="true" />
              Kelayakan mengikuti jalur
            </div>
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <ShieldCheck size={18} className="text-forest" aria-hidden="true" />
              Keselamatan sebagai prioritas
            </div>
          </div>
        </div>

        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {tripConsiderations.map((item, index) => (
            <li key={item} className="grid gap-2 py-4 sm:grid-cols-[48px_1fr_auto] sm:items-start">
              <span className="font-editorial text-lg text-accent-ink">0{index + 1}</span>
              <p className="text-sm leading-6 text-ink-secondary">{item}</p>
              <span className="text-xs leading-5 text-ink-muted sm:text-right">
                Dijelaskan per produk
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="keberangkatan"
        aria-labelledby="departure-heading"
        className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-16"
      >
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div>
            <div className="flex items-center gap-3 text-forest">
              <Clock3 size={19} aria-hidden="true" />
              <p className="text-sm font-medium">Keberangkatan One Day Trip</p>
            </div>
            <h2
              id="departure-heading"
              className="mt-4 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl"
            >
              Rencanakan One Day Trip.
            </h2>
          </div>
          <div className="max-w-2xl">
            <p className="text-base leading-7 text-ink-secondary">
              Untuk membahas destinasi One Day Trip, sampaikan tanggal dan jumlah peserta kepada tim
              NUN ADVENTURE. Durasi, kondisi jalur, kebutuhan fisik, perlengkapan, dan rencana
              keselamatan perlu ditinjau untuk setiap perjalanan.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/packages/open-trip/camping"
                className={buttonStyles({ variant: 'secondary' })}
              >
                Jelajahi Open Trip Camping
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link
                href="/packages/private-trip"
                className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-ink underline decoration-border underline-offset-4 transition-colors duration-fast ease-travel hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Lihat Private Trip
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PackageCategoryCatalog tripType="OPEN" experience="ONE_DAY_TRIP" />
    </main>
  );
}
