'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, apiFileRequest, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/features/identity/auth';

type BackupJob = {
  id: string;
  kind: 'BACKUP';
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'QUARANTINED';
  createdAt: string;
  updatedAt: string;
  backupId: string | null;
  bundleBytes: number | null;
  bundleSha256: string | null;
  failureCode: string | null;
};
type BackupListResponse = { items: BackupJob[]; meta: { limit: number; offset: number; total: number } };

function formatBytes(value: number | null): string {
  if (value === null) return '—';
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  if (value < 1024 * 1024 * 1024) return (value / (1024 * 1024)).toFixed(1) + ' MB';
  return (value / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

function statusLabel(status: BackupJob['status']): string {
  return ({
    QUEUED: 'Menunggu',
    RUNNING: 'Sedang membuat backup',
    SUCCEEDED: 'Berhasil · terverifikasi',
    FAILED: 'Gagal',
    QUARANTINED: 'Maintenance dikarantina',
  })[status];
}

export function SystemBackupView() {
  const [items, setItems] = useState<BackupJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [createReason, setCreateReason] = useState('');
  const [createMfa, setCreateMfa] = useState('');
  const [downloadTarget, setDownloadTarget] = useState<string | null>(null);
  const [downloadReason, setDownloadReason] = useState('');
  const [downloadMfa, setDownloadMfa] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const result = await apiRequest<BackupListResponse>('/admin/system-backups?limit=50&offset=0');
    setItems(result.items);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<BackupListResponse>('/admin/system-backups?limit=50&offset=0')
      .then(result => { if (active) setItems(result.items); })
      .catch(cause => { if (active) setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_LOAD_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const hasActiveJob = useMemo(() => items.some(item => item.status === 'QUEUED' || item.status === 'RUNNING'), [items]);
  useEffect(() => {
    if (!hasActiveJob) return;
    const timer = window.setInterval(() => {
      void refresh().catch(cause => setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_REFRESH_FAILED'));
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasActiveJob, refresh]);

  async function createBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(createMfa.trim());
      const result = await apiRequest<{ data: BackupJob }>('/admin/system-backups', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ reason: createReason.trim() }),
      });
      setItems(current => [result.data, ...current.filter(item => item.id !== result.data.id)]);
      setCreateReason('');
      setCreateMfa('');
      setNotice('Permintaan backup diterima. Proses berjalan di backend; kamu bisa meninggalkan halaman ini.');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_CREATE_FAILED');
    } finally {
      setSaving(false);
    }
  }

  async function downloadBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!downloadTarget) return;
    setDownloading(downloadTarget);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(downloadMfa.trim());
      const blob = await apiFileRequest('/admin/system-backups/' + downloadTarget + '/download', {
        reason: downloadReason.trim(),
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const item = items.find(candidate => candidate.id === downloadTarget);
      anchor.href = url;
      anchor.download = 'nun-adventure-' + (item?.backupId ?? downloadTarget) + '.zcbak';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      setNotice('File backup berhasil diminta untuk diunduh.');
      setDownloadTarget(null);
      setDownloadReason('');
      setDownloadMfa('');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_DOWNLOAD_FAILED');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Sistem · Operasional</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Backup & Pemulihan</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Buat satu recovery file terenkripsi yang mencakup database dan media. Simpan file hasil unduhan di lokasi aman yang terpisah dari server.
        </p>
      </section>

      {error ? <p role="alert" className="border-l-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900">Permintaan gagal ({error}).</p> : null}
      {notice ? <p role="status" className="border-l-2 border-forest bg-forest/5 px-4 py-3 text-sm text-forest">{notice}</p> : null}

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
        <form onSubmit={createBackup} className="space-y-4 border border-slate-200 bg-white p-5">
          <div>
            <h2 className="text-lg font-semibold text-ink">Buat backup baru</h2>
            <p className="mt-1 text-sm leading-6 text-ink-secondary">Sistem akan menahan perubahan sementara, menjeda worker, lalu membuat dan memverifikasi recovery file.</p>
          </div>
          <label className="block text-xs font-medium text-ink-secondary">
            Alasan backup (8–240 karakter)
            <textarea value={createReason} onChange={event => setCreateReason(event.target.value)} minLength={8} maxLength={240} required rows={3}
              className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink" placeholder="Contoh: Backup rutin sebelum perubahan konfigurasi." />
          </label>
          <label className="block text-xs font-medium text-ink-secondary">
            Kode MFA
            <input value={createMfa} onChange={event => setCreateMfa(event.target.value)} inputMode="numeric" autoComplete="one-time-code" required
              className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" />
          </label>
          <button type="submit" disabled={saving || createReason.trim().length < 8 || !createMfa.trim()}
            className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50">
            {saving ? 'Mengirim permintaan…' : 'Buat backup'}
          </button>
        </form>

        <aside className="border-y border-slate-200 py-4">
          <h2 className="font-semibold text-ink">Catatan keamanan</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-ink-secondary">
            <li>Backup berisi database dan media, dienkripsi sebelum disimpan.</li>
            <li>File hasil unduhan harus disimpan di tempat aman di luar server.</li>
            <li>Proses backup dapat mengaktifkan maintenance sementara.</li>
            <li>Jangan mengirim file backup melalui chat atau email yang tidak aman.</li>
          </ul>
        </aside>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div><h2 className="text-lg font-semibold text-ink">Riwayat backup</h2><p className="mt-1 text-xs text-ink-muted">Hanya backup yang dibuat pada instalasi ini.</p></div>
          <button type="button" onClick={() => void refresh().catch(cause => setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_REFRESH_FAILED'))}
            className="min-h-9 border border-slate-300 px-3 text-xs font-semibold text-ink">Muat ulang</button>
        </div>
        {loading ? <p role="status" className="py-6 text-sm text-ink-secondary">Memuat riwayat…</p> : null}
        {!loading && items.length === 0 ? <p className="py-8 text-sm text-ink-secondary">Belum ada backup.</p> : null}
        <div className="divide-y divide-slate-200">
          {items.map(item => (
            <article key={item.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-xs font-semibold text-ink">{item.backupId ?? item.id}</p>
                  <span className="border border-slate-300 px-2 py-0.5 text-[11px] text-ink-secondary">{statusLabel(item.status)}</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{new Date(item.createdAt).toLocaleString('id-ID')} · {formatBytes(item.bundleBytes)}</p>
                {item.failureCode ? <p className="mt-1 text-xs text-red-700">Kode: {item.failureCode}</p> : null}
                {item.bundleSha256 ? <p className="mt-1 break-all font-mono text-[10px] text-ink-muted">SHA-256: {item.bundleSha256}</p> : null}
              </div>
              <button type="button" disabled={item.status !== 'SUCCEEDED' || downloading !== null}
                onClick={() => { setDownloadTarget(item.id); setDownloadReason(''); setDownloadMfa(''); setError(null); }}
                className="min-h-9 border border-slate-300 px-3 text-xs font-semibold text-ink disabled:opacity-40">
                {downloading === item.id ? 'Menyiapkan…' : 'Unduh file'}
              </button>
            </article>
          ))}
        </div>
      </section>

      {downloadTarget ? (
        <form onSubmit={downloadBackup} className="space-y-3 border border-slate-300 bg-white p-4">
          <h2 className="font-semibold text-ink">Konfirmasi unduh backup</h2>
          <label className="block text-xs font-medium text-ink-secondary">
            Alasan unduh (8–240 karakter)
            <textarea value={downloadReason} onChange={event => setDownloadReason(event.target.value)} minLength={8} maxLength={240} required rows={2}
              className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink" />
          </label>
          <label className="block text-xs font-medium text-ink-secondary">
            Kode MFA
            <input value={downloadMfa} onChange={event => setDownloadMfa(event.target.value)} inputMode="numeric" autoComplete="one-time-code" required
              className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={downloading !== null || downloadReason.trim().length < 8 || !downloadMfa.trim()}
              className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50">Konfirmasi unduh</button>
            <button type="button" onClick={() => setDownloadTarget(null)} disabled={downloading !== null}
              className="min-h-10 border border-slate-300 px-4 text-sm text-ink">Batal</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
