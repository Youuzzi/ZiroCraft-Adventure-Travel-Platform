'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Save } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { formatIdr } from '@/lib/money';
import { ProductAddOnEligibilityManagementView } from '@/modules/catalog/product-add-on-eligibility-management-view';

type AddOn = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  pricingUnit: 'PER_PARTICIPANT' | 'PER_BOOKING' | 'PER_UNIT' | 'PER_GUIDE';
  baseAmount: string;
  currency: string;
  isActive: boolean;
  updatedAt: string;
};
type ProductAddOn = {
  id: string;
  addOnId: string;
  code: string;
  name: string;
  pricingUnit: AddOn['pricingUnit'];
  baseAmount: string;
  currency: string;
  addOnIsActive: boolean;
  isAvailable: boolean;
  minQuantity: number;
  maxQuantity: number | null;
};
type Form = {
  code: string;
  name: string;
  description: string;
  pricingUnit: AddOn['pricingUnit'];
  baseAmount: string;
  isActive: boolean;
};
const units: Array<{ value: AddOn['pricingUnit']; label: string }> = [
  { value: 'PER_PARTICIPANT', label: 'Per peserta' },
  { value: 'PER_BOOKING', label: 'Per Booking' },
  { value: 'PER_UNIT', label: 'Per unit' },
  { value: 'PER_GUIDE', label: 'Per guide' },
];
const inputClass =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus';
const labelClass = 'grid gap-1.5 text-xs font-medium text-ink-secondary';
const blank = (): Form => ({
  code: '',
  name: '',
  description: '',
  pricingUnit: 'PER_PARTICIPANT',
  baseAmount: '',
  isActive: true,
});
function errorText(error: unknown) {
  if (error instanceof ApiError && error.code === 'REVISION_CONFLICT')
    return 'Add-on berubah di tempat lain. Muat ulang sebelum menyimpan.';
  if (error instanceof ApiError) return 'Permintaan gagal (' + error.code + ').';
  return error instanceof Error ? error.message : 'Terjadi kendala saat menghubungi backend.';
}

