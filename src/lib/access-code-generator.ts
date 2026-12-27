import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type GeneratedAccessCodeRole =
  | "ceo"
  | "distributeur"
  | "fournisseur"
  | "livreur"
  | "client"
  | "restaurant"
  | "restaurateur"
  | "particulier";

export async function createRegisteredAccessCode(
  db: SupabaseClient<Database>,
  {
    role,
    name,
    initials,
    restaurantId = null,
  }: {
    role: GeneratedAccessCodeRole;
    name: string;
    initials: string;
    restaurantId?: string | null;
  },
) {
  const { data, error } = await db.rpc("create_access_code", {
    _role: role,
    _name: name,
    _initials: initials,
    _restaurant_id: restaurantId,
  });
  if (error || !data) {
    throw new Error(error?.message ?? "Impossible de générer le code d’accès.");
  }
  return data;
}
