'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentSession, type AuthSession } from '@/features/identity/auth';

const AuthSessionContext = createContext<AuthSession | null>(null);

export function useAuthSession(): AuthSession {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error('AuthSession is unavailable outside AuthGate.');
  return session;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    let active = true;
    getCurrentSession()
      .then((session) => {
        if (!active) return;
        if (session.permissions.length === 0 && !(session.isOwner && session.mfaEnabled)) {
          router.replace('/admin');
          return;
        }
        setSession(session);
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

  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}
