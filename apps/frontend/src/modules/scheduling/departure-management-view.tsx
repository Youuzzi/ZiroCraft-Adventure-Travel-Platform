'use client';

import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';
import { CrewRosterPanel } from '@/modules/operations/crew-roster/panel';
import { DepartureManifestPanel } from '@/modules/operations/departure-manifest/panel';
import { DepartureCancellationWorkspace } from './departure-cancellation-workspace';

type Departure = {
  id: string;
  departureReference: string;
  travelProductId: string;
  productTitle: string;
  productSlug: string;
  pricePackageId: string | null;
  packageName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  capacityUnit: string;
  capacityTotal: number;
  capacityAllocated: number;
  capacityAvailable: number;
  updatedAt: string;
};
type PricePackage = { id: string; code: string; name: string; isActive: boolean };
type ItineraryVariant = { id: string; packageId: string; title: string; isActive: boolean };
type EligibleMeetingPoint = {
  id: string;
  meetingPointId: string;
  code: string;
  name: string;
  address: string;
  additionalFeePerParticipant: string;
  currency: string;
  isActive: boolean;
};
type DepartureDetail = Departure & {
  meetingPoints: Array<{
    meetingPointId: string;
    code: string;
    name: string;
    address: string | null;
    pricePackageId: string;
    itineraryVariantId: string | null;
  }>;
};
type Assignment = {
  pricePackageId: string;
  meetingPointId: string;
  itineraryVariantId: string | null;
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : '—';
}
function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'REVISION_CONFLICT')
      return 'Departure berubah di tempat lain. Muat ulang detail sebelum menyimpan.';
    if (error.code === 'MEETING_POINT_NOT_ALLOWED')
      return 'Meeting Point tidak lagi memenuhi konfigurasi paket. Muat ulang pilihan.';
    return 'Permintaan gagal (' + error.code + ').';
  }
  return error instanceof Error ? error.message : 'Terjadi kendala saat menghubungi backend.';
}

