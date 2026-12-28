'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import { requestPasswordReset } from '@/features/identity/auth';
import { ApiError } from '@/lib/api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 429
          ? 'Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba kembali.'
          : cause instanceof ApiError && cause.status >= 500
            ? 'Layanan email belum siap. Hubungi Owner untuk bantuan.'
            : 'Permintaan belum dapat diproses. Periksa koneksi lalu coba kembali.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f6f1] px-5 py-12">
      <section className="w-full max-w-lg rounded-[28px] border border-[#e6e5dc] bg-white px-6 py-10 shadow-[0_28px_90px_rgba(31,55,43,0.09)] sm:px-12">
        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf2eb] text-[#52705b]">
          <Mail size={21} />
        </div>
        <p className="eyebrow">Pemulihan akun</p>
        <h1 className="display-serif mt-3 text-4xl text-[#1c332c]">Lupa kata sandi?</h1>
        <p className="mt-4 text-sm leading-7 text-[#788178]">
          Masukkan email akun tim. Jika akun aktif dan terverifikasi, instruksi pemulihan akan
          dikirim ke alamat tersebut.
        </p>
        {sent ? (
          <div
            role="status"
            className="mt-8 rounded-xl border border-[#dce7dc] bg-[#f3f7f1] px-4 py-4 text-sm leading-6 text-[#45634d]"
          >
            Jika email tersebut terdaftar, kamu akan menerima instruksi untuk membuat kata sandi
            baru. Periksa kotak masuk dan folder spam.
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-5">
            <label htmlFor="reset-email" className="block text-xs font-semibold text-[#435449]">
              Email akun
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                maxLength={320}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@perusahaan.com"
                className="mt-2 h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 text-sm text-[#263b30] outline-none focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
              />
            </label>
            {error ? (
              <p
                role="alert"
                className="rounded-xl border border-[#ecd7cf] bg-[#fbf2ee] px-4 py-3 text-xs leading-5 text-[#945d4c]"
              >
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? 'Memproses…' : 'Kirim instruksi pemulihan'} <ArrowRight size={16} />
            </button>
          </form>
        )}
        <Link
          href="/login"
          className="mt-8 inline-flex items-center gap-2 text-xs font-semibold text-[#52705b]"
        >
          <ArrowLeft size={14} /> Kembali ke login
        </Link>
      </section>
    </main>
  );
}
