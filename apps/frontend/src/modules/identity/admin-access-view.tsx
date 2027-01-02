'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';
import { verifyStepUp } from '@/modules/identity/auth';

type AdminUser = {
  userId: string;
  email: string;
  displayName: string;
  status: string;
  createdAt: string;
  activePermissionCount: number;
};
type PermissionDefinition = { code: string; description: string | null; grantable: boolean };
type UserPermission = {
  code: string;
  description: string | null;
  grantable: boolean;
  granted: boolean;
  grantId?: string;
  grantedAt?: string;
  grantedByUserId?: string;
};
type UserPermissionResponse = { userId: string; status: string; permissions: UserPermission[] };
type PendingChange = { code: string; grant: boolean };
type PendingInvitationAction = { userId: string; action: 'resend' | 'revoke' };
type PendingLifecycleAction = {
  userId: string;
  action: 'suspend' | 'disable' | 'reactivate' | 'sessions/revoke-all';
};

export function AdminAccessView() {
  const session = useAuthSession();
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [catalog, setCatalog] = useState<PermissionDefinition[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [assignments, setAssignments] = useState<UserPermission[]>([]);
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [reason, setReason] = useState('');
  const [stepUpCode, setStepUpCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDisplayName, setInviteDisplayName] = useState('');
  const [inviteReason, setInviteReason] = useState('');
  const [invitePermissionCodes, setInvitePermissionCodes] = useState<string[]>([]);
  const [inviteStepUpCode, setInviteStepUpCode] = useState('');
  const [inviteSaving, setInviteSaving] = useState(false);
  const [pendingInvitationAction, setPendingInvitationAction] =
    useState<PendingInvitationAction | null>(null);
  const [invitationActionReason, setInvitationActionReason] = useState('');
  const [invitationActionStepUpCode, setInvitationActionStepUpCode] = useState('');
  const [invitationActionSaving, setInvitationActionSaving] = useState(false);
  const [pendingLifecycleAction, setPendingLifecycleAction] =
    useState<PendingLifecycleAction | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState('');
  const [lifecycleStepUpCode, setLifecycleStepUpCode] = useState('');
  const [lifecycleSaving, setLifecycleSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest<{ data: AdminUser[] }>('/admin/users'),
      apiRequest<PermissionDefinition[]>('/admin/permissions'),
    ])
      .then(([userResult, permissionResult]) => {
        if (!active) return;
        setAdmins(userResult.data);
        setCatalog(permissionResult);
        setSelectedUserId((current) => current || userResult.data[0]?.userId || '');
      })
      .catch((cause) => {
        if (active) setError(cause instanceof ApiError ? cause.code : 'ADMIN_ACCESS_LOAD_FAILED');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!selectedUserId) {
      setAssignments([]);
      return;
    }
    let active = true;
    apiRequest<UserPermissionResponse>('/admin/users/' + selectedUserId + '/permissions')
      .then((result) => {
        if (active) setAssignments(result.permissions);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof ApiError ? cause.code : 'ADMIN_PERMISSION_READ_FAILED');
      });
    return () => {
      active = false;
    };
  }, [selectedUserId, refresh]);

  const selectedAdmin = admins.find((admin) => admin.userId === selectedUserId) ?? null;
  const canManageLifecycle =
    session.isOwner || session.permissions.includes('identity.user.manage');
  const canRevokeSessions =
    session.isOwner || session.permissions.includes('identity.session.revoke');
  const assignmentMap = useMemo(
    () => new Map(assignments.map((item) => [item.code, item])),
    [assignments],
  );
  const visiblePermissions = useMemo(
    () =>
      catalog.filter(
        (item) =>
          item.code.toLowerCase().includes(search.toLowerCase()) ||
          (item.description ?? '').toLowerCase().includes(search.toLowerCase()),
      ),
    [catalog, search],
  );

  async function saveChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending || !selectedUserId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(stepUpCode.trim());
      const action = pending.grant ? 'grant' : 'revoke';
      await apiRequest(
        '/admin/users/' +
          selectedUserId +
          '/permissions/' +
          encodeURIComponent(pending.code) +
          '/' +
          action,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ reason: reason.trim() }),
        },
      );
      setNotice((pending.grant ? 'Permission diberikan: ' : 'Permission dicabut: ') + pending.code);
      setPending(null);
      setReason('');
      setStepUpCode('');
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'ADMIN_PERMISSION_CHANGE_FAILED');
    } finally {
      setSaving(false);
    }
  }

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteSaving(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(inviteStepUpCode.trim());
      await apiRequest('/admin/users/invitations', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          ...(inviteDisplayName.trim() ? { displayName: inviteDisplayName.trim() } : {}),
          reason: inviteReason.trim(),
          permissionCodes: invitePermissionCodes,
        }),
      });
      setNotice('Undangan staf berhasil dibuat dan masuk antrean pengiriman email.');
      setInviteEmail('');
      setInviteDisplayName('');
      setInviteReason('');
      setInvitePermissionCodes([]);
      setInviteStepUpCode('');
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'IDENTITY_INVITATION_CREATE_FAILED');
    } finally {
      setInviteSaving(false);
    }
  }

  async function saveInvitationAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingInvitationAction) return;
    setInvitationActionSaving(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(invitationActionStepUpCode.trim());
      const suffix = pendingInvitationAction.action === 'resend' ? 'resend' : 'revoke';
      await apiRequest(
        '/admin/users/' + pendingInvitationAction.userId + '/invitations/' + suffix,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ reason: invitationActionReason.trim() }),
        },
      );
      setNotice(
        pendingInvitationAction.action === 'resend'
          ? 'Undangan baru masuk antrean pengiriman email.'
          : 'Undangan berhasil dibatalkan.',
      );
      setPendingInvitationAction(null);
      setInvitationActionReason('');
      setInvitationActionStepUpCode('');
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'IDENTITY_INVITATION_ACTION_FAILED');
    } finally {
      setInvitationActionSaving(false);
    }
  }

  async function saveLifecycleAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingLifecycleAction) return;
    setLifecycleSaving(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(lifecycleStepUpCode.trim());
      await apiRequest(
        '/admin/users/' + pendingLifecycleAction.userId + '/' + pendingLifecycleAction.action,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({ reason: lifecycleReason.trim() }),
        },
      );
      const label = {
        suspend: 'Akun Admin ditangguhkan.',
        disable: 'Akun Admin dinonaktifkan.',
        reactivate: 'Akun Admin diaktifkan kembali.',
        'sessions/revoke-all': 'Semua sesi akun Admin telah dicabut.',
      }[pendingLifecycleAction.action];
      setNotice(label);
      setPendingLifecycleAction(null);
      setLifecycleReason('');
      setLifecycleStepUpCode('');
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'IDENTITY_USER_LIFECYCLE_FAILED');
    } finally {
      setLifecycleSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Identitas · Otorisasi</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Hak akses Admin</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Setiap akun Admin memiliki permission sendiri. Owner dapat memberikan akses operasional
          sesuai kebutuhan. Akses Finance dibatasi pada ringkasan, laporan, dan ekspor; perubahan
          hanya dilakukan Owner dan tercatat di Audit Log.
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
      {loading ? (
        <p role="status" className="py-8 text-sm text-ink-secondary">
          Memuat akun dan permission…
        </p>
      ) : null}

      {!loading ? (
        <>
          <section className="border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="font-semibold text-ink">Undang anggota tim</h2>
            <p className="mt-1 text-xs leading-5 text-ink-secondary">
              Buat akun Admin baru. Tautan aktivasi dikirim ke email; undangan hanya dapat digunakan
              satu kali.
            </p>
            <form onSubmit={createInvitation} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-ink-secondary">
                Email
                <input
                  type="email"
                  required
                  maxLength={320}
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  autoComplete="email"
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                  placeholder="staf@contoh.com"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary">
                Nama (opsional)
                <input
                  maxLength={160}
                  value={inviteDisplayName}
                  onChange={(event) => setInviteDisplayName(event.target.value)}
                  autoComplete="name"
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                  placeholder="Nama anggota tim"
                />
              </label>
              <label className="block text-xs font-medium text-ink-secondary sm:col-span-2">
                Alasan undangan (8–240 karakter)
                <textarea
                  required
                  minLength={8}
                  maxLength={240}
                  rows={2}
                  value={inviteReason}
                  onChange={(event) => setInviteReason(event.target.value)}
                  className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                  placeholder="Contoh: Penambahan staf operasional."
                />
              </label>
              <fieldset className="border border-slate-200 p-3 sm:col-span-2">
                <legend className="px-1 text-xs font-semibold text-ink">
                  Permission awal Admin (opsional)
                </legend>
                <p className="mb-3 text-xs leading-5 text-ink-secondary">
                  Jika belum dipilih, akun Admin mulai tanpa akses operasional tambahan. Owner dapat
                  mengatur permission lagi setelah akun aktif.
                </p>
                <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
                  {catalog
                    .filter((permission) => permission.grantable)
                    .map((permission) => (
                      <label
                        key={permission.code}
                        className="flex items-start gap-2 border-b border-slate-100 px-1 py-2 text-xs text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={invitePermissionCodes.includes(permission.code)}
                          onChange={(event) =>
                            setInvitePermissionCodes((current) =>
                              event.target.checked
                                ? [...current, permission.code]
                                : current.filter((code) => code !== permission.code),
                            )
                          }
                          className="mt-0.5"
                        />
                        <span className="min-w-0">
                          <span className="block font-medium">{permission.code}</span>
                          {permission.description ? (
                            <span className="mt-0.5 block text-ink-secondary">
                              {permission.description}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    ))}
                </div>
                <p className="mt-2 text-[11px] text-ink-muted">
                  Dipilih: {invitePermissionCodes.length} permission.
                </p>
              </fieldset>
              <label className="block text-xs font-medium text-ink-secondary">
                Konfirmasi MFA Owner
                <input
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={inviteStepUpCode}
                  onChange={(event) =>
                    setInviteStepUpCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                  placeholder="Kode authenticator"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={
                    inviteSaving || inviteReason.trim().length < 8 || !inviteStepUpCode.trim()
                  }
                  className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {inviteSaving ? 'Mengirim…' : 'Kirim undangan'}
                </button>
              </div>
            </form>
          </section>
          <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
            <aside className="border-y border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-200 py-3">
                <h2 className="font-semibold text-ink">Akun Admin</h2>
                <span className="text-xs text-ink-muted">{admins.length} akun</span>
              </div>
              {admins.length === 0 ? (
                <p className="py-6 text-sm text-ink-secondary">Belum ada akun Admin.</p>
              ) : null}
              <ul className="divide-y divide-slate-200">
                {admins.map((admin) => (
                  <li key={admin.userId} className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserId(admin.userId);
                        setPending(null);
                        setError(null);
                      }}
                      aria-current={selectedUserId === admin.userId ? 'true' : undefined}
                      className={
                        'w-full px-3 py-2 text-left ' +
                        (selectedUserId === admin.userId ? 'bg-brand-50' : 'hover:bg-slate-50')
                      }
                    >
                      <span className="block text-sm font-semibold text-ink">
                        {admin.displayName}
                      </span>
                      <span className="mt-1 block truncate text-xs text-ink-muted">
                        {admin.email}
                      </span>
                      <span className="mt-1 block text-[11px] text-ink-secondary">
                        {admin.status} · {admin.activePermissionCount} permission aktif
                      </span>
                    </button>
                    {admin.status === 'INVITED' ? (
                      <div className="flex gap-3 px-3 pb-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingInvitationAction({ userId: admin.userId, action: 'resend' });
                            setInvitationActionReason('');
                            setInvitationActionStepUpCode('');
                            setError(null);
                          }}
                          className="text-[11px] font-semibold text-forest underline underline-offset-2"
                        >
                          Kirim ulang
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingInvitationAction({ userId: admin.userId, action: 'revoke' });
                            setInvitationActionReason('');
                            setInvitationActionStepUpCode('');
                            setError(null);
                          }}
                          className="text-[11px] font-semibold text-red-700 underline underline-offset-2"
                        >
                          Batalkan
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              {pendingInvitationAction ? (
                <form
                  onSubmit={saveInvitationAction}
                  className="space-y-3 border-t border-slate-200 p-3"
                >
                  <h3 className="text-sm font-semibold text-ink">
                    {pendingInvitationAction.action === 'resend'
                      ? 'Kirim ulang undangan'
                      : 'Batalkan undangan'}
                  </h3>
                  <label className="block text-xs font-medium text-ink-secondary">
                    Alasan (8–240 karakter)
                    <textarea
                      required
                      minLength={8}
                      maxLength={240}
                      rows={2}
                      value={invitationActionReason}
                      onChange={(event) => setInvitationActionReason(event.target.value)}
                      className="mt-1.5 w-full border border-slate-300 bg-white px-2 py-2 text-xs text-ink"
                    />
                  </label>
                  <label className="block text-xs font-medium text-ink-secondary">
                    Kode MFA Owner
                    <input
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={invitationActionStepUpCode}
                      onChange={(event) =>
                        setInvitationActionStepUpCode(
                          event.target.value.replace(/\D/g, '').slice(0, 6),
                        )
                      }
                      className="mt-1.5 min-h-9 w-full border border-slate-300 bg-white px-2 text-xs text-ink"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={
                        invitationActionSaving ||
                        invitationActionReason.trim().length < 8 ||
                        !invitationActionStepUpCode.trim()
                      }
                      className="min-h-9 bg-brand-700 px-3 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {invitationActionSaving ? 'Memproses…' : 'Konfirmasi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingInvitationAction(null)}
                      disabled={invitationActionSaving}
                      className="min-h-9 border border-slate-300 px-3 text-xs text-ink"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              ) : null}
            </aside>

            <section className="min-w-0">
              {selectedAdmin ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <h2 className="font-semibold text-ink">{selectedAdmin.displayName}</h2>
                      <p className="mt-1 text-xs text-ink-muted">{selectedAdmin.email}</p>
                    </div>
                    <span className="text-xs text-ink-secondary">
                      {assignments.filter((item) => item.granted).length} permission aktif
                    </span>
                  </div>
                  {selectedAdmin.userId !== session.user.id &&
                  ((canManageLifecycle && ['ACTIVE', 'SUSPENDED'].includes(selectedAdmin.status)) ||
                    (canRevokeSessions &&
                      ['ACTIVE', 'SUSPENDED'].includes(selectedAdmin.status))) ? (
                    <section className="mt-4 border border-slate-200 bg-slate-50 p-4">
                      <h3 className="text-sm font-semibold text-ink">Status dan sesi akun</h3>
                      <p className="mt-1 text-xs leading-5 text-ink-secondary">
                        Tindakan ini hanya tersedia untuk akun Admin lain dan memerlukan alasan
                        serta konfirmasi MFA terbaru.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {canManageLifecycle && selectedAdmin.status === 'ACTIVE' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingLifecycleAction({
                                  userId: selectedAdmin.userId,
                                  action: 'suspend',
                                });
                                setLifecycleReason('');
                                setLifecycleStepUpCode('');
                              }}
                              className="min-h-9 border border-amber-700 px-3 text-xs font-semibold text-amber-900"
                            >
                              Tangguhkan akun
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingLifecycleAction({
                                  userId: selectedAdmin.userId,
                                  action: 'disable',
                                });
                                setLifecycleReason('');
                                setLifecycleStepUpCode('');
                              }}
                              className="min-h-9 border border-red-700 px-3 text-xs font-semibold text-red-800"
                            >
                              Nonaktifkan permanen
                            </button>
                          </>
                        ) : null}
                        {canManageLifecycle && selectedAdmin.status === 'SUSPENDED' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingLifecycleAction({
                                  userId: selectedAdmin.userId,
                                  action: 'reactivate',
                                });
                                setLifecycleReason('');
                                setLifecycleStepUpCode('');
                              }}
                              className="min-h-9 border border-forest px-3 text-xs font-semibold text-forest"
                            >
                              Aktifkan kembali
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingLifecycleAction({
                                  userId: selectedAdmin.userId,
                                  action: 'disable',
                                });
                                setLifecycleReason('');
                                setLifecycleStepUpCode('');
                              }}
                              className="min-h-9 border border-red-700 px-3 text-xs font-semibold text-red-800"
                            >
                              Nonaktifkan permanen
                            </button>
                          </>
                        ) : null}
                        {canRevokeSessions &&
                        ['ACTIVE', 'SUSPENDED'].includes(selectedAdmin.status) ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPendingLifecycleAction({
                                userId: selectedAdmin.userId,
                                action: 'sessions/revoke-all',
                              });
                              setLifecycleReason('');
                              setLifecycleStepUpCode('');
                            }}
                            className="min-h-9 border border-slate-500 px-3 text-xs font-semibold text-slate-800"
                          >
                            Cabut semua sesi
                          </button>
                        ) : null}
                      </div>
                      {pendingLifecycleAction?.userId === selectedAdmin.userId ? (
                        <form
                          onSubmit={saveLifecycleAction}
                          className="mt-4 space-y-3 border-t border-slate-200 pt-4"
                        >
                          <h4 className="text-sm font-semibold text-ink">
                            {pendingLifecycleAction.action === 'suspend'
                              ? 'Tangguhkan akun Admin'
                              : pendingLifecycleAction.action === 'disable'
                                ? 'Nonaktifkan akun Admin secara permanen'
                                : pendingLifecycleAction.action === 'reactivate'
                                  ? 'Aktifkan kembali akun Admin'
                                  : 'Cabut semua sesi akun Admin'}
                          </h4>
                          <label className="block text-xs font-medium text-ink-secondary">
                            Alasan (8–240 karakter)
                            <textarea
                              required
                              minLength={8}
                              maxLength={240}
                              rows={2}
                              value={lifecycleReason}
                              onChange={(event) => setLifecycleReason(event.target.value)}
                              className="mt-1.5 w-full border border-slate-300 bg-white px-2 py-2 text-xs text-ink"
                            />
                          </label>
                          <label className="block text-xs font-medium text-ink-secondary">
                            Kode MFA terbaru
                            <input
                              required
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              pattern="[0-9]{6}"
                              maxLength={6}
                              value={lifecycleStepUpCode}
                              onChange={(event) =>
                                setLifecycleStepUpCode(
                                  event.target.value.replace(/\D/g, '').slice(0, 6),
                                )
                              }
                              className="mt-1.5 min-h-9 w-full border border-slate-300 bg-white px-2 text-xs text-ink"
                            />
                          </label>
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={
                                lifecycleSaving ||
                                lifecycleReason.trim().length < 8 ||
                                lifecycleStepUpCode.length !== 6
                              }
                              className="min-h-9 bg-brand-700 px-3 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              {lifecycleSaving ? 'Memproses…' : 'Konfirmasi tindakan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingLifecycleAction(null)}
                              disabled={lifecycleSaving}
                              className="min-h-9 border border-slate-300 px-3 text-xs text-ink"
                            >
                              Batal
                            </button>
                          </div>
                        </form>
                      ) : null}
                    </section>
                  ) : null}
                  <label className="mt-4 block text-xs font-medium text-ink-secondary">
                    Cari permission
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Cari kode atau keterangan…"
                      className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                    />
                  </label>
                  <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
                    {visiblePermissions.map((permission) => {
                      const granted = assignmentMap.get(permission.code)?.granted ?? false;
                      return (
                        <div
                          key={permission.code}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold text-ink">
                              {permission.code}
                            </p>
                            <p className="mt-1 text-xs leading-5 text-ink-secondary">
                              {permission.description ?? 'Permission operasional.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={!granted && !permission.grantable}
                            onClick={() => {
                              setPending({ code: permission.code, grant: !granted });
                              setReason('');
                              setStepUpCode('');
                              setError(null);
                            }}
                            title={
                              !granted && !permission.grantable
                                ? 'Tidak dapat diberikan kepada Admin berdasarkan kebijakan akses.'
                                : undefined
                            }
                            className={
                              'min-h-9 min-w-24 border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ' +
                              (granted
                                ? 'border-forest bg-forest/5 text-forest'
                                : 'border-slate-300 text-ink-secondary')
                            }
                          >
                            {granted
                              ? 'Aktif · Cabut'
                              : permission.grantable
                                ? 'Tidak aktif · Beri'
                                : 'Tidak tersedia'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {pending ? (
                    <form
                      onSubmit={saveChange}
                      className="mt-5 space-y-3 border border-slate-300 bg-white p-4"
                    >
                      <h3 className="font-semibold text-ink">
                        {pending.grant ? 'Berikan permission' : 'Cabut permission'}
                      </h3>
                      <p className="font-mono text-xs text-ink-secondary">{pending.code}</p>
                      <label className="block text-xs font-medium text-ink-secondary">
                        Alasan (wajib, 8–240 karakter)
                        <textarea
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                          minLength={8}
                          maxLength={240}
                          required
                          rows={2}
                          className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
                        />
                      </label>
                      <label className="block text-xs font-medium text-ink-secondary">
                        Kode MFA untuk konfirmasi
                        <input
                          value={stepUpCode}
                          onChange={(event) => setStepUpCode(event.target.value)}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          required
                          className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={saving || reason.trim().length < 8 || !stepUpCode.trim()}
                          className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {saving ? 'Menyimpan…' : 'Konfirmasi perubahan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPending(null)}
                          disabled={saving}
                          className="min-h-10 border border-slate-300 px-4 text-sm text-ink"
                        >
                          Batal
                        </button>
                      </div>
                    </form>
                  ) : null}
                </>
              ) : (
                <p className="py-8 text-sm text-ink-secondary">
                  Pilih akun Admin untuk melihat permission.
                </p>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
