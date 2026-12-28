import { ApiError, apiRequest } from '@/lib/api/client';
import { BackendContractUnavailableError } from '@/lib/api/errors';
import type { PublicDestinationRecord } from '@/features/destinations/destination-model';
import type { DestinationRepository } from '@/features/destinations/destination-repository';
import type { DestinationManagementRepository } from '@/features/destinations/destination-management-repository';
import type { ManagedDestination } from '@/features/destinations/destination-cms-model';
type List<T> = {
  data: T[];
  meta: { page: number; pageSize: number; totalItems: number; totalPages: number };
};
type Item<T> = { data: T; meta: { requestId?: string } };
type ApiDestination = Omit<PublicDestinationRecord, 'cover'> & {
  cover: { url: string; altText: string | null; caption: string | null };
};
function project(v: ApiDestination): PublicDestinationRecord {
  return {
    ...v,
    cover: {
      src: v.cover.url,
      alt: v.cover.altText ?? v.name,
      caption: v.cover.caption ?? '',
      photographer: '',
      photoHref: '',
      source: 'NUN ADVENTURE',
      sourceHref: '',
    },
  };
}
export class ApiDestinationRepository
  implements DestinationRepository, DestinationManagementRepository
{
  async getAll() {
    const r = await apiRequest<List<ApiDestination>>('/public/destinations?page=1&pageSize=100');
    return r.data.map(project);
  }
  async getBySlug(slug: string) {
    try {
      return project(
        (await apiRequest<Item<ApiDestination>>(`/public/destinations/${encodeURIComponent(slug)}`))
          .data,
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }
  async getAllForManagement(): Promise<ManagedDestination[]> {
    return [];
  }
  async save(): Promise<void> {
    throw new BackendContractUnavailableError('destination management');
  }
  async remove(): Promise<void> {
    throw new BackendContractUnavailableError('destination management');
  }
}
