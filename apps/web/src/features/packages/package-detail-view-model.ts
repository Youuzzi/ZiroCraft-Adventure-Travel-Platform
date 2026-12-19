import type { TripExperience, TripType } from '@/features/travel/trip-taxonomy';
import type { VisualAsset } from '@/lib/visual-assets';

/** Frontend presentation model. This is not a ZiroCraft Core API contract. */
export type PackageDetailViewModel = {
  id: string;
  slug: string;
  name: string;
  destinationName: string;
  routeName?: string;
  tripType: TripType;
  experience?: TripExperience;
  description: string;
  duration?: string;
  elevationMeters?: number;
  difficulty?: string;
  gallery: VisualAsset[];
  meetingPoints: PackageMeetingPointViewModel[];
  tiers: PackageTierViewModel[];
  itineraries: PackageItineraryViewModel[];
  addOns: PackageAddOnViewModel[];
  preparationItems: string[];
  departures: PackageDepartureViewModel[];
};

export type PackageMeetingPointViewModel = {
  id: string;
  name: string;
  locationDescription?: string;
  transportDescription?: string;
};

export type PackageTierViewModel = {
  id: string;
  name: string;
  description?: string;
  meetingPointPrices: {
    meetingPointId: string;
    amount: number;
    currency: string;
  }[];
  inclusions: string[];
  exclusions: string[];
};

export type PackageItineraryViewModel = {
  id: string;
  meetingPointId?: string;
  duration?: string;
  steps: {
    day?: number;
    time?: string;
    title: string;
    description?: string;
  }[];
};

export type PackageAddOnViewModel = {
  id: string;
  name: string;
  description?: string;
  amount?: number;
  currency?: string;
};

export type PackageDepartureViewModel = {
  id: string;
  startsAt: string;
  meetingPointId: string;
  capacity?: number;
  remainingCapacity?: number;
  status: 'OPEN' | 'FULL' | 'CLOSED' | 'CANCELLED';
};
