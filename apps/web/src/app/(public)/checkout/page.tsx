import { PublicCheckoutFlow } from '@/modules/booking/public-checkout-flow';

type CheckoutPageProps = {
  searchParams: Promise<{ product?: string; package?: string }>;
};

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const params = await searchParams;
  return (
    <PublicCheckoutFlow
      productSlug={params.product ?? ''}
      initialPackageId={params.package ?? ''}
    />
  );
}
