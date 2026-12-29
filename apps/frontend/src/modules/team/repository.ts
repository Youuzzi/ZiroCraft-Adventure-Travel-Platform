import type { DemoTeamProfile } from '@/modules/team/model';

export interface TeamRepository {
  getAll(): Promise<DemoTeamProfile[]>;
  getBySlug(slug: string): Promise<DemoTeamProfile | null>;
}
