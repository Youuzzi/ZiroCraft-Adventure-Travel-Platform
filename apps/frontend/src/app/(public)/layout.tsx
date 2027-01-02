import type { ReactNode } from 'react';
import { PublicSiteFooter } from '@/components/public-site-footer';
import { PublicSiteHeader } from '@/components/public-site-header';
import { SkipLink } from '@/components/skip-link';

export default function PublicLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <SkipLink />
      <PublicSiteHeader />
      {children}
      <PublicSiteFooter />
    </>
  );
}
