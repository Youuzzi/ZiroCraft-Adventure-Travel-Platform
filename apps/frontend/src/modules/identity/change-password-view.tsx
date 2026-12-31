'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { changeCurrentPassword } from '@/modules/identity/auth';
import { useAuthSession } from '@/modules/identity/auth-gate';

export function ChangePasswordView() {
  const router = useRouter();
  const session = useAuthSession();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [stepUpCode, setStepUpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi baru belum cocok.');
      return;
    }

    setBusy(true);
    try {
      await changeCurrentPassword(
        currentPassword,
        newPassword,
        session.mfaEnabled ? stepUpCode.trim() : undefined,
      );
      router.replace('/admin');
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : 'PASSWORD_CHANGE_FAILED';
      setError(
        code === 'CURRENT_PASSWORD_INVALID'
          ? 'Kata sandi saat ini tidak benar.'
          : code === 'MFA_STEP_UP_REQUIRED'
            ? 'Masukkan kode verifikasi terbaru dari aplikasi autentikator.'
            : code === 'IDEMPOTENCY_KEY_REQUIRED'
              ? 'Permintaan belum dapat diproses. Coba kembali.'
              : 'Kata sandi belum dapat diperbarui. Periksa isian dan koneksi, lalu coba kembali.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-xl space-y-6">
      <header className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Keamanan akun</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink">Ganti kata sandi</h1>
        <p className="mt-2 text-sm leading-6 text-ink-secondary">
          Setelah kata sandi diperbarui, semua sesi akan diakhiri dan Anda perlu masuk kembali.
        </p>
      </header>

      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}

      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-medium text-slate-800">
          Kata sandi saat ini
          <input
            type="password"
            autoComplete="current-password"
            required
            maxLength={1024}
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            className="min-h-11 w-full border border-slate-300 px-3 text-base"
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium text-slate-800">
          Kata sandi baru
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            className="min-h-11 w-full border border-slate-300 px-3 text-base"
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium text-slate-800">
          Ulangi kata sandi baru
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="min-h-11 w-full border border-slate-300 px-3 text-base"
          />
        </label>
        {session.mfaEnabled ? (
          <label className="block space-y-1.5 text-sm font-medium text-slate-800">
            Kode verifikasi terbaru
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              minLength={6}
              maxLength={6}
              value={stepUpCode}
              onChange={(event) => setStepUpCode(event.target.value)}
              className="min-h-11 w-full border border-slate-300 px-3 text-base"
            />
          </label>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 bg-forest px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Memperbarui…' : 'Perbarui kata sandi'}
        </button>
      </form>
    </section>
  );
}
