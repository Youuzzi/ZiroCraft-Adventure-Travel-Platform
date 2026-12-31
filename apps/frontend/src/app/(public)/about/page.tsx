import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Compass, Footprints, ShieldCheck } from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { buttonStyles } from '@/components/ui/button';
import {
  getPublishedContentPage,
  getPublishedPageMedia,
} from '@/modules/website-content/public-page-content';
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

const fallback = {
  title: 'Tentang NUN ADVENTURE',
  subtitle: 'Teman merencanakan perjalanan alam',
  body: 'NUN ADVENTURE menghadirkan informasi dan pilihan perjalanan alam melalui Open Trip, Private Trip, Camping, dan One Day Trip resmi.',
  storyHeading: 'Perjalanan dimulai dari persiapan yang baik',
  storyBody:
    'Kami percaya setiap perjalanan perlu dipahami sebelum dijalani. Karena itu, informasi destinasi, jadwal, paket, titik pertemuan, dan persyaratan perjalanan disajikan agar calon peserta dapat menentukan pilihan dengan lebih jelas. Kondisi alam dan akses lokasi dapat berubah; selalu periksa informasi terbaru sebelum keberangkatan.',
};

export default async function AboutPage() {
  const cmsPage = await getPublishedContentPage('about');
  if (cmsPage.templateKey !== 'ABOUT') notFound();
  const content =
    cmsPage.content.hero && cmsPage.content.story
      ? {
          title: cmsPage.content.hero.title,
          subtitle: cmsPage.content.hero.subtitle ?? fallback.subtitle,
          body: cmsPage.content.hero.body ?? fallback.body,
          storyHeading: cmsPage.content.story.heading,
          storyBody: cmsPage.content.story.body,
        }
      : fallback;
  const heroMedia = getPublishedPageMedia(cmsPage, 'HERO');
  const sectionMedia = getPublishedPageMedia(cmsPage, 'SECTION_IMAGE');
  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-20">
        <div className="max-w-xl">
          <p className="text-sm font-medium text-forest">Tentang NUN ADVENTURE</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl lg:text-7xl">
            {content.title}
          </h1>
          <p className="mt-3 text-sm font-medium text-forest">{content.subtitle}</p>
          <p className="mt-6 text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            {content.body}
          </p>
          <Link href="/destinations" className={buttonStyles({ className: 'mt-7' })}>
            Jelajahi destinasi <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <EditorialPhoto
          {...(heroMedia
            ? {
                src: heroMedia.url,
                alt: heroMedia.altText ?? content.title,
                caption: heroMedia.caption ?? content.title,
              }
            : visualAssets.homeHero)}
          unoptimized={Boolean(heroMedia)}
          frameClassName="aspect-[4/3]"
          sizes="(min-width: 1024px) 55vw, 100vw"
        />
      </section>
      <section className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Cara kami memandang perjalanan</p>
            <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
              {content.storyHeading}
            </h2>
          </div>
          <div className="space-y-6">
            {sectionMedia ? (
              <EditorialPhoto
                src={sectionMedia.url}
                alt={sectionMedia.altText ?? content.storyHeading}
                caption={sectionMedia.caption ?? content.storyHeading}
                unoptimized
                frameClassName="aspect-[16/9]"
                sizes="(min-width: 1024px) 60vw, 100vw"
              />
            ) : null}
            <p className="whitespace-pre-line text-base leading-7 text-ink-secondary">
              {content.storyBody}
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
