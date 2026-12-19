import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';

const questions = [
  {
    question: 'Apa perbedaan Open Trip dan Private Trip?',
    answer:
      'Open Trip adalah format keberangkatan bersama peserta dari kelompok berbeda pada jadwal yang ditentukan operator. Private Trip direncanakan untuk satu rombongan. Produk private yang sudah dikonfigurasi dan permintaan custom merupakan dua alur terpisah.',
  },
  {
    question: 'Apa perbedaan Camping dan One Day Trip?',
    answer:
      'Camping menjelaskan perjalanan dengan aktivitas bermalam. One Day Trip adalah perjalanan satu hari tanpa menginap. Jenis pengalaman ini berbeda dari format Open Trip atau Private Trip.',
  },
  {
    question: 'Apakah One Day Trip selalu lebih mudah?',
    answer:
      'Tidak. Durasi satu hari tidak dengan sendirinya menentukan tingkat kesulitan. Produk perlu menjelaskan profil medan, estimasi waktu naik dan turun, kesiapan fisik, perlengkapan, batas waktu, dan rencana keselamatan sesuai rute.',
  },
  {
    question: 'Bagaimana memperoleh harga dan rincian paket?',
    answer:
      'Hubungi tim NUN ADVENTURE dengan menyebutkan destinasi, tanggal, jumlah peserta, serta titik keberangkatan yang diinginkan. Tim akan menjelaskan rincian layanan dan penawaran yang sesuai.',
  },
  {
    question: 'Apakah sudah ada jadwal atau kapasitas yang bisa dipesan?',
    answer:
      'Jadwal dan ketersediaan perjalanan dikonfirmasi oleh tim untuk tanggal serta destinasi yang Anda pilih. Tempat dinyatakan terkonfirmasi setelah proses pemesanan disepakati.',
  },
  {
    question: 'Bisakah saya meminta anggota crew tertentu?',
    answer:
      'Preferensi crew dapat menjadi informasi dalam rencana private trip, tetapi bukan jaminan penugasan. Ketersediaan dan keputusan penugasan nantinya perlu dikonfirmasi oleh tim operasional.',
  },
  {
    question: 'Bagaimana kebijakan pembayaran, pembatalan, dan refund?',
    answer:
      'Pilihan pembayaran awal adalah DP 50%, DP 60%, DP 70%, atau lunas. Pelunasan sisa kewajiban maksimal H-3. Pembatalan oleh peserta mendapat refund 100% pada H-14 atau lebih awal, 50% pada H-7 sampai H-13, dan 0% di bawah H-7 sampai H-0. Persentase dihitung dari pembayaran peserta terkait. Jika NUN ADVENTURE membatalkan, peserta memilih refund 100% atau reschedule tanpa biaya. Baca Kebijakan Pembatalan dan Refund untuk ketentuan lengkap.',
  },
];

export default function FAQPage() {
  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
        <div>
          <p className="text-sm font-medium text-forest">Pertanyaan umum</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl">
            Pahami format dan informasi perjalanan.
          </h1>
          <p className="mt-5 text-base leading-7 text-ink-secondary">
            Temukan jawaban seputar format perjalanan, persiapan, dan cara merencanakan perjalanan
            bersama NUN ADVENTURE.
          </p>
          <Link
            href="/contact"
            className={buttonStyles({ variant: 'secondary', className: 'mt-6' })}
          >
            Halaman kontak <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="divide-y divide-slate-200 border-y border-slate-300">
          {questions.map(({ question, answer }) => (
            <details key={question} className="group py-5">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
                {question}
                <span
                  aria-hidden="true"
                  className="font-editorial text-xl text-forest transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="max-w-3xl pt-3 text-sm leading-6 text-ink-secondary">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
