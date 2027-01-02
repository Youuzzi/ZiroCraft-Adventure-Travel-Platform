import { PackageCatalogInteractive } from '@/modules/packages/package-catalog-interactive';
import { getPackageRepository } from '@/modules/packages/package-provider';
import type { PublicTravelProductSummary } from '@/modules/packages/public-travel-product-model';

export async function PackageCatalog() {
  let products: PublicTravelProductSummary[] = [];
  let initialLoadError = false;
  try {
    products = await getPackageRepository().getAll();
  } catch {
    initialLoadError = true;
  }
  return <PackageCatalogInteractive products={products} initialLoadError={initialLoadError} />;
}
