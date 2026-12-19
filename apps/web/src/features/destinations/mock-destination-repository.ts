import type { DestinationRepository } from '@/features/destinations/destination-repository';
import type { ManagedDestination } from '@/features/destinations/destination-cms-model';
import type { DestinationManagementRepository } from '@/features/destinations/destination-management-repository';

const storageKey = 'nun-adventure:mock:destinations:v1';
const changedEvent = 'nun-adventure:mock-destinations-changed';

function isManagedDestination(value: unknown): value is ManagedDestination {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.isActive !== 'boolean' ||
    typeof record.isPopular !== 'boolean' ||
    typeof record.sortOrder !== 'number' ||
    (record.publicationStatus !== 'DRAFT' && record.publicationStatus !== 'PUBLISHED') ||
    !record.destination ||
    typeof record.destination !== 'object'
  )
    return false;
  const destination = record.destination as Record<string, unknown>;
  return (
    typeof destination.id === 'string' &&
    typeof destination.slug === 'string' &&
    typeof destination.name === 'string' &&
    typeof destination.description === 'string' &&
    !!destination.image &&
    typeof destination.image === 'object' &&
    Array.isArray(destination.packages) &&
    Array.isArray(destination.itinerary)
  );
}

function readStoredDestinations(): ManagedDestination[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isManagedDestination) : [];
  } catch {
    return [];
  }
}

function writeStoredDestinations(records: ManagedDestination[]): void {
  if (typeof window === 'undefined') throw new Error('Destinasi lokal hanya tersedia di browser.');
  window.localStorage.setItem(storageKey, JSON.stringify(records));
  window.dispatchEvent(new Event(changedEvent));
}

export function getMockDestinationChangeEvent(): string {
  return changedEvent;
}

export class MockDestinationRepository
  implements DestinationRepository, DestinationManagementRepository
{
  async getAll() {
    return readStoredDestinations()
      .filter((record) => record.isActive && record.publicationStatus === 'PUBLISHED')
      .toSorted((a, b) => a.sortOrder - b.sortOrder)
      .map((record) => ({ ...record.destination, isPopular: record.isPopular }));
  }

  async getBySlug(slug: string) {
    const records = await this.getAll();
    return records.find((record) => record.slug === slug) ?? null;
  }

  async getAllForManagement() {
    return readStoredDestinations().toSorted((a, b) => a.sortOrder - b.sortOrder);
  }

  async save(record: ManagedDestination): Promise<void> {
    const records = readStoredDestinations();
    const index = records.findIndex((item) => item.destination.id === record.destination.id);
    if (index === -1) records.push(record);
    else records[index] = record;
    writeStoredDestinations(records);
  }

  async remove(id: string): Promise<void> {
    writeStoredDestinations(
      readStoredDestinations().filter((record) => record.destination.id !== id),
    );
  }
}
