import type { HomepageHeroContent } from '@/features/website-content/website-content-model';

export interface WebsiteContentRepository {
  getHomepageHero(): Promise<HomepageHeroContent>;
  saveHomepageHero(content: HomepageHeroContent): Promise<void>;
}
