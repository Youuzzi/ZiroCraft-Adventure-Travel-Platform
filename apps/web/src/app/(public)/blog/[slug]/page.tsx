import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getBlogRepository } from '@/features/blog/blog-provider';

type ArticlePageProps = { params: Promise<{ slug: string }> };

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { slug } = await params;
  const article = await getBlogRepository().getBySlug(slug);
  if (!article) notFound();

  return (
    <main id="main-content">
      <article className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
        <Link
          href="/blog"
          className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-ink-secondary hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Kembali ke jurnal
        </Link>
        <header className="mt-8">
          <p className="text-sm font-medium text-forest">{article.category}</p>
          <h1 className="mt-4 font-editorial text-4xl font-normal leading-tight text-ink sm:text-5xl lg:text-6xl">
            {article.title}
          </h1>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-ink-secondary">{article.excerpt}</p>
        </header>
        <div className="relative mt-8 aspect-[16/9] overflow-hidden bg-surface-muted">
          <Image
            src={article.image.src}
            alt={article.image.alt}
            fill
            priority
            sizes="(min-width: 1024px) 800px, 100vw"
            className="object-cover"
          />
        </div>
        <div className="mt-8 max-w-3xl divide-y divide-slate-200 border-y border-slate-200">
          {article.sections.map((section) => (
            <section key={section.heading} className="py-6">
              <h2 className="font-editorial text-2xl text-ink sm:text-3xl">{section.heading}</h2>
              <div className="mt-4 space-y-4 text-base leading-7 text-ink-secondary">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>
    </main>
  );
}
