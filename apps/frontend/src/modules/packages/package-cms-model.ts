import type { TravelPackage } from '@/modules/packages/package-model';
import type { CmsPublicationStatus } from '@/lib/cms';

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
