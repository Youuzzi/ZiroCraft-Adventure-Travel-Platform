import { apiRequest } from '@/lib/api/client';

export type PublicCmsPage = {
  slug: string;
  templateKey: 'FAQ' | 'POLICY';
  revisionId: string;
  content: {
    title: string;
    intro?: string;
    lastUpdated?: string;
    sections?: { heading: string; body: string }[];
  };
};

export type PublicFaq = {
  question: string;
  answer: string;
  category: string | null;
};

type PublicPageResponse = { data: PublicCmsPage };
type PublicSiteResponse = {
  data: {
    faqs: PublicFaq[];
  };
};

export async function getPublishedPage(slug: string): Promise<PublicCmsPage> {
  const response = await apiRequest<PublicPageResponse>(`/public/pages/${slug}`);
  return response.data;
}

export async function getPublishedFaq(): Promise<PublicFaq[]> {
  const response = await apiRequest<PublicSiteResponse>('/public/site');
  return response.data.faqs;
}
