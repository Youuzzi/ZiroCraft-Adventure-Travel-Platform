'use client';

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';

type UsageRole = 'COVER' | 'GALLERY';

type ProductMediaAssociation = {
  mediaAssetId: string;
  usageRole: UsageRole;
  sortOrder: number;
  altText: string | null;
  caption: string | null;
  originalFilename: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  scanStatus: string;
  publicDeliveryBlocked: boolean;
  deleted: boolean;
};

type CatalogMediaItem = {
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

type CatalogMediaPage = {
  items: CatalogMediaItem[];
  page: number;
  pageSize: number;
  total: number;
};
type CatalogUploadIntent = {
  mediaAssetId: string;
  uploadTarget: { method: 'PUT' | 'POST'; url: string; headers: Record<string, string> };
};

type ProductMediaResponse = {
  data: { productId: string; mediaAssociations: ProductMediaAssociation[] };
};

type Props = {
  productId: string;
  expectedRevisionId: string;
  canReadMedia: boolean;
  canUploadMedia: boolean;
  canManageMedia: boolean;
  onDraftChanged: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: () => Promise<void>;
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Media produk belum dapat diproses.';
}

function fileSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
    : `${Math.max(1, Math.round(bytes / 1024))} KiB`;
}

export function CatalogProductMediaManager({
  productId,
  expectedRevisionId,
  canReadMedia,
  canUploadMedia,
  canManageMedia,
  onDraftChanged,
  onDirtyChange,
  onSaved,
}: Props) {
  const [associations, setAssociations] = useState<ProductMediaAssociation[]>([]);
  const [library, setLibrary] = useState<CatalogMediaItem[]>([]);
  const [selectedMediaId, setSelectedMediaId] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [approvalTarget, setApprovalTarget] = useState<string | null>(null);
  const [approvalReason, setApprovalReason] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const load = useCallback(async () => {
    if (!canReadMedia) return;
    setLoading(true);
    setError('');
    try {
      const [associationResult, mediaResult] = await Promise.all([
        apiRequest<ProductMediaResponse>(
          `/admin/catalog/travel-products/${encodeURIComponent(productId)}/media`,
        ),
        apiRequest<CatalogMediaPage>('/admin/catalog/media?page=1&pageSize=100'),
      ]);
      setAssociations(associationResult.data.mediaAssociations);
      setLibrary(mediaResult.items);
      setDirty(false);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [productId, canReadMedia]);

  useEffect(() => {
    void load();
  }, [load, expectedRevisionId]);

  const availableMedia = useMemo(
    () => library.filter((item) => !item.deleted && item.scanStatus === 'CLEAN'),
    [library],
  );
  const selectedMedia =
    availableMedia.find((item) => item.mediaAssetId === selectedMediaId) ?? null;
  const hasCover = associations.some((item) => item.usageRole === 'COVER');

  function markAssociationsChanged(next: ProductMediaAssociation[]) {
    setAssociations(next);
    setDirty(true);
    onDirtyChange(true);
    onDraftChanged();
    setNotice('');
  }

  function addAssociation(role: UsageRole) {
    if (
      !selectedMedia ||
      associations.some((item) => item.mediaAssetId === selectedMedia.mediaAssetId)
    )
      return;
    if (role === 'COVER' && hasCover) return;
    const sortOrder =
      role === 'COVER'
        ? 0
        : Math.max(
            -1,
            ...associations
              .filter((item) => item.usageRole === 'GALLERY')
              .map((item) => item.sortOrder),
          ) + 1;
    markAssociationsChanged([
      ...associations,
      {
        mediaAssetId: selectedMedia.mediaAssetId,
        usageRole: role,
        sortOrder,
        altText: '',
        caption: null,
        originalFilename: selectedMedia.originalFilename,
        visibility: selectedMedia.visibility,
        scanStatus: selectedMedia.scanStatus,
        publicDeliveryBlocked: selectedMedia.publicDeliveryBlocked,
        deleted: selectedMedia.deleted,
      },
    ]);
    setSelectedMediaId('');
  }

  function updateAssociation(
    mediaAssetId: string,
    patch: Partial<Pick<ProductMediaAssociation, 'sortOrder' | 'altText' | 'caption'>>,
  ) {
    markAssociationsChanged(
      associations.map((item) =>
        item.mediaAssetId === mediaAssetId ? { ...item, ...patch } : item,
      ),
    );
  }

  function removeAssociation(mediaAssetId: string) {
    markAssociationsChanged(associations.filter((item) => item.mediaAssetId !== mediaAssetId));
    if (approvalTarget === mediaAssetId) setApprovalTarget(null);
  }

  async function saveAssociations() {
    if (!canManageMedia || !dirty || !expectedRevisionId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/admin/catalog/travel-products/${encodeURIComponent(productId)}/media`, {
        method: 'PUT',
        body: JSON.stringify({
          expectedRevisionId,
          mediaAssociations: associations.map((item) => ({
            mediaAssetId: item.mediaAssetId,
            usageRole: item.usageRole,
            sortOrder: item.sortOrder,
            altText: item.altText?.trim() || null,
            caption: item.caption?.trim() || null,
          })),
        }),
      });
      setDirty(false);
      onDirtyChange(false);
      setNotice(
        'Asosiasi media tersimpan sebagai revisi draft baru. Preview dan Review perlu diulang.',
      );
      await onSaved();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  async function uploadCatalogMedia() {
    if (!canUploadMedia || !uploadFile || dirty) return;
    if (
      !['image/jpeg', 'image/png'].includes(uploadFile.type) ||
      uploadFile.size < 1 ||
      uploadFile.size > 10 * 1024 * 1024
    ) {
      setError('Pilih gambar JPEG atau PNG maksimal 10 MiB.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('Mengunggah media katalog…');
    try {
      const digest = await crypto.subtle.digest('SHA-256', await uploadFile.arrayBuffer());
      const checksumSha256 = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      const intent = (
        await apiRequest<{ data: CatalogUploadIntent }>('/admin/catalog/media/upload-intents', {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            originalFilename: uploadFile.name,
            mimeType: uploadFile.type,
            sizeBytes: uploadFile.size,
            checksumSha256,
          }),
        })
      ).data;
      const response = await fetch(intent.uploadTarget.url, {
        method: intent.uploadTarget.method,
        headers: intent.uploadTarget.headers,
        body: uploadFile,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      });
      if (!response.ok) throw new Error(`Penyimpanan menolak unggahan (HTTP ${response.status}).`);
      await apiRequest(`/admin/catalog/media/${encodeURIComponent(intent.mediaAssetId)}/complete`, {
        method: 'POST',
      });
      setUploadFile(null);
      setNotice(
        'Unggahan selesai. Tunggu status pemindaian CLEAN sebelum memasangkan media ke produk.',
      );
      await load();
    } catch (uploadError) {
      setError(errorMessage(uploadError));
    } finally {
      setBusy(false);
    }
  }

  async function approvePublicDelivery(asset: ProductMediaAssociation) {
    const media = library.find((item) => item.mediaAssetId === asset.mediaAssetId);
    if (
      !canManageMedia ||
      !media ||
      dirty ||
      approvalReason.trim().length < 10 ||
      !mfaCode.trim()
    ) {
      setError(
        'Simpan asosiasi terlebih dahulu, lalu isi alasan minimal 10 karakter dan kode MFA.',
      );
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await verifyStepUp(mfaCode.trim());
      await apiRequest(
        `/admin/catalog/media/${encodeURIComponent(asset.mediaAssetId)}/make-public`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            reason: approvalReason.trim(),
            expectedUpdatedAt: media.updatedAt,
          }),
        },
      );
      setApprovalTarget(null);
      setApprovalReason('');
      setMfaCode('');
      setNotice('Media berhasil disetujui untuk ditampilkan pada halaman publik.');
      await load();
    } catch (approvalError) {
      setError(errorMessage(approvalError));
    } finally {
      setBusy(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setUploadFile(event.target.files?.[0] ?? null);
  }

  if (!canReadMedia) {
    return (
      <section className="rounded-xl border border-slate-200 bg-surface p-5">
        <h3 className="text-sm font-semibold text-ink">Media produk</h3>
        <p className="mt-2 text-sm text-ink-secondary">
          Akses baca Media Produk belum diberikan ke akun ini.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">Media produk</h3>
          <p className="mt-1 text-xs leading-5 text-ink-secondary">
            Pilih satu gambar COVER dan beberapa GALLERY. Gambar harus berstatus CLEAN sebelum dapat
            dipasangkan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading || busy || dirty}
          className="min-h-9 rounded-md border border-slate-300 px-3 text-xs font-semibold text-ink hover:border-forest disabled:opacity-50"
        >
          Muat ulang media
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-md bg-surface-muted px-3 py-2 text-sm text-ink-secondary"
        >
          {notice}
        </p>
      )}

      {canUploadMedia && (
        <div className="grid gap-3 rounded-lg border border-dashed border-slate-300 p-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid gap-1.5 text-xs font-medium text-ink-muted">
            Unggah gambar katalog (JPEG/PNG, maks. 10 MiB)
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={handleFileChange}
              disabled={busy || dirty}
              className="block w-full text-sm text-ink file:mr-3 file:rounded-md file:border-0 file:bg-surface-muted file:px-3 file:py-2 file:text-xs file:font-semibold file:text-ink"
            />
          </label>
          {uploadFile ? (
            <p className="text-xs text-ink-muted sm:col-span-2">
              {uploadFile.name} · {fileSize(uploadFile.size)}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void uploadCatalogMedia()}
            disabled={!uploadFile || busy || dirty}
            className="min-h-10 rounded-md bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            Unggah media
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <label className="grid gap-1.5 text-xs font-medium text-ink-muted">
          Pilih media yang sudah CLEAN
          <select
            value={selectedMediaId}
            onChange={(event) => setSelectedMediaId(event.target.value)}
            disabled={!canManageMedia || loading || busy}
            className="min-h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-ink disabled:opacity-50"
          >
            <option value="">Pilih gambar…</option>
            {availableMedia
              .filter(
                (item) =>
                  !associations.some(
                    (association) => association.mediaAssetId === item.mediaAssetId,
                  ),
              )
              .map((item) => (
                <option key={item.mediaAssetId} value={item.mediaAssetId}>
                  {item.originalFilename} · {item.visibility}
                </option>
              ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => addAssociation('COVER')}
          disabled={!canManageMedia || !selectedMedia || hasCover || busy}
          className="min-h-10 rounded-md border border-slate-300 px-3 text-sm font-semibold text-ink disabled:opacity-50"
        >
          Jadikan COVER
        </button>
        <button
          type="button"
          onClick={() => addAssociation('GALLERY')}
          disabled={!canManageMedia || !selectedMedia || busy}
          className="min-h-10 rounded-md border border-slate-300 px-3 text-sm font-semibold text-ink disabled:opacity-50"
        >
          Tambah GALLERY
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Memuat asosiasi dan pustaka media…</p>
      ) : associations.length === 0 ? (
        <p className="rounded-lg bg-surface-muted p-4 text-sm text-ink-secondary">
          Belum ada media yang dipasangkan ke produk ini.
        </p>
      ) : (
        <div className="space-y-3">
          {associations.map((item) => (
            <article
              key={item.mediaAssetId}
              className="grid gap-3 rounded-lg border border-slate-200 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{item.originalFilename}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {item.usageRole} · Scan {item.scanStatus} · {item.visibility}
                    {item.deleted ? ' · Dihapus' : ''}
                  </p>
                </div>
                {canManageMedia && (
                  <button
                    type="button"
                    onClick={() => removeAssociation(item.mediaAssetId)}
                    disabled={busy}
                    className="text-xs font-semibold text-rose-700 underline underline-offset-4 disabled:opacity-50"
                  >
                    Lepas media
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[120px_1fr_1fr]">
                <label className="grid gap-1 text-xs font-medium text-ink-muted">
                  Urutan
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={item.sortOrder}
                    onChange={(event) =>
                      updateAssociation(item.mediaAssetId, {
                        sortOrder: Number(event.target.value),
                      })
                    }
                    disabled={!canManageMedia || busy}
                    className="min-h-10 rounded-md border border-slate-300 px-3 text-sm text-ink disabled:opacity-50"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-ink-muted">
                  Teks alternatif
                  <input
                    value={item.altText ?? ''}
                    maxLength={240}
                    onChange={(event) =>
                      updateAssociation(item.mediaAssetId, { altText: event.target.value })
                    }
                    disabled={!canManageMedia || busy}
                    className="min-h-10 rounded-md border border-slate-300 px-3 text-sm text-ink disabled:opacity-50"
                    placeholder="Deskripsi singkat gambar"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-ink-muted">
                  Keterangan
                  <input
                    value={item.caption ?? ''}
                    maxLength={500}
                    onChange={(event) =>
                      updateAssociation(item.mediaAssetId, { caption: event.target.value })
                    }
                    disabled={!canManageMedia || busy}
                    className="min-h-10 rounded-md border border-slate-300 px-3 text-sm text-ink disabled:opacity-50"
                    placeholder="Opsional"
                  />
                </label>
              </div>
              {canManageMedia &&
                item.visibility !== 'PUBLIC' &&
                item.scanStatus === 'CLEAN' &&
                !item.deleted && (
                  <div className="grid gap-3 rounded-lg bg-surface-muted p-3">
                    {approvalTarget === item.mediaAssetId ? (
                      <>
                        <label className="grid gap-1 text-xs font-medium text-ink-muted">
                          Alasan persetujuan (minimal 10 karakter)
                          <textarea
                            value={approvalReason}
                            onChange={(event) => setApprovalReason(event.target.value)}
                            rows={2}
                            maxLength={240}
                            className="rounded-md border border-slate-300 bg-white p-2 text-sm text-ink"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-medium text-ink-muted">
                          Kode authenticator atau pemulihan
                          <input
                            value={mfaCode}
                            onChange={(event) =>
                              setMfaCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 8))
                            }
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={8}
                            className="min-h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-ink"
                          />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void approvePublicDelivery(item)}
                            disabled={
                              busy || dirty || approvalReason.trim().length < 10 || !mfaCode.trim()
                            }
                            className="min-h-9 rounded-md bg-forest px-3 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Setujui publik
                          </button>
                          <button
                            type="button"
                            onClick={() => setApprovalTarget(null)}
                            disabled={busy}
                            className="min-h-9 rounded-md border border-slate-300 px-3 text-xs font-semibold text-ink"
                          >
                            Batal
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setApprovalTarget(item.mediaAssetId)}
                        disabled={busy || dirty}
                        className="min-h-9 justify-self-start rounded-md border border-slate-300 px-3 text-xs font-semibold text-ink disabled:opacity-50"
                      >
                        Setujui agar tampil di publik
                      </button>
                    )}
                  </div>
                )}
            </article>
          ))}
        </div>
      )}

      {canManageMedia && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap gap-3">
            <p className="text-xs text-ink-muted">
              {dirty
                ? 'Ada perubahan asosiasi yang belum disimpan.'
                : 'Perubahan media disimpan sebagai revisi draft tersendiri.'}
            </p>
            {dirty ? (
              <button
                type="button"
                onClick={() => {
                  void load().then(() => onDirtyChange(false));
                }}
                disabled={busy || loading}
                className="text-xs font-semibold text-ink underline underline-offset-4"
              >
                Batalkan perubahan
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void saveAssociations()}
            disabled={!dirty || busy || !expectedRevisionId}
            className="min-h-10 rounded-md bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            Simpan asosiasi media
          </button>
        </div>
      )}
    </section>
  );
}
