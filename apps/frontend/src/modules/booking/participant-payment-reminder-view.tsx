'use client';

import { formatIdr } from '@/lib/money';
import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/modules/identity/auth-gate';
import { paymentDeadlineDisplayInstant } from './payment-deadline-display';

type Reminder = {
  participantId: string;
  participantReference: string;
  participantName: string;
  phone: string | null;
  bookingReference: string;
  departureReference: string;
  departureStartsAt: string;
  balanceDueAt: string;
  remainingAmount: string;
  currency: string;
};
type ReminderResponse = {
  data: Reminder[];
  meta: { count: number; truncated: boolean; window: string; timezone: string; requestId: string };
};

function money(value: string) {
  return formatIdr(value) ?? 'Nominal tidak valid';
}
function date(value: string, withTime = false) {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime())
    ? new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        ...(withTime ? { timeStyle: 'short' as const } : {}),
        timeZone: 'Asia/Jakarta',
      }).format(parsed)
    : '—';
}

function deadlineDate(value: string, withTime = false) {
  const displayInstant = paymentDeadlineDisplayInstant(value);
  return date(displayInstant?.toISOString() ?? value, withTime);
}
function whatsAppUrl(phone: string, item: Reminder) {
  const number = phone.replace(/\D/g, '');
  const message = [
    'Halo ' + item.participantName + ',',
    '',
    'Kami dari NUN ADVENTURE ingin mengingatkan bahwa sisa pembayaran perjalanan Anda masih ' +
      money(item.remainingAmount) +
      '.',
    'Booking: ' + item.bookingReference,
    'Keberangkatan: ' + item.departureReference + ' (' + date(item.departureStartsAt) + ')',
    'Batas pelunasan: ' + deadlineDate(item.balanceDueAt, true) + ' WIB (H-3, pukul 23.59 WIB).',
    '',
    'Mohon lakukan pelunasan sebelum batas waktu tersebut. Terima kasih.',
  ].join('\n');
  return 'https://wa.me/' + number + '?text=' + encodeURIComponent(message);
}

export function ParticipantPaymentReminderView() {
  const session = useAuthSession();
  const canRead =
    (session.isOwner && session.mfaEnabled) || session.permissions.includes('participant.pii.read');
  const [items, setItems] = useState<Reminder[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    let active = true;
    apiRequest<ReminderResponse>('/admin/payment-reminders/h3')
      .then((result) => {
        if (!active) return;
        setItems(result.data);
        setTruncated(result.meta.truncated);
      })
      .catch((cause) => {
        if (!active) return;
        setError(
          cause instanceof ApiError
            ? cause.status === 403
              ? 'Akun ini belum memiliki izin participant.pii.read.'
              : 'Daftar pengingat gagal dimuat (' + cause.code + ').'
            : 'Terjadi kendala saat menghubungi backend.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canRead]);

  if (!canRead) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-semibold text-slate-950">Pengingat Pelunasan H-7</h1>
        <p className="mt-2 text-sm text-slate-600">
          Akun ini belum memiliki izin participant.pii.read. Minta Owner memberikan izin khusus bila
          tugas operasional ini diperlukan.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <header>
        <p className="text-sm font-medium text-emerald-800">
          Operasional pembayaran · Asia/Jakarta
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
          Pengingat Pelunasan H-7
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Daftar peserta DP yang masih memiliki sisa pembayaran dan sedang berada pada jendela H-7
          sampai H-3. Admin menghubungi peserta secara manual melalui WhatsApp; sistem tidak
          mengirim pesan otomatis.
        </p>
      </header>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        <strong>Batas pembayaran:</strong> pelunasan normal paling lambat H-3 pukul 23.59 WIB. Mulai
        H-2 pukul 00.00 WIB, peserta yang belum lunas otomatis berstatus FORFEITED dan satu slotnya
        dilepas. Tidak ada aktivasi ulang atau pembayaran manual setelah FORFEITED.
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      {truncated ? (
        <p
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          Daftar dibatasi sampai 1.000 peserta. Periksa hasil ini bersama filter operasional
          Departure bila jumlahnya besar.
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">Peserta yang perlu diingatkan</h2>
        <span className="text-sm tabular-nums text-slate-600">
          {items.length.toLocaleString('id-ID')} peserta
        </span>
      </div>
      {loading ? (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"
        >
          Memuat daftar pengingat…
        </div>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Tidak ada peserta DP dengan sisa pembayaran pada jendela H-7 sampai H-3 saat ini.
        </div>
      ) : null}
      {!loading && items.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Peserta</th>
                <th className="px-4 py-3 font-semibold">Booking / Departure</th>
                <th className="px-4 py-3 font-semibold">Sisa pembayaran</th>
                <th className="px-4 py-3 font-semibold">Deadline H-3</th>
                <th className="px-4 py-3 font-semibold">Kontak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.participantId} className="align-top">
                  <td className="px-4 py-4">
                    <p className="font-medium text-slate-900">{item.participantName}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.participantReference}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-medium text-slate-900">{item.bookingReference}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {item.departureReference} · {date(item.departureStartsAt)}
                    </p>
                  </td>
                  <td className="px-4 py-4 font-semibold tabular-nums text-slate-900">
                    {money(item.remainingAmount)}
                  </td>
                  <td className="px-4 py-4 text-slate-700">
                    {deadlineDate(item.balanceDueAt, true)} WIB
                  </td>
                  <td className="px-4 py-4">
                    {item.phone ? (
                      <div className="space-y-2">
                        <p className="font-medium text-slate-800">{item.phone}</p>
                        <a
                          href={whatsAppUrl(item.phone, item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
                        >
                          Buka WhatsApp
                        </a>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">Nomor belum tersedia</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="text-xs leading-5 text-slate-500">
        Setiap pembukaan daftar mencatat AuditEvent per peserta. Nomor kontak hanya ditampilkan pada
        halaman ini kepada Owner atau Admin yang diberi izin khusus; nomor tidak dimasukkan ke
        metadata audit.
      </p>
    </section>
  );
}
