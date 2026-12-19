import Link from 'next/link';
import { ArrowRight, Compass, Footprints, ShieldCheck } from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { buttonStyles } from '@/components/ui/button';
import { visualAssets } from '@/lib/visual-assets';

const principles = [
  {
    number: '01',
    icon: Compass,
    title: 'Kenali tujuan',
    description:
      'Setiap tempat memiliki karakter rute, cuaca, durasi, dan kebutuhan yang berbeda. Informasi itu perlu terlihat sebelum seseorang memilih perjalanan.',
  },
  {
    number: '02',
    icon: Footprints,
    title: 'Pahami bentuk perjalanan',
    description:
      'Open Trip dan Private Trip menjelaskan cara berangkat. Camping dan One Day Trip menjelaskan pengalaman di jalur.',
  },
  {
    number: '03',
    icon: ShieldCheck,
    title: 'Rencanakan dengan terbuka',
    description:
      'Harga, jadwal, kapasitas, keselamatan, dan layanan perlu bersumber dari informasi yang sudah ditinjau, bukan asumsi.',
  },
];

export default function AboutPage() {
  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-20">
        <div className="max-w-xl">
          <p className="text-sm font-medium text-forest">Tentang NUN ADVENTURE</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl lg:text-7xl">
            Perjalanan dimulai sebelum langkah pertama.
          </h1>
          <p className="mt-6 text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            NUN ADVENTURE — Naluri Negeri Adventure Indonesia — membantu orang mengenali pilihan
            perjalanan alam dan merencanakannya dengan informasi yang lebih jelas.
          </p>
          <Link href="/destinations" className={buttonStyles({ className: 'mt-7' })}>
            Jelajahi destinasi <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <EditorialPhoto
          {...visualAssets.homeHero}
          frameClassName="aspect-[4/3]"
          sizes="(min-width: 1024px) 55vw, 100vw"
        />
      </section>

      <section className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Cara kami memandang perjalanan</p>
            <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
              Alam bukan sekadar titik di peta.
            </h2>
          </div>
          <div className="space-y-5 text-base leading-7 text-ink-secondary">
            <p>
              Tujuan perjalanan perlu dipahami bersama rute dan persiapannya. Durasi, kondisi jalur,
              titik kumpul, perlengkapan, dan kesiapan fisik membantu calon peserta menilai apakah
              sebuah rencana sesuai dengan kebutuhannya.
            </p>
            <p>
              Karena itu, katalog NUN ADVENTURE memisahkan format keberangkatan dari jenis
              pengalaman. Seseorang dapat membandingkan Open Trip atau Private Trip, lalu memahami
              apakah produk yang tersedia berupa Camping atau One Day Trip.
            </p>
            <p>
              Setiap rencana perjalanan dimulai dengan percakapan tentang tujuan, waktu, kesiapan
              peserta, dan bentuk dukungan yang dibutuhkan. Tim NUN ADVENTURE membantu menyusun
              pilihan yang sesuai dengan kebutuhan rombongan.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-forest">Prinsip informasi</p>
          <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
            Pilihan yang jelas membantu rencana tumbuh dengan baik.
          </h2>
        </div>
        <div className="mt-8 divide-y divide-slate-200 border-y border-slate-300">
          {principles.map(({ number, icon: Icon, title, description }) => (
            <article key={number} className="grid gap-4 py-5 sm:grid-cols-[40px_24px_1fr] sm:gap-5">
              <span className="font-editorial text-lg text-accent-ink">{number}</span>
              <Icon size={18} className="mt-1 text-forest" aria-hidden="true" />
              <div>
                <h3 className="font-editorial text-2xl text-ink">{title}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">{description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="border-t border-slate-200 bg-brand-700 px-5 py-12 text-white sm:px-8 sm:py-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-accent">Mulai dari rasa ingin tahu</p>
            <h2 className="mt-2 max-w-2xl font-editorial text-3xl leading-tight sm:text-4xl">
              Temukan tempat yang ingin kamu kenali lebih dekat.
            </h2>
          </div>
          <Link href="/packages" className={buttonStyles({ variant: 'secondary' })}>
            Lihat format perjalanan <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
