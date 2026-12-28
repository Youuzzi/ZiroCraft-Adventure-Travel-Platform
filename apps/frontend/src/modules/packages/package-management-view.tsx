'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ManagedPackage } from '@/features/packages/package-cms-model';
import type { TravelPackage } from '@/features/packages/package-model';
import type { ItineraryDay } from '@/features/destinations/destination-model';
import type { DestinationRecord } from '@/features/destinations/destination-model';
import { getMockPackageChangeEvent } from '@/features/packages/mock-package-repository';
import { getDataRepositories } from '@/lib/data-provider';
import { visualAssets } from '@/lib/visual-assets';

type PackageForm = {
  id: string;
  name: string;
  slug: string;
  description: string;
  tripType: TravelPackage['tripType'];
  experience: TravelPackage['experience'];
  difficulty: TravelPackage['difficulty'];
  duration: string;
  destinationName: string;
  destinationSlug: string;
  city: string;
  province: string;
  assetKey: keyof typeof visualAssets;
  meetingPoints: { id: string; name: string; price: string }[];
  itinerary: ItineraryDay[];
  inclusions: string;
  exclusions: string;
  equipment: string;
  addOns: string;
  isActive: boolean;
  publicationStatus: ManagedPackage['publicationStatus'];
  sortOrder: number;
  isPopular: boolean;
};

const initialForm: PackageForm = {
  id: '',
  name: '',
  slug: '',
  description: '',
  tripType: 'OPEN',
  experience: 'CAMPING',
  difficulty: 'Beginner',
  duration: '',
  destinationName: '',
  destinationSlug: '',
  city: '',
  province: '',
  assetKey: 'destinationLandscape',
  meetingPoints: [{ id: 'meeting-point-1', name: '', price: '' }],
  itinerary: [
    {
      day: 1,
      title: '',
      activities: [{ time: '', title: '', description: '' }],
    },
  ],
  inclusions: '',
  exclusions: '',
  equipment: '',
  addOns: '',
  isActive: true,
  publicationStatus: 'DRAFT',
  sortOrder: 0,
  isPopular: false,
};

const inputClass =
  'min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus';
const labelClass = 'grid gap-1.5 text-sm font-medium text-ink';

