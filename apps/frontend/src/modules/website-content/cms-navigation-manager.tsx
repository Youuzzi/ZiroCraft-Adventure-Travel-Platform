'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api/client';

type Envelope<T> = { data: T };
type NavigationTargetType = 'PAGE' | 'URL' | 'SYSTEM_ROUTE';
type NavigationItem = {
  id?: string;
  menuId?: string;
  label: string;
  targetType: NavigationTargetType;
  targetValue: string;
  sortOrder: number;
  isActive: boolean;
};
type NavigationMenu = { id: string; code: string; name: string; items: NavigationItem[] };

const field =
  'min-h-10 w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus-visible:border-forest focus-visible:ring-2 focus-visible:ring-forest/20';
const button =
  'inline-flex min-h-10 items-center justify-center bg-forest px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50';

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Akun tidak memiliki izin Navigation CMS.';
    if (error.status === 409)
      return 'Data navigasi berubah di sesi lain. Muat ulang sebelum menyimpan.';
    if (error.code === 'CMS_NAVIGATION_PAGE_TARGET_INVALID')
      return 'Target Page harus menggunakan slug halaman yang sudah diterbitkan.';
    return 'Permintaan Navigation gagal: ' + error.code;
  }
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Silakan coba lagi.';
}

export function CmsNavigationManager() {
  const [menus, setMenus] = useState<NavigationMenu[]>([]);
  const [selectedCode, setSelectedCode] = useState('HEADER_PRIMARY');
  const [draftItems, setDraftItems] = useState<NavigationItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiRequest<Envelope<NavigationMenu[]>>('/admin/cms/navigation-menus');
      setMenus(response.data);
      setSelectedCode((current) =>
        current && response.data.some((menu) => menu.code === current)
          ? current
          : (response.data.find((menu) => menu.code === 'HEADER_PRIMARY')?.code ??
            response.data[0]?.code ??
            ''),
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

  const selectedMenu = menus.find((menu) => menu.code === selectedCode) ?? null;

  useEffect(() => {
    const menu = menus.find((item) => item.code === selectedCode);
    setDraftItems(menu?.items?.map((item) => ({ ...item })) ?? []);
    setDirty(false);
  }, [selectedCode, menus]);

  function switchMenu(code: string) {
    if (dirty && !window.confirm('Buang perubahan navigasi yang belum disimpan?')) return;
    setSelectedCode(code);
  }

  function updateItem(index: number, patch: Partial<NavigationItem>) {
    setDraftItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    setDirty(true);
  }

  function addItem() {
    const nextOrder = Math.max(-10, ...draftItems.map((item) => item.sortOrder)) + 10;
    setDraftItems((current) => [
      ...current,
      {
        label: '',
        targetType: 'PAGE',
        targetValue: 'home',
        sortOrder: nextOrder,
        isActive: true,
      },
    ]);
    setDirty(true);
  }

  function removeItem(index: number) {
    setDraftItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setDirty(true);
  }

  async function save() {
    if (!selectedMenu) return;
    const ordered = [...draftItems].sort((a, b) => a.sortOrder - b.sortOrder);
    if (ordered.some((item) => !item.label.trim() || !item.targetValue.trim())) {
      setMessage('Setiap item aktif maupun nonaktif tetap memerlukan label dan target.');
      return;
    }
    if (new Set(ordered.map((item) => item.sortOrder)).size !== ordered.length) {
      setMessage('Nomor urutan setiap item harus unik.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const response = await apiRequest<Envelope<NavigationItem[]>>(
        '/admin/cms/navigation-menus/' + encodeURIComponent(selectedMenu.id) + '/items',
        {
          method: 'PUT',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify({
            items: ordered.map((item) => ({
              ...(item.id ? { id: item.id } : {}),
              label: item.label.trim(),
              targetType: item.targetType,
              targetValue: item.targetValue.trim(),
              sortOrder: item.sortOrder,
              isActive: item.isActive,
            })),
          }),
        },
      );
      setMenus((current) =>
        current.map((menu) =>
          menu.id === selectedMenu.id ? { ...menu, items: response.data } : menu,
        ),
      );
      setDraftItems(response.data);
      setDirty(false);
      setMessage(
        'Source navigasi tersimpan. Agar tampil di website, simpan draft SiteConfiguration, jalankan preview, lalu publikasikan snapshot.',
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-600">Memuat Navigation CMS…</p>;

  return (
    <section className="max-w-6xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">
          Konten website
        </p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">
          Navigasi Header & Footer
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-secondary">
          Kelola dua daftar item datar secara terpisah. Tidak ada parent, submenu, dropdown
          bertingkat, atau mega menu. Perubahan source baru tampil setelah SiteConfiguration
          dipublikasikan.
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
      {!menus.length ? (
        <p className="border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Menu belum diprovisikan. Siapkan konten awal CMS terlebih dahulu.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 border-b border-slate-200">
            {menus
              .filter((menu) => ['HEADER_PRIMARY', 'FOOTER_PRIMARY'].includes(menu.code))
              .map((menu) => (
                <button
                  key={menu.id}
                  type="button"
                  onClick={() => switchMenu(menu.code)}
                  className={`border-b-2 px-4 py-3 text-sm font-medium ${selectedCode === menu.code ? 'border-forest text-forest' : 'border-transparent text-slate-500'}`}
                >
                  {menu.code === 'HEADER_PRIMARY' ? 'Header' : 'Footer'}
                </button>
              ))}
          </div>
          {selectedMenu ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{selectedMenu.name}</h2>
                  <p className="text-xs text-slate-500">{draftItems.length} item · urutan datar</p>
                </div>
                <button
                  className="inline-flex min-h-10 items-center border border-slate-300 px-4 py-2 text-sm font-medium"
                  type="button"
                  onClick={addItem}
                >
                  Tambah item
                </button>
              </div>
              {draftItems.length ? (
                <div className="grid gap-4">
                  {draftItems.map((item, index) => (
                    <fieldset
                      key={item.id ?? `new-${index}`}
                      className="grid gap-3 border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_160px_100px]"
                    >
                      <div className="grid gap-3 sm:col-span-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                        <label className="grid gap-1 text-xs font-medium text-slate-700">
                          Label navigasi
                          <input
                            className={field}
                            maxLength={160}
                            value={item.label}
                            onChange={(event) => updateItem(index, { label: event.target.value })}
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-medium text-slate-700">
                          Jenis target
                          <select
                            className={field}
                            value={item.targetType}
                            onChange={(event) => {
                              const targetType = event.target.value as NavigationTargetType;
                              updateItem(index, {
                                targetType,
                                targetValue:
                                  targetType === 'PAGE'
                                    ? 'home'
                                    : targetType === 'SYSTEM_ROUTE'
                                      ? 'TRIP_CATALOG'
                                      : '',
                              });
                            }}
                          >
                            <option value="PAGE">Halaman internal</option>
                            <option value="URL">URL eksternal</option>
                            <option value="SYSTEM_ROUTE">Rute sistem</option>
                          </select>
                        </label>
                      </div>
                      <label className="grid gap-1 text-xs font-medium text-slate-700 sm:col-span-2">
                        {item.targetType === 'PAGE'
                          ? 'Slug halaman yang sudah diterbitkan'
                          : item.targetType === 'URL'
                            ? 'URL absolut HTTP/HTTPS'
                            : 'Rute sistem yang diizinkan'}
                        {item.targetType === 'SYSTEM_ROUTE' ? (
                          <select
                            className={field}
                            value={item.targetValue}
                            onChange={(event) =>
                              updateItem(index, { targetValue: event.target.value })
                            }
                          >
                            <option value="TRIP_CATALOG">Katalog perjalanan</option>
                          </select>
                        ) : (
                          <input
                            className={field}
                            maxLength={500}
                            value={item.targetValue}
                            onChange={(event) =>
                              updateItem(index, { targetValue: event.target.value })
                            }
                            placeholder={
                              item.targetType === 'PAGE' ? 'about' : 'https://example.com'
                            }
                          />
                        )}
                      </label>
                      <label className="grid gap-1 text-xs font-medium text-slate-700">
                        Urutan
                        <input
                          className={field}
                          type="number"
                          min={0}
                          step={1}
                          value={item.sortOrder}
                          onChange={(event) =>
                            updateItem(index, {
                              sortOrder: Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                            })
                          }
                        />
                      </label>
                      <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={item.isActive}
                          onChange={(event) =>
                            updateItem(index, { isActive: event.target.checked })
                          }
                          className="size-4 accent-forest"
                        />
                        Tampilkan pada navigasi
                      </label>
                      <div className="flex items-center justify-end sm:col-span-3">
                        <button
                          type="button"
                          onClick={() => removeItem(index)}
                          className="text-xs font-medium text-red-700 underline"
                        >
                          Hapus item
                        </button>
                      </div>
                    </fieldset>
                  ))}
                </div>
              ) : (
                <p className="border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                  Belum ada item pada kelompok ini.
                </p>
              )}
              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                <button
                  className={button}
                  type="button"
                  disabled={saving || !dirty}
                  onClick={() => void save()}
                >
                  {saving ? 'Menyimpan…' : 'Simpan navigasi'}
                </button>
                <button
                  className="inline-flex min-h-10 items-center border border-slate-300 px-4 py-2 text-sm disabled:opacity-50"
                  type="button"
                  disabled={saving || !dirty}
                  onClick={() => {
                    setDraftItems(selectedMenu.items.map((item) => ({ ...item })));
                    setDirty(false);
                  }}
                >
                  Batalkan perubahan
                </button>
              </div>
              <p className="text-xs leading-5 text-slate-500">
                Target Page harus sudah diterbitkan. URL eksternal wajib absolut HTTP/HTTPS. Rute
                sistem V1 yang tersedia hanya TRIP_CATALOG. Setiap tindakan simpan diaudit oleh
                backend.
              </p>
            </section>
          ) : null}
        </>
      )}
    </section>
  );
}
