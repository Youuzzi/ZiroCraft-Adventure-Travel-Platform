import type { DemoTeamProfile } from '@/features/team/team-model';

export interface TeamRepository {
  getAll(): Promise<DemoTeamProfile[]>;
  getBySlug(slug: string): Promise<DemoTeamProfile | null>;
}
