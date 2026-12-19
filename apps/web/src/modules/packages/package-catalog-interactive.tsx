'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PackageCard } from '@/features/packages/package-card';
import type { TravelPackage } from '@/features/packages/package-model';
import { getPackageRepository } from '@/features/packages/package-provider';
import { getMockPackageChangeEvent } from '@/features/packages/mock-package-repository';

type FilterValue = 'ALL' | string;

export function PackageCatalogInteractive({ packages }: { packages: TravelPackage[] }) {
  const [catalogPackages, setCatalogPackages] = useState(packages);
  const [query, setQuery] = useState('');
  const [tripType, setTripType] = useState<FilterValue>('ALL');
  const [experience, setExperience] = useState<FilterValue>('ALL');
  const [difficulty, setDifficulty] = useState<FilterValue>('ALL');
  const [sort, setSort] = useState('recommended');

  useEffect(() => {
    let active = true;
    async function refreshCatalog() {
      try {
        const currentPackages = await getPackageRepository().getAll();
        if (active) setCatalogPackages(currentPackages);
      } catch {
        if (active) setCatalogPackages([]);
      }
    }

    const refresh = () => void refreshCatalog();
    void refreshCatalog();
    window.addEventListener(getMockPackageChangeEvent(), refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      window.removeEventListener(getMockPackageChangeEvent(), refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const visiblePackages = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
    const matching = catalogPackages.filter((tripPackage) => {
      const matchesQuery =
        `${tripPackage.name} ${tripPackage.destination.name} ${tripPackage.destination.city}`
          .toLocaleLowerCase('id-ID')
          .includes(normalizedQuery);
      const matchesTripType = tripType === 'ALL' || tripPackage.tripType === tripType;
      const matchesExperience = experience === 'ALL' || tripPackage.experience === experience;
      const matchesDifficulty = difficulty === 'ALL' || tripPackage.difficulty === difficulty;
      return matchesQuery && matchesTripType && matchesExperience && matchesDifficulty;
    });

    if (sort === 'price') {
      return matching.toSorted((a, b) => {
        const aPrice = Math.min(
          ...a.meetingPoints.map((point) => point.pricePerPerson ?? Infinity),
        );
        const bPrice = Math.min(
          ...b.meetingPoints.map((point) => point.pricePerPerson ?? Infinity),
        );
        return aPrice - bPrice;
      });
    }

    if (sort === 'duration') {
      return matching.toSorted((a, b) => a.duration.localeCompare(b.duration, 'id-ID'));
    }

    return matching;
  }, [catalogPackages, difficulty, experience, query, sort, tripType]);

  function resetFilters() {
    setQuery('');
    setTripType('ALL');
    setExperience('ALL');
    setDifficulty('ALL');
    setSort('recommended');
  }

  return (
    <section
      id="packages"
      aria-labelledby="packages-heading"
      className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-7xl">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold text-forest">Pilihan perjalanan</p>
          <h2
            id="packages-heading"
            className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl"
          >
            Temukan format perjalanan yang sesuai.
          </h2>
          <p className="mt-4 text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
            Open Trip dan Private Trip menjelaskan cara keberangkatan. Camping dan One Day Trip
            menggambarkan pengalaman di destinasi.
          </p>
        </div>

        {catalogPackages.length > 0 && (
          <div className="mt-7 grid gap-3 border-y border-slate-300 py-4 md:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]">
            <label className="relative block">
              <span className="sr-only">Cari nama paket atau destinasi</span>
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari paket atau destinasi"
                className="min-h-11 w-full border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              />
            </label>
            <label className="grid gap-1 text-xs text-ink-muted">
              Jenis perjalanan
              <select
                value={tripType}
                onChange={(event) => setTripType(event.target.value)}
                className="min-h-11 border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              >
                <option value="ALL">Open dan Private</option>
                <option value="OPEN">Open Trip</option>
                <option value="PRIVATE">Private Trip</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs text-ink-muted">
              Pengalaman
              <select
                value={experience}
                onChange={(event) => setExperience(event.target.value)}
                className="min-h-11 border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              >
                <option value="ALL">Semua pengalaman</option>
                <option value="CAMPING">Camping</option>
                <option value="ONE_DAY_TRIP">One Day Trip</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs text-ink-muted">
              Kesulitan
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
            <label className="grid gap-1 text-xs text-ink-muted">
              Urutkan
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="min-h-11 border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              >
                <option value="recommended">Rekomendasi</option>
                <option value="price">Harga</option>
                <option value="duration">Durasi</option>
              </select>
            </label>
          </div>
        )}

        <p className="sr-only" aria-live="polite">
          Menampilkan {visiblePackages.length} pilihan perjalanan.
        </p>
        {visiblePackages.length ? (
          <div className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePackages.map((tripPackage) => (
              <PackageCard key={tripPackage.id} tripPackage={tripPackage} />
            ))}
          </div>
        ) : (
          <div className="mt-8 border-y border-slate-300 py-9 text-center">
            <h3 className="font-editorial text-2xl text-ink">
              {catalogPackages.length
                ? 'Tidak ada paket yang cocok.'
                : 'Mari susun perjalanan yang tepat.'}
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-ink-secondary">
              {catalogPackages.length
                ? 'Ubah kata pencarian atau filter untuk melihat pilihan lainnya.'
                : 'Ceritakan destinasi, tanggal, dan jumlah peserta kepada tim NUN ADVENTURE untuk memperoleh pilihan perjalanan serta rincian layanan.'}
            </p>
            {catalogPackages.length > 0 ? (
              <Button type="button" variant="secondary" className="mt-5" onClick={resetFilters}>
                Hapus filter
              </Button>
            ) : (
              <a
                href="/contact"
                className="mt-5 inline-flex text-sm font-semibold text-forest underline underline-offset-4"
              >
                Hubungi tim perjalanan
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
