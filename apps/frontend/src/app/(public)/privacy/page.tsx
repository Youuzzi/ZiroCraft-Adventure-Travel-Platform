import { notFound } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { PolicyStatusPage } from '@/modules/website-content/policy-status-page';
import { getPublishedPage } from '@/modules/website-content/public-legal-content';

export const dynamic = 'force-dynamic';

export default async function PrivacyPage() {
  let page: Awaited<ReturnType<typeof getPublishedPage>>;
  try {
    page = await getPublishedPage('privacy');
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  if (page.templateKey !== 'POLICY' || !page.content.sections) notFound();

  return (
    <PolicyStatusPage
      document={{
        title: page.content.title,
        description: page.content.intro,
        lastUpdated: page.content.lastUpdated,
        sections: page.content.sections,
      }}
    />
  );
}
