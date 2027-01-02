export type PublicTravelProductSummary = {
  id: string;
  slug: string;
  participationType: 'OPEN_TRIP' | 'PRIVATE_TRIP';
  revisionId: string;
  revisionNumber: number;
  title: string;
  shortDescription: string | null;
  startingPrice: string | null;
  currency: string | null;
  destinations: { id: string; slug: string; name: string; region: string | null }[];
  experienceCategories: { id: string; slug: string; name: string }[];
};

export type PublicTravelProduct = Pick<
  PublicTravelProductSummary,
  | 'id'
  | 'slug'
  | 'participationType'
  | 'revisionId'
  | 'revisionNumber'
  | 'destinations'
  | 'experienceCategories'
> & {
  publishedAt: string | null;
  participantRequirements?: { registeredAddressRequired: boolean };
  schemaVersion: number;
  templateVersion: number;
  content: {
    title: string;
    shortDescription?: string | null;
    description: string;
    highlights?: { title: string; description?: string | null }[];
    facilities?: { name: string; description?: string | null; isIncluded: boolean }[];
    requirements?: { title: string; description?: string | null; isMandatory: boolean }[];
    safetyNotices?: { title: string; content: string; severity: 'INFO' | 'WARNING' | 'CRITICAL' }[];
  };
  destinations: PublicTravelProductSummary['destinations'];
  experienceCategories: PublicTravelProductSummary['experienceCategories'];
  packages: {
    id: string;
    code: 'A' | 'B' | 'C';
    name: string;
    description: string | null;
    terms: string | null;
    pricingUnit: 'PER_PARTICIPANT';
    currency: string;
    tiers: {
      id: string;
      minParticipants: number;
      maxParticipants: number | null;
      unitAmount: string;
    }[];
    inclusions: { title: string; description: string | null; sortOrder: number }[];
    exclusions: { title: string; description: string | null; sortOrder: number }[];
    meetingPoints: {
      id: string;
      code: string;
      name: string;
      address: string;
      additionalFeePerParticipant: string | null;
      currency: string;
    }[];
    addOns: {
      productAddOnId: string;
      addOnId: string;
      code: string;
      name: string;
      pricingUnit: 'PER_PARTICIPANT' | 'PER_BOOKING' | 'PER_UNIT' | 'PER_GUIDE';
      unitAmount: string;
      currency: string;
      minQuantity: number;
      maxQuantity: number | null;
      eligibleDepartureIds: string[];
    }[];
    itineraries: {
      id: string;
      title: string;
      summary: string | null;
      durationDays: number;
      days: {
        dayNumber: number;
        title: string;
        description: string | null;
        items: {
          sortOrder: number;
          timeLabel: string | null;
          title: string;
          description: string | null;
        }[];
      }[];
    }[];
  }[];
  media: {
    url: string;
    usageRole: string;
    altText: string | null;
    caption: string | null;
    sortOrder: number;
  }[];
};

export type PublicTravelProductRepository = {
  getAll(): Promise<PublicTravelProductSummary[]>;
  getBySlug(slug: string): Promise<PublicTravelProduct | null>;
};
