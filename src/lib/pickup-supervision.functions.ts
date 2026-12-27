import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64);
const orderIdSchema = z.string().uuid();

async function identify(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  return identifyAppSession(code.toUpperCase());
}

function distanceMeters(lat1: number | null, lng1: number | null, lat2: number | null, lng2: number | null) {
  if (lat1 === null || lng1 === null || lat2 === null || lng2 === null) return null;
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.asin(Math.sqrt(a)));
}

async function deliverPickupPushes() {
  try {
    const { deliverAccountPush } = await import("@/lib/account-push");
    await deliverAccountPush();
  } catch (error) {
    console.error("Pickup notification pending authenticated retry", error);
  }
}

export const listPickupAlerts = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo") throw new Error("Réservé à la supervision");
    const db = me.db as any;
    const { data: orders, error } = await db.from("orders")
      .select("id,ref,restaurant_id,driver_code,driver_name,ready_at,picked_up_at,pickup_reported_at,pickup_alert_level,reassignment_count,status,statut_preparation,driver_lat,driver_lng,driver_location_updated_at")
      .eq("type_commande", "restaurant").not("ready_at", "is", null).is("picked_up_at", null)
      .or("status.in.(ready_for_pickup,prete,chauffeur_assigne,retiree,en_livraison),statut_preparation.eq.prete")
      .or("pickup_alert_level.in.(critical_8m,reassigned),pickup_reported_at.not.is.null")
      .order("ready_at", { ascending: true }).limit(200);
    if (error) throw new Error("Impossible de charger les retraits en attente");
    const active = (orders ?? []).filter((order: any) =>
      ["prete", "ready_for_pickup", "chauffeur_assigne"].includes(order.status)
      || order.statut_preparation === "prete");
    const restaurantIds = [...new Set(active.flatMap((order: any) => order.restaurant_id ? [order.restaurant_id] : []))];
    const driverCodes = [...new Set(active.flatMap((order: any) => order.driver_code ? [order.driver_code] : []))];
    const [restaurantResult, driverResult, locationsResult] = await Promise.all([
      restaurantIds.length ? db.from("restaurants").select("id,nom,latitude,longitude").in("id", restaurantIds) : Promise.resolve({ data: [], error: null }),
      driverCodes.length ? db.from("access_codes").select("code,account_phone,driver_phone").in("code", driverCodes) : Promise.resolve({ data: [], error: null }),
      driverCodes.length ? db.from("driver_live_locations").select("driver_code,lat,lng,updated_at").in("driver_code", driverCodes) : Promise.resolve({ data: [], error: null }),
    ]);
    if (restaurantResult.error || driverResult.error || locationsResult.error) throw new Error("Impossible de charger les contacts et positions de supervision");
    const restaurants = new Map((restaurantResult.data ?? []).map((item: any) => [item.id, item]));
    const drivers = new Map((driverResult.data ?? []).map((item: any) => [item.code, item]));
    const locations = new Map((locationsResult.data ?? []).map((item: any) => [item.driver_code, item]));
    const now = Date.now();
    return active.map((order: any) => {
      const restaurant: any = restaurants.get(order.restaurant_id);
      const driver: any = drivers.get(order.driver_code);
      const location: any = locations.get(order.driver_code);
      const locationUpdatedAt = location?.updated_at ?? order.driver_location_updated_at;
      const locationLat = location?.lat ?? order.driver_lat;
      const locationLng = location?.lng ?? order.driver_lng;
      const gpsIsFresh = locationUpdatedAt && now - Date.parse(locationUpdatedAt) <= 5 * 60_000;
      const distance = gpsIsFresh && restaurant
        ? distanceMeters(restaurant.latitude, restaurant.longitude, locationLat, locationLng)
        : null;
      return {
        ...order,
        restaurant_name: restaurant?.nom ?? "Restaurant",
        driver_phone: driver?.driver_phone ?? driver?.account_phone ?? null,
        driver_lat: gpsIsFresh ? locationLat : order.driver_lat,
        driver_lng: gpsIsFresh ? locationLng : order.driver_lng,
        driver_location_updated_at: gpsIsFresh ? locationUpdatedAt : order.driver_location_updated_at,
        distance_meters: distance,
        elapsed_seconds: Math.max(0, Math.floor((now - Date.parse(order.ready_at)) / 1000)),
      };
    }).sort((a: any, b: any) => b.elapsed_seconds - a.elapsed_seconds);
  });

