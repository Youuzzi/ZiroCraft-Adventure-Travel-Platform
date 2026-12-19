import {
  BackendContractUnavailableError,
  type DestinationRepository,
} from '@/features/destinations/destination-repository';
import type { DestinationRecord } from '@/features/destinations/destination-model';
import type { DestinationManagementRepository } from '@/features/destinations/destination-management-repository';
import type { ManagedDestination } from '@/features/destinations/destination-cms-model';

/** Waiting for a verified OpenAPI catalog operation and DTO mapping. */
export class ApiDestinationRepository
  implements DestinationRepository, DestinationManagementRepository
{
  async getAll(): Promise<DestinationRecord[]> {
    throw new BackendContractUnavailableError('destination catalog');
  }

  async getBySlug(): Promise<DestinationRecord | null> {
    throw new BackendContractUnavailableError('destination detail');
  }

  async getAllForManagement(): Promise<ManagedDestination[]> {
    throw new BackendContractUnavailableError('destination CMS');
  }

  async save(): Promise<void> {
    throw new BackendContractUnavailableError('destination CMS');
  }

  async remove(): Promise<void> {
    throw new BackendContractUnavailableError('destination CMS');
  }
}
