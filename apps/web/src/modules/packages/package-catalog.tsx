import { PackageCatalogInteractive } from '@/features/packages/package-catalog-interactive';
import { getPackageRepository } from '@/features/packages/package-provider';

export async function PackageCatalog() {
  const packages = await getPackageRepository().getAll();
  return <PackageCatalogInteractive packages={packages} />;
}
