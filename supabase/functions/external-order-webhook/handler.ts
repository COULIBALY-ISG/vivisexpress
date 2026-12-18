type ExternalItem = { name: string; quantity: number; unit_price: number };
type ExternalOrderPayload = {
  external_order_ref?: unknown;
  customer_name?: unknown;
  customer_phone?: unknown;
  delivery_neighborhood?: unknown;
  delivery_address_details?: unknown;
  items?: unknown;
  items_total_fcfa?: unknown;
  payment_status?: unknown;
  payment_method?: unknown;
};

type CreateDatabaseClient = (url: string, serviceKey: string) => any;
type ReadEnvironment = (name: string) => string | undefined;

const json = (body: Record<string, unknown>, status: number) => Response.json(body, {
  status,
  headers: { "Cache-Control": "no-store" },
});

function normalizeNeighborhood(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("fr");
}

function isText(value: unknown, max: number) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= max;
}

function normalizePaymentMethod(value: unknown) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "especes";
  const methods: Record<string, string> = {
    especes: "especes", espèces: "especes", cash: "especes",
    wave: "wave", orange_money: "orange_money", "orange money": "orange_money",
    mtn_momo: "mtn_momo", "mtn momo": "mtn_momo", moov_money: "moov_money", "moov money": "moov_money",
  };
  return methods[normalized] ?? null;
}

function normalizePaymentStatus(value: unknown) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "unpaid";
  // CELO labels an order with no prior collection as cash_on_delivery.
  // VIVIS records it as unpaid and collects the selected cash method at delivery.
  if (normalized === "cash_on_delivery") return "unpaid";
  return new Set(["paid_mobile_money", "paid_cash", "unpaid", "pending"]).has(normalized)
    ? normalized
    : null;
}

