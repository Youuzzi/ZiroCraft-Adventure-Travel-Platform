import { getDataRepositories } from '@/lib/data-provider';

export function getDestinationRepository() {
  return getDataRepositories().destinations;
}
