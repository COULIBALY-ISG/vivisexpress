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
  night: boolean;
  difficultAccess: boolean;
  fee: number;
};

export function normalizeNeighborhood(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("fr");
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
  return {
    quartier: rule.quartier,
    zone: rule.zone,
    distanceKm: input.distanceKm,
    baseFee: Number(rule.base_fee),
    distanceFee,
    nightFee,
    accessibilityFee,
    night: input.night,
    difficultAccess: input.difficultAccess,
    fee: Number(rule.base_fee) + distanceFee + nightFee + accessibilityFee,
  };
}
