import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { buttonStyles } from '@/components/ui/button';
import type { VisualAsset } from '@/lib/visual-assets';

export type SupportingServiceConfig = {
  eyebrow: string;
  title: string;
  description: string;
  image: VisualAsset;
  inquiry: string;
  considerations: { title: string; description: string }[];
};

export function SupportingServicePage({ service }: { service: SupportingServiceConfig }) {
  const inquiryHref = `/contact?message=${encodeURIComponent(service.inquiry)}`;

  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl items-center gap-9 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1fr_0.9fr] lg:gap-16 lg:py-20">
        <EditorialPhoto
          {...service.image}
          frameClassName="aspect-[4/3] sm:aspect-[1.2/1]"
          sizes="(min-width: 1024px) 52vw, 100vw"
          priority
        />
        <div className="max-w-2xl lg:justify-self-end">
          <p className="text-sm font-medium text-forest">{service.eyebrow}</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] tracking-tight text-ink sm:text-6xl">
            {service.title}
          </h1>
          <p className="mt-5 text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
            {service.description}
          </p>
          <Link href={inquiryHref} className={buttonStyles({ className: 'mt-7' })}>
            Siapkan pertanyaan <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-surface px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-16">
          <div>
            <p className="text-sm font-medium text-forest">Rencana kebutuhan</p>
            <h2 className="mt-3 font-editorial text-3xl leading-tight text-ink sm:text-4xl">
              Detail yang membantu menyusun pilihan.
            </h2>
            <p className="mt-4 text-sm leading-6 text-ink-secondary">
              Pertimbangkan hal-hal ini agar kebutuhanmu lebih mudah dipahami saat informasi layanan
              tersedia.
            </p>
          </div>
          <ol className="divide-y divide-slate-200 border-y border-slate-300">
            {service.considerations.map((item, index) => (
              <li key={item.title} className="grid gap-3 py-5 sm:grid-cols-[36px_1fr]">
                <span className="font-editorial text-lg text-accent-ink">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Check size={15} className="text-forest" aria-hidden="true" /> {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-ink-secondary">{item.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-10 sm:px-8 sm:py-12 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm leading-6 text-ink-secondary">
          Untuk membahas kebutuhan layanan ini, sampaikan rencana dan detail perjalanan kepada tim
          NUN ADVENTURE.
        </p>
        <Link
          href="/packages"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-forest hover:text-ink"
        >
          Kembali ke paket perjalanan <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
