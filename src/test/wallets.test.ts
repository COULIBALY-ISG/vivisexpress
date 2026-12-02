import { describe, expect, it } from "vitest";
import { summarizeWallets, type WalletAdjustment, type WalletOrder } from "@/lib/wallets";

const order = (over: Partial<WalletOrder> = {}): WalletOrder => ({
  id: "1", ref: "CMD-1", driver_code: "L1", driver_name: "Livreur 1", fee: 1000, kind: "repas", status: "payee",
  delivery_driver_amount: 700, delivery_vivis_amount: 300, delivery_distributor_amount: 0,
  paid_at: "2026-11-12T00:00:00Z", ...over,
});
const drivers = [{ code: "L1", name: "Livreur 1", active: true }, { code: "L2", name: "Livreur 2", active: true }];

describe("Wallet credits", () => {
  it("credits the saved 70/30 split outside purchase orders", () => {
    const s = summarizeWallets([order()], drivers);
    expect(s.driver).toBe(700);
    expect(s.vivis).toBe(300);
    expect(s.distributor).toBe(0);
    expect(s.drivers.find((d) => d.code === "L2")?.earnings).toBe(0);
  });
  it("credits restaurant commission to the VIVIS wallet only after payment", () => {
    const paid = order({ kind: "restaurant", commission_vivis: 400 });
    const accepted = order({ id: "2", kind: "restaurant", status: "acceptee", fee: 0, commission_vivis: 900 });
    const s = summarizeWallets([paid, accepted], drivers);
    expect(s.vivis).toBe(700);
    expect(s.restaurantCommission).toBe(400);
    expect(s.drivers.find((d) => d.code === "L1")?.earnings).toBe(700);
  });
  it("preserves the purchase-order split", () => {
    const s = summarizeWallets([order({
      kind: "bon", ref: "FAC-1", delivery_driver_amount: 630, delivery_vivis_amount: 270, delivery_distributor_amount: 100,
    })], drivers);
    expect(s.driver).toBe(630);
    expect(s.vivis).toBe(270);
    expect(s.distributor).toBe(100);
  });
  it("keeps accepted deliveries pending and credits each paid order only once", () => {
    const s = summarizeWallets([order(), order(), order({ id: "2", status: "acceptee", fee: 2000 }), order({ id: "3", status: "nouvelle" })], drivers);
    expect(s.driver).toBe(700);
    expect(s.vivis).toBe(300);
    expect(s.paid).toBe(1);
    expect(s.vivisPending).toBe(600);
    expect(s.drivers.find((d) => d.code === "L1")?.pending).toBe(1400);
  });
  it("uses the current configured split for accepted deliveries", () => {
    const s = summarizeWallets([order({
      status: "acceptee", fee: 1000, delivery_driver_amount: null, delivery_vivis_amount: null, delivery_distributor_amount: null,
    })], drivers, 0.6);
    expect(s.drivers.find((d) => d.code === "L1")?.pending).toBe(600);
    expect(s.vivisPending).toBe(400);
  });
  it("preserves credits for deleted drivers", () => {
    const s = summarizeWallets([order({ driver_code: "OLD", driver_name: "Ancien" })], drivers);
    expect(s.drivers.find((d) => d.code === "OLD")).toMatchObject({ active: false, earnings: 700, vivis: 300, paid: 1 });
  });
  it("does not recalculate already paid earnings after a setting change", () => {
    const paidAtSixtyPercent = order({
      delivery_driver_amount: 600, delivery_vivis_amount: 400, delivery_driver_share_percent: 60,
    });
    const s = summarizeWallets([paidAtSixtyPercent], drivers, 0.3);
    expect(s.driver).toBe(600);
    expect(s.vivis).toBe(400);
  });
  it("rejects a paid order without its saved split instead of recalculating it", () => {
    expect(() => summarizeWallets([order({
      delivery_driver_amount: null, delivery_vivis_amount: null, delivery_distributor_amount: null,
    })], drivers, 0.4)).toThrow("Répartition financière absente");
  });
  it("applies audited wallet corrections without removing the paid order record", () => {
    const correction: WalletAdjustment = {
      id: "correction-1", owner_code: "L1", actor_code: "ADMIN", action: "reversal", amount: -700,
      source_order_id: "1", source_adjustment_id: null, reason: "Crédit annulé", created_at: "2026-11-13T00:00:00Z",
    };
    const s = summarizeWallets([order()], drivers, 0.7, [correction]);
    const wallet = s.drivers.find((d) => d.code === "L1");
    expect(wallet?.earnings).toBe(0);
    expect(wallet?.paid).toBe(1);
    expect(wallet?.transactions.find((t) => t.action === "order")?.reversed).toBe(true);
    expect(wallet?.transactions.find((t) => t.adjustmentId === "correction-1")?.driver).toBe(-700);
  });
  it("keeps the admin personal wallet separate from global VIVIS earnings", () => {
    const adminCredit: WalletAdjustment = {
      id: "admin-credit", owner_code: "__ADMIN__", actor_code: "ADMIN", action: "credit", amount: 500,
      source_order_id: null, source_adjustment_id: null, reason: "Apport personnel", created_at: "2026-11-13T00:00:00Z",
    };
    const s = summarizeWallets([order()], drivers, 0.7, [adminCredit]);
    expect(s.vivis).toBe(300);
    expect(s.adminPersonal.balance).toBe(500);
    expect(s.adminPersonal.transactions[0]?.reason).toBe("Apport personnel");
  });
  it("does not allow a reset order credit to be corrected twice", () => {
    const reset: WalletAdjustment = {
      id: "reset-1", owner_code: "L1", actor_code: "ADMIN", action: "reset", amount: -700,
      source_order_id: null, source_adjustment_id: null, reason: "Réinitialisation", created_at: "2026-11-13T00:00:00Z",
    };
    const s = summarizeWallets([order()], drivers, 0.7, [reset]);
    expect(s.drivers.find((d) => d.code === "L1")?.earnings).toBe(0);
    expect(s.drivers.find((d) => d.code === "L1")?.transactions.find((t) => t.action === "order")?.neutralized).toBe(true);
  });
});