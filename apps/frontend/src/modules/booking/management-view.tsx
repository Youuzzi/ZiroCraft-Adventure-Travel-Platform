'use client';

import { formatIdr } from '@/lib/money';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';
import { BookingCancellationReviewPanel } from './cancellation-review-panel';
import { BookingDetailPanel } from './booking-detail-panel';

type DepartureCohort = {
  departureId: string;
  departureReference: string;
  startsAt: string;
  activeParticipantCount: number;
};

type Booking = {
  id: string;
  bookingReference: string;
  bookingStatus: string;
  confirmedAt: string;
  createdAt: string;
  bookerName: string;
  tripTitle: string;
  departureReference: string;
  departureStartsAt: string;
  departureEndsAt: string;
  departureCohorts: DepartureCohort[] | null;
  participantCount: number;
  paymentType: 'DP' | 'FULL';
  paymentStatus: 'PAID' | 'DEPOSIT_PAID' | 'PAYMENT_REVIEW';
  bookingTotal: string;
  paidAmount: string;
  remainingAmount: string;
};

type BookingResponse = {
  data: Booking[];
  meta: { limit: number; offset: number; total: number };
};

type RescheduleParticipant = {
  participantReference: string;
  participantStatus: string;
  currentDeparture: string | null;
  currentDepartureStartsAt: string | null;
  balanceDueAt: string | null;
  remainingAmount: string;
  rescheduleUsed: boolean;
  requestWindow: 'NORMAL' | 'ADMIN_EXCEPTION' | 'REJECTED';
  eligible: boolean;
  reasons: string[];
};
type RescheduleTarget = {
  departureId: string;
  departureReference: string;
  startsAt: string;
  capacityUnit: 'PARTICIPANT' | 'GROUP';
  remainingCapacityUnits: number;
  existingBookingCohort: boolean;
};
type RescheduleEligibility = {
  bookingStatus: string;
  participants: RescheduleParticipant[];
  targetDepartures: RescheduleTarget[];
};
type RescheduleResult = {
  rescheduleRequestId?: string;
  rescheduleRequestReference: string;
  status: string;
  participants: Array<{
    participantReference: string;
    status: string;
    reason?: string | null;
    targetDepartureId?: string;
  }>;
};
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

