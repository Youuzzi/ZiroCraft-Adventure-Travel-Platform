import { FileText } from 'lucide-react';

export type PolicyDocument = {
  title: string;
  description?: string;
  lastUpdated?: string;
  sections: { heading: string; body: string }[];
};

export function PolicyStatusPage({ document }: { document: PolicyDocument }) {
  return (
    <main id="main-content">
      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-forest">
            <FileText size={16} aria-hidden="true" /> Informasi kebijakan
          </p>
          <h1 className="mt-4 font-editorial text-5xl font-normal leading-[1.04] text-ink sm:text-6xl">
            {document.title}
          </h1>
          {document.description ? (
            <p className="mt-5 text-base leading-7 text-ink-secondary">{document.description}</p>
          ) : null}
          {document.lastUpdated ? (
            <p className="mt-4 text-xs text-ink-muted">
              Terakhir diperbarui: {document.lastUpdated}
            </p>
          ) : null}
        </div>

        <div className="divide-y divide-slate-200 border-y border-slate-300">
          {document.sections.map((section, index) => (
            <section key={section.heading} className="py-6">
              <p className="text-xs font-semibold text-accent-ink">
                BAGIAN {String(index + 1).padStart(2, '0')}
              </p>
              <h2 className="mt-2 font-editorial text-2xl text-ink">{section.heading}</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-ink-secondary">
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
