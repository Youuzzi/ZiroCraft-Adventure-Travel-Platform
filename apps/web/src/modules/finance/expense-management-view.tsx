'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';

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
type ExpenseCategory = { id: string; name: string };
type ExpenseDraft = { expenseCategoryId: string; amount: string; currency: string; occurredAt: string; description: string };

function localDateTimeValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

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
  const session = useAuthSession();
  const canCreateExpense = (session.isOwner && session.mfaEnabled) || session.permissions.includes('finance.expense.create');
  const [items, setItems] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState('');
  const [draft, setDraft] = useState<ExpenseDraft>({
    expenseCategoryId: '', amount: '', currency: 'IDR', occurredAt: localDateTimeValue(), description: '',
  });
  const idempotencyKeyRef = useRef<string | null>(null);

  function updateDraft(patch: Partial<ExpenseDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  async function loadExpenses() {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest<{ data: Expense[]; meta: { limit: number; offset: number } }>('/admin/finance/expenses?limit=100&offset=0');
      setItems(result.data);
    } catch (cause: unknown) {
      setError(cause instanceof ApiError ? cause.code : 'FINANCE_EXPENSE_READ_FAILED');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    void apiRequest<{ data: Expense[]; meta: { limit: number; offset: number } }>('/admin/finance/expenses?limit=100&offset=0')
      .then((result) => { if (active) setItems(result.data); })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof ApiError ? cause.code : 'FINANCE_EXPENSE_READ_FAILED');
      })
      .finally(() => { if (active) setLoading(false); });
    void apiRequest<{ data: ExpenseCategory[] }>('/admin/finance/expenses/categories')
      .then((result) => { if (active) setCategories(result.data); })
      .catch((cause: unknown) => {
        if (active) setCategoryError(cause instanceof ApiError ? cause.code : 'FINANCE_EXPENSE_CATEGORY_READ_FAILED');
      })
      .finally(() => { if (active) setCategoriesLoading(false); });
    return () => { active = false; };
  }, []);

  async function createExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    setSuccess('');
    const idempotencyKey = idempotencyKeyRef.current ?? crypto.randomUUID();
    idempotencyKeyRef.current = idempotencyKey;
    try {
      await apiRequest<Expense>('/admin/finance/expenses', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          expenseCategoryId: draft.expenseCategoryId,
          amount: draft.amount,
          currency: draft.currency,
          occurredAt: new Date(draft.occurredAt).toISOString(),
          ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
        }),
      });
      setSuccess('Pengeluaran berhasil dicatat.');
      idempotencyKeyRef.current = null;
      setDraft({ expenseCategoryId: '', amount: '', currency: 'IDR', occurredAt: localDateTimeValue(), description: '' });
      await loadExpenses();
    } catch (cause: unknown) {
      if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500 && cause.status !== 409) {
        idempotencyKeyRef.current = null;
      }
      setSubmitError(cause instanceof ApiError ? cause.code : 'FINANCE_EXPENSE_CREATE_FAILED');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-6">
      <header className="border-b border-slate-300 pb-6">
        <p className="text-sm font-medium text-forest">Ruang kerja · FINANCE</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">{canCreateExpense ? 'Pencatatan pengeluaran' : 'Pengeluaran tercatat'}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
          Metadata Expense tercatat ditampilkan dari backend. Nilai di sini bukan perhitungan pajak atau laba.
        </p>
      </header>

      {canCreateExpense ? (
        <section className="border border-slate-300 bg-white p-5 sm:p-6">
          <h2 className="font-editorial text-2xl text-ink">Catat pengeluaran</h2>
          <p className="mt-1 text-sm text-ink-secondary">Nominal dicatat sesuai transaksi; tidak ada kalkulasi pajak atau laba.</p>
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createExpense}>
            <label className="block text-sm text-ink">
              Kategori
              <select required value={draft.expenseCategoryId} onChange={(event) => updateDraft({ expenseCategoryId: event.target.value })} disabled={categoriesLoading || categories.length === 0} className="mt-2 w-full border border-slate-300 bg-white px-3 py-2.5 text-sm text-ink">
                <option value="">{categoriesLoading ? 'Memuat kategori…' : 'Pilih kategori'}</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label className="block text-sm text-ink">
              Nominal
              <input required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?" min="0.01" step="0.01" value={draft.amount} onChange={(event) => updateDraft({ amount: event.target.value })} placeholder="Contoh: 150000" className="mt-2 w-full border border-slate-300 px-3 py-2.5 text-sm text-ink" />
            </label>
            <label className="block text-sm text-ink">
              Mata uang
              <select value={draft.currency} onChange={(event) => updateDraft({ currency: event.target.value })} className="mt-2 w-full border border-slate-300 bg-white px-3 py-2.5 text-sm text-ink">
                <option value="IDR">IDR</option>
              </select>
            </label>
            <label className="block text-sm text-ink">
              Tanggal transaksi
              <input required type="datetime-local" value={draft.occurredAt} onChange={(event) => updateDraft({ occurredAt: event.target.value })} className="mt-2 w-full border border-slate-300 px-3 py-2.5 text-sm text-ink" />
            </label>
            <label className="block text-sm text-ink sm:col-span-2">
              Keterangan
              <textarea minLength={3} maxLength={1000} rows={3} value={draft.description} onChange={(event) => updateDraft({ description: event.target.value })} placeholder="Jelaskan pengeluaran yang dicatat" className="mt-2 w-full border border-slate-300 px-3 py-2.5 text-sm text-ink" />
            </label>
            {categoryError ? <p role="alert" className="text-sm text-red-800 sm:col-span-2">Kategori tidak dapat dimuat ({categoryError}). Form tidak dapat dikirim.</p> : null}
            {categories.length === 0 && !categoriesLoading && !categoryError ? <p className="text-sm text-ink-secondary sm:col-span-2">Belum ada kategori pengeluaran aktif. Hubungi Owner untuk menyiapkan kategori.</p> : null}
            {submitError ? <p role="alert" className="text-sm text-red-800 sm:col-span-2">Pengeluaran gagal dicatat ({submitError}). Periksa data dan permission Finance.</p> : null}
            {success ? <p role="status" className="text-sm text-forest sm:col-span-2">{success}</p> : null}
            <div className="sm:col-span-2">
              <button type="submit" disabled={submitting || categoriesLoading || categories.length === 0} className="inline-flex items-center justify-center bg-forest px-5 py-3 text-sm font-medium text-white transition hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? 'Menyimpan…' : 'Simpan pengeluaran'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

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
