import { OrderLookupDemo } from '@/features/packages/order-lookup-demo';

type BookingReferencePageProps = { params: Promise<{ reference: string }> };

export default async function BookingReferencePage({ params }: BookingReferencePageProps) {
  await params;

  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
      <OrderLookupDemo />
    </main>
  );
}
