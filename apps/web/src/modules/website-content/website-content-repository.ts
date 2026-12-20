import type { HomepageHeroContent, PublicSiteHeaderConfiguration } from '@/features/website-content/website-content-model';

export interface WebsiteContentRepository {
  getHomepageHero(): Promise<HomepageHeroContent>;
  getPublicSiteHeaderConfiguration(): Promise<PublicSiteHeaderConfiguration>;
  saveHomepageHero(content: HomepageHeroContent): Promise<void>;
}
