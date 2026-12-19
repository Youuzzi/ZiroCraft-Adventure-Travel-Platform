'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentSession } from '@/features/identity/auth';

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    getCurrentSession()
      .then((session) => {
        if (!active) return;
        if (!session.mfaEnabled && session.permissions.length === 0) {
          router.replace('/admin');
          return;
        }
        setReady(true);
      })
      .catch(() => {
        if (active) router.replace('/admin');
      });

    return () => {
      active = false;
    };
  }, [router]);

  if (!ready) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-5">
        <p role="status" className="text-sm text-slate-600">
          Memeriksa sesi admin…
        </p>
      </main>
    );
  }

  return children;
}
