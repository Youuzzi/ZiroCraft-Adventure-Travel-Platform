import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import type { TravelArticle } from '@/features/blog/blog-model';
import type { BlogRepository } from '@/features/blog/blog-repository';

/** Waiting for a verified content operation and DTO mapping in backend OpenAPI. */
export class ApiBlogRepository implements BlogRepository {
  async getAll(): Promise<TravelArticle[]> {
    throw new BackendContractUnavailableError('blog content');
  }

  async getBySlug(): Promise<TravelArticle | null> {
    throw new BackendContractUnavailableError('article detail');
  }
}
