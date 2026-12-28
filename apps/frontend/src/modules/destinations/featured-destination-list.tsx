'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { DestinationCard } from '@/features/destinations/destination-card';
import { getDestinationRepository } from '@/features/destinations/destination-provider';
import { getMockDestinationChangeEvent } from '@/features/destinations/mock-destination-repository';
import { toDestinationSummary } from '@/features/destinations/featured-destinations';
import type { DestinationSummary } from '@/features/destinations/featured-destinations';

export function FeaturedDestinationList() {
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const records = await getDestinationRepository().getAll();
        if (active) setDestinations(records.map(toDestinationSummary).filter((item) => item));
      } catch {
        if (active) setDestinations([]);
      }
    }
    const refreshOnChange = () => void refresh();
    void refresh();
    window.addEventListener(getMockDestinationChangeEvent(), refreshOnChange);
    window.addEventListener('storage', refreshOnChange);
    return () => {
      active = false;
      window.removeEventListener(getMockDestinationChangeEvent(), refreshOnChange);
      window.removeEventListener('storage', refreshOnChange);
    };
  }, []);

  if (destinations.length === 0) return null;

  return (
    <section
      aria-labelledby="featured-destinations-heading"
      className="bg-surface px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-forest">Destinasi pilihan</p>
            <h2
              id="featured-destinations-heading"
              className="mt-3 max-w-xl font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl"
            >
              Temukan gunung yang memanggilmu.
            </h2>
          </div>
          <Link
            href="/destinations"
            className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-ink underline decoration-border underline-offset-4 transition-colors duration-fast ease-travel hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Lihat semua destinasi
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {destinations.map((destination) => (
            <li key={destination.id}>
              <DestinationCard destination={destination} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
