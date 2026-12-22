import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowDownRight, ArrowRight, Camera } from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { buttonStyles } from '@/components/ui/button';
import { visualAssets } from '@/lib/visual-assets';
import { ApiError } from '@/lib/api/client';
import { getPublishedContentPage, getPublishedPageMediaList } from '@/modules/website-content/public-page-content';

const gallery = [
  {
    ...visualAssets.destinationLandscape,
    title: 'Lanskap dan jalur',
    className: 'md:col-span-7',
    frameClassName: 'aspect-[5/4] sm:aspect-[1.48/1]',
  },
  {
    ...visualAssets.campsiteNight,
    title: 'Malam di alam terbuka',
    className: 'md:col-span-5 md:pt-20',
    frameClassName: 'aspect-[4/3] sm:aspect-[1.13/1]',
  },
  {
    ...visualAssets.dayHike,
    title: 'Langkah bersama',
    className: 'md:col-span-5',
    frameClassName: 'aspect-[4/3] sm:aspect-[1.1/1]',
  },
  {
    ...visualAssets.campsiteWoodland,
    title: 'Tempat untuk berhenti sejenak',
    className: 'md:col-span-7 md:pt-24',
    frameClassName: 'aspect-[5/4] sm:aspect-[1.48/1]',
  },
  {
    ...visualAssets.footwear,
    title: 'Bekal perjalanan',
    className: 'md:col-span-4',
    frameClassName: 'aspect-[4/3]',
  },
  {
    ...visualAssets.documentation,
    title: 'Menyimpan cerita perjalanan',
    className: 'md:col-span-4 md:pt-12',
    frameClassName: 'aspect-[4/3]',
  },
  {
    ...visualAssets.roadTrip,
    title: 'Perjalanan menuju alam',
    className: 'md:col-span-4 md:pt-24',
    frameClassName: 'aspect-[4/3]',
  },
  {
    ...visualAssets.planning,
    title: 'Rencana yang matang',
    className: 'md:col-span-6',
    frameClassName: 'aspect-[5/4] sm:aspect-[1.4/1]',
  },
  {
    ...visualAssets.travelJournal,
    title: 'Catatan sebelum berangkat',
    className: 'md:col-span-6 md:pt-20',
    frameClassName: 'aspect-[5/4] sm:aspect-[1.4/1]',
  },
];

const galleryLayouts = [
  ['md:col-span-7', 'aspect-[5/4] sm:aspect-[1.48/1]'],
  ['md:col-span-5 md:pt-20', 'aspect-[4/3] sm:aspect-[1.13/1]'],
  ['md:col-span-5', 'aspect-[4/3] sm:aspect-[1.1/1]'],
  ['md:col-span-7 md:pt-24', 'aspect-[5/4] sm:aspect-[1.48/1]'],
  ['md:col-span-4', 'aspect-[4/3]'],
  ['md:col-span-4 md:pt-12', 'aspect-[4/3]'],
  ['md:col-span-4 md:pt-24', 'aspect-[4/3]'],
  ['md:col-span-6', 'aspect-[5/4] sm:aspect-[1.4/1]'],
  ['md:col-span-6 md:pt-20', 'aspect-[5/4] sm:aspect-[1.4/1]'],
] as const;

export default async function GalleryPage() {
  const apiMode = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  let pageTitle = 'Ada banyak cara untuk dekat dengan alam.';
  let pageSubtitle = 'Jurnal visual';
  let pageIntro = 'Lanskap, perjalanan, dan persiapan kecil yang membuat pengalaman di alam terasa berarti. Jelajahi inspirasi visual untuk merencanakan perjalanan berikutnya.';
  let sectionTitle = 'Lanskap, langkah, dan jeda.';
  let sectionIntro = 'Kumpulan foto perjalanan NUN ADVENTURE yang dipilih dan diterbitkan melalui revisi CMS.';
  let displayGallery = gallery;

  if (apiMode) {
    let page: Awaited<ReturnType<typeof getPublishedContentPage>>;
    try {
      page = await getPublishedContentPage('gallery');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    }
    if (page.templateKey !== 'HOME') notFound();
    pageTitle = page.content.hero.title;
    pageSubtitle = page.content.hero.subtitle ?? '';
    pageIntro = page.content.hero.body ?? '';
    sectionTitle = page.content.story?.heading ?? sectionTitle;
    sectionIntro = page.content.story?.body ?? '';
    const cmsGallery = getPublishedPageMediaList(page, 'GALLERY_IMAGE');
    displayGallery = cmsGallery.map((item, index) => {
      const layout = galleryLayouts[index % galleryLayouts.length];
      const caption = item.caption?.trim() || item.altText?.trim() || 'Dokumentasi perjalanan NUN ADVENTURE';
      return {
        src: item.url,
        alt: item.altText?.trim() || caption,
        caption,
        title: caption,
        className: layout[0],
        frameClassName: layout[1],
        unoptimized: true,
      };
    });
  }

  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:items-end lg:gap-16 lg:py-24">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-forest">
            <Camera size={16} aria-hidden="true" /> {pageSubtitle || 'Jurnal visual'}
          </p>
          <h1 className="mt-5 max-w-2xl font-editorial text-5xl font-normal leading-[1.04] tracking-tight text-ink sm:text-6xl lg:text-7xl">
            {pageTitle}
          </h1>
        </div>
        <div className="max-w-xl lg:justify-self-end">
          <p className="text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">{pageIntro}</p>
          <a href="#visual-journal" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-forest">
            Lihat jurnal visual <ArrowDownRight size={16} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section
        id="visual-journal"
        aria-label="Kumpulan foto inspirasi perjalanan"
        className="border-y border-slate-200 bg-surface px-5 py-12 sm:px-8 sm:py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex flex-col gap-3 border-b border-slate-300 pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-forest">INSPIRASI PERJALANAN</p>
              <h2 className="mt-2 font-editorial text-3xl font-normal text-ink sm:text-4xl">{sectionTitle}</h2>
              {sectionIntro ? <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-secondary">{sectionIntro}</p> : null}
            </div>
          </div>

          {displayGallery.length ? <div className="grid gap-x-6 gap-y-10 md:grid-cols-12 md:gap-y-14">
            {displayGallery.map((photo, index) => (
              <article key={photo.src} className={photo.className}>
                <EditorialPhoto
                  {...photo}
                  className="h-full"
                  frameClassName={photo.frameClassName}
                  sizes="(min-width: 768px) 50vw, 100vw"
                  unoptimized={'unoptimized' in photo ? photo.unoptimized : false}
                />
                <div className="mt-3 flex items-center justify-between gap-4">
                  <h3 className="font-editorial text-xl text-ink">{photo.title}</h3>
                  <span className="text-xs tabular-nums text-ink-muted">{String(index + 1).padStart(2, '0')}</span>
                </div>
              </article>
            ))}
          </div> : <p className="border-t border-slate-300 py-8 text-sm text-ink-secondary">Belum ada foto galeri yang diterbitkan. Silakan kunjungi kembali setelah NUN ADVENTURE memublikasikan foto terbaru.</p>}
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-12 sm:px-8 sm:py-16 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-forest">Rencanakan perjalanan</p>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">
            Kenali destinasi dan pilih pengalaman alam yang ingin Anda jelajahi.
          </p>
        </div>
        <Link href="/destinations" className={buttonStyles({ className: 'shrink-0' })}>
          Temukan destinasi <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
