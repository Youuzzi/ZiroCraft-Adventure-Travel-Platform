import { getDataRepositories } from '@/lib/data-provider';

export function getBlogRepository() {
  return getDataRepositories().blog;
}
