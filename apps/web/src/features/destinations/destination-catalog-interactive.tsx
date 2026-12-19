'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  const [catalogDestinations, setCatalogDestinations] = useState(destinations);
  const [query, setQuery] = useState('');
  const [province, setProvince] = useState('ALL');
  const [difficulty, setDifficulty] = useState('ALL');
  const provinces = [...new Set(catalogDestinations.map((destination) => destination.province))];

  useEffect(() => {
    let active = true;
    async function refreshCatalog() {
      try {
        const records = await getDestinationRepository().getAll();
        if (active) setCatalogDestinations(records.map(toDestinationSummary));
      } catch {
        if (active) setCatalogDestinations([]);
      }
    }
    const refresh = () => void refreshCatalog();
    void refreshCatalog();
    window.addEventListener(getMockDestinationChangeEvent(), refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      window.removeEventListener(getMockDestinationChangeEvent(), refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const filteredDestinations = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');

    return catalogDestinations.filter(
      (destination) =>
        `${destination.name} ${destination.location} ${destination.routeName}`
          .toLocaleLowerCase('id-ID')
          .includes(normalizedQuery) &&
        (province === 'ALL' || destination.province === province) &&
        (difficulty === 'ALL' || destination.difficulty === difficulty),
    );
  }, [catalogDestinations, difficulty, province, query]);

  function resetSearch() {
    setQuery('');
    setProvince('ALL');
    setDifficulty('ALL');
  }

  return (
    <section
      id="catalogue"
      aria-labelledby="destination-catalogue-heading"
      className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-forest">Jelajahi destinasi</p>
            <h2
              id="destination-catalogue-heading"
              className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl"
            >
              Pilih tujuan, lalu kenali perjalanan.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
              Setiap destinasi memiliki karakter jalur dan kebutuhan persiapan yang berbeda. Pilih
              tujuan untuk membaca gambaran rute dan hal yang perlu diperhatikan.
            </p>
          </div>
          {catalogDestinations.length > 0 && (
            <label className="relative block w-full sm:max-w-sm">
              <span className="sr-only">Cari gunung, lokasi, atau jalur</span>
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari gunung atau lokasi"
                className="min-h-11 w-full border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              />
            </label>
          )}
        </div>

        {catalogDestinations.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 sm:max-w-xl">
            <label className="grid gap-1 text-xs text-ink-muted">
              Provinsi
              <select
                value={province}
                onChange={(event) => setProvince(event.target.value)}
                className="min-h-11 border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              >
                <option value="ALL">Semua provinsi</option>
                {provinces.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs text-ink-muted">
              Tingkat kesulitan
              <select
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value)}
                className="min-h-11 border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              >
                <option value="ALL">Semua tingkat</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </label>
          </div>
        )}

        <p className="sr-only" aria-live="polite">
          Menampilkan {filteredDestinations.length} destinasi.
        </p>

        {catalogDestinations.length === 0 ? (
          <div className="mt-9 border-y border-slate-300 py-10 text-center">
            <h3 className="font-editorial text-2xl text-ink">Katalog destinasi sedang disiapkan</h3>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-ink-secondary">
              Pilihan perjalanan akan ditampilkan setelah informasi destinasi dikonfirmasi oleh NUN
              ADVENTURE.
            </p>
          </div>
        ) : filteredDestinations.length > 0 ? (
          <ul className="mt-9 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDestinations.map((destination) => (
              <li key={destination.id}>
                <DestinationCard destination={destination} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-9 border-y border-slate-300 py-10 text-center">
            <h3 className="font-editorial text-2xl text-ink">Destinasi tidak ditemukan</h3>
            <p className="mt-2 text-sm text-ink-secondary">
              Periksa nama gunung, daerah, atau jalur yang kamu cari.
            </p>
            <Button type="button" variant="secondary" className="mt-5" onClick={resetSearch}>
              Tampilkan semua
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
