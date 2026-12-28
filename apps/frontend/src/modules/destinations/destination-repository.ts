import type { PublicDestinationRecord } from '@/features/destinations/destination-model';
export interface DestinationRepository { getAll():Promise<PublicDestinationRecord[]>; getBySlug(slug:string):Promise<PublicDestinationRecord|null>; }
export class BackendContractUnavailableError extends Error { constructor(domain:string){super(`The backend ${domain} contract has not been confirmed.`);this.name='BackendContractUnavailableError';} }
