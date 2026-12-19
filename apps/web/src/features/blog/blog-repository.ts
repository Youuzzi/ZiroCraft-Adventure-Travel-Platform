import type { TravelArticle } from '@/features/blog/blog-model';

export interface BlogRepository {
  getAll(): Promise<TravelArticle[]>;
  getBySlug(slug: string): Promise<TravelArticle | null>;
}
