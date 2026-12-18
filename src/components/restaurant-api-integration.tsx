import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronRight, Clipboard, Eye, EyeOff, KeyRound, LoaderCircle, PlugZap, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getRestaurantExternalApiConfig, saveRestaurantExternalApiConfig } from "@/lib/external-api.functions";

type ApiConfig = {
  enabled: boolean;
  dispatchMode: "auto" | "manual";
  webhookUrl: string;
  hasKey: boolean;
  keyPrefix: string;
  endpointUrl: string;
};

const DEFAULT_CELO_CALLBACK_URL = "https://wbnxpgcmfgiwjbquinvk.supabase.co/functions/v1/vivis-status-callback";

export function RestaurantApiIntegration({ admin, restaurantId, restaurantName }: {
  admin: string;
  restaurantId: string;
  restaurantName: string;
}) {
  const load = useServerFn(getRestaurantExternalApiConfig);
  const save = useServerFn(saveRestaurantExternalApiConfig);
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<ApiConfig | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [dispatchMode, setDispatchMode] = useState<"auto" | "manual">("auto");
  const [webhookUrl, setWebhookUrl] = useState(import.meta.env.PROD ? DEFAULT_CELO_CALLBACK_URL : "");
  const [newApiKey, setNewApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const configKey = `${admin}:${restaurantId}`;
  const activeRequest = useRef(0);
  const loadedConfigKey = useRef<string | null>(null);
  const currentConfigKey = useRef(configKey);

  useEffect(() => {
    if (currentConfigKey.current !== configKey) {
      currentConfigKey.current = configKey;
      loadedConfigKey.current = null;
    }
    if (!open || loadedConfigKey.current === configKey) return;

    const requestId = ++activeRequest.current;
    setConfig(null);
    setEnabled(false);
    setDispatchMode("auto");
    setWebhookUrl(import.meta.env.PROD ? DEFAULT_CELO_CALLBACK_URL : "");
    setNewApiKey("");
    setShowKey(false);
    setError("");
    setLoading(true);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error("Le chargement prend trop de temps. Vérifiez la connexion puis réessayez.")),
        20_000,
      );
    });

    void Promise.race([load({ data: { code: admin, restaurantId } }), timeout])
      .then((result) => {
        if (activeRequest.current !== requestId) return;
        loadedConfigKey.current = configKey;
        setConfig(result);
        setEnabled(result.enabled);
        setDispatchMode(result.dispatchMode);
        setWebhookUrl(result.webhookUrl || (import.meta.env.PROD ? DEFAULT_CELO_CALLBACK_URL : ""));
      })
      .catch((reason) => {
        if (activeRequest.current === requestId) {
          setError(reason instanceof Error ? reason.message : "Chargement de l’intégration impossible.");
        }
      })
      .finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
        if (activeRequest.current === requestId) setLoading(false);
      });

    return () => {
      if (activeRequest.current === requestId) activeRequest.current += 1;
    };
  }, [admin, configKey, load, loadAttempt, open, restaurantId]);

  const persist = async (rotateKey = false) => {
    setSaving(true);
    setError("");
    try {
      const result = await save({ data: {
        code: admin,
        restaurantId,
        enabled,
        dispatchMode,
        webhookUrl,
        rotateKey,
      } });
      setConfig(result);
      setEnabled(result.enabled);
      setDispatchMode(result.dispatchMode);
      setWebhookUrl(result.webhookUrl);
      setNewApiKey(result.newApiKey ?? "");
      setShowKey(Boolean(result.newApiKey));
      if (result.newApiKey) toast.success("Clé API créée. Copiez-la maintenant : elle ne sera plus consultable ensuite.");
      else toast.success("Configuration API enregistrée.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const copy = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(message);
    } catch {
      toast.error("Copie impossible sur cet appareil.");
    }
  };

  const rotate = () => {
    if (!window.confirm(`Régénérer la clé API de ${restaurantName} ? L’ancienne clé cessera immédiatement de fonctionner.`)) return;
    setNewApiKey("");
    void persist(true);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <section className="rounded-2xl border border-border bg-background/70 p-2">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left transition hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><PlugZap aria-hidden="true" className="size-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">Interconnexion API & livraison externe</span>
            <span className="block text-xs text-muted-foreground">{config?.enabled ? "Activée · Gérer les réglages" : "Configurer la réception de commandes API"}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        </button>
      </section>

      <DialogContent className="max-h-[92dvh] w-[min(calc(100vw-1rem),44rem)] max-w-[44rem] overflow-y-auto rounded-3xl border border-border bg-background p-4 sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Interconnexion API & livraison externe</DialogTitle>
          <DialogDescription>Configurer la réception des commandes et les retours de statut.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 border-t border-border pt-4">
          {loading && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Chargement…</p>}
          {!loading && config && <>
            <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold">
              <span>Activer la réception de commandes externes via API</span>
              <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="size-5 shrink-0 accent-primary" />
            </label>

            {enabled && <>
              <div className="space-y-2 rounded-xl bg-muted/50 p-3">
                <p className="text-sm font-bold">URL de réception VIVIS</p>
                <div className="flex gap-2">
                  <input readOnly value={config.endpointUrl} aria-label="URL de réception API" className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-xs" />
                  <button type="button" onClick={() => void copy(config.endpointUrl, "URL copiée")} aria-label="Copier l’URL de réception" className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-border bg-card"><Clipboard aria-hidden="true" className="size-4" /></button>
                </div>
              </div>

              <div className="space-y-2 rounded-xl bg-muted/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">Clé API du commerce</p>
                  {config.hasKey && <button type="button" onClick={rotate} disabled={saving} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold disabled:opacity-50"><RotateCcw aria-hidden="true" className="size-3.5" />Régénérer</button>}
                </div>
                {newApiKey ? <>
                  <div className="flex gap-2">
                    <input readOnly type={showKey ? "text" : "password"} value={newApiKey} aria-label="Nouvelle clé API, affichée une seule fois" className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 font-mono text-xs" />
                    <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? "Masquer la clé" : "Afficher la clé"} className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-border bg-card">{showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
                    <button type="button" onClick={() => void copy(newApiKey, "Clé API copiée")} aria-label="Copier la clé API" className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-border bg-card"><Clipboard className="size-4" /></button>
                  </div>
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">Copiez et enregistrez cette clé côté serveur du partenaire. VIVIS ne conserve que son empreinte et ne pourra pas l’afficher de nouveau.</p>
                </> : <div className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 font-mono text-xs text-muted-foreground"><KeyRound className="size-4 shrink-0" />{config.hasKey ? `${config.keyPrefix}••••••••••••` : "Une clé sera créée à l’activation"}</div>}
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-bold">Mode d’attribution des livreurs</legend>
                <label className={`block cursor-pointer rounded-xl border p-3 ${dispatchMode === "auto" ? "border-primary bg-primary/5" : "border-border bg-card"}`}>
                  <span className="flex items-center gap-2 text-sm font-semibold"><input type="radio" name={`dispatch-${restaurantId}`} checked={dispatchMode === "auto"} onChange={() => setDispatchMode("auto")} />Recherche automatique immédiate</span>
                  <span className="mt-1 block pl-6 text-xs text-muted-foreground">À la réception, les livreurs disponibles reçoivent l’alerte.</span>
                </label>
                <label className={`block cursor-pointer rounded-xl border p-3 ${dispatchMode === "manual" ? "border-primary bg-primary/5" : "border-border bg-card"}`}>
                  <span className="flex items-center gap-2 text-sm font-semibold"><input type="radio" name={`dispatch-${restaurantId}`} checked={dispatchMode === "manual"} onChange={() => setDispatchMode("manual")} />Supervision manuelle</span>
                  <span className="mt-1 block pl-6 text-xs text-muted-foreground">La commande apparaît dans « À attribuer » sans alerte aux livreurs avant l’action de l’admin.</span>
                </label>
              </fieldset>

              <label className="block space-y-1.5 text-sm font-semibold">
                URL de retour · Webhook de statut · Facultatif
                <input type="url" inputMode="url" value={webhookUrl} onChange={(event) => setWebhookUrl(event.target.value)} placeholder="https://votre-serveur.example/webhooks/vivis" maxLength={500} className="min-h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal" />
                <span className="block text-xs font-normal text-muted-foreground">Les événements sont signés et renvoyés avec reprise en cas d’échec. Utilisez une URL HTTPS publique.</span>
              </label>
            </>}

            <button type="button" onClick={() => void persist()} disabled={saving} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-60">
              {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}
              {saving ? "Enregistrement…" : "Enregistrer la configuration API"}
            </button>
          </>}
          {!loading && !config && error && <button type="button" onClick={() => { setError(""); setLoadAttempt((attempt) => attempt + 1); }} className="min-h-10 rounded-full border border-border bg-card px-4 text-sm font-semibold">Réessayer</button>}
          {error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
