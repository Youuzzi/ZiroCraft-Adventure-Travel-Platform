'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { NunAdventureLogo } from '@/components/nun-adventure-logo';
import { Instagram, Mail, MessageCircle, Music2 } from 'lucide-react';
import { getDataRepositories } from '@/lib/data-provider';
import type {
  PublicSiteFooterConfiguration,
  SiteNavigationItem,
} from '@/features/website-content/website-content-model';

function hrefFor(item: SiteNavigationItem): string {
  if (item.targetType === 'URL') return item.target;
  if (item.targetType === 'SYSTEM_ROUTE' && item.target === 'TRIP_CATALOG') return '/packages';
  return item.target === 'home' ? '/' : `/${item.target}`;
}

function FooterLink({ item }: { item: SiteNavigationItem }) {
  const href = hrefFor(item);
  if (item.targetType === 'URL') {
    return (
      <a
        href={href}
        className="text-sm text-white/70 transition-colors duration-fast ease-travel hover:text-accent focus-visible:text-white"
      >
        {item.label}
      </a>
    );
  }
  return (
    <Link
      href={href}
      className="text-sm text-white/70 transition-colors duration-fast ease-travel hover:text-accent focus-visible:text-white"
    >
      {item.label}
    </Link>
  );
}

export function PublicSiteFooter() {
  const [configuration, setConfiguration] = useState<PublicSiteFooterConfiguration | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void getDataRepositories()
      .websiteContent.getPublicSiteFooterConfiguration()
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

  const footer = configuration?.footer;
  const policies = footer?.policyLinks;
  const navigation = configuration?.footerNavigation ?? [];
  const contact = configuration?.contact;
  const social = configuration?.social;
  const groups = [
    { heading: 'Jelajahi', links: navigation },
    {
      heading: 'Kebijakan',
      links: policies
        ? [
            {
              label: policies.terms.label,
              targetType: 'PAGE' as const,
              target: policies.terms.pageSlug,
            },
            {
              label: policies.privacy.label,
              targetType: 'PAGE' as const,
              target: policies.privacy.pageSlug,
            },
            {
              label: policies.refund.label,
              targetType: 'PAGE' as const,
              target: policies.refund.pageSlug,
            },
          ]
        : [],
    },
  ];

  return (
    <footer className="bg-black text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 md:grid-cols-2 md:py-16 xl:grid-cols-[1.3fr_0.9fr_0.9fr]">
        <div>
          <Link
            href="/"
            aria-label={`${footer?.brandName ?? 'NUN ADVENTURE'} — beranda`}
            className="inline-flex min-h-10 items-center"
          >
            {configuration?.brandLogo?.url ? (
              <Image
                src={configuration.brandLogo.url}
                alt={configuration.brandLogo.altText ?? footer?.brandName ?? 'NUN ADVENTURE'}
                width={220}
                height={64}
                unoptimized
                className="h-12 w-auto object-contain"
              />
            ) : (
              <NunAdventureLogo />
            )}
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/70">
            {footer?.description ??
              'Petualangan dimulai dari rasa ingin tahu dan persiapan yang baik.'}
          </p>
          {footer?.physicalAddress && (
            <p className="mt-4 max-w-sm text-sm leading-6 text-white/55">
              {footer.physicalAddress}
            </p>
          )}
          {(contact?.whatsappNumber || contact?.email) && (
            <div className="mt-5 flex flex-col items-start gap-3">
              {contact.whatsappNumber && (
                <a
                  href={`https://wa.me/${contact.whatsappNumber.replace('+', '')}`}
                  className="inline-flex items-center gap-2 text-sm text-white/70 transition-colors hover:text-white"
                >
                  <MessageCircle size={15} aria-hidden="true" /> WhatsApp
                </a>
              )}
              {contact.email && (
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex items-center gap-2 text-sm text-white/70 transition-colors hover:text-white"
                >
                  <Mail size={15} aria-hidden="true" /> {contact.email}
                </a>
              )}
            </div>
          )}
          {(social?.instagramUrl || social?.tiktokUrl) && (
            <div className="mt-5 flex items-center gap-4">
              {social.instagramUrl && (
                <a
                  href={social.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram NUN ADVENTURE"
                  className="text-white/65 transition-colors hover:text-white"
                >
                  <Instagram size={18} />
                </a>
              )}
              {social.tiktokUrl && (
                <a
                  href={social.tiktokUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="TikTok NUN ADVENTURE"
                  className="text-white/65 transition-colors hover:text-white"
                >
                  <Music2 size={18} />
                </a>
              )}
            </div>
          )}
          {loadFailed && (
            <p role="status" className="mt-3 text-xs text-white/45">
              Informasi footer belum dapat dimuat.
            </p>
          )}
        </div>
        {groups.map((group) => (
          <nav key={group.heading} aria-label={group.heading}>
            <h2 className="text-sm font-semibold text-white">{group.heading}</h2>
            <div className="mt-4 flex flex-col items-start gap-3">
              {group.links.map((item, index) => (
                <FooterLink key={`${item.targetType}:${item.target}:${index}`} item={item} />
              ))}
            </div>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-5 text-xs leading-5 text-white/65 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-8">
          <p>
            © {new Date().getFullYear()} {footer?.brandName ?? 'NUN ADVENTURE'}. All Rights
            Reserved.
          </p>
          <p className="sm:basis-full sm:text-right sm:text-[11px] sm:text-white/50 lg:basis-auto">
            Website designed &amp; developed by ZiroCraft.
          </p>
        </div>
      </div>
    </footer>
  );
}
