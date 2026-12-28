import { PaymentStatusView } from '@/modules/booking/payment-status-view';

type BookingReferencePageProps = { params: Promise<{ reference: string }> };

export default async function BookingReferencePage({ params }: BookingReferencePageProps) {
  const { reference } = await params;
  return <PaymentStatusView bookingReference={reference} />;
}
