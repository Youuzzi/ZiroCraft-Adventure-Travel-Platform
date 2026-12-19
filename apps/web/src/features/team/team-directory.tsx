import { TeamDirectoryPreview } from '@/features/team/team-directory-preview';
import { getTeamRepository } from '@/features/team/team-provider';
import { ApiError, apiRequest } from '@/lib/api/client';

type TeamDirectoryPage = {
  data: {
    templateKey: string;
    content: { title?: string; intro?: string };
  };
};

const defaultTitle = 'Pendamping untuk setiap langkah perjalanan.';
const defaultIntro =
  'Perjalanan didukung oleh peran operasional yang disesuaikan dengan kebutuhan rute dan rombongan. Tim akan menjelaskan susunan pendamping untuk setiap rencana perjalanan.';

export async function TeamDirectory() {
  const profiles = await getTeamRepository().getAll();
  let title = defaultTitle;
  let intro = defaultIntro;

  if (process.env.NEXT_PUBLIC_DATA_MODE === 'api') {
    try {
      const page = await apiRequest<TeamDirectoryPage>('/public/pages/team');
      if (page.data.templateKey === 'TEAM_DIRECTORY') {
        title = page.data.content.title?.trim() || title;
        intro = page.data.content.intro?.trim() || intro;
      }
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
  }

  return <TeamDirectoryPreview profiles={profiles} title={title} intro={intro} />;
}
