'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PackageCard } from '@/features/packages/package-card';
import type { PublicTravelProductSummary } from '@/modules/packages/public-travel-product-model';
import { getPackageRepository } from '@/features/packages/package-provider';
import { getMockPackageChangeEvent } from '@/features/packages/mock-package-repository';

type FilterValue = 'ALL' | string;

export function PackageCatalogInteractive({
  products,
  initialLoadError = false,
}: {
  products: PublicTravelProductSummary[];
  initialLoadError?: boolean;
}) {
  const [catalogProducts, setCatalogProducts] = useState(products);
  const [loadError, setLoadError] = useState(initialLoadError);
  const [query, setQuery] = useState('');
  const [tripType, setTripType] = useState<FilterValue>('ALL');
  const [experience, setExperience] = useState<FilterValue>('ALL');

  useEffect(() => {
    let active = true;
    async function refreshCatalog() {
      try {
        const currentProducts = await getPackageRepository().getAll();
        if (active) {
          setCatalogProducts(currentProducts);
          setLoadError(false);
        }
      } catch {
        if (active) {
          setCatalogProducts([]);
          setLoadError(true);
        }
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

  const experienceOptions = useMemo(() => {
    const unique = new Map<string, string>();
    for (const product of catalogProducts) {
      for (const category of product.experienceCategories) unique.set(category.slug, category.name);
    }
    return [...unique]
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
  }, [catalogProducts]);

  const visibleProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
    return catalogProducts.filter((product) => {
      const searchable = [
        product.title,
        product.shortDescription ?? '',
        ...product.destinations.map((destination) => destination.name),
        ...product.experienceCategories.map((category) => category.name),
      ]
        .join(' ')
        .toLocaleLowerCase('id-ID');
      const matchesQuery = searchable.includes(normalizedQuery);
      const matchesTripType = tripType === 'ALL' || product.participationType === tripType;
      const matchesExperience =
        experience === 'ALL' ||
        product.experienceCategories.some((category) => category.slug === experience);
      return matchesQuery && matchesTripType && matchesExperience;
    });
  }, [catalogProducts, experience, query, tripType]);

  function resetFilters() {
    setQuery('');
    setTripType('ALL');
    setExperience('ALL');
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
            Open Trip dan Private Trip menjelaskan cara keberangkatan. Kategori pengalaman mengikuti
            produk yang telah diterbitkan.
          </p>
        </div>

        {catalogProducts.length > 0 && (
          <div className="mt-7 grid gap-3 border-y border-slate-300 py-4 md:grid-cols-[1.4fr_repeat(2,minmax(0,1fr))]">
            <label className="relative block">
              <span className="sr-only">Cari nama Trip atau destinasi</span>
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari Trip atau destinasi"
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
                <option value="OPEN_TRIP">Open Trip</option>
                <option value="PRIVATE_TRIP">Private Trip</option>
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
                {experienceOptions.map((option) => (
                  <option key={option.slug} value={option.slug}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <p className="sr-only" aria-live="polite">
          Menampilkan {visibleProducts.length} pilihan perjalanan.
        </p>
        {visibleProducts.length ? (
          <div className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => (
              <PackageCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="mt-8 border-y border-slate-300 py-9 text-center">
            <h3 className="font-editorial text-2xl text-ink">
              {loadError
                ? 'Katalog belum dapat dimuat.'
                : catalogProducts.length
                  ? 'Tidak ada Trip yang cocok.'
                  : 'Pilihan perjalanan sedang disiapkan.'}
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-ink-secondary">
              {loadError
                ? 'Terjadi kendala saat mengambil katalog. Silakan muat ulang halaman beberapa saat lagi.'
                : catalogProducts.length
                  ? 'Ubah kata pencarian atau filter untuk melihat pilihan lainnya.'
                  : 'Trip akan tampil di sini setelah revisi produk diterbitkan dan status ketersediaannya diaktifkan.'}
            </p>
            {catalogProducts.length > 0 && (
              <Button type="button" variant="secondary" className="mt-5" onClick={resetFilters}>
                Hapus filter
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
