import { splitOrderFee, type OrderKind } from "@/lib/vivis";

export type WalletOrder = {
  id: string;
  ref: string;
  driver_code: string | null;
  driver_name: string | null;
  status: string;
  fee: number;
  kind: string;
  commission_vivis?: number | null;
  delivery_driver_amount?: number | null;
  delivery_driver_share_percent?: number | null;
  delivery_vivis_amount?: number | null;
  delivery_distributor_amount?: number | null;
  paid_at: string | null;
  created_at?: string | null;
};
export type WalletDriver = { code: string; name: string; active: boolean };
export type WalletAdjustmentAction = "credit" | "debit" | "reset" | "reversal";
export type WalletAdjustment = {
  id: string;
  owner_code: string;
  actor_code: string;
  action: string;
  amount: number;
  source_order_id: string | null;
  source_adjustment_id: string | null;
  reason: string;
  created_at: string;
};
export type WalletTransaction = {
  id: string;
  ref: string;
  date: string | null;
  driver: number;
  vivis: number;
  action: "order" | WalletAdjustmentAction;
  reason?: string;
  sourceOrderId?: string;
  adjustmentId?: string;
  reversed: boolean;
  neutralized: boolean;
};

function isWalletAdjustmentAction(action: string): action is WalletAdjustmentAction {
  return ["credit", "debit", "reset", "reversal"].includes(action);
}

