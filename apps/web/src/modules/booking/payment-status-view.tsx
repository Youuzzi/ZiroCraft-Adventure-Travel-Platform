'use client';

import { useCallback, useEffect, useState } from 'react';
import Script from 'next/script';
import { ApiError, apiRequest } from '@/lib/api/client';

type PaymentAttempt = {
  id: string;
  paymentStage: 'FULL' | 'DEPOSIT' | 'BALANCE';
  amount: string;
  currency: string;
  status: string;
  providerOrderReference: string;
  providerExpiresAt: string | null;
  snapToken: string | null;
};

type PaymentInstructions = {
  bookingStatus: string;
  paymentPlan: 'FULL' | 'DEPOSIT_AND_BALANCE';
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | string;
  paidAmount: string;
  amountDue: string;
  currency: string;
  balanceDueAt: string | null;
  balanceDeadlinePassed: boolean;
  paymentStage: 'FULL' | 'DEPOSIT' | 'BALANCE' | null;
  amount: string | null;
  paymentAttempt: PaymentAttempt | null;
};

type ApiEnvelope<T> = { data: T; meta?: { requestId?: string; csrfToken?: string } };

declare global {
  interface Window {
    snap?: {
      pay: (token: string, callbacks: {
        onSuccess?: () => void;
        onPending?: () => void;
        onError?: () => void;
        onClose?: () => void;
      }) => void;
    };
  }
}

function formatMoney(amount: string, currency: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'IDR' ? 0 : 2,
  }).format(value);
}

function formatDate(value: string | null): string {
  if (!value) return 'Belum ditetapkan';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) {
    return 'Sesi akses Booking tidak tersedia di browser ini. Buka halaman ini kembali dari browser yang digunakan saat checkout.';
  }
  if (error instanceof ApiError && error.status === 404) {
    return 'Data pembayaran tidak ditemukan atau akses Booking sudah tidak berlaku.';
  }
  return error instanceof Error ? error.message : 'Status pembayaran belum dapat dimuat.';
}

