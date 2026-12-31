'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api/client';

type Item = { title: string; description: string; isActive: boolean };
type StoredItem = Item & { id: string; sortOrder: number };
type Collection = { packageId: string; updatedAt: string; items: StoredItem[] };

const inputClass =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus';
const labelClass = 'grid gap-1.5 text-xs font-medium text-ink-secondary';
const blankItem = (): Item => ({ title: '', description: '', isActive: true });

function message(error: unknown) {
  if (error instanceof ApiError && error.code === 'REVISION_CONFLICT')
    return 'Paket berubah di tempat lain. Muat ulang sebelum menyimpan.';
  if (error instanceof ApiError) return 'Penyimpanan gagal (' + error.code + ').';
  return error instanceof Error ? error.message : 'Terjadi kendala saat menghubungi backend.';
}

export function PackageInclusionsExclusionsManagementView({
  packageId,
  initialUpdatedAt,
  canRead,
  canManage,
  onUpdatedAtChange,
}: {
  packageId: string;
  initialUpdatedAt: string;
  canRead: boolean;
  canManage: boolean;
  onUpdatedAtChange: (packageId: string, updatedAt: string) => void;
}) {
  const [inclusions, setInclusions] = useState<Item[]>([]);
  const [exclusions, setExclusions] = useState<Item[]>([]);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<'inclusions' | 'exclusions' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setUpdatedAt(initialUpdatedAt);
  }, [initialUpdatedAt]);

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError('');
    try {
      const [included, excluded] = await Promise.all([
        apiRequest<{ data: Collection }>('/admin/pricing/packages/' + packageId + '/inclusions'),
        apiRequest<{ data: Collection }>('/admin/pricing/packages/' + packageId + '/exclusions'),
      ]);
      const current =
        included.data.updatedAt >= excluded.data.updatedAt
          ? included.data.updatedAt
          : excluded.data.updatedAt;
      setInclusions(
        included.data.items.map(({ title, description, isActive }) => ({
          title,
          description: description ?? '',
          isActive,
        })),
      );
      setExclusions(
        excluded.data.items.map(({ title, description, isActive }) => ({
          title,
          description: description ?? '',
          isActive,
        })),
      );
      setUpdatedAt(current);
      onUpdatedAtChange(packageId, current);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [packageId, canRead, onUpdatedAtChange]);

  useEffect(() => {
    void load();
  }, [load]);

  function updateItem(kind: 'inclusions' | 'exclusions', index: number, patch: Partial<Item>) {
    const setter = kind === 'inclusions' ? setInclusions : setExclusions;
    setter((current) =>
      current.map((item, position) => (position === index ? { ...item, ...patch } : item)),
    );
  }

  function moveItem(kind: 'inclusions' | 'exclusions', index: number, direction: -1 | 1) {
    const setter = kind === 'inclusions' ? setInclusions : setExclusions;
    setter((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function save(kind: 'inclusions' | 'exclusions') {
    const items = (kind === 'inclusions' ? inclusions : exclusions).map((item, sortOrder) => ({
      title: item.title.trim(),
      description: item.description.trim() || null,
      isActive: item.isActive,
      sortOrder,
    }));
    if (items.some((item) => !item.title)) {
      setError('Judul setiap item wajib diisi.');
      return;
    }
    setSaving(kind);
    setError('');
    try {
      const result = await apiRequest<{ data: { updatedAt: string } }>(
        '/admin/pricing/packages/' + packageId + '/' + kind,
        {
          method: 'PUT',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ expectedUpdatedAt: updatedAt, items }),
        },
      );
      setUpdatedAt(result.data.updatedAt);
      onUpdatedAtChange(packageId, result.data.updatedAt);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setSaving(null);
    }
  }

  function renderCollection(
    kind: 'inclusions' | 'exclusions',
    title: string,
    description: string,
    items: Item[],
  ) {
    const setter = kind === 'inclusions' ? setInclusions : setExclusions;
    return (
      <section className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
            <p className="mt-1 text-xs leading-5 text-ink-muted">{description}</p>
          </div>
          {canManage ? (
            <button
              type="button"
              onClick={() => setter((current) => [...current, blankItem()])}
              className="inline-flex min-h-9 items-center gap-1 border border-slate-300 px-3 text-xs font-semibold text-forest"
            >
              <Plus size={14} />
              Tambah item
            </button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-ink-muted">Belum ada item.</p>
        ) : (
          items.map((item, index) => (
            <article key={kind + '-' + index} className="space-y-2 border border-slate-200 p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className={labelClass}>
                  Judul
                  <input
                    className={inputClass}
                    maxLength={180}
                    disabled={!canManage || saving !== null}
                    value={item.title}
                    onChange={(event) => updateItem(kind, index, { title: event.target.value })}
                  />
                </label>
                <label className={labelClass}>
                  Keterangan
                  <textarea
                    className={inputClass}
                    rows={2}
                    maxLength={2000}
                    disabled={!canManage || saving !== null}
                    value={item.description}
                    onChange={(event) =>
                      updateItem(kind, index, { description: event.target.value })
                    }
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.isActive}
                    disabled={!canManage || saving !== null}
                    onChange={(event) =>
                      updateItem(kind, index, { isActive: event.target.checked })
                    }
                  />
                  Aktif pada publikasi
                </label>
                {canManage ? (
                  <div className="ml-auto flex gap-3">
                    <button
                      type="button"
                      disabled={index === 0 || saving !== null}
                      onClick={() => moveItem(kind, index, -1)}
                      className="underline disabled:opacity-40"
                    >
                      Naik
                    </button>
                    <button
                      type="button"
                      disabled={index === items.length - 1 || saving !== null}
                      onClick={() => moveItem(kind, index, 1)}
                      className="underline disabled:opacity-40"
                    >
                      Turun
                    </button>
                    <button
                      type="button"
                      disabled={saving !== null}
                      onClick={() =>
                        setter((current) => current.filter((_, position) => position !== index))
                      }
                      className="inline-flex items-center gap-1 text-red-700 underline"
                    >
                      <Trash2 size={13} />
                      Hapus
                    </button>
                  </div>
                ) : null}
              </div>
            </article>
          ))
        )}
        {canManage ? (
          <button
            type="button"
            disabled={saving !== null || loading}
            onClick={() => void save(kind)}
            className="inline-flex min-h-10 items-center gap-2 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Save size={14} />
            {saving === kind
              ? 'Menyimpan…'
              : 'Simpan ' + (kind === 'inclusions' ? 'inclusions' : 'exclusions')}
          </button>
        ) : null}
      </section>
    );
  }

  if (!canRead)
    return (
      <p className="text-xs text-ink-muted">
        Pengelolaan inclusion/exclusion memerlukan izin pricing.package.read.
      </p>
    );

  return (
    <section className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-ink">Fasilitas paket</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Inclusion dan exclusion dikelola terpisah per paket. Perubahan hanya tampil setelah
            revision Trip diterbitkan.
          </p>
        </div>
        <button
          type="button"
          disabled={loading || saving !== null}
          onClick={() => void load()}
          className="inline-flex min-h-9 items-center gap-1 border border-slate-300 px-3 text-xs"
        >
          <RefreshCw size={13} />
          Muat ulang
        </button>
      </div>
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
          Memuat fasilitas paket…
        </p>
      ) : null}
      {!loading ? (
        <>
          {renderCollection(
            'inclusions',
            'Termasuk dalam paket',
            'Layanan/fasilitas yang sudah termasuk dalam harga paket.',
            inclusions,
          )}
          {renderCollection(
            'exclusions',
            'Tidak termasuk dalam paket',
            'Item yang tidak termasuk harga; biaya tambahan berbayar harus dikonfigurasi sebagai Add-on.',
            exclusions,
          )}
        </>
      ) : null}
    </section>
  );
}
