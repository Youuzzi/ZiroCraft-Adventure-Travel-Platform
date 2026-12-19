import { BackendContractUnavailableError } from '@/features/destinations/destination-repository';
import type { DemoTeamProfile } from '@/features/team/team-model';
import type { TeamRepository } from '@/features/team/team-repository';

/** Waiting for verified team operations and DTO mapping in backend OpenAPI. */
export class ApiTeamRepository implements TeamRepository {
  async getAll(): Promise<DemoTeamProfile[]> {
    throw new BackendContractUnavailableError('team directory');
  }

  async getBySlug(): Promise<DemoTeamProfile | null> {
    throw new BackendContractUnavailableError('team profile');
  }
}
