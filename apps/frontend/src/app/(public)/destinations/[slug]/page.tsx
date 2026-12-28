'use client';
import { use, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, MapPin } from 'lucide-react';
import { getDestinationRepository } from '@/features/destinations/destination-provider';
import type { PublicDestinationRecord } from '@/features/destinations/destination-model';
type Props = { params: Promise<{ slug: string }> };
function price(value: string | null) {
  if (!value) return 'Harga mengikuti pilihan perjalanan';
  const n = Number(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(n)
    : 'Harga mengikuti pilihan perjalanan';
}
export default function DestinationDetailPage({ params }: Props) {
  const { slug } = use(params);
  const [destination, setDestination] = useState<PublicDestinationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    getDestinationRepository()
      .getBySlug(slug)
      .then((v) => {
        if (active) setDestination(v);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);
  if (!destination)
    return (
      <main id="main-content" className="mx-auto max-w-3xl px-5 py-24 text-center sm:px-8">
        <p className="text-sm font-medium text-forest">Destinasi NUN ADVENTURE</p>
        <h1 className="mt-3 font-editorial text-3xl text-ink">
          {loading ? 'Memuat destinasi…' : 'Destinasi belum tersedia'}
        </h1>
        <p role="status" className="mt-3 text-sm leading-6 text-ink-secondary">
          {failed
            ? 'Informasi belum dapat dimuat. Silakan coba kembali.'
            : 'Destinasi ini belum aktif atau belum memiliki perjalanan yang tersedia.'}
        </p>
        <Link
          href="/destinations"
          className="mt-6 inline-flex text-sm font-semibold text-forest underline underline-offset-4"
        >
          Kembali ke destinasi
        </Link>
      </main>
    );
  return (
    <main id="main-content">
      <div className="mx-auto max-w-7xl px-5 pt-6 sm:px-8">
        <Link
          href="/destinations"
          className="inline-flex items-center gap-2 text-sm text-ink-secondary hover:text-forest"
        >
          <ArrowLeft size={16} />
          Semua destinasi
        </Link>
      </div>
      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-14 lg:py-14">
        <div className="relative aspect-[4/3] overflow-hidden bg-surface-muted">
          <Image
            src={destination.cover.src}
            alt={destination.cover.alt}
            fill
            unoptimized
            priority
            sizes="(min-width:1024px) 58vw,100vw"
            className="object-cover"
          />
        </div>
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-forest">
            <MapPin size={16} />
            {destination.region ?? 'Indonesia'}
          </p>
          <h1 className="mt-4 font-editorial text-4xl font-normal leading-tight text-ink sm:text-5xl">
            {destination.name}
          </h1>
          {destination.description && (
            <p className="mt-5 text-base leading-8 text-ink-secondary">{destination.description}</p>
          )}
        </div>
      </section>
      <section className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-medium text-forest">Perjalanan tersedia</p>
          <h2 className="mt-3 font-editorial text-3xl text-ink sm:text-4xl">
            Pilih cara menjelajahi {destination.name}.
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {destination.products.map((p) => (
              <article key={p.id} className="border border-slate-200 bg-white p-6">
                <p className="text-xs font-semibold uppercase tracking-wide text-forest">
                  {p.participationType === 'OPEN_TRIP' ? 'Open Trip' : 'Private Trip'}
                </p>
                <h3 className="mt-3 font-editorial text-2xl text-ink">{p.title}</h3>
                {p.shortDescription && (
                  <p className="mt-3 text-sm leading-6 text-ink-secondary">{p.shortDescription}</p>
                )}
                <div className="mt-5 flex flex-wrap gap-2">
                  {p.experienceCategories.map((c) => (
                    <span
                      key={c.slug}
                      className="border border-slate-200 px-2.5 py-1 text-xs text-ink-secondary"
                    >
                      {c.name}
                    </span>
                  ))}
                </div>
                <p className="mt-5 text-sm font-semibold text-ink">{price(p.startingPrice)}</p>
                <Link
                  href={`/packages/${p.slug}`}
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-forest"
                >
                  Lihat detail perjalanan
                  <ArrowRight size={16} />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
