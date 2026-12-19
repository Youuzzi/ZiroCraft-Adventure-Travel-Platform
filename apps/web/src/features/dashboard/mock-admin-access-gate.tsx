'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getMockAdminSession } from '@/features/dashboard/mock-admin-session';

export function MockAdminAccessGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    function checkSession() {
      if (!getMockAdminSession()) router.replace('/admin');
      else setReady(true);
    }

    checkSession();
    window.addEventListener('storage', checkSession);
    return () => window.removeEventListener('storage', checkSession);
  }, [router]);

  if (!ready) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-5">
        <p role="status" className="text-sm text-slate-600">
          Memeriksa sesi pratinjau lokal…
        </p>
      </main>
    );
  }

  return children;
}
