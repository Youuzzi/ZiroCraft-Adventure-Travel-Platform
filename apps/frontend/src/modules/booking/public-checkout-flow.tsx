'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ApiError, apiRequest } from '@/lib/api/client';
import { formatIdr, parseIdr } from '@/lib/money';
import { getDataRepositories } from '@/lib/data-provider';
import { getPackageRepository } from '@/features/packages/package-provider';
import type { PublicTravelProduct } from '@/modules/packages/public-travel-product-model';
import { isAtLeast17 } from './participant-age';

type PublicDeparture = {
  departureId: string;
  travelProductId: string;
  productSlug: string;
  productTitle: string;
  participationType: 'OPEN_TRIP' | 'PRIVATE_TRIP';
  startsAt: string;
  endsAt: string;
  bookingOpensAt: string;
  bookingClosesAt: string;
  capacityUnit: 'PARTICIPANT' | 'GROUP';
  capacityAvailable: number;
  packages: Array<{
    pricePackageId: string;
    code: string;
    name: string;
    currency: string;
    meetingPoints: Array<{
      meetingPointId: string;
      code: string;
      name: string;
      address: string;
      itineraryVariantId: string;
    }>;
  }>;
};

type CheckoutContextResponse = {
  contextId: string;
  checkoutKind: 'OPEN_TRIP_BOOKING' | 'PRIVATE_TRIP_BOOKING';
  departureId: string;
  participantCount: number;
  participantSlots: Array<{ checkoutParticipantSlotId: string; slotNumber: number }>;
  expiresAt: string;
  absoluteExpiresAt: string;
  csrfToken: string;
};

type ParticipantForm = {
  checkoutParticipantSlotId: string;
  fullName: string;
  dateOfBirth: string;
  nik: string;
  gender: 'MALE' | 'FEMALE';
  phone: string;
  registeredAddress: string;
  hikingBookingCode: string;
  healthNotes: string;
  emergencyContact: { name: string; relationship: string; phone: string };
};

type BookerForm = { fullName: string; email: string; phone: string };
type PaymentPlan = 'FULL' | 'DEPOSIT_AND_BALANCE';

const ATTESTATION_VERSION = 'NUN_WNI_GROUP_DATA_V1';
const fieldClass =
  'min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-forest focus:ring-2 focus:ring-focus disabled:bg-surface-muted';
const labelClass = 'grid gap-1.5 text-xs font-medium text-ink-secondary';

function jakartaDaysBeforeDeparture(departureStartsAt: string): number {
  const offset = 7 * 60 * 60 * 1000;
  const now = new Date(Date.now() + offset);
  const departure = new Date(new Date(departureStartsAt).getTime() + offset);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const departureDay = Date.UTC(
    departure.getUTCFullYear(),
    departure.getUTCMonth(),
    departure.getUTCDate(),
  );
  return Math.floor((departureDay - today) / 86_400_000);
}

function formatMoney(amount: string | number | bigint | null): string {
  return amount === null ? 'Nominal tidak valid' : (formatIdr(amount) ?? 'Nominal tidak valid');
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

function newParticipant(slotId: string): ParticipantForm {
  return {
    checkoutParticipantSlotId: slotId,
    fullName: '',
    dateOfBirth: '',
    nik: '',
    gender: 'MALE',
    phone: '',
    registeredAddress: '',
    hikingBookingCode: '',
    healthNotes: '',
    emergencyContact: { name: '', relationship: '', phone: '' },
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409)
      return 'Sesi checkout atau ketersediaan berubah. Muat ulang pilihan jadwal dan coba kembali.';
    if (error.status === 403)
      return 'Sesi keamanan checkout berakhir. Muat ulang halaman untuk melanjutkan.';
    if (error.status === 422 || error.status === 400)
      return 'Data belum memenuhi persyaratan pemesanan. Periksa kembali isian peserta.';
    return error.message || 'Permintaan belum berhasil. Silakan coba kembali.';
  }
  return 'Koneksi belum berhasil. Periksa jaringan dan coba kembali.';
}

