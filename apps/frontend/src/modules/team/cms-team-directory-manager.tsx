'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, apiBlobRequest, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';

type Envelope<T> = {
  data: T;
  meta?: { page?: number; pageSize?: number; totalItems?: number; totalPages?: number };
};
type CategoryCode = 'GUIDE' | 'ASSISTANT' | 'PORTER' | 'DOCUMENTER' | 'ADMIN';
type Credential = {
  name: string;
  issuer?: string | null;
  year?: number | null;
  displayNote?: string | null;
};
type TeamContent = {
  displayName: string;
  roleLabel?: string | null;
  biography?: string | null;
  experienceLabel?: string | null;
  experienceStartYear?: number | null;
  tripCount?: number | null;
  ratingValue?: number | null;
  reviewCount?: number | null;
  specialties: string[];
  credentials: Credential[];
};
type TeamMediaAssociation = {
  mediaAssetId: string;
  usageRole: 'PORTRAIT' | 'GALLERY_IMAGE';
  sortOrder: number;
  altText?: string | null;
  caption?: string | null;
};
type ProfileSummary = {
  teamMemberProfileId: string;
  slug: string;
  categoryCode: CategoryCode;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  sortOrder: number;
  version: number;
  currentDraftRevisionId: string | null;
  publishedRevisionId: string | null;
  draft: { content: TeamContent } | null;
  published: { content: TeamContent } | null;
};
type TeamRevision = {
  revisionId: string;
  revisionNumber: number;
  status: string;
  content: TeamContent;
  mediaAssociations: TeamMediaAssociation[];
  publishedAt: string | null;
};
type ProfileDetail = Omit<ProfileSummary, 'draft' | 'published'> & { revisions: TeamRevision[] };
type PreviewMedia = TeamMediaAssociation & { safeVariantReady: boolean };
type TeamPreview = {
  teamMemberProfileId: string;
  revisionId: string;
  slug: string;
  content: TeamContent;
  media: PreviewMedia[];
  previewOnly: true;
};
type MediaItem = {
  mediaAssetId: string;
  originalFilename: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  scanStatus: string;
  publicDeliveryBlocked: boolean;
  deleted: boolean;
};
type ProfileListResponse = {
  data: ProfileSummary[];
  meta: { page: number; pageSize: number; totalItems: number; totalPages: number };
};

const emptyContent = (displayName = ''): TeamContent => ({
  displayName,
  roleLabel: null,
  biography: null,
  experienceLabel: null,
  experienceStartYear: null,
  tripCount: null,
  ratingValue: null,
  reviewCount: null,
  specialties: [],
  credentials: [],
});
const field =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20';
const label = 'grid gap-1 text-xs font-medium text-slate-700';
const primaryButton =
  'inline-flex min-h-10 items-center justify-center bg-forest px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButton =
  'inline-flex min-h-10 items-center justify-center border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 disabled:cursor-not-allowed disabled:opacity-50';
const categories: { code: CategoryCode; label: string }[] = [
  { code: 'GUIDE', label: 'Guide' },
  { code: 'ASSISTANT', label: 'Asisten' },
  { code: 'PORTER', label: 'Porter' },
  { code: 'DOCUMENTER', label: 'Dokumenter' },
  { code: 'ADMIN', label: 'Admin' },
];

function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'MFA_STEP_UP_REQUIRED')
      return 'Verifikasi MFA diperlukan. Masukkan kode authenticator.';
    if (error.status === 403)
      return 'Akun tidak memiliki permission untuk tindakan Team Directory ini.';
    if (error.status === 404)
      return 'Profil atau media preview tidak ditemukan atau tidak lagi tersedia.';
    if (error.status === 409)
      return 'Data berubah di sesi lain. Muat ulang profil sebelum mencoba kembali.';
    return 'Permintaan Team Directory gagal: ' + error.code;
  }
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Silakan coba lagi.';
}

function parseOptionalNumber(value: string): number | null {
  return value.trim() === '' ? null : Number(value);
}

function slugFromName(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 180);
}

