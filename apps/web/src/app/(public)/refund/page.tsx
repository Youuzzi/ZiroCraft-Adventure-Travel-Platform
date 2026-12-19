import { PolicyStatusPage } from '@/features/travel/policy-status-page';

export default function RefundPage() {
  return (
    <PolicyStatusPage
      document={{
        title: 'Pembatalan dan Refund',
        lastUpdated: '10 Desember 2026',
        description:
          'Ketentuan ini membedakan pembatalan oleh peserta dan pembatalan oleh NUN ADVENTURE. H adalah tanggal keberangkatan; H-14 berarti 14 hari kalender sebelum keberangkatan.',
        sections: [
          {
            heading: 'Pembatalan peserta pada H-14 atau lebih awal',
            body: 'Peserta berhak menerima refund sebesar 100% dari nominal yang telah dibayarkan untuk peserta yang dibatalkan.',
          },
          {
            heading: 'Pembatalan peserta pada H-7 sampai H-13',
            body: 'Peserta berhak menerima refund sebesar 50% dari nominal yang telah dibayarkan untuk peserta yang dibatalkan.',
          },
          {
            heading: 'Pembatalan peserta di bawah H-7 sampai H-0',
            body: 'Tidak ada refund untuk peserta yang dibatalkan. Ketentuan ini juga berlaku pada hari keberangkatan (H-0).',
          },
          {
            heading: 'Pembatalan satu peserta dalam satu Booking',
            body: 'Persentase refund dihitung dari pembayaran yang benar-benar sudah diterima untuk peserta tersebut, bukan dari total peserta dalam Booking. Pembatalan satu peserta tidak membatalkan peserta lain. Slot peserta yang batal hangus dan tidak dapat dipindahkan atau dialihkan kepada orang lain.',
          },
          {
            heading: 'Pelunasan maksimal H-3',
            body: 'Pelunasan seluruh sisa kewajiban peserta harus diterima paling lambat H-3. Peserta yang belum melunasi pada tenggat tersebut dinyatakan hangus, slotnya hangus, dan dana yang sudah dibayarkan untuk peserta tersebut hangus. Tidak ada toleransi otomatis karena peserta masih berkomunikasi dengan Admin.',
          },
          {
            heading: 'Reschedule satu kali',
            body: 'Peserta dapat meminta reschedule maksimal satu kali, paling lambat H-7 dari tanggal keberangkatan awal. Reschedule tidak dikenakan biaya tambahan, mengikuti ketersediaan jadwal, dan menggunakan harga Booking yang sama. Tidak ada perhitungan selisih harga untuk tanggal baru.',
          },
          {
            heading: 'Pembatalan oleh NUN ADVENTURE',
            body: 'Jika NUN ADVENTURE membatalkan keberangkatan, peserta dapat memilih refund 100% atas pembayaran yang telah diterima atau reschedule tanpa biaya tambahan. Penutupan jalur oleh pengelola yang menyebabkan keberangkatan dibatalkan mengikuti ketentuan ini.',
          },
          {
            heading: 'Pengajuan refund',
            body: 'Sampaikan pembatalan atau permintaan refund melalui kanal komunikasi yang digunakan untuk pemesanan. Sertakan nomor Booking dan peserta yang dibatalkan. Tim akan memeriksa pembayaran peserta terkait, mengonfirmasi nominal refund, serta menjelaskan metode dan perkiraan waktu proses sebelum pengembalian dilakukan. Refund tidak otomatis diproses oleh frontend dan mengikuti kemampuan metode pembayaran yang digunakan.',
          },
        ],
      }}
    />
  );
}
