export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      access_codes: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          name: string;
          restaurant_id: string | null;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          name: string;
          restaurant_id?: string | null;
          role: string;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          name?: string;
          restaurant_id?: string | null;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "access_codes_restaurant_fk";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_products: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          price: number;
          unit: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          price: number;
          unit: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          price?: number;
          unit?: string;
        };
        Relationships: [];
      };
      commande_lignes: {
        Row: {
          created_at: string;
          id: string;
          nom_plat: string;
          note_client: string | null;
          options: NonNullable<Json>;
          order_id: string;
          plat_id: string;
          prix_options: number;
          prix_unitaire_fige: number;
          quantite: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          nom_plat: string;
          note_client?: string | null;
          options?: NonNullable<Json>;
          order_id: string;
          plat_id: string;
          prix_options?: number;
          prix_unitaire_fige: number;
          quantite: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          nom_plat?: string;
          note_client?: string | null;
          options?: NonNullable<Json>;
          order_id?: string;
          plat_id?: string;
          prix_options?: number;
          prix_unitaire_fige?: number;
          quantite?: number;
        };
        Relationships: [
          {
            foreignKeyName: "commande_lignes_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commande_lignes_plat_id_fkey";
            columns: ["plat_id"];
            isOneToOne: false;
            referencedRelation: "plats";
            referencedColumns: ["id"];
          },
        ];
      };
      depot_stock: {
        Row: {
          depot_id: string;
          product_id: string;
          quantity: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          depot_id: string;
          product_id: string;
          quantity?: number;
          updated_at?: string;
        };
        Update: {
          depot_id?: string;
          product_id?: string;
          quantity?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      driver_push_queue: {
        Row: {
          attempts: number;
          client_name: string;
          delivered_at: string | null;
          fee: number;
          id: string;
          next_attempt_at: string;
          order_id: string;
          ref: string;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          client_name: string;
          delivered_at?: string | null;
          fee: number;
          id?: string;
          next_attempt_at?: string;
          order_id: string;
          ref: string;
          token: string;
        };
        Update: {
          attempts?: number;
          client_name?: string;
          delivered_at?: string | null;
          fee?: number;
          id?: string;
          next_attempt_at?: string;
          order_id?: string;
          ref?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "driver_push_queue_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_categories: {
        Row: {
          actif: boolean;
          created_at: string;
          id: string;
          nom: string;
          ordre: number;
          restaurant_id: string;
        };
        ComputedFields: never;
        Insert: {
          actif?: boolean;
          created_at?: string;
          id?: string;
          nom: string;
          ordre?: number;
          restaurant_id: string;
        };
        Update: {
          actif?: boolean;
          created_at?: string;
          id?: string;
          nom?: string;
          ordre?: number;
          restaurant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      order_refusals: {
        Row: {
          created_at: string;
          driver_code: string;
          driver_name: string;
          id: string;
          order_id: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          driver_code: string;
          driver_name: string;
          id?: string;
          order_id: string;
          reason: string;
        };
        Update: {
          created_at?: string;
          driver_code?: string;
          driver_name?: string;
          id?: string;
          order_id?: string;
          reason?: string;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          accepted_at: string | null;
          address: string | null;
          alerted_at: string | null;
          client_code: string;
          client_name: string;
          code_confirmation_livraison: string | null;
          commission_vivis: number;
          created_at: string;
          delai_preparation_minutes: number | null;
          delivery_contact: string | null;
          description: string | null;
          driver_code: string | null;
          driver_name: string | null;
          estimation_preparation_minutes: number | null;
          fee: number;
          goods: number;
          heure_acceptation: string | null;
          heure_cloture: string | null;
          heure_prete: string | null;
          heure_retrait: string | null;
          id: string;
          kind: string;
          lat: number | null;
          lines: NonNullable<Json>;
          litige: string | null;
          lng: number | null;
          mode: string;
          motif_annulation: string | null;
          paid_at: string | null;
          paiement_mode: string;
          paiement_statut: string;
          part_restaurant: number;
          payment_reference: string | null;
          pickup_address: string | null;
          pickup_contact: string | null;
          rated_at: string | null;
          rating: number | null;
          ref: string;
          restaurant_id: string | null;
          review: string | null;
          status: string;
          statut_preparation: string | null;
          type_commande: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          address?: string | null;
          alerted_at?: string | null;
          client_code: string;
          client_name: string;
          code_confirmation_livraison?: string | null;
          commission_vivis?: number;
          created_at?: string;
          delai_preparation_minutes?: number | null;
          delivery_contact?: string | null;
          description?: string | null;
          driver_code?: string | null;
          driver_name?: string | null;
          estimation_preparation_minutes?: number | null;
          fee?: number;
          goods?: number;
          heure_acceptation?: string | null;
          heure_cloture?: string | null;
          heure_prete?: string | null;
          heure_retrait?: string | null;
          id?: string;
          kind?: string;
          lat?: number | null;
          lines?: NonNullable<Json>;
          litige?: string | null;
          lng?: number | null;
          mode?: string;
          motif_annulation?: string | null;
          paid_at?: string | null;
          paiement_mode?: string;
          paiement_statut?: string;
          part_restaurant?: number;
          payment_reference?: string | null;
          pickup_address?: string | null;
          pickup_contact?: string | null;
          rated_at?: string | null;
          rating?: number | null;
          ref: string;
          restaurant_id?: string | null;
          review?: string | null;
          status?: string;
          statut_preparation?: string | null;
          type_commande?: string;
        };
        Update: {
          accepted_at?: string | null;
          address?: string | null;
          alerted_at?: string | null;
          client_code?: string;
          client_name?: string;
          code_confirmation_livraison?: string | null;
          commission_vivis?: number;
          created_at?: string;
          delai_preparation_minutes?: number | null;
          delivery_contact?: string | null;
          description?: string | null;
          driver_code?: string | null;
          driver_name?: string | null;
          estimation_preparation_minutes?: number | null;
          fee?: number;
          goods?: number;
          heure_acceptation?: string | null;
          heure_cloture?: string | null;
          heure_prete?: string | null;
          heure_retrait?: string | null;
          id?: string;
          kind?: string;
          lat?: number | null;
          lines?: NonNullable<Json>;
          litige?: string | null;
          lng?: number | null;
          mode?: string;
          motif_annulation?: string | null;
          paid_at?: string | null;
          paiement_mode?: string;
          paiement_statut?: string;
          part_restaurant?: number;
          payment_reference?: string | null;
          pickup_address?: string | null;
          pickup_contact?: string | null;
          rated_at?: string | null;
          rating?: number | null;
          ref?: string;
          restaurant_id?: string | null;
          review?: string | null;
          status?: string;
          statut_preparation?: string | null;
          type_commande?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orders_restaurant_fk";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      plat_options: {
        Row: {
          actif: boolean;
          id: string;
          nom: string;
          ordre: number;
          plat_id: string;
          prix_additionnel: number;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          actif?: boolean;
          id?: string;
          nom: string;
          ordre?: number;
          plat_id: string;
          prix_additionnel?: number;
          type: string;
        };
        Update: {
          actif?: boolean;
          id?: string;
          nom?: string;
          ordre?: number;
          plat_id?: string;
          prix_additionnel?: number;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plat_options_plat_id_fkey";
            columns: ["plat_id"];
            isOneToOne: false;
            referencedRelation: "plats";
            referencedColumns: ["id"];
          },
        ];
      };
      plats: {
        Row: {
          categorie_id: string | null;
          archived_at: string | null;
          created_at: string;
          description: string | null;
          disponible: boolean;
          id: string;
          ingredients: string | null;
          nom: string;
          photo_url: string | null;
          portion: string | null;
          prix: number;
          restaurant_id: string;
          temps_preparation: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          categorie_id?: string | null;
          archived_at?: string | null;
          created_at?: string;
          description?: string | null;
          disponible?: boolean;
          id?: string;
          ingredients?: string | null;
          nom: string;
          photo_url?: string | null;
          portion?: string | null;
          prix: number;
          restaurant_id: string;
          temps_preparation?: number;
          updated_at?: string;
        };
        Update: {
          categorie_id?: string | null;
          archived_at?: string | null;
          created_at?: string;
          description?: string | null;
          disponible?: boolean;
          id?: string;
          ingredients?: string | null;
          nom?: string;
          photo_url?: string | null;
          portion?: string | null;
          prix?: number;
          restaurant_id?: string;
          temps_preparation?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plats_categorie_id_fkey";
            columns: ["categorie_id"];
            isOneToOne: false;
            referencedRelation: "menu_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plats_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      push_tokens: {
        Row: {
          created_at: string;
          owner: string;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          owner: string;
          token: string;
        };
        Update: {
          created_at?: string;
          owner?: string;
          token?: string;
        };
        Relationships: [];
      };
      restaurants: {
        Row: {
          adresse: string | null;
          created_at: string;
          horaires: NonNullable<Json>;
          id: string;
          latitude: number | null;
          longitude: number | null;
          mobile_money_fournisseur: string | null;
          mobile_money_numero: string | null;
          mode_reversement: string;
          nom: string;
          ouvert: boolean;
          quartier: string | null;
          repere: string | null;
          statut: string;
          taux_commission_bps: number;
          telephone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          adresse?: string | null;
          created_at?: string;
          horaires?: NonNullable<Json>;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          mobile_money_fournisseur?: string | null;
          mobile_money_numero?: string | null;
          mode_reversement?: string;
          nom: string;
          ouvert?: boolean;
          quartier?: string | null;
          repere?: string | null;
          statut?: string;
          taux_commission_bps?: number;
          telephone?: string | null;
          updated_at?: string;
        };
        Update: {
          adresse?: string | null;
          created_at?: string;
          horaires?: NonNullable<Json>;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          mobile_money_fournisseur?: string | null;
          mobile_money_numero?: string | null;
          mode_reversement?: string;
          nom?: string;
          ouvert?: boolean;
          quartier?: string | null;
          repere?: string | null;
          statut?: string;
          taux_commission_bps?: number;
          telephone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      reversements_restaurants: {
        Row: {
          commission: number;
          created_at: string;
          date_paiement: string | null;
          id: string;
          net_a_verser: number;
          periode_debut: string;
          periode_fin: string;
          reference_paiement: string | null;
          restaurant_id: string;
          statut: string;
          ventes_brutes: number;
        };
        ComputedFields: never;
        Insert: {
          commission?: number;
          created_at?: string;
          date_paiement?: string | null;
          id?: string;
          net_a_verser?: number;
          periode_debut: string;
          periode_fin: string;
          reference_paiement?: string | null;
          restaurant_id: string;
          statut?: string;
          ventes_brutes?: number;
        };
        Update: {
          commission?: number;
          created_at?: string;
          date_paiement?: string | null;
          id?: string;
          net_a_verser?: number;
          periode_debut?: string;
          periode_fin?: string;
          reference_paiement?: string | null;
          restaurant_id?: string;
          statut?: string;
          ventes_brutes?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reversements_restaurants_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_driver_push: {
        Args: { _ref?: string };
        Returns: {
          attempts: number;
          client_name: string;
          delivered_at: string | null;
          fee: number;
          id: string;
          next_attempt_at: string;
          order_id: string;
          ref: string;
          token: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "driver_push_queue";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      creer_commande_restaurant: {
        Args: {
          _address: string;
          _code: string;
          _coordinates: Json;
          _delivery_contact: string;
          _lines: Json;
          _payment_mode: string;
          _restaurant_id: string;
        };
        Returns: Json;
      };
      expirer_commandes_restaurant: { Args: Record<PropertyKey, never>; Returns: number };
      restaurant_action: {
        Args: { _action: string; _code: string; _minutes?: number; _order_id: string };
        Returns: boolean;
      };
      transition_livraison_restaurant: {
        Args: { _action: string; _code: string; _code_confirmation?: string; _order_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
