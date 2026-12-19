import { getDestinationRepository } from '@/features/destinations/destination-provider';
import type { DestinationRecord } from '@/features/destinations/destination-model';
import type { DifficultyLevel } from '@/features/destinations/destination-model';
import type { VisualAsset } from '@/lib/visual-assets';

export type DestinationSummary = {
  id: string;
  slug: string;
  name: string;
  routeName: string;
  location: string;
  province: string;
  elevationMeters: number;
  difficulty: DifficultyLevel;
  duration: string;
  description: string;
  image: VisualAsset;
  isPopular: boolean;
};

export function toDestinationSummary(destination: DestinationRecord): DestinationSummary {
  return {
    id: destination.id,
    slug: destination.slug,
    name: destination.name,
    routeName: destination.routeName,
    location: `${destination.city}, ${destination.province}`,
    province: destination.province,
    elevationMeters: destination.elevationMeters,
    difficulty: destination.difficulty,
    duration: destination.durationFromBasecamp,
    description: destination.description,
    image: destination.image,
    isPopular: destination.isPopular ?? false,
  };
}

export async function getFeaturedDestinations(): Promise<DestinationSummary[]> {
  const destinations = await getDestinationRepository().getAll();
  return destinations.map(toDestinationSummary);
}
