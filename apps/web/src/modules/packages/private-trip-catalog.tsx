import { PackageCard } from '@/features/packages/package-card';
import { getPackageRepository } from '@/features/packages/package-provider';

export async function PrivateTripCatalog() {
  const packages = (await getPackageRepository().getAll()).filter(
    (tripPackage) => tripPackage.tripType === 'PRIVATE',
  );

  return packages.length ? (
    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
      {packages.map((tripPackage) => (
        <PackageCard key={tripPackage.id} tripPackage={tripPackage} />
      ))}
    </div>
  ) : (
    <p className="mt-8 border-t border-slate-200 pt-5 text-sm text-ink-secondary">
      Belum ada produk Private Trip yang dapat ditampilkan.
    </p>
  );
}
