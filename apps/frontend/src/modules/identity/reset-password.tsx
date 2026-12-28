'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { confirmPasswordReset } from '@/features/identity/auth';
import { ApiError } from '@/lib/api/client';

export function ResetPassword({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    window.history.replaceState({}, '', '/password/reset');
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('Konfirmasi kata sandi belum sama.');
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset(token, password);
      setPassword('');
      setConfirmation('');
      setDone(true);
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 401
          ? 'Tautan pemulihan tidak valid, sudah digunakan, atau kedaluwarsa. Minta tautan baru.'
          : cause instanceof ApiError && cause.status === 429
            ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba kembali.'
            : 'Kata sandi belum dapat diperbarui. Periksa koneksi lalu coba kembali.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f6f1] px-5 py-12">
      <section className="w-full max-w-lg rounded-[28px] border border-[#e6e5dc] bg-white px-6 py-10 shadow-[0_28px_90px_rgba(31,55,43,0.09)] sm:px-12">
        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf2eb] text-[#52705b]">
          <LockKeyhole size={21} />
        </div>
        <p className="eyebrow">Pemulihan akun</p>
        <h1 className="display-serif mt-3 text-4xl text-[#1c332c]">Buat kata sandi baru.</h1>
        <p className="mt-4 text-sm leading-7 text-[#788178]">
          Gunakan kata sandi minimal 12 karakter. Setelah diperbarui, semua sesi akun sebelumnya
          akan diakhiri.
        </p>
        {done ? (
          <div className="mt-8 space-y-5">
            <p
              role="status"
              className="rounded-xl border border-[#dce7dc] bg-[#f3f7f1] px-4 py-4 text-sm leading-6 text-[#45634d]"
            >
              Kata sandi berhasil diperbarui. Silakan masuk kembali menggunakan kata sandi baru.
            </p>
            <Link
              href="/login"
              className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white"
            >
              Kembali ke login <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-5">
            <label htmlFor="new-password" className="block text-xs font-semibold text-[#435449]">
              Kata sandi baru
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 text-sm text-[#263b30] outline-none focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
              />
            </label>
            <label
              htmlFor="confirm-password"
              className="block text-xs font-semibold text-[#435449]"
            >
              Ulangi kata sandi
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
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
              disabled={
                busy || token.length < 32 || password.length < 12 || password !== confirmation
              }
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? 'Memperbarui…' : 'Simpan kata sandi baru'} <ArrowRight size={16} />
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
