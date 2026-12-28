/** Raised when a frontend adapter has no confirmed backend write contract yet. */
export class BackendContractUnavailableError extends Error {
  constructor(domain: string) {
    super(`The backend ${domain} contract has not been confirmed.`);
    this.name = 'BackendContractUnavailableError';
  }
}
