import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { LEGAL_DOCUMENTS, type LegalDocumentKey } from "@/lib/legal-documents";

const documentKeys = Object.keys(LEGAL_DOCUMENTS) as LegalDocumentKey[];

export function LegalDocumentsPage({ initialTab = "mentions" }: { initialTab?: LegalDocumentKey }) {
  const [activeTab, setActiveTab] = useState<LegalDocumentKey>(initialTab);
  const document = LEGAL_DOCUMENTS[activeTab];

  return (
    <main className="min-h-screen bg-background px-4 py-5 text-foreground sm:px-6 sm:py-10">
      <div className="mx-auto max-w-4xl">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-primary hover:bg-primary/10">
          <ArrowLeft className="size-4" aria-hidden="true" /> Retour à VIVIS
        </Link>
        <section className="mt-4 overflow-hidden rounded-3xl border bg-card shadow-soft">
          <header className="bg-hero px-5 py-6 text-hero-foreground sm:px-8 sm:py-8">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/15"><ShieldCheck className="size-6" aria-hidden="true" /></span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] opacity-80">VIVIS · Korhogo</p>
                <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Informations juridiques</h1>
              </div>
            </div>
          </header>
          <div className="p-4 sm:p-7">
            <nav aria-label="Documents juridiques" className="flex gap-2 overflow-x-auto pb-2">
              {documentKeys.map((key) => (
                <button key={key} type="button" aria-pressed={activeTab === key} onClick={() => setActiveTab(key)} className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${activeTab === key ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}>
                  {LEGAL_DOCUMENTS[key].label}
                </button>
              ))}
            </nav>
            <article className="mt-4 rounded-2xl border bg-background p-4 sm:p-6">
              <div className="flex items-center gap-2 text-primary"><FileText className="size-5" aria-hidden="true" /><h2 className="text-xl font-extrabold">{document.title}</h2></div>
              <div className="mt-5 space-y-6">
                {document.sections.map((section) => (
                  <section key={section.title}>
                    <h3 className="font-bold">{section.title}</h3>
                    <div className="mt-2 space-y-2 text-sm leading-6 text-muted-foreground sm:text-base">
                      {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                    </div>
                  </section>
                ))}
              </div>
              <p className="mt-7 border-t pt-4 text-xs text-muted-foreground">Documents versionnés · Dernière version publiée : v1.0-2026-12-12</p>
            </article>
          </div>
        </section>
      </div>
    </main>
  );
}
