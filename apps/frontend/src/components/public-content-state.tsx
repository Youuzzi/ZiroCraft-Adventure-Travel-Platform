import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { EditorialPhoto } from '@/components/editorial-photo';
import { buttonStyles } from '@/components/ui/button';
import type { VisualAsset } from '@/lib/visual-assets';

type PublicContentStateProps = {
  eyebrow: string;
  title: string;
  description: string;
  context: string;
  returnHref?: string;
  returnLabel?: string;
  image?: VisualAsset;
};

export function PublicContentState({
  eyebrow,
  title,
  description,
  context,
  returnHref = '/',
  returnLabel = 'Kembali ke beranda',
  image,
}: PublicContentStateProps) {
  return (
    <section className="mx-auto grid min-h-[55vh] max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1fr_0.8fr] lg:items-end lg:gap-20">
      <div>
        <p className="text-sm font-medium text-forest">{eyebrow}</p>
        <h1 className="mt-4 max-w-3xl font-editorial text-5xl font-normal leading-[1.04] tracking-tight text-ink sm:text-6xl">
          {title}
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
          {description}
        </p>
      </div>
      <div className="border-l border-accent pl-6 sm:pl-8 lg:mb-2">
        <p className="text-sm leading-6 text-ink-secondary">{context}</p>
        <Link
          href={returnHref}
          className={buttonStyles({ variant: 'secondary', className: 'mt-6' })}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {returnLabel}
        </Link>
        {image ? (
          <EditorialPhoto
            {...image}
            className="mt-8"
            frameClassName="aspect-[4/3]"
            sizes="(min-width: 1024px) 40vw, 100vw"
          />
        ) : null}
      </div>
    </section>
  );
}
