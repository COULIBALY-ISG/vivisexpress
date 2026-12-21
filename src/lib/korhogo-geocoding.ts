import type { MapCoordinate } from "@/components/korhogo-map";

type ReverseResult = {
  display_name?: string;
  address?: Record<string, string | undefined>;
};

const cache = new Map<string, ReverseResult>();
let lastRequestAt = 0;
let requestQueue = Promise.resolve();

export function reverseGeocodeKorhogo(coordinate: MapCoordinate): Promise<ReverseResult> {
  const key = `${coordinate.lat.toFixed(4)},${coordinate.lng.toFixed(4)}`;
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);

  const task = requestQueue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastRequestAt));
    if (wait) await new Promise((resolve) => window.setTimeout(resolve, wait));
    lastRequestAt = Date.now();
    const url = new URL(import.meta.env["VITE_OSM_NOMINATIM_URL"]?.trim() || "https://nominatim.openstreetmap.org/reverse");
    url.search = new URLSearchParams({
      format: "jsonv2",
      lat: String(coordinate.lat),
      lon: String(coordinate.lng),
      zoom: "18",
      "accept-language": "fr",
      addressdetails: "1",
    }).toString();
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("La recherche de quartier est momentanément indisponible.");
    const result = await response.json() as ReverseResult;
    cache.set(key, result);
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    return result;
  });
  requestQueue = task.then(() => undefined, () => undefined);
  return task;
}

export function nearestAddressLabel(result: ReverseResult) {
  const address = result.address;
  if (!address) return "";
  return address["neighbourhood"] ?? address["suburb"] ?? address["quarter"] ?? address["city_district"] ?? address["village"] ?? address["town"] ?? address["city"] ?? "";
}
