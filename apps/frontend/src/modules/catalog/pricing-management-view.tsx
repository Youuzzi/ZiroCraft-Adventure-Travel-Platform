'use client';

import { formatIdr } from '@/lib/money';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Save, X } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';
import { CatalogItineraryManagementView } from '@/modules/catalog/catalog-itinerary-management-view';
import { PackageInclusionsExclusionsManagementView } from '@/modules/catalog/package-inclusions-exclusions-management-view';
import { ProductAddOnsManagementView } from '@/modules/catalog/product-add-ons-management-view';
import { PackageMeetingPointsManagementView } from '@/modules/catalog/package-meeting-points-management-view';

type Product = {
  id: string;
  slug: string;
  participationType: 'OPEN_TRIP' | 'PRIVATE_TRIP';
  status: string;
};
type PricePackage = {
  id: string;
  travelProductId: string;
  code: 'A' | 'B' | 'C';
  name: string;
  description: string | null;
  terms: string | null;
  minParticipants: number;
  maxParticipants: number | null;
  baseAmount: string;
  currency: string;
  isPublic: boolean;
  isActive: boolean;
  validFrom: string;
  validUntil: string | null;
  updatedAt: string;
};
type PriceTier = {
  id: string;
  pricePackageId: string;
  minParticipants: number;
  maxParticipants: number | null;
  baseAmount: string;
  currency: string;
  updatedAt: string;
};
type PackageForm = {
  name: string;
  description: string;
  terms: string;
  isPublic: boolean;
  isActive: boolean;
  validFrom: string;
  validUntil: string;
};
type CreateForm = {
  code: 'A' | 'B' | 'C';
  name: string;
  description: string;
  terms: string;
  minParticipants: string;
  maxParticipants: string;
  baseAmount: string;
  validFrom: string;
  validUntil: string;
  isPublic: boolean;
};
type TierForm = { minParticipants: string; maxParticipants: string; baseAmount: string };

const inputClass =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus';
const labelClass = 'grid gap-1.5 text-xs font-medium text-ink-secondary';

function localDate() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
function toIsoDate(value: string) {
  return new Date(value + 'T00:00:00.000Z').toISOString();
}
function fromIsoDate(value: string | null | undefined) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}
function errorText(error: unknown) {
  if (error instanceof ApiError) {
    const messages: Record<string, string> = {
      FORBIDDEN: 'Akun ini belum memiliki izin Pricing yang diperlukan.',
      REVISION_CONFLICT: 'Data berubah sejak dibuka. Muat ulang lalu coba lagi.',
      PRICE_PACKAGE_CODE_CONFLICT: 'Kode paket A/B/C sudah digunakan pada Trip ini.',
      PRICE_PACKAGE_TIER_OVERLAP: 'Rentang peserta bertumpang tindih dengan tier lain.',
      PRICE_PACKAGE_TIER_REQUIRED: 'Paket harus memiliki setidaknya satu tier harga.',
      CURRENCY_MISMATCH: 'Mata uang tier harus sama dengan mata uang paket.',
    };
    return messages[error.code] ?? 'Permintaan gagal (' + error.code + ').';
  }
  return error instanceof Error ? error.message : 'Terjadi kendala saat menghubungi backend.';
}

