'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';
import { verifyStepUp } from '@/modules/identity/auth';

type Settings = {
  automationEnabled: boolean;
  connectionConfigured: boolean;
  connectionStatus: 'CONFIGURED' | 'NOT_CONFIGURED';
};

type Envelope<T> = { data: T };
type ConnectionTest = { connected: true; displayPhoneNumber: string; verifiedName: string | null };

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'MFA_STEP_UP_REQUIRED' || error.code === 'MFA_CODE_INVALID')
      return 'Kode verifikasi tidak valid atau sudah kedaluwarsa. Masukkan kode baru dari aplikasi autentikator.';
    if (error.status === 403)
      return 'Pengaturan ini hanya dapat dibuka oleh Owner dengan verifikasi MFA aktif.';
    if (error.code === 'WHATSAPP_PROVIDER_NOT_CONFIGURED')
      return 'Koneksi WhatsApp bisnis belum disiapkan. Hubungi tim implementasi untuk membantu menghubungkan akun NUN.';
    if (error.code === 'WHATSAPP_PROVIDER_UNREACHABLE')
      return 'Layanan WhatsApp belum dapat dijangkau. Periksa kembali koneksi dan coba lagi.';
    if (error.code === 'WHATSAPP_PROVIDER_REJECTED')
      return 'Akun atau nomor pengirim belum dapat diverifikasi. Periksa status akun WhatsApp Business NUN.';
    if (error.code === 'WHATSAPP_PHONE_PROFILE_UNAVAILABLE')
      return 'Informasi nomor pengirim belum tersedia pada akun WhatsApp Business.';
    return 'Pengaturan belum berhasil disimpan. Muat ulang halaman dan coba kembali.';
  }
  return 'Koneksi ke server belum berhasil. Periksa jaringan lalu coba kembali.';
}

