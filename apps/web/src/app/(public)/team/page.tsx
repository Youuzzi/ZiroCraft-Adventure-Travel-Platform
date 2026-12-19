import { TeamDirectory } from '@/features/team/team-directory';

const roleDimensions = [
  {
    number: '01',
    label: 'Posisi organisasi',
    examples: 'Owner · Founder · Director · Manager · Admin',
    note: 'Dapat dikonfigurasi sesuai struktur organisasi.',
  },
  {
    number: '02',
    label: 'Peran operasional',
    examples: 'Guide · Asisten · Porter · Dokumenter',
    note: 'Seseorang dapat menjalankan lebih dari satu peran.',
  },
  {
    number: '03',
    label: 'Keahlian dan spesialisasi',
    examples:
      'Mountain Guide · First Aid · Basic SAR · Technical Climbing · Photography · Videography · Logistics · Keahlian lain',
    note: 'Sertifikasi dan pengalaman hanya ditampilkan jika terverifikasi.',
  },
];

export const dynamic = 'force-dynamic';

export default function TeamPage() {
  return (
    <main id="main-content">
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20 lg:py-24">
        <div className="grid gap-8 lg:grid-cols-[1fr_0.65fr] lg:items-end lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Tim perjalanan</p>
            <h1 className="mt-4 max-w-3xl font-editorial text-5xl font-normal leading-[1.04] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Kenali orang dan keahlian di balik perjalanan.
            </h1>
          </div>
          <p className="max-w-xl text-base leading-7 text-ink-secondary lg:pb-2 sm:text-lg sm:leading-8">
            Pendamping perjalanan dapat menjalankan peran operasional dan memiliki spesialisasi yang
            berbeda. Susunan tim disesuaikan dengan karakter rute dan kebutuhan rombongan.
          </p>
        </div>
      </section>

      <TeamDirectory />

      <section className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 max-w-2xl">
            <p className="text-sm font-medium text-forest">Struktur profil</p>
            <h2 className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Posisi, tugas, dan keahlian tetap terpisah.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              Satu anggota dapat memiliki beberapa posisi organisasi dan peran operasional. Detail
              pribadi dan kompetensi hanya akan ditampilkan dari data yang telah diverifikasi.
            </p>
          </div>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {roleDimensions.map((dimension) => (
              <article
                key={dimension.number}
                className="grid gap-3 py-5 sm:grid-cols-[48px_1fr] sm:gap-5"
              >
                <span className="font-editorial text-lg text-accent-ink">{dimension.number}</span>
                <div>
                  <h3 className="text-base font-semibold text-ink">{dimension.label}</h3>
                  <p className="mt-2 text-sm leading-6 text-forest">{dimension.examples}</p>
                  <p className="mt-2 text-xs leading-5 text-ink-muted">{dimension.note}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
