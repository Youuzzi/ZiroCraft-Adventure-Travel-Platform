'use client';

import Link from 'next/link';
import { buttonStyles } from '@/components/ui/button';

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[55vh] max-w-4xl flex-col items-start justify-center px-5 py-16 sm:px-8">
      <p className="text-sm font-medium text-forest">Workspace preview</p>
      <h1 className="mt-3 font-editorial text-4xl text-ink sm:text-5xl">
        Data preview belum dapat dimuat.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-6 text-ink-secondary">
        Coba muat ulang modul atau kembali ke ringkasan workspace. Tidak ada perubahan operasional
        yang dilakukan.
      </p>
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={reset} className={buttonStyles()}>
          Coba lagi
        </button>
        <Link href="/dashboard" className={buttonStyles({ variant: 'secondary' })}>
          Ringkasan
        </Link>
      </div>
    </main>
  );
}
