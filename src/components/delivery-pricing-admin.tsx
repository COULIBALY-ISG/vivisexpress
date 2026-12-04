import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MapPinned, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { listDeliveryZoneRates, saveDeliveryZoneRate } from "@/lib/admin-operations.functions";
import type { Database } from "@/integrations/supabase/types";
import { AccordionSection } from "@/components/accordion-section";

type Rate = Database["public"]["Tables"]["delivery_zone_rates"]["Row"];
type Draft = {
  id?: string;
  quartier: string;
  zone: string;
  baseFee: string;
  includedDistanceKm: string;
  perKmFee: string;
  nightSurcharge: string;
  accessibilitySurcharge: string;
  active: boolean;
};
const emptyDraft: Draft = { quartier: "", zone: "", baseFee: "", includedDistanceKm: "0", perKmFee: "", nightSurcharge: "", accessibilitySurcharge: "", active: true };
const draftFromRate = (rate: Rate): Draft => ({
  id: rate.id, quartier: rate.quartier, zone: rate.zone, baseFee: String(rate.base_fee),
  includedDistanceKm: String(rate.included_distance_km), perKmFee: String(rate.per_km_fee),
  nightSurcharge: String(rate.night_surcharge), accessibilitySurcharge: String(rate.accessibility_surcharge), active: rate.active,
});

export function DeliveryPricingAdmin({ code }: { code: string }) {
  const load = useServerFn(listDeliveryZoneRates);
  const save = useServerFn(saveDeliveryZoneRate);
  const [rates, setRates] = useState<Rate[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setRates(await load({ data: { code } })); setError(""); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de charger les tarifs."); }
    finally { setLoading(false); }
  }, [code, load]);
  useEffect(() => { void refresh(); }, [refresh]);
  const set = (key: keyof Draft, value: string | boolean) => setDraft((current) => ({ ...current, [key]: value }));
  const submit = async () => {
    setError("");
    if (!draft.quartier.trim() || !draft.zone.trim()) { setError("Indiquez le quartier et sa zone."); return; }
    const numericFields = [draft.baseFee, draft.includedDistanceKm, draft.perKmFee, draft.nightSurcharge, draft.accessibilitySurcharge];
    if (numericFields.some((value) => value === "" || !Number.isFinite(Number(value)) || Number(value) < 0)) { setError("Les tarifs et la distance doivent être des nombres positifs."); return; }
    setBusy(true);
    try {
      await save({ data: { code, rate: {
        ...(draft.id ? { id: draft.id } : {}), quartier: draft.quartier.trim(), zone: draft.zone.trim(),
        baseFee: Math.round(Number(draft.baseFee)), includedDistanceKm: Number(draft.includedDistanceKm),
        perKmFee: Math.round(Number(draft.perKmFee)), nightSurcharge: Math.round(Number(draft.nightSurcharge)),
        accessibilitySurcharge: Math.round(Number(draft.accessibilitySurcharge)), active: draft.active,
      } } });
      setDraft(emptyDraft);
      await refresh();
      toast.success("Tarif de quartier enregistré");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Enregistrement impossible."); }
    finally { setBusy(false); }
  };
  const input = "mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm";
  return <AccordionSection title="Tarifs par quartier et zone" leading={<MapPinned className="size-5" />} className="space-y-4 rounded-2xl border bg-card p-4" contentClassName="space-y-4 pt-3">
    <div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Configurez le forfait, le kilomètre, la majoration de nuit et l’accessibilité.</p><Button size="icon" variant="ghost" aria-label="Actualiser les tarifs" disabled={loading} onClick={() => void refresh()}><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></Button></div>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-xs font-semibold text-muted-foreground">Quartier<input aria-label="Quartier du tarif" maxLength={100} value={draft.quartier} onChange={(event) => set("quartier", event.target.value)} className={input} placeholder="Ex. Résidentiel" /></label>
      <label className="text-xs font-semibold text-muted-foreground">Zone<input aria-label="Zone de livraison" maxLength={100} value={draft.zone} onChange={(event) => set("zone", event.target.value)} className={input} placeholder="Ex. Centre" /></label>
      <label className="text-xs font-semibold text-muted-foreground">Forfait de base (F)<input aria-label="Forfait de base" type="number" min="0" value={draft.baseFee} onChange={(event) => set("baseFee", event.target.value)} className={input} /></label>
      <label className="text-xs font-semibold text-muted-foreground">Distance incluse (km)<input aria-label="Distance incluse" type="number" min="0" step="0.1" value={draft.includedDistanceKm} onChange={(event) => set("includedDistanceKm", event.target.value)} className={input} /></label>
      <label className="text-xs font-semibold text-muted-foreground">Prix par km supplémentaire (F)<input aria-label="Tarif au kilomètre" type="number" min="0" value={draft.perKmFee} onChange={(event) => set("perKmFee", event.target.value)} className={input} /></label>
      <label className="text-xs font-semibold text-muted-foreground">Majoration de nuit (F)<input aria-label="Majoration de nuit" type="number" min="0" value={draft.nightSurcharge} onChange={(event) => set("nightSurcharge", event.target.value)} className={input} /></label>
      <label className="text-xs font-semibold text-muted-foreground">Majoration d’accès difficile (F)<input aria-label="Majoration accessibilité" type="number" min="0" value={draft.accessibilitySurcharge} onChange={(event) => set("accessibilitySurcharge", event.target.value)} className={input} /></label>
      <label className="flex items-center gap-2 self-end rounded-xl border px-3 py-3 text-sm"><input type="checkbox" checked={draft.active} onChange={(event) => set("active", event.target.checked)} />Tarif actif</label>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex gap-2"><Button disabled={busy} onClick={() => void submit()} className="flex-1">{busy ? "Enregistrement…" : draft.id ? "Enregistrer le tarif" : <><Plus className="size-4" />Ajouter un quartier</>}</Button>{draft.id && <Button variant="outline" onClick={() => setDraft(emptyDraft)}>Annuler</Button>}</div>
    <div className="space-y-2 border-t pt-3">
      {rates.map((rate) => <button type="button" key={rate.id} onClick={() => setDraft(draftFromRate(rate))} className="w-full rounded-xl border p-3 text-left hover:bg-muted">
        <span className="flex items-start justify-between gap-2"><b>{rate.quartier} · {rate.zone}</b><span className={`rounded-full px-2 py-0.5 text-xs ${rate.active ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>{rate.active ? "Actif" : "Inactif"}</span></span>
        <span className="mt-1 block text-xs text-muted-foreground">{rate.base_fee} F · {rate.included_distance_km} km inclus · {rate.per_km_fee} F/km · nuit {rate.night_surcharge} F · accès {rate.accessibility_surcharge} F</span>
      </button>)}
      {!loading && rates.length === 0 && <p className="text-sm text-muted-foreground">Aucun quartier configuré.</p>}
    </div>
  </AccordionSection>;
}
