'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';
import { Button } from '@/components/ui/button';

type Envelope<T> = { data: T };
type Faq = {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  isPublished: boolean;
};
type PolicySection = { heading: string; body: string };
type PageRevision = {
  schemaVersion: 1;
  templateVersion: 1;
  content: {
    title: string;
    intro?: string;
    lastUpdated?: string;
    sections?: PolicySection[];
    teamSummary?: { totalMembers?: number; totalTrips?: number; averageRating?: number };
  };
  mediaSlots: Record<string, string>;
  seo?: Record<string, unknown>;
};
type CmsPage = {
  pageId: string;
  slug: string;
  templateKey: string;
  status: string;
  currentDraftRevisionId: string | null;
  publishedRevisionId: string | null;
  draft: PageRevision | null;
  published: PageRevision | null;
};
type PagePreviewData = {
  revisionId: string;
  slug: string;
  templateKey: string;
  content: Record<string, unknown>;
};
type PageSummary = {
  id: string;
  slug: string;
  templateKey: string;
  status: string;
  currentDraftRevisionId: string | null;
  publishedRevisionId: string | null;
};
type SiteNavigationSnapshotItem = {
  label: string;
  targetType: 'PAGE' | 'URL' | 'SYSTEM_ROUTE';
  target: string;
};
type SiteLogoAssociation = {
  mediaAssetId: string;
  usageRole: 'BRAND_LOGO';
  altText: string | null;
};
type SiteRevision = {
  id: string;
  content_snapshot: Record<string, unknown>;
  mediaAssociations?: SiteLogoAssociation[];
};
type SiteConfiguration = {
  currentDraft: SiteRevision | null;
  published: SiteRevision | null;
  revisions?: SiteRevision[];
};
type CmsMediaItem = {
  mediaAssetId: string;
  originalFilename: string;
  visibility: 'PRIVATE' | 'PUBLIC';
  scanStatus: string;
  publicDeliveryBlocked: boolean;
  deleted: boolean;
};
type SiteConfigurationEditable = {
  header: { brandName: string };
  footer: {
    brandName: string;
    description: string;
    physicalAddress: string | null;
    policyLinks: {
      privacy: { label: string; pageSlug: string };
      terms: { label: string; pageSlug: string };
      refund: { label: string; pageSlug: string };
    };
  };
  headerCta: null | { label: string; targetType: 'PAGE' | 'URL'; target: string };
  seo: {
    title: string;
    description: string | null;
    canonicalPath: string | null;
    robots: 'index,follow' | 'noindex,follow' | 'noindex,nofollow';
  };
  contact: { whatsappNumber: string | null; email: string | null };
  social: { instagramUrl: string | null; tiktokUrl: string | null };
};
const defaultSiteEditable: SiteConfigurationEditable = {
  header: { brandName: 'NUN ADVENTURE' },
  footer: {
    brandName: 'NUN ADVENTURE',
    description: '',
    physicalAddress: null,
    policyLinks: {
      privacy: { label: 'Kebijakan Privasi', pageSlug: 'privacy' },
      terms: { label: 'Syarat dan Ketentuan', pageSlug: 'terms' },
      refund: { label: 'Kebijakan Refund', pageSlug: 'refund' },
    },
  },
  headerCta: { label: 'Hubungi kami', targetType: 'PAGE', target: 'contact' },
  seo: { title: 'NUN ADVENTURE', description: null, canonicalPath: '/', robots: 'index,follow' },
  contact: { whatsappNumber: null, email: null },
  social: { instagramUrl: null, tiktokUrl: null },
};
function editableSiteSnapshot(snapshot: Record<string, unknown>): SiteConfigurationEditable {
  return {
    header: (snapshot.header as SiteConfigurationEditable['header']) ?? defaultSiteEditable.header,
    footer: (snapshot.footer as SiteConfigurationEditable['footer']) ?? defaultSiteEditable.footer,
    headerCta:
      (snapshot.headerCta as SiteConfigurationEditable['headerCta']) ??
      defaultSiteEditable.headerCta,
    seo: (snapshot.seo as SiteConfigurationEditable['seo']) ?? defaultSiteEditable.seo,
    contact:
      (snapshot.contact as SiteConfigurationEditable['contact']) ?? defaultSiteEditable.contact,
    social: (snapshot.social as SiteConfigurationEditable['social']) ?? defaultSiteEditable.social,
  };
}

const pageNames: Record<string, string> = {
  faq: 'FAQ',
  refund: 'Kebijakan Refund',
  terms: 'Syarat & Ketentuan',
  privacy: 'Kebijakan Privasi',
  team: 'Direktori Tim',
};

const fieldClass =
  'min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20 disabled:bg-slate-100';
const labelClass = 'grid gap-2 text-sm font-medium text-slate-800';

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'MFA_STEP_UP_REQUIRED')
      return 'Verifikasi MFA diperlukan. Masukkan kode authenticator untuk melanjutkan publikasi.';
    if (error.code.includes('STALE'))
      return 'Data berubah di sesi lain. Muat ulang halaman sebelum menyimpan kembali.';
    if (error.status === 403)
      return 'Akun tidak memiliki izin untuk tindakan ini atau sesi MFA perlu diperbarui.';
    if (error.status === 409)
      return 'Perubahan bertabrakan dengan data terbaru. Muat ulang lalu coba lagi.';
    return `Permintaan gagal: ${error.code}`;
  }
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Silakan coba lagi.';
}

