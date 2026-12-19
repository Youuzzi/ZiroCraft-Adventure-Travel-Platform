'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, ClipboardList, Copy } from 'lucide-react';
import Link from 'next/link';
import { buttonStyles } from '@/components/ui/button';

type RequestSummary = {
  destination: string;
  date: string;
  participants: string;
  experience: string;
  meetingPoint: string;
  customerName: string;
  email: string;
  phone: string;
  preferredCrew: string;
  preferences: string;
};

type CrewOption = { slug: string; name: string; roles: string[] };
type PreparedRequest = {
  summary: RequestSummary;
  message: string;
  whatsappHref: string | null;
};

export function PrivateTripRequestForm({
  crewOptions,
  whatsappNumber,
}: {
  crewOptions: CrewOption[];
  whatsappNumber: string | null;
}) {
  const [request, setRequest] = useState<PreparedRequest | null>(null);
  const [copied, setCopied] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const summary = Object.fromEntries(formData.entries()) as RequestSummary;
    const message = [
      'Halo NUN ADVENTURE, saya ingin mengajukan rencana Private Trip.',
      `Destinasi: ${summary.destination}`,
      `Tanggal/periode: ${summary.date}`,
      `Jumlah peserta: ${summary.participants}`,
      `Pengalaman: ${summary.experience}`,
      `Meeting point: ${summary.meetingPoint || 'Belum ditentukan'}`,
      `Nama: ${summary.customerName}`,
      `Email: ${summary.email}`,
      `Telepon: ${summary.phone}`,
      `Preferensi crew: ${summary.preferredCrew || 'Tidak ada'}`,
      `Preferensi dan catatan: ${summary.preferences || 'Tidak ada'}`,
    ].join('\n');
    const whatsappHref = whatsappNumber
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
      : null;
    setRequest({ summary, message, whatsappHref });
  }

  if (request) {
    const rows = [
      ['Destinasi', request.summary.destination],
      ['Periode', request.summary.date],
      ['Peserta', request.summary.participants],
      ['Pengalaman', request.summary.experience],
      ['Meeting point', request.summary.meetingPoint || 'Belum ditentukan'],
      ['Nama', request.summary.customerName],
      ['Email', request.summary.email],
      ['Telepon', request.summary.phone],
      ['Preferensi crew', request.summary.preferredCrew || 'Tidak ada'],
      ['Preferensi dan catatan', request.summary.preferences || 'Tidak ada'],
    ];

    return (
      <section aria-live="polite" className="border border-slate-300 bg-white p-5 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center bg-forest text-white">
            <Check size={19} aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold text-forest">PERMINTAAN PRIVATE TRIP</p>
            <h2 className="mt-2 font-editorial text-3xl text-ink">
              Ringkasan permintaan siap ditinjau.
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
              {request.whatsappHref
                ? 'Tinjau ringkasan ini. Jika sesuai, lanjutkan ke WhatsApp dan tekan kirim untuk meneruskan permintaan kepada NUN ADVENTURE.'
                : 'Nomor WhatsApp resmi belum dikonfigurasi. Ringkasan hanya berada di browser dan dapat disalin untuk diteruskan melalui kanal resmi.'}{' '}
              Ini adalah permintaan konsultasi, belum merupakan booking atau konfirmasi perjalanan.
            </p>
          </div>
        </div>

        <dl className="mt-7 grid gap-x-8 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="border-t border-slate-200 py-3">
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          {request.whatsappHref ? (
            <a
              href={request.whatsappHref}
              target="_blank"
              rel="noreferrer"
              className={buttonStyles()}
            >
              Lanjutkan ke WhatsApp
            </a>
          ) : (
            <button
              type="button"
              className={buttonStyles()}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(request.message);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy size={16} aria-hidden="true" />{' '}
              {copied ? 'Ringkasan tersalin' : 'Salin ringkasan'}
            </button>
          )}
          <button
            type="button"
            className={buttonStyles({ variant: 'secondary' })}
            onClick={() => {
              setRequest(null);
              setCopied(false);
            }}
          >
            Ubah ringkasan
          </button>
          <Link href="/packages/private-trip" className={buttonStyles()}>
            Selesai
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="border border-slate-300 bg-white p-5 sm:p-8">
      <div className="flex items-start gap-4 border-b border-slate-200 pb-5">
        <ClipboardList size={20} className="mt-1 shrink-0 text-forest" aria-hidden="true" />
        <div>
          <p className="text-xs font-semibold text-forest">PERMINTAAN PRIVATE TRIP</p>
          <h2 className="mt-2 font-editorial text-3xl text-ink">Susun rencana perjalanan.</h2>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">
            Isi kebutuhan perjalanan rombongan. Kamu dapat meninjau dan meneruskan ringkasannya
            melalui WhatsApp jika kanal resmi sudah dikonfigurasi.
          </p>
        </div>
      </div>

      <fieldset className="mt-6 grid gap-x-5 gap-y-5 sm:grid-cols-2">
        <legend className="sr-only">Rencana perjalanan</legend>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Destinasi atau area
          <input
            name="destination"
            required
            maxLength={120}
            placeholder="Contoh: Garut atau Gunung Cikuray"
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Tanggal atau periode
          <input
            name="date"
            required
            maxLength={100}
            placeholder="Contoh: 12–14 Juli atau fleksibel"
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Jumlah peserta
          <input
            name="participants"
            required
            type="number"
            min="1"
            max="100"
            defaultValue="2"
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Jenis pengalaman
          <select
            name="experience"
            defaultValue="Belum ditentukan"
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          >
            <option>Belum ditentukan</option>
            <option>Camping</option>
            <option>One Day Trip</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Meeting point
          <input
            name="meetingPoint"
            maxLength={120}
            placeholder="Kota atau titik kumpul pilihan"
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Nama pemohon
          <input
            name="customerName"
            required
            autoComplete="name"
            maxLength={100}
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Email
          <input
            name="email"
            required
            type="email"
            autoComplete="email"
            maxLength={254}
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Nomor telepon
          <input
            name="phone"
            required
            type="tel"
            autoComplete="tel"
            maxLength={32}
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink sm:col-span-2">
          Preferensi crew (opsional)
          <select
            name="preferredCrew"
            defaultValue=""
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          >
            <option value="">Belum ada preferensi</option>
            {crewOptions.map((crew) => (
              <option key={crew.slug} value={`${crew.name} · ${crew.roles.join(', ')}`}>
                {crew.name} · {crew.roles.join(', ')}
              </option>
            ))}
          </select>
          <span className="text-xs font-normal text-ink-muted">
            Preferensi akan menjadi bahan pertimbangan; penugasan mengikuti kebutuhan dan
            ketersediaan tim perjalanan.
          </span>
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink sm:col-span-2">
          Preferensi crew, transportasi, dokumentasi, atau kebutuhan lain
          <textarea
            name="preferences"
            rows={4}
            maxLength={1000}
            placeholder="Preferensi crew adalah permintaan, bukan jaminan penugasan."
            className="resize-y border border-slate-300 bg-surface px-3 py-2 text-sm font-normal leading-6 outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
          <span className="text-xs font-normal text-ink-muted">
            Maksimal 1.000 karakter. Hindari mengirim informasi kesehatan atau data sensitif melalui
            pesan umum.
          </span>
        </label>
      </fieldset>

      <div className="mt-7 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
        <button type="submit" className={buttonStyles()}>
          Tinjau permintaan
        </button>
        <Link href="/packages/private-trip" className={buttonStyles({ variant: 'secondary' })}>
          <ArrowLeft size={15} aria-hidden="true" />
          Kembali
        </Link>
      </div>
    </form>
  );
}
