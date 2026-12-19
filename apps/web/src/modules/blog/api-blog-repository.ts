import type { TravelArticle } from '@/features/blog/blog-model';
import type { BlogRepository } from '@/features/blog/blog-repository';

/** Article is explicitly outside the current CMS V1 runtime contract. */
export class ApiBlogRepository implements BlogRepository {
  async getAll(): Promise<TravelArticle[]> {
    return [];
  }

  async getBySlug(): Promise<TravelArticle | null> {
    return null;
  }
}
