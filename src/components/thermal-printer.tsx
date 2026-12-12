import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bluetooth, CheckCircle2, CircleAlert, LoaderCircle, Printer, Usb } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  connectBluetoothPrinter,
  connectUsbPrinter,
  createRestaurantReceipt,
  isDirectPrinterConnected,
  isDirectPrinterSupported,
  printToConnectedPrinter,
  printViaSystem,
  readLocalPrinterPreferences,
  saveLocalPrinterPreferences,
  type LocalPrinterPreferences,
  type PrinterConnectionType,
  type RestaurantReceipt,
  type SharedPrinterPreferences,
  type ThermalPaperWidth,
} from "@/lib/thermal-printer";
import { getRestaurantOrderDetails } from "@/lib/restaurant.functions";
import { getThermalPrinterSettings, saveThermalPrinterSettings } from "@/lib/thermal-printer.functions";

const defaultShared: SharedPrinterPreferences = { paperWidth: "58mm", autoPrint: false };

function SampleReceipt({ width }: { width: ThermalPaperWidth }) {
  return (
    <div className={`mx-auto rounded-sm border-x border-dashed border-stone-400 bg-white p-3 font-mono text-[11px] leading-4 text-stone-900 shadow-inner ${width === "80mm" ? "max-w-[330px]" : "max-w-[245px]"}`}>
      <p className="text-center font-bold">VIVIS EXPRESS</p>
      <p className="text-center font-bold">Mon restaurant · Korhogo</p>
      <div className="my-2 border-t border-dashed border-stone-500" />
      <p>Commande : REST-TEST</p>
      <p>Client : Client de test (Koko)</p>
      <div className="my-2 border-t border-dashed border-stone-500" />
      <p className="flex justify-between gap-2"><span>2x Attiéké poisson</span><span>4 000 F</span></p>
      <p className="flex justify-between gap-2"><span>Livraison</span><span>500 F</span></p>
      <div className="my-2 border-t border-dashed border-stone-500" />
      <p className="flex justify-between gap-2 text-xs font-bold"><span>TOTAL COMMANDE</span><span>4 500 F</span></p>
      <p className="mt-2 text-center">Merci de votre confiance !</p>
    </div>
  );
}

