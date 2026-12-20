'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, X } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { NunAdventureLogo } from '@/components/nun-adventure-logo';
import { getDataRepositories } from '@/lib/data-provider';
import type { PublicSiteHeaderConfiguration, SiteNavigationItem } from '@/features/website-content/website-content-model';

function targetHref(item: SiteNavigationItem): string {
  if (item.targetType === 'URL') return item.target;
  if (item.targetType === 'SYSTEM_ROUTE' && item.target === 'TRIP_CATALOG') return '/packages';
  return item.target === 'home' ? '/' : `/${item.target}`;
}
function isExternal(item: SiteNavigationItem): boolean { return item.targetType === 'URL'; }
function isCurrentLink(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (/^https?:\/\//.test(href)) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavigationLink({ item, pathname, mobile = false, onNavigate }: {
  item: SiteNavigationItem; pathname: string; mobile?: boolean; onNavigate?: () => void;
}) {
  const href = targetHref(item);
  const active = isCurrentLink(pathname, href);
  const className = mobile
    ? `block border-b border-white/10 py-5 text-2xl font-editorial tracking-wide transition-colors ${active ? 'text-accent' : 'text-white/85 hover:text-white'}`
    : `rounded-sm py-2 text-sm transition-colors duration-fast ease-travel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus ${active ? 'font-medium text-accent' : 'text-white/75 hover:text-white'}`;
  return isExternal(item)
    ? <a href={href} className={className} onClick={onNavigate}>{item.label}</a>
    : <Link href={href} aria-current={active ? 'page' : undefined} onClick={onNavigate} className={className}>{item.label}</Link>;
}

export function PublicSiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [configuration, setConfiguration] = useState<PublicSiteHeaderConfiguration | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    void getDataRepositories().websiteContent.getPublicSiteHeaderConfiguration()
      .then((value) => { if (active) setConfiguration(value); })
      .catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 8);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuToggleRef.current?.focus();
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [menuOpen]);

  const navigation = configuration?.headerNavigation ?? [];
  const cta = configuration?.headerCta ?? null;
  const ctaHref = cta ? (cta.targetType === 'PAGE' ? (cta.target === 'home' ? '/' : `/${cta.target}`) : cta.target) : null;

  return (
    <header className={`sticky top-0 z-30 border-b border-white/10 text-white transition-[background-color,backdrop-filter] duration-300 ${isScrolled ? 'bg-black/90 backdrop-blur-md' : 'bg-black'}`}>
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
        <Link href="/" className="flex min-w-0 items-center" aria-label={`${configuration?.header.brandName ?? 'NUN ADVENTURE'} — beranda`}>
          {configuration?.brandLogo?.url ? (
            <Image src={configuration.brandLogo.url} alt={configuration.brandLogo.altText ?? configuration.header.brandName} width={220} height={64} unoptimized className="h-12 w-auto object-contain" />
          ) : <NunAdventureLogo />}
        </Link>
        <nav className="hidden items-center gap-7 md:flex" aria-label="Navigasi utama">
          {navigation.map((item, index) => <NavigationLink key={`${item.targetType}:${item.target}:${index}`} item={item} pathname={pathname} />)}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          {cta && ctaHref && (
            <a href={ctaHref} className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'border-transparent sm:px-4' })}>
              <span className="sm:hidden">Kontak</span>
              <span className="hidden sm:inline">{cta.label}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          )}
          <button type="button" className={buttonStyles({ variant: 'secondary', size: 'icon', className: 'md:hidden' })}
            ref={menuToggleRef} aria-label={menuOpen ? 'Tutup navigasi' : 'Buka navigasi'}
            aria-expanded={menuOpen} aria-controls="public-mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X size={18} aria-hidden="true" /> : <span className="text-xs font-semibold tracking-widest">MENU</span>}
          </button>
        </div>
      </div>
      {loadFailed && <p role="alert" className="border-t border-white/10 px-4 py-2 text-center text-xs text-white/60">Navigasi situs belum dapat dimuat. Silakan coba kembali nanti.</p>}
      {menuOpen && (
        <div id="public-mobile-navigation" role="dialog" aria-modal="true" aria-label="Navigasi NUN ADVENTURE"
          className="fixed inset-0 top-[72px] z-40 overflow-y-auto bg-black px-6 pb-10 pt-5 md:hidden">
          <div className="mx-auto flex min-h-full max-w-2xl flex-col">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/45">Jelajahi NUN ADVENTURE</p>
              <button type="button" onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center border border-white/25 text-white transition-colors hover:bg-white/10"
                aria-label="Tutup navigasi">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Navigasi utama mobile" className="flex-1">
              {navigation.map((item, index) => (
                <NavigationLink key={`${item.targetType}:${item.target}:${index}`} item={item} pathname={pathname} mobile onNavigate={() => setMenuOpen(false)} />
              ))}
            </nav>
            {cta && ctaHref && (
              <a href={ctaHref} onClick={() => setMenuOpen(false)}
                className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 border border-white/30 px-5 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-black">
                {cta.label}<ArrowUpRight size={15} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
