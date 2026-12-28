'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowRight } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { getDataRepositories } from '@/lib/data-provider';
import { defaultHomepageHeroContent } from '@/features/website-content/website-content-model';
import { getWebsiteContentChangeEvent } from '@/features/website-content/mock-website-content-repository';
import type { HomepageHeroContent } from '@/features/website-content/website-content-model';

type CmsHeroCopy = { title: string; subtitle?: string; body?: string };

export function HomepageHeroCopy({ cmsHero }: { cmsHero?: CmsHeroCopy }) {
  const [content, setContent] = useState<HomepageHeroContent>(() =>
    cmsHero
      ? {
          ...defaultHomepageHeroContent,
          heading: cmsHero.title,
          description: cmsHero.body || cmsHero.subtitle || defaultHomepageHeroContent.description,
        }
      : defaultHomepageHeroContent,
  );

  useEffect(() => {
    if (cmsHero) return;
    let active = true;
    const repository = getDataRepositories().websiteContent;

    async function refresh() {
      try {
        const nextContent = await repository.getHomepageHero();
        if (active) setContent(nextContent);
      } catch {
        // Keep the bundled copy visible while an API content contract is unavailable.
      }
    }

    const refreshOnMockSave = () => void refresh();
    void refresh();
    window.addEventListener(getWebsiteContentChangeEvent(), refreshOnMockSave);
    window.addEventListener('storage', refreshOnMockSave);

    return () => {
      active = false;
      window.removeEventListener(getWebsiteContentChangeEvent(), refreshOnMockSave);
      window.removeEventListener('storage', refreshOnMockSave);
    };
  }, [cmsHero]);

  return (
    <div className="max-w-[44rem]">
      <p className="mb-5 text-sm font-medium text-forest">{content.eyebrow}</p>
      <h1
        id="home-heading"
        className="max-w-[12ch] font-editorial text-5xl font-normal leading-[1.04] tracking-[-0.03em] text-ink sm:text-6xl lg:text-7xl"
      >
        {content.heading}
      </h1>
      <p className="mt-6 max-w-xl text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
        {content.description}
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link href="/destinations" className={buttonStyles({ size: 'lg' })}>
          Jelajahi destinasi
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link href="/packages" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
          Lihat paket wisata
        </Link>
      </div>
      <a
        href="#about"
        className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-ink-secondary transition-colors duration-fast ease-travel hover:text-ink sm:mt-12"
      >
        Kenali cara kami merencanakan perjalanan
        <ArrowDownRight size={16} aria-hidden="true" />
      </a>
    </div>
  );
}
