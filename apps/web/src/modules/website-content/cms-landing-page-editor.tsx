'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';
import { verifyStepUp } from '@/modules/identity/auth';
import { Button } from '@/components/ui/button';

type Envelope<T> = { data: T };
type PageSummary = { id: string; slug: string; templateKey: string; status: string; currentDraftRevisionId: string | null; publishedRevisionId: string | null };
type Hero = { title: string; subtitle?: string; body?: string };
type Story = { heading: string; body: string };
type MediaAssociation = { mediaAssetId: string; usageRole: 'HERO' | 'SECTION_IMAGE' | 'GALLERY_IMAGE' | 'OG_IMAGE'; sortOrder: number; altText?: string | null; caption?: string | null };
type Snapshot = { schemaVersion: 1; templateVersion: 1; content: Record<string, unknown>; mediaSlots: Record<string, string>; seo?: Record<string, unknown>; mediaAssociations: MediaAssociation[] };
type CmsPage = { pageId: string; slug: string; templateKey: 'HOME' | 'ABOUT' | 'CONTACT'; status: string; currentDraftRevisionId: string | null; publishedRevisionId: string | null; draft: Snapshot | null; published: Snapshot | null };
type MediaItem = { mediaAssetId: string; originalFilename: string; mimeType: string; sizeBytes: number; visibility: 'PRIVATE' | 'PUBLIC'; scanStatus: string; publicDeliveryBlocked: boolean; deleted: boolean; updatedAt: string };
type MediaPage = { page: number; pageSize: number; total: number; items: MediaItem[] };
type GalleryAlbumSource = { id: string; slug: string; title: string; items?: { mediaAssetId: string; sortOrder: number; caption: string | null }[] };

const field = 'min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20';
const label = 'grid gap-2 text-sm font-medium text-slate-800';
const slotRoles = { heroImage: 'HERO', sectionImage: 'SECTION_IMAGE', ogImage: 'OG_IMAGE' } as const;

