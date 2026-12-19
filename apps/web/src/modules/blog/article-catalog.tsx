'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { TravelArticle } from '@/features/blog/blog-model';

export function ArticleCatalog({ articles }: { articles: TravelArticle[] }) {
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('id-ID');
    return articles.filter((article) =>
      `${article.title} ${article.category} ${article.excerpt}`
        .toLocaleLowerCase('id-ID')
        .includes(normalized),
    );
  }, [articles, query]);

  return (
    <section aria-labelledby="article-list-heading" className="bg-surface">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="flex flex-col gap-5 border-b border-slate-300 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-forest">Jurnal perjalanan</p>
            <h2
              id="article-list-heading"
              className="mt-3 font-editorial text-3xl text-ink sm:text-4xl"
            >
              Catatan untuk merencanakan perjalanan.
            </h2>
          </div>
          {articles.length > 0 && (
            <label className="relative block w-full sm:max-w-sm">
              <span className="sr-only">Cari artikel</span>
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari artikel"
                className="min-h-11 w-full border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
              />
            </label>
          )}
        </div>
        <p className="sr-only" aria-live="polite">
          Menampilkan {matches.length} artikel.
        </p>
        <div className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2">
          {matches.map((article) => (
            <article key={article.id} className="border-b border-slate-300 pb-6">
              <Link
                href={`/blog/${article.slug}`}
                className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-surface-muted">
                  <Image
                    src={article.image.src}
                    alt={article.image.alt}
                    fill
                    sizes="(min-width: 640px) 48vw, 100vw"
                    className="object-cover transition-transform duration-slow ease-travel group-hover:scale-[1.02]"
                  />
                </div>
                <p className="mt-4 text-xs font-medium text-forest">{article.category}</p>
                <h3 className="mt-2 max-w-xl font-editorial text-2xl leading-tight text-ink group-hover:text-forest sm:text-3xl">
                  {article.title}
                </h3>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-secondary">
                  {article.excerpt}
                </p>
                <span className="mt-4 inline-block text-xs font-semibold text-ink underline decoration-border underline-offset-4">
                  Baca artikel
                </span>
              </Link>
            </article>
          ))}
        </div>
        {matches.length === 0 && (
          <p className="border-b border-slate-300 py-8 text-sm text-ink-secondary">
            {articles.length
              ? 'Tidak ada artikel yang cocok dengan pencarian ini.'
              : 'Panduan perjalanan akan ditampilkan setelah konten editorial disetujui.'}
          </p>
        )}
      </div>
    </section>
  );
}
