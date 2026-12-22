'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';
import { Button } from '@/components/ui/button';

type Envelope<T> = { data: T };
type PageSummary = { id: string; slug: string; templateKey: string; status: string; currentDraftRevisionId: string | null; publishedRevisionId: string | null };
type Hero = { title: string; subtitle?: string; body?: string };
type Story = { heading: string; body: string };
type Snapshot = { schemaVersion: 1; templateVersion: 1; content: Record<string, unknown>; mediaSlots: Record<string, string>; seo?: Record<string, unknown> };
type CmsPage = { pageId: string; slug: string; templateKey: 'HOME' | 'ABOUT' | 'CONTACT'; status: string; currentDraftRevisionId: string | null; publishedRevisionId: string | null; draft: Snapshot | null; published: Snapshot | null };

const field = 'min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20';
const label = 'grid gap-2 text-sm font-medium text-slate-800';

function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Akun tidak memiliki izin untuk tindakan ini atau verifikasi MFA perlu diperbarui.';
    if (error.status === 409) return 'Revisi berubah di sesi lain. Muat ulang halaman sebelum melanjutkan.';
    return 'Permintaan CMS gagal: ' + error.code;
  }
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Silakan coba lagi.';
}

export function CmsLandingPageEditor() {
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [slug, setSlug] = useState('home');
  const [page, setPage] = useState<CmsPage | null>(null);
  const [hero, setHero] = useState<Hero>({ title: '', subtitle: '', body: '' });
  const [story, setStory] = useState<Story>({ heading: '', body: '' });
  const [title, setTitle] = useState('');
  const [intro, setIntro] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [previewedRevisionId, setPreviewedRevisionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const loadPages = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiRequest<Envelope<PageSummary[]>>('/admin/cms/pages');
      const landingPages = response.data.filter(item => ['HOME', 'ABOUT', 'CONTACT'].includes(item.templateKey));
      setPages(landingPages);
      if (!landingPages.some(item => item.slug === slug)) setSlug(landingPages[0]?.slug ?? '');
      setMessage('');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  const loadPage = useCallback(async (selectedSlug: string) => {
    const summary = pages.find(item => item.slug === selectedSlug);
    if (!summary) { setPage(null); return; }
    try {
      const response = await apiRequest<Envelope<CmsPage>>('/admin/cms/pages/' + summary.id);
      const current = response.data;
      const snapshot = current.draft ?? current.published;
      setPage(current);
      setPreviewedRevisionId(null);
      const content = snapshot?.content ?? {};
      if (current.templateKey === 'HOME' || current.templateKey === 'ABOUT') {
        setHero((content.hero as Hero) ?? { title: '', subtitle: '', body: '' });
        setStory((content.story as Story) ?? { heading: '', body: '' });
      } else {
        setTitle(String(content.title ?? ''));
        setIntro(String(content.intro ?? ''));
      }
    } catch (error) {
      setMessage(errorText(error));
    }
  }, [pages]);

  useEffect(() => { void loadPages(); }, [loadPages]);
  useEffect(() => { if (pages.length && slug) void loadPage(slug); }, [pages, slug, loadPage]);

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!page) return;
    const source = page.draft ?? page.published;
    const expectedRevisionId = page.currentDraftRevisionId ?? page.publishedRevisionId;
    if (!source || !expectedRevisionId) return;
    const content = page.templateKey === 'CONTACT'
      ? { title: title.trim(), intro: intro.trim() }
      : page.templateKey === 'HOME'
        ? { ...source.content, hero: { title: hero.title.trim(), subtitle: hero.subtitle?.trim() ?? '', body: hero.body?.trim() ?? '' }, ...(source.content.story ? { story: source.content.story } : {}) }
        : { ...source.content, hero: { title: hero.title.trim(), subtitle: hero.subtitle?.trim() ?? '', body: hero.body?.trim() ?? '' }, story: { heading: story.heading.trim(), body: story.body.trim() } };
    setSaving(true); setMessage('');
    try {
      const response = await apiRequest<Envelope<{ revisionId: string; revisionNumber: number }>>('/admin/cms/pages/' + page.pageId + '/draft', {
        method: 'PUT',
        body: JSON.stringify({ expectedRevisionId, contentSnapshot: { schemaVersion: source.schemaVersion, templateVersion: source.templateVersion, mediaSlots: source.mediaSlots, ...(source.seo ? { seo: source.seo } : {}), content } }),
      });
      setMessage('Draft revisi ' + response.data.revisionNumber + ' tersimpan. Website publik belum berubah.');
      await loadPages();
      await loadPage(slug);
    } catch (error) { setMessage(errorText(error)); }
    finally { setSaving(false); }
  }

  async function previewDraft() {
    if (!page?.draft || !page.currentDraftRevisionId) return;
    setSaving(true); setMessage('');
    try {
      await apiRequest<Envelope<unknown>>('/admin/cms/pages/' + page.pageId + '/preview', {
        method: 'POST', body: JSON.stringify({ revisionId: page.currentDraftRevisionId }),
      });
      setPreviewedRevisionId(page.currentDraftRevisionId);
      setMessage('Preview berhasil divalidasi. Periksa konten sebelum publikasi.');
    } catch (error) { setMessage(errorText(error)); }
    finally { setSaving(false); }
  }

  async function publishDraft() {
    if (!page?.draft || !page.currentDraftRevisionId || previewedRevisionId !== page.currentDraftRevisionId) return;
    if (!mfaCode.trim()) { setMessage('Masukkan kode authenticator untuk publikasi.'); return; }
    setSaving(true); setMessage('');
    try {
      await verifyStepUp(mfaCode.trim());
      setMfaCode('');
      await apiRequest<Envelope<unknown>>('/admin/cms/pages/' + page.pageId + '/publish', {
        method: 'POST', body: JSON.stringify({ expectedRevisionId: page.currentDraftRevisionId }),
      });
      setMessage('Halaman berhasil dipublikasikan.');
      await loadPages();
      await loadPage(slug);
    } catch (error) { setMessage(errorText(error)); }
    finally { setSaving(false); }
  }

  if (loading) return <p className="text-sm text-slate-600">Memuat halaman CMS…</p>;

  return (
    <section className="max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">Konten publik</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Beranda, Tentang & Kontak</h1>
        <p className="mt-2 text-sm leading-6 text-ink-secondary">Kelola konten halaman melalui revisi CMS. Simpan sebagai draft, jalankan preview, lalu publikasikan secara eksplisit.</p>
      </header>
      {message ? <p role="status" aria-live="polite" className="border-l-2 border-accent bg-amber-50 px-4 py-3 text-sm text-amber-950">{message}</p> : null}
      {pages.length === 0 ? <p className="border border-slate-200 bg-white p-5 text-sm text-slate-600">Halaman HOME, ABOUT, dan CONTACT belum tersedia. Jalankan provisioning CMS terlebih dahulu.</p> : <>
        <label className={label}>Pilih halaman
          <select className={field} value={slug} onChange={event => setSlug(event.target.value)}>
            {pages.map(item => <option key={item.id} value={item.slug}>{item.templateKey} · /{item.slug}</option>)}
          </select>
        </label>
        {page ? <>
          <p className="text-xs text-slate-500">Status: {page.status} · {page.draft ? 'Draft tersedia' : page.published ? 'Menggunakan revisi publikasi' : 'Belum ada revisi'}</p>
          <form onSubmit={saveDraft} className="space-y-5 border-y border-slate-300 py-6">
            {page.templateKey === 'CONTACT' ? <>
              <label className={label}>Judul halaman<input className={field} required maxLength={180} value={title} onChange={event => { setTitle(event.target.value); setPreviewedRevisionId(null); }} /></label>
              <label className={label}>Pengantar<textarea className={field} rows={5} maxLength={5000} value={intro} onChange={event => { setIntro(event.target.value); setPreviewedRevisionId(null); }} /></label>
            </> : <>
              <fieldset className="grid gap-4 border border-slate-200 bg-white p-4">
                <legend className="px-1 text-sm font-semibold text-slate-900">Hero halaman</legend>
                <label className={label}>Judul utama<input className={field} required maxLength={180} value={hero.title} onChange={event => { setHero(v => ({ ...v, title: event.target.value })); setPreviewedRevisionId(null); }} /></label>
                <label className={label}>Subjudul<input className={field} maxLength={300} value={hero.subtitle ?? ''} onChange={event => { setHero(v => ({ ...v, subtitle: event.target.value })); setPreviewedRevisionId(null); }} /></label>
                <label className={label}>Deskripsi<textarea className={field} rows={5} maxLength={5000} value={hero.body ?? ''} onChange={event => { setHero(v => ({ ...v, body: event.target.value })); setPreviewedRevisionId(null); }} /></label>
              </fieldset>
              {page.templateKey === 'ABOUT' ? <fieldset className="grid gap-4 border border-slate-200 bg-white p-4">
                <legend className="px-1 text-sm font-semibold text-slate-900">Cerita tentang kami</legend>
                <label className={label}>Judul bagian<input className={field} required maxLength={180} value={story.heading} onChange={event => { setStory(v => ({ ...v, heading: event.target.value })); setPreviewedRevisionId(null); }} /></label>
                <label className={label}>Isi cerita<textarea className={field} required rows={7} maxLength={10000} value={story.body} onChange={event => { setStory(v => ({ ...v, body: event.target.value })); setPreviewedRevisionId(null); }} /></label>
              </fieldset> : null}
            </>}
            <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
              <Button type="submit" disabled={saving || (!page.currentDraftRevisionId && !page.publishedRevisionId)}>{saving ? 'Menyimpan…' : 'Simpan draft'}</Button>
              <Button type="button" variant="secondary" disabled={saving || !page.draft} onClick={() => void previewDraft()}>Preview draft</Button>
              <Button type="button" disabled={saving || !page.draft || previewedRevisionId !== page.currentDraftRevisionId} onClick={() => void publishDraft()}>Publikasikan</Button>
            </div>
            {page.draft ? <label className={label}>Kode authenticator untuk publikasi<input className={field} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={mfaCode} onChange={event => setMfaCode(event.target.value)} placeholder="Kode authenticator" /></label> : null}
            <p className="text-xs leading-5 text-slate-500">Draft tidak tampil di website. Publikasi hanya aktif setelah preview revisi terbaru berhasil dan memerlukan MFA.</p>
          </form>
        </> : null}
      </>}
    </section>
  );
}
