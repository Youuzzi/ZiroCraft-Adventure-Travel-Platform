import Link from 'next/link';

import { OrderLookupDemo } from '@/features/packages/order-lookup-demo';

export default function CheckOrderPage() {
  return (
    <main id="main-content" className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
      <OrderLookupDemo />
    </main>
  );
}
