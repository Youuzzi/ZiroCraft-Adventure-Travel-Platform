import { ApiError, apiRequest } from '@/lib/api/client';
import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import {
  defaultHomepageHeroContent,
  defaultPublicSiteHeaderConfiguration,
  type HomepageHeroContent,
  type PublicSiteHeaderConfiguration,
} from '@/features/website-content/website-content-model';
import type { WebsiteContentRepository } from '@/features/website-content/website-content-repository';

type HomePageResponse = { data: { content: { hero: { title: string; subtitle?: string; body?: string } } } };
type PublicSiteResponse = { data: PublicSiteHeaderConfiguration };

/** Reads published CMS projections only; draft editing remains unavailable until its UI is wired. */
export class ApiWebsiteContentRepository implements WebsiteContentRepository {
  async getHomepageHero(): Promise<HomepageHeroContent> {
    try {
      const page = await apiRequest<HomePageResponse>('/public/pages/home');
      return {
        eyebrow: page.data.content.hero.subtitle?.trim() || defaultHomepageHeroContent.eyebrow,
        heading: page.data.content.hero.title,
        description: page.data.content.hero.body?.trim() || defaultHomepageHeroContent.description,
      };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return defaultHomepageHeroContent;
      throw error;
    }
  }

  async getPublicSiteHeaderConfiguration(): Promise<PublicSiteHeaderConfiguration> {
    try {
      const response = await apiRequest<PublicSiteResponse>('/public/site');
      return response.data;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return defaultPublicSiteHeaderConfiguration;
      throw error;
    }
  }

  async saveHomepageHero(): Promise<void> {
    throw new BackendContractUnavailableError('homepage CMS editor');
  }
}
