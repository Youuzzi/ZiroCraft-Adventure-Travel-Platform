import { apiRequest } from '@/lib/api/client';

export type PublicCmsContentPage = {
  slug: string;
  templateKey: 'HOME' | 'ABOUT' | 'CONTACT';
  revisionId: string;
  content: {
    title?: string;
    intro?: string;
    hero?: { title: string; subtitle?: string; body?: string };
    story?: { heading: string; body: string };
    highlights?: { title: string; description: string }[];
  };
};

type PublicPageResponse = { data: PublicCmsContentPage };

/** Reads only the currently published CMS revision. */
export async function getPublishedContentPage(slug: 'home' | 'about' | 'contact'): Promise<PublicCmsContentPage> {
  const response = await apiRequest<PublicPageResponse>('/public/pages/' + slug);
  return response.data;
}