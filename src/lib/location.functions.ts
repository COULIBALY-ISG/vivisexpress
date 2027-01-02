import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { CustomerDeliveryLocation } from "@/lib/vivis";

const codeSchema = z.string().trim().min(1).max(64);
const activeDeliveryStatuses = ["acceptee", "en_preparation", "prete", "chauffeur_assigne", "retiree", "en_livraison"];
const customerRoles = ["client", "restaurant", "particulier"];

async function identify(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  return identifyAppSession(code.toUpperCase());
}

async function identifyDriverGpsActor(code: string) {
  const { getCurrentAppIdentity } = await import("@/lib/auth-session.server");
  const identity = await getCurrentAppIdentity();
  const requestedCode = code.toUpperCase();
  if (identity.role === "admin" && identity.baseRole !== "ceo") return { identity, driverCode: null };
  if (identity.role === "livreur" && identity.code === requestedCode) {
    return { identity, driverCode: identity.code };
  }
  if (identity.baseRole === "ceo" && identity.allowedRoles.includes("driver")
    && identity.linkedDriverCode === requestedCode) {
    return { identity, driverCode: requestedCode };
  }
  throw new Error("Réservé au livreur associé à cette course");
}

const locationInput = z.object({
  code: codeSchema,
  address: z.string().trim().max(200).default(""),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
}).refine((value) => (value.lat === null) === (value.lng === null), {
  message: "La latitude et la longitude doivent être renseignées ensemble",
}).refine((value) => value.address.length > 0 || value.lat !== null, {
  message: "Indiquez une adresse ou partagez votre position GPS",
});

export const getCustomerDeliveryLocation = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }): Promise<CustomerDeliveryLocation | null> => {
    const me = await identify(data.code);
    if (!customerRoles.includes(me.role)) throw new Error("Réservé aux comptes clients");
    const { data: location, error } = await me.db.from("customer_delivery_locations")
      .select("address,lat,lng")
      .eq("client_code", me.code)
      .maybeSingle();
    if (error) throw new Error("Impossible de charger votre adresse de livraison");
    return location
      ? { address: location.address, lat: location.lat, lng: location.lng }
      : null;
  });

export const saveCustomerDeliveryLocation = createServerFn({ method: "POST" })
  .inputValidator((value) => locationInput.parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!customerRoles.includes(me.role)) throw new Error("Réservé aux comptes clients");
    const payload = {
      client_code: me.code,
      address: data.address,
      lat: data.lat,
      lng: data.lng,
      updated_at: new Date().toISOString(),
    };
    const { data: location, error } = await me.db.from("customer_delivery_locations")
      .upsert(payload, { onConflict: "client_code" })
      .select("address,lat,lng")
      .single();
    if (error || !location) throw new Error("Impossible d'enregistrer votre adresse de livraison");
    return { address: location.address, lat: location.lat, lng: location.lng } satisfies CustomerDeliveryLocation;
  });

export const setOrderGpsTracking = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    orderId: z.string().uuid(),
    enabled: z.boolean(),
  }).parse(value))
  .handler(async ({ data }) => {
    const { identity: me, driverCode } = await identifyDriverGpsActor(data.code);
    if (me.role !== "admin" && !driverCode) {
      throw new Error("Le suivi GPS est réservé aux livreurs et à l'administrateur");
    }
    let query = me.db.from("orders").select("id,driver_code,status").eq("id", data.orderId);
    if (driverCode) query = query.eq("driver_code", driverCode);
    const { data: order, error: readError } = await query.maybeSingle();
    if (readError || !order) throw new Error("Commande introuvable pour ce compte");
    if (data.enabled && (!order.driver_code || !activeDeliveryStatuses.includes(order.status))) {
      throw new Error("Le suivi GPS est disponible après l'attribution d'un livreur et avant la clôture");
    }
    let update = me.db.from("orders")
      .update(data.enabled
        ? { gps_tracking_enabled: true }
        : {
            gps_tracking_enabled: false,
            driver_lat: null,
            driver_lng: null,
            driver_location_updated_at: null,
          })
      .eq("id", data.orderId);
    if (driverCode) update = update.eq("driver_code", driverCode);
    if (data.enabled) update = update.in("status", activeDeliveryStatuses).not("driver_code", "is", null);
    const { data: updated, error } = await update
      .select("gps_tracking_enabled")
      .maybeSingle();
    if (error || !updated) throw new Error("Impossible de modifier le suivi GPS de la commande");
    return { enabled: updated.gps_tracking_enabled };
  });

export const updateDriverOrderLocation = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    orderId: z.string().uuid(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }).parse(value))
  .handler(async ({ data }) => {
    const { identity: me, driverCode } = await identifyDriverGpsActor(data.code);
    if (!driverCode) throw new Error("Réservé aux livreurs");
    const { data: recorded, error } = await me.db.rpc("record_driver_order_location", {
      _driver_code: driverCode,
      _order_id: data.orderId,
      _lat: data.lat,
      _lng: data.lng,
    });
    if (error) throw new Error("Impossible de partager votre position GPS");
    if (!recorded) throw new Error("Le partage GPS est arrêté ou la commande est terminée");
    return { ok: true };
  });
