import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { buttonStyles } from '@/components/ui/button';
import { getPublishedFaq, getPublishedPage } from '@/modules/website-content/public-legal-content';

export const dynamic = 'force-dynamic';

export default async function FAQPage() {
  let page: Awaited<ReturnType<typeof getPublishedPage>>;
  let questions: Awaited<ReturnType<typeof getPublishedFaq>>;
  try {
    [page, questions] = await Promise.all([getPublishedPage('faq'), getPublishedFaq()]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  if (page.templateKey !== 'FAQ') notFound();

  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
        <div>
          <p className="text-sm font-medium text-forest">Pertanyaan umum</p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl">
            {page.content.title}
          </h1>
          {page.content.intro ? (
            <p className="mt-5 text-base leading-7 text-ink-secondary">{page.content.intro}</p>
          ) : null}
          <Link
            href="/contact"
            className={buttonStyles({ variant: 'secondary', className: 'mt-6' })}
          >
            Halaman kontak
          </Link>
        </div>
        <div className="divide-y divide-slate-200 border-y border-slate-300">
          {questions.map(({ question, answer }) => {
            const linksToRefund = /refund|pengembalian dana|pembatalan/i.test(question);
            return (
              <details key={question} className="group py-5">
                <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus [&::-webkit-details-marker]:hidden">
                  {question}
                  <span
                    aria-hidden="true"
                    className="font-editorial text-xl text-forest transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="max-w-3xl whitespace-pre-line pt-3 text-sm leading-6 text-ink-secondary">
                  {answer}
                </p>
                {linksToRefund ? (
                  <p className="pt-3 text-sm leading-6">
                    <Link
                      href="/refund"
                      className="font-medium text-forest underline underline-offset-4"
                    >
                      Baca Kebijakan Refund
                    </Link>
                  </p>
                ) : null}
              </details>
            );
          })}
        </div>
      </section>
    </main>
  );
}
