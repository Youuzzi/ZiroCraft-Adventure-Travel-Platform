import { getDataRepositories } from '@/lib/data-provider';

export function getPackageRepository() {
  return getDataRepositories().packages;
}
