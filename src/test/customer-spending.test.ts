import { describe, expect, it } from "vitest";
import { customerSpendingStats } from "@/lib/vivis";

describe("Customer spending stats", () => {
  it("counts only paid orders and groups spending by service and payment day", () => {
    const stats = customerSpendingStats(
      [
        {
          status: "payee",
          goods: 5000,
          fee: 1000,
          kind: "restaurant",
          createdAt: "2026-11-29T10:00:00.000Z",
          paidAt: "2026-12-03T10:00:00.000Z",
        },
        { status: "payee", goods: 0, fee: 1000, kind: "colis", paidAt: "2026-12-01T10:00:00.000Z" },
        {
          status: "payee",
          goods: 2000,
          fee: 500,
          kind: "repas",
          createdAt: "2026-12-02T10:00:00.000Z",
        },
        {
          status: "payee",
          goods: 6000,
          fee: 1000,
          kind: "course",
          paidAt: "2026-11-20T10:00:00.000Z",
        },
        {
          status: "en_livraison",
          goods: 3000,
          fee: 1000,
          kind: "repas",
          paidAt: "2026-12-03T11:00:00.000Z",
        },
      ],
      new Date("2026-12-03T12:00:00.000Z"),
    );

    expect(stats.paid).toBe(4);
    expect(stats.total).toBe(16500);
    expect(stats.average).toBe(4125);
    expect(stats.last7Days).toBe(9500);
    expect(stats.byKind.map(({ kind, amount }) => [kind, amount])).toEqual([
      ["course", 7000],
      ["restaurant", 6000],
      ["repas", 2500],
      ["colis", 1000],
    ]);
    expect(stats.byDay.map(({ amount }) => amount)).toEqual([0, 0, 0, 0, 1000, 2500, 6000]);
  });

  it("returns zero totals when there are no paid orders", () => {
    const stats = customerSpendingStats(
      [
        { status: "en_attente", goods: 2500, fee: 500, kind: "repas" },
        { status: "annulee", goods: 3000, fee: 500, kind: "colis" },
      ],
      new Date("2026-12-03T12:00:00.000Z"),
    );

    expect(stats.paid).toBe(0);
    expect(stats.total).toBe(0);
    expect(stats.average).toBe(0);
    expect(stats.last7Days).toBe(0);
    expect(stats.byKind).toEqual([]);
    expect(stats.byDay).toHaveLength(7);
    expect(stats.byDay.every(({ amount }) => amount === 0)).toBe(true);
  });
});
