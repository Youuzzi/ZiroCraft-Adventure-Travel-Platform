import { notFound } from 'next/navigation';
import { TeamDirectoryPreview } from '@/features/team/team-directory-preview';
import { getTeamRepository } from '@/features/team/team-provider';
import { ApiError, apiRequest } from '@/lib/api/client';

type TeamSummary = { totalMembers?: number; totalTrips?: number; averageRating?: number };
type TeamDirectoryPage = {
  data: {
    templateKey: string;
    content: { title?: string; intro?: string; teamSummary?: TeamSummary };
  };
};

const defaultTitle = 'Pendamping untuk setiap langkah perjalanan.';
const defaultIntro =
  'Perjalanan didukung oleh peran operasional yang disesuaikan dengan kebutuhan rute dan rombongan. Tim akan menjelaskan susunan pendamping untuk setiap rencana perjalanan.';

export async function TeamDirectory() {
  let title = defaultTitle;
  let intro = defaultIntro;
  let summary: TeamSummary | undefined;

  if (process.env.NEXT_PUBLIC_DATA_MODE === 'api') {
    let page: TeamDirectoryPage;
    try {
      page = await apiRequest<TeamDirectoryPage>('/public/pages/team');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    }
    if (page.data.templateKey !== 'TEAM_DIRECTORY') notFound();
    title = page.data.content.title?.trim() || title;
    intro = page.data.content.intro?.trim() || intro;
    summary = page.data.content.teamSummary;
  }

  const profiles = await getTeamRepository().getAll();
  return <TeamDirectoryPreview profiles={profiles} title={title} intro={intro} summary={summary} />;
}
