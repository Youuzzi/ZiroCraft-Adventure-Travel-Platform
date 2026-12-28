import Link from 'next/link';
import { ArrowRight, Compass, FileText, MapPinned, UsersRound } from 'lucide-react';
import { getDestinationRepository } from '@/features/destinations/destination-provider';
import { getPackageRepository } from '@/features/packages/package-provider';
import { getTeamRepository } from '@/features/team/team-provider';
import { getDashboardSummaryCopy } from '@/modules/dashboard/dashboard-summary';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const apiMode = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  const [packages, destinations, profiles] = await Promise.all([
    getPackageRepository().getAll(),
    getDestinationRepository().getAll(),
    getTeamRepository().getAll(),
  ]);
  const summaryCopy = getDashboardSummaryCopy(apiMode);

  const previewCounts = [
    {
      label: summaryCopy.packageLabel,
      value: packages.length,
      detail: summaryCopy.packageDetail,
      icon: Compass,
      href: '/dashboard/packages',
    },
    {
      label: summaryCopy.destinationLabel,
      value: destinations.length,
      detail: summaryCopy.destinationDetail,
      icon: MapPinned,
      href: '/dashboard/destinations',
    },
    {
      label: 'Profil tim',
      value: profiles.length,
      detail: summaryCopy.teamDetail,
      icon: UsersRound,
      href: '/dashboard/team',
    },
    {
      label: 'Konten homepage',
      value: apiMode ? 'CMS' : 1,
      detail: summaryCopy.contentDetail,
      icon: FileText,
      href: '/dashboard/content',
    },
  ];

  const overviewLinks = [
    {
      label: 'Paket perjalanan',
      href: '/dashboard/packages',
      detail: apiMode
        ? 'API katalog belum tersedia'
        : 'Cari fixture yang juga digunakan katalog publik',
    },
    {
      label: 'Booking demo',
      href: '/dashboard/bookings',
      detail: 'Lihat baris sample yang terhubung ke paket demo',
    },
    {
      label: 'Jadwal dan kapasitas',
      href: '/dashboard/schedules',
      detail: apiMode
        ? 'Departure dan kapasitas dari backend'
        : 'Belum ada data operasional untuk ditampilkan',
    },
    {
      label: 'Finance',
      href: '/dashboard/finance',
      detail: apiMode ? 'Expense tercatat dari backend' : 'Nilai transaksi tidak disimulasikan',
    },
  ].filter((item) => !apiMode || item.href !== '/dashboard/bookings');

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-5 border-b border-slate-300 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-forest">
            {apiMode ? 'Ruang kerja · ADMIN' : 'Ruang kerja · DEMO'}
          </p>
          <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">NUN ADVENTURE</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
            {apiMode
              ? 'Sesi backend terverifikasi. Katalog, jadwal, dan sebagian Finance telah membaca backend; alur Booking dan pembayaran masih dalam implementasi.'
              : 'Sesi admin pratinjau lokal aktif. Data operasional belum tersambung ke backend.'}
          </p>
        </div>
        <Link
          href={apiMode ? '/dashboard/team' : '/dashboard/packages'}
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-brand-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {apiMode ? 'Lihat direktori tim' : 'Buka katalog demo'}{' '}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <section
        aria-label={apiMode ? 'Status integrasi modul' : 'Jumlah fixture demo'}
        className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {previewCounts.map(({ label, value, detail, icon: Icon, href }) => (
          <Link
            key={label}
            href={href}
            className="group border-t border-slate-300 py-4 hover:border-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-ink-secondary">{label}</p>
              <Icon size={17} className="text-forest" aria-hidden="true" />
            </div>
            <p className="mt-4 font-editorial text-4xl text-ink group-hover:text-forest">{value}</p>
            <p className="mt-1 text-xs text-ink-muted">{detail}</p>
          </Link>
        ))}
      </section>

      <section className="grid gap-8 border-t border-slate-300 pt-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p className="text-sm font-medium text-forest">Modul workspace</p>
          <h2 className="mt-2 font-editorial text-2xl text-ink">
            {apiMode ? 'Status integrasi modul.' : 'Data pratinjau yang tersedia.'}
          </h2>
          <div className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
            {overviewLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex min-h-16 items-center justify-between gap-4 py-3 hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>
                  <span className="block text-sm font-medium text-ink">{item.label}</span>
                  <span className="mt-1 block text-xs leading-5 text-ink-muted">{item.detail}</span>
                </span>
                <ArrowRight
                  size={16}
                  className="shrink-0 text-forest transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>

        <aside className="border-l-2 border-accent bg-surface p-5 sm:p-6">
          <p className="text-xs font-semibold text-forest">
            {apiMode ? 'Integrasi bertahap' : 'Preview only'}
          </p>
          <h2 className="mt-2 font-editorial text-2xl text-ink">
            {apiMode ? 'Sebagian modul operasional tersedia.' : 'Belum ada tindakan operasional.'}
          </h2>
          <p className="mt-3 text-sm leading-6 text-ink-secondary">
            {apiMode
              ? 'Frontend tidak membuat transaksi atau data contoh. Jadwal dan Expense ditampilkan dari API; Booking, checkout, Payment, dan Refund tetap nonaktif sampai workflow backend terkait selesai.'
              : 'Halaman ini tidak dapat membuat atau mengubah paket, mengonfirmasi booking, menetapkan crew, mengelola jadwal, atau mencatat pembayaran. Semua hitungan di atas berasal dari fixture frontend.'}
          </p>
        </aside>
      </section>
    </div>
  );
}
