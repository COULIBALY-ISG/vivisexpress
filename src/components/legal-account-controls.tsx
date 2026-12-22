import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ArrowLeft, FileText, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getFneIssuerSettings, getLegalConsentStatus, recordLegalConsent, requestAccountDeletion, saveFneIssuerSettings } from "@/lib/legal.functions";

const legalConsentText = <>J’ai lu et j’accepte les <a className="font-bold text-primary underline" href="/legal?tab=mentions" target="_blank" rel="noreferrer">Mentions légales</a>, les <a className="font-bold text-primary underline" href="/legal?tab=conditions" target="_blank" rel="noreferrer">CGU/CGV</a> et la <a className="font-bold text-primary underline" href="/legal?tab=confidentialite" target="_blank" rel="noreferrer">Politique de confidentialité</a> de VIVIS EXPRESS, et consens au traitement des données nécessaires au service, y compris à l’utilisation de ma position GPS lorsqu’elle est nécessaire à une livraison active.</>;

export function LegalConsentFields({
  accepted,
  onAcceptedChange,
  marketingOptIn,
  onMarketingChange,
  error,
  idPrefix = "account-legal-consent",
}: {
  accepted: boolean;
  onAcceptedChange: (accepted: boolean) => void;
  marketingOptIn: boolean;
  onMarketingChange: (accepted: boolean) => void;
  error?: string | undefined;
  idPrefix?: string;
}) {
  const checkboxId = idPrefix;
  const errorId = `${idPrefix}-error`;
  return (
    <fieldset aria-invalid={Boolean(error)} className={`space-y-3 rounded-2xl border bg-muted/30 p-3 text-sm ${error ? "border-[#EF4444] shadow-[0_0_0_3px_rgba(239,68,68,0.15)]" : ""}`}>
      <legend className="px-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">Informations et consentement</legend>
      <label className="flex items-start gap-3 leading-5">
        <input id={checkboxId} type="checkbox" required checked={accepted} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} onChange={(event) => onAcceptedChange(event.target.checked)} className="mt-1 size-4 shrink-0 accent-primary" />
        <span className="min-w-0 flex-1">{legalConsentText}</span>
        {!accepted && <span className="vivis-required-badge">Requis</span>}
      </label>
      {error && <p id={errorId} role="alert" className="vivis-field-error">{error}</p>}
      <label className="flex items-start gap-3 leading-5 text-muted-foreground">
        <input type="checkbox" checked={marketingOptIn} onChange={(event) => onMarketingChange(event.target.checked)} className="mt-1 size-4 shrink-0 accent-primary" />
        <span>J’accepte de recevoir des offres promotionnelles et actualités de VIVIS EXPRESS par notification ou SMS <span className="font-semibold">(facultatif)</span>.</span>
      </label>
    </fieldset>
  );
}

