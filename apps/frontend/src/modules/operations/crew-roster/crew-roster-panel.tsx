'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';
import { fetchAllActiveCrewProfiles, type CrewProfileOption } from './crew-roster-data';

type RosterEntry = {
  id: string;
  departureId: string;
  crewProfileId: string;
  crewName: string;
  roleLabel: string;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};

type Props = { departureId: string };

function safeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Akun ini tidak memiliki izin untuk tindakan tersebut.';
    if (
      error.code === 'CREW_ROSTER_ENTRY_ALREADY_EXISTS' ||
      error.code === 'CREW_ROSTER_ROLE_ALREADY_EXISTS'
    ) {
      return 'Kru tersebut sudah memiliki peran yang sama pada Departure ini.';
    }
    if (error.code === 'CREW_ROSTER_VERSION_CONFLICT') {
      return 'Roster berubah di tempat lain. Muat ulang data sebelum menyimpan.';
    }
    if (error.code === 'CREW_NOT_ASSIGNABLE') {
      return 'Hanya CrewProfile aktif yang dapat ditambahkan ke roster.';
    }
    return 'Permintaan roster belum berhasil. Muat ulang data lalu coba kembali.';
  }
  return 'Koneksi ke server gagal. Periksa jaringan lalu coba kembali.';
}

