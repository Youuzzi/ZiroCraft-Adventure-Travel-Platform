export type HomepageHeroContent = { eyebrow: string; heading: string; description: string; };

export type SiteNavigationItem = {
  label: string;
  targetType: 'PAGE' | 'URL' | 'SYSTEM_ROUTE';
  target: string;
};

export type PublicSiteHeaderConfiguration = {
  header: { brandName: string };
  headerNavigation: SiteNavigationItem[];
  headerCta: null | { label: string; targetType: 'PAGE' | 'URL'; target: string };
};

export const defaultPublicSiteHeaderConfiguration: PublicSiteHeaderConfiguration = {
  header: { brandName: 'NUN ADVENTURE' },
  headerNavigation: [
    { label: 'Beranda', targetType: 'PAGE', target: 'home' },
    { label: 'Tentang Kami', targetType: 'PAGE', target: 'about' },
    { label: 'Paket Trip', targetType: 'SYSTEM_ROUTE', target: 'TRIP_CATALOG' },
    { label: 'FAQ', targetType: 'PAGE', target: 'faq' },
    { label: 'Kontak', targetType: 'PAGE', target: 'contact' },
  ],
  headerCta: { label: 'Hubungi kami', targetType: 'PAGE', target: 'contact' },
};

export const defaultHomepageHeroContent: HomepageHeroContent = {
  eyebrow: 'Naluri Negeri Adventure Indonesia',
  heading: 'Jelajahi lebih jauh. Dekatkan diri pada alam.',
  description: 'Temukan inspirasi destinasi dan pilihan paket wisata, dengan informasi perjalanan yang mudah dipahami sebelum merencanakan.',
};
