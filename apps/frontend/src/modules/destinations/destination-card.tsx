import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import type { DestinationSummary } from '@/features/destinations/featured-destinations';
export function DestinationCard({ destination: d }: { destination: DestinationSummary }) {
  return (
    <Link
      href={`/destinations/${d.slug}`}
      className="group block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-surface-muted">
        <Image
          src={d.image.src}
          alt={d.image.alt}
          fill
          unoptimized
          sizes="(min-width:1024px) 32vw, (min-width:640px) 48vw, 100vw"
          className="object-cover transition-transform duration-slow ease-travel group-hover:scale-[1.03]"
        />
      </div>
      <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        <MapPin size={14} aria-hidden="true" className="text-forest" />
        {d.location || 'Indonesia'}
      </div>
      <h3 className="mt-3 font-editorial text-2xl leading-tight text-ink group-hover:text-forest">
        {d.name}
      </h3>
      <p className="mt-2 line-clamp-2 min-h-12 text-sm leading-6 text-ink-secondary">
        {d.description}
      </p>
      <p className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-3 text-sm font-semibold text-ink">
        {d.productCount} pilihan perjalanan
        <ArrowRight
          size={17}
          aria-hidden="true"
          className="text-forest transition-transform group-hover:translate-x-1"
        />
      </p>
    </Link>
  );
}
