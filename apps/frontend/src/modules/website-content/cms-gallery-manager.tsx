'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';

type Envelope<T> = { data: T };
type GalleryItem = { mediaAssetId: string; sortOrder: number; caption: string | null };
type GalleryAlbum = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  items?: GalleryItem[];
};
type MediaItem = {
  mediaAssetId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  visibility: 'PRIVATE' | 'PUBLIC';
  scanStatus: string;
  publicDeliveryBlocked: boolean;
  deleted: boolean;
};
type MediaPage = { page: number; pageSize: number; total: number; items: MediaItem[] };

const field =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20';
const button =
  'inline-flex min-h-10 items-center justify-center bg-forest px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50';

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403)
      return 'Akun tidak memiliki izin untuk mengelola Gallery atau Media Library.';
    if (error.status === 409)
      return 'Data berubah atau urutan media bertabrakan. Muat ulang sebelum mencoba lagi.';
    return 'Permintaan Gallery gagal: ' + error.code;
  }
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Silakan coba lagi.';
}

function slugFromTitle(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 180);
}

export function CmsGalleryManager() {
  const [albums, setAlbums] = useState<GalleryAlbum[]>([]);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState('');
  const [draftItems, setDraftItems] = useState<GalleryItem[]>([]);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [galleryResponse, mediaResponse] = await Promise.all([
        apiRequest<Envelope<GalleryAlbum[]>>('/admin/cms/galleries?page=1&pageSize=100'),
        apiRequest<Envelope<MediaPage>>('/admin/cms/media?page=1&pageSize=100&scanStatus=CLEAN'),
      ]);
      const nextAlbums = galleryResponse.data;
      setAlbums(nextAlbums);
      setMediaItems(
        mediaResponse.data.items.filter((item) => !item.deleted && item.scanStatus === 'CLEAN'),
      );
      setSelectedAlbumId((current) =>
        current && nextAlbums.some((album) => album.id === current)
          ? current
          : (nextAlbums[0]?.id ?? ''),
      );
      setMessage('');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedAlbum = albums.find((album) => album.id === selectedAlbumId) ?? null;

  useEffect(() => {
    const album = albums.find((item) => item.id === selectedAlbumId);
    setDraftItems(album?.items?.map((item) => ({ ...item })) ?? []);
  }, [selectedAlbumId, albums]);

  function toggleMedia(mediaAssetId: string, checked: boolean) {
    setDraftItems((current) => {
      if (checked) {
        if (current.some((item) => item.mediaAssetId === mediaAssetId)) return current;
        return [...current, { mediaAssetId, sortOrder: current.length * 10, caption: null }];
      }
      return current
        .filter((item) => item.mediaAssetId !== mediaAssetId)
        .map((item, index) => ({ ...item, sortOrder: index * 10 }));
    });
  }

  function updateItem(
    mediaAssetId: string,
    patch: Partial<Pick<GalleryItem, 'sortOrder' | 'caption'>>,
  ) {
    setDraftItems((current) =>
      current.map((item) => (item.mediaAssetId === mediaAssetId ? { ...item, ...patch } : item)),
    );
  }

  async function createAlbum(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setMessage('Judul wajib diisi dan slug harus berupa huruf kecil, angka, serta tanda hubung.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const response = await apiRequest<Envelope<GalleryAlbum>>('/admin/cms/galleries', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          slug,
          title: title.trim(),
          description: description.trim() || null,
        }),
      });
      setAlbums((current) => [response.data, ...current]);
      setSelectedAlbumId(response.data.id);
      setTitle('');
      setSlug('');
      setDescription('');
      setMessage('Album sumber berhasil dibuat. Album belum ditayangkan secara publik.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function saveItems() {
    if (!selectedAlbum) return;
    const sorted = [...draftItems].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.mediaAssetId.localeCompare(b.mediaAssetId),
    );
    if (new Set(sorted.map((item) => item.sortOrder)).size !== sorted.length) {
      setMessage('Setiap foto harus memiliki nomor urutan yang berbeda.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const response = await apiRequest<Envelope<GalleryItem[]>>(
        '/admin/cms/galleries/' + encodeURIComponent(selectedAlbum.id) + '/items',
        {
          method: 'PUT',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            items: sorted.map((item) => ({
              mediaAssetId: item.mediaAssetId,
              sortOrder: item.sortOrder,
              caption: item.caption?.trim() || null,
            })),
          }),
        },
      );
      setAlbums((current) =>
        current.map((album) =>
          album.id === selectedAlbum.id ? { ...album, items: response.data } : album,
        ),
      );
      setDraftItems(response.data);
      setMessage(
        'Daftar foto album sumber berhasil disimpan. Untuk menampilkannya di /gallery, hubungkan aset pada revisi HOME melalui Konten website, lalu validasi dan publikasikan halaman tersebut.',
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-600">Memuat album Gallery…</p>;

  return (
    <section className="max-w-6xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
          Konten website
        </p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Gallery</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Kelola album dan urutan foto sumber. Album adalah data editorial CMS, bukan sumber publik
          langsung; halaman publik hanya membaca media yang sudah disalin ke revisi Page dan
          diterbitkan.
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
      <form
        onSubmit={createAlbum}
        className="grid gap-4 border border-slate-200 bg-white p-4 sm:grid-cols-2 sm:p-5"
      >
        <div className="sm:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Buat album</h2>
        </div>
        <label className="grid gap-2 text-sm font-medium text-slate-800">
          Nama album
          <input
            className={field}
            required
            maxLength={240}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setSlug(slugFromTitle(event.target.value));
            }}
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-slate-800">
          Slug
          <input
            className={field}
            required
            maxLength={180}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-slate-800 sm:col-span-2">
          Deskripsi
          <textarea
            className={field}
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <div className="sm:col-span-2">
          <button className={button} type="submit" disabled={saving || !title.trim() || !slug}>
            Buat album sumber
          </button>
        </div>
      </form>

      {albums.length === 0 ? (
        <p className="border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada album. Buat album untuk mulai menyusun foto sumber.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900">Daftar album</h2>
            {albums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => setSelectedAlbumId(album.id)}
                className={`block w-full border px-3 py-3 text-left ${selectedAlbumId === album.id ? 'border-forest bg-forest/5' : 'border-slate-200 bg-white hover:border-slate-400'}`}
              >
                <span className="block text-sm font-semibold text-slate-900">{album.title}</span>
                <span className="mt-1 block text-xs text-slate-500">
                  /{album.slug} · {album.items?.length ?? 0} foto
                </span>
              </button>
            ))}
          </aside>
          {selectedAlbum ? (
            <section className="space-y-4 border border-slate-200 bg-white p-4 sm:p-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selectedAlbum.title}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  /{selectedAlbum.slug} · Status sumber: {selectedAlbum.status}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {mediaItems.map((media) => {
                  const checked = draftItems.some(
                    (item) => item.mediaAssetId === media.mediaAssetId,
                  );
                  return (
                    <label
                      key={media.mediaAssetId}
                      className="flex items-start gap-3 border border-slate-200 p-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => toggleMedia(media.mediaAssetId, event.target.checked)}
                        className="mt-1 size-4 accent-forest"
                      />
                      <span className="min-w-0">
                        <span className="block break-words font-medium text-slate-900">
                          {media.originalFilename}
                        </span>
                        <span className="block text-xs text-slate-500">
                          {media.visibility === 'PUBLIC' && !media.publicDeliveryBlocked
                            ? 'Publik'
                            : 'Privat'}{' '}
                          · CLEAN
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {draftItems.length ? (
                <div className="grid gap-3 border-t border-slate-200 pt-4">
                  <h3 className="text-sm font-semibold text-slate-900">Urutan dan caption</h3>
                  {[...draftItems]
                    .sort((a, b) => a.sortOrder - b.sortOrder)
                    .map((item) => {
                      const media = mediaItems.find(
                        (value) => value.mediaAssetId === item.mediaAssetId,
                      );
                      return (
                        <div
                          key={item.mediaAssetId}
                          className="grid gap-3 border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_120px]"
                        >
                          <div>
                            <p className="break-all text-xs font-medium text-slate-800">
                              {media?.originalFilename ?? item.mediaAssetId}
                            </p>
                            <label className="mt-2 grid gap-1 text-xs font-medium text-slate-700">
                              Caption
                              <input
                                className={field}
                                maxLength={500}
                                value={item.caption ?? ''}
                                onChange={(event) =>
                                  updateItem(item.mediaAssetId, {
                                    caption: event.target.value || null,
                                  })
                                }
                              />
                            </label>
                          </div>
                          <label className="grid content-start gap-1 text-xs font-medium text-slate-700">
                            Urutan
                            <input
                              className={field}
                              type="number"
                              min={0}
                              step={1}
                              value={item.sortOrder}
                              onChange={(event) =>
                                updateItem(item.mediaAssetId, {
                                  sortOrder: Math.max(
                                    0,
                                    Math.trunc(Number(event.target.value) || 0),
                                  ),
                                })
                              }
                            />
                          </label>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Belum ada foto di album ini.</p>
              )}
              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                <button
                  className={button}
                  type="button"
                  disabled={saving}
                  onClick={() => void saveItems()}
                >
                  {saving ? 'Menyimpan…' : 'Simpan urutan dan foto'}
                </button>
                <button
                  className="inline-flex min-h-10 items-center border border-slate-300 px-4 py-2 text-sm disabled:opacity-50"
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (selectedAlbum) setDraftItems(selectedAlbum.items ?? []);
                  }}
                >
                  Batalkan perubahan
                </button>
              </div>
              <p className="text-xs leading-5 text-slate-500">
                Daftar hanya menampilkan maksimal 100 aset CLEAN terbaru. Asset PRIVATE boleh
                menjadi sumber album, tetapi tidak akan tampil publik sebelum disetujui dan
                dihubungkan ke revisi Page yang diterbitkan.
              </p>
            </section>
          ) : null}
        </div>
      )}
    </section>
  );
}
