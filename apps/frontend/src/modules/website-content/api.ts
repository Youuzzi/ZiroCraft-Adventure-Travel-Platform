import { apiRequest } from '@/lib/api/client';
import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import {
  defaultHomepageHeroContent,
  type HomepageHeroContent,
  type PublicSiteHeaderConfiguration,
  type PublicSiteFooterConfiguration,
} from '@/features/website-content/website-content-model';
import type { WebsiteContentRepository } from '@/features/website-content/website-content-repository';

type HomePageResponse = { data: { content: { hero: { title: string; subtitle?: string; body?: string } } } };
type PublicSiteResponse = { data: PublicSiteHeaderConfiguration };
type PublicSiteFooterResponse = { data: PublicSiteFooterConfiguration };

/** Reads published CMS projections only; draft editing remains unavailable until its UI is wired. */
export class ApiWebsiteContentRepository implements WebsiteContentRepository {
  async getHomepageHero(): Promise<HomepageHeroContent> {
    const page = await apiRequest<HomePageResponse>('/public/pages/home');
    return {
      eyebrow: page.data.content.hero.subtitle?.trim() || defaultHomepageHeroContent.eyebrow,
      heading: page.data.content.hero.title,
      description: page.data.content.hero.body?.trim() || defaultHomepageHeroContent.description,
    };
  }

  async getPublicSiteHeaderConfiguration(): Promise<PublicSiteHeaderConfiguration> {
    const response = await apiRequest<PublicSiteResponse>('/public/site');
    return response.data;
  }

  async getPublicSiteFooterConfiguration(): Promise<PublicSiteFooterConfiguration> {
    const response = await apiRequest<PublicSiteFooterResponse>('/public/site');
    return response.data;
  }

  async saveHomepageHero(): Promise<void> {
    throw new BackendContractUnavailableError('homepage CMS editor');
  }
}
