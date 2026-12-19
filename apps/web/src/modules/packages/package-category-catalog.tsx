import { PackageCatalogInteractive } from '@/features/packages/package-catalog-interactive';
import { getPackageRepository } from '@/features/packages/package-provider';
import type { TripExperience, TripType } from '@/features/travel/trip-taxonomy';

export async function PackageCategoryCatalog({
  tripType,
  experience,
}: {
  tripType: TripType;
  experience: TripExperience;
}) {
  const packages = (await getPackageRepository().getAll()).filter(
    (tripPackage) => tripPackage.tripType === tripType && tripPackage.experience === experience,
  );
  return <PackageCatalogInteractive packages={packages} />;
}