export function ProductAddOnsManagementView({
  productId,
  canRead,
  canManageMaster,
  canManageProduct,
  canManageEligibility,
}: {
  productId: string;
  canRead: boolean;
  canManageMaster: boolean;
  canManageProduct: boolean;
  canManageEligibility: boolean;
}) {
  const [catalog, setCatalog] = useState<AddOn[]>([]);
  const [mappings, setMappings] = useState<ProductAddOn[]>([]);
  const [form, setForm] = useState<Form>(blank());
  const [editingId, setEditingId] = useState('');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [all, assigned] = await Promise.all([
        apiRequest<{ data: AddOn[] }>('/admin/pricing/add-ons'),
        apiRequest<{ data: ProductAddOn[] }>(
          '/admin/catalog/travel-products/' + productId + '/add-ons',
        ),
      ]);
      setCatalog(all.data);
      setMappings(assigned.data);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [canRead, productId]);

  useEffect(() => {
    void load();
  }, [load]);

  function edit(item: AddOn) {
    setEditingId(item.id);
    setCreating(false);
    setForm({
      code: item.code,
      name: item.name,
      description: item.description ?? '',
      pricingUnit: item.pricingUnit,
      baseAmount: item.baseAmount,
      isActive: item.isActive,
    });
  }

  async function saveMaster(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        const current = catalog.find((item) => item.id === editingId);
        if (!current) throw new Error('Add-on tidak ditemukan. Muat ulang.');
        const result = await apiRequest<{ data: AddOn }>('/admin/pricing/add-ons/' + editingId, {
          method: 'PUT',
          body: JSON.stringify({
            expectedUpdatedAt: current.updatedAt,
            name: form.name.trim(),
            description: form.description.trim() || null,
            pricingUnit: form.pricingUnit,
            baseAmount: form.baseAmount.trim(),
            currency: 'IDR',
            isActive: form.isActive,
          }),
        });
        setCatalog((items) => items.map((item) => (item.id === editingId ? result.data : item)));
      } else {
        const result = await apiRequest<{ data: AddOn }>('/admin/pricing/add-ons', {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            ...form,
            code: form.code.trim().toUpperCase(),
            name: form.name.trim(),
            description: form.description.trim() || null,
            baseAmount: form.baseAmount.trim(),
            currency: 'IDR',
          }),
        });
        setCatalog((items) => [...items, result.data].sort((a, b) => a.name.localeCompare(b.name)));
      }
      setEditingId('');
      setCreating(false);
      setForm(blank());
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  function toggleMapping(addOn: AddOn, checked: boolean) {
    setMappings((current) => {
      const existing = current.find((item) => item.addOnId === addOn.id);
      if (existing)
        return current.map((item) =>
          item.addOnId === addOn.id ? { ...item, isAvailable: checked } : item,
        );
      return [
        ...current,
        {
          id: '',
          addOnId: addOn.id,
          code: addOn.code,
          name: addOn.name,
          pricingUnit: addOn.pricingUnit,
          baseAmount: addOn.baseAmount,
          currency: addOn.currency,
          addOnIsActive: addOn.isActive,
          isAvailable: checked,
          minQuantity: 0,
          maxQuantity: null,
        },
      ];
    });
  }

  async function saveMappings() {
    setSaving(true);
    setError('');
    try {
      const result = await apiRequest<{ data: { items: ProductAddOn[] } }>(
        '/admin/catalog/travel-products/' + productId + '/add-ons',
        {
          method: 'PUT',
          body: JSON.stringify({
            items: mappings.map((item) => ({
              addOnId: item.addOnId,
              isAvailable: item.isAvailable,
              minQuantity: item.minQuantity,
              maxQuantity: item.maxQuantity,
            })),
          }),
        },
      );
      setMappings(result.data.items);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  if (!canRead)
    return (
      <section className="border border-slate-200 bg-white p-4 text-sm text-ink-muted">
        Pengelolaan Add-on memerlukan izin pricing.add_on.read.
      </section>
    );

  return (
    <section className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-ink">Add-on Trip</h2>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Master Add-on dan ketersediaannya untuk Trip ini. Harga mengikuti unit pricing master;
            pilihan pelanggan dan jumlahnya divalidasi backend.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || saving}
            className="inline-flex min-h-9 items-center gap-1 border border-slate-300 px-3 text-xs"
          >
            <RefreshCw size={13} />
            Muat ulang
          </button>
          {canManageMaster ? (
            <button
              type="button"
              onClick={() => {
                setCreating(true);
                setEditingId('');
                setForm(blank());
              }}
              className="inline-flex min-h-9 items-center gap-1 border border-slate-300 px-3 text-xs font-semibold text-forest"
            >
              <Plus size={13} />
              Add-on baru
            </button>
          ) : null}
        </div>
      </header>
      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}
      {loading ? (
        <p role="status" className="text-sm text-ink-muted">
          Memuat Add-on…
        </p>
      ) : null}
      {(creating || editingId) && canManageMaster ? (
        <form onSubmit={saveMaster} className="space-y-3 border border-slate-200 p-3">
          <h3 className="text-sm font-semibold text-ink">
            {editingId ? 'Ubah master Add-on' : 'Add-on baru'}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {!editingId ? (
              <label className={labelClass}>
                Kode
                <input
                  className={inputClass}
                  required
                  pattern="[A-Z0-9][A-Z0-9_-]{1,39}"
                  maxLength={40}
                  value={form.code}
                  onChange={(e) => setForm((v) => ({ ...v, code: e.target.value.toUpperCase() }))}
                />
              </label>
            ) : null}
            <label className={labelClass}>
              Nama
              <input
                className={inputClass}
                required
                maxLength={160}
                value={form.name}
                onChange={(e) => setForm((v) => ({ ...v, name: e.target.value }))}
              />
            </label>
            <label className={labelClass}>
              Unit harga
              <select
                className={inputClass}
                value={form.pricingUnit}
                onChange={(e) =>
                  setForm((v) => ({ ...v, pricingUnit: e.target.value as Form['pricingUnit'] }))
                }
              >
                {units.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Harga dasar
              <input
                className={inputClass}
                required
                inputMode="numeric"
                pattern="(?:0|[1-9][0-9]{0,11})"
                min="0"
                step="1"
                value={form.baseAmount}
                onChange={(e) => setForm((v) => ({ ...v, baseAmount: e.target.value }))}
              />
            </label>
          </div>
          {editingId ? (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((v) => ({ ...v, isActive: e.target.checked }))}
              />
              Master Add-on aktif
            </label>
          ) : null}
          <label className={labelClass}>
            Deskripsi
            <textarea
              className={inputClass}
              rows={2}
              value={form.description}
              onChange={(e) => setForm((v) => ({ ...v, description: e.target.value }))}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-9 bg-forest px-3 text-xs font-semibold text-white"
            >
              <Save size={13} className="mr-1 inline" />
              {saving ? 'Menyimpan…' : 'Simpan Add-on'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditingId('');
              }}
              className="min-h-9 border border-slate-300 px-3 text-xs"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}
      {!loading ? (
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {catalog.map((item) => {
            const mapping = mappings.find((m) => m.addOnId === item.id);
            return (
              <div key={item.id} className="space-y-3 border-b border-slate-100 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {item.name}{' '}
                    <span className="text-xs font-normal text-ink-muted">({item.code})</span>
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {formatIdr(item.baseAmount) ?? 'Nominal tidak valid'} ·{' '}
                    {units.find((u) => u.value === item.pricingUnit)?.label} ·{' '}
                    {item.isActive ? 'Master aktif' : 'Master nonaktif'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {canManageProduct ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          disabled={saving || !canManageProduct || !item.isActive}
                          checked={mapping?.isAvailable ?? false}
                          onChange={(e) => toggleMapping(item, e.target.checked)}
                        />
                        Tersedia untuk Trip
                      </label>
                      <label className="grid gap-1 text-[11px] text-ink-muted">
                        Min. quantity
                        <input
                          className="w-20 border border-slate-300 px-2 py-1 text-xs"
                          type="number"
                          min="0"
                          disabled={saving || !canManageProduct || !mapping?.isAvailable}
                          value={mapping?.minQuantity ?? 0}
                          onChange={(e) =>
                            setMappings((current) =>
                              current.map((m) =>
                                m.addOnId === item.id
                                  ? { ...m, minQuantity: Number(e.target.value) }
                                  : m,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="grid gap-1 text-[11px] text-ink-muted">
                        Max. quantity
                        <input
                          className="w-20 border border-slate-300 px-2 py-1 text-xs"
                          type="number"
                          min="0"
                          disabled={saving || !canManageProduct || !mapping?.isAvailable}
                          value={mapping?.maxQuantity ?? ''}
                          placeholder="∞"
                          onChange={(e) =>
                            setMappings((current) =>
                              current.map((m) =>
                                m.addOnId === item.id
                                  ? {
                                      ...m,
                                      maxQuantity:
                                        e.target.value === '' ? null : Number(e.target.value),
                                    }
                                  : m,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>
                  ) : (
                    <span className="text-xs">
                      {mapping?.isAvailable ? 'Tersedia' : 'Tidak tersedia'}
                    </span>
                  )}
                  {canManageMaster ? (
                    <button
                      type="button"
                      onClick={() => edit(item)}
                      className="text-xs font-semibold text-forest underline"
                    >
                      Ubah master
                    </button>
                  ) : null}
                </div>
                {mapping?.id && mapping.isAvailable && item.isActive ? (
                  <ProductAddOnEligibilityManagementView
                    productId={productId}
                    productAddOnId={mapping.id}
                    addOnName={item.name}
                    canManage={canManageEligibility}
                  />
                ) : null}
              </div>
            );
          })}
          {catalog.length === 0 ? (
            <p className="py-4 text-sm text-ink-muted">Belum ada master Add-on.</p>
          ) : null}
        </div>
      ) : null}
      {canManageProduct ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            Minimum dan maksimum quantity mengikuti konfigurasi Trip; nilai 0 berarti opsional.
            Eligibility menentukan kombinasi Paket × Departure yang dapat dipilih.
          </p>
          <button
            type="button"
            disabled={saving || loading || !canManageProduct}
            onClick={() => void saveMappings()}
            className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Save size={14} className="mr-1 inline" />
            Simpan Add-on Trip
          </button>
        </div>
      ) : null}
    </section>
  );
}
