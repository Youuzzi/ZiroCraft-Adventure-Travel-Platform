import type { ManagedDestination } from '@/modules/destinations/destination-cms-model';

export interface DestinationManagementRepository {
  getAllForManagement(): Promise<ManagedDestination[]>;
  save(record: ManagedDestination): Promise<void>;
  remove(id: string): Promise<void>;
}
