import { ApiError, apiRequest } from '@/lib/api/client';
import type { DemoTeamProfile, OperationalTeamRole } from '@/features/team/team-model';
import type { TeamRepository } from '@/features/team/team-repository';

type ApiMedia = {
  url: string;
  usageRole: string;
  altText: string | null;
  caption: string | null;
};

type ApiTeamMember = {
  slug: string;
  categoryCode: 'GUIDE' | 'ASSISTANT' | 'PORTER' | 'DOCUMENTER' | 'ADMIN';
  displayName: string;
  roleLabel?: string | null;
  biography?: string | null;
  experienceLabel?: string | null;
  experienceStartYear?: number | null;
  tripCount?: number | null;
  ratingValue?: number | null;
  reviewCount?: number | null;
  specialties: string[];
  credentials?: string[];
  portrait?: ApiMedia | null;
  gallery?: ApiMedia[];
  cta?: { label: string; whatsappUrl: string } | null;
};

type ApiList<T> = {
  data: T[];
  meta: { page: number; pageSize: number; totalItems: number; totalPages: number };
};

function toOperationalRole(code: ApiTeamMember['categoryCode']): OperationalTeamRole {
  const labels: Record<ApiTeamMember['categoryCode'], OperationalTeamRole> = {
    GUIDE: 'Guide',
    ASSISTANT: 'Assistant',
    PORTER: 'Porter',
    DOCUMENTER: 'Documenter',
    ADMIN: 'Admin',
  };
  return labels[code];
}

function toProfile(member: ApiTeamMember): DemoTeamProfile {
  const portrait = member.portrait ?? null;

  return {
    id: member.slug,
    slug: member.slug,
    name: member.displayName,
    operationalRoles: [toOperationalRole(member.categoryCode)],
    organizationalRoles: member.roleLabel ? [member.roleLabel] : [],
    skills: member.specialties ?? [],
    certifications: member.credentials ?? [],
    galleryUrls: member.gallery?.map((item) => item.url) ?? [],
    ...(member.cta ? { cta: member.cta } : {}),
    ...(member.experienceLabel ? { experienceLabel: member.experienceLabel } : {}),
    ...(member.experienceStartYear !== null && member.experienceStartYear !== undefined
      ? { experienceStartYear: member.experienceStartYear }
      : {}),
    ...(member.tripCount !== null && member.tripCount !== undefined
      ? { tripCount: member.tripCount }
      : {}),
    ...(member.ratingValue !== null && member.ratingValue !== undefined
      ? { ratingValue: member.ratingValue }
      : {}),
    ...(member.reviewCount !== null && member.reviewCount !== undefined
      ? { reviewCount: member.reviewCount }
      : {}),
    languages: [],
    status: 'ACTIVE',
    portraitStatus: portrait ? 'PUBLISHED_PORTRAIT' : 'PENDING_APPROVED_PORTRAIT',
    ...(portrait ? { portraitUrl: portrait.url } : {}),
    description:
      member.biography?.trim() ||
      member.experienceLabel?.trim() ||
      'Profil anggota tim NUN ADVENTURE.',
  };
}

export class ApiTeamRepository implements TeamRepository {
  async getAll(): Promise<DemoTeamProfile[]> {
    const result = await apiRequest<ApiList<ApiTeamMember>>(
      '/public/team-members?page=1&pageSize=100',
    );
    return result.data.map(toProfile);
  }

  async getBySlug(slug: string): Promise<DemoTeamProfile | null> {
    try {
      const result = await apiRequest<{ data: ApiTeamMember }>(
        `/public/team-members/${encodeURIComponent(slug)}`,
      );
      return toProfile(result.data);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }
}