function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Akun tidak memiliki izin untuk tindakan ini atau verifikasi MFA perlu diperbarui.';
    if (error.status === 409) return 'Revisi atau status media berubah di sesi lain. Muat ulang sebelum melanjutkan.';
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
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaSlots, setMediaSlots] = useState<Record<string, string>>({});
  const [mediaAssociations, setMediaAssociations] = useState<MediaAssociation[]>([]);
  const [galleryAlbums, setGalleryAlbums] = useState<GalleryAlbumSource[]>([]);
  const [selectedGalleryAlbumId, setSelectedGalleryAlbumId] = useState('');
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

  const loadMedia = useCallback(async () => {
    try {
      const response = await apiRequest<Envelope<MediaPage>>('/admin/cms/media?page=1&pageSize=100&scanStatus=CLEAN');
      setMediaItems(response.data.items.filter(item => !item.deleted));
    } catch (error) {
      setMessage(errorText(error));
    }
  }, []);

  const loadGalleryAlbums = useCallback(async () => {
    try {
      const response = await apiRequest<Envelope<GalleryAlbumSource[]>>('/admin/cms/galleries?page=1&pageSize=100');
      setGalleryAlbums(response.data);
      setSelectedGalleryAlbumId(current => current && response.data.some(album => album.id === current)
        ? current : response.data[0]?.id ?? '');
    } catch {
      // Gallery source browsing is optional for accounts without cms.gallery.read.
      setGalleryAlbums([]);
    }
  }, []);

  const loadPage = useCallback(async (selectedSlug: string) => {
    const summary = pages.find(item => item.slug === selectedSlug);
    if (!summary) { setPage(null); return; }
    try {
      const response = await apiRequest<Envelope<CmsPage>>('/admin/cms/pages/' + summary.id);
      const current = response.data;
      const revision = current.draft ?? current.published;
      setPage(current);
      setPreviewedRevisionId(null);
      setMediaSlots(revision?.mediaSlots ?? {});
      setMediaAssociations(revision?.mediaAssociations ?? []);
      const content = revision?.content ?? {};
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
  useEffect(() => { void loadMedia(); }, [loadMedia]);
  useEffect(() => { void loadGalleryAlbums(); }, [loadGalleryAlbums]);
  useEffect(() => { if (pages.length && slug) void loadPage(slug); }, [pages, slug, loadPage]);

  const galleryAssociations = mediaAssociations
    .filter(item => item.usageRole === 'GALLERY_IMAGE')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  function importGalleryAlbum(albumId: string) {
    const album = galleryAlbums.find(item => item.id === albumId);
    if (!album) return;
    const imported = (album.items ?? []).map(item => ({
      mediaAssetId: item.mediaAssetId,
      usageRole: 'GALLERY_IMAGE' as const,
      sortOrder: item.sortOrder,
      altText: null,
      caption: item.caption,
    }));
    setMediaAssociations(current => [
      ...current.filter(item => item.usageRole !== 'GALLERY_IMAGE'),
      ...imported,
    ]);
    setMediaSlots(current => {
      const next = { ...current };
      if (imported.length) next.gallery = 'GALLERY_IMAGE';
      else delete next.gallery;
      return next;
    });
    setPreviewedRevisionId(null);
    setMessage(imported.length
      ? imported.length + ' foto dari album sumber disalin ke draft HOME. Lengkapi alt text, lalu simpan dan validasi draft.'
      : 'Album sumber kosong; asosiasi galeri pada draft HOME dikosongkan.');
  }

  function toggleGalleryAsset(assetId: string, checked: boolean) {
    const nextGallery = checked
      ? [...galleryAssociations, { mediaAssetId: assetId, usageRole: 'GALLERY_IMAGE' as const, sortOrder: galleryAssociations.length * 10, altText: null, caption: null }]
      : galleryAssociations.filter(item => item.mediaAssetId !== assetId);
    const normalizedGallery = nextGallery.map((item, index) => ({ ...item, sortOrder: index * 10 }));
    setMediaAssociations(current => [
      ...current.filter(item => item.usageRole !== 'GALLERY_IMAGE'),
      ...normalizedGallery,
    ]);
    setMediaSlots(current => {
      const next = { ...current };
      if (normalizedGallery.length) next.gallery = 'GALLERY_IMAGE';
      else delete next.gallery;
      return next;
    });
    setPreviewedRevisionId(null);
  }

  function updateGalleryAsset(mediaAssetId: string, patch: Partial<Pick<MediaAssociation, 'sortOrder' | 'altText' | 'caption'>>) {
    setMediaAssociations(current => current.map(item =>
      item.usageRole === 'GALLERY_IMAGE' && item.mediaAssetId === mediaAssetId
        ? { ...item, ...patch }
        : item,
    ));
    setPreviewedRevisionId(null);
  }

  function selectMedia(slot: keyof typeof slotRoles, assetId: string) {
    const role = slotRoles[slot];
    setMediaSlots(current => {
      const next = { ...current };
      if (assetId) next[slot] = role;
      else delete next[slot];
      return next;
    });
    setMediaAssociations(current => {
      const next = current.filter(item => item.usageRole !== role);
      if (assetId) next.push({ mediaAssetId: assetId, usageRole: role, sortOrder: 0, altText: null, caption: null });
      return next;
    });
    setPreviewedRevisionId(null);
  }

  function mediaSlotField(slot: keyof typeof slotRoles, heading: string) {
    const role = slotRoles[slot];
    const selectedId = mediaAssociations.find(item => item.usageRole === role)?.mediaAssetId ?? '';
    return <label className={label}>{heading}
      <select className={field} value={selectedId} onChange={event => selectMedia(slot, event.target.value)}>
        <option value="">Tidak menggunakan gambar</option>
        {mediaItems.map(item => {
          const usedElsewhere = mediaAssociations.some(association => association.mediaAssetId === item.mediaAssetId && association.usageRole !== role);
          return <option key={item.mediaAssetId} value={item.mediaAssetId} disabled={usedElsewhere}>
            {item.originalFilename} · {item.visibility === 'PUBLIC' && !item.publicDeliveryBlocked ? 'Publik' : 'Privat'}{usedElsewhere ? ' · sudah dipakai slot lain' : ''}
          </option>;
        })}
      </select>
    </label>;
  }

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
        body: JSON.stringify({
          expectedRevisionId,
          contentSnapshot: { schemaVersion: source.schemaVersion, templateVersion: source.templateVersion, mediaSlots, ...(source.seo ? { seo: source.seo } : {}), content },
          mediaAssociations,
        }),
      });
      setMessage('Draft revisi ' + response.data.revisionNumber + ' tersimpan. Asosiasi media ikut tersimpan; website publik belum berubah.');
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
      setMessage('Revisi berhasil divalidasi backend. Endpoint ini belum menghasilkan preview visual; tinjau konten dan status media sebelum publikasi.');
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
        <p className="mt-2 text-sm leading-6 text-ink-secondary">Kelola konten halaman melalui revisi CMS. Simpan sebagai draft, jalankan validasi, lalu publikasikan secara eksplisit.</p>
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
                {mediaSlotField('heroImage', 'Gambar hero')}
              </fieldset>
              {page.templateKey === 'ABOUT' ? <fieldset className="grid gap-4 border border-slate-200 bg-white p-4">
                <legend className="px-1 text-sm font-semibold text-slate-900">Cerita tentang kami</legend>
                <label className={label}>Judul bagian<input className={field} required maxLength={180} value={story.heading} onChange={event => { setStory(v => ({ ...v, heading: event.target.value })); setPreviewedRevisionId(null); }} /></label>
                <label className={label}>Isi cerita<textarea className={field} required rows={7} maxLength={10000} value={story.body} onChange={event => { setStory(v => ({ ...v, body: event.target.value })); setPreviewedRevisionId(null); }} /></label>
                {mediaSlotField('sectionImage', 'Gambar bagian cerita')}
              </fieldset> : null}
            </>}
            {page.templateKey === 'CONTACT' ? <fieldset className="grid gap-4 border border-slate-200 bg-white p-4"><legend className="px-1 text-sm font-semibold text-slate-900">Media halaman</legend>{mediaSlotField('sectionImage', 'Gambar halaman kontak')}</fieldset> : null}
            {page.templateKey === 'HOME' ? <fieldset className="grid gap-4 border border-slate-200 bg-white p-4">
              <legend className="px-1 text-sm font-semibold text-slate-900">Galeri publik</legend>
              <p className="text-xs leading-5 text-slate-500">Pilih beberapa aset CLEAN atau salin item dari album sumber. Urutan, alt text, dan caption tersimpan pada revisi halaman HOME. Aset privat tetap tidak tampil publik; publikasi mengikuti pemeriksaan backend dan persetujuan public delivery.</p>
              {galleryAlbums.length ? <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <label className={label + ' flex-1'}>Album sumber
                  <select className={field} value={selectedGalleryAlbumId} onChange={event => setSelectedGalleryAlbumId(event.target.value)}>
                    {galleryAlbums.map(album => <option key={album.id} value={album.id}>{album.title} · {album.items?.length ?? 0} foto</option>)}
                  </select>
                </label>
                <Button type="button" variant="secondary" disabled={!selectedGalleryAlbumId} onClick={() => importGalleryAlbum(selectedGalleryAlbumId)}>Salin foto album ke draft</Button>
              </div> : null}
              <div className="grid gap-3 sm:grid-cols-2">
                {mediaItems.map(item => {
                  const selected = galleryAssociations.some(association => association.mediaAssetId === item.mediaAssetId);
                  return <label key={item.mediaAssetId} className="flex items-start gap-3 border border-slate-200 p-3 text-sm">
                    <input type="checkbox" checked={selected} onChange={event => toggleGalleryAsset(item.mediaAssetId, event.target.checked)} className="mt-1 size-4 accent-forest" />
                    <span className="min-w-0">
                      <span className="block break-words font-medium text-slate-900">{item.originalFilename}</span>
                      <span className="block text-xs text-slate-500">{item.visibility === 'PUBLIC' && !item.publicDeliveryBlocked ? 'Publik' : 'Privat'} · CLEAN</span>
                    </span>
                  </label>;
                })}
              </div>
              {galleryAssociations.length ? <div className="grid gap-4 border-t border-slate-200 pt-4">
                <p className="text-sm font-semibold text-slate-900">Urutan dan metadata foto</p>
                {galleryAssociations.map(association => {
                  const media = mediaItems.find(item => item.mediaAssetId === association.mediaAssetId);
                  return <div key={association.mediaAssetId} className="grid gap-3 border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_120px]">
                    <div className="min-w-0">
                      <p className="break-all text-xs font-medium text-slate-800">{media?.originalFilename ?? association.mediaAssetId}</p>
                      <label className={label + ' mt-3'}>Alt text
                        <input className={field} maxLength={500} value={association.altText ?? ''} onChange={event => updateGalleryAsset(association.mediaAssetId, { altText: event.target.value || null })} />
                      </label>
                      <label className={label + ' mt-3'}>Caption
                        <input className={field} maxLength={500} value={association.caption ?? ''} onChange={event => updateGalleryAsset(association.mediaAssetId, { caption: event.target.value || null })} />
                      </label>
                    </div>
                    <div className="grid content-start gap-3">
                      <label className={label}>Urutan
                        <input className={field} type="number" min={0} step={1} value={association.sortOrder} onChange={event => updateGalleryAsset(association.mediaAssetId, { sortOrder: Math.max(0, Math.trunc(Number(event.target.value) || 0)) })} />
                      </label>
                      <Button type="button" variant="secondary" onClick={() => toggleGalleryAsset(association.mediaAssetId, false)}>Hapus dari galeri</Button>
                    </div>
                  </div>;
                })}
              </div> : <p className="text-xs text-slate-500">Belum ada foto galeri yang dipilih.</p>}
            </fieldset> : null}
            <fieldset className="grid gap-4 border border-slate-200 bg-white p-4">
              <legend className="px-1 text-sm font-semibold text-slate-900">Media sosial dan SEO</legend>
              {mediaSlotField('ogImage', 'Gambar Open Graph')}
              <p className="text-xs leading-5 text-slate-500">Daftar menampilkan maksimal 100 aset CLEAN terbaru. Aset privat dapat disimpan pada draft, tetapi publikasi memerlukan persetujuan public delivery dan safe variants.</p>
            </fieldset>
            <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
              <Button type="submit" disabled={saving || (!page.currentDraftRevisionId && !page.publishedRevisionId)}>{saving ? 'Menyimpan…' : 'Simpan draft'}</Button>
              <Button type="button" variant="secondary" disabled={saving || !page.draft} onClick={() => void previewDraft()}>Validasi draft</Button>
              <Button type="button" disabled={saving || !page.draft || previewedRevisionId !== page.currentDraftRevisionId} onClick={() => void publishDraft()}>Publikasikan</Button>
            </div>
            {page.draft ? <label className={label}>Kode authenticator untuk publikasi<input className={field} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={mfaCode} onChange={event => setMfaCode(event.target.value)} placeholder="Kode authenticator" /></label> : null}
            <p className="text-xs leading-5 text-slate-500">Draft tidak tampil di website. Validasi backend bukan preview visual. Publikasi hanya aktif setelah validasi revisi terbaru berhasil dan memerlukan MFA.</p>
          </form>
        </> : null}
      </>}
    </section>
  );
}
