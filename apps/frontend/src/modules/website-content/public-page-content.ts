import { apiRequest } from '@/lib/api/client';

export type PublicCmsContentPage = {
  slug: string;
  templateKey: 'HOME' | 'ABOUT' | 'CONTACT';
  revisionId: string;
  media: {
    url: string;
    usageRole: 'HERO' | 'SECTION_IMAGE' | 'GALLERY_IMAGE' | 'OG_IMAGE';
    altText: string | null;
    caption: string | null;
    sortOrder: number;
  }[];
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
export async function getPublishedContentPage(
  slug: 'home' | 'about' | 'contact' | 'gallery',
): Promise<PublicCmsContentPage> {
  const response = await apiRequest<PublicPageResponse>('/public/pages/' + slug);
  return response.data;
}
/** Returns the first published media reference for a fixed CMS usage role. */
export function getPublishedPageMedia(
  page: PublicCmsContentPage | null,
  usageRole: 'HERO' | 'SECTION_IMAGE' | 'GALLERY_IMAGE' | 'OG_IMAGE',
) {
  return page?.media.find((item) => item.usageRole === usageRole) ?? null;
}

/** Returns all published media references for a repeatable CMS usage role in backend order. */
export function getPublishedPageMediaList(
  page: PublicCmsContentPage | null,
  usageRole: 'HERO' | 'SECTION_IMAGE' | 'GALLERY_IMAGE' | 'OG_IMAGE',
) {
  return (
    page?.media
      .filter((item) => item.usageRole === usageRole)
      .sort((a, b) => a.sortOrder - b.sortOrder) ?? []
  );
}