export function CrewRosterPanel({ departureId }: Props) {
  const session = useAuthSession();
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canReadRoster = ownerBypass || session.permissions.includes('operations.crew.roster.read');
  const canManageRoster =
    ownerBypass || session.permissions.includes('operations.crew.roster.manage');
  const canReadCrew = ownerBypass || session.permissions.includes('crew.read');
  const canManageCrew = ownerBypass || session.permissions.includes('crew.manage');
  const [entries, setEntries] = useState<RosterEntry[]>([]);
  const [profiles, setProfiles] = useState<CrewProfileOption[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState('');
  const [roleLabel, setRoleLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileBio, setNewProfileBio] = useState('');
  const [editing, setEditing] = useState<RosterEntry | null>(null);
  const [editRoleLabel, setEditRoleLabel] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!canReadRoster) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const roster = await apiRequest<RosterEntry[]>(
        `/admin/operations/departures/${encodeURIComponent(departureId)}/crew-roster`,
      );
      setEntries(roster);

      if (canReadCrew) {
        const activeProfiles = await fetchAllActiveCrewProfiles((offset, limit) =>
          apiRequest<CrewProfileOption[]>(
            `/admin/crew?status=ACTIVE&limit=${limit}&offset=${offset}`,
          ),
        );
        setProfiles(activeProfiles);
      } else {
        setProfiles([]);
      }
    } catch (cause) {
      setError(safeError(cause));
    } finally {
      setLoading(false);
    }
  }, [canReadCrew, canReadRoster, departureId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedRole = roleLabel.trim();
    if (!canManageRoster || !canReadCrew || !selectedProfileId || !normalizedRole) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        `/admin/operations/departures/${encodeURIComponent(departureId)}/crew-roster`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            crewProfileId: selectedProfileId,
            roleLabel: normalizedRole,
            notes: notes.trim() || null,
          }),
        },
      );
      setRoleLabel('');
      setNotes('');
      setNotice('Kru berhasil ditambahkan ke roster Departure.');
      await load();
    } catch (cause) {
      setError(safeError(cause));
    } finally {
      setSaving(false);
    }
  }

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedName = newProfileName.trim();
    if (!canManageCrew || !canReadCrew || !normalizedName) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const created = await apiRequest<{ id: string }>('/admin/crew', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          fullName: normalizedName,
          publicBio: newProfileBio.trim() || null,
        }),
      });
      setNewProfileName('');
      setNewProfileBio('');
      setSelectedProfileId(created.id);
      setNotice(
        'CrewProfile aktif berhasil dibuat. Lanjutkan dengan menambahkannya ke roster Departure.',
      );
      await load();
      setSelectedProfileId(created.id);
    } catch (cause) {
      setError(safeError(cause));
    } finally {
      setSaving(false);
    }
  }

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageRoster || !editing) return;
    const normalizedRole = editRoleLabel.trim();
    if (!normalizedRole) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        `/admin/operations/departures/${encodeURIComponent(departureId)}/crew-roster/${encodeURIComponent(editing.id)}`,
        {
          method: 'PUT',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            roleLabel: normalizedRole,
            notes: editNotes.trim() || null,
            expectedVersion: editing.version,
          }),
        },
      );
      setEditing(null);
      setNotice('Peran dan catatan roster berhasil diperbarui.');
      await load();
    } catch (cause) {
      setError(safeError(cause));
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(entry: RosterEntry) {
    if (!canManageRoster || saving) return;
    if (!window.confirm(`Hapus ${entry.crewName} (${entry.roleLabel}) dari roster Departure ini?`))
      return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(
        `/admin/operations/departures/${encodeURIComponent(departureId)}/crew-roster/${encodeURIComponent(entry.id)}`,
        { method: 'DELETE', headers: { 'Idempotency-Key': crypto.randomUUID() } },
      );
      if (editing?.id === entry.id) setEditing(null);
      setNotice('Kru berhasil dihapus dari roster Departure.');
      await load();
    } catch (cause) {
      setError(safeError(cause));
    } finally {
      setSaving(false);
    }
  }

  function beginEdit(entry: RosterEntry) {
    setEditing(entry);
    setEditRoleLabel(entry.roleLabel);
    setEditNotes(entry.notes ?? '');
    setError('');
    setNotice('');
  }

  return (
    <section
      className="space-y-4 border border-slate-300 bg-white p-4 sm:p-5"
      aria-labelledby="crew-roster-heading"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-forest">OPERASIONAL</p>
          <h3 id="crew-roster-heading" className="mt-1 font-editorial text-2xl text-ink">
            Roster kru Departure
          </h3>
          <p className="mt-1 text-sm leading-6 text-ink-secondary">
            Catat kru dan perannya untuk Departure ini. Konfirmasi kehadiran tetap dilakukan di luar
            aplikasi.
          </p>
        </div>
        {canReadRoster ? (
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || saving}
            className="min-h-9 border border-slate-300 px-3 text-xs font-medium text-ink disabled:opacity-50"
          >
            Muat ulang roster
          </button>
        ) : null}
      </header>

      {error ? (
        <p
          role="alert"
          className="border-l-2 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="border-l-2 border-forest bg-forest/5 px-3 py-2 text-sm text-forest"
        >
          {notice}
        </p>
      ) : null}

      {!canReadRoster ? (
        <p className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Membaca roster memerlukan izin operations.crew.roster.read.
        </p>
      ) : loading ? (
        <p role="status" className="py-3 text-sm text-ink-secondary">
          Memuat roster kru…
        </p>
      ) : entries.length === 0 ? (
        <p className="border-y border-slate-200 py-4 text-sm text-ink-secondary">
          Belum ada kru yang ditambahkan ke Departure ini.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{entry.crewName}</p>
                <p className="mt-1 text-xs text-ink-secondary">{entry.roleLabel}</p>
                {entry.notes ? (
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-ink-muted">
                    {entry.notes}
                  </p>
                ) : null}
              </div>
              {canManageRoster ? (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => beginEdit(entry)}
                    className="min-h-9 border border-slate-300 px-3 text-xs font-medium text-ink disabled:opacity-50"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void removeEntry(entry)}
                    className="min-h-9 border border-red-300 px-3 text-xs font-medium text-red-800 disabled:opacity-50"
                  >
                    Hapus
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {editing && canManageRoster ? (
        <form
          onSubmit={(event) => void saveEntry(event)}
          className="space-y-3 border border-slate-200 bg-surface p-3"
        >
          <h4 className="text-sm font-semibold text-ink">Ubah roster: {editing.crewName}</h4>
          <label className="block text-xs font-medium text-ink-secondary">
            Peran (1–80 karakter)
            <input
              required
              minLength={1}
              maxLength={80}
              value={editRoleLabel}
              onChange={(event) => setEditRoleLabel(event.target.value)}
              className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
            />
          </label>
          <label className="block text-xs font-medium text-ink-secondary">
            Catatan operasional (maks. 2000 karakter)
            <textarea
              maxLength={2000}
              rows={3}
              value={editNotes}
              onChange={(event) => setEditNotes(event.target.value)}
              className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving || !editRoleLabel.trim()}
              className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(null)}
              className="min-h-10 border border-slate-300 px-4 text-sm text-ink"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {canManageRoster ? (
        canReadCrew ? (
          <form
            onSubmit={(event) => void createEntry(event)}
            className="space-y-3 border-t border-slate-200 pt-4"
          >
            <h4 className="text-sm font-semibold text-ink">Tambahkan kru</h4>
            {profiles.length === 0 ? (
              <p className="text-xs text-ink-muted">
                Belum ada CrewProfile aktif. Buat atau aktifkan profil kru pada pengelolaan
                CrewProfile sebelum menambahkannya ke roster.
              </p>
            ) : null}
            <label className="block text-xs font-medium text-ink-secondary">
              CrewProfile aktif
              <select
                required
                value={selectedProfileId}
                onChange={(event) => setSelectedProfileId(event.target.value)}
                disabled={saving || profiles.length === 0}
                className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
              >
                <option value="">Pilih kru</option>
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-ink-secondary">
              Peran (1–80 karakter)
              <input
                required
                minLength={1}
                maxLength={80}
                value={roleLabel}
                onChange={(event) => setRoleLabel(event.target.value)}
                disabled={saving}
                className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-ink-secondary">
              Catatan operasional (maks. 2000 karakter)
              <textarea
                maxLength={2000}
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                disabled={saving}
                className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </label>
            <button
              type="submit"
              disabled={saving || !selectedProfileId || !roleLabel.trim() || profiles.length === 0}
              className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? 'Menyimpan…' : 'Tambahkan ke roster'}
            </button>
          </form>
        ) : (
          <p className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Izin pengelolaan roster aktif. Menambahkan kru memerlukan izin crew.read untuk memilih
            CrewProfile aktif; entri yang sudah ada tetap dapat diubah atau dihapus.
          </p>
        )
      ) : !loading ? (
        <p className="text-xs text-ink-muted">
          Roster hanya dapat diubah oleh Admin dengan izin pengelolaan roster.
        </p>
      ) : null}

      {canReadRoster && canManageCrew && canReadCrew ? (
        <details className="border-t border-slate-200 pt-3">
          <summary className="cursor-pointer text-sm font-semibold text-forest">
            Buat CrewProfile aktif
          </summary>
          <form onSubmit={(event) => void createProfile(event)} className="mt-3 space-y-3">
            <p className="text-xs leading-5 text-ink-muted">
              CrewProfile adalah data kru operasional, terpisah dari profil tim publik dan akun
              login Admin.
            </p>
            <label className="block text-xs font-medium text-ink-secondary">
              Nama kru
              <input
                required
                minLength={1}
                maxLength={180}
                value={newProfileName}
                onChange={(event) => setNewProfileName(event.target.value)}
                disabled={saving}
                className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"
              />
            </label>
            <label className="block text-xs font-medium text-ink-secondary">
              Bio operasional (opsional, maks. 10.000 karakter)
              <textarea
                maxLength={10000}
                rows={3}
                value={newProfileBio}
                onChange={(event) => setNewProfileBio(event.target.value)}
                disabled={saving}
                className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </label>
            <button
              type="submit"
              disabled={saving || !newProfileName.trim()}
              className="min-h-10 border border-forest px-4 text-sm font-semibold text-forest disabled:opacity-50"
            >
              {saving ? 'Menyimpan…' : 'Buat CrewProfile'}
            </button>
          </form>
        </details>
      ) : null}
    </section>
  );
}
