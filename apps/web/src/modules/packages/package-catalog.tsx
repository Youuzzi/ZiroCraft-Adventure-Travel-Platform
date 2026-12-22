import { PackageCatalogInteractive } from '@/features/packages/package-catalog-interactive';
import { getPackageRepository } from '@/features/packages/package-provider';

export async function PackageCatalog() {
  let products: import('@/modules/packages/public-travel-product-model').PublicTravelProductSummary[] = [];
  let initialLoadError = false;
  try {
    products = await getPackageRepository().getAll();
  } catch {
    initialLoadError = true;
  }
  return <PackageCatalogInteractive products={products} initialLoadError={initialLoadError} />;
}
