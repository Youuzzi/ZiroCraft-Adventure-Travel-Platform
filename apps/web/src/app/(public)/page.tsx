import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  ContactRound,
  HelpCircle,
  ShieldCheck,
} from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { EditorialPhoto } from '@/components/editorial-photo';
import { FeaturedDestinationList } from '@/features/destinations/featured-destination-list';
import { PackagePathways } from '@/features/packages/package-pathways';
import { HomepageHeroCopy } from '@/features/website-content/homepage-hero-copy';
import { visualAssets } from '@/lib/visual-assets';
import { getPublishedContentPage, getPublishedPageMedia } from '@/modules/website-content/public-page-content';

const highlights = [
  {
    number: '01',
    icon: Compass,
    title: 'Titik perjalanan',
    description: 'Meeting point dan informasi keberangkatan perlu jelas sebelum memilih.',
  },
  {
    number: '02',
    icon: CalendarDays,
    title: 'Rute dan durasi',
    description: 'Itinerary dan perkiraan waktu mengikuti karakter serta kondisi destinasi.',
  },
  {
    number: '03',
    icon: ShieldCheck,
    title: 'Persiapan dan keselamatan',
    description: 'Kebutuhan fisik, perlengkapan, dan informasi keselamatan harus spesifik.',
  },
];

const supportingPages = [
  { title: 'Tentang NUN ADVENTURE', href: '/about', icon: Compass },
  { title: 'Pertanyaan umum', href: '/faq', icon: HelpCircle },
  { title: 'Hubungi kami', href: '/contact', icon: ContactRound },
];

