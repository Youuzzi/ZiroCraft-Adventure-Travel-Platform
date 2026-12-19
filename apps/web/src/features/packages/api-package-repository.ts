import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import type { TravelPackage } from '@/features/packages/package-model';
import type { PackageRepository } from '@/features/packages/package-repository';
import type { PackageManagementRepository } from '@/features/packages/package-management-repository';
import type { ManagedPackage } from '@/features/packages/package-cms-model';

/** Waiting for verified package and DTO operations in the backend OpenAPI contract. */
export class ApiPackageRepository implements PackageRepository, PackageManagementRepository {
  async getAll(): Promise<TravelPackage[]> {
    throw new BackendContractUnavailableError('package catalog');
  }

  async getBySlug(): Promise<TravelPackage | null> {
    throw new BackendContractUnavailableError('package detail');
  }

  async getAllForManagement(): Promise<ManagedPackage[]> {
    throw new BackendContractUnavailableError('package CMS');
  }

  async save(): Promise<void> {
    throw new BackendContractUnavailableError('package CMS');
  }

  async remove(): Promise<void> {
    throw new BackendContractUnavailableError('package CMS');
  }
}
