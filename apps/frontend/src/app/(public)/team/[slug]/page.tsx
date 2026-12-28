import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BadgeCheck, BriefcaseBusiness, UserRound } from 'lucide-react';
import { getTeamRepository } from '@/features/team/team-provider';

type TeamMemberPageProps = { params: Promise<{ slug: string }> };

export const dynamic = 'force-dynamic';

export default async function TeamMemberPage({ params }: TeamMemberPageProps) {
  const { slug } = await params;
  const member = await getTeamRepository().getBySlug(slug);
  if (!member) notFound();

  const sections = [
    {
      title: member.status === 'DEMO' ? 'Posisi organisasi · SAMPLE' : 'Posisi organisasi',
      icon: BriefcaseBusiness,
      values: member.organizationalRoles,
    },
    {
      title: member.status === 'DEMO' ? 'Peran operasional · SAMPLE' : 'Peran operasional',
      icon: UserRound,
      values: member.operationalRoles,
    },
    {
      title: member.status === 'DEMO' ? 'Keahlian · SAMPLE' : 'Keahlian dan spesialisasi',
      icon: BadgeCheck,
      values: member.skills,
    },
  ];

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <Link
        href="/team"
        className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-ink-secondary hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Kembali ke tim
      </Link>
      <section className="mt-8 grid gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
        <div className="relative flex aspect-[4/5] flex-col items-center justify-center overflow-hidden bg-surface-muted text-ink-muted">
          {member.portraitUrl ? (
            <img
              src={member.portraitUrl}
              alt={member.name}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <>
              <UserRound size={54} strokeWidth={1.2} aria-hidden="true" />
              <p className="mt-4 text-sm">Potret belum tersedia</p>
            </>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold text-forest">
            {member.status === 'DEMO'
              ? 'Profil DEMO · bukan anggota terverifikasi'
              : 'Profil tim NUN ADVENTURE'}
          </p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-tight text-ink sm:text-6xl">
            {member.name}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-ink-secondary">
            {member.description}
          </p>
          {member.cta ? (
            <a
              href={member.cta.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-forest px-6 text-sm font-semibold text-white transition hover:bg-forest-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {member.cta.label}
            </a>
          ) : null}
          <div className="mt-8 divide-y divide-slate-200 border-y border-slate-300">
            {sections.map(({ title, icon: Icon, values }) => (
              <div key={title} className="grid gap-3 py-5 sm:grid-cols-[220px_1fr] sm:items-start">
                <div className="flex items-center gap-2 text-sm font-medium text-ink">
                  <Icon size={17} className="text-forest" aria-hidden="true" /> {title}
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-secondary">
                  {values.length ? (
                    values.map((value) => <li key={value}>{value}</li>)
                  ) : (
                    <li>Belum ada informasi yang ditampilkan</li>
                  )}
                </ul>
              </div>
            ))}
            <div className="grid gap-3 py-5 sm:grid-cols-[220px_1fr] sm:items-start">
              <p className="text-sm font-medium text-ink">Kredensial & sertifikasi</p>
              <p className="text-sm leading-6 text-ink-secondary">
                {member.certifications.length
                  ? member.certifications.join(' · ')
                  : 'Belum ada kredensial yang ditampilkan.'}
              </p>
            </div>
          </div>
          <p className="mt-6 border-l-2 border-accent pl-3 text-xs leading-5 text-ink-secondary">
            Preferensi anggota tim bukan jaminan penugasan. Availability dan penempatan crew belum
            terhubung ke sistem operasional.
          </p>
        </div>
      </section>
      {member.galleryUrls?.length ? (
        <section className="mt-14">
          <p className="eyebrow">Momen perjalanan</p>
          <h2 className="mt-3 font-editorial text-3xl text-ink">Galeri tim</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {member.galleryUrls.map((url, index) => (
              <img
                key={url}
                src={url}
                alt={`Dokumentasi ${member.name} ${index + 1}`}
                loading="lazy"
                className="aspect-[4/5] w-full object-cover"
              />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
