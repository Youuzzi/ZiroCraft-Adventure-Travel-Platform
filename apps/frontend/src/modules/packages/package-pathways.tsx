import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

const journeyDimensions = [
  {
    number: '01',
    title: 'Cara berangkat',
    description: 'Pilih perjalanan bersama peserta lain atau rencanakan perjalanan privat.',
    choices: [
      {
        number: 'A',
        title: 'Open Trip',
        description: 'Bergabung dalam keberangkatan bersama sesuai jadwal operator.',
        href: '/packages',
      },
      {
        number: 'B',
        title: 'Private Trip',
        description:
          'Rencanakan perjalanan untuk rombongan sendiri, termasuk tujuan di luar katalog.',
        href: '/packages/private-trip',
      },
    ],
  },
  {
    number: '02',
    title: 'Pengalaman di jalur',
    description: 'Pilih cara menikmati perjalanan sesuai karakter dan kesiapan destinasi.',
    choices: [
      {
        number: 'A',
        title: 'Camping',
        description: 'Perjalanan bermalam dengan lokasi camp dan logistik yang direncanakan.',
        href: '/packages/open-trip/camping',
      },
      {
        number: 'B',
        title: 'One Day Trip',
        description: 'Perjalanan satu hari tanpa menginap; kesiapan ditinjau untuk setiap jalur.',
        href: '/packages/open-trip/one-day-trip',
      },
    ],
  },
];

export function PackagePathways({ layout = 'columns' }: { layout?: 'columns' | 'rows' }) {
  const isRows = layout === 'rows';

  return (
    <section
      aria-labelledby="package-pathways-heading"
      className={isRows ? 'border-y border-slate-200 bg-surface' : 'bg-surface-muted'}
    >
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-forest">Cara menjelajah</p>
          <h2
            id="package-pathways-heading"
            className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl"
          >
            Pilih cara berangkat dan pengalaman di jalur.
          </h2>
          <p className="mt-4 text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
            Format perjalanan dan pengalaman alam adalah dua pilihan terpisah. Kombinasi yang
            tersedia mengikuti kecocokan destinasi serta kesiapan operasional.
          </p>
        </div>

        <div
          className={`mt-10 grid gap-12 border-t border-slate-300 pt-2 md:grid-cols-2 ${
            isRows ? 'lg:gap-20' : 'lg:gap-16'
          }`}
        >
          {journeyDimensions.map((dimension) => (
            <div key={dimension.number} className="min-w-0">
              <div className="flex items-baseline gap-4 border-b border-slate-300 py-4">
                <span className="font-editorial text-sm text-accent-ink">{dimension.number}</span>
                <div>
                  <h3 className="font-editorial text-2xl text-ink">{dimension.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-ink-secondary">
                    {dimension.description}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {dimension.choices.map((choice) => (
                  <Link
                    key={choice.title}
                    href={choice.href}
                    className="group grid min-h-28 grid-cols-[32px_1fr_auto] items-start gap-4 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <span className="pt-1 text-xs font-medium text-ink-muted">{choice.number}</span>
                    <span>
                      <span className="block font-editorial text-2xl text-ink transition-colors duration-fast ease-travel group-hover:text-forest">
                        {choice.title}
                      </span>
                      <span className="mt-2 block max-w-md text-sm leading-6 text-ink-secondary">
                        {choice.description}
                      </span>
                    </span>
                    <ArrowUpRight
                      size={17}
                      aria-hidden="true"
                      className="mt-2 text-ink-muted transition-[transform,color] duration-fast ease-travel group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-forest"
                    />
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
