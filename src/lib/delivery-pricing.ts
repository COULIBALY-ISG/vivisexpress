export type DeliveryZoneRate = {
  quartier: string;
  zone: string;
  base_fee: number;
  included_distance_km: number;
  per_km_fee: number;
  night_surcharge: number;
  accessibility_surcharge: number;
};

export type DeliveryRateQuote = {
  quartier: string;
  zone: string;
  distanceKm: number;
  baseFee: number;
  distanceFee: number;
  nightFee: number;
  accessibilityFee: number;
  surchargeFee: number;
  night: boolean;
  difficultAccess: boolean;
  fee: number;
};

export const DELIVERY_ZONES = [
  {
    id: "centre",
    name: "Zone 1 : Centre",
    shortName: "Centre",
    description: "Cœur commercial et administratif, trajets courts",
    defaultFee: 500,
    quartiers: [
      "Commerce", "Koko Nord", "Koko Sud", "Delafosse", "Banafro", "Dem",
      "Administratif", "Soba", "Air France", "Sinistré", "Quartier 14",
      "Petit Paris", "Résidentiel 1", "Résidentiel 2",
    ],
  },
  {
    id: "intermediaire",
    name: "Zone 2 : Intermédiaire",
    shortName: "Intermédiaire",
    description: "Quartiers résidentiels proches et extensions directes",
    defaultFee: 750,
    quartiers: [
      "Ahoussabougou", "Zone Industrielle", "Petit Paris Extension", "Oualéné",
      "Sinistré Extension", "Tiékélézo", "Mancory", "Belle Ville",
      "Logokaha Résidentiel", "Gongaha", "Mont Korhogo Ordinaire",
    ],
  },
  {
    id: "peripherie",
    name: "Zone 3 : Périphérie",
    shortName: "Périphérie",
    description: "Nouveaux quartiers et zones éloignées",
    defaultFee: 1200,
    quartiers: [
      "Cocody", "Nagnemougo", "Résidentiel 3", "Sinzoribougou", "Lognon",
      "Natiokobadara", "Natiokobadara Extension", "Kassimé", "Tiékélézo Extension",
      "Promatolo", "Lalorion", "Logokaha", "Téguéré",
    ],
  },
] as const;

export type DeliveryZoneId = (typeof DELIVERY_ZONES)[number]["id"];

export function getDeliveryZoneId(value: string): DeliveryZoneId | null {
  const normalized = normalizeNeighborhood(value);
  return DELIVERY_ZONES.find((zone) =>
    normalized === normalizeNeighborhood(zone.name)
    || normalized === normalizeNeighborhood(zone.shortName),
  )?.id ?? null;
}

export function getDefaultDeliveryZoneId(quartier: string): DeliveryZoneId | null {
  const normalized = normalizeNeighborhood(quartier);
  return DELIVERY_ZONES.find((zone) =>
    zone.quartiers.some((name) => normalizeNeighborhood(name) === normalized),
  )?.id ?? null;
}

export function isNightDelivery(date = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Abidjan",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date));
  return hour >= 21 || hour < 6;
}

export function normalizeNeighborhood(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("fr");
}

export function straightLineDistanceKm(
  from: { lat: number | null | undefined; lng: number | null | undefined },
  to: { lat: number | null | undefined; lng: number | null | undefined },
) {
  if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) return 0;
  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = toRadians(to.lat - from.lat);
  const longitudeDelta = toRadians(to.lng - from.lng);
  const fromLatitude = toRadians(from.lat);
  const toLatitude = toRadians(to.lat);
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  const angle = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(Math.max(0, 1 - haversine)));
  return Math.round(6371.0088 * angle * 100) / 100;
}

export function calculateDeliveryRate(
  rule: DeliveryZoneRate,
  input: { distanceKm: number; night: boolean; difficultAccess: boolean },
): DeliveryRateQuote {
  const extraDistanceKm = Math.max(0, input.distanceKm - Number(rule.included_distance_km));
  const distanceFee = extraDistanceKm > 0
    ? Math.ceil(extraDistanceKm * Number(rule.per_km_fee) - 1e-9)
    : 0;
  const nightFee = input.night ? Number(rule.night_surcharge) : 0;
  const accessibilityFee = input.difficultAccess ? Number(rule.accessibility_surcharge) : 0;
  const surchargeFee = Math.max(nightFee, accessibilityFee);
  return {
    quartier: rule.quartier,
    zone: rule.zone,
    distanceKm: input.distanceKm,
    baseFee: Number(rule.base_fee),
    distanceFee,
    nightFee,
    accessibilityFee,
    surchargeFee,
    night: input.night,
    difficultAccess: input.difficultAccess,
    fee: Number(rule.base_fee) + distanceFee + surchargeFee,
  };
}
