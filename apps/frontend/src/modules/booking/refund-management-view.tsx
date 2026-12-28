'use client';

import { formatIdr } from '@/lib/money';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';
import { verifyStepUp } from '@/modules/identity/auth';

type Refund = {
  refundId: string;
  bookingReference: string;
  participantReference: string | null;
  status: string;
  requestedAmount: string;
  approvedAmount: string | null;
  currency: string;
  requestedAt: string;
  decidedAt: string | null;
  payoutAttemptCount: number;
};
type RefundList = { data: Refund[]; meta: { total: number; limit: number; offset: number } };
type Attempt = {
  attemptId: string;
  attemptNumber: number;
  intendedAmount: string;
  currency: string;
  status: string;
  externalReference: string;
  attemptedAt: string;
  failureCode: string | null;
  failureReason: string | null;
  payoutId: string | null;
  payoutReference: string | null;
  paidAt: string | null;
  hasProof: boolean;
  proofUploadIntentId: string | null;
  proofUploadStatus: string | null;
  proofScanStatus: string | null;
};
type AttemptList = { data: Attempt[] };
type UploadIntent = {
  uploadIntentId: string;
  mediaAssetId: string;
  uploadMethod: 'PUT' | 'POST';
  uploadUrl: string;
  uploadHeaders: Record<string, string>;
  uploadExpiresAt: string;
};

const field =
  'mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest focus:ring-2 focus:ring-forest/15';
const primary =
  'inline-flex min-h-10 items-center justify-center rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50';
const secondary =
  'inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 disabled:opacity-50';

function money(value: string | null) {
  if (value === null) return '—';
  return formatIdr(value) ?? 'Nominal tidak valid';
}
function date(value: string | null) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
    : '—';
}
function localDateTime() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return 'Akun belum memiliki permission Refund atau verifikasi MFA yang masih berlaku.';
    if (error.status === 409)
      return 'Status Refund berubah atau ada proses payout aktif. Muat ulang data sebelum mencoba lagi.';
    return 'Permintaan Refund gagal (' + error.code + ').';
  }
  return error instanceof Error ? error.message : 'Terjadi kendala saat menghubungi backend.';
}
async function checksum(file: File) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
function statusClass(status: string) {
  if (status === 'PAID' || status === 'SUCCEEDED')
    return 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800';
  if (status === 'PROCESSING' || status === 'PENDING' || status === 'UNKNOWN')
    return 'rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800';
  if (status === 'FAILED' || status === 'REJECTED' || status === 'CANCELLED')
    return 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700';
  return 'rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800';
}

