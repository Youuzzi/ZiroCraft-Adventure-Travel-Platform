'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import { NunAdventureLogo } from '@/components/nun-adventure-logo';

const links = [
  { label: 'Beranda', href: '/' },
  { label: 'Destinasi', href: '/destinations' },
  { label: 'Paket trip', href: '/packages' },
  { label: 'Tentang kami', href: '/about' },
];

function isCurrentLink(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href.startsWith('/#')) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PublicSiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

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

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-black text-white">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
        <Link href="/" className="flex min-w-0 items-center" aria-label="NUN ADVENTURE — beranda">
          <NunAdventureLogo />
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Navigasi utama">
          {links.map((link) => {
            const active = isCurrentLink(pathname, link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-sm py-2 text-sm transition-colors duration-fast ease-travel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus ${
                  active ? 'font-medium text-accent' : 'text-white/75 hover:text-white'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/contact"
            className={buttonStyles({
              variant: 'secondary',
              size: 'sm',
              className: 'border-transparent sm:px-4',
            })}
          >
            <span className="sm:hidden">Kontak</span>
            <span className="hidden sm:inline">Hubungi kami</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className={buttonStyles({ variant: 'secondary', size: 'icon', className: 'md:hidden' })}
            ref={menuToggleRef}
            aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={menuOpen}
            aria-controls="public-mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <nav
        id="public-mobile-navigation"
        aria-label="Navigasi utama mobile"
        aria-hidden={!menuOpen}
        className={`absolute inset-x-0 top-full border-b border-white/10 bg-black shadow-floating transition-[transform,opacity,visibility] duration-menu ease-travel md:hidden ${
          menuOpen
            ? 'visible translate-y-0 opacity-100'
            : 'invisible pointer-events-none -translate-y-1 opacity-0'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3 sm:px-8">
          {links.map((link) => {
            const active = isCurrentLink(pathname, link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => setMenuOpen(false)}
                className={`rounded-control px-3 py-2.5 text-sm transition-colors duration-fast ease-travel ${
                  active
                    ? 'bg-white/10 font-medium text-accent'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
