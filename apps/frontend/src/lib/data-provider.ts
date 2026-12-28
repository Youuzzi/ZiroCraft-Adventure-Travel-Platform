import { ApiDestinationRepository } from '@/modules/destinations/api';
import { MockDestinationRepository } from '@/features/destinations/mock-destination-repository';
import type { DestinationRepository } from '@/features/destinations/destination-repository';
import type { DestinationManagementRepository } from '@/features/destinations/destination-management-repository';
import { ApiPackageRepository } from '@/modules/packages/api';
import { MockPackageRepository } from '@/features/packages/mock-package-repository';
import type { PackageRepository } from '@/features/packages/package-repository';
import type { PackageManagementRepository } from '@/features/packages/package-management-repository';
import { ApiTeamRepository } from '@/modules/team/api';
import { MockTeamRepository } from '@/features/team/mock-team-repository';
import type { TeamRepository } from '@/features/team/team-repository';
import { ApiWebsiteContentRepository } from '@/modules/website-content/api';
import { MockWebsiteContentRepository } from '@/features/website-content/mock-website-content-repository';
import type { WebsiteContentRepository } from '@/features/website-content/website-content-repository';

export type DataRepositories = {
  destinations: DestinationRepository;
  destinationManagement: DestinationManagementRepository;
  packages: PackageRepository;
  packageManagement: PackageManagementRepository;
  team: TeamRepository;
  websiteContent: WebsiteContentRepository;
};

let repositories: DataRepositories | undefined;

/** Select every domain adapter in one place so pages never branch on API/mock mode. */
export function getDataRepositories(): DataRepositories {
  if (repositories) return repositories;

  const useApi = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  if (process.env.NODE_ENV === 'production' && !useApi) {
    throw new Error(
      'Production web deployments must set NEXT_PUBLIC_DATA_MODE=api; mock repositories are development-only.',
    );
  }
  if (useApi) {
    const destinations = new ApiDestinationRepository();
    const packages = new ApiPackageRepository();
    repositories = {
      destinations,
      destinationManagement: destinations,
      packages,
      packageManagement: packages,
      team: new ApiTeamRepository(),
      websiteContent: new ApiWebsiteContentRepository(),
    };
  } else {
    const destinations = new MockDestinationRepository();
    const packages = new MockPackageRepository();
    repositories = {
      destinations,
      destinationManagement: destinations,
      packages,
      packageManagement: packages,
      team: new MockTeamRepository(),
      websiteContent: new MockWebsiteContentRepository(),
    };
  }

  return repositories;
}
