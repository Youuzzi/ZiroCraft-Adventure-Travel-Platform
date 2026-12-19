export type VisualAsset = {
  src: string;
  alt: string;
  caption: string;
  photographer: string;
  photoHref: string;
  source: string;
  sourceHref: string;
};

const unsplashLicense = 'https://unsplash.com/license';

export const visualAssets = {
  homeHero: {
    src: '/images/editorial-mountain-sunrise.webp',
    alt: 'Siluet punggung gunung muncul di antara kabut saat matahari terbit.',
    caption: 'Lanskap pegunungan dalam cahaya pagi',
    photographer: 'resa cahya',
    photoHref: 'https://unsplash.com/photos/mountain-under-orange-sky--qpeuAR2dPU',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  planning: {
    src: '/images/travel-planning.webp',
    alt: 'Tangan menyiapkan kompas, buku catatan, dan peta untuk merencanakan perjalanan.',
    caption: 'Persiapan kecil sebelum perjalanan dimulai',
    photographer: 'Matthew Henry',
    photoHref: 'https://www.shopify.com/stock-photos/photos/young-woman-with-compass-and-notebook',
    source: 'Burst',
    sourceHref: 'https://www.shopify.com/stock-photos/legal/terms',
  },
  destinationLandscape: {
    src: '/images/library/mountain-landscape-editorial.webp',
    alt: 'Lembah dan punggung pegunungan dengan jalur kecil melintasi padang.',
    caption: 'Jalur yang membelah lanskap pegunungan',
    photographer: 'Owen Roth',
    photoHref:
      'https://unsplash.com/photos/mountain-landscape-with-a-dirt-path-and-green-meadow-0kknemepBTw',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  travelJournal: {
    src: '/images/travel-journal.webp',
    alt: 'Jurnal, kamera, kompas, dan jam tersusun di atas peta kertas.',
    caption: 'Catatan perjalanan dan persiapan di atas peta',
    photographer: 'Matthew Henry',
    photoHref: 'https://www.shopify.com/stock-photos/photos/flatlay-on-world-map',
    source: 'Burst',
    sourceHref: 'https://www.shopify.com/stock-photos/legal/terms',
  },
  campsiteNight: {
    src: '/images/library/camping-mountain-night.webp',
    alt: 'Tenda di area perkemahan malam dengan lampu dan punggung gunung di kejauhan.',
    caption: 'Suasana bermalam di bawah langit terbuka',
    photographer: 'Sebastian Marx',
    photoHref: 'https://unsplash.com/photos/camping-tent-on-mountain-a1mVFtmmWjI',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  campsiteDesert: {
    src: '/images/library/camping-tent-desert.webp',
    alt: 'Tenda menyala di area perkemahan berbatu pada malam hari.',
    caption: 'Perkemahan di antara bentang alam terbuka',
    photographer: 'Ben Duchac',
    photoHref: 'https://unsplash.com/photos/white-camping-tent-beside-mountain-3fJOXw1RbPo',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  campsiteWoodland: {
    src: '/images/library/camping-hillside.webp',
    alt: 'Beberapa tenda berdiri di area perkemahan berhutan dekat perairan.',
    caption: 'Tenda di tepian lanskap alam',
    photographer: 'Geronimo Giqueaux',
    photoHref: 'https://unsplash.com/photos/green-dome-tent-on-hill-o3yKM6cz69I',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  dayHike: {
    src: '/images/library/hiking-trail-group.webp',
    alt: 'Pendaki berjalan pada jalur berbatu di pegunungan pada siang hari.',
    caption: 'Langkah bersama menyusuri jalur pegunungan',
    photographer: 'Amit Jagnade',
    photoHref: 'https://unsplash.com/photos/people-hiking-on-mountain-during-daytime-a9SOJKClmcM',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  footwear: {
    src: '/images/library/hiking-boots-preparation.webp',
    alt: 'Sepasang sepatu hiking sebagai bagian dari perlengkapan perjalanan.',
    caption: 'Perlengkapan untuk perjalanan di alam terbuka',
    photographer: 'Liana S',
    photoHref: 'https://unsplash.com/photos/pair-of-hiking-boots-resting-on-the-ground-4hNdozd4ARc',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  transport: {
    src: '/images/library/transport-van-editorial.webp',
    alt: 'Sebuah van berada di jalan tanah dengan lanskap pegunungan di latar belakang.',
    caption: 'Perjalanan darat menuju alam terbuka',
    photographer: 'Leo_Visions',
    photoHref:
      'https://unsplash.com/photos/a-van-parked-on-a-dirt-road-in-front-of-a-mountain-7b-CbzOh_aI',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
  documentation: {
    src: '/images/library/documentation-photographer.webp',
    alt: 'Seseorang memotret pemandangan pegunungan dengan kamera.',
    caption: 'Mengabadikan perjalanan dari sudut pandang sendiri',
    photographer: 'moniek van rosse',
    photoHref:
      'https://unsplash.com/photos/a-person-holds-a-camera-capturing-a-mountain-landscape-gJhH53cOgKI',
    source: 'Unsplash',
    sourceHref: unsplashLicense,
  },
} satisfies Record<string, VisualAsset>;
