import type { DestinationRecord } from '@/features/destinations/destination-model';

export interface DestinationRepository {
  getAll(): Promise<DestinationRecord[]>;
  getBySlug(slug: string): Promise<DestinationRecord | null>;
}

export class BackendContractUnavailableError extends Error {
  constructor(domain: string) {
    super(`The backend ${domain} contract has not been confirmed.`);
    this.name = 'BackendContractUnavailableError';
  }
}
