'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api/client';

export function AcceptInvite({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    window.history.replaceState({}, '', '/invite/accept');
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
      await apiRequest<{ accepted: true }>('/auth/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setPassword('');
      setConfirmation('');
      setAccepted(true);
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 401
          ? 'Undangan tidak valid atau sudah kedaluwarsa. Hubungi administrator untuk undangan baru.'
          : 'Undangan belum dapat diproses. Periksa koneksi lalu coba kembali.',
      );
    } finally {
      setBusy(false);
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
      <section className="relative w-full max-w-xl rounded-[28px] border border-[#e6e5dc] bg-white px-6 py-10 shadow-[0_28px_90px_rgba(31,55,43,0.09)] sm:px-12">
        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf2eb] text-[#52705b]">
          <LockKeyhole size={21} strokeWidth={1.7} />
        </div>
        <p className="eyebrow">Aktivasi akun NUN ADVENTURE</p>
        <h1 className="display-serif mt-3 text-4xl text-[#1c332c] sm:text-5xl">
          {accepted ? 'Akun berhasil diaktifkan.' : 'Buat kata sandi akun.'}
        </h1>
        <p className="mt-4 text-sm leading-7 text-[#788178]">
          {accepted
            ? 'Undangan sudah digunakan. Masuk menggunakan email undangan dan kata sandi yang baru dibuat. Setelah itu, Owner akan diminta mengaktifkan MFA.'
            : 'Gunakan kata sandi minimal 12 karakter. Tautan undangan hanya dapat digunakan satu kali.'}
        </p>

        {accepted ? (
          <Link
            href="/login"
            className="mt-8 flex h-12 items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white"
          >
            Lanjut ke login <ArrowRight size={16} />
          </Link>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="new-password"
                className="mb-2 block text-xs font-semibold text-[#435449]"
              >
                Kata sandi baru
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 pr-12 text-sm text-[#263b30] outline-none focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-[#89948a]"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            <div>
              <label
                htmlFor="confirm-password"
                className="mb-2 block text-xs font-semibold text-[#435449]"
              >
                Ulangi kata sandi
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 text-sm text-[#263b30] outline-none focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
              />
            </div>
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
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? 'Mengaktifkan akun...' : 'Aktifkan akun'} <ArrowRight size={16} />
            </button>
          </form>
        )}
        <p className="mt-8 text-center text-[11px] leading-5 text-[#9aa39a]">
          Jika tautan tidak berlaku, hubungi administrator instalasi.
        </p>
      </section>
    </main>
  );
}
