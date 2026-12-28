import type { ManagedPackage, ManagedPackageInput } from '@/features/packages/package-cms-model';

export interface PackageManagementRepository {
  getAllForManagement(): Promise<ManagedPackage[]>;
  save(record: ManagedPackageInput): Promise<void>;
  remove(id: string): Promise<void>;
}