export function DepartureManagementView() {
  const session = useAuthSession();
  const canManageMeetingPoints = session.permissions.includes(
    'scheduling.departure.meeting_point.manage',
  );
  const canReadPackageMeetingPoints = session.permissions.includes('pricing.package.read');
  const canReadItineraries = session.permissions.includes('catalog.itinerary.read');
  const [items, setItems] = useState<Departure[]>([]);
  const [detail, setDetail] = useState<DepartureDetail | null>(null);
  const [packages, setPackages] = useState<PricePackage[]>([]);
  const [eligibleByPackage, setEligibleByPackage] = useState<
    Record<string, EligibleMeetingPoint[]>
  >({});
  const [variantsByPackage, setVariantsByPackage] = useState<Record<string, ItineraryVariant[]>>(
    {},
  );
  const [variantSelections, setVariantSelections] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void apiRequest<{ data: Departure[] }>('/admin/scheduling/departures')
      .then((result) => {
        if (active) setItems(result.data);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorText(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function openDeparture(item: Departure) {
    setDetailLoading(true);
    setError('');
    setNotice('');
    setDetail(null);
    setSelected([]);
    setPackages([]);
    setEligibleByPackage({});
    setVariantsByPackage({});
    setVariantSelections({});
    try {
      const result = await apiRequest<{ data: DepartureDetail }>(
        '/admin/scheduling/departures/' + item.id,
      );
      const current = result.data;
      setDetail(current);
      setSelected(
        current.meetingPoints.map((point) => point.pricePackageId + ':' + point.meetingPointId),
      );
      if (!canReadPackageMeetingPoints) {
        setPackages([]);
        setEligibleByPackage({});
        return;
      }
      const packageResult = await apiRequest<{ data: PricePackage[] }>(
        '/admin/catalog/travel-products/' + current.travelProductId + '/packages',
      );
      const availablePackages = packageResult.data.filter(
        (pricePackage) =>
          pricePackage.isActive &&
          (!current.pricePackageId || current.pricePackageId === pricePackage.id),
      );
      const mappings = await Promise.all(
        availablePackages.map(async (pricePackage) => {
          const points = await apiRequest<{ data: EligibleMeetingPoint[] }>(
            '/admin/pricing/packages/' + pricePackage.id + '/meeting-points',
          );
          const variants = canReadItineraries
            ? await apiRequest<{ data: ItineraryVariant[] }>(
                '/admin/catalog/travel-products/' +
                  current.travelProductId +
                  '/itineraries?packageId=' +
                  encodeURIComponent(pricePackage.id) +
                  '&isActive=true',
              )
            : { data: [] as ItineraryVariant[] };
          return [
            pricePackage.id,
            points.data.filter((point) => point.isActive),
            variants.data.filter((variant) => variant.isActive),
          ] as const;
        }),
      );
      const nextEligible = Object.fromEntries(
        mappings.map(([packageId, points]) => [packageId, points]),
      );
      const nextVariants = Object.fromEntries(
        mappings.map(([packageId, , variants]) => [packageId, variants]),
      );
      setPackages(availablePackages);
      setEligibleByPackage(nextEligible);
      setVariantsByPackage(nextVariants);
      setVariantSelections(
        Object.fromEntries(
          current.meetingPoints.map((point) => {
            const key = point.pricePackageId + ':' + point.meetingPointId;
            const activeVariants = nextVariants[point.pricePackageId] ?? [];
            const activeVariantId = canReadItineraries
              ? activeVariants.some((variant) => variant.id === point.itineraryVariantId)
                ? (point.itineraryVariantId ?? '')
                : ''
              : (point.itineraryVariantId ?? '');
            return [key, activeVariantId];
          }),
        ),
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setDetailLoading(false);
    }
  }

  function toggle(pricePackageId: string, meetingPointId: string, checked: boolean) {
    const key = pricePackageId + ':' + meetingPointId;
    setSelected((current) =>
      checked
        ? current.includes(key)
          ? current
          : [...current, key]
        : current.filter((item) => item !== key),
    );
  }

  const orphanedMeetingPoints = detail
    ? detail.meetingPoints.filter(
        (point) =>
          !(eligibleByPackage[point.pricePackageId] ?? []).some(
            (option) => option.meetingPointId === point.meetingPointId,
          ),
      )
    : [];
  const selectedOrphanedMeetingPoints = orphanedMeetingPoints.filter((point) =>
    selected.includes(point.pricePackageId + ':' + point.meetingPointId),
  );
  const selectedMissingVariants = selected.filter((key) => !variantSelections[key]);

  async function saveMeetingPoints() {
    if (!detail) return;
    setSaving(true);
    setError('');
    setNotice('');
    const assignments: Assignment[] = selected.map((key) => {
      const [pricePackageId, meetingPointId] = key.split(':');
      return { pricePackageId, meetingPointId, itineraryVariantId: variantSelections[key] || null };
    });
    try {
      const result = await apiRequest<{
        data: { departureId: string; updatedAt: string; items: DepartureDetail['meetingPoints'] };
      }>('/admin/scheduling/departures/' + detail.id + '/meeting-points', {
        method: 'PUT',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ expectedUpdatedAt: detail.updatedAt, items: assignments }),
      });
      const nextDetail = {
        ...detail,
        updatedAt: result.data.updatedAt,
        meetingPoints: result.data.items,
      };
      setDetail(nextDetail);
      setItems((current) =>
        current.map((item) =>
          item.id === detail.id ? { ...item, updatedAt: result.data.updatedAt } : item,
        ),
      );
      setSelected(
        result.data.items.map((point) => point.pricePackageId + ':' + point.meetingPointId),
      );
      setVariantSelections(
        Object.fromEntries(
          result.data.items.map((point) => [
            point.pricePackageId + ':' + point.meetingPointId,
            point.itineraryVariantId ?? '',
          ]),
        ),
      );
      setNotice('Meeting Point Departure berhasil disimpan.');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-6">
      <header className="border-b border-slate-300 pb-6">
        <p className="text-sm font-medium text-forest">Ruang kerja · OPERASIONAL</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Jadwal keberangkatan</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
          Jadwal dan kapasitas dibaca langsung dari Departure backend. Ketersediaan selalu
          divalidasi ulang saat checkout.
        </p>
      </header>
      <DepartureCancellationWorkspace />
      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}
      {loading ? (
        <p role="status" className="py-8 text-sm text-ink-secondary">
          Memuat jadwal…
        </p>
      ) : items.length === 0 ? (
        <div className="border-y border-slate-300 py-8">
          <h2 className="font-editorial text-2xl text-ink">Belum ada Departure</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Departure yang dibuat melalui workflow Scheduling akan tampil di sini.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-surface text-xs text-ink-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Departure</th>
                <th className="px-4 py-3 font-medium">Produk / Paket</th>
                <th className="px-4 py-3 font-medium">Mulai</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Kapasitas</th>
                <th className="px-4 py-3 font-medium">Pengaturan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-surface">
                  <th className="px-4 py-4 text-sm font-medium text-ink">
                    {item.departureReference}
                  </th>
                  <td className="px-4 py-4 text-sm text-ink-secondary">
                    {item.productTitle}
                    {item.packageName ? ' · ' + item.packageName : ''}
                  </td>
                  <td className="px-4 py-4 text-sm text-ink-secondary">
                    {formatDate(item.startsAt)}
                  </td>
                  <td className="px-4 py-4 text-xs font-medium text-forest">{item.status}</td>
                  <td className="px-4 py-4 text-sm tabular-nums text-ink-secondary">
                    {item.capacityAllocated}/{item.capacityTotal} {item.capacityUnit.toLowerCase()}{' '}
                    · sisa {item.capacityAvailable}
                  </td>
                  <td className="px-4 py-4">
                    <button
                      type="button"
                      onClick={() => void openDeparture(item)}
                      className="text-xs font-semibold text-forest underline"
                    >
                      Kelola Departure
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detailLoading && !detail ? (
        <p role="status" className="border border-slate-200 bg-white p-4 text-sm text-ink-muted">
          Memuat detail Departure dan pilihan Meeting Point…
        </p>
      ) : null}
      {detail ? (
        <section className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-forest">KONFIGURASI DEPARTURE</p>
              <h2 className="mt-1 font-editorial text-2xl text-ink">{detail.departureReference}</h2>
              <p className="mt-1 text-xs text-ink-muted">
                {detail.productTitle} · {formatDate(detail.startsAt)} · {detail.status}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="min-h-9 border border-slate-300 px-3 text-xs"
            >
              Tutup
            </button>
          </header>
          {detailLoading ? (
            <p role="status" className="text-sm text-ink-muted">
              Memuat konfigurasi…
            </p>
          ) : null}
          {!canReadPackageMeetingPoints ? (
            <p className="text-sm text-amber-800">
              Pembacaan pilihan Meeting Point per paket memerlukan izin pricing.package.read.
            </p>
          ) : null}
          <p className="text-xs leading-5 text-ink-muted">
            Setiap Meeting Point yang akan dipakai Booking harus dipasangkan dengan itinerary
            variant aktif untuk paketnya. Variant juga harus termasuk TravelProduct revision yang
            sudah diterbitkan agar pilihan tampil pada katalog publik.
          </p>
          {canReadPackageMeetingPoints && packages.length === 0 && !detailLoading ? (
            <p className="text-sm text-ink-muted">
              Tidak ada PricePackage aktif yang dapat dipasangkan ke Departure ini.
            </p>
          ) : null}
          {packages.map((pricePackage) => {
            const options = eligibleByPackage[pricePackage.id] ?? [];
            return (
              <section key={pricePackage.id} className="border border-slate-200 p-3">
                <h3 className="text-sm font-semibold text-ink">
                  Paket {pricePackage.code} · {pricePackage.name}
                </h3>
                {options.length ? (
                  <div className="mt-2 divide-y divide-slate-100">
                    {options.map((point) => {
                      const key = pricePackage.id + ':' + point.meetingPointId;
                      const isSelected = selected.includes(key);
                      const variants = variantsByPackage[pricePackage.id] ?? [];
                      return (
                        <div
                          key={point.meetingPointId}
                          className="border-b border-slate-100 py-2 last:border-0"
                        >
                          <label className="flex items-start gap-2 text-sm">
                            <input
                              type="checkbox"
                              className="mt-1"
                              disabled={
                                !canManageMeetingPoints ||
                                saving ||
                                (detail.status !== 'DRAFT' && detail.status !== 'PUBLISHED')
                              }
                              checked={isSelected}
                              onChange={(event) =>
                                toggle(pricePackage.id, point.meetingPointId, event.target.checked)
                              }
                            />
                            <span>
                              <span className="font-medium text-ink">
                                {point.name} ({point.code})
                              </span>
                              <span className="block text-xs text-ink-muted">
                                {point.address} · tambahan {point.additionalFeePerParticipant}{' '}
                                {point.currency} / peserta
                              </span>
                            </span>
                          </label>
                          {isSelected ? (
                            <div className="ml-6 mt-2 max-w-xl">
                              {canReadItineraries ? (
                                <label className="grid gap-1 text-xs text-ink-secondary">
                                  <span>Itinerary variant aktif (wajib untuk Booking)</span>
                                  <select
                                    className="min-h-9 border border-slate-300 bg-white px-2 text-xs text-ink"
                                    disabled={!canManageMeetingPoints || saving}
                                    value={variantSelections[key] ?? ''}
                                    onChange={(event) =>
                                      setVariantSelections((current) => ({
                                        ...current,
                                        [key]: event.target.value,
                                      }))
                                    }
                                  >
                                    <option value="">Pilih itinerary variant</option>
                                    {variants.map((variant) => (
                                      <option key={variant.id} value={variant.id}>
                                        {variant.title}
                                      </option>
                                    ))}
                                  </select>
                                  {!variants.length ? (
                                    <span className="text-amber-800">
                                      Belum ada itinerary variant aktif untuk paket ini. Buat
                                      melalui Catalog → Itinerary.
                                    </span>
                                  ) : null}
                                </label>
                              ) : (
                                <p className="text-xs text-amber-800">
                                  Memerlukan izin catalog.itinerary.read untuk memilih itinerary
                                  variant. Variant existing akan dipertahankan bila masih tersimpan.
                                </p>
                              )}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-ink-muted">
                    Belum ada Meeting Point aktif yang ditautkan ke paket ini. Atur terlebih dahulu
                    pada Catalog → Pricing.
                  </p>
                )}
              </section>
            );
          })}
          {orphanedMeetingPoints.length ? (
            <section className="border border-amber-300 bg-amber-50 p-3">
              <h3 className="text-sm font-semibold text-amber-950">
                Assignment lama tidak lagi eligible
              </h3>
              <p className="mt-1 text-xs leading-5 text-amber-900">
                Meeting Point ini sudah dinonaktifkan atau tidak lagi ditautkan ke paket. Lepas
                centangnya untuk menghapus assignment lama sebelum menyimpan. Backend tidak
                mengizinkan assignment yang tidak eligible.
              </p>
              <div className="mt-2 divide-y divide-amber-200">
                {orphanedMeetingPoints.map((point) => {
                  const key = point.pricePackageId + ':' + point.meetingPointId;
                  return (
                    <label key={key} className="flex items-start gap-2 py-2 text-xs text-amber-950">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        disabled={
                          !canManageMeetingPoints ||
                          saving ||
                          (detail.status !== 'DRAFT' && detail.status !== 'PUBLISHED')
                        }
                        checked={selected.includes(key)}
                        onChange={(event) =>
                          toggle(point.pricePackageId, point.meetingPointId, event.target.checked)
                        }
                      />
                      <span>
                        {point.name} ({point.code}) ·{' '}
                        {packages.find((item) => item.id === point.pricePackageId)?.name ??
                          'Paket tidak aktif atau tidak tersedia'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          ) : null}
          {selectedMissingVariants.length > 0 ? (
            <p
              role="alert"
              className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs text-amber-950"
            >
              {selectedMissingVariants.length} Meeting Point yang dipilih belum memiliki itinerary
              variant aktif. Pilih variant untuk setiap lokasi atau lepas pilihan tersebut;
              konfigurasi tanpa variant tidak dapat dipakai untuk Booking.
            </p>
          ) : null}
          {canManageMeetingPoints ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
              <p className="text-xs text-ink-muted">
                Penyimpanan hanya tersedia untuk Departure Draft atau Published. Riwayat Booking
                yang sudah ada tidak diubah oleh perubahan konfigurasi ini.
              </p>
              <button
                type="button"
                disabled={
                  saving ||
                  detailLoading ||
                  Boolean(error) ||
                  selectedOrphanedMeetingPoints.length > 0 ||
                  selectedMissingVariants.length > 0 ||
                  (detail.status !== 'DRAFT' && detail.status !== 'PUBLISHED') ||
                  !canReadPackageMeetingPoints
                }
                onClick={() => void saveMeetingPoints()}
                className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Menyimpan…' : 'Simpan Meeting Point Departure'}
              </button>
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Akses baca saja. Penyimpanan memerlukan izin
              scheduling.departure.meeting_point.manage.
            </p>
          )}
          {notice ? (
            <p role="status" className="text-sm text-forest">
              {notice}
            </p>
          ) : null}
        </section>
      ) : null}
      {detail ? <CrewRosterPanel key={detail.id} departureId={detail.id} /> : null}
      {detail ? (
        <DepartureManifestPanel key={'manifest-' + detail.id} departureId={detail.id} />
      ) : null}
    </section>
  );
}
