import { describe, expect, it } from "vitest";
import { calculateDeliveryRate, normalizeNeighborhood, straightLineDistanceKm } from "@/lib/delivery-pricing";

describe("delivery zone pricing", () => {
  it("normalizes accents and case when matching a neighborhood", () => {
    expect(normalizeNeighborhood("  Résidentiel  ")).toBe("residentiel");
    expect(normalizeNeighborhood("RESIDENTIEL")).toBe("residentiel");
  });

  it("adds distance and one shared night or difficult-access surcharge", () => {
    expect(calculateDeliveryRate({
      quartier: "Koko", zone: "Centre", base_fee: 500, included_distance_km: 2,
      per_km_fee: 250, night_surcharge: 300, accessibility_surcharge: 200,
    }, { distanceKm: 3.2, night: true, difficultAccess: true })).toEqual({
      quartier: "Koko", zone: "Centre", distanceKm: 3.2, baseFee: 500,
      distanceFee: 300, nightFee: 300, accessibilityFee: 200, surchargeFee: 300,
      night: true, difficultAccess: true, fee: 1100,
    });
  });

  it("does not charge kilometer fees inside the included distance", () => {
    const quote = calculateDeliveryRate({
      quartier: "Soba", zone: "Nord", base_fee: 750, included_distance_km: 4,
      per_km_fee: 200, night_surcharge: 500, accessibility_surcharge: 250,
    }, { distanceKm: 2, night: false, difficultAccess: false });
    expect(quote.fee).toBe(750);
    expect(quote.distanceFee).toBe(0);
  });

  it("calculates GPS distance on the server and treats missing GPS as zone-only pricing", () => {
    expect(straightLineDistanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBe(111.2);
    expect(straightLineDistanceKm({ lat: null, lng: null }, { lat: 0, lng: 1 })).toBe(0);
  });
});
