import { PolicyStatusPage } from '@/features/travel/policy-status-page';

export default function TermsPage() {
  return (
    <PolicyStatusPage
      document={{
        title: 'Syarat dan Ketentuan',
        lastUpdated: '10 Desember 2026',
        description:
          'Syarat ini mengatur cara Anda menggunakan informasi perjalanan dan membuat pemesanan bersama NUN ADVENTURE. Baca penawaran dan rincian layanan sebelum menyetujui perjalanan.',
        sections: [
          {
            heading: 'Informasi perjalanan dan harga',
            body: 'Halaman destinasi menjelaskan karakter rute dan pilihan layanan. Harga mulai dapat berbeda menurut meeting point, jumlah peserta, tanggal, izin kawasan, transportasi, dan layanan yang dipilih. Penawaran tertulis untuk rencana Anda menjadi acuan harga, fasilitas yang termasuk dan tidak termasuk, add-on, durasi, titik kumpul, serta jadwal. Tidak ada biaya tambahan yang berlaku tanpa diinformasikan sebelum persetujuan.',
          },
          {
            heading: 'Permintaan dan konfirmasi pemesanan',
            body: 'Pertanyaan melalui kanal kontak belum mengunci kuota. Pemesanan terkonfirmasi setelah NUN ADVENTURE mengirim rincian perjalanan dan instruksi pembayaran secara tertulis, peserta menyetujui penawaran dan kebijakan yang berlaku, serta pembayaran awal diverifikasi. Simpan bukti penawaran dan konfirmasi untuk keperluan layanan.',
          },
          {
            heading: 'Pilihan dan jadwal pembayaran',
            body: 'Pembayaran awal tersedia dalam pilihan DP 50%, DP 60%, DP 70%, atau pembayaran penuh 100%. Persentase DP dihitung dari total Booking; pelunasan adalah seluruh sisa kewajiban dan dibayar sekaligus paling lambat H-3. Tidak ada cicilan ketiga. Metode pembayaran yang aktif, jumlah, masa berlaku instruksi awal, serta petunjuk transaksi mengikuti instruksi yang diterbitkan sistem dan ditampilkan sebelum pembayaran. Status pembayaran dinyatakan diterima setelah diverifikasi, bukan hanya karena halaman pembayaran dibuka atau diarahkan kembali.',
          },
          {
            heading: 'Tanggung jawab peserta',
            body: 'Peserta wajib memberikan informasi yang benar dan relevan, membaca persyaratan destinasi, menyiapkan kondisi fisik serta perlengkapan sesuai panduan, tiba di titik kumpul tepat waktu, dan mengikuti arahan keselamatan pemandu serta pengelola kawasan. Sampaikan kondisi kesehatan yang berpengaruh pada keselamatan kepada tim melalui kanal yang disepakati; jangan mengirim dokumen identitas melalui formulir situs.',
          },
          {
            heading: 'Keselamatan dan perubahan rencana',
            body: 'Perjalanan alam terbuka dipengaruhi cuaca, kondisi jalur, keputusan pengelola kawasan, dan keadaan peserta. Pemandu dapat mengubah urutan kegiatan, rute, atau menghentikan perjalanan jika diperlukan untuk keselamatan. Perubahan material atau pembatalan oleh operator mengikuti Kebijakan Pembatalan dan Refund. Peserta tetap wajib mematuhi peraturan kawasan dan tidak boleh memisahkan diri dari rombongan tanpa persetujuan pemandu.',
          },
          {
            heading: 'Keluhan dan penyelesaian',
            body: 'Sampaikan pertanyaan, keluhan, atau permintaan koreksi melalui halaman Kontak dengan menyertakan ringkasan perjalanan dan nomor referensi jika tersedia. Tim akan meninjau informasi dan mengupayakan penyelesaian secara langsung. Ketentuan ini tidak mengurangi hak konsumen berdasarkan peraturan yang berlaku.',
          },
        ],
      }}
    />
  );
}
