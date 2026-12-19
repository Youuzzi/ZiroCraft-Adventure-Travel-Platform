import { AcceptInvite } from '@/features/identity/accept-invite';

type InvitePageProps = {
  searchParams: Promise<{ token?: string }>;
};

export default async function InvitePage({ searchParams }: InvitePageProps) {
  const { token = '' } = await searchParams;
  return <AcceptInvite token={token} />;
}
