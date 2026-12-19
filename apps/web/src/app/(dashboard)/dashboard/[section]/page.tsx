import { notFound } from 'next/navigation';
import { DashboardPreviewTable } from '@/features/dashboard/dashboard-preview-table';
import { getDashboardPreviewRows } from '@/features/dashboard/dashboard-preview-data';
import { HomepageContentEditor } from '@/features/website-content/homepage-content-editor';
import { PackageManagementView } from '@/features/packages/package-management-view';
import { DestinationManagementView } from '@/features/destinations/destination-management-view';

const sections = {
  bookings: {
    title: 'Booking demo',
    description:
      'Sample request rows linked to package fixtures. No actual reservations or customer data.',
    emptyMessage: 'Belum ada booking demo.',
  },
  packages: {
    title: 'Paket perjalanan',
    description: 'Package fixtures shared with the public catalog. Every record is marked SAMPLE.',
    emptyMessage: 'Belum ada package fixture.',
  },
  destinations: {
    title: 'Destinasi',
    description: 'Destination fixtures shared with public catalog and detail pages.',
    emptyMessage: 'Belum ada destination fixture.',
  },
  customers: {
    title: 'Pelanggan demo',
    description:
      'Synthetic labels only. No names, contact details, or customer histories are stored.',
    emptyMessage: 'Belum ada customer fixture.',
  },
  team: {
    title: 'Tim dan crew demo',
    description:
      'Fictional profiles retain separate organizational, operational, and skill fields.',
    emptyMessage: 'Belum ada profil demo.',
  },
  schedules: {
    title: 'Jadwal keberangkatan',
    description: 'Departure dates, capacity, and availability need verified operations data.',
    emptyMessage: 'Belum ada jadwal demo yang dibuat.',
  },
  trips: {
    title: 'Operasional perjalanan',
    description: 'Crew assignments and trip readiness are not simulated as real operations.',
    emptyMessage: 'Belum ada operasi perjalanan.',
  },
  finance: {
    title: 'Finance',
    description:
      'No sample payment or finance totals are shown. Values must come from backend records.',
    emptyMessage: 'Data finance belum terhubung.',
  },
  content: {
    title: 'Konten website',
    description: 'Pengelolaan teks hero beranda.',
    emptyMessage: 'Belum ada konten homepage.',
  },
  settings: {
    title: 'Pengaturan',
    description:
      'Administrative configuration requires authenticated access and confirmed policies.',
    emptyMessage: 'Pengaturan operasional belum tersedia.',
  },
  help: {
    title: 'Pusat bantuan',
    description: 'Workspace preview has no operational help content configured.',
    emptyMessage: 'Konten bantuan belum disiapkan.',
  },
} as const;

export const dynamic = 'force-dynamic';

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section: sectionKey } = await params;
  if (!(sectionKey in sections)) notFound();
  if (sectionKey === 'content') return <HomepageContentEditor />;
  if (sectionKey === 'packages') return <PackageManagementView />;
  if (sectionKey === 'destinations') return <DestinationManagementView />;

  const section = sections[sectionKey as keyof typeof sections];
  const rows = await getDashboardPreviewRows(sectionKey);

  return <DashboardPreviewTable section={section} rows={rows} />;
}
