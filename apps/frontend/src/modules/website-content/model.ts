export type HomepageHeroContent = { eyebrow: string; heading: string; description: string };

export type SiteNavigationItem = {
  label: string;
  targetType: 'PAGE' | 'URL' | 'SYSTEM_ROUTE';
  target: string;
};

export type PublicSiteHeaderConfiguration = {
  header: { brandName: string };
  brandLogo: null | {
    url: string;
    usageRole: string;
    altText: string | null;
    caption: string | null;
  };
  headerNavigation: SiteNavigationItem[];
  headerCta: null | { label: string; targetType: 'PAGE' | 'URL'; target: string };
};

export const defaultPublicSiteHeaderConfiguration: PublicSiteHeaderConfiguration = {
  header: { brandName: 'NUN ADVENTURE' },
  brandLogo: null,
  headerNavigation: [
    { label: 'Beranda', targetType: 'PAGE', target: 'home' },
    { label: 'Tentang Kami', targetType: 'PAGE', target: 'about' },
    { label: 'Paket Trip', targetType: 'SYSTEM_ROUTE', target: 'TRIP_CATALOG' },
    { label: 'FAQ', targetType: 'PAGE', target: 'faq' },
    { label: 'Kontak', targetType: 'PAGE', target: 'contact' },
  ],
  headerCta: { label: 'Hubungi kami', targetType: 'PAGE', target: 'contact' },
};

export type PublicSiteFooterConfiguration = {
  footer: {
    brandName: string;
    description: string;
    physicalAddress: string | null;
    policyLinks: {
      privacy: { label: string; pageSlug: string };
      terms: { label: string; pageSlug: string };
      refund: { label: string; pageSlug: string };
    };
  };
  footerNavigation: SiteNavigationItem[];
  brandLogo: null | {
    url: string;
    usageRole: string;
    altText: string | null;
    caption: string | null;
  };
  contact: { whatsappNumber: string | null; email: string | null };
  social: { instagramUrl: string | null; tiktokUrl: string | null };
};

export const defaultPublicSiteFooterConfiguration: PublicSiteFooterConfiguration = {
  footer: {
    brandName: 'NUN ADVENTURE',
    description: 'Petualangan dimulai dari rasa ingin tahu dan persiapan yang baik.',
    physicalAddress: null,
    policyLinks: {
      privacy: { label: 'Kebijakan Privasi', pageSlug: 'privacy' },
      terms: { label: 'Syarat dan Ketentuan', pageSlug: 'terms' },
      refund: { label: 'Pembatalan dan Refund', pageSlug: 'refund' },
    },
  },
  footerNavigation: [
    { label: 'Tentang kami', targetType: 'PAGE', target: 'about' },
    { label: 'Kontak', targetType: 'PAGE', target: 'contact' },
    { label: 'FAQ', targetType: 'PAGE', target: 'faq' },
    { label: 'Paket perjalanan', targetType: 'SYSTEM_ROUTE', target: 'TRIP_CATALOG' },
  ],
  brandLogo: null,
  contact: { whatsappNumber: null, email: null },
  social: { instagramUrl: null, tiktokUrl: null },
};

export const defaultHomepageHeroContent: HomepageHeroContent = {
  eyebrow: 'Naluri Negeri Adventure Indonesia',
  heading: 'Jelajahi lebih jauh. Dekatkan diri pada alam.',
  description:
    'Temukan inspirasi destinasi dan pilihan paket wisata, dengan informasi perjalanan yang mudah dipahami sebelum merencanakan.',
};
