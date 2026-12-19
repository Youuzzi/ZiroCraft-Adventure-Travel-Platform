import { SupportingServicePage } from '@/features/travel/supporting-service-page';
import { visualAssets } from '@/lib/visual-assets';

export default function RentalPage() {
  return (
    <SupportingServicePage
      service={{
        eyebrow: 'Layanan pendukung · Perlengkapan',
        title: 'Perlengkapan yang tepat membuat perjalanan lebih siap.',
        description:
          'Kenali kebutuhan perlengkapan untuk camping atau perjalanan satu hari. Rencana rental dapat disesuaikan dengan durasi, kondisi jalur, dan barang yang sudah kamu miliki.',
        image: visualAssets.footwear,
        inquiry:
          'Halo NUN ADVENTURE, saya ingin bertanya tentang kebutuhan rental perlengkapan. Mohon informasi jenis perlengkapan, ketersediaan, syarat sewa, dan harganya.',
        considerations: [
          {
            title: 'Jenis perjalanan',
            description:
              'Sebutkan destinasi, durasi, dan apakah perjalanan menginap atau One Day Trip.',
          },
          {
            title: 'Perlengkapan yang diperlukan',
            description:
              'Catat perlengkapan pribadi yang sudah ada dan barang yang ingin dipinjam.',
          },
          {
            title: 'Ukuran dan waktu pengambilan',
            description:
              'Ukuran perlengkapan dan waktu pengambilan perlu diketahui sebelum ketersediaan dikonfirmasi.',
          },
        ],
      }}
    />
  );
}
