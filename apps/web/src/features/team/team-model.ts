export const demoTeamCategories = [
  'Semua',
  'Guide',
  'Assistant',
  'Porter',
  'Documenter',
  'Admin',
] as const;

export type DemoTeamCategory = (typeof demoTeamCategories)[number];
export type OperationalTeamRole = Exclude<DemoTeamCategory, 'Semua'>;

export type DemoTeamProfile = {
  id: string;
  slug: string;
  name: string;
  operationalRoles: OperationalTeamRole[];
  organizationalRoles: string[];
  skills: string[];
  certifications: string[];
  languages: string[];
  status: 'DEMO';
  portraitStatus: 'PENDING_APPROVED_PORTRAIT';
  description: string;
};
