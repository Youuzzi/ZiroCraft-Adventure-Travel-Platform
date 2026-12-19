import type { PackageRepository } from '@/features/packages/package-repository';
import type { ManagedPackage } from '@/features/packages/package-cms-model';
import type { PackageManagementRepository } from '@/features/packages/package-management-repository';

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
  ) {
    return false;
  }

  const tripPackage = record.package as Record<string, unknown>;
  if (
    typeof tripPackage.id !== 'string' ||
    typeof tripPackage.slug !== 'string' ||
    typeof tripPackage.name !== 'string' ||
    typeof tripPackage.description !== 'string' ||
    !Array.isArray(tripPackage.meetingPoints) ||
    !Array.isArray(tripPackage.itinerary)
  ) {
    return false;
  }

  if (!tripPackage.destination || typeof tripPackage.destination !== 'object') return false;
  const destination = tripPackage.destination as Record<string, unknown>;
  if (
    typeof destination.slug !== 'string' ||
    typeof destination.name !== 'string' ||
    typeof destination.city !== 'string' ||
    typeof destination.province !== 'string' ||
    !destination.image ||
    typeof destination.image !== 'object'
  ) {
    return false;
  }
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
  if (typeof window === 'undefined') {
    throw new Error('Pengelolaan paket lokal hanya tersedia di browser.');
  }
  window.localStorage.setItem(storageKey, JSON.stringify(records));
  window.dispatchEvent(new Event(changedEvent));
}

export function getMockPackageChangeEvent(): string {
  return changedEvent;
}

/** Mock CMS and public catalog read the same browser-local records. */
export class MockPackageRepository implements PackageRepository, PackageManagementRepository {
  async getAll() {
    return readStoredPackages()
      .filter((record) => record.isActive && record.publicationStatus === 'PUBLISHED')
      .toSorted((a, b) => a.sortOrder - b.sortOrder)
      .map((record) => ({ ...record.package, isPopular: record.isPopular }));
  }

  async getBySlug(slug: string) {
    const records = await this.getAll();
    return records.find((record) => record.slug === slug) ?? null;
  }

  async getAllForManagement() {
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
    writeStoredPackages(readStoredPackages().filter((record) => record.package.id !== id));
  }
}
