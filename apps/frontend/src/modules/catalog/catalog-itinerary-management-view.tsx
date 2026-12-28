'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';

type ItineraryItem = {
  id?: string;
  sortOrder: number;
  timeLabel: string | null;
  title: string;
  description: string | null;
};
type ItineraryDay = {
  id?: string;
  dayNumber: number;
  title: string;
  description: string | null;
  items: ItineraryItem[];
};
type ItineraryVariant = {
  id: string;
  travelProductId: string;
  packageId: string;
  title: string;
  summary: string | null;
  durationDays: number;
  isActive: boolean;
  updatedAt: string;
  days: ItineraryDay[];
};
type ItineraryForm = { title: string; summary: string; durationDays: string; days: ItineraryDay[] };

const inputClass =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus';
const labelClass = 'grid gap-1.5 text-xs font-medium text-ink-secondary';

function blankDay(dayNumber: number): ItineraryDay {
  return { dayNumber, title: 'Hari ' + dayNumber, description: '', items: [] };
}
function blankForm(): ItineraryForm {
  return { title: '', summary: '', durationDays: '1', days: [blankDay(1)] };
}
function errorText(error: unknown) {
  if (error instanceof ApiError) {
    const messages: Record<string, string> = {
      FORBIDDEN: 'Akun ini belum memiliki izin mengelola Itinerary.',
      REVISION_CONFLICT: 'Itinerary berubah sejak dibuka. Muat ulang lalu coba lagi.',
      ITINERARY_INCOMPATIBLE: 'Itinerary tidak cocok dengan paket yang dipilih.',
    };
    return messages[error.code] ?? 'Permintaan gagal (' + error.code + ').';
  }
  return error instanceof Error ? error.message : 'Terjadi kendala saat menghubungi backend.';
}