export function WhatsAppSettingsView() {
  const session = useAuthSession();
  const isOwner = session.isOwner && session.mfaEnabled;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [connectionTestMfaCode, setConnectionTestMfaCode] = useState('');
  const [connectionTest, setConnectionTest] = useState<ConnectionTest | null>(null);
  const [connectionTestSaving, setConnectionTestSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest<Envelope<Settings>>('/admin/whatsapp/settings');
      setSettings(result.data);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOwner) void load();
    else setLoading(false);
  }, [isOwner, load]);

  async function testConnection() {
    if (!isOwner || !settings?.connectionConfigured || connectionTestSaving) return;
    if (!/^\d{6}$/.test(connectionTestMfaCode)) {
      setError('Masukkan kode verifikasi 6 digit dari aplikasi autentikator Owner.');
      return;
    }
    setConnectionTestSaving(true);
    setError('');
    setNotice('');
    try {
      await verifyStepUp(connectionTestMfaCode);
      setConnectionTestMfaCode('');
      const result = await apiRequest<Envelope<ConnectionTest>>(
        '/admin/whatsapp/settings/connection-test',
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      );
      setConnectionTest(result.data);
      setNotice('Koneksi berhasil diperiksa. Nomor pengirim bisnis NUN sudah terhubung.');
    } catch (cause) {
      setConnectionTest(null);
      setError(messageFor(cause));
    } finally {
      setConnectionTestSaving(false);
    }
  }

  async function setAutomation(enabled: boolean) {
    if (!isOwner || !settings || saving || enabled === settings.automationEnabled) return;
    if (enabled && !connectionTest?.connected) {
      setError('Jalankan Uji koneksi terlebih dahulu sebelum mengaktifkan otomatisasi.');
      return;
    }
    if (!/^\d{6}$/.test(mfaCode)) {
      setError('Masukkan kode 6 digit dari aplikasi autentikator Owner untuk mengubah pengaturan.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await verifyStepUp(mfaCode);
      setMfaCode('');
      const result = await apiRequest<Envelope<Settings>>('/admin/whatsapp/settings/automation', {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
      });
      setSettings(result.data);
      setNotice(
        enabled
          ? 'Otomatisasi diaktifkan. Pengiriman otomatis hanya berjalan untuk kejadian baru yang memenuhi aturan.'
          : 'Otomatisasi dimatikan. Koneksi WhatsApp tetap tersimpan dan pesan manual tidak terpengaruh.',
      );
    } catch (cause) {
      const safeMessage = messageFor(cause);
      await load();
      setError(safeMessage);
    } finally {
      setSaving(false);
    }
  }

  if (!isOwner) {
    return (
      <section className="max-w-3xl space-y-3">
        <h1 className="text-2xl font-semibold text-slate-950">Pengaturan WhatsApp</h1>
        <p
          role="alert"
          className="border-l-2 border-amber-500 bg-amber-50 p-4 text-sm text-amber-950"
        >
          Pengaturan integrasi WhatsApp hanya tersedia untuk Owner dengan verifikasi MFA aktif.
        </p>
      </section>
    );
  }

  return (
    <section className="max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
          Pengaturan Owner
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
          WhatsApp NUN ADVENTURE
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Atur apakah sistem boleh mengirim pesan operasional secara otomatis. Pengaturan ini tidak
          memutus koneksi WhatsApp bisnis.
        </p>
      </header>

      {error ? (
        <p role="alert" className="border-l-2 border-red-600 bg-red-50 p-4 text-sm text-red-900">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          aria-live="polite"
          className="border-l-2 border-emerald-700 bg-emerald-50 p-4 text-sm text-emerald-950"
        >
          {notice}
        </p>
      ) : null}

      {loading ? (
        <p role="status" className="border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Memeriksa pengaturan WhatsApp…
        </p>
      ) : null}

      {!loading && settings ? (
        <>
          <article className="border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <h2 className="text-lg font-semibold text-slate-950">Kesiapan koneksi bisnis</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {connectionTest?.connected
                    ? 'Koneksi berhasil diverifikasi. Nomor pengirim: ' +
                      connectionTest.displayPhoneNumber +
                      (connectionTest.verifiedName
                        ? ' · Nama bisnis: ' + connectionTest.verifiedName
                        : '')
                    : settings.connectionConfigured
                      ? 'Konfigurasi tersedia. Jalankan uji koneksi untuk memastikan akun bisnis dan nomor pengirim benar-benar dapat digunakan.'
                      : 'Akun WhatsApp Business NUN dan nomor pengirim belum disambungkan. Tim implementasi dapat membantu menyiapkannya.'}
                </p>
              </div>
              <span
                className={
                  connectionTest?.connected
                    ? 'border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800'
                    : settings.connectionConfigured
                      ? 'border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700'
                      : 'border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900'
                }
              >
                {connectionTest?.connected
                  ? 'Terhubung'
                  : settings.connectionConfigured
                    ? 'Perlu diuji'
                    : 'Belum disiapkan'}
              </span>
            </div>
            <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
              Nomor yang tampil setelah uji koneksi berasal dari akun WhatsApp Business NUN yang
              telah diverifikasi, bukan nomor pribadi Admin. Halaman ini tidak meminta atau
              menampilkan kode rahasia.
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block min-w-[220px] flex-1 text-xs font-medium text-slate-700">
                Kode verifikasi Owner
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={connectionTestMfaCode}
                  onChange={(event) =>
                    setConnectionTestMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="6 digit"
                  className="mt-1 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm tracking-[0.2em] text-slate-950"
                />
              </label>
              <button
                type="button"
                disabled={
                  !settings.connectionConfigured ||
                  connectionTestSaving ||
                  !/^\d{6}$/.test(connectionTestMfaCode)
                }
                onClick={() => void testConnection()}
                className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {connectionTestSaving ? 'Memeriksa…' : 'Uji koneksi'}
              </button>
            </div>
          </article>

          <article className="border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">Otomatisasi pesan</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                  Saat OFF, sistem tidak menjalankan pengiriman otomatis baru. Koneksi bisnis dan
                  kredensial tetap tersimpan. Pesan yang dikirim Admin secara manual tidak diubah
                  oleh sakelar ini.
                </p>
              </div>
              <span
                className={
                  settings.automationEnabled
                    ? 'border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800'
                    : 'border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700'
                }
              >
                {settings.automationEnabled ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </div>
            <label className="mt-5 block max-w-xs text-xs font-medium text-slate-700">
              Kode verifikasi Owner
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 digit"
                className="mt-1 min-h-11 w-full border border-slate-300 bg-white px-3 text-sm tracking-[0.25em] text-slate-950"
              />
              <span className="mt-1 block font-normal text-slate-500">
                Masukkan kode dari aplikasi autentikator setiap kali status otomatisasi diubah.
              </span>
            </label>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={
                  saving ||
                  loading ||
                  settings.automationEnabled ||
                  !settings.connectionConfigured ||
                  !connectionTest?.connected ||
                  !/^\d{6}$/.test(mfaCode)
                }
                onClick={() => void setAutomation(true)}
                className="min-h-11 bg-forest px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving && !settings.automationEnabled ? 'Menyimpan…' : 'Aktifkan otomatisasi'}
              </button>
              <button
                type="button"
                disabled={
                  saving || loading || !settings.automationEnabled || !/^\d{6}$/.test(mfaCode)
                }
                onClick={() => void setAutomation(false)}
                className="min-h-11 border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving && settings.automationEnabled ? 'Menyimpan…' : 'Matikan otomatisasi'}
              </button>
            </div>
            {!settings.connectionConfigured ? (
              <p className="mt-3 text-xs leading-5 text-amber-900">
                Otomatisasi belum dapat diaktifkan sebelum koneksi bisnis disiapkan.
              </p>
            ) : null}
          </article>

          <article className="border border-slate-200 bg-slate-50 p-5">
            <h2 className="font-semibold text-slate-950">Apa yang perlu disiapkan?</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
              <li>
                Siapkan akun WhatsApp Business milik NUN dan nomor pengirim yang telah diverifikasi.
              </li>
              <li>
                Tim implementasi menghubungkan akun tersebut ke instalasi NUN. Owner tidak perlu
                menyalin kode rahasia ke CMS.
              </li>
              <li>
                Masukkan kode verifikasi Owner dan tekan Uji koneksi untuk memastikan nomor bisnis
                yang terhubung.
              </li>
              <li>
                Pastikan pesan yang akan digunakan sudah disetujui sebelum Owner mengaktifkan
                otomatisasi.
              </li>
            </ol>
          </article>
        </>
      ) : null}
      <p className="text-xs leading-5 text-slate-500">
        Pengubahan status dicatat dalam riwayat audit. Otomatisasi secara bawaan NONAKTIF sampai
        Owner mengaktifkannya.
      </p>
    </section>
  );
}
