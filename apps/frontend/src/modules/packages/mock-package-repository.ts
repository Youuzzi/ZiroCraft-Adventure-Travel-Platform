import type { PackageRepository } from '@/modules/packages/package-repository';
import type {
  PublicTravelProduct,
  PublicTravelProductSummary,
} from '@/modules/packages/public-travel-product-model';
import type { ManagedPackage } from '@/features/packages/package-cms-model';
import type { PackageManagementRepository } from '@/features/packages/package-management-repository';
import type { TravelPackage } from '@/features/packages/package-model';

const storageKey = 'nun-adventure:mock:packages:v1';
const changedEvent = 'nun-adventure:mock-packages-changed';

function isManagedPackage(value: unknown): value is ManagedPackage {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.isActive !== 'boolean' ||
    typeof record.isPopular !== 'boolean' ||
    typeof record.sortOrder !== 'number' ||
    (record.publicationStatus !== 'DRAFT' && record.publicationStatus !== 'PUBLISHED') ||
    !record.package ||
    typeof record.package !== 'object'
  )
    return false;

  const tripPackage = record.package as Record<string, unknown>;
  if (
    typeof tripPackage.id !== 'string' ||
    typeof tripPackage.slug !== 'string' ||
    typeof tripPackage.name !== 'string' ||
    typeof tripPackage.description !== 'string' ||
    !Array.isArray(tripPackage.meetingPoints) ||
    !Array.isArray(tripPackage.itinerary)
  )
    return false;

  if (!tripPackage.destination || typeof tripPackage.destination !== 'object') return false;
  const destination = tripPackage.destination as Record<string, unknown>;
  if (
    typeof destination.slug !== 'string' ||
    typeof destination.name !== 'string' ||
    typeof destination.city !== 'string' ||
    typeof destination.province !== 'string' ||
    !destination.image ||
    typeof destination.image !== 'object'
  )
    return false;
  const image = destination.image as Record<string, unknown>;
  return typeof image.src === 'string' && image.src.startsWith('/');
}

function readStoredPackages(): ManagedPackage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isManagedPackage) : [];
  } catch {
    return [];
  }
}

function writeStoredPackages(records: ManagedPackage[]): void {
  if (typeof window === 'undefined')
    throw new Error('Pengelolaan paket lokal hanya tersedia di browser.');
  window.localStorage.setItem(storageKey, JSON.stringify(records));
  window.dispatchEvent(new Event(changedEvent));
}

export function getMockPackageChangeEvent(): string {
  return changedEvent;
}

function toSummary(tripPackage: TravelPackage): PublicTravelProductSummary {
  return {
    id: tripPackage.id,
    slug: tripPackage.slug,
    participationType: tripPackage.tripType === 'OPEN' ? 'OPEN_TRIP' : 'PRIVATE_TRIP',
    revisionId: tripPackage.id,
    revisionNumber: 1,
    title: tripPackage.name,
    shortDescription: tripPackage.description,
    startingPrice: null,
    currency: null,
    destinations: [
      {
        id: tripPackage.destination.slug,
        slug: tripPackage.destination.slug,
        name: tripPackage.destination.name,
        region: tripPackage.destination.province,
      },
    ],
    experienceCategories: [
      {
        id: tripPackage.experience,
        slug: tripPackage.experience.toLowerCase().replaceAll('_', '-'),
        name: tripPackage.experience === 'ONE_DAY_TRIP' ? 'One Day Trip' : 'Camping',
      },
    ],
  };
}

function toPublicProduct(tripPackage: TravelPackage): PublicTravelProduct {
  const summary = toSummary(tripPackage);
  const days = tripPackage.itinerary.map((day) => ({
    dayNumber: day.day,
    title: day.title,
    description: null,
    items: day.activities.map((activity, index) => ({
      sortOrder: index,
      timeLabel: activity.time || null,
      title: activity.title,
      description: activity.description || null,
    })),
  }));
  return {
    ...summary,
    publishedAt: null,
    schemaVersion: 1,
    templateVersion: 1,
    content: {
      title: tripPackage.name,
      shortDescription: tripPackage.description,
      description: tripPackage.description,
      facilities: tripPackage.inclusions.map((name) => ({ name, isIncluded: true })),
      requirements: [],
      safetyNotices: [],
    },
    destinations: summary.destinations,
    experienceCategories: summary.experienceCategories,
    packages: [
      {
        id: tripPackage.id,
        code: 'A',
        name: tripPackage.name,
        description: tripPackage.description,
        terms: null,
        pricingUnit: 'PER_PARTICIPANT',
        currency: 'IDR',
        tiers: [],
        inclusions: tripPackage.inclusions.map((title, sortOrder) => ({
          title,
          description: null,
          sortOrder,
        })),
        exclusions: tripPackage.exclusions.map((title, sortOrder) => ({
          title,
          description: null,
          sortOrder,
        })),
        meetingPoints: tripPackage.meetingPoints.map((point) => ({
          id: point.id,
          code: point.id,
          name: point.name,
          address: '',
          additionalFeePerParticipant: point.additionalFeePerParticipant?.toFixed(2) ?? null,
          currency: 'IDR',
        })),
        addOns: [],
        itineraries: days.length
          ? [
              {
                id: tripPackage.id,
                title: 'Itinerary utama',
                summary: null,
                durationDays: days.length,
                days,
              },
            ]
          : [],
      },
    ],
    media: [
      {
        url: tripPackage.destination.image.src,
        usageRole: 'COVER',
        altText: tripPackage.destination.image.alt,
        caption: tripPackage.destination.image.caption,
        sortOrder: 0,
      },
    ],
  };
}

/** Local demo records are projected to the same product-level public view model. */
export class MockPackageRepository implements PackageRepository, PackageManagementRepository {
  async getAll(): Promise<PublicTravelProductSummary[]> {
    return readStoredPackages()
      .filter((record) => record.isActive && record.publicationStatus === 'PUBLISHED')
      .toSorted((a, b) => a.sortOrder - b.sortOrder)
      .map((record) => toSummary(record.package));
  }

  async getBySlug(slug: string): Promise<PublicTravelProduct | null> {
    const record = readStoredPackages().find(
      (item) =>
        item.isActive && item.publicationStatus === 'PUBLISHED' && item.package.slug === slug,
    );
    return record ? toPublicProduct(record.package) : null;
  }

  async getAllForManagement(): Promise<ManagedPackage[]> {
    return readStoredPackages().toSorted((a, b) => a.sortOrder - b.sortOrder);
  }

  async save(record: ManagedPackage): Promise<void> {
    const records = readStoredPackages();
    const existingIndex = records.findIndex((item) => item.package.id === record.package.id);
    if (existingIndex === -1) records.push(record);
    else records[existingIndex] = record;
    writeStoredPackages(records);
  }

  async remove(id: string): Promise<void> {
    writeStoredPackages(readStoredPackages().filter((item) => item.package.id !== id));
  }
}
