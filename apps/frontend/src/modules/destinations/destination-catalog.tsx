import { DestinationCatalogInteractive } from '@/features/destinations/destination-catalog-interactive';
import { getFeaturedDestinations } from '@/features/destinations/featured-destinations';

export async function DestinationCatalog() {
  const destinations = await getFeaturedDestinations();
  return <DestinationCatalogInteractive destinations={destinations} />;
}