export function CatalogPricingManagementView() {
  const session = useAuthSession();
  const canRead =
    session.permissions.includes('catalog.product.read') &&
    session.permissions.includes('pricing.package.read');
  const canManage = session.permissions.includes('pricing.package.manage');
  const canReadAddOns = session.permissions.includes('pricing.add_on.read');
  const canManageAddOnMaster = session.permissions.includes('pricing.add_on.manage');
  const canManageProductAddOns = session.permissions.includes('catalog.product.update');
  const canReadMeetingPoints = session.permissions.includes('pricing.meeting_point.read');
  const canManageMeetingPointMaster = session.permissions.includes('pricing.meeting_point.manage');
  const canManagePackageMeetingPoints = session.permissions.includes('pricing.package.manage');
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState('');
  const [packages, setPackages] = useState<PricePackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [tiers, setTiers] = useState<PriceTier[]>([]);
  const [packageForm, setPackageForm] = useState<PackageForm | null>(null);
  const [createForm, setCreateForm] = useState<CreateForm>({
    code: 'A',
    name: '',
    description: '',
    terms: '',
    minParticipants: '1',
    maxParticipants: '',
    baseAmount: '',
    validFrom: localDate(),
    validUntil: '',
    isPublic: false,
  });
  const [tierForm, setTierForm] = useState<TierForm>({
    minParticipants: '1',
    maxParticipants: '',
    baseAmount: '',
  });
  const [editingTierId, setEditingTierId] = useState('');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingCreate, setPendingCreate] = useState<{ fingerprint: string; key: string } | null>(
    null,
  );

  const selectedPackage = useMemo(
    () => packages.find((item) => item.id === selectedPackageId) ?? null,
    [packages, selectedPackageId],
  );

  const updatePackageUpdatedAt = useCallback((id: string, updatedAt: string) => {
    setPackages((current) =>
      current.map((item) => (item.id === id ? { ...item, updatedAt } : item)),
    );
  }, []);

  const loadProductData = useCallback(async (id: string) => {
    const result = await apiRequest<{ data: PricePackage[] }>(
      '/admin/catalog/travel-products/' + id + '/packages',
    );
    setPackages(result.data);
    setSelectedPackageId((current) =>
      result.data.some((item) => item.id === current) ? current : (result.data[0]?.id ?? ''),
    );
  }, []);

  const loadTiers = useCallback(async (id: string) => {
    const result = await apiRequest<{ data: PriceTier[] }>(
      '/admin/pricing/packages/' + id + '/tiers',
    );
    setTiers(result.data);
  }, []);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    let active = true;
    apiRequest<{ data: Product[] }>('/admin/catalog/travel-products?page=1&pageSize=100')
      .then((result) => {
        if (!active) return;
        setProducts(result.data);
        setProductId(result.data[0]?.id ?? '');
      })
      .catch((cause) => {
        if (active) setError(errorText(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canRead]);

  useEffect(() => {
    if (!productId || !canRead) {
      setPackages([]);
      setSelectedPackageId('');
      setTiers([]);
      return;
    }
    let active = true;
    setLoading(true);
    setSelectedPackageId('');
    loadProductData(productId)
      .catch((cause) => {
        if (active) setError(errorText(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, canRead, loadProductData]);

  useEffect(() => {
    if (!selectedPackageId || !canRead) {
      setTiers([]);
      setPackageForm(null);
      return;
    }
    let active = true;
    const current = packages.find((item) => item.id === selectedPackageId);
    if (current) {
      setPackageForm({
        name: current.name,
        description: current.description ?? '',
        terms: current.terms ?? '',
        isPublic: current.isPublic,
        isActive: current.isActive,
        validFrom: fromIsoDate(current.validFrom),
        validUntil: fromIsoDate(current.validUntil),
      });
    }
    loadTiers(selectedPackageId).catch((cause) => {
      if (active) setError(errorText(cause));
    });
    return () => {
      active = false;
    };
  }, [selectedPackageId, canRead, loadTiers, packages]);

  function nextCode() {
    return (
      (['A', 'B', 'C'] as const).find((code) => !packages.some((item) => item.code === code)) ?? 'A'
    );
  }

  function startCreate() {
    setCreateForm({
      code: nextCode(),
      name: '',
      description: '',
      terms: '',
      minParticipants: '1',
      maxParticipants: '',
      baseAmount: '',
      validFrom: localDate(),
      validUntil: '',
      isPublic: false,
    });
    setCreating(true);
    setError('');
    setNotice('');
  }

  async function createPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!productId) return;
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      code: createForm.code,
      name: createForm.name.trim(),
      description: createForm.description.trim() || null,
      terms: createForm.terms.trim() || null,
      minParticipants: Number(createForm.minParticipants),
      maxParticipants: createForm.maxParticipants ? Number(createForm.maxParticipants) : null,
      baseAmount: createForm.baseAmount.trim(),
      currency: 'IDR',
      isPublic: createForm.isPublic,
      validFrom: toIsoDate(createForm.validFrom),
      validUntil: createForm.validUntil ? toIsoDate(createForm.validUntil) : null,
    };
    const fingerprint = JSON.stringify({ productId, payload });
    const key =
      pendingCreate?.fingerprint === fingerprint ? pendingCreate.key : crypto.randomUUID();
    setPendingCreate({ fingerprint, key });
    try {
      const result = await apiRequest<{ data: PricePackage }>(
        '/admin/catalog/travel-products/' + productId + '/packages',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          body: JSON.stringify(payload),
        },
      );
      setPendingCreate(null);
      setCreating(false);
      setSelectedPackageId(result.data.id);
      await loadProductData(productId);
      await loadTiers(result.data.id);
      setNotice(
        'Paket ' +
          result.data.code +
          ' dan tier harga awal berhasil disimpan sebagai sumber Draft.',
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  async function savePackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPackage || !packageForm) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/pricing/packages/' + selectedPackage.id, {
        method: 'PUT',
        body: JSON.stringify({
          expectedUpdatedAt: selectedPackage.updatedAt,
          name: packageForm.name.trim(),
          description: packageForm.description.trim() || null,
          terms: packageForm.terms.trim() || null,
          isPublic: packageForm.isPublic,
          isActive: packageForm.isActive,
          validFrom: toIsoDate(packageForm.validFrom),
          validUntil: packageForm.validUntil ? toIsoDate(packageForm.validUntil) : null,
        }),
      });
      await loadProductData(productId);
      setNotice('Pengaturan paket tersimpan. Perubahan menunggu publikasi revision Trip.');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  function editTier(tier: PriceTier) {
    setEditingTierId(tier.id);
    setTierForm({
      minParticipants: String(tier.minParticipants),
      maxParticipants: tier.maxParticipants === null ? '' : String(tier.maxParticipants),
      baseAmount: tier.baseAmount,
    });
  }

  function resetTierForm() {
    setEditingTierId('');
    setTierForm({ minParticipants: '1', maxParticipants: '', baseAmount: '' });
  }

  async function saveTier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPackage) return;
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      minParticipants: Number(tierForm.minParticipants),
      maxParticipants: tierForm.maxParticipants ? Number(tierForm.maxParticipants) : null,
      baseAmount: tierForm.baseAmount.trim(),
      currency: 'IDR',
    };
    try {
      if (editingTierId) {
        const tier = tiers.find((item) => item.id === editingTierId);
        if (!tier) throw new Error('Tier tidak ditemukan. Muat ulang data.');
        await apiRequest('/admin/pricing/packages/' + selectedPackage.id + '/tiers/' + tier.id, {
          method: 'PUT',
          body: JSON.stringify({ ...payload, expectedUpdatedAt: tier.updatedAt }),
        });
      } else {
        await apiRequest('/admin/pricing/packages/' + selectedPackage.id + '/tiers', {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify(payload),
        });
      }
      resetTierForm();
      await Promise.all([loadTiers(selectedPackage.id), loadProductData(productId)]);
      setNotice(
        'Tier harga berhasil disimpan. Harga publik berubah setelah revision Trip diterbitkan.',
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  async function deleteTier(tier: PriceTier) {
    if (
      !selectedPackage ||
      !window.confirm('Hapus tier harga untuk rentang ' + tier.minParticipants + ' peserta?')
    )
      return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        '/admin/pricing/packages/' +
          selectedPackage.id +
          '/tiers/' +
          tier.id +
          '?expectedUpdatedAt=' +
          encodeURIComponent(tier.updatedAt),
        {
          method: 'DELETE',
        },
      );
      await Promise.all([loadTiers(selectedPackage.id), loadProductData(productId)]);
      if (editingTierId === tier.id) resetTierForm();
      setNotice(
        'Tier dihapus. Pastikan paket tetap memiliki minimal satu tier sebelum diterbitkan.',
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  if (!canRead) {
    return (
      <section className="border-l-2 border-amber-600 bg-amber-50 p-5 text-sm text-amber-950">
        Akses workspace ini memerlukan izin membaca katalog dan Pricing (catalog.product.read dan
        pricing.package.read).
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Catalog · Pricing</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Paket & Harga</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Kelola pilihan paket A/B/C dan tier harga per peserta. Perubahan tersimpan sebagai sumber
          Draft TravelProduct; tidak langsung mengubah harga publik atau Booking yang sudah ada.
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
          className="border-l-2 border-forest bg-forest/5 px-4 py-3 text-sm text-forest"
        >
          {notice}
        </p>
      ) : null}
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <label className={labelClass + ' sm:min-w-80'}>
          Trip
          <select
            className={inputClass}
            value={productId}
            onChange={(event) => setProductId(event.target.value)}
          >
            <option value="">Pilih Trip</option>
            {products.map((item) => (
              <option key={item.id} value={item.id}>
                {item.slug} · {item.participationType.replace('_', ' ')}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={!productId || loading}
          onClick={() => loadProductData(productId).catch((cause) => setError(errorText(cause)))}
          className="inline-flex min-h-10 items-center justify-center gap-2 border border-slate-300 px-3 text-sm text-ink disabled:opacity-40"
        >
          <RefreshCw size={15} aria-hidden="true" /> Muat ulang
        </button>
      </section>
      {loading ? (
        <p role="status" className="text-sm text-ink-secondary">
          Memuat data Pricing…
        </p>
      ) : null}
      {!loading && products.length === 0 ? (
        <p className="border border-slate-200 bg-white p-5 text-sm text-ink-secondary">
          Belum ada Trip. Buat Trip Draft terlebih dahulu di Kelola Trip.
        </p>
      ) : null}

      {productId ? (
        <ProductAddOnsManagementView
          productId={productId}
          canRead={canReadAddOns}
          canManageMaster={canManageAddOnMaster}
          canManageProduct={canManageProductAddOns}
          canManageEligibility={canManageAddOnMaster}
        />
      ) : null}
      {productId ? (
        <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="border-y border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 py-3">
              <h2 className="font-semibold text-ink">Paket Trip</h2>
              {canManage ? (
                <button
                  type="button"
                  disabled={packages.length >= 3}
                  onClick={startCreate}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-forest underline disabled:opacity-40"
                >
                  <Plus size={14} /> Tambah paket
                </button>
              ) : null}
            </div>
            {packages.length === 0 ? (
              <p className="py-5 text-sm text-ink-secondary">Belum ada paket A/B/C.</p>
            ) : null}
            <ul className="divide-y divide-slate-200">
              {packages.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCreating(false);
                      setSelectedPackageId(item.id);
                      setError('');
                    }}
                    className={
                      'w-full px-3 py-3 text-left ' +
                      (selectedPackageId === item.id ? 'bg-brand-50' : 'hover:bg-slate-50')
                    }
                  >
                    <span className="block text-sm font-semibold text-ink">
                      Paket {item.code} · {item.name}
                    </span>
                    <span className="mt-1 block text-xs text-ink-muted">
                      {item.isActive ? 'Aktif' : 'Nonaktif'} ·{' '}
                      {item.isPublic ? 'Ditawarkan' : 'Tidak ditawarkan'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <section className="min-w-0 space-y-6">
            {creating ? (
              <form
                onSubmit={createPackage}
                className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-ink">Tambah PricePackage</h2>
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    aria-label="Tutup"
                    className="text-ink-muted"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>
                    Kode paket
                    <select
                      className={inputClass}
                      value={createForm.code}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          code: event.target.value as CreateForm['code'],
                        }))
                      }
                    >
                      {(['A', 'B', 'C'] as const).map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={labelClass}>
                    Nama paket
                    <input
                      className={inputClass}
                      required
                      maxLength={180}
                      value={createForm.name}
                      onChange={(event) =>
                        setCreateForm((current) => ({ ...current, name: event.target.value }))
                      }
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Deskripsi
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={createForm.description}
                    onChange={(event) =>
                      setCreateForm((current) => ({ ...current, description: event.target.value }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Ketentuan
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={createForm.terms}
                    onChange={(event) =>
                      setCreateForm((current) => ({ ...current, terms: event.target.value }))
                    }
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className={labelClass}>
                    Peserta minimum
                    <input
                      className={inputClass}
                      type="number"
                      min="1"
                      required
                      value={createForm.minParticipants}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          minParticipants: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Peserta maksimum
                    <input
                      className={inputClass}
                      type="number"
                      min="1"
                      value={createForm.maxParticipants}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          maxParticipants: event.target.value,
                        }))
                      }
                      placeholder="Tanpa batas"
                    />
                  </label>
                  <label className={labelClass}>
                    Harga per peserta
                    <input
                      className={inputClass}
                      required
                      inputMode="numeric"
                      pattern="(?:0|[1-9][0-9]{0,11})"
                      min="0"
                      step="1"
                      value={createForm.baseAmount}
                      onChange={(event) =>
                        setCreateForm((current) => ({ ...current, baseAmount: event.target.value }))
                      }
                    />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>
                    Mulai berlaku
                    <input
                      className={inputClass}
                      type="date"
                      required
                      value={createForm.validFrom}
                      onChange={(event) =>
                        setCreateForm((current) => ({ ...current, validFrom: event.target.value }))
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Berakhir (opsional)
                    <input
                      className={inputClass}
                      type="date"
                      min={createForm.validFrom}
                      value={createForm.validUntil}
                      onChange={(event) =>
                        setCreateForm((current) => ({ ...current, validUntil: event.target.value }))
                      }
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={createForm.isPublic}
                    onChange={(event) =>
                      setCreateForm((current) => ({ ...current, isPublic: event.target.checked }))
                    }
                  />
                  Tawarkan paket setelah revision Trip diterbitkan
                </label>
                <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                  <button
                    type="submit"
                    disabled={saving || !canManage}
                    className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {saving ? 'Menyimpan…' : 'Simpan Paket + Tier Awal'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setCreating(false)}
                    className="min-h-10 border border-slate-300 px-4 text-sm"
                  >
                    Batal
                  </button>
                </div>
              </form>
            ) : selectedPackage && packageForm ? (
              <>
                <form
                  onSubmit={savePackage}
                  className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-forest">
                        PricePackage {selectedPackage.code}
                      </p>
                      <h2 className="mt-1 font-semibold text-ink">{selectedPackage.name}</h2>
                    </div>
                    <span className="text-xs text-ink-muted">
                      Diperbarui {new Date(selectedPackage.updatedAt).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <label className={labelClass}>
                    Nama paket
                    <input
                      className={inputClass}
                      required
                      maxLength={180}
                      value={packageForm.name}
                      onChange={(event) =>
                        setPackageForm((current) =>
                          current ? { ...current, name: event.target.value } : current,
                        )
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Deskripsi
                    <textarea
                      className={inputClass}
                      rows={3}
                      value={packageForm.description}
                      onChange={(event) =>
                        setPackageForm((current) =>
                          current ? { ...current, description: event.target.value } : current,
                        )
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Ketentuan
                    <textarea
                      className={inputClass}
                      rows={3}
                      value={packageForm.terms}
                      onChange={(event) =>
                        setPackageForm((current) =>
                          current ? { ...current, terms: event.target.value } : current,
                        )
                      }
                    />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={labelClass}>
                      Mulai berlaku
                      <input
                        className={inputClass}
                        type="date"
                        required
                        value={packageForm.validFrom}
                        onChange={(event) =>
                          setPackageForm((current) =>
                            current ? { ...current, validFrom: event.target.value } : current,
                          )
                        }
                      />
                    </label>
                    <label className={labelClass}>
                      Berakhir (opsional)
                      <input
                        className={inputClass}
                        type="date"
                        min={packageForm.validFrom}
                        value={packageForm.validUntil}
                        onChange={(event) =>
                          setPackageForm((current) =>
                            current ? { ...current, validUntil: event.target.value } : current,
                          )
                        }
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-5 text-sm text-ink">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={packageForm.isPublic}
                        onChange={(event) =>
                          setPackageForm((current) =>
                            current ? { ...current, isPublic: event.target.checked } : current,
                          )
                        }
                      />
                      Tawarkan ke pelanggan
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={packageForm.isActive}
                        onChange={(event) =>
                          setPackageForm((current) =>
                            current ? { ...current, isActive: event.target.checked } : current,
                          )
                        }
                      />
                      Paket aktif
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={saving || !canManage}
                    className="inline-flex min-h-10 items-center gap-2 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <Save size={15} />
                    Simpan pengaturan paket
                  </button>
                </form>

                <section className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5">
                  <div>
                    <h2 className="font-semibold text-ink">Tier harga per peserta</h2>
                    <p className="mt-1 text-xs leading-5 text-ink-muted">
                      Setiap rentang peserta harus inklusif dan tidak boleh bertumpang tindih.
                      Backend memvalidasi ulang sebelum revision diterbitkan.
                    </p>
                  </div>
                  {tiers.length ? (
                    <div className="divide-y divide-slate-200 border-y border-slate-200">
                      {tiers.map((tier) => (
                        <div
                          key={tier.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-ink">
                              {tier.minParticipants}–
                              {tier.maxParticipants === null ? 'seterusnya' : tier.maxParticipants}{' '}
                              peserta
                            </p>
                            <p className="mt-1 text-sm text-ink-secondary">
                              {formatIdr(tier.baseAmount) ?? 'Nominal tidak valid'} / peserta
                            </p>
                          </div>
                          {canManage ? (
                            <div className="flex gap-3">
                              <button
                                type="button"
                                onClick={() => editTier(tier)}
                                className="text-xs font-semibold text-forest underline"
                              >
                                Ubah
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteTier(tier)}
                                disabled={saving}
                                className="text-xs font-semibold text-red-700 underline"
                              >
                                Hapus
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="border-y border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      Paket ini belum memiliki tier harga. Tambahkan minimal satu tier sebelum
                      menerbitkan Trip.
                    </p>
                  )}
                  {canManage ? (
                    <form onSubmit={saveTier} className="space-y-3 border-t border-slate-200 pt-4">
                      <h3 className="text-sm font-semibold text-ink">
                        {editingTierId ? 'Ubah tier harga' : 'Tambah tier harga'}
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className={labelClass}>
                          Peserta minimum
                          <input
                            className={inputClass}
                            type="number"
                            min="1"
                            required
                            value={tierForm.minParticipants}
                            onChange={(event) =>
                              setTierForm((current) => ({
                                ...current,
                                minParticipants: event.target.value,
                              }))
                            }
                          />
                        </label>
                        <label className={labelClass}>
                          Peserta maksimum
                          <input
                            className={inputClass}
                            type="number"
                            min="1"
                            value={tierForm.maxParticipants}
                            onChange={(event) =>
                              setTierForm((current) => ({
                                ...current,
                                maxParticipants: event.target.value,
                              }))
                            }
                            placeholder="Tanpa batas"
                          />
                        </label>
                        <label className={labelClass}>
                          Harga / peserta
                          <input
                            className={inputClass}
                            required
                            inputMode="numeric"
                            pattern="(?:0|[1-9][0-9]{0,11})"
                            min="0"
                            step="1"
                            value={tierForm.baseAmount}
                            onChange={(event) =>
                              setTierForm((current) => ({
                                ...current,
                                baseAmount: event.target.value,
                              }))
                            }
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={saving}
                          className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {saving
                            ? 'Menyimpan…'
                            : editingTierId
                              ? 'Simpan perubahan tier'
                              : 'Tambah tier'}
                        </button>
                        {editingTierId ? (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={resetTierForm}
                            className="min-h-10 border border-slate-300 px-4 text-sm"
                          >
                            Batal ubah
                          </button>
                        ) : null}
                      </div>
                    </form>
                  ) : null}
                </section>
                <PackageMeetingPointsManagementView
                  packageId={selectedPackage.id}
                  canRead={canReadMeetingPoints}
                  canManageMaster={canManageMeetingPointMaster}
                  canManagePackage={canManagePackageMeetingPoints}
                />
                <PackageInclusionsExclusionsManagementView
                  packageId={selectedPackage.id}
                  initialUpdatedAt={selectedPackage.updatedAt}
                  canRead={canRead}
                  canManage={canManage}
                  onUpdatedAtChange={updatePackageUpdatedAt}
                />
                <CatalogItineraryManagementView
                  productId={productId}
                  packageId={selectedPackage.id}
                  packageCode={selectedPackage.code}
                />
              </>
            ) : (
              <p className="border border-slate-200 bg-white p-5 text-sm text-ink-secondary">
                Pilih paket untuk mengelola harga.
              </p>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