function dateTimeInput(value: Date): string {
  const jakarta = new Date(value.getTime() + JAKARTA_OFFSET_MS);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${jakarta.getUTCFullYear()}-${pad(jakarta.getUTCMonth() + 1)}-${pad(jakarta.getUTCDate())}T${pad(jakarta.getUTCHours())}:${pad(jakarta.getUTCMinutes())}`;
}

function dateTimeInputToIso(value: string): string {
  const [datePart, timePart] = value.split('T');
  const [year, month, day] = (datePart ?? '').split('-').map(Number);
  const [hour, minute] = (timePart ?? '').split(':').map(Number);
  if (![year, month, day, hour, minute].every(Number.isFinite))
    throw new Error('WAKTU_WIB_INVALID');
  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute)).toISOString();
}

function jakartaCalendarDaysBeforeDeparture(
  requestReceivedAt: Date,
  departureStartsAt: Date,
): number {
  const received = new Date(requestReceivedAt.getTime() + JAKARTA_OFFSET_MS);
  const departure = new Date(departureStartsAt.getTime() + JAKARTA_OFFSET_MS);
  const receivedDay = Date.UTC(
    received.getUTCFullYear(),
    received.getUTCMonth(),
    received.getUTCDate(),
  );
  const departureDay = Date.UTC(
    departure.getUTCFullYear(),
    departure.getUTCMonth(),
    departure.getUTCDate(),
  );
  return Math.floor((departureDay - receivedDay) / DAY_MS);
}

function rescheduleWindowLabel(
  requestReceivedAt: string,
  departureStartsAt: string | null,
): 'NORMAL' | 'ADMIN_EXCEPTION' | 'REJECTED' | null {
  if (!requestReceivedAt || !departureStartsAt) return null;
  const days = jakartaCalendarDaysBeforeDeparture(
    new Date(dateTimeInputToIso(requestReceivedAt)),
    new Date(departureStartsAt),
  );
  if (days >= 7 && days <= 14) return 'NORMAL';
  if (days >= 0 && days <= 6) return 'ADMIN_EXCEPTION';
  return 'REJECTED';
}

const PAGE_SIZE = 25;

function money(value: string): string {
  return formatIdr(value) ?? 'Nominal tidak valid';
}

function date(value: string): string {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(parsed)
    : '—';
}

function paymentLabel(status: Booking['paymentStatus']): string {
  if (status === 'PAID') return 'Lunas';
  if (status === 'DEPOSIT_PAID') return 'DP Terbayar · Sisa Belum Lunas';
  return 'Perlu Pemeriksaan';
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Akun ini belum memiliki izin untuk membaca Booking.';
    return 'Data Booking gagal dimuat (' + error.code + ').';
  }
  return 'Terjadi kendala saat menghubungi backend.';
}

export function BookingManagementView() {
  const session = useAuthSession();
  const canRead = session.permissions.includes('booking.read');
  const canManageReschedule = session.permissions.includes('booking.reschedule.manage');
  const canReviewCancellation =
    (session.isOwner && session.mfaEnabled) ||
    session.permissions.includes('booking.cancellation.review');
  const [items, setItems] = useState<Booking[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailBookingId, setDetailBookingId] = useState<string | null>(null);
  const [rescheduleBooking, setRescheduleBooking] = useState<Booking | null>(null);
  const [cancellationBooking, setCancellationBooking] = useState<Booking | null>(null);
  const [rescheduleEligibility, setRescheduleEligibility] = useState<RescheduleEligibility | null>(
    null,
  );
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleBusy, setRescheduleBusy] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');
  const [rescheduleResult, setRescheduleResult] = useState<RescheduleResult | null>(null);
  const [selectedParticipantReferences, setSelectedParticipantReferences] = useState<string[]>([]);
  const [targetDepartureId, setTargetDepartureId] = useState('');
  const [requestReceivedAt, setRequestReceivedAt] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [requesterVerified, setRequesterVerified] = useState(false);
  const [specialApproval, setSpecialApproval] = useState(false);
  const [approvalReason, setApprovalReason] = useState('');

  async function openReschedule(item: Booking) {
    setCancellationBooking(null);
    setRescheduleBooking(item);
    setRescheduleEligibility(null);
    setRescheduleResult(null);
    setRescheduleError('');
    setSelectedParticipantReferences([]);
    setTargetDepartureId('');
    setRequestReceivedAt(dateTimeInput(new Date()));
    setRescheduleReason('');
    setRequesterVerified(false);
    setSpecialApproval(false);
    setApprovalReason('');
    setRescheduleLoading(true);
    try {
      const result = await apiRequest<RescheduleEligibility>(
        '/admin/bookings/' + encodeURIComponent(item.id) + '/reschedule-eligibility',
      );
      setRescheduleEligibility(result);
      setSelectedParticipantReferences(
        result.participants.filter((p) => p.eligible).map((p) => p.participantReference),
      );
      setTargetDepartureId(result.targetDepartures[0]?.departureId ?? '');
    } catch (cause) {
      setRescheduleError(
        cause instanceof ApiError
          ? 'Gagal memuat eligibility (' + cause.code + ').'
          : 'Gagal memuat data reschedule.',
      );
    } finally {
      setRescheduleLoading(false);
    }
  }

  function openCancellation(item: Booking) {
    setRescheduleBooking(null);
    setCancellationBooking(item);
  }

  function toggleParticipant(reference: string) {
    setSelectedParticipantReferences((current) =>
      current.includes(reference)
        ? current.filter((item) => item !== reference)
        : [...current, reference],
    );
  }

  const selectedParticipants =
    rescheduleEligibility?.participants.filter((p) =>
      selectedParticipantReferences.includes(p.participantReference),
    ) ?? [];
  const selectedWindows = selectedParticipants.map((participant) =>
    rescheduleWindowLabel(requestReceivedAt, participant.currentDepartureStartsAt),
  );
  const needsSpecialApproval = selectedWindows.includes('ADMIN_EXCEPTION');
  const requestOutsideAllowedWindow = selectedWindows.includes('REJECTED');

  async function submitRescheduleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rescheduleBooking || !targetDepartureId || selectedParticipantReferences.length === 0)
      return;
    setRescheduleBusy(true);
    setRescheduleError('');
    try {
      const body = {
        participantReferences: selectedParticipantReferences,
        targetDepartureId,
        requestReceivedAt: dateTimeInputToIso(requestReceivedAt),
        requesterVerified,
        reason: rescheduleReason.trim(),
        ...(needsSpecialApproval
          ? {
              specialApproval: { approved: specialApproval, approvalReason: approvalReason.trim() },
            }
          : {}),
      };
      const result = await apiRequest<RescheduleResult>(
        '/admin/bookings/' + encodeURIComponent(rescheduleBooking.id) + '/reschedules',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify(body),
        },
      );
      setRescheduleResult(result);
    } catch (cause) {
      setRescheduleError(
        cause instanceof ApiError
          ? 'Permintaan reschedule gagal (' + cause.code + '). Periksa izin dan MFA terbaru.'
          : 'Permintaan reschedule gagal.',
      );
    } finally {
      setRescheduleBusy(false);
    }
  }

  async function executeRescheduleRequest() {
    if (!rescheduleBooking || !rescheduleResult?.rescheduleRequestReference) return;
    setRescheduleBusy(true);
    setRescheduleError('');
    try {
      const result = await apiRequest<RescheduleResult>(
        '/admin/bookings/' +
          encodeURIComponent(rescheduleBooking.id) +
          '/reschedules/' +
          encodeURIComponent(rescheduleResult.rescheduleRequestReference) +
          '/execute',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({}),
        },
      );
      setRescheduleResult(result);
      await load(offset, appliedQuery);
    } catch (cause) {
      setRescheduleError(
        cause instanceof ApiError
          ? 'Eksekusi reschedule gagal (' + cause.code + '). Periksa izin dan MFA terbaru.'
          : 'Eksekusi reschedule gagal.',
      );
    } finally {
      setRescheduleBusy(false);
    }
  }

  async function load(nextOffset: number, search: string) {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(nextOffset) });
      if (search.trim()) params.set('q', search.trim());
      const result = await apiRequest<BookingResponse>('/admin/bookings?' + params.toString());
      setItems(result.data);
      setTotal(result.meta.total);
      setOffset(result.meta.offset);
    } catch (cause) {
      setError(errorMessage(cause));
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (canRead) void load(0, '');
    else setLoading(false);
  }, [canRead]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppliedQuery(query.trim());
    void load(0, query.trim());
  }

  function changePage(nextOffset: number) {
    void load(nextOffset, appliedQuery);
  }

  if (!canRead) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Booking</h2>
        <p className="mt-2 text-sm text-slate-600">Akun ini belum memiliki izin booking.read.</p>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Booking</h1>
          <p className="mt-1 text-sm text-slate-600">
            Hanya Booking yang sudah dikonfirmasi melalui pembayaran terverifikasi.
          </p>
        </div>
        <div className="text-sm text-slate-600">
          {total.toLocaleString('id-ID')} Booking terkonfirmasi
        </div>
      </header>

      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="booking-search">
          Cari Booking
        </label>
        <input
          id="booking-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari referensi, Booker, atau Trip"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Cari
        </button>
        <button
          type="button"
          disabled={loading && !appliedQuery}
          onClick={() => {
            setQuery('');
            setAppliedQuery('');
            void load(0, '');
          }}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          Reset
        </button>
      </form>

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}

      {detailBookingId ? (
        <BookingDetailPanel bookingId={detailBookingId} onClose={() => setDetailBookingId(null)} />
      ) : null}

      {cancellationBooking && canReviewCancellation ? (
        <BookingCancellationReviewPanel
          bookingId={cancellationBooking.id}
          bookingReference={cancellationBooking.bookingReference}
          tripTitle={cancellationBooking.tripTitle}
          onClose={() => setCancellationBooking(null)}
        />
      ) : null}

      {rescheduleBooking ? (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Reschedule peserta</h2>
              <p className="mt-1 text-sm text-slate-600">
                {rescheduleBooking.bookingReference} · {rescheduleBooking.tripTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRescheduleBooking(null)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
            >
              Tutup
            </button>
          </header>
          {rescheduleLoading ? (
            <p className="text-sm text-slate-500">
              Memuat eligibility peserta dan Departure tujuan…
            </p>
          ) : null}
          {rescheduleError ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              {rescheduleError}
            </p>
          ) : null}
          {rescheduleEligibility ? (
            <>
              <form onSubmit={submitRescheduleRequest} className="space-y-4">
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-slate-800">Peserta yang diminta</p>
                  {rescheduleEligibility.participants.map((participant) => (
                    <label
                      key={participant.participantReference}
                      className="flex cursor-pointer items-start gap-3 rounded-md border border-slate-200 p-3"
                    >
                      <input
                        type="checkbox"
                        checked={selectedParticipantReferences.includes(
                          participant.participantReference,
                        )}
                        onChange={() => toggleParticipant(participant.participantReference)}
                        disabled={!participant.eligible}
                        className="mt-1"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-900">
                          {participant.participantReference} ·{' '}
                          {participant.currentDeparture ?? 'Assignment tidak tersedia'}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Sisa {money(participant.remainingAmount)} ·{' '}
                          {Number(participant.remainingAmount) <= 0 ? 'Lunas' : 'Belum lunas'} ·
                          Deadline H-3{' '}
                          {participant.balanceDueAt ? date(participant.balanceDueAt) : '—'} ·{' '}
                          {!participant.eligible
                            ? 'Tidak eligible'
                            : rescheduleWindowLabel(
                                  requestReceivedAt,
                                  participant.currentDepartureStartsAt,
                                ) === 'ADMIN_EXCEPTION'
                              ? 'Pengecualian Admin H-6 sampai H-0'
                              : rescheduleWindowLabel(
                                    requestReceivedAt,
                                    participant.currentDepartureStartsAt,
                                  ) === 'NORMAL'
                                ? 'Jalur normal H-14 sampai H-7'
                                : 'Di luar jendela reschedule'}
                        </span>
                        {!participant.eligible ? (
                          <span className="mt-1 block text-xs text-red-700">
                            {participant.reasons.join(', ')}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  ))}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="block text-sm text-slate-700">
                    Departure tujuan
                    <select
                      value={targetDepartureId}
                      onChange={(event) => setTargetDepartureId(event.target.value)}
                      required
                      className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Pilih Departure</option>
                      {rescheduleEligibility.targetDepartures.map((target) => (
                        <option key={target.departureId} value={target.departureId}>
                          {target.departureReference} · {date(target.startsAt)} · sisa kapasitas{' '}
                          {target.remainingCapacityUnits}
                          {target.existingBookingCohort ? ' · cohort Booking tersedia' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm text-slate-700">
                    Waktu pesan WhatsApp diterima (WIB)
                    <input
                      type="datetime-local"
                      value={requestReceivedAt}
                      onChange={(event) => setRequestReceivedAt(event.target.value)}
                      required
                      className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                    <span className="mt-1 block text-xs text-slate-500">
                      Jendela normal H-14 sampai H-7; pengecualian Admin H-6 sampai H-0.
                    </span>
                  </label>
                </div>
                <label className="block text-sm text-slate-700">
                  Alasan peserta
                  <textarea
                    value={rescheduleReason}
                    onChange={(event) => setRescheduleReason(event.target.value)}
                    minLength={5}
                    maxLength={1000}
                    required
                    rows={3}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="flex items-start gap-2 rounded-md border border-slate-200 p-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={requesterVerified}
                    onChange={(event) => setRequesterVerified(event.target.checked)}
                    required
                    className="mt-1"
                  />
                  Saya sudah memverifikasi pemohon melalui nomor WhatsApp terdaftar atau prosedur
                  operasional setara.
                </label>
                {requestOutsideAllowedWindow ? (
                  <p
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                  >
                    Waktu pesan berada di luar jendela reschedule yang diizinkan (H-14 sampai H-0,
                    kalender WIB). Permintaan tidak dapat dicatat.
                  </p>
                ) : null}
                {needsSpecialApproval ? (
                  <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
                    <label className="flex items-center gap-2 text-sm font-medium text-amber-950">
                      <input
                        type="checkbox"
                        checked={specialApproval}
                        onChange={(event) => setSpecialApproval(event.target.checked)}
                      />
                      Saya menyetujui pengecualian Admin untuk permintaan WhatsApp ini
                    </label>
                    <textarea
                      value={approvalReason}
                      onChange={(event) => setApprovalReason(event.target.value)}
                      minLength={8}
                      maxLength={500}
                      rows={2}
                      placeholder="Alasan persetujuan Admin"
                      className="block w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                ) : null}
                <button
                  type="submit"
                  disabled={
                    rescheduleBusy ||
                    rescheduleLoading ||
                    selectedParticipantReferences.length === 0 ||
                    !targetDepartureId ||
                    !requesterVerified ||
                    rescheduleReason.trim().length < 5 ||
                    (needsSpecialApproval &&
                      (!specialApproval || approvalReason.trim().length < 8)) ||
                    requestOutsideAllowedWindow
                  }
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {rescheduleBusy ? 'Memproses…' : 'Catat permintaan reschedule'}
                </button>
              </form>
              {rescheduleResult ? (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <p className="text-sm font-semibold text-slate-900">
                    Request {rescheduleResult.rescheduleRequestReference} ·{' '}
                    {rescheduleResult.status}
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {rescheduleResult.participants.map((participant, index) => (
                      <li key={participant.participantReference + index}>
                        {participant.participantReference}: {participant.status}
                        {participant.reason ? ' · ' + participant.reason : ''}
                      </li>
                    ))}
                  </ul>
                  {['READY', 'AWAITING_PAYMENT', 'PARTIALLY_EXECUTED'].includes(
                    rescheduleResult.status,
                  ) &&
                  rescheduleResult.participants.some((participant) =>
                    ['ELIGIBLE', 'AWAITING_PAYMENT'].includes(participant.status),
                  ) ? (
                    <button
                      type="button"
                      onClick={() => void executeRescheduleRequest()}
                      disabled={rescheduleBusy}
                      className="rounded-md border border-emerald-700 px-4 py-2 text-sm font-medium text-emerald-800 disabled:opacity-50"
                    >
                      {rescheduleBusy
                        ? 'Memproses…'
                        : rescheduleResult.status === 'AWAITING_PAYMENT'
                          ? 'Periksa pembayaran & lanjutkan eksekusi'
                          : 'Eksekusi reschedule peserta eligible'}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Booking</th>
                <th className="px-4 py-3 font-semibold">Trip / Departure</th>
                <th className="px-4 py-3 font-semibold">Booker</th>
                <th className="px-4 py-3 text-right font-semibold">Peserta</th>
                <th className="px-4 py-3 font-semibold">Pembayaran</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
                <th className="px-4 py-3 text-right font-semibold">Terbayar</th>
                <th className="px-4 py-3 text-right font-semibold">Sisa</th>
                {canManageReschedule || canReviewCancellation ? (
                  <th className="px-4 py-3 font-semibold">Aksi</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={canManageReschedule || canReviewCancellation ? 9 : 8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Memuat Booking…
                  </td>
                </tr>
              ) : null}
              {!loading && items.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManageReschedule || canReviewCancellation ? 9 : 8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    {error ? 'Data belum dapat ditampilkan.' : 'Belum ada Booking terkonfirmasi.'}
                  </td>
                </tr>
              ) : null}
              {!loading
                ? items.map((item) => (
                    <tr key={item.id} className="align-top">
                      <td className="px-4 py-4">
                        <div className="font-semibold text-slate-900">{item.bookingReference}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          Konfirmasi {date(item.confirmedAt)}
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetailBookingId(item.id)}
                          className="mt-2 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Detail
                        </button>
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-medium text-slate-900">{item.tripTitle}</div>
                        <div className="mt-1 space-y-1 text-xs text-slate-600">
                          {item.departureCohorts?.length ? (
                            item.departureCohorts.map((cohort) => (
                              <div key={cohort.departureId}>
                                {cohort.departureReference} · {date(cohort.startsAt)} ·{' '}
                                {cohort.activeParticipantCount} peserta aktif
                              </div>
                            ))
                          ) : (
                            <div>
                              {item.departureReference} · {date(item.departureStartsAt)} · Departure
                              checkout
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-slate-800">{item.bookerName}</td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-800">
                        {item.participantCount}
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-medium text-slate-900">{item.paymentType}</div>
                        <div className="mt-1 max-w-[210px] text-xs text-slate-600">
                          {paymentLabel(item.paymentStatus)}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-800">
                        {money(item.bookingTotal)}
                      </td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-800">
                        {money(item.paidAmount)}
                      </td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-800">
                        {money(item.remainingAmount)}
                      </td>
                      {canManageReschedule || canReviewCancellation ? (
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            {canManageReschedule ? (
                              <button
                                type="button"
                                onClick={() => void openReschedule(item)}
                                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Reschedule
                              </button>
                            ) : null}
                            {canReviewCancellation ? (
                              <button
                                type="button"
                                onClick={() => openCancellation(item)}
                                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Pembatalan
                              </button>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))
                : null}
            </tbody>
          </table>
        </div>
        <footer className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span>
            Menampilkan {total === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE_SIZE, total)} dari{' '}
            {total}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => changePage(Math.max(0, offset - PAGE_SIZE))}
              disabled={loading || offset === 0}
              className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => changePage(offset + PAGE_SIZE)}
              disabled={loading || offset + PAGE_SIZE >= total}
              className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}
