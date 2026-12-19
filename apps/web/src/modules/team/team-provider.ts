import { getDataRepositories } from '@/lib/data-provider';

export function getTeamRepository() {
  return getDataRepositories().team;
}
