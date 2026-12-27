import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, BellRing, Bike, Clock3, MapPin, Phone, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  getPickupReassignmentCandidates, liftDriverPickupSuspension, listPickupAlerts, listPickupDiscipline,
  reassignPickupOrder, reportPickupDelay,
} from "@/lib/pickup-supervision.functions";

type PickupAudience = "driver" | "restaurant" | "plain";

function pickupElapsed(readyAt: string | null | undefined, now: number) {
  const start = readyAt ? Date.parse(readyAt) : Number.NaN;
  return Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 1000)) : 0;
}

function pickupClock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function pickupTone(seconds: number) {
  if (seconds >= 8 * 60) return "border-red-300 bg-red-50 text-red-800 motion-safe:animate-pulse";
  if (seconds >= 5 * 60) return "border-amber-300 bg-amber-50 text-amber-800";
  return "border-emerald-300 bg-emerald-50 text-emerald-800";
}

function ringUrgentAlarm() {
  try {
    const AudioContextClass = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "square";
    oscillator.frequency.value = 920;
    gain.gain.setValueAtTime(0.07, context.currentTime);
    gain.gain.setValueAtTime(0.001, context.currentTime + 0.38);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.4);
    oscillator.onended = () => void context.close();
  } catch { /* Push sound and the visible alert remain available when audio is blocked. */ }
}

