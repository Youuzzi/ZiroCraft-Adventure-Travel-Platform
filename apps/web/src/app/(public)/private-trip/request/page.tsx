import { PrivateTripRequestForm } from '@/features/packages/private-trip-request-form';
import { getTeamRepository } from '@/features/team/team-provider';
import { getWhatsAppNumber } from '@/lib/contact-channels';

export default async function PrivateTripRequestPage() {
  const profiles = await getTeamRepository().getAll();
  const crewOptions = profiles.map((profile) => ({
    slug: profile.slug,
    name: profile.name,
    roles: profile.operationalRoles,
  }));

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-4xl">
        <p className="text-sm font-medium text-forest">Custom Private Trip</p>
        <h1 className="mt-4 max-w-3xl font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl">
          Mulai dari rencana rombonganmu.
        </h1>
        <p className="mt-5 mb-8 max-w-2xl text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
          Susun kebutuhan perjalanan untuk rombonganmu, tinjau ringkasannya, lalu teruskan melalui
          WhatsApp jika kanal resmi sudah dikonfigurasi. Permintaan belum menjadi booking.
        </p>
        <PrivateTripRequestForm crewOptions={crewOptions} whatsappNumber={getWhatsAppNumber()} />
      </div>
    </main>
  );
}
