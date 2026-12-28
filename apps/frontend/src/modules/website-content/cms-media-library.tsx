'use client';

import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';

type Envelope<T> = { data: T };
type MediaItem = {
  mediaAssetId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  visibility: 'PRIVATE' | 'PUBLIC';
  scanStatus: 'PENDING_SCAN' | 'CLEAN' | 'REJECTED' | 'QUARANTINED';
  publicDeliveryBlocked: boolean;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
};
type MediaPage = { page: number; pageSize: number; total: number; items: MediaItem[] };
type UploadIntent = {
  mediaAssetId: string;
  uploadIntentId: string;
  uploadTarget: {
    method: 'PUT' | 'POST';
    url: string;
    headers: Record<string, string>;
    expiresAt: string;
  };
  uploadExpiresAt: string;
};

const field =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20';
const button =
  'inline-flex min-h-10 items-center justify-center rounded-control bg-forest px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50';

function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? Math.ceil(bytes / 1024) + ' KB'
    : (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
function statusLabel(item: MediaItem) {
  if (item.deleted) return 'Dihapus dari storage';
  if (item.scanStatus === 'PENDING_SCAN') return 'Menunggu pemindaian';
  if (item.scanStatus === 'REJECTED' || item.scanStatus === 'QUARANTINED')
    return 'Ditolak / karantina';
  return item.visibility === 'PUBLIC' && !item.publicDeliveryBlocked ? 'Publik' : 'Bersih · privat';
}
function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return 'Akun belum memiliki izin Media Library atau tindakan ini memerlukan verifikasi MFA.';
    if (error.status === 409)
      return 'Status media berubah. Muat ulang daftar sebelum mencoba lagi.';
    return 'Permintaan Media Library gagal: ' + error.code;
  }
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Silakan coba lagi.';
}
async function sha256(file: File) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function CmsMediaLibrary() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [scanStatus, setScanStatus] = useState('');
  const [visibility, setVisibility] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [approvalAsset, setApprovalAsset] = useState<MediaItem | null>(null);
  const [approvalReason, setApprovalReason] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: '24' });
      if (scanStatus) query.set('scanStatus', scanStatus);
      if (visibility) query.set('visibility', visibility);
      const response = await apiRequest<Envelope<MediaPage>>(
        '/admin/cms/media?' + query.toString(),
      );
      setItems(response.data.items);
      setTotal(response.data.total);
      setMessage('');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [page, scanStatus, visibility]);

  useEffect(() => {
    void load();
  }, [load]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setMessage('');
  }

  async function approvePublic() {
    if (!approvalAsset) return;
    if (approvalReason.trim().length < 10) {
      setMessage('Alasan persetujuan minimal 10 karakter.');
      return;
    }
    if (!mfaCode.trim()) {
      setMessage('Masukkan kode authenticator untuk menyetujui media publik.');
      return;
    }
    setUploading(true);
    setMessage('');
    try {
      await verifyStepUp(mfaCode.trim());
      await apiRequest<Envelope<unknown>>(
        '/admin/cms/media/' + encodeURIComponent(approvalAsset.mediaAssetId) + '/make-public',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            reason: approvalReason.trim(),
            expectedUpdatedAt: approvalAsset.updatedAt,
          }),
        },
      );
      setApprovalAsset(null);
      setApprovalReason('');
      setMfaCode('');
      setMessage(
        'Media disetujui untuk public delivery. Backend tetap memeriksa asosiasi konten, hasil scan, dan safe variants.',
      );
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function upload() {
    if (!file) return;
    if (
      !['image/jpeg', 'image/png'].includes(file.type) ||
      file.size < 1 ||
      file.size > 10 * 1024 * 1024
    ) {
      setMessage('Pilih gambar JPEG atau PNG dengan ukuran maksimal 10 MiB.');
      return;
    }
    setUploading(true);
    setMessage('Menghitung checksum dan menyiapkan upload aman…');
    try {
      const checksumSha256 = await sha256(file);
      const intentResponse = await apiRequest<Envelope<UploadIntent>>(
        '/admin/cms/media/upload-intents',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            originalFilename: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            checksumSha256,
          }),
        },
      );
      const intent = intentResponse.data;
      const uploadResponse = await fetch(intent.uploadTarget.url, {
        method: intent.uploadTarget.method,
        headers: intent.uploadTarget.headers,
        body: file,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      });
      if (!uploadResponse.ok)
        throw new Error('Penyimpanan menolak upload (HTTP ' + uploadResponse.status + ').');
      await apiRequest<Envelope<unknown>>(
        '/admin/cms/media/' + encodeURIComponent(intent.mediaAssetId) + '/complete',
        { method: 'POST' },
      );
      setFile(null);
      const input = document.getElementById('cms-media-file') as HTMLInputElement | null;
      if (input) input.value = '';
      setMessage(
        'Upload diterima. Media masuk antrean pemindaian dan tetap privat sampai dihubungkan ke konten serta disetujui.',
      );
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="max-w-6xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
          Konten website
        </p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Media Library</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Unggah aset CMS melalui upload capability berumur pendek. Backend memverifikasi ukuran,
          tipe, checksum, lalu menjalankan pemindaian dan pembuatan varian aman.
        </p>
      </header>
      {message ? (
        <p
          role="status"
          aria-live="polite"
          className="border-l-2 border-accent bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          {message}
        </p>
      ) : null}
      <section className="space-y-3 border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-base font-semibold text-slate-900">Unggah media baru</h2>
        <p className="text-sm text-slate-600">
          Format JPEG/PNG, maksimal 10 MiB. Upload baru selalu berstatus PRIVATE dan tidak langsung
          tampil di website.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label
            className="grid flex-1 gap-2 text-sm font-medium text-slate-800"
            htmlFor="cms-media-file"
          >
            Pilih gambar
            <input
              id="cms-media-file"
              className={field}
              type="file"
              accept="image/jpeg,image/png"
              onChange={chooseFile}
              disabled={uploading}
            />
          </label>
          <button
            className={button}
            type="button"
            disabled={!file || uploading}
            onClick={() => void upload()}
          >
            {uploading ? 'Mengunggah…' : 'Unggah media'}
          </button>
        </div>
        {file ? (
          <p className="text-xs text-slate-500">
            {file.name} · {formatSize(file.size)}
          </p>
        ) : null}
      </section>
      {approvalAsset ? (
        <section className="space-y-3 border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-slate-900">Persetujuan public delivery</h2>
          <p className="text-sm text-slate-600">
            Aset: {approvalAsset.originalFilename}. Backend hanya akan menyetujui jika aset sudah
            terasosiasi dengan konten CMS, CLEAN, memiliki safe variants, dan belum dijadwalkan
            untuk dihapus.
          </p>
          <label className="grid gap-2 text-sm font-medium text-slate-800">
            Alasan persetujuan
            <textarea
              className={field}
              rows={3}
              minLength={10}
              maxLength={500}
              value={approvalReason}
              onChange={(event) => setApprovalReason(event.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-slate-800">
            Kode authenticator
            <input
              className={field}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              type="button"
              disabled={uploading || approvalReason.trim().length < 10 || !mfaCode.trim()}
              onClick={() => void approvePublic()}
            >
              Setujui public delivery
            </button>
            <button
              className="rounded-control border border-slate-300 px-4 py-2 text-sm"
              type="button"
              disabled={uploading}
              onClick={() => setApprovalAsset(null)}
            >
              Batal
            </button>
          </div>
        </section>
      ) : null}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Aset CMS</h2>
            <p className="text-xs text-slate-500">{total} aset ditemukan</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:w-[360px]">
            <label className="grid gap-1 text-xs font-medium text-slate-700">
              Pemindaian
              <select
                className={field}
                value={scanStatus}
                onChange={(event) => {
                  setPage(1);
                  setScanStatus(event.target.value);
                }}
              >
                <option value="">Semua status</option>
                <option value="PENDING_SCAN">Menunggu</option>
                <option value="CLEAN">Bersih</option>
                <option value="REJECTED">Ditolak</option>
                <option value="QUARANTINED">Karantina</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-700">
              Visibilitas
              <select
                className={field}
                value={visibility}
                onChange={(event) => {
                  setPage(1);
                  setVisibility(event.target.value);
                }}
              >
                <option value="">Semua</option>
                <option value="PRIVATE">Privat</option>
                <option value="PUBLIC">Publik</option>
              </select>
            </label>
          </div>
        </div>
        {loading ? (
          <p className="text-sm text-slate-600">Memuat Media Library…</p>
        ) : items.length === 0 ? (
          <p className="border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada aset media untuk filter ini.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 bg-white">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nama file</th>
                  <th className="px-4 py-3">Format / ukuran</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Dibuat</th>
                  <th className="px-4 py-3">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.mediaAssetId}>
                    <td
                      className="max-w-[320px] truncate px-4 py-3 font-medium text-slate-900"
                      title={item.originalFilename}
                    >
                      {item.originalFilename}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.mimeType.replace('image/', '').toUpperCase()} ·{' '}
                      {formatSize(item.sizeBytes)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                        {statusLabel(item)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(item.createdAt).toLocaleDateString('id-ID')}
                    </td>
                    <td className="px-4 py-3">
                      {item.scanStatus === 'CLEAN' &&
                      item.visibility === 'PRIVATE' &&
                      !item.deleted ? (
                        <button
                          type="button"
                          className="text-xs font-semibold text-forest underline"
                          onClick={() => {
                            setApprovalAsset(item);
                            setApprovalReason('');
                            setMfaCode('');
                          }}
                        >
                          Setujui publik
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between">
          <button
            type="button"
            className="rounded-control border border-slate-300 px-3 py-2 text-sm disabled:opacity-40"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => value - 1)}
          >
            Sebelumnya
          </button>
          <span className="text-xs text-slate-500">
            Halaman {page} · {Math.max(1, Math.ceil(total / 24))}
          </span>
          <button
            type="button"
            className="rounded-control border border-slate-300 px-3 py-2 text-sm disabled:opacity-40"
            disabled={loading || page * 24 >= total}
            onClick={() => setPage((value) => value + 1)}
          >
            Berikutnya
          </button>
        </div>
      </section>
    </section>
  );
}
