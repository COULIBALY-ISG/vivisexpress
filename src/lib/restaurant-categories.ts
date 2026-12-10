export const RESTAURANT_CATEGORIES = [
  { id: "fast_food", label: "Fast Food" },
  { id: "choukouya_braises", label: "Choukouya & Braises" },
  { id: "garbadromes", label: "Garbadromes" },
  { id: "grillades", label: "Grillades" },
  { id: "maquis", label: "Maquis" },
] as const;

export type RestaurantCategory = (typeof RESTAURANT_CATEGORIES)[number]["id"];

export function restaurantCategoryLabel(category: string | null | undefined) {
  return RESTAURANT_CATEGORIES.find((item) => item.id === category)?.label ?? null;
}
