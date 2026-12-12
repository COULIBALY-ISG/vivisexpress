export type RestaurantCartSnapshot = {
  restaurantId: string;
  quantities: Record<string, number>;
  optionIds: Record<string, string[]>;
};

const RESTAURANT_CART_KEY = "vivis.restaurant-cart.v1";

function getSessionStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function parseRestaurantCart(value: string | null | undefined): RestaurantCartSnapshot | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record["restaurantId"] !== "string" || !record["restaurantId"].trim()) return null;
    if (!record["quantities"] || typeof record["quantities"] !== "object" || Array.isArray(record["quantities"])) return null;

    const quantities: Record<string, number> = {};
    for (const [dishId, rawQuantity] of Object.entries(record["quantities"])) {
      if (typeof rawQuantity === "number" && Number.isInteger(rawQuantity) && rawQuantity > 0 && rawQuantity <= 100) {
        quantities[dishId] = rawQuantity;
      }
    }
    if (Object.keys(quantities).length === 0) return null;

    const rawOptions = record["optionIds"] && typeof record["optionIds"] === "object" && !Array.isArray(record["optionIds"])
      ? record["optionIds"] as Record<string, unknown>
      : {};
    const optionIds: Record<string, string[]> = {};
    for (const [dishId, rawIds] of Object.entries(rawOptions)) {
      if (quantities[dishId] && Array.isArray(rawIds)) {
        optionIds[dishId] = [...new Set(rawIds.filter((id): id is string => typeof id === "string" && id.length > 0))].slice(0, 20);
      }
    }

    return { restaurantId: record["restaurantId"].trim(), quantities, optionIds };
  } catch {
    return null;
  }
}

export function readRestaurantCart(storage: Pick<Storage, "getItem"> | null = getSessionStorage()): RestaurantCartSnapshot | null {
  if (!storage) return null;
  try {
    return parseRestaurantCart(storage.getItem(RESTAURANT_CART_KEY));
  } catch {
    return null;
  }
}

export function writeRestaurantCart(
  snapshot: RestaurantCartSnapshot | null,
  storage: Pick<Storage, "setItem" | "removeItem"> | null = getSessionStorage(),
): void {
  if (!storage) return;
  try {
    const cleanSnapshot = snapshot && parseRestaurantCart(JSON.stringify(snapshot));
    if (!cleanSnapshot) storage.removeItem(RESTAURANT_CART_KEY);
    else storage.setItem(RESTAURANT_CART_KEY, JSON.stringify(cleanSnapshot));
  } catch {
    // Storage can be disabled or full; the in-memory cart remains usable.
  }
}

export function clearRestaurantCart(storage: Pick<Storage, "removeItem"> | null = getSessionStorage()): void {
  try {
    storage?.removeItem(RESTAURANT_CART_KEY);
  } catch {
    // Clearing browser storage must never prevent checkout from succeeding.
  }
}
