'use client';

import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';

type Expense = {
  id: string;
  expenseCategoryId: string;
  categoryName: string;
  amount: string;
  currency: string;
  occurredAt: string;
  description: string | null;
  status: string;
  hasAttachment: boolean;
  voidReason: string | null;
  voidedAt: string | null;
};

function formatMoney(amount: string, currency: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  try {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function ExpenseManagementView() {
  const [items, setItems] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void apiRequest<{ data: Expense[]; meta: { limit: number; offset: number } }>('/admin/finance/expenses?limit=100&offset=0')
      .then((result) => { if (active) setItems(result.data); })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof ApiError ? cause.code : 'FINANCE_EXPENSE_READ_FAILED');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <section className="space-y-6">
      <header className="border-b border-slate-300 pb-6">
        <p className="text-sm font-medium text-forest">Ruang kerja · FINANCE</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Pencatatan pengeluaran</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
          Metadata Expense tercatat ditampilkan dari backend. Nilai di sini bukan perhitungan pajak atau laba.
        </p>
      </header>
      {loading ? <p role="status" className="py-8 text-sm text-ink-secondary">Memuat pengeluaran…</p>
        : error ? <div role="alert" className="border-y border-red-300 py-6 text-sm text-red-800">Data pengeluaran tidak dapat dimuat ({error}). Periksa sesi dan permission Finance.</div>
        : items.length === 0 ? <div className="border-y border-slate-300 py-8"><h2 className="font-editorial text-2xl text-ink">Belum ada pengeluaran tercatat</h2><p className="mt-2 text-sm text-ink-secondary">Data akan muncul setelah Expense dicatat melalui workflow Finance.</p></div>
        : <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-surface text-xs text-ink-secondary"><tr>
              <th className="px-4 py-3 font-medium">Tanggal</th><th className="px-4 py-3 font-medium">Kategori / rincian</th>
              <th className="px-4 py-3 font-medium">Nominal</th><th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Lampiran</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => <tr key={item.id} className="hover:bg-surface">
                <td className="px-4 py-4 text-sm text-ink-secondary">{new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(item.occurredAt))}</td>
                <th className="px-4 py-4 text-sm font-medium text-ink">{item.categoryName}<span className="mt-1 block font-normal text-xs text-ink-muted">{item.description ?? '—'}</span></th>
                <td className="px-4 py-4 text-sm tabular-nums text-ink">{formatMoney(item.amount, item.currency)}</td>
                <td className="px-4 py-4 text-xs font-medium text-forest">{item.status}</td>
                <td className="px-4 py-4 text-sm text-ink-secondary">{item.hasAttachment ? 'Tersedia' : '—'}</td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
  );
}
