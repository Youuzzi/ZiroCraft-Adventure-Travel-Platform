import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Clock3, MapPin } from 'lucide-react';
import type { TravelPackage } from '@/features/packages/package-model';

export function PackageCard({ tripPackage }: { tripPackage: TravelPackage }) {
  return (
    <article className="group min-w-0 border-b border-slate-300 pb-6">
      <Link
        href={`/packages/${tripPackage.slug}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-surface-muted">
          <Image
            src={tripPackage.destination.image.src}
            alt={tripPackage.destination.image.alt}
            fill
            sizes="(min-width: 1024px) 32vw, (min-width: 640px) 48vw, 100vw"
            className="object-cover transition-transform duration-slow ease-travel group-hover:scale-[1.02]"
          />
          <span className="absolute left-3 top-3 bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-ink">
            {tripPackage.difficulty}
          </span>
          {tripPackage.isPopular && (
            <span className="absolute right-3 top-3 bg-brand-700 px-2.5 py-1.5 text-[11px] font-semibold text-white">
              Populer
            </span>
          )}
        </div>
        <p className="mt-3 text-xs font-semibold text-forest">
          {tripPackage.tripType === 'OPEN' ? 'Open Trip' : 'Private Trip'}
          {' · '}
          {tripPackage.experience === 'ONE_DAY_TRIP' ? 'One Day Trip' : 'Camping'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={14} aria-hidden="true" className="text-forest" />
            {tripPackage.destination.name}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 size={14} aria-hidden="true" />
            {tripPackage.duration}
          </span>
        </div>
        <h3 className="mt-3 font-editorial text-2xl leading-tight text-ink group-hover:text-forest">
          {tripPackage.name}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink-secondary">
          {tripPackage.description}
        </p>
        <div className="mt-4 flex items-center justify-end border-t border-slate-200 pt-3">
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-forest">
            Lihat perjalanan <ArrowRight size={15} aria-hidden="true" />
          </span>
        </div>
      </Link>
    </article>
  );
}
