import {
  defaultHomepageHeroContent,
  defaultPublicSiteHeaderConfiguration,
  defaultPublicSiteFooterConfiguration,
} from '@/features/website-content/website-content-model';
import type {
  HomepageHeroContent,
  PublicSiteHeaderConfiguration,
  PublicSiteFooterConfiguration,
} from '@/features/website-content/website-content-model';
import type { WebsiteContentRepository } from '@/features/website-content/website-content-repository';

const storageKey = 'nun-adventure:mock:homepage-hero:v1';
const changeEvent = 'nun-adventure:mock-content-changed';

function isHomepageHeroContent(value: unknown): value is HomepageHeroContent {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return ['eyebrow', 'heading', 'description'].every(
    (field) => typeof candidate[field] === 'string',
  );
}

export class MockWebsiteContentRepository implements WebsiteContentRepository {
  async getHomepageHero(): Promise<HomepageHeroContent> {
    if (typeof window === 'undefined') return defaultHomepageHeroContent;
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (!stored) return defaultHomepageHeroContent;
      const parsed: unknown = JSON.parse(stored);
      return isHomepageHeroContent(parsed) ? parsed : defaultHomepageHeroContent;
    } catch {
      return defaultHomepageHeroContent;
    }
  }

  async getPublicSiteHeaderConfiguration(): Promise<PublicSiteHeaderConfiguration> {
    return defaultPublicSiteHeaderConfiguration;
  }

  async getPublicSiteFooterConfiguration(): Promise<PublicSiteFooterConfiguration> {
    return defaultPublicSiteFooterConfiguration;
  }

  async saveHomepageHero(content: HomepageHeroContent): Promise<void> {
    if (typeof window === 'undefined')
      throw new Error('Penyimpanan konten lokal hanya tersedia di browser.');
    window.localStorage.setItem(storageKey, JSON.stringify(content));
    window.dispatchEvent(new Event(changeEvent));
  }
}

export function getWebsiteContentChangeEvent(): string {
  return changeEvent;
}