export function PublicCheckoutFlow({
  productSlug,
  initialPackageId,
}: {
  productSlug: string;
  initialPackageId: string;
}) {
  const router = useRouter();
  const bookingIdempotencyKey = useRef<string | null>(null);
  const [product, setProduct] = useState<PublicTravelProduct | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [productError, setProductError] = useState('');
  const [privacyNoticeSlug, setPrivacyNoticeSlug] = useState<string | null>(null);
  const [privacyNoticeLoading, setPrivacyNoticeLoading] = useState(true);
  const [selectedPackageId, setSelectedPackageId] = useState(initialPackageId);
  const [departures, setDepartures] = useState<PublicDeparture[]>([]);
  const [loadingDepartures, setLoadingDepartures] = useState(false);
  const [departureError, setDepartureError] = useState('');
  const [selectedDepartureId, setSelectedDepartureId] = useState('');
  const [selectedMeetingPointId, setSelectedMeetingPointId] = useState('');
  const [participantCount, setParticipantCount] = useState(1);
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan | ''>('');
  const [addOnQuantities, setAddOnQuantities] = useState<Record<string, number>>({});
  const [step, setStep] = useState<'selection' | 'participants'>('selection');
  const [checkoutContext, setCheckoutContext] = useState<CheckoutContextResponse | null>(null);
  const [participants, setParticipants] = useState<ParticipantForm[]>([]);
  const [booker, setBooker] = useState<BookerForm>({ fullName: '', email: '', phone: '' });
  const [attested, setAttested] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionUncertain, setSubmissionUncertain] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingProduct(true);
    setProductError('');
    void getPackageRepository()
      .getBySlug(productSlug)
      .then((record) => {
        if (!active) return;
        setProduct(record);
        const preferred = record?.packages.some((item) => item.id === initialPackageId)
          ? initialPackageId
          : (record?.packages[0]?.id ?? '');
        setSelectedPackageId(preferred);
        if (!record) setProductError('Produk tidak ditemukan atau belum diterbitkan.');
      })
      .catch(() => {
        if (active)
          setProductError('Informasi perjalanan belum dapat dimuat. Silakan coba kembali.');
      })
      .finally(() => {
        if (active) setLoadingProduct(false);
      });
    return () => {
      active = false;
    };
  }, [productSlug, initialPackageId]);

  useEffect(() => {
    let active = true;
    void getDataRepositories()
      .websiteContent.getPublicSiteFooterConfiguration()
      .then((configuration) => {
        if (active)
          setPrivacyNoticeSlug(configuration.footer?.policyLinks?.privacy?.pageSlug ?? null);
      })
      .catch(() => {
        if (active) setPrivacyNoticeSlug(null);
      })
      .finally(() => {
        if (active) setPrivacyNoticeLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedPackage = useMemo(
    () => product?.packages.find((item) => item.id === selectedPackageId) ?? null,
    [product, selectedPackageId],
  );

  useEffect(() => {
    if (!product || !selectedPackage) return;
    let active = true;
    setLoadingDepartures(true);
    setDepartureError('');
    setDepartures([]);
    setSelectedDepartureId('');
    setSelectedMeetingPointId('');
    const query = new URLSearchParams({
      travelProductId: product.id,
      packageId: selectedPackage.id,
    });
    void apiRequest<{ data: PublicDeparture[] }>(`/public/departures?${query.toString()}`)
      .then((result) => {
        if (!active) return;
        setDepartures(result.data);
        setSelectedDepartureId(result.data[0]?.departureId ?? '');
      })
      .catch(() => {
        if (active) setDepartureError('Jadwal belum dapat dimuat. Silakan coba kembali.');
      })
      .finally(() => {
        if (active) setLoadingDepartures(false);
      });
    return () => {
      active = false;
    };
  }, [product?.id, selectedPackage?.id, product, selectedPackage]);

  const selectedDeparture =
    departures.find((item) => item.departureId === selectedDepartureId) ?? null;
  const departurePackage =
    selectedDeparture?.packages.find((item) => item.pricePackageId === selectedPackage?.id) ?? null;
  const daysBeforeDeparture = selectedDeparture
    ? jakartaDaysBeforeDeparture(selectedDeparture.startsAt)
    : null;
  const normalBookingAllowed = daysBeforeDeparture !== null && daysBeforeDeparture >= 3;
  const depositAllowed = daysBeforeDeparture !== null && daysBeforeDeparture > 7;
  const meetingPoint =
    departurePackage?.meetingPoints.find(
      (item) => item.meetingPointId === selectedMeetingPointId,
    ) ??
    departurePackage?.meetingPoints[0] ??
    null;

  useEffect(() => {
    if (
      daysBeforeDeparture !== null &&
      daysBeforeDeparture >= 3 &&
      daysBeforeDeparture <= 7 &&
      paymentPlan !== 'FULL'
    ) {
      setPaymentPlan('FULL');
    } else if (daysBeforeDeparture !== null && daysBeforeDeparture < 3 && paymentPlan) {
      setPaymentPlan('');
    }
  }, [daysBeforeDeparture, paymentPlan]);

  useEffect(() => {
    if (meetingPoint && meetingPoint.meetingPointId !== selectedMeetingPointId) {
      setSelectedMeetingPointId(meetingPoint.meetingPointId);
    }
  }, [meetingPoint, selectedMeetingPointId]);

  const tier =
    selectedPackage?.tiers.find(
      (item) =>
        participantCount >= item.minParticipants &&
        (item.maxParticipants === null || participantCount <= item.maxParticipants),
    ) ?? null;
  const capacityAvailable = (selectedDeparture?.capacityAvailable ?? 0) >= participantCount;
  const registeredAddressRequired =
    product?.participantRequirements?.registeredAddressRequired === true;
  const eligibleAddOns =
    selectedPackage?.addOns.filter(
      (item) =>
        selectedDeparture && item.eligibleDepartureIds.includes(selectedDeparture.departureId),
    ) ?? [];

  useEffect(() => {
    setAddOnQuantities((current) => {
      const next = { ...current };
      for (const item of selectedPackage?.addOns ?? []) {
        if (item.pricingUnit === 'PER_PARTICIPANT' && (next[item.addOnId] ?? 0) > 0) {
          const max = Math.min(participantCount, item.maxQuantity ?? participantCount);
          next[item.addOnId] = max < 1 ? 0 : Math.min(max, Math.max(1, next[item.addOnId]));
        }
      }
      return next;
    });
  }, [participantCount, selectedPackage]);

  const participantCountAmount =
    Number.isSafeInteger(participantCount) && participantCount > 0
      ? BigInt(participantCount)
      : null;
  const addOnSubtotal = eligibleAddOns.reduce<bigint | null>((sum, item) => {
    const quantity = addOnQuantities[item.addOnId] ?? 0;
    if (quantity === 0) return sum;
    if (sum === null || !Number.isSafeInteger(quantity) || quantity < 0) return null;
    const unitAmount = parseIdr(item.unitAmount);
    return unitAmount === null ? null : sum + unitAmount * BigInt(quantity);
  }, BigInt(0));
  const meetingPointFee = parseIdr(
    selectedPackage?.meetingPoints.find((item) => item.id === meetingPoint?.meetingPointId)
      ?.additionalFeePerParticipant ?? '0',
  );
  const tierUnitAmount = tier ? parseIdr(tier.unitAmount) : null;
  const packageSubtotal =
    tierUnitAmount !== null && participantCountAmount !== null
      ? tierUnitAmount * participantCountAmount
      : null;
  const meetingPointSubtotal =
    meetingPointFee !== null && participantCountAmount !== null
      ? meetingPointFee * participantCountAmount
      : null;
  const estimatedTotal =
    packageSubtotal !== null && meetingPointSubtotal !== null && addOnSubtotal !== null
      ? packageSubtotal + meetingPointSubtotal + addOnSubtotal
      : null;
  const canContinue = Boolean(
    product &&
    selectedPackage &&
    selectedDeparture &&
    departurePackage &&
    meetingPoint &&
    tier &&
    normalBookingAllowed &&
    participantCountAmount !== null &&
    capacityAvailable &&
    estimatedTotal !== null &&
    paymentPlan &&
    !privacyNoticeLoading &&
    privacyNoticeSlug,
  );

  function setAddOnQuantity(addOnId: string, quantity: number): void {
    setAddOnQuantities((current) => ({
      ...current,
      [addOnId]: Math.max(0, Number.isFinite(quantity) ? quantity : 0),
    }));
  }

  function chooseAddOn(
    item: NonNullable<typeof selectedPackage>['addOns'][number],
    checked: boolean,
  ): void {
    if (!checked) {
      setAddOnQuantity(item.addOnId, 0);
      return;
    }
    const defaultQuantity =
      item.pricingUnit === 'PER_PARTICIPANT'
        ? participantCount
        : Math.min(
            item.maxQuantity ?? Number.MAX_SAFE_INTEGER,
            Math.max(1, item.minQuantity, item.pricingUnit === 'PER_BOOKING' ? 1 : 0),
          );
    setAddOnQuantity(item.addOnId, defaultQuantity);
  }

  async function beginParticipantDetails(): Promise<void> {
    if (!canContinue || !selectedDeparture || !product) return;
    setSubmitting(true);
    setError('');
    try {
      const checkoutKind =
        product.participationType === 'OPEN_TRIP' ? 'OPEN_TRIP_BOOKING' : 'PRIVATE_TRIP_BOOKING';
      const context = await apiRequest<CheckoutContextResponse>('/public/checkout/contexts', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          checkoutKind,
          departureId: selectedDeparture.departureId,
          participantCount,
        }),
      });
      setCheckoutContext(context);
      setParticipants(
        context.participantSlots.map((slot) => newParticipant(slot.checkoutParticipantSlotId)),
      );
      setStep('participants');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  function updateParticipant<
    K extends keyof Omit<ParticipantForm, 'checkoutParticipantSlotId' | 'emergencyContact'>,
  >(index: number, field: K, value: ParticipantForm[K]): void {
    setParticipants((current) =>
      current.map((item, position) => (position === index ? { ...item, [field]: value } : item)),
    );
  }

  function updateEmergencyContact(
    index: number,
    field: keyof ParticipantForm['emergencyContact'],
    value: string,
  ): void {
    setParticipants((current) =>
      current.map((item, position) =>
        position === index
          ? { ...item, emergencyContact: { ...item.emergencyContact, [field]: value } }
          : item,
      ),
    );
  }

  async function createBooking(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (
      !product ||
      !selectedDeparture ||
      !selectedPackage ||
      !meetingPoint ||
      !checkoutContext ||
      !paymentPlan
    )
      return;
    if (!attested) {
      setError('Persetujuan pernyataan WNI dan kebenaran data wajib disetujui.');
      return;
    }
    if (participants.some((participant) => !isAtLeast17(participant.dateOfBirth))) {
      setError(
        'Setiap peserta wajib berusia minimal 17 tahun saat pemesanan. Periksa kembali tanggal lahir.',
      );
      return;
    }
    setSubmitting(true);
    setError('');
    const idempotencyKey = bookingIdempotencyKey.current ?? crypto.randomUUID();
    bookingIdempotencyKey.current = idempotencyKey;
    const addOns = eligibleAddOns
      .map((item) => ({ addOnId: item.addOnId, quantity: addOnQuantities[item.addOnId] ?? 0 }))
      .filter((item) => item.quantity > 0);
    const payload = {
      travelProductId: product.id,
      departureId: selectedDeparture.departureId,
      pricePackageId: selectedPackage.id,
      meetingPointId: meetingPoint.meetingPointId,
      booker,
      participantCount,
      participants: participants.map((item) => ({
        ...item,
        registeredAddress: item.registeredAddress.trim() || undefined,
        hikingBookingCode: item.hikingBookingCode.trim() || undefined,
        healthNotes: item.healthNotes.trim() || undefined,
      })),
      bookerAttestationVersion: ATTESTATION_VERSION,
      addOns,
      paymentPlan,
    };
    try {
      const result = await apiRequest<{ data: { bookingReference: string } }>('/public/bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(payload),
      });
      bookingIdempotencyKey.current = null;
      setSubmissionUncertain(false);
      router.push(`/booking/${encodeURIComponent(result.data.bookingReference)}`);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status >= 400 && caught.status < 500) {
        bookingIdempotencyKey.current = null;
        setSubmissionUncertain(false);
      } else {
        setSubmissionUncertain(true);
      }
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingProduct) {
    return (
      <main className="mx-auto max-w-4xl px-5 py-24 text-center text-sm text-ink-secondary">
        Memuat informasi perjalanan…
      </main>
    );
  }
  if (!product) {
    return (
      <main className="mx-auto max-w-4xl px-5 py-24 text-center">
        <h1 className="font-editorial text-3xl text-ink">Pemesanan belum tersedia</h1>
        <p role="status" className="mt-3 text-sm text-ink-secondary">
          {productError}
        </p>
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-16">
      <p className="text-xs font-semibold text-forest">NUN ADVENTURE · PEMESANAN</p>
      <h1 className="mt-3 font-editorial text-3xl text-ink sm:text-4xl">{product.content.title}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-secondary">
        Pemesanan langsung untuk{' '}
        {product.participationType === 'OPEN_TRIP' ? 'Open Trip' : 'Private Trip'}. Pembayaran
        diverifikasi otomatis oleh Midtrans.
      </p>

      <ol className="mt-8 grid grid-cols-2 gap-2 border-y border-slate-200 py-4 text-xs font-semibold">
        <li className={step === 'selection' ? 'text-forest' : 'text-ink-muted'}>
          01 · Pilihan perjalanan
        </li>
        <li className={step === 'participants' ? 'text-forest' : 'text-ink-muted'}>
          02 · Data Booker & peserta
        </li>
      </ol>

      {step === 'selection' ? (
        <section className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
          <div className="space-y-6">
            <label className={labelClass}>
              Paket perjalanan
              <select
                className={fieldClass}
                value={selectedPackageId}
                onChange={(event) => setSelectedPackageId(event.target.value)}
              >
                {product.packages.map((item) => (
                  <option key={item.id} value={item.id}>
                    Paket {item.code} · {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              Jadwal keberangkatan
              <select
                className={fieldClass}
                value={selectedDepartureId}
                onChange={(event) => setSelectedDepartureId(event.target.value)}
                disabled={loadingDepartures || departures.length === 0}
              >
                {departures.map((item) => (
                  <option key={item.departureId} value={item.departureId}>
                    {formatDate(item.startsAt)} · {item.productTitle}
                  </option>
                ))}
              </select>
            </label>
            {loadingDepartures && (
              <p role="status" className="text-xs text-ink-muted">
                Memuat jadwal yang tersedia…
              </p>
            )}
            {departureError && (
              <p role="alert" className="text-xs text-red-700">
                {departureError}
              </p>
            )}
            {!loadingDepartures && !departureError && departures.length === 0 && (
              <p className="border border-slate-200 p-4 text-sm text-ink-secondary">
                Belum ada jadwal yang dapat dipesan untuk paket ini.
              </p>
            )}

            {selectedDeparture && (
              <div className="border border-slate-200 p-4">
                <p className="text-sm font-semibold text-ink">
                  {formatDate(selectedDeparture.startsAt)} – {formatDate(selectedDeparture.endsAt)}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Kapasitas tersedia: {selectedDeparture.capacityAvailable} peserta
                </p>
              </div>
            )}

            <label className={labelClass}>
              Jumlah peserta
              <input
                className={fieldClass}
                type="number"
                min={1}
                step={1}
                max={selectedDeparture?.capacityAvailable}
                value={participantCount}
                onChange={(event) =>
                  setParticipantCount(Math.max(1, Number.parseInt(event.target.value, 10) || 1))
                }
              />
            </label>
            {tier ? (
              <p className="text-xs text-ink-muted">
                Tarif sesuai tier: {tier.minParticipants}–{tier.maxParticipants ?? 'seterusnya'}{' '}
                peserta.
              </p>
            ) : (
              <p role="alert" className="text-xs text-red-700">
                Jumlah peserta belum sesuai tier harga paket ini.
              </p>
            )}
            {!capacityAvailable && (
              <p role="alert" className="text-xs text-red-700">
                Kapasitas tersedia tidak mencukupi jumlah peserta.
              </p>
            )}

            <label className={labelClass}>
              Meeting Point
              <select
                className={fieldClass}
                value={meetingPoint?.meetingPointId ?? ''}
                onChange={(event) => setSelectedMeetingPointId(event.target.value)}
                disabled={!departurePackage?.meetingPoints.length}
              >
                {(departurePackage?.meetingPoints ?? []).map((item) => (
                  <option key={item.meetingPointId} value={item.meetingPointId}>
                    {item.name} · {item.address}
                  </option>
                ))}
              </select>
            </label>
            {!meetingPoint && (
              <p role="alert" className="text-xs text-red-700">
                Meeting Point untuk jadwal ini belum tersedia.
              </p>
            )}

            <fieldset className="border-t border-slate-200 pt-5">
              <legend className="text-sm font-semibold text-ink">Pilihan pembayaran</legend>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {depositAllowed && (
                  <label className="flex cursor-pointer gap-3 border border-slate-300 p-4">
                    <input
                      type="radio"
                      name="paymentPlan"
                      value="DEPOSIT_AND_BALANCE"
                      checked={paymentPlan === 'DEPOSIT_AND_BALANCE'}
                      onChange={() => setPaymentPlan('DEPOSIT_AND_BALANCE')}
                    />
                    <span>
                      <strong className="block text-sm text-ink">DP 50%</strong>
                      <span className="mt-1 block text-xs leading-5 text-ink-secondary">
                        Sisa pembayaran wajib terverifikasi paling lambat H-3 pukul 23.59 WIB.
                      </span>
                    </span>
                  </label>
                )}
                <label className="flex cursor-pointer gap-3 border border-slate-300 p-4">
                  <input
                    type="radio"
                    name="paymentPlan"
                    value="FULL"
                    checked={paymentPlan === 'FULL'}
                    onChange={() => setPaymentPlan('FULL')}
                  />
                  <span>
                    <strong className="block text-sm text-ink">Lunas 100%</strong>
                    <span className="mt-1 block text-xs leading-5 text-ink-secondary">
                      Bayar seluruh total pemesanan sekarang.
                    </span>
                  </span>
                </label>
              </div>
              {daysBeforeDeparture !== null &&
                daysBeforeDeparture >= 3 &&
                daysBeforeDeparture <= 7 && (
                  <p className="mt-3 text-xs text-amber-800">
                    Keberangkatan sudah memasuki periode H-7 sampai H-3. Booking baru wajib membayar
                    penuh 100%; opsi DP tidak tersedia.
                  </p>
                )}
              {daysBeforeDeparture !== null && daysBeforeDeparture < 3 && (
                <p role="alert" className="mt-3 text-xs text-red-700">
                  Batas booking dan pembayaran normal sudah ditutup sejak H-2 pukul 00.00 WIB.
                </p>
              )}
            </fieldset>

            {eligibleAddOns.length > 0 && (
              <fieldset className="border-t border-slate-200 pt-5">
                <legend className="text-sm font-semibold text-ink">
                  Layanan tambahan (opsional)
                </legend>
                <div className="mt-3 space-y-3">
                  {eligibleAddOns.map((item) => {
                    const quantity = addOnQuantities[item.addOnId] ?? 0;
                    return (
                      <div
                        key={item.productAddOnId}
                        className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3"
                      >
                        <label className="flex min-w-0 flex-1 items-start gap-3">
                          <input
                            type="checkbox"
                            checked={quantity > 0}
                            onChange={(event) => chooseAddOn(item, event.target.checked)}
                            className="mt-1"
                          />
                          <span>
                            <strong className="block text-sm text-ink">{item.name}</strong>
                            <span className="mt-1 block text-xs text-ink-muted">
                              {formatMoney(item.unitAmount)} ·{' '}
                              {item.pricingUnit.replaceAll('_', ' ').toLowerCase()}
                            </span>
                          </span>
                        </label>
                        {(item.pricingUnit === 'PER_PARTICIPANT' ||
                          item.pricingUnit === 'PER_UNIT' ||
                          item.pricingUnit === 'PER_GUIDE') &&
                          quantity > 0 && (
                            <input
                              aria-label={
                                item.pricingUnit === 'PER_PARTICIPANT'
                                  ? `Jumlah peserta untuk ${item.name}`
                                  : `Jumlah ${item.name}`
                              }
                              className="min-h-10 w-24 border border-slate-300 px-2 text-sm"
                              type="number"
                              min={Math.max(1, item.minQuantity)}
                              max={
                                item.pricingUnit === 'PER_PARTICIPANT'
                                  ? Math.min(participantCount, item.maxQuantity ?? participantCount)
                                  : (item.maxQuantity ?? undefined)
                              }
                              value={quantity}
                              onChange={(event) =>
                                setAddOnQuantity(
                                  item.addOnId,
                                  Math.min(
                                    item.pricingUnit === 'PER_PARTICIPANT'
                                      ? Math.min(
                                          participantCount,
                                          item.maxQuantity ?? participantCount,
                                        )
                                      : (item.maxQuantity ?? Number.MAX_SAFE_INTEGER),
                                    Math.max(
                                      item.minQuantity,
                                      Number.parseInt(event.target.value, 10) || 0,
                                    ),
                                  ),
                                )
                              }
                            />
                          )}
                        {item.pricingUnit === 'PER_BOOKING' && quantity > 0 && (
                          <span className="text-xs text-ink-muted">1 kali</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </div>

          <aside className="h-fit border border-slate-200 bg-surface p-5">
            <h2 className="font-editorial text-xl text-ink">Ringkasan estimasi</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-secondary">Harga paket</dt>
                <dd className="font-medium text-ink">
                  {tier ? formatMoney(packageSubtotal) : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-secondary">Meeting Point</dt>
                <dd className="font-medium text-ink">{formatMoney(meetingPointSubtotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-secondary">Add-on</dt>
                <dd className="font-medium text-ink">{formatMoney(addOnSubtotal)}</dd>
              </div>
            </dl>
            {tier && (
              <div className="mt-3 space-y-1 text-xs text-ink-muted">
                <p>
                  DP 50%:{' '}
                  {estimatedTotal === null
                    ? 'Nominal tidak valid'
                    : formatMoney((estimatedTotal + BigInt(1)) / BigInt(2))}
                </p>
                <p>Pelunasan: {formatMoney(estimatedTotal)}</p>
              </div>
            )}
            <div className="mt-4 border-t border-slate-200 pt-4">
              <p className="text-xs text-ink-muted">
                Estimasi total · dikonfirmasi ulang oleh server
              </p>
              <p className="mt-1 text-xl font-semibold text-ink">
                {tier ? formatMoney(estimatedTotal) : '—'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void beginParticipantDetails()}
              disabled={!canContinue || submitting}
              className="mt-5 min-h-11 w-full bg-forest px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Menyiapkan checkout…' : 'Lanjut isi data peserta'}
            </button>
            {!paymentPlan && normalBookingAllowed && (
              <p className="mt-3 text-xs text-ink-muted">
                {depositAllowed
                  ? 'Pilih DP 50% atau pembayaran penuh 100%.'
                  : 'Pilih pembayaran penuh 100% untuk jadwal yang mendekati keberangkatan.'}
              </p>
            )}
            {privacyNoticeLoading && (
              <p role="status" className="mt-3 text-xs text-ink-muted">
                Memuat Privacy Notice…
              </p>
            )}
            {!privacyNoticeLoading && !privacyNoticeSlug && (
              <p role="alert" className="mt-3 text-xs text-red-700">
                Privacy Notice yang dipublikasikan belum tersedia. Checkout belum dapat dilanjutkan.
              </p>
            )}
          </aside>
        </section>
      ) : (
        <form onSubmit={(event) => void createBooking(event)} className="mt-8 space-y-8">
          <fieldset disabled={submitting || submissionUncertain} className="space-y-8">
            <section className="border border-slate-200 bg-surface p-5">
              <h2 className="font-editorial text-xl text-ink">Periksa ringkasan pemesanan</h2>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-ink-muted">Perjalanan</dt>
                  <dd className="mt-1 font-medium text-ink">{product.content.title}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Paket</dt>
                  <dd className="mt-1 font-medium text-ink">{selectedPackage?.name ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Keberangkatan</dt>
                  <dd className="mt-1 font-medium text-ink">
                    {selectedDeparture ? formatDate(selectedDeparture.startsAt) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Meeting Point</dt>
                  <dd className="mt-1 font-medium text-ink">{meetingPoint?.name ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Jumlah peserta</dt>
                  <dd className="mt-1 font-medium text-ink">{participantCount} orang</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Rencana pembayaran</dt>
                  <dd className="mt-1 font-medium text-ink">
                    {paymentPlan === 'FULL' ? 'Lunas 100%' : 'DP 50% + pelunasan H-3'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-ink-muted">Layanan tambahan</dt>
                  <dd className="mt-1 font-medium text-ink">
                    {eligibleAddOns
                      .filter((item) => (addOnQuantities[item.addOnId] ?? 0) > 0)
                      .map(
                        (item) =>
                          `${item.name} · ${addOnQuantities[item.addOnId]} ${item.pricingUnit === 'PER_PARTICIPANT' ? 'peserta' : item.pricingUnit === 'PER_BOOKING' ? 'kali' : 'unit'}`,
                      )
                      .join(', ') || 'Tidak ada'}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 border-t border-slate-200 pt-4">
                <p className="text-xs text-ink-muted">
                  Estimasi total dari pilihan saat ini · nominal final dihitung backend
                </p>
                <p className="mt-1 text-lg font-semibold text-ink">{formatMoney(estimatedTotal)}</p>
              </div>
            </section>

            <section className="border-b border-slate-200 pb-6">
              <h2 className="font-editorial text-2xl text-ink">Data Booker</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Nama lengkap
                  <input
                    required
                    minLength={2}
                    maxLength={180}
                    className={fieldClass}
                    value={booker.fullName}
                    onChange={(event) =>
                      setBooker((current) => ({ ...current, fullName: event.target.value }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Email
                  <input
                    required
                    type="email"
                    maxLength={320}
                    className={fieldClass}
                    value={booker.email}
                    onChange={(event) =>
                      setBooker((current) => ({ ...current, email: event.target.value }))
                    }
                  />
                </label>
                <label className={labelClass}>
                  Nomor WhatsApp
                  <input
                    required
                    type="tel"
                    pattern="(?:[+]62|0)[0-9]{8,13}"
                    className={fieldClass}
                    placeholder="08xxxxxxxxxx"
                    value={booker.phone}
                    onChange={(event) =>
                      setBooker((current) => ({ ...current, phone: event.target.value }))
                    }
                  />
                </label>
              </div>
            </section>

            {participants.map((participant, index) => (
              <section
                key={participant.checkoutParticipantSlotId}
                className="border-b border-slate-200 pb-7"
              >
                <h2 className="font-editorial text-2xl text-ink">Peserta {index + 1}</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className={labelClass}>
                    Nama lengkap sesuai identitas
                    <input
                      required
                      minLength={2}
                      maxLength={180}
                      className={fieldClass}
                      value={participant.fullName}
                      onChange={(event) => updateParticipant(index, 'fullName', event.target.value)}
                    />
                  </label>
                  <label className={labelClass}>
                    Tanggal lahir
                    <input
                      required
                      type="date"
                      className={fieldClass}
                      value={participant.dateOfBirth}
                      onChange={(event) =>
                        updateParticipant(index, 'dateOfBirth', event.target.value)
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    NIK (16 digit)
                    <input
                      required
                      inputMode="numeric"
                      pattern="[0-9]{16}"
                      maxLength={16}
                      className={fieldClass}
                      value={participant.nik}
                      onChange={(event) =>
                        updateParticipant(
                          index,
                          'nik',
                          event.target.value.replace(/\D/g, '').slice(0, 16),
                        )
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Jenis kelamin
                    <select
                      required
                      className={fieldClass}
                      value={participant.gender}
                      onChange={(event) =>
                        updateParticipant(
                          index,
                          'gender',
                          event.target.value as ParticipantForm['gender'],
                        )
                      }
                    >
                      <option value="MALE">Laki-laki</option>
                      <option value="FEMALE">Perempuan</option>
                    </select>
                  </label>
                  <label className={labelClass}>
                    Nomor WhatsApp peserta
                    <input
                      required
                      type="tel"
                      pattern="(?:[+]62|0)[0-9]{8,13}"
                      className={fieldClass}
                      value={participant.phone}
                      onChange={(event) => updateParticipant(index, 'phone', event.target.value)}
                    />
                  </label>
                  <label className={`${labelClass} sm:col-span-2`}>
                    Alamat peserta{' '}
                    {registeredAddressRequired ? (
                      <span className="text-red-700">· Wajib diisi</span>
                    ) : (
                      <span className="text-ink-muted">· Opsional</span>
                    )}
                    <input
                      required={registeredAddressRequired}
                      minLength={8}
                      maxLength={2000}
                      className={fieldClass}
                      value={participant.registeredAddress}
                      onChange={(event) =>
                        updateParticipant(index, 'registeredAddress', event.target.value)
                      }
                    />
                    <span className="text-[11px] font-normal text-ink-muted">
                      {registeredAddressRequired
                        ? 'Alamat diperlukan untuk kebutuhan operasional Trip ini.'
                        : 'Boleh dikosongkan jika tidak diperlukan untuk operasional Trip.'}
                    </span>
                  </label>
                  <label className={labelClass}>
                    Kode izin pendakian (opsional)
                    <input
                      maxLength={100}
                      className={fieldClass}
                      value={participant.hikingBookingCode}
                      onChange={(event) =>
                        updateParticipant(index, 'hikingBookingCode', event.target.value)
                      }
                    />
                    <span className="text-[11px] font-normal text-ink-muted">
                      Boleh dikosongkan. NUN ADVENTURE mengurus perizinan sesuai ketentuan
                      destinasi.
                    </span>
                  </label>
                  <label className={`${labelClass} sm:col-span-2`}>
                    Catatan kesehatan (opsional)
                    <textarea
                      maxLength={4000}
                      rows={3}
                      className={fieldClass}
                      value={participant.healthNotes}
                      onChange={(event) =>
                        updateParticipant(index, 'healthNotes', event.target.value)
                      }
                    />
                  </label>
                </div>
                <h3 className="mt-6 text-sm font-semibold text-ink">Kontak darurat</h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <label className={labelClass}>
                    Nama kontak
                    <input
                      required
                      minLength={2}
                      maxLength={180}
                      className={fieldClass}
                      value={participant.emergencyContact.name}
                      onChange={(event) =>
                        updateEmergencyContact(index, 'name', event.target.value)
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Hubungan
                    <input
                      required
                      minLength={2}
                      maxLength={80}
                      className={fieldClass}
                      value={participant.emergencyContact.relationship}
                      onChange={(event) =>
                        updateEmergencyContact(index, 'relationship', event.target.value)
                      }
                    />
                  </label>
                  <label className={labelClass}>
                    Nomor telepon
                    <input
                      required
                      type="tel"
                      pattern="(?:[+]62|0)[0-9]{8,13}"
                      className={fieldClass}
                      value={participant.emergencyContact.phone}
                      onChange={(event) =>
                        updateEmergencyContact(index, 'phone', event.target.value)
                      }
                    />
                  </label>
                </div>
              </section>
            ))}

            <div className="border border-slate-200 p-4">
              <label className="flex items-start gap-3 text-sm leading-6 text-ink-secondary">
                <input
                  required
                  type="checkbox"
                  checked={attested}
                  onChange={(event) => setAttested(event.target.checked)}
                  className="mt-1"
                />
                <span>
                  Saya menyatakan bahwa seluruh peserta yang saya daftarkan adalah Warga Negara
                  Indonesia (WNI), bahwa data peserta yang saya masukkan telah diperoleh dan diisi
                  secara benar untuk keperluan pemesanan dan pengurusan perizinan perjalanan, serta
                  saya telah membaca{' '}
                  {privacyNoticeSlug ? (
                    <Link
                      href={`/${privacyNoticeSlug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-forest underline"
                    >
                      Privacy Notice NUN ADVENTURE versi NUN_WNI_GROUP_DATA_V1
                    </Link>
                  ) : (
                    <strong>Privacy Notice NUN ADVENTURE versi NUN_WNI_GROUP_DATA_V1</strong>
                  )}
                  .
                </span>
              </label>
              <p className="mt-3 pl-7 text-xs text-ink-muted">
                Setiap peserta wajib berusia minimal 17 tahun saat pemesanan. Pernyataan ini
                merupakan deklarasi Booker, bukan verifikasi kewarganegaraan otomatis melalui NIK.
              </p>
            </div>
          </fieldset>

          {submissionUncertain && (
            <p
              role="alert"
              className="border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"
            >
              Hasil pengiriman belum dapat dipastikan. Kirim ulang dengan data yang sama agar server
              mengembalikan hasil idempotent; jangan ubah data atau memulai checkout baru dahulu.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setStep('selection')}
              disabled={submitting || submissionUncertain}
              className="min-h-11 border border-slate-300 px-4 text-sm font-semibold text-ink disabled:opacity-50"
            >
              Kembali ke pilihan
            </button>
            <button
              type="submit"
              disabled={submitting || !attested || !checkoutContext}
              className="min-h-11 bg-forest px-6 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Menyimpan pemesanan…' : 'Buat Booking & lanjut pembayaran'}
            </button>
          </div>
          {checkoutContext && (
            <p className="text-xs text-ink-muted">
              Sesi data peserta berlaku sampai {formatDate(checkoutContext.expiresAt)}. Jangan
              bagikan sesi checkout ini.
            </p>
          )}
        </form>
      )}

      {error && (
        <p role="alert" className="mt-6 border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
    </main>
  );
}
