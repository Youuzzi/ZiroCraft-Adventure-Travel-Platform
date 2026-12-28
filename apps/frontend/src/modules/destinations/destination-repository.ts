import type { PublicDestinationRecord } from '@/features/destinations/destination-model';
export interface DestinationRepository {
  getAll(): Promise<PublicDestinationRecord[]>;
  getBySlug(slug: string): Promise<PublicDestinationRecord | null>;
}