function slugify(value: string): string {
  return value
    .toLocaleLowerCase('id-ID')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function splitLines(value: string): string[] {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
}

function toForm(record: ManagedPackage): PackageForm {
  const tripPackage = record.package;
  const assetKey = Object.entries(visualAssets).find(
    ([, asset]) => asset.src === tripPackage.destination.image.src,
  )?.[0] as keyof typeof visualAssets | undefined;

  return {
    ...initialForm,
    id: tripPackage.id,
    name: tripPackage.name,
    slug: tripPackage.slug,
    description: tripPackage.description,
    tripType: tripPackage.tripType,
    experience: tripPackage.experience,
    difficulty: tripPackage.difficulty,
    duration: tripPackage.duration,
    destinationName: tripPackage.destination.name,
    destinationSlug: tripPackage.destination.slug,
    city: tripPackage.destination.city,
    province: tripPackage.destination.province,
    assetKey: assetKey ?? 'destinationLandscape',
    meetingPoints: tripPackage.meetingPoints.map((point) => ({
      id: point.id,
      name: point.name,
      price: point.additionalFeePerParticipant?.toString() ?? '',
    })),
    itinerary: tripPackage.itinerary,
    inclusions: tripPackage.inclusions.join('\n'),
    exclusions: tripPackage.exclusions.join('\n'),
    equipment: tripPackage.equipment.join('\n'),
    addOns: tripPackage.addOns.join('\n'),
    isActive: record.isActive,
    publicationStatus: record.publicationStatus,
    sortOrder: record.sortOrder,
    isPopular: record.isPopular,
  };
}

function toRecord(
  form: PackageForm,
  existingStatus: ManagedPackage['publicationStatus'],
): ManagedPackage {
  const image = visualAssets[form.assetKey];
  return {
    isActive: form.isActive,
    publicationStatus: existingStatus,
    sortOrder: form.sortOrder,
    isPopular: form.isPopular,
    package: {
      id: form.id || crypto.randomUUID(),
      slug: slugify(form.slug),
      name: form.name.trim(),
      description: form.description.trim(),
      tripType: form.tripType,
      experience: form.experience,
      difficulty: form.difficulty,
      duration: form.duration.trim(),
      destination: {
        slug: slugify(form.destinationSlug),
        name: form.destinationName.trim(),
        city: form.city.trim(),
        province: form.province.trim(),
        image,
        gallery: [image],
      },
      meetingPoints: form.meetingPoints
        .filter((point) => point.name.trim())
        .map((point) => ({
          id: point.id,
          name: point.name.trim(),
          additionalFeePerParticipant: point.price ? Number(point.price) : null,
        })),
      itinerary: form.itinerary.map((day, index) => ({ ...day, day: index + 1 })),
      inclusions: splitLines(form.inclusions),
      exclusions: splitLines(form.exclusions),
      equipment: splitLines(form.equipment),
      addOns: splitLines(form.addOns),
    },
  };
}

export function PackageManagementView() {
  const repository = getDataRepositories().packageManagement;
  const [records, setRecords] = useState<ManagedPackage[]>([]);
  const [destinationOptions, setDestinationOptions] = useState<DestinationRecord[]>([]);
  const [form, setForm] = useState<PackageForm>(initialForm);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('Memuat paket dari penyimpanan lokal…');
  const pageSize = 8;

  async function loadRecords() {
    try {
      const [nextRecords, destinationRecords] = await Promise.all([
        repository.getAllForManagement(),
        getDataRepositories().destinationManagement.getAllForManagement(),
      ]);
      setRecords(nextRecords);
      setDestinationOptions(
        destinationRecords
          .filter((record) => record.isActive && record.publicationStatus === 'PUBLISHED')
          .map((record) => record.destination),
      );
      setNotice('Data paket tersimpan di browser ini.');
    } catch {
      setNotice('Paket CMS belum tersedia pada mode API. Periksa kontrak backend.');
    }
  }

  useEffect(() => {
    void loadRecords();
    const refresh = () => void loadRecords();
    window.addEventListener(getMockPackageChangeEvent(), refresh);
    return () => window.removeEventListener(getMockPackageChangeEvent(), refresh);
  }, []);

  useEffect(() => {
    if (!editing || !dirty) return;
    function warnBeforeLeave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warnBeforeLeave);
    return () => window.removeEventListener('beforeunload', warnBeforeLeave);
  }, [dirty, editing]);

  const filteredRecords = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('id-ID');
    return records.filter((record) => {
      const item = record.package;
      const matchesSearch = `${item.name} ${item.destination.name} ${item.slug}`
        .toLocaleLowerCase('id-ID')
        .includes(normalizedSearch);
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE'
          ? record.isActive
          : statusFilter === 'INACTIVE'
            ? !record.isActive
            : record.publicationStatus === statusFilter);
      return matchesSearch && matchesStatus;
    });
  }, [records, search, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const visibleRecords = filteredRecords.slice((page - 1) * pageSize, page * pageSize);

  function update<K extends keyof PackageForm>(key: K, value: PackageForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  function editRecord(record: ManagedPackage) {
    setForm(toForm(record));
    setEditing(true);
    setDirty(false);
    setNotice('Perubahan pada paket terbit akan kembali menjadi draft saat disimpan.');
  }

  function startNewRecord() {
    setForm({ ...initialForm, meetingPoints: [{ id: crypto.randomUUID(), name: '', price: '' }] });
    setEditing(true);
    setDirty(false);
    setNotice('Paket baru akan disimpan sebagai draft.');
  }

  function closeEditor() {
    if (dirty && !window.confirm('Buang perubahan paket yang belum disimpan?')) return;
    setEditing(false);
    setDirty(false);
  }

  function updateItineraryDay(index: number, key: 'title', value: string) {
    update(
      'itinerary',
      form.itinerary.map((day, dayIndex) => (dayIndex === index ? { ...day, [key]: value } : day)),
    );
  }

  function updateActivity(dayIndex: number, activityIndex: number, field: string, value: string) {
    update(
      'itinerary',
      form.itinerary.map((day, currentDayIndex) =>
        currentDayIndex !== dayIndex
          ? day
          : {
              ...day,
              activities: day.activities.map((activity, currentActivityIndex) =>
                currentActivityIndex === activityIndex ? { ...activity, [field]: value } : activity,
              ),
            },
      ),
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const duplicateSlug = records.some(
        (record) => record.package.slug === slugify(form.slug) && record.package.id !== form.id,
      );
      if (duplicateSlug) {
        setNotice('Slug paket sudah digunakan. Pilih slug yang berbeda.');
        return;
      }
      const record = toRecord(form, 'DRAFT');
      await repository.save(record);
      setForm({ ...initialForm });
      setEditing(false);
      setDirty(false);
      setNotice('Draft paket tersimpan di browser ini. Perubahan belum dikirim ke backend.');
      await loadRecords();
    } catch {
      setNotice('Paket belum tersimpan. Periksa penyimpanan browser atau mode data aktif.');
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(record: ManagedPackage, action: 'publish' | 'toggle' | 'delete') {
    if (
      action === 'delete' &&
      !window.confirm(`Hapus draft “${record.package.name}” dari browser ini?`)
    ) {
      return;
    }
    if (
      action === 'publish' &&
      !window.confirm(`Terbitkan “${record.package.name}” ke katalog publik lokal?`)
    ) {
      return;
    }

    try {
      if (action === 'delete') await repository.remove(record.package.id);
      else {
        await repository.save({
          ...record,
          isActive: action === 'toggle' ? !record.isActive : record.isActive,
          publicationStatus: action === 'publish' ? 'PUBLISHED' : record.publicationStatus,
        });
      }
      setNotice('Status paket diperbarui pada penyimpanan lokal.');
      await loadRecords();
    } catch {
      setNotice('Perubahan paket gagal disimpan.');
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-forest">Katalog perjalanan</p>
          <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Kelola paket</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
            Buat dan kelola detail paket. Status aktif dan status publikasi diatur terpisah.
          </p>
        </div>
        <Button type="button" onClick={startNewRecord}>
          <Plus size={16} aria-hidden="true" /> Tambah paket
        </Button>
      </header>

      <aside className="border-l-2 border-accent bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        Mode mock lokal. Paket tersimpan di browser ini; terbitkan hanya setelah isi, harga,
        destinasi, dan hak penggunaan media disetujui NUN. Tidak ada perubahan yang dikirim ke
        server.
      </aside>

      {editing && (
        <form onSubmit={submit} className="space-y-8 border border-slate-300 bg-white p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-editorial text-2xl text-ink">
                {form.id ? 'Edit paket' : 'Paket baru'}
              </h2>
              <p className="mt-1 text-xs text-ink-muted">Paket baru disimpan sebagai Draft.</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Tutup editor"
              onClick={closeEditor}
            >
              <X size={18} aria-hidden="true" />
            </Button>
          </div>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-4 font-semibold text-ink">Informasi paket</legend>
            <label className={labelClass}>
              Nama paket *
              <input
                required
                maxLength={100}
                className={inputClass}
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Slug *
              <input
                required
                maxLength={120}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                className={inputClass}
                value={form.slug}
                onChange={(event) => update('slug', slugify(event.target.value))}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Deskripsi *
              <textarea
                required
                maxLength={2000}
                rows={4}
                className={inputClass}
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Jenis perjalanan *
              <select
                className={inputClass}
                value={form.tripType}
                onChange={(event) =>
                  update('tripType', event.target.value as PackageForm['tripType'])
                }
              >
                <option value="OPEN">Open Trip</option>
                <option value="PRIVATE">Private Trip</option>
              </select>
            </label>
            <label className={labelClass}>
              Jenis pengalaman *
              <select
                className={inputClass}
                value={form.experience}
                onChange={(event) =>
                  update('experience', event.target.value as PackageForm['experience'])
                }
              >
                <option value="CAMPING">Camping</option>
                <option value="ONE_DAY_TRIP">One Day Trip</option>
              </select>
            </label>
            <label className={labelClass}>
              Tingkat kesulitan *
              <select
                className={inputClass}
                value={form.difficulty}
                onChange={(event) =>
                  update('difficulty', event.target.value as PackageForm['difficulty'])
                }
              >
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>
            <label className={labelClass}>
              Durasi *
              <input
                required
                maxLength={80}
                placeholder="Contoh: 2 hari 1 malam"
                className={inputClass}
                value={form.duration}
                onChange={(event) => update('duration', event.target.value)}
              />
            </label>
          </fieldset>

          <fieldset className="grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
            <legend className="mb-4 font-semibold text-ink">Destinasi dan visual</legend>
            <label className={`${labelClass} sm:col-span-2`}>
              Destinasi terbit *
              <select
                required
                className={inputClass}
                value={form.destinationSlug}
                onChange={(event) => {
                  const selected = destinationOptions.find(
                    (item) => item.slug === event.target.value,
                  );
                  update('destinationSlug', selected?.slug ?? '');
                  update('destinationName', selected?.name ?? '');
                  update('city', selected?.city ?? '');
                  update('province', selected?.province ?? '');
                  const matchingAsset = Object.entries(visualAssets).find(
                    ([, asset]) => asset.src === selected?.image.src,
                  )?.[0] as keyof typeof visualAssets | undefined;
                  if (matchingAsset) update('assetKey', matchingAsset);
                }}
              >
                <option value="">Pilih destinasi</option>
                {destinationOptions.map((destination) => (
                  <option key={destination.id} value={destination.slug}>
                    {destination.name} · {destination.city}, {destination.province}
                  </option>
                ))}
              </select>
              {destinationOptions.length === 0 ? (
                <a
                  href="/dashboard/destinations"
                  className="text-xs font-normal text-forest underline underline-offset-4"
                >
                  Tambahkan dan terbitkan destinasi terlebih dahulu
                </a>
              ) : (
                <span className="text-xs font-normal text-ink-muted">
                  Gambar dan lokasi diambil dari konten destinasi yang sama.
                </span>
              )}
            </label>
          </fieldset>

          <fieldset className="space-y-4 border-t border-slate-200 pt-6">
            <legend className="mb-4 font-semibold text-ink">Biaya tambahan Meeting Point</legend>
            {form.meetingPoints.map((point, index) => (
              <div key={point.id} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <label className={labelClass}>
                  Meeting point *
                  <input
                    required
                    className={inputClass}
                    value={point.name}
                    onChange={(event) =>
                      update(
                        'meetingPoints',
                        form.meetingPoints.map((item, i) =>
                          i === index ? { ...item, name: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <label className={labelClass}>
                  Biaya tambahan per peserta (Rp)
                  <input
                    required
                    min="0"
                    step="1000"
                    type="number"
                    className={inputClass}
                    value={point.price}
                    onChange={(event) =>
                      update(
                        'meetingPoints',
                        form.meetingPoints.map((item, i) =>
                          i === index ? { ...item, price: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Hapus meeting point"
                  disabled={form.meetingPoints.length === 1}
                  onClick={() =>
                    update(
                      'meetingPoints',
                      form.meetingPoints.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 size={16} aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                update('meetingPoints', [
                  ...form.meetingPoints,
                  { id: crypto.randomUUID(), name: '', price: '' },
                ])
              }
            >
              <Plus size={15} aria-hidden="true" /> Tambah meeting point
            </Button>
          </fieldset>

          <fieldset className="space-y-4 border-t border-slate-200 pt-6">
            <legend className="mb-4 font-semibold text-ink">Itinerary</legend>
            {form.itinerary.map((day, dayIndex) => (
              <div key={day.day} className="space-y-4 border-l-2 border-slate-200 pl-4">
                <div className="flex items-end gap-3">
                  <label className={`${labelClass} flex-1`}>
                    Hari {dayIndex + 1} *
                    <input
                      required
                      className={inputClass}
                      value={day.title}
                      onChange={(event) =>
                        updateItineraryDay(dayIndex, 'title', event.target.value)
                      }
                    />
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus hari ${dayIndex + 1}`}
                    disabled={form.itinerary.length === 1}
                    onClick={() =>
                      update(
                        'itinerary',
                        form.itinerary
                          .filter((_, index) => index !== dayIndex)
                          .map((item, index) => ({ ...item, day: index + 1 })),
                      )
                    }
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </Button>
                </div>
                {day.activities.map((activity, activityIndex) => (
                  <div key={`${day.day}-${activityIndex}`} className="grid gap-3 sm:grid-cols-3">
                    <label className={labelClass}>
                      Waktu
                      <input
                        required
                        className={inputClass}
                        placeholder="07.00"
                        value={activity.time}
                        onChange={(event) =>
                          updateActivity(dayIndex, activityIndex, 'time', event.target.value)
                        }
                      />
                    </label>
                    <label className={labelClass}>
                      Kegiatan
                      <input
                        required
                        className={inputClass}
                        value={activity.title}
                        onChange={(event) =>
                          updateActivity(dayIndex, activityIndex, 'title', event.target.value)
                        }
                      />
                    </label>
                    <label className={labelClass}>
                      Keterangan
                      <input
                        className={inputClass}
                        value={activity.description}
                        onChange={(event) =>
                          updateActivity(dayIndex, activityIndex, 'description', event.target.value)
                        }
                      />
                    </label>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    update(
                      'itinerary',
                      form.itinerary.map((item, index) =>
                        index === dayIndex
                          ? {
                              ...item,
                              activities: [
                                ...item.activities,
                                { time: '', title: '', description: '' },
                              ],
                            }
                          : item,
                      ),
                    )
                  }
                >
                  <Plus size={15} aria-hidden="true" /> Tambah kegiatan
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                update('itinerary', [
                  ...form.itinerary,
                  {
                    day: form.itinerary.length + 1,
                    title: '',
                    activities: [{ time: '', title: '', description: '' }],
                  },
                ])
              }
            >
              <Plus size={15} aria-hidden="true" /> Tambah hari
            </Button>
          </fieldset>

          <fieldset className="grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
            <legend className="mb-4 font-semibold text-ink">Fasilitas dan persiapan</legend>
            {(
              [
                ['inclusions', 'Termasuk'],
                ['exclusions', 'Tidak termasuk'],
                ['equipment', 'Perlengkapan'],
                ['addOns', 'Daftar Add-on opsional (boleh kosong)'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className={labelClass}>
                {label}
                <textarea
                  rows={4}
                  className={inputClass}
                  placeholder="Satu butir per baris"
                  value={form[key]}
                  onChange={(event) => update(key, event.target.value)}
                />
              </label>
            ))}
          </fieldset>

          <fieldset className="grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
            <legend className="mb-4 font-semibold text-ink">Penayangan katalog</legend>
            <label className={labelClass}>
              Urutan tampil
              <input
                min="0"
                type="number"
                className={inputClass}
                value={form.sortOrder}
                onChange={(event) => update('sortOrder', Number(event.target.value))}
              />
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isPopular}
                onChange={(event) => update('isPopular', event.target.checked)}
              />
              Tandai populer
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => update('isActive', event.target.checked)}
              />
              Aktif
            </label>
            <p className="flex items-center gap-2 text-sm text-ink-secondary">
              <span className="size-2 rounded-full bg-amber-500" />
              Status publikasi: Draft. Penerbitan dilakukan setelah simpan.
            </p>
          </fieldset>

          <section
            aria-labelledby="package-preview-title"
            className="border border-slate-300 bg-surface p-5 sm:p-6"
          >
            <p className="text-xs font-semibold text-forest">
              Pratinjau katalog · belum diterbitkan
            </p>
            <h3 id="package-preview-title" className="mt-2 font-editorial text-2xl text-ink">
              {form.name.trim() || 'Nama paket'}
            </h3>
            <p className="mt-2 text-sm leading-6 text-ink-secondary">
              {form.description.trim() || 'Deskripsi paket akan tampil di sini.'}
            </p>
            <p className="mt-3 text-xs text-ink-muted">
              {form.tripType === 'OPEN' ? 'Open Trip' : 'Private Trip'} ·{' '}
              {form.experience === 'ONE_DAY_TRIP' ? 'One Day Trip' : 'Camping'} ·{' '}
              {form.destinationName.trim() || 'Destinasi'} · {form.duration.trim() || 'Durasi'}
            </p>
          </section>

          <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center">
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan sebagai draft'}
            </Button>
            <Button type="button" variant="secondary" onClick={closeEditor}>
              Batal
            </Button>
            <p className="text-xs text-ink-muted">Semua kolom wajib yang bertanda * harus diisi.</p>
          </div>
        </form>
      )}

      <div className="grid gap-3 border-y border-slate-300 py-4 sm:grid-cols-[1fr_220px_auto] sm:items-end">
        <label className="grid gap-1.5 text-xs text-ink-muted">
          Cari paket
          <span className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              className={`${inputClass} pl-9`}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Nama, destinasi, atau slug"
            />
          </span>
        </label>
        <label className="grid gap-1.5 text-xs text-ink-muted">
          Status
          <select
            className={inputClass}
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Semua status</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="ACTIVE">Aktif</option>
            <option value="INACTIVE">Nonaktif</option>
          </select>
        </label>
        <p className="pb-3 text-xs text-ink-muted">{filteredRecords.length} paket</p>
      </div>

      {visibleRecords.length ? (
        <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full min-w-[850px] border-collapse text-left">
            <thead className="bg-surface text-xs text-ink-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Paket</th>
                <th className="px-4 py-3 font-medium">Jenis</th>
                <th className="px-4 py-3 font-medium">Status publikasi</th>
                <th className="px-4 py-3 font-medium">Status aktif</th>
                <th className="px-4 py-3 font-medium">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleRecords.map((record) => (
                <tr key={record.package.id}>
                  <th scope="row" className="px-4 py-4 text-sm font-medium text-ink">
                    {record.package.name}
                    <span className="mt-1 block text-xs font-normal text-ink-muted">
                      {record.package.destination.name} · {record.package.slug}
                    </span>
                  </th>
                  <td className="px-4 py-4 text-sm text-ink-secondary">
                    {record.package.tripType} ·{' '}
                    {record.package.experience === 'ONE_DAY_TRIP' ? 'One Day Trip' : 'Camping'}
                  </td>
                  <td className="px-4 py-4 text-xs font-medium">{record.publicationStatus}</td>
                  <td className="px-4 py-4 text-xs font-medium">
                    {record.isActive ? 'Aktif' : 'Nonaktif'}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => editRecord(record)}
                      >
                        <Pencil size={14} aria-hidden="true" /> Edit
                      </Button>
                      {record.publicationStatus === 'DRAFT' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void changeStatus(record, 'publish')}
                        >
                          <Check size={14} aria-hidden="true" /> Terbitkan
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void changeStatus(record, 'toggle')}
                      >
                        {record.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void changeStatus(record, 'delete')}
                      >
                        <Trash2 size={14} aria-hidden="true" /> Hapus
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="border-y border-slate-300 py-10 text-center">
          <h2 className="font-editorial text-2xl text-ink">
            {records.length ? 'Paket tidak ditemukan' : 'Belum ada paket'}
          </h2>
          <p className="mt-2 text-sm text-ink-secondary">
            {records.length
              ? 'Ubah pencarian atau filter.'
              : 'Tambahkan konten paket yang sudah disetujui sebelum menerbitkannya.'}
          </p>
          {!records.length && (
            <Button type="button" className="mt-5" onClick={startNewRecord}>
              <Plus size={15} aria-hidden="true" /> Tambah paket
            </Button>
          )}
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm">
          <Button
            type="button"
            variant="secondary"
            disabled={page === 1}
            onClick={() => setPage((current) => current - 1)}
          >
            Sebelumnya
          </Button>
          <span>
            Halaman {page} dari {pageCount}
          </span>
          <Button
            type="button"
            variant="secondary"
            disabled={page === pageCount}
            onClick={() => setPage((current) => current + 1)}
          >
            Berikutnya
          </Button>
        </div>
      )}
      <p role="status" aria-live="polite" className="text-sm text-ink-secondary">
        {notice}
      </p>
    </section>
  );
}
