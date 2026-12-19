'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import clientLogo from '../../../../LogoNun.jpeg';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const response = await fetch(`${apiBaseUrl}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!response.ok) {
        setErrorMessage(
          response.status === 401
            ? 'Email atau kata sandi tidak dapat diverifikasi.'
            : 'Kami belum dapat memproses permintaan. Coba lagi sebentar.',
        );
        return;
      }

      router.replace('/dashboard');
      router.refresh();
    } catch {
      setErrorMessage('Layanan sedang tidak dapat dijangkau. Periksa koneksi dan coba kembali.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f7f6f1] px-5 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-[#e7eee8] blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -left-40 h-[28rem] w-[28rem] rounded-full bg-[#efe5da] blur-3xl"
      />

      <div className="relative grid w-full max-w-[1040px] overflow-hidden rounded-[32px] border border-[#e6e5dc] bg-white shadow-[0_28px_90px_rgba(31,55,43,0.09)] lg:grid-cols-[0.92fr_1.08fr]">
        <section className="relative hidden min-h-[640px] flex-col justify-between overflow-hidden bg-[#1c332c] p-10 text-white lg:flex">
          <div
            aria-hidden="true"
            className="absolute -right-24 -top-20 h-[30rem] w-[30rem] rounded-full border border-white/10"
          />
          <div
            aria-hidden="true"
            className="absolute -right-10 top-12 h-[22rem] w-[22rem] rounded-full border border-white/10"
          />
          <Link href="/" className="relative inline-flex items-center gap-3">
            <Image
              src={clientLogo}
              alt="Logo brand travel"
              className="h-12 w-12 rounded-xl bg-white object-contain p-1"
            />
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-white/85">
              Travel experiences
            </span>
          </Link>

          <div className="relative max-w-sm">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#c9a486]">
              Operations workspace
            </p>
            <h1 className="display-serif mt-5 text-5xl leading-[1.04]">
              Kelola setiap perjalanan dengan tenang.
            </h1>
            <p className="mt-6 text-sm leading-7 text-[#c2cec5]">
              Satu ruang untuk membantu tim mengelola pemesanan, perjalanan, konten, dan keuangan.
            </p>
          </div>

          <p className="relative text-[11px] text-[#9eafa4]">
            Crafted with care by <span className="font-semibold text-white">ZiroCraft</span>
          </p>
        </section>

        <section className="flex min-h-[640px] flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
          <Link
            href="/"
            className="mb-12 inline-flex w-fit items-center gap-2 text-xs font-medium text-[#758077] transition hover:text-[#1c332c] lg:hidden"
          >
            <ArrowLeft size={15} /> Kembali ke website
          </Link>

          <div className="mb-10">
            <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf2eb] text-[#52705b]">
              <LockKeyhole size={21} strokeWidth={1.7} />
            </div>
            <p className="eyebrow">Area tim</p>
            <h2 className="display-serif mt-3 text-4xl text-[#1c332c] sm:text-5xl">
              Selamat datang kembali.
            </h2>
            <p className="mt-4 text-sm leading-7 text-[#788178]">
              Masuk menggunakan akun operasional yang telah diberikan oleh administrator.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="mb-2 block text-xs font-semibold text-[#435449]">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@perusahaan.com"
                className="h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 text-sm text-[#263b30] outline-none transition placeholder:text-[#a4aca4] focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-xs font-semibold text-[#435449]">
                Kata sandi
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 pr-12 text-sm text-[#263b30] outline-none transition placeholder:text-[#a4aca4] focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-[#89948a] transition hover:text-[#29483d]"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {errorMessage ? (
              <p
                role="alert"
                className="rounded-xl border border-[#ecd7cf] bg-[#fbf2ee] px-4 py-3 text-xs leading-5 text-[#945d4c]"
              >
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className="group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(28,51,44,0.15)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#29483d] hover:shadow-[0_14px_30px_rgba(28,51,44,0.2)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Memeriksa akun...' : 'Masuk ke workspace'}
              {!isSubmitting ? (
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
              ) : null}
            </button>
          </form>

          <p className="mt-8 text-center text-[11px] leading-5 text-[#9aa39a]">
            Akses hanya tersedia untuk akun tim yang telah diaktifkan.
            <br />
            Belum memiliki akun? Hubungi administrator.
          </p>
        </section>
      </div>
    </main>
  );
}
