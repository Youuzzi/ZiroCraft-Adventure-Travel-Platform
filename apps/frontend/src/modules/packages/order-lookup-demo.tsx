import Link from 'next/link';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';

export function OrderLookupDemo() {
  return (
    <section className="max-w-2xl border-y border-slate-300 py-10 sm:py-14">
      <ClipboardList size={21} className="text-accent-ink" aria-hidden="true" />
      <p className="mt-5 text-sm font-medium text-forest">Informasi pemesanan</p>
      <h1 className="mt-3 font-editorial text-4xl font-normal leading-tight text-ink sm:text-5xl">
        Perlu bantuan mengenai perjalanan?
      </h1>
      <p className="mt-5 text-base leading-7 text-ink-secondary">
        Hubungi tim NUN ADVENTURE dan sertakan nomor referensi yang Anda terima agar kami dapat
        membantu meninjau informasi pemesanan.
      </p>
      <Link href="/contact" className={buttonStyles({ className: 'mt-7' })}>
        Hubungi tim perjalanan <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