export function CmsTeamDirectoryManager() {
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState('');
  const [detail, setDetail] = useState<ProfileDetail | null>(null);
  const [content, setContent] = useState<TeamContent>(emptyContent());
  const [specialtiesText, setSpecialtiesText] = useState('');
  const [credentialsText, setCredentialsText] = useState('');
  const [mediaAssociations, setMediaAssociations] = useState<TeamMediaAssociation[]>([]);
  const [portraitAltText, setPortraitAltText] = useState('');
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [preview, setPreview] = useState<TeamPreview | null>(null);
  const [previewedRevisionId, setPreviewedRevisionId] = useState<string | null>(null);
  const [previewMediaUrls, setPreviewMediaUrls] = useState<Record<string, string>>({});
  const [mfaCode, setMfaCode] = useState('');
  const [archiveReason, setArchiveReason] = useState('');
  const [createSlug, setCreateSlug] = useState('');
  const [createName, setCreateName] = useState('');
  const [createCategory, setCreateCategory] = useState<CategoryCode>('GUIDE');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [orderDirty, setOrderDirty] = useState(false);
  const [canReorder, setCanReorder] = useState(true);

  const loadProfiles = useCallback(async () => {
    const first = await apiRequest<ProfileListResponse>('/admin/team-members?page=1&pageSize=100');
    const items = [...first.data];
    if (first.meta.totalPages > 1) {
      const second = await apiRequest<ProfileListResponse>(
        '/admin/team-members?page=2&pageSize=100',
      );
      items.push(...second.data);
    }
    setProfiles(items);
    setCanReorder(first.meta.totalItems <= 200);
    setSelectedProfileId((current) =>
      current && items.some((item) => item.teamMemberProfileId === current)
        ? current
        : (items[0]?.teamMemberProfileId ?? ''),
    );
  }, []);

  const loadMedia = useCallback(async () => {
    try {
      const response = await apiRequest<Envelope<{ items: MediaItem[] }>>(
        '/admin/cms/media?page=1&pageSize=100&scanStatus=CLEAN',
      );
      setMediaItems(
        response.data.items.filter((item) => !item.deleted && item.scanStatus === 'CLEAN'),
      );
    } catch {
      setMediaItems([]);
    }
  }, []);

  const loadDetail = useCallback(async (profileId: string) => {
    try {
      const response = await apiRequest<Envelope<ProfileDetail>>(
        '/admin/team-members/' + encodeURIComponent(profileId),
      );
      const next = response.data;
      setDetail(next);
      const revision =
        next.revisions.find((item) => item.revisionId === next.currentDraftRevisionId) ??
        next.revisions.find((item) => item.revisionId === next.publishedRevisionId) ??
        null;
      const nextContent = revision?.content ?? emptyContent();
      setContent(nextContent);
      setSpecialtiesText((nextContent.specialties ?? []).join('\n'));
      setCredentialsText(
        (nextContent.credentials ?? [])
          .map((item) =>
            [item.name, item.issuer ?? '', item.year ?? '', item.displayNote ?? ''].join(' | '),
          )
          .join('\n'),
      );
      const nextMedia = revision?.mediaAssociations ?? [];
      setMediaAssociations(nextMedia);
      setPortraitAltText(nextMedia.find((item) => item.usageRole === 'PORTRAIT')?.altText ?? '');
      setPreview(null);
      setPreviewedRevisionId(null);
      setPreviewMediaUrls({});
      setMessage('');
    } catch (error) {
      setMessage(errorText(error));
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initialize() {
      setLoading(true);
      try {
        await Promise.all([loadProfiles(), loadMedia()]);
      } catch (error) {
        if (active) setMessage(errorText(error));
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    return () => {
      active = false;
    };
  }, [loadProfiles, loadMedia]);

  useEffect(() => {
    if (selectedProfileId) void loadDetail(selectedProfileId);
    else setDetail(null);
  }, [selectedProfileId, loadDetail]);

  useEffect(
    () => () => {
      Object.values(previewMediaUrls).forEach((url) => URL.revokeObjectURL(url));
    },
    [previewMediaUrls],
  );

  const portrait = mediaAssociations.find((item) => item.usageRole === 'PORTRAIT');
  const galleryItems = mediaAssociations
    .filter((item) => item.usageRole === 'GALLERY_IMAGE')
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const isArchived = detail?.status === 'ARCHIVED';

  function invalidatePreview() {
    setPreview(null);
    setPreviewedRevisionId(null);
    setPreviewMediaUrls({});
  }

  function updateContent<K extends keyof TeamContent>(key: K, value: TeamContent[K]) {
    setContent((current) => ({ ...current, [key]: value }));
    invalidatePreview();
  }

  function setPortrait(mediaAssetId: string) {
    setMediaAssociations((current) => [
      ...current.filter((item) => item.usageRole !== 'PORTRAIT'),
      ...(mediaAssetId
        ? [
            {
              mediaAssetId,
              usageRole: 'PORTRAIT' as const,
              sortOrder: 0,
              altText: portraitAltText.trim() || null,
              caption: null,
            },
          ]
        : []),
    ]);
    invalidatePreview();
  }

  function updatePortraitAltText(value: string) {
    setPortraitAltText(value);
    setMediaAssociations((current) =>
      current.map((item) =>
        item.usageRole === 'PORTRAIT' ? { ...item, altText: value.trim() || null } : item,
      ),
    );
    invalidatePreview();
  }

  function toggleGallery(mediaAssetId: string, checked: boolean) {
    setMediaAssociations((current) => {
      const existing = current.filter((item) => item.usageRole === 'GALLERY_IMAGE');
      const next = checked
        ? [
            ...existing,
            {
              mediaAssetId,
              usageRole: 'GALLERY_IMAGE' as const,
              sortOrder: existing.length * 10,
              altText: null,
              caption: null,
            },
          ]
        : existing.filter((item) => item.mediaAssetId !== mediaAssetId);
      const normalized = next.map((item, index) => ({ ...item, sortOrder: index * 10 }));
      return [...current.filter((item) => item.usageRole !== 'GALLERY_IMAGE'), ...normalized];
    });
    invalidatePreview();
  }

  function updateGalleryItem(
    mediaAssetId: string,
    patch: Partial<Pick<TeamMediaAssociation, 'sortOrder' | 'altText' | 'caption'>>,
  ) {
    setMediaAssociations((current) =>
      current.map((item) =>
        item.usageRole === 'GALLERY_IMAGE' && item.mediaAssetId === mediaAssetId
          ? { ...item, ...patch }
          : item,
      ),
    );
    invalidatePreview();
  }

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!createName.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(createSlug)) {
      setMessage('Nama wajib diisi dan slug harus huruf kecil, angka, serta tanda hubung.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const response = await apiRequest<Envelope<{ teamMemberProfileId: string }>>(
        '/admin/team-members',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            slug: createSlug,
            categoryCode: createCategory,
            contentSnapshot: emptyContent(createName.trim()),
          }),
        },
      );
      await loadProfiles();
      setSelectedProfileId(response.data.teamMemberProfileId);
      setCreateName('');
      setCreateSlug('');
      setMessage(
        'Profil dibuat sebagai INACTIVE dengan revisi DRAFT. Profil belum tampil di website.',
      );
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  function buildContentSnapshot(): TeamContent | null {
    const specialties = specialtiesText
      .split('\n')
      .map((value) => value.trim())
      .filter(Boolean);
    if (specialties.length > 20 || new Set(specialties).size !== specialties.length) {
      setMessage('Spesialisasi maksimal 20 item dan tidak boleh duplikat.');
      return null;
    }
    const credentials: Credential[] = [];
    for (const line of credentialsText.split('\n').filter((value) => value.trim())) {
      const [name, issuer, year, displayNote] = line.split('|').map((value) => value.trim());
      const parsedYear = year ? Number(year) : null;
      if (
        !name ||
        (parsedYear !== null &&
          (!Number.isSafeInteger(parsedYear) ||
            parsedYear < 1900 ||
            parsedYear > new Date().getFullYear()))
      ) {
        setMessage('Setiap kredensial memerlukan nama; tahun harus bilangan bulat yang valid.');
        return null;
      }
      credentials.push({
        name,
        issuer: issuer || null,
        year: parsedYear,
        displayNote: displayNote || null,
      });
    }
    if (credentials.length > 30) {
      setMessage('Kredensial maksimal 30 item.');
      return null;
    }
    const next = {
      ...content,
      displayName: content.displayName.trim(),
      roleLabel: content.roleLabel?.trim() || null,
      biography: content.biography?.trim() || null,
      experienceLabel: content.experienceLabel?.trim() || null,
      experienceStartYear: content.experienceStartYear ?? null,
      tripCount: content.tripCount ?? null,
      ratingValue: content.ratingValue ?? null,
      reviewCount: content.reviewCount ?? null,
      specialties,
      credentials,
    };
    const integerFields = [next.experienceStartYear, next.tripCount, next.reviewCount].filter(
      (value) => value !== null,
    );
    if (integerFields.some((value) => !Number.isSafeInteger(value))) {
      setMessage(
        'Tahun pengalaman, jumlah perjalanan, dan jumlah ulasan harus berupa bilangan bulat.',
      );
      return null;
    }
    if (
      next.ratingValue !== null &&
      (!Number.isFinite(next.ratingValue) || next.ratingValue < 0 || next.ratingValue > 5)
    ) {
      setMessage('Rating editorial harus berada pada rentang 0–5.');
      return null;
    }
    return next;
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || isArchived) return;
    if (!content.displayName.trim()) {
      setMessage('Nama anggota tim wajib diisi.');
      return;
    }
    if (portrait && !portraitAltText.trim()) {
      setMessage('Isi alt text foto utama.');
      return;
    }
    if (galleryItems.length > 20) {
      setMessage('Galeri maksimal 20 foto.');
      return;
    }
    const nextContent = buildContentSnapshot();
    if (!nextContent) return;
    if ((nextContent.ratingValue === null) !== (nextContent.reviewCount === null)) {
      setMessage('Rating dan jumlah ulasan harus diisi bersama atau dikosongkan bersama.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const response = await apiRequest<Envelope<{ revisionId: string; revisionNumber: number }>>(
        '/admin/team-members/' + encodeURIComponent(detail.teamMemberProfileId) + '/draft',
        {
          method: 'PUT',
          body: JSON.stringify({
            expectedRevisionId: detail.currentDraftRevisionId,
            contentSnapshot: nextContent,
            mediaAssociations,
          }),
        },
      );
      invalidatePreview();
      setMessage(
        'Draft profil tersimpan sebagai revisi ' +
          response.data.revisionNumber +
          '. Belum dipublikasikan.',
      );
      await loadDetail(detail.teamMemberProfileId);
      await loadProfiles();
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  async function previewDraft() {
    if (!detail?.currentDraftRevisionId) {
      setMessage('Simpan draft terlebih dahulu sebelum preview.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const response = await apiRequest<Envelope<TeamPreview>>(
        '/admin/team-members/' + encodeURIComponent(detail.teamMemberProfileId) + '/preview',
        {
          method: 'POST',
          body: JSON.stringify({ revisionId: detail.currentDraftRevisionId }),
        },
      );
      const urls: Record<string, string> = {};
      await Promise.all(
        response.data.media
          .filter((item) => item.safeVariantReady)
          .map(async (item) => {
            try {
              const blob = await apiBlobRequest(
                '/admin/team-members/' +
                  encodeURIComponent(detail.teamMemberProfileId) +
                  '/preview-media/' +
                  encodeURIComponent(item.mediaAssetId) +
                  '?revisionId=' +
                  encodeURIComponent(response.data.revisionId),
              );
              urls[item.mediaAssetId] = URL.createObjectURL(blob);
            } catch {
              // Metadata remains available if an individual authorized media stream is unavailable.
            }
          }),
      );
      setPreviewMediaUrls(urls);
      setPreview(response.data);
      setPreviewedRevisionId(response.data.revisionId);
      setMessage(
        'Preview privat berhasil dimuat. Foto hanya tersedia di sesi Admin dan tidak menjadi URL publik.',
      );
    } catch (error) {
      invalidatePreview();
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  async function requireStepUp() {
    if (!mfaCode.trim())
      throw new Error('Masukkan kode authenticator untuk melanjutkan tindakan ini.');
    await verifyStepUp(mfaCode.trim());
    setMfaCode('');
  }

  async function publishProfile() {
    if (!detail?.currentDraftRevisionId || previewedRevisionId !== detail.currentDraftRevisionId)
      return;
    setSaving(true);
    setMessage('');
    try {
      await requireStepUp();
      await apiRequest<Envelope<unknown>>(
        '/admin/team-members/' + encodeURIComponent(detail.teamMemberProfileId) + '/publish',
        {
          method: 'POST',
          body: JSON.stringify({ expectedRevisionId: detail.currentDraftRevisionId }),
        },
      );
      invalidatePreview();
      setMessage('Profil berhasil dipublikasikan dan menjadi ACTIVE.');
      await loadProfiles();
      await loadDetail(detail.teamMemberProfileId);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  async function unpublishProfile() {
    if (!detail?.publishedRevisionId || detail.status !== 'ACTIVE') return;
    if (!window.confirm('Tarik profil ini dari direktori publik?')) return;
    setSaving(true);
    setMessage('');
    try {
      await requireStepUp();
      await apiRequest<Envelope<unknown>>(
        '/admin/team-members/' + encodeURIComponent(detail.teamMemberProfileId) + '/unpublish',
        {
          method: 'POST',
          body: JSON.stringify({ expectedPublishedRevisionId: detail.publishedRevisionId }),
        },
      );
      invalidatePreview();
      setMessage('Profil menjadi INACTIVE dan tidak tampil di direktori publik.');
      await loadProfiles();
      await loadDetail(detail.teamMemberProfileId);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  async function reactivateProfile() {
    if (
      !detail?.publishedRevisionId ||
      detail.status !== 'INACTIVE' ||
      detail.currentDraftRevisionId
    )
      return;
    setSaving(true);
    setMessage('');
    try {
      await requireStepUp();
      await apiRequest<Envelope<unknown>>(
        '/admin/team-members/' + encodeURIComponent(detail.teamMemberProfileId) + '/publish',
        {
          method: 'POST',
          body: JSON.stringify({ expectedRevisionId: detail.publishedRevisionId }),
        },
      );
      setMessage('Profil aktif kembali menggunakan published revision yang sama.');
      await loadProfiles();
      await loadDetail(detail.teamMemberProfileId);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  async function archiveProfile() {
    if (!detail || detail.status === 'ARCHIVED') return;
    if (archiveReason.trim().length < 10) {
      setMessage('Alasan arsip minimal 10 karakter.');
      return;
    }
    if (!window.confirm('Arsipkan profil secara permanen? Status ARCHIVED tidak dapat dipulihkan.'))
      return;
    setSaving(true);
    setMessage('');
    try {
      await requireStepUp();
      await apiRequest<Envelope<unknown>>(
        '/admin/team-members/' + encodeURIComponent(detail.teamMemberProfileId) + '/archive',
        {
          method: 'POST',
          body: JSON.stringify({ expectedVersion: detail.version, reason: archiveReason.trim() }),
        },
      );
      invalidatePreview();
      setArchiveReason('');
      setMessage('Profil diarsipkan. Status ARCHIVED bersifat terminal.');
      await loadProfiles();
      await loadDetail(detail.teamMemberProfileId);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  function moveProfile(profileId: string, direction: -1 | 1) {
    const active = profiles.filter((item) => item.status !== 'ARCHIVED');
    const archived = profiles.filter((item) => item.status === 'ARCHIVED');
    const index = active.findIndex((item) => item.teamMemberProfileId === profileId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= active.length) return;
    const next = [...active];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    setProfiles([...next, ...archived]);
    setOrderDirty(true);
  }

  async function saveOrder() {
    const active = profiles.filter((item) => item.status !== 'ARCHIVED');
    if (!canReorder || active.length > 200) {
      setMessage('Pengurutan tersedia maksimal 200 profil aktif/non-arsip.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      await apiRequest<Envelope<unknown>>('/admin/team-members/order', {
        method: 'PUT',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          orderedProfileIds: active.map((item) => item.teamMemberProfileId),
          expectedVersions: Object.fromEntries(
            active.map((item) => [item.teamMemberProfileId, item.version]),
          ),
        }),
      });
      setOrderDirty(false);
      setMessage('Urutan direktori berhasil disimpan.');
      await loadProfiles();
      if (selectedProfileId) await loadDetail(selectedProfileId);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  const currentPortrait = preview?.media.find((item) => item.usageRole === 'PORTRAIT');
  const previewGallery =
    preview?.media
      .filter((item) => item.usageRole === 'GALLERY_IMAGE')
      .sort((a, b) => a.sortOrder - b.sortOrder) ?? [];
  const hasKnownPrivateMedia =
    preview?.media.some((item) => {
      const asset = mediaItems.find((value) => value.mediaAssetId === item.mediaAssetId);
      return asset ? asset.visibility !== 'PUBLIC' || asset.publicDeliveryBlocked : false;
    }) ?? false;
  const selectedProfile = useMemo(
    () => profiles.find((item) => item.teamMemberProfileId === selectedProfileId) ?? null,
    [profiles, selectedProfileId],
  );

  if (loading) return <p className="text-sm text-slate-600">Memuat Team Directory…</p>;

  return (
    <section className="max-w-7xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
          CMS · Team Directory
        </p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">
          Direktori Tim & Pemandu
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Kelola profil editorial anggota tim. Ini bukan HR, akun kru, availability, atau penugasan
          operasional. Kredensial dan statistik merupakan klaim editorial yang harus ditinjau Admin.
        </p>
      </header>
      {message ? (
        <p
          role="status"
          aria-live="polite"
          className="border-l-2 border-accent bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          {message}
        </p>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <form
            onSubmit={createProfile}
            className="grid gap-3 border border-slate-200 bg-white p-4"
          >
            <h2 className="text-sm font-semibold text-slate-900">Buat profil</h2>
            <label className={label}>
              Nama anggota
              <input
                className={field}
                required
                maxLength={180}
                value={createName}
                onChange={(event) => {
                  setCreateName(event.target.value);
                  setCreateSlug(slugFromName(event.target.value));
                }}
              />
            </label>
            <label className={label}>
              Slug
              <input
                className={field}
                required
                maxLength={180}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                value={createSlug}
                onChange={(event) => setCreateSlug(event.target.value)}
              />
            </label>
            <label className={label}>
              Kategori direktori
              <select
                className={field}
                value={createCategory}
                onChange={(event) => setCreateCategory(event.target.value as CategoryCode)}
              >
                {categories.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className={primaryButton}
              type="submit"
              disabled={saving || !createName.trim() || !createSlug}
            >
              Buat sebagai Draft
            </button>
          </form>
          <div className="border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Daftar profil</h2>
              <span className="text-xs text-slate-500">{profiles.length}</span>
            </div>
            <div className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto">
              {profiles.map((profile) => (
                <div
                  key={profile.teamMemberProfileId}
                  className="flex items-center gap-2 px-3 py-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedProfileId(profile.teamMemberProfileId)}
                    className={`min-w-0 flex-1 text-left ${selectedProfileId === profile.teamMemberProfileId ? 'text-forest' : 'text-slate-800'}`}
                  >
                    <span className="block truncate text-sm font-semibold">
                      {profile.draft?.content.displayName ??
                        profile.published?.content.displayName ??
                        profile.slug}
                    </span>
                    <span className="mt-1 block text-[11px] text-slate-500">
                      {profile.categoryCode} · {profile.status}
                    </span>
                  </button>
                  {profile.status !== 'ARCHIVED' ? (
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        aria-label="Naikkan urutan"
                        disabled={
                          !canReorder ||
                          saving ||
                          profiles
                            .filter((item) => item.status !== 'ARCHIVED')
                            .findIndex(
                              (item) => item.teamMemberProfileId === profile.teamMemberProfileId,
                            ) === 0
                        }
                        onClick={() => moveProfile(profile.teamMemberProfileId, -1)}
                        className="size-8 border border-slate-200 text-xs disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label="Turunkan urutan"
                        disabled={
                          !canReorder ||
                          saving ||
                          profiles
                            .filter((item) => item.status !== 'ARCHIVED')
                            .findIndex(
                              (item) => item.teamMemberProfileId === profile.teamMemberProfileId,
                            ) ===
                            profiles.filter((item) => item.status !== 'ARCHIVED').length - 1
                        }
                        onClick={() => moveProfile(profile.teamMemberProfileId, 1)}
                        className="size-8 border border-slate-200 text-xs disabled:opacity-30"
                      >
                        ↓
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
              {!profiles.length ? (
                <p className="p-5 text-sm text-slate-500">Belum ada profil tim.</p>
              ) : null}
            </div>
            <div className="border-t border-slate-200 p-3">
              <button
                className={secondaryButton}
                type="button"
                disabled={!orderDirty || saving || !canReorder}
                onClick={() => void saveOrder()}
              >
                Simpan urutan
              </button>
            </div>
          </div>
          {!canReorder ? (
            <p className="text-xs text-slate-500">
              Daftar lebih dari 200 profil; pengurutan massal dinonaktifkan.
            </p>
          ) : null}
        </aside>

        <div className="min-w-0 space-y-5">
          {!detail || !selectedProfile ? (
            <p className="border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              Pilih profil atau buat profil baru untuk mulai mengelola konten.
            </p>
          ) : (
            <>
              <form onSubmit={saveDraft} className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      /{detail.slug} · {detail.categoryCode}
                    </p>
                    <h2 className="mt-1 font-editorial text-2xl text-ink">
                      {content.displayName || detail.slug}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Status aggregate: {detail.status} · Versi {detail.version}
                    </p>
                  </div>
                  <span className="border border-slate-300 px-2 py-1 text-xs font-semibold">
                    {detail.currentDraftRevisionId
                      ? 'DRAFT'
                      : detail.publishedRevisionId
                        ? 'PUBLISHED'
                        : 'BELUM ADA REVISION'}
                  </span>
                </div>
                <fieldset
                  disabled={isArchived}
                  className="grid gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-2"
                >
                  <legend className="px-1 text-sm font-semibold text-slate-900">
                    Biodata editorial
                  </legend>
                  <label className={label}>
                    Nama tampilan
                    <input
                      className={field}
                      required
                      maxLength={180}
                      value={content.displayName}
                      onChange={(event) => updateContent('displayName', event.target.value)}
                    />
                  </label>
                  <label className={label}>
                    Label jabatan/peran
                    <input
                      className={field}
                      maxLength={120}
                      value={content.roleLabel ?? ''}
                      onChange={(event) => updateContent('roleLabel', event.target.value)}
                    />
                  </label>
                  <label className={label + ' sm:col-span-2'}>
                    Biografi
                    <textarea
                      className={field}
                      rows={5}
                      maxLength={10000}
                      value={content.biography ?? ''}
                      onChange={(event) => updateContent('biography', event.target.value)}
                    />
                  </label>
                  <label className={label}>
                    Ringkasan pengalaman
                    <input
                      className={field}
                      maxLength={160}
                      value={content.experienceLabel ?? ''}
                      onChange={(event) => updateContent('experienceLabel', event.target.value)}
                    />
                  </label>
                  <label className={label}>
                    Tahun mulai pengalaman
                    <input
                      className={field}
                      type="number"
                      min={1900}
                      max={new Date().getFullYear()}
                      step={1}
                      value={content.experienceStartYear ?? ''}
                      onChange={(event) =>
                        updateContent(
                          'experienceStartYear',
                          parseOptionalNumber(event.target.value),
                        )
                      }
                    />
                  </label>
                  <label className={label}>
                    Jumlah perjalanan (editorial)
                    <input
                      className={field}
                      type="number"
                      min={0}
                      step={1}
                      value={content.tripCount ?? ''}
                      onChange={(event) =>
                        updateContent('tripCount', parseOptionalNumber(event.target.value))
                      }
                    />
                  </label>
                  <label className={label}>
                    Rating editorial (0–5)
                    <input
                      className={field}
                      type="number"
                      min={0}
                      max={5}
                      step={0.01}
                      value={content.ratingValue ?? ''}
                      onChange={(event) =>
                        updateContent('ratingValue', parseOptionalNumber(event.target.value))
                      }
                    />
                  </label>
                  <label className={label}>
                    Jumlah ulasan editorial
                    <input
                      className={field}
                      type="number"
                      min={1}
                      step={1}
                      value={content.reviewCount ?? ''}
                      onChange={(event) =>
                        updateContent('reviewCount', parseOptionalNumber(event.target.value))
                      }
                    />
                  </label>
                  <label className={label + ' sm:col-span-2'}>
                    Spesialisasi (satu per baris, maksimal 20)
                    <textarea
                      className={field}
                      rows={4}
                      maxLength={3000}
                      value={specialtiesText}
                      onChange={(event) => {
                        setSpecialtiesText(event.target.value);
                        invalidatePreview();
                      }}
                    />
                  </label>
                  <label className={label + ' sm:col-span-2'}>
                    Kredensial/sertifikasi (satu per baris: Nama | Penerbit | Tahun | Catatan)
                    <textarea
                      className={field}
                      rows={4}
                      value={credentialsText}
                      onChange={(event) => {
                        setCredentialsText(event.target.value);
                        invalidatePreview();
                      }}
                    />
                  </label>
                  <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
                    RoleLabel, spesialisasi, kredensial, rating, review, dan jumlah perjalanan
                    adalah klaim editorial yang ditinjau Admin; bukan verifikasi platform atau
                    agregasi transaksi.
                  </p>
                </fieldset>

                <fieldset
                  disabled={isArchived}
                  className="grid gap-4 border border-slate-200 bg-white p-4"
                >
                  <legend className="px-1 text-sm font-semibold text-slate-900">
                    Media profil
                  </legend>
                  <label className={label}>
                    Foto utama
                    <select
                      className={field}
                      value={portrait?.mediaAssetId ?? ''}
                      onChange={(event) => setPortrait(event.target.value)}
                    >
                      <option value="">Tanpa foto utama</option>
                      {mediaItems.map((item) => (
                        <option key={item.mediaAssetId} value={item.mediaAssetId}>
                          {item.originalFilename} · {item.visibility}
                        </option>
                      ))}
                      {portrait &&
                      !mediaItems.some((item) => item.mediaAssetId === portrait.mediaAssetId) ? (
                        <option value={portrait.mediaAssetId}>
                          Foto terpasang · status perlu diperiksa
                        </option>
                      ) : null}
                    </select>
                  </label>
                  {portrait ? (
                    <label className={label}>
                      Alt text foto utama
                      <input
                        className={field}
                        required
                        maxLength={500}
                        value={portraitAltText}
                        onChange={(event) => updatePortraitAltText(event.target.value)}
                      />
                    </label>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {mediaItems.map((item) => (
                      <label
                        key={item.mediaAssetId}
                        className="flex items-start gap-3 border border-slate-200 p-3 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={galleryItems.some(
                            (gallery) => gallery.mediaAssetId === item.mediaAssetId,
                          )}
                          disabled={
                            galleryItems.length >= 20 &&
                            !galleryItems.some(
                              (gallery) => gallery.mediaAssetId === item.mediaAssetId,
                            )
                          }
                          onChange={(event) =>
                            toggleGallery(item.mediaAssetId, event.target.checked)
                          }
                          className="mt-1 size-4 accent-forest"
                        />
                        <span className="min-w-0">
                          <span className="block break-words font-medium text-slate-900">
                            {item.originalFilename}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {item.visibility === 'PUBLIC' && !item.publicDeliveryBlocked
                              ? 'PUBLIC'
                              : 'PRIVATE'}{' '}
                            · CLEAN
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {galleryItems.map((item) => (
                    <div
                      key={item.mediaAssetId}
                      className="grid gap-3 border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_120px]"
                    >
                      <div>
                        <p className="break-all text-xs font-medium text-slate-800">
                          {mediaItems.find((media) => media.mediaAssetId === item.mediaAssetId)
                            ?.originalFilename ?? item.mediaAssetId}
                        </p>
                        <label className={label + ' mt-2'}>
                          Alt text
                          <input
                            className={field}
                            maxLength={500}
                            value={item.altText ?? ''}
                            onChange={(event) =>
                              updateGalleryItem(item.mediaAssetId, {
                                altText: event.target.value || null,
                              })
                            }
                          />
                        </label>
                        <label className={label + ' mt-2'}>
                          Caption
                          <input
                            className={field}
                            maxLength={500}
                            value={item.caption ?? ''}
                            onChange={(event) =>
                              updateGalleryItem(item.mediaAssetId, {
                                caption: event.target.value || null,
                              })
                            }
                          />
                        </label>
                      </div>
                      <label className={label}>
                        Urutan
                        <input
                          className={field}
                          type="number"
                          min={0}
                          step={1}
                          value={item.sortOrder}
                          onChange={(event) =>
                            updateGalleryItem(item.mediaAssetId, {
                              sortOrder: Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                            })
                          }
                        />
                      </label>
                    </div>
                  ))}
                  <p className="text-xs leading-5 text-slate-500">
                    Aset harus CMS_CONTENT dan CLEAN. PRIVATE boleh disimpan pada draft; publish
                    mensyaratkan PUBLIC, safe variants, dan delivery gate backend.
                  </p>
                </fieldset>
                <div className="flex flex-wrap gap-2">
                  <button className={primaryButton} type="submit" disabled={saving || isArchived}>
                    Simpan draft
                  </button>
                  <button
                    className={secondaryButton}
                    type="button"
                    disabled={saving || !detail.currentDraftRevisionId || isArchived}
                    onClick={() => void previewDraft()}
                  >
                    Preview
                  </button>
                  <button
                    className={primaryButton}
                    type="button"
                    disabled={
                      saving ||
                      !detail.currentDraftRevisionId ||
                      previewedRevisionId !== detail.currentDraftRevisionId ||
                      isArchived
                    }
                    onClick={() => void publishProfile()}
                  >
                    Publish (MFA)
                  </button>
                  {detail.status === 'ACTIVE' ? (
                    <button
                      className={secondaryButton}
                      type="button"
                      disabled={saving}
                      onClick={() => void unpublishProfile()}
                    >
                      Unpublish (MFA)
                    </button>
                  ) : null}
                  {detail.status === 'INACTIVE' &&
                  detail.publishedRevisionId &&
                  !detail.currentDraftRevisionId ? (
                    <button
                      className={secondaryButton}
                      type="button"
                      disabled={saving}
                      onClick={() => void reactivateProfile()}
                    >
                      Aktifkan kembali (MFA)
                    </button>
                  ) : null}
                </div>
              </form>

              {preview && previewedRevisionId === preview.revisionId ? (
                <section className="space-y-4 border border-slate-300 bg-white p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-forest">
                        Preview privat Admin
                      </p>
                      <h3 className="mt-1 font-editorial text-2xl text-ink">
                        {preview.content.displayName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        /{preview.slug} · {preview.content.roleLabel ?? detail.categoryCode}
                      </p>
                    </div>
                    <span className="border border-slate-300 px-2 py-1 text-[10px] font-semibold">
                      DRAFT · NO-STORE
                    </span>
                  </div>
                  <div className="grid gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
                    <div>
                      {currentPortrait && previewMediaUrls[currentPortrait.mediaAssetId] ? (
                        <Image
                          src={previewMediaUrls[currentPortrait.mediaAssetId]}
                          alt={currentPortrait.altText ?? preview.content.displayName}
                          width={440}
                          height={550}
                          unoptimized
                          className="aspect-[4/5] w-full object-cover"
                        />
                      ) : (
                        <div className="flex aspect-[4/5] items-center justify-center bg-slate-100 text-xs text-slate-500">
                          Foto utama belum siap untuk preview
                        </div>
                      )}
                      {previewGallery.length ? (
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          {previewGallery.map((item) =>
                            previewMediaUrls[item.mediaAssetId] ? (
                              <Image
                                key={item.mediaAssetId}
                                src={previewMediaUrls[item.mediaAssetId]}
                                alt={item.altText ?? item.caption ?? preview.content.displayName}
                                width={240}
                                height={180}
                                unoptimized
                                className="aspect-[4/3] w-full object-cover"
                              />
                            ) : (
                              <div
                                key={item.mediaAssetId}
                                className="flex aspect-[4/3] items-center justify-center bg-slate-100 text-[10px] text-slate-500"
                              >
                                Tidak tersedia
                              </div>
                            ),
                          )}
                        </div>
                      ) : null}
                    </div>
                    <div className="space-y-4">
                      {preview.content.biography ? (
                        <p className="whitespace-pre-wrap text-sm leading-7 text-ink-secondary">
                          {preview.content.biography}
                        </p>
                      ) : null}
                      {preview.content.experienceLabel ||
                      typeof preview.content.experienceStartYear === 'number' ||
                      typeof preview.content.tripCount === 'number' ? (
                        <ul className="space-y-1 border-y border-slate-200 py-3 text-xs text-slate-600">
                          {preview.content.experienceLabel ? (
                            <li>{preview.content.experienceLabel}</li>
                          ) : null}
                          {preview.content.experienceStartYear !== null ? (
                            <li>Berpengalaman sejak {preview.content.experienceStartYear}</li>
                          ) : null}
                          {preview.content.tripCount !== null ? (
                            <li>{preview.content.tripCount} perjalanan</li>
                          ) : null}
                          {typeof preview.content.ratingValue === 'number' &&
                          typeof preview.content.reviewCount === 'number' ? (
                            <li>
                              {preview.content.ratingValue.toFixed(1)} / 5 ·{' '}
                              {preview.content.reviewCount} ulasan editorial
                            </li>
                          ) : null}
                        </ul>
                      ) : null}
                      {preview.content.specialties?.length ? (
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-forest">
                            Spesialisasi
                          </h4>
                          <p className="mt-2 text-sm text-slate-700">
                            {preview.content.specialties.join(' · ')}
                          </p>
                        </div>
                      ) : null}
                      {preview.content.credentials?.length ? (
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-forest">
                            Kredensial yang ditinjau
                          </h4>
                          <ul className="mt-2 space-y-2 text-sm text-slate-700">
                            {preview.content.credentials.map((item, index) => (
                              <li key={item.name + index}>
                                <strong>{item.name}</strong>
                                {item.issuer ? ' · ' + item.issuer : ''}
                                {item.year ? ' · ' + item.year : ''}
                                {item.displayNote ? (
                                  <p className="text-xs text-slate-500">{item.displayNote}</p>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {preview.media.some((item) => !item.safeVariantReady) ? (
                    <p className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      Sebagian foto belum memiliki safe variants. Publish tetap akan ditolak backend
                      sampai semua media siap.
                    </p>
                  ) : null}
                  {hasKnownPrivateMedia ? (
                    <p className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      Sebagian foto masih PRIVATE. Setujui public delivery melalui Media Library
                      sebelum publish.
                    </p>
                  ) : null}
                </section>
              ) : null}

              <section className="grid gap-3 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Arsip permanen</h3>
                <label className={label}>
                  Alasan arsip (10–500 karakter)
                  <textarea
                    className={field}
                    rows={2}
                    maxLength={500}
                    value={archiveReason}
                    onChange={(event) => setArchiveReason(event.target.value)}
                  />
                </label>
                <div>
                  <button
                    className={secondaryButton}
                    type="button"
                    disabled={saving || isArchived || archiveReason.trim().length < 10}
                    onClick={() => void archiveProfile()}
                  >
                    Arsipkan profil (MFA)
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
      <label className={label}>
        Kode authenticator untuk publish, unpublish, atau archive
        <input
          className={field}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={8}
          value={mfaCode}
          onChange={(event) => setMfaCode(event.target.value)}
          placeholder="Kode 6 digit"
        />
      </label>
      <p className="text-xs leading-5 text-slate-500">
        Draft → Preview privat → Publish eksplisit. Unpublish mempertahankan published revision
        untuk aktivasi kembali; Archive bersifat terminal. Semua command divalidasi dan diaudit
        backend.
      </p>
    </section>
  );
}
