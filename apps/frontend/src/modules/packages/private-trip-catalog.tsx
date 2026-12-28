import { PackageCard } from '@/features/packages/package-card';
import { getPackageRepository } from '@/features/packages/package-provider';

export async function PrivateTripCatalog() {
  const products = (await getPackageRepository().getAll()).filter(
    (product) => product.participationType === 'PRIVATE_TRIP',
  );

  return products.length ? (
    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
      {products.map((product) => (
        <PackageCard key={product.id} product={product} />
      ))}
    </div>
  ) : (
    <p className="mt-8 border-t border-slate-200 pt-5 text-sm text-ink-secondary">
      Belum ada produk Private Trip yang dapat ditampilkan.
    </p>
  );
}
