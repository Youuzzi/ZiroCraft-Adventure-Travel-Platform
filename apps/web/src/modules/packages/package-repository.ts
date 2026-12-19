import type { TravelPackage } from '@/features/packages/package-model';

export interface PackageRepository {
  getAll(): Promise<TravelPackage[]>;
  getBySlug(slug: string): Promise<TravelPackage | null>;
}
