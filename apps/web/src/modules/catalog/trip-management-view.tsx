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
type FormState = { slug: string; participationType: 'OPEN_TRIP' | 'PRIVATE_TRIP'; title: string; shortDescription: string; description: string; seoTitle: string; seoDescription: string };
const emptyForm: FormState = { slug: '', participationType: 'OPEN_TRIP', title: '', shortDescription: '', description: '', seoTitle: '', seoDescription: '' };
const readContent = (revision: Revision | null) => {
  const snapshot = revision?.contentSnapshot ?? {};
  const content = (snapshot.content ?? {}) as Record<string, unknown>;
  const seo = (snapshot.seo ?? {}) as Record<string, unknown>;
  return {
    title: String(content.title ?? ''), shortDescription: String(content.shortDescription ?? ''),
    description: String(content.description ?? ''), seoTitle: String(seo.title ?? ''),
    seoDescription: String(seo.description ?? ''),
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
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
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

  async function refreshData() {
    setPreview(null);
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

  async function previewDraft() {
    if (!detail) return;
    const revisionId = detail.currentDraftRevision?.id ?? detail.publishedRevision?.id;
    if (!revisionId) return;
    setSaving(true);
    setError(null);
    try {
      const result = await apiRequest<{ data: Record<string, unknown> }>('/admin/catalog/travel-products/' + detail.id + '/preview', {
        method: 'POST', body: JSON.stringify({ revisionId }),
      });
      setPreview(result.data);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'TRIP_PREVIEW_FAILED');
    } finally { setSaving(false); }
  }

  async function reviewDraft() {
    if (!detail?.currentDraftRevision) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/admin/catalog/travel-products/' + detail.id + '/review', {
        method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ revisionId: detail.currentDraftRevision.id }),
      });
      setNotice('Revision berhasil direview.');
      await refreshData();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'TRIP_REVIEW_FAILED');
    } finally { setSaving(false); }
  }

  async function publishDraft() {
    if (!detail?.currentDraftRevision || !reviewed) return;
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
    setNotice(null);
  }

  const canSave = creating ? canCreate : canUpdate;
  const previewSnapshot = preview?.contentSnapshot && typeof preview.contentSnapshot === 'object' ? preview.contentSnapshot as Record<string, unknown> : null;
  const previewContent = previewSnapshot?.content && typeof previewSnapshot.content === 'object' ? previewSnapshot.content as Record<string, unknown> : null;
  const previewMedia = Array.isArray(preview?.mediaAssociations) ? preview.mediaAssociations as Array<Record<string, unknown>> : [];

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-300 pb-5">
        <p className="text-sm font-medium text-forest">CMS · Catalog</p>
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
                  <label className="text-xs font-medium text-ink-secondary">Slug<input value={form.slug} onChange={event => setForm(current => ({ ...current, slug: event.target.value }))} required maxLength={180} pattern="[A-Za-z0-9]+(-[A-Za-z0-9]+)*" className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
                  <label className="text-xs font-medium text-ink-secondary">Tipe partisipasi<select value={form.participationType} onChange={event => setForm(current => ({ ...current, participationType: event.target.value as FormState['participationType'] }))} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink"><option value="OPEN_TRIP">Open Trip</option><option value="PRIVATE_TRIP">Private Trip</option></select></label>
                </div>
              ) : null}
              <label className="block text-xs font-medium text-ink-secondary">Judul Trip<input value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} required maxLength={180} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
              <label className="block text-xs font-medium text-ink-secondary">Deskripsi singkat<input value={form.shortDescription} onChange={event => setForm(current => ({ ...current, shortDescription: event.target.value }))} maxLength={300} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
              <label className="block text-xs font-medium text-ink-secondary">Deskripsi lengkap<textarea value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} required rows={6} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink" /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-ink-secondary">SEO title<input value={form.seoTitle} onChange={event => setForm(current => ({ ...current, seoTitle: event.target.value }))} maxLength={180} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
                <label className="text-xs font-medium text-ink-secondary">SEO description<input value={form.seoDescription} onChange={event => setForm(current => ({ ...current, seoDescription: event.target.value }))} maxLength={300} className="mt-1.5 min-h-10 w-full border border-slate-300 bg-white px-3 text-sm text-ink" /></label>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                {canSave ? <button type="submit" disabled={saving} className="min-h-10 bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Menyimpan…' : 'Simpan Draft'}</button> : null}
                {!creating && detail ? <button type="button" disabled={saving} onClick={previewDraft} className="min-h-10 border border-slate-300 px-4 text-sm text-ink">Preview</button> : null}
                {!creating && detail?.currentDraftRevision && canReview ? <button type="button" disabled={saving} onClick={reviewDraft} className="min-h-10 border border-slate-300 px-4 text-sm text-ink">Review</button> : null}
                {!creating && detail?.currentDraftRevision && canPublish ? <button type="button" disabled={saving || !reviewed} onClick={publishDraft} className="min-h-10 bg-forest px-4 text-sm font-semibold text-white disabled:opacity-40">Publish</button> : null}
              </div>
            </form>
          ) : <p className="py-8 text-sm text-ink-secondary">Pilih Trip atau buat Trip baru.</p>}

          {preview ? (
            <section className="mt-6 border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-3"><h3 className="font-semibold text-ink">Preview revision</h3><button type="button" onClick={() => setPreview(null)} className="text-xs text-forest underline">Tutup</button></div>
              <article className="mt-4 max-w-3xl border border-slate-200 bg-white p-5 sm:p-7">
                <p className="text-xs font-semibold uppercase tracking-wide text-forest">Preview revision {String(preview.revisionNumber ?? '')}</p>
                <h4 className="mt-3 font-editorial text-2xl text-ink">{String(previewContent?.title ?? form.title)}</h4>
                <p className="mt-2 text-sm leading-6 text-ink-secondary">{String(previewContent?.shortDescription ?? form.shortDescription)}</p>
                <div className="mt-5 whitespace-pre-wrap text-sm leading-7 text-ink">{String(previewContent?.description ?? form.description)}</div>
                {Array.isArray(previewContent?.highlights) && previewContent.highlights.length > 0 ? <ul className="mt-5 list-disc space-y-1 pl-5 text-sm text-ink">{previewContent.highlights.map((item, index) => <li key={index}>{String(item)}</li>)}</ul> : null}
                <div className="mt-6 border-t border-slate-200 pt-4"><p className="text-xs font-semibold text-ink-secondary">Media terhubung: {previewMedia.length}</p><p className="mt-1 text-xs text-ink-muted">Asset akan tampil sesuai association dan delivery state saat revision dipublikasikan.</p></div>
              </article>
            </section>
          ) : null}
        </section>
      </div>
    </div>
  );
}
