import type { DestinationRepository } from '@/features/destinations/destination-repository';
import type { ManagedDestination } from '@/features/destinations/destination-cms-model';
import type { DestinationManagementRepository } from '@/features/destinations/destination-management-repository';
import type { PublicDestinationRecord } from '@/features/destinations/destination-model';
const key = 'nun-adventure:mock:destinations:v1',
  eventName = 'nun-adventure:mock-destinations-changed';
function valid(v: unknown): v is ManagedDestination {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  if (
    typeof r.isActive !== 'boolean' ||
    typeof r.sortOrder !== 'number' ||
    !r.destination ||
    typeof r.destination !== 'object'
  )
    return false;
  const d = r.destination as Record<string, unknown>;
  return (
    typeof d.id === 'string' &&
    typeof d.slug === 'string' &&
    typeof d.name === 'string' &&
    typeof d.description === 'string' &&
    !!d.image &&
    Array.isArray(d.packages) &&
    Array.isArray(d.itinerary)
  );
}
function read() {
  if (typeof window === 'undefined') return [];
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? v.filter(valid) : [];
  } catch {
    return [];
  }
}
function write(v: ManagedDestination[]) {
  if (typeof window === 'undefined') throw Error('Browser only');
  window.localStorage.setItem(key, JSON.stringify(v));
  window.dispatchEvent(new Event(eventName));
}
export function getMockDestinationChangeEvent() {
  return eventName;
}
function project(r: ManagedDestination): PublicDestinationRecord {
  return {
    id: r.destination.id,
    slug: r.destination.slug,
    name: r.destination.name,
    description: r.destination.description,
    region: r.destination.province,
    cover: r.destination.image,
    products: r.destination.packages.map((p) => ({
      id: p.id,
      slug: p.id,
      title: p.name,
      shortDescription: p.description,
      participationType: p.tripType === 'OPEN' ? 'OPEN_TRIP' : 'PRIVATE_TRIP',
      experienceCategories: [
        { slug: p.experience.toLowerCase().replaceAll('_', '-'), name: p.experience },
      ],
      startingPrice: p.priceFrom === null ? null : String(p.priceFrom),
      currency: p.priceFrom === null ? null : 'IDR',
    })),
  };
}
export class MockDestinationRepository
  implements DestinationRepository, DestinationManagementRepository
{
  async getAll() {
    return read()
      .filter((r) => r.isActive && r.publicationStatus === 'PUBLISHED')
      .toSorted((a, b) => a.sortOrder - b.sortOrder)
      .map(project);
  }
  async getBySlug(s: string) {
    return (await this.getAll()).find((r) => r.slug === s) ?? null;
  }
  async getAllForManagement() {
    return read().toSorted((a, b) => a.sortOrder - b.sortOrder);
  }
  async save(r: ManagedDestination) {
    const a = read(),
      i = a.findIndex((x) => x.destination.id === r.destination.id);
    if (i < 0) a.push(r);
    else a[i] = r;
    write(a);
  }
  async remove(id: string) {
    write(read().filter((r) => r.destination.id !== id));
  }
}
