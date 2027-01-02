'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';

type Departure = {
  id: string;
  departureReference: string;
  travelProductId: string;
  pricePackageId: string | null;
  startsAt: string;
  status: string;
  updatedAt: string;
};
type Remedy = {
  remedyId: string;
  participantReference: string;
  bookingReference: string;
  participantStatus: string;
  eligibilityStatus: string;
  status: string;
  remedyChoice: string | null;
  targetDepartureId: string | null;
  targetDepartureReference: string | null;
  targetStartsAt: string | null;
  participantResponse: string | null;
  responseRecordedAt: string | null;
  updatedAt: string;
};
type VerificationAction = 'OFFER_REPLACEMENT' | 'FULL_REFUND' | 'ACCEPT' | 'DECLINE';

type Cancellation = {
  event: {
    eventId: string;
    eventReference: string;
    departureId: string;
    departureReference: string;
    reasonCategory: string;
    reason: string;
    status: string;
    cancelledAt: string | null;
  };
  remedies: Remedy[];
};

function verificationKey(remedy: Remedy, action: VerificationAction, targetDepartureId?: string) {
  return `${remedy.remedyId}:${action}:${targetDepartureId ?? 'none'}`;
}

function message(error: unknown) {
  return error instanceof ApiError
    ? `Permintaan gagal (${error.code}). Muat ulang data sebelum mencoba lagi.`
    : 'Terjadi kendala saat menghubungi backend.';
}

function date(value: string | null | undefined) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
    : '—';
}