export const listPickupDiscipline = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo") throw new Error("Réservé à la supervision");
    const { data: drivers, error } = await (me.db as any).from("access_codes")
      .select("code,name,driver_phone,account_phone,daily_late_pickups,is_suspended_until")
      .eq("role", "livreur").eq("active", true).order("name");
    if (error) throw new Error("Impossible de charger la discipline des livreurs");
    return (drivers ?? []).filter((driver: any) => (driver.daily_late_pickups ?? 0) >= 2 || driver.is_suspended_until).map((driver: any) => ({
      code: driver.code,
      name: driver.name,
      phone: driver.driver_phone ?? driver.account_phone ?? null,
      dailyLatePickups: driver.daily_late_pickups ?? 0,
      suspendedUntil: driver.is_suspended_until,
    }));
  });

export const getPickupReassignmentCandidates = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, orderId: orderIdSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo") throw new Error("Réservé à la supervision");
    const db = me.db as any;
    const { data: order, error: orderError } = await db.from("orders")
      .select("id,restaurant_id,driver_code,ready_at,picked_up_at,pickup_alert_level")
      .eq("id", data.orderId).maybeSingle();
    if (orderError || !order || !order.ready_at || order.picked_up_at || !["critical_8m", "reassigned"].includes(order.pickup_alert_level)) {
      throw new Error("Cette commande ne peut plus être réattribuée");
    }
    const [{ data: restaurant, error: restaurantError }, { data: drivers, error: driverError }, { data: occupied, error: occupiedError }] = await Promise.all([
      db.from("restaurants").select("latitude,longitude").eq("id", order.restaurant_id).maybeSingle(),
      db.from("access_codes").select("code,name,account_phone,driver_phone,created_at,is_suspended_until").eq("role", "livreur").eq("active", true).eq("available", true).order("name"),
      db.from("orders").select("driver_code").in("status", ["acceptee", "en_preparation", "prete", "chauffeur_assigne", "retiree", "en_livraison"]),
    ]);
    if (restaurantError || driverError || occupiedError) throw new Error("Impossible de charger les livreurs disponibles");
    const busy = new Set((occupied ?? []).flatMap((row: any) => row.driver_code ? [row.driver_code] : []));
    const driverCodes = (drivers ?? []).map((driver: any) => driver.code);
    const { data: locations, error: locationError } = driverCodes.length
      ? await db.from("driver_live_locations").select("driver_code,lat,lng,updated_at").in("driver_code", driverCodes)
      : { data: [], error: null };
    if (locationError) throw new Error("Impossible de charger les positions livreurs");
    const locationByCode = new Map((locations ?? []).map((location: any) => [location.driver_code, location]));
    const now = Date.now();
    return (drivers ?? []).filter((driver: any) => driver.code !== order.driver_code && !busy.has(driver.code)
      && (!driver.is_suspended_until || Date.parse(driver.is_suspended_until) <= now)).map((driver: any) => {
      const location: any = locationByCode.get(driver.code);
      const fresh = location?.updated_at && now - Date.parse(location.updated_at) <= 5 * 60_000;
      return {
        code: driver.code,
        name: driver.name,
        phone: driver.driver_phone ?? driver.account_phone ?? null,
        distanceMeters: fresh && restaurant ? distanceMeters(restaurant.latitude, restaurant.longitude, location.lat, location.lng) : null,
      };
    }).sort((a: any, b: any) => (a.distanceMeters ?? Number.MAX_SAFE_INTEGER) - (b.distanceMeters ?? Number.MAX_SAFE_INTEGER));
  });

