import type { RestaurantCategory } from "@/lib/restaurant-categories";

export const BUSINESS_CATEGORIES = [
  {
    id: "grillades_braises",
    label: "Grillades et Braises",
    specialties: [
      { id: "choukouya_braisseries", label: "Choukouya & Braisseries", placeholder: "Ex. Choukouyadrome du Quartier 14" },
      { id: "poulet_braise_alloco", label: "Poulet Braisé & Alloco", placeholder: "Ex. Poulet Braisé Chez Aminata" },
      { id: "poissons_braises", label: "Poissons Braisés", placeholder: "Ex. Poisson Braisé du Petit Paris" },
      { id: "brochettes_grillees", label: "Brochettes & grillades", placeholder: "Ex. Brochettes de Koko" },
      { id: "mechoui_grillades_mixtes", label: "Méchoui & grillades mixtes", placeholder: "Ex. Grillades mixtes du Centre" },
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
      { id: "attieke_poisson", label: "Attiéké & poisson", placeholder: "Ex. Attiéké Poisson du Marché" },
      { id: "foutou_sauces", label: "Foutou & sauces", placeholder: "Ex. Foutou Chez Awa" },
      { id: "placali_sauces", label: "Placali & sauces", placeholder: "Ex. Placali de Soba" },
      { id: "riz_plats_sauce", label: "Riz & plats en sauce", placeholder: "Ex. Les Plats de Natio" },
      { id: "alloco_banane", label: "Alloco & banane plantain", placeholder: "Ex. Alloco de Koko" },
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
      { id: "poulet_frit_wings", label: "Poulet frit & wings", placeholder: "Ex. Chicken Express Korhogo" },
      { id: "sandwichs_paninis", label: "Sandwichs & paninis", placeholder: "Ex. Panini du Centre" },
      { id: "crepes_gaufres", label: "Crêpes & gaufres", placeholder: "Ex. Crêperie de Soba" },
      { id: "pates_nouilles", label: "Pâtes & nouilles", placeholder: "Ex. Pasta Corner Korhogo" },
      { id: "snacks_petite_restauration", label: "Snacks & petite restauration", placeholder: "Ex. Snack du Petit Paris" },
    ],
  },
  {
    id: "patisserie_glaces_boissons",
    label: "Pâtisserie, Glaces et Boissons",
    specialties: [
      { id: "boulangeries_patisseries", label: "Boulangeries & Pâtisseries", placeholder: "Ex. Pâtisserie du Centre" },
      { id: "glaciers_jus_naturels", label: "Glaciers & Jus naturels", placeholder: "Ex. Les Jus de Natio" },
      { id: "depots_boissons_caves", label: "Dépôts de boissons & Caves", placeholder: "Ex. Cave du Petit Paris" },
      { id: "confiseries_chocolateries", label: "Confiseries & chocolateries", placeholder: "Ex. Douceurs de Korhogo" },
      { id: "cafes_coffee_shops", label: "Cafés & coffee shops", placeholder: "Ex. Café du Centre" },
      { id: "produits_laitiers_frais", label: "Produits laitiers & frais", placeholder: "Ex. Fraîcheur de Koko" },
    ],
  },
  {
    id: "courses_alimentation",
    label: "Courses et Alimentation (Épicerie)",
    specialties: [
      { id: "supermarches_superettes", label: "Supermarchés & Supérettes", placeholder: "Ex. Supérette de Soba" },
      { id: "epiceries_generales", label: "Épiceries & alimentation générale", placeholder: "Ex. Épicerie du Quartier 14" },
      { id: "boucheries_poissonneries", label: "Boucheries & Poissonneries", placeholder: "Ex. Boucherie du Marché" },
      { id: "fruits_legumes", label: "Fruits & Légumes", placeholder: "Ex. Fruits et Légumes de Koko" },
      { id: "cereales_produits_locaux", label: "Céréales & produits locaux", placeholder: "Ex. Céréales du Poro" },
      { id: "produits_surgeles", label: "Produits surgelés", placeholder: "Ex. Surgelés du Centre" },
    ],
  },
  {
    id: "boutiques_specialisees",
    label: "Boutiques et commerces spécialisés",
    specialties: [
      { id: "telephonie_accessoires", label: "Téléphonie & accessoires", placeholder: "Ex. Mobile Shop Korhogo" },
      { id: "mode_vetements_chaussures", label: "Vêtements & chaussures", placeholder: "Ex. Boutique Élégance" },
      { id: "cosmetiques_beaute", label: "Cosmétiques & beauté", placeholder: "Ex. Beauté du Poro" },
      { id: "maison_decoration", label: "Maison & décoration", placeholder: "Ex. La Maison de Koko" },
      { id: "electronique_electromenager", label: "Électronique & électroménager", placeholder: "Ex. Électro Korhogo" },
      { id: "quincaillerie_bricolage", label: "Quincaillerie & bricolage", placeholder: "Ex. Quincaillerie du Centre" },
      { id: "librairies_papeteries", label: "Librairies & papeteries", placeholder: "Ex. Librairie du Poro" },
      { id: "artisanat_cadeaux", label: "Artisanat & cadeaux", placeholder: "Ex. Artisanat de Korhogo" },
    ],
  },
] as const;

export type BusinessCategoryId = (typeof BUSINESS_CATEGORIES)[number]["id"];
export type BusinessSpecialtyId = (typeof BUSINESS_CATEGORIES)[number]["specialties"][number]["id"];
export const BUSINESS_SPECIALTY_CUSTOM_VALUE = "__custom__";

export const BUSINESS_SPECIALTIES = BUSINESS_CATEGORIES.flatMap((category) =>
  category.specialties.map((specialty) => ({ ...specialty, categoryId: category.id })),
);

export function businessCategoryLabel(id: string | null | undefined) {
  return BUSINESS_CATEGORIES.find((category) => category.id === id)?.label ?? null;
}

export function businessSpecialtyLabel(id: string | null | undefined) {
  if (!id || id === BUSINESS_SPECIALTY_CUSTOM_VALUE) return null;
  return BUSINESS_SPECIALTIES.find((specialty) => specialty.id === id)?.label ?? id;
}

export function businessSpecialtyPlaceholder(id: string | null | undefined) {
  return BUSINESS_SPECIALTIES.find((specialty) => specialty.id === id)?.placeholder
    ?? "Ex. Commerce du Quartier 14";
}

export function isValidBusinessSpecialtyInput(specialty: string | null | undefined) {
  const value = specialty?.trim() ?? "";
  return value !== BUSINESS_SPECIALTY_CUSTOM_VALUE && value.length >= 2 && value.length <= 100;
}

export function resolveBusinessSpecialtyValue(specialty: string | null | undefined) {
  return specialty === BUSINESS_SPECIALTY_CUSTOM_VALUE ? "" : (specialty ?? "").trim();
}

export function isBusinessSpecialtyForCategory(
  category: string | null | undefined,
  specialty: string | null | undefined,
) {
  if (!category || !isValidBusinessSpecialtyInput(specialty)) return false;
  const knownSpecialty = BUSINESS_SPECIALTIES.find((candidate) => candidate.id === specialty?.trim());
  if (knownSpecialty) return knownSpecialty.categoryId === category;
  return BUSINESS_CATEGORIES.some((item) => item.id === category);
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
