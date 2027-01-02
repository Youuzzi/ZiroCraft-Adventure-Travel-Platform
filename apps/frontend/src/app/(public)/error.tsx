'use client';

import Link from 'next/link';
import { buttonStyles } from '@/components/ui/button';

export default function PublicRouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-[55vh] max-w-7xl flex-col items-start justify-center px-5 py-16 sm:px-8"
    >
      <p className="text-sm font-medium text-forest">Informasi perjalanan</p>
      <h1 className="mt-3 max-w-2xl font-editorial text-4xl leading-tight text-ink sm:text-5xl">
        Data belum dapat ditampilkan.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-6 text-ink-secondary">
        Muat ulang halaman atau kembali ke katalog. Harga dan ketersediaan tetap perlu dikonfirmasi
        melalui sumber resmi.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={reset} className={buttonStyles()}>
          Coba lagi
        </button>
        <Link href="/packages" className={buttonStyles({ variant: 'secondary' })}>
          Kembali ke katalog
        </Link>
      </div>
    </main>
  );
}
