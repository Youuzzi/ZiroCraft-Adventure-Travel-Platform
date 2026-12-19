import { SupportingServicePage } from '@/features/travel/supporting-service-page';
import { visualAssets } from '@/lib/visual-assets';

export default function MerchandisePage() {
  return (
    <SupportingServicePage
      service={{
        eyebrow: 'Layanan pendukung · Merchandise',
        title: 'Bawa semangat perjalanan ke keseharian.',
        description:
          'Ruang ini disiapkan untuk koleksi resmi NUN ADVENTURE. Jenis produk, bahan, ukuran, harga, dan cara pemesanan akan diisi saat koleksi sudah ditetapkan.',
        image: visualAssets.travelJournal,
        inquiry:
          'Halo NUN ADVENTURE, saya tertarik dengan merchandise resmi. Mohon kabari saya tentang koleksi, ukuran, harga, dan cara pemesanannya ketika informasi tersedia.',
        considerations: [
          {
            title: 'Koleksi dan desain',
            description:
              'Produk dan desain yang tersedia akan ditampilkan setelah koleksi resmi ditentukan.',
          },
          {
            title: 'Ukuran dan bahan',
            description:
              'Detail ukuran serta bahan perlu dicantumkan agar pembeli dapat memilih dengan tepat.',
          },
          {
            title: 'Pengiriman dan pembayaran',
            description:
              'Cara pemesanan, pengiriman, dan pembayaran akan mengikuti kebijakan toko yang ditetapkan.',
          },
        ],
      }}
    />
  );
}