export function PaymentStatusView({ bookingReference }: { bookingReference: string }) {
  const [instructions, setInstructions] = useState<PaymentInstructions | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [snapReady, setSnapReady] = useState(false);
  const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? '';
  const midtransEnvironment = process.env.NEXT_PUBLIC_MIDTRANS_ENVIRONMENT;
  const snapScriptUrl = midtransEnvironment === 'production'
    ? 'https://app.midtrans.com/snap/snap.js'
    : midtransEnvironment === 'sandbox'
      ? 'https://app.sandbox.midtrans.com/snap/snap.js'
      : '';

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest<ApiEnvelope<PaymentInstructions>>(
        `/public/bookings/${encodeURIComponent(bookingReference)}/payment-instructions`,
      );
      setInstructions(result.data);
      setError('');
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [bookingReference]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function openSnap(token: string): void {
    if (!window.snap) {
      setError('Jendela pembayaran belum siap. Muat ulang status dan coba kembali.');
      return;
    }
    setError('');
    window.snap.pay(token, {
      onSuccess: () => { void refresh(); },
      onPending: () => { void refresh(); },
      onError: () => {
        setError('Midtrans belum menyelesaikan pembayaran. Periksa status sebelum mencoba kembali.');
        void refresh();
      },
      onClose: () => { void refresh(); },
    });
  }

  async function createAttempt(): Promise<void> {
    if (!instructions?.paymentStage) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<ApiEnvelope<{
        paymentAttemptId: string;
        status: string;
        paymentStage: string;
        snapToken: string | null;
      }>>(`/public/bookings/${encodeURIComponent(bookingReference)}/payment-attempts`, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { paymentStage: instructions.paymentStage },
      });
      await refresh();
      if (result.data.snapToken && snapReady) openSnap(result.data.snapToken);
    } catch (caught) {
      setError(getErrorMessage(caught));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const attempt = instructions?.paymentAttempt ?? null;
  const attemptTerminal = ['FAILED', 'CANCELLED', 'DENIED', 'EXPIRED'].includes(attempt?.status ?? '');
  const canCreateAttempt = Boolean(
    instructions?.paymentStage
      && !instructions.balanceDeadlinePassed
      && instructions.bookingStatus !== 'EXPIRED'
      && (!attempt || attemptTerminal),
  );
  const snapToken = attempt?.status === 'PENDING' ? attempt.snapToken : null;
  const snapConfigured = Boolean(clientKey && snapScriptUrl);
  const isConfirmed = instructions?.bookingStatus === 'CONFIRMED';
  const paymentLabel = instructions?.paymentStatus === 'PAID'
    ? 'Lunas'
    : instructions?.paymentStatus === 'PARTIALLY_PAID'
      ? 'DP terbayar · Sisa belum lunas'
      : 'Belum dibayar';
  const bookingLabel = instructions?.bookingStatus === 'PENDING_PAYMENT'
    ? 'Menunggu pembayaran'
    : instructions?.bookingStatus === 'CONFIRMED'
      ? 'Terkonfirmasi'
      : instructions?.bookingStatus === 'EXPIRED'
        ? 'Kedaluwarsa'
        : instructions?.bookingStatus ?? '—';
  const attemptLabel = attempt?.status === 'CREATING'
    ? 'Menyiapkan transaksi'
    : attempt?.status === 'PENDING'
      ? 'Menunggu pembayaran provider'
      : attempt?.status === 'UNKNOWN'
        ? 'Menunggu rekonsiliasi'
        : attempt?.status === 'FAILED'
          ? 'Gagal · dapat dicoba kembali'
          : attempt?.status === 'CANCELLED'
            ? 'Dibatalkan'
            : attempt?.status === 'DENIED'
              ? 'Ditolak provider'
              : attempt?.status === 'EXPIRED'
                ? 'Kedaluwarsa'
                : attempt?.status === 'EXCEPTION'
                  ? 'Perlu pemeriksaan Admin'
                  : attempt?.status === 'LATE_SUCCESS'
                    ? 'Pembayaran terlambat · pemeriksaan Admin'
                    : attempt?.status === 'SETTLED'
                      ? 'Terverifikasi'
                      : attempt?.status ?? '';

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
      {snapConfigured && (
        <Script
          id="midtrans-snap"
          src={snapScriptUrl}
          data-client-key={clientKey}
          strategy="afterInteractive"
          onLoad={() => setSnapReady(true)}
          onError={() => setError('Komponen pembayaran Midtrans belum dapat dimuat. Silakan coba kembali.')}
        />
      )}
      <p className="text-xs font-semibold text-forest">NUN ADVENTURE · STATUS PEMBAYARAN</p>
      <h1 className="mt-3 font-editorial text-3xl text-ink sm:text-4xl">Pemesanan Anda</h1>
      <p className="mt-3 text-sm text-ink-secondary">Referensi Booking: <strong className="font-semibold text-ink">{bookingReference}</strong></p>

      {loading && !instructions ? (
        <p role="status" className="mt-8 border border-slate-200 p-5 text-sm text-ink-secondary">Memuat status pembayaran…</p>
      ) : instructions ? (
        <section className="mt-8 border border-slate-200">
          <div className="grid gap-4 border-b border-slate-200 p-5 sm:grid-cols-2">
            <div><p className="text-xs text-ink-muted">Status Booking</p><p className="mt-1 text-sm font-semibold text-ink">{bookingLabel}</p></div>
            <div><p className="text-xs text-ink-muted">Status pembayaran</p><p className="mt-1 text-sm font-semibold text-ink">{paymentLabel}</p></div>
            <div><p className="text-xs text-ink-muted">Total kewajiban</p><p className="mt-1 text-sm font-semibold text-ink">{formatMoney(instructions.amountDue, instructions.currency)}</p></div>
            <div><p className="text-xs text-ink-muted">Sudah dibayar dan diverifikasi</p><p className="mt-1 text-sm font-semibold text-ink">{formatMoney(instructions.paidAmount, instructions.currency)}</p></div>
          </div>

          {instructions.paymentPlan === 'DEPOSIT_AND_BALANCE' && isConfirmed && (
            <div className="border-b border-slate-200 bg-surface p-5">
              <p className="text-sm font-semibold text-ink">Booking telah dikonfirmasi setelah pembayaran DP terverifikasi.</p>
              <p className="mt-1 text-xs leading-5 text-ink-secondary">Sisa pembayaran mengikuti tenggat H-3: {formatDate(instructions.balanceDueAt)}.</p>
            </div>
          )}

          {instructions.bookingStatus === 'EXPIRED' && (
            <div className="p-5"><p className="text-sm font-semibold text-ink">Checkout telah kedaluwarsa.</p><p className="mt-1 text-xs text-ink-secondary">Kapasitas tidak lagi ditahan dan pembayaran tidak dapat dilanjutkan melalui attempt ini.</p></div>
          )}

          {instructions.balanceDeadlinePassed && (
            <div className="p-5"><p className="text-sm font-semibold text-ink">Tenggat pembayaran sisa telah terlewati.</p><p className="mt-1 text-xs text-ink-secondary">Silakan hubungi Admin untuk tindak lanjut operasional. Jangan membuat pembayaran baru dari halaman ini.</p></div>
          )}

          {instructions.paymentStage && !instructions.balanceDeadlinePassed && instructions.bookingStatus !== 'EXPIRED' && (
            <div className="p-5">
              <p className="text-xs text-ink-muted">Tahap pembayaran berikutnya</p>
              <p className="mt-1 font-editorial text-2xl text-ink">{instructions.paymentStage === 'FULL' ? 'Pembayaran penuh' : instructions.paymentStage === 'DEPOSIT' ? 'DP 50%' : 'Pelunasan'}</p>
              <p className="mt-1 text-lg font-semibold text-ink">{instructions.amount ? formatMoney(instructions.amount, instructions.currency) : 'Nominal akan dihitung server'}</p>
              {attempt && (
                <p className="mt-2 text-xs text-ink-muted">Status attempt: {attemptLabel}{attempt.providerExpiresAt ? ` · Berlaku sampai ${formatDate(attempt.providerExpiresAt)}` : ''}</p>
              )}

              {attempt?.status === 'UNKNOWN' || attempt?.status === 'CREATING' ? (
                <p className="mt-4 border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Status transaksi sedang direkonsiliasi. Jangan membuat attempt atau pembayaran kedua.</p>
              ) : null}
              {attempt?.status === 'PENDING' && !snapToken ? (
                <p className="mt-4 border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Status provider masih pending tetapi token Snap tidak tersedia. Perbarui status atau hubungi Admin; jangan membuat pembayaran kedua.</p>
              ) : null}

              {attempt?.status === 'EXCEPTION' || attempt?.status === 'LATE_SUCCESS' ? (
                <p className="mt-4 border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Pembayaran memerlukan pemeriksaan Admin. Jangan melakukan pembayaran ulang.</p>
              ) : null}

              {snapToken && (
                <button type="button" onClick={() => openSnap(snapToken)} disabled={!snapReady || busy} className="mt-5 min-h-11 w-full bg-forest px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  {snapReady ? 'Lanjutkan pembayaran di Midtrans' : 'Memuat pembayaran…'}
                </button>
              )}

              {canCreateAttempt && (
                <button type="button" onClick={() => void createAttempt()} disabled={busy || !snapConfigured || !snapReady} className="mt-5 min-h-11 w-full bg-forest px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  {busy ? 'Menyiapkan pembayaran…' : attempt ? 'Coba pembayaran kembali' : 'Buat pembayaran'}
                </button>
              )}
              {!snapConfigured && (canCreateAttempt || snapToken) && (
                <p role="status" className="mt-3 text-xs leading-5 text-ink-muted">Pembayaran belum diaktifkan pada lingkungan ini. Client Key dan URL Snap resmi harus dikonfigurasi sebelum transaksi dapat dimulai.</p>
              )}
            </div>
          )}

          {!instructions.paymentStage && !instructions.balanceDeadlinePassed && instructions.bookingStatus !== 'EXPIRED' && (
            <div className="p-5"><p className="text-sm font-semibold text-ink">{instructions.paymentStatus === 'PAID' ? 'Pembayaran telah lunas.' : 'Tidak ada tahap pembayaran yang dapat dilakukan saat ini.'}</p></div>
          )}
        </section>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-xs leading-5 text-ink-muted">Halaman ini hanya menampilkan ringkasan pembayaran pada browser yang memiliki akses Booking. Tidak tersedia pencarian Booking publik berdasarkan nomor referensi.</p>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="min-h-10 border border-slate-300 px-4 text-xs font-semibold text-ink disabled:opacity-50">Perbarui status</button>
      </div>
      {error && <p role="alert" className="mt-5 border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    </main>
  );
}
