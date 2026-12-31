import { notFound } from 'next/navigation';
import { DashboardPreviewTable } from '@/modules/dashboard/preview-table';
import { getDashboardPreviewRows } from '@/modules/dashboard/preview-data';
import { CmsLandingPageEditor } from '@/modules/website-content/cms-landing-page-editor';
import { CmsMediaLibrary } from '@/modules/website-content/cms-media-library';
import { PackageManagementView } from '@/modules/packages/package-management-view';
import { DestinationManagementView } from '@/modules/destinations/destination-management-view';
import { CmsContentEditor } from '@/modules/website-content/cms-content-editor';
import { CatalogSourceManagementView } from '@/modules/catalog/source-management-view';
import { DepartureManagementView } from '@/modules/scheduling/departure-management-view';
import { FinanceWorkspaceView } from '@/modules/finance/workspace-view';
import { AuditLogView } from '@/modules/audit/log-view';
import { AdminAccessView } from '@/modules/identity/admin-access-view';
import { TripManagementView } from '@/modules/catalog/trip-management-view';
import { TripAvailabilityView } from '@/modules/catalog/trip-availability-view';
import { CmsGalleryManager } from '@/modules/website-content/cms-gallery-manager';
import { CmsNavigationManager } from '@/modules/website-content/cms-navigation-manager';
import { CmsTeamDirectoryManager } from '@/modules/team/cms-team-directory-manager';
import { CatalogPricingManagementView } from '@/modules/catalog/pricing-management-view';
import { SystemBackupView } from '@/modules/system-backup/view';
import { BookingManagementView } from '@/modules/booking/management-view';
import { PaymentAttemptManagementView } from '@/modules/booking/payment-attempt-management-view';
import { PaymentReadView } from '@/modules/booking/payment-read-view';
import { RefundManagementView } from '@/modules/booking/refund-management-view';
import { ParticipantPaymentReminderView } from '@/modules/booking/participant-payment-reminder-view';
import { ParticipantManagementView } from '@/modules/booking/participant-management-view';
import { WhatsAppSettingsView } from '@/modules/whatsapp/settings-view';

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
    title: 'Kelola Trip',
    description: 'Buat, edit, preview, review, dan publish konten Trip.',
    emptyMessage: 'Belum ada Trip.',
  },
  'trip-availability': {
    title: 'Trip Availability',
    description: 'Kelola status operasional Trip ON/OFF.',
    emptyMessage: 'Belum ada Trip.',
  },
  access: {
    title: 'Hak akses Admin',
    description: 'Atur permission granular untuk setiap akun Admin.',
    emptyMessage: 'Belum ada akun Admin.',
  },
  audit: {
    title: 'Audit Log',
    description: 'Riwayat tindakan akun Owner dan Admin yang terotorisasi.',
    emptyMessage: 'Belum ada event audit.',
  },
  refunds: {
    title: 'Refund',
    description: 'Kelola keputusan dan payout Refund peserta dengan bukti transfer restricted.',
    emptyMessage: 'Belum ada Refund.',
  },
  participants: {
    title: 'Participants',
    description: 'Daftar dan detail operasional peserta dari Booking terkonfirmasi.',
    emptyMessage: 'Belum ada peserta terkonfirmasi.',
  },
  'payment-reminders': {
    title: 'Pengingat Pelunasan H-7',
    description: 'Daftar peserta DP dengan sisa pembayaran pada jendela H-7 sampai H-3.',
    emptyMessage: 'Tidak ada peserta yang perlu diingatkan.',
  },
  payments: {
    title: 'Pembayaran',
    description: 'Pantau PaymentAttempt dan rekonsiliasi status Midtrans.',
    emptyMessage: 'Belum ada PaymentAttempt.',
  },
  finance: {
    title: 'Finance',
    description:
      'No sample payment or finance totals are shown. Values must come from backend records.',
    emptyMessage: 'Data finance belum terhubung.',
  },
  navigation: {
    title: 'Navigasi website',
    description: 'Kelola daftar Header dan Footer yang datar.',
    emptyMessage: 'Menu navigasi belum tersedia.',
  },
  gallery: {
    title: 'Gallery',
    description: 'Kelola album dan foto sumber CMS untuk publikasi melalui revisi Page.',
    emptyMessage: 'Belum ada album Gallery.',
  },
  media: {
    title: 'Media Library',
    description: 'Kelola aset gambar CMS dan status pemindaian.',
    emptyMessage: 'Belum ada aset media.',
  },
  content: {
    title: 'Konten website',
    description: 'Pengelolaan halaman HOME, ABOUT, dan CONTACT melalui revisi CMS.',
    emptyMessage: 'Halaman CMS belum tersedia.',
  },
  cms: {
    title: 'CMS Website',
    description: 'Pengelolaan FAQ dan halaman kebijakan.',
    emptyMessage: 'Konten CMS belum tersedia.',
  },
  'system-backup': {
    title: 'Backup & Pemulihan',
    description: 'Buat dan unduh recovery bundle terenkripsi untuk database dan media.',
    emptyMessage: 'Belum ada backup.',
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
  const apiMode = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  if (sectionKey === 'content') return <CmsLandingPageEditor />;
  if (apiMode && sectionKey === 'bookings') return <BookingManagementView />;
  if (apiMode && sectionKey === 'payments')
    return (
      <>
        <PaymentAttemptManagementView />
        <PaymentReadView />
      </>
    );
  if (apiMode && sectionKey === 'payment-reminders') return <ParticipantPaymentReminderView />;
  if (apiMode && sectionKey === 'participants') return <ParticipantManagementView />;
  if (apiMode && sectionKey === 'refunds') return <RefundManagementView />;
  if (apiMode && sectionKey === 'media') return <CmsMediaLibrary />;
  if (apiMode && sectionKey === 'gallery') return <CmsGalleryManager />;
  if (apiMode && sectionKey === 'navigation') return <CmsNavigationManager />;
  if (apiMode && sectionKey === 'team') return <CmsTeamDirectoryManager />;
  if (sectionKey === 'cms') return <CmsContentEditor />;
  if (apiMode && sectionKey === 'settings') return <WhatsAppSettingsView />;
  if (apiMode && sectionKey === 'destinations') return <CatalogSourceManagementView />;
  if (apiMode && sectionKey === 'schedules') return <DepartureManagementView />;
  if (apiMode && sectionKey === 'finance') return <FinanceWorkspaceView />;
  if (apiMode && sectionKey === 'audit') return <AuditLogView />;
  if (apiMode && sectionKey === 'system-backup') return <SystemBackupView />;
  if (apiMode && sectionKey === 'access') return <AdminAccessView />;
  if (apiMode && sectionKey === 'trips') return <TripManagementView />;
  if (apiMode && sectionKey === 'trip-availability') return <TripAvailabilityView />;
  if (apiMode && sectionKey === 'packages') return <CatalogPricingManagementView />;
  if (!apiMode && sectionKey === 'packages') return <PackageManagementView />;
  if (!apiMode && sectionKey === 'destinations') return <DestinationManagementView />;
  if (apiMode && sectionKey === 'destinations') {
    return (
      <DashboardPreviewTable
        section={{
          title: 'Destinasi',
          description: 'Kelola sumber destinasi dan kategori pengalaman dari backend.',
          emptyMessage: 'Belum ada data dari backend.',
        }}
        rows={[]}
      />
    );
  }

  const baseSection = sections[sectionKey as keyof typeof sections];
  const section = apiMode
    ? {
        ...baseSection,
        title: sectionKey === 'team' ? 'Tim dan crew' : baseSection.title,
        description:
          sectionKey === 'team'
            ? 'Profil terpublikasi dibaca dari backend. Pengelolaan draft dan publikasi belum tersedia di UI.'
            : 'API domain ini belum tersedia. Tidak ada data simulasi yang ditampilkan.',
        emptyMessage: 'Belum ada data backend untuk ditampilkan.',
      }
    : baseSection;
  const rows = await getDashboardPreviewRows(sectionKey);

  return <DashboardPreviewTable section={section} rows={rows} />;
}
