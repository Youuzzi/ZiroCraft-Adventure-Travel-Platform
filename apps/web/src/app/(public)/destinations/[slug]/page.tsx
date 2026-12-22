'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  Check,
  Clock3,
  MapPin,
  Mountain,
  ShieldCheck,
  TentTree,
  X,
} from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { SharePageButton } from '@/components/share-page-button';
import { buttonStyles } from '@/components/ui/button';
import { getDestinationRepository } from '@/features/destinations/destination-provider';
import { getMockDestinationChangeEvent } from '@/features/destinations/mock-destination-repository';
import { getPackageRepository } from '@/features/packages/package-provider';
import { getMockPackageChangeEvent } from '@/features/packages/mock-package-repository';
import type { DestinationRecord } from '@/features/destinations/destination-model';
import { DestinationGallery } from '@/features/destinations/destination-gallery';
import { DestinationItinerarySelector } from '@/features/destinations/destination-itinerary-selector';
import { DestinationTripOptions } from '@/features/destinations/destination-trip-options';

type DestinationDetailPageProps = {
  params: Promise<{ slug: string }>;
};

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);

export default function DestinationDetailPage({ params }: DestinationDetailPageProps) {
  const { slug } = use(params);
  const [destination, setDestination] = useState<DestinationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    async function refreshDestination() {
      try {
        const [record, packages] = await Promise.all([
          getDestinationRepository().getBySlug(slug),
          getPackageRepository().getAll(),
        ]);
        if (active && record) {
          const relatedPackages = packages
            .filter((product) => product.destinations.some(destination => destination.slug === record.slug))
            .map((product) => {
              const experience = product.experienceCategories.find(category =>
                category.slug === 'camping' || category.slug === 'one-day-trip',
              );
              if (!experience) return null;
              return {
                id: product.id,
                name: product.title,
                tripType: product.participationType === 'OPEN_TRIP' ? 'OPEN' as const : 'PRIVATE' as const,
                experience: experience.slug === 'one-day-trip' ? 'ONE_DAY_TRIP' as const : 'CAMPING' as const,
                priceFrom: product.currency === 'IDR' && product.startingPrice !== null
                  ? Number(product.startingPrice)
                  : null,
                description: product.shortDescription ?? '',
                includes: [],
              };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
          setDestination({ ...record, packages: relatedPackages });
        } else if (active) {
          setDestination(null);
        }
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    const refresh = () => void refreshDestination();
    void refreshDestination();
    window.addEventListener(getMockDestinationChangeEvent(), refresh);
    window.addEventListener(getMockPackageChangeEvent(), refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      window.removeEventListener(getMockDestinationChangeEvent(), refresh);
      window.removeEventListener(getMockPackageChangeEvent(), refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [slug]);

  if (!destination) {
    return (
      <main id="main-content" className="mx-auto max-w-3xl px-5 py-24 text-center sm:px-8">
        <p className="text-sm font-medium text-forest">Informasi destinasi</p>
        <h1 className="mt-3 font-editorial text-3xl text-ink">
          {loading ? 'Memuat informasi destinasi…' : 'Destinasi belum tersedia'}
        </h1>
        <p role="status" className="mt-3 text-sm leading-6 text-ink-secondary">
          {loadError
            ? 'Informasi belum dapat dimuat dari sumber data yang tersedia.'
            : 'Destinasi ini belum diterbitkan atau sudah tidak aktif.'}
        </p>
        <Link
          href="/destinations"
          className="mt-6 inline-flex text-sm font-semibold text-forest underline underline-offset-4"
        >
          Kembali ke destinasi
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content">
      <div className="mx-auto max-w-7xl px-5 pt-6 sm:px-8 sm:pt-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs text-ink-muted"
        >
          <Link href="/" className="transition-colors hover:text-forest focus-visible:text-forest">
            Beranda
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href="/destinations"
            className="transition-colors hover:text-forest focus-visible:text-forest"
          >
            Destinasi
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href="/packages"
            className="transition-colors hover:text-forest focus-visible:text-forest"
          >
            Trip
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href="/packages"
            className="transition-colors hover:text-forest focus-visible:text-forest"
          >
            Perjalanan
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-ink-secondary">
            {destination.name} via {destination.routeName.replace('Jalur ', '')}
          </span>
        </nav>
      </div>

      <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-8 lg:grid-cols-[1fr_0.8fr] lg:items-center lg:gap-16">
        <div className="relative order-2 lg:order-1">
          <EditorialPhoto
            {...destination.image}
            frameClassName="aspect-[4/3] sm:aspect-[16/10]"
            imageClassName="object-[center_52%]"
            sizes="(min-width: 1024px) 58vw, 100vw"
            priority
          />
        </div>

        <div className="order-1 max-w-2xl lg:order-2">
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-forest">
            <span className="border border-slate-300 px-3 py-1.5">{destination.province}</span>
          </div>
          <h1 className="mt-5 font-editorial text-4xl font-normal leading-[1.06] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            {destination.name} via {destination.routeName.replace('Jalur ', '')}
          </h1>
          <p className="mt-5 text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            {destination.description}
          </p>

          <dl className="mt-7 grid grid-cols-2 gap-x-5 gap-y-5 border-y border-slate-300 py-5 sm:grid-cols-4">
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Mountain size={14} aria-hidden="true" /> Ketinggian
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {destination.elevationMeters.toLocaleString('id-ID')} mdpl
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Clock3 size={14} aria-hidden="true" /> Durasi
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">
                {destination.durationFromBasecamp}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                <TentTree size={14} aria-hidden="true" /> Tingkat jalur
              </dt>
              <dd className="mt-1 text-sm font-semibold text-ink">{destination.difficulty}</dd>
            </div>
          </dl>

          <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-ink-secondary">
            <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-forest" />
            <span>
              {destination.regency}, {destination.province}
            </span>
          </p>
          <div className="mt-5">
            <SharePageButton title={`${destination.name} via ${destination.routeName}`} />
          </div>
        </div>
      </section>

      <DestinationGallery
        photos={destination.gallery ?? [destination.image]}
        destinationName={destination.name}
      />

      <nav
        aria-label="Navigasi informasi perjalanan"
        className="sticky top-16 z-20 border-y border-slate-200 bg-surface/95 backdrop-blur-sm"
      >
        <div className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-5 py-3 text-xs font-medium text-ink-secondary sm:px-8 sm:text-sm">
          <a className="shrink-0 hover:text-forest" href="#overview">
            Tentang trip
          </a>
          <a className="shrink-0 hover:text-forest" href="#packages">
            Paket trip
          </a>
          <a className="shrink-0 hover:text-forest" href="#meeting-points">
            Meeting point
          </a>
          <a className="shrink-0 hover:text-forest" href="#itinerary">
            Itinerary
          </a>
          <a className="shrink-0 hover:text-forest" href="#preparation">
            Persiapan
          </a>
        </div>
      </nav>

      <section
        id="overview"
        className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1fr_0.52fr] lg:gap-16"
      >
        <div>
          <p className="text-sm font-semibold text-forest">Tentang trip ini</p>
          <h2 className="mt-3 max-w-2xl font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
            Kenali karakter jalur sebelum berangkat.
          </h2>
          {(destination.overviewParagraphs ?? [destination.routeCharacter]).map((paragraph) => (
            <p key={paragraph} className="mt-5 max-w-3xl text-base leading-7 text-ink-secondary">
              {paragraph}
            </p>
          ))}
          <p className="mt-4 max-w-3xl text-sm leading-6 text-ink-secondary">
            Perjalanan berada di {destination.city}, {destination.province}. Titik administrasi
            wilayahnya meliputi {destination.regency}. Durasi dan pelaksanaan dapat berbeda menurut
            titik keberangkatan serta kondisi lapangan.
          </p>
          <div className="mt-7 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <div>
              <p className="text-xs text-ink-muted">Durasi dari Jakarta</p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {destination.durationFromJakarta}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Durasi dari basecamp</p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {destination.durationFromBasecamp}
              </p>
            </div>
          </div>
        </div>
        <DestinationTripOptions destination={destination} />
      </section>

      <section
        id="packages"
        className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20"
      >
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-forest">Rencanakan perjalanan</p>
            <h2 className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Pilih dukungan yang sesuai dengan rencanamu.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
              Setiap paket mengikuti titik keberangkatan yang dipilih. Jadwal dan kuota dikonfirmasi
              sebelum pembayaran.
            </p>
          </div>
          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            {destination.packages.map((tripPackage, index) => (
              <article
                key={tripPackage.id}
                className="flex flex-col border border-slate-300 bg-white p-5 sm:p-6"
              >
                <p className="text-xs font-semibold text-forest">
                  Paket {String.fromCharCode(65 + index)}
                </p>
                <h3 className="mt-3 font-editorial text-2xl text-ink">{tripPackage.name}</h3>
                <p className="mt-3 min-h-12 text-sm leading-6 text-ink-secondary">
                  {tripPackage.description}
                </p>
                <p className="mt-6 border-t border-slate-200 pt-4 text-xs text-ink-muted">
                  Mulai dari
                </p>
                <p className="mt-1 font-editorial text-3xl text-ink">
                  {tripPackage.priceFrom === null
                    ? 'Hubungi tim'
                    : formatRupiah(tripPackage.priceFrom)}
                  {tripPackage.priceFrom !== null && (
                    <span className="ml-1 text-sm font-sans">/ orang</span>
                  )}
                </p>
                <ul className="mt-5 flex-1 space-y-2 border-t border-slate-200 pt-4">
                  {tripPackage.includes.map((item) => (
                    <li key={item} className="flex gap-2 text-sm leading-5 text-ink-secondary">
                      <Check size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-forest" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/contact?message=${encodeURIComponent(`Halo NUN ADVENTURE, saya ingin mendapatkan informasi paket ${tripPackage.name} untuk ${destination.name}.`)}`}
                  className="mt-6 inline-flex min-h-11 items-center justify-between border-t border-slate-200 pt-4 text-sm font-semibold text-forest hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Tanyakan jadwal dan kuota <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="meeting-points" className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <div>
            <p className="text-sm font-semibold text-forest">Harga per meeting point</p>
            <h2 className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Pilih titik keberangkatan.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              Harga per peserta. Untuk titik keberangkatan di luar daftar, tim akan menyusun
              penawaran berdasarkan kebutuhan transportasi.
            </p>
          </div>
          <div className="overflow-x-auto border-y border-slate-300">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <caption className="sr-only">Harga paket menurut meeting point</caption>
              <thead>
                <tr className="border-b border-slate-300 text-xs text-ink-muted">
                  <th scope="col" className="py-4 pr-5 font-medium">
                    Meeting point
                  </th>
                  {destination.packages.map((tripPackage) => (
                    <th key={tripPackage.id} scope="col" className="px-4 py-4 font-medium">
                      {tripPackage.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {destination.meetingPoints.map((point) => (
                  <tr key={point.name} className="border-b border-slate-200 last:border-0">
                    <th scope="row" className="py-4 pr-5 font-medium text-ink">
                      {point.name}
                    </th>
                    {destination.packages.map((tripPackage) => {
                      const price = point.prices[tripPackage.id];
                      return (
                        <td key={tripPackage.id} className="px-4 py-4 text-ink-secondary">
                          {typeof price === 'number' ? formatRupiah(price) : 'Sesuai penawaran'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      {destination.routeStages?.length ? (
        <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-forest">Mengenal jalur</p>
            <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
              Perjalanan melalui beberapa tahap.
            </h2>
          </div>
          <ol className="mt-8 grid gap-5 border-t border-slate-300 pt-5 md:grid-cols-3">
            {destination.routeStages.map((stage, index) => (
              <li key={stage.name} className="border-b border-slate-200 pb-5">
                <p className="text-xs font-semibold text-accent-ink">
                  TAHAP {String(index + 1).padStart(2, '0')}
                </p>
                <h3 className="mt-3 font-editorial text-xl text-ink">{stage.name}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-secondary">{stage.description}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section
        id="itinerary"
        className="border-y border-slate-200 bg-surface-muted px-5 py-14 sm:px-8 sm:py-20"
      >
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <div>
            <p className="text-sm font-semibold text-forest">Rencana perjalanan</p>
            <h2 className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Itinerary mengikuti titik mulai dan kondisi jalur.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              Urutan aktivitas adalah gambaran perjalanan. Waktu aktual menyesuaikan cuaca, kondisi
              peserta, arahan petugas, dan keadaan jalur.
            </p>
          </div>
          <DestinationItinerarySelector
            options={
              destination.itineraryOptions ?? [
                { id: 'default', label: 'Itinerary', days: destination.itinerary },
              ]
            }
          />
        </div>
      </section>

      <section id="preparation" className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-3 lg:gap-14">
          <div>
            <div className="flex items-center gap-3 text-forest">
              <Backpack size={19} aria-hidden="true" />
              <p className="text-sm font-semibold">Persiapan</p>
            </div>
            <h2 className="mt-4 font-editorial text-3xl font-normal leading-tight text-ink">
              Perlengkapan yang perlu disiapkan.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              Daftar awal ini perlu disesuaikan dengan cuaca, durasi, dan ketentuan pengelola jalur.
            </p>
          </div>

          <div className="border-t border-slate-300 pt-5">
            <h3 className="font-editorial text-xl text-ink">Perlengkapan peserta</h3>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
              {destination.equipment.map((item) => (
                <li key={item} className="flex gap-2 text-sm leading-5 text-ink-secondary">
                  <Check size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-forest" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-slate-300 pt-5">
            <h3 className="font-editorial text-xl text-ink">Perlu diketahui</h3>
            <div className="mt-4 space-y-4">
              <p className="flex gap-2 text-sm leading-6 text-ink-secondary">
                <ShieldCheck size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-forest" />
                Ikuti arahan guide dan petugas jalur selama perjalanan.
              </p>
              <p className="flex gap-2 text-sm leading-6 text-ink-secondary">
                <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-forest" />
                Bawa kembali sampah dan jaga kebersihan kawasan.
              </p>
              <p className="flex gap-2 text-sm leading-6 text-ink-secondary">
                <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-forest" />
                Kelayakan jalur dan persyaratan peserta mengikuti evaluasi operasional.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-14 grid gap-8 border-t border-slate-300 pt-8 md:grid-cols-3">
          <div>
            <h3 className="font-editorial text-xl text-ink">Termasuk</h3>
            <ul className="mt-4 space-y-2">
              {destination.included.map((item) => (
                <li key={item} className="text-sm leading-6 text-ink-secondary">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-editorial text-xl text-ink">Tidak termasuk</h3>
            <ul className="mt-4 space-y-2">
              {destination.excluded.map((item) => (
                <li key={item} className="text-sm leading-6 text-ink-secondary">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-editorial text-xl text-ink">Pilihan tambahan</h3>
            <ul className="mt-4 space-y-2">
              {destination.addOns.map((item) => (
                <li key={item} className="text-sm leading-6 text-ink-secondary">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {destination.faqs?.length ? (
        <section className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20">
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
            <div>
              <p className="text-sm font-semibold text-forest">FAQ perjalanan</p>
              <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
                Pertanyaan sebelum berangkat.
              </h2>
            </div>
            <div className="divide-y divide-slate-200 border-y border-slate-300">
              {destination.faqs.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <span
                      aria-hidden="true"
                      className="font-editorial text-xl text-forest transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="max-w-3xl pt-3 text-sm leading-6 text-ink-secondary">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="border-y border-slate-200 bg-surface px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-forest">Ingin perjalanan privat?</p>
            <h2 className="mt-2 font-editorial text-2xl text-ink sm:text-3xl">
              Rencanakan perjalanan untuk rombonganmu.
            </h2>
            <p className="mt-3 text-sm leading-6 text-ink-secondary">
              Kamu dapat mengajukan destinasi, tanggal, jumlah peserta, dan kebutuhan perjalanan
              untuk dikonsultasikan bersama tim.
            </p>
          </div>
          <Link
            href="/private-trip/request"
            className={buttonStyles({ variant: 'secondary', size: 'lg', className: 'shrink-0' })}
          >
            Ajukan Private Trip
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <Link
          href="/destinations"
          className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-ink underline decoration-border underline-offset-4 hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Kembali ke semua destinasi
        </Link>
      </div>
    </main>
  );
}