export function CmsContentEditor() {
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [selectedSlug, setSelectedSlug] = useState('refund');
  const [page, setPage] = useState<CmsPage | null>(null);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [siteConfigurationReady, setSiteConfigurationReady] = useState(false);
  const [siteConfiguration, setSiteConfiguration] = useState<SiteConfiguration | null>(null);
  const [siteEditable, setSiteEditable] = useState<SiteConfigurationEditable>(defaultSiteEditable);
  const [siteLogoMediaId, setSiteLogoMediaId] = useState('');
  const [siteLogoAltText, setSiteLogoAltText] = useState('');
  const [mediaItems, setMediaItems] = useState<CmsMediaItem[]>([]);
  const [sitePreviewWarnings, setSitePreviewWarnings] = useState<
    Array<{ code: string; target?: string }>
  >([]);
  const [sitePreviewRevisionId, setSitePreviewRevisionId] = useState<string | null>(null);
  const siteDraftSnapshot = siteConfiguration?.currentDraft?.content_snapshot ?? {};
  const headerNavigationPreview = Array.isArray(siteDraftSnapshot.headerNavigation)
    ? (siteDraftSnapshot.headerNavigation as SiteNavigationSnapshotItem[])
    : [];
  const footerNavigationPreview = Array.isArray(siteDraftSnapshot.footerNavigation)
    ? (siteDraftSnapshot.footerNavigation as SiteNavigationSnapshotItem[])
    : [];
  const selectedLogoAsset = mediaItems.find((item) => item.mediaAssetId === siteLogoMediaId);
  const showSitePreview = Boolean(
    siteConfiguration?.currentDraft && sitePreviewRevisionId === siteConfiguration.currentDraft.id,
  );
  const [selectedFaqId, setSelectedFaqId] = useState<string | null>(null);
  const [faqForm, setFaqForm] = useState({
    question: '',
    answer: '',
    category: '',
    isPublished: true,
  });
  const [title, setTitle] = useState('');
  const [intro, setIntro] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [sections, setSections] = useState<PolicySection[]>([]);
  const [teamSummary, setTeamSummary] = useState({
    totalMembers: '',
    totalTrips: '',
    averageRating: '',
  });
  const [pagePreview, setPagePreview] = useState<PagePreviewData | null>(null);
  const [pagePreviewRevisionId, setPagePreviewRevisionId] = useState<string | null>(null);
  const [tab, setTab] = useState<'pages' | 'faq' | 'site'>('pages');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const loadMedia = useCallback(async () => {
    try {
      const result = await apiRequest<Envelope<{ items: CmsMediaItem[] }>>(
        '/admin/cms/media?page=1&pageSize=100&scanStatus=CLEAN',
      );
      setMediaItems(
        result.data.items.filter((item) => !item.deleted && item.scanStatus === 'CLEAN'),
      );
    } catch {
      // SiteConfiguration can still be read without media-list permission; preserve the current association.
      setMediaItems([]);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pageResult, faqResult] = await Promise.all([
        apiRequest<Envelope<PageSummary[]>>('/admin/cms/pages'),
        apiRequest<Envelope<Faq[]>>('/admin/cms/faqs'),
      ]);
      let configurationReady = true;
      try {
        const configurationResult = await apiRequest<Envelope<SiteConfiguration>>(
          '/admin/cms/site-configuration',
        );
        setSiteConfiguration(configurationResult.data);
        const configurationSource =
          configurationResult.data.currentDraft ?? configurationResult.data.published;
        if (configurationSource) {
          setSiteEditable(editableSiteSnapshot(configurationSource.content_snapshot));
          const sourceWithMedia =
            configurationResult.data.revisions?.find(
              (revision) => revision.id === configurationSource.id,
            ) ?? configurationSource;
          const logo = sourceWithMedia.mediaAssociations?.find(
            (item) => item.usageRole === 'BRAND_LOGO',
          );
          setSiteLogoMediaId(logo?.mediaAssetId ?? '');
          setSiteLogoAltText(logo?.altText ?? '');
        } else {
          setSiteEditable(defaultSiteEditable);
          setSiteLogoMediaId('');
          setSiteLogoAltText('');
        }
      } catch (error) {
        if (error instanceof ApiError && error.code === 'CMS_SITE_CONFIGURATION_NOT_PROVISIONED') {
          configurationReady = false;
          setSiteConfiguration(null);
          setSiteEditable(defaultSiteEditable);
          setSiteLogoMediaId('');
          setSiteLogoAltText('');
        } else {
          throw error;
        }
      }
      setPages(pageResult.data);
      setFaqs(faqResult.data);
      setSiteConfigurationReady(configurationReady);
      setMessage('');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPage = useCallback(
    async (slug: string) => {
      const pageSummary = pages.find((item) => item.slug === slug);
      if (!pageSummary) {
        setPage(null);
        return;
      }
      try {
        const pageResult: Envelope<CmsPage> = await apiRequest<Envelope<CmsPage>>(
          `/admin/cms/pages/${pageSummary.id}`,
        );
        const current = pageResult.data;
        const revision = current.draft ?? current.published;
        setPage(current);
        setTitle(revision?.content.title ?? '');
        setIntro(revision?.content.intro ?? '');
        setLastUpdated(revision?.content.lastUpdated ?? '');
        setSections(revision?.content.sections ?? []);
        const teamSummarySnapshot = revision?.content.teamSummary;
        setTeamSummary({
          totalMembers:
            typeof teamSummarySnapshot?.totalMembers === 'number'
              ? String(teamSummarySnapshot.totalMembers)
              : '',
          totalTrips:
            typeof teamSummarySnapshot?.totalTrips === 'number'
              ? String(teamSummarySnapshot.totalTrips)
              : '',
          averageRating:
            typeof teamSummarySnapshot?.averageRating === 'number'
              ? String(teamSummarySnapshot.averageRating)
              : '',
        });
        setPagePreview(null);
        setPagePreviewRevisionId(null);
      } catch (error) {
        setMessage(errorMessage(error));
      }
    },
    [pages],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  useEffect(() => {
    if (pages.length) void loadPage(selectedSlug);
  }, [pages, selectedSlug, loadPage]);

  const hasUnresolvedPlaceholders = useMemo(() => {
    const values = [lastUpdated, ...sections.flatMap((item) => [item.heading, item.body])];
    return values.some((value) => /\[(Tanggal publikasi|Nomor resmi|Email resmi)\]/i.test(value));
  }, [lastUpdated, sections]);

  async function provisionStarter() {
    setSaving(true);
    setMessage('');
    try {
      await apiRequest<Envelope<{ provisioned: boolean }>>(
        '/admin/cms/site-configuration/provision',
        { method: 'POST' },
      );
      await loadAll();
      setMessage(
        'Konten awal CMS berhasil disiapkan sebagai draft. Periksa dan lengkapi informasi sebelum publikasi.',
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function createTeamDirectoryPage() {
    if (pages.some((item) => item.slug === 'team')) {
      setSelectedSlug('team');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      await apiRequest<Envelope<{ pageId: string }>>('/admin/cms/pages', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          slug: 'team',
          templateKey: 'TEAM_DIRECTORY',
          contentSnapshot: {
            schemaVersion: 1,
            templateVersion: 1,
            mediaSlots: {},
            content: {
              title: 'Kenali tim NUN ADVENTURE',
              intro:
                'Kenali para pemandu dan anggota tim yang mendampingi perjalanan bersama NUN ADVENTURE.',
            },
          },
        }),
      });
      setSelectedSlug('team');
      await loadAll();
      setMessage(
        'Halaman Direktori Tim dibuat sebagai draft. Lengkapi konten, preview, lalu publikasikan secara eksplisit.',
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function updateSection(index: number, field: keyof PolicySection, value: string) {
    setSections((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, [field]: value } : item)),
    );
  }

  async function savePage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!page) return;
    const source = page.draft ?? page.published;
    if (!source) return;
    setSaving(true);
    setMessage('');
    try {
      let pageContent: Record<string, unknown>;
      if (page.templateKey === 'POLICY') {
        pageContent = {
          title: title.trim(),
          intro: intro.trim(),
          lastUpdated: lastUpdated.trim(),
          sections: sections.map((item) => ({
            heading: item.heading.trim(),
            body: item.body.trim(),
          })),
        };
      } else if (page.templateKey === 'TEAM_DIRECTORY') {
        const totalMembers = teamSummary.totalMembers.trim()
          ? Number(teamSummary.totalMembers)
          : undefined;
        const totalTrips = teamSummary.totalTrips.trim()
          ? Number(teamSummary.totalTrips)
          : undefined;
        const averageRating = teamSummary.averageRating.trim()
          ? Number(teamSummary.averageRating)
          : undefined;
        if (
          (totalMembers !== undefined &&
            (!Number.isSafeInteger(totalMembers) || totalMembers < 0)) ||
          (totalTrips !== undefined && (!Number.isSafeInteger(totalTrips) || totalTrips < 0)) ||
          (averageRating !== undefined &&
            (!Number.isFinite(averageRating) || averageRating < 0 || averageRating > 5))
        ) {
          setMessage(
            'Ringkasan tim harus berupa jumlah bilangan bulat non-negatif dan rating 0–5.',
          );
          return;
        }
        const summary = {
          ...(totalMembers !== undefined ? { totalMembers } : {}),
          ...(totalTrips !== undefined ? { totalTrips } : {}),
          ...(averageRating !== undefined ? { averageRating } : {}),
        };
        pageContent = {
          title: title.trim(),
          intro: intro.trim(),
          ...(Object.keys(summary).length ? { teamSummary: summary } : {}),
        };
      } else {
        pageContent = { title: title.trim(), intro: intro.trim() };
      }
      const contentSnapshot = {
        schemaVersion: source.schemaVersion,
        templateVersion: source.templateVersion,
        mediaSlots: page.templateKey === 'TEAM_DIRECTORY' ? {} : source.mediaSlots,
        ...(source.seo ? { seo: source.seo } : {}),
        content: pageContent,
      };
      setPagePreview(null);
      setPagePreviewRevisionId(null);
      const result = await apiRequest<Envelope<{ revisionId: string; revisionNumber: number }>>(
        `/admin/cms/pages/${page.pageId}/draft`,
        {
          method: 'PUT',
          body: JSON.stringify({
            expectedRevisionId: page.currentDraftRevisionId ?? page.publishedRevisionId,
            contentSnapshot,
          }),
        },
      );
      setMessage(
        `Draft tersimpan sebagai revisi ${result.data.revisionNumber}. Belum dipublikasikan.`,
      );
      await loadPage(selectedSlug);
      await loadAll();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function previewPage() {
    if (!page?.draft || !page.currentDraftRevisionId) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await apiRequest<Envelope<PagePreviewData>>(
        '/admin/cms/pages/' + page.pageId + '/preview',
        {
          method: 'POST',
          body: JSON.stringify({ revisionId: page.currentDraftRevisionId }),
        },
      );
      if (result.data.revisionId !== page.currentDraftRevisionId) {
        throw new Error('Revision preview tidak cocok dengan draft aktif. Muat ulang halaman.');
      }
      setPagePreview(result.data);
      setPagePreviewRevisionId(result.data.revisionId);
      setMessage('Preview halaman berhasil dimuat dari snapshot backend.');
    } catch (error) {
      setPagePreview(null);
      setPagePreviewRevisionId(null);
      setMessage(errorMessage(error));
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

  async function publishPage() {
    if (
      !page?.draft ||
      !page.currentDraftRevisionId ||
      pagePreviewRevisionId !== page.currentDraftRevisionId
    )
      return;
    setSaving(true);
    setMessage('');
    try {
      await requireStepUp();
      await apiRequest<Envelope<unknown>>(`/admin/cms/pages/${page.pageId}/publish`, {
        method: 'POST',
        body: JSON.stringify({ expectedRevisionId: page.currentDraftRevisionId }),
      });
      setMessage('Halaman berhasil dipublikasikan.');
      await loadAll();
      await loadPage(selectedSlug);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function unpublishPage() {
    if (!page?.publishedRevisionId) return;
    if (!window.confirm('Tarik halaman ini dari website publik?')) return;
    setSaving(true);
    try {
      await requireStepUp();
      await apiRequest<Envelope<unknown>>(`/admin/cms/pages/${page.pageId}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({ expectedPublishedRevisionId: page.publishedRevisionId }),
      });
      setMessage('Halaman telah ditarik dari website publik.');
      await loadAll();
      await loadPage(selectedSlug);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function chooseFaq(faq: Faq) {
    setSelectedFaqId(faq.id);
    setFaqForm({
      question: faq.question,
      answer: faq.answer,
      category: faq.category ?? '',
      isPublished: faq.isPublished,
    });
  }

  function newFaq() {
    setSelectedFaqId(null);
    setFaqForm({ question: '', answer: '', category: '', isPublished: true });
  }

  async function saveFaq(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    const headers = { 'Idempotency-Key': crypto.randomUUID() };
    try {
      if (selectedFaqId) {
        await apiRequest<Envelope<Faq>>(`/admin/cms/faqs/${selectedFaqId}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            question: faqForm.question.trim(),
            answer: faqForm.answer.trim(),
            category: faqForm.category.trim() || null,
            isPublished: faqForm.isPublished,
          }),
        });
      } else {
        await apiRequest<Envelope<Faq>>('/admin/cms/faqs', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            question: faqForm.question.trim(),
            answer: faqForm.answer.trim(),
            category: faqForm.category.trim() || null,
            sortOrder: Math.max(-1, ...faqs.map((item) => item.sortOrder)) + 1,
            isPublished: faqForm.isPublished,
          }),
        });
      }
      await loadAll();
      setMessage(
        'FAQ tersimpan sebagai sumber konten. Publikasikan snapshot FAQ agar perubahan tampil di website.',
      );
      newFaq();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function saveSiteConfigurationDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const source = siteConfiguration?.currentDraft ?? siteConfiguration?.published;
    if (!source) {
      setMessage(
        'SiteConfiguration belum memiliki revisi sumber. Jalankan provisioning CMS terlebih dahulu.',
      );
      return;
    }
    if (siteLogoMediaId && !siteLogoAltText.trim()) {
      setMessage('Isi alt text logo sebelum menyimpan asosiasi media.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const result = await apiRequest<Envelope<{ revisionId: string; revisionNumber: number }>>(
        '/admin/cms/site-configuration/draft',
        {
          method: 'PUT',
          body: JSON.stringify({
            expectedRevisionId: source.id,
            contentSnapshot: siteEditable,
            mediaAssociations: siteLogoMediaId
              ? [
                  {
                    mediaAssetId: siteLogoMediaId,
                    usageRole: 'BRAND_LOGO',
                    altText: siteLogoAltText.trim(),
                  },
                ]
              : [],
          }),
        },
      );
      setSitePreviewWarnings([]);
      setSitePreviewRevisionId(null);
      setMessage(
        `Draft konfigurasi tersimpan sebagai revisi ${result.data.revisionNumber}. Belum dipublikasikan.`,
      );
      await loadAll();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function previewSiteConfiguration() {
    const draft = siteConfiguration?.currentDraft;
    if (!draft) return;
    setSaving(true);
    setMessage('');
    try {
      const result = await apiRequest<
        Envelope<{ revisionId: string; warnings: Array<{ code: string; target?: string }> }>
      >('/admin/cms/site-configuration/preview', {
        method: 'POST',
        body: JSON.stringify({ revisionId: draft.id }),
      });
      setSitePreviewWarnings(result.data.warnings);
      setSitePreviewRevisionId(result.data.revisionId);
      setMessage(
        result.data.warnings.length
          ? 'Preview selesai. Periksa peringatan sebelum publikasi.'
          : 'Preview selesai tanpa peringatan validasi.',
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function publishSiteConfiguration() {
    const draft = siteConfiguration?.currentDraft;
    if (!draft) return;
    setSaving(true);
    setMessage('');
    try {
      await requireStepUp();
      await apiRequest<Envelope<unknown>>('/admin/cms/site-configuration/publish', {
        method: 'POST',
        body: JSON.stringify({ expectedRevisionId: draft.id }),
      });
      setMessage(
        'SiteConfiguration berhasil dipublikasikan. Website publik akan menggunakan revisi terbaru.',
      );
      await loadAll();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function publishFaqSnapshot() {
    setSaving(true);
    setMessage('');
    try {
      await requireStepUp();
      const result = await apiRequest<Envelope<SiteConfiguration>>('/admin/cms/site-configuration');
      const source = result.data.currentDraft ?? result.data.published;
      if (!source) throw new Error('SiteConfiguration belum memiliki revisi sumber.');
      const snapshot = source.content_snapshot as Record<string, unknown>;
      const editable = Object.fromEntries(
        ['header', 'footer', 'headerCta', 'seo', 'contact', 'social']
          .filter((key) => Object.hasOwn(snapshot, key))
          .map((key) => [key, snapshot[key]]),
      );
      const draft = await apiRequest<Envelope<{ revisionId: string }>>(
        '/admin/cms/site-configuration/draft',
        {
          method: 'PUT',
          body: JSON.stringify({ expectedRevisionId: source.id, contentSnapshot: editable }),
        },
      );
      await apiRequest<Envelope<unknown>>('/admin/cms/site-configuration/publish', {
        method: 'POST',
        body: JSON.stringify({ expectedRevisionId: draft.data.revisionId }),
      });
      setMessage('Snapshot FAQ berhasil dipublikasikan ke website.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-600">Memuat CMS…</p>;

  return (
    <section className="max-w-5xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
          Konten website
        </p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">CMS Website</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Kelola halaman FAQ, kebijakan, dan konten FAQ melalui draft dan publikasi CMS. Perubahan
          draft tidak langsung tampil di website.
        </p>
      </header>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('pages')}
          className={`border-b-2 px-4 py-3 text-sm font-medium ${tab === 'pages' ? 'border-forest text-forest' : 'border-transparent text-slate-500'}`}
        >
          Halaman CMS
        </button>
        <button
          type="button"
          disabled={!siteConfigurationReady}
          onClick={() => setTab('faq')}
          className={`border-b-2 px-4 py-3 text-sm font-medium ${tab === 'faq' ? 'border-forest text-forest' : 'border-transparent text-slate-500'} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          FAQ
        </button>
        <button
          type="button"
          disabled={!siteConfigurationReady}
          onClick={() => setTab('site')}
          className={`border-b-2 px-4 py-3 text-sm font-medium ${tab === 'site' ? 'border-forest text-forest' : 'border-transparent text-slate-500'} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          Identitas & SEO
        </button>
      </div>

      {message ? (
        <p
          role="status"
          aria-live="polite"
          className="border-l-2 border-accent bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950"
        >
          {message}
        </p>
      ) : null}

      <label className={labelClass}>
        Kode authenticator untuk publikasi atau penarikan konten
        <input
          className={fieldClass}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={8}
          value={mfaCode}
          onChange={(event) => setMfaCode(event.target.value)}
          placeholder="Kode 6 digit"
        />
      </label>

      {!siteConfigurationReady ? (
        <div className="border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">CMS belum disiapkan</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Provisioning hanya membuat halaman awal dan konfigurasi sebagai draft. Tindakan ini
            tidak menerbitkan konten. Pengelolaan FAQ tersedia setelah provisioning selesai.
          </p>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void provisionStarter()}
            className="mt-4"
          >
            Siapkan konten awal CMS
          </Button>
        </div>
      ) : pages.length === 0 ? (
        <p className="text-sm text-slate-600">
          SiteConfiguration sudah tersedia, tetapi belum ada halaman CMS yang terdaftar.
        </p>
      ) : null}

      {tab === 'site' && siteConfigurationReady ? (
        <form
          onSubmit={saveSiteConfigurationDraft}
          onChange={() => {
            setSitePreviewRevisionId(null);
            setSitePreviewWarnings([]);
          }}
          className="space-y-6"
        >
          <div className="border-b border-slate-200 pb-4">
            <h2 className="font-editorial text-2xl text-ink">Identitas website & SEO</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Perubahan disimpan sebagai draft SiteConfiguration. Navigasi Header/Footer tetap
              dikelola melalui menu Navigation.
            </p>
          </div>
          <fieldset className="grid gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-slate-900">Identitas brand</legend>
            <label className={labelClass}>
              Nama brand Header
              <input
                className={fieldClass}
                required
                maxLength={120}
                value={siteEditable.header.brandName}
                onChange={(event) =>
                  setSiteEditable((s) => ({ ...s, header: { brandName: event.target.value } }))
                }
              />
            </label>
            <label className={labelClass}>
              Nama brand Footer
              <input
                className={fieldClass}
                required
                maxLength={120}
                value={siteEditable.footer.brandName}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: { ...s.footer, brandName: event.target.value },
                  }))
                }
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Logo Header & Footer
              <select
                className={fieldClass}
                value={siteLogoMediaId}
                onChange={(event) => setSiteLogoMediaId(event.target.value)}
              >
                <option value="">Gunakan logo bawaan</option>
                {siteLogoMediaId &&
                !mediaItems.some((item) => item.mediaAssetId === siteLogoMediaId) ? (
                  <option value={siteLogoMediaId}>Logo tersimpan · status perlu diperiksa</option>
                ) : null}
                {mediaItems.map((item) => (
                  <option key={item.mediaAssetId} value={item.mediaAssetId}>
                    {item.originalFilename} ·{' '}
                    {item.visibility === 'PUBLIC' && !item.publicDeliveryBlocked
                      ? 'Publik'
                      : 'Privat'}
                  </option>
                ))}
              </select>
            </label>
            {siteLogoMediaId ? (
              <label className={`${labelClass} sm:col-span-2`}>
                Alt text logo
                <input
                  className={fieldClass}
                  required
                  maxLength={500}
                  value={siteLogoAltText}
                  onChange={(event) => setSiteLogoAltText(event.target.value)}
                />
              </label>
            ) : null}
            <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
              Pilih aset CMS berstatus CLEAN. Publikasi memerlukan persetujuan PUBLIC dan safe
              variants; status serta kesiapan akhir tetap divalidasi backend.
            </p>
            <label className={`${labelClass} sm:col-span-2`}>
              Deskripsi Footer
              <textarea
                className={fieldClass}
                required
                rows={3}
                maxLength={1000}
                value={siteEditable.footer.description}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: { ...s.footer, description: event.target.value },
                  }))
                }
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Alamat fisik
              <input
                className={fieldClass}
                maxLength={500}
                value={siteEditable.footer.physicalAddress ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: { ...s.footer, physicalAddress: event.target.value || null },
                  }))
                }
              />
            </label>
          </fieldset>
          <fieldset className="grid gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-slate-900">
              Tautan kebijakan Footer
            </legend>
            <label className={labelClass}>
              Label Kebijakan Privasi
              <input
                className={fieldClass}
                required
                maxLength={80}
                value={siteEditable.footer.policyLinks.privacy.label}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: {
                      ...s.footer,
                      policyLinks: {
                        ...s.footer.policyLinks,
                        privacy: { ...s.footer.policyLinks.privacy, label: event.target.value },
                      },
                    },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Slug halaman Privasi
              <input
                className={fieldClass}
                required
                maxLength={180}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                value={siteEditable.footer.policyLinks.privacy.pageSlug}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: {
                      ...s.footer,
                      policyLinks: {
                        ...s.footer.policyLinks,
                        privacy: { ...s.footer.policyLinks.privacy, pageSlug: event.target.value },
                      },
                    },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Label Syarat & Ketentuan
              <input
                className={fieldClass}
                required
                maxLength={80}
                value={siteEditable.footer.policyLinks.terms.label}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: {
                      ...s.footer,
                      policyLinks: {
                        ...s.footer.policyLinks,
                        terms: { ...s.footer.policyLinks.terms, label: event.target.value },
                      },
                    },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Slug halaman Syarat & Ketentuan
              <input
                className={fieldClass}
                required
                maxLength={180}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                value={siteEditable.footer.policyLinks.terms.pageSlug}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: {
                      ...s.footer,
                      policyLinks: {
                        ...s.footer.policyLinks,
                        terms: { ...s.footer.policyLinks.terms, pageSlug: event.target.value },
                      },
                    },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Label Kebijakan Refund
              <input
                className={fieldClass}
                required
                maxLength={80}
                value={siteEditable.footer.policyLinks.refund.label}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: {
                      ...s.footer,
                      policyLinks: {
                        ...s.footer.policyLinks,
                        refund: { ...s.footer.policyLinks.refund, label: event.target.value },
                      },
                    },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Slug halaman Refund
              <input
                className={fieldClass}
                required
                maxLength={180}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                value={siteEditable.footer.policyLinks.refund.pageSlug}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    footer: {
                      ...s.footer,
                      policyLinks: {
                        ...s.footer.policyLinks,
                        refund: { ...s.footer.policyLinks.refund, pageSlug: event.target.value },
                      },
                    },
                  }))
                }
              />
            </label>
          </fieldset>
          <fieldset className="grid gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-slate-900">CTA Header</legend>
            <label className={labelClass}>
              Label CTA
              <input
                className={fieldClass}
                maxLength={120}
                value={siteEditable.headerCta?.label ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    headerCta: event.target.value
                      ? {
                          label: event.target.value,
                          targetType: s.headerCta?.targetType ?? 'PAGE',
                          target: s.headerCta?.target ?? 'contact',
                        }
                      : null,
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Jenis target
              <select
                className={fieldClass}
                value={siteEditable.headerCta?.targetType ?? 'PAGE'}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    headerCta: s.headerCta
                      ? { ...s.headerCta, targetType: event.target.value as 'PAGE' | 'URL' }
                      : {
                          label: 'Hubungi kami',
                          targetType: event.target.value as 'PAGE' | 'URL',
                          target: '',
                        },
                  }))
                }
              >
                <option value="PAGE">Halaman internal</option>
                <option value="URL">URL eksternal</option>
              </select>
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              {siteEditable.headerCta?.targetType === 'URL'
                ? 'URL absolut (HTTP/HTTPS)'
                : 'Slug halaman terpublikasi'}
              <input
                className={fieldClass}
                maxLength={500}
                value={siteEditable.headerCta?.target ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    headerCta: s.headerCta
                      ? { ...s.headerCta, target: event.target.value }
                      : { label: 'Hubungi kami', targetType: 'PAGE', target: event.target.value },
                  }))
                }
              />
            </label>
          </fieldset>
          <fieldset className="grid gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-slate-900">
              Kontak & media sosial
            </legend>
            <label className={labelClass}>
              WhatsApp (+kode negara)
              <input
                className={fieldClass}
                placeholder="+6281234567890"
                value={siteEditable.contact.whatsappNumber ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    contact: { ...s.contact, whatsappNumber: event.target.value || null },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Email
              <input
                className={fieldClass}
                type="email"
                maxLength={320}
                value={siteEditable.contact.email ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    contact: {
                      ...s.contact,
                      email: event.target.value.trim().toLowerCase() || null,
                    },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Instagram URL
              <input
                className={fieldClass}
                type="url"
                placeholder="https://www.instagram.com/..."
                value={siteEditable.social.instagramUrl ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    social: { ...s.social, instagramUrl: event.target.value || null },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              TikTok URL
              <input
                className={fieldClass}
                type="url"
                placeholder="https://www.tiktok.com/@..."
                value={siteEditable.social.tiktokUrl ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    social: { ...s.social, tiktokUrl: event.target.value || null },
                  }))
                }
              />
            </label>
          </fieldset>
          <fieldset className="grid gap-4 border border-slate-200 bg-white p-4">
            <legend className="px-1 text-sm font-semibold text-slate-900">SEO dasar</legend>
            <label className={labelClass}>
              Judul SEO
              <input
                className={fieldClass}
                required
                maxLength={180}
                value={siteEditable.seo.title}
                onChange={(event) =>
                  setSiteEditable((s) => ({ ...s, seo: { ...s.seo, title: event.target.value } }))
                }
              />
            </label>
            <label className={labelClass}>
              Deskripsi SEO
              <textarea
                className={fieldClass}
                rows={3}
                maxLength={320}
                value={siteEditable.seo.description ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    seo: { ...s.seo, description: event.target.value || null },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Canonical path
              <input
                className={fieldClass}
                placeholder="/"
                value={siteEditable.seo.canonicalPath ?? ''}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    seo: { ...s.seo, canonicalPath: event.target.value || null },
                  }))
                }
              />
            </label>
            <label className={labelClass}>
              Robots
              <select
                className={fieldClass}
                value={siteEditable.seo.robots}
                onChange={(event) =>
                  setSiteEditable((s) => ({
                    ...s,
                    seo: {
                      ...s.seo,
                      robots: event.target.value as SiteConfigurationEditable['seo']['robots'],
                    },
                  }))
                }
              >
                <option value="index,follow">Index, follow</option>
                <option value="noindex,follow">No index, follow</option>
                <option value="noindex,nofollow">No index, no follow</option>
              </select>
            </label>
          </fieldset>
          <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
            <Button
              type="submit"
              disabled={
                saving || (!siteConfiguration?.currentDraft && !siteConfiguration?.published)
              }
            >
              {saving ? 'Menyimpan…' : 'Simpan draft konfigurasi'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={saving || !siteConfiguration?.currentDraft}
              onClick={() => void previewSiteConfiguration()}
            >
              Preview draft
            </Button>
            <Button
              type="button"
              disabled={
                saving ||
                !siteConfiguration?.currentDraft ||
                sitePreviewRevisionId !== siteConfiguration.currentDraft.id ||
                sitePreviewWarnings.length > 0
              }
              onClick={() => void publishSiteConfiguration()}
            >
              Publikasikan konfigurasi
            </Button>
          </div>
          {sitePreviewWarnings.length ? (
            <div
              role="alert"
              className="border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
            >
              <p className="font-semibold">Preview menemukan hal yang perlu diperiksa:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {sitePreviewWarnings.map((warning, index) => (
                  <li key={`${warning.code}-${warning.target ?? index}`}>
                    {warning.code}
                    {warning.target ? ` — ${warning.target}` : ''}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs">
                Perbaiki sumber terkait, simpan ulang draft, lalu jalankan preview kembali.
              </p>
            </div>
          ) : null}
          {showSitePreview ? (
            <section
              className="space-y-4 border border-slate-300 bg-white p-4 sm:p-6"
              aria-label="Preview visual SiteConfiguration"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-forest">
                    Preview visual lokal
                  </p>
                  <h3 className="mt-1 font-editorial text-2xl text-ink">Header & Footer</h3>
                </div>
                <span className="border border-slate-300 px-2 py-1 text-[10px] font-semibold">
                  DRAFT · BELUM PUBLIK
                </span>
              </div>
              <div className="overflow-hidden border border-slate-200">
                <header className="space-y-4 bg-[#17211b] p-5 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.16em] text-white/60">
                        Brand Header
                      </p>
                      <p className="mt-1 font-editorial text-xl">{siteEditable.header.brandName}</p>
                    </div>
                    <div className="border border-white/25 px-3 py-2 text-xs">
                      {siteLogoMediaId
                        ? `Logo draft · ${siteLogoAltText || 'alt text belum diisi'}`
                        : 'Logo bawaan'}
                    </div>
                  </div>
                  <nav
                    className="flex flex-wrap gap-x-5 gap-y-2 border-t border-white/15 pt-3"
                    aria-label="Preview navigasi Header"
                  >
                    {headerNavigationPreview.length ? (
                      headerNavigationPreview.map((item, index) => (
                        <span key={item.label + index} className="text-xs text-white/85">
                          {item.label}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-white/50">
                        Belum ada item navigasi Header pada snapshot ini.
                      </span>
                    )}
                  </nav>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3">
                    <span className="text-[10px] uppercase tracking-wide text-white/50">
                      CTA Header
                    </span>
                    {siteEditable.headerCta ? (
                      <span className="bg-white px-3 py-2 text-xs font-semibold text-ink">
                        {siteEditable.headerCta.label}
                      </span>
                    ) : (
                      <span className="text-xs text-white/60">CTA tidak aktif</span>
                    )}
                  </div>
                </header>
                <footer className="grid gap-6 bg-[#f2f0e9] p-5 text-ink sm:grid-cols-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                      Brand Footer
                    </p>
                    <h4 className="mt-1 font-editorial text-xl">{siteEditable.footer.brandName}</h4>
                    <p className="mt-2 max-w-md text-xs leading-6 text-ink-secondary">
                      {siteEditable.footer.description}
                    </p>
                    {siteEditable.footer.physicalAddress ? (
                      <p className="mt-3 text-xs text-ink-secondary">
                        {siteEditable.footer.physicalAddress}
                      </p>
                    ) : null}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-ink-muted">
                        Navigasi Footer
                      </p>
                      <ul className="mt-2 space-y-2">
                        {footerNavigationPreview.map((item, index) => (
                          <li key={item.label + index} className="text-xs">
                            {item.label}
                          </li>
                        ))}
                        {!footerNavigationPreview.length ? (
                          <li className="text-xs text-ink-muted">Belum ada item</li>
                        ) : null}
                      </ul>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-ink-muted">
                        Kebijakan
                      </p>
                      <ul className="mt-2 space-y-2">
                        <li className="text-xs">{siteEditable.footer.policyLinks.privacy.label}</li>
                        <li className="text-xs">{siteEditable.footer.policyLinks.terms.label}</li>
                        <li className="text-xs">{siteEditable.footer.policyLinks.refund.label}</li>
                      </ul>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-ink-muted">Kontak</p>
                      <p className="mt-2 text-xs">
                        {siteEditable.contact.whatsappNumber || 'WhatsApp belum diatur'}
                      </p>
                      <p className="mt-1 text-xs">
                        {siteEditable.contact.email || 'Email belum diatur'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-ink-muted">Sosial</p>
                      <p className="mt-2 text-xs">
                        {siteEditable.social.instagramUrl || 'Instagram belum diatur'}
                      </p>
                      <p className="mt-1 text-xs">
                        {siteEditable.social.tiktokUrl || 'TikTok belum diatur'}
                      </p>
                    </div>
                  </div>
                </footer>
              </div>
              <p className="text-xs leading-5 text-slate-500">
                Preview menampilkan field yang akan dipublikasikan dan snapshot navigasi terakhir
                yang disimpan pada SiteConfiguration draft. Jika source Header/Footer baru saja
                diubah, simpan draft konfigurasi lagi lalu preview ulang. Binary logo draft tidak
                dimuat pada preview ini; status public delivery tetap ditentukan backend
                {selectedLogoAsset
                  ? ` (aset: ${selectedLogoAsset.originalFilename}, ${selectedLogoAsset.visibility}).`
                  : siteLogoMediaId
                    ? ' (status aset belum tersedia pada daftar media CLEAN).'
                    : '.'}
              </p>
            </section>
          ) : null}
          <p className="text-xs leading-5 text-slate-500">
            Publikasi memerlukan MFA terbaru. Preview memeriksa target halaman dan kesiapan logo;
            publikasi hanya tersedia setelah preview tanpa peringatan. Nilai Header/Footer tampil
            setelah revisi dipublikasikan.
          </p>
        </form>
      ) : tab === 'pages' || !siteConfigurationReady ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {Object.entries(pageNames)
                .filter(([slug]) => pages.some((item) => item.slug === slug))
                .map(([slug, name]) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setSelectedSlug(slug)}
                    className={`border px-3 py-2 text-sm ${selectedSlug === slug ? 'border-forest bg-forest text-white' : 'border-slate-300 bg-white text-slate-700'}`}
                  >
                    {name}
                  </button>
                ))}
            </div>
            {!pages.some((item) => item.slug === 'team') ? (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => void createTeamDirectoryPage()}
              >
                Buat halaman Direktori Tim
              </Button>
            ) : null}
          </div>
          {page ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 py-4">
                <div>
                  <h2 className="font-editorial text-2xl text-ink">
                    {pageNames[page.slug] ?? page.slug}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    /{page.slug} · Status: {page.status}
                  </p>
                </div>
                <span className="text-xs text-slate-500">
                  {page.draft
                    ? 'Draft tersedia'
                    : page.published
                      ? 'Menggunakan revisi publikasi'
                      : 'Belum ada revisi'}
                </span>
              </div>
              <form
                onSubmit={savePage}
                onChange={() => {
                  setPagePreview(null);
                  setPagePreviewRevisionId(null);
                }}
                className="space-y-5"
              >
                <label className={labelClass}>
                  Judul halaman
                  <input
                    className={fieldClass}
                    required
                    maxLength={180}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>
                <label className={labelClass}>
                  Pengantar
                  <textarea
                    className={fieldClass}
                    rows={3}
                    maxLength={page.templateKey === 'TEAM_DIRECTORY' ? 10000 : 5000}
                    value={intro}
                    onChange={(event) => setIntro(event.target.value)}
                  />
                </label>
                {page.templateKey === 'TEAM_DIRECTORY' ? (
                  <fieldset className="grid gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-3">
                    <legend className="px-1 text-sm font-semibold text-slate-900">
                      Ringkasan tim (opsional, data editorial)
                    </legend>
                    <label className={labelClass}>
                      Total anggota
                      <input
                        className={fieldClass}
                        type="number"
                        min={0}
                        step={1}
                        value={teamSummary.totalMembers}
                        onChange={(event) =>
                          setTeamSummary((current) => ({
                            ...current,
                            totalMembers: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className={labelClass}>
                      Total perjalanan
                      <input
                        className={fieldClass}
                        type="number"
                        min={0}
                        step={1}
                        value={teamSummary.totalTrips}
                        onChange={(event) =>
                          setTeamSummary((current) => ({
                            ...current,
                            totalTrips: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className={labelClass}>
                      Rating rata-rata (0–5)
                      <input
                        className={fieldClass}
                        type="number"
                        min={0}
                        max={5}
                        step={0.01}
                        value={teamSummary.averageRating}
                        onChange={(event) =>
                          setTeamSummary((current) => ({
                            ...current,
                            averageRating: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <p className="text-xs leading-5 text-slate-500 sm:col-span-3">
                      Ringkasan tidak dihitung otomatis dari transaksi; Owner/Admin mengisi angka
                      editorial yang sudah ditinjau.
                    </p>
                  </fieldset>
                ) : null}
                {page.templateKey === 'POLICY' ? (
                  <>
                    <label className={labelClass}>
                      Tanggal pembaruan
                      <input
                        className={fieldClass}
                        required
                        maxLength={80}
                        value={lastUpdated}
                        onChange={(event) => setLastUpdated(event.target.value)}
                      />
                    </label>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">Isi kebijakan</h3>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setSections((items) => [...items, { heading: '', body: '' }]);
                            setPagePreview(null);
                            setPagePreviewRevisionId(null);
                          }}
                        >
                          Tambah bagian
                        </Button>
                      </div>
                      {sections.map((item, index) => (
                        <fieldset
                          key={index}
                          className="space-y-3 border border-slate-200 bg-white p-4"
                        >
                          <div className="flex items-center justify-between">
                            <legend className="text-xs font-semibold text-slate-500">
                              Bagian {index + 1}
                            </legend>
                            <button
                              type="button"
                              onClick={() => {
                                setSections((items) =>
                                  items.filter((_, itemIndex) => itemIndex !== index),
                                );
                                setPagePreview(null);
                                setPagePreviewRevisionId(null);
                              }}
                              className="text-xs text-red-700 underline"
                            >
                              Hapus bagian
                            </button>
                          </div>
                          <label className={labelClass}>
                            Subjudul
                            <input
                              className={fieldClass}
                              required
                              maxLength={180}
                              value={item.heading}
                              onChange={(event) =>
                                updateSection(index, 'heading', event.target.value)
                              }
                            />
                          </label>
                          <label className={labelClass}>
                            Isi
                            <textarea
                              className={fieldClass}
                              required
                              rows={7}
                              maxLength={10000}
                              value={item.body}
                              onChange={(event) => updateSection(index, 'body', event.target.value)}
                            />
                          </label>
                        </fieldset>
                      ))}
                    </div>
                  </>
                ) : null}
                <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
                  <Button
                    type="submit"
                    disabled={saving || (!page.currentDraftRevisionId && !page.publishedRevisionId)}
                  >
                    {saving ? 'Menyimpan…' : 'Simpan draft'}
                  </Button>
                  {page.draft ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void previewPage()}
                    >
                      Preview & validasi
                    </Button>
                  ) : null}
                  {page.draft ? (
                    <Button
                      type="button"
                      disabled={
                        saving ||
                        hasUnresolvedPlaceholders ||
                        pagePreviewRevisionId !== page.currentDraftRevisionId
                      }
                      onClick={() => void publishPage()}
                    >
                      Publikasikan
                    </Button>
                  ) : null}
                  {page.publishedRevisionId ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void unpublishPage()}
                    >
                      Tarik publikasi
                    </Button>
                  ) : null}
                </div>
                {page.draft ? (
                  <p className="text-xs leading-5 text-slate-500">
                    Publikasi memerlukan preview revision terbaru dan verifikasi MFA.{' '}
                    {hasUnresolvedPlaceholders
                      ? 'Ganti placeholder tanggal atau kontak sebelum menerbitkan kebijakan.'
                      : ''}
                  </p>
                ) : null}
              </form>
              {pagePreview && pagePreviewRevisionId === pagePreview.revisionId ? (
                <section
                  className="space-y-4 border border-slate-300 bg-white p-5"
                  aria-label="Preview halaman CMS"
                >
                  <div className="border-b border-slate-200 pb-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-forest">
                      Preview draft · belum publik
                    </p>
                    <h3 className="mt-2 font-editorial text-3xl text-ink">
                      {String(pagePreview.content.title ?? '')}
                    </h3>
                    <p className="mt-2 text-xs text-slate-500">
                      /{pagePreview.slug} · {pagePreview.templateKey}
                    </p>
                  </div>
                  {pagePreview.content.intro ? (
                    <p className="max-w-3xl whitespace-pre-wrap text-sm leading-7 text-ink-secondary">
                      {String(pagePreview.content.intro)}
                    </p>
                  ) : null}
                  {pagePreview.templateKey === 'POLICY' &&
                  Array.isArray(pagePreview.content.sections) ? (
                    <div className="space-y-5">
                      {(pagePreview.content.sections as PolicySection[]).map((item, index) => (
                        <article key={index} className="max-w-3xl">
                          <h4 className="font-semibold text-ink">{item.heading}</h4>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink-secondary">
                            {item.body}
                          </p>
                        </article>
                      ))}
                    </div>
                  ) : null}
                  {pagePreview.templateKey === 'TEAM_DIRECTORY' &&
                  pagePreview.content.teamSummary ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {Object.entries(
                        pagePreview.content.teamSummary as Record<string, number>,
                      ).map(([key, value]) => (
                        <div key={key} className="border border-slate-200 p-3">
                          <p className="text-[10px] uppercase tracking-wide text-forest">{key}</p>
                          <p className="mt-1 text-xl font-semibold text-ink">{value}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <p className="border-t border-slate-200 pt-3 text-xs text-slate-500">
                    Snapshot yang dikembalikan backend. Preview tidak memublikasikan perubahan.
                  </p>
                </section>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-slate-600">
              Halaman belum diprovisikan. Jalankan provisioning CMS terlebih dahulu.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl text-ink">Daftar FAQ</h2>
              <Button type="button" onClick={newFaq}>
                Tambah FAQ
              </Button>
            </div>
            {faqs.map((faq) => (
              <button
                key={faq.id}
                type="button"
                onClick={() => chooseFaq(faq)}
                className={`block w-full border p-4 text-left ${selectedFaqId === faq.id ? 'border-forest bg-forest/5' : 'border-slate-200 bg-white'}`}
              >
                <span className="block text-sm font-medium text-slate-900">{faq.question}</span>
                <span className="mt-2 block text-xs text-slate-500">
                  {faq.category ?? 'Tanpa kategori'} ·{' '}
                  {faq.isPublished ? 'Aktif' : 'Tidak ditampilkan'}
                </span>
              </button>
            ))}
            <Button
              type="button"
              variant="secondary"
              disabled={saving || !faqs.length}
              onClick={() => void publishFaqSnapshot()}
            >
              Terapkan FAQ ke website
            </Button>
            <p className="text-xs leading-5 text-slate-500">
              FAQ yang disimpan menjadi sumber CMS. Tombol ini membuat dan menerbitkan snapshot
              SiteConfiguration agar perubahan tampil pada website.
            </p>
          </section>
          <form onSubmit={saveFaq} className="space-y-4 border-y border-slate-200 py-5">
            <h2 className="font-editorial text-2xl text-ink">
              {selectedFaqId ? 'Ubah FAQ' : 'FAQ baru'}
            </h2>
            <label className={labelClass}>
              Pertanyaan
              <input
                className={fieldClass}
                required
                maxLength={500}
                value={faqForm.question}
                onChange={(event) =>
                  setFaqForm((form) => ({ ...form, question: event.target.value }))
                }
              />
            </label>
            <label className={labelClass}>
              Jawaban
              <textarea
                className={fieldClass}
                required
                rows={8}
                value={faqForm.answer}
                onChange={(event) =>
                  setFaqForm((form) => ({ ...form, answer: event.target.value }))
                }
              />
            </label>
            <label className={labelClass}>
              Kategori
              <input
                className={fieldClass}
                maxLength={100}
                value={faqForm.category}
                onChange={(event) =>
                  setFaqForm((form) => ({ ...form, category: event.target.value }))
                }
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={faqForm.isPublished}
                onChange={(event) =>
                  setFaqForm((form) => ({ ...form, isPublished: event.target.checked }))
                }
              />{' '}
              Tampilkan di website saat snapshot diterbitkan
            </label>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan FAQ'}
              </Button>
              {selectedFaqId ? (
                <Button type="button" variant="secondary" onClick={newFaq}>
                  Batal edit
                </Button>
              ) : null}
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
