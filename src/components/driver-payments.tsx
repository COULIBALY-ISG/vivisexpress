import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, CircleDollarSign, RefreshCw, Save, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { listDriverPaymentProfiles, listDriverPayouts, recordDriverPayout, saveDriverPaymentPreferences, type DriverPaymentProfile } from "@/lib/admin-operations.functions";
import type { WalletSummary } from "@/lib/wallets";
import type { Database } from "@/integrations/supabase/types";
import { fcfa } from "@/lib/vivis";
import { AccordionSection, ManagementMenuGrid } from "@/components/accordion-section";

type Payout = Database["public"]["Tables"]["driver_payouts"]["Row"];
const today = () => new Date().toISOString().slice(0, 10);
const frequencyLabel: Record<DriverPaymentProfile["paymentFrequency"], string> = { jour: "Par jour", semaine: "Par semaine", mois: "Par mois", autre: "Autre période" };

export function DriverPayments({ code, summary, refreshSummary }: { code: string; summary: WalletSummary | null; refreshSummary: () => Promise<void> }) {
  const loadProfiles = useServerFn(listDriverPaymentProfiles);
  const loadPayouts = useServerFn(listDriverPayouts);
  const savePreferencesFn = useServerFn(saveDriverPaymentPreferences);
  const recordPayoutFn = useServerFn(recordDriverPayout);
  const [profiles, setProfiles] = useState<DriverPaymentProfile[]>([]);
  const [selectedCode, setSelectedCode] = useState("");
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [method, setMethod] = useState<DriverPaymentProfile["paymentMethod"]>("wave");
  const [frequency, setFrequency] = useState<DriverPaymentProfile["paymentFrequency"]>("semaine");
  const [otherLabel, setOtherLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [periodStart, setPeriodStart] = useState(today());
  const [periodEnd, setPeriodEnd] = useState(today());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = useMemo(() => profiles.find((profile) => profile.code === selectedCode) ?? null, [profiles, selectedCode]);
  const balance = summary?.drivers.find((driver) => driver.code === selectedCode)?.earnings ?? 0;
  const refreshProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await loadProfiles({ data: { code } });
      setProfiles(rows);
      setSelectedCode((current) => current && rows.some((row) => row.code === current) ? current : rows[0]?.code ?? "");
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de charger les livreurs."); }
    finally { setLoading(false); }
  }, [code, loadProfiles]);
  useEffect(() => { void refreshProfiles(); }, [refreshProfiles]);
  useEffect(() => {
    if (!selected) { setPayouts([]); return; }
    setMethod(selected.paymentMethod);
    setFrequency(selected.paymentFrequency);
    setOtherLabel(selected.paymentOtherLabel ?? "");
    let active = true;
    void loadPayouts({ data: { code, driverCode: selected.code } }).then((rows) => { if (active) setPayouts(rows); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Impossible de charger les paiements."); });
    return () => { active = false; };
  }, [code, loadPayouts, selected]);
  const savePreferences = async () => {
    if (!selected) return;
    setBusy(true); setError("");
    try {
      await savePreferencesFn({ data: { code, driverCode: selected.code, paymentMethod: method, paymentFrequency: frequency, paymentOtherLabel: frequency === "autre" ? otherLabel : null } });
      await refreshProfiles();
      toast.success("Mode et fréquence enregistrés sur la fiche livreur");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Enregistrement impossible."); }
    finally { setBusy(false); }
  };
  const recordPayout = async () => {
    if (!selected) return;
    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0 || numericAmount > balance) { setError("Le montant doit être positif et ne pas dépasser le solde disponible."); return; }
    setBusy(true); setError("");
    try {
      await recordPayoutFn({ data: {
        code, driverCode: selected.code, amount: numericAmount, paymentMethod: method, frequency,
        periodLabel: frequency === "autre" ? otherLabel.trim() : null,
        periodStart, periodEnd, reference: reference.trim() || null, note: note.trim() || null,
      } });
      setAmount(""); setReference(""); setNote("");
      setPayouts(await loadPayouts({ data: { code, driverCode: selected.code } }));
      await refreshSummary();
      toast.success(`Paiement de ${fcfa(numericAmount)} enregistré`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Enregistrement du paiement impossible."); }
    finally { setBusy(false); }
  };
  const input = "mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm";

  return <ManagementMenuGrid><AccordionSection title="Paiement des livreurs" leading={<Wallet className="size-4" />} managementTone="payments" contentClassName="space-y-4">
    <div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Choisissez le moyen et la fréquence, puis enregistrez chaque versement. Le solde est débité automatiquement.</p><Button size="icon" variant="ghost" aria-label="Actualiser les livreurs" disabled={loading} onClick={() => void refreshProfiles()}><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></Button></div>
    {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
    <label className="block text-xs font-semibold text-muted-foreground">Livreur<select aria-label="Livreur à payer" value={selectedCode} onChange={(event) => setSelectedCode(event.target.value)} className={input}><option value="">Choisir un livreur</option>{profiles.map((profile) => <option key={profile.code} value={profile.code}>{profile.name} · {profile.code}{profile.active ? "" : " · inactif"}</option>)}</select></label>
    {!loading && profiles.length === 0 && <p className="text-sm text-muted-foreground">Aucun livreur enregistré.</p>}
    {selected && <>
      <div className="rounded-xl bg-primary/5 p-3"><div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><CircleDollarSign className="size-4" />Solde disponible</div><p className="mt-1 text-2xl font-extrabold text-primary">{fcfa(balance)}</p><p className="text-xs text-muted-foreground">{selected.affiliation === "vivis" ? "Livreur VIVIS" : "Livreur indépendant"}{selected.vehicleType ? ` · ${selected.vehicleType}` : ""}</p></div>
      <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
         <label className="text-xs font-semibold text-muted-foreground">Mode de paiement<select aria-label="Mode de versement" value={method} onChange={(event) => setMethod(event.target.value as typeof method)} className={input}><option value="wave">Wave</option><option value="orange_money">Orange Money</option><option value="especes">Espèces</option></select></label>
        <label className="text-xs font-semibold text-muted-foreground">Fréquence habituelle<select aria-label="Fréquence habituelle de paiement" value={frequency} onChange={(event) => setFrequency(event.target.value as typeof frequency)} className={input}><option value="jour">Par jour</option><option value="semaine">Par semaine</option><option value="mois">Par mois</option><option value="autre">Autre</option></select></label>
        {frequency === "autre" && <label className="text-xs font-semibold text-muted-foreground sm:col-span-2">Période personnalisée<input aria-label="Période personnalisée" maxLength={80} value={otherLabel} onChange={(event) => setOtherLabel(event.target.value)} className={input} placeholder="Ex. tous les quinze jours" /></label>}
        <Button variant="outline" disabled={busy} onClick={() => void savePreferences()} className="sm:col-span-2"><Save className="size-4" />Enregistrer les préférences sur sa fiche</Button>
      </div>
      <div className="space-y-3 rounded-xl border p-3">
        <h3 className="font-bold">Enregistrer un versement</h3>
        <label className="block text-xs font-semibold text-muted-foreground">Montant en F CFA<input aria-label="Montant payé au livreur" type="number" min="1" max={balance} step="1" value={amount} onChange={(event) => setAmount(event.target.value)} className={input} placeholder={`Solde : ${balance}`} /></label>
        <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold text-muted-foreground">Début de la période<input aria-label="Début de la période payée" type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} className={input} /></label><label className="text-xs font-semibold text-muted-foreground">Fin de la période<input aria-label="Fin de la période payée" type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} className={input} /></label></div>
        <label className="block text-xs font-semibold text-muted-foreground">Référence Wave (facultatif)<input maxLength={120} value={reference} onChange={(event) => setReference(event.target.value)} className={input} /></label>
        <label className="block text-xs font-semibold text-muted-foreground">Note (facultatif)<input maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} className={input} /></label>
        <Button disabled={busy || !selected || !amount || (frequency === "autre" && !otherLabel.trim())} onClick={() => void recordPayout()} className="w-full"><CalendarDays className="size-4" />{busy ? "Enregistrement…" : `Confirmer le paiement · ${method === "wave" ? "Wave" : "Espèces"} · ${frequencyLabel[frequency]}`}</Button>
      </div>
      <div className="space-y-2 border-t pt-3"><h3 className="font-bold">Versements enregistrés</h3>
        {payouts.length === 0 && <p className="text-sm text-muted-foreground">Aucun paiement enregistré pour ce livreur.</p>}
        {payouts.map((payout) => <article key={payout.id} className="rounded-xl bg-muted p-3 text-sm"><div className="flex justify-between gap-2"><b>{fcfa(payout.amount)}</b><b>{payout.payment_method === "wave" ? "Wave" : "Espèces"}</b></div><p className="mt-1 text-xs text-muted-foreground">{new Date(payout.paid_at).toLocaleString("fr-FR")} · {frequencyLabel[payout.frequency as DriverPaymentProfile["paymentFrequency"]] ?? payout.frequency}</p><p className="text-xs text-muted-foreground">Période : {new Date(`${payout.period_start}T00:00:00`).toLocaleDateString("fr-FR")} – {new Date(`${payout.period_end}T00:00:00`).toLocaleDateString("fr-FR")}{payout.period_label ? ` · ${payout.period_label}` : ""}</p>{payout.reference && <p className="text-xs">Référence : {payout.reference}</p>}{payout.note && <p className="text-xs">{payout.note}</p>}</article>)}
      </div>
    </>}
  </AccordionSection></ManagementMenuGrid>;
}
