'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, apiFileRequest, apiRequest, apiUploadRequest } from '@/lib/api/client';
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
type RestoreJob = {
  id: string;
  kind: 'RESTORE';
  status:
    | 'VERIFYING'
    | 'VERIFIED'
    | 'REJECTED'
    | 'QUEUED'
    | 'RUNNING'
    | 'AWAITING_OWNER_SIGNOFF'
    | 'RELEASED'
    | 'FAILED'
    | 'QUARANTINED'
    | 'ROLLED_BACK';
  createdAt: string;
  updatedAt: string;
  backupId: string | null;
  bundleBytes: number;
  applicationVersion: string | null;
  schemaVersion: string | null;
  restoreCompatible: boolean;
  restoreAvailable: boolean;
  restoreUnavailableReason: string | null;
  failureCode: string | null;
  quarantinedOutboxCount: number | null;
};
type BackupListResponse = {
  items: BackupJob[];
  meta: { limit: number; offset: number; total: number };
};
type RestoreListResponse = {
  items: RestoreJob[];
  meta: { limit: number; offset: number; total: number };
};
type RestoreChecklist = {
  ownerIdentity: boolean;
  rbacAndMfa: boolean;
  sessionsAndAccessGrants: boolean;
  auditAndOutbox: boolean;
  mediaIntegrity: boolean;
  legalHoldAndRetention: boolean;
  externalProviderReconciliation: boolean;
  configurationAndSecrets: boolean;
};
type RecoveryStatusResponse = { data: RestoreJob; maintenancePhase: string | null };

const checklistLabels: Array<{ key: keyof RestoreChecklist; label: string }> = [
  {
    key: 'ownerIdentity',
    label: 'Identitas Owner aktif dan MFA terverifikasi pada database hasil restore.',
  },
  { key: 'rbacAndMfa', label: 'Role, permission, dan kebijakan MFA sudah benar.' },
  { key: 'sessionsAndAccessGrants', label: 'Session lama dan public access grants sudah dicabut.' },
  {
    key: 'auditAndOutbox',
    label: 'Audit log sudah dapat ditulis dan Outbox tertahan untuk rekonsiliasi.',
  },
  { key: 'mediaIntegrity', label: 'File media dan referensi database sudah cocok.' },
  { key: 'legalHoldAndRetention', label: 'Legal Hold dan kebijakan retensi sudah diperiksa.' },
  {
    key: 'externalProviderReconciliation',
    label: 'Status Midtrans dan side effect eksternal sudah direkonsiliasi.',
  },
  { key: 'configurationAndSecrets', label: 'Konfigurasi instalasi dan secret sudah benar.' },
];

const emptyChecklist: RestoreChecklist = {
  ownerIdentity: false,
  rbacAndMfa: false,
  sessionsAndAccessGrants: false,
  auditAndOutbox: false,
  mediaIntegrity: false,
  legalHoldAndRetention: false,
  externalProviderReconciliation: false,
  configurationAndSecrets: false,
};

