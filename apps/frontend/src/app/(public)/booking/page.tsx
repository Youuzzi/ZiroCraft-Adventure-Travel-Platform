import Link from 'next/link';
import { ArrowRight, Compass } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';

type BookingPageProps = {
  searchParams: Promise<{ package?: string; meetingPoint?: string }>;
};

export default async function BookingPage({ searchParams }: BookingPageProps) {
  const { package: packageSlug, meetingPoint } = await searchParams;
  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
      <section className="max-w-2xl border-y border-slate-300 py-10 sm:py-14">
        <Compass size={22} className="text-accent-ink" aria-hidden="true" />
        <p className="mt-5 text-sm font-medium text-forest">Pemesanan perjalanan</p>
        <h1 className="mt-3 font-editorial text-4xl font-normal leading-tight text-ink sm:text-5xl">
          Rencanakan perjalanan bersama tim kami.
        </h1>
        <p className="mt-5 text-base leading-7 text-ink-secondary">
          {packageSlug
            ? `Kami siap membantu membahas ${packageSlug.replaceAll('-', ' ')}${meetingPoint ? ` dari ${meetingPoint}` : ''}. Hubungi tim untuk memperoleh informasi jadwal, ketersediaan, rincian layanan, dan penawaran perjalanan.`
            : 'Hubungi tim NUN ADVENTURE untuk membahas destinasi, tanggal, jumlah peserta, dan kebutuhan perjalanan Anda.'}
        </p>
        <Link href="/contact" className={buttonStyles({ className: 'mt-7' })}>
          Hubungi tim perjalanan <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
