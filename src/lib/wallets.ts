import { splitOrderFee, type OrderKind } from "@/lib/vivis";

export const WALLET_DRIVER_SHARE = 0.7;
export type WalletOrder = { id: string; ref: string; driver_code: string | null; driver_name: string | null; status: string; fee: number; kind: string; paid_at: string | null };
export type WalletDriver = { code: string; name: string; active: boolean };

export function summarizeWallets(orders: WalletOrder[], drivers: WalletDriver[]) {
  const wallets = new Map(drivers.map((d) => [d.code, { ...d, earnings: 0, pending: 0, vivis: 0, vivisPending: 0, paid: 0, transactions: [] as { id: string; ref: string; date: string | null; driver: number; vivis: number }[] }]));
  const seen = new Set<string>();
  let distributor = 0;
  for (const o of orders) {
    if (!o.driver_code || seen.has(o.id) || !["payee", "acceptee"].includes(o.status)) continue;
    seen.add(o.id);
    let w = wallets.get(o.driver_code);
    if (!w) {
      w = { code: o.driver_code, name: o.driver_name ?? "Ancien livreur", active: false, earnings: 0, pending: 0, vivis: 0, vivisPending: 0, paid: 0, transactions: [] };
      wallets.set(o.driver_code, w);
    }
    const s = splitOrderFee(o.fee, WALLET_DRIVER_SHARE, o.kind as OrderKind);
    if (o.status === "acceptee") { w.pending += s.driver; w.vivisPending += s.vivis; continue; }
    w.earnings += s.driver; w.vivis += s.vivis; w.paid += 1; distributor += s.distributor;
    w.transactions.push({ id: o.id, ref: o.ref, date: o.paid_at, driver: s.driver, vivis: s.vivis });
  }
  const rows = [...wallets.values()].sort((a, b) => b.vivis - a.vivis || a.name.localeCompare(b.name, "fr"));
  return { drivers: rows, vivis: rows.reduce((s, w) => s + w.vivis, 0), vivisPending: rows.reduce((s, w) => s + w.vivisPending, 0), driver: rows.reduce((s, w) => s + w.earnings, 0), paid: rows.reduce((s, w) => s + w.paid, 0), distributor };
}
export type WalletSummary = ReturnType<typeof summarizeWallets>;