export function PickupWaitTimer({
  readyAt,
  pickedUpAt,
  reportedAt,
  orderId,
  reference,
  code,
  audience = "plain",
}: {
  readyAt: string | null | undefined;
  pickedUpAt?: string | null | undefined;
  reportedAt?: string | null;
  orderId?: string | undefined;
  reference?: string;
  code?: string;
  audience?: PickupAudience;
}) {
  const [now, setNow] = useState(() => Date.now());
  const report = useServerFn(reportPickupDelay);
  const [reporting, setReporting] = useState(false);
  const [reportSent, setReportSent] = useState(Boolean(reportedAt));
  const elapsed = pickupElapsed(readyAt, now);
  const stopped = Boolean(pickedUpAt);

  useEffect(() => setReportSent(Boolean(reportedAt)), [reportedAt]);

  useEffect(() => {
    if (!readyAt || stopped) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [readyAt, stopped]);

  useEffect(() => {
    if (audience !== "driver" || !readyAt || stopped || !orderId) return;
    const alertAt = elapsed >= 8 * 60 ? "critical_8m" : elapsed >= 5 * 60 ? "warning_5m" : null;
    if (!alertAt) return;
    const key = `vivis-pickup:${orderId}:${alertAt}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
    const message = alertAt === "warning_5m"
      ? `La commande #${reference ?? orderId} est prête au comptoir depuis 5 min. Dirigez-vous vers le restaurant.`
      : `Retrait urgent : la commande #${reference ?? orderId} attend au comptoir depuis 8 min.`;
    if (alertAt === "warning_5m") toast.warning(message, { duration: 8000 });
    else {
      toast.error(message, { duration: 12000 });
      ringUrgentAlarm();
    }
    if (typeof navigator.vibrate === "function") navigator.vibrate(alertAt === "critical_8m" ? [350, 120, 350, 120, 500] : [250, 100, 250]);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification(alertAt === "critical_8m" ? "Retrait urgent" : "Commande prête", { body: message, tag: key, requireInteraction: alertAt === "critical_8m" });
    }
  }, [audience, elapsed, orderId, readyAt, reference, stopped]);

  const sendReport = async () => {
    if (!code || !orderId) return;
    setReporting(true);
    try {
      await report({ data: { code, orderId } });
      setReportSent(true);
      toast.success("Le retard a été transmis à la supervision.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Signalement impossible.");
    } finally { setReporting(false); }
  };

  if (!readyAt || stopped) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <span className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-extrabold tabular-nums ${pickupTone(elapsed)}`}>
        <Clock3 aria-hidden="true" className="size-3.5" />Prête depuis {pickupClock(elapsed)}
      </span>
      {audience === "restaurant" && elapsed >= 10 * 60 && code && orderId && (
        <Button size="sm" variant="outline" disabled={reporting || reportSent} onClick={() => void sendReport()} className="min-h-9 border-red-200 text-red-700 hover:bg-red-50">
          <BellRing aria-hidden="true" className="size-3.5" />{reporting ? "Signalement…" : reportSent ? "Retard signalé à la supervision" : "Signaler un retard livreur"}
        </Button>
      )}
    </div>
  );
}

type PickupAlert = {
  id: string;
  ref: string;
  restaurant_name: string;
  driver_name: string | null;
  driver_phone: string | null;
  ready_at: string;
  pickup_alert_level: string;
  reassignment_count: number;
  pickup_reported_at: string | null;
  distance_meters: number | null;
  elapsed_seconds: number;
};
type PickupCandidate = { code: string; name: string; phone: string | null; distanceMeters: number | null };
type PickupDisciplineRecord = { code: string; name: string; phone: string | null; dailyLatePickups: number; suspendedUntil: string | null };

export function PickupSupervisionPanel({ code }: { code: string }) {
  const loadAlerts = useServerFn(listPickupAlerts);
  const loadDiscipline = useServerFn(listPickupDiscipline);
  const liftSuspension = useServerFn(liftDriverPickupSuspension);
  const loadCandidates = useServerFn(getPickupReassignmentCandidates);
  const assign = useServerFn(reassignPickupOrder);
  const [alerts, setAlerts] = useState<PickupAlert[]>([]);
  const [discipline, setDiscipline] = useState<PickupDisciplineRecord[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<PickupAlert | null>(null);
  const [candidates, setCandidates] = useState<PickupCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [lifting, setLifting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const lastAlertKey = useRef("");
  const criticalCount = alerts.filter((item) => Math.max(item.elapsed_seconds, pickupElapsed(item.ready_at, now)) >= 8 * 60).length;

  const refresh = useCallback(async () => {
    try {
      const next = await loadAlerts({ data: { code } });
      setAlerts(next as PickupAlert[]);
      setDiscipline(await loadDiscipline({ data: { code } }) as PickupDisciplineRecord[]);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Alertes de retrait indisponibles.");
    }
  }, [code, loadAlerts, loadDiscipline]);

  useEffect(() => {
    void refresh();
    const poll = window.setInterval(() => void refresh(), 15_000);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(poll); window.clearInterval(tick); };
  }, [refresh]);

  useEffect(() => {
    const key = alerts.filter((item) => Math.max(item.elapsed_seconds, pickupElapsed(item.ready_at, now)) >= 8 * 60).map((item) => item.id).join("|");
    if (key && key !== lastAlertKey.current && document.visibilityState === "visible") {
      ringUrgentAlarm();
      if (typeof navigator.vibrate === "function") navigator.vibrate([300, 100, 500]);
    }
    lastAlertKey.current = key;
  }, [alerts, now]);

  const openReassignment = async (order: PickupAlert) => {
    setSelectedOrder(order);
    setLoadingCandidates(true);
    try { setCandidates(await loadCandidates({ data: { code, orderId: order.id } }) as PickupCandidate[]); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "Livreurs disponibles indisponibles."); setCandidates([]); }
    finally { setLoadingCandidates(false); }
  };

  const reassign = async (candidate: PickupCandidate) => {
    if (!selectedOrder) return;
    setAssigning(candidate.code);
    try {
      await assign({ data: { code, orderId: selectedOrder.id, driverCode: candidate.code } });
      toast.success(`${selectedOrder.ref} a été attribuée à ${candidate.name}.`);
      setSelectedOrder(null);
      await refresh();
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Réattribution impossible."); }
    finally { setAssigning(null); }
  };

  const lift = async (driver: PickupDisciplineRecord) => {
    setLifting(driver.code);
    try {
      await liftSuspension({ data: { code, driverCode: driver.code } });
      toast.success(`Suspension levée pour ${driver.name}.`);
      await refresh();
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Impossible de lever la suspension."); }
    finally { setLifting(null); }
  };

  return (
    <section aria-label="Supervision des retraits" className={`rounded-3xl border p-4 shadow-soft sm:p-5 ${criticalCount ? "border-red-300 bg-red-50/80" : "border-border bg-card"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`grid size-10 place-items-center rounded-xl ${alerts.length ? "bg-red-100 text-red-700" : "bg-success/10 text-success"}`}><AlertTriangle className="size-5" /></span>
          <div><h2 className="font-display text-base font-extrabold">Alertes retrait en retard</h2><p className="text-xs text-muted-foreground">Alertes prioritaires à 8 minutes · actualisation 15 s</p></div>
        </div>
        <div className="flex items-center gap-2"><span className={`rounded-full px-3 py-1 text-xs font-bold ${criticalCount ? "bg-red-100 text-red-800" : "bg-success/10 text-success"}`}>{criticalCount} alerte{criticalCount === 1 ? "" : "s"} critique{criticalCount === 1 ? "" : "s"}</span><Button size="icon" variant="outline" aria-label="Actualiser les alertes retrait" onClick={() => void refresh()}><RefreshCw className="size-4" /></Button></div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {alerts.length === 0 && !error && <p className="mt-3 rounded-xl bg-background/70 p-3 text-sm text-muted-foreground">Aucune alerte de retrait en retard.</p>}
      {alerts.length > 0 && <div className="mt-3 space-y-2">{alerts.map((order) => {
        const elapsed = Math.max(order.elapsed_seconds, pickupElapsed(order.ready_at, now));
        return <article key={order.id} className="rounded-2xl border border-red-200 bg-background p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-extrabold">{order.ref}</p><p className="mt-0.5 text-sm">{order.restaurant_name}</p><p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><Bike className="size-3.5" />{order.driver_name || "Livreur à attribuer"}</span>{order.driver_phone && <a className="inline-flex items-center gap-1 font-semibold text-primary" href={`tel:${order.driver_phone.replace(/[^+\d]/g, "")}`}><Phone className="size-3.5" />{order.driver_phone}</a>}<span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{order.distance_meters === null ? "GPS indisponible" : `${order.distance_meters} m du restaurant`}</span></p></div><span className={`rounded-full px-3 py-1 text-xs font-extrabold tabular-nums ${pickupTone(elapsed)}`}>Prête depuis {pickupClock(elapsed)}</span></div>
          <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={!order.driver_phone} onClick={() => { if (order.driver_phone) window.location.href = `tel:${order.driver_phone.replace(/[^+\d]/g, "")}`; }}><Phone className="size-3.5" />Appeler le livreur</Button><Button size="sm" variant="destructive" onClick={() => void openReassignment(order)}><Bike className="size-3.5" />Réattribuer d’urgence</Button>{order.pickup_reported_at && <span className="self-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">Retard signalé par le restaurant</span>}{order.pickup_alert_level === "reassigned" && <span className="self-center text-xs font-semibold text-red-700">Réattribuée {order.reassignment_count} fois</span>}</div>
        </article>;
      })}</div>}
      {discipline.length > 0 && <div className="mt-4 border-t border-border/70 pt-3"><h3 className="text-sm font-extrabold">Discipline des livreurs</h3><div className="mt-2 grid gap-2 sm:grid-cols-2">{discipline.map((driver) => <article key={driver.code} className={`rounded-xl border p-3 ${driver.suspendedUntil ? "border-red-200 bg-red-50/70" : "border-amber-200 bg-amber-50/70"}`}><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-bold">{driver.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{driver.phone || "Téléphone absent"}</p><p className="mt-1 text-xs font-semibold">{driver.suspendedUntil ? `Suspendu jusqu’au ${new Date(driver.suspendedUntil).toLocaleString("fr-CI", { timeZone: "Africa/Abidjan", dateStyle: "short", timeStyle: "short" })}` : `${driver.dailyLatePickups} retard(s) aujourd’hui`}</p></div>{driver.suspendedUntil && <Button size="sm" variant="outline" disabled={lifting !== null} onClick={() => void lift(driver)}>{lifting === driver.code ? "Levée…" : "Lever la suspension"}</Button>}</div></article>)}</div></div>}
      <Dialog open={selectedOrder !== null} onOpenChange={(open) => { if (!open) setSelectedOrder(null); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Réattribuer {selectedOrder?.ref}</DialogTitle><DialogDescription>Livreurs disponibles, triés selon leur dernière position GPS connue.</DialogDescription></DialogHeader>
          {loadingCandidates ? <p className="py-6 text-center text-sm text-muted-foreground">Recherche des livreurs…</p> : candidates.length ? <div className="space-y-2">{candidates.map((candidate) => <article key={candidate.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"><div><p className="font-bold">{candidate.name}</p><p className="mt-1 text-xs text-muted-foreground">{candidate.phone || "Téléphone absent"} · {candidate.distanceMeters === null ? "Position non récente" : `${candidate.distanceMeters} m`}</p></div><Button size="sm" disabled={assigning !== null} onClick={() => void reassign(candidate)}>{assigning === candidate.code ? "Attribution…" : "Transférer la course"}</Button></article>)}</div> : <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">Aucun livreur disponible et non occupé pour le moment.</p>}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function DriverPickupDiscipline({ sessionCode, driverCode, dailyLatePickups, suspendedUntil, onLift }: {
  sessionCode: string;
  driverCode: string;
  dailyLatePickups: number;
  suspendedUntil: string | null;
  onLift?: () => void;
}) {
  const lift = useServerFn(liftDriverPickupSuspension);
  const [busy, setBusy] = useState(false);
  if (dailyLatePickups < 2 && !suspendedUntil) return null;
  const release = async () => {
    setBusy(true);
    try { await lift({ data: { code: sessionCode, driverCode } }); onLift?.(); toast.success("La suspension du livreur est levée."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Action impossible."); }
    finally { setBusy(false); }
  };
  return <div role="alert" className={`mt-3 rounded-2xl border p-3 text-sm ${suspendedUntil ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
    {suspendedUntil ? <><b>Compte suspendu jusqu’au {new Date(suspendedUntil).toLocaleString("fr-CI", { timeZone: "Africa/Abidjan", dateStyle: "short", timeStyle: "short" })}.</b><p className="mt-1 text-xs">Aucune nouvelle course ne peut être attribuée durant la suspension.</p>{onLift && <Button size="sm" variant="outline" disabled={busy} onClick={() => void release()} className="mt-2">{busy ? "Levée…" : "Lever la suspension"}</Button>}</> : <><b>Avertissement officiel · {dailyLatePickups} retraits en retard aujourd’hui.</b><p className="mt-1 text-xs">À 3 retards, une suspension temporaire de 24 heures sera appliquée.</p></>}
  </div>;
}
