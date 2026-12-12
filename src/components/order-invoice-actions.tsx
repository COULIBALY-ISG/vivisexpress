import { useState } from "react";
import { Printer, ReceiptText } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { OrderInvoice } from "@/lib/vivis";

type Audience = "client" | "restaurant" | "admin";

function formatMoney(amount: number) {
  return `${new Intl.NumberFormat("fr-FR").format(Math.max(0, Math.round(amount)))} FCFA`;
}

function formatIssuedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date indisponible";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Abidjan",
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}

function invoiceLabel(invoice: OrderInvoice, audience: Audience) {
  if (audience === "client") return "Voir / télécharger ma facture";
  return invoice.invoice_type === "vivis_delivery" ? "Facture livraison VIVIS" : "Facture client";
}

function fneStatusLabel(invoice: OrderInvoice) {
  switch (invoice.fne_status) {
    case "certified": return "Facture normalisée FNE";
    case "submitted": return "Certification FNE en traitement";
    case "configuration_required": return "Facture interne · configuration FNE requise";
    case "error": return "Facture interne · certification FNE à vérifier";
    default: return "Facture interne · non certifiée FNE";
  }
}

export function OrderInvoiceActions({ invoices, audience }: { invoices?: OrderInvoice[] | undefined; audience: Audience }) {
  const [selected, setSelected] = useState<OrderInvoice | null>(null);
  const visibleInvoices = (invoices ?? []).filter((invoice) => {
    if (audience === "client") return invoice.invoice_type === "restaurant_customer";
    if (audience === "restaurant") return invoice.invoice_type === "vivis_delivery";
    return true;
  });
  if (!visibleInvoices.length) return null;

  const lines = selected?.line_items ?? [];
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {visibleInvoices.map((invoice) => (
          <button
            key={invoice.id}
            type="button"
            onClick={() => setSelected(invoice)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-2 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <ReceiptText aria-hidden="true" className="size-4 shrink-0" />
            <span>{invoiceLabel(invoice, audience)}</span>
            {audience === "admin" && <span className="max-w-[10rem] truncate text-xs font-medium opacity-75">{invoice.invoice_number}</span>}
          </button>
        ))}
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="order-invoice-dialog w-[calc(100%-1rem)] max-h-[92dvh] max-w-xl overflow-y-auto rounded-2xl p-4 sm:p-6">
          {selected && (
            <article className="order-invoice-print min-w-0 rounded-xl border border-border bg-background p-4 text-foreground sm:p-6">
              <header className="border-b border-border pb-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{fneStatusLabel(selected)}</p>
                <DialogTitle className="mt-2 break-words text-xl font-extrabold sm:text-2xl">{selected.issuer_name}</DialogTitle>
                <DialogDescription className="mt-1 break-words text-sm">
                  {selected.invoice_type === "restaurant_customer" ? "Facture de commande client" : "Facture de prestation de livraison"}
                </DialogDescription>
                <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <p className="min-w-0"><span className="text-muted-foreground">N° facture : </span><b className="break-all">{selected.invoice_number}</b></p>
                  <p><span className="text-muted-foreground">Date : </span><b>{formatIssuedAt(selected.issued_at)}</b></p>
                  <p className="min-w-0"><span className="text-muted-foreground">Commande : </span><b className="break-all">{selected.order_ref}</b></p>
                  {selected.delivery_neighborhood && <p className="min-w-0"><span className="text-muted-foreground">Quartier : </span><b className="break-words">{selected.delivery_neighborhood}</b></p>}
                </div>
                {selected.fne_number && <p className="mt-3 break-all rounded-xl bg-success/10 p-3 text-sm font-semibold text-success">N° FNE : {selected.fne_number}</p>}
                {selected.fne_status === "configuration_required" && <p className="mt-3 rounded-xl bg-amber-500/10 p-3 text-xs leading-5 text-amber-800 dark:text-amber-200">Cette facture est un document interne. La certification officielle FNE n’est pas encore configurée pour cet émetteur.</p>}
                {selected.fne_qr_code_url && selected.fne_status === "certified" && <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border p-3"><img src={selected.fne_qr_code_url} alt="QR code de vérification FNE" className="size-36 object-contain" /><a href={selected.fne_qr_code_url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary underline">Ouvrir le justificatif FNE</a></div>}
              </header>

              <section className="grid gap-4 border-b border-border py-4 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Émetteur</h3>
                  <p className="mt-1 break-words font-semibold">{selected.issuer_name}</p>
                  {selected.issuer_address && <p className="break-words text-muted-foreground">{selected.issuer_address}</p>}
                  {selected.issuer_phone && <p className="break-words text-muted-foreground">{selected.issuer_phone}</p>}
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Destinataire</h3>
                  <p className="mt-1 break-words font-semibold">{selected.recipient_name}</p>
                  {selected.recipient_phone && <p className="break-words text-muted-foreground">{selected.recipient_phone}</p>}
                </div>
              </section>

              {selected.invoice_type === "restaurant_customer" ? (
                <section className="border-b border-border py-4">
                  <h3 className="mb-2 text-sm font-bold">Détail de la commande</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[18rem] text-left text-sm">
                      <thead><tr className="border-b text-xs text-muted-foreground"><th className="py-2 pr-2">Plat</th><th className="px-2 py-2 text-center">Qté</th><th className="py-2 pl-2 text-right">Montant</th></tr></thead>
                      <tbody>
                        {lines.map((line, index) => (
                          <tr key={`${line.name}-${index}`} className="border-b border-border/60 last:border-0">
                            <td className="break-words py-2 pr-2">{line.name}</td>
                            <td className="px-2 py-2 text-center">{line.quantity}</td>
                            <td className="whitespace-nowrap py-2 pl-2 text-right font-medium">{formatMoney(line.lineTotal)}</td>
                          </tr>
                        ))}
                        {!lines.length && <tr><td colSpan={3} className="py-3 text-muted-foreground">Détail des plats indisponible.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : (
                <section className="border-b border-border py-4 text-sm">
                  <h3 className="font-bold">Prestation facturée</h3>
                  <p className="mt-2 flex justify-between gap-3"><span>Livraison · {selected.delivery_neighborhood || "Korhogo"}</span><b className="whitespace-nowrap">{formatMoney(selected.delivery_fee)}</b></p>
                </section>
              )}

              <section className="space-y-2 py-4 text-sm">
                {selected.invoice_type === "restaurant_customer" && <>
                  <p className="flex justify-between gap-3"><span className="text-muted-foreground">Plats</span><b>{formatMoney(selected.goods_amount)}</b></p>
                  <p className="flex justify-between gap-3"><span className="text-muted-foreground">Frais de livraison</span><b>{formatMoney(selected.delivery_fee)}</b></p>
                </>}
                <p className="flex justify-between gap-3 border-t border-border pt-3 text-base font-extrabold">
                  <span>{selected.invoice_type === "restaurant_customer" ? "Total TTC" : "Total de la prestation"}</span>
                  <span className="whitespace-nowrap">{formatMoney(selected.total_amount)}</span>
                </p>
              </section>

              <footer className="border-t border-border pt-3 text-center text-xs text-muted-foreground">Document généré automatiquement par VIVIS · {selected.order_ref}</footer>
              <button
                type="button"
                onClick={() => window.print()}
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 print:hidden"
              >
                <Printer aria-hidden="true" className="size-4" />Télécharger PDF / Imprimer
              </button>
            </article>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
