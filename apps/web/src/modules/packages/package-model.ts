import type { DifficultyLevel, DestinationRecord } from '@/features/destinations/destination-model';
import type { TripExperience, TripType } from '@/features/travel/trip-taxonomy';

export type TravelPackage = {
  id: string;
  slug: string;
  name: string;
  description: string;
  tripType: TripType;
  experience: TripExperience;
  difficulty: DifficultyLevel;
  duration: string;
  destination: Pick<DestinationRecord, 'slug' | 'name' | 'city' | 'province' | 'image' | 'gallery'>;
  /** Additional Meeting Point fee per participant; added to the selected package price. */
  meetingPoints: { id: string; name: string; additionalFeePerParticipant: number | null }[];
  itinerary: DestinationRecord['itinerary'];
  inclusions: string[];
  exclusions: string[];
  equipment: string[];
  addOns: string[];
  /** CMS display metadata; not a pricing or booking rule. */
  isPopular?: boolean;
};