export function CatalogItineraryManagementView({
  productId,
  packageId,
  packageCode,
}: {
  productId: string;
  packageId: string;
  packageCode: string;
}) {
  const session = useAuthSession();
  const canRead = session.permissions.includes('catalog.itinerary.read');
  const canManage = session.permissions.includes('catalog.itinerary.manage');
  const [variants, setVariants] = useState<ItineraryVariant[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState<ItineraryForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedVariant = useMemo(
    () =>
      variants.find(
        (item) =>
          item.id === selectedId &&
          item.travelProductId === productId &&
          item.packageId === packageId,
      ) ?? null,
    [variants, selectedId, productId, packageId],
  );

  const loadVariants = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      const result = await apiRequest<{ data: ItineraryVariant[] }>(
        '/admin/catalog/travel-products/' +
          productId +
          '/itineraries?packageId=' +
          encodeURIComponent(packageId) +
          '&isActive=true',
      );
      if (isCurrent()) {
        setVariants(result.data);
        setSelectedId((current) =>
          result.data.some((item) => item.id === current) ? current : (result.data[0]?.id ?? ''),
        );
      }
      return result.data;
    },
    [productId, packageId],
  );

  useEffect(() => {
    if (!canRead || !productId || !packageId) {
      setLoading(false);
      return;
    }
    let active = true;
    setVariants([]);
    setSelectedId('');
    setForm(null);
    setError('');
    setLoading(true);
    loadVariants(() => active)
      .catch((cause) => {
        if (active) setError(errorText(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canRead, productId, packageId, loadVariants]);

  useEffect(() => {
    if (!selectedVariant) return;
    setForm({
      title: selectedVariant.title,
      summary: selectedVariant.summary ?? '',
      durationDays: String(selectedVariant.durationDays),
      days: selectedVariant.days.map((day) => ({
        ...day,
        description: day.description ?? '',
        items: day.items.map((item) => ({
          ...item,
          timeLabel: item.timeLabel ?? '',
          description: item.description ?? '',
        })),
      })),
    });
  }, [selectedVariant]);

  function startCreate() {
    setSelectedId('');
    setForm(blankForm());
    setError('');
    setNotice('');
  }

  function updateDuration(value: string) {
    const duration = Math.max(1, Math.min(100, Number(value) || 1));
    setForm((current) => {
      if (!current) return current;
      const days = Array.from(
        { length: duration },
        (_, index) => current.days[index] ?? blankDay(index + 1),
      );
      return {
        ...current,
        durationDays: value,
        days: days.map((day, index) => ({ ...day, dayNumber: index + 1 })),
      };
    });
  }

  function updateDay(dayIndex: number, patch: Partial<ItineraryDay>) {
    setForm((current) =>
      current
        ? {
            ...current,
            days: current.days.map((day, index) =>
              index === dayIndex ? { ...day, ...patch } : day,
            ),
          }
        : current,
    );
  }

  function addItem(dayIndex: number) {
    setForm((current) =>
      current
        ? {
            ...current,
            days: current.days.map((day, index) =>
              index === dayIndex
                ? {
                    ...day,
                    items: [
                      ...day.items,
                      { sortOrder: day.items.length, timeLabel: '', title: '', description: '' },
                    ],
                  }
                : day,
            ),
          }
        : current,
    );
  }

  function updateItem(dayIndex: number, itemIndex: number, patch: Partial<ItineraryItem>) {
    setForm((current) =>
      current
        ? {
            ...current,
            days: current.days.map((day, index) =>
              index === dayIndex
                ? {
                    ...day,
                    items: day.items.map((item, itemPosition) =>
                      itemPosition === itemIndex ? { ...item, ...patch } : item,
                    ),
                  }
                : day,
            ),
          }
        : current,
    );
  }

  function removeItem(dayIndex: number, itemIndex: number) {
    setForm((current) =>
      current
        ? {
            ...current,
            days: current.days.map((day, index) =>
              index === dayIndex
                ? {
                    ...day,
                    items: day.items
                      .filter((_, itemPosition) => itemPosition !== itemIndex)
                      .map((item, sortOrder) => ({ ...item, sortOrder })),
                  }
                : day,
            ),
          }
        : current,
    );
  }

  async function saveItinerary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    const durationDays = Number(form.durationDays);
    if (
      !Number.isSafeInteger(durationDays) ||
      durationDays < 1 ||
      durationDays > 100 ||
      form.days.length !== durationDays
    ) {
      setError('Jumlah hari harus sama dengan durasi itinerary.');
      return;
    }
    const payload = {
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      durationDays,
      days: form.days.map((day, index) => ({
        dayNumber: index + 1,
        title: day.title.trim(),
        description: day.description?.trim() || null,
        items: day.items.map((item, sortOrder) => ({
          sortOrder,
          timeLabel: item.timeLabel?.trim() || null,
          title: item.title.trim(),
          description: item.description?.trim() || null,
        })),
      })),
    };
    if (
      !payload.title ||
      payload.days.some((day) => !day.title || day.items.some((item) => !item.title))
    ) {
      setError('Judul itinerary, setiap hari, dan setiap aktivitas harus diisi.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      let saved: ItineraryVariant;
      if (selectedVariant && selectedVariant.id === selectedId) {
        const result = await apiRequest<{ data: ItineraryVariant }>(
          '/admin/catalog/itineraries/' + selectedVariant.id,
          {
            method: 'PUT',
            body: JSON.stringify({ ...payload, expectedUpdatedAt: selectedVariant.updatedAt }),
          },
        );
        saved = result.data;
      } else {
        const result = await apiRequest<{ data: ItineraryVariant }>(
          '/admin/catalog/travel-products/' + productId + '/itineraries',
          {
            method: 'POST',
            body: JSON.stringify({ ...payload, packageId }),
          },
        );
        saved = result.data;
      }
      await loadVariants();
      setSelectedId(saved.id);
      setNotice(
        'Itinerary tersimpan pada Draft Trip. Perubahan publik menunggu publikasi revision.',
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  async function deactivateSelected() {
    if (!selectedVariant) return;
    const reason = window.prompt('Alasan menonaktifkan itinerary (minimal 10 karakter):');
    if (reason === null) return;
    if (reason.trim().length < 10) {
      setError('Alasan penonaktifan minimal 10 karakter.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/catalog/itineraries/' + selectedVariant.id + '/deactivate', {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await loadVariants();
      setForm(null);
      setNotice('Itinerary dinonaktifkan.');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  if (!canRead) {
    return (
      <section className="border-l-2 border-amber-600 bg-amber-50 p-4 text-sm text-amber-950">
        Workspace Itinerary memerlukan izin catalog.itinerary.read.
      </section>
    );
  }

  return (
    <section className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-forest">
            Trip · Paket {packageCode}
          </p>
          <h2 className="mt-1 font-editorial text-2xl text-ink">Itinerary perjalanan</h2>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Susun urutan hari dan aktivitas untuk paket yang dipilih. Perubahan masuk ke Draft
            TravelProduct, bukan langsung ke halaman publik.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => loadVariants().catch((cause) => setError(errorText(cause)))}
            className="inline-flex min-h-9 items-center gap-1 border border-slate-300 px-3 text-xs text-ink"
          >
            <RefreshCw size={14} />
            Muat ulang
          </button>
          {canManage ? (
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex min-h-9 items-center gap-1 border border-slate-300 px-3 text-xs font-semibold text-forest"
            >
              <Plus size={14} />
              Tambah itinerary
            </button>
          ) : null}
        </div>
      </div>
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
          className="border-l-2 border-forest bg-forest/5 px-3 py-2 text-sm text-forest"
        >
          {notice}
        </p>
      ) : null}
      {loading ? (
        <p role="status" className="text-sm text-ink-secondary">
          Memuat itinerary…
        </p>
      ) : null}
      {!loading && variants.length === 0 && !form ? (
        <p className="border-y border-slate-200 py-4 text-sm text-ink-secondary">
          Belum ada itinerary untuk paket ini.
        </p>
      ) : null}
      {variants.length > 0 ? (
        <label className={labelClass}>
          Pilih itinerary
          <select
            className={inputClass}
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {variants.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} · {item.durationDays} hari
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {form ? (
        <form onSubmit={saveItinerary} className="space-y-5 border-t border-slate-200 pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Nama itinerary
              <input
                className={inputClass}
                required
                maxLength={200}
                disabled={!canManage || saving}
                value={form.title}
                onChange={(event) =>
                  setForm((current) =>
                    current ? { ...current, title: event.target.value } : current,
                  )
                }
              />
            </label>
            <label className={labelClass}>
              Durasi (hari)
              <input
                className={inputClass}
                type="number"
                min="1"
                max="100"
                required
                disabled={!canManage || saving}
                value={form.durationDays}
                onChange={(event) => updateDuration(event.target.value)}
              />
            </label>
          </div>
          <label className={labelClass}>
            Ringkasan
            <textarea
              className={inputClass}
              rows={2}
              disabled={!canManage || saving}
              value={form.summary}
              onChange={(event) =>
                setForm((current) =>
                  current ? { ...current, summary: event.target.value } : current,
                )
              }
            />
          </label>
          <div className="space-y-4">
            {form.days.map((day, dayIndex) => (
              <article key={day.dayNumber} className="space-y-3 border-l-2 border-forest pl-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-ink">Hari {day.dayNumber}</h3>
                  <span className="text-xs text-ink-muted">{day.items.length} aktivitas</span>
                </div>
                <label className={labelClass}>
                  Judul hari
                  <input
                    className={inputClass}
                    required
                    disabled={!canManage || saving}
                    value={day.title}
                    onChange={(event) => updateDay(dayIndex, { title: event.target.value })}
                  />
                </label>
                <label className={labelClass}>
                  Deskripsi hari
                  <textarea
                    className={inputClass}
                    rows={2}
                    disabled={!canManage || saving}
                    value={day.description ?? ''}
                    onChange={(event) => updateDay(dayIndex, { description: event.target.value })}
                  />
                </label>
                <div className="space-y-3">
                  {day.items.map((item, itemIndex) => (
                    <div
                      key={itemIndex}
                      className="grid gap-2 border-t border-slate-200 pt-3 sm:grid-cols-[110px_minmax(0,1fr)_auto]"
                    >
                      <label className={labelClass}>
                        Waktu
                        <input
                          className={inputClass}
                          maxLength={80}
                          disabled={!canManage || saving}
                          value={item.timeLabel ?? ''}
                          onChange={(event) =>
                            updateItem(dayIndex, itemIndex, { timeLabel: event.target.value })
                          }
                          placeholder="08.00"
                        />
                      </label>
                      <div className="grid gap-2">
                        <label className={labelClass}>
                          Aktivitas
                          <input
                            className={inputClass}
                            required
                            disabled={!canManage || saving}
                            value={item.title}
                            onChange={(event) =>
                              updateItem(dayIndex, itemIndex, { title: event.target.value })
                            }
                          />
                        </label>
                        <label className={labelClass}>
                          Keterangan
                          <input
                            className={inputClass}
                            disabled={!canManage || saving}
                            value={item.description ?? ''}
                            onChange={(event) =>
                              updateItem(dayIndex, itemIndex, { description: event.target.value })
                            }
                          />
                        </label>
                      </div>
                      {canManage ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => removeItem(dayIndex, itemIndex)}
                          aria-label="Hapus aktivitas"
                          className="self-end p-2 text-red-700"
                        >
                          <Trash2 size={16} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {canManage ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => addItem(dayIndex)}
                      className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-forest underline"
                    >
                      <Plus size={13} />
                      Tambah aktivitas
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
          {canManage ? (
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 items-center gap-2 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Save size={15} />
                {saving
                  ? 'Menyimpan…'
                  : selectedVariant && selectedVariant.id === selectedId
                    ? 'Simpan itinerary'
                    : 'Buat itinerary'}
              </button>
              {selectedVariant && selectedVariant.id === selectedId ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={deactivateSelected}
                  className="min-h-10 border border-red-300 px-3 text-sm text-red-700"
                >
                  Nonaktifkan
                </button>
              ) : null}
            </div>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}
