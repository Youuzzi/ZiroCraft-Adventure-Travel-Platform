import { TeamDirectoryPreview } from '@/features/team/team-directory-preview';
import { getTeamRepository } from '@/features/team/team-provider';

export async function TeamDirectory() {
  const profiles = await getTeamRepository().getAll();
  return <TeamDirectoryPreview profiles={profiles} />;
}
