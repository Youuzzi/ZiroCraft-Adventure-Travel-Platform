import { PackageCatalogInteractive } from '@/modules/packages/package-catalog-interactive';
import { getPackageRepository } from '@/modules/packages/package-provider';
import type { TripExperience, TripType } from '@/modules/catalog/trip-taxonomy';

export async function PackageCategoryCatalog({
  tripType,
  experience,
}: {
  tripType: TripType;
  experience: TripExperience;
}) {
  const experienceSlug = experience.toLowerCase().replaceAll('_', '-');
  const products = (await getPackageRepository().getAll()).filter(
    (product) =>
      product.participationType === (tripType === 'OPEN' ? 'OPEN_TRIP' : 'PRIVATE_TRIP') &&
      product.experienceCategories.some((category) => category.slug === experienceSlug),
  );
  return <PackageCatalogInteractive products={products} />;
}
