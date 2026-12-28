'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DestinationRecord, ItineraryDay } from '@/features/destinations/destination-model';
import type { ManagedDestination } from '@/features/destinations/destination-cms-model';
import { getMockDestinationChangeEvent } from '@/features/destinations/mock-destination-repository';
import { getDataRepositories } from '@/lib/data-provider';
import { visualAssets } from '@/lib/visual-assets';

type DestinationForm = {
  id: string;
  name: string;
  slug: string;
  routeName: string;
  city: string;
  regency: string;
  province: string;
  elevationMeters: string;
  difficulty: DestinationRecord['difficulty'];
  durationFromJakarta: string;
  durationFromBasecamp: string;
  description: string;
  routeCharacter: string;
  assetKey: keyof typeof visualAssets;
  overviewParagraphs: string;
  routeStages: { name: string; description: string }[];
  faqs: { question: string; answer: string }[];
  itinerary: ItineraryDay[];
  included: string;
  excluded: string;
  equipment: string;
  addOns: string;
  isActive: boolean;
  publicationStatus: ManagedDestination['publicationStatus'];
  sortOrder: number;
  isPopular: boolean;
};

const blankForm: DestinationForm = {
  id: '',
  name: '',
  slug: '',
  routeName: '',
  city: '',
  regency: '',
  province: '',
  elevationMeters: '',
  difficulty: 'Beginner',
  durationFromJakarta: '',
  durationFromBasecamp: '',
  description: '',
  routeCharacter: '',
  assetKey: 'destinationLandscape',
  overviewParagraphs: '',
  routeStages: [{ name: '', description: '' }],
  faqs: [],
  itinerary: [{ day: 1, title: '', activities: [] }],
  included: '',
  excluded: '',
  equipment: '',
  addOns: '',
  isActive: true,
  publicationStatus: 'DRAFT',
  sortOrder: 0,
  isPopular: false,
};

const fieldClass =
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

function lines(value: string): string[] {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
}

function fromRecord(record: ManagedDestination): DestinationForm {
  const destination = record.destination;
  const key = Object.entries(visualAssets).find(
    ([, asset]) => asset.src === destination.image.src,
  )?.[0] as keyof typeof visualAssets | undefined;
  return {
    ...blankForm,
    id: destination.id,
    name: destination.name,
    slug: destination.slug,
    routeName: destination.routeName,
    city: destination.city,
    regency: destination.regency,
    province: destination.province,
    elevationMeters: String(destination.elevationMeters),
    difficulty: destination.difficulty,
    durationFromJakarta: destination.durationFromJakarta,
    durationFromBasecamp: destination.durationFromBasecamp,
    description: destination.description,
    routeCharacter: destination.routeCharacter,
    assetKey: key ?? 'destinationLandscape',
    overviewParagraphs: destination.overviewParagraphs?.join('\n') ?? '',
    routeStages: destination.routeStages?.length
      ? destination.routeStages
      : [{ name: '', description: '' }],
    faqs: destination.faqs ?? [],
    itinerary: destination.itinerary.length ? destination.itinerary : blankForm.itinerary,
    included: destination.included.join('\n'),
    excluded: destination.excluded.join('\n'),
    equipment: destination.equipment.join('\n'),
    addOns: destination.addOns.join('\n'),
    isActive: record.isActive,
    publicationStatus: record.publicationStatus,
    sortOrder: record.sortOrder,
    isPopular: record.isPopular,
  };
}

function toRecord(form: DestinationForm): ManagedDestination {
  const image = visualAssets[form.assetKey];
  return {
    isActive: form.isActive,
    publicationStatus: 'DRAFT',
    sortOrder: form.sortOrder,
    isPopular: form.isPopular,
    destination: {
      id: form.id || crypto.randomUUID(),
      slug: slugify(form.slug),
      name: form.name.trim(),
      routeName: form.routeName.trim(),
      city: form.city.trim(),
      regency: form.regency.trim(),
      province: form.province.trim(),
      elevationMeters: Number(form.elevationMeters),
      difficulty: form.difficulty,
      durationFromJakarta: form.durationFromJakarta.trim(),
      durationFromBasecamp: form.durationFromBasecamp.trim(),
      description: form.description.trim(),
      routeCharacter: form.routeCharacter.trim(),
      image,
      gallery: [image],
      overviewParagraphs: lines(form.overviewParagraphs),
      routeStages: form.routeStages.filter(
        (stage) => stage.name.trim() && stage.description.trim(),
      ),
      faqs: form.faqs.filter((faq) => faq.question.trim() && faq.answer.trim()),
      packages: [],
      meetingPoints: [],
      itinerary: form.itinerary.map((day, index) => ({ ...day, day: index + 1 })),
      included: lines(form.included),
      excluded: lines(form.excluded),
      equipment: lines(form.equipment),
      addOns: lines(form.addOns),
    },
  };
}

