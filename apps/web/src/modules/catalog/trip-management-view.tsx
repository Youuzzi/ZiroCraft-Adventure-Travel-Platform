'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/features/identity/auth-gate';

type Revision = { id: string; revisionNumber: number; contentSnapshot: Record<string, unknown>; publicationState: string };
type Product = {
  id: string; slug: string; participationType: 'OPEN_TRIP' | 'PRIVATE_TRIP'; status: string;
  currentDraftRevisionId: string | null; publishedRevisionId: string | null;
  currentDraftRevision: Revision | null; publishedRevision: Revision | null;
  currentDraftReviews: Array<{ id: string; reviewedAt: string }>;
};
type ProductSummary = { id: string; slug: string; participationType: string; status: string };
type AvailabilitySummary = { id: string; availabilityStatus: 'ON' | 'OFF'; availabilityReason: string | null };
type Preview = {
  productId: string; revisionId: string; revisionNumber: number; publicationState: string;
  contentSnapshot: Record<string, unknown>;
  mediaAssociations: Array<{ mediaAssetId: string; usageRole: string; sortOrder: number; altText: string | null; caption: string | null; visibility: string; scanStatus: string }>;
};
type FormState = { slug: string; participationType: 'OPEN_TRIP' | 'PRIVATE_TRIP'; title: string; shortDescription: string; description: string; seoTitle: string; seoDescription: string; registeredAddressRequired: boolean };
const emptyForm: FormState = { slug: '', participationType: 'OPEN_TRIP', title: '', shortDescription: '', description: '', seoTitle: '', seoDescription: '', registeredAddressRequired: false };
const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const asRecords = (value: unknown): Array<Record<string, unknown>> => Array.isArray(value) ? value.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Array<Record<string, unknown>> : [];
const readContent = (revision: Revision | null) => {
  const snapshot = revision?.contentSnapshot ?? {};
  const content = (snapshot.content ?? {}) as Record<string, unknown>;
  const seo = (snapshot.seo ?? {}) as Record<string, unknown>;
  const participantRequirements = (snapshot.participantRequirements ?? {}) as Record<string, unknown>;
  return {
    title: String(content.title ?? ''), shortDescription: String(content.shortDescription ?? ''),
    description: String(content.description ?? ''), seoTitle: String(seo.title ?? ''),
    seoDescription: String(seo.description ?? ''),
    registeredAddressRequired: participantRequirements.registeredAddressRequired === true,
  };
};

