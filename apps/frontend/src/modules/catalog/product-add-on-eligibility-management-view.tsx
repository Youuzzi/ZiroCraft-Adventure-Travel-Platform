'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api/client';

type PricePackage = { id: string; code: string; name: string; isActive: boolean };
type Departure = {
  id: string;
  departureReference: string;
  pricePackageId: string | null;
  packageName: string | null;
  startsAt: string;
  status: string;
};
type Eligibility = {
  id: string;
  pricePackageId: string;
  departureId: string;
  isAvailable: boolean;
  packageCode: string;
  departureReference: string;
};
type Pair = { pricePackageId: string; departureId: string; isAvailable: boolean };

export function ProductAddOnEligibilityManagementView({
  productId,
  productAddOnId,
  addOnName,
  canManage,
}: {
  productId: string;
  productAddOnId: string;
  addOnName: string;
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [packages, setPackages] = useState<PricePackage[]>([]);
  const [departures, setDepartures] = useState<Departure[]>([]);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const [packageResult, departureResult, eligibilityResult] = await Promise.all([
        apiRequest<{ data: PricePackage[] }>(
          '/admin/catalog/travel-products/' + productId + '/packages',
        ),
        apiRequest<{ data: Departure[] }>(
          '/admin/scheduling/departures?product=' + encodeURIComponent(productId),
        ),
        apiRequest<{ data: Eligibility[] }>(
          '/admin/catalog/travel-products/' +
            productId +
            '/add-ons/' +
            productAddOnId +
            '/eligibility',
        ),
      ]);
      const activePackages = packageResult.data.filter((item) => item.isActive);
      const validDepartures = departureResult.data;
      const saved = new Map(
        eligibilityResult.data.map((item) => [
          item.pricePackageId + ':' + item.departureId,
          item.isAvailable,
        ]),
      );
      const combinations: Pair[] = [];
      for (const departure of validDepartures) {
        const compatiblePackages = departure.pricePackageId
          ? activePackages.filter((item) => item.id === departure.pricePackageId)
          : activePackages;
        for (const pricePackage of compatiblePackages) {
          combinations.push({
            pricePackageId: pricePackage.id,
            departureId: departure.id,
            isAvailable: saved.get(pricePackage.id + ':' + departure.id) ?? false,
          });
        }
      }
      setPackages(activePackages);
      setDepartures(validDepartures);
      setPairs(combinations);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? 'Data eligibility tidak dapat dimuat (' + cause.code + ').'
          : 'Data eligibility tidak dapat dimuat.',
      );
    } finally {
      setLoading(false);
    }
  }, [productId, productAddOnId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  function toggle(pricePackageId: string, departureId: string, isAvailable: boolean) {
    setPairs((current) =>
      current.map((item) =>
        item.pricePackageId === pricePackageId && item.departureId === departureId
          ? { ...item, isAvailable }
          : item,
      ),
    );
  }

  async function save() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest<{ data: { items: Eligibility[] } }>(
        '/admin/catalog/travel-products/' +
          productId +
          '/add-ons/' +
          productAddOnId +
          '/eligibility',
        {
          method: 'PUT',
          body: JSON.stringify({
            items: pairs.map((item) => ({
              pricePackageId: item.pricePackageId,
              departureId: item.departureId,
              isAvailable: item.isAvailable,
            })),
          }),
        },
      );
      const saved = new Map(
        result.data.items.map((item) => [
          item.pricePackageId + ':' + item.departureId,
          item.isAvailable,
        ]),
      );
      setPairs((current) =>
        current.map((item) => ({
          ...item,
          isAvailable: saved.get(item.pricePackageId + ':' + item.departureId) ?? false,
        })),
      );
      setNotice(
        'Eligibility Add-on tersimpan. Perubahan publik mengikuti revision Trip yang diterbitkan.',
      );
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? 'Penyimpanan gagal (' + cause.code + ').'
          : 'Penyimpanan eligibility gagal.',
      );
    } finally {
      setSaving(false);
    }
  }

  const pairCountExceeded = pairs.length > 100;
  return (
    <div className="border-l-2 border-slate-200 pl-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="text-xs font-semibold text-forest underline"
      >
        {open ? 'Tutup eligibility' : 'Atur eligibility Paket × Departure'}
      </button>
      {open ? (
        <div className="mt-3 space-y-3">
          <p className="text-xs leading-5 text-ink-muted">
            Tentukan pada paket dan jadwal mana {addOnName} dapat dipilih. Departure yang terikat ke
            satu paket hanya ditampilkan pada paket tersebut; Departure tanpa paket dapat
            dipasangkan dengan semua paket aktif.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-ink-muted">
              {pairs.filter((item) => item.isAvailable).length} dari {pairs.length} kombinasi
              tersedia
            </span>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading || saving}
              className="inline-flex min-h-8 items-center gap-1 border border-slate-300 px-2 text-xs"
            >
              <RefreshCw size={12} />
              Muat ulang
            </button>
          </div>
          {error ? (
            <p role="alert" className="text-xs text-red-800">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="text-xs text-forest">
              {notice}
            </p>
          ) : null}
          {loading ? (
            <p role="status" className="text-xs text-ink-muted">
              Memuat paket dan Departure…
            </p>
          ) : null}
          {!loading && pairs.length === 0 ? (
            <p className="border border-slate-200 p-3 text-xs text-ink-muted">
              Belum ada kombinasi paket aktif dan Departure untuk Trip ini.
            </p>
          ) : null}
          {!loading && pairs.length > 0 ? (
            <div className="space-y-3">
              {packages.map((pricePackage) => {
                const packagePairs = pairs.filter(
                  (item) => item.pricePackageId === pricePackage.id,
                );
                if (!packagePairs.length) return null;
                return (
                  <section key={pricePackage.id} className="border border-slate-200 p-3">
                    <h4 className="text-xs font-semibold text-ink">
                      Paket {pricePackage.code} · {pricePackage.name}
                    </h4>
                    <div className="mt-2 divide-y divide-slate-100">
                      {packagePairs.map((pair) => {
                        const departure = departures.find((item) => item.id === pair.departureId);
                        if (!departure) return null;
                        return (
                          <label
                            key={pair.departureId}
                            className="flex items-start gap-2 py-2 text-xs"
                          >
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              disabled={!canManage || saving}
                              checked={pair.isAvailable}
                              onChange={(event) =>
                                toggle(pair.pricePackageId, pair.departureId, event.target.checked)
                              }
                            />
                            <span>
                              <span className="font-medium text-ink">
                                {departure.departureReference}
                              </span>
                              <span className="block text-ink-muted">
                                {new Intl.DateTimeFormat('id-ID', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                }).format(new Date(departure.startsAt))}{' '}
                                · {departure.status}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : null}
          {pairCountExceeded ? (
            <p role="alert" className="text-xs text-red-800">
              Ada {pairs.length} kombinasi, melebihi batas API 100 item per penyimpanan. Kurangi
              jumlah Departure/paket atau pecah pengelolaan sebelum menyimpan; perubahan tidak
              dikirim sebagian.
            </p>
          ) : null}
          {canManage ? (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving || loading || pairCountExceeded}
                onClick={() => void save()}
                className="inline-flex min-h-9 items-center gap-1 bg-forest px-3 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Save size={13} />
                {saving ? 'Menyimpan…' : 'Simpan eligibility'}
              </button>
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Akses baca saja. Perubahan memerlukan izin pricing.add_on.manage.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
