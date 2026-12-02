import { describe, expect, it } from "vitest";
import { driverStats } from "@/lib/vivis";
import type { Order } from "@/lib/vivis";

const order = (over: Partial<Order>): Order => ({
  id: "CMD-1", client: "Maquis Le Poro", depotId: "d1", lines: [], mode: "bloquee",
  status: "payee", driverCode: "VV-L1", createdAt: "2026-11-10T09:00:00", ...over,
});

describe("Driver stats", () => {
  it("sums only this driver's saved paid earnings", () => {
    const stats = driverStats([
      order({ fee: 1000, kind: "repas", goods: 4000, driverEarning: 800 }),
      order({ id: "CMD-2", fee: 2000, kind: "colis", goods: 0, driverEarning: 1600 }),
      order({ id: "CMD-3", fee: 5000, kind: "repas", driverCode: "VV-L2", driverEarning: 4000 }),
    ], 0.7, "VV-L1");
    expect(stats.paid).toBe(2);
    expect(stats.earnings).toBe(2400);
    expect(stats.average).toBe(1200);
    expect(stats.goods).toBe(4000);
  });

  it("keeps purchase-order gains on the bon split and tracks accepted deliveries separately", () => {
    const stats = driverStats([
      order({ fee: 1000, kind: "bon", driverEarning: 630 }),
      order({ id: "CMD-2", fee: 1000, kind: "repas", status: "en_livraison" }),
    ], 0.7, "VV-L1");
    expect(stats.earnings).toBe(630);
    expect(stats.pending).toBe(700);
    expect(stats.ongoing).toBe(1);
    expect(stats.paid).toBe(1);
  });

  it("groups paid gains by type and by day", () => {
    const stats = driverStats([
      order({ fee: 1000, kind: "repas", driverEarning: 800 }),
      order({ id: "CMD-2", fee: 1000, kind: "repas", driverEarning: 800 }),
      order({ id: "CMD-3", fee: 2000, kind: "colis", driverEarning: 1600 }),
    ], 0.7, "VV-L1", new Date("2026-11-10T10:00:00"));
    expect(stats.byKind).toEqual([
      { kind: "repas", label: "Repas", count: 2, earnings: 1600 },
      { kind: "colis", label: "Colis", count: 1, earnings: 1600 },
    ]);
    expect(stats.byDay).toHaveLength(7);
    expect(stats.byDay[6]).toEqual({ day: "10/11", earnings: 3200 });
    expect(stats.byDay[0]).toEqual({ day: "04/11", earnings: 0 });
  });
});
