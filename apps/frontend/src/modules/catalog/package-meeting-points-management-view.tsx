'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Save } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api/client';

type MeetingPoint = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  address: string;
  latitude: string | null;
  longitude: string | null;
  mapUrl: string | null;
  meetingInstructions: string | null;
  isActive: boolean;
  updatedAt: string;
};
type PackagePoint = {
  id: string;
  meetingPointId: string;
  code: string;
  name: string;
  address: string;
  additionalFeePerParticipant: string;
  currency: string;
  isActive: boolean;
};
type Form = {
  code: string;
  name: string;
  description: string;
  address: string;
  latitude: string;
  longitude: string;
  mapUrl: string;
  meetingInstructions: string;
  isActive: boolean;
};
const inputClass =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus';
const labelClass = 'grid gap-1.5 text-xs font-medium text-ink-secondary';
const blank = (): Form => ({
  code: '',
  name: '',
  description: '',
  address: '',
  latitude: '',
  longitude: '',
  mapUrl: '',
  meetingInstructions: '',
  isActive: true,
});
function errorText(error: unknown) {
  if (error instanceof ApiError && error.code === 'REVISION_CONFLICT')
    return 'Meeting Point berubah di tempat lain. Muat ulang sebelum menyimpan.';
  if (error instanceof ApiError) return 'Permintaan gagal (' + error.code + ').';
  return error instanceof Error ? error.message : 'Terjadi kendala saat menghubungi backend.';
}

