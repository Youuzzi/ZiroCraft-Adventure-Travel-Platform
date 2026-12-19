import { EditorialPhoto } from '@/components/editorial-photo';
import { ContactMessageDemoForm } from '@/features/travel/contact-message-demo-form';
import { getWhatsAppNumber } from '@/lib/contact-channels';
import { visualAssets } from '@/lib/visual-assets';

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message = '' } = await searchParams;

  return (
    <main id="main-content">
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:py-20">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-forest">Hubungi NUN ADVENTURE</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl">
            Mulai percakapan tentang rencana perjalanan.
          </h1>
          <p className="mt-5 text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            Tanyakan detail perjalanan dengan menyertakan rencana yang sudah kamu pilih. Jika kanal
            WhatsApp resmi telah diatur, pesan dapat disiapkan untuk dikirim ke NUN ADVENTURE.
          </p>
        </div>
        <div className="mt-9 grid items-start gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <EditorialPhoto
            {...visualAssets.planning}
            frameClassName="aspect-[4/3]"
            sizes="(min-width: 1024px) 42vw, 100vw"
          />
          <ContactMessageDemoForm initialMessage={message} whatsappNumber={getWhatsAppNumber()} />
        </div>
      </section>
    </main>
  );
}
