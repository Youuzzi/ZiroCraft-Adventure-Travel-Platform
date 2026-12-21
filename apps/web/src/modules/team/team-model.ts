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
  status: 'DEMO' | 'ACTIVE';
  portraitStatus: 'PENDING_APPROVED_PORTRAIT' | 'PUBLISHED_PORTRAIT';
  portraitUrl?: string;
  galleryUrls?: string[];
  cta?: { label: string; whatsappUrl: string };
  experienceLabel?: string;
  experienceStartYear?: number;
  tripCount?: number;
  ratingValue?: number;
  reviewCount?: number;
  description: string;
};
