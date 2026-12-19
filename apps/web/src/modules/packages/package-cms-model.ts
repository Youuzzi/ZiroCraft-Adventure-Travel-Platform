import type { TravelPackage } from '@/features/packages/package-model';

export type CmsPublicationStatus = 'DRAFT' | 'PUBLISHED';

export type ManagedPackage = {
  package: TravelPackage;
  isActive: boolean;
  publicationStatus: CmsPublicationStatus;
  sortOrder: number;
  isPopular: boolean;
};

export type ManagedPackageInput = Omit<ManagedPackage, 'package'> & {
  package: TravelPackage;
};
