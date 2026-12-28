'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Copy, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import {
  confirmMfaEnrollment,
  getCurrentSession,
  login,
  startMfaEnrollment,
  verifyMfa,
  verifyRecoveryCode,
} from '@/features/identity/auth';
import { ApiError } from '@/lib/api/client';

type Phase = 'credentials' | 'challenge' | 'enroll' | 'recovery';

function safeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Data masuk atau kode verifikasi tidak sesuai.';
    if (error.status === 403) return 'Akses belum diizinkan untuk akun ini.';
    if (error.status === 429) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
    if (error.status === 409) return 'Sesi atau proses keamanan berubah. Silakan mulai kembali.';
  }
  return 'Layanan belum dapat memproses permintaan. Periksa koneksi lalu coba kembali.';
}

export default function LoginPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challengeMethod, setChallengeMethod] = useState<'totp' | 'recovery'>('totp');
  const [enrollment, setEnrollment] = useState<{ credentialId: string; secret: string }>();
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  function enterDashboard() {
    router.replace('/dashboard');
    router.refresh();
  }

  async function continueAfterLogin() {
    const session = await getCurrentSession();
    if (!session.mfaEnabled && session.permissions.length === 0) {
      const setup = await startMfaEnrollment();
      setEnrollment({ credentialId: setup.credentialId, secret: setup.secret });
      setPhase('enroll');
      setNotice(
        'Akun Owner perlu mengaktifkan autentikasi dua faktor sebelum mengakses dashboard.',
      );
      return;
    }
    enterDashboard();
  }

  async function handleCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage('');
    setNotice('');
    setIsSubmitting(true);
    try {
      const result = await login(email, password);
      setPassword('');
      if (result.mfaRequired) {
        setPhase('challenge');
        setNotice('Masukkan kode dari aplikasi authenticator untuk melanjutkan.');
      } else {
        await continueAfterLogin();
      }
    } catch (error) {
      setErrorMessage(safeError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleChallenge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      if (challengeMethod === 'totp') {
        await verifyMfa(code);
      } else {
        await verifyRecoveryCode(code);
      }
      setCode('');
      await getCurrentSession();
      enterDashboard();
    } catch (error) {
      setErrorMessage(safeError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollment) return;
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      const codes = await confirmMfaEnrollment(enrollment.credentialId, code);
      setCode('');
      setRecoveryCodes(codes);
      setPhase('recovery');
      setNotice('Autentikasi dua faktor berhasil diaktifkan. Simpan kode pemulihan ini sekarang.');
    } catch (error) {
      setErrorMessage(safeError(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const title =
    phase === 'challenge'
      ? 'Verifikasi identitas.'
      : phase === 'enroll'
        ? 'Amankan akun Owner.'
        : phase === 'recovery'
          ? 'Simpan kode pemulihan.'
          : 'Selamat datang kembali.';

  const description =
    phase === 'challenge'
      ? challengeMethod === 'totp'
        ? 'Masukkan kode enam digit dari aplikasi authenticator.'
        : 'Masukkan salah satu kode pemulihan yang telah disimpan.'
      : phase === 'enroll'
        ? 'Tambahkan NUN ADVENTURE ke aplikasi authenticator menggunakan kunci berikut.'
        : phase === 'recovery'
          ? 'Kode ini hanya ditampilkan sekali. Simpan di tempat aman di luar perangkat ini.'
          : 'Masuk menggunakan akun operasional yang telah diaktifkan.';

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
              src="/LogoNun.jpeg"
              alt="Logo NUN ADVENTURE"
              width={48}
              height={48}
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
              {phase === 'credentials' ? (
                <LockKeyhole size={21} strokeWidth={1.7} />
              ) : (
                <ShieldCheck size={21} strokeWidth={1.7} />
              )}
            </div>
            <p className="eyebrow">Area tim</p>
            <h2 className="display-serif mt-3 text-4xl text-[#1c332c] sm:text-5xl">{title}</h2>
            <p className="mt-4 text-sm leading-7 text-[#788178]">{description}</p>
          </div>

          {phase === 'credentials' ? (
            <form onSubmit={handleCredentials} className="space-y-5">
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
                <label
                  htmlFor="password"
                  className="mb-2 block text-xs font-semibold text-[#435449]"
                >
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
              <button
                type="submit"
                disabled={isSubmitting}
                className="group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white shadow-[0_10px_26px_rgba(28,51,44,0.15)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#29483d] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Memeriksa akun...' : 'Masuk ke workspace'}
                {!isSubmitting ? (
                  <ArrowRight
                    size={16}
                    className="transition-transform group-hover:translate-x-1"
                  />
                ) : null}
              </button>
              <div className="text-right">
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[#52705b] underline underline-offset-4"
                >
                  Lupa kata sandi?
                </Link>
              </div>
            </form>
          ) : null}

          {phase === 'challenge' ? (
            <form onSubmit={handleChallenge} className="space-y-5">
              <div>
                <label htmlFor="code" className="mb-2 block text-xs font-semibold text-[#435449]">
                  {challengeMethod === 'totp' ? 'Kode authenticator' : 'Kode pemulihan'}
                </label>
                <input
                  id="code"
                  inputMode={challengeMethod === 'totp' ? 'numeric' : 'text'}
                  autoComplete={challengeMethod === 'totp' ? 'one-time-code' : 'off'}
                  autoCapitalize="off"
                  pattern={challengeMethod === 'totp' ? '[0-9]{6}' : '[A-Za-z0-9_-]{20,40}'}
                  maxLength={challengeMethod === 'totp' ? 6 : 40}
                  required
                  value={code}
                  onChange={(event) =>
                    setCode(
                      challengeMethod === 'totp'
                        ? event.target.value.replace(/\D/g, '').slice(0, 6)
                        : event.target.value.slice(0, 40),
                    )
                  }
                  placeholder={challengeMethod === 'totp' ? '000000' : 'Masukkan kode pemulihan'}
                  className="h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 text-center text-sm tracking-wider text-[#263b30] outline-none focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
                />
              </div>
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  (challengeMethod === 'totp'
                    ? code.length !== 6
                    : !/^[A-Za-z0-9_-]{20,40}$/.test(code))
                }
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white disabled:opacity-60"
              >
                {isSubmitting ? 'Memverifikasi...' : 'Verifikasi dan lanjutkan'}{' '}
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setChallengeMethod((value) => (value === 'totp' ? 'recovery' : 'totp'));
                  setCode('');
                  setErrorMessage('');
                }}
                className="w-full text-center text-xs font-semibold text-[#52705b] underline underline-offset-4"
              >
                {challengeMethod === 'totp'
                  ? 'Gunakan kode pemulihan'
                  : 'Gunakan aplikasi authenticator'}
              </button>
            </form>
          ) : null}

          {phase === 'enroll' && enrollment ? (
            <form onSubmit={handleEnrollment} className="space-y-5">
              <div className="rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] p-4">
                <p className="text-xs font-semibold text-[#435449]">Kunci setup manual</p>
                <p className="mt-2 break-all font-mono text-sm tracking-wider text-[#1c332c]">
                  {enrollment.secret}
                </p>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(enrollment.secret)}
                  className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-[#52705b]"
                >
                  <Copy size={14} /> Salin kunci
                </button>
              </div>
              <p className="text-xs leading-5 text-[#788178]">
                Masukkan kunci ini di aplikasi authenticator, lalu ketik kode enam digit yang
                dihasilkan.
              </p>
              <div>
                <label
                  htmlFor="enroll-code"
                  className="mb-2 block text-xs font-semibold text-[#435449]"
                >
                  Kode verifikasi
                </label>
                <input
                  id="enroll-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="h-12 w-full rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] px-4 text-center text-lg tracking-[0.35em] text-[#263b30] outline-none focus:border-[#8ca58f] focus:ring-4 focus:ring-[#e7eee8]"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || code.length !== 6}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white disabled:opacity-60"
              >
                {isSubmitting ? 'Mengaktifkan...' : 'Aktifkan MFA'} <ArrowRight size={16} />
              </button>
            </form>
          ) : null}

          {phase === 'recovery' ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#e1e5dc] bg-[#fbfcf9] p-4">
                {recoveryCodes.map((item) => (
                  <code key={item} className="break-all text-xs text-[#263b30]">
                    {item}
                  </code>
                ))}
              </div>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(recoveryCodes.join('\n'))}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#52705b]"
              >
                <Copy size={14} /> Salin semua kode
              </button>
              <button
                type="button"
                onClick={enterDashboard}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1c332c] px-6 text-sm font-semibold text-white"
              >
                Saya sudah menyimpannya <ArrowRight size={16} />
              </button>
            </div>
          ) : null}

          {notice ? (
            <p
              role="status"
              className="mt-5 rounded-xl border border-[#dce7dc] bg-[#f3f7f1] px-4 py-3 text-xs leading-5 text-[#45634d]"
            >
              {notice}
            </p>
          ) : null}
          {errorMessage ? (
            <p
              role="alert"
              className="mt-5 rounded-xl border border-[#ecd7cf] bg-[#fbf2ee] px-4 py-3 text-xs leading-5 text-[#945d4c]"
            >
              {errorMessage}
            </p>
          ) : null}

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
