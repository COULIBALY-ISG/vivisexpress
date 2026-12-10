import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, CloudRain, MapPinned, Plus, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DELIVERY_ZONES,
  getDefaultDeliveryZoneId,
  getDeliveryZoneId,
  normalizeNeighborhood,
  type DeliveryZoneId,
} from "@/lib/delivery-pricing";
import {
  listDeliveryZoneRates,
  saveDeliverySurcharge,
  saveDeliveryZoneGroup,
  saveDeliveryZoneRate,
} from "@/lib/admin-operations.functions";
import type { Database } from "@/integrations/supabase/types";
import { AccordionSection, ManagementMenuGrid } from "@/components/accordion-section";

type Rate = Database["public"]["Tables"]["delivery_zone_rates"]["Row"];
type Neighborhood = { quartier: string; rate: Rate | null; zoneId: DeliveryZoneId | null };

const money = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value)} F`;

export function DeliveryPricingAdmin({ code }: { code: string }) {
  const load = useServerFn(listDeliveryZoneRates);
  const saveGroup = useServerFn(saveDeliveryZoneGroup);
  const saveRate = useServerFn(saveDeliveryZoneRate);
  const saveSurcharge = useServerFn(saveDeliverySurcharge);
  const [rates, setRates] = useState<Rate[]>([]);
  const [zoneFees, setZoneFees] = useState<Record<DeliveryZoneId, string>>({ centre: "500", intermediaire: "750", peripherie: "1200" });
  const [surchargeEnabled, setSurchargeEnabled] = useState(true);
  const [surchargeAmount, setSurchargeAmount] = useState("200");
  const [rainActive, setRainActive] = useState(false);
  const [expandedZone, setExpandedZone] = useState<DeliveryZoneId | null>(null);
  const [addingNeighborhood, setAddingNeighborhood] = useState(false);
  const [newNeighborhood, setNewNeighborhood] = useState("");
  const [newNeighborhoodZone, setNewNeighborhoodZone] = useState<DeliveryZoneId>("centre");
  const [loading, setLoading] = useState(true);
  const [savingZone, setSavingZone] = useState<DeliveryZoneId | null>(null);
  const [savingSurcharge, setSavingSurcharge] = useState(false);
  const [savingNeighborhood, setSavingNeighborhood] = useState(false);
  const [movingNeighborhood, setMovingNeighborhood] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await load({ data: { code } });
      setRates(rows);
      const nextFees = {} as Record<DeliveryZoneId, string>;
      for (const zone of DELIVERY_ZONES) {
        const row = rows.find((item) => getDeliveryZoneId(item.zone) === zone.id)
          ?? rows.find((item) => getDefaultDeliveryZoneId(item.quartier) === zone.id);
        nextFees[zone.id] = String(row?.base_fee ?? zone.defaultFee);
      }
      setZoneFees(nextFees);
      const nightSurcharge = rows.reduce((maximum, row) => Math.max(maximum, row.night_surcharge), 0);
      const rainSurcharge = rows.reduce((maximum, row) => Math.max(maximum, row.accessibility_surcharge), 0);
      setSurchargeEnabled(rows.length === 0 || nightSurcharge > 0 || rainSurcharge > 0);
      setSurchargeAmount(String(nightSurcharge || rainSurcharge || 200));
      setRainActive(rainSurcharge > 0);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger les tarifs.");
    } finally {
      setLoading(false);
    }
  }, [code, load]);

  useEffect(() => { void refresh(); }, [refresh]);

  const neighborhoods = useMemo(() => {
    const ratesByName = new Map(rates.map((rate) => [normalizeNeighborhood(rate.quartier), rate]));
    const names = new Map<string, string>();
    for (const zone of DELIVERY_ZONES) {
      for (const quartier of zone.quartiers) names.set(normalizeNeighborhood(quartier), quartier);
    }
    for (const rate of rates) names.set(normalizeNeighborhood(rate.quartier), rate.quartier);
    return [...names.values()]
      .map((quartier): Neighborhood => {
        const rate = ratesByName.get(normalizeNeighborhood(quartier)) ?? null;
        return {
          quartier,
          rate,
          zoneId: (rate ? getDeliveryZoneId(rate.zone) : null) ?? getDefaultDeliveryZoneId(quartier),
        };
      })
      .sort((left, right) => left.quartier.localeCompare(right.quartier, "fr"));
  }, [rates]);

  const membersByZone = useMemo(() => new Map(DELIVERY_ZONES.map((zone) => [
    zone.id,
    neighborhoods.filter((neighborhood) => neighborhood.zoneId === zone.id),
  ])), [neighborhoods]);
  const unassignedNeighborhoods = neighborhoods.filter((neighborhood) => neighborhood.zoneId === null);

  const amountFor = (zoneId: DeliveryZoneId) => {
    const amount = Number(zoneFees[zoneId]);
    return Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : null;
  };
  const surchargeValue = Number(surchargeAmount);
  const validSurcharge = Number.isInteger(surchargeValue) && surchargeValue >= 0 && surchargeValue <= 1_000_000;
  const surchargeToApply = surchargeEnabled && validSurcharge ? surchargeValue : 0;

  const submitZone = async (zoneId: DeliveryZoneId) => {
    const zone = DELIVERY_ZONES.find((item) => item.id === zoneId)!;
    const amount = amountFor(zoneId);
    const members = membersByZone.get(zoneId) ?? [];
    if (amount === null || !Number.isInteger(Number(zoneFees[zoneId])) || amount > 1_000_000) {
      setError("Le tarif doit être un montant entier compris entre 0 et 1 000 000 F.");
      return;
    }
    if (!validSurcharge) {
      setError("La majoration doit être un montant entier compris entre 0 et 1 000 000 F.");
      return;
    }
    if (members.length === 0) {
      setError("Cette zone ne contient aucun quartier à enregistrer.");
      return;
    }
    setError("");
    setSavingZone(zoneId);
    try {
      await saveGroup({ data: {
        code,
        zoneId,
        quartiers: members.map((member) => member.quartier),
        baseFee: amount,
        surchargeEnabled,
        surchargeAmount: surchargeToApply,
        rainActive,
      } });
      await refresh();
      toast.success(`Tarif ${zone.shortName} enregistré pour ${members.length} quartiers`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d'enregistrer le tarif de la zone.");
    } finally {
      setSavingZone(null);
    }
  };

  const submitSurcharge = async () => {
    if (!validSurcharge) {
      setError("La majoration doit être un montant entier compris entre 0 et 1 000 000 F.");
      return;
    }
    setError("");
    setSavingSurcharge(true);
    try {
      await saveSurcharge({ data: { code, enabled: surchargeEnabled, amount: surchargeToApply, rainActive } });
      await refresh();
      toast.success(surchargeEnabled ? "Majoration nuit / pluie activée" : "Majoration nuit / pluie désactivée");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d'enregistrer la majoration.");
    } finally {
      setSavingSurcharge(false);
    }
  };

  const moveNeighborhood = async (neighborhood: Neighborhood, zoneId: DeliveryZoneId) => {
    if (neighborhood.zoneId === zoneId) return;
    const zone = DELIVERY_ZONES.find((item) => item.id === zoneId)!;
    const amount = amountFor(zoneId);
    if (amount === null || !validSurcharge) {
      setError("Corrigez d'abord les tarifs de la zone choisie.");
      return;
    }
    setError("");
    setMovingNeighborhood(neighborhood.quartier);
    try {
      await saveRate({ data: { code, rate: {
        ...(neighborhood.rate ? { id: neighborhood.rate.id } : {}),
        quartier: neighborhood.quartier,
        zone: zone.name,
        baseFee: amount,
        includedDistanceKm: 0,
        perKmFee: 0,
        nightSurcharge: surchargeToApply,
        accessibilitySurcharge: rainActive ? surchargeToApply : 0,
        active: neighborhood.rate?.active ?? true,
      } } });
      await refresh();
      toast.success(`${neighborhood.quartier} déplacé vers ${zone.shortName}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de déplacer ce quartier.");
    } finally {
      setMovingNeighborhood(null);
    }
  };

  const addNeighborhood = async () => {
    const quartier = newNeighborhood.trim();
    const zone = DELIVERY_ZONES.find((item) => item.id === newNeighborhoodZone)!;
    const amount = amountFor(newNeighborhoodZone);
    if (!quartier) { setError("Indiquez le nom du quartier."); return; }
    if (neighborhoods.some((item) => normalizeNeighborhood(item.quartier) === normalizeNeighborhood(quartier))) {
      setError("Ce quartier est déjà enregistré.");
      return;
    }
    if (amount === null || !validSurcharge) { setError("Corrigez d'abord le tarif de la zone choisie."); return; }
    setError("");
    setSavingNeighborhood(true);
    try {
      await saveRate({ data: { code, rate: {
        quartier,
        zone: zone.name,
        baseFee: amount,
        includedDistanceKm: 0,
        perKmFee: 0,
        nightSurcharge: surchargeToApply,
        accessibilitySurcharge: rainActive ? surchargeToApply : 0,
        active: true,
      } } });
      setNewNeighborhood("");
      setAddingNeighborhood(false);
      await refresh();
      toast.success("Quartier ajouté à la zone");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d'ajouter ce quartier.");
    } finally {
      setSavingNeighborhood(false);
    }
  };

  const inputClass = "mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm text-foreground";
  return <ManagementMenuGrid><AccordionSection title="Tarifs de livraison" leading={<MapPinned className="size-4" />} managementTone="payments" contentClassName="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">Gérez les forfaits par zone et l’affectation de chaque quartier.</p>
      <Button size="icon" variant="ghost" aria-label="Actualiser les tarifs" disabled={loading} onClick={() => void refresh()}>
        <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
      </Button>
    </div>

    <div className="grid gap-3">
      {DELIVERY_ZONES.map((zone, index) => {
        const members = membersByZone.get(zone.id) ?? [];
        const priceValues = new Set(members.flatMap((member) => member.rate ? [member.rate.base_fee] : []));
        const differs = priceValues.size > 1;
        const isExpanded = expandedZone === zone.id;
        const summary = members.slice(0, 5).map((member) => member.quartier).join(", ");
        const accent = index === 0
          ? "border-emerald-200 bg-emerald-700"
          : "border-orange-200 bg-orange-600";
        return <section key={zone.id} className="rounded-2xl border bg-background p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-bold">{zone.name}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{zone.description}</p>
              <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold text-white ${accent}`}>{money(amountFor(zone.id) ?? zone.defaultFee)}</span>
            </div>
            <label className="w-36 shrink-0 text-xs font-semibold text-muted-foreground">
              Forfait (FCFA)
              <input
                aria-label={`Tarif ${zone.name}`}
                type="number"
                min="0"
                max="1000000"
                step="1"
                inputMode="numeric"
                value={zoneFees[zone.id]}
                onChange={(event) => setZoneFees((current) => ({ ...current, [zone.id]: event.target.value }))}
                className={inputClass}
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{summary}{members.length > 5 ? "…" : ""}</p>
          {differs && <p className="mt-2 text-xs text-amber-700">Les tarifs diffèrent dans cette zone. Enregistrer appliquera le prix saisi à tous ses quartiers.</p>}
          <Button
            type="button"
            variant="outline"
            disabled={loading || savingZone !== null || members.length === 0}
            onClick={() => void submitZone(zone.id)}
            className="mt-3 w-full"
          >
            <Save className="size-4" />{savingZone === zone.id ? "Enregistrement…" : "Enregistrer le prix"}
          </Button>
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => setExpandedZone(isExpanded ? null : zone.id)}
            className="mt-3 flex min-h-10 w-full items-center justify-between gap-2 rounded-lg text-left text-sm font-semibold text-primary transition-colors hover:text-primary/80"
          >
            <span>Gérer les {members.length} quartiers</span>
            <ChevronRight className={`size-4 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
          </button>
          {isExpanded && <div className="mt-2 divide-y rounded-xl border">
            {members.map((member) => <label key={member.quartier} className="flex items-center justify-between gap-2 p-2.5 text-sm">
              <span className="min-w-0 truncate">{member.quartier}</span>
              <select
                aria-label={`Zone de ${member.quartier}`}
                value={member.zoneId ?? zone.id}
                disabled={movingNeighborhood !== null || savingZone !== null}
                onChange={(event) => void moveNeighborhood(member, event.target.value as DeliveryZoneId)}
                className="max-w-40 rounded-lg border bg-background px-2 py-1.5 text-xs"
              >
                {DELIVERY_ZONES.map((option) => <option key={option.id} value={option.id}>{option.shortName}</option>)}
              </select>
            </label>)}
            {members.length === 0 && <p className="p-3 text-xs text-muted-foreground">Aucun quartier dans cette zone.</p>}
          </div>}
        </section>;
      })}
    </div>

    {unassignedNeighborhoods.length > 0 && <section className="rounded-2xl border p-4">
      <h3 className="text-sm font-bold">Autres quartiers</h3>
      <div className="mt-2 divide-y rounded-xl border">
        {unassignedNeighborhoods.map((member) => <label key={member.quartier} className="flex items-center justify-between gap-2 p-2.5 text-sm">
          <span className="min-w-0 truncate">{member.quartier}</span>
          <select
            aria-label={`Zone de ${member.quartier}`}
            value=""
            disabled={movingNeighborhood !== null || savingZone !== null}
            onChange={(event) => { if (event.target.value) void moveNeighborhood(member, event.target.value as DeliveryZoneId); }}
            className="max-w-40 rounded-lg border bg-background px-2 py-1.5 text-xs"
          >
            <option value="">Choisir une zone</option>
            {DELIVERY_ZONES.map((option) => <option key={option.id} value={option.id}>{option.shortName}</option>)}
          </select>
        </label>)}
      </div>
    </section>}

    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-muted/30 p-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 rounded-xl bg-orange-100 p-2 text-orange-700"><CloudRain className="size-5" /></span>
        <div>
          <h3 className="font-bold">Majoration nuit / pluie</h3>
          <p className="mt-1 text-xs text-muted-foreground">De 21 h à 6 h à Korhogo. En cas de forte pluie, activez aussi la majoration pluie.</p>
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={surchargeEnabled} onChange={(event) => setSurchargeEnabled(event.target.checked)} className="size-4 accent-primary" />
        Activée
      </label>
      <label className="w-32 shrink-0 text-xs font-semibold text-muted-foreground">
        Montant (FCFA)
        <input
          aria-label="Montant de la majoration nuit et pluie"
          type="number"
          min="0"
          max="1000000"
          step="1"
          inputMode="numeric"
          value={surchargeAmount}
          onChange={(event) => setSurchargeAmount(event.target.value)}
          disabled={!surchargeEnabled}
          className={inputClass}
        />
      </label>
      <label className="flex w-full cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium sm:w-auto">
        <input type="checkbox" checked={rainActive} onChange={(event) => setRainActive(event.target.checked)} disabled={!surchargeEnabled} className="size-4 accent-primary" />
        Activer aussi pendant les fortes pluies
      </label>
      <Button type="button" variant="outline" disabled={savingSurcharge || loading} onClick={() => void submitSurcharge()} className="w-full sm:w-auto">
        {savingSurcharge ? "Enregistrement…" : "Enregistrer la majoration"}
      </Button>
    </section>

    {addingNeighborhood ? <section className="grid gap-2 rounded-2xl border p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
      <label className="text-xs font-semibold text-muted-foreground">Nouveau quartier
        <input value={newNeighborhood} maxLength={100} onChange={(event) => setNewNeighborhood(event.target.value)} placeholder="Nom du quartier" className={inputClass} />
      </label>
      <label className="text-xs font-semibold text-muted-foreground">Zone
        <select value={newNeighborhoodZone} onChange={(event) => setNewNeighborhoodZone(event.target.value as DeliveryZoneId)} className={inputClass}>
          {DELIVERY_ZONES.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
        </select>
      </label>
      <div className="flex gap-2">
        <Button type="button" disabled={savingNeighborhood} onClick={() => void addNeighborhood()}>{savingNeighborhood ? "Ajout…" : "Ajouter"}</Button>
        <Button type="button" variant="outline" onClick={() => { setAddingNeighborhood(false); setNewNeighborhood(""); }}>Annuler</Button>
      </div>
    </section> : <Button type="button" variant="outline" onClick={() => setAddingNeighborhood(true)} className="w-full">
      <Plus className="size-4" />Ajouter un quartier
    </Button>}

    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {loading && <p role="status" className="text-xs text-muted-foreground">Chargement des quartiers…</p>}
    {!loading && rates.length === 0 && <p className="text-xs text-amber-700">Les tarifs initiaux seront ajoutés à la base lors de l’enregistrement d’une zone. Appliquez aussi la migration de configuration initiale avant d’ouvrir les commandes aux clients.</p>}
  </AccordionSection></ManagementMenuGrid>;
}
