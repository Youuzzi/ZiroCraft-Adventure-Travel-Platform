'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Search, UserRound } from 'lucide-react';
import { demoTeamCategories } from '@/features/team/team-model';
import type { DemoTeamCategory, DemoTeamProfile } from '@/features/team/team-model';
type TeamSummary = { totalMembers?: number; totalTrips?: number; averageRating?: number };

export function TeamDirectoryPreview({
  profiles: demoTeamProfiles,
  title = 'Pendamping untuk setiap langkah perjalanan.',
  intro = 'Perjalanan didukung oleh peran operasional yang disesuaikan dengan kebutuhan rute dan rombongan. Tim akan menjelaskan susunan pendamping untuk setiap rencana perjalanan.',
  summary,
}: {
  profiles: DemoTeamProfile[];
  title?: string;
  intro?: string;
  summary?: TeamSummary;
}) {
  const [activeCategory, setActiveCategory] = useState<DemoTeamCategory>('Semua');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;
  const categories = useMemo(
    () =>
      demoTeamCategories.filter(
        (category) =>
          category === 'Semua' ||
          demoTeamProfiles.some((profile) => profile.operationalRoles.includes(category)),
      ),
    [demoTeamProfiles],
  );

  const filteredProfiles = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');

    return demoTeamProfiles.filter((profile) => {
      const matchesCategory =
        activeCategory === 'Semua' || profile.operationalRoles.includes(activeCategory);
      const matchesQuery =
        normalizedQuery.length === 0 ||
        `${profile.name} ${profile.operationalRoles.join(' ')} ${profile.organizationalRoles.join(' ')} ${profile.skills.join(' ')}`
          .toLocaleLowerCase('id-ID')
          .includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, demoTeamProfiles, query]);
  const totalPages = Math.max(1, Math.ceil(filteredProfiles.length / pageSize));
  const visibleProfiles = useMemo(
    () => filteredProfiles.slice((page - 1) * pageSize, page * pageSize),
    [filteredProfiles, page],
  );

  return (
    <section aria-labelledby="team-directory-heading" className="bg-surface-muted">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid gap-6 border-b border-slate-300 pb-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="text-sm font-medium text-forest">Tim perjalanan</p>
            <h2
              id="team-directory-heading"
              className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl"
            >
              {title}
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-ink-secondary">{intro}</p>
            {summary &&
            (summary.totalMembers !== undefined ||
              summary.totalTrips !== undefined ||
              summary.averageRating !== undefined) ? (
              <dl className="mt-6 grid max-w-2xl grid-cols-3 gap-3 border-y border-slate-300 py-4">
                {summary.totalMembers !== undefined ? (
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-ink-muted">Anggota</dt>
                    <dd className="mt-1 font-editorial text-2xl text-ink">
                      {summary.totalMembers}
                    </dd>
                  </div>
                ) : null}
                {summary.totalTrips !== undefined ? (
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-ink-muted">
                      Perjalanan
                    </dt>
                    <dd className="mt-1 font-editorial text-2xl text-ink">{summary.totalTrips}</dd>
                  </div>
                ) : null}
                {summary.averageRating !== undefined ? (
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-ink-muted">Rating</dt>
                    <dd className="mt-1 font-editorial text-2xl text-ink">
                      {summary.averageRating.toFixed(1)} / 5
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </div>
          <label className="relative block w-full lg:w-72">
            <span className="sr-only">Cari anggota tim berdasarkan nama, peran, atau keahlian</span>
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Cari tim atau keahlian"
              className="min-h-11 w-full border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            />
          </label>
        </div>

        <div
          className="flex gap-2 overflow-x-auto py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
          role="group"
          aria-label="Filter kategori tim"
        >
          {categories.map((category) => {
            const isActive = category === activeCategory;

            return (
              <button
                key={category}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setActiveCategory(category);
                  setPage(1);
                }}
                className={`min-h-10 shrink-0 border px-4 text-sm font-medium transition-colors duration-fast ease-travel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  isActive
                    ? 'border-ink bg-ink text-white'
                    : 'border-slate-300 bg-transparent text-ink-secondary hover:border-ink hover:text-ink'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        <p className="sr-only" aria-live="polite">
          Menampilkan {filteredProfiles.length} anggota tim.
        </p>
        {filteredProfiles.length > 0 ? (
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {visibleProfiles.map((profile) => (
              <article key={profile.id} className="min-w-0 border-t border-slate-300 pt-4">
                <div className="relative flex aspect-[4/5] flex-col items-center justify-center bg-surface text-center text-ink-muted">
                  {profile.portraitUrl ? (
                    <img
                      src={profile.portraitUrl}
                      alt={profile.name}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <>
                      <UserRound size={42} strokeWidth={1.2} aria-hidden="true" />
                      <p className="mt-4 max-w-[12ch] text-xs font-medium leading-5">
                        Foto anggota tim
                      </p>
                    </>
                  )}
                  <span
                    data-profile-status={profile.status}
                    className="absolute left-3 top-3 border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold tracking-wide text-ink"
                  >
                    {profile.status === 'DEMO' ? 'SAMPLE' : 'PUBLISHED'}
                  </span>
                </div>
                <p className="mt-4 text-xs font-medium text-forest">
                  {profile.operationalRoles.join(' · ')}
                </p>
                <h3 className="mt-1 font-editorial text-2xl leading-tight text-ink">
                  {profile.name}
                </h3>
                <p className="mt-3 text-xs leading-5 text-ink-secondary">{profile.description}</p>
                {(profile.experienceStartYear !== undefined ||
                  profile.experienceLabel ||
                  profile.tripCount !== undefined ||
                  profile.ratingValue !== undefined) && (
                  <ul className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs text-ink-secondary">
                    {profile.experienceStartYear !== undefined && (
                      <li>Berpengalaman sejak {profile.experienceStartYear}</li>
                    )}
                    {profile.experienceStartYear === undefined && profile.experienceLabel && (
                      <li>{profile.experienceLabel}</li>
                    )}
                    {profile.tripCount !== undefined && <li>{profile.tripCount} perjalanan</li>}
                    {profile.ratingValue !== undefined && (
                      <li>
                        {profile.ratingValue.toFixed(1)} / 5
                        {profile.reviewCount !== undefined
                          ? ` · ${profile.reviewCount} ulasan`
                          : ''}
                      </li>
                    )}
                  </ul>
                )}
                <Link
                  href={`/team/${profile.slug}`}
                  className="mt-4 inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-ink underline decoration-border underline-offset-4 hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Lihat profil <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <p className="border-y border-slate-300 py-8 text-sm text-ink-secondary">
            <span className="mx-auto block max-w-xl text-center">
              Belum ada profil anggota tim yang dipublikasikan.
            </span>
          </p>
        )}
        {filteredProfiles.length > pageSize ? (
          <nav
            className="mt-8 flex items-center justify-center gap-4"
            aria-label="Pagination direktori tim"
          >
            <button
              type="button"
              className="min-h-10 border border-slate-300 px-4 text-sm disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Sebelumnya
            </button>
            <span className="text-xs text-ink-secondary">
              Halaman {Math.min(page, totalPages)} dari {totalPages}
            </span>
            <button
              type="button"
              className="min-h-10 border border-slate-300 px-4 text-sm disabled:opacity-40"
              disabled={page >= totalPages}
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            >
              Berikutnya
            </button>
          </nav>
        ) : null}
      </div>
    </section>
  );
}
