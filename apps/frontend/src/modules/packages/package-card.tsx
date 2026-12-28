import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import type { PublicTravelProductSummary } from '@/modules/packages/public-travel-product-model';

function formatStartingPrice(amount: string | null, currency: string | null): string | null {
  if (amount === null || currency === null) return null;
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return null;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'IDR' ? 0 : 2,
  }).format(numeric);
}

export function PackageCard({ product }: { product: PublicTravelProductSummary }) {
  const startingPrice = formatStartingPrice(product.startingPrice, product.currency);
  const destinations = product.destinations.map((destination) => destination.name).join(' · ');
  const experiences = product.experienceCategories.map((category) => category.name).join(' · ');

  return (
    <article className="group min-w-0 border-b border-slate-300 pb-6">
      <Link
        href={`/packages/${product.slug}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <div className="flex min-h-36 flex-col justify-between border-y border-slate-300 bg-surface-muted p-5 transition-colors duration-fast group-hover:bg-surface">
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-forest">
            {product.participationType === 'OPEN_TRIP' ? 'Open Trip' : 'Private Trip'}
          </span>
          <p className="mt-8 font-editorial text-xl text-ink">{experiences || 'Perjalanan alam'}</p>
        </div>
        {destinations && (
          <div className="mt-4 flex items-center gap-1.5 text-xs text-ink-muted">
            <MapPin size={14} aria-hidden="true" className="text-forest" />
            {destinations}
          </div>
        )}
        <h3 className="mt-3 font-editorial text-2xl leading-tight text-ink group-hover:text-forest">
          {product.title}
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-secondary">
          {product.shortDescription || 'Lihat rincian perjalanan dan pilihan paket yang tersedia.'}
        </p>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <span className="text-xs text-ink-muted">
            {startingPrice
              ? `Mulai ${startingPrice} / peserta`
              : 'Rincian harga pada pilihan paket'}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-forest">
            Lihat Trip <ArrowRight size={15} aria-hidden="true" />
          </span>
        </div>
      </Link>
    </article>
  );
}
