'use client';

import Image from 'next/image';
import Link from 'next/link';
import { use, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, MapPin, ShieldAlert, X } from 'lucide-react';
import { SharePageButton } from '@/components/share-page-button';
import { buttonStyles } from '@/components/ui/button';
import { getPackageRepository } from '@/features/packages/package-provider';
import type { PublicTravelProduct } from '@/modules/packages/public-travel-product-model';

type PackageDetailPageProps = { params: Promise<{ slug: string }> };

function formatMoney(amount: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function participantRange(min: number, max: number | null): string {
  return max === null ? `Mulai ${min} peserta` : `${min}–${max} peserta`;
}

export default function PackageDetailPage({ params }: PackageDetailPageProps) {
  const { slug } = use(params);
  const [product, setProduct] = useState<PublicTravelProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedPackageId, setSelectedPackageId] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    setProduct(null);
    async function load() {
      try {
        const record = await getPackageRepository().getBySlug(slug);
        if (active) {
          setProduct(record);
          setSelectedPackageId(record?.packages[0]?.id ?? '');
        }
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [slug]);

  const selectedPackage = useMemo(
    () =>
      product?.packages.find((item) => item.id === selectedPackageId) ??
      product?.packages[0] ??
      null,
    [product, selectedPackageId],
  );
  const [selectedItineraryId, setSelectedItineraryId] = useState('');
  useEffect(
    () => setSelectedItineraryId(selectedPackage?.itineraries[0]?.id ?? ''),
    [selectedPackage?.id],
  );
  const selectedItinerary =
    selectedPackage?.itineraries.find((item) => item.id === selectedItineraryId) ??
    selectedPackage?.itineraries[0] ??
    null;

  if (!product) {
    return (
      <main id="main-content" className="mx-auto max-w-3xl px-5 py-24 text-center sm:px-8">
        <p className="text-sm font-medium text-forest">Detail Trip</p>
        <h1 className="mt-3 font-editorial text-3xl text-ink">
          {loading ? 'Memuat informasi perjalanan…' : 'Trip belum tersedia'}
        </h1>
        <p role="status" className="mt-3 text-sm leading-6 text-ink-secondary">
          {loadError
            ? 'Data Trip belum dapat dimuat. Silakan coba kembali beberapa saat lagi.'
            : 'Trip ini belum diterbitkan atau sedang tidak tersedia untuk publik.'}
        </p>
        <Link
          href="/packages"
          className="mt-6 inline-flex text-sm font-semibold text-forest underline underline-offset-4"
        >
          Kembali ke katalog
        </Link>
      </main>
    );
  }

  const destinations = product.destinations.map((item) => item.name).join(' · ');
  const experiences = product.experienceCategories.map((item) => item.name).join(' · ');
  const gallery = product.media
    .filter((item) => item.usageRole === 'COVER' || item.usageRole === 'GALLERY')
    .toSorted((a, b) => a.sortOrder - b.sortOrder);
  const cover = gallery[0];

  return (
    <main id="main-content">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 pt-6 sm:px-8 sm:pt-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs text-ink-muted"
        >
          <Link href="/" className="hover:text-forest">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/packages" className="hover:text-forest">
            Paket Trip
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-ink-secondary">
            {product.content.title}
          </span>
        </nav>
        <Link
          href="/packages"
          className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-ink-secondary hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Katalog
        </Link>
      </div>

      <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-16">
        <div className="relative aspect-[4/3] overflow-hidden bg-surface-muted">
          {cover ? (
            <Image
              src={cover.url}
              alt={cover.altText || product.content.title}
              fill
              priority
              unoptimized
              sizes="(min-width: 1024px) 52vw, 100vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-end bg-surface-muted p-6">
              <p className="font-editorial text-2xl text-ink-secondary">{product.content.title}</p>
            </div>
          )}
        </div>
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-forest">
            {product.participationType === 'OPEN_TRIP' ? 'Open Trip' : 'Private Trip'}
          </p>
          {experiences && <p className="mt-2 text-sm text-ink-secondary">{experiences}</p>}
          <h1 className="mt-4 font-editorial text-4xl font-normal leading-[1.06] text-ink sm:text-5xl lg:text-6xl">
            {product.content.title}
          </h1>
          <p className="mt-5 text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            {product.content.shortDescription || product.content.description}
          </p>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-slate-300 py-5">
            <div className="col-span-2">
              <dt className="flex items-center gap-2 text-xs text-ink-muted">
                <MapPin size={15} aria-hidden="true" /> Destinasi
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">
                {destinations || 'Informasi destinasi mengikuti rincian produk.'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Pilihan paket</dt>
              <dd className="mt-1 text-sm font-medium text-ink">
                {product.packages.length} paket tersedia
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Status katalog</dt>
              <dd className="mt-1 text-sm font-medium text-ink">Diterbitkan</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <SharePageButton title={product.content.title} />
            {selectedPackage && (
              <Link
                href={`/checkout?product=${encodeURIComponent(product.slug)}&package=${encodeURIComponent(selectedPackage.id)}`}
                className={buttonStyles()}
              >
                Pesan Trip <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            <Link href="/contact" className={buttonStyles({ variant: 'secondary' })}>
              Hubungi tim perjalanan <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {gallery.length > 1 && (
        <section
          aria-label="Galeri perjalanan"
          className="mx-auto grid max-w-7xl grid-cols-2 gap-3 px-5 pb-10 sm:px-8 md:grid-cols-3"
        >
          {gallery.slice(1).map((photo, index) => (
            <figure
              key={`${photo.url}-${index}`}
              className="relative aspect-[4/3] overflow-hidden bg-surface-muted"
            >
              <Image
                src={photo.url}
                alt={photo.altText || photo.caption || product.content.title}
                fill
                unoptimized
                sizes="(min-width: 768px) 30vw, 50vw"
                className="object-cover"
              />
              {photo.caption && <figcaption className="sr-only">{photo.caption}</figcaption>}
            </figure>
          ))}
        </section>
      )}

      <nav
        aria-label="Bagian detail Trip"
        className="sticky top-[72px] z-20 border-y border-slate-200 bg-surface"
      >
        <div className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-5 py-3 text-sm sm:px-8">
          <a className="shrink-0 underline underline-offset-4" href="#packages">
            Pilihan paket
          </a>
          <a className="shrink-0 underline underline-offset-4" href="#itinerary">
            Itinerary
          </a>
          <a className="shrink-0 underline underline-offset-4" href="#facilities">
            Fasilitas
          </a>
          <a className="shrink-0 underline underline-offset-4" href="#preparation">
            Persyaratan & keselamatan
          </a>
        </div>
      </nav>

      <section
        id="packages"
        className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.75fr_1.25fr] lg:gap-20"
      >
        <div>
          <p className="text-sm font-medium text-forest">Paket perjalanan</p>
          <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
            Pilih paket yang sesuai.
          </h2>
          <p className="mt-4 text-sm leading-6 text-ink-secondary">
            Setiap paket memiliki rincian harga, fasilitas, Meeting Point, Add-on, dan itinerary
            tersendiri.
          </p>
        </div>
        <div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Pilihan paket">
            {product.packages.map((pkg) => (
              <button
                key={pkg.id}
                type="button"
                aria-pressed={selectedPackage?.id === pkg.id}
                onClick={() => setSelectedPackageId(pkg.id)}
                className={`min-h-11 border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${selectedPackage?.id === pkg.id ? 'border-forest bg-forest text-white' : 'border-slate-300 bg-surface text-ink hover:border-forest'}`}
              >
                Paket {pkg.code}
              </button>
            ))}
          </div>
          {selectedPackage && (
            <div className="mt-6 border-y border-slate-300 py-5">
              <p className="text-xs font-semibold text-forest">PAKET {selectedPackage.code}</p>
              <h3 className="mt-2 font-editorial text-2xl text-ink">{selectedPackage.name}</h3>
              {selectedPackage.description && (
                <p className="mt-2 text-sm leading-6 text-ink-secondary">
                  {selectedPackage.description}
                </p>
              )}
              {selectedPackage.terms && (
                <p className="mt-3 text-sm leading-6 text-ink-secondary">{selectedPackage.terms}</p>
              )}
              <h4 className="mt-6 text-sm font-semibold text-ink">Harga per peserta</h4>
              {selectedPackage.tiers.length ? (
                <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
                  {selectedPackage.tiers.map((tier) => (
                    <li
                      key={tier.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <span className="text-sm text-ink-secondary">
                        {participantRange(tier.minParticipants, tier.maxParticipants)}
                      </span>
                      <span className="text-sm font-semibold text-ink">
                        {formatMoney(tier.unitAmount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">
                  Rincian harga belum tersedia pada data demo.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <section
        id="itinerary"
        className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20"
      >
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Rencana perjalanan</p>
            <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
              Itinerary per paket.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              Pilih itinerary yang tersedia untuk paket aktif. Isi hari dan aktivitas ditampilkan
              dari revisi produk yang diterbitkan.
            </p>
          </div>
          <div>
            {selectedPackage?.itineraries.length ? (
              <>
                <label className="grid max-w-md gap-1.5 text-xs font-medium text-ink-muted">
                  Pilihan itinerary
                  <select
                    value={selectedItinerary?.id ?? ''}
                    onChange={(event) => setSelectedItineraryId(event.target.value)}
                    className="min-h-11 border border-slate-300 bg-white px-3 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {selectedPackage.itineraries.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} · {item.durationDays} hari
                      </option>
                    ))}
                  </select>
                </label>
                {selectedItinerary && (
                  <div className="mt-5 divide-y divide-slate-200 border-y border-slate-300">
                    <div className="py-4">
                      <h3 className="font-editorial text-xl text-ink">
                        {selectedItinerary.title} · {selectedItinerary.durationDays} hari
                      </h3>
                      {selectedItinerary.summary && (
                        <p className="mt-2 text-sm leading-6 text-ink-secondary">
                          {selectedItinerary.summary}
                        </p>
                      )}
                    </div>
                    {selectedItinerary.days.map((day) => (
                      <article key={day.dayNumber} className="py-5">
                        <h4 className="font-editorial text-xl text-ink">
                          Hari {day.dayNumber} · {day.title}
                        </h4>
                        {day.description && (
                          <p className="mt-2 text-sm leading-6 text-ink-secondary">
                            {day.description}
                          </p>
                        )}
                        {day.items.length ? (
                          <ol className="mt-4 space-y-4">
                            {day.items.map((item, index) => (
                              <li
                                key={`${day.dayNumber}-${item.sortOrder}-${index}`}
                                className="grid gap-1 sm:grid-cols-[110px_1fr]"
                              >
                                <span className="text-xs font-medium text-forest">
                                  {item.timeLabel || 'Agenda'}
                                </span>
                                <div>
                                  <h5 className="text-sm font-semibold text-ink">{item.title}</h5>
                                  {item.description && (
                                    <p className="mt-1 text-sm leading-6 text-ink-secondary">
                                      {item.description}
                                    </p>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="mt-3 text-sm text-ink-muted">
                            Rincian aktivitas hari ini belum dicantumkan.
                          </p>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="border-y border-slate-300 py-5 text-sm text-ink-secondary">
                Itinerary untuk paket ini belum diterbitkan.
              </p>
            )}
          </div>
        </div>
      </section>

      <section
        id="facilities"
        className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-16"
      >
        <div>
          <p className="text-sm font-medium text-forest">Fasilitas produk</p>
          <h2 className="mt-3 font-editorial text-3xl text-ink">Informasi fasilitas.</h2>
          <ul className="mt-6 space-y-3">
            {(product.content.facilities ?? [])
              .filter((item) => item.isIncluded)
              .map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className="flex gap-3 text-sm leading-6 text-ink-secondary"
                >
                  <Check size={16} className="mt-1 shrink-0 text-forest" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-ink">{item.name}</strong>
                    {item.description ? ` — ${item.description}` : ''}
                  </span>
                </li>
              ))}
            {(product.content.facilities ?? [])
              .filter((item) => !item.isIncluded)
              .map((item, index) => (
                <li
                  key={`excluded-${item.name}-${index}`}
                  className="flex gap-3 text-sm leading-6 text-ink-secondary"
                >
                  <X size={16} className="mt-1 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-ink">{item.name}</strong>
                    {item.description ? ` — ${item.description}` : ''}
                  </span>
                </li>
              ))}
          </ul>
          {selectedPackage && (
            <>
              <h3 className="mt-8 border-t border-slate-200 pt-5 text-sm font-semibold text-ink">
                Rincian paket {selectedPackage.code}
              </h3>
              <div className="mt-4 grid gap-6 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-forest">Termasuk</p>
                  <ul className="mt-2 space-y-2">
                    {selectedPackage.inclusions.map((item, index) => (
                      <li
                        key={`${item.sortOrder}-${index}`}
                        className="text-sm leading-6 text-ink-secondary"
                      >
                        {item.title}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-semibold text-ink-muted">Belum termasuk</p>
                  <ul className="mt-2 space-y-2">
                    {selectedPackage.exclusions.map((item, index) => (
                      <li
                        key={`${item.sortOrder}-${index}`}
                        className="text-sm leading-6 text-ink-secondary"
                      >
                        {item.title}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}
        </div>
        <div className="border-t border-slate-300 pt-5">
          <h2 className="font-editorial text-3xl text-ink">Meeting Point & layanan tambahan.</h2>
          {selectedPackage?.meetingPoints.length ? (
            <ul className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
              {selectedPackage.meetingPoints.map((point) => (
                <li key={point.id} className="py-4">
                  <p className="text-sm font-semibold text-ink">{point.name}</p>
                  <p className="mt-1 text-sm leading-6 text-ink-secondary">{point.address}</p>
                  {point.additionalFeePerParticipant !== null && (
                    <p className="mt-1 text-xs text-ink-muted">
                      Tambahan {formatMoney(point.additionalFeePerParticipant)} / peserta
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-secondary">
              Meeting Point belum dicantumkan untuk paket ini.
            </p>
          )}
          <h3 className="mt-8 text-sm font-semibold text-ink">Add-on</h3>
          {selectedPackage?.addOns.length ? (
            <ul className="mt-3 space-y-3">
              {selectedPackage.addOns.map((item) => (
                <li key={item.productAddOnId} className="border-b border-slate-200 pb-3">
                  <p className="text-sm font-medium text-ink">{item.name}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {item.pricingUnit.replaceAll('_', ' ')} · {formatMoney(item.unitAmount)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-secondary">
              Tidak ada Add-on yang ditampilkan untuk paket ini.
            </p>
          )}
        </div>
      </section>

      <section
        id="preparation"
        className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20"
      >
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="text-sm font-medium text-forest">Persiapan</p>
            <h2 className="mt-3 font-editorial text-3xl text-ink">Persyaratan perjalanan.</h2>
            <ul className="mt-6 space-y-4">
              {(product.content.requirements ?? []).map((item, index) => (
                <li key={`${item.title}-${index}`} className="border-b border-slate-200 pb-3">
                  <p className="text-sm font-semibold text-ink">
                    {item.title}
                    {item.isMandatory ? ' · Wajib' : ''}
                  </p>
                  {item.description && (
                    <p className="mt-1 text-sm leading-6 text-ink-secondary">{item.description}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="flex items-center gap-3 text-forest">
              <ShieldAlert size={19} aria-hidden="true" />
              <p className="text-sm font-medium">Informasi keselamatan</p>
            </div>
            <ul className="mt-6 space-y-4">
              {(product.content.safetyNotices ?? []).map((item, index) => (
                <li key={`${item.title}-${index}`} className="border-b border-slate-200 pb-3">
                  <p className="text-sm font-semibold text-ink">
                    {item.title} · {item.severity}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-ink-secondary">{item.content}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200 bg-surface px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-sm leading-6 text-ink-secondary">
            Informasi Trip ini berasal dari revisi produk yang telah diterbitkan. Pilihan paket dan
            itinerary ditampilkan sesuai data publik yang tersedia.
          </p>
          <div className="flex flex-wrap gap-3">
            {selectedPackage && (
              <Link
                href={`/checkout?product=${encodeURIComponent(product.slug)}&package=${encodeURIComponent(selectedPackage.id)}`}
                className={buttonStyles()}
              >
                Pesan Trip <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            <Link href="/contact" className={buttonStyles({ variant: 'secondary' })}>
              Hubungi tim perjalanan <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
