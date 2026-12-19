import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import type { HomepageHeroContent } from '@/features/website-content/website-content-model';
import type { WebsiteContentRepository } from '@/features/website-content/website-content-repository';

/** Fails closed until the Core CMS operations and DTO contract are available. */
export class ApiWebsiteContentRepository implements WebsiteContentRepository {
  async getHomepageHero(): Promise<HomepageHeroContent> {
    throw new BackendContractUnavailableError('website content');
  }

  async saveHomepageHero(): Promise<void> {
    throw new BackendContractUnavailableError('website content');
  }
}
