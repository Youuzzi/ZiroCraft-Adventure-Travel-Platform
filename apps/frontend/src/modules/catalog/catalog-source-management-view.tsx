'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Plus, RefreshCw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';

type SourceKind = 'destinations' | 'experience-categories';
type SourceStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

type CatalogSource = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  region?: string | null;
  status: SourceStatus;
  createdAt: string;
  updatedAt: string;
  coverMediaAssetId?: string | null;
};

type ListResponse = {
  data: CatalogSource[];
  meta: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    requestId: string;
  };
};

type CatalogMedia = {
  mediaAssetId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  visibility: 'PRIVATE' | 'PUBLIC';
  scanStatus: string;
  publicDeliveryBlocked: boolean;
  deleted: boolean;
  updatedAt: string;
};
type CatalogMediaPage = { items: CatalogMedia[]; page: number; pageSize: number; total: number };
type CatalogUploadIntent = {
  mediaAssetId: string;
  uploadTarget: { method: 'PUT' | 'POST'; url: string; headers: Record<string, string> };
};

type FormState = {
  id?: string;
  slug: string;
  name: string;
  description: string;
  region: string;
  status: SourceStatus;
  expectedUpdatedAt?: string;
};

const emptyForm: FormState = {
  slug: '',
  name: '',
  description: '',
  region: '',
  status: 'ACTIVE',
};

const fieldClass =
  'min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus';
const labelClass = 'grid gap-1.5 text-sm font-medium text-ink';

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const messages: Record<string, string> = {
      CATALOG_SLUG_CONFLICT: 'Slug sudah digunakan. Gunakan slug lain.',
      REVISION_CONFLICT: 'Data berubah sejak dibuka. Muat ulang sebelum mengedit lagi.',
      CATALOG_SLUG_INVALID: 'Format slug tidak valid.',
      CATALOG_TEXT_INVALID: 'Nama atau deskripsi tidak boleh berisi markup.',
      IDEMPOTENCY_KEY_REQUIRED: 'Permintaan tidak memiliki kunci idempotensi yang valid.',
    };
    return messages[error.code] ?? `Permintaan gagal (${error.code}).`;
  }
  return 'Terjadi kendala saat menghubungi backend. Coba lagi.';
}

