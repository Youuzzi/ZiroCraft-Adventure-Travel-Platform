'use client';

import { useEffect, useState } from 'react';
import { formatIdr } from '@/lib/money';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';

type Tx = {
  id: string;
  transactionReference: string;
  bookingReference: string;
  stage: string;
  amount: string;
  receivedAt: string;
  paymentType: string | null;
  providerStatus: string | null;
  providerTransactionStatus: string | null;
  tripTitle: string;
  packageName: string | null;
  departureReference: string;
  departureStartsAt: string | null;
  bookingTotal: string;
};
type Page = { data: Tx[]; meta: { total: number; hasNextPage: boolean } };
type Obligation = {
  bookingReference: string;
  amountDue: string;
  status: string;
  recognizedPaid: string;
  collectibleOutstanding: string;
  recognizedTransactionCount: number;
  tripTitle: string;
  packageName: string | null;
  departureReference: string;
  departureStartsAt: string | null;
  bookingTotal: string;
};
type AllocationMeta = {
  bookingReference: string;
  bookingTotal: string;
  currency: string;
  tripTitle: string;
  packageName: string | null;
  departureReference: string;
  departureStartsAt: string | null;
};
type Reconciliation = {
  statement_provider: string;
  settlement_account_reference: string;
  statement_line_reference: string;
  reconciled_amount: string;
  currency: string;
  reconciled_at: string;
  discrepancy_status: 'MATCHED' | 'REVERSED';
};
type Allocation = {
  participantReference: string;
  status: string;
  amountDue: string;
  paidAmount: string;
  remainingAmount: string;
  refundableCeiling: string;
  forfeitedAmount: string;
};
const money = (value: string) => formatIdr(value) ?? 'Nominal tidak valid';
const dateTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '—';
const stageLabel = (value: string) => {
  if (value === 'DEPOSIT') return 'DP';
  if (value === 'BALANCE') return 'Pelunasan';
  if (value === 'FULL') return 'Lunas penuh';
  return value;
};
const paymentMethodLabel = (value: string | null | undefined) =>
  value ? value.replaceAll('_', ' ').toUpperCase() : 'Belum tercatat';
const providerStatusLabel = (value: string | null | undefined) => {
  if (!value) return 'Belum tersedia';
  const labels: Record<string, string> = {
    settlement: 'Berhasil',
    capture: 'Berhasil',
    pending: 'Menunggu',
    deny: 'Ditolak',
    expire: 'Kedaluwarsa',
    cancel: 'Dibatalkan',
    failure: 'Gagal',
  };
  return labels[value.toLowerCase()] ?? value;
};
const participantStatusLabel = (value: string) => {
  if (value === 'ACTIVE') return 'Aktif';
  if (value === 'CANCELLED') return 'Dibatalkan';
  if (value === 'FORFEITED') return 'Hangus';
  return value;
};
const detailFields: Array<[string, string]> = [
  ['transactionReference', 'Referensi transaksi'],
  ['bookingReference', 'Kode Booking'],
  ['provider', 'Penyedia pembayaran'],
  ['providerOrderReference', 'Referensi pesanan'],
  ['providerTransactionReference', 'Referensi transaksi provider'],
  ['providerReference', 'Referensi provider'],
  ['paymentType', 'Metode pembayaran'],
  ['providerStatus', 'Status provider'],
  ['providerTransactionStatus', 'Status transaksi provider'],
  ['stage', 'Tahap pembayaran'],
  ['amount', 'Nominal transaksi'],
  ['currency', 'Mata uang'],
  ['tripTitle', 'Perjalanan'],
  ['packageName', 'Paket'],
  ['departureReference', 'Kode keberangkatan'],
  ['departureStartsAt', 'Tanggal keberangkatan'],
  ['providerTransactionAt', 'Waktu transaksi provider'],
  ['providerExpiresAt', 'Batas waktu pembayaran'],
  ['bookingTotal', 'Total Booking'],
  ['receivedAt', 'Waktu diterima sistem'],
];

function formatDetailValue(key: string, value: unknown): string {
  if (key === 'amount' || key === 'bookingTotal') return money(String(value ?? '0'));
  if (key === 'paymentType') return paymentMethodLabel(String(value ?? ''));
  if (key === 'providerStatus' || key === 'providerTransactionStatus') {
    return providerStatusLabel(value == null ? null : String(value));
  }
  if (key === 'stage') return stageLabel(String(value ?? ''));
  if (
    [
      'receivedAt',
      'providerTransactionAt',
      'providerExpiresAt',
      'departureStartsAt',
    ].includes(key) &&
    value
  ) {
    return dateTime(String(value));
  }
  return String(value ?? '—');
}

const cls = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';

