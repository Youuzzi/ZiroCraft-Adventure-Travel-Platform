'use client';

import { useEffect, useState } from 'react';
import { formatIdr } from '@/lib/money';
import { ApiError, apiRequest } from '@/lib/api/client';

type SnapshotLine = {
  type: string;
  description: string;
  quantity: string;
  unitAmount: string;
  lineTotal: string;
};

type BookingDetail = {
  id: string;
  bookingReference: string;
  bookingStatus: string;
  participationType: string;
  confirmedAt: string | null;
  createdAt: string;
  participantCount: number;
  currency: string;
  trip: { slug: string; title: string };
  participants: Array<{
    participantReference: string;
    status: string;
    currentDepartureReference: string | null;
    currentDepartureStartsAt: string | null;
  }>;
  departure: { reference: string; startsAt: string; endsAt: string };
  priceSnapshot: {
    currency: string;
    subtotal: string;
    discountTotal: string;
    feeTotal: string;
    taxTotal: string;
    grandTotal: string;
    source: Record<string, unknown> | null;
    lines: SnapshotLine[];
  } | null;
  refundPolicySnapshot: {
    code: string;
    version: number;
    rules: Record<string, unknown>;
    capturedAt: string;
  } | null;
  payment: {
    plan: string;
    status: string;
    amountDue: string;
    depositAmount: string | null;
    depositDueAt: string | null;
    balanceDueAt: string | null;
    paidAmount: string;
    remainingAmount: string;
  } | null;
};

type BookingDetailPanelProps = {
  bookingId: string;
  onClose: () => void;
};

function displayMoney(value: string | null, currency: string): string {
  if (value === null) return '—';
  return currency === 'IDR' ? (formatIdr(value) ?? 'Nominal tidak valid') : `${value} ${currency}`;
}

function displayDate(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
    : '—';
}

export function BookingDetailPanel({ bookingId, onClose }: BookingDetailPanelProps) {
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const participantGroups = new Map<string, BookingDetail['participants']>();
  for (const participant of detail?.participants ?? []) {
    const departure = participant.currentDepartureReference ?? 'Belum ada Departure aktif';
    const group = participantGroups.get(departure) ?? [];
    group.push(participant);
    participantGroups.set(departure, group);
  }

  useEffect(() => {
    let active = true;
    void apiRequest<{ data: BookingDetail }>(`/admin/bookings/${encodeURIComponent(bookingId)}`)
      .then((result) => {
        if (active) setDetail(result.data);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(
          cause instanceof ApiError
            ? `Detail Booking gagal dimuat (${cause.code}).`
            : 'Detail Booking gagal dimuat.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId]);

  return (
    <section
      aria-label="Detail Booking"
      aria-modal="true"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/40 p-4 sm:p-8"
      role="dialog"
    >
      <div className="mx-auto max-w-4xl space-y-5 rounded-xl bg-white p-5 shadow-xl sm:p-7">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-950">Detail Booking</h2>
            {detail ? (
              <p className="mt-1 text-sm text-slate-600">{detail.bookingReference}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
        </header>

        {loading ? <p className="text-sm text-slate-600">Memuat detail Booking…</p> : null}
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </p>
        ) : null}
        {detail ? (
          <>
            <section className="grid gap-3 rounded-lg border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="text-xs text-slate-500">Status</span>
                <p className="font-medium">{detail.bookingStatus}</p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Tipe partisipasi</span>
                <p className="font-medium">{detail.participationType}</p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Peserta</span>
                <p className="font-medium">{detail.participantCount}</p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Dikonfirmasi</span>
                <p className="font-medium">{displayDate(detail.confirmedAt)}</p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-xs text-slate-500">Trip</span>
                <p className="font-medium">{detail.trip.title}</p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-xs text-slate-500">Departure asal checkout</span>
                <p className="font-medium">
                  {detail.departure.reference} · {displayDate(detail.departure.startsAt)}
                </p>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold text-slate-900">Peserta dan Departure aktif</h3>
              {participantGroups.size ? (
                [...participantGroups.entries()].map(([departureReference, participants]) => (
                  <div key={departureReference} className="rounded-lg border border-slate-200 p-4">
                    <h4 className="text-sm font-medium text-slate-800">{departureReference}</h4>
                    <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                      {participants.map((participant) => (
                        <li
                          key={participant.participantReference}
                          className="rounded-md bg-slate-50 px-3 py-1.5"
                        >
                          {participant.participantReference} · {participant.status}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-600">Daftar peserta tidak tersedia.</p>
              )}
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold text-slate-900">Snapshot harga</h3>
              {detail.priceSnapshot ? (
                <>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Item</th>
                          <th className="px-3 py-2 text-right">Jumlah</th>
                          <th className="px-3 py-2 text-right">Harga satuan</th>
                          <th className="px-3 py-2 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.priceSnapshot.lines.map((line, index) => (
                          <tr key={`${line.type}-${index}`}>
                            <td className="px-3 py-2">{line.description}</td>
                            <td className="px-3 py-2 text-right">{line.quantity}</td>
                            <td className="px-3 py-2 text-right">
                              {displayMoney(line.unitAmount, detail.priceSnapshot!.currency)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {displayMoney(line.lineTotal, detail.priceSnapshot!.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-right text-sm font-semibold text-slate-900">
                    Total snapshot:{' '}
                    {displayMoney(detail.priceSnapshot.grandTotal, detail.priceSnapshot.currency)}
                  </p>
                  {detail.priceSnapshot.source ? (
                    <details className="rounded-lg border border-slate-200 p-3 text-sm">
                      <summary className="cursor-pointer font-medium">
                        Snapshot Trip dan Meeting Point
                      </summary>
                      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs text-slate-600">
                        {JSON.stringify(detail.priceSnapshot.source, null, 2)}
                      </pre>
                    </details>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-slate-600">Snapshot harga tidak tersedia.</p>
              )}
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-900">Pembayaran</h3>
                {detail.payment ? (
                  <dl className="mt-2 space-y-1 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt>Rencana</dt>
                      <dd>{detail.payment.plan}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Status kewajiban</dt>
                      <dd>{detail.payment.status}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Jumlah dibayar</dt>
                      <dd>{displayMoney(detail.payment.paidAmount, detail.currency)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Sisa gross kewajiban</dt>
                      <dd>{displayMoney(detail.payment.remainingAmount, detail.currency)}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-2 text-sm text-slate-600">
                    Kewajiban pembayaran tidak tersedia.
                  </p>
                )}
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-900">Snapshot kebijakan refund</h3>
                {detail.refundPolicySnapshot ? (
                  <>
                    <p className="mt-2 text-sm">
                      {detail.refundPolicySnapshot.code} · v{detail.refundPolicySnapshot.version}
                    </p>
                    <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-slate-600">
                      {JSON.stringify(detail.refundPolicySnapshot.rules, null, 2)}
                    </pre>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-slate-600">
                    Snapshot kebijakan refund tidak tersedia.
                  </p>
                )}
              </div>
            </section>
          </>
        ) : null}
      </div>
    </section>
  );
}