async function hashApiKey(apiKey: string) {
  const bytes = new TextEncoder().encode(apiKey);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readBodyLimited(request: Request, maxBytes: number) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("PAYLOAD_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export function createExternalOrderWebhookHandler(
  createDatabaseClient: CreateDatabaseClient,
  readEnvironment: ReadEnvironment,
) {
  return async (request: Request) => {
  if (request.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  if (Number(request.headers.get("content-length") ?? 0) > 65_536) return json({ error: "Le contenu dépasse la taille autorisée." }, 413);

  const apiKey = request.headers.get("x-api-key")
    ?? /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]
    ?? "";
  if (!apiKey.startsWith("vivis_live_kgo_") || apiKey.length > 100) {
    return json({ error: "Clé API manquante ou invalide." }, 401);
  }

  const supabaseUrl = readEnvironment("SUPABASE_URL");
  const serviceKey = readEnvironment("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Service API momentanément indisponible." }, 503);
  const db = createDatabaseClient(supabaseUrl, serviceKey);
  const apiKeyHash = await hashApiKey(apiKey);

  const { data: restaurant, error: restaurantError } = await db.from("restaurants")
    .select("id,nom,api_integration_enabled,api_key_hash,api_dispatch_mode")
    .eq("api_key_hash", apiKeyHash).maybeSingle();
  if (restaurantError) {
    console.error("[External order API] Merchant credential lookup failed", restaurantError.code);
    return json({ error: "Impossible de vérifier l’intégration." }, 503);
  }
  if (!restaurant) return json({ error: "Clé API invalide." }, 401);
  if (!restaurant.api_integration_enabled) return json({ error: "Cette intégration est désactivée." }, 403);

  const { data: withinLimit, error: rateError } = await db.rpc("consume_external_api_rate_limit", {
    _api_key_hash: apiKeyHash,
    _limit: 60,
  });
  if (rateError) {
    console.error("[External order API] Rate limit check failed", rateError.code);
    return json({ error: "Service API momentanément indisponible." }, 503);
  }
  if (withinLimit !== true) return json({ error: "Trop de requêtes. Réessayez dans une minute." }, 429);

  let payload: ExternalOrderPayload;
  try {
    payload = JSON.parse(await readBodyLimited(request, 65_536)) as ExternalOrderPayload;
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return json({ error: "Le contenu dépasse la taille autorisée." }, 413);
    }
    if (Number(request.headers.get("content-length") ?? 0) > 65_536) return json({ error: "Le contenu dépasse la taille autorisée." }, 413);
    return json({ error: "Le corps de la requête doit être un JSON valide." }, 400);
  }

  if (!isText(payload.external_order_ref, 120)
    || !isText(payload.customer_name, 120)
    || !isText(payload.customer_phone, 24)
    || !isText(payload.delivery_neighborhood, 100)
    || !Number.isSafeInteger(payload.items_total_fcfa)
    || (payload.items_total_fcfa as number) < 0
    || (payload.items_total_fcfa as number) > 100_000_000
    || !Array.isArray(payload.items)
    || payload.items.length < 1 || payload.items.length > 50) {
    return json({ error: "Les champs obligatoires ou le total de la commande sont invalides." }, 422);
  }

  const customerPhone = (payload.customer_phone as string).replace(/[\s().-]/g, "");
  if (!/^\+2250\d{9}$/.test(customerPhone)) {
    return json({ error: "Le téléphone doit être un numéro ivoirien au format +2250700000000." }, 422);
  }

  const items: ExternalItem[] = [];
  let calculatedTotal = 0;
  for (const raw of payload.items) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return json({ error: "Une ligne d’article est invalide." }, 422);
    const item = raw as Record<string, unknown>;
    if (!isText(item.name, 160)
      || !Number.isSafeInteger(item.quantity) || (item.quantity as number) < 1 || (item.quantity as number) > 100
      || !Number.isSafeInteger(item.unit_price) || (item.unit_price as number) < 0 || (item.unit_price as number) > 10_000_000) {
      return json({ error: "Chaque article doit avoir un nom, une quantité et un prix FCFA valides." }, 422);
    }
    const normalizedItem = {
      name: (item.name as string).trim(),
      quantity: item.quantity as number,
      unit_price: item.unit_price as number,
    };
    calculatedTotal += normalizedItem.quantity * normalizedItem.unit_price;
    items.push(normalizedItem);
  }
  if (!Number.isSafeInteger(calculatedTotal) || calculatedTotal !== payload.items_total_fcfa) {
    return json({ error: "Le total transmis ne correspond pas au détail des articles." }, 422);
  }

  const paymentStatus = normalizePaymentStatus(payload.payment_status);
  if (!paymentStatus) {
    return json({ error: "Le statut de paiement n’est pas pris en charge." }, 422);
  }
  const paymentMethod = normalizePaymentMethod(payload.payment_method);
  if (!paymentMethod) return json({ error: "Le moyen de paiement n’est pas pris en charge." }, 422);
  const neighborhoodInput = (payload.delivery_neighborhood as string).trim();
  const addressDetails = isText(payload.delivery_address_details, 300)
    ? (payload.delivery_address_details as string).trim()
    : "Repère non précisé";

  const { data: rates, error: deliveryRateError } = await db.from("delivery_zone_rates")
    .select("quartier")
    .eq("active", true);
  if (deliveryRateError) {
    console.error("[External order API] Delivery rates lookup failed", deliveryRateError.code);
    return json({ error: "Impossible de calculer les frais de livraison." }, 503);
  }
  const matchedRate = (rates ?? []).find((row) => normalizeNeighborhood(row.quartier) === normalizeNeighborhood(neighborhoodInput));

  const { data: result, error: createError } = await db.rpc("create_external_restaurant_order", {
    _api_key_hash: apiKeyHash,
    _restaurant_id: restaurant.id,
    _external_order_ref: (payload.external_order_ref as string).trim(),
    _customer_name: (payload.customer_name as string).trim(),
    _customer_phone: customerPhone,
    _delivery_neighborhood: matchedRate?.quartier ?? neighborhoodInput,
    _delivery_address_details: addressDetails,
    _items: items,
    _items_total_fcfa: calculatedTotal,
    _payment_status: paymentStatus,
    _payment_method: paymentMethod,
  });
  if (createError || !result || typeof result !== "object") {
    const reason = createError?.message ?? "Impossible de créer la livraison.";
    if (/quartier|tarif/i.test(reason)) return json({ error: reason }, 422);
    if (/paiement|moyen de paiement/i.test(reason)) return json({ error: reason }, 422);
    if (/commande externe invalide|ligne externe invalide|quantité|total des articles|fermé|inactif/i.test(reason)) return json({ error: reason }, 422);
    console.error("[External order API] Order creation failed", createError?.code);
    return json({ error: "Impossible de créer la livraison. Vérifiez le payload et réessayez." }, 503);
  }

  const response = result as Record<string, unknown>;
  return json({
    // CELO's current adapter consumes these protocol-neutral names.
    delivery_id: response["order_id"],
    delivery_fee: response["delivery_fee_fcfa"],
    vivis_order_id: response["order_id"],
    vivis_order_ref: response["reference"],
    external_order_ref: (payload.external_order_ref as string).trim(),
    delivery_fee_fcfa: response["delivery_fee_fcfa"],
    items_total_fcfa: response["items_total_fcfa"],
    status: response["status"],
    dispatch_mode: restaurant.api_dispatch_mode,
    duplicate: response["duplicate"] === true,
  }, response["duplicate"] === true ? 200 : 201);
  };
}
