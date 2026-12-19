import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import type { DestinationRecord } from '@/features/destinations/destination-model';
import type { DestinationManagementRepository } from '@/features/destinations/destination-management-repository';
import type { ManagedDestination } from '@/features/destinations/destination-cms-model';
import type { DestinationRepository } from '@/features/destinations/destination-repository';

/**
 * Catalog read/write routes are not implemented in the current backend runtime.
 * Return empty public collections rather than exposing mock fixtures in API mode.
 */
export class ApiDestinationRepository
  implements DestinationRepository, DestinationManagementRepository
{
  async getAll(): Promise<DestinationRecord[]> {
    return [];
  }

  async getBySlug(): Promise<DestinationRecord | null> {
    return null;
  }

  async getAllForManagement(): Promise<ManagedDestination[]> {
    return [];
  }

  async save(): Promise<void> {
    throw new BackendContractUnavailableError('destination management');
  }

  async remove(): Promise<void> {
    throw new BackendContractUnavailableError('destination management');
  }
}