function formatBytes(value: number | null): string {
  if (value === null) return '—';
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  if (value < 1024 * 1024 * 1024) return (value / (1024 * 1024)).toFixed(1) + ' MB';
  return (value / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

function backupStatusLabel(status: BackupJob['status']): string {
  return {
    QUEUED: 'Menunggu',
    RUNNING: 'Sedang membuat backup',
    SUCCEEDED: 'Berhasil · terverifikasi',
    FAILED: 'Gagal',
    QUARANTINED: 'Maintenance dikarantina',
  }[status];
}

function restoreStatusLabel(status: RestoreJob['status']): string {
  return {
    VERIFYING: 'Memeriksa file',
    VERIFIED: 'Terverifikasi',
    REJECTED: 'Ditolak',
    QUEUED: 'Menunggu restore',
    RUNNING: 'Sedang memulihkan',
    AWAITING_OWNER_SIGNOFF: 'Menunggu persetujuan Owner',
    RELEASED: 'Selesai · sistem dibuka kembali',
    FAILED: 'Gagal',
    QUARANTINED: 'Karantina keamanan',
    ROLLED_BACK: 'Dibatalkan · kondisi sebelumnya dipulihkan',
  }[status];
}

const recoveryFinal = new Set<RestoreJob['status']>(['RELEASED', 'FAILED', 'ROLLED_BACK']);

export function SystemBackupView() {
  const [items, setItems] = useState<BackupJob[]>([]);
  const [restoreItems, setRestoreItems] = useState<RestoreJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [createReason, setCreateReason] = useState('');
  const [createMfa, setCreateMfa] = useState('');
  const [downloadTarget, setDownloadTarget] = useState<string | null>(null);
  const [downloadReason, setDownloadReason] = useState('');
  const [downloadMfa, setDownloadMfa] = useState('');
  const [backupRecoveryTarget, setBackupRecoveryTarget] = useState<BackupJob | null>(null);
  const [backupRecoveryReason, setBackupRecoveryReason] = useState('');
  const [backupRecoveryMfa, setBackupRecoveryMfa] = useState('');
  const [recoveringBackup, setRecoveringBackup] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [uploadReason, setUploadReason] = useState('');
  const [uploadMfa, setUploadMfa] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<RestoreJob | null>(null);
  const [confirmReason, setConfirmReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [confirmMfa, setConfirmMfa] = useState('');
  const [activeRecoveryId, setActiveRecoveryId] = useState<string | null>(null);
  const [recoveryJob, setRecoveryJob] = useState<RestoreJob | null>(null);
  const [recoveryInitialized, setRecoveryInitialized] = useState(false);
  const [checklist, setChecklist] = useState<RestoreChecklist>(emptyChecklist);
  const [signingOff, setSigningOff] = useState(false);
  const [rollbackReason, setRollbackReason] = useState('');
  const [rollbackText, setRollbackText] = useState('');
  const [rollingBack, setRollingBack] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    const [backups, restores] = await Promise.all([
      apiRequest<BackupListResponse>('/admin/system-backups?limit=50&offset=0'),
      apiRequest<RestoreListResponse>('/admin/system-backup-restores?limit=50&offset=0'),
    ]);
    setItems(backups.items);
    setRestoreItems(restores.items);
  }, []);

  useEffect(() => {
    const activeId = window.localStorage.getItem('nun-restore-job-id');
    if (activeId) setActiveRecoveryId(activeId);
    setRecoveryInitialized(true);
  }, []);

  useEffect(() => {
    if (!recoveryInitialized || activeRecoveryId) return;
    let active = true;
    setLoading(true);
    refreshAll()
      .catch((cause) => {
        if (active) setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_LOAD_FAILED');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeRecoveryId, recoveryInitialized, refreshAll]);

  const pollRecovery = useCallback(async () => {
    if (!activeRecoveryId) return;
    const result = await apiRequest<RecoveryStatusResponse>(
      '/admin/system-backup-restores/' + activeRecoveryId + '/recovery-status',
    );
    setRecoveryJob(result.data);
    if (recoveryFinal.has(result.data.status)) {
      window.localStorage.removeItem('nun-restore-job-id');
      setActiveRecoveryId(null);
      setNotice(restoreStatusLabel(result.data.status));
    }
  }, [activeRecoveryId]);

  useEffect(() => {
    if (!activeRecoveryId) return;
    let active = true;
    const poll = () => {
      void pollRecovery().catch((cause) => {
        if (active)
          setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_RECOVERY_STATUS_FAILED');
      });
    };
    poll();
    const timer = window.setInterval(poll, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeRecoveryId, pollRecovery]);

  const hasActiveBackup = useMemo(
    () => items.some((item) => item.status === 'QUEUED' || item.status === 'RUNNING'),
    [items],
  );
  useEffect(() => {
    if (!hasActiveBackup || activeRecoveryId) return;
    const timer = window.setInterval(() => {
      void apiRequest<BackupListResponse>('/admin/system-backups?limit=50&offset=0')
        .then((result) => setItems(result.items))
        .catch((cause) =>
          setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_REFRESH_FAILED'),
        );
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasActiveBackup, activeRecoveryId]);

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
      setItems((current) => [result.data, ...current.filter((item) => item.id !== result.data.id)]);
      setCreateReason('');
      setCreateMfa('');
      setNotice('Permintaan backup diterima. Proses berjalan di backend.');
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
      const item = items.find((candidate) => candidate.id === downloadTarget);
      anchor.href = url;
      anchor.download = 'nun-adventure-' + (item?.backupId ?? downloadTarget) + '.zcbak';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      setNotice('File backup siap diunduh.');
      setDownloadTarget(null);
      setDownloadReason('');
      setDownloadMfa('');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_DOWNLOAD_FAILED');
    } finally {
      setDownloading(null);
    }
  }

  async function recoverBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!backupRecoveryTarget) return;
    setRecoveringBackup(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(backupRecoveryMfa.trim());
      const result = await apiRequest<{ data: BackupJob }>(
        '/admin/system-backups/' + backupRecoveryTarget.id + '/recover',
        {
          method: 'POST',
          body: JSON.stringify({ reason: backupRecoveryReason.trim() }),
        },
      );
      setItems((current) =>
        current.map((item) => (item.id === result.data.id ? result.data : item)),
      );
      setBackupRecoveryTarget(null);
      setBackupRecoveryReason('');
      setBackupRecoveryMfa('');
      setNotice('Maintenance backup berhasil dipulihkan. Status backup sudah diperiksa kembali.');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_RECOVERY_FAILED');
    } finally {
      setRecoveringBackup(false);
    }
  }

  async function uploadRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!restoreFile) return;
    setUploading(true);
    setUploadProgress(0);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(uploadMfa.trim());
      const form = new FormData();
      form.append('file', restoreFile);
      form.append('reason', uploadReason.trim());
      const result = await apiUploadRequest<{ data: RestoreJob }>(
        '/admin/system-backup-restores/uploads',
        form,
        {
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          onProgress: (percentage) => setUploadProgress(percentage),
        },
      );
      setRestoreItems((current) => [
        result.data,
        ...current.filter((item) => item.id !== result.data.id),
      ]);
      setRestoreFile(null);
      setUploadReason('');
      setUploadMfa('');
      setNotice(
        result.data.restoreAvailable
          ? 'File berhasil diverifikasi dan lolos preflight. Restore belum berjalan; konfirmasi tetap diperlukan.'
          : 'File diperiksa. Restore belum tersedia pada konfigurasi deployment ini: ' +
              (result.data.restoreUnavailableReason ?? 'tidak diketahui') +
              '.',
      );
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_UPLOAD_FAILED');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  async function confirmRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmTarget) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(confirmMfa.trim());
      const result = await apiRequest<{ data: RestoreJob }>(
        '/admin/system-backup-restores/' + confirmTarget.id + '/confirm',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            reason: confirmReason.trim(),
            confirmationText: confirmText.trim(),
          }),
        },
      );
      window.localStorage.setItem('nun-restore-job-id', result.data.id);
      setRecoveryJob(result.data);
      setActiveRecoveryId(result.data.id);
      setConfirmTarget(null);
      setConfirmReason('');
      setConfirmText('');
      setConfirmMfa('');
      setNotice(
        'Restore dikonfirmasi. Sistem memasuki maintenance; jangan tutup browser sampai status pemulihan selesai.',
      );
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_RESTORE_CONFIRM_FAILED');
    } finally {
      setSaving(false);
    }
  }

  async function signOffRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRecoveryId || !Object.values(checklist).every(Boolean)) return;
    setSigningOff(true);
    setError(null);
    try {
      const result = await apiRequest<{ data: RestoreJob }>(
        '/admin/system-backup-restores/' + activeRecoveryId + '/sign-off',
        {
          method: 'POST',
          body: JSON.stringify(checklist),
        },
      );
      setRecoveryJob(result.data);
      window.localStorage.removeItem('nun-restore-job-id');
      setActiveRecoveryId(null);
      setNotice('Pemulihan disetujui dan sistem dibuka kembali.');
      setChecklist(emptyChecklist);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_SIGNOFF_FAILED');
    } finally {
      setSigningOff(false);
    }
  }

  async function rollbackRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRecoveryId) return;
    setRollingBack(true);
    setError(null);
    try {
      const result = await apiRequest<{ data: RestoreJob }>(
        '/admin/system-backup-restores/' + activeRecoveryId + '/recovery-rollback',
        {
          method: 'POST',
          body: JSON.stringify({
            reason: rollbackReason.trim(),
            confirmationText: rollbackText.trim(),
          }),
        },
      );
      setRecoveryJob(result.data);
      window.localStorage.removeItem('nun-restore-job-id');
      setActiveRecoveryId(null);
      setNotice(
        'Restore dihentikan. Kondisi database dan media sebelumnya dipertahankan atau dipulihkan.',
      );
      setRollbackReason('');
      setRollbackText('');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_ROLLBACK_FAILED');
    } finally {
      setRollingBack(false);
    }
  }

  const allChecklistComplete = Object.values(checklist).every(Boolean);

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Sistem · Operasional</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Backup & Pemulihan</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Buat dan simpan recovery file terenkripsi berisi database serta media. Pemulihan dilakukan
          dari CMS setelah file lolos pemeriksaan keamanan dan Owner memberikan konfirmasi.
        </p>
      </section>

      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          Permintaan gagal ({error}).
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="border-l-2 border-forest bg-forest/5 px-4 py-3 text-sm text-forest"
        >
          {notice}
        </p>
      ) : null}

      {activeRecoveryId ? (
        <section className="space-y-5 border border-amber-300 bg-amber-50/60 p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
              Maintenance pemulihan aktif
            </p>
            <h2 className="mt-1 text-xl font-semibold text-ink">Jangan tutup halaman ini</h2>
            <p className="mt-1 text-sm leading-6 text-ink-secondary">
              Backend sedang memulihkan database dan media. Akses aplikasi tetap ditahan sampai
              Owner menyelesaikan pemeriksaan akhir.
            </p>
          </div>
          <div className="border-y border-amber-200 py-3">
            <p className="font-mono text-xs text-ink">
              {recoveryJob?.backupId ?? activeRecoveryId}
            </p>
            <p className="mt-1 text-sm font-semibold text-ink">
              {recoveryJob ? restoreStatusLabel(recoveryJob.status) : 'Memeriksa status…'}
            </p>
            {recoveryJob?.quarantinedOutboxCount !== null &&
            recoveryJob?.quarantinedOutboxCount !== undefined ? (
              <p className="mt-1 text-xs text-ink-secondary">
                {recoveryJob.quarantinedOutboxCount} pesan Outbox ditahan untuk rekonsiliasi manual.
              </p>
            ) : null}
            {recoveryJob?.failureCode ? (
              <p className="mt-1 text-xs text-red-700">Kode: {recoveryJob.failureCode}</p>
            ) : null}
          </div>

          {recoveryJob?.status === 'AWAITING_OWNER_SIGNOFF' ? (
            <form onSubmit={signOffRestore} className="space-y-3">
              <div>
                <h3 className="font-semibold text-ink">Pemeriksaan sebelum membuka sistem</h3>
                <p className="mt-1 text-xs text-ink-secondary">
                  Centang hanya setelah benar-benar diperiksa.
                </p>
              </div>
              {checklistLabels.map((item) => (
                <label key={item.key} className="flex items-start gap-3 text-sm leading-5 text-ink">
                  <input
                    type="checkbox"
                    checked={checklist[item.key]}
                    onChange={(event) =>
                      setChecklist((current) => ({ ...current, [item.key]: event.target.checked }))
                    }
                    className="mt-1"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
              <button
                type="submit"
                disabled={signingOff || !allChecklistComplete}
                className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {signingOff ? 'Memproses…' : 'Setujui pemeriksaan dan buka sistem'}
              </button>
            </form>
          ) : null}

          {recoveryJob?.status === 'QUARANTINED' ||
          (recoveryJob?.status === 'AWAITING_OWNER_SIGNOFF' &&
            recoveryJob.failureCode !== 'SYSTEM_BACKUP_RELEASE_RETRY_REQUIRED') ? (
            <form onSubmit={rollbackRestore} className="space-y-3 border-t border-amber-200 pt-4">
              <h3 className="font-semibold text-ink">
                Batalkan restore dan pulihkan kondisi sebelumnya
              </h3>
              <p className="text-xs leading-5 text-ink-secondary">
                Gunakan hanya jika hasil restore tidak dapat diterima. Database dan media sebelum
                restore akan dikembalikan.
              </p>
              <label className="block text-xs font-medium text-ink-secondary">
                Alasan rollback
                <textarea
                  value={rollbackReason}
                  onChange={(event) => setRollbackReason(event.target.value)}
                  minLength={8}
                  maxLength={240}
                  required
                  rows={2}
                  className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Ketik tepat: ROLLBACK {recoveryJob.backupId}
                <input
                  value={rollbackText}
                  onChange={(event) => setRollbackText(event.target.value)}
                  required
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                />
              </label>
              <button
                type="submit"
                disabled={
                  rollingBack ||
                  rollbackReason.trim().length < 8 ||
                  rollbackText.trim() !== 'ROLLBACK ' + recoveryJob.backupId
                }
                className="min-h-10 border border-red-700 px-4 text-sm font-semibold text-red-800 disabled:opacity-50"
              >
                {rollingBack ? 'Mengembalikan…' : 'Konfirmasi rollback'}
              </button>
            </form>
          ) : null}
        </section>
      ) : (
        <>
          <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
            <form
              onSubmit={createBackup}
              className="space-y-4 border border-slate-200 bg-white p-5"
            >
              <div>
                <h2 className="text-lg font-semibold text-ink">Buat backup baru</h2>
                <p className="mt-1 text-sm leading-6 text-ink-secondary">
                  Sistem menahan perubahan sementara, menjeda worker, lalu membuat dan memverifikasi
                  satu file recovery.
                </p>
              </div>
              <label className="block text-xs font-medium text-ink-secondary">
                Alasan backup (8–240 karakter)
                <textarea
                  value={createReason}
                  onChange={(event) => setCreateReason(event.target.value)}
                  minLength={8}
                  maxLength={240}
                  required
                  rows={3}
                  className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                  placeholder="Contoh: Backup rutin sebelum perubahan konfigurasi."
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Kode MFA
                <input
                  value={createMfa}
                  onChange={(event) => setCreateMfa(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                />
              </label>
              <button
                type="submit"
                disabled={saving || createReason.trim().length < 8 || !createMfa.trim()}
                className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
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

          <section className="space-y-4 border border-slate-200 bg-white p-5">
            <div>
              <h2 className="text-lg font-semibold text-ink">Pulihkan dari file backup</h2>
              <p className="mt-1 text-sm leading-6 text-ink-secondary">
                Pilih file .zcbak dari perangkat. Upload hanya memeriksa file; data belum diubah
                sampai Owner melakukan konfirmasi restore.
              </p>
            </div>
            <form onSubmit={uploadRestore} className="grid gap-3 md:grid-cols-2">
              <label className="block text-xs font-medium text-ink-secondary md:col-span-2">
                File backup
                <input
                  type="file"
                  accept=".zcbak,application/octet-stream"
                  required
                  onChange={(event) => setRestoreFile(event.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full text-sm text-ink file:mr-3 file:border file:border-slate-300 file:bg-white file:px-3 file:py-2 file:text-xs file:font-semibold"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Alasan upload (8–240 karakter)
                <textarea
                  value={uploadReason}
                  onChange={(event) => setUploadReason(event.target.value)}
                  minLength={8}
                  maxLength={240}
                  required
                  rows={2}
                  className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Kode MFA
                <input
                  value={uploadMfa}
                  onChange={(event) => setUploadMfa(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                />
              </label>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={
                    uploading || !restoreFile || uploadReason.trim().length < 8 || !uploadMfa.trim()
                  }
                  className="min-h-10 border border-slate-300 px-4 text-sm font-semibold text-ink disabled:opacity-50"
                >
                  {uploading
                    ? uploadProgress === null
                      ? 'Mengunggah…'
                      : `Mengunggah ${uploadProgress}%…`
                    : 'Upload dan verifikasi file'}
                </button>
                {uploading ? (
                  <div className="md:col-span-2 space-y-1" aria-live="polite">
                    <div
                      className="h-2 w-full overflow-hidden bg-slate-100"
                      role="progressbar"
                      aria-label="Progres upload file backup"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={uploadProgress ?? undefined}
                    >
                      <div
                        className="h-full bg-brand-700 transition-[width]"
                        style={{ width: uploadProgress === null ? '100%' : `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="text-xs text-ink-secondary">
                      {uploadProgress === null
                        ? 'Mengirim file backup…'
                        : `File terkirim ${uploadProgress}% · Pemeriksaan keamanan berjalan setelah upload selesai.`}
                    </p>
                  </div>
                ) : null}
              </div>
            </form>
          </section>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-ink">Riwayat backup</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Metadata saja; file backup tidak disimpan di Media Library.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void refreshAll().catch((cause) =>
                    setError(
                      cause instanceof ApiError ? cause.code : 'SYSTEM_BACKUP_REFRESH_FAILED',
                    ),
                  )
                }
                className="min-h-9 border border-slate-300 px-3 text-xs font-semibold text-ink"
              >
                Muat ulang
              </button>
            </div>
            {loading ? (
              <p role="status" className="py-6 text-sm text-ink-secondary">
                Memuat riwayat…
              </p>
            ) : null}
            {!loading && items.length === 0 ? (
              <p className="py-6 text-sm text-ink-secondary">Belum ada backup.</p>
            ) : null}
            <div className="divide-y divide-slate-200">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-semibold text-ink">
                        {item.backupId ?? item.id}
                      </p>
                      <span className="border border-slate-300 px-2 py-0.5 text-[11px] text-ink-secondary">
                        {backupStatusLabel(item.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">
                      {new Date(item.createdAt).toLocaleString('id-ID')} ·{' '}
                      {formatBytes(item.bundleBytes)}
                    </p>
                    {item.failureCode ? (
                      <p className="mt-1 text-xs text-red-700">Kode: {item.failureCode}</p>
                    ) : null}
                    {item.bundleSha256 ? (
                      <p className="mt-1 break-all font-mono text-[10px] text-ink-muted">
                        SHA-256: {item.bundleSha256}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={item.status !== 'SUCCEEDED' || downloading !== null}
                      onClick={() => {
                        setDownloadTarget(item.id);
                        setDownloadReason('');
                        setDownloadMfa('');
                        setError(null);
                      }}
                      className="min-h-9 border border-slate-300 px-3 text-xs font-semibold text-ink disabled:opacity-40"
                    >
                      {downloading === item.id ? 'Menyiapkan…' : 'Unduh file'}
                    </button>
                    {item.status === 'QUARANTINED' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBackupRecoveryTarget(item);
                          setBackupRecoveryReason('');
                          setBackupRecoveryMfa('');
                        }}
                        className="min-h-9 border border-amber-700 px-3 text-xs font-semibold text-amber-900"
                      >
                        Pulihkan maintenance
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section>
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-lg font-semibold text-ink">Riwayat pemeriksaan restore</h2>
            </div>
            {!loading && restoreItems.length === 0 ? (
              <p className="py-6 text-sm text-ink-secondary">
                Belum ada file restore yang diperiksa.
              </p>
            ) : null}
            <div className="divide-y divide-slate-200">
              {restoreItems.map((item) => (
                <article key={item.id} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-xs font-semibold text-ink">
                      {item.backupId ?? item.id}
                    </p>
                    <span className="border border-slate-300 px-2 py-0.5 text-[11px] text-ink-secondary">
                      {restoreStatusLabel(item.status)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted">
                    {new Date(item.createdAt).toLocaleString('id-ID')} ·{' '}
                    {formatBytes(item.bundleBytes)} · App {item.applicationVersion ?? '—'} · Schema{' '}
                    {item.schemaVersion ?? '—'}
                  </p>
                  {!item.restoreAvailable && item.restoreUnavailableReason ? (
                    <p className="text-xs text-amber-800">
                      Restore belum tersedia: {item.restoreUnavailableReason}
                    </p>
                  ) : null}
                  {item.failureCode ? (
                    <p className="text-xs text-red-700">Kode: {item.failureCode}</p>
                  ) : null}
                  {(item.status === 'VERIFIED' ||
                    (item.status === 'FAILED' &&
                      item.failureCode === 'SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP')) &&
                  item.restoreAvailable ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmTarget(item);
                        setConfirmReason('');
                        setConfirmText('');
                        setConfirmMfa('');
                      }}
                      className="min-h-9 bg-brand-700 px-3 text-xs font-semibold text-white"
                    >
                      {item.status === 'FAILED'
                        ? 'Tinjau dan konfirmasi ulang'
                        : 'Tinjau dan konfirmasi restore'}
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          </section>

          {downloadTarget ? (
            <form
              onSubmit={downloadBackup}
              className="space-y-3 border border-slate-300 bg-white p-4"
            >
              <h2 className="font-semibold text-ink">Konfirmasi unduh backup</h2>
              <label className="block text-xs font-medium text-ink-secondary">
                Alasan unduh (8–240 karakter)
                <textarea
                  value={downloadReason}
                  onChange={(event) => setDownloadReason(event.target.value)}
                  minLength={8}
                  maxLength={240}
                  required
                  rows={2}
                  className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Kode MFA
                <input
                  value={downloadMfa}
                  onChange={(event) => setDownloadMfa(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={
                    downloading !== null || downloadReason.trim().length < 8 || !downloadMfa.trim()
                  }
                  className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Konfirmasi unduh
                </button>
                <button
                  type="button"
                  onClick={() => setDownloadTarget(null)}
                  disabled={downloading !== null}
                  className="min-h-10 border border-slate-300 px-4 text-sm text-ink"
                >
                  Batal
                </button>
              </div>
            </form>
          ) : null}

          {backupRecoveryTarget ? (
            <form
              onSubmit={recoverBackup}
              className="space-y-3 border border-amber-300 bg-amber-50/50 p-4"
            >
              <h2 className="font-semibold text-ink">Pulihkan maintenance backup</h2>
              <p className="text-sm leading-6 text-ink-secondary">
                Gunakan setelah proses backup terputus. Backend akan memverifikasi file yang sudah
                terbentuk, memulihkan worker, lalu membuka akses aplikasi.
              </p>
              <label className="block text-xs font-medium text-ink-secondary">
                Alasan pemulihan (8–240 karakter)
                <textarea
                  value={backupRecoveryReason}
                  onChange={(event) => setBackupRecoveryReason(event.target.value)}
                  minLength={8}
                  maxLength={240}
                  required
                  rows={2}
                  className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Kode MFA
                <input
                  value={backupRecoveryMfa}
                  onChange={(event) => setBackupRecoveryMfa(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={
                    recoveringBackup ||
                    backupRecoveryReason.trim().length < 8 ||
                    !backupRecoveryMfa.trim()
                  }
                  className="min-h-10 bg-amber-800 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {recoveringBackup ? 'Memulihkan…' : 'Pulihkan dan buka sistem'}
                </button>
                <button
                  type="button"
                  onClick={() => setBackupRecoveryTarget(null)}
                  disabled={recoveringBackup}
                  className="min-h-10 border border-slate-300 px-4 text-sm text-ink"
                >
                  Batal
                </button>
              </div>
            </form>
          ) : null}

          {confirmTarget ? (
            <form
              onSubmit={confirmRestore}
              className="space-y-3 border border-amber-300 bg-amber-50/50 p-5"
            >
              <h2 className="font-semibold text-ink">Konfirmasi pemulihan sistem</h2>
              <p className="text-sm leading-6 text-ink-secondary">
                Data yang dibuat setelah waktu backup dapat hilang. Backend akan membuat safety
                backup kondisi saat ini, memulihkan database dan media ke staging, lalu menahan
                sistem sampai pemeriksaan Owner selesai.
              </p>
              <label className="block text-xs font-medium text-ink-secondary">
                Alasan restore (8–240 karakter)
                <textarea
                  value={confirmReason}
                  onChange={(event) => setConfirmReason(event.target.value)}
                  minLength={8}
                  maxLength={240}
                  required
                  rows={2}
                  className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Ketik tepat: RESTORE {confirmTarget.backupId}
                <input
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value)}
                  required
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Kode MFA
                <input
                  value={confirmMfa}
                  onChange={(event) => setConfirmMfa(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={
                    saving ||
                    confirmReason.trim().length < 8 ||
                    confirmText.trim() !== 'RESTORE ' + confirmTarget.backupId ||
                    !confirmMfa.trim()
                  }
                  className="min-h-10 bg-amber-800 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving ? 'Mengonfirmasi…' : 'Mulai pemulihan'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmTarget(null)}
                  disabled={saving}
                  className="min-h-10 border border-slate-300 px-4 text-sm text-ink"
                >
                  Batal
                </button>
              </div>
            </form>
          ) : null}
        </>
      )}
    </div>
  );
}
