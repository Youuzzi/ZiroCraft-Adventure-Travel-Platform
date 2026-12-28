'use client';
import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { DestinationCard } from '@/features/destinations/destination-card';
import type { DestinationSummary } from '@/features/destinations/featured-destinations';
import { toDestinationSummary } from '@/features/destinations/featured-destinations';
import { getDestinationRepository } from '@/features/destinations/destination-provider';
import { getMockDestinationChangeEvent } from '@/features/destinations/mock-destination-repository';
export function DestinationCatalogInteractive({
  destinations,
}: {
  destinations: DestinationSummary[];
}) {
  const [items, setItems] = useState(destinations),
    [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const r = await getDestinationRepository().getAll();
        if (active) setItems(r.map(toDestinationSummary));
      } catch {
        if (active) setItems([]);
      }
    };
    void refresh();
    window.addEventListener(getMockDestinationChangeEvent(), refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      window.removeEventListener(getMockDestinationChangeEvent(), refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('id-ID');
    return items.filter((d) =>
      `${d.name} ${d.location} ${d.description}`.toLocaleLowerCase('id-ID').includes(q),
    );
  }, [items, query]);
  return (
    <section
      id="catalogue"
      aria-labelledby="destination-catalogue-heading"
      className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-forest">Destinasi NUN ADVENTURE</p>
            <h2
              id="destination-catalogue-heading"
              className="mt-3 font-editorial text-3xl text-ink sm:text-4xl"
            >
              Temukan tempat petualanganmu.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-ink-secondary">
              Kenali karakter setiap destinasi, lalu lihat pilihan perjalanan yang tersedia di sana.
            </p>
          </div>
          {items.length > 0 && (
            <label className="relative block w-full sm:max-w-sm">
              <span className="sr-only">Cari destinasi</span>
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari gunung atau lokasi"
                className="min-h-11 w-full border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              />
            </label>
          )}
        </div>
        {filtered.length > 0 ? (
          <div className="mt-9 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((d) => (
              <DestinationCard key={d.id} destination={d} />
            ))}
          </div>
        ) : (
          <p className="mt-10 border border-slate-200 bg-white p-8 text-sm text-ink-secondary">
            Belum ada destinasi yang tersedia untuk ditampilkan.
          </p>
        )}
      </div>
    </section>
  );
}
