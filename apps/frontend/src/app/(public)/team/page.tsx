import { TeamDirectory } from '@/features/team/team-directory';

export const dynamic = 'force-dynamic';

export default function TeamPage() {
  return (
    <main id="main-content">
      <TeamDirectory />
    </main>
  );
}
