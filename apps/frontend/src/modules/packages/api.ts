import { ApiError, apiRequest } from '@/lib/api/client';
import { BackendContractUnavailableError } from '@/lib/api/errors';
import type { PackageRepository } from '@/modules/packages/package-repository';
import type { PackageManagementRepository } from '@/features/packages/package-management-repository';
import type { ManagedPackage } from '@/features/packages/package-cms-model';
import type {
  PublicTravelProduct,
  PublicTravelProductSummary,
} from '@/modules/packages/public-travel-product-model';

type ApiList<T> = {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    requestId?: string;
  };
};
type ApiItem<T> = { data: T; meta: { requestId?: string } };

/** Public reads use the immutable published TravelProduct revision; management writes stay on their own contracts. */
export class ApiPackageRepository implements PackageRepository, PackageManagementRepository {
  async getAll(): Promise<PublicTravelProductSummary[]> {
    const result = await apiRequest<ApiList<PublicTravelProductSummary>>(
      '/public/travel-products?page=1&pageSize=100',
    );
    return result.data;
  }

  async getBySlug(slug: string): Promise<PublicTravelProduct | null> {
    try {
      const result = await apiRequest<ApiItem<PublicTravelProduct>>(
        `/public/travel-products/${encodeURIComponent(slug)}`,
      );
      return result.data;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  async getAllForManagement(): Promise<ManagedPackage[]> {
    return [];
  }

  async save(): Promise<void> {
    throw new BackendContractUnavailableError('package management');
  }

  async remove(): Promise<void> {
    throw new BackendContractUnavailableError('package management');
  }
}