export function DestinationManagementView() {
  const repository = getDataRepositories().destinationManagement;
  const [records, setRecords] = useState<ManagedDestination[]>([]);
  const [form, setForm] = useState<DestinationForm>(blankForm);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState('Memuat destinasi dari penyimpanan lokal…');
  const [saving, setSaving] = useState(false);
  const pageSize = 8;

  async function loadRecords() {
    try {
      setRecords(await repository.getAllForManagement());
      setNotice('Data tersimpan di browser ini.');
    } catch {
      setNotice('CMS destinasi belum tersedia pada mode API.');
    }
  }

  useEffect(() => {
    void loadRecords();
    const refresh = () => void loadRecords();
    window.addEventListener(getMockDestinationChangeEvent(), refresh);
    return () => window.removeEventListener(getMockDestinationChangeEvent(), refresh);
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

  const filtered = useMemo(
    () =>
      records.filter((record) => {
        const destination = record.destination;
        const query =
          `${destination.name} ${destination.province} ${destination.slug}`.toLocaleLowerCase(
            'id-ID',
          );
        const matchesQuery = query.includes(search.trim().toLocaleLowerCase('id-ID'));
        const matchesStatus =
          statusFilter === 'ALL' ||
          (statusFilter === 'ACTIVE'
            ? record.isActive
            : statusFilter === 'INACTIVE'
              ? !record.isActive
              : record.publicationStatus === statusFilter);
        return matchesQuery && matchesStatus;
      }),
    [records, search, statusFilter],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  function update<K extends keyof DestinationForm>(key: K, value: DestinationForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  function closeEditor() {
    if (dirty && !window.confirm('Buang perubahan yang belum disimpan?')) return;
    setEditing(false);
    setDirty(false);
  }

  function createRecord() {
    setForm({ ...blankForm });
    setEditing(true);
    setDirty(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      if (
        records.some(
          (record) =>
            record.destination.slug === slugify(form.slug) && record.destination.id !== form.id,
        )
      ) {
        setNotice('Slug destinasi sudah digunakan.');
        return;
      }
      if (!form.routeStages.some((stage) => stage.name.trim() && stage.description.trim())) {
        setNotice('Tambahkan minimal satu bagian jalur dengan nama dan keterangan.');
        return;
      }
      await repository.save(toRecord(form));
      setEditing(false);
      setDirty(false);
      setForm({ ...blankForm });
      setNotice('Draft destinasi tersimpan di browser ini.');
      await loadRecords();
    } catch {
      setNotice('Destinasi belum tersimpan. Periksa mode data atau penyimpanan browser.');
    } finally {
      setSaving(false);
    }
  }

  async function action(record: ManagedDestination, operation: 'publish' | 'toggle' | 'delete') {
    const label = record.destination.name;
    if (operation === 'delete' && !window.confirm(`Hapus destinasi “${label}” dari browser ini?`))
      return;
    if (operation === 'publish' && !window.confirm(`Terbitkan “${label}” ke katalog publik lokal?`))
      return;
    try {
      if (operation === 'delete') await repository.remove(record.destination.id);
      else
        await repository.save({
          ...record,
          isActive: operation === 'toggle' ? !record.isActive : record.isActive,
          publicationStatus: operation === 'publish' ? 'PUBLISHED' : record.publicationStatus,
        });
      await loadRecords();
    } catch {
      setNotice('Perubahan destinasi gagal disimpan.');
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-forest">Katalog perjalanan</p>
          <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Kelola destinasi</h1>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">
            Kelola identitas lokasi, karakter jalur, persiapan, dan informasi destinasi.
          </p>
        </div>
        <Button type="button" onClick={createRecord}>
          <Plus size={16} aria-hidden="true" /> Tambah destinasi
        </Button>
      </header>
      <aside className="border-l-2 border-accent bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        Mode mock lokal. Konten tersimpan di browser ini. Verifikasi semua informasi jalur dan hak
        media sebelum diterbitkan.
      </aside>

      {editing && (
        <form onSubmit={submit} className="space-y-7 border border-slate-300 bg-white p-5 sm:p-7">
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-editorial text-2xl text-ink">
                {form.id ? 'Edit destinasi' : 'Destinasi baru'}
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Perubahan konten yang sudah diterbitkan kembali menjadi Draft.
              </p>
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
            <legend className="mb-4 font-semibold text-ink">Informasi dasar</legend>
            <label className={labelClass}>
              Nama destinasi *
              <input
                required
                maxLength={100}
                className={fieldClass}
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Slug *
              <input
                required
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                className={fieldClass}
                value={form.slug}
                onChange={(event) => update('slug', slugify(event.target.value))}
              />
            </label>
            <label className={labelClass}>
              Nama rute *
              <input
                required
                className={fieldClass}
                value={form.routeName}
                onChange={(event) => update('routeName', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Ketinggian (mdpl) *
              <input
                required
                min="0"
                type="number"
                className={fieldClass}
                value={form.elevationMeters}
                onChange={(event) => update('elevationMeters', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Kota *
              <input
                required
                className={fieldClass}
                value={form.city}
                onChange={(event) => update('city', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Kabupaten *
              <input
                required
                className={fieldClass}
                value={form.regency}
                onChange={(event) => update('regency', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Provinsi *
              <input
                required
                className={fieldClass}
                value={form.province}
                onChange={(event) => update('province', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Kesulitan *
              <select
                className={fieldClass}
                value={form.difficulty}
                onChange={(event) =>
                  update('difficulty', event.target.value as DestinationForm['difficulty'])
                }
              >
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>
            <label className={labelClass}>
              Durasi dari Jakarta *
              <input
                required
                className={fieldClass}
                value={form.durationFromJakarta}
                onChange={(event) => update('durationFromJakarta', event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Durasi dari basecamp *
              <input
                required
                className={fieldClass}
                value={form.durationFromBasecamp}
                onChange={(event) => update('durationFromBasecamp', event.target.value)}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Deskripsi utama *
              <textarea
                required
                maxLength={3000}
                rows={5}
                className={fieldClass}
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Karakter jalur *
              <textarea
                required
                maxLength={1500}
                rows={3}
                className={fieldClass}
                value={form.routeCharacter}
                onChange={(event) => update('routeCharacter', event.target.value)}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Gambar utama *
              <select
                className={fieldClass}
                value={form.assetKey}
                onChange={(event) =>
                  update('assetKey', event.target.value as keyof typeof visualAssets)
                }
              >
                {Object.entries(visualAssets).map(([key, asset]) => (
                  <option key={key} value={key}>
                    {asset.caption}
                  </option>
                ))}
              </select>
              <span className="text-xs font-normal text-ink-muted">
                Aset lokal terkurasi. Upload Media Library belum tersedia.
              </span>
            </label>
          </fieldset>

          <fieldset className="space-y-4 border-t border-slate-200 pt-6">
            <legend className="mb-4 font-semibold text-ink">Gambaran perjalanan dan jalur</legend>
            <label className={labelClass}>
              Gambaran destinasi
              <textarea
                rows={4}
                className={fieldClass}
                placeholder="Satu paragraf per baris"
                value={form.overviewParagraphs}
                onChange={(event) => update('overviewParagraphs', event.target.value)}
              />
            </label>
            {form.routeStages.map((stage, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto]">
                <label className={labelClass}>
                  Tahap jalur *
                  <input
                    required
                    className={fieldClass}
                    value={stage.name}
                    onChange={(event) =>
                      update(
                        'routeStages',
                        form.routeStages.map((item, i) =>
                          i === index ? { ...item, name: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <label className={labelClass}>
                  Keterangan *
                  <input
                    required
                    className={fieldClass}
                    value={stage.description}
                    onChange={(event) =>
                      update(
                        'routeStages',
                        form.routeStages.map((item, i) =>
                          i === index ? { ...item, description: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Hapus tahap jalur"
                  disabled={form.routeStages.length === 1}
                  onClick={() =>
                    update(
                      'routeStages',
                      form.routeStages.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 size={15} aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                update('routeStages', [...form.routeStages, { name: '', description: '' }])
              }
            >
              <Plus size={15} aria-hidden="true" /> Tambah tahap jalur
            </Button>
            {form.itinerary.map((day, index) => (
              <label key={day.day} className={labelClass}>
                Judul itinerary hari {index + 1}
                <input
                  className={fieldClass}
                  value={day.title}
                  onChange={(event) =>
                    update(
                      'itinerary',
                      form.itinerary.map((item, i) =>
                        i === index ? { ...item, title: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
            ))}
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                update('itinerary', [
                  ...form.itinerary,
                  { day: form.itinerary.length + 1, title: '', activities: [] },
                ])
              }
            >
              <Plus size={15} aria-hidden="true" /> Tambah hari itinerary
            </Button>
          </fieldset>

          <fieldset className="space-y-4 border-t border-slate-200 pt-6">
            <legend className="mb-4 font-semibold text-ink">FAQ destinasi</legend>
            {form.faqs.map((faq, index) => (
              <div
                key={index}
                className="grid gap-3 border-l-2 border-slate-200 pl-4 sm:grid-cols-[1fr_1fr_auto]"
              >
                <label className={labelClass}>
                  Pertanyaan
                  <input
                    className={fieldClass}
                    value={faq.question}
                    onChange={(event) =>
                      update(
                        'faqs',
                        form.faqs.map((item, i) =>
                          i === index ? { ...item, question: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <label className={labelClass}>
                  Jawaban
                  <textarea
                    rows={2}
                    className={fieldClass}
                    value={faq.answer}
                    onChange={(event) =>
                      update(
                        'faqs',
                        form.faqs.map((item, i) =>
                          i === index ? { ...item, answer: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Hapus FAQ"
                  onClick={() =>
                    update(
                      'faqs',
                      form.faqs.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 size={15} aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() => update('faqs', [...form.faqs, { question: '', answer: '' }])}
            >
              <Plus size={15} aria-hidden="true" /> Tambah FAQ
            </Button>
          </fieldset>

          <fieldset className="grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
            <legend className="mb-4 font-semibold text-ink">Persiapan dan penayangan</legend>
            {(
              [
                ['included', 'Termasuk'],
                ['excluded', 'Tidak termasuk'],
                ['equipment', 'Perlengkapan'],
                ['addOns', 'Add-on'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className={labelClass}>
                {label}
                <textarea
                  rows={3}
                  className={fieldClass}
                  placeholder="Satu butir per baris"
                  value={form[key]}
                  onChange={(event) => update(key, event.target.value)}
                />
              </label>
            ))}
            <label className={labelClass}>
              Urutan tampil
              <input
                min="0"
                type="number"
                className={fieldClass}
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
              Draft saat disimpan; publikasi perlu tindakan terpisah.
            </p>
          </fieldset>

          <section
            aria-labelledby="destination-preview-title"
            className="border border-slate-300 bg-surface p-5"
          >
            <p className="text-xs font-semibold text-forest">Pratinjau · belum diterbitkan</p>
            <h3 id="destination-preview-title" className="mt-2 font-editorial text-2xl text-ink">
              {form.name || 'Nama destinasi'}
            </h3>
            <p className="mt-2 text-sm text-ink-secondary">
              {form.city || 'Kota'}, {form.province || 'Provinsi'} · {form.elevationMeters || '—'}{' '}
              mdpl · {form.difficulty}
            </p>
            <p className="mt-2 text-sm leading-6 text-ink-secondary">
              {form.description || 'Deskripsi destinasi akan tampil di sini.'}
            </p>
          </section>
          <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan sebagai draft'}
            </Button>
            <Button type="button" variant="secondary" onClick={closeEditor}>
              Batal
            </Button>
          </div>
        </form>
      )}

      <div className="grid gap-3 border-y border-slate-300 py-4 sm:grid-cols-[1fr_220px_auto] sm:items-end">
        <label className="grid gap-1.5 text-xs text-ink-muted">
          Cari destinasi
          <span className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              className={`${fieldClass} pl-9`}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Nama, provinsi, atau slug"
            />
          </span>
        </label>
        <label className="grid gap-1.5 text-xs text-ink-muted">
          Status
          <select
            className={fieldClass}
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
        <p className="pb-3 text-xs text-ink-muted">{filtered.length} destinasi</p>
      </div>

      {visible.length ? (
        <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full min-w-[850px] border-collapse text-left">
            <thead className="bg-surface text-xs text-ink-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Destinasi</th>
                <th className="px-4 py-3 font-medium">Lokasi</th>
                <th className="px-4 py-3 font-medium">Publikasi</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visible.map((record) => (
                <tr key={record.destination.id}>
                  <th scope="row" className="px-4 py-4 text-sm font-medium">
                    {record.destination.name}
                    <span className="mt-1 block text-xs font-normal text-ink-muted">
                      {record.destination.slug}
                    </span>
                  </th>
                  <td className="px-4 py-4 text-sm text-ink-secondary">
                    {record.destination.city}, {record.destination.province}
                  </td>
                  <td className="px-4 py-4 text-xs font-medium">{record.publicationStatus}</td>
                  <td className="px-4 py-4 text-xs">{record.isActive ? 'Aktif' : 'Nonaktif'}</td>
                  <td className="px-4 py-4">
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setForm(fromRecord(record));
                          setEditing(true);
                          setDirty(false);
                        }}
                      >
                        <Pencil size={14} aria-hidden="true" /> Edit
                      </Button>
                      {record.publicationStatus === 'DRAFT' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void action(record, 'publish')}
                        >
                          <Check size={14} aria-hidden="true" /> Terbitkan
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void action(record, 'toggle')}
                      >
                        {record.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void action(record, 'delete')}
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
            {records.length ? 'Destinasi tidak ditemukan' : 'Belum ada destinasi'}
          </h2>
          <p className="mt-2 text-sm text-ink-secondary">
            {records.length
              ? 'Ubah kata pencarian atau filter.'
              : 'Tambahkan informasi destinasi yang telah diverifikasi sebelum diterbitkan.'}
          </p>
          {!records.length && (
            <Button type="button" className="mt-5" onClick={createRecord}>
              <Plus size={15} aria-hidden="true" /> Tambah destinasi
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