export function PackageMeetingPointsManagementView({
  packageId,
  canRead,
  canManageMaster,
  canManagePackage,
}: {
  packageId: string;
  canRead: boolean;
  canManageMaster: boolean;
  canManagePackage: boolean;
}) {
  const [master, setMaster] = useState<MeetingPoint[]>([]);
  const [assigned, setAssigned] = useState<PackagePoint[]>([]);
  const [fees, setFees] = useState<Record<string, string>>({});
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
      const [points, prices] = await Promise.all([
        apiRequest<{ data: MeetingPoint[] }>('/admin/meeting-points'),
        apiRequest<{ data: PackagePoint[] }>(
          '/admin/pricing/packages/' + packageId + '/meeting-points',
        ),
      ]);
      setMaster(points.data);
      setAssigned(prices.data);
      setFees(
        Object.fromEntries(
          prices.data.map((p) => [p.meetingPointId, p.additionalFeePerParticipant]),
        ),
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [canRead, packageId]);
  useEffect(() => {
    void load();
  }, [load]);
  function edit(item: MeetingPoint) {
    setEditingId(item.id);
    setCreating(false);
    setForm({
      code: item.code,
      name: item.name,
      description: item.description ?? '',
      address: item.address,
      latitude: item.latitude ?? '',
      longitude: item.longitude ?? '',
      mapUrl: item.mapUrl ?? '',
      meetingInstructions: item.meetingInstructions ?? '',
      isActive: item.isActive,
    });
  }
  async function saveMaster(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        address: form.address.trim(),
        latitude: form.latitude === '' ? null : Number(form.latitude),
        longitude: form.longitude === '' ? null : Number(form.longitude),
        mapUrl: form.mapUrl.trim() || null,
        meetingInstructions: form.meetingInstructions.trim() || null,
      };
      if (editingId) {
        const current = master.find((p) => p.id === editingId);
        if (!current) throw new Error('Meeting Point tidak ditemukan. Muat ulang.');
        const result = await apiRequest<{ data: MeetingPoint }>(
          '/admin/meeting-points/' + editingId,
          {
            method: 'PUT',
            body: JSON.stringify({
              ...payload,
              expectedUpdatedAt: current.updatedAt,
              isActive: form.isActive,
            }),
          },
        );
        setMaster((items) => items.map((p) => (p.id === editingId ? result.data : p)));
      } else {
        const result = await apiRequest<{ data: MeetingPoint }>('/admin/meeting-points', {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ ...payload, code: form.code.trim().toUpperCase() }),
        });
        setMaster((items) => [...items, result.data].sort((a, b) => a.name.localeCompare(b.name)));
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
  async function saveAssignments() {
    setSaving(true);
    setError('');
    try {
      const result = await apiRequest<{ data: { items: PackagePoint[] } }>(
        '/admin/pricing/packages/' + packageId + '/meeting-points',
        {
          method: 'PUT',
          body: JSON.stringify({
            items: master
              .filter((p) => p.isActive && fees[p.id] !== undefined && fees[p.id].trim() !== '')
              .map((p) => ({
                meetingPointId: p.id,
                additionalFeePerParticipant: fees[p.id].trim(),
                currency: 'IDR',
              })),
          }),
        },
      );
      setAssigned(result.data.items);
      setFees(
        Object.fromEntries(
          result.data.items.map((p) => [p.meetingPointId, p.additionalFeePerParticipant]),
        ),
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }
  if (!canRead)
    return (
      <section className="border border-slate-200 bg-white p-4 text-sm text-ink-muted">
        Pengelolaan Meeting Point memerlukan izin pricing.meeting_point.read.
      </section>
    );
  return (
    <section className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-ink">Meeting Point paket</h2>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Master lokasi penjemputan dan biaya tambahan per peserta untuk paket ini. Meeting Point
            yang dinonaktifkan tidak dapat dipilih pada Departure baru.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => void load()}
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
              Lokasi baru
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
          Memuat Meeting Point…
        </p>
      ) : null}
      {(creating || editingId) && canManageMaster ? (
        <form onSubmit={saveMaster} className="space-y-3 border border-slate-200 p-3">
          <h3 className="text-sm font-semibold text-ink">
            {editingId ? 'Ubah Meeting Point' : 'Meeting Point baru'}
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
              Alamat
              <input
                className={inputClass}
                required
                maxLength={500}
                value={form.address}
                onChange={(e) => setForm((v) => ({ ...v, address: e.target.value }))}
              />
            </label>
            <label className={labelClass}>
              Latitude
              <input
                className={inputClass}
                type="number"
                step="0.0000001"
                min="-90"
                max="90"
                value={form.latitude}
                onChange={(e) => setForm((v) => ({ ...v, latitude: e.target.value }))}
              />
            </label>
            <label className={labelClass}>
              Longitude
              <input
                className={inputClass}
                type="number"
                step="0.0000001"
                min="-180"
                max="180"
                value={form.longitude}
                onChange={(e) => setForm((v) => ({ ...v, longitude: e.target.value }))}
              />
            </label>
            <label className={labelClass}>
              URL peta
              <input
                className={inputClass}
                type="url"
                value={form.mapUrl}
                onChange={(e) => setForm((v) => ({ ...v, mapUrl: e.target.value }))}
              />
            </label>
          </div>
          <label className={labelClass}>
            Deskripsi
            <textarea
              className={inputClass}
              rows={2}
              value={form.description}
              onChange={(e) => setForm((v) => ({ ...v, description: e.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Instruksi pertemuan
            <textarea
              className={inputClass}
              rows={2}
              value={form.meetingInstructions}
              onChange={(e) => setForm((v) => ({ ...v, meetingInstructions: e.target.value }))}
            />
          </label>
          {editingId ? (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((v) => ({ ...v, isActive: e.target.checked }))}
              />
              Lokasi aktif
            </label>
          ) : null}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-9 bg-forest px-3 text-xs font-semibold text-white"
            >
              <Save size={13} className="mr-1 inline" />
              Simpan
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
          <p className="pb-2 text-xs text-ink-muted">
            {assigned.length} lokasi saat ini tertaut ke paket.
          </p>
          {master.map((point) => (
            <div
              key={point.id}
              className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-center"
            >
              <div>
                <p className="text-sm font-semibold text-ink">
                  {point.name}{' '}
                  <span className="text-xs font-normal text-ink-muted">({point.code})</span>
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  {point.address} · {point.isActive ? 'Aktif' : 'Nonaktif'}
                </p>
              </div>
              <label className={labelClass}>
                Biaya tambahan / peserta (Rupiah)
                <input
                  className={inputClass}
                  inputMode="numeric"
                  pattern="(?:0|[1-9][0-9]{0,11})"
                  min="0"
                  step="1"
                  disabled={!canManagePackage || !point.isActive}
                  value={fees[point.id] ?? ''}
                  placeholder="0"
                  onChange={(e) =>
                    setFees((current) => ({ ...current, [point.id]: e.target.value }))
                  }
                />
              </label>
              {canManageMaster ? (
                <button
                  type="button"
                  onClick={() => edit(point)}
                  className="justify-self-start text-xs font-semibold text-forest underline"
                >
                  Ubah lokasi
                </button>
              ) : null}
            </div>
          ))}
          {master.length === 0 ? (
            <p className="py-4 text-sm text-ink-muted">Belum ada Meeting Point.</p>
          ) : null}
        </div>
      ) : null}
      {canManagePackage ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            Hanya lokasi dengan biaya terisi yang akan ditautkan ke paket. Gunakan 0 jika tanpa
            biaya tambahan.
          </p>
          <button
            type="button"
            disabled={saving || loading || !canManagePackage}
            onClick={() => void saveAssignments()}
            className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Save size={14} className="mr-1 inline" />
            Simpan Meeting Point paket
          </button>
        </div>
      ) : null}
    </section>
  );
}
