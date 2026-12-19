import type { TravelArticle } from '@/features/blog/blog-model';

const editorialImage = {
  src: '/images/travel-journal.webp',
  alt: 'Peta dan buku catatan untuk merencanakan perjalanan',
};

export const blogFixtures: TravelArticle[] = [
  {
    id: 'article-trip-type-and-experience',
    slug: 'memahami-format-dan-pengalaman-perjalanan',
    title: 'Memahami format dan pengalaman perjalanan',
    category: 'Merencanakan perjalanan',
    excerpt:
      'Open Trip dan Private Trip menjelaskan cara berangkat, sedangkan Camping dan One Day Trip menjelaskan pengalaman di jalur.',
    image: editorialImage,
    sections: [
      {
        heading: 'Dua pertanyaan yang berbeda',
        paragraphs: [
          'Saat mencari perjalanan, tanyakan lebih dulu bagaimana rombongan berangkat dan seperti apa kegiatan di destinasi. Kedua jawaban itu membantu menyaring pilihan tanpa mencampur kategori yang berbeda.',
          'Open Trip mempertemukan peserta dari kelompok berbeda pada keberangkatan yang ditentukan operator. Private Trip dirancang untuk satu rombongan, baik melalui produk yang tersedia maupun konsultasi kebutuhan khusus.',
        ],
      },
      {
        heading: 'Pengalaman di jalur',
        paragraphs: [
          'Camping melibatkan kegiatan bermalam. One Day Trip berlangsung satu hari tanpa menginap. Keduanya tidak menentukan dengan sendirinya tingkat kesulitan suatu rute.',
          'Kombinasi perjalanan perlu mengikuti karakter destinasi dan kesiapan operasional. Jadwal, harga, fasilitas, serta ketersediaan hanya dapat dipastikan dari informasi produk yang telah dikonfirmasi.',
        ],
      },
    ],
    status: 'SAMPLE',
  },
  {
    id: 'article-read-trip-details',
    slug: 'hal-yang-perlu-dibaca-dari-detail-paket',
    title: 'Hal yang perlu dibaca dari detail paket',
    category: 'Persiapan perjalanan',
    excerpt:
      'Gunakan itinerary, meeting point, cakupan layanan, perlengkapan, dan kebijakan untuk memahami produk sebelum membuat rencana.',
    image: editorialImage,
    sections: [
      {
        heading: 'Kenali cakupan paket',
        paragraphs: [
          'Baca layanan yang termasuk dan tidak termasuk, lalu cocokkan dengan kebutuhan rombongan. Add-on dan harga dari titik keberangkatan yang berbeda sebaiknya diperiksa sebagai rincian tersendiri.',
          'Jika jadwal atau informasi penting belum dicantumkan, mintalah konfirmasi dari penyedia perjalanan sebelum membayar atau berangkat.',
        ],
      },
      {
        heading: 'Periksa kebutuhan perjalanan',
        paragraphs: [
          'Itinerary sebaiknya menjelaskan alur waktu dan titik kumpul. Perlengkapan, durasi, tingkat kesulitan, serta informasi keselamatan perlu sesuai dengan destinasi dan pengalaman yang dipilih.',
          'Setiap rute memiliki kebutuhan berbeda. Ikuti panduan resmi dari pengelola destinasi dan operator untuk perjalanan yang benar-benar akan diikuti.',
        ],
      },
    ],
    status: 'SAMPLE',
  },
];
