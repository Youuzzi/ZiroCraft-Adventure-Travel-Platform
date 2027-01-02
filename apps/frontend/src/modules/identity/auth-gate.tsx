'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getCurrentSession, type AuthSession } from '@/modules/identity/auth';

const AuthSessionContext = createContext<AuthSession | null>(null);

export function useAuthSession(): AuthSession {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error('AuthSession is unavailable outside AuthGate.');
  return session;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    let active = true;
    getCurrentSession()
      .then((session) => {
        if (!active) return;
        if (
          session.permissions.length === 0 &&
          !(session.isOwner && session.mfaEnabled) &&
          !(pathname === '/dashboard/account' && !session.isOwner)
        ) {
          router.replace(session.isOwner ? '/admin' : '/dashboard/account');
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
  }, [pathname, router]);

  const permissionGateClosed =
    session !== null &&
    session.permissions.length === 0 &&
    !(session.isOwner && session.mfaEnabled) &&
    !(pathname === '/dashboard/account' && !session.isOwner);

  if (!ready || permissionGateClosed) {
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
