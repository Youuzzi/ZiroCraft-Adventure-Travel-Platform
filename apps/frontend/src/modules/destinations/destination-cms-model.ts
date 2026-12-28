import type { DestinationRecord } from '@/modules/destinations/destination-model';
import type { CmsPublicationStatus } from '@/lib/cms';

export type ManagedDestination = {
  destination: DestinationRecord;
  isActive: boolean;
  publicationStatus: CmsPublicationStatus;
  sortOrder: number;
  isPopular: boolean;
};
