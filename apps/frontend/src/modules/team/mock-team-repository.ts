import type { TeamRepository } from '@/modules/team/repository';

export class MockTeamRepository implements TeamRepository {
  async getAll() {
    return [];
  }

  async getBySlug(slug: string) {
    void slug;
    return null;
  }
}
