import { useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  History,
  MapPin,
  PackageCheck,
  Search,
  Truck,
  UsersRound,
  UtensilsCrossed,
  Wallet,
  XCircle,
} from "lucide-react";
import type { Order } from "@/lib/vivis";
import { PAYMENT_METHOD_LABELS, fcfa } from "@/lib/vivis";
import { OrderInvoiceActions } from "@/components/order-invoice-actions";
import { ThermalTicketButton } from "@/components/thermal-printer";

type HistoryTab = "today" | "archives" | "dishes" | "clients" | "report";
type ReportPeriod = "week" | "month" | "last-month";
type DateRange = { start: string; end: string };

const dateKey = (date: Date) => [
  date.getUTCFullYear(),
  String(date.getUTCMonth() + 1).padStart(2, "0"),
  String(date.getUTCDate()).padStart(2, "0"),
].join("-");

function korhogoDateKey(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Abidjan",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function todayInKorhogo() {
  return korhogoDateKey(new Date().toISOString());
}

function addDays(key: string, count: number) {
  const date = new Date(`${key}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return dateKey(date);
}

function getReportRanges(period: ReportPeriod, today: string): { current: DateRange; previous: DateRange } {
  const date = new Date(`${today}T00:00:00.000Z`);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  if (period === "week") {
    const mondayOffset = (date.getUTCDay() + 6) % 7;
    const start = addDays(today, -mondayOffset);
    return {
      current: { start, end: today },
      previous: { start: addDays(start, -7), end: addDays(today, -7) },
    };
  }

  if (period === "month") {
    const currentStart = dateKey(new Date(Date.UTC(year, month, 1)));
    const previousMonthEnd = new Date(Date.UTC(year, month, 0));
    const previousMonthStart = dateKey(new Date(Date.UTC(previousMonthEnd.getUTCFullYear(), previousMonthEnd.getUTCMonth(), 1)));
    const previousDay = Math.min(day, previousMonthEnd.getUTCDate());
    return {
      current: { start: currentStart, end: today },
      previous: { start: previousMonthStart, end: dateKey(new Date(Date.UTC(previousMonthEnd.getUTCFullYear(), previousMonthEnd.getUTCMonth(), previousDay))) },
    };
  }

  const previousMonthEnd = new Date(Date.UTC(year, month, 0));
  const previousMonthStart = dateKey(new Date(Date.UTC(previousMonthEnd.getUTCFullYear(), previousMonthEnd.getUTCMonth(), 1)));
  const beforePreviousMonthEnd = new Date(Date.UTC(previousMonthEnd.getUTCFullYear(), previousMonthEnd.getUTCMonth(), 0));
  return {
    current: { start: previousMonthStart, end: dateKey(previousMonthEnd) },
    previous: {
      start: dateKey(new Date(Date.UTC(beforePreviousMonthEnd.getUTCFullYear(), beforePreviousMonthEnd.getUTCMonth(), 1))),
      end: dateKey(beforePreviousMonthEnd),
    },
  };
}

function isDelivered(order: Order) {
  return order.restaurantStatus === "livree" && ["livree", "payee"].includes(order.rawStatus ?? "");
}

function isCancelled(order: Order) {
  return order.rawStatus === "annulee" || order.restaurantStatus === "annulee" || order.status === "annulee";
}

function isPaid(order: Order) {
  return order.paymentStatus === "payes" || order.rawStatus === "payee";
}

function finishDate(order: Order) {
  return isDelivered(order)
    ? order.restaurantDeliveredAt ?? order.deliveredAt ?? order.closedAt ?? order.createdAt ?? ""
    : order.closedAt ?? order.archivedAt ?? order.createdAt ?? "";
}

function dateTime(value?: string | null) {
  if (!value) return "Non renseignée";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Non renseignée";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Abidjan",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function timeOnly(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Abidjan",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function itemTotal(item: NonNullable<Order["restaurantItems"]>[number]) {
  if (typeof item.unitPrice !== "number") return null;
  return item.quantity * (item.unitPrice + (item.optionsPrice ?? 0));
}

function orderMoney(orders: Order[], amount: (order: Order) => number) {
  return orders.reduce((total, order) => total + amount(order), 0);
}

function withinRange(order: Order, range: DateRange) {
  const key = korhogoDateKey(finishDate(order));
  return Boolean(key && key >= range.start && key <= range.end);
}

function orderLabel(order: Order) {
  return (order.paymentMethod && PAYMENT_METHOD_LABELS[order.paymentMethod]) || "Mode non renseigné";
}

export function RestaurantHistory({ orders, loading, error, code }: { orders: Order[]; loading: boolean; error: string; code: string }) {
  const [tab, setTab] = useState<HistoryTab>("today");
  const [archiveFrom, setArchiveFrom] = useState("");
  const [archiveTo, setArchiveTo] = useState("");
  const [archivePreset, setArchivePreset] = useState<"all" | "yesterday" | "week" | "custom">("all");
  const [archiveSearch, setArchiveSearch] = useState("");
  const [period, setPeriod] = useState<ReportPeriod>("week");
  const today = todayInKorhogo();
  const yesterday = addDays(today, -1);
  const mondayOffset = (new Date(`${today}T00:00:00.000Z`).getUTCDay() + 6) % 7;
  const weekStart = addDays(today, -mondayOffset);
  const deliveredOrders = useMemo(() => orders.filter(isDelivered), [orders]);
  const cancelledOrders = useMemo(() => orders.filter(isCancelled), [orders]);
  const finishedOrders = useMemo(
    () => orders.filter((order) => isDelivered(order) || order.rawStatus === "payee" || isCancelled(order) || !!order.archivedAt).sort((a, b) => finishDate(b).localeCompare(finishDate(a))),
    [orders],
  );

  const currentHistoryRows = useMemo(() => {
    const query = archiveSearch.trim().toLocaleLowerCase("fr");
    return finishedOrders.filter((order) => {
      const key = korhogoDateKey(finishDate(order));
      if (tab === "today" && key !== today) return false;
      if (tab === "archives" && (!key || (archivePreset === "all" && key >= today))) return false;
      if (tab === "archives" && archivePreset === "yesterday" && key !== yesterday) return false;
      if (tab === "archives" && archivePreset === "week" && (key < weekStart || key > today)) return false;
      if (tab === "archives" && archivePreset === "custom" && archiveFrom && key < archiveFrom) return false;
      if (tab === "archives" && archivePreset === "custom" && archiveTo && key > archiveTo) return false;
      if (tab === "archives" && query) {
        const text = `${order.id} ${order.client} ${order.deliveryQuartier ?? ""} ${order.address ?? ""}`.toLocaleLowerCase("fr");
        if (!text.includes(query)) return false;
      }
      return true;
    });
  }, [archiveFrom, archivePreset, archiveSearch, archiveTo, finishedOrders, tab, today, weekStart, yesterday]);

  const setQuickArchiveRange = (preset: "all" | "yesterday" | "week") => {
    setArchivePreset(preset);
    if (preset === "all") {
      setArchiveFrom("");
      setArchiveTo("");
    } else if (preset === "yesterday") {
      setArchiveFrom(yesterday);
      setArchiveTo(yesterday);
    } else {
      setArchiveFrom(weekStart);
      setArchiveTo(today);
    }
  };

  const dishStats = useMemo(() => {
    const dishes = new Map<string, { id: string; name: string; photo: string | null; quantity: number; revenue: number }>();
    for (const order of deliveredOrders) {
      for (const item of order.restaurantItems ?? []) {
        const current = dishes.get(item.dishId) ?? {
          id: item.dishId,
          name: item.name,
          photo: item.photoUrl ?? null,
          quantity: 0,
          revenue: 0,
        };
        current.quantity += item.quantity;
        current.revenue += itemTotal(item) ?? 0;
        if (!current.photo && item.photoUrl) current.photo = item.photoUrl;
        dishes.set(item.dishId, current);
      }
    }
    return [...dishes.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue || a.name.localeCompare(b.name, "fr"));
  }, [deliveredOrders]);
  const totalDishRevenue = dishStats.reduce((total, item) => total + item.revenue, 0);

  const clientStats = useMemo(() => {
    const clients = new Map<string, {
      name: string;
      orders: number;
      spent: number;
      neighborhoodCounts: Map<string, number>;
      dishCounts: Map<string, number>;
      lastDelivery: string;
    }>();
    for (const order of deliveredOrders) {
      const contact = (order.deliveryContact ?? "").replace(/\D/g, "");
      const neighborhood = order.deliveryQuartier?.trim() || "Quartier non renseigné";
      const normalizedName = order.client.trim().toLocaleLowerCase("fr");
      const key = `${normalizedName}|${contact || neighborhood.toLocaleLowerCase("fr")}`;
      const client = clients.get(key) ?? {
        name: order.client,
        orders: 0,
        spent: 0,
        neighborhoodCounts: new Map<string, number>(),
        dishCounts: new Map<string, number>(),
        lastDelivery: "",
      };
      client.orders += 1;
      if (isPaid(order)) client.spent += order.goods ?? 0;
      client.neighborhoodCounts.set(neighborhood, (client.neighborhoodCounts.get(neighborhood) ?? 0) + 1);
      for (const item of order.restaurantItems ?? []) {
        client.dishCounts.set(item.name, (client.dishCounts.get(item.name) ?? 0) + item.quantity);
      }
      if (finishDate(order) > client.lastDelivery) client.lastDelivery = finishDate(order);
      clients.set(key, client);
    }
    return [...clients.values()].map((client) => ({
      ...client,
      neighborhood: [...client.neighborhoodCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Quartier non renseigné",
      favoriteDish: [...client.dishCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Non déterminé",
    })).sort((a, b) => b.orders - a.orders || b.spent - a.spent || a.name.localeCompare(b.name, "fr"));
  }, [deliveredOrders]);

  const reportRanges = getReportRanges(period, today);
  const reportDeliveries = deliveredOrders.filter((order) => withinRange(order, reportRanges.current));
  const reportCancellations = cancelledOrders.filter((order) => withinRange(order, reportRanges.current));
  const previousDeliveries = deliveredOrders.filter((order) => withinRange(order, reportRanges.previous));
  const reportPaidDeliveries = reportDeliveries.filter(isPaid);
  const previousNet = orderMoney(previousDeliveries.filter(isPaid), (order) => order.restaurantNet ?? 0);
  const currentNet = orderMoney(reportPaidDeliveries, (order) => order.restaurantNet ?? 0);
  const growth = previousNet > 0 ? ((currentNet - previousNet) / previousNet) * 100 : null;
  const mobileMethods = new Set(["wave", "orange_money"]);
  const otherMobileMethods = new Set(["mtn_momo", "moov_money"]);
  const onlineTotal = orderMoney(reportPaidDeliveries.filter((order) => mobileMethods.has(order.paymentMethod ?? "")), (order) =>
    (order.goods ?? 0) + (order.paymentMode === "prepayes" ? 0 : order.fee ?? 0),
  );
  const otherMobileTotal = orderMoney(reportPaidDeliveries.filter((order) => otherMobileMethods.has(order.paymentMethod ?? "")), (order) =>
    (order.goods ?? 0) + (order.paymentMode === "prepayes" ? 0 : order.fee ?? 0),
  );
  const courierCashTotal = orderMoney(reportPaidDeliveries.filter((order) => order.paymentMethod === "especes" && order.paymentMode === "livraison"), (order) =>
    (order.goods ?? 0) + (order.fee ?? 0),
  );
  const restaurantCashTotal = orderMoney(reportPaidDeliveries.filter((order) => order.paymentMethod === "especes" && order.paymentMode === "prepayes"), (order) => order.goods ?? 0);
  const neighborhoods = new Map<string, number>();
  for (const order of reportDeliveries) {
    const name = order.deliveryQuartier?.trim() || "Quartier non renseigné";
    neighborhoods.set(name, (neighborhoods.get(name) ?? 0) + 1);
  }
  const topNeighborhoods = [...neighborhoods.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const prepTimes = reportDeliveries.flatMap((order) => {
    if (!order.receivedAt || !order.pickedUpAt) return [];
    const minutes = (Date.parse(order.pickedUpAt) - Date.parse(order.receivedAt)) / 60000;
    return Number.isFinite(minutes) && minutes >= 0 ? [minutes] : [];
  });
  const averagePreparation = prepTimes.length ? Math.round(prepTimes.reduce((total, value) => total + value, 0) / prepTimes.length) : null;
  const reportGross = orderMoney(reportDeliveries, (order) => order.goods ?? 0);
  const reportFees = orderMoney(reportDeliveries, (order) => order.fee ?? 0);

  const tabs: { id: HistoryTab; label: string; icon: typeof History }[] = [
    { id: "today", label: "Aujourd’hui", icon: History },
    { id: "archives", label: "Archives", icon: CalendarDays },
    { id: "dishes", label: "Top Plats", icon: UtensilsCrossed },
    { id: "clients", label: "Top Clients", icon: UsersRound },
    { id: "report", label: "Bilan", icon: BarChart3 },
  ];

  return (
    <section className="restaurant-history space-y-4" aria-labelledby="restaurant-history-title">
      <header className="rounded-3xl border bg-card p-4 shadow-soft sm:p-5">
        <div className="flex items-center gap-3">
          <History className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <h1 id="restaurant-history-title" className="min-w-0 text-xl font-bold text-primary sm:text-2xl">
            Historique ({finishedOrders.length})
          </h1>
        </div>
        <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Filtres de l’historique" role="tablist">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={`restaurant-history-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls="restaurant-history-panel"
              onClick={() => setTab(id)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${tab === id ? "bg-primary text-primary-foreground shadow-sm" : "bg-secondary text-secondary-foreground hover:bg-secondary/75"}`}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      <div id="restaurant-history-panel" role="tabpanel" aria-labelledby={`restaurant-history-tab-${tab}`} className="min-w-0">
        {error && <p role="alert" className="mb-3 rounded-2xl border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        {loading && <p role="status" className="mb-3 rounded-2xl bg-secondary p-3 text-sm text-secondary-foreground">Chargement de l’historique complet…</p>}

        {(tab === "today" || tab === "archives") && (
          <>
            {tab === "archives" && (
              <div className="mb-4 grid min-w-0 gap-3 rounded-2xl border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(220px,1.4fr)] sm:p-4">
                <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 sm:col-span-full" role="group" aria-label="Période des archives">
                  {([
                    ["yesterday", "Hier"],
                    ["week", "Cette semaine"],
                    ["all", "Toutes les archives"],
                  ] as const).map(([preset, label]) => (
                    <button key={preset} type="button" aria-pressed={archivePreset === preset} onClick={() => setQuickArchiveRange(preset)} className={`min-h-10 shrink-0 rounded-full border px-3 text-xs font-semibold ${archivePreset === preset ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-secondary"}`}>{label}</button>
                  ))}
                </div>
                <label className="min-w-0 text-xs font-semibold text-muted-foreground">Du
                  <input type="date" value={archiveFrom} max={archiveTo || today} onChange={(event) => { setArchiveFrom(event.target.value); setArchivePreset("custom"); }} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border bg-background px-3 text-sm text-foreground" />
                </label>
                <label className="min-w-0 text-xs font-semibold text-muted-foreground">Au
                  <input type="date" value={archiveTo} min={archiveFrom || undefined} max={today} onChange={(event) => { setArchiveTo(event.target.value); setArchivePreset("custom"); }} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border bg-background px-3 text-sm text-foreground" />
                </label>
                <label className="min-w-0 text-xs font-semibold text-muted-foreground">Recherche
                  <span className="relative mt-1 block">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <input value={archiveSearch} onChange={(event) => setArchiveSearch(event.target.value)} placeholder="Commande, client, quartier" className="min-h-11 w-full min-w-0 rounded-xl border bg-background pl-9 pr-3 text-sm text-foreground" />
                  </span>
                </label>
              </div>
            )}
            <HistorySummary orders={currentHistoryRows} />
            {currentHistoryRows.length === 0 && !loading ? (
              <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
                {tab === "today" ? "Aucune livraison terminée aujourd’hui." : "Aucune livraison trouvée pour cette période."}
              </p>
            ) : (
              <div className="mt-4 grid min-w-0 gap-3 xl:grid-cols-2">
                {currentHistoryRows.map((order) => <DeliveryRecord key={order.dbId ?? order.id} order={order} code={code} />)}
              </div>
            )}
          </>
        )}

        {tab === "dishes" && <TopDishes dishes={dishStats} totalRevenue={totalDishRevenue} loading={loading} />}
        {tab === "clients" && <TopClients clients={clientStats} loading={loading} />}
        {tab === "report" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Période du bilan">
              {([
                ["week", "Cette semaine"],
                ["month", "Ce mois-ci"],
                ["last-month", "Mois dernier"],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)}
                  className={`min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${period === id ? "bg-primary text-primary-foreground" : "border bg-card text-foreground hover:bg-secondary"}`}>
                  {label}
                </button>
              ))}
              <span className={`inline-flex min-h-10 items-center rounded-full px-3 text-sm font-bold ${growth === null ? "bg-secondary text-secondary-foreground" : growth >= 0 ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                {growth === null ? "Évolution —" : `Évolution ${growth >= 0 ? "+" : "−"}${Math.abs(growth).toFixed(1)} %`}
              </span>
            </div>

            <div className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
              <Metric icon={UtensilsCrossed} label="Ventes des plats" value={fcfa(reportGross)} />
              <Metric icon={Truck} label="Frais de livraison" value={fcfa(reportFees)} hint="Montant payé par les clients" />
              <Metric icon={Wallet} label="Net restaurant crédité" value={fcfa(currentNet)} hint="Commandes livrées et soldées" />
              <Metric icon={PackageCheck} label="Courses livrées" value={String(reportDeliveries.length)} hint={`${reportCancellations.length} annulée${reportCancellations.length === 1 ? "" : "s"}`} />
            </div>

            <section className="grid min-w-0 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border bg-card p-4 sm:p-5">
                <h2 className="flex items-center gap-2 font-bold"><Wallet className="size-4 text-primary" aria-hidden="true" />Répartition des encaissements</h2>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <Breakdown label="Paiements mobiles · Wave / Orange Money" value={fcfa(onlineTotal)} />
                  <Breakdown label="Espèces encaissées par les livreurs" value={fcfa(courierCashTotal)} />
                  {otherMobileTotal > 0 && <Breakdown label="Autres paiements mobiles" value={fcfa(otherMobileTotal)} />}
                  {restaurantCashTotal > 0 && <Breakdown label="Espèces payées au restaurant" value={fcfa(restaurantCashTotal)} />}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">Seules les commandes livrées et marquées comme payées sont comptabilisées dans les encaissements.</p>
              </div>

              <div className="rounded-2xl border bg-card p-4 sm:p-5">
                <h2 className="flex items-center gap-2 font-bold"><MapPin className="size-4 text-primary" aria-hidden="true" />Quartiers les plus livrés</h2>
                {topNeighborhoods.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Aucune course livrée sur cette période.</p> : (
                  <ol className="mt-3 space-y-2">
                    {topNeighborhoods.map(([name, count], index) => (
                      <li key={name} className="flex items-center justify-between gap-3 rounded-xl bg-secondary/60 px-3 py-2 text-sm">
                        <span className="min-w-0"><b className="mr-2 text-primary">#{index + 1}</b>{name}</span>
                        <span className="shrink-0 font-semibold">{count} course{count === 1 ? "" : "s"}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3 text-sm">
                  <span className="inline-flex items-center gap-2 text-muted-foreground"><Clock3 className="size-4" aria-hidden="true" />Réception → remise au livreur</span>
                  <b>{averagePreparation === null ? "—" : `${averagePreparation} min`}</b>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </section>
  );
}

function HistorySummary({ orders }: { orders: Order[] }) {
  const delivered = orders.filter(isDelivered);
  const cancelled = orders.filter(isCancelled);
  const net = orderMoney(delivered.filter(isPaid), (order) => order.restaurantNet ?? 0);
  return (
    <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
      <Metric icon={PackageCheck} label="Livraisons effectuées" value={String(delivered.length)} />
      <Metric icon={Wallet} label="Recette nette créditée" value={fcfa(net)} />
      <Metric icon={XCircle} label="Commandes annulées" value={String(cancelled.length)} className="col-span-2 sm:col-span-1" />
    </div>
  );
}

function DeliveryRecord({ order, code }: { order: Order; code: string }) {
  const delivered = isDelivered(order);
  const cancelled = isCancelled(order);
  const archivedOnly = !delivered && !cancelled;
  const neighborhood = order.deliveryQuartier?.trim() || "Quartier non renseigné";
  const items = order.restaurantItems ?? [];
  return (
    <article className="min-w-0 rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-all text-sm font-bold sm:text-base">{order.id}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{dateTime(finishDate(order))}</p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${delivered ? "bg-success/10 text-success" : cancelled ? "bg-destructive/10 text-destructive" : "bg-secondary text-secondary-foreground"}`}>
          {delivered ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : cancelled ? <XCircle className="size-3.5" aria-hidden="true" /> : <History className="size-3.5" aria-hidden="true" />}
          {delivered ? "Livrée" : cancelled ? "Annulée" : "Archivée"}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <OrderInvoiceActions invoices={order.invoices} audience="restaurant" />
        {order.dbId && <ThermalTicketButton code={code} orderId={order.dbId} />}
      </div>

      <div className="mt-3 grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <div className="min-w-0"><p className="text-xs text-muted-foreground">Client</p><p className="break-words font-semibold">{order.client || "Client"}</p></div>
        <div className="min-w-0"><p className="text-xs text-muted-foreground">Quartier</p><p className="break-words font-semibold">{neighborhood}</p></div>
        <div className="min-w-0"><p className="text-xs text-muted-foreground">Net restaurant</p><p className="font-bold">{!delivered ? "—" : isPaid(order) ? fcfa(order.restaurantNet ?? 0) : "En attente de paiement"}</p></div>
        <div className="min-w-0"><p className="text-xs text-muted-foreground">Paiement</p><p className="break-words font-semibold">{orderLabel(order)}</p></div>
      </div>

      {cancelled && order.cancelReason && <p className="mt-3 rounded-xl bg-destructive/5 px-3 py-2 text-sm text-destructive"><b>Motif :</b> {order.cancelReason}</p>}
      {archivedOnly && <p className="mt-3 rounded-xl bg-secondary/60 px-3 py-2 text-sm text-muted-foreground">Cette commande a été archivée à la clôture de la journée; son historique reste consultable.</p>}

      <details className="group mt-3 border-t pt-3">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="inline-flex items-center gap-2"><History className="size-4" aria-hidden="true" />Voir le reçu complet</span>
          <span className="text-lg leading-none transition-transform group-open:rotate-180" aria-hidden="true">⌄</span>
        </summary>
        <div className="mt-3 space-y-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Plats commandés</h3>
            {items.length ? (
              <ul className="mt-2 divide-y rounded-xl border">
                {items.map((item) => {
                  const total = itemTotal(item);
                  return (
                    <li key={`${item.dishId}-${item.name}`} className="flex min-w-0 items-center gap-3 p-2.5">
                      {item.photoUrl ? <img src={item.photoUrl} alt="" loading="lazy" className="size-11 shrink-0 rounded-lg object-cover" /> : <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground"><UtensilsCrossed className="size-5" aria-hidden="true" /></span>}
                      <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{item.name}</span><span className="text-xs text-muted-foreground">Quantité : {item.quantity}</span></span>
                      <b className="shrink-0 text-sm">{total === null ? "—" : fcfa(total)}</b>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-2 text-sm text-muted-foreground">Détail des plats indisponible pour cette commande.</p>}
          </div>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-secondary/50 p-3">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><Truck className="size-4" aria-hidden="true" />Livraison</h3>
              <p className="mt-2 text-sm"><b>Livreur :</b> {order.driver || "Non attribué"}</p>
              <p className="mt-1 break-words text-sm"><b>Adresse :</b> {order.address || neighborhood}</p>
            </div>
            <ol className="grid grid-cols-2 gap-2 text-xs">
              <Timeline label="Reçue" value={order.receivedAt ?? order.createdAt} />
              <Timeline label="Préparée" value={order.readyAt} />
              <Timeline label="Remise au livreur" value={order.pickedUpAt} />
              <Timeline label={delivered ? "Livrée" : "Annulée"} value={delivered ? order.restaurantDeliveredAt ?? order.deliveredAt : order.closedAt} />
            </ol>
          </div>
        </div>
      </details>
    </article>
  );
}

function Timeline({ label, value }: { label: string; value: string | null | undefined }) {
  return <li className="min-w-0 rounded-xl border px-2.5 py-2"><span className="block text-muted-foreground">{label}</span><b className="mt-1 block">{timeOnly(value)}</b></li>;
}

function TopDishes({ dishes, totalRevenue, loading }: { dishes: { id: string; name: string; photo: string | null; quantity: number; revenue: number }[]; totalRevenue: number; loading: boolean }) {
  if (!dishes.length && !loading) return <EmptyPanel text="Aucun plat livré sur la période disponible." />;
  return (
    <section className="space-y-3" aria-label="Classement des plats livrés">
      {dishes.map((dish, index) => (
        <article key={dish.id} className="grid min-w-0 grid-cols-[auto_52px_minmax(0,1fr)] items-center gap-3 rounded-2xl border bg-card p-3 sm:grid-cols-[auto_64px_minmax(0,1fr)_auto] sm:p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-extrabold text-primary">#{index + 1}</span>
          {dish.photo ? <img src={dish.photo} alt="" loading="lazy" className="size-12 rounded-xl object-cover sm:size-14" /> : <span className="grid size-12 place-items-center rounded-xl bg-secondary text-secondary-foreground sm:size-14"><UtensilsCrossed className="size-5" aria-hidden="true" /></span>}
          <div className="min-w-0">
            <h2 className="break-words font-bold">{dish.name}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{dish.quantity} portion{dish.quantity === 1 ? "" : "s"} livrée{dish.quantity === 1 ? "" : "s"}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label={`Part des ventes de ${dish.name}`} aria-valuenow={totalRevenue ? Math.round(dish.revenue / totalRevenue * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
              <span className="block h-full rounded-full bg-primary" style={{ width: `${totalRevenue ? Math.max(2, dish.revenue / totalRevenue * 100) : 0}%` }} />
            </div>
          </div>
          <div className="col-span-2 pl-12 text-left sm:col-span-1 sm:pl-0 sm:text-right">
            <b className="text-sm sm:text-base">{fcfa(dish.revenue)}</b>
            <p className="text-xs text-muted-foreground">{totalRevenue ? `${(dish.revenue / totalRevenue * 100).toFixed(1)} % des ventes` : "Part non disponible"}</p>
          </div>
        </article>
      ))}
    </section>
  );
}

function TopClients({ clients, loading }: { clients: {
  name: string;
  orders: number;
  spent: number;
  neighborhood: string;
  favoriteDish: string;
  lastDelivery: string;
}[]; loading: boolean }) {
  if (!clients.length && !loading) return <EmptyPanel text="Aucune livraison enregistrée pour établir le classement des clients." />;
  return (
    <section className="grid min-w-0 gap-3 xl:grid-cols-2" aria-label="Classement des clients fidèles">
      {clients.map((client, index) => (
        <article key={`${client.name}-${client.neighborhood}-${index}`} className="min-w-0 rounded-2xl border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 font-extrabold text-primary">#{index + 1}</span>
              <div className="min-w-0"><h2 className="break-words font-bold">{client.name}</h2><p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3.5 shrink-0" aria-hidden="true" />{client.neighborhood}</p></div>
            </div>
            <UsersRound className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-secondary/60 p-3"><p className="text-xs text-muted-foreground">Livraisons</p><b>{client.orders}</b></div>
            <div className="rounded-xl bg-secondary/60 p-3"><p className="text-xs text-muted-foreground">Total dépensé</p><b>{fcfa(client.spent)}</b></div>
          </div>
          <p className="mt-3 text-sm"><span className="text-muted-foreground">Plat préféré :</span> <b>{client.favoriteDish}</b></p>
          <p className="mt-1 text-xs text-muted-foreground">Dernière livraison : {dateTime(client.lastDelivery)}</p>
        </article>
      ))}
    </section>
  );
}

function Metric({ icon: Icon, label, value, hint, className = "" }: { icon: typeof History; label: string; value: string; hint?: string; className?: string }) {
  return (
    <article className={`min-w-0 rounded-2xl border bg-card p-3 sm:p-4 ${className}`}>
      <div className="flex items-start gap-2"><Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><p className="min-w-0 text-xs leading-4 text-muted-foreground">{label}</p></div>
      <p className="mt-2 break-words text-lg font-extrabold sm:text-xl">{value}</p>
      {hint && <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{hint}</p>}
    </article>
  );
}

function Breakdown({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl bg-secondary/60 p-3"><p className="text-xs leading-4 text-muted-foreground">{label}</p><b className="mt-1 block break-words">{value}</b></div>;
}

function EmptyPanel({ text }: { text: string }) {
  return <div className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">{text}</div>;
}
