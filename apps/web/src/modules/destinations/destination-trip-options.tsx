import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import type { DestinationRecord } from '@/features/destinations/destination-model';

export function DestinationTripOptions({ destination }: { destination: DestinationRecord }) {
  const message = `Halo NUN ADVENTURE, saya ingin bertanya tentang perjalanan ke ${destination.name} via ${destination.routeName}.`;

  return (
    <aside className="border-y border-slate-300 py-5 sm:px-6 sm:py-7 lg:sticky lg:top-24 lg:border lg:bg-white">
      <MapPin size={18} className="text-accent-ink" aria-hidden="true" />
      <p className="mt-4 text-xs font-semibold text-forest">Rencanakan perjalanan</p>
      <h2 className="mt-2 font-editorial text-2xl text-ink">Mulai dari destinasi ini</h2>
      <p className="mt-3 text-sm leading-6 text-ink-secondary">
        Sampaikan tanggal, jumlah peserta, dan titik keberangkatan yang diinginkan. Tim NUN
        ADVENTURE akan membantu membahas rute dan kebutuhan perjalanan.
      </p>
      <Link
        href={`/contact?message=${encodeURIComponent(message)}`}
        className={buttonStyles({ className: 'mt-5 w-full justify-between' })}
      >
        Tanyakan perjalanan ini <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </aside>
  );
}
