import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import type { TravelPackage } from '@/features/packages/package-model';
import type { PackageRepository } from '@/features/packages/package-repository';
import type { PackageManagementRepository } from '@/features/packages/package-management-repository';
import type { ManagedPackage, ManagedPackageInput } from '@/features/packages/package-cms-model';

/** Package and TravelProduct routes are not implemented in the current backend runtime. */
export class ApiPackageRepository implements PackageRepository, PackageManagementRepository {
  async getAll(): Promise<TravelPackage[]> {
    return [];
  }

  async getBySlug(): Promise<TravelPackage | null> {
    return null;
  }

  async getAllForManagement(): Promise<ManagedPackage[]> {
    return [];
  }

  async save(_record: ManagedPackageInput): Promise<void> {
    throw new BackendContractUnavailableError('package management');
  }

  async remove(): Promise<void> {
    throw new BackendContractUnavailableError('package management');
  }
}
