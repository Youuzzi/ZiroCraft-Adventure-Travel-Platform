export type CrewProfileOption = {
  id: string;
  fullName: string;
  publicBio: string | null;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export async function fetchAllActiveCrewProfiles(
  fetchPage: (offset: number, limit: number) => Promise<CrewProfileOption[]>,
): Promise<CrewProfileOption[]> {
  const pageSize = 100;
  const profiles: CrewProfileOption[] = [];
  let offset = 0;

  while (true) {
    const page = await fetchPage(offset, pageSize);
    profiles.push(...page);
    if (page.length < pageSize) return profiles;
    offset += pageSize;
  }
}
