import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import type { DestinationSummary } from '@/features/destinations/featured-destinations';

export function DestinationCard({ destination }: { destination: DestinationSummary }) {
  return (
    <Link
      href={`/destinations/${destination.slug}`}
      className="group block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-surface-muted">
        <Image
          src={destination.image.src}
          alt={destination.image.alt}
          fill
          sizes="(min-width: 1024px) 32vw, (min-width: 640px) 48vw, 100vw"
          className="object-cover transition-transform duration-slow ease-travel group-hover:scale-[1.03]"
        />
        {destination.isPopular && (
          <span className="absolute right-3 top-3 bg-brand-700 px-2.5 py-1.5 text-[11px] font-semibold text-white">
            Populer
          </span>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-xs font-medium text-ink-muted">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <MapPin size={14} aria-hidden="true" className="shrink-0 text-forest" />
          <span className="truncate">{destination.location}</span>
        </span>
        <span className="shrink-0">{destination.elevationMeters.toLocaleString('id-ID')} mdpl</span>
      </div>

      <h3 className="mt-3 font-editorial text-2xl leading-tight text-ink transition-colors duration-fast ease-travel group-hover:text-forest">
        {destination.name}
      </h3>
      <p className="mt-2 line-clamp-2 min-h-12 text-sm leading-6 text-ink-secondary">
        {destination.description}
      </p>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-200 pt-3 text-xs text-ink-muted">
        <span>{destination.routeName}</span>
        <span>{destination.duration}</span>
        <span>{destination.difficulty}</span>
      </div>
      <p className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-3 text-sm font-semibold text-ink">
        Lihat karakter destinasi
        <ArrowRight
          size={17}
          aria-hidden="true"
          className="shrink-0 text-forest transition-transform duration-fast ease-travel group-hover:translate-x-1"
        />
      </p>
    </Link>
  );
}
