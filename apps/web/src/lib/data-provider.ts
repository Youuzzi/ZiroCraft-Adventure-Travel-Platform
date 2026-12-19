import { ApiDestinationRepository } from '@/features/destinations/api-destination-repository';
import { MockDestinationRepository } from '@/features/destinations/mock-destination-repository';
import type { DestinationRepository } from '@/features/destinations/destination-repository';
import type { DestinationManagementRepository } from '@/features/destinations/destination-management-repository';
import { ApiPackageRepository } from '@/features/packages/api-package-repository';
import { MockPackageRepository } from '@/features/packages/mock-package-repository';
import type { PackageRepository } from '@/features/packages/package-repository';
import type { PackageManagementRepository } from '@/features/packages/package-management-repository';
import { ApiTeamRepository } from '@/features/team/api-team-repository';
import { MockTeamRepository } from '@/features/team/mock-team-repository';
import type { TeamRepository } from '@/features/team/team-repository';
import { ApiBlogRepository } from '@/features/blog/api-blog-repository';
import { MockBlogRepository } from '@/features/blog/mock-blog-repository';
import type { BlogRepository } from '@/features/blog/blog-repository';
import { ApiWebsiteContentRepository } from '@/features/website-content/api-website-content-repository';
import { MockWebsiteContentRepository } from '@/features/website-content/mock-website-content-repository';
import type { WebsiteContentRepository } from '@/features/website-content/website-content-repository';

export type DataRepositories = {
  destinations: DestinationRepository;
  destinationManagement: DestinationManagementRepository;
  packages: PackageRepository;
  packageManagement: PackageManagementRepository;
  team: TeamRepository;
  blog: BlogRepository;
  websiteContent: WebsiteContentRepository;
};

let repositories: DataRepositories | undefined;

/** Select every domain adapter in one place so pages never branch on API/mock mode. */
export function getDataRepositories(): DataRepositories {
  if (repositories) return repositories;

  const useApi = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  if (useApi) {
    const destinations = new ApiDestinationRepository();
    const packages = new ApiPackageRepository();
    repositories = {
      destinations,
      destinationManagement: destinations,
      packages,
      packageManagement: packages,
      team: new ApiTeamRepository(),
      blog: new ApiBlogRepository(),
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
      blog: new MockBlogRepository(),
      websiteContent: new MockWebsiteContentRepository(),
    };
  }

  return repositories;
}
