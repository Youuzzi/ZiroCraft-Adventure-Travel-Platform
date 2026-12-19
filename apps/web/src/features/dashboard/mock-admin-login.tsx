'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { NunAdventureLogo } from '@/components/nun-adventure-logo';
import { Button } from '@/components/ui/button';
import {
  getMockAdminSession,
  startMockAdminSession,
} from '@/features/dashboard/mock-admin-session';

export function MockAdminLogin() {
  const router = useRouter();

  useEffect(() => {
    if (getMockAdminSession()) router.replace('/dashboard');
  }, [router]);

  function enterPreview() {
    startMockAdminSession();
    router.replace('/dashboard');
  }

  return (
    <main className="grid min-h-screen bg-surface-muted lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden min-h-screen overflow-hidden bg-brand-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-[linear-gradient(145deg,rgba(18,37,29,0.96),rgba(18,37,29,0.68)),url('/images/editorial-mountain-sunrise.webp')] bg-cover bg-center" />
        <div className="relative z-10">
          <NunAdventureLogo />
        </div>
        <div className="relative z-10 max-w-xl">
          <p className="text-sm font-medium text-accent">Ruang kerja NUN ADVENTURE</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-tight">
            Kelola cerita dan perjalanan dari satu tempat.
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-7 text-white/75">
            Area admin lokal untuk meninjau tampilan CMS dan dashboard selama integrasi backend
            disiapkan.
          </p>
        </div>
        <p className="relative z-10 text-xs text-white/60">Pratinjau frontend lokal</p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden">
            <NunAdventureLogo />
          </div>
          <p className="mt-12 text-sm font-medium text-forest lg:mt-0">Admin NUN ADVENTURE</p>
          <h2 className="mt-3 font-editorial text-4xl font-normal leading-tight text-ink">
            Masuk ke ruang kerja
          </h2>
          <p className="mt-3 text-sm leading-6 text-ink-secondary">
            Lanjutkan ke CMS dan dashboard untuk meninjau tampilan serta data mock lokal.
          </p>

          <div className="mt-8 border-y border-slate-300 py-6">
            <div className="flex gap-3 text-sm leading-6 text-ink-secondary">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-forest" aria-hidden="true" />
              <p>
                Mode pratinjau lokal. Tombol masuk tidak memverifikasi identitas dan bukan sistem
                autentikasi.
              </p>
            </div>
            <Button type="button" className="mt-6 w-full" onClick={enterPreview}>
              Buka admin pratinjau
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </div>

          <a
            href="/"
            className="mt-6 inline-flex min-h-10 items-center text-sm font-medium text-ink-secondary underline decoration-slate-300 underline-offset-4 hover:text-ink"
          >
            Kembali ke website
          </a>
        </div>
      </section>
    </main>
  );
}
