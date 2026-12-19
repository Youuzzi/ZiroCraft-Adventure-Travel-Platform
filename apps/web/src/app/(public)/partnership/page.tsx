import { SupportingServicePage } from '@/features/travel/supporting-service-page';
import { visualAssets } from '@/lib/visual-assets';

export default function PartnershipPage() {
  return (
    <SupportingServicePage
      service={{
        eyebrow: 'Kolaborasi · Partnership',
        title: 'Buka percakapan tentang kolaborasi perjalanan.',
        description:
          'Ceritakan komunitas, organisasi, atau gagasan kolaborasi yang ingin kamu kembangkan bersama NUN ADVENTURE. Setiap bentuk kerja sama dibahas berdasarkan tujuan dan kebutuhan masing-masing pihak.',
        image: visualAssets.dayHike,
        inquiry:
          'Halo NUN ADVENTURE, saya ingin mengajukan percakapan kolaborasi. Organisasi/komunitas: ____. Gagasan dan tujuan: ____. Perkiraan waktu: ____.',
        considerations: [
          {
            title: 'Kenalkan organisasi',
            description: 'Sertakan nama, fokus kegiatan, dan pihak yang akan menjadi kontak.',
          },
          {
            title: 'Jelaskan gagasan',
            description: 'Tuliskan tujuan, audiens, serta bentuk kolaborasi yang ingin dijajaki.',
          },
          {
            title: 'Tentukan waktu dan langkah',
            description:
              'Perkiraan jadwal dan langkah diskusi awal membantu menyamakan ekspektasi.',
          },
        ],
      }}
    />
  );
}