export function RefundManagementView() {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canRead = ownerBypass || session.permissions.includes('payment.refund.read');
  const canPayout = ownerBypass || session.permissions.includes('payment.refund.payout');
  const canReadProof =
    ownerBypass || session.permissions.includes('payment.refund.payout.proof.read');
  const [items, setItems] = useState<Refund[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [appliedStatusFilter, setAppliedStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [externalReference, setExternalReference] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [payoutReference, setPayoutReference] = useState('');
  const [paidAt, setPaidAt] = useState(localDateTime());
  const [failureCode, setFailureCode] = useState('BANK_REJECTED');
  const [failureReason, setFailureReason] = useState('');
  const [verificationReference, setVerificationReference] = useState('');
  const [unknownReason, setUnknownReason] = useState('');
  const [providerReference, setProviderReference] = useState('');

  const selected = items.find((item) => item.refundId === selectedId) ?? null;
  const activeAttempt =
    attempts.find((attempt) => attempt.status === 'PENDING' || attempt.status === 'UNKNOWN') ??
    null;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '50', offset: '0' });
      if (appliedStatusFilter) params.set('status', appliedStatusFilter);
      if (appliedSearch) params.set('q', appliedSearch);
      const response = await apiRequest<RefundList>('/admin/refunds?' + params.toString());
      setItems(response.data);
      setTotal(response.meta.total);
    } catch (cause) {
      setError(errorText(cause));
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [appliedStatusFilter, appliedSearch]);

  const loadAttempts = useCallback(async (refundId: string) => {
    setAttemptsLoading(true);
    setError('');
    try {
      const response = await apiRequest<AttemptList>(
        '/admin/refunds/' + encodeURIComponent(refundId) + '/payout-attempts',
      );
      setAttempts(response.data);
    } catch (cause) {
      setError(errorText(cause));
      setAttempts([]);
    } finally {
      setAttemptsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canRead) void load();
    else setLoading(false);
  }, [canRead, load]);
  useEffect(() => {
    if (selectedId && !items.some((item) => item.refundId === selectedId)) setSelectedId('');
  }, [items, selectedId]);
  useEffect(() => {
    setProofUrl('');
    if (selectedId) void loadAttempts(selectedId);
    else setAttempts([]);
  }, [selectedId, loadAttempts]);

  async function freshStepUp() {
    if (!mfaCode.trim()) throw new Error('Masukkan kode authenticator untuk melanjutkan.');
    await verifyStepUp(mfaCode.trim());
    setMfaCode('');
  }
  async function runAction(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshStepUp();
      await action();
      setNotice(successMessage);
      if (selectedId) await loadAttempts(selectedId);
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function createAttempt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !selected.approvedAmount) return;
    await runAction(async () => {
      await apiRequest('/admin/refunds/' + selected.refundId + '/payout-attempts', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          intendedAmount: selected.approvedAmount,
          externalReference: externalReference.trim(),
        }),
      });
      setExternalReference('');
    }, 'Payout attempt dibuat. Lakukan transfer di luar sistem, lalu catat hasilnya di sini.');
  }

  async function uploadProof(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !activeAttempt || !proofFile) return;
    await runAction(async () => {
      if (
        !['image/jpeg', 'image/png'].includes(proofFile.type) ||
        proofFile.size < 1 ||
        proofFile.size > 10 * 1024 * 1024
      ) {
        throw new Error('Bukti harus berupa gambar JPEG/PNG maksimal 10 MiB.');
      }
      const checksumSha256 = await checksum(proofFile);
      const intentEnvelope = await apiRequest<{ data: UploadIntent }>(
        '/admin/refunds/' +
          selected.refundId +
          '/payout-attempts/' +
          activeAttempt.attemptId +
          '/proof-upload-intents',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            originalFilename: proofFile.name,
            mimeType: proofFile.type,
            sizeBytes: proofFile.size,
            checksumSha256,
          }),
        },
      );
      const response = intentEnvelope.data;
      const uploaded = await fetch(response.uploadUrl, {
        method: response.uploadMethod,
        headers: response.uploadHeaders,
        body: proofFile,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      });
      if (!uploaded.ok)
        throw new Error('Storage menolak upload bukti (HTTP ' + uploaded.status + ').');
      await apiRequest(
        '/admin/refunds/' +
          selected.refundId +
          '/payout-attempts/' +
          activeAttempt.attemptId +
          '/proof-upload-intents/' +
          response.uploadIntentId +
          '/complete',
        { method: 'POST' },
      );
      setProofFile(null);
    }, 'Bukti terunggah dan menunggu pemindaian. Setelah status CLEAN, payout dapat diselesaikan.');
  }

  async function markUnknown(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !activeAttempt) return;
    await runAction(async () => {
      await apiRequest(
        '/admin/refunds/' +
          selected.refundId +
          '/payout-attempts/' +
          activeAttempt.attemptId +
          '/mark-unknown',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            reason: unknownReason.trim(),
            ...(providerReference.trim() ? { providerReference: providerReference.trim() } : {}),
          }),
        },
      );
      setUnknownReason('');
      setProviderReference('');
    }, 'Attempt ditandai UNKNOWN. Jangan membuat transfer ulang sebelum status eksternal diverifikasi.');
  }

  async function completeSuccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !selected ||
      !activeAttempt ||
      !activeAttempt.proofUploadIntentId ||
      activeAttempt.proofScanStatus !== 'CLEAN'
    )
      return;
    await runAction(async () => {
      await apiRequest(
        '/admin/refunds/' +
          selected.refundId +
          '/payout-attempts/' +
          activeAttempt.attemptId +
          '/complete',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            decision: 'SUCCEEDED',
            amount: activeAttempt.intendedAmount,
            payoutReference: payoutReference.trim(),
            proofUploadIntentId: activeAttempt.proofUploadIntentId,
            paidAt: new Date(paidAt).toISOString(),
            ...(activeAttempt.status === 'UNKNOWN'
              ? { verificationReference: verificationReference.trim() }
              : {}),
          }),
        },
      );
      setPayoutReference('');
      setVerificationReference('');
      setPaidAt(localDateTime());
    }, 'Payout berhasil dicatat. Refund berstatus PAID.');
  }

  async function completeFailure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !activeAttempt) return;
    await runAction(async () => {
      await apiRequest(
        '/admin/refunds/' +
          selected.refundId +
          '/payout-attempts/' +
          activeAttempt.attemptId +
          '/complete',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            decision: 'FAILED',
            failureCode: failureCode.trim(),
            failureReason: failureReason.trim(),
            ...(activeAttempt.status === 'UNKNOWN'
              ? { verificationReference: verificationReference.trim() }
              : {}),
          }),
        },
      );
      setFailureReason('');
      setVerificationReference('');
    }, 'Attempt berstatus FAILED. Refund kembali APPROVED dan dapat dibuatkan attempt baru.');
  }

  async function openProof(attempt: Attempt) {
    if (!selected || !attempt.payoutId) return;
    await runAction(async () => {
      const response = await apiRequest<{ data: { url: string } }>(
        '/admin/refunds/' +
          selected.refundId +
          '/payouts/' +
          attempt.payoutId +
          '/proof?reason=' +
          encodeURIComponent('Review canonical Refund payout evidence'),
      );
      setProofUrl(response.data.url);
    }, 'Tautan bukti payout sementara tersedia.');
  }

  if (!canRead) {
    return (
      <section className="border border-slate-200 bg-white p-6">
        <h1 className="font-editorial text-3xl text-ink">Refund</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Akun ini belum memiliki permission payment.refund.read.
        </p>
      </section>
    );
  }

  return (
    <section className="max-w-6xl space-y-6">
      <header className="border-b border-slate-300 pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
          Keuangan · Refund
        </p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Pengelolaan Refund</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Payout dicatat sebesar nominal approved oleh backend. Transfer dilakukan di luar sistem;
          status UNKNOWN wajib diverifikasi sebelum finalisasi. Bukti disimpan restricted dan harus
          CLEAN.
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
      {notice ? (
        <p
          role="status"
          className="border-l-2 border-forest bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {notice}
        </p>
      ) : null}

      <section className="space-y-3 border border-slate-300 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Daftar Refund</h2>
            <p className="text-xs text-ink-secondary">{total.toLocaleString('id-ID')} record</p>
          </div>
          <button
            type="button"
            className={secondary}
            onClick={() => void load()}
            disabled={loading}
          >
            Muat ulang
          </button>
        </div>
        <form
          className="grid gap-3 sm:grid-cols-[1fr_190px_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedSearch(search.trim());
            setAppliedStatusFilter(statusFilter);
          }}
        >
          <label className="text-sm text-ink">
            Cari Booking / peserta
            <input
              className={field}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Referensi Booking atau peserta"
            />
          </label>
          <label className="text-sm text-ink">
            Status
            <select
              className={field}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">Semua status</option>
              {['REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'CANCELLED'].map(
                (status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ),
              )}
            </select>
          </label>
          <button type="submit" className={primary} disabled={loading}>
            Terapkan
          </button>
        </form>
        {loading ? (
          <p role="status" className="py-5 text-sm text-ink-secondary">
            Memuat Refund…
          </p>
        ) : null}
        {!loading && items.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-secondary">
            Belum ada Refund pada filter ini.
          </p>
        ) : null}
        {!loading ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-3 pr-3">Booking / peserta</th>
                  <th className="py-3 pr-3">Diminta</th>
                  <th className="py-3 pr-3">Disetujui</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 pr-3">Dibuat</th>
                  <th className="py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr
                    key={item.refundId}
                    className={selectedId === item.refundId ? 'bg-forest/5' : ''}
                  >
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-ink">{item.bookingReference}</p>
                      <p className="text-xs text-ink-secondary">
                        {item.participantReference ?? '—'}
                      </p>
                    </td>
                    <td className="py-3 pr-3 tabular-nums">{money(item.requestedAmount)}</td>
                    <td className="py-3 pr-3 tabular-nums">{money(item.approvedAmount)}</td>
                    <td className="py-3 pr-3">
                      <span className={statusClass(item.status)}>{item.status}</span>
                    </td>
                    <td className="py-3 pr-3 text-xs text-ink-secondary">
                      {date(item.requestedAt)}
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        className={secondary}
                        onClick={() =>
                          setSelectedId(selectedId === item.refundId ? '' : item.refundId)
                        }
                      >
                        {selectedId === item.refundId ? 'Tutup' : 'Detail'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {selected ? (
        <section className="space-y-5 border border-slate-300 bg-white p-4 sm:p-6">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-forest">
                Detail Refund
              </p>
              <h2 className="mt-1 font-editorial text-2xl text-ink">
                {selected.bookingReference} · {selected.participantReference ?? 'Peserta'}
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Nominal approved: {money(selected.approvedAmount)}
              </p>
            </div>
            <span className={statusClass(selected.status)}>{selected.status}</span>
          </header>
          {proofUrl ? (
            <a
              className="inline-flex text-sm font-semibold text-forest underline underline-offset-4"
              href={proofUrl}
              target="_blank"
              rel="noreferrer"
            >
              Buka bukti payout (tautan sementara)
            </a>
          ) : null}
          {canPayout || canReadProof ? (
            <label className="block max-w-sm text-sm text-ink">
              Kode authenticator untuk tindakan Refund
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                className={field}
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value)}
              />
            </label>
          ) : null}

          {canPayout && selected.status === 'APPROVED' ? (
            <form
              onSubmit={createAttempt}
              className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <h3 className="font-semibold text-ink">Mulai payout</h3>
                <p className="text-xs text-ink-secondary">
                  Nominal tidak dapat diubah; backend menggunakan approved amount.
                </p>
              </div>
              <label className="text-sm text-ink">
                Nominal payout
                <input className={field} readOnly value={selected.approvedAmount ?? ''} />
              </label>
              <label className="text-sm text-ink">
                Referensi transfer eksternal
                <input
                  required
                  minLength={2}
                  maxLength={180}
                  className={field}
                  value={externalReference}
                  onChange={(event) => setExternalReference(event.target.value)}
                />
              </label>
              <div className="sm:col-span-2">
                <button type="submit" className={primary} disabled={busy || !canPayout}>
                  Buat payout attempt
                </button>
              </div>
            </form>
          ) : null}

          <div className="border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-ink">Riwayat payout attempt</h3>
              <button
                type="button"
                className={secondary}
                disabled={attemptsLoading}
                onClick={() => void loadAttempts(selected.refundId)}
              >
                Refresh status bukti
              </button>
            </div>
            {attemptsLoading ? (
              <p className="py-4 text-sm text-ink-secondary">Memuat riwayat…</p>
            ) : null}
            {!attemptsLoading && attempts.length === 0 ? (
              <p className="py-4 text-sm text-ink-secondary">Belum ada payout attempt.</p>
            ) : null}
            <div className="mt-3 space-y-3">
              {attempts.map((attempt) => (
                <article key={attempt.attemptId} className="space-y-3 border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">Attempt #{attempt.attemptNumber}</p>
                      <p className="text-xs text-ink-secondary">
                        {attempt.externalReference} · {date(attempt.attemptedAt)}
                      </p>
                      <p className="mt-1 text-sm tabular-nums">{money(attempt.intendedAmount)}</p>
                    </div>
                    <span className={statusClass(attempt.status)}>{attempt.status}</span>
                  </div>
                  {attempt.failureReason ? (
                    <p className="text-sm text-ink-secondary">
                      {attempt.failureCode}: {attempt.failureReason}
                    </p>
                  ) : null}
                  {attempt.payoutReference ? (
                    <p className="text-sm text-ink-secondary">
                      Referensi payout: {attempt.payoutReference} · {date(attempt.paidAt)}
                    </p>
                  ) : null}
                  {attempt.payoutId && canReadProof ? (
                    <button
                      type="button"
                      className={secondary}
                      disabled={busy}
                      onClick={() => void openProof(attempt)}
                    >
                      Lihat bukti transfer
                    </button>
                  ) : null}
                  {canPayout && (attempt.status === 'PENDING' || attempt.status === 'UNKNOWN') ? (
                    <>
                      <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                        <form onSubmit={uploadProof} className="space-y-2">
                          <p className="text-sm font-medium text-ink">Bukti transfer</p>
                          <input
                            type="file"
                            accept="image/jpeg,image/png"
                            className="block w-full text-xs text-slate-700"
                            onChange={(event) => setProofFile(event.target.files?.[0] ?? null)}
                          />
                          <button
                            type="submit"
                            className={secondary}
                            disabled={
                              busy ||
                              !proofFile ||
                              (attempt.proofUploadStatus === 'UPLOADED' &&
                                ['PENDING_SCAN', 'CLEAN'].includes(attempt.proofScanStatus ?? ''))
                            }
                          >
                            Unggah bukti
                          </button>
                          <p className="text-xs text-ink-secondary">
                            Status upload: {attempt.proofUploadStatus ?? 'Belum ada'} · Scan:{' '}
                            {attempt.proofScanStatus ?? '—'}
                          </p>
                        </form>
                        <form onSubmit={markUnknown} className="space-y-2">
                          <p className="text-sm font-medium text-ink">
                            Status transfer tidak pasti
                          </p>
                          <textarea
                            required
                            minLength={8}
                            maxLength={240}
                            className={field}
                            rows={2}
                            placeholder="Alasan status belum dapat diverifikasi"
                            value={unknownReason}
                            onChange={(event) => setUnknownReason(event.target.value)}
                          />
                          <input
                            className={field}
                            maxLength={180}
                            placeholder="Referensi provider (opsional)"
                            value={providerReference}
                            onChange={(event) => setProviderReference(event.target.value)}
                          />
                          <button
                            type="submit"
                            className={secondary}
                            disabled={busy || attempt.status !== 'PENDING'}
                          >
                            Tandai UNKNOWN
                          </button>
                        </form>
                      </div>
                      <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                        <form onSubmit={completeSuccess} className="space-y-2">
                          <p className="text-sm font-medium text-ink">Konfirmasi berhasil</p>
                          <input
                            required
                            minLength={2}
                            maxLength={180}
                            className={field}
                            placeholder="Referensi transfer final"
                            value={payoutReference}
                            onChange={(event) => setPayoutReference(event.target.value)}
                          />
                          <label className="block text-xs text-ink-secondary">
                            Waktu transfer
                            <input
                              required
                              type="datetime-local"
                              className={field}
                              value={paidAt}
                              onChange={(event) => setPaidAt(event.target.value)}
                            />
                          </label>
                          {attempt.status === 'UNKNOWN' ? (
                            <input
                              required
                              minLength={2}
                              maxLength={180}
                              className={field}
                              placeholder="Referensi verifikasi eksternal"
                              value={verificationReference}
                              onChange={(event) => setVerificationReference(event.target.value)}
                            />
                          ) : null}
                          <p className="text-xs text-ink-secondary">
                            Bukti: {attempt.proofUploadStatus ?? '—'} · Scan:{' '}
                            {attempt.proofScanStatus ?? '—'}
                          </p>
                          <button
                            type="submit"
                            className={primary}
                            disabled={
                              busy ||
                              attempt.proofUploadStatus !== 'UPLOADED' ||
                              attempt.proofScanStatus !== 'CLEAN'
                            }
                          >
                            Catat payout berhasil
                          </button>
                        </form>
                        <form onSubmit={completeFailure} className="space-y-2">
                          <p className="text-sm font-medium text-ink">Konfirmasi gagal</p>
                          <input
                            required
                            minLength={2}
                            maxLength={80}
                            className={field}
                            value={failureCode}
                            onChange={(event) => setFailureCode(event.target.value)}
                          />
                          <textarea
                            required
                            minLength={8}
                            maxLength={240}
                            className={field}
                            rows={2}
                            placeholder="Alasan kegagalan transfer"
                            value={failureReason}
                            onChange={(event) => setFailureReason(event.target.value)}
                          />
                          {attempt.status === 'UNKNOWN' ? (
                            <input
                              required
                              minLength={2}
                              maxLength={180}
                              className={field}
                              placeholder="Referensi verifikasi eksternal"
                              value={verificationReference}
                              onChange={(event) => setVerificationReference(event.target.value)}
                            />
                          ) : null}
                          <button type="submit" className={secondary} disabled={busy}>
                            Catat payout gagal
                          </button>
                        </form>
                      </div>
                    </>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </section>
  );
}
