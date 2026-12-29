import { getDestinationRepository } from '@/features/destinations/destination-provider';
import { getPackageRepository } from '@/features/packages/package-provider';
import { getTeamRepository } from '@/features/team/team-provider';

export type DashboardPreviewRow = {
  id: string;
  primary: string;
  secondary: string;
  status: string;
};

const bookingFixtures = [
  { reference: 'DEMO-BOOKING-001', packageSlug: 'demo-one-day-trip', status: 'Request demo' },
  {
    reference: 'DEMO-BOOKING-002',
    packageSlug: 'demo-private-trip-cikuray',
    status: 'Draft demo',
  },
];

export async function getDashboardPreviewRows(section: string): Promise<DashboardPreviewRow[]> {
  const apiMode = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  if (apiMode && (section === 'bookings' || section === 'customers')) return [];
  if (section === 'packages') {
    return (await getPackageRepository().getAll()).map((tripPackage) => ({
      id: tripPackage.id,
      primary: tripPackage.title,
      secondary: [
        tripPackage.destinations.map((destination) => destination.name).join(', '),
        tripPackage.participationType === 'OPEN_TRIP' ? 'Open Trip' : 'Private Trip',
        tripPackage.experienceCategories.map((category) => category.name).join(', '),
      ]
        .filter(Boolean)
        .join(' · '),
      status: 'SAMPLE',
    }));
  }

  if (section === 'destinations') {
    return (await getDestinationRepository().getAll()).map((destination) => ({
      id: destination.id,
      primary: destination.name,
      secondary: destination.region ?? 'Wilayah belum diatur',
      status: 'SAMPLE',
    }));
  }

  if (section === 'team') {
    return (await getTeamRepository().getAll()).map((member) => ({
      id: member.id,
      primary: member.name,
      secondary: member.operationalRoles.join(' · '),
      status: member.status,
    }));
  }

  if (section === 'bookings') {
    const packages = await getPackageRepository().getAll();
    return bookingFixtures.map((booking) => {
      const linkedPackage = packages.find(
        (tripPackage) => tripPackage.slug === booking.packageSlug,
      );
      return {
        id: booking.reference,
        primary: booking.reference,
        secondary: linkedPackage?.title ?? 'Trip demo tidak tersedia',
        status: booking.status,
      };
    });
  }

  if (section === 'customers') {
    return [
      {
        id: 'DEMO-CUSTOMER-001',
        primary: 'Sample Customer A',
        secondary: 'Kontak tidak dicatat',
        status: 'SAMPLE',
      },
      {
        id: 'DEMO-CUSTOMER-002',
        primary: 'Sample Customer B',
        secondary: 'Kontak tidak dicatat',
        status: 'SAMPLE',
      },
    ];
  }

  return [];
}
