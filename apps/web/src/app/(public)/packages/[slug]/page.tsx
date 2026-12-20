'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { SharePageButton } from '@/components/share-page-button';
import { buttonStyles } from '@/components/ui/button';
import { getPackageRepository } from '@/features/packages/package-provider';
import { getMockPackageChangeEvent } from '@/features/packages/mock-package-repository';
import type { TravelPackage } from '@/features/packages/package-model';
import { DestinationGallery } from '@/features/destinations/destination-gallery';

type PackageDetailPageProps = { params: Promise<{ slug: string }> };

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);

export default function PackageDetailPage({ params }: PackageDetailPageProps) {
  const { slug } = use(params);
  const [tripPackage, setTripPackage] = useState<TravelPackage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    async function refreshPackage() {
      try {
        const record = await getPackageRepository().getBySlug(slug);
        if (active) setTripPackage(record);
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    const refresh = () => void refreshPackage();
    void refreshPackage();
    window.addEventListener(getMockPackageChangeEvent(), refresh);
    window.addEventListener('storage', refresh);
    return () => {
      active = false;
      window.removeEventListener(getMockPackageChangeEvent(), refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [slug]);

  if (!tripPackage) {
    return (
      <main id="main-content" className="mx-auto max-w-3xl px-5 py-24 text-center sm:px-8">
        <p className="text-sm font-medium text-forest">Detail paket</p>
        <h1 className="mt-3 font-editorial text-3xl text-ink">
          {loading ? 'Memuat informasi perjalanan…' : 'Paket belum tersedia'}
        </h1>
        <p role="status" className="mt-3 text-sm leading-6 text-ink-secondary">
          {loadError
            ? 'Data paket belum dapat dimuat dari sumber yang tersedia.'
            : 'Paket ini belum diterbitkan atau sudah tidak aktif.'}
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

  const experienceLabel = tripPackage.experience === 'ONE_DAY_TRIP' ? 'One Day Trip' : 'Camping';
  const packageTypeLabel = tripPackage.tripType === 'OPEN' ? 'Open Trip' : 'Private Trip';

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
            Trip
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={
              tripPackage.tripType === 'OPEN'
                ? '/packages/open-trip/camping'
                : '/packages/private-trip'
            }
            className="hover:text-forest"
          >
            {packageTypeLabel}
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-ink-secondary">
            {tripPackage.destination.name}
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
        <EditorialPhoto
          {...tripPackage.destination.image}
          frameClassName="aspect-[4/3]"
          sizes="(min-width: 1024px) 52vw, 100vw"
          priority
        />
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-forest">{packageTypeLabel}</p>
          <p className="mt-2 text-sm text-ink-secondary">{experienceLabel}</p>
          <h1 className="mt-4 font-editorial text-4xl font-normal leading-[1.06] text-ink sm:text-5xl lg:text-6xl">
            {tripPackage.name}
          </h1>
          <p className="mt-5 text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            {tripPackage.description}
          </p>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-slate-300 py-5">
            <div>
              <dt className="flex items-center gap-2 text-xs text-ink-muted">
                <MapPin size={15} aria-hidden="true" /> Destinasi
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">{tripPackage.destination.name}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-xs text-ink-muted">
                <Clock3 size={15} aria-hidden="true" /> Durasi
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">{tripPackage.duration}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-xs text-ink-muted">
                <ShieldCheck size={15} aria-hidden="true" /> Tingkat kesulitan
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">{tripPackage.difficulty}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-xs text-ink-muted">
                <CalendarDays size={15} aria-hidden="true" /> Jadwal
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">Konfirmasi bersama tim</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <SharePageButton title={`${tripPackage.name} · ${tripPackage.destination.name}`} />
            <Link
              href={`/contact?message=${encodeURIComponent(`Halo NUN ADVENTURE, saya ingin menanyakan ${tripPackage.name} di ${tripPackage.destination.name}.`)}`}
              className={buttonStyles()}
            >
              Tanyakan perjalanan <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              href={`/destinations/${tripPackage.destination.slug}`}
              className={buttonStyles({ variant: 'secondary' })}
            >
              Detail destinasi
            </Link>
          </div>
        </div>
      </section>

      <DestinationGallery
        photos={tripPackage.destination.gallery ?? [tripPackage.destination.image]}
        destinationName={tripPackage.destination.name}
      />

      <nav
        aria-label="Bagian detail paket"
        className="sticky top-[72px] z-20 border-y border-slate-200 bg-surface"
      >
        <div className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-5 py-3 text-sm sm:px-8">
          <a className="shrink-0 underline underline-offset-4" href="#itinerary">
            Itinerary
          </a>
          <a className="shrink-0 underline underline-offset-4" href="#meeting-points">
            Meeting point
          </a>
          <a className="shrink-0 underline underline-offset-4" href="#included">
            Fasilitas
          </a>
          <a className="shrink-0 underline underline-offset-4" href="#preparation">
            Persiapan
          </a>
        </div>
      </nav>

      <section
        id="itinerary"
        className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.75fr_1.25fr] lg:gap-20"
      >
        <div>
          <p className="text-sm font-medium text-forest">Rencana perjalanan</p>
          <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
            Urutan waktu mengikuti perjalanan.
          </h2>
          {tripPackage.experience === 'ONE_DAY_TRIP' && (
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              One Day Trip berlangsung satu hari tanpa menginap. Kesiapan fisik, perlengkapan,
              keselamatan, durasi, dan batas waktu harus ditetapkan berdasarkan rute yang telah
              ditinjau.
            </p>
          )}
        </div>
        <div className="divide-y divide-slate-200 border-y border-slate-300">
          {tripPackage.itinerary.map((day) => (
            <article key={day.day} className="py-5">
              <h3 className="font-editorial text-xl text-ink">
                Hari {day.day} · {day.title}
              </h3>
              <ol className="mt-4 space-y-4">
                {day.activities.map((activity) => (
                  <li
                    key={`${activity.time}-${activity.title}`}
                    className="grid gap-1 sm:grid-cols-[110px_1fr]"
                  >
                    <span className="text-xs font-medium text-forest">{activity.time}</span>
                    <div>
                      <h4 className="text-sm font-semibold text-ink">{activity.title}</h4>
                      <p className="mt-1 text-sm leading-6 text-ink-secondary">
                        {activity.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>

      <section
        id="meeting-points"
        className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20"
      >
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Meeting point</p>
            <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
              Titik kumpul dan biaya tambahan.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              Pilih titik yang paling sesuai. Jadwal dan ketersediaan keberangkatan dapat berubah;
              konfirmasikan tanggal perjalanan bersama tim sebelum menyelesaikan pemesanan.
            </p>
          </div>
          <ul className="divide-y divide-slate-200 border-y border-slate-300">
            {tripPackage.meetingPoints.map((point) => (
              <li key={point.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                  <MapPin size={16} className="text-forest" aria-hidden="true" /> {point.name}
                </span>
                <span className="text-sm text-ink-secondary">
                  {point.additionalFeePerParticipant === null
                    ? 'Biaya tambahan belum dicantumkan'
                    : `Tambahan ${formatRupiah(point.additionalFeePerParticipant)} / peserta`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="included"
        className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-16"
      >
        <div>
          <h2 className="font-editorial text-3xl text-ink">Fasilitas paket</h2>
          <ul className="mt-6 space-y-3">
            {tripPackage.inclusions.map((item) => (
              <li key={item} className="flex gap-3 text-sm leading-6 text-ink-secondary">
                <Check size={16} className="mt-1 shrink-0 text-forest" aria-hidden="true" /> {item}
              </li>
            ))}
          </ul>
          <h3 className="mt-8 border-t border-slate-200 pt-5 text-sm font-semibold text-ink">
            Belum termasuk
          </h3>
          <ul className="mt-4 space-y-3">
            {tripPackage.exclusions.map((item) => (
              <li key={item} className="flex gap-3 text-sm leading-6 text-ink-secondary">
                <X size={16} className="mt-1 shrink-0 text-ink-muted" aria-hidden="true" /> {item}
              </li>
            ))}
          </ul>
        </div>
        <div id="preparation" className="border-t border-slate-300 pt-5">
          <div className="flex items-center gap-3 text-forest">
            <Backpack size={19} aria-hidden="true" />
            <p className="text-sm font-medium">Persiapan perjalanan</p>
          </div>
          <h2 className="mt-3 font-editorial text-3xl text-ink">
            Perlengkapan yang perlu diperiksa.
          </h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {tripPackage.equipment.map((item) => (
              <li key={item} className="border-b border-slate-200 pb-3 text-sm text-ink-secondary">
                {item}
              </li>
            ))}
          </ul>
          <h3 className="mt-8 text-sm font-semibold text-ink">Layanan tambahan</h3>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">
            {tripPackage.addOns.length
              ? tripPackage.addOns.join(' · ')
              : 'Tidak ada layanan tambahan untuk perjalanan ini.'}{' '}
            Rincian dan biaya layanan tambahan dikonfirmasi bersama tim perjalanan.
          </p>
        </div>
      </section>

      <section className="border-t border-slate-200 bg-surface px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck size={19} className="mt-1 shrink-0 text-forest" aria-hidden="true" />
            <p className="max-w-2xl text-sm leading-6 text-ink-secondary">
              Jadwal keberangkatan dan ketersediaan peserta mengikuti konfirmasi tim perjalanan.
              Hubungi tim untuk menyepakati tanggal dan rincian sebelum pembayaran.
            </p>
          </div>
          <Link
            href={`/contact?message=${encodeURIComponent(`Halo NUN ADVENTURE, saya ingin menanyakan ${tripPackage.name} di ${tripPackage.destination.name}.`)}`}
            className={buttonStyles()}
          >
            Hubungi tim perjalanan <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
