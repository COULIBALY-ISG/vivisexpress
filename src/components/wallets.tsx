import { useState } from "react";
import { RefreshCw, ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fcfa } from "@/lib/vivis";
import type { WalletSummary } from "@/lib/wallets";

export function Wallets({ summary, admin, loading, error, refresh }: { summary: WalletSummary | null; admin: boolean; loading: boolean; error: string; refresh: () => Promise<void> }) {
  const [selected, setSelected] = useState<string | null>(null);
  const w = summary?.drivers.find((d) => d.code === selected) ?? (!admin ? summary?.drivers[0] : undefined);
  return <section className="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-bold">{admin ? "Portefeuilles" : "Mon portefeuille"}</h2>
      <Button size="icon" variant="ghost" aria-label="Actualiser les portefeuilles" title="Actualiser" disabled={loading} onClick={() => void refresh()}><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!summary && <p className="text-sm text-muted-foreground">{loading ? "Chargement des portefeuilles…" : "Portefeuilles indisponibles."}</p>}
    {summary && <>
      <div className="border-b pb-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Wallet className="size-4" />{admin ? "Portefeuille VIVIS" : "Gains crédités"}</p>
        <p className="mt-2 text-3xl font-extrabold text-primary">{fcfa(admin ? summary.vivis : w?.earnings ?? 0)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{admin ? summary.paid : w?.paid ?? 0} livraison(s) payée(s)</p>
        <p className="mt-3 text-sm">En attente : <b>{fcfa(admin ? summary.vivisPending : w?.pending ?? 0)}</b></p>
      </div>
      {admin && !w && <div className="space-y-2">
        <h3 className="font-bold">Livreurs ({summary.drivers.length})</h3>
        {summary.drivers.length === 0 && <p className="text-sm text-muted-foreground">Aucun livreur pour l’instant.</p>}
        {summary.drivers.map((d) => <Button key={d.code} variant="outline" className="h-auto w-full justify-between gap-2 whitespace-normal p-3 text-left" onClick={() => setSelected(d.code)}>
          <span className="min-w-0 flex-1"><span className="block break-words font-bold">{d.name}</span><span className="block text-xs text-muted-foreground">{d.paid} payée(s){!d.active ? " · Inactif / ancien" : ""}</span><span className="mt-2 block text-xs">Portefeuille livreur : <b>{fcfa(d.earnings)}</b></span><span className="block text-xs text-primary">Part VIVIS : <b>{fcfa(d.vivis)}</b></span></span><ChevronRight className="size-4 shrink-0" />
        </Button>)}
      </div>}
      {w && <>
        {admin && <><Button variant="ghost" size="sm" onClick={() => setSelected(null)}><ChevronLeft className="size-4" />Tous les livreurs</Button><h3 className="break-words text-lg font-bold">{w.name}</h3><dl className="grid grid-cols-2 gap-3 border-b pb-4 text-sm"><div><dt className="text-muted-foreground">Portefeuille livreur</dt><dd className="font-bold">{fcfa(w.earnings)}</dd></div><div><dt className="text-muted-foreground">Part VIVIS créditée</dt><dd className="font-bold text-primary">{fcfa(w.vivis)}</dd></div><div><dt className="text-muted-foreground">Livraison en attente</dt><dd className="font-bold">{fcfa(w.pending)}</dd></div><div><dt className="text-muted-foreground">VIVIS en attente</dt><dd className="font-bold">{fcfa(w.vivisPending)}</dd></div></dl></>}
        <h3 className="font-bold">Historique des crédits</h3>
        {w.transactions.length === 0 && <p className="text-sm text-muted-foreground">Aucune livraison payée pour l’instant.</p>}
        {w.transactions.map((t) => <div key={t.id} className="border-b py-3 text-sm last:border-0"><div className="flex flex-wrap justify-between gap-2"><b>{t.ref}</b><b className="text-success">+{fcfa(t.driver)}</b></div><p className="text-xs text-muted-foreground">{t.date ? new Date(t.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "Date non renseignée"}</p>{admin && <p className="mt-1 text-xs text-primary">VIVIS crédité : +{fcfa(t.vivis)}</p>}</div>)}
      </>}
    </>}
  </section>;
}