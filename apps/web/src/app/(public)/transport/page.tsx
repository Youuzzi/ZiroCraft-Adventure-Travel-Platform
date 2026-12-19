import { SupportingServicePage } from '@/features/travel/supporting-service-page';
import { visualAssets } from '@/lib/visual-assets';

export default function TransportPage() {
  return (
    <SupportingServicePage
      service={{
        eyebrow: 'Layanan pendukung · Transportasi',
        title: 'Rencana perjalanan dimulai dari titik keberangkatan.',
        description:
          'Susun kebutuhan perjalanan darat berdasarkan meeting point, jumlah peserta, barang bawaan, dan tujuan. Cakupan kendaraan serta ketersediaannya perlu dikonfirmasi sebelum keberangkatan.',
        image: visualAssets.transport,
        inquiry:
          'Halo NUN ADVENTURE, saya ingin bertanya tentang kebutuhan transportasi perjalanan. Mohon informasi area layanan, kapasitas, titik penjemputan, ketersediaan, dan penawaran.',
        considerations: [
          {
            title: 'Titik jemput dan tujuan',
            description:
              'Cantumkan kota asal, meeting point yang diinginkan, dan tujuan perjalanan.',
          },
          {
            title: 'Jumlah peserta dan barang',
            description:
              'Jumlah orang serta perlengkapan membantu memperkirakan kebutuhan kapasitas.',
          },
          {
            title: 'Waktu perjalanan',
            description:
              'Tanggal, waktu keberangkatan, dan rencana kembali diperlukan untuk memeriksa jadwal.',
          },
        ],
      }}
    />
  );
}
