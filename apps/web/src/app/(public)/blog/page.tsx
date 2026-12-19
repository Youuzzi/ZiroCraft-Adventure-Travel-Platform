import { ArticleCatalog } from '@/features/blog/article-catalog';
import { getBlogRepository } from '@/features/blog/blog-provider';

export default async function BlogPage() {
  const articles = await getBlogRepository().getAll();

  return (
    <main id="main-content">
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <p className="text-sm font-medium text-forest">Jurnal perjalanan</p>
        <h1 className="mt-4 max-w-4xl font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl lg:text-7xl">
          Bacaan untuk memahami pilihan perjalanan.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-ink-secondary sm:text-lg sm:leading-8">
          Panduan untuk memahami format perjalanan, membaca detail paket, dan menyiapkan diri
          sebelum menjelajahi alam.
        </p>
      </section>
      <ArticleCatalog articles={articles} />
    </main>
  );
}
