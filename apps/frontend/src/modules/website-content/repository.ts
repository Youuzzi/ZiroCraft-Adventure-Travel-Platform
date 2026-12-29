import type {
  HomepageHeroContent,
  PublicSiteHeaderConfiguration,
  PublicSiteFooterConfiguration,
} from '@/features/website-content/website-content-model';

export interface WebsiteContentRepository {
  getHomepageHero(): Promise<HomepageHeroContent>;
  getPublicSiteHeaderConfiguration(): Promise<PublicSiteHeaderConfiguration>;
  getPublicSiteFooterConfiguration(): Promise<PublicSiteFooterConfiguration>;
  saveHomepageHero(content: HomepageHeroContent): Promise<void>;
}
