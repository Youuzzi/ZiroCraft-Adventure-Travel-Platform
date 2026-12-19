import Link from 'next/link';
import { NunAdventureLogo } from '@/components/nun-adventure-logo';

const footerLinks = [
  {
    heading: 'Jelajahi',
    links: [
      { label: 'Destinasi', href: '/destinations' },
      { label: 'Paket wisata', href: '/packages' },
    ],
  },
  {
    heading: 'Informasi',
    links: [
      { label: 'Tentang kami', href: '/about' },
      { label: 'Kontak', href: '/contact' },
    ],
  },
  {
    heading: 'Kebijakan',
    links: [
      { label: 'Syarat dan Ketentuan', href: '/terms' },
      { label: 'Kebijakan Privasi', href: '/privacy' },
      { label: 'Pembatalan dan Refund', href: '/refund' },
    ],
  },
  {
    heading: 'Pengalaman',
    links: [
      { label: 'Open Trip Camping', href: '/packages/open-trip/camping' },
      { label: 'Open Trip One Day Trip', href: '/packages/open-trip/one-day-trip' },
      { label: 'Private Trip', href: '/packages/private-trip' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
];

export function PublicSiteFooter() {
  return (
    <footer className="bg-black text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 md:grid-cols-2 md:py-16 xl:grid-cols-[1.3fr_0.9fr_0.9fr_1fr_1.1fr]">
        <div>
          <Link href="/" aria-label="NUN ADVENTURE — beranda" className="inline-flex">
            <NunAdventureLogo />
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/70">
            Petualangan dimulai dari rasa ingin tahu dan persiapan yang baik.
          </p>
        </div>
        {footerLinks.map((group) => (
          <nav key={group.heading} aria-label={group.heading}>
            <h2 className="text-sm font-semibold text-white">{group.heading}</h2>
            <div className="mt-4 flex flex-col items-start gap-3">
              {group.links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-sm text-white/70 transition-colors duration-fast ease-travel hover:text-accent focus-visible:text-white"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-5 text-xs leading-5 text-white/65 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} NUN ADVENTURE. All Rights Reserved.</p>
          <p className="sm:basis-full sm:text-right sm:text-[11px] sm:text-white/50 lg:basis-auto">
            Website designed &amp; developed by ZiroCraft.
          </p>
        </div>
      </div>
    </footer>
  );
}
