import type { DemoTeamProfile } from '@/features/team/model';

export interface TeamRepository {
  getAll(): Promise<DemoTeamProfile[]>;
  getBySlug(slug: string): Promise<DemoTeamProfile | null>;
}