export function summarizeWallets(
  orders: WalletOrder[],
  drivers: WalletDriver[],
  driverShare = 0.7,
  adjustments: WalletAdjustment[] = [],
  metricsResetAt: string | null = null,
) {
  const metricsResetTime = metricsResetAt ? new Date(metricsResetAt).getTime() : Number.NEGATIVE_INFINITY;
  const wallets = new Map(drivers.map((d) => [d.code, {
    ...d, earnings: 0, pending: 0, vivis: 0, vivisPending: 0, paid: 0,
    transactions: [] as WalletTransaction[],
  }]));
  const seen = new Set<string>();
  let distributor = 0;
  let restaurantCommission = 0;
  const orderCorrectionBalance = new Map<string, number>();
  const adjustmentOrder = new Map<string, string>();
  for (const adjustment of adjustments) {
    const sourceOrder = adjustment.source_order_id
      ?? (adjustment.source_adjustment_id ? adjustmentOrder.get(adjustment.source_adjustment_id) : undefined);
    if (!sourceOrder) continue;
    adjustmentOrder.set(adjustment.id, sourceOrder);
    orderCorrectionBalance.set(sourceOrder, (orderCorrectionBalance.get(sourceOrder) ?? 0) + adjustment.amount);
  }
  const reversedAdjustments = new Set(adjustments.flatMap((a) => a.source_adjustment_id ? [a.source_adjustment_id] : []));
  const ordersById = new Map(orders.map((order) => [order.id, order]));
  const adjustmentsById = new Map(adjustments.map((adjustment) => [adjustment.id, adjustment]));
  const isInCurrentMetrics = (adjustment: WalletAdjustment, seen = new Set<string>()): boolean => {
    if (new Date(adjustment.created_at).getTime() < metricsResetTime || seen.has(adjustment.id)) return false;
    if (adjustment.source_order_id) {
      const order = ordersById.get(adjustment.source_order_id);
      return Boolean(order && new Date(order.paid_at ?? order.created_at ?? "").getTime() >= metricsResetTime);
    }
    if (adjustment.source_adjustment_id) {
      const source = adjustmentsById.get(adjustment.source_adjustment_id);
      if (!source) return false;
      seen.add(adjustment.id);
      return isInCurrentMetrics(source, seen);
    }
    return true;
  };
  const resetAt = new Map<string, number>();
  const chronologicalAdjustments = [...adjustments].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const adjustment of chronologicalAdjustments) {
    if (adjustment.action !== "reset") continue;
    const time = new Date(adjustment.created_at).getTime();
    resetAt.set(adjustment.owner_code, Math.max(time, resetAt.get(adjustment.owner_code) ?? -Infinity));
  }
  for (const o of orders) {
    if (!o.driver_code || seen.has(o.id) || !["payee", "acceptee"].includes(o.status)) continue;
    seen.add(o.id);
    let w = wallets.get(o.driver_code);
    if (!w) {
      w = { code: o.driver_code, name: o.driver_name ?? "Ancien livreur", active: false, earnings: 0, pending: 0, vivis: 0, vivisPending: 0, paid: 0, transactions: [] };
      wallets.set(o.driver_code, w);
    }
    const currentSplit = splitOrderFee(o.fee, driverShare, o.kind as OrderKind);
    if (o.status === "acceptee") {
      const createdAt = o.created_at ? new Date(o.created_at).getTime() : Number.NEGATIVE_INFINITY;
      if (createdAt >= metricsResetTime) { w.pending += currentSplit.driver; w.vivisPending += currentSplit.vivis; }
      continue;
    }
    if (o.delivery_driver_amount == null || o.delivery_vivis_amount == null || o.delivery_distributor_amount == null) {
      throw new Error(`Répartition financière absente pour la commande ${o.ref}`);
    }
    const s = {
      driver: o.delivery_driver_amount,
      vivis: o.delivery_vivis_amount,
      distributor: o.delivery_distributor_amount,
    };
    const afterMetricsReset = new Date(o.paid_at ?? o.created_at ?? "").getTime() >= metricsResetTime;
    if (afterMetricsReset) {
      w.earnings += s.driver; w.vivis += s.vivis; w.paid += 1; distributor += s.distributor;
    }
    const commission = o.kind === "restaurant" ? o.commission_vivis ?? 0 : 0;
    if (afterMetricsReset) {
      w.vivis += commission;
      restaurantCommission += commission;
    }
    w.transactions.push({
      id: o.id, ref: o.ref, date: o.paid_at, driver: s.driver, vivis: s.vivis + commission,
      action: "order", sourceOrderId: o.id, reversed: (orderCorrectionBalance.get(o.id) ?? 0) !== 0,
      neutralized: new Date(o.paid_at ?? o.created_at ?? "").getTime() < metricsResetTime || (!o.paid_at
        ? resetAt.has(o.driver_code)
        : new Date(o.paid_at).getTime() <= (resetAt.get(o.driver_code) ?? -Infinity)),
    });
  }
  const adminPersonal = { balance: 0, transactions: [] as WalletTransaction[] };
  for (const adjustment of chronologicalAdjustments) {
    if (!isWalletAdjustmentAction(adjustment.action)) throw new Error("Action de portefeuille invalide");
    const transaction: WalletTransaction = {
      id: `adjustment:${adjustment.id}`,
      ref: adjustment.source_order_id
        ? `Correction ${orders.find((o) => o.id === adjustment.source_order_id)?.ref ?? "commande"}`
        : adjustment.action === "reset" ? "Réinitialisation du portefeuille" : "Ajustement manuel",
      date: adjustment.created_at,
      driver: adjustment.amount,
      vivis: 0,
      action: adjustment.action,
      reason: adjustment.reason,
      ...(adjustment.source_order_id ? { sourceOrderId: adjustment.source_order_id } : {}),
      adjustmentId: adjustment.id,
      reversed: reversedAdjustments.has(adjustment.id),
      neutralized: !isInCurrentMetrics(adjustment)
        || new Date(adjustment.created_at).getTime() < (resetAt.get(adjustment.owner_code) ?? -Infinity),
    };
    const adjustmentInCurrentMetrics = isInCurrentMetrics(adjustment);
    if (adjustment.owner_code === "__ADMIN__") {
      if (adjustmentInCurrentMetrics) adminPersonal.balance += adjustment.amount;
      adminPersonal.transactions.push(transaction);
      continue;
    }
    let wallet = wallets.get(adjustment.owner_code);
    if (!wallet) {
      wallet = {
        code: adjustment.owner_code, name: "Ancien livreur", active: false,
        earnings: 0, pending: 0, vivis: 0, vivisPending: 0, paid: 0, transactions: [],
      };
      wallets.set(adjustment.owner_code, wallet);
    }
    if (adjustmentInCurrentMetrics) wallet.earnings += adjustment.amount;
    wallet.transactions.push(transaction);
  }
  adminPersonal.transactions.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  for (const wallet of wallets.values()) {
    wallet.transactions.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  }
  const rows = [...wallets.values()].sort((a, b) => b.vivis - a.vivis || a.name.localeCompare(b.name, "fr"));
  return {
    drivers: rows,
    vivis: rows.reduce((s, w) => s + w.vivis, 0),
    restaurantCommission,
    vivisPending: rows.reduce((s, w) => s + w.vivisPending, 0),
    driver: rows.reduce((s, w) => s + w.earnings, 0),
    paid: rows.reduce((s, w) => s + w.paid, 0),
    distributor,
    adminPersonal,
  };
}
export type WalletSummary = ReturnType<typeof summarizeWallets>;