export default async function HomePage() {
  let cmsPage = null;
  try {
    const published = await getPublishedContentPage('home');
    if (published.templateKey === 'HOME') cmsPage = published;
  } catch {
    // Keep the bundled homepage experience available when CMS delivery is unavailable.
  }
  const heroMedia = getPublishedPageMedia(cmsPage, 'HERO');
  const cmsHero = cmsPage?.content.hero;
  return (
    <main id="main-content">
      <section
        aria-labelledby="home-heading"
        className="relative isolate min-h-[calc(100svh-4.5rem)] overflow-hidden bg-black sm:min-h-[720px] lg:min-h-[min(780px,calc(100svh-4.5rem))]"
      >
        <EditorialPhoto
          {...(heroMedia ? { src: heroMedia.url, alt: heroMedia.altText ?? cmsHero?.title ?? 'Gambar utama NUN ADVENTURE', caption: heroMedia.caption ?? 'NUN ADVENTURE' } : visualAssets.homeHero)}
          unoptimized={Boolean(heroMedia)}
          className="absolute inset-0 z-0 h-full"
          frameClassName="absolute inset-0"
          imageClassName="object-[center_47%]"
          captionClassName="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-5 pb-4 pt-12 text-white/90 sm:px-8"
          captionOnDark
          priority
          sizes="100vw"
        />
        <div aria-hidden="true" className="home-hero-scrim absolute inset-0 z-[1]" />
        <div className="relative z-10 mx-auto flex min-h-[calc(100svh-4.5rem)] max-w-7xl items-center px-5 pb-20 pt-12 sm:min-h-[720px] sm:px-8 sm:pb-28 sm:pt-16 lg:min-h-[min(780px,calc(100svh-4.5rem))]">
          <HomepageHeroCopy cmsHero={cmsHero} />
        </div>
      </section>

      <FeaturedDestinationList />

      <section id="about" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Mengenal NUN ADVENTURE</p>
            <h2 className="mt-4 max-w-lg font-editorial text-4xl font-normal leading-tight tracking-tight text-ink sm:text-5xl">
              Perjalanan dimulai dari rasa ingin tahu.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-ink-secondary">
              NUN ADVENTURE mengajakmu mengenali alam, memahami karakter tujuan, lalu merencanakan
              langkah dengan informasi yang jelas. Setiap perjalanan punya ritme dan kebutuhan yang
              berbeda.
            </p>
          </div>
          <div className="grid gap-6 border-l border-accent pl-5 sm:grid-cols-3 sm:gap-8 sm:pl-7">
            <div>
              <p className="font-editorial text-xl text-ink">Kenali alam</p>
              <p className="mt-2 text-sm leading-6 text-ink-secondary">
                Temukan tujuan dan karakter perjalanan yang menarik perhatianmu.
              </p>
            </div>
            <div>
              <p className="font-editorial text-xl text-ink">Rencanakan dengan cermat</p>
              <p className="mt-2 text-sm leading-6 text-ink-secondary">
                Pahami informasi penting sebelum menentukan langkah berikutnya.
              </p>
            </div>
            <div>
              <p className="font-editorial text-xl text-ink">Berangkat dengan siap</p>
              <p className="mt-2 text-sm leading-6 text-ink-secondary">
                Pilihan perjalanan mengikuti kebutuhan dan kesiapan setiap destinasi.
              </p>
            </div>
          </div>
        </div>
      </section>

      <PackagePathways />

      <section
        aria-labelledby="journey-story-heading"
        className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16"
      >
        <EditorialPhoto
          {...visualAssets.documentation}
          frameClassName="aspect-[4/3] sm:aspect-[5/4]"
          imageClassName="object-[center_54%]"
          sizes="(min-width: 1024px) 46vw, 100vw"
        />
        <div className="max-w-xl lg:justify-self-end">
          <p className="text-sm font-medium text-forest">Catatan dari jalur</p>
          <h2
            id="journey-story-heading"
            className="mt-3 font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl lg:text-5xl"
          >
            Pemandangan hanyalah awal dari cerita perjalanan.
          </h2>
          <p className="mt-5 text-base leading-7 text-ink-secondary">
            Ada langkah yang ditempuh, jeda untuk memperhatikan sekitar, dan pengalaman yang dibawa
            pulang. Setiap destinasi punya ritme sendiri—kenali karakternya sebelum menentukan
            perjalanan.
          </p>
          <Link
            href="/destinations"
            className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink underline decoration-border underline-offset-4 transition-colors duration-fast ease-travel hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Temukan inspirasi destinasi
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div>
            <p className="text-sm font-medium text-forest">Sebelum memilih perjalanan</p>
            <h2 className="mt-3 max-w-xl font-editorial text-3xl font-normal leading-tight text-ink sm:text-4xl">
              Detail yang tepat membantu kamu memilih dengan tenang.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-6 text-ink-secondary sm:text-base sm:leading-7">
              Kenali rute, titik keberangkatan, durasi, perlengkapan, dan kebutuhan keselamatan
              sebelum menentukan perjalanan.
            </p>
          </div>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {highlights.map(({ number, icon: Icon, title, description }) => (
              <article key={number} className="grid gap-4 py-5 sm:grid-cols-[40px_24px_1fr]">
                <span className="font-editorial text-lg text-accent-ink">{number}</span>
                <Icon size={18} strokeWidth={1.6} className="text-forest" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-ink">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-ink-secondary">{description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-surface px-5 py-12 sm:px-8 sm:py-14">
        <div className="mx-auto grid max-w-7xl gap-6 sm:grid-cols-[0.8fr_1.2fr] sm:items-center sm:gap-12">
          <div>
            <p className="text-sm font-medium text-forest">Jelajahi lebih jauh</p>
            <h2 className="mt-2 font-editorial text-2xl font-normal leading-tight text-ink sm:text-3xl">
              Kenali orang, cerita, dan informasi perjalanan.
            </h2>
          </div>
          <nav aria-label="Informasi perjalanan" className="grid sm:grid-cols-2">
            {supportingPages.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                className="group flex min-h-16 items-center justify-between gap-4 border-t border-slate-200 py-3 text-sm font-medium text-ink transition-colors duration-fast ease-travel hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:mr-5"
              >
                <span className="flex items-center gap-3">
                  <page.icon size={17} aria-hidden="true" className="shrink-0 text-forest" />
                  {page.title}
                </span>
                <ArrowRight size={15} aria-hidden="true" className="shrink-0" />
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <section id="contact" className="bg-brand-700 text-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 px-5 py-14 sm:px-8 sm:py-16 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-accent">Langkah berikutnya</p>
            <h2 className="mt-3 font-editorial text-4xl font-normal leading-tight tracking-tight sm:text-5xl">
              Temukan perjalanan yang ingin kamu kenali lebih jauh.
            </h2>
            <p className="mt-4 text-sm leading-7 text-white/75 sm:text-base">
              Jelajahi katalog destinasi dan paket wisata NUN ADVENTURE.
            </p>
          </div>
          <Link
            href="/packages"
            className={buttonStyles({
              variant: 'secondary',
              size: 'lg',
              className: 'self-start border-transparent lg:self-auto',
            })}
          >
            Lihat paket wisata
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
