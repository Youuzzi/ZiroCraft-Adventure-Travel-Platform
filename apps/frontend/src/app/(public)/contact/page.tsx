import { notFound } from 'next/navigation';
import { EditorialPhoto } from '@/components/editorial-photo';
import { ContactMessageForm } from '@/modules/website-content/contact-message-form';
import { getWhatsAppNumber } from '@/lib/contact-channels';
import {
  getPublishedContentPage,
  getPublishedPageMedia,
} from '@/modules/website-content/public-page-content';
import { visualAssets } from '@/lib/visual-assets';

const fallback = {
  title: 'Mulai percakapan tentang rencana perjalanan.',
  intro:
    'Tanyakan detail perjalanan dengan menyertakan rencana yang sudah kamu pilih. Jika kanal WhatsApp resmi telah diatur, pesan dapat disiapkan untuk dikirim ke NUN ADVENTURE.',
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message = '' } = await searchParams;
  const cmsPage = await getPublishedContentPage('contact');
  if (cmsPage.templateKey !== 'CONTACT') notFound();
  const content = {
    title: cmsPage.content.title ?? fallback.title,
    intro: cmsPage.content.intro ?? fallback.intro,
  };
  const sectionMedia = getPublishedPageMedia(cmsPage, 'SECTION_IMAGE');
  return (
    <main id="main-content">
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:py-20">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-forest">Hubungi NUN ADVENTURE</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl">
            {content.title}
          </h1>
          <p className="mt-5 whitespace-pre-line text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            {content.intro}
          </p>
        </div>
        <div className="mt-9 grid items-start gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <EditorialPhoto
            {...(sectionMedia
              ? {
                  src: sectionMedia.url,
                  alt: sectionMedia.altText ?? content.title,
                  caption: sectionMedia.caption ?? content.title,
                }
              : visualAssets.planning)}
            unoptimized={Boolean(sectionMedia)}
            frameClassName="aspect-[4/3]"
            sizes="(min-width: 1024px) 42vw, 100vw"
          />
          <ContactMessageForm initialMessage={message} whatsappNumber={getWhatsAppNumber()} />
        </div>
      </section>
    </main>
  );
}