export function DepartureCancellationWorkspace() {
  const session = useAuthSession();
  const canCancel = session.permissions.includes('scheduling.departure.cancel');
  const [departures, setDepartures] = useState<Departure[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [cancellation, setCancellation] = useState<Cancellation | null>(null);
  const [reasonCategory, setReasonCategory] = useState('OPERATIONAL');
  const [reason, setReason] = useState('');
  const [operatorNote, setOperatorNote] = useState('');
  const [replacementByParticipant, setReplacementByParticipant] = useState<Record<string, string>>(
    {},
  );
  const [verificationIds, setVerificationIds] = useState<
    Record<string, { verificationId: string; expiresAt: string }>
  >({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(
    async (preferredId?: string) => {
      setLoading(true);
      setError('');
      try {
        const result = await apiRequest<{ data: Departure[] }>('/admin/scheduling/departures');
        setDepartures(result.data);
        const id = preferredId ?? selectedId;
        const selected = result.data.find((item) => item.id === id) ?? null;
        if (selected?.status === 'CANCELLED') {
          const detail = await apiRequest<Cancellation>(
            '/admin/scheduling/departures/' + encodeURIComponent(selected.id) + '/cancellation',
          );
          setCancellation(detail);
          setSelectedId(selected.id);
        } else {
          setCancellation(null);
          if (selected) setSelectedId(selected.id);
        }
      } catch (cause) {
        setError(message(cause));
      } finally {
        setLoading(false);
      }
    },
    [selectedId],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function selectDeparture(id: string) {
    setSelectedId(id);
    setCancellation(null);
    setVerificationIds({});
    setNotice('');
    setError('');
    const departure = departures.find((item) => item.id === id);
    if (departure?.status === 'CANCELLED') await refresh(id);
  }

  async function cancelSelected() {
    const departure = departures.find((item) => item.id === selectedId);
    if (!departure || !canCancel) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        '/admin/scheduling/departures/' + encodeURIComponent(departure.id) + '/cancel',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ reasonCategory, reason, expectedUpdatedAt: departure.updatedAt }),
        },
      );
      setReason('');
      setNotice('Departure dibatalkan dan remedy peserta dicatat.');
      await refresh(departure.id);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function verifyParticipant(
    remedy: Remedy,
    action: VerificationAction,
    targetDepartureId?: string,
  ) {
    if (!cancellation || operatorNote.trim().length < 8) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest<{
        verificationId: string;
        expiresAt: string;
      }>(
        '/admin/scheduling/departures/cancellations/' +
          encodeURIComponent(cancellation.event.eventId) +
          '/participants/' +
          encodeURIComponent(remedy.participantReference) +
          '/verification',
        {
          method: 'POST',
          body: JSON.stringify({
            action,
            ...(targetDepartureId ? { targetDepartureId } : {}),
            reason: operatorNote,
          }),
        },
      );
      setVerificationIds((current) => ({
        ...current,
        [verificationKey(remedy, action, targetDepartureId)]: result,
      }));
      setNotice(
        'Verifikasi dicatat untuk peserta, tindakan, dan Departure ini. Verifikasi berlaku maksimal 5 menit.',
      );
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  function verificationId(remedy: Remedy, action: VerificationAction, targetDepartureId?: string) {
    const record = verificationIds[verificationKey(remedy, action, targetDepartureId)];
    return record && new Date(record.expiresAt).getTime() > Date.now()
      ? record.verificationId
      : null;
  }

  async function offer(remedy: Remedy) {
    const targetDepartureId = replacementByParticipant[remedy.participantReference];
    const scopedVerificationId = verificationId(remedy, 'OFFER_REPLACEMENT', targetDepartureId);
    if (
      !cancellation ||
      !targetDepartureId ||
      !scopedVerificationId ||
      operatorNote.trim().length < 8
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        '/admin/scheduling/departures/cancellations/' +
          encodeURIComponent(cancellation.event.eventId) +
          '/participants/' +
          encodeURIComponent(remedy.participantReference) +
          '/replacement-offer',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            targetDepartureId,
            reason: operatorNote,
            verificationId: scopedVerificationId,
          }),
        },
      );
      setVerificationIds({});
      setNotice(
        'Jadwal pengganti ditawarkan. Informasikan melalui nomor WhatsApp terdaftar; belum ada batas waktu respons otomatis.',
      );
      await refresh(selectedId);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function choose(remedy: Remedy, choice: 'FULL_REFUND' | 'ACCEPT' | 'DECLINE') {
    const targetDepartureId =
      choice === 'FULL_REFUND' ? undefined : (remedy.targetDepartureId ?? undefined);
    const scopedVerificationId = verificationId(remedy, choice, targetDepartureId);
    if (!cancellation || !scopedVerificationId || operatorNote.trim().length < 8) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest<{
        status: string;
        requestedAmount: string;
        currency: string;
      }>(
        '/admin/scheduling/departures/cancellations/' +
          encodeURIComponent(cancellation.event.eventId) +
          '/participants/' +
          encodeURIComponent(remedy.participantReference) +
          '/choice',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            choice,
            reason: operatorNote,
            expectedUpdatedAt: remedy.updatedAt,
            verificationId: scopedVerificationId,
          }),
        },
      );
      setVerificationIds({});
      setNotice(
        choice === 'ACCEPT'
          ? 'Peserta dipindahkan ke Departure pengganti yang ditawarkan.'
          : result.status === 'NO_CASH'
            ? 'Tidak ada pembayaran aktual yang perlu dikembalikan; remedy peserta dicatat tanpa membuat Refund.'
            : `Refund penuh sebesar ${result.requestedAmount} ${result.currency} dibuat untuk diproses Finance.`,
      );
      await refresh(selectedId);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  const chosenDeparture = departures.find((item) => item.id === selectedId) ?? null;
  const targets = departures.filter(
    (item) =>
      item.status === 'PUBLISHED' &&
      item.travelProductId === chosenDeparture?.travelProductId &&
      item.pricePackageId === chosenDeparture?.pricePackageId &&
      new Date(item.startsAt).getTime() > Date.now(),
  );

  return (
    <section
      className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5"
      aria-labelledby="departure-cancellation-heading"
    >
      <header>
        <p className="text-xs font-semibold text-forest">PENYELESAIAN PESERTA</p>
        <h2 id="departure-cancellation-heading" className="mt-1 font-editorial text-2xl text-ink">
          Pembatalan oleh NUN
        </h2>
        <p className="mt-2 text-sm leading-6 text-ink-secondary">
          Setiap remedy dicatat per Participant Reference. Operator menentukan Departure pengganti;
          respons peserta diverifikasi Admin melalui nomor WhatsApp terdaftar.
        </p>
      </header>
      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="border-l-2 border-forest bg-green-50 px-3 py-2 text-sm text-forest"
        >
          {notice}
        </p>
      ) : null}
      <label className="grid max-w-xl gap-1 text-sm">
        <span>Departure</span>
        <select
          className="min-h-10 border border-slate-300 px-3"
          value={selectedId}
          onChange={(event) => void selectDeparture(event.target.value)}
          disabled={loading || busy}
        >
          <option value="">Pilih Departure</option>
          {departures.map((item) => (
            <option key={item.id} value={item.id}>
              {item.departureReference} · {item.status} · {date(item.startsAt)}
            </option>
          ))}
        </select>
      </label>
      {loading ? (
        <p role="status" className="text-sm text-ink-muted">
          Memuat Departure…
        </p>
      ) : null}
      {chosenDeparture?.status === 'PUBLISHED' && canCancel ? (
        <div className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span>Kategori alasan</span>
            <input
              className="min-h-10 border border-slate-300 px-3"
              value={reasonCategory}
              onChange={(event) => setReasonCategory(event.target.value.toUpperCase())}
            />
          </label>
          <label className="grid gap-1 text-sm sm:col-span-2">
            <span>Alasan pembatalan wajib</span>
            <textarea
              className="min-h-20 border border-slate-300 p-3"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="min-h-10 w-fit bg-red-800 px-4 text-sm font-semibold text-white disabled:opacity-50"
            disabled={busy || reason.trim().length < 8}
            onClick={() => void cancelSelected()}
          >
            {busy ? 'Memproses…' : 'Batalkan Departure dan catat remedy'}
          </button>
        </div>
      ) : null}
      {cancellation ? (
        <div className="space-y-4 border-t border-slate-200 pt-4">
          <div>
            <p className="font-semibold text-ink">
              {cancellation.event.eventReference} · {cancellation.event.status}
            </p>
            <p className="text-sm text-ink-secondary">
              {cancellation.event.reasonCategory}: {cancellation.event.reason} ·{' '}
              {date(cancellation.event.cancelledAt)}
            </p>
          </div>
          {canCancel &&
          cancellation.remedies.some((item) => ['PENDING', 'OFFERED'].includes(item.status)) ? (
            <div className="grid gap-3 border border-amber-200 bg-amber-50 p-3 sm:grid-cols-2">
              <p className="text-sm leading-6 text-ink-secondary sm:col-span-2">
                Admin mencatat konfirmasi identitas peserta melalui tindakan verifikasi terpisah.
                Catatan terikat pada peserta, tindakan, Departure pengganti (bila ada), alasan, dan
                sesi Step-up Admin; berlaku maksimal 5 menit.
              </p>
              <label className="grid gap-1 text-sm sm:col-span-2">
                <span>Catatan tindakan Admin (minimal 8 karakter)</span>
                <input
                  className="min-h-10 border border-slate-300 px-3"
                  value={operatorNote}
                  onChange={(event) => setOperatorNote(event.target.value)}
                />
              </label>
            </div>
          ) : null}
          <div className="space-y-3">
            {cancellation.remedies.map((item) => (
              <article key={item.remedyId} className="space-y-3 border border-slate-200 p-3">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <p className="font-semibold text-ink">
                    {item.participantReference}{' '}
                    <span className="font-normal text-ink-muted">
                      · Booking {item.bookingReference}
                    </span>
                  </p>
                  <p className="font-medium text-forest">
                    {item.eligibilityStatus} · {item.status}
                  </p>
                </div>
                {item.status === 'PENDING' && item.eligibilityStatus === 'ELIGIBLE' && canCancel ? (
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label={'Departure pengganti untuk ' + item.participantReference}
                      className="min-h-9 border border-slate-300 px-2 text-sm"
                      value={replacementByParticipant[item.participantReference] ?? ''}
                      onChange={(event) =>
                        setReplacementByParticipant((current) => ({
                          ...current,
                          [item.participantReference]: event.target.value,
                        }))
                      }
                    >
                      <option value="">Pilih jadwal pengganti</option>
                      {targets.map((target) => (
                        <option key={target.id} value={target.id}>
                          {target.departureReference} · {date(target.startsAt)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="min-h-9 border border-slate-300 px-3 text-sm font-semibold text-ink disabled:opacity-50"
                      disabled={
                        busy ||
                        !replacementByParticipant[item.participantReference] ||
                        operatorNote.trim().length < 8
                      }
                      onClick={() =>
                        void verifyParticipant(
                          item,
                          'OFFER_REPLACEMENT',
                          replacementByParticipant[item.participantReference],
                        )
                      }
                    >
                      Verifikasi peserta untuk tawaran
                    </button>
                    <button
                      type="button"
                      className="min-h-9 border border-forest px-3 text-sm font-semibold text-forest disabled:opacity-50"
                      disabled={
                        busy ||
                        !verificationId(
                          item,
                          'OFFER_REPLACEMENT',
                          replacementByParticipant[item.participantReference],
                        )
                      }
                      onClick={() => void offer(item)}
                    >
                      Tawarkan jadwal pengganti
                    </button>
                    <button
                      type="button"
                      className="min-h-9 border border-slate-300 px-3 text-sm font-semibold text-ink disabled:opacity-50"
                      disabled={busy || operatorNote.trim().length < 8}
                      onClick={() => void verifyParticipant(item, 'FULL_REFUND')}
                    >
                      Verifikasi FULL_REFUND
                    </button>
                    <button
                      type="button"
                      className="min-h-9 bg-forest px-3 text-sm font-semibold text-white disabled:opacity-50"
                      disabled={busy || !verificationId(item, 'FULL_REFUND')}
                      onClick={() => void choose(item, 'FULL_REFUND')}
                    >
                      Pilih FULL_REFUND
                    </button>
                  </div>
                ) : null}
                {item.status === 'OFFERED' && canCancel ? (
                  <div className="space-y-2">
                    <p className="text-sm text-ink-secondary">
                      Ditawarkan: {item.targetDepartureReference} · {date(item.targetStartsAt)}.
                      Belum ada auto-accept/reject atau deadline.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="min-h-9 border border-slate-300 px-3 text-sm font-semibold text-ink disabled:opacity-50"
                        disabled={busy || operatorNote.trim().length < 8 || !item.targetDepartureId}
                        onClick={() =>
                          void verifyParticipant(
                            item,
                            'ACCEPT',
                            item.targetDepartureId ?? undefined,
                          )
                        }
                      >
                        Verifikasi penerimaan
                      </button>
                      <button
                        type="button"
                        className="min-h-9 bg-forest px-3 text-sm font-semibold text-white disabled:opacity-50"
                        disabled={
                          busy ||
                          !verificationId(item, 'ACCEPT', item.targetDepartureId ?? undefined)
                        }
                        onClick={() => void choose(item, 'ACCEPT')}
                      >
                        Catat penerimaan
                      </button>
                      <button
                        type="button"
                        className="min-h-9 border border-slate-300 px-3 text-sm font-semibold text-ink disabled:opacity-50"
                        disabled={busy || operatorNote.trim().length < 8 || !item.targetDepartureId}
                        onClick={() =>
                          void verifyParticipant(
                            item,
                            'DECLINE',
                            item.targetDepartureId ?? undefined,
                          )
                        }
                      >
                        Verifikasi penolakan
                      </button>
                      <button
                        type="button"
                        className="min-h-9 border border-red-700 px-3 text-sm font-semibold text-red-800 disabled:opacity-50"
                        disabled={
                          busy ||
                          !verificationId(item, 'DECLINE', item.targetDepartureId ?? undefined)
                        }
                        onClick={() => void choose(item, 'DECLINE')}
                      >
                        Catat penolakan dan FULL_REFUND
                      </button>
                    </div>
                  </div>
                ) : null}
                {item.status === 'REVIEW_REQUIRED' ? (
                  <p className="text-sm text-amber-800">
                    Perlu pemeriksaan riwayat cancellation/refund sebelum remedy dapat dicatat.
                  </p>
                ) : null}
                {item.status === 'REFUND_REQUESTED' ? (
                  <p className="text-sm text-ink-secondary">
                    Refund penuh{' '}
                    {item.remedyChoice === 'OPERATOR_RESCHEDULE' ? 'setelah jadwal ditolak' : ''}{' '}
                    menunggu proses Finance.
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