export const reassignPickupOrder = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, orderId: orderIdSchema, driverCode: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo") throw new Error("Réservé à la supervision");
    const { data: rows, error } = await (me.db as any).rpc("reassign_pickup_order", {
      _order_id: data.orderId,
      _driver_code: data.driverCode.toUpperCase(),
    });
    if (error) throw new Error(error.message);
    const result = rows?.[0];
    if (!result) throw new Error("Réattribution impossible");
    try {
      const [{ deliverDriverPush }, { deliverAccountPush }] = await Promise.all([
        import("@/lib/driver-push"), import("@/lib/account-push"),
      ]);
      await Promise.all([deliverDriverPush(result.ref), deliverAccountPush()]);
    } catch (error) { console.error("Pickup reassignment notifications pending retry", error); }
    return { ok: true, driverName: result.driver_name };
  });

export const reportPickupDelay = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, orderId: orderIdSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!["restaurant", "restaurateur", "restaurateur_equipe"].includes(me.role) || !me.restaurantId) throw new Error("Réservé au restaurant");
    const db = me.db as any;
    const { data: order, error } = await db.from("orders")
      .select("id,ref,restaurant_id,client_name,ready_at,picked_up_at,pickup_reported_at")
      .eq("id", data.orderId).eq("restaurant_id", me.restaurantId).eq("type_commande", "restaurant").maybeSingle();
    if (error || !order || !order.ready_at || order.picked_up_at) throw new Error("Commande introuvable ou déjà récupérée");
    if (Date.now() - Date.parse(order.ready_at) < 10 * 60_000) throw new Error("Le signalement est disponible après 10 minutes d’attente");
    if (order.pickup_reported_at) return { ok: true, alreadyReported: true };
    const eventId = `${order.id}:restaurant-delay`;
    const { data: reported, error: reportError } = await db.from("orders")
      .update({ pickup_reported_at: new Date().toISOString() })
      .eq("id", order.id).eq("restaurant_id", me.restaurantId).is("picked_up_at", null)
      .select("id").maybeSingle();
    if (reportError || !reported) throw new Error("La commande a déjà été récupérée ou le signalement a échoué");
    const [{ data: tokens, error: tokenError }, { data: ceos, error: ceoError }] = await Promise.all([
      db.from("push_tokens").select("token,owner"),
      db.from("access_codes").select("code").eq("role", "ceo").eq("active", true),
    ]);
    if (tokenError || ceoError) throw new Error("Impossible de notifier la supervision");
    const ceoCodes = new Set((ceos ?? []).map((ceo: any) => ceo.code));
    const rows = (tokens ?? []).filter((token: any) => token.owner === "ADMIN" || ceoCodes.has(token.owner)).map((token: any) => ({
      event_source: "pickup", event_id: eventId, token: token.token, owner_code: token.owner,
      title: "VIVIS — Retard de retrait signalé",
      body: `Le restaurant signale un retard pour la commande #${order.ref}.`,
      data: { path: "/", orderId: order.id, notificationType: "pickup_restaurant_report", notificationTag: `pickup-report-${order.id}` },
    }));
    if (rows.length) {
      const { error: pushError } = await db.from("account_push_queue").upsert(rows, { onConflict: "event_source,event_id,token", ignoreDuplicates: true });
      if (pushError) throw new Error("Impossible de notifier la supervision");
    }
    await deliverPickupPushes();
    return { ok: true };
  });

export const liftDriverPickupSuspension = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, driverCode: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo") throw new Error("Réservé à la supervision");
    const { data: lifted, error } = await (me.db as any).rpc("lift_driver_pickup_suspension", { _driver_code: data.driverCode.toUpperCase() });
    if (error || lifted !== true) throw new Error("Impossible de lever cette suspension");
    return { ok: true };
  });