export function ThermalPrinterSettings({ code, scope }: { code: string; scope: "vivis" | "restaurant" }) {
  const loadSettings = useServerFn(getThermalPrinterSettings);
  const saveSettings = useServerFn(saveThermalPrinterSettings);
  const [local, setLocal] = useState<LocalPrinterPreferences>({ connectionType: "system", deviceName: null, deviceId: null });
  const [shared, setShared] = useState<SharedPrinterPreferences>(defaultShared);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const title = scope === "vivis" ? "Impression · réglages par défaut VIVIS" : "Imprimante thermique";

  useEffect(() => {
    setLocal(readLocalPrinterPreferences(code));
    let active = true;
    setLoading(true);
    void loadSettings({ data: { code, scope } })
      .then((settings) => { if (active) setShared(settings); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Réglages d’impression indisponibles."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [code, scope]);

  useEffect(() => {
    const syncConnection = () => setConnected(isDirectPrinterConnected(local.connectionType));
    syncConnection();
    const timer = window.setInterval(syncConnection, 1500);
    return () => window.clearInterval(timer);
  }, [local.connectionType]);

  const updateLocal = (next: LocalPrinterPreferences) => {
    setLocal(next);
    saveLocalPrinterPreferences(code, next);
  };

  const connect = async () => {
    setBusy(true);
    setError("");
    try {
      if (local.connectionType === "bluetooth") {
        const device = await connectBluetoothPrinter();
        updateLocal({ ...local, deviceId: device.deviceId, deviceName: device.deviceName });
        toast.success(`Imprimante connectée : ${device.deviceName}`);
      } else if (local.connectionType === "usb") {
        const device = await connectUsbPrinter();
        updateLocal({ ...local, deviceName: device.deviceName, deviceId: null, vendorId: device.vendorId, productId: device.productId });
        toast.success(`Imprimante connectée : ${device.deviceName}`);
      }
      setConnected(true);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Connexion à l’imprimante impossible.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const persist = async () => {
    setBusy(true);
    setError("");
    try {
      const autoPrint = local.connectionType !== "system" && isDirectPrinterSupported(local.connectionType) && shared.autoPrint;
      const saved = await saveSettings({ data: { code, scope, paperWidth: shared.paperWidth, autoPrint } });
      setShared(saved);
      toast.success("Réglages d’impression enregistrés");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Impossible d’enregistrer les réglages.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const printTest = async () => {
    const receipt: RestaurantReceipt = {
      reference: "REST-TEST",
      restaurantName: scope === "restaurant" ? "Mon restaurant" : "VIVIS EXPRESS · Test imprimante",
      restaurantAddress: "Korhogo",
      clientName: "Client de test",
      neighborhood: "Koko",
      createdAt: new Date().toISOString(),
      items: [{ name: "Attiéké poisson", quantity: 2, unitPrice: 2000 }],
      goods: 4000,
      deliveryFee: 500,
      paymentLabel: "Wave",
      paymentStatus: "PAYÉ",
    };
    setBusy(true);
    try {
      if (local.connectionType !== "system" && isDirectPrinterConnected(local.connectionType)) {
        const device = await printToConnectedPrinter(receipt, shared.paperWidth, local.connectionType);
        toast.success(`Ticket test envoyé à ${device}`);
      } else {
        const printWindow = window.open("", "_blank");
        if (!printWindow) throw new Error("Autorisez les fenêtres d’impression dans votre navigateur, puis réessayez.");
        printWindow.opener = null;
        printViaSystem(printWindow, receipt, shared.paperWidth);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Impression test impossible.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const connectionTypes: { id: PrinterConnectionType; label: string; icon: typeof Printer }[] = [
    { id: "bluetooth", label: "Bluetooth BLE", icon: Bluetooth },
    { id: "usb", label: "USB", icon: Usb },
    { id: "system", label: "Système", icon: Printer },
  ];

  return (
    <section className="mt-4 rounded-3xl border bg-card p-4 shadow-sm sm:p-5" aria-labelledby={`printer-title-${scope}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Printer className="size-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1"><h2 id={`printer-title-${scope}`} className="font-bold">{title}</h2><p className="mt-1 text-sm text-muted-foreground">Tickets de commande · préférences partagées, appareil mémorisé sur cet appareil.</p></div>
      </div>

      {error && <p role="alert" className="mt-3 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {loading ? <p role="status" className="mt-4 text-sm text-muted-foreground">Chargement des réglages…</p> : (
        <div className="mt-4 space-y-4">
          <div>
            <p className="mb-2 text-sm font-semibold">Type de connexion</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {connectionTypes.map(({ id, label, icon: Icon }) => {
                const supported = id === "system" || isDirectPrinterSupported(id);
                return <button key={id} type="button" aria-pressed={local.connectionType === id} onClick={() => { updateLocal({ ...local, connectionType: id }); if (id === "system") setShared((current) => ({ ...current, autoPrint: false })); }} className={`flex min-h-11 items-center justify-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors ${local.connectionType === id ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-secondary"}`}>
                  <Icon className="size-4" aria-hidden="true" />{label}{id !== "system" && !supported ? <span className="sr-only">non disponible dans ce navigateur</span> : null}
                </button>;
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold">Largeur du papier</p>
            <div className="grid grid-cols-2 gap-2">
              {(["58mm", "80mm"] as const).map((width) => <button key={width} type="button" aria-pressed={shared.paperWidth === width} onClick={() => setShared((current) => ({ ...current, paperWidth: width }))} className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${shared.paperWidth === width ? "border-primary bg-primary/10 text-primary" : "bg-background hover:bg-secondary"}`}>{width === "58mm" ? "58 mm · standard" : "80 mm"}</button>)}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-secondary/30 p-3">
            <div className="flex min-w-0 items-center gap-2">
              {connected ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" /> : <CircleAlert className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{local.deviceName ?? "Aucun appareil direct connecté"}</p><p className={`text-xs ${connected ? "text-success" : "text-muted-foreground"}`}>{connected ? "Connectée" : local.deviceName ? "Enregistrée sur cet appareil · déconnectée" : "Le mode système reste disponible"}</p></div>
            </div>
            {local.connectionType !== "system" && <Button type="button" variant="outline" disabled={busy || !isDirectPrinterSupported(local.connectionType)} onClick={() => void connect()} className="min-h-11 shrink-0 rounded-full px-4">{busy ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <Printer className="mr-2 size-4" />}{busy ? "Connexion…" : "Rechercher"}</Button>}
          </div>

          <label className={`flex items-start gap-3 rounded-2xl border p-3 ${local.connectionType === "system" ? "opacity-70" : ""}`}>
            <input type="checkbox" checked={shared.autoPrint && local.connectionType !== "system" && isDirectPrinterSupported(local.connectionType)} disabled={local.connectionType === "system" || !isDirectPrinterSupported(local.connectionType)} onChange={(event) => setShared((current) => ({ ...current, autoPrint: event.target.checked }))} className="mt-1 size-4 accent-primary" />
            <span><span className="block text-sm font-semibold">Impression automatique à l’acceptation</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">Fonctionne seulement si l’imprimante directe est déjà connectée, l’application ouverte et le navigateur compatible. La commande reste acceptée si l’impression échoue.</span></span>
          </label>

          <div className="rounded-2xl bg-secondary/30 p-3">
            <p className="mb-3 text-sm font-semibold">Aperçu du ticket ({shared.paperWidth})</p>
            <SampleReceipt width={shared.paperWidth} />
          </div>

          {scope === "restaurant" && <p className="text-xs leading-5 text-muted-foreground">Bluetooth direct : imprimantes BLE compatibles exposant le service 18F0 et la caractéristique d’écriture 2AF1, dans un navigateur compatible. Les imprimantes Bluetooth classique SPP ne sont pas prises en charge par le navigateur. Sur iPhone, utilisez le mode Système / AirPrint.</p>}
          {scope === "vivis" && <p className="text-xs leading-5 text-muted-foreground">Ces valeurs sont les réglages par défaut. Chaque restaurant peut ensuite définir ses propres préférences. Les appareils Bluetooth/USB restent mémorisés localement.</p>}

          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" disabled={busy} variant="outline" onClick={() => void printTest()} className="min-h-12 rounded-full"><Printer className="mr-2 size-4" />Imprimer un ticket test</Button>
            <Button type="button" disabled={busy} onClick={() => void persist()} className="min-h-12 rounded-full">{busy ? "Enregistrement…" : "Enregistrer les réglages"}</Button>
          </div>
          {shared.inherited && <p className="text-xs text-muted-foreground">Les réglages de largeur et d’impression automatique héritent actuellement des valeurs VIVIS.</p>}
        </div>
      )}
    </section>
  );
}

export function ThermalTicketButton({ code, orderId, compact = false }: { code: string; orderId: string; compact?: boolean }) {
  const loadDetails = useServerFn(getRestaurantOrderDetails);
  const loadSettings = useServerFn(getThermalPrinterSettings);
  const [busy, setBusy] = useState(false);

  const print = async () => {
    const local = readLocalPrinterPreferences(code);
    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.opener = null;
      printWindow.document.write("<!doctype html><html lang=fr><meta charset=utf-8><title>Ticket VIVIS</title><body style='font:16px system-ui;padding:24px'>Préparation du ticket…</body></html>");
      printWindow.document.close();
    }
    setBusy(true);
    try {
      const [details, settings] = await Promise.all([
        loadDetails({ data: { code, orderId } }),
        loadSettings({ data: { code, scope: "restaurant" } }),
      ]);
      const receipt: RestaurantReceipt = createRestaurantReceipt(details);
      if (local.connectionType !== "system" && isDirectPrinterConnected(local.connectionType)) {
        try {
          const device = await printToConnectedPrinter(receipt, settings.paperWidth, local.connectionType);
          printWindow?.close();
          toast.success(`Ticket envoyé à ${device}`);
          return;
        } catch {
          if (!printWindow) throw new Error("Impression directe échouée. Autorisez la fenêtre d’impression système pour réessayer.");
          printViaSystem(printWindow, receipt, settings.paperWidth);
          toast.warning("Impression directe échouée : ouverture de l’impression système.");
          return;
        }
      }
      if (!printWindow) throw new Error("Autorisez les fenêtres d’impression dans votre navigateur, puis réessayez.");
      printViaSystem(printWindow, receipt, settings.paperWidth);
    } catch (reason) {
      printWindow?.close();
      toast.error(reason instanceof Error ? reason.message : "Impossible d’imprimer le ticket.");
    } finally {
      setBusy(false);
    }
  };

  return <Button type="button" variant="outline" aria-label={compact ? "Imprimer le ticket de cette commande" : undefined} disabled={busy} onClick={() => void print()} className={`min-h-11 rounded-full px-4 ${compact ? "text-xs" : ""}`}><Printer className="mr-2 size-4" />{busy ? "Préparation…" : compact ? "Ticket" : "Imprimer le ticket"}</Button>;
}
