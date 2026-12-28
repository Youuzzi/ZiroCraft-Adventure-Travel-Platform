'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { defaultHomepageHeroContent } from '@/features/website-content/website-content-model';
import type { HomepageHeroContent } from '@/features/website-content/website-content-model';
import { getDataRepositories } from '@/lib/data-provider';

const fields: { key: keyof HomepageHeroContent; label: string; maxLength: number }[] = [
  { key: 'eyebrow', label: 'Pengantar singkat', maxLength: 80 },
  { key: 'heading', label: 'Judul utama', maxLength: 120 },
  { key: 'description', label: 'Deskripsi', maxLength: 300 },
];

export function HomepageContentEditor() {
  const [content, setContent] = useState(defaultHomepageHeroContent);
  const [message, setMessage] = useState('Memuat konten homepage…');
  const [saving, setSaving] = useState(false);
  const apiMode = process.env.NEXT_PUBLIC_DATA_MODE === 'api';

  useEffect(() => {
    let active = true;

    getDataRepositories()
      .websiteContent.getHomepageHero()
      .then((savedContent) => {
        if (!active) return;
        setContent(savedContent);
        setMessage(
          apiMode
            ? 'Konten dibaca dari halaman HOME yang dipublikasikan. Editor CMS masih dalam integrasi.'
            : 'Perubahan disimpan di penyimpanan lokal browser ini.',
        );
      })
      .catch(() => {
        if (active) setMessage('Konten homepage belum dapat dimuat dari CMS.');
      });

    return () => {
      active = false;
    };
  }, []);

  function updateField(key: keyof HomepageHeroContent, value: string) {
    setContent((current) => ({ ...current, [key]: value }));
    setMessage('Ada perubahan yang belum disimpan.');
  }

  async function saveContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (apiMode) {
      setMessage('Editor CMS belum tersedia untuk perubahan tersimpan.');
      return;
    }
    const normalized = Object.fromEntries(
      Object.entries(content).map(([key, value]) => [key, value.trim()]),
    ) as HomepageHeroContent;
    if (Object.values(normalized).some((value) => value.length === 0)) {
      setMessage('Semua kolom harus berisi teks, bukan hanya spasi.');
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      await getDataRepositories().websiteContent.saveHomepageHero(normalized);
      setContent(normalized);
      setMessage(
        'Konten tersimpan di browser ini dan ditampilkan pada homepage di browser yang sama.',
      );
    } catch {
      setMessage('Konten belum tersimpan. API CMS belum tersedia atau penyimpanan browser gagal.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-semibold text-forest">Konten publik</p>
        <h1 className="mt-2 font-editorial text-3xl text-ink sm:text-4xl">Homepage</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
          {apiMode
            ? 'Konten hero dibaca dari CMS Page yang dipublikasikan. Editor revisi CMS akan tersedia setelah alur permission dan step-up disambungkan.'
            : 'Ubah teks hero untuk pratinjau lokal. Perubahan mock dibatasi pada browser ini dan belum dikirim ke server.'}
        </p>
      </header>

      <aside className="border-l-2 border-accent bg-surface p-4 text-sm leading-6 text-ink-secondary sm:p-5">
        {apiMode
          ? 'Mode baca CMS. Penyimpanan revisi, publikasi, dan MFA step-up belum diaktifkan pada editor ini.'
          : 'Mode penyimpanan lokal. Belum ada autentikasi admin atau API CMS; jangan anggap perubahan ini tersimpan di sistem operasional.'}
      </aside>

      <form onSubmit={saveContent} className="space-y-5 border-y border-slate-300 py-6">
        {fields.map(({ key, label, maxLength }) => (
          <label key={key} className="grid gap-2 text-sm font-medium text-ink">
            {label}
            {key === 'description' ? (
              <textarea
                required
                disabled={apiMode}
                maxLength={maxLength}
                rows={4}
                value={content[key]}
                onChange={(event) => updateField(key, event.target.value)}
                className="w-full border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal leading-6 outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              />
            ) : (
              <input
                required
                disabled={apiMode}
                maxLength={maxLength}
                value={content[key]}
                onChange={(event) => updateField(key, event.target.value)}
                className="min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              />
            )}
            <span className="text-xs font-normal text-ink-muted">
              Maksimal {maxLength} karakter
            </span>
          </label>
        ))}

        <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center">
          <Button type="submit" disabled={saving || apiMode}>
            {saving ? 'Menyimpan…' : 'Simpan perubahan'}
          </Button>
          <p role="status" aria-live="polite" className="text-sm text-ink-secondary">
            {message}
          </p>
        </div>
      </form>

      <section
        aria-labelledby="homepage-preview-heading"
        className="border border-slate-300 bg-white p-5 sm:p-7"
      >
        <p className="text-xs font-semibold text-forest">Pratinjau teks</p>
        <h2 id="homepage-preview-heading" className="mt-4 font-editorial text-3xl text-ink">
          {content.heading || defaultHomepageHeroContent.heading}
        </h2>
        <p className="mt-3 text-sm leading-6 text-ink-secondary">
          {content.description || defaultHomepageHeroContent.description}
        </p>
      </section>
    </section>
  );
}
