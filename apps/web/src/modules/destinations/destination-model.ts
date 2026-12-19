import type { VisualAsset } from '@/lib/visual-assets';
import type { TripExperience, TripType } from '@/features/travel/trip-taxonomy';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type DestinationPackage = {
  id: string;
  name: string;
  tripType: TripType;
  experience: TripExperience;
  priceFrom: number | null;
  description: string;
  includes: string[];
};

export type DestinationMeetingPoint = {
  name: string;
  prices: Record<string, number | null>;
};

export type ItineraryActivity = {
  time: string;
  title: string;
  description: string;
};

export type ItineraryDay = {
  day: number;
  title: string;
  activities: ItineraryActivity[];
};

export type DestinationItineraryOption = {
  id: string;
  label: string;
  days: ItineraryDay[];
};

export type DestinationRecord = {
  id: string;
  slug: string;
  name: string;
  routeName: string;
  city: string;
  regency: string;
  province: string;
  elevationMeters: number;
  difficulty: DifficultyLevel;
  durationFromJakarta: string;
  durationFromBasecamp: string;
  description: string;
  routeCharacter: string;
  image: VisualAsset;
  gallery?: VisualAsset[];
  overviewParagraphs?: string[];
  routeStages?: { name: string; description: string }[];
  faqs?: { question: string; answer: string }[];
  packages: DestinationPackage[];
  meetingPoints: DestinationMeetingPoint[];
  itinerary: ItineraryDay[];
  itineraryOptions?: DestinationItineraryOption[];
  included: string[];
  excluded: string[];
  equipment: string[];
  addOns: string[];
  /** Metadata for editorial ordering in the public catalog. */
  isPopular?: boolean;
};
