import type { BlogRepository } from '@/features/blog/blog-repository';

/** Public blog stays empty until NUN approves the editorial content. */
export class MockBlogRepository implements BlogRepository {
  async getAll() {
    return [];
  }

  async getBySlug() {
    return null;
  }
}
