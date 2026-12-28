import { getDestinationRepository } from '@/features/destinations/destination-provider';
import type { PublicDestinationRecord } from '@/features/destinations/destination-model';
import type { VisualAsset } from '@/lib/visual-assets';
export type DestinationSummary = {
  id: string;
  slug: string;
  name: string;
  location: string;
  description: string;
  image: VisualAsset;
  productCount: number;
};
export function toDestinationSummary(d: PublicDestinationRecord): DestinationSummary {
  return {
    id: d.id,
    slug: d.slug,
    name: d.name,
    location: d.region ?? '',
    description: d.description ?? '',
    image: d.cover,
    productCount: d.products.length,
  };
}
export async function getFeaturedDestinations() {
  return (await getDestinationRepository().getAll()).map(toDestinationSummary);
}