export function PaymentReadView() {
  const session = useAuthSession();
  const owner = session.isOwner && session.mfaEnabled;
  const canTransactions = owner || session.permissions.includes('payment.transaction.read');
  const canObligations = owner || session.permissions.includes('payment.obligation.read');
  const canAllocations = owner || session.permissions.includes('payment.allocation.read');
  const canParticipants = owner || session.permissions.includes('participant.read');
  const canReconciliation = owner || session.permissions.includes('finance.reconciliation.read');
  const [page, setPage] = useState(1);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [meta, setMeta] = useState<Page['meta'] | null>(null);
  const [obligationBookingReference, setObligationBookingReference] = useState('');
  const [obligation, setObligation] = useState<Obligation | null>(null);
  const [allocationBookingReference, setAllocationBookingReference] = useState('');
  const [allocationMeta, setAllocationMeta] = useState<AllocationMeta | null>(null);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [participantNames, setParticipantNames] = useState<Record<string, string>>({});
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [reconciliations, setReconciliations] = useState<Reconciliation[]>([]);
  const [reconciliationLoading, setReconciliationLoading] = useState(false);
  const [reconciliationError, setReconciliationError] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canTransactions) return;
    void apiRequest<Page>('/admin/payments/transactions?page=' + page + '&pageSize=20')
      .then((result) => {
        setTransactions(result.data);
        setMeta(result.meta);
      })
      .catch((cause: unknown) =>
        setError(
          cause instanceof ApiError
            ? 'Transaksi gagal dimuat (' + cause.code + ').'
            : 'Transaksi gagal dimuat.',
        ),
      );
  }, [canTransactions, page]);
  const participantBookingReference = detail?.['bookingReference']
    ? String(detail['bookingReference'])
    : allocationMeta?.bookingReference ?? null;

  useEffect(() => {
    if (!canParticipants || !participantBookingReference) {
      setParticipantNames({});
      return;
    }
    let active = true;
    void apiRequest<{
      data: Array<{
        participantReference: string;
        participantName: string | null;
      }>;
    }>(
      '/admin/participants?q=' +
        encodeURIComponent(participantBookingReference) +
        '&limit=100&nameOnly=true',
    )
      .then((result) => {
        if (!active) return;
        setParticipantNames(
          Object.fromEntries(
            result.data
              .filter((item) => item.participantName)
              .map((item) => [item.participantReference, item.participantName as string]),
          ),
        );
      })
      .catch(() => {
        if (active) setParticipantNames({});
      });
    return () => {
      active = false;
    };
  }, [canParticipants, participantBookingReference]);

  useEffect(() => {
    if (!canReconciliation || !detail?.['id']) {
      setReconciliations([]);
      setReconciliationLoading(false);
      setReconciliationError(false);
      return;
    }
    let active = true;
    setReconciliationLoading(true);
    setReconciliationError(false);
    void apiRequest<Reconciliation[]>(
      '/admin/finance/reconciliations?sourceType=PAYMENT_TRANSACTION&sourceId=' +
        encodeURIComponent(String(detail['id'])) +
        '&limit=20&offset=0',
    )
      .then((result) => {
        if (active) setReconciliations(result);
      })
      .catch(() => {
        if (active) {
          setReconciliations([]);
          setReconciliationError(true);
        }
      })
      .finally(() => {
        if (active) setReconciliationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canReconciliation, detail?.['id']]);

  async function loadObligation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      setObligation(
        (
          await apiRequest<{ data: Obligation }>(
            '/admin/payments/obligations/by-booking/' +
              encodeURIComponent(obligationBookingReference.trim()),
          )
        ).data,
      );
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? 'Kewajiban gagal dimuat (' + cause.code + ').'
          : 'Kewajiban gagal dimuat.',
      );
      setObligation(null);
    }
  }
  async function loadAllocations(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      const result = await apiRequest<{ data: Allocation[]; meta: AllocationMeta }>(
        '/admin/bookings/payment-allocations/by-reference/' +
          encodeURIComponent(allocationBookingReference.trim()),
      );
      setAllocations(result.data);
      setAllocationMeta(result.meta);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? 'Alokasi gagal dimuat (' + cause.code + ').'
          : 'Alokasi gagal dimuat.',
      );
      setAllocations([]);
      setAllocationMeta(null);
    }
  }
  async function loadDetail(id: string) {
    setError('');
    try {
      setDetail(
        (
          await apiRequest<{ data: Record<string, unknown> }>(
            '/admin/payments/transactions/' + encodeURIComponent(id),
          )
        ).data,
      );
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? 'Detail transaksi gagal dimuat (' + cause.code + ').'
          : 'Detail transaksi gagal dimuat.',
      );
    }
  }
  if (!canTransactions && !canObligations && !canAllocations) return null;
  return (
    <section
      aria-labelledby="payment-read-title"
      className="space-y-5 rounded-xl border border-slate-200 bg-white p-5"
    >
      <header>
        <h2 id="payment-read-title" className="text-xl font-semibold text-slate-950">
          Fakta pembayaran
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Hanya membaca fakta finansial yang sudah tercatat. Tidak mengubah transaksi, saldo, atau
          ledger.
        </p>
      </header>
      {error ? (
        <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
      {canTransactions ? (
        <section className="space-y-3">
          <h3 className="font-semibold">Transaksi pembayaran yang sudah diakui</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-slate-500">
                  <th className="p-2">Referensi</th>
                  <th className="p-2">Booking</th>
                  <th className="p-2">Perjalanan / Keberangkatan</th>
                  <th className="p-2">Metode</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Tahap</th>
                  <th className="p-2 text-right">Nominal</th>
                  <th className="p-2">Diterima</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {transactions.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="p-2">{item.transactionReference}</td>
                    <td className="p-2">{item.bookingReference}</td>
                    <td className="p-2">
                      <div>{item.tripTitle}</div>
                      <div className="text-xs text-slate-500">
                        {item.packageName ? item.packageName + ' · ' : ''}
                        {item.departureReference}
                      </div>
                    </td>
                    <td className="p-2">{paymentMethodLabel(item.paymentType)}</td>
                    <td className="p-2">
                      {providerStatusLabel(item.providerTransactionStatus ?? item.providerStatus)}
                    </td>
                    <td className="p-2">{stageLabel(item.stage)}</td>
                    <td className="p-2 text-right">{money(item.amount)}</td>
                    <td className="p-2">{dateTime(item.receivedAt)}</td>
                    <td className="p-2">
                      <button
                        type="button"
                        className="text-emerald-800 underline"
                        onClick={() => void loadDetail(item.id)}
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <button
              className={cls}
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Sebelumnya
            </button>
            <span>
              Halaman {page} · {meta?.total ?? 0} transaksi
            </span>
            <button
              className={cls}
              disabled={!meta?.hasNextPage}
              onClick={() => setPage((value) => value + 1)}
            >
              Berikutnya
            </button>
          </div>
        </section>
      ) : null}
      {detail ? (
        <section className="rounded-lg bg-slate-50 p-4" aria-label="Detail transaksi pembayaran">
          <h3 className="font-semibold">Detail transaksi</h3>
          <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            {detailFields.map(([key, label]) => (
              <div key={key}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="break-all">{formatDetailValue(key, detail[key])}</dd>
              </div>
            ))}
          </dl>
          {Array.isArray(detail['allocations']) ? (
            <div className="mt-3 overflow-x-auto">
              <h4 className="mb-2 text-sm font-semibold">Alokasi peserta pada transaksi</h4>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-slate-500">
                    <th className="p-2">Peserta</th>
                    <th className="p-2 text-right">Nominal</th>
                    <th className="p-2">Tahap</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail['allocations'] as Array<Record<string, unknown>>).map((item, index) => (
                    <tr
                      key={String(item['participantReference']) + index}
                      className="border-b border-slate-100"
                    >
                      <td className="p-2">
                        {participantNames[String(item['participantReference'])] ??
                          String(item['participantReference'] ?? '—')}
                      </td>
                      <td className="p-2 text-right">
                        {money(String(item['allocatedAmount'] ?? '0'))}
                      </td>
                      <td className="p-2">{stageLabel(String(item['stage'] ?? '—'))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <section className="mt-4 rounded-lg border border-slate-200 bg-white p-3 text-sm">
            <h4 className="font-semibold">Pencocokan rekening</h4>
            {!canReconciliation ? (
              <p className="mt-1 text-slate-600">
                Perlu izin Rekonsiliasi Keuangan untuk melihat data rekening yang cocok.
              </p>
            ) : reconciliationLoading ? (
              <p className="mt-1 text-slate-600">Memuat pencocokan rekening…</p>
            ) : reconciliationError ? (
              <p className="mt-1 text-red-700">
                Data rekonsiliasi tidak dapat dimuat. Coba buka kembali detail transaksi.
              </p>
            ) : reconciliations.length ? (
              <div className="mt-2 space-y-2">
                {reconciliations.map((item, index) => (
                  <div
                    key={item.statement_line_reference + index}
                    className="border-t border-slate-100 pt-2"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <strong>{item.statement_provider}</strong>
                      <span>
                        {item.discrepancy_status === 'REVERSED' ? 'Pencocokan dibalik' : 'Cocok'}
                      </span>
                    </div>
                    <div>Nominal baris rekening: {money(item.reconciled_amount)}</div>
                    <div className="text-xs text-slate-500">
                      Rekening {item.settlement_account_reference} · Baris{' '}
                      {item.statement_line_reference} ·{' '}
                      {dateTime(item.reconciled_at)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-slate-600">
                Belum ada baris rekening yang dicocokkan dengan transaksi ini.
              </p>
            )}
          </section>
          <div
            className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"
          >
            <p>
              Biaya gateway, pajak atas biaya gateway, dan total potongan: belum tersedia pada data
              transaksi yang tersimpan.
            </p>
            <p className="mt-1">
              Net settlement: belum dapat dipastikan dari transaksi ini. Periksa pencocokan
              rekening pada Rekonsiliasi Keuangan; nominal transaksi bukan otomatis nominal bersih
              yang diterima.
            </p>
          </div>
          <button type="button" className="mt-3 text-sm underline" onClick={() => setDetail(null)}>
            Tutup
          </button>
        </section>
      ) : null}
      {canObligations ? (
        <section className="space-y-3 border-t border-slate-200 pt-4">
          <h3 className="font-semibold">Ringkasan kewajiban pembayaran</h3>
          <form onSubmit={(event) => void loadObligation(event)} className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="payment-obligation-booking-reference">
              Referensi Booking
            </label>
            <input
              id="payment-obligation-booking-reference"
              className={cls + ' min-w-72'}
              value={obligationBookingReference}
              onChange={(event) => setObligationBookingReference(event.target.value)}
              placeholder="Contoh: NUN-BOOKING-0001"
              required
            />
            <button className={cls}>Baca kewajiban</button>
          </form>
          {obligation ? (
            <dl className="grid gap-2 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <div>Booking: {obligation.bookingReference}</div>
              <div>Perjalanan: {obligation.tripTitle}</div>
              <div>Paket: {obligation.packageName ?? 'Tidak ada paket khusus'}</div>
              <div>
                Keberangkatan: {obligation.departureReference} ·{' '}
                {dateTime(obligation.departureStartsAt)}
              </div>
              <div>Total Booking: {money(obligation.bookingTotal)}</div>
              <div>Status: {obligation.status}</div>
              <div>Jumlah kewajiban: {money(obligation.amountDue)}</div>
              <div>Dibayar dan diakui: {money(obligation.recognizedPaid)}</div>
              <div>Saldo dapat ditagih: {money(obligation.collectibleOutstanding)}</div>
              <div>Transaksi diakui: {obligation.recognizedTransactionCount}</div>
            </dl>
          ) : null}
        </section>
      ) : null}
      {canAllocations ? (
        <section className="space-y-3 border-t border-slate-200 pt-4">
          <h3 className="font-semibold">Rincian pembayaran per peserta</h3>
          <form onSubmit={(event) => void loadAllocations(event)} className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="payment-allocation-booking-reference">
              Referensi Booking
            </label>
            <input
              id="payment-allocation-booking-reference"
              className={cls + ' min-w-72'}
              value={allocationBookingReference}
              onChange={(event) => setAllocationBookingReference(event.target.value)}
              placeholder="Contoh: NUN-BOOKING-0001"
              required
            />
            <button className={cls}>Baca alokasi</button>
          </form>
          {allocationMeta ? (
            <div className="rounded-lg bg-slate-50 p-4 text-sm">
              <div className="font-semibold">{allocationMeta.tripTitle}</div>
              <div className="mt-1 text-slate-600">
                {allocationMeta.packageName ? allocationMeta.packageName + ' · ' : ''}
                {allocationMeta.departureReference} · {dateTime(allocationMeta.departureStartsAt)}
              </div>
              <div className="mt-2">
                Total Booking: <strong>{money(allocationMeta.bookingTotal)}</strong>
              </div>
            </div>
          ) : null}
          {allocations.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-slate-500">
                    <th className="p-2">Referensi peserta</th>
                    <th className="p-2 text-right">Jatuh pada peserta</th>
                    <th className="p-2 text-right">Dibayar</th>
                    <th className="p-2 text-right">Sisa</th>
                    <th className="p-2">Status</th>
                    <th className="p-2 text-right">Batas refund tersisa</th>
                    <th className="p-2 text-right">Nilai hangus</th>
                  </tr>
                </thead>
                <tbody>
                  {allocations.map((item) => (
                    <tr key={item.participantReference} className="border-b border-slate-100">
                      <td className="p-2">
                        <div>
                          {participantNames[item.participantReference] ?? item.participantReference}
                        </div>
                        {participantNames[item.participantReference] ? (
                          <div className="text-xs text-slate-500">{item.participantReference}</div>
                        ) : null}
                      </td>
                      <td className="p-2 text-right">{money(item.amountDue)}</td>
                      <td className="p-2 text-right">{money(item.paidAmount)}</td>
                      <td className="p-2 text-right">{money(item.remainingAmount)}</td>
                      <td className="p-2">{participantStatusLabel(item.status)}</td>
                      <td className="p-2 text-right">{money(item.refundableCeiling)}</td>
                      <td className="p-2 text-right">{money(item.forfeitedAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ) : null}
    </section>
  );
}