export function TripManagementView() {
  const session = useAuthSession();
  const permissions = session.permissions;
  const canCreate = permissions.includes('catalog.product.create');
  const canUpdate = permissions.includes('catalog.product.update');
  const canReview = permissions.includes('catalog.product.review');
  const canPublish = permissions.includes('catalog.product.publish');
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [availability, setAvailability] = useState<AvailabilitySummary[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [creating, setCreating] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [pendingReview, setPendingReview] = useState<{ revisionId: string; key: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest<{ data: ProductSummary[] }>('/admin/catalog/travel-products?page=1&pageSize=100'),
      apiRequest<{ data: AvailabilitySummary[] }>('/admin/catalog/travel-products/availability'),
    ]).then(([productResult, availabilityResult]) => {
      if (!active) return;
      setProducts(productResult.data);
      setAvailability(availabilityResult.data);
      const initialId = new URLSearchParams(window.location.search).get('productId');
      setSelectedId(current => current || initialId || productResult.data[0]?.id || '');
    }).catch(cause => {
      if (active) setError(cause instanceof ApiError ? cause.code : 'TRIP_LIST_READ_FAILED');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!selectedId || creating) {
      setDetail(null);
      if (creating) setForm(emptyForm);
      return;
    }
    let active = true;
    apiRequest<{ data: Product }>('/admin/catalog/travel-products/' + selectedId)
      .then(result => {
        if (!active) return;
        setDetail(result.data);
        const revision = result.data.currentDraftRevision ?? result.data.publishedRevision;
        setForm(current => ({ ...current, slug: result.data.slug, participationType: result.data.participationType, ...readContent(revision) }));
      }).catch(cause => {
        if (active) setError(cause instanceof ApiError ? cause.code : 'TRIP_DETAIL_READ_FAILED');
      });
    return () => { active = false; };
  }, [selectedId, creating]);

  const availabilityMap = useMemo(() => new Map(availability.map(item => [item.id, item])), [availability]);
  const selectedAvailability = selectedId ? availabilityMap.get(selectedId) : null;
  const currentRevisionId = detail?.currentDraftRevision?.id ?? null;
  const expectedRevisionId = currentRevisionId ?? detail?.publishedRevision?.id ?? null;
  const reviewed = Boolean(detail?.currentDraftRevision && detail.currentDraftReviews.length > 0);
  const isDraftDirty = useMemo(() => {
    if (!detail?.currentDraftRevision) return false;
    const saved = readContent(detail.currentDraftRevision);
    return (Object.keys(saved) as Array<keyof typeof saved>).some(key => form[key] !== saved[key]);
  }, [detail, form]);

  function updateForm(patch: Partial<FormState>) {
    setForm(current => ({ ...current, ...patch }));
    setPreview(null);
    setReviewMode(false);
  }

  async function refreshData() {
    setPreview(null);
    setReviewMode(false);
    setRefresh(value => value + 1);
    if (selectedId) {
      const result = await apiRequest<{ data: Product }>('/admin/catalog/travel-products/' + selectedId);
      setDetail(result.data);
      setForm(current => ({ ...current, ...readContent(result.data.currentDraftRevision ?? result.data.publishedRevision) }));
    }
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (creating || !detail) {
        const created = await apiRequest<{ data: Product }>('/admin/catalog/travel-products', {
          method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            slug: form.slug.trim(), participationType: form.participationType,
            contentSnapshot: {
              schemaVersion: 1, templateVersion: 1,
              content: { title: form.title.trim(), shortDescription: form.shortDescription.trim() || null, description: form.description.trim() },
              seo: { title: form.seoTitle.trim() || null, description: form.seoDescription.trim() || null, canonicalPath: '/' + form.slug.trim() },
              participantRequirements: { registeredAddressRequired: form.registeredAddressRequired },
            },
          }),
        });
        setSelectedId(created.data.id);
        setCreating(false);
        setNotice('Trip baru tersimpan sebagai Draft. Belum tampil di website publik.');
        setRefresh(value => value + 1);
      } else {
        if (!expectedRevisionId) throw new Error('TRIP_REVISION_BASE_MISSING');
        await apiRequest('/admin/catalog/travel-products/' + detail.id + '/draft', {
          method: 'PUT', headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            expectedRevisionId,
            contentSnapshot: {
              content: { title: form.title.trim(), shortDescription: form.shortDescription.trim() || null, description: form.description.trim() },
              seo: { title: form.seoTitle.trim() || null, description: form.seoDescription.trim() || null },
              participantRequirements: { registeredAddressRequired: form.registeredAddressRequired },
            },
          }),
        });
        setNotice('Draft revision baru tersimpan. Konten lain yang tidak diubah tetap dipertahankan.');
        await refreshData();
      }
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : cause instanceof Error ? cause.message : 'TRIP_DRAFT_SAVE_FAILED');
    } finally {
      setSaving(false);
    }
  }

  async function loadDraftPreview(): Promise<Preview> {
    if (!detail?.currentDraftRevision) throw new Error('TRIP_DRAFT_REQUIRED');
    if (isDraftDirty) throw new Error('SAVE_DRAFT_BEFORE_PREVIEW');
    const revisionId = detail.currentDraftRevision.id;
    const result = await apiRequest<{ data: Preview }>('/admin/catalog/travel-products/' + detail.id + '/preview', {
      method: 'POST', body: JSON.stringify({ revisionId }),
    });
    if (result.data.revisionId !== revisionId) throw new Error('TRIP_PREVIEW_REVISION_MISMATCH');
    return result.data;
  }

  async function previewDraft() {
    setSaving(true);
    setError(null);
    try {
      setPreview(await loadDraftPreview());
      setReviewMode(false);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : cause instanceof Error ? cause.message : 'TRIP_PREVIEW_FAILED');
    } finally { setSaving(false); }
  }

  async function openReviewPreview() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      setPreview(await loadDraftPreview());
      setReviewMode(true);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : cause instanceof Error ? cause.message : 'TRIP_PREVIEW_FAILED');
    } finally { setSaving(false); }
  }

  async function confirmReview() {
    const revisionId = detail?.currentDraftRevision?.id;
    if (!revisionId || !reviewMode || preview?.revisionId !== revisionId || isDraftDirty) return;
    setSaving(true);
    setError(null);
    const key = pendingReview?.revisionId === revisionId ? pendingReview.key : crypto.randomUUID();
    setPendingReview({ revisionId, key });
    try {
      await apiRequest('/admin/catalog/travel-products/' + detail.id + '/review', {
        method: 'POST', headers: { 'Idempotency-Key': key },
        body: JSON.stringify({ revisionId }),
      });
      setPendingReview(null);
      setNotice('Review untuk revision yang ditampilkan berhasil dicatat.');
      await refreshData();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : cause instanceof Error ? cause.message : 'TRIP_REVIEW_FAILED');
    } finally { setSaving(false); }
  }

  async function publishDraft() {
    if (!detail?.currentDraftRevision || !reviewed || isDraftDirty) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/admin/catalog/travel-products/' + detail.id + '/publish', {
        method: 'POST', body: JSON.stringify({ expectedRevisionId: detail.currentDraftRevision.id }),
      });
      setNotice('Published revision terbaru berhasil diterbitkan.');
      await refreshData();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'TRIP_PUBLISH_FAILED');
    } finally { setSaving(false); }
  }

  function startCreate() {
    setSelectedId('');
    setDetail(null);
    setForm(emptyForm);
    setCreating(true);
    setPreview(null);
    setReviewMode(false);
    setPendingReview(null);
    setNotice(null);
  }

  const canSave = creating ? canCreate : canUpdate;
  const previewSnapshot = asRecord(preview?.contentSnapshot);
  const previewContent = asRecord(previewSnapshot.content);
  const previewPackages = asRecords(previewSnapshot.packages);
  const previewDestinations = asRecords(previewSnapshot.destinations);
  const previewCategories = asRecords(previewSnapshot.experienceCategories);
  const previewHighlights = asRecords(previewContent.highlights);
  const previewFacilities = asRecords(previewContent.facilities);
  const previewRequirements = asRecords(previewContent.requirements);
  const previewSafetyNotices = asRecords(previewContent.safetyNotices);
  const previewParticipantRequirements = asRecord(previewSnapshot.participantRequirements);
  const previewMedia = preview?.mediaAssociations ?? [];

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">Operasional · Trip</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Kelola Trip</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Create, edit, preview, review, publish, atau simpan Draft. Menyimpan perubahan tidak otomatis menerbitkan Trip.
        </p>
      </section>

      {error ? <p role="alert" className="border-l-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900">Permintaan gagal ({error}).</p> : null}
      {notice ? <p role="status" className="border-l-2 border-forest bg-forest/5 px-4 py-3 text-sm text-forest">{notice}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="border-y border-slate-200">
          <div className="flex items-center justify-between border-b border-slate-200 py-3">
            <h2 className="font-semibold text-ink">Daftar Trip</h2>
            {canCreate ? <button type="button" onClick={startCreate} className="text-xs font-semibold text-forest underline">Buat Trip</button> : null}
          </div>
          {loading ? <p className="py-5 text-sm text-ink-secondary">Memuat…</p> : null}
          <ul className="divide-y divide-slate-200">
            {products.map(product => (
              <li key={product.id}>
                <button type="button" onClick={() => { setCreating(false); setSelectedId(product.id); setPreview(null); setError(null); }}
                  className={'w-full px-3 py-3 text-left ' + (selectedId === product.id && !creating ? 'bg-brand-50' : 'hover:bg-slate-50')}>
                  <span className="block text-sm font-semibold text-ink">{product.slug}</span>
                  <span className="mt-1 block text-xs text-ink-muted">{product.status} · {availabilityMap.get(product.id)?.availabilityStatus ?? 'ON'}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="min-w-0">
          {creating || detail ? (
            <form onSubmit={saveDraft} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div><h2 className="font-semibold text-ink">{creating ? 'Trip baru' : form.title || detail?.slug}</h2>
                  <p className="mt-1 text-xs text-ink-muted">{creating ? 'Status awal: DRAFT' : detail?.status + ' · ' + (selectedAvailability?.availabilityStatus ?? 'ON')}</p></div>
                {!creating && selectedAvailability?.availabilityStatus === 'OFF' ? <span className="text-xs font-semibold text-red-700">Trip OFF · tetap tersembunyi setelah Publish</span> : null}
              </div>
              {creating ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-medium text-ink-secondary">Slug<input value={form.slug} onChange={event => updateForm({ slug: event.target.value })} required maxLength={180} pattern="[A-Za-z0-9]+(-[A-Za-z0-9]+)*" className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
                  <label className="text-xs font-medium text-ink-secondary">Tipe partisipasi<select value={form.participationType} onChange={event => updateForm({ participationType: event.target.value as FormState['participationType'] })} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"><option value="OPEN_TRIP">Open Trip</option><option value="PRIVATE_TRIP">Private Trip</option></select></label>
                </div>
              ) : null}
              <label className="block text-xs font-medium text-ink-secondary">Judul Trip<input value={form.title} onChange={event => updateForm({ title: event.target.value })} required maxLength={180} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
              <label className="block text-xs font-medium text-ink-secondary">Deskripsi singkat<input value={form.shortDescription} onChange={event => updateForm({ shortDescription: event.target.value })} maxLength={300} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
              <label className="block text-xs font-medium text-ink-secondary">Deskripsi lengkap<textarea value={form.description} onChange={event => updateForm({ description: event.target.value })} required rows={6} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink" /></label>
              <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <label className="flex items-start gap-3 text-sm font-medium text-ink">
                  <input type="checkbox" checked={form.registeredAddressRequired} onChange={event => updateForm({ registeredAddressRequired: event.target.checked })} className="mt-0.5 h-4 w-4 accent-forest" />
                  <span>Wajib isi alamat peserta
                    <span className="mt-1 block text-xs font-normal leading-5 text-ink-muted">Aktifkan hanya jika operasional Trip membutuhkan alamat, misalnya untuk penjemputan. Jika tidak dicentang, alamat tetap tersedia di Booking tetapi opsional.</span>
                  </span>
                </label>
              </section>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-ink-secondary">SEO title<input value={form.seoTitle} onChange={event => updateForm({ seoTitle: event.target.value })} maxLength={180} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
                <label className="text-xs font-medium text-ink-secondary">SEO description<input value={form.seoDescription} onChange={event => updateForm({ seoDescription: event.target.value })} maxLength={300} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                {canSave ? <button type="submit" disabled={saving} className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Menyimpan…' : 'Simpan Draft'}</button> : null}
                {!creating && detail?.currentDraftRevision ? <button type="button" disabled={saving || isDraftDirty} onClick={previewDraft} className="min-h-10 border border-slate-300 px-4 text-sm text-ink disabled:opacity-40">Preview</button> : null}
                {!creating && detail?.currentDraftRevision && canReview ? <button type="button" disabled={saving || isDraftDirty} onClick={openReviewPreview} className="min-h-10 border border-slate-300 px-4 text-sm text-ink disabled:opacity-40">Review &amp; Periksa</button> : null}
                {!creating && detail?.currentDraftRevision && canPublish ? <button type="button" disabled={saving || !reviewed || isDraftDirty} onClick={publishDraft} className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-40">Publish</button> : null}
              </div>
              {isDraftDirty ? <p role="status" className="text-xs text-amber-800">Ada perubahan yang belum disimpan. Simpan Draft sebelum Preview, Review, atau Publish.</p> : null}
            </form>
          ) : <p className="py-8 text-sm text-ink-secondary">Pilih Trip atau buat Trip baru.</p>}

          {preview ? (
            <section className="mt-6 border border-slate-200 bg-white p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-forest">{reviewMode ? 'Review sebelum Publish' : 'Preview Draft'}</p>
                  <h3 className="mt-1 font-editorial text-2xl text-ink">{String(previewContent.title ?? form.title)}</h3>
                  <p className="mt-1 text-xs text-ink-muted">Revision {preview.revisionNumber} · {preview.revisionId}</p>
                </div>
                <button type="button" onClick={() => { setPreview(null); setReviewMode(false); }} className="text-xs font-semibold text-forest underline">Kembali ke editor</button>
              </div>

              <article className="mx-auto mt-5 max-w-4xl space-y-8">
                <header className="border-b border-slate-200 pb-6">
                  <p className="text-sm font-medium text-forest">{detail?.participationType === 'OPEN_TRIP' ? 'Open Trip' : 'Private Trip'}</p>
                  <h1 className="mt-3 font-editorial text-4xl font-normal leading-tight text-ink">{String(previewContent.title ?? '')}</h1>
                  {previewContent.shortDescription ? <p className="mt-4 text-base leading-7 text-ink-secondary">{String(previewContent.shortDescription)}</p> : null}
                  <div className="mt-5 whitespace-pre-wrap text-sm leading-7 text-ink-secondary">{String(previewContent.description ?? '')}</div>
                </header>

                {previewDestinations.length || previewCategories.length ? (
                  <section className="grid gap-5 sm:grid-cols-2">
                    {previewDestinations.length ? <div><h2 className="font-editorial text-xl text-ink">Destinasi</h2><ul className="mt-3 space-y-2 text-sm text-ink-secondary">{previewDestinations.map(item => <li key={String(item.id)}>{String(item.name)}{item.region ? ' · ' + String(item.region) : ''}</li>)}</ul></div> : null}
                    {previewCategories.length ? <div><h2 className="font-editorial text-xl text-ink">Pengalaman</h2><ul className="mt-3 space-y-2 text-sm text-ink-secondary">{previewCategories.map(item => <li key={String(item.id)}>{String(item.name)}</li>)}</ul></div> : null}
                  </section>
                ) : null}

                {previewHighlights.length ? <section><h2 className="font-editorial text-2xl text-ink">Keunggulan perjalanan</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">{previewHighlights.map((item, index) => <article key={index} className="border-b border-slate-200 pb-4"><h3 className="font-semibold text-ink">{String(item.title ?? '')}</h3>{item.description ? <p className="mt-2 text-sm leading-6 text-ink-secondary">{String(item.description)}</p> : null}</article>)}</div></section> : null}

                {previewPackages.map(pkg => (
                  <section key={String(pkg.id)} className="border-t border-slate-300 pt-6">
                    <p className="text-xs font-semibold text-forest">Paket {String(pkg.code)}</p>
                    <h2 className="mt-2 font-editorial text-2xl text-ink">{String(pkg.name)}</h2>
                    {pkg.description ? <p className="mt-2 text-sm leading-6 text-ink-secondary">{String(pkg.description)}</p> : null}
                    {pkg.terms ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink-secondary">{String(pkg.terms)}</p> : null}
                    <h3 className="mt-5 text-sm font-semibold text-ink">Harga per peserta</h3>
                    <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">{asRecords(pkg.tiers).map(tier => <li key={String(tier.id)} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="text-ink-secondary">{String(tier.minParticipants)}–{tier.maxParticipants == null ? 'seterusnya' : String(tier.maxParticipants)} peserta</span><strong className="text-ink">{String(tier.unitAmount)} {String(pkg.currency ?? '')}</strong></li>)}</ul>
                    {asRecords(pkg.inclusions).length ? <div className="mt-5"><h3 className="text-sm font-semibold text-ink">Termasuk</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-secondary">{asRecords(pkg.inclusions).map((item, index) => <li key={index}>{String(item.title ?? '')}{item.description ? ' — ' + String(item.description) : ''}</li>)}</ul></div> : null}
                    {asRecords(pkg.exclusions).length ? <div className="mt-4"><h3 className="text-sm font-semibold text-ink">Tidak termasuk</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-secondary">{asRecords(pkg.exclusions).map((item, index) => <li key={index}>{String(item.title ?? '')}{item.description ? ' — ' + String(item.description) : ''}</li>)}</ul></div> : null}
                    {asRecords(pkg.meetingPoints).length ? <div className="mt-4"><h3 className="text-sm font-semibold text-ink">Meeting point</h3><ul className="mt-2 space-y-2 text-sm text-ink-secondary">{asRecords(pkg.meetingPoints).map(point => <li key={String(point.id)}>{String(point.name)} · {String(point.address)} · Tambahan {String(point.additionalFeePerParticipant)} {String(point.currency ?? '')}/peserta</li>)}</ul></div> : null}
                    {asRecords(pkg.addOns).length ? <div className="mt-4"><h3 className="text-sm font-semibold text-ink">Add-on opsional</h3><ul className="mt-2 space-y-2 text-sm text-ink-secondary">{asRecords(pkg.addOns).map(item => <li key={String(item.productAddOnId)}>{String(item.name)} · {String(item.pricingUnit)} · {String(item.unitAmount)} {String(item.currency ?? '')}</li>)}</ul></div> : null}
                    {asRecords(pkg.itineraries).map(itinerary => (
                      <div key={String(itinerary.id)} className="mt-6">
                        <h3 className="font-editorial text-xl text-ink">{String(itinerary.title)} · {String(itinerary.durationDays)} hari</h3>
                        {asRecords(itinerary.days).map(day => <article key={String(day.dayNumber)} className="mt-4 border-l border-slate-300 pl-4"><h4 className="text-sm font-semibold text-ink">Hari {String(day.dayNumber)} · {String(day.title)}</h4>{day.description ? <p className="mt-1 text-sm text-ink-secondary">{String(day.description)}</p> : null}<ol className="mt-2 space-y-2">{asRecords(day.items).map((item,index) => <li key={index} className="text-sm"><span className="font-medium text-forest">{item.timeLabel ? String(item.timeLabel) + ' · ' : ''}</span><strong className="text-ink">{String(item.title)}</strong>{item.description ? <p className="mt-1 text-ink-secondary">{String(item.description)}</p> : null}</li>)}</ol></article>)}
                      </div>
                    ))}
                  </section>
                ))}

                {previewFacilities.length ? <section className="border-t border-slate-200 pt-5"><h2 className="font-editorial text-2xl text-ink">Fasilitas</h2><ul className="mt-3 grid gap-2 sm:grid-cols-2">{previewFacilities.map((item,index) => <li key={index} className="text-sm text-ink-secondary">{String(item.name)}{item.description ? ' — ' + String(item.description) : ''}</li>)}</ul></section> : null}
                {previewRequirements.length ? <section className="border-t border-slate-200 pt-5"><h2 className="font-editorial text-2xl text-ink">Persyaratan & perlengkapan</h2><ul className="mt-3 space-y-2">{previewRequirements.map((item,index) => <li key={index} className="text-sm text-ink-secondary">{String(item.title)}{item.description ? ' — ' + String(item.description) : ''}</li>)}</ul></section> : null}
                {previewSafetyNotices.length ? <section className="border-t border-slate-200 pt-5"><h2 className="font-editorial text-2xl text-ink">Informasi keselamatan</h2><ul className="mt-3 space-y-3">{previewSafetyNotices.map((item,index) => <li key={index} className="border-l-2 border-amber-600 pl-3"><h3 className="text-sm font-semibold text-ink">{String(item.title)} · {String(item.severity)}</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-ink-secondary">{String(item.content)}</p></li>)}</ul></section> : null}

                <section className="border-t border-slate-200 pt-5">
                  <h2 className="font-editorial text-2xl text-ink">Data peserta</h2>
                  <p className="mt-2 text-sm text-ink-secondary">Alamat: {previewParticipantRequirements.registeredAddressRequired === true ? 'Wajib diisi' : 'Opsional'}.</p>
                </section>
                <section className="border-t border-slate-200 pt-5">
                  <h2 className="font-editorial text-2xl text-ink">Media produk</h2>
                  {previewMedia.length ? <ul className="mt-3 space-y-2">{previewMedia.map(item => <li key={item.mediaAssetId + ':' + item.usageRole} className="border-b border-slate-200 pb-2 text-sm"><span className="font-medium text-ink">{item.usageRole}</span><span className="text-ink-secondary"> · {item.altText || item.caption || item.mediaAssetId} · {item.scanStatus} / {item.visibility}</span></li>)}</ul> : <p className="mt-2 text-sm text-ink-secondary">Belum ada media yang terhubung.</p>}
                  <p className="mt-3 text-xs leading-5 text-ink-muted">Pratinjau ini menampilkan metadata asosiasi media. Tampilan gambar draft belum tersedia pada workspace ini; asset privat tetap tidak dibuka melalui URL publik.</p>
                </section>
              </article>

              {reviewMode ? <div className="mx-auto mt-8 max-w-4xl border-t border-slate-300 pt-5">
                <p className="text-sm leading-6 text-ink-secondary">Periksa isi revisi ini sampai selesai. Konfirmasi hanya akan mencatat Review untuk revision yang sedang ditampilkan; tidak menerbitkan Trip.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={saving || isDraftDirty || preview.revisionId !== detail?.currentDraftRevision?.id} onClick={confirmReview} className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-40">Saya telah memeriksa revisi ini</button>
                  <button type="button" disabled={saving} onClick={() => { setReviewMode(false); setPreview(null); }} className="min-h-10 border border-slate-300 px-4 text-sm text-ink">Kembali ke editor</button>
                </div>
              </div> : null}
            </section>
          ) : null}
        </section>
      </div>
    </div>
  );
}
