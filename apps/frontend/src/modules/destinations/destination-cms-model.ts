import type { DestinationRecord } from '@/features/destinations/destination-model';
import type { CmsPublicationStatus } from '@/features/packages/package-cms-model';

export type ManagedDestination = {
  destination: DestinationRecord;
  isActive: boolean;
  publicationStatus: CmsPublicationStatus;
  sortOrder: number;
  isPopular: boolean;
};
