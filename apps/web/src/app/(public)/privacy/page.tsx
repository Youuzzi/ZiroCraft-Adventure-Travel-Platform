import { PolicyStatusPage } from '@/features/travel/policy-status-page';

export default function PrivacyPage() {
  return (
    <PolicyStatusPage
      document={{
        title: 'Kebijakan Privasi',
        lastUpdated: '10 Desember 2026',
        description:
          'Kebijakan ini menjelaskan informasi yang diproses ketika Anda menghubungi NUN ADVENTURE, tujuan penggunaannya, penyimpanan, dan pilihan yang tersedia bagi Anda.',
        sections: [
          {
            heading: 'Informasi dan tujuan penggunaan',
            body: 'Untuk menanggapi pertanyaan, Anda dapat memberikan nama, alamat email, nomor kontak, isi pesan, serta pilihan perjalanan. Informasi ini digunakan untuk memahami permintaan, menyiapkan penawaran, berkomunikasi mengenai layanan, dan memenuhi kewajiban yang timbul jika pemesanan disepakati. Berikan hanya informasi yang relevan. Formulir situs tidak meminta NIK, foto KTP, atau catatan kesehatan.',
          },
          {
            heading: 'Cara informasi dikirim dan disimpan',
            body: 'Formulir pertanyaan menyiapkan ringkasan di browser Anda. Informasi tidak dikirim oleh situs saat Anda menekan tombol siapkan pesan. Jika Anda memilih membuka WhatsApp dan menekan tombol kirim di aplikasi tersebut, pesan diteruskan melalui WhatsApp dan dapat diterima oleh NUN ADVENTURE. Salinan pesan yang disampaikan langsung kepada tim disimpan pada kanal komunikasi bisnis untuk menangani permintaan dan layanan terkait.',
          },
          {
            heading: 'Penerima informasi',
            body: 'Informasi hanya dibagikan kepada anggota tim yang menangani permintaan. Jika perjalanan dipesan, data minimum yang dibutuhkan dapat disampaikan kepada pengelola kawasan, penyedia transportasi, asuransi, atau mitra layanan untuk memenuhi administrasi dan pelaksanaan perjalanan. NUN ADVENTURE tidak menjual data pelanggan. Pemrosesan oleh WhatsApp mengikuti kebijakan dan pengaturan privasi layanan tersebut.',
          },
          {
            heading: 'Masa penyimpanan',
            body: 'Formulir pada situs tidak menyimpan pesan. Pesan yang Anda kirim melalui WhatsApp atau kanal lain berada di layanan tersebut dan kanal komunikasi NUN ADVENTURE. Lama penyimpanan data pertanyaan dan catatan pemesanan mengikuti tujuan layanan serta kewajiban hukum yang berlaku; NUN ADVENTURE akan menghapus atau membatasi akses ketika data tidak lagi diperlukan. Pengaturan retensi akan mengikuti sistem operasional yang digunakan untuk menangani pemesanan.',
          },
          {
            heading: 'Hak dan permintaan privasi',
            body: 'Anda dapat meminta akses, koreksi, pembaruan, penghapusan, atau penghentian penggunaan informasi pribadi sesuai ketentuan yang berlaku. Kirim permintaan melalui halaman Kontak dan jelaskan informasi yang dimaksud. Tim dapat meminta verifikasi yang wajar agar informasi tidak diberikan atau diubah kepada pihak yang tidak berhak.',
          },
          {
            heading: 'Keamanan dan perubahan kebijakan',
            body: 'NUN ADVENTURE membatasi akses ke informasi yang diterima melalui kanal bisnis dan menggunakan informasi sesuai tujuan yang dijelaskan di sini. Tidak ada pengiriman data melalui situs sebelum Anda memilih mengirimkannya melalui kanal komunikasi. Kebijakan ini dapat diperbarui ketika proses layanan atau kewajiban hukum berubah; versi terbaru berlaku sejak ditampilkan pada halaman ini.',
          },
        ],
      }}
    />
  );
}
