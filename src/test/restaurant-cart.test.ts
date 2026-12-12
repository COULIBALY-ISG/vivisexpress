import { describe, expect, it, vi } from "vitest";
import { clearRestaurantCart, parseRestaurantCart, readRestaurantCart, writeRestaurantCart } from "@/lib/restaurant-cart";

function createStorage(seed: Record<string, string> = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: vi.fn((key: string) => values.delete(key)),
  };
}

describe("restaurant guest cart persistence", () => {
  it("round-trips the restaurant, quantities, and selected options", () => {
    const storage = createStorage();
    const snapshot = {
      restaurantId: "restaurant-1",
      quantities: { burger: 2, fries: 1 },
      optionIds: { burger: ["cheese", "spicy"] },
    };

    writeRestaurantCart(snapshot, storage);

    expect(readRestaurantCart(storage)).toEqual(snapshot);
  });

  it("rejects malformed data and discards invalid quantities", () => {
    expect(parseRestaurantCart("not-json")).toBeNull();
    expect(parseRestaurantCart(JSON.stringify({ restaurantId: "x", quantities: { burger: 0, fries: 2.5 } }))).toBeNull();
    expect(parseRestaurantCart(JSON.stringify({ restaurantId: "x", quantities: { burger: 2, fries: 101 } }))).toEqual({
      restaurantId: "x",
      quantities: { burger: 2 },
      optionIds: {},
    });
  });

  it("clears the persisted cart after order completion or an explicit clear", () => {
    const storage = createStorage();
    writeRestaurantCart({ restaurantId: "restaurant-1", quantities: { burger: 1 }, optionIds: {} }, storage);

    clearRestaurantCart(storage);

    expect(readRestaurantCart(storage)).toBeNull();
  });

  it("leaves the in-memory flow unaffected when browser storage throws", () => {
    const brokenStorage = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("full"); },
      removeItem: () => { throw new Error("blocked"); },
    };
    const snapshot = { restaurantId: "restaurant-1", quantities: { burger: 1 }, optionIds: {} };

    expect(readRestaurantCart(brokenStorage)).toBeNull();
    expect(() => writeRestaurantCart(snapshot, brokenStorage)).not.toThrow();
    expect(() => clearRestaurantCart(brokenStorage)).not.toThrow();
  });
});