export function CatalogSourceManagementView() {
  const [kind, setKind] = useState<SourceKind>('destinations');
  const [records, setRecords] = useState<CatalogSource[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | SourceStatus>('ALL');
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [requestError, setRequestError] = useState('');
  const [pendingCreate, setPendingCreate] = useState<{ fingerprint: string; key: string } | null>(
    null,
  );
  const [coverTarget, setCoverTarget] = useState<CatalogSource | null>(null);
  const [coverMedia, setCoverMedia] = useState<CatalogMedia[]>([]);
  const [selectedCoverId, setSelectedCoverId] = useState('');
  const [coverLoading, setCoverLoading] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [approvalReason, setApprovalReason] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const resourceLabel = kind === 'destinations' ? 'destinasi' : 'kategori pengalaman';

  const load = useCallback(async () => {
    setLoading(true);
    setRequestError('');
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (status !== 'ALL') params.set('status', status);
      const result = await apiRequest<ListResponse>(`/admin/catalog/${kind}?${params.toString()}`);
      setRecords(result.data);
      setPageCount(Math.max(1, result.meta.totalPages));
      setTotal(result.meta.totalItems);
    } catch (error) {
      setRecords([]);
      setRequestError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [kind, page, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
    setEditing(false);
    setForm(emptyForm);
    setNotice('');
  }, [kind, search, status]);

  function beginCreate() {
    setForm(emptyForm);
    setEditing(true);
    setNotice('');
  }

  function beginEdit(record: CatalogSource) {
    setForm({
      id: record.id,
      slug: record.slug,
      name: record.name,
      description: record.description ?? '',
      region: record.region ?? '',
      status: record.status,
      expectedUpdatedAt: record.updatedAt,
    });
    setEditing(true);
    setNotice('');
  }

  function closeEditor() {
    setEditing(false);
    setForm(emptyForm);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      const body = {
        slug: form.slug.trim().toLowerCase(),
        name: form.name.trim(),
        description: form.description.trim() || null,
        ...(kind === 'destinations' ? { region: form.region.trim() || null } : {}),
        ...(form.id ? { status: form.status, expectedUpdatedAt: form.expectedUpdatedAt } : {}),
      };
      if (form.id) {
        await apiRequest(`/admin/catalog/${kind}/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        setNotice(`${kind === 'destinations' ? 'Destinasi' : 'Kategori'} berhasil diperbarui.`);
      } else {
        const fingerprint = JSON.stringify({ kind, body });
        const key =
          pendingCreate?.fingerprint === fingerprint ? pendingCreate.key : crypto.randomUUID();
        setPendingCreate({ fingerprint, key });
        await apiRequest(`/admin/catalog/${kind}`, {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          body: JSON.stringify(body),
        });
        setPendingCreate(null);
        setNotice(`${kind === 'destinations' ? 'Destinasi' : 'Kategori'} berhasil ditambahkan.`);
      }
      closeEditor();
      await load();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function openCoverManager(record: CatalogSource) {
    setCoverTarget(record);
    setSelectedCoverId(record.coverMediaAssetId ?? '');
    setCoverLoading(true);
    try {
      const result = await apiRequest<CatalogMediaPage>(
        '/admin/catalog/media?page=1&pageSize=100&scanStatus=CLEAN',
      );
      setCoverMedia(result.items.filter((item) => !item.deleted && item.scanStatus === 'CLEAN'));
    } catch (error) {
      setNotice(errorMessage(error));
      setCoverMedia([]);
    } finally {
      setCoverLoading(false);
    }
  }

  async function uploadCoverMedia() {
    if (!coverFile) return;
    if (
      !['image/jpeg', 'image/png'].includes(coverFile.type) ||
      coverFile.size < 1 ||
      coverFile.size > 10 * 1024 * 1024
    ) {
      setNotice('Pilih gambar JPEG/PNG maksimal 10 MiB.');
      return;
    }
    setMediaUploading(true);
    setNotice('Mengunggah media katalog…');
    try {
      const digest = await crypto.subtle.digest('SHA-256', await coverFile.arrayBuffer());
      const checksumSha256 = Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
      const intent = (
        await apiRequest<{ data: CatalogUploadIntent }>('/admin/catalog/media/upload-intents', {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            originalFilename: coverFile.name,
            mimeType: coverFile.type,
            sizeBytes: coverFile.size,
            checksumSha256,
          }),
        })
      ).data;
      const response = await fetch(intent.uploadTarget.url, {
        method: intent.uploadTarget.method,
        headers: intent.uploadTarget.headers,
        body: coverFile,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      });
      if (!response.ok)
        throw new Error('Penyimpanan menolak unggahan (HTTP ' + response.status + ').');
      await apiRequest(
        '/admin/catalog/media/' + encodeURIComponent(intent.mediaAssetId) + '/complete',
        { method: 'POST' },
      );
      setCoverFile(null);
      setNotice(
        'Unggahan selesai. Tunggu hasil pemindaian CLEAN, lalu setujui media sebagai publik.',
      );
      const page = await apiRequest<CatalogMediaPage>(
        '/admin/catalog/media?page=1&pageSize=100&scanStatus=CLEAN',
      );
      setCoverMedia(page.items.filter((item) => !item.deleted && item.scanStatus === 'CLEAN'));
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setMediaUploading(false);
    }
  }

  async function approveCoverMedia(asset: CatalogMedia) {
    if (approvalReason.trim().length < 10 || !mfaCode.trim()) {
      setNotice('Isi alasan minimal 10 karakter dan kode MFA.');
      return;
    }
    setMediaUploading(true);
    setNotice('');
    try {
      await verifyStepUp(mfaCode.trim());
      await apiRequest(
        '/admin/catalog/media/' + encodeURIComponent(asset.mediaAssetId) + '/make-public',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            reason: approvalReason.trim(),
            expectedUpdatedAt: asset.updatedAt,
          }),
        },
      );
      setApprovalReason('');
      setMfaCode('');
      const page = await apiRequest<CatalogMediaPage>(
        '/admin/catalog/media?page=1&pageSize=100&scanStatus=CLEAN',
      );
      setCoverMedia(page.items.filter((item) => !item.deleted && item.scanStatus === 'CLEAN'));
      setNotice('Media disetujui sebagai publik. Pilih media tersebut untuk cover Destination.');
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setMediaUploading(false);
    }
  }

  async function saveCover() {
    if (!coverTarget || !selectedCoverId) return;
    setSaving(true);
    setNotice('');
    try {
      await apiRequest(
        '/admin/catalog/destinations/' + encodeURIComponent(coverTarget.id) + '/cover',
        {
          method: 'PUT',
          body: JSON.stringify({
            expectedUpdatedAt: coverTarget.updatedAt,
            mediaAssetId: selectedCoverId,
            altText: coverTarget.name,
          }),
        },
      );
      setNotice('Foto cover destinasi berhasil diperbarui.');
      setCoverTarget(null);
      await load();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function removeCover() {
    if (!coverTarget || !coverTarget.coverMediaAssetId) return;
    setSaving(true);
    setNotice('');
    try {
      await apiRequest(
        '/admin/catalog/destinations/' +
          encodeURIComponent(coverTarget.id) +
          '/cover?expectedUpdatedAt=' +
          encodeURIComponent(coverTarget.updatedAt),
        { method: 'DELETE' },
      );
      setNotice('Foto cover destinasi dilepas. Media tetap tersimpan di Library.');
      setCoverTarget(null);
      await load();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(record: CatalogSource, nextStatus: SourceStatus) {
    if (nextStatus === 'ARCHIVED' && !window.confirm(`Arsipkan “${record.name}”?`)) return;
    setNotice('');
    try {
      await apiRequest(`/admin/catalog/${kind}/${record.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus, expectedUpdatedAt: record.updatedAt }),
      });
      setNotice('Status berhasil diperbarui.');
      await load();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-forest">Katalog perjalanan</p>
          <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Sumber katalog</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
            Kelola destinasi dan kategori pengalaman yang digunakan produk perjalanan.
          </p>
        </div>
        <Button type="button" onClick={beginCreate}>
          <Plus size={16} aria-hidden="true" />
          Tambah {kind === 'destinations' ? 'destinasi' : 'kategori'}
        </Button>
      </header>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setKind('destinations')}
          aria-pressed={kind === 'destinations'}
          className={`border-b-2 px-3 py-3 text-sm font-medium ${kind === 'destinations' ? 'border-forest text-forest' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Destinasi
        </button>
        <button
          type="button"
          onClick={() => setKind('experience-categories')}
          aria-pressed={kind === 'experience-categories'}
          className={`border-b-2 px-3 py-3 text-sm font-medium ${kind === 'experience-categories' ? 'border-forest text-forest' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Kategori pengalaman
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Cari {resourceLabel}</span>
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            className={`${fieldClass} pl-9`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Cari nama atau slug ${resourceLabel}…`}
          />
        </label>
        <label className="sr-only" htmlFor="catalog-source-status">
          Filter status
        </label>
        <select
          id="catalog-source-status"
          className={fieldClass + ' sm:w-48'}
          value={status}
          onChange={(event) => setStatus(event.target.value as 'ALL' | SourceStatus)}
        >
          <option value="ALL">Semua status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Nonaktif</option>
          <option value="ARCHIVED">Diarsipkan</option>
        </select>
        <Button type="button" variant="secondary" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" />
          Muat ulang
        </Button>
      </div>

      {notice ? (
        <p role="status" className="text-sm text-slate-700">
          {notice}
        </p>
      ) : null}
      {requestError ? (
        <p role="alert" className="text-sm text-red-700">
          {requestError}
        </p>
      ) : null}

      {editing ? (
        <form
          onSubmit={submit}
          className="grid gap-4 border border-slate-200 bg-white p-5 sm:grid-cols-2"
        >
          <div className="flex items-center justify-between sm:col-span-2">
            <h2 className="font-semibold text-ink">
              {form.id ? 'Ubah' : 'Tambah'} {resourceLabel}
            </h2>
            <button
              type="button"
              onClick={closeEditor}
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
              aria-label="Tutup formulir"
            >
              <X size={18} />
            </button>
          </div>
          <label className={labelClass}>
            Nama
            <input
              className={fieldClass}
              required
              maxLength={kind === 'destinations' ? 180 : 120}
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Slug
            <input
              className={fieldClass}
              required
              maxLength={kind === 'destinations' ? 180 : 120}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={form.slug}
              onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
            />
          </label>
          {kind === 'destinations' ? (
            <>
              <label className={labelClass}>
                Wilayah
                <input
                  className={fieldClass}
                  maxLength={160}
                  value={form.region}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, region: event.target.value }))
                  }
                />
              </label>
            </>
          ) : null}
          <label className={labelClass + ' sm:col-span-2'}>
            Deskripsi
            <textarea
              className={fieldClass + ' min-h-24'}
              maxLength={5000}
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
            />
          </label>
          {form.id ? (
            <label className={labelClass}>
              Status
              <select
                className={fieldClass}
                value={form.status}
                onChange={(event) =>
                  setForm((current) => ({ ...current, status: event.target.value as SourceStatus }))
                }
              >
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
                <option value="ARCHIVED">Diarsipkan</option>
              </select>
            </label>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={closeEditor}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </Button>
          </div>
        </form>
      ) : null}

      <div className="overflow-hidden border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span>
            {total} {resourceLabel}
          </span>
          <span>{loading ? 'Memuat…' : `Halaman ${page} dari ${pageCount}`}</span>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Memuat data katalog…</p>
        ) : records.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            Belum ada {resourceLabel} yang cocok dengan filter ini.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {records.map((record) => (
              <li
                key={record.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">{record.name}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    /{record.slug}
                    {record.region ? ` · ${record.region}` : ''}
                  </p>
                  {record.description ? (
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600">{record.description}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-slate-500">Status: {record.status}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {kind === 'destinations' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void openCoverManager(record)}
                    >
                      {record.coverMediaAssetId ? 'Ganti cover' : 'Atur cover'}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => beginEdit(record)}
                  >
                    Ubah
                  </Button>
                  {record.status !== 'ACTIVE' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void changeStatus(record, 'ACTIVE')}
                    >
                      Aktifkan
                    </Button>
                  ) : null}
                  {record.status === 'ACTIVE' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void changeStatus(record, 'INACTIVE')}
                    >
                      Nonaktifkan
                    </Button>
                  ) : null}
                  {record.status !== 'ARCHIVED' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void changeStatus(record, 'ARCHIVED')}
                    >
                      Arsipkan
                    </Button>
                  ) : null}
                </div>
                {kind === 'destinations' && coverTarget?.id === record.id ? (
                  <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:col-span-2">
                    <p className="text-sm font-semibold text-ink">
                      Cover Destination: {record.name}
                    </p>
                    {coverLoading ? (
                      <p className="text-sm text-slate-500">Memuat media katalog…</p>
                    ) : (
                      <div className="grid gap-3">
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="file"
                            accept="image/jpeg,image/png"
                            className={fieldClass}
                            onChange={(event: ChangeEvent<HTMLInputElement>) =>
                              setCoverFile(event.target.files?.[0] ?? null)
                            }
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={!coverFile || mediaUploading}
                            onClick={() => void uploadCoverMedia()}
                          >
                            {mediaUploading ? 'Mengunggah…' : 'Unggah foto'}
                          </Button>
                        </div>
                        <p className="text-xs text-slate-500">
                          JPEG/PNG maksimal 10 MiB. Media baru harus CLEAN dan disetujui publik
                          dengan MFA sebelum dipasang.
                        </p>
                        {coverMedia.length === 0 ? (
                          <p className="text-sm text-slate-600">Belum ada media katalog CLEAN.</p>
                        ) : (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <select
                              className={fieldClass}
                              value={selectedCoverId}
                              onChange={(event) => setSelectedCoverId(event.target.value)}
                            >
                              <option value="">Pilih media cover…</option>
                              {coverMedia.map((item) => (
                                <option key={item.mediaAssetId} value={item.mediaAssetId}>
                                  {item.originalFilename} · {item.visibility}
                                  {item.publicDeliveryBlocked ? ' · diblokir' : ''}
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              size="sm"
                              disabled={
                                !selectedCoverId ||
                                saving ||
                                coverMedia.find((m) => m.mediaAssetId === selectedCoverId)
                                  ?.publicDeliveryBlocked
                              }
                              onClick={() => void saveCover()}
                            >
                              Simpan cover
                            </Button>
                          </div>
                        )}
                        {selectedCoverId &&
                        coverMedia.find((m) => m.mediaAssetId === selectedCoverId)?.visibility !==
                          'PUBLIC' &&
                        record.coverMediaAssetId === selectedCoverId ? (
                          <div className="grid gap-2 border border-amber-200 bg-amber-50 p-3">
                            <p className="text-sm font-medium text-amber-950">
                              Media masih privat. Setujui public delivery terlebih dahulu.
                            </p>
                            <label className={labelClass}>
                              Alasan publikasi
                              <input
                                className={fieldClass}
                                value={approvalReason}
                                onChange={(e) => setApprovalReason(e.target.value)}
                                minLength={10}
                              />
                            </label>
                            <label className={labelClass}>
                              Kode authenticator
                              <input
                                className={fieldClass}
                                value={mfaCode}
                                onChange={(e) => setMfaCode(e.target.value)}
                                autoComplete="one-time-code"
                              />
                            </label>
                            <Button
                              type="button"
                              size="sm"
                              disabled={mediaUploading}
                              onClick={() => {
                                const asset = coverMedia.find(
                                  (m) => m.mediaAssetId === selectedCoverId,
                                );
                                if (asset) void approveCoverMedia(asset);
                              }}
                            >
                              Setujui sebagai publik
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    )}
                    {record.coverMediaAssetId ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={saving}
                        onClick={() => void removeCover()}
                      >
                        Lepas cover
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setCoverTarget(null)}
                    >
                      Tutup
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Sebelumnya
          </Button>
          <span className="text-xs text-slate-500">
            Halaman {page} / {pageCount}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={page >= pageCount || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </section>
  );
}
