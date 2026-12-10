import type { RestaurantCategory } from "@/lib/restaurant-categories";

export const BUSINESS_CATEGORIES = [
  {
    id: "grillades_braises",
    label: "Grillades et Braises",
    specialties: [
      { id: "choukouya_braisseries", label: "Choukouya & Braisseries", placeholder: "Ex. Choukouyadrome du Quartier 14" },
      { id: "poulet_braise_alloco", label: "Poulet Braisé & Alloco", placeholder: "Ex. Poulet Braisé Chez Aminata" },
      { id: "poissons_braises", label: "Poissons Braisés", placeholder: "Ex. Poisson Braisé du Petit Paris" },
    ],
  },
  {
    id: "restauration_locale",
    label: "Restauration Locale et Traditionnelle",
    specialties: [
      { id: "maquis_restaurants", label: "Maquis & Restaurants", placeholder: "Ex. Maquis Le Poro" },
      { id: "garbadromes", label: "Garbadromes", placeholder: "Ex. Garbadrome Chez Moussa" },
      { id: "kiosques", label: "Kiosques", placeholder: "Ex. Kiosque du Quartier 14" },
      { id: "salon_the_cafeterias", label: "Salon de thé & Cafétérias", placeholder: "Ex. Cafétéria La Paix" },
    ],
  },
  {
    id: "restauration_rapide",
    label: "Restauration Rapide (Fast-Food)",
    specialties: [
      { id: "burgers", label: "Burgers", placeholder: "Ex. Burger House Korhogo" },
      { id: "tacos_chawarmas", label: "Tacos & Chawarmas", placeholder: "Ex. Tacos du Centre" },
      { id: "pizzerias", label: "Pizzerias", placeholder: "Ex. Pizzeria du Quartier 14" },
      { id: "rotisseries", label: "Rôtisseries", placeholder: "Ex. Rôtisserie La Braise" },
    ],
  },
  {
    id: "patisserie_glaces_boissons",
    label: "Pâtisserie, Glaces et Boissons",
    specialties: [
      { id: "boulangeries_patisseries", label: "Boulangeries & Pâtisseries", placeholder: "Ex. Pâtisserie du Centre" },
      { id: "glaciers_jus_naturels", label: "Glaciers & Jus naturels", placeholder: "Ex. Les Jus de Natio" },
      { id: "depots_boissons_caves", label: "Dépôts de boissons & Caves", placeholder: "Ex. Cave du Petit Paris" },
    ],
  },
  {
    id: "courses_alimentation",
    label: "Courses et Alimentation (Épicerie)",
    specialties: [
      { id: "supermarches_superettes", label: "Supermarchés & Supérettes", placeholder: "Ex. Supérette de Soba" },
      { id: "boucheries_poissonneries", label: "Boucheries & Poissonneries", placeholder: "Ex. Boucherie du Marché" },
      { id: "fruits_legumes", label: "Fruits & Légumes", placeholder: "Ex. Fruits et Légumes de Koko" },
    ],
  },
] as const;

export type BusinessCategoryId = (typeof BUSINESS_CATEGORIES)[number]["id"];
export type BusinessSpecialtyId = (typeof BUSINESS_CATEGORIES)[number]["specialties"][number]["id"];

export const BUSINESS_SPECIALTIES = BUSINESS_CATEGORIES.flatMap((category) =>
  category.specialties.map((specialty) => ({ ...specialty, categoryId: category.id })),
);

export function businessCategoryLabel(id: string | null | undefined) {
  return BUSINESS_CATEGORIES.find((category) => category.id === id)?.label ?? null;
}

export function businessSpecialtyLabel(id: string | null | undefined) {
  return BUSINESS_SPECIALTIES.find((specialty) => specialty.id === id)?.label ?? null;
}

export function businessSpecialtyPlaceholder(id: string | null | undefined) {
  return BUSINESS_SPECIALTIES.find((specialty) => specialty.id === id)?.placeholder
    ?? "Ex. Commerce du Quartier 14";
}

export function isBusinessSpecialtyForCategory(
  category: string | null | undefined,
  specialty: string | null | undefined,
) {
  return BUSINESS_CATEGORIES.some((item) =>
    item.id === category && item.specialties.some((candidate) => candidate.id === specialty),
  );
}

export function toRestaurantCategory(
  category: string | null | undefined,
  specialty: string | null | undefined,
): RestaurantCategory | null {
  if (category === "grillades_braises") {
    return specialty === "choukouya_braisseries" ? "choukouya_braises" : "grillades";
  }
  if (category === "restauration_locale") {
    return specialty === "garbadromes" ? "garbadromes" : "maquis";
  }
  if (category === "restauration_rapide") return "fast_food";
  return null;
}
