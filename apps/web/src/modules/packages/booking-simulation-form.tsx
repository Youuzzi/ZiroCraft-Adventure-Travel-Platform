'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, ShieldCheck } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';
import type { TravelPackage } from '@/features/packages/package-model';

type SubmittedBooking = {
  name: string;
  email: string;
  phone: string;
  date: string;
  participants: string;
  addOns: string[];
  paymentPlan: 'DEPOSIT' | 'FULL';
  amountDue: number | null;
};

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);

export function BookingSimulationForm({
  packages,
  initialPackageSlug,
  initialMeetingPointName,
}: {
  packages: TravelPackage[];
  initialPackageSlug?: string;
  initialMeetingPointName?: string;
}) {
  const [packageSlug, setPackageSlug] = useState(initialPackageSlug ?? packages[0]?.slug ?? '');
  const selectedPackage = packages.find((item) => item.slug === packageSlug) ?? packages[0];
  const [meetingPointId, setMeetingPointId] = useState(
    selectedPackage?.meetingPoints.find((point) => point.name === initialMeetingPointName)?.id ??
      selectedPackage?.meetingPoints[0]?.id ??
      '',
  );
  const [participants, setParticipants] = useState(1);
  const [paymentPlan, setPaymentPlan] = useState<'DEPOSIT' | 'FULL'>('DEPOSIT');
  const [submitted, setSubmitted] = useState<SubmittedBooking | null>(null);

  const selectedMeetingPoint = selectedPackage?.meetingPoints.find(
    (point) => point.id === meetingPointId,
  );
  const lineTotal = useMemo(() => {
    if (selectedMeetingPoint?.pricePerPerson == null) return null;
    return selectedMeetingPoint.pricePerPerson * participants;
  }, [participants, selectedMeetingPoint]);
  const amountDue =
    lineTotal === null ? null : paymentPlan === 'DEPOSIT' ? Math.ceil(lineTotal / 2) : lineTotal;

  if (process.env.NEXT_PUBLIC_DATA_MODE === 'api') {
    return (
      <section className="border border-slate-300 bg-white p-5 sm:p-8">
        <p className="text-xs font-semibold text-forest">BOOKING BELUM TERSEDIA</p>
        <h2 className="mt-2 font-editorial text-3xl text-ink">Pemesanan online sedang disiapkan.</h2>
        <p className="mt-3 text-sm leading-6 text-ink-secondary">
          Form simulasi tidak ditampilkan pada mode operasional. Booking akan diaktifkan setelah katalog, jadwal, ketersediaan, dan kontrak pembayaran backend siap.
        </p>
        <Link href="/contact" className={buttonStyles({ className: 'mt-6' })}>Hubungi tim NUN ADVENTURE</Link>
      </section>
    );
  }

  function handlePackageChange(slug: string) {
    setPackageSlug(slug);
    const nextPackage = packages.find((item) => item.slug === slug);
    setMeetingPointId(nextPackage?.meetingPoints[0]?.id ?? '');
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSubmitted({
      name: String(data.get('name') ?? ''),
      email: String(data.get('email') ?? ''),
      phone: String(data.get('phone') ?? ''),
      date: String(data.get('date') ?? ''),
      participants: String(participants),
      addOns: data.getAll('addOns').map(String),
      paymentPlan,
      amountDue,
    });
  }

  if (submitted && selectedPackage) {
    return (
      <section aria-live="polite" className="border border-slate-300 bg-white p-5 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center bg-forest text-white">
            <Check size={19} aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold text-forest">CHECKOUT · PRATINJAU</p>
            <h2 className="mt-2 font-editorial text-3xl text-ink">Periksa ringkasan perjalanan.</h2>
            <p className="mt-2 text-sm leading-6 text-ink-secondary">
              Tidak ada reservasi, pembayaran, atau pengiriman data. Informasi ini hanya tampil
              sementara di browser.
            </p>
          </div>
        </div>
        <dl className="mt-6 grid gap-x-8 sm:grid-cols-2">
          {[
            ['Paket', selectedPackage.name],
            ['Destinasi', selectedPackage.destination.name],
            ['Meeting point', selectedMeetingPoint?.name ?? 'Belum dipilih'],
            ['Tanggal pilihan', submitted.date],
            ['Peserta', submitted.participants],
            [
              'Skema pembayaran',
              submitted.paymentPlan === 'DEPOSIT' ? 'DP 50% · simulasi' : 'Lunas · simulasi',
            ],
            [
              'Perkiraan bayar sekarang',
              submitted.amountDue === null ? 'Belum ditetapkan' : formatRupiah(submitted.amountDue),
            ],
            ['Nama', submitted.name],
            ['Email', submitted.email],
            ['Nomor telepon', submitted.phone],
            ['Add-on', submitted.addOns.length ? submitted.addOns.join(', ') : 'Tidak dipilih'],
            [
              'Total simulasi',
              lineTotal === null ? 'Harga belum tersedia' : formatRupiah(lineTotal),
            ],
          ].map(([label, value]) => (
            <div key={label} className="border-t border-slate-200 py-3">
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className="mt-1 break-words text-sm font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs leading-5 text-ink-muted">
          Total hanya mengalikan harga SAMPLE dengan jumlah peserta. Add-on belum dihitung dan
          seluruh nilai bukan harga resmi.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className={buttonStyles({ variant: 'secondary' })}
            onClick={() => setSubmitted(null)}
          >
            Ubah pilihan
          </button>
          <Link href="/packages" className={buttonStyles()}>
            Selesai
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-[1fr_0.65fr]">
      <div className="border border-slate-300 bg-white p-5 sm:p-8">
        <p className="text-xs font-semibold text-forest">Form booking demo · tidak dikirim</p>
        <h2 className="mt-2 font-editorial text-3xl text-ink">Rencanakan pilihanmu.</h2>

        <fieldset className="mt-6 grid gap-5 sm:grid-cols-2">
          <legend className="sr-only">Pilihan paket dan perjalanan</legend>
          <label className="grid gap-2 text-sm font-medium text-ink sm:col-span-2">
            Paket SAMPLE
            <select
              value={packageSlug}
              onChange={(event) => handlePackageChange(event.target.value)}
              className="min-h-11 border border-slate-300 bg-surface px-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            >
              {packages.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name} — {item.destination.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Meeting point
            <select
              value={meetingPointId}
              onChange={(event) => setMeetingPointId(event.target.value)}
              className="min-h-11 border border-slate-300 bg-surface px-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            >
              {selectedPackage?.meetingPoints.map((point) => (
                <option key={point.id} value={point.id}>
                  {point.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Tanggal pilihan · belum terjadwal
            <input
              name="date"
              type="date"
              required
              className="min-h-11 border border-slate-300 bg-surface px-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Jumlah peserta
            <input
              type="number"
              min="1"
              max="100"
              required
              value={participants}
              onChange={(event) => setParticipants(Number(event.target.value))}
              className="min-h-11 border border-slate-300 bg-surface px-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Nama pemesan
            <input
              name="name"
              required
              maxLength={100}
              autoComplete="name"
              className="min-h-11 border border-slate-300 bg-surface px-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Email
            <input
              name="email"
              required
              type="email"
              maxLength={254}
              autoComplete="email"
              className="min-h-11 border border-slate-300 bg-surface px-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Nomor telepon
            <input
              name="phone"
              required
              type="tel"
              maxLength={32}
              autoComplete="tel"
              className="min-h-11 border border-slate-300 bg-surface px-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
            />
          </label>
          {selectedPackage?.addOns.length ? (
            <fieldset className="grid gap-3 sm:col-span-2">
              <legend className="text-sm font-medium text-ink">
                Add-on SAMPLE · perlu quotation
              </legend>
              {selectedPackage.addOns.map((addOn) => (
                <label key={addOn} className="flex items-start gap-3 text-sm text-ink-secondary">
                  <input
                    type="checkbox"
                    name="addOns"
                    value={addOn}
                    className="mt-1 accent-forest"
                  />
                  <span>{addOn}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
        </fieldset>

        <section className="mt-9 border-t border-slate-300 pt-6">
          <p className="text-xs font-semibold text-forest">02 · DATA PESERTA</p>
          <h3 className="mt-2 font-editorial text-2xl text-ink">Detail {participants} peserta</h3>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">
            Lengkapi data sesuai kebutuhan registrasi. Tidak ada kolom atau proses upload foto KTP.
            Data identitas pada halaman checkout ini belum dikirim atau disimpan; gunakan data
            contoh sampai penyimpanan backend tersedia.
          </p>

          <div className="mt-5 space-y-6">
            {Array.from({ length: participants }, (_, index) => (
              <fieldset
                key={index}
                className="grid gap-4 border border-slate-200 p-4 sm:grid-cols-2 sm:p-5"
              >
                <legend className="px-2 text-sm font-semibold text-ink">Peserta {index + 1}</legend>
                <label className="grid gap-2 text-sm font-medium text-ink sm:col-span-2">
                  Nama sesuai identitas
                  <input
                    name={`attendee-${index}-name`}
                    required
                    maxLength={100}
                    autoComplete="name"
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink">
                  Region
                  <select
                    name={`attendee-${index}-region`}
                    defaultValue="LOCAL"
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <option value="LOCAL">Local (WNI)</option>
                    <option value="INTERNATIONAL">Internasional (WNA)</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink">
                  Tanggal lahir
                  <input
                    name={`attendee-${index}-birth-date`}
                    type="date"
                    required
                    autoComplete="bday"
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink">
                  NIK · 16 digit
                  <input
                    name={`attendee-${index}-nik`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    pattern="[0-9]{16}"
                    minLength={16}
                    maxLength={16}
                    required
                    title="Masukkan 16 digit angka."
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink">
                  Jenis kelamin
                  <select
                    name={`attendee-${index}-gender`}
                    required
                    defaultValue=""
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <option value="" disabled>
                      Pilih jenis kelamin
                    </option>
                    <option value="FEMALE">Perempuan</option>
                    <option value="MALE">Laki-laki</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink">
                  Nomor HP / WhatsApp peserta
                  <input
                    name={`attendee-${index}-phone`}
                    type="tel"
                    required
                    maxLength={32}
                    autoComplete="tel"
                    placeholder="08, 62, atau +62"
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink sm:col-span-2">
                  Catatan kesehatan atau alergi (opsional)
                  <textarea
                    name={`attendee-${index}-health-note`}
                    rows={2}
                    maxLength={500}
                    className="resize-y border border-slate-300 bg-surface px-3 py-2 text-sm font-normal leading-6 outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                  <span className="text-xs font-normal text-ink-muted">
                    Isian ini hanya pratinjau di browser dan tidak dikirim atau disimpan.
                  </span>
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink sm:col-span-2">
                  Alamat sesuai identitas
                  <textarea
                    name={`attendee-${index}-address`}
                    required
                    rows={2}
                    maxLength={300}
                    autoComplete="street-address"
                    className="resize-y border border-slate-300 bg-surface px-3 py-2 text-sm font-normal leading-6 outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-ink">Kontak darurat</p>
                </div>
                <label className="grid gap-2 text-sm font-medium text-ink">
                  Nama kontak darurat
                  <input
                    name={`attendee-${index}-emergency-name`}
                    required
                    maxLength={100}
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink">
                  Hubungan
                  <input
                    name={`attendee-${index}-emergency-relation`}
                    required
                    maxLength={60}
                    placeholder="Contoh: keluarga atau teman"
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-ink sm:col-span-2">
                  Nomor HP kontak darurat
                  <input
                    name={`attendee-${index}-emergency-phone`}
                    type="tel"
                    required
                    maxLength={32}
                    placeholder="08, 62, atau +62"
                    className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
                  />
                </label>
              </fieldset>
            ))}
          </div>
        </section>

        <section className="mt-8 border-t border-slate-300 pt-6">
          <p className="text-xs font-semibold text-forest">03 · SKEMA PEMBAYARAN</p>
          <h3 className="mt-2 font-editorial text-2xl text-ink">Pilih rencana pembayaran.</h3>
          <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Skema pembayaran</legend>
            <label className="flex cursor-pointer gap-3 border border-slate-300 p-4">
              <input
                type="radio"
                name="paymentPlan"
                value="DEPOSIT"
                checked={paymentPlan === 'DEPOSIT'}
                onChange={() => setPaymentPlan('DEPOSIT')}
                className="mt-1 accent-forest"
              />
              <span>
                <span className="block text-sm font-semibold text-ink">DP 50% · simulasi</span>
                <span className="mt-1 block text-xs text-ink-muted">
                  {amountDue === null
                    ? 'Nominal belum ditetapkan'
                    : `Perkiraan ${formatRupiah(amountDue)}`}
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer gap-3 border border-slate-300 p-4">
              <input
                type="radio"
                name="paymentPlan"
                value="FULL"
                checked={paymentPlan === 'FULL'}
                onChange={() => setPaymentPlan('FULL')}
                className="mt-1 accent-forest"
              />
              <span>
                <span className="block text-sm font-semibold text-ink">Lunas · simulasi</span>
                <span className="mt-1 block text-xs text-ink-muted">
                  {lineTotal === null
                    ? 'Nominal belum ditetapkan'
                    : `Perkiraan ${formatRupiah(lineTotal)}`}
                </span>
              </span>
            </label>
          </fieldset>
          <p className="mt-3 text-xs leading-5 text-ink-muted">
            Belum ada rekening, instruksi transfer, atau pembayaran aktif. Skema ini hanya pratinjau
            dan harus dikonfirmasi sebelum digunakan.
          </p>
        </section>

        <section className="mt-8 border-t border-slate-300 pt-6">
          <p className="text-xs font-semibold text-forest">04 · METODE PEMBAYARAN</p>
          <h3 className="mt-2 font-editorial text-2xl text-ink">Transfer bank manual.</h3>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">
            Rekening tujuan dan instruksi pembayaran baru dapat ditampilkan setelah booking dan
            pembayaran terhubung. Belum ada rekening atau instruksi transfer yang aktif di website.
          </p>
        </section>

        <label className="mt-8 grid gap-2 border-t border-slate-300 pt-6 text-sm font-medium text-ink">
          05 · Catatan untuk tim (opsional)
          <textarea
            name="teamNotes"
            rows={3}
            maxLength={1000}
            placeholder="Catatan perjalanan umum. Jangan tulis NIK, data kesehatan, atau informasi sensitif."
            className="resize-y border border-slate-300 bg-surface px-3 py-2 text-sm font-normal leading-6 outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>

        <div className="mt-6 flex items-start gap-3 border-t border-slate-300 pt-5 text-sm leading-6 text-ink-secondary">
          <input
            id="checkout-preview-acknowledgement"
            type="checkbox"
            required
            aria-labelledby="checkout-preview-acknowledgement-label"
            className="mt-1 accent-forest"
          />
          <p id="checkout-preview-acknowledgement-label">
            Saya memahami ini pratinjau checkout. Data peserta tidak dikirim atau disimpan, dan
            langkah ini tidak membuat booking atau pembayaran. Baca{' '}
            <Link href="/terms" className="font-medium text-forest underline underline-offset-2">
              Syarat dan Ketentuan
            </Link>
            ,{' '}
            <Link href="/privacy" className="font-medium text-forest underline underline-offset-2">
              Kebijakan Privasi
            </Link>
            , dan{' '}
            <Link href="/refund" className="font-medium text-forest underline underline-offset-2">
              Pembatalan dan Refund
            </Link>
            .
          </p>
        </div>
        <div className="mt-7 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
          <button type="submit" className={buttonStyles()}>
            Tinjau checkout
          </button>
          <Link href="/packages" className={buttonStyles({ variant: 'secondary' })}>
            <ArrowLeft size={15} aria-hidden="true" /> Kembali ke katalog
          </Link>
        </div>
      </div>

      <aside className="h-fit border-l-2 border-accent bg-surface p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <ShieldCheck size={19} className="mt-0.5 shrink-0 text-forest" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-forest">Ringkasan sementara</p>
            <h3 className="mt-2 font-editorial text-2xl text-ink">
              {selectedPackage?.name ?? 'Pilih paket'}
            </h3>
            <p className="mt-2 text-sm text-ink-secondary">
              {selectedMeetingPoint?.name ?? 'Pilih meeting point'}
            </p>
          </div>
        </div>
        <div className="mt-6 border-t border-slate-300 pt-4">
          <p className="text-xs text-ink-muted">Perkiraan total SAMPLE</p>
          <p className="mt-1 font-editorial text-3xl text-ink">
            {lineTotal === null ? 'Belum tersedia' : formatRupiah(lineTotal)}
          </p>
          <p className="mt-2 text-xs leading-5 text-ink-muted">
            Harga contoh × {participants} peserta. Tidak termasuk add-on dan tidak mengunci
            kapasitas.
          </p>
        </div>
        <p className="mt-5 text-xs leading-5 text-ink-secondary">
          <strong>DEMO:</strong> Tanggal adalah preferensi saja. Jadwal, kapasitas, pembayaran,
          reservasi, dan pengiriman data tidak aktif.
        </p>
        <p className="mt-5 border-t border-slate-300 pt-4 text-xs leading-5 text-ink-muted">
          Jangan masukkan informasi sensitif. Form demo tidak menyimpan data setelah halaman
          ditutup.
        </p>
      </aside>
    </form>
  );
}
