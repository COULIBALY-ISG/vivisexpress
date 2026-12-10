import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, Phone, MapPin, UsersRound } from "lucide-react";
import { listFrequentCustomers, type FrequentCustomer } from "@/lib/admin-operations.functions";
import { Button } from "@/components/ui/button";
import { AccordionSection, ManagementMenuGrid } from "@/components/accordion-section";

export function AddressBook({ code, title = "Carnet d’adresses" }: { code: string; title?: string }) {
  const load = useServerFn(listFrequentCustomers);
  const [customers, setCustomers] = useState<FrequentCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setCustomers(await load({ data: { code } }));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger le carnet d’adresses.");
    } finally { setLoading(false); }
  }, [code, load]);
  useEffect(() => { void refresh(); }, [refresh]);

  return <ManagementMenuGrid><AccordionSection title={title} leading={<UsersRound className="size-4" />} managementTone="clients" contentClassName="space-y-3">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">Clients regroupés par numéro, avec au moins deux commandes.</p>
      <Button size="icon" variant="ghost" aria-label="Actualiser le carnet" disabled={loading} onClick={() => void refresh()}><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {loading && <p className="text-sm text-muted-foreground">Chargement des clients fréquents…</p>}
    {!loading && customers.length === 0 && <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">Aucun client fréquent avec un numéro reconnu pour le moment.</p>}
    <div className="space-y-2">
      {customers.map((customer) => <article key={customer.phone} className="rounded-xl border bg-background p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h3 className="truncate font-semibold">{customer.name || "Client"}</h3>
            <a href={`tel:${customer.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm text-primary"><Phone className="size-3.5" />{customer.phone}</a></div>
          <span className="shrink-0 rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">{customer.orderCount} commandes</span>
        </div>
        {customer.addresses.length > 0 && <ul className="mt-2 space-y-1 border-t pt-2 text-xs text-muted-foreground">{customer.addresses.map((address) => <li key={address} className="flex gap-1.5"><MapPin className="size-3.5 shrink-0" />{address}</li>)}</ul>}
        <p className="mt-2 text-[11px] text-muted-foreground">Dernière commande : {new Date(customer.lastOrderAt).toLocaleDateString("fr-FR")}</p>
      </article>)}
    </div>
  </AccordionSection></ManagementMenuGrid>;
}
