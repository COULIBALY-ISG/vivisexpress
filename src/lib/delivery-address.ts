export type DeliveryAddressParts = { neighborhood: string; details: string };

export function splitDeliveryAddress(address: string): DeliveryAddressParts {
  const normalized = address.trim();
  const match = normalized.match(/^Quartier\s+(.+?)(?:\s+·\s+([\s\S]*))?$/i);
  if (!match) return { neighborhood: "", details: normalized };
  return { neighborhood: match[1]?.trim() ?? "", details: match[2]?.trim() ?? "" };
}

export function composeDeliveryAddress(neighborhood: string, details: string) {
  const cleanNeighborhood = neighborhood.trim().replace(/^Quartier\s+/i, "");
  const cleanDetails = details.trim();
  const label = cleanNeighborhood ? `Quartier ${cleanNeighborhood}` : "";
  return [label, cleanDetails].filter(Boolean).join(" · ").slice(0, 200);
}