export function LegalConsentGate({ code, role }: { code: string; role: string }) {
  const loadStatus = useServerFn(getLegalConsentStatus);
  const recordConsent = useServerFn(recordLegalConsent);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(role === "admin");
  const [accepted, setAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (role === "admin") return;
    let active = true;
    void loadStatus({ data: { code } }).then((status) => {
      if (!active) return;
      setMarketingOptIn(status.marketingOptIn);
      setOpen(status.required);
      setReady(true);
    }).catch((reason) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : "Impossible de charger les informations juridiques.");
      setOpen(true);
      setReady(true);
    });
    return () => { active = false; };
  }, [code, loadStatus, role]);

  const accept = async () => {
    if (!accepted || busy) return;
    setBusy(true);
    setError("");
    try {
      await recordConsent({ data: { code, marketingOptIn, source: "code_login" } });
      setOpen(false);
      toast.success("Votre choix a été enregistré");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer votre consentement.");
    } finally {
      setBusy(false);
    }
  };

  if (!ready || !open) return null;
  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent className="w-[min(calc(100vw-1rem),38rem)] max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:p-7" onEscapeKeyDown={(event) => event.preventDefault()} onPointerDownOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <div className="mb-2 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><ShieldCheck className="size-6" aria-hidden="true" /></div>
          <DialogTitle className="text-xl">Informations et consentement VIVIS</DialogTitle>
          <DialogDescription>Consultez les documents à jour et indiquez votre choix pour continuer à utiliser votre compte.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <label className="flex min-h-12 items-start gap-3 rounded-2xl border bg-muted/30 p-4 text-sm leading-6">
            <input type="checkbox" required checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-1 size-4 shrink-0 accent-primary" />
            <span>{legalConsentText}</span>
          </label>
          <label className="flex items-start gap-3 text-sm leading-5 text-muted-foreground">
            <input type="checkbox" checked={marketingOptIn} onChange={(event) => setMarketingOptIn(event.target.checked)} className="mt-1 size-4 shrink-0 accent-primary" />
            <span>J’accepte de recevoir des offres promotionnelles et actualités par notification ou SMS <b>(facultatif)</b>.</span>
          </label>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <Button onClick={() => void accept()} disabled={!accepted || busy} className="min-h-12 w-full">
            {busy ? "Enregistrement…" : "Continuer"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function FneIssuerSettings({ code, scope }: { code: string; scope: "vivis" | "restaurant" }) {
  const load = useServerFn(getFneIssuerSettings);
  const save = useServerFn(saveFneIssuerSettings);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void load({ data: { code, scope } }).then((settings) => {
      if (active) setEnabled(settings.enabled);
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Impossible de charger le réglage FNE.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [code, load, scope]);

  const toggle = async (nextValue: boolean) => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await save({ data: { code, scope, enabled: nextValue } });
      setEnabled(result.enabled);
      toast.success(nextValue ? "Option FNE activée" : "Option FNE désactivée");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer le réglage FNE.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <FileText className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">Facturation normalisée (FNE)</h3>
          <p className="mt-1 text-sm text-muted-foreground">Option facultative. Les factures internes restent disponibles. L’activation ne certifie pas une facture tant que l’intégration officielle DGI n’est pas configurée.</p>
        </div>
        <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm font-semibold">
          <input aria-label="Activer l’option FNE" type="checkbox" checked={enabled} disabled={loading || saving} onChange={(event) => void toggle(event.target.checked)} className="size-4 accent-primary" />
          {enabled ? "Activée" : "Désactivée"}
        </label>
      </div>
      {enabled && <p className="mt-3 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">Configuration DGI requise avant toute émission certifiée. Les factures émises jusque-là sont des factures internes, sans numéro ni QR FNE.</p>}
      {loading && <p className="mt-2 text-xs text-muted-foreground">Chargement du réglage…</p>}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}

export function LegalAccountControls({ code, onDeleted }: { code: string; onDeleted: () => void }) {
  const loadConsent = useServerFn(getLegalConsentStatus);
  const recordConsent = useServerFn(recordLegalConsent);
  const removeAccount = useServerFn(requestAccountDeletion);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [marketingLoading, setMarketingLoading] = useState(true);
  const [marketingSaving, setMarketingSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void loadConsent({ data: { code } }).then((status) => {
      if (active) setMarketingOptIn(status.marketingOptIn);
    }).catch(() => {}).finally(() => { if (active) setMarketingLoading(false); });
    return () => { active = false; };
  }, [code, loadConsent]);

  const saveMarketingPreference = async (nextValue: boolean) => {
    setMarketingSaving(true);
    try {
      await recordConsent({ data: { code, marketingOptIn: nextValue, source: "account_settings" } });
      setMarketingOptIn(nextValue);
      toast.success(nextValue ? "Offres VIVIS activées" : "Offres VIVIS désactivées");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Impossible d’enregistrer ce choix.");
    } finally {
      setMarketingSaving(false);
    }
  };

  const submit = async () => {
    if (confirmation !== "SUPPRIMER" || busy) return;
    setBusy(true);
    setError("");
    try {
      await removeAccount({ data: { code, confirmation: "SUPPRIMER" } });
      toast.success("Votre compte a été désactivé et vos données de profil anonymisées");
      setOpen(false);
      onDeleted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de supprimer le compte.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="space-y-3 rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
        <h3 className="font-semibold">Informations légales et données personnelles</h3>
        <a href="/legal" className="flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"><FileText className="size-4" aria-hidden="true" />Mentions légales, confidentialité et CGU/CGV</a>
        <label className="flex min-h-11 items-center gap-3 border-t pt-3 text-sm">
          <input type="checkbox" checked={marketingOptIn} disabled={marketingLoading || marketingSaving} onChange={(event) => void saveMarketingPreference(event.target.checked)} className="size-4 shrink-0 accent-primary" />
          <span className="flex-1">Recevoir les offres et actualités VIVIS <span className="text-muted-foreground">(facultatif)</span></span>
          {marketingSaving && <span role="status" className="text-xs text-muted-foreground">Enregistrement…</span>}
        </label>
        <Button type="button" variant="outline" onClick={() => { setConfirmation(""); setError(""); setOpen(true); }} className="min-h-11 w-full justify-start border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive">
          <Trash2 className="size-4" aria-hidden="true" />Supprimer mon compte et mes données
        </Button>
      </section>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[min(calc(100vw-1rem),34rem)] rounded-3xl p-5 sm:p-7">
          <DialogHeader>
            <div className="mb-2 grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive"><AlertTriangle className="size-6" aria-hidden="true" /></div>
            <DialogTitle>Supprimer le compte ?</DialogTitle>
            <DialogDescription>Le compte sera désactivé et les données personnelles du profil anonymisées. Les commandes, justificatifs comptables, factures et écritures de reversement seront conservés dans la mesure nécessaire à leur suivi et aux obligations applicables. Cette action est définitive.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm font-semibold">Tapez SUPPRIMER pour confirmer
            <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)} className="min-h-11">Annuler</Button>
            <Button type="button" disabled={busy || confirmation !== "SUPPRIMER"} onClick={() => void submit()} className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90">{busy ? "Suppression…" : "Confirmer la suppression"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PublicAccountDeletionPage() {
  const removeAccount = useServerFn(requestAccountDeletion);
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || confirmation !== "SUPPRIMER") return;
    setBusy(true);
    setError("");
    try {
      await removeAccount({ data: { code, confirmation: "SUPPRIMER" } });
      setDone(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "La demande de suppression n’a pas abouti.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:py-14">
      <section className="mx-auto max-w-xl rounded-3xl border bg-card p-5 shadow-soft sm:p-8">
        <Button
          type="button"
          variant="outline"
          className="mb-5 min-h-11 rounded-full px-4"
          onClick={() => {
            if (window.history.length > 1) window.history.back();
            else window.location.assign("/");
          }}
        >
          <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
          Retour
        </Button>
        <div className="mb-4 grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive"><Trash2 className="size-6" aria-hidden="true" /></div>
        <h1 className="text-2xl font-extrabold">Suppression du compte VIVIS</h1>
        {done ? (
          <p role="status" className="mt-4 rounded-2xl bg-success/10 p-4 text-sm leading-6">Votre compte a été désactivé et les données personnelles du profil anonymisées. Les documents comptables et les historiques requis sont conservés sans les informations personnelles du profil lorsque cela est possible.</p>
        ) : (
          <>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Saisissez votre code VIVIS et tapez SUPPRIMER. Les commandes, factures, paiements et reversements déjà enregistrés ne sont pas effacés ; les données personnelles du profil sont anonymisées ou supprimées selon leur usage.</p>
            <form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">Code VIVIS
                <input required maxLength={64} value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 font-mono font-normal uppercase" />
              </label>
              <label className="block text-sm font-semibold">Tapez SUPPRIMER pour confirmer
                <input required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
              </label>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={busy || confirmation !== "SUPPRIMER"} className="min-h-12 w-full bg-destructive text-destructive-foreground hover:bg-destructive/90">{busy ? "Suppression en cours…" : "Supprimer définitivement mon compte"}</Button>
            </form>
          </>
        )}
        <a href="/legal?tab=confidentialite" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline-offset-4 hover:underline">Politique de confidentialité</a>
      </section>
    </main>
  );
}
