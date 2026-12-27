import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const codeSchema = z.string().trim().min(1).max(64);
const addressIdSchema = z.string().uuid();
const latitudeSchema = z.number().min(-90).max(90).nullable();
const longitudeSchema = z.number().min(-180).max(180).nullable();

type ClientAddressRow = Database["public"]["Tables"]["client_addresses"]["Row"];

export type ClientAddress = {
  id: string;
  userId: string;
  label: string;
  iconType: "home" | "work" | "other";
  neighborhood: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  createdAt: string;
};

function mapAddress(row: ClientAddressRow): ClientAddress {
  return {
    id: row.id,
    userId: row.user_id,
    label: row.label,
    iconType: row.icon_type as ClientAddress["iconType"],
    neighborhood: row.neighborhood,
    landmark: row.landmark,
    latitude: row.latitude,
    longitude: row.longitude,
    isDefault: row.is_default,
    createdAt: row.created_at,
  };
}

async function identifyClient(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession(code.toUpperCase());
  if (!["client", "particulier"].includes(identity.role)) throw new Error("Cette action est réservée aux comptes client");
  const { data, error } = await identity.db.from("access_codes")
    .select("auth_user_id")
    .eq("code", identity.code)
    .maybeSingle();
  if (error || !data?.auth_user_id) throw new Error("Connectez-vous avec votre compte client pour gérer vos adresses");
  return { db: identity.db, code: identity.code, userId: data.auth_user_id };
}

export const listClientAddresses = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, userId } = await identifyClient(data.code);
    const { data: rows, error } = await db.from("client_addresses")
      .select("id,user_id,label,icon_type,neighborhood,landmark,latitude,longitude,is_default,created_at")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    if (error) throw new Error("Impossible de charger vos adresses enregistrées");
    return (rows ?? []).map(mapAddress);
  });

const addressInputSchema = z.object({
  code: codeSchema,
  id: addressIdSchema.optional(),
  label: z.string().trim().min(1).max(60),
  iconType: z.enum(["home", "work", "other"]),
  neighborhood: z.string().trim().min(1).max(100),
  landmark: z.string().trim().min(1).max(180),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  isDefault: z.boolean().default(false),
}).refine((value) => (value.latitude === null) === (value.longitude === null), {
  message: "La latitude et la longitude doivent être renseignées ensemble",
});

export const saveClientAddress = createServerFn({ method: "POST" })
  .inputValidator((value) => addressInputSchema.parse(value))
  .handler(async ({ data }) => {
    const { db, userId } = await identifyClient(data.code);
    if (data.id) {
      const { data: ownedAddress, error } = await db.from("client_addresses")
        .select("id")
        .eq("id", data.id)
        .eq("user_id", userId)
        .maybeSingle();
      if (error || !ownedAddress) throw new Error("Adresse introuvable pour ce compte");
    }

    const { count, error: countError } = await db.from("client_addresses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if (countError) throw new Error("Impossible de vérifier vos adresses");
    const shouldBeDefault = data.isDefault || (!data.id && (count ?? 0) === 0);
    if (shouldBeDefault) {
      const { error } = await db.from("client_addresses")
        .update({ is_default: false })
        .eq("user_id", userId);
      if (error) throw new Error("Impossible de mettre à jour l’adresse par défaut");
    }

    const values = {
      user_id: userId,
      label: data.iconType === "home" ? "Maison" : data.iconType === "work" ? "Bureau" : data.label,
      icon_type: data.iconType,
      neighborhood: data.neighborhood,
      landmark: data.landmark,
      latitude: data.latitude,
      longitude: data.longitude,
      is_default: shouldBeDefault,
    };
    const query = data.id
      ? db.from("client_addresses").update(values).eq("id", data.id).eq("user_id", userId)
      : db.from("client_addresses").insert(values);
    const { data: row, error } = await query
      .select("id,user_id,label,icon_type,neighborhood,landmark,latitude,longitude,is_default,created_at")
      .single();
    if (error || !row) throw new Error("Impossible d’enregistrer cette adresse");
    return mapAddress(row);
  });

export const setDefaultClientAddress = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, id: addressIdSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, userId } = await identifyClient(data.code);
    const { data: address, error: readError } = await db.from("client_addresses")
      .select("id")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (readError || !address) throw new Error("Adresse introuvable pour ce compte");

    const { error: clearError } = await db.from("client_addresses")
      .update({ is_default: false })
      .eq("user_id", userId);
    if (clearError) throw new Error("Impossible de mettre à jour l’adresse par défaut");
    const { error } = await db.from("client_addresses")
      .update({ is_default: true })
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error("Impossible de définir cette adresse par défaut");
    return { ok: true };
  });

export const deleteClientAddress = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, id: addressIdSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, userId } = await identifyClient(data.code);
    const { data: address, error: readError } = await db.from("client_addresses")
      .select("id,is_default")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (readError || !address) throw new Error("Adresse introuvable pour ce compte");

    const { error } = await db.from("client_addresses")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error("Impossible de supprimer cette adresse");

    if (address.is_default) {
      const { data: nextAddress } = await db.from("client_addresses")
        .select("id")
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (nextAddress) {
        await db.from("client_addresses")
          .update({ is_default: true })
          .eq("id", nextAddress.id)
          .eq("user_id", userId);
      }
    }
    return { ok: true };
  });
