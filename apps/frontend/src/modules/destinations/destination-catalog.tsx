import { DestinationCatalogInteractive } from '@/modules/destinations/destination-catalog-interactive';
import { getFeaturedDestinations } from '@/modules/destinations/featured-destinations';

export async function DestinationCatalog() {
  const destinations = await getFeaturedDestinations();
  return <DestinationCatalogInteractive destinations={destinations} />;
}
