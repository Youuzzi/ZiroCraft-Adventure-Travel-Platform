'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';

type CancellationRequest = {
  cancellationRequestId: string;
  scopeType: 'BOOKING' | 'PARTICIPANT';
  participantReference: string | null;
  requestedByType: string;
  reasonCategory: string | null;
  reason: string | null;
  status: string;
  requestedAt: string;
  reviewedAt: string | null;
  decisionReason: string | null;
  policyEvaluationSnapshot: unknown;
};
type CancellationRequestResponse = {
  data: CancellationRequest[];
  meta: { total: number };
};
type Props = {
  bookingId: string;
  bookingReference: string;
  tripTitle: string;
  onClose: () => void;
};

function dateTime(value: string): string {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
    : '—';
}
function statusLabel(status: string): string {
  if (status === 'SUBMITTED') return 'Menunggu review';
  if (status === 'UNDER_REVIEW') return 'Sedang ditinjau';
  if (status === 'REJECTED') return 'Ditolak';
  if (status === 'APPROVED') return 'Disetujui';
  return status;
}
function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return 'Akun ini tidak memiliki izin review cancellation atau MFA terbaru.';
    return 'Permintaan pembatalan gagal dimuat/diproses (' + error.code + ').';
  }
  return 'Terjadi kendala saat menghubungi backend.';
}

export function BookingCancellationReviewPanel({
  bookingId,
  bookingReference,
  tripTitle,
  onClose,
}: Props) {
  const [requests, setRequests] = useState<CancellationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewingRequestId, setReviewingRequestId] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest<CancellationRequestResponse>(
        '/admin/bookings/' + encodeURIComponent(bookingId) + '/cancellation-requests',
      );
      setRequests(result.data);
    } catch (cause) {
      setError(errorMessage(cause));
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void load();
  }, [load]);

  function beginReject(requestId: string) {
    setReviewingRequestId(requestId);
    setDecisionReason('');
    setMfaCode('');
    setNotice('');
    setError('');
  }

  async function rejectRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewingRequestId || decisionReason.trim().length < 8) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await verifyStepUp(mfaCode);
      await apiRequest(
        '/admin/bookings/' +
          encodeURIComponent(bookingId) +
          '/cancellation-requests/' +
          encodeURIComponent(reviewingRequestId) +
          '/review',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ decision: 'REJECTED', decisionReason: decisionReason.trim() }),
        },
      );
      setReviewingRequestId('');
      setDecisionReason('');
      setMfaCode('');
      setNotice(
        'Permintaan pembatalan ditolak. Booking, peserta, kapasitas, dan kewajiban pembayaran tidak diubah.',
      );
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">Permintaan pembatalan</h2>
          <p className="mt-1 text-sm text-slate-600">
            {bookingReference} · {tripTitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700 disabled:opacity-50"
        >
          Tutup
        </button>
      </header>

      <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
        Penolakan tersedia dengan MFA. Persetujuan tetap dikunci sampai dampak lifecycle
        Booking/peserta, kapasitas Departure, PaymentObligation, dan Refund ditetapkan serta
        terintegrasi; tidak ada efek finansial atau pelepasan kapasitas dari penolakan.
      </p>
      {notice ? (
        <p
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      {loading ? <p className="text-sm text-slate-500">Memuat permintaan pembatalan…</p> : null}
      {!loading && requests.length === 0 ? (
        <p className="rounded-md border border-slate-200 p-4 text-sm text-slate-500">
          Belum ada permintaan pembatalan untuk Booking ini.
        </p>
      ) : null}

      <div className="space-y-3">
        {requests.map((request) => (
          <article
            key={request.cancellationRequestId}
            className="space-y-3 rounded-lg border border-slate-200 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {request.scopeType === 'BOOKING'
                    ? 'Seluruh Booking'
                    : 'Peserta ' + (request.participantReference ?? '—')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Diterima {dateTime(request.requestedAt)} · {request.requestedByType}
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                {statusLabel(request.status)}
              </span>
            </div>
            {request.reasonCategory ? (
              <p className="text-xs text-slate-500">Kategori: {request.reasonCategory}</p>
            ) : null}
            {request.reason ? (
              <p className="whitespace-pre-wrap text-sm text-slate-700">{request.reason}</p>
            ) : null}
            {request.decisionReason ? (
              <p className="text-xs text-slate-600">Alasan keputusan: {request.decisionReason}</p>
            ) : null}
            {['SUBMITTED', 'UNDER_REVIEW'].includes(request.status) ? (
              <button
                type="button"
                onClick={() => beginReject(request.cancellationRequestId)}
                disabled={busy}
                className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50 disabled:opacity-50"
              >
                Tolak permintaan
              </button>
            ) : null}
            {reviewingRequestId === request.cancellationRequestId ? (
              <form onSubmit={rejectRequest} className="space-y-3 border-t border-slate-200 pt-3">
                <label className="block text-sm text-slate-700">
                  Alasan penolakan
                  <textarea
                    value={decisionReason}
                    onChange={(event) => setDecisionReason(event.target.value)}
                    minLength={8}
                    maxLength={240}
                    required
                    rows={3}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-sm text-slate-700">
                  Kode MFA
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={mfaCode}
                    onChange={(event) => setMfaCode(event.target.value)}
                    required
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={busy || decisionReason.trim().length < 8 || !mfaCode.trim()}
                    className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {busy ? 'Memproses…' : 'Konfirmasi penolakan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewingRequestId('')}
                    disabled={busy}
                    className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700 disabled:opacity-50"
                  >
                    Batal
                  </button>
                </div>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
