import { describe, expect, it } from "vitest";
import { summarizeWallets, type WalletOrder } from "@/lib/wallets";

const order = (over: Partial<WalletOrder> = {}): WalletOrder => ({ id: "1", ref: "CMD-1", driver_code: "L1", driver_name: "Livreur 1", fee: 1000, kind: "repas", status: "payee", paid_at: "2026-11-12T00:00:00Z", ...over });
const drivers = [{ code: "L1", name: "Livreur 1", active: true }, { code: "L2", name: "Livreur 2", active: true }];

describe("Wallet credits", () => {
  it("credits 80% to the driver and 20% to VIVIS outside purchase orders", () => {
    const s = summarizeWallets([order()], drivers);
    expect(s.driver).toBe(800);
    expect(s.vivis).toBe(200);
    expect(s.distributor).toBe(0);
    expect(s.drivers.find((d) => d.code === "L2")?.earnings).toBe(0);
  });
  it("preserves the purchase-order split", () => {
    const s = summarizeWallets([order({ kind: "bon", ref: "FAC-1" })], drivers);
    expect(s.driver).toBe(630);
    expect(s.vivis).toBe(270);
    expect(s.distributor).toBe(100);
  });
  it("keeps accepted deliveries pending and credits each paid order only once", () => {
    const s = summarizeWallets([order(), order(), order({ id: "2", status: "acceptee", fee: 2000 }), order({ id: "3", status: "nouvelle" })], drivers);
    expect(s.driver).toBe(800);
    expect(s.vivis).toBe(200);
    expect(s.paid).toBe(1);
    expect(s.vivisPending).toBe(400);
    expect(s.drivers.find((d) => d.code === "L1")?.pending).toBe(1600);
  });
  it("preserves credits for deleted drivers", () => {
    const s = summarizeWallets([order({ driver_code: "OLD", driver_name: "Ancien" })], drivers);
    expect(s.drivers.find((d) => d.code === "OLD")).toMatchObject({ active: false, earnings: 800, vivis: 200, paid: 1 });
  });
});