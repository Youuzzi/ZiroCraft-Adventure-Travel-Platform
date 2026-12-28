'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { NunAdventureLogo } from '@/components/nun-adventure-logo';
import { getDataRepositories } from '@/lib/data-provider';
import type {
  PublicSiteHeaderConfiguration,
  SiteNavigationItem,
} from '@/features/website-content/website-content-model';

function targetHref(item: SiteNavigationItem): string {
  if (item.targetType === 'URL') return item.target;
  if (item.targetType === 'SYSTEM_ROUTE' && item.target === 'TRIP_CATALOG') return '/packages';
  return item.target === 'home' ? '/' : `/${item.target}`;
}
function isExternal(item: SiteNavigationItem): boolean {
  return item.targetType === 'URL';
}
function isCurrentLink(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (/^https?:\/\//.test(href)) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavigationLink({ item, pathname }: { item: SiteNavigationItem; pathname: string }) {
  const href = targetHref(item);
  const active = isCurrentLink(pathname, href);
  const className = `shrink-0 rounded-sm px-1 py-3 text-xs font-medium transition-colors duration-fast ease-travel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-2 sm:text-sm ${active ? 'text-accent' : 'text-white/75 hover:text-white'}`;
  return isExternal(item) ? (
    <a href={href} className={className}>
      {item.label}
    </a>
  ) : (
    <Link href={href} aria-current={active ? 'page' : undefined} className={className}>
      {item.label}
    </Link>
  );
}

export function PublicSiteHeader() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [configuration, setConfiguration] = useState<PublicSiteHeaderConfiguration | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void getDataRepositories()
      .websiteContent.getPublicSiteHeaderConfiguration()
      .then((value) => {
        if (active) setConfiguration(value);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 8);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
  const navigation = configuration?.headerNavigation ?? [];
  const cta = configuration?.headerCta ?? null;
  const ctaHref = cta
    ? cta.targetType === 'PAGE'
      ? cta.target === 'home'
        ? '/'
        : `/${cta.target}`
      : cta.target
    : null;

  return (
    <header
      className={`sticky top-0 z-30 border-b border-white/10 text-white transition-[background-color,backdrop-filter] duration-300 ${isScrolled ? 'bg-black/90 backdrop-blur-md' : 'bg-black'}`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8 md:h-[72px]">
        <Link
          href="/"
          className="flex min-w-0 items-center"
          aria-label={`${configuration?.header.brandName ?? 'NUN ADVENTURE'} — beranda`}
        >
          {configuration?.brandLogo?.url ? (
            <Image
              src={configuration.brandLogo.url}
              alt={configuration.brandLogo.altText ?? configuration.header.brandName}
              width={220}
              height={64}
              unoptimized
              className="h-12 w-auto object-contain"
            />
          ) : (
            <NunAdventureLogo />
          )}
        </Link>
        <nav className="hidden items-center gap-7 md:flex" aria-label="Navigasi utama">
          {navigation.map((item, index) => (
            <NavigationLink
              key={`${item.targetType}:${item.target}:${index}`}
              item={item}
              pathname={pathname}
            />
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          {cta && ctaHref && (
            <a
              href={ctaHref}
              className={buttonStyles({
                variant: 'secondary',
                size: 'sm',
                className: 'border-transparent sm:px-4',
              })}
            >
              <span className="max-w-[6rem] truncate sm:max-w-none">{cta.label}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
      {loadFailed && (
        <p
          role="alert"
          className="border-t border-white/10 px-4 py-2 text-center text-xs text-white/60"
        >
          Navigasi situs belum dapat dimuat. Silakan coba kembali nanti.
        </p>
      )}
      <nav
        aria-label="Navigasi utama mobile"
        className="flex items-center gap-4 overflow-x-auto border-t border-white/10 px-4 md:hidden"
      >
        {navigation.map((item, index) => (
          <NavigationLink
            key={`${item.targetType}:${item.target}:${index}`}
            item={item}
            pathname={pathname}
          />
        ))}
      </nav>
    </header>
  );
}
