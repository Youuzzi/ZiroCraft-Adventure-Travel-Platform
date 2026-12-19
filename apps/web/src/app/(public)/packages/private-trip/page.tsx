import Link from 'next/link';
import { ArrowLeft, ArrowRight, Compass, UsersRound } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { EditorialPhoto } from '@/components/editorial-photo';
import { PrivateTripCatalog } from '@/features/packages/private-trip-catalog';
import { visualAssets } from '@/lib/visual-assets';

export default function PrivateTripPage() {
  return (
    <main id="main-content">
      <section className="mx-auto max-w-7xl px-5 pb-14 pt-12 sm:px-8 sm:pb-20 sm:pt-16">
        <Link
          href="/packages"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary transition-colors duration-fast ease-travel hover:text-forest"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Semua paket trip
        </Link>
        <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Private Trip</p>
            <h1 className="mt-4 max-w-3xl font-editorial text-5xl font-normal leading-[1.04] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Perjalanan eksklusif, dengan ruang untuk merencanakan bersama.
            </h1>
          </div>
          <div>
            <EditorialPhoto
              {...visualAssets.transport}
              frameClassName="aspect-[16/10]"
              sizes="(min-width: 1024px) 40vw, 100vw"
            />
            <p className="mt-5 max-w-xl text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
              Private Trip diperuntukkan bagi satu rombongan. Produk yang sudah dikonfigurasi dan
              rencana custom adalah dua jalur berbeda; kebutuhan custom dapat mencakup destinasi di
              luar katalog dan tetap perlu ditinjau secara operasional.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-surface">
        <div className="mx-auto grid max-w-7xl lg:grid-cols-2">
          <article className="px-5 py-12 sm:px-8 sm:py-16 lg:border-r lg:border-slate-200 lg:pl-0">
            <Compass size={22} strokeWidth={1.6} className="text-forest" aria-hidden="true" />
            <p className="mt-5 text-sm font-medium text-forest">Pilihan Private Trip</p>
            <h2 className="mt-3 max-w-md font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Produk dengan detail yang sudah dikonfigurasi.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
              Jelajahi produk dengan rencana perjalanan yang telah disusun, atau ajukan kebutuhan
              khusus untuk rombongan Anda.
            </p>
            <PrivateTripCatalog />
          </article>

          <article className="border-t border-slate-200 px-5 py-12 sm:px-8 sm:py-16 lg:border-l-0 lg:border-t-0 lg:pr-0">
            <UsersRound size={22} strokeWidth={1.6} className="text-forest" aria-hidden="true" />
            <p className="mt-5 text-sm font-medium text-forest">Custom Private Trip</p>
            <h2 className="mt-3 max-w-md font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Mulai dari kebutuhan rombonganmu.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
              Rencana dapat mencakup pilihan destinasi, tanggal fleksibel, jumlah peserta, Camping
              atau One Day Trip jika sesuai dengan karakter jalur, meeting point, preferensi crew,
              transportasi, dokumentasi, dan kebutuhan khusus.
            </p>
            <p className="mt-8 border-t border-slate-200 pt-5 text-sm leading-6 text-ink-secondary">
              Ceritakan destinasi, tanggal, jumlah peserta, titik keberangkatan, serta kebutuhan
              tambahan. Tim akan meninjau rencana dan menghubungi Anda untuk membahas langkah
              berikutnya.
            </p>
            <Link
              href="/private-trip/request"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-ink transition-colors duration-fast ease-travel hover:text-forest"
            >
              Lihat informasi pengajuan custom
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </article>
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <p className="text-sm text-ink-secondary">
            Rincian perjalanan disusun berdasarkan destinasi dan kebutuhan rombongan.
          </p>
        </div>
        <Link href="/packages" className={buttonStyles({ variant: 'secondary' })}>
          Jelajahi kategori trip
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
